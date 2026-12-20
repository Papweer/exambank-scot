// Each paper's classification facts (docs/converter/2_index.md, "Marks and facts"): every question's
// type and marks, and its marked parts with their marks, read twice (the paper's marks column, the scheme's "Max mark"
// column) and checked by one condition; the old layout's totals under each question and the paper's printed totals
// checked too.
//   readFacts(paper, ms, questions, schemes, parts, fixes) -> { facts, problems }

import type { Box } from "../core/geom.ts";
import type { IxDoc } from "./doc.ts";
import { marksColumn, paperMarks, paperNumbers, partTotal, schemeNumbers, type MarkWord } from "./marks.ts";
import { headings, type Heading } from "./headings.ts";
import { isAlternative } from "./labels.ts";
import type { QuestionParts } from "./parts.ts";
import type { Choice, Question, Region } from "./questions.ts";
import type { SchemeQuestion } from "./scheme.ts";

interface PartFacts { label: string; marks: number | null }
export interface QuestionFacts {
  part: number; q: number; type: "mcq" | "written"; marks: number; parts: PartFacts[];
  partTotals?: { page: number; box: Box; value: number }[];   // its part's or section's totals printed in its regions (H)
  apart?: true;                     // its regions print no mark: its rubric's or its section heading's
}
export type Fixes = Record<string, Record<string, Record<string, number | null>>>;

/** the marks a cover's total leaves out because the candidate answers one of two */
function either(text: string): number {
  let own = 0;
  const seen = new Map<string, number>();
  for (const m of text.matchAll(/SECTION (\d)\s*[—–-]\s*(\d+)\s*marks\s*(?:Candidates should )?attempt EITHER(?!\s+(?:question|part\b))/gi)) seen.set(m[1]!, Number(m[2]));   // (an
                                                    // EITHER naming questions or parts is a choice the totals read: G14, questions.ts)
  for (const n of seen.values()) own += n;
  return own;
}

/** the marks of the questions a candidate leaves unanswered by the paper's choices (G14), per part: of each choice's
 *  groups, all but the k with most marks, a group's marks its own answered ones (the choices nested in it applied
 *  first: AH History's two essays of five in each of its ten sections, one section answered); marks(q) a question's */
export function unanswered(choices: readonly Choice[], marks: (part: number, q: number) => number): Map<number, number> {
  const out = new Map<number, number>();
  const within = (c: Choice, g: readonly number[]) => c.of.flat().every((q) => g.includes(q));
  const all = (part: number, g: readonly number[]) => g.reduce((s, q) => s + marks(part, q), 0);
  /** a choice's marks unanswered: its groups not chosen whole, the chosen ones' own choices' */
  const lost = (c: Choice): number => {
    const each = c.of.map((g) => ({ all: all(c.part, g), answered: answeredIn(c, g) })).sort((a, b) => b.answered - a.answered);
    return each.reduce((s, g, i) => s + (i < c.k ? g.all - g.answered : g.all), 0);
  };
  const answeredIn = (outer: Choice, g: readonly number[]): number => {   // (a choice as wide as g is inside it: AH History's two
    const inner = choices.filter((c) => c !== outer && c.part === outer.part && within(c, g));   //  essays of five, their field's issues)
    const top = inner.filter((c) => !inner.some((o) => o !== c && within(c, o.of.flat()) && !within(o, c.of.flat())));
    return all(outer.part, g) - top.reduce((s, c) => s + lost(c), 0);
  };
  const parts = new Set(choices.map((c) => c.part));
  for (const part of parts) {
    const mine = choices.filter((c) => c.part === part);
    const top = mine.filter((c) => !mine.some((o) => o !== c && o.of.some((g) => within(c, g))));
    out.set(part, top.reduce((s, c) => s + lost(c), 0));
  }
  return out;
}

/** each alternative's marks, by its letter (a question answered by one of them: labels.ts isAlternative) */
function alternativeMarks(parts: PartFacts[]): Map<string, number> {
  const out = new Map<string, number>();
  if (parts.every((p) => isAlternative(p.label))) for (const p of parts) { const a = p.label.split(".")[0]!; out.set(a, (out.get(a) ?? 0) + (p.marks ?? 0)); }
  return out;
}

