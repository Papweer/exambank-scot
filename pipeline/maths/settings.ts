// A formula's own settings (docs/converter/4_formulas.md, "A formula's own settings"): what MathJax must set
// differently from the style to draw it as printed, measured from its glyphs by their places in its tree (the printer's
// expect).
//   settingsOf(f, expect, pg, style) -> Settings: where they differ from the style beyond their tolerances, its script
//     shares (ss, ss2), its numbers' share (num), its digits' and letters' faces, its vertical
//     scale (sy, the print's own, kept from SY_KEEP), its arrows' length (arrow, kept from ARROW_KEEP)
//   spacingFit(expect, t, size, style) -> {rel?, bin?}: the space either side of its relations and binary operators
//     that best puts its glyphs where printed, where it differs from the style's by KEEP or more
//   fractionParts(expect, t, size, num, style, fractions) -> {n1?, d1?}: its display fraction's numerator and denominator
//     shifts (num1, denom1), where its parts print PART_KEEP or more off where its style sets them
// Faces: digits in a serif face (Times, Word's equation font, the old papers' text serif) are drawn in Times New Roman's
// traced digits (glyphs.json's serif); upright
// letters in a sans face in the house face. An unnamed font (MathType's) is judged by whose widths its letters print on
// (`lookByWidths`).

import fs from "node:fs";
import { metrics } from "../core/site.ts";
import path from "node:path";
import { isDigit } from "../core/chars.ts";
import { ROOT } from "../core/root.ts";
import { median } from "../core/stats.ts";
import { lookOf } from "../pdf/faces.ts";
import type { PageModel } from "../pdf/page.ts";
import { drawnPlaces, places, printedPlaces } from "./places.ts";
import { growRun, OVER_HEADS } from "./drawn.ts";
import { RELATIONS } from "../pdf/symbols.ts";
import { numberShare, TERMES_PARAMS, type Own, type Style, type Typeset } from "./mathjax.ts";
import { scaled } from "./rows.ts";
import { digitsFace, faceOf, type Expect, type MG } from "./tree.ts";
import type { FractionKind } from "./latex.ts";

const SS_KEEP = 0.02;               // a script share this far from the style's is the formula's own
const NUM_KEEP = 0.03;              // the numbers' share likewise
const PART_SHARE = 0.8;             // of its size: a fraction's digits this large are a display fraction's; a small one's are scripts'
const SY_KEEP = 0.05;               // a vertical scale this far from 1 is kept (the print's own, never a style's)
const ARROW_KEEP = 0.05;            // em: an arrow printed this much longer or shorter than the tuned font's keeps its length
const VEC_DRAWN = 0.5;              // em: a vector's arrow's height as MathJax draws it
const LONG = 1.6;                   // em: a long arrow's (⟶, \longrightarrow), an arrow printed with its shaft extended
/** the tuned font's arrows' lengths, em (shared/mathjax/glyphs.json: each arrow's advance) */
const ARROW_LENGTH: Readonly<Record<string, number>> = Object.fromEntries(Object.entries(
  (JSON.parse(fs.readFileSync(path.join(ROOT, "shared", "mathjax", "glyphs.json"), "utf8")) as { arrows: Record<string, [number, number, number]> }).arrows)
  .map(([code, g]) => [String.fromCodePoint(Number(code)), g[2]]));

const APART = ["over", "under", "idx"];   // places sized as MathType sizes them (a big operator's limits, a root's index)
const SCRIPT_MIN = 0.4;             // MathJax's scriptminsize: a second level drawn no smaller unless the formula's own
const WIDTH_LETTERS = 4, WIDTH_FIT = 0.005, WIDTH_SHARE = 0.8;   // (letters at least; em; of them)
const KEEP = 0.03;                  // em: a formula spaced this much wider or narrower about its operators keeps its own
const PART_KEEP = 0.05;             // em: a display fraction's part printed this far off where its style sets it keeps its own shift
const MOST = 0.6;                   // em: no space is wider (a wider gap is a misread or parts set apart)
const RIDGE = 1.0;                  // the fit's pull towards the style's spaces (as one glyph more where they are right)
const FULL_SHARE = 0.9;             // a part drawn at this share of the formula's size or more is spaced (not a script)
const BINARIES = "+−×±∓÷", OPENING = "([{", CLOSING = ")]}", PUNCTUATION = ",;";

