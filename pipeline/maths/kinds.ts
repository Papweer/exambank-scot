// Which of a line's items are maths (docs/converter/4_formulas.md, "Which glyphs are maths (`kindsOf`)").
//   kindsOf(ln, input) -> each item's kind; stepBullet, stepNumber: a scheme's step, never a formula's

import { isAlpha, isDigit, isLower, isSpace, isUpper } from "../core/chars.ts";
import { BRACKET_PIECES, LOOKALIKES, STEP } from "../pdf/symbols.ts";
import { BIG_OPS, SCRIPT_SIZE } from "../text/rows.ts";
import { tallGlyph } from "./brackets.ts";
import type { ReadInput } from "./formulas.ts";
import { along, ch, examinerMark, FUNCTION_ROOM, lvOf, MATHS_ONLY, QUOTES, sp, STACK_TOUCH, touch, WORDS_TOO } from "./items.ts";
import { marks } from "./marks.ts";
import { conGlyphs, FUNCTIONS, isCon, type Item, type MG } from "./tree.ts";

const WORD_TOUCH = 0.2;             // em: and what follows it this close, its word's next letter
const GREEK_RUN = 3;                // letters: an italic run this short with a Greek letter in it is maths
const OPERATORS = "=+−-–×÷/()[]·∙⋅.,:<>≤≥≈±∝→←⇒…";   // (Word's maths types a minus as an en dash: old Higher 2013 scheme Q24's "V₂ – V₁")
const FORMULA = /^[\p{L}\p{N}_α-ωΑ-Ω]+([=+−\-×/()]+[\p{L}\p{N}_α-ωΑ-Ω()]*)+$/u;

export type Kind = "seed" | "maths" | "between" | "name" | "object" | null;   // (name: a function name's letters, joining only between, spaced as
                                    //  an operator is: functionWords; object: joins a formula at either end, of its equation object, and
                                    //  makes none: inObjects)
const examiners = (g: MG) => examinerMark(g.c, g.color);

/** each glyph of a line: "seed" (makes a formula), "maths" (joins at either end), "between" (joins only between), "name"
 *  (a function name's: between, spaced as an operator) or none; MathType's text-style words made text */
export function kindsOf(ln: readonly Item[], input: ReadInput): Kind[] {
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

function kindOf(g: Item, seeds: ReadonlySet<Item>, input: ReadInput): Kind {
  if (isCon(g)) return "seed";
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

/** ln[k] a scheme's step: a bullet with its number after it, in small digits ("•⁴"); the bullet alone is a sign ("a • b") */
export const stepBullet = (ln: readonly Item[], k: number) => {
  const t = ln[k]!;
  if (isCon(t) || !STEP.includes(t.c)) return false;
  let j = k + 1;
  while (j < ln.length && sp(ln[j]!)) j++;
  const n = ln[j];
  return !!n && !isCon(n) && isDigit(n.c) && n.size < SCRIPT_SIZE * t.size;
};
/** ln[k] a digit of a step's number: never its next formula's ("•¹⁰ T = 9·8"), though that may start with a digit ("•⁶ 0·03")
 *  or a prescript ("•¹ ¹³C_r"): the number's digits run on from its bullet, and are small */
export const stepNumber = (ln: readonly Item[], k: number) => {
  const t = ln[k]!;
  if (isCon(t) || !isDigit(t.c)) return false;
  let j = k - 1;
  for (; j >= 0; j--) { const h = ln[j]!; if (lvOf(h) * lvOf(t) < 0) continue; if (isCon(h) || !isDigit(h.c) || h.size !== t.size) break; }   // (past what stands under it: old Higher 2012 scheme Q21's •¹⁰ over a limit)
  while (j >= 0 && sp(ln[j]!)) j--;
  return j >= 0 && !isCon(ln[j]!) && STEP.includes((ln[j] as MG).c) && t.size < SCRIPT_SIZE * ln[j]!.size && stepBullet(ln, j);
};
