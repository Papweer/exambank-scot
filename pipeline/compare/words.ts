// The comparison's words (docs/converter/6_checks.md, "The comparison"): each word of a text as drawn against its
// print, in grey planes at SCALE px/pt (the frame's, or a turned text's own, along its line).
//   compareInk(sides, printed, drawn, opts) -> the drawn ink placed on the printed: its offset, what neither side
//     explains, both sides' ink (an ink primitive for words and letters)
//   checkText(t) -> each word's verdict: drawn unlike its print, off its place, heavier or lighter; a re-set text's
//     lines' moves (LineMove)
// A word printed in the house face at one size, on a frame in it, is compared whole: placed within SHIFT, TOL apart (ems
// of its size), failing where what neither side explains holds a blob of AREA of its own em²; drawn POS or more from its print (the
// placement's offset with the boxes' own, less what the formulas before it on its line moved it: carry, their widths
// theirs to report); drawn regular where most of its letters printed bold, or bold where they printed regular (lw, the
// print's own weight: by ink alone, a word losing its bold was missed half the time); or drawn WEIGHT
// times heavier or lighter. Any other word letter by letter (a house word with
// script letters too: under SCRIPT of its largest letter's size), each at its printed size (a re-set
// text's, a scaled group's), within LETTER_SHIFT, TOL of its size apart: a letter in the design
// the site draws it in (Trebuchet MS in sqa-font, Times in sqa-serif, Courier in sqa-code: traced from them) at
// AREA_LETTER, one in another (a face the site has not, Trebuchet's Black) at the formula look's FAR and AREA_OTHER,
// by its place. Positions are checked where the frame is printed in the site's face (nothing is re-set there), a
// letter drawn in sqa-scheme along its line at POS_MS (its spacing as set, not as printed: design.ts' spacedAsSet).
// A re-set text's words by their places against each other (re-setting moves whole blocks): each line's move from its
// letters (down their median, along its first word's), a word in its own design off it down by POS_DOWN
// (POS_DOWN_OTHER on a line mostly in another design) or along by POS_ALONG off the word before it (a jump, not
// widths' drift; along only on a line of SAME_SHARE in their own design, not tracked, with nothing spaced as set).
// Each side's ink leaves out its own line art and, once placed, the other's (a digit's printed ring, a bullet at an
// arrow's end, a label on a bar), and counts only in its own box and where both crops look (a descender at a crop's
// foot). Circled numbers are not checked: sqa-font's rings are another size by design. Every letter is accounted for at
// both ends: printed letters past the last drawn one, or drawn letters past the last printed one, fail the text (but
// one a text override changed; : a last word deleted was flagged 0 times in 111).

import { and, andNot, at, blobs, crop, dilate, inkRows, mask, or, overlap, place, rectMask as rect, sample, shift, type Mask, type Plane } from "../look/ink.ts";
import type { Word } from "../../site/js/core/layout.js";
import { layout } from "../core/site.ts";
import { CIRCLED } from "../core/chars.ts";
import { SAME_SHARE, sameDesign, spacedAsSet } from "../text/design.ts";
import { r2 } from "../core/geom.ts";
import { median } from "../core/stats.ts";

export const AREA = 0.004;          // em² (the word's own): unexplained ink a house word may leave
export const AREA_LETTER = 0.006;   // em²: a letter drawn in the design it printed in
export const AREA_OTHER = 0.025, FAR = 0.15;   // em², em: a letter drawn in another design (the formula look's)
export const SHIFT = [0.18, 0.061] as const, TOL = 0.061;   // em of the word's (a letter's) size: a word's placement across and
                                    // down; ink this close explains ink (2 and 0.67 pt at the house body's 11 pt: in points, one
                                    // digit's ink explained another's in a script)
export const SCRIPT = 0.85;         // a letter printed under this share of its word's largest letter's size is a script's (in
                                    // the empty gap: of 495,000 house letters of N5 Biology, Higher Chemistry and N5 Physics, as
                                    // shares of their text's tallest, scripts' 0.66-0.78, none from 0.78 to 0.90, then 0.90 up)
export const LETTER_SHIFT = 0.15;   // em: a letter's placement, either way
export const POS = 0.75;            // pt: a word (a letter) drawn this far from its print fails
export const POS_MS = 2;            // pt along its line: a letter drawn in sqa-scheme, its line spaced as set and not as printed
                                    // (design.ts' spacedAsSet: a justified line's words up to a few points off, word by word)
