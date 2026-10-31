// The frame checks (docs/converter/6_checks.md, "The comparison"): an exported frame as the site drew it (the capture's
// planes) against what it was converted from (its printed planes), every box in the frame's coordinates (pt; its
// planes' pixels at SCALE from its left edge, x0).
//   checkFrame(f) -> FrameReport: {words, pictures, collisions, slots, overrun, lines}, each {n, bad}
// - words (compare/words.ts): every word of every text, in every face, a turned one in its own frame: a house word
//   whole (the area rule, its place, its weight), any other letter by letter at its printed size.
// - pictures: each figure's file drawn (some ink, at least PICTURE of the printed) and drawn as printed (SHAPE of
//   both sides' ink explained, on the graphics and lines planes at LIGHT_INK, and no piece of PIECE pt² unexplained:
//   an arrowhead, a leader; in a figure holding a picture, what a pixel's erosion leaves of it, half that: a
//   resampled picture's soft edges cross the threshold a pixel or two apart).
// - lines: the frame's rules, shapes and underlines (the graphics plane but pictures and answer space, which the site
//   rules its own way, and on a re-set frame its texts, whose underlines go where they are re-set) against the
//   print's: a line printed and not drawn, or drawn and not printed, LINE_TOL apart, of LINE_PIECE pt² or more, or
//   drawn there at another weight (thick against thin: RULE_THICK, RULE_THIN). On a
//   re-set frame a table's or shape's printed lines are taken where it stands (moved with the text re-set above it).
// - collisions: a text or slot drawn through a line or drawing (drawn lines grown by a pixel, below LINE_INK or a
//   hairline's lighter grey, as connected pieces) that its print does not touch: CROSS em² of its ink over one piece
//   fails unless the print's text is over the same piece within an em (TOL). A text's formulas are its ink too (the
//   formula plane in their drawn boxes; the print's, each one replayed where it printed), CROSS_FORMULA em² of theirs
//   failing where it runs through the line (one stroke across a hairline; a script touching a bar from one side does
//   not): a fraction's bar read as a line of its own, the formula set through it. A text set on a shape's fill as
//   printed passes wherever in the fill it is drawn; a text pushed onto a rule fails however much the print's touches
//   other lines. A text with a circled number or capital is not checked (its ring is drawing in print, text here, as in
//   the words).
// - slots: what a scheme's frame shows in each slot (scheme.js's filled()) against what it printed.
// - overrun: a line drawn past its text's width by DRIFT that meets another object or printed ink.
// - formulas: each formula as the page drew it (the blue plane) against its printed ink by the formula look (its
//   drawing in the browser and its look against the print), and its place: its start and baseline FORMULA_POS pt
//   from where printed at most; in a frame printed in another face (a Word scheme's Trebuchet MS or Times, drawn at
//   the site's widths) against its line's move (words.ts), and its start by its gap from the text before it on its
//   line, as printed, within the words' POS_MS (that text's last letter is another face's; not across designs, an
//   old paper's Times re-set in the house sans). In place, a formula's width off its print is
//   its finding where it carries words: the words of its line its width alone puts off their print (each judged against
//   where it stands with every formula at its printed width, the site's layout again: words.ts' carry) are reported
//   once, as its line's formulas' (one finding a line, their width's difference and the words carried).
// - rows (a re-set frame): each text's line and each formula alone on its line against the other objects printed on
//   its line (baselines ROW apart): down by POS_DOWN, POS_DOWN_OTHER or FORMULA_POS off theirs (those in their printed
//   design first), and where the frame keeps its printed sizes (KEEPS) its start by POS_ALONG off theirs in its own
//   container; re-setting's own moves are whole blocks', not one line's.
// Text drawn over text is not a check of its own: in place (a house frame) a word off its print fails, and re-set
// text's overlaps are the re-set check's (reset/overlaps.ts).

import { layout, metrics } from "../core/site.ts";
import type { Measure, Section, Style as LayoutStyle } from "../../site/js/core/layout.js";
import { walk } from "../../site/js/core/frame.js";
import { filled } from "../../site/js/core/scheme.js";
import { and, andNot, at, blobs, count, countIn, crop, dilate, erode, labels, LIGHT_INK, mask, or, place, rectMask, rows, sample, set, shift as shiftMask, unset, type Mask, type Plane } from "../look/ink.ts";
import { checkText, POS_ALONG, POS_DOWN, POS_DOWN_OTHER, POS_MS, TOL, type LineMove, type TextInput } from "./words.ts";
import { INK as FORMULA_INK, lookAt, PAD as PRINT_PAD, type Ink } from "../look/formula.ts";   // (FORMULA_INK: the formula look's ink)
import { CIRCLED } from "../core/chars.ts";
import { SET_WITH } from "../reset/reset.ts";
import { KEEPS } from "../text/design.ts";
import { SCALE } from "../render/layers.ts";
import type { ExportFrame } from "./original.ts";
import { r2 } from "../core/geom.ts";
import { median } from "../core/stats.ts";

export { AREA } from "./words.ts";
export const SHAPE = 0.8, PICTURE = 0.25, CROSS = 0.02, CROSS_FORMULA = 0.005, DRIFT = 2.25, LINE_INK = 110;   // (SHAPE: the formula look's; the
                                    // words' 0.93 left 13 of Higher GC's figure files failing at 81-92% of ink explained)
export const PIECE = 2;             // pt²: a piece of a picture unexplained (an arrowhead) fails it
export const LINE_TOL = 1.5, LINE_PIECE = 2;   // pt: a line this close explains a line (a CSS underline sits a point off
                                    // the printed one); pt²: a line printed and not drawn, or drawn and not printed
const MIN_INK = 20;                 // px: a picture printing less is not compared (a white shape)
const TURN_MARGIN = 1;              // em round a turned text's own frame
const LINES_INK = 180;              // a rule or shape this dark is a line (a light fill is not)
const TONE = 40;                    // grey levels: a raster picture's pixel this near the drawn one's is explained
const FORMULA_PAD = 0.3;            // em round a drawn formula's box (its glyphs reach past MathJax's box)
const FORMULA_POS = 1.0;            // pt: a formula drawn this far from where printed is off its place
const ROW = 1.0;                    // pt: a re-set frame's lines and formulas printed on one line, their baselines this close
const EDGE_TOL = 1.0;               // pt: an object or line drawn further past the frame's edge (and its marks' room) runs off it
const MARKS_ROOM = 8;               // pt: the site's room past a frame for its marks slots, a wider mark's own width (ui.js
                                    // marksRoom: "the marks reach a little past the column")
const SHEET_PAD = 22;               // pt: the site's sheet's margin round that (ui.js sheet()), past which it clips
const MOVED = 1.0;                  // pt: a re-set frame's table or shape placed this far from its print moved with the re-set
const COLUMN_BAND = 1.5;            // pt either side of a moved column boundary: its rule's ink, moved with it
export const RULE_THICK = 0.6, RULE_THIN = 0.3;   // pt eroded from either side: a rule left by RULE_THICK (some 1.5 pt or
                                    // more) beside one RULE_THIN wipes out (some 0.7 pt or less) is drawn at the wrong weight
                                    // (a ruled table's thick borders all drawn thin: )
const FORMULA_BACK = 1.5;           // em: in a frame printed in another face, the text this near before a formula places it along

