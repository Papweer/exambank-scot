// The index file (docs/converter/2_index.md, "The index file"): one per paper, courses/<course>/index/<paper>.json,
// everything the converter converts with no repairs afterwards: questions and their regions, the key, scheme areas and
// rows, part trees, printed marks, supplementary sheets and credits.
//   indexFile(parts) -> IndexFile: built from the index's readings, every coordinate rounded to 0.01
//   indexText(file): its canonical bytes (two-space indent, boxes on one line, keys in the format's order)
//   readIndex(course, paper) -> IndexFile | null (a run reads it through index/spec.ts' paperIndex, once); indexPath(course,
//   paper): where it is (cli.ts index writes indexText there, only when its bytes change)

import path from "node:path";
import type { Course } from "../core/course.ts";
import type { Box } from "../core/geom.ts";
import { canonical, readJsonOr } from "../core/json.ts";
import { roundEven } from "../core/geom.ts";
import type { Credit } from "./credits.ts";
import type { LineRef } from "./lines.ts";
import type { QuestionFacts } from "./facts.ts";
import type { QuestionParts } from "./parts.ts";
import type { Choice, Question, Region } from "./questions.ts";
import type { SchemeQuestion } from "./scheme.ts";
import type { MapSheet } from "./maps.ts";
import type { Principle } from "./principles.ts";
import type { Sheet } from "./supplements.ts";

const FORMAT = 1;

export interface Lab { page: number; box: Box; text: string }
interface IndexPart { label: string; parent: string | null; regions: Region[]; lab: Lab | null; marks: number | null }
interface IndexScheme { regions: Region[]; head?: Region; rows: Record<string, Region[]>; labs: Record<string, Lab> }
interface IndexQuestion {
  part: number; q: number; type: "mcq" | "written"; marks: number; page: number; box: Box; regions: Region[]; text: string; section: number | null;
  title?: string;                   // its heading's title ("Question 12 — Climate change")
  context?: { section?: string; part?: string };   // the section's and part's titles it is printed under (G15)
  sources?: { n: string; regions: Region[]; part?: string }[];   // the sources it names: its block's regions, the part naming it (G16)
  principles?: string[];            // the scheme's marking principles by type its parts take (principles.ts)
  lines?: LineRef[];                // the lines of its passage it names, and where they are printed (lines.ts)
  alternatives?: boolean;           // its lettered parts are alternatives, one answered ("29(a) OR 29(b)": G14)
  answer_area?: Region[];           // the pages it is answered on after its paper's tasks, headed "ANSWER SPACE" (G17)
  answer_pages?: number;            // its share of the answer pages after the paper's questions, a direction sending it there (G17)
  part_totals?: { page: number; box: Box; value: number }[];   // its part's or section's totals printed in its regions, no
                                                    // mark of its own: left to the page (facts.ts)
  marks_apart?: true;               // its regions print no mark: its rubric's or its section heading's (facts.ts)
  whole?: true;                     // a passage translated whole: no number printed, the scheme's blocks its parts
  unnumbered?: true;                // a piece of writing: no number printed
  stem?: Region[]; parts?: IndexPart[]; scheme?: IndexScheme;
  sheets_missing?: string[];        // supplementary sheets its words name that its paper lacks ("?": an unnumbered one)
  removed?: true;                   // its picture removed for copyright, a notice in its place: left out (removed.ts)
  unmapped?: true;                  // it names a map extract its paper has no file of: left out (maps.ts)
  software?: true;                  // the cover says it is answered on a computer: left out (software.ts)
}
export interface IndexFile {
  format: number; paper: string;
  sources: { paper: string; ms: string | null; supp: string | null };
  numbers: { style: { face: string; bold: boolean }; x: Partial<Record<"0" | "1", number>> } | null;
  key: [string, string][];
  questions: IndexQuestion[];
  choices?: Choice[];               // the choices the paper gives: k of the groups answered (questions.ts, G14)
  supplements: Sheet[];
  maps?: MapSheet[];                // its Ordnance Survey maps and the questions using them (maps.ts)
  principles?: Principle[];         // its scheme's marking principles by question type (principles.ts)
  credits: Record<string, Credit[]>;
}

