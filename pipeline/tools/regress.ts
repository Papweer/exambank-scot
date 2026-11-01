// regress (docs/converter/run_and_tools.md, "regress"): snapshots of results and the differences between two by value.
//   node pipeline/tools/regress.ts save NAME (--course C | --all-courses) [--pages] [--measures] [--questions] [--sources A,B]
//   node pipeline/tools/regress.ts diff NAME [OTHER] (--course C | --all-courses) [--tol 0.01] [--json FILE] [--shown 6]
//   node pipeline/tools/regress.ts summary NAME [OTHER] (--course C | --all-courses)
//   node pipeline/tools/regress.ts content BASE [OTHER] (--course C | --all-courses) [--show] [--json FILE]
//   node pipeline/tools/regress.ts list (--course C | --all-courses)
// A snapshot is courses/<course>/pipeline/snapshots/<name>.sqlite: items (kind, key, canonical JSON, zstd). The page
// model gives "page" (<source>:<page>) and "measures" (<source>); a run's results, per question id, give "question"
// (its export JSON, its work file and its figure files' digests), "reports" (each stage's ok, failures and counts),
// "compare" (the comparison's report, without the checker's stamp), "todo" (its review list entry) and "times" (its
// own ms per node). diff compares numbers within --tol, everything else exactly, and prints each item's first differing
// paths; a question's times are told apart (a node over twice as long and 5 s more), never failing a diff. Without
// OTHER it compares with the current results of the kinds NAME holds: the page model and measures made now, the export
// and reports database on disk. summary counts, per course, the comparison's failures by check, the stages failing and
// the sides malformed or cleared, in each. content lists what each question says differently (content.ts): BASE and OTHER
// a snapshot of questions, or a folder of courses' data (a path: site/data, a commit's by git archive, a site export), OTHER
// by default the export on disk; like with like: a snapshot with the export, site data with a site export.

import fs from "node:fs";
import path from "node:path";
import zlib from "node:zlib";
import { DatabaseSync } from "node:sqlite";
import { parseArgs } from "node:util";
import { allCourses, loadCourse, type Course } from "../core/course.ts";
import { canonical, readJson, writeAtomic } from "../core/json.ts";
import { contentChange, type Change } from "./content.ts";
import { sha256 } from "../core/stamp.ts";
import { measureDoc } from "../measures/document.ts";
import { buildNames, type NameTable } from "../pdf/names.ts";
import { loadDoc, type DocModel, type PageModel } from "../pdf/page.ts";

export const SHOWN = 6;             // differing paths shown per item
export const SLOWER = 5.0;          // s: an item twice as long as in the snapshot, and this much more, is slower

/** a snapshot's file: items by kind and key, and a little about it */
export class Snapshot {
  private db: DatabaseSync;
  constructor(file: string, create = false) {
    if (!create && !fs.existsSync(file)) throw new Error(`no snapshot ${file}`);
    fs.mkdirSync(path.dirname(file), { recursive: true });
    this.db = new DatabaseSync(file);
    this.db.exec(`PRAGMA journal_mode = WAL; CREATE TABLE IF NOT EXISTS items (kind TEXT NOT NULL, key TEXT NOT NULL, value BLOB NOT NULL,
      PRIMARY KEY (kind, key)); CREATE TABLE IF NOT EXISTS meta (key TEXT PRIMARY KEY, value TEXT NOT NULL)`);
  }
  put(kind: string, key: string, value: unknown): void {
    this.db.prepare("INSERT OR REPLACE INTO items (kind, key, value) VALUES (?, ?, ?)").run(kind, key, zlib.zstdCompressSync(Buffer.from(canonical(plain(value)))));
  }
  get(kind: string, key: string): unknown {
    const row = this.db.prepare("SELECT value FROM items WHERE kind = ? AND key = ?").get(kind, key) as { value: Uint8Array } | undefined;
    return row ? JSON.parse(zlib.zstdDecompressSync(row.value).toString("utf8")) : undefined;
  }
  keys(): [string, string][] {
    return (this.db.prepare("SELECT kind, key FROM items ORDER BY kind, key").all() as { kind: string; key: string }[]).map((r) => [r.kind, r.key]);
  }
  kinds(): string[] { return (this.db.prepare("SELECT DISTINCT kind FROM items ORDER BY kind").all() as { kind: string }[]).map((r) => r.kind); }
  meta(key: string, value?: string): string | undefined {
    if (value !== undefined) { this.db.prepare("INSERT OR REPLACE INTO meta (key, value) VALUES (?, ?)").run(key, value); return value; }
    return (this.db.prepare("SELECT value FROM meta WHERE key = ?").get(key) as { value: string } | undefined)?.value;
  }
  transaction(fn: () => void): void {
    this.db.exec("BEGIN");
    try { fn(); this.db.exec("COMMIT"); } catch (e) { this.db.exec("ROLLBACK"); throw e; }
  }
  close(): void { this.db.close(); }
}