/** the distance (px) back from x to a plane's nearest ink in rows y0..y1, up to `back`; null where there is none */
function inkBefore(p: Plane, x: number, y0: number, y1: number, back: number): number | null {
  const r0 = Math.max(0, Math.round(y0)), r1 = Math.min(p.h, Math.round(y1)), x1 = Math.round(x);
  for (let d = 1; d <= back && x1 - d >= 0; d++) for (let y = r0; y < r1; y++) if (p.data[y * p.w + x1 - d]! < LIGHT_INK) return d;
  return null;
}

type Box = [number, number, number, number];
type Obj = { id?: string; t: string; x?: number; y?: number; w?: number; h?: number; k?: string; part?: string | null; rot?: number; paras?: { runs: { s?: string }[]; align?: string }[];
  cols?: number[]; rows?: number[]; cells?: { r: number; c: number; children: Obj[] }[]; children?: Obj[]; size?: number; _fill?: { s?: string } | null; [k: string]: unknown };
export interface Bad { id: string; why: string; box: number[]; text?: string; area?: number; malformed?: true }   // (malformed:
                                    // content lost or misplaced, the review list's worst: not drawn, drawn empty, cut, run into a line)
export interface Check { n: number; bad: Bad[] }
export interface FrameReport { words: Check; pictures: Check; collisions: Check; slots: Check; overrun: Check; lines: Check; formulas: Check; objects: { n: number; cleared: number } }
export interface WorkFormula { page: number; box: number[]; base: number; size: number; glyphs: number[]; drawings: number[] }
export interface WorkObject { region: number; page: number; box: number[]; origin?: number[]; letters?: number[]; lb?: number[]; lh?: string; raised?: number[]; raster?: true; fill?: { s?: string };
  formulas?: WorkFormula[] }   // (lb, lh:
                                    // each letter's box about its baseline, page coordinates or a turned text's own from its origin, and its face)

export interface FrameInput {
  key: string;                      // "paper/<piece>", "ms/<frame>", "ms/head"
  frame: ExportFrame & { objects: Obj[]; marks?: string | null; spaces?: { k: string; y: number; h: number; x0: number; x1: number }[] };
  style: LayoutStyle;
  sameFace: boolean;                // printed in the face the site draws
  rebroken?: ReadonlySet<string>;   // a re-set side's texts re-broken (their lines not the print's: no place judged)
  drawn: { graphics: Plane; text: Plane; formulas?: Plane };
  printed: () => { text: Plane; lines: Plane; head?: Plane };   // (head: the lines printed just above its top, on its top rows)
  formulaInk?: (pf: WorkFormula) => Ink;   // a formula's printed ink (look/formula.ts, by replay)
  maths?: Record<string, number[][]>;      // where the page drew each text's formulas (the capture's meta)
  objects: Record<string, Box>;     // where the page drew each object (the frame's coordinates)
  work: Record<string, WorkObject>;
  slotFill?: Map<string, string>;   // a scheme frame: what each slot shows (filled())
  columns?: readonly [number, number][];   // a scheme frame's column boundaries the site moved, [x, dx] (labelcols.ts)
  onWord?: (w: { id: string; text: string; printed: Mask; drawn: Mask; unexplained: Mask; area: number; failed: boolean }) => void;   // (tools: each word's ink)
  onCollision?: (c: { id: string; printed: Mask; printedLines: Mask; drawn: Mask; drawnLines: Mask; unexplained: Mask; failed: boolean }) => void;   // (tools: each text over a line)
  onLines?: (c: { key: string; printed: Mask; drawn: Mask; unexplained: Mask; failed: boolean }) => void;   // (tools: a frame's lines)
  onPicture?: (c: { id: string; printed: Mask; drawn: Mask; unexplained: Mask; failed: boolean }) => void;  // (tools: each picture)
}

/** a run's width with a formula at its printed width (its placeholder's: the formulas' widths are theirs to report) */
const printedWidth: Measure = (run, style) => { const r = run as { tex?: string; _ph?: { w: number } }; return r.tex !== undefined && r._ph ? r._ph.w : layout.runWidth(run, style); };
const hasFormula = (o: Obj): boolean => !!o.paras?.some((p) => p.runs.some((r) => "tex" in r));

/** every object with its place in the frame (the site core's walk: a cell's in its cell, a group's in the group) */
const placed = (objs: readonly Obj[]): [Obj, number, number][] => [...walk(objs)].map(([o, ox, oy]) => [o, ox + (o.x ?? 0), oy + (o.y ?? 0)]);

const box2 = (b: readonly number[]) => b.map(r2);
/** of a picture's unexplained pixels, those whose print and drawing differ by more than TONE grey levels (the drawn
 *  pixel nearest in tone within one of it, drawn placed by dx, dy): a resampled, re-encoded picture's mid-tones cross
 *  the ink threshold apart (N5 D&M 2018 Q11's yellow spinner) */
function toneApart(un: Mask, printed: Plane, drawn: Plane, dx: number, dy: number): Mask {
  const out = and(un, un), W = printed.w, H = printed.h;
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    if (!at(out, x, y)) continue;
    const p = printed.data[y * W + x]!;
    let near = 255;
    for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) {
      const u = x - dx + i, v = y - dy + j;
      if (u >= 0 && v >= 0 && u < drawn.w && v < drawn.h) near = Math.min(near, Math.abs(p - drawn.data[v * drawn.w + u]!));
    }
    if (near <= TONE) unset(out, x, y);
  }
  return out;
}
/** a W × H crop from a whole-pixel corner (two crops of one size, wherever their boxes fall) */
const cut = (p: Plane, x: number, y: number, W: number, H: number): Plane => { const x0 = Math.floor(x), y0 = Math.floor(y); return crop(p, [x0, y0, x0 + W, y0 + H]); };
/** a plane's lines for the collisions: its ink below LINE_INK, and a hairline's lighter (below LINES_INK with paper
 *  two pixels off on both sides, across or along: a quarter-point fraction bar drawn grey at 3 px a point) but no
 *  shading (as light, but paper on one side of it at most: a speckled fill's edges, AH Physics 2015 Q11's map) */
function lineMask(p: Plane): Mask {
  const out = mask(p, LINE_INK), light = mask(p, LINES_INK);
  for (let y = 0; y < p.h; y++) for (let x = 0; x < p.w; x++) {
    const v = p.data[y * p.w + x]!;
    if (v < LINE_INK || v >= LINES_INK) continue;
    if ((!at(light, x, y - 2) && !at(light, x, y + 2)) || (!at(light, x - 2, y) && !at(light, x + 2, y))) set(out, x, y);
  }
  return out;
}
const meets = (a: readonly number[], b: readonly number[]) => a[0]! < b[2]! && b[0]! < a[2]! && a[1]! < b[3]! && b[1]! < a[3]!;

/** what a scheme's frames show in their slots, as renderScheme fills them -> slot id -> text */
export function schemeFills(q: { source: { q: number }; ms?: Record<string, { objects: Obj[]; marks?: string | null }>; ms_head?: { objects: Obj[] }; ms_style?: unknown; parts?: { label: string; marks?: number | null }[] }): Map<string, string> {
  const out = new Map<string, string>(), state = { num: `${q.source.q}.` }, order = ["q", ...(q.parts ?? []).map((p) => p.label)];
  const parts = Object.fromEntries((q.parts ?? []).map((p) => [p.label, p.marks]));
  const rank = (k: string) => (order.includes(k) ? order.indexOf(k) : order.length);
  const keys = Object.keys(q.ms ?? {}).filter((k) => q.ms![k]!.objects?.length || q.ms![k]!.marks).sort((a, b) => rank(a) - rank(b) || (a < b ? -1 : 1));
  for (const k of keys) for (const [o] of placed((filled(q.ms![k] as never, q.ms![k]!.marks, null, state, parts) as { objects: Obj[] }).objects)) if (o.t === "slot" && o.id) out.set(o.id, o._fill?.s ?? "");
  return out;
}

