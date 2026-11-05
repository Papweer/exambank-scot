// A frame's printed planes (docs/converter/6_checks.md, "The planes") for the comparison: what the frame was converted
// from, drawn by replay at SCALE px/pt in the frame's coordinates (from its left edge, x0, to w; 0 to h), grey, 255
// white.
//   planeSelections(raw, pg, owned) -> { text, lines }: what each plane replays of a region's page (packed: index lists)
//   framePlanes(doc, frame, selections, want, scale) -> { text?, lines?, head? }   (head: the lines printed in the HEAD pt
//     above the frame's top, put on its top rows: a rule the frame starts under, cut from its plane)
//   framesPlanes(doc, wanted, scale) -> each frame's: one pass over a page for all their regions on it
// The text plane draws the frame's own text (its texts' and slots' glyphs, figure labels with them) in black; the
// lines plane its paths, pictures and shadings (tables, rules, figures, answer lines), in colour (CMYK through
// MuPDF's ICC profiles, as the figure files convert it) and then by LUMA's luminance, as the comparison's page turns
// the site's colour to grey: a fill is as dark on both sides. Each region is drawn into its band of the frame, cut to
// it (the last FOOT pt past the frame's foot: a rule printed across it), one pass over its page for both planes.
// Furniture and other questions' items are never drawn, so nothing is painted white over content. The selections are
// made where the structure is at hand (the question writer) and kept in the work file, so the comparison needs
// neither the structure nor the page model.

import * as mupdf from "mupdf";
import type { FrameIR } from "../assemble/ir.ts";
import { release } from "../pdf/mupdf.ts";
import type { PageModel } from "../pdf/page.ts";
import { replayMany, type Job, type OpenDoc, type Selection } from "../pdf/replay.ts";
import type { RawPage } from "../pdf/trace.ts";
import type { Plane } from "../look/ink.ts";
import { selectionOf } from "./svg.ts";

export const SCALE = 3;
export const FOOT = 1;              // pt drawn below a frame's foot: the rule printed across it (a scheme row's bottom border)
export const HEAD = 1;              // pt looked at above a frame's top: the rule its region starts under (an old scheme row's
                                    // top border, its table's box starting at the rule's foot)
export const LUMA = [0.2126, 0.7152, 0.0722] as const;   // (tools/devsite/pieces.html's #lumR)
const [L0, L1, L2] = LUMA.map((v) => Math.round(v * 65536)) as [number, number, number];   // (in 16-bit fixed point)

/** what a frame owns on a page: its text's and slots' glyphs, its other items; a figure's drawn glyphs and the white
 *  it paints over its ink go with the lines (its file draws them) */
export interface Owned { glyphs: number[]; drawings: number[]; pictures: number[]; drawnGlyphs?: number[]; paints?: number[]; above?: number[]; textDrawings?: number[]; textPictures?: number[] }
                                    // (above: the rules printed in the HEAD pt above the first region, whoever's: they only explain, the
                                    // head plane's; textDrawings, textPictures: what its text's glyphs print with, the text plane's as the
                                    // site draws them as characters: a circled number's ring, ①, the outline or picture one was read from)
/** a selection packed: its whole and partial ops, its path commands and glyph rows */
export interface Packed { whole: number[]; part: number[]; cmds: number[]; glyphs: number[] }
export interface RegionPlanes { text: Packed | null; lines: Packed | null; above?: Packed | null;
  shift?: number[][] }                                // ([op, dx, dy]: its page's ops a hand move draws moved, assemble/moves.ts)

const indices = (a: Uint8Array | undefined, v?: number): number[] => {
  const out: number[] = [];
  if (a) for (let i = 0; i < a.length; i++) if (v === undefined ? a[i] : a[i] === v) out.push(i);
  return out;
};

function pack(sel: Selection): Packed | null {
  const whole = indices(sel.ops, 1), part = indices(sel.ops, 2);
  return whole.length || part.length ? { whole, part, cmds: indices(sel.cmds), glyphs: indices(sel.glyphs) } : null;
}

function unpack(p: Packed, raw: RawPage): Selection {
  const ops = new Uint8Array(raw.ops.n), cmds = new Uint8Array(raw.paths.cmd.length), glyphs = new Uint8Array(raw.glyphs.n);
  for (const i of p.whole) ops[i] = 1;
  for (const i of p.part) ops[i] = 2;
  for (const i of p.cmds) cmds[i] = 1;
  for (const i of p.glyphs) glyphs[i] = 1;
  return { ops, cmds, glyphs };
}

export function planeSelections(raw: RawPage, pg: PageModel, own: Owned): RegionPlanes {
  return { text: pack(selectionOf(raw, pg, { drawings: own.textDrawings ?? [], pictures: own.textPictures ?? [], glyphs: own.glyphs })),
    lines: pack(selectionOf(raw, pg, { drawings: own.drawings, pictures: own.pictures, glyphs: own.drawnGlyphs ?? [], paints: own.paints ?? [] })),
    ...(own.above?.length ? { above: pack(selectionOf(raw, pg, { drawings: own.above, pictures: [], glyphs: [] })) } : {}) };
}

export type Planes = { text?: Plane; lines?: Plane; head?: Plane };
export interface PlanesWanted { frame: FrameIR; selections: readonly RegionPlanes[]; want: { text?: boolean; lines?: boolean } }

