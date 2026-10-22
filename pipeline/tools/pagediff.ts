// The page model against Python's page caches (stage1-pdf 8; until stage 5). Python's pages come from
// tools/pages_json.py, so nothing here reads a pickle.
//   node pipeline/tools/pagediff.ts COURSE [SOURCE...] [--examples N] [--json FILE] [--record]
// Glyphs are matched by character and origin within 0.02 pt, then by origin alone, then by character and x (a glyph
// placed by its ink); drawings by Python's drawing number (get_drawings skipped paths with no lines or curves) and
// box, then by number alone; pictures by overlap. Each difference is counted by field, with examples, and goes to the
// first accepted class (pipeline/accepted.json) that explains it. Shown: the differences no class explains, and a class
// grown by more than 10% over its recorded count; either exits 1. --record writes this course's counts.

import { spawn } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import readline from "node:readline";
import { parseArgs } from "node:util";
import * as mupdf from "mupdf";
import { loadCourse } from "../core/course.ts";
import { ROOT } from "../core/root.ts";
import { buildNames } from "../pdf/names.ts";
import { loadDoc, type DocModel, type PageModel } from "../pdf/page.ts";
import { Item } from "../pdf/paths.ts";
import { Cmd, Op } from "../pdf/trace.ts";

const TOL = 0.02;
const { values, positionals } = parseArgs({ allowPositionals: true, options: { examples: { type: "string" }, json: { type: "string" }, record: { type: "boolean" } } });
const [course, ...sources] = positionals;
if (!course) throw new Error("usage: pagediff COURSE [SOURCE...] [--examples N] [--json FILE]");
const EXAMPLES = Number(values.examples ?? 6);

interface PyGlyph { c: string; f: string; sz: number; b: boolean; i: boolean; col: string | null; dir: number[]; x: number; y: number;
  bb: number[]; sq: number; px?: number; py?: number; ring?: number }
interface PyDrawing { k: string; r: number[]; fill: string | null; stroke: string | null; w: number; items: (string | number)[][]; sq: number; dash?: number }
interface PyPicture { r: number[]; px?: number[]; mask?: number }
interface PyPage { source: string; page: number; w: number; h: number; glyphs: PyGlyph[]; drawings: PyDrawing[]; pictures: PyPicture[] }

// The accepted classes: what each explains is code, its reason and recorded counts data (pipeline/accepted.json).
type Ex = Record<string, unknown> & { python?: unknown; ours?: unknown };
const sameX = (e: Ex) => { const a = e.python as number[], b = e.ours as number[]; return Math.abs(a[0]! - b[0]!) <= 0.03 && Math.abs(a[2]! - b[2]!) <= 0.03; };
const NAMES_IMPROVED = new Set([" →ﬁ", " →0", "d→ ", "�→ "]);
const CLASSES: { id: string; explains: (kind: string, e: Ex) => boolean }[] = [
  { id: "ink-boxes", explains: (k, e) => k === "glyph bb" && sameX(e) },
  { id: "flipped-by-ink", explains: (k) => k === "glyph y" },
  { id: "names-improved", explains: (k, e) => k === "glyph c" && NAMES_IMPROVED.has(`${e.python}→${e.ours}`) },
  { id: "text-layer-drops", explains: (k, e) => k === "glyph: ours alone" && e.rawdictDrops === true },
  { id: "mask-definitions", explains: (k, e) => k === "drawing: Python's alone" && e.mask === 1 },
  { id: "drawing-windows", explains: (k) => k === "drawing r" },
  { id: "shading-boxes", explains: (k) => k === "picture: a shading's whole-point box" },
  { id: "tiles", explains: (k) => k.endsWith("(tile)") },
  { id: "picture-clips", explains: (k) => k.startsWith("picture") },
];
const ACCEPTED = path.join(ROOT, "pipeline", "accepted.json");
interface Accepted { id: string; stage: string; reason: string; accepted: string; counts: Record<string, number> }

