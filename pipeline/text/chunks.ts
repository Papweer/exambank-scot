// Chunks (stage1-text 5.6, from lines.py's chunks): a line cut where its glyphs leave a gap wider than the document's
// widest word space (measured from the end of one printed glyph to the start of the next, so a space followed by a
// tab's jump cuts too; a printed tab always does), where a vertical rule or a slanted stroke stands between them, or
// where a drawn line crosses the line's letters' height in a gap between two of them (a box's side, a cell's border, a
// placeholder's diagonal: AH CS 2019 Q4's seat numbers, each in its seat, were one line set with spaces), or where a
// glyph stands RAISED em off the last one's baseline at the same level (no script: a key's digit in its corner).
//   chunks(page, ids, ctx) -> each chunk's glyph ids (ids: one line's, in its order; no trailing spaces)
//   spaceGaps(page, ids, fonts) -> the gaps (em) across the line's word spaces
//   isProse(page, ids): twelve printed glyphs or more, three in five letters
//   new Rules(boxes).between(x0, x1, base, size): a rule's middle between x0 and x1 on a line, crossing its lower half em
//   new Crossings(segments).between(x0, x1, base, size): a segment crossing the line from CROSS_TOP to its baseline
//     with its x there between x0 and x1
// A justified line keeps its spaces: three or more alike (within UNIFORM, at most UNIFORM_MAX em), or a prose line's
// spaces mostly alike (at most PROSE_MAX em). After a label ("•", "I", "(a)", "1.") a jump TAB em past a word space
// cuts; so does an option's letter jumping past the line's spaces, and in a multiple-choice piece (ctx.starts) a jump
// with no space glyph where the line's words have theirs, or one landing where an option's next line starts.

import { isAlpha, isSpace } from "../core/chars.ts";
import type { Box } from "../core/geom.ts";
import { median } from "../core/stats.ts";
import type { Family } from "../pdf/faces.ts";
import type { PageModel } from "../pdf/page.ts";
import { BINARY } from "../pdf/symbols.ts";
import { TRACING, glyphSubject, trace } from "../core/trace.ts";

export const UNIFORM = 0.06;        // em: word spaces this close to each other are one stretched (justified) space
export const MISSING = 0.2;         // em: a justified line's gap with no space glyph in it may be this much wider than
                                    // its spaces (a letter's overhang: "of|an" 0.883 against 0.773)
export const PROSE_MAX = 2.5;       // em: a justified line of words stretches its spaces no wider (labels across a
                                    // diagram do)
export const UNIFORM_MAX = 1.0;     // em: no justified line stretches its spaces wider than this
export const OPTION_JUMP = 0.2;     // em past the line's median space: an option's letter's jump (an article "A" in a
                                    // justified line is spaced as its words are)
export const TAB: [number, number] = [0.15, 4.0];   // em more than a word space after a label: a tab's jump
export const LABEL = /^([•–\-*·▪]|[IVX]{1,4}|\(?[a-z]\)|\(?[ivx]{1,4}\)|\p{Nd}{1,2}[.)])$/u;   // (Python's \d: any digit)
export const CROSS_TOP = 0.65;      // em over the baseline: a line crossing from there to the baseline divides the letters
export const CROSS_GAP = 0.1;       // em: the room between two letters a crossing line needs (a box's side, not a glyph's edge)
export const RAISED = 0.3;          // em: a glyph this far off the last one's baseline, at its level, starts a chunk of its own

export interface ChunkCtx {
  widest: number;                   // the document's widest word space (em)
  space: number | null;             // the body's word space (em)
  vrules: readonly Box[];           // vertical rules (only those crossing the line can cut it)
  strokes: readonly Box[];          // slanted strokes, as their boxes (a structural formula's bonds)
  crossings?: Crossings;            // the region's drawn lines, as segments (the converter's text; not the tools')
  starts: readonly number[] | null; // in a multiple-choice piece only: where its lines start
  options: string;                  // the course's option letters
  fonts: readonly { family: Family }[];   // DocModel.fonts: a code face's space is no word space
}

/** rules by their middles across, for the test of one standing in a gap */
export class Rules {
  readonly n: number;
  private mid: Float64Array; private y0: Float64Array; private y1: Float64Array;

