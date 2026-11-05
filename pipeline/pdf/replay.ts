// Replay (docs/converter/1_reading.md, "Replay"): a page run again directly, its ops filtered by a selection and sent
// on to other devices (figure files, the comparison's planes). The filter device numbers callbacks as the
// trace device did, and checks each against the raw op table: a page that runs differently means a stale trace
// (REPLAY_DRIFT).
//   openDoc(pdf, raw) -> OpenDoc
//   replay(doc, page, sel, target, ctm?, hooks?); replayMany(doc, page, jobs)
//   Selection: per op 0 skip, 1 whole, 2 partial; a partial text op's glyph rows, a partial path op's commands
// Clips, groups, masks and layers always go on, so every target's state stays balanced (MuPDF's SVG writer opens a
// clip or group only around what is drawn in it), and a soft mask's definition whole with them. A tile goes on where
// the selection holds it (a tile picture: its cell whole), with id 0, so its cell is always sent; one it does not hold
// is left out whole, with the fill MuPDF paints with it. A job's hooks may move points of the paths it sends (`points`:
// a re-set structure's bond ends, reset/strokes.ts): each path point drawn within MOVED_TOL of one's old place (page
// coordinates) is drawn at its new place; and whole ops (`shift`: a hand move, assemble/moves.ts), each drawn moved by
// its [dx, dy] (page pt), a clip too.

import fs from "node:fs";
import * as mupdf from "mupdf";
import { Code, PipelineError } from "../core/errors.ts";
import { forget, release } from "./mupdf.ts";
import { Cmd, Op, Within, type RawDoc, type RawPage } from "./trace.ts";

export interface Selection {
  ops: Uint8Array;                        // per op: 0 skip, 1 whole, 2 partial
  glyphs?: Uint8Array;                    // per raw glyph row of the page (a partial text op's)
  cmds?: Uint8Array;                      // per raw path command of the page (a partial path op's)
}
export interface ReplayHooks {
  image?: (img: mupdf.Image, m: mupdf.Matrix) => mupdf.Image | null;   // a replacement sent on instead (null: the image itself); m: as drawn
  textColour?: [mupdf.ColorSpace, number[]];          // text sent on in this colour
  points?: readonly (readonly number[])[];             // [x0, y0, x1, y1] page coordinates: a path point at (x0, y0) drawn
                                                       // at (x1, y1)
  shift?: ReadonlyMap<number, readonly [number, number]>;   // op -> [dx, dy] page pt: the op drawn moved
}
const MOVED_TOL = 0.02;                                // pt
export interface Job { sel: Selection; target: mupdf.Device; hooks?: ReplayHooks }

export interface OpenDoc {
  raw: RawDoc;
  page(i: number): mupdf.Page;
  close(): void;
}

export function openDoc(pdf: string, raw: RawDoc): OpenDoc {
  const doc = mupdf.Document.openDocument(fs.readFileSync(pdf), "application/pdf"), pages = new Map<number, mupdf.Page>();
  return {
    raw,
    page(i) {
      let p = pages.get(i);
      if (!p) pages.set(i, (p = doc.loadPage(i)));
      return p;
    },
    close() {
      for (const p of pages.values()) release(p);
      pages.clear();
      release(doc);
    },
  };
}

export const ALL = (page: RawPage): Selection => ({ ops: new Uint8Array(page.ops.n).fill(1) });

export function replay(doc: OpenDoc, p: number, sel: Selection, target: mupdf.Device, ctm: mupdf.Matrix = mupdf.Matrix.identity, hooks?: ReplayHooks): void {
  replayMany(doc, p, [{ sel, target, hooks }], ctm);
}

