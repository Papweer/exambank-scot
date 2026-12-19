// Rows and words (docs/converter/1_reading.md, "Rows and words"): a page's glyphs on
// one baseline along their own direction, built once per page in one sort; a region reads them through a glyph mask.
//   buildRows(page) -> Rows
// Rows are grouped by direction (in the page's order of first appearance, as lines.rows' dict), sorted by (across,
// along), cut where the baseline moves BASELINE from the row's first glyph, each sorted along; a space lying on its
// row's letters is dropped; a prime joins the row it stands against; rows are ordered by (top, left).
// Words split a row at spaces and at gaps wider than WORD_GAP em (wordGap: two glyphs that far apart).
//   wordsOf(page, ids), textOf(page, ids): words and text over any of a page's glyphs in order (a row, or a
//   segment of its words without their spaces; their box: core/geom.ts boxOf over the glyph boxes)
//   regionText(page, mask): the page's rows and lines through a glyph mask
//     (docs/converter/1_reading.md, "Rows and words"), each in its order

import { isAlnum, isDigit, isSpace, split as pySplit } from "../core/chars.ts";
import { BASELINE, roundEven } from "../core/geom.ts";
import { SortedIndex } from "../core/spatial.ts";
import { TRACING, glyphSubject, trace } from "../core/trace.ts";
import { median } from "../core/stats.ts";
import type { PageModel } from "../pdf/page.ts";

export const WORD_GAP = 0.2;        // em: a gap wider than this between glyphs without a space separates words
export const ON_LETTER = 0.5;       // pt: a space centred this far inside a letter of its row lies on it
export const PRIMES = "′″‴";
const PRIME_RISE = 0.15;     // em: MathType sets a prime this far above its letter's baseline at most
const STRAY = 3;                    // glyphs: a row of no more that stand in another's gaps, off it by PRIME_RISE at most, are that row's
const STRAYS = /^[\d+−\-–—×÷=|]$/;    // digits and signs only: a word a little off another row is its own (old AH Mathematics 2013 scheme Q11's "and"), a
                                    // tick, a bar or a script's letter too (Higher Engineering Science 2018 scheme Q8's M1 h)
const FULL_SIZE = 0.85;             // of its neighbours' size: no script
const STRETCH = 3;                  // em empty along a row: what lies either side is no one stretch
const FLANK = 0.6;                  // em: and they stand this close either side

export interface Rows {
  n: number;
  order: Int32Array;                // glyph ids, row after row
  start: Int32Array;                // n + 1: row r is order[start[r] .. start[r + 1])
  row: Int32Array;                  // per glyph: its row (−1 for a space dropped as lying on letters)
  dir: Uint16Array;                 // per row: direction id
  base: Float64Array;               // per row: the first glyph's across (the row was cut against it)
  top: Float64Array; left: Float64Array;   // per row: min box y0 and x0 (the rows' order)
  word: Int32Array;                 // per glyph: its word (−1 for spaces and dropped glyphs)
  wordStart: Int32Array;            // per word: its first index into order (words are contiguous runs of a row)
}

