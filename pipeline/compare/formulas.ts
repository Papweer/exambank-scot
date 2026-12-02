import type { ExportObj as Obj, WorkFormula, WorkObject } from "../assemble/exported.ts";
import { r2 } from "../core/geom.ts";
import { layout } from "../core/site.ts";
import { median } from "../core/stats.ts";
import { INK as FORMULA_INK, lookAt, type Ink } from "../look/formula.ts";
import { crop, LIGHT_INK, sample, type Plane } from "../look/ink.ts";
import { SET_WITH } from "../text/design.ts";
import { box2, type Checking, type FrameInput } from "./checking.ts";
import { POS_ALONG, POS_DOWN, POS_DOWN_OTHER, POS_MS, type LineMove } from "./words.ts";

const FORMULA_PAD = 0.3;            // em round a drawn formula's box (its glyphs reach past MathJax's box)
const FORMULA_POS = 1.0;
const ROW = 1.0;
const BESIDE = 0.5;
const FORMULA_BACK = 1.5;

function inkBefore(p: Plane, x: number, y0: number, y1: number, back: number): number | null {
  const r0 = Math.max(0, Math.round(y0)), r1 = Math.min(p.h, Math.round(y1)), x1 = Math.round(x);
  for (let d = 1; d <= back && x1 - d >= 0; d++) for (let y = r0; y < r1; y++) if (p.data[y * p.w + x1 - d]! < LIGHT_INK) return d;
  return null;
}

export interface RowItem { id: string; what: string; box: number[]; base: number; move: [number | null, number]; same: boolean; formula: boolean; within: string; ends: [number, number]; size: number }