/** typed arrays as plain arrays (a value as canonical JSON writes it) */
const plain = (v: unknown): unknown => JSON.parse(JSON.stringify(v, (_k, x: unknown) => (ArrayBuffer.isView(x) ? Array.from(x as Float64Array) : x)) ?? "null");

/** a page as a snapshot keeps it: its glyphs, drawings and pictures, a row each */
export function pageValue(doc: DocModel, pg: PageModel): unknown {
  const g = pg.glyphs, d = pg.drawings, p = pg.pictures, four = (a: Float64Array, i: number) => [...a.subarray(4 * i, 4 * i + 4)];
  return { w: pg.w, h: pg.h,
    glyphs: Array.from({ length: g.n }, (_, k) => [g.c[k], g.x[k], g.y[k], g.size[k], doc.fonts[g.font[k]!]!.name, g.bold[k], g.italic[k], g.color[k],
      doc.dirs[2 * g.dir[k]!], doc.dirs[2 * g.dir[k]! + 1], ...four(g.box, k), ...four(g.ink, k), g.seq[k]]),
    drawings: Array.from({ length: d.n }, (_, i) => [d.kind[i], ...four(d.box, i), d.fill[i], d.stroke[i], d.width[i], d.dash[i], d.seq[i]]),
    pictures: Array.from({ length: p.n }, (_, i) => [p.kind[i], ...four(p.box, i), p.seq[i], p.mask[i]]) };
}

function saveCurrent(course: Course, snap: Snapshot, kinds: Set<string>, sources: string[] | null, names: NameTable): number {
  let n = 0;
  for (const src of sources ?? course.sources()) {
    const doc = loadDoc(course, src, names);
    snap.transaction(() => {
      if (kinds.has("page")) for (let p = 0; p < doc.pages; p++) { snap.put("page", `${src}:${p}`, pageValue(doc, doc.page(p))); n++; }
      if (kinds.has("measures")) { snap.put("measures", src, measureDoc(doc)); n++; }
    });
  }
  return n;
}

const RESULTS = ["question", "reports", "compare", "todo", "times"] as const;

/** a course's run results on disk, per question: its export (the question, its work file, its figure files' digests)
 *  and its rows in the reports database */
export function runResults(course: Pick<Course, "path">): { get(kind: string, key: string): unknown; keys(): [string, string][] } {
  const dir = path.join(course.path.export, "q"), items = new Map<string, unknown>();
  const ids = fs.existsSync(dir) ? fs.readdirSync(dir).filter((f) => f.endsWith(".json") && !f.endsWith(".work.json")).map((f) => f.slice(0, -5)).sort() : [];
  for (const id of ids) {
    const figs = path.join(dir, id), figures: Record<string, string> = {};
    if (fs.existsSync(figs)) for (const f of fs.readdirSync(figs).sort()) figures[f] = sha256(fs.readFileSync(path.join(figs, f))).slice(0, 16);
    const work = path.join(dir, `${id}.work.json`);
    items.set(`question\u0000${id}`, { q: readJson(path.join(dir, `${id}.json`)), work: fs.existsSync(work) ? readJson(work) : null, figures });
  }
  if (fs.existsSync(course.path.reports)) {
    const db = new DatabaseSync(course.path.reports, { readOnly: true }), json = (v: unknown) => JSON.parse(String(v));
    const add = (kind: string, id: string, f: (v: Record<string, unknown>) => void) => {
      const k = `${kind}\u0000${id}`, v = (items.get(k) ?? {}) as Record<string, unknown>;
      f(v);
      items.set(k, v);
    };
    for (const r of db.prepare("SELECT qid, stage, ok, failures, counts FROM report").all()) add("reports", String(r.qid), (v) => { v[String(r.stage)] = { ok: r.ok === 1, failures: json(r.failures), counts: json(r.counts) }; });
    for (const r of db.prepare("SELECT qid, body FROM compare").all()) { const { checker: _, ...body } = json(r.body) as Record<string, unknown>; items.set(`compare\u0000${r.qid}`, body); }
    for (const r of db.prepare("SELECT qid, body FROM todo").all()) items.set(`todo\u0000${r.qid}`, json(r.body));
    for (const r of db.prepare("SELECT qid, node, ms FROM time").all()) add("times", String(r.qid), (v) => { v[String(r.node)] = Number(r.ms); });
    db.close();
  }
  const keys = [...items.keys()].map((k) => k.split("\u0000") as [string, string]).sort((a, b) => (a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : a[1] < b[1] ? -1 : a[1] > b[1] ? 1 : 0));
  return { keys: () => keys, get: (kind, key) => (items.has(`${kind}\u0000${key}`) ? plain(items.get(`${kind}\u0000${key}`)) : undefined) };
}

