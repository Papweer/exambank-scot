// The raw trace of a PDF: what MuPDF's interpreter says, page by page, for every later reading (stage1-pdf 4.1, 5.1-5.2).
// Each page runs directly, as PyMuPDF's fz_run_page did (a display list drops ops with empty bounds, Word's zero-width
// spaces among them), once through the trace device and once for structured text; then one SVG writer pass outlines
// the document's distinct glyphs (glyphkeys.ts). It keeps what the PDF says, in device space for an identity page
// matrix (PDF points, y down), and nothing a reading derives, so readings change without a retrace; a letter's case it
// settles here, as the font has to be open to ask (DocTables.cased).
//   traceDoc(bytes, {pages?}) -> RawDoc
//   glyphOrigin(page, g) -> [x, y]: a glyph's origin as PyMuPDF computed it (fz_transform_point in C floats)
//   transformPoint(x, y, ctms, m): the same for any point and the ctm at ctms[m..m+5]
//   Op, Within, Picture, Cmd, GlyphFlag, FontFlag: the codes the raw arrays hold
// Every device callback is an op, in order: replay counts callbacks the same way. Paint ops also get PyMuPDF's paint
// number (get_texttrace's: every fill, stroke and paint call; get_drawings' skips paths with no lines or curves).

import crypto from "node:crypto";
import * as mupdf from "mupdf";
import { Colours } from "./colour.ts";
import { glyphKinds } from "./glyphkeys.ts";
import { MUPDF_VERSION, forget, release, takeWarnings } from "./mupdf.ts";

export const TRACE_VERSION = 4;               // (2: each glyph row's font; 3: a stroke's line cap; 4: a letter's case by its font)

export const Op = {
  FILL_PATH: 0, STROKE_PATH: 1, CLIP_PATH: 2, CLIP_STROKE_PATH: 3,
  FILL_TEXT: 4, STROKE_TEXT: 5, CLIP_TEXT: 6, CLIP_STROKE_TEXT: 7, IGNORE_TEXT: 8,
  FILL_SHADE: 9, FILL_IMAGE: 10, FILL_IMAGE_MASK: 11, CLIP_IMAGE_MASK: 12, POP_CLIP: 13,
  BEGIN_MASK: 14, END_MASK: 15, BEGIN_GROUP: 16, END_GROUP: 17, BEGIN_TILE: 18, END_TILE: 19,
  BEGIN_LAYER: 20, END_LAYER: 21,
} as const;
const PAINTS: readonly number[] = [Op.FILL_PATH, Op.STROKE_PATH, Op.FILL_TEXT, Op.STROKE_TEXT, Op.IGNORE_TEXT,
  Op.FILL_SHADE, Op.FILL_IMAGE, Op.FILL_IMAGE_MASK];
const PAINT = new Uint8Array(32).map((_, k) => (PAINTS.includes(k) ? 1 : 0));

export const Within = { MASK: 1, TILE: 2 } as const;          // ops.within: in a soft mask's definition, a tile's cell
export const Picture = { IMAGE: 0, IMAGE_MASK: 1, SHADE: 2, TILE: 3 } as const;
export const Cmd = { MOVE: 0, LINE: 1, CURVE: 2, CLOSE: 3 } as const;   // points: 2, 2, 6, 0
export const GlyphFlag = { VISIBLE: 1, TAB: 2 } as const;     // structured text has a character at its origin; a tab
export const FontFlag = { BOLD: 1, ITALIC: 2, MONO: 4 } as const;