/** a question's marks: its parts' sum, or one alternative's where a candidate answers one */
function answered(parts: PartFacts[]): number {
  const alts = alternativeMarks(parts);
  return alts.size > 1 ? Math.max(...alts.values()) : parts.reduce((s, p) => s + (p.marks ?? 0), 0);
}

/** the marks the paper prints for each part: its covers in order, else its sections' headings, else the series' own */
function printedTotals(ix: IxDoc, questions: readonly Question[]): Map<number, number> {
  const parts = [...new Set(questions.map((q) => q.part))].sort((a, b) => a - b);
  const pages = Array.from({ length: ix.pages }, (_, p) => ix.text(p)), covers: [number, number][] = [];
  pages.forEach((text, pi) => {
    for (const m of text.matchAll(/Total marks\s*[—–-]\s*(\d+)/g)) {   // (the same total again with no question between: its
      const last = covers.at(-1);                    //  paper's first page repeating its cover's; else another paper's: AH English's two of 20)
      if (!last || last[1] !== Number(m[1]) || questions.some((q) => q.page > last[0] && q.page < pi)) covers.push([pi, Number(m[1])]);
    }
  });
  const out = new Map<number, number>();
  if (covers.length === parts.length) {
    const ends = [...covers.slice(1).map(([pi]) => pi), pages.length];
    parts.forEach((part, i) => out.set(part, covers[i]![1] + either(pages.slice(covers[i]![0], ends[i]).join(" "))));
    return out;
  }
  for (const m of pages.join(" ").matchAll(/SECTION (\d)\s*[—–-]\s*(\d+)\s*marks/g)) out.set(Number(m[1]), Number(m[2]));
  if (out.size) return out;
  const marked = headings(ix).filter((h) => h.kind === "section" && h.marks !== undefined);
  const headed = (part: number) => {               // (a part printing its marks in its section's heading over its first question)
    const i = questions.findIndex((q) => q.part === part), first = questions[i]!, prev = questions[i - 1];
    const after = (h: Heading) => !prev || h.page > prev.page || (h.page === prev.page && h.y > prev.box[1]);
    return marked.some((h) => after(h) && (h.page < first.page || (h.page === first.page && h.y < first.box[1])));
  };
  covers.forEach(([pi, total], i) => {              // (fewer totals than parts: each its paper's one part not heading its own marks,
    const end = covers[i + 1]?.[0] ?? pages.length;   //  old Higher French's Directed Writing beside its Writing; a paper of two
    const held = [...new Set(questions.filter((q) => q.page >= pi && q.page < end).map((q) => q.part))].filter((part) => !headed(part));   //  parts
    if (covers.length < parts.length && held.length === 1 && !out.has(held[0]!)) out.set(held[0]!, total);   //  heading theirs, none:
  });                                               //  Higher English's Paper 2)
  if (out.size) return out;
  const marks = ix.series.marks;
  if (typeof marks === "number" && parts.length === 1) out.set(parts[0]!, marks);
  return out;
}

/** what a rubric says each question is worth ("Answer ONE question. Each question is worth 20 marks.": old Higher
 *  History's Paper 1, old AH History's Part 1 essays, whose numbers print none), for each question of the part it is
 *  printed in, under it; and a section's heading's marks for its one question ("SECTION 2 — KNOWLEDGE AND DOUBT — 20
 *  marks": Higher Philosophy 2016's essays), or for each of its questions where the candidate chooses k of them all, its
 *  marks over k ("SECTION 2 — CRITICAL ESSAY — 20 marks / Attempt ONE question": Higher English); and in a paper whose
 *  questions print no mark, its cover's total over the questions its choices leave answered: "part_q" -> marks */
