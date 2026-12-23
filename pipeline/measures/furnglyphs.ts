// Furniture: the glyphs' reasons, segment by segment, and the marks and text drawn as printed (docs/converter/1_reading.md,
// "Furniture").

import { isSpace, isUpper, strip } from "../core/chars.ts";
import { boxOf, type Box } from "../core/geom.ts";
import { Grid } from "../core/spatial.ts";
import { compact, matchFixed, matchFixedWhole, setUpNumbers, type Fixed } from "../core/vocabulary.ts";
import { covers } from "../pdf/covers.ts";
import { isBlack, isFallback, isTrebuchetMS, lookOf, type Family } from "../pdf/faces.ts";
import type { DocModel, FontInfo, PageModel } from "../pdf/page.ts";
import { DrawKind } from "../pdf/paths.ts";
import { LABEL } from "../text/chunks.ts";
import { textOf, wordsOf } from "../text/rows.ts";
import { allBold, BANDS, codePoints, continues, Furn, HEADER_TOP, inBands, MARGIN_SIDE, QUESTION_START, questionRow, REPEATS, SENTENCE, stem, stripDots, STROKE, tabled, TOTAL, type Counts, type DocCtx, type FurnReason, type Seg } from "./furn.ts";

/** "MARKS" just left of the top of a side-band upright: the title of a margin column that starts part way down */
function headsMargin(pg: PageModel, wb: Box): boolean {
  const ds = pg.drawings, h = wb[3] - wb[1];
  for (let d = 0; d < ds.n; d++) {
    if (ds.kind[d] !== DrawKind.V || ds.box[4 * d]! <= pg.w * BANDS[3]) continue;
    if (ds.box[4 * d]! - wb[2] >= 0 && ds.box[4 * d]! - wb[2] <= h && Math.abs(ds.box[4 * d + 1]! - wb[1]) <= h) return true;
  }
  return false;
}

/** a row ends with its phrase's terminator, or with a stop after it ("… Page thirty-eight).") */
const ends = (t: string, until: string) => t.endsWith(until) || t.endsWith(until + ".");
const SCRIPT = 0.8, SCRIPT_OVER = 6;
const WRAPPED = 0.2;                // of its size: a sentence's next line stands this near under it, a heading further
const HEADING_WORDS = 3;            // the margin heading's words printed together, this many of them different, make it
const NEAR = 2;                     // of a word's size: its words stand this near one another

/** the words of the page's margin heading, "DO NOT WRITE IN THIS MARGIN" (by their first glyphs): its words in capitals,
 *  printed together, HEADING_WORDS of them different or more, right of the body or turned up the page's edge. A word of
 *  it standing alone is content: a scheme's "… correct use of IN", AH Physics 2019 Q11's drawn sign "IN EMERGENCY",
 *  pseudocode's "DO"; a scheme prints no heading, so none is taken there */
function marginHeading(f: DocCtx, pg: PageModel, segs: readonly Seg[]): Set<number> {
  const out = new Set<number>(), g = pg.glyphs;
  if (f.doc.course.parse(f.doc.source).kind === "ms") return out;
  const ws = segs.flatMap((s) => s.words).map((w) => ({ w, t: textOf(pg, w), b: boxOf(g.box, w) }))
    .filter(({ w, t, b }) => isUpper(t) && f.margin.has(stripDots(t.toLowerCase(), ".")) && (b[0] > pg.w * BANDS[3] || g.dir[w[0]!] !== 0));
  const group = ws.map((_, i) => i), root = (i: number): number => (group[i] === i ? i : (group[i] = root(group[i]!)));
  for (let i = 0; i < ws.length; i++) for (let j = i + 1; j < ws.length; j++) {
    const a = ws[i]!.b, b = ws[j]!.b, d = NEAR * g.size[ws[i]!.w[0]!]!;
    if (b[0] - a[2] <= d && a[0] - b[2] <= d && b[1] - a[3] <= d && a[1] - b[3] <= d) group[root(i)] = root(j);
  }
  const words = new Map<number, Set<string>>();
  ws.forEach(({ t }, i) => (words.get(root(i)) ?? words.set(root(i), new Set()).get(root(i))!).add(t.toLowerCase()));
  ws.forEach(({ w }, i) => { if (words.get(root(i))!.size >= HEADING_WORDS) out.add(w[0]!); });
  return out;
}   // of the line's size: a script; pt: how far past the line's end one can stand

