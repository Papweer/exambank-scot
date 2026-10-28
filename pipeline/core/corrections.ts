// The course's corrections (courses/<course>/corrections.json): one-off differences of one paper the site corrects,
// each with what the site does about it, written by hand after a check found it. Only a one-off with no good general
// handling goes here (the user, 2026-10-23): never a pattern of the papers (a tracked paragraph, a raised full stop,
// a figure's labels set on another kerning) and never a converter weakness, which are fixed where they are made; and a
// difference of spacing only where leaving it makes something visibly wrong (the user: spacing the site does not
// follow that runs into nothing is left as the site sets it, and flagged by the spacing check and the comparison).
//   ofQuestion(course, id) -> the question's corrections
//   pinned(pg, c) -> the glyphs a correction names (its text along one line from its first glyph's origin), or null
//   trackedGlyphs(course, id, doc, page, pg) -> the glyphs of a page the question's track corrections set, with their tracking
//   uprightGlyphs(course, id, doc, page, pg) -> the glyphs of a page the question's upright corrections set upright
// An entry names its question, document, page, printed text and the first glyph's origin (within PIN pt): it matches
// those glyphs and nothing else, so it cannot reach another paper or course; one that matches nothing is a failure
// of its question's export (stale: the paper or the reading changed). What it does:
//   show: the text to read in place of the printed one (a misprint: N5 GC 2024 Q4's scheme labels (c)(iv) "(vi)");
//   track: a word printed closer than sqa-font sets it, which set so runs into a line or a drawing (N5 GC 2016 Q4's
//     "122", its dimension line), given that tracking (thousandths of an em, a run of its own);
//   upright: a glyph read turned that prints upright, set upright where its ink prints (AH Biology 2016 Q9's "2"s and
//     "D", a vertical-writing font's turned forms turned back by their matrix: ).

import fs from "node:fs";
import path from "node:path";
import { isSpace } from "./chars.ts";
import type { Course } from "./course.ts";
import { readJson } from "./json.ts";
import type { PageModel } from "../pdf/page.ts";

export interface Correction {
  q: string; doc: string; page: number; text: string; at: [number, number];
  show?: string; track?: number; upright?: true;
  why: string;
}
export const PIN = 1.0;             // pt: the first glyph's origin within this of the entry's

const files = new Map<string, Correction[]>();

function all(course: Course): Correction[] {
  let got = files.get(course.id);
  if (!got) {
    const file = path.join(course.dir, "corrections.json");
    got = fs.existsSync(file) ? readJson<{ corrections: Correction[] }>(file).corrections : [];
    files.set(course.id, got);
  }
  return got;
}

export function ofQuestion(course: Course, id: string): Correction[] {
  return all(course).filter((c) => c.q === id);
}

/** the glyphs, in their line's order, that spell the correction's text (spaces aside) from the glyph at its origin */
export function pinned(pg: PageModel, c: Correction): number[] | null {
  const g = pg.glyphs, ln = pg.lines(), want = [...c.text].filter((x) => !isSpace(x));
  for (let l = 0; l < ln.n; l++) {
    const ids = Array.from(ln.order.subarray(ln.start[l]!, ln.start[l + 1]!)).filter((k) => !isSpace(ln.c.get(k) ?? g.c[k]!));
    const i = ids.findIndex((k) => Math.abs(g.x[k]! - c.at[0]) <= PIN && Math.abs(g.y[k]! - c.at[1]) <= PIN);
    if (i < 0) continue;
    const run = ids.slice(i, i + want.length);
    if (run.length === want.length && run.every((k, j) => (ln.c.get(k) ?? g.c[k]!) === want[j])) return run;
  }
  return null;
}

export function trackedGlyphs(course: Course, id: string, doc: string, page: number, pg: PageModel): Map<number, number> {
  const out = new Map<number, number>();
  for (const c of ofQuestion(course, id)) if (c.track !== undefined && c.doc === doc && c.page === page) for (const k of pinned(pg, c) ?? []) out.set(k, c.track);
  return out;
}

export function uprightGlyphs(course: Course, id: string, doc: string, page: number, pg: PageModel): Set<number> {
  const out = new Set<number>();
  for (const c of ofQuestion(course, id)) if (c.upright && c.doc === doc && c.page === page) for (const k of pinned(pg, c) ?? []) out.add(k);
  return out;
}
