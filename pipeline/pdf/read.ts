// Characters and the readings (docs/converter/1_reading.md, "Characters" and "The readings"). Each printed glyph of the
// raw trace is described as PyMuPDF's text trace described it (its geometry in C floats: jm_trace_text_span), named,
// and the page's glyphs go through the readings in their order (CHAIN), on values rounded to 0.01 pt.
//   readGlyphs(doc, p, names, drawings) -> Glyphs
//   READINGS: each reading by name, over glyphs as the readings hold them (G; for tests)

import path from "node:path";
import { cls, isDigit, isLower, isSpace } from "../core/chars.ts";
import { BASELINE, transformRect } from "../core/geom.ts";
import { readJson } from "../core/json.ts";
import { Grid } from "../core/spatial.ts";
import { r2Even as r2, roundEven } from "../core/geom.ts";
import { ROOT } from "../core/root.ts";
import { WHITE, settleBlack } from "./colour.ts";
import { baseName, familyOf } from "./faces.ts";
import { inkedKey, placeKey, textName, unseen, type NameTable } from "./names.ts";
import type { DocModel, Glyphs } from "./page.ts";
import { DrawKind, Item, type Drawings } from "./paths.ts";
import { blankCode, fontChar, isUnnamed } from "./symbols.ts";
import { GlyphFlag, Op, glyphOrigin, type RawPage } from "./trace.ts";

const DOUBLE = 0.6;              // pt: a second copy of a glyph closer than this is a fake bold
const OVERPRINT = 0.15;          // of its size: a copy at a size this near on its origin is the glyph printed twice
const HALO: [number, number] = [0.5, 0.3];   // em: a white letter this close (along, across) under the same letter
const CIRCLED_SIZE: [number, number] = [0.9, 1.75];   // em of its digits: a circle round a step's number
const CIRCLED_ADVANCE = 1.24;    // em: sqa-font's ① to ⑳, their circle centred in it
const CIRCLED_CENTRE = 0.35;     // its centre this far over the baseline
const SUPERIOR: Record<string, string> = { "⁻": "−", "⁺": "+" };   // superior signs named by hand
const SUPERIOR_SIZE = 0.67, SUPERIOR_RISE = 0.4;
const INKED = 4 / 3;             // ink at least this share of the box's height: the box takes the ink's
const ARROWS = new Set("→←↔⟶⟵");
const SHORTER = 0.1;             // em: a Symbol × whose pen advance falls this far short of its glyph's is Symbol's ⋅
const DOTMATH = 0.25;            // em: Symbol's ⋅'s advance (its AFM width)
const STROKED = 0.02;            // em: a stroke whose box is a glyph's ink within this, each side, traces the glyph
const INSIDE = 0.05;             // pt: ink reaching no further than this into its clip window prints nothing (a rounding's
                                 // worth: N5 Engineering Science 2015 MS Q10's hidden "28", its text box's foot 0.003 pt
                                 // into its ink; the next least, a bullet's 0.072 pt, prints)
const SLANT: [number, number] = [0.1, 0.6];   // a glyph's upright leaning forward this far along its advance (per unit up,
                                              // its matrix's shear) is slanted: MathType's Symbol Greek, a formula's italic
const TURNED = 0.05;             // of its size: a baseline whose run and rise both pass this is turned off the page's axes
                                 // (3° or more); leaning off it either way by SLANT[0] it is sheared, lettering drawn on a face
                                 // in perspective (N5 Applications 2023 Q7's "THIS WAY UP", AH Engineering's isometric sizes)

type Rect = [number, number, number, number];
type M6 = [number, number, number, number, number, number];

/** a glyph while the readings work on it */
export interface G {
  c: string; font: number; fname: string; sz: number; b: boolean; i: boolean; col: number; dir: [number, number];
  sl?: boolean;                     // slanted by its matrix, its face upright (MathType's Symbol Greek)
  sh?: boolean;                     // sheared off a turned baseline (a box's "THIS WAY UP" on its face)
  x: number; y: number; bb: Rect; sq: number; last?: number; px?: number; py?: number; ring?: number;
  raw: number; op: number; sy: number; ink: Rect | null; barcode: boolean;
  adv?: number;                     // its advance along its direction (a turned glyph's box cannot give it near 45°)
  copies?: [raw: number, op: number][];   // its other printed copies (undouble's)
}

const f = Math.fround;

/** fz_concat in C floats */
function concat(a: M6, b: M6): M6 {
  return [f(f(a[0] * b[0]) + f(a[1] * b[2])), f(f(a[0] * b[1]) + f(a[1] * b[3])),
    f(f(a[2] * b[0]) + f(a[3] * b[2])), f(f(a[2] * b[1]) + f(a[3] * b[3])),
    f(f(f(a[4] * b[0]) + f(a[5] * b[2])) + b[4]), f(f(f(a[4] * b[1]) + f(a[5] * b[3])) + b[5])];
}
const point = (x: number, y: number, m: M6): [number, number] => [f(f(f(x * m[0]) + f(y * m[2])) + m[4]), f(f(f(x * m[1]) + f(y * m[3])) + m[5])];

