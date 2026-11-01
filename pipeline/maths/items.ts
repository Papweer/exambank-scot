// A line's items as the reader goes along them (docs/converter/4_formulas.md, "Reading a region"): a glyph or a construct's
// character, level and extent, what stands against what.
//   ch, sp, lvOf, along: an item's character, whether it is a space, its level, its extent along its line
//   touch(a, b), startsAfter(g, h), num, inNumber(a, b), byRows(items); examinerMark(c, color)

import { isDigit, isSpace } from "../core/chars.ts";
import type { Family } from "../pdf/faces.ts";
import { LOOKALIKES } from "../pdf/symbols.ts";
import { isCon, type Item } from "./tree.ts";

export const TOUCH = 0.15;          // em: glyphs this close are set against each other
export const FUNCTION_ROOM = 0.3;          // em: a scripted function name stands this close before what it takes (a thin space)
export const WORDS_TOO = new Set(["min", "max"]);   // function names that are words or units in the text ("l⁻¹ min⁻¹": old Higher
                                    // Chemistry 2014 Q7): never taken in a formula's stride or with their scripts
export const STACK_TOUCH = 0.25;           // em: a base stands this close beside a stack of scripts
export const STOPS = ".,;:", BRACKETS = "()[]{}";
export const QUOTES = "“”‘";               // double quotation marks and an opening single one: the text's (a ’ may be a prime)
export const MATHS_ONLY: readonly Family[] = ["word-maths", "maths-extra", "greek", "mathtype"];   // a glyph in these is maths even upright

export const ch = (t: Item) => (isCon(t) ? "￼" : t.c);
export const sp = (t: Item) => !isCon(t) && isSpace(t.c);
export const lvOf = (t: Item) => (isCon(t) ? 0 : t.lv);
export const along = (t: Item): [number, number] => (isCon(t) ? [t.box[0], t.box[2]] : [t.a0, t.a1]);
export const touch = (a: Item, b: Item) => along(b)[0] - along(a)[1] <= TOUCH * Math.max(a.size, b.size);
export const num = (t: Item) => !isCon(t) && (isDigit(t.c) || ".·∙".includes(t.c));
export const inNumber = (a: Item, b: Item) => num(a) && num(b) && lvOf(a) === lvOf(b) && along(b)[0] - along(a)[1] < 0.1 * b.size;

/** g starts where a script of h does: at h's right edge, from 0.2 em back to 0.3 em on (h's em) */
export const startsAfter = (g: Item, h: Item) => h.box[2] - 0.2 * h.size <= g.box[0] && g.box[0] <= h.box[2] + 0.3 * h.size;

/** an examiner's mark on a response, no formula's part wherever it falls: a tick or a cross (over a matrix's bracket, old
 *  Higher 2010 scheme Q21), a wavy line of slashes or tildes in colour (under a denominator, 2017 Higher scheme Q9; 2015's) */
export const examinerMark = (c: string, color: number | undefined) => "✓✗".includes(LOOKALIKES[c] ?? c) || (!!color && "/\\~".includes(c));

/** v added to the list m holds under k */
export const pushTo = <K, V>(m: Map<K, V[]>, k: K, v: V): void => { const l = m.get(k); if (l) l.push(v); else m.set(k, [v]); };

/** items by their baselines (within a twentieth of a point: one row), rows top down */
export function byRows<T extends Item>(items: readonly T[]): T[][] {
  const sorted = [...items].sort((a, b) => a.y - b.y), out: T[][] = [];
  for (const t of sorted) { const last = out[out.length - 1]; if (last && t.y - last[0]!.y < 0.05) last.push(t); else out.push([t]); }
  return out;
}
