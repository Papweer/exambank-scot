// A course as the pipeline sees it: course.json typed, its series, its documents and question ids, and where its
// files live. A value, not a global: one process can hold several courses (run --all-courses).
//   loadCourse(id), allCourses()
// Naming is the project's (common.py): sources "<folder>_<year>_<paper|ms|supp>", papers "<folder>_<year>",
// questions "<folder>_<year>_p<part>_q<n>".
// PIPELINE_OUT=<dir> puts a run's export, reports, snapshots and the comparison's captures (made from the export) in
// <dir>/<course> (the determinism and seeded-fault tests' own copies); its caches stay the course's.

import fs from "node:fs";
import path from "node:path";
import { PipelineError, Code } from "./errors.ts";
import { readJson, readJsonOr } from "./json.ts";
import { ROOT } from "./root.ts";

export type SourceName = string;
export type PaperKey = string;
export type QuestionId = string;
export type SourceKind = "paper" | "ms" | "supp";

export interface Series {
  id: string; folder: string; from?: number; to?: number;
  frozen?: boolean;                             // cli.ts index never writes its papers' index files
  layout: "current" | "old"; parts: number; mcq: number;
  label: string; name: string; short: string;
  tag?: string; long?: string; part_name?: string | string[]; halves?: boolean;   // (part_name: one for all, or each part's)
  part_names?: string[];                        // each part's name in its label, for {part} (old AH Biology's "C Biotechnology")
  paper_numbers?: number[];                     // the printed paper each part is, where they differ (Higher History's parts
                                                // 1 and 2 its Paper 2 and Paper 1; old Higher's part 1 its Paper 1, the rest
                                                // Paper 2's special topics)
  scheme_parts?: number[];                      // the order its scheme prints the parts in, part 1 first, where it is
                                                // not the paper's (old AH History 2014: each field's Part 1 then its
                                                // Part 2; the paper prints every field's Part 1 first)
  calculator?: boolean | boolean[];
  principles?: string;                          // the series whose marking principles its papers share, where not its own
                                                // (N5 History 2014's are 2015-17's: tools/export-site.ts' principles.json)
  written_after_mcq?: boolean;                  // with parts 2: part 1 runs on past its mcq questions, written (old Higher
                                                // Mathematics' Paper 1: Section A's 20, Section B from 21)
  mcq_marks?: number;                           // what a multiple-choice question is worth, where not 1 (old Higher Mathematics' 2)
  answers?: string;                             // "booklet": answered in a separate booklet, where the course is not
                                                // (old and revised AH Biology's answer book: tools/export-site.ts)
  ticks?: boolean;                              // its multiple choice ticks printed boxes, no letters: the scheme's key in words (Photography)
  scheme_columns?: { leave_out?: string[] };   // the scheme's printed columns left out, by their titles (index/columns.ts)
  left_out?: { q: [number, number][]; parts?: number[]; sections?: number[]; ids?: string[]; why: string };
                                                // its questions the site leaves out, [part, q], every question of parts
                                                // (old Higher History's Paper 1, essays, bound with Paper 2), those printed
                                                // under a heading whose title says one of headings (History's essays,
                                                // "HISTORICAL ISSUES": the index's context; subjects.md), those worth marks
                                                // or more (Higher Sociology's essay, its number and section moving by
                                                // year), or those of sections, the index's section (AH Business
                                                // Management's Section 1, ending at a different question by year)
  heading_sections?: Record<string, string>;   // the exam's section of a question printed under a heading whose title
                                                // says the key (AH History's "HISTORICAL ISSUES": "issues"), where its
                                                // sections are parts of one printed section
  [key: string]: unknown;
}

/** whether a question is printed under a heading whose title says one of words, in any case: its index context's
 *  section or part title */
export function headed(context: { section?: string; part?: string } | undefined, words: string[]): boolean {
  const titles = [context?.section, context?.part].filter(Boolean).map((t) => t!.toUpperCase());
  return words.some((h) => titles.some((t) => t.includes(h.toUpperCase())));
}

