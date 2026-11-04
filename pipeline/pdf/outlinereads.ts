// Outline characters for review (docs/converter/1_reading.md, "Outline characters and characters printed as bitmaps";
// the user, 2026-10-24): each document's clusters of character-like shapes, and its small pictures' ink (a formula
// printed as a bitmap: each picture a cluster), read against the references (outlines.ts), kept in the course's cache,
// and listed on the review page (its Outlines tab) beside their print for the user to accept, correct or leave; what is
// accepted is kept in courses/<course>/outlines.json, and the page model takes it as glyphs (page.ts), each on the
// drawings or the picture it was read from, so its formula is read as any other and the picture is no figure.
//   references(doc) -> what its characters are read against (and a typed one placed by, accept)
//   documentOutlines(doc, names) -> ReadCluster[]: its pages' clusters, each character's reading (kept by the trace's
//     key, this code, the names' digest, the vocabulary and the project's fonts: the references are the document's own
//     glyphs, the project's fonts and the installed copies, whose hashes the vocabulary pins; a picture drawn alone,
//     through its clips and masks, at PICTURE_PX px an em)
//   acceptedOutlines(course) -> Accepted: courses/<course>/outlines.json ({} where none)
//   outlineKey(page, box) -> "<page>:<x0>,<y0>,<x1>,<y1>", a cluster's place to the point
//   outlineFamily(c, reading) -> the face a character read from an outline is set in: one read as the paper's own text
//     (the house face, an old paper's Times) in it; else by what it is: a Latin or Greek letter MathType's italic
//     (upright where its reading was), a digit upright, a sign Symbol's (ℝ ℤ ℚ ℕ ℂ MT Extra's)
//   OUTLINE_FONTS: the faces they are set in, a document's fonts after its own (page.ts)
//   withOutlines(glyphs, drawings, pictures, cluster, font) -> the page's glyphs with an accepted cluster's characters
//     after them, each on its drawings (outline: its first; parts: all of them) or its picture (pics), which its claim takes
//   atPlace(cluster, drawings, pictures) -> its characters still on the drawings or picture it names (else skipped)
//   rulesRead(cluster) -> its bars (RULE) read from a picture, each with the picture: its formula's (maths/rules.ts)
//   readSurely(pg, cluster) -> read whole and surely: each character well read, in a line of printed text at its size
//   acceptUnseen(course, sure, rejected, when) -> the clusters read surely, pictures and outline characters alike,
//     accepted unreviewed (auto: the user, 2026-10-24 for pictures, 2026-10-26 for the sciences' outline characters, to
//     go over later on the Outlines tab); auto ones read again follow the reading

import path from "node:path";
import * as mupdf from "mupdf";
import type { Course } from "../core/course.ts";
import type { Box } from "../core/geom.ts";
import { referenceFonts } from "../core/fonts.ts";
import { readJsonOr, writeAtomic } from "../core/json.ts";
import { ROOT } from "../core/root.ts";
import { DATA, fileStamp, moduleStamp, stamp } from "../core/stamp.ts";
import { docReferences, fontReferences, outlineClusters, PX, readCluster, readPicture, RULE, smallPictures, type Bitmap, type Cluster, type Found, type Reference, type Shape } from "./outlines.ts";
import { cls } from "../core/chars.ts";
import { release } from "./mupdf.ts";
import type { NameTable } from "./names.ts";
import type { DocModel, FontInfo, Glyphs, PageModel } from "./page.ts";
import type { Drawings, Pictures } from "./paths.ts";
import { docStamp } from "./raw.ts";
import { openDoc, replay, type OpenDoc } from "./replay.ts";

export interface ReadChar { c: string | null; rival: string | null; score: number; family: string | null; box: Box; drawings: number[]; size: number; base: number }   // (size,
                                    // base: by its reference's shape, a script's its own; else its cluster's)
export interface ReadCluster { page: number; box: Box; em: number; baseline: number; picture?: number; chars: ReadChar[] }   // (picture:
                                    // the page's picture its characters are read from, theirs then no drawings)
