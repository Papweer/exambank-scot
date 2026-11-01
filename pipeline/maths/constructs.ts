// Constructs, bottom-up (docs/converter/4_formulas.md, "Constructs (`constructs.ts`)"): a region's
// fractions, overlines and roots on its bars, tall brackets paired round what they enclose (a matrix where that holds
// rows and columns), big operators with their limits, arrows with their labels, vectors. Candidates are taken narrowest
// first, and each finished construct is an atom (a Con) for the ones around it: a root under a bar is the denominator,
// a bracketed group a numerator's, fractions an ∫'s limits.
//   new Builder(ctx): its pool (the region's glyphs, and constructs as they are made); build() -> the constructs left
//   at the top (each formula's 2D pieces); rowOf(items) (rows.ts) reads a part's line
// What a construct takes is decided once, here; latex.ts only prints the tree.

import { isAlnum, isAlpha, isDigit, isSpace } from "../core/chars.ts";
import type { Box } from "../core/geom.ts";
import { median } from "../core/stats.ts";
import { DrawKind } from "../pdf/paths.ts";
import { BRACKET_OF as BRACKET, BRACKET_PIECES, EXTENDERS, FEET, INTEGRAL_PIECES, STEP, TOPS } from "../pdf/symbols.ts";
import { headed, joined, runsOn, type Bar } from "./rules.ts";
import { drawnSurd, growRun, overArrows, type Shapes } from "./drawn.ts";
import { homeOf } from "./axis.ts";
import { caseFractions, caseParts, DISPLAY, rowOf, limitsOf, scaled, scriptShare, SIDE_THIRD, sideLimits, sized, type RowCtx } from "./rows.ts";
import { BASELINE, BIG_OPS, NEAR, SCRIPT_SIZE, SUB, SUP } from "../text/rows.ts";
import { accentOf, boxOfItems, centreX, centreY, glyphsOf, isCon, type Con, type Delim, type Item, type MG, type MathNode, type Row } from "./tree.ts";
import { drawingSubject, trace, TRACING } from "../core/trace.ts";

export const NUM = 1.1;             // em: a numerator's baseline sits within this above its bar
export const DEN = 1.5;             // em: a denominator's within this under it
const BAR_PART = 0.7;               // em: a thing over a bar's span with its nearer edge this near the bar is the bar's, no side limit
const DEN_GAP = 0.5;                // em: or its row's ink starts this close under it (tall brackets push its baseline down:
                                    // 2024 AH paper Q14's "2(R² + x²)^{3/2}")
const EXACT = 0.03;                  // em: an underline spans its text's boxes this exactly
const SHORT = 0.3;                   // em: an underlined line falls this short of the underline above it
const COLUMN = 1.5;                  // em: a gap this wide in a part is a table's columns
export const OVERHANG = 0.25;       // em: a fraction's part may stand this far past either end of its bar
export const SURD_GAP = 0.4;        // em: a √ glyph whose right edge is this close to a bar's start is its sign
export const OVER_SIZE = 0.5;       // of the text's size: an overline's glyphs are no smaller (a dial's 4 pt numbers
                                    // under its ticks are labels: 2020 P1 Q17)
export const SURD_WIDE = 1.0;       // em of its radicand: a radical sign drawn as line art is no wider (a diagram's plate
                                    // meeting a bar over a label is 2.3: revised 2012 P1 Q23)
export const SIDE_BY_SIDE = 0.5;    // em: bars this near in height are fractions side by side on one line
const HUG_BAND = 0.25;              // em: ink this far into the band of a construct against a bar is on its row
export const HUG = 0.5;            // em: a construct this close under a bar (over it) is its denominator (numerator), its baseline
                                    // however far: "1/√(1 − (v/c)²)"
export const LINKED = 0.75;         // em: a part's row this far from the last row joined or less is the part's
export const TALL_GLYPH = 1.3;      // of its size: a bracket glyph whose ink is this tall is a tall bracket
export const TALL_BAR = 2.0;        // of its size: a drawn modulus bar this tall is a delimiter round rows (a determinant's)
export const ARROW_LABEL = 1.5;     // em of its arrow: a label's baseline is no further over or under the arrow's
export const TEXT_APART = 0.8;      // em: a row nearer an arrow than this is no line of text: its label
export const ARROW_HEADS = "→←⟶⟵";

export const MARK_CHARS = "0123456789½¼¾";
export const ENDS = "=<>≤≥≈≠≡∝→←⇒+−-×÷±.·⋅∙";   // signs that end a fraction's part where it runs on past its bar (a
                                    // product's dot too: old AH 2012 scheme Q11's "x . [x over √(1 − x²)]", its dot on the line)

export interface BuildCtx extends RowCtx {
  sh: Shapes;
  bars: Bar[];
  size: number;                     // the text's size
  widest: number;                   // the document's widest word space (em)
  lone: Set<MG>;                    // bars with no partner (drawn.ts): a fence takes those it holds, the rest stay strokes
}
/** what stands about a bar (Builder.barParts) */
interface BarParts {
  above: Item[]; below: Item[];     // over and under it, near enough to be a fraction's parts
  before: MG[];                     // a √ glyph ending at its start
  under: Item[]; overIt: Item[];    // what it overlines; what stands right on it
  own: (t: Item) => boolean;        // no other bar beside it holds the item
}

const C = (t: Item) => (isCon(t) ? "￼" : t.c);
/** an item stands over a span along (a bar's, a vinculum's): its middle within half a point of it */
const overSpan = (t: Item, x0: number, x1: number) => x0 - 0.5 <= centreX(t) && centreX(t) <= x1 + 0.5;
/** g starts where a script of h does: at h's right edge, from 0.2 em back to 0.3 em on (h's em) */
const startsAfter = (g: Item, h: Item) => h.box[2] - 0.2 * h.size <= g.box[0] && g.box[0] <= h.box[2] + 0.3 * h.size;
const alnum = (t: Item): boolean => (isCon(t) ? t.alnum : isAlnum(t.c));
const inkOf = (t: Item): Box => (isCon(t) ? t.ink ?? t.box : t.ink);
export const tallGlyph = (g: MG) => "()[]{}".includes(g.c) && [...g.c].length === 1 && g.box[3] - g.box[1] >= TALL_GLYPH * g.size;   // (its box: the
                                    // reading set it to its ink where that runs a third past it, MathType's tall variants)
export const STRETCHED = 1.05;      // a bracket glyph in a maths face printed stretched upright this much more than what it stands
                                    // among is a tall bracket: MathType's normal glyph stretched round what it holds (a line printed
                                    // scaled as a whole is not: AH Physics 2026 scheme Q15's Trebuchet "(1,1)"; nor the text's
                                    // brackets stretched round a mark or a unit, N5 Physics 2015 scheme Q9's "(1)")
export const stretchedGlyph = (g: MG, sy: number) => "()[]{}".includes(g.c) && [...g.c].length === 1 && g.role !== "text" && (g.sy ?? 1) >= STRETCHED * sy;

/** a construct's atom: its box (its items' and drawings'), its home row's baseline, its size (its glyphs' median) */
export function makeCon(node: MathNode, items: Item[], drawings: number[], axis: number | null, ctx: BuildCtx, pool: readonly Item[], small = false, bars: [number, number][] = []): Con {
  let box = boxOfItems(items);
  for (const d of drawings) { const b = ctx.sh.box(d); box = [Math.min(box[0], b[0]), Math.min(box[1], b[1]), Math.max(box[2], b[2]), Math.max(box[3], b[3])]; }
  const glyphs = items.flatMap((t) => (isCon(t) ? [...conGlyphs(t)] : [t]));
  const body = (node.k === "sqrt" ? [...glyphsOf(node.body)] : node.k === "case" ? [...glyphsOf(node.num), ...glyphsOf(node.den)] : []).filter((g) => !scaled(g));   // (a root's size its radicand's, not its
                                                      //  index and powers': 2026 Higher scheme Q2's ∛x⁵; a case fraction's its digits', not its slash's)
  const size = body.length ? Math.max(...body.map((g) => g.size)) : glyphs.length ? median(glyphs.map((g) => g.size)) : ctx.size;
  const ax = axis ?? (box[1] + box[3]) / 2;
  let ink: Box = [Infinity, Infinity, -Infinity, -Infinity];   // (a fraction in a numerator: its denominator's box reaches
  for (const b of [...items.map(inkOf), ...drawings.map((d) => ctx.sh.box(d))])   //  past the bar under it, its ink does not)
    ink = [Math.min(ink[0], b[0]), Math.min(ink[1], b[1]), Math.max(ink[2], b[2]), Math.max(ink[3], b[3])];
  const con: Con = { kind: "c", node, items, drawings, box, ink, y: 0, axis: ax, size, small, alnum: glyphs.some((g) => isAlnum(g.c)), line: -1, bars };
  [con.y, con.line] = homeOf(con, glyphs, pool, ctx, axis !== null);
  return con;
}

export function* conGlyphs(c: Con): Generator<MG> {
  for (const t of c.items) if (isCon(t)) yield* conGlyphs(t); else { yield t; yield* accentOf(t); }
}
/** a construct's drawings and those of the constructs in it */
export function* conDrawings(c: Con): Generator<number> {
  yield* c.drawings;
  for (const t of c.items) if (isCon(t)) yield* conDrawings(t); else if (t.drawn) yield* t.drawn;
}

/** bracket pieces stacked into tall brackets, top down: a piece continues the stack whose first piece stands at its x
 *  (1.5 pt) and whose foot it starts at (from 1.5 em above it to 0.5 em below), unless that stack is ended and the
 *  piece starts another (two brackets one under the other: N5 2022's four) */
