// Characters drawn as shapes (docs/converter/4_formulas.md, "Drawn characters (`drawn.ts`)"): brackets
// MathType drew as curves, a modulus's bars as upright strokes, slashes as slanted ones (each a glyph of its own, its
// drawing with it), working struck through (a cancel), MathType's accents folded into the glyph under them, and radical
// signs drawn in strokes with their vinculum.
//   new Shapes(pg, drawings): the region's drawings, indexed (a graph's page holds a hundred thousand)
//   drawnCharacters(region, shapes, ss) -> {drawn, lone}, lone the bars with no partner: a character only inside a bracket
//     pair (a conditional's, the Builder's fence), else strokes; cancels(glyphs, shapes) -> {stroke by glyph}; accents(glyphs) -> glyphs
//   radicals(shapes) -> roots drawn with their vinculum; drawnSurd(shapes, bar) -> the strokes of a √ at a bar's start
// Each window is relative to the size of the glyphs beside the shape (their median).

import { isAlnum, isAlpha, isSpace } from "../core/chars.ts";
import { BASELINE, type Box, union } from "../core/geom.ts";
import { Grid } from "../core/spatial.ts";
import { median } from "../core/stats.ts";
import { FAMILIES } from "../pdf/faces.ts";
import { DrawKind, Item } from "../pdf/paths.ts";
import type { PageModel } from "../pdf/page.ts";
import { diagonal, onLine, touches } from "../pdf/strokes.ts";
import { scriptShare } from "./rows.ts";
import { centreX, centreY, SIGNS_SPACED, type MG } from "./tree.ts";

const JOIN = 0.75;                  // pt: a line ending this close to another drawing's line joins it
const LEVEL = 0.6;                  // pt: a stroke whose ends differ this little in height is level
export const BAR_LENGTH: readonly [number, number] = [2.0, 250.0];   // pt: a bar is this long at least, at most
const CANCEL_LONG = 2.0;            // em of its glyph: a stroke cancelling it is no longer
const CANCEL_OFF = 0.2;             // em: and passes this close to its middle
export const ACCENTS: Readonly<Record<string, string>> = { "˙": "\\dot", "¨": "\\ddot", "^": "\\hat", "ˆ": "\\hat", "~": "\\tilde", "˜": "\\tilde", "→": "\\vec", "⎯": "\\bar", "¯": "\\bar", "/": "\\cancel",
  // MathType's accents (MT Extra's "nosp" glyphs): set over a glyph, not beside it; an extender alone over one letter,
  // as wide as it, its bar (old AH Maths 2012 scheme Q3's w̄); and Unicode's combining marks (Word's v̄: U+0305 after
  // the v, on its baseline)
  "\u0305": "\\bar", "\u0304": "\\bar", "\u0307": "\\dot", "\u0302": "\\hat", "\u0303": "\\tilde", "\u20D7": "\\vec" };
const COMBINING = /^\p{Mn}$/u;
const SPACING = "ˆ˜¯¨";             // accents in any face, over the letter: no text prints them (AH Statistics' p̂, Times over Trebuchet's lines; X̄, Cambria Math's; old AH Mechanics 2012 MS A10's ẍ)
export const OVER_HEADS: Readonly<Record<string, string>> = { "→": "\\overrightarrow", "←": "\\overleftarrow", "↔": "\\overleftrightarrow" };
export const EXTENDER = "⎯";        // an arrow's extender
const WORD_EXTENDER = "\u20D7";     // (Word's: an equation's stretched arrow, its head and these overlapping along it)
export const STRUCK = "/";          // printed inside a letter, an accent: \cancel, its stroke no character (N5 Mathematics' working)
const ARROWS = "→←⟶⟵↔";             // heads an extender runs on from

const ARROW_JOIN = 0.5;             // pt: an arrow's strokes meet this close
const SUBSCRIPT_DOWN = 0.5, SUBSCRIPT_SIZE = 0.85;   // em under its letter's baseline at most; of the arrow's size at most
const STOP_OR_BAR = /^[\p{P}|]$/u;   // no letter of a vector's, though under its arrow's end: a stop, a modulus's bar
const FILLED_ARROW = 7, ARROW_LONG = 5;   // a filled arrow's outline: straight lines (shaft and head), its width over its height at least
const MODULUS_TALL = 6.0;           // em: a modulus's or determinant's bar is no taller
const ON_GLYPH = [0.8, 0.5] as const;   // of a shape's width and height lying on a glyph's box: that glyph's own (a
                                        // slash across a narrow "1" lies half on it: 2019 Higher scheme Q7's ⅓)
const COMBINING_OFF = 0.25;         // em of its letter: a combining mark's baseline may stand this far off it
const BRACE_ITEMS = 10;             // a drawn bracket of this many pieces or more may be a brace
const BRACE_BAND = 0.1;             // of its height: its points this near a quarter of the way up or down from its middle
const BRACE_STEM = 0.35;            // of its width: stand this far in from its point, a brace's stem

/** a region's drawings with their boxes, items and an index by box */
export class Shapes {
  readonly pg: PageModel;
  readonly ids: number[];
  private grid: Grid;
  private local: Map<number, number>;

  constructor(pg: PageModel, ids: readonly number[]) {
    this.pg = pg;
    this.ids = [...ids];
    const boxes = new Float64Array(4 * ids.length);
    ids.forEach((d, i) => boxes.set(pg.drawings.box.subarray(4 * d, 4 * d + 4), 4 * i));
    this.grid = new Grid(boxes, 16);
    this.local = new Map(ids.map((d, i) => [d, i]));
  }
  box(d: number): Box { const b = this.pg.drawings.box; return [b[4 * d]!, b[4 * d + 1]!, b[4 * d + 2]!, b[4 * d + 3]!]; }
  kind(d: number): number { return this.pg.drawings.kind[d]!; }
  has(d: number): boolean { return this.local.has(d); }
  /** the region's drawings whose boxes meet box ± pad, in drawing order */
  near(box: Box, pad = 0): number[] { return Array.from(this.grid.query(box, pad), (i) => this.ids[i]!); }
  /** a drawing's items: [kind, 8 coordinates] */
  items(d: number): { kind: number; p: Float64Array }[] {
    const it = this.pg.drawings.items, out: { kind: number; p: Float64Array }[] = [];
    for (let j = it.start[d]!; j < it.start[d + 1]!; j++) out.push({ kind: it.kind[j]!, p: it.xy.subarray(8 * j, 8 * j + 8) });
    return out;
  }
  /** another of the region's drawings than these passes within JOIN of the point */
  joinedAt(x: number, y: number, not: (e: number) => boolean): boolean {
    return this.near([x, y, x, y], JOIN).some((e) => !not(e) && onLine(this.pg, x, y, e, JOIN));
  }
}

