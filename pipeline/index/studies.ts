// What several questions share and what a question is led in by (docs/converter/2_index.md, "Questions").
//   caseStudies(ix, starts) -> the case studies printed before the questions they serve; giveStudies(...): each cut out
//   of the questions round it and given to those it serves; sectionLeads(...); leadIns(ix, questions); within(b, p, y)

import { strip } from "../core/chars.ts";
import { pastMark } from "./aftermarks.ts";
import { empty, linesOf, wordsIn, type IxDoc, type IxPage } from "./doc.ts";
import { Furn } from "../measures/furn.ts";
import { coverPage, covers, type Heading, type SectionStart } from "./headings.ts";
import { marksColumn, paperMarks, type MarksColumn } from "./marks.ts";
import { vocabulary } from "../core/vocabulary.ts";
import { numbered } from "./lines.ts";
import { PAGE_REF } from "./numbers.ts";
import type { Question, Region } from "./questions.ts";
import { STUDY_REMOVED } from "./removed.ts";
import { cutRegion } from "./sources.ts";

/** a case study, an article or a scenario several questions share, printed before them: from a rubric ("Read ALL the
 *  following information and attempt ALL the questions that follow") or its section's start, to the line handing over
 *  to its questions ("The following questions are based on the case study", "Questions"), else to the next question.
 *  `to` null: it ends at the next question, found after the numbers. N5 Business Management prints a second one after
 *  its first question: `from` null, it starts under that question's last mark, or, that question removed, on the page
 *  after the hand-over before it */
export interface Study { from: { page: number; y: number } | null; to: { page: number; y: number } | null; closed: boolean;
  howTo?: true }                    // it says how its questions are answered: each one's own first words, not a source
const STUDY_OPENS = /^Read\s+(?:through\s+)?(?:ALL\s+)?the\s+(?:following|(?:article|text)\s+below)\b/i,   // (ESOL's "article
                                                    //  below"; never a passage below, N5 Chemistry 2019 P2 Q2's own)
  WHOLE_TEXT = /^Read\s+the\s+whole\s+(?:article|passage|text)\b/i, STUDY_ONE = /\bquestion\s+(?:below|that\s+follows|which\s+follows|\p{Nd}{1,2}\b)/iu;
