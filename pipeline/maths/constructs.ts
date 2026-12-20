// Constructs, bottom-up (docs/converter/4_formulas.md, "Constructs (`constructs.ts`)"): a region's
// fractions, overlines and roots on its bars, tall brackets paired round what they enclose (a matrix where that holds
// rows and columns), big operators with their limits, arrows with their labels, vectors. Candidates are taken narrowest
// first, and each finished construct is an atom (a Con) for the ones around it: a root under a bar is the denominator,
// a bracketed group a numerator's, fractions an ∫'s limits.
//   new Builder(ctx): its pool (the region's glyphs, and constructs as they are made); build() -> the constructs left
//   at the top (each formula's 2D pieces); rowOf(items) (rows.ts) reads a part's line
// What a construct takes is decided once, here; latex.ts only prints the tree.

import { isAlnum, isAlpha, isDigit, isSpace } from "../core/chars.ts";
import { BASELINE } from "../core/geom.ts";
import type { Box } from "../core/geom.ts";
import { median } from "../core/stats.ts";
import { DrawKind } from "../pdf/paths.ts";
import { BRACKET_OF as BRACKET, BRACKET_PIECES, INTEGRAL_PIECES, STEP } from "../pdf/symbols.ts";
import { BIG_OPS, NEAR, SCRIPT_SIZE, SUB, SUP } from "../text/rows.ts";
import { drawingSubject, trace, TRACING } from "../core/trace.ts";
import { homeOf } from "./axis.ts";
import { delim, pairs, stacks, stretchedGlyph, tallGlyph } from "./brackets.ts";
import { drawnSurd, growRun, overArrows, type Shapes } from "./drawn.ts";
import { BRACKETS, byRows, ch, startsAfter, STOPS } from "./items.ts";
import { marks } from "./marks.ts";
import { headed, joined, raisedUnderline, runsOn, type Bar } from "./rules.ts";
import { caseFractions, caseParts, DISPLAY, rowOf, limitsOf, scaled, scriptShare, SIDE_THIRD, sideLimits, sized, type RowCtx } from "./rows.ts";
import { boxOfItems, centreX, centreY, conDrawings, conGlyphs, glyphsOf, isCon, WORD_SPACE, type Con, type Delim, type Item, type MG, type MathNode, type Row } from "./tree.ts";

const PLACE_HELD = "?…";            // a fraction's part left to fill: N5 2020 scheme Q2's …/14
const NUM = 1.1;                    // em: a numerator's baseline sits within this above its bar
const DEN = 1.5;                    // em: a denominator's within this under it
const BAR_PART = 0.7;               // em: a thing over a bar's span with its nearer edge this near the bar is the bar's, no side limit
const OVER_REACH = 1.25;            // of the region's largest size: a part's baseline stands no further over its bar
const UNDER_SLACK = 0.1;            // pt: nor this past a denominator's reach under it
const BAR_TOUCH = 0.25;             // pt: a part's ink may run this far into its bar's line
const ON_BAR = 1.2;                 // em: what stands this close over a bar is on it
const OVERLINE_ON = 0.35;           // em: a baseline this close over an overline stands on it
const OVERLINE_BOX = 0.5;           // em: or a box's foot this close, if its line stays within the bar
const BAR_PAST = 1.5;               // em: a fraction's bar runs no further past its widest part; of its width, a fraction of small type's
const SMALL_BAR_PAST = 0.6;         // em: which may always run this far
const DEN_GAP = 0.5;                // em: or its row's ink starts this close under it (tall brackets push its baseline down:
                                    // 2024 AH paper Q14's "2(R² + x²)^{3/2}")
const EXACT = 0.03;                 // em: an underline spans its text's boxes this exactly
const SHORT = 0.3;                  // em: an underlined line falls this short of the underline above it
const COLUMN = 1.5;                 // em: a gap this wide in a part is a table's columns
const OVERHANG = 0.25;              // em: a fraction's part may stand this far past either end of its bar
const SURD_GAP = 0.4;               // em: a √ glyph whose right edge is this close to a bar's start is its sign
const OVER_SIZE = 0.5;              // of the text's size: an overline's glyphs are no smaller (a dial's 4 pt numbers
                                    // under its ticks are labels: 2020 P1 Q17)
const SURD_WIDE = 1.0;              // em of its radicand: a radical sign drawn as line art is no wider (a diagram's plate
                                    // meeting a bar over a label is 2.3: revised 2012 P1 Q23)
const SIDE_BY_SIDE = 0.5;           // em: bars this near in height are fractions side by side on one line
const HUG_BAND = 0.25;              // em: ink this far into the band of a construct against a bar is on its row
const HUG = 0.5;                    // em: a construct this close under a bar (over it) is its denominator (numerator), its baseline
                                    // however far: "1/√(1 − (v/c)²)"
const LINKED = 0.75;                // em: a part's row this far from the last row joined or less is the part's
const TALL_BAR = 2.0;               // of its size: a drawn modulus bar this tall is a delimiter round rows (a determinant's)
const ARROW_LABEL = 1.5;            // em of its arrow: a label's baseline is no further over or under the arrow's
const TEXT_APART = 0.8;             // em: a row nearer an arrow than this is no line of text: its label
const ARROW_HEADS = "→←⟶⟵";

const ENDS = "=<>≤≥≈≠≡∝→←⇒+−-×÷±.·⋅∙";   // signs that end a fraction's part where it runs on past its bar (a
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

/** an item stands over a span along (a bar's, a vinculum's): its middle within half a point of it */
const overSpan = (t: Item, x0: number, x1: number) => x0 - 0.5 <= centreX(t) && centreX(t) <= x1 + 0.5;
const alnum = (t: Item): boolean => (isCon(t) ? t.alnum : isAlnum(t.c));
const inkOf = (t: Item): Box => (isCon(t) ? t.ink ?? t.box : t.ink);

const WORD_GAP: [number, number] = [0.15, 2.0];   // em: a gap along a line between these is a word space
const MATRIX_ROW = 0.5;             // em: baselines further apart than this are a matrix's rows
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
const COLUMN_GAP = 0.4;             // em: a gap this wide down every row of a matrix parts its columns (old AH 2015 Q5's, 0.42), but for a binary sign's: joinsCells
const BINARY = 0.7;                 // of the gap before it: a sign with this much after it is binary, a unary one hugs what it signs
const HOOK = 0.6;                   // of a root sign's height, from its top: its index stands above its hook (a tall root's, low on it: 2024 Higher MS Q5)
const UNDER_BAR = 0.5;              // em: ink this near under a bar stands right under it

