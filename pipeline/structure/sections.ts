// Text sections (docs/converter/3_structure.md, "Text: lines and sections"): a region's lines of text,
// unclaimed glyphs only, as text objects whose paragraphs hold styled runs and the printed line breaks.
//   lineRecords(pg, mask, ctx) -> Rec[]: each line cut into chunks (text/chunks.ts), each chunk a record of runs
//   buildSections(pg, recs, ctx) -> Section[]
//   (a text whose paragraphs are justified to two edges is two texts: measuresApart)
//   workingApart(secs, style) -> Section[]: a "Space for working" note printed as its text's last paragraph or line (Higher
//     Computing Science 2019 Q4, 2022 Q2: "… 8 bits for the exponent." / "Space for working") a text of its own, to go
//     with the space under it (assemble/frame.ts); a paper's only
// A line of a label and its text ("•", "I", "1." then a tab's jump) is one record, its next lines hanging at the
// text. Each line's right edge is known before building: a line in a table's cell has the cell's inner edge (its
// inset from the cell's left kept on the right; a section's lines share its first's); the rest the first upright stroke
// beside it (a rule, a box's side), RULE_CLEAR short, before the column's measured edge (the text profile's `right`, on a scheme too), none
// where unmeasured (every break hard). Building:
// lines by (baseline, left), each continuing the latest section whose model carries
// on to it (a line step within STEP_TOL of the layout's predicted step, or that and the section's paragraph step: the
// model adds the step line by line, from each paragraph's first line),
// starting at its left (or its hang), nothing printed between; a break is soft where the next word would not have
// fitted before the edge, else hard; a paragraph with every line but its last at the edge and its spaces stretched or
// squeezed is justified (j; ja with its last line fitted too). In a multiple-choice piece an option's letter alone
// joins no other line, nor any line it, and a line beside one starts a section (an option's value). Each paragraph
// then gets its tracking and its kerning (runs.ts).

import { isSpace, MIRRORED } from "../core/chars.ts";
import { BASELINE, type Box, r2, roundEven, smallestAt } from "../core/geom.ts";
import { layout } from "../core/site.ts";
import { median } from "../core/stats.ts";
import type { FontInfo, PageModel } from "../pdf/page.ts";
import { chunks, itemView, LABEL, Rules, spaceGaps, TAB, type Crossings, type Ends } from "../text/chunks.ts";
import { APART, regionText } from "../text/rows.ts";
import { glyphSubject, trace, TRACING } from "../core/trace.ts";
import { asPrinted, kerning, lifted, ownBase, paraKern, runs, track, type FormulaItem, type Kerning, type Run, type RunCtx } from "./runs.ts";

export const STEP_TOL = 0.4, EDGE_TOL = 0.6, NEAR_EDGE = 4.0;
const KERNED_END = 0.12;            // em: a pair kerned against the space that ends a line (Imprint's "f ", 0.11) holds its line short
const RULE_CLEAR = 1.5;             // pt: a line stops this far short of an upright stroke beside it (re-setting's CLEAR)
const MARKLIKE = /^\(?[0-9½¼¾]{1,3}\)?[•●+]?$/;

export interface Style { size: number; lf: number; ps: number; sup: { size: number; up: number }; sub: { size: number; down: number }; space: number
  steps?: readonly number[] }       // (the other line steps the document sets texts at: textprofile.ts)
export interface Rec {
  glyphs: number[]; runs: Run[]; base: number; line: number; alone: boolean;
  items: number[];                  // its glyphs and formulas (−1 − the index in ph) in order
  ph: readonly LineFormula[];       // its region's formulas (stage 3)
  x0: number; x1: number; dir: number; page: number; top: number; bottom: number;
  hang?: number;
  own?: number;                     // its own baseline where it printed BASELINE or more off its line's (ownBase): where it
                                    // is set, once the lines are joined by their line's
  right: number | null;             // the edge its line could have run to: its cell's inner edge, an upright rule beside it, or the column's (a line in it)
  cell: number;                     // the table cell it stands in (ctx.cells), −1 for none
}
export interface Para { runs: Run[]; hang?: number; align?: "j" | "ja"; kern?: 0; _mixed?: Kerning }   // (kern 0: printed
                                    // unkerned; _mixed: an InDesign paragraph printed partly kerned, kept kerned, the spacing
                                    // check's flag)
export const WORKING = /(?:^|[.?!)]\s+)space for (?:rough )?(?:working|calculations?)(?: if required)?\s*\.?\s*$/i;   // a note
                                    // the space under it is answer space, its question's last sentence or a text of its own:
                                    // "Space for working", "Space for calculation" (the biology courses'), "Space for working
                                    // if required" (Higher Applications of Mathematics'), "Space for rough working"
export const WORKING_ALONE = /^\s*space for (?:rough )?(?:working|calculations?)(?: if required)?\s*\.?\s*$/i;   // (that note
                                    // a text of its own)