export function stacks(pieces: readonly MG[]): MG[][] {
  const out: MG[][] = [];
  for (const g of [...pieces].sort((a, b) => a.box[1] - b.box[1] || a.box[0] - b.box[0])) {
    const st = out.find((s) => Math.abs(s[0]!.box[0] - g.box[0]) < 1.5 && -1.5 * g.size < g.box[1] - Math.max(...s.map((h) => h.box[3])) && g.box[1] - Math.max(...s.map((h) => h.box[3])) < 0.5 * g.size
      && !((TOPS + "⌠").includes(g.c) && s.some((h) => (FEET + "⌡").includes(h.c))));   // (a new one under a finished one: 2017 AH scheme Q16's two ∫ in a column)
    if (st) st.push(g); else out.push([g]);
  }
  return out;
}
const bracketOf = (st: readonly MG[]) => { for (const g of st) { const b = g.c in BRACKET ? BRACKET[g.c] : g.c; if (b) return b; } return null; };
const opens = (st: readonly MG[]) => ["(", "[", "{", null].includes(bracketOf(st));   // (extenders alone: as the left ones were taken)

const WORD_GAP: [number, number] = [0.15, 2.0];   // em: a gap along a line between these is a word space

export class Builder {
  readonly ctx: BuildCtx;
  pool: Item[];                     // what is not yet in a construct, in the region's order (constructs at the end)
  private live: Set<Item>;          // (the pool's members, to test)
  private marks: Set<MG>;
  private big: number;              // the region's largest glyph size
  private signs: Set<number>;       // the drawings of its roots drawn as line art (Word's): never a bar's joint (old AH Physics
                                    // 2008 scheme Q2's sign in three strokes, one holding the fraction's bar under its vinculum)
  private stacked = new Map<Item, Delim>();   // a tall bracket's pieces: a bar narrower than the bracket takes it whole or not at all

  constructor(glyphs: readonly MG[], ctx: BuildCtx) {
    this.ctx = ctx;
    this.pool = glyphs.filter((g) => g.dir === 0 && !isSpace(g.c));
    this.live = new Set(this.pool);
    this.marks = marks(this.pool as MG[], ctx.ss, ctx.size);
    this.big = Math.max(0, ...this.pool.map((t) => t.size));
    this.signs = new Set(ctx.bars.flatMap((b) => b.sign?.drawings ?? []));
  }

  private alive(t: Item) { return this.live.has(t); }
  private take(items: readonly Item[], con: Con) {
    for (const t of items) this.live.delete(t);
    this.pool = this.pool.filter((t) => this.live.has(t));
    this.pool.push(con);
    this.live.add(con);
  }

  build(): Con[] {
    const ctx = this.ctx;
    type Cand = { key: number; run: () => Con | null };
    const cands: Cand[] = [];
    for (const [run, under] of overArrows(this.pool.filter((t): t is MG => !isCon(t)))) cands.push({ key: Math.max(...run.map((g) => g.box[2])) - Math.min(...run.map((g) => g.box[0])), run: () => this.vector(run, under) });   // (before a bar
                                                      //  as long: a drawn arrow's shaft is one too, N5 2018 P2 Q10's DC→ read as a fraction's)
    for (const bar of ctx.bars) cands.push({ key: bar.x1 - bar.x0, run: () => this.onBar(bar) });
    const delims = this.delims();
    this.stacked = new Map(delims.flatMap((d) => d.glyphs.map((g): [Item, Delim] => [g, d])));
    for (const [left, right] of pairs(delims)) cands.push({ key: (right?.box[2] ?? left.box[2]) - left.box[0], run: () => this.fence(left, right) });
    for (const sl of this.pool.filter((t): t is MG => !isCon(t) && t.c === "/" && !!t.drawn)) cands.push({ key: this.slashWidth(sl), run: () => this.slashed(sl) });
    for (const op of this.pool.filter((t): t is MG => !isCon(t) && BIG_OPS.includes(t.c))) cands.push({ key: op.box[2] - op.box[0] + 1.5 * op.size, run: () => this.limited(op) });
    for (const st of stacks(this.pool.filter((t): t is MG => !isCon(t) && INTEGRAL_PIECES.includes(t.c))).filter((s) => s[0]!.c === "⌠")) cands.push({ key: 3 * st[0]!.size, run: () => this.tallIntegral(st) });
    for (const h of this.pool.filter((t): t is MG => !isCon(t) && ARROW_HEADS.includes(t.c))) cands.push({ key: 3 * h.size, run: () => this.labelled(h) });
    cands.sort((a, b) => a.key - b.key);              // (a stable sort: ties in the order found)
    for (const c of cands) c.run();
    return this.pool.filter(isCon);
  }

  // ── bars: a root drawn as line art, an overline, a fraction, or a √ glyph with its vinculum ──

  /** a rule in a colour the glyphs over and under it mostly are not: an examiner's, on the working, no part of it (old Higher
   *  Mathematics 2011 MS's red underline, read as an overline of the line under it, thin and black; a red ✗ beside it) */
  private examiner(bar: Bar): boolean {
    const ds = this.ctx.sh.pg.drawings, d = bar.drawings[0];
    if (d === undefined) return false;
    const c = ds.stroke[d]! >= 0 ? ds.stroke[d]! : ds.fill[d]!, r = (c >> 16) & 255, g = (c >> 8) & 255, b = c & 255;
    if (Math.max(r, g, b) - Math.min(r, g, b) < COLOURED) return false;
    const around = this.pool.filter((t) => !isCon(t) && t.box[0] < bar.x1 && t.box[2] > bar.x0 && Math.abs(t.y - bar.y) <= 2 * t.size);
    return 2 * around.filter((t) => !isCon(t) && t.color === c).length < around.length;
  }

  private onBar(bar: Bar): Con | null {
    if (this.examiner(bar)) return null;
    if (bar.sign) return this.drawnRoot(bar);
    const surd = this.drawnSurdRoot(bar);
    if (surd) return surd;
    const parts = this.barParts(bar);
    if (!parts) return null;
    const { below, before, under, overIt } = parts, sh = this.ctx.sh;
    if (under.length && !overIt.length && !before.length && !runsOn(bar, sh) && !headed(bar, sh))   // (an arrow over a label is
      return this.onBody(this.finish({ k: "over", bar: [...bar.drawings], body: this.row(under) }, under, [...bar.drawings], null), under);   //  no overline:
                                                      //  Higher Chemistry 2015 Q3's "steam out")
    const frac = this.fraction(bar, parts);
    if (frac) return frac;
    if (below.length && before.length) {              // a radical: √ glyph and vinculum, what lies under it down to the
      const index = this.indexOf(before[0]!);         // sign's foot its radicand
      const body = this.radicand(this.toFoot(bar, Math.max(...before.map((g) => g.box[3]))).filter((t) => !before.includes(t as MG) && !index.includes(t as MG)));
      return this.finish({ k: "sqrt", sign: before[0]!, bar: [...bar.drawings], body: this.row(body), ...(index.length ? { index: this.row(index) } : {}) }, [...before, ...index, ...body], [...bar.drawings], null);
    }
    return null;
  }

  /** a root's radicand: as it stands, or lines of one size a line apart, a pile of their own (a script is smaller or nearer: AH
   *  Engineering Science 2016 Q5's I_B I_A, revised AH Physics 2013 Q15's full-size 10⁻⁶; AH Statistics 2023 Q2's table
   *  heading "crop / yield" is two) */
  private radicand(items: Item[]): Item[] {
    const lines = byRows(items), size = items[0]?.size ?? 0;
    if (lines.length < 2 || items.some((t) => isCon(t) || Math.abs(t.size - size) > 0.05 * size) || lines.some((l, i) => i && l[0]!.y - lines[i - 1]![0]!.y < LINE_APART * size)) return items;
    return [this.finish({ k: "fence", open: null, close: null, body: this.row(lines[0]!), rows: lines.slice(1).map((r) => this.row(r)) }, items, [], null)];
  }

  /** a fraction set on a drawn slash, a construct's part too (a root: a slash's parts in rows.ts can read no root), so what
   *  holds it takes it whole */
  private slashed(sl: MG): Con | null {
    if (!this.alive(sl)) return null;
    const parts = caseParts(sl, this.pool, this.ctx.size, this.ctx.ss);
    if (!parts || parts.small) return null;
    const { up, down } = parts;
    const inline = [...up, ...down].some((t) => isCon(t) || t.size < this.share() * sl.size);   // (plain digits stay raised and lowered: 41⅔ set in line reads 412/3)
    return this.finish({ k: "case", num: this.row(up), den: this.row(down), slash: sl, ...(inline ? { inline } : {}) }, [sl, ...up, ...down], [...(sl.drawn ?? [])], (sl.box[1] + sl.box[3]) / 2);
  }

  /** a slash's candidate key: its parts' width, roots to come included; narrower than a bar over the whole */
  private slashWidth(sl: MG): number {
    const parts = caseParts(sl, this.pool, this.ctx.size, this.ctx.ss);
    if (!parts) return sl.box[2] - sl.box[0];
    const roots = this.ctx.bars.filter((b) => b.x0 >= sl.box[0] && sl.box[1] <= b.y && b.y <= sl.box[3]).map((b) => b.x1);
    return Math.max(...parts.down.map((t) => t.box[2]), ...roots) - Math.min(...parts.up.map((t) => t.box[0])) - 0.5;
  }

  /** what lies under a bar down to a sign's foot (a root's radicand), its ink under the bar too: a structural formula's
   *  bond through its "C" holds nothing (AH Chemistry 2017 Q8) */
  private toFoot(bar: Bar, foot: number): Item[] {
    return this.pool.filter((t) => overSpan(t, bar.x0, bar.x1) && bar.y < centreY(t) && centreY(t) <= foot + 1 && inkOf(t)[1] >= bar.y - THROUGH * t.size);
  }

  /** a radical sign drawn as line art at the bar's start: what lies under its vinculum down to the sign's foot (a tall
   *  one's radicand 1.5 em down: revised Higher 2013 Q24) */
  private drawnSurdRoot(bar: Bar): Con | null {
    const sh = this.ctx.sh, drawn = drawnSurd(sh, { x0: bar.x0, y: bar.y, drawings: bar.drawings });
    if (!drawn.length) return null;
    const under = this.toFoot(bar, Math.max(...drawn.map((d) => sh.box(d)[3])));
    if (!under.some(alnum) || bar.x0 - Math.min(...drawn.map((d) => sh.box(d)[0])) > SURD_WIDE * Math.max(...under.map((t) => t.size))) return null;
    const sign = this.signGlyph(drawn, bar.y), index = this.indexOf(sign), body = this.radicand(under);
    return this.finish({ k: "sqrt", sign, bar: [...bar.drawings], body: this.row(body), ...(index.length ? { index: this.row(index) } : {}) }, [...index, ...body], [...bar.drawings, ...drawn], null);
  }