/** fz_transform_rect in C floats */
function transformRectF(r: Rect, m: M6): Rect {
  if (Math.abs(m[1]) < 1.1920929e-7 && Math.abs(m[2]) < 1.1920929e-7) {
    let [x0, y0, x1, y1] = r;
    if (m[0] < 0) [x0, x1] = [x1, x0];
    if (m[3] < 0) [y0, y1] = [y1, y0];
    const s = point(x0, y0, m), t = point(x1, y1, m);
    return [s[0], s[1], t[0], t[1]];
  }
  const ps = [point(r[0], r[1], m), point(r[0], r[3], m), point(r[2], r[3], m), point(r[2], r[1], m)];
  return [Math.min(...ps.map((p) => p[0])), Math.min(...ps.map((p) => p[1])), Math.max(...ps.map((p) => p[0])), Math.max(...ps.map((p) => p[1]))];
}

let advances: Record<string, number> | null = null;
/** a letter's advance in sqa-font's upright face, 500 units for one it lacks */
function advance(c: string): number {
  advances ??= readJson<{ Regular: { adv: Record<string, number> } }>(path.join(ROOT, "site", "fonts", "metrics.json")).Regular.adv;
  return c.length === (c.codePointAt(0)! > 0xFFFF ? 2 : 1) ? advances[c] ?? 500 : 500;   // (one character)
}

/** a glyph's ink reaches more than INSIDE into its op's clip window on the page: it prints. (Structured text's verdict, a
 *  character kept at the glyph's origin, holds only for a glyph without ink: it re-places a combining mark at the
 *  character before it, and drops some lines outright, N5 D&M 2021 Q8's "high carbon steel") */
function printsIn(ink: Rect, page: RawPage, op: number): boolean {
  const w = 4 * page.ops.window[op]!, ws = page.windows, pb = page.box;
  return ink[2] - Math.max(ws[w]!, pb[0]!) > INSIDE && Math.min(ws[w + 2]!, pb[2]!) - ink[0] > INSIDE
    && ink[3] - Math.max(ws[w + 1]!, pb[1]!) > INSIDE && Math.min(ws[w + 3]!, pb[3]!) - ink[1] > INSIDE;
}

