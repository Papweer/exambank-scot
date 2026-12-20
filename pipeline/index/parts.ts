// A written question's part tree and regions, and its scheme rows (docs/converter/2_index.md, "Parts and scheme rows"):
// labels read in its regions, the figure's letters, callouts and the part's answer items
// dropped, the ninth letter, then the tree; each part's regions from its label's line to the next label; a lead-in or a
// sub-part's heading moved to the part it sets up (the current layout); the scheme's labels read in its rows and
// aligned to the paper's tree.
//   readParts(paper, ms, question, scheme, overrides) -> QuestionParts

import { indexOverrides, labelsAt, type Inject } from "./overrides.ts";
import { isSpace, isUpper, strip } from "../core/chars.ts";
import { clearRun, runs } from "../structure/answers.ts";
import { grids } from "../structure/tables.ts";
import { boxOf, type Box } from "../core/geom.ts";
import { lookOf } from "../pdf/faces.ts";
import { byMarks, pastMark } from "./aftermarks.ts";
import { DrawKind } from "../pdf/paths.ts";
import { boxTop, inkTop, rowRuleAbove, wordsIn, type IxDoc, type IxPage } from "./doc.ts";
import { alternativesOf, buildTree, calloutsDropped, classifyLabel, dropStrayRomans, figureLettersDropped, labelsIn, LETTER_X, ninthLetter, ranged, readingOrder,
  reprinted, stacked, type Found, type TreePart } from "./labels.ts";
import { marksColumn, paperNumbers, type MarksColumn } from "./marks.ts";
import { type Question, type Region } from "./questions.ts";
import type { SchemeQuestion } from "./scheme.ts";

export interface Part { label: string; parent: string | null; regions: Region[]; lab: { page: number; rect: Box; text: string } | null }
export interface QuestionParts {
  stem: Region[]; parts: Part[];
  ms: Map<string, Region[]>;         // scheme rows by label
  msLab: Map<string, { page: number; rect: Box; text: string }>;
}
/** each question's labels placed by hand (index_overrides.json's "label" kind), the paper's and the scheme's */
interface LabelFixes { [paper: string]: { [q: string]: { inject: Inject[]; ms_inject: Inject[] } } }

export const SNAP = 18;             // pt: a scheme label's row starts at a rule this far above its top, its column's
                                    // (16 from MuPDF's word tops, which stand a little higher)
const LEAD_WORDS = 4;        // words a line of a part's lead-in has at least (a sentence, never a label)
const PARA_LINES = 4;        // lines of a lead-in's paragraph its first sentence ends within
type PartR = TreePart & { regions: Region[] };

export function readOverrides(ix: IxDoc): LabelFixes {
  const ov = indexOverrides(ix.course), out: LabelFixes = {};
  for (const [paper, qs] of Object.entries(ov)) {
    for (const q of Object.keys(qs)) (out[paper] ??= {})[q] = { inject: labelsAt(ov, paper, q, "paper"), ms_inject: labelsAt(ov, paper, q, "scheme") };
  }
  return out;
}

/** a region's labels with the overrides' in place of a label read where it stands (an override with no label: none) */
function injected(ix: IxDoc, labels: ReturnType<typeof labelsIn>, page: number, inject: Inject[]): ReturnType<typeof labelsIn> {
  const pg = ix.page(page), add = inject.filter((i) => i[0] === page).map(([, y, x, letter, roman]) => {
    const hits = pg.words.filter((w) => Math.abs(w.box[1] - y) < 4 && x - 8 <= w.box[0] && w.box[0] <= x + 14 && strip(w.text).length <= 5);
    const box: Box | null = hits.length ? [Math.min(...hits.map((w) => w.box[0])), Math.min(...hits.map((w) => w.box[1])), Math.max(...hits.map((w) => w.box[2])), Math.max(...hits.map((w) => w.box[3]))] : null;
    return { y, x, letter, roman, box, text: box ? `(${letter ?? roman})` : null };
  });
  return [...labels.filter((l) => !add.some((a) => Math.abs(l.y - a.y) < 4 && Math.abs(l.x - a.x) < 8)), ...add.filter((a) => a.letter !== null || a.roman !== null)];
}