const TEXT_HEAD = /^section\p{Nd}{1,2}[—–-]text[a-z]$/u;   // (a row's compact text: a page's own heading over a text a question offers, N5 Media's "SECTION 2 — TEXT A": no section's, it labels what is under it)
const TWO_NAMED = /^attemptallquestionson(?:either)?.+?orallquestionson(.+?)\.?$/;   // (a row's compact text: the second name's heading, and an "or" over it, are a choice's, Higher Philosophy's "HUME")
const OR_REACH = 60;                // pt: an "or" stands this near the heading under it
const OWN_NUMBER = /^\p{Nd}{1,2}\./u;   // (a row's stripped text: a question's own number under an "OR", N5 Philosophy 2023's "4. HUME", no entry in a list)
const HEADED = /^\p{L}+\s+\p{Nd}{1,2}\s*[:—–-]/u;   // (a question's heading: "SCENARIO 2: Learning")
const EITHER = "attempteither", LISTED = /^question\p{Nd}{1,2}[—–-]/u;   // (a row's compact text: "Attempt EITHER" over "Question 2 — Personality", "OR", …)
const TO_MATERIAL = /^(?:read|study).*(?:follow|below).*\.$/;   // (a row's compact text: the whole rubric, its full stop on this line)
/** a rubric saying what the material under it is, where a "scenario" or "sources" says nothing: the material's first line
 *  (Higher Physical Education's "The extracts below are taken from an interview with a coach.", "Read the sports magazine excerpt below …") */
const SAYS_WHAT = /(?:excerpt|extract)s?below/;   // (a row's compact text)
/** a passage's headline under a section's rubric, bold like its instructions: three words or more in capitals (N5
 *  Economics 2018's "HIGHLAND SPRING RISES TO TOP OF UK MARKET"); instructions in capitals are fixed phrases */
const headline = (c: string, words: number, t: string) => words >= 3 && c !== "" && !/\p{Ll}/u.test(t);
/** or a part's title in capitals centred under them (N5 English's "DRAMA" over its genre's essays) */
const CENTRED = 0.05;               // of the page's width: a row's middle this near the page's
const centredTitle = (pg: PageModel, b: Box, t: string) => /\p{Lu}{2}/u.test(t) && !/\p{Ll}/u.test(t) && Math.abs((b[0] + b[2]) / 2 - pg.w / 2) < pg.w * CENTRED;

/** a frame opening between a section's instructions and the row: a level rule, or a stroked frame's top edge, across the
 *  row and under the instructions' foot. The row is the frame's (N5 Business Management's case studies, each in a box
 *  titled in bold just under "Attempt BOTH questions": "Chocolates of Glenshiel", "GRO Coffee Ltd") */
function framed(pg: PageModel, b: Box, above: number): boolean {
  const ds = pg.drawings, at = (d: number, j: number) => ds.box[4 * d + j]!;
  for (let d = 0; d < ds.n; d++) {
    if (at(d, 0) > b[0] + 1 || at(d, 2) < b[2] - 1 || at(d, 1) < above || at(d, 1) > b[1]) continue;
    if (ds.kind[d] === DrawKind.H || (ds.kind[d] === DrawKind.SHAPE && ds.stroke[d] !== -1 && at(d, 3) >= b[3])) return true;
  }
  return false;
}

/** a page's glyph reasons, segment by segment (the first reason that fits, in order), then its header
 *  and margin words, a scheme's continued labels and a paper's totals, word by word: the reasons, the rows a header band
 *  grows from, the title lines it may take, and the "(continued)" rows whose rules go with them; totals onto found */
