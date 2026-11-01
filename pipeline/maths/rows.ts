// A formula's line, or one of its parts' (docs/converter/4_formulas.md, "Rows and scripts (`rows.ts`)"): its
// items (glyphs, and constructs as atoms) as a row of atoms, each base with the scripts set after it and
// the prescripts set before it (²³⁸₉₂U).
//   rowOf(items, ctx) -> Row
//   limitsOf(op, items, em) -> what is set over and under a big operator, centred on it: its limits
// Levels come from size and baseline: the line's largest glyphs set its baseline (never what MathType scales to what it
// holds, a bracket, a big operator, unless the line has nothing else); a glyph smaller than scriptShare(ss) of them is a
// script however little it is raised or lowered; a full-size one off the baseline by RISE_FULL of its size or more is too, but
// a bracket, a relation or a big operator. A script attaches to the base just before it (NEAR_BASE em), else it waits
// for the next base as a prescript.

import { isAlnum, isAlpha, isSpace } from "../core/chars.ts";
import type { Box } from "../core/geom.ts";
import { median } from "../core/stats.ts";
import { BRACKET_PIECES, INTEGRAL_PIECES, RELATIONS } from "../pdf/symbols.ts";
import { BIG, BIG_OPS, ON_LETTER, SUB } from "../text/rows.ts";   // (BIG: a big operator this much larger than its line's text has its limits over and under)
import { boxOfItems, centreX, centreY, glyphsOf, isCon, SIGNS_SPACED, type Atom, type Con, type Item, type MG, type Row } from "./tree.ts";

export interface RowCtx {
  size: number;                     // the text's size
  ss: number;                       // the document's script share (its scripts' size over their base's)
}

export const RISE = 0.25;           // em: a script set as large as its base still rises this much (2025 AH P2 Q11's x²,
                                    // 0.39 em); a font's own baselines differ less (Imprint's "d" 0.16 em under its "y")
export const MAIN = 0.9;            // of a line's largest glyph: its glyphs this big set its baseline (a script of a script
                                    // is 0.86 of the script in Word's equations: old AH Mathematics 2013 scheme's x³)
/** a glyph under this share of another's size is set as its script: the geometric mean of full size and the document's
 *  script share ss, nearer its script's size than its full size in log ratio (0.76-0.85 for the papers' 0.58-0.73) */
export const scriptShare = (ss: number): number => Math.sqrt(ss);
export const RISE_FULL = 0.15;      // em of its size: a full-size glyph this far off the baseline is a script
const COMMA_DROP = 0.1;             // em of the line: a comma this little under it
const RISE_SIGN = 0.3;              // em of its size: a sign's, full-size: no sign of a line is a script nearer it than this
export const LEVEL_SUB = 0.75;      // of its letter's size: a glyph this small or smaller, on the letter's baseline right
                                    // after it, is its subscript (2016 scheme Q7's "T_kelvin"; Higher 2016's "R(LDR)")
export const NEAR_BASE = 0.6;       // em of a script: it attaches to the base ending this close before it
export const RAISED = 0.45;         // em: a small fraction's bar this far over its line's baseline or more is an exponent
export const LOWERED = 0.1;         // em: and this far under it or more a subscript (e^{½x}, "8^{⅓}"; "t(½)" its content)
export const DISPLAY = 1.5;         // MathType sets a big operator this many times its line's text size (∫ at 18 pt in 12 pt)
export const CASE_APART = 0.4;      // em: full-size glyphs raised and lowered this far apart round a slash are a case fraction
const THIN_GAP = 0.15;              // em: glyphs this close with a space set back over the second have no space between them
const WORD_GAP = 1;                 // em: nor have those this far apart: what lies between is no space's
const RUNS_ON = 0.15;               // em: a script this near the one before it continues it
const SHIFTED = 0.15;               // em: each standing this far above or below its slash's middle
const SCALED = "()[]{}|√…" + BIG_OPS + BRACKET_PIECES + INTEGRAL_PIECES;

/** what MathType scales to what it holds or stands beside (a bracket, a big operator, a radical sign, a piece), and dots, of
 *  any size (2022 Higher scheme Q3's at 15 pt among 11 pt digits): never a line's size */
export const scaled = (g: MG) => SCALED.includes(g.c);   // (MathType stretches it to its content: brackets, bars, √, big operators)

