// A document's measures against Python's kept caches (stage1-text 8; until stage 5): the profile, the text profile,
// the footer line, the furniture of every glyph and drawing, and the totals. Python's come from tools/pages_json.py --measures.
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
import { ROOT } from "../core/root.ts";
import { measureDoc, type DocMeasures } from "../measures/document.ts";
import type { FurniturePage, Total } from "../measures/furniture.ts";
import type { Profile } from "../measures/profile.ts";
import type { TextProfile } from "../measures/textprofile.ts";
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
  text?: { space: number; widest: number; lf: number; ps: number; kern: Record<string, Record<string, number>>;
    sup: { size: number | null; up: number | null }; sub: { size: number | null; down: number | null }; right: Record<string, number> };
  footer?: number[];
}
interface PyPage { source: string; page: number; glyphs: { c: string; x: number; y: number; n: number; sq: number; bb: number[] }[];
  drawings: { sq: number; r: number[] }[]; pictures: { r: number[]; sq?: number; mask?: number }[] }

const CLASSES: Rule[] = [
  { id: "footer-from-words", explains: (k, e) => k.startsWith("footer line") || ((k.endsWith("→ footer") || k.startsWith("glyph: footer →")) && e.between === true) },
  { id: "hidden-under-paint-outs", explains: (k, e) => k.startsWith("glyph: ") && k.endsWith(" → hidden") && e.paintOut === true },
  { id: "right-on-schemes", explains: (k) => k === "text right: a scheme's, new" },
  { id: "text-follows-furniture", explains: (k, e) => k.startsWith("text ") && !k.startsWith("text kern") && e.follows === true },
  { id: "hidden-by-picture-boxes", explains: (k, e) => (k.startsWith("glyph: ") && k.endsWith(" → hidden") && e.cover === true && e.pyCover === false)
    || (k.startsWith("glyph: hidden → ") && e.cover === false && e.pyCover === true) },
  { id: "barcode-by-family", explains: (k, e) => k.startsWith("glyph: ") && k.endsWith(" → barcode") && e.family === "barcode" },
  { id: "renamed-glyphs", explains: (k, e) => k.startsWith("glyph: ") && e.named !== undefined && e.named !== e.c },
  { id: "kern-pairs-renamed", explains: (k) => k === "text kern: a renamed pair" },
  { id: "recased-headers", explains: (k, e) => (k === "glyph: header → repeated" || k === "glyph: repeated → header") && e.recased === true },
];
const diffs = new Differences("measures", CLASSES, EXAMPLES), note = (kind: string, e: Example) => diffs.note(kind, e);
let contentDiffers = false;                      // (the document's: a glyph content in one model, furniture in the other)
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

/** (follows: the document's content glyphs differ from Python's, in accepted classes, so its text measures may) */
function compareText(where: string, paper: boolean, py: NonNullable<PyMeasures["text"]>, ours: TextProfile, follows: boolean, renamed: Set<string>): void {
  const note = (kind: string, e: Example) => diffs.note(kind, { ...e, follows });
  for (const k of ["space", "widest", "lf", "ps"] as const) if (!near(py[k], ours[k])) note(`text ${k}`, { where, python: py[k], ours: ours[k] });
  for (const [k, f] of [["sup", "size"], ["sup", "up"], ["sub", "size"], ["sub", "down"]] as const) {
    const a = (py[k] as Record<string, number | null>)[f], b = (ours[k] as Record<string, number | null>)[f];
    if (!near(a, b)) note(`text ${k} ${f}`, { where, python: a, ours: b });
  }
  for (const p of [0, 1] as const) {
    const a = py.right[String(p)], b = ours.right[p];
    if (!paper && a === undefined && b !== undefined) note("text right: a scheme's, new", { where, parity: p, ours: b });
    else if (!near(a, b)) note("text right", { where, parity: p, python: a, ours: b });
  }
  const fonts = new Set([...Object.keys(py.kern), ...Object.keys(ours.kern)]);
  for (const f of fonts) {
    const a = py.kern[f] ?? {}, b = ours.kern[f] ?? {}, fold = (k: string) => k.normalize("NFC").toLowerCase();
    const twin = (pair: string, other: Record<string, number>) => Object.keys(other).some((o) => o !== pair && fold(o) === fold(pair));   // (its kerns
                                                  // counted apart from the pair it was, or with it: either value)
    for (const pair of new Set([...Object.keys(a), ...Object.keys(b)])) {
      if (a[pair] === undefined) note(twin(pair, a) || [...pair].some((ch) => renamed.has(ch)) ? "text kern: a renamed pair" : "text kern: ours alone", { where, font: f, pair, ours: b[pair] });
      else if (b[pair] === undefined) { if (!twin(pair, b)) note("text kern: Python's alone", { where, font: f, pair, python: a[pair] }); }
      else if (!near(a[pair], b[pair], 0.001)) note("text kern", { where, font: f, pair, python: a[pair], ours: b[pair] });
    }
  }
}

