// A formula's LaTeX (docs/converter/4_formulas.md, "LaTeX"): one walk of its tree, giving the LaTeX
// and what MathJax must set for it to be right, each printed glyph's character and expected place (the path through the
// tree, in MathJax's vocabulary: maths/mathjax.ts' walk gives the same for what it sets).
//   print(tree, ctx) -> {tex, expect}; canon(c): a character as both sides are compared
// Lines: italic letters are variables; upright letters \mathrm (units, labels; function names as operators: \sin,
// \operatorname{cosec}; a word of three letters or more \text); upright Greek \mathrm{λ}; a space character printed
// between two operands, or a gap of a word space from where the first's ink or box ends, keeps a space, a wider one
// \quad; a product's dot told from a decimal point; a dash joining two names no
// minus. Scripts' lines: words of letters as one \mathrm{} or \mathit{}; a function name an operator only with an operand
// after it ("e^{cot x ln x}"), else a label ("v_{(max)}").

import fs from "node:fs";
import path from "node:path";
import { isAlpha, isAlnum, isDigit, isMathAlphanumeric, mathAlnum, mathBold } from "../core/chars.ts";
import { ROOT } from "../core/root.ts";
import { median } from "../core/stats.ts";
import type { Family } from "../pdf/faces.ts";
import { ACCENTS, EXTENDER, OVER_HEADS, STRUCK } from "./drawn.ts";
import { drawn, typeset } from "./mathjax.ts";
import { FUNCTIONS } from "./formulas.ts";
import { drawnInk, SVG_PAD } from "../look/formula.ts";
import { facesOwn } from "./settings.ts";
import { digitsFace, glyphsOf, isCon, SIGNS_SPACED, type Atom, type Con, type Delim, type Expect, type Item, type MG, type Row } from "./tree.ts";

export const SYMBOL_TEX: Readonly<Record<string, string>> = {
  "×": "\\times", "→": "\\rightarrow", "←": "\\leftarrow", "≈": "\\approx", "≤": "\\le", "≥": "\\ge", "±": "\\pm", "∓": "\\mp",
  "∝": "\\propto", "·": "{·}", "∙": "{·}", "⋅": "{\\cdot}", "−": "-", "–": "-", "∞": "\\infty", "°": "^{\\circ}",
  "⇒": "\\Rightarrow", "∑": "\\sum", "∫": "\\int", "≠": "\\ne", "÷": "\\div", "∴": "\\therefore", "′": "'", "ʹ": "'", "%": "\\%",
  "{": "\\{", "}": "\\}", "&": "\\&", "#": "\\#", "_": "\\_", "~": "\\sim", "∼": "\\sim", "√": "\\surd", "∆": "\\Delta",
  "Δ": "\\Delta", "ℏ": "\\hbar", "∘": "\\circ", "⊗": "\\otimes", "⊙": "\\odot", "↑": "\\uparrow", "↓": "\\downarrow",
  "∠": "\\angle", "…": "\\ldots", "≡": "\\equiv", "∂": "\\partial", "∇": "\\nabla", "|": "\\vert", "\\": "\\backslash",
  "⟶": "\\longrightarrow", "⟹": "\\Longrightarrow", "\"": "\\text{\"}",   // (a quote: in maths a double prime)
  "^": "\\caret", "*": "\\text{*}", "Ɛ": "ε", "Є": "ε",   // (a caret as printed, "^3 → +7": 2017 Higher scheme Q6, TeX's a script's sign; an asterisk as printed, code's "duty = x * 4", TeX's a centred operator; strain's open E, Engineering Science)
  "↿": "\\upharpoonleft", "⇂": "\\downharpoonright", "⥮": "\\upharpoonleft\\!\\downharpoonright",   // (an orbital
};                                                    //  box's electrons: old AH Chemistry's, set in Cambria Math)
const LONG: Readonly<Record<string, string>> = { "→": "⟶", "⇒": "⟹" };   // an arrow printed long (its head after a shaft)
const LABELLED: Readonly<Record<string, string>> = { "→": "\\xrightarrow", "⟶": "\\xrightarrow", "←": "\\xleftarrow", "⟵": "\\xleftarrow" };
const TEX_FUNCTIONS = new Set([...FUNCTIONS].filter((f) => !["cosec", "max", "min", "det"].includes(f)));   // MathJax's own; others as \operatorname (cosec;
                                    // TeX's \min, \max and \det set their scripts over them in a display: "teeth min⁻¹", Higher Engineering Science 2025 Q12)
const BY_LENGTH = [...FUNCTIONS].sort((a, b) => b.length - a.length || (a < b ? -1 : 1));
const SIZE_SWITCHES: readonly [string, number][] = [["\\large", 1.2], ["\\Large", 1.44], ["\\LARGE", 1.728], ["\\huge", 2.074], ["\\Huge", 2.488]];
export const QUAD = 1.0;            // em: a gap wider than this between two items is a quad
export const SPACE = 0.22;          // em: a gap wider than this is a space (\ ), except by an operator (MathJax spaces those)
export const OPERATOR_DOTS: readonly Family[] = ["symbol", "word-maths", "maths-extra"];   // a decimal point in these faces is
                                    // MathType's (Word's) operator dot, spaced either side (style.json's cdot): Symbol's ⋅
                                    // 0.1 em, Cambria Math's · 0.22 em; a text face's point ("·", ".") has no space, its
                                    // own advance (the three Physics courses' 3,000 points)
// a text face's point is the character whose advance (em) its printed step to the digit after it (else its own
// advance) is nearest (docs/format.md, "Decimal points in formulas"): a full stop the digits' face's (Trebuchet 2010's,
// or Times New Roman's in a formula of serif digits), with U+FE00 Times New Roman's among house digits (MathType's
// point in its text style: the 2022-2026 schemes), with U+FE01 Trebuchet MS's (Word's); a middle dot the digits' face's
// (Times New Roman's 0.333), with U+FE00 on its face's full stop's advance (as the text's "·︀": the old papers' raised
// stop)
export const STOP = { house: 0.302, serif: 0.25, ms: 0.367 }, MIDDLE_DOT = { house: 0.367, serif: 0.333 };
export const TIGHT = 0.08;          // em: a dash closer than this to both neighbours joins them ("s–t"): no binary spacing
export const TYPED = 0.03;          // em: a function's name closer than this to what follows is typed text ("sinθ" in Word:
                                    // MathType sets its argument 0.18 em from its ink, its box 0.06 em at the least)
