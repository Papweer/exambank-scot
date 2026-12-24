// A paper's questions and the page regions each occupies (docs/converter/2_index.md, "Questions"; rules
// G1-G4, G8, G10-G12): numbers found on the page model's words (numbers.ts), in one style; regions from each number to
// the next (questionregions.ts).
//   findQuestions(ix) -> { questions, numbers }
// Numbers run expected .. expected + 3, set in the style (face, weight, heading or not) the paper's first three
// consecutive numbers share (G2); a number 12 pt right of the last is an indented step. Paper 2 starts at its cover or a
// restart at 1 (G3). The answer pages after the questions go to those a direction sends there (G17).

import { roundEven, type Box } from "../core/geom.ts";
import { median } from "../core/stats.ts";
import { choiceNamed, compact, pagesNamed, vocabulary } from "../core/vocabulary.ts";
import { choices, orBetweenParts } from "./choices.ts";
import { divider, linesOf, wordsIn, type IxDoc } from "./doc.ts";
import { coverPage, covers, headings, paperOf, sections, TITLE_MARKS, type Heading } from "./headings.ts";
import { candidates, CHOOSE, numberedBand, ONE_TASK, twoColumn, type Anchor, type Candidate } from "./numbers.ts";
import { indexOverrides, questionsAt } from "./overrides.ts";
import { regionsFor, setUp, widened } from "./questionregions.ts";
import { reach } from "./regions.ts";
import { readSources } from "./sources.ts";
import { byMarks } from "./aftermarks.ts";
import { marksColumn } from "./marks.ts";
import { afterLastMarks, caseStudies, giveStudies, leadIns, sectionLeads, within } from "./studies.ts";

