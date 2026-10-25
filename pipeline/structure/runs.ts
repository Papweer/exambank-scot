// Runs (stage2-structure 5.8; runs.py): a chunk's glyphs as styled runs of text (docs/data_format.md, "Objects").
//   runs(pg, lines, chunk, ctx) -> Run[]: {s} with b, i, u, sup, sub, size, color, track, font, sx, sy where they apply;
//   each run keeps its glyphs (_g: ids, −1 for a space put back or a variation selector) for the checks and the
//   layout's own-font widths
// Style from the font's flags; scripts from the line model; size where it differs from what the style gives (the
// body's, or a script's share of it); colour where not black; a scale where printed scaled (InDesign's horizontal and
// vertical scale, sx and sy: the size is the text's around it, the other axis the scale); underlined from the
// region's underline rules; tracking (track, thousandths of an em, InDesign's) where a line or a paragraph was
// printed tighter or looser than the face the site draws it in (track(): a paragraph's, a line's own where it differs;
// the export keeps it on the paragraph and on a run only where the run's differs). A sign the papers print at two
// widths is the character with VARIANT after it where printed at its other one (× and − in Trebuchet 2010, sqa-font's
// plain ones Symbol's; a raised full stop, the middle dot it stands for on a full stop's advance), as is a sign printed
// in a later Times New Roman's heavier design (= + × / ±, the 2012-2015 schemes'; sqa-serif's plain ones are the 1998
// design's: HEAVY, HEAVY_WIDE). A word space the
// PDF left out (words placed apart, no space glyph) is put back; a space glyph stands for the special space its gap
// matches (a sixth space, an em beside an equation's sign). Characters stay as printed but Greek capitals typed for
// Latin ones in a Latin word, and Latin letters typed for Greek ones sqa-font lacks.
//   kerning(pg, lines, fonts), paraKern(evidence), docKern(counts): a paragraph's kerning as printed (sections.ts sets
//   its kern 0); track(lines, align, kerned?): the tracking of runs set together; asPrinted(pg, line, ctx): a line's
//   spaces as printed

import { r2, type Box } from "../core/geom.ts";
import { isDigit, isSelector, isSpace } from "../core/chars.ts";
import { face, hasSerifChar, metrics } from "../core/site.ts";
import { median } from "../core/stats.ts";
import type { Family } from "../pdf/faces.ts";
import type { FontInfo, PageModel } from "../pdf/page.ts";
import { BINARY } from "../pdf/symbols.ts";
import type { Lines } from "../text/rows.ts";
import { KERN_TOL } from "../measures/textprofile.ts";
import { UNDER } from "./decorations.ts";
import { itemView, type Placeholder } from "../text/chunks.ts";

export const MISSING_SPACE = 0.5, TRACK_MIN = 0.002, TRACK_PAIRS = 3, TOGETHER = 0.3, SPACE_KIND = 0.02, NARROW = 0.75;
export const VARIANT = "\ufe00";    // a sign's other width (docs/fonts.md): Trebuchet 2010's × and −, a raised full stop,
const TWO_WIDTHS = "×−°";           // Trebuchet 2010's larger degree sign
// em: a sign in the heavier design, told by where its ink starts above the baseline (its "=" 0.12 and its "+" and ×
// at it, Bold's 0.11 and at it, where the 1998 design's start 0.23, 0.07 and 0.13, Bold's 0.22, 0.07 and 0.12)
const HEAVY: Readonly<Record<string, number>> = { "=": 0.175, "+": 0.035, "×": 0.07, "±": 0.035 };   // (its ± on the baseline,
                                    // the 1998 design's 0.069 up)
const HEAVY_WIDE: Readonly<Record<string, number>> = { "/": 0.288 };   // em: told by its ink's width (its / 0.296, Bold's 0.326,
                                    // where the 1998 design's are 0.279 and 0.28)
const NONE = 0x7fffffff;            // (no item: glyph ids are ≥ 0, formulas' < 0)            // (Symbol prints them 1,457 and 3,631 times, Trebuchet 2010 305 and 171: Symbol's the plain)
export const WIDER = 0.06;          // em: a space this much wider (or narrower) than a word space is set as printed
export const LINE_GAPS = 3, STRETCH = 0.4, ALIKE = 0.02;   // a justified line's stretched word gap: the median of its other
                                    // gaps, this many alike within ALIKE em (a justification stretches each the same), past
                                    // a word space by WIDER to STRETCH em (wider are columns, ticks)
export const NO_ROOM = 0.03;        // em: a space with less room than this between its letters is none
export const SY_TOL = 0.02;         // a glyph's vertical scale this far from 1 is printed scaled
export const STRAY = 0.5;           // a space set at less than this share of its letters' size is none
export const WIDE_GAP = 0.45, CODE_SIZE_TOL = 0.6;
export const WIDE_AFTER = "→⇌+";
export const PADDING: readonly [number, number] = [0.08, 0.6];   // em past a word space beside a formula: MathType's padding,
                                    // kept as fixed spaces (a paper in the house font: others are re-set)
export const HOUSE = "Trebuchet2010";
const MS = /^trebuchet(?!2010)/i;   // (Trebuchet MS: sqa-font's shapes, other widths)
const SITE_SPACE = metrics("Regular").adv[" "]! / metrics("Regular").upem;   // (sqa-font's word space, em)
const POINTS = "·⋅∙.";
const TWINS: Record<string, string> = Object.fromEntries([..."ΑΒΕΖΗΙΚΜΝΟΡΤΥΧ"].map((c, i) => [c, "ABEZHIKMNOPTYX"[i]!]));
const LOOKALIKES: Record<string, string> = { "Ʌ": "Λ", "Ʃ": "Σ", "➔": "→", "⚫": "●", "◼": "■" };   // (where sqa-font lacks the first:
                                                                                                 //  Higher GC 2026 Q3's key, an emoji else)

