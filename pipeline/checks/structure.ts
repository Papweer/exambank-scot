import type { QuestionContext } from "../run/context.ts";
import type { StageFailure } from "../run/stages.ts";
import { assembleQuestion } from "../assemble/question.ts";
import { paperIndex } from "../index/spec.ts";
import { walk } from "../../site/js/core/frame.js";

// pt a child may reach past its cell's left and top; on the right, also past where its print ran into the rule.
const CELL_OUT = { x: 2, y: 3 };
const ORIGIN = 2;                   // pt: rows of one scheme page this far apart in their origins are misplaced against each other

type Obj = { id: string; t: string; x: number; y: number; w?: number; rot?: number; k?: string; part?: string | null; far?: boolean; long?: boolean; role?: string;
  cols?: number[]; cells?: { r: number; c: number; cs?: number; children: Obj[] }[]; children?: Obj[] };
type Frame = { objects?: Obj[]; marks?: string | null; same?: string; source?: { page: number; at: [number, number] }[] };

export function structureCheck(ctx: QuestionContext): { failures: StageFailure[]; counts: Record<string, number> } {
  const spec = ctx.spec(), { question: q, work } = ctx.node("question", () => assembleQuestion(ctx)), failures: StageFailure[] = [];
  const sides = { paper: q.pieces as Record<string, Frame>, ms: q.ms as Record<string, Frame> };
  const marksOf: Record<"paper" | "ms", Set<string>> = { paper: new Set(), ms: new Set() };
  let num = false, column = false, far = 0, long = 0;
  for (const side of ["paper", "ms"] as const) for (const [name, f] of Object.entries(sides[side])) {
    if (side === "ms" && f.marks) marksOf.ms.add(name);
    for (const [o] of walk(f.objects ?? [])) {
      if (o.t === "slot" && o.k === "num") num = true;
      if (o.t === "slot" && o.k === "marks") { marksOf[side].add(o.part ?? name); if (side === "ms") column = true; }
      if (side === "ms" && o.t === "text" && work.objects[o.id]?.mark) { marksOf.ms.add(name); column = true; }
      if (o.t === "group" && o.role === "figure") { if (o.far) far++; if (o.long) long++; }
      if (o.t === "table") {
        const xs = [0];
        for (const w of o.cols ?? []) xs.push(xs[xs.length - 1]! + w);
        for (const c of o.cells ?? []) {
          const w = xs[c.c + (c.cs ?? 1)]! - xs[c.c]!;
          for (const ch of c.children) {
            let x0 = ch.x, y0 = ch.y, x1 = ch.x + (ch.w ?? 0);
            const at = work.objects[ch.id]?.at;
            if (ch.rot && at) {                         // (turned about its top-left corner: its box's corners as turned)
              const a = (ch.rot * Math.PI) / 180, cw = ch.w ?? 0, h = at[3]! - at[1]!, xs = [0, cw * Math.cos(a), -h * Math.sin(a), cw * Math.cos(a) - h * Math.sin(a)];
              const ys = [0, cw * Math.sin(a), h * Math.cos(a), cw * Math.sin(a) + h * Math.cos(a)];
              x0 = ch.x + Math.min(...xs); x1 = ch.x + Math.max(...xs); y0 = ch.y + Math.min(...ys);
            }
            const tb = work.objects[o.id]?.box, cb = work.objects[ch.id]?.box;
            const printedPast = tb && cb ? cb[2]! - (tb[0]! + xs[c.c + (c.cs ?? 1)]!) : 0, printedBefore = tb && cb ? tb[0]! + xs[c.c]! - cb[0]! : 0;
            if (x0 < -Math.max(CELL_OUT.x, printedBefore + CELL_OUT.x / 2) || y0 < -CELL_OUT.y || x1 > w + Math.max(CELL_OUT.x, printedPast + CELL_OUT.x / 2))
              failures.push({ code: "cell", side, piece: name, ids: [ch.id], message: `${ch.id} leaves its cell of ${o.id}` });
          }
        }
      }
    }
  }
  // Each frame is compared alone, so only here is a scheme row set off from the others on its page caught.
  const origins = new Map<number, [string, number]>();
  for (const [name, f] of Object.entries(sides.ms)) if (!name.startsWith("principle:")) for (const r of f.source ?? []) {
    const first = origins.get(r.page);
    if (!first) origins.set(r.page, [name, r.at[0]]);
    else if (Math.abs(first[1] - r.at[0]) > ORIGIN) failures.push({ code: "origin", side: "ms", piece: name, ids: [], message: `${name} starts ${(r.at[0] - first[1]).toFixed(1)} pt along from ${first[0]} on page ${r.page}` });
  }
  if (!num && !spec.whole && !spec.unnumbered) failures.push({ code: "slots", side: "paper", message: "no question number" });
  if (spec.type === "mcq" && !work.options?.kind)
    failures.push({ code: "options", side: "paper", message: `no options found (letters read: ${work.options?.keys.join(" ") || "none"})` });
  if (spec.type === "written") {
    const parents = new Set(spec.parts.map((p) => p.parent).filter(Boolean)), leaves = spec.parts.map((p) => p.label).filter((l) => !parents.has(l));
    const units = new Set(spec.parts.filter((p) => p.marks).map((p) => p.label)), hasMs = spec.msPieces.length > 0;
    for (const side of ["paper", "ms"] as const) {
      if (side === "ms" ? !hasMs || !column : spec.marksApart) continue;
      const marked = marksOf[side], where = side === "ms" ? "scheme" : "paper";
      if (!spec.parts.length || !units.size) {
        if (!marked.size) failures.push({ code: "marks", side, message: `no marks in the ${where}` });
        continue;
      }
      // A mark across a merged row's parts counts for each of them.
      const printedIn = (l: string) => side === "ms" && marked.has(sides.ms[l]?.same ?? "");
      const missing = leaves.filter((l) => !marked.has(l) && !printedIn(l) && ![...marked].some((m) => l.startsWith(`${m}.`)) && (!units.size || units.has(l)));
      if (missing.length) failures.push({ code: "marks", side, message: `no marks for ${missing.join(", ")} in the ${where}` });
    }
    const rows = new Set(spec.msPieces.map((p) => p.key));
    const noRow = leaves.filter((l) => ![...rows].some((r) => l === r || l.startsWith(`${r}.`)) && !rows.has("q"));
    if (noRow.length && hasMs) failures.push({ code: "parts", side: "ms", message: `no marking row for ${noRow.join(", ")}` });
  }
  const entry = paperIndex(ctx.course, spec.paper).questions.find((e) => `${spec.paper}_p${e.part}_q${e.q}` === spec.id);
  if (entry?.sheets_missing?.length)
    failures.push({ code: "sheets", side: "paper", message: `names supplementary sheet ${entry.sheets_missing.join(", ")}, which the paper lacks` });
  return { failures, counts: { far, long } };
}
