// The fence fit (docs/converter/4_formulas.md, "Fitting the tuning"): a tall bracket's inside spaces and a power's on a
// closing bracket as the papers print them, by ink. MathType draws a bracket taller than a line as a bigger glyph or in
// pieces, placed otherwise than MathJax's stretched glyph or pieces, so no glyph's place says its spaces (the advance
// fit's did: by a bracket's place, misread besides, a closing bracket's inside space seemed to grow with its height):
// the printed and the drawn ink of each formula with one bracket pair and nothing else as tall are compared, the gap
// from each bracket's ink to what it holds, and from a closing bracket's ink to a power on it. A side beside a
// fraction, a matrix or a script (what mjtune's spaceBrackets cannot set by ink) takes the median of printed less drawn
// into the table that spaces it: style.json's stretch_pad for a stretched glyph (opening [_, inside], closing [inside,
// _]), advances.json's fence (right) and fence_l (left) for one of pieces, by character; a power on a closing bracket
// the sup shift by character. A side of pieces by a glyph (the ink rule's, kept at its stem's distance) takes what is
// left into fence_glyph ([left, right], by character: square brackets' stems stand otherwise than parentheses'); a
// stretched glyph's by a glyph, the ink rule's, is shown. A table entry moves where it has
// MIN_SIDES measures and its median and quartiles lie KEEP em or more one side of zero; run again after a change to see
// what is left.
//   node tools/fit-fences.ts [--course C]… [--write]

import fs from "node:fs";
import path from "node:path";
import { loadCourse } from "../pipeline/core/course.ts";
import { ROOT } from "../pipeline/core/root.ts";
import { median } from "../pipeline/core/stats.ts";
import { drawnInk, printedInk } from "../pipeline/look/formula.ts";
import { startMathJax } from "../pipeline/maths/mathjax.ts";
import { formulaRuns } from "../pipeline/maths/run.ts";
import { SCALE } from "../pipeline/render/layers.ts";
import { QuestionContext, workerEnv } from "../pipeline/run/context.ts";
import { claimSide } from "../pipeline/structure/region.ts";

const COURSES = ["n5-physics", "higher-physics", "ah-physics", "n5-chemistry", "higher-chemistry", "ah-chemistry", "ah-mathematics"];
const MIN_SIDES = 15, KEEP = 0.01, TALL = 0.8, NEAR_SUP = 1;   // (another ink this share of a bracket's height: no one pair;
                                                               //  a power within this many em of its closing bracket)
const PIECES = "⎛⎜⎝⎞⎟⎠⎡⎢⎣⎤⎥⎦⎧⎨⎩⎪⎫⎬⎭", OPEN = "([{", CLOSE = ")]}";
const ADV = path.join(ROOT, "shared", "mathjax", "advances.json"), STY = path.join(ROOT, "shared", "mathjax", "style.json");

type Ink = { w: number; h: number; data: Uint8Array; base: number };
type Blob = { x0: number; x1: number; y0: number; y1: number };
/** an ink's 8-connected blobs, each its box (px) */
function blobs(ink: Ink): Blob[] {
  const seen = new Uint8Array(ink.w * ink.h), out: Blob[] = [], st: number[] = [];
  for (let s = 0; s < seen.length; s++) {
    if (!ink.data[s] || seen[s]) continue;
    const b = { x0: ink.w, x1: -1, y0: ink.h, y1: -1 };
    seen[s] = 1; st.push(s);
    while (st.length) {
      const i = st.pop()!, x = i % ink.w, y = (i - x) / ink.w;
      b.x0 = Math.min(b.x0, x); b.x1 = Math.max(b.x1, x); b.y0 = Math.min(b.y0, y); b.y1 = Math.max(b.y1, y);
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
        const xx = x + dx, yy = y + dy, j = yy * ink.w + xx;
        if (xx >= 0 && yy >= 0 && xx < ink.w && yy < ink.h && ink.data[j] && !seen[j]) { seen[j] = 1; st.push(j); }
      }
    }
    out.push(b);
  }
  return out;
}
/** the ink's bracket pair (its two tallest blobs, nothing else near as tall): the gaps inside each, outside each to what
 *  stands on its line beside it, and to a power on the closing one, em */
