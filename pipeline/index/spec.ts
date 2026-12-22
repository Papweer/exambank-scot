// A question as the converter reads it (docs/converter/2_index.md, "The spec reader";
// docs/converter/overview.md, "How a run is organised"): the index file's entry in the converter's terms, a format
// conversion with no geometry computed. Identical-question merges are the run's, not this reader's.
//   questionSpec(course, id) -> QuestionSpec
//   paperIndex(course, paper) -> IndexFile: a paper's index file, read once a process (every reader in a run takes it here)
//   specOf(file, part, q) -> QuestionSpec
// The paper side's pieces are its stem (when it has regions) and each part that has regions, keyed by label; a
// question without parts is one piece, "stem". The scheme side has a piece per scheme row, "q" for a question marked
// whole, and one per marking principle its parts' types take ("principle:A": the social subjects'); a multiple-choice
// question has its key's letter and no scheme pieces. A part's label goes with its own piece,
// or, a part with none (a parent printed on its first child's line, "(a) (i) …"; a scheme row's "(a)(i)"), with the
// piece it is printed in.

import type { Course, PaperKey, QuestionId, SourceName } from "../core/course.ts";
import { Code, PipelineError } from "../core/errors.ts";
import type { Box } from "../core/geom.ts";
import type { Region } from "./questions.ts";
import { readIndex, type IndexFile, type Lab } from "./write.ts";

export interface SpecRegion { doc: SourceName; page: number; rect: Box }
export interface PieceSpec { key: string; regions: SpecRegion[]; labels: { part: string; page: number; box: Box; text: string }[] }
export interface QuestionSpec {
  id: QuestionId; paper: PaperKey; type: "mcq" | "written"; answer?: string;
  marks: number;                    // the question's total (the facts')
  number: { page: number; box: Box };
  parts: { label: string; parent?: string; marks: number | null }[];
  pieces: PieceSpec[];
  msPieces: PieceSpec[];
  head?: SpecRegion;
  partTotals?: { page: number; box: Box }[];   // its part's totals printed in its regions: no slot of its (H)
  marksApart?: true;                // its regions print no mark (its rubric's or its section heading's)
  whole?: true;                     // a passage translated whole: its scheme prints no number of its
  unnumbered?: true;                // a piece of writing: no number printed
  answerPages?: number;             // the answer pages after the paper's questions it is answered on (G17)
  answerArea?: SpecRegion[];        // the pages it is answered on after its paper's tasks (G17)
  others: { paper: SpecRegion[]; ms: SpecRegion[] };   // the paper's other questions' regions, each side's (membership's edge
}                                                      // never takes from them)

const files = new Map<string, IndexFile>();

export function paperIndex(course: Course, paper: PaperKey): IndexFile {
  const at = `${course.id}/${paper}`;
  let file = files.get(at);
  if (!file) {
    const read = readIndex(course, paper);
    if (!read) throw new PipelineError(Code.BAD_INPUT, `no index file for ${paper}`);
    files.set(at, (file = read));
  }
  return file;
}

export function questionSpec(course: Course, id: QuestionId): QuestionSpec {
  const m = /_p(\d+)_q(\d+)$/.exec(id)!;
  return specOf(paperIndex(course, course.paperOf(id)), Number(m[1]), Number(m[2]));
}

