// Merged parts (docs/converter/3_structure.md, "Merged parts"): consecutive pieces whose printed content crosses their
// border are one piece, so nothing printed is cut between two parts.
//   sharedGroups(ctx, doc, pieces) -> groups of piece indices (each in order, two or more; most questions none)
//   mergePieces(pieces, groups) -> { pieces, same }: each group one piece under its first's key (its regions and labels
//     all of theirs, in order, regions meeting on a page one); same: each other key -> that first key
// Where two pieces' regions meet on a page (one's foot on the other's top, across from each other), their border
// is crossed by
//   - a drawing or picture, not furniture, reaching SHARE into both (a picture by what its clip shows), or
//   - on a paper, a figure's upright, an axis, reaching CROSSED into both: lines of text tall, its ends on no level rule
//     (a table's end on its rules, run through both rows, drawn for both; a bar in a line of text is a line tall), or
//   - a table cell: two upright rules through the border (their chains: a scheme draws them row by row) with no row
//     rule between them on it (within ON; under half their span ruled), and text in that column on both sides of
//     the border that is more than a label, a number or a mark.
// Nothing else merges: a figure in one part's row used by the next, with nothing across the border, is not merged.

import { isSpace } from "../core/chars.ts";
import type { SourceName } from "../core/course.ts";
import type { PieceSpec } from "../index/spec.ts";
import { bodySize } from "../measures/document.ts";
import type { PageModel } from "../pdf/page.ts";
import { DrawKind } from "../pdf/paths.ts";
import type { QuestionContext } from "../run/context.ts";
import { drawingSubject, glyphSubject, pictureSubject, trace, TRACING } from "../core/trace.ts";

export const SHARE = 6;             // pt either side of the border content must reach to cross it
export const MEET = 2;              // pt: regions this close meet
export const ON = 3;                // pt: a row rule this close to the border is on it (Higher CS 2015's double rules, 4 pt apart)
const LABEL = /^(?:\(?(?:[a-z]|[ivx]{1,5}|[A-H])\)|\d{1,2}\.?|[ivx]{1,5}|[a-z])$/;   // (a label, a number, a mark: no cell's content)
export const COLUMN_MIN = 8;        // pt: narrower gaps between upright rules are no column (a double rule)
const CROSSED = 1, FIGURE_TALL = 4;  // pt past a border; ems: a figure's upright is at least this tall

interface Border { page: number; y: number; x0: number; x1: number; above: number; below: number }   // (above/below: its regions' far edges)

/** an upright a figure draws: lines of text tall (size: the body's), and no table's: a table's end on its level rules */
export function figureUpright(pg: PageModel, d: number, size: number): boolean {
  const ds = pg.drawings, x = (ds.box[4 * d]! + ds.box[4 * d + 2]!) / 2, pc = pg.rules().pieces;
  if (ds.box[4 * d + 3]! - ds.box[4 * d + 1]! < FIGURE_TALL * size) return false;
  const ruled = (y: number) => { for (let p = 0; p < pc.n; p++) if (pc.axis[p] === 0 && Math.abs(pc.at[p]! - y) <= ON && pc.from[p]! - ON <= x && x <= pc.to[p]! + ON) return true; return false; };
  return !(ruled(ds.box[4 * d + 1]!) && ruled(ds.box[4 * d + 3]!));
}

/** where piece a's regions meet piece b's */
function borders(a: PieceSpec, b: PieceSpec): Border[] {
  const out: Border[] = [];
  for (const ra of a.regions) for (const rb of b.regions) {
    if (ra.page !== rb.page || Math.abs(ra.rect[3] - rb.rect[1]) > MEET) continue;
    const x0 = Math.max(ra.rect[0], rb.rect[0]), x1 = Math.min(ra.rect[2], rb.rect[2]);
    if (x1 - x0 > SHARE) out.push({ page: ra.page, y: (ra.rect[3] + rb.rect[1]) / 2, x0, x1, above: ra.rect[1], below: rb.rect[3] });
  }
  return out;
}