export const SMALL_PARTS = 0.85;    // of the formula's size: a fraction's parts set smaller make it a small fraction (\frac; not
                                    // the script share: Word sets a text fraction's parts larger than its scripts, 0.73 to 0.63)
export const FULL_LABEL = 0.8;      // of its arrow's size: a label printed this big is set at the formula's size
const SIGNS = "+−-±∓×÷";            // operators MathJax takes for a sign, spacing nothing, when they open a formula (a
                                    // number's "× 10⁻²⁷" after its text: Higher 2015 Q12)

const STYLE = JSON.parse(fs.readFileSync(path.join(ROOT, "shared", "mathjax", "style.json"), "utf8")) as { script: number; number: number };
const GLYPHS = JSON.parse(fs.readFileSync(path.join(ROOT, "shared", "mathjax", "glyphs.json"), "utf8")) as { number: number };
export const NUMBER = GLYPHS.number;   // the house digits' share of the maths size
export const TFRAC = (STYLE.script + STYLE.script ** 2) / 2;   // of a formula's size: a fraction set as a script with letters
                                    // or digits this big or bigger is \tfrac (MathJax sets them at a script's size), smaller \frac
/** a tall ∫ of pieces as MathType spaces it, measured on the 105 stacks of the modern papers: what follows stands
 *  TALL_GAP from its box, 0.2 em in 92 of them, whatever it is; TeX's gap is the space after an operator, made the same
 *  for every atom by an empty one ({}), but for a fraction's, FRACTION_GAP to its bar. Centred limits stand a little right
 *  of its box's middle; limits beside it start at its box's right edge, where TeX sets them 0.03 em on */
const TALL_GAP = 0.2, TEX_GAP = 0.08, FRACTION_GAP = 0.235, TALL_LIMITS = 0.08, TALL_SIDE = -0.03;
const tallGap = (next: Item) => (isCon(next) && next.node.k === "frac" ? `\\kern${round2(TALL_GAP - FRACTION_GAP - TALL_LIMITS)}em` : `{}\\kern${round2(TALL_GAP - TEX_GAP - TALL_LIMITS)}em`);
const round2 = (x: number) => Math.round(x * 1000) / 1000;

const BIG: Readonly<Record<string, string>> = { "∫": "\\int", "∑": "\\sum", "∏": "\\prod", "∮": "\\oint" };   // each big operator's macro

export interface PrintCtx { size: number }      // the formula's size (pt)

const CANON: Readonly<Record<string, string>> = { "\u2219": "·", "\u22c5": "·", "\u2022": "·", "\u00b7": "·", "\u2212": "−", "\u2013": "−", "\uf02d": "−",
  "\u00a0": " ", "\u202f": " ", "\u2009": " ", "\u200a": " ", "\u2002": " ", "\u2003": " ", "\u2006": " ", "\u2018": "'", "\u2019": "'",
  "\u201c": "\"", "\u201d": "\"", "\ufb01": "fi", "\ufb02": "fl", "\u2223": "|", "\u02b9": "\u2032", "\u00d7": "×", "\u2a2f": "×", "\u2206": "Δ", "\u00b5": "μ", "Ɛ": "ε", "Є": "ε" };

/** a character as both sides are compared: maths italic letters as letters, minus signs, dots and spaces alike */
export function canon(c: string): string {
  let t = [...c.normalize("NFKC").normalize("NFC")].map((x) => CANON[x] ?? x).join("");
  t = t.replace(/[\x00-\x08\x0b-\x1f\x7f]/g, "�").replace(/^ (?=\p{Mn})/u, "");   // (maths alphanumerics are letters already: NFKC; a spacing
                                                                                     //  accent, ¯ ´, NFKC's space and combining mark: the mark)
  return t.replace(/-/g, "−").replace(/–/g, "−").replace(/⟶/g, "→").replace(/⟹/g, "⇒").replace(/⥮/g, "↿⇂");
}

const italic = (g: MG) => g.it || (isMathAlphanumeric(g.c) && (mathAlnum(g.c)?.i ?? true));   // (a bold upright 𝐚 no italic)
const bold = (g: MG) => g.b && isAlpha(g.c.normalize("NFKC").slice(0, 1));
const greek = (c: string) => c >= "Ͱ" && c <= "Ͽ";
const want = (g: MG) => { const c = canon(g.c); return bold(g) && [...c].length === 1 ? mathBold(c) : c; };   // (as MathJax names a bold glyph)
const asciiAlpha = (c: string) => /^[A-Za-z]$/.test(c);
const join = (path: string, place: string) => (path ? `${path}/${place}` : place);

/** an upright word's LaTeX: function names as operators (the longest first, run together as MathType sets them,
 *  "lnsin", or after one letter, "isin" in r(cos θ + i sin θ)), any other word \text{} (three letters or more, where
 *  text) or \mathrm{} ("sine": a name with letters after it is a word) */
function upright(word: string, text = true, typed = false): string {
  const parts: string[] = [];
  for (let k = 0; k < word.length;) {
    const name = BY_LENGTH.find((n) => word.startsWith(n, k));
    if (name) { parts.push(name); k += name.length; }
    else if (parts.length && !FUNCTIONS.has(parts[parts.length - 1]!)) { parts[parts.length - 1] = parts[parts.length - 1]! + word[k]!; k++; }
    else { parts.push(word[k]!); k++; }
  }
  const names = parts.map((p) => FUNCTIONS.has(p));
  if (names.some(Boolean) && names[names.length - 1] && parts.every((t, i) => names[i] || t.length === 1))
    return parts.map((t, i) => (names[i] && !typed ? (TEX_FUNCTIONS.has(t) ? "\\" + t : `\\operatorname{${t}}`) : `\\mathrm{${t}}`)).join("");
  return (text && word.length >= 3 ? "\\text{" : "\\mathrm{") + word + "}";
}

const FUNCTION = /^(?:\\mathrm\{[A-Za-z]\})*(?:\\([a-z]+)|\\operatorname\{([a-z]+)\})(?:[\^_]\{.*\})*$/;
const isFunction = (piece: string) => { const m = FUNCTION.exec(piece); return !!m && FUNCTIONS.has(m[1] ?? m[2] ?? ""); };

