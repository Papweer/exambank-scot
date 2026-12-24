// The site's dataset for a course (docs/converter/5_assembly.md, "The site export"; format
// 1: docs/format.md), from the development export (courses/<c>/pipeline/export/q/: run `cli.ts convert` first), the
// index files, the classification (classification/<paper>.json, identical.json) and course.json:
//   site/data/courses.json             [{id, name, level, subject}] of every course exported, by level
//   site/data/manifest.json            {course: {runs, stamps}}: the convert runs its questions are from, and how many
//                                      each converter made (run/reports.ts converterStamp; the run machine's tree is
//                                      synced, not checked out, so a stamp names the code, not a commit)
//   site/data/<c>/index.json           an entry per question: what Browse, Practice and the builder filter by
//   site/data/<c>/search.json          {id: plain text} for free-text search: its words and its marking scheme's
//   site/data/<c>/search_texts.json    the texts its questions are asked about, for search, each once (searchWords' shared)
//   site/data/<c>/taxonomy.json        the course's vocabulary for the filters, its relationships typeset as the
//                                      relationships sheet prints them (the course's relationships.json)
//   site/data/<c>/profile.json         the course's series, exam, sample question… (what the site shows of it)
//   site/data/<c>/q/<id>.json, q/<id>/ the question (tools/sitequestion.ts) and its figure files
//   site/data/<c>/glyphs.svg           every glyph its formulas draw, once (tools/glyphsheet.ts): a formula's SVG <use>s them
//   site/data/<c>/res/<id>.json, res/<id>/        the course's sheets (data sheet, relationships sheet), a page each: its
//                                      SVG (sheets.ts) and its text layer (page-N.text.json, the page's `text`)
//   site/data/<c>/res/<paper>-supp.json, -supp/   a paper's supplementary sheets (Graphic Communication's), each sheet's
//                                      pages so, and the credits its booklet gives it; an index entry's `supp`, the sheets
//                                      of its paper it uses
//   exportSite(courseId, {mixed}) -> its summary line. Refused while a question's last conversion did not export, while
//     a stopped convert left questions unreached, and (without mixed) when its questions were made by more than one
//     converter: a course half converted by new code never goes public
// Every file is written only when its bytes change (unchanged files keep their mtime) and any other file under the
// course's folder is removed; a page image is rendered again only when its PDF or its document model changes (the
// course's cache/site-res.json).
// Questions, their keys and index entries are in canonical order; the taxonomy and the profile keep the course's own
// (its units', the exam's sections').

import fs from "node:fs";
import path from "node:path";
import * as mupdf from "mupdf";
import { essaysFor, headed, loadCourse, type Course, type Essay } from "../core/course.ts";
import { canonical, readJson, readJsonOr, writeIfChanged } from "../core/json.ts";
import { ROOT } from "../core/root.ts";
import { fileStamp, moduleStamp, sha256, stamp } from "../core/stamp.ts";
import { escaped, vocabulary } from "../core/vocabulary.ts";
import { unanswered } from "../index/facts.ts";
import { readIndex, type IndexFile } from "../index/write.ts";
import type { Region } from "../index/questions.ts";
import type { LineRef } from "../index/lines.ts";
import { Reports } from "../run/reports.ts";
import type { Credit } from "../index/credits.ts";
import { startMathJax, STYLE, typeset, type Style } from "../maths/mathjax.ts";
import { mathsOf, useStyles } from "../maths/run.ts";
import type { Run } from "../structure/runs.ts";
import { release } from "../pdf/mupdf.ts";
import { JPEG_QUALITY } from "../render/pictures.ts";
import { GlyphSheet } from "./glyphsheet.ts";
import { RENDER, sheetPage, textLength } from "./sheets.ts";
import { buildNames, type NameTable } from "../pdf/names.ts";
import { loadDoc } from "../pdf/page.ts";
import { docStamp } from "../pdf/raw.ts";
import { commandWords, indexEntry, labelsOf, pieceWords, searchWords, siteQuestion, type Booklet, type Entry } from "./sitequestion.ts";
import { GENERAL_N, typesUsed } from "../index/principles.ts";

type Json = Record<string, any>;
const SITE_DATA = path.join(ROOT, "site", "data");
const LEVELS = ["National 5", "Higher", "Advanced Higher"];      // (courses.json's order: the first is a first visit's)

/** the files written under a folder; the others removed at the end */
class Out {
  readonly dir: string;
  private kept = new Set<string>();
  changed = 0;
  constructor(dir: string) { this.dir = dir; }
  write(rel: string, data: string | Uint8Array): void {
    this.kept.add(rel);
    if (writeIfChanged(path.join(this.dir, rel), data)) this.changed++;
  }
  keep(rel: string): void { this.kept.add(rel); }
  has(rel: string): boolean { return fs.existsSync(path.join(this.dir, rel)); }
  prune(): number {
    let n = 0;
    const walk = (rel: string): boolean => {           // (true: the folder is left empty)
      let empty = true;
      for (const d of fs.readdirSync(path.join(this.dir, rel), { withFileTypes: true })) {
        const r = rel ? `${rel}/${d.name}` : d.name;
        if (d.isDirectory()) { if (walk(r)) fs.rmdirSync(path.join(this.dir, r)); else empty = false; }
        else if (this.kept.has(r)) empty = false;
        else { fs.rmSync(path.join(this.dir, r)); n++; }
      }
      return empty;
    };
    if (fs.existsSync(this.dir)) walk("");
    return n;
  }
}

/** every question of the course's classification files with its paper and id, ordered as the site lists them (the
 *  newest series' first, newest year first), identical copies merged into the one kept (identical.json): those kept,
 *  each with its copies' sources (also_in); questions their series leaves out (course.json left_out) out */
export function catalogue(course: Course): Entry[] {
  const rank = new Map(course.config.series.map((s, i) => [s.id, i])), year = (p: string) => Number(/_(\d{4})_paper$/.exec(p)![1]);
  const all: Entry[] = [];
  for (const f of fs.readdirSync(course.path.classification).filter((f) => f.endsWith("_paper.json")).sort()) {
    const paper = f.slice(0, -".json".length), key = paper.slice(0, -"_paper".length);
    for (const e of readJson<Entry[]>(path.join(course.path.classification, f)))
      all.push({ ...e, paper, id: course.questionId(key, e.part, e.q), also_in: [] });
  }
  const ordered = all.map((e, i) => [e, i] as const)
    .sort(([a, i], [b, j]) => rank.get(course.series(a.paper).id)! - rank.get(course.series(b.paper).id)! || year(b.paper) - year(a.paper) || i - j)
    .map(([e]) => e);
  const byId = new Map(ordered.map((e) => [e.id, e])), merged = course.merged();
  for (const e of ordered) {
    const into = merged.get(e.id);
    if (into && byId.has(into)) byId.get(into)!.also_in.push({ paper: e.paper, section: `p${e.part}`, q: e.q });   // (as the export's
                                                                                                                 //  source, assemble/question.ts)
  }
  return ordered.filter((e) => !merged.has(e.id) && !course.leftOut(e.paper.slice(0, -"_paper".length), e.part, e.q));
}

