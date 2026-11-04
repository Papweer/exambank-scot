// Rules A and B at the index (docs/converter/2_index.md, "Settling the regions": the region adjustments, made
// once where the regions are made): each question's pieces as they are converted.
//   settlePaper(ix, q, parts) -> parts with the stem's and parts' regions settled
//   handTops(parts, tops) -> parts with each part's top on a page placed by hand (index_overrides.json's "top"), the piece
//     before it on that page ending there
//   settleSchemes(ms, written) -> each written question's scheme area, boundaries between questions on one page kept
//     to the table's rules; settleRows(ms, area, parts) -> parts with the scheme rows settled
//   settleHead(ms, first) -> the header row over the question's first scheme row (a frame of its own), or null
//   clearHeads(ms, lists, heads): scheme regions end where another question's head begins on their page
// The paper side: a band of the question's area no part's region covers goes to the piece running on from the page
// before (a figure reaching up into it, or a drawing of the region under it crossing up into it: that region's); on
// its first page, a band holding words above the first part goes to that part (old AH Mathematics 2011 Q4's matrix
// row). A boundary between two parts moves up above a lone item just over it that touches the part below (2019's
// outlined powers). The scheme side: a question's boundary with the next on one page moves up to the table's rule
// above the next one's first line, when that line stands above its number; a row's boundary with the next moves up to
// the rule over the next row's first lines, or with no rule above a line it would cut; a band above the first row is
// a row of its own for the whole question ("q"), unless it is thinner than LEAD_MIN and holds words (the first row's
// own line); a page's repeated table header is no part of a row run on.

import { isSpace, strip } from "../core/chars.ts";
import { Code, PipelineError } from "../core/errors.ts";
import { centreAt, centreIn, type Box } from "../core/geom.ts";
import { r2Even as r2 } from "../core/geom.ts";
import { DrawKind } from "../pdf/paths.ts";
import type { PageModel } from "../pdf/page.ts";
import { Furn } from "../measures/furn.ts";
import { empty, wordsIn, type IxDoc } from "./doc.ts";
import { LABEL_START } from "./numbers.ts";
import type { QuestionParts } from "./parts.ts";
import type { Question, Region } from "./questions.ts";
import type { SchemeQuestion } from "./scheme.ts";

export const GAP = 2.0;             // pt: a band thinner than this between an area's top and the first region is none
export const LEAD_MIN = 10.0;       // pt: a band above a scheme's first row thinner than this, holding words, is that row's line
export const SNAP = 40.0;           // pt: a scheme boundary moves up to a table rule at most this far above it
export const LONE = 14.0;           // pt: an item alone on its line this close above a parts' boundary may be the next part's
export const TOUCH = 6.0;           // pt: ... when the next part's ink reaches within this of its foot
export const TALL = 20.0;           // pt: an item taller than this is no glyph (a rule, a figure)
export const FRAME = 6.0;           // pt: the rule opening the table may lie this far above the band before a first part
export const CUT = 1.5;             // pt: a glyph reaching this far across a boundary both ways is a line it cuts
export const HEAD_GAP = 3.0;        // pt: a scheme's header row ends this close above its first row, or anywhere above it
export const HEAD_JOIN = 4.0;       // pt: a header's drawings this close one under another are one header
export const ROW_RULE = 0.4;        // of the page's width: a row's rule spans this much
export const JOINTS = 0.8;          // of its span: a row's rule draws this much (gaps at the columns' joints)

interface Lab { page: number; box: Box }
interface Piece { key: string; regions: Region[]; labels: Lab[] }
type R = [number, number, number, number];

const copy = (rs: readonly Region[]): Region[] => rs.map((r) => ({ page: r.page, rect: [...r.rect] as R }));
const boxAt = (b: ArrayLike<number>, i: number): R => [b[4 * i]!, b[4 * i + 1]!, b[4 * i + 2]!, b[4 * i + 3]!];   // (item i's of 4n)

/** the heights of a page's row rules: level rules spanning ROW_RULE of the page, JOINTS of it drawn */
export function rowRuleYs(pg: PageModel): number[] {
  const rules = pg.rules();
  return Array.from(rules.rowRules(ROW_RULE * pg.w, JOINTS), (i) => rules.levels.at[i]!);
}

