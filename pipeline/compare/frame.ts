// Text drawn over text has no check of its own: a word in place off its print fails, and re-set text's overlaps are
// reset/overlaps.ts'.

import type { Measure, Section } from "../../site/js/core/layout.js";
import { filled } from "../../site/js/core/scheme.js";
import type { ExportObj as Obj, ExportQuestion, WorkObject } from "../assemble/exported.ts";
import { r2 } from "../core/geom.ts";
import { layout, metrics } from "../core/site.ts";
import { median } from "../core/stats.ts";
import { sample, type Plane } from "../look/ink.ts";
import { SCALE } from "../render/layers.ts";
import { KEEPS } from "../text/design.ts";
import { box2, placed, type Box, type Checking, type FrameInput, type FrameReport } from "./checking.ts";
import { checkCollisions } from "./collisions.ts";
import { checkOverrun, checkSlots } from "./edges.ts";
import { checkFormulas, checkRows, type RowItem } from "./formulas.ts";
import { checkLines, checkPictures } from "./lines.ts";
import { checkText, type LineMove, type TextInput } from "./words.ts";

const TURN_MARGIN = 1;
/** a run's width with a formula at its printed width (its placeholder's: the formulas' widths are theirs to report) */
const printedWidth: Measure = (run, style) => { const r = run as { tex?: string; _ph?: { w: number } }; return r.tex !== undefined && r._ph ? r._ph.w : layout.runWidth(run, style); };
const hasFormula = (o: Obj): boolean => !!o.paras?.some((p) => p.runs.some((r) => "tex" in r));
export function schemeFills(q: ExportQuestion): Map<string, string> {
  const out = new Map<string, string>(), state = { num: `${q.source.q}.` }, order = ["q", ...(q.parts ?? []).map((p) => p.label)];
  const parts = Object.fromEntries((q.parts ?? []).map((p) => [p.label, p.marks]));
  const rank = (k: string) => (order.includes(k) ? order.indexOf(k) : order.length);
  const keys = Object.keys(q.ms ?? {}).filter((k) => q.ms![k]!.objects?.length || q.ms![k]!.marks).sort((a, b) => rank(a) - rank(b) || (a < b ? -1 : 1));
  for (const k of keys) for (const [o] of placed((filled(q.ms![k], q.ms![k]!.marks, null, state, parts) as { objects: Obj[] }).objects)) if (o.t === "slot" && o.id) out.set(o.id, o._fill?.s ?? "");
  return out;
}