export interface Section {
  t: "text"; x: number; y: number; w: number; paras: Para[]; page: number;
  ps?: number; lf?: number; rot?: number;
  lines: Rec[];                     // (its records, for the checks)
}
/** a formula as the text step places it: its run, where it printed, its page line (−1: a line of its own) */
interface LineFormula extends FormulaItem { line: number; id: number }
export interface TextCtx {
  run: RunCtx;
  formulas?: readonly LineFormula[];   // the region's formulas (stage 3)
  widest: number; space: number;    // the document's widest word space, its body's (em)
  vrules: readonly Box[]; crossings?: Crossings; ends?: Ends;
  uprights?: readonly Box[];        // every upright stroke drawn (a box's side too), as Rules wants them: what ends a line's room
  options: string; mcq: boolean;    // the course's option letters; a multiple-choice piece
  fonts: readonly FontInfo[];
  style: Style;
  cells: readonly Box[];            // the region's table cells (page coordinates)
  right: number | null;             // the column's edge
  drawings: readonly Box[];         // the region's drawings (nothing printed between two lines)
  dirs: readonly number[];          // DocModel.dirs: each direction's cos and sin
}

export function lineRecords(pg: PageModel, mask: Uint8Array, ctx: TextCtx): Rec[] {
  const ph = ctx.formulas ?? [], v = itemView(pg, ph), ln = pg.lines(), ch = v.ch, sp = (k: number) => isSpace(ch(k));
  const lines = ph.length ? withFormulas(pg, mask, ph) : regionText(pg, mask).lines().filter((l) => l.some((k) => !sp(k)));
  const starts = ctx.mcq ? [...new Set(lines.map((l) => Math.round(v.a0(l.find((k) => !sp(k))!) * 10) / 10))] : null;
  const bodyStarts = lines.map((l) => Math.round(v.a0(l.find((k) => !sp(k))!) * 10) / 10);
  const values = ctx.mcq ? lines.flatMap((l) => {     // (where what follows a line's opening option letter starts)
    const ids = Array.from(l).filter((k) => !sp(k));
    return ids.length > 1 && ctx.options.includes(ch(ids[0]!)) ? [Math.round(v.a0(ids[1]!) * 10) / 10] : [];
  }) : null;
  const vr = new Rules(ctx.vrules), up = new Rules(ctx.uprights ?? ctx.vrules), recs: Rec[] = [];
  const text = (ids: readonly number[]) => ids.filter((k) => !sp(k)).map(ch).join("");
  const cellOf = (x0: number, top: number, x1: number, bottom: number): number => smallestAt(ctx.cells, (x0 + x1) / 2, (top + bottom) / 2);   // (a
                                                      // table's in a cell: its own, Higher Mathematics 2024 scheme Q10's synthetic division)
  // (outside a table, an upright stroke beside the line before the column's edge (old Higher Mathematics schemes' notes in
  //  drawn boxes: their lines broke at the box's side, softly); the column's edge only a line ending within it's (2009 MS's
  //  primary method, a box right of the text's column, and 2010's notes run past it had no room to grow)
  const rightOf = (x0: number, x1: number, base: number, size: number, cell: number): number | null => {
    if (cell >= 0) return ctx.cells[cell]![2] - Math.max(x0 - ctx.cells[cell]![0], 1);
    const column = ctx.right !== null && x1 <= ctx.right + EDGE_TOL ? ctx.right : null, rule = up.after(x1, base, size);
    return rule !== null && (column === null || rule - RULE_CLEAR < column) ? rule - RULE_CLEAR : column;
  };
  const baseOf = (l: ArrayLike<number>) => {          // (a page line's; a formula's own line, or lines it joined: theirs)
    const first = Array.from(l).find((q) => !sp(q))!;
    if (!ph.length) return ln.baseline[ln.line[first]!]!;
    const lines = new Set(Array.from(l).filter((q) => q >= 0 && !sp(q)).map((q) => ln.line[q]!));
    if (lines.size === 1) return ln.baseline[[...lines][0]!]!;
    const level = Array.from(l).filter((q) => !sp(q) && v.lv(q) === 0);
    return median((level.length ? level : Array.from(l).filter((q) => !sp(q))).map(v.y));
  };
  lines.forEach((l, k) => {
    const cs = chunks(pg, l, { widest: ctx.widest, space: ctx.space, vrules: ctx.vrules, starts, values, bodyStarts, options: ctx.options, fonts: ctx.fonts, crossings: ctx.crossings, ends: ctx.ends }, ph);
    const base = baseOf(l);
    cs.forEach((c, ci) => {
      const printed = c.filter((q) => !sp(q));
      if (!printed.length) return;
      const rs = runs(pg, ln, c, ctx.run, ph);
      if (!rs.length) return;
      const x1 = Math.max(...printed.map(v.a1)), x0 = v.a0(printed[0]!);
      const besides = () => cs.slice(1).every((d) => {   // (marks beside it, "1", "½", "(2)", or chunks in other cells)
        const pd = d.filter((q) => !sp(q)), dx = v.a0(pd[0]!);
        return vr.between(x1, dx, base, v.size(pd[0]!)) || (MARKLIKE.test(text(pd)) && dx > x1);
      });
      const top = Math.min(...printed.map((q) => v.box(q, 1))), bottom = Math.max(...printed.map((q) => v.box(q, 3))), cell = cellOf(x0, top, x1, bottom);
      // (formulas alone, nothing of their line on its baseline: that is their own part's, their baseline theirs, Higher
      //  Mathematics 2019 scheme Q6's dy/dx=…, its line dx's, the marks beside it all raised)
      const alone = printed.every((q) => q < 0) && !Array.from(l).some((q) => q >= 0 && !sp(q) && v.lv(q) === 0) ? median(printed.map(v.y)) : null;
      const at = alone ?? lifted(pg, c, ph)?.base ?? base, own = ownBase(pg, c, ph);
      recs.push({ glyphs: c.filter((q) => q >= 0), items: c, ph, runs: rs, base: at, line: k, alone: cs.length === 1 || (ci === 0 && besides()), x0, x1,
        dir: v.dir(printed[0]!), page: pg.index, top, bottom, right: rightOf(x0, x1, base, v.size(printed[0]!), cell), cell,
        ...(own !== null && Math.abs(own - at) >= BASELINE ? { own } : {}) });
    });
  });
  return hanging(pg, recs, vr);
}