/** a construct's atom: its box (its items' and drawings'), its home row's baseline, its size (its glyphs' median) */
function makeCon(node: MathNode, items: Item[], drawings: number[], axis: number | null, ctx: BuildCtx, pool: readonly Item[], small = false, bars: [number, number][] = []): Con {
  let box = boxOfItems(items);
  for (const d of drawings) { const b = ctx.sh.box(d); box = [Math.min(box[0], b[0]), Math.min(box[1], b[1]), Math.max(box[2], b[2]), Math.max(box[3], b[3])]; }
  const glyphs = items.flatMap((t) => (isCon(t) ? [...conGlyphs(t)] : [t]));
  // a root's size its radicand's, not its index and powers': 2026 Higher scheme Q2's ∛x⁵; a case fraction's its
  // digits', not its slash's
  const body = (node.k === "sqrt" ? [...glyphsOf(node.body)] : node.k === "case" ? [...glyphsOf(node.num), ...glyphsOf(node.den)] : []).filter((g) => !scaled(g));
  const size = body.length ? Math.max(...body.map((g) => g.size)) : glyphs.length ? median(glyphs.map((g) => g.size)) : ctx.size;
  const ax = axis ?? (box[1] + box[3]) / 2;
  // a fraction in a numerator: its denominator's box reaches past the bar under it, its ink does not
  let ink: Box = [Infinity, Infinity, -Infinity, -Infinity];
  for (const b of [...items.map(inkOf), ...drawings.map((d) => ctx.sh.box(d))])
    ink = [Math.min(ink[0], b[0]), Math.min(ink[1], b[1]), Math.max(ink[2], b[2]), Math.max(ink[3], b[3])];
  const con: Con = { kind: "c", node, items, drawings, box, ink, y: 0, axis: ax, size, small, alnum: glyphs.some((g) => isAlnum(g.c)), line: -1, bars };
  [con.y, con.line] = homeOf(con, glyphs, pool, ctx, axis !== null);
  return con;
}

export class Builder {
  readonly ctx: BuildCtx;
  pool: Item[];                     // what is not yet in a construct, in the region's order (constructs at the end)
  private live: Set<Item>;          // (the pool's members, to test)
  private marks: Set<MG>;
  private big: number;              // the region's largest glyph size
  // the drawings of its roots drawn as line art (Word's): never a bar's joint (old AH Physics 2008 scheme Q2's sign in
  // three strokes, one holding the fraction's bar under its vinculum)
  private signs: Set<number>;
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
    // one arrow, before any bar over or under it, so by the narrower of it and its letters: a drawn arrow's shaft is a bar
    // too, N5 2018 P2 Q10's DC→ read as a fraction's; a fraction's bar shorter than its numerator's arrow, Higher 2024
    // scheme Q4's PR→/RQ→. Pieces by their length: a labelled arrow's, Higher Physics 2016 Q10's over "decay", comes first
    const wide = (gs: readonly MG[]) => Math.max(...gs.map((g) => g.box[2])) - Math.min(...gs.map((g) => g.box[0]));
    for (const [run, under] of overArrows(this.pool.filter((t): t is MG => !isCon(t)))) cands.push({ key: run.length > 1 ? wide(run) : Math.min(wide(run), wide(under)), run: () => this.vector(run, under) });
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
    // an arrow over a label is no overline: Higher Chemistry 2015 Q3's "steam out"
    if (under.length && !overIt.length && !before.length && !runsOn(bar, sh) && !headed(bar, sh) && !raisedUnderline(bar, this.ctx.bars, NUM * this.ctx.size))
      return this.onBody(this.finish({ k: "over", bar: [...bar.drawings], body: this.row(under) }, under, [...bar.drawings], null), under);
    const frac = this.fraction(bar, parts);
    if (frac) return frac;
    if (below.length && before.length) {              // a radical: √ glyph and vinculum, what lies under it down to the
      const index = this.indexOf(before[0]!);         // sign's foot its radicand
      const body = this.radicand(this.toFoot(bar, Math.max(...before.map((g) => g.box[3]))).filter((t) => !before.includes(t as MG) && !index.includes(t as MG)));
      return this.finish(this.root(before[0]!, [...bar.drawings], body, index), [...before, ...index, ...body], [...bar.drawings], null);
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
    // plain digits stay raised and lowered: 41⅔ set in line reads 412/3
    const inline = [...up, ...down].some((t) => isCon(t) || t.size < this.share() * sl.size);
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
    const sign = this.signGlyph(drawn, bar.y, undefined, Math.max(...under.map((t) => t.size))), index = this.indexOf(sign), body = this.radicand(under);
    return this.finish(this.root(sign, [...bar.drawings], body, index), [...index, ...body], [...bar.drawings, ...drawn], null);
  }

  /** the drawings the region's constructs hold so far */
  private held(): Set<number> { return new Set(this.pool.filter(isCon).flatMap((c) => [...conDrawings(c)])); }