/** every point of a drawing lies along its box's rising diagonal (a slash), or its falling one, within tol pt */
const onDiagonal = (sh: Shapes, d: number, tol = 1.0, rising = true): boolean => diagonal(sh.pg, d, tol, rising);

const gap = (a: Box, b: Box) => Math.max(0, b[0] - a[2], a[0] - b[2]);
const overlapY = (a: Box, b: Box) => Math.min(a[3], b[3]) - Math.max(a[1], b[1]);

/** the region's printed level glyphs, by box, for the few a shape can reach */
class Near {
  readonly glyphs: MG[];
  readonly small: number; readonly big: number;
  private grid: Grid;
  constructor(glyphs: readonly MG[]) {
    this.glyphs = [...glyphs];
    const boxes = new Float64Array(4 * glyphs.length);
    glyphs.forEach((g, i) => boxes.set(g.box, 4 * i));
    this.grid = new Grid(boxes, 16);
    this.small = glyphs.length ? Math.min(...glyphs.map((g) => g.size)) : 0;
    this.big = glyphs.length ? Math.max(...glyphs.map((g) => g.size)) : 0;
  }
  /** the glyphs whose boxes meet box ± pad, in the region's order */
  around(box: Box, pad: number): MG[] { return Array.from(this.grid.query(box, pad), (i) => this.glyphs[i]!); }
}

const drawnGlyph = (c: string, n: number, d: number, sz: number, box: Box, y: number): MG => ({
  kind: "g", k: -1 - n, c, size: sz, x: box[0], y, a0: box[0], a1: box[2], box, ink: box, b: false, it: false, family: "other", role: "text", font: -1, dir: 0, lv: 0, line: -1, drawn: [d],
});

/** the letters and digits under an arrow, from x0 to tipX at height y */
const underArrow = (near: Near, x0: number, tipX: number, y: number): MG[] => near.around([x0, y, tipX, y + 1.2 * near.big], 0).filter((g) => isAlnum(g.c));

/** an arrow drawn over letters: a level stroke, and an open head of two strokes ending at its right end, a path each (the
 *  Higher Mathematics papers' vectors, RS→) -> its glyph; null with no letters under it */
function drawnArrow(near: Near, sh: Shapes, head: number, r: Box, strokes: readonly ArrayLike<number>[], n: number): MG | null {
  const tipX = r[2], y = (r[1] + r[3]) / 2, tip = (p: ArrayLike<number>) => [0, 2].some((i) => Math.abs(p[i]! - tipX) <= ARROW_JOIN && Math.abs(p[i + 1]! - y) <= ARROW_JOIN);
  if (r[2] - r[0] >= r[3] - r[1] || r[3] - r[1] > near.big || !strokes.every(tip)) return null;
  const rule = sh.near([tipX - ARROW_JOIN, y - ARROW_JOIN, tipX + ARROW_JOIN, y + ARROW_JOIN], 0)
    .find((e) => sh.kind(e) === DrawKind.H && Math.abs(sh.box(e)[2] - tipX) <= ARROW_JOIN && Math.abs((sh.box(e)[1] + sh.box(e)[3]) / 2 - y) <= ARROW_JOIN);
  if (rule === undefined) return null;
  const x0 = sh.box(rule)[0], under = underArrow(near, x0, tipX, y);
  return under.length ? { ...drawnGlyph("→", n, head, median(under.map((g) => g.size)), [x0, r[1], tipX, r[3]], y), drawn: [rule, head] } : null;
}

/** an arrow drawn whole, one filled outline: a shaft's flat end at its left, one point at its right, level with its
 *  middle (old AH Mathematics 2013 Q9's AB→, old Higher 2013's TC→) -> its glyph; null but over two or three letters: digits a
 *  graph's scale under its axis (AH Mechanics 2016 scheme Q6), one letter a diagram's arrow over a label */
function filledArrow(near: Near, d: number, r: Box, strokes: readonly ArrayLike<number>[], n: number): MG | null {
  const y = (r[1] + r[3]) / 2, xs = strokes.map((p) => p[0]!), tip = strokes.filter((p) => r[2] - p[0]! <= ARROW_JOIN);
  if (strokes.length !== FILLED_ARROW || r[2] - r[0] < ARROW_LONG * (r[3] - r[1]) || xs.filter((x) => x - r[0] <= ARROW_JOIN).length !== 2) return null;
  if (tip.length !== 1 || Math.abs(tip[0]![1]! - y) > ARROW_JOIN) return null;
  const under = underArrow(near, r[0], r[2], y);
  return under.length >= 2 && under.length <= 3 && under.every((g) => isAlpha(g.c)) ? drawnGlyph("→", n, d, median(under.map((g) => g.size)), r, y) : null;
}

/** brackets MathType drew as shapes (narrow, tall, beside a line's text, in facing pairs: "(" or ")" by the way the
 *  curve bows), a modulus's bars drawn as upright strokes a character tall, in pairs (2016 AH scheme Q13's
 *  "ln|x + 4|"), and slanted strokes drawn as slashes (Word's "½", "V²/R = 2·7²/3·6") */
