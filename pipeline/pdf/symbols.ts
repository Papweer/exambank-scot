// Characters as the papers encode them (docs/converter/1_reading.md, "What the text layer says"; from symbols.py): the
// Adobe Symbol encoding (Symbol fonts read as ASCII or Latin-1, and private-use codes F020-F0FF in any font),
// MathType's maths-extra face and the dingbat faces in theirs, the chemistry society's arrows, the pieces of tall
// brackets; codes that print nothing or name nothing.
//   fontChar(ch, encoding) -> the character it stands for, null when unknown
//   symbolChar(ch, inSymbolFont), dingbatChar(ch, encoding)
//   blankCode(cp), isUnnamed(ch); BINARY, RELATIONS
//   PIECES, CLOSING: tall brackets' pieces, left and right; BRACKET_OF: the bracket each builds; BRACKET_PIECES, TOPS,
//   FEET; INTEGRAL_PIECES: a tall integral's

import { CLS, cls } from "../core/chars.ts";

export type Encoding = "symbol" | "maths-extra" | "wingdings" | "wingdings2" | "wingdings3" | "chem" | null;

const SYMBOL = new Map<number, string>([
  [0x22, "∀"], [0x24, "∃"], [0x27, "∋"], [0x2A, "∗"], [0x2D, "−"], [0x40, "≅"], [0x41, "Α"], [0x42, "Β"], [0x43, "Χ"],
  [0x44, "Δ"], [0x45, "Ε"], [0x46, "Φ"], [0x47, "Γ"], [0x48, "Η"], [0x49, "Ι"], [0x4A, "ϑ"], [0x4B, "Κ"], [0x4C, "Λ"],
  [0x4D, "Μ"], [0x4E, "Ν"], [0x4F, "Ο"], [0x50, "Π"], [0x51, "Θ"], [0x52, "Ρ"], [0x53, "Σ"], [0x54, "Τ"], [0x55, "Υ"],
  [0x56, "ς"], [0x57, "Ω"], [0x58, "Ξ"], [0x59, "Ψ"], [0x5A, "Ζ"], [0x5C, "∴"], [0x5E, "⊥"], [0x60, "‾"], [0x61, "α"],
  [0x62, "β"], [0x63, "χ"], [0x64, "δ"], [0x65, "ε"], [0x66, "φ"], [0x67, "γ"], [0x68, "η"], [0x69, "ι"], [0x6A, "ϕ"],
  [0x6B, "κ"], [0x6C, "λ"], [0x6D, "μ"], [0x6E, "ν"], [0x6F, "ο"], [0x70, "π"], [0x71, "θ"], [0x72, "ρ"], [0x73, "σ"],
  [0x74, "τ"], [0x75, "υ"], [0x76, "ϖ"], [0x77, "ω"], [0x78, "ξ"], [0x79, "ψ"], [0x7A, "ζ"], [0x7E, "∼"], [0xA1, "ϒ"],
  [0xA2, "′"], [0xA3, "≤"], [0xA4, "⁄"], [0xA5, "∞"], [0xA6, "ƒ"], [0xAB, "↔"], [0xAC, "←"], [0xAD, "↑"], [0xAE, "→"],
  [0xAF, "↓"], [0xB0, "°"], [0xB1, "±"], [0xB2, "″"], [0xB3, "≥"], [0xB4, "×"], [0xB5, "∝"], [0xB6, "∂"], [0xB7, "•"],
  [0xB8, "÷"], [0xB9, "≠"], [0xBA, "≡"], [0xBB, "≈"], [0xBC, "…"], [0xC4, "⊗"], [0xC5, "⊕"], [0xC6, "∅"], [0xC7, "∩"],
  [0xC8, "∪"], [0xC9, "⊃"], [0xCA, "⊇"], [0xCB, "⊄"], [0xCC, "⊂"], [0xCD, "⊆"], [0xCE, "∈"], [0xCF, "∉"], [0xD0, "∠"],
  [0xD1, "∇"], [0xD5, "∏"], [0xD6, "√"], [0xD7, "⋅"], [0xD8, "¬"], [0xD9, "∧"], [0xDA, "∨"], [0xDB, "⇔"], [0xDC, "⇐"],
  [0xDD, "⇑"], [0xDE, "⇒"], [0xDF, "⇓"], [0xE5, "∑"], [0xF2, "∫"], [0xBE, "⎯"],   // (0xBE: a long arrow's shaft)
]);
for (let c = 0x20; c < 0x7F; c++) if (!SYMBOL.has(c)) SYMBOL.set(c, String.fromCharCode(c));   // (ASCII keeps its meaning)
// the pieces of tall brackets (top, extension, bottom) in the Symbol encoding and in the private-use range the fonts
// also use for them: a stack of pieces is one bracket
export const PIECES = "⎛⎜⎝⎡⎢⎣⎧⎨⎩⎪";
export const CLOSING = "⎞⎟⎠⎤⎥⎦⎫⎬⎭";
export const INTEGRAL_PIECES = "⌠⎮⌡";
/** each tall bracket's piece -> the bracket it builds (each three pieces one bracket's, top down; the brace's extender ⎪
 *  either brace's: null) */