const counts = new Map<string, number>(), examples = new Map<string, unknown[]>(), byClass = new Map<string, number>();
function note(kind: string, example: Ex): void {
  const cls = CLASSES.find((c) => c.explains(kind, example));
  if (cls) { byClass.set(cls.id, (byClass.get(cls.id) ?? 0) + 1); kind = `${cls.id}: ${kind}`; }
  counts.set(kind, (counts.get(kind) ?? 0) + 1);
  const list = examples.get(kind) ?? [];
  if (list.length < EXAMPLES) list.push(example);
  examples.set(kind, list);
}
const near = (a: number, b: number) => Math.abs(a - b) <= TOL;
const nearAll = (a: readonly number[], b: readonly number[]) => a.length === b.length && a.every((v, i) => near(v, b[i]!));
const hex = (v: number) => (v === 0 ? null : `#${v.toString(16).padStart(6, "0")}`);
const dhex = (v: number) => (v === -1 ? null : v === 0 ? "#000000" : `#${v.toString(16).padStart(6, "0")}`);

function ours(doc: DocModel, pg: PageModel, k: number): PyGlyph {
  const g = pg.glyphs, d = g.dir[k]!;
  return { c: g.c[k]!, f: doc.fonts[g.font[k]!]!.name, sz: g.size[k]!, b: g.bold[k] === 1, i: g.italic[k] === 1, col: hex(g.color[k]!),
    dir: [doc.dirs[2 * d]!, doc.dirs[2 * d + 1]!], x: g.x[k]!, y: g.y[k]!, bb: [...g.box.subarray(4 * k, 4 * k + 4)], sq: g.seq[k]!,
    ...(Number.isNaN(g.px[k]!) ? {} : { px: g.px[k]! }), ...(Number.isNaN(g.py[k]!) ? {} : { py: g.py[k]! }),
    ...(g.ring[k]! >= 0 ? { ring: g.ring[k]! } : {}) };
}

function glyphs(doc: DocModel, pg: PageModel, py: PyGlyph[], where: string): void {
  const mine = Array.from({ length: pg.glyphs.n }, (_, k) => ours(doc, pg, k)), used = new Uint8Array(mine.length);
  const cells = new Map<string, number[]>(), cell = (x: number, y: number) => `${Math.round(x * 20)},${Math.round(y * 20)}`;
  mine.forEach((g, k) => { const c = cell(g.x, g.y); (cells.get(c) ?? cells.set(c, []).get(c)!).push(k); });
  const candidates = (g: PyGlyph) => {
    const out: number[] = [], cx = Math.round(g.x * 20), cy = Math.round(g.y * 20);
    for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) out.push(...(cells.get(`${cx + i},${cy + j}`) ?? []));
    return out.sort((a, b) => a - b).filter((k) => !used[k] && near(mine[k]!.x, g.x) && near(mine[k]!.y, g.y));
  };
  const pairs: [PyGlyph, PyGlyph][] = [], left: PyGlyph[] = [];
  for (const g of py) {
    const k = candidates(g).find((k) => mine[k]!.c === g.c);
    if (k === undefined) { left.push(g); continue; }
    used[k] = 1; pairs.push([g, mine[k]!]);
  }
  const byInk = (g: PyGlyph) => mine.findIndex((o, k) => !used[k] && o.c === g.c && near(o.x, g.x) && Math.abs(o.y - g.y) <= 0.5);
  for (const g of left) {
    const k = candidates(g)[0];
    if (k === undefined) {
      const m = byInk(g);
      if (m >= 0) { used[m] = 1; note("glyph y", { where, c: g.c, f: g.f, x: g.x, python: g.y, ours: mine[m]!.y }); continue; }
      note("glyph: Python's alone", { where, c: g.c, f: g.f, x: g.x, y: g.y, sq: g.sq });
      continue;
    }
    used[k] = 1;
    note("glyph c", { where, python: g.c, ours: mine[k]!.c, f: g.f, x: g.x, y: g.y });
    pairs.push([g, mine[k]!]);
  }
  mine.forEach((g, k) => {
    if (!used[k]) note("glyph: ours alone", { where, c: g.c, f: g.f, x: g.x, y: g.y, sq: g.sq,
      rawdictDrops: rawdictDrops(doc, pg.index).some(([x, y]) => Math.abs(x - g.x) <= 0.1 && Math.abs(y - g.y) <= TOL) });
  });
  for (const [p, o] of pairs) {
    const ex = (field: string, a: unknown, b: unknown) => note(`glyph ${field}`, { where, c: p.c, f: p.f, x: p.x, y: p.y, python: a, ours: b });
    if (p.f !== o.f) ex("f", p.f, o.f);
    if (!near(p.sz, o.sz)) ex("sz", p.sz, o.sz);
    if (p.b !== o.b) ex("b", p.b, o.b);
    if (p.i !== o.i) ex("i", p.i, o.i);
    if (p.col !== o.col) ex("col", p.col, o.col);
    if (!nearAll(p.dir, o.dir)) ex("dir", p.dir, o.dir);
    if (!nearAll(p.bb, o.bb)) ex("bb", p.bb, o.bb);
    if (p.sq !== o.sq) ex("sq", p.sq, o.sq);
    if ((p.px === undefined) !== (o.px === undefined) || (p.px !== undefined && !near(p.px, o.px!))) ex("px", p.px, o.px);
    if ((p.py === undefined) !== (o.py === undefined) || (p.py !== undefined && !near(p.py, o.py!))) ex("py", p.py, o.py);
    if ((p.ring === undefined) !== (o.ring === undefined)) ex("ring", p.ring, o.ring);
  }
}