function gaps(ink: Ink, em: number): { left: number; right: number; before: number | null; after: number | null; sup: number | null } | null {
  const bs = blobs(ink), tall = [...bs].sort((a, b) => (b.y1 - b.y0) - (a.y1 - a.y0));
  if (tall.length < 3 || (tall[2]!.y1 - tall[2]!.y0) > TALL * (tall[0]!.y1 - tall[0]!.y0)) return null;
  const [L, R] = [tall[0]!, tall[1]!].sort((a, b) => a.x0 - b.x0) as [Blob, Blob];
  const inside = bs.filter((b) => b !== L && b !== R && b.x0 > L.x0 && b.x1 < R.x1);
  if (!inside.length) return null;
  const mid = (R.y0 + R.y1) / 2, sups = bs.filter((b) => b.x0 > R.x1 && b.x0 - R.x1 < NEAR_SUP * em && (b.y0 + b.y1) / 2 < mid && b.y1 < mid);
  const level = (b: Blob) => b.y0 < mid && b.y1 > mid - 0.1 * em;   // (on the line: across the brackets' middle, a power not)
  const before = bs.filter((b) => b.x1 < L.x0 && L.x0 - b.x1 < NEAR_SUP * em && level(b)), after = bs.filter((b) => b.x0 > R.x1 && b.x0 - R.x1 < NEAR_SUP * em && level(b) && !sups.includes(b));
  return { left: (Math.min(...inside.map((b) => b.x0)) - L.x1) / em, right: (R.x0 - Math.max(...inside.map((b) => b.x1))) / em,
    before: before.length ? (L.x0 - Math.max(...before.map((b) => b.x1))) / em : null, after: after.length ? (Math.min(...after.map((b) => b.x0)) - R.x1) / em : null,
    sup: sups.length ? (Math.min(...sups.map((b) => b.x0)) - R.x1) / em : null };
}