  /** what stands about a bar: over it and under it (a fraction's parts to be), a √ glyph before it, what it overlines,
   *  what stands right on it; own: an item no other bar beside it holds */
  private barParts(bar: Bar): BarParts | null {
    const ctx = this.ctx, size = ctx.size, { x0, x1, y } = bar, reach = Math.max(this.big, size);
    const hugs = (t: Item, side: number) => isCon(t) && (side > 0 ? t.box[1] - bar.bottom : bar.top - t.box[3]) >= -0.25   // (a construct
      && (side > 0 ? t.box[1] - bar.bottom : bar.top - t.box[3]) <= HUG * size;                                              //  set right
    const over = this.pool.filter((t) => overSpan(t, x0, x1)), hugUnder = over.filter((t) => hugs(t, 1)).map((t) => t.box);   //  against
    const inBand = (t: Item) => hugUnder.some((b) => inkOf(t)[1] < b[3] - HUG_BAND * t.size && inkOf(t)[3] > b[1]);          //  the bar, its baseline far: a root under it, brings its
    const hugRows = over.filter((t) => hugs(t, 1) || hugs(t, -1) || inBand(t)).map((t) => t.y);   // (and the row in its band: an exponent's fraction on its
    const onHugRow = (t: Item) => hugRows.some((r) => Math.abs(t.y - r) < 0.5);       //  bracket, the bracket's baseline far under its own: 2026 Mechanics scheme Q12's (2x − 1)^½)
    const baseLines = new Set(over.filter((t) => !isCon(t) && t.lv === 0 && 0 < y - t.y && y - t.y <= NUM * Math.max(t.size, size)).map((t) => t.line));   // (a script is its base's line's, however high:
    const onBaseLine = (t: Item) => (isCon(t) ? t.small : t.lv !== 0) && t.line >= 0 && t.y < y && baseLines.has(t.line);                                  //  2026 Mechanics scheme Q6's e^{3x}, its x past the reach; 2024 AH scheme Q15's e^{−t/120}, its fraction)
    const inside = this.pool.filter((t) => ((t.y >= y - 1.25 * reach && (t.y <= y + DEN * reach + 0.1 || inkOf(t)[1] - bar.bottom <= DEN_GAP * size)) || hugs(t, 1) || hugs(t, -1) || onHugRow(t) || onBaseLine(t))
      && overSpan(t, x0, x1) && !(t.kind === "g" && this.marks.has(t)));             //  row: the exponent over a denominator's tall brackets)
    if (!inside.length) return null;
    const em = Math.max(size, ...inside.filter((t) => alnum(t) && Math.abs(t.y - y) <= NUM * reach).map((t) => t.size));
    const held = new Set(this.pool.filter(isCon).flatMap((c) => [...conDrawings(c)]));   // (a construct's own bars: its root's, its overline's)
    const crossed = (t: Item, b: Bar) => b !== bar && !b.drawings.some((d) => held.has(d)) && overSpan(t, b.x0, b.x1)
      && (t.y < y ? inkOf(t)[3] <= b.top + 0.25 && b.bottom <= bar.top : inkOf(t)[1] >= b.bottom - 0.25 && b.top >= bar.bottom);
    const open = ctx.bars.length > 1 ? inside.filter((t) => !ctx.bars.some((b) => crossed(t, b))) : inside;   // (a part never reaches over another bar: old
                                                      //  Higher 2011 scheme Q7's y over its own bar, over the ½ in the exponent under it)
    const whole = (part: Item[]) => part.filter((t) => !this.stacked.get(t)?.glyphs.some((g) => !part.includes(g)));   // (a piece of a tall bracket no part's: the foot of
                                                      //  old Higher 2008 scheme Q7's "[…]" over the ⅓ of the next line, its numerator)
    const above = whole(open.filter((t) => (0 < y - t.y && (y - t.y <= NUM * Math.max(t.size, em) || onHugRow(t) || onBaseLine(t)) || hugs(t, -1))   // (a row beside a tall numerator: 2019 AH scheme Q17's 63(1 − …))
      && inkOf(t)[3] <= bar.bottom + (t.y < bar.top ? DESCENDER * t.size : 0.25)));   // (a script's descender may cross: old AH Chemistry 2008 scheme Q8's "[I₂]_cyclohexane", its y)
    const rowTop = (t: Item) => Math.min(...inside.filter((h) => Math.abs(h.y - t.y) < BASELINE || (t.line >= 0 && h.line === t.line)).map((h) => inkOf(h)[1]));   // (a row with its scripts (R₁'s 1 past the reach of its size, N5 Physics 2020 Q7; 11 × 10³ pushed down by its power, AH Engineering 2021 Q5) or of tall
    const below = firstLine(this.share(), whole(open.filter((t) => (0 < t.y - y && (t.y - y <= DEN * Math.max(t.size, size) || rowTop(t) - bar.bottom <= DEN_GAP * size || onHugRow(t)) || hugs(t, 1))   //  brackets
      && inkOf(t)[1] >= bar.top - 0.25)), bar.bottom);                                                                                          //  stands lower)
    const before = this.pool.filter((t): t is MG => !isCon(t) && t.c === "√" && Math.abs(t.box[2] - x0) <= SURD_GAP * t.size && t.box[1] - 2 <= y && y <= t.box[3]);
    const under = overlined(inside, x0, x1, y, size);
    const others = ctx.bars.filter((e) => e !== bar && Math.abs(e.y - bar.y) <= SIDE_BY_SIDE * size);   // (another bar's parts beside
                                                      //  it: never this one's run-on, "1/y · dy/dx"; a lower one's, the next
                                                      //  line's underline, are its line: old Higher Physics 2013 scheme Q31)
    const own = (t: Item) => !others.some((e) => overSpan(t, e.x0, e.x1) && Math.abs(centreY(t) - e.y) <= 1.2 * Math.max(t.size, size));
    let overIt = inside.filter((t) => 0 < y - t.y && y - t.y <= 1.2 * Math.max(t.size, size));
    if (under.length && overIt.length) {              // (an overline has nothing on it; a line above running on past it
      const pad = Math.max(1.0, OVERHANG * size);       //  stands on nothing of its: N5 2018 scheme Q2's "s = v̄t")
      overIt = byRows(overIt).flatMap((row) => row.filter((t) => y - t.y <= 0.35 * t.size
        || (y - t.box[3] <= 0.5 * t.size && ((e) => x0 - pad <= e[0] && e[1] <= x1 + pad)(this.extent(row, own)))));
    }
    return { above, below, before, under, overIt, own };
  }

  /** the bar is a fraction's, its parts over and under it: worded, each within the bar (but OVERHANG), the bar no
   *  arrow's, underline's or table's rule, and no longer than its widest part by much */
  private fraction(bar: Bar, parts: BarParts): Con | null {
    const ctx = this.ctx, size = ctx.size, { x0, x1, y } = bar, { below, own } = parts;
    let above = parts.above;
    const over = Math.max(1.0, OVERHANG * size);       // (a part typed with spaces may stand a little past its bar)
    if (above.length) {                               // a line of text over the numerator, running on past the bar, is
      const rows = byRows(above);                     // no numerator; its own line, nearest the bar, is kept
      const scripts = (row: readonly Item[]) => row.every((g) => above.some((h) => g.size < this.share() * h.size && startsAfter(g, h) && g.y <= h.y + SCRIPT_DROP * h.size));   // (never a line's end over it: old Higher 2013 scheme Q23's 1/√3, its 1 0.82 em under "or −2"; Word's m₁ in a numerator drops 0.56, old AH Physics 2013 scheme Q5's)
      const plain = rows.filter((r) => !scripts(r)), line = plain.length ? Math.max(...plain.map(rowY)) : Math.max(...rows.map(rowY));
      if (rows.length > 1) {
        const within = (row: readonly Item[]) => { const e = this.extent(row); return x0 - over <= e[0] && e[1] <= x1 + over; };
        const keep = joinedRows(rows, line, (lo, hi) => ctx.bars.some((e) => e !== bar && e.x0 < x1 && e.x1 > x0 && lo < e.y && e.y < hi), within);
        above = rows.filter((r) => keep.has(rowY(r)) || (rowY(r) > line && within(r))).flat();
      }
    }
    above = this.raised(above, bar);
    const full = (part: readonly Item[]) => { const top = Math.max(...part.map((t) => t.size)); return part.filter((t) => isCon(t) || t.size >= this.share() * top); };   // (a
    const ea = above.length ? this.extent(full(above), (t) => own(t) && inkOf(t)[3] <= bar.bottom + 0.25) : null;   //  part's scripts may run past its bar: 2026
    const eb = below.length ? this.extent(full(below), (t) => own(t) && inkOf(t)[1] >= bar.top - 0.25) : null;      //  AH scheme Q6's "3ⁿ over 2", its n past)
    const worded = (part: readonly Item[]) => part.some((t) => alnum(t) || C(t) === "?"), taken = new Set(this.pool.filter(isCon).flatMap((c) => [...conDrawings(c)]));
    if (TRACING) trace("constructs.bar", bar.drawings.map((d) => drawingSubject(ctx.sh.pg, d)), { x0, x1, above: above.length, below: below.length,
      ...(ea ? { ea0: ea[0], ea1: ea[1] } : {}), ...(eb ? { eb0: eb[0], eb1: eb[1] } : {}), over, headed: +headed(bar, ctx.sh, taken), runsOn: +runsOn(bar, ctx.sh),
      pieced: +this.pieced(bar, above), ruled: +(ea !== null && eb !== null && this.ruled(bar, above, below)), joined: +joined(bar, ctx.sh, new Set([...taken, ...this.signs])) });
    if (!ea || !eb || this.crossed(bar, x0, x1, [...above, ...below]) || headed(bar, ctx.sh, taken) || runsOn(bar, ctx.sh) || joined(bar, ctx.sh, new Set([...taken, ...this.signs])) || this.pieced(bar, above) || !worded(above) || !worded(below) || this.ruled(bar, above, below) || this.runsPast(bar, below, own)
        || x0 - over > Math.min(ea[0], eb[0]) || Math.max(ea[1], eb[1]) > x1 + over) return null;
    const wa = this.extent(above, (t) => own(t) && inkOf(t)[3] <= bar.bottom + 0.25), wb = this.extent(below, (t) => own(t) && inkOf(t)[1] >= bar.top - 0.25);
    const wide = Math.max(wa[1] - wa[0], wb[1] - wb[0]);   // (its widest part with its scripts: old 2014 AH scheme Q2's "2¹⁰⁻³ʳ over x¹⁰⁺ʳ")
    const slack = [...above, ...below].every((t) => t.size <= this.scriptCut()) ? Math.min(1.5 * size, Math.max(0.6 * size, 1.5 * wide)) : 1.5 * size;
    if (TRACING) trace("constructs.fraction", bar.drawings.map((d) => drawingSubject(ctx.sh.pg, d)), { length: x1 - x0, wide, slack }, x1 - x0 - wide <= slack);
    if (x1 - x0 - wide > slack) return null;          // (a fraction of small type no wider than its widest part by much: two
    const num = this.withScripts(above, y, -1), den = this.withScripts(below, y, 1);   //  small labels over and under a long
    const all = [...num, ...den];                     //  line are a structural formula's carbon numbers, Higher Chemistry
    const top = Math.max(...all.map((t) => t.size));  //  2015 Q13's "HO²₃C")
    const small = top < this.scriptCut();
    return this.finish({ k: "frac", bar: [...bar.drawings], num: this.row(num), den: this.row(den), small }, all, [...bar.drawings], y, small, [], [[x0, x1]]);
  }

