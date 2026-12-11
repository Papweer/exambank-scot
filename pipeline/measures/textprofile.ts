// A document's text spacing (docs/converter/1_reading.md, "Text profile"), measured from all its
// pages' lines less their furniture: what the layout model, the line splitting and the layout check read.
//   textProfile(doc, profile, furniture) -> TextProfile
//   space    the body font's word space (em)
//   widest   the widest word space (em, from one printed glyph to the next across a space): what nearly all prose
//            lines stretch their spaces to; a wider gap cuts a chunk (text/chunks.ts)
//   lf, ps   the line step (lf × the largest size on the line) and the extra step at a paragraph's start (pt)
//   steps    the other line steps some of its texts are set at (runs of lines, OWN_RUNS of them at least)
//   sup, sub a script's size and its baseline's offset, as shares of its base's size
//   right    per page parity, the text column's right edge (papers and schemes: a scheme's text outside its tables
//            gets a known right edge for its soft breaks)
//   kern     the document's own kerning, {font: {pair: em}} (pairs whose gaps agree), for the layout check of text not
//            set in sqa-font
//   kerning  how its Trebuchet text prints the pairs sqa-font kerns by STRONG or more: {plain, kerned}, the
//            count at their letters' advances and the count kerned the way sqa-font kerns them, beyond KERN_TOL; a
//            re-set document's kerning is decided from them once (structure/runs.ts docKern: Word sets Trebuchet MS
//            unkerned unless told to)

import { isAlpha, isSpace } from "../core/chars.ts";
import { face, metrics } from "../core/site.ts";
import { roundEven } from "../core/geom.ts";
import { clusters, median, mode, quantile } from "../core/stats.ts";
import { isHouse, isTrebuchetMS } from "../pdf/faces.ts";
import type { DocModel } from "../pdf/page.ts";
import { regionText } from "../text/rows.ts";
import { Furn, type FurniturePage } from "./furn.ts";
import type { Parity, Profile } from "./profile.ts";

const WIDEST_MAX = 1.0;      // em: no word space is wider
const SAME_SIZE = 0.1;              // pt: lines this near in size are one run of a paragraph's lines
const SAME_STEP = 0.3;              // pt: a gap this near its run's first is the same step, rounded (Word's PDFs place lines on a
                                    // 600 or 300 dpi grid, 0.12 or 0.24 pt: N5 History 2019's scheme prints a 12.78 pt step as
                                    // 12.72 and 12.84, its 2025 scheme a 12.80 one as 12.72 and 12.96)
const OWN_CLUSTER = 0.004;          // em: runs' steps this near each other are one step
const OWN_RUNS = 3;                 // runs: a step this many runs of three lines or more print, other than lf, is one the document
                                    // sets some texts at (N5 RMPS 2018's scheme: 12.3 pt beside its 12.78: sections.ts' own step)
const NEAR_STEP = 0.025;            // em: a run's step this near lf is lf's, no other step of the document's (a 300 dpi grid's
                                    // unit at 11 pt, and half a bin)
const BIN = 0.005;                  // em: the line gaps' mode's bin
const PS_BIN = 0.05;                // pt: the paragraph steps' mode's bin
export const KERN_MIN = 0.005;      // em: a document's own kerning pair is at least this
export const KERN_AGREE = 0.8;      // the share of a pair's occurrences that agree with its median
export const KERN_TOL = 0.01;       // em: a pair this near its letters' advances is printed unkerned (structure/runs.ts's)
export const STRONG = 0.03;         // em: a pair sqa-font (Trebuchet 2010) kerns this much Trebuchet MS kerns too (TO, Te, Wo,
                                    // LT); MS's table lacks many of 2010's lighter pairs ("ve" 0.02: N5 D&M 2014's InDesign
                                    // paper, kerned, prints 300 such plain)

export interface TextProfile {
  space: number; widest: number; lf: number; ps: number;
  steps: number[];                  // the other line steps its texts are set at (em), each OWN_RUNS runs or more
  sup: { size: number | null; up: number | null }; sub: { size: number | null; down: number | null };
  right: Partial<Record<Parity, number>>;
  kern: Record<string, Record<string, number>>;   // font name -> pair -> em
  kerning: { plain: number; kerned: number };
}

