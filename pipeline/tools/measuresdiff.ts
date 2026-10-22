// A document's measures against Python's kept caches (stage1-text 8; until stage 5): the profile, the footer line,
// the furniture of every glyph and drawing, and the totals. Python's come from tools/pages_json.py --measures.
//   node pipeline/tools/measuresdiff.ts COURSE [SOURCE...] [--examples N] [--json FILE] [--record]
// Glyphs and drawings are paired as pagediff pairs them (match.ts). A difference is counted by kind ("glyph: header →
// content" is a glyph Python called header and the page model calls content), with examples and their rows' text, and
// goes to the first accepted class (accepted.ts, stage "measures") that explains it; as pagediff, one no class
// explains, or a class grown by more than 10%, exits 1.

import { spawn } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import readline from "node:readline";
import { parseArgs } from "node:util";
import { loadCourse } from "../core/course.ts";
import { vocabulary } from "../core/vocabulary.ts";
import { ROOT } from "../core/root.ts";
import { furniture, footerLine, type FurniturePage, type Total } from "../measures/furniture.ts";
import { profile, type Profile } from "../measures/profile.ts";
import { buildNames } from "../pdf/names.ts";
import { loadDoc, type DocModel, type PageModel } from "../pdf/page.ts";
import { Picture } from "../pdf/trace.ts";
import { boxOf, textOf } from "../text/rows.ts";
import { Differences, type Example, type Rule } from "./accepted.ts";
import { matchDrawings, matchGlyphs } from "./match.ts";

const { values, positionals } = parseArgs({ allowPositionals: true, options: { examples: { type: "string" }, json: { type: "string" }, record: { type: "boolean" } } });
const [course, ...sources] = positionals;
if (!course) throw new Error("usage: measuresdiff.ts COURSE [SOURCE...]");
const EXAMPLES = Number(values.examples ?? 6);

export const REASONS = ["", "barcode", "footer", "working note", "fixed phrase", "repeated", "header", "continued", "total", "hidden",
  "drawn text", "choice", "acknowledgements", "column rule", "margin", "object mark"];
const FAMILY: Record<string, string> = { courier: "code", consolas: "code", times: "serif" };   // (Python's names)

interface PyMeasures {
  profile: { body: { font: string | null; size: number | null }; code: string[]; code_size: Record<string, number>;
    marks: Record<string, number>; totals: Record<string, number> };
  furniture: Record<string, { glyphs: Record<string, string>; drawings: Record<string, string> }>;
  totals?: Record<string, [number, number[]][]>;
  footer?: number[];
}
interface PyPage { source: string; page: number; glyphs: { c: string; x: number; y: number; n: number; sq: number; bb: number[] }[];
  drawings: { sq: number; r: number[] }[]; pictures: { r: number[]; sq?: number; mask?: number }[] }

const CLASSES: Rule[] = [
  { id: "footer-from-words", explains: (k, e) => k.startsWith("footer line") || ((k.endsWith("→ footer") || k.startsWith("glyph: footer →")) && e.between === true) },
  { id: "hidden-under-paint-outs", explains: (k, e) => k === "glyph: content → hidden" && e.paintOut === true },
  { id: "hidden-by-picture-boxes", explains: (k, e) => (k === "glyph: content → hidden" && e.cover === true && e.pyCover === false)
    || (k === "glyph: hidden → content" && e.cover === false && e.pyCover === true) },
];
const diffs = new Differences("measures", CLASSES, EXAMPLES), note = (kind: string, e: Example) => diffs.note(kind, e);
const near = (a: number | null | undefined, b: number | null | undefined, tol = 0.01) => (a ?? NaN) === (b ?? NaN) || Math.abs((a ?? NaN) - (b ?? NaN)) <= tol
  || (a == null && b == null);