/** 5.3-5.4: the page's printed glyphs, named, in walk order */
function characters(doc: DocModel, p: number, names: NameTable): G[] {
  const raw = doc.raw, page = raw.pages[p]!, ops = page.ops, gl = page.glyphs, out: G[] = [];
  const places = names.placesOn.has(`${doc.course.id}/${doc.source}:${p}`);   // (glyphs named by place on this page)
  for (let g = 0; g < gl.n; g++) {
    const op = gl.op[g]!, opKind = ops.kind[op]!;
    if ((opKind !== Op.FILL_TEXT && opKind !== Op.STROKE_TEXT) || unseen(page, op) || ops.within[op]) continue;
    const u = gl.ucs[g]!, kind = gl.kind[g]!, font = doc.fonts[gl.font[g]!]!, flags = gl.flags[g]!;
    const text = textName(raw, page, g);
    const inked = blankCode(u) && text === null;           // (a glyph called a space that has ink: named by the table)
    // the geometry, as jm_trace_text_span computes it in C floats
    const [ox, oy] = glyphOrigin(page, g), t = 6 * g, m = 6 * op, trm = gl.trm, ctm = ops.ctm;
    const mat = concat([trm[t]!, trm[t + 1]!, trm[t + 2]!, trm[t + 3]!, 0, 0], [ctm[m]!, ctm[m + 1]!, ctm[m + 2]!, ctm[m + 3]!, ctm[m + 4]!, ctm[m + 5]!]);
    let ink: Rect | null = null;
    if (kind >= 0 && !Number.isNaN(raw.kinds.ink[4 * kind]!)) {
      const e = raw.kinds.ink.subarray(4 * kind, 4 * kind + 4);
      ink = transformRect([e[0]!, e[1]!, e[2]!, e[3]!], [mat[0], mat[1], mat[2], mat[3], ox, oy]) as Rect;
    }
    if ((u !== 32 || inked) && !(ink ? printsIn(ink, page, op) : flags & GlyphFlag.VISIBLE)) continue;
    const place = places ? placeKey(doc.course.id, doc.source, p, ox, oy) : "", key = inkedKey(raw, kind);
    const ch = String.fromCodePoint(u);
    let c: string, given: string | null;
    if (text === null) c = given = names.lookup(key, place) ?? "�";
    else if (text !== undefined) { c = names.rename(key, place, text); given = c !== text ? c : null; }
    else { c = fontChar(ch, font.encoding) ?? "�"; given = null; if (isUnnamed(c)) c = "�"; }
    if (c === "�" && !ink) c = " ";                   // (no name, no ink: MT Extra's spacing glyphs, old Higher Mathematics 2009 MS)
    if (ch === "\t" || (u === 32 && flags & GlyphFlag.TAB)) c = "\t";
    const fsize = Math.sqrt(mat[0] * mat[0] + mat[1] * mat[1]);
    const det = mat[0] * mat[3] - mat[1] * mat[2];          // (negative the right way up: device space runs down)
    const lean = det < 0 ? (mat[0] * mat[2] + mat[1] * mat[3]) / -det : 0, slanted = SLANT[0] <= lean && lean <= SLANT[1];
    const turned = Math.abs(mat[0]) > TURNED * fsize && Math.abs(mat[1]) > TURNED * fsize, sheared = turned && Math.abs(lean) >= SLANT[0];
    let dx = mat[0], dy = mat[1];
    const len2 = f(f(dx * dx) + f(dy * dy));
    if (len2 !== 0) { const len = f(Math.sqrt(len2)); dx = f(dx / len); dy = f(dy / len); }
    const ascsize = font.asc * fsize, dscsize = (font.asc - 1) * fsize;
    const adv = kind >= 0 ? raw.kinds.adv[kind]! * fsize : 0;
    const flipped = (mat[3] > 0 && (dx === 1 || dx === -1)) || (mat[1] !== 0 && mat[1] === -mat[2]);
    const [y0, y1] = flipped ? [oy + dscsize, oy + ascsize] : [oy - ascsize, oy - dscsize];
    const rot: M6 = [dx, dy, -dy, dx, 0, 0];
    if (dx === -1) rot[3] = 1;
    const m1 = concat(concat([1, 0, 0, 1, -ox, -oy], rot), [1, 0, 0, 1, ox, oy]);
    const bb = transformRectF([f(ox), f(y0), f(ox + adv), f(y1)], m1);
    let sz = fsize, y = oy, py: number | undefined, along = adv;
    let box: Rect = bb;
    if (Object.hasOwn(SUPERIOR, c) && c === given) {                   // (a superior sign named by hand: the sign as a script)
      c = SUPERIOR[c]!; y = oy - SUPERIOR_RISE * sz; py = r2(oy); sz *= SUPERIOR_SIZE; along *= SUPERIOR_SIZE;
      box = [bb[0], y - 0.75 * sz, bb[0] + (bb[2] - bb[0]) * SUPERIOR_SIZE, y + 0.2 * sz];
    }
    const parts = c.includes("_") && [...c].length > 2 ? c.split("_") : [c];   // (a ligature named as Adobe names one)
    const ws = parts.map(advance), total = ws.reduce((a, b) => a + b, 0);
    let at = 0;
    for (let k = 0; k < parts.length; k++) {         // (the glyph's record, its optional fields set after: no spread in this loop)
      const share = ((box[2] - box[0]) * ws[k]!) / total;
      const b: Rect = parts.length > 1 ? [box[0] + at, box[1], box[0] + at + share, box[3]] : box;
      const read: G = { c: parts[k]!, font: gl.font[g]!, fname: font.name, sz: r2(sz), b: font.bold, i: font.italic, col: settleBlack(ops.colour[op]!),
        dir: [r2(dx), r2(dy)], x: r2(ox + at), y: r2(y), bb: [r2(b[0]), r2(b[1]), r2(b[2]), r2(b[3])], sq: ops.seq[op]!,
        raw: g, op, sy: Math.abs(det) / (fsize * fsize), ink, barcode: font.family === "barcode", adv: (along * ws[k]!) / total };
      if (slanted && !font.italic && !sheared) read.sl = true;
      if (sheared) read.sh = true;
      if (py !== undefined) read.py = py;
      out.push(read);
      at += share;
    }
  }
  return out;
}

const level = (g: G) => g.dir[0] === 1 && g.dir[1] === 0;

/** a circled number printed as a character, set as sqa-font's: beside text at its size and baseline, alone at the size
 *  that keeps its width and its circle's centre */
function printedCircled(glyphs: G[]): G[] {
  const printed = glyphs.filter((g) => !isSpace(g.c));
  printed.forEach((g, k) => {
    if (!(g.c >= "①" && g.c <= "⑳")) return;
    const sz = g.sz, cx = (g.bb[0] + g.bb[2]) / 2;
    const before = k ? printed[k - 1]! : null, after = k + 1 < printed.length ? printed[k + 1]! : null;
    const near: [G | null, number][] = [[before, g.bb[0] - (before ?? g).bb[2]], [after, (after ?? g).bb[0] - g.bb[2]]];
    const text = near.find(([h, gap]) => h !== null && !(h.c >= "①" && h.c <= "⑳") && Math.abs(h.y - g.y) <= 0.3 * sz
      && -0.1 * sz <= gap && gap <= 0.5 * sz)?.[0] ?? null;
    let size: number, y: number, x0: number, x1: number;
    if (text) { size = text.sz; y = text.y; x0 = g.bb[0]; x1 = g.bb[2]; }
    else {
      size = (g.bb[2] - g.bb[0]) / CIRCLED_ADVANCE;
      y = g.y - CIRCLED_CENTRE * (sz - size); x0 = cx - (CIRCLED_ADVANCE * size) / 2; x1 = cx + (CIRCLED_ADVANCE * size) / 2;
    }
    const half = (CIRCLED_ADVANCE * size) / 2, cy = y - CIRCLED_CENTRE * size;
    Object.assign(g, { sz: r2(size), px: g.x, py: g.y, x: r2(x0), y: r2(y), bb: [r2(x0), r2(cy - half), r2(x1), r2(cy + half)] });
  });
  return glyphs;
}

