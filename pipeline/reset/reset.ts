// Re-setting (docs/converter/5_assembly.md, "Re-setting"): a document printed in another face than the house sans, set
// in the site's faces at its printed size (never above HOUSE_SIZE), each text fitted to the room it printed in.
//   needed(measures) -> the document's body is not the house sans (modern papers are compared, never re-set)
//   target(ctx, doc, style) -> { style, scale }: its sizes times min(1, HOUSE_SIZE / body) (its steps kept where the
//     body is the house size printed rounded, SIZE_GRID); the old papers (their
//     serif body) take the newest paper's leading, paragraph step and scripts
//   resetFrames(frames, printed, target, scale, ink, glyph, moved?, keys?) -> the report: a side's frames re-set in place
//     (moved: each object's grid move, grid.ts, made just before: what it moved from, and its room to the edge less by it;
//     keys: each option's letter and the text on its line, assemble/options.ts optionLines)
// Per frame: each text's printed measures noted (its model's line tops and height in the printed style, its letters'
// glyphs); every size scaled (code, Times and formulas keep their printed size: sqa-code and sqa-serif are set as
// printed, a formula at MathType's size as on the modern papers); each line's limit from its
// rooms (rooms.ts); each text fitted in the agreed order (fit.ts), a figure's or table's texts still over then given
// one size; each text on its printed first baseline (its top moving with its first line's height), a figure's label
// where its strokes end at it and its bonds' ends after it (strokes.ts: the figure's bends); what lies under a
// text that grew moves down (compact.js), slots, marks and options' letters riding the line they printed
// level with, and what was set with a line's end (a space or two after it) along with that end; and last, what now runs
// into something it stood apart from in print (overlaps.ts).
// The report: { rebroken, track, scaled: [{ group, scale }], shrunk, overflow, squeezed, overlaps: [{ a, b, what, at }] } (objects;
// the writer names them by their ids).
// An old paper's label columns move onto the newest paper's grid first (grid.ts;
// docs/converter/5_assembly.md, "An old paper's grid move"). Not yet: a scheme column widening into its neighbour's
// spare width (no text needs it).

import { compact } from "../../site/js/core/compact.js";
import { layout } from "../core/site.ts";
import type { SourceName } from "../core/course.ts";
import type { DocMeasures } from "../measures/document.ts";
import type { QuestionContext } from "../run/context.ts";
import { styleOf } from "../structure/style.ts";
import type { Run } from "../structure/runs.ts";
import type { Style } from "../structure/sections.ts";
import { objectsOf, placed, type FrameIR, type GroupIR, type ObjIR, type PrintedLine, type TableIR, type TextIR } from "../assemble/ir.ts";
import { textHeight } from "../assemble/frame.ts";
import { fitGroup, fitText, lines, over, ownStyle, SLACK, squeezed, type Fitting } from "./fit.ts";
import { trace, TRACING } from "../core/trace.ts";
import { drawnAt, limit, nextBeside, regionObstacles, type Ink, type Obstacle } from "./rooms.ts";
import { overlaps, printedLetters, type Finding, type GlyphAt } from "./overlaps.ts";
import { MARKS_ROOM } from "../compare/edges.ts";
import { atStrokes, bendsOf } from "./strokes.ts";
import { r2, roundEven } from "../core/geom.ts";
import type { Grid } from "./grid.ts";
import { KEEPS, SET_WITH } from "../text/design.ts";

const HOUSE_SIZE = 11;
const SIZE_GRID = 0.12;             // pt: Word's PDFs print a size rounded to a 600 dpi grid, laid out at its own: 11 pt printed at
                                    // 11.04, its advances and steps 11 pt's. A body this near over HOUSE_SIZE is drawn at 11 (at
                                    // 11.04 its lines ran over print: N5 Mathematics' schemes' 3 pt over, 102 to 304) and its
                                    // steps kept in points (scaled with it, a re-set text's lines stepped 0.05 pt short each, a
                                    // long text's last lines a point off their row)