/** the origins of the characters PyMuPDF's rawdict leaves out: a line's last span whose box is empty (zero-width
 *  characters ending their structured-text line), which page.py's visibility therefore never saw */
const drops = new Map<string, [number, number][]>();   // (structured text's origin of such a character can lie a little
function rawdictDrops(doc: DocModel, p: number): [number, number][] {   //  before the trace's: where the last one ended)
  const key = `${doc.source}:${p}`;
  let out = drops.get(key);
  if (out) return out;
  out = [];
  const pdf = mupdf.Document.openDocument(fs.readFileSync(doc.course.pdf(doc.source)), "application/pdf"), page = pdf.loadPage(p);
  const st = page.toStructuredText("preserve-ligatures,preserve-whitespace,clip,use-cid-for-unknown-unicode");
  let line: { x: number; y: number; w: number; font: string }[] = [];
  const end = () => {
    let k = line.length;
    while (k > 0 && line[k - 1]!.font === line[line.length - 1]!.font) k--;
    if (line.length && line.slice(k).every((c) => c.w === 0)) for (const c of line.slice(k)) out!.push([c.x, c.y]);
    line = [];
  };
  st.walk({
    beginLine() { line = []; },
    onChar(c, origin, font, size, quad) { line.push({ x: origin[0], y: origin[1], w: quad[2] - quad[0], font: font.getName() }); font.destroy(); },
    endLine: end,
  });
  st.destroy(); page.destroy(); pdf.destroy();
  drops.set(key, out);
  return out;
}

const ITEM = ["l", "c", "re", "qu"];