/** the glyphs a line's size and baseline go by: never what MathType scales, unless the rest are its limits alone,
 *  smaller and one over the other (an evaluation's "]" with its "t" over its "0": old AH Physics 2012 scheme Q2; a lone
 *  "∫₀ᵗ"), or there is nothing else */
export function sized(glyphs: readonly MG[]): MG[] {
  const plain = glyphs.filter((g) => !scaled(g)), big = glyphs.filter((g) => scaled(g) && !"([{√".includes(g.c));
  if (!plain.length || !big.length || Math.max(...plain.map((g) => g.size)) >= 0.8 * Math.max(...big.map((b) => b.size))) return plain.length ? plain : [...glyphs];
  const end = Math.max(...big.map((b) => b.box[2]));
  const limit = (g: MG) => g.box[0] >= end - 0.5 || big.some((b) => b.box[0] <= centreX(g) && centreX(g) <= b.box[2] && (g.box[3] <= b.box[1] + 0.5 || g.box[1] >= b.box[3] - 0.5));
  if (plain.every(limit) && plain.some((a) => plain.some((b) => a.box[0] < b.box[2] && b.box[0] < a.box[2] && Math.abs(a.y - b.y) > 0.5 * a.size))) return [...glyphs];
  return plain;
}

/** a line's largest glyphs, which set its baseline */
function mainOf(glyphs: readonly MG[]): MG[] {
  const plain = sized(glyphs), top = Math.max(0, ...plain.map((g) => g.size));
  return plain.filter((g) => g.size >= MAIN * top);
}

/** small letters and digits on a letter's own baseline right after it (0.6 em of their size apart at most), brackets
 *  round them as small: its subscript */
export function levelSubscripts(glyphs: readonly MG[]): Set<MG> {
  const out = new Set<MG>();
  let base: MG | null = null, prev: MG | null = null;
  for (const g of [...glyphs].filter((h) => !isSpace(h.c) && h.dir === 0).sort((a, b) => a.box[0] - b.box[0])) {
    if (base && prev && (isAlnum(g.c) || "()".includes(g.c)) && g.size <= LEVEL_SUB * base.size && Math.abs(g.y - base.y) <= 0.02 * base.size && g.box[0] - prev.box[2] <= 0.6 * g.size) out.add(g);
    else base = isAlpha(g.c) ? g : null;
    prev = g;
  }
  return out;
}

/** each glyph's level on its line: 0 on the baseline, 1 raised, −1 lowered; the line's constructs (full size, on
 *  their rows' baselines) set its size and baseline with its largest glyphs ("(3·14 × 10¹¹)²": the ² a script of the
 *  bracket pair) */
