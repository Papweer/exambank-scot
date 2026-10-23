import { test } from "node:test";
import assert from "node:assert/strict";
import zlib from "node:zlib";
import { planes } from "../../compare/planes.ts";

/** an RGB(A) image as PNG, each row written with filters[y % filters.length] */
function png(w: number, h: number, px: Uint8Array, n: 3 | 4, filters: number[]): Uint8Array {
  const stride = w * n, raw = Buffer.alloc((stride + 1) * h);
  for (let y = 0; y < h; y++) {
    const f = filters[y % filters.length]!, at = (stride + 1) * y;
    raw[at] = f;
    for (let i = 0; i < stride; i++) {
      const x = px[y * stride + i]!, a = i >= n ? px[y * stride + i - n]! : 0, b = y ? px[(y - 1) * stride + i]! : 0, c = y && i >= n ? px[(y - 1) * stride + i - n]! : 0;
      const p = a + b - c, pa = Math.abs(p - a), pb = Math.abs(p - b), pc = Math.abs(p - c), paeth = pa <= pb && pa <= pc ? a : pb <= pc ? b : c;
      raw[at + 1 + i] = (x - [0, a, b, (a + b) >> 1, paeth][f]!) & 255;
    }
  }
  const chunk = (type: string, data: Buffer) => {
    const head = Buffer.alloc(8); head.writeUInt32BE(data.length); head.write(type, 4, "ascii");
    const crc = Buffer.alloc(4); crc.writeUInt32BE(zlib.crc32(Buffer.concat([head.subarray(4), data])) >>> 0);
    return Buffer.concat([head, data, crc]);
  };
  const ihdr = Buffer.alloc(13); ihdr.writeUInt32BE(w, 0); ihdr.writeUInt32BE(h, 4); ihdr.set([8, n === 3 ? 2 : 6, 0, 0, 0], 8);
  return new Uint8Array(Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), chunk("IHDR", ihdr), chunk("IDAT", zlib.deflateSync(raw)), chunk("IEND", Buffer.alloc(0))]));
}

test("planes: a PNG with each of the five filters, RGB or RGBA, decodes to its three planes", () => {
  const w = 13, h = 10;
  for (const n of [3, 4] as const) {
    const px = new Uint8Array(w * h * n);
    for (let i = 0; i < px.length; i++) px[i] = (i * 37 + (i >> 3) * 11) & 255;
    for (const filters of [[0], [1], [2], [3], [4], [0, 1, 2, 3, 4]]) {
      const p = planes(png(w, h, px, n, filters));
      assert.deepEqual([p.w, p.h], [w, h]);
      for (let k = 0; k < w * h; k++) assert.deepEqual([p.graphics.data[k], p.text.data[k], p.formulas.data[k]], [px[k * n], px[k * n + 1], px[k * n + 2]], `filters ${filters} n ${n} at ${k}`);
    }
  }
});