/** what each of a frame's checks reads: its scale and left edge (x0), the face's ascent and descent, its boxes in px,
 *  a printed page box in the frame, its printed planes (made when first wanted), its objects placed, and the report */
interface Checking {
  f: FrameInput; S: number; x0: number; A: number; D: number;
  px(b: readonly number[]): Box; toFrame(w: WorkObject, b: readonly number[]): Box;
  P(): { text: Plane; lines: Plane; head?: Plane };
  rep: FrameReport; all: [Obj, number, number][];
}
/** a re-set frame's printed line, or a formula alone on one: its move (along where judged, down), its container, its
 *  box as drawn and its printed ends along (the frame's pt), its printed size */
interface RowItem { id: string; what: string; box: number[]; base: number; move: [number | null, number]; same: boolean; formula: boolean; within: string; ends: [number, number]; size: number }

export function checkFrame(f: FrameInput): FrameReport {
  const S = SCALE, x0 = Math.min(0, f.frame.x0 ?? 0), reg = metrics("Regular"), A = reg.ascent / reg.upem, D = -reg.descent / reg.upem;
  const px = (b: readonly number[]): Box => [(b[0]! - x0) * S, b[1]! * S, (b[2]! - x0) * S, b[3]! * S];
  const toFrame = (w: WorkObject, b: readonly number[]): Box => {     // (a printed page box in the frame)
    const r = f.frame.source[w.region] ?? f.frame.source[0]!;
    return [b[0]! - r.at[0], b[1]! - r.at[1] + r.dy, b[2]! - r.at[0], b[3]! - r.at[1] + r.dy];
  };
  let printed: { text: Plane; lines: Plane; head?: Plane } | null = null;
  const P = () => (printed ??= f.printed());
  const rep: FrameReport = { words: { n: 0, bad: [] }, pictures: { n: 0, bad: [] }, collisions: { n: 0, bad: [] }, slots: { n: 0, bad: [] }, overrun: { n: 0, bad: [] }, lines: { n: 0, bad: [] }, formulas: { n: 0, bad: [] }, objects: { n: 0, cleared: 0 } };
  const all = placed(f.frame.objects);
  const c: Checking = { f, S, x0, A, D, px, toFrame, P, rep, all };
  const within = new Map<string, string>();         // (each object's container, by its origin)
  for (const [o, ox, oy] of all) if (o.id) within.set(o.id, `${r2(ox - (o.x ?? 0))},${r2(oy - (o.y ?? 0))}`);
  const moved = checkWords(c);                      // (each re-set text's lines as drawn against printed)
  // a re-set frame's rows: each of its texts' lines and each formula alone on its line, by its printed baseline, against
  // the other objects printed on its line (those in the design they printed in, else all; one in its printed design
  // against its likes only), and where the frame keeps its printed sizes (an old scheme's Times) its start against
  // theirs in its own container (a table's cell: a label column widens): moved apart from them, it fails. Re-setting
  // moves a whole block (a grid's column, what lies under a text that grew, a paragraph's lines on the site's leading),
  // not one line
  const keeps = !f.sameFace && moved.size > 0 && Math.abs(median([...moved.values()].flat().map((m) => m.s)) - 1) <= KEEPS;
  const items: RowItem[] = [];
  for (const [id, ls] of moved) for (const m of ls) items.push({ id, what: `the line "${m.text}…"`, box: m.box, base: m.base, move: [keeps && m.along ? m.move[0] : null, m.move[1]], same: m.same, formula: false, within: within.get(id)!, ends: [m.ends[0] + x0, m.ends[1] + x0], size: m.size });
  checkFormulas(c, moved, keeps, within, items);
  checkRows(c, items, moved.size ? median([...moved.values()].flat().map((m) => m.s)) : 1);
  checkPictures(c);
  checkLines(c);
  checkCollisions(c);
  checkSlots(c);
  checkOverrun(c);
  return rep;
}

/** the words: every text's, a turned one's in its own frame (its planes sampled along its line) -> each re-set
 *  text's lines' moves */
function checkWords(c: Checking): Map<string, LineMove[]> {
  const { f, S, A, D, px, toFrame, P, rep, all } = c;
  const moved = new Map<string, LineMove[]>();
  const sides = () => ({ printedText: P().text, printedLines: P().lines, drawnText: f.drawn.text, drawnGraphics: f.drawn.graphics });
  for (const [o, ox, oy] of all) {
    if (o.t !== "text" || !o.id) continue;
    const w = f.work[o.id];
    if (!w?.letters || !w.lb || !w.lh) continue;
    const words = layout.wordsOf(o as Section, f.style);
    let t: TextInput, lines: ReturnType<typeof layout.place> | null = null;
    if (o.rot === undefined) {
      let carry: number[][] | undefined;              // (in place: each word against where it stands with every formula at
      if (hasFormula(o)) {                            //  its printed width, the site's layout again)
        const asPrinted = layout.wordsOf(o as Section, f.style, printedWidth);
        if (asPrinted.length === words.length && asPrinted.every((ln, l) => ln.length === words[l]!.length)) {
          carry = words.map((ln, l) => ln.map((wd, k) => wd.x0 - asPrinted[l]![k]!.x0));
          lines = layout.place(o as Section, f.style);
        }
      }
      const tracked = ((o as { paras?: { track?: number; runs?: { track?: number }[] }[] }).paras ?? []).some((p) => p.track || p.runs?.some((r) => r.track));
      t = { id: o.id, words, lb: w.lb, lh: w.lh, raised: w.raised, sides: sides(), scale: S, sameFace: f.sameFace, carry, A, D, onWord: f.onWord,
        ...(f.sameFace || f.rebroken?.has(o.id) ? {} : { reset: { along: !tracked } }),
        printedPx: (b) => px(toFrame(w, b)), drawnPx: (b) => px([ox + b[0]!, oy + b[1]!, ox + b[2]!, oy + b[3]!]), drawnBox: (b) => [ox + b[0]!, oy + b[1]!, ox + b[2]!, oy + b[3]!] };
    } else {
      if (!w.origin) continue;
      const a = (o.rot * Math.PI) / 180, u: [number, number] = [Math.cos(a), Math.sin(a)], v: [number, number] = [-Math.sin(a), Math.cos(a)], m = TURN_MARGIN * f.style.size;
      const ends = words.flat(), lu = Array.from({ length: w.lb.length >> 2 }, (_, k) => w.lb![4 * k + 2]!), lv = Array.from({ length: w.lb.length >> 2 }, (_, k) => w.lb![4 * k + 3]!);
      const W = Math.ceil((Math.max(o.w ?? 0, ...ends.map((e) => e.x1), ...lu) + 2 * m) * S), H = Math.ceil((Math.max(0, ...ends.map((e) => e.baseline + D * e.size), ...lv) + 2 * m) * S);
      const at0 = px(toFrame(w, [w.origin[0]!, w.origin[1]!, w.origin[0]!, w.origin[1]!])), d0 = px([ox, oy, ox, oy]);
      const turned = (p: Plane, c: Box) => sample(p, c[0] - m * S * (u[0] + v[0]), c[1] - m * S * (u[1] + v[1]), u, v, W, H);   // (its own frame, m pt round)
      const local = (b: readonly number[]): Box => [(b[0]! + m) * S, (b[1]! + m) * S, (b[2]! + m) * S, (b[3]! + m) * S];
      t = { id: o.id, words, lb: w.lb, lh: w.lh, raised: w.raised, scale: S, sameFace: f.sameFace, A, D, onWord: f.onWord, printedPx: local, drawnPx: local, drawnBox: () => f.objects[o.id!] ?? [ox, oy, ox, oy],
        sides: { printedText: turned(P().text, at0), printedLines: turned(P().lines, at0), drawnText: turned(f.drawn.text, d0), drawnGraphics: turned(f.drawn.graphics, d0) } };
    }
    const r = checkText(t);
    if (r.lines.length && o.rot === undefined) moved.set(o.id, r.lines);
    rep.words.n += r.n; rep.words.bad.push(...r.bad);
    if (r.n) { rep.objects.n++; if (!r.bad.length) rep.objects.cleared++; }
    if (lines) for (const l of new Set(r.carried.map((c) => c.line))) {   // (the words a line's formulas carry: one finding,
      const fs = lines[l]!.runs.filter(({ run }) => "tex" in run), moved = r.carried.filter((c) => c.line === l);   //  the formulas')
      const d = fs.reduce((s, { run, width }) => s + width - printedWidth(run, f.style), 0), most = fs.reduce((a, b) => (Math.abs(b.width - printedWidth(b.run, f.style)) > Math.abs(a.width - printedWidth(a.run, f.style)) ? b : a));
      rep.formulas.bad.push({ id: o.id, why: `${fs.length > 1 ? "formulas" : "formula"} drawn ${r2(Math.abs(d))} pt ${d > 0 ? "wider" : "narrower"} than printed, carrying ${moved.length} word${moved.length > 1 ? "s" : ""} of the line along`,
        box: box2([ox + most.x, oy + lines[l]!.baseline - f.style.size, ox + most.x + most.width, oy + lines[l]!.baseline]) });
    }
  }
  return moved;
}