export function checkFrame(f: FrameInput): FrameReport {
  const S = SCALE, x0 = Math.min(0, f.frame.x0 ?? 0), reg = metrics("Regular"), A = reg.ascent / reg.upem, D = -reg.descent / reg.upem;
  const px = (b: readonly number[]): Box => [(b[0]! - x0) * S, b[1]! * S, (b[2]! - x0) * S, b[3]! * S];
  const toFrame = (w: WorkObject, b: readonly number[]): Box => {
    const r = f.frame.source[w.region] ?? f.frame.source[0]!;
    return [b[0]! - r.at[0], b[1]! - r.at[1] + r.dy, b[2]! - r.at[0], b[3]! - r.at[1] + r.dy];
  };
  let printed: { text: Plane; lines: Plane; head?: Plane } | null = null;
  const P = () => (printed ??= f.printed());
  const rep: FrameReport = { words: { n: 0, bad: [] }, pictures: { n: 0, bad: [] }, collisions: { n: 0, bad: [] }, slots: { n: 0, bad: [] }, overrun: { n: 0, bad: [] }, lines: { n: 0, bad: [] }, formulas: { n: 0, bad: [] }, objects: { n: 0, cleared: 0 } };
  const all = placed(f.frame.objects);
  const c: Checking = { f, S, x0, A, D, px, toFrame, P, rep, all };
  const within = new Map<string, string>();
  for (const [o, ox, oy] of all) if (o.id) within.set(o.id, `${r2(ox - (o.x ?? 0))},${r2(oy - (o.y ?? 0))}`);
  const moved = checkWords(c);
  // Re-setting moves whole blocks, never one line: each line and formula is checked against the others printed on its
  // line, and along it only where the frame keeps its printed sizes.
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
      // In place, each word is judged against where it would stand with every formula at its printed width.
      let carry: number[][] | undefined;
      if (hasFormula(o)) {
        const asPrinted = layout.wordsOf(o as Section, f.style, printedWidth);
        if (asPrinted.length === words.length && asPrinted.every((ln, l) => ln.length === words[l]!.length)) {
          carry = words.map((ln, l) => ln.map((wd, k) => wd.x0 - asPrinted[l]![k]!.x0));
          lines = layout.place(o as Section, f.style);
        }
      }
      const tracked = ((o as { paras?: { track?: number; runs?: { track?: number }[] }[] }).paras ?? []).some((p) => p.track || p.runs?.some((r) => r.track));
      t = { id: o.id, words, lb: w.lb, lh: w.lh, lw: w.lw, raised: w.raised, edited: !!w.edited, sides: sides(), scale: S, sameFace: f.sameFace, carry, A, D, onWord: f.onWord,
        ...(f.sameFace || f.rebroken?.has(o.id) ? {} : { reset: { along: !tracked } }),
        printedPx: (b) => px(toFrame(w, b)), drawnPx: (b) => px([ox + b[0]!, oy + b[1]!, ox + b[2]!, oy + b[3]!]), drawnBox: (b) => [ox + b[0]!, oy + b[1]!, ox + b[2]!, oy + b[3]!] };
    } else {
      if (!w.origin) continue;
      const a = (o.rot * Math.PI) / 180, u: [number, number] = [Math.cos(a), Math.sin(a)], v: [number, number] = [-Math.sin(a), Math.cos(a)], m = TURN_MARGIN * f.style.size;
      const ends = words.flat(), lu = Array.from({ length: w.lb.length >> 2 }, (_, k) => w.lb![4 * k + 2]!), lv = Array.from({ length: w.lb.length >> 2 }, (_, k) => w.lb![4 * k + 3]!);
      const W = Math.ceil((Math.max(o.w ?? 0, ...ends.map((e) => e.x1), ...lu) + 2 * m) * S), H = Math.ceil((Math.max(0, ...ends.map((e) => e.baseline + D * e.size), ...lv) + 2 * m) * S);
      const at0 = px(toFrame(w, [w.origin[0]!, w.origin[1]!, w.origin[0]!, w.origin[1]!])), d0 = px([ox, oy, ox, oy]);
      const turned = (p: Plane, c: Box) => sample(p, c[0] - m * S * (u[0] + v[0]), c[1] - m * S * (u[1] + v[1]), u, v, W, H);
      const local = (b: readonly number[]): Box => [(b[0]! + m) * S, (b[1]! + m) * S, (b[2]! + m) * S, (b[3]! + m) * S];
      t = { id: o.id, words, lb: w.lb, lh: w.lh, lw: w.lw, raised: w.raised, edited: !!w.edited, scale: S, sameFace: f.sameFace, A, D, onWord: f.onWord, printedPx: local, drawnPx: local, drawnBox: () => f.objects[o.id!] ?? [ox, oy, ox, oy],
        sides: { printedText: turned(P().text, at0), printedLines: turned(P().lines, at0), drawnText: turned(f.drawn.text, d0), drawnGraphics: turned(f.drawn.graphics, d0) } };
    }
    const r = checkText(t);
    if (r.lines.length && o.rot === undefined) moved.set(o.id, r.lines);
    rep.words.n += r.n; rep.words.bad.push(...r.bad);
    if (r.n) { rep.objects.n++; if (!r.bad.length) rep.objects.cleared++; }
    // The words a line's formulas carry along are one finding, the formulas'.
    if (lines) for (const l of new Set(r.carried.map((c) => c.line))) {
      const fs = lines[l]!.runs.filter(({ run }) => "tex" in run), moved = r.carried.filter((c) => c.line === l);
      const d = fs.reduce((s, { run, width }) => s + width - printedWidth(run, f.style), 0), most = fs.reduce((a, b) => (Math.abs(b.width - printedWidth(b.run, f.style)) > Math.abs(a.width - printedWidth(a.run, f.style)) ? b : a));
      rep.formulas.bad.push({ id: o.id, why: `${fs.length > 1 ? "formulas" : "formula"} drawn ${r2(Math.abs(d))} pt ${d > 0 ? "wider" : "narrower"} than printed, carrying ${moved.length} word${moved.length > 1 ? "s" : ""} of the line along`,
        box: box2([ox + most.x, oy + lines[l]!.baseline - f.style.size, ox + most.x + most.width, oy + lines[l]!.baseline]) });
    }
  }
  return moved;
}
