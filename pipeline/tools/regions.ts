// The index checked against the printed pages (docs/converter/2_index.md, "Checking the regions"): the scheme text in
// no region, the header rows some questions lack, and whole pages with every region drawn over them.
//   node pipeline/tools/regions.ts COURSE… [--paper P]                    the report
//   node pipeline/tools/regions.ts COURSE --paper P --draw DIR [--side paper|ms] [--page N]   the pages as PNG
//   pageMap(course, paper, side, names) -> PageMap; drawPage(map, page) -> PNG (the review page's Pages tab)
//   pixmapPng(pix) -> PNG

import fs from "node:fs";
import path from "node:path";
import { parseArgs } from "node:util";
import * as mupdf from "mupdf";
import { loadCourse, type Course } from "../core/course.ts";
import type { Box } from "../core/geom.ts";
import { encodePng } from "../core/png.ts";
import { ixDoc, type IxDoc } from "../index/doc.ts";
import { headerRows, heldBoxes, unheld, type HeldBox, type Line, type Side } from "../index/held.ts";
import { readIndex, type IndexFile } from "../index/write.ts";
import { docMeasures } from "../measures/document.ts";
import { release } from "../pdf/mupdf.ts";
import { buildNames, type NameTable } from "../pdf/names.ts";
import { loadDoc } from "../pdf/page.ts";

const SCALE = 2;                    // px per pt
const LABEL = 8, MARGIN = 60;       // pt: a region's label; a region that starts left of MARGIN has it at the page's edge, clear of the numbers
const COLOURS = [[0.12, 0.42, 0.75], [0.1, 0.55, 0.2], [0.55, 0.3, 0.75], [0, 0.55, 0.6], [0.6, 0.4, 0.1], [0.85, 0.5, 0]] as const;   // (a question's, in turn)
const LOST = [0.85, 0.05, 0.05] as const, SHARED = [0.45, 0.45, 0.45] as const;

export interface PageMap { pdf: string; sizes: [number, number][]; boxes: HeldBox[]; lost: Line[] }

export const papersOf = (course: Course): string[] => fs.readdirSync(course.path.index).flatMap((f) => /^(\w+_\d{4})\.json$/.exec(f)?.[1] ?? []).sort();

function opened(course: Course, paper: string, side: Side, names: NameTable): { file: IndexFile; ix: IxDoc } | null {
  const file = readIndex(course, paper), source = file?.sources[side];
  if (!file || !source) return null;
  const doc = loadDoc(course, source, names);
  return { file, ix: ixDoc(doc, docMeasures(doc, names)) };
}

export function pageMap(course: Course, paper: string, side: Side, names: NameTable): PageMap | null {
  const got = opened(course, paper, side, names);
  if (!got) return null;
  const boxes = heldBoxes(got.file, side);
  return { pdf: course.pdf(got.ix.doc.source), sizes: Array.from({ length: got.ix.pages }, (_, p) => [got.ix.page(p).w, got.ix.page(p).h]), boxes, lost: unheld(got.ix, boxes) };
}

export function pixmapPng(pix: mupdf.Pixmap): Buffer {
  const w = pix.getWidth(), h = pix.getHeight(), px = pix.getPixels(), n = pix.getNumberOfComponents(), rgb = new Uint8Array(w * h * 3);
  for (let i = 0; i < w * h; i++) for (let c = 0; c < 3; c++) rgb[3 * i + c] = px[n * i + c]!;
  return encodePng(w, h, rgb);
}

