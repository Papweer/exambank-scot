// A region's formulas (docs/converter/4_formulas.md, "Reading a region"): which of its glyphs and
// constructs are maths, each formula's extent along its line, its record and its tree.
//   readFormulas(input) -> the formulas of one piece region, read from its glyphs and drawings nobody has yet (tables
//   have their rules)
// A formula is maths only: glyphs in a maths face (italic, or a face only formulas use), constructs, variables (an
// italic run of the text face that is one letter inside upright text, or a formula of letters and digits joined by
// = + − × / ( )), stacked scripts (²³⁸₉₂U). A maths face's upright glyphs make a formula two or more together
// (MathType's "3.00 × 10⁸"); one alone (a unit's Ω) is text. Text-face digits and operators, and Symbol's characters,
// join a formula only between two of its glyphs: "where v = 3·0 m s⁻¹" makes only v maths. Each formula's span grows
// along its line over formula glyphs and what lies between them (MathType's spacing, a typed space of its own), then
// back left over what is set against it, and closes the brackets it opened (a bracket it cannot close is the text's).

import { isDigit, isSpace, MIRRORED } from "../core/chars.ts";
import type { Box } from "../core/geom.ts";
import { hasChar } from "../core/site.ts";
import { median } from "../core/stats.ts";
import { bodySize, type DocMeasures } from "../measures/document.ts";
import { FAMILIES, type Family, type Role } from "../pdf/faces.ts";
import type { FontInfo, PageModel } from "../pdf/page.ts";
import { TWINS } from "../pdf/symbols.ts";
import { Rules } from "../text/chunks.ts";
import { BIG_OPS } from "../text/rows.ts";
import { stretchedGlyph } from "./brackets.ts";
import { Builder, type BuildCtx } from "./constructs.ts";
import { accents, cancels, drawnCharacters, Shapes } from "./drawn.ts";
import { along, examinerMark, lvOf, pushTo, sp, touch } from "./items.ts";
import { kindsOf } from "./kinds.ts";
import { NUMBER } from "./latex.ts";
import { homeless, linesOf } from "./lines.ts";
import { bars } from "./rules.ts";
import { DISPLAY, levelSubscripts, markSpaces, rowOf, scriptShare, sized } from "./rows.ts";
import { formulasOn } from "./spans.ts";
import { accentOf, boxOfItems, conDrawings, conGlyphs, FUNCTIONS, isCon, type Item, type MG, type Row } from "./tree.ts";

const TINY = 0.8;                   // of the text's script size: a case fraction's digits this small are of a line set smaller than the text
                                    // (old Higher 2008 scheme Q7's 58⅔ at 4.2 pt in a 7.3 pt table): their own size sets it
const CASE = 0.85;                  // of the text's size: a fraction of numbers set no larger is a case fraction (Higher
                                    // Chemistry 2015's ½ at 0.82, the other papers' at 0.63)
const ARROWS = "→←↔⇒⇐⇔⎯";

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
  rules?: readonly Box[];           // the region's tables' upright rules as drawn (page coordinates): no formula runs across one
}

/** what the reader needs of a region's document */
export type MathsCtx = Omit<ReadInput, "pg" | "glyphs" | "drawings">;

const TWIN_GAP = 0.1;               // em: a Greek capital this near a Latin letter on its line is a letter of its Latin word
/** a digit or point of the text face: MathType's "Number" style, set at the numbers' share of the maths size */
const POINTS = "⋅·∙.";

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
function roleIn(f: Family, body: Family | null, codeFaces: readonly Family[]): Role {
  const r = FAMILIES[f].role;
  return r === "maths" && (f === body || codeFaces.includes(f)) ? "text" : r;
}