export function drawnCharacters(horiz: readonly MG[], sh: Shapes, ss: number): { drawn: MG[]; lone: MG[] } {
  if (!horiz.length) return { drawn: [], lone: [] };
  const near = new Near(horiz), out: MG[] = [];
  let page: Shapes | null = null;                    // (every drawing of the page, made once a stroke needs them)
  const paged = () => (page ??= new Shapes(sh.pg, Array.from({ length: sh.pg.drawings.n }, (_, i) => i)));
  // a stroke meeting one is a diagram's, whoever has it, a circuit's junction or a hidden one: Higher Physics 2017
  // Q12's wires; met by its path, not its box (a box drawn round a formula holds its bars: old Higher Mathematics 2007
  // P2 Q1's |u||v|)
  const meets = (r: Box, d: number) => paged().near(r, JOIN).some((e) => e !== d && touches(sh.pg, d, e, JOIN));
  let signs: Set<number> | null = null;
  const signStrokes = () => (signs ??= new Set(radicals(sh).flatMap((r) => r.drawings)));
  // a structural formula's bonds leaning the other way: found once a slash is in question, graph pages hold thousands;
  // a root sign's own falling stroke is none: AH Statistics' s/√n, its slash left a figure
  let falling: Box[] | null = null;
  const bonds = () => (falling ??= sh.ids.filter((d) => {
    const b = sh.box(d);
    return !signStrokes().has(d) && sh.kind(d) === DrawKind.SHAPE && b[3] - b[1] >= 3.0 && b[2] - b[0] >= 1.0 && onDiagonal(sh, d, 1.0, false);
  }).map((d) => sh.box(d)));
  for (const d of sh.ids) {
    const r = sh.box(d), w = r[2] - r[0], h = r[3] - r[1], items = sh.items(d);
    if (near.around(r, 0).some((g) => Math.min(g.ink[2], r[2]) - Math.max(g.ink[0], r[0]) >= Math.max(ON_GLYPH[0] * w, 0)
        // drawn on a glyph's ink: its shadow or outline, the 2025 AH paper Q8 diagram's "BARRIER", never a character; a
        // font box past a modulus's bar is none, old 2013 AH scheme Q10's "|z − 1|", its 1's advance 0.3 pt over
        && Math.min(g.ink[2], r[2]) >= Math.max(g.ink[0], r[0]) && Math.min(g.ink[3], r[3]) - Math.max(g.ink[1], r[1]) >= ON_GLYPH[1] * h)) continue;
    // dashed: a table's rule, old Higher 2010 scheme Q21's
    if (sh.kind(d) === DrawKind.V && items.length === 1 && !sh.pg.drawings.dash[d] && 0.8 * near.small <= h && h <= MODULUS_TALL * near.big) {
      const bar = modulus(near, r, d, out.length, ss);
      // a stroke meeting another is a diagram's: a graph's grid beside its labels, N5 2024 P2 Q1
      if (bar && !meets(r, d)) out.push(bar);
      continue;
    }
    const strokes = items.filter((it) => it.kind === Item.L);
    if (sh.kind(d) === DrawKind.SHAPE && strokes.length === items.length && (strokes.length === 2 || strokes.length === FILLED_ARROW)) {
      const pts = strokes.map(({ p }) => p), arrow = strokes.length === 2 ? drawnArrow(near, sh, d, r, pts, out.length) : filledArrow(near, d, r, pts, out.length);
      if (arrow) { out.push(arrow); continue; }
    }
    if (sh.kind(d) === DrawKind.SHAPE && strokes.length >= 2 && strokes.length === items.length && strokes.every(({ p }) => (p[0]! - p[2]!) * (p[1]! - p[3]!) < 0 && Math.abs(p[1]! - p[3]!) > 3.0)) {
      const found = strokes.map(({ p }) => slash(near, [Math.min(p[0]!, p[2]!), Math.min(p[1]!, p[3]!), Math.max(p[0]!, p[2]!), Math.max(p[1]!, p[3]!)], [[p[0]!, p[1]!], [p[2]!, p[3]!]], d, sh, bonds, ss));
      if (found.every((f) => f !== false)) for (const f of found) if (f) out.push({ ...f, k: -1 - out.length });   // (several
      continue;                                       // slashes drawn as one shape, "V²/R = 2·7²/3·6": every stroke a slash's shape)
    }
    const curve = items.some((it) => it.kind === Item.C);
    const slashy = slashSized(w, h, near.small, near.big) || (sh.kind(d) === DrawKind.SHAPE && h > 0 && w > 0 && onDiagonal(sh, d) && fractionStroke(near, r, ss));
    const curvy = curve && !(w > 0.45 * near.big || h < 0.8 * near.small || h < 2.0 * w);
    if (!slashy && !curvy) continue;                  // (neither a slash nor a bracket at any size here: a graph's lines)
    if (sh.kind(d) === DrawKind.SHAPE && h > 0 && w > 0 && onDiagonal(sh, d)) {   // a slash, stroked or filled
      const f = slash(near, r, [[r[0], r[3]], [r[2], r[1]]], d, sh, bonds, ss);
      if (f) out.push({ ...f, k: -1 - out.length });
      continue;
    }
    if (sh.kind(d) !== DrawKind.SHAPE || w <= 0 || h <= 0 || !curve || !curvy) continue;
    const beside = near.around(r, 0.5 * near.big).filter((g) => g.box[1] < r[3] && g.box[3] > r[1] && gap(g.box, r) < 0.5 * g.size);
    // a sign too: old Higher 2010 P1 Q3's column, its − against the curve
    if (!beside.some((g) => isAlnum(g.c) || SIGNS_SPACED.has(g.c))) continue;
    const sz = median(beside.map((g) => g.size));
    // narrow and tall: a circle round a charge's sign is no bracket
    if (!(w <= 0.45 * sz && h >= 0.8 * sz && h >= 2.0 * w)) continue;
    const pts: [number, number][] = [];
    for (const it of items) if (it.kind === Item.C) for (const k of [0, 2, 4, 6]) pts.push([it.p[k]!, it.p[k + 1]!]);
    const mid = (r[1] + r[3]) / 2;
    let middle = pts[0]!;
    for (const p of pts) if (Math.abs(p[1] - mid) < Math.abs(middle[1] - mid)) middle = p;
    const opens = middle[0] < (r[0] + r[2]) / 2, quarter = items.flatMap(({ p }) => [[p[0]!, p[1]!]]).filter(([, y]) => Math.abs(Math.abs(y! - mid) - h / 4) < BRACE_BAND * h).map(([x]) => (opens ? x! - r[0] : r[2] - x!) / w);
    // a stem already at its middle a quarter of the way out, a "(" still curving: N5 Chemistry's
    const brace = items.length >= BRACE_ITEMS && quarter.length > 0 && median(quarter) >= BRACE_STEM;
    out.push(drawnGlyph(brace ? (opens ? "{" : "}") : opens ? "(" : ")", out.length, d, sz, r, median(beside.map((g) => g.y))));
  }
  const every = doubled(out, sh, ss);
  const parted = (a: MG, b: MG) => {                  // (an upright longer than both between them: a table's, two cells' strokes)
    const [l, r] = a.box[0] < b.box[0] ? [a, b] : [b, a], top = Math.min(l.box[1], r.box[1]), foot = Math.max(l.box[3], r.box[3]);
    return paged().near([l.box[2], top, r.box[0], foot], 0).some((e) => {
      const u = paged().box(e);
      return paged().kind(e) === DrawKind.V && l.box[2] < u[0] && u[2] < r.box[0] && u[1] < top - 1 && u[3] > foot + 1;
    });
  };
  const keep = every.filter((g) => g.c === "/" || g.c in OVER_HEADS || paired(g, every, parted));
  return { drawn: keep, lone: every.filter((g) => g.c === "|" && !keep.includes(g)) };
}

