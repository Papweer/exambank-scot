import { and, andNot, at, blobs, count, crop, dilate, erode, INK, LIGHT_INK, mask, or, place, rectMask, rows, shift as shiftMask, unset, type Mask, type Plane } from "../look/ink.ts";
import { RUN_ON } from "../assemble/exported.ts";
import { box2, cut, LINE_PIECE, LINE_TOL, LINES_INK, PICTURE, PIECE, RULE_THICK, RULE_THIN, SHAPE, type Box, type Checking } from "./checking.ts";

const MIN_INK = 20;                 // px: a picture printing less is not compared (a white shape)
const TOL_FIT = 2;
const DARK_PIECE = 20;
const TONE = 40;
const MOVED = 1.0;
const COLUMN_BAND = 1.5;
// A resampled, re-encoded picture's mid-tones cross the ink threshold at different pixels.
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
// By place alone, a grey band's ink would explain a black line lost along its edge. Not judged pixel by pixel on tone:
// the print draws a thin line darker than the site does.
function darkApart(printed: Plane, drawn: Plane, dx: number, dy: number, tol: number): Mask {
  const da = mask(printed, INK), db = mask(drawn, INK), na = mask(printed, INK + TONE), nb = mask(drawn, INK + TONE);
  return or(andNot(da, shiftMask(dilate(nb, tol), dx, dy)), andNot(shiftMask(db, dx, dy), dilate(na, tol)));
}
// The print leaves out its page-foot rule under a table run on over a page.
function runOnBands({ f, all }: Checking): Box[] {
  const out: Box[] = [];
  for (const [o, ox, oy] of all) if (o.t === "table" && o.id && f.work[o.id]?.runOn) {
    const foot = oy + (o.rows ?? []).reduce((a, b) => a + b, 0);
    out.push([ox, foot - RUN_ON, ox + (o.cols ?? []).reduce((a, b) => a + b, 0), foot]);
  }
  return out;
}
function whiten(p: Plane, x: number, y: number, bands: readonly Box[], tol: number): Plane {
  for (const b of bands) {
    const x1 = Math.max(0, Math.floor(b[0] - x) - tol), x2 = Math.min(p.w, Math.ceil(b[2] - x) + tol);
    if (x2 > x1) for (let r = Math.max(0, Math.floor(b[1] - y) - tol); r < Math.min(p.h, Math.ceil(b[3] - y) + tol); r++) p.data.fill(255, r * p.w + x1, r * p.w + x2);
  }
  return p;
}
export function checkPictures(c: Checking): void {
  const { f, S, x0, px, toFrame, P, rep, all } = c, bands = runOnBands(c).map(px), tol = Math.round(LINE_TOL * S);
  for (const [o, ox, oy] of all) {
    if (o.t !== "img" || !o.id || !f.work[o.id]) continue;
    const pb = px(toFrame(f.work[o.id]!, f.work[o.id]!.box)), db = px([ox, oy, ox + (o.w ?? 0), oy + (o.h ?? 0)]);
    const W = Math.ceil(Math.max(pb[2] - pb[0], db[2] - db[0])), H = Math.ceil(Math.max(pb[3] - pb[1], db[3] - db[1]));
    const pp = whiten(cut(P().lines, pb[0], pb[1], W, H), Math.floor(pb[0]), Math.floor(pb[1]), bands, tol);
    const dp = whiten(cut(f.drawn.graphics, db[0], db[1], W, H), Math.floor(db[0]), Math.floor(db[1]), bands, tol);
    const ma = mask(pp, LIGHT_INK), mb = mask(dp, LIGHT_INK);
    const na = count(ma), nb = count(mb), at = box2([ox, oy, ox + (o.w ?? 0), oy + (o.h ?? 0)]);
    if (na < MIN_INK) continue;
    rep.pictures.n++;
    if (nb < PICTURE * na) { rep.pictures.bad.push({ id: o.id, box: at, why: `picture drawn empty or faint (${nb} px of ink, ${na} printed)`, malformed: true }); continue; }
    const fit = place(ma, mb, { dx: 3, dy: 3, tol: TOL_FIT }), share = 1 - fit.cost / Math.max(1, fit.ink), raster = !!f.work[o.id]!.raster;
    const dark = raster ? null : darkApart(pp, dp, fit.dx, fit.dy, TOL_FIT), apart = raster ? toneApart(fit.unexplained, pp, dp, fit.dx, fit.dy) : or(fit.unexplained, dark!);
    // A resampled picture's soft edges cross the threshold a pixel or two apart: its pieces are what erosion leaves.
    const piece = raster ? blobs(erode(apart, 1), Math.ceil(PIECE * S * S * 0.5))[0]
      : blobs(fit.unexplained, Math.ceil(PIECE * S * S))[0] ?? blobs(dark!, Math.ceil(DARK_PIECE * S * S))[0];
    f.onPicture?.({ id: o.id, printed: ma, drawn: shiftMask(mb, fit.dx, fit.dy), unexplained: apart, failed: share < SHAPE || !!piece });
    if (share < SHAPE) rep.pictures.bad.push({ id: o.id, box: at, why: `picture drawn unlike its print (${Math.round(share * 100)}% of its ink explained)` });
    else if (piece) rep.pictures.bad.push({ id: o.id, box: box2([(Math.floor(pb[0]) + piece.box[0]) / S + x0, (Math.floor(pb[1]) + piece.box[1]) / S, (Math.floor(pb[0]) + piece.box[2]) / S + x0, (Math.floor(pb[1]) + piece.box[3]) / S]),
      why: `a piece of the picture not drawn as printed (${piece.area} px)` });
  }
}