/** each arrow's printed length in em and the tuned font's for it: its head and the extenders run on from it (Symbol draws
 *  a long arrow in pieces), by their font boxes */
function arrowLengths(glyphs: readonly MG[], size: number): [number, number][] {
  return glyphs.filter((g) => g.c in ARROW_LENGTH).map((h) => {
    const run = growRun(h, glyphs);
    return [(Math.max(...run.map((g) => g.box[2])) - Math.min(...run.map((g) => g.box[0]))) / size, run.length > 1 ? LONG : ARROW_LENGTH[h.c]!];
  });
}

export interface Settings { own: Own; sy: number }

/** the script levels a place is under: its "sup" and "sub" steps, and a fraction's part under a script one more (MathJax
 *  sets it a level deeper: AH Physics 2018 MS Q15's t_{(1/2)} measured as a first level, 10⁻⁶ then drawn at 0.42) */
export const levelOf = (place: string): number => {
  let n = 0, script = false;
  for (const p of place.split("/")) {
    if (p === "sup" || p === "sub") { n++; script = true; }
    else if (script && (p === "num" || p === "den")) n++;
  }
  return n;
};

/** a formula's faces, by the most of each kind: settings of its own */
export function facesOwn(gs: readonly MG[]): Own {
  const own: Own = {}, upright = gs.filter((g) => /[A-Za-z]/.test(g.c) && !g.it), lf = faceOf(upright);
  if (digitsFace(gs)) own.digits = "serif";
  if (lf && (lookOf(lf) ?? lookByWidths(upright)) === "sans") own.letters = "sans";
  if (faceOf(gs.filter((g) => /[\p{L}\d]/u.test(g.c))) === "word-maths") own.word = 1;   // (Word's: on Cambria Math's printed widths)
  return own;
}

/** an unnamed font's look, by whose widths its letters were printed on: a font's widths are its own, so most of them on
 *  sqa-font's exact advances, and more than on sqa-serif's, is the house face (Higher Biology 2023 Q13's word fraction, in
 *  CIDFont+F1) and the like the serif; a mixed or an unknown one neither */
export function lookByWidths(gs: readonly MG[]): "sans" | "serif" | null {
  if (gs.length < WIDTH_LETTERS) return null;
  const on = (name: string) => { const m = metrics(name); return gs.filter((g) => g.c in m.adv && Math.abs((g.box[2] - g.box[0]) / g.size - m.adv[g.c]! / m.upem) <= WIDTH_FIT).length; };
  const sans = on("Regular"), serif = on("SerifRegular"), most = WIDTH_SHARE * gs.length;
  return sans >= most && sans > serif ? "sans" : serif >= most && serif > sans ? "serif" : null;
}