export interface Region { page: number; rect: [number, number, number, number] }
export interface Question {
  part: number; q: number; page: number; box: Box; regions: Region[]; text: string; section: number | null;
  title?: string;                                  // a heading's title ("Climate change": G13)
  context?: { section?: string; part?: string };   // the titles of the section and part headings it is printed under
                                                    // (History's "The Wars of Independence, 1286–1328": G15)
  sectionKey?: string; partKey?: string;            // (in memory) its section heading's number and part heading's letter
                                                    // ("SECTION 3", "(1)"; "Part D"): a credit names them
  sources?: { n: string; regions: Region[]; part?: string }[];   // the sources it names, each its block's regions and the part
                                                    // naming it where a part does (G16)
  principles?: string[];                            // the scheme's marking principles its parts' types take (principles.ts)
  alternatives?: boolean;                           // its lettered parts are alternatives, one answered (G14: a "lettered" choice phrase)
  either?: boolean;                                 // its bare A and B are, a rubric naming it (G14: a "named" choice phrase)
  answerPages?: number;                             // its share of the answer pages after the paper's questions, a direction
                                                    // sending it there (G17)
  answerArea?: Region[];                            // the pages it is answered on after its paper's tasks (G17: "ANSWER SPACE")
  whole?: true;                                     // a passage translated whole, numbered by none: its parts the scheme's blocks
  unnumbered?: true;                                // a piece of writing numbered by none (its task's length)
}
/** a choice a paper gives (G14): a candidate answers k of the groups, each a list of question numbers of the part */
export interface Choice { part: number; k: number; of: number[][] }
const PART_LETTER = /^PART\s+([A-Z])\s*[—–―-]/u;
const INDENT = 12;           // pt: a number this far right of the last is a numbered step inside a question
const HOME = 2;                     // pt: a heading this near the paper's first stands at the margin
const TOTAL_ANY = /^Total marks\s*[—–―-]\s*\p{Nd}/iu;
export function findQuestions(ix: IxDoc): { questions: Question[]; choices: Choice[]; lettered: Set<string>; numbers: { face: string; bold: boolean; x: Partial<Record<0 | 1, number>> } | null; twoColumn: number[]; gutters: number[] } {
  const v = vocabulary(ix.course).index, cover = new RegExp(v.cover), grid = new RegExp(v.grid), ends = new RegExp(v.ends, "i"), pageEnds = new RegExp(v.pageEnds, "i");
  const overrides = questionsAt(indexOverrides(ix.course), ix.doc.source.replace(/_paper$/, ""));   // (numbers placed by hand)
  const restarts = ix.series.parts >= 2, mcq = ix.series.mcq;
  const coverAfter = mcq ? mcq : 1, restartAfter = mcq ? mcq / 2 : 1;   // (G3: Paper 2 once Paper 1's questions are seen)
  const pageCands: { cands: Candidate[]; two: boolean; spans: [number, number][] | null }[] = [];
  let letter: string | null = null;                 // (the last part heading's letter, its lone "Question" not yet seen)
  let section = 1;                                  // (the paper's last "SECTION n" heading's number)
  const translate = new RegExp(v.translate), writeTask = new RegExp(v.writeTask, "u"), paperTwo = new RegExp(v.paperTwo, "i");
  let task = 0, numbered = false, chose = false, open: { p: number; x: number; y: number; h: number } | null = null;   // (writing tasks since the
                                                    // last cover, a number seen since, the first line after the last task's end)
  for (let p = 0; p < ix.pages; p++) {
    const page = ix.page(p), cands = candidates(page, v.questionWord, coverPage(ix, p));
    for (const [q, op, x, y] of overrides) {
      if (op !== p) continue;
      for (let i = cands.length - 1; i >= 0; i--) if (cands[i]!.q === q) cands.splice(i, 1);
      cands.push({ q, x, y, box: [x - 2, y - 2, x + (q > 9 ? 16 : 11), y + 11], face: "", bold: false, label: false, hand: true });
    }
    const covered = coverPage(ix, p);
    if (covered) { section = 1; task = 0; numbered = false; open = null; }
    numbered ||= !covered && cands.some((c) => c.x < page.w * 0.16);
    for (const l of linesOf(page)) {                // (a writing task numbered by none, its length its last line: from the first
      const t = l.text.trim(), w = l.words[0]!;      //  line after a cover's total, a section heading, a rubric's "Choose one of the
      const sec = /^SECTION\s+\p{Nd}/u.test(t);     //  following", an "OR" or the last task; numbered by its place after the cover
      if (sec) task = 0;                             //  or section heading)
      if (sec || TOTAL_ANY.test(t) || TITLE_MARKS.test(l.words.filter((v) => !v.furn).map((v) => v.text).join(" ")) || CHOOSE.test(t) || t === "OR") { open = null; continue; }   // (its total in
                                                    //  capitals too, N5 Spanish 2015's "TOTAL MARKS – 20" under its cover's; Higher ESOL's centred
                                                    //  "WRITING — 30 marks", on the margin's line in 2024)
      if (w.furn) continue;
      open ??={ p, x: w.box[0], y: w.box[1], h: w.box[3] - w.box[1] };
      const length = writeTask.test(t.replace("—", "–")), rubric: boolean = chose && length;    // (a length in a choice's rubric, before the next heading, is the rubric's:
      chose = ONE_TASK.test(t) || (chose && !rubric && !l.words.every((v) => v.bold));   //  Higher ESOL's "… for the task you choose")
      if (rubric || !length || numbered) continue;
      const c: Candidate = { q: ++task, x: open.x, y: open.y, box: [open.x - 12, open.y, open.x - 4, open.y + open.h], face: "", bold: false, label: false, hand: true, heading: true, unnumbered: true };
      (open.p === p ? cands : pageCands[open.p]!.cands).push(c);
      open = null;
    }
    if (covered) open = null;                       // (a cover's rubric starts no task on the next page: Higher ESOL's "Attempt
                                                    //  Part 1 and Part 2."; a page printing the total over its one task, N5
                                                    //  French's Writing, is read as a cover too)
    for (const l of linesOf(page)) {                // (a part's one question, numbered by none: its "Question"
      const t = l.text.trim(), w = l.words[0]!;      //  heading alone at the margin, numbered by the part's letter, AH
      const head = PART_LETTER.exec(t);              //  English's Textual Analysis; a passage to translate whole, by its section's,
      const sec = /^SECTION\s+(\p{Nd}{1,2})\b/u.exec(t);   //  on a page repeating its cover's total too)
      if (sec && !covered) section = Number(sec[1]);
      if (translate.test(t) && !w.furn) cands.push({ q: section, x: w.box[0], y: w.box[1], box: [w.box[0] - 12, w.box[1], w.box[0] - 4, w.box[3]], face: "", bold: false, label: false, hand: true, heading: true, whole: true });
      else if (covered) continue;
      else if (head) letter = head[1]!;
      else if (letter && t === v.questionWord && w.box[0] < page.w * 0.16 && !w.furn) {
        const q = letter.charCodeAt(0) - 64;
        cands.push({ q, x: w.box[0], y: w.box[1], box: w.box, face: "", bold: w.bold, label: false, hand: true, heading: true });
        letter = null;
      }
    }
    const two = twoColumn(ix, page, cands);        // (the right column's zone only on a two-column page: a table's
    pageCands.push({ cands: two ? cands : cands.filter((c) => c.x < page.w * 0.16), two, spans: two ? divider(page).spans ?? numberedBand(page, cands) : null });   // "4." elsewhere)
  }
  if (restarts) {                                  // (a whole paper with one unnumbered question under a TITLE_MARKS heading:
    const covs = covers(ix);                       //  Higher Media's Paper 2, "THE ROLE OF MEDIA — 20 marks / Attempt the question")
    covs.forEach((c0, ci) => {
      const c1 = covs[ci + 1] ?? ix.pages;
      if (c0 === 0 || pageCands.slice(c0, c1).some((pc) => pc.cands.length)) return;
      for (let p = c0 + 1; p < c1; p++) {
        const allLines = linesOf(ix.page(p));
        const hi = allLines.findIndex((l) => TITLE_MARKS.test(l.words.filter((w) => !w.furn).map((w) => w.text).join(" ")));
        if (hi < 0 || !allLines.slice(hi + 1, hi + 5).some((l) => /^Attempt\s+the\s+question\b/i.test(l.text.trim()))) continue;
        const first = allLines.slice(hi + 1).find((l) => l.words.some((v) => !v.furn)) ?? allLines[hi]!;
        const w = first.words.find((v) => !v.furn)!;
        pageCands[p]!.cands.push({ q: 1, x: w.box[0], y: w.box[1], box: [w.box[0] - 12, w.box[1], w.box[0] - 4, w.box[3]], face: "", bold: false, label: false, hand: true, heading: true, unnumbered: true });
        break;
      }
    });
  }
  const studies = caseStudies(ix, sections(ix));   // (a case study's own numbered lists are no questions')
  for (let p = 0; p < ix.pages; p++) pageCands[p]!.cands = pageCands[p]!.cands.filter((c) => !studies.some((b) => within(b, p, c.y)));
  const anchorsWith = (style: { face: string; bold: boolean; heading: boolean; prefixed: boolean } | null): Anchor[] => {
    const anchors: Anchor[] = [];
    let expected = 1, part = 1;
    for (let p = 0; p < ix.pages; p++) {
      const txt = ix.text(p), page = ix.page(p), { cands, two, spans } = pageCands[p]!;
      if (restarts && paperTwo.test(txt) && p > 3 && expected > coverAfter && part === 1 && txt.includes(v.paperTwoWith)) { part = 2; expected = 1; }
      if (!anchors.length && cover.test(txt)) continue;   // (an old cover numbers its instructions too)
      if (grid.test(txt)) continue;                    // (so does an answer grid's page of instructions, wherever it is
                                                    //  bound: AH Biology 2017's booklet after Section 1)
      const placed = cands.map((c) => {
        const col: 0 | 1 = two && c.x > page.w * 0.42 ? 1 : 0;
        let isTwo = two, zone = 0, wide = false;
        if (spans) {
          const inside = spans.find(([t, b]) => t - 10 < c.y && c.y < b);
          if (inside) zone = inside[0];
          else if (col === 1) zone = Math.max(0, ...spans.filter(([t]) => t <= c.y).map(([t]) => t));
          else { isTwo = false; wide = true; zone = c.y; }
        }
        return { ...c, page: p, part, col, two: isTwo, zone, wide };
      }).sort((a, b) => a.zone - b.zone || a.col - b.col || a.y - b.y);
      for (const c of placed) {
        const last = anchors[anchors.length - 1];
        const newSection = !!c.prefix && !!last?.prefix && c.prefix !== last.prefix;
        if (restarts && c.q === 1 && expected > (part === 1 ? restartAfter : 2) && part < ix.series.parts && last && (p > last.page || newSection)) { part++; expected = 1; }   // (a third section
                                                    // numbered from 1 again: old Higher Biology's Section C; or a new section letter: old AH Applied Mathematics' A1/B1)
        if (last && last.part === part && newSection) continue;   // (a number from another section letter never runs on the current one)
        const at = (q: number) => placed.some((o) => o.q === q && Math.abs(o.x - c.x) <= HOME);
        const setRight = c.q === expected && last !== undefined && last.page < p && at(c.q + 1) && !at(c.q - 1);   // (a page of questions set right round a
                                                    // passage's line numbers, N5 English 2016's Q33-36: the page's first, the next under it at its x, no list
                                                    // counting up to it: Higher Biology 2026 Q2's statements "1." to "4.")
        if (last && last.part === part && !(c.col || c.two || last.col || last.two || c.hand || setRight) && c.x - last.x > INDENT && !(c.heading && (Math.abs(c.x - anchors[0]!.x) <= HOME || (p > last.page && c.x < page.w * 0.16)))) continue;   // (one
                                                    // placed by hand stands where it is: old Human Biology 2013's page set 20 pt right; a
                                                    // heading where the first stood is no step of a list: N5 Modern Studies 2026 sets Q7's sources' page 14 pt left,
                                                    // and Q8 after it stands back at the margin; N5 Geography's indented rubric list of its headings stays out)
        const sole = c.heading && c.q === expected && !placed.some((o) => o !== c && o.q === c.q);   // (the only number of the one expected:
                                                    // Higher ESOL 2023's "Question 17: Match each person …" among "16." and "18.")
        if (style && !c.hand && (!!c.heading !== style.heading && !sole || !!c.prefix !== style.prefixed)) continue;   // (a paper numbering by headings or section letters: no "1." of a list)
        if (style && c.face && c.face !== style.face && !(c.q === expected && c.label)) continue;   // (the face: a paper's
                                                    // weight varies, N5 Physics 2014's "2." printed regular)
        if (style && c.face && c.bold !== style.bold && c.q !== expected) continue;   // (the weight only for the number
                                                    // expected: a list's regular "4." inside AH Biology 2019 Q2 is none)
        if (expected <= c.q && c.q <= expected + 3) { anchors.push({ ...c, part }); expected = c.q + 1; }
      }
    }
    return anchors;
  };
  // (G2: the style the paper's first three consecutive numbers share, then every number in it)
  const loose = anchorsWith(null);
  let style: { face: string; bold: boolean; heading: boolean; prefixed: boolean } | null = null;
  for (let i = 0; i + 2 < loose.length && !style; i++) {
    const [a, b, c] = [loose[i]!, loose[i + 1]!, loose[i + 2]!];
    if (b.q === a.q + 1 && c.q === b.q + 1 && b.part === a.part && c.part === a.part && a.face && a.face === b.face && b.face === c.face
      && !!a.heading === !!b.heading && !!b.heading === !!c.heading && !!a.prefix === !!b.prefix && !!b.prefix === !!c.prefix) style = { face: a.face, bold: a.bold, heading: !!a.heading, prefixed: !!a.prefix };
  }
  if (!style && loose[0]?.face) style = { face: loose[0].face, bold: loose[0].bold, heading: !!loose[0].heading, prefixed: !!loose[0].prefix };   // (else the first number's: AH
  const anchors = style ? anchorsWith(style) : loose;                                 // Computing Science 2017's boxed steps)
  // regions
  const zones = new Map<number, Set<number>>();
  for (const a of anchors) (zones.get(a.page) ?? zones.set(a.page, new Set()).get(a.page)!).add(a.zone);
  const starts = sections(ix), heads = headings(ix), paperAt = paperOf(ix, anchors);
  const stops = [...starts, ...heads.filter((h) => h.kind === "part")].sort((s, t) => s.page - t.page || s.y - t.y);
  const marksOver = new Map<Question, Heading>();
  const questions: Question[] = anchors.map((a, i) => {
    const nxt = anchors[i + 1] ?? null, cut = stops.find((s) => (s.page > a.page || (s.page === a.page && s.y > a.box[3]))
      && (!nxt || s.page < nxt.page || (s.page === nxt.page && s.y < nxt.box[1]))) ?? null;   // (the next section's or part's heading before the next question)
    const inPaper = starts.filter((s) => paperAt(s.page) === paperAt(a.page));
    const q: Question = { part: a.part, q: a.q, page: a.page, box: a.box, regions: regionsFor(ix, pageCands, zones, a, nxt, ends, pageEnds, cut),
      text: "", section: inPaper.length ? Math.max(1, ...inPaper.filter((s) => s.page < a.page || (s.page === a.page && s.y <= a.y)).map((s) => s.n)) : null,
      ...(a.title ? { title: a.title } : {}), ...(a.whole ? { whole: true as const } : {}), ...(a.unnumbered ? { unnumbered: true as const } : {}) };
    if (cut && "mark" in cut && cut.mark) marksOver.set(q, cut);
    return q;
  });
  const parted = heads.some((h) => h.kind === "part");
  for (const q of questions) {                     // (G15: its section's and part's titles, in a paper organised in parts; its own paper's)
    if (!parted) break;
    const before = heads.filter((h) => (h.page < q.page || (h.page === q.page && h.y <= q.box[1])) && paperAt(h.page) === paperAt(q.page));
    const sec = before.filter((h) => h.kind === "section").at(-1), part = before.filter((h) => h.kind === "part" && (!sec || h.page > sec.page || (h.page === sec.page && h.y > sec.y))).at(-1);
    if (sec || part) q.context = { ...(sec ? { section: sec.title } : {}), ...(part ? { part: part.title } : {}) };
    if (sec) q.sectionKey = sec.key;
    if (part) q.partKey = part.key;
  }
  setUp(ix, questions, anchors);
  leadIns(ix, questions);
  for (const q of questions) { q.regions = widened(ix, q.regions); for (const r of q.regions) reach(ix, r, true); }   // (rule B4)
  for (const [q, h] of marksOver) q.regions.push({ page: h.page, rect: [h.mark![0] - 1, h.mark![1], h.mark![2] + 1, h.mark![3]] });
  for (const q of questions) q.text = q.regions.map((r) => wordsIn(ix.page(r.page), r.rect).map((w) => w.text).join(" ")).join(" | ");
  giveStudies(ix, questions, studies, starts);
  readSources(ix, questions, heads);               // (G16: the sources cut out of the questions' regions)
  if (ix.series.layout === "current" && byMarks(ix.course)) afterLastMarks(ix, questions, marksColumn(ix));
  giveStudies(ix, questions, sectionLeads(ix, questions, starts, studies, heads), [...starts, ...heads.filter((h) => h.kind === "part")], true);
  for (const q of questions) q.text = q.regions.map((r) => wordsIn(ix.page(r.page), r.rect).map((w) => w.text).join(" ")).join(" | ");
  const xs: [number[], number[]] = [[], []];
  for (const a of anchors) xs[(a.page % 2) as 0 | 1].push(a.box[0]);
  const x: Partial<Record<0 | 1, number>> = {};
  for (const p of [0, 1] as const) if (xs[p].length) x[p] = roundEven(median(xs[p]), 2);
  const twoPages = pageCands.flatMap((c, p) => (c.two ? [p] : [])), gutters = twoPages.filter((p) => !pageCands[p]!.spans);
  const lead = style ?? (anchors.length ? anchors[0]! : null);
  const lettered = new Set<string>();
  for (const q of questions) if (orBetweenParts(ix, q)) { lettered.add(`${q.part}_${q.q}`); q.alternatives = true; }
  const vocab = vocabulary(ix.course);               // (G14: the choice directions, phrases of the fixed list: "[Now attempt either
  for (let p = 0; p < ix.pages; p++) for (const line of linesOf(ix.page(p))) {   //  question 29(a) OR 29(b)]", "Questions 7 and
    const named = choiceNamed(vocab, compact(line.words.map((w) => w.text).join("")));   //  8 each contain a choice")
    if (!named) continue;
    for (const n of named.kind === "lettered" ? named.numbers.slice(0, 1) : named.numbers) {
      const q = questions.find((x) => x.q === n && x.page >= p - 1);
      if (!q) continue;
      if (named.kind === "named" && !/\bOR\s+\(b\)/.test(q.text)) q.either = true;
      else { lettered.add(`${q.part}_${q.q}`); q.alternatives = true; }
    }
  }
  answerPages(ix, questions);
  const given = choices(ix, questions, starts, heads);
  answerAreas(ix, questions, given);
  return { questions, choices: given, lettered, numbers: lead ? { face: lead.face, bold: lead.bold, x } : null, twoColumn: twoPages, gutters };
}