/** where a glyph ends on its line: its box's end, or its ink's where that runs past it (an italic f's overhang) */
const reach = (g: MG): number => Math.max(g.box[2], g.ink[2]);

/** the space a gap between two items prints, in a line and in a script alike: a quad past QUAD em; a space
 *  past SPACE em or where a space character was typed (whatever its width), none after a construct or before a prime
 *  (f‴'s gap over f's narrow box), nor beside a sign MathJax spaces itself: in a line, never in a script (TeX spaces no
 *  sign in a script's style: "r = 1" under a Σ keeps its printed gaps); a sign opening the formula spaced as printed,
 *  MathJax spacing none there (Higher Chemistry 2016 Q16's "+ ⁷⁄₂O₂") */
function spaceOf(gap: number, em: number, typed: boolean, c: string | null, prevC: string | null, opening: boolean, script: boolean): string | null {
  if (gap > QUAD * em) return "\\quad ";
  if (c === null || prevC === null) return null;
  const signed = !script && (SIGNS_SPACED.has(c) || SIGNS_SPACED.has(prevC));
  if ((gap > SPACE * em || typed) && !signed && !(c && "′″‴'".includes(c))) return "\\ ";
  return gap > SPACE * em && opening && SIGNS.includes(prevC) ? "\\ " : null;
}
/** a space beside a function name left out: MathJax spaces the name itself */
const unspaced = (out: readonly string[]) => out.filter((t, k) => !(t === "\\ " && [k - 1, k + 1].some((m) => m >= 0 && m < out.length && isFunction(out[m]!))));

/** the pieces of a line joined; a control word never runs into the letter after it ("\times s") */
function joined(parts: readonly string[]): string {
  let tex = "";
  for (const t of parts) { if (/\\[A-Za-z]+$/.test(tex) && t && isAlpha([...t][0]!)) tex += " "; tex += t; }
  return tex;
}

const strutOf = (em: number) => `\\rule[${(AXIS - em / 2).toFixed(2)}em]{0em}{${em.toFixed(2)}em}`;   // (centred on the axis, as a bracket is)

/** a tall bracket with no partner, or a drawn bar, at TeX's fixed size nearest its printed height h (pt), or plain */
function sizedDelim(br: string, h: number, size: number, opening: boolean): string {
  const tex = br === "{" ? "\\{" : br === "}" ? "\\}" : br, em = h / size, sizes = Object.entries(drawn().delims[br === "|" ? "|" : "["]);
  if (em > PAST_BIGG * Math.max(...sizes.map((s) => s[1]))) {   // (taller than TeX's largest, stretched to its height: AH Statistics 2023 scheme Q10's brace down 3 rows)
    const strut = strutOf(em);
    return opening ? `\\left${tex}${strut}\\right.` : `\\left.${strut}\\right${tex}`;
  }
  const [sw] = sizes.reduce((a, b) => (Math.abs(b[1] - em) < Math.abs(a[1] - em) ? b : a));
  return sw ? sw + (opening ? "l" : "r") + tex : tex;
}

class Printer {
  readonly expect: Expect[] = [];
  readonly size: number;
  readonly cut: number;             // a fraction's parts under this size are set small (SMALL_PARTS)
  alone = false;                    // the formula is one item
  baseline = 0;
  serif = false;                    // its digits in a serif face (settings.ts' digitsFace)
  constructor(ctx: PrintCtx) { this.size = ctx.size; this.cut = SMALL_PARTS * ctx.size; }

  private add(c: string, place: string, g: MG, y: boolean, share: boolean): void {
    this.expect.push({ c, place, k: g.k, x: g.box[0], dy: y ? g.y - this.baseline : null, share: share ? g.size / this.size : null });
  }

  /** one glyph's LaTeX (with its accent: \dot{H}; struck through: \cancel{m}) */
  ch(g: MG, plain = false): string {
    if (!plain && g.cancel !== undefined) {
      const inner = this.ch(g, true), up = asciiAlpha(g.c) && !italic(g) && !g.acc;
      return `\\cancel{${up ? `\\mathrm{${inner}}` : inner}}`;
    }
    if (g.acc) {
      const inner = this.chBare(g), up = asciiAlpha(g.c) && !italic(g);
      return `${ACCENTS[g.acc.c]}{${up ? `\\mathrm{${inner}}` : inner}}`;
    }
    return this.chBare(g);
  }

  private chBare(g: MG): string {
    if (bold(g)) {
      let inner = this.letter(g);
      if (inner.startsWith("\\mathrm{")) inner = inner.slice(8, -1);
      return (italic(g) ? "\\boldsymbol{" : "\\mathbf{") + inner + "}";
    }
    return this.letter(g);
  }

  private letter(g: MG): string {
    const c = g.c;
    if (c === EXTENDER) return "";                   // (an arrow's extender: Symbol draws long arrows in pieces)
    if (asciiAlpha(c)) return c;
    if (isMathAlphanumeric(c)) return c.normalize("NFKC");
    if (greek(c)) return italic(g) || c !== c.toLowerCase() ? c : `\\mathrm{${c}}`;
    if (c === ".") return c + this.variant(g);
    return SYMBOL_TEX[c] ?? c;
  }

  /** a point's variation selector (STOP, MIDDLE_DOT): the one whose advance its printed step to the digit after it
   *  (else its advance) is nearest, none where that is its face's own */
  variant(g: MG, next?: Item | null): string {
    const step = next && !isCon(next) && isDigit(next.c) && next.box[0] > g.box[0] ? next.box[0] - g.box[0] : g.a1 - g.a0;
    const w = step / g.size, face = this.serif ? "serif" : "house";
    const ways: [string, number][] = g.c === "." ? [["", STOP[face]], ["\uFE00", STOP.serif], ["\uFE01", STOP.ms]]
      : [["", MIDDLE_DOT[face]], ["\uFE00", STOP[face]]];
    return ways.reduce((a, b) => (Math.abs(b[1] - w) < Math.abs(a[1] - w) ? b : a))[0];
  }