function levels(glyphs: readonly MG[], cons: readonly Con[], share: number): Map<MG, number> {
  const out = new Map<MG, number>();
  if (!glyphs.length) return out;
  const full = cons.filter((c) => !c.small && LINE_CONS.includes(c.node.k)), mg = mainOf(glyphs), top = Math.max(...mg.map((g) => g.size), ...full.map((c) => c.size));
  const main: { size: number; y: number; box: readonly [number, number, number, number] }[] = [...mg.filter((g) => g.size >= MAIN * top), ...full.filter((c) => c.size >= MAIN * top)];
  let baseY = median(main.map((g) => g.y));
  const ys = main.map((g) => g.y);
  if (Math.max(...ys) - Math.min(...ys) > RISE * top && !main.some((a) => main.some((b) => a.box[0] < b.box[2] - 1 && b.box[0] < a.box[2] - 1 && Math.abs(a.y - b.y) > RISE * top))) {   // (boxes touching stand side by side: E_{k(max)}, AH Physics 2019 scheme Q11)
    let first = main[0]!;                             // (its largest glyphs on two baselines, a script's script MathType set as
    for (const g of main) if (g.box[0] < first.box[0]) first = g;   //  large as the script: its first one's, "e^{x²}"; never
    const on = (y: number) => main.filter((g) => Math.abs(g.y - y) <= RISE * top).length;   //  glyphs one over the other: "2" over "0" are an ∫'s limits;
    for (const g of main) if (on(g.y) > on(first.y)) first = g;   //  the most of them first: a nuclide's full-size x, its row after it, old Higher Physics 2008 Q20)
    baseY = first.y;
  }
  const subs = levelSubscripts(glyphs);
  for (const g of glyphs) {
    if (subs.has(g)) { out.set(g, -1); continue; }
    if (g.drawn && g.c === "|" && g.box[1] <= baseY && baseY <= g.box[3]) { out.set(g, 0); continue; }   // (a drawn bar across the line is on it, whatever it stands
                                                      //  beside: its size is theirs, Mechanics 2024 scheme Q19's |ᵥ r_P|²)
    const d = baseY - g.y, small = g.size < share * top;
    out.set(g, !small && (Math.abs(d) < RISE_FULL * g.size || "()[]{}·".includes(g.c) || BIG_OPS.includes(g.c) || RELATIONS.has(g.c)
      || (SIGNS_SPACED.has(g.c) && Math.abs(d) < RISE_SIGN * g.size && !glyphs.some((h) => h.size < share * top && Math.abs(h.y - g.y) < 0.02 * top))) ? 0   // (Symbol's + set high among a
                                                      //  Word face's: old AH 2015 Q2's x² + 2; never on its scripts' own baseline: AH Engineering 2023 scheme Q5's η_{PV + element})
      : Math.abs(d) < 0.02 * top ? 0 : d > 0 ? 1 : -1);
  }
  const along = [...glyphs].sort((a, b) => a.box[0] - b.box[0]), lead = along[0]!, next = along[1];
  along.forEach((g, i) => {                           // (a comma a hair under the line, the line going on after it, is on it, in a smaller face; a subscript's runs on in it: t_{11,0·95})
    const after = along[i + 1];
    if (",;".includes(g.c) && out.get(g)! < 0 && g.y - baseY < COMMA_DROP * top && (!after || !out.get(after))) out.set(g, 0);
  });
  if (out.get(lead)! < 0 && lead.y - baseY < SUB[0] * top) out.set(lead, 0);   // (a hair under the line with nothing before it to be the subscript of: 2016 Mechanics scheme Q11's "A ȳ")
  if (out.get(lead) && SIGNS_SPACED.has(lead.c) && next && !out.get(next) && Math.abs(baseY - lead.y) < RISE_SIGN * top) out.set(lead, 0);   // (a sign leading what stands on the line is
                                                      //  no script of it: Word's e^{−0·2t}, its − smaller and set high)
  for (const g of glyphs) if (g.c === "…" && Math.abs(baseY - g.y) < RISE_FULL * top) out.set(g, 0);   // (dots drawn smaller than their line: 2024 scheme Q13's x^{3/2}…)
  along.forEach((g, i) => {                           // (full size, nearer the line than the smaller script before it: back on the
    const was = along[i - 1], l = out.get(g)!;        //  line, old Higher 2015 P1 Q16's log_e 6, its 6 0.18 em low)
    if (l && was && g.size >= share * top && was.size < share * top && out.get(was) === l && Math.abs(baseY - g.y) < Math.abs(baseY - was.y)) out.set(g, 0);
  });
  for (const g of glyphs) {                           // (a big operator is at its operand's level: "e^{∫P(x)dx}")
    if (!BIG_OPS.includes(g.c) || out.get(g) !== 0) continue;
    let next: MG | null = null;
    for (const h of glyphs) if (h !== g && h.box[0] >= g.box[2] - 0.5 && (!next || h.box[0] < next.box[0])) next = h;
    const l = next ? out.get(next)! : 0;
    if (next && l && (baseY - g.y) * l > 0.15 * next.size) out.set(g, l);
  }
  return out;
}

/** the constructs that sit on their row's baseline (a case fraction's is its numerator's; a big operator and an arrow
 *  sit where MathType scales them) */
const LINE_CONS = ["frac", "sqrt", "over", "fence", "matrix", "vec"];

const UNSCRIPTED: ReadonlySet<string> = new Set("/,;:");   // (a set: a construct's character is "", which a string includes)

/** an item a subscript can follow: a closing bracket, a letter or digit, a construct */
const closes = (t: Item | undefined) => !!t && (isCon(t) ? true : ")]}".includes(t.c) || isAlnum(t.c));

/** each glyph a space character is printed before on its line marked spaced (a typed space, whatever its width); one set back
 *  with its middle on the glyph after it marked itself, which stops no formula (Word's "3·08" and "× 100", a space box over the 8), and
 *  spacing the glyph after it only across a word's gap ("26 000"), which a sign has of itself */
