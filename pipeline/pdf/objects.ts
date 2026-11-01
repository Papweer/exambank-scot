// Equation objects (docs/converter/1_reading.md, "Equation objects"): what an editor placed on a page as one thing. Word
// paints a MathType or equation object under a transform of its own and a clip, whatever faces its glyphs are in, so the
// raw ops say which glyphs were set together: the formula reader goes by position and cannot tell.
//   equationObjects(pg, raw) -> Int32Array: per glyph, its object (−1 none)
// A page's own transform is the commonest of those that scale nothing (a page's content can be offset: old Higher 2008's
// schemes). Glyphs under any other, in one clip, are one object, but a block of words: old Higher 2007's schemes set
// whole paragraphs under 0.03 scales, a transform of the layout's and no editor's object.

import { isAlpha, isSpace } from "../core/chars.ts";
import type { PageModel } from "./page.ts";
import type { RawPage } from "./trace.ts";

const UNIT = 1e-3;                  // of a scale: a transform this near 1 scales nothing
const WORD_LETTERS = 4;             // letters: a word of this many is prose (a formula's function names are shorter, but "cosec")
const WORDS_SHARE = 0.5;            // of an object's printed glyphs: in such words, it is a block of words

const NO_OBJECTS = new Int32Array(0);

export function equationObjects(pg: PageModel, raw: RawPage): Int32Array {
  const g = pg.glyphs, ops = raw.ops, count = new Map<string, number>(), keyed = new Map<number, string>();
  const transformOf = (o: number) => {
    let t = keyed.get(o);
    if (t === undefined) keyed.set(o, (t = Array.from(ops.ctm.subarray(6 * o, 6 * o + 6), (v) => v.toFixed(2)).join(" ")));
    return t;
  };
  const scalesNothing = (o: number) => Math.abs(Math.abs(ops.ctm[6 * o]!) - 1) < UNIT && Math.abs(Math.abs(ops.ctm[6 * o + 3]!) - 1) < UNIT;
  let own: string | null = null, most = 0;
  for (let k = 0; k < g.n; k++) {
    const o = g.op[k]!;
    if (o < 0 || isSpace(g.c[k]!) || !scalesNothing(o)) continue;
    const t = transformOf(o), n = (count.get(t) ?? 0) + 1;
    count.set(t, n);
    if (n > most) { most = n; own = t; }
  }
  const groups = new Map<string, number[]>();
  for (let k = 0; k < g.n; k++) {
    const o = g.op[k]!;
    if (o < 0 || isSpace(g.c[k]!)) continue;
    const t = transformOf(o);
    if (t === own) continue;
    const key = `${t}|${ops.window[o]}`, list = groups.get(key);
    if (list) list.push(k); else groups.set(key, [k]);
  }
  if (!groups.size) return NO_OBJECTS;
  const rows = pg.rows(), letters = new Map<number, number>();   // (letters a word holds, by the rows' words)
  for (let k = 0; k < g.n; k++) if (rows.word[k]! >= 0 && isAlpha(g.c[k]!)) letters.set(rows.word[k]!, (letters.get(rows.word[k]!) ?? 0) + 1);
  const out = new Int32Array(g.n).fill(-1);
  let next = 0;
  for (const ks of groups.values()) {
    const worded = ks.filter((k) => (letters.get(rows.word[k]!) ?? 0) >= WORD_LETTERS).length;
    if (worded > WORDS_SHARE * ks.length) continue;
    for (const k of ks) out[k] = next;
    next++;
  }
  return next ? out : NO_OBJECTS;
}