  /** what no bar no construct has taken stands over or under (within 1.2 em): a fraction's part, though its bar is to
   *  be read yet (a side limit never is one: 2016 AH scheme Q16's "(T − T_F)" under its bar, at its ∫'s foot) */
  private unbarred(): (t: Item) => boolean {
    const taken = new Set(this.pool.filter(isCon).flatMap((c) => [...conDrawings(c)]));
    const open = this.ctx.bars.filter((b) => !b.drawings.some((d) => taken.has(d)));
    const off = (t: Item, y: number) => Math.max(0, t.box[1] - y, y - t.box[3]);   // (from its nearer edge: a tall numerator stands on its bar,
    return (t) => !open.some((b) => overSpan(t, b.x0, b.x1) && off(t, b.y) <= BAR_PART * Math.max(t.size, this.ctx.size));   //  its middle far off: 2026 Mechanics scheme Q12's "x²/2 − 3x")
  }

  /** a root drawn as one shape with its vinculum (Word), hugging what it holds: the radicand right under the bar, the
   *  sign about a character wide and reaching the radicand's foot (a diagram's lines over a label make no root) */
  private drawnRoot(bar: Bar): Con | null {
    const sign = bar.sign!, body = this.pool.filter((t) => overSpan(t, bar.x0, bar.x1) && bar.y < centreY(t) && centreY(t) <= sign.sign[3] + 1);
    const glyphs = body.flatMap((t) => (isCon(t) ? [...conGlyphs(t)] : [t])), em = Math.max(0, ...glyphs.map((t) => t.size));   // (a fraction's by
    const snug = body.length > 0 && Math.min(...glyphs.map((t) => t.y - bar.y)) <= 1.6 * em && sign.sign[2] - sign.sign[0] <= 1.5 * em   //  its parts'
      && sign.sign[3] >= Math.max(...glyphs.map((t) => t.y)) - 0.2 * em;                                                                //  lines)
    if (!snug || !body.some(alnum)) return null;
    const glyph = this.signGlyph(sign.drawings, bar.y, sign.sign), index = this.indexOf(glyph), pile = this.radicand(body);
    return this.finish({ k: "sqrt", sign: glyph, bar: [], body: this.row(pile), ...(index.length ? { index: this.row(index) } : {}) }, [...index, ...pile], [...sign.drawings], null);
  }

  /** a √ drawn as line art, as a glyph for the tree (its drawings with it) */
  private signGlyph(drawings: readonly number[], y: number, box?: Box): MG {
    const bs = drawings.map((d) => this.ctx.sh.box(d)), b: Box = box ?? [Math.min(...bs.map((r) => r[0])), y, Math.max(...bs.map((r) => r[2])), Math.max(...bs.map((r) => r[3]))];
    return { kind: "g", k: -1, c: "√", size: this.ctx.size, x: b[0], y: b[3], a0: b[0], a1: b[2], box: b, ink: b, b: false, it: false, family: "other", role: "text", font: -1, dir: 0, lv: 0, line: -1, drawn: [...drawings] };
  }

  /** a root's index: script-size glyphs at its sign's upper left, a letter or digit among them (a small bracket or ∫ set
   *  before a root is none: old AH 2012 scheme Q11), never a step's number ("•² √27", 2017 Higher scheme Q5) nor the limit
   *  of the ∫ before it (old AH 2012 Q8's ∫₀² √(16 − x²)) */
  private indexOf(sign: MG): MG[] {
    const index = this.pool.filter((t): t is MG => !isCon(t) && t !== sign && !BIG_OPS.includes(t.c) && t.size < this.share() * sign.size && centreX(t) <= sign.box[0] + 0.5 * (sign.box[2] - sign.box[0])
      && t.box[0] >= sign.box[0] - 0.6 * sign.size && t.y <= Math.max((sign.box[1] + sign.box[3]) / 2 + 0.1 * sign.size, sign.box[1] + HOOK * (sign.box[3] - sign.box[1])) && t.y >= sign.box[1] - 0.2 * sign.size);
    return !index.some(alnum) || index.some((t) => this.stepNumber(t) || this.pool.some((b) => !isCon(b) && BIG_OPS.includes(b.c) && Math.abs(t.box[0] - b.box[2]) <= 0.5 * b.size && Math.abs(t.y - b.y) <= b.size)) ? [] : index;
  }

  /** the scripts set on a part's glyphs, and theirs: smaller, raised under an em, starting at a glyph's right edge
   *  (2017 AH scheme Q3's e^{x²−1}, its ² raised past its numerator's reach); never a glyph hanging from another bar
   *  (old AH Mathematics 2011 scheme Q3's small "dy/dx" over the next line's "2x") */
  private raised(part: Item[], bar: Bar): Item[] {
    const others = this.ctx.bars.filter((e) => e !== bar);
    const hangs = (g: Item) => others.some((e) => overSpan(g, e.x0, e.x1) && Math.abs(g.box[1] - e.y) <= 0.3 * g.size);
    const out = [...part], has = new Set(out);
    for (let grown = true; grown;) {
      grown = false;
      for (const g of this.pool) {
        if (has.has(g) || hangs(g)) continue;
        const full = (h: Item) => !isCon(g) && isDigit(g.c) && g.y < h.y - FULL_POWER * h.size && g.box[2] <= bar.x1;   // (a power as large as its letter, raised as high, over the bar: 2017 Higher scheme Q10's x²/2)
        if (out.some((h) => (g.size < this.share() * h.size || full(h)) && h.y - 0.9 * h.size <= g.y && g.y < h.y - 0.2 * h.size && startsAfter(g, h))) { out.push(g); has.add(g); grown = true; }
      }
    }
    return out;
  }

  /** a fraction's part with the scripts of its last glyphs, though they run past the bar ("× 10³" ending a numerator):
   *  small glyphs just after the part, on its side of the bar, not set against a glyph of their own (N5 2022 scheme Q6's
   *  "1/R_T" over "1/R_T") */
  private withScripts(part: Item[], bar: number, side: number): Item[] {
    const out = [...part], has = new Set(out);
    for (let grown = true; grown;) {
      grown = false;
      const hi = Math.max(...out.map((g) => g.box[2])), big = Math.max(...out.map((g) => g.size));
      const top = Math.min(...out.map((g) => g.box[1])), bottom = Math.max(...out.map((g) => g.box[3]));
      for (const g of this.pool) {
        if (has.has(g) || g.size >= this.share() * big || !(hi - 0.2 * big <= g.box[0] && g.box[0] <= hi + 0.3 * big) || (!isCon(g) && (".,;:".includes(g.c) || (!!g.drawn && g.c === "|")))) continue;   // (N5 Applications 2025 scheme Q5's "4/3, this should be")
        if (this.pool.some((h) => h !== g && !has.has(h) && !isCon(h) && Math.abs(h.y - g.y) < BASELINE && Math.abs(g.box[0] - h.box[2]) <= 0.15 * g.size)) continue;   // (the middle of another's run: old AH 2011 scheme Q7's e^{sin x} under dy/dx)
        const cy = centreY(g);
        if (top - 0.5 * big <= cy && cy <= bottom + 0.3 * big && (side < 0 ? cy < bar : cy > bar)
            && !this.pool.some((h) => g.size < this.share() * h.size && h.box[1] <= cy && cy <= h.box[3] && startsAfter(g, h) && !has.has(h))) { out.push(g); has.add(g); grown = true; }
      }
    }
    return out;
  }