export function markSpaces(items: readonly Item[]): void {
  for (const s of items) {
    if (isCon(s) || !isSpace(s.c)) continue;
    const on = items.filter((t): t is MG => !isCon(t) && !isSpace(t.c) && Math.abs(t.y - s.y) < 0.3 * t.size);
    const next = on.filter((t) => t.box[0] >= s.box[0] - 0.5).sort((a, b) => a.box[0] - b.box[0])[0];
    if (!next) continue;
    const before = Math.max(-Infinity, ...on.filter((t) => t !== next && t.box[2] <= next.box[0] + 0.5).map((t) => t.box[2])), gap = (next.box[0] - before) / next.size;
    const back = (s.box[0] + s.box[2]) / 2 > next.box[0] + ON_LETTER;
    if (back) s.setBack = true;
    if (!back || (THIN_GAP <= gap && gap <= WORD_GAP && !SIGNS_SPACED.has(next.c))) next.spaced = true;   // (nothing near before it: a construct's, "(555 − 420)/555 × 100")
  }
}

export function rowOf(items: readonly Item[], ctx: RowCtx): Row {
  markSpaces(items);
  let its = items.filter((t) => isCon(t) || !isSpace(t.c));
  if (!its.length) return { k: "row", atoms: [] };
  its = caseFractions(its, ctx);
  its = bigOps(its, ctx);
  const glyphs = its.filter((t): t is MG => !isCon(t)), cons = its.filter(isCon), lv = levels(glyphs, cons, scriptShare(ctx.ss));
  const glyphMain = mainOf(glyphs), line = cons.filter((c) => !c.small && LINE_CONS.includes(c.node.k));
  const plainTop = Math.max(0, ...glyphMain.filter((g) => !scaled(g)).map((g) => g.size)), lineTop = Math.max(0, ...line.map((c) => c.size));
  const main: readonly Item[] = plainTop >= scriptShare(ctx.ss) * lineTop && plainTop > 0 || !line.length ? glyphMain : line;   // (a ∫ alone among them no measure: old Higher 2012 P1 Q14's ∫(2x − 1)^½;
                                                      //  nor a script's sign: old Higher 2014 scheme Q5's (…)^{−½}, its − the row's only glyph)
  const order = its.map((t, i) => ({ t, i })).sort((a, b) => a.t.box[0] - b.t.box[0] || centreX(a.t) - centreX(b.t) || a.i - b.i).map((e) => e.t);   // (a tie by
                                                      //  middles: a modulus's bar drawn in the 1's bearing, old 2013 AH scheme Q6)
  if (main.length) {                                  // (a small fraction set raised after its base is its exponent; a row of
    const base = median(main.map((g) => g.y)), em = Math.max(...main.map((g) => g.size));   //  constructs alone by its full ones:
                                                                                             //  2018 AH scheme Q8's "[…]^{π/2}_{π/6}")
    order.forEach((t, k) => {
      if (!isCon(t)) return;
      let b = k - 1;
      while (b >= 0 && (lv.get(order[b] as MG) ?? 0) !== 0) b--;      // (what it follows past the scripts between: […]_1^{√6}, its 1 before it)
      const was = order[b], against = !was ? 0 : isCon(was) ? was.box[3] - was.box[1] : was.size;   // (or any construct set small: a bracketed half; a root small
      const large = t.node.k === "frac" ? Math.max(...[...glyphsOf(t)].map((g) => g.size)) : t.size;   // (a fraction by its full-size glyphs, its size a median of them and their powers: old AH 2014 scheme Q2's beside its binomial)
      if (!((t.node.k === "sqrt" ? t.small && t.size < scriptShare(ctx.ss) * against : t.small) || large < scriptShare(ctx.ss) * em)) return;   //  only against what it follows:
                                                      //  old Higher 2007 scheme Q6's 5√2/2, a small fraction, its root no script of the 5; Mechanics 2026 scheme Q15's […]^{√6})
      let l = t.axis < base - RAISED * em ? 1 : t.axis > base + LOWERED * em ? -1 : 0;
      if (l < 0 && !closes(order[k - 1])) l = 0;
      const before = order.slice(0, k).reverse().find((b): b is MG => !isCon(b) && !!lv.get(b as MG) && t.box[0] - b.box[2] <= NEAR_BASE * t.size && b.box[1] < t.box[3] && t.box[1] < b.box[3]);
      const up = before ? lv.get(before)! : 0;
      if (l === 0 && before && (up > 0 ? SIGNS_SPACED.has(before.c) : !before.it && isAlpha(before.c))) l = up;   // (run on from the script's sign set beside it,
                                                      //  or a lower limit's name: old AH 2009 scheme Q5's […]_{ln 3/2}
                                                      //  set against it: old Higher 2007 scheme Q10's (…)^{−½}; never after a power, x² dy/dx: old AH 2009 scheme Q1)
      lv.set(t as unknown as MG, l);
    });
  }
  order.forEach((t, k) => {                           // (a big operator with its limits at its operand's level, as a big
    if (!isCon(t) || t.node.k !== "bigop") return;    //  operator's glyph is: never a prescript of what it integrates, old
    const next = order[k + 1], l = next ? lv.get(next as MG) ?? 0 : 0;   //  AH 2012 scheme Q8's small ∫ raised before its √)
    let e = k + 1;                                    // (but not of a prescript: what it stands before is a letter's, 2016 AH scheme Q6's ∑ ¹³C_r)
    while (l && e < order.length && (lv.get(order[e] as MG) ?? 0) === l) e++;
    const on = l ? order[e] : undefined, prescript = !!on && !isCon(on) && (lv.get(on) ?? 0) === 0 && isAlpha(on.c) && on.box[0] - order[e - 1]!.box[2] <= NEAR_BASE * on.size;
    lv.set(t as unknown as MG, prescript ? 0 : l);
  });
  const level = (t: Item) => lv.get(t as MG) ?? 0;
  type A = { base: Item | null; pre: [Item[], Item[]]; post: [Item[], Item[]] };   // ([sup, sub])
  const atoms: A[] = [];
  let pending: [Item[], Item[]] = [[], []];
  /** what waited for a base and has none: the previous base's, a little further from it than a script stands (old Higher 2010
   *  Q12's "x" before its exponent; "(2x)⁸⁻ʳ(−2)ʳ"), but no sign's */
  const giveBack = () => {
    const prev = atoms[atoms.length - 1];
    if (!prev?.base || !(pending[0].length || pending[1].length)) return;
    const c = isCon(prev.base) ? "" : prev.base.c;
    if (SIGNS_SPACED.has(c) || UNSCRIPTED.has(c)) return;
    prev.post[0].push(...pending[0]); prev.post[1].push(...pending[1]);
    pending = [[], []];
  };
  for (const t of order) {
    const l = level(t);
    if (l === 0) {
      if (isCon(t) || !isAlpha(t.c.normalize("NFKC").slice(0, 1))) giveBack();   // (a prescript stands on a letter: ²³⁸U, ⁵C₂)
      atoms.push({ base: t, pre: pending, post: [[], []] }); pending = [[], []]; continue;
    }
    const prev = atoms[atoms.length - 1], at = l > 0 ? 0 : 1;
    const run = prev?.pre[at], last = run?.[run.length - 1];   // (a prescript running on under its base: ⁰₋₁e's "−1", its 1
    if (prev?.base && last && t.box[0] - last.box[2] <= RUNS_ON * t.size && t.box[0] < prev.base.box[2]) { run!.push(t); continue; }   //  under the e)
    const pc = prev?.base ? (isCon(prev.base) ? (prev.base.node.k === "arrow" ? prev.base.node.head.c : "") : prev.base.c) : "";
    if (prev?.base && !SIGNS_SPACED.has(pc) && !UNSCRIPTED.has(pc)) {   // (an operator, an arrow, a slash or a comma takes
                                                    //  no scripts here: N5 Chemistry 2020's "¹₁p / ¹₁H", the next base's)
      if (t.box[0] - prev.base.box[2] <= NEAR_BASE * t.size || prev.post[0].length || prev.post[1].length) { prev.post[at].push(t); continue; }
    }
    pending[at].push(t);
  }
  giveBack();
  if (pending[0].length || pending[1].length) atoms.push({ base: null, pre: pending, post: [[], []] });
  const sub = (xs: Item[]) => (xs.length ? rowOf(xs, ctx) : undefined);
  return { k: "row", atoms: atoms.map((a): Atom => {
    const out: Atom = { base: a.base };
    const sp = sub(a.post[0]), sb = sub(a.post[1]), psp = sub(a.pre[0]), psb = sub(a.pre[1]);
    if (sp) out.sup = sp;
    if (sb) out.sub = sb;
    if (psp) out.presup = psp;
    if (psb) out.presub = psb;
    return out;
  }) };
}

