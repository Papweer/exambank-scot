// Chunks (docs/converter/1_reading.md, "Chunks"): a line cut where its glyphs leave a gap wider
// than the document's widest word space (measured from the end of one printed glyph to the start of the next, so a
// space followed by a tab's jump cuts too; a printed tab always does), where a vertical rule stands between them, or
// where a drawn line crosses the line's letters' height in a gap between two of them (a box's side, a
// cell's border, a placeholder's diagonal: AH CS 2019 Q4's seat numbers, each in its seat, were one line set with
// spaces), or between two words a drawn stroke each ends at (a structure's atoms printed on one line, "CH₃ H" over their
// bonds: set as one text, the second slid off its bond when re-set narrower), or where a glyph stands RAISED em off the
// last one's baseline at the same level (no script: a key's digit in its corner).
//   chunks(page, ids, ctx, ph?) -> each chunk's glyph ids (ids: one line's, in its order; no trailing spaces); a
//   formula in the line an id −1 − its index in ph, read as one wide character (itemView)
//   spaceGaps(page, ids, fonts, ph?) -> the gaps (em) across the line's word spaces (not a tab's jump, nor the jump
//   after the line's opening label)
//   isProse(page, ids): twelve printed glyphs or more, three in five letters
//   new Rules(boxes).between(x0, x1, base, size): a rule's middle between x0 and x1 on a line, crossing its lower half em
//   new Crossings(segments).between(x0, x1, base, size): a segment crossing the line from CROSS_TOP to its baseline
//     with its x there between x0 and x1
//   endsAt(end, box, reach) -> how far a stroke's end [x, y, dx, dy] lies from the box, where it is within reach and the
//     stroke runs away from the box (2 reach along it, reach further off at least); else null
//   new Ends(ends).at(box, reach): the strokes ending at the box (endsAt), each [its index, how far]
//   unpatternedEnds(ends, em) -> of the ends at a word or label, those of no pattern (PATTERN drawings within an em
//     running the same way)
// A justified line keeps its spaces: three or more alike (within UNIFORM, at most UNIFORM_MAX em), or a prose line's
// spaces mostly alike (at most PROSE_MAX em); each cell of it its own, where a vertical rule parts the line. After a label ("•", "I", "(a)", "1.") a jump TAB em past a word space
// cuts; so does an option's letter jumping past the line's spaces, and in a multiple-choice piece (ctx.starts) a jump
// with no space glyph where the line's words have theirs, or one landing where an option's next line starts.

import { isAlpha, isDigit, isSpace } from "../core/chars.ts";
import type { Box } from "../core/geom.ts";
import { median } from "../core/stats.ts";
import type { Family } from "../pdf/faces.ts";
import type { PageModel } from "../pdf/page.ts";
import { BINARY } from "../pdf/symbols.ts";
import { TRACING, glyphSubject, trace } from "../core/trace.ts";

const UNIFORM = 0.06;        // em: word spaces this close to each other are one stretched (justified) space
const MISSING = 0.2;         // em: a justified line's gap with no space glyph in it may be this much wider than
                                    // its spaces (a letter's overhang: "of|an" 0.883 against 0.773)
const PROSE_MAX = 2.5;       // em: a justified line of words stretches its spaces no wider (labels across a
                                    // diagram do)
const UNIFORM_MAX = 1.0;     // em: no justified line stretches its spaces wider than this
const OPTION_JUMP = 0.2;     // em past the line's median space: an option's letter's jump (an article "A" in a
                                    // justified line is spaced as its words are)