export function glyphReasons(f: DocCtx, n: Counts, p: number, fy: number, found: { page: number; ids: number[]; value: number }[]) {
  const { doc, v, paper, labelish } = f, pg = doc.page(p), g = pg.glyphs, page = n.info[p]!, mark = new Uint8Array(g.n);
  const headerRows: number[][] = [], later: number[][] = [], under: number[][] = [], continued: Box[] = [], heads: Box[] = [];   // (continued: a scheme's
                                    // "(continued)" rows; heads: the words of a paper's margin heading, "DO NOT WRITE IN THIS MARGIN")
  const set = (ids: readonly number[], why: FurnReason) => { for (const k of ids) mark[k] = why; };
  const inBody = (words: number, c: string) => (n.seenBody.get(c) ?? 0) >= (words >= SENTENCE ? 1 : REPEATS);   // (content
                                    // repeated at pages' tops: printed in the body too)
  for (let k = 0; k < g.n; k++) if (g.c[k] === "\ufffc") mark[k] = Furn.OBJECT_MARK;   // (Word's object mark)
  let prev: { why: FurnReason; bottom: number } | null = null, runsOn: { until: string; bottom: number } | null = null;
  const contents = new Set(paper ? page.rows.filter((r) => v.re.contents.test(compact(textOf(pg, r.ids)))).flatMap((r) => r.ids) : []);   // (a list of parts and pages,
                                    // N5 Modern Studies' "Part A … page 02": its row whole, its words split far apart)
  let acknowledged = false, section: number | null = null;   // (section: the foot of a section's heading or instructions so far)
  let sentence: number | null = null;   // (the foot of the last row of a sentence kept)
  let kept: { box: Box; t: string }[] = [];   // (and that row; after a label, its text too, where its lines hang: "• he aimed to …")
  const joined = new Set<number>();     // (a row a fixed phrase printed over two rows took with the row above)
  let begun = false;                    // (a paper's page: a line of its text, or its "(continued)" heading, is above this row)
  let choosing: number | null = null;   // (the foot of a choice's list of questions so far, from its "Attempt EITHER")
  const second = paper ? page.rows.map((r) => TWO_NAMED.exec(compact(textOf(pg, r.ids)))?.[1]).find(Boolean) : undefined;
  /** a question's number heads the line the row stands on, left of it, the two overlapping by half the lower's height
   *  or more (N5 Economics 2023's "UK Inflation", 2.7 pt off "1."'s row) */
  const numbered = page.rows.filter((r) => questionRow(pg, wordsOf(pg, r.ids), v));
  const besideNumber = (b: Box) => numbered.some((r) => r.box[2] < b[0]
    && Math.min(r.box[3], b[3]) - Math.max(r.box[1], b[1]) >= 0.5 * Math.min(r.box[3] - r.box[1], b[3] - b[1]));
  const opens = new RegExp(`${v.index.translate}|${v.index.leadIn}`);   // (a passage's rubric or a lead-in: its question's own)
  /** the row sets up questions, as the index's setUp reads it ("In your answers to Questions 8, 9 and 10 you …"):
   *  content, so no section's instructions */
  const setsUp = (ws: readonly (readonly number[])[]) => { const t = ws.map((w) => textOf(pg, w)); return t.some((_, k) => setUpNumbers(v, t.slice(k)) !== null); };
  const heading = marginHeading(f, pg, page.segs);
  const twice = (c: string) => page.segs.filter((s) => s.c === c).length >= 2;
  const headingUnder = (b: Box) => page.rows.some((r) => 0 < r.box[1] - b[3] && r.box[1] - b[3] < OR_REACH && compact(textOf(pg, r.ids)) === second);
  /** a continued row's label printed in cells of its own before it on its row ("7. | (b) | Continued"): those segments,
   *  if every word of them is a label, else none */
  const labelCells = (row: readonly number[], b: Box) => {
    const before = page.segs.filter((o) => o.ids !== row && o.box[2] <= b[0] && o.box[1] < b[3] && o.box[3] > b[1]);
    return before.every((o) => o.words.every((w) => f.cellLabel.test(textOf(pg, w)))) ? before : [];
  };
  for (const [i, { ids: row, t, c: compacted, box: b, words: ws, key, titles, beside, labels }] of page.segs.entries()) {
    const sz = g.size[row[0]!]!;
    let c = compacted;
    if (paper && (acknowledged || v.re.acknowledgements.test(c)) && b[1] < fy) { acknowledged = true; set(row, Furn.ACKNOWLEDGEMENTS); continue; }
    const lone = titles && !beside && b[1] >= BANDS[0] * pg.h && !n.known.has(c) && !(ws.length > 1 && c.startsWith("question"))   // (a row of titles
      && !(prev && (prev.why === Furn.HEADER || prev.why === Furn.REPEATED) && b[1] - prev.bottom < 2 * sz);                  //  in one run: N5 History 2014 MS's)
    let why: FurnReason = Furn.NONE, fixed: Fixed | undefined, tail: number[] = [];
    // (a sentence in a scheme's table, or a row under its last line, is that row's, however many questions print it at one
    //  place on their pages: Higher History 2025 MS's "Award up to 6 marks (3 marks per source) …", 53 lines lost; its
    //  titles are not; and in a table or not, a row going on with a sentence kept: AH History's schemes' "… interpreting
    //  points from an / individual source.")
    const inTable = () => !paper && !titles && (ws.length >= SENTENCE || (sentence !== null && b[1] - sentence < 2 * sz)) && tabled(pg, b);
    const goesOn = (gap = 2) => kept.some((k) => continues(b, k, sz) && b[1] - k.box[3] < gap * sz), wraps = goesOn(WRAPPED);
    const ownHeading = () => questionRow(pg, ws, v) && !compacted.includes(v.continued);   // (a question's own heading, not its
                                            // "Question 4 – continued": a document of several papers prints each one's "Question 2"
                                            // at one place, old AH History 2014 MS)
    const next = page.segs[i + 1];          // (a phrase over this row and the next: both taken)
    const ended = (x: Fixed) => !x.until || ends(t, x.until) || page.segs.slice(i + 1).some((s) => ends(s.t, x.until!));
    const one = wraps ? null : matchFixed(v, c), two = !wraps && !joined.has(i) && next && !(one && ended(one)) && continues(next.box, { box: b, t }, sz) ? matchFixedWhole(v, c + next.c) : null;
    // (a row of the top band under them is the page's own, however many pages print it up there, the margin column's and
    //  side margin's apart: N5 Modern Studies' "SOURCE 3" atop each section's last page, under "Question 7 (continued)")
    const underText = () => begun && b[1] < BANDS[0] * pg.h && b[0] < pg.w * MARGIN_SIDE && b[2] >= pg.w * BANDS[2];
    if (row.every((k) => isSpace(g.c[k]!) || doc.fonts[g.font[k]!]!.family === "barcode")) why = Furn.BARCODE;
    else if (paper && c === v.choice.toLowerCase() && allBold(pg, row) && page.rows.some((r) => {
      const d = r.box[1] - b[3];
      return 0 < d && d < 4 * sz && (QUESTION_START.test(strip(textOf(pg, r.ids))) || (allBold(pg, r.ids) && HEADED.test(strip(textOf(pg, r.ids)))));
    })) why = Furn.CHOICE;                     // (a bold "OR" between two questions a candidate chooses between, the next numbered or
                                               // headed: Higher French's "SCENARIO 2: Learning")
    else if (paper && choosing !== null && b[1] - choosing < 3 * sz && !allBold(pg, row) === LISTED.test(c) && !OWN_NUMBER.test(t)) why = Furn.CHOICE;   // (the list itself, the question it
                                                                  // names in regular type, its bold heading printed below: N5 Psychology's)
    else if (b[1] >= fy && v.re.footer.test(t) && !/^(?:page|Page)\s+\d+\s+(?!of\b)[a-z]/.test(t.trim())) {
      why = Furn.FOOTER;
      const own = matchFixed(v, c);            // (a phrase running on from the footer's band: "[END OF SECTION 1 … / … BOOKLET]")
      if (own?.until && !ends(t, own.until)) runsOn = { until: own.until, bottom: b[3] };
    }
    else if (v.re.workingNote.test(c)) why = Furn.WORKING_NOTE;
    else if (paper && TEXT_HEAD.test(c)) why = Furn.NONE;
    else if (second && (c === second || (c === v.choice.toLowerCase() && headingUnder(b)))) why = Furn.FIXED;
    else if (joined.has(i)) why = Furn.FIXED;
    else if (two) { why = Furn.FIXED; joined.add(i + 1); }
    else if ((fixed = one ?? undefined) && !(fixed.where === "whole" && fixed.text.endsWith("@") && (!/\p{Lu}\W*$/u.test(t) || twice(c)))
        && ended(fixed)) {   // (a heading's letter a
                                               // capital: "SECTION A", never a formula's "sections", AH Engineering 2025 scheme Q10's ∑ subscript;
                                               // printed once on its page: twice, it labels, AH Engineering's program listings; and an "until"
                                               // phrase only matches when its terminator actually appears later on the page, never swallowing
                                               // Higher Modern Studies' "Attempt the following question, using only the information…")
      why = Furn.FIXED;
      let close = fixed.until && ")]".includes(fixed.until) ? row.findIndex((k) => g.c[k] === fixed!.until) : -1;   // (a bracketed phrase
      if (close >= 0 && g.c[row[close + 1]!] === ".") close++;                                                    //  closed part
      if (close >= 0 && row.slice(close + 1).some((k) => !isSpace(g.c[k]!))) { tail = row.slice(close + 1); runsOn = null; }   //  way along
      else runsOn = fixed.until && !ends(t, fixed.until) ? { until: fixed.until, bottom: b[3] } : null;   // its row, a stop
                                               // after it its own: what follows is no part of it, N5 Applications 2015 P2 Q5
                                               // (a)(ii)'s mark after "(An additional … fourteen)")
    } else if (runsOn && b[1] - runsOn.bottom < 2 * sz) {
      why = Furn.FIXED;                        // (its next line, to its terminator: "… INSIDE / the front cover …", "[END OF
      runsOn = ends(t, runsOn.until) ? null : { until: runsOn.until, bottom: b[3] };   //  SECTION 1. … / … ANSWER BOOKLET]")
    } else if (paper && (v.re.headingEnd.test(c) || contents.has(row[0]!))) why = Furn.FIXED;   // (a section heading's second line)
    else if (section !== null && allBold(pg, row) && b[1] - section < 3 * sz && !tabled(pg, b) && !questionRow(pg, ws, v) && !besideNumber(b)
        && !setsUp(ws) && !headline(c, ws.length, t) && !centredTitle(pg, b, t) && !(paper && SAYS_WHAT.test(c)) && !(paper && framed(pg, b, section)) && !(paper && opens.test(ws.map((w) => textOf(pg, w)).join(" ")))) {
      why = Furn.FIXED;                        // a section's instructions, bold under its heading or its instructions (never a table's titles, nor
                                               // its first question's row, or a row beside its number: old Higher Biology
                                               // schemes' Section C, "1A"; N5 Geography's "Question 8" heading; N5
                                               // Economics 2023's "UK Inflation"; nor a line setting up questions, nor
                                               // one a frame opening under the instructions holds, nor the rubric opening a
                                               // passage to translate or a lead-in over a question, its question's own: AH Latin's)
    } else if ((n.seenRows.get(key) ?? 0) >= REPEATS && inBands(b, pg) && !inBody(ws.length, c) && !inTable() && !goesOn() && !underText() && !ownHeading()) {
      why = Furn.REPEATED;
    } else if (b[1] < BANDS[0] * pg.h && (n.seenTop.get(compacted) ?? 0) >= REPEATS && codePoints(c) >= 6
        && !inBody(ws.length, c) && !inTable() && !goesOn() && !underText() && !ownHeading()) {
      why = Furn.REPEATED;                     // a running heading ("2008 Physics − Higher")
    } else if (titles && !lone && !labels && t && isUpper(String.fromCodePoint(t.codePointAt(0)!)) && tabled(pg, b)) why = Furn.HEADER;   // (a table's titles; free-standing
                                               // they are its frame's, printed over its box: old Higher Mathematics 2010-12 MS)
    choosing = (why === Furn.CHOICE && (c !== v.choice.toLowerCase() || choosing !== null)) || (why === Furn.FIXED && c === EITHER) ? b[3] : null;   // (an
                                               // "OR" goes on with a list it is in, and starts none: over its question's start, Higher
                                               // French's "SCENARIO 2: Culture")
    if (why === Furn.FIXED && TO_MATERIAL.test(c)) section = null;   // (a rubric sending the reader on: what follows is the passage, its title first)
    else if (why === Furn.FIXED && (v.re.sectionHeading.test(c) || (section !== null && b[1] - section < 3 * sz))) section = b[3];   // (a section's
    else if (why === Furn.NONE || why === Furn.FIXED || why === Furn.FOOTER) section = null;                                         //  instructions
    if (why) {                                                                                                                       //  go on: phrases,
      set(tail.length ? row.slice(0, row.length - tail.length) : row, why);                                                                                                                 //  bold rows; the
                                                                                                                                     //  margin's header
                                                                                                                                     //  between them)
      if (why === Furn.HEADER || why === Furn.REPEATED) headerRows.push(row);
      if (paper && why === Furn.FIXED && compacted.includes(v.continued)) begun = true;
      if (!paper && why === Furn.FIXED && compacted.includes(v.continued)) {   // ("1 (a) (continued)": its rules too, and
        const lead = labelCells(row, b);                                                                    //  its label set in
        for (const o of lead) set(o.ids, Furn.CONTINUED);                                                   //  cells of its own)
        continued.push(boxOf(pg.glyphs.box, [...row, ...lead.flatMap((o) => o.ids)]));
      }
      prev = { why, bottom: b[3] };
      continue;
    }
    prev = null;
    sentence = ws.length >= SENTENCE ? b[3] : null;
    kept = ws.length < SENTENCE ? [] : LABEL.test(textOf(pg, ws[0]!)) ? [{ box: b, t }, { box: boxOf(g.box, ws.slice(1).flat()), t }] : [{ box: b, t }];
    if (titles) later.push(row);               // a title's second line ("mark" under "Max"), if in a header
    else if (!paper) under.push(row);          // (on a scheme, a line no title, if in a header right under its titles)
    ws.forEach((w, i) => {                     // header and margin words, word by word (a count's "marks", "— 20 marks", none:
      const wt = textOf(pg, w), wb = boxOf(pg.glyphs.box, w), low = stripDots(wt.toLowerCase(), ".");   //  AH English 2022's heading)
      if ((paper && low === "marks" && !(i > 0 && /^\p{Nd}+$/u.test(textOf(pg, ws[i - 1]!))) && (wb[3] < pg.h * HEADER_TOP || wb[0] > pg.w * BANDS[3] || headsMargin(pg, wb)
          || (ws.length === 1 && (wb[0] + wb[2]) / 2 > pg.w * BANDS[3])))   // (alone on its row, over the marks column: old
                                                                        //  Higher Physics Section B's, from x 505)
        || heading.has(w[0]!)) set(w, Furn.HEADER);
    });
    const says = (w: readonly number[]) => stripDots(textOf(pg, w).toLowerCase(), ".") === v.continued;   // (or "Continued.": N5
    if (!paper && ws.some(says)) {                                                                            //  Mathematics 2025 MS)
      let lead: number[][] = [];               // "12. (b) continued": the label of a row continued from a page before
      for (const w of ws) {
        lead.push(w);
        if (says(w)) break;
        if (!labelish.test(textOf(pg, w))) { lead = []; break; }
      }
      if (lead.length < ws.length) lead = [];  // (it ends its row: "Continued on next page" is words, old Higher Mathematics 2009 MS)
      const cells = lead.length ? labelCells(row, b) : [];   // (its label set in cells of its own, as a fixed phrase's: N5
      lead.push(...cells.flatMap((o) => o.words));          //  Applications 2025 MS's "7. | (b) | Continued", Higher ES 2017's)
      for (const w of lead) set(w, Furn.CONTINUED);
      if (lead.length) continued.push(boxOf(pg.glyphs.box, lead.flat()));
    }
    const edge = f.prof.totals[(p % 2) as 0 | 1] ?? f.prof.totals[(1 - (p % 2)) as 0 | 1];   // (a parity printing too few
                                                    // totals to measure takes the other's: old Higher Geography 2012 Paper 2's
                                                    // even pages, one total; a mirrored page's column stands apart, unmatched)
    if (paper && edge !== undefined) {
      for (const w of ws) {                    // totals: "(9)" at the totals column
        const m = TOTAL.exec(textOf(pg, w));
        if (m && Math.abs(boxOf(pg.glyphs.box, w)[2] - edge) <= g.size[w[0]!]!) { set(w, Furn.TOTAL); found.push({ page: p, ids: w, value: Number(m[1]) }); }
      }
    }
    if (paper && ws.some((w) => !mark[w[0]!])) begun = true;
  }
  // (the margin column's heading, "DO NOT WRITE IN THIS MARGIN", whatever reason its row took, and a "Marks" heading the
  //  column beside it: their words, for its rules, underMargin)
  for (const s of page.segs) {                     // (a script on a fixed line, a row of its own: "g m s⁻²" in AH Mathematics of
    if (mark[s.ids[0]!]) continue;                 //  Mechanics' rubric, its "−2" nobody's. Beside the line: never text alike in a question)
    const size = g.size[s.ids[0]!]!, on = (o: Seg) => mark[o.ids[0]!] === Furn.FIXED && size <= SCRIPT * g.size[o.ids[0]!]!
      && o.box[0] <= s.box[0] && s.box[2] <= o.box[2] + SCRIPT_OVER && s.box[1] < o.box[3] && o.box[1] < s.box[3];
    if (page.segs.some(on)) set(s.ids, Furn.FIXED);
  }
  if (paper) for (const { words: ws } of page.segs) for (const w of ws) {
    const wb = boxOf(pg.glyphs.box, w), low = stripDots(textOf(pg, w).toLowerCase(), ".");
    if (g.dir[w[0]!] === 0 && ((heading.has(w[0]!) && wb[0] > pg.w * BANDS[3]) || (low === "marks" && headsMargin(pg, wb)))) heads.push(wb);
  }
  const marginHead = heads.length ? { box: heads.reduce((u, b): Box => [Math.min(u[0], b[0]), Math.min(u[1], b[1]), Math.max(u[2], b[2]), Math.max(u[3], b[3])]),
    line: Math.max(...heads.map((b) => b[3] - b[1])) } : null;   // (its words' box, and a word's height)
  return { mark, headerRows, later, under, continued, marginHead };
}