export function settingsOf(f: { size: number; glyphs: readonly MG[] }, expect: readonly Expect[], pg: PageModel, style: Style, tex = ""): Settings {
  const byK = new Map(f.glyphs.filter((g) => g.k >= 0).map((g) => [g.k, g]));
  const placed = expect.filter((e) => e.k >= 0 && e.share !== null && byK.has(e.k)).map((e) => ({ e, g: byK.get(e.k)! }));
  const own: Own = {};
  // numbers: the digits on the formula's own level against its size; none on its line, a display fraction's, which nothing
  // else sizes: Word sets the "=" of "= 300/8.13" a size below them, Higher Engineering Science 2026 scheme Q10's
  const number = numberShare(style), script = style.script ?? 0.6621;
  const aside = (place: string) => place.split("/").some((p) => APART.includes(p));   // (limits, an index: sized their own way)
  const level = placed.filter(({ e, g }) => isDigit(g.c) && levelOf(e.place) === 0 && !aside(e.place));
  const onLine = level.filter(({ e }) => !e.place.includes("num") && !e.place.includes("den"));
  const digits = onLine.length ? onLine : level.filter(({ e }) => e.share! >= PART_SHARE);
  const num = digits.length ? median(digits.map(({ e }) => e.share!)) : number;
  if (Math.abs(num - number) > NUM_KEEP) own.num = round(num);
  // scripts: a letter's share as it is, a digit's over the numbers' share
  const share = ({ e, g }: { e: Expect; g: MG }) => e.share! / (isDigit(g.c) ? num : 1);
  const one = placed.filter(({ e, g }) => levelOf(e.place) === 1 && !aside(e.place) && /[\p{L}\p{N}]/u.test(g.c)).map(share);
  const ss = one.length ? median(one) : script;
  if (Math.abs(ss - script) > SS_KEEP) own.ss = round(ss);
  const two = placed.filter(({ e, g }) => levelOf(e.place) === 2 && !aside(e.place) && /[\p{L}\p{N}]/u.test(g.c)).map(share);
  // what MathJax draws without it: ss², no smaller than its minimum, Word's 0.336 drawn 0.4
  if (two.length) { const ss2 = median(two); if (Math.abs(ss2 - Math.max((own.ss ?? script) ** 2, SCRIPT_MIN)) > SS_KEEP) own.ss2 = round(ss2); }
  Object.assign(own, facesOwn(f.glyphs));
  // its arrows' length: the printed one's (a nuclear equation's →, 1.08 em: Higher 2026 P2 Q6), where it differs from the
  // tuned font's
  // (a labelled one MathJax sizes to its labels, a vector's to its letters)
  const marks = new Set(expect.filter((e) => e.place.endsWith("over")).map((e) => e.k));
  const arrows = /\\x(?:right|left)arrow/.test(tex) ? [] : arrowLengths(f.glyphs.filter((g) => !marks.has(g.k)), f.size);
  if (arrows.length) { const len = median(arrows.map(([l]) => l)); if (Math.abs(len - arrows[0]![1]) > ARROW_KEEP) own.arrow = round(len); }
  // its vectors' arrows' height, the printed one's where it is no MathJax's (MathType's 0.14 em, a drawn one 0.58 as MathJax's)
  const heads = f.glyphs.filter((g) => marks.has(g.k) && g.c in OVER_HEADS).map((g) => (g.ink[3] - g.ink[1]) / f.size);
  if (heads.length && !tex.includes("\\xrightarrow") && Math.abs(median(heads) - VEC_DRAWN) > ARROW_KEEP) own.vec = round(median(heads));
  // its vertical scale: its glyphs' own, kept when it differs from 1; not what MathType stretches to its content (N5
  // Physics 2018 MS Q8's "(W)": its brackets at 1.34, the W at 1.05)
  const ks = f.glyphs.filter((g) => g.k >= 0 && !scaled(g)).map((g) => pg.glyphs.sy[g.k]!);
  const sy = ks.length ? median(ks) : 1;
  return { own, sy: Math.abs(sy - 1) >= SY_KEEP ? round(sy) : 1 };
}

// to the maths cache key's precision, core/maths.js: two runs alike to it are one drawing
const round = (v: number) => Math.round(v * 100) / 100;

/** how TeX spaces a sign between its neighbours (null: none, the line's end): a relation not set against another (at
 *  either end of the line too, where ends), a binary operator between two operands; after a comma a sign is one's own, no
 *  operator, and its gap no measure: N5 Mathematics 2024 P2 Q8's ",−0.49" widened every × of its formula */
function spacingKind(c: string, a: string | null, b: string | null, ends: boolean): "rel" | "bin" | null {
  if (RELATIONS.has(c) && (ends || (a !== null && b !== null)) && !(a && RELATIONS.has(a)) && !(b && RELATIONS.has(b))) return "rel";
  if (BINARIES.includes(c) && a && b && !RELATIONS.has(a) && !BINARIES.includes(a) && !OPENING.includes(a) && !PUNCTUATION.includes(a)
    && !RELATIONS.has(b) && !BINARIES.includes(b) && !CLOSING.includes(b) && !PUNCTUATION.includes(b)) return "bin";
  return null;
}
/** a sequence's spaced glyphs by kind: each sign's neighbours, the ones its space moves */
function spacedIn(seq: readonly { c: string; place: string }[], ends: boolean): Record<"rel" | "bin", number[]> {
  const out: Record<"rel" | "bin", number[]> = { rel: [], bin: [] };
  seq.forEach(({ c, place }, k) => {
    if (place) return;
    const a = k ? seq[k - 1]!.c : null, b = k + 1 < seq.length ? seq[k + 1]!.c : null, kind = spacingKind(c, a, b, ends);
    if (!kind) return;
    if (a !== null) out[kind].push(k);
    if (b !== null) out[kind].push(k + 1);
  });
  return out;
}

