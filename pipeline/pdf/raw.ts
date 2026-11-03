// The raw trace as bytes, and its cache (docs/converter/1_reading.md, "The raw trace").
// A RawDoc is packed (core/packed.ts: a JSON header, its typed arrays' bytes, zstd) under the magic "RAW1".
// The cache keeps one file per PDF, <name>-<key>.bin, the key a stamp of the PDF's bytes, mupdf's version,
// TRACE_VERSION and the trace's code (trace.ts and its imports). Writing a new key deletes the name's other files, so
// the cache never holds more than one trace a PDF.
//   encodeRaw(raw) -> bytes; decodeRaw(bytes) -> RawDoc
//   rawDoc(course, source, {force}): from the cache, else (or with force) traced and cached
//   rawOf(pdf, dir, name, {force}): the same for any PDF (shared/font_sources' voters are cached outside a course)
//   rawKey(pdf): the key its trace is cached under
//   docStamp(pdf, names): what anything made from its document model is made from: the trace's key, the glyphs' names
//     (their digest), the page model's code (page.ts and its imports: the reader, rows, rule lines, the outline
//     readings) and the character classes. Each cache made from a document model stamps it, and adds its own code and
//     data (: a cache that received the model only as a type kept its records through a reader change)

import fs from "node:fs";
import path from "node:path";
import type { Course, SourceName } from "../core/course.ts";
import { writeAtomic } from "../core/json.ts";
import { pack, unpack } from "../core/packed.ts";
import { DATA, fileStamp, moduleStamp, stamp } from "../core/stamp.ts";
import { MUPDF_VERSION } from "./mupdf.ts";
import type { NameTable } from "./names.ts";
import { TRACE_VERSION, traceDoc, type RawDoc } from "./trace.ts";

const MAGIC = 0x31574152;                                       // "RAW1", little-endian

export const encodeRaw = (raw: RawDoc): Uint8Array => pack(raw, MAGIC);
export const decodeRaw = (bytes: Uint8Array): RawDoc => unpack<RawDoc>(bytes, MAGIC);

const TRACE_CODE = new URL("./trace.ts", import.meta.url).href;
const PAGE_CODE = new URL("./page.ts", import.meta.url).href;   // (by its path, not imported: this module is the trace's)

export function rawKey(pdf: string): string {
  return stamp(fileStamp(pdf), MUPDF_VERSION, TRACE_VERSION, moduleStamp(TRACE_CODE)).slice(0, 16);
}

export function docStamp(pdf: string, names: NameTable): string {
  return stamp(rawKey(pdf), names.digest, moduleStamp(PAGE_CODE), fileStamp(DATA.chars));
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
