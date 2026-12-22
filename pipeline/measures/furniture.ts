// Page furniture (docs/converter/1_reading.md, "Furniture"): what a page prints
// that is no content, with its reason, and the question totals beside the marks column.
//   furniture(doc, profile) -> { pages: FurniturePage[], totals: Total[] }
// Furniture: barcodes, the footer (page numbers, "[Turn over", paper codes), a paper's acknowledgements, header words
// in header places (a paper's "MARKS", the margin note, a marking table's column titles with their second lines and
// the shading and rules of their header), the sciences' "Space for working and answer", text in a face the site has
// nothing like where course.json's unknown_faces is "drawn" (a display face; a sans face that is neither the
// document's body nor Trebuchet MS, which sqa-font draws: Computing Science's mock pages in Calibri or Arial, a
// logo in Arial Black, a poster in Helvetica Neue; Trebuchet's Black, a weight sqa-font has not: its mock-ups'
// prices, buttons and logos; text its clip cuts, a list box's last item half shown), on a paper a glyph no name reads
// (drawn as printed), the vocabulary's fixed phrases
// (with the lines they run on to), a section's heading with the bold instructions under it, a paper's rule between
// its two columns, text and drawings repeated at the same place on three or more pages (never a scheme's table under
// its header), hidden text (white on no fill; under a later opaque picture or paint-out), and the totals. The first reason that fits a row wins, in the order above; a later
// pass's reason replaces an earlier one.

import { isSpace, RTL, strip } from "../core/chars.ts";
import { boxOf, roundEven, type Box } from "../core/geom.ts";
import { compact, vocabulary } from "../core/vocabulary.ts";
import type { DocModel, PageModel } from "../pdf/page.ts";
import { DrawKind } from "../pdf/paths.ts";
import { APART, textOf, wordsOf } from "../text/rows.ts";
import { BANDS, count, crossed, drawKey, emptyHead, footerLine, Furn, inBands, REPEATS, stem, titled, type Counts, type DocCtx, type FurniturePage, type Row, type Seg, type Total } from "./furn.ts";
import { boxSide, continuedRules, drawingsOf, revisionBars } from "./furndrawings.ts";
import { drawnFaces, glyphReasons, hidden, struckMarks } from "./furnglyphs.ts";
import { headerBands, headingsOver, keepRubricHeaders, THIN, underHeads, underTitles } from "./furnheaders.ts";
import type { Profile } from "./profile.ts";

/** a row split where its words are far apart, APART em as the lines split it (text set apart on one baseline is not one
 *  phrase), but by the gap between its words: a run of typed spaces parts two phrases here, never a line */
function segments(pg: PageModel, row: ArrayLike<number>): number[][] {
  const out: number[][] = [];
  let cur: number[] = [], prev: number | null = null;
  for (const w of wordsOf(pg, row)) {
    const b = boxOf(pg.glyphs.box, w);
    if (cur.length && prev !== null && b[0] - prev > APART * pg.glyphs.size[w[0]!]!) { out.push(cur); cur = []; }
    cur.push(...w); prev = b[2];
  }
  if (cur.length) out.push(cur);
  return out.filter((s) => strip(textOf(pg, s)));
}

/** an upright rule in a page's middle third, a sixth of its height or more, that no level rule crosses between its
 *  ends (a table's would be), by its place across the page (the rule between two columns), else null */
function columnKey(pg: PageModel, d: number): number | null {
  const ds = pg.drawings, r = ds.box.subarray(4 * d, 4 * d + 4), x = (r[0]! + r[2]!) / 2;
  if (ds.kind[d] !== DrawKind.V || r[3]! - r[1]! < pg.h / 6 || !(pg.w / 3 <= x && x <= 2 * pg.w / 3) || crossed(pg, d)) return null;
  return roundEven(x);
}

/** a long upright rule in the side margin by its place across the page (old Higher Chemistry's marks column), else null */
function marginKey(pg: PageModel, d: number): string | null {
  const ds = pg.drawings, r = ds.box.subarray(4 * d, 4 * d + 4);
  if (ds.kind[d] === DrawKind.V && r[3]! - r[1]! >= 0.5 * pg.h && (r[2]! < pg.w * BANDS[2] || r[0]! > pg.w * BANDS[3]) && !boxSide(pg, d)) return `${roundEven(r[0]!)},${roundEven(r[2]!)}`;
  return null;
}