export interface AcceptedChar { c: string; family: string; box: Box; drawings: number[]; size: number; base: number }   // (size, base: its
                                    // reading's, or a typed one's by its references (accept): a script's its own)
export interface AcceptedCluster { em: number; baseline: number; picture?: number; chars: AcceptedChar[]; when?: string; auto?: true }   // (auto:
                                    // accepted as read, not yet reviewed)
export type Accepted = Record<string, Record<string, AcceptedCluster>>;   // source -> outlineKey -> what the user accepted

const CODE = moduleStamp(import.meta.url);
export const SMALL_SIGN = /^[+\-−=×÷±<>≤≥≠≈,.·:;'′″…→⇒∈∉]$/u;   // (a picture's signs and stops sized by their neighbours)
export const SNAP = { size: 0.25, base: 0.15 } as const;   // a picture's character this near its cluster's size (share) and
                                                           // baseline (em) is at them
export const PICTURE_READ = 0.5;    // a picture this share of whose shapes is read is listed (less: no text, or too little to help)
export const PICTURE_PX = 2 * PX;   // px an em a picture is drawn at to be read (its bitmaps' own, about: AH Mathematics' 8 px a pt)
const r1 = (v: number) => Math.round(v * 10) / 10;
const r1box = (b: ArrayLike<number>): Box => [r1(b[0]!), r1(b[1]!), r1(b[2]!), r1(b[3]!)];
export const outlineKey = (page: number, box: Box): string => `${page}:${box.map((v) => Math.round(v)).join(",")}`;

const PROJECT_FONTS = ["sqa-serif-Regular", "sqa-serif-Italic", "sqa-font-Regular", "sqa-font-Italic"];
let refs: Reference[] | null = null;
/** the project's and the installed fonts' references, made once (core/fonts.ts checks the installed copies) */
function projectReferences(): Reference[] {
  if (refs) return refs;
  const installed = referenceFonts(), fontsDir = path.join(ROOT, "site", "fonts");
  return (refs = [
    ...[["times.ttf", "serif"], ["timesi.ttf", "serif-italic"], ["timesbd.ttf", "serif-bold"], ["timesbi.ttf", "serif-bold-italic"]].flatMap(([f, fam]) => fontReferences(installed[f!]!, fam!)),
    ...fontReferences(installed["symbol.ttf"]!, "symbol", "symbol"), ...fontReferences(installed["mtextra.ttf"]!, "maths-extra", "maths-extra"),
    ...PROJECT_FONTS.flatMap((f) => fontReferences(path.join(fontsDir, `${f}.ttf`), f))]);
}

/** what a document's outline characters are read against: its own printed glyphs, then the project's and installed
 *  fonts (accept places a typed character by them too) */
export function references(doc: DocModel): Reference[] {
  return [...docReferences(doc), ...projectReferences()];
}