interface Readings {
  paper: string; ms: string | null; supp: string | null;
  numbers: { face: string; bold: boolean; x: Partial<Record<0 | 1, number>> } | null;
  questions: Question[]; choices?: Choice[]; key: [number, string][]; schemes: SchemeQuestion[];
  parts: ReadonlyMap<string, QuestionParts>; facts: QuestionFacts[]; sheets: Sheet[]; maps?: MapSheet[]; principles?: Principle[];
  credits: Record<string, Credit[]>;
  missing?: ReadonlyMap<string, string[]>;   // each question's sheets named and not found (by "part_q")
  lines?: ReadonlyMap<string, LineRef[]>;   // each question's line references (by "part_q")
  removed?: ReadonlySet<string>;    // the questions printed without their picture, a copyright notice in its place (removed.ts)
  unmapped?: ReadonlySet<string>;   // the questions naming a map extract the paper has no file of ("part_q")
  software?: ReadonlySet<string>;   // the questions answered on a computer, as the cover says (software.ts)
}

const r2 = (v: number) => roundEven(v, 2);
const box = (b: Box): Box => [r2(b[0]), r2(b[1]), r2(b[2]), r2(b[3])];
const regions = (rs: readonly Region[]): Region[] => rs.map((r) => ({ page: r.page, rect: box(r.rect) as Region["rect"] }));
const lab = (l: { page: number; rect: Box; text: string }): Lab => ({ page: l.page, box: box(l.rect), text: l.text });

export function indexFile(x: Readings): IndexFile {
  const schemeOf = new Map(x.schemes.map((s) => [`${s.part}_${s.q}`, s])), factsOf = new Map(x.facts.map((f) => [`${f.part}_${f.q}`, f]));
  const questions = x.questions.map((e): IndexQuestion => {
    const k = `${e.part}_${e.q}`, f = factsOf.get(k), p = x.parts.get(k), s = schemeOf.get(k);
    const marked = new Map((f?.parts ?? []).map((m) => [m.label, m.marks]));
    const out: IndexQuestion = { part: e.part, q: e.q, type: f?.type ?? "written", marks: f?.marks ?? 0, page: e.page, box: box(e.box), regions: regions(e.regions),
      text: e.text, section: e.section, ...(e.title ? { title: e.title } : {}), ...(e.context ? { context: e.context } : {}),
      ...(e.sources?.length ? { sources: e.sources.map((x) => ({ n: x.n, regions: regions(x.regions), ...(x.part ? { part: x.part } : {}) })) } : {}),
      ...(e.principles?.length ? { principles: e.principles } : {}),
      ...(x.lines?.get(k) ? { lines: x.lines.get(k)!.map((l) => ({ ...l, regions: regions(l.regions) })) } : {}), ...(e.alternatives ? { alternatives: true } : {}),
      ...(e.answerPages ? { answer_pages: e.answerPages } : {}), ...(e.answerArea ? { answer_area: regions(e.answerArea) } : {}),
      ...(f?.partTotals?.length ? { part_totals: f.partTotals.map((t) => ({ page: t.page, box: box(t.box), value: t.value })) } : {}), ...(f?.apart ? { marks_apart: true } : {}),
      ...(e.whole ? { whole: true } : {}), ...(e.unnumbered ? { unnumbered: true } : {}) };
    if (p && p.parts.length) {
      out.stem = regions(p.stem);
      out.parts = p.parts.map((t) => ({ label: t.label, parent: t.parent, regions: regions(t.regions), lab: t.lab ? lab(t.lab) : null, marks: marked.get(t.label) ?? null }));
    }
    if (s) {
      const rows: Record<string, Region[]> = {}, labs: Record<string, Lab> = {};
      if (p) for (const [l, rs] of p.ms) if (rs.length) rows[l] = regions(rs);
      if (p) for (const [l, at] of p.msLab) labs[l] = lab(at);
      out.scheme = { regions: regions(s.regions), ...(s.head ? { head: regions([s.head])[0]! } : {}), rows, labs };
    }
    const missing = x.missing?.get(`${e.part}_${e.q}`);
    if (missing?.length) out.sheets_missing = missing;
    if (x.unmapped?.has(`${e.part}_${e.q}`)) out.unmapped = true;
    if (x.removed?.has(`${e.part}_${e.q}`)) out.removed = true;
    if (x.software?.has(`${e.part}_${e.q}`)) out.software = true;
    return out;
  });
  const sheets = x.sheets.map((s) => ({ ...s, pages: s.pages.map((p) => ({ ...p, ...(p.head ? { head: box(p.head) } : {}) })) }));
  const xs: Partial<Record<"0" | "1", number>> = {};
  for (const p of [0, 1] as const) if (x.numbers?.x[p] !== undefined) xs[String(p) as "0" | "1"] = r2(x.numbers.x[p]!);
  return {
    format: FORMAT, paper: x.paper, sources: { paper: `${x.paper}_paper`, ms: x.ms, supp: x.supp },
    numbers: x.numbers ? { style: { face: x.numbers.face, bold: x.numbers.bold }, x: xs } : null,
    key: x.key.map(([n, a]) => [String(n), a]), questions, ...(x.choices?.length ? { choices: x.choices } : {}), supplements: sheets,
    ...(x.maps?.length ? { maps: x.maps } : {}),
    ...(x.principles?.length ? { principles: x.principles.map((t) => ({ n: t.n, title: t.title, regions: regions(t.regions) })) } : {}), credits: x.credits,
  };
}