export function framePlanes(doc: OpenDoc, frame: FrameIR, selections: readonly RegionPlanes[], want: { text?: boolean; lines?: boolean }, scale = SCALE): Planes {
  return framesPlanes(doc, [{ frame, selections, want }], scale)[0]!;
}

/** several frames' planes, each page run once for all their regions on it (a side's formulas, look/formula.ts): the
 *  page run at scale, each region's devices moving it to its frame (MuPDF's draw device takes its own transform) */
export function framesPlanes(doc: OpenDoc, wanted: readonly PlanesWanted[], scale = SCALE): Planes[] {
  const pages = new Map<number, Job[]>(), done: (() => void)[] = [];
  const jobsOn = (p: number): Job[] => { let js = pages.get(p); if (!js) pages.set(p, (js = [])); return js; };
  const outs = wanted.map(({ frame, selections, want }) => {
    const x0 = Math.min(0, frame.x0 ?? 0), W = Math.ceil((frame.w - x0) * scale), H = Math.ceil((frame.h + FOOT) * scale), m = Math.ceil(HEAD * scale);
    const out: Planes = {};
    for (const kind of ["text", "lines"] as const) if (want[kind]) out[kind] = { w: W, h: H, data: new Uint8Array(W * H).fill(255) };
    if (want.lines) out.head = { w: W, h: H, data: new Uint8Array(W * H).fill(255) };
    frame.regions.forEach((r, k) => {
      const top = r.dy, bottom = k + 1 < frame.regions.length ? frame.regions[k + 1]!.dy : frame.h + FOOT;
      const y0 = Math.round(top * scale), bh = Math.min(H - y0, Math.ceil((bottom - top) * scale));
      if (bh <= 0) return;
      const raw = doc.raw.pages[r.page]!, jobs = jobsOn(r.page);
      const at: mupdf.Matrix = [1, 0, 0, 1, -(r.at[0] + x0) * scale, -r.at[1] * scale];   // (page at scale -> frame: x less
      for (const kind of ["text", "lines"] as const) {                                   //  its origin and x0, y less its origin)
        const plane = out[kind], packed = selections[k]?.[kind];
        if (!plane || !packed) continue;
        const rgb = kind === "lines", above = rgb && k === 0 ? m : 0;   // (the first region's lines from HEAD above it)
        const pix = new mupdf.Pixmap(rgb ? mupdf.ColorSpace.DeviceRGB : mupdf.ColorSpace.DeviceGray, [0, -above, W, bh], false);
        pix.clear(255);
        const dev = new mupdf.DrawDevice(at, pix);
        const shift = selections[k]?.shift ? new Map(selections[k]!.shift!.map(([op, dx, dy]) => [op!, [dx!, dy!] as const])) : null;
        jobs.push({ sel: unpack(packed, raw), target: dev, hooks: { ...(kind === "text" ? { textColour: [mupdf.ColorSpace.DeviceGray, [0]] as [mupdf.ColorSpace, number[]] } : {}), ...(shift ? { shift } : {}) } });
        done.push(() => {
          try {
            dev.close();
            const px = pix.getPixels(), d = plane.data;
            if (!rgb) for (let y = 0; y < bh; y++) d.set(px.subarray(y * W, y * W + W), (y0 + y) * W);
            else {
              const luma = (j: number) => (L0 * px[j]! + L1 * px[j + 1]! + L2 * px[j + 2]! + 32768) >>> 16;
              for (let i = 0, j = 3 * W * above, o = y0 * W, n = W * bh; i < n; i++, j += 3, o++) d[o] = luma(j);
              const h = out.head!.data;                     // (above the frame: each column's darkest, on its top rows)
              for (let r = 0; r < above; r++) for (let x = 0; x < W; x++) {
                const v = luma(3 * (r * W + x));
                for (let t = 0; t < m && t < H; t++) if (v < h[t * W + x]!) h[t * W + x] = v;
              }
            }
          } finally {
            release(dev); release(pix);
          }
        });
      }
      const others = k === 0 && out.head ? selections[0]?.above : null;
      if (others) {                                     // (another's rule just above the first region: a header's bottom rule,
        const pix = new mupdf.Pixmap(mupdf.ColorSpace.DeviceGray, [0, -m, W, 2 * m], false);   //  the rule a frame's top
        pix.clear(255);                                                                        //  rule stands for: the head
        const dev = new mupdf.DrawDevice(at, pix);                                             //  plane's, from HEAD above
        jobs.push({ sel: unpack(others, raw), target: dev, hooks: {} });                       //  to HEAD below its top)
        done.push(() => {
          try {
            dev.close();
            const px = pix.getPixels(), h = out.head!.data;
            for (let r = 0; r < 2 * m; r++) for (let x = 0; x < W; x++) {
              const v = px[r * W + x]!;
              for (let t = 0; t < m && t < H; t++) if (v < h[t * W + x]!) h[t * W + x] = v;
            }
          } finally {
            release(dev); release(pix);
          }
        });
      }
    });
    return out;
  });
  try {
    for (const [p, jobs] of pages) if (jobs.length) replayMany(doc, p, jobs, [scale, 0, 0, scale, 0, 0]);
  } finally {
    for (const f of done) f();
  }
  return outs;
}