interface CourseConfig {
  id: string; name: string; level: string; subject: string; family: string;
  series: Series[];
  options?: string;                       // the multiple-choice letters, "ABCD" or "ABCDE": required where a series has
                                          // multiple choice, the one source (Course.options)
  formulas?: boolean;                     // false: the papers set no formulas
  unknown_faces?: string;                 // "drawn": text in an unknown face is its figure's
  code_faces?: string[];                  // the families an older series prints code in
  answer_space?: string;                  // "ruled": the papers rule their answer space
  answer_booklet?: string;                // "lined": answered in a booklet of lined paper, no part given a space of its own
  blank_answers?: boolean;                // true: they leave the writing space itself blank, unruled (Higher Environmental
                                          // Science's): a blank down to a page's foot is answer space (assemble/frame.ts)
  essays?: Essay[];                       // how its essays are marked, from the schemes' general grids (tools/export-site.ts)
  [key: string]: unknown;
}

/** a whole question worth marks, in series, years and sections where given, is marked one of three ways: by criteria (an
 *  essay), each its marks, a name where there are several, and the grid's mark ranges [low, high] where it prints them;
 *  from pegs, the only marks its grid gives; or in units, so many of equal marks (a translation's sense units). grid: the
 *  scheme's grid it is marked by, a marking principle of that title, on the page opening with one of these words */
export interface Essay {
  grid?: { title: string; opens: string[] };
  series?: string[]; years?: [number, number]; sections?: string[]; marks: number;
  criteria?: { name?: string; marks: number; bands?: [number, number][] }[]; pegs?: number[]; units?: number;
}

/** the entries of course.json's essays a question takes, by its paper ("modern_2024"), marks, section and whether it has parts */
export const essaysFor = (course: Course, paper: string, q: { marks: number; parts: boolean; section?: string }): Essay[] => {
  const s = course.series(`${paper}_paper`).id, y = Number(/(\d{4})$/.exec(paper)?.[1] ?? 0);
  return (course.config.essays ?? []).filter((x) => x.marks === q.marks && (x.criteria || !q.parts) && (!x.series || x.series.includes(s))
    && (!x.years || (x.years[0] <= y && y <= x.years[1])) && (!x.sections || (q.section !== undefined && x.sections.includes(q.section))));
};

interface CoursePaths {
  dir: string; papers: string; index: string; classification: string;
  pipeline: string; cache: string; export: string; reports: string; snapshots: string; captures: string;
}

interface ParsedSource { folder: string; year: number; kind: SourceKind }

const SOURCE = /^(.+)_(\d{4})_(paper|ms|supp)$/;
const PDF = /^(\d{4})_(paper|ms|supp)\.pdf$/;

export class Course {
  readonly id: string;
  readonly dir: string;
  readonly config: CourseConfig;
  readonly path: CoursePaths;
  private sourceList?: SourceName[];
  private idList?: QuestionId[];
  private merges?: Map<QuestionId, QuestionId>;
  private indexed = new Map<PaperKey, { part: number; q: number; context?: { section?: string; part?: string } }[]>();

  constructor(id: string) {
    this.id = id;
    this.dir = path.join(ROOT, "courses", id);
    const file = path.join(this.dir, "course.json");
    if (!fs.existsSync(file)) throw new PipelineError(Code.BAD_INPUT, `no course ${id} (${file})`);
    this.config = readJson<CourseConfig>(file);
    if (this.config.series.some((s) => s.mcq > 0) && !/^[A-Z]{2,}$/.test(this.config.options ?? "")) throw new PipelineError(Code.BAD_INPUT, `${id}'s course.json has no options (its multiple-choice letters, "ABCD" or "ABCDE")`);
    const own = path.join(this.dir, "pipeline"), pipeline = process.env.PIPELINE_OUT ? path.join(process.env.PIPELINE_OUT, id) : own;
    this.path = {
      dir: this.dir, papers: path.join(this.dir, "papers"), index: path.join(this.dir, "index"),
      classification: path.join(this.dir, "classification"), pipeline,
      cache: path.join(own, "cache"), export: path.join(pipeline, "export"),
      reports: path.join(pipeline, "reports.sqlite"), snapshots: path.join(pipeline, "snapshots"),
      captures: process.env.PIPELINE_OUT ? path.join(pipeline, "captures") : path.join(own, "cache", "captures"),
    };
  }

