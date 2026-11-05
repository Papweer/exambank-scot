// Printed answer space (docs/converter/3_structure.md, "Answer space and working notes"; needed by the
// index's boundary pass, extended in stage 2): ruled lines to write on and empty boxes among a region's drawings, in a
// course whose papers rule it (course.json "answer_space": "ruled").
//   runs(page, ruled, rect, glyphs, drawings, taken, labelled?, short?, given?, code?) -> AnswerRun[] in reading order: a run of
//     answer lines (blank rules reaching the writing area's right edge, one under another), or an empty box as wide (with
//     the ruled lines beside it, short of the edge); labelled: lines with a label before them too ("RuBP ____", a template);
//     short: lines short of the edge under the text they answer too (the structure's, not the index's: what follows one
//     can still be its part's, N5 Graphic Communication 2025 Q3 (a)(i)'s picture "shown below"); given: the top left
//     corners [y, x] of boxes that are answer space though short of the edge (index_overrides.json's "box")
//   clearRun(page, run, drawings, near): nothing drawn across or beside its lines (a drawing's long centre line through
//     its outlines is no answer line), no picture beside them

import { dark } from "../core/colours.ts";
import type { PageModel } from "../pdf/page.ts";
import { DrawKind, Item } from "../pdf/paths.ts";
import { isSpace } from "../core/chars.ts";

export const LINE_W = 1.0;          // pt: an answer line is a rule no thicker
export const EDGE = 0.75;           // of the page's width: an answer line or box reaches this far right
export const MIN_LINE = 100.0;      // pt long at least
export const STEP = 40.0;           // pt: one run's lines are no further apart
export const ON = 9.0;              // pt: a glyph's foot this close above a line is written on it; one on a line's
export const LABEL = 150.0;         // baseline left of it, this far, labels it ("Mantissa ____": a template)
export const MIN_BOX: [number, number] = [150.0, 20.0];   // pt: an answer box is at least this wide and tall
export const TAB = 6.0;            // pt: a gap before a word this wide or more starts a column of text (a label's tab, not a space)
export const AFTER = 12.0;          // pt: code starting this close after a line's end on its row fills it in: a program's
                                    // printed blank ("____ ;", Higher CS 2022 Q16 (a)), never answer space; a unit after an
                                    // answer line, "____ kDa", is the body's face, its line answer space
export const BESIDE = 60.0;         // pt: ruled lines ending this close left of a kept box and filling its height (from its
                                    // top to its bottom, no further apart than STEP) are its answer area's (N5 D&M 2023-2026
                                    // Q1's lines beside a sketch box, 14-33 pt from it)

export interface AnswerRun { k: "lines" | "box"; d: Set<number>; top: number; bottom: number; x0: number; x1: number; ys: number[] }

const near = (a: number, b: number, tol = 2.0) => Math.abs(a - b) <= tol;
type R = [number, number, number, number];

