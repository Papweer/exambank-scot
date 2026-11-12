// Each formula's extent along its line (docs/converter/4_formulas.md, "The extent (`span`)"): grown right from its seed over
// formula glyphs and what lies between them, back left over what is set against it, its brackets settled.
//   formulasOn(ln, input, kinds?) -> each formula's members, in order along (kinds: its items', read on a longer line)

import { isAlnum, isAlpha, isDigit, isLower, isUpper } from "../core/chars.ts";
import { BIG_OPS } from "../text/rows.ts";
import type { ReadInput } from "./formulas.ts";
import { along, ch, FUNCTION_ROOM, inNumber, lvOf, MATHS_ONLY, num, QUOTES, sp, STACK_TOUCH, STOPS, touch, WORDS_TOO } from "./items.ts";
import { kindsOf, stepBullet, stepNumber, type Kind } from "./kinds.ts";
import { NEAR_BASE, RAISED } from "./rows.ts";
import { conGlyphs, FUNCTIONS, isCon, SIGNS_SPACED, type Item, type MG } from "./tree.ts";

const OPERATOR_ROOM = 0.35;         // em more a formula may leave beside an operator than the widest word space
const OPENING = "([", CLOSING = ")]";
const OPERAND_START = "−-–±";        // what a sign can act on, beside a number
const ACTS = new Set([...SIGNS_SPACED, "·", "∙", "⋅"]);   // signs that act on what follows them, the product dots too
const ANGLE_LETTERS = 3;            // an angle's name, cos DEF, at most
/** a kind a span grows over and can start from, at either end of it */
const growsOver = (k: Kind) => k === "seed" || k === "maths" || k === "object";

/** the line's formulas, each its members: kinds, then each span */
export function formulasOn(ln: readonly Item[], input: ReadInput, kinds: readonly Kind[] = kindsOf(ln, input)): Item[][] {
  const out: Item[][] = [], text: Item[] = [];
  let i = 0;
  while (i < ln.length) {
    if (!growsOver(kinds[i]!)) { text.push(ln[i]!); i++; continue; }
    const seed = i, s = span(ln, kinds, i, text, input);
    i = s.i;
    let last = s.last;
    // (its brackets settled, the span ends before its seed: a ")" it did not open dropped from its end. The seed is the
    // text's and the line goes on: without this the same glyphs came round for ever, AH Mechanics 2024 MS p21)
    if (last < seed) {
      text.push(...ln.slice(last + 1, seed + 1));
      i = seed + 1;
      continue;
    }
    const members = ln.slice(i, last + 1);
    let mathsy = 0, seeded = false;
    for (let m = i; m <= last; m++) { if (kinds[m] === "seed") seeded = true; if ((kinds[m] === "seed" || kinds[m] === "maths") && !sp(ln[m]!)) mathsy++; }
    // a sign with nothing of its own is the text's: ∑ heading a table's column
    const printed = members.filter((t) => !sp(t)), bare = printed.length === 1 && !isCon(printed[0]!) && BIG_OPS.includes(printed[0]!.c);
    if (!bare && (seeded || mathsy >= 2)) out.push(members);   // (MathType's: two glyphs or more)
    else text.push(...members);
    if (s.end) { text.push(s.end); last++; }
    i = last + 1;
  }
  return out;
}