/** the formulas: each as the page drew it against its print, and its place; those alone on a line among the rows' items */
function checkFormulas(c: Checking, moved: ReadonlyMap<string, LineMove[]>, keeps: boolean, within: ReadonlyMap<string, string>, items: RowItem[]): void {
  const { f, toFrame, rep, all } = c;
  // formulas: each as the page drew it (the blue plane) against its print, aligned by the formula look, and in place
  // its place in its text (a re-set text's: against its line's move; one alone on its line, against its printed line's)
  if (!f.drawn.formulas || !f.formulaInk) return;
  const drawnFormulas = Object.values(f.maths ?? {}).flat();   // (every formula the page drew in the frame)
  for (const [o] of all) {
    const fw = o.id ? f.work[o.id]?.formulas : undefined, drawnBoxes = o.id ? f.maths?.[o.id] : undefined, w = o.id ? f.work[o.id] : undefined;
    if (!fw || !drawnBoxes || !w || o.rot !== undefined) continue;
    const { leads, sizes } = formulaRuns(o, f.style);
    fw.forEach((pf, i) => {
      const b = drawnBoxes[i];
      rep.formulas.n++;
      if (!b) { rep.formulas.bad.push({ id: o.id!, why: "formula not drawn", box: box2(toFrame(w, pf.box)), malformed: true }); return; }
      const size = sizes[i] ?? pf.size, look = formulaLook(c, b, pf, size, drawnFormulas);
      if (!look.ok) rep.formulas.bad.push({ id: o.id!, why: `formula drawn unlike its print: ${look.why}`, box: box2(b.slice(0, 4)) });
      formulaPlace(c, o.id!, w, pf, b, size, leads[i]!, { moved, keeps, within, items });
    });
  }
}

/** each formula run of a text: whether it is the first run of a line of its text, and its size */
function formulaRuns(o: Obj, style: FrameInput["style"]): { leads: boolean[]; sizes: number[] } {
  const leads: boolean[] = [], sizes: number[] = [];
  for (const para of (o as { paras?: { runs?: { tex?: string; lb?: number; s?: string }[] }[] }).paras ?? []) {
    let first = true;
    for (const r of para.runs ?? []) {
      if (r.lb) { first = true; continue; }
      if (r.tex !== undefined) { leads.push(first); sizes.push(layout.size(r, style)); }
      if (r.tex !== undefined || (r.s && r.s.trim())) first = false;
    }
  }
  return { leads, sizes };
}

/** a formula's look: its ink as drawn (another formula within its pad left out: the next line's in a scheme's cell;
 *  sampled at its printed size where drawn at another) against its printed ink, both where the capture shows it */
function formulaLook(ck: Checking, b: number[], pf: WorkFormula, size: number, drawnFormulas: readonly number[][]): ReturnType<typeof lookAt> {
  const { f, S, px } = ck, pad = FORMULA_PAD * size, base = b[1]! + b[4]!;
  const cb = px([b[0]! - pad, b[1]! - pad, b[2]! + pad, b[3]! + pad]), c = crop(f.drawn.formulas!, cb), own = px(b);
  const cx0 = Math.floor(cb[0]), cy0 = Math.floor(cb[1]), half = (pad / 2) * S;
  for (const ob of drawnFormulas) {               // (another formula drawn within its pad, the next line's in a scheme's
    if (ob === b) continue;                       //  cell: its box and half the pad round it no ink of this one's, but
    const r = px(ob);                             //  where this one's own box is; its print is its own glyphs alone)
    for (let y = Math.max(0, Math.floor(r[1] - half) - cy0); y < Math.min(c.h, Math.ceil(r[3] + half) - cy0); y++) {
      for (let x = Math.max(0, Math.floor(r[0] - half) - cx0); x < Math.min(c.w, Math.ceil(r[2] + half) - cx0); x++) {
        const X = x + cx0, Y = y + cy0;
        if (!(X >= own[0] && X < own[2] && Y >= own[1] && Y < own[3])) c.data[y * c.w + x] = 255;
      }
    }
  }
  let ink: Ink = { w: c.w, h: c.h, data: Uint8Array.from(c.data, (v) => (v < FORMULA_INK ? 1 : 0)), base: (base - (b[1]! - pad)) * S };
  if (Math.abs(size / pf.size - 1) > 0.005) {     // (one drawn at another size, a group's fitted: sampled at its printed)
    const k = pf.size / size, W = Math.max(1, Math.round(c.w * k)), H = Math.max(1, Math.round(c.h * k)), sm = sample(c, 0, 0, [1 / k, 0], [0, 1 / k], W, H);
    ink = { w: W, h: H, data: Uint8Array.from(sm.data, (v) => (v < FORMULA_INK ? 1 : 0)), base: ink.base * k };
  }
  const vis0 = Math.max(0, -cy0), vis1 = Math.min(c.h, f.drawn.formulas!.h - cy0), kk = ink.h / Math.max(c.h, 1);
  let printedInk = f.formulaInk!(pf);
  if (vis0 > 0 || vis1 < c.h) {                   // (a formula reaching past the frame's capture, a tall fraction on its first
    const top = vis0 * kk - ink.base, bottom = vis1 * kk - ink.base, pi = printedInk;   //  line: both sides compared where
    const data = Uint8Array.from(pi.data);                                              //  the capture shows it)
    for (let y = 0; y < pi.h; y++) if (y - pi.base < top || y - pi.base >= bottom) data.fill(0, y * pi.w, (y + 1) * pi.w);
    printedInk = { ...pi, data };
  }
  return lookAt(printedInk, ink, pf.size, S);
}