export const TAB: [number, number] = [0.15, 4.0];   // em more than a word space after a label: a tab's jump
export const LABEL = /^([•–\-*·▪]|[IVX]{1,4}|\(?[a-z]\)|\(?[ivx]{1,4}\)|\p{Nd}{1,2}[.)])$/u;   // (\p{Nd}: any digit)
const LINE_NUM = /^\p{Nd}{1,3}$/u;   // a passage's bare margin line number ("5", "10", "15")
const CROSS_TOP = 0.65;      // em over the baseline: a line crossing from there to the baseline divides the letters
export const CLEAR = 0.05;          // pt: a rule's stroke this far into a glyph's box still stands clear of it (a cell's text set
                                    // flush: AH History 2016's scheme, its rule's edge on the next cell's first letter)
const CROSS_GAP = 0.1;       // em: the room between two letters a crossing line needs (a box's side, not a glyph's edge),
                                    // and between two words two strokes end at
export const END_REACH = 0.45;      // em: a stroke ending this close to a word's box, and running away from it, ends at it (a
                                    // structure's bond: 94% of Higher Chemistry's re-set atoms' nearest within 0.25 em, 99%
                                    // within 0.45, old 2008 Q16's over its atoms 0.3; an arrow under a label, a circle round
                                    // a letter run along them)
export const SPACED = 0.04;         // em past the body's word space: atoms printed apart to stand over their bonds (0.31 em and
                                    // wider, the body's space 0.261 in the old papers); a label's words a word space apart stay
                                    // one ("200 µF", "foil A", "Period of" at 0.13-0.26 em)
const PATTERN = 3;           // strokes (path items, a drawing's or several): this many ending at a word in a chain, each
                                    // within an em of the next, running the same way, are a pattern (a hatch, a grid or a row
                                    // of ticks over a label: old Higher Biology 2011 Q6's "Spider plant", 4 pt apart; 2007
                                    // Q24's "Carbohydrate" under a grid drawn as three paths of four lines), not its bonds
                                    // (a double bond's two lines are; a bar's corners are one stroke)
export const RAISED = 0.3;          // em: a glyph this far off the last one's baseline, at its level, starts a chunk of its own
const CODE_SLACK = 0.1;      // em: a code face's jump this much wider than its printed spaces is still those spaces
const SCALE_MIN = 4;         // words on their strokes in a line: a scale's (an axis's numbers, a chart's days)
const SCALE_ALIGN = 0.15;    // em: a scale's word centred this close on its stroke, or between its column's two
const SCALE_REACH = 1.5;     // em: its strokes end this near it, straight over or under it

export interface ChunkCtx {
  widest: number;                   // the document's widest word space (em)
  space: number | null;             // the body's word space (em)
  vrules: readonly Box[];           // vertical rules (only those crossing the line can cut it)
  crossings?: Crossings;            // the region's drawn lines, as segments (a structural formula's bonds among them)
  ends?: Ends;                      // where the region's strokes no structure step has taken end (a figure's, to come)
  starts: readonly number[] | null; // in a multiple-choice piece only: where its lines start
  values?: readonly number[] | null; // and where what follows each line's opening option letter starts
  bodyStarts?: readonly number[];   // where lines of the region start (for bare margin line numbers)
  options: string;                  // the course's option letters
  fonts: readonly { family: Family }[];   // DocModel.fonts: a code face's space is no word space
}

/** rules by their middles across, for the test of one standing in a gap */
/** an upright's box with its stroke, as Rules wants it: a line drawn as a path has a box with no width (AH Biology 2025's
 *  grid lines, stroked 0.7 pt), a filled bar its own (Higher Administration 2015's header rules, 0.48 pt) */
export const uprightBox = (pg: PageModel, d: number, b: Box): Box => { const w = pg.drawings.width[d]! / 2; return [b[0] - w, b[1], b[2] + w, b[3]]; };

export class Rules {
  readonly n: number;
  private mid: Float64Array; private y0: Float64Array; private y1: Float64Array; private half: Float64Array;