  /** a row as a line: spaces from the gaps, upright letters as words, scripts after and before their
   *  bases, a product's dot told from a decimal point, a dash joining two names */
  line(row: Row, at: string): string {
    const atoms = longArrows(row.atoms), out: string[] = [], run: string[] = [];
    let prevEnd: number | null = null, prevC: string | null = null, bars = 0, runPre = "", typed = false, afterTall = false;
    const flush = (post = "") => {                    // (an upright word, its prescripts round it: ⁴₂He; typed text's
      if (!run.length) return;                        //  names as words, unspaced)
      const w = upright(run.join(""), true, typed);
      out.push((runPre ? preWrap(runPre, w) : w) + post);
      run.length = 0; runPre = ""; typed = false;
    };
    const ends = atoms.map((a) => (a.base ? [a.base.box[0], a.base.box[2]] as const : null));
    const tight = (n: number, em: number) => n > 0 && n < atoms.length - 1 && !!ends[n - 1] && !!ends[n + 1] && !!ends[n]
      && ends[n]![0] - ends[n - 1]![1] < TIGHT * em && ends[n + 1]![0] - ends[n]![1] < TIGHT * em;
    const tightEnd = (n: number, em: number) => n > 0 && n === atoms.length - 1 && !!ends[n - 1] && !!ends[n]   // (a hyphen
      && ends[n]![0] - ends[n - 1]![1] < TIGHT * em;                                                           //  ending it: "x-axis")
    atoms.forEach((a, n) => {
      const b = a.base, start = b ? b.box[0] : null, c = !b ? null : isCon(b) ? conChar(b) : b.c;   // (a construct "": a gap before
                                                      //  it is a space, as before a glyph; after it none)
      if (prevEnd !== null && start !== null) {
        const em = isCon(b!) ? this.size : b!.size;   // (a construct's em the formula's)
        let gap = start - prevEnd;
        if (a.presup || a.presub) gap = Math.min(start, ...[...glyphsOf(a.presup), ...glyphsOf(a.presub)].map((g) => g.box[0])) - prevEnd;
        const joins = !isCon(b!) && asciiAlpha(b!.c) && !italic(b!) && !b!.acc && b!.cancel === undefined && !bold(b!);
        if (run.length && !joins && gap < TYPED * em) typed = true;   // (a word ending against what follows: typed text)
        const space = spaceOf(gap, em, !isCon(b!) && !!b!.spaced, c, prevC, n === 1 && !at, false);
        if (space) { flush(); out.push(space); }
        if (afterTall && !space) { flush(); out.push(tallGap(b!)); }
      }
      afterTall = false;
      const pre = a.presup || a.presub ? this.prescripts(a, at) : "";
      if (!b) { flush(); out.push(preWrap(pre, "")); return; }   // (prescripts before nothing: {}^{a}_{b})
      if (isCon(b)) {
        flush();
        const tok = this.node(b, at);
        const post = this.scripts(a, at);
        const bare = b.node.k === "fence" || b.node.k === "delim";   // (a bracket pair's scripts set on it: \right)^{2})
        afterTall = b.node.k === "bigop" && !!b.node.pieces && !b.node.side;
        out.push(pre ? preWrap(pre, tok) + post : post ? (bare ? tok + post : `{${tok}}${post}`) : tok);
        if (b.node.k === "delim" && b.node.d.char === "|") bars++;
        prevC = null; prevEnd = Math.max(b.box[2], ...[...glyphsOf(a.sup), ...glyphsOf(a.sub)].map((g) => g.box[2]));
        return;
      }
      if (b.drawn && b.c === "|") {                   // (a modulus's bar drawn as a stroke: sized by its printed height)
        flush();
        const opening = bars % 2 === 0;
        bars++;
        this.add(b.double ? "‖" : "|", at, b, false, false);
        const bar = sizedDelim("|", b.box[3] - b.box[1], this.size, opening).replace(/\|$/, b.double ? "\\|" : "|");
        out.push((pre ? preWrap(pre, bar) : bar) + this.scripts(a, at));
        prevC = null; prevEnd = b.box[2];
        return;
      }
      if ("²³".includes(b.c)) this.add(b.c === "²" ? "2" : "3", join(at, "sup"), b, true, true);   // (set as a power: print())
      else this.add(want(b), at, b, true, true);
      if (b.acc && b.acc.c !== STRUCK) this.add(canon(b.acc.c), join(at, "over"), b.acc, true, false);
      const up = asciiAlpha(b.c) && !italic(b) && !b.acc && b.cancel === undefined && !bold(b);
      const post = this.scripts(a, at);
      if (up) {
        if (pre) { flush(); runPre = pre; }
        if (post && !isFunction(upright(run.join("") + b.c))) {   // (a unit's letter: "m s⁻¹"; a nuclide's with its prescripts,
          flush();                                                 //  ⁰₋₁e⁻)
          const own = runPre; runPre = "";
          out.push((own ? preWrap(own, `\\mathrm{${b.c}}`) : `\\mathrm{${b.c}}`) + post);
        } else { run.push(b.c); if (post) flush(post); }
      } else if ("·∙⋅".includes(b.c) && !pre && !post) {   // a dot by the face that prints it: MathType's Symbol ⋅ its
        const next = atoms[n + 1]?.base;                   // operator dot, \cdot; Word's maths dot "·" (each spaced as
        const between = prevC !== null && isDigit(prevC) && !!next && !isCon(next) && isDigit(next.c);   //  printed, style
        const point = tight(n, b.size) || (between && !OPERATOR_DOTS.includes(b.family));            //  cdot); a text
        const symbol = b.family === "symbol" || b.family === "maths-extra";                          //  face's point "·"
        flush(); out.push(point ? (symbol ? "{\\cdot}" : `{·${this.variant(b, next)}}`) : b.family === "word-maths" ? "·" : "\\cdot");   // (Symbol's
                                                                                                    //  set tight: its glyph, unspaced)
      } else if (b.c === "." && !pre && !post && !b.acc && b.cancel === undefined && !bold(b)) {
        flush(); out.push("." + this.variant(b, atoms[n + 1]?.base));   // (a full stop: its variant by its step)
      } else if ("-–−".includes(b.c) && !pre && !post && (tight(n, b.size) || tightEnd(n, b.size))) {
        flush(); out.push(b.c !== "−" ? `\\text{${b.c}}` : "{-}");   // (a dash joining two names, no binary minus)
      } else { flush(); out.push((b.c === "°" && atoms[n - 1]?.sup ? "{}" : "") + (pre ? preWrap(pre, this.ch(b)) : this.ch(b)) + post); }   // (no double exponent: N5 Physics 2018 scheme Q8's kg⁻¹ °C⁻¹)
      prevC = b.c;
      prevEnd = Math.max(reach(b), ...[...glyphsOf(a.sup), ...glyphsOf(a.sub)].map(reach));   // (where it ends: its ink past
                                                      //  its box too, f's 0.19 em past its narrow box no typed space before "("
                                                      //  where none is printed: MathType's; Word's spaces are characters)
    });
    flush();
    return joined(unspaced(out));
  }