export function documentOutlines(doc: DocModel, names: NameTable): ReadCluster[] {
  const course = doc.course, file = path.join(course.path.cache, "outlines", `${doc.source}.json`);
  const now = stamp(docStamp(course.pdf(doc.source), names), CODE, fileStamp(DATA.vocabulary),   // (the document's; the fonts read
    ...PROJECT_FONTS.map((f) => fileStamp(path.join(ROOT, "site", "fonts", `${f}.ttf`))));      //  against: the installed ones' hashes
                                                                                              //  are the vocabulary's)
  const kept = readJsonOr<{ stamp: string; clusters: ReadCluster[] } | null>(file, null);
  if (kept?.stamp === now) return kept.clusters;
  const out: ReadCluster[] = [];
  const entry = (cl: Cluster, found: Found[]): ReadCluster => {
    // (a mark over a letter read alone stands on its own ink: nothing beside it to place it by; a formula's → on its line)
    const chars = found.map((f) => ({ c: f.c, rival: f.rival, score: Math.round(f.score * 100) / 100, family: f.ref?.family ?? null, box: r1box(f.box),
      drawings: f.drawings, ...(!f.ref && NO_BEARING.includes(f.c ?? " ") ? { size: r1(cl.em), base: r1(f.box[3]) } : placed(f.box, f.c && f.ref ? [f.ref.shape] : [], cl)) }));
    if (cl.picture !== undefined) settle(chars, cl);
    return { page: cl.page, box: r1box(cl.box), em: r1(cl.em), baseline: r1(cl.baseline), ...(cl.picture !== undefined ? { picture: cl.picture } : {}), chars };
  };
  let all: Reference[] | null = null, open: OpenDoc | null = null;
  try {
    for (let p = 0; p < doc.pages; p++) {
      const pg = doc.page(p), clusters = outlineClusters(pg), small = smallPictures(pg);
      if (!clusters.length && !small.pics.length) continue;
      all ??= references(doc);
      for (const cl of clusters) out.push(entry(cl, readCluster(pg, cl, all)));
      for (const pic of small.pics) {
        open ??= openDoc(course.pdf(doc.source), doc.raw);
        const read = readPicture(pg, pic, pictureBitmap(open, pg, pic, PICTURE_PX / small.em), small.em, all);
        if (read && read.found.filter((f) => f.c).length >= PICTURE_READ * read.found.length) out.push(entry(read.cl, read.found));   // (less read:
      }                                                                                                                             //  no text, or
    }                                                                                                                               //  left a picture)
  } finally {
    open?.close();
  }
  writeAtomic(file, JSON.stringify({ stamp: now, clusters: out }));
  return out;
}

/** a picture's ink as it prints (its op alone, through its clips and masks: the colour a soft mask lets through), at
 *  scale px a pt: what is darker than mid grey */
export function pictureBitmap(open: OpenDoc, pg: PageModel, pic: number, scale: number): Bitmap {
  const b = pg.pictures.box, x0 = b[4 * pic]!, y0 = b[4 * pic + 1]!;
  const w = Math.max(1, Math.ceil((b[4 * pic + 2]! - x0) * scale)), h = Math.max(1, Math.ceil((b[4 * pic + 3]! - y0) * scale));
  const pix = new mupdf.Pixmap(mupdf.ColorSpace.DeviceGray, [0, 0, w, h], false);
  pix.clear(255);
  const dev = new mupdf.DrawDevice([scale, 0, 0, scale, -x0 * scale, -y0 * scale], pix), ops = new Uint8Array(open.raw.pages[pg.index]!.ops.n);
  ops[pg.pictures.op[pic]!] = 1;
  try {
    replay(open, pg.index, { ops }, dev);
    dev.close();
    const px = pix.getPixels(), ink = new Uint8Array(w * h);
    for (let i = 0; i < ink.length; i++) ink[i] = px[i]! < 128 ? 1 : 0;
    return { ink, w, h, x0, y0, scale };
  } finally { release(dev, pix); }
}

export const acceptedFile = (course: Course): string => path.join(course.dir, "outlines.json");
export function acceptedOutlines(course: Course): Accepted {
  return readJsonOr<Accepted>(acceptedFile(course), {});
}

/** a cluster's reading accepted with the characters the user gave (one per shape, "" a shape that is none, two where a
 *  shape is two printed touching: "ln"); one typed over its reading sits where its references' ink puts it at its
 *  shape (placed: a script, a fraction's numerator keep their own place), as a character read does */
export function accept(cl: ReadCluster, chars: readonly string[], refs: () => readonly Reference[] = projectReferences): AcceptedCluster {
  let byChar: Map<string, Reference[]> | null = null;
  const shapes = (c: string, family: string): Shape[] => [...c].flatMap((ch) => {   // (the face it is set in: its ink there is
    if (!byChar) { byChar = new Map(); for (const r of refs()) (byChar.get(r.c) ?? byChar.set(r.c, []).get(r.c)!).push(r); }   //  the print's)
    const all = byChar.get(ch) ?? [], ref = all.find((r) => r.family === (REF_FAMILY[family] ?? family)) ?? all[0];
    return ref ? [ref.shape] : [];
  });
  const out = cl.chars.flatMap((r, i) => {
    const c = (chars[i] ?? r.c ?? "").trim();
    if (!c) return [];
    const family = outlineFamily(c, r), at = r.c === c ? { size: r.size, base: r.base } : placed(r.box, c === RULE ? [] : shapes(c, family), cl);
    return [{ c, family, box: r.box, drawings: r.drawings, ...at }];
  });
  if (cl.picture !== undefined) settle(out, cl);
  else signsByNeighbours(out.filter((ch, i) => ch.c !== cl.chars[i]?.c && ch.box[3] - ch.box[1] < THIN_SIGN * cl.em), out);
  return { em: cl.em, baseline: cl.baseline, ...(cl.picture !== undefined ? { picture: cl.picture } : {}), chars: out };
}