/** a bar and the stroke beside it as one double bar, ‖ (AH Engineering Science 2023 MS Q9's ‖R_A‖, its strokes 1.6 pt apart:
 *  read as bars each, an empty pair and a stray; the stroke further from the letters no bar of its own). On each line left
 *  to right: an opening bar may be double, a closing one only if its opening was: |u||v|'s middle two are two bars */
function doubled(drawn: readonly MG[], sh: Shapes, ss: number): MG[] {
  const gone = new Set<number>(), done = new Map<MG, MG>(), tall = (g: MG, b: Box) => overlapY(g.box, b) >= 0.9 * (g.box[3] - g.box[1]);
  const bars = drawn.filter((g) => g.c === "|").sort((a, b) => a.box[0] - b.box[0]);
  for (const g of bars) {
    if (g.drawn?.every((d) => gone.has(d))) continue;  // (the twin of the bar before it)
    const before = [...done.values()].filter((h) => tall(g, h.box) && h.box[0] < g.box[0]);
    const x = (g.box[0] + g.box[2]) / 2, closes = before.length % 2 === 1, twin = closes && !before.at(-1)!.double ? undefined
      : sh.ids.find((e) => !g.drawn?.includes(e) && sh.kind(e) === DrawKind.V && !gone.has(e) && Math.abs(sh.box(e)[0] - x) < 0.3 * g.size && sh.box(e)[0] > x - 0.01 * g.size && tall(g, sh.box(e)));
    if (twin === undefined) { done.set(g, g); continue; }
    gone.add(twin);
    const t = sh.box(twin), box: Box = [Math.min(g.box[0], t[0]), g.box[1], Math.max(g.box[2], t[2]), g.box[3]];
    done.set(g, { ...g, double: true, box, ink: box, x: box[0], a0: box[0], a1: box[2], drawn: [...(g.drawn ?? []), twin] });
  }
  const out = drawn.flatMap((g) => (g.c !== "|" ? [g] : done.has(g) ? [done.get(g)!] : []));
  // a pair stands on one line: the closing bar of |R_A|, sized by the subscript alone beside it
  for (const g of out) if (g.c === "|") for (const h of out) if (h.c === "|" && g.size < scriptShare(ss) * h.size && overlapY(g.box, h.box) >= 0.9 * (g.box[3] - g.box[1])) { g.size = h.size; g.y = h.y; }
  return out;
}

/** an upright stroke as a modulus's bar: a character tall or a determinant's rows (0.8 to MODULUS_TALL em of the glyphs
 *  beside it: old AH 2014 scheme Q5's three rows), a letter, digit or bracket within half an em of it along most of its
 *  height (old AH 2013 Q13's |f(x + h)|, only its ")" beside the closing bar) */
function modulus(near: Near, r: Box, d: number, n: number, ss: number): MG | null {
  const beside = near.around(r, 0.5 * near.big).filter((g) => g.box[1] < r[3] && g.box[3] > r[1] && gap(g.box, r) < 0.5 * g.size
    && overlapY(g.box, r) >= 0.5 * (g.box[3] - g.box[1]));
  if (!beside.some((g) => isAlnum(g.c) || "()[]".includes(g.c))) return null;
  const sz = median(beside.map((g) => g.size));
  if (!(0.8 * sz <= r[3] - r[1] && r[3] - r[1] <= MODULUS_TALL * sz)) return null;
  // its baseline the text's beside it, not a power's: old 2013 AH scheme Q10's |z − 1|²
  const top = Math.max(...beside.map((g) => g.size)), full = beside.filter((g) => g.size >= scriptShare(ss) * top);
  return drawnGlyph("|", n, d, sz, [r[0] - 0.3, r[1], r[2] + 0.3, r[3]], median(full.map((g) => g.y)));
}

/** a slash's size for its text's (glyphs from small to big pt): half the smallest to twice the biggest tall, no wider than
 *  1.3 em of it, leaning a fifth as far across as it rises at least */
const slashSized = (w: number, h: number, small: number, big: number) => h >= 0.5 * small && h <= 2.0 * big && w <= 1.3 * big && w >= 0.2 * h;

/** a stroke taller than any slash that a fraction is set on: full-size letters or digits at its upper left and lower right,
 *  on neither other corner (AH Statistics 2021 scheme Q8's 2/√50; never the slash between two whole fractions, AH Chemistry
 *  2022's ½/−½). No more than three lines tall */
function fractionStroke(near: Near, bb: Box, ss: number): boolean {
  const cx = (bb[0] + bb[2]) / 2, cy = (bb[1] + bb[3]) / 2, tall = bb[3] - bb[1];
  if (tall > 3 * near.big || bb[2] - bb[0] > 2 * near.big) return false;
  const round = near.around(bb, 0.5 * near.big).filter((g) => isAlnum(g.c) && overlapY(g.box, bb) >= 0.5 * (g.box[3] - g.box[1]));
  const top = Math.max(0, ...round.map((g) => g.size)), full = round.filter((g) => g.size >= scriptShare(ss) * top);
  const upLeft = (g: MG) => centreX(g) < cx && centreY(g) < cy, downRight = (g: MG) => centreX(g) > cx && centreY(g) > cy;
  return full.some(upLeft) && full.some(downRight) && full.every((g) => upLeft(g) || downRight(g));
}

/** a stroke through a glyph's middle strikes it out, however long: no slash stands in what it divides (Higher Mathematics
 *  2016 scheme Q14's crossed-out "2, 4") */
