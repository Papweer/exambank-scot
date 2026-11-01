// A region's formulas (docs/converter/4_formulas.md, "Reading a region"): which of its glyphs and
// constructs are maths, each formula's extent along its line, its record and its tree.
//   readFormulas(input) -> { formulas, drawn }: the formulas of one piece region, read from its glyphs and drawings
//   nobody has yet (tables have their rules); drawn: the characters read from its drawings
// A formula is maths only: glyphs in a maths face (italic, or a face only formulas use), constructs, variables (an
// italic run of the text face that is one letter inside upright text, or a formula of letters and digits joined by
// = + − × / ( )), stacked scripts (²³⁸₉₂U). A maths face's upright glyphs make a formula two or more together
// (MathType's "3.00 × 10⁸"); one alone (a unit's Ω) is text. Text-face digits and operators, and Symbol's characters,
// join a formula only between two of its glyphs: "where v = 3·0 m s⁻¹" makes only v maths. Each formula's span grows
// along its line over formula glyphs and what lies between them (MathType's spacing, a typed space of its own), then
// back left over what is set against it, and closes the brackets it opened (a bracket it cannot close is the text's).

import { isAlnum, isAlpha, isDigit, isLower, isSpace, isUpper, MIRRORED } from "../core/chars.ts";
import type { Box } from "../core/geom.ts";
import { hasChar } from "../core/site.ts";
import { median } from "../core/stats.ts";
import { bodySize, type DocMeasures } from "../measures/document.ts";
import { FAMILIES, type Family, type Role } from "../pdf/faces.ts";
import type { FontInfo, PageModel } from "../pdf/page.ts";
import { BRACKET_PIECES, LOOKALIKES, STEP, TWINS } from "../pdf/symbols.ts";

import { Builder, conDrawings, conGlyphs, marks, stretchedGlyph, tallGlyph, type BuildCtx } from "./constructs.ts";
import { HOME, homeOf } from "./axis.ts";
import { accents, cancels, drawnCharacters, Shapes } from "./drawn.ts";
import { NUMBER } from "./latex.ts";
import { bars } from "./rules.ts";
import { DISPLAY, levelSubscripts, markSpaces, NEAR_BASE, RAISED, rowOf, scriptShare, sized } from "./rows.ts";
import { APART, BASELINE, BIG_OPS, NEAR, PRESCRIPT, SCRIPT_SIZE, SUB, SUP, TIE } from "../text/rows.ts";
import { accentOf, FUNCTIONS, isCon, SIGNS_SPACED, type Con, type Item, type MG, type Row } from "./tree.ts";

export const OPERATOR_ROOM = 0.35;  // em more a formula may leave beside an operator than the widest word space
export const TOUCH = 0.15;          // em: glyphs this close are set against each other
const FUNCTION_ROOM = 0.3;          // em: a scripted function name stands this close before what it takes (a thin space)
const FENCES = ["fence", "delim", "matrix"];   // the constructs of tall brackets
const WORDS_TOO = new Set(["min", "max"]);   // function names that are words or units in the text ("l⁻¹ min⁻¹": old Higher
                                    // Chemistry 2014 Q7): never taken in a formula's stride or with their scripts
const STACK_TOUCH = 0.25;           // em: a base stands this close beside a stack of scripts
const WORD_TOUCH = 0.2;             // em: and what follows it this close, its word's next letter
const GREEK_RUN = 3;                // letters: an italic run this short with a Greek letter in it is maths
const TINY = 0.8;                   // of the text's script size: a case fraction's digits this small are of a line set smaller than the text
                                    // (old Higher 2008 scheme Q7's 58⅔ at 4.2 pt in a 7.3 pt table): their own size sets it
export const CASE = 0.85;           // of the text's size: a fraction of numbers set no larger is a case fraction (Higher
                                    // Chemistry 2015's ½ at 0.82, the other papers' at 0.63)
const OP_NEAR = 0.5;                // em of a big operator: the item after it starts this close
const STACKED_SUB = 0.8;            // em: a subscript under a superscript stands this far under its base's baseline at most
const SAME_BASE = 0.1;              // em: lines whose baselines lie this close are one row where a construct joins them
const QUOTES = "“”‘";               // double quotation marks and an opening single one: the text's (a ’ may be a prime)
const OPENING = "([", CLOSING = ")]";
const OPERATORS = "=+−-–×÷/()[]·∙⋅.,:<>≤≥≈±∝→←⇒…";   // (Word's maths types a minus as an en dash: old Higher 2013 scheme Q24's "V₂ – V₁")
const ARROWS = "→←↔⇒⇐⇔⎯";
const FORMULA = /^[\p{L}\p{N}_α-ωΑ-Ω]+([=+−\-×/()]+[\p{L}\p{N}_α-ωΑ-Ω()]*)+$/u;
const MATHS_ONLY: readonly Family[] = ["word-maths", "maths-extra", "greek", "mathtype"];   // a glyph in these is maths even upright

export interface ReadInput {
  pg: PageModel;
  glyphs: readonly number[];        // the region's glyphs nobody has (spaces too)
  drawings: readonly number[];      // and its drawings
  fonts: readonly FontInfo[];
  body: Family | null;              // the document's body face
  codeFaces: readonly Family[];     // the course's faces for code (never maths)
  size: number;                     // the text's size
  widest: number;                   // the document's widest word space (em)
  ss: number;                       // its script share
  number: number;                   // the house digits' share of the maths size (glyphs.json)
  dirs?: readonly number[];         // the document's glyph directions (DocModel.dirs): a mirrored bracket is read as its mirror
  hasChar(c: string): boolean;      // sqa-font has it (one it lacks, in Symbol, is maths)
}

/** what the reader needs of a region's document */
export type MathsCtx = Omit<ReadInput, "pg" | "glyphs" | "drawings">;

/** a document's body face, size, widest word space and script share, as the reader takes them */
export function mathsContext(m: DocMeasures, fonts: ReadInput["fonts"], codeFaces: readonly Family[], dirs?: readonly number[]): MathsCtx {
  return { fonts, body: m.profile.body.family, codeFaces, size: bodySize(m), widest: m.text.widest, ss: m.text.sup.size ?? 0.67, number: NUMBER, hasChar, ...(dirs ? { dirs } : {}) };
}

export interface FormulaRead {
  items: Item[];                    // its line's members: glyphs and constructs
  glyphs: MG[];                     // every glyph it holds (constructs' and accents' too)
  drawings: number[];               // every drawing it takes
  box: Box; baseline: number; size: number;
  a0: number; a1: number;           // its extent along its line
  line: number;                     // its page line (−1: a line of its own)
  tree: Row;
  text: string;                     // its characters in order, as read
  outline: boolean;                 // a character drawn as an outline lies inside it (not in its glyphs)
}

/** a family's role in a document: Times is the old schemes' text, a course's code face never maths */
export function roleIn(f: Family, body: Family | null, codeFaces: readonly Family[]): Role {
  const r = FAMILIES[f].role;
  return r === "maths" && (f === body || codeFaces.includes(f)) ? "text" : r;
}

export function glyphOf(pg: PageModel, k: number, fonts: readonly FontInfo[], body: Family | null, codeFaces: readonly Family[]): MG {
  const g = pg.glyphs, ln = pg.lines(), f = fonts[g.font[k]!]!, objects = pg.objects();
  const box: Box = [g.box[4 * k]!, g.box[4 * k + 1]!, g.box[4 * k + 2]!, g.box[4 * k + 3]!];
  const ink: Box = Number.isNaN(g.ink[4 * k]!) ? box : [g.ink[4 * k]!, g.ink[4 * k + 1]!, g.ink[4 * k + 2]!, g.ink[4 * k + 3]!];
  return { kind: "g", k, c: ln.c.get(k) ?? g.c[k]!, size: g.size[k]!, x: g.x[k]!, y: ln.y[k]!, a0: g.a0[k]!, a1: g.a1[k]!, box, ink, b: !!g.bold[k], it: !!g.italic[k] || !!g.slant[k],
    family: f.family, role: roleIn(f.family, body, codeFaces), font: g.font[k]!, dir: g.dir[k]!, lv: ln.lv[k]!, line: ln.line[k]!, ...(g.color[k] ? { color: g.color[k] } : {}), ...(g.ring[k]! >= 0 ? { ring: g.ring[k]! } : {}),
    ...(Math.abs(g.sy[k]! - 1) > 0.01 ? { sy: g.sy[k]! } : {}), ...(objects[k]! >= 0 ? { obj: objects[k]! } : {}) };
}

type Kind = "seed" | "maths" | "between" | "name" | "object" | null;   // (name: a function name's letters, joining only between, spaced as
                                    //  an operator is: functionWords; object: joins a formula at either end, of its equation object, and
                                    //  makes none: inObjects)
const ch = (t: Item) => (isCon(t) ? "￼" : t.c);
const sp = (t: Item) => !isCon(t) && isSpace(t.c);
const lvOf = (t: Item) => (isCon(t) ? 0 : t.lv);
const along = (t: Item): [number, number] => (isCon(t) ? [t.box[0], t.box[2]] : [t.a0, t.a1]);