const THIN_SIGN = 0.3;              // of its cluster's em: a typed sign this short says no size (a minus: 0.6 pt of ink over 4% of an em)
const REF_FAMILY: Readonly<Record<string, string>> = { "house": "sqa-font-Regular", "house-italic": "sqa-font-Italic", "text-serif": "serif",
  "text-serif-italic": "serif-italic" };   // (an outline face's references: the installed or project font it is drawn like)

/** a character's size and baseline by its references' ink at its shape's box (two characters: their inks together),
 *  so a script or a fraction's numerator keeps its own; with none, its cluster's */
function placed(box: Box, shapes: readonly Shape[], cl: { em: number; baseline: number }): { size: number; base: number } {
  const lo = Math.min(...shapes.map((s) => s.bottom)), hi = Math.max(...shapes.map((s) => s.bottom + s.height));
  if (!shapes.length || !(hi > lo)) return { size: r1(cl.em), base: r1(cl.baseline) };
  const size = (box[3] - box[1]) / (hi - lo);
  return { size: r1(size), base: r1(box[3] + lo * size) };
}

/** a bitmap's characters settled: their shapes say their size and baseline roughly, so those near the cluster's are
 *  its; a sign or stop takes its nearest letter's or digit's at its height, its own shape too small to say them */
function settle(chars: Placed[], cl: { em: number; baseline: number }): void {
  for (const ch of chars) if (ch.c && Math.abs(ch.size / cl.em - 1) <= SNAP.size) {
    ch.size = cl.em;
    if (Math.abs(ch.base - cl.baseline) <= SNAP.base * cl.em) ch.base = cl.baseline;
  }
  signsByNeighbours(chars, chars);
}

/** each sign or stop takes its nearest letter's or digit's size and baseline at its height, its own shape too small to say
 *  them (a typed minus by its own ink: 14.8 pt and 2 pt under its line, old AH Mathematics 2019 Q4) */
function signsByNeighbours(signs: readonly Placed[], chars: readonly Placed[]): void {
  for (const ch of signs) {
    if (!ch.c || !SMALL_SIGN.test(ch.c)) continue;
    const mid = (ch.box[1] + ch.box[3]) / 2, gap = (o: { box: Box }) => Math.max(0, o.box[0] - ch.box[2], ch.box[0] - o.box[2]) + 0.1 * Math.abs((o.box[1] + o.box[3]) / 2 - mid);
    const alnum = chars.filter((o) => o.c && /^[\p{L}\p{N}]{1,2}$/u.test(o.c)), level = alnum.filter((o) => o.box[1] <= mid && mid <= o.box[3]);
    const near = [...(level.length ? level : alnum)].sort((a, b) => gap(a) - gap(b))[0];
    if (near) { ch.size = near.size; ch.base = near.base; }
  }
}
type Placed = { c: string | null; box: Box; size: number; base: number };

const LONE_SHAPE = /^[A-Za-z0°○]$/; // read as one of these alone: most often a diagram's (a shaded ball a Q, N5 Physics 2017 Q7's neutron;
                                    // faded bars an m, Higher Geography 2016's key), the review page's to take
const READ_MARK = /^[→˙°]$/u;       // readPicture's marks, no reference's: read by what they stand on
const SURE = 0.9;                   // a character read this well (the reader takes SHAPE_MIN) is sure
const LINE = 0.3, GAP = 1.5, SIZES = 2;   // of the printed text's size: its baseline within LINE of the cluster's height,
                                    // the cluster within GAP of it, the two sizes within SIZES of each other