/** the region's lines with its formulas in them: each page line's glyphs nobody has, each formula on its page line (on
 *  a line of its own where it has none), lines on one baseline joined where a formula leaves no gap of APART em
 *  between them (the page cut its row where the formula's parts left it empty) */
function withFormulas(pg: PageModel, mask: Uint8Array, ph: readonly LineFormula[]): number[][] {
  const ln = pg.lines(), v = itemView(pg, ph), sp = (k: number) => isSpace(v.ch(k)), byLine = new Map<number, number[]>(), alone: number[][] = [];
  for (let li = 0; li < ln.n; li++) {
    const ids = Array.from(ln.order.subarray(ln.start[li]!, ln.start[li + 1]!)).filter((k) => mask[k] === 1);
    if (ids.some((k) => !sp(k))) byLine.set(li, ids);
  }
  ph.forEach((f, i) => { if (f.line >= 0) (byLine.get(f.line) ?? byLine.set(f.line, []).get(f.line)!).push(-1 - i); else alone.push([-1 - i]); });
  type L = { ids: number[]; base: number; x0: number; x1: number; size: number; maths: boolean; order: number };
  const info = (ids: number[], order: number): L => {
    const printed = ids.filter((k) => !sp(k)), level = printed.filter((k) => v.lv(k) === 0);
    return { ids, base: median((level.length ? level : printed).map(v.y)), x0: Math.min(...printed.map((k) => v.box(k, 0))), x1: Math.max(...printed.map((k) => v.box(k, 2))),
      size: median(printed.map(v.size)), maths: ids.some((k) => k < 0), order };
  };
  let ls = [...[...byLine.entries()].map(([li, ids]) => info(ids, li)), ...alone.map((ids, i) => info(ids, ln.n + i))];
  for (let merged = true; merged;) {
    merged = false;
    for (const a of ls) {
      const b = ls.find((o) => o !== a && (a.maths || o.maths) && Math.abs(o.base - a.base) <= BASELINE && Math.max(o.x0 - a.x1, a.x0 - o.x1) <= APART * Math.max(a.size, o.size));
      if (!b) continue;
      ls = [...ls.filter((o) => o !== a && o !== b), info([...a.ids, ...b.ids], Math.min(a.order, b.order))];
      merged = true;
      break;
    }
  }
  return ls.sort((a, b) => a.order - b.order).map((l) => l.ids.map((k, i) => ({ k, i })).sort((p, q) => v.a0(p.k) - v.a0(q.k) || p.i - q.i).map((e) => e.k));
}

/** a line of two chunks, a label and its text, as one record: the label, a tab, the text, its lines hanging at the text;
 *  never a text on another baseline, which keeps its own (Mechanics 2016 scheme Q14's "•⁵": a 7 pt 5 printed apart from
 *  its 16 pt bullet, 5 pt over its baseline, was drawn on it) */
function hanging(pg: PageModel, recs: Rec[], vr: Rules): Rec[] {
  const g = pg.glyphs, byLine = new Map<number, Rec[]>(), out: Rec[] = [];
  for (const r of recs) (byLine.get(r.line) ?? byLine.set(r.line, []).get(r.line)!).push(r);
  for (const rs of byLine.values()) {
    rs.sort((a, b) => a.x0 - b.x0);
    if (rs.length === 2) {
      const [a, b] = rs as [Rec, Rec], label = a.runs.map((r) => r.s ?? "").join("").trim(), gap = b.x0 - a.x1;
      const size = Math.max(...a.glyphs.map((k) => g.size[k]!));
      if (LABEL.test(label) && a.dir === 0 && b.dir === 0 && Math.abs((b.own ?? b.base) - (a.own ?? a.base)) < BASELINE && gap <= (TAB[1] + 0.3) * size && !vr.between(a.x1, b.x0, a.base, size)) {
        out.push({ ...a, runs: [...a.runs, { tab: 1 }, ...b.runs], glyphs: [...a.glyphs, ...b.glyphs], items: [...a.items, ...b.items], x1: b.x1, alone: true, hang: b.x0 - a.x0,
          top: Math.min(a.top, b.top), bottom: Math.max(a.bottom, b.bottom), right: a.right });
        continue;
      }
    }
    out.push(...rs);
  }
  return out;
}

