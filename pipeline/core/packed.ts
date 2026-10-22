// Objects holding typed arrays as bytes (the raw trace's cache, the measures' records): a JSON header (the object's
// strings and numbers, each typed array replaced by its dtype, length and place) and the arrays' bytes, each aligned
// to 8, all compressed with zstd; unpacking views the arrays in place.
//   pack(value, magic) -> bytes; unpack<T>(bytes, magic) -> T (throws on another magic)

import zlib from "node:zlib";

const LEVEL = 3;
const DTYPES = { u8: Uint8Array, i32: Int32Array, f32: Float32Array, f64: Float64Array, u64: BigUint64Array } as const;
type DType = keyof typeof DTYPES;
type Arr = InstanceType<(typeof DTYPES)[DType]>;
interface Slot { $a: number; t: DType; n: number }               // a typed array's place: offset from the data's start

const align8 = (n: number) => (n + 7) & ~7;

function dtype(a: Arr): DType {
  for (const [t, C] of Object.entries(DTYPES)) if (a.constructor === C) return t as DType;
  throw new Error(`packed: no dtype for ${a.constructor.name}`);
}

export function pack(value: unknown, magic: number): Uint8Array {
  const arrays: Arr[] = [];
  let size = 0;
  const header = Buffer.from(JSON.stringify(value, (_key, v: unknown) => {
    if (!ArrayBuffer.isView(v)) return v;
    const a = v as Arr, slot: Slot = { $a: size, t: dtype(a), n: a.length };
    arrays.push(a);
    size = align8(size + a.byteLength);
    return slot;
  }), "utf8");
  const start = align8(8 + header.length), buf = new Uint8Array(start + size), view = new DataView(buf.buffer);
  view.setUint32(0, magic, true);
  view.setUint32(4, header.length, true);
  buf.set(header, 8);
  let at = start;
  for (const a of arrays) {
    buf.set(new Uint8Array(a.buffer, a.byteOffset, a.byteLength), at);
    at = align8(at + a.byteLength);
  }
  return zlib.zstdCompressSync(buf, { params: { [zlib.constants.ZSTD_c_compressionLevel]: LEVEL } });
}

export function unpack<T>(bytes: Uint8Array, magic: number): T {
  let buf = zlib.zstdDecompressSync(bytes);
  if (buf.byteOffset % 8) buf = Buffer.from(new Uint8Array(buf));   // (a view must start on its element size)
  if (buf.length < 8 || buf.readUInt32LE(0) !== magic) throw new Error("packed: another kind of record");
  const length = buf.readUInt32LE(4), start = buf.byteOffset + align8(8 + length);
  return JSON.parse(buf.toString("utf8", 8, 8 + length), (_key, v: unknown) => {
    if (v === null || typeof v !== "object" || !("$a" in v)) return v;
    const { $a, t, n } = v as Slot;
    return new DTYPES[t](buf.buffer, start + $a, n);
  }) as T;
}
