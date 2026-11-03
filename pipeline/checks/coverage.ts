// Coverage (docs/converter/6_checks.md, "coverage"): every item in the question's regions accounted for, from the
// ledger.
//   coverage(ctx) -> { failures, counts }; borders(ctx) -> its border failures alone
//   foreignMaterial(question) -> its paper words' material numbers of another question (the coverage stage's)
//   overprinted(question, work) -> its texts with letters printed one over another (the coverage stage's)
// Per side: lost (an item of a piece that no step claimed, or an underline no text took), ink (ink its regions print
// that the page model lost before any step saw it: checks/ink.ts), doubled (the ledger's
// conflicts: bugs by construction), unnamed (a glyph set as text whose character is U+FFFD; a figure draws one as
// printed), furniture (a drawing wholly
// inside a figure's box taken as the page's own furniture, a header's, repeated, a margin's or column rule: a graph's
// upright). On the paper: outside (text
// on the question's pages in no question's regions at all: an index error, rows of it), border (two pieces' regions
// meeting across a printed upright that is not furniture: a ruled table or a figure cut in two), totals (the question's printed
// totals near its regions, not inside another question's, against its marks). A scheme with pieces showing nothing
// but its slots (no text, no figure) is empty (Higher CS 2023 Q1's row taken by Q2's).
// Counts: each side's furniture, slot glyphs, glyphs, drawings and pictures accounted for.

import { mergePieces, SHARE, sharedGroups } from "../structure/shared.ts";
import { isSpace } from "../core/chars.ts";
import { centreAt } from "../core/geom.ts";
import { paperIndex } from "../index/spec.ts";
import type { QuestionContext } from "../run/context.ts";
import type { StageFailure } from "../run/stages.ts";
import { ItemKind, NOBODY, PENDING, Why } from "../structure/claims.ts";
import { claimedSides } from "../structure/region.ts";
import { Furn } from "../measures/furn.ts";
import { inkFailures } from "./ink.ts";
import type { ExportQuestion, Work } from "../assemble/exported.ts";
import { walk } from "../../site/js/core/frame.js";

export const TOTALS_NEAR = 20;      // pt: a printed total this far outside the question's regions is still its
const INSET = 1;                    // pt: a drawing this far inside a figure's box all round lies inside it
export const UPRIGHT = 1.5;         // pt: an upright at most this wide, running SHARE past a border either way (the merge's test), is cut by it
const PAGE_FURNITURE: ReadonlySet<number> = new Set([Furn.REPEATED, Furn.HEADER, Furn.COLUMN_RULE, Furn.MARGIN]);   // (the page's
                                    // own: not a figure's piece hidden under its later fills, Furn.HIDDEN, unseen in print too)
const plural = (n: number, w: string) => `${n} ${w}${n === 1 ? "" : "s"}`;
const UNNAMED = "�";

type Box = readonly [number, number, number, number] | ArrayLike<number>;
const inside = (x: number, y: number, r: Box, pad = 0) => r[0]! - pad <= x && x <= r[2]! + pad && r[1]! - pad <= y && y <= r[3]! + pad;

