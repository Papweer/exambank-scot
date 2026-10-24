// A document's equation style (stage3-formulas 5.8): where its formulas' parts stand against where MathJax's style
// sets them. Every formula of the document is read (each page's glyphs and drawings but its furniture), typeset with
// the style, and paired glyph by glyph (maths/places.ts); each place kind's median shift (a numerator, a denominator,
// a first-level subscript or superscript, MIN_PLACES of them at least, beyond KEEP em) moves the font parameter that
// sets it, twice over (MathJax takes the larger of several rules, so one step can fall short). Old schemes set their
// subscripts 0.12 em higher than the style; modern schemes their superscripts 0.03 em lower (Higher Physics). Its
// decimal points (MIN_PLACES of a kind, kept DOT_KEEP em or more from the style's): MathType sets its operator dot,
// Symbol's ⋅, by its ink, a gap from its digits' ink that each document has its own of (its spacing preferences:
// 0.17-0.23 em; ink["⋅"]); a text face's point sits on its box (point: a Word scheme's Times middle dot condensed 0.09
// em into its digits), but where its ink gaps vary less than its box's (INK_SHARE) by its ink too (ink.point: the
// 2019-20 schemes' Trebuchet MS middle dot); Word's Cambria Math · on its box (cdot["·"]). Its stretched brackets'
// spaces (stretch_pad, MIN_PLACES of a side, KEEP em or more from the style's): MathType sets what a stretched bracket
// holds further from it in the Physics papers (the shared style's), not in AH Mathematics' (0.04 em less inside a
// closing one), measured inside them beside what no fit moves (no operator or relation). Its operators' places in
// their gaps (op_shift, by character, MIN_PLACES and KEEP em the same): MathType sets an "=" or "×" up to 0.03 em right
// of the gaps' middle in the Physics papers, AH Mathematics' "=" on it; each formula's fit sets the gaps' size. A tall
// closing bracket's space more inside it (close_grow's per, em an em of height past its from: the shared 0.11, its
// tall brackets' own, GROW_LEVER em past from at least). Its powers in a denominator or under a radical (sup3), against
// what holds them: MathType sets them as on a line (the shared style's), the 2007 scheme lower, as TeX's cramped style.
// Its radicals (surd), as printed: the bar's top over its line over a radicand under SURD_TALL (floor: MathType's sign
// at its normal size, 0.93-0.99 em, the 2010-12 schemes' 0.83-0.84), over a taller radicand's top (over), the sign's
// foot under the radicand's or its line (foot). Its function names' spaces (fn, before and after): the step into a
// name from an operand and out of it to its argument (not a bracket), against TeX's thin space (the 2017 scheme 0.1 em
// wider after, Higher Physics' 2015 paper 0.2 wider before and 0.08 narrower after).
//   documentStyle(ctx, doc) -> Style: once a course run a document (kept in the course's cache, stamped by this code,
//     MathJax's tables and the document); the shared style where MathJax is not started, the course reads no formulas
//     or nothing moves
//   styleEntry(style) -> {params, ink?, cdot?, point?, stretch_pad?, op_shift?, bracket?, op_ink?, close_grow?, matrix_gap?, surd?, fn?}:
//     as a question carries it (maths_styles), each where its own

import fs from "node:fs";
import path from "node:path";
import { isDigit } from "../core/chars.ts";
import { median } from "../core/stats.ts";
import { ROOT } from "../core/root.ts";
import { fileStamp, moduleStamp, stamp } from "../core/stamp.ts";
import type { SourceName } from "../core/course.ts";
import type { QuestionContext } from "../run/context.ts";
import { mathsContext } from "../structure/region.ts";
import { readFormulas } from "./formulas.ts";
import { print } from "./latex.ts";
import { mathJaxReady, STYLE, typeset, type Style } from "./mathjax.ts";
import { canon, TIGHT } from "./latex.ts";
import { byPlace, places, type Pair } from "./places.ts";
import { settingsOf, spacingFit } from "./settings.ts";
import { isCon, type Expect, type Item, type MathNode, type MG, type Row } from "./tree.ts";
import type { PageModel } from "../pdf/page.ts";
import type { Typeset } from "./mathjax.ts";

export const MIN_PLACES = 5;        // a place kind measured fewer times leaves its parameter as it is
export const KEEP = 0.01;           // em: a median shift smaller than this moves nothing
export const DOT_KEEP = 0.02;       // em: decimal points set this much further from (or nearer to) a digit keep their own
export const INK_SHARE = 0.5;       // a document's points whose ink gaps spread less than this share of their boxes' gaps
                                    // are set by their ink (the spreads: quartile ranges, before and after summed)