  /** what stands near enough a bar to be its: within its reach over and under it, or brought in by what is. A construct set
   *  right against the bar, its baseline far (a root under it), brings its row: the exponent over a denominator's tall
   *  brackets, and the row in its band, an exponent's fraction on its bracket, the bracket's baseline far under its own: 2026
   *  Mechanics scheme Q12's (2x − 1)^½. A script is its base's line's, however high: 2026 Mechanics scheme Q6's e^{3x}, its x
   *  past the reach; 2024 AH scheme Q15's e^{−t/120}, its fraction */
  private nearBar(bar: Bar): { inside: Item[]; hugs: (t: Item, side: number) => boolean; onHugRow: (t: Item) => boolean; onBaseLine: (t: Item) => boolean } {
    const size = this.ctx.size, { x0, x1, y } = bar, reach = Math.max(this.big, size);
    const off = (t: Item, side: number) => (side > 0 ? t.box[1] - bar.bottom : bar.top - t.box[3]);
    const hugs = (t: Item, side: number) => isCon(t) && off(t, side) >= -BAR_TOUCH && off(t, side) <= HUG * size;
    const over = this.pool.filter((t) => overSpan(t, x0, x1)), hugUnder = over.filter((t) => hugs(t, 1)).map((t) => t.box);
    const inBand = (t: Item) => hugUnder.some((b) => inkOf(t)[1] < b[3] - HUG_BAND * t.size && inkOf(t)[3] > b[1]);
    const hugRows = over.filter((t) => hugs(t, 1) || hugs(t, -1) || inBand(t)).map((t) => t.y);
    const onHugRow = (t: Item) => hugRows.some((r) => Math.abs(t.y - r) < BASELINE);
    const baseLines = new Set(over.filter((t) => !isCon(t) && t.lv === 0 && 0 < y - t.y && y - t.y <= NUM * Math.max(t.size, size)).map((t) => t.line));
    const onBaseLine = (t: Item) => (isCon(t) ? t.small : t.lv !== 0) && t.line >= 0 && t.y < y && baseLines.has(t.line);
    const inReach = (t: Item) => t.y >= y - OVER_REACH * reach && (t.y <= y + DEN * reach + UNDER_SLACK || inkOf(t)[1] - bar.bottom <= DEN_GAP * size);
    const inside = this.pool.filter((t) => (inReach(t) || hugs(t, 1) || hugs(t, -1) || onHugRow(t) || onBaseLine(t)) && overSpan(t, x0, x1) && !(t.kind === "g" && this.marks.has(t)));
    return { inside, hugs, onHugRow, onBaseLine };
  }

  /** what stands right on a bar. An overline has nothing on it; a line above running on past it stands on nothing of its:
   *  N5 2018 scheme Q2's "s = v̄t" */
  private standingOn(bar: Bar, inside: readonly Item[], under: readonly Item[], own: (t: Item) => boolean): Item[] {
    const size = this.ctx.size, { x0, x1, y } = bar, overIt = inside.filter((t) => 0 < y - t.y && y - t.y <= ON_BAR * Math.max(t.size, size));
    if (!under.length || !overIt.length) return overIt;
    const pad = this.overhang(), within = (row: readonly Item[]) => { const e = this.extent(row, own); return x0 - pad <= e[0] && e[1] <= x1 + pad; };
    return byRows(overIt).flatMap((row) => row.filter((t) => y - t.y <= OVERLINE_ON * t.size || (y - t.box[3] <= OVERLINE_BOX * t.size && within(row))));
  }

  /** a part may stand this far past its bar, typed with spaces */
  private overhang(): number { return Math.max(1.0, OVERHANG * this.ctx.size); }

  /** what stands about a bar: over it and under it (a fraction's parts to be), a √ glyph before it, what it overlines,
   *  what stands right on it; own: an item no other bar beside it holds */
  private barParts(bar: Bar): BarParts | null {
    const ctx = this.ctx, size = ctx.size, { x0, x1, y } = bar, reach = Math.max(this.big, size);
    const { inside, hugs, onHugRow, onBaseLine } = this.nearBar(bar);
    if (!inside.length) return null;
    const em = Math.max(size, ...inside.filter((t) => alnum(t) && Math.abs(t.y - y) <= NUM * reach).map((t) => t.size));
    const held = this.held();                         // (a construct's own bars: its root's, its overline's)
    const crossed = (t: Item, b: Bar) => b !== bar && !b.drawings.some((d) => held.has(d)) && overSpan(t, b.x0, b.x1)
      && (t.y < y ? inkOf(t)[3] <= b.top + BAR_TOUCH && b.bottom <= bar.top : inkOf(t)[1] >= b.bottom - BAR_TOUCH && b.top >= bar.bottom);
    // a part never reaches over another bar: old Higher 2011 scheme Q7's y over its own bar, over the ½ in the exponent under it
    const open = ctx.bars.length > 1 ? inside.filter((t) => !ctx.bars.some((b) => crossed(t, b))) : inside;
    // a piece of a tall bracket no part's: the foot of old Higher 2008 scheme Q7's "[…]" over the ⅓ of the next line, its numerator
    const whole = (part: Item[]) => part.filter((t) => !this.stacked.get(t)?.glyphs.some((g) => !part.includes(g)));
    // a row beside a tall numerator: 2019 AH scheme Q17's 63(1 − …); a script's descender may cross: old AH Chemistry 2008 scheme Q8's "[I₂]_cyclohexane", its y
    const overBar = (t: Item) => (0 < y - t.y && (y - t.y <= NUM * Math.max(t.size, em) || onHugRow(t) || onBaseLine(t))) || hugs(t, -1);
    const above = whole(open.filter((t) => overBar(t) && inkOf(t)[3] <= bar.bottom + (t.y < bar.top ? DESCENDER * t.size : BAR_TOUCH)));
    // a row with its scripts (R₁'s 1 past the reach of its size, N5 Physics 2020 Q7; 11 × 10³ pushed down by its power, AH Engineering 2021 Q5) or of tall brackets stands lower
    const rowTop = (t: Item) => Math.min(...inside.filter((h) => Math.abs(h.y - t.y) < BASELINE || (t.line >= 0 && h.line === t.line)).map((h) => inkOf(h)[1]));
    const underBar = (t: Item) => (0 < t.y - y && (t.y - y <= DEN * Math.max(t.size, size) || rowTop(t) - bar.bottom <= DEN_GAP * size || onHugRow(t))) || hugs(t, 1);
    const below = firstLine(this.share(), whole(open.filter((t) => underBar(t) && inkOf(t)[1] >= bar.top - BAR_TOUCH)), bar.bottom);
    const before = this.pool.filter((t): t is MG => !isCon(t) && t.c === "√" && Math.abs(t.box[2] - x0) <= SURD_GAP * t.size && t.box[1] - 2 <= y && y <= t.box[3]);
    const under = overlined(inside, x0, x1, y, size);
    // another bar's parts beside it: never this one's run-on, "1/y · dy/dx"; a lower one's, the next line's underline, are its line: old Higher Physics 2013 scheme Q31
    const others = ctx.bars.filter((e) => e !== bar && Math.abs(e.y - bar.y) <= SIDE_BY_SIDE * size);
    const own = (t: Item) => !others.some((e) => overSpan(t, e.x0, e.x1) && Math.abs(centreY(t) - e.y) <= ON_BAR * Math.max(t.size, size));
    return { above, below, before, under, overIt: this.standingOn(bar, inside, under, own), own };
  }