/** a formula's place: where drawn in the frame against where printed (a re-set text's against its line's move; one
 *  alone on its line, an item of its printed line for the rows) */
function formulaPlace(ck: Checking, id: string, w: WorkObject, pf: WorkFormula, b: number[], size: number, lead: boolean,
  rows: { moved: ReadonlyMap<string, LineMove[]>; keeps: boolean; within: ReadonlyMap<string, string>; items: RowItem[] }): void {
  const { f, S, x0, toFrame, P, rep } = ck, base = b[1]! + b[4]!;
  const at = toFrame(w, [pf.box[0]!, pf.base, pf.box[0]!, pf.base]), near = (m: LineMove) => Math.abs(m.base - at[1]);   // (a re-set
  const line = f.sameFace ? undefined : rows.moved.get(id)?.filter((m) => near(m) < 0.5 * pf.size).sort((a, c) => near(a) - near(c))[0];   //  one's: its line's)
  const ref: [number | null, number] | null = f.sameFace ? [0, 0] : line ? [line.along ? line.move[0] : null, line.move[1]] : null;
  if (!f.sameFace && !line && !f.rebroken?.has(id)) { const pb = toFrame(w, pf.box); rows.items.push({ id, what: "formula", box: box2(b.slice(0, 4)), base: at[1],
    move: [rows.keeps && lead ? b[0]! - at[0] : null, base - at[1]], same: false, formula: true, within: rows.within.get(id)!, ends: [pb[0], pb[2]], size: pf.size }); }
  if (!ref || f.rebroken?.has(id)) return;
  const dy = base - at[1] - ref[1];
  let dx = ref[0] === null ? 0 : b[0]! - at[0] - ref[0];
  if (!f.sameFace && !lead && ref[0] !== null) {  // (its text drawn in another face, at the site's widths: along its line,
    const back = Math.round(FORMULA_BACK * size * S);   //  its gap from the text before it; one starting a line of its text
                                                        //  stands where its text is placed: the ink before it another's)
    const band = (y: number) => [(y - 0.6 * size) * S, y * S] as const;
    const drawnGap = inkBefore(f.drawn.text, (b[0]! - x0) * S, ...band(base), back), printedGap = inkBefore(P().text, (at[0] - x0) * S, ...band(at[1]), back);
    if (drawnGap !== null && printedGap !== null) dx = (drawnGap - printedGap) / S;
  }
  if (f.sameFace ? Math.hypot(dx, dy) > FORMULA_POS : Math.abs(dx) > POS_MS || Math.abs(dy) > (line && !line.same ? POS_DOWN_OTHER : FORMULA_POS))   // (a letter's ink
    rep.formulas.bad.push({ id, why: `formula drawn ${r2(dx)} pt along and ${r2(dy)} pt down from its printed place${f.sameFace ? "" : ` on its line (along: ${lead ? "from its line's start" : "from the text before it"})`}`, box: box2(b.slice(0, 4)) });   //  in another face: the words' POS_MS)
}

const GAP_EDGE = 0.5;               // pt: a gap's edges left out of its ink (its two sides' own)
/** printed ink (either plane, or the lines plane alone: drawings) in a box of the frame (pt) */
function inkIn(c: Checking, b: readonly number[], drawings = false): boolean {
  if (b[2]! <= b[0]!) return false;
  const r = c.px(b);
  for (const pl of drawings ? [c.P().lines] : [c.P().text, c.P().lines])
    for (let y = Math.max(0, Math.floor(r[1])); y < Math.min(pl.h, Math.ceil(r[3])); y++)
      for (let x = Math.max(0, Math.floor(r[0])); x < Math.min(pl.w, Math.ceil(r[2])); x++) if (pl.data[y * pl.w + x]! < LIGHT_INK) return true;
  return false;
}

const TICK_LINE = /^the line "[✓✗]/, TICK_DROP = 0.25;   // em: a tick in a design the site has not (old Higher 2010-11's, its font unknown)
                                    // prints this much lower than sqa-font's: the character right, its ink no measure of its place
/** a re-set frame's rows: each line or lone formula against the rest of its printed line, and against what was printed
 *  just before it on that line in its container (within the re-set's SET_WITH, nothing printed between: set with it, an
 *  equation's arrow its own text), their gap as drawn against as printed (POS_ALONG, and the gap's own share of the
 *  re-set scale, s: the frame's letters' median), where the line before is not judged along (re-setting moves what
 *  follows only such a line: reset.ts alongLines):  */
function checkRows(c: Checking, items: RowItem[], s: number): void {
  const { rep } = c;
  items.sort((a, b) => a.base - b.base);
  for (let i = 0; i < items.length;) {                // (a printed line: baselines ROW apart at most from its first)
    let k = i;
    while (k < items.length && items[k]!.base - items[i]!.base <= ROW) k++;
    const row = items.slice(i, k);
    for (const it of row) {
      const others = row.filter((o) => o.id !== it.id), ref = others.some((o) => o.same) ? others.filter((o) => o.same) : it.same ? [] : others;
      if (!ref.length) continue;                      // (one in its printed design: against its likes only)
      const xs = ref.flatMap((o) => (o.move[0] === null || o.within !== it.within ? [] : [o.move[0]])), dx = it.move[0] !== null && xs.length ? it.move[0] - median(xs) : 0;
      const dy = it.move[1] - median(ref.map((o) => o.move[1])), held = it.formula ? FORMULA_POS : it.same && ref.every((o) => o.same) ? POS_DOWN : POS_DOWN_OTHER;
      const down = !it.same && TICK_LINE.test(it.what) ? Math.max(held, TICK_DROP * it.size) : held;
      if (Math.abs(dx) < POS_ALONG && Math.abs(dy) < down) continue;
      const why = `${it.what} drawn ${Math.abs(dx) / POS_ALONG >= Math.abs(dy) / down ? `${r2(Math.abs(dx))} pt ${dx > 0 ? "right" : "left"} of` : `${r2(Math.abs(dy))} pt ${dy > 0 ? "below" : "above"}`} the rest of its printed line`;
      (it.formula ? rep.formulas : rep.words).bad.push(it.formula ? { id: it.id, why, box: it.box } : { id: it.id, text: it.what, box: it.box, why });
    }
    const along = [...row].sort((a, b) => a.ends[0] - b.ends[0]);
    for (const [n, it] of along.entries()) {
      const prev = along.slice(0, n).reverse().find((o) => o.id !== it.id && o.within === it.within);
      if (!prev || prev.move[0] !== null) continue;   // (the line before held to its printed place, judged along above: what
                                                      //  follows keeps its own place, as re-setting leaves it)
      const printed = it.ends[0] - prev.ends[1], drawn = it.box[0]! - prev.box[2]!;
      if (printed < -1 || printed > SET_WITH * prev.size || Math.abs(drawn - printed) < POS_ALONG + Math.abs(printed * (s - 1))) continue;
      if (inkIn(c, [prev.ends[1] + GAP_EDGE, it.base - 0.7 * it.size, it.ends[0] - GAP_EDGE, it.base + 0.2 * it.size])) continue;   // (something
                                                      //  printed between: not set together, a structure's bond)
      if (inkIn(c, [it.ends[0] - GAP_EDGE, it.base - 0.8 * it.size - GAP_EDGE, it.ends[1] + GAP_EDGE, it.base + 0.25 * it.size + GAP_EDGE], true)) continue;   // (a drawing
                                                      //  meeting it: where the drawing puts it, an atom on its bond: the re-set's drawnAt)
      const why = `${it.what} drawn ${r2(Math.abs(drawn - printed))} pt ${drawn > printed ? "further from" : "nearer"} what is printed before it on its line (${r2(drawn)} pt, printed ${r2(printed)})`;
      if (!(it.formula ? rep.formulas : rep.words).bad.some((b) => b.id === it.id)) (it.formula ? rep.formulas : rep.words).bad.push(it.formula ? { id: it.id, why, box: it.box } : { id: it.id, text: it.what, box: it.box, why });
    }
    i = k;
  }
}