/** some word of the page lies in the band */
function inked(ix: IxDoc, band: Region): boolean {
  const [x0, y0, x1, y1] = band.rect;
  return ix.page(band.page).words.some((w) => w.box[3] > y0 + 0.5 && w.box[1] < y1 - 0.5 && w.box[2] > x0 && w.box[0] < x1);
}

/** a picture or a drawing outside furniture crossing the line at y by more than CUT both ways */
function crossed(ix: IxDoc, page: number, y: number): boolean {
  const pg = ix.doc.page(page), fu = ix.measures.furniture[page]!.drawing;
  for (let i = 0; i < pg.pictures.n; i++) if (pg.pictures.box[4 * i + 1]! < y - CUT && pg.pictures.box[4 * i + 3]! > y + CUT) return true;
  for (let d = 0; d < pg.drawings.n; d++) if (!fu[d] && pg.drawings.box[4 * d + 1]! < y - CUT && pg.drawings.box[4 * d + 3]! > y + CUT) return true;
  return false;
}

const headerish = (why: number) => why === Furn.HEADER || why === Furn.REPEATED;

/** a scheme page's band less the repeated header at its top: as it is unless all its text is that header's and it
 *  holds no picture; else what lies under the header if anything is drawn there (a row run on's empty foot), or null */
function pastHeader(ms: IxDoc, band: Region): Region | null {
  const pg = ms.doc.page(band.page), fu = ms.measures.furniture[band.page]!, g = pg.glyphs, ds = pg.drawings, [x0, y0, x1, y1] = band.rect;
  const within = (b: ArrayLike<number>, top = y0) => { const cx = (b[0]! + b[2]!) / 2, cy = (b[1]! + b[3]!) / 2; return x0 <= cx && cx <= x1 && top <= cy && cy <= y1; };
  const text: number[] = [];
  for (let k = 0; k < g.n; k++) if (!isSpace(g.c[k]!) && within(boxAt(g.box, k))) text.push(k);
  if (!text.length || text.some((k) => !headerish(fu.glyph[k]!))) return band;
  for (let i = 0; i < pg.pictures.n; i++) if (within(boxAt(pg.pictures.box, i))) return band;
  let foot = Math.max(...text.map((k) => g.box[4 * k + 3]!));
  for (let d = 0; d < ds.n; d++) if (within(boxAt(ds.box, d)) && headerish(fu.drawing[d]!)) foot = Math.max(foot, ds.box[4 * d + 3]!);
  for (let d = 0; d < ds.n; d++) if (!fu.drawing[d] && within(boxAt(ds.box, d), foot)) return { page: band.page, rect: [x0, foot, x1, y1] };
  return null;
}

/** each band of the area no piece covers goes to the piece running on from the page before; with lead, a band above
 *  the first region on the first page is a piece of its own (a scheme's row for the whole question) */
function fillGaps(ix: IxDoc, pieces: Piece[], area: readonly Region[], lead: string | null): Piece[] {
  if (!pieces.length || !area.length) return pieces;
  const firstPage = Math.min(...area.map((s) => s.page));
  const ordered = [...area].sort((a, b) => a.page - b.page || a.rect[1] - b.rect[1]);
  for (const sg of ordered) {
    const pno = sg.page, [x0, top, x1, bottom] = sg.rect;
    const onPage = pieces.flatMap((p) => p.regions.filter((r) => r.page === pno).map((r) => ({ y: r.rect[1], p, r }))).sort((a, b) => a.y - b.y);
    const firstTop = onPage.length ? onPage[0]!.y : bottom;
    if (firstTop - top <= GAP) continue;
    const band: Region = { page: pno, rect: [x0, top, x1, firstTop] };
    if (empty(ix, pno, band.rect, !lead)) continue;   // (G4: a band holding only furniture, a "(continued)" line, is no
                                                      // piece's; a paper's rules are content, a scheme's are not)
    const before = pieces.flatMap((p) => p.regions.filter((r) => r.page < pno).map((r) => ({ at: [r.page, r.rect[1]] as const, p })))
      .sort((a, b) => a.at[0] - b.at[0] || a.at[1] - b.at[1]);
    const raise = () => { const r = onPage[0]!.r; r.rect = [r.rect[0], top, r.rect[2], r.rect[3]]; };
    if (pno === firstPage || !before.length) {
      if (lead && pno === firstPage && onPage.length && firstTop - top < LEAD_MIN && inked(ix, band)) raise();
      else if (lead && pno === firstPage) pieces.unshift({ key: lead, regions: [band], labels: [] });
      else if (!lead && pno === firstPage && onPage.length && inked(ix, band)) raise();
    } else if (!lead && onPage.length && (onPage[0]!.p === before[before.length - 1]!.p || crossed(ix, pno, firstTop))) raise();
    else {
      const kept = lead ? pastHeader(ix, band) : band;
      if (kept) before[before.length - 1]!.p.regions.push(kept);
    }
  }
  for (const p of pieces) p.regions.sort((a, b) => a.page - b.page || a.rect[1] - b.rect[1]);
  return pieces;
}

