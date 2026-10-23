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
// plain ones Symbol's; a raised full stop, the middle dot it stands for on a full stop's advance). A word space the PDF left out
// (words placed apart, no space glyph) is put back; a space glyph stands for the special space its gap matches (a
// sixth space, an em beside an equation's sign). Characters stay as printed but Greek capitals typed for Latin ones in
// a Latin word, and Latin letters typed for Greek ones sqa-font lacks.

import type { Box } from "../core/geom.ts";
import { isDigit, isSpace } from "../core/chars.ts";
import { face, metrics } from "../core/site.ts";
import type { Family } from "../pdf/faces.ts";
import type { FontInfo, PageModel } from "../pdf/page.ts";
import { BINARY } from "../pdf/symbols.ts";
import type { Lines } from "../text/rows.ts";

export const MISSING_SPACE = 0.5, TRACK_MIN = 0.002, TRACK_PAIRS = 3, TOGETHER = 0.3, SPACE_KIND = 0.02, NARROW = 0.75;
export const VARIANT = "\ufe00";    // a sign's other width (docs/fonts.md): Trebuchet 2010's × and −, a raised full stop
const TWO_WIDTHS = "×−";            // (Symbol prints them 1,457 and 3,631 times, Trebuchet 2010 305 and 171: Symbol's the plain)
export const WIDER = 0.06, NO_ROOM = 0.03, SY_TOL = 0.02, STRAY = 0.5;   // (STRAY: a space set at less than this share of its
                                                                          //  letters' size is none)   // em: a space this much wider than a word space is set as printed; one with
                                              // less room than this between its letters is none
export const UNDER: readonly [number, number] = [0.3, 0.35];
export const PADDING: readonly [number, number] = [0.08, 0.6];
export const WIDE_GAP = 0.45, CODE_SIZE_TOL = 0.6;
export const WIDE_AFTER = "→⇌+";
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
  _g?: number[];
  _t?: number[];                    // its letter pairs' printed spacing beyond the site face's, em (tracking: a paragraph's)
  _ms?: 1;                          // printed in Trebuchet MS, drawn on sqa-font's widths (Trebuchet 2010's): its paragraph's
  _ts?: number[];                   // tracking by the mean, spaces too (such a run's pairs at its spaces, apart: a justified
}                                   // line's are stretched)
export interface RunCtx {
  size: number;                     // the body's size
  space: number;                    // its word space, em
  sup: number; sub: number;         // a script's share of its base's size
  rules: readonly Box[];            // the region's underline rules
  spaces: Record<string, number> | null;   // the special spaces sqa-font has, em (sixth, eighth, hair)
  wide: Record<string, number> | null;     // and the en and em spaces (beside an equation's sign only)
  house: boolean;                   // the document is set in the house font
  code: readonly Family[]; codeSize: Partial<Record<Family, number>>;   // the faces it prints code in
  fonts: readonly FontInfo[];
  hasChar(c: string): boolean;
}

type Attrs = Omit<Run, "s" | "tab" | "lb" | "br" | "_g" | "_t" | "_ts">;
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

