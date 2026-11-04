// The printed faces' designs against the site's (docs/converter/6_checks.md, "Words"): each printed letter's face, and
// whether a letter printed in it is drawn in its own design. The comparison judges a re-set line's place along its line
// only where the frame keeps its sizes and the line is in its printed design; re-setting moves what follows a line
// (reset.ts' alongLines) only where it is not, so the two never pull a line two ways.
//   faceCode(font) -> a printed letter's face: "1" the house face, "b" its Black, "m" Trebuchet MS, "t" Times New
//     Roman, "c" Courier New, "y" Symbol, "d" a dingbat face, "0" another (a face not embedded, drawn by a builtin of
//     another design, among them)
//   sameDesign(code, c, f) -> a letter printed in the face code codes, drawn as c in the site's face f, in its design
//   heldAlong(t, lh) -> a text whose lines are held to their printed places along (the comparison's along): untracked,
//     nothing drawn in sqa-scheme (spacedAsSet), SAME_SHARE of its letters in their printed design
//   spacedAsSet(face) -> a drawn face whose lines keep their letters' printed widths but not their printed spacing
//   SOURCES_FILE: where each of sqa-font's glyphs was traced from (tools/sqa_font.py)
//   KEEPS, SAME_SHARE: a frame's scale and a line's share of letters in their design for its places to be held
//   SET_WITH: how far after a line's end a thing was set with it, for the re-set and the comparison alike

import path from "node:path";
import { readJson } from "../core/json.ts";
import { ROOT } from "../core/root.ts";
import { isSelector } from "../core/chars.ts";
import { face } from "../core/site.ts";
import { isBlack, isCourierNew, isHouse, isTimesNewRoman, isTrebuchetMS } from "../pdf/faces.ts";
import type { FontInfo } from "../pdf/page.ts";
import type { Run } from "../structure/runs.ts";

export const SAME_SHARE = 0.8;      // a re-set line's letters drawn in the designs they printed in: its places along compared
export const KEEPS = 0.02;          // a re-set frame set at a scale this close to 1 keeps its printed sizes: its lines' starts held
export const SET_WITH = 1.0;        // em: a thing printed this close after the end of a text's line was set with it (a space or
                                    // two: an equation's arrow, its own text); further off it stood at a tab or in a column

/** a printed letter's face for the comparison (lh): "1" the house face, "b" its Black, "m" Trebuchet MS (sqa-font's
 *  design), "t" Times New Roman (sqa-serif's), "c" Courier New (sqa-code's; the base-14 Times and Courier, which a viewer
 *  fills with its own, the heavier Courier, are other faces), "y" Symbol, "d" a dingbat face, "0" another face. A
 *  face the document does not embed prints in the builtin that draws it: another face, but where that builtin is its
 *  clone (Times New Roman in Times, Courier New in Courier); Higher Mathematics 2015-16's Trebuchet MS prints Helvetica */
export function faceCode(f: FontInfo): string {
  if (f.substitute && !(f.substitute === "times" && isTimesNewRoman(f.name)) && !(f.substitute === "courier" && isCourierNew(f.name))) return "0";
  if (isHouse(f)) return isBlack(f.name) ? "b" : "1";
  if (isTrebuchetMS(f)) return "m";
  if (isTimesNewRoman(f.name)) return "t";
  if (isCourierNew(f.name)) return "c";
  if (f.family === "symbol") return "y";
  return f.family.startsWith("wingdings") || f.family === "zapf-dingbats" ? "d" : "0";
}

/** where each of sqa-font's glyphs was traced from, per style (tools/sqa_font.py): a letter printed in a face is drawn
 *  in its own design where the glyph came from that face (Trebuchet MS's traced letters stand for Trebuchet 2010's
 *  too, its redrawing, and the dashes made on 2010's; Symbol's signs for Symbol's) */
export const SOURCES_FILE = path.join(ROOT, "shared", "fonts", "sqa-font-sources.json");
const SOURCES = readJson<{ styles: Record<string, Record<string, string>> }>(SOURCES_FILE).styles;
const OF_FACE: Record<string, readonly string[]> = { "1": ["2010", "ms", "made", "derived"], m: ["2010", "ms", "derived"], y: ["symbol"],
  d: ["dingbats", "wingdings", "wingdings2", "mtextra", "arial"] };
const drawnDesign = (f: string) => (f.startsWith("Code") ? "code" : f.startsWith("Serif") ? "serif" : "font");
/** a drawn face's style, its family's prefix off: sqa-scheme draws sqa-font's glyphs on Trebuchet MS's widths, so
 *  "SchemeBold" is traced from where "Bold" is (: looked up whole, a scheme's letters were another design) */
const styleOf = (f: string) => f.replace(/^(Code|Serif|Scheme)/, "");
/** a letter printed in the face lh codes drawn in its design: Times in sqa-serif, Courier in sqa-code, the house face,
 *  Trebuchet MS, Symbol and the dingbats in sqa-font or sqa-scheme where its glyph is traced from that face (a sign's
 *  variant, "×" and its selector, by its own source) */
export function sameDesign(code: string, c: string, f: string): boolean {
  const d = drawnDesign(f);
  if (code === "t") return d === "serif";
  if (code === "c") return d === "code";
  return d === "font" && (OF_FACE[code]?.includes(SOURCES[styleOf(f)]?.[c] ?? "") ?? false);
}

/** a drawn face whose lines are not judged along: sqa-scheme draws Trebuchet MS on its printed advances, but a re-set
 *  line's spaces as the fit sets them, not as Word stretched them, and some documents print other advances. Measured
 *  2026-11-04 (B step 4): judged along like the rest, N5 and Higher Mathematics and Higher History's misses
 *  of 2 pt or more went about 60 to 1,400, and their histogram from 0.25 pt up has no gap to set POS_ALONG in: words
 *  2.5 pt apart word by word across a justified line (N5 Mathematics 2014 P1 Q6), 904 in Higher History 2015's scheme
 *  alone (group O and P's fit and justification), and Higher Physics 2015's letters about 1.5% narrower
 *  than the face's */
export const spacedAsSet = (f: string): boolean => f.startsWith("Scheme");

/** a text whose lines the comparison holds to their printed places along: not tracked, no letter drawn in a face spaced
 *  as set, SAME_SHARE of its letters (lh: their face codes, printedLetters' order) drawn in their printed design */
export function heldAlong(t: { paras: readonly { track?: number; runs: readonly Run[] }[] }, lh: string): boolean {
  if (t.paras.some((p) => p.track || p.runs.some((r) => r.track || (/\S/.test(r.s ?? "") && spacedAsSet(face(r)))))) return false;   // (letters
                                                      //  drawn so: spaces between other faces' are no line spaced as set)
  let n = 0, same = 0;
  for (const p of t.paras) for (const r of p.runs) for (const c of [...(r.s ?? "")]) {
    if (!c.trim() || isSelector(c)) continue;
    if (n < lh.length && sameDesign(lh[n]!, c, face(r))) same++;
    n++;
  }
  return n > 0 && same >= SAME_SHARE * n;
}
