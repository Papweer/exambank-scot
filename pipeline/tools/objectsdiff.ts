// The structure's objects against Python's last run (stage2-structure 8): each question side's objects matched with
// py-final's by kind, page and printed place, each difference printed under its class.
//   node pipeline/tools/objectsdiff.ts --course C [ids…] [--kinds slots] [--shown 12]
// Python's objects are its export's, placed in frames: an object's printed place is its `_at` (frame coordinates),
// brought back to the page by its piece's sources (each region's frame origin `at` on the page and its `dy` down the
// frame). Slots match by kind, part, text and place (x within X_TOL of the glyphs' left, y within Y_TOL of their top:
// Python's y is the layout model's line top, not the glyphs' box).

import { parseArgs } from "node:util";
import { loadCourse } from "../core/course.ts";
import { QuestionContext, workerEnv } from "../run/context.ts";
import { claimSide } from "../structure/region.ts";
import { joinWork, Snapshot } from "./regress.ts";

export const X_TOL = 1.0, Y_TOL = 3.0;

const { values, positionals } = parseArgs({ allowPositionals: true, options: { course: { type: "string" }, kinds: { type: "string" }, shown: { type: "string" } } });
if (!values.course) { process.stderr.write("usage: objectsdiff.ts --course C [ids…] [--kinds slots] [--shown 12]\n"); process.exit(2); }
const course = loadCourse(values.course), env = workerEnv(), shown = Number(values.shown ?? 12);
const snap = new Snapshot(`${course.path.snapshots}/py-final.sqlite`);
const ids = positionals.length ? positionals : course.ids();

interface Source { at: [number, number]; dy: number; page: number; doc: string }
interface PySlot { kind: string; part: string | null; text: string; page: number; x: number; y: number }
type Obj = Record<string, unknown> & { t: string; children?: Obj[]; cells?: { children?: Obj[] }[] };

/** a frame point on its page, by the piece's sources */
function toPage(sources: Source[], x: number, y: number): { page: number; x: number; y: number } {
  let s = sources[0]!;
  for (const r of sources) if (r.dy <= y + 0.01) s = r;
  return { page: s.page, x: x + s.at[0], y: y - s.dy + s.at[1] };
}

function pySlots(q: Record<string, unknown>, side: "pieces" | "ms"): PySlot[] {
  const out: PySlot[] = [];
  for (const piece of Object.values((q[side] ?? {}) as Record<string, { objects: Obj[]; source: Source[] }>)) {
    const walk = (objs: Obj[] | undefined) => {
      for (const o of objs ?? []) {
        if (o.t === "slot" && o.k !== "key") {
          const at = (o._at ?? o.from) as number[], p = toPage(piece.source, at[0]!, at[1]!);
          out.push({ kind: String(o.k), part: (o.part as string | null | undefined) ?? null, text: String((o._fill as { s?: string } | undefined)?.s ?? "").trim(), ...p });
        }
        walk(o.children);
        for (const c of o.cells ?? []) walk(c.children);
      }
    };
    walk(piece.objects);
  }
  return out;
}

const classes = new Map<string, string[]>();
const note = (cls: string, line: string) => { const l = classes.get(cls) ?? classes.set(cls, []).get(cls)!; l.push(line); };
let matched = 0, total = 0;
for (const id of ids) {
  const work = snap.get("work", id), base = snap.get("q", id);
  if (!base) { note("not in py-final", id); continue; }
  const q = joinWork(base, work as never) as Record<string, unknown>, ctx = new QuestionContext(course, id, env);
  for (const [side, key] of [["paper", "pieces"], ["ms", "ms"]] as const) {
    if (side === "ms" && !ctx.spec().msPieces.length) continue;
    const mine = claimSide(ctx, side).slots, theirs = pySlots(q, key), used = new Set<number>();
    total += theirs.length;
    for (const t of theirs) {
      const k = mine.findIndex((s, i) => !used.has(i) && s.kind === t.kind && s.page === t.page && Math.abs(s.box[0] - t.x) <= X_TOL && Math.abs(s.box[1] - t.y) <= Y_TOL);
      if (k < 0) {
        const near = mine.findIndex((s, i) => !used.has(i) && s.kind === t.kind && s.page === t.page && Math.abs(s.box[1] - t.y) <= 8);
        if (near >= 0) { used.add(near); const s = mine[near]!; note(`${t.kind}: moved`, `${id} ${side} ${t.part ?? ""} "${t.text}" python (${t.x.toFixed(1)}, ${t.y.toFixed(1)}) now (${s.box[0].toFixed(1)}, ${s.box[1].toFixed(1)})`); continue; }
        note(`${t.kind}: python's only`, `${id} ${side} ${t.part ?? ""} "${t.text}" p${t.page} (${t.x.toFixed(1)}, ${t.y.toFixed(1)})`);
        continue;
      }
      used.add(k);
      const s = mine[k]!;
      if (s.text !== t.text) note(`${t.kind}: text`, `${id} ${side} "${t.text}" now "${s.text}"`);
      else if (t.kind !== "num" && s.part !== t.part) note(`${t.kind}: part`, `${id} ${side} "${t.text}" python ${t.part ?? "none"}, now ${s.part ?? "none"}`);
      else matched++;
    }
    mine.forEach((s, i) => { if (!used.has(i)) note(`${s.kind}: new only`, `${id} ${side} ${s.part ?? ""} "${s.text}" p${s.page} (${s.box[0].toFixed(1)}, ${s.box[1].toFixed(1)})`); });
  }
}
console.log(`${course.id}: ${matched} of ${total} of Python's slots the same`);
for (const [cls, lines] of [...classes].sort()) {
  console.log(`${cls}: ${lines.length}`);
  for (const l of lines.slice(0, shown)) console.log(`  ${l}`);
}
