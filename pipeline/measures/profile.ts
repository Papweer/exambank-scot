// A document's measured typography (docs/converter/1_reading.md, "Profile"), so no later stage carries
// a fixed size or gap: the body face and size, the marks and totals columns per page parity (left and right pages can
// sit 28 pt apart), and the faces it prints code in (the code faces; and a course's older code face where it prints the
// most code, at the size it prints it: Times in Computing Science 2014-2017, codeSize). The question-number edge is the
// index's.
//   profile(doc) -> Profile

import { isAlpha, isSpace } from "../core/chars.ts";
import { roundEven } from "../core/geom.ts";
import { clusters as grouped, median } from "../core/stats.ts";
import { familyOf, type Family } from "../pdf/faces.ts";
import type { DocModel } from "../pdf/page.ts";
import { boxOf } from "../core/geom.ts";
import { metrics } from "../core/site.ts";
import { textOf, wordsOf } from "../text/rows.ts";

export const ALONE = 1.5;           // em: a mark stands at least this far from the text before it on its row
export const OLD_CODE_MIN = 200;    // letters: a course's older code face prints a document's code where it prints this
                                    // many at one size, more than the code faces do (Higher 2017's listings in Times, a
                                    // few names in Courier); only at that size (AH 2017's mock web form in Times 15 pt
                                    // is no code, nor N5 2017-19's mock pages in Times 9-12 pt beside their listings)
const DIGITS = /^\p{Nd}{1,2}$/u, TOTAL = /^\(\p{Nd}{1,2}\)$/u;
const MS_NUMBER = /^\(?\p{Nd}{1,2}\)?\s*[•●+]?$/u;   // a scheme's margin number: "2", "(6)", "2•", "3+"

export type Parity = 0 | 1;
export interface Profile {
  body: { font: string | null; family: Family | null; size: number | null };   // the most common (font, size) of letters
  marks: Partial<Record<Parity, number>>;                   // per page parity: the marks column's right edge
  totals: Partial<Record<Parity, number>>;                  // ... the totals column's
  code: Family[]; codeSize: Partial<Record<Family, number>>;
}

/** the right edge most candidates share: the median of the biggest 2 pt cluster (the first of the biggest) */
/** whether a document's text holds one step along a line: InDesign sets a line's pairs on the font's own advances and kerning
 *  past that line's one tracking, Word places each glyph itself, so its pairs scatter. A house-named body Word set is no
 *  house paper (AH and N5 Classical Studies' and N5 Geography's 2025 schemes): it is re-set like any other scheme. Across
 *  every house-face document the share of pairs within HELD of their line's commonest step is 0.30 for Word, 0.94 or more
 *  for all the rest, the metadata silent on a quarter of them */
function placedByFont(doc: DocModel, font: string): boolean {
  const m = metrics("Regular"), named = doc.fonts.map((f) => f.name === font);
  let held = 0, all = 0;
  for (let p = 0; p < doc.pages && all < ENOUGH; p++) {
    const g = doc.page(p).glyphs, lines = new Map<number, number[]>();
    for (let a = 0; a + 1 < g.n; a++) {
      const b = a + 1, c = g.c[a]!, n = g.c[b]!, s = g.size[a]!;
      if (!named[g.font[a]!] || !named[g.font[b]!] || g.dir[a] || g.dir[b] || !s || g.y[a] !== g.y[b] || g.size[b] !== s || isSpace(c) || isSpace(n) || !(c in m.adv)) continue;
      const step = Math.round(((g.x[b]! - g.x[a]!) / s - (m.adv[c]! + (m.kern[c + n] ?? 0)) / m.upem) * 1000), at = lines.get(g.y[a]!);
      if (at) at.push(step); else lines.set(g.y[a]!, [step]);
    }
    for (const steps of lines.values()) {
      if (steps.length < LINE_STEPS) continue;
      const n = new Map<number, number>();
      for (const v of steps) n.set(v, (n.get(v) ?? 0) + 1);
      const top = [...n].reduce((x, y) => (y[1] > x[1] ? y : x))[0];
      held += steps.filter((v) => Math.abs(v - top) <= HELD).length; all += steps.length;
    }
  }
  return all < ENOUGH / 10 || held >= STEADY * all;
}
const ENOUGH = 2000, LINE_STEPS = 8, HELD = 2, STEADY = 0.7;   // (pairs a document; a line; thousandths of an em; of them)

export function clusterEdge(xs: readonly number[]): number | null {
  if (!xs.length) return null;
  const s = [...xs].sort((a, b) => a - b);
  let best = [0, 0], j = 0;
  for (let i = 0; i < s.length; i++) {
    if (j < i) j = i;
    while (j < s.length && s[j]! - s[i]! <= 2.0) j++;
    if (j - i > best[1]! - best[0]!) best = [i, j];
  }
  return roundEven(median(s.slice(best[0], best[1])), 2);
}