export interface Run {
  s?: string; b?: 1; i?: 1; u?: 1; sup?: 1; sub?: 1; size?: number; color?: string; track?: number; font?: string; sx?: number; sy?: number;
  tab?: 1; lb?: 1; br?: 1;
  tex?: string;                     // a formula's LaTeX (stage 3): the run is the formula; its own settings (maths/run.ts):
  ss?: number; ss2?: number; rel?: number; bin?: number; num?: number; arrow?: number; digits?: "serif"; letters?: "sans";
  eq?: number;                      // its document's style: the question's maths_styles[eq] (0 where absent: the paper's)
  _f?: number;                      // its formula (the side's index)
  _ph?: { w: number; h: number; d: number };   // its printed width, height over its baseline and depth under it (pt)
  _g?: number[];
  _t?: number[];                    // its letter pairs' printed spacing beyond the site face's, em (tracking: a paragraph's)
  _ms?: 1;                          // printed in Trebuchet MS, drawn on sqa-font's widths (Trebuchet 2010's): its paragraph's
  _ts?: number[];                   // tracking by the mean, spaces too (such a run's pairs at its spaces, apart: a justified
                                    // line's are stretched)
  _tk?: [number, number][];         // its pairs sqa-font kerns, in an InDesign house paragraph: their spacing as kerned and
}                                   // as not (the paragraph's tracking measured with them once its kerning is known)
export interface RunCtx {
  size: number;                     // the body's size
  space: number;                    // its word space, em
  sup: number; sub: number;         // a script's share of its base's size
  rules: readonly Box[];            // the region's underline rules
  spaces: Record<string, number> | null;   // the special spaces sqa-font has, em (sixth, eighth, hair)
  wide: Record<string, number> | null;     // and the en and em spaces (beside an equation's sign only)
  house: boolean;                   // the document is set in the house font
  serifBody?: boolean;              // its body is Times (an old scheme): its Times text set in sqa-serif where it has the character
  docKern: "kerned" | "unkerned" | "mixed" | null;   // a re-set document's kerning, decided once (docKern); null: a house
                                    // document's, each paragraph's own (paraKern)
  code: readonly Family[]; codeSize: Partial<Record<Family, number>>;   // the faces it prints code in
  fonts: readonly FontInfo[];
  hasChar(c: string): boolean;
}

type Attrs = Omit<Run, "s" | "tab" | "lb" | "br" | "_g" | "_t" | "_ts" | "_tk">;
const KEYS = ["b", "i", "u", "sup", "sub", "size", "color", "track", "font", "sx", "sy", "_ms"] as const;   // (_ms: a run apart where
                                    // its letters were printed in Trebuchet MS, its tracking their own)
const keyOf = (a: Attrs) => KEYS.map((k) => a[k] ?? "").join("|");

/** the site's font for code a face prints: sqa-serif for code in a serif face (2014-2017's Times), sqa-code else */
export const codeFont = (fam: Family) => (fam === "serif" || fam === "text-serif" || fam === "word-maths" ? "serif" : "code");
const SERIF: readonly Family[] = ["serif", "text-serif"];   // (Times: on a house paper, set in sqa-serif as printed, code or not:
                                                          //  N5 CS 2018's flowcharts and mock web pages)

const combos = new Map<string, [number, string][]>();

/** the fewest spaces (five at most) whose widths add up to gap em within SPACE_KIND, or null */
function spacesFor(gap: number, spaces: Record<string, number>): string | null {
  const key = Object.entries(spaces).sort().map(([c, w]) => `${c}${w}`).join();
  let table = combos.get(key);
  if (!table) {
    const found = new Map<number, string>(), chars = Object.keys(spaces).sort((a, b) => spaces[b]! - spaces[a]!);
    const walk = (n: number, from: number, combo: string, w: number) => {
      if (combo.length === n) { const r = Math.round(w * 1000) / 1000; if (!found.has(r)) found.set(r, combo); return; }
      for (let i = from; i < chars.length; i++) walk(n, i, combo + chars[i], w + spaces[chars[i]!]!);
    };
    for (let n = 1; n <= 5; n++) walk(n, 0, "", 0);
    combos.set(key, (table = [...found].sort((a, b) => a[0] - b[0])));
  }
  const fits = table.filter(([w]) => Math.abs(w - gap) <= SPACE_KIND);
  if (!fits.length) return null;
  return fits.reduce((best, f) => ([...f[1]].length < [...best[1]].length || ([...f[1]].length === [...best[1]].length && Math.abs(f[0] - gap) < Math.abs(best[0] - gap)) ? f : best))[1];
}

const ON_FORMULA = 0.5;             // pt: text this near a formula's baseline stands on it

/** a chunk with no glyph on its page line's baseline (that line's level-0 glyphs another text's or a formula's): its own
 *  baseline, a formula's in it (the line's baseline a formula's denominator: the text on the formula's own is level
 *  with it, 2021 AH scheme Q4's "state dy/dt"), else its lowest level's, and how far its levels shift (a text all raised
 *  or lowered is set where it printed: a figure's "(b)" no superscript, N5 Chemistry 2014 Q8); null where it has one */