  /** the multiple-choice letters ("" for a course with none: Geography, History) */
  get options(): string {
    return this.config.options ?? "";
  }

  parse(source: SourceName): ParsedSource {
    const m = SOURCE.exec(source);
    if (!m) throw new PipelineError(Code.BAD_INPUT, `not a source name: ${source}`);
    return { folder: m[1]!, year: Number(m[2]), kind: m[3] as SourceKind };
  }

  /** a source's or a paper's series: course.json's entry for its folder and year */
  series(name: SourceName | PaperKey): Series {
    const m = /^(.+)_(\d{4})(?:_(?:paper|ms|supp))?$/.exec(name);
    if (!m) throw new PipelineError(Code.BAD_INPUT, `not a source or paper: ${name}`);
    const folder = m[1]!, year = Number(m[2]);
    const s = this.config.series.find((e) => e.folder === folder && (e.from ?? 0) <= year && year <= (e.to ?? 9999));
    if (!s) throw new PipelineError(Code.BAD_INPUT, `${name}: no series in ${this.id}'s course.json`);
    return s;
  }

  /** every paper, scheme and supplementary sheet of the course, sorted */
  sources(): SourceName[] {
    if (!this.sourceList) {
      const out: SourceName[] = [];
      for (const folder of fs.readdirSync(this.path.papers, { withFileTypes: true })) {
        if (!folder.isDirectory()) continue;
        for (const f of fs.readdirSync(path.join(this.path.papers, folder.name))) {
          const m = PDF.exec(f);
          if (m) out.push(`${folder.name}_${m[1]}_${m[2]}`);
        }
      }
      this.sourceList = out.sort();
    }
    return this.sourceList;
  }

  pdf(source: SourceName): string {
    const { folder, year, kind } = this.parse(source);
    return path.join(this.path.papers, folder, `${year}_${kind}.pdf`);
  }

  /** "<folder>_<year>" for every year with both a question paper and its scheme that a series takes, sorted (a folder
   *  or a year no series names yet, N5 History 2014-17's, is no paper of the course's) */
  papers(): PaperKey[] {
    const have = new Set(this.sources()), taken = (p: string) => { const m = /^(.+)_(\d{4})$/.exec(p)!; return this.config.series.some((e) => e.folder === m[1] && (e.from ?? 0) <= Number(m[2]) && Number(m[2]) <= (e.to ?? 9999)); };
    return [...have].filter((s) => s.endsWith("_paper") && have.has(s.slice(0, -"paper".length) + "ms"))
      .map((s) => s.slice(0, -"_paper".length)).filter(taken).sort();
  }

  /** the newest paper in the current layout (what an old paper's re-set takes its spacing and grid from), null where there is none */
  newest(): PaperKey | null {
    const year = (p: PaperKey) => Number(/_(\d{4})$/.exec(p)?.[1] ?? 0);
    return this.papers().filter((p) => this.series(p).layout === "current").reduce<PaperKey | null>((a, p) => (!a || year(p) > year(a) ? p : a), null);
  }

  sourceOf(paper: PaperKey, kind: SourceKind): SourceName {
    return `${paper}_${kind}`;
  }

  paperOf(id: QuestionId): PaperKey {
    const m = /^(.+_\d{4})_p\d+_q\d+$/.exec(id);
    if (!m) throw new PipelineError(Code.BAD_INPUT, `not a question id: ${id}`);
    return m[1]!;
  }

  questionId(paper: PaperKey, part: number, q: number): QuestionId {
    return `${paper}_p${part}_q${q}`;
  }

  isMcq(paper: PaperKey, part: number, q: number): boolean {
    const s = this.series(paper);
    return s.parts >= 2 ? part === 1 && s.mcq > 0 && (!s.written_after_mcq || q <= s.mcq) : q <= s.mcq;   // (two written papers: none)
  }