export interface RawDoc {
  version: number; mupdf: string; hash: string;      // hash: the PDF's sha256 (hex)
  fonts: RawFonts; kinds: RawKinds; pages: RawPage[];
  notes: string[];                                   // MuPDF's warnings, and the trace's own
}
export interface RawFonts {                          // one row per font object met
  n: number;
  name: string[];                                    // as the PDF names it, subset tag and all
  flags: Uint8Array;                                 // FontFlag (MuPDF's flags)
  asc: Float32Array;                                 // ascender share asc/(asc−dsc) from structured text; NaN: none seen
}
export interface RawKinds {                          // one row per distinct (font object, glyph id)
  n: number;
  font: Int32Array; gid: Int32Array;
  adv: Float32Array;                                 // advance, em
  ink: Float32Array;                                 // 4n: ink box, em, y up; NaN×4: no ink
  key: BigUint64Array;                               // the outline key (glyphkeys.ts)
  outline: string[];                                 // the outline's path data, em, y up
}
export interface RawPage {
  box: Float64Array;                                 // page.getBounds()
  ops: RawOps; glyphs: RawGlyphs; paths: RawPaths; pictures: RawPictures;
  windows: Float64Array;                             // 4 per clip window, device space; window 0 is NO_CLIP
}
export interface RawOps {                            // one row per device callback, in order
  n: number;
  kind: Uint8Array;                                  // Op
  seq: Int32Array;                                   // the paint number of a paint op, −1 for others
  window: Int32Array;                                // the clip window in force; for a clip, the one it pushes
  alpha: Float32Array;                               // the call's alpha (1 for ops without one)
  galpha: Float32Array;                              // the product of every enclosing group's alpha
  within: Uint8Array;                                // Within bits
  colour: Int32Array;                                // fill, stroke or text colour 0xRRGGBB (colour.ts), −1 none
  ctm: Float32Array;                                 // 6n (zeros for ops without one)
  first: Int32Array; count: Int32Array;              // its glyph rows, path commands or picture row
  pt: Int32Array;                                    // a path op's first coordinate in paths.pts, −1
  extra: Float32Array;                               // 4n: paths [line width, dashed, even-odd, line cap (0 butt, 1 round, 2
                                                     // square, 3 triangle)]; groups [isolated,
                                                     // knockout, blend mode, alpha]; masks [luminosity]; tiles [xstep, ystep]
}
export interface RawGlyphs {                         // one row per showGlyph, in walk order
  n: number;
  op: Int32Array; kind: Int32Array;                  // kind: RawKinds row, −1 for glyph id −1 (a ligature's follower)
  font: Int32Array;                                  // RawFonts row (a follower has no kind, but has a font)
  ucs: Int32Array;
  trm: Float32Array;                                 // 6n: the text matrix as MuPDF gives it (e, f: the pen position)
  flags: Uint8Array;                                 // GlyphFlag
}
export interface RawPaths {                          // path ops' commands as MuPDF walks them, in the path's own space
  cmd: Uint8Array;                                   // Cmd
  pts: Float32Array;
}
export interface RawPictures {
  n: number;
  op: Int32Array; kind: Uint8Array;                  // Picture
  box: Float64Array;                                 // 4n: the unit square × ctm (images), the bound × ctm (shadings),
                                                     // the area × ctm (tiles)
  px: Int32Array;                                    // 2n: pixel size (0 for shadings and tiles)
  masked: Uint8Array;                                // an image with a soft mask
}

// (PyMuPDF's get_text("rawdict") flags: TEXTFLAGS_RAWDICT | TEXT_PRESERVE_WHITESPACE; "clip", on by default, drops
// characters outside the page and the clip path: 73 on revised Higher Physics 2014 P page 12, kept by "clip=no")
const STEXT = "preserve-ligatures,preserve-whitespace,clip,use-cid-for-unknown-unicode";

// (the trace's own box geometry, not core/geom.ts's: the trace's code is the raw cache's key, and geometry the
// readings grow should not trace every PDF again)
type Box = readonly [number, number, number, number];
type Matrix = readonly [number, number, number, number, number, number];
const NO_CLIP: Box = [-Infinity, -Infinity, Infinity, Infinity];
const intersect = (a: Box, b: Box): Box => [Math.max(a[0], b[0]), Math.max(a[1], b[1]), Math.min(a[2], b[2]), Math.min(a[3], b[3])];
function transformRect(r: Box, m: Matrix): Box {
  const [x0, y0, x1, y1] = r, [a, b, c, d, e, f] = m;
  const ax0 = x0 * a, ax1 = x1 * a, cy0 = y0 * c, cy1 = y1 * c, bx0 = x0 * b, bx1 = x1 * b, dy0 = y0 * d, dy1 = y1 * d;
  return [Math.min(ax0, ax1) + Math.min(cy0, cy1) + e, Math.min(bx0, bx1) + Math.min(dy0, dy1) + f,
    Math.max(ax0, ax1) + Math.max(cy0, cy1) + e, Math.max(bx0, bx1) + Math.max(dy0, dy1) + f];
}
const UNIT: Box = [0, 0, 1, 1];