/** G17: the pages headed "ANSWER SPACE" straight after a paper's last question: the answer area of that question, or of
 *  each task of the choice it ends (Higher languages' two scenarios, one set of pages for whichever is chosen) */
function answerAreas(ix: IxDoc, questions: Question[], given: readonly Choice[]): void {
  const head = new RegExp(vocabulary(ix.course).index.answerArea);
  questions.forEach((q, i) => {
    if (questions[i + 1]?.part === q.part) return;
    const area: Region[] = [];
    for (let p = q.regions.at(-1)!.page + 1; p < ix.pages && head.test(ix.furnitureText(p)); p++) { const page = ix.page(p); area.push({ page: p, rect: [24, page.top, page.w - 24, page.bottom] }); }
    if (!area.length) return;
    const tasks = given.find((c) => c.part === q.part && c.of.some((g) => g.includes(q.q)))?.of.flat() ?? [q.q];
    for (const t of questions) if (t.part === q.part && tasks.includes(t.q)) t.answerArea = area;
  });
}

/** G17: the answer pages after the paper's questions, headed "SPACE FOR ANSWERS" (not its additional space), shared by
 *  the questions a direction sends there ("Write your answers to questions 9 and 10 on the following pages",
 *  Environmental Science's; "Questions 1 and 2 should be attempted on the blank pages which follow", old Higher
 *  Biology's Section C): each its share, rounded up (Higher Environmental Science's four, two each). A paper printed
 *  without them gives none (revised Higher Human Biology 2012's) */
function answerPages(ix: IxDoc, questions: Question[]): void {
  const v = vocabulary(ix.course), head = new RegExp(v.index.answerPage, "i");
  const from = Math.max(-1, ...questions.flatMap((q) => q.regions.map((r) => r.page))) + 1;
  let n = 0;
  while (from + n < ix.pages && head.test(ix.furnitureText(from + n))) n++;
  if (!n) return;
  for (let p = 0; p < ix.pages; p++) for (const line of linesOf(ix.page(p))) {
    const named = pagesNamed(v, compact(line.words.map((w) => w.text).join("")));
    if (!named) continue;
    for (const k of named) {
      const q = questions.find((x) => x.q === k && x.page >= p - 1);
      if (q) q.answerPages = Math.ceil(n / named.length);
    }
  }
}