export const TWIN_GAP = 0.1;        // em: a Greek capital this near a Latin letter on its line is a letter of its Latin word

/** a Greek capital that looks Latin set against a Latin letter on its line is the Latin one (a nuclide's "Np", its N
 *  Symbol's: Higher Physics 2025 Q6), as the text step reads one in a Latin word */
function latinTwins(gs: MG[]): MG[] {
  return gs.map((g) => {
    const t = TWINS[g.c];
    if (!t) return g;
    const latin = gs.some((h) => h !== g && /^[A-Za-z]$/.test(h.c) && h.dir === g.dir && h.lv === g.lv && Math.abs(h.y - g.y) < 0.1 * g.size
      && Math.abs(h.size - g.size) < 0.2 * g.size && Math.max(h.box[0] - g.box[2], g.box[0] - h.box[2]) < TWIN_GAP * g.size);
    return latin ? { ...g, c: t } : g;
  });
}

/** a bracket set with its x axis reversed, not turned (its ink over its baseline): old Higher Biology 2009 Q15's and
 *  2010 Q1's choices of words close their brace with a mirrored "{", stretched as the opening one is */
function mirrored(pg: PageModel, k: number, dirs: readonly number[] | undefined): boolean {
  const g = pg.glyphs, d = g.dir[k]!;
  return !!d && !!dirs && dirs[2 * d]! < -0.99 && Math.abs(dirs[2 * d + 1]!) < 0.01 && MIRRORED[g.c[k]!] !== undefined
    && (g.ink[4 * k + 1]! + g.ink[4 * k + 3]!) / 2 < g.y[k]!;
}
/** a mirrored bracket as its mirror, level: its box across its ink's height (its stretch: the box of a mirrored glyph is
 *  one em, as its matrix's y scale is not in it) */
const level = (m: MG): MG => ({ ...m, c: MIRRORED[m.c]!, dir: 0, x: m.box[0], a0: m.box[0], a1: m.box[2], box: [m.box[0], m.ink[1], m.box[2], m.ink[3]] });

/** an examiner's mark on a response, no formula's part wherever it falls: a tick or a cross (over a matrix's bracket, old
 *  Higher 2010 scheme Q21), a wavy line of slashes or tildes in colour (under a denominator, 2017 Higher scheme Q9; 2015's) */
export const examinerMark = (c: string, color: number | undefined) => "✓✗".includes(LOOKALIKES[c] ?? c) || (!!color && "/\\~".includes(c));
const examiners = (g: MG) => examinerMark(g.c, g.color);

export function readFormulas(input: ReadInput): { formulas: FormulaRead[]; drawn: MG[]; cons: Con[] } {
  const { pg, fonts, body, codeFaces } = input;
  let glyphs = latinTwins(input.glyphs.filter((k) => pg.glyphs.dir[k] === 0 || mirrored(pg, k, input.dirs))
    .map((k) => { const m = glyphOf(pg, k, fonts, body, codeFaces); return m.dir ? level(m) : m; }));   // (level glyphs only, a mirrored
                                                           //  bracket as its mirror: a turned label stays text and keeps its turn,
                                                           //  its scripts read on its own baseline; a formula is set level)
  glyphs = accents(glyphs);                                // (an accented glyph is maths: kinds)
  const read = new Set<number>();                          // (the drawings a glyph was read from are that glyph: never a root's
  for (const k of input.glyphs) {                          //  sign, a slash, a bar; 2019 AH Q1's outlined 5 read as a √; but a
    if (pg.glyphs.c[k] === "√") continue;                  //  √'s, which may hold its vinculum)
    if (pg.glyphs.outline[k]! >= 0) read.add(pg.glyphs.outline[k]!);
    for (const d of pg.glyphs.parts?.get(k) ?? []) read.add(d);
  }
  const drawings = read.size ? input.drawings.filter((d) => !read.has(d)) : input.drawings;
  const sh0 = new Shapes(pg, drawings);
  const struck = cancels(glyphs, sh0);                     // (and a struck one)
  glyphs = glyphs.map((g) => (struck.has(g) ? { ...g, cancel: struck.get(g)! } : g));
  const strokes = new Set(struck.values()), rest = drawings.filter((d) => !strokes.has(d));   // (a cancel's stroke is no slash)
  const sh = new Shapes(pg, rest);
  const horiz = glyphs.filter((g) => g.dir === 0 && !isSpace(g.c));
  const { drawn, lone } = drawnCharacters(horiz, sh, input.ss);
  const pics = new Set(input.glyphs.flatMap((k) => { const p = pg.glyphs.pics?.get(k); return p === undefined ? [] : [p]; }));   // (pictures read: their bars)
  const ctx: BuildCtx = { sh, bars: bars(pg, rest, sh, pics), size: input.size, widest: input.widest, ss: input.ss, lone: new Set(lone) };
  const byLine = new Map<number, MG[]>();                  // (typed spaces on every page line, before the Builder drops the
  for (const g of glyphs) (byLine.get(g.line) ?? byLine.set(g.line, []).get(g.line)!).push(g);   //  space glyphs: a fraction's
  for (const ln of byLine.values()) markSpaces(ln);        //  parts keep their word spaces, Higher Chemistry 2019 Q4's "mass of")
  const builder = new Builder([...glyphs.filter((g) => !examiners(g)), ...drawn], ctx), top = builder.build();
  const consumed = new Set<MG>(top.flatMap((c) => [...conGlyphs(c)]));
  const restGlyphs = [...glyphs, ...drawn].filter((g) => !consumed.has(g));
  homeless(top, restGlyphs, ctx);
  const out: FormulaRead[] = [];
  for (const line of linesOf(restGlyphs, top)) out.push(...extent(line, input));
  return { formulas: out, drawn, cons: top };
}

/** a construct with no row beside it takes the row of a construct set against it (MathType's tall ∫ in pieces before
 *  "1/(12 − V) dV = ∫ k dt": 2019 AH scheme Q13) */
function homeless(cons: readonly Con[], rest: readonly MG[], ctx: BuildCtx): void {
  for (const p of cons) {                             // (a row a construct homed on that a wider one took after: 2023 Higher scheme Q1's x^{5/3},
    if (p.line >= 0 && !rest.some((g) => g.line === p.line) && !cons.some((q) => q !== p && q.line === p.line))   //  its exponent on the "10" over the next bar; AH Physics 2016 scheme Q13's fraction on the powers of the denominator beside it)
      [p.y, p.line] = homeOf(p, [...conGlyphs(p)], rest, ctx, true);
    if (p.line >= 0) continue;
    const off = (t: Item) => Math.max(0, t.box[0] - p.box[2], p.box[0] - t.box[2]);
    const gap = (q: Con) => Math.min(off(q), ...rest.filter((g) => g.line === q.line && !sp(g)).map(off));   // (its row by its axis, as axis.ts homes it; to what stands on that line,
                                                      //  not past a power of the construct: 2023 AH scheme Q5's (3x)^{8−r}(−2/x²)^r, 3 pt off its power, 14 off its bracket)
    const em = (q: Con) => Math.max(p.size, q.size);   // (the larger's: a fraction of scripts by its binomial, old AH 2014 scheme Q2)
    const by = cons.filter((q) => q !== p && q.line >= 0 && p.axis + HOME[0] * em(q) <= q.y && q.y <= p.axis + HOME[1] * em(q) && gap(q) <= (ctx.widest + 0.5) * em(q));
    if (!by.length) continue;
    let best = by[0]!;
    for (const q of by) if (gap(q) < gap(best)) best = q;
    p.y = best.y; p.line = best.line;
  }
}

/** the region's lines for the formula pass: its page lines' glyphs nobody else has, each construct on the line of the
 *  row it sits in (one of its own where none), each drawn character on the line whose glyphs share its baseline */
function linesOf(glyphs: readonly MG[], cons: readonly Con[]): Item[][] {
  const byLine = new Map<number, Item[]>(), alone: Item[][] = [];
  for (const g of glyphs) if (g.line >= 0) (byLine.get(g.line) ?? byLine.set(g.line, []).get(g.line)!).push(g);
  const place = (t: Item, line: number) => {
    if (line >= 0) { (byLine.get(line) ?? byLine.set(line, []).get(line)!).push(t); return; }
    const near = glyphs.filter((g) => g.line >= 0 && Math.abs(g.y - t.y) <= BASELINE && Math.min(Math.abs(g.box[0] - t.box[2]), Math.abs(g.box[2] - t.box[0])) <= 3 * t.size);
    if (near.length) {                                // (a drawn character on a glyph's row is at its level: a slash on its
      let best = near[0]!;                            //  "½"'s 2, a subscript's row, stacks with the 1)
      for (const g of near) if (Math.abs(g.y - t.y) < Math.abs(best.y - t.y)) best = g;
      if (!isCon(t)) t.lv = best.lv;
      byLine.get(best.line)!.push(t);
      return;
    }
    const own = alone.find((l) => Math.abs(l[0]!.y - t.y) <= 0.5);
    if (own) own.push(t); else alone.push([t]);
  };
  for (const c of cons) place(c, c.line);
  for (const g of glyphs) if (g.line < 0 && g.k < 0) place(g, -1);   // (drawn characters; a space the rows dropped as lying
                                                                        //  on a letter stays out: "0 ·11", its space over the 0)
  const lines = operatorsJoined(reattached([...[...byLine.entries()].sort((a, b) => a[0] - b[0]).map(([, l]) => l), ...alone]));
  return bridged(lines).map((l) => l.map((t, i) => ({ t, i })).sort((a, b) => along(a.t)[0] - along(b.t)[0] || a.i - b.i).map((e) => e.t));
}

