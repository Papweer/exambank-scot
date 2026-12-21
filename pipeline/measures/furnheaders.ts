// Furniture: a scheme's header bands, the rows under them and over them (docs/converter/1_reading.md, "Furniture").

import { boxOf, centreIn, type Box } from "../core/geom.ts";
import type { Vocabulary } from "../core/vocabulary.ts";
import type { PageModel } from "../pdf/page.ts";
import { BANDS, Furn, questionRow, RULE_EDGE, tabled, type Band, type Seg } from "./furn.ts";

/** a scheme's rows repeated at a page's top that stand under its marking table's header, within its width, or read as
 *  titles side by side under it, within one column's shading, are the table's (never furniture, as its drawings there are not:
 *  drawingsOf's `tables`): a table nested in a cell reprints its own titles on every page the cell runs on (N5 History's
 *  "Possible factors | Key points of knowledge …", 70 questions; N5 Art and Design's "Response | Mark | Reason": its title
 *  row and shading had gone with the page's header). The header's bands are its titles' alone here */
export function underHeads(pg: PageModel, mark: Uint8Array, headerRows: number[][], shades: Box[], texts: Box[], pieces: Box[], frames: Box[] = []): void {
  const g = pg.glyphs, bandsOf = (rows: number[][]) => headerBands(rows.map((r) => boxOf(g.box, r)), shades, texts, pieces, frames).filter((b) => b[0] < pg.h * BANDS[0]);
  const heads = bandsOf(headerRows.filter((r) => mark[r[0]!] === Furn.HEADER)), at = headerRows.map((r) => boxOf(g.box, r));
  const ours = headerRows.filter((row, i) => {
    const b = at[i]!, repeated = mark[row[0]!] === Furn.REPEATED;
    if (repeated) return heads.some(([, , x0, x1, foot]) => b[1] >= foot - RULE_EDGE && x0 <= b[0] && b[2] <= x1);
    if (mark[row[0]!] !== Furn.HEADER) return false;
    return bandsOf(headerRows.filter((_, k) => at[k]![1] < b[1] - HEIGHT)).some(([lo, , x0, x1, foot]) => b[1] >= foot - RULE_EDGE && shades.some((s) => s[3] - s[1] > THIN && lo <= s[1] && s[3] <= foot + RULE_EDGE
      && s[2] - s[0] < COLUMN * (x1 - x0) && s[0] <= b[0] && b[2] <= s[2]
      && at.some((o, k) => k !== i && Math.abs(o[1] - b[1]) < ROW && s[0] <= o[0] && o[2] <= s[2])));   // (a title beside it in that column: a header reprinted lower down has one to a column)
  });
  for (const row of ours) {
    for (const k of row) mark[k] = Furn.NONE;
    headerRows.splice(headerRows.indexOf(row), 1);
  }
}

/** a shaded table header holding more non-title columns than title columns is a rubric table's header (for example
 *  Modern Languages' "Category | Mark | Content | Accuracy | Language resource – variety, range, structures" or ESOL's
 *  "Content and organisation | Vocabulary and spelling | Grammar and punctuation | Marks"), not the page's marking-table
 *  header: unmark its repeated or title rows so the band doesn't strip its neighbouring columns */
export function keepRubricHeaders(pg: PageModel, mark: Uint8Array, headerRows: number[][], segs: readonly Seg[], shades: Box[], texts: Box[], pieces: Box[], frames: Box[] = []): void {
  const g = pg.glyphs, shaded = shades.filter((s) => s[3] - s[1] > THIN);
  if (!shaded.length || !headerRows.length) return;
  const bands = headerBands(headerRows.map((r) => boxOf(g.box, r)), shades, texts, pieces, frames);
  const drop = new Set<number>();
  for (const [top, , x0, x1, foot] of bands) {
    const inBand = segs.filter((s) => top <= s.box[1] + 0.5 && s.box[3] <= foot + 0.5 && x0 <= s.box[0] + 0.5 && s.box[2] <= x1 + 0.5
      && shaded.some((sh) => centreIn(s.box, sh)));
    const tops = inBand.filter((s) => !inBand.some((h) => h !== s && h.box[3] <= s.box[1] + 1
      && Math.min(h.box[2], s.box[2]) > Math.max(h.box[0], s.box[0]) - 2));
    const titled = tops.filter((s) => s.titles).length;
    const untitled = tops.filter((s) => !s.titles && mark[s.ids[0]!] !== Furn.FIXED && mark[s.ids[0]!] !== Furn.CONTINUED).length;
    if (untitled <= titled) continue;
    for (const s of inBand) if (mark[s.ids[0]!] === Furn.HEADER || mark[s.ids[0]!] === Furn.REPEATED) for (const k of s.ids) mark[k] = Furn.NONE;
    headerRows.forEach((r, i) => {
      const b = boxOf(g.box, r);
      if (top <= b[1] + 0.5 && b[3] <= foot + 0.5 && x0 <= b[0] + 0.5 && b[2] <= x1 + 0.5
        && shaded.some((sh) => centreIn(b, sh))) drop.add(i);
    });
  }
  if (!drop.size) return;
  const keep = headerRows.filter((_, i) => !drop.has(i));
  headerRows.length = 0;
  headerRows.push(...keep);
}

