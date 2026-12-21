// The lines a question names in its passage (docs/converter/2_index.md, "Line references"): "Read lines 6–23", a
// part's own "(a) By referring to lines 6—15"; the passage prints every fifth line's number in its margin.
//   numbered(ix, regions) -> each passage's runs of lines, numbered from those printed
//   readLines(...) -> each question's references (none for a question left out as removed), the regions of its
//     passage they cover, and those its passage does not number or counts wrong between two printed numbers

import { midY } from "../core/geom.ts";
import { linesOf, wordsIn, type IxDoc, type IxWord } from "./doc.ts";
import type { QuestionParts } from "./parts.ts";
import type { Question, Region } from "./questions.ts";
import type { Sheet } from "./supplements.ts";

interface Line { page: number; box: [number, number, number, number]; text: string; n: number | null }
interface Run { lines: Line[]; lead: string; head: string; doubt: [number, number][] }   // (lead: the words between the run before
                                                    // and its first number; head: every word printed over its first line, from
                                                    // the run before's last number, furniture too, a booklet's headings repeated at its
                                                    // pages' tops; doubt: printed numbers its lines between do not count up to)
export interface LineRef { from?: number; to?: number; part?: string; sheet?: string; regions: Region[] }

const REF = /\blines?\s+(\p{Nd}+)(?:\s*[—–−-]\s*(\p{Nd}+))?/giu;
const ASKED = /\battempt\s+questions?\s+(\p{Nd}+)(?:\s+to\s+(\p{Nd}+))?/iu;   // (a passage's lead naming the questions on it:
                                                    // "Read the passage below and attempt questions 1 to 8")
const NAMED = /\b(Poem|Extract|Letter)s?\s+(\p{Nd}+)\b/gu, OF_NAMED = /^\s*(?:\([^)]*\)\s*)?of\s+(Poem|Extract|Letter)\s+(\p{Nd}+)\b/u;   // (a
                                                    // booklet's texts, each numbering its lines afresh: Latin's "Refer to Poem 6,
                                                    // lines 15−19", "lines 19–22 of Letter 2")
