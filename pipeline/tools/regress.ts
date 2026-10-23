// regress (run-and-tools 6.1): snapshots of results, Python's last run imported as one, and the differences between
// two by value.
//   node pipeline/tools/regress.ts import py-final (--course C | --all-courses)
//   node pipeline/tools/regress.ts save NAME (--course C | --all-courses) [--pages] [--measures] [--sources A,B]
//   node pipeline/tools/regress.ts diff NAME [OTHER] (--course C | --all-courses) [--tol 0.01] [--json FILE] [--shown 6]
//   node pipeline/tools/regress.ts list (--course C | --all-courses)
// A snapshot is courses/<course>/pipeline/snapshots/<name>.sqlite: items (kind, key, canonical JSON, zstd). Python's
// run gives per question its stage reports ("report.<stage>", each failure with its cause's code, convert.cause's
// rules), its question less the working keys ("q"), the working keys ("work": every "_" key and "from", by the object's
// id or path), its figure files' digests ("figures"), its sides' digests ("digest": run/review.ts's, what an old
// verdict judged), its stages' times ("times") and its comparison ("compare"). The
// page model gives "page" (<source>:<page>) and "measures" (<source>). diff compares numbers within --tol, everything
// else exactly, and prints each item's first differing paths; times count only when over twice as long and 5 s more.
// Without OTHER it compares with the current results of the kinds NAME holds (pages and measures, until stage 2).

import fs from "node:fs";
import path from "node:path";
import zlib from "node:zlib";
import { DatabaseSync } from "node:sqlite";
import { parseArgs } from "node:util";
import { split, strip } from "../core/chars.ts";
import { allCourses, loadCourse, type Course } from "../core/course.ts";
import { canonical, writeAtomic } from "../core/json.ts";
import { measureDoc } from "../measures/document.ts";
import { sideDigest } from "../run/review.ts";
import { buildNames, type NameTable } from "../pdf/names.ts";
import { loadDoc, type DocModel, type PageModel } from "../pdf/page.ts";

export const SHOWN = 6;             // differing paths shown per item
export const SLOWER = 5.0;          // s: an item twice as long as in the snapshot, and this much more, is slower
const STAGES = ["coverage", "figures", "layout", "maths", "reset", "structure"];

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

const stripChars = (s: string, chars: string) => { let a = 0, b = s.length; while (a < b && chars.includes(s[a]!)) a++; while (b > a && chars.includes(s[b - 1]!)) b--; return s.slice(a, b); };

/** convert.py's cause: a failure's reason with its particulars left out, what failures of one kind share */
export function cause(why: string): string {
  let w = why.replace(/\{.*\}/g, "{…}").replace(/'[^']*'|"[^"]*"/g, "…").replace(/\b(in )?(paper|ms)\b\s+[\w.]+/g, "");
  w = w.replace(/\bo\d+\b|\bp\d+\b|-?\d+(\.\d+)?|\b[A-Z](-[A-Z]|[A-Z]+)\b/g, "");
  const flat = stripChars(w.replace(/\s+/g, " "), " :;,.()…"), at = flat.indexOf(":");
  const head = at < 0 ? flat : flat.slice(0, at), rest = at < 0 ? "" : flat.slice(at + 1);
  const words = split(rest).map((x) => stripChars(x, "(),;.")).filter((x) => x && x !== "…" && x !== "{…}");
  if (!strip(head)) return [...words.join(" ")].slice(0, 60).join("");
  return [...(strip(head) + (split(head).length <= 1 && words.length ? ": " + words.slice(0, 4).join(" ") : ""))].slice(0, 60).join("");
}

/** a question's working keys (every "_" key, and "from") apart: [the question, {object id or path: {key: value}}];
 *  an id the question repeats (AH Mathematics' originals and their objects) is addressed by its path */
export function splitWork(question: unknown): [unknown, Record<string, Record<string, unknown>>] {
  const work: Record<string, Record<string, unknown>> = {}, ids = new Map<string, number>();
  const count = (v: unknown): void => {
    if (Array.isArray(v)) { v.forEach(count); return; }
    if (!v || typeof v !== "object") return;
    const o = v as Record<string, unknown>;
    if (typeof o.id === "string") ids.set(o.id, (ids.get(o.id) ?? 0) + 1);
    Object.values(o).forEach(count);
  };
  count(question);
  const walk = (v: unknown, at: string): unknown => {
    if (Array.isArray(v)) return v.map((x, i) => walk(x, `${at}[${i}]`));
    if (!v || typeof v !== "object") return v;
    const o = v as Record<string, unknown>, out: Record<string, unknown> = {};
    const where = typeof o.id === "string" && ids.get(o.id) === 1 ? o.id : at || ".";
    for (const [k, x] of Object.entries(o)) {
      if (k.startsWith("_") || k === "from") (work[where] ??= {})[k] = x;
      else out[k] = walk(x, at ? `${at}.${k}` : k);
    }
    return out;
  };
  return [walk(question, ""), work];
}

/** splitWork undone: the question with its working keys back where they were */
export function joinWork(question: unknown, work: Record<string, Record<string, unknown>>): unknown {
  const ids = new Map<string, number>();
  const count = (v: unknown): void => {
    if (Array.isArray(v)) { v.forEach(count); return; }
    if (!v || typeof v !== "object") return;
    const o = v as Record<string, unknown>;
    if (typeof o.id === "string") ids.set(o.id, (ids.get(o.id) ?? 0) + 1);
    Object.values(o).forEach(count);
  };
  count(question);
  const walk = (v: unknown, at: string): unknown => {
    if (Array.isArray(v)) return v.map((x, i) => walk(x, `${at}[${i}]`));
    if (!v || typeof v !== "object") return v;
    const o = v as Record<string, unknown>, out: Record<string, unknown> = {};
    for (const [k, x] of Object.entries(o)) out[k] = walk(x, at ? `${at}.${k}` : k);
    return Object.assign(out, work[typeof o.id === "string" && ids.get(o.id) === 1 ? o.id : at || "."] ?? {});
  };
  return walk(question, "");
}