/** a path op with only the chosen commands; a chosen command after one left out starts from where that one ended */
function partialPath(page: RawPage, op: number, keep: Uint8Array): mupdf.Path {
  const out = new mupdf.Path(), cmds = page.paths.cmd, pts = page.paths.pts;
  let k = page.ops.pt[op]!, cx = 0, cy = 0, open = false;
  for (let c = page.ops.first[op]!, end = c + page.ops.count[op]!; c < end; c++) {
    const kind = cmds[c]!, n = kind === Cmd.CURVE ? 6 : kind === Cmd.CLOSE ? 0 : 2, at = k;
    k += n;
    if (keep[c]) {
      if (kind !== Cmd.MOVE && !open) out.moveTo(cx, cy);
      if (kind === Cmd.MOVE) out.moveTo(pts[at]!, pts[at + 1]!);
      else if (kind === Cmd.LINE) out.lineTo(pts[at]!, pts[at + 1]!);
      else if (kind === Cmd.CURVE) out.curveTo(pts[at]!, pts[at + 1]!, pts[at + 2]!, pts[at + 3]!, pts[at + 4]!, pts[at + 5]!);
      else out.closePath();
      open = kind !== Cmd.CLOSE;
    } else open = false;
    if (n) { cx = pts[at + n - 2]!; cy = pts[at + n - 1]!; }
  }
  return out;
}

const apply = (t: mupdf.Matrix, x: number, y: number): [number, number] => [t[0] * x + t[2] * y + t[4], t[1] * x + t[3] * y + t[5]];

/** the path with each point drawn (m: to device space) within MOVED_TOL of a move's old place drawn at its new place
 *  (moves in device space), or null where none is */
function movedPath(pa: mupdf.Path, m: mupdf.Matrix, moves: readonly number[][]): mupdf.Path | null {
  const inv = mupdf.Matrix.invert(m), out = new mupdf.Path();
  let changed = false;
  const at = (x: number, y: number): [number, number] => {
    const [dx, dy] = apply(m, x, y);
    for (const v of moves) if (Math.abs(dx - v[0]!) <= MOVED_TOL && Math.abs(dy - v[1]!) <= MOVED_TOL) { changed = true; return apply(inv, v[2]!, v[3]!); }
    return [x, y];
  };
  pa.walk({ moveTo: (x, y) => out.moveTo(...at(x, y)), lineTo: (x, y) => out.lineTo(...at(x, y)),
    curveTo: (x1, y1, x2, y2, x3, y3) => out.curveTo(x1, y1, x2, y2, ...at(x3, y3)), closePath: () => out.closePath() });
  if (changed) return out;
  release(out);
  return null;
}