  constructor(boxes: readonly Box[]) {
    const order = boxes.map((_, i) => i).sort((a, b) => (boxes[a]![0] + boxes[a]![2]) / 2 - (boxes[b]![0] + boxes[b]![2]) / 2);
    this.n = boxes.length;
    this.mid = Float64Array.from(order, (i) => (boxes[i]![0] + boxes[i]![2]) / 2);
    this.half = Float64Array.from(order, (i) => (boxes[i]![2] - boxes[i]![0]) / 2);
    this.y0 = Float64Array.from(order, (i) => boxes[i]![1]);
    this.y1 = Float64Array.from(order, (i) => boxes[i]![3]);
  }

  /** a rule's middle between x0 and x1 (0.3 pt either way: a diagram's line through a
   *  glyph's edge, 2016 P2 Q4's "of travel", is not between) that crosses the line's lower half em; clear: its stroke
   *  wholly between them too (within CLEAR), a cell's border set clear of its text, not a figure's line drawn through a word */
  between(x0: number, x1: number, base: number, size: number, clear = false): boolean {
    const mid = this.mid, from = x0 - 0.3, to = x1 + 0.3;
    let lo = 0, hi = mid.length;
    while (lo < hi) { const m = (lo + hi) >> 1; if (mid[m]! < from) lo = m + 1; else hi = m; }
    for (let i = lo; i < mid.length && mid[i]! <= to; i++) {
      if (!(this.y0[i]! <= base && this.y1[i]! >= base - 0.5 * size)) continue;
      if (!clear || (mid[i]! - this.half[i]! >= x0 - CLEAR && mid[i]! + this.half[i]! <= x1 + CLEAR)) return true;
    }
    return false;
  }

  /** where the first rule from x on that crosses the line's lower half em starts (its stroke's left side), null for none */
  after(x: number, base: number, size: number): number | null {
    const mid = this.mid;
    let lo = 0, hi = mid.length;
    while (lo < hi) { const m = (lo + hi) >> 1; if (mid[m]! < x) lo = m + 1; else hi = m; }
    for (let i = lo; i < mid.length; i++) if (this.y0[i]! <= base && this.y1[i]! >= base - 0.5 * size) return mid[i]! - this.half[i]!;
    return null;
  }
}

/** drawn lines as straight segments [x0, y0, x1, y1], for the test of one crossing a line between two letters */
export class Crossings {
  private segs: number[][];
  constructor(segs: readonly number[][]) { this.segs = segs.filter((s) => Math.abs(s[3]! - s[1]!) > 1); }   // (rising or falling: no rule along a line)
  between(x0: number, x1: number, base: number, size: number): boolean {
    const top = base - CROSS_TOP * size;
    return this.segs.some(([ax, ay, bx, by]) => {
      if (Math.min(ay!, by!) > top || Math.max(ay!, by!) < base) return false;   // (across the letters' height, top to baseline)
      const at = (y: number) => ax! + ((bx! - ax!) * (y - ay!)) / (by! - ay!), xs = [at(top), at(base)];
      return xs.every((x) => x0 - 0.3 <= x && x <= x1 + 0.3);
    });
  }
}

const distance = (x: number, y: number, b: ArrayLike<number>) => Math.hypot(Math.max(b[0]! - x, 0, x - b[2]!), Math.max(b[1]! - y, 0, y - b[3]!));
export function endsAt(e: ArrayLike<number>, b: ArrayLike<number>, reach: number): number | null {
  const d = distance(e[0]!, e[1]!, b);
  return d <= reach && distance(e[0]! + 2 * reach * e[2]!, e[1]! + 2 * reach * e[3]!, b) - d >= reach ? d : null;
}

/** strokes' ends [x, y, dx, dy, drawing] by x (structure/decorations.ts' strokeEnds), for the test of one ending at a
 *  word (a structure's bond at its atom) */