export function lifted(pg: PageModel, chunk: readonly number[], ph: readonly Placeholder[] = []): { base: number; shift: number; formula: boolean } | null {
  const v = itemView(pg, ph), printed = chunk.filter((k) => k >= 0 && !isSpace(v.ch(k))), levels = printed.map((k) => v.lv(k));
  if (!levels.length || levels.includes(0)) return null;
  const own = chunk.filter((k) => k < 0).map((k) => v.y(k));
  if (own.length) return { base: median(own), shift: 0, formula: true };
  const shift = levels.every((l) => l > 0) ? Math.min(...levels) : levels.every((l) => l < 0) ? Math.max(...levels) : 0;
  return shift ? { base: median(printed.filter((k) => v.lv(k) === shift).map((k) => v.y(k))), shift, formula: false } : null;
}
/** a formula in a line: where it printed, and its run */
export interface FormulaItem extends Placeholder { run: Run }

export function runs(pg: PageModel, ln: Lines, chunk: readonly number[], ctx: RunCtx, ph: readonly FormulaItem[] = []): Run[] {
  const g = pg.glyphs, v = itemView(pg, ph), ch = v.ch, sp = (k: number) => isSpace(ch(k)), maths = (k: number) => k < 0;
  const up = lifted(pg, chunk, ph), onFormula = up?.formula ? up.base : null, shift = up && !up.formula ? up.shift : 0;
  const lv = (k: number) => (onFormula !== null && k >= 0 && Math.abs(v.y(k) - onFormula) <= ON_FORMULA ? 0 : k >= 0 ? v.lv(k) - shift : v.lv(k));
  const fam = (k: number) => ctx.fonts[g.font[k]!]!.family;
  const isCode = (k: number) => ctx.code.includes(fam(k)) && (ctx.codeSize[fam(k)] === undefined || Math.abs(g.size[k]! - ctx.codeSize[fam(k)]!) <= CODE_SIZE_TOL);
  const fontOf = (k: number) => (isCode(k) ? codeFont(fam(k)) : SERIF.includes(fam(k)) && (ctx.house || (ctx.serifBody && hasSerifChar(ch(k)))) ? "serif" : null);
  const underlined = (k: number, any = false) => {
    if (g.dir[k] !== 0 || (!any && sp(k))) return false;
    const cx = (g.box[4 * k]! + g.box[4 * k + 2]!) / 2;
    const y = ln.y[k]!;                                // (its y as the line reads it: a raised decimal point on the baseline)
    return ctx.rules.some((r) => r[0] - 0.5 <= cx && cx <= r[2] + 0.5 && y + UNDER[0] <= (r[1] + r[3]) / 2 && (r[1] + r[3]) / 2 <= y + UNDER[1] * g.size[k]!);
  };
  const glyphs = chunk.filter((k) => k >= 0);
  const small = smallCaps(pg, glyphs, ctx);           // (small caps: capitals printed at that share of the size)
  const plain = glyphs.filter((k) => !sp(k) && lv(k) === 0 && Math.abs(g.sy[k]! - 1) <= SY_TOL).map((k) => g.size[k]!);
  const around = plain.length ? median(plain) : ctx.size;   // (the size of the text a scaled run sits in)
  const attrs = (k: number): Attrs => {
    const a: Attrs = {};
    if (g.bold[k]) a.b = 1;
    if (g.italic[k]) a.i = 1;
    const f = fontOf(k);
    if (f) a.font = f;
    if (lv(k) > 0) a.sup = 1; else if (lv(k) < 0) a.sub = 1;
    const want = lv(k) ? ctx.size * (lv(k) > 0 ? ctx.sup : ctx.sub) : ctx.size;
    let sz = g.size[k]!;                              // (its horizontal size; its height that times sy)
    if (Math.abs(g.sy[k]! - 1) > SY_TOL) {            // (printed scaled: its size the text's around it, the other axis its scale)
      const h = sz * g.sy[k]!;
      if (Math.abs(h - around) <= Math.abs(sz - around)) { a.sx = Math.round((sz / h) * 1000) / 1000; sz = h; }   // (N5 CS 2014 Q11's wide
      else a.sy = Math.round(g.sy[k]! * 1000) / 1000;                                                           //  hyphens; to 0.1%, as a
                                                                                                                //  whole line's width hangs on it)
    }
    sz *= small.get(k) ?? 1;
    if (Math.abs(sz - want) > (lv(k) ? 0.3 : 0.05)) a.size = r2(sz);
    if (g.color[k]) a.color = `#${g.color[k]!.toString(16).padStart(6, "0")}`;
    if (!f && ctx.house && MS.test(ctx.fonts[g.font[k]!]!.name)) a._ms = 1;   // (on a house paper: a re-set one is fitted as a whole)
    if (underlined(k)) a.u = 1;
    return a;
  };
  const sign = (before: number, after: number) => (WIDE_AFTER.includes(ch(before)) && lv(before) === 0) || (WIDE_AFTER.includes(ch(after)) && lv(after) === 0);
  const signSpaces = (before: number, after: number, gap: number) =>
    !ctx.wide || !ctx.spaces || gap < WIDE_GAP || !sign(before, after) ? null : spacesFor(gap, { ...ctx.spaces, ...ctx.wide });
  const spaceAt: number[] = [], spaceGapsOf: number[] = [];   // (the chunk's single spaces and their gaps, em)
  chunk.forEach((k, i) => {
    if (!sp(k) || i === 0 || i === chunk.length - 1 || sp(chunk[i - 1]!) || sp(chunk[i + 1]!)) return;
    spaceAt.push(i); spaceGapsOf.push((v.a0(chunk[i + 1]!) - v.a1(chunk[i - 1]!)) / Math.max(v.size(chunk[i - 1]!), v.size(chunk[i + 1]!)));   // (in the text's em)
  });
  const plainGaps = spaceGapsOf.filter((_, j) => !maths(chunk[spaceAt[j]! - 1]!) && !maths(chunk[spaceAt[j]! + 1]!));
  const wordGap = plainGaps.length ? median(plainGaps) : null;   // (the line's word space between words, em)
  const wide = (gap: number, others: readonly number[]): string | null => {   // (a space unlike the chunk's others)
    if (!ctx.spaces) return null;
    const word = others.length >= LINE_GAPS ? median(others) : null;   // (a justified line's: its gaps stretched alike, past
    const stretched = word !== null && word > ctx.space + WIDER && word <= ctx.space + STRETCH   //  a word space)
      && others.filter((o) => Math.abs(o - word) <= ALIKE).length >= LINE_GAPS;
    if (stretched) {                                  // against the line's own word gap, which a justified line stretched:
      if (gap > word! + WIDER) {                          // wider, a word space and fixed spaces for the rest (the stretch
        const rest = spacesFor(gap - word!, ctx.spaces);     //  the word space's); narrower in a stretched line, fixed spaces
        return rest ? " " + rest : null;                     //  only (a no-break space the justification left alone, "4·1 ×
      }                                                      //  10²⁶"); alike, word spaces however wide
      return gap < word! - WIDER ? spacesFor(gap, ctx.spaces) : null;
    }                                                 // (else, a line not stretched: against a word space, those wider set as
    return gap > ctx.space + WIDER && (!others.length || others.some((o) => o <= ctx.space + SPACE_KIND))   //  printed, a word space
      ? spacesFor(gap, { " ": SITE_SPACE, ...ctx.spaces }) : null;                                          //  and more)
  };
  const spaceChar = (i: number, em: number): string => {   // (em: the size it is drawn at)
    const k = chunk[i]!;
    let before = NONE, after = NONE;
    for (let j = i - 1; j >= 0; j--) if (!sp(chunk[j]!)) { before = chunk[j]!; break; }
    for (let j = i + 1; j < chunk.length; j++) if (!sp(chunk[j]!)) { after = chunk[j]!; break; }
    const near = before !== NONE ? before : after;
    if (near !== NONE && g.size[k]! < STRAY * v.size(near)) return "";   // (a stray space set tiny: "d ays", Higher CS 2022 Q13's notes)
    if (!ctx.spaces || isCode(k)) return " ";
    if (before === NONE || after === NONE || sp(chunk[i - 1]!) || sp(chunk[i + 1]!)) return " ";
    const gap = (v.a0(after) - v.a1(before)) / em, spaces = { ...ctx.spaces, ...(sign(before, after) ? ctx.wide ?? {} : {}) };
                                    // (in the em it is drawn at, not its glyph's: N5 GC 2021 Q1's "Ø 20", its space printed at 5 pt)
    if (gap < NO_ROOM) return "";                     // (a space that takes no room: a stray one, "d ays" in 6 pt notes)
    let best: string | null = null;
    for (const c of Object.keys(spaces)) if (best === null || Math.abs(spaces[c]! - gap) < Math.abs(spaces[best]! - gap)) best = c;
    if (best !== null && Math.abs(spaces[best]! - gap) <= SPACE_KIND) return best;
    if (ctx.house && (maths(before) || maths(after))) {   // MathType's padding beside a formula, over the word space (AH
      const own = (g.box[4 * k + 2]! - g.box[4 * k]!) / g.size[k]!;   //  Mathematics' "Find dy/dx in": 0.24 em): over the line's
      const word = wordGap !== null && wordGap >= own ? wordGap : own;   //  word space where a justified line
      if (PADDING[0] <= gap - word && gap - word <= PADDING[1]) return " " + (spacesFor(gap - word, ctx.spaces) ?? "");   //  stretched it
    }                                                 //  (its stretch no padding), else the space glyph's (a unit's thin space no word's)
    return wide(gap, [...spaceGapsOf.filter((_, j) => j !== spaceAt.indexOf(i)), ...putGaps.values()]) ?? signSpaces(before, after, gap) ?? " ";
  };
  const apart = (i: number): boolean => {             // (a space left out between chunk[i] and the glyph before)
    const k = chunk[i]!, p = chunk[i - 1]!, at = (j: number) => (j >= 0 && j < chunk.length ? chunk[j]! : NONE);
    const gap = (a: number, b: number) => v.a0(b) - v.a1(a), limit = MISSING_SPACE * ctx.space * v.size(k);
    const digit = (h: number) => h !== NONE && isDigit(ch(h));
    if ((POINTS.includes(ch(k)) && digit(p) && digit(at(i + 1))) || (POINTS.includes(ch(p)) && digit(k) && digit(at(i - 2)))) return false;
    for (const j of [i, i - 1]) {                     // (an operator, this glyph or the one before: its two gaps together)
      const op = at(j), before = at(j - 1), after = at(j + 1);
      if (op !== NONE && BINARY.has(ch(op)) && before !== NONE && after !== NONE && !sp(before) && !sp(after) && lv(before) === 0 && lv(after) === 0) {
        const g0 = gap(before, op), g1 = gap(op, after);
        if (Math.abs(g0 - g1) <= TOGETHER * limit) return (g0 + g1) / 2 > limit;
      }
    }
    return gap(p, k) > limit;
  };
  const putGaps = new Map<number, number>();         // (where a space left out is put back: its gap, em)
  {
    let p = -1, spacedSince = false;
    chunk.forEach((k, i) => {
      if (sp(k)) { spacedSince = true; return; }
      if (p >= 0 && !spacedSince && lv(k) === 0 && apart(i)) putGaps.set(i, (v.a0(k) - v.a1(chunk[p]!)) / v.size(k));
      p = i; spacedSince = false;
    });
  }
  const latinWord = (i: number) => {
    const word: string[] = [];
    for (const step of [-1, 1]) for (let j = i + step; j >= 0 && j < chunk.length && !sp(chunk[j]!); j += step) word.push(ch(chunk[j]!));
    return word.some((c) => /^[A-Za-z0-9]$/.test(c)) && !word.some((c) => c >= "Ͱ" && c <= "Ͽ" && !(c in TWINS));
  };
  const out: Run[] = [];
  const add = (c: string, a: Attrs, k: number) => {
    if (a.font === "serif" && !hasSerifChar(c) && !isSelector(c)) { a = { ...a }; delete a.font; }   // (what sqa-serif has not, a
    const last = out[out.length - 1];                                                                //  special space: the house face's)
    if (last?.s !== undefined && keyOf(last) === keyOf(a)) { last.s += c; last._g!.push(k); }
    else out.push({ s: c, ...a, _g: [k] });
  };
  let prev: [number, Attrs] | null = null, base: [number, Attrs] | null = null, spaced = false;
  const inherit = (frm: [number, Attrs] | null): Attrs => {      // (the glyph before's style, or the base's; a formula's none)
    const from = frm ?? prev;
    if (!from || maths(from[0])) return {};
    const { u, sup, sub, ...rest } = from[1];
    return rest;
  };
  chunk.forEach((k, i) => {
    if (sp(k)) {
      let from = lv(k) === 0 && prev && lv(prev[0]) ? base : prev;   // (after a script, on the baseline: its base's)
      const nx = chunk.slice(i + 1).find((j) => !sp(j));
      if (from && nx !== undefined && nx >= 0 && lv(nx) === lv(k) && Math.abs(v.size(from[0]) - g.size[k]!) > 0.3 && Math.abs(g.size[nx]! - g.size[k]!) <= 0.3)
        from = [nx, attrs(nx)];                         // (set as the text after it, not as a sign before it at another size: AH CS
      const a = inherit(from);                          //  2026 Q1's Times "→" at 12 pt, its 11 pt spaces)
      if (lv(k)) a[lv(k) > 0 ? "sup" : "sub"] = 1;
      if (underlined(k, true)) a.u = 1;
      const f = fontOf(k);
      if (f) a.font = f; else delete a.font;            // (a word space after code is the text's)
      for (const c of spaceChar(i, a.size ?? (a.sup ? ctx.size * ctx.sup : a.sub ? ctx.size * ctx.sub : ctx.size))) add(c, a, k);
      spaced = true;
      return;
    }
    let a: Attrs = maths(k) ? {} : attrs(k);
    if (prev && !spaced && lv(k) === 0) {
      const gap = (v.a0(k) - v.a1(prev[0])) / v.size(k);
      let put = "";
      if (putGaps.has(i)) {                             // (a gap as wide as a menu bar's, Higher CS 2018 Q13's: as printed)
        const narrow = ctx.spaces && gap < NARROW * ctx.space ? spacesFor(gap, ctx.spaces) : null;
        const others = [...spaceGapsOf, ...[...putGaps].filter(([j]) => j !== i).map(([, w]) => w)];
        put = signSpaces(prev[0], k, gap) ?? narrow ?? (k >= 0 && isCode(k) ? null : wide(gap, others)) ?? " ";
      } else if (ctx.house && (maths(prev[0]) || maths(k)) && ctx.spaces && gap >= PADDING[0] / 2) {
        put = spacesFor(gap, ctx.spaces) ?? "";         // (a formula set against a word or a stop keeps MathType's padding:
      }                                                 //  "⟨t⟩.", 0.05 em)
      const pa = inherit(lv(prev[0]) ? base : null);
      if (prev[1].u && a.u) pa.u = 1;                   // (a space put back between underlined letters: under the rule too)
      for (const c of put) add(c, pa, -1);
    }
    if (maths(k)) {                                   // a formula: its run
      out.push({ ...ph[-1 - k]!.run });
      prev = [k, a]; spaced = false; base = prev;
      return;
    }
    let c = ch(k);
    const st = ctx.hasChar(c) ? null : styled(c);     // (a Word equation's word in a text, which the house face has not: its
    if (st) {                                         //  letters, in the serif they print like, bold or italic)
      c = st.c;
      a = { ...a, ...(st.b ? { b: 1 } : {}), ...(st.i ? { i: 1 } : {}), ...(hasSerifChar(c) ? { font: "serif" as const } : {}) };
    }
    if (c in LOOKALIKES && !ctx.hasChar(c)) c = LOOKALIKES[c]!;
    if (c in TWINS && latinWord(i)) c = TWINS[c]!;
    add(c, a, k);
    if (!a.font && ((TWO_WIDTHS.includes(c) && ctx.fonts[g.font[k]!]!.name.startsWith(HOUSE)) || (c === "·" && g.c[k] === "."))) add(VARIANT, a, -1);
    else if (a.font === "serif" && ((HEAVY[c] !== undefined && (g.y[k]! - g.ink[4 * k + 3]!) / g.size[k]! < HEAVY[c]!)
      || (HEAVY_WIDE[c] !== undefined && (g.ink[4 * k + 2]! - g.ink[4 * k]!) / g.size[k]! > HEAVY_WIDE[c]!))) add(VARIANT, a, -1);
    prev = [k, a]; spaced = false;
    if (lv(k) === 0) base = prev;
  });
  while (out.length && out[out.length - 1]!.s !== undefined && !out[out.length - 1]!.s!.trim()) out.pop();
  for (const r of out) if (r.s !== undefined) {
    const t = pairGaps(pg, r, ctx, small);
    if (t.letters.length) r._t = t.letters;
    if (t.spaces.length) r._ts = t.spaces;
    if (t.kerned.length) r._tk = t.kerned;
  }
  track([out], undefined, "kerned");
  return out;
}