const RTL_SIGN = /[\p{scx=Arabic}\p{scx=Hebrew}\uFFFD]/u;   // (a font's marks, signs and unnamed ligatures with its letters)

/** a font that prints a right-to-left letter on the page: its letters, marks, signs and unnamed ligatures drawn as
 *  printed, since the page holds them in the order they print and the site sets text left to right only (Higher Urdu's;
 *  by font, as a Nastaliq word's glyphs step down off any one line). Never a sign in another font: an old Windows font's
 *  minus read as the Hebrew maqaf, Higher Chemistry 2012's "OH־" */
function rightToLeft(pg: PageModel, mark: Uint8Array): void {
  const g = pg.glyphs, fonts = new Set<number>();
  for (let k = 0; k < g.n; k++) if (/\p{L}/u.test(g.c[k]!) && RTL.test(g.c[k]!)) fonts.add(g.font[k]!);
  if (fonts.size) for (let k = 0; k < g.n; k++) if (!mark[k] && fonts.has(g.font[k]!) && RTL_SIGN.test(g.c[k]!)) mark[k] = Furn.DRAWN_TEXT;
}

const CJK = /[\p{sc=Han}\p{sc=Hiragana}\p{sc=Katakana}\p{sc=Hangul}]/u;
const CJK_SIGN = /[\p{sc=Han}\p{sc=Hiragana}\p{sc=Katakana}\p{sc=Hangul}\u3000-\u303F\u3099-\u30FF\uFF00-\uFFEF\uFFFD]/u;

// sqa-font has no CJK glyphs and falls back to its missing-glyph width, stretching justified lines and overlapping
// trailing text (such as Higher Cantonese 2022–2024 MS). Keep inline punctuation (such as KaiTi's ". . .") with it
// when the font sets no Latin letters on the page.
function drawnCjk(pg: PageModel, mark: Uint8Array): void {
  const g = pg.glyphs, cjk = new Set<number>(), latin = new Set<number>();
  for (let k = 0; k < g.n; k++) {
    const ch = g.c[k]!;
    if (CJK.test(ch)) cjk.add(g.font[k]!);
    else if (/[A-Za-z]/.test(ch)) latin.add(g.font[k]!);
  }
  if (!cjk.size) return;
  for (let k = 0; k < g.n; k++) {
    const f = g.font[k]!, ch = g.c[k]!;
    if (!mark[k] && cjk.has(f) && !isSpace(ch) && (!latin.has(f) || CJK_SIGN.test(ch))) mark[k] = Furn.DRAWN_TEXT;
  }
}