type Typed = Uint8Array | Int32Array | Float32Array | Float64Array;

/** a typed array that grows as values are pushed */
class Grow<T extends Typed> {
  a: T;
  n = 0;
  private make: (n: number) => T;
  constructor(make: (n: number) => T, size = 256) {
    this.make = make;
    this.a = make(size);
  }
  push(v: number): void {
    if (this.n === this.a.length) {
      const b = this.make(this.a.length * 2);
      b.set(this.a);
      this.a = b;
    }
    this.a[this.n++] = v;
  }
  pushAll(vs: ArrayLike<number>): void {
    for (let i = 0; i < vs.length; i++) this.push(vs[i]!);
  }
  done(): T {
    return this.a.slice(0, this.n) as T;
  }
}
const u8 = () => new Grow((n) => new Uint8Array(n));
const i32 = () => new Grow((n) => new Int32Array(n));
const f32 = () => new Grow((n) => new Float32Array(n));
const f64 = () => new Grow((n) => new Float64Array(n));

const ZERO6: Matrix = [0, 0, 0, 0, 0, 0];

/** the document-level tables: fonts by object, glyph kinds by (font, glyph id) */
class DocTables {
  fontRow = new Map<number, number>();               // font pointer -> row
  name: string[] = []; flags: number[] = []; asc: number[] = [];
  wrappers: mupdf.Font[] = [];                       // (kept, so a pointer can't be reused while the document is open)
  kindRow = new Map<number, number>();               // font row × 2^32 + gid -> row
  kindFont: number[] = []; kindGid: number[] = [];
  caseOf = new Map<number, number>();                // font row × 2^37 + gid × 2^21 + ucs -> ucs in the case its font gives
  encoded?: Set<string>;                             // the names of the fonts whose /Encoding says what a code is, once asked
  strangers = 0;                                     // structured-text characters in a font the device never gave
  pdf: mupdf.PDFDocument | null;

  constructor(pdf: mupdf.PDFDocument | null) { this.pdf = pdf; }

  font(f: mupdf.Font): number {
    let row = this.fontRow.get(f.pointer);
    if (row === undefined) {
      row = this.name.length;
      this.fontRow.set(f.pointer, row);
      const kept = new mupdf.Font(f.pointer);
      this.wrappers.push(kept);
      this.name.push(kept.getName());
      this.flags.push((kept.isBold() ? FontFlag.BOLD : 0) | (kept.isItalic() ? FontFlag.ITALIC : 0) | (kept.isMono() ? FontFlag.MONO : 0));
      this.asc.push(NaN);
    }
    return row;
  }

  kind(font: number, gid: number): number {
    const key = font * 4294967296 + gid;
    let row = this.kindRow.get(key);
    if (row === undefined) {
      row = this.kindFont.length;
      this.kindRow.set(key, row);
      this.kindFont.push(font);
      this.kindGid.push(gid);
    }
    return row;
  }

  /** a letter ToUnicode names in the other case of what its font's /Encoding makes it is that case: the encoding says what a code is, and the font's map
   *  turns it into this glyph (Higher History 2016's Trebuchet, WinAnsi, its codes 43, 48, 49, 4F, 53, 54 named c, h, i, o, s, t, "sEctioN"). A font with no
   *  /Encoding has only ToUnicode to say: its codes and its map are the subset's own (AH Physics 2019's, Higher Human Biology 2022's) */
  cased(font: number, gid: number, ucs: number): number {
    if (gid <= 0 || ucs < 0x41) return ucs;
    const key = font * 2 ** 37 + gid * 2 ** 21 + ucs;
    let got = this.caseOf.get(key);
    if (got === undefined) {
      const c = String.fromCodePoint(ucs), low = c.toLowerCase(), other = c === low ? c.toUpperCase() : low, f = this.wrappers[font]!;
      got = other !== c && [...other].length === 1 && f.encodeCharacter(other.codePointAt(0)!) === gid && f.encodeCharacter(ucs) !== gid && (this.encoded ??= encodedFonts(this.pdf)).has(this.name[font]!) ? other.codePointAt(0)! : ucs;
      this.caseOf.set(key, got);
    }
    return got;
  }
}