/** a cluster read whole and surely: marks alone (readPicture's, each by what it stands on), or each character well read,
 *  no lone letter or circle, no hyphen between digits (a point printed as a bar, "2-4", or a minus typed as one), and printed
 *  text beside it on its line at about its size. Off a line of text it is a figure's, drawn as printed whatever it reads
 *  as (a spring's coils read "••", a structure's CH₃, a graph's scale): reading it gains nothing */
export function readSurely(pg: PageModel, cl: ReadCluster): boolean {
  if (cl.picture !== undefined && cl.chars.every((r) => !r.family && READ_MARK.test(r.c ?? ""))) return true;
  const s = cl.chars.map((r) => r.c ?? "").join("");
  if (!cl.chars.every((r) => r.c && r.score >= SURE) || LONE_SHAPE.test(s) || /\d-\d|[-−]-/.test(s)) return false;   // (dashes no sign's: N5 Electronics 2019's V⎓)
  const g = pg.glyphs, [x0, y0, x1, y1] = cl.box, dots = s === "…".repeat(cl.chars.length);   // (an ellipsis is one in a fraction's
  for (let k = 0; k < g.n; k++) {                                                              //  part or a limit too: text over or under it)
    const sz = g.size[k]!, y = g.y[k]!;
    if (g.raw[k]! < 0 || !g.c[k]!.trim() || (!dots && (y < y0 - LINE * sz || y > y1 + LINE * sz)) || cl.em > SIZES * sz || sz > SIZES * cl.em) continue;
    if (Math.max(0, g.box[4 * k]! - x1, x0 - g.box[4 * k + 2]!, dots ? g.box[4 * k + 1]! - y1 : 0, dots ? y0 - g.box[4 * k + 3]! : 0) <= GAP * sz) return true;
  }
  return false;
}

/** the clusters read surely, accepted as read and marked auto where nothing is accepted or rejected yet (the user,
 *  2026-10-24: accepted unreviewed, to be gone over later). An auto acceptance is the reading's own: read again it
 *  follows the reading (gone where its cluster is no longer read surely); the user's acceptances and rejections stay
 *  as they are. The count accepted, and dropped */
export function acceptUnseen(course: Course, sure: ReadonlyMap<string, readonly ReadCluster[]>, rejected: ReadonlySet<string>, when: string): { accepted: number; dropped: number } {
  const accepted = acceptedOutlines(course), seen = new Set<string>();
  let n = 0, dropped = 0, changed = false;
  for (const [source, cls] of sure) for (const cl of cls) {
    const key = outlineKey(cl.page, cl.box), had = accepted[source]?.[key];
    if ((had && !had.auto) || rejected.has(`${source}:${key}`)) continue;
    seen.add(`${source}:${key}`);
    const now = accept(cl, cl.chars.map((r) => r.c!));
    if (had && JSON.stringify(had.chars) === JSON.stringify(now.chars)) continue;
    (accepted[source] ??= {})[key] = { ...now, when, auto: true };
    n++; changed = true;
  }
  for (const [source, cls] of Object.entries(accepted)) for (const [key, cl] of Object.entries(cls)) {   // (an auto acceptance
    if (cl.auto && !seen.has(`${source}:${key}`)) { delete cls[key]; dropped++; changed = true; }          //  no longer read surely)
  }
  if (changed) writeAccepted(course, accepted);
  return { accepted: n, dropped };
}

/** the accepted readings written back, sorted (the review server's: its one writer, but acceptUnseen) */
export function writeAccepted(course: Course, accepted: Accepted): void {
  const sorted = Object.fromEntries(Object.keys(accepted).sort().map((s) => [s, Object.fromEntries(Object.keys(accepted[s]!).sort().map((k) => [k, accepted[s]![k]!]))]));
  for (const [s, v] of Object.entries(sorted)) if (!Object.keys(v).length) delete sorted[s];
  writeAtomic(acceptedFile(course), JSON.stringify(sorted, null, 1) + "\n");
}

