// The structure's objects against Python's last run (stage2-structure 8): each question side's objects matched with
// py-final's by kind, page and printed place, each difference printed under its class.
//   node pipeline/tools/objectsdiff.ts --course C [ids…] [--kinds slots,tables] [--shown 12]
// Python's objects are its export's, placed in frames: an object's printed place is its `_at` (frame coordinates),
// brought back to the page by its piece's sources (each region's frame origin `at` on the page and its `dy` down the
// frame). Slots match by kind, part, text and place (x within X_TOL of the glyphs' left, y within Y_TOL of their top:
// Python's y is the layout model's line top, not the glyphs' box). Tables match by page and place (the most overlap),
// then compare their edges (within EDGE_TOL), cells (r, c, rs, cs) and drawn rules. Answer spaces (spaces) match per
// piece by kind and x (within X_TOL), lines by their pitch too: Python's trailing space's style and those inside a
// piece against the structure's runs.

import { parseArgs } from "node:util";
import { loadCourse } from "../core/course.ts";
import { QuestionContext, workerEnv } from "../run/context.ts";
import { claimSide } from "../structure/region.ts";
import { joinWork, Snapshot } from "./regress.ts";

export const X_TOL = 1.0, Y_TOL = 3.0, EDGE_TOL = 1.0;

const { values, positionals } = parseArgs({ allowPositionals: true, options: { course: { type: "string" }, kinds: { type: "string" }, shown: { type: "string" } } });
if (!values.course) { process.stderr.write("usage: objectsdiff.ts --course C [ids…] [--kinds slots] [--shown 12]\n"); process.exit(2); }
const course = loadCourse(values.course), env = workerEnv(), shown = Number(values.shown ?? 12);
const snap = new Snapshot(`${course.path.snapshots}/py-final.sqlite`);
const ids = positionals.length ? positionals : course.ids();
const kinds = new Set((values.kinds ?? "slots,tables,spaces").split(","));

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

interface PyTable { page: number; xs: number[]; ys: number[]; cells: string; rules: string }
const cellsKey = (cs: { r: number; c: number; rs?: number; cs?: number }[]) => cs.map((c) => `${c.r},${c.c},${c.rs ?? 1},${c.cs ?? 1}`).sort().join(" ");
const rulesKey = (r: { h: number[][]; v: number[][] }) => `h ${r.h.map((x) => x.join(",")).join(" ")} | v ${r.v.map((x) => x.join(",")).join(" ")}`;

function pyTables(q: Record<string, unknown>, side: "pieces" | "ms"): PyTable[] {
  const out: PyTable[] = [];
  for (const piece of Object.values((q[side] ?? {}) as Record<string, { objects: Obj[]; source: Source[] }>)) {
    for (const o of piece.objects) {               // (top-level tables; one in a cell is placed in it)
      if (o.t !== "table") continue;
      const p = toPage(piece.source, Number(o.x), Number(o.y)), sum = (a: number[], s0: number) => a.reduce((acc, v) => (acc.push(acc[acc.length - 1]! + v), acc), [s0]);
      out.push({ page: p.page, xs: sum(o.cols as number[], p.x), ys: sum(o.rows as number[], p.y), cells: cellsKey(o.cells as never), rules: rulesKey(o.rules as never) });
    }
  }
  return out;
}