/** [median, count] of the 2 pt clusters of right edges, left to right */
function clusters(xs: readonly number[], tol = 2.0): [number, number][] {
  return grouped(xs, tol).map((c) => [roundEven(median(c), 2), c.length]);
}

export function profile(doc: DocModel): Profile {
  const paper = doc.course.parse(doc.source).kind === "paper";
  const names = [...new Set(doc.fonts.map((f) => f.name))], nameOf = Int32Array.from(doc.fonts, (f) => names.indexOf(f.name));
  const faces: { font: string; size: number; n: number }[] = [];   // (in the order first seen, as Python's Counter)
  const bySize = names.map(() => new Map<number, { font: string; size: number; n: number }>());
  const marks: [number[], number[]] = [[], []], totals: [number[], number[]] = [[], []], edges: [number[], number[]] = [[], []];
  for (let p = 0; p < doc.pages; p++) {
    const pg = doc.page(p), g = pg.glyphs, parity = p % 2 as Parity;
    for (let k = 0; k < g.n; k++) {
      if (!isAlpha(g.c[k]!)) continue;
      const at = bySize[nameOf[g.font[k]!]!]!, f = at.get(g.size[k]!);
      if (f) f.n++;
      else { const e = { font: doc.fonts[g.font[k]!]!.name, size: g.size[k]!, n: 1 }; at.set(g.size[k]!, e); faces.push(e); }
    }
    const rows = pg.rows();
    for (let r = 0; r < rows.n; r++) {
      const ws = wordsOf(pg, rows.order.subarray(rows.start[r]!, rows.start[r + 1]!));
      if (!ws.length) continue;
      const last = ws[ws.length - 1]!, t = textOf(pg, last), b = boxOf(g.box, last);
      if (b[0] < pg.w * 0.75) continue;
      if (ws.length > 1 && b[0] - boxOf(g.box, ws[ws.length - 2]!)[2] < ALONE * g.size[last[0]!]!) continue;
      if (!paper) { if (MS_NUMBER.test(t)) edges[parity].push(b[2]); }   // (a scheme's margin columns: marks, totals)
      else if (DIGITS.test(t)) marks[parity].push(b[2]);
      else if (TOTAL.test(t)) totals[parity].push(b[2]);
    }
  }
  let body: { font: string; size: number; n: number } | null = null;   // (the first seen of the most common)
  for (const f of faces) if (!body || f.n > body.n) body = f;
  if (!paper) {                                  // schemes set out without rules (old, revised): the inner margin's
    for (const p of [0, 1] as const) {           // marks, the outer margin's totals
      const cols = clusters(edges[p]).filter((c) => c[1] >= 5);
      if (!cols.length) continue;
      marks[p] = Array(3).fill(cols[0]![0]);
      if (cols.length > 1) totals[p] = Array(2).fill(cols[cols.length - 1]![0]);
    }
  }
  const families = new Map<string, Family>();
  for (const f of faces) families.set(f.font, familyOf(f.font));
  const code: Family[] = [...new Set(families.values())].filter((f) => f === "code"), codeSize: Partial<Record<Family, number>> = {};
  const older = new Set((doc.course.config.code_faces ?? []).map(familyOf));   // (course.json names a face: "times")
  if (older.size) {
    const old = new Map<string, { family: Family; size: number; n: number }>();
    let inCode = 0;
    for (const f of faces) {
      const fam = families.get(f.font)!;
      if (fam === "code") inCode += f.n;
      if (!older.has(fam)) continue;
      const size = roundEven(f.size, 1), key = `${fam}\u0000${size}`, o = old.get(key);
      if (o) o.n += f.n; else old.set(key, { family: fam, size, n: f.n });
    }
    let top: { family: Family; size: number; n: number } | null = null;
    for (const o of old.values()) if (!top || o.n > top.n) top = o;
    if (top && top.n >= OLD_CODE_MIN && top.n > inCode) { code.push(top.family); codeSize[top.family] = top.size; }
  }
  const edge = (lists: [number[], number[]], least: number) => {
    const out: Partial<Record<Parity, number>> = {};
    for (const p of [0, 1] as const) if (lists[p].length >= least) out[p] = clusterEdge(lists[p])!;
    return out;
  };
  const family = body ? familyOf(body.font) : null;
  return { body: { font: body?.font ?? null, family: family === "house" && !placedByFont(doc, body!.font) ? "sans" : family, size: body?.size ?? null },
    marks: edge(marks, 3), totals: edge(totals, 2), code, codeSize };
}