const LATIN_GREEK = /^[A-Za-zΑ-ω]$/u, DIGIT = /^\d$/;
export function outlineFamily(c: string, reading: ReadChar | null): string {
  const fam = reading?.c === c ? reading.family ?? "" : "";
  if (fam.startsWith("sqa-font")) return /italic/i.test(fam) ? "house-italic" : "house";   // (read in the house face: in it)
  if (fam.startsWith("text-serif")) return /italic/i.test(fam) ? "text-serif-italic" : "text-serif";   // (read as the paper's own
                                    //  text, an old paper's Times: in its face, text; old AH Chemistry 2015's ½ coefficients)
  const lead = [...c].find((ch) => LATIN_GREEK.test(ch) || DIGIT.test(ch)) ?? c;   // (two typed for one shape, "ln", "99", "0°":
                                                                                  //  by their letter or digit)
  if (LATIN_GREEK.test(lead)) return /italic/i.test(fam) || !fam ? "serif-italic" : "serif";   // (a letter: MathType's italic, unless read upright)
  if (DIGIT.test(lead)) return "serif";
  return MT_EXTRA.includes(c) || fam === "maths-extra" ? "maths-extra" : "symbol";      // (a sign: a formula's, never text)
}
const MT_EXTRA = "ℝℤℚℕℂ˙…";         // (its double-struck letters, the dot it sets over a letter, its ellipsis)
const NO_BEARING = "→˙";              // (a mark over letters none: it would part a formula from the word before it, N5 2021 scheme Q17's "of AC→")
export const BEARING = 0.05;        // em: a side bearing an outline character's box takes either side of its ink (Times New
                                    // Roman's italic and Symbol's run 0.02-0.08): its gaps then read as a font's

const base: Omit<FontInfo, "name" | "family" | "role" | "bold" | "italic"> = { encoding: null, mono: false, asc: 0.8 };
/** the faces an outline character is set in, by outlineFamily's names: a document's fonts after its own */
export const OUTLINE_FONTS: Readonly<Record<string, FontInfo>> = {
  "serif": { ...base, role: "text", name: "outline-serif", family: "serif", bold: false, italic: false },
  "serif-italic": { ...base, role: "text", name: "outline-serif-italic", family: "serif", bold: false, italic: true },
  "serif-bold": { ...base, role: "text", name: "outline-serif-bold", family: "serif", bold: true, italic: false },
  "serif-bold-italic": { ...base, role: "text", name: "outline-serif-bold-italic", family: "serif", bold: true, italic: true },
  "text-serif": { ...base, role: "text", name: "outline-text-serif", family: "text-serif", bold: false, italic: false },
  "text-serif-italic": { ...base, role: "text", name: "outline-text-serif-italic", family: "text-serif", bold: false, italic: true },
  "house": { ...base, role: "text", name: "outline-house", family: "house", bold: false, italic: false },
  "house-italic": { ...base, role: "text", name: "outline-house-italic", family: "house", bold: false, italic: true },
  "symbol": { ...base, role: "symbol", name: "outline-symbol", family: "symbol", bold: false, italic: false },
  "maths-extra": { ...base, role: "maths", name: "outline-maths-extra", family: "maths-extra", bold: false, italic: false },
};

