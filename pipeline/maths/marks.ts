// A scheme's marks among the glyphs (docs/converter/4_formulas.md, "Constructs (`constructs.ts`)"): "(1)", "(½)": the text's,
// never a construct's part.
//   marks(glyphs, ss, size) -> Set<MG>

import { isSpace } from "../core/chars.ts";
import { SCRIPT_SIZE, SUP } from "../text/rows.ts";
import { stretchedGlyph } from "./brackets.ts";
import { byRows, startsAfter } from "./items.ts";
import { scriptShare } from "./rows.ts";
import { centreX, centreY, type MG } from "./tree.ts";

const MARK_CHARS = "0123456789½¼¾";
const EDITOR_CLEAR = 1;              // em: a mark in an editor's stretched brackets stands this far off what is before it (1.6 at least; an argument's 0.35 at most)

/** a scheme's marks among the glyphs, "(½)", "(1)", "(1½)", or a ½ stacked between brackets: set apart, never a fraction's
 *  part (old 2007 scheme Q3); a mark has no power (2023 Higher scheme Q8's "(1)⁴" over a 4), is set at the text's size (size:
 *  N5 Applications 2015 scheme Q5's "(120)²/6" in a numerator, Word's exponent as large as its base) and stands clear of what
 *  is before it (2026 Higher scheme Q8's "(−1)(½)" in a denominator; to the ink's end, an italic f's runs past its advance:
 *  2024 AH scheme Q7's f(0) = 1). A script before it is none of this, typed ("v²  (1)": N5 Physics 2023 scheme Q1), but before
 *  an editor's stretched bracket it is: such a bracket holds an argument (2021 Mechanics scheme's s_Q(3), 2016 Higher Q6's g⁻¹(7))
 *  unless it stands EDITOR_CLEAR off (N5 Physics 2017 scheme Q1's "(1)" in the object of its working) */
export function marks(glyphs: readonly MG[], ss: number, size: number): Set<MG> {
  const out = new Set<MG>(), apart = (open: MG) => {
    const editor = stretchedGlyph(open, 1), clear = (editor ? EDITOR_CLEAR : 0.3) * open.size;
    return !glyphs.some((h) => h !== open && Math.abs(h.y - open.y) < 0.5 * open.size && (editor || h.size >= scriptShare(ss) * open.size)
      && h.box[2] <= open.box[2] && open.box[0] - Math.max(h.box[2], h.ink[2]) < clear);
  };
  for (const row of byRows(glyphs) as MG[][]) {
    row.sort((a, b) => a.box[0] - b.box[0]);
    row.forEach((g, k) => {
      let j = k + 1;
      while (j < row.length && MARK_CHARS.includes(row[j]!.c)) j++;
      // its height: a mark's brackets may be squeezed, 2024 scheme Q1's
      if (g.c !== "(" || !(1 < j - k && j - k <= 4) || j >= row.length || row[j]!.c !== ")" || g.size * (g.sy ?? 1) < scriptShare(ss) * size) return;
      const run = row.slice(k, j + 1);
      // "²": Word's, N5 Applications 2015
      const close = run[run.length - 1]!, power = glyphs.some((h) => startsAfter(h, close) && ("²³".includes(h.c) || (h.size < SCRIPT_SIZE * close.size && h.y < close.y - SUP[0] * close.size)));
      if (!power && run.slice(1).every((b, i) => b.box[0] - run[i]!.box[2] <= 0.3 * run[i]!.size) && apart(g))
        for (const h of run) out.add(h);
    });
  }
  for (const open of glyphs.filter((g) => g.c === "(")) {   // (and stacked, "1" over "2" between them: old AH Physics 2010 scheme Q1)
    const close = glyphs.filter((g) => g.c === ")" && Math.abs(g.y - open.y) < 0.5 && g.box[0] > open.box[2] && g.box[0] - open.box[2] <= 1.5 * open.size)
      .sort((a, b) => a.box[0] - b.box[0])[0];
    if (!close || !apart(open)) continue;
    // set against what follows: a binomial, AH 2025 scheme Q1's (4 over 3)(1/x)
    if (glyphs.some((h) => h !== close && !isSpace(h.c) && h.box[0] >= close.box[2] - 0.5 && h.box[0] - close.box[2] < 0.3 * open.size && h.box[1] < close.box[3] && h.box[3] > close.box[1])) continue;
    const inside = glyphs.filter((g) => g !== open && g !== close && !isSpace(g.c) && open.box[2] - 0.5 <= centreX(g) && centreX(g) <= close.box[0] + 0.5
      && open.box[1] - 0.5 <= centreY(g) && centreY(g) <= open.box[3] + 0.5);
    if (inside.length >= 2 && inside.length <= 4 && inside.every((g) => MARK_CHARS.includes(g.c) && g.size < scriptShare(ss) * open.size)
        && inside.some((a) => inside.some((b) => a !== b && Math.abs(a.y - b.y) > 0.3 * open.size))) for (const h of [open, close, ...inside]) out.add(h);
  }
  return out;
}