/** a run's counts: the comparison's failures by check, each stage's failing questions, sides malformed and cleared */
export function summary(r: { get(kind: string, key: string): unknown; keys(): [string, string][] }): Map<string, number> {
  const out = new Map<string, number>(), add = (k: string, n = 1) => out.set(k, (out.get(k) ?? 0) + n);
  for (const [kind, key] of r.keys()) {
    const v = r.get(kind, key) as Record<string, unknown>;
    if (kind === "compare") for (const checks of Object.values((v.frames ?? {}) as Record<string, Record<string, { bad?: unknown[] }>>))
      for (const [check, c] of Object.entries(checks)) add(check, c.bad?.length ?? 0);
    if (kind === "reports") for (const [stage, rep] of Object.entries(v as Record<string, { ok: boolean }>)) if (!rep.ok) add(`fail-${stage}`);
    if (kind === "todo") for (const side of Object.values((v.todo ?? {}) as Record<string, { why: string[]; malformed?: string[] }>)) {
      add("sides");
      if (side.malformed?.length) add("malformed");
      if (!side.why.length) add("clean");
    }
  }
  return out;
}

/** the paths where two values differ (numbers within tol), at most `limit` of them, and how many there are */
export function differences(a: unknown, b: unknown, tol: number, limit = SHOWN): { paths: string[]; count: number } {
  const paths: string[] = [];
  let count = 0;
  const add = (p: string) => { count++; if (paths.length < limit) paths.push(p || "."); };
  const walk = (x: unknown, y: unknown, p: string): void => {
    if (typeof x === "number" && typeof y === "number") { if (!(x === y || Math.abs(x - y) <= tol)) add(p); return; }
    if (Array.isArray(x) && Array.isArray(y)) {
      if (x.length !== y.length) add(`${p}.length`);
      for (let i = 0; i < Math.min(x.length, y.length); i++) walk(x[i], y[i], `${p}[${i}]`);
      return;
    }
    if (x && y && typeof x === "object" && typeof y === "object" && !Array.isArray(x) && !Array.isArray(y)) {
      const o = x as Record<string, unknown>, q = y as Record<string, unknown>;
      for (const k of new Set([...Object.keys(o), ...Object.keys(q)])) {
        if (!(k in o) || !(k in q)) add(`${p}.${k}`);
        else walk(o[k], q[k], `${p}.${k}`);
      }
      return;
    }
    if (x !== y) add(p);
  };
  walk(a, b, "");
  return { paths, count };
}

type Question = Readonly<Record<string, unknown>>;

/** a course's questions, each read when asked for: from a snapshot, a folder of courses' data, or (none named) its export */
function questionsOf(course: Course, c: string, from?: string): Map<string, () => Question> {
  if (from && !from.includes("/")) {
    const snap = new Snapshot(path.join(course.path.snapshots, `${from}.sqlite`));
    return new Map(snap.keys().filter(([kind]) => kind === "question").map(([, id]) => [id, () => (snap.get("question", id) as { q: Question }).q]));
  }
  const dir = from ? path.join(from, c, "q") : path.join(course.path.export, "q");
  const ids = fs.existsSync(dir) ? fs.readdirSync(dir).filter((f) => f.endsWith(".json") && !f.endsWith(".work.json")).map((f) => f.slice(0, -5)).sort() : [];
  return new Map(ids.map((id) => [id, () => readJson(path.join(dir, `${id}.json`)) as Question]));
}

export interface ContentReport { changes: Change[]; gone: string[]; added: string[]; same: number; otherwise: number }

/** two sets of a course's questions by what they say; otherwise: those saying the same, their files differing */
export function contentReport(a: Map<string, () => Question>, b: Map<string, () => Question>): ContentReport {
  const out: ContentReport = { changes: [], gone: [...a.keys()].filter((id) => !b.has(id)), added: [...b.keys()].filter((id) => !a.has(id)), same: 0, otherwise: 0 };
  for (const [id, read] of a) {
    const other = b.get(id);
    if (!other) continue;
    const x = read(), y = other(), change = contentChange(id, x, y);
    if (change) out.changes.push(change);
    else if (canonical(x) === canonical(y)) out.same++;
    else out.otherwise++;
  }
  return out;
}