  /** a script's row: as characters (words as one \mathrm{} or \mathit{}), or as a line where it has scripts of its own
   *  ("x^{5x²}") */
  chars(row: Row, at: string): string {
    if (row.atoms.some((a) => a.sup || a.sub || a.presup || a.presub)) return this.line(row, at);
    const out: string[] = [];
    let word: string[] = [], kind: string | null = null, prev: Item | null = null;
    const flush = (next?: string) => {
      if (!word.length) return;
      const w = word.join(""), operand = next !== undefined && (isAlnum(next) || "([{".includes(next));
      if (kind!.startsWith("bf")) out.push((kind === "bfit" ? "\\boldsymbol{" : "\\mathbf{") + w + "}");
      else out.push(kind === "rm" && operand ? upright(w, false) : kind === "rm" ? `\\mathrm{${w}}` : w.length === 1 ? w : `\\mathit{${w}}`);
      word = []; kind = null;
    };
    for (const a of [...row.atoms].sort((x, y) => (x.base?.box[0] ?? 0) - (y.base?.box[0] ?? 0))) {
      const t = a.base!;
      const c = isCon(t) ? "x" : (t.c.normalize("NFKC") || "x").slice(0, 1);
      if (isCon(t)) {                                 // (a fraction raised as an exponent: its digits at the script's size)
        flush(c);
        const tok = this.node(t, at, true);
        out.push(row.atoms.length === 1 ? tok : `{${tok}}`);   // (alone, in the script's own braces)
        prev = t;
        continue;
      }
      this.add(want(t), at, t, true, true);
      if (t.acc && t.acc.c !== STRUCK) this.add(canon(t.acc.c), join(at, "over"), t.acc, true, false);
      const space = prev && spaceOf(t.box[0] - (isCon(prev) ? prev.box[2] : reach(prev)), t.size, !!t.spaced, t.c, isCon(prev) ? null : prev.c, false, true);
      if (space) { flush(c); out.push(space); }
      const l = t.c.normalize("NFKC");
      if (asciiAlpha(l) && !t.acc) {
        const face = (bold(t) ? "bf" : "") + (italic(t) ? "it" : "rm");
        if (kind !== null && face !== kind) flush(l.slice(0, 1));
        word.push(l); kind = face;
      } else { flush(c); out.push(this.ch(t)); }
      prev = t;
    }
    flush();
    return joined(unspaced(out));
  }

  private scripts(a: Atom, at: string): string {
    let out = "";
    if (a.sub) out += `_{${this.chars(a.sub, join(at, "sub"))}}`;
    if (a.sup) {                                      // (a degree sign printed small and raised is raised already: no ^{^{\\circ}})
      const sup = this.chars(a.sup, join(at, "sup")), sub = a.sub ? Math.max(...[...glyphsOf(a.sub)].map((g) => g.box[2])) : -Infinity;
      const after = Math.min(...[...glyphsOf(a.sup)].map((g) => g.box[0])) >= sub - SUP_AFTER * this.size;   // (printed after its subscript, no stack: AH Engineering 2025 scheme Q9's I_ON ²)
      out += sup === SYMBOL_TEX["°"] ? sup : `${a.sub && after ? "{}" : ""}^{${sup}}`;
    }
    return out;
  }

  /** a base's prescripts: \prescript{sup}{sub}{…} is made by the caller; here their LaTeX, places sup and sub */
  private prescripts(a: Atom, at: string): string {
    const sup = a.presup ? this.chars(a.presup, join(at, "sup")) : "", sub = a.presub ? this.chars(a.presub, join(at, "sub")) : "";
    return `${sup}\u0000${sub}`;
  }

  /** a fraction's part as printed along its bar: MathJax centres it, a typed one stands where its spaces put it (old Higher Physics
   *  2013 scheme Q26's "tot. time", N5 Chemistry 2015 scheme Q15's 1, 2016 Higher scheme Q3's 0 at the end of a long division's rule),
   *  a kern as wide again as it stands off, while that keeps within the bar: the bar stays as printed */
  private offCentre(r: Row, c: Con, tex: string): string {
    const gs = [...glyphsOf(r)], bar = c.bars[0];
    if (!gs.length || !bar) return tex;
    const x0 = Math.min(...gs.map((g) => g.box[0])), x1 = Math.max(...gs.map((g) => g.box[2])), off = (x0 + x1 - bar[0] - bar[1]) / 2;
    if (Math.abs(off) < OFF_CENTRE * this.size || x1 - x0 + 2 * Math.abs(off) > bar[1] - bar[0] + OFF_CENTRE * this.size) return tex;
    const kern = `\\kern${(2 * Math.abs(off) / this.size).toFixed(2)}em`;
    return off > 0 ? `${kern}${tex}` : `${tex}${kern}`;
  }