export function specOf(file: IndexFile, part: number, q: number): QuestionSpec {
  const e = file.questions.find((x) => x.part === part && x.q === q);
  if (!e) throw new PipelineError(Code.BAD_INPUT, `${file.paper}: no question ${part}_${q} in its index`);
  const paperDoc = file.sources.paper, msDoc = file.sources.ms;
  const on = (doc: SourceName, rs: readonly Region[]): SpecRegion[] => rs.map((r) => ({ doc, page: r.page, rect: r.rect }));
  const label = (part: string, l: Lab) => ({ part, page: l.page, box: l.box, text: l.text });
  /** each label with its part's piece, else the piece holding its middle (else the piece of its first child) */
  const place = (ps: PieceSpec[], labs: readonly [string, Lab][]) => {
    for (const [part, l] of labs) {
      const cx = (l.box[0] + l.box[2]) / 2, cy = (l.box[1] + l.box[3]) / 2;
      const p = ps.find((x) => x.key === part) ?? ps.find((x) => x.regions.some((r) => r.page === l.page && r.rect[0] <= cx && cx <= r.rect[2] && r.rect[1] <= cy && cy <= r.rect[3]))
        ?? ps.find((x) => x.key.startsWith(part + "."));
      p?.labels.push(label(part, l));
    }
    for (const p of ps) p.labels.sort((a, b) => a.page - b.page || a.box[1] - b.box[1] || a.box[0] - b.box[0]);
  };
  const pieces: PieceSpec[] = [];
  if (!e.parts?.length) pieces.push({ key: "stem", regions: on(paperDoc, e.regions), labels: [] });
  else {
    if (e.stem?.length) pieces.push({ key: "stem", regions: on(paperDoc, e.stem), labels: [] });
    for (const p of e.parts) if (p.regions.length) pieces.push({ key: p.label, regions: on(paperDoc, p.regions), labels: [] });
    place(pieces, e.parts.flatMap((p) => (p.lab ? [[p.label, p.lab] as [string, Lab]] : [])));
  }
  for (const x of e.sources ?? []) pieces.push({ key: `source:${x.n}`, regions: on(paperDoc, x.regions), labels: [] });   // (G16: a
                                                    // source it names, converted as its own piece: History's)
  const msPieces: PieceSpec[] = [];
  if (e.type === "written" && e.scheme && msDoc) {
    const rows = Object.entries(e.scheme.rows), order = (e.parts ?? []).map((p) => p.label);
    if (!rows.length) msPieces.push({ key: "q", regions: on(msDoc, e.scheme.regions), labels: [] });
    rows.sort(([a], [b]) => order.indexOf(a) - order.indexOf(b));
    for (const [l, rs] of rows) msPieces.push({ key: l, regions: on(msDoc, rs), labels: [] });
    place(msPieces, Object.entries(e.scheme.labs));
  }
  if (e.type === "written" && msDoc) for (const n of e.principles ?? []) {   // (the scheme's marking principles for its parts'
    const t = file.principles?.find((x) => x.n === n);                      //  types, principles.ts: an essay's grid, where it
    if (t?.regions.length) msPieces.push({ key: `principle:${n}`, regions: on(msDoc, t.regions), labels: [] });   //  has no scheme of its own)
  }
  const answer = e.type === "mcq" ? file.key.find(([n]) => Number(n) === q)?.[1] : undefined, rest = file.questions.filter((x) => x !== e);
  return {
    id: `${file.paper}_p${part}_q${q}`, paper: file.paper, type: e.type, marks: e.marks, ...(answer ? { answer } : {}),
    number: { page: e.page, box: e.box },
    parts: (e.parts ?? []).map((p) => ({ label: p.label, ...(p.parent ? { parent: p.parent } : {}), marks: p.marks })),
    pieces, msPieces,
    ...(e.scheme?.head && msDoc ? { head: { doc: msDoc, page: e.scheme.head.page, rect: e.scheme.head.rect } } : {}),
    ...(e.part_totals?.length ? { partTotals: e.part_totals.map((t) => ({ page: t.page, box: t.box })) } : {}),
    ...(e.marks_apart ? { marksApart: true as const } : {}),
    ...(e.whole ? { whole: true as const } : {}),
    ...(e.unnumbered ? { unnumbered: true as const } : {}),
    ...(e.answer_pages ? { answerPages: e.answer_pages } : {}),
    ...(e.answer_area ? { answerArea: on(paperDoc, e.answer_area) } : {}),
    others: { paper: rest.flatMap((x) => on(paperDoc, x.regions)), ms: msDoc ? rest.flatMap((x) => (x.scheme ? on(msDoc, x.scheme.regions) : [])) : [] },
  };
}
