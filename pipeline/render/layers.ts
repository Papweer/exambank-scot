// A frame's printed planes (stage2-output 4.4) for the comparison: what the frame was converted from, drawn by replay
// at SCALE px/pt in the frame's coordinates (from its left edge, x0, to w; 0 to h), grey, 255 white.
//   framePlanes(doc, pages, frame, owners, want, scale) -> { text?, lines? }
// The text plane draws the frame's own text (its texts' and slots' glyphs, figure labels with them) in black; the
// lines plane its paths, pictures and shadings (tables, rules, figures, answer lines). Each region is drawn into its
// band of the frame, cut to it. Furniture and other questions' items are never drawn, so nothing is painted white over
// content any more.

import * as mupdf from "mupdf";
import type { FrameIR } from "../assemble/ir.ts";
import { release } from "../pdf/mupdf.ts";
import type { PageModel } from "../pdf/page.ts";
import { replay, type OpenDoc } from "../pdf/replay.ts";
import type { RawPage } from "../pdf/trace.ts";
import type { Plane } from "../look/ink.ts";
import { selectionOf } from "./svg.ts";

export const SCALE = 3;

/** what a frame owns on a page: its text's and slots' glyphs, its other items; underlines go with the text (the
 *  site draws them with it), a figure's drawn glyphs with the lines (its file draws them) */
export interface Owned { glyphs: number[]; drawings: number[]; pictures: number[]; underlines?: number[]; drawnGlyphs?: number[] }

export function framePlanes(doc: OpenDoc, pages: (p: number) => { raw: RawPage; pg: PageModel }, frame: FrameIR, owned: (region: number) => Owned,
  want: { text?: boolean; lines?: boolean }, scale = SCALE): { text?: Plane; lines?: Plane } {
  const x0 = Math.min(0, frame.x0 ?? 0), W = Math.ceil((frame.w - x0) * scale), H = Math.ceil(frame.h * scale);
  const out: { text?: Plane; lines?: Plane } = {};
  for (const kind of ["text", "lines"] as const) if (want[kind]) out[kind] = { w: W, h: H, data: new Uint8Array(W * H).fill(255) };
  frame.regions.forEach((r, k) => {
    const top = r.dy, bottom = k + 1 < frame.regions.length ? frame.regions[k + 1]!.dy : frame.h;
    const y0 = Math.round(top * scale), bh = Math.min(H - y0, Math.ceil((bottom - top) * scale));
    if (bh <= 0) return;
    const { raw, pg } = pages(r.page), own = owned(k);
    for (const kind of ["text", "lines"] as const) {
      const plane = out[kind];
      if (!plane) continue;
      const sel = selectionOf(raw, pg, kind === "text" ? { drawings: own.underlines ?? [], pictures: [], glyphs: own.glyphs } : { drawings: own.drawings, pictures: own.pictures, glyphs: own.drawnGlyphs ?? [] });
      if (!sel.ops.some((v) => v)) continue;
      const pix = new mupdf.Pixmap(mupdf.ColorSpace.DeviceGray, [0, 0, W, bh], false);
      pix.clear(255);
      const dev = new mupdf.DrawDevice(mupdf.Matrix.identity, pix);
      try {               // (page -> frame: x less its origin and x0, y less its origin; at scale)
        replay(doc, r.page, sel, dev, [scale, 0, 0, scale, -(r.at[0] + x0) * scale, -r.at[1] * scale],
          kind === "text" ? { textColour: [mupdf.ColorSpace.DeviceGray, [0]] } : undefined);
        dev.close();
        const px = pix.getPixels();
        for (let y = 0; y < bh; y++) plane.data.set(px.subarray(y * W, y * W + W), (y0 + y) * W);
      } finally {
        release(dev); release(pix);
      }
    }
  });
  return out;
}
