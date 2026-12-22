// The page regions of a paper's questions (docs/converter/2_index.md, "Questions"; rules G4, G8, G10-G12).
//   regionsFor(ix, pageCands, zones, ...) -> each question's regions; setUp(ix, questions, anchors): lines setting up
//   several questions go to the first; widened(ix, regions); endsPaper(ix, p, ends, pageEnds)
// A region runs from its number's ink top (G12) to the next question's, or page by page to the content area's foot, from
// each continuation page's content top (G10), or to the next section's heading before that (what a section prints before
// its first question, its rubric or its list of questions, is no question's: Higher Geography 2015-18's Section 3 page); a
// continuation region with nothing printed but furniture is no region (G4); an item a boundary would cut goes to the region
// holding its centre. Lines setting up several questions go to the first (G8).

import { isSpace, strip } from "../core/chars.ts";
import { roundEven } from "../core/geom.ts";
import { setUpNumbers, vocabulary } from "../core/vocabulary.ts";
import { divider, empty, inkTop, linesOf, type IxDoc, type IxPage, type IxWord } from "./doc.ts";
import type { Anchor, Candidate } from "./numbers.ts";
import type { Question, Region } from "./questions.ts";

const LEAD_REACH = 64;              // pt: a lead-in's top line stands this near its question's number at most (two-line wraps reach ~55 pt)
const LEAD_GAP = 24;                // pt: a wrapped lead-in's two lines sit within this gap
const WORD_APART = 12;              // pt: wider than a word space, narrower than a gutter (two columns' lines stand 20 pt or more apart)
const marksHeaders = new WeakMap<IxDoc, [number, number][][]>();   // (per page: its MARKS headers' left and right edges)
/** (x0, x1) of a question's region on a page */
function columnRange(ix: IxDoc, p: number, col: 0 | 1, two: boolean, mcq: boolean): [number, number] {
  const page = ix.page(p), W = page.w;
  if (two) { const d = divider(page).x; return col === 0 ? [W * 0.04, d - 3] : [d + 3, W * 0.97]; }
  if (ix.series.layout !== "current") return [0, W];
  let headers = marksHeaders.get(ix);
  if (!headers) marksHeaders.set(ix, (headers = Array.from({ length: ix.pages }, (_, q) => {
    const pg = ix.page(q);
    return pg.words.filter((w) => w.text.toUpperCase() === "MARKS" && w.box[1] < pg.h * 0.1).map((w) => [w.box[0], w.box[2]] as [number, number]);
  })));
  const right = (hs: [number, number][]) => hs.filter(([x]) => x > W * 0.7).map(([, x]) => x);   // (in this page's right margin)
  let marks = right(headers[p]!);                  // (a booklet stops at its MARKS column, never clipping body text)
  if (!marks.length && mcq) return [24, W - 24];
  if (!marks.length) { const every = headers.flatMap(right).sort((a, b) => a - b); marks = every.length ? [every[every.length >> 1]!] : []; }
  if (!marks.length) return [0, W];
  const margin = new Set(["MARKS", ...vocabulary(ix.course).margin.flatMap((m) => m.toUpperCase().split(" "))]);
  const body = page.words.filter((w) => strip(w.text) && !margin.has(w.text.toUpperCase()) && w.box[0] < W * 0.92 && page.h * 0.06 < w.box[1] && w.box[1] < page.h * 0.92).map((w) => w.box[2]);
  return [24, Math.max(Math.max(...marks) + 1, ...body.map((x) => x + 2))];
}

/** a question's top: the ink top of its number's line (G12) */
function startY(ix: IxDoc, page: IxPage, a: Candidate, x0: number, x1: number): number {
  let top = a.box[1];
  for (const w of page.words) if (w.box[1] < a.box[3] && w.box[3] > a.box[1] && w.box[0] >= x0 && w.box[0] <= x1 && strip(w.text) && !w.furn) top = Math.min(top, w.box[1]);
  return inkTop(ix, page, top, x0, x1);
}

/** a region ends above a "[Turn over" or "[END OF …" printed inside it (part way down a page: the last question on it) */
function cutTurn(page: IxPage, x0: number, x1: number, y0: number, y1: number): number {
  let y = y1;
  for (const w of page.words) if ((w.text.startsWith("[Turn") || w.text.startsWith("[END")) && x0 - 5 <= w.box[0] && w.box[0] <= x1 && y0 < w.box[1] && w.box[1] < y1) y = Math.min(y, w.box[1] - 3);
  return y;
}

/** rule B between two questions: a boundary never cuts an item (a glyph, drawing or picture outside furniture, short
 *  of half the page): it moves to the item's top when its centre is below, else to its bottom, until clear */