export function coverage(ctx: QuestionContext): { failures: StageFailure[]; counts: Record<string, number> } {
  const spec = ctx.spec(), failures: StageFailure[] = [], counts: Record<string, number> = {};
  for (const s of claimedSides(ctx)) {
    const side = s.side, c = s.claims;
    const n = { furniture: 0, slot: 0, glyph: 0, drawing: 0, picture: 0 }, lost: string[] = [];
    let text = 0;                                     // (what it shows: text, figures)
    for (const [page, m] of s.members) {
      const g = ctx.page(s.doc, page).glyphs;
      for (const [kind, of, name] of [[ItemKind.GLYPH, m.glyph, "glyph"], [ItemKind.DRAWING, m.drawing, "drawing"], [ItemKind.PICTURE, m.picture, "picture"]] as const) {
        for (let i = 0; i < of.length; i++) {
          if (of[i]! < 0 || (kind === ItemKind.GLYPH && isSpace(g.c[i]!))) continue;
          const why = c.why(kind, page, i), owner = c.owner(kind, page, i);
          if (why === Why.FURNITURE) { n.furniture++; continue; }
          if (owner === NOBODY || owner === PENDING) { lost.push(kind === ItemKind.GLYPH ? `"${g.c[i]}" p${page}` : `${name} ${i} p${page}`); continue; }
          if (why === Why.SLOT) { n.slot++; continue; }
          n[name]++;
          if (why === Why.FIGURE || why === Why.IMAGE) text++;
          if (kind === ItemKind.GLYPH) {
            text++;
            if (g.c[i] === UNNAMED && why !== Why.FIGURE) failures.push({ code: "unnamed", side, message: `an unnamed glyph on page ${page} at ${g.x[i]!.toFixed(1)}, ${g.y[i]!.toFixed(1)}` });
          }
        }
      }
    }
    if (lost.length) failures.push({ code: "lost", side, message: `${lost.length} items no object holds: ${lost.slice(0, 6).join(", ")}${lost.length > 6 ? ", …" : ""}` });
    failures.push(...inkFailures(ctx, side, side === "paper" ? spec.pieces : [...spec.msPieces, ...(spec.head ? [{ key: "head", regions: [spec.head], labels: [] }] : [])]));
    for (const f of s.objects) {                      // (a figure's own drawing taken as the page's furniture: the page's
      if (f.kind !== "figure") continue;              //  furniture runs across it, never wholly inside: )
      const ds = ctx.page(s.doc, f.page).drawings, held: number[] = [], reason = ctx.measures(s.doc).furniture[f.page]!.drawing;
      for (let d = 0; d < ds.n; d++) {
        const b = ds.box.subarray(4 * d, 4 * d + 4);
        if (PAGE_FURNITURE.has(reason[d]!) && b[0]! > f.box[0] + INSET && b[1]! > f.box[1] + INSET && b[2]! < f.box[2] - INSET && b[3]! < f.box[3] - INSET) held.push(d);
      }
      if (held.length) failures.push({ code: "furniture", side, message: `${plural(held.length, "drawing")} inside a figure taken as the page's furniture, left out of it (page ${f.page}: ${held.slice(0, 6).join(", ")})` });
    }
    for (const x of c.conflicts) failures.push({ code: "doubled", side, message: `${["glyph", "drawing", "picture"][x.kind] ?? "item"} ${x.id} on page ${x.page}: claimed by ${x.owner}, then by ${x.refused}` });
    if (side === "ms" && spec.msPieces.length && !text) failures.push({ code: "ms_empty", side, message: "the scheme shows nothing but its slots" });
    for (const [k, v] of Object.entries(n)) counts[`${side}.${k}`] = v;
  }
  // the paper: text in no question's regions on its pages; its printed totals against its marks
  const file = paperIndex(ctx.course, spec.paper), mine = file.questions.find((q) => `${spec.paper}_p${q.part}_q${q.q}` === spec.id);
  const doc = `${spec.paper}_paper` as const, m = ctx.measures(doc), pages = [...new Set(spec.pieces.flatMap((p) => p.regions.map((r) => r.page)))].sort((a, b) => a - b);
  for (const page of pages) {
    const pg = ctx.page(doc, page), g = pg.glyphs, fu = m.furniture[page]!, areas = file.questions.flatMap((q) => [...q.regions, ...(q.sources ?? []).flatMap((x) => x.regions)].filter((r) => r.page === page).map((r) => r.rect));   // (a source a
                                                    // question names is its: History's, G16)
    const rows = new Map<number, string>();
    for (let k = 0; k < g.n; k++) {
      if (isSpace(g.c[k]!) || fu.glyph[k] !== Furn.NONE) continue;
      if (areas.some((a) => centreAt(g.box, k, a))) continue;
      const y = Math.round(g.y[k]!);
      rows.set(y, (rows.get(y) ?? "") + g.c[k]);
    }
    const parts = new Set(file.questions.flatMap((q) => (q.context?.part ? [q.context.part.replace(/\s/g, "")] : [])));   // (a part's own heading, "Part B"
                                                    // alone on its line: the index read it, between questions)
    for (const [y, t] of rows) if (!parts.has(t)) failures.push({ code: "outside", side: "paper", message: `page ${page} at y ${y}: "${t.slice(0, 60)}" in no question` });
  }
  failures.push(...borders(ctx));
  const others = file.questions.filter((q) => q !== mine).flatMap((q) => q.regions);
  // (a total alone on its line right under another, nothing between in the column, is its section's: "(4)" over
  //  "(20)", old AH Biology's units; the index's paperMarks reads it so too)
  const sectionTotal = (t: (typeof m.totals)[number]) => {
    const g = ctx.page(doc, t.page).glyphs, h = t.box[3] - t.box[1], cy = (t.box[1] + t.box[3]) / 2;
    const near = (k: number, y0: number, y1: number, x: number) => !isSpace(g.c[k]!) && g.box[4 * k + 2]! > x && y0 < (g.box[4 * k + 1]! + g.box[4 * k + 3]!) / 2 && (g.box[4 * k + 1]! + g.box[4 * k + 3]!) / 2 < y1;
    for (let k = 0; k < g.n; k++) if (near(k, cy - h / 2, cy + h / 2, -Infinity) && (g.box[4 * k + 2]! < t.box[0] - 0.5 || g.box[4 * k]! > t.box[2] + 0.5)) return false;
    return m.totals.some((o) => o !== t && o.page === t.page && o.box[3] <= t.box[1] + 1 && t.box[1] - o.box[3] < 1.5 * h
      && Math.abs((o.box[0] + o.box[2]) / 2 - (t.box[0] + t.box[2]) / 2) < 8
      && !Array.from({ length: g.n }, (_, k) => k).some((k) => near(k, o.box[3] - 0.5, t.box[1] + 0.5, Math.min(o.box[0], t.box[0]) - 20)));
  };
  const marks = spec.type === "mcq" ? 1 : spec.marks, printed = m.totals.filter((t) => {
    const cx = (t.box[0] + t.box[2]) / 2, cy = (t.box[1] + t.box[3]) / 2;
    return (mine?.regions ?? []).some((r) => r.page === t.page && inside(cx, cy, r.rect, TOTALS_NEAR)) && !others.some((r) => r.page === t.page && inside(cx, cy, r.rect))
      && !sectionTotal(t);
  }).map((t) => t.value);
  const lastOfPart = mine && !file.questions.some((q) => q.part === mine.part && q.q > mine.q), rest = lastOfPart ? file.questions.filter((q) => q.part === mine.part && q !== mine) : [];
  const partTotal = lastOfPart ? rest.reduce((t, q) => t + q.marks, mine.marks) : null;   // (its part's total under its last question:
                                                    // old Higher History's "(30)" closing each Special Topic; the index's facts read it so too)
  const closing = lastOfPart && !m.totals.some((t) => rest.some((q) => q.regions.some((r) => r.page === t.page && inside((t.box[0] + t.box[2]) / 2, (t.box[1] + t.box[3]) / 2, r.rect))));   // (the only one
                                                    // of its part: old Higher Business Management 2013's "(50)", its Q1 gone from the sum)
  if (!closing && printed.some((v) => v !== marks && v !== partTotal)) failures.push({ code: "totals", side: "paper", message: `printed totals ${printed.join(", ")} against the question's ${marks} marks` });
  counts.totals = printed.length;
  return { failures, counts };
}