export const SPREAD = 0.03;         // em: unless their boxes' spread less than this (set by their boxes, whatever the ink)
const ROUNDS = 2;
const SURD_TALL = 0.78;             // em: a radicand reaching this high over its line sets its bar by its top (MathType's
                                    // normal sign holds x-height letters, digits and capitals under one bar height)

const styles = new Map<string, Style>();

type Kind = "num" | "den" | "sub" | "sup" | "cramped";
/** each kind's parameters and the way a part printed lower (shift > 0) moves them (cramped: a power in a denominator or
 *  under a radical, against what holds it: TeX sets it lower, sup3, MathType as on a line, the shared style's) */
const PARAMS: Readonly<Record<Kind, [string, 1 | -1][]>> = {
  num: [["num1", -1]], den: [["denom1", 1]], sub: [["sub1", 1], ["sub2", 1]], sup: [["sup1", -1], ["sup2", -1]], cramped: [["sup3", -1]],
};
const CRAMPED = /(^|\/)(den|rad)\/sup$/;
const DEFAULTS: Readonly<Record<string, number>> = { sup1: 0.413, sup2: 0.363, sup3: 0.289, sub1: 0.15, sub2: 0.247, num1: 0.676, denom1: 0.686 };   // (Termes's)

export function documentStyle(ctx: QuestionContext, doc: SourceName): Style {
  const key = `${ctx.course.id}/${doc}`, hit = styles.get(key);
  if (hit) return hit;
  let style: Style = STYLE;
  if (!mathJaxReady() || ctx.course.config.formulas === false) { styles.set(key, style); return style; }
  const file = path.join(ctx.course.path.cache, "maths-styles", `${doc}.json`);   // (on disk, a course's workers share it)
  const stampNow = stamp(moduleStamp(import.meta.url), ...["glyphs.json", "advances.json", "style.json"].map((f) => fileStamp(path.join(ROOT, "shared", "mathjax", f))),
    fileStamp(ctx.course.pdf(doc)));
  try {
    const kept = JSON.parse(fs.readFileSync(file, "utf8")) as { stamp: string; style: Style };
    if (kept.stamp === stampNow) { styles.set(key, kept.style); return kept.style; }
  } catch { /* none yet */ }
  style = measured(ctx, doc);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const tmp = `${file}.${process.pid}.${Math.random().toString(36).slice(2)}.tmp`;   // (worker threads share a pid)
  fs.writeFileSync(tmp, JSON.stringify({ stamp: stampNow, style }));
  fs.renameSync(tmp, file);
  styles.set(key, style);
  return style;
}

