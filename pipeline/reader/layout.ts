// A series' layout definition (docs/converter/2_index.md, "Layout definitions"): courses/<course>/layout.json over the
// shared layout it names in pipeline/layouts/, filled in and checked.
//   layoutOf(course, series, paper?) -> Layout | null (null: the series has no definition); a paper's own entry goes over
//     its series'
//   filled(shared, own, all?, where?) -> Layout
//   nth(sample, n) -> the nth label counted on from a printed first one: "(a)" -> "(b)", "SECTION 1" -> "SECTION 2"
//   like(sample) -> a regular expression for any label of its kind

import path from "node:path";
import type { Course } from "../core/course.ts";
import { Code, PipelineError } from "../core/errors.ts";
import { readJson, readJsonOr } from "../core/json.ts";
import { ROOT } from "../core/root.ts";

export interface PaperLayout {
  cover: string;                    // the words before a cover's total marks
  question: string;                 // the first question's number
  parts: string[];                  // the first part's label, then the first of each deeper level's
  marks: string;                    // the heading over the marks column
  end: string;                      // the paper's last line
  mcq?: number;                     // so many multiple-choice questions
  either?: string[];                // bold labels of alternatives
  missing?: number[];               // numbers the published paper leaves out
  cut?: number[];                   // questions whose parts it leaves out, so they print no marks
  spare?: string[];                 // the headings of pages before and after the questions that hold none
  shared?: string;                  // the words that start lines some multiple-choice questions share, naming them
  passage_to?: string;              // the pages before this line are the passage every question reads
  sections?: string; groups?: string;   // the first section's heading, the first group's inside it
  choose?: number;                  // so many groups of each section answered, or so many questions where there are none
  questions?: number;               // so many questions to choose from, where there are no groups
  sources?: string;                 // the first source's heading, over the question that uses it
  answers?: string;                 // the heading of the answer pages after the questions
  answers_to?: string;              // the words that send questions to those pages, naming them; without them, every question
  scheme?: "none";                  // the scheme has no rows for these questions
}
export interface SchemeLayout {
  key: string[];                    // the first title of the multiple-choice key, and its marks column's
  header: string[];                 // the header row's first title, and its marks column's
  subheader?: string;               // a second header row
  end: string;
}
export interface SheetLayout {
  title: string;                    // the booklet's title, on its cover
  said?: string;                    // the words by which a question names a sheet; without them, the title
  each?: string;                    // the first sheet's number, where the booklet holds several
  part?: number;                    // the paper whose every question uses the booklet
}
export interface Layout { ready?: true; papers: PaperLayout[]; scheme: SchemeLayout; sheets?: SheetLayout }   // (ready: cli.ts index reads the series by it)

type Check = (v: unknown) => boolean;
interface Fields { [name: string]: [Check, needed?: true] }
const text: Check = (v) => typeof v === "string" && v !== "", texts: Check = (v) => Array.isArray(v) && v.length > 0 && v.every(text);
const label: Check = (v) => text(v) && COUNTER.test(v as string), labels: Check = (v) => texts(v) && (v as string[]).every(label), count: Check = (v) => Number.isInteger(v) && (v as number) > 0, counts: Check = (v) => Array.isArray(v) && v.length > 0 && v.every(count);
const only = (...words: string[]): Check => (v) => words.includes(v as string);
const COUNTER = /^(|.*[^\p{L}\p{Nd}])(1|A|a|i|I)([^\p{L}\p{Nd}]*)$/u;   // (a label and the counter that ends it)
const PAPER: Fields = {
  cover: [text, true], question: [label, true], parts: [labels, true], marks: [text, true], end: [text, true],
  mcq: [count], missing: [counts], cut: [counts], either: [texts], spare: [texts], shared: [text], passage_to: [text], sections: [label], groups: [label], choose: [count], questions: [count], sources: [label], answers: [text], answers_to: [text], scheme: [only("none")],
};
const titles: Check = (v) => texts(v) && (v as string[]).length === 2;
const SCHEME: Fields = { key: [titles, true], header: [titles, true], subheader: [text], end: [text, true] };
const SHEETS: Fields = { title: [text, true], said: [text], each: [label], part: [count] };
const settings: Check = (v) => typeof v === "object" && v !== null;
const ENTRY: Fields = { ready: [(v) => v === true], layout: [text], papers: [(v) => Array.isArray(v) && v.length > 0, true], scheme: [settings], sheets: [settings] };

