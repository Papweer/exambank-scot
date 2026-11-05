// The frame checks: pictures and lines (docs/converter/6_checks.md, "The comparison"), compare/frame.ts' summary.
// - pictures: each figure's file drawn (some ink, at least PICTURE of the printed) and drawn as printed (SHAPE of
//   both sides' ink explained, on the graphics and lines planes at LIGHT_INK, and no piece of PIECE pt² unexplained:
//   an arrowhead, a leader; in a figure holding a picture, what a pixel's erosion leaves of it, half that: a
//   resampled picture's soft edges cross the threshold a pixel or two apart). A vector figure's dark ink is explained
//   only by ink nearly as dark (darkApart): by place alone a grey band's edge explained a black line lost beside it.
//   A run-on table's foot band (runOnBands) is left out of both, as of the lines.
// - lines: the frame's rules, shapes and underlines (the graphics plane but pictures, answer space, which the site
//   rules its own way, a run-on table's foot band, and on a re-set frame its texts, whose underlines go where they are
//   re-set) against the print's: a line printed and not drawn, or drawn and not printed, LINE_TOL apart, of LINE_PIECE
//   pt² or more, or drawn there at another weight (thick against thin: RULE_THICK, RULE_THIN). On a re-set frame a
//   table's or shape's printed lines are taken where it stands (moved with the text re-set above it).

import { and, andNot, at, blobs, count, crop, dilate, erode, INK, LIGHT_INK, mask, or, place, rectMask, rows, shift as shiftMask, unset, type Mask, type Plane } from "../look/ink.ts";
import { RUN_ON } from "../assemble/exported.ts";
import { box2, cut, LINE_PIECE, LINE_TOL, LINES_INK, PICTURE, PIECE, RULE_THICK, RULE_THIN, SHAPE, type Box, type Checking } from "./checking.ts";

const MIN_INK = 20;                 // px: a picture printing less is not compared (a white shape)
const TOL_FIT = 2;                  // px: a picture's ink this near the other side's explains it
const DARK_PIECE = 20;              // pt²: a vector figure's dark ink only a lighter shape explains, this much in one piece fails
                                    // (in the measured gap: such pieces 19-86 px on five courses' stored compares, the print and the
                                    // site drawing a thin line's ends a little apart; Higher Computing Science 2026 Q16's lost outline
                                    // 2,208 px)
const TONE = 40;                    // grey levels: a raster picture's pixel this near the drawn one's is explained; a vector
                                    // figure's dark ink by ink no lighter than INK + TONE
const MOVED = 1.0;                  // pt: a re-set frame's table or shape placed this far from its print moved with the re-set
const COLUMN_BAND = 1.5;            // pt either side of a moved column boundary: its rule's ink, moved with it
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
/** of both sides' dark ink (under INK; the drawn placed by dx, dy), what no ink of the other side near as dark (under
 *  INK + TONE) explains within tol: a vector figure's black line lost along a grey band's edge, which the band's ink
 *  explains by place alone (: Higher Computing Science 2026 Q16's fig-2 lost a box outline beside a 188 grey
 *  band). Not every pixel by its tone: the print draws a thin line darker than the site does */
function darkApart(printed: Plane, drawn: Plane, dx: number, dy: number, tol: number): Mask {
  const da = mask(printed, INK), db = mask(drawn, INK), na = mask(printed, INK + TONE), nb = mask(drawn, INK + TONE);
  return or(andNot(da, shiftMask(dilate(nb, tol), dx, dy)), andNot(shiftMask(db, dx, dy), dilate(na, tol)));
}
/** the bands over the foot of each table run on over a page (`runOn` in the work file), frame coordinates: the print's
 *  page-foot rule left out there, or kept over a column whose content ends on it, its last row run down to the next
 *  page's table up to RUN_ON */