export function replayMany(doc: OpenDoc, p: number, jobs: Job[], ctm: mupdf.Matrix = mupdf.Matrix.identity): void {
  const page = doc.raw.pages[p]!, ops = page.ops;
  let i = 0, drift: string | null = null;
  // (a tile its selection does not hold is left out whole for that job, its cell and the fill MuPDF paints with it: the
  //  page's other figures' hatching, written into every figure on the page as fills of empty patterns)
  const skip = new Map<Job, number>(), live = () => (skip.size ? jobs.filter((j) => !skip.has(j)) : jobs);
  const all = (f: (d: mupdf.Device) => void) => { for (const j of live()) f(j.target); };
  /** the next op: it must be what the trace saw there */
  const next = (kind: number): number => {
    const op = i++;
    if (drift === null && ops.kind[op] !== kind) drift = `op ${op} is ${kind}, the trace has ${ops.kind[op]}`;
    return op;
  };
  // (a soft mask's definition goes on to every target, whole: it paints the mask, not the page, and the content it
  //  masks is drawn as it printed only with it; no selection holds it, being no page item: N5 GC 2023 Q2's gradients)
  const masked = (op: number) => (ops.within[op]! & Within.MASK) !== 0;
  const chosen = (op: number) => (masked(op) ? live() : live().filter((j) => j.sel.ops[op]));
  const whole = (j: Job, op: number) => j.sel.ops[op] === 1 || masked(op);
  const guard = <A extends unknown[], R>(fn: (...a: A) => R, fallback: R) => (...a: A): R => {
    try { return fn(...a); } catch (e) { drift ??= String(e); return fallback; }
  };
  const text = (op: number, t: mupdf.Text, send: (j: Job, t: mupdf.Text) => void) => {
    for (const j of chosen(op)) {
      if (whole(j, op)) { send(j, t); continue; }
      const part = new mupdf.Text();
      let g = page.ops.first[op]!;
      t.walk({ showGlyph: (font, trm, gid, ucs) => { if (j.sel.glyphs?.[g++]) part.showGlyph(font, trm, gid, ucs); } });
      send(j, part);
      release(part);
    }
  };
  const moves = new Map<Job, number[][]>();          // (each job's moved points in device space)
  for (const j of jobs) if (j.hooks?.points?.length) moves.set(j, j.hooks.points.map(([x0, y0, x1, y1]) => [...apply(ctm, x0!, y0!), ...apply(ctm, x1!, y1!)]));
  /** the matrix op o is drawn with for job j: m, or m moved by the job's shift of it (page pt, to device space by ctm) */
  const at = (j: Job, op: number, m: mupdf.Matrix): mupdf.Matrix => {
    const v = j.hooks?.shift?.get(op);
    return v ? mupdf.Matrix.concat(m, mupdf.Matrix.translate(ctm[0] * v[0] + ctm[2] * v[1], ctm[1] * v[0] + ctm[3] * v[1])) : m;
  };
  const each = (op: number, f: (t: mupdf.Device, mm: mupdf.Matrix) => void, m: mupdf.Matrix) => { for (const j of live()) f(j.target, at(j, op, m)); };
  const path = (op: number, pa: mupdf.Path, m: mupdf.Matrix, send: (j: Job, pa: mupdf.Path, mm: mupdf.Matrix) => void) => {
    for (const j of chosen(op)) {
      const part = whole(j, op) ? null : partialPath(page, op, j.sel.cmds ?? new Uint8Array(0)), mv = moves.get(j);
      const moved = mv ? movedPath(part ?? pa, m, mv) : null;
      send(j, moved ?? part ?? pa, at(j, op, m));
      release(moved, part);
    }
  };
  const colour = (j: Job, cs: mupdf.ColorSpace, c: number[]): [mupdf.ColorSpace, mupdf.Color] =>
    (j.hooks?.textColour ?? [cs, c]) as [mupdf.ColorSpace, mupdf.Color];
  const dev = new mupdf.Device({
    fillPath: guard((pa, eo, m, cs, c, a) => {
      try { path(next(Op.FILL_PATH), pa, m, (j, x, mm) => j.target.fillPath(x, eo, mm, cs, c as mupdf.Color, a)); } finally { release(pa, cs); }
    }, undefined),
    strokePath: guard((pa, st, m, cs, c, a) => {
      try { path(next(Op.STROKE_PATH), pa, m, (j, x, mm) => j.target.strokePath(x, st, mm, cs, c as mupdf.Color, a)); } finally { release(pa, st, cs); }
    }, undefined),
    clipPath: guard((pa, eo, m) => { try { each(next(Op.CLIP_PATH), (t, mm) => t.clipPath(pa, eo, mm), m); } finally { release(pa); } }, undefined),
    clipStrokePath: guard((pa, st, m) => { try { each(next(Op.CLIP_STROKE_PATH), (t, mm) => t.clipStrokePath(pa, st, mm), m); } finally { release(pa, st); } }, undefined),
    fillText: guard((t, m, cs, c, a) => {
      try { const op = next(Op.FILL_TEXT); text(op, t, (j, x) => { const [s, k] = colour(j, cs, c); j.target.fillText(x, at(j, op, m), s, k, a); }); } finally { release(t, cs); }
    }, undefined),
    strokeText: guard((t, st, m, cs, c, a) => {
      try { const op = next(Op.STROKE_TEXT); text(op, t, (j, x) => { const [s, k] = colour(j, cs, c); j.target.strokeText(x, st, at(j, op, m), s, k, a); }); } finally { release(t, st, cs); }
    }, undefined),
    clipText: guard((t, m) => { try { each(next(Op.CLIP_TEXT), (d, mm) => d.clipText(t, mm), m); } finally { release(t); } }, undefined),
    clipStrokeText: guard((t, st, m) => { try { each(next(Op.CLIP_STROKE_TEXT), (d, mm) => d.clipStrokeText(t, st, mm), m); } finally { release(t, st); } }, undefined),
    ignoreText: guard((t, m) => { try { const op = next(Op.IGNORE_TEXT); for (const j of chosen(op)) j.target.ignoreText(t, at(j, op, m)); } finally { release(t); } }, undefined),
    fillShade: guard((sh, m, a) => { try { const op = next(Op.FILL_SHADE); for (const j of chosen(op)) j.target.fillShade(sh, at(j, op, m), a); } finally { forget(sh); } }, undefined),
    fillImage: guard((img, m, a) => {
      try {
        const op = next(Op.FILL_IMAGE);
        for (const j of chosen(op)) {
          const other = j.hooks?.image?.(img, m) ?? null;
          j.target.fillImage(other ?? img, at(j, op, m), a);
        }
      } finally { release(img); }
    }, undefined),
    fillImageMask: guard((img, m, cs, c, a) => {
      try { const op = next(Op.FILL_IMAGE_MASK); for (const j of chosen(op)) j.target.fillImageMask(img, at(j, op, m), cs, c as mupdf.Color, a); } finally { release(img, cs); }
    }, undefined),
    clipImageMask: guard((img, m) => { try { each(next(Op.CLIP_IMAGE_MASK), (t, mm) => t.clipImageMask(img, mm), m); } finally { release(img); } }, undefined),
    popClip: guard(() => { next(Op.POP_CLIP); all((t) => t.popClip()); }, undefined),
    beginMask: guard((area, lum, cs, c) => { try { next(Op.BEGIN_MASK); all((t) => t.beginMask(area, lum, cs, c as mupdf.Color)); } finally { release(cs); } }, undefined),
    endMask: guard(() => { next(Op.END_MASK); all((t) => t.endMask()); }, undefined),
    beginGroup: guard((area, cs, iso, ko, bm, a) => { try { next(Op.BEGIN_GROUP); all((t) => t.beginGroup(area, cs, iso, ko, bm, a)); } finally { release(cs); } }, undefined),
    endGroup: guard(() => { next(Op.END_GROUP); all((t) => t.endGroup()); }, undefined),
    beginTile: guard((area, view, xs, ys, m) => {
      const op = next(Op.BEGIN_TILE);
      for (const j of jobs) {
        const depth = skip.get(j);
        if (depth !== undefined) skip.set(j, depth + 1);
        else if (!j.sel.ops[op] && !masked(op)) skip.set(j, 1);
        else j.target.beginTile(area, view, xs, ys, m, 0, 0);
      }
      return 0;
    }, 0),
    endTile: guard(() => {
      next(Op.END_TILE);
      for (const j of jobs) {
        const depth = skip.get(j);
        if (depth === undefined) j.target.endTile();
        else if (depth > 1) skip.set(j, depth - 1);
        else skip.delete(j);
      }
    }, undefined),
    beginLayer: guard((name) => { next(Op.BEGIN_LAYER); all((t) => t.beginLayer(name)); }, undefined),
    endLayer: guard(() => { next(Op.END_LAYER); all((t) => t.endLayer()); }, undefined),
  });
  try {
    doc.page(p).run(dev, ctm);
    dev.close();
  } finally {
    release(dev);
  }
  if (drift === null && i !== ops.n) drift = `${i} ops run, the trace has ${ops.n}`;
  if (drift !== null) throw new PipelineError(Code.REPLAY_DRIFT, `page ${p}: ${drift}`);
}
