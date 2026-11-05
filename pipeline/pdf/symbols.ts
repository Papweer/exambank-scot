// Characters as the papers encode them (docs/converter/1_reading.md, "What the text layer says"): the
// Adobe Symbol encoding (Symbol fonts read as ASCII or Latin-1, and private-use codes F020-F0FF in any font),
// MathType's maths-extra face and the dingbat faces in theirs, the chemistry society's arrows, the pieces of tall
// brackets; codes that print nothing or name nothing.
//   fontChar(ch, encoding) -> the character it stands for, null when unknown
//   symbolChar(ch, inSymbolFont), dingbatChar(ch, encoding)
//   blankCode(cp), isUnnamed(ch); BINARY, RELATIONS
//   PIECES, CLOSING: tall brackets' pieces, left and right; BRACKET_OF: the bracket each builds; BRACKET_PIECES, TOPS,
//   FEET; INTEGRAL_PIECES: a tall integral's

import { CLS, cls } from "../core/chars.ts";
import tables from "../../shared/symbols.json" with { type: "json" };

export type Encoding = "symbol" | "maths-extra" | "euclid-one" | "double-struck" | "wingdings" | "wingdings2" | "wingdings3" | "chem" | null;

// the tables are shared/symbols.json's, which tools/symbols.py reads too
const T = tables as { symbol: Record<string, string>; pieces: string; closing: string; integralPieces: string;
  symbolPieces: { pieces: string; closing: string; integral: string }; privateUse: { pieces: string; closing: string; more: Record<string, string> };
  wingdings: Record<string, string>; wingdings2: Record<string, string>; wingdings3: Record<string, string>;
  mathsExtra: Record<string, string[]>; euclidOne: Record<string, string>; chem: Record<string, string> };
const codes = (t: Record<string, string>) => new Map(Object.entries(t).map(([k, v]) => [Number(k), v]));
const SYMBOL = codes(T.symbol);
for (let c = 0x20; c < 0x7F; c++) if (!SYMBOL.has(c)) SYMBOL.set(c, String.fromCharCode(c));   // (ASCII keeps its meaning)
// the pieces of tall brackets (top, extension, bottom) in the Symbol encoding and in the private-use range the fonts
// also use for them: a stack of pieces is one bracket
export const PIECES = T.pieces;
export const CLOSING = T.closing;
export const INTEGRAL_PIECES = T.integralPieces;
/** each tall bracket's piece -> the bracket it builds (each three pieces one bracket's, top down; the brace's extender ⎪
 *  either brace's: null) */
export const BRACKET_OF: Readonly<Record<string, string | null>> = Object.fromEntries([
  ...[...PIECES].map((c, i) => [c, i < 9 ? "([{"[Math.floor(i / 3)]! : null]), ...[...CLOSING].map((c, i) => [c, ")]}"[Math.floor(i / 3)]!])]);
export const BRACKET_PIECES = PIECES + CLOSING;
const TRIPLES = [PIECES, CLOSING].flatMap((s) => [0, 3, 6].map((i) => s.slice(i, i + 3)));   // (each bracket's top, middle, foot)
export const TOPS = TRIPLES.map((t) => t[0]).join(""), FEET = TRIPLES.map((t) => t[2]).join("");
export const EXTENDERS = TRIPLES.slice(0, 2).concat(TRIPLES.slice(3, 5)).map((t) => t[1]).join("") + "⎪";   // (a round or square bracket's middles; a brace's)
const run = (from: string, chars: string) => [...chars].map((c, i) => [Number(from) + i, c] as [number, string]);
for (const [o, c] of [...run(T.symbolPieces.pieces, PIECES), ...run(T.symbolPieces.closing, CLOSING), ...run(T.symbolPieces.integral, INTEGRAL_PIECES)]) SYMBOL.set(o, c);
const PUA_PIECES = new Map([...run(T.privateUse.pieces, PIECES), ...run(T.privateUse.closing, CLOSING), ...codes(T.privateUse.more)]);

// the dingbat faces' codes the schemes use (private-use F0xx or the low code); a code missing here is unnamed, never
// Symbol's (Higher Graphic Communication 2025's ★ read "↔")
const WINGDINGS = codes(T.wingdings), WINGDINGS2 = codes(T.wingdings2), WINGDINGS3 = codes(T.wingdings3);
// MathType's maths-extra face: its codes and what they show (a code not here is no Symbol character either)
const MATHS_EXTRA = new Map(Object.entries(T.mathsExtra).map(([k, [, c]]) => [Number(k), c!]));
// MathType's Euclid Math One: its codes the papers print, each read off its glyph (a code not here is unnamed, no Symbol
// character: revised AH Chemistry 2015 Q10's single electrons, ↿, read "≡")
const EUCLID_ONE = codes(T.euclidOne);
// the chemistry society's font: its text layer names its arrows (and its π, "ɰ": revised AH Chemistry 2015 Q10's π*) by
// other characters' codes, alike in every subset
const CHEM = new Map(Object.entries(T.chem));
// MathType's Euclid Math Two: its capitals are the double-struck ones (Higher Mathematics 2017-2021's "k ∈ ℝ", read "R")
const DOUBLE_STRUCK: Readonly<Record<string, string>> = { C: "ℂ", H: "ℍ", N: "ℕ", P: "ℙ", Q: "ℚ", R: "ℝ", Z: "ℤ" };
const doubleStruck = (ch: string) => DOUBLE_STRUCK[ch] ?? String.fromCodePoint(0x1D538 + ch.charCodeAt(0) - 0x41);

