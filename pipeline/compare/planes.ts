// A capture's planes (stage2-output 5.6): Chromium's PNG decoded into its three colour channels, each a grey plane
// (255 white): red the graphics drawn, green the text, blue the formulas.
//   planes(png) -> { w, h, graphics, text, formulas }   (Planes, look/ink.ts's)
//   cropPlane(plane, x, y, w, h) -> the plane's rectangle (white past its edges)
// All five PNG filters are undone in one pass; 8-bit RGB or RGBA (its alpha dropped: the page is opaque).

import zlib from "node:zlib";
import type { Plane } from "../look/ink.ts";

export function planes(png: Uint8Array): { w: number; h: number; graphics: Plane; text: Plane; formulas: Plane } {
  const b = Buffer.from(png.buffer, png.byteOffset, png.byteLength);
  if (b.readUInt32BE(0) !== 0x89504e47) throw new Error("not a PNG");
  let w = 0, h = 0, n = 0, at = 8;
  const idat: Buffer[] = [];
  while (at < b.length) {
    const len = b.readUInt32BE(at), type = b.toString("ascii", at + 4, at + 8), data = b.subarray(at + 8, at + 8 + len);
    if (type === "IHDR") {
      w = data.readUInt32BE(0); h = data.readUInt32BE(4);
      if (data[8] !== 8 || data[12] !== 0) throw new Error("PNG: 8-bit, not interlaced, wanted");
      n = data[9] === 2 ? 3 : data[9] === 6 ? 4 : 0;
      if (!n) throw new Error(`PNG colour type ${data[9]}`);
    } else if (type === "IDAT") idat.push(data);
    else if (type === "IEND") break;
    at += 12 + len;
  }
  const raw = zlib.inflateSync(Buffer.concat(idat)), stride = w * n;
  const out = [new Uint8Array(w * h), new Uint8Array(w * h), new Uint8Array(w * h)] as const;
  let prev = new Uint8Array(stride), cur = new Uint8Array(stride);
  const [r, g, bl] = out;
  for (let y = 0; y < h; y++) {
    const at0 = y * (stride + 1) + 1, f = raw[at0 - 1]!;
    switch (f) {                                      // (one loop per filter: Chromium writes Up)
      case 0: for (let i = 0; i < stride; i++) cur[i] = raw[at0 + i]!; break;
      case 1:
        for (let i = 0; i < n; i++) cur[i] = raw[at0 + i]!;
        for (let i = n; i < stride; i++) cur[i] = (raw[at0 + i]! + cur[i - n]!) & 255;
        break;
      case 2: for (let i = 0; i < stride; i++) cur[i] = (raw[at0 + i]! + prev[i]!) & 255; break;
      case 3:
        for (let i = 0; i < n; i++) cur[i] = (raw[at0 + i]! + (prev[i]! >> 1)) & 255;
        for (let i = n; i < stride; i++) cur[i] = (raw[at0 + i]! + ((cur[i - n]! + prev[i]!) >> 1)) & 255;
        break;
      case 4:
        for (let i = 0; i < n; i++) cur[i] = (raw[at0 + i]! + prev[i]!) & 255;   // (no left: Paeth is up)
        for (let i = n; i < stride; i++) {
          const a = cur[i - n]!, up = prev[i]!, c = prev[i - n]!;
          let pa = up - c, pb = a - c, pc = pa + pb;
          if (pa < 0) pa = -pa;
          if (pb < 0) pb = -pb;
          if (pc < 0) pc = -pc;
          cur[i] = (raw[at0 + i]! + (pa <= pb && pa <= pc ? a : pb <= pc ? up : c)) & 255;
        }
        break;
      default: throw new Error(`PNG filter ${f}`);
    }
    for (let x = 0, o = y * w, i = 0; x < w; x++, o++, i += n) { r[o] = cur[i]!; g[o] = cur[i + 1]!; bl[o] = cur[i + 2]!; }
    [prev, cur] = [cur, prev];
  }
  return { w, h, graphics: { w, h, data: out[0] }, text: { w, h, data: out[1] }, formulas: { w, h, data: out[2] } };
}