export function textProfile(doc: DocModel, prof: Profile, furniture: readonly FurniturePage[]): TextProfile {
  const body = prof.body.font, bsz = prof.body.size || 11.0, family = doc.fonts.find((f) => f.name === body)?.family;
  const spaces: number[] = [], lineGaps: number[] = [], steps: number[] = [], runs: { step: number; gaps: number[] }[] = [], runAt: number[] = [], paras: [number, number][] = [];
  const sup: [number, number][] = [], sub: [number, number][] = [], ends: [number[], number[]] = [[], []];
  const names = [...new Set(doc.fonts.map((f) => f.name))], nameOf = Int32Array.from(doc.fonts, (f) => names.indexOf(f.name));
  const pairGaps = names.map(() => new Map<string, number[]>());   // per font name: pair -> gaps (em)
  const kerning = { plain: 0, kerned: 0 };
  const faces = doc.fonts.map((f) => (isHouse(f) || isTrebuchetMS(f) ? metrics(face({ b: f.bold, i: f.italic })) : null));   // (sqa-font's, for Trebuchet text)
  for (let p = 0; p < doc.pages; p++) {
    const pg = doc.page(p), g = pg.glyphs, ln = pg.lines(), name = (k: number) => nameOf[g.font[k]!]!;
    const ch = (k: number) => ln.c.get(k) ?? g.c[k]!;
    for (let a = 0; a + 1 < g.n; a++) {          // the document's own kerning: pairs inside a word, set tight or kerned
      const b = a + 1;
      if (name(a) !== name(b) || g.dir[a] !== 0 || g.dir[b] !== 0 || Math.abs(g.y[a]! - g.y[b]!) >= 0.01 || Math.abs(g.size[a]! - g.size[b]!) >= 0.01
        || isSpace(g.c[a]!) || isSpace(g.c[b]!) || !g.size[a]) continue;
      const gap = (g.x[b]! - g.box[4 * a + 2]!) / g.size[a]!;
      if (-0.2 < gap && gap < 0.06) {
        const pairs = pairGaps[name(a)]!, pair = g.c[a]! + g.c[b]!, e = pairs.get(pair);
        if (e) e.push(gap); else pairs.set(pair, [gap]);
        const m = faces[g.font[a]!], k = m ? (m.kern[pair] ?? 0) / m.upem : 0;
        if (Math.abs(k) >= STRONG) { if (Math.abs(gap) <= KERN_TOL) kerning.plain++; else if (gap * k > 0) kerning.kerned++; }
      }
    }
    const why = furniture[p]!.glyph, mask = new Uint8Array(g.n);
    for (let k = 0; k < g.n; k++) mask[k] = why[k] === Furn.NONE ? 1 : 0;
    const lines = regionText(pg, mask).lines().filter((l) => g.dir[l[0]!] === 0 && l.some((k) => !isSpace(ch(k))));
    const firsts = new Map<number, [number, number][]>();   // (consecutive lines starting at the same x: the steps)
    for (const l of lines) {
      const base = [...l].filter((k) => ln.lv[k] === 0 && !isSpace(ch(k)));
      if (!base.length) continue;
      const bsize = median(base.map((k) => g.size[k]!)), gaps: number[] = [];
      for (let i = 0; i + 2 < l.length; i++) {
        const a = l[i]!, b = l[i + 1]!, c = l[i + 2]!;
        if (ch(b) === " " && !isSpace(ch(a)) && !isSpace(ch(c)) && ln.lv[a] === 0 && ln.lv[c] === 0) {
          gaps.push((g.a0[c]! - g.a1[a]!) / g.size[c]!);
          if (doc.fonts[g.font[b]!]!.name === body) spaces.push((g.box[4 * b + 2]! - g.box[4 * b]!) / g.size[b]!);
        }
      }
      const letters = base.filter((k) => isAlpha(ch(k))).length;
      if (gaps.length >= 3 && letters >= 0.6 * base.length) lineGaps.push(median(gaps));   // prose: its usual space
      const zero = [...l].filter((k) => ln.lv[k] === 0), bl = median((zero.length ? zero : [...l]).map((k) => ln.y[k]!));
      if (Math.abs(bsize - bsz) <= 0.25 * bsz) {   // (scripts of body-size lines only, in the text's own face: a cover's logo
        for (const k of l) {                       // letter's paper code is no subscript, nor a formula's small fraction: old AH Mathematics')
          const share = g.size[k]! / bsize;
          if (ln.lv[k] && !isSpace(ch(k)) && 0.45 <= share && share <= 0.85 && doc.fonts[g.font[k]!]!.family === family) (ln.lv[k]! > 0 ? sup : sub).push([share, Math.abs(bl - ln.y[k]!) / bsize]);
        }
      }
      if (Math.abs(bsize - bsz) < 0.2) ends[(p % 2) as Parity].push(Math.max(...base.map((k) => g.a1[k]!)));   // (where the column ends)
      const x = roundEven(Math.min(...base.map((k) => g.box[4 * k]!))), at = firsts.get(x) ?? firsts.set(x, []).get(x)!;
      at.push([bl, Math.max(...base.map((k) => g.size[k]!))]);
    }
    for (const v of firsts.values()) {
      v.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
      let run: number[] = [];                         // (runs of three lines or more one step apart at one size: their
      const flush = () => {                           //  step first to last over their count, the grid's rounding gone)
        if (run.length >= 3) {
          const sz = v[run[0]!]![1], d = (v[run[run.length - 1]!]![0] - v[run[0]!]![0]) / (run.length - 1);
          runs.push({ step: d / sz, gaps: run.slice(1).map((j, n) => (v[j]![0] - v[run[n]!]![0]) / sz) }); runAt.push(d / sz);
        }
        run = [];
      };
      for (let i = 0; i + 1 < v.length; i++) {
        const d = v[i + 1]![0] - v[i]![0], s2 = v[i + 1]![1];
        if (0 < d && d < 1.4 * s2) {                    // a line step (1.4 × the size at most)
          steps.push(d / s2);
          const one = Math.abs(s2 - v[i]![1]) <= SAME_SIZE;
          if (one && run.length && Math.abs(s2 - v[run[0]!]![1]) <= SAME_SIZE && Math.abs(d - (v[run[1]!]![0] - v[run[0]!]![0])) <= SAME_STEP) { run.push(i + 1); continue; }
          flush();
          if (one) run.push(i, i + 1);
          continue;
        }
        flush();
        if (d < 2.0 * s2) paras.push([d, s2]);            // a paragraph's (2 × at most; further: a gap)
      }
      flush();
    }
  }
  const space = spaces.length ? roundEven(median(spaces), 4) : 0.28;
  // (the gaps' mode chooses the step, as exact as the runs that print its gaps measure it, gap by gap: a PDF placing lines
  // on a coarse grid prints its gaps either side of the true step, and their mode fell on one side, N5 History 2019's
  // scheme reading 1.15 em where its texts step 1.157, each re-set line 0.08 pt short and its sections broken every fifth
  // line; runs merely near the mode took another step, N5 Modern Studies 2025's paper's 13.33 pt for its
  // 13.2)
  const near = mode(steps.filter((v) => 1.0 <= v && v <= 1.4), BIN) || 1.2;
  const bin = roundEven(near / BIN), exact = runs.filter((r) => r.gaps.some((g) => roundEven(g / BIN) === bin)).flatMap((r) => r.gaps.map(() => r.step));
  const lf = exact.length ? roundEven(median(exact), 4) : near;
  const others = clusters(runAt.filter((v) => 1.0 <= v && v <= 1.4 && Math.abs(v - lf) > NEAR_STEP), OWN_CLUSTER).filter((c) => c.length >= OWN_RUNS).map((c) => roundEven(median(c), 4));
  // (as exact as the gaps in its mode's bin: a long list set a paragraph a line would drift by up to the bin's width a line)
  const extra = paras.map(([st, sz]) => st - lf * sz).filter((v) => v > 1.0), modal = mode(extra, PS_BIN);
  const ps = modal === null ? 0.0 : roundEven(median(extra.filter((v) => roundEven(v / PS_BIN) === roundEven(modal / PS_BIN))), 4);
  // (the widest word space: what nearly all prose lines (95%) stretch theirs to, and a little more; at least a tenth
  // of an em over the plain space)
  const widest = lineGaps.length ? roundEven(Math.min(Math.max(quantile(lineGaps, 0.95) + 0.05, space + 0.1), WIDEST_MAX), 4) : space + 0.3;
  const med = (v: [number, number][], i: 0 | 1) => (v.length ? roundEven(median(v.map((x) => x[i])), 4) : null);
  const right: Partial<Record<Parity, number>> = {};
  for (const par of [0, 1] as const) {
    const mk = prof.marks[par], v = ends[par].filter((e) => mk === undefined || e < mk - 2 * bsz);   // (clear of the marks)
    if (v.length >= 10) right[par] = roundEven(quantile(v, 0.98), 2);   // where nearly every line ends (2% run over)
  }
  const kern: Record<string, Record<string, number>> = {};
  pairGaps.forEach((pairs, i) => {
    for (const [pair, gaps] of pairs) {
      const m = median(gaps);
      if (Math.abs(m) >= KERN_MIN && gaps.filter((x) => Math.abs(x - m) <= KERN_MIN).length >= KERN_AGREE * gaps.length) (kern[names[i]!] ??= {})[pair] = roundEven(m, 4);
    }
  });
  return { space, widest, lf, ps, steps: others, sup: { size: med(sup, 0), up: med(sup, 1) }, sub: { size: med(sub, 0), down: med(sub, 1) }, right, kern, kerning };
}