/** each kept question's credits (its paper's index file), an identical copy's with them once */
function credits(course: Course, indexes: Map<string, IndexFile>): Map<string, Credit[]> {
  const out = new Map<string, Credit[]>(), seen = new Map<string, Set<string>>();
  const found = [...indexes.values()].flatMap((f) => Object.entries(f.credits));
  found.sort(([a], [b]) => Number(course.merged().has(a)) - Number(course.merged().has(b)));   // (each kept question's own first)
  for (const [id, cs] of found) {
    const into = course.kept(id), own = out.get(into) ?? [], keys = seen.get(into) ?? new Set();
    for (const c of cs) if (!keys.has(canonical(c))) { keys.add(canonical(c)); own.push(c); }
    out.set(into, own); seen.set(into, keys);
  }
  return out;
}

/** the exam's section a question is from, a course.json "exam" key: a calculator paper's ("calc", "noncalc"), the section
 *  it is printed in where its series names them ("sections": Computing Science's "core", then "database" or "web"), or the
 *  heading it is printed under does ("heading_sections": AH History's issues and sources, parts of each field's section), the
 *  section taking its unit where one does (an older paper's database questions, printed among the rest; one off the
 *  course, the section naming its main off-the-course topic, else the one naming OFF), or its type's
 *  (the sciences' "mcq", "written"; a course of named sections, its first) */
function sectionOf(course: Course, e: Entry, unit: string | undefined, at: { section?: number | null; context?: { section?: string; part?: string } } | undefined): string {
  const exam = (course.config.exam ?? {}) as Record<string, { units?: string[] }>, s = course.series(e.paper);
  if ("calc" in exam) {
    const c = s.calculator ?? true;
    return (Array.isArray(c) ? c[e.part - 1] : c) ? "calc" : "noncalc";
  }
  const papers = s.paper_sections as string[] | undefined;   // (a course of two papers both with a calculator: AH Statistics')
  if (papers) return papers[e.part - 1]!;
  const named = s.sections as string[] | undefined;
  if (named && at?.section) return named[at.section - 1]!;
  const byHeading = Object.entries(s.heading_sections ?? {}).find(([h]) => headed(at?.context, [h]))?.[1];
  if (byHeading) return byHeading;
  const off = new Map<string, number>();             // (a question off the course: its off-the-course topic with most marks, which a
  for (const p of e.parts) if (p.topic?.startsWith("OFF.")) off.set(p.topic, (off.get(p.topic) ?? 0) + p.marks);   //  section may name: Higher
  const offTopic = unit === "OFF" && off.size ? [...off].sort((a, b) => b[1] - a[1])[0]![0] : undefined;   //  Geography's old limestone, physical)
  const byUnit = Object.entries(exam).find(([, x]) => offTopic !== undefined && x.units?.includes(offTopic))?.[0]
    ?? Object.entries(exam).find(([, x]) => unit !== undefined && x.units?.includes(unit))?.[0];
  if (byUnit) return byUnit;
  return e.type in exam || !Object.keys(exam).length ? e.type : Object.keys(exam)[0]!;
}

/** the exam's sections that disagree with the newest paper of the current series: each section's marks the paper's
 *  marks filed under it as the site files them (sectionOf), an alternative ("or") section its own, the questions the
 *  choices leave unanswered within it left out (the index file's choices: Geography's "any TWO", History's "ONE part"). An exam set to a
 *  later year's format (course.json exam_format: the 2027 sciences, one sitting with fewer marks) has no paper yet */
function examMismatches(course: Course, indexes: Map<string, IndexFile>): string[] {
  const exam = (course.config.exam ?? {}) as Record<string, { marks?: number }>, current = course.config.series[0]!.id;
  const newest = course.papers().filter((p) => course.series(`${p}_paper`).id === current).sort().at(-1);
  const format = course.config.exam_format as number | undefined;
  if (!newest || !Object.keys(exam).length || (format !== undefined && format > Number(/\d{4}/.exec(newest)![0]))) return [];
  const sums: Record<string, number> = {}, paper = `${newest}_paper`, of = new Map<string, string>(), marks = new Map<string, number>();
  for (const e of readJson<Entry[]>(path.join(course.path.classification, `${paper}.json`))) {
    if (course.leftOut(newest, e.part, e.q)) continue;   // (a question the site leaves out: History's essays)
    const at = indexes.get(newest)?.questions.find((x) => x.part === e.part && x.q === e.q);
    const sec = sectionOf(course, { ...e, paper }, labelsOf(e).unit, at);
    sums[sec] = (sums[sec] ?? 0) + (e.marks ?? 0);
    of.set(`${e.part}_${e.q}`, sec); marks.set(`${e.part}_${e.q}`, e.marks ?? 0);
  }
  for (const sec of Object.keys(sums)) {           // (the paper's choices as they fall in each section: the questions a candidate
    const mine = (indexes.get(newest)?.choices ?? []).map((c) => ({ ...c, of: c.of.map((g) => g.filter((q) => of.get(`${c.part}_${q}`) === sec)).filter((g) => g.length) }))
      .filter((c) => c.of.length > c.k);           //  leaves unanswered there: AH History's one field of ten, in its issues and in its sources)
    sums[sec]! -= [...unanswered(mine, (part, q) => marks.get(`${part}_${q}`) ?? 0).values()].reduce((a, b) => a + b, 0);
  }
  return Object.keys({ ...exam, ...sums }).filter((k) => exam[k]?.marks !== sums[k]).map((k) => `${k}: exam ${exam[k]?.marks ?? "none"}, ${newest} ${sums[k] ?? 0}`);
}

/** a supplementary sheet's words for search: its index text without the copy's stamp in its margin (scotpapers.com's
 *  "Looking for more resources? …") or its page footer */