interface ItemDiff { kind: string; key: string; how: string; paths?: string[]; count?: number }

export function diffSnapshots(a: Snapshot, b: { get(kind: string, key: string): unknown; keys(): [string, string][] }, tol: number, shown = SHOWN): ItemDiff[] {
  const out: ItemDiff[] = [], seen = new Set<string>();
  for (const [kind, key] of [...a.keys(), ...b.keys()]) {
    const id = `${kind}\u0000${key}`;
    if (seen.has(id)) continue;
    seen.add(id);
    const x = a.get(kind, key), y = b.get(kind, key);
    if (x === undefined || y === undefined) { out.push({ kind, key, how: x === undefined ? "new" : "gone" }); continue; }
    if (kind === "times") {
      const t = x as Record<string, number>, u = y as Record<string, number>;
      for (const st of Object.keys(t)) if (typeof t[st] === "number" && typeof u[st] === "number" && u[st]! > 2 * t[st]! && u[st]! - t[st]! > SLOWER) out.push({ kind, key, how: `slower: ${st}` });
      continue;
    }
    const d = differences(x, y, tol, shown);
    if (d.count) out.push({ kind, key, how: "differs", paths: d.paths, count: d.count });
  }
  return out;
}

/** the current results of what a snapshot holds, made when asked for (pages and measures); a page the document no
 *  longer has is gone */
function current(course: Course, snap: Snapshot, names: NameTable): { get(kind: string, key: string): unknown; keys(): [string, string][] } {
  const kinds = snap.kinds(), unknown = kinds.filter((k) => k !== "page" && k !== "measures" && !(RESULTS as readonly string[]).includes(k));
  if (unknown.length) throw new Error(`no current results for ${unknown.join(", ")}: name the other snapshot`);
  if (kinds.some((k) => (RESULTS as readonly string[]).includes(k))) {
    if (kinds.some((k) => k === "page" || k === "measures")) throw new Error("a snapshot of both pages and results: diff it with another snapshot");
    const now = runResults(course), held = new Set(kinds);
    const keys = now.keys().filter(([kind]) => held.has(kind));
    return { keys: () => keys, get: (kind, key) => (held.has(kind) ? now.get(kind, key) : undefined) };
  }
  const docs = new Map<string, DocModel>(), doc = (src: string) => docs.get(src) ?? docs.set(src, loadDoc(course, src, names)).get(src)!;
  const keys = snap.keys().filter(([kind, key]) => kind === "measures" || Number(key.slice(key.lastIndexOf(":") + 1)) < doc(key.slice(0, key.lastIndexOf(":"))).pages);
  return {
    keys: () => keys,
    get(kind, key) {
      if (kind === "measures") return plain(measureDoc(doc(key)));
      if (kind === "page") {
        const src = key.slice(0, key.lastIndexOf(":")), p = Number(key.slice(key.lastIndexOf(":") + 1));
        return p < doc(src).pages ? plain(pageValue(doc(src), doc(src).page(p))) : undefined;
      }
      return undefined;
    },
  };
}