  /** the rows of what stands over a bar that are its numerator: a line of text over it, running on past the bar, is none;
   *  its own line, nearest the bar, is kept. Never a line's end over it: old Higher 2013 scheme Q23's 1/√3, its 1 0.82 em
   *  under "or −2"; Word's m₁ in a numerator drops 0.56, old AH Physics 2013 scheme Q5's */
  private numerator(bar: Bar, above: Item[]): Item[] {
    if (!above.length) return above;
    const { x0, x1 } = bar, over = this.overhang(), rows = byRows(above);
    const scripts = (row: readonly Item[]) => row.every((g) => above.some((h) => g.size < this.share() * h.size && startsAfter(g, h) && g.y <= h.y + SCRIPT_DROP * h.size));
    const plain = rows.filter((r) => !scripts(r)), line = plain.length ? Math.max(...plain.map(rowY)) : Math.max(...rows.map(rowY));
    if (rows.length < 2) return above;
    const within = (row: readonly Item[]) => { const e = this.extent(row); return x0 - over <= e[0] && e[1] <= x1 + over; };
    const keep = joinedRows(rows, line, (lo, hi) => this.ctx.bars.some((e) => e !== bar && e.x0 < x1 && e.x1 > x0 && lo < e.y && e.y < hi), within);
    return rows.filter((r) => keep.has(rowY(r)) || (rowY(r) > line && within(r))).flat();
  }

  /** the test a bar and its parts fail as a fraction's, null if none: a part missing or wordless, one past the bar's ends
   *  (ea, eb: their extents), the bar an arrow's, underline's or table's rule */
  private refused(bar: Bar, above: readonly Item[], below: readonly Item[], own: (t: Item) => boolean, ea: readonly [number, number] | null, eb: readonly [number, number] | null): string | null {
    const sh = this.ctx.sh, taken = this.held(), over = this.overhang();
    const worded = (part: readonly Item[]) => part.some((t) => alnum(t) || PLACE_HELD.includes(ch(t)));
    if (!ea || !eb) return "partless";
    if (this.crossed(bar, [...above, ...below])) return "crossed";
    if (headed(bar, sh, taken)) return "headed";
    if (runsOn(bar, sh)) return "runsOn";
    if (raisedUnderline(bar, this.ctx.bars, NUM * this.ctx.size)) return "underline";
    if (joined(bar, sh, new Set([...taken, ...this.signs]))) return "joined";
    if (this.pieced(bar, above)) return "pieced";
    if (!worded(above) || !worded(below)) return "wordless";
    if (this.ruled(bar, above, below)) return "ruled";
    if (this.celled(bar, above, below)) return "celled";
    if (this.runsPast(bar, below, own)) return "runsPast";
    if (this.cutsWord(below)) return "cutsWord";
    return bar.x0 - over > Math.min(ea[0], eb[0]) || Math.max(ea[1], eb[1]) > bar.x1 + over ? "pastBar" : null;
  }

  /** the bar is a fraction's, its parts over and under it, and no longer than its widest part by much */
  private fraction(bar: Bar, parts: BarParts): Con | null {
    const size = this.ctx.size, { x0, x1, y } = bar, { below, own } = parts, above = this.raised(this.numerator(bar, parts.above), bar);
    // a part's scripts may run past its bar: 2026 AH scheme Q6's "3ⁿ over 2", its n past
    const full = (part: readonly Item[]) => { const top = Math.max(...part.map((t) => t.size)); return part.filter((t) => isCon(t) || t.size >= this.share() * top); };
    const ours = (t: Item) => own(t) && inkOf(t)[3] <= bar.bottom + BAR_TOUCH, oursUnder = (t: Item) => own(t) && inkOf(t)[1] >= bar.top - BAR_TOUCH;
    const ea = above.length ? this.extent(full(above), ours) : null, eb = below.length ? this.extent(full(below), oursUnder) : null;
    const why = this.refused(bar, above, below, own, ea, eb);
    if (TRACING) {
      const subjects = bar.drawings.map((d) => drawingSubject(this.ctx.sh.pg, d));
      trace("constructs.bar", subjects, { x0, x1, above: above.length, below: below.length, ...(ea ? { ea0: ea[0], ea1: ea[1] } : {}), ...(eb ? { eb0: eb[0], eb1: eb[1] } : {}) }, !why);
      if (why) trace(`constructs.bar.${why}`, subjects);
    }
    if (why) return null;
    const wa = this.extent(above, ours), wb = this.extent(below, oursUnder);
    // its widest part with its scripts: old 2014 AH scheme Q2's "2¹⁰⁻³ʳ over x¹⁰⁺ʳ"
    const wide = Math.max(wa[1] - wa[0], wb[1] - wb[0]);
    const slack = [...above, ...below].every((t) => t.size <= this.scriptCut()) ? Math.min(BAR_PAST * size, Math.max(SMALL_BAR_PAST * size, BAR_PAST * wide)) : BAR_PAST * size;
    if (TRACING) trace("constructs.fraction", bar.drawings.map((d) => drawingSubject(this.ctx.sh.pg, d)), { length: x1 - x0, wide, slack }, x1 - x0 - wide <= slack);
    // a fraction of small type no wider than its widest part by much: two small labels over and under a long line are a
    // structural formula's carbon numbers, Higher Chemistry 2015 Q13's "HO²₃C"
    if (x1 - x0 - wide > slack) return null;
    const num = this.withScripts(above, y, -1), den = this.withScripts(below, y, 1), all = [...num, ...den];
    const small = Math.max(...all.map((t) => t.size)) < this.scriptCut();
    // its bar with Word's underline of a raised run at its end: old Higher Chemistry 2009 scheme Q14's −14's, drawn by
    // MathJax's bar, never a stroke of its own over it
    const drawings = [...bar.drawings, ...this.ctx.bars.filter((e) => raisedUnderline(e, [bar], NUM * size)).flatMap((e) => e.drawings)];
    return this.finish({ k: "frac", bar: drawings, num: this.row(num), den: this.row(den), small }, all, drawings, y, small, [], [[x0, x1]]);
  }