function glyphOf(pg: PageModel, k: number, fonts: readonly FontInfo[], body: Family | null, codeFaces: readonly Family[]): MG {
  const g = pg.glyphs, ln = pg.lines(), f = fonts[g.font[k]!]!, objects = pg.objects();
  const box: Box = [g.box[4 * k]!, g.box[4 * k + 1]!, g.box[4 * k + 2]!, g.box[4 * k + 3]!];
  const ink: Box = Number.isNaN(g.ink[4 * k]!) ? box : [g.ink[4 * k]!, g.ink[4 * k + 1]!, g.ink[4 * k + 2]!, g.ink[4 * k + 3]!];
  return { kind: "g", k, c: ln.c.get(k) ?? g.c[k]!, size: g.size[k]!, x: g.x[k]!, y: ln.y[k]!, a0: g.a0[k]!, a1: g.a1[k]!, box, ink, b: !!g.bold[k], it: !!g.italic[k] || !!g.slant[k],
    family: f.family, role: roleIn(f.family, body, codeFaces), font: g.font[k]!, dir: g.dir[k]!, lv: ln.lv[k]!, line: ln.line[k]!, ...(g.color[k] ? { color: g.color[k] } : {}), ...(g.ring[k]! >= 0 ? { ring: g.ring[k]! } : {}),
    ...(Math.abs(g.sy[k]! - 1) > 0.01 ? { sy: g.sy[k]! } : {}), ...(objects[k]! >= 0 ? { obj: objects[k]! } : {}) };
}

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

