// The question context (docs/converter/run_and_tools.md, "The question context"): one question's work as lazy,
// memoised, timed nodes. A stage asks the context for what it needs (ctx.spec(), ctx.doc(source), and the nodes the
// later stages add), each made once however many stages ask; each node's own time is kept (its children's and its
// documents' loading taken out), and a document's loading is charged to the document, so the slow lists show questions,
// not whichever came first.
//   new QuestionContext(course, id, env, at?): at(node) is told each node as it starts (the watchdog's "where")
//   ctx.node(name, make) -> make()'s value, once (or its error, thrown again); ctx.time(name, work): work timed as a
//   node, every call (a stage, the writer's figure files); ctx.doc(source); ctx.page(source, i),
//   ctx.ruled(source, i) (with its rule lines); ctx.measures(source); ctx.ix(source), ctx.ixPage(source, i) (the index's view: words, columns);
//   ctx.docWork(source, work): lazy document work charged to the document; ctx.names(); ctx.spec()
//   ctx.times: own ms per node; ctx.docTimes: ms per document loaded; ctx.failedAt: the node an error came from
//   workerEnv(bytes): a worker's documents (least recently used out past `bytes`) and name tables, shared by its tasks
// PIPELINE_FREEZE=1 deep-freezes each node's value, to catch a stage changing another's (documents are not frozen:
// their pages are read on first use).

import type { Course, QuestionId, SourceName } from "../core/course.ts";
import { ixDoc, type IxDoc, type IxPage } from "../index/doc.ts";
import { questionSpec, type QuestionSpec } from "../index/spec.ts";
import { docMeasures, type DocMeasures } from "../measures/document.ts";
import { buildNames, type NameTable } from "../pdf/names.ts";
import { loadDoc, type DocModel, type PageModel } from "../pdf/page.ts";
import { openDoc, type OpenDoc } from "../pdf/replay.ts";

export const DOC_BYTES = 400e6;      // a worker's documents, at most (about: 3 × their raw traces' arrays)
const FREEZE = process.env.PIPELINE_FREEZE === "1";

export interface WorkerEnv {
  names(course: Course): NameTable;
  doc(course: Course, source: SourceName): { doc: DocModel; ms: number };   // ms: its loading, 0 when held
  measures(course: Course, source: SourceName): { measures: DocMeasures; ms: number };   // (kept with its document)
  open(course: Course, source: SourceName): OpenDoc;   // the PDF open in MuPDF, for replay (kept with its document)
}

/** the bytes of a value's typed arrays */
function arrayBytes(v: unknown, seen = new Set<unknown>()): number {
  if (!v || typeof v !== "object" || seen.has(v)) return 0;
  seen.add(v);
  if (ArrayBuffer.isView(v)) return v.byteLength;
  let n = 0;
  for (const x of Array.isArray(v) ? v : Object.values(v)) n += arrayBytes(x, seen);
  return n;
}

export function workerEnv(limit = DOC_BYTES): WorkerEnv {
  const names = new Map<string, NameTable>(), docs = new Map<string, { doc: DocModel; bytes: number; measures?: DocMeasures; open?: OpenDoc }>();   // (in use order)
  let held = 0;
  const env: WorkerEnv = {
    names(course) {
      let n = names.get(course.id);
      if (!n) names.set(course.id, (n = buildNames(course)));
      return n;
    },
    doc(course, source) {
      const key = `${course.id}/${source}`, hit = docs.get(key);
      if (hit) { docs.delete(key); docs.set(key, hit); return { doc: hit.doc, ms: 0 }; }
      const t0 = performance.now(), doc = loadDoc(course, source, env.names(course)), bytes = 3 * arrayBytes(doc.raw);
      docs.set(key, { doc, bytes });
      held += bytes;
      for (const [k, v] of docs) {
        if (held <= limit || k === key) break;
        docs.delete(k);
        held -= v.bytes;
        v.open?.close();
      }
      return { doc, ms: performance.now() - t0 };
    },
    open(course, source) {
      const { doc } = env.doc(course, source), held = docs.get(`${course.id}/${source}`)!;
      return (held.open ??= openDoc(course.pdf(source), doc.raw));
    },
    measures(course, source) {
      const { doc, ms } = env.doc(course, source), held = docs.get(`${course.id}/${source}`)!;
      if (held.measures) return { measures: held.measures, ms };
      const t0 = performance.now();
      held.measures = docMeasures(doc, env.names(course));
      return { measures: held.measures, ms: ms + performance.now() - t0 };
    },
  };
  return env;
}

function deepFreeze(v: unknown, seen = new Set<unknown>()): void {
  if (!v || typeof v !== "object" || seen.has(v) || ArrayBuffer.isView(v)) return;
  seen.add(v);
  Object.freeze(v);
  for (const x of v instanceof Map ? v.values() : Object.values(v)) deepFreeze(x, seen);
}