/** the document's style from its formulas: each place kind's median shift moving its parameters, ROUNDS times */
function measured(ctx: QuestionContext, doc: SourceName): Style {
  let style: Style = STYLE;
  const m = ctx.measures(doc), dm = ctx.doc(doc), maths = mathsContext(m, dm.fonts, (ctx.course.config.code_faces ?? []) as never);
  const found: { f: ReturnType<typeof readFormulas>["formulas"][number]; page: number }[] = [];
  for (let p = 0; p < dm.pages; p++) {
    const pg = ctx.page(doc, p), fu = m.furniture[p], g: number[] = [], d: number[] = [];
    for (let k = 0; k < pg.glyphs.n; k++) if (!fu?.glyph[k]) g.push(k);
    for (let i = 0; i < pg.drawings.n; i++) if (!fu?.drawing[i]) d.push(i);
    for (const f of readFormulas({ pg, glyphs: g, drawings: d, ...maths }).formulas) found.push({ f, page: p });
  }
  const typesets = () => found.flatMap(({ f, page }) => {
    const pr = print(f.tree, f.baseline, { size: f.size }), set = settingsOf(f, pr.expect, ctx.page(doc, page), style), t = typeset(pr.tex, set.own, style);
    return t.ok ? [{ f, pr, set, t }] : [];
  });
  for (let round = 0; round < ROUNDS; round++) {
    const shifts: Record<Kind, number[]> = { num: [], den: [], sub: [], sup: [], cramped: [] };
    for (const { f, pr, set, t } of typesets()) {
      const own = places(pr.expect, t, f.size, set.own.num ?? style.number ?? 11 / 12).shifts, at = new Map(own.map((s) => [s.place, s.dy]));
      for (const s of own) {
        if (s.place in PARAMS && s.place !== "cramped") shifts[s.place as Kind].push(s.dy / f.size);
        else if (CRAMPED.test(s.place)) shifts.cramped.push((s.dy - (at.get(s.place.slice(0, -4)) ?? 0)) / f.size);
      }
    }
    const params: Record<string, number> = { ...(style.params ?? {}) };
    let moved = false;
    for (const kind of Object.keys(PARAMS) as Kind[]) {
      if (shifts[kind].length < MIN_PLACES) continue;
      const d = median(shifts[kind]);
      if (Math.abs(d) < KEEP) continue;
      for (const [name, way] of PARAMS[kind]) params[name] = Math.round(((params[name] ?? DEFAULTS[name]!) + way * d) * 1000) / 1000;
      moved = true;
    }
    if (!moved) break;
    style = { ...style, params };
  }
  // its points: by their ink, MathType's operator dot and a text point where its ink gaps hold steadier than its boxes'
  const printed = { "⋅": inkGaps(), point: inkGaps() };
  for (const { f } of found) printedGaps(f.glyphs, f.size, printed);
  const ink = { ...(style.ink ?? {}) } as Record<string, [number, number]>;
  const near = (got: [number, number], had: [number, number] | undefined) => !!had && Math.abs(got[0] - had[0]) < DOT_KEEP && Math.abs(got[1] - had[1]) < DOT_KEEP;
  const op = printed["⋅"], pt = printed.point;
  if (op.ink[0].length >= MIN_PLACES) { const g: [number, number] = [round3(median(op.ink[0])), round3(median(op.ink[1]))]; if (!near(g, ink["⋅"])) ink["⋅"] = g; }
  const spread = (xs: [number[], number[]]) => xs.reduce((sum, v) => sum + quartile(v, 0.75) - quartile(v, 0.25), 0);
  const inkSet = pt.ink[0].length >= MIN_PLACES && spread(pt.box) >= SPREAD && spread(pt.ink) < INK_SHARE * spread(pt.box);
  if (inkSet) ink.point = [round3(median(pt.ink[0])), round3(median(pt.ink[1]))];
  if (JSON.stringify(ink) !== JSON.stringify(style.ink ?? {})) style = { ...style, ink };
  // what is left on their boxes: each kind's median against where the style puts them
  const gaps: Record<"·" | "point", [number[], number[]]> = { "·": [[], []], point: [[], []] };
  for (const { f, pr, t } of typesets()) pointGaps(f.glyphs, pr.expect, t, f.size, gaps);
  const kept = (kind: "·" | "point"): [number, number] | null => {
    const [b, a] = gaps[kind];
    if (b.length < MIN_PLACES) return null;
    const mb = median(b), ma = median(a);
    return Math.abs(mb) >= DOT_KEEP || Math.abs(ma) >= DOT_KEEP ? [round3(mb), round3(ma)] : null;
  };
  const word = kept("·"), point = inkSet ? null : kept("point"), [b0, a0] = style.cdot?.["·"] ?? [0, 0];
  style = { ...style, ...(word ? { cdot: { ...style.cdot, "·": [round3(b0 + word[0]), round3(a0 + word[1])] } } : {}), ...(point ? { point } : {}) };
  // its stretched brackets' spaces: each side's printed step against the drawn, beside what no fit moves
  const sides = new Map<string, number[]>(), grows: number[] = [], inks = new Map<string, number[]>(), steps: number[] = [];
  for (const { f } of found) bracketInk(f.glyphs, print(f.tree, f.baseline, { size: f.size }).expect, f.size, inks);
  if (style.bracket) {                                // (its brackets' ink gaps: each side's, by its neighbour)
    const b = JSON.parse(JSON.stringify(style.bracket)) as NonNullable<Style["bracket"]>;
    let moved = false;
    for (const [key, xs] of inks) {
      const [side, i, kind] = key.split(":") as ["open" | "close", "0" | "1", "letter" | "other"], had = b[side][Number(i) as 0 | 1][kind];
      if (xs.length >= MIN_PLACES && Math.abs(median(xs) - had) >= KEEP) { b[side][Number(i) as 0 | 1][kind] = round3(median(xs)); moved = true; }
    }
    if (moved) style = { ...style, bracket: b };
    const { bracket: _, ...boxed } = style;            // (set so where that puts what stands beside them nearer the print than
    if (bracketMiss(typesets()) > bracketMiss(found.flatMap(({ f, page }) => {   //  their boxes do: the old schemes' brackets not)
      const pr = print(f.tree, f.baseline, { size: f.size }), set = settingsOf(f, pr.expect, ctx.page(doc, page), boxed), t = typeset(pr.tex, set.own, boxed);
      return t.ok ? [{ f, pr, set, t }] : [];
    }))) style = boxed;
  }
  // its operators' ink gaps (MathType's), kept where they set its formulas nearer the print than their boxes do with
  // each formula's fit
  const opInk = new Map<string, [number[], number[]]>();
  for (const { f } of found) operatorInk(f.glyphs, f.size, opInk);
  const inkOf: Record<string, [number, number]> = {};
  for (const [c, [b, a]] of opInk) if (b.length >= MIN_PLACES) inkOf[c] = [round3(median(b)), round3(median(a))];
  if (Object.keys(inkOf).length) {
    const fitted = (st: Style) => found.flatMap(({ f, page }) => {
      const pr = print(f.tree, f.baseline, { size: f.size }), set = settingsOf(f, pr.expect, ctx.page(doc, page), st), first = typeset(pr.tex, set.own, st);
      const own = first.ok ? { ...set.own, ...spacingFit(pr.expect, first, f.size, st) } : set.own, t = typeset(pr.tex, own, st);
      return t.ok ? [{ f, pr, set: { own }, t }] : [];
    });
    const withInk: Style = { ...style, op_ink: inkOf };
    if (formulaMiss(fitted(withInk)) < formulaMiss(fitted(style))) style = withInk;
  }
  const fns: [number[], number[]] = [[], []];
  for (const { f, pr, set, t } of typesets()) {
    const pl = places(pr.expect, t, f.size, set.own.num ?? style.number ?? 11 / 12);
    fenceGaps(f.tree, pr.expect, pl, f.size, grows, style.close_grow?.from ?? 1.2);
    opSides(pl, f.size, sides);
    matrixSteps(pl, f.size, steps);
    functionSteps(pl, t, f.size, fns);
  }
  if (style.fn) {                                       // (a function's name from what stands beside it: its own spacing)
    const fn = style.fn.map((v, k) => (fns[k]!.length >= MIN_PLACES && Math.abs(median(fns[k]!)) >= KEEP ? round3(v + median(fns[k]!)) : v)) as [number, number];
    if (fn[0] !== style.fn[0] || fn[1] !== style.fn[1]) style = { ...style, fn };
  }
  if (style.matrix_gap !== undefined && steps.length >= MIN_PLACES && Math.abs(median(steps)) >= KEEP)   // (its matrices' columns:
    style = { ...style, matrix_gap: round3(style.matrix_gap + median(steps)) };                          //  its own spacing)
  if (style.close_grow && grows.length >= MIN_PLACES && Math.abs(median(grows)) >= GROW_KEEP)   // (what a tall closing bracket holds:
    style = { ...style, close_grow: { ...style.close_grow, per: round3(Math.max(0, style.close_grow.per + median(grows))) } };   //  its document's rate)
  const shift: Record<string, number> = { ...(style.op_shift ?? {}) };
  for (const [c, xs] of sides) if (xs.length >= MIN_PLACES && Math.abs(median(xs)) >= KEEP) shift[c] = round3((shift[c] ?? 0) + median(xs));
  if (Object.keys(shift).length) style = { ...style, op_shift: shift };
  // its radicals: the bar's top over its line where the radicand is short (floor), over the radicand's top where it
  // is tall (over), the sign's foot under the radicand's or its line (foot), as printed
  const floors: number[] = [], overs: number[] = [], feet: number[] = [];
  for (const { f, page } of found) for (const r of rootsOf(f.tree)) {
    const pg = ctx.page(doc, page), top = barTopOf(r, pg), body = inkTop(r.body);
    if (top === null || body === null) continue;
    const bar = (f.baseline - top) / f.size, radicand = (f.baseline - body) / f.size;
    (radicand < SURD_TALL ? floors : overs).push(radicand < SURD_TALL ? bar : bar - radicand);
    if (r.sign) feet.push((r.sign.ink[3] - Math.max(f.baseline, inkFoot(r.body) ?? f.baseline)) / f.size);
  }
  if (style.surd) {
    const surd = { ...style.surd }, own = (xs: number[], had: number) => (xs.length >= MIN_PLACES && Math.abs(median(xs) - had) >= KEEP ? round3(median(xs)) : had);
    surd.floor = own(floors, surd.floor); surd.over = own(overs, surd.over); surd.foot = own(feet, surd.foot);
    if (JSON.stringify(surd) !== JSON.stringify(style.surd)) style = { ...style, surd };
  }
  return style;
}