function compareProfile(where: string, py: PyMeasures["profile"], ours: Profile): void {
  if (py.body.font !== ours.body.font || !near(py.body.size, ours.body.size)) note("profile body", { where, python: py.body, ours: ours.body });
  for (const key of ["marks", "totals"] as const) {
    for (const p of [0, 1] as const) {
      const a = py[key][String(p)], b = ours[key][p];
      if (!near(a, b)) note(`profile ${key}`, { where, parity: p, python: a, ours: b });
    }
  }
  const pyCode = [...new Set(py.code.map((f) => FAMILY[f] ?? f))].sort(), mine = [...new Set(ours.code)].sort();
  if (JSON.stringify(pyCode) !== JSON.stringify(mine)) note("profile code", { where, python: py.code, ours: ours.code });
  const pySize = Object.fromEntries(Object.entries(py.code_size).map(([f, s]) => [FAMILY[f] ?? f, s]));
  if (JSON.stringify(pySize) !== JSON.stringify(ours.codeSize)) note("profile code size", { where, python: py.code_size, ours: ours.codeSize });
}

/** the text of the row a glyph is in (an example's context) */
function rowText(pg: PageModel, k: number): string {
  const rows = pg.rows(), r = rows.row[k]!;
  return r < 0 ? "" : textOf(pg, rows.order.subarray(rows.start[r]!, rows.start[r + 1]!)).slice(0, 80);
}

function comparePage(doc: DocModel, py: PyPage, m: PyMeasures, fu: FurniturePage, where: string): void {
  const pg = doc.page(py.page), g = pg.glyphs, pf = m.furniture[String(py.page)] ?? { glyphs: {}, drawings: {} };
  const line = footerLine(pg, vocabulary(doc.course)), pyLine = m.footer?.[py.page] ?? line;
  if (Math.abs(line - pyLine) > 0.01) note(`footer line ${Math.abs(line - pyLine) <= 1 ? "within 1 pt" : "further"}`, { where, python: pyLine, ours: line });
  const rows = pg.rows(), rowTop = (k: number) => { const r = rows.row[k]!; return r < 0 ? NaN : boxOf(pg, rows.order.subarray(rows.start[r]!, rows.start[r + 1]!))[1]; };
  const inside = (b: ArrayLike<number>, x: number, y: number) => b[0]! <= x && x <= b[2]! && b[1]! <= y && y <= b[3]!;
  const why = (k: number, p: PyPage["glyphs"][number]) => {   // (what may explain a glyph's difference: its row between
    const top = rowTop(k), cx = (g.box[4 * k]! + g.box[4 * k + 2]!) / 2, cy = (g.box[4 * k + 1]! + g.box[4 * k + 3]!) / 2;   // the footer
    let paintOut = false, cover = false;                                                   // lines, a paint-out over it, a
    for (let i = 0; i < pg.paintOuts.n; i++) {                                             // picture over it in one model)
      if (pg.paintOuts.cover[i] && pg.paintOuts.seq[i]! > g.last[k]! && inside(pg.paintOuts.box.subarray(4 * i, 4 * i + 4), cx, cy)) paintOut = true;
    }
    const pics = pg.pictures;
    for (let i = 0; i < pics.n; i++) {
      if (pics.kind[i] === Picture.IMAGE && !pics.mask[i] && pics.seq[i]! > g.last[k]! && inside(pics.box.subarray(4 * i, 4 * i + 4), cx, cy)) cover = true;
    }
    const pcx = (p.bb[0]! + p.bb[2]!) / 2, pcy = (p.bb[1]! + p.bb[3]!) / 2;
    const pyCover = py.pictures.some((q) => q.sq !== undefined && !q.mask && q.sq > p.sq && inside(q.r, pcx, pcy));
    return { between: Math.min(line, pyLine) <= top && top <= Math.max(line, pyLine), paintOut, cover, pyCover };
  };
  const { ours: pair } = matchGlyphs(pg, py.glyphs), seen = new Uint8Array(g.n);
  py.glyphs.forEach((p, j) => {
    const want = pf.glyphs[String(p.n)] ?? "", k = pair[j]!;
    if (k < 0) { if (want) note(`glyph: Python's alone (${want})`, { where, c: p.c, x: p.x, y: p.y }); return; }
    seen[k] = 1;
    const have = REASONS[fu.glyph[k]!]!;
    if (want !== have) note(`glyph: ${want || "content"} → ${have || "content"}`, { where, c: p.c, x: p.x, y: p.y, row: rowText(pg, k), ...why(k, p) });
  });
  for (let k = 0; k < g.n; k++) if (!seen[k] && fu.glyph[k]) note(`glyph: ours alone (${REASONS[fu.glyph[k]!]})`, { where, c: g.c[k], x: g.x[k], y: g.y[k] });
  const { ours: dpair } = matchDrawings(doc, pg, py.drawings), dseen = new Uint8Array(pg.drawings.n);
  py.drawings.forEach((p, j) => {
    const want = pf.drawings[String(j)] ?? "", i = dpair[j]!;
    if (i < 0) { if (want) note(`drawing: Python's alone (${want})`, { where, r: p.r }); return; }
    dseen[i] = 1;
    const have = REASONS[fu.drawing[i]!]!;
    if (want !== have) note(`drawing: ${want || "content"} → ${have || "content"}`, { where, r: p.r });
  });
  for (let i = 0; i < pg.drawings.n; i++) if (!dseen[i] && fu.drawing[i]) note(`drawing: ours alone (${REASONS[fu.drawing[i]!]})`, { where, r: [...pg.drawings.box.subarray(4 * i, 4 * i + 4)] });
}