export class QuestionContext {
  readonly course: Course;
  readonly id: QuestionId;
  readonly times = new Map<string, number>();
  readonly docTimes = new Map<string, number>();
  readonly files: { path: string; text?: string; bytes?: Uint8Array }[] = [];   // what its stages write (under the course's export folder)
  failedAt: string | null = null;
  digest: string | null = null;     // the export's content hash (its JSON and its figure files'), once exported
  private readonly env: WorkerEnv;
  private readonly at?: (node: string) => void;
  private readonly memo = new Map<string, unknown>();
  private readonly errors = new Map<string, unknown>();   // (a node that threw: its error, thrown again to every later asker)
  private readonly open: number[] = [];          // per node being made: the ms its children took

  constructor(course: Course, id: QuestionId, env: WorkerEnv, at?: (node: string) => void) {
    this.course = course;
    this.id = id;
    this.env = env;
    this.at = at;
  }

  /** another question of the course, sharing this one's documents (the old papers' grid: the newest paper's frames) */
  other(id: QuestionId): QuestionContext {
    return new QuestionContext(this.course, id, this.env);
  }

  /** whether a node has been made (its value kept) */
  has(name: string): boolean {
    return this.memo.has(name);
  }

  node<T>(name: string, make: () => T): T {
    if (this.memo.has(name)) return this.memo.get(name) as T;
    if (this.errors.has(name)) { this.failedAt ??= name; throw this.errors.get(name); }   // (never made twice: a throw
    let value: T;                                                                          //  partway left its files once)
    try {
      value = this.time(name, make);
    } catch (e) {
      this.failedAt ??= name;
      this.errors.set(name, e);
      throw e;
    }
    if (FREEZE) deepFreeze(value);
    this.memo.set(name, value);
    return value;
  }

  /** work timed as a node is (its own time under name, added up over calls; its children's taken out) but neither kept
   *  nor its error recorded: a stage, a writer's figure files */
  time<T>(name: string, work: () => T): T {
    this.at?.(name);
    const t0 = performance.now();
    this.open.push(0);
    try {
      return work();
    } finally {
      const total = performance.now() - t0, children = this.open.pop()!;
      this.times.set(name, (this.times.get(name) ?? 0) + total - children);
      if (this.open.length) this.open[this.open.length - 1]! += total;
    }
  }

  /** time a document took (ms, its own) charged to it, and the elapsed time taken out of the asking node's own */
  private charge(source: SourceName, ms: number, elapsed = ms): void {
    if (ms) this.docTimes.set(source, (this.docTimes.get(source) ?? 0) + ms);
    if (this.open.length) this.open[this.open.length - 1]! += elapsed;
  }

  doc(source: SourceName): DocModel {
    const key = `doc:${source}`;
    if (this.memo.has(key)) return this.memo.get(key) as DocModel;
    this.at?.(key);
    const t0 = performance.now(), { doc, ms } = this.env.doc(this.course, source);
    this.charge(source, ms, performance.now() - t0);
    this.memo.set(key, doc);
    return doc;
  }

  /** work a document keeps once done (a page read, its rule lines, the index's words): its time charged to the
   *  document, not to whichever question asked first */
  docWork<T>(source: SourceName, work: () => T): T {
    const t0 = performance.now(), value = work(), ms = performance.now() - t0;
    if (ms > 0.05) this.charge(source, ms);
    return value;
  }

  /** a page of a document, read on first use */
  page(source: SourceName, i: number): PageModel {
    const doc = this.doc(source);
    return this.docWork(source, () => doc.page(i));
  }

  /** a page with its rule lines made (structure/rulelines.ts) */
  ruled(source: SourceName, i: number): PageModel {
    const pg = this.page(source, i);
    this.docWork(source, () => pg.rules());
    return pg;
  }

  /** the index's view of a page (its words, rules) */
  ixPage(source: SourceName, i: number): IxPage {
    const ix = this.ix(source);
    return this.docWork(source, () => ix.page(i));
  }

  /** the document open in MuPDF, for replay */
  pdf(source: SourceName): OpenDoc {
    return this.docWork(source, () => this.env.open(this.course, source));
  }

  /** the document's measures (furniture, profiles), charged to the document as its loading is */
  measures(source: SourceName): DocMeasures {
    const key = `measures:${source}`;
    if (this.memo.has(key)) return this.memo.get(key) as DocMeasures;
    this.at?.(key);
    const t0 = performance.now(), { measures, ms } = this.env.measures(this.course, source);
    this.charge(source, ms, performance.now() - t0);
    this.memo.set(key, measures);
    return measures;
  }

  /** the index's view of a document (its words, columns, rules: index/doc.ts), charged to the document */
  ix(source: SourceName): IxDoc {
    const key = `ix:${source}`;
    if (this.memo.has(key)) return this.memo.get(key) as IxDoc;
    const measures = this.measures(source), t0 = performance.now(), ix = ixDoc(this.doc(source), measures), ms = performance.now() - t0;
    if (ms > 0.05) this.charge(source, ms);
    this.memo.set(key, ix);
    return ix;
  }

  names(): NameTable {
    return this.env.names(this.course);
  }

  spec(): QuestionSpec {
    return this.node("spec", () => questionSpec(this.course, this.id));
  }
}
