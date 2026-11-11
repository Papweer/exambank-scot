// The question (docs/converter/5_assembly.md, "The question writer, step by step"): its frames assembled and written as
// the export (docs/format.md, format 1, without `from`) and its work file (what the checks and tools read and the
// site does not).
//   assembleQuestion(ctx) -> { question, work }
// Metadata from the index (source, type, answer, the facts' marks, parts with their parents and marks, credits), the
// paper's and the scheme's styles as measured, the paper's pieces (the stem, then each part printing text) with each
// part's answer space on the part (a question without parts has its own on itself), the scheme's frames with their
// max marks and the header band. Ids follow reading order: frames in order, each container's children by readingOrder.
// Each figure's file is made by replay as it is written (render/svg.ts), into ctx.files. A side printed in another
// face is re-set (reset/reset.ts): its style is the re-set one, the work file holds its report; each object's `at` in
// the work file is where it printed, before re-setting moved it.

import { compact } from "../../site/js/core/compact.js";
import { isSelector } from "../core/chars.ts";
import { ofQuestion, PIN, pinned, type Correction } from "../core/corrections.ts";
import { r2, type Box } from "../core/geom.ts";
import { metrics } from "../core/site.ts";
import type { Packed } from "../render/layers.ts";
import { frameSelections } from "../render/selections.ts";
import { paperIndex } from "../index/spec.ts";
import { DrawKind } from "../pdf/paths.ts";
import { faceCode, heldAlong } from "../text/design.ts";
import { pictureHook } from "../render/pictures.ts";
import { figureFile, paintsIn, selectionOf, svgFaults } from "../render/svg.ts";
import { printedLetters, type GlyphAt } from "../reset/overlaps.ts";
import { holdSpaces } from "../reset/fit.ts";
import { needed, resetFrames, target, type ResetReport } from "../reset/reset.ts";
import { widenLabels } from "../reset/labelcols.ts";
import { courseGrid, gridMove } from "../reset/grid.ts";
import type { Ink } from "../reset/rooms.ts";
import type { QuestionContext } from "../run/context.ts";
import { loose, segments, strokeEnds } from "../pdf/strokes.ts";
import { claimSide, type FigureObj, type Side } from "../structure/region.ts";
import { styleOf } from "../structure/style.ts";
import { mathsOf, useStyles, type MathsEntry } from "../maths/run.ts";
import { documentStyle, styleEntry } from "../maths/styles.ts";
import type { Run } from "../structure/runs.ts";
import type { Style } from "../structure/sections.ts";
import { buildFrame, textHeight } from "./frame.ts";
import { objectsOf, type FrameIR, type ObjIR, type TextIR } from "./ir.ts";
import { applyOptions, optionLines, planOptions, tickAnswer, tickOptions, TICK_BOX, type Tick } from "./options.ts";
import type { ExportQuestion, Work } from "./exported.ts";
import { markText, marksSlots, schemeFrames, slotAsText, type SchemeFrame } from "./scheme.ts";
import { dropped, inside, movedExtent, movesOf, opsIn, shifts, type Move } from "./moves.ts";
import { textFixes } from "./textfixes.ts";

type Json = Record<string, unknown>;
/** a word a correction tracks given that tracking: its letters a run of their own, split from the run they are in
 *  (corrections.ts's track) -> done? */
function trackWord(o: { paras: { runs: Run[] }[] }, pins: readonly number[], track: number): boolean {
  for (const p of o.paras) for (let i = 0; i < p.runs.length; i++) {
    const r = p.runs[i]!, gs = r._g;
    if (r.s === undefined || !gs) continue;
    const from = gs.indexOf(pins[0]!);
    let to = gs.indexOf(pins[pins.length - 1]!);
    if (from < 0 || to < from) continue;
    const chars = [...r.s];
    while (to + 1 < chars.length && isSelector(chars[to + 1]!)) to++;   // (a last sign's variant with it)
    const part = (a: number, b: number, extra: Partial<Run> = {}): Run[] => (a < b ? [{ ...r, s: chars.slice(a, b).join(""), _g: gs.slice(a, b), ...extra }] : []);
    p.runs.splice(i, 1, ...part(0, from), ...part(from, to + 1, { track }), ...part(to + 1, chars.length));
    return true;
  }
  return false;
}
/** a paragraph's runs as the format writes them: its tracking the paragraph's (its most letters' in the text face, else
 *  its runs'), a run's only where it differs (code in prose: Higher CS 2021's −36); its kern 0, printed unkerned;
 *  private fields gone */
function paraTrack(runs: readonly Run[], kern?: 0): { track?: number; kern?: 0; runs: Json[] } {
  const by = new Map<number, number>(), text = runs.filter((r) => r.s !== undefined), own = text.some((r) => !r.font) ? text.filter((r) => !r.font) : text;
  for (const r of own) by.set(r.track ?? 0, (by.get(r.track ?? 0) ?? 0) + [...r.s!].length);
  const t = [...by].sort((a, b) => b[1] - a[1] || Math.abs(a[0]) - Math.abs(b[0]))[0]?.[0] ?? 0;
  const out = runs.map(({ _g, _t, _tk, _f, _own, track, ...r }) => (r.s === undefined || (track ?? 0) === t ? r : { ...r, track: track ?? 0 }));
  return { ...(t ? { track: t } : {}), ...(kern === 0 ? { kern } : {}), runs: out };
}
const publicStyle = (st: Style) => ({ size: st.size, lf: st.lf, ps: st.ps, sup: st.sup, sub: st.sub });
/** the paper's marks slots the site shows as printed, the others set as the text they print, as the scheme's are
 *  (assemble/scheme.ts): the site fills a slot with its part's marks (a question without parts: its own), by the steps
 *  its slots print where they add up to them, else the mark (site/js/ui.js fillSlots); a slot whose part has none, or
 *  whose steps that do not add up print another number than the mark, would print otherwise or nothing (old AH
 *  Mathematics 2009 Q13's marks by step in a question of one part) */