export function checkLines(c: Checking): void {
  const { f, S, x0, px, toFrame, P, rep, all } = c;
  {
    const pl = P().lines, dg = f.drawn.graphics, W = Math.min(pl.w, dg.w), H = Math.min(pl.h, dg.h), tol = Math.round(LINE_TOL * S);
    const keep: Plane = { w: W, h: H, data: new Uint8Array(W * H) };
    // Cut to the plane: a range's negative end would count from the array's end.
    const blank = (b: Box) => {
      const x0 = Math.max(0, Math.floor(b[0]) - tol), x1 = Math.min(W, Math.ceil(b[2]) + tol);
      if (x1 > x0) for (let y = Math.max(0, Math.floor(b[1]) - tol); y < Math.min(H, Math.ceil(b[3]) + tol); y++) keep.data.fill(255, y * W + x0, y * W + x1);
    };
    for (const [o, ox, oy] of all) if (o.t === "img") { blank(px([ox, oy, ox + (o.w ?? 0), oy + (o.h ?? 0)])); if (o.id && f.work[o.id]) blank(px(toFrame(f.work[o.id]!, f.work[o.id]!.box))); }
    // Re-set text's underlines go where it is re-set.
    if (!f.sameFace) for (const [o] of all) if (o.t === "text" && o.id) {
      if (f.objects[o.id]) blank(px(f.objects[o.id]!));
      if (f.work[o.id]) blank(px(toFrame(f.work[o.id]!, f.work[o.id]!.box)));
    }
    for (const sp of f.frame.spaces ?? []) blank(px([sp.x0, sp.y, sp.x1, sp.y + sp.h]));
    for (const b of runOnBands(c)) blank(px(b));
    const inside = mask(keep), drawn = mask(crop(dg, [0, 0, W, H]), LINES_INK), md = and(drawn, inside), deep = Math.max(H, pl.h);
    // The print's lines are moved before blanking, over all its depth (a rule moved up from below the drawn foot): a
    // column rule with its widened column, a re-set table or shape with what was re-set above it.
    let mp = mask(crop(pl, [0, 0, W, deep]), LINES_INK);
    for (const [x, dx] of f.columns ?? []) {
      const r = rectMask(W, deep, Math.round((x - x0 - COLUMN_BAND) * S), 0, Math.round(2 * COLUMN_BAND * S), deep);
      mp = or(andNot(mp, r), shiftMask(and(mp, r), Math.round(dx * S), 0));
    }
    if (!f.sameFace && f.key !== "ms/head") for (const [o, ox, oy] of all) {
      if ((o.t !== "table" && o.t !== "shape") || !o.id || !f.work[o.id]) continue;
      const at = toFrame(f.work[o.id]!, f.work[o.id]!.box), pb = px(at);
      if (Math.abs(ox - at[0]) < MOVED && Math.abs(oy - at[1]) < MOVED) continue;
      const dx = Math.round((ox - at[0]) * S), dy = Math.round((oy - at[1]) * S);
      const r = rectMask(W, deep, pb[0] - tol, pb[1] - tol, pb[2] - pb[0] + 2 * tol, pb[3] - pb[1] + 2 * tol);
      mp = or(andNot(mp, r), shiftMask(and(mp, r), dx, dy));
    }
    // Only what lies outside the blanks is judged, but anything explains it: a blank's edge cuts a rule printed and
    // drawn a pixel apart differently.
    const printed = rows(mp, H);
    mp = and(printed, inside);
    if (count(mp) || count(md)) {
      rep.lines.n++;
      // A rule printed just above the region explains one drawn on its top.
      const head = P().head, above = head ? mask(crop(head, [0, 0, W, H]), LINES_INK) : null;
      const missing = andNot(mp, dilate(drawn, tol)), extra = andNot(md, dilate(above ? or(printed, above) : printed, tol)), was = rep.lines.bad.length;
      const thick = Math.round(RULE_THICK * S), thin = Math.round(RULE_THIN * S), hp = erode(mp, thick), hd = erode(md, thick);
      const fat = (heavy: Mask, other: Mask) => andNot(and(heavy, dilate(other, tol)), dilate(erode(other, thin), tol));
      const pThick = count(hp) ? fat(hp, drawn) : null, dThick = count(hd) ? fat(hd, printed) : null;
      for (const [m, what] of [[missing, "printed here is not drawn"], [extra, "drawn here is not printed"], [pThick, "printed thick is drawn thin"], [dThick, "drawn thick is printed thin"]] as const)
        if (m) for (const b of blobs(m, Math.ceil(LINE_PIECE * S * S))) rep.lines.bad.push({ id: "", box: box2([b.box[0] / S + x0, b.box[1] / S, b.box[2] / S + x0, b.box[3] / S]), why: `a line ${what} (${b.area} px)` });
      f.onLines?.({ key: f.key, printed: mp, drawn: md, unexplained: or(missing, extra), failed: rep.lines.bad.length > was });
    }
  }
}