  /** what no bar no construct has taken stands over or under (within 1.2 em): a fraction's part, though its bar is to
   *  be read yet (a side limit never is one: 2016 AH scheme Q16's "(T − T_F)" under its bar, at its ∫'s foot) */
  private unbarred(): (t: Item) => boolean {
    const taken = this.held(), open = this.ctx.bars.filter((b) => !b.drawings.some((d) => taken.has(d)));
    // from its nearer edge: a tall numerator stands on its bar, its middle far off: 2026 Mechanics scheme Q12's "x²/2 −
    // 3x"
    const off = (t: Item, y: number) => Math.max(0, t.box[1] - y, y - t.box[3]);
    return (t) => !open.some((b) => overSpan(t, b.x0, b.x1) && off(t, b.y) <= BAR_PART * Math.max(t.size, this.ctx.size));
  }

  /** a root drawn as one shape with its vinculum (Word), hugging what it holds: the radicand right under the bar, the
   *  sign about a character wide and reaching the radicand's foot (a diagram's lines over a label make no root) */
  private drawnRoot(bar: Bar): Con | null {
    const sign = bar.sign!, body = this.pool.filter((t) => overSpan(t, bar.x0, bar.x1) && bar.y < centreY(t) && centreY(t) <= sign.sign[3] + 1);
    // a fraction's by its parts' lines
    const glyphs = body.flatMap((t) => (isCon(t) ? [...conGlyphs(t)] : [t])), em = Math.max(0, ...glyphs.map((t) => t.size));
    const snug = body.length > 0 && Math.min(...glyphs.map((t) => t.y - bar.y)) <= 1.6 * em && sign.sign[2] - sign.sign[0] <= 1.5 * em
      && sign.sign[3] >= Math.max(...glyphs.map((t) => t.y)) - 0.2 * em;
    if (!snug || !body.some(alnum)) return null;
    const glyph = this.signGlyph(sign.drawings, bar.y, sign.sign, em), index = this.indexOf(glyph), pile = this.radicand(body);
    return this.finish(this.root(glyph, [], pile, index), [...index, ...pile], [...sign.drawings], null);
  }

  /** a √ drawn as line art, as a glyph for the tree (its drawings with it) */
  private signGlyph(drawings: readonly number[], y: number, box?: Box, size = this.ctx.size): MG {
    const bs = drawings.map((d) => this.ctx.sh.box(d)), b: Box = box ?? [Math.min(...bs.map((r) => r[0])), y, Math.max(...bs.map((r) => r[2])), Math.max(...bs.map((r) => r[3]))];
    return { kind: "g", k: -1, c: "√", size, x: b[0], y: b[3], a0: b[0], a1: b[2], box: b, ink: b, b: false, it: false, family: "other", role: "text", font: -1, dir: 0, lv: 0, line: -1, drawn: [...drawings] };
  }

  /** a root's index: script-size glyphs at its sign's upper left, a letter or digit among them (a small bracket or ∫ set
   *  before a root is none: old AH 2012 scheme Q11), never a step's number ("•² √27", 2017 Higher scheme Q5), a numerator
   *  separated from it by a fraction bar (old AH Statistics 2011 MS A4's 1650/√36), nor the limit of the ∫ before it
   *  (old AH 2012 Q8's ∫₀² √(16 − x²)) */
  private indexOf(sign: MG): MG[] {
    const index = this.pool.filter((t): t is MG => !isCon(t) && t !== sign && !BIG_OPS.includes(t.c) && t.size < this.share() * sign.size && centreX(t) <= sign.box[0] + 0.5 * (sign.box[2] - sign.box[0])
      && t.box[0] >= sign.box[0] - 0.6 * sign.size && t.y <= Math.max((sign.box[1] + sign.box[3]) / 2 + 0.1 * sign.size, sign.box[1] + HOOK * (sign.box[3] - sign.box[1])) && t.y >= sign.box[1] - 0.2 * sign.size
      && !this.ctx.bars.some((b) => overSpan(t, b.x0, b.x1) && t.y < b.top && b.bottom <= sign.box[1] + BAR_TOUCH));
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
        // a power as large as its letter, raised as high, over the bar: 2017 Higher scheme Q10's x²/2
        const full = (h: Item) => !isCon(g) && isDigit(g.c) && g.y < h.y - FULL_POWER * h.size && g.box[2] <= bar.x1;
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
        // N5 Applications 2025 scheme Q5's "4/3, this should be"
        if (has.has(g) || g.size >= this.share() * big || !(hi - 0.2 * big <= g.box[0] && g.box[0] <= hi + 0.3 * big) || (!isCon(g) && (STOPS.includes(g.c) || (!!g.drawn && g.c === "|")))) continue;
        // the middle of another's run: old AH 2011 scheme Q7's e^{sin x} under dy/dx
        if (this.pool.some((h) => h !== g && !has.has(h) && !isCon(h) && Math.abs(h.y - g.y) < BASELINE && Math.abs(g.box[0] - h.box[2]) <= 0.15 * g.size)) continue;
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
    // a construct's row its own glyphs' baseline, not the line it homes to: a root under a small bar on the note's
    // line, 2017 AH scheme Q6
    const ys = part.map((t) => {
      if (!isCon(t)) return t.y;
      const own = sized([...conGlyphs(t)]);
      return own.length ? median(own.map((g) => g.y)) : t.y;
    });
    const row = this.pool.filter((t) => ys.some((y) => Math.abs(t.y - y) < 0.05) && ours(t) && !BRACKET_PIECES.includes(ch(t)) && !ENDS.includes(ch(t)) && !BIG_OPS.includes(ch(t))
      // a big operator ends it too: old 2013 AH scheme Q6's "∫ (⅓ du)/u", the ⅓'s 3 on its line
      && !(t.kind === "g" && this.marks.has(t)))
      .sort((a, b) => a.box[0] - b.box[0]);
    let lo = Math.min(...part.map((t) => t.box[0])), hi = Math.max(...part.map((t) => t.box[2]));
    // em: a word space, as wide as the line's own: a justified line's 0.67 em in AH Physics 2017 MS Q9's "interfere (to
    // create", no numerator
    const gaps: number[] = [];
    for (let i = 1; i < row.length; i++) {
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
      if (gap && this.pool.some((g) => !isCon(g) && !BRACKET_PIECES.includes(g.c) && !BRACKETS.includes(g.c) && gap[0]! <= centreX(g) && centreX(g) <= gap[1]!
          && g.box[3] <= bar.y + 1.0 && lines.some((y) => Math.abs(g.y - y) <= 0.1 * g.size))) return true;
    }
    return false;
  }