/** the right end of the text a label's line stands in: words about its line (a line either way: a fraction's parts stand off
 *  it) on to the first gutter over TEXT_GUTTER. A formula set in the line stands 12-15 pt from the words beside it, its top
 *  the part's (old AH Mathematics 2012 Q16's numerator, 2011 Q4's matrix); a figure beside the text 110 pt or more, its ink
 *  reaching up no reason to start the part higher: it gave a figure's (a) and (b) one start and (a) no region (old Higher
 *  Mathematics 2009 Q5, Q7), and (c) (b)'s last line and mark (2008 Q2) */
function textEnd(pg: IxPage, label: Box, right: number): number {
  const h = label[3] - label[1], y0 = label[1] - h, y1 = label[3] + h, x0 = label[2] + 0.5, ds = pg.model.drawings;
  const spans: [number, number][] = wordsIn(pg, [x0, y0, right, y1]).map((w) => [w.box[0], w.box[2]]);
  for (let d = 0; d < ds.n; d++) {                  // (a formula printed as outlines is its line's text, its characters drawn
    const b = ds.box.subarray(4 * d, 4 * d + 4);    //  shapes: AH Mathematics 2019 P1 Q1 (c), Q4 (a), the gutter past "Express" no gutter)
    if (ds.kind[d] === DrawKind.SHAPE && b[2]! - b[0]! <= OUTLINE * h && b[3]! - b[1]! <= OUTLINE * h && b[0]! >= x0 && b[2]! <= right && b[1]! < y1 && b[3]! > y0) spans.push([b[0]!, b[2]!]);
  }
  spans.sort((a, b) => a[0] - b[0]);
  let end = spans[0]?.[1] ?? label[2];
  for (const [a, b] of spans) {
    if (a - end > TEXT_GUTTER) break;
    end = Math.max(end, b);
  }
  return end;
}

const TEXT_GUTTER = 30;             // pt
const OUTLINE = 1.5;                // of the label's height: a drawn shape no larger either way is a character

/** regions from (seg, y) to (seg, y), or to the last region's end */
function between(segs: Region[], start: [number, number], end: [number, number] | null): Region[] {
  const out: Region[] = [], [s0, y0] = start, [s1, y1] = end ?? [segs.length - 1, null];
  for (let si = s0; si <= s1; si++) {
    const [x0, sy0, x1, sy1] = segs[si]!.rect, top = si === s0 ? y0 : sy0, bottom = si === s1 && y1 !== null ? y1 : sy1;
    if (bottom - top > 3) out.push({ page: segs[si]!.page, rect: [x0, top, x1, bottom] });
  }
  return out;
}

function split(segs: Region[], found: Found[]): { tree: PartR[]; starts: [number, number][] } | null {
  const tree = buildTree(found) as PartR[];
  if (!tree.length) return null;
  const starts = tree.map((p) => [p.seg, p.y] as [number, number]);
  tree.forEach((p, i) => { p.regions = p.introOnly ? [] : between(segs, starts[i]!, i + 1 < tree.length ? starts[i + 1]! : null); });
  return { tree, starts };
}

/** a part's sub-labels that are items of its answer: the part prints its mark and none of them does */
function itemsDropped(ix: IxDoc, found: Found[], segs: Region[], column: MarksColumn | null): Found[] {
  if (!column) return found;
  const s = split(segs, found);
  if (!s) return found;
  const marks = new Map(s.tree.map((p) => [p.label, paperNumbers(ix, p.regions, column).length > 0]));
  const kids = new Map<string, PartR[]>();
  for (const p of s.tree) if (p.parent) (kids.get(p.parent) ?? kids.set(p.parent, []).get(p.parent)!).push(p);
  const below = (p: PartR): boolean => marks.get(p.label)! || (kids.get(p.label) ?? []).some(below);
  const drop = new Set<PartR>();
  for (const [parent, ks] of kids) if (marks.get(parent) && !ks.some(below)) for (const k of ks) drop.add(k);
  if (!drop.size) return found;
  const boxes = new Set([...drop].filter((p) => p.box).map((p) => p.box!.join(",")));
  return found.filter((f) => !(f.box && boxes.has(f.box.join(","))));
}