export function furniture(doc: DocModel, prof: Profile): { pages: FurniturePage[]; totals: Total[]; footer: Float64Array; numbers: Float64Array } {
  const v = vocabulary(doc.course), paper = doc.course.parse(doc.source).kind === "paper", { letter, roman, capital, subroman } = v.labels;
  const f: DocCtx = { doc, prof, v, paper, columns: paper && doc.course.series(doc.source).layout !== "current",
    drawn: doc.course.config.unknown_faces === "drawn", body: prof.body.font ? stem(prof.body.font) : null,
    margin: new Set(v.margin.flatMap((m) => m.toLowerCase().split(/\s+/))),
    labelish: new RegExp(`^(\\p{Nd}{1,2}\\.?|\\((?:${letter}|${roman}|${capital}|${subroman})\\)|${letter}|${roman})$`, "u"),
    cellLabel: new RegExp(`^(\\p{Nd}{1,2}\\.?|\\((?:${letter}|${roman}|${capital}|${subroman})\\)|${letter}|${roman}|${capital})$`, "u") };
  const n = counted(f), pages: FurniturePage[] = [], found: { page: number; ids: number[]; value: number }[] = [], footer = new Float64Array(doc.pages);
  const numbers = pageNumbers(doc);
  for (let p = 0; p < doc.pages; p++) {
    const pg = doc.page(p), g = pg.glyphs, ds = pg.drawings, page = n.info[p]!, dmark = new Uint8Array(ds.n);
    const num = numbers.get(p);
    const { mark, headerRows, later, under, continued, marginHead } = glyphReasons(f, n, p, (footer[p] = Math.min(footerLine(pg, v), num ? num.top - 4 : Infinity)), found);
    if (num) for (const k of num.ids) if (!mark[k]) mark[k] = Furn.FOOTER;
    hidden(doc, pg, mark, dmark);
    struckMarks(pg, mark);
    if (paper && f.drawn) drawnFaces(f, pg, mark);
    if (paper) for (let k = 0; k < g.n; k++) if (!mark[k] && g.c[k] === "\uFFFD") mark[k] = Furn.DRAWN_TEXT;   // (a glyph no name reads:
                                                                     //  drawn as printed, never set "�": old Higher Biology 2013's Wingdings arrows)
    rightToLeft(pg, mark);
    drawnCjk(pg, mark);
    if (g.sheared) for (let k = 0; k < g.n; k++) if (!mark[k] && g.sheared[k] && !isSpace(g.c[k]!)) mark[k] = Furn.DRAWN_TEXT;   // (lettering sheared onto a face drawn
                                                                     //  in perspective: drawn as printed, the site's text turns but never shears)
    const shades: Box[] = [], pieces: Box[] = [], frames: Box[] = [];
    for (let d = 0; d < ds.n; d++) {
      const r: Box = [ds.box[4 * d]!, ds.box[4 * d + 1]!, ds.box[4 * d + 2]!, ds.box[4 * d + 3]!];
      if (ds.fill[d] !== -1 && ds.fill[d] !== 0xFFFFFF) shades.push(r);
      if (r[3] - r[1] <= THIN) pieces.push(r);
      else if (ds.kind[d] === DrawKind.SHAPE) frames.push(r);   // (a drawn box)
    }
    if (!paper) underHeads(pg, mark, headerRows, shades, page.rows.map((r) => r.box), pieces, frames);
    if (!paper) keepRubricHeaders(pg, mark, headerRows, page.segs, shades, page.rows.map((r) => r.box), pieces, frames);
    const bands = headerBands(headerRows.map((r) => boxOf(g.box, r)), shades, page.rows.map((r) => r.box), pieces, frames);
    if (!paper) { headingsOver(pg, mark, bands, page.segs, v); underTitles(mark, bands, page.segs, shades); }
    for (const row of later) {                     // (a title's second line, in a header band)
      const b = boxOf(g.box, row);
      if (bands.some(([y0, y1]) => y0 <= b[1] && b[3] <= y1)) for (const k of row) mark[k] = Furn.HEADER;
    }
    // (a scheme's header line no title, in a band over the rule closing it and right under a line of the header, a
    //  line's gap at most: a title set over two lines, its second words no title, AH Classical Studies' "Source
    //  evaluation | mark" under "Question type — | Max"; never the first row under that rule, N5 Chemistry 2014 MS
    //  Q11's, the band grown over it, nor a line further down a band, AH Physics 2018 MS Q2's "NOT A STANDARD 'SHOW'")
    const heads = [...headerRows, ...later].filter((r) => mark[r[0]!] === Furn.HEADER).map((r) => boxOf(g.box, r));
    for (const row of [...under].sort((a, b) => g.box[4 * a[0]! + 1]! - g.box[4 * b[0]! + 1]!)) {
      const b = boxOf(g.box, row);
      if (!bands.some(([y0, , , , foot]) => y0 <= b[1] && b[3] <= foot + 0.5) || !heads.some((h) => h[3] <= b[1] + 0.5 && b[1] - h[3] <= b[3] - b[1])) continue;
      for (const k of row) mark[k] = Furn.HEADER;
      heads.push(b);
    }
    if (!paper) repeatedMarks(pg, mark, page.segs, continued);
    const content = page.rows.filter((r) => r.ids.some((k) => !mark[k] && !isSpace(g.c[k]!))).map((r) => r.box);
    drawingsOf(pg, dmark, bands, paper, f.columns, page, n.seenDraw, n.heads >= REPEATS ? page.head : null, n.seenMargin, n.seenColumn, content, footer[p]!, marginHead);
    const lines = continued.map((row) => continuedRules(pg, mark, dmark, row)).filter((b): b is [number, number] => b !== null);
    if (!paper) revisionBars(pg, dmark);
    pages.push({ glyph: mark, drawing: dmark, bands: Float64Array.from(bands.flatMap(([y0, y1]) => [y0, y1])), continued: Float64Array.from(lines.flat()) });
  }
  const totals = found.filter((t) => t.ids.every((k) => pages[t.page]!.glyph[k] === Furn.TOTAL))   // (still totals)
    .map((t) => ({ page: t.page, value: t.value, box: boxOf(doc.page(t.page).glyphs.box, t.ids) }));
  return { pages, totals, footer, numbers: Float64Array.from({ length: doc.pages }, (_, p) => numbers.get(p)?.top ?? NaN) };
}