export function checkFormulas(c: Checking, moved: ReadonlyMap<string, LineMove[]>, keeps: boolean, within: ReadonlyMap<string, string>, items: RowItem[]): void {
  const { f, toFrame, rep, all } = c;
  if (!f.drawn.formulas || !f.formulaInk) return;
  const drawnFormulas = Object.values(f.maths ?? {}).flat();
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

function formulaLook(ck: Checking, b: number[], pf: WorkFormula, size: number, drawnFormulas: readonly number[][]): ReturnType<typeof lookAt> {
  const { f, S, px } = ck, pad = FORMULA_PAD * size, base = b[1]! + b[4]!;
  const cb = px([b[0]! - pad, b[1]! - pad, b[2]! + pad, b[3]! + pad]), c = crop(f.drawn.formulas!, cb), own = px(b);
  const cx0 = Math.floor(cb[0]), cy0 = Math.floor(cb[1]), half = (pad / 2) * S;
  for (const ob of drawnFormulas) {
    if (ob === b) continue;
    const r = px(ob);
    for (let y = Math.max(0, Math.floor(r[1] - half) - cy0); y < Math.min(c.h, Math.ceil(r[3] + half) - cy0); y++) {
      for (let x = Math.max(0, Math.floor(r[0] - half) - cx0); x < Math.min(c.w, Math.ceil(r[2] + half) - cx0); x++) {
        const X = x + cx0, Y = y + cy0;
        if (!(X >= own[0] && X < own[2] && Y >= own[1] && Y < own[3])) c.data[y * c.w + x] = 255;
      }
    }
  }
  let ink: Ink = { w: c.w, h: c.h, data: Uint8Array.from(c.data, (v) => (v < FORMULA_INK ? 1 : 0)), base: (base - (b[1]! - pad)) * S };
  if (Math.abs(size / pf.size - 1) > 0.005) {
    const k = pf.size / size, W = Math.max(1, Math.round(c.w * k)), H = Math.max(1, Math.round(c.h * k)), sm = sample(c, 0, 0, [1 / k, 0], [0, 1 / k], W, H);
    ink = { w: W, h: H, data: Uint8Array.from(sm.data, (v) => (v < FORMULA_INK ? 1 : 0)), base: ink.base * k };
  }
  const vis0 = Math.max(0, -cy0), vis1 = Math.min(c.h, f.drawn.formulas!.h - cy0), kk = ink.h / Math.max(c.h, 1);
  let printedInk = f.formulaInk!(pf);
  if (vis0 > 0 || vis1 < c.h) {
    const top = vis0 * kk - ink.base, bottom = vis1 * kk - ink.base, pi = printedInk;
    const data = Uint8Array.from(pi.data);
    for (let y = 0; y < pi.h; y++) if (y - pi.base < top || y - pi.base >= bottom) data.fill(0, y * pi.w, (y + 1) * pi.w);
    printedInk = { ...pi, data };
  }
  return lookAt(printedInk, ink, pf.size, S);
}

function formulaPlace(ck: Checking, id: string, w: WorkObject, pf: WorkFormula, b: number[], size: number, lead: boolean,
  rows: { moved: ReadonlyMap<string, LineMove[]>; keeps: boolean; within: ReadonlyMap<string, string>; items: RowItem[] }): void {
  const { f, S, x0, toFrame, P, rep } = ck, base = b[1]! + b[4]!;
  const at = toFrame(w, [pf.box[0]!, pf.base, pf.box[0]!, pf.base]), near = (m: LineMove) => Math.abs(m.base - at[1]);
  const line = f.sameFace ? undefined : rows.moved.get(id)?.filter((m) => near(m) < 0.5 * pf.size).sort((a, c) => near(a) - near(c))[0];
  const ref: [number | null, number] | null = f.sameFace ? [0, 0] : line ? [line.along ? line.move[0] : null, line.move[1]] : null;
  if (!f.sameFace && !line && !f.rebroken?.has(id)) { const pb = toFrame(w, pf.box); rows.items.push({ id, what: "formula", box: box2(b.slice(0, 4)), base: at[1],
    move: [rows.keeps && lead ? b[0]! - at[0] : null, base - at[1]], same: false, formula: true, within: rows.within.get(id)!, ends: [pb[0], pb[2]], size: pf.size }); }
  if (!ref || f.rebroken?.has(id)) return;
  const dy = base - at[1] - ref[1];
  let dx = ref[0] === null ? 0 : b[0]! - at[0] - ref[0];
  if (!f.sameFace && !lead && ref[0] !== null) {
    const back = Math.round(FORMULA_BACK * size * S);
    const band = (y: number) => [(y - 0.6 * size) * S, y * S] as const;
    const drawnGap = inkBefore(f.drawn.text, (b[0]! - x0) * S, ...band(base), back), printedGap = inkBefore(P().text, (at[0] - x0) * S, ...band(at[1]), back);
    if (drawnGap !== null && printedGap !== null) dx = (drawnGap - printedGap) / S;
  }
  if (f.sameFace ? Math.hypot(dx, dy) > FORMULA_POS : Math.abs(dx) > POS_MS || Math.abs(dy) > (line && !line.same ? POS_DOWN_OTHER : FORMULA_POS))
    rep.formulas.bad.push({ id, why: `formula drawn ${r2(dx)} pt along and ${r2(dy)} pt down from its printed place${f.sameFace ? "" : ` on its line (along: ${lead ? "from its line's start" : "from the text before it"})`}`, box: box2(b.slice(0, 4)) });
}

const GAP_EDGE = 0.5;
function inkIn(c: Checking, b: readonly number[], drawings = false): boolean {
  if (b[2]! <= b[0]!) return false;
  const r = c.px(b);
  for (const pl of drawings ? [c.P().lines] : [c.P().text, c.P().lines])
    for (let y = Math.max(0, Math.floor(r[1])); y < Math.min(pl.h, Math.ceil(r[3])); y++)
      for (let x = Math.max(0, Math.floor(r[0])); x < Math.min(pl.w, Math.ceil(r[2])); x++) if (pl.data[y * pl.w + x]! < LIGHT_INK) return true;
  return false;
}

// em: a tick in a font the site lacks prints this much lower than sqa-font's; its ink is no measure of its place.
const TICK_LINE = /^the line "[✓✗]/, TICK_DROP = 0.25;
export function checkRows(c: Checking, items: RowItem[], s: number): void {
  const { rep } = c;
  items.sort((a, b) => a.base - b.base);
  const band = (o: RowItem) => [o.base - 0.7 * o.size, o.base + 0.2 * o.size] as const;
  const beside = (it: RowItem, row: readonly RowItem[]) => {
    const [t, b] = band(it);
    return items.filter((o) => {
      if (o.id === it.id || TICK_LINE.test(o.what) || o.within !== it.within || o.ends[1] - o.ends[0] < it.ends[1] - it.ends[0] || row.includes(o)) return false;
      if (Math.max(o.ends[0] - it.ends[1], it.ends[0] - o.ends[1]) > SET_WITH * Math.max(o.size, it.size)) return false;
      const [ot, ob] = band(o);
      return Math.min(b, ob) - Math.max(t, ot) >= BESIDE * Math.min(b - t, ob - ot);
    });
  };
  for (let i = 0; i < items.length;) {
    let k = i;
    while (k < items.length && items[k]!.base - items[i]!.base <= ROW) k++;
    const row = items.slice(i, k);
    for (const it of row) {
      const likes = (os: RowItem[]) => (os.some((o) => o.same) ? os.filter((o) => o.same) : it.same ? [] : os);
      const inRow = row.filter((o) => o.id !== it.id), ref = likes([...inRow, ...beside(it, row)]);
      if (!ref.length) continue;
      const xs = likes(inRow).flatMap((o) => (o.move[0] === null || o.within !== it.within ? [] : [o.move[0]])), dx = it.move[0] !== null && xs.length ? it.move[0] - median(xs) : 0;
      const dy = it.move[1] - median(ref.map((o) => o.move[1])), held = it.formula ? FORMULA_POS : it.same && ref.every((o) => o.same) ? POS_DOWN : POS_DOWN_OTHER;
      const down = !it.same && TICK_LINE.test(it.what) ? Math.max(held, TICK_DROP * it.size) : held;
      if (Math.abs(dx) < POS_ALONG && Math.abs(dy) < down) continue;
      const why = `${it.what} drawn ${Math.abs(dx) / POS_ALONG >= Math.abs(dy) / down ? `${r2(Math.abs(dx))} pt ${dx > 0 ? "right" : "left"} of` : `${r2(Math.abs(dy))} pt ${dy > 0 ? "below" : "above"}`} the rest of its printed line`;
      (it.formula ? rep.formulas : rep.words).bad.push(it.formula ? { id: it.id, why, box: it.box } : { id: it.id, text: it.what, box: it.box, why });
    }
    const along = [...row].sort((a, b) => a.ends[0] - b.ends[0]);
    for (const [n, it] of along.entries()) {
      const prev = along.slice(0, n).reverse().find((o) => o.id !== it.id && o.within === it.within);
      if (!prev || prev.move[0] !== null) continue;
      const printed = it.ends[0] - prev.ends[1], drawn = it.box[0]! - prev.box[2]!;
      if (printed < -1 || printed > SET_WITH * prev.size || Math.abs(drawn - printed) < POS_ALONG + Math.abs(printed * (s - 1))) continue;
      if (inkIn(c, [prev.ends[1] + GAP_EDGE, it.base - 0.7 * it.size, it.ends[0] - GAP_EDGE, it.base + 0.2 * it.size])) continue;
      if (inkIn(c, [it.ends[0] - GAP_EDGE, it.base - 0.8 * it.size - GAP_EDGE, it.ends[1] + GAP_EDGE, it.base + 0.25 * it.size + GAP_EDGE], true)) continue;
      const why = `${it.what} drawn ${r2(Math.abs(drawn - printed))} pt ${drawn > printed ? "further from" : "nearer"} what is printed before it on its line (${r2(drawn)} pt, printed ${r2(printed)})`;
      if (!(it.formula ? rep.formulas : rep.words).bad.some((b) => b.id === it.id)) (it.formula ? rep.formulas : rep.words).bad.push(it.formula ? { id: it.id, why, box: it.box } : { id: it.id, text: it.what, box: it.box, why });
    }
    i = k;
  }
}