  /** (left, right) of a part with the text running on from it along its rows (a word space apart at most: 0.4 em, or
   *  its line's word spaces, their median and 0.1 em); a
   *  relation or operator sign ends it, and so does a mark ("(½)"); a fraction's part runs on only over what lies on its
   *  side of the bar (ours: never the line beside a small fraction, old AH 2012 scheme Q11's "x . [x over √(1 − x²)] dx",
   *  its root homed on that line) */
  private extent(part: readonly Item[], ours: (t: Item) => boolean = () => true): [number, number] {
    const ys = part.map((t) => {                      // (a construct's row its own glyphs' baseline, not the line it homes
      if (!isCon(t)) return t.y;                      //  to: a root under a small bar on the note's line, 2017 AH scheme Q6)
      const own = sized([...conGlyphs(t)]);
      return own.length ? median(own.map((g) => g.y)) : t.y;
    });
    const row = this.pool.filter((t) => ys.some((y) => Math.abs(t.y - y) < 0.05) && ours(t) && !BRACKET_PIECES.includes(C(t)) && !ENDS.includes(C(t)) && !BIG_OPS.includes(C(t))
      && !(t.kind === "g" && this.marks.has(t)))   // (a big operator ends it too: old 2013 AH scheme Q6's "∫ (⅓ du)/u", the ⅓'s 3 on its line)
      .sort((a, b) => a.box[0] - b.box[0]);
    let lo = Math.min(...part.map((t) => t.box[0])), hi = Math.max(...part.map((t) => t.box[2]));
    const gaps: number[] = [];                       // (em: a word space, as wide as the line's own: a justified line's 0.67
    for (let i = 1; i < row.length; i++) {           //  em in AH Physics 2017 MS Q9's "interfere (to create", no numerator)
      const a = row[i - 1]!, b = row[i]!, d = (b.box[0] - a.box[2]) / b.size;   // (between letters: an operator's spacing is none)
      if (!isCon(a) && !isCon(b) && isAlpha(a.c) && isAlpha(b.c) && d > WORD_GAP[0] && d < WORD_GAP[1]) gaps.push(d);
    }
    const space = Math.max(0.4, gaps.length >= 2 ? median(gaps) + 0.1 : 0);
    for (let grown = true; grown;) {
      grown = false;
      for (const g of row) {
        if ((g.box[0] < lo && lo <= g.box[2] + space * g.size) || (g.box[2] > hi && hi >= g.box[0] - space * g.size)) { lo = Math.min(lo, g.box[0]); hi = Math.max(hi, g.box[2]); grown = true; }
      }
    }
    return [lo, hi];
  }

  /** the bar is a piece of an underline broken at its spaces: another rule at its height an em or less from an end, and
   *  the line it underlines running on over the gap (old Higher 2013 Q30's "1·00 × 10⁻⁴" over "3·142 × 10⁻¹⁹"; fractions
   *  side by side have nothing on their numerators' line between them) */
  private pieced(bar: Bar, above: readonly Item[]): boolean {
    const sh = this.ctx.sh, size = this.ctx.size, lines = above.map((t) => t.y);
    for (const e of sh.near([bar.x0 - size, bar.y - 0.6, bar.x1 + size, bar.y + 0.6], 0)) {
      if (bar.drawings.includes(e) || sh.kind(e) !== DrawKind.H) continue;
      const b = sh.box(e);
      if (Math.abs((b[1] + b[3]) / 2 - bar.y) >= 0.6) continue;
      const gap = 0 <= bar.x0 - b[2] && bar.x0 - b[2] <= size ? [b[2], bar.x0] : 0 <= b[0] - bar.x1 && b[0] - bar.x1 <= size ? [bar.x1, b[0]] : null;
      if (gap && this.pool.some((g) => !isCon(g) && !BRACKET_PIECES.includes(g.c) && !"()[]{}".includes(g.c) && gap[0]! <= centreX(g) && centreX(g) <= gap[1]!
          && g.box[3] <= bar.y + 1.0 && lines.some((y) => Math.abs(g.y - y) <= 0.1 * g.size))) return true;
    }
    return false;
  }

  /** the row under the bar runs on past its end over a sign on its own baseline: working under a rule, no denominator (a long division's
   *  2016 Higher scheme Q3 "2x³ + 2x²" over "−11x² + 3x"; a fraction's sign stands on its axis) */
  private runsPast(bar: Bar, below: readonly Item[], own: (t: Item) => boolean): boolean {
    const part = below.filter((t): t is MG => !isCon(t) && t.lv === 0);
    return part.length > 0 && this.pool.some((t) => {
      if (isCon(t) || below.includes(t) || !own(t) || !SIGNS_RUN.includes(t.c) || t.box[0] < bar.x1 - 0.5 || !part.some((g) => Math.abs(t.y - g.y) < BASELINE)) return false;
      const held = (h: MG) => part.includes(h) || (h.lv !== 0 && part.some((g) => startsAfter(h, g)));   // (the part's, or its last power, past the bar's end)
      return this.pool.some((h) => !isCon(h) && h !== t && h.line === t.line && isAlnum(h.c) && held(h) && h.box[2] <= t.box[0] + 0.5 && t.box[0] - h.box[2] <= RUN_PAST * t.size);
    });
  }

  /** the bar underlines text or rules a table, so is no fraction's: it cuts through the descenders of the line on it
   *  ("labelled diagram", old Higher 2013 scheme Q31); it spans that line exactly and the next line starts where it
   *  starts, short of its end (lines underlined in a scheme's cell: a fraction's parts stand centred, its bar past the
   *  wider); or a part holds a gap of COLUMN em (a ruled table's columns, "V   I   R" over "11   40   0·275") */
  private ruled(bar: Bar, above: readonly Item[], below: readonly Item[]): boolean {
    const glyphs = (part: readonly Item[]) => part.filter((t): t is MG => !isCon(t) && !isSpace(t.c));
    const up = glyphs(above), down = glyphs(below);
    if (!up.length || !down.length) return false;
    const em = Math.max(...up.map((g) => g.size)), line = Math.max(...up.filter((g) => g.size >= this.share() * em).map((g) => g.y));
    if (this.pool.some((t) => !isCon(t) && Math.abs(t.y - line) < 0.5 && bar.x0 <= centreX(t) && centreX(t) <= bar.x1
        && inkOf(t)[1] < bar.top && inkOf(t)[3] > bar.bottom + 0.2)) return true;
    const [u0, u1] = [Math.min(...up.map((g) => g.box[0])), Math.max(...up.map((g) => g.box[2]))];
    const [d0, d1] = [Math.min(...down.map((g) => g.box[0])), Math.max(...down.map((g) => g.box[2]))];
    const inLine = this.pool.some((t) => !above.includes(t) && !below.includes(t) && (bar.x0 - t.box[2] >= 0 || t.box[0] - bar.x1 >= 0)   // (a row
      && Math.min(Math.abs(bar.x0 - t.box[2]), Math.abs(t.box[0] - bar.x1)) <= 1.5 * em && t.y >= bar.y - 0.1 * em && t.y <= bar.y + 0.6 * em);   //  beside
    if (!inLine && Math.abs(u0 - bar.x0) <= EXACT * em && Math.abs(bar.x1 - u1) <= EXACT * em && Math.abs(d0 - bar.x0) <= EXACT / 3 * em   //  the bar,
        && bar.x1 - d1 > SHORT * em) return true;                                                                                         //  its axis:
                                                      //  Word's fraction in a line, "d = 0·945/1·38", revised Higher Chemistry 2012 Q10)
    const gapped = (part: readonly Item[]) => {        // (across the whole part: its scripts and constructs fill its gaps)
      const r = [...part].sort((a, b) => a.box[0] - b.box[0]);
      let end = r[0]!.box[2];
      for (const t of r.slice(1)) { if (t.box[0] - end > COLUMN * em) return true; end = Math.max(end, t.box[2]); }
      return false;
    };
    return gapped(above) || gapped(below);
  }

  /** a script cut: below it, a part is at a script's size (its largest glyph against the text's, by the document's
   *  script share: nearer its script size than its full size, in log ratio) */
  private scriptCut(): number {
    return this.ctx.size * this.share();
  }
  /** the share of a glyph's size under which another is its script (rows.ts's scriptShare, by the document's) */
  private share(): number { return scriptShare(this.ctx.ss); }

  // ── tall brackets ──

  /** each tall bracket: a stack of pieces (⎛⎜⎝), a bracket glyph a line and a third tall, a bracket drawn as a shape that tall */
  private delims(): Delim[] {
    const glyphs = this.pool.filter((t): t is MG => !isCon(t) && !this.marks.has(t as MG));   // (a mark's brackets, though
    const out: Delim[] = [];                                                                    //  stretched, are the text's:
    for (const st of stacks(glyphs.filter((g) => g.c in BRACKET))) out.push(delim(st));        //  2024 scheme Q1's "(1)")
    const others = glyphs.filter((g) => !"()[]{}".includes(g.c)), sy = others.length ? median(others.map((g) => g.sy ?? 1)) : 1;
    for (const g of glyphs) if (!(g.c in BRACKET) && (tallGlyph(g) || stretchedGlyph(g, sy))) out.push(delim([g]));
    for (const g of glyphs) if (g.drawn && g.c === "|" && g.box[3] - g.box[1] >= TALL_BAR * g.size) out.push(delim([g]));   // (a determinant's
    return out.sort((a, b) => a.box[0] - b.box[0]);                                                                         //  bars, drawn)
  }

  private fence(left: Delim, right: Delim | null): Con | null {
    const ctx = this.ctx, mine = [...left.glyphs, ...(right?.glyphs ?? [])];
    if (!mine.every((g) => this.alive(g))) return null;
    const top = left.box[1], bot = left.box[3], xr = right ? right.box[0] : left.box[2];
    const within = (t: Item) => !mine.includes(t as MG) && left.box[2] - 0.5 <= centreX(t) && centreX(t) <= (right ? right.box[2] : xr)
      && ((top - 1 <= centreY(t) && centreY(t) <= bot + 1) || (!!right && isCon(t) && t.small && t.box[3] > top && t.box[1] < bot))   // (a small fraction may rise past its top, an exponent inside: 2016 Mechanics scheme Q7's t^{3/2})
      && !(t.kind === "g" && t.c in BRACKET);
    const mid = this.pool.filter(within), ys = mid.filter(alnum).map((t) => t.y), oneLine = ys.length > 0 && Math.max(...ys) - Math.min(...ys) <= MATRIX_ROW * Math.max(...mid.map((t) => t.size));
    if (right && oneLine) for (const b of [...ctx.lone].filter(within)) { mid.push(b); ctx.lone.delete(b); }   // (a conditional's bar, P(L | CB), AH Statistics 2019
                                                      //  scheme Q2; in rows it is an augmented matrix's separator)
    const seps: number[] = [];
    if (right) {                                      // (an augmented matrix's separator: upright rules down half its height or
      const down = new Map<number, number>();         //  more, one stroke or one a row: 2016 AH scheme Q4's)
      const vs = ctx.sh.near([left.box[2], top - 1, right.box[0], bot + 1], 0).filter((d) => {
        const b = ctx.sh.box(d);
        return ctx.sh.kind(d) === DrawKind.V && left.box[2] < b[0] && b[2] < right.box[0] && top - 1 <= b[1] && b[3] <= bot + 1;
      });
      for (const d of vs) { const b = ctx.sh.box(d), k = Math.round(b[0]); down.set(k, (down.get(k) ?? 0) + b[3] - b[1]); }
      for (const d of vs) if (down.get(Math.round(ctx.sh.box(d)[0]))! >= 0.5 * (bot - top)) seps.push(d);
    }
    const node = this.fenced(left, right, mid, seps);
    return this.finish(node, [...mine, ...mid], [...seps, ...left.drawings, ...(right?.drawings ?? [])], (top + bot) / 2);
  }