export function readFormulas(input: ReadInput): FormulaRead[] {
  const { pg, fonts, body, codeFaces } = input;
  let glyphs = latinTwins(input.glyphs.filter((k) => pg.glyphs.dir[k] === 0 || mirrored(pg, k, input.dirs))
    // level glyphs only, a mirrored bracket as its mirror: a turned label stays text and keeps its turn, its scripts
    // read on its own baseline; a formula is set level
    .map((k) => { const m = glyphOf(pg, k, fonts, body, codeFaces); return m.dir ? level(m) : m; }));
  glyphs = accents(glyphs);                                // (an accented glyph is maths: kinds)
  // the drawings a glyph was read from are that glyph: never a root's sign, a slash, a bar; 2019 AH Q1's outlined 5
  // read as a √; but a √'s, which may hold its vinculum
  const read = new Set<number>();
  for (const k of input.glyphs) {
    if (pg.glyphs.c[k] === "√") continue;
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
  // pictures read: their bars
  const pics = new Set(input.glyphs.flatMap((k) => { const p = pg.glyphs.pics?.get(k); return p === undefined ? [] : [p]; }));
  const ctx: BuildCtx = { sh, bars: bars(pg, rest, sh, pics), size: input.size, widest: input.widest, ss: input.ss, lone: new Set(lone) };
  // typed spaces on every page line, before the Builder drops the space glyphs: a fraction's parts keep their word
  // spaces, Higher Chemistry 2019 Q4's "mass of"
  const byLine = new Map<number, MG[]>();
  for (const g of glyphs) pushTo(byLine, g.line, g);
  for (const ln of byLine.values()) markSpaces(ln);
  const builder = new Builder([...glyphs.filter((g) => !examinerMark(g.c, g.color)), ...drawn], ctx), top = builder.build();
  const consumed = new Set<MG>(top.flatMap((c) => [...conGlyphs(c)]));
  const restGlyphs = [...glyphs, ...drawn].filter((g) => !consumed.has(g));
  homeless(top, restGlyphs, ctx);
  const out: FormulaRead[] = [];
  for (const line of linesOf(restGlyphs, top)) {
    const kinds = kindsOf(line, input);              // (what is maths read on the printed line: a table's rules cut only its formulas,
    let at = 0;                                      //  its heading's lone italic letter maths beside its upright neighbours)
    for (const part of acrossRules(line, input.rules ?? [])) {
      for (const members of formulasOn(part, input, kinds.slice(at, at + part.length))) out.push(record(members, input));
      at += part.length;
    }
  }
  return out;
}

/** a line cut where a table's upright rule stands between two of its items, by the line: a formula never runs across
 *  one (Higher Mathematics 2023 scheme Q10's grid method, "−10x²" and "+15x" one formula over two cells); a cell's side
 *  with no rule by the line cuts nothing (AH Mathematics of Mechanics 2016 scheme Q12's cosine rule, run on under it),
 *  nor does a rule through the middle half of an item on the line's own level: the line was printed over it (N5
 *  Chemistry 2022 scheme Q3's "× 100", the × on its cell's rule). A script may run past its cell's rule, its base in
 *  the cell (that "x²"'s 2) */
function acrossRules(ln: Item[], rules: readonly Box[]): Item[][] {
  if (!rules.length) return [ln];
  const items = ln.filter((t) => !sp(t) && lvOf(t) === 0), through = (b: Box) => items.some((t) => {
    const [a0, a1] = along(t), q = (a1 - a0) / 4, x = (b[0] + b[2]) / 2;
    return a0 + q < x && x < a1 - q && b[1] <= t.y && b[3] >= t.y - 0.5 * t.size;
  });
  const r = new Rules(rules.filter((b) => !through(b))), out: Item[][] = [[]];
  let end = -Infinity;
  for (const t of ln) {
    const [a0, a1] = along(t);
    if (out[out.length - 1]!.length && !sp(t) && r.between(end, a0, t.y, t.size)) out.push([]);
    out[out.length - 1]!.push(t);
    if (!sp(t)) end = Math.max(end, (a0 + a1) / 2);   // (from its middle: "x²"'s 2 printed over its cell's rule)
  }
  return out;
}

const numberGlyph = (g: MG) => (isDigit(g.c) || ".,·".includes(g.c)) && g.role === "text";

/** a formula's record: its glyphs and drawings, box, baseline, size (its maths faces' on its line; none there, its
 *  fractions' and roots' full-size glyphs'; only numbers, theirs at the numbers' share of it), and its tree */
/** a function's name printed in one face, read in two (an outline reading guesses each letter's face), set upright unless
 *  every letter of it reads italic: AH Mathematics 2023 scheme's bold s\mathrm{in}, l\mathrm{n}y and ta\mathrm{n}^{-1}.
 *  The name starts a run of letters touching at one level, a reading's glyph holding one or more; the
 *  longest name wins ("cosec") */
function functionFaces(line: readonly Item[]): void {
  const letter = (t: Item | undefined): t is MG => !!t && !isCon(t) && /^[A-Za-z]+$/.test(t.c);   // (a reading's "ta" one glyph)
  for (let i = 0; i < line.length; i++) {
    if (!letter(line[i]) || (letter(line[i - 1]) && lvOf(line[i - 1]!) === lvOf(line[i]!) && touch(line[i - 1]!, line[i]!))) continue;
    let j = i + 1;
    while (letter(line[j]) && lvOf(line[j]!) === lvOf(line[i]!) && touch(line[j - 1]!, line[j]!)) j++;
    const word = line.slice(i, j) as MG[];
    let spelt = "", n = 0;
    for (let m = 0; m < word.length && spelt.length < 6; m++) { spelt += word[m]!.c; if (FUNCTIONS.has(spelt)) n = m + 1; }
    const name = word.slice(0, n);
    if (name.some((g) => g.it) && name.some((g) => !g.it)) for (const g of name) g.it = false;
  }
}

function record(members: Item[], input: ReadInput): FormulaRead {
  markSpaces(members);                                // (its typed spaces, before its line leaves its space characters)
  const onLine = members.filter((t) => !sp(t));
  functionFaces(onLine);
  const glyphs: MG[] = [], drawings = new Set<number>();
  for (const t of members) {
    if (isCon(t)) { for (const g of conGlyphs(t)) glyphs.push(g); for (const d of conDrawings(t)) drawings.add(d); continue; }
    if (sp(t)) continue;
    glyphs.push(t, ...accentOf(t));
  }
  for (const g of glyphs) { for (const d of g.drawn ?? []) drawings.add(d); if (g.cancel !== undefined) drawings.add(g.cancel); if (g.ring !== undefined) drawings.add(g.ring); }
  const box = boxOfItems([...onLine, ...glyphs]);
  const a0 = Math.min(...onLine.map((t) => along(t)[0])), a1 = Math.max(...onLine.map((t) => along(t)[1]));
  const lineGlyphs = onLine.filter((t): t is MG => !isCon(t));
  // a big operator never sets the size; a bracket pair with a power on it, "(tan 2x)⁻¹", is its line, not the power,
  // the line's only glyphs
  const sizedOn = sized(lineGlyphs).filter((g) => !BIG_OPS.includes(g.c)), level0 = sizedOn.filter((g) => lvOf(g) === 0);
  const largest = (gs: MG[]) => gs.reduce((a, b) => (b.size > a.size ? b : a));
  let lead: Item | undefined = level0.length ? largest(level0) : onLine.find(isCon) ?? (sizedOn.length ? largest(sizedOn) : undefined);
  if (!lead) lead = onLine[0]!;
  const base = onLine.filter((t) => lvOf(t) === lvOf(lead!));
  // a big operator set lower than its row: not its baseline, nor a small construct, a power: Mechanics 2026 scheme
  // Q15's […]^{√6}
  const level = base.filter((t) => (isCon(t) ? !t.small : !BIG_OPS.includes(t.c)));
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
  // a point or a slash no measure: N5 Applications 2018 scheme Q8's ⋅ at 15 pt in digits at 11 set its fractions small
  const letters = [...plain, ...full].filter((g) => !numberGlyph(g) && !ARROWS.includes(g.c) && !POINTS.includes(g.c) && g.c !== "/");
  let lead: MG | null = null;
  for (const g of letters) if (!lead || g.size > lead.size) lead = g;
  const maths = lead ? letters.filter((g) => g.size >= scriptShare(input.ss) * lead!.size || Math.abs(g.y - lead!.y) <= 0.02 * lead!.size).map((g) => g.size) : [];
  const own = plain.filter(numberGlyph), numbers = (own.length ? own : full.filter(numberGlyph)).map((g) => g.size);
  // a stretched bracket keeps the formula's size: "(1)", its digits full size
  const fences = base.filter(isCon).flatMap((c) => [...conGlyphs(c)]).filter((g) => stretchedGlyph(g, 1));
  // a line of brackets and dots alone, its constructs small (a power's), "(...)^{½}": its brackets' size, never its
  // power's digits (Higher Mathematics 2015 scheme Q8); a lone point is no measure, N5 Applications'
  const bracketed = !plain.some((g) => !POINTS.includes(g.c)) && base.filter(isCon).every((c) => c.small) ? glyphs.filter((g) => "()[]".includes(g.c)).map((g) => g.size) : [];
  let sz = bracketed.length ? median(bracketed) : maths.length ? median(maths) : fences.length ? Math.max(median(fences.map((g) => g.size)), top)
    : numbers.length ? median(numbers) / NUMBER : median(base.map((t) => t.size));
  // a big operator alone at full size, its limits small: the text's size it is set larger than, as its limits are read:
  // old AH 2007 scheme Q4's 18 pt ∫ over its own line, 12 pt
  if (lead && BIG_OPS.includes(lead.c)) sz = lead.size / DISPLAY;
  const fractions = base.filter(isCon).every((c) => c.node.k === "frac" || c.node.k === "case");   // (an integral's small limits no case)
  if (!plain.length && inner.length && fractions && inner.every(numberGlyph) && Math.max(...inner.map((h) => h.size)) <= CASE * input.size && inner.every((h) => h.role === "text"))
    // a case fraction: numbers of the text's face set small in a line of text, "½N₂(g)", at its size, as the "½" of
    // "1½" is: Times digits in an old paper set in Times too, MathType's in a modern one not
    sz = (top < TINY * input.ss * input.size ? top / input.ss : input.size) / NUMBER;
  return sz;
}

function mostCommon(xs: readonly number[]): number {
  if (!xs.length) return -1;
  const n = new Map<number, number>();
  let best = xs[0]!;
  for (const x of xs) { n.set(x, (n.get(x) ?? 0) + 1); if (n.get(x)! > n.get(best)!) best = x; }
  return best;
}