export function runs(pg: PageModel, ruled: boolean, rect: R, glyphs: readonly number[], drawings: readonly number[], taken: Set<number>, labelled = false,
  short = false, given: readonly [number, number][] = [], code: (k: number) => boolean = () => false): AnswerRun[] {
  if (!ruled) return [];
  const ds = pg.drawings, g = pg.glyphs, pics = pg.pictures, W = pg.w;
  const r = (d: number): R => [ds.box[4 * d]!, ds.box[4 * d + 1]!, ds.box[4 * d + 2]!, ds.box[4 * d + 3]!];
  const black = (d: number) => dark(ds.stroke[d] !== -1 ? ds.stroke[d]! : ds.fill[d] !== -1 ? ds.fill[d]! : 0);
  const inside = (b: R) => rect[1] - 1 <= (b[1] + b[3]) / 2 && (b[1] + b[3]) / 2 <= rect[3] + 1;
  const thin = (d: number) => ds.width[d]! <= LINE_W;
  const hs = drawings.filter((d) => !taken.has(d) && ds.kind[d] === DrawKind.H && !ds.dash[d] && thin(d) && black(d) && Math.abs(r(d)[3] - r(d)[1]) < 0.6 && inside(r(d))).sort((a, b) => r(a)[1] - r(b)[1]);   // (solid: a
                                                      // dashed rule is a figure's, a box's edge or a graph's grid, N5 Engineering Science 2015 Q10's braking system)
  const vs = drawings.filter((d) => !taken.has(d) && ds.kind[d] === DrawKind.V && thin(d) && inside(r(d)));
  const onlyRe = (d: number) => ds.items.start[d + 1]! - ds.items.start[d]! === 1 && ds.items.kind[ds.items.start[d]!] === Item.RE;
  const shapes = drawings.filter((d) => !taken.has(d) && ds.kind[d] === DrawKind.SHAPE && ds.stroke[d] !== -1 && ds.fill[d] === -1 && onlyRe(d) && thin(d) && black(d) && inside(r(d)));
  const printed = glyphs.filter((k) => !isSpace(g.c[k]!)), gb = (k: number): R => [g.box[4 * k]!, g.box[4 * k + 1]!, g.box[4 * k + 2]!, g.box[4 * k + 3]!];
  const framed = (b: R, own: Set<number>) => drawings.some((k) => !own.has(k) && ds.kind[k] === DrawKind.SHAPE && r(k)[0] <= b[0] + 1 && r(k)[2] >= b[2] - 1 && r(k)[1] < b[1] - 1 && r(k)[3] > b[3] + 1)
    || Array.from({ length: pics.n }, (_, i) => i).some((i) => pics.box[4 * i]! <= b[0] + 1 && pics.box[4 * i + 2]! >= b[2] - 1 && pics.box[4 * i + 1]! < b[1] && pics.box[4 * i + 3]! > b[3]);
  const empty = (x0: number, y0: number, x1: number, y1: number, own: Set<number>) => {
    const within = (b: R) => x0 + 1 < (b[0] + b[2]) / 2 && (b[0] + b[2]) / 2 < x1 - 1 && y0 + 1 < (b[1] + b[3]) / 2 && (b[1] + b[3]) / 2 < y1 - 1;
    return !printed.some((k) => within(gb(k))) && !drawings.some((k) => !own.has(k) && within(r(k)));
  };
  const unwritten = (d: number) => {                   // (nothing written on it)
    const [x0, y, x1] = r(d);
    return !printed.some((k) => { const b = gb(k); return x0 - 1 <= (b[0] + b[2]) / 2 && (b[0] + b[2]) / 2 <= x1 + 1 && y - ON <= b[3] && b[3] <= y + 2; });
  };
  const blank = (d: number) => {                       // (nothing written on it, no label before it)
    const [x0, y] = r(d);
    return unwritten(d) && !printed.some((k) => { const b = gb(k); return Math.abs(b[3] - y) <= ON && x0 - LABEL <= b[2] && b[2] <= x0 + 2; });
  };
  // boxes: a stroked rectangle, or four rules, two of the lines as wide one over the other, joined at both ends
  const boxes: AnswerRun[] = [], edge = (x0: number, y0: number, x1: number) => x1 >= EDGE * W || given.some(([y, x]) => near(y, y0, 3) && near(x, x0, 3));
  for (const d of shapes) {
    const [x0, y0, x1, y1] = r(d);
    if (x1 - x0 >= MIN_BOX[0] && y1 - y0 >= MIN_BOX[1] && edge(x0, y0, x1) && empty(x0, y0, x1, y1, new Set([d]))) boxes.push({ k: "box", d: new Set([d]), top: y0, bottom: y1, x0, x1, ys: [] });
  }
  hs.forEach((t, i) => {
    for (const b of hs.slice(i + 1)) {
      const x0 = r(t)[0], y0 = r(t)[1], x1 = r(t)[2], y1 = r(b)[1];
      if (!(near(r(b)[0], x0) && near(r(b)[2], x1)) || y1 - y0 < MIN_BOX[1] || x1 - x0 < MIN_BOX[0] || !edge(x0, y0, x1)) continue;
      const side = (x: number) => vs.find((v) => near(r(v)[0], x, 2.5) && r(v)[1] <= y0 + 2.5 && r(v)[3] >= y1 - 2.5);
      const left = side(x0), right = side(x1);
      if (left === undefined || right === undefined || !empty(x0, y0, x1, y1, new Set([t, b, left, right]))) continue;
      boxes.push({ k: "box", d: new Set([t, b, left, right]), top: y0, bottom: y1, x0, x1, ys: [] });
      break;
    }
  });
  const kept = boxes.filter((b) => !framed([b.x0, b.top, b.x1, b.bottom], b.d)), inBox = new Set<number>();
  for (const box of kept) for (const d of [...box.d]) { if (inBox.has(d)) box.d.delete(d); else inBox.add(d); }   // (a rule between two boxes the upper's: a blank
                                                      // table, its cells boxes each, N5 Environmental Science 2021 Q3 (b)(i))
  for (const box of kept) {                           // (lines short of the edge filling a kept box's height beside it:
    const by = hs.filter((d) => {                     //  written on as it is)
      const [x0, y, x1] = r(d);
      return !inBox.has(d) && box.x0 - x1 >= -1 && box.x0 - x1 <= BESIDE && box.top - STEP / 2 <= y && y <= box.bottom + STEP / 2
        && x1 - x0 >= MIN_LINE && !framed(r(d), new Set([d])) && blank(d);
    }), ys = by.map((d) => r(d)[1]);
    if (!ys.length || ys[0]! - box.top > STEP || box.bottom - ys[ys.length - 1]! > STEP || ys.some((y, i) => i && y - ys[i - 1]! > STEP)) continue;   // (its
                                                      //  first line may stand a little over its top: N5 D&M 2023 Q1 (b)(iii)'s, 3.7 pt)
    for (const d of by) { box.d.add(d); inBox.add(d); }
    box.top = Math.min(box.top, ys[0]!); box.bottom = Math.max(box.bottom, ys[ys.length - 1]!);   // (the area: its lines too)
  }
  const first = (k: number) => {                       // (a glyph starting its line's text: nothing printed on its row within
    const b = gb(k);                                    //  a word space before it, its labels a tab's width away)
    return !printed.some((o) => o !== k && Math.abs(gb(o)[3] - b[3]) < 2 && b[0] - TAB <= gb(o)[2] && gb(o)[2] <= b[0] + 0.5);
  };
  const under = (d: number) => {                       // (a line short of the edge starting where a line of the text above it
    const [x0, y, x1] = r(d);                           //  starts, within two steps, nothing after it on its row: N5 Biology's
    return printed.some((k) => { const b = gb(k); return Math.abs(b[0] - x0) <= 3 && y - 2 * STEP <= b[3] && b[3] < y - ON && first(k); })   // one-word
      && !printed.some((k) => { const b = gb(k); return Math.abs(b[3] - y) <= ON && x1 - 2 <= b[0] && b[0] <= x1 + LABEL; });   // lines, never
  };                                                    // a template's "____;", Higher CS 2019 Q16 (b), nor a dimension arrow's half
                                                        // under a word, N5 CS 2022 Q18 (d)'s "2500px"
  const filled = (d: number) => {                      // (code set straight after it on its row)
    const [, y, x1] = r(d);
    return printed.some((k) => { const b = gb(k); return code(k) && Math.abs(b[3] - y) <= ON && x1 - 2 <= b[0] && b[0] <= x1 + AFTER; });
  };
  const lines = hs.filter((d) => {
    const [x0, y, x1] = r(d);
    if (inBox.has(d) || (x1 < EDGE * W && !(short && under(d))) || x1 - x0 < MIN_LINE || framed(r(d), new Set([d])) || !(labelled ? unwritten(d) : blank(d)) || filled(d)) return false;
    if (vs.some((v) => x0 - 2.5 <= r(v)[0] && r(v)[0] <= x1 + 2.5 && r(v)[1] - 2.5 <= y && y <= r(v)[3] + 2.5)) return false;   // (an answer line stands
                                                      // alone: an upright at an end is a table's rule, one along it a drawing's, N5 Biology 2015 Q3's DNA strand)
    return true;
  });
  const out: AnswerRun[] = [];
  for (const d of lines) {
    const last = out[out.length - 1], [x0, y, x1] = r(d);
    if (last && last.k === "lines" && near(last.x0, x0, 3) && near(last.x1, x1, 3) && y - last.ys[last.ys.length - 1]! <= STEP) { last.d.add(d); last.ys.push(y); last.bottom = y; }
    else out.push({ k: "lines", d: new Set([d]), top: y, bottom: y, x0, x1, ys: [y] });
  }
  return [...out, ...kept].sort((a, b) => a.top - b.top);
}

export function clearRun(pg: PageModel, run: AnswerRun, drawings: readonly number[], nearBy = 4.0): boolean {
  if (run.k !== "lines") return true;
  const ds = pg.drawings, pics = pg.pictures;
  return !drawings.some((i) => !run.d.has(i) && run.ys.some((y) => ds.box[4 * i + 1]! < y + nearBy && ds.box[4 * i + 3]! > y - nearBy))
    && !Array.from({ length: pics.n }, (_, i) => i).some((i) => run.ys.some((y) => pics.box[4 * i + 1]! < y + nearBy && pics.box[4 * i + 3]! > y - nearBy));
}