const strikes = (near: Near, ends: readonly [number, number][]): boolean => {
  const [[x0, y0], [x1, y1]] = ends as [[number, number], [number, number]], length = Math.hypot(x1 - x0, y1 - y0);
  const bb: Box = [Math.min(x0, x1), Math.min(y0, y1), Math.max(x0, x1), Math.max(y0, y1)];
  return near.around(bb, 0).some((g) => {
    if (isSpace(g.c)) return false;
    const cx = (g.ink[0] + g.ink[2]) / 2, cy = (g.ink[1] + g.ink[3]) / 2;
    return bb[0] <= cx && cx <= bb[2] && bb[1] <= cy && cy <= bb[3] && Math.abs((x1 - x0) * (y0 - cy) - (x0 - cx) * (y1 - y0)) / length <= CANCEL_OFF * g.size;
  });
};

/** a slanted stroke as a slash; null where it is no slash where it stands; false where it has no slash's shape. A
 *  slash is a character's size and leans (a fifth as far across as it rises, at least), stands beside a letter or digit
 *  along that glyph's height, and alone: a line joined to another drawing at an end is the diagram's (an angle's ray, a
 *  wire: 2016 P2 Q10's line by "18°"); an end inside a glyph is a bond into its atom (Higher Chemistry 2015 Q13's
 *  ring); a stroke leaning the other way near it makes it a structural formula's bond (Higher Chemistry 2016 Q6) */
function slash(near: Near, bb: Box, ends: [number, number][], d: number, sh: Shapes, bonds: () => Box[], ss: number): MG | null | false {
  const w = bb[2] - bb[0], h = bb[3] - bb[1], tall = !slashSized(w, h, near.small, near.big);
  if (tall && !fractionStroke(near, bb, ss)) return false;
  if (strikes(near, ends)) return null;
  const by = near.around(bb, 0.4 * near.big).filter((g) => g.box[1] < bb[3] && g.box[3] > bb[1] && gap(g.box, bb) < 0.4 * g.size);
  if (!by.length) return false;
  const sz = median(by.map((g) => g.size));
  if (!tall && !fractionStroke(near, bb, ss) && !slashSized(w, h, sz, sz)) return false;
  const beside = by.filter((g) => isAlnum(g.c) && overlapY(g.box, bb) >= 0.5 * (g.box[3] - g.box[1]));
  if (!beside.length) return null;
  if (by.some((g) => isAlnum(g.c) && ends.some(([x, y]) => g.box[0] + 0.15 * (g.box[2] - g.box[0]) <= x && x <= g.box[2] - 0.15 * (g.box[2] - g.box[0]) && g.box[1] <= y && y <= g.box[3]))) return null;
  if (bonds().some((r) => Math.max(gap(r, bb), r[1] - bb[3], bb[1] - r[3]) < 1.5 * sz)) return null;
  const own = sh.box(d), same = (e: number) => { const b = sh.box(e); return e === d || b.every((v, i) => Math.abs(v - own[i]!) < 0.5); };
  if (ends.some(([x, y]) => sh.joinedAt(x, y, same))) return null;   // (its own stroke and fill aside)
  return { kind: "g", k: 0, c: "/", size: sz, x: bb[0], y: Math.max(...by.map((g) => g.y)), a0: bb[0], a1: bb[2], box: bb, ink: bb, b: false, it: false, family: "other", role: "text", font: -1, dir: 0, lv: 0, line: -1, drawn: [d] };
}

/** a drawn bracket's partner drawn too, facing it on its line (a lone curve beside a label is an angle's arc: 2016 P1
 *  Q13's ") 36°"); a bar, another bar on its line apart from it */
function paired(g: MG, drawn: readonly MG[], parted: (a: MG, b: MG) => boolean): boolean {
  if (g.c === "|") return drawn.some((h) => h !== g && h.c === "|" && Math.abs(h.box[0] - g.box[0]) >= 0.3 * g.size && overlapY(g.box, h.box) >= 0.5 * (g.box[3] - g.box[1]) && !parted(g, h));
  return drawn.some((h) => {
    if (!"(){}".includes(h.c) || h.c === g.c || "()".includes(h.c) !== "()".includes(g.c)) return false;
    const [left, right] = "({".includes(g.c) ? [g, h] : [h, g];
    return left.box[2] <= right.box[0] && overlapY(left.box, right.box) >= 0.5 * Math.min(g.box[3] - g.box[1], h.box[3] - h.box[1]);
  });
}

/** a Latin or Greek letter or a digit ("º" is no such) */
const cancellable = (c: string) => /^[A-Za-z0-9]$/.test(c) || ("α" <= c && c <= "ω") || ("Α" <= c && c <= "Ω");

/** working struck through by hand: one straight slanting stroke across a letter or digit, through its middle, alone
 *  over it and joined to no other drawing (old 2007 scheme Q3's "½ m̸v² = GMm̸/r"; a diagram's line meets another: old
 *  Higher 2010 Q28's line through "30º") -> the stroke by its glyph */
export function cancels(glyphs: readonly MG[], sh: Shapes): Map<MG, number> {
  const struck = new Map<MG, number>(), printed = glyphs.filter((g) => !isSpace(g.c));
  if (!printed.length) return struck;
  const near = new Near(printed), big = near.big, taken = new Set<MG>();
  for (const d of sh.ids) {
    const items = sh.items(d);
    if (sh.kind(d) !== DrawKind.SHAPE || items.length !== 1 || items[0]!.kind !== Item.L) continue;
    const p = items[0]!.p, [x0, y0, x1, y1] = [p[0]!, p[1]!, p[2]!, p[3]!], b = sh.box(d), length = Math.hypot(x1 - x0, y1 - y0);
    if (Math.abs(x1 - x0) < 1.0 || Math.abs(y1 - y0) < 1.0 || length > CANCEL_LONG * big) continue;
    const under = near.around([b[0] - 1, b[1] - 1, b[2] + 1, b[3] + 1], big).filter((g) => b[0] - 1 <= centreX(g) && centreX(g) <= b[2] + 1 && b[1] - 1 <= centreY(g) && centreY(g) <= b[3] + 1);
    if (under.length !== 1 || taken.has(under[0]!) || !cancellable(under[0]!.c)) continue;
    const g = under[0]!, off = Math.abs((x1 - x0) * (y0 - centreY(g)) - (x0 - centreX(g)) * (y1 - y0)) / length;
    if (length <= CANCEL_LONG * g.size && off <= CANCEL_OFF * g.size && ![[x0, y0], [x1, y1]].some(([x, y]) => sh.joinedAt(x!, y!, (e) => e === d))) {
      struck.set(g, d); taken.add(g);
    }
  }
  return struck;
}