/** our drawings with Python's drawing numbers: paint numbers less the paths with no lines or curves before them */
function drawings(doc: DocModel, pg: PageModel, py: PyDrawing[], where: string): void {
  const raw = doc.raw.pages[pg.index]!, ops = raw.ops, dseq = new Int32Array(ops.n).fill(-1), opOf = new Map<number, number>();
  for (let op = 0, n = 0; op < ops.n; op++) {
    if (ops.seq[op]! < 0) continue;
    const k = ops.kind[op]!;
    if (k === Op.FILL_PATH || k === Op.STROKE_PATH) {
      let drawn = false;
      for (let c = ops.first[op]!, end = c + ops.count[op]!; c < end && !drawn; c++) drawn = raw.paths.cmd[c] === Cmd.LINE || raw.paths.cmd[c] === Cmd.CURVE;
      if (!drawn) continue;
    }
    opOf.set(n, op);
    dseq[op] = n++;
  }
  const d = pg.drawings, used = new Uint8Array(d.n);
  const box = (i: number) => [...d.box.subarray(4 * i, 4 * i + 4)];
  const items = (i: number) => {
    const out: (string | number)[][] = [];
    for (let j = d.items.start[i]!; j < d.items.start[i + 1]!; j++) {
      const k = d.items.kind[j]!, xy = [...d.items.xy.subarray(8 * j, 8 * j + 8)];
      out.push([ITEM[k]!, ...(k === Item.L || k === Item.RE ? xy.slice(0, 4) : xy)]);
    }
    return out;
  };
  const bySeq = new Map<number, number[]>();
  for (let i = 0; i < d.n; i++) { const s = dseq[d.op[i]!]!; (bySeq.get(s) ?? bySeq.set(s, []).get(s)!).push(i); }
  for (const p of py) {
    const list = (bySeq.get(p.sq) ?? []).filter((i) => !used[i]);
    let i = list.find((i) => nearAll(box(i), p.r));
    if (i === undefined) {
      i = list[0];
      if (i === undefined) {
        const op = opOf.get(p.sq);
        note("drawing: Python's alone", { where, sq: p.sq, k: p.k, r: p.r, mask: op === undefined ? -1 : ops.within[op]! & 1 });
        continue;
      }
      note("drawing r", { where, sq: p.sq, python: p.r, ours: box(i) });
    }
    used[i] = 1;
    const ex = (field: string, a: unknown, b: unknown) => note(`drawing ${field}`, { where, sq: p.sq, r: p.r, python: a, ours: b });
    const k = ["h", "v", "shape"][d.kind[i]!];
    if (p.k !== k) ex("k", p.k, k);
    if (p.fill !== dhex(d.fill[i]!)) ex("fill", p.fill, dhex(d.fill[i]!));
    if (p.stroke !== dhex(d.stroke[i]!)) ex("stroke", p.stroke, dhex(d.stroke[i]!));
    if (!near(p.w, d.width[i]!)) ex("w", p.w, d.width[i]);
    if ((p.dash ?? 0) !== d.dash[i]) ex("dash", p.dash ?? 0, d.dash[i]);
    const mine = items(i);
    if (mine.length !== p.items.length || mine.some((it, j) => it[0] !== p.items[j]![0] || !nearAll(it.slice(1) as number[], p.items[j]!.slice(1) as number[]))) {
      ex("items", p.items.slice(0, 3), mine.slice(0, 3));
    }
  }
  for (let i = 0; i < d.n; i++) if (!used[i]) note("drawing: ours alone", { where, sq: dseq[d.op[i]!], r: box(i) });
}

function pictures(pg: PageModel, py: PyPicture[], where: string): void {
  const p = pg.pictures, kinds = ["image", "image mask", "shading", "tile"];
  const box = (i: number) => [...p.box.subarray(4 * i, 4 * i + 4)], full = (i: number) => [...p.full.subarray(4 * i, 4 * i + 4)];
  const iou = (a: number[], b: number[]) => {
    const w = Math.min(a[2]!, b[2]!) - Math.max(a[0]!, b[0]!), h = Math.min(a[3]!, b[3]!) - Math.max(a[1]!, b[1]!);
    if (w <= 0 || h <= 0) return 0;
    return (w * h) / ((a[2]! - a[0]!) * (a[3]! - a[1]!) + (b[2]! - b[0]!) * (b[3]! - b[1]!) - w * h);
  };
  // (candidates through a grid of 20 pt cells: a page can hold 21,000 pictures, Higher Physics 2023 P's dots)
  const CELL = 20, cells = new Map<string, number[]>();
  const span = (r: number[], f: (key: string) => void) => {
    const x0 = Math.floor(Math.max(r[0]!, -1e4) / CELL), x1 = Math.floor(Math.min(r[2]!, 1e4) / CELL);
    const y0 = Math.floor(Math.max(r[1]!, -1e4) / CELL), y1 = Math.floor(Math.min(r[3]!, 1e4) / CELL);
    for (let x = x0; x <= x1; x++) for (let y = y0; y <= y1; y++) f(`${x},${y}`);
  };
  for (let i = 0; i < p.n; i++) for (const r of [box(i), full(i)]) span(r, (k) => (cells.get(k) ?? cells.set(k, []).get(k)!).push(i));
  const scored: [number, number, number][] = [];
  py.forEach((q, j) => {
    const near = new Set<number>();
    span(q.r, (k) => { for (const i of cells.get(k) ?? []) near.add(i); });
    for (const i of near) { const s = Math.max(iou(q.r, box(i)), iou(q.r, full(i))); if (s > 0) scored.push([s, j, i]); }
  });
  scored.sort((a, b) => b[0] - a[0] || a[1] - b[1] || a[2] - b[2]);
  const usedP = new Set<number>(), usedO = new Set<number>();
  for (const [score, j, i] of scored) {
    if (score < 0.3 || usedP.has(j) || usedO.has(i)) continue;
    usedP.add(j); usedO.add(i);
    const q = py[j]!, kind = kinds[p.kind[i]!]!;
    if (nearAll(q.r, box(i))) continue;
    const close = (t: number) => q.r.every((v, k) => Math.abs(v - box(i)[k]!) <= t);
    note(kind === "shading" && close(1) ? "picture: a shading's whole-point box" : close(0.5) ? `picture r within 0.5 (${kind})` : `picture r (${kind})`,
      { where, python: q.r, ours: box(i), full: full(i) });
  }
  py.forEach((q, j) => { if (!usedP.has(j)) note("picture: Python's alone", { where, r: q.r, px: q.px }); });
  for (let i = 0; i < p.n; i++) if (!usedO.has(i)) note(`picture: ours alone (${kinds[p.kind[i]!]})`, { where, r: box(i), full: full(i) });
}

