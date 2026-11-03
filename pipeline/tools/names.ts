// The naming tool (docs/converter/1_reading.md, "The naming tool"): characters proposed for a course's glyphs no text
// layer, hand name or vote names, by their shapes against every glyph the papers do name. The references are the
// outlines embedded in the courses' own papers and schemes (and the shared voters), named by the votes, and the
// project's own fonts: never an installed copy of the papers' fonts.
//   node pipeline/tools/names.ts --course C [--frozen] [--sheet out.svg] [--write]
//   --frozen  the check: glyph_keys.json's frozen names of the course's glyphs, hidden, proposed again and compared
//   --write   the proposals into glyph_keys.json's "keys", each with its note, for review in git
// A match needs SHAPE_MIN overlap (shared ink over all ink of the 24 × 24 bitmaps) and a SHAPE_LEAD lead over the next
// character, aspect ratios within 1.25, and bottom and height within PLACE em; characters drawn alike (P and Greek Rho)
// are one shape, the plainest taken, and a capital and a small letter drawn alike are written as the pair, for the case
// reading.

import fs from "node:fs";
import path from "node:path";
import { parseArgs } from "node:util";
import * as mupdf from "mupdf";
import { ROOT } from "../core/root.ts";
import { glyphKinds } from "../pdf/glyphkeys.ts";
import { allCourses, loadCourse } from "../core/course.ts";
import { readJson, writeAtomic } from "../core/json.ts";
import { courseVotes, GLYPH_KEYS, buildNames, voted, textName, type GlyphKeys } from "../pdf/names.ts";
import { rawDoc } from "../pdf/raw.ts";
import { iou as overlap, shapeOf, type Shape } from "../pdf/outlines.ts";

export const SHAPE_MIN = 0.85, SHAPE_LEAD = 0.05, SAME_SHAPE = 0.95, PLACE = 0.08;

const { values } = parseArgs({ options: { course: { type: "string" }, frozen: { type: "boolean" }, sheet: { type: "string" }, write: { type: "boolean" } } });
if (!values.course) { process.stderr.write("usage: names.ts --course C [--frozen] [--sheet out.svg] [--write]\n"); process.exit(2); }
const course = loadCourse(values.course);
const hex = (k: bigint) => k.toString(16).padStart(16, "0");
const keys = readJson<GlyphKeys>(GLYPH_KEYS);

interface Ref { key: string; c: string; shape: Shape; d: string; words: Uint32Array }
const pack = (bits: Uint8Array) => { const w = new Uint32Array(Math.ceil(bits.length / 32)); bits.forEach((b, i) => { if (b) w[i >> 5]! |= 1 << (i & 31); }); return w; };
const pop = (x: number) => { x -= (x >>> 1) & 0x55555555; x = (x & 0x33333333) + ((x >>> 2) & 0x33333333); return (((x + (x >>> 4)) & 0x0f0f0f0f) * 0x01010101) >>> 24; };
const iou = (a: Uint32Array, b: Uint32Array) => { let and = 0, or = 0; for (let i = 0; i < a.length; i++) { and += pop(a[i]! & b[i]!); or += pop(a[i]! | b[i]!); } return or ? and / or : 0; };

// the references: every course's named outlines, one a key
const refs = new Map<string, Ref>(), hidden = new Set(values.frozen ? Object.keys(keys.frozen) : []);
for (const id of allCourses()) {
  const c = loadCourse(id), votes = courseVotes(c);
  for (const src of c.sources()) {
    if (src.endsWith("_supp")) continue;
    const raw = rawDoc(c, src);
    for (let k = 0; k < raw.kinds.n; k++) {
      const key = hex(raw.kinds.key[k]!);
      if (refs.has(key) || hidden.has(key) || Number.isNaN(raw.kinds.ink[4 * k]!) || raw.kinds.gid[k] === 0) continue;   // (nor a
                                                    // font's .notdef, a box: MT Extra's named "≃" by another box)
      const ch = keys.keys[key]?.c ?? voted(votes, raw.kinds.key[k]!);
      if (!ch || [...ch].length !== 1 || !ch.trim()) continue;
      const shape = shapeOf(raw.kinds.outline[k]!);
      if (shape) refs.set(key, { key, c: ch, shape, d: raw.kinds.outline[k]!, words: pack(shape.bits) });
    }
  }
}

// and the project's own fonts (traced from the papers' designs: sqa-serif, sqa-font, sqa-code), their Latin, Greek and
// symbols
for (const f of ["sqa-serif-Regular", "sqa-serif-Italic", "sqa-serif-Bold", "sqa-font-Regular", "sqa-font-Italic", "sqa-font-Bold", "sqa-code-Regular"]) {
  const font = new mupdf.Font(f, fs.readFileSync(path.join(ROOT, "site", "fonts", `${f}.ttf`))), chars: string[] = [];
  for (let cp = 0x21; cp < 0x2300; cp++) if ((cp < 0x250 || (0x370 <= cp && cp < 0x400) || cp >= 0x2000) && /[\p{L}\p{N}\p{S}\p{P}]/u.test(String.fromCodePoint(cp)) && font.encodeCharacter(cp) > 0) chars.push(String.fromCodePoint(cp));
  const kinds = glyphKinds(chars.map((c) => ({ font, gid: font.encodeCharacter(c.codePointAt(0)!) })));
  chars.forEach((c, i) => {
    const shape = shapeOf(kinds.outline[i]!);
    if (shape) refs.set(`${f}:${c}`, { key: `${f}:${c}`, c, shape, d: kinds.outline[i]!, words: pack(shape.bits) });
  });
}