/** a mathematical alphanumeric character (Cambria Math sets a Word equation's words so: "𝑘𝐽", "𝐚𝐧𝐝") as the letter or
 *  digit it styles and whether it is bold and italic; null for another (script, fraktur, double-struck, sans, monospace) */
function styled(c: string): { c: string; b: boolean; i: boolean } | null {
  const o = c.codePointAt(0)!, plain = () => c.normalize("NFKC");
  if (o === 0x210e) return { c: "h", b: false, i: true };   // (italic h: Planck's constant, the italic alphabet's gap)
  for (const [from, each] of [[0x1d400, 52], [0x1d6a8, 58]] as const) {   // (Latin, Greek: bold, italic, bold italic)
    const n = Math.floor((o - from) / each);
    if (o >= from && n < 3) return { c: plain(), b: n !== 1, i: n > 0 };
  }
  return o >= 0x1d7ce && o <= 0x1d7d7 ? { c: plain(), b: true, i: false } : null;   // (bold digits)
}

/** a chunk's small caps: house-face capitals printed narrower than sqa-font's (SMALL_CAPS of their width: the font's
 *  small-cap glyphs, named as the capitals they are), each with the share of the size they are set at, the chunk's
 *  median, to the nearest 0.05 (Higher GC 2016 Q1's "Radius", once capitals squeezed by letter spacing) */
