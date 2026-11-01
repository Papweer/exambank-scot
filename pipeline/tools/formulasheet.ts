// Changed formulas on a sheet (docs/converter/run_and_tools.md, "Contact sheets"), read before a change lands: a row a
// formula, with the print, the page as drawn (the comparison's capture, so AH Mathematics too, whose pages show its
// originals), the two over each other (print red, drawn blue, where they agree black) and its LaTeX.
//   node pipeline/tools/formulasheet.ts changes.json --out sheet.html [--course C] [--from N] [--to N] [--words REGEX]
// changes.json is `regress content --json`'s; the questions must have been compared. --words adds the text objects
// holding a word come that matches (a mark left as text), and shows only those.

import fs from "node:fs";
import path from "node:path";
import { parseArgs } from "node:util";
import * as mupdf from "mupdf";
import { loadCourse, type Course, type SourceName } from "../core/course.ts";
import { encodePng } from "../core/png.ts";
import type { DrawMeta } from "../compare/browser.ts";
import type { WorkObject } from "../compare/frame.ts";
import { SCALE } from "../render/layers.ts";
import type { Change } from "./content.ts";
import type { ContentReport } from "./regress.ts";

const PX = 2.6;                     // px a pt
const PAD: readonly [number, number] = [60, 9];   // pt round a formula, along and across: what stands beside it, wide print among it
const SHIFT = 16;                   // px: the print and the drawing are aligned within this each way
const DARK = 170;                   // of 255: darker is ink

interface Shot { w: number; h: number; grey: Uint8Array }
interface Case { course: Course; change: Change; object: string; index: number; tex: string; text: boolean }
type Node = Record<string, unknown>;

const pdfs = new Map<string, mupdf.Document>();
const pdf = (file: string) => pdfs.get(file) ?? pdfs.set(file, mupdf.Document.openDocument(fs.readFileSync(file), "application/pdf")).get(file)!;

/** a page's box at sc as grey (the capture's planes are coloured: the darkest of a pixel's channels) */
function shot(page: mupdf.Page, box: readonly number[], sc: number): Shot {
  const bb = box.map((v, i) => (i < 2 ? Math.floor(v * sc) : Math.ceil(v * sc))) as [number, number, number, number];
  const pix = new mupdf.Pixmap(mupdf.ColorSpace.DeviceRGB, bb, false);
  pix.clear(255);
  const dev = new mupdf.DrawDevice(mupdf.Matrix.scale(sc, sc), pix);
  page.run(dev, mupdf.Matrix.identity);
  dev.close();
  const px = pix.getPixels(), n = pix.getNumberOfComponents(), grey = new Uint8Array(px.length / n);
  for (let i = 0; i < grey.length; i++) grey[i] = Math.min(px[n * i]!, px[n * i + 1]!, px[n * i + 2]!);
  return { w: pix.getWidth(), h: pix.getHeight(), grey };
}

const uri = (w: number, h: number, data: Uint8Array, channels: 1 | 3) => `data:image/png;base64,${encodePng(w, h, data, channels).toString("base64")}`;

/** the shift of b onto a that lays most of its ink on a's, centred first */
function aligned(a: Shot, b: Shot): [number, number] {
  const ink: number[] = [], x0 = (a.w - b.w) >> 1, y0 = (a.h - b.h) >> 1;
  for (let i = 0; i < b.grey.length; i++) if (b.grey[i]! < DARK) ink.push(i);
  let best = -1, at: [number, number] = [x0, y0];
  for (let dy = y0 - SHIFT; dy <= y0 + SHIFT; dy++) for (let dx = x0 - SHIFT; dx <= x0 + SHIFT; dx++) {
    let n = 0;
    for (const i of ink) {
      const x = i % b.w + dx, y = ((i / b.w) | 0) + dy;
      if (x >= 0 && y >= 0 && x < a.w && y < a.h && a.grey[y * a.w + x]! < DARK) n++;
    }
    if (n > best) { best = n; at = [dx, dy]; }
  }
  return at;
}

/** the print in red, the drawing in blue, on the print's frame */
function over(a: Shot, b: Shot): string {
  const [dx, dy] = aligned(a, b), rgb = new Uint8Array(3 * a.w * a.h).fill(255);
  for (let y = 0; y < a.h; y++) for (let x = 0; x < a.w; x++) {
    const p = a.grey[y * a.w + x]!, X = x - dx, Y = y - dy, d = X >= 0 && Y >= 0 && X < b.w && Y < b.h ? b.grey[Y * b.w + X]! : 255, at = 3 * (y * a.w + x);
    rgb[at] = d; rgb[at + 1] = Math.min(p, d); rgb[at + 2] = p;
  }
  return uri(a.w, a.h, rgb, 3);
}

/** an object's formulas and paragraphs in the export, with the object holding each */
function said(q: Node): { object: string; tex?: string; s?: string }[] {
  const out: { object: string; tex?: string; s?: string }[] = [];
  const walk = (o: unknown, object: string): void => {
    if (Array.isArray(o)) { for (const v of o) walk(v, object); return; }
    if (!o || typeof o !== "object") return;
    const v = o as Node, me = typeof v.id === "string" ? v.id : object;
    if (typeof v.tex === "string") out.push({ object: me, tex: v.tex });
    if (typeof v.s === "string") out.push({ object: me, s: v.s });
    for (const [k, x] of Object.entries(v)) if (k !== "maths" && k !== "source" && k !== "credits") walk(x, me);
  };
  walk({ pieces: q.pieces, ms: q.ms, ms_head: q.ms_head }, "");
  return out;
}