const joined = (regions: Region[]) => {
  const out: Region[] = [];
  for (const r of regions) {
    const last = out[out.length - 1];
    if (last && last.page === r.page && Math.abs(last.rect[3] - r.rect[1]) <= 0.5) out[out.length - 1] = { page: last.page, rect: [last.rect[0], last.rect[1], last.rect[2], r.rect[3]] };
    else out.push(r);
  }
  return out;
};

/** a part's lead-in moved to the part after it: a sentence at the part's label column or further left, under its
 *  own first line, set in the label's face, never above the part's own mark */
function leadIns(ix: IxDoc, tree: PartR[], segs: Region[], column: MarksColumn): PartR[] {
  tree.slice(0, -1).forEach((p, k) => {
    if (!p.regions.length || !p.box) return;
    const nxt = tree.slice(k + 1).find((t) => !t.introOnly);
    if (!nxt || nxt.label.startsWith(p.label + ".")) return;
    const labelPage = segs[p.seg]!.page, labelFace = faceAt(ix, labelPage, p.box);
    let cut: [number, number] | null = null, own = false;
    const spaced = ix.course.config.answer_space === "ruled" && p.regions.some((r) => regionContents(ix, r.page, r.rect, 1).spaces.length > 0);
    for (let ri = 0; ri < p.regions.length && !cut; ri++) {
      const r = p.regions[ri]!, ws = wordsIn(ix.page(r.page), r.rect, { all: true }).filter((w) => strip(w.text)).sort((a, b) => (a.box[1] + a.box[3]) - (b.box[1] + b.box[3]));
      const rows: { m: number; ws: typeof ws }[] = [];
      for (const w of ws) { const m = (w.box[1] + w.box[3]) / 2, last = rows[rows.length - 1]; if (last && Math.abs(m - last.m) < 3) last.ws.push(w); else rows.push({ m, ws: [w] }); }
      for (let li = 0; li < rows.length; li++) {
        const line = rows[li]!.ws.sort((a, b) => a.box[0] - b.box[0]), y = Math.min(...line.map((w) => w.box[1]));
        if (!own) { own = (r.page > labelPage && !spaced) || (r.page === labelPage && y >= p.box[3] - 1); if (!own) continue; }   // (its rows on
                                                    // a later page too, where no answer space ends it (a ruled one, afterSpaces' to
                                                    // end): one line at a page's foot, the next part's set-up over the page, N5
                                                    // Applications 2022 Q4)
        const para = [line];
        for (const nr of rows.slice(li + 1, li + PARA_LINES)) { if (Math.abs(Math.min(...nr.ws.map((w) => w.box[0])) - line[0]!.box[0]) >= 1) break; para.push([...nr.ws].sort((a, b) => a.box[0] - b.box[0])); }
        const first = line[0]!;
        if (first.box[0] <= p.box[0] + LETTER_X && line.length >= LEAD_WORDS && isUpper(first.text.slice(0, 1)) && para.some((l) => ".:".includes(l[l.length - 1]!.text.slice(-1)))
          && !classifyLabel(first.text, first.box[0], ix.page(r.page).w, false) && !first.text.includes("continued") && faceAt(ix, r.page, first.box) === labelFace) {
          cut = [ri, Math.max(r.rect[1], inkTop(ix, ix.page(r.page), y, r.rect[0], r.rect[2]) - 2)];   // (2 pt over its ink, as a label's)
          break;
        }
      }
    }
    if (!cut) return;
    const [ri, y] = cut, r = p.regions[ri]!;
    const kept = [...p.regions.slice(0, ri), { page: r.page, rect: [r.rect[0], r.rect[1], r.rect[2], y] as Region["rect"] }];
    if (!paperNumbers(ix, kept, column).length && paperNumbers(ix, p.regions, column).length) return;   // (never above its own mark)
    const moved = [...(r.rect[3] - y > 3 ? [{ page: r.page, rect: [r.rect[0], y, r.rect[2], r.rect[3]] as Region["rect"] }] : []), ...p.regions.slice(ri + 1)];
    p.regions = [...p.regions.slice(0, ri), ...(y - r.rect[1] > 3 ? [{ page: r.page, rect: [r.rect[0], r.rect[1], r.rect[2], y] as Region["rect"] }] : [])];
    nxt.regions = joined([...moved, ...nxt.regions]);
  });
  return tree;
}