/** per font: a face the site has nothing like (a display face; a sans face but Trebuchet MS, sqa-font's design; a sans
 *  Black weight), never the document's body (`body`: its font's stem, which is re-set) */
export const unknownFaces = (fonts: readonly FontInfo[], body: string | null): boolean[] => fonts.map((ft) => !isFallback(ft.name)
  && (((ft.family === "other" || (ft.family === "sans" && !isTrebuchetMS(ft))) && stem(ft.name) !== body) || (lookOf(ft.family) === "sans" && isBlack(ft.name))));

/** a paper's text in a face the site has nothing like (course.json's unknown_faces "drawn"): its figure's (Trebuchet MS:
 *  sqa-font's design; a weight it has not, Trebuchet's Black, drawn), and a mock-up's text its clip cuts. Never the
 *  document's body, which is re-set (an old paper's unnamed TrueType), nor a symbol of such a face in a line of text
 *  the site sets (old Higher Chemistry 2008's litre sign in an unnamed font among its Imprint, "mol ℓ–1": drawn, the
 *  line would part round it) */
export function drawnFaces(f: DocCtx, pg: PageModel, mark: Uint8Array): void {
  const { doc } = f, g = pg.glyphs, ln = pg.lines(), keys = doc.course.options.split("");
  const unknown = unknownFaces(doc.fonts, f.body);
  const open = (k: number) => !mark[k] && !isSpace(g.c[k]!), ours = (k: number | undefined) => k !== undefined && unknown[g.font[k]!]!;
  const near = (a: number | undefined, b: number | undefined, gap: number) => a !== undefined && b !== undefined && g.box[4 * b]! - g.box[4 * a + 2]! <= gap * g.size[b]!;
  const theirs = Array.from({ length: g.n }, (_, k) => k).filter((k) => open(k) && ours(k));
  const apart = (k: number, b: ArrayLike<number>, i: number) => Math.max(b[4 * i]! - g.box[4 * k + 2]!, g.box[4 * k]! - b[4 * i + 2]!,
    b[4 * i + 1]! - g.box[4 * k + 3]!, g.box[4 * k + 1]! - b[4 * i + 3]!);
  const alone = (k: number) => theirs.every((o) => o === k || apart(k, g.box, o) > LONE * g.size[k]!)
    && Array.from({ length: pg.drawings.n }, (_, d) => apart(k, pg.drawings.box, d)).every((d) => d > g.size[k]!);
  for (let l = 0; l < ln.n; l++) {
    const ids = Array.from(ln.order.subarray(ln.start[l]!, ln.start[l + 1]!)).filter(open);
    for (let i = 0, j = 0; i < ids.length; i = j + 1) {
      for (j = i; j + 1 < ids.length && ours(ids[i]) && ours(ids[j + 1]);) j++;
      if (!ours(ids[i])) continue;
      const run = ids.slice(i, j + 1), beside = (gap: number) => near(ids[i - 1], ids[i], gap) || near(ids[j], ids[j + 1], gap);
      if (ids.length === 1 && keys.includes(g.c[ids[0]!]!) && alone(ids[0]!)) continue;   // (an option's letter alone, no other of such
                                                          //  a face near nor a drawing: a key, N5 Chemistry 2015 P1 Q13's in Myriad;
                                                          //  never a word set round a curve, a glyph to a line, AH Graphic
                                                          //  Communication 2025's, nor a seat map's or a section mark's letter)
      if (run.length <= INLINE_MAX && (beside(TOUCH) || (run.every((k) => !ASCII_WORD.test(g.c[k]!)) && beside(SIGN_GAP)))) continue;
      for (const k of run) mark[k] = Furn.DRAWN_TEXT;   // (part of a set word, AH Chemistry 2020 P2 Q11's iodine I in Tahoma, "I₂"; or a
    }                                                   //  sign or a stop set in another face beside its words, borrowed, or old Higher
  }                                                     //  Mathematics 2012's stops in Comic Sans: a label's or a hand's letters and
                                                        //  digits stand apart, N5 CS 2023's entries 0.3 em after their printed colons)
  for (let k = 0; k < g.n; k++) if (ln.line[k] === -1 && open(k) && ours(k)) mark[k] = Furn.DRAWN_TEXT;
  for (let l = 0; l < ln.n; l++) {                  // (a set sign or two touching a drawn label, and no set word, go with it: N5
    const ids = Array.from(ln.order.subarray(ln.start[l]!, ln.start[l + 1]!)).filter((k) => !isSpace(g.c[k]!));   //  Mathematics 2016
    const drawn = (k: number | undefined) => k !== undefined && mark[k] === Furn.DRAWN_TEXT, set = (k: number | undefined) => k !== undefined && !mark[k];   //  P2 Q5's 143°,
    for (let i = 0, j = 0; i < ids.length; i = j + 1) {                                                              //  its ° in Trebuchet)
      for (j = i; j + 1 < ids.length && set(ids[i]) && set(ids[j + 1]);) j++;
      if (!set(ids[i]) || j - i + 1 > INLINE_MAX) continue;
      const left = near(ids[i - 1], ids[i], TOUCH), right = near(ids[j], ids[j + 1], TOUCH);
      if ((left && drawn(ids[i - 1]) && !(right && set(ids[j + 1]))) || (right && drawn(ids[j + 1]) && !(left && set(ids[i - 1]))))
        for (let k = i; k <= j; k++) mark[ids[k]!] = Furn.DRAWN_TEXT;
    }
  }
  clipped(doc, pg, mark);
}
const INLINE_MAX = 2, TOUCH = 0.15, SIGN_GAP = 1, LONE = 1.5;   // a run kept in its set line: this many glyphs at most, touching a set glyph
                                                    // (of its size), or a sign or stop this near one; an option's letter alone,
                                                    // no other of its face nearer (a drawing: an em)