  /** a construct's LaTeX (script: set as a script, a fraction's \tfrac) */
  node(c: Con, at: string, script = false): string {
    const n = c.node;
    switch (n.k) {
      case "frac": {
        const share = (r: Row) => partShare(r, this.cut);
        const big = Math.min(share(n.num), share(n.den)) >= this.cut;
        const num = this.offCentre(n.num, c, this.line(n.num, join(at, "num"))), den = this.offCentre(n.den, c, this.line(n.den, join(at, "den")));
        if (big) return `\\dfrac{${num}}{${den}}`;
        const top = Math.max(0, ...[...glyphsOf(c)].filter((g) => isAlnum(g.c)).map((g) => g.size));
        return `${(script && top >= TFRAC * this.size) || at.includes("row") ? "\\tfrac" : "\\frac"}{${num}}{${den}}`;   // (a pile's rows are set in display style:
                                                                                                                      //  a \frac would draw full size, old Higher 2009 scheme Q7)
      }
      case "case": {
        if (n.inline) {
          const sup = this.line(n.num, at), x = (Math.max(...[...glyphsOf(n.num)].map((g) => g.box[0])) + Math.min(...[...glyphsOf(n.den)].map((g) => g.box[0]))) / 2;
          this.add("/", at, { ...n.slash, box: [x, n.slash.box[1], n.slash.box[2], n.slash.box[3]] }, false, false);   // (between its parts: it leans back
          return `${sup}/${this.line(n.den, at)}`;                                                                     //  under its numerator)
        }
        const sup = this.chars(n.num, join(at, "sup")), sub = this.chars(n.den, join(at, "sub"));
        this.add("/", at, n.slash, false, false);
        return `{}^{${sup}}/_{${sub}}`;
      }
      case "sqrt": {
        if (n.sign) this.add("√", join(at, "rad"), n.sign, n.sign.k >= 0, false);
        const idx = n.index ? `[${this.chars(n.index, join(at, "idx"))}]` : "";
        return `\\sqrt${idx}{${this.line(n.body, join(at, "rad"))}}`;
      }
      case "over": {
        const inner = this.line(n.body, at), one = n.body.atoms.length === 1 && !n.body.atoms[0]!.sup && !n.body.atoms[0]!.sub;
        return `${one ? "\\bar{" : "\\overline{"}${inner}}`;
      }
      case "fence": return this.fence(n.open, n.close, n.body, n.rows, at);
      case "matrix": {
        this.delimExpect(n.open, at);
        const body = n.cells.map((row, i) => row.map((cell, j) => (cell.atoms.length ? this.line(cell, join(at, `row${i}/col${j}`)) : "")).join(" & ")).join(" \\\\ ");
        this.delimExpect(n.close, at);
        const open = n.open?.char, close = n.close?.char, side = (c: string | undefined) => (c === undefined ? "." : c === "{" || c === "}" ? `\\${c}` : c);
        const env = ({ "()": "pmatrix", "[]": "bmatrix", "{}": "Bmatrix", "||": "vmatrix" } as Record<string, string>)[`${open}${close}`];
        if (n.seps.length || !env) {                    // (separators, or sides no environment draws: braces escaped, a
          const cols = n.cells[0]!.map((_, k) => "c" + (n.seps.includes(k + 1) ? "|" : "")).join("");   //  side missing ".")
          return `\\left${side(open)}\\begin{array}{${cols}}${body}\\end{array}\\right${side(close)}`;
        }
        return `\\begin{${env}}${body}\\end{${env}}`;
      }
      case "delim": {
        this.delimExpect(n.d, at);
        return sizedDelim(n.d.char, n.d.height, this.size, n.open);
      }
      case "bigop": {
        this.add(n.op.c, at, n.op, false, false);
        const body = this.size, name = BIG[n.op.c] ?? BIG["∫"]!, [text, display] = drawn().ops[name]!, em = n.height / body;   // (its line's size: the formula's)
        const styles: [string, number][] = [["\\textstyle", text], ["\\displaystyle", display], ...SIZE_SWITCHES.map(([sw, k]): [string, number] => [`${sw}\\displaystyle`, k * display])];
        const style = styles.reduce((best, s) => (Math.abs(Math.log(s[1] / em)) < Math.abs(Math.log(best[1] / em)) ? s : best))[0];   // (the nearest
        const symbol = style === "\\textstyle" && n.op.c === "∫" && n.op.family === "symbol";   // (Symbol's own at its printed size: Termes's text one is
                                                    //  another design, near an old scheme's Times-like ∫, far from Symbol's)
        const level = script ? "\\textstyle" : "";     // (its height the formula's size's, in a script too: its em there would be the script's)
        const op = n.pieces ? `\\mathop{${level}\\tallint{${em.toFixed(2)}}\\kern${n.side ? TALL_SIDE : TALL_LIMITS}em}`
          : symbol ? `\\mathop{${level}\\symint{${(em / drawn().symint).toFixed(2)}}}` : `\\mathop{${style}${name}}`;   //  its print: an old scheme's ∫ a text one, an em high
                                                    //  beside its limits; a stack of pieces its pieces, its printed height, as a tall bracket)
        let tex = op + (n.upper || n.lower ? (n.side ? "\\nolimits" : "\\limits") : "");   // (limits beside it: its scripts)
        if (n.lower) tex += `_{${this.scriptPart(n.lower, join(at, n.side ? "sub" : "under"))}}`;
        if (n.upper) tex += `^{${this.scriptPart(n.upper, join(at, n.side ? "sup" : "over"))}}`;
        return tex;
      }
      case "arrow": {
        this.add(canon(n.head.c), at, n.head, false, false);
        const label = (r: Row | undefined, place: string) => {
          if (!r) return "";
          const gs = [...glyphsOf(r)], start = this.expect.length;
          const t = (median(gs.map((g) => g.size)) >= FULL_LABEL * n.head.size ? "\\textstyle " : "") + this.chars(r, join(at, place));
          for (const e of this.expect.slice(start)) e.share = null;   // (MathType sizes a label as it will: its size not checked)
          return t;
        };
        const under = label(n.under, "under"), over = label(n.over, "over");
        return (LABELLED[n.head.c] ?? "\\xrightarrow") + (n.under ? `[${under}]` : "") + `{${over}}`;
      }
      case "vec": {
        const head = n.mark.find((g) => g.c in OVER_HEADS) ?? n.mark[0]!;
        const inner = this.line(n.body, at);
        this.add(canon(head.c), join(at, "over"), head, false, false);
        return `${OVER_HEADS[head.c] ?? "\\overrightarrow"}{${inner}}`;
      }
      case "row": return this.line(n, at);
    }
  }

  /** a limit: a line where it holds a construct, else characters */
  private scriptPart(r: Row, at: string): string {
    return r.atoms.some((a) => a.base && isCon(a.base)) ? this.line(r, at) : this.chars(r, at);
  }

  private delimExpect(d: Delim | null, at: string): void {
    if (d && d.glyphs[0]) this.add(d.char, at, d.glyphs[0], false, false);
  }