if (import.meta.main) {
  const { values, positionals } = parseArgs({ allowPositionals: true, options: { course: { type: "string" }, "all-courses": { type: "boolean" }, show: { type: "boolean" },
    pages: { type: "boolean" }, measures: { type: "boolean" }, questions: { type: "boolean" }, sources: { type: "string" }, tol: { type: "string" }, json: { type: "string" },
    shown: { type: "string" } } });
  const [command, name, other] = positionals;
  const courses = values["all-courses"] ? allCourses() : values.course ? [values.course] : [];
  if (!command || !courses.length) throw new Error("usage: regress.ts save|diff|summary|content|list [NAME [OTHER]] (--course C | --all-courses)");
  const tol = Number(values.tol ?? 0.01), shown = Number(values.shown ?? SHOWN), report: Record<string, ItemDiff[] | ContentReport> = {};
  let bad = 0;
  for (const c of courses) {
    const course = loadCourse(c), file = (n: string) => path.join(course.path.snapshots, `${n}.sqlite`);
    if (command === "save") {
      if (!name) throw new Error("save NAME");
      const kinds = new Set([...(values.pages ? ["page"] : []), ...(values.measures ? ["measures"] : [])]);
      if (!kinds.size && !values.questions) throw new Error("save: --pages, --measures or --questions");
      if (kinds.size && values.questions) throw new Error("save: the page model (--pages, --measures) or a run's results (--questions), not both");
      const snap = new Snapshot(file(name), true);
      let n = 0;
      if (values.questions) {
        const now = runResults(course);
        snap.transaction(() => { for (const [kind, key] of now.keys()) { snap.put(kind, key, now.get(kind, key)); n++; } });
      } else n = saveCurrent(course, snap, kinds, values.sources ? values.sources.split(",") : null, buildNames(course));
      snap.meta("origin", "pipeline"); snap.meta("made", new Date().toISOString()); snap.close();
      console.log(`${c}: ${n} items saved in ${name}`);
    } else if (command === "diff") {
      if (!name) throw new Error("diff NAME [OTHER]");
      const a = new Snapshot(file(name)), b = other ? new Snapshot(file(other)) : current(course, a, buildNames(course));
      const all = diffSnapshots(a, b, tol, shown), found = all.filter((d) => d.kind !== "times"), slower = all.length - found.length;
      report[c] = all;
      bad += found.length;
      const byKind = new Map<string, number>();
      for (const d of found) byKind.set(d.kind, (byKind.get(d.kind) ?? 0) + 1);
      console.log(`${c}: ${found.length} items differ${found.length ? ` (${[...byKind].map(([k, n]) => `${k} ${n}`).join(", ")})` : ""}${slower ? `; ${slower} questions slower (a node twice as long and ${SLOWER} s more: a cache made again shows so)` : ""}`);
      for (const d of found.slice(0, 40)) console.log(`  ${d.kind} ${d.key}: ${d.how}${d.paths ? ` ${d.count} at ${d.paths.join(", ")}` : ""}`);
    } else if (command === "summary") {
      if (!name) throw new Error("summary NAME [OTHER]");
      const a = new Snapshot(file(name)), b = other ? new Snapshot(file(other)) : current(course, a, buildNames(course));
      const x = summary(a), y = summary(b), checks = [...new Set([...x.keys(), ...y.keys()])].sort();
      console.log(`${c}: ${checks.map((k) => (x.get(k) ?? 0) === (y.get(k) ?? 0) ? `${k} ${x.get(k) ?? 0}` : `${k} ${x.get(k) ?? 0} -> ${y.get(k) ?? 0}`).join(" · ")}`);
    } else if (command === "content") {
      if (!name) throw new Error("content BASE [OTHER]");
      const r = contentReport(questionsOf(course, c, name), questionsOf(course, c, other)), sum = (f: (d: Change) => number) => r.changes.reduce((n, d) => n + f(d), 0);
      const apart = r.changes.filter((d) => d.texts[0] !== d.texts[1]).length;
      report[c] = r;
      bad += r.changes.length + r.gone.length + r.added.length;
      console.log(`${c}: ${r.changes.length} say something else, ${r.same} the same, ${r.otherwise} the same with other files; formulas ${sum((d) => d.gone.length)} gone, ${sum((d) => d.come.length)} come; words ${sum((d) => d.wordsGone.length)} gone, ${sum((d) => d.wordsCome.length)} come; ${apart} with another number of texts${r.gone.length ? `; ${r.gone.length} questions gone` : ""}${r.added.length ? `; ${r.added.length} questions new` : ""}`);
      if (values.show) for (const d of r.changes) {
        console.log(`## ${c} ${d.id}${d.texts[0] === d.texts[1] ? "" : ` texts ${d.texts[0]} -> ${d.texts[1]}`}`);
        for (const t of d.gone) console.log(`  - ${t}`);
        for (const t of d.come) console.log(`  + ${t}`);
        if (d.wordsGone.length || d.wordsCome.length) console.log(`  words ${d.wordsGone.join(" ")} -> ${d.wordsCome.join(" ")}`);
      }
    } else if (command === "list") {
      const dir = course.path.snapshots, names = fs.existsSync(dir) ? fs.readdirSync(dir).filter((f) => f.endsWith(".sqlite")) : [];
      for (const f of names.sort()) {
        const s = new Snapshot(path.join(dir, f));
        console.log(`${c} ${f.slice(0, -7)}: ${s.meta("origin") ?? "?"}, ${s.meta("made") ?? "?"}, ${s.kinds().join(" ")}`);
        s.close();
      }
    } else throw new Error(`unknown command ${command}`);
  }
  if (values.json) writeAtomic(values.json, JSON.stringify(report, null, 1));
  process.exitCode = bad ? 1 : 0;
}
