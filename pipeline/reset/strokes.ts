// Labels at their strokes (docs/converter/5_assembly.md, "Labels at their strokes"): a figure's label that its strokes end
// at keeps where they meet it, set narrower or wider than printed: a structure's atom on its bonds, a scale's number at
// its tick, a label at its leader. Left at its printed left, a re-set atom narrower than its print had stood off the
// bond on its right and to the left of the bonds above and below it (revised Higher Chemistry 2015 Q8: Imprint MT's H
// 8.7 pt wide at 10 pt, the house face's 6.6).
//   atStrokes(t, letters, glyph, ends, style) -> { move, ends }: how far the label moves along its line: each stroke end
//     at one of its letters (chunks.ts' endsAt: within END_REACH em, running away from it; the nearest letter; no
//     pattern's, unpatternedEnds: a label over a hatch) kept at the same place across that letter as printed (a bond
//     from the left at its left edge, one from the right at its right, one from above or below where it meets it), the
//     mean of their moves (0 where none ends at it, or its letters do not pair with its glyphs); and each end it used,
//     with the move that would keep its own place (at) and how far it is
//   bendsOf(ends, moved, loose, em) -> { u, b: [x0, y0, x1, y1] } each: the bonds that follow their atom, each end moved along its
//     own line by what the label's move left between that end's letter and its print (moved less at): a straight
//     stroke's free end (loose: no arrowhead at it) running within 60° of level, moved at most END_REACH em and made
//     shorter by at most half its length; a stroke from above or below is left as printed. A label meets the strokes of
//     every figure in its region (reset.ts: a structure's dashes may each be a figure of their own)
// One-line labels only: a label of several lines is re-broken or not as a paragraph, its letters no longer in line.
// The bonds follow their atoms (the maintainer, 2026-10-29): an atom narrower than its print, centred between two
// bonds, had left a point's gap at each.

import { layout } from "../core/site.ts";
import type { TextIR } from "../assemble/ir.ts";
import type { Style } from "../structure/sections.ts";
import { END_REACH, endsAt, unpatternedEnds } from "../text/chunks.ts";
import type { GlyphAt } from "./overlaps.ts";

export interface UsedEnd { e: readonly number[]; dist: number; at: number }

export function atStrokes(t: TextIR, letters: readonly number[] | null, glyph: GlyphAt, ends: readonly (readonly number[])[], style: Style): { move: number; ends: UsedEnd[] } {
  const none = { move: 0, ends: [] };
  if (!letters || !t.src || t.src.lines.length !== 1 || t.rot !== undefined || !ends.length) return none;
  const chars = layout.wordsOf(t, style).flat().flatMap((w) => w.chars).filter((c) => c.c.trim());
  if (chars.length !== letters.length) return none;
  const boxes = letters.map((k) => glyph(t.printed.page, k).box);
  const letterOf = new Map<readonly number[], [number, number]>();   // (each end at a letter: the nearest it ends at, how far)
  for (const e of ends) {
    let best = -1, dist = Infinity;
    for (let i = 0; i < boxes.length; i++) {
      const d = endsAt(e, boxes[i]!, END_REACH * chars[i]!.size);
      if (d !== null && d < dist) { dist = d; best = i; }
    }
    if (best >= 0) letterOf.set(e, [best, dist]);
  }
  const used: UsedEnd[] = [];
  for (const e of unpatternedEnds([...letterOf.keys()], Math.max(...chars.map((c) => c.size)))) {
    const [i, dist] = letterOf.get(e)!, b = boxes[i]!, c = chars[i]!, f = Math.min(1, Math.max(0, (e[0]! - b[0]) / Math.max(1e-6, b[2] - b[0])));
    used.push({ e, dist, at: b[0] + f * (b[2] - b[0]) - t.src.x - (c.x0 + f * (c.x1 - c.x0)) });   // (printed, from the label's
  }                                                                                                    //  printed origin, less now)
  return { move: used.length ? used.reduce((a, u) => a + u.at, 0) / used.length : 0, ends: used };
}

export function bendsOf(ends: readonly UsedEnd[], moved: number, loose: (e: readonly number[]) => boolean, em: number): { u: UsedEnd; b: number[] }[] {
  const out: { u: UsedEnd; b: number[] }[] = [];
  for (const u of ends) {
    const [x, y, ux, uy, , , straight, length] = u.e, shift = moved - u.at;
    if (!straight || Math.abs(ux!) < LEVEL || Math.abs(shift) < STILL || Math.abs(shift) > END_REACH * em) continue;
    const t = shift / ux!;                            // (along the stroke from its end: > 0 shortens it)
    if (t > length! / 2 || !loose(u.e)) continue;
    out.push({ u, b: [x!, y!, x! + t * ux!, y! + t * uy!] });
  }
  return out;
}
const LEVEL = 0.5;                  // (a stroke within 60° of level follows its label along the line)
const STILL = 0.05;                 // pt: a bond end this close to its place stays