/** the width of a line's first word (a number and its unit as one) */
function firstWord(pg: PageModel, rec: Rec): number {
  const v = itemView(pg, rec.ph), ch = v.ch, word: number[] = [];
  for (const k of rec.items) {
    if (isSpace(ch(k))) {
      if (word.length && !word.filter((q) => v.lv(q) === 0).every((q) => /^[0-9.·]$/.test(ch(q)) || /^\p{Nd}$/u.test(ch(q)))) break;
      if (word.length) word.push(k);
      continue;
    }
    word.push(k);
  }
  const printed = word.filter((q) => !isSpace(ch(q)));
  return printed.length ? v.a1(printed[printed.length - 1]!) - v.a0(printed[0]!) : 0;
}

/** a line's word gaps, em: its printed spaces', else, a line printed with none, each word placed on its own, those its runs
 *  hold a space for (AH Biology 2022 Q7's axis: nine years, 0.04 em tighter than the page's spaces) */
function wordGaps(pg: PageModel, rec: Rec, ctx: TextCtx): number[] {
  const printed = spaceGaps(pg, rec.items, ctx.fonts, rec.ph), g = pg.glyphs, out: number[] = [];
  if (printed.length) return printed;
  for (const r of rec.runs) if (r.s && r._g) [...r.s].forEach((c, i) => {
    const a = r._g![i - 1] ?? -1, b = r._g![i + 1] ?? -1;
    if (isSpace(c) && r._g![i]! < 0 && a >= 0 && b >= 0) out.push((g.a0[b]! - g.a1[a]!) / g.size[b]!);
  });
  return out;
}

/** how a line's word spaces were set: 1 stretched, −1 squeezed, 0 as the document sets them (beyond a tracking set on
 *  its letters, which a gap holds twice, after a word's last letter and after the space: N5 ESOL 2022's Writing tasks at
 *  −12, N5 French's adverts at −24; never the little a justified line's letters give, AH English 2026's passage at −4) */
function spacing(pg: PageModel, rec: Rec, ctx: TextCtx): number {
  const pairs = rec.runs.flatMap((r) => r._t ?? []), m = pairs.length >= TRACKED_PAIRS ? median(pairs) : 0, t = Math.abs(m) >= SPACING_TOL ? m : 0;
  const gaps = wordGaps(pg, rec, ctx), d = gaps.length ? median(gaps) - ctx.style.space - 2 * t : 0;
  return Math.abs(d) <= SPACING_TOL ? 0 : d > 0 ? 1 : -1;
}

const SPACING_TOL = 0.008;          // em: spaces this near the document's are as it sets them; tracking this much at least is set
const TRACKED_PAIRS = 12;           // a line's letter pairs: this many at least measure its tracking
const letter = (rec: Rec, options: string) => { const t = rec.runs.map((r) => r.s ?? "").join("").trim(); return t.length === 1 && options.includes(t); };
const WRAPPED = 2.0;                 // em: a soft break's next line at most this far under it (further: a gap)
const BESIDE = 1.5;                  // pt: a line whose baseline is this near a lone option letter's, right of it, is set beside it
const EVEN = 0.02;                   // pt: this many of a text's steps in a row this near each other are printed exactly, a step of
const EVEN_STEPS = 3;                //  its own (a text's lines, of one size; its paragraphs)
const OWN_MIN = 0.1;                 // pt: and this far from the document's, past half its grid (Higher English 2023's play extracts,
                                     // 13.0 pt lines and 18.67 pt speeches against its 13.2 and 18.85, 4 pt adrift a page)
const even = (v: readonly number[], n = EVEN_STEPS) => (v.length >= n && Math.max(...v) - Math.min(...v) <= EVEN ? median(v) : null);