  /** what a bracket pair holds: a matrix (two rows or more, by baseline, its columns where a gap runs down every row;
   *  a bar between rows that no item holds means none: old AH Physics 2011 scheme Q1's "1/√(1 − v²/c²)"), a pile of
   *  working (rows that are no matrix: MathType's piles), or one line */
  private fenced(left: Delim, right: Delim | null, mid: Item[], seps: number[]): MathNode {
    if (!right || !mid.length) return right ? { k: "fence", open: left, close: right, body: this.row(mid) } : { k: "delim", d: left, open: !")]}⟩".includes(left.char) };
    mid = caseFractions(mid, this.ctx, this.ctx.size);   // (a case fraction inside, "(ᵛ/_c)²": one row, no pile)
    const sz = Math.max(...mid.filter(alnum).map((t) => t.size), 0) || this.ctx.size;
    const top = Math.max(...mid.map((t) => t.size)), smallCons = !mid.some((t) => (isCon(t) ? !t.small : t.size >= this.share() * top && isAlnum(t.c)));
    const large = (t: Item) => (isCon(t) ? !t.small || smallCons : t.size >= this.share() * top && !BIG_OPS.includes(t.c));   // (entries all small
                                                      //  fractions: they are its rows, old 2010 AH scheme Q4's rotation matrix)
    const full = (t: Item) => large(t) || (isCon(t) && !mid.some((h) => large(h) && h.box[1] < t.box[3] && t.box[1] < h.box[3]));   // (and one with no full-size
                                                      //  row at its height: old Higher 2009 scheme Q7's vector, 3√3/2 over 0)
    const ys = mid.filter(full).map((t) => t.y).sort((a, b) => a - b), rows: number[][] = [];
    for (const y of ys) { const last = rows[rows.length - 1]; if (last && y - last[last.length - 1]! <= MATRIX_ROW * sz) last.push(y); else rows.push([y]); }
    if (rows.length < 2) return { k: "fence", open: left, close: right, body: this.row(mid) };
    const base = rows.map((r) => median(r)), cut = base.slice(1).map((b, i) => (base[i]! + b) / 2);
    const rowOfItem = (t: Item) => { const y = full(t) ? t.y : centreY(t); return cut.filter((c) => y > c).length; };
    const byRow: Item[][] = base.map(() => []);
    for (const t of mid) byRow[rowOfItem(t)]!.push(t);
    const held = new Set(mid.filter(isCon).flatMap((t) => [...conDrawings(t)]));   // (a root's vinculum in a fraction is held too)
    const between = this.ctx.bars.some((b) => !b.drawings.some((d) => held.has(d))
      && left.box[2] < (b.x0 + b.x1) / 2 && (b.x0 + b.x1) / 2 < right.box[0] && base[0]! < b.y && b.y < base[base.length - 1]!);
    const spans: [number, number][] = [];
    for (const [x0, x1] of mid.map((t) => [t.box[0], t.box[2]] as [number, number]).sort((a, b) => a[0] - b[0] || a[1] - b[1])) {
      const last = spans[spans.length - 1];
      if (last && x0 - last[1] < COLUMN_GAP * sz) last[1] = Math.max(last[1], x1); else spans.push([x0, x1]);
    }
    for (let k = spans.length - 2; k >= 0; k--) if (byRow.some((items) => joinsCells(items, spans[k]![1], spans[k + 1]![0]))) spans.splice(k, 2, [spans[k]![0], spans[k + 1]![1]]);   // (a gap of a sign's own no column's)
    if (between || spans.length < 2 && !seps.length) return { k: "fence", open: left, close: right, body: this.row(byRow[0]!), rows: byRow.slice(1).map((r) => this.row(r)) };
    const cells = byRow.map((items) => spans.map(([a, b]) => this.row(items.filter((t) => a <= t.box[0] && t.box[0] <= b))));
    const sepCols = seps.length ? spans.slice(1).map((s, k) => seps.filter((d) => { const b = this.ctx.sh.box(d); return spans[k]![1] - 0.5 <= (b[0] + b[2]) / 2 && (b[0] + b[2]) / 2 <= s[0] + 0.5; }).length ? k + 1 : -1).filter((k) => k > 0) : [];
    return { k: "matrix", open: left, close: right, cells, seps: sepCols };
  }

  // ── big operators with limits ──

  private limited(op: MG): Con | null {
    if (!this.alive(op)) return null;
    const em = op.size / DISPLAY, text = Math.max(em, this.ctx.size), found = limitsOf(op, this.pool, em);   // (full size: the text's; old
    const large = (side: Item[]) => side.some((h) => h.size >= this.share() * text), run = this.linesRun(op.ink, Math.min(this.share() * text, FULL * this.besideSign(op)));   //  AH 2013 scheme Q9's ∑ is set barely larger)
    const limit = (side: Item[]) => (large(side) || run(side) ? [] : side);
    const centred = { upper: limit(found.upper), lower: limit(found.lower) }, beside = !centred.upper.length && !centred.lower.length;
    const sides = beside ? sideLimits(op.ink, this.pool.filter((t) => t !== op), text, this.unbarred()) : centred;
    const lim = { upper: run(sides.upper) ? [] : sides.upper, lower: run(sides.lower) ? [] : sides.lower }, all = [...lim.upper, ...lim.lower];
    if (!all.length) return null;
    return this.finish({ k: "bigop", op, height: op.ink[3] - op.ink[1], ...(lim.upper.length ? { upper: this.row(lim.upper) } : {}), ...(lim.lower.length ? { lower: this.row(lim.lower) } : {}),
      ...(beside ? { side: true as const } : {}) }, [op, ...all], [], null);
  }

  /** a glyph as large as the parts printed through a bar within its length, CROSSING of its height clear on each side: the bar
   *  is no fraction's (a scale's tick through its own number); a numerator sitting on it, a descender, a denominator's power
   *  reaching up through it (2026 Higher Q2's 7/x²) are none */
  private crossed(bar: Bar, x0: number, x1: number, parts: readonly Item[]): boolean {
    const top = Math.max(...parts.map((t) => t.size));
    return this.pool.some((t) => {
      if (isCon(t) || scaled(t) || !isAlnum(t.c) || t.ink[0] < x0 || t.ink[2] > x1 || t.size < this.share() * top) return false;
      const clear = CROSSING * (t.ink[3] - t.ink[1]);
      return t.ink[1] < bar.top - clear && t.ink[3] > bar.bottom + clear;
    });
  }

  /** a side of a big operator that is its text's size and runs wider than twice its sign: a line's, no limit (a denominator at
   *  its foot, 2021 Higher Q2's "(x + 5)"; old Higher 2008 P1 Q14's next line's "−4cos"); a limit can be full size, 2017 AH Q6's typed 0 */
  private linesRun(ink: Box, full: number): (side: Item[]) => boolean {
    return (side) => side.some((h) => h.size >= full) && boxOfItems(side)[2] - boxOfItems(side)[0] > LINE_RUN * (ink[2] - ink[0]);
  }

  /** the size of what a big operator stands against, level with its middle third: type of that size is no limit of it (old
   *  Higher 2008 P1 Q14's ∫ at twice its line's text, MathType's 1.5 no measure of it, the next line's "−4cos" under it); a
   *  limit may be large, old Higher 2011 P2 Q6's t at 10 pt in 12 */
  private besideSign(op: MG): number {
    const h = op.ink[3] - op.ink[1], level = (t: Item) => t !== op && t.box[0] >= op.ink[2] - 0.5 && (isCon(t) || !scaled(t))
      && centreY(t) > op.ink[1] + SIDE_THIRD * h && centreY(t) < op.ink[3] - SIDE_THIRD * h;
    let near: Item | null = null;
    for (const t of this.pool) if (level(t) && (!near || t.box[0] < near.box[0])) near = t;
    return near?.size ?? Infinity;
  }

  /** a tall integral drawn in pieces stacked at one x, ⌠ over ⎮ over ⌡ (AH Mathematics 2019, 2022 and 2025 schemes): one
   *  ∫ over their height with its limits (2016 AH scheme Q13's 3 and 4 against its foot and top) */
  private tallIntegral(first: MG[]): Con | null {
    const g = first[0]!, st = [g];
    if (!this.alive(g)) return null;
    for (let grown = true; grown;) {
      grown = false;
      for (const h of this.pool) {
        if (isCon(h) || !INTEGRAL_PIECES.slice(1).includes(h.c) || st.includes(h) || Math.abs(h.box[0] - g.box[0]) >= 1.5 || st[st.length - 1]!.c === "⌡") continue;
        const d = h.box[1] - st[st.length - 1]!.box[3];
        if (-0.6 * h.size < d && d < 0.5 * h.size) { st.push(h); grown = true; break; }
      }
    }
    if (st.length < 2) return null;
    const foot = st[st.length - 1]!;                  // (an extender within the stack's span is its own, however far its
    for (const h of this.pool)                        //  font box overlaps the top's: 2025's ⎮ 8.3 pt into its ⌠)
      if (!isCon(h) && h.c === "⎮" && !st.includes(h) && Math.abs(h.box[0] - g.box[0]) < 1.5 && h.box[1] >= g.box[1] - 0.5 && h.box[3] <= foot.box[3] + 0.5) st.splice(st.length - 1, 0, h);
    const box: Box = [Math.min(...st.map((h) => h.box[0])), st[0]!.box[1], Math.max(...st.map((h) => h.box[2])), st[st.length - 1]!.box[3]];
    const op: MG = { ...g, c: "∫", size: DISPLAY * g.size, y: st[st.length - 1]!.y, a0: box[0], a1: box[2], box, ink: box, k: g.k };   // (as one ∫ at MathType's 1.5 em)
    const rest = this.pool.filter((t) => !st.includes(t as MG)), text = Math.max(g.size, this.ctx.size), run = this.linesRun(box, this.share() * text);
    const limit = (side: Item[]) => (side.some((h) => h.size >= this.share() * text) ? [] : side);
    const centred = limitsOf(op, rest, g.size);       // (a side holding full-size type is a line's, over or under it, no limit:
    let lim = { upper: limit(centred.upper), lower: limit(centred.lower) };   //  2026 AH scheme Q6's next line's "− 1/30" 2.8 pt under its foot)
    const beside = !lim.upper.length && !lim.lower.length;
    if (beside) { const sides = sideLimits(box, rest, g.size, this.unbarred()); lim = { upper: run(sides.upper) ? [] : sides.upper, lower: run(sides.lower) ? [] : sides.lower }; }
    const all = [...lim.upper, ...lim.lower];
    return this.finish({ k: "bigop", op: { ...op, drawn: [], acc: undefined }, pieces: true, height: box[3] - box[1], ...(lim.upper.length ? { upper: this.row(lim.upper) } : {}), ...(lim.lower.length ? { lower: this.row(lim.lower) } : {}),
      ...(beside && all.length ? { side: true as const } : {}) }, [...st, ...all], [], (box[1] + box[3]) / 2, false, st);
  }