const STAMP = new RegExp(`${escaped(vocabulary().stamp.start)}.*?(?:${escaped(vocabulary().stamp.end)}|$)`, "g");
const sheetWords = (text: string) => text.replace(STAMP, "").replace(/\b[Pp]age \d+\s*$/, "").replace(/\s+/g, " ").trim();

/** the Chinese a question prints, which the site draws as pictures, for search: {its source's piece, or "" for the question
 *  and its scheme: words}, in the order printed, a space where anything else stands between */
function drawnWords(course: Course, paper: string, at: IndexFile["questions"][number], names: NameTable): Map<string, string> {
  const read = (source: string, regions: readonly Region[]) => {
    const doc = loadDoc(course, source, names);
    return regions.map(({ page, rect: [x0, y0, x1, y1] }) => {
      const g = doc.page(page).glyphs;
      let out = "";
      for (let k = 0; k < g.n; k++) {
        const x = (g.box[4 * k]! + g.box[4 * k + 2]!) / 2, y = (g.box[4 * k + 1]! + g.box[4 * k + 3]!) / 2;
        if (x >= x0 && x <= x1 && y >= y0 && y <= y1 && g.c[k]!.trim()) out += /[\p{scx=Han}\uFF00-\uFFEF]/u.test(g.c[k]!) ? g.c[k] : " ";
      }
      return out;
    }).join("");
  };
  const words = new Map((at.sources ?? []).map((s) => [`source:${s.n}`, read(paper, s.regions)]));
  words.set("", `${read(paper, at.regions)} ${read(paper.replace(/_paper$/, "_ms"), Object.values(at.scheme?.rows ?? {}).flat())}`);
  return new Map([...words].map(([k, w]) => [k, w.replace(/\s+/g, " ").trim()]));
}

/** page images, rendered again only when their PDF (its document model's stamp, pdf/raw.ts docStamp, where its text is
 *  read), the rendering (sheets.ts) or what their JSON is made from changes, or a file is not as rendered: {json path:
 *  {key, files: {path: sha256}, json}} */
type Rendered = Record<string, { key: string; files: Record<string, string>; json: string }>;

const SHEETS_CODE = moduleStamp(new URL("./sheets.ts", import.meta.url).href);

/** from: the PDF's stamp; made: what the JSON is made from beside the PDF (a sheet's course.json entry, a paper's
 *  supplements in its index) */
function rendered(out: Out, cache: Rendered, rel: string, from: string, made: unknown, make: () => { files: [string, Uint8Array][]; json: Json }): string | null {
  const key = stamp(from, RENDER, SHEETS_CODE, canonical(made)), hit = cache[rel];
  if (hit?.key === key && Object.entries(hit.files).every(([f, sha]) => out.has(f) && fileStamp(path.join(out.dir, f)) === sha)) {
    for (const f of Object.keys(hit.files)) out.keep(f);
    out.write(rel, hit.json);
    return hit.json;
  }
  const { files, json } = make();
  for (const [f, bytes] of files) out.write(f, bytes);
  const text = JSON.stringify(json, null, 1) + "\n";
  out.write(rel, text);
  cache[rel] = { key, files: Object.fromEntries(files.map(([f, bytes]) => [f, sha256(bytes)])), json: text };
  return text;
}

/** the course's sheets (course.json "sheets": a data sheet, a relationships sheet…), a page each as an image: given pages
 *  of the newest question paper ("pages"), or every page with text of a file in the course's papers folder ("file": the
 *  relationships sheet from sqa.org.uk, its cover left out), with its edition and the papers sat with an older one
 *  ("edition", "older": Chemistry's data booklet) -> their ids */
function sheets(course: Course, out: Out, cache: Rendered, names: () => NameTable): string[] {
  const done: string[] = [];
  for (const sheet of (course.config.sheets ?? []) as Json[]) {
    const newest = course.newest(), file = sheet.file ? path.join(course.path.papers, sheet.file) : newest ? course.pdf(`${newest}_paper`) : null;
    if (!file || !fs.existsSync(file)) { console.log(`no ${sheet.file ?? "newest paper"} in the course's papers: no ${String(sheet.title).toLowerCase()}`); continue; }
    rendered(out, cache, `res/${sheet.id}.json`, docStamp(file, names()), sheet, () => {
      const doc = mupdf.Document.openDocument(fs.readFileSync(file), "application/pdf"), files: [string, Uint8Array][] = [], pages: Json[] = [];
      const model = sheet.file ? loadDoc(course, `sheet_${sheet.id}`, names(), file) : loadDoc(course, `${newest}_paper`, names());   // (its text)
      try {
        const nos = sheet.pages ? (sheet.pages as number[]).map((n) => n - 1) : [...Array(doc.countPages()).keys()];
        for (const no of nos) {
          const page = doc.loadPage(no);
          try {
            if (!sheet.pages && textLength(page) < 200) continue;          // (the file's cover)
            const got = sheetPage(page, model.page(no), model.dirs, sheet.file ? "book" : "sheet"), at = `res/${sheet.id}/page-${pages.length + 1}`, src = `${at}.svg`;
            files.push([src, got.bytes], [`${at}.text.json`, got.text]);
            pages.push({ w: got.w, h: got.h, text: `${at}.text.json`, objects: [{ id: "o1", t: "img", src, x: 0, y: 0, w: got.w, h: got.h }] });
          } finally { release(page); }
        }
      } finally { release(doc); }
      return { files, json: { format: 1, course: course.id, id: sheet.id, title: sheet.title, pages,
        ...(sheet.edition ? { edition: sheet.edition } : {}), ...(sheet.older ? { older: sheet.older } : {}), ...(sheet.separate ? { separate: true } : {}) } };
    });
    done.push(sheet.id);
  }
  return done;
}

/** each paper's supplementary sheets (its index file's) a kept question uses, as resources, each sheet's pages as images
 *  with its heading, the questions it serves, each page's turn and whether its pages make one picture across the fold ->
 *  {paper: {"part_q" ("_q" for a sheet any part's question q uses): sheet numbers}} for the index (a sheet only a
 *  left-out question uses is none: AH Biology's passage sheets), and {paper: {sheet number: its pages, the PDF's page
 *  and its size in pt}} */