/** the paper's borders between two pieces through a printed upright that is not furniture, a ruled table's or a
 *  figure's: the index cut the part there */
export function borders(ctx: QuestionContext): StageFailure[] {
  const spec = ctx.spec(), doc = `${spec.paper}_paper` as const, m = ctx.measures(doc), out: StageFailure[] = [];
  const pieces = mergePieces(spec.pieces, sharedGroups(ctx, doc, spec.pieces).groups).pieces;   // (a figure across parts merged them: no cut)
  const regs = pieces.flatMap((p, i) => p.regions.map((r) => ({ i, r })));
  for (const a of regs) for (const b of regs) {
    if (b.i <= a.i || a.r.page !== b.r.page || Math.abs(a.r.rect[3] - b.r.rect[1]) > 1) continue;
    const y = (a.r.rect[3] + b.r.rect[1]) / 2, x0 = Math.max(a.r.rect[0], b.r.rect[0]), x1 = Math.min(a.r.rect[2], b.r.rect[2]);
    const ds = ctx.page(doc, a.r.page).drawings, why = m.furniture[a.r.page]!.drawing, cut: number[] = [];
    for (let d = 0; d < ds.n; d++) {
      const bx = ds.box.subarray(4 * d, 4 * d + 4);
      if (why[d] === Furn.NONE && bx[2]! - bx[0]! <= UPRIGHT && bx[0]! > x0 && bx[2]! < x1 && bx[1]! <= y - SHARE && bx[3]! >= y + SHARE) cut.push(d);
    }
    if (cut.length) out.push({ code: "border", side: "paper", message: `${pieces[a.i]!.key} and ${pieces[b.i]!.key} part on page ${a.r.page} at y ${y.toFixed(1)}, through ${plural(cut.length, "printed upright")} (${cut.slice(0, 6).join(", ")})` });
  }
  return out;
}