/** the names of a PDF's fonts with an /Encoding a code can be read through: a named one, or a dictionary on a named base */
function encodedFonts(pdf: mupdf.PDFDocument | null): Set<string> {
  const out = new Set<string>();
  for (let n = 1, count = pdf?.countObjects() ?? 0; n < count; n++) {
    const o = pdf!.newIndirect(n), type = o.isDictionary() ? o.get("Type") : null;   // (a test or get reads through an indirect object; a free one reads as null)
    if (type?.asName() === "Font") {
      const e = o.get("Encoding"), base = e.isDictionary() ? e.get("BaseEncoding") : null, name = o.get("BaseFont");
      if ((base ?? e).isName() && !(base ?? e).asName().startsWith("Identity")) out.add(name.asName());
      release(e, base, name);
    }
    release(type, o);                                // (not left to their finaliser, past the document's end)
  }
  return out;
}

/** one page's arrays as the device fills them */
class PageTables {
  kind = u8(); seq = i32(); window = i32(); alpha = f32(); galpha = f32(); within = u8(); colour = i32(); ctm = f32();
  first = i32(); count = i32(); pt = i32(); extra = f32();
  gOp = i32(); gKind = i32(); gFont = i32(); gUcs = i32(); gTrm = f32(); gFlags = u8();
  cmd = u8(); pts = f32();
  pOp = i32(); pKind = u8(); pBox = f64(); pPx = i32(); pMasked = u8();
  windows = f64();

  page(box: Box): RawPage {
    return {
      box: Float64Array.from(box),
      ops: { n: this.kind.n, kind: this.kind.done(), seq: this.seq.done(), window: this.window.done(),
        alpha: this.alpha.done(), galpha: this.galpha.done(), within: this.within.done(), colour: this.colour.done(),
        ctm: this.ctm.done(), first: this.first.done(), count: this.count.done(), pt: this.pt.done(), extra: this.extra.done() },
      glyphs: { n: this.gOp.n, op: this.gOp.done(), kind: this.gKind.done(), font: this.gFont.done(), ucs: this.gUcs.done(), trm: this.gTrm.done(),
        flags: this.gFlags.done() },
      paths: { cmd: this.cmd.done(), pts: this.pts.done() },
      pictures: { n: this.pOp.n, op: this.pOp.done(), kind: this.pKind.done(), box: this.pBox.done(), px: this.pPx.done(),
        masked: this.pMasked.done() },
      windows: this.windows.done(),
    };
  }
}

/** the trace device's state over one page */
class PageTrace {
  t = new PageTables();
  private clips: number[] = [0];                     // window indexes; 0 is NO_CLIP
  private alphas: number[] = [1];
  private masks = 0;
  private tiles = 0;
  private paints = 0;
  error: unknown = null;
  private doc: DocTables;
  private colours: Colours;

  constructor(doc: DocTables, colours: Colours) {
    this.doc = doc;
    this.colours = colours;
    this.t.windows.pushAll(NO_CLIP);
  }

  private get current(): number {
    return this.clips[this.clips.length - 1]!;
  }

  private windowBox(w: number): Box {
    const a = this.t.windows.a;
    return [a[4 * w]!, a[4 * w + 1]!, a[4 * w + 2]!, a[4 * w + 3]!];
  }

  /** a clip: the window in force cut by the clip's bounds */
  private pushClip(bounds: Box): void {
    const w = this.t.windows.n / 4;
    this.t.windows.pushAll(intersect(this.windowBox(this.current), bounds));
    this.clips.push(w);
  }

  private popClip(): void {
    if (this.clips.length > 1) this.clips.pop();
  }

