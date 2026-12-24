// A paper read by its series' layout definition, as an index file (docs/converter/2_index.md, "The layout reader").
//   readByLayout(course, paper, names, layout?) -> { file, facts, problems } | null (null: its series has no definition).
//   A file with problems isn't to be used

import type { Course } from "../core/course.ts";
import type { Box } from "../core/geom.ts";
import { median } from "../core/stats.ts";
import { creditOverrides } from "../index/credits.ts";
import { onSoftware } from "../index/software.ts";
import { wordsIn, type IxDoc } from "../index/doc.ts";
import type { QuestionFacts } from "../index/facts.ts";
import { heldBoxes, unheld } from "../index/held.ts";
import { readLines } from "../index/lines.ts";
import { openDoc } from "../index/open.ts";
import type { QuestionParts } from "../index/parts.ts";
import type { Choice, Question } from "../index/questions.ts";
import { indexOverrides, labelsAt, topsAt } from "../index/overrides.ts";
import { indexFile, type IndexFile } from "../index/write.ts";
import { lookOf } from "../pdf/faces.ts";
import type { NameTable } from "../pdf/names.ts";
import { readCredits, creditSheets } from "./credits.ts";
import { BLANK, contentLines } from "./cut.ts";
import { layoutOf, type Layout } from "./layout.ts";
import { readPaper, worth, type ReadPaper } from "./paper.ts";
import { endLine, readScheme, type ReadScheme } from "./scheme.ts";
import { plain, readSheets } from "./sheets.ts";

const NUMBERED = /^\d/;
const UNREAD = new Set(["question", "key", "merge"]);   // the index's hand fixes this reader doesn't apply

function choicesOf(p: ReadPaper): Choice[] {
  if (!p.layout.choose) return [];
  const { part, layout: { choose: k } } = p;
  if (!p.layout.groups) return [{ part, k, of: p.questions.map((q) => [q.q]) }];
  return p.sections.filter((s) => s.groups.length).map((s) => ({ part, k, of: s.groups.map((g) => g.questions.map((q) => q.q)) }));
}

/** the printed lines that no region holds, on the pages with questions or scheme rows */
function leftOut(file: IndexFile, ix: IxDoc, ms: IxDoc | null, papers: readonly ReadPaper[], written: readonly ReadScheme[], last: string): string[] {
  const out = (doc: IxDoc, side: "paper" | "ms") => unheld(doc, heldBoxes(file, side));
  const heading = (l: { page: number; box: Box }) => papers.some((p) => p.headings.some((h) => h.page === l.page && Math.abs(h.y - l.box[1]) < 1));
  const spans = [...Map.groupBy(written, (s) => s.part).values()].map((of) => of.flatMap((s) => s.regions)).filter((rs) => rs.length);
  const under = spans.at(-1)?.at(-1), ends = !ms || !under ? [] : Array.from({ length: ms.pages - under.page }, (_, i) => endLine(contentLines(ms, under.page + i), last)).filter((l) => l);
  const say = (side: string) => (l: { page: number; text: string }) => `${side}, page ${l.page + 1}: "${l.text.slice(0, 80)}" in no region`;
  const asked = out(ix, "paper").filter((l) => papers.some((p) => p.first <= l.page && l.page <= p.last) && !heading(l) && !BLANK.test(l.text));
  const marked = ms ? out(ms, "ms").filter((l) => spans.some((of) => {
    const top = of[0]!, { page, rect: [, , , y] } = of.at(-1)!, foot = of === spans.at(-1) && ends[0] ? ends[0] : { page, y };
    return !BLANK.test(l.text) && top.page <= l.page && (l.page > top.page || l.box[3] >= top.rect[1]) && (l.page < foot.page || (l.page === foot.page && l.box[1] < foot.y - 1));
  })) : [];
  return [...asked.map(say("paper")), ...marked.map(say("scheme"))];
}

