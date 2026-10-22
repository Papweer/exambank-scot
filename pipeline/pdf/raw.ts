// The raw trace as bytes, and its cache (stage1-pdf 4.1).
// A RawDoc is written as a JSON header (its strings and numbers, each typed array replaced by its dtype, length and
// place) and the arrays' bytes, each aligned to 8, all compressed with zstd; decoding views the arrays in place.
// The cache keeps one file per PDF, <name>-<key>.bin, the key a stamp of the PDF's bytes, mupdf's version,
// TRACE_VERSION and the trace's code (trace.ts and its imports). Writing a new key deletes the name's other files, so
// the cache never holds more than one trace a PDF.
//   encodeRaw(raw) -> bytes; decodeRaw(bytes) -> RawDoc
//   rawDoc(course, source, {force}): from the cache, else (or with force) traced and cached
//   rawOf(pdf, dir, name, {force}): the same for any PDF (shared/font_sources' voters are cached outside a course)
//   rawKey(pdf): the key its trace is cached under

import fs from "node:fs";
import path from "node:path";
import zlib from "node:zlib";
import type { Course, SourceName } from "../core/course.ts";
import { writeAtomic } from "../core/json.ts";
import { fileStamp, moduleStamp, stamp } from "../core/stamp.ts";
import { MUPDF_VERSION } from "./mupdf.ts";
import { TRACE_VERSION, traceDoc, type RawDoc } from "./trace.ts";

const MAGIC = 0x31574152;                                       // "RAW1", little-endian
const LEVEL = 3;
const DTYPES = { u8: Uint8Array, i32: Int32Array, f32: Float32Array, f64: Float64Array, u64: BigUint64Array } as const;
type DType = keyof typeof DTYPES;
type Arr = InstanceType<(typeof DTYPES)[DType]>;
interface Slot { $a: number; t: DType; n: number }               // a typed array's place: offset from the data's start

const align8 = (n: number) => (n + 7) & ~7;

function dtype(a: Arr): DType {
  for (const [t, C] of Object.entries(DTYPES)) if (a.constructor === C) return t as DType;
  throw new Error(`raw: no dtype for ${a.constructor.name}`);
}

export function encodeRaw(raw: RawDoc): Uint8Array {
  const arrays: Arr[] = [];
  let size = 0;
  const header = Buffer.from(JSON.stringify(raw, (_key, v: unknown) => {
    if (!ArrayBuffer.isView(v)) return v;
    const a = v as Arr, slot: Slot = { $a: size, t: dtype(a), n: a.length };
    arrays.push(a);
    size = align8(size + a.byteLength);
    return slot;
  }), "utf8");
  const start = align8(8 + header.length), buf = new Uint8Array(start + size), view = new DataView(buf.buffer);
  view.setUint32(0, MAGIC, true);
  view.setUint32(4, header.length, true);
  buf.set(header, 8);
  let at = start;
  for (const a of arrays) {
    buf.set(new Uint8Array(a.buffer, a.byteOffset, a.byteLength), at);
    at = align8(at + a.byteLength);
  }
  return zlib.zstdCompressSync(buf, { params: { [zlib.constants.ZSTD_c_compressionLevel]: LEVEL } });
}

export function decodeRaw(bytes: Uint8Array): RawDoc {
  let buf = zlib.zstdDecompressSync(bytes);
  if (buf.byteOffset % 8) buf = Buffer.from(new Uint8Array(buf));   // (a view must start on its element size)
  if (buf.length < 8 || buf.readUInt32LE(0) !== MAGIC) throw new Error("raw: not a raw trace");
  const length = buf.readUInt32LE(4), start = buf.byteOffset + align8(8 + length);
  return JSON.parse(buf.toString("utf8", 8, 8 + length), (_key, v: unknown) => {
    if (v === null || typeof v !== "object" || !("$a" in v)) return v;
    const { $a, t, n } = v as Slot;
    return new DTYPES[t](buf.buffer, start + $a, n);
  }) as RawDoc;
}

const TRACE_CODE = new URL("./trace.ts", import.meta.url).href;

export function rawKey(pdf: string): string {
  return stamp(fileStamp(pdf), MUPDF_VERSION, TRACE_VERSION, moduleStamp(TRACE_CODE)).slice(0, 16);
}

export function rawOf(pdf: string, dir: string, name: string, opts: { force?: boolean } = {}): RawDoc {
  const key = rawKey(pdf), file = path.join(dir, `${name}-${key}.bin`);
  if (!opts.force) {
    try {
      return decodeRaw(fs.readFileSync(file));
    } catch (e) {
      if ((e as NodeJS.ErrnoException).code !== "ENOENT") process.emitWarning(`raw: ${file} unreadable, traced again: ${e}`);
    }
  }
  const raw = traceDoc(fs.readFileSync(pdf));
  writeAtomic(file, encodeRaw(raw));
  const mine = new RegExp(`^${name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}-[0-9a-f]{16}\\.bin$`);
  for (const f of fs.readdirSync(dir)) if (mine.test(f) && f !== path.basename(file)) fs.rmSync(path.join(dir, f), { force: true });
  return raw;
}

export function rawDoc(course: Course, source: SourceName, opts: { force?: boolean } = {}): RawDoc {
  return rawOf(course.pdf(source), path.join(course.path.cache, "raw"), source, opts);
}
