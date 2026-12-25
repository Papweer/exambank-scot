// A paper's sections and their headings (docs/converter/2_index.md, "Questions"; rules G13, G15).
//   sections(ix) -> where each section starts, numbered afresh after a later paper's cover (Higher Geography's Paper 2),
//     from its "SECTION n" heading; headings(ix) -> its section and part headings with their titles
//   sectionRows(page, reasons, vocabulary) -> the glyphs of each row furniture took as a section's heading
//   offHeadings(file, paper, ms): a paper's index with no region opening or ending on one

import { strip } from "../core/chars.ts";
import { boxOf, roundEven, type Box } from "../core/geom.ts";
import { compact, vocabulary, type Vocabulary } from "../core/vocabulary.ts";
import { Furn, MARGIN_SIDE } from "../measures/furn.ts";
import type { PageModel } from "../pdf/page.ts";
import { textOf } from "../text/rows.ts";
import { empty, linesOf, type IxDoc } from "./doc.ts";
import { inMarksColumn, marksColumn } from "./marks.ts";
import { COVER_TOTAL, DIGITS, NUM, PAGE_REF } from "./numbers.ts";
import type { Region } from "./questions.ts";
import type { IndexFile } from "./write.ts";

/** where the paper's sections start: each "SECTION n" heading after the cover, n in order, or 1 again after a later
 *  paper's cover (a page printing its "Total marks —": Higher Geography's Paper 2), numbered on through the papers;
 *  each with the lines under it on its page before the next question or heading, its rubric ("Attempt any TWO
 *  questions") */
/** a contents page listing the paper's sections: three or more of its lines end in a page reference ("pages 04–05": N5
 *  History's parts) and it prints more than one "SECTION n" (a section's own contents page, N5 Geography's Section 3
 *  listing its six issues under its heading, opens the section) */
const contents = (ix: IxDoc, p: number) => { const ls = linesOf(ix.page(p)); return ls.filter((l) => PAGE_REF.test(l.text.trim())).length >= 3 && ls.filter((l) => /^SECTION\s+\p{Nd}/iu.test(l.text.trim())).length > 1; };

/** the covers: page 0 and each later paper's (a page printing its "Total marks —") */
/** a cover, its list of options numbering nothing: a page printing the paper's total under no column of marks (a paper
 *  opening on its first question prints both: N5 Sociology's "Total marks — 70", then "Question 1"; Higher English's
 *  first page repeats its cover's total over "Passage 1") */
export const coverPage = (ix: IxDoc, p: number) => COVER_TOTAL.test(ix.text(p)) && !/\bMARKS\b/.test(ix.text(p));
export const covers = (ix: IxDoc) => Array.from({ length: ix.pages }, (_, p) => p).filter((p) => p === 0 || coverPage(ix, p));
/** the printed paper a page is in: its part's in the series' paper_numbers (the part of the next question on), else the
 *  cover it follows (old Higher History's Paper 2 prints no total on its cover) */
export function paperOf(ix: IxDoc, questions: readonly { page: number; part: number }[]): (p: number) => number {
  const numbers = ix.series.paper_numbers, pages = covers(ix);
  return numbers ? (p) => numbers[((questions.find((q) => q.page >= p) ?? questions.at(-1))?.part ?? 1) - 1]! : (p) => pages.filter((c) => c <= p).at(-1)!;
}

export interface SectionStart { page: number; y: number; n: number; rubric: string }
export function sections(ix: IxDoc): SectionStart[] {
  if (!ix.series.sections) return [];
  const re = new RegExp(vocabulary(ix.course).index.section, "i"), out: SectionStart[] = [];   // (any case: Higher History 2015's
                                                    // small capitals, "SEcTion 1", as its text maps them)
  let printed = 0, afresh = false;
  for (let p = 1; p < ix.pages; p++) {
    if (coverPage(ix, p)) { afresh = out.length > 0; continue; }
    if (contents(ix, p)) continue;
    const lines = linesOf(ix.page(p));
    lines.forEach((line, i) => {
      const m = re.exec(line.text);
      if (!m || !(Number(m[1]) === printed + 1 || (afresh && Number(m[1]) === 1))) return;
      printed = Number(m[1]); afresh = false;
      const under: string[] = [];
      for (const l of lines.slice(i + 1, i + 5)) { if (re.test(l.text) || headingOf(l.text.trim()) || NUM.test(strip(l.words[0]!.text)) || strip(l.words[0]!.text).toLowerCase() === vocabulary(ix.course).index.questionWord.toLowerCase()) break; under.push(l.text); }
      out.push({ page: p, y: line.y, n: out.length + 1, rubric: under.join(" ") });
    });
  }
  return out;
}