export const LEVEL = 2.0;           // pt: a slot whose top, a text whose first baseline is this close to a line's of a text on its
                                    // left rides that line (by baselines: a scheme's bold 11 pt tick, its top 1.7 pt over the 10 pt line's)
const BESIDE_ROW = 2;        // em: a text this close beside a table, its middle in a row, rides that row
const BASE_MOVE = 0.05;             // pt: a text's first baseline moved less than this by its sizes stays (a body of 11.04 pt
                                    // re-set at 11: rounding)

export interface ResetReport { rebroken: ObjIR[]; track: ObjIR[]; scaled: { group: ObjIR; scale: number }[]; shrunk: ObjIR[]; overflow: ObjIR[]; squeezed: ObjIR[]; overlaps: Finding[];
  grid?: Grid }                     // (an old paper's: each level's shift onto the newest paper's grid, grid.ts)

export const needed = (m: DocMeasures): boolean => m.profile.body.family !== "house";

/** a body of the house size printed rounded (SIZE_GRID): drawn at HOUSE_SIZE, its steps kept in points */
const rounded = (size: number): boolean => size > HOUSE_SIZE && size <= HOUSE_SIZE + SIZE_GRID;

export function target(ctx: QuestionContext, doc: SourceName, style: Style): { style: Style; scale: number } {
  const scale = Math.min(1, HOUSE_SIZE / style.size);
  let out: Style = { ...style, size: r2(style.size * scale), ...(rounded(style.size) ? { lf: roundEven(style.lf / scale, 4) } : { ps: r2(style.ps * scale) }) };
  if (ctx.measures(doc).profile.body.family === "text-serif") {        // (the modern papers' spacing: the newest paper's)
    const newest = ctx.course.newest();
    if (newest) { const m = styleOf(ctx.measures(ctx.course.sourceOf(newest, "paper"))); out = { ...out, lf: m.lf, ps: m.ps, sup: m.sup, sub: m.sub }; }
  }
  return { style: out, scale };
}

/** a text as a trace's subject: its first printed glyph */
const subjectOf = (frame: FrameIR, t: TextIR): string[] => {
  const k = t.paras.flatMap((p) => p.runs).flatMap((r) => r._g ?? []).find((g) => g >= 0);
  return k === undefined ? [] : [`${frame.regions[t.printed.region]?.doc ?? ""}/${t.printed.page}/g${k}`];
};

const isCode = (t: TextIR) => {                       // (a text printing only code: a listing's lines)
  const rs = t.paras.flatMap((p) => p.runs).filter((r) => (r.s ?? "").trim());
  return rs.length > 0 && rs.every((r) => r.font === "code" || r.font === "serif");
};

/** a text's sizes times scale; code, Times and formulas keep their printed size; its own steps scale with it, but in a
 *  body printed rounded stay in points, as its document's do (target) */
function scaleRuns(t: TextIR, printed: Style, scale: number): void {
  if (scale === 1) return;
  for (const p of t.paras) p.runs = p.runs.map((r): Run => {
    if (r.tex !== undefined) return r.size !== undefined ? r : { ...r, size: r2(layout.size(r, printed)) };   // (as the modern
                                                      //  papers' are: MathType's size, never the text's re-set one)
    if (r.font === "code" || r.font === "serif") return r.size !== undefined || r.s === undefined ? r : { ...r, size: r2(layout.size(r, printed)) };
    return r.size !== undefined ? { ...r, size: r2(r.size * scale) } : r;
  });
  if (rounded(printed.size)) { if (t.lf !== undefined) t.lf = roundEven(t.lf / scale, 4); }   // (a text at its own leading:
  else if (t.ps !== undefined) t.ps = r2(t.ps * scale);                                       //  12.26 pt, not 12.21)
}

/** a text's first baseline, from its top, as the layout sets it */
const firstBase = (t: TextIR, style: Style): number => layout.place(t, style)[0]?.baseline ?? 0;

