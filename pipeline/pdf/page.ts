// The document and page model every later stage reads (docs/converter/1_reading.md, "The page and document model";
// docs/converter/overview.md, "How a run is organised"): built from the raw trace on load, never cached. A page is read
// on first use and kept with its document.
// Coordinates are rounded to 0.01 pt, ties to even (core/geom.ts r2Even): the rules compare positions so (a shared baseline is an
// equal y).
//   loadDoc(course, source, names) -> DocModel; doc.page(i) -> PageModel
//   FontInfo, Glyphs, PageModel, DocModel

import path from "node:path";
import type { Course, SourceName } from "../core/course.ts";
import { r2Even } from "../core/geom.ts";
import { FAMILIES, baseName, familyOf, type Family, type Role } from "./faces.ts";
import type { NameTable } from "./names.ts";
import { pageDrawings, pagePictures, type Drawings, type PaintOuts, type Pictures } from "./paths.ts";
import { rawDoc, rawOf } from "./raw.ts";
import { buildRules, type RuleLines } from "./rulelines.ts";
import { buildLines, buildRows, type Lines, type Rows } from "../text/rows.ts";
import { equationObjects } from "./objects.ts";
import { substitutes, type Builtin } from "./substitutes.ts";
import { readGlyphs } from "./read.ts";
import { atPlace, OUTLINE_FONTS, rulesRead, withOutlines, type RuleRead } from "./outlinereads.ts";
import type { Encoding } from "./symbols.ts";
import { FontFlag, type RawDoc } from "./trace.ts";

export interface FontInfo {
  name: string;                     // as PyMuPDF names it (a six-character subset tag stripped)
  family: Family; role: Role; encoding: Encoding;
  bold: boolean; italic: boolean; mono: boolean;
  asc: number;                      // ascender share asc/(asc − dsc): structured text's, 0.8 when it showed none
  substitute?: Builtin;             // not embedded: the builtin that draws it, its design what prints (substitutes.ts)
}

export interface Glyphs {           // one row per glyph as read (after the readings)
  n: number;
  c: string[];                      // the character(s): encodings mapped, named; "\t" a tab
  font: Uint16Array;                // DocModel.fonts index
  size: Float64Array;               // pt: the glyph matrix's horizontal scale (PyMuPDF's size)
  sy: Float32Array;                 // its vertical scale over its horizontal one (1 unless squashed)
  bold: Uint8Array; italic: Uint8Array;
  slant: Uint8Array;                // slanted by its matrix, its face upright (formulas read it italic; text keeps the face)
  sheared?: Uint8Array;             // sheared by its matrix off a turned baseline: lettering on a face drawn in perspective
                                    // (furniture draws it as printed, its figure's)
  color: Uint32Array;               // 0xRRGGBB, near-black (each channel ≤ 0x40) as 0
  dir: Uint16Array;                 // DocModel.dirs index (0: left to right)
  x: Float64Array; y: Float64Array; // origin, pt
  box: Float64Array;                // 4n: the nominal box (origin to advance along dir, one em tall: PyMuPDF's)
  ink: Float64Array;                // 4n: the ink box (the box for a glyph without ink)
  a0: Float64Array; a1: Float64Array; across: Float64Array;   // start and end along its direction, its baseline across
  seq: Int32Array;                  // paint order (PyMuPDF's numbering), shared with drawings and pictures
  last: Int32Array;                 // the paint number of its last copy (a glyph printed twice, undouble's): what covers it
  raw: Int32Array;                  // the RawDoc glyph row it came from (−1: made by a reading)
  op: Int32Array;                   // the raw op it was painted by (replay)
  ring: Int32Array;                 // a circled number's ring drawing, −1
  outline: Int32Array;              // the drawing an outline character was read from, −1
  parts?: Map<number, readonly number[]>;   // drawings that print it: an outline character's, where it was read from
                                    // more than one; a stroke tracing its outline (Word's fake bold)
  copies?: Map<number, readonly (readonly [number, number])[]>;   // its other copies printed on it, each [raw row, op]: drawn
                                    // with it (a Word fake bold's fill under its stroke, Higher Mandarin (Traditional) 2022's "。")
  pics?: Map<number, number>;       // a character read from a picture (a formula printed as a bitmap): the picture
  px: Float64Array; py: Float64Array;          // where it printed when it is read elsewhere (NaN otherwise)
  cls: Uint32Array;                 // character-class bits (core/chars.ts) of its first character
}