function worthEach(ix: IxDoc, questions: readonly Question[], choices: readonly Choice[], printed: (q: Question) => number[]): Map<string, number> {
  const prints = (q: Question) => printed(q).length > 0;
  const said: { page: number; y: number; marks: number }[] = [], out = new Map<string, number>();
  for (let p = 0; p < ix.pages; p++) for (const w of ix.page(p).words) if (/^Each$/.test(w.text)) {
    const line = ix.page(p).words.filter((o) => Math.abs((o.box[1] + o.box[3]) / 2 - (w.box[1] + w.box[3]) / 2) < 3 && o.box[0] >= w.box[0]).sort((a, b) => a.box[0] - b.box[0]).map((o) => o.text).join(" ");
    const m = /^Each question is worth (\p{Nd}{1,2}) marks\b/u.exec(line);
    if (m) said.push({ page: p, y: w.box[1], marks: Number(m[1]) });
  }
  for (const q of questions) {
    const before = said.filter((s) => s.page < q.page || (s.page === q.page && s.y < q.box[1])).at(-1);
    const after = before && questions.find((o) => o.page > before.page || (o.page === before.page && o.box[1] > before.y));
    if (before && after?.part === q.part) out.set(`${q.part}_${q.q}`, before.marks);   // (its own part's rubric only)
  }
  const heads = headings(ix).filter((h) => h.kind === "section"), after = (q: Question, h: { page: number; y: number }) => q.page > h.page || (q.page === h.page && q.box[1] > h.y);
  heads.forEach((h, i) => {
    const next = heads[i + 1], mine = questions.filter((q) => after(q, h) && (!next || !after(q, next)));
    if (!h.marks || !mine.length) return;
    const ns = mine.map((q) => q.q), c = mine.length === 1 ? { k: 1 } : choices.find((c) => c.part === mine[0]!.part && c.of.length === ns.length && c.of.every((g) => g.length === 1 && ns.includes(g[0]!)));
    if (c && h.marks % c.k === 0) for (const q of mine) if (!out.has(`${q.part}_${q.q}`)) out.set(`${q.part}_${q.q}`, h.marks / c.k);
  });
  for (const [part, total] of printedTotals(ix, questions)) {   // (a paper printing
    const mine = questions.filter((q) => q.part === part);                                                          //  no question's mark:
    if (!mine.length || mine.some(prints)) continue;                                                                 //  its total over the
    const answered = mine.length - (unanswered(choices.filter((c) => c.part === part), () => 1).get(part) ?? 0);    //  questions its choices
    if (answered > 0 && total % answered === 0) for (const q of mine) if (!out.has(`${q.part}_${q.q}`)) out.set(`${q.part}_${q.q}`, total / answered);   //  leave
  }                                                                                                                  //  answered: AH English)
  for (const c of choices) {                        // (a task of a choice printing no mark: the one its others print, Higher ESOL's
    const qs = c.of.flatMap((g) => questions.filter((q) => g.length === 1 && q.part === c.part && q.q === g[0] && q.unnumbered));   //  Task 2 under
    const marks = new Set(qs.filter(prints).map((q) => printed(q).join()));                                                         //  Part 2's "15")
    if (qs.length === c.of.length && marks.size === 1 && printed(qs.find(prints)!).length === 1) for (const q of qs) if (!prints(q)) out.set(`${q.part}_${q.q}`, printed(qs.find(prints)!)[0]!);
  }
  return out;
}

/** an old AH Mathematics scheme's question total under its number, "(7)", or by part, "(3,4)" */
function schemeTotals(ms: IxDoc, regions: Region[]): number[] {
  const r = regions[0];
  if (!r) return [];
  const page = ms.page(r.page), [, y0, , y1] = r.rect, mid = (b: readonly number[]) => (b[1]! + b[3]!) / 2;
  const num = [...page.words].sort((a, b) => a.box[1] - b.box[1]).find((w) => y0 <= mid(w.box) && mid(w.box) <= y1 && /^\p{Nd}{1,2}\.$/u.test(w.text) && w.box[0] < page.w * 0.2);
  if (!num) return [];
  const under = [...page.words].sort((a, b) => Math.round(a.box[1]) - Math.round(b.box[1]) || a.box[0] - b.box[0])
    .filter((w) => Math.abs(w.box[0] - num.box[0]) < 8 && num.box[3] - 2 < w.box[1] && w.box[1] < num.box[3] + 40).map((w) => w.text).join(" ");
  const m = /^\((\p{Nd}{1,2}(?:\s*,\s*\p{Nd}{1,2})*)\)/u.exec(under);
  return m ? m[1]!.split(/\s*,\s*/).map(Number) : [];
}