type SheetPages = Map<string, { page: number; w: number; h: number }[]>;
function supplements(course: Course, out: Out, cache: Rendered, kept: readonly { paper: string; part: number; q: number }[], indexes: Map<string, IndexFile>, names: () => NameTable):
  { found: Map<string, Map<string, string[]>>; pages: Map<string, SheetPages> } {
  const found = new Map<string, Map<string, string[]>>(), pages = new Map<string, SheetPages>();
  for (const paper of [...new Set(kept.map((e) => e.paper))].sort()) {
    const key = paper.slice(0, -"_paper".length), ix = indexes.get(key);
    const used = (f: { part?: number; q: number }) => kept.some((e) => e.paper === paper && e.q === f.q && (f.part === undefined || e.part === f.part));
    const live = (ix?.supplements ?? []).filter((s) => !s.for.length || s.for.some(used));
    const maps = (ix?.maps ?? []).filter((m) => m.for.some(used)), folder = path.dirname(course.pdf(`${key}_paper`));
    if (!live.length && !maps.length) continue;
    const pdf = live.length ? course.pdf(`${key}_supp`) : path.join(folder, maps[0]!.file), rel = `res/${key}-supp.json`;
    const made = maps.length ? { live, maps: maps.map((m) => ({ ...m, stamp: fileStamp(path.join(folder, m.file)) })), ppi: MAP_PPI } : live;
    const json = rendered(out, cache, rel, live.length ? docStamp(pdf, names()) : fileStamp(pdf), made, () => {   // (a map: no text)
      const files: [string, Uint8Array][] = [], sheetsOut: Json[] = [];
      if (live.length) {
        const doc = mupdf.Document.openDocument(fs.readFileSync(pdf), "application/pdf");
        const model = loadDoc(course, `${key}_supp`, names());   // (its text)
        try {
          const onPage = live.flatMap((s) => s.pages.map((pg) => pg.page)), shared = new Set(onPage.filter((p, i) => onPage.indexOf(p) !== i));   // (a page two sheets share:
                                                    // a built paper prints it once, AH Engineering Science 2021's worksheets 7 (a) and (b))
          sheetsOut.push(...live.map((s) => ({ n: s.n, title: s.title, for: s.for, spread: s.spread, ...(s.credits?.length ? { credits: s.credits } : {}), pages: s.pages.map((pg, k) => {
            const page = doc.loadPage(pg.page);
            try {
              const got = sheetPage(page, model.page(pg.page), model.dirs, "supp"), at = `res/${key}-supp/${s.n}-${k + 1}`, src = `${at}.svg`;
              files.push([src, got.bytes], [`${at}.text.json`, got.text]);
              return { src, w: got.w, h: got.h, turn: pg.turn, text: `${at}.text.json`, ...(pg.head ? { head: pg.head } : {}), ...(shared.has(pg.page) ? { page: pg.page } : {}) };
            } finally { release(page); }
          }) })));
        } finally { release(doc); }
      }
      for (const m of maps) {                         // (an Ordnance Survey map: its page as one large picture, MAP_PPI)
        const got = mapImage(path.join(folder, m.file), m.page), src = `res/${key}-supp/${m.n.toLowerCase().replace(/\s+/g, "-")}-1.jpg`;
        files.push([src, got.bytes]);
        sheetsOut.push({ n: m.n, title: m.title, for: m.for, spread: false, map: true, pages: [{ src, w: got.w, h: got.h, turn: 0 }] });
      }
      return { files, json: { format: 1, course: course.id, paper, title: live.length ? "Supplementary sheets" : "Ordnance Survey map", sheets: sheetsOut } };
    });
    const qs = new Map<string, string[]>(), sized: SheetPages = new Map();
    for (const s of (JSON.parse(json!) as Json).sheets as Json[]) {
      for (const f of s.for) { const k = `${f.part ?? ""}_${f.q}`; qs.set(k, [...(qs.get(k) ?? []), s.n]); }
      const read = live.find((x) => x.n === s.n);
      if (read) sized.set(s.n, (s.pages as Json[]).map((pg, k) => ({ page: read.pages[k]!.page, w: pg.w, h: pg.h })));
    }
    found.set(paper, qs);
    pages.set(paper, sized);
  }
  return { found, pages };
}

/** a question's line references as the site draws them, each region a box on its passage: on the extract it draws
 *  (piece "source:case", in the piece's pt, through where the piece's parts are on the paper's pages) or on a page of
 *  its sheet (sheet, page: the page's place in the sheet, rect: fractions of the page) -> the references, and those a
 *  region of which is on neither */
function lineBoxes(refs: readonly LineRef[], q: Json, sheets: SheetPages | undefined): { lines: Json[]; unplaced: number } {
  const r2 = (v: number) => Math.round(v * 100) / 100, r4 = (v: number) => Math.round(v * 10000) / 10000;
  let unplaced = 0;
  const lines = refs.map((ref) => {
    const boxes = ref.regions.flatMap(({ page, rect: [x0, y0, x1, y1] }): Json[] => {
      if (ref.sheet) {
        const all = sheets?.get(ref.sheet) ?? [], k = all.findIndex((p) => p.page === page), p = all[k];
        return p ? [{ sheet: ref.sheet, page: k, rect: [x0 / p.w, y0 / p.h, x1 / p.w, y1 / p.h].map(r4) }] : [];
      }
      const from = ((q.pieces["source:case"]?.source ?? []) as { at: [number, number]; dy: number; page: number; rect: number[] }[])
        .find((x) => x.page === page && x.rect[1]! <= y1 && y0 <= x.rect[3]!);
      return from ? [{ piece: "source:case", rect: [x0 - from.at[0], y0 - from.at[1] + from.dy, x1 - from.at[0], y1 - from.at[1] + from.dy].map(r2) }] : [];
    });
    if (boxes.length < ref.regions.length) unplaced++;
    return { ...(ref.from != null ? { from: ref.from, to: ref.to } : {}), ...(ref.part ? { part: ref.part } : {}), boxes };
  });
  return { lines, unplaced };
}

const MAP_PPI = 250;          // an Ordnance Survey map's picture: spot heights and six-figure work need more than a sheet's
                                     // 200 (docs/site/pages.md, "Zoom and full screen"); a 1,710 pt map 5,940 px wide

/** a map PDF's page as a JPEG at MAP_PPI, its picture in full (no footer to cut, no text: it is a picture) */
function mapImage(file: string, page: number): { bytes: Uint8Array; w: number; h: number } {
  const doc = mupdf.Document.openDocument(fs.readFileSync(file), "application/pdf");
  try {
    const pg = doc.loadPage(page);
    try {
      const [x0, y0, x1, y1] = pg.getBounds(), z = MAP_PPI / 72;
      const pix = pg.toPixmap(mupdf.Matrix.scale(z, z), mupdf.ColorSpace.DeviceRGB, false, true);
      try { return { bytes: pix.asJPEG(JPEG_QUALITY, false), w: Math.round((x1 - x0) * 100) / 100, h: Math.round((y1 - y0) * 100) / 100 }; } finally { release(pix); }
    } finally { release(pg); }
  } finally { release(doc); }
}

