// Which of a line's items are maths (docs/converter/4_formulas.md, "Which glyphs are maths (`kindsOf`)").
//   kindsOf(ln, input) -> each item's kind; stepBullet, stepNumber: a scheme's step, never a formula's

import { isAlnum, isAlpha, isDigit, isLower, isSpace, isUpper } from "../core/chars.ts";
import type { Family } from "../pdf/faces.ts";
import { BRACKET_PIECES, LOOKALIKES, STEP } from "../pdf/symbols.ts";
import { BIG_OPS, SCRIPT_SIZE } from "../text/rows.ts";
import { tallGlyph } from "./brackets.ts";
import type { ReadInput } from "./formulas.ts";
import { along, ch, examinerMark, FUNCTION_ROOM, lvOf, MATHS_ONLY, QUOTES, sp, STACK_TOUCH, STOPS, touch, WORDS_TOO } from "./items.ts";
import { marks } from "./marks.ts";
import { conGlyphs, FUNCTIONS, isCon, SIGNS_SPACED, type Item, type MG } from "./tree.ts";

const WORD_TOUCH = 0.2;             // em: and what follows it this close, its word's next letter
const PRODUCT_ROOM = 0.45;          // em: a product of letters stands this near what it follows (a word space; all the runs measured, less)
const GREEK_RUN = 3;                // letters: an italic run this short with a Greek letter in it is maths
const PRODUCT = 3;                  // letters: an italic word this short set against a formula is a product of letters, "dx", "IR", "Cxe³ˣ",
                                    // but for these, in the text's face in every course (of 545 runs measured against formulas)
const SMALL_WORDS = new Set(["all", "any", "and", "or", "as", "at", "by", "so", "if", "in", "is", "it", "of", "on", "to", "no", "an", "be", "we", "vs", "sf", "etc", "for", "AND", "OR"]);
const UNITS = new Set(["kN", "mm", "Nm", "kNm", "Nmm", "MNm", "kg", "kgs", "km", "kJ", "kW", "kV", "mW", "MW", "mA", "µA", "nF", "pF", "µF", "ms", "ns", "kΩ", "mol", "Hz", "kHz", "MHz", "cm", "nm", "mV", "VM"]);
const PITCH_LETTERS = 4;            // letters: a word set letter-spaced has this many at least (a map's label)
const PITCH_ALIKE = 0.05;           // em: and its gaps alike within this (a tracked word's: its advance boxes a constant apart)
const SAID = /^[a-z][aeiou][a-z]$/;   // a word's shape, said as one: "tie", "lac", "bit", "pos"; no letters' product but a power's base after a sign: "= ka^x"
const OPERATORS = "=+−-–×÷/()[]·∙⋅.,:<>≤≥≈±∝→←⇒…";   // (Word's maths types a minus as an en dash: old Higher 2013 scheme Q24's "V₂ – V₁")
const FORMULA = /^[\p{L}\p{N}_α-ωΑ-Ω]+([=+−\-×/()]+[\p{L}\p{N}_α-ωΑ-Ω()]*)+$/u;

// name: a function name's letters, joining only between, spaced as an operator is: functionWords; object: joins a
// formula at either end, of its equation object, and makes none: inObjects
export type Kind = "seed" | "maths" | "between" | "name" | "object" | null;
const examiners = (g: MG) => examinerMark(g.c, g.color);

const NAME = /^[A-Z]{2,3}$/, JOINING = new Set(["AND", "OR"]);   // (capitals name a line or an angle, "BC", "ADE", "RHS"; but a choice's words, and "ONLY")
const FUNCTION_ON = /^([a-z]+)[A-Za-z]$/;             // (a function's name and the letter it takes, set against it: "cosB")

/** each glyph of a line: "seed" (makes a formula), "maths" (joins at either end), "object" (joins at either end, makes none),
 *  "between" (joins only between), "name" (a function name's: between, spaced as an operator) or none; MathType's
 *  text-style words made text */
export function kindsOf(ln: readonly Item[], input: ReadInput): Kind[] {
  const seeds = new Set([...italicSeeds(ln), ...italicProducts(ln), ...stacked(ln)]);
  const kinds = ln.map((t) => kindOf(t, seeds, input));
  for (const [a, b] of setApartWords(ln, seeds)) for (let m = a; m < b; m++) kinds[m] = null;
  for (const [a, b] of pitchWords(ln)) for (let m = a; m < b; m++) kinds[m] = null;
  for (const [a, b] of functionWords(ln, kinds)) for (let m = a; m < b; m++) kinds[m] = "name";
  // an ellipsis takes no script, no base: a step's number after it, N5 Applications 2021 scheme Q1's "…³"
  ln.forEach((t, m) => { const next = ln[m + 1]; if (!isCon(t) && t.c === "…" && next && lvOf(next) !== 0) kinds[m] = "between"; });
  inObjects(ln, kinds);
  const after = markAfter(ln, input.body);
  if (after >= 0) kinds[after] = null;
  // a scheme's marks are the text's, "(1)" in stretched brackets too
  const mark = marks(ln.filter((t): t is MG => !isCon(t) && !sp(t)), input.ss, input.size);
  // a step's number in any face: Times in 2015 Higher's "•¹⁰ T = 9·8"
  ln.forEach((t, m) => { if (!isCon(t) && (mark.has(t) || stepBullet(ln, m) || stepNumber(ln, m))) kinds[m] = null; });
  stepByBullet(ln, input).forEach((m) => { kinds[m] = null; });
  return kinds;
}

