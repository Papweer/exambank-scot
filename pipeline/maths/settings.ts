// A formula's own settings (stage3-formulas 5.9): what MathJax must set differently from the style to draw it as
// printed, measured from its glyphs by their places in its tree (the printer's expect).
//   settingsOf(f, expect, pg, style) -> Settings: its size, and where they differ from the style beyond their
//     tolerances, its script shares (ss, ss2), its numbers' share (num), its digits' and letters' faces, its vertical
//     scale (sy, the print's own, kept from SY_KEEP)
//   spacingFit(expect, t, size, style) -> {rel?, bin?}: the space either side of its relations and binary operators
//     that best puts its glyphs where printed (spacing.py's fit), where it differs from the style's by KEEP or more
//   pointFit(expect, t, size) -> {dot?}: the space more before and after its decimal points that puts them where
//     printed, where either is DOT_KEEP or more (the schemes set them 0-0.15 em further from the digit before, or 0.09
//     from the digit after, formula by formula)
// Faces: digits in a serif face (Times, Word's equation font, the old papers' text serif) are drawn in Termes; upright
// letters in a sans face in the house face. MathType's unnamed faces are judged by their look against the installed
// fonts (8.13); until then they count as neither.

import { isDigit } from "../core/chars.ts";
import { median } from "../core/stats.ts";
import type { Family } from "../pdf/faces.ts";
import type { PageModel } from "../pdf/page.ts";
import { byPlace } from "./places.ts";
import { RELATIONS } from "../pdf/symbols.ts";
import type { Own, Style, Typeset } from "./mathjax.ts";
import type { Expect, MG } from "./tree.ts";

export const SS_KEEP = 0.02;        // a script share this far from the style's is the formula's own
export const NUM_KEEP = 0.03;       // the numbers' share likewise
export const SY_KEEP = 0.05;        // a vertical scale this far from 1 is kept (the print's own, never a style's)
const SERIF: readonly Family[] = ["serif", "text-serif", "word-maths"];
const APART = ["over", "under", "idx"];   // places sized as MathType sizes them (a big operator's limits, a root's index)
const SANS: readonly Family[] = ["sans", "house"];

export interface Settings { size: number; own: Own; sy: number }

/** the script levels a place is under: its "sup" and "sub" steps */
export const levelOf = (place: string): number => place.split("/").filter((p) => p === "sup" || p === "sub").length;

export function settingsOf(f: { size: number; glyphs: readonly MG[] }, expect: readonly Expect[], pg: PageModel, style: Style): Settings {
  const byK = new Map(f.glyphs.filter((g) => g.k >= 0).map((g) => [g.k, g]));
  const placed = expect.filter((e) => e.k >= 0 && e.share !== null && byK.has(e.k)).map((e) => ({ e, g: byK.get(e.k)! }));
  const own: Own = {};
  // numbers: the digits on the formula's own level against its size
  const number = style.number ?? 11 / 12, script = style.script ?? 0.6621;
  const aside = (place: string) => place.split("/").some((p) => APART.includes(p));   // (limits, an index: sized their own way)
  const digits = placed.filter(({ e, g }) => isDigit(g.c) && levelOf(e.place) === 0 && !aside(e.place) && !e.place.includes("num") && !e.place.includes("den"));
  const num = digits.length ? median(digits.map(({ e }) => e.share!)) : number;
  if (Math.abs(num - number) > NUM_KEEP) own.num = round(num);
  // scripts: a letter's share as it is, a digit's over the numbers' share
  const share = ({ e, g }: { e: Expect; g: MG }) => e.share! / (isDigit(g.c) ? num : 1);
  const one = placed.filter(({ e, g }) => levelOf(e.place) === 1 && !aside(e.place) && /[\p{L}\p{N}]/u.test(g.c)).map(share);
  const ss = one.length ? median(one) : script;
  if (Math.abs(ss - script) > SS_KEEP) own.ss = round(ss);
  const two = placed.filter(({ e, g }) => levelOf(e.place) === 2 && !aside(e.place) && /[\p{L}\p{N}]/u.test(g.c)).map(share);
  if (two.length) { const ss2 = median(two); if (Math.abs(ss2 - (own.ss ?? script) ** 2) > SS_KEEP) own.ss2 = round(ss2); }
  // faces, by the most of each kind
  const faceOf = (gs: readonly MG[]): Family | null => {
    const n = new Map<Family, number>();
    for (const g of gs) n.set(g.family, (n.get(g.family) ?? 0) + 1);
    let best: Family | null = null;
    for (const [k, v] of n) if (best === null || v > n.get(best)!) best = k;
    return best;
  };
  const df = faceOf(f.glyphs.filter((g) => isDigit(g.c)));
  if (df && SERIF.includes(df)) own.digits = "serif";
  const lf = faceOf(f.glyphs.filter((g) => /[A-Za-z]/.test(g.c) && !g.it));
  if (lf && SANS.includes(lf)) own.letters = "sans";
  // its vertical scale: its glyphs' own, kept when it differs from 1
  const ks = f.glyphs.filter((g) => g.k >= 0).map((g) => pg.glyphs.sy[g.k]!);
  const sy = ks.length ? median(ks) : 1;
  return { size: f.size, own, sy: Math.abs(sy - 1) >= SY_KEEP ? round(sy) : 1 };
}