  // ── arrows ──

  /** an arrow (its head with the extenders "⎯" set against it) with a label set over or under it within its length (a
   *  decay's "→" with its α over it: Higher 2022 P1 Q13; a reaction's conditions): one construct, so a label on a line of
   *  its own stays in its arrow's formula; never another formula's scripts (2024 AH scheme Q15's exponent of the "e"
   *  under an arrow of the line above) */
  private labelled(h: MG): Con | null {
    if (!this.alive(h)) return null;
    const glyphs = this.pool.filter((t): t is MG => !isCon(t));
    const run = growRun(h, glyphs), sz = h.size;
    const x0 = Math.min(...run.map((g) => g.box[0])) - 0.1 * sz, x1 = Math.max(...run.map((g) => g.box[2])) + 0.1 * sz;
    const label: Record<"over" | "under", Item[]> = { over: [], under: [] };
    for (const side of [-1, 1] as const) {
      const near = this.pool.filter((t) => !run.includes(t as MG) && x0 <= centreX(t) && centreX(t) <= x1 && 0.3 * sz < side * (t.y - h.y) && side * (t.y - h.y) < ARROW_LABEL * sz && !this.stepNumber(t) && !ARROW_HEADS.includes(C(t))   // (an arrow is no label: 2018 Higher scheme Q2's in two lines)
        && !this.ctx.bars.some((b) => b.x0 <= centreX(t) && centreX(t) <= b.x1 && Math.min(t.y, h.y) < b.y && b.y < Math.max(t.y, h.y)));   // (none across a bar: a
                                                      //  denominator's vector under a numerator, old Higher Mathematics 2011 MS's OB/|OB|)
      if (!near.length) continue;
      let first = near[0]!;
      for (const t of near) if (Math.abs(t.y - h.y) < Math.abs(first.y - h.y)) first = t;
      const row = this.pool.filter((t) => Math.abs(t.y - first.y) < 0.5);
      if (row.some((g) => scripted(g, this.pool) || (!isCon(g) && g.lv * side > 0))) continue;   // (a row of powers under the arrow, whatever their bases: N5 Applications 2024 scheme Q4's 11.4…²; a row of subscripts is a label's, 2016 Higher Physics Q10's "decay")
      if (Math.abs(first.y - h.y) < TEXT_APART * sz || row.every((g) => x0 - sz <= centreX(g) && centreX(g) <= x1 + sz)) label[side < 0 ? "over" : "under"] = near.filter((t) => Math.abs(t.y - first.y) < 0.5);
    }
    if (!label.over.length && !label.under.length) return null;
    const length = (Math.max(...run.map((g) => g.box[2])) - Math.min(...run.map((g) => g.box[0]))) / sz;
    return this.finish({ k: "arrow", head: h, shaft: run.filter((g) => g !== h), length, ...(label.over.length ? { over: this.row(label.over) } : {}), ...(label.under.length ? { under: this.row(label.under) } : {}) },
      [...run, ...label.over, ...label.under], [], null);
  }

  /** a step's number: the script after its • (N5 Applications 2024 scheme Q4's "•²" under the arrow of the line above) */
  private stepNumber(t: Item): boolean {
    return !isCon(t) && this.pool.some((b) => !isCon(b) && STEP.includes(b.c) && Math.abs(t.box[0] - b.box[2]) <= 0.5 * b.size && Math.abs(t.y - b.y) <= b.size);
  }

  private vector(run: MG[], under: MG[]): Con | null {
    if (![...run, ...under].every((g) => this.alive(g))) return null;
    return this.onBody(this.finish({ k: "vec", mark: run, body: this.row(under) }, [...run, ...under], [], null), under);
  }

  /** a construct over a body stands on the body's baseline, its mark only over it (the middle of arrow and letters is no
   *  row's axis: old Higher Mathematics 2009 MS's AC, 5 pt up, its arrow through the fraction over it, its line's p − q read
   *  as a script) */
  private onBody(con: Con, body: readonly Item[]): Con {
    con.y = median(body.map((t) => t.y));
    con.line = body.find((t) => t.line >= 0)?.line ?? con.line;
    return con;
  }

  // ── making ──

  private row(items: readonly Item[]): Row { return rowOf(items, this.ctx); }

  private finish(node: MathNode, items: Item[], drawings: number[], axis: number | null, small = false, extra: MG[] = [], bars: [number, number][] = []): Con {
    const taken = [...new Set([...items, ...extra])];
    if (node.k === "sqrt" || node.k === "case") small = Math.max(...items.filter((t) => isCon(t) || t.c !== "/").map((t) => t.size)) < this.scriptCut();   // (a root or a case fraction as a script:
                                                      //  Mechanics 2026 scheme Q15's […]^{√6}, old Higher 2014 scheme Q5's (3x + 4)^{−³⁄₂})
    const con = makeCon(node, taken, [...new Set(drawings)], axis, this.ctx, this.pool.filter((t) => !taken.includes(t)), small, bars);
    this.take(taken, con);
    return con;
  }
}

export const MATRIX_ROW = 0.5;      // em: baselines further apart than this are a matrix's rows
const FULL_POWER = 0.5;             // em: a digit of its letter's size this far up is its power
const LINE_RUN = 2;                 // of a big operator's width: what stands under it wider than this is no limit, at full size
const FULL = 0.95;                  // of a line's size: as large as its type
const THROUGH = 0.15;               // em: a radicand's ink reaches no further over its bar
const SIGNS_RUN = "+−-–";           // signs a row of working runs on over
const RUN_PAST = 0.5;               // em: a sign this near what it follows is its row's (a matrix's beside a denominator stands past its bracket)
const SCRIPT_DROP = 0.75;           // em: a subscript stands no further under its letter
const DESCENDER = 0.3;              // em: a descender reaches this far under its baseline
const CROSSING = 0.3;               // of a glyph's height: clear of a bar each side, it is printed through the bar
const LINE_APART = 0.8;             // em: lines of a root's radicand stand this far apart at least
const COLOURED = 0x40;              // of 255: channels this far apart are a colour, not black or grey
export const COLUMN_GAP = 0.4;      // em: a gap this wide down every row of a matrix parts its columns (old AH 2015 Q5's, 0.42), but for a binary sign's: joinsCells
const BINARY = 0.7;                 // of the gap before it: a sign with this much after it is binary, a unary one hugs what it signs

/** a row of a matrix bridges the gap from x0 to x1 with a binary sign: as much room after the sign as before it, so one cell's, a gap down
 *  every row or not (old AH 2011 scheme Q4's "3α + 2β", old 2007 Q5's "x + 3"; old AH 2015 Q5's "0 −1 −1" hugs its 1s, its columns' gaps as wide) */
function joinsCells(items: readonly Item[], x0: number, x1: number): boolean {
  const row = [...items].sort((a, b) => a.box[0] - b.box[0]), sign = (t: Item | undefined) => !!t && !isCon(t) && "+−-–".includes(t.c);
  const k = row.findIndex((t, i) => t.box[2] <= x0 + 0.5 && !!row[i + 1] && row[i + 1]!.box[0] >= x1 - 0.5);
  if (k < 0) return false;
  const l = row[k]!, r = row[k + 1]!, gap = r.box[0] - l.box[2], before = row[k - 1], after = row[k + 2];
  return (sign(r) && !!after && after.box[0] - r.box[2] >= BINARY * gap) || (sign(l) && !!before && l.box[0] - before.box[2] >= BINARY * gap);
}


function delim(st: MG[]): Delim {
  const box: Box = [Math.min(...st.map((g) => g.box[0])), Math.min(...st.map((g) => g.box[1])), Math.max(...st.map((g) => g.box[2])), Math.max(...st.map((g) => g.box[3]))];
  const bar = st.every((g) => EXTENDERS.includes(g.c));   // (an extender with no top or foot is a bar: old AH Mathematics 2013 Q10's |z − 1|, Symbol's ⎜)
  return { glyphs: st, drawings: st.flatMap((g) => g.drawn ?? []), char: bar ? "|" : bracketOf(st) ?? st[0]!.c, height: box[3] - box[1], box };
}

/** brackets paired as they nest: each right one with the nearest left one still open whose height it shares (half of
 *  it or more: one opened later may be on another row, 2018 scheme Q11's cells); the rest alone */
function pairs(delims: readonly Delim[]): [Delim, Delim | null][] {
  const overlapV = (a: Delim, b: Delim) => Math.max(0, Math.min(a.box[3], b.box[3]) - Math.max(a.box[1], b.box[1])) / Math.max(Math.min(a.box[3] - a.box[1], b.box[3] - b.box[1]), 1e-6);
  const open: Delim[] = [], out: [Delim, Delim | null][] = [], paired = new Set<Delim>(), bar = (d: Delim) => d.char === "|";
  for (const d of [...delims].sort((a, b) => a.box[0] - b.box[0])) {   // (a bar closes the open bar it faces, else opens)
    if (opens(d.glyphs) && !bar(d) || (bar(d) && !open.some((o) => bar(o) && overlapV(o, d) >= 0.5))) { open.push(d); continue; }
    for (let k = open.length - 1; k >= 0; k--) {
      if (overlapV(open[k]!, d) < 0.5 || bar(open[k]!) !== bar(d)) continue;
      out.push([open[k]!, d]); paired.add(open[k]!); paired.add(d);
      open.splice(k, 1);
      break;
    }
  }
  for (const d of delims) if (!paired.has(d)) out.push([d, null]);
  return out;
}

