// The fit (docs/converter/5_assembly.md, "The fit"): a re-set text against its rooms, in the agreed order.
//   lines(t, style) -> each model line's start, natural width and letters (their sizes summed, for tracking)
//   over(t, style, limits) -> how far its furthest line runs past its limit (pt)
//   fitText(f, style) -> the step that fitted it: "fits"; "track" (over by at most TRACK_MAX: one negative tracking for
//     the whole text, the least that fits every line; code goes no further); "stands" (no tracking fits it, but it is
//     over by SLACK at most: left at its size, as a font's wider advance by a fraction of a point is no reason to set
//     a whole table smaller, AH Mathematics' schemes' lone "•" 0.68 pt over); "group" (in a figure or table: its
//     group decides, fitGroup); "rebroken" (a paragraph with soft breaks flowed at the room of its lines over theirs,
//     forced breaks kept; one printed on a line of its own too, where f.lone: reset.ts); "shrunk" (a label of LABEL_WORDS words or fewer set to its room, no smaller than GROUP_MIN);
//     "overflow" (still over: listed for review)
//   fitGroup(texts, pending, style) -> the one scale a figure's or table's texts take: the least that fits those still
//     over, given to all of them (sizes never mix in a figure or table); a text no scale down to GROUP_MIN fits is
//     flagged and sizes nothing (it would set the whole group at GROUP_MIN and still not fit: N5 CS 2014 Q17's key labels)
//   scaleText(t, style, f): its sizes times f, its line pitch kept (it stays on its printed lines)
//   squeezed(t, style) -> a justified line of it runs SQUEEZED past its width
//   holdSpaces(t, style): a line fitted by its spaces that would close them past SHRINK tracked for the rest, every text's, re-set or not
// A line's limit is its room's right end in the text's frame (rooms.ts); lines may run TOL past it. A text's width
// afterwards holds its lines and never crosses its narrowest room (it is where the editor re-wraps it; a justified
// text's too, its lines spread to it).

import { face, layout } from "../core/site.ts";
import { txAtoms, txBareBreaks, txBrAfter, txFurthest, txLineRanges, txMeasure, txRuns, type Atom } from "../../site/js/core/rebreak.js";
import type { TextIR } from "../assemble/ir.ts";
import type { Run } from "../structure/runs.ts";
import type { Style } from "../structure/sections.ts";
import { r2 } from "../core/geom.ts";

export const TRACK_MAX = 0.05, GROUP_MIN = 0.85, LABEL_WORDS = 3;
export const TOL = 0.25;            // pt a line may run past its limit (rounding, the widths' last digit)
export const SLACK = 1;             // pt a text no tracking fits may still run past its limit, left as it is
export const SQUEEZED = 12;         // pt a justified line may run past its text's width before it counts as squeezed
export const SHRINK = 1 / 3;         // of a word space: as far as a justified line's spaces close (TeX's), its letters taking the rest
const r4 = (v: number) => Math.round(v * 1e4) / 1e4;

type Step = "fits" | "track" | "stands" | "group" | "rebroken" | "shrunk" | "overflow";
export interface Fitting { t: TextIR; limits: number[]; code: boolean; inGroup: boolean; lone: boolean; tracked?: number }   // (lone: a
                                    // paragraph printed on a line of its own may break, reset.ts; tracked: the tracking the fit
                                    // gave it, em, undone where its group's size alone fits it)

/** the style a text is set in: the document's with its own size, leading and paragraph step */
export const ownStyle = (t: Pick<TextIR, "size" | "lf" | "ps">, style: Style): Style =>
  ({ ...style, ...(t.size !== undefined ? { size: t.size } : {}), ...(t.lf !== undefined ? { lf: t.lf } : {}), ...(t.ps !== undefined ? { ps: t.ps } : {}) });

const text = (r: Run) => r.s ?? "";
const isText = (r: Run) => r.s !== undefined;

/** a model line: where it starts, its natural width, its letters (their sizes summed, for tracking), whether its paragraph
 *  is justified (fitted: every line but the last stretched to the text's width), its word spaces' width (each its own
 *  run's face's at its size, untracked: sqa-scheme's are 0.30 em, sqa-serif's 0.25), and where the site draws its end (a
 *  justified line stretched to the text's width; end: lines() only) */