/** a ligature's later letters, given no width at its start, placed at its end */
function ligatures(glyphs: G[]): G[] {
  let lig: G | null = null;
  for (const g of glyphs) {
    if (lig && "fil".includes(g.c) && g.bb[0] === g.bb[2] && g.bb[2] === lig.bb[0] && g.sq === lig.sq && g.y === lig.y) {
      g.px = g.x;
      g.x = g.bb[0] = g.bb[2] = lig.bb[2];
      continue;
    }
    lig = g.c === "f" && g.bb[2] > g.bb[0] ? g : null;
  }
  return glyphs;
}

/** an arrow extender standing alone is a vertical bar, on the baseline of the text beside it */
function loneExtenders(glyphs: G[]): G[] {
  const pieces = glyphs.filter((g) => "⏐↑↓⇑⇓".includes(g.c));
  for (const g of pieces) {
    if (g.c !== "⏐" || pieces.some((h) => h !== g && Math.abs(h.bb[0] - g.bb[0]) < 1.5 && Math.abs(h.y - g.y) < 1.2 * g.sz)) continue;
    g.c = "|";
    const by = glyphs.find((h) => !" ⏐|".includes(h.c) && h.sz >= 0.8 * g.sz && Math.abs(h.y - g.y) < 0.3 * g.sz
      && Math.min(Math.abs(h.bb[2] - g.bb[0]), Math.abs(g.bb[2] - h.bb[0])) < 0.5 * g.sz);
    if (by) {
      const dy = by.y - g.y;
      g.py = g.y; g.y = by.y; g.bb = [g.bb[0], g.bb[1] + dy, g.bb[2], g.bb[3] + dy];
    }
  }
  return glyphs;
}

/** Symbol's ⋅ coded 0xD7 and read as WinAnsi's × (a Symbol font not embedded, written as Latin: AH Physics 2014 schemes'
 *  "1·7 × 10⁸" shown "1×7´10⁸"): the PDF sizes it for the dot, its pen advance to the next glyph on its line short of
 *  the × drawn for it by more than SHORTER em; a × printed so advances at least as far */
function symbolDots(glyphs: G[]): G[] {
  const flat = glyphs.filter(level);                // (the next glyph a space too: "3 ⋅ 10" measured to the space)
  for (const g of flat) {
    if (g.c !== "×" || familyOf(baseName(g.fname)) !== "symbol" || g.adv === undefined) continue;
    let pen = Infinity;
    for (const h of flat) if (h !== g && Math.abs(h.y - g.y) <= 0.3 * g.sz && h.x > g.x + 0.01) pen = Math.min(pen, h.x - g.x);
    if (!(pen < g.adv - SHORTER * g.sz)) continue;
    g.c = "⋅"; g.adv = DOTMATH * g.sz; g.ink = null;
    g.bb = [g.bb[0], g.bb[1], g.bb[0] + g.adv, g.bb[3]];
  }
  return glyphs;
}

/** an en dash half as large again as the text either side on its baseline: a minus at the text's size (between
 *  digits, an en dash) */
function minus(glyphs: G[]): G[] {
  const printed = glyphs.filter((g) => !isSpace(g.c));
  for (let k = 0; k + 2 < printed.length; k++) {
    const a = printed[k]!, b = printed[k + 1]!, c = printed[k + 2]!;
    if (b.c === "–" && level(b) && a.y === b.y && b.y === c.y && a.sz === c.sz && b.sz >= 1.3 * a.sz) {
      b.c = isDigit(a.c) && isDigit(c.c) ? "–" : "−";
      b.sz = a.sz;
      b.bb = [b.bb[0], a.bb[1], b.bb[2], a.bb[3]];
    }
  }
  return glyphs;
}