/** a page's number printed alone, no "page" with it: one to three digits alone on a row in the page's foot, at one place
 *  on REPEATS pages or more, counting up with them (old Higher Mathematics 2007 MS's "16": no footer found, its marking
 *  blocks ran to 97% of the page round it) -> page: its glyphs and top, the footer's */
function pageNumbers(doc: DocModel): Map<number, { ids: number[]; top: number }> {
  const seen = new Map<string, { p: number; ids: number[]; top: number }[]>();
  for (let p = 0; p < doc.pages; p++) {
    const pg = doc.page(p), rows = pg.rows();
    for (let r = 0; r < rows.n; r++) {
      const ws = wordsOf(pg, rows.order.subarray(rows.start[r]!, rows.start[r + 1]!)).filter((w) => strip(textOf(pg, w)));
      if (ws.length !== 1) continue;
      const t = strip(textOf(pg, ws[0]!)), b = boxOf(pg.glyphs.box, ws[0]!);
      if (!/^\d{1,3}$/.test(t) || b[1] < pg.h * PAGE_FOOT) continue;
      const key = `${Math.round((b[0] + b[2]) / 2 / NUMBER_AT)}:${Math.round(b[1] / NUMBER_AT)}:${Number(t) - p}`;   // (its place, and its page's)
      (seen.get(key) ?? seen.set(key, []).get(key)!).push({ p, ids: ws[0]!, top: b[1] });
    }
  }
  const out = new Map<number, { ids: number[]; top: number }>();
  for (const hits of seen.values()) if (hits.length >= REPEATS) for (const h of hits) out.set(h.p, { ids: h.ids, top: h.top });
  return out;
}
const PAGE_FOOT = 0.88, NUMBER_AT = 3;   // of the page's height: its foot; pt: one place

const MARK_TITLE = /^marks?$/, LONE_MARK = /^\(?\p{Nd}{1,2}\)?$/u;
/** a continued row's mark printed again: a lone number right of it on its row, under the header's "mark" title (its
 *  word's span, an em either side), furniture with the row, which takes it in (N5 Applications 2025 MS's "7. | (b) |
 *  Continued | 2"); the header's titles are all marked by now, a second line's ("mark" under "Max") too */
function repeatedMarks(pg: PageModel, mark: Uint8Array, segs: readonly Seg[], continued: Box[]): void {
  const g = pg.glyphs, titles = segs.flatMap((s) => s.words).filter((w) => (mark[w[0]!] === Furn.HEADER || mark[w[0]!] === Furn.REPEATED)
    && MARK_TITLE.test(strip(textOf(pg, w)).toLowerCase())).map((w) => boxOf(g.box, w));
  if (!titles.length) return;
  continued.forEach((row, i) => {
    for (const s of segs) {
      const b = s.box, sz = g.size[s.ids[0]!]!, cx = (b[0] + b[2]) / 2;
      if (s.ids.some((k) => mark[k]) || b[0] < row[2] || Math.min(b[3], row[3]) - Math.max(b[1], row[1]) < 0.5 * Math.min(b[3] - b[1], row[3] - row[1])
        || !LONE_MARK.test(strip(s.t)) || !titles.some((t) => t[0] - sz <= cx && cx <= t[2] + sz)) continue;
      for (const k of s.ids) mark[k] = Furn.CONTINUED;
      continued[i] = [Math.min(row[0], b[0]), Math.min(row[1], b[1]), Math.max(row[2], b[2]), Math.max(row[3], b[3])];
    }
  });
}