/** G15: the paper's section and part headings, in any case ("SEcTion 1 — ScoTTiSh": Higher History 2015's small capitals
 *  as its text maps them; a question's context recorded only in a paper with part headings:
 *  History's contexts; a science's "SECTION 1 — Answer grid" titles nothing) ("SECTION 1 — SCOTTISH CONTEXTS — 29 marks", "Part A — The Wars of
 *  Independence, 1286–1328", "PART B ― HISTORICAL SOURCES ― 40 marks"), each with its title (its marks left off) and
 *  its rubric (the lines under it before the next question or heading); never a cover's or a contents page's (a line
 *  ending in a page reference); a running head repeating the last is no new one */
export interface Heading {
  kind: "section" | "part"; page: number; y: number; key: string; title: string; rubric: string;
  mark?: Box;                       // a mark in the marks column on its line: the question's before it (Higher History 2021 Paper 1 Q32's "22")
  marks?: number;                   // the marks its title ends in ("SECTION 2 — KNOWLEDGE AND DOUBT — 20 marks")
}
const SECTION_HEAD = /^SECTION\s+(\p{Nd}{1,2})\s*[—–―−-]\s*(.+)$/iu, PART_HEAD = /^(?:PART\s+([A-Z])\s*[—–―−-]|SPECIAL\s+TOPIC\s+(\p{Nd}{1,2})\s*:)\s*(.+)$/iu, HEAD_MARKS = /\s*[—–―−-]\s*(\p{Nd}+)\s*marks\s*$/u;   // (a dash
                                                    // read as a minus sign: old Higher French 2015's "SECTION 2 − WRITING − 10 marks")
