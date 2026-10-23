// A question as the converter reads it (stage1-index 4.3, architecture 4): the index file's entry in the converter's
// terms, a format conversion with no geometry computed. Identical-question merges are the run's, not this reader's.
//   questionSpec(course, id) -> QuestionSpec (each paper's file read once)
//   specOf(file, part, q) -> QuestionSpec
// The paper side's pieces are its stem (when it has regions) and each part that has regions, keyed by label; a
// question without parts is one piece, "stem". The scheme side has a piece per scheme row, "q" for a question marked
// whole; a multiple-choice question has its key's letter and no scheme pieces.

import type { Course, PaperKey, QuestionId, SourceName } from "../core/course.ts";
import { Code, PipelineError } from "../core/errors.ts";
import type { Box } from "../core/geom.ts";
import type { Region } from "./questions.ts";
import { readIndex, type IndexFile, type Lab } from "./write.ts";

export interface SpecRegion { doc: SourceName; page: number; rect: Box }
export interface PieceSpec { key: string; regions: SpecRegion[]; labels: { part: string; page: number; box: Box; text: string }[] }
export interface QuestionSpec {
  id: QuestionId; paper: PaperKey; type: "mcq" | "written"; answer?: string;
  number: { page: number; box: Box };
  parts: { label: string; parent?: string; marks: number | null }[];
  pieces: PieceSpec[];
  msPieces: PieceSpec[];
  head?: SpecRegion;
}

const files = new Map<string, IndexFile>();

export function questionSpec(course: Course, id: QuestionId): QuestionSpec {
  const paper = course.paperOf(id), m = /_p(\d+)_q(\d+)$/.exec(id)!, at = `${course.id}/${paper}`;
  let file = files.get(at);
  if (!file) {
    const read = readIndex(course, paper);
    if (!read) throw new PipelineError(Code.BAD_INPUT, `no index file for ${paper}`);
    files.set(at, (file = read));
  }
  return specOf(file, Number(m[1]), Number(m[2]));
}

export function specOf(file: IndexFile, part: number, q: number): QuestionSpec {
  const e = file.questions.find((x) => x.part === part && x.q === q);
  if (!e) throw new PipelineError(Code.BAD_INPUT, `${file.paper}: no question ${part}_${q} in its index`);
  const paperDoc = file.sources.paper, msDoc = file.sources.ms;
  const on = (doc: SourceName, rs: readonly Region[]): SpecRegion[] => rs.map((r) => ({ doc, page: r.page, rect: r.rect }));
  const label = (part: string, l: Lab) => ({ part, page: l.page, box: l.box, text: l.text });
  const pieces: PieceSpec[] = [];
  if (!e.parts?.length) pieces.push({ key: "stem", regions: on(paperDoc, e.regions), labels: [] });
  else {
    if (e.stem?.length) pieces.push({ key: "stem", regions: on(paperDoc, e.stem), labels: [] });
    for (const p of e.parts) if (p.regions.length) pieces.push({ key: p.label, regions: on(paperDoc, p.regions), labels: p.lab ? [label(p.label, p.lab)] : [] });
  }
  const msPieces: PieceSpec[] = [];
  if (e.type === "written" && e.scheme && msDoc) {
    const rows = Object.entries(e.scheme.rows), order = (e.parts ?? []).map((p) => p.label);
    if (!rows.length) msPieces.push({ key: "q", regions: on(msDoc, e.scheme.regions), labels: [] });
    rows.sort(([a], [b]) => order.indexOf(a) - order.indexOf(b));
    for (const [l, rs] of rows) msPieces.push({ key: l, regions: on(msDoc, rs), labels: e.scheme.labs[l] ? [label(l, e.scheme.labs[l])] : [] });
  }
  const answer = e.type === "mcq" ? file.key.find(([n]) => Number(n) === q)?.[1] : undefined;
  return {
    id: `${file.paper}_p${part}_q${q}`, paper: file.paper, type: e.type, ...(answer ? { answer } : {}),
    number: { page: e.page, box: e.box },
    parts: (e.parts ?? []).map((p) => ({ label: p.label, ...(p.parent ? { parent: p.parent } : {}), marks: p.marks })),
    pieces, msPieces,
    ...(e.scheme?.head && msDoc ? { head: { doc: msDoc, page: e.scheme.head.page, rect: e.scheme.head.rect } } : {}),
  };
}
