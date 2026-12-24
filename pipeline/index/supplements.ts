// A paper's supplementary sheets (docs/converter/2_index.md, "Supplementary sheets"): Graphic
// Communication prints its colour layouts, renders and larger drawings on sheets apart from the question paper; each
// sheet's pages, how they are turned, the questions it serves and its words for search.
//   mentioned(ix, questions) -> each question's sheets named (its words: "supplementary sheets 2 and 3"; null unnumbered)
//   wholePaper(ix, supp, questions, asked, starts): a booklet its cover gives a whole paper, or a case study the sections
//     reading it, named by each of their questions
//   readSupplements(supp, furniture, asked) -> Sheet[] (furniture: the supplement's own, per page; asked: mentioned's)
//   missingSheets(asked, sheets) -> each question's sheets named that the paper lacks (the index records them)
// A sheet's heading ("Supplementary sheet 1 for use with question 1 (a) (i), (ii) and (iv)") gives its number, title
// and the parts it serves; a question's own words name more ("Refer to supplementary sheet 2"). The cover, blank pages
// and the acknowledgements are no sheet's; a page without a heading is the sheet's before it, and so is one repeating
// its heading or "(continued)". A paper whose sheets print no headings at all (AH 2016) has one sheet, for the
// questions naming one.

import type { Box } from "../core/geom.ts";
import { roundEven } from "../core/geom.ts";
import type { FurniturePage } from "../measures/furn.ts";
import type { DocModel, PageModel } from "../pdf/page.ts";
import { Item } from "../pdf/paths.ts";
import { Picture } from "../pdf/trace.ts";
import { vocabulary } from "../core/vocabulary.ts";
import { wordsIn, type IxDoc } from "./doc.ts";
import { LETTERS, ROMANS } from "./labels.ts";
import { inMarksColumn, marksColumn } from "./marks.ts";
import type { Credit } from "./credits.ts";
import { covers, headings, paperOf, type SectionStart } from "./headings.ts";
import type { Question } from "./questions.ts";

interface SheetPage { page: number; turn: number; head?: Box }
interface SheetFor { part?: number; q: number; parts: string[] }   // (part: in a paper of more than one part, the
                                                                           //  question naming it: AH Biology's Section 2 Q1)
export interface Sheet { n: string; title: string; pages: SheetPage[]; for: SheetFor[]; spread: boolean; text: string; credits?: Credit[] }   // (credits:
                                                    // those its booklet's acknowledgements give the sheet or its sources, credits.ts)

const HEADING = /^\s*(?:supplementary\s+sheets?|worksheet\s+for\s+questions?|image\s+for\s+use\s+with\s+questions?)\b/i;   // (AH Engineering
                                                    // Science's worksheets; Higher Photography's photographs)
const BOOKLET = /\b(?:Paper\s+(\d)\s*[—–-]\s*)?Supplementary\s+source\s+booklet\b/i;   // (Environmental Science's: "Paper 1 —" the whole paper's)
const CASE_STUDY = /^\s*Case\s+Study\s*$/im, READ_STUDY = /\binformation\s+in\s+the\s+case\s+study\b/i;   // (a booklet titled so, for the sections
                                                    // whose rubric says to read it: AH Business Management's Section 1)