export function importPython(course: Course, name = "py-final"): number {
  const dir = path.join(course.dir, "cache", "regress", name), compare = path.join(course.dir, "cache", "regress", `${name}-compare`);
  if (!fs.existsSync(dir)) throw new Error(`${course.id}: no ${dir}`);
  const file = path.join(course.path.snapshots, `${name}.sqlite`);
  fs.rmSync(file, { force: true }); fs.rmSync(`${file}-wal`, { force: true }); fs.rmSync(`${file}-shm`, { force: true });
  const snap = new Snapshot(file, true);
  let n = 0;
  snap.transaction(() => {
    for (const f of fs.readdirSync(dir).filter((f) => f.endsWith(".json")).sort()) {
      const id = f.slice(0, -5), d = JSON.parse(fs.readFileSync(path.join(dir, f), "utf8")) as Record<string, unknown>;
      for (const st of STAGES) {
        if (!d[st] || st === "figures") continue;     // (Python's snapshot keeps the figure digests under "figures")
        const r = d[st] as { bad?: unknown[] };
        snap.put(`report.${st}`, id, { ...r, ...(Array.isArray(r.bad) ? { bad: r.bad.map((b) => (b && typeof b === "object" && "why" in b ? { ...b, code: cause(String((b as { why: unknown }).why)) } : b)) } : {}) });
      }
      const [q, work] = splitWork(d.question);
      snap.put("q", id, q); snap.put("work", id, work);
      snap.put("digest", id, { paper: sideDigest(d.question as never, "paper"), ms: sideDigest(d.question as never, "ms") });   // (what an old verdict judged)
      snap.put("figures", id, d.figures ?? {});
      if (d.times) snap.put("times", id, d.times);
      const cf = path.join(compare, `${id}.compare.json`);
      if (fs.existsSync(cf)) snap.put("compare", id, JSON.parse(fs.readFileSync(cf, "utf8")));
      n++;
    }
    snap.meta("origin", "python"); snap.meta("from", path.relative(course.dir, dir)); snap.meta("made", new Date().toISOString());
  });
  snap.close();
  return n;
}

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

/** the current results of what a snapshot holds, made when asked for (pages and measures; questions come with stage
 *  2); a page the document no longer has is gone */
function current(course: Course, snap: Snapshot, names: NameTable): { get(kind: string, key: string): unknown; keys(): [string, string][] } {
  const unknown = snap.kinds().filter((k) => k !== "page" && k !== "measures");
  if (unknown.length) throw new Error(`no current results for ${unknown.join(", ")} before stage 2: name the other snapshot`);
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
  const { values, positionals } = parseArgs({ allowPositionals: true, options: { course: { type: "string" }, "all-courses": { type: "boolean" },
    pages: { type: "boolean" }, measures: { type: "boolean" }, sources: { type: "string" }, tol: { type: "string" }, json: { type: "string" },
    shown: { type: "string" } } });
  const [command, name, other] = positionals;
  const courses = values["all-courses"] ? allCourses() : values.course ? [values.course] : [];
  if (!command || !courses.length) throw new Error("usage: regress.ts import|save|diff|list [NAME [OTHER]] (--course C | --all-courses)");
  const tol = Number(values.tol ?? 0.01), shown = Number(values.shown ?? SHOWN), report: Record<string, ItemDiff[]> = {};
  let bad = 0;
  for (const c of courses) {
    const course = loadCourse(c), file = (n: string) => path.join(course.path.snapshots, `${n}.sqlite`);
    if (command === "import") {
      console.log(`${c}: ${importPython(course, name ?? "py-final")} questions imported`);
    } else if (command === "save") {
      if (!name) throw new Error("save NAME");
      const kinds = new Set([...(values.pages ? ["page"] : []), ...(values.measures ? ["measures"] : [])]);
      if (!kinds.size) throw new Error("save: --pages and/or --measures (questions come with stage 2)");
      const snap = new Snapshot(file(name), true);
      const n = saveCurrent(course, snap, kinds, values.sources ? values.sources.split(",") : null, buildNames(course));
      snap.meta("origin", "pipeline"); snap.meta("made", new Date().toISOString()); snap.close();
      console.log(`${c}: ${n} items saved in ${name}`);
    } else if (command === "diff") {
      if (!name) throw new Error("diff NAME [OTHER]");
      const a = new Snapshot(file(name)), b = other ? new Snapshot(file(other)) : current(course, a, buildNames(course));
      const found = diffSnapshots(a, b, tol, shown);
      report[c] = found;
      bad += found.length;
      const byKind = new Map<string, number>();
      for (const d of found) byKind.set(d.kind, (byKind.get(d.kind) ?? 0) + 1);
      console.log(`${c}: ${found.length} items differ${found.length ? ` (${[...byKind].map(([k, n]) => `${k} ${n}`).join(", ")})` : ""}`);
      for (const d of found.slice(0, 40)) console.log(`  ${d.kind} ${d.key}: ${d.how}${d.paths ? ` ${d.count} at ${d.paths.join(", ")}` : ""}`);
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