/** what crosses a border: a drawing's or picture's ink, a cell with no rule on the border -> why and the item, or null */
function crossed(ctx: QuestionContext, doc: SourceName, b: Border): { why: string; subject: string } | null {
  const pg = ctx.page(doc, b.page), fu = ctx.measures(doc).furniture[b.page], ds = pg.drawings, ps = pg.pictures;
  const across = (bx: ArrayLike<number>, i: number) => bx[4 * i + 1]! <= b.y - SHARE && bx[4 * i + 3]! >= b.y + SHARE && bx[4 * i + 2]! > b.x0 && bx[4 * i]! < b.x1;
  for (let d = 0; d < ds.n; d++) if (ds.kind[d] === DrawKind.SHAPE && !fu?.drawing[d] && across(ds.box, d)) return { why: `drawing ${d}`, subject: drawingSubject(pg, d) };
  if (ctx.course.parse(doc).kind === "paper") {
    const size = bodySize(ctx.measures(doc));
    for (let d = 0; d < ds.n; d++) if (ds.kind[d] === DrawKind.V && !fu?.drawing[d] && ds.box[4 * d + 1]! <= b.y - CROSSED && ds.box[4 * d + 3]! >= b.y + CROSSED
      && ds.box[4 * d + 2]! > b.x0 && ds.box[4 * d]! < b.x1 && figureUpright(pg, d, size)) return { why: `upright ${d}`, subject: drawingSubject(pg, d) };
  }
  for (let p = 0; p < ps.n; p++) if (across(ps.box, p)) return { why: `picture ${p}`, subject: pictureSubject(pg, p) };
  const rl = pg.rules(), ch = rl.chains, pc = rl.pieces, xs: number[] = [];   // (uprights by their chains: a scheme draws them row by row)
  for (let c = 0; c < ch.n; c++) if (ch.axis[c] === 1 && ch.from[c]! <= b.y - SHARE && ch.to[c]! >= b.y + SHARE && ch.at[c]! >= b.x0 - 1 && ch.at[c]! <= b.x1 + 1) xs.push(Math.round(ch.at[c]! * 2) / 2);
  xs.sort((p, q) => p - q);
  const g = pg.glyphs;
  for (let i = 0; i + 1 < xs.length; i++) {
    const l = xs[i]!, r = xs[i + 1]!;
    if (r - l < COLUMN_MIN) continue;
    const cover: [number, number][] = [];             // (the row rules' pieces: a rule drawn with gaps covers its strokes)
    for (let p = 0; p < pc.n; p++) if (pc.axis[p] === 0 && Math.abs(pc.at[p]! - b.y) <= ON) cover.push([Math.max(l, pc.from[p]!), Math.min(r, pc.to[p]!)]);
    cover.sort((p, q) => p[0] - q[0]);
    let ruled = 0, end = l;
    for (const [s, e] of cover) { if (e > end) { ruled += e - Math.max(s, end); end = e; } }
    if (ruled >= 0.5 * (r - l)) continue;
    const lines = [new Map<number, string>(), new Map<number, string>()];   // (the column's lines either side: one cell holding both)
    let first = -1;
    for (let k = 0; k < g.n; k++) {
      if (isSpace(g.c[k]!) || fu?.glyph[k]) continue;
      const cx = (g.box[4 * k]! + g.box[4 * k + 2]!) / 2, cy = (g.box[4 * k + 1]! + g.box[4 * k + 3]!) / 2;
      if (cx <= l || cx >= r || cy <= b.above || cy >= b.below) continue;
      const m = lines[cy < b.y ? 0 : 1]!, base = Math.round(g.y[k]!);
      if (cy > b.y && first < 0) first = k;
      m.set(base, (m.get(base) ?? "") + g.c[k]);
    }
    const content = (m: Map<number, string>) => [...m.values()].some((t) => !LABEL.test(t));
    if (content(lines[0]!) && content(lines[1]!)) return { why: `a cell between rules at ${l} and ${r}`, subject: glyphSubject(pg, first) };
  }
  return null;
}

export function sharedGroups(ctx: QuestionContext, doc: SourceName, pieces: readonly PieceSpec[]): { groups: number[][]; why: string[] } {
  const groups: number[][] = [], why: string[] = [];
  for (let i = 0; i + 1 < pieces.length; i++) {
    if (pieces[i]!.key === "head" || pieces[i + 1]!.key === "head") continue;
    const hit = borders(pieces[i]!, pieces[i + 1]!).map((b) => crossed(ctx, doc, b)).find(Boolean);
    if (!hit) continue;
    why.push(`${pieces[i]!.key}/${pieces[i + 1]!.key}: ${hit.why}`);
    if (TRACING) trace("shared.merge", [hit.subject]);
    const last = groups[groups.length - 1];
    if (last && last[last.length - 1] === i) last.push(i + 1); else groups.push([i, i + 1]);
  }
  return { groups, why };
}

export function mergePieces(pieces: readonly PieceSpec[], groups: readonly number[][]): { pieces: PieceSpec[]; same: Map<string, string> } {
  const same = new Map<string, string>(), into = new Map<number, number>();
  for (const g of groups) for (const k of g.slice(1)) { into.set(k, g[0]!); same.set(pieces[k]!.key, pieces[g[0]!]!.key); }
  const out: PieceSpec[] = [];
  pieces.forEach((p, k) => {
    if (into.has(k)) return;
    const g = groups.find((x) => x[0] === k);
    if (!g) { out.push(p); return; }
    const regions: PieceSpec["regions"] = [];         // (regions meeting on a page: one, as printed)
    for (const r of g.flatMap((j) => pieces[j]!.regions)) {
      const last = regions[regions.length - 1];
      if (last && last.page === r.page && last.doc === r.doc && Math.abs(last.rect[3] - r.rect[1]) <= MEET)
        regions[regions.length - 1] = { ...last, rect: [Math.min(last.rect[0], r.rect[0]), last.rect[1], Math.max(last.rect[2], r.rect[2]), r.rect[3]] };
      else regions.push(r);
    }
    out.push({ key: p.key, regions, labels: g.flatMap((j) => pieces[j]!.labels) });
  });
  return { pieces: out, same };
}