/** the pictures */
function checkPictures(c: Checking): void {
  const { f, S, x0, px, toFrame, P, rep, all } = c;
  for (const [o, ox, oy] of all) {
    if (o.t !== "img" || !o.id || !f.work[o.id]) continue;
    const pb = px(toFrame(f.work[o.id]!, f.work[o.id]!.box)), db = px([ox, oy, ox + (o.w ?? 0), oy + (o.h ?? 0)]);
    const W = Math.ceil(Math.max(pb[2] - pb[0], db[2] - db[0])), H = Math.ceil(Math.max(pb[3] - pb[1], db[3] - db[1]));
    const ma = mask(cut(P().lines, pb[0], pb[1], W, H), LIGHT_INK), mb = mask(cut(f.drawn.graphics, db[0], db[1], W, H), LIGHT_INK);
    const na = count(ma), nb = count(mb), at = box2([ox, oy, ox + (o.w ?? 0), oy + (o.h ?? 0)]);
    if (na < MIN_INK) continue;
    rep.pictures.n++;
    if (nb < PICTURE * na) { rep.pictures.bad.push({ id: o.id, box: at, why: `picture drawn empty or faint (${nb} px of ink, ${na} printed)`, malformed: true }); continue; }
    const fit = place(ma, mb, { dx: 3, dy: 3, tol: 2 }), share = 1 - fit.cost / Math.max(1, fit.ink), raster = !!f.work[o.id]!.raster;
    const apart = raster ? toneApart(fit.unexplained, cut(P().lines, pb[0], pb[1], W, H), cut(f.drawn.graphics, db[0], db[1], W, H), fit.dx, fit.dy) : fit.unexplained;
    const piece = blobs(raster ? erode(apart, 1) : apart, Math.ceil(PIECE * S * S * (raster ? 0.5 : 1)))[0];   // (a picture's soft edges
                                    // cross the threshold apart where resampled: its pieces by what a pixel's erosion leaves)
    f.onPicture?.({ id: o.id, printed: ma, drawn: shiftMask(mb, fit.dx, fit.dy), unexplained: fit.unexplained, failed: share < SHAPE || !!piece });
    if (share < SHAPE) rep.pictures.bad.push({ id: o.id, box: at, why: `picture drawn unlike its print (${Math.round(share * 100)}% of its ink explained)` });
    else if (piece) rep.pictures.bad.push({ id: o.id, box: box2([(Math.floor(pb[0]) + piece.box[0]) / S + x0, (Math.floor(pb[1]) + piece.box[1]) / S, (Math.floor(pb[0]) + piece.box[2]) / S + x0, (Math.floor(pb[1]) + piece.box[3]) / S]),
      why: `a piece of the picture not drawn as printed (${piece.area} px)` });
  }
}

/** the lines */
function checkLines(c: Checking): void {
  const { f, S, x0, px, toFrame, P, rep, all } = c;
  // lines: the frame's rules, shapes and underlines as drawn against the print's, pictures and answer space aside
  {
    const pl = P().lines, dg = f.drawn.graphics, W = Math.min(pl.w, dg.w), H = Math.min(pl.h, dg.h), tol = Math.round(LINE_TOL * S);
    const keep: Plane = { w: W, h: H, data: new Uint8Array(W * H) };   // (0: compared; 255: a picture's or answer space's)
    const blank = (b: Box) => {                       // (cut to the plane: a range's negative end would count from the array's end)
      const x0 = Math.max(0, Math.floor(b[0]) - tol), x1 = Math.min(W, Math.ceil(b[2]) + tol);
      if (x1 > x0) for (let y = Math.max(0, Math.floor(b[1]) - tol); y < Math.min(H, Math.ceil(b[3]) + tol); y++) keep.data.fill(255, y * W + x0, y * W + x1);
    };
    for (const [o, ox, oy] of all) if (o.t === "img") { blank(px([ox, oy, ox + (o.w ?? 0), oy + (o.h ?? 0)])); if (o.id && f.work[o.id]) blank(px(toFrame(f.work[o.id]!, f.work[o.id]!.box))); }
    if (!f.sameFace) for (const [o] of all) if (o.t === "text" && o.id) {   // (re-set text: its underlines go where it is re-set)
      if (f.objects[o.id]) blank(px(f.objects[o.id]!));
      if (f.work[o.id]) blank(px(toFrame(f.work[o.id]!, f.work[o.id]!.box)));
    }
    for (const sp of f.frame.spaces ?? []) blank(px([sp.x0, sp.y, sp.x1, sp.y + sp.h]));
    const inside = mask(keep), drawn = mask(crop(dg, [0, 0, W, H]), LINES_INK), md = and(drawn, inside), deep = Math.max(H, pl.h);
    let mp = mask(crop(pl, [0, 0, W, deep]), LINES_INK);   // (blanked after its moves, as the drawn lines are where they stand;
    for (const [x, dx] of f.columns ?? []) {              //  a column rule its labels' column widened moved: the band round
      const r = rectMask(W, deep, Math.round((x - x0 - COLUMN_BAND) * S), 0, Math.round(2 * COLUMN_BAND * S), deep);   //  it moved with it)
      mp = or(andNot(mp, r), shiftMask(and(mp, r), Math.round(dx * S), 0));
    }
    if (!f.sameFace && f.key !== "ms/head") for (const [o, ox, oy] of all) {   //  all the print's depth: a rule moved up from
      if ((o.t !== "table" && o.t !== "shape") || !o.id || !f.work[o.id]) continue;   //  below the drawn foot. Re-set: a table or
      const at = toFrame(f.work[o.id]!, f.work[o.id]!.box), pb = px(at);               //  shape moved with what was re-set above it,
      if (Math.abs(ox - at[0]) < MOVED && Math.abs(oy - at[1]) < MOVED) continue;      //  MOVED pt or more: its printed lines where
      const dx = Math.round((ox - at[0]) * S), dy = Math.round((oy - at[1]) * S);      //  the export places it)
      const r = rectMask(W, deep, pb[0] - tol, pb[1] - tol, pb[2] - pb[0] + 2 * tol, pb[3] - pb[1] + 2 * tol);
      mp = or(andNot(mp, r), shiftMask(and(mp, r), dx, dy));
    }
    const printed = rows(mp, H);                          // (what is judged lies outside the blanks; what explains it, anywhere:
    mp = and(printed, inside);                            //  a blank's edge cuts a rule printed and drawn a pixel apart differently)
    if (count(mp) || count(md)) {
      rep.lines.n++;
      const head = P().head, above = head ? mask(crop(head, [0, 0, W, H]), LINES_INK) : null;   // (a rule its region starts under:
      const missing = andNot(mp, dilate(drawn, tol)), extra = andNot(md, dilate(above ? or(printed, above) : printed, tol)), was = rep.lines.bad.length;   //  it explains a rule drawn on its top)
      // (a rule printed thick and drawn thin, or the other way: what survives eroding by RULE_THICK on one side, near
      //  the other's line, which eroding by RULE_THIN wipes out)
      const thick = Math.round(RULE_THICK * S), thin = Math.round(RULE_THIN * S), hp = erode(mp, thick), hd = erode(md, thick);
      const fat = (heavy: Mask, other: Mask) => andNot(and(heavy, dilate(other, tol)), dilate(erode(other, thin), tol));
      const pThick = count(hp) ? fat(hp, drawn) : null, dThick = count(hd) ? fat(hd, printed) : null;
      for (const [m, what] of [[missing, "printed here is not drawn"], [extra, "drawn here is not printed"], [pThick, "printed thick is drawn thin"], [dThick, "drawn thick is printed thin"]] as const)
        if (m) for (const b of blobs(m, Math.ceil(LINE_PIECE * S * S))) rep.lines.bad.push({ id: "", box: box2([b.box[0] / S + x0, b.box[1] / S, b.box[2] / S + x0, b.box[3] / S]), why: `a line ${what} (${b.area} px)` });
      f.onLines?.({ key: f.key, printed: mp, drawn: md, unexplained: or(missing, extra), failed: rep.lines.bad.length > was });
    }
  }
}