/** a boundary between two parts on a page moved up above what the part below prints over it: an item just above,
 *  alone on its line in the part above and touching the part below's ink */
function snapParts(ix: IxDoc, pieces: Piece[]): void {
  const regions = pieces.flatMap((p) => p.regions.map((r) => ({ p, r }))), byPage = new Map<number, R[]>();
  const itemsOf = (page: number): R[] => {         // (a page's glyphs and shapes outside furniture, read once)
    let items = byPage.get(page);
    if (items) return items;
    const pg = ix.doc.page(page), fu = ix.measures.furniture[page]!, g = pg.glyphs, ds = pg.drawings;
    items = [];
    for (let k = 0; k < g.n; k++) if (!isSpace(g.c[k]!) && !fu.glyph[k]) items.push(boxAt(g.box, k));
    for (let d = 0; d < ds.n; d++) if (ds.kind[d] === DrawKind.SHAPE && !fu.drawing[d]) items.push(boxAt(ds.box, d));
    byPage.set(page, items);
    return items;
  };
  for (const a of regions) {
    for (const b of regions) {
      if (a.p === b.p || a.r.page !== b.r.page || Math.abs(a.r.rect[3] - b.r.rect[1]) > 0.5) continue;
      const items = itemsOf(a.r.page), yB = b.r.rect[1];
      const upper = items.filter((x) => centreIn(x, a.r.rect)), lower = items.filter((x) => centreIn(x, b.r.rect));
      const lone = upper.filter((x) => yB - LONE <= (x[1] + x[3]) / 2 && x[3] - x[1] <= TALL
        && !upper.some((o) => o !== x && Math.min(o[3], x[3]) - Math.max(o[1], x[1]) > 0.3 * (x[3] - x[1]))
        && lower.some((o) => o[0] < x[2] + 2 && o[2] > x[0] - 2 && o[1] < x[3] + TOUCH && o[3] > x[1]));
      if (!lone.length) continue;
      const y = r2(Math.min(...lone.map((x) => x[1])) - 0.5), moving = upper.filter((x) => (x[1] + x[3]) / 2 >= y);
      if (y > a.r.rect[1] + 2 && moving.every((x) => lone.includes(x))) { a.r.rect = [a.r.rect[0], a.r.rect[1], a.r.rect[2], y]; b.r.rect = [b.r.rect[0], y, b.r.rect[2], b.r.rect[3]]; }
    }
  }
}

/** a boundary between two scheme rows on a page moved up to the table's rule above it when text starts between them
 *  (a row's first lines set above its label), or, with no rule, above a line it would cut */