/** set in a face only formulas use, or Symbol's (a sign MathType set: not a text face's) */
const formulaFace = (t: Item) => !isCon(t) && (MATHS_ONLY.includes(t.family) || t.family === "symbol");
// a small fraction set raised: an exponent, as rows.ts reads it, old Higher 2011's "log₂ x^{½}"
const baseOf = (a: Item, b: Item) => lvOf(a) === 0 && (isCon(b) ? !isCon(a) && b.small && b.axis < a.y - RAISED * a.size : lvOf(b) !== 0) && !sp(a) && touch(a, b);
const onLineLetter = (t: Item) => !isCon(t) && isAlpha(ch(t)) && lvOf(t) === 0;
/** ln[k] a letter on the line, none set against it before it */
const ownLetter = (ln: readonly Item[], k: number) => onLineLetter(ln[k]!) && !(k > 0 && onLineLetter(ln[k - 1]!) && touch(ln[k - 1]!, ln[k]!));
/** ln[i-1] a letter of its own and ln[i] its script, as near as a script stands (rows.ts), wider than glyphs set against each other: AH Statistics 2017 scheme Q8's σ², old AH Physics 2011's ω² */
const letterBase = (ln: readonly Item[], i: number) => !isCon(ln[i]!) && lvOf(ln[i]!) !== 0 && ownLetter(ln, i - 1) && along(ln[i]!)[0] - along(ln[i - 1]!)[1] <= NEAR_BASE * ln[i]!.size;
/** a script's run: never cut in two, old Higher 2011 Q3's u_{n+1}, its n the text's; a sign or digit between, no word's letters */
const sameScript = (a: Item, b: Item) => !sp(a) && lvOf(a) !== 0 && lvOf(a) === lvOf(b) && touch(a, b) && !(!isCon(a) && !isCon(b) && isAlpha(a.c) && isAlpha(b.c));
/** ln[i-1] a letter of its own against a bracket: what it takes, E(X), V(3X), P(A): AH Statistics 2024 scheme Q7's */
const nameOf = (ln: readonly Item[], i: number) => !isCon(ln[i]!) && ch(ln[i]!) === "(" && lvOf(ln[i]!) === 0 && ownLetter(ln, i - 1) && touch(ln[i - 1]!, ln[i]!);
/** ln[i] a prime set against ln[i-1], a letter of its own or a maths letter on the line, or a closing bracket: its base,
 *  the letter a formula starting at the prime left in the text (old Higher 2008 scheme Q6's A′(t), old AH 2007 scheme
 *  Q6's xf′(0), its italic f); never an upright word's last letter, its quote opening a formula (AH 2024
 *  scheme Q4's "of 'y = …'") */
const primeOn = (ln: readonly Item[], kinds: readonly Kind[], i: number) => !isCon(ln[i]!) && "'′″‴’".includes(ch(ln[i]!)) && !isCon(ln[i - 1]!)
  && ((onLineLetter(ln[i - 1]!) && (ownLetter(ln, i - 1) || kinds[i - 1] !== null || (ln[i - 1] as MG).it)) || ch(ln[i - 1]!) === ")") && touch(ln[i - 1]!, ln[i]!);
/** ln[i-1] a script set against ln[i] with nothing before it that claims it: its base, the scripts between them its too */
const prescript = (ln: readonly Item[], i: number) => {
  const a = ln[i - 1]!, b = ln[i]!;
  // digits stand further off their element: N5 Chemistry 2025 scheme Q7's ₅₄Xe
  if (lvOf(a) === 0 || lvOf(b) !== 0 || sp(a) || !(touch(a, b) || (num(a) && along(b)[0] - along(a)[1] <= STACK_TOUCH * Math.max(a.size, b.size)))) return false;
  let first = a;
  for (let k = i - 2; k >= 0; k--) {
    const t = ln[k]!;
    if (sp(t)) continue;
    if (lvOf(t) * lvOf(a) > 0) { first = t; continue; }
    return isCon(t) || !(isAlnum(t.c) || CLOSING.includes(t.c)) || !baseOf(t, first);   // (a sign or slash is no base: "¹³¹Xe / ₅₄Xe")
  }
  return true;
};
// a prescript under or over the one taken: ¹₀n's 0 with its 1
const stackedOn = (a: Item, b: Item) => lvOf(a) * lvOf(b) < 0 && Math.min(along(a)[1], along(b)[1]) - Math.max(along(a)[0], along(b)[0]) > 0;

/** a bold digit or bracket on the line (no script): a mark set in bold beside a formula ("(1)", old AH Mathematics
 *  2011's "1M"), the formula's only where its letters and digits are bold too (old AH Mathematics 2013's schemes
 *  reprint each question in bold: "y = −2, x = 3."; a formula of signs alone has no weight to share) */