interface ModelLine { x: number; w: number; chars: number; fitted: boolean; justified: boolean; stretched: boolean; spaces: number; end: number }

/** a paragraph's lines as the site draws them: measured in its paragraph style, its tracking and its kerning (a paragraph
 *  printed unkerned is drawn so; the fit had measured it kerned); the one measure every step of the fit reads */
function paraLines(p: TextIR["paras"][number], st: Style): ModelLine[] {
  const hang = p.hang ?? 0, ps = layout.paraStyle(st, p) as Style, lns = layout.linesOf(p);
  return lns.map((ln, n) => {
    const x = n > 0 ? hang : 0, w = layout.lineWidth(ln, hang, ps);
    return {
      x, w, end: x + w, fitted: p.align === "ja", justified: p.align === "j" || p.align === "ja",
      stretched: p.align === "ja" || (p.align === "j" && n < lns.length - 1),
      chars: ln.reduce((a, r) => a + (isText(r as Run) ? layout.size(r, ps) * [...text(r as Run)].length : 0), 0),
      spaces: ln.reduce((a, r) => { const n = isText(r as Run) ? text(r as Run).split(" ").length - 1 : 0; return n ? a + n * layout.textWidth(" ", face(r as Run), layout.size(r, ps)) * ((r as Run).sx ?? 1) : a; }, 0),
    };
  });
}

export function lines(t: TextIR, style: Style): ModelLine[] {
  const st = ownStyle(t, style), placed = layout.place(t, style);   // (its drawn ends: where what follows a line stands)
  return t.paras.flatMap((p) => paraLines(p, st)).map((l, i) => (placed[i] ? { ...l, end: placed[i]!.x + placed[i]!.width } : l));
}

export function over(t: TextIR, style: Style, limits: readonly number[]): number {
  let worst = -Infinity;
  lines(t, style).forEach((l, k) => { worst = Math.max(worst, l.x + l.w - (limits[k] ?? limits[limits.length - 1] ?? Infinity)); });
  return worst;
}

const fits = (t: TextIR, style: Style, limits: readonly number[]) => over(t, style, limits) <= TOL;

/** every letter v em closer (v < 0: further apart, undoing it), as tracking (thousandths of an em, InDesign's) */
function letterSpace(t: TextIR, v: number): void {
  for (const p of t.paras) p.runs = p.runs.map((r) => {
    if (!isText(r) || !text(r).length) return r;
    const { track, ...rest } = r, now = Math.round((track ?? 0) - v * 1000);
    return now ? { ...rest, track: now } : rest;
  });
}

function scaleText(t: TextIR, style: Style, f: number): void {
  const st = ownStyle(t, style);
  t.size = r2(st.size * f);
  t.lf = r4(st.lf / f);
  for (const p of t.paras) p.runs = p.runs.map((r) => (r.size !== undefined ? { ...r, size: r2(r.size * f) } : r));
}

/** the least tracking (em) that fits every line, when none is over by more than TRACK_MAX of its width */
function spacingFor(t: TextIR, style: Style, limits: readonly number[]): number | null {
  let v = 0;
  for (const [k, l] of lines(t, style).entries()) {
    const d = l.x + l.w - (limits[k] ?? Infinity);
    if (d <= TOL) continue;
    if (d > TRACK_MAX * l.w || !l.chars) return null;
    v = Math.max(v, d / l.chars);
  }
  return Math.ceil(v * 1000) / 1000;
}

const printedTrack = (t: TextIR) => Math.max(0, ...t.paras.flatMap((p) => p.runs.map((r) => (r.track ?? 0) / 1000)));

/** a text whose fitted lines their spaces cannot take: tracked so they close SHRINK at most, TRACK_MAX the most it takes. Its letters printed
 *  narrower than the site sets them (Higher Biology 2026 Q8's turned axis label, printed in Calibri: 2.6 of 3.3 pt closed), or tracking measured
 *  from a line with no words, which that line's width does not bear out (N5 Engineering Science 2024 Q12's "(A + B)" typed as an equation, its
 *  gaps by hand: 0.053 em measured from three pairs, 12 pt over, drawn "(+AB)") */