export function readByLayout(course: Course, paper: string, names: NameTable, layout: Layout | null = layoutOf(course, course.series(`${paper}_paper`).id, paper)): { file: IndexFile; facts: QuestionFacts[]; problems: string[] } | null {
  if (!layout) return null;
  const open = (source: string) => openDoc(course, source, names), sources = course.sources();
  const ix = open(`${paper}_paper`), msName = sources.includes(`${paper}_ms`) ? `${paper}_ms` : null, ms = msName ? open(msName) : null;
  const ov = indexOverrides(course), { papers, problems } = readPaper(ix, layout, (key) => topsAt(ov, paper, key, "paper"));
  const scheme = ms && papers.length ? readScheme(ms, layout, papers, (key) => ({
    tops: topsAt(ov, paper, key, "scheme"),
    labels: labelsAt(ov, paper, key, "scheme").map(([page, y, x, letter, roman]) => ({ page, at: [y, x], label: roman ?? letter ?? "" })),
    marks: (ov[paper]?.[key] ?? []).flatMap((o) => (o.kind === "marks" ? [o.part] : [])),
  })) : { key: [], written: [], problems: [] };
  problems.push(...scheme.problems);
  for (const [key, fixes] of Object.entries(ov[paper] ?? {})) for (const o of fixes) {
    if (o.kind === "marks") {
      const q = papers.flatMap((p) => p.questions.filter((q) => `${p.part}_${q.q}` === key))[0], got = o.part === "q" ? q && worth(q) : q?.parts.find((p) => p.label === o.part)?.marks;
      if (got !== o.marks) problems.push(`index_overrides.json, ${key}: ${o.part} is worth ${o.marks}, the paper prints ${got ?? "none"}`);
    }
    if (UNREAD.has(o.kind) || (o.kind === "label" && o.side === "paper")) problems.push(`index_overrides.json, ${key}: this reader doesn't apply "${o.kind}"`);
  }

  const questions: Question[] = [], facts: QuestionFacts[] = [], parts = new Map<string, QuestionParts>();
  for (const p of papers) for (const q of p.questions) {
    const n = NUMBERED.test(p.layout.question), [x, y, , y1] = q.number.box;
    const rows = scheme.written.find((s) => s.part === p.part && s.q === q.q)?.rows ?? [];
    for (const l of rows.length ? q.parts.toReversed() : []) {   // (one row answers all of a part's: Higher Mathematics 2023 Q4 (a))
      const over = q.parts.find((x) => x.label === l.parent);
      if (l.marks !== null && over && !rows.some((r) => r.label === l.label)) { over.marks = (over.marks ?? 0) + l.marks; l.marks = null; }
    }
    const sources = [...(p.passage.length ? [{ n: "case", regions: p.passage }] : []), ...q.sources.map((s) => ({ n: s.n, regions: s.regions, ...(s.part ? { part: s.part } : {}) }))];
    questions.push({
      part: p.part, q: q.q, page: q.page, box: n ? q.number.box : [x - 12, y, x - 4, y1], regions: q.regions, section: q.section?.n ?? null,
      text: q.regions.map((r) => wordsIn(ix.page(r.page), r.rect).map((w) => w.text).join(" ")).join(" | "),
      ...(q.group ? { context: { section: q.section!.title, part: q.group.title } } : {}), ...(sources.length ? { sources } : {}),
      ...(q.alternatives && !p.layout.either ? { alternatives: true } : {}), ...(p.answers.length && !p.layout.answers_to ? { answerArea: p.answers } : {}), ...(q.pages ? { answerPages: q.pages } : {}), ...(n ? {} : { unnumbered: true as const }),
    });
    const marked = q.marks === null ? q.parts.filter((l) => l.marks !== null) : [];
    facts.push({
      part: p.part, q: q.q, type: p.layout.mcq ? "mcq" : "written", marks: worth(q), parts: p.layout.cut?.includes(q.q) ? [] : marked.length ? marked.map((l) => ({ label: l.label, marks: l.marks })) : [{ label: "q", marks: worth(q) }],
      ...(!p.layout.groups && p.layout.choose ? { apart: true as const } : {}),
    });
    parts.set(`${p.part}_${q.q}`, {
      stem: q.stem, parts: q.parts.map((l) => ({ label: l.label, parent: l.parent, regions: l.regions, lab: { page: l.page, rect: l.box, text: l.text } })),
      ms: new Map(rows.map((r) => [r.label || "q", r.regions])), msLab: new Map(rows.flatMap((r) => r.labs)),
    });
  }
  const lines = readLines(ix, null, questions, parts, [], new Set()), supp = sources.includes(`${paper}_supp`) ? `${paper}_supp` : null;
  problems.push(...lines.problems);
  const booklet = supp && layout.sheets ? open(supp) : null, read = booklet ? readSheets(booklet, layout.sheets!, ix, questions, papers.length) : { sheets: [], problems: [] };
  if (supp && !layout.sheets) problems.push(`${supp}: the definition has no "sheets"`);
  const named = !supp && layout.sheets ? questions.find((q) => plain(q.text).toLowerCase().includes((layout.sheets!.said ?? layout.sheets!.title).toLowerCase())) : undefined;
  if (named) problems.push(`question ${named.q} names the booklet "${layout.sheets!.title}", which the paper doesn't have`);
  problems.push(...read.problems, ...(booklet ? creditSheets(booklet, layout.sheets!, read.sheets) : []));
  const credited = readCredits(ix, paper, papers, questions, creditOverrides(course)[`${paper}_paper`]);
  problems.push(...credited.problems);
  const numbered = papers.filter((p) => NUMBERED.test(p.layout.question)).flatMap((p) => p.questions), first = numbered[0]?.number;
  const xs = ([0, 1] as const).flatMap((side) => {
    const at = numbered.filter((q) => q.page % 2 === side).map((q) => q.number.box[0]);
    return at.length ? [[side, median(at)] as const] : [];
  });
  const file = indexFile({
    paper, ms: msName, supp, questions, choices: papers.flatMap(choicesOf), key: scheme.key,
    numbers: first ? { face: lookOf(first.family) ?? first.family, bold: first.bold, x: Object.fromEntries(xs) } : null,
    schemes: scheme.written.filter((s) => s.regions.length).map((s) => ({
      part: s.part, q: s.q, page: s.regions[0]!.page, y: s.regions[0]!.rect[1], regions: s.regions, head: s.head, ruled: true,
    })),
    parts, facts, lines: lines.refs, sheets: read.sheets, credits: credited.credits, software: onSoftware(ix.text(0), questions),
  });
  problems.push(...leftOut(file, ix, ms, papers, scheme.written, layout.scheme.end));
  return { file, facts, problems };
}