/** a sub-part's heading printed over its label with its mark ("Figure 1  1" over "(i)"), moved to it */
function headed(ix: IxDoc, tree: PartR[], segs: Region[], column: MarksColumn): PartR[] {
  const parents = new Set(tree.map((p) => p.parent).filter((p) => p));
  for (let k = tree.length - 1; k > 0; k--) {
    const nxt = tree[k]!, p = tree[k - 1]!;
    if (!nxt.box || parents.has(nxt.label) || !p.regions.length || paperNumbers(ix, nxt.regions, column).length) continue;
    const page = segs[nxt.seg]!.page, [lx, ly] = nxt.box, r = p.regions[p.regions.length - 1]!;
    if (r.page !== page) continue;
    const ws = wordsIn(ix.page(page), r.rect, { all: true }).filter((w) => strip(w.text) && w.box[3] <= ly + 1);
    if (!ws.length) continue;
    const mid = Math.max(...ws.map((w) => (w.box[1] + w.box[3]) / 2)), row = ws.filter((w) => Math.abs((w.box[1] + w.box[3]) / 2 - mid) < 3).sort((a, b) => a.box[0] - b.box[0]);
    const y = Math.min(...row.map((w) => w.box[1])) - 2;
    const mark = paperNumbers(ix, [{ page, rect: [r.rect[0], y, r.rect[2], ly] }], column);
    const words = row.filter((w) => !/^\p{Nd}{1,2}$/u.test(w.text)), up = tree.find((t) => t.label === nxt.parent && t.box), lo = up ? up.box![2] : lx - LETTER_X;
    if (mark.length !== 1 || !words.length || words[0]!.box[0] < lo || !isUpper(words[0]!.text.slice(0, 1)) || words.length >= LEAD_WORDS
      || ".?:".includes(words[words.length - 1]!.text.slice(-1)) || (p.box && segs[p.seg]!.page === page && y < p.box[3]) || y - r.rect[1] <= 3) continue;
    p.regions = [...p.regions.slice(0, -1), { page: r.page, rect: [r.rect[0], r.rect[1], r.rect[2], y] }];
    nxt.regions = joined([{ page: r.page, rect: [r.rect[0], y, r.rect[2], r.rect[3]] }, ...nxt.regions]);
  }
  return tree;
}

/** what a paper prints after a part's ruled or boxed answer space and before the next part's label is the next
 *  part's (a ruled course): not where more answer space or a mark follows, nor into the part's own sub-part */
/** a region's glyphs and drawings, and the answer spaces (ruled lines or boxes) it prints (pad: drawings from this far
 *  above its top; labelled: lines with a label before them count) */
function regionContents(ix: IxDoc, p: number, rect: Region["rect"], pad: number, labelled = false) {
  const ruled = ix.course.config.answer_space === "ruled";
  const pg = ix.doc.page(p), g = pg.glyphs, ds = pg.drawings, [, y0, , y1] = rect;
  const glyphs: number[] = [], drawings: number[] = [];
  for (let k = 0; k < g.n; k++) { const cy = (g.box[4 * k + 1]! + g.box[4 * k + 3]!) / 2; if (y0 <= cy && cy <= y1) glyphs.push(k); }
  for (let d = 0; d < ds.n; d++) if (y0 - pad <= ds.box[4 * d + 1]! && ds.box[4 * d + 3]! <= y1 + 1) drawings.push(d);
  const fu = ix.measures.furniture[p]!, free = drawings.filter((d) => !fu.drawing[d]);
  // (a ruled table's rules first, as structure claims them before answer space: an empty cell is no answer box,
  // Higher CS 2023 Q5's fetch-execute table)
  const inRect = new Set(free), words = glyphs.filter((k) => !isSpace(g.c[k]!)).map((k) => boxOf(g.box, [k]));
  const tables = new Set(grids(pg, rect as Box, (d) => inRect.has(d), (d) => inRect.has(d), words, false).flatMap((t) => t.drawings));
  return { pg, glyphs, drawings, free, spaces: runs(pg, ruled, rect, glyphs, drawings, tables, labelled, false, [], (k) => ix.doc.fonts[g.font[k]!]?.family === "code").filter((f) => clearRun(pg, f, free)) };
}

