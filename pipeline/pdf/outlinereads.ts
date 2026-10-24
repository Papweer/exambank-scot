// Outline characters for review (stage1-pdf 5.11; the user, 2026-10-24): each document's clusters of character-like
// shapes read against the references (outlines.ts), kept in the course's cache, and listed on the review page (its
// Outlines tab) beside their print for the user to accept, correct or leave; what is accepted is kept in
// courses/<course>/outlines.json, and the page model takes it as glyphs (page.ts), each on the drawings it was read
// from, so its formula is read as any other.
//   documentOutlines(doc) -> ReadCluster[]: its pages' clusters, each character's reading (kept by the trace's key and
//     this code: the references are the document's own glyphs, the project's fonts and the installed copies)
//   acceptedOutlines(course) -> Accepted: courses/<course>/outlines.json ({} where none)
//   outlineKey(page, box) -> "<page>:<x0>,<y0>,<x1>,<y1>", a cluster's place to the point
//   outlineFamily(c, reading) -> the face a character read from an outline is set in, by what it is: a Latin or Greek
//     letter MathType's italic (upright where its reading was), a digit upright, a sign Symbol's (ℝ ℤ ℚ ℕ ℂ MT Extra's)
//   OUTLINE_FONTS: the faces they are set in, a document's fonts after its own (page.ts)
//   withOutlines(glyphs, drawings, cluster, font) -> the page's glyphs with an accepted cluster's characters after them,
//     each on its drawings (outline: its first; parts: all of them, which its claim takes)

import fs from "node:fs";
import path from "node:path";
import type { Course, SourceName } from "../core/course.ts";
import type { Box } from "../core/geom.ts";
import { referenceFonts } from "../core/fonts.ts";
import { readJsonOr, writeAtomic } from "../core/json.ts";
import { ROOT } from "../core/root.ts";
import { moduleStamp, stamp } from "../core/stamp.ts";
import { docReferences, fontReferences, outlineClusters, readCluster, type Reference } from "./outlines.ts";
import { cls } from "../core/chars.ts";
import type { DocModel, FontInfo, Glyphs } from "./page.ts";
import type { Drawings } from "./paths.ts";
import { rawKey } from "./raw.ts";

export interface ReadChar { c: string | null; rival: string | null; score: number; family: string | null; box: Box; drawings: number[]; size: number; base: number }   // (size,
                                    // base: by its reference's shape, a script's its own; else its cluster's)
export interface ReadCluster { page: number; box: Box; em: number; baseline: number; chars: ReadChar[] }
export interface AcceptedChar { c: string; family: string; box: Box; drawings: number[]; size?: number; base?: number }   // (size, base: its
                                    // own where its reading gave them: a script's)
export interface AcceptedCluster { em: number; baseline: number; chars: AcceptedChar[]; when?: string }
export type Accepted = Record<string, Record<string, AcceptedCluster>>;   // source -> outlineKey -> what the user accepted

const CODE = moduleStamp(import.meta.url);
const r1 = (v: number) => Math.round(v * 10) / 10;
const r1box = (b: ArrayLike<number>): Box => [r1(b[0]!), r1(b[1]!), r1(b[2]!), r1(b[3]!)];
export const outlineKey = (page: number, box: Box): string => `${page}:${box.map((v) => Math.round(v)).join(",")}`;

let refs: Reference[] | null = null;
/** the project's and the installed fonts' references, made once (core/fonts.ts checks the installed copies) */
function projectReferences(): Reference[] {
  if (refs) return refs;
  const installed = referenceFonts(), fontsDir = path.join(ROOT, "site", "fonts");
  return (refs = [
    ...[["times.ttf", "serif"], ["timesi.ttf", "serif-italic"], ["timesbd.ttf", "serif-bold"], ["timesbi.ttf", "serif-bold-italic"]].flatMap(([f, fam]) => fontReferences(installed[f!]!, fam!)),
    ...fontReferences(installed["symbol.ttf"]!, "symbol", "symbol"), ...fontReferences(installed["mtextra.ttf"]!, "maths-extra", "maths-extra"),
    ...["sqa-serif-Regular", "sqa-serif-Italic", "sqa-font-Regular", "sqa-font-Italic"].flatMap((f) => fontReferences(path.join(fontsDir, `${f}.ttf`), f))]);
}