function smallCaps(pg: PageModel, chunk: readonly number[], ctx: RunCtx): Map<number, number> {
  const g = pg.glyphs, found: [number, number][] = [];
  for (const k of chunk) {
    const c = g.c[k]!, f = ctx.fonts[g.font[k]!]!;
    if (!/^\p{Lu}$/u.test(c) || !f.name.startsWith(HOUSE) || !(c in metrics("Regular").adv)) continue;   // (turned too: N5 D&M 2019 Q1's "Ø30")
    const m = metrics(face({ b: g.bold[k], i: g.italic[k] })), r = (g.a1[k]! - g.a0[k]!) / ((m.adv[c]! * g.size[k]!) / m.upem);
    if (r >= SMALL_CAPS[0] && r <= SMALL_CAPS[1]) found.push([k, r]);
  }
  if (!found.length) return new Map();
  const share = Math.round(median(found.map(([, r]) => r)) * 20) / 20, top = median(found.map(([k]) => g.y[k]! - g.ink[4 * k + 1]!));
  for (const k of chunk) {                            // (a small cap as wide as its capital, an I: its ink as tall as theirs)
    if (found.some(([j]) => j === k) || !/^\p{Lu}$/u.test(g.c[k]!) || !ctx.fonts[g.font[k]!]!.name.startsWith(HOUSE) || g.dir[k] !== 0) continue;
    if (Math.abs(g.y[k]! - g.ink[4 * k + 1]! - top) <= 0.03 * g.size[k]!) found.push([k, share]);
  }
  return new Map(found.map(([k]) => [k, share]));
}
const SMALL_CAPS = [0.65, 0.92] as const;