function afterSpaces(ix: IxDoc, tree: PartR[], column: MarksColumn): PartR[] {
  const contents = (p: number, rect: Region["rect"], pad: number, labelled = false) => regionContents(ix, p, rect, pad, labelled);
  tree.slice(0, -1).forEach((p, k) => {
    const nxt = tree.slice(k + 1).find((t) => !t.introOnly);
    if (!nxt || nxt.label.startsWith(p.label + ".") || !p.regions.length) return;
    let last: [number, number] | null = null;
    p.regions.forEach((r, ri) => { const { spaces } = contents(r.page, r.rect, 1); if (spaces.length) last = [ri, Math.max(...spaces.map((f) => f.bottom))]; });
    if (!last) return;
    const [ri, foot] = last as [number, number], r = p.regions[ri]!;
    const rest = [...(r.rect[3] - foot > 3 ? [{ page: r.page, rect: [r.rect[0], foot + 1, r.rect[2], r.rect[3]] as Region["rect"] }] : []), ...p.regions.slice(ri + 1)];
    if (!rest.length || paperNumbers(ix, rest, column).length) return;
    const inked: Region[] = [];
    let more = false;
    for (const q of rest) {
      const { pg, spaces } = contents(q.page, q.rect, 0, true), fu = ix.measures.furniture[q.page]!, [, y0, , y1] = q.rect;
      const within = (b: ArrayLike<number>, i: number) => { const cy = (b[4 * i + 1]! + b[4 * i + 3]!) / 2; return y0 <= cy && cy <= y1; };
      let ink = false;
      for (let k2 = 0; k2 < pg.glyphs.n && !ink; k2++) ink = !isSpace(pg.glyphs.c[k2]!) && !fu.glyph[k2] && within(pg.glyphs.box, k2);
      for (let d = 0; d < pg.drawings.n && !ink; d++) ink = !fu.drawing[d] && within(pg.drawings.box, d);
      for (let i = 0; i < pg.pictures.n && !ink; i++) ink = within(pg.pictures.box, i);
      if (ink) inked.push(q);
      more ||= spaces.length > 0;                     // (lines with a label before them are the part's space too:
                                                      //  Higher Biology 2015 Q6 (a)(ii)'s "RuBP ____" after its lines)
    }
    if (!inked.length || more) return;
    p.regions = [...p.regions.slice(0, ri), { page: r.page, rect: [r.rect[0], r.rect[1], r.rect[2], foot + 1] }];
    nxt.regions = joined([...inked, ...nxt.regions]);
  });
  return tree;
}

/** what a paper answered in a booklet prints past a part's last mark, before the next part's label, is the next part's */
function afterMarks(ix: IxDoc, tree: PartR[], column: MarksColumn): PartR[] {
  tree.slice(0, -1).forEach((p, k) => {
    const nxt = tree.slice(k + 1).find((t) => !t.introOnly);
    if (!nxt || nxt.label.startsWith(p.label + ".") || !p.regions.length) return;
    const past = pastMark(ix, p.regions, column, tree.find((t) => t.label === p.parent)?.regions);
    if (!past) return;
    p.regions = past.keep;
    nxt.regions = joined([...past.rest, ...nxt.regions]);
  });
  return tree;
}

/** the face of the word at a box: its family, the house face and Trebuchet's other cuts one ("sans") */
function faceAt(ix: IxDoc, page: number, box: Box): string | null {
  const cx = (box[0] + box[2]) / 2, cy = (box[1] + box[3]) / 2;
  const w = ix.page(page).words.find((w) => w.box[0] <= cx && cx <= w.box[2] && w.box[1] <= cy && cy <= w.box[3]);
  if (!w) return null;
  return lookOf(w.family) === "sans" ? "sans" : w.family;
}

