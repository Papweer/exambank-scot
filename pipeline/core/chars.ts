// Character classes with Python's meaning, read from a table frozen from CPython 3.14 (shared/chars.json, made once from
// CPython's str predicates): JavaScript's \p{…} and \s differ ("²" and "①" are digits to Python; U+001C-U+001F and U+0085
// are spaces to Python, U+FEFF is not).
//   cls(cp): a code point's class bits, CLS names them
//   isAlpha(s), isDigit(s), isAlnum(s), isSpace(s), isUpper(s), isLower(s): Python's str predicates on a whole string
//     (false for "")
//   strip(s), split(s): Python's strip() and split() with no arguments
//   isSelector(c): a variation selector (U+FE00-FE0F), part of the character before it: a sign's printed variant
//   isMathAlphanumeric(c), mathAlnum(c), mathBold(c): the mathematical alphanumerics (U+1D400-1D7FF, as Cambria Math
//     sets a Word equation's letters): in the block; the letter or digit one styles, bold and italic; a letter's bold

import path from "node:path";
import { readJson } from "./json.ts";
import { ROOT } from "./root.ts";

export const CLS = {
  ALPHA: 1 << 0, DIGIT: 1 << 1, DECIMAL: 1 << 2, NUMERIC: 1 << 3, SPACE: 1 << 4, UPPER: 1 << 5, LOWER: 1 << 6,
  TITLE: 1 << 7,                                   // general category Lt
  CF: 1 << 8, IGNORABLE: 1 << 9,                   // format characters; Default_Ignorable_Code_Point
  L: 1 << 10, M: 1 << 11, N: 1 << 12, P: 1 << 13, S: 1 << 14, Z: 1 << 15, C: 1 << 16,   // the category's first letter
} as const;

const NAMES: Record<string, number> = {
  alpha: CLS.ALPHA, digit: CLS.DIGIT, decimal: CLS.DECIMAL, numeric: CLS.NUMERIC, space: CLS.SPACE, upper: CLS.UPPER,
  lower: CLS.LOWER, title: CLS.TITLE, cf: CLS.CF, ignorable: CLS.IGNORABLE,
  cat_L: CLS.L, cat_M: CLS.M, cat_N: CLS.N, cat_P: CLS.P, cat_S: CLS.S, cat_Z: CLS.Z, cat_C: CLS.C,
};

const bmp = new Uint32Array(0x10000);
const astralStart: number[] = [], astralBits: number[] = [];   // segments above the BMP: start code point, bits

{
  // A sweep over the ranges' ends: a class's ranges never touch, so each end flips its bit, and between two ends the
  // bits hold (every code point has a category, so the segments cover all of them).
  const table = readJson<{ ranges: Record<string, [number, number][]> }>(path.join(ROOT, "shared", "chars.json"));
  const at: number[] = [], flip: number[] = [];
  for (const [name, list] of Object.entries(table.ranges)) {
    const bit = NAMES[name];
    if (bit === undefined) throw new Error(`shared/chars.json: unknown class ${name}`);
    for (const r of list) at.push(r[0], r[1] + 1), flip.push(bit, bit);
  }
  const order = Array.from(at.keys()).sort((i, j) => at[i]! - at[j]!);
  let bits = 0;
  for (let k = 0; k < order.length;) {
    const start = at[order[k]!]!;
    while (k < order.length && at[order[k]!] === start) bits ^= flip[order[k++]!]!;
    const end = k < order.length ? at[order[k]!]! : 0x110000;
    if (start < 0x10000) bmp.fill(bits, start, Math.min(end, 0x10000));
    if (end > 0x10000 && start < 0x110000 && astralBits[astralBits.length - 1] !== bits) {
      astralStart.push(Math.max(start, 0x10000)); astralBits.push(bits);
    }
  }
}

export function cls(cp: number): number {
  if (cp < 0x10000) return bmp[cp]!;
  let lo = 0, hi = astralStart.length - 1;          // (the last segment starting at or before cp)
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1;
    if (astralStart[mid]! <= cp) lo = mid; else hi = mid - 1;
  }
  return astralBits[lo]!;
}

/** every code point of a non-empty string has one of the bits */
function every(s: string, bits: number): boolean {
  if (s.length === 0) return false;
  for (let i = 0; i < s.length; i++) {
    const cp = s.codePointAt(i)!;
    if (cp > 0xFFFF) i++;
    if (!(cls(cp) & bits)) return false;
  }
  return true;
}