export class Ends {
  private e: (readonly number[])[];
  constructor(ends: readonly (readonly number[])[]) { this.e = [...ends].sort((a, b) => a[0]! - b[0]!); }
  get(i: number): readonly number[] { return this.e[i]!; }
  at(b: ArrayLike<number>, reach: number): [number, number][] {
    const e = this.e, from = b[0]! - reach, to = b[2]! + reach, out: [number, number][] = [];
    let lo = 0, hi = e.length;
    while (lo < hi) { const m = (lo + hi) >> 1; if (e[m]![0]! < from) lo = m + 1; else hi = m; }
    for (let i = lo; i < e.length && e[i]![0]! <= to; i++) { const d = endsAt(e[i]!, b, reach); if (d !== null) out.push([i, d]); }
    return out;
  }
}

/** a stroke ends at each of two words, each end the nearer word's (one leader's end under the gap between two words is
 *  not two: old Higher Physics 2013 Q24's "moveable piston"), a pattern's ends none, and the two not one drawing's
 *  running the same way (a graticule's two lines under "1 div", old Higher Physics 2014 Q27) */
function bonded(ends: Ends, a: ArrayLike<number>, b: ArrayLike<number>, reach: number): boolean {
  const ea = ends.at(a, reach), eb0 = ends.at(b, reach);   // (a pattern judged across both: a hatch under the gap too)
  const keep = new Set(unpatternedEnds([...new Set([...ea, ...eb0].map(([i]) => ends.get(i)))], reach / END_REACH));
  const eb = new Map(eb0.filter(([i]) => keep.has(ends.get(i)))), own = new Set(ea.filter(([i, d]) => keep.has(ends.get(i)) && !(eb.get(i)! <= d)).map(([i]) => i));
  return [...own].some((i) => [...eb.keys()].some((j) => !own.has(j) && (ends.get(i)[4] !== ends.get(j)[4] || !parallel(ends.get(i), ends.get(j)))));
}

/** of the stroke ends at a word or label, those of no pattern: PATTERN strokes or more ending in a chain, each within
 *  an em of the next, running the same way, are a hatch's, a grid's or a row of ticks', not bonds */
export function unpatternedEnds<E extends ArrayLike<number>>(at: readonly E[], em: number): E[] {
  const group = at.map((_, i) => i), root = (i: number): number => (group[i] === i ? i : (group[i] = root(group[i]!)));
  for (let i = 0; i < at.length; i++) for (let j = i + 1; j < at.length; j++)
    if (parallel(at[i]!, at[j]!) && Math.hypot(at[j]![0]! - at[i]![0]!, at[j]![1]! - at[i]![1]!) <= em) group[root(j)] = root(i);
  const strokes = new Map<number, Set<string>>();   // (each chain's strokes: its ends' drawings and items)
  at.forEach((e, i) => { const r = root(i); (strokes.get(r) ?? strokes.set(r, new Set()).get(r)!).add(`${e[4]}:${e[5]}`); });
  return at.filter((_, i) => strokes.get(root(i))!.size < PATTERN);
}
const parallel = (e: ArrayLike<number>, f: ArrayLike<number>) => e[2]! * f[2]! + e[3]! * f[3]! > 0.99;   // (within 8°)

/** a formula in a line of text (docs/converter/4_formulas.md): an item of the line, its id −1 − its index among the
 *  line's placeholders, set as one wide character */
export interface Placeholder { a0: number; a1: number; size: number; y: number; box: Box }
const PLACEHOLDER = "\uFFFC";

/** a line's items read alike, glyphs (ids ≥ 0) and formulas (placeholders, ids < 0) */
export function itemView(pg: PageModel, ph: readonly Placeholder[] = []) {
  const g = pg.glyphs, ln = pg.lines(), at = (k: number) => ph[-1 - k]!;
  return {
    a0: (k: number) => (k >= 0 ? g.a0[k]! : at(k).a0), a1: (k: number) => (k >= 0 ? g.a1[k]! : at(k).a1),
    size: (k: number) => (k >= 0 ? g.size[k]! : at(k).size), y: (k: number) => (k >= 0 ? ln.y[k]! : at(k).y),
    lv: (k: number) => (k >= 0 ? ln.lv[k]! : 0), dir: (k: number) => (k >= 0 ? g.dir[k]! : 0),
    ch: (k: number) => (k >= 0 ? ln.c.get(k) ?? g.c[k]! : PLACEHOLDER),
    box: (k: number, j: number) => (k >= 0 ? g.box[4 * k + j]! : at(k).box[j]!),
  };
}