function runOnBands({ f, all }: Checking): Box[] {
  const out: Box[] = [];
  for (const [o, ox, oy] of all) if (o.t === "table" && o.id && f.work[o.id]?.runOn) {
    const foot = oy + (o.rows ?? []).reduce((a, b) => a + b, 0);
    out.push([ox, foot - RUN_ON, ox + (o.cols ?? []).reduce((a, b) => a + b, 0), foot]);
  }
  return out;
}
/** a plane cut at (x, y) in px, white over each band (px, grown by tol) */
function whiten(p: Plane, x: number, y: number, bands: readonly Box[], tol: number): Plane {
  for (const b of bands) {
    const x1 = Math.max(0, Math.floor(b[0] - x) - tol), x2 = Math.min(p.w, Math.ceil(b[2] - x) + tol);
    if (x2 > x1) for (let r = Math.max(0, Math.floor(b[1] - y) - tol); r < Math.min(p.h, Math.ceil(b[3] - y) + tol); r++) p.data.fill(255, r * p.w + x1, r * p.w + x2);
  }
  return p;
}
/** the pictures */
export function checkPictures(c: Checking): void {
  const { f, S, x0, px, toFrame, P, rep, all } = c, bands = runOnBands(c).map(px), tol = Math.round(LINE_TOL * S);
  for (const [o, ox, oy] of all) {
    if (o.t !== "img" || !o.id || !f.work[o.id]) continue;
    const pb = px(toFrame(f.work[o.id]!, f.work[o.id]!.box)), db = px([ox, oy, ox + (o.w ?? 0), oy + (o.h ?? 0)]);
    const W = Math.ceil(Math.max(pb[2] - pb[0], db[2] - db[0])), H = Math.ceil(Math.max(pb[3] - pb[1], db[3] - db[1]));
    const pp = whiten(cut(P().lines, pb[0], pb[1], W, H), Math.floor(pb[0]), Math.floor(pb[1]), bands, tol);   // (a run-on join's
    const dp = whiten(cut(f.drawn.graphics, db[0], db[1], W, H), Math.floor(db[0]), Math.floor(db[1]), bands, tol);   //  rule: the lines')
    const ma = mask(pp, LIGHT_INK), mb = mask(dp, LIGHT_INK);
    const na = count(ma), nb = count(mb), at = box2([ox, oy, ox + (o.w ?? 0), oy + (o.h ?? 0)]);
    if (na < MIN_INK) continue;
    rep.pictures.n++;
    if (nb < PICTURE * na) { rep.pictures.bad.push({ id: o.id, box: at, why: `picture drawn empty or faint (${nb} px of ink, ${na} printed)`, malformed: true }); continue; }
    const fit = place(ma, mb, { dx: 3, dy: 3, tol: TOL_FIT }), share = 1 - fit.cost / Math.max(1, fit.ink), raster = !!f.work[o.id]!.raster;
    const dark = raster ? null : darkApart(pp, dp, fit.dx, fit.dy, TOL_FIT), apart = raster ? toneApart(fit.unexplained, pp, dp, fit.dx, fit.dy) : or(fit.unexplained, dark!);
    const piece = raster ? blobs(erode(apart, 1), Math.ceil(PIECE * S * S * 0.5))[0]   // (a picture's soft edges cross the threshold
      : blobs(fit.unexplained, Math.ceil(PIECE * S * S))[0] ?? blobs(dark!, Math.ceil(DARK_PIECE * S * S))[0];   //  apart where resampled:
                                    // its pieces by what a pixel's erosion leaves; dark ink only a lighter shape explains, by DARK_PIECE)
    f.onPicture?.({ id: o.id, printed: ma, drawn: shiftMask(mb, fit.dx, fit.dy), unexplained: apart, failed: share < SHAPE || !!piece });
    if (share < SHAPE) rep.pictures.bad.push({ id: o.id, box: at, why: `picture drawn unlike its print (${Math.round(share * 100)}% of its ink explained)` });
    else if (piece) rep.pictures.bad.push({ id: o.id, box: box2([(Math.floor(pb[0]) + piece.box[0]) / S + x0, (Math.floor(pb[1]) + piece.box[1]) / S, (Math.floor(pb[0]) + piece.box[2]) / S + x0, (Math.floor(pb[1]) + piece.box[3]) / S]),
      why: `a piece of the picture not drawn as printed (${piece.area} px)` });
  }
}

/** the lines */
export function checkLines(c: Checking): void {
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
    for (const b of runOnBands(c)) blank(px(b));       // (a table run on over a page: the print's page-foot rule left out)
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