export const THIN = 1.5, LONG = 20; // pt: a rule's piece at most this thick; a header's rule at least this long
const ROW = 3;                      // pt: titles this level stand on one row
const COLUMN = 0.9;                 // of the header's width: shading no wider is one column's
const HEIGHT = 0.1;                 // pt: one rule's pieces stand this level (the header's own stands 0.48 over a nested table's)
const STACKED = 0.5;                // pt: a rule's strokes drawn under each other stand this near (0.1 in Word's thick and thin)

/** the bands of the page's header rows (rows within `join` pt one header), grown to
 *  the shading its titles are set on, to the rules just over and under it running across half its titles' width under
 *  or over them, and to empty shading adjoining it (no text on it); each band [top, bottom, left, right], across what
 *  it is made of: its titles, the shading grown to, the rules over and under them where they run under the titles */
export function headerBands(rows: Box[], shades: Box[], texts: Box[], pieces: Box[], frames: Box[] = [], join = 20.0, below = 8.0, above = 4.0, frame = 1.0): Band[] {
  const rules = pieces.filter((r) => r[2] - r[0] >= LONG);   // (a header's rules: its pieces as long as a title or more)
  const bands: { y0: number; y1: number; boxes: Box[] }[] = [];
  for (const b of rows.map((b, i) => ({ b, i })).sort((p, q) => p.b[1] - q.b[1] || p.i - q.i).map((e) => e.b)) {
    const last = bands[bands.length - 1];
    if (last && b[1] - last.y1 <= join) { last.y1 = Math.max(last.y1, b[3]); last.boxes.push(b); }
    else bands.push({ y0: b[1], y1: b[3], boxes: [b] });
  }
  const byTop = shades.map((s, i) => ({ s, i })).sort((p, q) => p.s[1] - q.s[1] || p.i - q.i).map((e) => e.s);
  return bands.map(({ y0, y1, boxes }) => {
    const left = Math.min(...boxes.map((b) => b[0])), right = Math.max(...boxes.map((b) => b[2])), span = right - left;
    let lo = y0 - above, hi = y1 + below, x0 = left, x1 = right, foot = y1;   // (foot: the titles' or their shading's)
    const grow = (b: Box) => { x0 = Math.min(x0, b[0]); x1 = Math.max(x1, b[2]); };
    for (const s of shades) {
      if (s[1] >= y0 - join && s[3] <= y1 + join && boxes.some((b) => centreIn(b, s))) { lo = Math.min(lo, s[1] - frame); hi = Math.max(hi, s[3] + frame); foot = Math.max(foot, s[3]); grow(s); }
    }
    const nested = (y: number) => {                 // (a run of rules at y within one title's shading: the top of a table in that column's cell)
      const at = rules.filter((r) => Math.abs(r[1] - y) < HEIGHT), x0 = Math.min(...at.map((r) => r[0])), x1 = Math.max(...at.map((r) => r[2]));
      return shades.some((s) => s[3] - s[1] > THIN && s[2] - s[0] < COLUMN * span && s[0] <= x0 && x1 <= s[2] && boxes.some((b) => s[1] <= b[3] && b[1] <= s[3]));
    };
    const across = (y: number) => {                 // (rules at y under the titles, half their width: never a box's or a table's
      let s = 0;                                    //  top printed beside them, Higher CS 2015 Q3's code box under "MARKS")
      for (const r of rules) if (Math.abs(r[1] - y) < 0.5) s += Math.max(0, Math.min(r[2], right) - Math.max(r[0], left));
      return s >= span / 2 && !nested(y);
    };
    const boxed = (r: Box) => frames.some((b) => y1 < b[1] && b[1] < r[1] && b[0] <= r[0] + frame && r[2] <= b[2] + frame && r[3] <= b[3]);   // (a drawn box
                                                    // begun under the titles holds it: the box's own rule, never the header's: old Higher
                                                    // Mathematics 2008 MS's box of codes under its running head, at one place on every page)
    let top: number | null = null, under: Box | null = null;
    for (const r of rules) {
      if (y0 - join <= r[3] && r[3] <= y0 && across(r[1])) top = top === null ? r[1] : Math.max(top, r[1]);
      if (y1 <= r[1] && r[1] <= foot + join && across(r[1]) && !boxed(r) && (under === null || r[1] < under[1])) under = r;   // (under the
                                                    //  shading the titles are set on: AH Chemistry 2018 MS's, 20 pt deep)
    }
    for (const y of [top, under?.[1]]) {             // (each rule's run: its pieces end to end at its height, one under
      if (y === undefined || y === null) continue;   //  the titles, the joints Word draws at a cell's corners too: old
      const segs = pieces.filter((r) => Math.abs(r[1] - y) < 0.5).sort((p, q) => p[0] - q[0]);   //  Higher Chemistry 2007 MS's frame drawn in two)
      for (let i = 0; i < segs.length;) {
        let j = i + 1, end = segs[i]![2];
        while (j < segs.length && segs[j]![0] <= end + frame) end = Math.max(end, segs[j++]![2]);
        if (segs.slice(i, j).some((r) => r[0] < right && r[2] > left)) grow([segs[i]![0], y, end, y]);
        i = j;
      }
    }
    if (top !== null) lo = Math.min(lo, top - frame);
    if (under !== null) { hi = Math.max(hi, under[1] + RULE_EDGE); foot = under[1]; }   // (to its top edge: the rule under a header is its
    for (const r of rules) if (foot < r[1] && r[1] < hi && nested(r[1])) hi = r[1];   // first row's top border too; N5 Health and Food
    const reach = hi + join;                                       // Technology 2014 MS's nested table runs on a page under the shading, its top rule half the titles' width)
    for (const s of byTop) {
      if (lo - join <= s[1] && s[1] <= hi && hi < s[3] && s[3] <= reach && Math.min(s[2] - s[0], s[3] - s[1]) > 2 * frame
        && s[0] < right && s[2] > left && !texts.some((t) => centreIn(t, s))) { lo = Math.min(lo, s[1] - frame); hi = s[3] + frame; grow(s); }
    }
    let closed = under?.[3] ?? Infinity;            // (the rule closing it: its strokes stacked under each other, Word's thick
    for (let more = under !== null; more;) {          //  and thin rule, Higher Human Biology 2019 MS's)
      more = false;
      for (const r of pieces) if (r[1] <= closed + STACKED && r[3] > closed && r[0] < right && r[2] > left) { closed = r[3]; more = true; }
    }
    return [lo, hi, x0 - frame, x1 + frame, foot, closed] as Band;   // (a frame's border beside its shading too)
  });
}