/** the course's vocabulary from its taxonomy.md (its "### CODE — Name" units under "## Topics", "- `UNIT.topic` — Name"
 *  topics, the "## Relationships" section's codes by group) and its subject family's kinds of task */
export function taxonomy(course: Course): { units: Record<string, string>; topics: Record<string, string>; kinds: string[]; formulas: Record<string, string[]> } {
  const units: Record<string, string> = {}, topics: Record<string, string> = {}, formulas: Record<string, string[]> = {};
  let section: string | null = null, group: string | null = null;
  const codes = (s: string) => [...s.matchAll(/`([^`]+)`/g)].map((m) => m[1]!);
  for (const line of fs.readFileSync(path.join(course.dir, "taxonomy.md"), "utf8").split("\n")) {
    if (line.startsWith("## ")) { section = line.slice(3).split(/\s+/)[0]!; continue; }
    const u = /^### ([A-Z]+) — (.+)/.exec(line);
    if (u && section === "Topics") units[u[1]!] = u[2]!.trim();
    const t = /^- `([A-Z]+\.[a-z_]+)` — ([^(]+)/.exec(line);
    if (t) topics[t[1]!] = t[2]!.trim();
    if (section === "Relationships") {
      const g = /^([A-Za-z][A-Za-z '&-]*?): (`.*)/.exec(line.trim());      // (Chemistry's "Nature's chemistry")
      if (g) { group = g[1]!; formulas[group] = codes(g[2]!); } else if (line.startsWith("`") && group) formulas[group]!.push(...codes(line));
    }
  }
  const kinds = fs.readFileSync(path.join(ROOT, "shared", "classification", "kinds", `${course.config.family}.md`), "utf8");
  return { units, topics, kinds: [...kinds.matchAll(/^- `([a-z_]+)`/gm)].map((m) => m[1]!), formulas };
}

/** the relationships as Browse shows them: {code: {svg}} for a formula (typeset as a question's formulas are, its glyphs
 *  from the course's sheet), {code: {text}} for the rest */
async function relationships(course: Course, codes: Set<string>, glyphs: GlyphSheet): Promise<Json> {
  const words = readJsonOr<Json>(path.join(course.dir, "relationships.json"), {});
  if ([...codes].some((k) => words[k]?.tex)) await startMathJax();
  const out: Json = {};
  for (const k of [...codes].sort()) {
    const t = words[k]?.tex ? typeset(words[k].tex) : null;
    out[k] = t?.ok ? { svg: glyphs.use(t.svg) } : { text: words[k]?.text ?? k };
  }
  return out;
}

/** what the site needs of the course beyond its questions (site/js/profiles.js puts it over its family's defaults) */
function profile(course: Course, sheetIds: string[]): Json {
  const c = course.config as Json, keys = ["family", "unlabelled", "series", "share_codes", "options", "units_short", "exam", "exam_format", "sample", "answers", "answer_booklet", "formulas"];
  const series = course.config.series.map(({ frozen: _, ...s }) => s);
  return { ...Object.fromEntries(keys.filter((k) => k in c).map((k) => [k, k === "series" ? series : c[k]])), sheets: sheetIds };
}

/** the formulas of its parts' givens typeset into the question's maths: at its text's size, in its paper's equation style,
 *  as the site draws a given (a text in the question's style: site/js/ui.js) */
async function givenMaths(q: Json): Promise<void> {
  const runs = (q.parts as Json[]).flatMap((p) => ((p.given ?? []) as Json[]).filter((r) => r.tex !== undefined));
  if (!runs.length) return;
  await startMathJax();
  useStyles(((q.maths_styles ?? []) as Json[]).map((st) => ({ ...STYLE, ...st }) as Style));
  q.maths = mathsOf(runs as Run[], q.style.size, q.maths ?? {});
}

/** the kept questions' conversions, refused where one did not export (its export stage failed, or left no digest: a crash
 *  or a timeout keeps the export before it, which is not the question's now), where a stopped convert
 *  never reached one, or (without mixed) where more than one converter made them -> the course's manifest entry */
function conversions(course: Course, kept: readonly Entry[], mixed: boolean): Json {
  if (!fs.existsSync(course.path.reports)) throw new Error(`no ${course.path.reports}: convert the course first`);
  const db = new Reports(course.path.reports), ids = kept.map((e) => e.id);
  try {
    const failed = new Set(db.failed("export")), digests = db.digests().export, pending = db.pending(), made = db.madeBy();
    const unexported = ids.filter((id) => failed.has(id) || !digests.get(id));
    if (unexported.length) throw new Error(`${unexported.length} questions' last conversion did not export (cli.ts convert --failed export): ${unexported.slice(0, 5).join(" ")}`);
    const unreached = ids.filter((id) => pending.has(id));
    if (unreached.length) throw new Error(`${unreached.length} questions a stopped convert (run ${[...new Set(unreached.map((id) => pending.get(id)))].join(", ")}) never reached (cli.ts convert --failed): ${unreached.slice(0, 5).join(" ")}`);
    const stamps: Record<string, number> = {}, runs = new Set<number>();
    for (const id of ids) { const m = made.get(id)!; stamps[m.stamp ?? "none"] = (stamps[m.stamp ?? "none"] ?? 0) + 1; runs.add(m.run); }
    if (Object.keys(stamps).length > 1 && !mixed)
      throw new Error(`questions made by ${Object.keys(stamps).length} converters (${Object.entries(stamps).map(([s, n]) => `${s}: ${n}`).join(", ")}): convert the course whole, or export-site --mixed`);
    return { runs: [...runs].sort((a, b) => a - b), stamps };
  } finally { db.close(); }
}

/** a marking principle's type as the site names it (its scheme piece's title, "Marking principles for “Explain the
 *  reasons why” questions"): its heading as printed, to its first ellipsis or listed alternative ("To what extent . . .
 *  or How important . . ."), and before what every question of the type
 *  fills in ("of a given source as evidence of", "does a given source"), its letter ("D Extended response") and a
 *  "Marking principles:" or "Marking the" lead left off, a trailing "of" or "about" the question completes, a misprint's
 *  "two-sources" two sources, a capital first and none after: "Evaluate the usefulness", "How fully", "To what extent",
 *  "Source-handling", "How much do sources reveal about differing interpretations" */