const ROMAN = ["i", "ii", "iii", "iv", "v", "vi", "vii", "viii", "ix", "x", "xi", "xii"], NUMERALS = ROMAN.toReversed().join("|");

export function nth(sample: string, n: number): string {
  const [, before = "", first = "", after = ""] = COUNTER.exec(sample)!;
  return before + (first === "1" ? n : first === "i" ? ROMAN[n - 1] : first === "I" ? ROMAN[n - 1]?.toUpperCase() : String.fromCharCode(first.charCodeAt(0) + n - 1)) + after;
}

export function like(sample: string): RegExp {
  const [, before, first, after] = COUNTER.exec(sample)!, literal = (s: string) => s.replace(/[^\p{L}\p{Nd}\s]/gu, "\\$&");
  return new RegExp(`^${literal(before!)}(${first === "1" ? "\\d{1,3}" : first === "i" ? NUMERALS : first === "I" ? NUMERALS.toUpperCase() : first === "A" ? "[A-Z]" : "[a-z]"})${literal(after!)}$`, "u");
}

type Entry = Record<string, unknown>;
const bad = (where: string, what: string) => new PipelineError(Code.BAD_INPUT, `${where}: ${what}`);

function checked<T>(where: string, entry: Entry, fields: Fields): T {
  for (const [k, v] of Object.entries(entry)) {
    if (!Object.hasOwn(fields, k)) throw bad(where, `no setting "${k}"`);
    if (!fields[k]![0](v)) throw bad(where, `"${k}" can't be ${JSON.stringify(v)}`);
  }
  for (const [k, [, needed]] of Object.entries(fields)) if (needed && !(k in entry)) throw bad(where, `no "${k}"`);
  return entry as T;
}

export function filled(shared: { paper: Entry; scheme: Entry }, own: Entry, all: Entry = {}, where = "layout.json"): Layout {
  const entry = checked<{ ready?: true; papers: Entry[]; scheme?: Entry; sheets?: Entry }>(where, { ...all, ...own }, ENTRY), both = { ...(all.scheme as Entry), ...entry.scheme };
  return {
    ...(entry.ready ? { ready: true } : {}),
    papers: entry.papers.map((p, i) => {
      const paper = checked<PaperLayout>(`${where}, paper ${i + 1}`, { ...shared.paper, ...p }, PAPER);
      if (paper.groups && !paper.sections) throw bad(`${where}, paper ${i + 1}`, `"groups" needs "sections"`);
      if (paper.choose && !paper.groups && !paper.questions) throw bad(`${where}, paper ${i + 1}`, `"choose" needs "groups" or "questions"`);
      return paper;
    }),
    scheme: checked<SchemeLayout>(`${where}, scheme`, { ...shared.scheme, ...both }, SCHEME),
    ...(entry.sheets ? { sheets: checked<SheetLayout>(`${where}, sheets`, entry.sheets, SHEETS) } : {}),
  };
}

export function layoutOf(course: Course, series: string, paper?: string): Layout | null {
  const file = path.join(course.dir, "layout.json"), entries = readJsonOr<Record<string, Entry>>(file, {}), where = `${course.id}'s layout.json, ${series}`;
  const known = ["all", ...course.config.series.map((s) => s.id), ...course.papers()];
  for (const id of Object.keys(entries)) if (!known.includes(id)) throw bad(`${course.id}'s layout.json`, `no series or paper "${id}"`);
  if (!entries[series]) return null;
  const own = { ...entries[series], ...entries[paper ?? ""] };
  const name = own.layout ?? entries.all?.layout;
  if (!text(name)) throw bad(where, `no "layout"`);
  const layout = filled(readJson(path.join(ROOT, "pipeline", "layouts", `${name as string}.json`)), own, entries.all, where), { parts, mcq, frozen } = course.config.series.find((s) => s.id === series)!;
  if (frozen && layout.ready) throw bad(where, `"ready", but course.json has the series "frozen"`);
  if (layout.papers.length !== parts || (layout.papers[0]!.mcq ?? 0) !== mcq) throw bad(where, `course.json has ${parts} parts, ${mcq} multiple choice: later stages go by those`);
  return layout;
}