export interface PageModel {
  doc: SourceName; index: number; w: number; h: number;
  glyphs: Glyphs; drawings: Drawings; pictures: Pictures; paintOuts: PaintOuts;
  rulesRead: readonly RuleRead[];   // bars read from its pictures (outlinereads.ts: a formula printed as a bitmap's)
  rows(): Rows;                     // text/rows.ts, built once, on first use
  lines(): Lines;                   // text/rows.ts: segments with scripts attached, once, on first use
  rules(): RuleLines;               // structure/rulelines.ts: pieces, chains and levels of its rules, once, on first use
  objects(): Int32Array;            // pdf/objects.ts: per glyph, its equation object (−1 none; empty where the page has none), once, on first use
}

export interface DocModel {
  course: Course; source: SourceName; hash: string; pages: number;
  fonts: FontInfo[];
  dirs: number[];                   // 2 per distinct direction, rounded to 0.01; dirs 0 is (1, 0)
  page(i: number): PageModel;
  raw: RawDoc;
}

const DEFAULT_ASC = 0.8;

function fontInfo(raw: RawDoc, row: number, substitute: Builtin | null = null): FontInfo {
  const name = baseName(raw.fonts.name[row]!), family = familyOf(name), low = name.toLowerCase(), flags = raw.fonts.flags[row]!;
  const asc = raw.fonts.asc[row]!;
  return {
    name, family, role: FAMILIES[family].role, encoding: FAMILIES[family].encoding,
    bold: (flags & FontFlag.BOLD) !== 0 || low.includes("bold") || low.includes("black"),
    italic: (flags & FontFlag.ITALIC) !== 0 || low.includes("italic") || low.includes("oblique"),
    mono: (flags & FontFlag.MONO) !== 0,
    asc: Number.isNaN(asc) ? DEFAULT_ASC : asc < 0.001 ? 0.9 : asc,   // (PyMuPDF: an ascender under 0.001 is 0.9 of 1)
    ...(substitute ? { substitute } : {}),
  };
}

/** a source's document model; with file, a PDF of the course that is no source under that name (a sheet's: the data
 *  booklet, the relationships sheet), traced into the course's cache as a source is */
export function loadDoc(course: Course, source: SourceName, names: NameTable, file?: string): DocModel {
  const raw = file ? rawOf(file, path.join(course.path.cache, "raw"), source) : rawDoc(course, source);
  const drawnBy = substitutes(raw), fonts = Array.from({ length: raw.fonts.n }, (_, row) => fontInfo(raw, row, drawnBy[row]));
  const outlines = Object.entries(names.outlines?.[source] ?? {}), extra = new Map<string, number>();   // (characters read from
  for (const [, cl] of outlines) for (const ch of cl.chars) if (!extra.has(ch.family)) {               //  outlines, accepted: their
    extra.set(ch.family, fonts.length);                                                                 //  faces after the document's
    fonts.push(OUTLINE_FONTS[ch.family] ?? OUTLINE_FONTS.symbol!);                                      //  own, all there from the start)
  }
  const fontOf = (family: string) => extra.get(family)!;
  const pages = new Map<number, PageModel>();
  const doc: DocModel = {
    course, source, hash: raw.hash, pages: raw.pages.length, fonts, dirs: [1, 0], raw,
    page(i: number): PageModel {
      let pg = pages.get(i);
      if (!pg) {
        const box = raw.pages[i]!.box;
        const { drawings, paintOuts } = pageDrawings(raw, i), pictures = pagePictures(raw, i), here = outlines.filter(([key, cl]) => key.startsWith(`${i}:`) && atPlace(cl, drawings, pictures));
        let rows: Rows | undefined, lines: Lines | undefined, rules: RuleLines | undefined, objects: Int32Array | undefined;
        const made: PageModel = { doc: source, index: i, w: r2Even(box[2]! - box[0]!), h: r2Even(box[3]! - box[1]!), drawings, paintOuts,
          pictures, glyphs: here.reduce((g, [, cl]) => withOutlines(g, drawings, pictures, cl, fontOf), readGlyphs(doc, i, names, drawings)),
          rulesRead: here.flatMap(([, cl]) => rulesRead(cl, pictures)),
          rows: () => (rows ??= buildRows(made)),
          lines: () => (lines ??= buildLines(made)), rules: () => (rules ??= buildRules(made)), objects: () => (objects ??= equationObjects(made, raw.pages[i]!)) };
        pg = made;
        pages.set(i, pg);
      }
      return pg;
    },
  };
  return doc;
}