export function documentOutlines(doc: DocModel): ReadCluster[] {
  const course = doc.course, file = path.join(course.path.cache, "outlines", `${doc.source}.json`);
  const now = stamp(rawKey(course.pdf(doc.source)), CODE);
  const kept = readJsonOr<{ stamp: string; clusters: ReadCluster[] } | null>(file, null);
  if (kept?.stamp === now) return kept.clusters;
  const out: ReadCluster[] = [];
  let all: Reference[] | null = null;
  for (let p = 0; p < doc.pages; p++) {
    const pg = doc.page(p), clusters = outlineClusters(pg);
    if (!clusters.length) continue;
    all ??= [...docReferences(doc), ...projectReferences()];
    for (const cl of clusters) {
      const found = readCluster(pg, cl, all);
      out.push({ page: p, box: r1box(cl.box), em: r1(cl.em), baseline: r1(cl.baseline),
        chars: found.map((f) => {
          const sh = f.ref?.shape, size = sh && sh.height > 0 ? (f.box[3] - f.box[1]) / sh.height : cl.em;
          return { c: f.c, rival: f.rival, score: Math.round(f.score * 100) / 100, family: f.ref?.family ?? null, box: r1box(f.box), drawings: f.drawings,
            size: r1(f.c && sh ? size : cl.em), base: r1(f.c && sh ? f.box[3] + sh.bottom * size : cl.baseline) };
        }) });
    }
  }
  writeAtomic(file, JSON.stringify({ stamp: now, clusters: out }));
  return out;
}

export const acceptedFile = (course: Course): string => path.join(course.dir, "outlines.json");
export function acceptedOutlines(course: Course): Accepted {
  return readJsonOr<Accepted>(acceptedFile(course), {});
}

/** a cluster's reading accepted with the characters the user gave (one per shape, "" a shape that is none) */
export function accept(cl: ReadCluster, chars: readonly string[]): AcceptedCluster {
  return { em: cl.em, baseline: cl.baseline, chars: cl.chars.flatMap((r, i) => {
    const c = (chars[i] ?? r.c ?? "").trim();
    if (!c) return [];
    const own = r.c === c;
    return [{ c, family: outlineFamily(c, r), box: r.box, drawings: r.drawings, ...(own ? { size: r.size, base: r.base } : {}) }];
  }) };
}

/** the accepted readings written back, sorted (the review server's: its one writer) */
export function writeAccepted(course: Course, accepted: Accepted): void {
  const sorted = Object.fromEntries(Object.keys(accepted).sort().map((s) => [s, Object.fromEntries(Object.keys(accepted[s]!).sort().map((k) => [k, accepted[s]![k]!]))]));
  for (const [s, v] of Object.entries(sorted)) if (!Object.keys(v).length) delete sorted[s];
  writeAtomic(acceptedFile(course), JSON.stringify(sorted, null, 1) + "\n");
}

const LATIN_GREEK = /^[A-Za-zΑ-ω]$/u, DIGIT = /^\d$/;
export function outlineFamily(c: string, reading: ReadChar | null): string {
  const fam = reading?.c === c ? reading.family ?? "" : "";
  if (LATIN_GREEK.test(c)) return /italic/i.test(fam) || !fam ? "serif-italic" : "serif";   // (a letter: MathType's italic, unless read upright)
  if (DIGIT.test(c)) return "serif";
  return DOUBLE_STRUCK.includes(c) || fam === "maths-extra" ? "maths-extra" : "symbol";      // (a sign: a formula's, never text)
}
const DOUBLE_STRUCK = "ℝℤℚℕℂ";
export const BEARING = 0.05;        // em: a side bearing an outline character's box takes either side of its ink (Times New
                                    // Roman's italic and Symbol's run 0.02-0.08): its gaps then read as a font's