function clear(ix: IxDoc, p: number, x0: number, x1: number, y: number): number {
  const pg = ix.doc.page(p), fu = ix.measures.furniture[p]!, g = pg.glyphs, items: [number, number][] = [];
  const add = (b: ArrayLike<number>, i: number) => { if (b[4 * i + 2]! > x0 && b[4 * i]! < x1 && b[4 * i + 3]! - b[4 * i + 1]! < pg.h / 2) items.push([b[4 * i + 1]!, b[4 * i + 3]!]); };
  for (let k = 0; k < g.n; k++) if (!fu.glyph[k] && !isSpace(g.c[k]!)) add(g.box, k);
  for (let d = 0; d < pg.drawings.n; d++) if (!fu.drawing[d]) add(pg.drawings.box, d);
  for (let i = 0; i < pg.pictures.n; i++) add(pg.pictures.box, i);
  for (let round = 0; round < 50; round++) {
    const cut = items.find(([a, b]) => a + 0.5 < y && y < b - 0.5);
    if (!cut) return y;
    y = (cut[0] + cut[1]) / 2 > y ? cut[0] - 0.5 : cut[1] + 0.5;
  }
  return y;
}

export function regionsFor(ix: IxDoc, pageCands: { cands: Candidate[]; two: boolean; spans: [number, number][] | null }[], zones: Map<number, Set<number>>,
  a: Anchor, nxt: Anchor | null, ends: RegExp, pageEnds: RegExp, cut: { page: number; y: number } | null): Region[] {
  const v = vocabulary(ix.course).index, mcq = ix.course.isMcq(ix.doc.source.replace(/_paper$/, ""), a.part, a.q);
  const segs: Region[] = [];
  let p = a.page, col: 0 | 1 = a.col, y0: number | null = null, zone = a.zone;
  const add = (r: Region) => {                     // (G4: a continuation holding only furniture is no region)
    const continuation = !(r.page === a.page && col === a.col);
    if (r.rect[3] > r.rect[1] && !(continuation && empty(ix, r.page, r.rect))) segs.push(r);
  };
  const bandAt = (q: number, y: number) => (pageCands[q]!.spans ?? []).find(([t, b]) => t - 10 < y && y < b) ?? null;
  for (;;) {
    const page = ix.page(p);
    const two = p === a.page ? a.two : pageCands[p]!.two || (!!nxt && nxt.page === p && nxt.two);
    const [x0, x1] = columnRange(ix, p, col, two, mcq);
    if (y0 === null) y0 = startY(ix, page, a, x0, x1);
    const later = two && !!nxt && nxt.page === p && nxt.zone > zone;   // (the next starts lower down, in columns or across)
    if (cut?.page === p) {                          // (the next section's heading ends it)
      add({ page: p, rect: [x0, y0, x1, cutTurn(page, x0, x1, y0, Math.min(clear(ix, p, x0, x1, cut.y), page.bottom))] });
      break;
    }
    if (nxt && nxt.page === p && (!two || nxt.col === col) && !later) {
      const y1 = clear(ix, p, x0, x1, startY(ix, page, nxt, x0, x1));
      add({ page: p, rect: [x0, y0, x1, cutTurn(page, x0, x1, y0, Math.min(y1, page.bottom))] });
      break;
    }
    let bottom = page.bottom;
    const here = two ? bandAt(p, y0) : null;
    if (here && [...(zones.get(p) ?? [])].some((z) => z > here[0])) bottom = Math.min(bottom, here[1]);   // (a column ends with its band's rule)
    if (later) bottom = Math.min(bottom, nxt.wide || nxt.col === col ? clear(ix, p, x0, x1, startY(ix, page, nxt, x0, x1)) : nxt.zone - 2);   // (in
                                                    // its column: at its ink top, a fraction's numerator over its number, old AH Chemistry 2012 Q20)
    add({ page: p, rect: [x0, y0, x1, cutTurn(page, x0, x1, y0, bottom)] });
    if (two && col === 0) { col = 1; y0 = Math.max(page.top, here ? here[0] : 0); continue; }
    if (later) break;
    p++; col = 0; zone = 0;
    if (p >= ix.pages) break;
    if ((!nxt || nxt.part !== a.part) && endsPaper(ix, p, ends, pageEnds)) break;
    if (nxt && nxt.part !== a.part && nxt.page === p) break;   // (the next part's first page is its own: its heading and
                                                    // instructions, old Higher Biology's Section C)
    while (p < ix.pages - 1 && ix.furnitureText(p).includes(v.blank.toUpperCase()) && !(nxt && nxt.page === p)) p++;   // (a blank page is neither's)
    y0 = ix.page(p).top;
  }
  if (segs.length > 16) process.emitWarning(`${ix.doc.source} Q${a.q}: ${segs.length} regions`);
  return segs;
}