const markWeight = (t: Item, members: readonly Item[]) => {
  if (isCon(t) || !t.b || t.lv !== 0 || !(isDigit(t.c) || "()".includes(t.c))) return false;
  const weighted = members.flatMap((m) => (isCon(m) ? [...conGlyphs(m)] : [m])).filter((m) => m.role !== "symbol" && isAlnum(m.c));
  return !weighted.length || weighted.some((m) => !m.b);
};

/** ln[k] stands further from what the span reached (prev) than a word space, more by a sign or before a function name
 *  spaced as an operator ("i sin θ", 0.37 em in old AH Mathematics' schemes). MathType leaves more room round = in display:
 *  one space glyph of its own is inside */
function pastRoom(ln: readonly Item[], kinds: readonly Kind[], i: number, k: number, prev: Item, widest: number): boolean {
  const g = ln[k]!, signed = SIGNS_SPACED.has(ch(g)) || SIGNS_SPACED.has(ch(prev)) || (kinds[k] === "name" && kinds[k - 1] !== "name");
  const gap = ln.slice(i, k + 1).filter((h) => sp(h) && along(h)[0] >= along(prev)[1] - 0.01);
  const own = gap.length === 1 && (gap[0] as MG).role === "maths" ? along(gap[0]!)[1] - along(gap[0]!)[0] : 0;
  return along(g)[0] - along(prev)[1] > (widest + (signed ? OPERATOR_ROOM : 0)) * Math.max(g.size, prev.size) + own;
}

/** ln[k] a script set against what the span reached, a typed space between at most, no word's letter: old Higher 2010
 *  scheme Q7's 16^{½P} */
const scriptAcross = (ln: readonly Item[], k: number, last: number, prev: Item) => {
  const g = ln[k]!;
  return lvOf(g) !== 0 && !isCon(g) && isAlnum(g.c) && ln.slice(last + 1, k).every(sp) && touch(prev, g) && !(k + 1 < ln.length && !sp(ln[k + 1]!) && touch(g, ln[k + 1]!));
};

/** ln[k] a script straight after the span's last item: no quotation mark, no word a construct took for its script, none on
 *  an ellipsis, no base (N5 Applications 2021 scheme Q1's "…³", a step's number) */
const scriptAfter = (ln: readonly Item[], k: number, last: number) =>
  lvOf(ln[k]!) !== 0 && k === last + 1 && !QUOTES.includes(ch(ln[k]!)) && !(isCon(ln[last]!) && scriptWord(ln, k)) && ch(ln[last]!) !== "…";

/** ln[k] what the sign the span has ended on acts on, a typed space before it: a number ("x = 41", no word's start: old
 *  Higher Chemistry 2014's "+ 3CO₂"), a minus; no bracket, which it may not close. Without a sign taken it stays the text's:
 *  "v = 3·0" in a text face */
function awaited(ln: readonly Item[], last: number, k: number): boolean {
  if ((!SIGNS_SPACED.has(ch(ln[last]!)) && nameEnds(ln, last) < 0) || lvOf(ln[k]!) !== lvOf(ln[last]!)) return false;
  if (OPERAND_START.includes(ch(ln[k]!))) return true;
  let j = k;
  while (j + 1 < ln.length && num(ln[j]!) && inNumber(ln[j]!, ln[j + 1]!)) j++;
  return num(ln[k]!) && !(j + 1 < ln.length && isAlpha(ch(ln[j + 1]!)) && touch(ln[j]!, ln[j + 1]!));
}

/** the first letter of the function's name the span ends on, -1 where it ends on none */
function nameEnds(ln: readonly Item[], last: number): number {
  let j = last;
  while (j > 0 && !isCon(ln[j - 1]!) && isAlpha(ch(ln[j - 1]!)) && lvOf(ln[j - 1]!) === 0 && touch(ln[j - 1]!, ln[j]!)) j--;
  const name = ln.slice(j, last + 1).map(ch).join("");
  return FUNCTIONS.has(name) && !WORDS_TOO.has(name) ? j : -1;
}