const EDITOR_CLEAR = 1;              // em: a mark in an editor's stretched brackets stands this far off what is before it (1.6 at least; an argument's 0.35 at most)
const HOOK = 0.6;                   // of a root sign's height, from its top: its index stands above its hook (a tall root's, low on it: 2024 Higher MS Q5)

/** a scheme's marks among the glyphs, "(½)", "(1)", "(1½)", or a ½ stacked between brackets: set apart, never a fraction's
 *  part (old 2007 scheme Q3); a mark has no power (2023 Higher scheme Q8's "(1)⁴" over a 4), is set at the text's size (size:
 *  N5 Applications 2015 scheme Q5's "(120)²/6" in a numerator, Word's exponent as large as its base) and stands clear of what
 *  is before it (2026 Higher scheme Q8's "(−1)(½)" in a denominator; to the ink's end, an italic f's runs past its advance:
 *  2024 AH scheme Q7's f(0) = 1). A script before it is none of this, typed ("v²  (1)": N5 Physics 2023 scheme Q1), but before
 *  an editor's stretched bracket it is: such a bracket holds an argument (2021 Mechanics scheme's s_Q(3), 2016 Higher Q6's g⁻¹(7))
 *  unless it stands EDITOR_CLEAR off (N5 Physics 2017 scheme Q1's "(1)" in the object of its working) */
export function marks(glyphs: readonly MG[], ss: number, size: number): Set<MG> {
  const out = new Set<MG>(), apart = (open: MG) => {
    const editor = stretchedGlyph(open, 1), clear = (editor ? EDITOR_CLEAR : 0.3) * open.size;
    return !glyphs.some((h) => h !== open && Math.abs(h.y - open.y) < 0.5 * open.size && (editor || h.size >= scriptShare(ss) * open.size)
      && h.box[2] <= open.box[2] && open.box[0] - Math.max(h.box[2], h.ink[2]) < clear);
  };
  for (const row of byRows(glyphs) as MG[][]) {
    row.sort((a, b) => a.box[0] - b.box[0]);
    row.forEach((g, k) => {
      let j = k + 1;
      while (j < row.length && MARK_CHARS.includes(row[j]!.c)) j++;
      if (g.c !== "(" || !(1 < j - k && j - k <= 4) || j >= row.length || row[j]!.c !== ")" || g.size * (g.sy ?? 1) < scriptShare(ss) * size) return;   // (its height: a mark's brackets may be squeezed, 2024 scheme Q1's)
      const run = row.slice(k, j + 1);
      const close = run[run.length - 1]!, power = glyphs.some((h) => startsAfter(h, close) && ("²³".includes(h.c) || (h.size < SCRIPT_SIZE * close.size && h.y < close.y - SUP[0] * close.size)));   // ("²": Word's, N5 Applications 2015)
      if (!power && run.slice(1).every((b, i) => b.box[0] - run[i]!.box[2] <= 0.3 * run[i]!.size) && apart(g))
        for (const h of run) out.add(h);
    });
  }
  for (const open of glyphs.filter((g) => g.c === "(")) {   // (and stacked, "1" over "2" between them: old AH Physics 2010 scheme Q1)
    const close = glyphs.filter((g) => g.c === ")" && Math.abs(g.y - open.y) < 0.5 && g.box[0] > open.box[2] && g.box[0] - open.box[2] <= 1.5 * open.size)
      .sort((a, b) => a.box[0] - b.box[0])[0];
    if (!close || !apart(open)) continue;
    if (glyphs.some((h) => h !== close && !isSpace(h.c) && h.box[0] >= close.box[2] - 0.5 && h.box[0] - close.box[2] < 0.3 * open.size && h.box[1] < close.box[3] && h.box[3] > close.box[1])) continue;   // (set against what follows: a binomial, AH 2025 scheme Q1's (4 over 3)(1/x))
    const inside = glyphs.filter((g) => g !== open && g !== close && !isSpace(g.c) && open.box[2] - 0.5 <= centreX(g) && centreX(g) <= close.box[0] + 0.5
      && open.box[1] - 0.5 <= centreY(g) && centreY(g) <= open.box[3] + 0.5);
    if (inside.length >= 2 && inside.length <= 4 && inside.every((g) => MARK_CHARS.includes(g.c) && g.size < scriptShare(ss) * open.size)
        && inside.some((a) => inside.some((b) => a !== b && Math.abs(a.y - b.y) > 0.3 * open.size))) for (const h of [open, close, ...inside]) out.add(h);
  }
  return out;
}

/** items by their baselines (within a twentieth of a point: one row), rows top down */
export function byRows<T extends Item>(items: readonly T[]): T[][] {
  const sorted = [...items].sort((a, b) => a.y - b.y), out: T[][] = [];
  for (const t of sorted) { const last = out[out.length - 1]; if (last && t.y - last[0]!.y < 0.05) last.push(t); else out.push([t]); }
  return out;
}
const rowY = (row: readonly Item[]) => row[0]!.y;
const UNDER_BAR = 0.5;              // em: ink this near under a bar stands right under it

/** what is under a bar: its first line (by its letters and digits, not a raised point; full-size by what stands right
 *  under the bar, UNDER_BAR em of it: a small fraction's "dx" is no script of the next line's "2x", old AH 2011 scheme
 *  Q3), what is set into it (scripts) and what reaches well into what is taken (a tall bracket, the lines it holds: N5
 *  2023 Q10's "1/((2.0 × 10⁻⁴)/9)") */
function firstLine(share: number, below: Item[], bottom: number): Item[] {
  if (!below.length) return below;
  const under = below.filter((t) => inkOf(t)[1] - bottom <= UNDER_BAR * t.size);
  const top = Math.max(...(under.length ? under : below).map((t) => t.size)), full = below.filter((t) => alnum(t) && t.size >= share * top);
  const use = full.length ? full : below, first = Math.min(...use.map((t) => t.y));
  const foot = Math.max(...use.filter((t) => Math.abs(t.y - first) <= 0.2 * t.size).map((t) => t.box[3]));
  const kept = new Set(below.filter((t) => centreY(t) < foot));
  const larger = (t: Item) => !isCon(t) && "()[]{}".includes(t.c) && !tallGlyph(t) && [...kept].every((h) => h.size < share * t.size);   // (the next line's bracket, no tall one: Higher 2015 P1 Q12's ∫'s 3π/4 over its "(")
  for (let grown = true; grown;) {
    const bottom = Math.max(foot, ...[...kept].map((t) => t.box[3]));
    const more = below.filter((t) => !kept.has(t) && t.box[1] < bottom - 0.25 * t.size && !larger(t));
    more.forEach((t) => kept.add(t));
    grown = more.length > 0;
  }
  return below.filter((t) => kept.has(t));
}

/** the rows of a part that are its: going up from its own row, each within LINKED of the last joined, or with a bar
 *  between it and the own row ("√(1/9 − x²)"), and ok; a line further off is another's (old AH Mathematics 2010 scheme
 *  Q12's "x = p/q − 2" over "= (p − 2q)/q", its q 0.88 em up) */
function joinedRows(rows: Item[][], own: number, barBetween: (lo: number, hi: number) => boolean, ok: (row: Item[]) => boolean): Set<number> {
  const keep = new Set([own]), byY = new Map(rows.map((r) => [rowY(r), r]));
  let last = own;
  for (const y of [...byY.keys()].filter((y) => y < own).sort((a, b) => b - a)) {
    const row = byY.get(y)!, near = last - y, top = Math.min(...row.map((g) => g.box[1] + 0.2 * g.size));
    if (!ok(row) || (near > LINKED * Math.max(...byY.get(last)!.map((g) => g.size)) && !barBetween(y, own) && !barBetween(top, y))) break;
    keep.add(y); last = y;
  }
  return keep;
}

/** the glyphs a bar from x0 to x1 is an overline of: right under it (their baselines 0.3 to 1 em down, their ink
 *  clear of it), at least OVER_SIZE of the text's size, 60% of each one's width under it, the bar no longer than they
 *  are, one run holding a letter or digit (a line struck through a diagram's "−" label is none: old Higher 2009 Q13) */
function overlined(items: readonly Item[], x0: number, x1: number, y: number, size: number): Item[] {
  const under = items.filter((t) => 0.3 * t.size <= t.y - y && t.y - y <= 1.0 * Math.max(t.size, size) && t.box[2] - t.box[0] > 0 && inkOf(t)[1] >= y - 0.3
    && Math.min(t.box[2], x1) - Math.max(t.box[0], x0) >= 0.6 * (t.box[2] - t.box[0]) && t.size >= OVER_SIZE * size);
  if (!under.some(alnum) || x1 - x0 > Math.max(...under.map((t) => t.box[2])) - Math.min(...under.map((t) => t.box[0])) + 0.3 * size) return [];
  const xs = under.map((t) => [t.box[0], t.box[2]] as const).sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  if (xs.slice(1).some((b, i) => b[0] - xs[i]![1] > size)) return [];
  return under;
}

/** set against a letter or digit at a script's rise or drop (another formula's script: never an arrow's label) */
function scripted(g: Item, pool: readonly Item[]): boolean {
  return pool.some((b) => !isCon(b) && isAlnum(b.c) && SCRIPT_SIZE * b.size > g.size && -0.5 <= g.box[0] - b.box[2] && g.box[0] - b.box[2] <= NEAR * b.size
    && ((SUP[0] * b.size <= b.y - g.y && b.y - g.y <= SUP[1] * b.size) || (SUB[0] * b.size <= g.y - b.y && g.y - b.y <= SUB[1] * b.size)));   // (text/rows' scripts)
}