// keys in the format's order, by the key a record stands under (records keyed by data, rows, labs and credits, stay
// sorted)
const ORDER: Record<string, readonly string[]> = {
  "": ["format", "paper", "sources", "numbers", "key", "questions", "choices", "supplements", "maps", "principles", "credits"],
  sources: ["paper", "ms", "supp", "n", "regions", "part"], numbers: ["style", "x"], style: ["face", "bold"],
  questions: ["part", "q", "type", "marks", "page", "box", "regions", "text", "section", "title", "context", "sources", "principles", "lines", "alternatives", "answer_pages", "answer_area", "part_totals", "marks_apart", "whole", "unnumbered", "stem", "parts", "scheme", "sheets_missing", "removed", "unmapped"],
  part_totals: ["page", "box", "value"], lines: ["from", "to", "part", "sheet", "regions"],
  context: ["section", "part"],
  choices: ["part", "k", "of"], maps: ["n", "title", "file", "page", "for"], principles: ["n", "title", "regions"],
  regions: ["page", "rect"], stem: ["page", "rect"], head: ["page", "rect"], parts: ["label", "parent", "regions", "lab", "marks"],
  lab: ["page", "box", "text"], scheme: ["regions", "head", "rows", "labs"],
  supplements: ["n", "title", "pages", "for", "spread", "text", "credits"], credits: ["text", "parts", "what"], pages: ["page", "turn", "head"], for: ["q", "parts"],
};
const IN_RECORD: Record<string, readonly string[]> = { rows: ORDER.regions!, labs: ORDER.lab!, credits: ["text", "parts", "what"] };

function order(at: readonly string[]): readonly string[] | undefined {
  const up = at[at.length - 2];
  return (up !== undefined ? IN_RECORD[up] : undefined) ?? ORDER[at[at.length - 1] ?? ""];
}

export function indexText(file: IndexFile): string {
  return canonical(file, { indent: 2, flat: true, order }) + "\n";
}

export const indexPath = (course: Course, paper: string) => path.join(course.path.index, `${paper}.json`);

export function readIndex(course: Course, paper: string): IndexFile | null {
  const f = readJsonOr<IndexFile | null>(indexPath(course, paper), null);
  return f && f.format === FORMAT ? f : null;
}