/** a big operator alone on a line (set larger and lower than its row: old AH Physics 2012 scheme Q2's "∫ dv/dt dt")
 *  joined to the line it stands against: the one whose items start nearest after it, within OP_NEAR em, on a baseline
 *  its sign's height spans */
function operatorsJoined(lines: Item[][]): Item[][] {
  const out = lines.map((l) => [...l]);
  for (const l of out) {
    const printed = l.filter((t) => !sp(t)), op = printed[0];   // (a big operator, with its limits or without: old AH 2014 scheme Q12's ∫, 2009's)
    if (printed.length !== 1 || !op || !(isCon(op) ? op.node.k === "bigop" : BIG_OPS.includes(op.c))) continue;
    const em = isCon(op) && op.node.k === "bigop" ? op.node.op.size : op.size;
    let best: { line: Item[]; gap: number } | null = null;
    for (const m of out) {
      if (m === l || !m.length) continue;
      const level = m.filter((t) => lvOf(t) === 0 && !sp(t));
      if (!level.length) continue;
      const base = median(level.map((t) => t.y));
      if (!(op.box[1] <= base && base <= op.box[3])) continue;
      const after = m.filter((t) => !sp(t) && t.box[0] >= op.box[2] - 0.5);
      if (!after.length) continue;
      const gap = Math.min(...after.map((t) => t.box[0])) - op.box[2];
      if (gap <= OP_NEAR * em && (!best || gap < best.gap)) best = { line: m, gap };
    }
    if (!best) continue;
    best.line.push(...l);
    l.length = 0;
  }
  return out.filter((l) => l.length);
}

/** a line's runs of scripts far from all else on it, each a line of its own: each has its own base (AH 2025 scheme Q1's powers
 *  of brackets a formula's end parts, on the line of its step's bullet) */
function scriptRuns(l: Item[], lines: readonly Item[][]): Item[][] {
  const op = l.find((t): t is MG => !isCon(t) && BIG_OPS.includes(t.c)), others = l.filter((t) => t !== op && !sp(t));
  if (op && others.length && others.every((t) => !isCon(t) && t.box[0] >= op.box[2] - 0.5 && t.size < SCRIPT_SIZE * op.size / DISPLAY)) {
    const first = others.reduce((a, b) => (a.box[0] < b.box[0] ? a : b));   // (a sign on the baseline of the scripts of what stands against it, a line above: AH Engineering 2024 scheme Q4's ΣF_V)
    if (lines.some((m) => m !== l && m.some((g) => !isCon(g) && !sp(g) && g.size > first.size && along(g)[0] >= along(op)[1] - 0.5 && along(g)[0] < along(first)[0] && op.box[1] <= g.y && g.y <= op.box[3]))) return [[op], others];
  }
  const runs: Item[][] = [[]];
  let prev: Item | null = null;
  for (const t of [...l].sort((a, b) => along(a)[0] - along(b)[0])) {
    if (!sp(t) && prev && along(t)[0] - along(prev)[1] > RUNS_APART * t.size) runs.push([]);
    runs[runs.length - 1]!.push(t);
    if (!sp(t)) prev = t;
  }
  const scripts = runs.filter((r) => r.some((t) => !sp(t)) && r.every((t) => sp(t) || lvOf(t) !== 0));
  if (!scripts.length || runs.length < 2) return [[...l]];
  const rest = runs.filter((r) => !scripts.includes(r)).flat();
  return rest.length ? [rest, ...scripts] : scripts;
}

const RUNS_APART = 3;               // em of a script: more between two on a line and they are scripts of different bases
const TALL_TOP = 0.1;               // em: how far over a tall bracket's top a script's baseline can stand (MathType's stands under it;
                                    // Higher 2024 scheme Q1's heading's dash, 0.27 em over, is none)

/** scripts left on a line of their own, attached again by the script relation (text/rows.ts) to the nearest base:
 *  a smaller glyph's baseline in a base's SUP or SUB window, starting NEAR after it or ending NEAR before it. Their
 *  base a construct took (the page attached "⁻¹¹" to a fraction's numerator over it, not to the "10" it follows), or
 *  the page joined them to text on their baseline in the next column (2026 scheme Q9's "E₂ − E₁", its ₂ and ₁ on the
 *  "(ii)" label's row): a line of glyphs at level 0 is taken only while it is all at a script's size */
function reattached(lines: Item[][]): Item[][] {
  /** a tall bracket's size as a base: its line's glyphs', never more (it is tall to span lines, not set larger: the label
   *  beside a brace, at the text's size, is none of its scripts, AH Biology 2019 Q4 (b)) */
  const among = (m: readonly Item[], t: Item) => {
    const sizes = m.filter((h) => !isCon(h) && !sp(h) && lvOf(h) === 0).map((h) => h.size);
    return sizes.length ? median(sizes) : t.size;     // (nor less: (dy/dx)², old AH 2013 scheme Q11, its own glyphs a fraction's, small)
  };
  const ink = (t: Item) => (isCon(t) ? 0 : t.color ?? 0);
  const out = lines.flatMap((l) => scriptRuns(l, lines));
  for (const l of out) {
    const printed = l.filter((t) => !sp(t));
    const words = (m: readonly Item[]) => m.some(isCon) && m.filter((t) => !isCon(t) && t.role === "text" && !t.it && isAlpha(t.c)).length >= 2;
    if (!printed.length || printed.some((t) => isCon(t) && !t.small) || words(printed) || (printed.some((t) => lvOf(t) !== 0) && printed.some((t) => lvOf(t) === 0))) continue;   // (a
                                                      //  line with small constructs is a script too: an exponent or a limit with a fraction, e^{−⅔x}, […]^{π/4}: 2023 Mechanics
                                                      //  scheme Q14; none with words, a small line's "dy/dt and": 2025 Mechanics scheme Q6)
    const b = median(printed.map((t) => (isCon(t) ? t.ink?.[3] ?? t.box[3] : t.y))), sz = Math.max(...printed.map((t) => t.size)), own = Math.min(...printed.map(ink));   // (a
                                                      //  raised fraction stands on its foot, its row well under its axis: 2023 Higher scheme Q1's x^{5/3})
    const feet = printed.filter(isCon).map((t) => t.ink?.[3] ?? t.box[3]), foot2 = feet.length ? Math.max(...feet) : null;   // (or what stands beside it on its axis does: 2023 Mechanics scheme Q14's e^{−⅔x})
    const a0 = Math.min(...printed.map((t) => along(t)[0])), a1 = Math.max(...printed.map((t) => along(t)[1]));
    if (printed.some(isCon) && out.some((m) => m.some((t) => !isCon(t) && BIG_OPS.includes(t.c) && t.box[1] <= b && b <= t.box[3] && 0 <= a0 - t.box[2] && a0 - t.box[2] <= OP_NEAR * t.size))) continue;   // (what a
                                                      //  big operator takes, no script: Mechanics 2026 scheme Q17's small ∫ −1/(x − 1) dx)
    let best: { line: Item[]; level: number; up: number; gap: number } | null = null;
    for (const m of out) {
      if (m === l) continue;
      for (const t of m) {
        if (sp(t) || lvOf(t) !== 0 || ink(t) !== own || sz > SCRIPT_SIZE * (isCon(t) && FENCES.includes(t.node.k) ? among(m, t) : t.size) || (!isCon(t) && !isAlnum(t.c))) continue;
        const under = printed.length <= PRESCRIPT && m.some((h) => lvOf(h) > 0 && !sp(h) && Math.min(along(h)[1], a1) - Math.max(along(h)[0], a0) > 0);   // (under a raised
        const deep = under ? STACKED_SUB : SUB[1];   //  script of that line: a prescript stack's lower half, set deeper, ⁰₋₁e)
        const tall = isCon(t) && FENCES.includes(t.node.k);   // (a tall bracket's scripts at its top and foot: an evaluation's "0"
        const foot = tall ? Math.max(0, t.box[3] - t.y) : 0;   //  under its "]", 2017 AH scheme Q6; an exponent at its top: its baseline by
        const high = tall ? t.y - t.box[1] + TALL_TOP * t.size : SUP[1] * t.size;   //  the bracket's top, N5 Mathematics 2023 Q9's (90/40)³)
        let up = t.y - b, level = SUP[0] * t.size <= up && up <= high ? 1 : SUB[0] * t.size <= -up && -up <= deep * t.size + foot ? -1 : 0;
        if (!level && foot2 !== null && SUP[0] * t.size <= t.y - foot2 && t.y - foot2 <= high) { up = t.y - foot2; level = 1; }
                                                      //  Q6; never a fraction's: the small line under it, old AH Physics 2013 Q3)
        if (!level || a0 > along(t)[1] + NEAR * t.size || a1 < along(t)[0] - NEAR * t.size || (tall && a1 <= along(t)[0])) continue;   // (a bracket's scripts follow it: ⅜ before a brace down
                                                      //  four lines, old AH 2011 scheme Q5)
        const gap = Math.max(0, a0 - along(t)[1], along(t)[0] - a1);
        if (!best || Math.abs(up) < Math.abs(best.up) - TIE * t.size || (Math.abs(Math.abs(up) - Math.abs(best.up)) <= TIE * t.size && gap < best.gap)) best = { line: m, level, up, gap };
      }
    }
    if (!best) continue;
    for (const t of l) if (!isCon(t)) t.lv = best.level;
    best.line.push(...l);
    l.length = 0;
  }
  return out.filter((l) => l.length);
}