  private fence(open: Delim | null, close: Delim | null, body: Row, rows: Row[] | undefined, at: string): string {
    const side = (d: Delim | null, left: boolean) => `\\${left ? "left" : "right"}${!d ? "." : d.char === "{" ? "\\{" : d.char === "}" ? "\\}" : d.char}`;
    this.delimExpect(open, at);
    let inner: string, outer = ["", ""];
    if (rows && rows.length) {                        // (a pile: lines of working left-aligned, as MathType sets them; a
      const pile = [body, ...rows], align = alignOf(pile);   //  choice of words centred, "(hydrogen / hydroxide)": as printed)
      const col = align === "left" ? 1 : 0;            // (aligned's second column, after its "&"; gathered's only one)
      const lines = pile.map((r, i) => this.line(r, join(at, `row${i}/col${col}`)));
      const breaks = pitches(pile, this.size).map((d) => (Math.abs(d) >= PITCH_KEEP ? `\\\\[${d.toFixed(2)}em]` : "\\\\"));   // (its
      const joinedRows = (ls: string[]) => ls.map((l, i) => (i ? breaks[i - 1] : "") + l).join("");                             //  rows as far
      inner = align === "centre" ? `\\begin{gathered}${joinedRows(lines)}\\end{gathered}`                                          //  apart as
        : `\\begin{aligned}${joinedRows(lines.map((l) => (align === "left" ? "&" + l : l)))}\\end{aligned}`;                      //  printed)
      if (open && close) {
        const [before, lead, rest, after] = this.inRoom(open, close, pile, `${side(open, true)}${this.strut(open, close, pile)}`, inner, side(close, false), at === "" && this.alone);
        inner = `${lead}${inner}${rest}`; outer = [before, after];
      }
    } else inner = open && close && !body.atoms.length ? `\\kern${((close.box[0] - open.box[2]) / this.size).toFixed(2)}em` : this.line(body, at);   // (empty, as
    this.delimExpect(close, at);                                                                                                                   //  wide as printed: "( )³")
    return `${outer[0]}${side(open, true)}${this.strut(open, close, [body, ...(rows ?? [])])}${inner}${side(close, false)}${outer[1]}`;
  }

  /** a pile with its brackets where they printed, ink to ink: typeset in its own faces and sizes, as it will draw (house letters
   *  are wider than MathJax's serif), and each bracket moved by what its ink stands off from the print's; a pile alone in its
   *  formula also without MathJax's bearing outside them, which would push on what follows (old Higher Biology 2012 Q9's words
   *  printed well inside their braces; N5 Chemistry's) */
  private inRoom(open: Delim, close: Delim, pile: readonly Row[], left: string, inner: string, right: string, alone: boolean): [string, string, string, string] {
    const gs = pile.flatMap((r) => [...glyphsOf(r)]), digits = gs.filter((g) => isDigit(g.c)), own = facesOwn(gs), kern = (em: number) => (Math.abs(em) >= PILE_ROOM ? `\\kern${em.toFixed(2)}em` : "");
    if (digits.length) own.num = median(digits.map((g) => g.size)) / this.size;
    const t = typeset(`${left}${inner}${right}`, own);
    if (!t.ok) return ["", "", "", ""];
    const ink = drawnInk(t, this.size, 1, PILE_SCALE), inked = new Uint8Array(ink.w), runs: [number, number][] = [];
    for (let y = 0; y < ink.h; y++) for (let x = 0; x < ink.w; x++) if (ink.data[y * ink.w + x]) inked[x] = 1;
    for (let x = 0; x < ink.w; x++) { if (!inked[x]) continue; const last = runs[runs.length - 1]; if (last && last[1] === x - 1) last[1] = x; else runs.push([x, x]); }
    if (runs.length < 3) return ["", "", "", ""];                                   // (a bracket touching what it holds: no telling them apart)
    const px = this.size * PILE_SCALE, first = runs[0]!, end = runs[runs.length - 1]!, drawnLead = (runs[1]![0] - first[0]) / px, drawnSpan = (end[1] - first[0]) / px;
    const outer = Math.min(...open.glyphs.map((g) => g.ink[0]));         // (what it holds from the bracket's outer edge: MathJax's brace is twice as wide as N5 Chemistry's)
    const printedLead = (Math.min(...gs.map((g) => g.ink[0])) - outer) / this.size, printedSpan = (Math.max(...close.glyphs.map((g) => g.ink[2])) - outer) / this.size;
    const lead = printedLead - drawnLead, rest = printedSpan - drawnSpan - lead;
    if (!alone) return ["", kern(lead), kern(rest), ""];
    const outside = (printed: number, drawn: number) => kern(printed / this.size - (drawn / px - SVG_PAD / 1000));
    return [outside(Math.min(...open.glyphs.map((g) => g.ink[0] - g.box[0])), first[0]), kern(lead), kern(rest), outside(Math.min(...close.glyphs.map((g) => g.box[2] - g.ink[2])), ink.w - 1 - end[1])];
  }

  /** a strut as tall as a bracket pair printed TALLER than what it holds, MathJax's stretching only to that: Word sets a
   *  fraction low of the axis and its brackets reach its foot both ways (old Higher 2013 scheme Q4's [¼x⁴ + x³], 2.5 em,
   *  its limits at its top and foot) */
  private strut(open: Delim | null, close: Delim | null, rows: readonly Row[]): string {
    const gs = rows.flatMap((r) => [...glyphsOf(r)]);
    if (!open || !close || !gs.length) return "";
    const span = (rs: readonly MG[]) => Math.max(...rs.map((g) => g.ink[3])) - Math.min(...rs.map((g) => g.ink[1]));
    const h = Math.min(span(open.glyphs), span(close.glyphs)), em = h / this.size, held = span(gs);
    return em >= STRUT_MIN && h >= TALLER * held ? strutOf(em) : "";
  }
}

const OFF_CENTRE = 0.3;             // em: a fraction's part this far off its bar's middle was typed there
const SUP_AFTER = 0.1;              // em: a power starting this little short of its subscript's end or past it stands after it
const PILE_SCALE = 4;               // pixels a point: a pile's ink looked at
const PILE_ROOM = 0.1;              // em: a bracket this far from where MathJax sets it is put where it printed
const TALLER = 1.25;                // of its contents' ink: a bracket pair this tall stands taller than they need
const STRUT_MIN = 1.5;              // em: and it is a tall one
const AXIS = 0.25;                  // em: MathJax's axis over the baseline, where a bracket centres
const PAST_BIGG = 1.25;             // of TeX's largest fixed size: a lone bracket this tall is stretched

export const PILE_PITCH = 1.3;      // em: MathJax's baselines in a pile of text rows (gathered, aligned)
export const PILE_GAP = 0.3;        // em: and what it leaves between one row's ink and the next's at least
const PITCH_KEEP = 0.05;            // em: a pile's row set this much further apart or closer than MathJax's gets its own gap