function snapRows(ms: IxDoc, pieces: Piece[]): void {
  const regions = pieces.flatMap((p) => p.regions.map((r) => ({ p, r })));
  for (const a of regions) {
    for (const b of regions) {
      if (a.p === b.p || a.r.page !== b.r.page || Math.abs(a.r.rect[3] - b.r.rect[1]) > 0.5) continue;
      const yB = b.r.rect[1], pg = ms.doc.page(b.r.page), ys = rowRuleYs(pg), g = pg.glyphs;
      // (a row run on to a ruled page is closed by a rule: a continuation with none between its top and the next row
      // is the next row's top, its text that row's, old AH Chemistry 2013 Q13 (b)'s unacceptable answers)
      if (ys.length && a.p.regions.indexOf(a.r) > 0 && !ys.some((y) => a.r.rect[1] + 2 < y && y < yB + 1)) {   // (a rule on the boundary closes it)
        b.r.rect = [b.r.rect[0], a.r.rect[1], b.r.rect[2], b.r.rect[3]]; a.r.rect = [a.r.rect[0], a.r.rect[1], a.r.rect[2], a.r.rect[1]];
        continue;
      }
      const labs = b.p.labels.filter((l) => l.page === b.r.page && b.r.rect[1] - 2 <= l.box[1] && l.box[1] <= b.r.rect[3]).sort((x, y) => x.box[1] - y.box[1]);
      const below = labs.length ? labs[0]!.box[1] + labs[0]!.box[3] : yB * 2 + 4;   // (twice the label's centre)
      if (ys.some((y) => yB - 2 <= y && 2 * y <= below)) continue;                // (a rule on the boundary or above the label: as ruled)
      const low = a.p.key === "q" ? a.r.rect[1] - FRAME : Math.max(a.r.rect[1] + 2, ...a.p.labels.filter((l) => l.page === a.r.page && l.box[1] <= a.r.rect[3]).map((l) => l.box[1]));   // (before the
                                                      // first part: the rule opening the table counts; never over the row's own label: N5 Engineering Science 2014 Q6's
                                                      // (a), a point under its rule, its row emptied by (b)'s boundary, no rule between them)
      const near = ys.filter((y) => Math.max(yB - SNAP, low) < y && y < yB), y = near.length ? Math.max(...near) : null;
      let at: number | null = null;
      const tops: number[] = [];
      for (let k = 0; k < g.n; k++) if (!isSpace(g.c[k]!)) tops.push(k);
      const cutting = (yc: number) => tops.filter((k) => g.box[4 * k + 1]! < yc - CUT && g.box[4 * k + 3]! > yc + CUT   // (the tops of the
        && b.r.rect[0] <= (g.box[4 * k]! + g.box[4 * k + 2]!) / 2 && (g.box[4 * k]! + g.box[4 * k + 2]!) / 2 <= b.r.rect[2]).map((k) => g.box[4 * k + 1]!);   //  glyphs it cuts)
      if (y !== null && tops.some((k) => y < g.box[4 * k + 1]! && g.box[4 * k + 1]! < yB)) at = Math.max(r2(y - 2), a.r.rect[1]);
      else if (y === null) {
        const cut = cutting(yB);
        if (cut.length && Math.min(...cut) - 1 > a.r.rect[1] + 2) at = r2(Math.min(...cut) - 1);
      }
      if (at !== null) { a.r.rect = [a.r.rect[0], a.r.rect[1], a.r.rect[2], at]; b.r.rect = [b.r.rect[0], at, b.r.rect[2], b.r.rect[3]]; }
      // (never across a line: a mark set a little above its row's label, old Higher Physics 2012 Q27 (b)(iii)(A)'s "2●")
      const across = cutting(b.r.rect[1]);
      if (across.length && Math.min(...across) - 1 > a.r.rect[1] + 2) { const up = r2(Math.min(...across) - 1); a.r.rect = [a.r.rect[0], a.r.rect[1], a.r.rect[2], up]; b.r.rect = [b.r.rect[0], up, b.r.rect[2], b.r.rect[3]]; }
    }
  }
}

/** labels go to the piece whose regions hold them (a parent without regions prints its label on its first child's line) */
function attach(pieces: Piece[], labels: (Lab & { part: string })[]): void {
  for (const l of labels) {
    const p = pieces.find((x) => x.regions.some((r) => r.page === l.page && centreIn(l.box, r.rect, 1)));
    if (p) p.labels.push(l);
  }
}

/** rule B4: a drawing or picture whose centre is in the region but which prints past its sides (graph paper into the
 *  marks column, a mock web page wider than its region) widens the region to it; and past its foot, with foot (a
 *  question's: what lies below is no other part's) */
export function reach(ix: IxDoc, r: Region, foot = false): void {
  const pg = ix.doc.page(r.page), fu = ix.measures.furniture[r.page]!.drawing, ds = pg.drawings, pics = pg.pictures;
  const grow = (b: ArrayLike<number>, i: number) => {
    if (!centreIn(boxAt(b, i), r.rect)) return;
    r.rect = [Math.min(r.rect[0], r2(b[4 * i]!)), r.rect[1], Math.max(r.rect[2], r2(b[4 * i + 2]!)), foot ? Math.max(r.rect[3], r2(b[4 * i + 3]!)) : r.rect[3]];
  };
  for (let d = 0; d < ds.n; d++) if (!fu[d]) grow(ds.box, d);
  for (let i = 0; i < pics.n; i++) grow(pics.box, i);
}

