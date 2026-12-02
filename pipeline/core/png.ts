// PNG files from pixels (filter 0 rows, deflated): the development server's views of the print, the tools' pictures.
//   encodePng(w, h, data, channels) -> bytes   (channels 1: grey, 3: RGB)

import zlib from "node:zlib";

export function encodePng(w: number, h: number, data: Uint8Array, channels: 1 | 3 = 3): Buffer {
  const row = channels * w, raw = Buffer.alloc((row + 1) * h);
  for (let y = 0; y < h; y++) raw.set(data.subarray(row * y, row * (y + 1)), (row + 1) * y + 1);
  const chunk = (type: string, body: Buffer) => {
    const head = Buffer.alloc(8); head.writeUInt32BE(body.length, 0); head.write(type, 4, "ascii");
    const crc = Buffer.alloc(4); crc.writeUInt32BE(zlib.crc32(Buffer.concat([head.subarray(4), body])) >>> 0, 0);
    return Buffer.concat([head, body, crc]);
  };
  const ihdr = Buffer.alloc(13); ihdr.writeUInt32BE(w, 0); ihdr.writeUInt32BE(h, 4); ihdr.set([8, channels === 1 ? 0 : 2, 0, 0, 0], 8);
  return Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), chunk("IHDR", ihdr), chunk("IDAT", zlib.deflateSync(raw, { level: 6 })), chunk("IEND", Buffer.alloc(0))]);
}