/** lines on one baseline (within SAME_BASE em: MathType sets its object a little off the text's, old Higher 2012
 *  scheme Q27's "(V₂ − V₁)" 0.05 em under the "Vo = (" it continues) joined where a construct leaves no gap of APART em
 *  between them: the page cut a row where a construct's parts left it empty ("V₂ = [fraction] × V_s": its numerator
 *  and denominator on rows of their own) */
function bridged(lines: Item[][]): Item[][] {
  type L = { items: Item[]; base: number; x0: number; x1: number; size: number; con: boolean };
  const info = (items: Item[]): L => {
    const base = items.filter((t) => lvOf(t) === 0), ys = (base.length ? base : items).map((t) => t.y);
    return { items, base: median(ys), x0: Math.min(...items.map((t) => t.box[0])), x1: Math.max(...items.map((t) => t.box[2])), size: median(items.map((t) => t.size)), con: items.some(isCon) };
  };
  const brackets = (items: readonly Item[]) => items.some((t) => !sp(t)) && items.every((t) => sp(t) || (!isCon(t) && "()[]|".includes(t.c)));
  let ls = lines.filter((l) => l.length).map(info);
  for (let merged = true; merged;) {
    merged = false;
    ls.sort((a, b) => a.base - b.base || a.x0 - b.x0);
    for (let i = 0; i < ls.length && !merged; i++) for (let j = i + 1; j < ls.length && ls[j]!.base - ls[i]!.base <= Math.max(BASELINE, SAME_BASE * ls[i]!.size * 2); j++) {
      const a = ls[i]!, b = ls[j]!, gap = Math.max(b.x0 - a.x1, a.x0 - b.x1);
      if ((!a.con && !b.con && !(gap < 0 && (brackets(a.items) || brackets(b.items)))) || b.base - a.base > Math.max(BASELINE, SAME_BASE * Math.max(a.size, b.size)) || gap > APART * Math.max(a.size, b.size)) continue;   // (or where
                                                      //  they run through each other: old AH 2013 scheme Q10's |(x − 1) + iy|², its brackets a point's fraction off its letters)
      ls = [...ls.filter((l) => l !== a && l !== b), info([...a.items, ...b.items])];
      merged = true;
      break;
    }
  }
  return ls.map((l) => l.items);
}

/** the line's formulas: kinds, then each span */
function extent(ln: Item[], input: ReadInput): FormulaRead[] {
  const kinds = kindsOf(ln, input), out: FormulaRead[] = [], text: Item[] = [];
  let i = 0;
  while (i < ln.length) {
    if (kinds[i] !== "seed" && kinds[i] !== "maths" && kinds[i] !== "object") { text.push(ln[i]!); i++; continue; }
    const seed = i, s = span(ln, kinds, i, text, input);
    i = s.i;
    let last = s.last;
    if (last < seed) {                                  // (its brackets settled, the span ends before its seed: a ")" it did not open
      text.push(...ln.slice(last + 1, seed + 1));       //  dropped from its end. The seed is the text's and the line goes on: without
      i = seed + 1;                                     //  this the same glyphs came round for ever, AH Mechanics 2024 MS p21)
      continue;
    }
    const members = ln.slice(i, last + 1);
    let mathsy = 0, seeded = false;
    for (let m = i; m <= last; m++) { if (kinds[m] === "seed") seeded = true; if ((kinds[m] === "seed" || kinds[m] === "maths") && !sp(ln[m]!)) mathsy++; }
    const printed = members.filter((t) => !sp(t)), lone = printed.length === 1 && !isCon(printed[0]!) && BIG_OPS.includes(printed[0]!.c);   // (a sign with nothing of
    if (!lone && (seeded || mathsy >= 2)) {             // MathType: two glyphs or more                                       //  its own is the text's: ∑ heading a table's column)
      out.push(record(members, input));
    } else text.push(...members);
    if (s.end) { text.push(s.end); last++; }
    i = last + 1;
  }
  return out;
}

/** each glyph of a line: "seed" (makes a formula), "maths" (joins at either end), "between" (joins only between), "name"
 *  (a function name's: between, spaced as an operator) or none; MathType's text-style words made text */
function kindsOf(ln: readonly Item[], input: ReadInput): Kind[] {
  const seeds = new Set([...italicSeeds(ln), ...stacked(ln)]);
  const kinds = ln.map((t) => kindOf(t, seeds, input));
  for (const [a, b] of setApartWords(ln, seeds)) for (let m = a; m < b; m++) kinds[m] = null;
  for (const [a, b] of functionWords(ln, kinds)) for (let m = a; m < b; m++) kinds[m] = "name";
  inObjects(ln, kinds);
  const mark = marks(ln.filter((t): t is MG => !isCon(t) && !sp(t)), input.ss, input.size);   // (a scheme's marks are the text's, "(1)" in stretched brackets too)
  ln.forEach((t, m) => { if (!isCon(t) && (mark.has(t) || stepBullet(ln, m) || stepNumber(ln, m))) kinds[m] = null; });   // (a step's number in any face:
  return kinds;                                       //  Times in 2015 Higher's "•¹⁰ T = 9·8")
}

/** an item's equation object: a construct's, its first glyph's that has one */
function objectOf(t: Item): number | undefined {
  if (!isCon(t)) return t.obj;
  for (const g of conGlyphs(t)) if (g.obj !== undefined) return g.obj;
  return undefined;
}

/** what the text would keep on a line of an equation object that holds a formula joins it, as printed with it in whatever
 *  face (pdf/objects.ts: tan x cos x = sin x, its "cos" the text's, cut it in two): digits and signs, a letter, a function's name,
 *  a name in capitals ("BC"). Never a word, which parts two formulas as in a line of text ("(sin x)² and (cos x)²"), and
 *  nothing on a line with no formula: the object makes none of what had no seed */
function inObjects(ln: readonly Item[], kinds: Kind[]): void {
  const objects = ln.map(objectOf), held = new Map<number, number>();
  ln.forEach((t, m) => {
    const o = objects[m];
    if (o !== undefined && !sp(t)) held.set(o, (held.get(o) ?? 0) + (kinds[m] === "seed" ? 2 : kinds[m] === "maths" ? 1 : 0));
  });
  if (![...held.values()].some((n) => n >= 2)) return;
  const words = wordsOf(ln, kinds);
  const onWord = (m: number) => {                     // (a script of a word stays with it: "Midpoint_AB", its t no base of the AB)
    if (lvOf(ln[m]!) === 0) return false;
    let b = m - 1;
    while (b >= 0 && (lvOf(ln[b]!) !== 0 || sp(ln[b]!))) b--;
    return b >= 0 && words.has(b);
  };
  ln.forEach((t, m) => {
    const o = objects[m];
    if (o === undefined || (held.get(o) ?? 0) < 2 || isCon(t) || sp(t) || kinds[m] === "seed" || kinds[m] === "maths") return;
    if (words.has(m) || examiners(t) || QUOTES.includes(t.c) || '".,;:'.includes(t.c) || onWord(m)) return;   // (a stop keeps its rule: between, never opening one)
    kinds[m] = "object";
  });
}

const NAME = /^[A-Z]{2,3}$/, JOINING = new Set(["AND", "OR"]);   // (capitals name a line or an angle, "BC", "ADE", "RHS"; but a choice's words, and "ONLY")
const FUNCTION_ON = /^([a-z]+)[A-Za-z]$/;             // (a function's name and the letter it takes, set against it: "cosB")

/** the indexes of a line's words: letters set against each other, no seed among them, of two letters or more, no function's
 *  name, and an abbreviation's letters and stops ("e.g."); not two letters with a script on the last, a coefficient and its
 *  base (B e⁻ˣ, old AH 2015 scheme Q16, Times its text) */
