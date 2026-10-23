// Runs (stage2-structure 5.8; runs.py): a chunk's glyphs as styled runs of text (docs/data_format.md, "Objects").
//   runs(pg, lines, chunk, ctx) -> Run[]: {s} with b, i, u, sup, sub, size, color, ls, font where they apply; each
//   run keeps its glyphs (_g: ids, −1 for a space put back) for the checks and the layout's own-font widths
// Style from the font's flags; scripts from the line model; size where it differs from what the style gives (the
// body's, or a script's share of it); colour where not black; underlined from the region's underline rules; letter
// spacing where a line was printed condensed or spread in the house font (tracking). A word space the PDF left out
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

export const MISSING_SPACE = 0.5, TRACK_MIN = 0.004, TRACK_PAIRS = 3, TOGETHER = 0.3, SPACE_KIND = 0.02, NARROW = 0.75;
export const UNDER: readonly [number, number] = [0.3, 0.35];
export const PADDING: readonly [number, number] = [0.08, 0.6];
export const WIDE_GAP = 0.45, CODE_SIZE_TOL = 0.6;
export const WIDE_AFTER = "→⇌+";
export const HOUSE = "Trebuchet2010";
const POINTS = "·⋅∙.";
const TWINS: Record<string, string> = Object.fromEntries([..."ΑΒΕΖΗΙΚΜΝΟΡΤΥΧ"].map((c, i) => [c, "ABEZHIKMNOPTYX"[i]!]));
const LOOKALIKES: Record<string, string> = { "Ʌ": "Λ", "Ʃ": "Σ", "➔": "→", "⚫": "●", "◼": "■" };   // (where sqa-font lacks the first:
                                                                                                 //  Higher GC 2026 Q3's key, an emoji else)

export interface Run {
  s?: string; b?: 1; i?: 1; u?: 1; sup?: 1; sub?: 1; size?: number; color?: string; ls?: number; font?: string;
  tab?: 1; lb?: 1; br?: 1;
  _g?: number[];
}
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