const base: Omit<FontInfo, "name" | "family" | "role" | "bold" | "italic"> = { encoding: null, mono: false, asc: 0.8 };
/** the faces an outline character is set in, by outlineFamily's names: a document's fonts after its own */
export const OUTLINE_FONTS: Readonly<Record<string, FontInfo>> = {
  "serif": { ...base, role: "text", name: "outline-serif", family: "serif", bold: false, italic: false },
  "serif-italic": { ...base, role: "text", name: "outline-serif-italic", family: "serif", bold: false, italic: true },
  "serif-bold": { ...base, role: "text", name: "outline-serif-bold", family: "serif", bold: true, italic: false },
  "serif-bold-italic": { ...base, role: "text", name: "outline-serif-bold-italic", family: "serif", bold: true, italic: true },
  "house": { ...base, role: "text", name: "outline-house", family: "house", bold: false, italic: false },
  "house-italic": { ...base, role: "text", name: "outline-house-italic", family: "house", bold: false, italic: true },
  "symbol": { ...base, role: "symbol", name: "outline-symbol", family: "symbol", bold: false, italic: false },
  "maths-extra": { ...base, role: "maths", name: "outline-maths-extra", family: "maths-extra", bold: false, italic: false },
};

export function withOutlines(g: Glyphs, drawings: Drawings, cl: AcceptedCluster, fontOf: (family: string) => number): Glyphs {
  const add = cl.chars.filter((ch) => ch.c && ch.drawings.length);
  if (!add.length) return g;
  const n = g.n + add.length;
  const grow = <T extends Float64Array | Float32Array | Int32Array | Uint32Array | Uint16Array | Uint8Array>(a: T, per = 1): T => {
    const out = new (a.constructor as new (n: number) => T)(n * per);
    out.set(a);
    return out;
  };
  const out: Glyphs = {
    ...g, n, c: [...g.c], font: grow(g.font), size: grow(g.size), sy: grow(g.sy), bold: grow(g.bold), italic: grow(g.italic), color: grow(g.color),
    dir: grow(g.dir), x: grow(g.x), y: grow(g.y), box: grow(g.box, 4), ink: grow(g.ink, 4), a0: grow(g.a0), a1: grow(g.a1), across: grow(g.across),
    seq: grow(g.seq), last: grow(g.last), raw: grow(g.raw), op: grow(g.op), ring: grow(g.ring), outline: grow(g.outline), px: grow(g.px), py: grow(g.py),
    cls: grow(g.cls), parts: new Map(g.parts ?? []),
  };
  add.forEach((ch, j) => {
    const k = g.n + j, b = ch.box, info = OUTLINE_FONTS[ch.family] ?? OUTLINE_FONTS.symbol!;
    const size = ch.size ?? cl.em, y = ch.base ?? cl.baseline;
    out.c.push(ch.c);
    out.font[k] = fontOf(ch.family); out.size[k] = size; out.sy[k] = 1; out.bold[k] = info.bold ? 1 : 0; out.italic[k] = info.italic ? 1 : 0;
    out.color[k] = 0; out.dir[k] = 0; out.x[k] = b[0] - BEARING * size; out.y[k] = y;
    const side = BEARING * size;                      // (its box: its ink and a side bearing either side, as a font's)
    out.box.set([b[0] - side, y - 0.8 * size, b[2] + side, y + 0.2 * size], 4 * k);
    out.ink.set(b, 4 * k);
    out.a0[k] = b[0] - side; out.a1[k] = b[2] + side; out.across[k] = y;
    out.seq[k] = drawings.seq[ch.drawings[0]!] ?? 0; out.last[k] = out.seq[k]!;
    out.raw[k] = -1; out.op[k] = -1; out.ring[k] = -1; out.outline[k] = ch.drawings[0]!;
    out.px[k] = NaN; out.py[k] = NaN; out.cls[k] = cls(ch.c.codePointAt(0)!);
    if (ch.drawings.length > 1) out.parts!.set(k, ch.drawings);
  });
  return out;
}

export type { SourceName };