function compareTotals(where: string, py: Record<string, [number, number[]][]>, ours: Total[]): void {
  const key = (p: number, v: number) => `${p}:${v}`, mine = new Map<string, number[][]>();
  for (const t of ours) (mine.get(key(t.page, t.value)) ?? mine.set(key(t.page, t.value), []).get(key(t.page, t.value))!).push([...t.box]);
  for (const [p, list] of Object.entries(py)) {
    for (const [v, b] of list) {
      const at = mine.get(key(Number(p), v)) ?? [], i = at.findIndex((o) => o.every((x, q) => Math.abs(x - b[q]!) <= 0.5));
      if (i < 0) note("total: Python's alone", { where, page: Number(p), value: v, box: b });
      else at.splice(i, 1);
    }
  }
  for (const [k, list] of mine) for (const b of list) note("total: ours alone", { where, total: k, box: b });
}

const c = loadCourse(course), names = buildNames(c);
const python = spawn(path.join(ROOT, ".venv", "bin", "python"), [path.join(ROOT, "tools", "pages_json.py"), course, ...sources, "--measures"], { stdio: ["ignore", "pipe", "inherit"] });
let doc: DocModel | null = null, measures: PyMeasures | null = null, ours: ReturnType<typeof furniture> | null = null, docs = 0, pages = 0;
for await (const line of readline.createInterface({ input: python.stdout })) {
  const rec = JSON.parse(line) as PyPage & { measures?: PyMeasures };
  if (!c.sources().includes(rec.source)) continue;
  if (rec.measures) {
    doc = loadDoc(c, rec.source, names); measures = rec.measures; docs++;
    const prof = profile(doc);
    ours = furniture(doc, prof);
    if (measures.profile) compareProfile(rec.source, measures.profile, prof);
    if (measures.totals) compareTotals(rec.source, measures.totals, ours.totals);
    continue;
  }
  if (!doc || !measures?.furniture || !ours || rec.page >= doc.pages) continue;
  pages++;
  comparePage(doc, rec, measures, ours.pages[rec.page]!, `${rec.source} p${rec.page}`);
}
if (values.json) fs.writeFileSync(values.json, diffs.json({ course, docs, pages }));
console.log(`${course}: ${docs} documents, ${pages} pages`);
process.exitCode = diffs.report(course, values.record === true) ? 1 : 0;