/** the paper ends before page p: an end phrase on the page before, a page ending it ("[BLANK PAGE]", "ADDITIONAL
 *  SPACE FOR ANSWERS", a cover's "Total marks —"), its furniture's words matched; or a near-empty page (acknowledgements
 *  end nothing: N5 Fashion and Textile Technology 2019 prints its last part over them, and alone they are no region) */
function endsPaper(ix: IxDoc, p: number, ends: RegExp, pageEnds: RegExp): boolean {
  const pm = ix.doc.page(p), pics = pm.pictures, ds = pm.drawings, fu = ix.measures.furniture[p]?.drawing, pg = ix.page(p);
  const hasPic = Array.from({ length: pics.n }, (_, i) => {
    const cy = (pics.full[4 * i + 1]! + pics.full[4 * i + 3]!) / 2;
    return cy >= pg.top && cy <= pg.bottom && pics.full[4 * i + 2]! - pics.full[4 * i]! > 20;
  }).some(Boolean);
  let draws = 0;
  for (let d = 0; d < ds.n; d++) {
    if (fu?.[d]) continue;
    const cy = (ds.box[4 * d + 1]! + ds.box[4 * d + 3]!) / 2;
    if (ds.box[4 * d + 2]! - ds.box[4 * d]! <= 1.5 || ds.box[4 * d + 3]! - ds.box[4 * d + 1]! <= 1.5) continue;
    if (cy >= pg.top && cy <= pg.bottom && ++draws >= 8) break;
  }
  return ends.test(ix.furnitureText(p - 1)) || pageEnds.test(ix.furnitureText(p)) || (!hasPic && draws < 8 && pg.words.filter((w) => strip(w.text)).length < 8);
}

/** G8: lines setting up several questions ("Questions 24 and 25 refer to …") go with the first named, whose region
 *  starts at them; the others take them as their first region; the question before ends above them. And the lines
 *  above a part's first question naming it ("For questions 1 (a) to (f), refer to …") start its region. */
/** a line printed over the gutter at x, not two columns' lines: a word across it, or two a word space apart either side */
function overGutter(words: IxWord[], x: number): boolean {
  const ws = [...words].sort((a, b) => a.box[0] - b.box[0]);
  return ws.some((w, i) => w.box[0] < x && (w.box[2] > x || (ws[i + 1]?.box[0] ?? 0) > x && ws[i + 1]!.box[0] - w.box[2] < WORD_APART));
}

