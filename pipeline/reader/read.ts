// A paper read by its series' layout definition, as an index file (docs/converter/2_index.md, "The layout reader").
//   readByLayout(course, paper, names) -> { file, problems } | null (null: its series has no definition). A file with
//   problems isn't to be used

import type { Course } from "../core/course.ts";
import { median } from "../core/stats.ts";
import { ixDoc, wordsIn, type IxDoc } from "../index/doc.ts";
import type { QuestionFacts } from "../index/facts.ts";
import { heldBoxes, unheld } from "../index/held.ts";
import { readLines } from "../index/lines.ts";
import type { QuestionParts } from "../index/parts.ts";
import type { Choice, Question } from "../index/questions.ts";
import { indexOverrides, topsAt } from "../index/overrides.ts";
import { indexFile, type IndexFile } from "../index/write.ts";
import { docMeasures } from "../measures/document.ts";
import { lookOf } from "../pdf/faces.ts";
import type { NameTable } from "../pdf/names.ts";
import { loadDoc } from "../pdf/page.ts";
import { layoutOf } from "./layout.ts";
import { readPaper, worth, type ReadPaper } from "./paper.ts";
import { readScheme } from "./scheme.ts";

const NUMBERED = /^\d/;
const UNREAD = new Set(["label", "marks", "question", "key", "merge"]);   // the index's hand fixes this reader doesn't apply

function choicesOf(p: ReadPaper): Choice[] {
  if (!p.layout.choose) return [];
  const { part, layout: { choose: k } } = p;
  if (!p.groups.length) return [{ part, k, of: p.questions.map((q) => [q.q]) }];
  return [...Map.groupBy(p.groups, (g) => g.section).values()].map((gs) => ({ part, k, of: gs.map((g) => g.questions.map((q) => q.q)) }));
}

export function readByLayout(course: Course, paper: string, names: NameTable): { file: IndexFile; problems: string[] } | null {
  const layout = layoutOf(course, course.series(`${paper}_paper`).id);
  if (!layout) return null;
  const open = (source: string): IxDoc => { const d = loadDoc(course, source, names); return ixDoc(d, docMeasures(d, names)); }, sources = course.sources();
  const ix = open(`${paper}_paper`), msName = sources.includes(`${paper}_ms`) ? `${paper}_ms` : null, ms = msName ? open(msName) : null;
  const ov = indexOverrides(course), { papers, problems } = readPaper(ix, layout), scheme = ms && papers.length ? readScheme(ms, layout, papers, (key) => topsAt(ov, paper, key, "scheme")) : { key: [], written: [], problems: [] };
  problems.push(...scheme.problems);
  for (const [key, fixes] of Object.entries(ov[paper] ?? {})) for (const o of fixes) if (UNREAD.has(o.kind) || (o.kind === "top" && o.side !== "scheme")) problems.push(`index_overrides.json, ${key}: this reader doesn't apply "${o.kind}"`);

  const questions: Question[] = [], facts: QuestionFacts[] = [], parts = new Map<string, QuestionParts>();
  for (const p of papers) for (const q of p.questions) {
    const n = NUMBERED.test(p.layout.question), [x, y, , y1] = q.number.box, rows = scheme.written.find((s) => s.part === p.part && s.q === q.q)?.rows ?? [];
    const sources = [...(p.passage.length ? [{ n: "case", regions: p.passage }] : []), ...q.sources.map((s) => ({ n: s.n, regions: s.regions, ...(s.part ? { part: s.part } : {}) }))];
    questions.push({
      part: p.part, q: q.q, page: q.page, box: n ? q.number.box : [x - 12, y, x - 4, y1], regions: q.regions, section: q.group?.section ?? null,
      text: q.regions.flatMap((r) => wordsIn(ix.page(r.page), r.rect).map((w) => w.text)).join(" "),
      ...(q.group ? { context: { section: q.group.sectionTitle, part: q.group.title } } : {}), ...(sources.length ? { sources } : {}),
      ...(q.alternatives && !p.layout.either ? { alternatives: true } : {}), ...(p.answers.length ? { answerArea: p.answers } : {}), ...(n ? {} : { unnumbered: true as const }),
    });
    facts.push({ part: p.part, q: q.q, type: p.layout.mcq ? "mcq" : "written", marks: worth(q), parts: q.parts.map((l) => ({ label: l.label, marks: l.marks })), ...(!p.groups.length && p.layout.choose ? { apart: true as const } : {}) });
    parts.set(`${p.part}_${q.q}`, {
      stem: q.stem, parts: q.parts.map((l) => ({ label: l.label, parent: l.parent, regions: l.regions, lab: { page: l.page, rect: l.box, text: l.text } })),
      ms: new Map(rows.map((r) => [r.label || "q", r.regions])), msLab: new Map(rows.flatMap((r) => (r.lab ? [[r.label, r.lab] as const] : []))),
    });
  }
  const lines = readLines(ix, null, questions, parts, [], new Set()), supp = sources.includes(`${paper}_supp`) ? `${paper}_supp` : null;
  problems.push(...lines.problems);
  if (supp) problems.push(`${supp}: this reader doesn't read supplementary sheets`);
  const numbered = papers.filter((p) => NUMBERED.test(p.layout.question)).flatMap((p) => p.questions), first = numbered[0]?.number;
  const xs = ([0, 1] as const).flatMap((side) => { const at = numbered.filter((q) => q.page % 2 === side).map((q) => q.number.box[0]); return at.length ? [[side, median(at)] as const] : []; });
  const file = indexFile({
    paper, ms: msName, supp, questions, choices: papers.flatMap(choicesOf), key: scheme.key,
    numbers: first ? { face: lookOf(first.family) ?? first.family, bold: first.bold, x: Object.fromEntries(xs) } : null,
    schemes: scheme.written.filter((s) => s.regions.length).map((s) => ({ part: s.part, q: s.q, page: s.regions[0]!.page, y: s.regions[0]!.rect[1], regions: s.regions, head: s.head, ruled: true })), parts, facts, lines: lines.refs, sheets: [], credits: {},
  });
  for (const [doc, side] of [[ix, "paper"], [ms, "ms"]] as const) {
    if (!doc) continue;
    const boxes = heldBoxes(file, side), rows = scheme.written.flatMap((s) => s.regions), top = rows[0], spans = side === "paper" ? papers : [{ first: top?.page ?? 0, last: rows.at(-1)?.page ?? 0 }];
    for (const l of unheld(doc, boxes)) if (spans.some((s) => s.first <= l.page && l.page <= s.last) && !(side === "ms" && l.page === top?.page && l.box[3] < top.rect[1])) problems.push(`${side === "ms" ? "scheme" : "paper"}, page ${l.page + 1}: "${l.text.slice(0, 80)}" in no region`);
  }
  return { file, problems };
}