/** a page as printed with its regions over it: a colour a question, each region labelled, the text in none boxed red */
export function drawPage(map: PageMap, page: number): Buffer {
  const [pw, ph] = map.sizes[page]!, w = Math.ceil(pw * SCALE), h = Math.ceil(ph * SCALE), m: mupdf.Matrix = [SCALE, 0, 0, SCALE, 0, 0], rgb = mupdf.ColorSpace.DeviceRGB;
  const doc = mupdf.Document.openDocument(fs.readFileSync(map.pdf), "application/pdf"), pg = doc.loadPage(page), pix = new mupdf.Pixmap(rgb, [0, 0, w, h], false);
  const font = new mupdf.Font("Helvetica-Bold"), line = new mupdf.StrokeState({ lineCap: "Butt", lineJoin: "Miter", lineWidth: 0.8, miterLimit: 10 }), order = [...new Set(map.boxes.map((b) => b.q))].filter(Boolean);
  pix.clear(255);
  const dev = new mupdf.DrawDevice(mupdf.Matrix.identity, pix);
  const area = (r: Box, colour: readonly [number, number, number], fill: number, text = "") => {
    const p = new mupdf.Path();
    p.rect(r[0], r[1], r[2], r[3]);
    if (fill) dev.fillPath(p, false, m, rgb, [...colour], fill);
    dev.strokePath(p, line, m, rgb, [...colour], 1);
    if (text) {
      const t = new mupdf.Text();
      t.showString(font, [LABEL, 0, 0, -LABEL, (r[0] < MARGIN ? 0 : r[0]) + 2, r[1] + LABEL], text);
      dev.fillText(t, m, rgb, [...colour], 1);
      release(t);
    }
    release(p);
  };
  try {
    pg.run(dev, m);
    for (const b of map.boxes) {
      if (b.page !== page) continue;
      if (b.kind === "head") area(b.rect, SHARED, 0);
      else if (b.kind === "shared") area(b.rect, SHARED, 0.12, b.key);
      else area(b.rect, COLOURS[order.indexOf(b.q) % COLOURS.length]!, 0.13, `${b.q.replace("_", " ")} ${b.key}`);
    }
    for (const l of map.lost) if (l.page === page) area(l.box, LOST, 0.15);
    dev.close();
    return pixmapPng(pix);
  } finally { release(dev, pix, font, line, pg, doc); }
}

function report(course: Course, paper: string, names: NameTable): string[] {
  const got = opened(course, paper, "ms", names);
  if (!got) return [];
  const boxes = heldBoxes(got.file, "ms"), used = new Set(boxes.map((b) => b.page)), out: string[] = [], runs: { from: number; to: number; lines: Line[] }[] = [];
  for (const l of unheld(got.ix, boxes)) {
    const last = runs.at(-1);
    if (used.has(l.page)) out.push(`  page ${l.page + 1}: "${l.text.slice(0, 100)}" in no region`);
    else if (last && l.page <= last.to + 1) { last.to = l.page; last.lines.push(l); }
    else runs.push({ from: l.page, to: l.page, lines: [l] });
  }
  for (const h of headerRows(got.ix, got.file)) {
    const row = `  header row "${h.text.slice(0, 60)}" (pages ${h.pages.map((p) => p + 1).join(", ")})`;
    if (h.lacking.length) out.push(`${row} missing from ${h.lacking.join(" ")}`);
    if (h.late.length) out.push(`${row} only on a later page of ${h.late.join(" ")}`);
  }
  for (const r of runs) out.push(`  ${r.from === r.to ? `page ${r.from + 1} holds` : `pages ${r.from + 1}-${r.to + 1} hold`} nothing: ${r.lines.length} lines, "${r.lines.slice(0, 3).map((l) => l.text).join(" / ").slice(0, 100)}"`);
  return out;
}

if (import.meta.main) {
  const { values, positionals } = parseArgs({ allowPositionals: true, options: { paper: { type: "string" }, side: { type: "string" }, page: { type: "string" }, draw: { type: "string" } } });
  if (!positionals.length || (values.draw && !values.paper)) { process.stderr.write("usage: regions.ts COURSE… [--paper P [--draw DIR [--side paper|ms] [--page N]]]\n"); process.exit(2); }
  for (const id of positionals) {
    const course = loadCourse(id), names = buildNames(course);
    for (const paper of values.paper ? [values.paper] : papersOf(course)) {
      if (!values.draw) { const lines = report(course, paper, names); if (lines.length) console.log(`${id} ${paper}\n${lines.join("\n")}`); continue; }
      fs.mkdirSync(values.draw, { recursive: true });
      for (const side of values.side ? [values.side as Side] : ["paper", "ms"] as const) {
        const map = pageMap(course, paper, side, names);
        for (let p = 0; p < (map?.sizes.length ?? 0); p++) if (!values.page || Number(values.page) === p + 1) fs.writeFileSync(path.join(values.draw, `${paper}_${side}_${p + 1}.png`), drawPage(map!, p));
      }
    }
  }
}