const NAMED_LIST = /\b(Poem|Extract|Letter)s\s+(\p{Nd}+)\s+and\s+(\p{Nd}+)\b/giu;
const NAMED_RANGE = /\b(Poem|Extract|Letter)s\s+(\p{Nd}+)\s*(?:[—–−-]|to)\s*(\p{Nd}+)\b/giu;
const WHOLE_NAMED = /\b(?:the\s+)?whole\s+of\s+(Poem|Extract|Letter)\s+(\p{Nd}+)\b/giu;
const SECTION_HEAD = /^(Poem|Extract|Letter)\s+(\p{Nd}+)(?:\s*=\s*.*)?$/iu;
const SECTION_END = /^\[?\s*END\s+OF\b/iu;
const FOOTER_NUM = /^page\s+\d+$/iu;
const GUTTER = 3;                                   // pt: a margin number ends this far left of the text at least
const PAD = 2;                                      // pt: a highlight's margin round its lines' ink

/** the lines in the regions in reading order, a run per printed numbering (each starting again from its first): a line
 *  numbered from the number above it, and those over a run's first number back from it. A break between scenes ("* * *")
 *  is no line; the lines a brace joins are one
 *  (two speakers "together"); a number in the margin alone on its line is the nearest line's */
export function numbered(ix: IxDoc, regions: readonly Region[]): Run[] {
  const read: { page: number; words: IxWord[] }[] = [];
  for (const r of regions) {
    const pg = ix.page(r.page), ls = linesOf({ ...pg, words: wordsIn(pg, r.rect) }).map((l) => l.words);
    for (const b of ls.filter((l) => l.length === 1 && /^[{}]$/.test(l[0]!.text))) {
      const by = ls.filter((l) => l !== b && l.some((w) => midY(w.box) >= b[0]!.box[1] && midY(w.box) <= b[0]!.box[3]));
      for (const l of by.slice(0, -1)) { by.at(-1)!.push(...l); l.length = 0; }
      b.length = 0;
    }
    for (const l of ls) if (l.some((w) => !/^[*⁂]+$/.test(w.text))) read.push({ page: r.page, words: l.sort((a, b) => a.box[0] - b.box[0]) });
  }
  const lefts = new Map<number, number>();
  for (const { words } of read) lefts.set(Math.round(words[0]!.box[0]), (lefts.get(Math.round(words[0]!.box[0])) ?? 0) + 1);
  const left = [...lefts].sort((a, b) => b[1] - a[1])[0]?.[0] ?? 0;   // (where most lines start: the text's edge)
  const margin = (w: IxWord) => /^\p{Nd}+$/u.test(w.text) && w.box[2] < left - GUTTER;
  for (const l of read) if (l.words.length === 1 && /^\p{Nd}+$/u.test(l.words[0]!.text) && !margin(l.words[0]!)) l.words = [];   // (a poem's section number, no line)
  for (const l of read.filter((l) => l.words.length === 1 && margin(l.words[0]!))) {
    const near = read.filter((o) => o !== l && o.page === l.page && o.words.length && !margin(o.words[0]!))
      .sort((a, b) => Math.abs(midY(a.words[0]!.box) - midY(l.words[0]!.box)) - Math.abs(midY(b.words[0]!.box) - midY(l.words[0]!.box)))[0];
    if (near) { near.words.unshift(...l.words); l.words = []; }
  }
  const all: Line[] = read.filter((l) => l.words.length).map(({ page, words }) => {
    const box = (i: number) => words.reduce((v, x) => i < 2 ? Math.min(v, x.box[i]!) : Math.max(v, x.box[i]!), i < 2 ? Infinity : -Infinity);
    return { page, box: [box(0), box(1), box(2), box(3)], text: words.map((w) => w.text).join(" "), n: words.length > 1 && margin(words[0]!) ? Number(words[0]!.text) : null };
  });
  const groups: number[][] = [];                    // (the printed numbers' lines, a group per run)
  for (const [i, l] of all.entries()) {
    if (l.n == null) continue;
    const g = groups.at(-1);
    if (g && l.n > all[g.at(-1)!]!.n!) g.push(i); else groups.push([i]);
  }
  return groups.map((g, k) => {
    const first = all[g[0]!]!.n!, prev = groups[k - 1]?.at(-1) ?? -1, next = groups[k + 1], lines: Line[] = [];
    const end = next ? next[0]! - all[next[0]!]!.n! + 1 : all.length;
    for (let i = Math.max(prev + 1, g[0]! - first + 1); i < end; i++) {
      const a = [...g].reverse().find((j) => j <= i);
      lines.push({ ...all[i]!, n: a == null ? first - (g[0]! - i) : all[a]!.n! + i - a });
    }
    const doubt = g.slice(1).map((j, i) => [g[i]!, j] as const).filter(([a, b]) => b - a !== all[b]!.n! - all[a]!.n!).map(([a, b]): [number, number] => [all[a]!.n!, all[b]!.n!]);
    const top = lines[0], before = prev < 0 ? undefined : all[prev], region = top && regions.find((r) => r.page === top.page);
    const head = top && region ? wordsIn(ix.page(top.page), [region.rect[0], before?.page === top.page ? before.box[3] : 0, region.rect[2], top.box[1]], { all: true }).map((w) => w.text).join(" ") : "";
    return { lines, lead: all.slice(prev + 1, g[0]!).map((l) => l.text).join(" "), head, doubt };
  });
}

/** the regions lines from to to cover: on each page, from the first's top to the last's foot, as wide as the run */
function cover(run: Run, from: number, to: number): Region[] | null {
  const ls = run.lines.filter((l) => l.n! >= from && l.n! <= to);
  if (!ls.some((l) => l.n === from) || !ls.some((l) => l.n === to)) return null;
  const x0 = Math.min(...run.lines.map((l) => l.box[0])) - PAD, x1 = Math.max(...run.lines.map((l) => l.box[2])) + PAD, out: Region[] = [];
  for (const l of ls) {
    const r = out.at(-1);
    if (r?.page === l.page) r.rect[3] = l.box[3] + PAD;
    else out.push({ page: l.page, rect: [x0, l.box[1] - PAD, x1, l.box[3] + PAD] });
  }
  return out;
}

const normName = (kind: string, n: string) => `${kind[0]!.toUpperCase()}${kind.slice(1).toLowerCase()} ${n}`;

/** each Poem/Extract/Letter section on a sheet's pages, from its heading line (even where repeated as page-top
 *  furniture) to the next heading or [END OF ...], including short unnumbered texts */
function sections(ix: IxDoc, pages: readonly Region[]): Map<string, Region[]> {
  const out = new Map<string, Region[]>();
  let cur: { name: string; lines: { page: number; w: number; words: IxWord[] }[] } | null = null;
  const flush = () => {
    if (!cur) return;
    while (cur.lines.length > 1) {
      const last = cur.lines.at(-1)!, t = last.words.map((w) => w.text).join(" ").trim();
      const x0 = Math.min(...last.words.map((w) => w.box[0]));
      if (x0 > last.w * 0.25 && /[A-Z]/.test(t) && !/[a-z]/.test(t)) cur.lines.pop();
      else break;
    }
    const x0 = Math.min(...cur.lines.flatMap((l) => l.words.map((w) => w.box[0]))) - PAD;
    const x1 = Math.max(...cur.lines.flatMap((l) => l.words.map((w) => w.box[2]))) + PAD;
    const rs: Region[] = [];
    for (const l of cur.lines) {
      const y0 = Math.min(...l.words.map((w) => w.box[1])) - PAD, y1 = Math.max(...l.words.map((w) => w.box[3])) + PAD;
      const r = rs.at(-1);
      if (r?.page === l.page) r.rect[3] = Math.max(r.rect[3], y1);
      else rs.push({ page: l.page, rect: [x0, y0, x1, y1] });
    }
    if (!out.has(cur.name)) out.set(cur.name, rs);
    cur = null;
  };
  outer: for (const r of pages) {
    const pg = ix.page(r.page);
    for (const l of linesOf(pg)) {
      const t = l.text.trim();
      if (!t) continue;
      if (SECTION_END.test(t)) { flush(); break outer; }
      if (FOOTER_NUM.test(t) || l.words[0]!.box[1] > pg.bottom - 1) continue;
      const m = SECTION_HEAD.exec(t);
      if (m) {
        flush();
        cur = { name: normName(m[1]!, m[2]!), lines: [{ page: r.page, w: pg.w, words: l.words }] };
      } else if (cur && l.words.some((w) => !w.furn)) {
        cur.lines.push({ page: r.page, w: pg.w, words: l.words });
      }
    }
  }
  flush();
  return out;
}

/** each question's line references, read where printed (its stem, its parts, else its own regions), in the passage it
 *  reads: its own extract (a "case" source) or its sheet's, the run headed by the text it names ("Poem 6", printed after
 *  the reference or last before it), else the run whose lead names the question, else the sheet's only one. A question
 *  naming a Poem/Extract/Letter with no lines on it (or "the whole of" one beside line references for another) highlights
 *  that whole section on its sheet */
export function readLines(ix: IxDoc, supp: IxDoc | null, questions: Question[], parts: ReadonlyMap<string, QuestionParts>, sheets: readonly Sheet[], removed: ReadonlySet<string>): { refs: Map<string, LineRef[]>; problems: string[] } {
  const refs = new Map<string, LineRef[]>(), problems: string[] = [], runs = new Map<string, Run[]>(), sects = new Map<string, Map<string, Region[]>>();
  const words = (doc: IxDoc, rs: readonly Region[]) => rs.map((r) => wordsIn(doc.page(r.page), r.rect).map((w) => w.text).join(" ")).join(" ");
  for (const q of questions) {
    const k = `${q.part}_${q.q}`, got = parts.get(k), at: { part?: string; text: string }[] = [];
    if (removed.has(k)) continue;
    if (got?.parts.length) {
      if (got.stem.length) at.push({ text: words(ix, got.stem) });
      for (const p of got.parts) at.push({ part: p.label, text: words(ix, p.regions) });
    } else at.push({ text: q.text });
    const said = at.map((a) => a.text).join(" ");
    let offset = 0;
    const asked = at.flatMap((a) => {
      const out = [...a.text.matchAll(REF)].map((m) => {
        const after = OF_NAMED.exec(a.text.slice(m.index! + m[0].length)), before = [...said.slice(0, offset + m.index!).matchAll(NAMED)].at(-1);
        const name = after ?? before;
        return { part: a.part, from: Number(m[1]), to: Number(m[2] ?? m[1]), ...(name ? { name: normName(name[1]!, name[2]!) } : {}) };
      });
      offset += a.text.length + 1;
      return out;
    });
    const own = q.sources?.find((s) => s.n === "case"), ownKey = own ? `case ${own.regions[0]?.page} ${own.regions[0]?.rect[1]}` : "";
    if (asked.length && own && !runs.has(ownKey)) runs.set(ownKey, numbered(ix, own.regions));
    const study = own && (runs.get(ownKey)?.length ?? 0) > 0 ? own : undefined;   // (a study numbering no lines, a section's lead: its sheet's,
    const sheet = study ? undefined : sheets.find((s) => s.for.some((f) => (f.part ?? 1) === q.part && f.q === q.q));   //  Higher Latin's
    const out: LineRef[] = [];                                                                                              //  "Turn to PAGE 10")
    if (asked.length) {
      const key = study ? ownKey : `sheet ${sheet?.n}`;
      if (!runs.has(key)) runs.set(key, sheet && supp
        ? numbered(supp, sheet.pages.map((p) => { const pg = supp.page(p.page); return { page: p.page, rect: [0, pg.top, pg.w, pg.bottom] as Region["rect"] }; })) : []);
      const rs = runs.get(key)!;
      if (rs.length) {
        const led = rs.find((r) => { const m = ASKED.exec(r.lead); return m && q.q >= Number(m[1]) && q.q <= Number(m[2] ?? m[1]); }) ?? (rs.length === 1 ? rs[0] : undefined);
        for (const a of asked) {                       // (the run whose lead heads it with the text named, else the one asked)
          const run = (a.name ? rs.find((r) => new RegExp(`\\b${a.name}\\b`, "u").test(`${r.head} ${r.lead}`)) : undefined) ?? led;
          const regions = run ? cover(run, a.from, a.to) : null, doubt = run?.doubt.find(([x, y]) => [a.from, a.to].some((n) => n > x && n < y));
          if (!regions) { problems.push(`Q${k} names lines ${a.from}–${a.to}, which its passage does not number`); continue; }
          if (doubt) { problems.push(`Q${k} names lines ${a.from}–${a.to}; its passage's lines from ${doubt[0]} to ${doubt[1]} do not count up to the numbers printed`); continue; }
          out.push({ from: a.from, to: a.to, ...(a.part ? { part: a.part } : {}), ...(sheet ? { sheet: sheet.n } : {}), regions });
        }
      }
    }
    if (sheet && supp) {
      const covered = new Set(asked.map((a) => a.name).filter(Boolean));
      const wanted = new Set<string>();
      if (!asked.length) {
        for (const m of said.matchAll(NAMED)) wanted.add(normName(m[1]!, m[2]!));
        for (const m of said.matchAll(NAMED_LIST)) {
          const kind = m[1]!.replace(/s$/i, "");
          wanted.add(normName(kind, m[2]!));
          wanted.add(normName(kind, m[3]!));
        }
        for (const m of said.matchAll(NAMED_RANGE)) {
          const kind = m[1]!.replace(/s$/i, ""), a = Number(m[2]), b = Number(m[3]);
          for (let n = a; n <= b; n++) wanted.add(normName(kind, String(n)));
        }
      } else {
        for (const m of said.matchAll(WHOLE_NAMED)) {
          const name = normName(m[1]!, m[2]!);
          if (!covered.has(name)) wanted.add(name);
        }
      }
      if (wanted.size) {
        const key = `sheet ${sheet.n}`;
        if (!sects.has(key)) sects.set(key, sections(supp, sheet.pages.map((p) => { const pg = supp.page(p.page); return { page: p.page, rect: [0, pg.top, pg.w, pg.bottom] as Region["rect"] }; })));
        const found = sects.get(key)!;
        for (const name of wanted) {
          const regions = found.get(name);
          if (regions) out.push({ sheet: sheet.n, regions });
        }
      }
    }
    if (out.length) refs.set(k, out);
  }
  return { refs, problems };
}