/** an equilibrium arrow drawn as two rows of pieces is one ⇌ across them, in the text beside it */
function harpoons(glyphs: G[]): G[] {
  const heads = glyphs.filter((g) => "⇀↽".includes(g.c));
  if (!heads.length) return glyphs;
  const drop = new Set<G>(), made: G[] = [];
  for (const up of heads.filter((g) => g.c === "⇀")) {
    const low = heads.find((g) => g.c === "↽" && 0 < g.y - up.y && g.y - up.y < 0.6 * up.sz && g.bb[0] < up.bb[2] && up.bb[0] - 2 * up.sz < g.bb[0]);
    if (!low) continue;
    const row = (h: G) => glyphs.filter((e) => e.c === "⎯" && Math.abs(e.y - h.y) < BASELINE
      && Math.min(low.bb[0], up.bb[0]) - 0.5 * up.sz <= e.bb[0] && e.bb[0] <= Math.max(low.bb[2], up.bb[2]));
    const parts = [up, low, ...row(up), ...row(low)];
    for (const e of parts) drop.add(e);
    const x0 = Math.min(...parts.map((e) => e.bb[0])), x1 = Math.max(...parts.map((e) => e.bb[2])), y = (up.y + low.y) / 2;
    let text: G = up, best = Infinity;
    for (const e of [...glyphs, ...made]) {
      if (drop.has(e) || "⎯⇀↽".includes(e.c) || isSpace(e.c) || !(Math.abs(e.y - y) < 0.5 * up.sz)) continue;
      const d = Math.min(Math.abs(e.bb[0] - x1), Math.abs(x0 - e.bb[2]));
      if (d < best) { best = d; text = e; }
    }
    made.push({ ...up, c: "⇌", font: text.font, fname: text.fname, sz: text.sz, i: text.i, b: text.b, x: r2(x0), y: r2(text.y),
      bb: [r2(x0), r2(text.y - 0.75 * text.sz), r2(x1), r2(text.y + 0.25 * text.sz)], px: up.x, py: up.y, raw: -1, ink: null });
  }
  return [...glyphs, ...made].filter((g) => !drop.has(g));
}

/** h stands beside g on its baseline (a row's: BASELINE), an end of it within gap em of g's either side */
const beside = (g: G, h: G, gap: number) => Math.abs(h.y - g.y) < BASELINE && Math.min(Math.abs(h.bb[0] - g.bb[2]), Math.abs(g.bb[0] - h.bb[2])) < gap * g.sz;

/** a glyph named with two letters drawn alike ("Il") takes the small one beside a small letter, else the capital */
function settleCase(glyphs: G[]): G[] {
  for (const g of glyphs) {
    const cs = [...g.c];
    if (cs.length !== 2) continue;
    const near = glyphs.filter((h) => h !== g && [...h.c].length === 1 && beside(g, h, 0.5)).map((h) => h.c);
    g.c = near.some((c) => isLower(c)) ? cs[1]! : cs[0]!;
  }
  return glyphs;
}

/** placed by ink (a): a glyph printed upside down is set upright where its ink prints */
function unflip(glyphs: G[]): G[] {
  for (const g of glyphs) {
    if (!level(g) || isSpace(g.c) || !(g.y - g.bb[1] < g.bb[3] - g.y) || !g.ink) continue;
    const [x0, y0, x1, y1] = g.bb, y = g.ink[1] + g.ink[3] - g.y;
    g.bb = [x0, r2(y - (y1 - g.y)), x1, r2(y + (g.y - y0))];
    g.y = r2(y);
  }
  return glyphs;
}

/** a "¾" set against an arrow or another such, on its baseline in its font, is the arrow's extender */
function shafts(glyphs: G[]): G[] {
  for (let grown = true; grown;) {
    grown = false;
    for (const g of glyphs) {
      if (g.c !== "¾") continue;
      if (glyphs.some((h) => h !== g && (ARROWS.has(h.c) || h.c === "⎯") && h.fname === g.fname && beside(g, h, 0.3))) {
        g.c = "⎯";
        grown = true;
      }
    }
  }
  return glyphs;
}

const NEIGHBOURS = [[0, 0], [-1, -1], [-1, 0], [-1, 1], [0, -1], [0, 1], [1, -1], [1, 0], [1, 1]] as const;   // (its own cell first)
const cellOf = (ky: number, kx: number) => (ky + 1e6) * 4e6 + (kx + 1e6);

/** a glyph printed twice a hair apart is one bold glyph (its halos read first: halos); printed again on its origin at
 *  another size, one glyph */
function undouble(glyphs: G[]): G[] {
  const seen = new Map<string, Map<number, G>>(), out: G[] = [];   // (by character, then by cell)
  for (const g of glyphs) {
    if (isSpace(g.c)) { out.push(g); continue; }
    const ky = roundEven(g.y / DOUBLE), kx = roundEven(g.x / DOUBLE);
    let cells = seen.get(g.c), twin: G | undefined;
    if (!cells) seen.set(g.c, cells = new Map());
    for (const [dy, dx] of NEIGHBOURS) {
      const t = cells.get(cellOf(ky + dy, kx + dx));
      if (t && Math.abs(t.x - g.x) < DOUBLE && Math.abs(t.y - g.y) < DOUBLE && Math.abs(t.sz - g.sz) <= OVERPRINT * g.sz) { twin = t; break; }
    }
    if (twin) {
      if (Math.abs(twin.sz - g.sz) < 0.01) twin.b = true;
      twin.last = Math.max(twin.last ?? twin.sq, g.sq);   // (the copy printed last shows: what is painted over it)
      (twin.copies ??= []).push([g.raw, g.op], ...(g.copies ?? []));
      continue;
    }
    cells.set(cellOf(ky, kx), g);
    out.push(g);
  }
  return out;
}