/** a printed radical's bar top (pt, y down): its sign's top, or its drawn bar's where higher */
function barTopOf(r: Extract<MathNode, { k: "sqrt" }>, pg: PageModel): number | null {
  const tops = [...(r.sign ? [r.sign.ink[1]] : []), ...r.bar.map((i) => pg.drawings.box[4 * i + 1]!)];
  return tops.length ? Math.min(...tops) : null;
}

/** a row's ink top (pt, y down): its glyphs' and constructs', its scripts' */
function inkTop(row: Row | undefined): number | null {
  let top = Infinity;
  for (const a of row?.atoms ?? []) {
    if (a.base) top = Math.min(top, isCon(a.base) ? (a.base.ink ?? a.base.box)[1] : a.base.ink[1]);
    for (const s of [a.sup, a.presup]) { const t = inkTop(s); if (t !== null) top = Math.min(top, t); }
  }
  return top < Infinity ? top : null;
}

/** a row's ink foot (pt, y down): its glyphs' and constructs', its subscripts' */
function inkFoot(row: Row | undefined): number | null {
  let foot = -Infinity;
  for (const a of row?.atoms ?? []) {
    if (a.base) foot = Math.max(foot, isCon(a.base) ? (a.base.ink ?? a.base.box)[3] : a.base.ink[3]);
    for (const s of [a.sub, a.presub]) { const t = inkFoot(s); if (t !== null) foot = Math.max(foot, t); }
  }
  return foot > -Infinity ? foot : null;
}