export function holdSpaces(t: TextIR, style: Style): void {
  const v = Math.max(0, ...lines(t, style).filter((l) => l.fitted && l.chars).map((l) => (l.x + l.w - t.w - SHRINK * l.spaces) / l.chars));
  if (v > 0) letterSpace(t, Math.min(TRACK_MAX + printedTrack(t), Math.ceil(v * 1000) / 1000));
}

/** the breaks of a paragraph flowed at W from its line k, starting at from: each line takes the words that fit, those pushed
 *  off it leading the next printed line; where the two fit together that line's break and all after it stay. (txRebreak,
 *  the editor's, keeps a printed break while the pushed words alone fit before it: revised Higher Biology 2013 Q8's "time"
 *  on a line of its own.) */
function flow(atoms: Atom[], soft: Set<number>, from: number, k: number, W: number, hang: number, st: Parameters<typeof txMeasure>[1]): Set<number> {
  const limit = txBrAfter(atoms, from), printed = [...soft].filter((i) => i > from && i < limit).sort((a, b) => a - b);
  const out = new Set([...soft].filter((i) => i <= from || i > limit));
  const rest = (i: number) => { for (const b of printed) if (b >= i) out.add(b); };
  for (let pos = from, n = k; ; n++) {
    if (printed.includes(pos)) { rest(pos); break; }
    const next = printed.findIndex((i) => i > pos), end = (next < 0 ? undefined : printed[next + (pos === from ? 0 : 1)]) ?? limit, room = W - (n > 0 ? hang : 0);
    if (txMeasure(atoms.slice(pos, end), st) <= room + 0.01) { rest(end); break; }
    const best = txFurthest(atoms, pos, limit, room, st);
    if (best === null || best >= limit) break;
    out.add(best);
    pos = best;
  }
  return out;
}

/** the paragraphs flowed at width W from each line still over it -> whether any was. With lone, one printed on a line of its
 *  own breaks too, at a word space (revised Higher Human Biology 2013 P3 Q2's "Describe non-specific defences … pathogens.",
 *  run into its mark), but a label of LABEL_WORDS words or fewer, shrunk instead, and one with nowhere to break (a lone
 *  formula) */
function rebreak(t: TextIR, style: Style, W: number, lone: boolean): boolean {
  // (bare: its breaks stored without their space, as the reader stores them, so a text with none yet too: a space kept
  //  at a new break was measured with its line, revised Higher Human Biology 2013 P2 Q6's 0.54 pt over its room)
  const st = ownStyle(t, style), bare = txBareBreaks(t) || !t.paras.some((p) => p.runs.some((r) => r.lb));
  let changed = false;
  for (const p of t.paras) {
    const one = !p.runs.some((r) => r.lb);
    if (one && (!lone || wordsOf(p) <= LABEL_WORDS)) continue;
    const hang = p.hang ?? 0, para = layout.paraStyle(st, p);
    for (let done = -1; ;) {
      const { atoms, soft } = txAtoms(p), ranges = txLineRanges(atoms, soft);
      const k = paraLines(p, st).findIndex((l, n) => n > done && l.x + l.w > W + TOL);
      if (k < 0 || !ranges[k]) break;
      const breaks = flow(atoms, soft, ranges[k]!.s, k, W, hang, para);
      if (one && !breaks.size) break;
      p.runs = txRuns(atoms, breaks, bare) as Run[];
      changed = true;
      done = k;
    }
  }
  return changed;
}

/** the width to re-break a text at: the narrowest room of the lines over theirs */
const roomOver = (t: TextIR, style: Style, limits: readonly number[]) =>
  Math.min(...lines(t, style).flatMap((l, k) => { const r = limits[k] ?? limits[limits.length - 1]!; return l.x + l.w > r + TOL ? [r] : []; }));

/** the text re-broken at the room of its lines over theirs (a short last line's room beside a label, 198 pt under two of 380, is
 *  none for the rest: revised Higher Biology 2013 Q8's, squeezed over themselves), else, its lines not then in their own
 *  rooms, at its narrowest; its width that -> whether any was */
function rebroken(t: TextIR, style: Style, limits: readonly number[], lone: boolean): boolean {
  let W = roomOver(t, style, limits);
  if (!rebreak(t, style, W, lone)) return false;
  const room = (k: number) => Math.min(W, limits[k] ?? limits[limits.length - 1]!);
  if (!fits(t, style, lines(t, style).map((_, k) => room(k)))) { W = Math.min(...limits); rebreak(t, style, W, lone); }
  t.w = r2(W);
  return true;
}