/** a white letter printed under the same letter in another colour is a halo, not content */
function halos(glyphs: G[]): G[] {
  const grid = new Map<number, G[]>();
  const cell = (x: number, y: number) => (x + 0x8000) * 0x10000 + (y + 0x8000);   // (4 pt cells: any page's, off it too)
  for (const g of glyphs) {
    if (g.col === WHITE || isSpace(g.c)) continue;
    const k = cell(roundEven(g.x / 4), roundEven(g.y / 4));
    if (!grid.has(k)) grid.set(k, []);
    grid.get(k)!.push(g);
  }
  const halo = (g: G) => {
    if (g.col !== WHITE || isSpace(g.c)) return false;
    const kx = roundEven(g.x / 4), ky = roundEven(g.y / 4), low = g.c.toLowerCase();
    for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++) {
      for (const h of grid.get(cell(kx + dx, ky + dy)) ?? []) {
        if (h.c.toLowerCase() === low && Math.abs(h.sz - g.sz) < 0.5 && Math.abs(h.x - g.x) < HALO[0] * g.sz && Math.abs(h.y - g.y) < HALO[1] * g.sz) return true;
      }
    }
    return false;
  };
  return glyphs.filter((g) => !halo(g));
}

/** placed by ink (b): a glyph whose ink runs past its box by a third or more takes its ink's height */
function inked(glyphs: G[]): G[] {
  for (const g of glyphs) {
    if (!g.ink || g.barcode || !level(g) || isSpace(g.c)) continue;
    if (g.ink[3] - g.ink[1] >= INKED * (g.bb[3] - g.bb[1])) g.bb = [g.bb[0], r2(g.ink[1]), g.bb[2], r2(g.ink[3])];
  }
  return glyphs;
}

/** a drawing that is a circle's line: stroked curves (a white fill under it), or a filled ring */
function ring(d: Drawings, i: number): boolean {
  let curves = 0;
  for (let j = d.items.start[i]!; j < d.items.start[i + 1]!; j++) if (d.items.kind[j] === Item.C) curves++;
  if (d.dash[i] || curves < 4) return false;
  if (d.stroke[i] !== -1) return d.fill[i] === -1 || d.fill[i] === WHITE;
  return curves >= 8;
}

/** one or two digits centred in a circle drawn round them are one circled number ① to ⑳, and a capital so, beside text
 *  on its baseline within an em and its ring meeting no other drawing, one circled letter Ⓐ to Ⓩ (old AH Chemistry's
 *  "step Ⓐ", its rings drawn: then carried with its line when it is set again; never a circuit's meter or motor) */
function drawnCircled(glyphs: G[], ds: Drawings): G[] {
  const digits = glyphs.filter((g) => /^[0-9A-Z]$/.test(g.c) && level(g) && g.col === 0);
  if (!digits.length) return glyphs;
  const small = 4 * Math.max(...digits.map((g) => g.sz)), drop = new Set<G>();
  const centreIn = (g: G, x0: number, y0: number, x1: number, y1: number) =>
    x0 < (g.bb[0] + g.bb[2]) / 2 && (g.bb[0] + g.bb[2]) / 2 < x1 && y0 < (g.bb[1] + g.bb[3]) / 2 && (g.bb[1] + g.bb[3]) / 2 < y1;
  for (let i = 0; i < ds.n; i++) {
    const x0 = ds.box[4 * i]!, y0 = ds.box[4 * i + 1]!, x1 = ds.box[4 * i + 2]!, y1 = ds.box[4 * i + 3]!;
    const ratio = (x1 - x0) / Math.max(y1 - y0, 0.01);
    if (ds.kind[i] !== DrawKind.SHAPE || !(0 < x1 - x0 && x1 - x0 < small) || !(0.75 < ratio && ratio < 1.34) || !ring(ds, i)) continue;
    const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2;
    const inside = digits.filter((g) => centreIn(g, x0, y0, x1, y1) && !drop.has(g)).sort((a, b) => a.x - b.x);
    if (inside.length < 1 || inside.length > 2) continue;
    const first = inside[0]!, last = inside[inside.length - 1]!, sz = first.sz, number = Number(inside.map((g) => g.c).join(""));
    const beside = (g: G) => !inside.includes(g) && !isSpace(g.c) && level(g) && Math.abs(g.y - first.y) <= 0.3 * sz
      && Math.max(g.bb[0] - x1, x0 - g.bb[2]) <= sz && !(x0 <= (g.bb[0] + g.bb[2]) / 2 && (g.bb[0] + g.bb[2]) / 2 <= x1);
    const alone = () => { for (let j = 0; j < ds.n; j++) if (j !== i && ds.box[4 * j]! <= x1 + 1 && x0 - 1 <= ds.box[4 * j + 2]! && ds.box[4 * j + 1]! <= y1 + 1 && y0 - 1 <= ds.box[4 * j + 3]!) return false; return true; };
    const letter = inside.length === 1 && /^[A-Z]$/.test(first.c) && glyphs.some(beside) && alone() ? first.c : null;   // (a
                                    // letter in a sentence or a key, "step Ⓐ", its ring meeting no other drawing: a
                                    // circuit's meter, "Ⓐ 3·0 A", or motor, "Ⓜ fan", has its wires at its ring)
    if (!((letter || (number >= 1 && number <= 20)) && CIRCLED_SIZE[0] * sz <= Math.max(x1 - x0, y1 - y0) && Math.max(x1 - x0, y1 - y0) <= CIRCLED_SIZE[1] * sz
      && Math.abs((first.bb[0] + last.bb[2]) / 2 - cx) <= 0.2 * sz && 0.2 * sz <= first.y - cy && first.y - cy <= 0.6 * sz
      && inside.every((g) => g.y === first.y && g.sz === sz))) continue;
    if (glyphs.some((g) => !isSpace(g.c) && !inside.includes(g) && centreIn(g, x0, y0, x1, y1))) continue;
    const x = cx - (CIRCLED_ADVANCE * sz) / 2, half = (CIRCLED_ADVANCE * sz) / 2;
    Object.assign(first, { c: letter ? String.fromCodePoint(0x24B6 + letter.charCodeAt(0) - 65) : String.fromCodePoint(0x2460 + number - 1), px: first.x, x: r2(x), ring: i,
      bb: [r2(x), r2(Math.min(y0, cy - half)), r2(x + 2 * half), r2(Math.max(y1, cy + half))] });
    for (const g of inside.slice(1)) drop.add(g);
  }
  return drop.size ? glyphs.filter((g) => !drop.has(g)) : glyphs;
}