/** a scheme row holding sub-items (A), (B)…: cut at their letters at the left of its answer column, or null */
function subRowCuts(ms: IxDoc, regions: Region[], letters: string[]): Region[][] | null {
  const found: { ri: number; y: number; x: number; t: string }[] = [];
  regions.forEach((reg, ri) => {
    for (const w of wordsIn(ms.page(reg.page), reg.rect, { all: true })) {
      const t = w.text.replace(/\s+/g, "").replace(/^\(+|\)+$/g, "").replace(/\.$/, "");
      if (letters.includes(t) && w.text.replace(/\s+/g, "").length <= 3) found.push({ ri, y: w.box[1], x: w.box[0], t });
    }
  });
  if (!found.length) return null;
  const left = Math.min(...found.map((f) => f.x)), marks = found.filter((f) => f.x - left <= 10).sort((a, b) => a.ri - b.ri || a.y - b.y);
  if (marks.map((f) => f.t).join("|") !== letters.join("|")) return null;
  const cut = (ri: number, y: number, x: number) => { const r = rowRuleAbove(ms.page(regions[ri]!.page), y - 3, SNAP, x); return r !== null ? r + 0.5 : y - 3; };
  return marks.map((m, k) => {
    const start: [number, number] = [m.ri, k === 0 ? regions[m.ri]!.rect[1] : cut(m.ri, m.y, m.x)];
    const end: [number, number] | null = k + 1 < marks.length ? [marks[k + 1]!.ri, cut(marks[k + 1]!.ri, marks[k + 1]!.y, marks[k + 1]!.x)] : null;
    return between(regions, start, end);
  });
}

/** a passage translated whole: its parts the scheme's blocks, each numbered at its row's start ("1.", "12"), in order
 *  from 1, its row from the rule over its number to the next one's; the paper prints none of them */
function blocks(ms: IxDoc, scheme: SchemeQuestion, stem: Region[]): QuestionParts {
  const rows = new Map<string, Region[]>(), msLab = new Map<string, { page: number; rect: Box; text: string }>(), starts: { si: number; y: number; n: number; box: Box; text: string }[] = [];
  scheme.regions.forEach((s, si) => {
    const pg = ms.page(s.page);
    for (const w of wordsIn(pg, s.rect).filter((w) => w.box[0] < pg.w * 0.16).sort((a, b) => a.box[1] - b.box[1])) {
      const m = /^(\p{Nd}{1,2})\.?$/u.exec(strip(w.text));
      if (!m || Number(m[1]) !== (starts.at(-1)?.n ?? 0) + 1) continue;
      const r = rowRuleAbove(pg, w.box[1], SNAP, (w.box[0] + w.box[2]) / 2);
      starts.push({ si, y: r !== null ? r + 0.5 : inkTop(ms, pg, w.box[1], s.rect[0], s.rect[2]) - 2, n: Number(m[1]), box: [...w.box] as Box, text: w.text });
    }
  });
  starts.forEach((b, i) => {
    const next = starts[i + 1];
    rows.set(String(b.n), between(scheme.regions, [b.si, b.y], next ? [next.si, next.y] : null));
    msLab.set(String(b.n), { page: scheme.regions[b.si]!.page, rect: b.box, text: b.text });
  });
  return { stem, ms: rows, msLab, parts: starts.map((b) => ({ label: String(b.n), parent: null, regions: [], lab: null })) };
}