/** the end of the argument at ln[k] of the function's name a span ends on, in the text's face: a capital or two or three,
 *  an angle (old Higher Mathematics' sin A, cos DEF), or a Greek letter; -1 where it is none: a word's letters run on */
function argumentEnd(ln: readonly Item[], k: number): number {
  const letter = (m: number) => m < ln.length && !isCon(ln[m]!) && isAlpha(ch(ln[m]!)) && lvOf(ln[m]!) === 0;
  if (!letter(k) || !(isUpper(ch(ln[k]!)) || /[α-ω]/.test(ch(ln[k]!)))) return -1;
  let j = k;
  while (j - k + 1 < ANGLE_LETTERS && letter(j + 1) && isUpper(ch(ln[j + 1]!)) && touch(ln[j]!, ln[j + 1]!)) j++;
  return letter(j + 1) && touch(ln[j]!, ln[j + 1]!) ? -1 : j;
}

/** the last item of a span growing right from ln[i], over formula glyphs and what lies between them. Signs in the text's
 *  face it ends on, stopping at what they act on (a letter, digit or opening bracket the text keeps, no word's start), are
 *  the text's with it: N5 Engineering Science 2024 Q12's "(Ā + C)", its "+" set against the barred A with no space, the C
 *  a text's letter */
function grownRight(ln: readonly Item[], kinds: readonly Kind[], i: number, widest: number): number {
  let last = i, spaced = false, prev: Item | null = null;   // (prev: what reaches furthest of what it has passed)
  const against: [number, number][] = [];            // (the signs it took, each with the last before it)
  let stop = -1;                                     // (a text's item the span stopped at)
  for (let k = i + 1; k < ln.length; k++) {
    const g = ln[k]!, passed = ln[k - 1]!;
    if (!sp(passed) && (!prev || along(passed)[1] > along(prev)[1])) prev = passed;
    if (!prev) break;
    if (markWeight(g, ln.slice(i, k)) && !inNumber(prev, g)) break;   // (a mark in bold beside it)
    if (pastRoom(ln, kinds, i, k, prev, widest)) break;
    if (sp(g)) { if (!(g as MG).setBack) spaced = true; }
    else if (growsOver(kinds[k]!) || scriptAcross(ln, k, last, prev) || scriptAfter(ln, k, last)) { last = k; spaced = false; }
    else if (kinds[k] === "between" || kinds[k] === "name") {
      if (spaced && !awaited(ln, last, k)) continue;
      if (lvOf(g) === 0 && ACTS.has(ch(g)) && !formulaFace(g)) against.push([k, last]);   // (a formula face's sign is the formula's: "x=" before a word)
      last = k; spaced = false;
    } else {
      const end = nameEnds(ln, last) >= 0 ? argumentEnd(ln, k) : -1;
      if (end < 0) { stop = k; break; }
      last = k = end; spaced = false;
    }
  }
  const wordAt = (m: number) => isAlpha(ch(ln[m]!)) && m + 1 < ln.length && !isCon(ln[m + 1]!) && isAlpha(ch(ln[m + 1]!)) && touch(ln[m]!, ln[m + 1]!);
  if (stop >= 0 && !isCon(ln[stop]!) && (isAlnum(ch(ln[stop]!)) || OPENING.includes(ch(ln[stop]!))) && !wordAt(stop)) {   // (a word's start: a
                                                      // compound's hyphen or a sign before words, "x-axis", kept)
    while (against.length && against[against.length - 1]![0] === last && last > i) last = against.pop()![1];
  }
  // a prescript at its end takes what it stands on, N5 Chemistry 2025 scheme Q7's ₅₄Xe, an element's second letter with it
  if (last + 1 < ln.length && lvOf(ln[last]!) !== 0 && lvOf(ln[last + 1]!) === 0 && !isCon(ln[last + 1]!) && isUpper(ch(ln[last + 1]!)) && prescript(ln, last + 1)) {
    last++;
    const next = ln[last + 1];
    if (next && !isCon(next) && lvOf(next) === 0 && isLower(ch(next)) && touch(ln[last]!, next)) last++;
  }
  while (last > i && STOPS.includes(ch(ln[last]!)) && (last + 1 === ln.length || sp(ln[last + 1]!))) last--;   // (a sentence's stop)
  return last;
}

