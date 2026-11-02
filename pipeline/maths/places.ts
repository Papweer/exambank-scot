// Glyph by glyph, a formula's reading against MathJax's drawing of it
// (docs/converter/4_formulas.md, "Checking formulas"). The printer says where each printed glyph
// goes in the structure (expect: its place, its printed x, its height over the baseline and its share of the formula's
// size); MathJax's walk says where it put each glyph (maths/mathjax.ts).
// Paired by place and order:
//   byPlace(items, size) -> each place's glyphs in order along
//   places(expect, t, size, num) -> Places: the characters each place holds on both sides (a reading MathJax sets
//     otherwise: a script on the wrong base, a part in the wrong place, a glyph missing or extra), and for the pairs,
//     how far each stands from where printed: across (its x from the formula's first glyph, against the printed),
//     up (its height within its place, after the place's own shift: MathType stacks a fraction taller than TeX), and
//     its size (its share of the formula's size, printed over drawn; a drawn digit's within the numbers' share)
//   offLine(expect, t, size, ph) -> how far under where MathJax sets it the whole formula printed, pt (0: it did not)
// Pieces of a tall bracket count as one bracket, a prime and a degree sign on the baseline wherever set (MathJax
// raises them; its ″ and ‴ as their primes), a bold letter as the letter.

import { median } from "../core/stats.ts";
import { BRACKET_OF } from "../pdf/symbols.ts";
import { BIG_OPS } from "../text/rows.ts";
import { canon } from "./canon.ts";
import type { Typeset } from "./mathjax.ts";
import type { Expect } from "./tree.ts";

const PIECE: Readonly<Record<string, string>> = { ...Object.fromEntries(Object.entries(BRACKET_OF).map(([c, b]) => [c, b ?? "{"])),   // (⎪ a brace's)
  "∘": "°", "⎷": "√", "⌠": "∫", "⎮": "", "⌡": "", "⃗": "→", "⎯": "", "¯": "", "‾": "", "ˉ": "", "―": "", "⁡": "", "⁢": "",
  // combining marks as MathType's accents; MathJax's hat
  "\u0305": "", "\u0304": "", "\u0307": "˙", "\u0302": "^", "ˆ": "^", "\u0303": "~",
  "∼": "~" };                                      // (\sim, printed "~": AH Statistics' X ~ B(n, p))
const TALL = "()[]{}√|";
const PRIME = 0.24;                 // of its own size: a prime from the one before it in MathJax's ″ and ‴ (each its glyph)
const BAR_PIECE = 0.5;              // pt: a bar's pieces stand at one x; two bars side by side are two ("‖": old AH Chemistry 2010 Q23's, 1.4 pt apart)

export interface G { c: string; x: number; y: number | null; s: number | null }   // x, y in pt (y down from the baseline), s share
// pt (px: its printed x
export interface Pair { c: string; place: string; px: number; dx: number; dy: number | null; size: number | null }
                                    // from the formula's first glyph); printed over drawn
export interface Places { same: boolean; differs: { place: string; printed: string; drawn: string }[]; pairs: Pair[]; width: [number, number];
  shifts: { place: string; dy: number }[] }   // each place's own shift, pt (printed over drawn, its median: what the vertical style misses)

/** glyphs by place, in order along: tall brackets drawn in pieces as one, primes and degree signs on the baseline */
export function byPlace(items: readonly (G & { place: string })[], size: number): Map<string, G[]> {
  const near = Math.max(2, 0.15 * size), norm: (G & { place: string })[] = [];
  for (const it of items) {
    let c = PIECE[it.c] ?? it.c;
    // bold as plain: MathJax names \boldsymbol's glyphs by the plain letter; the weight is the look's to see
    c = c ? canon(c) : c;
    if (!c || !c.trim()) continue;
    if (c === "°" || [...c].every((ch) => "'′".includes(ch))) {
      const step = c === "°" ? 0 : PRIME * (it.s ?? 1) * size;   // (f‴'s third prime as far along as drawn, not at its first)
      for (let k = 0; k < [...c].length; k++) norm.push({ c: c === "°" ? "°" : "'", place: "", x: it.x + k * Math.max(step, 0.01), y: null, s: null });
      continue;
    }
    norm.push({ ...it, c });
  }
  const out = new Map<string, G[]>();
  for (const it of norm.sort((a, b) => (a.place < b.place ? -1 : a.place > b.place ? 1 : a.x - b.x))) {
    const seq = out.get(it.place) ?? out.set(it.place, []).get(it.place)!, last = seq[seq.length - 1];
    if (last && TALL.includes(it.c) && (last.c === it.c || ["{}", "}{"].includes(it.c + last.c)) && Math.abs(last.x - it.x) < (it.c === "|" ? BAR_PIECE : near)) continue;
    seq.push({ c: it.c, x: it.x, y: it.y, s: TALL.includes(it.c) ? null : it.s });
  }
  for (const [p, seq] of out) {                       // (an arrow longer than MathJax's drawn from its two ends)
    const over = p.split("/").pop() === "over";       // (over letters, every shaft: two vectors' pieces cross, old Higher 2014 scheme Q4's OB.OD)
    if (over && seq.some((g) => g.c === "→")) out.set(p, seq.filter((g) => g.c !== "←"));
    else out.set(p, seq.filter((g, k) => !(g.c === "←" && seq[k + 1]?.c === "→")));
  }
  return out;
}