  /** the line under it stops inside a word: the word's next letter stands against its last on their baseline, the bar an underline over the next line
   *  ("nucl" of "nucleotides", Higher Human Biology 2017 scheme Q12 A), since a denominator is whole (its scripts may run past the bar) */
  private cutsWord(below: readonly Item[]): boolean {
    const last = below.filter((t): t is MG => !isCon(t) && t.k >= 0 && t.lv === 0).reduce<MG | null>((a, t) => (!a || t.box[2] > a.box[2] ? t : a), null);
    if (!last || !isAlpha(last.c)) return false;
    const pg = this.ctx.sh.pg, ln = pg.lines(), g = pg.glyphs, l = ln.line[last.k]!, on = ln.order.subarray(ln.start[l]!, ln.start[l + 1]!), next = on[on.indexOf(last.k) + 1];
    return next !== undefined && isAlpha(g.c[next]!) && Math.abs(g.y[next]! - last.y) < BAR_TOUCH && g.a0[next]! - g.a1[last.k]! < WORD_SPACE * last.size;
  }

  /** a level rule between the bar and a part, running past both the bar's ends: a table's rule between two cells, the
   *  bar an underline in the cell over it, the part the next row's (N5 Applications 2026 MS Q6's bold underlined 29·9
   *  read over the 24·4 under it); a nested fraction's bar or an overline stands within the bar's ends */
  private celled(bar: Bar, above: readonly Item[], below: readonly Item[]): boolean {
    const ds = this.ctx.sh.pg.drawings, foot = Math.max(...above.map((t) => inkOf(t)[3])), head = Math.min(...below.map((t) => inkOf(t)[1]));
    for (let d = 0; d < ds.n; d++) {
      if (ds.kind[d] !== DrawKind.H || bar.drawings.includes(d) || ds.box[4 * d]! > bar.x0 - 0.5 || ds.box[4 * d + 2]! < bar.x1 + 0.5) continue;
      const y = (ds.box[4 * d + 1]! + ds.box[4 * d + 3]!) / 2;
      if ((bar.bottom < y && y < head) || (foot < y && y < bar.top)) return true;
    }
    return false;
  }