/** each break of a pile: how much further apart (em) its rows were printed than MathJax sets them: their baselines'
 *  distance less the larger of PILE_PITCH and the rows' ink with PILE_GAP between ("(hydrogen / hydroxide)" 2.4 em
 *  apart, 1.1 em more) */
function pitches(rows: readonly Row[], size: number): number[] {
  const of = rows.map((r) => {
    const gs = [...glyphsOf(r)], base = gs.filter((g) => g.lv === 0);
    const y = base.length ? median(base.map((g) => g.y)) : gs.length ? median(gs.map((g) => g.y)) : 0;
    return { y, top: gs.length ? Math.min(...gs.map((g) => g.ink[1])) : y, foot: gs.length ? Math.max(...gs.map((g) => g.ink[3])) : y };
  });
  return of.slice(1).map((b, i) => {
    const a = of[i]!, natural = Math.max(PILE_PITCH, ((a.foot - a.y) + (b.y - b.top)) / size + PILE_GAP);
    return (b.y - a.y) / size - natural;
  });
}

/** how a pile's lines line up as printed: their left ends, middles or right ends nearest alike (left where they tie) */
function alignOf(rows: readonly Row[]): "left" | "centre" | "right" {
  const ends = rows.map((r) => { const gs = [...glyphsOf(r)]; return gs.length ? [Math.min(...gs.map((g) => g.box[0])), Math.max(...gs.map((g) => g.box[2]))] as const : null; })
    .filter((e) => e !== null);
  if (ends.length < 2) return "left";
  const spread = (xs: number[]) => Math.max(...xs) - Math.min(...xs);
  const left = spread(ends.map((e) => e[0])), mid = spread(ends.map((e) => (e[0] + e[1]) / 2)), right = spread(ends.map((e) => e[1]));
  return left <= Math.min(mid, right) + 0.5 ? "left" : mid <= right ? "centre" : "right";
}

/** a fraction's part's size, pt: its largest glyph, its digits by the numbers' share (MathType's 11 pt in 12 pt), a
 *  glyph in a fraction set small within it (its parts under cut, SMALL_PARTS of the formula's size) one script level up:
 *  \dfrac{1}{\frac{30 × 60}{500}}, its denominator a fraction of small type under MathType's display fraction */
function partShare(r: Row, cut: number): number {
  const share = (g: MG) => g.size / (isDigit(g.c) || ".,·".includes(g.c) ? NUMBER : 1);
  let best = 0;
  for (const a of r.atoms) {
    for (const s of [a.sup, a.sub, a.presup, a.presub]) if (s) for (const g of glyphsOf(s)) best = Math.max(best, share(g));
    const b = a.base;
    if (!b) continue;
    if (!isCon(b)) { best = Math.max(best, share(b)); continue; }
    const n = b.node;
    if (n.k === "frac") {
      const inner = Math.max(partShare(n.num, cut), partShare(n.den, cut));
      best = Math.max(best, inner < cut ? inner / STYLE.script : inner);
    } else for (const g of glyphsOf(b)) best = Math.max(best, share(g));
  }
  return best;
}

/** a construct's character as a line reads it: an arrow's head (a relation: it takes no scripts, nor spaces either
 *  side), a bracket pair's none (no space before it), else "" (a space before it where its gap is one) */
export const conChar = (c: Con): string | null => (c.node.k === "arrow" ? c.node.head.c : c.node.k === "fence" || c.node.k === "delim" ? null : "");   // (a bracket
                                                      //  pair is spaced by its own gaps, none before it, as tall brackets are)

/** prescripts with their base: \prescript{sup}{sub}{base} (mathtools: set flush right against it, as the papers print
 *  nuclides); before nothing, an empty base's scripts */
function preWrap(pre: string, base: string): string {
  const [sup, sub] = pre.split("\u0000") as [string, string];
  return base ? `\\prescript{${sup}}{${sub}}{${base}}` : `{}${sub ? `_{${sub}}` : ""}${sup ? `^{${sup}}` : ""}`;
}

/** an arrow's head after a shaft of extenders "⎯" (Symbol draws a long arrow in pieces: old Higher 2010 P1's "⎯⎯→"),
 *  as one long arrow from the shaft's start (\longrightarrow), its extenders left out */
function longArrows(atoms: readonly Atom[]): Atom[] {
  const out: Atom[] = [], shaft = new Set<Atom>();
  for (const a of atoms) {
    const g = a.base;
    if (!g || isCon(g) || !(g.c in LONG)) continue;
    let x0 = g.box[0];
    for (let grown = true; grown;) {
      grown = false;
      for (const e of atoms) {
        const h = e.base;
        if (!h || isCon(h) || h.c !== EXTENDER || shaft.has(e) || Math.abs(h.y - g.y) >= 0.5 || h.box[0] >= x0 || h.box[2] <= x0 - 0.3 * g.size) continue;
        x0 = h.box[0]; shaft.add(e); grown = true;
      }
    }
    if (x0 < g.box[0]) (a as Atom & { long?: MG }).long = { ...g, c: LONG[g.c]!, x: x0, box: [x0, g.box[1], g.box[2], g.box[3]] };
  }
  for (const a of atoms) {
    if (shaft.has(a)) continue;
    const long = (a as Atom & { long?: MG }).long;
    out.push(long ? { ...a, base: long } : a);
  }
  return out;
}

/** the formula's LaTeX and its expected glyphs: each printed glyph's character, place, x and drop from the formula's
 *  baseline, and size as a share of its size (null where MathJax sets its own: brackets, radicals, big operators) */
export function print(tree: Row, baseline: number, ctx: PrintCtx): { tex: string; expect: Expect[] } {
  const p = new Printer(ctx);
  p.baseline = baseline;
  p.alone = tree.atoms.length === 1;
  p.serif = digitsFace(glyphsOf(tree)) === "serif";
  const tex = p.line(tree, "").trim().replace(/(?:\^\{([^{}]*)\})?([²³])/g, (_, up: string | undefined, n: string) => `^{${up ?? ""}${n === "²" ? 2 : 3}}`);   // (a printed
  return { tex, expect: p.expect };                  // "²", its minus a script of its own in Higher Engineering Science 2016's m⁻²: one power)
}