/** what is set over (upper) and under (lower) a big operator, centred on it (within 0.1 em), its nearest row on each
 *  side within LIMIT_REACH em of its top or foot (MathType's within a point: the next line's "1/8" an em under the ∫ is
 *  no limit, 2016 AH Mathematics Q9); limits set beside it, at its top and foot, are its scripts (old AH Mathematics
 *  2014 Q15's "∫^{π/2}") */
export function limitsOf(op: MG, items: readonly Item[], em: number): { upper: Item[]; lower: Item[] } {
  const [x0, y0, x1, y1] = op.box, out = { upper: [] as Item[], lower: [] as Item[] };
  const mid = (t: Item) => x0 - 0.1 * em <= centreX(t) && centreX(t) <= x1 + 0.1 * em;
  for (const side of [-1, 1] as const) {
    const gs = items.filter((t) => t !== op && mid(t) && side * (centreY(t) - (side > 0 ? y1 : y0)) > 0 && !(side > 0 && nextLines(t, op, items)));
    const reach = gs.filter((t) => (side > 0 ? t.box[1] - y1 : y0 - t.box[3]) <= LIMIT_REACH * em);
    if (!reach.length) continue;
    let first = reach[0]!;
    for (const t of reach) if (side * t.y < side * first.y) first = t;
    const own = gs.filter((t) => Math.abs(t.y - first.y) <= 0.3 * em), taken = new Set(own);
    const row = items.filter((t) => t !== op && (isCon(t) || !(BRACKET_PIECES + "()[]{}").includes(t.c)) && side * (centreY(t) - (side > 0 ? y1 : y0)) > 0 && Math.abs(t.y - first.y) <= 0.3 * em)   // (a bracket beside it no limit's: 2017 AH scheme Q10's ∑ with its ⎝ on r = 1's row)
      .sort((a, b) => a.box[0] - b.box[0]);
    runOn(taken, row, (t) => {                        // (a limit wider than its sign, "20·0" over a ∫: the run its middle
      const box = boxOfItems([...taken, t]);          //  glyphs are in, as long as it stays centred on the sign)
      return Math.abs((box[0] + box[2]) / 2 - (x0 + x1) / 2) <= LIMIT_CENTRED * em;
    });
    out[side < 0 ? "upper" : "lower"] = [...taken];
  }
  return out;
}
const NAME_RUN = 0.4;                 // em: after an upright letter, a function's name and what it takes
const LIMIT_RUN = 0.3;                // em: a limit's glyphs this close together are one run

