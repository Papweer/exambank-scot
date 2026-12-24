// A paper read by its series' layout definition, as an index file (docs/converter/2_index.md, "The layout reader").
//   readByLayout(course, paper, names, layout?) -> { file, facts, problems } | null (null: its series has no definition).
//   A file with problems isn't to be used

import type { Course } from "../core/course.ts";
import { median } from "../core/stats.ts";
import { wordsIn, type IxDoc } from "../index/doc.ts";
import type { QuestionFacts } from "../index/facts.ts";
import { heldBoxes, unheld } from "../index/held.ts";
import { readLines } from "../index/lines.ts";
import { openDoc } from "../index/open.ts";
import type { QuestionParts } from "../index/parts.ts";
import type { Choice, Question } from "../index/questions.ts";
import { indexOverrides, topsAt } from "../index/overrides.ts";
import { indexFile, type IndexFile } from "../index/write.ts";
import { lookOf } from "../pdf/faces.ts";
import type { NameTable } from "../pdf/names.ts";
import { layoutOf, type Layout } from "./layout.ts";
import { readPaper, worth, type ReadPaper } from "./paper.ts";
import { readScheme, type ReadScheme } from "./scheme.ts";

const NUMBERED = /^\d/;
const UNREAD = new Set(["label", "marks", "question", "key", "merge"]);   // the index's hand fixes this reader doesn't apply

function choicesOf(p: ReadPaper): Choice[] {
  if (!p.layout.choose) return [];
  const { part, layout: { choose: k } } = p;
  if (!p.groups.length) return [{ part, k, of: p.questions.map((q) => [q.q]) }];
  return [...Map.groupBy(p.groups, (g) => g.section).values()].map((gs) => ({ part, k, of: gs.map((g) => g.questions.map((q) => q.q)) }));
}

/** the printed lines that no region holds, on the pages with questions or scheme rows */
function leftOut(file: IndexFile, ix: IxDoc, ms: IxDoc | null, papers: readonly ReadPaper[], written: readonly ReadScheme[]): string[] {
  const out = (doc: IxDoc, side: "paper" | "ms") => unheld(doc, heldBoxes(file, side)), rows = written.flatMap((s) => s.regions), top = rows[0], last = rows.at(-1);
  const say = (side: string) => (l: { page: number; text: string }) => `${side}, page ${l.page + 1}: "${l.text.slice(0, 80)}" in no region`;
  const asked = out(ix, "paper").filter((l) => papers.some((p) => p.first <= l.page && l.page <= p.last));
  const marked = ms && top ? out(ms, "ms").filter((l) => top.page <= l.page && l.page <= last!.page && (l.page > top.page || l.box[3] >= top.rect[1])) : [];
  return [...asked.map(say("paper")), ...marked.map(say("scheme"))];
}

export function readByLayout(course: Course, paper: string, names: NameTable, layout: Layout | null = layoutOf(course, course.series(`${paper}_paper`).id)): { file: IndexFile; facts: QuestionFacts[]; problems: string[] } | null {
  if (!layout) return null;
  const open = (source: string) => openDoc(course, source, names), sources = course.sources();
  const ix = open(`${paper}_paper`), msName = sources.includes(`${paper}_ms`) ? `${paper}_ms` : null, ms = msName ? open(msName) : null;
  const ov = indexOverrides(course), { papers, problems } = readPaper(ix, layout);
  const scheme = ms && papers.length ? readScheme(ms, layout, papers, (key) => topsAt(ov, paper, key, "scheme")) : { key: [], written: [], problems: [] };
  problems.push(...scheme.problems);
  for (const [key, fixes] of Object.entries(ov[paper] ?? {})) for (const o of fixes) {
    if (UNREAD.has(o.kind) || (o.kind === "top" && o.side !== "scheme")) problems.push(`index_overrides.json, ${key}: this reader doesn't apply "${o.kind}"`);
  }

  const questions: Question[] = [], facts: QuestionFacts[] = [], parts = new Map<string, QuestionParts>();
  for (const p of papers) for (const q of p.questions) {
    const n = NUMBERED.test(p.layout.question), [x, y, , y1] = q.number.box;
    const rows = scheme.written.find((s) => s.part === p.part && s.q === q.q)?.rows ?? [];
    const sources = [...(p.passage.length ? [{ n: "case", regions: p.passage }] : []), ...q.sources.map((s) => ({ n: s.n, regions: s.regions, ...(s.part ? { part: s.part } : {}) }))];
    questions.push({
      part: p.part, q: q.q, page: q.page, box: n ? q.number.box : [x - 12, y, x - 4, y1], regions: q.regions, section: q.group?.section ?? null,
      text: q.regions.map((r) => wordsIn(ix.page(r.page), r.rect).map((w) => w.text).join(" ")).join(" | "),
      ...(q.group ? { context: { section: q.group.sectionTitle, part: q.group.title } } : {}), ...(sources.length ? { sources } : {}),
      ...(q.alternatives && !p.layout.either ? { alternatives: true } : {}), ...(p.answers.length ? { answerArea: p.answers } : {}), ...(n ? {} : { unnumbered: true as const }),
    });
    const marked = q.marks === null ? q.parts.filter((l) => l.marks !== null) : [];
    facts.push({
      part: p.part, q: q.q, type: p.layout.mcq ? "mcq" : "written", marks: worth(q), parts: marked.length ? marked.map((l) => ({ label: l.label, marks: l.marks })) : [{ label: "q", marks: worth(q) }],
      ...(!p.groups.length && p.layout.choose ? { apart: true as const } : {}),
    });
    parts.set(`${p.part}_${q.q}`, {
      stem: q.stem, parts: q.parts.map((l) => ({ label: l.label, parent: l.parent, regions: l.regions, lab: { page: l.page, rect: l.box, text: l.text } })),
      ms: new Map(rows.map((r) => [r.label || "q", r.regions])), msLab: new Map(rows.flatMap((r) => r.labs)),
    });
  }
  const lines = readLines(ix, null, questions, parts, [], new Set()), supp = sources.includes(`${paper}_supp`) ? `${paper}_supp` : null;
  problems.push(...lines.problems);
  if (supp) problems.push(`${supp}: this reader doesn't read supplementary sheets`);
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
    parts, facts, lines: lines.refs, sheets: [], credits: {},
  });
  problems.push(...leftOut(file, ix, ms, papers, scheme.written));
  return { file, facts, problems };
}