function wordsOf(ln: readonly Item[], kinds: readonly Kind[]): Set<number> {
  const out = new Set<number>(), letter = (k: number) => k < ln.length && !isCon(ln[k]!) && isAlpha(ch(ln[k]!)) && lvOf(ln[k]!) === 0 && kinds[k] !== "seed";
  const stop = (k: number) => k + 1 < ln.length && ch(ln[k]!) === "." && letter(k + 1) && touch(ln[k - 1]!, ln[k]!) && touch(ln[k]!, ln[k + 1]!);
  for (let k = 0; k < ln.length;) {
    if (!letter(k)) { k++; continue; }
    let j = k + 1, stops = 0;
    while (j < ln.length && ((letter(j) && touch(ln[j - 1]!, ln[j]!)) || (stop(j) && ++stops))) j++;
    if (stops && j < ln.length && ch(ln[j]!) === ".") j++;   // (its last stop)
    const w = ln.slice(k, j).map(ch).join(""), scripted = j < ln.length && lvOf(ln[j]!) !== 0 && !sp(ln[j]!);
    const named = FUNCTIONS.has(w) || FUNCTIONS.has(FUNCTION_ON.exec(w)?.[1] ?? "") || (NAME.test(w) && !JOINING.has(w));
    if (j - k >= 2 && !(j - k === 2 && scripted) && !named) for (let m = k; m < j; m++) out.add(m);
    k = j;
  }
  return out;
}

function kindOf(t: Item, seeds: ReadonlySet<Item>, input: ReadInput): Kind {
  if (isCon(t)) return "seed";
  const g = t;
  if (examiners(g)) return null;
  if (g.acc || g.cancel !== undefined || (g.drawn && "|(){}".includes(g.c)) || tallGlyph(g) || BIG_OPS.includes(g.c)) return "seed";   // (brackets and
  if (isSpace(g.c) || ".,;:".includes(g.c)) return "between";   // a modulus's bars drawn as shapes)
  if (QUOTES.includes(g.c)) return null;                // (quotation marks are the text's, in whatever font: AH Mathematics
  if (seeds.has(g)) return "seed";                      //  2025 scheme Q14's “P(x) = −2/x”)
  if (g.role === "symbol" || g.family === "maths-extra") return BRACKET_PIECES.includes(g.c) || !input.hasChar(LOOKALIKES[g.c] ?? g.c) ? "seed" : "between";   // (MT
                                    // Extra a symbol face as Symbol is, Word inserting from both into text: N5 Chemistry 2015 Q5's
                                    // equation's ⇋, AH Chemistry's state "(ℓ)"; MathType's own join the formula they stand in)
  if ("′″‴ʹ".includes(g.c)) return "maths";             // (a prime marks what it follows, no formula of its own: Higher Biology revised 2013 scheme
                                                        //  Q1's "3ʹ end", Cambria Math's prime in an Arial line)
  if (g.role === "maths") return g.it || MATHS_ONLY.includes(g.family) ? "seed" : "maths";
  if (isDigit(g.c) || OPERATORS.includes(g.c)) return "between";
  return null;
}

/** the glyphs of a line's italic runs (the text face) that are maths: one letter inside upright text, or a formula */
function italicSeeds(line: readonly Item[]): Set<Item> {
  const seeds = new Set<Item>(), runs: Item[][] = [];
  let cur: Item[] = [];
  for (const t of line) {
    const text = !isCon(t) && t.role === "text";
    if (text && (t as MG).it && !sp(t)) cur.push(t);
    else if (sp(t) && cur.length) continue;
    else { if (cur.length) runs.push(cur); cur = []; }
  }
  if (cur.length) runs.push(cur);
  for (const run of runs) {
    const base = run.filter((t) => lvOf(t) === 0), s = base.map(ch).join("");
    if (base.length === 1 && isAlpha(ch(base[0]!))) {
      const i0 = line.indexOf(run[0]!), i1 = line.indexOf(run[run.length - 1]!);
      if (i0 >= 2 && ch(line[i0 - 1]!) === "(" && ch(line[i1 + 1] ?? line[i1]!) === ")" && isDigit(ch(line[i0 - 2]!)) && lvOf(line[i0 - 2]!) === 0) continue;   // (a part
                                    // referred to by its question's number, "QUESTION 14(b)": its letter in the labels' italic)
      const near = [...line.slice(0, i0).reverse().filter((t) => !sp(t)).slice(0, 1), ...line.slice(i1 + 1).filter((t) => !sp(t)).slice(0, 1)];
      if (near.some((h) => isCon(h) || !h.it) && !near.some((h) => !isCon(h) && h.it && h.role === "text")) run.forEach((t) => seeds.add(t));
    } else if ((FORMULA.test(s) && /[=+−\-×/]/.test(s) && !/[A-Za-z]{3,}/.test(s)) || (s.length <= GREEK_RUN && /[α-ω]/.test(s))) run.forEach((t) => seeds.add(t));   // (a Greek letter is no word's: old AH Physics 2011's mω²)
  }
  return seeds;
}

/** scripts set one above the other (a superscript over a subscript: nuclear notation ²³⁸₉₂U, also after a base) and
 *  the base beside them: maths, since text runs cannot stack */
function stacked(line: readonly Item[]): Set<Item> {
  const out = new Set<Item>(), up = line.filter((t) => lvOf(t) > 0 && !sp(t)), down = line.filter((t) => lvOf(t) < 0 && !sp(t));
  for (const a of up) for (const b of down) if (along(a)[0] < along(b)[1] - 0.5 && along(b)[0] < along(a)[1] - 0.5) { out.add(a); out.add(b); }
  if (!out.size) return out;
  const printed = line.filter((t) => !sp(t)), stack = new Set(out);
  const touch = (a: Item, b: Item) => along(b)[0] - along(a)[1] <= STACK_TOUCH * Math.max(a.size, b.size);   // (²⁰⁷₈₂Pb's P 2.0 pt on, 10 pt: old Higher Chemistry 2010 Q40)
  const word = (k: number) => isLower(ch(printed[k]!)) && k + 1 < printed.length && lvOf(printed[k + 1]!) === 0 && isAlpha(ch(printed[k + 1]!))
    && along(printed[k + 1]!)[0] - along(printed[k]!)[1] < WORD_TOUCH * Math.max(printed[k]!.size, printed[k + 1]!.size);   // (old Higher Chemistry 2008 scheme Q5's ⁰₋₁e, the "or" after it 0.25 em on)
  printed.forEach((g, k) => {                         // the base beside the stack, touching it: before it (⁴₂He after
    if (lvOf(g) !== 0) return;                        //  "particle ") or after it, never a word's first letter ("2 ¹₀n")
    const before = k + 1 < printed.length && stack.has(printed[k + 1]!) && touch(g, printed[k + 1]!);
    const after = k > 0 && stack.has(printed[k - 1]!) && touch(printed[k - 1]!, g) && !word(k);
    if (!before && !after) return;
    out.add(g);
    const next = printed[k + 1];                      // (an element's second letter: ²⁰⁸₈₂Pb)
    if (isUpper(ch(g)) && next && lvOf(next) === 0 && isLower(ch(next)) && isAlpha(ch(next)) && along(next)[0] - along(g)[1] < 0.2 * g.size) out.add(next);
  });
  for (const g of line) {                             // every script of a stack, not only the overlapping ones
    if (lvOf(g) === 0 || sp(g)) continue;
    if (line.some((h) => out.has(h) && lvOf(h) === lvOf(g) && (Math.abs(along(h)[0] - along(g)[1]) < 0.3 * g.size || Math.abs(along(g)[0] - along(h)[1]) < 0.3 * g.size))) out.add(g);
  }
  return out;
}

/** the upright words of two letters or more set in a maths face with a space (or the line's end) on both sides:
 *  MathType's text style ("to produce nucleus"), which is text; an element symbol touching its scripts is not set apart */
function setApartWords(line: readonly Item[], seeds: ReadonlySet<Item>): [number, number][] {
  const out: [number, number][] = [];
  const plain = (t: Item) => !isCon(t) && t.lv === 0 && isAlpha(t.c) && !t.it && t.role === "maths" && !seeds.has(t) && t.cancel === undefined;
  for (let k = 0; k < line.length;) {
    if (!plain(line[k]!)) { k++; continue; }
    let j = k;
    while (j < line.length && plain(line[j]!)) j++;
    const before = k > 0 ? line[k - 1]! : null, after = j < line.length ? line[j]! : null;
    const apart = (h: Item | null) => h === null || sp(h) || (".,;:".includes(ch(h)) && h === after);
    const w = line.slice(k, j).map(ch).join("");
    if (j - k >= 2 && apart(before) && apart(after) && !FUNCTIONS.has(w)) out.push([k, j]);
    k = j;
  }
  return out;
}

/** the text face's function names a formula takes in its stride: a word of FUNCTIONS (no letter set against either
 *  side) followed within FUNCTION_ROOM by maths, a bracket or a digit ("ln|1 + tan 3x|": old AH 2013 scheme Q6, its
 *  tan upright Times between the modulus's bars), [start, end) runs: "between", taken only inside a formula */