/** the printer's glyphs by place */
export const printedPlaces = (expect: readonly Expect[], size: number) => byPlace(expect.map((e) => ({ c: e.c, place: e.place, x: e.x, y: e.dy, s: e.share })), size);
/** MathJax's by place; num: the numbers' share its digits are drawn at, within their scale */
export const drawnPlaces = (t: Typeset, size: number, num = 1) => byPlace(t.glyphs.map((g) => ({ c: g.c, place: g.place, x: g.x * size, y: g.y * size, s: /\d/.test(g.c) ? g.s * num : g.s })), size);

/** how far under the drawn glyph its printed one stands; a big operator stands where it is scaled to: no measure of its row, old Higher 2012 Q11's ∫ 0.7 em under its line */
const across = (w: G, g: G) => (w.y !== null && g.y !== null && !BIG_OPS.includes(w.c) ? w.y - g.y : null);

const OFF_LINE = 2;                 // pt: a formula's glyphs this far from where MathJax sets them, by their median, stand off its line

/** how far under where MathJax sets them a formula's glyphs print: their median, so what moves apart cancels (a fraction's parts), and what is stretched to what it holds left
 *  out, standing where it is scaled to (a tall bracket, a ∫, a vector's arrow, drawn in pieces). Its printed box must have gone that way too, top and foot, or only its glyphs have: a tall bracket staying on
 *  its line round an entry at its top (N5 Mathematics 2018 Q4). All of it stands under its line's baseline where its numerator is typed on the line (old Higher Chemistry 2013
 *  scheme Q13's "0·079/24"); 0 under OFF_LINE */
export function offLine(expect: readonly Expect[], t: Typeset, size: number, ph: { h: number; d: number } | undefined): number {
  const want = printedPlaces(expect, size), got = drawnPlaces(t, size);
  const by = [...want].filter(([p]) => !p.endsWith("over")).flatMap(([p, ws]) => { const gs = got.get(p); return gs?.length === ws.length ? ws.flatMap((w, k) => { const dy = w.s === null ? null : across(w, gs[k]!); return dy === null ? [] : [dy]; }) : []; });
  const dy = by.length ? median(by) : 0;
  return ph && Math.abs(dy) >= OFF_LINE && (t.h * size - ph.h) * dy > 0 && (ph.d - t.d * size) * dy > 0 ? Math.round(dy * 100) / 100 : 0;
}

export function places(expect: readonly Expect[], t: Typeset, size: number, num: number): Places {
  const want = printedPlaces(expect, size), got = drawnPlaces(t, size, num);
  const text = (m: Map<string, G[]>, p: string) => (m.get(p) ?? []).map((g) => g.c).join("");
  const differs = [...new Set([...want.keys(), ...got.keys()])].sort().filter((p) => text(want, p) !== text(got, p))
    .map((p) => ({ place: p, printed: text(want, p), drawn: text(got, p) }));
  const pairs: Pair[] = [], shifts: Places["shifts"] = [];
  const all = (m: Map<string, G[]>) => [...m.values()].flat();
  const x0w = Math.min(...all(want).map((g) => g.x)), x0g = Math.min(...all(got).map((g) => g.x));
  for (const [p, ws] of want) {
    const gs = got.get(p);
    if (!gs || text(want, p) !== text(got, p)) continue;
    const ys = ws.map((w, k) => across(w, gs[k]!)).filter((v): v is number => v !== null);
    if (ys.length) shifts.push({ place: p, dy: median(ys) });   // (the place's own shift: MathType's parts stand apart from TeX's)
    // each part's: the glyphs MathJax set level, one fraction's denominator, not its neighbour's
    const part = (y: number | null) => median(ws.flatMap((w, k) => (w.y !== null && gs[k]!.y === y ? [w.y - y!] : [])));
    ws.forEach((w, k) => {
      const g = gs[k]!;
      // (a vector's arrow is stretched to its letters, drawn from its head at the end, printed from its start: no measure of along)
      const along = p.split("/").pop() === "over" && w.c === "→" ? 0 : (w.x - x0w) - (g.x - x0g);
      pairs.push({ c: w.c, place: p, px: w.x - x0w, dx: along, dy: w.y !== null && g.y !== null ? w.y - g.y - part(g.y) : null,
        size: w.s && g.s ? w.s / g.s : null });
    });
  }
  const span = (m: Map<string, G[]>) => { const xs = all(m).map((g) => g.x); return xs.length ? Math.max(...xs) - Math.min(...xs) : 0; };
  return { same: !differs.length, differs, pairs, width: [span(want), span(got)], shifts };
}