/** the item, or -1, that is a scheme's mark set straight after an editor's formula: one digit in the text's face closing its
 *  line, after a construct, a closing bracket or a script in another face. Nothing else tells them apart: often the page's
 *  clip and transform hold them as one object (AH Physics 2017 scheme Q6's "… / 4πr²  1"). A sign before it makes it the
 *  sign's: "(p =) 4" */
function markAfter(ln: readonly Item[], body: Family | null): number {
  let m = ln.length - 1;
  while (m >= 0 && sp(ln[m]!)) m--;
  const g = ln[m], before = m > 0 ? ln.slice(0, m).reverse().find((t) => !sp(t)) : undefined;
  if (!g || !before || isCon(g) || !isDigit(g.c) || g.family !== body || lvOf(g) !== 0) return -1;
  if (!isCon(before) && lvOf(before) === 0 && !")]}".includes(before.c)) return -1;
  // (a script on a function's name: the digit is what it takes, log_a 9)
  let b = ln.lastIndexOf(before);
  while (b > 0 && (lvOf(ln[b]!) !== 0 || sp(ln[b]!))) b--;
  if (b < ln.lastIndexOf(before)) {
    let a = b;
    while (a > 0 && !isCon(ln[a - 1]!) && isAlpha(ch(ln[a - 1]!)) && lvOf(ln[a - 1]!) === 0) a--;
    if (FUNCTIONS.has(ln.slice(a, b + 1).map(ch).join(""))) return -1;
  }
  const printed = isCon(before) ? [...conGlyphs(before)].sort((a, b) => a.box[2] - b.box[2]) : [before as MG];
  return printed.some((h) => h.family === body && (isAlnum(h.c) || !isCon(before))) || printed.slice(-2).some((h) => SIGNS_SPACED.has(h.c)) ? -1 : m;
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
    // a stop keeps its rule: between, never opening one
    if (words.has(m) || examiners(t) || QUOTES.includes(t.c) || '".,;:'.includes(t.c) || onWord(m)) return;
    kinds[m] = "object";
  });
}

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
  // brackets and a modulus's bars drawn as shapes
  if (g.acc || g.cancel !== undefined || (g.drawn && "|(){}".includes(g.c)) || tallGlyph(g) || BIG_OPS.includes(g.c)) return "seed";
  if (g.c === "…" && g.family === "maths-extra") return "seed";   // (MathType's dots, a picture's: the house font's are heavier, N5 Applications 2021 scheme Q7's 346·36…)
  if (isSpace(g.c) || STOPS.includes(g.c)) return "between";
  // quotation marks are the text's, in whatever font: AH Mathematics 2025 scheme Q14's “P(x) = −2/x”
  if (QUOTES.includes(g.c)) return null;
  if (seeds.has(g)) return "seed";
  // MT Extra a symbol face as Symbol is, Word inserting from both into text: N5 Chemistry 2015 Q5's equation's ⇋, AH
  // Chemistry's state "(ℓ)"; MathType's own join the formula they stand in
  // (a piece of a bracket or of a long arrow's shaft, ⎯, is the formula's, whatever a text would draw for it: old Higher
  // Physics 2010 Q30's ⎯⎯→, read as dashes once ⎯ had a text lookalike)
  if (g.role === "symbol" || g.family === "maths-extra") return BRACKET_PIECES.includes(g.c) || g.c === "⎯" || !input.hasChar(LOOKALIKES[g.c] ?? g.c) ? "seed" : "between";
  // a prime marks what it follows, no formula of its own: Higher Biology revised 2013 scheme Q1's "3ʹ end", Cambria
  // Math's prime in an Arial line
  if ("′″‴ʹ".includes(g.c)) return "maths";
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
      // a part referred to by its question's number, "QUESTION 14(b)": its letter in the labels' italic
      if (i0 >= 2 && ch(line[i0 - 1]!) === "(" && ch(line[i1 + 1] ?? line[i1]!) === ")" && isDigit(ch(line[i0 - 2]!)) && lvOf(line[i0 - 2]!) === 0) continue;
      const near = [...line.slice(0, i0).reverse().filter((t) => !sp(t)).slice(0, 1), ...line.slice(i1 + 1).filter((t) => !sp(t)).slice(0, 1)];
      if (near.some((h) => isCon(h) || !h.it) && !near.some((h) => !isCon(h) && h.it && h.role === "text")) run.forEach((t) => seeds.add(t));
    // a Greek letter is no word's: old AH Physics 2011's mω²
    } else if ((FORMULA.test(s) && /[=+−\-×/]/.test(s) && !/[A-Za-z]{3,}/.test(s)) || (s.length <= GREEK_RUN && /[α-ω]/.test(s))) run.forEach((t) => seeds.add(t));
  }
  return seeds;
}