function typeTitle(printed: string): string {
  const t = printed.split(/\s*(?:…|\.{3})|\s+or\s+(?=\p{Lu})/u)[0]!.replace(/^Marking(?:\s+principles:)?\s+(?:the\s+)?/i, "").replace(/^[A-H]\s+(?=\p{Lu})/u, "")
    .replace(/\s+(?:(?:of|does|about)\s+)?(?:a|two)\s+given\b.*$/i, "").replace(/\s+(?:of|about|as|in|to)$/i, "")   // (a phrase the
    .replace(/\b(two|three|four)-(\p{L}+s)\b/giu, "$1 $2").trim();   // question fills in after it; "two-sources", two sources)
  const words = t.split(" ").map((w, i) => (i > 0 && /^\p{Lu}\p{Ll}+$/u.test(w) ? w.toLowerCase() : w));   // ("Sources" mid-name)
  const s = words.join(" ");
  return s.charAt(0).toUpperCase() + s.slice(1);
}

function sources(q: Json, out: string[] = []): string[] {
  for (const [k, v] of Object.entries(q)) {
    if (k === "src" && typeof v === "string" && v.startsWith("q/")) out.push(v);
    else if (v && typeof v === "object") sources(v as Json, out);
  }
  return out;
}

/** a course's marking principle sets (docs/converter/5_assembly.md, "The site export"): one per course revision, its
 *  series' (or the series course.json's `principles` names: N5 History 2014's are 2015-17's), each principle keyed by
 *  "general" or its type's site title as a slug ("evaluate-the-usefulness"); each set's types from its papers' index
 *  files, the newest paper's first in its printed order */
interface Marking { setOf: (paper: string) => string; keyOf: (t: { n: string; title: string }) => string; types: Map<string, { n: string; title: string }[]>;
  papers: Map<string, string[]>; indexes: ReadonlyMap<string, IndexFile>; unprinted: Map<string, Map<string, string[]>>;
  isGrid: (t: { title: string }) => boolean; general: Set<string> }   // (isGrid: an essay's grid, no type a command names; general: the sets with general principles)
function principleSets(course: Course, indexes: ReadonlyMap<string, IndexFile>): Marking {
  const setOf = (paper: string) => { const s = course.series(`${paper}_paper`); return (s.principles as string | undefined) ?? s.id; };
  const keyOf = (t: { n: string; title: string }) => (t.n === GENERAL_N ? GENERAL_N : typeTitle(t.title).toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, ""));
  const types = new Map<string, { n: string; title: string }[]>(), papers = new Map<string, string[]>(), general = new Set<string>();
  const grids = new Set((course.config.essays ?? []).flatMap((x) => (x.grid ? [x.grid.title] : [])));
  for (const [p, f] of [...indexes].sort((a, b) => yearOf(b[0]) - yearOf(a[0]))) {   // (newest first)
    (papers.get(setOf(p)) ?? papers.set(setOf(p), []).get(setOf(p))!).unshift(p);
    for (const t of f.principles ?? []) {
      if (t.n === GENERAL_N) { general.add(setOf(p)); continue; }
      const l = types.get(setOf(p)) ?? types.set(setOf(p), []).get(setOf(p))!, k = keyOf(t);
      if (!l.some((x) => x.n === k)) l.push({ n: k, title: t.title });
    }
  }
  return { setOf, keyOf, types, papers, indexes, unprinted: new Map(), isGrid: (t) => grids.has(t.title), general };
}
const yearOf = (paper: string) => Number(/(\d{4})$/.exec(paper)?.[1] ?? 0);

/** a question's marking principles as a link to its set: {set, types}, its scheme's principle pieces taken out and kept
 *  for the set where its paper is the newest to print them; a paper printing no types (AH History 2022) linked to the
 *  set's types as the index links a paper's own (index/principles.ts' typesUsed: the command its text opens with, else
 *  the stem of a type's title no question opens with) */
function linkPrinciples(q: Json, paper: string, m: Marking, harvest: Map<string, Map<string, Kept>>): void {
  const set = m.setOf(paper), file = m.indexes.get(paper), own = (file?.principles ?? []), mine: string[] = [];
  if (!m.types.has(set)) return;                     // (a set printing no types: none)
  const kept = harvest.get(set) ?? harvest.set(set, new Map()).get(set)!;
  for (const t of own) {
    const piece = q.ms?.[`principle:${t.n}`];
    if (!piece) continue;
    const k = m.keyOf(t), had = kept.get(k);
    if (JSON.stringify(piece).includes('"tex":')) throw new Error(`${q.id}: ${t.n}'s marking principles hold a formula (principles.json has no maths)`);
    piece.title = t.n === GENERAL_N ? t.title : typeTitle(t.title);   // (the type its principles are for; the general principles'
    if (!had || yearOf(paper) > had.year) kept.set(k, { year: yearOf(paper), paper, piece, style: q.ms_style });   //  heading as printed)
    if (k !== GENERAL_N) mine.push(k);
    delete q.ms[`principle:${t.n}`];
  }
  if (!mine.length && !own.some((t) => t.n !== GENERAL_N && !m.isGrid(t))) {   // (its paper prints none of the set's types)
    const linked = m.unprinted.get(paper) ?? m.unprinted.set(paper, typesUsed((file?.questions ?? [])
      .map((y) => ({ k: `${paper}_p${y.part}_q${y.q}`, parts: [], text: y.text ?? "" })), m.types.get(set)!.filter((t) => !m.isGrid(t)))).get(paper)!;
    mine.push(...(linked.get(q.id) ?? []));
  }
  if (mine.length || m.general.has(set)) q.principles = { set, types: mine };
}

/** principles.json's sets: each its papers, its general principles' piece and its types' (the newest paper's to print
 *  each), with the paper each came from, and the scheme style they were converted in (`ms_style`: the set's where its
 *  pieces' papers share one, else each piece's own) */
interface Kept { year: number; paper: string; piece: Json; style: Json }
function principlesFile(m: Marking, harvest: ReadonlyMap<string, ReadonlyMap<string, Kept>>): Json[] {
  return [...harvest].filter(([, keys]) => keys.size).map(([id, keys]) => {
    const styles = new Set([...keys.values()].map((k) => JSON.stringify(k.style))), one = styles.size === 1;
    const entry = (k: Kept) => ({ ...k.piece, from: k.paper, ...(one ? {} : { ms_style: k.style }) });
    return {
      id, papers: m.papers.get(id) ?? [], ...(one ? { ms_style: [...keys.values()][0]!.style } : {}),
      ...(keys.has(GENERAL_N) ? { general: entry(keys.get(GENERAL_N)!) } : {}),
      types: (m.types.get(id) ?? []).filter((t) => keys.has(t.n)).map((t) => ({ key: t.n, ...entry(keys.get(t.n)!) })),
    };
  });
}