/** each line's top in a text, from its top, as the layout sets it */
function lineTops(t: TextIR, style: Style): number[] {
  const st = ownStyle(t, style);
  return layout.place(t, style).map((p) => p.baseline - layout.first(p.runs.map((q) => q.run), st));
}

/** each line's baseline in a text, from its top, as the layout sets it */
const lineBases = (t: TextIR, style: Style): number[] => layout.place(t, style).map((p) => p.baseline);

/** what rides a line of a text beside it, in one list of objects: each slot (its text: the nearest whose lines hold its
 *  middle, starting at or above it), and each text whose first baseline is level with a printed line's of a text on its
 *  left that ended before it (a marks column, an old scheme's "(1)") -> thing -> { to, line (-1: the last, which stays
 *  the last), dy } */
function anchorsOf(list: readonly ObjIR[], tops: Map<TextIR, number[]>, bases: Map<TextIR, number[]>, out: Map<ObjIR, { to: ObjIR; line: number; dy: number }>): void {
  const texts = list.filter((o): o is TextIR => o.t === "text" && o.rot === undefined);
  for (const s of list) {
    if (s.t !== "slot" && s.t !== "text") continue;
    let to: TextIR | undefined;
    if (s.t === "slot") {
      const cy = s.y + s.h / 2, holds = texts.filter((t) => t.y - 1 <= cy && cy <= t.y + t.h + 1 && t.y <= s.y + LEVEL);
      to = holds.sort((a, b) => Math.min(Math.abs(a.x - s.x), Math.abs(a.x + a.w - s.x)) - Math.min(Math.abs(b.x - s.x), Math.abs(b.x + b.w - s.x)))[0];
    } else {
      let best = -Infinity;
      const at = s.y + (bases.get(s)?.[0] ?? 0);
      for (const t of texts) {
        if (t === s || t.x >= s.x || !t.src) continue;
        const k = (bases.get(t) ?? []).findIndex((b) => Math.abs(t.y + b - at) <= LEVEL), line = t.src.lines[k];
        const end = line ? t.x + line.x1 - t.src.x : null;
        if (end !== null && end <= s.x + 1 && end > best) { best = end; to = t; }
      }
    }
    if (!to) continue;
    const ts = tops.get(to) ?? [0], rel = s.y - to.y;
    let line = 0;
    ts.forEach((top, n) => { if (top <= rel + 2) line = n; });
    out.set(s, { to, line: line === ts.length - 1 && ts.length > 1 ? -1 : line, dy: rel - ts[line]! });
  }
}

/** a text beside a table (wholly left or right of it, within BESIDE_ROW em), its middle in one of its rows, rides that row:
 *  a row key's letter stays level with its row, whatever moves the text above it (old Higher Physics 2011 Q13's A to E,
 *  carried 10 pt up off their rows with the re-set paragraph over them, the table held by the formula beside it) */
export function rowAnchors(list: readonly ObjIR[], em: number, out: Map<ObjIR, { to: ObjIR; line: number; dy: number }>): void {
  const tables = list.filter((o): o is TableIR => o.t === "table");
  for (const s of list) {
    if (s.t !== "text" || out.has(s)) continue;
    const cy = s.y + s.h / 2;
    for (const t of tables) {
      const x1 = t.x + t.cols.reduce((a, b) => a + b, 0), gap = s.x + s.w <= t.x + 1 ? t.x - (s.x + s.w) : s.x >= x1 - 1 ? s.x - x1 : null;
      if (gap === null || gap > BESIDE_ROW * em) continue;
      let top = t.y, row = -1;
      t.rows.forEach((h, r) => { if (row < 0 && top <= cy && cy <= top + h) row = r; top += h; });
      if (row < 0) continue;
      out.set(s, { to: t, line: row, dy: s.y - (t.y + t.rows.slice(0, row).reduce((a, b) => a + b, 0)) });
      break;
    }
  }
}