const STUDY_PART = /\bquestion\s+(\p{Nd}{1,2})\s*\(/iu;   // ("answer question 5(b)": printed between that question's parts)
const STUDY_CLOSES = /^(?:The\s+following\s+questions?\s+(?:is|are)\s+based\s+on\b|You\s+should\s+note\s+that\s+although\b|Questions$)/i;
const TEXT_QUESTIONS = /^(?:Text|Passage|Article)\s+\p{Nd}{1,2}\s+questions$/iu;
const HANDS_OVER = /^Questions?\s+\p{Nd}{1,2}(?:\s*(?:[–−-]|and|to)\s*\p{Nd}{1,2})?\s*:/u;   // (ESOL's "Questions 12–15: Choose …" under an
                                                    //  article with a numbered glossary, "Question 21: Choose …": closes only a study its rubric opened)
const CLOSE_LINES = 60;             // pt: two hand-over lines this near close one study ("QUESTIONS", "You should note …": old Higher Business Management)
const TEXT_TITLE = /^(?:(?:Text|Passage|Article)\s+(?:\p{Nd}{1,2}|[A-Z])|Read\s+the\s+\S+\s+texts\s+and\s+attempt\b.*)$/iu;   // (the lines over a study's
                                                    //  rubric that title it open it with them: N5 ESOL's "Text 1", under Higher ESOL's "Read the THREE texts and attempt ALL questions")
const NAMED_ABOVE = /\b(?:diagram|graph|table|chart|figure|picture|image|extract|passage|information)\s+above\b/i;

export function caseStudies(ix: IxDoc, starts: readonly SectionStart[]): Study[] {
  const out: Study[] = [];
  let open: Study["from"] = null, heard: Study["from"] = null, closedAt: { page: number; y: number } | null = null;
  for (let p = 1; p < ix.pages; p++) {
    const cover = coverPage(ix, p), page = ix.page(p);   // (a cover holds only the whole text's rubric: Higher French's article,
    let title: number | null = null;                 //  under its paper's total repeated)
    for (const line of linesOf(page)) {
      const own = line.words.some((w) => !w.furn), t = line.text.trim();   // (a rubric may be furniture: its passage's limits all the same)
      if (line.y >= page.bottom || (own && line.y < page.top - 1)) continue;
      if (cover && !WHOLE_TEXT.test(t)) continue;
      const above = title;
      const ownText = own ? line.words.filter((w) => !w.furn).map((w) => w.text).join(" ").trim() : "";
      if (own) title = TEXT_TITLE.test(ownText) ? title ?? line.y : null;
      if ((STUDY_OPENS.test(t) || WHOLE_TEXT.test(t)) && !STUDY_ONE.test(t)) {
        if (!own) { heard = { page: p, y: line.y - 2 }; continue; }
        if (open) out.push({ from: open, to: null, closed: false });
        open = { page: p, y: (above ?? line.y) - 2 };
        continue;
      }
      const heading = Boolean(open) && TEXT_QUESTIONS.test(line.words.filter((w) => w.furn === Furn.NONE || w.furn === Furn.FIXED).map((w) => w.text).join(" ").trim());
      if (!(STUDY_CLOSES.test(t) || (own && (open || heard) && STUDY_CLOSES.test(ownText)) || heading || (open && HANDS_OVER.test(t))) || (closedAt?.page === p && line.y - closedAt.y < CLOSE_LINES)) continue;
      const at: { page: number; y: number } = { page: p, y: line.y - 2 }, before = (s: { page: number; y: number }) => s.page < p || (s.page === p && s.y <= line.y);
      const start = [...starts].reverse().find(before), first = !closedAt || (start && (start.page > closedAt.page || (start.page === closedAt.page && start.y > closedAt.y)));
      if (!own && !heard && !open && !line.words.every((w) => w.furn === Furn.REPEATED)) continue;   // (a hand-over in furniture closes only
                                                    //  a study its rubric opened, or one repeated over its pages: N5 English 2026's "Questions")
      out.push({ from: open ?? (first && start ? { page: start.page, y: start.y } : heard), to: at, closed: own && !heading });
      open = null; heard = null; closedAt = at;
    }
  }
  if (open) out.push({ from: open, to: null, closed: false });
  return out;
}

/** a place in a study its numbers are no questions' */
export function within(b: Study, p: number, y: number): boolean {
  if (!b.from || !b.to) return false;
  const after = p > b.from.page || (p === b.from.page && y >= b.from.y), before = p < b.to.page || (p === b.to.page && y < b.to.y);
  return after && before;
}

/** each study's block cut out of the questions round it and given, as a source, to those it serves: the questions
 *  after it, up to the next study or section -> whether there was any */
export function giveStudies(ix: IxDoc, questions: Question[], studies: readonly Study[], starts: readonly { page: number; y: number }[], leads = false): boolean {
  const after = (q: Question, at: { page: number; y: number }) => q.page > at.page || (q.page === at.page && q.box[1] >= at.y);
  let any = false;
  studies.forEach((b, i) => {
    const firstQ = questions.find((q) => after(q, b.to ?? b.from!));
    if (!firstQ) return;
    const to = b.to ?? { page: firstQ.page, y: firstQ.box[1] - 2 }, under = b.from ?? underLastMark(ix, questions, to, studies[i - 1]?.to ?? null);
    if (!under) return;
    const cover = covers(ix).filter((c) => c > 0 && c >= under.page && c < to.page && !(b.from && c === b.from.page)).at(-1);   // (never over the cover of its paper, the
    const from = cover == null ? under : { page: cover + 1, y: ix.page(cover + 1).top };    //  last mark the other paper's: Higher English's first Scottish text)
    const span: Region[] = [];
    for (let p = from.page; p <= to.page; p++) {
      const page = ix.page(p), top = p === from.page ? from.y : page.top, bottom = p === to.page ? to.y : page.bottom;
      if (bottom > top + 1) span.push({ page: p, rect: [24, top, page.w - 24, bottom] });
    }
    const regions = span.filter((r) => !empty(ix, r.page, r.rect));
    if (!regions.length) return;
    if (!b.from && questions.some((q) => regions.some((r) => r.page === q.page && r.rect[1] <= q.box[1] && q.box[1] < r.rect[3]))) return;   // (opened
                                                    // by no rubric and holding a question's number: that question's own passage, N5 French's
                                                    // "Text 2" heading over its article and its "Questions")
    if (regions.some((r) => STUDY_REMOVED.test(wordsIn(ix.page(r.page), r.rect, { all: true }).map((w) => w.text).join(" ")))) return;   // (a passage removed: its questions stand alone, old Higher Business Management 2013's)
    const nextStudy = studies[i + 1], cut = [...(nextStudy?.from ? [nextStudy.from] : []), ...(nextStudy?.to ? [nextStudy.to] : []), ...starts.filter((s) => after({ page: s.page, box: [0, s.y, 0, 0] } as unknown as Question, to)).map((s) => ({ page: s.page, y: s.y }))];
    const served = questions.filter((q) => q.part === firstQ.part && after(q, to) && !cut.some((c) => after(q, c)) && (b.howTo || (!q.sources?.some((s) => s.n === "case") && !(leads && q !== firstQ && printsOver(q)))));   // (one printing its own: Higher Economics 2019 Q2, N5 Economics 2018 Q2's chart)
    for (const q of questions) {
      q.regions = q.regions.flatMap((r) => span.reduce<Region[]>((rs, br) => rs.flatMap((x) => cutRegion(x, br)), [r])).filter((r) => !empty(ix, r.page, r.rect));
    }
    const first = served[0], top = first?.regions[0];
    if (b.closed && first && top?.page === to.page && top.rect[1] > to.y) {   // (the hand-over line: its first question's, and left by the one before)
      const line: Region = { page: to.page, rect: [24, to.y, ix.page(to.page).w - 24, top.rect[1]] };
      top.rect[1] = to.y;
      for (const q of questions) if (q !== first) q.regions = q.regions.flatMap((r) => cutRegion(r, line));
    }
    if (b.howTo && top) {
      const [x0, , x1] = top.rect, own = regions.map((r): Region => ({ page: r.page, rect: [x0, r.rect[1], x1, r.rect[3]] })), last = own.at(-1)!;
      for (const q of served) {
        const at = q.regions[0]!, meets = at.page === last.page && Math.abs(at.rect[1] - last.rect[3]) < 1;
        if (meets) at.rect[1] = last.rect[1];
        q.regions.unshift(...own.slice(0, meets ? -1 : undefined).map((r): Region => ({ page: r.page, rect: [...r.rect] })));
      }
    } else for (const q of served) (q.sources ??= []).push({ n: "case", regions });
    any = true;
  });
  return any;
}

/** a question with what it uses printed over its number */
const printsOver = (q: Question) => q.regions[0]!.page < q.page || q.regions[0]!.rect[1] < q.box[1] - OVER;
const OVER = 20;                    // pt

/** what a paper answered in a booklet prints past a question's last mark, in its section, is the next question's: N5
 *  Economics 2018's chart over Q2 */
export function afterLastMarks(ix: IxDoc, questions: Question[], column: MarksColumn): void {
  questions.forEach((q, i) => {
    const next = questions[i + 1];
    if (!next || next.part !== q.part || next.section !== q.section) return;
    const past = pastMark(ix, q.regions, column, [], q.q);
    if (!past) return;
    q.regions = past.keep;
    const first = next.regions[0]!, last = past.rest.at(-1)!, meets = first.page === last.page && first.rect[1] - last.rect[3] < 1;
    next.regions = [...past.rest.slice(0, -1), ...(meets ? [{ page: first.page, rect: [first.rect[0], last.rect[1], first.rect[2], first.rect[3]] as Region["rect"] }, ...next.regions.slice(1)] : [last, ...next.regions])];
  });
}

/** what a section or part prints between its heading (and rubric) and its first question, up to the next heading, words a
 *  line's furniture does not explain (Higher Philosophy's "Read the following passage.", Higher Physical Education's
 *  table): a study its questions share, or that question's own, as printed, where it says so ("the diagram above": N5
 *  Business Management 2021 Q3), or how they are answered (the vocabulary's howTo: Higher English's guidance under each
 *  genre of essay), each question's own first words */
export function sectionLeads(ix: IxDoc, questions: readonly Question[], starts: readonly SectionStart[], studies: readonly Study[], heads: readonly Heading[]): Study[] {
  const out: Study[] = [], held = questions.flatMap((q) => (q.sources ?? []).flatMap((x) => x.regions));
  const under = (q: Question, h: { page: number; y: number }) => q.page > h.page || (q.page === h.page && q.box[1] > h.y);
  const howTo = new RegExp(vocabulary(ix.course).index.howTo, "i");
  const parts = heads.filter((h) => h.kind === "part"), unrecorded = starts.length ? [] : heads.filter((h) => h.kind === "section");   // (a
                                                    // section heading the series records no sections by: AH French's essay titles' rubric)
  const leads = [...starts.map((s) => ({ ...s, first: questions.find((q) => q.section === s.n) })),
    ...unrecorded.map((h) => ({ ...h, first: questions.find((q) => under(q, h)) }))   // (its questions under it on its page, none over
      .filter((h) => h.first?.page === h.page && !questions.some((q) => q.page === h.page && q.box[1] < h.y)),   //  it: never an answer
                                                    // grid's heading, AH Biology's, nor a question's numbered statement, old Higher
                                                    // Mathematics 2009 Q5's "(1) The length of ST")
    ...parts.map((h) => ({ ...h, first: questions.find((q) => q.partKey === h.key && under(q, h)) })), ...paperLeads(ix, questions, [...starts, ...heads])];
  for (const s of leads) {
    const first = s.first, r = first?.regions[0];
    if (!r || r.page < s.page) continue;
    const stop = Math.min(...[...starts, ...parts, ...unrecorded].filter((h) => h.page === s.page && h.y > s.y + 1).map((h) => h.y));   // (the next heading's: its own lead)
    const later = r.page > s.page;                  // (the lead fills the heading's page, its question on a later one: N5
                                                    //  Environmental Science 2018-19's Section 2 introduction)
    if (studies.some((b) => b.to && (b.to.page > s.page || (b.to.page === s.page && s.y <= b.to.y)) && (b.to.page < r.page || (b.to.page === r.page && b.to.y <= r.rect[3])))) continue;
    const lines = linesOf(ix.page(s.page)).filter((l) => l.y > s.y + 1 && l.y < stop - 1 && (later || l.y < r.rect[1] - 1) && l.words.some((w) => !w.furn && strip(w.text))
      && !held.some((h) => h.page === s.page && h.rect[1] <= l.y && l.y < h.rect[3]) && (later || !l.words.some((w) => w.box[3] > first!.box[1])));   // (never its number's line, a title taller than the number)
    if (!lines.length || (later && lines.some((l) => PAGE_REF.test(l.text.trim())))) continue;   // (a page listing the section's
                                                    // questions by page is no lead: N5 Geography 2014-17's Section 3)
    const top = leadTop(ix, ix.page(s.page), s.y, lines[0]!.y);
    if (!later && NAMED_ABOVE.test(first!.text)) r.rect[1] = top;
    else out.push({ from: { page: s.page, y: top }, to: { page: r.page, y: r.rect[1] }, closed: false,
      ...(howTo.test(lines[0]!.words.filter((w) => !w.furn).map((w) => w.text).join(" ").trim()) ? { howTo: true as const } : {}) });
  }
  return out.sort((a, b) => a.from!.page - b.from!.page || a.from!.y - b.from!.y);   // (in printed order: each study's questions run to the next)
}

const PASSAGE_LINES = 10;           // the fewest numbered lines that make a passage

/** a paper heading nothing before its first question, printed past the page after its cover: the pages between are its
 *  lead, as a heading's, where they are a passage numbering its lines in the margin (N5 English's reading passage; never
 *  a data sheet or formulae list) */
function paperLeads(ix: IxDoc, questions: readonly Question[], heads: readonly { page: number; y: number }[]): { page: number; y: number; first: Question | undefined }[] {
  return covers(ix).flatMap((c) => {
    const first = questions.find((q) => q.page >= c), r = first?.regions[0];
    if (!first || !r || r.page <= c + 1 || heads.some((h) => h.page > c && (h.page < r.page || (h.page === r.page && h.y < r.rect[1])))) return [];
    const span = Array.from({ length: r.page - c - 1 }, (_, i): Region => ({ page: c + 1 + i, rect: [0, ix.page(c + 1 + i).top, ix.page(c + 1 + i).w, ix.page(c + 1 + i).bottom] }));
    return numbered(ix, span).some((run) => run.lines.length >= PASSAGE_LINES && !run.doubt.length) ? [{ page: c + 1, y: ix.page(c + 1).top - 2, first }] : [];
  });
}

/** where a section's lead starts: at its first line, or at the frame or picture printed over that line, under the
 *  section's heading and rubric (Higher Physical Education 2017's framed scenario, its photograph first) */
function leadTop(ix: IxDoc, page: IxPage, heading: number, line: number): number {
  const floor = Math.max(heading, ...page.words.filter((w) => w.furn && w.box[1] >= heading && w.box[3] <= line).map((w) => w.box[3]));
  const { drawings: ds, pictures: pics } = page.model, drawn = ix.measures.furniture[page.index]!.drawing;
  let top = line;
  const over = (b: ArrayLike<number>, i: number) => { if (b[4 * i + 1]! >= floor && b[4 * i + 1]! < top) top = b[4 * i + 1]!; };
  for (let d = 0; d < ds.n; d++) if (!drawn[d]) over(ds.box, d);
  for (let i = 0; i < pics.n; i++) over(pics.box, i);
  return top - 2;
}

/** where a study printed after a question starts: under the last mark of the question before it, or, none left (Q1 and
 *  its study removed, N5 Business Management 2021), on the page after the hand-over before it (prior); null: no study */
function underLastMark(ix: IxDoc, questions: readonly Question[], to: { page: number; y: number }, prior: { page: number; y: number } | null): { page: number; y: number } | null {
  const before = questions.filter((q) => q.page < to.page || (q.page === to.page && q.box[1] < to.y)).at(-1);
  if (!before) return prior && prior.page < to.page ? { page: prior.page + 1, y: ix.page(prior.page + 1).top } : null;
  for (let p = to.page; p >= before.page; p--) {
    const page = ix.page(p), marks = linesOf(page).filter((l) => (p < to.page || l.y < to.y) && l.words.some((w) => !w.furn && w.box[0] > page.w * 0.85 && /^\p{Nd}{1,2}$/u.test(strip(w.text))));
    if (marks.length) return { page: p, y: marks.at(-1)!.y + 14 };
  }
  return null;                      // (no mark before the hand-over: it is to that question's own parts, N5 Cantonese 2025's
                                    //  "Questions" a page after "Text 1")
}

/** a check: a line a question still holds past its last mark that names another question by number,
 *  which no rule above claimed (no direction phrase, no lead, no set-up): a paper's new wording, listed for a look ->
 *  "Q5: past its last mark, a line names question 6: …" */
export function strayNames(ix: IxDoc, questions: readonly Question[]): string[] {
  const column = marksColumn(ix), names = new RegExp(`\\b${vocabulary(ix.course).index.questionWord}s?\\s+(\\p{Nd}{1,2})\\b`, "giu"), out: string[] = [];
  for (const q of questions) {
    const mark = paperMarks(ix, q.regions, column).at(-1);
    if (!mark) continue;
    for (const r of q.regions) {
      if (r.page < mark.page) continue;
      for (const line of linesOf(ix.page(r.page))) {
        const own = line.words.filter((w) => !w.furn && strip(w.text) && w.box[0] >= r.rect[0] - 1 && w.box[2] <= r.rect[2] + 1);
        if (!own.length || line.y < r.rect[1] || line.y > r.rect[3] || (r.page === mark.page && line.y <= mark.word.box[3])) continue;
        const top = Math.min(...own.map((w) => w.box[1])), foot = Math.max(...own.map((w) => w.box[3]));
        if (questions.some((x) => x.page === r.page && top < x.box[3] && foot > x.box[1])) continue;   // (a question's own number row, its heading)
        const t = own.map((w) => w.text).join(" "), other = [...t.matchAll(names)].map((m) => Number(m[1])).filter((n) => n !== q.q);
        if (other.length) out.push(`Q${q.q}: past its last mark, a line names question ${other.join(", ")}: "${t.slice(0, 80)}"`);
      }
    }
  }
  return out;
}

const FEW_LINES = 3, SPEAKS = /\b(?:you|your|attempt|answer|choose|questions?)\b/i;
/** a check: a case study of FEW_LINES lines or fewer that speaks to the candidate is a direction or says how to answer,
 *  in words the vocabulary lacks (its fixed phrases, howTo): listed for a look -> "Q5: a case study of 1 line speaks to
 *  the candidate: …" */
export function shortStudies(ix: IxDoc, questions: readonly Question[]): string[] {
  const seen = new Set<Region>(), out: string[] = [];
  for (const q of questions) for (const s of q.sources ?? []) {
    if (s.n !== "case" || seen.has(s.regions[0]!)) continue;
    seen.add(s.regions[0]!);
    const lines = s.regions.flatMap((r) => linesOf(ix.page(r.page)).filter((l) => r.rect[1] <= l.y && l.y < r.rect[3]).map((l) => l.words.filter((w) => !w.furn).map((w) => w.text).join(" ").trim()).filter(Boolean));
    if (lines.length && lines.length <= FEW_LINES && SPEAKS.test(lines.join(" "))) out.push(`Q${q.q}: a case study of ${lines.length} line${lines.length > 1 ? "s" : ""} speaks to the candidate: "${lines.join(" ").slice(0, 80)}"`);
  }
  return out;
}

/** a passage or a picture printed for the one question after it ("Read the following case study and answer the question
 *  below", "… and answer question 1", "Image for Q2" over Art and Design's number): the question's, as printed, and none
 *  of the question before's */
export const PICTURE_FOR = /^Images?\s+for\s+(?:Q|Question\s+)\p{Nd}{1,2}$/iu, SELECT_ONE = /^Select\s+ONE\s+(?:PAIR\s+)?(?:of|from)\s+the\s+following\b/;   // (the rubric's capitals: N5 Media's list of texts; a question's own "Select one of the following" stays in it)
const PICTURE_BELOW = /^Refer\s+to\s+this\s+image\b/i;   // (a line under its picture, Higher Photography's: the lead starts at the picture)

/** the top of the picture nearest above y, or y */
function pictureTop(page: IxPage, y: number): number {
  const pics = page.model.pictures, bottoms = Array.from({ length: pics.n }, (_, i) => i).filter((i) => pics.box[4 * i + 3]! <= y);
  const nearest = bottoms.sort((a, b) => pics.box[4 * b + 3]! - pics.box[4 * a + 3]!)[0];
  return nearest === undefined ? y : pics.box[4 * nearest + 1]! - 2;
}

export function leadIns(ix: IxDoc, questions: Question[]): void {
  const column = marksColumn(ix), names = new RegExp(`\\b${vocabulary(ix.course).index.questionWord}\\s+(\\p{Nd}{1,2})\\b(?!\\s*(?:\\(|(?:,|and|to)\\s*\\p{Nd}))`, "giu");   // (one
                                                    // question, no list after it nor a part: "In question 2, ONE mark …")
  /** a line of words furniture left, past the question before's last mark, naming the next question by its number alone:
   *  how that question is marked, its lead (old Higher Biology's "In question 2, ONE mark is available for coherence …"); the paper's other directions are furniture by then, its phrases' */
  const namesNext = (p: number, line: ReturnType<typeof linesOf>[number], next: Question, last: Question | undefined) => {
    const own = line.words.filter((w) => !w.furn && strip(w.text)), said = [...own.map((w) => w.text).join(" ").matchAll(names)].map((m) => Number(m[1]));
    if (!last || last.part !== next.part || own.length !== line.words.filter((w) => strip(w.text)).length || said.length !== 1 || said[0] !== next.q) return false;
    if (PAGE_REF.test(line.text.trim())) return false;   // (a list's entry, its page named: N5 Geography's "Question 9 — Climate Change (Page 11)")
    const top = Math.min(...own.map((w) => w.box[1])), foot = Math.max(...own.map((w) => w.box[3]));
    if (p === next.page && top < next.box[3] && foot > next.box[1]) return false;   // (the question's own number row, its heading:
                                                    // "Question 8 — Tourism", G13)
    const mark = paperMarks(ix, last.regions, column).at(-1);
    return !!mark && (p > mark.page || (p === mark.page && line.y > mark.word.box[3]));
  };
  for (let p = 1; p < ix.pages; p++) {
    const page = ix.page(p);
    for (const line of linesOf(page)) {
      const t = line.text.trim(), below = PICTURE_BELOW.test(t), opens = (STUDY_OPENS.test(t) && STUDY_ONE.test(t)) || PICTURE_FOR.test(t) || SELECT_ONE.test(t) || below;
      const y = below ? pictureTop(page, line.y) : line.y - 2, i = questions.findIndex((q) => q.page > p || (q.page === p && q.box[1] > y));
      const next = questions[i], last = questions[i - 1];
      if (!next || !(opens || namesNext(p, line, next, last))) continue;
      if (last && Number(STUDY_PART.exec(t)?.[1]) === last.q) continue;   // (Higher Care 2019's, between 5 (a) and (b): it stays in 5)
      if (last) last.regions = last.regions.flatMap((r) => (r.page > p || (r.page === p && r.rect[1] >= y) ? [] : r.page === p && r.rect[3] > y ? [{ page: p, rect: [r.rect[0], r.rect[1], r.rect[2], y] as Region["rect"] }] : [r]))
        .filter((r, k) => k === 0 || r.page !== p || !empty(ix, p, r.rect));   // (a page's strip over the lead, nothing printed there: Higher Photography 2021 Q11's)
      if (next.page === p) next.regions[0]!.rect[1] = Math.min(next.regions[0]!.rect[1], y);
      else next.regions.unshift({ page: p, rect: [next.regions[0]!.rect[0], y, next.regions[0]!.rect[2], page.bottom] });
    }
  }
}