/** the radicals on a formula's line: its rows' and its brackets' (not a script's, a fraction's or another radical's) */
function* rootsOf(node: MathNode): Generator<Extract<MathNode, { k: "sqrt" }>> {
  if ("atoms" in node) {
    for (const a of node.atoms) if (a.base && isCon(a.base)) yield* rootsOf(a.base.node);
  } else if (node.k === "sqrt") yield node;
  else if (node.k === "fence") yield* rootsOf(node.body);
}

/** each printed bracket beside an ordinary in one place (no operator or relation: the fit's; a sign just inside an
 *  opening one is unary): the gap from one's ink to the other's, em, by "side:index:kind" (open 0 before it, 1
 *  inside; close 0 inside, 1 after; the neighbour a letter or other) */
function bracketInk(glyphs: readonly MG[], expect: readonly Expect[], size: number, out: Map<string, number[]>): void {
  const at = new Map(glyphs.filter((g) => g.k >= 0).map((g) => [g.k, g])), ex = [...expect].sort((a, b) => a.x - b.x);
  const spaced = (c: string) => SPACED.test(c), kind = (c: string) => (/\p{L}/u.test(c) ? "letter" : "other");
  for (let i = 1; i < ex.length; i++) {
    const a = ex[i - 1]!, b = ex[i]!, ga = at.get(a.k), gb = at.get(b.k);
    if (!ga || !gb || a.place !== b.place) continue;
    const key = OPENS.includes(a.c) ? (spaced(b.c) && !"−-+±".includes(b.c) ? null : `open:1:${kind(b.c)}`)
      : CLOSES.includes(b.c) ? (spaced(a.c) ? null : `close:0:${kind(a.c)}`)
      : OPENS.includes(b.c) ? (spaced(a.c) ? null : `open:0:${kind(a.c)}`)
      : CLOSES.includes(a.c) ? (spaced(b.c) ? null : `close:1:${kind(b.c)}`) : null;
    if (key) (out.get(key) ?? out.set(key, []).get(key)!).push((gb.ink[0] - ga.ink[2]) / size);
  }
}
const OPENS = "([", CLOSES = ")]";

/** each step into a function's name from an operand before it and out of it to its argument (on one line, over
 *  MathJax's function application; an argument but a bracket: that by its ink): printed less drawn, em */
function functionSteps(pl: ReturnType<typeof places>, t: Typeset, size: number, out: [number[], number[]]): void {
  if (!pl.same || !t.glyphs.some((g) => g.c === "\u2061")) return;
  const line = pl.pairs.filter((p) => p.place === "").sort((a, b) => a.px - b.px);
  const drawn = [...byPlace(t.glyphs.map((g) => ({ c: g.c, place: g.place, x: g.x * size, y: g.y * size, s: g.s })), size).get("") ?? []];
  const marks = t.glyphs.filter((g) => g.place === "" && g.c === "\u2061").map((g) => g.x * size);   // (pt, as drawn's)
  if (drawn.length !== line.length) return;
  const upright = (k: number) => /^[a-z]$/.test(t.glyphs.find((g) => g.place === "" && Math.abs(g.x * size - drawn[k]!.x) < 1e-6)?.c ?? "");
  for (const x of marks) {
    const last = drawn.findLastIndex((g) => g.x < x - 1e-6);
    if (last < 0) continue;
    if (last + 1 < line.length && !OPENS.includes(line[last + 1]!.c)) out[1].push((line[last + 1]!.dx - line[last]!.dx) / size);
    let first = last;
    while (first > 0 && upright(first - 1)) first--;
    const a = line[first - 1];
    if (a && /[\p{L}\p{Nd})\]]/u.test(a.c) && !upright(first - 1)) out[0].push((line[first]!.dx - a.dx) / size);
  }
}