export function settlePaper(ix: IxDoc, q: Question, parts: QuestionParts): QuestionParts {
  if (!parts.parts.length) return parts;
  const pieces: Piece[] = [];
  if (parts.stem.length) pieces.push({ key: "", regions: copy(parts.stem), labels: [] });
  for (const p of parts.parts) if (p.regions.length) pieces.push({ key: p.label, regions: copy(p.regions), labels: [] });
  snapParts(ix, fillGaps(ix, pieces, q.regions, null));
  for (const p of pieces) p.regions = p.regions.filter((r, i) => i === 0 || !empty(ix, r.page, r.rect));   // (G4: a part's
                                                    // continuation holding only furniture, "4. (continued)", is none)
  for (const p of pieces) for (const r of p.regions) reach(ix, r);
  const of = new Map(pieces.map((p) => [p.key, p.regions]));
  return { ...parts, stem: of.get("") ?? [], parts: parts.parts.map((p) => ({ ...p, regions: of.get(p.label) ?? p.regions })) };
}

export function handTops(parts: QuestionParts, tops: readonly { part: string; page: number; y: number }[]): QuestionParts {
  if (!tops.length) return parts;
  const pieces = [{ key: "", regions: copy(parts.stem) }, ...parts.parts.map((p) => ({ key: p.label, regions: copy(p.regions) }))];
  for (const t of tops) {
    const own = pieces.find((p) => p.key === t.part)?.regions.find((r) => r.page === t.page);
    if (!own) throw new PipelineError(Code.BAD_INPUT, `index_overrides.json: no part ${t.part} on page ${t.page}`);
    const was = own.rect[1], before = pieces.flatMap((p) => p.regions).filter((r) => r !== own && r.page === t.page && r.rect[1] < was)
      .sort((a, b) => b.rect[1] - a.rect[1])[0];   // (the region over it, ending at its top)
    if (!before || before.rect[1] >= t.y || t.y >= own.rect[3]) throw new PipelineError(Code.BAD_INPUT, `index_overrides.json: part ${t.part}'s top ${t.y} not between the region over it and its foot`);
    before.rect = [before.rect[0], before.rect[1], before.rect[2], t.y];
    own.rect = [own.rect[0], t.y, own.rect[2], own.rect[3]];
  }
  const of = new Map(pieces.map((p) => [p.key, p.regions]));
  return { ...parts, stem: of.get("")!, parts: parts.parts.map((p) => ({ ...p, regions: of.get(p.label)! })) };
}

/** each written question's scheme area (copies), a boundary between two questions on one page moved up to the table's
 *  rule above the later one when its first line stands above its number, never above the earlier one's text */