const TEXT = /(\p{Lu}[\p{L},' ]+?)\s*[—–-]\s*Text\b/u;   // (a booklet of passages, titled as its paper's cover is: Higher English's
                                                    // "Reading for Understanding, Analysis and Evaluation — Text")
const PRESCRIBED = /\bPrescribed\s+Text\b/i, TEXT_SECTION = /^(?:Text\s+)?Section\s+(\p{Nd}+)\s*:\s*(.+)$/iu;   // (a booklet of set texts, a
                                                    // sheet each of its sections, for the paper's section of that text: Latin's
                                                    // "Text Section 1: The Poems of Catullus", for "SECTION 1 — CATULLUS")
const ACK = /acknowledge?ments?\b/i;
const CONTENTS = /\bset\s+of\s+(?:\S+\s+)?documents\s*:/i, ENTRY = /^\s*(\d+)\.\s+(\S.*?)\s*$/;   // (a pre-release booklet's cover lists its
                                                    // documents, "1. Deductions from salaries": Higher Applications of Mathematics)
const PRE_RELEASE = /\brefer\s+to\s+the\s+information\s+on\s+((?:[‘'][^’']+[’']\s*(?:,|and)?\s*)+)given\s+in\s+the\s+pre.release/gi;
const NUMBER = /^\s*supplementary\s+sheets?\s+(\d+[a-z]?)\b/i;
const FOR = /for\s+(?:use\s+with\s+)?questions?\s+(.+)$/i;
export const SPACES = /[  -​ ]/g;
export const EDGE = 0.015;          // of the page's width: ink in this strip at a page's inner edge runs on across the fold
export const CROSSING = 5;          // drawings across a page's inner edge, and across the next page's, that make a spread
export const OVER = 5.0;            // pt: how far an item runs both sides of the edge to cross it
const STRIP_ROW = 2.0;              // pt: the strip's rows (36 dpi)

/** a page's lines: text (spaces normalised, trimmed) and box, in line order */
function lines(pg: PageModel): { text: string; box: Box }[] {
  const ls = pg.lines(), g = pg.glyphs, out: { text: string; box: Box }[] = [];
  for (let l = 0; l < ls.n; l++) {
    let text = "", x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    for (let i = ls.start[l]!; i < ls.start[l + 1]!; i++) {
      const k = ls.order[i]!;
      text += ls.c.get(k) ?? g.c[k]!;
      x0 = Math.min(x0, g.box[4 * k]!); y0 = Math.min(y0, g.box[4 * k + 1]!); x1 = Math.max(x1, g.box[4 * k + 2]!); y1 = Math.max(y1, g.box[4 * k + 3]!);
    }
    text = text.replace(SPACES, " ").trim();
    if (text) out.push({ text, box: [x0, y0, x1, y1] });
  }
  return out;
}

/** the page's text in paint order (MuPDF's plain text: a cover's "N5" and paper code are set over one baseline, which
 *  a row interleaves), a line where the baseline moves */
export function paintText(pg: PageModel): string {
  const g = pg.glyphs;
  let t = "";
  for (let k = 0; k < g.n; k++) t += (k && Math.abs(g.y[k]! - g.y[k - 1]!) > 1 ? "\n" : "") + g.c[k]!;
  return t.replace(SPACES, " ");
}

/** the degrees clockwise a page is turned to be read: its own letters' direction (furniture left out), most of them
 *  (90: they run up the page, a landscape drawing on a portrait page; 270: down it) */
export function turn(doc: DocModel, pg: PageModel, fu: FurniturePage): number {
  const count = new Map<string, number>(), g = pg.glyphs;
  let n = 0;
  for (let k = 0; k < g.n; k++) {
    if (fu.glyph[k]) continue;                       // (the copy's stamp and the page's footer, upright on a turned page: AH GC
    n++;                                             //  2016's sheet 1, its own text running up the page, outvoted by them)
    const d = g.dir[k]!, key = `${Math.round(doc.dirs[2 * d]!)},${Math.round(doc.dirs[2 * d + 1]!)}`;
    count.set(key, (count.get(key) ?? 0) + 1);
  }
  if (!count.size) return 0;
  let best = "", most = -1;
  for (const [k, n] of count) if (n > most) { best = k; most = n; }
  return most > 0.5 * n ? ({ "0,-1": 90, "0,1": 270, "-1,0": 180 } as Record<string, number>)[best] ?? 0 : 0;
}

/** "cover", "blank", "acknowledgements", or null for a sheet's page */
function kind(pg: PageModel, text: string, blank: RegExp): string | null {
  if (pg.index === 0 && /X\d{3}\/\d\d\/11/.test(text)) return "cover";
  if (blank.test(text) || text.includes("DO NOT WRITE ON THIS PAGE") || (!text.trim() && !pg.pictures.n && !pg.drawings.n)) return "blank";
  if (ACK.test(text.slice(0, 300)) || /^\s*Acknowledge?ment of copyright/i.test(text)) return "acknowledgements";
  return null;
}

/** the questions and parts a heading's "for use with question …" names: "1 (a) (i), (ii) and (iv)" -> [1, [a.i, a.ii,
 *  a.iv]]; "3 (b) and 3 (d)"; ranges "1 (a) to 1 (d)", "1 (a) to (f)", "6 (f)–(j)", "3 (f) (i) to (v)"; "2" (the whole
 *  question). A part named with its sub-parts: those */
export function refs(text: string): [number, string[]][] {
  const m = FOR.exec(text);
  if (!m) return [];
  const tail = m[1]!.replace(/[–—]/g, " to ").replace(/[. ]+$/, "");
  const out = new Map<number, string[]>();
  let q: number | null = null, letter: string | null = null, prev: string | null = null, start: string | null = null;
  for (const [tok] of tail.matchAll(/\d+|\([a-z]+\)|\bto\b|\band\b|,/g)) {
    if (/^\d+$/.test(tok)) {
      if (!(start && Number(tok) === q)) {           // ("1 (a) to 1 (d)": the range's end in the same question)
        q = Number(tok); letter = null; prev = null; start = null;
        if (!out.has(q)) out.set(q, []);
      }
    } else if (q === null) continue;
    else if (tok === "to") start = prev;
    else if (tok === "and" || tok === ",") start = null;
    else {
      const lab = tok.slice(1, -1);                  // (letters run (a) to (h): "(i)" is always a sub-part)
      let label: string;
      if (LETTERS.includes(lab)) { letter = lab; label = lab; }
      else if (ROMANS.includes(lab)) label = letter ? `${letter}.${lab}` : lab;
      else continue;
      let run = [label];
      if (start) {                                   // a range: from the label before "to" to this one
        const a = start.split("."), b = label.split(".");
        if (a.length === 1 && b.length === 1) run = [...LETTERS.slice(LETTERS.indexOf(start), LETTERS.indexOf(label) + 1)];
        else if (a.length === 2 && b.length === 2 && a[0] === b[0]) run = ROMANS.slice(ROMANS.indexOf(a[1]!), ROMANS.indexOf(b[1]!) + 1).map((r) => `${a[0]}.${r}`);
      }
      const ps = out.get(q)!;
      for (const x of run) if (!ps.includes(x)) ps.push(x);
      prev = label; start = null;
    }
  }
  return [...out].map(([n, ps]) => [n, ps.filter((p) => !ps.some((o) => o.startsWith(p + ".")))]);
}

/** a drawing's box as its path runs, unclipped (PyMuPDF's rect) */
function pathBox(pg: PageModel, d: number): Box {
  const it = pg.drawings.items;
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (let i = it.start[d]!; i < it.start[d + 1]!; i++) {
    const n = it.kind[i] === Item.L ? 2 : 4;
    for (let j = 0; j < n; j++) {
      const x = it.xy[8 * i + 2 * j]!, y = it.xy[8 * i + 2 * j + 1]!;
      x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y);
    }
  }
  return [x0, y0, x1, y1];
}

/** which of the page's strip rows (STRIP_ROW pt each) at its left or right edge hold ink: glyphs, drawings and
 *  pictures darker than a pale tint (any of grey under 240: a plan's pale greens count) */
function edgeInk(pg: PageModel, right: boolean): boolean[] {
  const W = pg.w, x0 = right ? W - W * EDGE : 0, x1 = x0 + W * EDGE, rows = new Array<boolean>(Math.ceil(pg.h / STRIP_ROW)).fill(false);
  const dark = (c: number) => c !== -1 && 0.299 * (c >> 16 & 255) + 0.587 * (c >> 8 & 255) + 0.114 * (c & 255) < 240;
  const mark = (b: ArrayLike<number>, i: number) => {
    if (b[4 * i]! >= x1 || b[4 * i + 2]! <= x0) return;
    for (let r = Math.max(0, Math.floor(b[4 * i + 1]! / STRIP_ROW)); r < Math.min(rows.length, Math.ceil(b[4 * i + 3]! / STRIP_ROW)); r++) rows[r] = true;
  };
  const g = pg.glyphs, ds = pg.drawings, pics = pg.pictures;
  for (let k = 0; k < g.n; k++) if (g.c[k]!.trim() && dark(g.color[k]!)) mark(g.ink, k);
  for (let d = 0; d < ds.n; d++) if (dark(ds.fill[d]!) || dark(ds.stroke[d]!)) mark(ds.box, d);
  for (let i = 0; i < pics.n; i++) mark(pics.box, i);
  return rows;
}

/** pages a and b make one picture across the fold: a picture, or a few drawings, across a's right edge and b's left
 *  (AH 2022's kayak, its lines across the fold; a site plan), or ink in the strip at a's right edge and at b's left at
 *  the same heights (Higher 2024's leaflet, each half placed on its own page) */
export function spread(pa: PageModel, pb: PageModel): boolean {
  const W = pa.w, across = (b: ArrayLike<number>, i: number, x: number) => b[4 * i]! < x - OVER && b[4 * i + 2]! > x + OVER;
  const images = (pg: PageModel, x: number) => Array.from({ length: pg.pictures.n }, (_, i) => i).some((i) => pg.pictures.kind[i]! <= Picture.IMAGE_MASK && across(pg.pictures.full, i, x));
  const crossing = (pg: PageModel, x: number) => Array.from({ length: pg.drawings.n }, (_, d) => d).filter((d) => across(pathBox(pg, d), 0, x)).length;
  if ((images(pa, W) && images(pb, 0)) || (crossing(pa, W) >= CROSSING && crossing(pb, 0) >= CROSSING)) return true;
  const ra = edgeInk(pa, true), lb = edgeInk(pb, false);
  let both = 0, sa = 0, sb = 0;
  for (let r = 0; r < ra.length; r++) { if (ra[r] && lb[r]) both++; if (ra[r]) sa++; if (lb[r]) sb++; }
  return both > 0.15 * ra.length && both > 0.5 * Math.max(1, Math.min(sa, sb));
}

/** the sheets each question's words name: "supplementary sheet 2", "sheets 2 and 3", "sheets 1 to 3", "sheets 4a and
 *  4b"; null for an unnumbered one. Its words leave out the marks column (AH 2026 Q2's "sheet 1," at a line's end,
 *  its mark 3 beside it, names no sheet 3) */
export function mentioned(ix: IxDoc, questions: readonly Question[]): Map<string, (string | null)[]> {
  const out = new Map<string, (string | null)[]>(), column = marksColumn(ix);
  for (const e of questions) {
    // (its lead's words too: N5 Environmental Science 2018's Section 2 introduction names the booklet)
    const text = [...e.regions, ...(e.sources ?? []).flatMap((x) => x.regions)].flatMap((r) => wordsIn(ix.page(r.page), r.rect).filter((w) => !(/^\p{Nd}/u.test(w.text) && inMarksColumn(r.page, w.box, column))))
      .map((w) => w.text).join(" ").replace(SPACES, " ");
    for (const m of text.matchAll(PRE_RELEASE)) {    // (a pre-release document, by its title)
      const key = `${e.part}_${e.q}`, list = out.get(key) ?? [];
      list.push(...[...m[1]!.matchAll(/[‘']([^’']+)[’']/g)].map((t) => `${TITLED}${t[1]!.trim()}`));
      out.set(key, list);
    }
    for (const m of text.matchAll(/supplementary\s+(?:source\s+booklet|sheets?)((?:\s*(?:\d+[a-z]?|,|and|to))*)/gi)) {
      const nums = [...m[1]!.matchAll(/\d+[a-z]?|to/g)].map((x) => x[0]), found: string[] = [];
      nums.forEach((t, k) => {
        if (t === "to" && found.length && k + 1 < nums.length && /^\d+$/.test(nums[k + 1]!) && /^\d+$/.test(found[found.length - 1]!)) {
          for (let n = Number(found[found.length - 1]) + 1; n < Number(nums[k + 1]); n++) found.push(String(n));
        } else if (t !== "to") found.push(t);
      });
      const key = `${e.part}_${e.q}`, list = out.get(key) ?? [];
      list.push(...(found.length ? found : [null]));
      out.set(key, list);
    }
  }
  return out;
}

const TITLED = "title:", SECTION_NAMED = "section:";
/** the image a question names on a sheet, printed here too: no sheet is wanted where its page shows it (Higher Photography 2021's resource paper) */
export const SHOWN_HERE = /\bthis\s+image\s+on\s+the\s+supplementary\s+sheet\b/i;

/** the sheet a question's name means: a number, or a document's title, its own or a heading inside it (2023's "Scottish
 *  Tax Bands 2022/23", in its "Deductions from salaries") */
function named(sheets: readonly Sheet[], n: string): Sheet | undefined {
  if (n.startsWith(SECTION_NAMED)) {               // (a paper's section heading: the sheet whose title holds its first word)
    const word = n.slice(SECTION_NAMED.length).split(/[^\p{L}]+/u).find((w) => w.length >= 4);
    return word ? sheets.find((s) => new RegExp(`\\b${word}\\b`, "iu").test(s.title)) : undefined;
  }
  if (!n.startsWith(TITLED)) return sheets.find((s) => s.n === n);
  const title = n.slice(TITLED.length).replace(SPACES, " ").toLowerCase();
  return sheets.find((s) => s.title.toLowerCase().endsWith(title)) ?? sheets.find((s) => s.text.toLowerCase().includes(title));
}

/** the documents a pre-release booklet's cover lists: {"1. Deductions from salaries": …} as printed, else none */
function documents(supp: DocModel): Set<string> {
  const ls = lines(supp.page(0)), at = ls.findIndex((l) => CONTENTS.test(l.text));
  return new Set(at < 0 ? [] : ls.slice(at + 1).map((l) => l.text).filter((t) => ENTRY.test(t)));
}

/** a turned page's lines in the order it reads upright (text running up the page: its bottom first) */
function uprightOrder(ls: { text: string; box: Box }[], t: number): { text: string; box: Box }[] {
  const key = (b: Box) => t === 90 ? [b[0], -b[3]] : t === 270 ? [-b[2], b[1]] : t === 180 ? [-b[3], -b[2]] : [b[1], b[0]];
  return [...ls].sort((a, b) => { const ka = key(a.box), kb = key(b.box); return ka[0]! - kb[0]! || ka[1]! - kb[1]!; });
}

/** a booklet whose cover gives it a whole paper ("Paper 1 — Supplementary source booklet", or the title of one paper's
 *  cover followed by "— Text") or the sections whose rubric says to read it (a "Case Study"): each of their questions
 *  names it, whatever its words say, since they work from it throughout (Higher Environmental Science, Higher English,
 *  AH Business Management) */
export function wholePaper(ix: IxDoc, supp: DocModel, questions: readonly Question[], asked: Map<string, (string | null)[]>, starts: readonly SectionStart[]): void {
  const cover = paintText(supp.page(0)), paper = BOOKLET.exec(cover)?.[1], flat = (s: string) => s.replace(/\s+/g, " ");
  const read = CASE_STUDY.test(cover) ? new Set(starts.filter((s) => READ_STUDY.test(s.rubric)).map((s) => s.n)) : new Set<number>();
  const words = TEXT.exec(flat(cover))?.[1]!.split(" ") ?? [], paperAt = paperOf(ix, questions);   // (the longest run of words
  let at: number | undefined;                       //  before it a paper's cover prints too: their order on a cover varies)
  for (let i = 0; at == null && i < words.length - 1; i++) at = covers(ix).find((p) => flat(ix.text(p)).includes(words.slice(i).join(" ")));
  const titled = at == null ? null : paperAt(at);
  if (PRESCRIBED.test(cover)) {                    // (a booklet of set texts: each question its section's text, named by its heading)
    const heads = headings(ix).filter((h) => h.kind === "section");
    for (const q of questions) {
      const h = heads.filter((h) => paperAt(h.page) === paperAt(q.page) && (h.page < q.page || (h.page === q.page && h.y <= q.box[1]))).at(-1);
      if (h) (asked.get(`${q.part}_${q.q}`) ?? asked.set(`${q.part}_${q.q}`, []).get(`${q.part}_${q.q}`)!).push(`${SECTION_NAMED}${h.title}`);
    }
  }
  for (const q of questions) {
    if (q.part !== Number(paper) && !(q.section != null && read.has(q.section)) && paperAt(q.page) !== titled) continue;
    (asked.get(`${q.part}_${q.q}`) ?? asked.set(`${q.part}_${q.q}`, []).get(`${q.part}_${q.q}`)!).push(null);
  }
}

/** an untitled sheet's title: its booklet's */
function bookletTitle(cover: string): string {
  return BOOKLET.test(cover) ? "Supplementary source booklet" : CASE_STUDY.test(cover) ? "Case study" : TEXT.test(cover.replace(/\s+/g, " ")) ? "Text" : "Supplementary sheet";
}

export function readSupplements(supp: DocModel, furniture: readonly FurniturePage[], asked: ReadonlyMap<string, readonly (string | null)[]>, parts = 1): Sheet[] {
  const sheets: Sheet[] = [], texts: string[][] = [], blank = new RegExp(vocabulary(supp.course).index.blank), docs = documents(supp);
  const prescribed = PRESCRIBED.test(paintText(supp.page(0)));
  for (let p = prescribed ? 1 : 0; p < supp.pages; p++) {
    const pg = supp.page(p), ls = lines(pg), text = ls.map((l) => l.text).join("\n"), k = kind(pg, paintText(pg), blank);
    if (k === "cover" || k === "blank") continue;
    const t = turn(supp, pg, furniture[p]!), ordered = uprightOrder(ls, t), ack = ordered.findIndex((l) => ACK.test(l.text));
    const heads = ordered.filter((l, i) => (HEADING.test(l.text) || docs.has(l.text) || (prescribed && TEXT_SECTION.test(l.text))) && (k !== "acknowledgements" || i < ack));
    if (prescribed && !heads.length && !sheets.length) continue;   // (its contents page, before the first text)   // (on an acknowledgements
    if (k === "acknowledgements" && !heads.length) continue;   // page, a heading read before its title: the sheet printed over its
                                                               // acknowledgements, AH GC 2021's sheet 4; after it, a credit line
                                                               // naming the sheet, Higher GC 2015's)
    if (!heads.length) {
      const last = sheets[sheets.length - 1];
      if (last) { last.pages.push({ page: p, turn: t }); texts[texts.length - 1]!.push(text); }
      else { sheets.push({ n: "1", title: bookletTitle(paintText(supp.page(0))), pages: [{ page: p, turn: t }], for: [], spread: false, text: "" }); texts.push([text]); }
      continue;
    }
    heads.forEach((head, i) => {                     // (two sheets printed on one page, each under its heading: AH 2024's 3
      const at: SheetPage = { page: p, turn: t, head: head.box.map((v) => roundEven(v, 2)) as unknown as Box }, last = sheets[sheets.length - 1];   // and 4)
      if (i === 0 && last && (/\(continued\)/i.test(head.text) || head.text === last.title)) { last.pages.push(at); texts[texts.length - 1]!.push(text); return; }
      const section = prescribed ? TEXT_SECTION.exec(head.text) : null, num = NUMBER.exec(head.text) ?? ENTRY.exec(head.text) ?? section;
      sheets.push({ n: num ? num[1]! : String(sheets.length + 1), title: section ? section[2]! : head.text, pages: [at], for: refs(head.text).map(([q, parts]) => ({ q, parts })), spread: false, text: "" });
      texts.push([text]);
    });
  }
  sheets.forEach((s, i) => {
    const p = s.pages.map((x) => x.page);
    s.spread = p.length === 2 && p[1] === p[0]! + 1 && spread(supp.page(p[0]!), supp.page(p[1]!));
    s.text = texts[i]!.join("\n").replace(/\s+/g, " ").trim();
  });
  const at = (key: string) => key.split("_").map(Number) as [number, number];
  for (const [key, ns] of [...asked].sort((a, b) => at(a[0])[0] - at(b[0])[0] || at(a[0])[1] - at(b[0])[1])) {
    const [part, q] = at(key), mine = (f: SheetFor) => f.q === q && (f.part === undefined || f.part === part);
    for (const n of ns) {                            // (an unnumbered one: the sheets for the question already, or the
      const targets = n === null                     //  paper's only sheet)
        ? (sheets.filter((s) => s.for.some(mine)).length ? sheets.filter((s) => s.for.some(mine)) : sheets.length === 1 ? sheets.slice(0, 1) : [])
        : [named(sheets, n)].filter((x): x is Sheet => !!x);
      for (const s of targets) if (!s.for.some(mine)) s.for.push({ ...(parts > 1 ? { part } : {}), q, parts: [] });
    }
  }
  for (const s of sheets) s.for.sort((a, b) => (a.part ?? 0) - (b.part ?? 0) || a.q - b.q);
  return sheets;
}

/** the sheets a question names that its paper lacks: a number no sheet has, or an unnumbered one ("?") with no sheet
 *  for it (AH Graphic Communication 2021 Q4's sheet 4, once lost whole) */
export function missingSheets(asked: ReadonlyMap<string, readonly (string | null)[]>, sheets: readonly Sheet[]): Map<string, string[]> {
  const out = new Map<string, string[]>();
  for (const [key, ns] of asked) for (const n of ns) {
    const [part, q] = key.split("_").map(Number);
    if (n?.startsWith(SECTION_NAMED)) continue;     // (a section no text serves: AH Latin's prose translation)
    if (n === null ? sheets.some((s) => s.for.some((f) => f.q === q && (f.part === undefined || f.part === part))) : named(sheets, n)) continue;
    const list = out.get(key) ?? out.set(key, []).get(key)!;
    if (!list.includes(n ?? "?")) list.push(n ?? "?");
  }
  return out;
}