  /** a new op row; returns its index */
  op(kind: number, ctm: Matrix = ZERO6, colour = -1, alpha = 1, extra: readonly number[] = [0, 0, 0, 0]): number {
    const t = this.t, i = t.kind.n;
    t.kind.push(kind);
    t.seq.push(PAINT[kind] ? this.paints++ : -1);
    t.window.push(this.current);
    t.alpha.push(alpha);
    t.galpha.push(this.alphas[this.alphas.length - 1]!);
    t.within.push((this.masks ? Within.MASK : 0) | (this.tiles ? Within.TILE : 0));
    t.colour.push(colour);
    t.ctm.pushAll(ctm);
    t.first.push(0); t.count.push(0); t.pt.push(-1);
    t.extra.pushAll(extra);
    return i;
  }

  text(kind: number, text: mupdf.Text, ctm: Matrix, colour = -1, alpha = 1, width = 0): void {
    const op = this.op(kind, ctm, colour, alpha, [width, 0, 0, 0]), t = this.t, first = t.gOp.n;
    // (the walk makes a kept Font wrapper each time the font changes and leaves the last one to its finaliser, which
    // runs only when the event loop turns: released here, or a synchronous run keeps every font of every document,
    // 5 MB a document; the walk makes a new wrapper for a pointer whose wrapper was released)
    let wrapper: mupdf.Font | null = null;
    text.walk({
      showGlyph: (font, trm, gid, ucs) => {
        if (font !== wrapper) {
          release(wrapper);
          wrapper = font;
        }
        const f = this.doc.font(font);
        t.gOp.push(op);
        t.gKind.push(gid < 0 ? -1 : this.doc.kind(f, gid));
        t.gFont.push(f);
        t.gUcs.push(this.doc.cased(f, gid, ucs));
        t.gTrm.pushAll(trm);
        t.gFlags.push(0);
      },
    });
    release(wrapper);
    t.first.a[op] = first;
    t.count.a[op] = t.gOp.n - first;
  }

  path(kind: number, path: mupdf.Path, ctm: Matrix, colour = -1, alpha = 1, extra: readonly number[] = [0, 0, 0, 0]): void {
    const op = this.op(kind, ctm, colour, alpha, extra), t = this.t, c0 = t.cmd.n, p0 = t.pts.n;
    const cmd = t.cmd, pts = t.pts;
    path.walk({
      moveTo(x, y) { cmd.push(Cmd.MOVE); pts.push(x); pts.push(y); },
      lineTo(x, y) { cmd.push(Cmd.LINE); pts.push(x); pts.push(y); },
      curveTo(x1, y1, x2, y2, x3, y3) {
        cmd.push(Cmd.CURVE); pts.push(x1); pts.push(y1); pts.push(x2); pts.push(y2); pts.push(x3); pts.push(y3);
      },
      closePath() { cmd.push(Cmd.CLOSE); },
    });
    t.first.a[op] = c0;
    t.count.a[op] = t.cmd.n - c0;
    t.pt.a[op] = p0;
  }

  picture(op: number, kind: number, box: Box, w = 0, h = 0, masked = false): void {
    const t = this.t;
    t.first.a[op] = t.pOp.n;
    t.count.a[op] = 1;
    t.pOp.push(op); t.pKind.push(kind); t.pBox.pushAll(box); t.pPx.push(w); t.pPx.push(h); t.pMasked.push(masked ? 1 : 0);
  }