const round = (v: number) => Math.round(v * 1000) / 1000;

export const DOT_KEEP = 0.02;       // em: a decimal point set this much further from (or nearer to) a digit keeps its own
const POINTS = "·⋅.";

/** the space either side of its decimal points (a point between two digits in one place, read and typeset alike)
 *  that puts them where printed: the median of its points' gaps, printed against drawn, in their place's em */
export function pointFit(expect: readonly Expect[], t: Typeset, size: number): { dot?: [number, number] } {
  const want = byPlace(expect.map((e) => ({ c: e.c, place: e.place, x: e.x, y: e.dy, s: e.share })), size);
  const got = byPlace(t.glyphs.map((g) => ({ c: g.c, place: g.place, x: g.x * size, y: g.y * size, s: g.s })), size);
  const before: number[] = [], after: number[] = [];
  for (const [p, ws] of want) {
    const gs = got.get(p);
    if (!gs || gs.map((g) => g.c).join("") !== ws.map((g) => g.c).join("")) continue;
    for (let k = 1; k + 1 < ws.length; k++) {
      if (!POINTS.includes(ws[k]!.c) || !isDigit(ws[k - 1]!.c) || !isDigit(ws[k + 1]!.c)) continue;
      const em = size * (gs[k]!.s ?? 1);
      before.push(((ws[k]!.x - ws[k - 1]!.x) - (gs[k]!.x - gs[k - 1]!.x)) / em);
      after.push(((ws[k + 1]!.x - ws[k]!.x) - (gs[k + 1]!.x - gs[k]!.x)) / em);
    }
  }
  if (!before.length) return {};
  const b = median(before), a = median(after);
  return Math.abs(b) >= DOT_KEEP || Math.abs(a) >= DOT_KEEP ? { dot: [Math.round(b * 100) / 100, Math.round(a * 100) / 100] } : {};
}

export const KEEP = 0.03;           // em: a formula spaced this much wider or narrower about its operators keeps its own
export const MOST = 0.6;            // em: no space is wider (a wider gap is a misread or parts set apart)
export const RIDGE = 1.0;           // the fit's pull towards the style's spaces (as one glyph more where they are right)
export const FULL_SHARE = 0.9;      // a part drawn at this share of the formula's size or more is spaced (not a script)
const BINARIES = "+−×±∓÷", OPENING = "([{", CLOSING = ")]}";

/** the relation and binary spaces that line its glyphs up with the printed ones: each glyph has drifted from where
 *  printed, against the first, by what MathJax sets differently before it, and each relation or binary operator on
 *  the baseline that TeX spaces moves what follows by its space either side; least squares held towards the style's.
 *  With none on its baseline, each full-size part's own (a display fraction's numerator and denominator) */