/** the relation and binary spaces that line its glyphs up with the printed ones: each glyph has drifted from where
 *  printed, against the first, by what MathJax sets differently before it, and each relation or binary operator on
 *  the baseline that TeX spaces moves what follows by its space either side; and likewise along each full-size part (a
 *  display fraction's numerator and denominator); least squares held towards the style's */
export function spacingFit(expect: readonly Expect[], t: Typeset, size: number, style: Style, parts = true): { rel?: number; bin?: number } {
  const want = printedPlaces(expect, size), got = drawnPlaces(t, size);
  const text = (m: Map<string, { c: string }[]>) => [...m].map(([p, v]) => p + ":" + v.map((g) => g.c).join("")).sort().join("|");
  if (text(want) !== text(got)) return {};          // (not set alike: the maths check names it)
  // what stands over a letter says nothing of the signs: a vector's arrow no neighbour, no relation, the "+" of Higher 2021
  // scheme Q13's QF→ + FD→, and drawn in pieces, placed by its head
  const seq = [...want].filter(([p]) => !p.endsWith("over")).flatMap(([p, ws]) => ws.map((w, k) => ({ x0: w.x, c: w.c, place: p, x1: got.get(p)![k]!.x }))).sort((a, b) => a.x0 - b.x0);
  if (!seq.length) return {};
  const space = { rel: style.space?.thickmathspace ?? 0.2328, bin: style.space?.mediummathspace ?? 0.1472 };
  const spaced = spacedIn(seq, true);
  // and each full-size part's own, a fraction's typed with word spaces round its − and ×, old Higher Chemistry schemes', old AH
  // Mathematics' "(13 − x)/(x² + 4x − 5) = …" 29 pt wider than a fit to its "=" alone; parts false: only with none on its baseline
  const runs: { seq: typeof seq; spaced: typeof spaced }[] = spaced.rel.length || spaced.bin.length ? [{ seq, spaced }] : [];
  if (parts || !runs.length) for (const [p, ws] of want) {
    const gs = got.get(p)!;
    if (!p || p.endsWith("over") || ws.some((_, k) => (gs[k]!.s ?? 1) < FULL_SHARE)) continue;
    // (a formula's fractions share a place's name: each its own, or the gap between two reads as a sign's)
    const parted: { x0: number; c: string; place: string; x1: number }[][] = [];
    ws.forEach((w, k) => {
      const was = k ? ws[k - 1]! : null;
      if (!was || (want.get("") ?? []).some((b) => was.x < b.x && b.x < w.x)) parted.push([]);
      parted[parted.length - 1]!.push({ x0: w.x, c: w.c, place: "", x1: gs[k]!.x });
    });
    for (const own of parted) {
      const sp = spacedIn(own, false);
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

/** its display fraction's numerator and denominator shifts (num1, denom1), each where its own part prints PART_KEEP or more
 *  off where its document's style sets it: a fraction set unlike its document's others (N5 Chemistry 2019 scheme Q5
 *  (c)(i)'s 8 pt parts in an 11 pt line, its numerator 0.81 em up where the scheme's style has 0.49) */
export function fractionParts(expect: readonly Expect[], t: Typeset, size: number, num: number, style: Style, fractions: ReadonlyMap<string, FractionKind>): { n1?: number; d1?: number } {
  if (fractions.get("") !== "display") return {};
  const shift = new Map(places(expect, t, size, num).shifts.map((s) => [s.place, s.dy / size]));   // (em, down)
  const at = (name: string) => style.params?.[name] ?? TERMES_PARAMS[name]!, n = shift.get("num"), d = shift.get("den"), out: { n1?: number; d1?: number } = {};
  if (n !== undefined && Math.abs(n) >= PART_KEEP) out.n1 = round(at("num1") - n);
  if (d !== undefined && Math.abs(d) >= PART_KEEP) out.d1 = round(at("denom1") + d);
  return out;
}