function functionWords(ln: readonly Item[], kinds: readonly Kind[]): [number, number][] {
  const out: [number, number][] = [], letter = (k: number) => k >= 0 && k < ln.length && !isCon(ln[k]!) && isAlpha(ch(ln[k]!)) && lvOf(ln[k]!) === 0;
  for (let k = 0; k < ln.length;) {
    if (!letter(k) || kinds[k] !== null) { k++; continue; }
    let j = k;
    while (j < ln.length && letter(j) && kinds[j] === null && (j === k || touch(ln[j - 1]!, ln[j]!))) j++;
    const word = ln.slice(k, j).map(ch).join("");
    let next = j;
    while (next < ln.length && sp(ln[next]!)) next++;
    if (FUNCTIONS.has(word) && !WORDS_TOO.has(word) && !(letter(k - 1) && touch(ln[k - 1]!, ln[k]!)) && next < ln.length && kinds[next] !== null && !".,;:".includes(ch(ln[next]!))
        && along(ln[next]!)[0] - along(ln[j - 1]!)[1] <= FUNCTION_ROOM * ln[next]!.size) out.push([k, j]);
    k = j;
  }
  return out;
}

/** set in a face only formulas use, or Symbol's (a sign MathType set: not a text face's) */
const formulaFace = (t: Item) => !isCon(t) && (MATHS_ONLY.includes(t.family) || t.family === "symbol");
const touch = (a: Item, b: Item) => along(b)[0] - along(a)[1] <= TOUCH * Math.max(a.size, b.size);
const num = (t: Item) => !isCon(t) && (isDigit(t.c) || ".·∙".includes(t.c));
const inNumber = (a: Item, b: Item) => num(a) && num(b) && lvOf(a) === lvOf(b) && along(b)[0] - along(a)[1] < 0.1 * b.size;
const baseOf = (a: Item, b: Item) => lvOf(a) === 0 && (isCon(b) ? !isCon(a) && b.small && b.axis < a.y - RAISED * a.size : lvOf(b) !== 0) && !sp(a) && touch(a, b);   // (a small
                                                      //  fraction set raised: an exponent, as rows.ts reads it, old Higher 2011's "log₂ x^{½}")
const lone = (ln: readonly Item[], k: number) => !isCon(ln[k]!) && isAlpha(ch(ln[k]!)) && lvOf(ln[k]!) === 0 && !(k > 0 && !sp(ln[k - 1]!) && !isCon(ln[k - 1]!) && isAlpha(ch(ln[k - 1]!)) && lvOf(ln[k - 1]!) === 0 && touch(ln[k - 1]!, ln[k]!));
/** ln[i-1] a letter of its own and ln[i] its script, as near as a script stands (rows.ts), wider than glyphs set against each other: AH Statistics 2017 scheme Q8's σ², old AH Physics 2011's ω² */
const letterBase = (ln: readonly Item[], i: number) => !isCon(ln[i]!) && lvOf(ln[i]!) !== 0 && lone(ln, i - 1) && along(ln[i]!)[0] - along(ln[i - 1]!)[1] <= NEAR_BASE * ln[i]!.size;
/** a script's run: never cut in two, old Higher 2011 Q3's u_{n+1}, its n the text's */
const sameScript = (a: Item, b: Item) => !sp(a) && lvOf(a) !== 0 && lvOf(a) === lvOf(b) && touch(a, b) && !(!isCon(a) && !isCon(b) && isAlpha(a.c) && isAlpha(b.c));   // (a sign or digit between: no word's letters)
/** ln[i-1] a letter of its own against a bracket: what it takes, E(X), V(3X), P(A): AH Statistics 2024 scheme Q7's */
const nameOf = (ln: readonly Item[], i: number) => !isCon(ln[i]!) && ch(ln[i]!) === "(" && lvOf(ln[i]!) === 0 && lone(ln, i - 1) && touch(ln[i - 1]!, ln[i]!);
/** ln[i-1] a script set against ln[i] with nothing before it that claims it: its base, the scripts between them its too */
const prescript = (ln: readonly Item[], i: number) => {
  const a = ln[i - 1]!, b = ln[i]!;
  if (lvOf(a) === 0 || lvOf(b) !== 0 || sp(a) || !(touch(a, b) || (num(a) && along(b)[0] - along(a)[1] <= STACK_TOUCH * Math.max(a.size, b.size)))) return false;   // (digits stand further off their element: N5 Chemistry 2025 scheme Q7's ₅₄Xe)
  let first = a;
  for (let k = i - 2; k >= 0; k--) {
    const t = ln[k]!;
    if (sp(t)) continue;
    if (lvOf(t) * lvOf(a) > 0) { first = t; continue; }
    return isCon(t) || !(isAlnum(t.c) || CLOSING.includes(t.c)) || !baseOf(t, first);   // (a sign or slash is no base: "¹³¹Xe / ₅₄Xe")
  }
  return true;
};
/** ln[k] a scheme's step: a bullet with its number after it, in small digits ("•⁴"); the bullet alone is a sign ("a • b") */
const stepBullet = (ln: readonly Item[], k: number) => {
  const t = ln[k]!;
  if (isCon(t) || !STEP.includes(t.c)) return false;
  let j = k + 1;
  while (j < ln.length && sp(ln[j]!)) j++;
  const n = ln[j];
  return !!n && !isCon(n) && isDigit(n.c) && n.size < SCRIPT_SIZE * t.size;
};
/** ln[k] a digit of a step's number: never its next formula's ("•¹⁰ T = 9·8"), though that may start with a digit ("•⁶ 0·03")
 *  or a prescript ("•¹ ¹³C_r"): the number's digits run on from its bullet, and are small */
const stepNumber = (ln: readonly Item[], k: number) => {
  const t = ln[k]!;
  if (isCon(t) || !isDigit(t.c)) return false;
  let j = k - 1;
  for (; j >= 0; j--) { const h = ln[j]!; if (lvOf(h) * lvOf(t) < 0) continue; if (isCon(h) || !isDigit(h.c) || h.size !== t.size) break; }   // (past what stands under it: old Higher 2012 scheme Q21's •¹⁰ over a limit)
  while (j >= 0 && sp(ln[j]!)) j--;
  return j >= 0 && !isCon(ln[j]!) && STEP.includes((ln[j] as MG).c) && t.size < SCRIPT_SIZE * ln[j]!.size && stepBullet(ln, j);
};
const stackedOn = (a: Item, b: Item) => lvOf(a) * lvOf(b) < 0 && Math.min(along(a)[1], along(b)[1]) - Math.max(along(a)[0], along(b)[0]) > 0;   // (a prescript
                                                      //  under or over the one taken: ¹₀n's 0 with its 1)

/** a bold digit or bracket on the line (no script): a mark set in bold beside a formula ("(1)", old AH Mathematics
 *  2011's "1M"), the formula's only where its letters and digits are bold too (old AH Mathematics 2013's schemes
 *  reprint each question in bold: "y = −2, x = 3."; a formula of signs alone has no weight to share) */
const markWeight = (t: Item, members: readonly Item[]) => {
  if (isCon(t) || !t.b || t.lv !== 0 || !(isDigit(t.c) || "()".includes(t.c))) return false;
  const weighted = members.flatMap((m) => (isCon(m) ? [...conGlyphs(m)] : [m])).filter((m) => m.role !== "symbol" && isAlnum(m.c));
  return !weighted.length || weighted.some((m) => !m.b);
};

/** the formula a seed or maths glyph at ln[i] starts: grown right over formula glyphs and what lies between them,
 *  then back left over what is set against it (the glyphs it takes back popped from text), the text's brackets round a
 *  whole formula left out of it */