/** set in MathType's own fonts (MT Extra, or the anonymous subsets of its exports: "CIDFont+F2") */
const mathtypeFace = (g: MG) => g.family === "maths-extra" || g.family === "euclid-one" || g.family === "mathtype";

/** arrows set over several glyphs (a vector, AB→), less than an em and a fifth over what they span: MathType's, MT
 *  Extra's extenders and its head end to end on a baseline of their own (AH Mathematics 2024 P2 Q14), Word's the same
 *  with U+20D7s, or one arrow, scaled or drawn, as wide as the two or three letters under it, a stop beside them no
 *  letter (old AH Mathematics 2008 Q14's AC→) -> [the arrow's pieces, the glyphs under it] */
export function overArrows(glyphs: readonly MG[]): [MG[], MG[]][] {
  const out: [MG[], MG[]][] = [];
  for (const h of glyphs) {
    if (!(h.c in OVER_HEADS)) continue;
    // extenders end to end are MathType's in any face: an unnamed subset's, old Higher 2011 MS; or Word's, old Higher
    // 2013 MS's AT→ in Cambria Math
    const pieces = growRun(h, glyphs);
    if (!mathtypeFace(h) && pieces.length < 2) {      // (one arrow as wide as the letters under it)
      const x0 = h.box[0], x1 = h.box[2];
      const over = glyphs.filter((g) => g !== h && !STOP_OR_BAR.test(g.c) && x0 - 0.5 <= centreX(g) && centreX(g) <= x1 + 0.5 && 0 < g.y - h.y && g.y - h.y < 1.2 * g.size);
      const line = over[0]?.y ?? 0;
      // (its letters' subscripts, past its reach under it: Higher 2025 scheme Q14's C₁C₃→)
      const scripts = glyphs.filter((g) => !over.includes(g) && !STOP_OR_BAR.test(g.c) && x0 - 0.5 <= centreX(g) && centreX(g) <= x1 + 0.5 && g.y > line && g.y - line < SUBSCRIPT_DOWN * h.size && g.size < SUBSCRIPT_SIZE * h.size);
      const under = [...over, ...scripts], lo = Math.min(...under.map((g) => g.box[0])), hi = Math.max(...under.map((g) => g.box[2]));
      // (a stop's box over the gap between two vectors' letters parts them: old Higher 2014 scheme Q4's OB.OD)
      const parted = (a: number, b: number) => glyphs.some((g) => STOP_OR_BAR.test(g.c) && Math.abs(g.y - line) < 0.5 && Math.min(a, b) - 0.5 <= centreX(g) && centreX(g) <= Math.max(a, b) + 0.5);
      const word = glyphs.some((g) => !over.includes(g) && isAlpha(g.c) && Math.abs(g.y - line) < 0.5 && ((Math.abs(g.box[2] - lo) < 0.1 * h.size && !parted(g.box[2], lo)) || (Math.abs(g.box[0] - hi) < 0.1 * h.size && !parted(g.box[0], hi))));
      if (over.length >= 2 && over.length <= 3 && over.every((g) => /^\p{Lu}$/u.test(g.c) || (/^\p{L}$/u.test(g.c) && g.it && FAMILIES[g.family].role === "maths"))
          // (no longer than them, and they no word's: an arrow can be the shorter, old Higher 2008 P2 Q2's PQ→) (a
          // vector's letters are its points, capitals, upright on old Higher Mathematics' papers, or italic in a maths
          // face: the next line's "we" under an arrow in text is no vector)
          && lo - x0 <= 0.3 * h.size && x1 - hi <= 0.3 * h.size && !word)
        out.push([[h], under]);
      continue;
    }
    const run = pieces;
    const x0 = Math.min(...run.map((g) => g.box[0])), x1 = Math.max(...run.map((g) => g.box[2]));
    const over = glyphs.filter((g) => !run.includes(g) && x0 - 0.5 <= centreX(g) && centreX(g) <= x1 + 0.5 && 0 < g.y - h.y && g.y - h.y < 1.2 * g.size);
    if (run.length > 1 && over.length) out.push([[...run].sort((a, b) => a.box[0] - b.box[0]), over]);
  }
  return out;
}

/** an arrow's head with the extenders set end to end with it on its baseline (within 0.3 em either way) */
export function growRun(h: MG, glyphs: readonly MG[]): MG[] {
  const run = [h];
  for (let grown = true; grown;) {
    grown = false;
    for (const e of glyphs) {
      if ((e.c !== EXTENDER && e.c !== WORD_EXTENDER) || Math.abs(e.y - h.y) >= 0.5 || run.includes(e)) continue;
      // a shaft runs behind its head: the next arrow's starts past it, 2.6 pt on in old Higher 2008 scheme Q2's PQ→ ·
      // PA→
      if (("→⟶⇒".includes(h.c) && e.box[0] >= h.box[2]) || ("←⟵⇐".includes(h.c) && e.box[2] <= h.box[0])) continue;
      if (run.some((r) => e.box[0] <= r.box[2] + 0.3 * h.size && r.box[0] <= e.box[2] + 0.3 * h.size)) { run.push(e); grown = true; }
    }
  }
  return run;
}

/** MathType's accents, each folded into the glyph it is set over (centred over its width, raised less than an em over
 *  its baseline: N5 2023's Ḣ, a recurring decimal's dot) -> the glyphs without them, each base a copy holding `acc` */