export const WEIGHT = 1.3;          // a word drawn this many times heavier or lighter than printed fails
export const MIN_EM = 9;            // pt: the smallest em the areas are measured in (small print's pixels are coarse)
export const TOL_PX = 1;            // px: the least tolerance, an edge's anti-aliasing (TOL at AH Physics 2019 Q11's 2 pt label is
                                    // under a pixel; at a 6.6 pt script, 1 px, where 0.67 pt let one digit's ink explain another's)
const WEIGH_MIN = 0.02;             // em²: a word with less ink is not weighed
const PAD = 3;                      // px round a box
const LINE_PAD = 2;                 // px: line art, grown by this, is no word's ink
type Box = [number, number, number, number];

export interface InkSides { printedText: Plane; printedLines: Plane; drawnText: Plane; drawnGraphics: Plane }
export interface Inked { dx: number; dy: number; off: [number, number]; most: number; unexplained: Mask; printed: Mask; drawn: Mask; inkP: number; inkD: number }   // (ink: darkness, px)

/** how dark a plane is where the mask is set: its grey's darkness summed (a stroke's weight, wherever its edge falls
 *  between pixels) */
function darkness(p: Plane, where: Mask): number {
  let n = 0;
  for (let y = 0; y < p.h; y++) for (let x = 0; x < p.w; x++) if (at(where, x, y)) n += 255 - p.data[y * p.w + x]!;
  return n / 255;
}

/** the drawn ink in box b (px, scaled by r to the printed size) placed on the printed in box a (px); own: a letter,
 *  placed by the ink in its own box (an overhang and a kerned neighbour's are judged, not used to place it) */
export function compareInk(s: InkSides, a: Box, b: Box, o: { search: readonly [number, number]; tol: number; r?: number; own?: boolean; besideA?: readonly Box[]; besideB?: readonly Box[] }): Inked {
  const r = o.r ?? 1, pw = a[2] - a[0], ph = a[3] - a[1], dw = (b[2] - b[0]) * r, dh = (b[3] - b[1]) * r;
  const W = Math.ceil(Math.max(pw, dw)) + 2 * PAD, H = Math.ceil(Math.max(ph, dh)) + 2 * PAD;
  const ax = Math.floor(a[0]) - PAD, ay = Math.floor(a[1]) - PAD;
  const bx = r === 1 ? Math.floor(b[0]) - PAD : b[0] - PAD / r, by = r === 1 ? Math.floor(b[1]) - PAD : b[1] - PAD / r;
  const take = (p: Plane) => (r === 1 ? crop(p, [bx, by, bx + W, by + H]) : sample(p, bx, by, [1 / r, 0], [0, 1 / r], W, H));
  const artA = dilate(mask(crop(s.printedLines, [ax, ay, ax + W, ay + H])), LINE_PAD), artB = dilate(mask(take(s.drawnGraphics)), LINE_PAD);
  let inA = rect(W, H, a[0] - ax, a[1] - ay, pw, ph), inB0 = r === 1 ? rect(W, H, b[0] - bx, b[1] - by, dw, dh) : rect(W, H, PAD, PAD, dw, dh);
  for (const n of o.besideA ?? []) inA = andNot(inA, rect(W, H, n[0] - ax, n[1] - ay, n[2] - n[0], n[3] - n[1]));   // (where a neighbour's box overlaps
  for (const n of o.besideB ?? []) inB0 = andNot(inB0, r === 1 ? rect(W, H, n[0] - bx, n[1] - by, n[2] - n[0], n[3] - n[1])   //  this one's, a kerned pair: its
    : rect(W, H, PAD + (n[0] - b[0]) * r, PAD + (n[1] - b[1]) * r, (n[2] - n[0]) * r, (n[3] - n[1]) * r));               //  ink is the neighbour's too)
  const pa = crop(s.printedText, [ax, ay, ax + W, ay + H]), pb = take(s.drawnText);
  const ma = andNot(mask(pa), artA), mb = andNot(mask(pb), artB);
  const fit = o.own ? place(and(ma, dilate(inA, 1)), and(mb, dilate(inB0, 1)), { dx: o.search[0], dy: o.search[1], tol: o.tol })   // (a letter: placed by its own
    : place(ma, mb, { dx: o.search[0], dy: o.search[1], tol: o.tol });                                                            //  ink, judged with all of it)
  if (o.own) { fit.onlyA = andNot(ma, shift(dilate(mb, o.tol), fit.dx, fit.dy)); fit.onlyB = andNot(shift(mb, fit.dx, fit.dy), dilate(ma, o.tol)); }
  let best = -1, ox = fit.dx, oy = fit.dy;             // (its place: the nearest offset that overlaps most, within tol of the
  const scratch = new Uint32Array(ma.stride), ra = inkRows(ma), rb = inkRows(mb);   //  fit: the first that explains all may be tol off)
  for (let dy = fit.dy - o.tol; dy <= fit.dy + o.tol; dy++) for (let dx = fit.dx - o.tol; dx <= fit.dx + o.tol; dx++) {
    const v = overlap(ma, mb, dx, dy, scratch, ra, rb) - 1e-3 * (Math.abs(dx - fit.dx) + Math.abs(dy - fit.dy));
    if (v > best) { best = v; ox = dx; oy = dy; }
  }
  const inB = shift(inB0, fit.dx, fit.dy), keep = andNot(rect(W, H, Math.max(0, fit.dx), Math.max(0, fit.dy), W - Math.abs(fit.dx), H - Math.abs(fit.dy)), or(artA, shift(artB, fit.dx, fit.dy)));
  const unexplained = and(or(and(fit.onlyA, inA), and(fit.onlyB, inB)), keep), drawn = shift(mb, fit.dx, fit.dy);
  const most = Math.max(0, ...blobs(unexplained).map((x) => x.area));
  return { dx: fit.dx, dy: fit.dy, off: [bx - ax - ox, by - ay - oy], most, unexplained, printed: ma, drawn,
    inkP: darkness(pa, andNot(inA, artA)), inkD: darkness(pb, andNot(inB0, artB)) };   // (each side's in its own box, its edges' grey with it)
}