type Attrs = Omit<Run, "s" | "tab" | "lb" | "br" | "_g">;
const KEYS = ["b", "i", "u", "sup", "sub", "size", "color", "ls", "font"] as const;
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
  const attrs = (k: number): Attrs => {
    const a: Attrs = {};
    if (g.bold[k]) a.b = 1;
    if (g.italic[k]) a.i = 1;
    const f = fontOf(k);
    if (f) a.font = f;
    if (lv(k) > 0) a.sup = 1; else if (lv(k) < 0) a.sub = 1;
    const want = lv(k) ? ctx.size * (lv(k) > 0 ? ctx.sup : ctx.sub) : ctx.size;
    if (Math.abs(g.size[k]! - want) > (lv(k) ? 0.3 : 0.05)) a.size = Math.round(g.size[k]! * 100) / 100;
    if (g.color[k]) a.color = `#${g.color[k]!.toString(16).padStart(6, "0")}`;
    if (underlined(k)) a.u = 1;
    return a;
  };
  const sign = (before: number, after: number) => (WIDE_AFTER.includes(ch(before)) && lv(before) === 0) || (WIDE_AFTER.includes(ch(after)) && lv(after) === 0);
  const signSpaces = (before: number, after: number, gap: number) =>
    !ctx.wide || !ctx.spaces || gap < WIDE_GAP || !sign(before, after) ? null : spacesFor(gap, { ...ctx.spaces, ...ctx.wide });
  const spaceChar = (i: number): string => {
    const k = chunk[i]!;
    if (!ctx.spaces || isCode(k)) return " ";
    let before = -1, after = -1;
    for (let j = i - 1; j >= 0; j--) if (!sp(chunk[j]!)) { before = chunk[j]!; break; }
    for (let j = i + 1; j < chunk.length; j++) if (!sp(chunk[j]!)) { after = chunk[j]!; break; }
    if (before < 0 || after < 0 || sp(chunk[i - 1]!) || sp(chunk[i + 1]!)) return " ";
    const gap = (g.a0[after]! - g.a1[before]!) / g.size[k]!, spaces = { ...ctx.spaces, ...(sign(before, after) ? ctx.wide ?? {} : {}) };
    let best: string | null = null;
    for (const c of Object.keys(spaces)) if (best === null || Math.abs(spaces[c]! - gap) < Math.abs(spaces[best]! - gap)) best = c;
    if (best !== null && Math.abs(spaces[best]! - gap) <= SPACE_KIND) return best;
    return signSpaces(before, after, gap) ?? " ";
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
      const a = inherit(lv(k) === 0 && prev && lv(prev[0]) ? base : prev);   // (after a script, on the baseline: its base's)
      if (lv(k)) a[lv(k) > 0 ? "sup" : "sub"] = 1;
      if (underlined(k, true)) a.u = 1;
      const f = fontOf(k);
      if (f) a.font = f; else delete a.font;            // (a word space after code is the text's)
      for (const c of spaceChar(i)) add(c, a, k);
      spaced = true;
      return;
    }
    const a = attrs(k);
    if (prev && !spaced && lv(k) === 0) {
      const gap = (g.a0[k]! - g.a1[prev[0]]!) / g.size[k]!;
      let put = "";
      if (apart(i)) {
        const narrow = ctx.spaces && gap < NARROW * ctx.space ? spacesFor(gap, ctx.spaces) : null;
        put = signSpaces(prev[0], k, gap) ?? narrow ?? " ";
      }
      for (const c of put) add(c, inherit(lv(prev[0]) ? base : null), -1);
    }
    let c = ch(k);
    if (c in LOOKALIKES && !ctx.hasChar(c)) c = LOOKALIKES[c]!;
    if (c in TWINS && latinWord(i)) c = TWINS[c]!;
    add(c, a, k);
    prev = [k, a]; spaced = false;
    if (lv(k) === 0) base = prev;
  });
  while (out.length && out[out.length - 1]!.s !== undefined && !out[out.length - 1]!.s!.trim()) out.pop();
  for (const r of out) if (r.s !== undefined) { const ls = tracking(pg, r, ctx); if (ls !== null) r.ls = ls; }
  return out;
}

/** how much further apart (em) than its site face sets them a run's letters were printed in the face that face draws
 *  (the house font, InDesign's tracking; Courier New or Times, which sqa-code and sqa-serif draw on their own widths:
 *  Higher CS 2021's code set 0.036 em tight), over TRACK_PAIRS pairs at least -> its letter spacing, or null */
function tracking(pg: PageModel, run: Run, ctx: RunCtx): number | null {
  const m = metrics(face(run)), g = pg.glyphs, gs = run._g!, gaps: number[] = [];
  const drawn = (f: FontInfo) => (run.font === "code" ? f.family === "code" : run.font === "serif" ? SERIF.includes(f.family) : f.name.startsWith(HOUSE));
  for (let j = 1; j < gs.length; j++) {
    const a = gs[j - 1]!, b = gs[j]!;
    if (a < 0 || b < 0 || isSpace(g.c[a]!) || isSpace(g.c[b]!) || g.dir[a] !== 0) continue;
    const fa = ctx.fonts[g.font[a]!]!, fb = ctx.fonts[g.font[b]!]!;
    if (!drawn(fa) || fb.name !== fa.name || Math.abs(g.size[a]! - g.size[b]!) > 0.01 || !(g.c[a]! in m.adv)) continue;
    const setAt = ((m.adv[g.c[a]!]! + (m.kern[g.c[a]! + g.c[b]!] ?? 0)) * g.size[a]!) / m.upem;
    gaps.push((g.x[b]! - g.x[a]! - setAt) / g.size[a]!);
  }
  if (gaps.length < TRACK_PAIRS) return null;
  const s = [...gaps].sort((x, y) => x - y), mid = s.length >> 1, ls = s.length % 2 ? s[mid]! : (s[mid - 1]! + s[mid]!) / 2;
  return Math.abs(ls) >= TRACK_MIN ? Math.round(ls * 1000) / 1000 : null;
}