export function buildRows(pg: PageModel): Rows {
  const g = pg.glyphs, n = g.n, space = g.c.map((c) => isSpace(c));
  const box = (k: number, j: number) => g.box[4 * k + j]!;
  const level = (k: number) => g.dir[k] === 0;
  // (1) by direction, in the order the page first shows each
  const groups = new Map<number, number[]>();
  for (let k = 0; k < n; k++) {
    const list = groups.get(g.dir[k]!);
    if (list) list.push(k); else groups.set(g.dir[k]!, [k]);
  }
  type Row = { glyphs: number[]; dir: number; base: number };
  let rows: Row[] = [];
  for (const [dir, ids] of groups) {
    const placed = ids.map((k, i) => ({ k, i })).sort((a, b) =>
      g.across[a.k]! - g.across[b.k]! || g.a0[a.k]! - g.a0[b.k]! || a.i - b.i);
    let cur: number[] = [], base = 0;
    for (const { k } of placed) {
      if (dir === 0 && PRIMES.includes(g.c[k]!)) { rows.push({ glyphs: [k], dir, base: g.across[k]! }); continue; }   // (set a little over its letter, it is no
                                                      //  row's base, nor beside a row 0.23 pt off another's: (3) seats it, 2016 Higher scheme Q9's f′)
      if (cur.length && Math.abs(g.across[k]! - base) > BASELINE) { rows.push({ glyphs: cur, dir, base }); cur = []; }
      if (!cur.length) base = g.across[k]!;
      cur.push(k);
    }
    if (cur.length) rows.push({ glyphs: cur, dir, base });
  }
  // (2) each row along, then the spaces on letters out
  const dropped = new Uint8Array(n);
  for (const r of rows) {
    r.glyphs = r.glyphs.map((k, i) => ({ k, i })).sort((a, b) => g.a0[a.k]! - g.a0[b.k]! || a.i - b.i).map((e) => e.k);
    onLetters(r.glyphs, g.a0, g.a1, space, dropped);
    if (TRACING) for (const k of r.glyphs) if (dropped[k]) trace("rows.on-letters", [glyphSubject(pg, k)]);
    r.glyphs = r.glyphs.filter((k) => !dropped[k]);
  }
  // (3) primes join the row they stand against, on its baseline or a little under them; none, a row on their baseline
  const lone = rows.filter((r) => r.glyphs.length && r.glyphs.every((k) => PRIMES.includes(g.c[k]!)) && level(r.glyphs[0]!));
  if (lone.length) {
    const isLone = new Set(lone), flat = rows.filter((r) => !isLone.has(r) && r.glyphs.length && level(r.glyphs[0]!));
    const out = rows.filter((r) => !isLone.has(r));
    for (const r of lone) {
      const p = r.glyphs[0]!, rise = (t: Row) => g.y[t.glyphs[0]!]! - g.y[p]!;
      const gap = (t: Row) => Math.min(...t.glyphs.filter((k) => !space[k] && box(k, 0) < box(p, 0)).map((k) => Math.abs(box(p, 0) - box(k, 2))));
      const against = flat.filter((t) => -BASELINE <= rise(t) && rise(t) <= PRIME_RISE * g.size[p]! && Math.min(...t.glyphs.map((k) => box(k, 0))) < box(p, 0)
        && box(p, 0) < Math.max(...t.glyphs.map((k) => box(k, 2))) + 1.0);
      const home = (against.length ? against : flat.filter((t) => Math.abs(rise(t)) <= BASELINE))
        .reduce<Row | null>((a, t) => (a && (gap(a) < gap(t) || (gap(a) === gap(t) && Math.abs(rise(a)) <= Math.abs(rise(t)))) ? a : t), null);
      if (!home) { out.push(r); continue; }
      if (TRACING) trace("rows.primes", r.glyphs.map((k) => glyphSubject(pg, k)), { rise: rise(home) });
      home.glyphs = [...home.glyphs, ...r.glyphs].map((k, i) => ({ k, i })).sort((a, b) => box(a.k, 0) - box(b.k, 0) || a.i - b.i).map((e) => e.k);
    }
    rows = out;
  }
  // (3b) a few full-size glyphs a little off the row they stand in, in its gaps, are its: a Word equation's "+" or a digit
  // printed off its line (AH Mathematics 2016 Q3's (2i + 3j), AH Physics revised 2013 scheme Q10's 10⁻¹⁰)
  const printed = (r: Row) => r.glyphs.filter((k) => !space[k]);
  const clusters = (ids: number[]) => {               // (cut where STRETCH em and more lie empty)
    const out: number[][] = [];
    ids.forEach((k, i) => { if (i && box(k, 0) - box(ids[i - 1]!, 2) < STRETCH * g.size[k]!) out[out.length - 1]!.push(k); else out.push([k]); });
    return out;
  };
  for (const r of rows) for (const own of clusters(printed(r))) {   // (each stretch of a row on its own: a row can run on across the page from another column's
                                                      //  baseline, old AH 2013 scheme Q13's bars on the row of the column before)
    if (!own.length || own.length > STRAY || !level(r.glyphs[0]!) || !own.every((k) => STRAYS.test(g.c[k]!))) continue;
    const home = rows.find((t) => {
      if (t === r || !level(t.glyphs[0]!) || !t.glyphs.length) return false;
      const on = printed(t), rise = Math.abs(g.y[on[0] ?? t.glyphs[0]!]! - g.y[own[0]!]!);
      if (on.length < 3 * own.length || rise > PRIME_RISE * g.size[own[0]!]!) return false;
      return own.every((k) => {                       // (close between two of its glyphs, as large)
        const reach = FLANK * g.size[k]!, left = on.filter((h) => box(h, 2) <= box(k, 0) + 0.5 && box(k, 0) - box(h, 2) <= reach), right = on.filter((h) => box(h, 0) >= box(k, 2) - 0.5 && box(h, 0) - box(k, 2) <= reach);
        const scripted = () => { for (let h = 0; h < n; h++) if (!space[h] && g.dir[h] === 0 && g.size[h]! < FULL_SIZE * g.size[k]! && Math.abs(g.y[h]! - g.y[k]!) <= g.size[k]! && box(h, 0) >= box(k, 2) - 0.5 && box(h, 0) - box(k, 2) <= reach) return true; return false; };
        const sides = g.c[k] === "|" ? +(left.length > 0) + +(right.length > 0) >= 1 : left.length > 0 && (right.length > 0 || scripted());   // (a modulus's closing bar may end its line:
                                                      //  old AH 2013 scheme Q13's |f(x)|; a script may follow it: AH Physics revised 2013 scheme Q10's 10⁻¹⁰, its 0 off the line)
        return sides && !on.some((h) => box(h, 0) < box(k, 2) - 0.5 && box(h, 2) > box(k, 0) + 0.5) && [...left, ...right].every((h) => g.size[k]! >= FULL_SIZE * g.size[h]!);
      });
    });
    if (!home) continue;
    if (TRACING) trace("rows.strays", own.map((k) => glyphSubject(pg, k)), { row: home.base });
    const moved = own.length === printed(r).length ? r.glyphs : own;
    home.glyphs = [...home.glyphs, ...moved].map((k, i) => ({ k, i })).sort((a, b) => box(a.k, 0) - box(b.k, 0) || a.i - b.i).map((e) => e.k);
    r.glyphs = moved === r.glyphs ? [] : r.glyphs.filter((k) => !moved.includes(k));
  }
  // (4) in reading order
  rows = rows.filter((r) => r.glyphs.length);
  const keyed = rows.map((r, i) => ({ r, i, top: Math.min(...r.glyphs.map((k) => box(k, 1))), left: Math.min(...r.glyphs.map((k) => box(k, 0))) }));
  keyed.sort((a, b) => a.top - b.top || a.left - b.left || a.i - b.i);
  // (5) the arrays, and the words
  const out: Rows = { n: keyed.length, order: new Int32Array(n - dropped.reduce((s, v) => s + v, 0)), start: new Int32Array(keyed.length + 1),
    row: new Int32Array(n).fill(-1), dir: new Uint16Array(keyed.length), base: new Float64Array(keyed.length), top: new Float64Array(keyed.length),
    left: new Float64Array(keyed.length), word: new Int32Array(n).fill(-1), wordStart: new Int32Array(0) };
  const wordStarts: number[] = [];
  let at = 0;
  keyed.forEach(({ r, top, left }, ri) => {
    out.start[ri] = at; out.dir[ri] = r.dir; out.base[ri] = r.base; out.top[ri] = top; out.left[ri] = left;
    let prev = -1, open = false;
    for (const k of r.glyphs) {
      out.order[at] = k;
      out.row[k] = ri;
      if (space[k]) { open = false; prev = k; at++; continue; }
      if (open && prev >= 0 && !space[prev] && wordGap(pg, prev, k)) open = false;
      if (!open) { wordStarts.push(at); open = true; }
      out.word[k] = wordStarts.length - 1;
      prev = k;
      at++;
    }
  });
  out.start[keyed.length] = at;
  out.wordStart = Int32Array.from(wordStarts);
  return out;
}