/** ln[i-1] a sign or bracket set against ln[i], "−9.8", "(2×", or before a construct a MathType sign: "γ = [fraction]", never
 *  a text face's "=" before Word's */
function signAgainst(ln: readonly Item[], kinds: readonly Kind[], i: number, widest: number): boolean {
  const a = ln[i - 1]!, b = ln[i]!;
  if (kinds[i - 1] !== "between" && kinds[i - 1] !== "name") return false;
  if (lvOf(a) !== 0 && lvOf(b) === 0 && CLOSING.includes(ch(a))) return false;
  if ((sp(a) && !(a as MG).setBack) || STOPS.includes(ch(a))) return false;
  return touch(a, b) || ((isCon(b) ? formulaFace(a) : formulaFace(b)) && reachesAcross(a, b, widest));
}

/** the span from ln[i] takes ln[i-1] going left: never a step's number, nor a mark in bold beside it; a digit of its number,
 *  the base of its script, or what is set against it */
function takesBack(ln: readonly Item[], kinds: readonly Kind[], i: number, last: number, widest: number): boolean {
  const a = ln[i - 1]!, b = ln[i]!;
  if (stepNumber(ln, i - 1) || stepBullet(ln, i - 1)) return false;
  if (inNumber(a, b)) return true;
  if (markWeight(a, ln.slice(i, last + 1))) return false;
  return baseOf(a, b) || prescript(ln, i) || stackedOn(a, b) || letterBase(ln, i) || sameScript(a, b) || nameOf(ln, i) || primeOn(ln, kinds, i) || signAgainst(ln, kinds, i, widest);
}

/** the formula a seed or maths glyph at ln[i] starts: grown right, then back left over what is set against it (the glyphs
 *  it takes back popped from text), its brackets settled */
function span(ln: readonly Item[], kinds: readonly Kind[], i: number, text: Item[], input: ReadInput): { i: number; last: number; end: Item | null } {
  const start = i, widest = input.widest;
  let last = grownRight(ln, kinds, i, widest);
  // a formula never ends at a drawn modulus's opening bar: it reaches the bar's partner over maths or a lone letter (old
  // Higher 2010 scheme Q4's |k|, its upright k a text's letter; old AH 2013 Q13's |f(x + 2)|, its bar 5.6 pt off the
  // f), and grows on from there; never over a word, a cell diagram's Ni²⁺(aq) between its bars
  for (let p = partnerOf(ln, kinds, last); p > last; p = partnerOf(ln, kinds, last)) last = grownRight(ln, kinds, p, widest);
  while (i > 0 && text.length && text[text.length - 1] === ln[i - 1] && takesBack(ln, kinds, i, last, widest)) { i--; text.pop(); }
  const n = functionBefore(ln, i, text);
  if (n) { text.splice(text.length - n, n); i -= n; }   // (a function name set against it: "sinθ")
  const b = bracketed(ln, kinds, start, i, last, text, widest);
  ({ i, last } = b);
  // (nor end inside a number; but a sentence's stop after a number a sign took past a space: "x < 2.")
  const spacedOff = (m: number) => { while (m > 0 && num(ln[m]!)) m--; return sp(ln[m]!); };
  const stop = (m: number) => STOPS.includes(ch(ln[m]!)) && spacedOff(m - 1) && !(m + 1 < ln.length && inNumber(ln[m]!, ln[m + 1]!));
  while (last + 1 < ln.length && inNumber(ln[last]!, ln[last + 1]!) && !stop(last + 1)) last++;
  return { i, last, end: b.end };
}