/** the counting passes over every page: each row's and segment's text, box and words once, and the places of rows,
 *  top rows, body rows and drawings (a margin's and a column's rules on a paper) counted page by page */
function counted(f: DocCtx): Counts {
  const { doc, paper, v } = f;
  const n: Counts = { seenRows: new Map(), seenDraw: new Map(), seenTop: new Map(), seenBody: new Map(), seenMargin: new Map(), seenColumn: new Map(), info: [], known: new Set(), heads: 0 };
  let minW = Infinity, maxW = 0, minH = Infinity, maxH = 0;   // (a drawing's key is asked for only in the bands; a box
  for (let p = 0; p < doc.pages; p++) {                       // with the same key lies within a point of it, so only
    const pg = doc.page(p);                                   // drawings within a point of any page size's bands count)
    minW = Math.min(minW, pg.w); maxW = Math.max(maxW, pg.w); minH = Math.min(minH, pg.h); maxH = Math.max(maxH, pg.h);
  }
  const anyBands = (b: ArrayLike<number>) => b[3]! < maxH * BANDS[0] + 1 || b[1]! > minH * BANDS[1] - 1 || b[2]! < maxW * BANDS[2] + 1
    || b[0]! > minW * BANDS[3] - 1;
  for (let p = 0; p < doc.pages; p++) {
    const pg = doc.page(p), rows = pg.rows(), rs: Row[] = [], segs: Seg[] = [];
    const rowKeys = new Set<string>(), tops = new Set<string>(), body = new Set<string>();
    for (let r = 0; r < rows.n; r++) {
      const ids = [...rows.order.subarray(rows.start[r]!, rows.start[r + 1]!)], text = textOf(pg, ids);
      if (!strip(text)) continue;
      const box = boxOf(pg.glyphs.box, ids);
      rs.push({ ids, box });
      rowKeys.add(`${strip(text)}\u0000${roundEven(box[0])}\u0000${roundEven(box[1])}`);   // (whole rows: a segment is repeated
      if (box[1] < BANDS[0] * pg.h) tops.add(compact(text));                           // furniture only when it is all of
      if (!inBands(box, pg)) body.add(compact(text));                                   // its row)
      const ss = segments(pg, ids).map((sids) => {   // (each row's segments, whether a run of column titles, and whether
        const t = strip(textOf(pg, sids)), sbox = boxOf(pg.glyphs.box, sids), words = wordsOf(pg, sids);   // others stand beside it)
        return { ids: sids, t, c: compact(t), box: sbox, words, key: `${t}\u0000${roundEven(sbox[0])}\u0000${roundEven(sbox[1])}`,
          titles: titled(pg, words, paper, v), beside: false, labels: false };
      });
      const named = ss.filter((x) => x.titles), beside = named.length >= 2, labels = beside && named.every((x) => x.words.length === 1 && x.c === named[0]!.c);
      for (const x of ss) {
        x.beside = beside;
        x.labels = labels;
        segs.push(x);
        if (x.titles && (beside || x.box[1] < BANDS[0] * pg.h)) n.known.add(x.c);
      }
    }
    count(n.seenRows, rowKeys); count(n.seenTop, tops); count(n.seenBody, body);
    const ds = pg.drawings, draw: string[] = [], mk: (string | null)[] = [], ck: (number | null)[] = [];
    const head = paper ? null : emptyHead(pg);
    if (head) n.heads++;
    for (let d = 0; d < ds.n; d++) {
      draw.push(anyBands(ds.box.subarray(4 * d, 4 * d + 4)) ? drawKey(pg, d) : "");
      if (paper) { mk.push(marginKey(pg, d)); ck.push(columnKey(pg, d)); }
    }
    count(n.seenDraw, new Set(draw.filter((k) => k)));
    if (paper) {
      count(n.seenMargin, new Set(mk.filter((k) => k !== null)));   // (a question paper's: a scheme's table borders are content)
      count(n.seenColumn, new Set(ck.filter((k) => k !== null)));
    }
    n.info.push({ rows: rs, segs, draw, margin: mk, column: ck, head });
  }
  return n;
}