/** each step in a matrix from a row's column to the next (its last glyph to the next's first): printed less drawn, em */
function matrixSteps(pl: ReturnType<typeof places>, size: number, out: number[]): void {
  if (!pl.same) return;
  const cells = new Map<string, typeof pl.pairs>();
  for (const p of pl.pairs) if (/row\d+\/col\d+$/.test(p.place)) (cells.get(p.place) ?? cells.set(p.place, []).get(p.place)!).push(p);
  for (const [place, ps] of cells) {
    const m = /^(.*)\/col(\d+)$/.exec(place)!, next = cells.get(`${m[1]}/col${Number(m[2]) + 1}`);
    if (!next) continue;
    const a = ps.reduce((x, y) => (y.px > x.px ? y : x)), b = next.reduce((x, y) => (y.px < x.px ? y : x));
    out.push((b.dx - a.dx) / size);
  }
}

/** how far from where printed the drawing sets each glyph from the one before it (em, summed over the document; its
 *  drift from the formula's first instead leaves AH Mathematics 34 formulas worse off) */
function formulaMiss(sets: readonly { f: { size: number }; pr: { expect: readonly Expect[] }; set: { own: { num?: number } }; t: Typeset }[]): number {
  let miss = 0;
  for (const { f, pr, set, t } of sets) {
    const pl = places(pr.expect, t, f.size, set.own.num ?? STYLE.number ?? 11 / 12);
    if (!pl.same) continue;
    const ps = [...pl.pairs].sort((a, b) => a.px - b.px);
    for (let i = 1; i < ps.length; i++) if (ps[i - 1]!.place === ps[i]!.place) miss += Math.abs(ps[i]!.dx - ps[i - 1]!.dx) / f.size;
  }
  return miss;
}

/** each printed relation or binary operator between two operands on its line (a letter, a digit, a bracket closing
 *  before it or opening after it, at its size or so): the gaps from their ink to its, em, by character */
function operatorInk(glyphs: readonly MG[], size: number, out: Map<string, [number[], number[]]>): void {
  const gs = glyphs.filter((g) => g.k >= 0 && g.dir === 0).sort((a, b) => a.x - b.x);
  for (let i = 1; i + 1 < gs.length; i++) {
    const a = gs[i - 1]!, o = gs[i]!, b = gs[i + 1]!;
    if (!OPERATORS_INK.includes(o.c) || !/^[\p{L}\d)\]]$/u.test(a.c) || !/^[\p{L}\d(\[]$/u.test(b.c)) continue;
    if (Math.abs(a.y - o.y) > 1 || Math.abs(b.y - o.y) > 1 || a.size < 0.8 * o.size || b.size < 0.8 * o.size) continue;
    const e = out.get(o.c) ?? out.set(o.c, [[], []]).get(o.c)!;
    e[0].push((o.ink[0] - a.ink[2]) / size); e[1].push((b.ink[0] - o.ink[2]) / size);
  }
}
const OPERATORS_INK = "=+−×÷±<>≤≥≈";

/** how far from where printed the drawing sets what stands beside its brackets (em, summed over the document) */
function bracketMiss(sets: readonly { f: { size: number }; pr: { expect: readonly Expect[] }; set: { own: { num?: number } }; t: Typeset }[]): number {
  let miss = 0;
  for (const { f, pr, set, t } of sets) {
    const pl = places(pr.expect, t, f.size, set.own.num ?? STYLE.number ?? 11 / 12);
    if (!pl.same) continue;
    const ps = [...pl.pairs].sort((a, b) => a.px - b.px);
    for (let i = 1; i < ps.length; i++) {
      const a = ps[i - 1]!, b = ps[i]!;
      if (a.place === b.place && (OPENS + CLOSES).split("").some((c) => a.c === c || b.c === c)) miss += Math.abs(b.dx - a.dx) / f.size;
    }
  }
  return miss;
}