export const READINGS = { printedCircled, ligatures, loneExtenders, symbolDots, minus, harpoons, settleCase, unflip, shafts, undouble, halos, inked, drawnCircled };
/** the readings of a page's characters, in order (halos before fake bolds: a white copy a hair off its letter is its
 *  halo, AH CS 2023 Q4's "Size", not a white bold) */
export const CHAIN: readonly ((gs: G[]) => G[])[] = [printedCircled, ligatures, loneExtenders, symbolDots, minus, harpoons, settleCase, unflip, shafts, halos, undouble];

/** (start, end) along the glyph's line, and its baseline across; a turned glyph's end by its
 *  advance (its box, turned, holds its height too: near 45° the two cannot be told apart, and a guess from the box added an
 *  em, Higher GC's dimensions at 45° an em too long each) */
function alongAcross(g: G): [number, number, number] {
  const [c, s] = g.dir, b = g.bb;
  const across = -s * g.x + c * g.y;
  if (s === 0 && c === 1) return [g.x, g.x + (b[2] - b[0]), across];
  const a = c * g.x + s * g.y, ac = Math.abs(c), as = Math.abs(s), bw = b[2] - b[0], bh = b[3] - b[1];
  const adv = as < 0.01 ? bw : ac < 0.01 ? bh : g.adv !== undefined ? g.adv
    : Math.abs(ac * ac - as * as) > 0.2 ? Math.max((bw * ac - bh * as) / (ac * ac - as * as), 0) : ac * bw + as * bh;   // (from the box: exact but near 45°)
  return [a, a + adv, across];
}

/** a face turned twice, each glyph and its line, so that it prints upright (a vertical-writing fallback's Latin: AH Engineering
 *  Science 2016 Q5's signs, AH Biology 2016 Q9's 2D, among Times letters on the level): on a line a quarter turn from the
 *  level, its digits and brackets all taller than wide, as no text turned so has them -> all of it on the page that is off
 *  the level, by their ink, on the line its digits' ink stands on, by the least of them */
function seated(gs: G[]): G[] {
  const faces = new Map<number, { upright: boolean; rise: number }>();
  for (const g of gs) {
    if (g.dir[0] !== 0 || !g.ink || !/^[\d()]$/.test(g.c)) continue;
    const face = faces.get(g.font) ?? { upright: true, rise: Infinity };
    faces.set(g.font, face);
    if (g.ink[3] - g.ink[1] <= g.ink[2] - g.ink[0]) face.upright = false;
    if (/\d/.test(g.c)) face.rise = Math.min(face.rise, (g.y - g.ink[3]) / g.sz);
  }
  const level = (g: G) => { const f = faces.get(g.font); return !!f && f.upright && f.rise < Infinity && g.dir[1] !== 0 && !!g.ink; };
  if (!gs.some(level)) return gs;
  return gs.map((g) => {
    if (!level(g)) return g;
    const ink = g.ink!;
    return { ...g, dir: [1, 0] as [number, number], x: ink[0], y: g.y - faces.get(g.font)!.rise * g.sz, bb: [ink[0], g.bb[1], ink[2], g.bb[3]] as Rect, b: false, i: g.dir[0] !== 0, sh: false };   // (its Bold
                                                      //  the fallback's only cut; a line short of a quarter turn sheared: italic, no lettering drawn, AH Biology 2016 Q9's D)
  });
}