const AT_MARGIN = 2;                // pt: a line starting this near the page's leftmost text stands at the margin
const FIELD_HEAD = /^\((\p{Nd}{1,2})\)\s+(["“]?\p{Lu}.*)$/u, STUDY_HEAD = /^HISTORICAL\s+STUDY\s*:\s*(.+)$/iu, PART_ALONE = /^Part\s+(\p{Nd}|[A-Z])$/u;
export const TITLE_MARKS = /^(\p{Lu}[\p{Lu}\s’'-]*\p{Lu})\s*[—–―-]\s*\p{Nd}+\s+marks$/u;   // (a paper's own heading: AH English's "LITERARY STUDY — 20 marks")
/** a line's heading: "SECTION 1 — …", "PART B — …", "SPECIAL TOPIC 2: …" (old Higher History's Paper 2, a part),
 *  "HISTORICAL STUDY: BRITISH HISTORY" (its Paper 1, a section), old AH History's "(1)  Northern Britain from the Romans
 *  to AD 1000" (a section, its field), and a part's name alone, "Part 2" or "Part B" (2021's maths papers, "Attempt EITHER
 *  Part A OR Part B"), and a title in capitals with its marks alone (AH English's "LITERARY STUDY — 20 marks", a
 *  section, printed once in its paper: Higher History's "SCOTTISH HISTORY — 36 marks" over each part is a running head):
 *  at the margin or centred, where a heading stands (headings) */
export function headingOf(text: string): { kind: "section" | "part"; key: string; title: string; alone?: true; once?: true } | null {
  let m = SECTION_HEAD.exec(text) ?? FIELD_HEAD.exec(text);
  if (m) return { kind: "section", key: m[1]!, title: m[2]! };
  if ((m = STUDY_HEAD.exec(text))) return { kind: "section", key: m[1]!.toUpperCase(), title: m[1]! };
  if ((m = PART_ALONE.exec(text))) return { kind: "part", key: m[1]!, title: text, alone: true };
  if ((m = PART_HEAD.exec(text))) return { kind: "part", key: (m[1] ?? m[2]!).toUpperCase(), title: m[3]! };
  return (m = TITLE_MARKS.exec(text)) ? { kind: "section", key: m[1]!, title: text, once: true } : null;
}
type Line = ReturnType<typeof linesOf>[number];
/** a part's title alone, under a section heading of its paper: a line in bold at the margin, no furniture, set over a
 *  question's number, ending in no stop (old Higher History's Paper 1, "Church, State and Feudal Society" over Q1) */
const SOURCE_LABEL = /^SOURCES?\s+(?:[A-Z]|\p{Nd}{1,2})(?::|\b)/iu;
const titleOver = (line: Line, next: Line | undefined, x0: number, margin: number) => !!next && line.words.every((w) => w.bold && !w.furn)
  && !SOURCE_LABEL.test(line.text.trim()) && x0 - margin <= AT_MARGIN && !NUM.test(strip(line.words[0]!.text)) && NUM.test(strip(next.words[0]!.text)) && !/[.?:]$/.test(line.text.trim()) && /\p{L}{2}/u.test(line.text);
/** or a line in bold capitals centred, no furniture, ending in no stop, its first word one its section's rubric names
 *  (N5 English's "DRAMA", "PROSE" over each genre's guidance and essays, "Attempt ONE question from the following
 *  genres — Drama, Prose, …"; 2026's "FILM AND TV DRAMA" for "Film and Television Drama") */
const titleCentred = (line: Line, centred: boolean, rubric: string | undefined) => centred && !!rubric && line.words.every((w) => w.bold && !w.furn)
  && !/[.?:]$/.test(line.text.trim()) && /\p{Lu}{2}/u.test(line.text) && !/\p{Ll}/u.test(line.text)
  && new RegExp(`\\b${line.words[0]!.text.replace(/[^\p{L}]/gu, "")}\\b`, "iu").test(rubric);
export function headings(ix: IxDoc): Heading[] {
  const out: Heading[] = [], column = marksColumn(ix);
  let headed = true;                                // (no heading since the paper's cover, or a section's, its parts' headings none)
  let rubric: string | undefined;                   // (the rubric of the paper's last section heading)
  const pages = Array.from({ length: ix.pages }, (_, p) => p === 0 ? null : coverPage(ix, p) ? "cover" : contents(ix, p) ? null : linesOf(ix.page(p)));
  const titles = new Map<string, number>();         // (each paper's capitals titles with marks, how often printed)
  let paper = 0;
  for (const lines of pages) {
    if (lines === "cover") paper++;
    else for (const l of lines ?? []) { const m = TITLE_MARKS.exec(l.text.trim()); if (m) titles.set(`${paper} ${m[1]}`, (titles.get(`${paper} ${m[1]}`) ?? 0) + 1); }
  }
  paper = 0;
  for (let p = 1; p < ix.pages; p++) {
    const lines = pages[p]!;
    if (lines === "cover") { headed = true; rubric = undefined; paper++; continue; }
    if (!lines) continue;
    const W = ix.page(p).w, margin = Math.min(...lines.flatMap((l) => l.words.filter((w) => !w.furn).slice(0, 1).map((w) => w.box[0])));
    lines.forEach((line, i) => {
      const words = line.words.filter((w) => w.furn !== Furn.MARGIN && w.furn !== Furn.HEADER && !(w.furn === Furn.REPEATED && w.box[0] > W * MARGIN_SIDE));   // (not the
      const inColumn = words.filter((w) => DIGITS.test(strip(w.text)) && inMarksColumn(p, w.box, column)), own = words.filter((w) => !inColumn.includes(w));
      const text = own.map((w) => w.text).join(" ").replace(/\s+/g, " ").trim(), x0 = line.words[0]!.box[0];   // margin's "DO NOT WRITE IN THIS MARGIN", "MARKS", on the line of Statistics 2021's "Part B")
      const centred = Math.abs((x0 + line.words.at(-1)!.box[2]) / 2 - W / 2) < W * 0.05;   // (left, or
      const printed = headingOf(text), titled = !printed && headed && !SOURCE_LABEL.test(text) && (titleOver(line, lines[i + 1], x0, margin) || titleCentred(line, centred, rubric));
      const h = printed ?? (titled ? { kind: "part" as const, key: text.toUpperCase(), title: text } : null);
      if (!h || PAGE_REF.test(text) || /continued\)?(?:\s+MARKS)?$/i.test(text) || (x0 > W * 0.45 && !centred)) return;   // centred: old AH's "Part 2";
                                                    // a page's "MARKS" on its running head's line, N5 Classical Studies 2023)
      const { kind, key } = h, marks = HEAD_MARKS.exec(h.title)?.[1] ?? /^\p{Nd}+\s*marks?\b/iu.exec(h.title)?.[0]?.match(/\p{Nd}+/u)?.[0], rawTitle = h.title.replace(HEAD_MARKS, "").replace(/^\p{Nd}+\s*marks?\b\s*/iu, "").trim();
      const emptyOk = !rawTitle && !!marks && (kind === "part" || (kind === "section" && (out.some((x) => x.kind === "section") || lines.slice(i + 1, i + 4).some((l) => /^Part\s+[A-Z]\b/i.test(l.text.trim())))));
      const title = emptyOk ? `${kind === "part" ? "Part" : "Section"} ${key}` : rawTitle;
      if (!/\p{L}{2}/u.test(title) || (h.once && titles.get(`${paper} ${key}`)! > 1)) return;         // (a science's "SECTION 1 — 20 marks": no title)
      const last = out.filter((h) => h.kind === kind).at(-1);
      const bare = (t: string) => t.replace(/[^\p{L}\p{Nd}]/gu, "").toLowerCase(), same = (a: string, b: string) => bare(a).startsWith(bare(b)) || bare(b).startsWith(bare(a));   // (a
                                                    // running head's title may wrap short: AH History's "… Enlightenment,")
      if (last && last.key === key && (kind === "section" ? same(last.title, title) || /continued/i.test(title) : last.title === title && !out.slice(out.indexOf(last) + 1).some((h) => h.kind === "section"))) return;   // (a
                                                    // running head, its dash set otherwise: AH History's "1249−1334"; a section of the
                                                    // same number titled otherwise is the next paper's, its cover cut: AH French's "DISCURSIVE WRITING")
      if (h.alone && !centred && x0 - margin > AT_MARGIN) return;   // (a name standing in from the margin labels something: N5 Design and Manufacture 2018 Q8's drawing's "Part A")
      const under: string[] = [];
      for (const l of lines.slice(i + 1, i + 5)) { const t = l.text.trim(); if (headingOf(t) || NUM.test(strip(l.words[0]!.text))) break; under.push(t); }
      out.push({ kind, page: p, y: line.y, key, title, rubric: under.join(" "), ...(inColumn.length === 1 ? { mark: [...inColumn[0]!.box] as Box } : {}),
        ...(marks ? { marks: Number(marks) } : {}) });
      if (!titled) headed = kind === "section";
      if (kind === "section") rubric = under.join(" ");
    });
  }
  return out;
}

export function sectionRows(pg: PageModel, reasons: Uint8Array | undefined, v: Vocabulary): number[][] {
  const rows = pg.rows();
  return Array.from({ length: rows.n }, (_, r) => [...rows.order.subarray(rows.start[r]!, rows.start[r + 1]!)].filter((k) => reasons?.[k] === Furn.FIXED))
    .filter((ids) => v.re.sectionHeading.test(compact(textOf(pg, ids))));
}

const SENTENCE = /^\p{L}{7}(?:\p{Nd}+|\p{Lu})\p{Ll}/u;   // ("Section 1 is designed to test …", N5 Drama's general principles)
function offHeading(ix: IxDoc, r: Region): void {
  const pg = ix.doc.page(r.page);
  for (const ids of sectionRows(pg, ix.measures.furniture[r.page]?.glyph, vocabulary(ix.course))) {
    if (SENTENCE.test(textOf(pg, ids))) continue;
    const [x0, y0, x1, y1] = r.rect, b = boxOf(pg.glyphs.box, ids), cx = (b[0] + b[2]) / 2, cy = (b[1] + b[3]) / 2;
    if (cx < x0 || cx > x1 || cy < y0 || cy > y1 || empty(ix, r.page, r.rect)) continue;
    if (empty(ix, r.page, [x0, y0, x1, b[3]])) r.rect = [x0, roundEven(b[3], 2), x1, y1];
    else if (empty(ix, r.page, [x0, b[1], x1, y1])) r.rect = [x0, y0, x1, roundEven(b[1], 2)];
  }
}

export function offHeadings(file: IndexFile, paper: IxDoc, ms: IxDoc | null): void {
  for (const q of file.questions) {
    for (const r of [q.regions, q.stem ?? [], ...(q.parts ?? []).map((p) => p.regions), ...(q.sources ?? []).map((s) => s.regions)].flat()) offHeading(paper, r);
    if (ms && q.scheme) for (const r of [q.scheme.regions, q.scheme.head ?? [], ...Object.values(q.scheme.rows)].flat()) offHeading(ms, r);
  }
  if (ms) for (const r of (file.principles ?? []).flatMap((t) => t.regions)) offHeading(ms, r);
}