export function readParts(ix: IxDoc, ms: IxDoc | null, q: Question, scheme: SchemeQuestion | null, overrides: LabelFixes): QuestionParts {
  if (q.whole && ms && scheme) return blocks(ms, scheme, q.regions);
  const paper = ix.doc.source.replace(/_paper$/, ""), key = `${q.part}_${q.q}`, fix = overrides[paper]?.[key] ?? { inject: [], ms_inject: [] };
  const column = ix.series.layout === "current" ? marksColumn(ix) : null, segs = q.regions, alts = alternativesOf(ix.course, q);
  let found: Found[] = [];
  segs.forEach((s, si) => {
    let before: [number, number] | null = null, line: [number, number] | null = null;
    for (const l of readingOrder(injected(ix, labelsIn(ix.page(s.page), s.rect, false, alts), s.page, fix.inject ?? []))) {
      const foot = l.box ? l.box[3] : l.y;
      if (line === null || l.y - line[0] >= 4) { before = line; line = [l.y, foot]; } else line[1] = Math.max(line[1], foot);
      // (a label in a box of its own, or its line's first words in one beside it, from the box's top: Higher Geography
      //  2026 P2 Q2's framed report beside "(b)", its top rule over the label's line; never climbing over the previous
      //  label's line: old AH Applied Mathematics 2013 B6's (b) d²y/dx² overlapping (a)'s dy/dx)
      const pg = ix.page(s.page), next = l.box ? wordsIn(pg, [l.box[2] + 0.5, l.box[1], s.rect[2], l.box[3]]).sort((a, b) => a.box[0] - b.box[0])[0] : undefined;
      const tops = [boxTop(ix, pg, l.y, l.x, SNAP), next ? boxTop(ix, pg, l.y, (next.box[0] + next.box[2]) / 2, SNAP) : null].filter((t): t is number => t !== null);
      const minTop = before !== null && before[1] < l.y ? before[1] : -Infinity;
      found.push({ ...l, seg: si, y: Math.min(l.y - 3, inkTop(ix, pg, l.y, s.rect[0], l.box ? textEnd(pg, l.box, s.rect[2]) : s.rect[2], minTop) - 2, ...tops.map((t) => t - 0.5)) });
    }
  });
  found = itemsDropped(ix, ninthLetter(calloutsDropped(figureLettersDropped(found, segs))), segs, column);
  if (alts && found.some((f) => f.letter && alts.has(f.letter))) found = found.filter((f) => !f.letter || f.roman || alts.has(f.letter));   // (an alternative's own
                                                    // (a) and (b), its mark one figure at its end, are its text: Higher Environmental Science 2016 Q10)
  const result = split(segs, found);
  if (!result) return { stem: segs, parts: [], ms: new Map(), msLab: new Map() };
  let { tree } = result;
  if (column) {
    tree = headed(ix, leadIns(ix, tree, segs, column), segs, column);
    if (ix.course.config.answer_space === "ruled") tree = afterSpaces(ix, tree, column);   // (a ruled space ends its part)
    else if (byMarks(ix.course)) tree = afterMarks(ix, tree, column);   // (no space: its mark does)
  }
  const stem = between(segs, [0, segs[0]!.rect[1]], result.starts[0]!);
  // the scheme's rows
  const rows = new Map<string, Region[]>(), msLab = new Map<string, { page: number; rect: Box; text: string }>();
  if (ms && scheme) {
    const msSegs = scheme.regions;
    let msFound: Found[] = [];
    msSegs.forEach((s, si) => {
      let before: [number, number] | null = null, line: [number, number] | null = null;   // (the labels' line before, its top
      for (const l of readingOrder(injected(ms, labelsIn(ms.page(s.page), s.rect, true, alts), s.page, fix.ms_inject ?? []))) {   // and foot:
        const foot = l.box ? l.box[3] : l.y;           // a rule over its top is that row's, never this one's: one-line rows,
        if (line === null || l.y - line[0] >= 4) { before = line; line = [l.y, foot]; } else line[1] = Math.max(line[1], foot);
        let r = rowRuleAbove(ms.page(s.page), l.y, SNAP + 3, l.x);   // Higher Human Biology 2019 Q9 (a)-(d); a rule touching or
                                                    // over the label's top is its row's, as rowRuleAbove's 1 pt below
                                                    // allows (0.53-0.65 pt over it on 18 page tops); a label set
        if (r !== null && before !== null && r < before[0] && before[1] <= l.y) r = null;   // lower on its line keeps it, N5
                                                    // Physics 2017 Q7's "(E)"; else over its line's ink, G12: a fraction's numerator)
        const minTop = before !== null && before[1] < l.y ? before[1] : -Infinity;
        msFound.push({ ...l, seg: si, y: r !== null ? r + 0.5 : Math.min(l.y - 3, inkTop(ms, ms.page(s.page), l.y, s.rect[0], s.rect[2], minTop) - 2) });
      }
    });
    msFound = ninthLetter(ranged(reprinted(msFound), (si) => wordsIn(ms.page(msSegs[si]!.page), msSegs[si]!.rect, { all: true })));
    const letters = new Set(tree.map((p) => p.label.split(".")[0]!));   // (a letter naming no part is no label)
    if (alts) {                                      // (a scheme lettering an alternative (a) or (b), printing no capital for it: Higher
      const printed = new Set(msFound.map((f) => f.letter));   //  Human Biology 2015; "9. A (b)" is A's own)
      msFound = msFound.map((f) => {
        const named = f.letter && !letters.has(f.letter) ? [...alts].sort()[f.letter.charCodeAt(0) - 97] : undefined;
        return named && letters.has(named) && !printed.has(named) ? { ...f, letter: named } : f;
      });
    }
    msFound = msFound.filter((f) => !f.letter || letters.has(f.letter) || f.roman).map((f) => (!f.letter || letters.has(f.letter) ? f : { ...f, letter: null }));
    msFound = stacked(dropStrayRomans(msFound));
    const msResult = split(msSegs, msFound);
    if (msResult) {
      for (const p of msResult.tree) {
        if (p.introOnly) continue;
        rows.set(p.label, p.regions.filter((r, i) => i === 0 || r.rect[3] - r.rect[1] >= 20 || wordsIn(ms.page(r.page), r.rect, { all: true }).some((w) => strip(w.text))));
        if (p.box) msLab.set(p.label, { page: msSegs[p.seg]!.page, rect: p.box, text: p.text! });
      }
      for (const p of msResult.tree) if (p.introOnly && p.box) msLab.set(p.label, { page: msSegs[p.seg]!.page, rect: p.box, text: p.text! });
    }
    // (the scheme labels a part's first sub-row with the part's own label: that row is the first sub-part's)
    const first = new Map<string | null, PartR>();
    for (const p of tree) if (!first.has(p.parent)) first.set(p.parent, p);
    for (const p of tree) {
      if (p.parent && first.get(p.parent) === p && !rows.has(p.label) && rows.has(p.parent)
        && tree.some((o) => o !== p && o.label.startsWith(p.parent + ".") && rows.has(o.label))) {
        rows.set(p.label, rows.get(p.parent)!); rows.delete(p.parent);
        if (msLab.has(p.parent)) { msLab.set(p.label, msLab.get(p.parent)!); msLab.delete(p.parent); }
      }
    }
    // (a row labelled below a part the paper prints without parts is that part's)
    const labels = new Set(tree.map((p) => p.label));
    for (const label of [...rows.keys()].filter((l) => !labels.has(l) && rows.get(l)!.length)) {
      const up = label.slice(0, Math.max(0, label.lastIndexOf(".")));
      if (labels.has(up) && !tree.some((p) => p.parent === up)) { rows.set(up, joined([...(rows.get(up) ?? []), ...rows.get(label)!])); rows.delete(label); msLab.delete(label); }
    }
    // (sub-items (A)-(D) inside their parent's row: cut at their printed letters)
    const caps = tree.filter((p) => /\.[A-D]$/.test(p.label));
    for (const parent of [...new Set(caps.map((p) => p.parent!))].sort()) {
      const group = caps.filter((p) => p.parent === parent);
      if (group.every((p) => rows.has(p.label)) || !rows.has(parent)) continue;
      const cut = subRowCuts(ms, rows.get(parent)!, group.map((p) => p.label.slice(-1)));
      if (cut) { group.forEach((p, i) => rows.set(p.label, cut[i]!)); rows.delete(parent); msLab.delete(parent); }
    }
  }
  return { stem, ms: rows, msLab,
    parts: tree.map((p) => ({ label: p.label, parent: p.parent, regions: p.regions, lab: p.box ? { page: segs[p.seg]!.page, rect: p.box, text: p.text! } : null })) };
}