export function settleSchemes(ms: IxDoc, written: readonly SchemeQuestion[]): Map<string, Region[]> {
  const segs = new Map(written.map((w) => [`${w.part}_${w.q}`, copy(w.regions)]));
  // (G5: a question's row starts at the row rule over its number, its notes printed above the number line in the
  // row's other columns, old AH Physics 2007 Q1's "No c or limits ⇒ max (½)"; a continuation of the question before
  // with no rule closing it under that rule gives way, old AH Physics 2009 Q4 before Q5's '"SHOW" question')
  for (const [k, rs] of segs) {
    const first = rs[0];
    if (!first) continue;
    const page = ms.page(first.page), y0 = first.rect[1], g = ms.doc.page(first.page).glyphs, fu = ms.measures.furniture[first.page]!;
    const rule = page.rules.filter((r) => y0 - SNAP < r.y1 && r.y1 < y0 - 0.5 && r.y1 >= page.top - 1).sort((a, b) => b.y1 - a.y1)[0];   // (never into the page's header)
    if (!rule) continue;
    const top = rule.y1 + 0.1;
    let inked = false, header = false;                // (the table's header over its first row, its titles' second line no furniture: not
    for (let j = 0; j < g.n && !header; j++) {        //  the row's: N5 Mathematics 2014 MS. A box of the row's own stands there: old Higher 2009)
      if (isSpace(g.c[j]!) || g.ink[4 * j + 1]! <= top || g.ink[4 * j + 3]! >= y0 + 0.5) continue;
      if (headerish(fu.glyph[j]!)) header = true; else if (!fu.glyph[j]) inked = true;
    }
    if (!inked || header) continue;
    const before = [...segs].flatMap(([o, os]) => o === k ? [] : os.map((r, i) => ({ r, i })).filter(({ r }) => r.page === first.page && r.rect[1] < y0 && r.rect[3] > top));
    // (a row of its own, a rule closing it, opening with a part's label: the last of the question before, N5 Economics 2019
    //  Q5 (d)(ii) atop Q6's page; a note or a table's header stands there for this one, old Higher Mathematics 2014 Q4's)
    const closed = page.rules.some((r) => Math.abs(r.y1 + 0.1 - y0) <= 0.5) && LABEL_START.test(strip(wordsIn(page, [first.rect[0], top, first.rect[2], y0])[0]?.text ?? ""));
    if (before.some(({ r, i }) => i === 0 || closed || (r.rect[1] < top - 2 && !empty(ms, r.page, [r.rect[0], r.rect[1], r.rect[2], top], false)))) continue;   // (the question
                                                      // before's own rows above it there: as ruled; a run-on holding nothing there, the last of Paper 1's
                                                      // area running to Paper 2's first, gives way: old Higher Mathematics 2009's 2.01 box)
    for (const { r } of before) r.rect = [r.rect[0], r.rect[1], r.rect[2], Math.min(r.rect[3], r.rect[1])];
    first.rect = [first.rect[0], top, first.rect[2], first.rect[3]];
  }
  for (const [k, rs] of segs) segs.set(k, rs.filter((r, i) => i === 0 || r.rect[3] - r.rect[1] > 0.5));
  const order = [...segs].flatMap(([k, rs]) => rs.map((r) => ({ k, r }))).sort((a, b) => a.r.page - b.r.page || a.r.rect[1] - b.r.rect[1]);
  for (let i = 0; i + 1 < order.length; i++) {
    const a = order[i]!, b = order[i + 1]!;
    if (a.r.page !== b.r.page || a.k === b.k || a.r.rect[3] < b.r.rect[1] - 1) continue;
    const pg = ms.doc.page(b.r.page), yB = b.r.rect[1], g = pg.glyphs;
    const near = rowRuleYs(pg).filter((y) => Math.max(yB - SNAP, a.r.rect[1] + 2) < y && y < yB);
    if (!near.length) continue;
    const y = Math.max(...near);
    let above = false, own = false;
    for (let k = 0; k < g.n; k++) {
      if (isSpace(g.c[k]!)) continue;
      const t = g.box[4 * k + 1]!, f = g.box[4 * k + 3]!;
      if (y < t && t < yB) above = true;
      if (a.r.rect[1] < t && f < y) own = true;
    }
    if (above && own) { const at = r2(y - 2); a.r.rect = [a.r.rect[0], a.r.rect[1], a.r.rect[2], at]; b.r.rect = [b.r.rect[0], at, b.r.rect[2], b.r.rect[3]]; }
  }
  return segs;
}

/** the scheme rows settled (read in the question's settled area): a band above the first row the question's own row
 *  ("q"), the rows' boundaries kept to the table's rules */
export function settleRows(ms: IxDoc, area: readonly Region[], parts: QuestionParts): QuestionParts {
  let pieces: Piece[] = [...parts.ms].filter(([, rs]) => rs.length).map(([key, rs]) => ({ key, regions: copy(rs), labels: [] }));
  if (!pieces.length && area.length) pieces = [{ key: "q", regions: copy(area), labels: [] }];
  attach(pieces, [...parts.msLab].map(([part, l]) => ({ part, page: l.page, box: l.rect })));
  pieces = fillGaps(ms, pieces, area, "q");
  snapRows(ms, pieces);
  for (const p of pieces) p.regions = p.regions.filter((r, i) => r.rect[3] - r.rect[1] > 0.5 && (i === 0 || !empty(ms, r.page, r.rect, false)));   // (a
                                                    // continuation given up, or holding only furniture and rules: G4)
  return { ...parts, ms: new Map(pieces.map((p) => [p.key, p.regions])) };
}

/** each list's scheme regions (a question's area, its rows) end where another question's head begins inside them: the
 *  header band printed over the next question's table at a page's top is never the row before running on (Higher
 *  History 2026 Q2's last region was page 5's band over Q3, drawn as a stray grey band at the foot of its row); a
 *  region left holding only furniture and rules is dropped, never a list's first */
