// What the text step needs of a document (docs/converter/3_structure.md, "Text"), apart from the claim steps so that the
// re-set and the checks can read a style without the reader.
//   styleOf(m) -> its text style, as the layout model reads it
//   textContext(m, fonts, dirs, options, mcq, foreign?) -> its style, spaces, code faces and kerning

import { hasChar, metrics } from "../core/site.ts";
import { bodySize, type DocMeasures } from "../measures/document.ts";
import { DOC_PAIRS, docKern } from "./runs.ts";
import type { Style, TextCtx } from "./sections.ts";

const SPECIAL = { "\u2006": 1 / 6, "\u2009": 1 / 8, "\u200a": 1 / 24 }, WIDE = { "\u2002": 1 / 2, "\u2003": 1 };

/** a document's text style, as the layout model reads it (its measured size, leading, paragraph step, scripts) */
export function styleOf(m: DocMeasures): Style {
  const tp = m.text;
  return { size: bodySize(m), lf: tp.lf, ps: tp.ps, steps: tp.steps, sup: { size: tp.sup.size ?? 0.67, up: tp.sup.up ?? 0.4 }, sub: { size: tp.sub.size ?? 0.67, down: tp.sub.down ?? 0.25 }, space: tp.space };
}

/** a house-face document's kerning, decided once where it is printed unkerned throughout (DOC_PAIRS of the pairs
 *  sqa-font kerns strongly at least, DOC_PLAIN of them kerned or fewer: a scheme set in Word, N5 Geography 2025's),
 *  else null: an InDesign paper's per paragraph */
function houseKern(k: { plain: number; kerned: number }): "unkerned" | null {
  return k.plain + k.kerned >= DOC_PAIRS && docKern(k) === "unkerned" ? "unkerned" : null;
}

/** what the text step needs of its document: the style, its spaces, its code faces, its kerning (a re-set document's,
 *  decided once; an InDesign house paper's per paragraph, unless printed unkerned throughout), the faces the course draws
 *  (`foreign`, per font) */
export function textContext(m: DocMeasures, fonts: TextCtx["fonts"], dirs: readonly number[], options: string, mcq: boolean, foreign?: readonly boolean[]) {
  const tp = m.text, size = bodySize(m), reg = metrics("Regular");
  const have = (want: Record<string, number>) => { const out: Record<string, number> = {}; for (const [c, nominal] of Object.entries(want)) if (c in reg.adv && Math.abs(reg.adv[c]! / reg.upem - nominal) < 0.01) out[c] = reg.adv[c]! / reg.upem; return Object.keys(out).length ? out : null; };
  const style = styleOf(m);
  return { run: { size, space: tp.space, sup: style.sup.size, sub: style.sub.size, spaces: have(SPECIAL), wide: have(WIDE), house: m.profile.body.family === "house", serifBody: m.profile.body.family === "serif",
    docKern: m.profile.body.family === "house" ? houseKern(tp.kerning) : docKern(tp.kerning),
    code: m.profile.code, codeSize: m.profile.codeSize, fonts, hasChar, ...(foreign ? { foreign } : {}) }, widest: tp.widest, space: tp.space, vrules: [], options, mcq, fonts, style, dirs };
}