export const BRACKET_OF: Readonly<Record<string, string | null>> = Object.fromEntries([
  ...[...PIECES].map((c, i) => [c, i < 9 ? "([{"[Math.floor(i / 3)]! : null]), ...[...CLOSING].map((c, i) => [c, ")]}"[Math.floor(i / 3)]!])]);
export const BRACKET_PIECES = PIECES + CLOSING;
const TRIPLES = [PIECES, CLOSING].flatMap((s) => [0, 3, 6].map((i) => s.slice(i, i + 3)));   // (each bracket's top, middle, foot)
export const TOPS = TRIPLES.map((t) => t[0]).join(""), FEET = TRIPLES.map((t) => t[2]).join("");
[...PIECES].forEach((c, i) => SYMBOL.set(0xE6 + i, c));
[...CLOSING].forEach((c, i) => SYMBOL.set(0xF6 + i, c));
SYMBOL.set(0xF3, "⌠"); SYMBOL.set(0xF4, "⎮"); SYMBOL.set(0xF5, "⌡");   // (a tall integral's pieces)
const PUA_PIECES = new Map<number, string>([
  ...[...PIECES].map((c, i) => [0xF8EB + i, c] as [number, string]),
  ...[...CLOSING].map((c, i) => [0xF8F6 + i, c] as [number, string]),
  [0xF8F5, "⎮"], [0xF8E7, "⎯"], [0xF8E6, "⏐"],                     // (Adobe's integral and arrow extensions)
]);

// the dingbat faces' codes the schemes use (private-use F0xx or the low code); a code missing here is unnamed, never
// Symbol's (Higher Graphic Communication 2025's ★ read "↔")
const WINGDINGS = new Map<number, string>([
  [0x6C, "●"], [0x6D, "❍"], [0x6E, "■"], [0x6F, "☐"], [0x70, "◻"], [0x71, "❑"], [0x72, "❒"], [0x74, "⧫"], [0x75, "◆"],
  [0x76, "❖"], [0x9E, "·"], [0x9F, "•"], [0xA0, "▪"], [0xA1, "○"], [0xA7, "▪"], [0xA8, "◻"], [0xAB, "★"], [0xD8, "➢"],
  [0xDF, "←"], [0xE0, "➔"], [0xE8, "➔"], [0xFB, "✗"], [0xFC, "✓"], [0xFD, "☒"], [0xFE, "☑"],
]);
const WINGDINGS2 = new Map<number, string>([
  [0x4F, "✗"], [0x50, "✓"], [0x51, "☒"], [0x52, "☑"], [0x57, "⌀"], [0x95, "·"], [0x96, "•"], [0x97, "•"], [0x98, "•"],
  [0xC0, "⬟"], [0xCA, "+"],                          // (0x57: N5 GC 2016's diameters; 0xCA: a carbocation's charge)
]);
const WINGDINGS3 = new Map<number, string>([[0x22, "→"], [0xB4, "→"]]);
// MathType's maths-extra face: its codes and what they show (a code not here is no Symbol character either)
const MATHS_EXTRA = new Map<number, string>([
  [0x24, "^"], [0x25, "~"], [0x26, "˙"], [0x3A, "∼"], [0x3B, "≃"], [0x3D, "≪"], [0x3F, "≫"], [0x40, "≜"], [0x41, "≙"],
  [0x43, "∐"], [0x44, "ƛ"], [0x49, "∩"], [0x4A, "℧"], [0x4B, "…"], [0x4C, "⋯"], [0x4D, "⋮"], [0x4E, "⋰"], [0x4F, "⋱"],
  [0x50, "∥"], [0x51, "∵"], [0x52, "∡"], [0x53, "∢"], [0x55, "∪"], [0x56, "△"], [0x57, "□"], [0x5A, "↗"], [0x5B, "↙"],
  [0x5D, "↘"], [0x5E, "↖"], [0x60, "‵"], [0x64, "°"], [0x65, "⊙"], [0x66, "≻"], [0x68, "ℏ"], [0x6C, "ℓ"], [0x6D, "∓"],
  [0x6F, "∘"], [0x70, "≺"], [0x72, "→"], [0x73, "←"], [0x74, "↔"], [0x75, "⎯"], [0x76, "⇀"], [0x77, "↼"], [0x88, "⎯"],
  [0xA1, "ℝ"], [0xA2, "ℤ"], [0xA3, "ℂ"], [0xA4, "ℚ"], [0xA5, "ℕ"],
]);
// the chemistry society's font: its text layer names its arrows by other characters' codes, alike in every subset
const CHEM = new Map<string, string>([["Ý", "⇌"], ["∏", "⇌"], ["↓", "→"]]);

const low = (o: number) => (o >= 0xF000 && o <= 0xF0FF ? o - 0xF000 : o);

export function fontChar(ch: string, encoding: Encoding): string | null {
  const o = ch.codePointAt(0)!;
  if (encoding === "maths-extra" && ((o >= 0xF020 && o <= 0xF0FF) || (o >= 0x20 && o <= 0xFF))) return MATHS_EXTRA.get(low(o)) ?? null;
  if (encoding === "chem") return CHEM.get(ch) ?? ch;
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