  /** the row under the bar runs on past its end over a sign on its own baseline: working under a rule, no denominator (a long division's
   *  2016 Higher scheme Q3 "2x³ + 2x²" over "−11x² + 3x"; a fraction's sign stands on its axis) */
  private runsPast(bar: Bar, below: readonly Item[], own: (t: Item) => boolean): boolean {
    const part = below.filter((t): t is MG => !isCon(t) && t.lv === 0);
    return part.length > 0 && this.pool.some((t) => {
      if (isCon(t) || below.includes(t) || !own(t) || !SIGNS_RUN.includes(t.c) || t.box[0] < bar.x1 - 0.5 || !part.some((g) => Math.abs(t.y - g.y) < BASELINE)) return false;
      // the part's, or its last power, past the bar's end
      const held = (h: MG) => part.includes(h) || (h.lv !== 0 && part.some((g) => startsAfter(h, g)));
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
    if (this.pool.some((t) => !isCon(t) && isAlnum(t.c) && Math.abs(t.y - line) < 0.5 && bar.x0 <= centreX(t) && centreX(t) <= bar.x1
        && inkOf(t)[1] < bar.top && inkOf(t)[3] > bar.bottom + 0.2)) return true;
    const [u0, u1] = [Math.min(...up.map((g) => g.box[0])), Math.max(...up.map((g) => g.box[2]))];
    const [d0, d1] = [Math.min(...down.map((g) => g.box[0])), Math.max(...down.map((g) => g.box[2]))];
    // a row beside the bar, its axis: Word's fraction in a line, "d = 0·945/1·38", revised Higher Chemistry 2012 Q10
    const inLine = this.pool.some((t) => !above.includes(t) && !below.includes(t) && (bar.x0 - t.box[2] >= 0 || t.box[0] - bar.x1 >= 0)
      && Math.min(Math.abs(bar.x0 - t.box[2]), Math.abs(t.box[0] - bar.x1)) <= 1.5 * em && t.y >= bar.y - 0.1 * em && t.y <= bar.y + 0.6 * em);
    if (!inLine && Math.abs(u0 - bar.x0) <= EXACT * em && Math.abs(bar.x1 - u1) <= EXACT * em && Math.abs(d0 - bar.x0) <= EXACT / 3 * em
        && bar.x1 - d1 > SHORT * em) return true;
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
    // a mark's brackets, though stretched, are the text's: 2024 scheme Q1's "(1)"
    const glyphs = this.pool.filter((t): t is MG => !isCon(t) && !this.marks.has(t as MG));
    const out: Delim[] = [];
    for (const st of stacks(glyphs.filter((g) => g.c in BRACKET))) out.push(delim(st));
    const others = glyphs.filter((g) => !BRACKETS.includes(g.c)), sy = others.length ? median(others.map((g) => g.sy ?? 1)) : 1;
    for (const g of glyphs) if (!(g.c in BRACKET) && (tallGlyph(g) || stretchedGlyph(g, sy))) out.push(delim([g]));
    // a determinant's bars, drawn
    for (const g of glyphs) if (g.drawn && g.c === "|" && g.box[3] - g.box[1] >= TALL_BAR * g.size) out.push(delim([g]));
    return out.sort((a, b) => a.box[0] - b.box[0]);
  }

  private fence(left: Delim, right: Delim | null): Con | null {
    const ctx = this.ctx, mine = [...left.glyphs, ...(right?.glyphs ?? [])];
    if (!mine.every((g) => this.alive(g))) return null;
    const top = left.box[1], bot = left.box[3], xr = right ? right.box[0] : left.box[2];
    const within = (t: Item) => !mine.includes(t as MG) && left.box[2] - 0.5 <= centreX(t) && centreX(t) <= (right ? right.box[2] : xr)
      // a small fraction may rise past its top, an exponent inside: 2016 Mechanics scheme Q7's t^{3/2}
      && ((top - 1 <= centreY(t) && centreY(t) <= bot + 1) || (!!right && isCon(t) && t.small && t.box[3] > top && t.box[1] < bot))
      && !(t.kind === "g" && t.c in BRACKET);
    const mid = this.pool.filter(within), ys = mid.filter(alnum).map((t) => t.y), oneLine = ys.length > 0 && Math.max(...ys) - Math.min(...ys) <= MATRIX_ROW * Math.max(...mid.map((t) => t.size));
    // a conditional's bar, P(L | CB), AH Statistics 2019 scheme Q2; in rows it is an augmented matrix's separator
    if (right && oneLine) for (const b of [...ctx.lone].filter(within)) { mid.push(b); ctx.lone.delete(b); }
    const seps: number[] = [];
    // an augmented matrix's separator: upright rules down half its height or more, one stroke or one a row: 2016 AH
    // scheme Q4's
    if (right) {
      const down = new Map<number, number>();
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
    // entries all small fractions: they are its rows, old 2010 AH scheme Q4's rotation matrix
    const large = (t: Item) => (isCon(t) ? !t.small || smallCons : t.size >= this.share() * top && !BIG_OPS.includes(t.c));
    // and one with no full-size row at its height: old Higher 2009 scheme Q7's vector, 3√3/2 over 0
    const full = (t: Item) => large(t) || (isCon(t) && !mid.some((h) => large(h) && h.box[1] < t.box[3] && t.box[1] < h.box[3]));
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
    // a gap of a sign's own no column's
    for (let k = spans.length - 2; k >= 0; k--) if (byRow.some((items) => joinsCells(items, spans[k]![1], spans[k + 1]![0]))) spans.splice(k, 2, [spans[k]![0], spans[k + 1]![1]]);
    if (between || spans.length < 2 && !seps.length) return { k: "fence", open: left, close: right, body: this.row(byRow[0]!), rows: byRow.slice(1).map((r) => this.row(r)) };
    const cells = byRow.map((items) => spans.map(([a, b]) => this.row(items.filter((t) => a <= t.box[0] && t.box[0] <= b))));
    const sepCols = seps.length ? spans.slice(1).map((s, k) => seps.filter((d) => { const b = this.ctx.sh.box(d); return spans[k]![1] - 0.5 <= (b[0] + b[2]) / 2 && (b[0] + b[2]) / 2 <= s[0] + 0.5; }).length ? k + 1 : -1).filter((k) => k > 0) : [];
    return { k: "matrix", open: left, close: right, cells, seps: sepCols };
  }

  // ── big operators with limits ──

  private limited(op: MG): Con | null {
    if (!this.alive(op)) return null;
    // full size: the text's; old AH 2013 scheme Q9's ∑ is set barely larger
    const em = op.size / DISPLAY, text = Math.max(em, this.ctx.size), found = limitsOf(op, this.pool, em);
    const large = (side: Item[]) => side.some((h) => h.size >= this.share() * text), run = this.linesRun(op.ink, Math.min(this.share() * text, FULL * this.besideSign(op)));
    const limit = (side: Item[]) => (large(side) || run(side) ? [] : side);
    const centred = { upper: limit(found.upper), lower: limit(found.lower) }, beside = !centred.upper.length && !centred.lower.length;
    const sides = beside ? sideLimits(op.ink, this.pool.filter((t) => t !== op), text, this.unbarred()) : centred;
    const lim = { upper: run(sides.upper) ? [] : sides.upper, lower: run(sides.lower) ? [] : sides.lower }, all = [...lim.upper, ...lim.lower];
    if (!all.length) return null;
    return this.finish({ k: "bigop", op, height: op.ink[3] - op.ink[1], ...this.limits(lim), ...(beside ? { side: true as const } : {}) }, [op, ...all], [], null);
  }

  /** a glyph as large as the parts printed through a bar within its length, CROSSING of its height clear on each side: the bar
   *  is no fraction's (a scale's tick through its own number); a numerator sitting on it, a descender, a denominator's power
   *  reaching up through it (2026 Higher Q2's 7/x²) are none */
  private crossed(bar: Bar, parts: readonly Item[]): boolean {
    const top = Math.max(...parts.map((t) => t.size)), { x0, x1 } = bar;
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
    // an extender within the stack's span is its own, however far its font box overlaps the top's: 2025's ⎮ 8.3 pt into
    // its ⌠
    const foot = st[st.length - 1]!;
    for (const h of this.pool)
      if (!isCon(h) && h.c === "⎮" && !st.includes(h) && Math.abs(h.box[0] - g.box[0]) < 1.5 && h.box[1] >= g.box[1] - 0.5 && h.box[3] <= foot.box[3] + 0.5) st.splice(st.length - 1, 0, h);
    const box: Box = [Math.min(...st.map((h) => h.box[0])), st[0]!.box[1], Math.max(...st.map((h) => h.box[2])), st[st.length - 1]!.box[3]];
    // as one ∫ at MathType's 1.5 em
    const op: MG = { ...g, c: "∫", size: DISPLAY * g.size, y: st[st.length - 1]!.y, a0: box[0], a1: box[2], box, ink: box, k: g.k };
    const rest = this.pool.filter((t) => !st.includes(t as MG)), text = Math.max(g.size, this.ctx.size), run = this.linesRun(box, this.share() * text);
    const limit = (side: Item[]) => (side.some((h) => h.size >= this.share() * text) ? [] : side);
    // a side holding full-size type is a line's, over or under it, no limit: 2026 AH scheme Q6's next line's "− 1/30"
    // 2.8 pt under its foot
    const centred = limitsOf(op, rest, g.size);
    let lim = { upper: limit(centred.upper), lower: limit(centred.lower) };
    const beside = !lim.upper.length && !lim.lower.length;
    if (beside) { const sides = sideLimits(box, rest, g.size, this.unbarred()); lim = { upper: run(sides.upper) ? [] : sides.upper, lower: run(sides.lower) ? [] : sides.lower }; }
    const all = [...lim.upper, ...lim.lower];
    return this.finish({ k: "bigop", op: { ...op, drawn: [], acc: undefined }, pieces: true, height: box[3] - box[1], ...this.limits(lim), ...(beside && all.length ? { side: true as const } : {}) },
      [...st, ...all], [], (box[1] + box[3]) / 2, false, st);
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
      // an arrow is no label: 2018 Higher scheme Q2's in two lines
      const near = this.pool.filter((t) => !run.includes(t as MG) && x0 <= centreX(t) && centreX(t) <= x1 && 0.3 * sz < side * (t.y - h.y) && side * (t.y - h.y) < ARROW_LABEL * sz && !this.stepNumber(t) && !ARROW_HEADS.includes(ch(t))
        // none across a bar: a denominator's vector under a numerator, old Higher Mathematics 2011 MS's OB/|OB|
        && !this.ctx.bars.some((b) => b.x0 <= centreX(t) && centreX(t) <= b.x1 && Math.min(t.y, h.y) < b.y && b.y < Math.max(t.y, h.y)));
      if (!near.length) continue;
      let first = near[0]!;
      for (const t of near) if (Math.abs(t.y - h.y) < Math.abs(first.y - h.y)) first = t;
      const row = this.pool.filter((t) => Math.abs(t.y - first.y) < 0.5), at = near.filter((t) => Math.abs(t.y - first.y) < 0.5);
      // a row of powers under the arrow, whatever their bases: N5 Applications 2024 scheme Q4's 11.4…²; a row of
      // subscripts is a label's, 2016 Higher Physics Q10's "decay". What stands over it, not its line's powers beside
      // it: old AH Mathematics 2015 scheme Q10's "goes to" over e⁴ˣ → 2e⁸ − 2
      if (at.some((g) => scripted(g, this.pool) || (!isCon(g) && g.lv * side > 0))) continue;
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
    con.onBody = true;
    return con;
  }

  // ── making ──

  private row(items: readonly Item[]): Row { return rowOf(items, this.ctx); }

  private root(sign: MG, bar: number[], body: readonly Item[], index: readonly Item[]): MathNode {
    return { k: "sqrt", sign, bar, body: this.row(body), ...(index.length ? { index: this.row(index) } : {}) };
  }

  /** a big operator's limits as its node holds them */
  private limits(lim: { upper: readonly Item[]; lower: readonly Item[] }): { upper?: Row; lower?: Row } {
    return { ...(lim.upper.length ? { upper: this.row(lim.upper) } : {}), ...(lim.lower.length ? { lower: this.row(lim.lower) } : {}) };
  }

  private finish(node: MathNode, items: Item[], drawings: number[], axis: number | null, small = false, extra: MG[] = [], bars: [number, number][] = []): Con {
    const taken = [...new Set([...items, ...extra])];
    // a root or a case fraction as a script: Mechanics 2026 scheme Q15's […]^{√6}, old Higher 2014 scheme Q5's (3x +
    // 4)^{−³⁄₂}
    if (node.k === "sqrt" || node.k === "case") small = Math.max(...items.filter((t) => isCon(t) || t.c !== "/").map((t) => t.size)) < this.scriptCut();
    const con = makeCon(node, taken, [...new Set(drawings)], axis, this.ctx, this.pool.filter((t) => !taken.includes(t)), small, bars);
    this.take(taken, con);
    return con;
  }
}

/** a row of a matrix bridges the gap from x0 to x1 with a binary sign: as much room after the sign as before it, so one cell's, a gap down
 *  every row or not (old AH 2011 scheme Q4's "3α + 2β", old 2007 Q5's "x + 3"; old AH 2015 Q5's "0 −1 −1" hugs its 1s, its columns' gaps as wide) */
function joinsCells(items: readonly Item[], x0: number, x1: number): boolean {
  const row = [...items].sort((a, b) => a.box[0] - b.box[0]), sign = (t: Item | undefined) => !!t && !isCon(t) && "+−-–".includes(t.c);
  const k = row.findIndex((t, i) => t.box[2] <= x0 + 0.5 && !!row[i + 1] && row[i + 1]!.box[0] >= x1 - 0.5);
  if (k < 0) return false;
  const l = row[k]!, r = row[k + 1]!, gap = r.box[0] - l.box[2], before = row[k - 1], after = row[k + 2];
  return (sign(r) && !!after && after.box[0] - r.box[2] >= BINARY * gap) || (sign(l) && !!before && l.box[0] - before.box[2] >= BINARY * gap);
}

const rowY = (row: readonly Item[]) => row[0]!.y;

/** what is under a bar: its first line (by its letters and digits, not a raised point; full-size by what stands right
 *  under the bar, UNDER_BAR em of it: a small fraction's "dx" is no script of the next line's "2x", old AH 2011 scheme
 *  Q3), what is set into it (scripts) and what reaches well into what is taken (a tall bracket, the lines it holds: N5
 *  2023 Q10's "1/((2.0 × 10⁻⁴)/9)") */
function firstLine(share: number, below: Item[], bottom: number): Item[] {
  if (!below.length) return below;
  const scriptOfBelow = (t: Item) => !isCon(t) && t.lv !== 0 && below.some((h) => !isCon(h) && h.line === t.line && h.lv === 0);
  const under = below.filter((t) => !scriptOfBelow(t) && inkOf(t)[1] - bottom <= UNDER_BAR * t.size);
  const top = Math.max(...(under.length ? under : below).map((t) => t.size)), full = below.filter((t) => alnum(t) && t.size >= share * top);
  const use = full.length ? full : below, first = Math.min(...use.map((t) => t.y));
  const foot = Math.max(...use.filter((t) => Math.abs(t.y - first) <= 0.2 * t.size).map((t) => t.box[3]));
  const kept = new Set(below.filter((t) => centreY(t) < foot));
  // the next line's bracket, no tall one: Higher 2015 P1 Q12's ∫'s 3π/4 over its "("
  const larger = (t: Item) => !isCon(t) && BRACKETS.includes(t.c) && !tallGlyph(t) && [...kept].every((h) => h.size < share * t.size);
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
    // text/rows' scripts
    && ((SUP[0] * b.size <= b.y - g.y && b.y - g.y <= SUP[1] * b.size) || (SUB[0] * b.size <= g.y - b.y && g.y - b.y <= SUB[1] * b.size)));
}