  /** the device; a callback must not throw into MuPDF, so the first error waits for the run's end */
  device(): mupdf.Device {
    const guard = <A extends unknown[], R>(fn: (...a: A) => R, fallback: R) => (...a: A): R => {
      try {
        return fn(...a);
      } catch (e) {
        this.error ??= e;
        return fallback;
      }
    };
    const rgb = (cs: mupdf.ColorSpace, color: readonly number[]) => this.colours.rgb(cs, color);
    const stroked = (st: mupdf.StrokeState) => [st.getLineWidth(), st.getDashes()?.length ? 1 : 0, 0, st.getLineCap()];
    return new mupdf.Device({
      fillPath: guard((path, evenOdd, ctm, cs, color, alpha) => {
        try { this.path(Op.FILL_PATH, path, ctm, rgb(cs, color), alpha, [0, 0, evenOdd ? 1 : 0, 0]); } finally { release(path, cs); }
      }, undefined),
      strokePath: guard((path, st, ctm, cs, color, alpha) => {
        try { this.path(Op.STROKE_PATH, path, ctm, rgb(cs, color), alpha, stroked(st)); } finally { release(path, st, cs); }
      }, undefined),
      clipPath: guard((path, evenOdd, ctm) => {
        try {
          this.pushClip(path.getBounds(null as unknown as mupdf.StrokeState, ctm));
          this.path(Op.CLIP_PATH, path, ctm, -1, 1, [0, 0, evenOdd ? 1 : 0, 0]);
        } finally { release(path); }
      }, undefined),
      clipStrokePath: guard((path, st, ctm) => {
        try { this.pushClip(path.getBounds(st, ctm)); this.path(Op.CLIP_STROKE_PATH, path, ctm, -1, 1, stroked(st)); }
        finally { release(path, st); }
      }, undefined),
      fillText: guard((text, ctm, cs, color, alpha) => {
        try { this.text(Op.FILL_TEXT, text, ctm, rgb(cs, color), alpha); } finally { release(text, cs); }
      }, undefined),
      strokeText: guard((text, st, ctm, cs, color, alpha) => {
        try { this.text(Op.STROKE_TEXT, text, ctm, rgb(cs, color), alpha, st.getLineWidth()); } finally { release(text, st, cs); }
      }, undefined),
      clipText: guard((text, ctm) => {
        try { this.pushClip(text.getBounds(null as unknown as mupdf.StrokeState, ctm)); this.text(Op.CLIP_TEXT, text, ctm); }
        finally { release(text); }
      }, undefined),
      clipStrokeText: guard((text, st, ctm) => {
        try { this.pushClip(text.getBounds(st, ctm)); this.text(Op.CLIP_STROKE_TEXT, text, ctm); } finally { release(text, st); }
      }, undefined),
      ignoreText: guard((text, ctm) => {
        try { this.text(Op.IGNORE_TEXT, text, ctm); } finally { release(text); }
      }, undefined),
      fillShade: guard((shade, ctm, alpha) => {
        try { this.picture(this.op(Op.FILL_SHADE, ctm, -1, alpha), Picture.SHADE, transformRect(shade.getBounds(), ctm)); }
        finally { forget(shade); }                     // (fill_shade's wrapper holds no reference)
      }, undefined),
      fillImage: guard((image, ctm, alpha) => {
        try {
          const mask = image.getMask();
          release(mask);
          this.picture(this.op(Op.FILL_IMAGE, ctm, -1, alpha), Picture.IMAGE, transformRect(UNIT, ctm),
            image.getWidth(), image.getHeight(), mask !== null);
        } finally { release(image); }
      }, undefined),
      fillImageMask: guard((image, ctm, cs, color, alpha) => {
        try {
          this.picture(this.op(Op.FILL_IMAGE_MASK, ctm, rgb(cs, color), alpha), Picture.IMAGE_MASK, transformRect(UNIT, ctm),
            image.getWidth(), image.getHeight());
        } finally { release(image, cs); }
      }, undefined),
      clipImageMask: guard((image, ctm) => {
        try { this.pushClip(transformRect(UNIT, ctm)); this.op(Op.CLIP_IMAGE_MASK, ctm); } finally { release(image); }
      }, undefined),
      popClip: guard(() => { this.popClip(); this.op(Op.POP_CLIP); }, undefined),
      beginMask: guard((_area, luminosity, cs) => {
        try {
          this.op(Op.BEGIN_MASK, ZERO6, -1, 1, [luminosity ? 1 : 0, 0, 0, 0]);
          this.clips.push(this.current);               // (the mask is a clip: popClip ends it, after its content)
          this.masks++;
        } finally { release(cs); }
      }, undefined),
      endMask: guard(() => { this.masks = Math.max(0, this.masks - 1); this.op(Op.END_MASK); }, undefined),
      beginGroup: guard((_area, cs, isolated, knockout, blend, alpha) => {
        try {
          this.op(Op.BEGIN_GROUP, ZERO6, -1, alpha, [isolated ? 1 : 0, knockout ? 1 : 0, mupdf.Device.BLEND_MODES.indexOf(blend), alpha]);
          this.alphas.push(this.alphas[this.alphas.length - 1]! * alpha);
        } finally { release(cs); }
      }, undefined),
      endGroup: guard(() => { if (this.alphas.length > 1) this.alphas.pop(); this.op(Op.END_GROUP); }, undefined),
      beginTile: guard((area, _view, xstep, ystep, ctm) => {
        this.picture(this.op(Op.BEGIN_TILE, ctm, -1, 1, [xstep, ystep, 0, 0]), Picture.TILE, transformRect(area, ctm));
        this.tiles++;
        return 0;                                      // (0: MuPDF runs the cell's content, once, in pattern space)
      }, 0),
      endTile: guard(() => { this.tiles = Math.max(0, this.tiles - 1); this.op(Op.END_TILE); }, undefined),
      beginLayer: guard(() => { this.op(Op.BEGIN_LAYER); }, undefined),
      endLayer: guard(() => { this.op(Op.END_LAYER); }, undefined),
    });
  }
}