export function spacingFit(expect: readonly Expect[], t: Typeset, size: number, style: Style): { rel?: number; bin?: number } {
  const want = byPlace(expect.map((e) => ({ c: e.c, place: e.place, x: e.x, y: e.dy, s: e.share })), size);
  const got = byPlace(t.glyphs.map((g) => ({ c: g.c, place: g.place, x: g.x * size, y: g.y * size, s: g.s })), size);
  const text = (m: Map<string, { c: string }[]>) => [...m].map(([p, v]) => p + ":" + v.map((g) => g.c).join("")).sort().join("|");
  if (text(want) !== text(got)) return {};          // (not set alike: the maths check names it)
  const seq = [...want].flatMap(([p, ws]) => ws.map((w, k) => ({ x0: w.x, c: w.c, place: p, x1: got.get(p)![k]!.x }))).sort((a, b) => a.x0 - b.x0);
  if (!seq.length) return {};
  const space = { rel: style.space?.thickmathspace ?? 0.2328, bin: style.space?.mediummathspace ?? 0.1472 };
  const spaced: Record<"rel" | "bin", number[]> = { rel: [], bin: [] };
  seq.forEach(({ c, place }, k) => {
    const a = k ? seq[k - 1]!.c : null, b = k + 1 < seq.length ? seq[k + 1]!.c : null;
    if (place) return;
    let kind: "rel" | "bin" | null = null;
    if (RELATIONS.has(c) && !(a && RELATIONS.has(a)) && !(b && RELATIONS.has(b))) kind = "rel";
    else if (BINARIES.includes(c) && a && b && !RELATIONS.has(a) && !BINARIES.includes(a) && !OPENING.includes(a) && !RELATIONS.has(b) && !BINARIES.includes(b) && !CLOSING.includes(b)) kind = "bin";
    if (!kind) return;
    if (a !== null) spaced[kind].push(k);
    if (b !== null) spaced[kind].push(k + 1);
  });
  const runs: { seq: typeof seq; spaced: typeof spaced }[] = [{ seq, spaced }];
  if (!spaced.rel.length && !spaced.bin.length) {    // (no operator on its baseline: each full-size part's own, a fraction's
    runs.length = 0;                                  //  typed with word spaces round its ×, old Higher Chemistry schemes')
    for (const [p, ws] of want) {
      const gs = got.get(p)!;
      if (!p || ws.some((_, k) => (gs[k]!.s ?? 1) < FULL_SHARE)) continue;
      const own = ws.map((w, k) => ({ x0: w.x, c: w.c, place: "", x1: gs[k]!.x })), sp: typeof spaced = { rel: [], bin: [] };
      own.forEach(({ c }, k) => {
        const a = k ? own[k - 1]!.c : null, b = k + 1 < own.length ? own[k + 1]!.c : null;
        const kind = RELATIONS.has(c) && a && b && !RELATIONS.has(a) && !RELATIONS.has(b) ? "rel"
          : BINARIES.includes(c) && a && b && !RELATIONS.has(a) && !BINARIES.includes(a) && !OPENING.includes(a) && !RELATIONS.has(b) && !BINARIES.includes(b) && !CLOSING.includes(b) ? "bin" : null;
        if (kind) sp[kind].push(k, k + 1);
      });
      if (sp.rel.length || sp.bin.length) runs.push({ seq: own, spaced: sp });
    }
  }
  const kinds = (["rel", "bin"] as const).filter((k) => runs.some((r) => r.spaced[k].length));
  if (!kinds.length) return {};
  const dot = (x: number[], y: number[]) => x.reduce((s, v, i) => s + v * y[i]!, 0);
  const m = kinds.map((p) => kinds.map((q) => (p === q ? RIDGE : 0))), v = kinds.map(() => 0);
  for (const r of runs) {                             // (the normal equations summed over the runs)
    const drift = r.seq.map((g) => ((g.x0 - r.seq[0]!.x0) - (g.x1 - r.seq[0]!.x1)) / size);
    const count = Object.fromEntries(kinds.map((kd) => [kd, r.seq.map((_, k) => r.spaced[kd].filter((at) => at <= k).length)])) as Record<string, number[]>;
    kinds.forEach((p, i) => { v[i]! += dot(count[p]!, drift); kinds.forEach((q, j) => { m[i]![j]! += dot(count[p]!, count[q]!); }); });
  }
  let delta: number[];
  if (kinds.length === 1) delta = [v[0]! / m[0]![0]!];
  else {
    const det = m[0]![0]! * m[1]![1]! - m[0]![1]! * m[1]![0]!;
    delta = [(v[0]! * m[1]![1]! - v[1]! * m[0]![1]!) / det, (v[1]! * m[0]![0]! - v[0]! * m[1]![0]!) / det];
  }
  const out: { rel?: number; bin?: number } = {};
  kinds.forEach((kd, i) => { if (Math.abs(delta[i]!) >= KEEP) out[kd] = Math.round(Math.min(MOST, Math.max(0, space[kd] + delta[i]!)) * 100) / 100; });
  return out;
}