/** the collisions */
function checkCollisions(c: Checking): void {
  const { f, S, all, rep } = c;
  // collisions (a text's formulas with it: the page's formula plane in their drawn boxes, the print's by each one's replay)
  const em = f.style.size * S;
  let overD: Mask | null = null, overF: Mask | null = null, lineInk: Mask | null = null;
  const lines = () => (lineInk ??= dilate(lineMask(f.drawn.graphics), 1));
  const cross = CROSS * em * em, crossF = CROSS_FORMULA * em * em;
  for (const [o] of all) {
    if ((o.t !== "text" && o.t !== "slot") || !o.id || !f.objects[o.id] || !f.work[o.id]) continue;
    if (o.paras?.some((p) => p.runs.some((r) => CIRCLED.test(r.s ?? "")))) continue;   // (a circled number or capital: the print's ring is drawing, sqa-font's text)
    rep.collisions.n++;
    const w = f.work[o.id]!, db = c.px(f.objects[o.id]!);
    overD ??= and(mask(f.drawn.text), lines());
    const fd = f.drawn.formulas && w.formulas ? (f.maths?.[o.id] ?? []).map((b) => c.px(b)) : [];   // (its formulas as drawn)
    if (fd.length) overF ??= and(mask(f.drawn.formulas!, FORMULA_INK), lines());
    if (countIn(overD, db) < cross && !fd.some((b) => countIn(overF!, b) >= crossF)) continue;   // (most texts: no ink over a line at all)
    textCollision(c, o.id, w, db, fd);
  }
}

/** a text whose drawn ink (its formulas' too) lies over a line or drawing: each line it is over, and how much, failing
 *  where the print's text is over no part of the same line within an em (one window round every box, an em more: the
 *  lines are where they printed on both sides) */
function textCollision(c: Checking, id: string, w: WorkObject, db: Box, fd: readonly Box[]): void {
  const { f, S, px, toFrame, P, rep } = c, em = f.style.size * S, tolPx = Math.round(TOL * S), near = Math.round(em);
  const cross = CROSS * em * em, crossF = CROSS_FORMULA * em * em, pb = px(toFrame(w, w.box));
  const fp = fd.length ? w.formulas!.map((pf) => { const pad = PRINT_PAD * pf.size; return px(toFrame(w, [pf.box[0]! - pad, pf.box[1]! - pad, pf.box[2]! + pad, pf.box[3]! + pad])); }) : [];
  const boxes = [db, pb, ...fd, ...fp], wx = Math.floor(Math.min(...boxes.map((b) => b[0]))) - near, wy = Math.floor(Math.min(...boxes.map((b) => b[1]))) - near;
  const W = Math.ceil(Math.max(...boxes.map((b) => b[2]))) + near - wx, H = Math.ceil(Math.max(...boxes.map((b) => b[3]))) + near - wy;
  const side = (text: Plane, lines: Plane, b: Box, formulas: (own: Mask) => void) => {
    const t = mask(cut(text, wx, wy, W, H)), l = dilate(lineMask(cut(lines, wx, wy, W, H)), 1);
    const own = and(t, rectMask(t.w, t.h, b[0] - wx, b[1] - wy, b[2] - b[0], b[3] - b[1]));   // (its own box's: not a neighbour's)
    formulas(own);
    return { t: own, l, over: and(own, l) };
  };
  const fOwn = rectMask(W, H, 0, 0, 0, 0);          // (its formulas' drawn ink alone)
  const d = side(f.drawn.text, f.drawn.graphics, db, (own) => {
    if (!fd.length) return;
    const m = mask(cut(f.drawn.formulas!, wx, wy, W, H), FORMULA_INK);
    for (const b of fd) for (let y = Math.max(0, Math.floor(b[1]) - wy); y < Math.min(H, Math.ceil(b[3]) - wy); y++)
      for (let x = Math.max(0, Math.floor(b[0]) - wx); x < Math.min(W, Math.ceil(b[2]) - wx); x++) if (at(m, x, y)) { set(own, x, y); set(fOwn, x, y); }
  });
  const printedSide = () => side(P().text, P().lines, pb, (own) => {
    if (!fp.length || !f.formulaInk) return;
    w.formulas!.forEach((pf, i) => {                 // (each formula's printed ink, replayed, where it printed)
      const ink = f.formulaInk!(pf), x0 = Math.floor(fp[i]![0]) - wx, y0 = Math.floor(fp[i]![1]) - wy;
      for (let y = 0; y < ink.h; y++) for (let x = 0; x < ink.w; x++) {
        const X = x + x0, Y = y + y0;
        if (ink.data[y * ink.w + x] && X >= 0 && Y >= 0 && X < W && Y < H) set(own, X, Y);
      }
    });
  });
  const part = labels(d.l), touched = new Map<number, { area: number; formula: number; box: Box }>();
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {   // (each line or drawing the drawn text is over, and how much: its
    if (!at(d.over, x, y)) continue;                           //  formulas' ink apart; through it, a touch from one side is spacing)
    const k = part[y * W + x]!, t = touched.get(k), fm = at(fOwn, x, y) ? 1 : 0;
    if (!t) touched.set(k, { area: 1, formula: fm, box: [x, y, x + 1, y + 1] });
    else { t.area++; t.formula += fm; t.box = [Math.min(t.box[0], x), Math.min(t.box[1], y), Math.max(t.box[2], x + 1), Math.max(t.box[3], y + 1)]; }
  }
  let worst = 0, p: ReturnType<typeof side> | null = null, pNear: Mask | null = null, raw: Mask | null = null;
  const bad = new Set<number>();
  for (const [k, t] of touched) {
    const through = (ink: Mask, past: number) => crosses(part, (raw ??= lineMask(cut(f.drawn.graphics, wx, wy, W, H))), ink, W, H, k, t.box, past);
    if (!(t.area >= cross && through(d.t, 1)) && !(t.formula >= crossF && through(fOwn, 2))) continue;
    p ??= printedSide(); pNear ??= dilate(p.over, tolPx);
    let printed = false;                               // (the print's text over the same line or drawing, within an em)
    for (let y = Math.max(0, t.box[1] - near); y < Math.min(H, t.box[3] + near) && !printed; y++) for (let x = Math.max(0, t.box[0] - near); x < Math.min(W, t.box[2] + near); x++)
      if (part[y * W + x] === k && at(pNear, x, y)) { printed = true; break; }
    if (!printed) { worst = Math.max(worst, t.area); bad.add(k); }
  }
  if (f.onCollision) {
    const unexplained = and(d.over, d.over);           // (a copy: the ink over the pieces that failed)
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (at(unexplained, x, y) && !bad.has(part[y * W + x]!)) unset(unexplained, x, y);
    p ??= printedSide();
    f.onCollision({ id, printed: p.t, printedLines: p.l, drawn: d.t, drawnLines: d.l, unexplained, failed: worst > 0 });
  }
  if (worst) rep.collisions.bad.push({ id, box: box2(f.objects[id]!), why: `runs into a line or a drawing (${worst} px of ink over one its print does not touch)`, malformed: true });
}