/** how a paragraph's house-face pairs that sqa-font kerns were printed (InDesign's kerning, per paragraph): `plain`, at
 *  their letters' advances, and `kerned`, at sqa-font's kerning, each as the kerning those pairs come to (em) and their
 *  count; within KERN_TOL beyond the run's tracking, a pair kerned under twice that telling nothing (at both). Not
 *  code, Times or Trebuchet MS (drawn on other widths), nor a scaled glyph or a small cap (another advance) */
export function kerning(pg: PageModel, lines: readonly (readonly Run[])[], fonts: readonly FontInfo[]): Kerning {
  const g = pg.glyphs, out: Kerning = { plain: 0, kerned: 0, nPlain: 0, nKerned: 0 };
  for (const r of lines.flat()) {
    if (r.s === undefined || !r._g || r.font || r._ms || r.sx || r.sy) continue;
    const m = metrics(face(r)), gs = r._g, cs = [...r.s], t = (r.track ?? 0) / 1000;
    for (let j = 1; j < gs.length; j++) {
      const a = gs[j - 1]!, b = gs[j]!, ca = cs[j - 1]!, cb = cs[j]!;
      if (a < 0 || b < 0 || isSpace(ca) || isSpace(cb) || g.dir[a] !== g.dir[b] || g.font[a] !== g.font[b] || Math.abs(g.size[a]! - g.size[b]!) > 0.01) continue;
      if (!fonts[g.font[a]!]!.name.startsWith(HOUSE) || (r.size !== undefined && Math.abs(r.size - g.size[a]!) > 0.3) || !(ca in m.adv)) continue;
      const kern = (m.kern[ca + cb] ?? 0) / m.upem;
      if (Math.abs(kern) < 2 * KERN_TOL) continue;
      const gap = (g.a0[b]! - g.a0[a]!) / g.size[a]! - m.adv[ca]! / m.upem - t;   // (its letters apart along the line, beyond the
      if (Math.abs(gap) <= KERN_TOL) { out.plain += Math.abs(kern); out.nPlain++; }   //  first's advance and the tracking)
      else if (Math.abs(gap - kern) <= KERN_TOL) { out.kerned += Math.abs(kern); out.nKerned++; }
    }
  }
  return out;
}
export interface Kerning { plain: number; kerned: number; nPlain: number; nKerned: number }
export const UNKERNED = 0.06;       // em: a paragraph's pairs printed plain come to this at least before it is unkerned (the run
                                    // rule's: two of 0.03 or one of 0.06; Higher GC 2022 Q3's "ELEVATION" 0.15)