export const isAlpha = (s: string): boolean => every(s, CLS.ALPHA);
export const isDigit = (s: string): boolean => every(s, CLS.DIGIT);
export const isAlnum = (s: string): boolean => every(s, CLS.ALPHA | CLS.NUMERIC);   // (decimal ⊂ digit ⊂ numeric)
export const isSpace = (s: string): boolean => every(s, CLS.SPACE);
export const isSelector = (c: string): boolean => c.length === 1 && c >= "\ufe00" && c <= "\ufe0f";
/** a circled number or capital, ① to ⑳, Ⓐ to Ⓩ: printed as a character in a drawn ring, set in sqa-font's own (another
 *  size by design: the checks leave a text holding one alone) */
export const CIRCLED = /[\u2460-\u2473\u24B6-\u24CF]/;
/** a bracket set with its x axis reversed reads as its mirror (old Higher Biology's "}" printed as a mirrored "{") */
export const MIRRORED: Readonly<Record<string, string>> = { "(": ")", ")": "(", "[": "]", "]": "[", "{": "}", "}": "{", "<": ">", ">": "<" };

/** a right-to-left script's character */
export const RTL = /[\p{Script=Arabic}\p{Script=Hebrew}]/u;

export const isMathAlphanumeric = (c: string): boolean => { const o = c.codePointAt(0) ?? 0; return o >= 0x1d400 && o <= 0x1d7ff; };

/** a mathematical alphanumeric character as the letter or digit it styles and whether it is bold and italic ("𝑘" k
 *  italic, "𝐚" a bold); null for another (script, fraktur, double-struck, sans, monospace) or none */
export function mathAlnum(c: string): { c: string; b: boolean; i: boolean } | null {
  const o = c.codePointAt(0)!, plain = () => c.normalize("NFKC");
  if (o === 0x210e) return { c: "h", b: false, i: true };   // (italic h: Planck's constant, the italic alphabet's gap)
  for (const [from, each] of [[0x1d400, 52], [0x1d6a8, 58]] as const) {   // (Latin, Greek: bold, italic, bold italic)
    const n = Math.floor((o - from) / each);
    if (o >= from && n < 3) return { c: plain(), b: n !== 1, i: n > 0 };
  }
  return o >= 0x1d7ce && o <= 0x1d7d7 ? { c: plain(), b: true, i: false } : null;   // (bold digits)
}

/** a Latin or Greek letter's mathematical bold ("i" -> "𝐢"); another character as it is */
export function mathBold(c: string): string {
  const o = c.codePointAt(0)!;
  if (o >= 0x41 && o <= 0x5A) return String.fromCodePoint(0x1D400 + o - 0x41);
  if (o >= 0x61 && o <= 0x7A) return String.fromCodePoint(0x1D41A + o - 0x61);
  if (o >= 0x391 && o <= 0x3A9 && o !== 0x3A2) return String.fromCodePoint(0x1D6A8 + o - 0x391);
  if (o >= 0x3B1 && o <= 0x3C9) return String.fromCodePoint(0x1D6C2 + o - 0x3B1);
  return c;
}

/** Python's isupper and islower: no character of the other case or titlecase, and at least one of this case */
function cased(s: string, want: number, against: number): boolean {
  let seen = false;
  for (let i = 0; i < s.length; i++) {
    const cp = s.codePointAt(i)!;
    if (cp > 0xFFFF) i++;
    const bits = cls(cp);
    if (bits & against) return false;
    if (bits & want) seen = true;
  }
  return seen;
}

export const isUpper = (s: string): boolean => cased(s, CLS.UPPER, CLS.LOWER | CLS.TITLE);
export const isLower = (s: string): boolean => cased(s, CLS.LOWER, CLS.UPPER | CLS.TITLE);

// (every Python space is in the BMP, so code units are enough)
const space = (s: string, i: number): boolean => (bmp[s.charCodeAt(i)]! & CLS.SPACE) !== 0;

export function strip(s: string): string {
  let a = 0, b = s.length;
  while (a < b && space(s, a)) a++;
  while (b > a && space(s, b - 1)) b--;
  return a === 0 && b === s.length ? s : s.slice(a, b);
}

export function split(s: string): string[] {
  const out: string[] = [];
  let start = -1;
  for (let i = 0; i <= s.length; i++) {
    if (i < s.length && !space(s, i)) { if (start < 0) start = i; }
    else if (start >= 0) { out.push(s.slice(start, i)); start = -1; }
  }
  return out;
}