/** the italic words of a line (the text face) that are products of letters: no word or unit, PRODUCT letters at most, set
 *  within a word space after a formula's item, a digit, a closing bracket, a sign or a slash ("∫ … dx", "V = IR", "+ Cxe³ˣ",
 *  "ds/dt"); "at" only after a sign ("v = u + at"), elsewhere the word */
function italicProducts(line: readonly Item[]): Item[] {
  const out: Item[] = [], word = (t: Item) => !isCon(t) && t.role === "text" && (t as MG).it && isAlpha(ch(t)) && lvOf(t) === 0;
  for (let k = 0; k < line.length;) {
    if (!word(line[k]!)) { k++; continue; }
    let j = k + 1;
    while (j < line.length && word(line[j]!) && touch(line[j - 1]!, line[j]!)) j++;
    let b = k - 1;
    while (b >= 0 && sp(line[b]!)) b--;
    const w = line.slice(k, j).map(ch).join(""), before = b >= 0 ? line[b]! : null;
    const sign = !!before && (SIGNS_SPACED.has(ch(before)) || (ch(before) === "/" && w.length === 2));   // (dt, no Taq: "ds/dt", "DNA/Taq")
    const formula = !!before && (isCon(before) || before.role !== "text" || isDigit(ch(before)) || ")]".includes(ch(before)) || sign) && !(!isCon(before) && before.it);
    const next = j < line.length ? line[j]! : null, scripted = !!next && lvOf(next) !== 0 && !sp(next);
    if (w.length >= 2 && w.length <= PRODUCT && formula && (!SMALL_WORDS.has(w) || (w === "at" && sign)) && !UNITS.has(w) && (!SAID.test(w) || (sign && scripted))
        && along(line[k]!)[0] - along(before!)[1] <= PRODUCT_ROOM * line[k]!.size && !(next && word(next) && touch(line[j - 1]!, next))) {
      out.push(...line.slice(k, j));
      for (let m = j; m < line.length && lvOf(line[m]!) !== 0 && !sp(line[m]!); m++) out.push(line[m]!);   // (its scripts with it: Cxe³ˣ)
    }
    k = j;
  }
  return out;
}

/** scripts set one above the other (a superscript over a subscript: nuclear notation ²³⁸₉₂U, also after a base) and
 *  the base beside them: maths, since text runs cannot stack */