export interface RegionText {
  glyphs: Uint8Array;               // mask over the page's glyphs
  rows(): Int32Array[];             // the page rows' glyphs in the region, in row order, empty rows dropped
  lines(): Int32Array[];            // the page lines' glyphs in the region, in line order, empty lines dropped
}

export function regionText(pg: PageModel, mask: Uint8Array): RegionText {
  const through = (order: Int32Array, start: Int32Array, n: number) => {
    const out: Int32Array[] = [];
    for (let i = 0; i < n; i++) {
      const part = order.subarray(start[i]!, start[i + 1]!).filter((k) => mask[k] === 1);
      if (part.length) out.push(part);
    }
    return out;
  };
  let rows: Int32Array[] | undefined, lines: Int32Array[] | undefined;
  return {
    glyphs: mask,
    rows: () => (rows ??= through(pg.rows().order, pg.rows().start, pg.rows().n)),
    lines: () => (lines ??= through(pg.lines().order, pg.lines().start, pg.lines().n)),
  };
}

export function wordsOf(pg: PageModel, ids: ArrayLike<number>): number[][] {
  const g = pg.glyphs, out: number[][] = [];
  let cur: number[] = [], prev = -1;
  for (let i = 0; i < ids.length; i++) {
    const k = ids[i]!;
    if (isSpace(g.c[k]!)) { if (cur.length) { out.push(cur); cur = []; } prev = k; continue; }
    if (cur.length && prev >= 0 && !isSpace(g.c[prev]!) && wordGap(pg, prev, k)) { out.push(cur); cur = []; }
    cur.push(k); prev = k;
  }
  if (cur.length) out.push(cur);
  return out;
}

/** glyph k starts more than WORD_GAP em of its size past the end of glyph prev's box along their line: another word */
export function wordGap(pg: PageModel, prev: number, k: number): boolean {
  const g = pg.glyphs;
  return g.a0[k]! - (g.a0[prev]! + (g.box[4 * prev + 2]! - g.box[4 * prev]!)) > WORD_GAP * g.size[k]!;
}

export function textOf(pg: PageModel, ids: ArrayLike<number>): string {
  let t = "";
  for (let i = 0; i < ids.length; i++) t += pg.glyphs.c[ids[i]!]!;
  return t;
}

/** a space that starts and has its centre ON_LETTER inside a run of the row's letters (touching within 0.3) */
function onLetters(row: number[], a0: Float64Array, a1: Float64Array, space: boolean[], dropped: Uint8Array): void {
  if (!row.some((k) => space[k])) return;
  const ink = row.filter((k) => !space[k]).map((k) => [a0[k]!, a1[k]!] as [number, number]).sort((p, q) => p[0] - q[0] || p[1] - q[1]);
  const runs: [number, number][] = [];
  for (const [a, e] of ink) {
    const last = runs[runs.length - 1];
    if (last && a <= last[1] + 0.3) last[1] = Math.max(last[1], e);
    else runs.push([a, e]);
  }
  for (const k of row) {
    if (!space[k]) continue;
    const c = (a0[k]! + a1[k]!) / 2, at = c - ON_LETTER;
    let lo = 0, hi = runs.length;                 // (bisect_left of the run starts)
    while (lo < hi) { const mid = (lo + hi) >> 1; if (runs[mid]![0] < at) lo = mid + 1; else hi = mid; }
    const run = runs[lo - 1];
    if (run && run[0] + ON_LETTER < c && c < run[1] - ON_LETTER && a0[k]! >= run[0]) dropped[k] = 1;   // (one starting before the run stands between letters:
                                                      //  InDesign's fixed space, a space moved back, its box over the next letter: AH Chemistry 2026's "O – H")
  }
}

// ── Lines (docs/converter/1_reading.md, "Lines and scripts"): rows split into segments, line
// normalisations, scripts attached to their bases; built once per page.

export const SCRIPT_SIZE = 0.88;    // a script is set smaller than this share of its base's size
export const SUP: [number, number] = [0.12, 0.8];   // a superscript's baseline this far above its base's, in base sizes
export const SUB: [number, number] = [0.04, 0.55];  // a subscript's this far below
export const NEAR = 0.6;            // em: a script starts (or, before its base, ends) within this of a base glyph
export const TIE = 0.1;             // em: two bases a script stands this alike from are as near
export const APART = 3.0;           // em: a row splits into segments at gaps wider than this
const RTL = /[\p{Script=Arabic}\p{Script=Hebrew}]/u;
export const WORDS = 3;             // words: a segment of this many is text, never a script
const WORDED = 0.55;         // a worded segment smaller than this share of its base's size (under MathType's 58 %
                                    // script size) is a caption apart, never joined to the base's line