const ASCII_WORD = /[A-Za-z0-9]/;   // (every face has ASCII's letters and digits: one set in a face of its own is meant so)

/** a tick or a cross with a stroke through it (a mark withdrawn, old Higher Mathematics 2011 MS) is drawn as printed, in
 *  its stroke's figure: set as text it would move off the stroke and read as awarded */
export function struckMarks(pg: PageModel, mark: Uint8Array): void {
  const g = pg.glyphs, ds = pg.drawings;
  for (let k = 0; k < g.n; k++) {
    if (mark[k] || (g.c[k] !== "✓" && g.c[k] !== "✗")) continue;
    const sz = g.size[k]!, [x0, y0, x1, y1] = [g.ink[4 * k]!, g.ink[4 * k + 1]!, g.ink[4 * k + 2]!, g.ink[4 * k + 3]!];
    for (let d = 0; d < ds.n; d++) {
      const b = ds.box.subarray(4 * d, 4 * d + 4), cx = (b[0]! + b[2]!) / 2, cy = (b[1]! + b[3]!) / 2;
      if (ds.kind[d] !== DrawKind.SHAPE || b[2]! - b[0]! > STROKE * sz || b[3]! - b[1]! > STROKE * sz) continue;
      if (x0 - 1 <= cx && cx <= x1 + 1 && y0 - 1 <= cy && cy <= y1 + 1) { mark[k] = Furn.DRAWN_TEXT; break; }
    }
  }
}