/** the closing partner of a drawn modulus's opening bar at ln[at], with only maths or a lone letter between them, or -1:
 *  a line's drawn bars pair in order, the first of each pair opening (drawnCharacters keeps only bars with a partner on
 *  their line: |u||v|'s four) */
function partnerOf(ln: readonly Item[], kinds: readonly Kind[], at: number): number {
  const letter = (m: number) => m >= 0 && m < ln.length && !isCon(ln[m]!) && isAlpha(ch(ln[m]!));
  const lone = (m: number) => letter(m) && lvOf(ln[m]!) === 0 && !(letter(m - 1) && touch(ln[m - 1]!, ln[m]!)) && !(letter(m + 1) && touch(ln[m]!, ln[m + 1]!));
  const bar = (m: number) => { const t = ln[m]!; return !isCon(t) && !!t.drawn && t.c === "|"; };
  if (!bar(at)) return -1;
  let n = 0;
  for (let k = 0; k < at; k++) if (bar(k)) n++;
  if (n % 2 === 1) return -1;                         // (a closing bar)
  for (let k = at + 1; k < ln.length; k++) {
    if (bar(k)) return k;
    if (!(sp(ln[k]!) || kinds[k] !== null || lone(k))) return -1;
  }
  return -1;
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
    // taken going left, or its seed: the formula starts after it, what lies before given back; never ending before its
    // seed: 2017 AH Mathematics Q14's "+(9"; 2019 Higher Physics scheme Q1's "(a = 32·96 (m s⁻²))", its unit the text's
    if (opened.length && opened[0]! <= start && opened[0]! < last) {
      text.push(...ln.slice(i, opened[0]! + 1));
      i = opened[0]! + 1;
      opened = opened.slice(1);
    }
    let cut = opened.length ? opened[0]! - 1 : last;
    while (cut > i && sp(ln[cut]!)) cut--;
    if (cut >= i) last = cut;
  }
  depth = depthOf(i, last);
  // the bracket it closes, set before it: "(y₂ − y₁)/(x₂ − x₁)"; what it holds the text's digits, signs and spaces:
  // "(16)^{3/2} =", 2016 AH Mechanics scheme Q7; "[(3 – 2x)", old Higher 2013 scheme Q5
  while (depth < 0) {
    let j = i;
    while (i < last && j > 0 && text[text.length - 1 - (i - j)] === ln[j - 1] && (num(ln[j - 1]!) || sp(ln[j - 1]!) || SIGNS_SPACED.has(ch(ln[j - 1]!))) && reachesAcross(ln[j - 1]!, ln[j]!, widest)) j--;
    if (j === 0 || text[text.length - 1 - (i - j)] !== ln[j - 1] || !OPENING.includes(ch(ln[j - 1]!)) || !reachesAcross(ln[j - 1]!, ln[j]!, widest)) break;
    text.length -= i - j + 1; i = j - 1; depth++;
  }
  // a closing bracket before its seed, its own open one not taken: a label's, Higher 2017 scheme Q5's "(a) PQ→ ="
  while (depth < 0 && i < start && CLOSING.includes(ch(ln[i]!))) {
    text.push(ln[i]!); i++; depth++;
    while (i < start && sp(ln[i]!)) text.push(ln[i++]!);   // (its space with it: "(a) 2 sin(x − 30)")
  }
  // (a bracket it did not open, at its end: the text's, "(or d = v̄t)" giving d=vt); never back past its seed,
  // where the next formula starts again: Higher Physics 2017 Q10's axis label "(×10⁶ m⁻¹)"
  while (depth < 0 && last > start && CLOSING.includes(ch(ln[last]!))) {
    last--; depth++;
    while (last > start && sp(ln[last]!)) last--;
  }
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
    // min, max: set against it, else words
    const named = word.map(ch).join(""), close = WORDS_TOO.has(named) ? touch(word[word.length - 1]!, ln[i]!)
      : along(ln[i]!)[0] - along(word[word.length - 1]!)[1] <= FUNCTION_ROOM * ln[i]!.size;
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