export function buildSections(pg: PageModel, recs: Rec[], ctx: TextCtx): Section[] {
  const style = ctx.style, letters = ctx.mcq ? recs.filter((r) => letter(r, ctx.options)) : [];
  const beside = (rec: Rec) => letters.some((l) => l !== rec && Math.abs(l.base - rec.base) <= BESIDE && l.x1 <= rec.x0 + 1);
  type Sec = Section & { _x: number; _model: number; _ps?: number; _lf?: number; _steps: [number, number][]; _paras: [number, number][] };
                                                      // (each printed line step and paragraph gap, with its line's size)
  const between = (a: Rec, b: Rec) => {               // (something printed between two lines over their extent)
    const x0 = Math.min(a.x0, b.x0), x1 = Math.max(a.x1, b.x1);
    if (recs.some((r) => r !== a && r !== b && a.base < r.base && r.base < b.base && r.x0 < x1 && r.x1 > x0)) return true;
    return ctx.drawings.some((d) => { const y = (d[1] + d[3]) / 2; return a.base + 1 < y && y < b.top - 0.5 && d[0] < x1 && d[2] > x0; });
  };
  const soft = (sec: Sec, last: Rec, rec: Rec) => {  // (the section's edge: its first line's, as its inset from its cell)
    const right = sec.lines[0]!.right;
    if (right === null || last.x1 > right + EDGE_TOL || last.x1 < right - NEAR_EDGE * style.size) return false;
    return last.x1 + style.space * style.size + firstWord(pg, rec) > right + 0.01;   // (the print's word space: its face's)
  };
  // a text's second line one of the document's other steps below its first (a step its texts print in runs of lines:
  // textprofile.ts' steps) is set at that step, its lines judged by it from there, as by lf (N5 RMPS 2018's scheme sets
  // texts at 12.3 pt beside its 12.78, AH Chemistry 2025's cells at 12.78 beside its 13.31: broken at every line once the
  // document's step was measured exactly); or the step it printed at, where its first line broke soft (the next word
  // would not have fitted before the edge: one paragraph, at whatever step), words either side of the break, and a third
  // line follows at that step too, a run as the text profile counts one (old Higher Mathematics schemes' notes, 1.5 em in
  // a drawn box, every line a text of its own once; not Higher Chemistry 2015 scheme Q5's "This is an open ended
  // question" over "1 mark: …", a paragraph's gap)
  const word = (r: Run | undefined) => r !== undefined && r.tex === undefined && /\S/.test(r.s ?? "");
  const wrapped = (a: Rec, b: Rec) => word(a.runs.findLast((r) => !r.lb && !r.br && /\S/.test(r.s ?? r.tex ?? ""))) && word(b.runs.find((r) => /\S/.test(r.s ?? r.tex ?? "")));   // (words at
                                                      // the break: only a word wraps, never a line of equations, Higher Physics 2015 scheme Q8's)
  // (the run's step from a text's second line on: first to last over its count, as the text profile measures one, a
  //  grid's rounding gone (AH History 2018 scheme Q56's 13.92 and 14.06 pt in turn: its first step, 0.5 pt off by the
  //  14th line); null short of a third line)
  const runStep = (rec: Rec, st: number): number | null => {
    let n = 1, at = rec.base;
    for (;;) {
      const next = recs.find((r) => r.alone && r.dir === rec.dir && r.cell === rec.cell && Math.abs(r.x0 - rec.x0) <= STEP_TOL && Math.abs(r.base - at - st) <= STEP_TOL);
      if (!next) break;
      at = next.base; n++;
    }
    return n >= 2 ? (at - (rec.base - st)) / n : null;
  };
  const ownStep = (st: number, size: number) => style.steps?.find((s) => Math.abs(st - s * size) <= STEP_TOL);
  const own = (sec: Sec, rec: Rec, pred: number) => (sec._lf === undefined ? pred : layout.step(rec.runs, { ...style, lf: sec._lf }));
  const kept = (steps: readonly [number, number][]) => {   // (the step lines of one size keep, printed exactly, off the document's)
    const st = even(steps.map(([g]) => g)), size = steps[0]?.[1] ?? 0;
    return st !== null && steps.every(([, s]) => s === size) && Math.abs(st - style.lf * size) >= OWN_MIN ? st / size : null;
  };
  const held = (sec: Sec, rec: Rec, size: number) =>   // (so from here: a paragraph's third line on would fall STEP_TOL out at the document's)
    sec._lf === undefined && sec._steps.length ? kept([...sec._steps, [rec.base - sec.lines[sec.lines.length - 1]!.base, size]]) : null;
  const step = (sec: Sec, rec: Rec, pred: number): "line" | "para" | "own" | null => {
    const last = sec.lines[sec.lines.length - 1]!;
    if (!last.alone || last.dir !== rec.dir || last.cell !== rec.cell) return null;   // (lines in two of a table's cells are
                                                      // two texts: AH CS 2026 MS Q8's code line in the cell under a note)
    if (ctx.mcq && (letter(rec, ctx.options) || sec.lines.some((l) => letter(l, ctx.options)) || beside(rec))) return null;   // (an option's letter
                                                      // alone; an option's value starts on its letter's line: revised AH Chemistry 2013 Q10's equations)
    const st = rec.base - sec._model, at = own(sec, rec, pred), size = layout.lineSize(rec.runs, style);
    const kind = held(sec, rec, size) !== null ? "own" : Math.abs(st - at) <= STEP_TOL ? "line" : Math.abs(st - at - (sec._ps ?? style.ps)) <= STEP_TOL ? "para"
      : sec.lines.length === 1 && sec._lf === undefined && (ownStep(st, size) !== undefined || (size <= st && st < WRAPPED * size && wrapped(last, rec) && soft(sec, last, rec) && runStep(rec, st) !== null)) ? "own" : null;
    if (kind === null) return null;
    const item = rec.hang !== undefined;
    const start = kind !== "para" && !item ? sec._x + (sec.paras[sec.paras.length - 1]!.hang ?? 0) : sec._x;
    if (Math.abs(rec.x0 - start) > STEP_TOL || between(last, rec)) return null;
    if (kind === "own" && item) return null;
    if (item || kind === "para") { const ps = kind === "line" ? 0 : style.ps; if ((sec._ps ?? ps) !== ps) return null; }
    return kind;
  };
  const para = (rec: Rec): Para => ({ runs: [...rec.runs], ...(rec.hang ? { hang: r2(rec.hang) } : {}) });
  const secs: Sec[] = [];
  for (const rec of [...recs].sort((a, b) => a.base - b.base || a.x0 - b.x0)) {
    let joined = false;
    if (rec.alone && rec.dir === 0) {
      const pred = layout.step(rec.runs, style);
      for (let i = secs.length - 1; i >= 0 && !joined; i--) {
        const sec = secs[i]!, kind = step(sec, rec, pred);
        if (!kind) continue;
        if (kind === "own") {                         // (its own step from here)
          const st = rec.base - sec._model, size = layout.lineSize(rec.runs, style);
          sec._lf = held(sec, rec, size) ?? ownStep(st, size) ?? roundEven(runStep(rec, st)! / size, 4);
        }
        const fresh = kind === "para" || rec.hang !== undefined, gap = rec.base - sec.lines[sec.lines.length - 1]!.base;
        if (kind === "para") sec._paras.push([gap, layout.lineSize(rec.runs, style)]);
        else if (!fresh) sec._steps.push([gap, layout.lineSize(rec.runs, style)]);
        if (fresh) { sec._ps = kind === "line" ? 0 : style.ps; sec.paras.push(para(rec)); }
        else {
          const p = sec.paras[sec.paras.length - 1]!, isSoft = soft(sec, sec.lines[sec.lines.length - 1]!, rec);
          if (TRACING) trace(isSoft ? "sections.soft" : "sections.hard", [glyphSubject(pg, rec.glyphs.find((k) => !isSpace(pg.glyphs.c[k]!)) ?? rec.glyphs[0]!)]);
          p.runs.push(isSoft ? { lb: 1 } : { br: 1 }, ...rec.runs);
        }
        sec.lines.push(rec);
        sec._model = fresh ? rec.base : sec._model + (kind === "own" ? rec.base - sec._model : own(sec, rec, pred));   // (a paragraph's lines step from its first: the paragraph step,
                                                      //  printed as rounded and measured to a bin, is no error its lines inherit;
                                                      //  N5 History 2025's scheme measures 6.0 pt or 6.25 by its step's last digit)
        joined = true;
      }
    }
    if (!joined) secs.push({ t: "text", x: rec.x0, y: 0, w: 0, paras: [para(rec)], page: rec.page, lines: [rec], _x: rec.x0, _model: rec.base, _steps: [], _paras: [] });
  }
  for (const sec of secs) for (const l of sec.lines) if (l.own !== undefined) l.base = l.own;   // (joined by their line's
                                                      //  baseline, set on their own: a bullet 0.5 pt over its formula's no line of the text above)
  return secs.flatMap((sec) => {
    const first = sec.lines[0]!, right = first.right, x0 = r2(first.x0), out: Section = { t: "text", x: x0, y: 0, w: 0, paras: sec.paras, page: sec.page, lines: sec.lines };
    sec._lf ??= kept(sec._steps) ?? undefined;       // (its lines all a step of their own)
    const ps = even(sec._paras.map(([gap, size]) => gap - (sec._lf ?? style.lf) * size));
    if (sec._ps === 0 && style.ps) out.ps = 0;        // (list items a line apart)
    else if (ps !== null && Math.abs(ps - style.ps) >= OWN_MIN) out.ps = r2(ps);
    if (sec._lf !== undefined) out.lf = roundEven(sec._lf, 4);   // (its lines a step of their own)
    const own = out.lf === undefined ? style : { ...style, lf: out.lf };   // (its first line placed as the site sets it: at its own
    out.y = r2(first.base - layout.first(first.runs, own));               //  step, half its leading over the first line)
    const ends = sec.lines.map((l) => l.x1);
    out.w = right !== null && first.dir === 0 && right - NEAR_EDGE * style.size <= Math.max(...ends) && Math.max(...ends) <= right + EDGE_TOL ? r2(right - x0) : r2(Math.max(...ends) - x0);
    if (first.dir !== 0) {                            // (turned about its box's top-left corner)
      const g = pg.glyphs, k = first.glyphs.find((q) => !isSpace(g.c[q]!))!, c = ctx.dirs[2 * first.dir]!, sn = ctx.dirs[2 * first.dir + 1]!;
      const f = layout.first(first.runs, own);
      if (c < -0.99 && sec.lines.length === 1 && first.items.every((q) => q >= 0) && (g.ink[4 * k + 1]! + g.ink[4 * k + 3]!) / 2 < g.y[k]!) {
        const ks = first.glyphs.filter((q) => !isSpace(g.c[q]!));   // (set leftwards, its ink over its baseline: mirrored, not turned
        out.x = r2(Math.min(...ks.map((q) => g.box[4 * q]!)));       //  (N5 Chemistry 2023 Q4's "+" and "H" in a diagram, symmetric):
        out.y = r2(g.y[k]! - f);                                      //  upright where it printed, its letters in the page's order)
        out.paras = out.paras.map((p) => ({ ...p, runs: [...p.runs].reverse().map((r) => (r.s ? { ...r, s: [...r.s].reverse().map((ch) => MIRRORED[ch] ?? ch).join(""),
          ...(r._g ? { _g: [...r._g].reverse() } : {}) } : r)) }));
        out.lines = sec.lines.map((l) => ({ ...l, x0: -l.x1, x1: -l.x0, base: -l.base, top: -l.bottom, bottom: -l.top }));
      } else {
        out.rot = r2((Math.atan2(sn, c) * 180) / Math.PI);
        out.x = r2(g.x[k]! + f * sn); out.y = r2(g.y[k]! - f * c);
      }
    }
    let i = 0;
    const edges: (number | null)[] = [];              // (each paragraph's: the edge it is justified to)
    for (const p of out.paras) {                      // (justified: every line but the last at the edge)
      const n = p.runs.filter((r) => r.lb || r.br).length + 1, lns = sec.lines.slice(i, i + n);
      i += n;
      const pe = lns.map((l) => l.x1), tail = pe[pe.length - 1]!, top = Math.max(...pe.slice(0, -1));
      const last = (right !== null && Math.abs(tail - right) <= EDGE_TOL) || (pe.length > 1 && Math.abs(tail - top) <= EDGE_TOL) ? spacing(pg, lns[lns.length - 1]!, ctx) : 0;   // (its last
                                      // line fitted too: at the edge, or level with its others)
      // (a line a forced break ends short of the others is a block's last, as the paragraph's is: lines justified in
      //  blocks, old AH Biology 2009 MS Q1's answers "Older trees … than in / North Creek OR …", each its own line on;
      //  two lines left to judge at least, one line at the edge with spaces a hair wide no justified block, AH Biology
      //  2023 MS Q13's "1. Diagram/description of / generalised structure of an / amino acid."; never a line its spaces
      //  stretched, set to fill though a break ends it, Higher Business Management 2016 P1 Q1's "is   also   harnessing")
      const forced: number[] = [];
      p.runs.reduce((j, r) => (r.br && forced.push(j), r.lb || r.br ? j + 1 : j), 0);
      let ends = new Set(forced.filter((j) => pe[j]! < top - EDGE_TOL && spacing(pg, lns[j]!, ctx) <= 0));
      if (n - 1 - ends.size < 2) ends = new Set();
      const body = lns.slice(0, -1).filter((_, j) => !ends.has(j));
      const fitted = [...body.map((l) => l.x1), ...(last ? [tail] : [])];
      // (lines level, a lone one at the edge or level with another line of its text: one short line with wide spaces is
      //  no justified paragraph, N5 2023 Q11; level lines short of the edge are, set beside a figure, Higher 2017 Q12,
      //  or in a box, AH 2016 Q2's test case)
      const end = Math.max(...fitted);
      edges.push(null);
      const atEdge = right === null || fitted.length > 1 || end >= right - NEAR_EDGE * style.size
        || sec.lines.filter((l) => Math.abs(l.x1 - end) <= EDGE_TOL).length > 1
        || (fitted.length === body.length && body.every((l) => spacing(pg, l, ctx) > 0 && spaceGaps(pg, l.items, ctx.fonts, l.ph).length >= 3));   // (its lines'
                                      // spaces all stretched: justified in a box, AH CS 2016 Q2's playlist, Higher CS 2017 Q12)
      const short = end - Math.min(...fitted);       // (lines all stretched may end a kerned pair short: old Higher Chemistry 2015 Q39's "of ", 1.1 pt)
      const level = short <= EDGE_TOL || (short <= KERNED_END * style.size && body.every((l) => spacing(pg, l, ctx) > 0));
      if (fitted.length && atEdge && level && tail <= end + EDGE_TOL && (last || body.some((l) => spacing(pg, l, ctx)))) {
                                      // (its last line no longer than the others: N5 Physics 2019 Q12's label "1 mm thick / lead
                                      //  window", its first line's spaces wide, is set flush left)
        p.align = last > 0 ? "ja" : "j";
        if (TRACING) trace("sections.justified", [glyphSubject(pg, lns[0]!.glyphs.find((k) => !isSpace(pg.glyphs.c[k]!)) ?? lns[0]!.glyphs[0]!)], { last });
        edges[edges.length - 1] = end;
        out.w = r2(end - x0);                           // (widths along the lines: a turned text's x is its page corner)
        let j = 0;                                      // (a fitted line's forced break soft, a block's last's kept)
        p.runs = p.runs.map((r) => { const at = j; if (r.lb || r.br) j++; return r.br && !ends.has(at) ? { lb: 1 } : r; });
      } else if (n === 1 && (out.paras.length === 1 || Math.abs(pe[0]! - x0 - out.w) <= EDGE_TOL) && wordGaps(pg, lns[0]!, ctx).length >= 3 && spacing(pg, lns[0]!, ctx) !== 0) {
        edges[edges.length - 1] = pe[0]!;
        p.align = "ja";                               // (a line alone, its spaces all set wider or tighter, to fit: a justified paragraph's first, a graph's axis printed as one row, AH Biology 2022 Q7's years;
        if (out.paras.length === 1) out.w = r2(pe[0]! - x0);   //  in a text of others, where it ends at its edge: N5 CS 2019 Q19)
      }
    }
    for (const p of out.paras) {                      // (a paragraph's tracking, set for it by hand: first without the pairs
      const lines = layout.linesOf(p) as Run[][];   //  its kerning tells, then with them as kerned or not; its kerning
      track(lines);                                           //  InDesign's per paragraph, Word's per document)
      const own = ctx.run.docKern === null ? kerning(pg, lines, ctx.run.fonts) : null, verdict = ctx.run.docKern ?? paraKern(own!);
      if (verdict === "unkerned") p.kern = 0;
      else if (verdict === "mixed" && own) p._mixed = own;
      track(lines, p.kern === 0 ? "plain" : "kerned");
      if (!p.align) for (const ln of lines) asPrinted(pg, ln, ctx.run);   // (its spaces as printed: it is not justified)
    }
    return measuresApart(out, edges, style);
  });
}