export function spaceGaps(pg: PageModel, ids: ArrayLike<number>, fonts: readonly { family: Family }[], ph: readonly Placeholder[] = []): number[] {
  const g = pg.glyphs, v = itemView(pg, ph), out: number[] = [];
  // (a tab's jump, or the jump after one of the line's opening labels, is no word space: old AH History 2014's
  // "Article 3:⇥The Reich colours …", its jump counted, failed the justified test and its "golden.  The" was cut;
  // Higher History 2015's "(h)  (i) For credit … asked.  Where candidates", two labels)
  let prev: number | null = null, spaced = false, tab = false, word = "", lead = true;   // (lead: every word so far a label)
  for (let i = 0; i < ids.length; i++) {
    const k = ids[i]!;
    if (isSpace(v.ch(k))) { spaced = prev !== null && fonts[g.font[k]!]!.family !== "code"; tab ||= v.ch(k) === "\t"; continue; }
    if (spaced) { lead &&= LABEL.test(word); word = ""; }
    if (spaced && !tab && !lead && prev !== null && v.lv(prev) === 0 && v.lv(k) === 0) out.push((v.a0(k) - v.a1(prev)) / v.size(k));
    word += v.ch(k);
    prev = k; spaced = false; tab = false;
  }
  return out;
}

function isProse(pg: PageModel, ids: ArrayLike<number>, ph: readonly Placeholder[] = []): boolean {
  const v = itemView(pg, ph);
  let printed = 0, letters = 0;
  for (let i = 0; i < ids.length; i++) {
    const c = v.ch(ids[i]!);
    if (isSpace(c)) continue;
    printed++;
    if (isAlpha(c)) letters++;
  }
  return printed >= 12 && letters >= 0.6 * printed;
}