export function accents(glyphs: readonly MG[]): MG[] {
  const acc = new Map<MG, MG>(), gone = new Set<MG>(), long = new Set(overArrows(glyphs).flatMap(([run]) => run));
  const near = (a: MG, e: MG) => Math.abs(e.y - a.y) < BASELINE && e.box[0] <= a.box[2] + 0.3 * a.size && a.box[0] <= e.box[2] + 0.3 * a.size;
  for (const a of glyphs) {
    if (a.c === STRUCK) {
      const base = glyphs.find((g) => g !== a && isAlnum(g.c) && g.box[0] - 0.5 <= a.box[0] && a.box[2] <= g.box[2] + 0.5 && Math.abs(g.y - a.y) < 0.3 * g.size);
      if (base) acc.set(base, a);
      continue;
    }
    if (a.c in ACCENTS && COMBINING.test(a.c)) {      // (a combining mark: over the glyph its ink stands over, on its baseline)
      if (long.has(a)) continue;
      const cx = (a.ink[0] + a.ink[2]) / 2;
      // Word's stands a little off it: AH Engineering 2018 scheme Q7's 0·3̇
      const base = glyphs.find((g) => !(g.c in ACCENTS) && !isSpace(g.c) && g.box[0] <= cx && cx <= g.box[2] && Math.abs(g.y - a.y) < COMBINING_OFF * g.size);
      if (base) acc.set(base, a);
      continue;
    }
    const bar = a.c === EXTENDER;                     // (an extender in any face, no arrow's: touching no head nor extender)
    if (!(a.c in ACCENTS) || (!bar && !mathtypeFace(a) && !SPACING.includes(a.c)) || long.has(a)) continue;
    if (bar && glyphs.some((e) => e !== a && (e.c === EXTENDER || ARROWS.includes(e.c)) && near(a, e))) continue;
    const cx = a.ink[2] > a.ink[0] ? (a.ink[0] + a.ink[2]) / 2 : (a.box[0] + a.box[2]) / 2;
    // a spacing hat in another face stands a little off its letter's middle: AH Statistics 2021 Q10's p̂ q̂
    const over = SPACING.includes(a.c) ? 0.15 * a.size : 0;
    const under = glyphs.filter((g) => !(g.c in ACCENTS) && !isSpace(g.c) && g.box[0] - over <= cx && cx <= g.box[2] + over
      // its baseline a little under the letter's, its ink over it (Symbol's 0xF8E5 radicalex sets its baseline 0.33 em low: old AH Statistics 2012 A7's x̄ ȳ)
      && (0 < g.y - a.y ? g.y - a.y < g.size : over > 0 && g.y - a.y > -0.4 * g.size && a.ink[3] <= g.ink[1] + 1));
    if (!under.length) continue;
    let best = under[0]!;
    for (const g of under) if (g.y - a.y < best.y - a.y) best = g;
    if (bar && (Math.abs(a.box[0] - best.box[0]) > 0.3 * best.size || Math.abs(a.box[2] - best.box[2]) > 0.3 * best.size)) continue;
    const first = acc.get(best);
    if (a.c === "˙" && first?.c === "˙") {            // (two dots over one letter: MathType prints an acceleration's ẍ as two glyphs)
      gone.add(first).add(a);
      acc.set(best, { ...a, c: "¨", also: first, box: union(first.box, a.box), ink: union(first.ink, a.ink) });
    } else acc.set(best, a);
  }
  // two small Symbol middle dots set directly over one letter: Word's Equation Editor prints ẍ so (old AH Mechanics 2015 MS A10)
  const dots = new Map<MG, MG[]>();
  for (const a of glyphs) {
    if (a.c !== "⋅" || gone.has(a)) continue;
    const cx = (a.ink[0] + a.ink[2]) / 2;
    const base = glyphs.find((g) => isAlpha(g.c) && !acc.has(g) && a.size < 0.8 * g.size && g.box[0] <= cx && cx <= g.box[2] && 0 < g.y - a.y && g.y - a.y < g.size && a.ink[3] <= g.ink[1]);
    if (base) (dots.get(base) ?? dots.set(base, []).get(base)!).push(a);
  }
  for (const [base, pair] of dots) if (pair.length === 2 && Math.abs(pair[0]!.y - pair[1]!.y) < BASELINE) {
    const [first, second] = pair as [MG, MG];
    gone.add(first).add(second);
    acc.set(base, { ...second, c: "¨", also: first, box: union(first.box, second.box), ink: union(first.ink, second.ink) });
  }
  if (!acc.size) return [...glyphs];
  for (const a of acc.values()) gone.add(a);
  return glyphs.filter((g) => !gone.has(g)).map((g) => (acc.has(g) ? { ...g, acc: acc.get(g)! } : g));
}

// ── Radical signs drawn as line art (Word's, MathType's) ──

export interface Radical { drawings: number[]; bar: [number, number, number]; sign: Box; bars: Box[] }   // bar: x0, y, x1

/** a drawing holds a level line at height y ending at x1: a vinculum there */
function flatAt(sh: Shapes, e: number, y: number, x1: number): boolean {
  return sh.items(e).some(({ kind, p }) => kind === Item.L && Math.abs(p[1]! - p[3]!) < LEVEL && Math.abs((p[1]! + p[3]!) / 2 - y) < 1.0 && Math.abs(Math.max(p[0]!, p[2]!) - x1) < 1.5);
}

/** the strokes a radical sign is drawn in before its up-stroke, each starting where the next ends, from the
 *  up-stroke's foot leftwards (up to four) -> their drawings, points, and the level lines those drawings hold besides */
function signStrokes(sh: Shapes, foot: [number, number], taken: ReadonlySet<number>): { ids: number[]; pts: [number, number][]; bars: Box[] } {
  const ids: number[] = [], pts: [number, number][] = [], bars: Box[] = [];
  let at = foot;
  for (let n = 0; n < 4; n++) {
    let hit: { e: number; p: Float64Array; to: [number, number] } | null = null;
    for (const e of sh.near([at[0] - 1, at[1] - 1, at[0] + 1, at[1] + 1], 0)) {
      if (taken.has(e) || ids.includes(e) || sh.kind(e) !== DrawKind.SHAPE) continue;
      for (const { kind, p } of sh.items(e)) {
        if (kind !== Item.L || Math.abs(p[1]! - p[3]!) < LEVEL) continue;
        const ends: [number, number][] = [[p[0]!, p[1]!], [p[2]!, p[3]!]];
        const k = ends.findIndex(([x, y]) => Math.abs(x - at[0]) < 0.8 && Math.abs(y - at[1]) < 0.8);
        if (k >= 0 && ends[1 - k]![0] < at[0]) { hit = { e, p, to: ends[1 - k]! }; break; }
      }
      if (hit) break;
    }
    if (!hit) break;
    ids.push(hit.e);
    pts.push([hit.p[0]!, hit.p[1]!], [hit.p[2]!, hit.p[3]!]);
    const w = sh.pg.drawings.width[hit.e]! || 0.5;
    for (const { kind, p } of sh.items(hit.e)) {
      if (kind === Item.L && p !== hit.p && Math.abs(p[1]! - p[3]!) < LEVEL && Math.abs(p[2]! - p[0]!) >= BAR_LENGTH[0])
        bars.push([Math.min(p[0]!, p[2]!), (p[1]! + p[3]!) / 2 - w / 2, Math.max(p[0]!, p[2]!), (p[1]! + p[3]!) / 2 + w / 2]);
    }
    at = hit.to;
  }
  return { ids, pts, bars };
}