/** a mock-up's text its clip cuts (a list box's last item, half shown: AH CS 2017 Q4) is drawn as printed, its
 *  figure's: a glyph whose ink runs CUT pt past its clip window, with the rest of its line's glyphs in that window.
 *  Never an equation object's, a window holding a glyph of a maths or symbol face: its clip shaves the formula's ink
 *  (revised AH Physics 2013's λ and θ, AH Physics 2017's digits beside its brackets) */
function clipped(doc: DocModel, pg: PageModel, mark: Uint8Array): void {
  const g = pg.glyphs, raw = doc.raw.pages[pg.index]!, ws = raw.windows, ln = pg.lines(), equation = new Set<number>();
  for (let k = 0; k < g.n; k++) if (g.op[k]! >= 0 && MATHS.includes(doc.fonts[g.font[k]!]!.family)) equation.add(raw.ops.window[g.op[k]!]!);
  const cut = (k: number) => {
    if (g.op[k]! < 0) return false;
    const w = raw.ops.window[g.op[k]!]!;
    if (w <= 0 || equation.has(w)) return false;
    const b = g.ink.subarray(4 * k, 4 * k + 4);
    return b[0]! < ws[4 * w]! - CUT || b[1]! < ws[4 * w + 1]! - CUT || b[2]! > ws[4 * w + 2]! + CUT || b[3]! > ws[4 * w + 3]! + CUT;
  };
  for (let l = 0; l < ln.n; l++) {
    const ids = Array.from(ln.order.subarray(ln.start[l]!, ln.start[l + 1]!)).filter((k) => !mark[k] && !isSpace(g.c[k]!));
    if (!ids.some(cut)) continue;
    const window = raw.ops.window[g.op[ids.find(cut)!]!], inside = ids.filter((k) => g.op[k]! >= 0 && raw.ops.window[g.op[k]!] === window);
    if (inside.length < CLIP_WORD || 2 * inside.filter(cut).length < inside.length) continue;   // (a word or more, half its letters
    for (const k of inside) mark[k] = Furn.DRAWN_TEXT;   //  cut: a clip shaving a descender or two shows the line whole, Higher Chemistry
  }                                                      //  2019 P2 Q4's; a lone digit is an equation object's, old Higher 2015 P1 Q9's 3π/4's 4)
}
const CUT = 0.5, CLIP_WORD = 3;
const MATHS: readonly Family[] = ["word-maths", "mathtype", "maths-extra", "euclid-one", "double-struck", "greek", "symbol"];   // (an equation object's faces; never
                                                                   //  Times, which a house paper's mock-up prints in too)

