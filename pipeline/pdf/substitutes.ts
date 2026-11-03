// Fonts a PDF names but does not embed (docs/converter/1_reading.md, "Fonts a document does not embed"): a viewer
// draws them with fonts of its own, MuPDF with its builtins (Nimbus Sans for a sans, Nimbus Roman for a serif, Nimbus
// Mono), each glyph stretched along its line to the width the PDF gives it. What prints is then the builtin's design,
// not the named face's: Higher Mathematics' 2015 and 2016 schemes name Trebuchet MS without embedding it and print
// Helvetica, whose "C" and "3" the comparison held to Trebuchet's. (Ghostscript did the same when it re-made the old
// Biology schemes from Word without Arial: it embedded Nimbus Sans under Arial's name.) MuPDF tells no font's
// embedding, and a PDF's font dictionaries cannot be paired with the fonts it draws by name (Word writes a simple and
// a CID Trebuchet MS that MuPDF both names "TrebuchetMS"), so it is read from the trace's own outlines: a font whose
// letters are a builtin's, the same in height and in one ratio along, is drawn by it.
//   substitutes(raw) -> per font row, the builtin family drawing it ("helvetica", "times", "courier"), or null

import * as mupdf from "mupdf";
import { glyphKinds } from "./glyphkeys.ts";
import type { RawDoc } from "./trace.ts";

export type Builtin = "helvetica" | "times" | "courier";
const BUILTINS: Readonly<Record<Builtin, readonly string[]>> = {
  helvetica: ["Helvetica", "Helvetica-Bold", "Helvetica-Oblique", "Helvetica-BoldOblique"],
  times: ["Times-Roman", "Times-Bold", "Times-Italic", "Times-BoldItalic"],
  courier: ["Courier", "Courier-Bold", "Courier-Oblique", "Courier-BoldOblique"],
};
const SAMPLE = 6;                   // letters a font row is read by (all must be the builtin's)
const MIN = 2;                      // a row with fewer letters a builtin has is not read
const SAME_Y = 0.002;               // em: a builtin's outline point's height, exactly (one program)
const SAME_RATIO = 0.01;            // its points along, in one ratio (the stretch to the PDF's width) within this share
const ALONG_MIN = 0.02;             // em: points nearer the origin than this tell no ratio

const fonts = new Map<string, mupdf.Font>(), outlines = new Map<string, string | null>();   // (a worker's, kept)

/** the builtins' outlines of the characters, made once each (one writer pass for those not made yet) */
function builtinOutlines(chars: Iterable<string>): void {
  const want: { key: string; font: mupdf.Font; gid: number }[] = [];
  for (const c of chars) for (const name of Object.values(BUILTINS).flat()) {
    const key = `${name}|${c}`;
    if (outlines.has(key)) continue;
    const font = fonts.get(name) ?? fonts.set(name, new mupdf.Font(name)).get(name)!, gid = font.encodeCharacter(c);
    if (gid > 0) want.push({ key, font, gid }); else outlines.set(key, null);
  }
  if (!want.length) return;
  const got = glyphKinds(want);
  want.forEach((w, i) => outlines.set(w.key, got.outline[i]!));
}

const TOKEN = /[MLHVCQZ]|[-+]?(?:\d+\.?\d*|\.\d+)(?:[eE][-+]?\d+)?/g;
/** the same outline up to a stretch along x about the origin: the same commands, each point at the same height, its
 *  distance along in one ratio */
export function stretchOf(a: string, b: string): boolean {
  const ta = a.match(TOKEN) ?? [], tb = b.match(TOKEN) ?? [];
  if (ta.length !== tb.length) return false;
  let cmd = "", arg = 0, ratio: number | null = null;
  for (let i = 0; i < ta.length; i++) {
    const p = ta[i]!, q = tb[i]!;
    if (/[A-Z]/.test(p)) { if (p !== q) return false; cmd = p; arg = 0; continue; }
    if (/[A-Z]/.test(q)) return false;
    const x = cmd === "H" || (cmd !== "V" && arg % 2 === 0), u = Number(p), v = Number(q);
    arg++;
    if (!x) { if (Math.abs(u - v) > SAME_Y) return false; continue; }
    if (Math.abs(v) < ALONG_MIN) { if (Math.abs(u) > 2 * ALONG_MIN) return false; continue; }
    const r = u / v;
    if (ratio === null) ratio = r;
    else if (Math.abs(r - ratio) > SAME_RATIO * ratio) return false;
  }
  return true;
}

export function substitutes(raw: RawDoc): (Builtin | null)[] {
  const first = new Map<number, string>();          // (each kind's character, where a letter or digit shows it)
  for (const p of raw.pages) for (let g = 0; g < p.glyphs.n; g++) {
    const k = p.glyphs.kind[g]!;
    if (k < 0 || first.has(k) || Number.isNaN(raw.kinds.ink[4 * k]!)) continue;
    const c = String.fromCodePoint(p.glyphs.ucs[g]!);
    if (/^[A-Za-z0-9]$/.test(c)) first.set(k, c);
  }
  const sampled = new Map<number, number[]>();
  for (const k of [...first.keys()].sort((a, b) => a - b)) {
    const f = raw.kinds.font[k]!, ks = sampled.get(f) ?? sampled.set(f, []).get(f)!;
    if (ks.length < SAMPLE) ks.push(k);
  }
  builtinOutlines(new Set([...sampled.values()].flat().map((k) => first.get(k)!)));
  return Array.from({ length: raw.fonts.n }, (_, row) => {
    const ks = sampled.get(row) ?? [];
    for (const [family, names] of Object.entries(BUILTINS) as [Builtin, readonly string[]][]) {
      const read = ks.filter((k) => names.some((n) => outlines.get(`${n}|${first.get(k)}`) !== null));
      if (read.length >= MIN && read.every((k) => names.some((n) => { const o = outlines.get(`${n}|${first.get(k)}`); return !!o && stretchOf(raw.kinds.outline[k]!, o); })))
        return family;
    }
    return null;
  });
}