/** Python's round(): ties to even */
function roundEven(v: number): number {
  const r = Math.round(v);
  return r - v === 0.5 && r % 2 !== 0 ? r - 1 : r;
}

const SPAN = 2 ** 21, HALF = 2 ** 20;
/** a 0.1 pt grid cell as one number ((round(x * 10), round(y * 10))) */
function cell(cx: number, cy: number): number {
  const x = Math.min(Math.max(cx, -HALF), HALF - 1) + HALF, y = Math.min(Math.max(cy, -HALF), HALF - 1) + HALF;
  return x * SPAN + y;
}

/** structured text: the origins of the characters it keeps and of its tabs; ascender shares of the fonts it meets */
function stext(page: mupdf.PDFPage | mupdf.Page, doc: DocTables): { seen: Set<number>; tabs: Set<number> } {
  const seen = new Set<number>(), tabs = new Set<number>();
  const st = page.toStructuredText(STEXT);
  try {
    st.walk({
      onChar(c, origin, font, size, quad) {
        const key = cell(roundEven(origin[0] * 10), roundEven(origin[1] * 10));
        seen.add(key);
        if (c === "\t") tabs.add(key);
        const row = doc.fontRow.get(font.pointer);
        if (row === undefined) doc.strangers++;
        else if (Number.isNaN(doc.asc[row]!) && size > 0) {
          doc.asc[row] = ascShare(origin, quad) ?? NaN;
        }
        release(font);
      },
    });
  } finally {
    release(st);
  }
  return { seen, tabs };
}

/** a point (x, y) through the ctm at ctm[m..m+5], as fz_transform_point does it in C floats */
export function transformPoint(x: number, y: number, ctm: Float32Array, m: number): [number, number] {
  const f = Math.fround;
  return [f(f(f(x * ctm[m]!) + f(y * ctm[m + 2]!)) + ctm[m + 4]!), f(f(f(x * ctm[m + 1]!) + f(y * ctm[m + 3]!)) + ctm[m + 5]!)];
}

export function glyphOrigin(page: RawPage, g: number): [number, number] {
  const trm = page.glyphs.trm;
  return transformPoint(trm[6 * g + 4]!, trm[6 * g + 5]!, page.ops.ctm, 6 * page.glyphs.op[g]!);
}

/** a character's ascender share from its quad: upright, (origin − top) / height; turned, the origin's place along the
 *  quad's upward side (a font printing only turned text has no upright character: N5 Physics 2017 P page 29) */
function ascShare(origin: readonly number[], quad: readonly number[]): number | null {
  const h = quad[5]! - quad[1]!;
  if (Math.abs(quad[3]! - quad[1]!) < 1e-3) return h > 0 ? (origin[1]! - quad[1]!) / h : null;
  const vx = quad[0]! - quad[4]!, vy = quad[1]! - quad[5]!, vv = vx * vx + vy * vy;   // (ul − ll: up the glyph)
  if (!(vv > 0)) return null;
  return 1 - ((origin[0]! - quad[4]!) * vx + (origin[1]! - quad[5]!) * vy) / vv;
}