export const DOC_PAIRS = 10, DOC_PLAIN = 0.3, DOC_KERNED = 0.6;   // (a re-set document's strong pairs: that many at least, else
                                    // unkerned; kerned that share or less, unkerned (Word's, 22% at most: AH CS 2024's scheme,
                                    // its full stops after w and y set tight); that or more, kerned (InDesign's Trebuchet MS
                                    // papers, 67% at least); between, mixed)

/** an InDesign paragraph's kerning from its evidence (kerning()): "unkerned" where its pairs printed plain come to
 *  UNKERNED and none was kerned; "mixed" where they do and some were (kept kerned, flagged: Higher CS 2019 Q16's mock
 *  page footer, a paragraph's lone pair printed plain); "kerned" else (too little printed plain to tell: a pair) */
export function paraKern(k: Kerning): "kerned" | "unkerned" | "mixed" {
  if (k.plain < UNKERNED - 1e-9) return "kerned";
  return k.nKerned ? "mixed" : "unkerned";
}

/** a re-set document's kerning, decided once (Word sets Trebuchet MS unkerned unless told to; textprofile.ts's counts):
 *  too few pairs to tell is Word's, as 91 of the 100 re-set documents are (every InDesign one prints 44 or more; the
 *  short GC schemes, N5 2025-26, Higher 2026, AH 2025, 4 to 8) */
export function docKern(k: { plain: number; kerned: number }): "kerned" | "unkerned" | "mixed" {
  const n = k.plain + k.kerned, share = k.kerned / n;
  if (n < DOC_PAIRS || share <= DOC_PLAIN) return "unkerned";
  return share >= DOC_KERNED ? "kerned" : "mixed";
}

const mean = (a: readonly number[]) => a.reduce((x, y) => x + y, 0) / a.length;

/** a line's single spaces set as printed where they are WIDER than a word space or as much narrower, beyond what its
 *  tracking gives them, in a paragraph that is not justified (they cannot be its justification's: N5 CS 2023 Q19's
 *  breadcrumbs, their ">" set 0.4-0.6 em apart, 2025 Q20's 0.21 em after); not in code or Trebuchet MS (its spaces
 *  in its tracking). After track(): a space's run's tracking is its line's. */
export function asPrinted(pg: PageModel, line: readonly Run[], ctx: RunCtx): void {
  if (!ctx.spaces) return;
  const g = pg.glyphs, seq: { r: Run; i: number; k: number; c: string }[] = [];
  for (const r of line) {                            // (a run it leaves out parts its neighbours: a formula's, not a gap)
    if (r.s !== undefined && r._g && !r.font && !r._ms) [...r.s].forEach((c, i) => seq.push({ r, i, k: r._g![i]!, c }));
    else seq.push({ r, i: -1, k: -1, c: "" });
  }
  for (let j = seq.length - 2; j >= 1; j--) {         // (from the end: a replacement moves what follows it in its run)
    const a = seq[j - 1]!, sp = seq[j]!, b = seq[j + 1]!;
    if (sp.c !== " " || a.k < 0 || b.k < 0 || isSpace(a.c) || isSpace(b.c) || g.dir[a.k] !== g.dir[b.k]) continue;
    const r = sp.r, em = r.sup || r.sub ? r.size ?? ctx.size * (r.sup ? ctx.sup : ctx.sub)   // (the size it is drawn at: a
      : Math.max(g.size[a.k]!, g.size[b.k]!);         //  script's own, Higher Physics 2025 Q10's "10⁻¹⁹ J"; else the text's, not
                                                      //  a script's: "31st May")
    const tr = (sp.r.track ?? 0) / 1000, gap = (g.a0[b.k]! - g.a1[a.k]!) / em - 2 * tr;   // (CSS spaces after the letter and the space)
    if (Math.abs(gap - ctx.space) <= WIDER) continue;
    const put = spacesFor(gap, { " ": SITE_SPACE, ...ctx.spaces });
    if (!put || put === " ") continue;
    const cs = [...sp.r.s!];
    cs.splice(sp.i, 1, ...put);
    sp.r.s = cs.join("");
    sp.r._g!.splice(sp.i, 1, sp.k, ...Array<number>([...put].length - 1).fill(-1));
  }
}

