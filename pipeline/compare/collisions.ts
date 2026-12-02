// The frame checks: collisions (docs/converter/6_checks.md, "The comparison"), compare/frame.ts' summary.
// - collisions: a text or slot drawn through a line or drawing (drawn lines grown by a pixel, below LINE_INK or a
//   hairline's lighter grey, as connected pieces) that its print does not touch: CROSS em² of its ink over one piece
//   fails unless the print's text is over the same piece within an em (TOL). A text's formulas are its ink too (the
//   formula plane in their drawn boxes; the print's, each one replayed where it printed), CROSS_FORMULA em² of theirs
//   failing where it runs through the line (one stroke across a hairline; a script touching a bar from one side does
//   not): a fraction's bar read as a line of its own, the formula set through it. A text set on a shape's fill as
//   printed passes wherever in the fill it is drawn; a text pushed onto a rule fails however much the print's touches
//   other lines. A text with a circled number or capital is not checked (its ring is drawing in print, text here, as in
//   the words).

import type { WorkObject } from "../assemble/exported.ts";
import { CIRCLED } from "../core/chars.ts";
import { INK as FORMULA_INK, PAD as PRINT_PAD } from "../look/formula.ts";
import { and, at, countIn, dilate, labels, mask, rectMask, set, unset, type Mask, type Plane } from "../look/ink.ts";
import { box2, CROSS, CROSS_FORMULA, cut, lineMask, type Box, type Checking } from "./checking.ts";
import { TOL } from "./words.ts";

/** the collisions */
export function checkCollisions(c: Checking): void {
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
  const { f, S, px, toFrame, P, rep } = c, em = f.style.size * S, tolPx = Math.round(TOL * f.style.size * S), near = Math.round(em);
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