/** course.json's essays: of(paper, q) the entry a whole question is marked by; unused() the entries no question took. An
 *  entry without one of criteria, pegs and units, criteria not adding up to its marks, bands not running from 0 to their
 *  criterion's marks without a gap, pegs not rising from 0 to its marks, units not sharing its marks evenly, a question
 *  two entries take, or one of an essay's marks that has parts, stops the export (one of pegs' or units' marks that has
 *  parts is marked part by part) */
export function essays(course: Course): { of: (paper: string, q: Json, section?: string) => Essay | undefined; unused: () => number[] } {
  const all = course.config.essays ?? [], used = new Set<number>();
  all.forEach((x, i) => {
    if ([x.criteria, x.pegs, x.units].filter((v) => v !== undefined).length !== 1) throw new Error(`course.json essays[${i}] needs one of criteria, pegs and units`);
    if (x.pegs && !(x.pegs[0] === 0 && x.pegs.at(-1) === x.marks && x.pegs.every((v, k) => !k || v > x.pegs![k - 1]!))) throw new Error(`course.json essays[${i}]: its pegs do not rise from 0 to ${x.marks}`);
    if (x.units !== undefined && !(Number.isInteger(x.units) && x.units > 0 && x.marks % x.units === 0)) throw new Error(`course.json essays[${i}]: its units do not share ${x.marks} marks evenly`);
    if (x.grid && !(x.grid.title && x.grid.opens.length)) throw new Error(`course.json essays[${i}]: its grid needs a title and the words its page opens with`);
    if (!x.criteria) return;
    const sum = x.criteria.reduce((a, c) => a + c.marks, 0);
    if (sum !== x.marks) throw new Error(`course.json essays[${i}]: its criteria add up to ${sum}, not ${x.marks}`);
    for (const c of x.criteria) {
      const b = c.bands;
      if (b && (!b.every(([lo, hi], k) => lo <= hi && lo === (k ? b[k - 1]![1] + 1 : 0)) || b.at(-1)![1] !== c.marks))
        throw new Error(`course.json essays[${i}]: ${c.name ?? "its"} bands do not run from 0 to ${c.marks}`);
    }
  });
  return {
    of(paper, q, section) {
      const parts = (q.parts as Json[]).length > 0, sec = section ?? (typeof q.section === "string" ? q.section : undefined);
      const hits = essaysFor(course, paper.replace(/_paper$/, ""), { marks: q.marks, parts, ...(sec !== undefined ? { section: sec } : {}) }).map((x) => all.indexOf(x));
      if (hits.length > 1) throw new Error(`${q.id}: course.json essays ${hits.join(" and ")} both take it`);
      if (!hits.length) return undefined;
      if (parts) throw new Error(`${q.id}: course.json essays[${hits[0]}] takes it, but it has parts`);
      used.add(hits[0]!);
      return all[hits[0]!];
    },
    unused: () => all.map((_, i) => i).filter((i) => !used.has(i)),
  };
}

/** what shared links, addresses and kept filters name a course's things by must stay readable: a unit, topic, kind or
 *  relationship the last export had (`was`) is still in the lists or in moved.json, and share_codes is only added to */
interface Lists { units: Json; topics: Json; kinds: string[]; formulas: Record<string, string[]>; moved?: Record<string, string[]> }
export function linkCodes(was: { tax: Lists; folders: string[] } | null, now: { tax: Lists; folders: string[]; moved: Record<string, string[]> }): void {
  const codes = (t: Lists) => [...Object.keys(t.topics), ...Object.keys(t.units), ...t.kinds, ...Object.values(t.formulas).flat()];
  const have = new Set(codes(now.tax)), stop = (list: string[], why: string) => { if (list.length) throw new Error(`${[...new Set(list)].join(", ")} ${why}`); };
  stop(Object.keys(now.moved).filter((k) => have.has(k)), "in moved.json, but still in the course's lists");
  stop(Object.values(now.moved).flat().filter((k) => !have.has(k)), "in moved.json as a new code, but not in the course's lists");
  if (!was) return;
  stop([...codes(was.tax), ...Object.keys(was.tax.moved ?? {})].filter((k) => !have.has(k) && !now.moved[k]), "gone from the course's lists: say in moved.json which codes took over ([] for none)");
  if (was.folders.some((f, i) => now.folders[i] !== f)) throw new Error(`course.json's share_codes can only be added to at the end: links hold places in ${was.folders.join(", ")}`);
}