const wordsOf = (p: TextIR["paras"][number]) => p.runs.map((r) => r.s ?? "x").join("").split(/\s+/).filter(Boolean).length;
const words = (t: TextIR) => t.paras.reduce((n, p) => n + wordsOf(p), 0);
const oneLine = (t: TextIR) => t.paras.length === 1 && !t.paras[0]!.runs.some((r) => r.lb || r.br);

/** the scale at which a text's lines fit their limits */
export function fitScale(t: TextIR, style: Style, limits: readonly number[]): number {
  let f = 1;
  lines(t, style).forEach((l, k) => { if (l.w > 0) f = Math.min(f, ((limits[k] ?? Infinity) - l.x) / l.w); });
  return Math.max(0, f);
}

/** a justified text set this far past its width has its lines' words drawn over each other */
export function squeezed(t: TextIR, style: Style): boolean {
  return lines(t, style).some((l) => l.justified && l.x + l.w > t.w + SQUEEZED);
}

/** a text's width once fitted: its lines held, a justified one's spread lines up to SLACK over it (the site draws them at
 *  the width, their spaces squeezed that little: old Higher Biology 2008 Q17's line 0.4 pt over, widening its text had
 *  drawn "behavioural" off its print); its narrowest room not crossed (an old paper's text moved onto the newest grid has
 *  that much less, Higher 2007 Q5's 9.8 pt) */
function settleWidth(t: TextIR, style: Style, limits: readonly number[]): void {
  const ls = lines(t, style), ends = ls.map((l) => l.x + l.w - (l.stretched ? SLACK : 0));
  t.w = r2(Math.max(Math.max(0, ...ends), Math.min(t.w, ...limits)));
}

export function fitText(f: Fitting, style: Style): Step {
  const { t, limits } = f;
  let step: Step = "fits";
  if (!fits(t, style, limits)) {
    const v = spacingFor(t, style, limits);
    if (v !== null) letterSpace(t, v);
    if (v !== null && fits(t, style, limits)) { step = "track"; f.tracked = v; }
    else {
      if (v !== null) letterSpace(t, -v);
      if (over(t, style, limits) <= SLACK) step = "stands";
      else if (f.code) step = "overflow";
      else if (f.inGroup) return "group";
      else if (rebroken(t, style, limits, f.lone)) {
        return fits(t, style, lines(t, style).map(() => t.w)) ? "rebroken" : "overflow";
      } else if (oneLine(t) && words(t) <= LABEL_WORDS) {
        const s = fitScale(t, style, limits);
        scaleText(t, style, Math.max(GROUP_MIN, Math.floor(s * 1000) / 1000));
        step = s >= GROUP_MIN ? "shrunk" : "overflow";
      } else step = "overflow";
    }
  }
  settleWidth(t, style, limits);
  return step;
}

/** a figure's or table's one size: texts still over decide it (the least that fits them, those GROUP_MIN can fit),
 *  every text of it takes it; a text the fit tracked drops that tracking where the size alone fits it (never its
 *  printed tracking) -> the scale and the texts still over */
export function fitGroup(texts: readonly Fitting[], pending: readonly Fitting[], style: Style): { scale: number; over: Fitting[] } {
  const fitting = pending.filter((f) => fitScale(f.t, style, f.limits) >= GROUP_MIN);   // (one no scale fits does not size the rest)
  if (!fitting.length) return { scale: 1, over: [...pending] };
  const want = Math.min(...fitting.map((f) => fitScale(f.t, style, f.limits)));
  const scale = Math.max(GROUP_MIN, Math.floor(want * 1000) / 1000);
  for (const f of texts) {
    if (f.code) continue;
    scaleText(f.t, style, scale);
    if (f.tracked) {
      letterSpace(f.t, -f.tracked);
      if (fits(f.t, style, f.limits)) f.tracked = undefined; else letterSpace(f.t, f.tracked);
    }
  }
  const out = pending.filter((f) => !fits(f.t, style, f.limits));
  for (const f of texts) settleWidth(f.t, style, f.limits);
  return { scale, over: out };
}