/** white text on no fill, and text and drawings a later cover hides whole, their ink (pdf/covers.ts: hidden
 *  text left in the file, revised Higher Chemistry 2015 P Q17's "+ 1/2" under the "+ ½" set over it; Higher CS 2018
 *  Q14's label under a grey pill; N5 CS 2018 Q18's underlines under a window's picture; revised AH Chemistry 2013 MS
 *  Q5's outlined letters); a glyph printed twice shows if its last copy is painted after the cover */
export function hidden(doc: DocModel, pg: PageModel, mark: Uint8Array, dmark: Uint8Array): void {
  const g = pg.glyphs, ds = pg.drawings, pics = pg.pictures, cv = covers(doc, pg.index), fills: number[] = [];
  for (let d = 0; d < ds.n; d++) if (ds.fill[d] !== -1) fills.push(...ds.box.subarray(4 * d, 4 * d + 4));
  for (let i = 0; i < pics.n; i++) fills.push(...pics.box.subarray(4 * i, 4 * i + 4));
  const fillGrid = new Grid(Float64Array.from(fills));
  for (let k = 0; k < g.n; k++) {                   // (never one a cover only crosses: old AH Mathematics 2015 MS Q15's
    const cx = (g.box[4 * k]! + g.box[4 * k + 2]!) / 2, cy = (g.box[4 * k + 1]! + g.box[4 * k + 3]!) / 2, at: Box = [cx, cy, cx, cy];   //  struck digits)
    const ink = g.ink.subarray(4 * k, 4 * k + 4);   // (patches meeting over it too: old Higher 2008 P1 Q3's vectors, corrected in white and reprinted)
    if (cv.holds(ink, g.last[k]!) || cv.together(ink, g.last[k]!) || (g.color[k] === 0xFFFFFF && !fillGrid.query(at).length)) mark[k] = Furn.HIDDEN;   // (white too:
  }                                                                                                                      //  N5 GC 2025 Q4's labels
  for (let d = 0; d < ds.n; d++) {                                                                                       //  set under the sketch)
    const half = ds.stroke[d]! >= 0 ? ds.width[d]! / 2 : 0, b = ds.box.subarray(4 * d, 4 * d + 4);   // (whole under one cover, its
    if (!dmark[d] && cv.holds([b[0]! - half, b[1]! - half, b[2]! + half, b[3]! + half], ds.seq[d]!)) dmark[d] = Furn.HIDDEN;   //  stroke too: ends
  }                                                                                                                           //  under two show between)
}