/** a text cut where the edge its paragraphs are justified to moves, or a paragraph runs past it, by more than an em (less:
 *  a line's slack, Higher CS 2017 Q12's 2 pt): one width would stretch the narrower ones over what stands beside them (the
 *  figure N5 Biology 2015 Q13's first paragraphs print beside) */
function measuresApart(s: Section, edges: readonly (number | null)[], style: Style): Section[] {
  if (s.rot !== undefined || s.paras.length < 2 || !edges.some((e) => e !== null)) return [s];
  const out: Section[] = [];
  let paras: Para[] = [], lines: Rec[] = [], edge: number | null = null, i = 0;
  const close = () => {
    const first = lines[0]!;
    out.push({ ...s, x: r2(first.x0), y: r2(first.base - layout.first(first.runs, style)), w: r2((edge ?? Math.max(...lines.map((l) => l.x1))) - first.x0), paras, lines });
    paras = []; lines = []; edge = null;
  };
  s.paras.forEach((p, k) => {
    const n = p.runs.filter((r) => r.lb || r.br).length + 1, lns = s.lines.slice(i, i + n), e = edges[k]!, end = Math.max(...lns.map((l) => l.x1));
    i += n;
    const widest = Math.max(-Infinity, ...lines.map((l) => l.x1));
    const moved = e === null ? edge !== null && end > edge + style.size : edge !== null ? Math.abs(e - edge) > style.size : widest > e + style.size;
    if (paras.length && moved) close();
    paras.push(p); lines.push(...lns);
    edge = e ?? edge;
  });
  close();
  return out.length > 1 ? out : [s];
}