const args = process.argv.slice(2), courses = args.flatMap((a, i) => (args[i - 1] === "--course" ? [a] : []));
await startMathJax();
const env = workerEnv(300e6), found = new Map<string, number[]>();
const note = (k: string, d: number) => (found.get(k) ?? found.set(k, []).get(k)!).push(d);
for (const c of courses.length ? courses : COURSES) {
  const course = loadCourse(c);
  for (const qid of course.ids()) {
    const ctx = new QuestionContext(course, qid, env);
    for (const side of ["paper", "ms"] as const) {
      let s;
      try { s = claimSide(ctx, side); } catch { continue; }
      for (const r of formulaRuns(ctx, s)) {
        const t = r.typeset, f = r.f;
        if (!t.ok) continue;
        const marks = t.glyphs.filter((g) => PIECES.includes(g.c) || OPEN.includes(g.c) || CLOSE.includes(g.c));
        const pieces = marks.some((g) => PIECES.includes(g.c));
        const pair = /\\left([([{]|\\\{)/.exec(f.tex) ?? (/\\begin\{pmatrix\}/.test(f.tex) ? ["", "("] : null);
        if (!pair || (f.tex.match(/\\left|\\begin\{pmatrix\}/g) ?? []).length !== 1) continue;
        const open = pair[1] === "\\{" ? "{" : pair[1]!, close = CLOSE[OPEN.indexOf(open)]!;
        const em = f.size * SCALE;
        const p = gaps(printedInk(ctx, s.doc, f.page, f.glyphs.filter((g) => g.k >= 0).map((g) => g.k), f.drawings, f.box, f.baseline, f.size) as Ink, em);
        const d = gaps(drawnInk(t, f.size, r.own.sy ?? 1) as Ink, em);
        if (!p || !d) continue;
        const order = [...t.glyphs].sort((a, b) => a.x - b.x), ends = order.filter((g) => !marks.includes(g));
        const at = (g: (typeof order)[number] | undefined) => (g ? g.place.split("/").filter(Boolean).length : 0);
        const level = at(marks[0]);                     // (beside the bracket in its own row: a glyph; deeper: a construct)
        const kindL = at(ends.find((g) => g.x > marks[0]!.x)) > level ? "construct" : "glyph";
        const kindR = at([...ends].reverse().find((g) => g.x < marks[marks.length - 1]!.x)) > level ? "construct" : "glyph";
        const how = pieces ? "pieces" : /\\left/.test(f.tex) && d && (f.box[3] - f.box[1]) / f.size > 1.4 ? "stretched" : "normal";
        note(`${how} ${open} inside ${kindL}`, p.left - d.left);
        note(`${how} ${close} inside ${kindR}`, p.right - d.right);
        const prev = [...order].reverse().find((g) => g.x < marks[0]!.x && !marks.includes(g)), next = order.find((g) => g.x > marks[marks.length - 1]!.x && !marks.includes(g) && !/sup|sub/.test(g.place.slice(marks[0]!.place.length)));
        if (p.before !== null && d.before !== null && prev) note(`${how} ${open} outside ${at(prev) > level ? "construct" : "glyph"}`, p.before - d.before);
        if (p.after !== null && d.after !== null && next) note(`${how} ${close} outside ${at(next) > level ? "construct" : "glyph"}`, p.after - d.after);
        if (p.sup !== null && d.sup !== null) note(`${how} ${close} power`, p.sup - d.sup);
      }
    }
  }
}
const q = (xs: number[], p: number) => [...xs].sort((x, y) => x - y)[Math.floor(p * (xs.length - 1))]!;
const adv = JSON.parse(fs.readFileSync(ADV, "utf8")) as { fence?: Record<string, number>; fence_l?: Record<string, number>; sup?: Record<string, number> };
const sty = JSON.parse(fs.readFileSync(STY, "utf8")) as { stretch_pad?: { open: [number, number]; close: [number, number] } };
const fence = { ...(adv.fence ?? {}) }, fenceL = { ...(adv.fence_l ?? {}) }, sup = { ...(adv.sup ?? {}) };
const fenceGlyph: Record<string, [number, number]> = { ...((adv as { fence_glyph?: Record<string, [number, number]> }).fence_glyph ?? {}) };
const pad = { open: [...(sty.stretch_pad?.open ?? [0, 0])] as [number, number], close: [...(sty.stretch_pad?.close ?? [0, 0])] as [number, number] };
const add = (table: Record<string, number>, ch: string, m: number) => { const cp = String(ch.codePointAt(0)); table[cp] = Math.round(((table[cp] ?? 0) + m) * 1000) / 1000; };
const stretchedPads: Record<string, number[]> = {};
for (const [key, d] of [...found].sort()) {
  const m = median(d), side = (v: number) => Math.sign(v) === Math.sign(m) && Math.abs(v) >= KEEP;
  const ok = d.length >= MIN_SIDES && side(m) && side(q(d, 0.25)) && side(q(d, 0.75));
  const [how, ch, what, kind] = key.split(" ") as [string, string, string, string?];
  const fits = ok && how !== "normal" && (what === "power" || how === "pieces" || (kind === "construct" && what === "inside"));   // (a stretched
                                                    //  glyph's outer pads and its sides by a glyph: TeX's and the ink rule's, unfitted)
  console.log(`${fits ? "fit " : "    "} ${key.padEnd(30)} printed less drawn: median ${m.toFixed(3)} p25 ${q(d, 0.25).toFixed(3)} p75 ${q(d, 0.75).toFixed(3)} n ${d.length}`);
  if (!fits) continue;
  if (what === "power") add(sup, ch, m);
  else if (how === "pieces" && kind === "glyph") {  // (beside a glyph: what its stems leave, [left, right])
    const cp = String(ch.codePointAt(0)), v = fenceGlyph[cp] ?? [0, 0], i = OPEN.includes(ch) === (what === "inside") ? 1 : 0;
    v[i] = Math.round((v[i]! + m) * 1000) / 1000; fenceGlyph[cp] = v;
  } else if (how === "pieces") add(OPEN.includes(ch) === (what === "inside") ? fence : fenceL, ch, m);   // (inside an opening one and
                                                    //  outside a closing one its right side; the others its left)
  else (stretchedPads[OPEN.includes(ch) ? "open" : "close"] ??= []).push(m);   // (a stretched glyph's pads: one for all its brackets)
}
for (const [k, ms] of Object.entries(stretchedPads)) { const i = k === "open" ? 1 : 0, v = pad[k as "open" | "close"]; v[i] = Math.round((v[i] + median(ms)) * 1000) / 1000; }
if (args.includes("--write")) {
  fs.writeFileSync(ADV, JSON.stringify({ ...adv, sup, fence, fence_l: fenceL, fence_glyph: fenceGlyph }, null, 1) + "\n");
  const text = fs.readFileSync(STY, "utf8").replace(/"stretch_pad": \{[^}]*\}/, `"stretch_pad": {"open": [${pad.open.join(", ")}], "close": [${pad.close.join(", ")}]}`);
  fs.writeFileSync(STY, text);
  console.log("written: fence", fence, "fence_l", fenceL, "fence_glyph", fenceGlyph, "sup", sup, "stretch_pad", pad);
} else console.log(JSON.stringify({ fence, fence_l: fenceL, fence_glyph: fenceGlyph, sup, stretch_pad: pad }));