function span(ln: readonly Item[], kinds: readonly Kind[], i: number, text: Item[], input: ReadInput): { i: number; last: number; end: Item | null } {
  const start = i, widest = input.widest;
  let last = i, spaced = false, prev: Item | null = null;   // (prev: what reaches furthest of what it has passed)
  for (let k = i + 1; k < ln.length; k++) {
    const g = ln[k]!, passed = ln[k - 1]!;
    if (!sp(passed) && (!prev || along(passed)[1] > along(prev)[1])) prev = passed;
    if (!prev) break;
    const room = widest + (SIGNS_SPACED.has(ch(g)) || SIGNS_SPACED.has(ch(prev)) || (kinds[k] === "name" && kinds[k - 1] !== "name") ? OPERATOR_ROOM : 0);   // (a
                                    // function name spaced as an operator before it: "i sin θ", 0.37 em in old AH Mathematics' schemes)
    const gap = ln.slice(i, k + 1).filter((h) => sp(h) && along(h)[0] >= along(prev!)[1] - 0.01);
    const own = gap.length === 1 && (gap[0] as MG).role === "maths" ? along(gap[0]!)[1] - along(gap[0]!)[0] : 0;
    if (markWeight(g, ln.slice(i, k)) && !inNumber(prev, g)) break;                     // (a mark in bold beside it)
    if (along(g)[0] - along(prev)[1] > room * Math.max(g.size, prev.size) + own) break;   // (MathType leaves more room round
    if (sp(g)) { if (!(g as MG).setBack) spaced = true; }                                        //  = in display; one space glyph of its
    else if (kinds[k] === "seed" || kinds[k] === "maths" || kinds[k] === "object" || (lvOf(g) !== 0 && !isCon(g) && isAlnum(g.c) && ln.slice(last + 1, k).every(sp) && touch(prev, g) && !(k + 1 < ln.length && !sp(ln[k + 1]!) && touch(g, ln[k + 1]!))) || (lvOf(g) !== 0 && k === last + 1 && !QUOTES.includes(ch(g)) && !(isCon(ln[last]!) && scriptWord(ln, k)))) { last = k; spaced = false; }   // own is inside; a script set against what it follows, a typed space between, no word: old Higher 2010 scheme Q7's 16^{½P})
    else if (kinds[k] === "between" || kinds[k] === "name") { if (!spaced) last = k; }
    else break;
  }
  if (last + 1 < ln.length && lvOf(ln[last]!) !== 0 && lvOf(ln[last + 1]!) === 0 && !isCon(ln[last + 1]!) && isUpper(ch(ln[last + 1]!)) && prescript(ln, last + 1)) {   // (a prescript at its end takes what it stands on,
    last++;                                           //  N5 Chemistry 2025 scheme Q7's ₅₄Xe, an element's second letter with it)
    const next = ln[last + 1];
    if (next && !isCon(next) && lvOf(next) === 0 && isLower(ch(next)) && touch(ln[last]!, next)) last++;
  }
  while (last > i && ".,;:".includes(ch(ln[last]!)) && (last + 1 === ln.length || sp(ln[last + 1]!))) last--;   // (a sentence's stop)
  while (i > 0 && text.length && text[text.length - 1] === ln[i - 1] && !stepNumber(ln, i - 1) && !stepBullet(ln, i - 1) && (inNumber(ln[i - 1]!, ln[i]!) || (!markWeight(ln[i - 1]!, ln.slice(i, last + 1)) && (baseOf(ln[i - 1]!, ln[i]!) || prescript(ln, i) || stackedOn(ln[i - 1]!, ln[i]!)
      || letterBase(ln, i) || sameScript(ln[i - 1]!, ln[i]!) || nameOf(ln, i)
      || ((kinds[i - 1] === "between" || kinds[i - 1] === "name") && (lvOf(ln[i - 1]!) === 0 || lvOf(ln[i]!) !== 0 || !CLOSING.includes(ch(ln[i - 1]!))) && (!sp(ln[i - 1]!) || (ln[i - 1] as MG).setBack) && !".,;:".includes(ch(ln[i - 1]!)) && (touch(ln[i - 1]!, ln[i]!)
        || ((isCon(ln[i]!) ? formulaFace(ln[i - 1]!) : formulaFace(ln[i]!)) && reachesAcross(ln[i - 1]!, ln[i]!, widest)))))))) {   // (before a construct,
                                                      //  a MathType sign: "γ = [fraction]"; never a text face's "=" before Word's)
    i--; text.pop();                                  // (never start inside a number, nor after the base of a script, nor
  }                                                   //  after a sign or bracket set against it: "−9.8", "(2×")
  const n = functionBefore(ln, i, text);
  if (n) { text.splice(text.length - n, n); i -= n; }   // (a function name set against it: "sinθ")
  const b = bracketed(ln, kinds, start, i, last, text, widest);
  ({ i, last } = b);
  while (last + 1 < ln.length && inNumber(ln[last]!, ln[last + 1]!)) last++;   // (nor end inside a number)
  return { i, last, end: b.end };
}

/** ln[k] starts a word at a script's level: three letters or more set against each other, no function's name. No construct's
 *  script: a line of text a fraction's numerator takes for a script of it (Mechanics 2025 scheme Q6's "dy/dt and dx/dt") */
function scriptWord(ln: readonly Item[], k: number): boolean {
  const letter = (m: number) => m < ln.length && !isCon(ln[m]!) && isAlpha(ch(ln[m]!)) && lvOf(ln[m]!) === lvOf(ln[k]!);
  let j = k;
  while (letter(j) && (j === k || touch(ln[j - 1]!, ln[j]!))) j++;
  return j - k >= 3 && !FUNCTIONS.has(ln.slice(k, j).map(ch).join(""));
}

/** b set within a word space of a, more by a sign MathJax spaces */
const reachesAcross = (a: Item, b: Item, widest: number) =>
  along(b)[0] - along(a)[1] <= (widest + (SIGNS_SPACED.has(ch(a)) || SIGNS_SPACED.has(ch(b)) ? OPERATOR_ROOM : 0)) * Math.max(a.size, b.size);

/** a formula's span (ln[i..last], grown from its seed at start) with its brackets settled: those it opens closed, one it
 *  cannot close left to the text, the one it closes taken from before it, one it did not open dropped from its end, the
 *  text's brackets round the whole of it left out (end: the closing one) */
function bracketed(ln: readonly Item[], kinds: readonly Kind[], start: number, i: number, last: number, text: Item[], widest: number): { i: number; last: number; end: Item | null } {
  const open = [0];                                  // (the brackets opened before each item, less those closed: a range's depth)
  for (const t of ln) open.push(open[open.length - 1]! + (OPENING.includes(ch(t)) ? 1 : CLOSING.includes(ch(t)) ? -1 : 0));
  const depthOf = (a: number, b: number) => open[b + 1]! - open[a]!;
  let depth = depthOf(i, last);
  for (let k = last + 1; depth > 0 && k < ln.length && kinds[k] !== null; k++) {   // close the brackets the formula opened
    depth = depthOf(i, k);
    if (depth === 0) last = k;
  }
  if (depth > 0) {                                    // a bracket it cannot close is the text's: "563×10⁻⁹(m)"
    let opened: number[] = [];
    for (let m = i; m <= last; m++) { if (OPENING.includes(ch(ln[m]!))) opened.push(m); else if (CLOSING.includes(ch(ln[m]!)) && opened.length) opened.pop(); }
    if (opened.length && opened[0]! <= start && opened[0]! < last) {   // (taken going left, or its seed: the formula starts after it, what lies before
      text.push(...ln.slice(i, opened[0]! + 1));      //  given back; never ending before its seed: 2017 AH Mathematics Q14's "+(9";
      i = opened[0]! + 1;                             //  2019 Higher Physics scheme Q1's "(a = 32·96 (m s⁻²))", its unit the text's)
      opened = opened.slice(1);
    }
    let cut = opened.length ? opened[0]! - 1 : last;
    while (cut > i && sp(ln[cut]!)) cut--;
    if (cut >= i) last = cut;
  }
  depth = depthOf(i, last);
  while (depth < 0) {                                 // (the bracket it closes, set before it: "(y₂ − y₁)/(x₂ − x₁)"; what it holds
    let j = i;                                        //  the text's digits, signs and spaces: "(16)^{3/2} =", 2016 AH Mechanics scheme Q7; "[(3 – 2x)", old Higher 2013 scheme Q5)
    while (i < last && j > 0 && text[text.length - 1 - (i - j)] === ln[j - 1] && (num(ln[j - 1]!) || sp(ln[j - 1]!) || SIGNS_SPACED.has(ch(ln[j - 1]!))) && reachesAcross(ln[j - 1]!, ln[j]!, widest)) j--;
    if (j === 0 || text[text.length - 1 - (i - j)] !== ln[j - 1] || !OPENING.includes(ch(ln[j - 1]!)) || !reachesAcross(ln[j - 1]!, ln[j]!, widest)) break;
    text.length -= i - j + 1; i = j - 1; depth++;
  }
  while (depth < 0 && last > start && CLOSING.includes(ch(ln[last]!))) {   // (a bracket it did not open, at its end: the text's,
    last--; depth++;                                             //  "(or d = v̄t)" giving d=vt), ; never back past its
    while (last > start && sp(ln[last]!)) last--;                //  seed, where the next formula starts again: Higher
  }                                                              //  Physics 2017 Q10's axis label "(×10⁶ m⁻¹)"
  let end: Item | null = null;
  const role = (t: Item) => (isCon(t) ? "text" : t.role);
  if (last > i + 1 && ch(ln[i]!) === "(" && ch(ln[last]!) === ")" && role(ln[i]!) === "text" && role(ln[last]!) === "text") {
    let inside = true;
    for (let m = i; m < last; m++) if (depthOf(i, m) <= 0) { inside = false; break; }
    if (inside) { text.push(ln[i]!); i++; last--; end = ln[last + 1]!; }   // (the text's brackets round a whole formula: "(s–t)")
  }
  return { i, last, end };
}

/** the number of glyphs before ln[i] that are a function name before it within FUNCTION_ROOM (a word of its own: "cos θ",
 *  as functionWords takes one inside a formula), its scripts with it ("sin⁻¹ x"), or 0; or that are a function name
 *  with ln[i], its last letter, scripted ("sin⁻¹x", its n the formula's seed: old AH 2012 scheme Q11) */