/** what stands under a big operator but is the next line's: a script set into a full-size glyph of that line (Mechanics 2026
 *  scheme Q17's ∫ over the next line's "(x − 1)³"), or a limit over the big operator beneath, nearer its top than this one's
 *  foot (Mechanics 2022 scheme Q14's two integrals one over the other) */
function nextLines(t: Item, op: MG, items: readonly Item[]): boolean {
  const own = op.box[3] - op.box[1];
  return items.some((g) => {
    if (g === op || g === t || isCon(g)) return false;
    if (BIG_OPS.includes(g.c)) return g.box[0] < t.box[2] && t.box[0] < g.box[2] && g.box[1] - t.box[3] < t.box[1] - op.box[3] && g.box[1] > op.box[3] - 0.5 * own;
    return g.size > 1.2 * t.size && Math.abs(g.y - op.y) > 0.5 * own && t.box[0] - g.box[2] <= LIMIT_RUN * t.size && g.box[0] < t.box[0] && g.box[1] < t.box[3] && t.box[1] < g.box[3];
  });
}

/** a limit's run: the items within LIMIT_RUN (of the larger's size) of one taken, each as ok allows, until none joins */
function runOn(taken: Set<Item>, cands: readonly Item[], ok: (t: Item) => boolean): void {
  for (let grown = true; grown;) {
    grown = false;
    for (const t of cands) {
      if (taken.has(t) || !ok(t)) continue;
      if (![...taken].some((h) => Math.max(h.box[0] - t.box[2], t.box[0] - h.box[2]) <= (!isCon(h) && !h.it && isAlpha(h.c) ? NAME_RUN : LIMIT_RUN) * Math.max(h.size, t.size))) continue;   // (more after a name's letter: old AH 2009 scheme Q5's "ln 3/2")
      taken.add(t); grown = true;
    }
  }
}
const LIMIT_CENTRED = 0.3;            // em: and it stands centred on its sign within this
export const LIMIT_REACH = 0.3;
export const SIDE_LIMIT = 0.5;        // em: a limit set beside its sign starts this close after it (MathType's 0.1-0.2)
export const SIDE_THIRD = 1 / 3;             // of the sign's height: a side limit's middle lies in its top or foot this deep
const SIDE_PAST = 0.5;                // em: and this far past its sign's top or foot at most