  constructor(boxes: readonly Box[]) {
    const order = boxes.map((_, i) => i).sort((a, b) => (boxes[a]![0] + boxes[a]![2]) / 2 - (boxes[b]![0] + boxes[b]![2]) / 2);
    this.n = boxes.length;
    this.mid = Float64Array.from(order, (i) => (boxes[i]![0] + boxes[i]![2]) / 2);
    this.y0 = Float64Array.from(order, (i) => boxes[i]![1]);
    this.y1 = Float64Array.from(order, (i) => boxes[i]![3]);
  }

  /** lines.py's rule_between: a rule's middle between x0 and x1 (0.3 pt either way: a diagram's line through a
   *  glyph's edge, 2016 P2 Q4's "of travel", is not between) that crosses the line's lower half em */
  between(x0: number, x1: number, base: number, size: number): boolean {
    const mid = this.mid, from = x0 - 0.3, to = x1 + 0.3;
    let lo = 0, hi = mid.length;
    while (lo < hi) { const m = (lo + hi) >> 1; if (mid[m]! < from) lo = m + 1; else hi = m; }
    for (let i = lo; i < mid.length && mid[i]! <= to; i++) if (this.y0[i]! <= base && this.y1[i]! >= base - 0.5 * size) return true;
    return false;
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

export function spaceGaps(pg: PageModel, ids: ArrayLike<number>, fonts: readonly { family: Family }[]): number[] {
  const g = pg.glyphs, ln = pg.lines(), out: number[] = [];
  let prev = -1, spaced = false;
  for (let i = 0; i < ids.length; i++) {
    const k = ids[i]!;
    if (isSpace(ln.c.get(k) ?? g.c[k]!)) { spaced = prev >= 0 && fonts[g.font[k]!]!.family !== "code"; continue; }
    if (spaced && ln.lv[prev] === 0 && ln.lv[k] === 0) out.push((g.a0[k]! - g.a1[prev]!) / g.size[k]!);
    prev = k; spaced = false;
  }
  return out;
}

export function isProse(pg: PageModel, ids: ArrayLike<number>): boolean {
  const g = pg.glyphs, ln = pg.lines();
  let printed = 0, letters = 0;
  for (let i = 0; i < ids.length; i++) {
    const c = ln.c.get(ids[i]!) ?? g.c[ids[i]!]!;
    if (isSpace(c)) continue;
    printed++;
    if (isAlpha(c)) letters++;
  }
  return printed >= 12 && letters >= 0.6 * printed;
}

export function chunks(pg: PageModel, ids: ArrayLike<number>, ctx: ChunkCtx): number[][] {
  const g = pg.glyphs, ln = pg.lines(), n = ids.length, ch = (k: number) => ln.c.get(k) ?? g.c[k]!;
  const sp = new Uint8Array(n);
  let spaces = 0;
  for (let i = 0; i < n; i++) spaces += sp[i] = isSpace(ch(ids[i]!)) ? 1 : 0;
  const gaps = spaceGaps(pg, ids, ctx.fonts), med = gaps.length ? median(gaps) : null;
  // (1) a justified line widens the cut
  let widest = ctx.widest;
  if (gaps.length >= 3) {
    const most = Math.max(...gaps);
    if (most - Math.min(...gaps) <= UNIFORM && most <= UNIFORM_MAX) widest = Math.max(widest, most + MISSING);
    else if (isProse(pg, ids)) {                 // (a justified line of words, its sentence ends a little wider; a row
      let alike = 0;                             // of numbers, a scale's, is not prose)
      for (const x of gaps) if (Math.abs(x - med!) <= UNIFORM) alike++;
      if (alike >= 0.6 * gaps.length && most <= Math.min(2 * med! + UNIFORM, PROSE_MAX)) widest = Math.max(widest, most + MISSING);
    }
  }
  // (2) the rules and strokes crossing the line (a graph page has thousands of strokes)
  let vrules: Rules | null = null, strokes: Rules | null = null;
  if (ctx.vrules.length) {
    let lo = Infinity, hi = -Infinity;
    for (let i = 0; i < n; i++) { const k = ids[i]!; lo = Math.min(lo, ln.y[k]! - g.size[k]! * 0.5); hi = Math.max(hi, ln.y[k]!); }
    const crossing = ctx.vrules.filter((v) => v[1] <= hi && v[3] >= lo);
    if (crossing.length) vrules = new Rules(crossing);
  }
  if (ctx.strokes.length) {
    let lo = Infinity, hi = -Infinity, big = 0;
    for (let i = 0; i < n; i++) {
      if (sp[i]) continue;
      const k = ids[i]!;
      lo = Math.min(lo, ln.y[k]!); hi = Math.max(hi, ln.y[k]!); big = Math.max(big, g.size[k]!);
    }
    if (lo === Infinity) lo = hi = 0;
    const crossing = ctx.strokes.filter((v) => v[1] <= hi && v[3] >= lo - 0.5 * big - 1.0);
    if (crossing.length) strokes = new Rules(crossing);
  }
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
  const close = () => {
    while (cur.length && sp[cur[cur.length - 1]!]) cur.pop();
    if (cur.length) out.push(cur.map((i) => ids[i]!));
    cur = [];
  };
  for (let i = 0; i < n; i++) {
    if (sp[i]) { if (cur.length) cur.push(i); continue; }
    const k = ids[i]!, a = g.a0[k]!, e = g.a1[k]!, sz = g.size[k]!, jump = a - end;
    if (cur.length) {
      let cut = jump > widest * sz, why = "chunks.gap";
      if (!cut && tabbed()) { cut = true; why = "chunks.tab"; }
      if (cut && jump <= 1.0 * sz) {             // (an operator binds what follows it: "… + energy")
        let last = cur.length - 1;
        while (sp[cur[last]!]) last--;
        if (BINARY.has(ch(ids[cur[last]!]!))) {
          cut = false;
          if (TRACING) trace("chunks.operator", [glyphSubject(pg, k)], { jump: jump / sz });
        }
      }
      if (!cut && space !== null && (space + TAB[0]) * sz < jump && jump <= (space + TAB[1]) * sz) {
        let t = "";
        for (const j of cur) if (!sp[j]) t += ch(ids[j]!);
        if (LABEL.test(t)) { cut = true; why = "chunks.label"; }
        else if (option(t) && jump / sz > (med ?? space) + OPTION_JUMP) { cut = true; why = "chunks.option"; }
        else if (ctx.starts && option(t) && ((!sp[cur[cur.length - 1]!] && spaces >= 2)
            || (cur.length <= 2 && ctx.starts.some((s) => Math.abs(a - s) <= 0.3)))) { cut = true; why = "chunks.option-start"; }
          // (a jump with no space glyph where the line's words have theirs is a tab, however far a justified line's
          // spaces stretch: old Higher Chemistry 2010 Q4's "D the minimum …"; or one landing where the option's next
          // line starts: old 2012 Q24's "D Benzene undergoes …")
      }
      if (!cut && vrules && g.dir[k] === 0 && vrules.between(end, a, ln.y[k]!, sz)) { cut = true; why = "chunks.rule"; }
      if (!cut && strokes && g.dir[k] === 0 && jump >= 0.33 * sz && strokes.between(end, a, ln.y[k]!, sz)) { cut = true; why = "chunks.stroke"; }
      if (!cut && g.dir[k] === 0) {                   // (a glyph on another baseline at the same level, no script: a key's digit
        let p = cur.length - 1;                       //  in its corner, N5 CS 2014 Q17's "w" and "2")
        while (p > 0 && sp[cur[p]!]) p--;
        const q = ids[cur[p]!]!;
        if (ln.lv[q] === ln.lv[k] && Math.abs(ln.y[k]! - ln.y[q]!) > RAISED * Math.max(sz, g.size[q]!)) { cut = true; why = "chunks.raised"; }
      }
      if (!cut && ctx.crossings && g.dir[k] === 0 && jump >= CROSS_GAP * sz) {   // (across either letter's height: a box beside a
        let p = cur.length - 1;                                                   //  bigger word ends at its baseline)
        while (p > 0 && sp[cur[p]!]) p--;
        const q = ids[cur[p]!]!;
        if (ctx.crossings.between(end, a, ln.y[k]!, sz) || ctx.crossings.between(end, a, ln.y[q]!, g.size[q]!)) { cut = true; why = "chunks.crossing"; }
      }
      if (cut) {
        if (TRACING) trace(why, [glyphSubject(pg, k)], { jump: jump / sz, widest });
        close();
      }
    }
    cur.push(i);
    end = cur.length === 1 ? e : Math.max(end, e);
  }
  close();
  return out;
}