function functionBefore(ln: readonly Item[], i: number, text: readonly Item[]): number {
  for (let n = 8; n >= 1; n--) {
    if (i - n < 0 || text.length < n) continue;
    let ok = true;
    for (let m = 0; m < n; m++) if (text[text.length - n + m] !== ln[i - n + m]) { ok = false; break; }
    if (!ok) continue;
    const word = ln.slice(i - n, i), apart = i - n === 0 || !isAlpha(ch(ln[i - n - 1]!)) || !touch(ln[i - n - 1]!, ln[i - n]!), level = word.every((t) => lvOf(t) === 0);
    const named = word.map(ch).join(""), close = WORDS_TOO.has(named) ? touch(word[word.length - 1]!, ln[i]!)   // (min, max: set
      : along(ln[i]!)[0] - along(word[word.length - 1]!)[1] <= FUNCTION_ROOM * ln[i]!.size;                  //  against it, else words)
    if (n > 1 && FUNCTIONS.has(named) && level && apart && close) return n;
    const k = word.findIndex((t) => lvOf(t) !== 0), name = k > 1 ? word.slice(0, k) : [], scripts = k > 1 ? word.slice(k) : [];
    if (name.length && FUNCTIONS.has(name.map(ch).join("")) && !WORDS_TOO.has(name.map(ch).join("")) && name.every((t, m) => m === 0 || touch(name[m - 1]!, t)) && apart && scripts.every((t) => lvOf(t) !== 0)
      && touch(name[name.length - 1]!, scripts[0]!) && along(ln[i]!)[0] - along(scripts[scripts.length - 1]!)[1] <= FUNCTION_ROOM * ln[i]!.size) return n;
    const whole = word.map(ch).join("") + ch(ln[i]!);
    if (FUNCTIONS.has(whole) && !WORDS_TOO.has(whole) && level && lvOf(ln[i]!) === 0 && apart && [...word, ln[i]!].every((t, m, w) => m === 0 || touch(w[m - 1]!, t))
      && (i + 1 >= ln.length || !isAlpha(ch(ln[i + 1]!)) || lvOf(ln[i + 1]!) !== 0)) return n;
  }
  return 0;
}

/** a digit or point of the text face: MathType's "Number" style, set at the numbers' share of the maths size */
const POINTS = "⋅·∙.";
const numberGlyph = (g: MG) => (isDigit(g.c) || ".,·".includes(g.c)) && g.role === "text";

/** a formula's record: its glyphs and drawings, box, baseline, size (its maths faces' on its line; none there, its
 *  fractions' and roots' full-size glyphs'; only numbers, theirs at the numbers' share of it), and its tree */
function record(members: Item[], input: ReadInput): FormulaRead {
  markSpaces(members);                                // (its typed spaces, before its line leaves its space characters)
  const onLine = members.filter((t) => !sp(t));
  const glyphs: MG[] = [], drawings = new Set<number>();
  for (const t of members) {
    if (isCon(t)) { for (const g of conGlyphs(t)) glyphs.push(g); for (const d of conDrawings(t)) drawings.add(d); continue; }
    if (sp(t)) continue;
    glyphs.push(t, ...accentOf(t));
  }
  for (const g of glyphs) { for (const d of g.drawn ?? []) drawings.add(d); if (g.cancel !== undefined) drawings.add(g.cancel); if (g.ring !== undefined) drawings.add(g.ring); }
  const boxes = [...onLine.map((t) => t.box), ...glyphs.map((g) => g.box)];
  const box: Box = [Math.min(...boxes.map((b) => b[0])), Math.min(...boxes.map((b) => b[1])), Math.max(...boxes.map((b) => b[2])), Math.max(...boxes.map((b) => b[3]))];
  const a0 = Math.min(...onLine.map((t) => along(t)[0])), a1 = Math.max(...onLine.map((t) => along(t)[1]));
  const lineGlyphs = onLine.filter((t): t is MG => !isCon(t));
  const sizedOn = sized(lineGlyphs).filter((g) => !BIG_OPS.includes(g.c)), level0 = sizedOn.filter((g) => lvOf(g) === 0);   // (a big operator never
  const largest = (gs: MG[]) => gs.reduce((a, b) => (b.size > a.size ? b : a));                                            //  sets the size; a
  let lead: Item | undefined = level0.length ? largest(level0) : onLine.find(isCon) ?? (sizedOn.length ? largest(sizedOn) : undefined);   //  bracket pair
                                    // with a power on it, "(tan 2x)⁻¹", is its line, not the power, the line's only glyphs)
  if (!lead) lead = onLine[0]!;
  const base = onLine.filter((t) => lvOf(t) === lvOf(lead!));
  const level = base.filter((t) => (isCon(t) ? !t.small : !BIG_OPS.includes(t.c)));   // (a big operator set lower than its row: not its baseline, nor a
                                                      //  small construct, a power: Mechanics 2026 scheme Q15's […]^{√6})
  const baseline = median((level.length ? level : base.length ? base : onLine).map((t) => t.y));
  const size = formulaSize(base.length ? base : onLine, input);
  const line = mostCommon(onLine.map((t) => t.line).filter((l) => l >= 0));
  return { items: members, glyphs, drawings: [...drawings].sort((a, b) => a - b), box, baseline, size, a0, a1, line, tree: rowOf(onLine, input),
    text: [...glyphs].sort((a, b) => a.a0 - b.a0).map((g) => g.c).join(""), outline: false };
}

/** a formula's size: its maths faces' (variables, operators) on its line, never a scaled glyph nor a
 *  level subscript; none there, its constructs' full-size glyphs'; only numbers, theirs at the numbers' share; a case
 *  fraction of small numbers in a line of text at the text's */
function formulaSize(base: Item[], input: ReadInput): number {
  const NUMBER = input.number;
  const glyphs = base.filter((t): t is MG => !isCon(t));
  const kept = new Set(sized(glyphs)), subs = levelSubscripts(glyphs);
  const plain = glyphs.filter((g) => kept.has(g) && !subs.has(g) && !BIG_OPS.includes(g.c));
  let inner = base.filter(isCon).flatMap((c) => sized([...conGlyphs(c)]));
  if (plain.length || inner.some((h) => !BIG_OPS.includes(h.c) && h.size >= scriptShare(input.ss) * Math.max(...inner.map((k) => k.size)) / DISPLAY)) inner = inner.filter((h) => !BIG_OPS.includes(h.c));
  const top = Math.max(0, ...inner.map((h) => h.size)), full = inner.filter((h) => h.size >= scriptShare(input.ss) * top);
  const letters = [...plain, ...full].filter((g) => !numberGlyph(g) && !ARROWS.includes(g.c) && !POINTS.includes(g.c) && g.c !== "/");   // (a point or a slash no measure: N5 Applications
                                                      //  2018 scheme Q8's ⋅ at 15 pt in digits at 11 set its fractions small)
  let lead: MG | null = null;
  for (const g of letters) if (!lead || g.size > lead.size) lead = g;
  const maths = lead ? letters.filter((g) => g.size >= scriptShare(input.ss) * lead!.size || Math.abs(g.y - lead!.y) <= 0.02 * lead!.size).map((g) => g.size) : [];
  const own = plain.filter(numberGlyph), numbers = (own.length ? own : full.filter(numberGlyph)).map((g) => g.size);
  const fences = base.filter(isCon).flatMap((c) => [...conGlyphs(c)]).filter((g) => stretchedGlyph(g, 1));   // (a stretched bracket keeps
  let sz = maths.length ? median(maths) : fences.length ? Math.max(median(fences.map((g) => g.size)), top)      //  the formula's size: "(1)",
    : numbers.length ? median(numbers) / NUMBER : median(base.map((t) => t.size));                              //  its digits full size)
  if (lead && BIG_OPS.includes(lead.c)) sz = lead.size / DISPLAY;   // (a big operator alone at full size, its limits small: the text's size
                                                                //  it is set larger than, as its limits are read: old AH 2007 scheme
                                                                //  Q4's 18 pt ∫ over its own line, 12 pt)
  const fractions = base.filter(isCon).every((c) => c.node.k === "frac" || c.node.k === "case");   // (an integral's small limits no case)
  if (!plain.length && inner.length && fractions && inner.every(numberGlyph) && Math.max(...inner.map((h) => h.size)) <= CASE * input.size && inner.every((h) => h.role === "text"))
    sz = (top < TINY * input.ss * input.size ? top / input.ss : input.size) / NUMBER;   // (a case fraction: numbers of the text's face set small in a line of
  return sz;                                          //  text, "½N₂(g)", at its size, as the "½" of "1½" is: Times digits in an
}                                                     //  old paper set in Times too, MathType's in a modern one not)

function mostCommon(xs: readonly number[]): number {
  if (!xs.length) return -1;
  const n = new Map<number, number>();
  let best = xs[0]!;
  for (const x of xs) { n.set(x, (n.get(x) ?? 0) + 1); if (n.get(x)! > n.get(best)!) best = x; }
  return best;
}