export function runs(pg: PageModel, ln: Lines, chunk: readonly number[], ctx: RunCtx): Run[] {
  const g = pg.glyphs, ch = (k: number) => ln.c.get(k) ?? g.c[k]!, lv = (k: number) => ln.lv[k]!, sp = (k: number) => isSpace(ch(k));
  const fam = (k: number) => ctx.fonts[g.font[k]!]!.family;
  const isCode = (k: number) => ctx.code.includes(fam(k)) && (ctx.codeSize[fam(k)] === undefined || Math.abs(g.size[k]! - ctx.codeSize[fam(k)]!) <= CODE_SIZE_TOL);
  const fontOf = (k: number) => (isCode(k) ? codeFont(fam(k)) : ctx.house && SERIF.includes(fam(k)) ? "serif" : null);
  const underlined = (k: number, any = false) => {
    if (g.dir[k] !== 0 || (!any && sp(k))) return false;
    const cx = (g.box[4 * k]! + g.box[4 * k + 2]!) / 2;
    const y = ln.y[k]!;                                // (its y as the line reads it: a raised decimal point on the baseline)
    return ctx.rules.some((r) => r[0] - 0.5 <= cx && cx <= r[2] + 0.5 && y + UNDER[0] <= (r[1] + r[3]) / 2 && (r[1] + r[3]) / 2 <= y + UNDER[1] * g.size[k]!);
  };
  const small = smallCaps(pg, chunk, ctx);            // (small caps: capitals printed at that share of the size)
  const plain = chunk.filter((k) => !sp(k) && lv(k) === 0 && Math.abs(g.sy[k]! - 1) <= SY_TOL).map((k) => g.size[k]!);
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
    if (Math.abs(sz - want) > (lv(k) ? 0.3 : 0.05)) a.size = Math.round(sz * 100) / 100;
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
    spaceAt.push(i); spaceGapsOf.push((g.a0[chunk[i + 1]!]! - g.a1[chunk[i - 1]!]!) / Math.max(g.size[chunk[i - 1]!]!, g.size[chunk[i + 1]!]!));   // (in the text's em)
  });
  const wide = (gap: number, others: readonly number[]) =>   // (wider than a word space, the chunk's others not: set as printed,
    ctx.spaces && gap > ctx.space + WIDER && (!others.length || others.some((o) => o <= ctx.space + SPACE_KIND))   //  a word
      ? spacesFor(gap, { " ": SITE_SPACE, ...ctx.spaces }) : null;                                               //  space and more)
  const spaceChar = (i: number, em: number): string => {   // (em: the size it is drawn at)
    const k = chunk[i]!;
    let before = -1, after = -1;
    for (let j = i - 1; j >= 0; j--) if (!sp(chunk[j]!)) { before = chunk[j]!; break; }
    for (let j = i + 1; j < chunk.length; j++) if (!sp(chunk[j]!)) { after = chunk[j]!; break; }
    const near = before >= 0 ? before : after;
    if (near >= 0 && g.size[k]! < STRAY * g.size[near]!) return "";   // (a stray space set tiny: "d ays", Higher CS 2022 Q13's notes)
    if (!ctx.spaces || isCode(k)) return " ";
    if (before < 0 || after < 0 || sp(chunk[i - 1]!) || sp(chunk[i + 1]!)) return " ";
    const gap = (g.a0[after]! - g.a1[before]!) / em, spaces = { ...ctx.spaces, ...(sign(before, after) ? ctx.wide ?? {} : {}) };
                                    // (in the em it is drawn at, not its glyph's: N5 GC 2021 Q1's "Ø 20", its space printed at 5 pt)
    if (gap < NO_ROOM) return "";                     // (a space that takes no room: a stray one, "d ays" in 6 pt notes)
    let best: string | null = null;
    for (const c of Object.keys(spaces)) if (best === null || Math.abs(spaces[c]! - gap) < Math.abs(spaces[best]! - gap)) best = c;
    if (best !== null && Math.abs(spaces[best]! - gap) <= SPACE_KIND) return best;
    return wide(gap, [...spaceGapsOf.filter((_, j) => j !== spaceAt.indexOf(i)), ...putGaps.values()]) ?? signSpaces(before, after, gap) ?? " ";
  };
  const apart = (i: number): boolean => {             // (a space left out between chunk[i] and the glyph before)
    const k = chunk[i]!, p = chunk[i - 1]!, at = (j: number) => (j >= 0 && j < chunk.length ? chunk[j]! : -1);
    const gap = (a: number, b: number) => g.a0[b]! - g.a1[a]!, limit = MISSING_SPACE * ctx.space * g.size[k]!;
    const digit = (h: number) => h >= 0 && isDigit(ch(h));
    if ((POINTS.includes(ch(k)) && digit(p) && digit(at(i + 1))) || (POINTS.includes(ch(p)) && digit(k) && digit(at(i - 2)))) return false;
    for (const j of [i, i - 1]) {                     // (an operator, this glyph or the one before: its two gaps together)
      const op = at(j), before = at(j - 1), after = at(j + 1);
      if (op >= 0 && BINARY.has(ch(op)) && before >= 0 && after >= 0 && !sp(before) && !sp(after) && lv(before) === 0 && lv(after) === 0) {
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
      if (p >= 0 && !spacedSince && lv(k) === 0 && apart(i)) putGaps.set(i, (g.a0[k]! - g.a1[chunk[p]!]!) / g.size[k]!);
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
    const last = out[out.length - 1];
    if (last?.s !== undefined && keyOf(last) === keyOf(a)) { last.s += c; last._g!.push(k); }
    else out.push({ s: c, ...a, _g: [k] });
  };
  let prev: [number, Attrs] | null = null, base: [number, Attrs] | null = null, spaced = false;
  const inherit = (frm: [number, Attrs] | null): Attrs => {      // (the glyph before's style, or the base's)
    const from = frm ?? prev;
    if (!from) return {};
    const { u, sup, sub, ...rest } = from[1];
    return rest;
  };
  chunk.forEach((k, i) => {
    if (sp(k)) {
      let from = lv(k) === 0 && prev && lv(prev[0]) ? base : prev;   // (after a script, on the baseline: its base's)
      const nx = chunk.slice(i + 1).find((j) => !sp(j));
      if (from && nx !== undefined && lv(nx) === lv(k) && Math.abs(g.size[from[0]]! - g.size[k]!) > 0.3 && Math.abs(g.size[nx]! - g.size[k]!) <= 0.3)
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
    const a = attrs(k);
    if (prev && !spaced && lv(k) === 0) {
      const gap = (g.a0[k]! - g.a1[prev[0]]!) / g.size[k]!;
      let put = "";
      if (putGaps.has(i)) {                             // (a gap as wide as a menu bar's, Higher CS 2018 Q13's: as printed)
        const narrow = ctx.spaces && gap < NARROW * ctx.space ? spacesFor(gap, ctx.spaces) : null;
        const others = [...spaceGapsOf, ...[...putGaps].filter(([j]) => j !== i).map(([, v]) => v)];
        put = signSpaces(prev[0], k, gap) ?? narrow ?? (isCode(k) ? null : wide(gap, others)) ?? " ";
      }
      const pa = inherit(lv(prev[0]) ? base : null);
      if (prev[1].u && a.u) pa.u = 1;                   // (a space put back between underlined letters: under the rule too)
      for (const c of put) add(c, pa, -1);
    }
    let c = ch(k);
    if (c in LOOKALIKES && !ctx.hasChar(c)) c = LOOKALIKES[c]!;
    if (c in TWINS && latinWord(i)) c = TWINS[c]!;
    add(c, a, k);
    if (!a.font && ((TWO_WIDTHS.includes(c) && ctx.fonts[g.font[k]!]!.name.startsWith(HOUSE)) || (c === "·" && g.c[k] === "."))) add(VARIANT, a, -1);
    prev = [k, a]; spaced = false;
    if (lv(k) === 0) base = prev;
  });
  while (out.length && out[out.length - 1]!.s !== undefined && !out[out.length - 1]!.s!.trim()) out.pop();
  for (const r of out) if (r.s !== undefined) {
    const t = pairGaps(pg, r, ctx, small);
    if (t.letters.length) r._t = t.letters;
    if (t.spaces.length) r._ts = t.spaces;
  }
  track([out]);
  return out;
}

/** a chunk's small caps: house-face capitals printed narrower than sqa-font's (SMALL_CAPS of their width: the font's
 *  small-cap glyphs, named as the capitals they are), each with the share of the size they are set at, the chunk's
 *  median, to the nearest 0.05 (Higher GC 2016 Q1's "Radius", once capitals squeezed by letter spacing) */
function smallCaps(pg: PageModel, chunk: readonly number[], ctx: RunCtx): Map<number, number> {
  const g = pg.glyphs, found: [number, number][] = [];
  for (const k of chunk) {
    const c = g.c[k]!, f = ctx.fonts[g.font[k]!]!;
    if (!/^\p{Lu}$/u.test(c) || !f.name.startsWith(HOUSE) || !(c in metrics("Regular").adv)) continue;   // (turned too: N5 D&M 2019 Q1's "Ø30")
    const m = metrics(g.bold[k] ? (g.italic[k] ? "BoldItalic" : "Bold") : g.italic[k] ? "Italic" : "Regular"), r = (g.a1[k]! - g.a0[k]!) / ((m.adv[c]! * g.size[k]!) / m.upem);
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

const mean = (a: readonly number[]) => a.reduce((x, y) => x + y, 0) / a.length;
const median = (a: readonly number[]) => { const s = [...a].sort((x, y) => x - y), m = s.length >> 1; return s.length % 2 ? s[m]! : (s[m - 1]! + s[m]!) / 2; };

/** a line's single spaces set as printed where they are WIDER than a word space or as much narrower, beyond what its
 *  tracking gives them, in a paragraph that is not justified (they cannot be its justification's: N5 CS 2023 Q19's
 *  breadcrumbs, their ">" set 0.4-0.6 em apart, 2025 Q20's 0.21 em after); not in code or Trebuchet MS (its spaces
 *  in its tracking). After track(): a space's run's tracking is its line's. */
export function asPrinted(pg: PageModel, line: readonly Run[], ctx: RunCtx): void {
  if (!ctx.spaces) return;
  const g = pg.glyphs, seq: { r: Run; i: number; k: number; c: string }[] = [];
  for (const r of line) if (r.s !== undefined && r._g && !r.font && !r._ms) [...r.s].forEach((c, i) => seq.push({ r, i, k: r._g![i]!, c }));
  for (let j = seq.length - 2; j >= 1; j--) {         // (from the end: a replacement moves what follows it in its run)
    const a = seq[j - 1]!, sp = seq[j]!, b = seq[j + 1]!;
    if (sp.c !== " " || a.k < 0 || b.k < 0 || isSpace(a.c) || isSpace(b.c) || g.dir[a.k] !== g.dir[b.k]) continue;
    const em = Math.max(g.size[a.k]!, g.size[b.k]!);   // (the text's, not a script's: "31st May")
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
 *  per face drawn (sqa-font, sqa-code, sqa-serif), the median of their pairs' spacing over TRACK_PAIRS pairs at least,
 *  TRACK_MIN em or more (half that over TRACK_MANY pairs), on every run of that face; a line of LINE_PAIRS pairs whose
 *  own median differs by more than LINE_OWN keeps its own. Trebuchet MS by the mean of the paragraph's pairs, spaces
 *  too, a line never its own: its lines differ by their letters' widths (up to a point; the layout check flags them),
 *  not their tracking */
export function track(lines: readonly (readonly Run[])[], align?: "j" | "ja"): void {
  const faceOf = (r: Run) => (r.font ?? "") + (r._ms ? "/ms" : "");
  const faces = new Set(lines.flat().filter((r) => r.s !== undefined).map(faceOf));
  const stretched = (ln: readonly Run[]) => align === "ja" || (align === "j" && ln !== lines[lines.length - 1]);   // (a justified
  const pairs = (ln: readonly Run[]) => (r: Run) => [...(r._t ?? []), ...(stretched(ln) ? [] : r._ts ?? [])];   //  line's spaces are its own)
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
 *  Trebuchet MS, which sqa-font draws on Trebuchet 2010's widths, its spaces' pairs too (its paragraph's mean) */
function pairGaps(pg: PageModel, run: Run, ctx: RunCtx, small: ReadonlyMap<number, number>): { letters: number[]; spaces: number[] } {
  const m = metrics(face(run)), g = pg.glyphs, gs = run._g!, cs = [...run.s!], gaps: number[] = [], spaces: number[] = [];
  const drawn = (f: FontInfo) => (run.font === "code" ? f.family === "code" : run.font === "serif" ? SERIF.includes(f.family) : run._ms ? MS.test(f.name) : f.name.startsWith(HOUSE));
  for (let j = 1; j < gs.length; j++) {             // (each pair as the run holds it: a printed space set as a sixth space
    const a = gs[j - 1]!, b = gs[j]!, ca = cs[j - 1]!, cb = cs[j]!;   //  is measured as one, Higher GC 2026 Q3's "Ø 7.5")
    if (a < 0 || b < 0 || (!run._ms && (isSpace(ca) || isSpace(cb))) || (isSpace(ca) && isSpace(cb)) || g.dir[a] !== g.dir[b]) continue;
    const fa = ctx.fonts[g.font[a]!]!, fb = ctx.fonts[g.font[b]!]!;
    if (!drawn(fa) || fb.name !== fa.name || Math.abs(g.size[a]! - g.size[b]!) > 0.01 || !(ca in m.adv)) continue;
    const sz = g.size[a]! * (small.get(a) ?? 1), setAt = ((m.adv[ca]! + (m.kern[ca + cb] ?? 0)) * sz) / m.upem;   // (a small cap at its share)
    (isSpace(ca) || isSpace(cb) ? spaces : gaps).push((g.a0[b]! - g.a0[a]! - setAt) / g.size[a]!);   // (along its line, turned too)
  }
  return { letters: gaps, spaces };
}