export function readGlyphs(doc: DocModel, p: number, names: NameTable, drawings: Drawings): Glyphs {
  let gs = seated(characters(doc, p, names));
  gs = CHAIN.reduce((a, read) => read(a), gs);
  gs = drawnCircled(inked(gs), drawings);
  const n = gs.length, dirIndex = new Map<string, number>();
  for (let k = 0; k < doc.dirs.length; k += 2) dirIndex.set(`${doc.dirs[k]},${doc.dirs[k + 1]}`, k / 2);
  const out: Glyphs = {
    n, c: gs.map((g) => g.c), font: new Uint16Array(n), size: new Float64Array(n), sy: new Float32Array(n), bold: new Uint8Array(n),
    italic: new Uint8Array(n), slant: new Uint8Array(n), sheared: new Uint8Array(n), color: new Uint32Array(n), dir: new Uint16Array(n), x: new Float64Array(n), y: new Float64Array(n),
    box: new Float64Array(4 * n), ink: new Float64Array(4 * n), a0: new Float64Array(n), a1: new Float64Array(n), across: new Float64Array(n),
    seq: new Int32Array(n), last: new Int32Array(n), raw: new Int32Array(n), op: new Int32Array(n), ring: new Int32Array(n).fill(-1), outline: new Int32Array(n).fill(-1),
    px: new Float64Array(n).fill(NaN), py: new Float64Array(n).fill(NaN), cls: new Uint32Array(n),
  };
  gs.forEach((g, k) => {
    let d = g.dir[0] === 1 && g.dir[1] === 0 ? 0 : dirIndex.get(`${g.dir[0]},${g.dir[1]}`);   // (dirs 0: left to right, most glyphs)
    if (d === undefined) { d = doc.dirs.length / 2; doc.dirs.push(g.dir[0], g.dir[1]); dirIndex.set(`${g.dir[0]},${g.dir[1]}`, d); }
    const [a0, a1, across] = alongAcross(g);
    out.font[k] = g.font; out.size[k] = g.sz; out.sy[k] = g.sy; out.bold[k] = g.b ? 1 : 0; out.italic[k] = g.i ? 1 : 0; out.slant[k] = g.sl ? 1 : 0; out.sheared![k] = g.sh ? 1 : 0;
    out.color[k] = g.col; out.dir[k] = d; out.x[k] = g.x; out.y[k] = g.y; out.box.set(g.bb, 4 * k);
    out.ink.set(g.ink ? g.ink.map(r2) : g.bb, 4 * k);
    out.a0[k] = a0; out.a1[k] = a1; out.across[k] = across; out.seq[k] = g.sq; out.last[k] = g.last ?? g.sq; out.raw[k] = g.raw; out.op[k] = g.op;
    if (g.ring !== undefined) out.ring[k] = g.ring;
    if (g.px !== undefined) out.px[k] = g.px;
    if (g.py !== undefined) out.py[k] = g.py;
    if (g.copies) (out.copies ??= new Map()).set(k, g.copies);
    out.cls[k] = g.c ? cls(g.c.codePointAt(0)!) : 0;
  });
  const copies = strokeCopies(out, drawings);
  if (copies.size) out.parts = copies;
  for (const k of copies.keys()) out.bold[k] = 1;   // (its stroke the bold: Word's fake bold)
  return out;
}

/** a stroke tracing one glyph's outline in its colour, its box the glyph's ink (Word's fake bold, its stroke set apart
 *  as line art: old Higher Chemistry 2014 Q3's "Aim"): the glyph's own drawing, never a figure's, and the glyph bold */
function strokeCopies(gl: Glyphs, ds: Drawings): Map<number, number[]> {
  const out = new Map<number, number[]>();
  if (!gl.n || !ds.n) return out;
  const grid = new Grid(gl.ink);
  for (let d = 0; d < ds.n; d++) {
    if (ds.kind[d] !== DrawKind.SHAPE || ds.stroke[d]! < 0 || ds.fill[d] !== -1 || ds.dash[d]) continue;
    const b = ds.box.subarray(4 * d, 4 * d + 4);
    const hits = [...grid.query([b[0]!, b[1]!, b[2]!, b[3]!])].filter((k) => gl.color[k] === ds.stroke[d]
      && [0, 1, 2, 3].every((j) => Math.abs(gl.ink[4 * k + j]! - b[j]!) <= STROKED * gl.size[k]!));
    if (hits.length === 1) out.set(hits[0]!, [...(out.get(hits[0]!) ?? []), d]);
  }
  return out;
}