function casesOf(course: Course, change: Change, words: RegExp | null): Case[] {
  const q = JSON.parse(fs.readFileSync(path.join(course.path.export, "q", `${change.id}.json`), "utf8")) as Node;
  const out: Case[] = [], counts = new Map<string, number>(), seen = new Set<string>(), come = new Set(change.come);
  const marked = words ? change.wordsCome.filter((w) => words.test(w)) : [], texts = new Set<string>();
  for (const { object, tex, s } of said(q)) {
    if (tex !== undefined) {
      const index = counts.get(object) ?? 0;
      counts.set(object, index + 1);
      if (!words && come.has(tex) && !seen.has(tex)) { seen.add(tex); out.push({ course, change, object, index, tex, text: false }); }
    } else if (s !== undefined && marked.some((w) => s.includes(w)) && !texts.has(object)) {
      texts.add(object);
      out.push({ course, change, object, index: 0, tex: `text: ${s}`, text: true });
    }
  }
  return out;
}

/** a case's row: the print and the capture, each with PAD round its formula */
function row(c: Case): string {
  const dir = path.join(c.course.path.export, "q"), id = c.change.id, captures = path.join(c.course.path.cache, "captures");
  const q = JSON.parse(fs.readFileSync(path.join(dir, `${id}.json`), "utf8")) as { source: Record<string, string> };
  const work = JSON.parse(fs.readFileSync(path.join(dir, `${id}.work.json`), "utf8")) as { objects: Record<string, WorkObject> };
  const meta = JSON.parse(fs.readFileSync(path.join(captures, `${id}.json`), "utf8")) as DrawMeta;
  const o = work.objects[c.object], f = c.text ? o : o?.formulas?.[c.index] ?? o, frame = meta.frames.find((x) => x.objects[c.object]);
  let cells = "<td></td><td></td><td></td>", label = "";
  if (o && f && frame) {
    const source = (q.source[frame.key.startsWith("ms") ? "ms" : "paper"] ?? q.source.ms) as SourceName;
    label = `${source} p${f.page + 1}`;
    const grow = (b: readonly number[]) => [b[0]! - PAD[0], b[1]! - PAD[1], b[2]! + PAD[0], b[3]! + PAD[1]];
    const printed = shot(pdf(c.course.pdf(source)).loadPage(f.page), grow(f.box), PX);
    const drawnBox = (c.text ? null : frame.maths?.[c.object]?.[c.index]) ?? frame.objects[c.object]!;
    const image = mupdf.Document.openDocument(fs.readFileSync(path.join(captures, `${id}-${frame.column}.png`)), "image/png"), page = image.loadPage(0);
    const b = page.getBounds(), ppx = (b[2] - b[0]) / (meta.columns[frame.column]![2]! * SCALE);
    const rect = grow(drawnBox).map((v, k) => (v + frame.clip[k % 2]!) * SCALE * ppx);
    const drawn = shot(page, rect, PX / (SCALE * ppx));
    image.destroy();
    cells = `<td><img src="${uri(printed.w, printed.h, printed.grey, 1)}"></td><td><img src="${uri(drawn.w, drawn.h, drawn.grey, 1)}"></td><td><img src="${over(printed, drawn)}"></td>`;
  }
  return `<tr><td><small>${c.course.config.id}<br>${id}<br>${label}</small></td>${cells}<td><code>${c.tex.replace(/&/g, "&amp;").replace(/</g, "&lt;")}</code></td></tr>`;
}

const { values, positionals } = parseArgs({ allowPositionals: true, options: { out: { type: "string" }, course: { type: "string" }, from: { type: "string" }, to: { type: "string" }, words: { type: "string" } } });
if (!positionals[0] || !values.out) { process.stderr.write("usage: formulasheet.ts changes.json --out sheet.html [--course C] [--from N] [--to N] [--words REGEX]\n"); process.exit(2); }
const report = JSON.parse(fs.readFileSync(positionals[0], "utf8")) as Record<string, ContentReport>, words = values.words ? new RegExp(values.words, "u") : null;
const cases = Object.entries(report).filter(([c]) => !values.course || c === values.course).flatMap(([c, r]) => { const course = loadCourse(c); return r.changes.flatMap((d) => casesOf(course, d, words)); });
const shown = cases.slice(Number(values.from ?? 0), Number(values.to ?? cases.length));
const style = "body{font:12px system-ui;margin:6px}table{border-collapse:collapse;width:100%}td{border:1px solid #bbb;padding:3px;vertical-align:top}img{display:block;max-height:92px;max-width:480px}code{font:10px monospace;word-break:break-all;display:block;max-width:300px}small{color:#555}";
fs.writeFileSync(values.out, `<!doctype html><meta charset=utf-8><style>${style}</style><table>${shown.map(row).join("")}</table>`);
console.log(`${shown.length} of ${cases.length} formulas on ${values.out}`);