export function clearHeads(ms: IxDoc, lists: Region[][], heads: readonly Region[]): void {
  for (const rs of lists) {
    for (let i = rs.length - 1; i >= 0; i--) {
      let r = rs[i]!;
      for (const h of heads) {
        if (h.page !== r.page || h.rect[1] <= r.rect[1] + 0.5 || h.rect[1] >= r.rect[3] - 0.5) continue;   // (a head starting inside it)
        r = { ...r, rect: [r.rect[0], r.rect[1], r.rect[2], h.rect[1]] };
      }
      if (i > 0 && (r.rect[3] - r.rect[1] <= 0.5 || empty(ms, r.page, r.rect, false))) rs.splice(i, 1);
      else rs[i] = r;
    }
  }
}

/** the header row printed over a question's first scheme row: the header drawings nearest above it (clustered one
 *  under another within HEAD_JOIN), grown to the rules and shading they overlap (a cell's shading reaches past its
 *  titles' rows), or null (a scheme printing none: old AH Mathematics). Where no header is marked, a shaded band with no
 *  words in it is one where it ends within HEAD_GAP of the first row's top: Higher History's grey band over each page's table (its
 *  furniture repeated, not header, having no titles; where a section's heading pushes it down, no furniture at all) */
export function settleHead(ms: IxDoc, first: Region | undefined): Region | null {
  if (!first) return null;
  const pg = ms.doc.page(first.page), fu = ms.measures.furniture[first.page]!.drawing, ds = pg.drawings, top = first.rect[1];
  const shaded = (d: number) => ds.kind[d] === DrawKind.SHAPE && ds.fill[d] !== -1 && ds.fill[d] !== 0xFFFFFF;
  const g = pg.glyphs, empty = (d: number) => { for (let k = 0; k < g.n; k++) if (g.c[k]!.trim() && centreAt(g.box, k, boxAt(ds.box, d))) return false; return true; };
  const titleless = (d: number) => (fu[d] === Furn.REPEATED || fu[d] === Furn.NONE) && shaded(d) && Math.abs(ds.box[4 * d + 3]! - top) <= HEAD_GAP && empty(d);
  const all = Array.from({ length: ds.n }, (_, d) => d).filter((d) => ds.box[4 * d + 1]! < top + HEAD_GAP), headers = all.filter((d) => fu[d] === Furn.HEADER);
  const marked = (headers.length ? headers : all.filter(titleless)).map((d) => boxAt(ds.box, d)).sort((a, b) => a[1] - b[1]);   // (a band with no
                                                    // words only where no header is marked: a header's own shaded cell is its)
  if (!marked.length) return null;
  const bands: R[] = [];
  for (const r of marked) {
    const b = bands[bands.length - 1];
    if (b && r[1] <= b[3] + HEAD_JOIN) bands[bands.length - 1] = [Math.min(b[0], r[0]), b[1], Math.max(b[2], r[2]), Math.max(b[3], r[3])];
    else bands.push([...r] as R);
  }
  let band = bands.reduce((a, b) => (b[3] > a[3] ? b : a));
  const ruled = (d: number) => ds.kind[d] !== DrawKind.SHAPE || (ds.fill[d] !== -1 && ds.fill[d] !== 0xFFFFFF);
  for (let grown = true; grown;) {
    grown = false;
    for (let d = 0; d < ds.n; d++) {
      const r = boxAt(ds.box, d);
      if (ruled(d) && r[0] >= band[0] - 1 && r[2] <= band[2] + 1 && r[1] < band[3] - 0.5 && r[3] > band[1] + 0.5 && r[3] <= top + HEAD_GAP && (r[1] < band[1] || r[3] > band[3])) {
        band = [band[0], Math.min(band[1], r[1]), band[2], Math.max(band[3], r[3])];
        grown = true;
      }
    }
  }
  if (ms.page(first.page).rules.some((r) => Math.abs(r.y1 + 0.5 - top) <= 0.6) && band[3] > top) band = [band[0], band[1], band[2], top];   // (a first
                                                    // row starting on a rule, the snap's, under the header: the head ends there, never
                                                    // its first line, N5 Chemistry 2014 MS Q11)
  return { page: first.page, rect: band.map(r2) as R };
}