export function readFacts(ix: IxDoc, ms: IxDoc | null, questions: Question[], schemes: SchemeQuestion[], parts: Map<string, QuestionParts>, fixes: Fixes, choices: readonly Choice[] = [],
  lettered: ReadonlySet<string> = new Set(), cut: ReadonlySet<number> = new Set()):   // (cut: parts a question was removed from for copyright)
  { facts: QuestionFacts[]; problems: string[] } {
  const paper = ix.doc.source, modern = ix.series.layout === "current", column = marksColumn(ix), problems: string[] = [];
  const scheme = (q: Question) => schemes.find((s) => s.part === q.part && s.q === q.q)?.regions ?? [];
  const sum = (xs: number[]) => xs.reduce((s, n) => s + n, 0);
  const lastOf = new Map(questions.map((q) => [q.part, q.q])), alone = (q: Question) => questions.filter((o) => o.part === q.part).length === 1;
  const totalled = new Set(questions.filter((q) => !modern && (q.q !== lastOf.get(q.part) || alone(q)) && paperNumbers(ix, q.regions, column, true).length).map((q) => q.part));   // (the
                                                    // sections printing totals under their questions: old Higher Biology's C, not its B)
  const worth = worthEach(ix, questions, choices, (q) => paperNumbers(ix, q.regions, column)), out: QuestionFacts[] = [];
  for (const e of questions) {
    if (ix.course.isMcq(paper.replace(/_paper$/, ""), e.part, e.q)) { const m = ix.series.mcq_marks ?? 1; out.push({ part: e.part, q: e.q, type: "mcq", marks: m, parts: [{ label: "q", marks: m }] }); continue; }
    const key = `${e.part}_${e.q}`, entry = parts.get(key), indexed = entry?.parts ?? [], labels = indexed.map((p) => p.label);
    const rows = new Map<string, Region[]>();
    for (const [l, rs] of entry?.ms ?? []) {         // (a scheme row the paper prints no label for: its nearest printed ancestor's)
      let label = l;
      while (label && !labels.includes(label)) label = label.includes(".") ? label.slice(0, label.lastIndexOf(".")) : "";
      if (label && rs.length) rows.set(label, [...(rows.get(label) ?? []), ...rs]);
    }
    const regions = new Map(indexed.map((p) => [p.label, p.regions]));
    // the old layout's scheme row over parts the paper marks one by one, (A) 1 and (B) 2, none with a row of its own:
    // the parts marked (old Higher 2015 Q26 (b)(ii); the current layout's scheme decides, AH GC 2025 Q3 (a) one row)
    let marked = labels.filter((l) => rows.has(l)).flatMap((l) => {
      const kids = indexed.filter((p) => p.parent === l);
      const byPart = !modern && kids.length > 1 && !kids.some((k) => rows.has(k.label)) && !paperNumbers(ix, regions.get(l) ?? [], column).length
        && kids.every((k) => paperNumbers(ix, k.regions, column).length === 1);
      return byPart ? kids.map((k) => k.label) : [l];
    });
    if (!modern && marked.length) {                  // (a part the paper marks though the scheme's rows missed it, its sibling's found: its label
      const up = (l: string) => indexed.find((p) => p.label === l)?.parent ?? null;   //  inside a reprinted line, "Find (a)", old Higher Mathematics 2007 MS Q3)
      for (const l of labels) if (!marked.includes(l) && !indexed.some((p) => p.parent === l) && marked.some((m) => up(m) === up(l)) && paperNumbers(ix, regions.get(l) ?? [], column).length === 1) marked.push(l);
    }
    if (!marked.length) marked = ["q"];
    const stemMarks = indexed.length ? paperNumbers(ix, entry?.stem ?? [], column) : [];
    if (indexed.length && !fixes[paper]?.[key] && stemMarks.length) marked = ["q"];   // (a stem with marks of its own: whole)
    const first = indexed[0]?.label;               // (a stem printing one mark before parts starting past (a) or (i):
    if (stemMarks.length === 1 && first && first !== "a" && first !== "i") problems.push(`${paper} ${key}: a missed label? The stem prints a mark and the first part found is (${first})`);   // AH Chemistry 2014 Q8)
    const own = (label: string): Region[] => {
      if (label === "q") return e.regions;
      const kin = labels.filter((p) => p === label || (p.startsWith(label + ".") && !marked.some((m) => m !== label && m.startsWith(label + ".") && (p === m || p.startsWith(m + ".")))));
      return kin.flatMap((k) => regions.get(k) ?? []);
    };
    let totals: number[] | null = modern ? [] : paperNumbers(ix, e.regions, column, true);
    if (!modern && !totalled.size && ms) { const byPart = schemeTotals(ms, scheme(e)); totals = byPart.length ? [sum(byPart)] : null; }
    else if (!modern && !totalled.has(e.part)) totals = null;
    const fixing = fixes[paper]?.[key] ?? {};
    marked = [...marked.filter((m) => fixing[m] !== null), ...Object.keys(fixing).filter((m) => !marked.includes(m) && fixing[m] !== null)];
    marked.sort((a, b) => (labels.includes(a) ? labels.indexOf(a) : -1) - (labels.includes(b) ? labels.indexOf(b) : -1));
    const parentOf = new Map(indexed.map((p) => [p.label, p.parent]));
    // a parent whose scheme row prints a mark its sub-parts' rows do not, the paper printing it: at its last sub-part
    // only, the parent marked whole (old Higher Geography 2013 Paper 2 Q2 (d): "20" after (d)(ii), the scheme's 20 at
    // (d)); at its first sub-part, whose row prints none, that sub-part's, the parent's row with it (2013 Q4 (c): "12"
    // at (c)(i), the scheme's 12 on (c)'s line over its "(i)")
    for (const up of [...marked]) {
      const kids = marked.filter((m) => parentOf.get(m) === up), mine = ms ? schemeNumbers(ms, rows.get(up) ?? []) : [];
      if (!kids.length || mine.length !== 1 || paperNumbers(ix, regions.get(up) ?? [], column).length) continue;
      const papers = kids.map((k) => paperNumbers(ix, own(k), column)), schemes = kids.map((k) => schemeNumbers(ms!, rows.get(k) ?? []));
      if (schemes.every((n) => !n.length) && papers.slice(0, -1).every((n) => !n.length) && papers.at(-1)!.join() === String(mine[0])) marked = marked.filter((m) => !kids.includes(m));
      else if (!schemes[0]!.length && papers[0]!.join() === String(mine[0])) {
        rows.set(kids[0]!, [...rows.get(up)!, ...rows.get(kids[0]!) ?? []]);
        marked = marked.filter((m) => m !== up);
      }
    }
    // a parent marked whole where the paper prints its mark at its last sub-part only, and the scheme's marks over the
    // sub-parts sum to it (old Human Biology 2013 Q3 (a): "2" under (ii), the scheme's 2 at (i); its revised paper's Q14
    // (a), the scheme's 1 and 1; Higher Geography 2026 Q10's "(a) describe …, and (b) comment …" with 10 at (b), its
    // scheme's row "(a) and (b)"): the question itself where every marked part is joined so
    for (const up of new Set(marked.map((m) => parentOf.get(m) ?? null))) {
      const kids = marked.filter((m) => (parentOf.get(m) ?? null) === up), whole = up ?? "q";
      if (marked.includes(whole) || kids.length < 2 || (up === null && kids.length !== marked.length)) continue;
      if (paperNumbers(ix, up === null ? entry?.stem ?? [] : regions.get(up) ?? [], column).length) continue;
      const papers = kids.map((k) => paperNumbers(ix, own(k), column)), mark = papers[papers.length - 1]!;
      if (mark.length !== 1 || papers.slice(0, -1).some((n) => n.length) || !ms || sum(kids.flatMap((k) => schemeNumbers(ms, rows.get(k) ?? []))) !== mark[0]) continue;
      marked = marked.flatMap((m) => (m === kids[0] ? [whole] : kids.includes(m) ? [] : [m]));
    }
    /** a scheme's mark at a sub-part's row is a total: of all its parent's sub-parts, or of it and those after it whose
     *  rows print none, their paper marks summed */
    const shared = (label: string, mark: number): boolean => {
      const kids = marked.filter((m) => parentOf.get(m) === parentOf.get(label)), at = kids.indexOf(label);
      let end = at + 1;
      while (end < kids.length && !schemeNumbers(ms!, rows.get(kids[end]!) ?? []).length) end++;
      return [kids, kids.slice(at, end)].some((run) => {
        const each = run.map((m) => paperNumbers(ix, own(m), column));
        return run.length >= 2 && each.every((n) => n.length === 1) && sum(each.map((n) => n[0]!)) === mark;
      });
    };
    const result: PartFacts[] = [];
    let apart = false;
    for (const label of marked) {
      const fixed = Object.hasOwn(fixing, label) ? fixing[label]! : undefined;
      let onPaper = paperNumbers(ix, own(label), column);
      const up = parentOf.get(label);
      if (!onPaper.length && up && !marked.includes(up) && indexed.find((p) => p.parent === up)?.label === label) onPaper = paperNumbers(ix, regions.get(up) ?? [], column);
      const inScheme = ms ? schemeNumbers(ms, label === "q" ? scheme(e) : rows.get(label) ?? []) : [];
      if (label === "q" && !onPaper.length && totals) onPaper = totals;
      if (label === "q" && !onPaper.length && worth.has(key)) { onPaper = [worth.get(key)!]; apart = true; }   // (its rubric's, "Each question is worth 20 marks")
      if (!modern && !onPaper.length && isAlternative(label) && !label.includes(".")) {   // (an alternative marked whole: the total
        const rs = own(label);                       //  printed in its own region, never the next one's just under it,
        onPaper = paperMarks(ix, rs, column, true).filter((m) => rs.some((r) => r.page === m.page && m.word.box[1] <= r.rect[3])).map((m) => m.value);
      }                                              //  revised AH Biology 2013 Q11)
      if (fixed === undefined && !onPaper.length && !inScheme.length) continue;   // (marked with another)
      let marks: number | null;
      if (fixed !== undefined && fixed !== null && (onPaper.length || inScheme.length) && !(onPaper.length && fixed === sum(onPaper))
        && !(inScheme.length && (fixed === sum(inScheme) || fixed === inScheme[0]))) problems.push(`${paper} ${key} ${label}: its marks override's ${fixed} is neither the paper's [${onPaper.join(", ")}] nor the scheme's [${inScheme.join(", ")}]`);   // (H: old
                                                    // Higher Mathematics 2009 P2 Q5's (b) and (c) swapped by hand)
      if (fixed !== undefined) marks = fixed;
      else if (onPaper.length === 1 && ((inScheme.length && (onPaper[0] === inScheme[0] || onPaper[0] === sum(inScheme) || 2 * onPaper[0]! === sum(inScheme))) || !inScheme.length)) marks = onPaper[0]!;   // (a total printed with its breakdown, N5 Art and Design's 8, 2 and 10)
      else if (onPaper.length > 1 && !modern && (!inScheme.length || sum(onPaper) === sum(inScheme) || sum(onPaper) === inScheme[0])) marks = sum(onPaper);
      else if (onPaper.length > 1 && inScheme.length && sum(onPaper) === sum(inScheme)) marks = sum(onPaper);
      else if (!onPaper.length && e.whole && inScheme.length === 1) { marks = inScheme[0]!; apart = true; }   // (a passage's block: the scheme's alone)
      else if (onPaper.length === 1 && inScheme.length === 1 && up && shared(label, inScheme[0]!)) marks = onPaper[0]!;   // (a run's total
                                                    // at its first row: Higher Biology 2023 Q15 A (i) and (ii), N5 Philosophy 2024 Q1 (d)'s threes)
      else { problems.push(`${paper} ${key} ${label}: paper [${onPaper.join(", ")}], scheme [${inScheme.join(", ")}]`); marks = null; }
      result.push({ label, marks });
    }
    const tops = new Map<string, number>();         // (G14: a question answered by one of its lettered parts, (a) or (b))
    if (lettered.has(key)) for (const r of result) { const t = r.label === "q" ? "q" : r.label.split(".")[0]!; tops.set(t, (tops.get(t) ?? 0) + (r.marks ?? 0)); }
    if (tops.size > 1 && new Set(tops.values()).size > 1) problems.push(`${paper} ${key}: its alternatives (a) and (b) are of ${[...tops].map(([a, n]) => `${a} ${n}`).join(", ")} marks`);
    const f: QuestionFacts = { part: e.part, q: e.q, type: "written", marks: tops.size > 1 ? Math.max(...tops.values()) : answered(result), parts: result, ...(apart ? { apart: true as const } : {}) };
    const alts = alternativeMarks(result);
    if (alts.size > 1 && new Set(alts.values()).size > 1) problems.push(`${paper} ${key}: its alternatives are of ${[...alts].map(([a, n]) => `${a} ${n}`).join(", ")} marks`);
    if (!f.marks) problems.push(`${paper} ${key}: no marks read`);   // (old AH Biology 2012 Q3's essay, its "(5)" missed, was
    out.push(f);                                    //  written as a question of none)
    const each = alts.size > 1 && totals !== null && totals.length === alts.size && totals.every((t) => t === f.marks);   // (a total under each alternative)
    const last = !questions.some((q) => q.part === e.part && q.q > e.q), partMarks = sum(out.filter((x) => x.part === e.part).map((x) => x.marks));
    const ofPart = totals !== null && partTotal(totals, last, f.marks, partMarks, cut.has(e.part));
    if (!modern) {                                  // (the part's totals the paper prints in its regions: H's one reading)
      const under: MarkWord[] = [], mine = (m: MarkWord) => e.regions.some((r) => r.page === m.page && m.word.box[1] <= r.rect[3]);   // (its
      const printed = paperMarks(ix, e.regions, column, true, under).filter(mine);   //  own, never the next one's under it: as the slots read them)
      const set = [...(partTotal(printed.map((m) => m.value), last, f.marks, partMarks, cut.has(e.part)) ? printed : []), ...under.filter(mine)];
      if (set.length) f.partTotals = set.map((m) => ({ page: m.page, box: m.word.box, value: m.value }));
    }
    if (!modern && totals !== null && (totals.length || marked.join() !== "q") && totals.join() !== String(f.marks) && !each && !ofPart) problems.push(`${paper} ${key}: ${f.marks} marks read, the paper prints [${totals.join(", ")}]`);
  }
  const left = unanswered(choices, (part, q) => out.find((f) => f.part === part && f.q === q)?.marks ?? 0);
  for (const c of choices) {                       // (a choice's groups alike: each the same marks, its own choices applied)
    const each = new Set(c.of.map((g) => g.reduce((s, q) => s + (out.find((f) => f.part === c.part && f.q === q)?.marks ?? 0), 0)
      - (unanswered(choices.filter((o) => o !== c && o.part === c.part && o.of.flat().every((q) => g.includes(q))), (part, q) => out.find((f) => f.part === part && f.q === q)?.marks ?? 0).get(c.part) ?? 0)));
    if (each.size > 1) problems.push(`${paper} part ${c.part}: a choice of ${c.k} of ${c.of.map((g) => g.join("-")).join(", ")} has groups of ${[...each].join(", ")} marks`);
  }
  const totalsMap = printedTotals(ix, questions);
  for (const [part, total] of totalsMap) {
    const got = sum(out.filter((f) => f.part === part).map((f) => f.marks)) - (left.get(part) ?? 0);
    if (got !== total && !cut.has(part)) problems.push(`${paper} part ${part}: ${got} marks read, the paper prints ${total}`);
  }
  const onePaper = ix.series.paper_numbers && new Set(ix.series.paper_numbers).size === 1;
  if (!totalsMap.size && typeof ix.series.marks === "number" && onePaper && !cut.size) {
    const got = sum(out.map((f) => f.marks)) - sum([...left.values()]);
    if (got !== ix.series.marks) problems.push(`${paper}: ${got} marks read, the paper is worth ${ix.series.marks}`);
  }
  return { facts: out, problems };
}
