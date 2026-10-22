// Colours as Python saw them. PyMuPDF converts every path and text colour to sRGB with MuPDF (ICC on) and page.py
// rounds 255·v; mupdf.js has no conversion call, so a 1×1 rectangle in the colour is written through MuPDF's SVG
// writer, which converts the same way and rounds 255·v + 0.5 (a draw device truncates: #cbcdcf for #cccdcf).
// Conversion needs the live colour space (a separation's tint transform, an ICC profile), so it happens in the trace.
//   new Colours(): one per document; rgb(cs, color) -> 0xRRGGBB, each distinct (space, components) converted once
//   settleBlack(rgb): 0 for a colour whose every channel is at most NEAR_BLACK (page.py's "#000000")

import * as mupdf from "mupdf";
import { release } from "./mupdf.ts";

export const NEAR_BLACK = 0x40;   // (InDesign's rich black, #231f20, is black)
export const WHITE = 0xFFFFFF;

const UNIT = new mupdf.Path();
UNIT.rect(0, 0, 1, 1);
const FILL = /fill="#([0-9a-f]{6})"/;   // (black is the SVG default: no fill attribute)

export class Colours {
  private memo = new Map<string, number>();

  rgb(cs: mupdf.ColorSpace, color: readonly number[]): number {
    if (!cs.pointer) return 0;                 // (no colour space: black, as PyMuPDF reports it)
    const key = `${cs.getName()}|${color.join(",")}`;
    let v = this.memo.get(key);
    if (v === undefined) {
      v = convert(cs, color);
      this.memo.set(key, v);
    }
    return v;
  }

  get converted(): number {
    return this.memo.size;
  }
}

function convert(cs: mupdf.ColorSpace, color: readonly number[]): number {
  const buf = new mupdf.Buffer(), writer = new mupdf.DocumentWriter(buf, "svg", ""), dev = writer.beginPage([0, 0, 1, 1]);
  try {
    dev.fillPath(UNIT, false, mupdf.Matrix.identity, cs, color as mupdf.Color, 1);
    writer.endPage();
    writer.close();
    const m = FILL.exec(buf.asString());
    return m ? parseInt(m[1]!, 16) : 0;
  } finally {
    release(dev, writer, buf);
  }
}

export function settleBlack(rgb: number): number {
  return (rgb >> 16 & 255) <= NEAR_BLACK && (rgb >> 8 & 255) <= NEAR_BLACK && (rgb & 255) <= NEAR_BLACK ? 0 : rgb;
}
