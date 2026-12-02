// A paper's Ordnance Survey maps (docs/converter/2_index.md, "Maps"; docs/site/pages.md, "Export, keeping and sharing"): Geography prints its
// map extracts apart from the question paper, papers/<folder>/<year>_map.pdf, or _map_a.pdf and _map_b.pdf where a
// paper has two (N5's Item A for Section 1, Item B for Section 2); each an A4 cover and the map on one large page (old
// Higher's the map page alone). The index records each map and the questions that use it; the export renders it as one
// of the paper's sheets (pipeline/tools/export-site.ts).
//   readMaps(course, paper, questions) -> MapSheet[]
//   unmapped(course, paper, questions) -> the questions naming a map extract the paper has no file of
// A question uses a map when its words name one ("Study the Ordnance Survey map extract (Item A)", "the OS map extract",
// "Using map evidence", "Choose from grid references"): the map its item letter names, else the paper's one map, else
// the map of its section (Item A the first section's, B the second's).

import fs from "node:fs";
import path from "node:path";
import * as mupdf from "mupdf";
import type { Course } from "../core/course.ts";
import { release } from "../pdf/mupdf.ts";
import type { Question } from "./questions.ts";

export interface MapSheet {
  n: string;                        // its sheet number on the site: "Map", "Map A"
  title: string;                    // "Ordnance Survey map extract (Item A)"
  file: string;                     // its PDF beside the paper's: "2024_map_a.pdf"
  page: number;                     // the map's page (the largest: the cover is A4)
  for: { part?: number; q: number }[];
}

const FILE = /^(\d{4})_map(?:_([a-z]))?\.pdf$/;
const EXTRACT = /\bmap\s+extract\b/i;             // (a question naming the map printed apart: "OS Map Extract number 1659/…")
const USES = /\b(?:Ordnance\s+Survey|OS)\s+map\b|\bmap\s+extract\b|\bmap\s+evidence\b|\bgrid\s+references?\b/i;
const ITEM = /\bItem\s+([A-Z])\b/;

/** the map PDFs beside a paper: [file, letter or ""] in letter order */
function mapFiles(course: Course, paper: string): [string, string][] {
  const m = /^(.+)_(\d{4})$/.exec(paper);
  if (!m) return [];
  const dir = path.join(course.path.papers, m[1]!);
  if (!fs.existsSync(dir)) return [];
  return fs.readdirSync(dir).flatMap((f): [string, string][] => { const x = FILE.exec(f); return x && x[1] === m[2] ? [[f, (x[2] ?? "").toUpperCase()]] : []; })
    .sort((a, b) => a[1].localeCompare(b[1]));
}

/** a PDF's pages' sizes, pt */
function pageSizes(file: string): [number, number][] {
  const doc = mupdf.Document.openDocument(fs.readFileSync(file), "application/pdf"), out: [number, number][] = [];
  try {
    for (let i = 0; i < doc.countPages(); i++) {
      const page = doc.loadPage(i);
      try { const [x0, y0, x1, y1] = page.getBounds(); out.push([x1 - x0, y1 - y0]); } finally { release(page); }
    }
  } finally { release(doc); }
  return out;
}

/** a map PDF's largest page (its cover is A4) */
function mapPage(file: string): number {
  const sizes = pageSizes(file);
  let best = 0;
  sizes.forEach(([w, h], i) => { if (w * h > sizes[best]![0] * sizes[best]![1]) best = i; });
  return best;
}

/** the questions ("part_q") naming a map extract their paper has no file of (old Higher Geography's, its maps but 2011's
 *  and 2012's not kept: subjects.md): left out, as no learner can answer them (Course.leftOut) */
export function unmapped(course: Course, paper: string, questions: readonly Question[]): Set<string> {
  return new Set(mapFiles(course, paper).length ? [] : questions.filter((q) => EXTRACT.test(q.text)).map((q) => `${q.part}_${q.q}`));
}

export function readMaps(course: Course, paper: string, questions: readonly Question[]): MapSheet[] {
  const files = mapFiles(course, paper);
  if (!files.length) return [];
  const folder = /^(.+)_\d{4}$/.exec(paper)![1]!, two = course.series(paper).parts >= 2;
  const maps: MapSheet[] = files.map(([f, letter]) => ({ n: letter ? `Map ${letter}` : "Map", title: `Ordnance Survey map extract${letter ? ` (Item ${letter})` : ""}`,
    file: f, page: mapPage(path.join(course.path.papers, folder, f)), for: [] }));
  for (const q of questions) {
    if (!USES.test(q.text)) continue;
    const item = ITEM.exec(q.text)?.[1];
    const map = (item && maps.find((m) => m.n === `Map ${item}`)) || (maps.length === 1 ? maps[0] : maps[(q.section ?? 1) - 1]);
    if (map) map.for.push({ ...(two ? { part: q.part } : {}), q: q.q });
  }
  return maps;
}