const WORD_TEXT = 0.85;             // of its base's size: a word set this large is text (a word in a script stands at 0.77 at most: a fraction's part)
const WORD = /^(?:\p{Nd}{1,2}\.)?[^\d=+−×÷]*\p{L}{3}[^\d=+−×÷]*$/u, WORD_SIZE = 0.75;   // a segment of words, no digit or sign in it (but a list's number
                                    // before them: N5 Mathematics 2022 scheme Q12's "2. Accept"), at this share of its base's
                                    // size or more, is text beside a larger formula ("Accept", 11 pt, by a 13 pt formula: Higher
                                    // Mathematics 2019 MS), though under SCRIPT_SIZE, if its baseline is a little off
const POINTS = "·⋅∙.", POINT_NEAR = 0.2;   // em: a point stands this close to the digits either side of it
const SIGN = /[\p{Sm}\p{So}\p{Pd}]/u, FITS = 0.05;   // a sign, an arrow or a bond; em: such a run reaches this far into what it stands between at most, NEAR off it (a word space)
const RUN_OFF = 0.1;                // em: a point or sign this little off their baseline is on it
const AS_LARGE = 1.15;              // of its base's size: a script no larger, set after it, is known by where it stands, not by its size
const RISE_LARGE = 0.2;             // em: and it stands this far off its base's baseline at least (N5 Physics 2019 Q12's V_s 0.24; Imprint's "d" 0.16 under its "y" no script),
const DROP_LARGE = 0.7;             // this far under it at most (a full-size subscript drops further than a small one: θ_c's 0.57 em)
const STEP_LIKE = 2;                // a staircase's steps alike: the next no more than this times the last (its curve)
const STARTS: [number, number] = [0.15, 0.25];   // em: it starts this close to its base's end, back and on
const starts = (gap: number, em: number) => -STARTS[0] * em <= gap && gap <= STARTS[1] * em;
const LABEL = /^[\p{L}\p{N}]+$/u;   // a label of a staircase (staircase)
const LARGE = /^[\p{L}\p{N}−-]+$/u, BASES = /^[\p{L}\p{N})\]]$/u;
const LEVEL = 0.2;                  // of the base's size: that little (a fraction's parts, a matrix's rows, stand further off: scripts of its line)
const BULLETS = "•●", TICKS = "✓✔✗✘", CLOSING = /^[)\]}.,;:’”]+$/u;
export const PRESCRIPT = 3;         // glyphs: a script standing before its base has no more (²³⁵₉₂U's four split in two)
/** segment s, up from t's baseline: a long run a little off level before a larger letter is no prescript of it (an
 *  examiner's × set in 14 pt after "M(2, 0, 0)": old Higher Mathematics 2010 MS) */
const noBase = (s: { printed: number; a1: number; sz: number }, t: { text: string; a0: number; sz: number }, up: number) =>
  s.printed > PRESCRIPT && s.a1 <= t.a0 && Math.abs(up) <= LEVEL * t.sz && s.sz >= RUN_SIZE * t.sz && /\p{L}/u.test(t.text);
const RUN_SIZE = 0.7;               // of its size: a run so large (tiny labels before a word are a mock-up's, N5 Computing Science 2014 Q15's "27° 20°")
export const RAISED: [number, number] = [0.15, 0.4];   // em: a decimal point printed as a raised full stop
const BRACKET_DRIFT = 0.25;  // em: a bracket MathType sets larger sits this far off its row's baseline
export const BIG_OPS = "∫∑∏∮";
export const BIG = 1.2;             // a big operator is set this much larger than its row or more
const DROP: [number, number] = [-0.1, 0.45];   // em of the operator: how far under its row's baseline it sits

export interface Lines {
  n: number;
  order: Int32Array; start: Int32Array;    // glyph ids per line, sorted along
  line: Int32Array;                 // per glyph: its line (−1 for a glyph no row holds)
  lv: Int8Array;                    // per glyph: script level (0 base, +1 superscript, −1 subscript, summed along chains)
  y: Float64Array;                  // per glyph: its y as the line reads it (a normalisation snaps some to a baseline)
  c: Map<number, string>;           // per glyph: a character a normalisation changed ("." → "·")
  baseline: Float64Array;           // per line: the median across of its level-0 glyphs (all, if none)
}