/** ink through a line (piece c of the labels part), not touching it from one side: in a row or column across it, ink on
 *  it and `past` pixels past both its edges (the piece's own extent: a bar lies along, a modulus bar stands) */
function crosses(part: ArrayLike<number>, raw: Mask, ink: Mask, W: number, H: number, c: number, b: Box, past: number): boolean {
  let x0 = W, y0 = H, x1 = 0, y1 = 0;
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (part[y * W + x] === c) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
  const along = x1 - x0 >= y1 - y0, xy = (u: number, v: number): [number, number] => (along ? [u, v] : [v, u]);
  const [u0, u1, v0, v1] = along ? [b[0], b[2], b[1] - 3, b[3] + 3] : [b[1], b[3], b[0] - 3, b[2] + 3];
  for (let u = u0; u < u1; u++) {
    let lo = -1, hi = -1, on = false;
    for (let v = v0; v <= v1; v++) {
      const [x, y] = xy(u, v);
      if (x < 0 || y < 0 || x >= W || y >= H || part[y * W + x] !== c || !at(raw, x, y)) continue;
      if (lo < 0) lo = v;
      hi = v; on ||= at(ink, x, y);
    }
    if (on && at(ink, ...xy(u, lo - past)) && at(ink, ...xy(u, hi + past))) return true;
  }
  return false;
}

/** the slots */
function checkSlots(c: Checking): void {
  const { f, rep, all } = c;
  // slots (a scheme's: what it shows against what it printed; a label in any case, the site's labels being the paper's,
  // an old scheme's "A" for (a) or a modern one's "(c)" for (C))
  const plain = (s: string) => s.replace(/\s/g, "").replace(/^\(|\)$/g, "").replace(/[.•●+]+$/, "").replace(/^\(|\)$/g, "");
  if (f.slotFill) for (const [o] of all) {
    if (o.t !== "slot" || !o.id || !f.work[o.id]?.fill) continue;
    const shown = f.slotFill.get(o.id) ?? "", printedText = f.work[o.id]!.fill!.s ?? "";
    if (o.k === "num" && !shown) continue;              // (a number shown once, in the first frame)
    rep.slots.n++;
    const same = o.k === "label" ? plain(shown).toLowerCase() === plain(printedText).toLowerCase() : plain(shown) === plain(printedText);
    if (!same) rep.slots.bad.push({ id: o.id, box: box2(f.objects[o.id] ?? [o.x ?? 0, o.y ?? 0, o.x ?? 0, o.y ?? 0]), why: `shows "${shown}", printed "${printedText}"` });
  }
}

/** what is drawn past the frame's edge and its marks' room (the site's sheet clips at its margin, SHEET_PAD past that:
 *  what lies further is lost, malformed, though the capture draws it whole: ) */
const pastEdge = (d: number, room: number) => `${r2(d)} pt past the frame's edge${clipped(d, room) ? ", past the sheet's margin: the site cuts it" : ""}`;
const clipped = (d: number, room: number) => d > room + SHEET_PAD;

/** the overrun */
function checkOverrun(c: Checking): void {
  const { f, A, D, px, P, rep, all } = c;
  let room = MARKS_ROOM;                              // (the marks' room: a wider mark's own, History's "12")
  for (const [o] of all) if (o.t === "slot" && o.k === "marks" && o.id && f.objects[o.id]) room = Math.max(room, f.objects[o.id]![2] - f.frame.w);
  for (const [o] of all) {                            // (an object drawn past the frame's edge; a text's lines below)
    const b = o.id && o.t !== "text" ? f.objects[o.id] : undefined;
    if (b && b[2] > f.frame.w + room + EDGE_TOL) rep.overrun.bad.push({ id: o.id!, box: box2([f.frame.w, b[1], b[2], b[3]]), why: `drawn ${pastEdge(b[2] - f.frame.w, room)}`, ...(clipped(b[2] - f.frame.w, room) ? { malformed: true as const } : {}) });
  }
  // overrun: a line past its text's width that meets something, or past the frame's edge
  for (const [o, ox, oy] of all) {
    if (o.t !== "text" || !o.id || o.rot !== undefined || (o.paras ?? []).some((p) => p.align)) continue;
    rep.overrun.n++;
    const own = f.objects[o.id];
    for (const line of layout.place(o as Section, f.style)) {
      const end = line.x + line.width, sz = layout.lineSize(line.runs.map((r) => r.run), f.style);
      if (ox + end > f.frame.w + room + EDGE_TOL) {
        rep.overrun.bad.push({ id: o.id, box: box2([f.frame.w, oy + line.baseline - A * sz, ox + end, oy + line.baseline + D * sz]), why: `a line runs ${pastEdge(ox + end - f.frame.w, room)}`, ...(clipped(ox + end - f.frame.w, room) ? { malformed: true as const } : {}) });
        continue;
      }
      if (end <= (o.w ?? 0) + DRIFT) continue;
      const over: Box = [ox + (o.w ?? 0), oy + line.baseline - A * sz, ox + end, oy + line.baseline + D * sz];
      const hit = Object.entries(f.objects).some(([id, b]) => id !== o.id && meets(over, b) && !(own && b[0] <= own[0] && b[1] <= own[1] && b[2] >= own[2] && b[3] >= own[3]));   // (not what holds it)
      const ink = count(mask(crop(P().lines, px(over)), LINE_INK)) > 0;
      if (hit || ink) rep.overrun.bad.push({ id: o.id, box: box2(over), why: `a line runs ${r2(end - (o.w ?? 0))} pt past its text's width into ${hit ? "another object" : "printed ink"}` });
    }
  }
}