/** the tracking of lines of runs set together (a line, a paragraph's lines), each run's `track` (thousandths of an em):
 *  per face drawn (sqa-font, sqa-code, sqa-serif), the median of their pairs' spacing over TRACK_PAIRS pairs at least
 *  (an InDesign house paragraph's pairs sqa-font kerns, `_tk`, too where its kerning is given: as kerned or as not),
 *  TRACK_MIN em or more (half that over TRACK_MANY pairs), on every run of that face; a line of LINE_PAIRS pairs whose
 *  own median differs by more than LINE_OWN keeps its own. Trebuchet MS by the mean of the paragraph's pairs, spaces
 *  too, a line never its own: its lines differ by their letters' widths (up to a point; the layout check flags them),
 *  not their tracking */
export function track(lines: readonly (readonly Run[])[], align?: "j" | "ja", kerned?: "kerned" | "plain"): void {
  const faceOf = (r: Run) => (r.font ?? "") + (r._ms ? "/ms" : "");
  const faces = new Set(lines.flat().filter((r) => r.s !== undefined).map(faceOf));
  const stretched = (ln: readonly Run[]) => align === "ja" || (align === "j" && ln !== lines[lines.length - 1]);   // (a justified
  const pairs = (ln: readonly Run[]) => (r: Run) => [...(r._t ?? []), ...(stretched(ln) ? [] : r._ts ?? []),   //  line's spaces are
    ...(kerned && r._tk ? r._tk.map((p) => p[kerned === "kerned" ? 0 : 1]) : [])];                              //  its own)
  for (const f of faces) {
    const of = (ln: readonly Run[]) => ln.filter((r) => r.s !== undefined && faceOf(r) === f), all = lines.flatMap((ln) => of(ln).flatMap(pairs(ln)));
    const ms = f.endsWith("/ms"), mid = ms ? mean : median;
    const whole = all.length >= TRACK_PAIRS ? mid(all) : 0;
    for (const ln of lines) {
      const own = of(ln).flatMap(pairs(ln)), alone = !ms && own.length >= LINE_PAIRS && Math.abs(mid(own) - whole) > LINE_OWN;
      const mine = alone ? mid(own) : whole, seen = alone ? own.length : all.length;
      const t = Math.abs(mine) >= (seen >= TRACK_MANY ? TRACK_MIN / 2 : TRACK_MIN) ? Math.round(mine * 1000) : 0;   // (a paragraph's many
                                    // pairs measure InDesign's −1 and −2: N5 GC 2018 Q3's lines a point long without)
      for (const r of of(ln)) { if (t) r.track = t; else delete r.track; }
    }
  }
}
const LINE_PAIRS = 12, LINE_OWN = 0.003, TRACK_MANY = 40;

/** how much further apart (em) than its site face sets them each pair of a run's letters was printed in the face that
 *  face draws (the house font, InDesign's tracking: a paragraph's, set by hand to keep its lines' breaks; Courier New
 *  or Times, which sqa-code and sqa-serif draw on their own widths: Higher CS 2021's code set 0.036 em tight); a run in
 *  Trebuchet MS, which sqa-font draws on Trebuchet 2010's widths, its spaces' pairs too (its paragraph's mean); kerned
 *  as a re-set document is. In an InDesign house paragraph a pair sqa-font kerns by twice KERN_TOL or more is apart
 *  (`kerned`, its spacing as kerned and as not): printed kerned or not (kerning()), it would tell the paragraph's
 *  kerning, not its tracking, until that is known */
function pairGaps(pg: PageModel, run: Run, ctx: RunCtx, small: ReadonlyMap<number, number>): { letters: number[]; spaces: number[]; kerned: [number, number][] } {
  const m = metrics(face(run)), g = pg.glyphs, gs = run._g!, cs = [...run.s!], gaps: number[] = [], spaces: number[] = [], both: [number, number][] = [];
  const drawn = (f: FontInfo) => (run.font === "code" ? f.family === "code" : run.font === "serif" ? SERIF.includes(f.family) : run._ms ? MS.test(f.name) : f.name.startsWith(HOUSE));
  const unknown = ctx.docKern === null && !run.font && !run._ms, kerned = ctx.docKern !== "unkerned";   // (an InDesign
                                    // paragraph's kerning is told by these pairs, after its tracking)
  for (let j = 1; j < gs.length; j++) {             // (each pair as the run holds it: a printed space set as a sixth space
    const a = gs[j - 1]!, b = gs[j]!, ca = cs[j - 1]!, cb = cs[j]!;   //  is measured as one, Higher GC 2026 Q3's "Ø 7.5")
    if (a < 0 || b < 0 || (!run._ms && (isSpace(ca) || isSpace(cb))) || (isSpace(ca) && isSpace(cb)) || g.dir[a] !== g.dir[b]) continue;
    const fa = ctx.fonts[g.font[a]!]!, fb = ctx.fonts[g.font[b]!]!;
    if (!drawn(fa) || fb.name !== fa.name || Math.abs(g.size[a]! - g.size[b]!) > 0.01 || !(ca in m.adv)) continue;
    const kern = kerned ? (m.kern[ca + cb] ?? 0) : 0;
    const sz = g.size[a]! * (small.get(a) ?? 1), setAt = ((m.adv[ca]! + kern) * sz) / m.upem;   // (a small cap at its share)
    const gap = (g.a0[b]! - g.a0[a]! - setAt) / g.size[a]!;   // (along its line, turned too)
    if (unknown && Math.abs(kern) >= 2 * KERN_TOL * m.upem) both.push([gap, gap + (kern * sz) / m.upem / g.size[a]!]);
    else (isSpace(ca) || isSpace(cb) ? spaces : gaps).push(gap);
  }
  return { letters: gaps, spaces, kerned: both };
}