export interface TextInput {
  id: string; words: Word[][];      // (the model's words, in the text's own coordinates)
  lb: readonly number[]; lh: string; // each printed letter's box (pt) and face code
  lw?: string;                       // each printed letter bold ("1") or not: none in a work file made before it (not weighed so)
  edited?: boolean;                  // the course's text overrides changed it: its letters are not counted against the print's
  raised?: readonly number[];        // the letters drawn as another (a raised full stop as a middle dot): judged by their place
  sides: InkSides; scale: number;    // px/pt
  printedPx: (b: readonly number[]) => Box;   // a printed letter's box (lb's) in the planes' px
  drawnPx: (b: readonly number[]) => Box;     // a box in the text's coordinates in the planes' px
  drawnBox: (b: readonly number[]) => number[];   // a word's box as reported (the frame's pt)
  sameFace: boolean;                 // the frame printed in the face the site draws: words in place
  reset?: { along: boolean };       // a re-set text: each word's place on its line (its letters' median place less its line's,
                                     // down by their baselines, along at its size; not along for a tracked one's)
  carry?: readonly (readonly number[])[];   // pt each line's each word drawn along from where it stands with each formula
                                     // before it at its printed width (the formulas' widths, theirs to report)
  A: number; D: number;              // the face's ascent and descent (em)
  onWord?: (w: { id: string; text: string; printed: Mask; drawn: Mask; unexplained: Mask; area: number; failed: boolean }) => void;
}
export interface WordBad { id: string; text: string; box: number[]; area?: number; why: string }
/** a re-set text's line as drawn against its print: its move (pt; down: its letters' median, by their baselines;
 *  along: its first word's letters', its start), whether its letters are drawn in the designs they printed in (same:
 *  SAME_SHARE of them; down then judged to POS_DOWN, else POS_DOWN_OTHER, another design's ink fitted to the print a
 *  little apart) and whether along is judged (same, on its printed widths: not a tracked line's nor one with letters
 *  drawn spaced as set, sqa-scheme's), its printed baseline (the frame's pt), its letters' number n and median scale s (drawn over
 *  printed), its first word and its words' drawn box; its words are judged down against its move, along each against
 *  the word before it (from its start, at their size) */
export interface LineMove { l: number; n: number; size: number; move: [number, number]; same: boolean; along: boolean; base: number; s: number; text: string; box: number[]
  ends: [number, number] }          // (box: as drawn, the frame's pt; ends: its printed letters' first and last edge, the planes' px
                                    // over S; size: theirs, printed)