export function workingApart(secs: readonly Section[], style: Style): Section[] {
  return secs.flatMap((s) => {
    const last = s.paras[s.paras.length - 1], n = last ? 1 + last.runs.filter((r) => r.lb || r.br).length : 0;
    const apart = (keep: Para[], note: Para, k: number): Section[] => {   // (the note's k last lines a text of their own)
      const lines = s.lines.slice(-k), first = lines[0]!;
      return [{ ...s, paras: keep, lines: s.lines.slice(0, -k) },
        { t: "text" as const, x: r2(first.x0), y: r2(first.base - layout.first(first.runs, style)), w: r2(Math.max(...lines.map((l) => l.x1)) - first.x0), paras: [note], page: s.page, lines }];
    };
    if (!last || s.rot !== undefined) return [s];
    if (s.paras.length >= 2 && WORKING_ALONE.test(last.runs.map((r) => r.s ?? "").join("")) && n < s.lines.length) return apart(s.paras.slice(0, -1), last, n);
    const cut = last.runs.findLastIndex((r) => r.lb || r.br);   // (or its last paragraph's last line: set at its text's own step
    if (cut < 0 || !WORKING_ALONE.test(last.runs.slice(cut + 1).map((r) => r.s ?? "").join(""))) return [s];   //  under a full line)
    return apart([...s.paras.slice(0, -1), { ...last, runs: last.runs.slice(0, cut) }], { runs: last.runs.slice(cut + 1) }, 1);
  });
}