// the targets: the course's glyphs no name reaches (or, --frozen, those its frozen names named)
const names = buildNames(course), targets = new Map<string, { d: string; shape: Shape; where: string; frozen?: string }>();
for (const src of course.sources()) {
  if (src.endsWith("_supp")) continue;
  const raw = rawDoc(course, src);
  raw.pages.forEach((page, p) => {
    for (let g = 0; g < page.glyphs.n; g++) {
      const kind = page.glyphs.kind[g]!;
      if (kind < 0 || Number.isNaN(raw.kinds.ink[4 * kind]!) || raw.kinds.gid[kind] === 0) continue;
      const key = hex(raw.kinds.key[kind]!);
      if (targets.has(key)) continue;
      const frozen = keys.frozen[key]?.c;
      const want = values.frozen ? frozen !== undefined : textName(raw, page, g) === null && names.lookup(raw.kinds.key[kind]!, "") === null;
      if (!want) continue;
      const shape = shapeOf(raw.kinds.outline[kind]!);
      if (shape) targets.set(key, { d: raw.kinds.outline[kind]!, shape, where: `${src}:${p}`, ...(frozen ? { frozen } : {}) });
    }
  });
}

const plain = (c: string) => { const o = c.codePointAt(0)!; return (o < 0x80 ? 0 : 0x370 <= o && o < 0x400 ? 1 : 2) * 0x110000 + o; };
const proposals: { key: string; c: string; score: number; where: string; frozen?: string; ref: Ref }[] = [];
let unmatched = 0;
for (const [key, t] of targets) {
  const tw = pack(t.shape.bits), best = new Map<string, { score: number; ref: Ref }>();
  for (const r of refs.values()) {
    if (Math.abs(r.shape.bottom - t.shape.bottom) > PLACE || Math.abs(r.shape.height - t.shape.height) > PLACE) continue;
    if (Math.max(r.shape.aspect, t.shape.aspect) / Math.max(Math.min(r.shape.aspect, t.shape.aspect), 1e-6) > 1.25) continue;
    const s = iou(tw, r.words);
    if (s > (best.get(r.c)?.score ?? 0)) best.set(r.c, { score: s, ref: r });
  }
  const ranked = [...best].sort((a, b) => b[1].score - a[1].score);
  if (!ranked.length) { unmatched++; continue; }
  const [, top] = ranked[0]!;
  const same = ranked.filter(([, v]) => top.score - v.score < SHAPE_LEAD && overlap(v.ref.shape, top.ref.shape) >= SAME_SHAPE).map(([c]) => c);
  const rival = ranked.find(([c]) => !same.includes(c))?.[1].score ?? 0;
  if (top.score < SHAPE_MIN || top.score - rival < SHAPE_LEAD) { unmatched++; continue; }
  const upper = same.filter((c) => c !== c.toLowerCase()), lower = same.filter((c) => c !== c.toUpperCase());
  const c = upper.length && lower.length ? [upper, lower].map((xs) => xs.sort((a, b) => plain(a) - plain(b))[0]).join("") : same.sort((a, b) => plain(a) - plain(b))[0]!;
  proposals.push({ key, c, score: top.score, where: t.where, ...(t.frozen ? { frozen: t.frozen } : {}), ref: top.ref });
}

console.log(`${course.id}: ${refs.size} named outlines as references; ${targets.size} glyphs to name, ${proposals.length} proposed, ${unmatched} not`);
if (values.frozen) {
  const same = proposals.filter((p) => p.c === p.frozen || (p.c.length === 2 && p.c.includes(p.frozen!))).length;
  console.log(`frozen names proposed again: ${same} of ${targets.size} the same (${((100 * same) / Math.max(1, targets.size)).toFixed(1)}%), ${proposals.length - same} otherwise:`);
  for (const p of proposals) if (!(p.c === p.frozen || (p.c.length === 2 && p.c.includes(p.frozen!)))) console.log(`  ${p.key} ${p.where}: ${JSON.stringify(p.c)}, frozen ${JSON.stringify(p.frozen)} (${p.score.toFixed(2)})`);
} else for (const p of proposals) console.log(`  ${p.key} ${p.where}: ${JSON.stringify(p.c)} (${p.score.toFixed(2)}, from ${p.ref.key})`);

if (values.sheet) {   // (each proposal: the glyph grey, the reference matched red over it, both in em, y up)
  const cell = 60, cols = 10, rows = Math.ceil(proposals.length / cols);
  const parts = proposals.map((p, i) => {
    const x = (i % cols) * cell, y = Math.floor(i / cols) * (cell + 14), tx = `translate(${x + 10} ${y + 45}) scale(36 -36)`;
    return `<path d="${targets.get(p.key)!.d}" fill="#ccc" transform="${tx}"/><path d="${p.ref.d}" fill="none" stroke="red" stroke-width="0.02" transform="${tx}"/>`
      + `<text x="${x + 4}" y="${y + cell + 8}" font-size="9">${p.c.replace(/[<&]/g, "")} ${p.score.toFixed(2)}${p.frozen && p.frozen !== p.c ? ` (${p.frozen})` : ""}</text>`;
  });
  fs.writeFileSync(values.sheet, `<svg xmlns="http://www.w3.org/2000/svg" width="${cols * cell}" height="${rows * (cell + 14)}"><rect width="100%" height="100%" fill="white"/>${parts.join("")}</svg>`);
}

if (values.write && !values.frozen && proposals.length) {
  const file = readJson<GlyphKeys>(GLYPH_KEYS);
  for (const p of proposals) file.keys[p.key] = { c: p.c, note: `proposed by the naming tool from ${p.ref.key} (${p.score.toFixed(2)}): ${p.where}` } as never;
  writeAtomic(GLYPH_KEYS, JSON.stringify(file, null, 1) + "\n");
  console.log(`${proposals.length} proposals written to ${GLYPH_KEYS}`);
}