/** a frame set at its printed sizes, as the comparison measures it (its letters' median scale within KEEPS of 1): each
 *  text's letters at the frame's scale, but those in a face kept at its printed size (scaleRuns: sqa-serif's Times,
 *  sqa-code's Courier) at 1 */
function keepsSizes(texts: readonly TextIR[], scale: number): boolean {
  const kept = (r: Run) => r.font === "code" || r.font === "serif";
  const weights: [number, number][] = texts.flatMap((t) => t.paras.flatMap((p) => p.runs.filter((r) => r.s?.trim()).map((r): [number, number] => [kept(r) ? 1 : scale, [...r.s!.replace(/\s/g, "")].length])));
  const n = weights.reduce((a, [, w]) => a + w, 0);
  if (!n) return Math.abs(scale - 1) <= KEEPS;
  let at = 0;
  for (const [sc, w] of weights.sort((a, b) => a[0] - b[0])) if ((at += w) >= n / 2) return Math.abs(sc - 1) <= KEEPS;
  return false;
}

/** what was set with a line of the text before it keeps its printed gap to the line's re-set end: a rider of anchorsOf's
 *  printed within SET_WITH of the line's end, the first thing printed beside it (nothing drawn between: a structure's
 *  bond), and no drawing meets it (an atom on its bond: where the drawing puts it), unless the comparison holds the line to its printed place (the frame at its printed sizes, keepsSizes, and the line held, heldAlong) (text/design.ts' heldAlong, the frame at its
 *  printed size: a line in its printed design ends where it printed, and what follows keeps its place too). The
 *  line set narrower or wider moves it along (old
 *  AH Chemistry 2011 Q12's "C₆H₅CHO + CH₃CHO", Imprint MT set in the house face: its arrow, its own text, had stood
 *  21.5 pt off it, 2.6 pt in print); a chain moves link by link, left to right. A text set on other lines than
 *  printed leaves what follows */
export function alongLines(anchors: ReadonlyMap<ObjIR, { to: ObjIR; line: number }>, style: Style, keeps: boolean, held: (t: TextIR) => boolean,
  beside: (to: TextIR, line: PrintedLine) => ObjIR | null, drawn: (s: ObjIR) => boolean): void {
  const moved = new Map<ObjIR, number>();
  for (const [s, { to, line }] of [...anchors].sort(([a], [b]) => a.x - b.x)) {
    if (to.t !== "text" || !to.src || (keeps && held(to))) continue;
    const now = lines(to, style), k = line < 0 ? to.src.lines.length - 1 : line, was = to.src.lines[k];
    if (!was || now.length !== to.src.lines.length || beside(to, was) !== s || drawn(s)) continue;
    const gap = s.x - (to.x - (moved.get(to) ?? 0) + was.x1 - to.src.x);   // (from the line's printed end)
    if (gap < -1 || gap > SET_WITH * ownStyle(to, style).size) continue;
    const x = r2(to.x + now[k]!.end + Math.max(0, gap));   // (after the line as drawn: a fitted one stretched)
    moved.set(s, x - s.x);
    s.x = x;
  }
}