export function chunks(pg: PageModel, ids: ArrayLike<number>, ctx: ChunkCtx, ph: readonly Placeholder[] = []): number[][] {
  const v = itemView(pg, ph), n = ids.length, ch = v.ch;
  const sp = new Uint8Array(n);
  let spaces = 0;
  for (let i = 0; i < n; i++) spaces += sp[i] = isSpace(ch(ids[i]!)) ? 1 : 0;
  const gaps = spaceGaps(pg, ids, ctx.fonts, ph), med = gaps.length ? median(gaps) : null;
  // (1) the rules crossing the line (a graph page has thousands)
  let vrules: Rules | null = null;
  if (ctx.vrules.length) {
    let lo = Infinity, hi = -Infinity;
    for (let i = 0; i < n; i++) { const k = ids[i]!; lo = Math.min(lo, v.y(k) - v.size(k) * 0.5); hi = Math.max(hi, v.y(k)); }
    const crossing = ctx.vrules.filter((v) => v[1] <= hi && v[3] >= lo);
    if (crossing.length) vrules = new Rules(crossing);
  }
  // (2) a justified line widens the cut, cell by cell: a rule between two glyphs parts the line's cells, each its own
  // spaces (a justified cell beside its mark, its jump across the rule no word space: old AH Biology 2012 MS Q2
  // (b)(i)'s 0.59 em spaces, the mark 2.47 em on; a step's mark and two words in a cell are not, Mechanics 2026 MS Q1's
  // "•¹ use conservation of momentum", whatever the next cell's spaces)
  const widest = new Float64Array(n).fill(ctx.widest), all = Array.from(ids);
  const judge = (from: number, to: number) => {
    const part = all.slice(from, to), gs = from === 0 && to === n ? gaps : spaceGaps(pg, part, ctx.fonts, ph);
    if (gs.length < 3) return;
    const most = Math.max(...gs), mid = median(gs);
    let w = ctx.widest;
    if (most - Math.min(...gs) <= UNIFORM && most <= UNIFORM_MAX) w = Math.max(w, most + MISSING);
    else if (isProse(pg, part, ph)) {               // (a justified line of words, its sentence ends a little wider; a row
      let alike = 0;                                // of numbers, a scale's, is not prose)
      for (const x of gs) if (Math.abs(x - mid) <= UNIFORM) alike++;
      if (alike >= 0.6 * gs.length && most <= Math.min(2 * mid + UNIFORM, PROSE_MAX)) w = Math.max(w, most + MISSING);
    }
    widest.fill(w, from, to);
  };
  let cell = 0, prev = -1;
  if (vrules) for (let i = 0; i < n; i++) {
    if (sp[i]) continue;
    const k = ids[i]!, p = ids[prev]!;
    if (prev >= 0 && v.dir(k) === 0 && v.dir(p) === 0 && vrules.between(v.a1(p), v.a0(k), v.y(k), v.size(k))) { judge(cell, i); cell = i; }
    prev = i;
  }
  judge(cell, n);
  // (3) the cuts
  const space = ctx.space, out: number[][] = [];
  let cur: number[] = [], end = 0;               // (cur: indices into ids)
  const tabbed = () => {                         // (a tab printed after the chunk's last glyph: a jump to a tab stop
    for (let j = cur.length - 1; j >= 0; j--) {  // however short, N5 Computing Science 2025 Q12's "Line 24")
      if (!sp[cur[j]!]) return false;
      if (ch(ids[cur[j]!]!) === "\t") return true;
    }
    return false;
  };
  const option = (t: string) => t.length === 1 && ctx.options.includes(t);
  const code = (k: number) => ctx.fonts[pg.glyphs.font[k]!]?.family === "code";
  // (a code face's jump no wider than the spaces printed in it, one or a few of its spaces at 0.6 em each, wider than
  // the body's word space, is no cut: Higher CS 2019 MS Q12's `min ="1" max ="7"`; a jump with no space glyph is a tab)
  const spacedCode = (k: number) => {
    let p = cur.length - 1, room = 0;
    for (; p >= 0 && sp[cur[p]!]; p--) {
      const s = ids[cur[p]!]!;
      if (s < 0 || ch(s) === "\t") return false;
      room += v.a1(s) - v.a0(s);
    }
    const q = p >= 0 ? ids[cur[p]!]! : -1;
    return q >= 0 && room > 0 && code(q) && code(k) && v.a0(k) - v.a1(q) <= room + CODE_SLACK * v.size(k);
  };
  let wordy: boolean | null = null;              // (a line of words, its letters mostly small, is never cut between bonded words:
  const words = () => {                          //  a paragraph over a hatch, "Period of" between its arrows; a structure's atoms
    if (wordy === null) {                        //  are capitals, a row of formulas long as it may be)
      let small = 0, all = 0;
      for (let i = 0; i < n; i++) { const c = ch(ids[i]!); if (isAlpha(c)) { all++; if (c !== c.toUpperCase()) small++; } }
      wordy = small > all / 2;
    }
    return wordy;
  };
  // (the box of the word ending at index j, back to a space or a gap of CROSS_GAP em; or starting at j, on to one)
  const wordBox = (j: number, step: 1 | -1, stop: number): number[] => {
    while (j !== stop && sp[j]) j += step;
    const b = [Infinity, Infinity, -Infinity, -Infinity];
    for (let prev = -1; j !== stop && !sp[j]; prev = j, j += step) {
      const k = ids[j]!;
      if (prev >= 0) { const p = ids[prev]!; if ((step > 0 ? v.a0(k) - v.a1(p) : v.a0(p) - v.a1(k)) >= CROSS_GAP * v.size(k)) break; }
      for (let q = 0; q < 4; q++) b[q] = q < 2 ? Math.min(b[q]!, v.box(k, q)) : Math.max(b[q]!, v.box(k, q));
    }
    return b;
  };
  // (a scale's words, each centred on a drawn stroke ending straight over or under it, a tick or a grid's line, or between
  //  two such on either side, its column: SCALE_MIN in the line or more are cut apart, each at its printed place; set as
  //  one justified line they drifted off their columns, Higher Applications 2026 P1 Q2's days 1 to 36)
  const starts = (i: number) => !sp[i] && (i === 0 || sp[i - 1] === 1 || v.a0(ids[i]!) - v.a1(ids[i - 1]!) >= CROSS_GAP * v.size(ids[i]!));
  const scale = new Set<number>();
  if (ctx.ends) {
    for (let i = 0; i < n; i++) {
      if (!starts(i) || v.dir(ids[i]!) !== 0) continue;
      const b = wordBox(i, 1, n), sz = v.size(ids[i]!), cx = (b[0]! + b[2]!) / 2, near = SCALE_ALIGN * sz;
      const xs = ctx.ends.at(b, SCALE_REACH * sz).map(([j]) => ctx.ends!.get(j)).filter((e) => Math.abs(e[2]!) < 0.2 && (e[1]! <= b[1]! || e[1]! >= b[3]!)).map((e) => e[0]!);
      const left = Math.max(...xs.filter((x) => x < cx - near)), right = Math.min(...xs.filter((x) => x > cx + near));
      if (xs.some((x) => Math.abs(x - cx) <= near) || (Number.isFinite(left) && Number.isFinite(right) && Math.abs((left + right) / 2 - cx) <= near)) scale.add(i);
    }
    if (scale.size < SCALE_MIN) scale.clear();
  }
  let wordAt = -1;                               // (the index the word being added started at)
  const close = () => {
    while (cur.length && sp[cur[cur.length - 1]!]) cur.pop();
    if (cur.length) out.push(cur.map((i) => ids[i]!));
    cur = [];
  };
  for (let i = 0; i < n; i++) {
    if (sp[i]) { if (cur.length) cur.push(i); continue; }
    const k = ids[i]!, a = v.a0(k), e = v.a1(k), sz = v.size(k), jump = a - end;
    if (cur.length) {
      let cut = jump > widest[i]! * sz, why = "chunks.gap";
      if (cut && k >= 0 && spacedCode(k)) cut = false;
      if (cut && jump <= 1.0 * sz && "•●".includes(ch(k)) && i + 1 < n && isDigit(ch(ids[i + 1]!))) cut = false;   // (a step named in a sentence, "lose •⁴ and")
      if (!cut && tabbed()) { cut = true; why = "chunks.tab"; }
      if (cut && jump <= 1.0 * sz) {             // (an operator binds what follows it: "… + energy")
        let last = cur.length - 1;
        while (sp[cur[last]!]) last--;
        if (BINARY.has(ch(ids[cur[last]!]!))) {
          cut = false;
          if (TRACING) trace("chunks.operator", [k >= 0 ? glyphSubject(pg, k) : `${pg.doc}/${pg.index}/formula`], { jump: jump / sz });
        }
      }
      if (!cut && space !== null && (space + TAB[0]) * sz < jump && jump <= (space + TAB[1]) * sz) {
        let t = "";
        for (const j of cur) if (!sp[j]) t += ch(ids[j]!);
        if (LABEL.test(t)) { cut = true; why = "chunks.label"; }
        else if (out.length === 0 && LINE_NUM.test(t) && (ctx.bodyStarts?.filter((s) => Math.abs(a - s) <= 0.3).length ?? 0) >= 2) { cut = true; why = "chunks.lineNum"; }
        else if (option(t) && jump / sz > (med ?? space) + OPTION_JUMP) { cut = true; why = "chunks.option"; }
        else if (ctx.starts && option(t) && ((!sp[cur[cur.length - 1]!] && spaces >= 2)
            || (cur.length <= 2 && ctx.starts.some((s) => Math.abs(a - s) <= 0.3))
            || (cur[0] === 0 && (ctx.values?.filter((s) => Math.abs(a - s) <= 0.3).length ?? 0) >= 2))) { cut = true; why = "chunks.option-start"; }
          // (a jump with no space glyph where the line's words have theirs is a tab, however far a justified line's
          // spaces stretch: old Higher Chemistry 2010 Q4's "D the minimum …"; or one landing where the option's next
          // line starts: old 2012 Q24's "D Benzene undergoes …"; or one opening its line and landing where another
          // option's value starts after its letter, a tab stop the options share, its line's gaps all as wide and so
          // read as justified: AH Chemistry 2017 Q28's "A C₆H₅NH₂ + Br₂ → …", Higher Biology 2019 Q2's "D CCA AAG …";
          // never an article opening a justified line of the stem, "A possible structural …", old AH 2011 Q40)
      }
      // a rule cuts where there is room for it between the glyphs, as a crossing needs, a word space, or its stroke
      // standing clear between them: one through a word's letters cut 64 words in 30 questions, while
      // cells set flush to their rule, 0.05-0.07 em apart, are two (AH History 2016's scheme, Higher Administration
      // 2015's header, its spaces not in its lines)
      if (!cut && vrules && v.dir(k) === 0) {
        const room = jump >= CROSS_GAP * sz || sp[cur[cur.length - 1]!];
        if (vrules.between(end, a, v.y(k), sz, !room)) { cut = true; why = "chunks.rule"; }
        else if (TRACING && !room && vrules.between(end, a, v.y(k), sz)) {
          trace("chunks.ruleTight", [k >= 0 ? glyphSubject(pg, k) : `${pg.doc}/${pg.index}/formula`], { jump: jump / sz });
        }
      }

      if (!cut && v.dir(k) === 0) {                   // (a glyph on another baseline at the same level, no script: a key's digit
        let p = cur.length - 1;                       //  in its corner, N5 CS 2014 Q17's "w" and "2")
        while (p > 0 && sp[cur[p]!]) p--;
        const q = ids[cur[p]!]!;
        if (v.lv(q) === v.lv(k) && Math.abs(v.y(k) - v.y(q)) > RAISED * Math.max(sz, v.size(q))) { cut = true; why = "chunks.raised"; }
      }
      if (!cut && ctx.crossings && v.dir(k) === 0 && jump >= CROSS_GAP * sz) {   // (across either letter's height: a box beside a
        let p = cur.length - 1;                                                   //  bigger word ends at its baseline)
        while (p > 0 && sp[cur[p]!]) p--;
        const q = ids[cur[p]!]!;
        if (ctx.crossings.between(end, a, v.y(k), sz) || ctx.crossings.between(end, a, v.y(q), v.size(q))) { cut = true; why = "chunks.crossing"; }
      }
      if (!cut && ctx.ends && space !== null && !words() && jump > (space + SPACED) * sz && bonded(ctx.ends, wordBox(i - 1, -1, cur[0]! - 1), wordBox(i, 1, n), END_REACH * sz)) {
        cut = true; why = "chunks.bonded";            // (two words strokes end at: atoms on their bonds)
      }
      if (!cut && scale.has(i) && scale.has(wordAt)) { cut = true; why = "chunks.scale"; }   // (a scale's next word)
      if (cut) {
        if (TRACING) trace(why, [k >= 0 ? glyphSubject(pg, k) : `${pg.doc}/${pg.index}/formula`], { jump: jump / sz, widest: widest[i]! });
        close();
      }
    }
    if (starts(i)) wordAt = i;
    cur.push(i);
    end = cur.length === 1 ? e : Math.max(end, e);
  }
  close();
  return out;
}