/** the text of the row a glyph is in (an example's context) */
function rowText(pg: PageModel, k: number): string {
  const rows = pg.rows(), r = rows.row[k]!;
  return r < 0 ? "" : textOf(pg, rows.order.subarray(rows.start[r]!, rows.start[r + 1]!)).slice(0, 80);
}

/** the texts (upper case) of a document's rows holding a letter the page model recased (names.ts recased), and those
 *  letters: a row of the same text elsewhere may repeat it now, or no longer; a kern pair of one is new */
const recasedMemo = new WeakMap<DocModel, { rows: Set<string>; chars: Set<string> }>();
function recased(doc: DocModel): { rows: Set<string>; chars: Set<string> } {
  let out = recasedMemo.get(doc);
  if (out) return out;
  out = { rows: new Set(), chars: new Set() };
  for (let p = 0; p < doc.pages; p++) {
    const pg = doc.page(p), g = pg.glyphs, rows = pg.rows(), rp = doc.raw.pages[p]!;
    for (let r = 0; r < rows.n; r++) {
      const ids = rows.order.subarray(rows.start[r]!, rows.start[r + 1]!);
      let any = false;
      for (const j of ids) {
        const raw = g.raw[j]!, was = raw >= 0 ? String.fromCodePoint(rp.glyphs.ucs[raw]!) : g.c[j]!;
        if (was !== g.c[j] && was.toLowerCase() === g.c[j]!.toLowerCase()) { any = true; out.chars.add(g.c[j]!); }
      }
      if (any) out.rows.add(textOf(pg, ids).toUpperCase());
    }
  }
  recasedMemo.set(doc, out);
  return out;
}
const recasedRows = (doc: DocModel) => recased(doc).rows;

function comparePage(doc: DocModel, py: PyPage, m: PyMeasures, fu: FurniturePage, line: number, where: string): void {
  const pg = doc.page(py.page), g = pg.glyphs, pf = m.furniture[String(py.page)] ?? { glyphs: {}, drawings: {} };
  const pyLine = m.footer?.[py.page] ?? line;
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
    const r = rows.row[k]!, recased = r >= 0 && recasedRows(doc).has(textOf(pg, rows.order.subarray(rows.start[r]!, rows.start[r + 1]!)).toUpperCase());
    return { between: Math.min(line, pyLine) <= top && top <= Math.max(line, pyLine), paintOut, cover, pyCover,
      family: doc.fonts[g.font[k]!]!.family, named: g.c[k], recased };
  };
  const { ours: pair } = matchGlyphs(pg, py.glyphs), seen = new Uint8Array(g.n);
  py.glyphs.forEach((p, j) => {
    const want = pf.glyphs[String(p.n)] ?? "", k = pair[j]!;
    if (k < 0) { if (want) note(`glyph: Python's alone (${want})`, { where, c: p.c, x: p.x, y: p.y }); return; }
    seen[k] = 1;
    const have = REASONS[fu.glyph[k]!]!;
    if (want !== have) note(`glyph: ${want || "content"} → ${have || "content"}`, { where, c: p.c, x: p.x, y: p.y, row: rowText(pg, k), ...why(k, p) });
    if (want !== have && (!want || !have)) contentDiffers = true;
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
let doc: DocModel | null = null, measures: PyMeasures | null = null, ours: DocMeasures | null = null, docs = 0, pages = 0;
const textOfDoc = () => { if (doc && ours && measures?.text) compareText(doc.source, ours.paper, measures.text, ours.text, contentDiffers, recased(doc).chars); };
for await (const line of readline.createInterface({ input: python.stdout })) {
  const rec = JSON.parse(line) as PyPage & { measures?: PyMeasures };
  if (!c.sources().includes(rec.source)) continue;
  if (rec.measures) {
    textOfDoc();                                 // (the document before, its pages compared)
    doc = loadDoc(c, rec.source, names); measures = rec.measures; docs++; contentDiffers = false;
    ours = measureDoc(doc);
    if (measures.profile) compareProfile(rec.source, measures.profile, ours.profile);
    if (measures.totals) compareTotals(rec.source, measures.totals, ours.totals);
    continue;
  }
  if (!doc || !measures?.furniture || !ours || rec.page >= doc.pages) continue;
  pages++;
  comparePage(doc, rec, measures, ours.furniture[rec.page]!, ours.footer[rec.page]!, `${rec.source} p${rec.page}`);
}
textOfDoc();
if (values.json) fs.writeFileSync(values.json, diffs.json({ course, docs, pages }));
console.log(`${course}: ${docs} documents, ${pages} pages`);
process.exitCode = diffs.report(course, values.record === true) ? 1 : 0;