export function resetFrames(frames: readonly FrameIR[], printed: Style, style: Style, scale: number, ink: Ink, glyph: GlyphAt,
  held: (t: TextIR) => boolean, moved: ReadonlyMap<ObjIR, number> = new Map(), keys: ReadonlyMap<TextIR, TextIR> = new Map()): ResetReport {
  const report: ResetReport = { rebroken: [], track: [], scaled: [], shrunk: [], overflow: [], squeezed: [], overlaps: [] };
  for (const frame of frames) {
    const texts: [TextIR, ObjIR | null][] = [], tops = new Map<TextIR, number[]>(), bases = new Map<TextIR, number[]>(), was = new Map<ObjIR, [number, number]>();
    const before = new Map<ObjIR, { x: number; y: number; rows?: number[] }>(), letters = new Map<TextIR, number[] | null>();
    const shiftOf = new Map<ObjIR, number>();         // (each object's grid move: a top-level one's, its children's too)
    for (const o of frame.objects) { const d = moved.get(o); if (d) for (const [c] of objectsOf([o])) shiftOf.set(c, d); }
    for (const [o, x, y] of placed(frame.objects)) {
      before.set(o, { x: x - (shiftOf.get(o) ?? 0), y, ...(o.t === "table" ? { rows: [...o.rows] } : {}) });
      if (o.t === "text") letters.set(o, printedLetters(o, glyph));
    }
    for (const [o, holder] of objectsOf(frame.objects)) {
      if (o.t === "slot" && scale !== 1 && o.fill.size !== undefined) o.fill = { ...o.fill, size: r2(o.fill.size * scale) };
      if (o.t !== "text") continue;
      texts.push([o, holder]);
      tops.set(o, lineTops(o, printed));
      bases.set(o, lineBases(o, printed));
      was.set(o, [o.y, o.y + textHeight(o, printed)]);
    }
    const obstacles = new Map<number, Obstacle[]>(), obstaclesOf = (r: number) => obstacles.get(r) ?? obstacles.set(r, regionObstacles(frame, r, ink)).get(r)!;
    const anchorsIn = (objs: readonly ObjIR[], out: Map<ObjIR, { to: ObjIR; line: number; dy: number }>, rows: boolean): void => {
      anchorsOf(objs, tops, bases, out);
      if (rows) rowAnchors(objs, style.size, out);
      for (const o of objs) { if (o.t === "table") for (const c of o.cells) anchorsIn(c.children, out, rows); if (o.t === "group" && o.role !== "figure") anchorsIn(o.children, out, rows); }
    };
    const riders = new Map<ObjIR, { to: ObjIR; line: number; dy: number }>();   // (as printed: what the fit lets a line's room run past)
    anchorsIn(frame.objects, riders, false);
    // (a line's room runs on past what rides it, less what that takes from the line's printed end: what alongLines moves
    //  with the line, its rider printed within SET_WITH of its end, the first thing beside it, that no drawing meets,
    //  link by link; old Higher Mathematics 2012 MS Q1's "64 − 208 = −144", its "✓ •6" after it, had no room to grow)
    const holderOf = new Map(texts);
    // (in a cell: to what is drawn beside it, its rule, the next cell's text; in a page's column, outside a figure or a
    //  table: on past the column's edge, as far as one more column, its lines kept as printed, never wrapped (the frame
    //  as wide as they reach, after); else the farthest of its lines' edges, a section's lines sharing it: a hang is no
    //  inset, nor a short first line its column's edge, its other lines running on to a box's side (old Higher Mathematics
    //  2008 MS Q1's "Cave" note); less its grid move, the edge staying where it is)
    const rightOf = (t: TextIR): number => {
      const holder = holderOf.get(t), edge = frame.regions[t.printed.region]!.at[0] + frame.w;
      return (frame.column && !holder ? edge + frame.w : holder?.t === "table" ? edge : Math.max(...t.src!.lines.map((l) => l.right ?? edge))) - (shiftOf.get(t) ?? 0);
    };
    const past = (obs: readonly Obstacle[], l: PrintedLine, t: TextIR, seen: Set<ObjIR>): number => {
      const next = nextBeside(obs, l, t), s = next?.ob.owner, r = s && riders.get(s), k = t.src!.lines.indexOf(l);
      if (!next || !r || r.to !== t || (r.line < 0 ? t.src!.lines.length - 1 : r.line) !== k || s!.t !== "text" || !s!.src || seen.has(s!)
        || next.x - l.x1 > SET_WITH * ownStyle(t, style).size || drawnAt(obs, s!.printed.box)) return limit(obs, l, t, rightOf(t));
      seen.add(s!);
      const on = s!.src.lines[0]!;
      return Math.max(l.x1, past(obs, on, s!, seen) - (on.x1 - l.x1));
    };
    const fitting = new Map<TextIR, Fitting>(), groups = new Map<ObjIR, Fitting[]>(), pending = new Map<ObjIR, Fitting[]>();
    const marks = frame.objects.filter((o) => o.t === "slot" && o.k === "marks");   // (drawn at the frame's edge)
    const base0 = new Map<TextIR, number>(texts.map(([t]) => [t, bases.get(t)![0] ?? 0]));   // (each text's first baseline as printed)
    for (const [t, holder] of texts) {
      scaleRuns(t, printed, scale);
      if (t.rot !== undefined || !t.src) continue;
      const r = t.printed.region, edge = frame.regions[r]!.at[0] + frame.w;
      const obs = obstaclesOf(r);
      const limits = t.src.lines.map((l) => past(obs, l, t, new Set([t])) - t.src!.x);
      // (a paragraph printed on a line of its own may break where that line runs into what stands beside it, past the
      //  frame's edge where a mark is drawn level with it (at the edge: printed at the page's, no room's obstacle), or
      //  past the marks' room beyond, as the comparison's overrun has it; on a paper only: past its column alone, nothing
      //  there, it stays a line, its label beside it (old Higher Human Biology 2008 P1 Q2's numbered statements, 1.2 pt
      //  past a two-column paper's frame); a scheme's lines stand level with the marks beside them)
      const ts = tops.get(t) ?? [], marked = (k: number) => marks.some((m) => {
        const cy = m.y + m.h / 2;
        return t.y + ts[k]! - 1 <= cy && cy <= t.y + (ts[k + 1] ?? t.h) + 1;
      });
      // (nor a printed line the reader kept apart from the rest of its paragraph, set right under it: old Higher Human
      //  Biology 2010 P1 Q27's options, "They accelerate the transmission of sensory" over "impulses.")
      const runsOn = texts.some(([u, h]) => u !== t && h === holder && Math.abs(u.x - t.x) <= 1 && u.y > t.y && u.y <= t.y + t.h + LEVEL);
      const lone = frame.side === "paper" && !runsOn && over(t, style, t.src.lines.map((l, k) => limit(obs, l, t, edge + (marked(k) ? 0 : MARKS_ROOM) - (shiftOf.get(t) ?? 0)) - t.src!.x)) > SLACK;
      const f: Fitting = { t, limits, code: isCode(t), inGroup: !!holder && holder.t !== "text", lone };
      fitting.set(t, f);
      if (holder) (groups.get(holder) ?? groups.set(holder, []).get(holder)!).push(f);
      const wasOver = TRACING ? over(t, style, limits) : 0, step = fitText(f, style);   // (how far over its room it was)
      if (TRACING && step !== "fits") trace(`reset.${step}`, subjectOf(frame, t), { over: r2(wasOver) });
      if (step === "group") (pending.get(holder!) ?? pending.set(holder!, []).get(holder!)!).push(f);
      else if (step !== "fits" && step !== "stands") report[step].push(t);
    }
    for (const [holder, waiting] of pending) {
      const { scale: s, over: still } = fitGroup(groups.get(holder)!, waiting, style);
      if (s < 1) report.scaled.push({ group: holder, scale: s });
      report.overflow.push(...still.map((f) => f.t));
      if (TRACING && s < 1) for (const f of waiting) trace("reset.scaled", subjectOf(frame, f.t), { scale: s });
    }
    for (const [t] of texts) if (squeezed(t, style)) report.squeezed.push(t);
    for (const [t] of texts) {                        // (each text on its printed baseline: its first line's height changed with
      if (t.rot !== undefined) continue;              //  its sizes, a formula's kept or the text's scaled, moves its top, not
      const d = base0.get(t)! - firstBase(t, style);  //  its line: what shares its printed line stays level with it)
      if (Math.abs(d) >= BASE_MOVE) t.y = r2(t.y + d);
    }
    // (a figure's label where the strokes of its region's figures end at it, a neighbouring figure's too: revised Higher
    //  Chemistry 2015 Q14's "HOOC−CH₂−COOH", each dash a figure of its own; and those bond ends after it, each end by
    //  the label nearest it, into its own figure's bends: strokes.ts)
    const owner = new Map<readonly number[], GroupIR>(), inRegion = new Map<number, (readonly number[])[]>(), looseIn = new Map<GroupIR, (e: readonly number[]) => boolean>();
    for (const [g] of objectsOf(frame.objects)) {
      if (g.t !== "group" || g.role !== "figure") continue;
      const fig = ink(g.id), list = inRegion.get(g.printed.region) ?? inRegion.set(g.printed.region, []).get(g.printed.region)!;
      looseIn.set(g, fig.loose ?? (() => false));
      for (const e of fig.ends ?? []) { owner.set(e, g); list.push(e); }
    }
    const bends = new Map<GroupIR, Map<readonly number[], { b: number[]; dist: number }>>();
    for (const [t, holder] of texts) {
      if (holder?.t !== "group" || holder.role !== "figure") continue;
      const { move, ends } = atStrokes(t, letters.get(t) ?? null, glyph, inRegion.get(holder.printed.region) ?? [], style);
      const moved = Math.abs(move) < BASE_MOVE ? 0 : move;
      if (moved) {
        t.x = r2(t.x + moved);
        if (TRACING) trace("reset.strokes", subjectOf(frame, t), { move: r2(moved) });
      }
      for (const { u, b } of bendsOf(ends, moved, (e) => looseIn.get(owner.get(e)!)!(e), ownStyle(t, style).size)) {
        const g = owner.get(u.e)!, mine = bends.get(g) ?? bends.set(g, new Map()).get(g)!, had = mine.get(u.e);
        if (!had || u.dist < had.dist) mine.set(u.e, { b, dist: u.dist });
      }
    }
    for (const [g, m] of bends) g.bends = [...m.values()].map(({ b }) => b.map(r2));
    const anchors = new Map<ObjIR, { to: ObjIR; line: number; dy: number }>();
    anchorsIn(frame.objects, anchors, true);
    for (const [l, t] of keys) {                      // (an option's letter rides its option's first line, not it the letter: the
      if (!frame.objects.includes(l)) continue;       //  letter goes down with it where what is above it grew)
      if (anchors.get(t)?.to === l) anchors.delete(t);
      anchors.set(l, { to: t, line: 0, dy: r2(l.y - t.y) });
    }
    alongLines(anchors, style, keepsSizes(texts.map(([t]) => t), scale), held, (to, line) => nextBeside(obstaclesOf(to.printed.region), line, to)?.ob.owner ?? null,
      (s) => drawnAt(obstaclesOf(s.printed.region), s.printed.box));
    const height = new Map<ObjIR, number>(texts.map(([t]) => [t, textHeight(t, style)]));
    compact(frame, {                                  // (lineTop: of a text's lines, a table's rows)
      height: (o) => height.get(o), was: (o) => was.get(o), anchors,
      lineTop: (t, n) => {
        if ((t as ObjIR).t === "table") return (t as TableIR).rows.slice(0, n).reduce((a, b) => a + b, 0);
        const ts = lineTops(t as TextIR, style); return ts[n < 0 ? ts.length - 1 : Math.min(n, ts.length - 1)] ?? 0;
      },
    });
    for (const [t] of texts) t.h = r2(height.get(t)!);
    if (frame.column) {                               // (a column's lines run on past it: the frame as wide as they reach)
      const widest = texts.filter(([, h]) => !h).map(([t]) => t).reduce<TextIR | null>((a, t) => (!a || t.x + t.w > a.x + a.w ? t : a), null);
      if (widest && widest.x + widest.w > frame.w + 0.005) {
        if (TRACING) trace("reset.widened", subjectOf(frame, widest), { from: frame.w, to: r2(widest.x + widest.w) });
        frame.w = r2(widest.x + widest.w);
      }
    }
    report.overlaps.push(...overlaps(frame, before, letters, glyph, ink, style));
  }
  return report;
}