const c = loadCourse(course), names = buildNames(c), docs = new Map<string, DocModel>();
const python = spawn(path.join(ROOT, ".venv", "bin", "python"), [path.join(ROOT, "tools", "pages_json.py"), course, ...sources], { stdio: ["ignore", "pipe", "inherit"] });
let pagesSeen = 0;
for await (const line of readline.createInterface({ input: python.stdout })) {
  const py = JSON.parse(line) as PyPage;
  if (!c.sources().includes(py.source)) continue;
  let doc = docs.get(py.source);
  if (!doc) { docs.clear(); doc = loadDoc(c, py.source, names); docs.set(py.source, doc); }
  if (py.page >= doc.pages) { note("page: Python's alone", { where: `${py.source} p${py.page}` }); continue; }
  const pg = doc.page(py.page), where = `${py.source} p${py.page}`;
  pagesSeen++;
  if (!near(pg.w, py.w) || !near(pg.h, py.h)) note("page w h", { where, python: [py.w, py.h], ours: [pg.w, pg.h] });
  glyphs(doc, pg, py.glyphs, where);
  drawings(doc, pg, py.drawings, where);
  pictures(pg, py.pictures, where);
}
const report = { course, pages: pagesSeen, classes: Object.fromEntries([...byClass].sort()), counts: Object.fromEntries([...counts].sort()),
  examples: Object.fromEntries(examples) };
if (values.json) fs.writeFileSync(values.json, JSON.stringify(report, null, 1));
const accepted = JSON.parse(fs.readFileSync(ACCEPTED, "utf8")) as Accepted[];
let bad = 0;
console.log(`${course}: ${pagesSeen} pages`);
for (const a of accepted) {
  const n = byClass.get(a.id) ?? 0, was = a.counts[course] ?? 0;
  if (values.record) { if (n) a.counts[course] = n; else delete a.counts[course]; }
  const grown = !values.record && n > was * 1.1 && n > was;
  if (grown) bad++;
  if (n || was) console.log(`  ${a.id}: ${n}${grown ? ` (recorded ${was}: grown)` : ""}`);
}
for (const [k, n] of [...counts].sort()) {
  if (CLASSES.some((c) => k.startsWith(`${c.id}: `))) continue;
  bad++;
  console.log(`  NOT ACCEPTED ${k}: ${n}`);
  for (const e of examples.get(k) ?? []) console.log(`    ${JSON.stringify(e)}`);
}
if (values.record) fs.writeFileSync(ACCEPTED, JSON.stringify(accepted, null, 1) + "\n");
process.exitCode = bad ? 1 : 0;