/** each stretched bracket pair of a formula read and typeset alike (a fence of one line): the printed step from what
 *  stands before each bracket to it, and from it to what follows, less the drawn (em); where the neighbour is no
 *  operator or relation (each formula's own fit moves their spaces) */
function fenceGaps(tree: MathNode, expect: readonly Expect[], pl: ReturnType<typeof places>, size: number, grows: number[], from: number): void {
  if (!pl.same || !expect.length) return;
  const x0 = Math.min(...expect.map((e) => e.x)), pairs = [...pl.pairs].sort((a, b) => a.px - b.px);
  const at = (k: number) => { const e = expect.find((x) => x.k === k); return e ? pairs.findIndex((p) => p.c === e.c && Math.abs(p.px - (e.x - x0)) < 0.05) : -1; };
  const free = (i: number) => i >= 0 && i < pairs.length && !SPACED.test(pairs[i]!.c);
  const step = (a: number, b: number) => (free(a) && free(b) && pairs[a]!.place === pairs[b]!.place ? (pairs[b]!.dx - pairs[a]!.dx) / size : null);
  void step;
  for (const n of fencesOf(tree)) {
    const c = n.close?.glyphs[0] ? at(n.close.glyphs[0].k) : -1;
    const h = (n.close?.height ?? 0) / size;            // (a tall one's: what it holds whatever its place, by its height past from)
    if (c > 0 && h >= from + GROW_LEVER && free(c - 1)) grows.push((pairs[c]!.dx - pairs[c - 1]!.dx) / size / (h - from));
  }
}
const GROW_LEVER = 0.4, GROW_KEEP = 0.005;   // (em of height past close_grow's from a bracket measured needs; em an em)
const SPACED = /^[+−\-–×±∓÷=<>≤≥≈≠∈∉→⇌]$/u;   // (an operator or relation: its space each formula's fit sets)

/** each operator or relation between two operands in its place: how far right of where it is drawn it printed, against
 *  the middle of its gaps (half its printed step before less the drawn, less the same after: the fit sets the rest) */
function opSides(pl: ReturnType<typeof places>, size: number, out: Map<string, number[]>): void {
  if (!pl.same) return;
  const ps = [...pl.pairs].sort((a, b) => a.px - b.px);
  for (let i = 1; i + 1 < ps.length; i++) {
    const a = ps[i - 1]!, o = ps[i]!, b = ps[i + 1]!;
    if (!SPACED.test(o.c) || SPACED.test(a.c) || SPACED.test(b.c) || a.place !== o.place || b.place !== o.place) continue;
    (out.get(o.c) ?? out.set(o.c, []).get(o.c)!).push(((o.dx - a.dx) - (b.dx - o.dx)) / 2 / size);
  }
}

/** a tree's fences of one line (a pile's or a matrix's brackets are spaced otherwise) */
function* fencesOf(t: Item | MathNode | null | undefined): Generator<Extract<MathNode, { k: "fence" }>> {
  if (!t) return;
  if ("kind" in t) { if (t.kind === "c") yield* fencesOf(t.node); return; }
  switch (t.k) {
    case "row": for (const a of t.atoms) for (const x of [a.presup, a.presub, a.base, a.sub, a.sup]) yield* fencesOf(x); return;
    case "frac": case "case": yield* fencesOf(t.num); yield* fencesOf(t.den); return;
    case "sqrt": yield* fencesOf(t.index); yield* fencesOf(t.body); return;
    case "over": case "vec": yield* fencesOf(t.body); return;
    case "fence": if (!t.rows?.length) yield t; yield* fencesOf(t.body); return;
    case "matrix": for (const row of t.cells) for (const c of row) yield* fencesOf(c); return;
    case "bigop": yield* fencesOf(t.lower); yield* fencesOf(t.upper); return;
    case "arrow": yield* fencesOf(t.over); yield* fencesOf(t.under); return;
  }
}

/** MathType's operator dot: Symbol's, set apart from its digits (one set tight is a point, as the printer prints it) */
const operatorDot = (a: MG, d: MG, b: MG) => (d.family === "symbol" || d.family === "maths-extra")
  && !(d.box[0] - a.box[2] < TIGHT * d.size && b.box[0] - d.box[2] < TIGHT * d.size);
const quartile = (xs: readonly number[], p: number) => [...xs].sort((a, b) => a - b)[Math.floor(p * (xs.length - 1))]!;
const inkGaps = () => ({ ink: [[], []] as [number[], number[]], box: [[], []] as [number[], number[]] });

/** each printed point between two digits (on one line): the gaps from its digits' ink to its own and from their boxes
 *  to its box, in its formula's em, by its kind: MathType's operator dot (Symbol's) or a text face's point */