export function setUp(ix: IxDoc, questions: Question[], anchors: Anchor[]): void {
  const voc = vocabulary(ix.course), v = voc.index;
  const partOf = (p: number, y: number) => (anchors.find((a) => a.page > p || (a.page === p && a.y >= y)) ?? anchors[anchors.length - 1])?.part ?? 1;
  for (let p = 0; p < ix.pages; p++) {
    const ws = [...ix.page(p).words].filter((w) => strip(w.text) && !w.furn).sort((a, b) => roundEven(a.box[1] / 4) - roundEven(b.box[1] / 4) || a.box[0] - b.box[0]);
    for (let k = 0; k < ws.length; k++) {
      const w = ws[k]!;
      if (w.text.toLowerCase() !== v.setupHead.toLowerCase()) continue;   // (N5 Modern Studies 2018's "In your answers to questions 1, 2 and 3 you should …")
      let j = k + 1;
      while (j < ws.length && Math.abs(ws[j]!.box[1] - w.box[1]) < 3) j++;
      const nums = setUpNumbers(voc, ws.slice(k, j + 1).map((x) => x.text));   // (its line, and the next line's first word)
      if (!nums) continue;
      const x = w.box[0], y = w.box[1], part = partOf(p, y);
      const qs = new Map(questions.filter((q) => q.part === part && nums.includes(q.q)).map((q) => [q.q, q]));
      const first = qs.get(nums[0]!);
      if (!first || first.regions[0]!.page !== p || first.regions[0]!.rect[1] < y) continue;
      const [x0, top, x1] = first.regions[0]!.rect;
      if (!(x0 - 2 <= x && x <= x1)) continue;
      const at = anchors.find((a) => a.part === part && a.q === first.q), across = !!at?.two
        && linesOf(ix.page(p)).some((l) => y - 2 <= l.y && l.y < top && overGutter(l.words, divider(ix.page(p)).x));   // (revised Higher Biology 2013 Q8 and Q9's two graphs)
      const foot = across && at.zone < top ? at.zone - 2 : top;   // (above the band's top: the rule its divider hangs from is the page's,
                                                    // not the block's, revised Higher Biology 2012 Q6 and Q7's)
      for (const q of questions) {                 // (the question before ends above them; a region of it starting at
        if (q === first) continue;                 //  them, a column's top, is none: old AH Chemistry 2010 Q19)
        q.regions = q.regions.map((s): Region => (s.page === p && (across || (s.rect[0] - 2 <= x && x <= s.rect[2])) && s.rect[1] < y + 2 && y < s.rect[3] ? { page: s.page, rect: [s.rect[0], s.rect[1], s.rect[2], y - 4] } : s))
          .filter((s, i) => s.rect[3] - s.rect[1] > 6 && (i === 0 || s.page !== p || !empty(ix, p, s.rect)));   // (nor is a page's strip over them, nothing printed there: AH Biology 2016 Q3's)
      }
      const block = (): Region => ({ page: p, rect: across ? [0, y - 4, ix.page(p).w, foot] : [x0, y - 4, x1, top] });
      if (across) first.regions.unshift(block()); else first.regions[0]!.rect[1] = y - 4;
      for (const n of nums.slice(1)) { const q = qs.get(n); if (q) q.regions = [block(), ...q.regions]; }
    }
  }
  const ahead = new RegExp(v.ahead);
  for (const q of questions) {
    if (q.q !== 1 || !q.regions.length) continue;
    const s = q.regions[0]!, [x0, y0, x1] = s.rect;
    for (const line of linesOf(ix.page(s.page))) {
      const ws = line.words.filter((w) => x0 - 40 <= w.box[0] && w.box[0] < x1 && w.box[3] <= y0);
      if (ws.length && ahead.test(ws.map((w) => w.text).join(" "))) { s.rect = [Math.min(x0, Math.min(...ws.map((w) => w.box[0])) - 2), line.y - 3, x1, s.rect[3]]; break; }
    }
  }
  const lead = new RegExp(v.leadIn);               // (a lead-in over a question's number, on its line or wrapped over two, starts
  for (const q of questions) {                     //  it, the question before ending above: AH Latin's "Consider Letter 6 by
    const s = q.regions[0];                        //  Cicero (Prescribed Text, page 05).")
    if (!s || s.page !== q.page) continue;
    const above = linesOf(ix.page(s.page)).flatMap((l) => {   // (furniture on its line is none of it: "MARKS" at a page's top)
      const ws = l.words.filter((w) => !w.furn);
      return ws.length ? [{ y: roundEven(Math.min(...ws.map((w) => w.box[1]))), text: ws.map((w) => w.text).join(" ").trim(), first: ws[0]!.box }] : [];
    }).filter((l) => (l.first[1] + l.first[3]) / 2 < q.box[1] && q.box[1] - l.y < LEAD_REACH && l.first[0] >= s.rect[0] - 2).slice(-2);
    const at = above.length && lead.test(above.at(-1)!.text) ? above.at(-1)
      : above.length === 2 && above[1]!.y - above[0]!.y < LEAD_GAP && lead.test(`${above[0]!.text} ${above[1]!.text}`) ? above[0]
      : undefined;
    if (!at) continue;
    const y = at.y;
    for (const o of questions) if (o !== q) o.regions = o.regions.map((r): Region => (r.page === s.page && r.rect[1] < y && y < r.rect[3] ? { page: r.page, rect: [r.rect[0], r.rect[1], r.rect[2], y - 4] } : r))
      .filter((r, k) => k === 0 || r.page !== s.page || !empty(ix, r.page, r.rect));   // (a page's strip over the lead, nothing printed there: Higher Latin 2015 Q7's)
    s.rect[1] = Math.min(s.rect[1], y - 3);
  }
}

/** a two-column page's regions reaching out to what prints past their outer edge within their height (a diagram's
 *  labels in the margin) */
export function widened(ix: IxDoc, regions: Region[]): Region[] {
  for (const s of regions) {
    const page = ix.page(s.page), W = page.w, [x0, y0, x1, y1] = s.rect, g = page.model.glyphs;
    const left = Math.abs(x0 - W * 0.04) < 0.5, right = Math.abs(x1 - W * 0.97) < 0.5;
    if (!left && !right) continue;
    for (let k = 0; k < g.n; k++) {
      if (isSpace(g.c[k]!)) continue;
      const b = g.box.subarray(4 * k, 4 * k + 4), cy = (b[1]! + b[3]!) / 2;
      if (cy < y0 || cy > y1) continue;
      if (left && b[0]! < x0 && b[2]! > x0 - 30) s.rect[0] = Math.min(s.rect[0], b[0]! - 1);
      if (right && b[2]! > x1 && b[0]! < x1 + 30) s.rect[2] = Math.max(s.rect[2], b[2]! + 1);
    }
  }
  return regions;
}