// what sqa-font draws for a sign it lacks: the text's, not a formula's (Higher Graphic Communication 2026 Q3's key; an emoji
// else; Segoe UI Symbol's heavy tick, AH Biology 2022 scheme Q9's), and the character a font's map names for the glyph
// it prints, another script's lookalike (: in the site's data, drawn in a browser's fallback font): AH Biology's
// food chains' ➝ and ➞, N5 Chemistry 2017 Q15's Cyrillic е for an electron's e, Higher Engineering Science's Ɵ (tan θ),
// Є (strain, ε = Δl/l) and ƞ (efficiency η), a Hebrew maqaf, a modifier minus and a figure dash printing minuses ("OH⁻",
// "P(−1.2"), a Hebrew paseq a cell's bar ("Cr(s)|"), an Armenian apostrophe a closing quote, ⎯ a dash before a line. Not a
// lookalike but the font's to add: old Higher Mathematics 2011's red ⌃, an examiner's small raised caret (as ∧, full size on
// the line, its lines 2.7 to 3.8 pt off their row), the heavy ✘ (as ✗, drawn lighter than printed), ♂ and ♀
export const LOOKALIKES: Readonly<Record<string, string>> = { "Ʌ": "Λ", "Ʃ": "Σ", "➔": "→", "⚫": "●", "◼": "■", "✔": "✓", "ʹ": "′",
  "➝": "→", "➞": "→", "е": "e", "Ɵ": "θ", "Є": "ε", "ƞ": "η", "־": "−", "˗": "−", "‒": "−", "׀": "|", "՚": "’", "⎯": "—" };

export const STEP = "•●";           // a scheme's step: its number is the script after it

const low = (o: number) => (o >= 0xF000 && o <= 0xF0FF ? o - 0xF000 : o);

export function fontChar(ch: string, encoding: Encoding): string | null {
  const o = ch.codePointAt(0)!;
  if (encoding === "maths-extra" && ((o >= 0xF020 && o <= 0xF0FF) || (o >= 0x20 && o <= 0xFF))) return MATHS_EXTRA.get(low(o)) ?? null;
  if (encoding === "euclid-one" && ((o >= 0xF020 && o <= 0xF0FF) || (o >= 0x20 && o <= 0xFF))) return EUCLID_ONE.get(low(o)) ?? null;
  if (encoding === "chem") return CHEM.get(ch) ?? ch;
  if (encoding === "double-struck" && o >= 0x41 && o <= 0x5A) return doubleStruck(ch);
  const hit = dingbatChar(ch, encoding);
  if (hit === null && (encoding === "wingdings" || encoding === "wingdings2" || encoding === "wingdings3")
    && ((o >= 0xF021 && o <= 0xF0FF) || (o >= 0x21 && o <= 0xFF)) && o !== 0xA0) return null;   // (unnamed)
  return hit ?? symbolChar(ch, encoding === "symbol");
}

export function dingbatChar(ch: string, encoding: Encoding): string | null {
  const table = encoding === "wingdings" ? WINGDINGS : encoding === "wingdings2" ? WINGDINGS2 : encoding === "wingdings3" ? WINGDINGS3 : null;
  return table?.get(low(ch.codePointAt(0)!)) ?? null;
}

/** private-use F020-F0FF is the Symbol encoding at face value (in any font: CID fonts carry them too); F8EB-F8FE the
 *  pieces of tall brackets; a Symbol font read as ASCII or Latin-1 is Symbol's (q is θ; ê is ⎢: it has no accents) */
export function symbolChar(ch: string, inSymbolFont: boolean): string | null {
  const o = ch.codePointAt(0)!;
  const piece = PUA_PIECES.get(o);
  if (piece !== undefined) return piece;
  if (o >= 0xF020 && o <= 0xF0FF) return SYMBOL.get(o - 0xF000) ?? null;
  if (inSymbolFont && ch === "-") return "−";
  if (inSymbolFont && o === 0xB4) return "×";      // (WinAnsi's acute, which Symbol has not: its × written as Latin)
  if (inSymbolFont && ((o >= 0x41 && o <= 0x5A) || (o >= 0x61 && o <= 0x7A))) return SYMBOL.get(o) ?? ch;
  if (inSymbolFont && o >= 0xC0 && o <= 0xFF && o !== 0xD7 && o !== 0xF7) return SYMBOL.get(o) ?? ch;
  return ch;
}

/** a code for what prints nothing: a space, a format character or a default-ignorable one (a glyph so coded that has
 *  ink is unnamed: AH 2018's decimal points coded U+200B) */
export function blankCode(cp: number): boolean {
  return cp === 32 || (cls(cp) & (CLS.CF | CLS.IGNORABLE)) !== 0;
}

/** a character the PDF could not name: U+FFFD, a control code, or a private-use code no table explains (a name of
 *  several characters, a ligature named by place, is a name) */
export function isUnnamed(ch: string): boolean {
  if ([...ch].length !== 1) return false;
  const o = ch.codePointAt(0)!;
  return ch === "�" || o < 32 || (o >= 0x7F && o < 0xA0) || (o >= 0xE000 && o <= 0xF8FF && !PUA_PIECES.has(o));
}

/** Greek capitals drawn as Latin ones, by the Latin letter each looks like (typed for it in a Latin word) */
export const TWINS: Readonly<Record<string, string>> = Object.fromEntries([..."ΑΒΕΖΗΙΚΜΝΟΡΤΥΧ"].map((c, i) => [c, "ABEZHIKMNOPTYX"[i]!]));
export const BINARY = new Set("=+−-×÷±∓≈→←≤≥∝⇒≠≡<>∼⟶⟹");   // MathJax spaces them; no scripts; never a line's last
export const RELATIONS = new Set("=≈≠<>≤≥→←↔⇒⇐⇔∝≡∼");