/** a font object's ascender share from structured text of one of its glyphs set alone (a font printing only spaces, or
 *  only text a clip hides, shows nothing on its pages: N5 Physics 2019 MS's Calibri-Bold) */
function measuredShare(font: mupdf.Font, gid: number): number {
  const list = new mupdf.DisplayList([0, 0, 100, 100]), dev = new mupdf.DisplayListDevice(list), text = new mupdf.Text();
  let share = NaN;
  try {
    text.showGlyph(font, [10, 0, 0, -10, 20, 50], gid, 0x41);    // (coded "A": structured text keeps it)
    dev.fillText(text, mupdf.Matrix.identity, mupdf.ColorSpace.DeviceGray, [0], 1);
    dev.close();
    const st = list.toStructuredText(STEXT);
    try {
      st.walk({ onChar(_c, origin, f, size, quad) { if (Number.isNaN(share) && size > 0) share = ascShare(origin, quad) ?? NaN; release(f); } });
    } finally {
      release(st);
    }
  } finally {
    release(dev, text, list);
  }
  return share;
}

/** each glyph's flags: structured text kept a character at its origin (3 × 3 cells), a tab there (its own cell) */
function markGlyphs(t: PageTables, seen: Set<number>, tabs: Set<number>): void {
  const trm = t.gTrm.a, ctm = t.ctm.a, op = t.gOp.a, flags = t.gFlags.a;
  for (let g = 0; g < t.gOp.n; g++) {
    const [ox, oy] = transformPoint(trm[6 * g + 4]!, trm[6 * g + 5]!, ctm, 6 * op[g]!);
    const cx = roundEven(ox * 10), cy = roundEven(oy * 10);
    let v = 0;
    for (let i = -1; i <= 1 && !v; i++) for (let j = -1; j <= 1; j++) if (seen.has(cell(cx + i, cy + j))) { v = GlyphFlag.VISIBLE; break; }
    flags[g] = v | (tabs.has(cell(cx, cy)) ? GlyphFlag.TAB : 0);
  }
}

export function traceDoc(bytes: Uint8Array, opts: { pages?: readonly number[] } = {}): RawDoc {
  takeWarnings();
  const hash = crypto.createHash("sha256").update(bytes).digest("hex");
  const doc = mupdf.Document.openDocument(bytes, "application/pdf");
  const tables = new DocTables(doc.asPDF()), colours = new Colours(), pages: RawPage[] = [];
  try {
    const count = doc.countPages();
    for (const p of opts.pages ?? Array.from({ length: count }, (_, i) => i)) {
      const page = doc.loadPage(p);
      try {
        const trace = new PageTrace(tables, colours), dev = trace.device();
        try {
          page.run(dev, mupdf.Matrix.identity);
          dev.close();
        } finally {
          release(dev);
        }
        if (trace.error) throw trace.error;
        const { seen, tabs } = stext(page, tables);
        markGlyphs(trace.t, seen, tabs);
        pages.push(trace.t.page(page.getBounds() as unknown as Box));
      } finally {
        release(page);
      }
    }
    for (let row = 0; row < tables.name.length; row++) {      // (a font object structured text never showed)
      if (Number.isNaN(tables.asc[row]!)) tables.asc[row] = measuredShare(tables.wrappers[row]!, tables.kindGid[tables.kindFont.indexOf(row)] ?? 0);
    }
    const kinds = glyphKinds(tables.kindFont.map((f, k) => ({ font: tables.wrappers[f]!, gid: tables.kindGid[k]! })));
    const notes = takeWarnings();
    if (tables.strangers) notes.push(`trace: ${tables.strangers} structured-text characters in fonts the device never gave`);
    return {
      version: TRACE_VERSION, mupdf: MUPDF_VERSION, hash,
      fonts: { n: tables.name.length, name: tables.name, flags: Uint8Array.from(tables.flags), asc: Float32Array.from(tables.asc) },
      kinds: { n: tables.kindFont.length, font: Int32Array.from(tables.kindFont), gid: Int32Array.from(tables.kindGid), ...kinds },
      pages, notes,
    };
  } finally {
    for (const f of tables.wrappers) release(f);
    release(doc);
  }
}