function stacked(line: readonly Item[]): Set<Item> {
  const out = new Set<Item>(), up = line.filter((t) => lvOf(t) > 0 && !sp(t)), down = line.filter((t) => lvOf(t) < 0 && !sp(t));
  for (const a of up) for (const b of down) if (along(a)[0] < along(b)[1] - 0.5 && along(b)[0] < along(a)[1] - 0.5) { out.add(a); out.add(b); }
  if (!out.size) return out;
  const printed = line.filter((t) => !sp(t)), stack = new Set(out);
  // ²⁰⁷₈₂Pb's P 2.0 pt on, 10 pt: old Higher Chemistry 2010 Q40
  const beside = (a: Item, b: Item) => along(b)[0] - along(a)[1] <= STACK_TOUCH * Math.max(a.size, b.size);
  const word = (k: number) => isLower(ch(printed[k]!)) && k + 1 < printed.length && lvOf(printed[k + 1]!) === 0 && isAlpha(ch(printed[k + 1]!))
    // old Higher Chemistry 2008 scheme Q5's ⁰₋₁e, the "or" after it 0.25 em on
    && along(printed[k + 1]!)[0] - along(printed[k]!)[1] < WORD_TOUCH * Math.max(printed[k]!.size, printed[k + 1]!.size);
  // the base beside the stack, touching it: before it (⁴₂He after "particle ") or after it, never a word's first letter
  // ("2 ¹₀n")
  printed.forEach((g, k) => {
    if (lvOf(g) !== 0) return;
    const before = k + 1 < printed.length && stack.has(printed[k + 1]!) && beside(g, printed[k + 1]!);
    const after = k > 0 && stack.has(printed[k - 1]!) && beside(printed[k - 1]!, g) && !word(k);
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
    const apart = (h: Item | null) => h === null || sp(h) || (STOPS.includes(ch(h)) && h === after);
    const w = line.slice(k, j).map(ch).join("");
    if (j - k >= 2 && apart(before) && apart(after) && !FUNCTIONS.has(w)) out.push([k, j]);
    k = j;
  }
  return out;
}

/** a word set letter-spaced: PITCH_LETTERS letters or more at one level and size, each apart from the next by gaps alike
 *  within PITCH_ALIKE em, [start, end) runs (Higher Environmental Science 2019 Q7's map label "M e d i t e r r a n e a n",
 *  read as a product of letters: ) */
function pitchWords(line: readonly Item[]): [number, number][] {
  const out: [number, number][] = [];
  const letter = (t: Item | undefined): t is MG => !!t && !isCon(t) && isAlpha(t.c) && t.lv === 0;
  for (let k = 0; k < line.length;) {
    if (!letter(line[k])) { k++; continue; }
    const run = [k], gaps: number[] = [];
    let j = k + 1;
    for (; j < line.length; j++) {
      const t = line[j]!;
      if (sp(t)) continue;
      const prev = line[run[run.length - 1]!] as MG;
      if (!letter(t) || Math.abs(t.size - prev.size) > 0.1) break;
      const gap = (along(t)[0] - along(prev)[1]) / t.size;
      if (touch(prev, t) || (gaps.length && Math.abs(gap - gaps[0]!) > PITCH_ALIKE)) break;
      gaps.push(gap); run.push(j);
    }
    if (run.length >= PITCH_LETTERS && Math.max(...gaps) - Math.min(...gaps) <= PITCH_ALIKE) out.push([k, run[run.length - 1]! + 1]);
    k = run.length > 1 ? run[run.length - 1]! + 1 : k + 1;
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
    if (FUNCTIONS.has(word) && !WORDS_TOO.has(word) && !(letter(k - 1) && touch(ln[k - 1]!, ln[k]!)) && next < ln.length && kinds[next] !== null && !STOPS.includes(ch(ln[next]!))
        && along(ln[next]!)[0] - along(ln[j - 1]!)[1] <= FUNCTION_ROOM * ln[next]!.size) out.push([k, j]);
    k = j;
  }
  return out;
}

/** a step's number by its bullet anywhere in the region, as the constructs' and axis' page-pool tests take it (its first
 *  digit's left edge within half a bullet of the bullet's right, within a bullet's height), its digits smaller than the
 *  line's text: the bullet off the formula's line (Higher Mathematics 2015 scheme Q5's •⁸, the formula set 5 pt over its
 *  bullet), or no smaller than its number (Q8's •⁶, both 6.96 pt), ; a full-size digit by a bullet is the
 *  formula's (2017 scheme Q10's "0") -> the digits' indexes */
function stepByBullet(ln: readonly Item[], input: ReadInput): number[] {
  const g = input.pg.glyphs, bullets = input.glyphs.filter((k) => STEP.includes(g.c[k]!));
  const text = ln.filter((t): t is MG => !isCon(t) && !sp(t) && lvOf(t) === 0 && !isDigit(t.c)).map((t) => t.size).sort((a, b) => a - b);
  if (!bullets.length || !text.length) return [];
  const size = text[text.length >> 1]!, small = (t: Item): t is MG => !isCon(t) && isDigit(t.c) && t.size < SCRIPT_SIZE * size, out: number[] = [];
  for (let m = 0; m < ln.length; m++) {
    const t = ln[m]!;
    if (!small(t) || (m > 0 && small(ln[m - 1]!) && touch(ln[m - 1]!, t))) continue;   // (a number's first digit)
    if (!bullets.some((b) => Math.abs(t.box[0] - g.box[4 * b + 2]!) <= 0.5 * g.size[b]! && Math.abs(t.y - g.y[b]!) <= g.size[b]!)) continue;
    for (let j = m; j < ln.length && small(ln[j]!) && (j === m || touch(ln[j - 1]!, ln[j]!)); j++) out.push(j);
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
  // past what stands under it: old Higher 2012 scheme Q21's •¹⁰ over a limit
  for (; j >= 0; j--) { const h = ln[j]!; if (lvOf(h) * lvOf(t) < 0) continue; if (isCon(h) || !isDigit(h.c) || h.size !== t.size) break; }
  while (j >= 0 && sp(ln[j]!)) j--;
  return j >= 0 && !isCon(ln[j]!) && STEP.includes((ln[j] as MG).c) && t.size < SCRIPT_SIZE * ln[j]!.size && stepBullet(ln, j);
};