function printedGaps(glyphs: readonly MG[], size: number, out: Record<"⋅" | "point", ReturnType<typeof inkGaps>>): void {
  const gs = glyphs.filter((g) => g.k >= 0 && g.dir === 0).sort((a, b) => a.x - b.x);
  for (let i = 1; i + 1 < gs.length; i++) {
    const a = gs[i - 1]!, d = gs[i]!, b = gs[i + 1]!;
    if (!POINTS.includes(canon(d.c)) || !isDigit(a.c) || !isDigit(b.c) || Math.abs(a.y - b.y) > 0.5 || Math.abs(a.y - d.y) > 0.5) continue;
    if (d.family === "word-maths") continue;
    const e = out[operatorDot(a, d, b) ? "⋅" : "point"];
    e.ink[0].push((d.ink[0] - a.ink[2]) / size); e.ink[1].push((b.ink[0] - d.ink[2]) / size);
    e.box[0].push((d.box[0] - a.box[2]) / size); e.box[1].push((b.box[0] - d.box[2]) / size);
  }
}

const round3 = (v: number) => Math.round(v * 1000) / 1000;

export function styleEntry(st: Style): { params: Record<string, number>; ink?: Style["ink"]; cdot?: Style["cdot"]; point?: [number, number]; stretch_pad?: Style["stretch_pad"];
  op_shift?: Record<string, number>; bracket?: Style["bracket"]; op_ink?: Style["op_ink"]; close_grow?: Style["close_grow"]; matrix_gap?: number; surd?: Style["surd"]; fn?: [number, number] } {
  return { params: st.params ?? {}, ...(st.ink !== STYLE.ink ? { ink: st.ink } : {}), ...(st.cdot !== STYLE.cdot ? { cdot: st.cdot } : {}),
    ...(st.point ? { point: st.point } : {}), ...(st.stretch_pad !== STYLE.stretch_pad ? { stretch_pad: st.stretch_pad } : {}), ...(st.op_shift ? { op_shift: st.op_shift } : {}),
    ...(st.bracket !== STYLE.bracket ? { bracket: st.bracket ?? null } : {}), ...(st.op_ink ? { op_ink: st.op_ink } : {}), ...(st.close_grow !== STYLE.close_grow ? { close_grow: st.close_grow } : {}),
    ...(st.matrix_gap !== STYLE.matrix_gap ? { matrix_gap: st.matrix_gap } : {}), ...(st.surd !== STYLE.surd ? { surd: st.surd } : {}), ...(st.fn !== STYLE.fn ? { fn: st.fn } : {}) };
}
const POINTS = "·.";

/** each decimal point's (a point between two digits in one place, read and typeset alike) printed steps from the digit
 *  before it and to the digit after, less the drawn ones, in its place's em: Word's operator dot (·), or a text
 *  face's point */
function pointGaps(glyphs: readonly MG[], expect: readonly Expect[], t: Typeset, size: number, out: Record<"·" | "point", [number[], number[]]>): void {
  const at = new Map(glyphs.filter((g) => g.k >= 0).map((g) => [g.box[0].toFixed(3), g]));   // (a printed glyph by its place:
  const want = byPlace(expect.map((e) => ({ c: e.c, place: e.place, x: e.x, y: e.dy, s: e.share })), size);   //  its origin)
  const got = byPlace(t.glyphs.map((g) => ({ c: g.c, place: g.place, x: g.x * size, y: g.y * size, s: g.s })), size);
  for (const [p, ws] of want) {
    const gs = got.get(p);
    if (!gs || gs.map((g) => g.c).join("") !== ws.map((g) => g.c).join("")) continue;
    for (let k = 1; k + 1 < ws.length; k++) {
      const [prev, pt, next] = [k - 1, k, k + 1].map((j) => at.get(ws[j]!.x.toFixed(3)));
      if (!pt || !prev || !next || !POINTS.includes(ws[k]!.c) || !isDigit(prev.c) || !isDigit(next.c)) continue;
      if (operatorDot(prev, pt, next)) continue;     // (MathType's: by its ink)
      const kind = pt.family === "word-maths" ? "·" : "point";
      const em = size * (gs[k]!.s ?? 1);
      out[kind][0].push(((ws[k]!.x - ws[k - 1]!.x) - (gs[k]!.x - gs[k - 1]!.x)) / em);
      out[kind][1].push(((ws[k + 1]!.x - ws[k]!.x) - (gs[k + 1]!.x - gs[k]!.x)) / em);
    }
  }
}
