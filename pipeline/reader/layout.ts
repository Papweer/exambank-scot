// A series' layout definition (docs/converter/2_index.md, "Layout definitions"): courses/<course>/layout.json over the
// shared layout it names in pipeline/layouts/, filled in and checked.
//   layoutOf(course, series) -> Layout | null (null: the series has no definition)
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
  parts: string[];                  // the first part's label, then the first sub-part's
  marks: string;                    // the heading over the marks column
  after_mark: "indent";             // what follows a part's mark: text at its indent is its own, text further left leads into the next
  or: "above";                      // a line "OR" belongs to the part above it
  end: string;                      // the paper's last line
  mcq?: number;                     // so many multiple-choice questions
  either?: string[];                // bold labels of alternatives
  passage_to?: string;              // the pages before this line are the passage every question reads
  sections?: string; groups?: string;   // the first section's heading, the first group's inside it
  choose?: number;                  // so many groups of each section answered, or so many questions where there are none
  sources?: string;                 // the first source's heading, over the question that uses it
  answers?: string;                 // the heading of the answer pages after the questions
  scheme?: "none";                  // the scheme has no rows for these questions
}
export interface SchemeLayout {
  key: string[];                    // the titles of the multiple-choice key's columns
  header: string[];                 // the header row's first title, and its marks column's
  subheader?: string;               // a second header row
  rows: "rules";                    // a row starts at the table's rule
  end: string;
}
export interface Layout { papers: PaperLayout[]; scheme: SchemeLayout }

type Check = (v: unknown) => boolean;
interface Fields { [name: string]: [Check, needed?: true] }
const text: Check = (v) => typeof v === "string" && v !== "", texts: Check = (v) => Array.isArray(v) && v.length > 0 && v.every(text);
const label: Check = (v) => text(v) && COUNTER.test(v as string), labels: Check = (v) => texts(v) && (v as string[]).every(label), count: Check = (v) => Number.isInteger(v) && (v as number) > 0;
const only = (...words: string[]): Check => (v) => words.includes(v as string);
const COUNTER = /^(|.*[^\p{L}\p{Nd}])(1|A|a|i)([^\p{L}\p{Nd}]*)$/u;   // (a label and the counter that ends it)
const PAPER: Fields = {
  cover: [text, true], question: [label, true], parts: [labels, true], marks: [text, true], after_mark: [only("indent"), true], or: [only("above"), true], end: [text, true],
  mcq: [count], either: [texts], passage_to: [text], sections: [label], groups: [label], choose: [count], sources: [label], answers: [text], scheme: [only("none")],
};
const SCHEME: Fields = { key: [texts, true], header: [(v) => texts(v) && (v as string[]).length === 2, true], subheader: [text], rows: [only("rules"), true], end: [text, true] };
const ENTRY: Fields = { layout: [text], papers: [(v) => Array.isArray(v) && v.length > 0, true], scheme: [(v) => typeof v === "object" && v !== null] };

const ROMAN = ["i", "ii", "iii", "iv", "v", "vi", "vii", "viii", "ix", "x", "xi", "xii"];

export function nth(sample: string, n: number): string {
  const [, before = "", first = "", after = ""] = COUNTER.exec(sample)!;
  return before + (first === "1" ? n : first === "i" ? ROMAN[n - 1] : String.fromCharCode(first.charCodeAt(0) + n - 1)) + after;
}

export function like(sample: string): RegExp {
  const [, before, first, after] = COUNTER.exec(sample)!, literal = (s: string) => s.replace(/[^\p{L}\p{Nd}\s]/gu, "\\$&");
  return new RegExp(`^${literal(before!)}(${first === "1" ? "\\d{1,3}" : first === "i" ? ROMAN.toReversed().join("|") : first === "A" ? "[A-Z]" : "[a-z]"})${literal(after!)}$`, "u");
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
  const entry = checked<{ papers: Entry[]; scheme?: Entry }>(where, { ...all, ...own }, ENTRY), both = { ...(all.scheme as Entry), ...entry.scheme };
  return {
    papers: entry.papers.map((p, i) => {
      const paper = checked<PaperLayout>(`${where}, paper ${i + 1}`, { ...shared.paper, ...p }, PAPER);
      if (paper.groups && !paper.sections) throw bad(`${where}, paper ${i + 1}`, `"groups" needs "sections"`);
      return paper;
    }),
    scheme: checked<SchemeLayout>(`${where}, scheme`, { ...shared.scheme, ...both }, SCHEME),
  };
}

export function layoutOf(course: Course, series: string): Layout | null {
  const file = path.join(course.dir, "layout.json"), entries = readJsonOr<Record<string, Entry>>(file, {}), where = `${course.id}'s layout.json, ${series}`;
  for (const id of Object.keys(entries)) if (id !== "all" && !course.config.series.some((s) => s.id === id)) throw bad(`${course.id}'s layout.json`, `no series "${id}" in course.json`);
  const own = entries[series];
  if (!own) return null;
  const name = own.layout ?? entries.all?.layout;
  if (!text(name)) throw bad(where, `no "layout"`);
  return filled(readJson(path.join(ROOT, "pipeline", "layouts", `${name as string}.json`)), own, entries.all, where);
}
