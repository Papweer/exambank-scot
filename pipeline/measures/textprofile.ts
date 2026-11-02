// A document's text spacing (docs/converter/1_reading.md, "Text profile"), measured from all its
// pages' lines less their furniture: what the layout model, the line splitting and the layout check read.
//   textProfile(doc, profile, furniture) -> TextProfile
//   space    the body font's word space (em)
//   widest   the widest word space (em, from one printed glyph to the next across a space): what nearly all prose
//            lines stretch their spaces to; a wider gap cuts a chunk (text/chunks.ts)
//   lf, ps   the line step (lf × the largest size on the line) and the extra step at a paragraph's start (pt)
//   sup, sub a script's size and its baseline's offset, as shares of its base's size
//   right    per page parity, the text column's right edge (papers and schemes: a scheme's text outside its tables
//            gets a known right edge for its soft breaks; Python measured papers only)
//   kern     the document's own kerning, {font: {pair: em}} (pairs whose gaps agree), for the layout check of text not
//            set in sqa-font
//   kerning  how its Trebuchet text prints the pairs sqa-font kerns by STRONG or more: {plain, kerned}, the
//            count at their letters' advances and the count kerned the way sqa-font kerns them, beyond KERN_TOL; a
//            re-set document's kerning is decided from them once (structure/runs.ts docKern: Word sets Trebuchet MS
//            unkerned unless told to)

import { isAlpha, isSpace } from "../core/chars.ts";
import { face, metrics } from "../core/site.ts";
import { roundEven } from "../core/geom.ts";
import { median, mode, quantile } from "../core/stats.ts";
import { isHouse, isTrebuchetMS } from "../pdf/faces.ts";
import type { DocModel } from "../pdf/page.ts";
import { regionText } from "../text/rows.ts";
import { Furn, type FurniturePage } from "./furn.ts";
import type { Parity, Profile } from "./profile.ts";

export const WIDEST_MAX = 1.0;      // em: no word space is wider
export const KERN_MIN = 0.005;      // em: a document's own kerning pair is at least this
export const KERN_AGREE = 0.8;      // the share of a pair's occurrences that agree with its median
export const KERN_TOL = 0.01;       // em: a pair this near its letters' advances is printed unkerned (structure/runs.ts's)
export const STRONG = 0.03;         // em: a pair sqa-font (Trebuchet 2010) kerns this much Trebuchet MS kerns too (TO, Te, Wo,
                                    // LT); MS's table lacks many of 2010's lighter pairs ("ve" 0.02: N5 D&M 2014's InDesign
                                    // paper, kerned, prints 300 such plain)

export interface TextProfile {
  space: number; widest: number; lf: number; ps: number;
  sup: { size: number | null; up: number | null }; sub: { size: number | null; down: number | null };
  right: Partial<Record<Parity, number>>;
  kern: Record<string, Record<string, number>>;   // font name -> pair -> em
  kerning: { plain: number; kerned: number };
}

export function textProfile(doc: DocModel, prof: Profile, furniture: readonly FurniturePage[]): TextProfile {
  const body = prof.body.font, bsz = prof.body.size || 11.0, family = doc.fonts.find((f) => f.name === body)?.family;
  const spaces: number[] = [], lineGaps: number[] = [], steps: number[] = [], paras: [number, number][] = [];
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
      for (let i = 0; i + 1 < v.length; i++) {
        const d = v[i + 1]![0] - v[i]![0], s2 = v[i + 1]![1];
        if (0 < d && d < 1.4 * s2) steps.push(d / s2);   // a line step (1.4 × the size at most)
        else if (d < 2.0 * s2) paras.push([d, s2]);       // a paragraph's (2 × at most; further: a gap)
      }
    }
  }
  const space = spaces.length ? roundEven(median(spaces), 4) : 0.28;
  const lf = mode(steps.filter((v) => 1.0 <= v && v <= 1.4), 0.005) || 1.2;
  const ps = mode(paras.map(([st, sz]) => st - lf * sz).filter((v) => v > 1.0), 0.05) || 0.0;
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
  return { space, widest, lf, ps, sup: { size: med(sup, 0), up: med(sup, 1) }, sub: { size: med(sub, 0), down: med(sub, 1) }, right, kern, kerning };
}