const classes = new Map<string, string[]>();
function compareTables(id: string, side: string, mine: { page: number; box: readonly number[]; grid: { xs: number[]; ys: number[]; cells: { r: number; c: number; rs: number; cs: number }[]; rules: { h: number[][]; v: number[][] } } }[], theirs: PyTable[]): void {
  const used = new Set<number>();
  const overlap = (a: readonly number[], b: readonly number[]) => Math.max(0, Math.min(a[2]!, b[2]!) - Math.max(a[0]!, b[0]!)) * Math.max(0, Math.min(a[3]!, b[3]!) - Math.max(a[1]!, b[1]!));
  tTotal += theirs.length;
  for (const t of theirs) {
    const tb = [t.xs[0]!, t.ys[0]!, t.xs[t.xs.length - 1]!, t.ys[t.ys.length - 1]!];
    let best = -1, most = 0;
    mine.forEach((m, i) => { const o = overlap(m.box, tb); if (!used.has(i) && m.page === t.page && o > most) { most = o; best = i; } });
    const where = `${id} ${side} p${t.page} at (${tb[0]!.toFixed(1)}, ${tb[1]!.toFixed(1)})`;
    if (best < 0) { note("tables: python's only", `${where} ${t.xs.length - 1}×${t.ys.length - 1}`); continue; }
    used.add(best);
    const m = mine[best]!.grid, near = (a: number[], b: number[]) => a.length === b.length && a.every((v, k) => Math.abs(v - b[k]!) <= EDGE_TOL);
    if (!near(m.xs, t.xs)) note("tables: columns", `${where} python [${t.xs.map((v) => v.toFixed(1)).join(" ")}] now [${m.xs.map((v) => v.toFixed(1)).join(" ")}]`);
    else if (!near(m.ys, t.ys)) note("tables: rows", `${where} python [${t.ys.map((v) => v.toFixed(1)).join(" ")}] now [${m.ys.map((v) => v.toFixed(1)).join(" ")}]`);
    else if (cellsKey(m.cells) !== t.cells) note("tables: cells", `${where} python ${t.cells} now ${cellsKey(m.cells)}`);
    else if (rulesKey(m.rules as never) !== t.rules) note("tables: rules", `${where} python ${t.rules} now ${rulesKey(m.rules as never)}`);
    else tMatched++;
  }
  mine.forEach((m, i) => { if (!used.has(i)) note("tables: new only", `${id} ${side} p${m.page} at (${m.box[0]!.toFixed(1)}, ${m.box[1]!.toFixed(1)}) ${m.grid.xs.length - 1}×${m.grid.ys.length - 1}`); });
}
const note = (cls: string, line: string) => { const l = classes.get(cls) ?? classes.set(cls, []).get(cls)!; l.push(line); };
let matched = 0, total = 0, tMatched = 0, tTotal = 0, sMatched = 0, sTotal = 0;
interface PySpace { piece: string; k: string; x0: number; x1: number; pitch?: number; shifts: number[] }
function pySpaces(q: Record<string, unknown>): PySpace[] {
  const out: PySpace[] = [];
  for (const [key, piece] of Object.entries((q.pieces ?? {}) as Record<string, { source: Source[]; _space_style?: Record<string, number | string>; spaces?: Record<string, number | string>[] }>)) {
    const shifts = [...new Set(piece.source.map((r) => r.at[0]))];   // (a style's x is from its region's frame origin)
    const add = (st: Record<string, number | string>) => out.push({ piece: key, k: String(st.k), x0: Number(st.x0), x1: Number(st.x1), ...(st.k === "lines" ? { pitch: Number(st.pitch) } : {}), shifts });
    if (piece._space_style) add(piece._space_style);
    for (const sp of piece.spaces ?? []) if (sp.k !== "blank") add(sp);
  }
  return out;
}
for (const id of ids) {
  const work = snap.get("work", id), base = snap.get("q", id);
  if (!base) { note("not in py-final", id); continue; }
  const q = joinWork(base, work as never) as Record<string, unknown>, ctx = new QuestionContext(course, id, env);
  for (const [side, key] of [["paper", "pieces"], ["ms", "ms"]] as const) {
    if (side === "ms" && !ctx.spec().msPieces.length) continue;
    const made = claimSide(ctx, side);
    if (kinds.has("tables")) compareTables(id, side, made.objects.filter((o) => o.kind === "table") as never, pyTables(q, key));
    if (kinds.has("spaces") && side === "paper") {
      const theirs = pySpaces(q), mine = made.objects.filter((o) => o.kind === "space") as { piece: number; run: { k: string; x0: number; x1: number; ys: number[] } }[], used = new Set<number>();
      sTotal += theirs.length;
      for (const t of theirs) {
        const k = mine.findIndex((m, i) => !used.has(i) && made.pieces[m.piece]!.key === t.piece && m.run.k === t.k && t.shifts.some((ax) => Math.abs(m.run.x0 - t.x0 - ax) <= X_TOL && Math.abs(m.run.x1 - t.x1 - ax) <= X_TOL));
        if (k < 0) { note("spaces: python's only", `${id} ${t.piece} ${t.k} x ${t.x0.toFixed(1)}-${t.x1.toFixed(1)} (+${t.shifts.join("/")})${t.pitch ? ` pitch ${t.pitch}` : ""}`); continue; }
        used.add(k);
        const ys = mine[k]!.run.ys, pitch = ys.length > 1 ? (ys[ys.length - 1]! - ys[0]!) / (ys.length - 1) : 27.35;
        if (t.pitch !== undefined && Math.abs(pitch - t.pitch) > 0.5) note("spaces: pitch", `${id} ${t.piece} python ${t.pitch} now ${pitch.toFixed(2)}`);
        else sMatched++;
      }
      mine.forEach((m, i) => { if (!used.has(i)) note("spaces: new only", `${id} ${made.pieces[m.piece]!.key} ${m.run.k} x ${m.run.x0.toFixed(1)}-${m.run.x1.toFixed(1)} y ${m.run.ys[0]?.toFixed(1) ?? ""}`); });
    }
    if (!kinds.has("slots")) continue;
    const mine = made.slots, theirs = pySlots(q, key), used = new Set<number>();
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
if (kinds.has("slots")) console.log(`${course.id}: ${matched} of ${total} of Python's slots the same`);
if (kinds.has("tables")) console.log(`${course.id}: ${tMatched} of ${tTotal} of Python's tables the same`);
if (kinds.has("spaces")) console.log(`${course.id}: ${sMatched} of ${sTotal} of Python's ruled answer spaces the same`);
for (const [cls, lines] of [...classes].sort()) {
  console.log(`${cls}: ${lines.length}`);
  for (const l of lines.slice(0, shown)) console.log(`  ${l}`);
}