/** roots drawn as one shape with their vinculum (Word): a shape whose highest stroke is a horizontal one at least 3 pt
 *  long, with slanted strokes left of it ending where it starts; its duplicates (the same box stroked and filled, the
 *  whole sign filled as one outline beside its strokes, its vinculum drawn again as a rule) go with it, and the strokes
 *  chained to its foot (the 2007-2009 AH schemes and 2026's draw the sign in three: a tick, a down-stroke, the up-stroke
 *  with the vinculum) */
export function radicals(sh: Shapes): Radical[] {
  const out: Radical[] = [], used = new Set<number>();
  for (const d of sh.ids) {
    if (used.has(d) || sh.kind(d) !== DrawKind.SHAPE) continue;
    const r = sh.box(d), ls = sh.items(d).filter((it) => it.kind === Item.L).map((it) => it.p);
    const flat = ls.filter((p) => Math.abs(p[1]! - p[3]!) < LEVEL && Math.abs(p[2]! - p[0]!) >= 3.0 && Math.min(p[1]!, p[3]!) <= r[1] + 1.0);
    const slant = ls.filter((p) => Math.abs(p[1]! - p[3]!) >= LEVEL && Math.abs(p[0]! - p[2]!) >= 0.3);
    if (!flat.length || !slant.length) continue;
    let top = flat[0]!;
    for (const p of flat) if (Math.abs(p[2]! - p[0]!) > Math.abs(top[2]! - top[0]!)) top = p;
    const bx0 = Math.min(top[0]!, top[2]!), bx1 = Math.max(top[0]!, top[2]!);
    const right = Math.max(...slant.map((p) => Math.max(p[0]!, p[2]!)));
    if (!(bx0 - 1.0 <= right && right <= bx0 + 1.0)) continue;   // (the slants end where the vinculum starts)
    const y = (top[1]! + top[3]!) / 2;
    const same = sh.near([r[0] - 6, r[1] - 1, r[2] + 1, r[3] + 1], 1).filter((e) => {
      const b = sh.box(e);
      return (sh.kind(e) === DrawKind.SHAPE && b.every((v, i) => Math.abs(v - r[i]!) < 1.0))
        // the vinculum stroked again
        || (sh.kind(e) === DrawKind.H && Math.abs((b[1] + b[3]) / 2 - y) < 1.0 && bx0 - 1.0 <= b[0] && b[2] <= bx1 + 1.0)
        || (sh.kind(e) === DrawKind.SHAPE && !used.has(e) && b[0] >= r[0] - 6.0 && flatAt(sh, e, y, bx1));
    });
    let foot: [number, number] = [slant[0]![0]!, slant[0]![1]!];
    for (const p of slant) for (const k of [0, 2]) if (p[k + 1]! > foot[1]) foot = [p[k]!, p[k + 1]!];
    const chain = signStrokes(sh, foot, new Set([...used, ...same]));
    const signBox: Box = [r[0] - 1.0, y - 1.0, bx0 + 1.0, r[3] + 1.5];
    // strokes inside a sign filled as one outline: the 2025 and 2026 AH schemes draw it both ways
    const inside = sh.near(signBox, 0).filter((e) => {
      const b = sh.box(e);
      return sh.kind(e) === DrawKind.SHAPE && !used.has(e) && !same.includes(e) && !chain.ids.includes(e) && e !== d
        && signBox[0] <= b[0] && signBox[1] <= b[1] && b[2] <= signBox[2] && b[3] <= signBox[3];
    });
    const all = [...new Set([...same, ...chain.ids, ...inside])].sort((a, b) => a - b);
    for (const e of all) used.add(e);
    const xSign = Math.min(r[0], ...chain.pts.map((p) => p[0]));
    out.push({ drawings: all, bar: [bx0, y, bx1], sign: [xSign, y, bx0, r[3]], bars: chain.bars });
  }
  return out;
}

/** a shape whose highest point is at its right end: a root's up-stroke, never the stroke falling to its foot, which a small
 *  fraction's bar can start beside (old Higher 2012 scheme Q6's √(2/3), its bar read a second root's) */
function rises(sh: Shapes, e: number, b: Box): boolean {
  let top = Infinity, x = -Infinity;
  for (const { kind, p } of sh.items(e)) for (let k = 0; k < (kind === Item.C ? 8 : 4); k += 2)
    if (p[k + 1]! < top - 0.01 || (p[k + 1]! <= top + 0.01 && p[k]! > x)) { top = p[k + 1]!; x = p[k]!; }
  return x === -Infinity || x >= b[2] - 1.0;
}

/** the line art forming a √ at a bar's left end (Word and MathType draw some roots): shapes whose right edge meets the
 *  bar's start and that reach down from it, with the strokes and outlines touching them that start left of it */
export function drawnSurd(sh: Shapes, bar: { x0: number; y: number; drawings: readonly number[] }): number[] {
  const { x0, y } = bar;
  const main = sh.near([x0 - 2, y - 2, x0 + 2, y + 2], 0).filter((e) => {
    const b = sh.box(e);
    return !bar.drawings.includes(e) && sh.kind(e) === DrawKind.SHAPE && Math.abs(b[2] - x0) <= 2.0 && b[1] - 2.0 <= y && y <= b[1] + 2.0 && b[3] - y > 3.0 && rises(sh, e, b);
  });
  if (!main.length) return [];
  const got = new Set(main);
  for (let grown = true; grown;) {
    grown = false;
    const bs = [...got].map((e) => sh.box(e)), ub: Box = [Math.min(...bs.map((b) => b[0])) - 1, Math.min(...bs.map((b) => b[1])) - 1, Math.max(...bs.map((b) => b[2])) + 1, Math.max(...bs.map((b) => b[3])) + 1];
    for (const e of sh.near(ub, 0)) {
      const r = sh.box(e);
      if (got.has(e) || bar.drawings.includes(e) || (sh.kind(e) !== DrawKind.SHAPE && sh.kind(e) !== DrawKind.H) || r[0] >= x0 - 0.5) continue;
      if (r[0] <= ub[2] && r[2] >= ub[0] && r[1] <= ub[3] && r[3] >= ub[1] && r[1] >= y - 2.0) { got.add(e); grown = true; }
    }
  }
  return [...got].sort((a, b) => a - b);
}