/** the heading over a scheme's table: a row standing free right above its header band, no question's, is that table's (its
 *  section's or context's name). Repeated or not, printed in a page's body or at its top: as a running head it would fall
 *  into the question run on from the page before (N5 History 2014 MS's "Section 1, Context A, …"), at a section's start
 *  into the question ending above it */
export function headingsOver(pg: PageModel, mark: Uint8Array, bands: readonly Band[], segs: readonly Seg[], v: Vocabulary): void {
  const g = pg.glyphs;
  for (const band of bands) for (const s of segs) {
    const gap = band[0] - s.box[3], sz = g.size[s.ids[0]!]!;
    if (gap < -0.5 || gap > HEADING_GAP * sz || s.ids.some((k) => mark[k]) || tabled(pg, s.box) || questionRow(pg, s.words, v)) continue;
    for (const k of s.ids) mark[k] = Furn.HEADER;
  }
}
const HEADING_GAP = 2;              // of its size: a heading stands this close over its table's titles

/** what else a scheme's header holds: a row in the shading its titles are set on, down to the band's foot, though no title
 *  (N5 Mathematics 2014 MS's "Give one mark for each •" under "Expected Answer(s)": left in the question run on to
 *  the page) */
export function underTitles(mark: Uint8Array, bands: readonly Band[], segs: readonly Seg[], shades: readonly Box[]): void {
  for (const { ids, box: b } of segs) {
    if (ids.some((k) => mark[k])) continue;
    const held = bands.some(([top, , x0, x1, foot]) => top <= b[1] && b[3] <= foot && x0 <= b[0] && b[2] <= x1
      && shades.some((s) => s[0] <= b[0] && b[2] <= s[2] && s[1] <= b[1] && b[3] <= s[3] && s[3] <= foot));
    if (held) for (const k of ids) mark[k] = Furn.HEADER;
  }
}