export const POS_ALONG = 2;         // pt along its line: a re-set word off the word before it, or a line's start off its print
                                    // (Times in sqa-serif drifts up to 1 pt by a line's tenth word); a line drawn in sqa-scheme
                                    // not judged (spacedAsSet)
export const POS_DOWN = 1;          // pt down: a re-set word off its line, or a line off its print where the frame keeps it
export const POS_DOWN_OTHER = 1.5;  // pt down: on a re-set line mostly in another design than printed (an old paper's Times re-set
                                    // in the house sans: its letters fitted 1.0-1.3 pt apart)

/** a word drawn regular where most of its letters printed bold, or bold where most printed regular -> why (none without
 *  the print's weights, lw) */
function boldness(text: string, letters: readonly { k: number; ch: { f: string } }[], lw: string | undefined): string | null {
  if (!lw) return null;
  const printed = 2 * letters.filter((l) => lw[l.k] === "1").length > letters.length, drawn = 2 * letters.filter((l) => l.ch.f.includes("Bold")).length > letters.length;
  return printed === drawn ? null : `"${text}" drawn ${drawn ? "bold" : "regular"} where printed ${printed ? "bold" : "regular"}`;
}
/** a word drawn WEIGHT times heavier or lighter than printed (its ink weighed where it has WEIGH_MIN at least) -> why */
const weight = (text: string, inkP: number, inkD: number, em: number): string | null =>
  inkP >= WEIGH_MIN * em * em && (inkD > WEIGHT * inkP || inkD * WEIGHT < inkP) ? `"${text}" drawn ${inkD > inkP ? "heavier" : "lighter"} than printed (${r2(inkD / inkP)}× its ink)` : null;
const where = (off: [number, number], S: number): string => {
  const x = off[0] / S, y = off[1] / S;
  return Math.abs(x) >= Math.abs(y) ? `${r2(Math.abs(x))} pt ${x > 0 ? "right" : "left"} of its print` : `${r2(Math.abs(y))} pt ${y > 0 ? "below" : "above"} its print`;
};


/** each word of a text: { n words checked, its failures, the words in place but for the formulas' widths before them
 *  (each one's line) } */