export function withOutlines(g: Glyphs, drawings: Drawings, pictures: Pictures, cl: AcceptedCluster, fontOf: (family: string) => number): Glyphs {
  const pic = cl.picture !== undefined && cl.picture < pictures.n ? cl.picture : -1;
  const add = cl.chars.filter((ch) => ch.c && ch.c !== RULE && (ch.drawings.length || pic >= 0));
  if (!add.length) return g;
  const n = g.n + add.length;
  const grow = <T extends Float64Array | Float32Array | Int32Array | Uint32Array | Uint16Array | Uint8Array>(a: T, per = 1): T => {
    const out = new (a.constructor as new (n: number) => T)(n * per);
    out.set(a);
    return out;
  };
  const out: Glyphs = {
    ...g, n, c: [...g.c], font: grow(g.font), size: grow(g.size), sy: grow(g.sy), bold: grow(g.bold), italic: grow(g.italic), slant: grow(g.slant), color: grow(g.color),
    dir: grow(g.dir), x: grow(g.x), y: grow(g.y), box: grow(g.box, 4), ink: grow(g.ink, 4), a0: grow(g.a0), a1: grow(g.a1), across: grow(g.across),
    seq: grow(g.seq), last: grow(g.last), raw: grow(g.raw), op: grow(g.op), ring: grow(g.ring), outline: grow(g.outline), px: grow(g.px), py: grow(g.py),
    cls: grow(g.cls), parts: new Map(g.parts ?? []), pics: new Map(g.pics ?? []), ...(g.sheared ? { sheared: grow(g.sheared) } : {}),
  };
  add.forEach((ch, j) => {
    const k = g.n + j, b = ch.box, info = OUTLINE_FONTS[ch.family] ?? OUTLINE_FONTS.symbol!;
    const size = ch.size, y = ch.c === "…" ? b[3] : ch.base;   // (on the line their ink stands on: nothing above it to place them by)
    out.c.push(ch.c);
    out.font[k] = fontOf(ch.family); out.size[k] = size; out.sy[k] = 1; out.bold[k] = info.bold ? 1 : 0; out.italic[k] = info.italic ? 1 : 0;
    const side = NO_BEARING.includes(ch.c) ? 0 : BEARING * size;   // (its box: its ink and a side bearing either side, as a font's)
    out.color[k] = 0; out.dir[k] = 0; out.x[k] = b[0] - side; out.y[k] = y;
    out.box.set([b[0] - side, y - 0.8 * size, b[2] + side, y + 0.2 * size], 4 * k);
    out.ink.set(b, 4 * k);
    out.a0[k] = b[0] - side; out.a1[k] = b[2] + side; out.across[k] = y;
    out.seq[k] = (pic >= 0 ? pictures.seq[pic] : drawings.seq[ch.drawings[0]!]) ?? 0; out.last[k] = out.seq[k]!;
    out.raw[k] = -1; out.op[k] = -1; out.ring[k] = -1; out.outline[k] = ch.drawings[0] ?? -1;
    out.px[k] = NaN; out.py[k] = NaN; out.cls[k] = cls(ch.c.codePointAt(0)!);
    if (ch.drawings.length > 1) out.parts!.set(k, ch.drawings);
    if (pic >= 0) out.pics!.set(k, pic);
  });
  return out;
}

/** an accepted cluster still where it was read: each character's box within its picture's, or its drawings', by
 *  AT_PLACE (a reading change that adds or drops an earlier drawing or picture moves the items its indices name: those
 *  would be taken as text, the real outline left a figure) */
export function atPlace(cl: AcceptedCluster, drawings: Drawings, pictures: Pictures): boolean {
  const within = (b: Box, o: Box) => b[0] >= o[0] - AT_PLACE && b[1] >= o[1] - AT_PLACE && b[2] <= o[2] + AT_PLACE && b[3] <= o[3] + AT_PLACE;
  const boxOf = (a: Float64Array, k: number): Box => [a[4 * k]!, a[4 * k + 1]!, a[4 * k + 2]!, a[4 * k + 3]!];
  if (cl.picture !== undefined) return cl.picture < pictures.n && cl.chars.every((ch) => within(ch.box, boxOf(pictures.box, cl.picture!)));
  return cl.chars.every((ch) => ch.drawings.length > 0 && ch.drawings.every((d) => d < drawings.n) && within(ch.box, ch.drawings.map((d) => boxOf(drawings.box, d))
    .reduce((u, b): Box => [Math.min(u[0], b[0]), Math.min(u[1], b[1]), Math.max(u[2], b[2]), Math.max(u[3], b[3])])));
}
export const AT_PLACE = 1.5;   // pt

export interface RuleRead { box: Box; pic: number }
export function rulesRead(cl: AcceptedCluster, pictures: Pictures): RuleRead[] {
  const pic = cl.picture !== undefined && cl.picture < pictures.n ? cl.picture : -1;
  return pic < 0 ? [] : cl.chars.filter((ch) => ch.c === RULE).map((ch) => ({ box: ch.box, pic }));
}