/** the limits set beside a big operator (MathType's tall ∫ "from 0 to 1/√10", 2017 AH Mathematics Q6): no larger than
 *  its line's text (em; that ∫'s 0 is the text's 11 pt, typed), starting within SIDE_LIMIT em after the sign's ink with
 *  nothing of what it integrates before them, the upper one's middle in the sign's top third and within SIDE_PAST em
 *  over its top (the line above is no limit), the lower one's in its foot's, each on its half of the sign; each with
 *  the run it starts there, LIMIT_RUN apart (a case fraction's three: old AH 2011 Q11's π⁄4); never what free()
 *  refuses (a bar's part) */
export function sideLimits(ink: Box, items: readonly Item[], em: number, free: (t: Item) => boolean): { upper: Item[]; lower: Item[] } {
  const h = ink[3] - ink[1], out = { upper: [] as Item[], lower: [] as Item[] };
  const after = items.filter((t) => t.box[0] >= ink[2] - 0.2 * em);
  const middle = after.filter((t) => centreY(t) > ink[1] + SIDE_THIRD * h && centreY(t) < ink[3] - SIDE_THIRD * h);
  const small = after.filter((t) => t.size <= em && free(t) && (isCon(t) || !scaled(t)));   // (never a bracket or its pieces: old 2015
                                                                                          //  AH scheme Q17's ⎛⎜⎝ after its ∫)
  for (const side of [-1, 1] as const) {             // (short of the sign's other third: the integrand spans both, old 2013 AH scheme Q6's "(⅓ du)/u";
    const at = (t: Item) => (side < 0 ? ink[1] - SIDE_PAST * em <= centreY(t) && centreY(t) <= ink[1] + SIDE_THIRD * h && t.box[3] <= ink[3] - SIDE_THIRD * h   //  a limit's
      : ink[3] - SIDE_THIRD * h <= centreY(t) && centreY(t) <= ink[3] + SIDE_PAST * em && t.box[1] >= ink[1] + SIDE_THIRD * h);       //  fraction past its middle, old Higher 2015 P1 Q19's 3π/4)
    const starts = small.filter((t) => at(t) && t.box[0] <= ink[2] + SIDE_LIMIT * em && !middle.some((m) => m.box[2] <= t.box[0] + 0.1 * em));
    if (!starts.length) continue;
    const taken = new Set<Item>(starts);
    runOn(taken, small, at);
    out[side < 0 ? "upper" : "lower"] = [...taken];
  }
  return out;
}

/** what a slash divides: digits a size smaller at its upper left and lower right, or full-size letters, digits and
 *  constructs raised and lowered round it (each with what runs on from it along its line, on its side of the slash: "2·92"
 *  to a slash's foot; a root under it, AH Statistics' s/√n), never level with it (old Higher 2008 scheme Q21's "V²/P") */