export async function exportSite(courseId: string, { mixed = false } = {}): Promise<string> {
  const course = loadCourse(courseId), out = new Out(path.join(SITE_DATA, courseId)), exp = course.path.export;
  const kept = catalogue(course), missing = kept.filter((e) => !fs.existsSync(path.join(exp, "q", `${e.id}.json`)));
  if (missing.length) throw new Error(`${missing.length} questions have no development export (run cli.ts convert): ${missing.slice(0, 5).map((e) => e.id).join(" ")}`);
  const lists = taxonomy(course), tax = { ...lists, units: { ...lists.units, ...((course.config.unit_names ?? {}) as Json) } };
  const moved = readJsonOr<Record<string, string[]>>(path.join(course.dir, "moved.json"), {}), folders = (course.config.share_codes ?? []) as string[];
  const last = readJsonOr<Lists | null>(path.join(out.dir, "taxonomy.json"), null);
  linkCodes(last && { tax: last, folders: readJsonOr<Json>(path.join(out.dir, "profile.json"), {}).share_codes ?? [] }, { tax, folders, moved });
  const made = conversions(course, kept, mixed);
  const indexes = new Map(course.papers().map((p) => [p, readIndex(course, p)!] as const).filter(([, f]) => f));
  const exam = examMismatches(course, indexes);
  if (exam.length) throw new Error(`course.json's exam is not the newest paper's (its sections' marks): ${exam.join("; ")}`);
  const credited = credits(course, indexes), { ask, order } = commandWords(course.config.family);
  const booked = (paper: string) => (course.series(paper).answers ?? course.config.answers) === "booklet";   // (a series of its own:
                                                    // old and revised AH Biology's, answered in an answer book)
  const booklet = course.config.answer_booklet === "lined" ? { spaces: {}, per_mark: null }   // (lined paper: no space of its own)
    : course.config.answers === "booklet" || course.config.series.some((s) => s.answers === "booklet") ? readJson<Booklet>(path.join(course.dir, "answer_space.json")) : null;
  const index: Json[] = [], found: Parameters<typeof searchWords>[0][number][] = [], glyphs = new GlyphSheet(), lost: string[] = [];
  const marking = principleSets(course, indexes), harvest = new Map<string, Map<string, Kept>>(), graded = essays(course);
  const cacheFile = path.join(course.path.cache, "site-res.json"), cache = readJsonOr<Rendered>(cacheFile, {});
  let nameTable: NameTable | null = null;
  const chinese = /Mandarin|Cantonese/.test(course.config.subject);
  const names = () => (nameTable ??= buildNames(course));   // (the sheets' stamps and text: only a course with sheets)
  const supp = supplements(course, out, cache, kept, indexes, names);
  let figures = 0, unplaced = 0;
  const draw = (o: Json, of: string) => {            // (the figure files it draws: a principle's are its set's alone)
    for (const src of new Set(sources(o))) {
      const file = path.join(exp, src);
      if (fs.existsSync(file)) { out.write(src, fs.readFileSync(file)); figures++; } else lost.push(`${of}: ${src}`);
    }
  };
  for (const e of kept) {
    const dev = readJson<Json>(path.join(exp, "q", `${e.id}.json`)), labels = labelsOf(e);
    const at = indexes.get(e.paper.slice(0, -"_paper".length))?.questions.find((x) => x.part === e.part && x.q === e.q);
    const hasGrid = dev.space_style?.k === "grid" || (dev.parts as Json[] | undefined)?.some((p) => p.space_style?.k === "grid");
    const q = siteQuestion(e, labels, dev, ask, order, booked(e.paper) && !hasGrid ? booklet : null, course.config.formulas !== false, !!at?.alternatives);
    for (const x of at?.sources ?? []) if (x.part && q.pieces[`source:${x.n}`]) q.pieces[`source:${x.n}`].part = x.part;   // (the part
                                                    // naming it: the site places it there)
    if (at?.answer_pages) q.answer_pages = at.answer_pages;   // (its answer pages after the paper's questions: the site draws them)
    if (at?.lines?.length) { const got = lineBoxes(at.lines, q, supp.pages.get(e.paper)); q.lines = got.lines; unplaced += got.unplaced; }
    linkPrinciples(q, e.paper.slice(0, -"_paper".length), marking, harvest);   // (its marking principles: its course
                                                    // revision's set, kept once in principles.json)
    const section = sectionOf(course, e, labels.unit, at);
    const { criteria, pegs, units } = graded.of(e.paper, q, section) ?? {};
    Object.assign(q, criteria && { criteria }, pegs && { pegs }, units && { units });
    await givenMaths(q);
    const cs = credited.get(e.id);
    if (cs?.length) q.credits = cs; else delete q.credits;
    for (const m of Object.values((q.maths ?? {}) as Record<string, { svg: string }>)) m.svg = glyphs.use(m.svg);
    out.write(`q/${e.id}.json`, canonical(q) + "\n");
    draw(q, e.id);
    index.push(indexEntry(e, q, section));
    found.push({ id: e.id, paper: e.paper, pieces: pieceWords(q, chinese && at ? drawnWords(course, e.paper, at, names()) : undefined) });
  }
  const sets = principlesFile(marking, harvest);
  draw({ sets }, "principles.json");
  if (lost.length) throw new Error(`${lost.length} files the questions draw are not in the development export: ${lost.slice(0, 5).join("; ")}`);
  if (graded.unused().length) throw new Error(`course.json essays ${graded.unused().join(", ")} take no question`);
  if (unplaced) throw new Error(`${unplaced} line references are not on their question's extract or sheet`);
  kept.forEach((e, i) => {                            // (its supplementary sheets, and their words found by search)
    const s = supp.found.get(e.paper)?.get(`${e.part}_${e.q}`) ?? supp.found.get(e.paper)?.get(`_${e.q}`);
    if (!s?.length) return;
    index[i]!.supp = s;
    const sheets = indexes.get(e.paper.slice(0, -"_paper".length))?.supplements ?? [];
    found[i]!.sheets = sheets.filter((x) => s.includes(x.n)).map((x) => ({ n: x.n, words: sheetWords(x.text) }));
  });
  if (sets.length) out.write("principles.json", JSON.stringify({ sets }, null, 1) + "\n");
  out.write("index.json", canonical(index) + "\n");
  const { words, shared } = searchWords(found);
  out.write("search.json", canonical(words) + "\n");
  if (shared) out.write("search_texts.json", canonical(shared) + "\n");
  const codes = new Set(Object.values(tax.formulas).flat());
  out.write("taxonomy.json", JSON.stringify({ ...tax, ...(Object.keys(moved).length ? { moved } : {}), relationships: await relationships(course, codes, glyphs) }, null, 1) + "\n");
  if (glyphs.size) out.write("glyphs.svg", glyphs.text());   // (after the relationships: their glyphs too)
  const res = sheets(course, out, cache, names);
  out.write("profile.json", JSON.stringify(profile(course, res), null, 1) + "\n");
  writeIfChanged(cacheFile, JSON.stringify(cache) + "\n");
  const removed = out.prune();
  const listed = readJsonOr<Json[]>(path.join(SITE_DATA, "courses.json"), []).filter((c) => c.id !== courseId);
  const unlabelled = index.filter((x) => x.unit === null).length;
  if (unlabelled) console.log(`${unlabelled} questions not classified yet`);
  listed.push({ id: courseId, name: course.config.name, level: course.config.level, subject: course.config.subject });
  const lv = (c: Json) => { const i = LEVELS.indexOf(c.level); return i < 0 ? LEVELS.length : i; };
  listed.sort((a, b) => lv(a) - lv(b) || (a.subject < b.subject ? -1 : a.subject > b.subject ? 1 : 0));
  writeIfChanged(path.join(SITE_DATA, "courses.json"), JSON.stringify(listed, null, 1) + "\n");
  const manifest = readJsonOr<Json>(path.join(SITE_DATA, "manifest.json"), {});
  writeIfChanged(path.join(SITE_DATA, "manifest.json"), canonical({ ...manifest, [courseId]: made }, { indent: 1 }) + "\n");
  return `${courseId}: ${kept.length} questions (${course.merged().size} identical copies merged), ${figures} figure files, ` +
    `sheets ${res.join(", ") || "none"}; ${out.changed} files written, ${removed} removed`;
}