function paperMarks(frames: readonly FrameIR[], parts: readonly { label: string; marks: number | null }[], total: number | null, style: Style): void {
  const own = (part: string | null | undefined) => (part === "q" ? total : part != null ? parts.find((p) => p.label === part)?.marks ?? null : parts.length ? null : total);
  const slots = frames.flatMap((f) => marksSlots(f.objects)), steps = new Map<string | null, number>();
  for (const { slot } of slots) if (slot.steps) steps.set(slot.part ?? null, (steps.get(slot.part ?? null) ?? 0) + slot.steps.reduce((a, b) => a + b, 0));
  for (const { slot, list } of slots) {
    const o = own(slot.part);
    const shown = o !== null && ((!!slot.steps && steps.get(slot.part ?? null) === o) || /^\D*(\d+)\D*$/.exec(markText(slot.fill.s ?? ""))?.[1] === String(o));   // (its
                                    // steps where they add up, else the mark: the one number it prints, "(3)", a margin's "2" beside
                                    // it; not "2,2", where the site shows one number)
    if (!shown) slotAsText(list, slot, style);
  }
}

/** a number slot's printed form where words stand with its number ("Question 3": "Question #", the social subjects'
 *  headings), which the site fills with the number shown; a number printed alone ("3.") has none; one joined to its
 *  label ("10(a)."), the slots' own ("#", no stop) */
function numForm(o: { k: string; fill?: { s?: string }; form?: string }): { form?: string } {
  if (o.form) return { form: o.form };
  const m = o.k === "num" ? /^(\D*?)\s*(\p{Nd}{1,2})(\D*)$/u.exec((o.fill?.s ?? "").trim()) : null;
  return m && /\p{L}/u.test(m[1]! + m[3]!) ? { form: `${m[1]!.trim()} #${m[3]!}` } : {};
}

/** a side's ink by object (the re-set rooms'): a figure's strokes and pictures, a table's rules, as drawn */
function sideInk(ctx: QuestionContext, s: Side, figureOf: ReadonlyMap<number, { s: Side; f: FigureObj }>): Ink {
  return (id) => {
    const t = s.objects.find((o) => o.id === id && o.kind === "table");
    if (t?.kind === "table") { const pg = ctx.page(s.doc, t.page); return { segs: t.items.flatMap((d) => segments(pg, d)), boxes: [] }; }
    const f = figureOf.get(id)?.f;
    if (!f) return { segs: [], boxes: [] };
    const pg = ctx.page(s.doc, f.page), pb = pg.pictures.box;
    return { segs: f.drawings.flatMap((d) => segments(pg, d)), boxes: f.pictures.map((i) => [pb[4 * i]!, pb[4 * i + 1]!, pb[4 * i + 2]!, pb[4 * i + 3]!] as const),
      ends: f.drawings.flatMap((d) => strokeEnds(pg, d)), loose: (e) => loose(pg, f.drawings, e) };
  };
}

/** a side's glyph's character(s) and its box about its baseline */
function sideGlyphs(ctx: QuestionContext, s: Side): GlyphAt {
  return (page, k) => {
    const pg = ctx.page(s.doc, page), g = pg.glyphs, sz = g.size[k]!;
    return { c: pg.lines().c.get(k) ?? g.c[k]!, box: [g.a0[k]!, g.y[k]! - 0.7 * sz, g.a1[k]!, g.y[k]! + 0.2 * sz] };
  };
}

type LetterBoxes = { lb: number[]; lh: string; lw: string; raised?: number[] };
/** each text's letters' glyphs as printed (the comparison pairs words by them), by their boxes about the baseline and
 *  their face: into letters and boxes */
function printedBoxes(ctx: QuestionContext, s: Side, frames: readonly FrameIR[], letters: Map<ObjIR, number[] | null>, boxes: Map<ObjIR, LetterBoxes>): void {
  const reg = metrics("Regular"), A = reg.ascent / reg.upem, D = -reg.descent / reg.upem;
  const g = sideGlyphs(ctx, s), fonts = ctx.doc(s.doc).fonts;
  for (const f of frames) for (const [o] of objectsOf(f.objects)) if (o.t === "text") {
    const ks = printedLetters(o, g);
    letters.set(o, ks);
    if (!ks) continue;
    const gl = ctx.page(s.doc, o.printed.page).glyphs, lb: number[] = [];
    if (o.rot !== undefined && o.src) {               // (a turned text: about its printed corner, along its line and down)
      const a = (o.rot * Math.PI) / 180, c = Math.cos(a), sn = Math.sin(a);
      for (const k of ks) {
        const sz = gl.size[k]! * gl.sy[k]!, dx = gl.x[k]! - o.src.x, dy = gl.y[k]! - o.src.y, u = dx * c + dy * sn, v = -dx * sn + dy * c;
        lb.push(r2(u), r2(v - A * sz), r2(u + gl.a1[k]! - gl.a0[k]!), r2(v + D * sz));
      }
    } else for (const k of ks) {                      // (its height as printed; a mirrored text's along the page, its glyphs set leftwards)
      const sz = gl.size[k]! * gl.sy[k]!, x0 = gl.dir[k] ? gl.box[4 * k]! : gl.a0[k]!, x1 = gl.dir[k] ? gl.box[4 * k + 2]! : gl.a1[k]!;
      lb.push(r2(x0), r2(gl.y[k]! - A * sz), r2(x1), r2(gl.y[k]! + D * sz));
    }
    const ln = ctx.page(s.doc, o.printed.page).lines(), raised = ks.flatMap((k, j) => (ln.c.get(k) === "·" && gl.c[k] === "." ? [j] : []));
    boxes.set(o, { lb, lh: ks.map((k) => faceCode(fonts[gl.font[k]!]!)).join(""), lw: ks.map((k) => (gl.bold[k] ? "1" : "0")).join(""), ...(raised.length ? { raised } : {}) });
  }
}