export function caseParts(sl: MG, items: readonly Item[], top: number, ss: number): { up: Item[]; down: Item[]; small: boolean } | null {
  const cx = centreX(sl), cy = centreY(sl), holds = (t: Item) => (isCon(t) ? t.alnum : isAlnum(t.c));
  const meets = (g: Item) => g.box[0] < sl.box[2] + 0.5 && sl.box[0] - 0.5 < g.box[2] && g.box[1] < sl.box[3] && sl.box[1] < g.box[3];
  const near = items.filter((g) => g !== sl && holds(g) && meets(g)), small = near.filter((g) => !isCon(g) && g.size < scriptShare(ss) * top);
  const up = small.filter((g) => centreX(g) < cx && centreY(g) < cy), down = small.filter((g) => centreX(g) > cx && centreY(g) > cy);
  if (up.length && down.length) return { up, down, small: true };
  const high = near.filter((g) => centreX(g) < cx && centreY(g) < cy - SHIFTED * g.size), low = near.filter((g) => centreX(g) > cx && centreY(g) > cy + SHIFTED * g.size);
  if (!high.length || !low.length || Math.min(...low.map((g) => g.y)) - Math.max(...high.map((g) => g.y)) < CASE_APART * Math.max(...near.map((g) => g.size))) return null;
  const part = (seed: Item[], side: (t: Item) => boolean) => {
    const out = new Set(seed);
    for (let grown = true; grown;) {
      grown = false;
      for (const t of items) {
        if (t === sl || out.has(t) || !side(t) || !(holds(t) || (!isCon(t) && ".·⋅".includes(t.c[0]!)))) continue;
        const along = (h: Item) => Math.abs(t.y - h.y) < PART_LEVEL * h.size || (t.size < scriptShare(ss) * h.size && Math.abs(t.y - h.y) < 0.5 * h.size);   // (its baseline or a script's:
        if (![...out].some((h) => along(h) && Math.max(t.box[0] - h.box[2], h.box[0] - t.box[2]) <= PART_RUN * Math.max(t.size, h.size))) continue;         //  a mixed number's 41 stays out of ⅔)
        out.add(t); grown = true;
      }
    }
    return [...out];
  };
  return { up: part(high, (t) => centreX(t) < cx), down: part(low, (t) => centreX(t) > cx), small: false };
}
const PART_RUN = 0.3, PART_LEVEL = 0.15;   // em: a part's items this close along its line, this close to one baseline, run on

/** a case fraction: "½" set as a smaller digit raised at a slash's upper left and one lowered at its lower right (the
 *  slash a glyph or drawn: Higher 2014-2015 schemes' "E = ½ × 0·16 × 5000"), as one atom */
export function caseFractions(items: Item[], ctx: RowCtx, ref = 0): Item[] {
  for (;;) {                                          // (ref: the size it is set small against, where the line's own is no
    const glyphs = items.filter((t): t is MG => !isCon(t));   //  measure: a bracket pair's content)
    const top = Math.max(ref, ...mainOf(glyphs).map((g) => g.size));
    let made: Con | null = null, used: Item[] = [];
    for (const sl of glyphs.filter((g) => "/⁄".includes(g.c))) {
      const parts = caseParts(sl, items, top, ctx.ss);
      if (!parts) continue;
      const { up, down } = parts;
      const num = rowOf(up, ctx), den = rowOf(down, ctx);
      used = [sl, ...up, ...down];
      const box = boxOfItems(used);
      made = { kind: "c", node: { k: "case", num, den, slash: sl }, items: used, drawings: [], box, y: Math.max(...up.map((g) => g.y)), axis: (box[1] + box[3]) / 2,
        size: top, small: Math.max(...[...up, ...down].map((t) => t.size)) < scriptShare(ctx.ss) * top, alnum: true, line: sl.line, bars: [] };   // (at a script's size, a pile's row never: old Higher 2014 scheme Q5's (3x + 4)^{−³⁄₂})
      break;
    }
    if (!made) return items;
    const gone = new Set(used);
    items = [...items.filter((t) => !gone.has(t)), made];
  }
}

/** big operators (∫, ∑ larger than the line's text) with the small glyphs set over and under them, where no construct
 *  took them: left as glyphs they would set the line's size, its text read as scripts */
function bigOps(items: Item[], ctx: RowCtx): Item[] {
  const glyphs = items.filter((t): t is MG => !isCon(t)), text = glyphs.filter((g) => !BIG_OPS.includes(g.c)).map((g) => g.size);
  const body = text.length ? Math.max(...text) : 0;
  for (const op of glyphs.filter((g) => BIG_OPS.includes(g.c) && body && g.size > BIG * body)) {
    const small = items.filter((t) => t !== op && t.size < scriptShare(ctx.ss) * body);
    const lim = limitsOf(op, small, op.size / DISPLAY), all = [...lim.upper, ...lim.lower], used = new Set<Item>([op, ...all]);
    const box = boxOfItems([...used]);
    const con: Con = { kind: "c", node: { k: "bigop", op, height: op.ink[3] - op.ink[1], ...(lim.upper.length ? { upper: rowOf(lim.upper, ctx) } : {}), ...(lim.lower.length ? { lower: rowOf(lim.lower, ctx) } : {}) },
      items: [...used], drawings: [], box, y: op.y, axis: (op.box[1] + op.box[3]) / 2, size: body, small: false, alnum: all.some((t) => isCon(t) ? t.alnum : isAlnum(t.c)), line: op.line, bars: [] };
    items = [...items.filter((t) => !used.has(t)), con];
  }
  return items;
}