  sourceLabel(paper: PaperKey, part: number, q: number): string {
    const year = /_(\d{4})$/.exec(paper)?.[1] ?? "";
    const s = this.series(paper);
    const name = Array.isArray(s.part_name) ? s.part_name[part - 1] : s.part_name;
    return s.label.replaceAll("{year}", year).replaceAll("{part_name}", name ?? "Paper").replaceAll("{part}", s.part_names?.[part - 1] ?? String(part)).replaceAll("{q}", String(q));
  }

  /** identical questions merged: dropped id -> the id kept (classification/identical.json, stage 0's data) */
  merged(): Map<QuestionId, QuestionId> {
    if (!this.merges) {
      const data = readJsonOr<{ merged?: Record<string, string> }>(path.join(this.path.classification, "identical.json"), {});
      this.merges = new Map(Object.entries(data.merged ?? {}));
    }
    return this.merges;
  }

  /** a question its series leaves out (course.json left_out: by number, or its section, Higher Physical Education's), or
   *  the index does
   *  (one naming a map extract its paper has no file of: old Higher Geography's; one with no marks, its parts lost with
   *  a page its only copy lacks: AH Biology 2020's Section 2 question 10; one printed without its picture, a copyright
   *  notice in its place: index/removed.ts; one its cover says is answered on a computer: index/software.ts): indexed,
   *  its marks in the paper's totals,
   *  never converted, classified or exported */
  leftOut(paper: PaperKey, part: number, q: number): boolean {
    const lo = this.series(paper).left_out;
    if ((lo?.q ?? []).some(([p, n]) => p === part && n === q) || lo?.parts?.includes(part) || lo?.ids?.includes(this.questionId(paper, part, q))) return true;
    const e = this.indexQuestions(paper).find((x) => x.part === part && x.q === q);
    return !!(e?.unmapped || e?.removed || e?.software || e?.marks === 0 || (e?.section != null && lo?.sections?.includes(e.section)));
  }

  kept(id: QuestionId): QuestionId {
    return this.merged().get(id) ?? id;
  }

  /** every question the index lists, merged and left-out ones left out, sorted */
  ids(): QuestionId[] {
    if (!this.idList) {
      const out: QuestionId[] = [];
      for (const paper of this.papers()) {
        for (const { part, q } of this.indexQuestions(paper)) {
          const id = this.questionId(paper, part, q);
          if (!this.merged().has(id) && !this.leftOut(paper, part, q)) out.push(id);
        }
      }
      this.idList = out.sort();
    }
    return this.idList;
  }

  /** a paper's questions, from its index file (none before its first index; a classified paper without one is an error,
   *  or a convert would retire its exports) */
  indexQuestions(paper: PaperKey): { part: number; q: number; marks?: number; section?: number | null; context?: { section?: string; part?: string }; unmapped?: true; removed?: true; software?: true }[] {
    let qs = this.indexed.get(paper);
    if (!qs) {
      const file = path.join(this.path.index, `${paper}.json`);
      if (!fs.existsSync(file) && fs.existsSync(path.join(this.path.classification, `${paper}_paper.json`)))
        throw new Error(`${this.id} ${paper}: classified, but no index file ${path.relative(ROOT, file)} (cli.ts index writes it)`);
      this.indexed.set(paper, (qs = fs.existsSync(file) ? readJson<{ questions: { part: number; q: number }[] }>(file).questions : []));
    }
    return qs;
  }
}

const courses = new Map<string, Course>();

export function loadCourse(id: string): Course {
  let c = courses.get(id);
  if (!c) {
    c = new Course(id);
    courses.set(id, c);
  }
  return c;
}

export function allCourses(): string[] {
  const dir = path.join(ROOT, "courses");
  return fs.readdirSync(dir).filter((d) => fs.existsSync(path.join(dir, d, "course.json"))).sort();
}

/** the courses whose papers set formulas (course.json's formulas not false): the formula fits' and MathJax's */
export const formulaCourses = (): string[] => allCourses().filter((c) => loadCourse(c).config.formulas !== false);