export function buildLines(pg: PageModel): Lines {
  const g = pg.glyphs, rows = pg.rows(), n = g.n;
  const y = Float64Array.from(g.y), c = new Map<number, string>(), lv = new Int8Array(n);
  const space = (k: number) => isSpace(c.get(k) ?? g.c[k]!);
  const ch = (k: number) => c.get(k) ?? g.c[k]!;
  const dirOf = (k: number) => g.dir[k]!;
  // across as lines.axes computes it, from the glyph's y as the line reads it (only a level glyph's y ever changes)
  const across = (k: number) => (g.dir[k] === 0 ? y[k]! : g.across[k]!);
  const a0 = (k: number) => g.a0[k]!, a1 = (k: number) => g.a1[k]!;
  const base = (sg: number[]) => median(sg.map(across));
  const size = (sg: number[]) => { const s = sg.filter((k) => !space(k)); return s.length ? median(s.map((k) => g.size[k]!)) : g.size[sg[0]!]!; };
  const levelDir = (k: number) => g.dir[k] === 0;
  const along = (k: number) => (levelDir(k) ? g.x[k]! : g.a0[k]!);   // (a level glyph by its origin)
  // (1) segments: rows split APART em, then where a base stands between script glyphs
  let segs: number[][] = [];
  for (let r = 0; r < rows.n; r++) {
    let cur: number[] = [], end = 0;
    for (const k of rows.order.subarray(rows.start[r]!, rows.start[r + 1]!)) {
      if (cur.length && a0(k) - end > APART * g.size[k]!) { segs.push(cur); cur = []; }
      cur.push(k);
      end = cur.length === 1 ? a1(k) : Math.max(end, a1(k));
    }
    if (cur.length) segs.push(cur);
  }
  segs = runsOn(betweenBases(segs));
  segs = raisedPoints(segs);
  segs = looseBrackets(segs);
  segs = looseOperators(segs);
  // (2) the script relation: candidates by baseline, in segment order
  const printedOf = (sg: number[]) => { const p = sg.filter((k) => !space(k)); return p.length ? p : sg; };   // (its reach: its printed
                                                      //  glyphs', not spaces set after a script running into the next column)
  const info = segs.map((sg) => ({ b: base(sg), sz: size(sg), a0: a0(printedOf(sg)[0]!), a1: Math.max(...printedOf(sg).map(a1)), d: dirOf(sg[0]!),
    ink: Math.min(...printedOf(sg).map((k) => g.color[k]!)), ok: sg.some((k) => isAlnum(ch(k)) || BULLETS.includes(ch(k))), worded: pySplit(sg.map(ch).join("")).filter((w) => [...w].some(isAlnum)).length >= WORDS,   // (a sign no word: a typed "n + 1")
    text: printedOf(sg).map(ch).join(""), printed: printedOf(sg).length }));
  const maxSize = Math.max(0, ...info.map((s) => s.sz)) / SCRIPT_SIZE, reach = Math.max(SUP[1], SUB[1]) * maxSize;
  const byBase = new SortedIndex(Float64Array.from(info, (s) => s.b));
  const home = new Map<number, [number, number, number]>();
  info.forEach((s, i) => {
    if (segs[i]!.every(space) || CLOSING.test(s.text)) return;   // (spaces alone print nothing to raise or lower: never a script, set
                                                      //  between a line's letters, N5 Chemistry 2017 MS Q11's "7 , t h e"; nor do
                                                      //  a bracket or stop closing what a larger letter ends: N5 Mathematics 2018 Q12's "x)")
    let best: [number, number, number, number, boolean] | null = null;   // ([segment, level, up, how near, it follows a base there])
    for (const j of [...byBase.range(s.b - reach, s.b + reach)].sort((p, q) => p - q)) {
      const t = info[j]!;
      if (j === i || t.d !== s.d || !t.ok || t.ink !== s.ink) continue;   // (an examiner's red wavy line under a formula, in small glyphs: 2017 Higher's
                                                      //  "/\/\/\"; a segment's ink its darkest: old Higher Physics 2013's black "resultant" in red brackets)
      const up = t.b - s.b;
      if (s.sz > SCRIPT_SIZE * t.sz) {
        const l = asLarge(i, j, up);
        if (l && (!best || !best[4] || Math.abs(up) < Math.abs(best[2]))) best = [j, l, up, 0, true];
        continue;
      }
      if (s.worded && s.sz < WORDED * t.sz) continue;
      if (/\p{L}/u.test(s.text) && RTL.test(s.text) !== RTL.test(t.text)) continue;   // (letters by words in another script: Higher
                                                      //  Urdu 2024 scheme Q12's English cell by its Nastaliq)
      if (noBase(s, t, up)) continue;
      const l = SUP[0] * t.sz <= up && up <= SUP[1] * t.sz ? 1 : SUB[0] * t.sz <= -up && -up <= SUB[1] * t.sz ? -1 : 0;
      if (!l || s.a0 > t.a1 + NEAR * t.sz || s.a1 < t.a0 - NEAR * t.sz) continue;
      if (!s.worded && WORD.test(s.text) && s.sz >= WORD_TEXT * t.sz) continue;   // (a line of text by a fraction's numerator, no script of it: Mechanics 2025 scheme Q6's
                                                      //  "find … and", 11 pt 0.55 em under a 12.6 pt dy, taking the line's baseline to the numerators)
      const touching = segs[j]!.filter((h) => !space(h) && (Math.abs(s.a0 - a1(h)) <= NEAR * t.sz || Math.abs(s.a1 - a0(h)) <= NEAR * t.sz
        || (s.a0 < a1(h) && s.a1 > a0(h))));
      if (!touching.length) continue;
      const gap = (h: number) => Math.max(0, s.a0 - a1(h), a0(h) - s.a1);
      let nearest = touching[0]!;
      for (const h of touching) if (gap(h) < gap(nearest)) nearest = h;
      const follows = touching.some((h) => starts(s.a0 - a1(h), g.size[h]!) && (BASES.test(ch(h)) || BULLETS.includes(ch(h))));   // (what it follows before what it stands before: AH 2023
      if (s.sz > SCRIPT_SIZE * g.size[nearest]! || (TICKS.includes(ch(nearest)) && !follows) || (l < 0 && BULLETS.includes(ch(nearest)))) continue;   // (and a step's bullet takes a number, no subscript: old Higher 2012 scheme Q21's limit by its •¹⁰)   // (an examiner's tick over a power carries no script of
                                                      //  its own: old Higher Mathematics 2012 MS's "3x²", its 2 read as the ✓'s subscript, lost to the formula; a number after its bullet, the tick beside it, is the bullet's: Higher 2016 scheme Q8's ●⁴✓)
      const near = Math.min(...touching.map(gap));
      if (best?.[4] && !follows) continue;                                                                                          //  scheme Q7's e⁵ˣ, no script of the comma on the text's baseline; 2019 Higher scheme Q12's •³ of "−1")
      const tie = best ? Math.abs(Math.abs(up) - Math.abs(best[2])) <= TIE * t.sz : false;
      if (!best || (follows && !best[4]) || (Math.abs(up) < Math.abs(best[2]) && !tie) || (tie && near < best[3])) best = [j, l, up, near, follows];
    }
    if (best) {
      const t = info[best[0]]!, beside = s.a1 <= t.a0 + 1 || s.a0 >= t.a1 - 1;   // (over or under it along, a mock-up's "Crete" over "25°C": no text beside it)
      const level = s.worded || (beside && WORD.test(s.text) && s.sz >= WORD_SIZE * t.sz && Math.abs(best[2]) <= LEVEL * t.sz) ? 0 : best[1];
      home.set(i, [best[0], level, best[2]]);
      if (TRACING) trace("lines.script", [glyphSubject(pg, segs[i]![0]!), glyphSubject(pg, segs[best[0]]![0]!)], { up: best[2], level });
    }
  });
  // (3) chains: each segment's root is its line; levels summed along the chain
  const root = (i: number) => { const seen = new Set<number>(); while (home.has(i) && !seen.has(i)) { seen.add(i); i = home.get(i)![0]; } return i; };
  const lines = new Map<number, number[]>();
  segs.forEach((sg, i) => {
    const r = root(i);
    if (r !== i) {
      let l = 0;
      for (let k = i; k !== r; k = home.get(k)![0]) l += home.get(k)![1];
      for (const k of sg) lv[k] = l;
    }
    const list = lines.get(r);
    if (list) list.push(...sg); else lines.set(r, [...sg]);
  });
  const keyed = [...lines.values()].map((ids, i) => {
    const sorted = ids.map((k, p) => ({ k, p })).sort((a, b) => along(a.k) - along(b.k) || a.p - b.p).map((e) => e.k);
    const zero = sorted.filter((k) => lv[k] === 0);
    return { ids: sorted, i, top: Math.min(...(zero.length ? zero : sorted).map((k) => g.box[4 * k + 1]!)), left: Math.min(...sorted.map((k) => g.box[4 * k]!)) };
  }).sort((a, b) => a.top - b.top || a.left - b.left || a.i - b.i);
  const out: Lines = { n: keyed.length, order: new Int32Array(keyed.reduce((s, l) => s + l.ids.length, 0)), start: new Int32Array(keyed.length + 1),
    line: new Int32Array(n).fill(-1), lv, y, c, baseline: new Float64Array(keyed.length) };
  let at = 0;
  keyed.forEach((l, li) => {
    out.start[li] = at;
    for (const k of l.ids) { out.order[at++] = k; out.line[k] = li; }
    const zero = l.ids.filter((k) => lv[k] === 0);
    out.baseline[li] = base(zero.length ? zero : l.ids);
  });
  out.start[keyed.length] = at;
  return out;

  /** the level of segment i against segment j where it is a script set as large as its base: a few letters or digits, on a line of their
   *  own, starting at a letter, digit or closing bracket of j as a script does, or a letter ending at one of j's (a nuclide's), raised or
   *  lowered no further than a script (MathType's objects scaled, Word's typed powers: 2022 Higher scheme Q10's (600 − 210)ᵏ, its k at 13 pt
   *  over digits at 11.9; 2019 Higher Physics scheme Q11's θ_c; old AH Physics 2013's 10⁵; 2023 AH scheme Q10's e^{5x²}, on a script) */
  function asLarge(i: number, j: number, up: number): number {
    const s = info[i]!;
    if (s.printed > PRESCRIPT || !LARGE.test(s.text) || (up < 0 && WORD.test(s.text))) return 0;   // (a word under what it follows is text: its "and")
    const on = segs[j]!.filter((h) => !space(h));
    const after = on.find((h) => BASES.test(ch(h)) && starts(s.a0 - a1(h), g.size[h]!));
    const before = s.printed === 1 && /^\p{L}$/u.test(s.text) ? on.find((h) => /^\p{L}$/u.test(ch(h)) && Math.abs(a0(h) - s.a1) <= STARTS[0] * g.size[h]!) : undefined;
    const h = after ?? before;
    if (h === undefined || s.sz > AS_LARGE * g.size[h]!) return 0;
    const em = g.size[h]!;
    const stacked = info.some((o, m) => m !== j && m !== i && o.d === s.d && (o.b - s.b) * up < 0 && Math.abs(o.b - s.b) <= SUP[1] * em
      && segs[m]!.some((q) => !space(q) && starts(s.a0 - a1(q), g.size[q]!)));   // (what follows two glyphs one over the other stands on its own line: the x of ½x, after a fraction's parts)
    if (stacked) return 0;
    const l = RISE_LARGE * em <= up && up <= SUP[1] * em ? 1 : RISE_LARGE * em <= -up && -up <= DROP_LARGE * em ? -1 : 0;
    return l && staircase(i, j, h, em) ? 0 : l;
  }

  /** segment i and glyph h of segment j two steps of a staircase of labels: the two and a third, as large, a few letters
   *  or digits each and no sign, the third starting within NEAR of the pair's end or ending within it of its start, stepped
   *  on the same way RISE_LARGE or more and STEP_LIKE times the pair's step at most (a script's text goes back to its
   *  base's level, or ends: a codon wheel's letters round its ring, Higher Biology 2020 Q5, steps 0.46 to 1.17 em; a
   *  fraction's other part is further off, or a formula's line with its signs, Higher Mathematics 2017 MS Q17's x − x²/2) */
  function staircase(i: number, j: number, h: number, em: number): boolean {
    const s = info[i]!, t = info[j]!, first = s.a0 < a0(h), label = (o: (typeof info)[number]) => o.printed <= PRESCRIPT && LABEL.test(o.text);
    if (!label(s) || !label(t)) return false;
    const [x0, b0, x1, b1] = first ? [s.a0, s.b, a1(h), t.b] : [a0(h), t.b, s.a1, s.b], step = b1 - b0;
    const like = (d: number) => d * step > 0 && RISE_LARGE * em <= Math.abs(d) && Math.abs(d) <= STEP_LIKE * Math.abs(step);
    return info.some((o, m) => m !== i && m !== j && o.d === s.d && label(o) && o.sz > SCRIPT_SIZE * em && o.sz <= AS_LARGE * em
      && ((o.a0 >= x1 - STARTS[0] * em && o.a0 - x1 <= NEAR * em && like(o.b - b1)) || (o.a1 <= x0 + STARTS[0] * em && x0 - o.a1 <= NEAR * em && like(b0 - o.b))));
  }

  /** a segment of scripts split where a larger letter or digit stands between two of them */
  function betweenBases(list: number[][]): number[][] {
    const big = list.flat().filter((k) => isAlnum(ch(k)) || BULLETS.includes(ch(k))).map((k, p) => ({ k, p })).sort((a, b) => a0(a.k) - a0(b.k) || a.p - b.p).map((e) => e.k);   // (a step's bullet bases
                                                      //  its number: AH 2022 P2 Q10 scheme's "•¹, •², •⁸", three numbers on one baseline, no phrase of three words)
    const starts = big.map(a0);
    const lower = (v: number) => { let lo = 0, hi = starts.length; while (lo < hi) { const m = (lo + hi) >> 1; if (starts[m]! < v) lo = m + 1; else hi = m; } return lo; };
    const result: number[][] = [];
    for (const sg of list) {
      const sz = Math.max(...sg.map((k) => g.size[k]!)), cut = [0], yb = base(sg), d = dirOf(sg[0]!);   // (sz: what the gap is measured by; a base is larger than
                                                      //  the two it stands between: 2022 AH scheme Q5's x² and x³, the ³ set as large as the x under it)
      const scripted = (h: number) => (SUP[0] * g.size[h]! <= across(h) - yb && across(h) - yb <= SUP[1] * g.size[h]!)
        || (SUB[0] * g.size[h]! <= yb - across(h) && yb - across(h) <= SUB[1] * g.size[h]!);
      for (let k = 1; k < sg.length; k++) {
        const e1 = a1(sg[k - 1]!), b0 = a0(sg[k]!);
        if (b0 - e1 < 0.3 * sz) continue;
        const from = lower(e1 - 0.5), to = lower(b0);
        for (let q = from; q < to; q++) {
          const h = big[q]!;
          if (SCRIPT_SIZE * g.size[h]! > Math.min(g.size[sg[k - 1]!]!, g.size[sg[k]!]!) && dirOf(h) === d && a1(h) <= b0 + Math.max(0.5, 0.1 * g.size[h]!) && scripted(h)) {
            cut.push(k);
            if (TRACING) trace("lines.between-bases", [glyphSubject(pg, sg[k]!), glyphSubject(pg, h)]);
            break;
          }
        }
      }
      cut.forEach((a, q) => result.push(sg.slice(a, cut[q + 1] ?? sg.length)));
    }
    return result;
  }

  /** a point between two digits of another segment as large as it, or a few glyphs with a sign that fit a gap in it, their baseline a little off its, run through
   *  it, the point with what follows it: one row (Word's "−0·2t" exponent, its ·t in Cambria Math 0.6 pt over its digits, 2018 Mechanics scheme Q15; Symbol's "=" a
   *  point under a diagram's y = x³, 2016 Mechanics Q11; Word's x ≥ 0 in its sentence, 2023 Higher Q6; a food chain's ➝, old AH Biology 2010 Q15). No other run: two
   *  objects overprinted, a stray stop in a word, the line's spaces (revised AH Biology 2014 Q1's "10·0" and "10.0", old AH 2011 Q14's "w.hen", old AH 2013 Q11's "and") */
  function runsOn(list: number[][]): number[][] {
    const gone = new Set<number>();
    list.forEach((sg, i) => {
      const first = sg[0]!, em = g.size[first]!, point = POINTS.includes(ch(first)), end = point ? first : sg[sg.length - 1]!;
      if (gone.has(i) || !(point || sg.some((q) => SIGN.test(ch(q)))) || !levelDir(first) || sg.length > PRESCRIPT) return;
      const on = (q: number) => (!point || isDigit(ch(q))) && Math.abs(g.size[q]! - em) < 0.1 * em;
      const beside = (gap: number) => (point ? Math.abs(gap) <= POINT_NEAR * em : -FITS * em <= gap && gap <= NEAR * em);
      const j = list.findIndex((o, m) => {
        if (m === i || gone.has(m) || dirOf(o[0]!) !== dirOf(first)) return false;
        const off = Math.abs(base(o) - across(first));
        return off > BASELINE && off <= RUN_OFF * em && g.color[o[0]!] === g.color[first] && o.some((q) => on(q) && beside(a0(first) - a1(q))) && o.some((q) => on(q) && beside(a0(q) - a1(end)));
      });
      if (j < 0) return;
      list[j]!.push(...sg);
      sortAlong(list[j]!);
      gone.add(i);
    });
    return list.filter((_, i) => !gone.has(i));
  }

  /** a full stop on a raised baseline between two digits of another segment is its decimal point "·", on its baseline */
  function raisedPoints(list: number[][]): number[][] {
    list.forEach((sg, k) => {
      if (!sg.length || sg.some((q) => ch(q) !== ".")) return;
      for (const d of [...sg]) {
        const e0 = a0(d), e1 = a1(d);
        for (let j = 0; j < list.length; j++) {
          const other = list[j]!;
          if (j === k || other.length < 2 || dirOf(other[0]!) !== dirOf(d) || other.every((q) => ch(q) === ".")) continue;
          const up = base(other) - across(d);
          if (!(RAISED[0] * g.size[d]! <= up && up <= RAISED[1] * g.size[d]!)) continue;
          const left = other.some((q) => isDigit(ch(q)) && Math.abs(a1(q) - e0) <= 0.2 * g.size[d]!);
          const right = other.some((q) => isDigit(ch(q)) && Math.abs(a0(q) - e1) <= 0.2 * g.size[d]!);
          if (left && right) {
            if (TRACING) trace("lines.raised-point", [glyphSubject(pg, d)], { up });
            c.set(d, "·");
            if (levelDir(d)) y[d] = roundEven(base(other), 2);
            other.push(d);
            sortAlong(other);
            sg.splice(sg.indexOf(d), 1);
            break;
          }
        }
      }
    });
    return list.filter((sg) => sg.length);
  }

  /** brackets alone on a baseline of their own belong to the segment they stand against, on its baseline; a single glyph only if they hold it (old AH 2008
   *  scheme Q8's (x²)^{10−r}, its x 0.7 pt under its brackets: left a row of their own they are no base for the power) */
  function looseBrackets(list: number[][]): number[][] {
    const moved = new Set<number>();
    list.forEach((sg, k) => {
      if (!sg.length || sg.some((q) => !"()[]{}".includes(ch(q)))) return;
      const against = (b: number, other: number[]) => Math.abs(base(other) - across(b)) <= BRACKET_DRIFT * g.size[b]!
        && other.some((q) => Math.abs(a0(q) - a1(b)) <= NEAR * g.size[b]! || Math.abs(a1(q) - a0(b)) <= NEAR * g.size[b]!);
      const holds = (other: number[]) => a0(sg[0]!) <= a0(other[0]!) && a1(other[other.length - 1]!) <= a1(sg[sg.length - 1]!);
      for (let j = 0; j < list.length; j++) {
        const other = list[j]!;
        if (j === k || moved.has(j) || !other.length || dirOf(other[0]!) !== dirOf(sg[0]!) || (other.length < 2 && !holds(other)) || !sg.every((b) => against(b, other))) continue;
        // (each bracket's y from the baseline with the ones before it in)
        if (TRACING) trace("lines.loose-bracket", sg.map((b) => glyphSubject(pg, b)));
        for (const b of sg) { if (levelDir(b)) y[b] = roundEven(base(other), 2); other.push(b); }
        sortAlong(other);
        moved.add(k);
        break;
      }
    });
    return list.filter((_, k) => !moved.has(k));
  }

  /** a big operator on a baseline of its own, larger and lower than a segment beside it, belongs to that segment */
  function looseOperators(list: number[][]): number[][] {
    const beside = (op: number, q: number) => Math.abs(a0(q) - a1(op)) <= NEAR * g.size[op]! || Math.abs(a1(q) - a0(op)) <= NEAR * g.size[op]!;
    const against = (op: number, other: number[]) => {
      const drop = across(op) - base(other);
      return g.size[op]! >= BIG * size(other) && DROP[0] * g.size[op]! <= drop && drop <= DROP[1] * g.size[op]!
        && other.some((q) => !space(q) && beside(op, q));
    };
    list.forEach((sg, k) => {
      for (const op of sg.filter((q) => BIG_OPS.includes(ch(q)))) {
        if (sg.some((q) => !BIG_OPS.includes(ch(q)) && !space(q) && beside(op, q))) continue;
        const homes = list.filter((other, j) => j !== k && other.length && dirOf(other[0]!) === dirOf(op) && other.some((q) => isAlnum(ch(q))) && against(op, other));
        if (!homes.length) continue;
        let other = homes[0]!;
        for (const h of homes) if (Math.abs(across(op) - base(h)) < Math.abs(across(op) - base(other))) other = h;
        if (TRACING) trace("lines.loose-operator", [glyphSubject(pg, op)]);
        if (levelDir(op)) y[op] = roundEven(base(other), 2);
        other.push(op);
        sortAlong(other);
        sg.splice(sg.indexOf(op), 1);
      }
    });
    return list.filter((sg) => sg.length);
  }

  function sortAlong(list: number[]): void {
    const sorted = list.map((k, p) => ({ k, p })).sort((a, b) => along(a.k) - along(b.k) || a.p - b.p);
    sorted.forEach((e, i) => { list[i] = e.k; });
  }
}