/** the course's corrections of this question (core/corrections.ts): each pinned to its glyphs, applied to the text or
 *  slot holding them (a slot's in what it shows: fills); one matching nothing is stale */
function applyCorrections(ctx: QuestionContext, sided: readonly [Side, FrameIR[]][], letters: ReadonlyMap<ObjIR, number[] | null>): { fills: Map<ObjIR, string>; stale: Correction[] } {
  const fills = new Map<ObjIR, string>(), stale: Correction[] = [];
  for (const c of ofQuestion(ctx.course, ctx.spec().id)) {
    const [s, frames] = sided.find(([x]) => x.doc === c.doc) ?? [null, []], pins = s ? pinned(ctx.page(s.doc, c.page), c) : null;
    let hit = false;
    if (s && pins) for (const f of frames) for (const [o] of objectsOf(f.objects)) {
      if (o.printed.page !== c.page || hit) continue;
      if (o.t === "text") {
        const ks = letters.get(o);
        if (!ks || !pins.every((k) => ks.includes(k))) continue;
        hit = true;
        const at = pins.map((k) => ks.indexOf(k));
        if (c.track !== undefined && !trackWord(o, pins, c.track)) { hit = false; continue; }
        if (c.show !== undefined) {                   // (letter for letter: the text's letters in its runs' characters)
          const want = [...c.show].filter((x) => x.trim());
          if (want.length !== at.length) { hit = false; continue; }
          let j = 0;
          for (const p of o.paras) for (const r of p.runs) if (r.s !== undefined) r.s = [...r.s].map((ch) => (!ch.trim() || isSelector(ch) ? ch : at.includes(j) ? want[at.indexOf(j++)]! : (j++, ch))).join("");
        }
      } else if (o.t === "slot") {
        const b = o.printed.box, pg = ctx.page(s.doc, c.page);
        if (!pins.every((k) => pg.glyphs.x[k]! >= b[0] - PIN && pg.glyphs.x[k]! <= b[2] + PIN && pg.glyphs.y[k]! >= b[1] - PIN && pg.glyphs.y[k]! <= b[3] + PIN)) continue;
        hit = true;
        if (c.show !== undefined) fills.set(o, c.show);
      }
    }
    if (!hit) stale.push(c);
  }
  return { fills, stale };
}

/** words a printed paper lost or misprinted, put right by hand (the course's text_overrides.json: {question id: [{piece
 *  ("stem", "a.i", "ms.<key>" for a marking row), after (the words a run ends with, once in the piece) or was (a run's
 *  whole text or a formula run's whole LaTeX, or a paragraph's its runs spell, once in the piece: revised AH Biology 2014
 *  Q1's axis labels printed twice, read "11000"; N5 Applications 2022 MS Q7's denominator printed as an empty box; nth, the
 *  nth of several alike still there, in the frame's order, from 1: a line's three "/" printed apart), runs
 *  (text runs and line breaks put in after it, or in its place, a formula's keeping its printed box), w (the text's width,
 *  where runs join a printed line's words set as texts apart: old Higher Biology 2012 MS Q5's), why}]}; nothing
 *  of them is in the PDF, so no rule can read them: HP 2019 P2 Q3's scheme cell cut off at its foot, AH History 2016
 *  Q8's scheme headed with question 7's number and words), before re-setting; the frame grows under the text
 *  (compact.js) -> those whose words are not found once (stale), and the texts they changed (their letters no longer the
 *  print's one for one: the comparison takes them as known) */