export function checkText(t: TextInput): { n: number; bad: WordBad[]; carried: { line: number; box: number[] }[]; lines: LineMove[] } {
  const S = t.scale, out: WordBad[] = [], carried: { line: number; box: number[] }[] = [];
  type At = { x: number; y: number; base: number; s: number };   // (a re-set letter: its move, px, along less its size's drift)
  const atLine = new Map<number, { x0: number; wi: number; at: At[]; down: number[]; first: number[]; same: number; ms: boolean; text: string; box: number[]; ends: [number, number]; sz: number[] }>(), pending: { l: number; text: string; box: number[]; x: number[]; y: number[] }[] = [];
  let n = 0, j = 0, last: { text: string; box: number[] } | null = null;
  for (const [l, line] of t.words.entries()) for (const [wi, word] of line.entries()) {
    const js: number[] = [];
    for (const c of word.chars) js.push(c.c.trim() ? j++ : -1);
    const letters = js.flatMap((k, i) => (k >= 0 && k < t.lh.length ? [{ k, ch: word.chars[i]! }] : []));
    if (!letters.length || CIRCLED.test(word.text)) continue;
    n++;
    const carryPx = (t.carry?.[l]?.[wi] ?? 0) * S;     // (what the formulas before it moved it)
    const apart = (off: [number, number], along: number) => Math.abs(off[0]) >= along * S || Math.abs(off[1]) >= POS * S;
    const sizeOf = (k: number) => (t.lb[4 * k + 3]! - t.lb[4 * k + 1]!) / (t.A + t.D);
    const tall = word.size * Math.max(...word.chars.map((c) => c.sy ?? 1));   // (stretched or squashed letters: their height as drawn)
    const big = Math.max(...letters.map((l) => sizeOf(l.k))), em = Math.max(MIN_EM, big) * S, box = t.drawnBox([word.x0, word.baseline - t.A * tall, word.x1, word.baseline + t.D * tall]);
    const fail = (why: string, area?: number) => out.push({ id: t.id, text: word.text, box: box.map(r2), ...(area !== undefined ? { area: r2(area * 1000) / 1000 } : {}), why });
    last = { text: word.text, box: box.map(r2) };
    const house = t.sameFace && letters.every((l) => t.lh[l.k] === "1" && sameDesign("1", l.ch.c, l.ch.f) && !t.raised?.includes(l.k) && sizeOf(l.k) >= SCRIPT * big);
    if (house) {
      const pb = letters.map((l) => t.printedPx(t.lb.slice(4 * l.k, 4 * l.k + 4)));
      const a: Box = [Math.min(...pb.map((b) => b[0])), Math.min(...pb.map((b) => b[1])), Math.max(...pb.map((b) => b[2])), Math.max(...pb.map((b) => b[3]))];
      const ink = compareInk(t.sides, a, t.drawnPx([word.x0, word.baseline - t.A * tall, word.x1, word.baseline + t.D * tall]), { search: [Math.round(SHIFT[0] * big * S), Math.round(SHIFT[1] * big * S)], tol: Math.max(TOL_PX, Math.round(TOL * big * S)) });
      const area = ink.most / (em * em), bad = ink.most >= Math.max(1, AREA * em * em);
      t.onWord?.({ id: t.id, text: word.text, printed: ink.printed, drawn: ink.drawn, unexplained: ink.unexplained, area, failed: bad });
      const own: [number, number] = [ink.off[0] - carryPx, ink.off[1]];
      if (bad) fail(`"${word.text}" drawn unlike its print (${ink.most} px unexplained)`, area);
      else if (apart(own, POS)) fail(`"${word.text}" drawn ${where(own, S)}`);
      else { const heavy = boldness(word.text, letters, t.lw) ?? weight(word.text, ink.inkP, ink.inkD, em); if (heavy) fail(heavy); else if (apart(ink.off, POS)) carried.push({ line: l, box: box.map(r2) }); }
      continue;
    }
    let worst = 0, worstWhy = "", inkP = 0, inkD = 0, off: [number, number] | null = null, moved = false;
    const ownX: number[] = [], ownY: number[] = [];   // (a re-set word's letters' moves)
    const pBox = (k: number) => t.printedPx(t.lb.slice(4 * k, 4 * k + 4));
    const dBox = (ch: (typeof letters)[number]["ch"]) => {   // (its glyph's own advance from where it is drawn: the model gives a pair's
      const x0 = Math.min(ch.x0, ch.x1 - layout.textWidth(ch.c, ch.f, ch.size) * (ch.sx ?? 1)), h = ch.size * (ch.sy ?? 1);   //  kerning to the second
                                                      //  letter's advance; its scales, as printed)
      return t.drawnPx([x0, ch.baseline - t.A * h, ch.x1, ch.baseline + t.D * h]);
    };
    for (const [i, { k, ch }] of letters.entries()) { // (letter by letter, each at its printed size)
      const same = sameDesign(t.lh[k]!, ch.c, ch.f) && !t.raised?.includes(k), psz = sizeOf(k), lem = Math.max(MIN_EM, psz) * S;
      const near = [letters[i - 1], letters[i + 1]].filter((l) => l !== undefined);
      const ink = compareInk(t.sides, pBox(k), dBox(ch),
        { search: [Math.round(LETTER_SHIFT * psz * S), Math.round(LETTER_SHIFT * psz * S)], tol: Math.max(TOL_PX, Math.round((same ? TOL : FAR) * psz * S)),
          r: !t.sameFace && Math.abs(psz / (ch.size * (ch.sy ?? 1)) - 1) > 0.02 ? psz / (ch.size * (ch.sy ?? 1)) : 1, own: true,   // (re-set: at the printed size; in place, as drawn)
          besideA: near.map((l) => pBox(l.k)), besideB: near.map((l) => dBox(l.ch)) });
      const area = ink.most / (lem * lem), limit = same ? AREA_LETTER : AREA_OTHER;
      t.onWord?.({ id: t.id, text: ch.c, printed: ink.printed, drawn: ink.drawn, unexplained: ink.unexplained, area, failed: area >= limit });
      if (area >= limit && area / limit > worst) { worst = area / limit; worstWhy = `"${word.text}" drawn unlike its print at "${ch.c}" (${ink.most} px unexplained${same ? "" : ", another face"})`; }
      const along = spacedAsSet(ch.f) ? POS_MS : POS;
      if (t.reset) {                                  // (any face's: down by its baseline, its box's top moving with its size;
        const pb = pBox(k), sk = (ch.size * (ch.sy ?? 1)) / psz, ln = atLine.get(l) ?? atLine.set(l, { x0: pb[0], wi, at: [], down: [], first: [], same: 0, ms: false, text: word.text, box: box.map(r2), ends: [pb[0], pb[2]], sz: [] }).get(l)!;   //  along
        const a: At = { x: ink.off[0] - carryPx - (sk - 1) * (pb[0] - ln.x0), y: ink.off[1] + (sk - 1) * t.A * psz * S, base: pb[1] + t.A * psz * S, s: sk };   //  from its line's
        ln.at.push(a); ln.ms ||= spacedAsSet(ch.f); if (same) ln.same++;
        if (!"()[]{}".includes(ch.c)) ln.down.push(a.y);   // (a bracket stands on no baseline: printed stretched, its ink no measure of the line's move, N5 Physics 2017 scheme Q1's "(1)")
        ln.ends = [Math.min(ln.ends[0], pb[0]), Math.max(ln.ends[1], pb[2])]; ln.sz.push(psz);   //  first letter, at its size)
        if (ln.wi === wi) ln.first.push(a.x);
        ln.box = [Math.min(ln.box[0]!, box[0]!), Math.min(ln.box[1]!, box[1]!), Math.max(ln.box[2]!, box[2]!), Math.max(ln.box[3]!, box[3]!)].map(r2);
        if (same) { ownX.push(a.x); ownY.push(a.y); }
      }
      if (same) {
        inkP += ink.inkP; inkD += ink.inkD;
        const own: [number, number] = [ink.off[0] - carryPx, ink.off[1]];
        if (t.sameFace && apart(own, along) && !off) off = own;
        else if (t.sameFace && apart(ink.off, along)) moved = true;
      }
    }
    if (worst) fail(worstWhy, worst * AREA_LETTER);
    else if (off) fail(`"${word.text}" drawn ${where(off, S)}`);
    else { const heavy = boldness(word.text, letters, t.lw) ?? weight(word.text, inkP, inkD, em); if (heavy) fail(heavy); else if (moved) carried.push({ line: l, box: box.map(r2) });
      else if (t.reset && ownY.length) pending.push({ l, text: word.text, box: box.map(r2), x: t.reset.along && !letters.some((c) => spacedAsSet(c.ch.f)) ? ownX : [], y: ownY }); }
  }
  if (!t.edited && j !== t.lh.length && last) {      // (both ends: a word lost at the end, or one drawn the print has not)
    const d = t.lh.length - j;
    out.push({ id: t.id, text: last.text, box: last.box, why: d > 0 ? `${d} printed letter${d > 1 ? "s" : ""} not drawn after "${last.text}"` : `${-d} drawn letter${d < -1 ? "s" : ""} not printed, to "${last.text}"` });
  }
  const lines: LineMove[] = [];                       // (a re-set text's: each line's move, each word's against it)
  for (const [l, { at, down, first, same, ms, text, box, ends, sz }] of atLine) lines.push({ l, n: at.length, size: median(sz), move: [median(first) / S, median(down.length ? down : at.map((a) => a.y)) / S], same: same >= SAME_SHARE * at.length, along: t.reset!.along && !ms && same >= SAME_SHARE * at.length, base: median(at.map((a) => a.base)) / S, s: median(at.map((a) => a.s)), text, box, ends: [ends[0] / S, ends[1] / S] });
  const before = new Map<number, number>();          // (along: each word against the word before it on its line, a jump; widths
  for (const w of pending) {                          //  drawn a little apart drift, word by word)
    const mv = lines.find((m) => m.l === w.l)!, x = w.x.length && mv.along ? median(w.x) - mv.move[0] * S : null, y = median(w.y) - mv.move[1] * S;
    const jump = x === null ? 0 : x - (before.get(w.l) ?? 0);
    if (x !== null) before.set(w.l, x);
    if (Math.abs(y) >= (mv.same ? POS_DOWN : POS_DOWN_OTHER) * S) out.push({ id: t.id, text: w.text, box: w.box, why: `"${w.text}" drawn ${r2(Math.abs(y) / S)} pt ${y > 0 ? "below" : "above"} its line` });
    else if (Math.abs(jump) >= POS_ALONG * S) out.push({ id: t.id, text: w.text, box: w.box, why: `"${w.text}" drawn ${r2(Math.abs(jump) / S)} pt ${jump > 0 ? "right" : "left"} of its place after the word before it` });
  }
  return { n, bad: out, carried, lines };
}