/** a material number ("Q1A", "Q7": a map's or a diagram's, as the papers number them) in the question's paper words that
 *  is another question's: a region given to the wrong question (: Higher Geography 2016's maps, passed as
 *  ok). Keyed on the numbering alone, not on the word before it, so a quartile "Q3" or a quarter "Q1" is listed too (AH
 *  Statistics 2021-22 Q1, N5 Economics 2021 Q2): a verdict clears them */
const MATERIAL = /(?<![\w.])Q(\d{1,2})[A-Z]?(?!\w)/g;
export function foreignMaterial(q: Pick<ExportQuestion, "source" | "pieces">): StageFailure[] {
  const found = new Set<string>(), ids: string[] = [];
  let piece: string | undefined;
  for (const [key, frame] of Object.entries(q.pieces)) for (const [o] of walk(frame.objects ?? [])) {
    if (o.t !== "text" || !o.id) continue;
    const s = (o.paras ?? []).flatMap((p) => p.runs.map((r) => r.s ?? "")).join(""), mine = [...s.matchAll(MATERIAL)].filter((m) => Number(m[1]) !== q.source.q);
    if (!mine.length) continue;
    for (const m of mine) found.add(m[0]);
    ids.push(o.id); piece ??= key;
  }
  return found.size ? [{ code: "foreign", side: "paper", ...(piece ? { piece } : {}), ids, message: `material numbered for another question (${[...found].join(", ")}) in question ${q.source.q}: a region given to the wrong question?` }] : [];
}

/** two letters or digits printed one over the other by OVERPRINT of the narrower's width, on one baseline (as the
 *  drawn text's characters pair with the printed letters, in order): a label printed twice, a copy over the other,
 *  read as two ("11000" for 100: revised AH Biology 2014 Q1) */
const OVERPRINT = 0.75;             // (in the empty gap: of 10.8 million such pairs in the bank, that label's at 0.85-0.94, the
                                    // next a condensed "mi" at 0.59)
export function overprinted(q: Pick<ExportQuestion, "pieces" | "ms" | "ms_head">, work: Work): StageFailure[] {
  const out: StageFailure[] = [];
  for (const [side, frames] of [["paper", q.pieces], ["ms", { ...(q.ms ?? {}), ...(q.ms_head ? { head: q.ms_head } : {}) }]] as const)
    for (const [piece, frame] of Object.entries(frames)) for (const [o] of walk(frame.objects ?? [])) {
      const lb = o.t === "text" && o.id ? work.objects[o.id]?.lb : undefined;
      if (!lb) continue;
      const cs = [...(o.paras ?? []).flatMap((p) => p.runs.map((r) => r.s ?? "")).join("")].filter((c) => c.trim());
      if (cs.length !== lb.length / 4) continue;      // (not paired one for one: an override's)
      for (let i = 0; i + 1 < cs.length; i++) {
        if (!/[\p{L}\p{N}]/u.test(cs[i]!) || !/[\p{L}\p{N}]/u.test(cs[i + 1]!) || Math.abs(lb[4 * i + 3]! - lb[4 * i + 7]!) > 1) continue;
        const w = Math.min(lb[4 * i + 2]! - lb[4 * i]!, lb[4 * i + 6]! - lb[4 * i + 4]!), over = Math.min(lb[4 * i + 2]!, lb[4 * i + 6]!) - Math.max(lb[4 * i]!, lb[4 * i + 4]!);
        if (w > 0.5 && over >= OVERPRINT * w) { out.push({ code: "overprinted", side, piece, ids: [o.id!], message: `"${cs.join("")}": letters printed one over another, read as two` }); break; }
      }
    }
  return out;
}