function applyOverrides(ctx: QuestionContext, pieces: readonly FrameIR[], msFrames: readonly FrameIR[], pstyle: Style, mstyle: Style | null): { stale: string[]; edited: Set<ObjIR> } {
  const stale: string[] = [], edited = new Set<ObjIR>();
  for (const fix of textFixes(ctx)) {
    const ms = fix.piece.startsWith("ms."), key = ms ? fix.piece.slice(3) : fix.piece, style = ms ? mstyle : pstyle;
    const frame = (ms ? msFrames : pieces).find((f) => f.key === key && f.side !== "head");
    const spots: [TextIR, Run[], number, number, ObjIR | null][] = [], put = fix.was === undefined;   // (put in after the run, or in its place)
    if (frame && style) for (const [o, holder] of objectsOf(frame.objects)) if (o.t === "text") for (const p of o.paras) {
      p.runs.forEach((r, k) => { if (put ? r.s?.endsWith(fix.after!) : r.s === fix.was || r.tex === fix.was) spots.push([o, p.runs, put ? k + 1 : k, put ? 0 : 1, holder]); });
      if (!put && p.runs.length > 1 && p.runs.every((r) => r.s !== undefined) && p.runs.map((r) => r.s).join("") === fix.was) spots.push([o, p.runs, 0, p.runs.length, holder]);
    }
    const pick = fix.nth === undefined ? (spots.length === 1 ? 0 : -1) : fix.nth - 1;   // (nth: one of several alike, the frame's order)
    if (!spots[pick]) { stale.push(`text_overrides.json ${fix.piece} "${fix.was ?? fix.after}"${fix.nth ? ` #${fix.nth}` : ""} found ${spots.length} times`); continue; }
    const [t, runs, at, n, holder] = spots[pick]!, was: [number, number] = [t.y, t.y + textHeight(t, style!)];
    const formula = n === 1 && runs[at]!.tex !== undefined ? runs[at]! : null;   // (a formula's LaTeX put right keeps its printed box and settings)
    runs.splice(at, n, ...fix.runs.map((r) => (formula && r.tex !== undefined ? { ...formula, ...r } : { ...r })));
    if (t.paras.every((p) => !p.runs.length)) {     // (a text left with no runs goes: a stretched line's words, joined into its first)
      const list = holdingList(frame!, holder, t);
      list.splice(list.indexOf(t), 1);
      continue;
    }
    if (fix.w !== undefined) t.w = fix.w;             // (its width too: a line's words printed as texts apart, joined into the first)
    const h = textHeight(t, style!);
    compact(frame!, { height: (o) => (o === t ? h : undefined), was: (o) => (o === t ? was : undefined) });
    t.h = r2(h);
    edited.add(t);
  }
  return { stale, edited };
}

/** the list an object stands in: its frame's, its table cell's or its group's */
function holdingList(frame: FrameIR, holder: ObjIR | null, o: ObjIR): ObjIR[] {
  if (!holder) return frame.objects;
  if (holder.t === "table") return holder.cells.find((c) => c.children.includes(o))!.children;
  return holder.t === "group" ? holder.children : frame.objects;
}

/** the question's sides assembled and re-set, before they are written: what the writer reads */
interface Assembled {
  ticks: Map<FrameIR, Tick[]>;
  paper: Side; ms: Side | null; pieces: FrameIR[]; scheme: { frames: SchemeFrame[]; head: FrameIR | null };
  work: Work;
  pOut: Style; mOut: Style | null;                  // (each side's style as written: re-set or as measured)
  resets: Partial<Record<"paper" | "ms", ResetReport>>;
  mathsStyles: ReturnType<typeof documentStyle>[];
  atOf: Map<ObjIR, number[]>;                       // (where each object printed in its frame: before re-setting)
  figureOf: Map<number, { s: Side; f: FigureObj }>;
  letters: Map<ObjIR, number[] | null>; boxes: Map<ObjIR, LetterBoxes>;   // (each text's printed letters and their boxes)
  edited: Set<ObjIR>;                               // (the texts the course's text overrides changed)
  fills: Map<ObjIR, string>;                        // (a slot's fill a correction sets)
  moves: Move[]; moved: Set<ObjIR>;                 // (the course's moves.json's, its drops too, and the objects they moved whole)
}

/** each side claimed and its frames built; the corrections and text overrides; the old paper's grid move, the re-set
 *  sides and the scheme's label columns; the options grouped */
function assembleSides(ctx: QuestionContext): Assembled {
  const spec = ctx.spec(), course = ctx.course, q = Number(/_q(\d+)$/.exec(spec.id)![1]);
  const paper = ctx.node("side:paper", () => claimSide(ctx, "paper")), pstyle = styleOf(ctx.measures(paper.doc));
  const hasMs = spec.msPieces.length > 0 || !!spec.head;
  const ms: Side | null = hasMs ? ctx.node("side:ms", () => claimSide(ctx, "ms")) : null, mstyle = ms ? styleOf(ctx.measures(ms.doc)) : null;
  const mathsStyles = [documentStyle(ctx, paper.doc), ...(ms ? [documentStyle(ctx, ms.doc)] : [])];
  useStyles(mathsStyles);                             // (each formula typeset in its document's style, as its eq names it)
  const pieces: FrameIR[] = paper.pieces.map((_, k) => buildFrame(ctx, paper, k, pstyle));
  paperMarks(pieces, spec.parts, spec.parts.length && spec.parts.some((p) => p.marks !== null) ? null : spec.marks, pstyle);   // (marked
                                                    // whole: no part marked, its slots the question's, "q")
  const scheme = ms && mstyle ? schemeFrames(ctx, ms, mstyle) : { frames: [] as SchemeFrame[], head: null };
  const work: Work = { objects: {}, planes: {}, face: {} };
  const msFrames: FrameIR[] = [...scheme.frames, ...(scheme.head ? [scheme.head] : [])], all = [...pieces, ...msFrames];
  for (const sd of [paper, ...(ms ? [ms] : [])]) { const dm = ctx.measures(sd.doc); work.face[sd.side] = { house: dm.profile.body.family === "house", size: styleOf(dm).size }; }
  const atOf = new Map<ObjIR, number[]>();
  for (const f of all) for (const [o] of objectsOf(f.objects)) atOf.set(o, [r2(o.x), r2(o.y), r2(o.x + o.w), r2(o.y + o.h)]);
  const sides = [paper, ...(ms ? [ms] : [])], figureOf = new Map<number, { s: Side; f: FigureObj }>();
  for (const s of sides) for (const o of s.objects) if (o.kind === "figure") figureOf.set(o.id, { s, f: o });
  const inkOf = (s: Side) => sideInk(ctx, s, figureOf), glyphOf = (s: Side) => sideGlyphs(ctx, s);
  const sided: [Side, FrameIR[]][] = [[paper, pieces], ...(ms ? [[ms, msFrames] as [Side, FrameIR[]]] : [])];
  const letters = new Map<ObjIR, number[] | null>(), boxes = new Map<ObjIR, LetterBoxes>();
  for (const [s, frames] of sided) printedBoxes(ctx, s, frames, letters, boxes);
  const held = (t: TextIR) => { const b = boxes.get(t); return !!b && heldAlong(t, b.lh); };   // (a text the comparison holds to its
                                                                                              //  printed places along: re-setting too)
  const { fills, stale } = applyCorrections(ctx, sided, letters), { stale: lost, edited } = applyOverrides(ctx, pieces, msFrames, pstyle, mstyle);
  if (stale.length || lost.length) work.corrections = { stale: [...stale.map((c) => ({ side: c.doc === paper.doc ? "paper" as const : "ms" as const, what: `${c.doc} p${c.page} "${c.text}"` })),
    ...lost.map((what) => ({ side: "paper" as const, what }))] };
  const moves = movesOf(ctx);
  handMoves(ctx, moves.filter((m) => m.drop), sided, work);   // (before re-setting: nothing set round what is left out)
  const ticking = spec.type === "mcq" && !!course.series(spec.paper).ticks;
  const plans = spec.type === "mcq" && !ticking ? pieces.map((f) => [f, planOptions(f, course.options)] as const) : [];   // (what each
                                                    // option holds, as printed: assemble/options.ts)
  const resets: Partial<Record<"paper" | "ms", ResetReport>> = {};
  let pOut = pstyle, mOut = mstyle;
  if (needed(ctx.measures(paper.doc))) {
    const t = target(ctx, paper.doc, pstyle);       // (an old paper's label columns onto the newest paper's grid first)
    const grid = ctx.measures(paper.doc).profile.body.family === "text-serif" ? gridMove(pieces, courseGrid(ctx), spec.type === "mcq") : null;
    resets.paper = { ...ctx.time("reset", () => resetFrames(pieces, pstyle, t.style, t.scale, inkOf(paper), glyphOf(paper), held, grid?.moved,
      new Map(plans.flatMap(([, plan]) => [...optionLines(plan)])))), ...(grid ? { grid: grid.shift } : {}) };
    pOut = t.style;
  }
  if (ms && mstyle) {
    const reset = needed(ctx.measures(ms.doc)), t = reset ? target(ctx, ms.doc, mstyle) : null;
    for (const [f, moves] of widenLabels(msFrames, t?.style ?? mstyle, `${q}.`)) if (moves.length) (work.columns ??= {})[f.side === "head" ? "ms/head" : `ms/${f.key}`] = moves;   // (the
                                    // labels as the site sets them, their columns widened where they overran)
    if (t) { resets.ms = ctx.time("reset", () => resetFrames(msFrames, mstyle, t.style, t.scale, inkOf(ms), glyphOf(ms), held)); mOut = t.style; }
  }
  for (const f of pieces) for (const [o] of objectsOf(f.objects)) if (o.t === "text") holdSpaces(o, pOut);
  if (mOut) for (const f of msFrames) for (const [o] of objectsOf(f.objects)) if (o.t === "text") holdSpaces(o, mOut);
  for (const [f, plan] of plans) {                     // (the options made groups of the objects as set)
    applyOptions(f, plan, pOut);
    if (plan.kind || !work.options) work.options = { kind: plan.kind, keys: plan.keys };
  }
  const ticks = new Map<FrameIR, Tick[]>();
  if (ticking) for (const f of pieces) {
    const got = tickOptions(f, tickSquares(ctx, f), course.options);
    if (got.length) { ticks.set(f, got); work.options = { kind: "ticks", keys: got.map((t) => t.key) }; }
  }
  const moved = handMoves(ctx, moves.filter((m) => !m.drop), sided, work);
  return { paper, ms, pieces, scheme, work, pOut, mOut, resets, mathsStyles, atOf, figureOf, letters, boxes, fills, edited, ticks, moves, moved };
}

/** the course's moves (moves.ts) of whole objects: each printed wholly inside a move's box moved by it, as set (after
 *  re-setting), or left out of what holds it (a drop): its frame, its table cell or its figure (a scheme's objects all
 *  stand in cells: N5 Computing Science 2022 MS Q13's ∞; a figure's file whose ink is all dropped goes with it); one that
 *  takes no object and no ink of a figure is stale (work.corrections) -> the objects moved */
function handMoves(ctx: QuestionContext, moves: readonly Move[], sided: readonly [Side, FrameIR[]][], work: Work): Set<ObjIR> {
  const moved = new Set<ObjIR>();
  for (const mv of moves) {
    const s = sided.find(([sd]) => sd.side === mv.side)?.[0], frames = sided.find(([sd]) => sd.side === mv.side)?.[1] ?? [];
    let n = 0;
    const take = (list: ObjIR[]) => {
      for (const o of [...list]) {
        if (o.printed.page === mv.page && inside(o.printed.box, mv)) {
          if (mv.drop) list.splice(list.indexOf(o), 1);
          else { o.x += mv.dx; o.y += mv.dy; moved.add(o); }
          n++;
        } else if (o.t === "table") for (const c of o.cells) take(c.children);
        else if (o.t === "group") take(o.children);
      }
    };
    for (const f of frames) take(f.objects);
    if (!n && s && !opsIn(ctx.page(s.doc, mv.page), ctx.doc(s.doc).raw.pages[mv.page]!, [mv]).size)
      ((work.corrections ??= { stale: [] }).stale).push({ side: mv.side, what: `moves.json p${mv.page} [${mv.box.join(", ")}] ${mv.drop ? "drops" : "moves"} nothing` });
  }
  return moved;
}

/** the assembled frames as the format writes them: each object with its id in reading order and its work entry, each
 *  figure's file made by replay and named in the order written, the formulas' maths entries */
class QuestionWriter {
  readonly ids = new Map<ObjIR, string>();
  readonly maths: Record<string, MathsEntry> = {};
  private next = 1;
  private figs = 0;
  private textSize: number;                           // (the frame being written's text size and side: its formulas'
  private textSide: Side | null = null;               //  entries and print)
  private readonly hooks = pictureHook();
  private readonly ctx: QuestionContext;
  private readonly a: Assembled;

  constructor(ctx: QuestionContext, a: Assembled) {
    this.ctx = ctx;
    this.a = a;
    this.textSize = a.pOut.size;
  }

  /** a figure's file, made by replay (the white painted inside its box drawn by it; its bonds' ends moved with their re-set
   *  atoms, bends, its box grown to hold them): its name and how far its box grew each way [left, top, right, bottom] */
  private figure(fig: number, bends?: number[][], whole = false): { name: string; grew: number[] } {
    const ctx = this.ctx, { s, f } = this.a.figureOf.get(fig)!, pg = ctx.page(s.doc, f.page), paints = paintsIn(pg, f);
    const raw = ctx.doc(s.doc).raw.pages[f.page]!, sel = selectionOf(raw, pg, { ...f, paints });
    const mine = whole ? [] : this.a.moves.filter((m) => m.side === s.side && m.page === f.page);   // (its ink a move moves: within
    const ops = opsIn(pg, raw, mine), shift = shifts(ops), own = new Map([...shift].filter(([op]) => sel.ops[op]));   //  its file, its
    for (const op of dropped(ops)) sel.ops[op] = 0;                                                       //  clips with it, the box grown
    const to = (bends ?? []).map((b) => [b[2]!, b[3]!]), ext = own.size ? movedExtent(pg, own) : null;   //  to it; a drop's left out;
    if (ext) to.push([ext[0], ext[1]], [ext[2], ext[3]]);                                                //  moved whole: none)
    const box: Box = [Math.min(f.cluster[0], ...to.map((p) => p[0]!)), Math.min(f.cluster[1], ...to.map((p) => p[1]!)),
      Math.max(f.cluster[2], ...to.map((p) => p[0]!)), Math.max(f.cluster[3], ...to.map((p) => p[1]!))];
    const hooks = { ...this.hooks, ...(bends ? { points: bends } : {}), ...(own.size ? { shift } : {}) };
    const { kind, bytes } = figureFile(ctx.pdf(s.doc), f.page, sel, box, hooks), name = `q/${ctx.spec().id}/fig-${this.figs++}.${kind}`;
    ctx.files.push({ path: name, bytes });
    const faults = kind === "svg" ? svgFaults(new TextDecoder().decode(bytes)) : [];
    if (faults.length) (this.a.work.figures ??= []).push({ side: s.side, file: name, faults });
    return { name, grew: [f.cluster[0] - box[0], f.cluster[1] - box[1], box[2] - f.cluster[2], box[3] - f.cluster[3]].map(r2) };
  }

  /** an object as the format writes it, its id in reading order */
  object(o: ObjIR, region: number): Json {
    const { work, atOf, letters, boxes, fills, edited, figureOf } = this.a, id = `o${this.next++}`, base: Json = { id, t: o.t, x: r2(o.x), y: r2(o.y) };
    this.ids.set(o, id);
    work.objects[id] = { at: atOf.get(o) ?? [r2(o.x), r2(o.y), r2(o.x + o.w), r2(o.y + o.h)], region, page: o.printed.page, box: o.printed.box.map(r2),
      ...(o.t === "text" && o.src ? { origin: [r2(o.src.x), r2(o.src.y)] } : {}), ...(o.t === "text" && letters.get(o) ? { letters: letters.get(o)!, ...boxes.get(o) } : {}), ...(o.t === "slot" ? { fill: o.fill } : {}),
      ...(o.t === "slot" && fills.has(o) ? { fill: { ...o.fill, s: fills.get(o) } } : {}),
      ...(o.t === "text" && o.mark ? { mark: true as const } : {}), ...(edited.has(o) ? { edited: true as const } : {}), ...(o.t === "group" && o.role === "figure" && o.far ? { far: true as const } : {}),
      ...(o.t === "group" && o.role === "figure" && o.long ? { long: true as const } : {}), ...(o.t === "table" && o.runOn ? { runOn: true as const } : {}) };   // (a figure's labels far off, long: for review)
    const kids = (xs: ObjIR[]) => readingOrder(xs, this.textSize).map((c) => this.object(c, region));
    switch (o.t) {
      case "text": for (const p of o.paras) mathsOf(p.runs, o.size ?? this.textSize, this.maths);   // (its formulas as the site draws
        if (this.textSide) {                           //  them, and as printed, for the comparison: in the order drawn)
          const fs = o.paras.flatMap((p) => p.runs).filter((r) => r._f !== undefined).map((r) => this.textSide!.formulas[r._f!]!);
          if (fs.length) work.objects[id]!.formulas = fs.map((f) => ({ page: f.page, box: [r2(f.box[0]!), r2(f.box[1]!), r2(f.box[2]!), r2(f.box[3]!)], base: r2(f.baseline), size: r2(f.size),
            glyphs: f.glyphs.filter((g) => g.k >= 0).map((g) => g.k), drawings: f.drawings }));
        }
        return { ...base, w: r2(o.w), paras: o.paras.map((p) => ({ ...paraTrack(p.runs, p.kern), ...(p.hang ? { hang: p.hang } : {}), ...(p.align ? { align: p.align } : {}) })),
        ...(o.rot !== undefined ? { rot: o.rot } : {}), ...(o.size !== undefined ? { size: o.size } : {}), ...(o.lf !== undefined ? { lf: o.lf } : {}), ...(o.ps !== undefined ? { ps: o.ps } : {}) };
      case "slot": return { ...base, k: o.k, ...(o.k !== "num" && o.k !== "key" ? { part: o.part ?? null } : {}), ...(o.k === "label" && o.fill.i ? { i: 1 } : {}), ...(o.key ? { key: o.key } : {}), ...(o.steps ? { steps: o.steps } : {}), ...numForm(o), ...o.look };
      case "table": return { ...base, cols: o.cols, rows: o.rows, cells: o.cells.map((c) => ({ r: c.r, c: c.c, ...(c.rs ? { rs: c.rs } : {}), ...(c.cs ? { cs: c.cs } : {}), children: kids(c.children) })),
        rules: o.rules, stroke: o.stroke, ...(o.rowkeys ? { rowkeys: o.rowkeys } : {}) };
      case "group": if (o.role === "option") return { ...base, role: "option", key: o.key, w: r2(o.w), h: r2(o.h),
        children: o.children.map((c) => this.object(c, c.printed.region)) };   // (an option run on over a page: each member its own region)
        return { ...base, role: o.role, w: r2(o.w), h: r2(o.h), children: o.children.map((c) => {
        if (c.t !== "img") return this.object(c, region);
        const { name, grew: [l, t, r, b] } = this.ctx.time("figures", () => this.figure(o.figure, o.bends, this.a.moved.has(o)));
        const img = { ...c, src: name, x: r2(c.x - l!), y: r2(c.y - t!), w: r2(c.w + l! + r!), h: r2(c.h + t! + b!) };   // (grown with a bond's end)
        atOf.set(img, atOf.get(c)!);
        const written = this.object(img, region);
        if (figureOf.get(o.figure)?.f.pictures.length) work.objects[written.id as string]!.raster = true;   // (a picture in it: resampled where drawn, its edges soft)
        return written;
      }) };
      case "img": return { ...base, src: o.src, w: r2(o.w), h: r2(o.h) };
      case "shape": return { ...base, k: o.k, w: r2(o.w), h: r2(o.h), ...(o.stroke !== undefined && o.k === "line" ? { stroke: o.stroke } : {}), ...(o.color ? { color: o.color } : {}), ...(o.fill ? { fill: o.fill } : {}), ...(o.dash ? { dash: 1 } : {}), ...(o.cap ? { cap: o.cap } : {}) };
    }
  }

  /** a frame: its objects in reading order, the comparison's selections of its regions */
  frame(f: FrameIR, extra: Json = {}, s: Side | null = null): Json {
    const ctx = this.ctx, { pOut, mOut, work } = this.a;
    this.textSize = (f.side === "paper" ? pOut : mOut ?? pOut).size; this.textSide = s;
    if (s) work.planes[f.side === "paper" ? `paper/${f.key}` : f.side === "head" ? "ms/head" : `ms/${f.key}`] = ctx.time("planes", () => frameSelections(ctx, s, f.key, f.regions,
      f.objects.filter((o) => o.t === "shape").map((o) => o.printed)).map((rp, k) => {   // (its shapes: answer rules drawn as printed among them;
      const r = f.regions[k]!, mine = this.a.moves.filter((m) => m.side === s.side && m.page === r.page);   //  the ink a hand move moves,
      const ops = mine.length ? opsIn(ctx.page(s.doc, r.page), ctx.doc(s.doc).raw.pages[r.page]!, mine) : null;   //  replayed moved, a
      if (!ops?.size) return rp;                                                                                   //  drop's left out)
      const shift = shifts(ops), gone = dropped(ops);
      const keep = (p: Packed | null): Packed | null => {
        if (!p || !gone.size) return p;
        const q = { ...p, whole: p.whole.filter((op) => !gone.has(op)), part: p.part.filter((op) => !gone.has(op)) };
        return q.whole.length || q.part.length ? q : null;
      };
      return { ...rp, text: keep(rp.text), lines: keep(rp.lines), ...(shift.size ? { shift: [...shift].map(([op, [dx, dy]]) => [op, dx, dy]) } : {}) };
    }));
    const objs = readingOrder(f.objects, this.textSize);
    return { w: f.w, h: f.h, ...(f.x0 !== undefined ? { x0: f.x0 } : {}), source: f.regions,
      objects: objs.map((o) => this.object(o, o.printed.region)), ...(f.spaces ? { spaces: f.spaces } : {}), ...extra };
  }

  /** each re-set side's report in the work file, its objects by their ids (an overlap with an object a hand move moved
   *  whole left out: measured before the move, which answers it, old AH Physics revised 2015 Q12's "signal generator") */
  resetReports(): void {
    const { resets, work, moved } = this.a, ids = this.ids;
    for (const [side, r] of Object.entries(resets) as ["paper" | "ms", ResetReport][]) {
      const name = (os: ObjIR[]) => os.map((o) => ids.get(o) ?? "?");
      (work.reset ??= {})[side] = { rebroken: name(r.rebroken), track: name(r.track), scaled: r.scaled.map((x) => ({ group: ids.get(x.group) ?? "?", scale: x.scale })),
        shrunk: name(r.shrunk), overflow: name(r.overflow), squeezed: name(r.squeezed), overlaps: r.overlaps.filter((f) => !moved.has(f.a) && !moved.has(f.b)).map((f) => ({ piece: f.piece, ids: [ids.get(f.a) ?? "?", ids.get(f.b) ?? "?"], what: f.what, at: f.at.map(r2), deeper: r2(f.deeper) })),
        ...(r.grid ? { grid: r.grid } : {}) };
    }
  }
}

const ONE_LINE = 0.25;                 // em: texts with baselines this close and side by side are pieces of a printed line

/** objects by (y, x), but texts on one printed line left to right: a formula's box starts above its line's, so its piece
 *  came before the words it follows, and search and a screen reader read "h(x) Express" (Higher Mathematics 2016 Q12) */
export function readingOrder(objs: readonly ObjIR[], size: number): ObjIR[] {
  const sorted = [...objs].sort((a, b) => a.y - b.y || a.x - b.x), taken = new Set<ObjIR>(), out: ObjIR[] = [];
  const base = (o: ObjIR) => (o.t === "text" ? o.src?.lines[0]?.base : undefined);
  for (const o of sorted) {
    if (taken.has(o)) continue;
    const at = base(o), near = ONE_LINE * ((o.t === "text" && o.size) || size);
    const row = at === undefined ? [o] : sorted.filter((t) => t === o || (!taken.has(t) && t.printed.page === o.printed.page && t.printed.region === o.printed.region
      && Math.abs((base(t) ?? Infinity) - at) <= near));
    for (const t of row.sort((a, b) => a.x - b.x || a.y - b.y)) { taken.add(t); out.push(t); }
  }
  return out;
}

const rect = (b: Box): number[] => [r2(b[0]), r2(b[1]), r2(b[2] - b[0]), r2(b[3] - b[1])];   // ([x, y, w, h], as the site's boxes)
/** a piece's printed tick boxes, in its frame: stroked squares of TICK_BOX's side, or cells of its side a table rules line
 *  by line (Higher Photography 2026 Q3's column of boxes) */
function tickSquares(ctx: QuestionContext, f: FrameIR): Box[] {
  const out: Box[] = [];
  for (const r of f.regions) {
    const ds = ctx.page(r.doc, r.page).drawings, box = (d: number): Box => [ds.box[4 * d]!, ds.box[4 * d + 1]!, ds.box[4 * d + 2]!, ds.box[4 * d + 3]!];
    const inside = ([x0, y0, x1, y1]: Box) => x0 >= r.rect[0] && x1 <= r.rect[2] && y0 >= r.rect[1] && y1 <= r.rect[3];
    const side = (w: number, h: number) => w >= TICK_BOX[0] && w <= TICK_BOX[1] && Math.abs(w - h) <= 1;
    const add = ([x0, y0, x1, y1]: Box) => { const dx = -r.at[0], dy = r.dy - r.at[1]; out.push([x0 + dx, y0 + dy, x1 + dx, y1 + dy]); };   // (as the re-set's toFrame maps a printed box)
    const level: Box[] = [], upright: Box[] = [];
    for (let d = 0; d < ds.n; d++) {
      const b = box(d);
      if (!inside(b) || ds.fill[d]! >= 0) continue;
      if (side(b[2] - b[0], b[3] - b[1])) add(b);
      else if (ds.kind[d] === DrawKind.H && b[2] - b[0] >= TICK_BOX[0] && b[2] - b[0] <= TICK_BOX[1]) level.push(b);
      else if (ds.kind[d] === DrawKind.V) upright.push(b);
    }
    const near = (a: number, b: number) => Math.abs(a - b) <= CELL_EDGE;
    for (const top of level) {
      const foot = level.find((b) => near(b[0], top[0]) && near(b[2], top[2]) && side(top[2] - top[0], b[1] - top[1]));
      const up = (x: number) => upright.some((b) => near(b[0], x) && near(b[1], top[1]) && !!foot && near(b[3], foot[1]));
      if (foot && up(top[0]) && up(top[2])) add([top[0], top[1], top[2], foot[1]]);
    }
  }
  return out;
}
const CELL_EDGE = 1;                // pt: a ruled box's lines meet this near

export function assembleQuestion(ctx: QuestionContext): { question: ExportQuestion; work: Work } {
  const spec = ctx.spec(), course = ctx.course, m = /_p(\d+)_q(\d+)$/.exec(spec.id)!, part = Number(m[1]), q = Number(m[2]);
  const a = assembleSides(ctx), { paper, ms, pieces, scheme, work, pOut, mOut } = a, w = new QuestionWriter(ctx, a);
  const piecesOut: Json = {}, msOut: Json = {};
  const tickOf = (f: FrameIR) => { const t = a.ticks.get(f); return t ? { ticks: t.map(({ key, at, box }) => ({ key, at: rect(at), box: rect(box) })) } : {}; };
  for (const f of pieces) piecesOut[f.key] = { ...w.frame(f, {}, paper), ...tickOf(f) };
  for (const f of scheme.frames) msOut[f.key] = w.frame(f, { marks: f.marks }, ms);
  for (const [key, first] of paper.same) piecesOut[key] = { same: first };   // (a merged part: the piece holding it)
  if (ms) for (const [key, first] of ms.same) msOut[key] = { same: first };
  const head = scheme.head ? w.frame(scheme.head, {}, ms) : null;
  const space = new Map(pieces.map((f) => [f.key, f]));
  const parts = spec.parts.map((p) => {
    const f = space.get(p.label);
    return { label: p.label, ...(p.parent ? { parent: p.parent } : {}), marks: p.marks, ...(f?.space ? { space: f.space } : {}), ...(f?.spaceStyle ? { space_style: f.spaceStyle } : {}) };
  });
  const stem = space.get("stem"), credits = paperIndex(course, spec.paper).credits[spec.id];
  const ticks = [...a.ticks.values()].flat(), answer = ticks.length && spec.answer ? tickAnswer(ticks, spec.answer) : spec.answer ?? null;
  w.resetReports();
  const question: Json = {
    format: 1, course: course.id, id: spec.id, origin: "official",
    source: { paper: `${spec.paper}_paper`, ...(ms ? { ms: ms.doc } : {}), section: `p${part}`, q, label: course.sourceLabel(spec.paper, part, q) },
    type: spec.type, ...(answer ? { answer } : {}), ...(ticks.length ? { ticks: true } : {}), marks: spec.marks, parts,
    ...(!spec.parts.length && stem?.space ? { space: stem.space, ...(stem.spaceStyle ? { space_style: stem.spaceStyle } : {}) } : {}),
    ...(credits?.length ? { credits } : {}),
    style: publicStyle(pOut), ...(mOut ? { ms_style: publicStyle(mOut) } : {}),
    pieces: piecesOut, ms: msOut, ...(head ? { ms_head: head } : {}),
    maths: w.maths, ...(Object.keys(w.maths).length ? { maths_styles: a.mathsStyles.map(styleEntry) } : {}),
  };
  return { question: question as unknown as ExportQuestion, work };
}
