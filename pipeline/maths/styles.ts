// A document's equation style (docs/converter/4_formulas.md, "A document's equation style"): where its formulas' parts
// stand against where MathJax's style sets them. Every formula of the document is read (each page's glyphs and drawings
// but its furniture), typeset with the style, and paired glyph by glyph (maths/places.ts); each place kind's median
// shift (a numerator, a denominator, a first-level subscript or superscript, MIN_PLACES of them at least, beyond KEEP
// em) moves the font parameter that sets it, twice over (MathJax takes the larger of several rules, so one step can
// fall short). Old schemes set their subscripts 0.12 em higher than the style; modern schemes their superscripts 0.03
// em lower (Higher Physics). Its decimal points (MIN_PLACES of a kind, kept DOT_KEEP em or more from the style's):
// MathType sets its operator dot, Symbol's ⋅, by its ink, a gap from its digits' ink that each document has its own of
// (its spacing preferences: 0.17-0.23 em; ink["⋅"]); a text face's point sits on its box (point: a Word scheme's Times
// middle dot condensed 0.09 em into its digits), but where its ink gaps vary less than its box's (INK_SHARE) by its ink
// too (ink.point: the 2019-20 schemes' Trebuchet MS middle dot); Word's Cambria Math · on its box (cdot["·"]). Its
// brackets' ink gaps (bracket, each side's by its neighbour, MIN_PLACES of a side, KEEP em or more from the style's),
// kept where they set what stands beside them nearer the print than their boxes do (a stretched bracket's spaces,
// stretch_pad, are fitted to the printed ink by tools/fit-fences.ts, as the shared style's). Its operators' ink gaps
// (op_ink), kept where they set its formulas nearer the print. Its operators' places in their gaps (op_shift, by character, MIN_PLACES and KEEP em the same): MathType sets an "=" or "×" up to
// 0.03 em right of the gaps' middle in the Physics papers, AH Mathematics' "=" on it; each formula's fit sets the gaps'
// size. (A tall bracket's inside spaces are fitted to the printed ink, tools/fit-fences.ts: no glyph's place says them,
// MathType's tall glyphs and pieces placed otherwise than MathJax's.) Its powers in a denominator or under a radical
// (sup3), against what holds them: MathType sets them as on a line (the shared style's), the 2007 scheme lower, as
// TeX's cramped style. Its fractions in powers (script_frac), by the power's base: each part's and its bar's shift
// over where TeX's rules set them, and the bars' thickness, MathType stacking them apart and higher. Its radicals (surd), as printed: the bar's top over its line over a radicand under SURD_TALL
// (floor: MathType's sign at its normal size, 0.93-0.99 em, the 2010-12 schemes' 0.83-0.84), over a taller radicand's
// top (over), the sign's foot under the radicand's or its line (foot).
//   documentStyle(ctx, doc) -> Style: once a course run a document (kept in the course's cache, stamped by this code,
//     MathJax's tables and packages, the document's stamp (pdf/raw.ts docStamp), course.json, the vocabulary and
//     sqa-font's metrics); the shared style where MathJax is not started, the course reads no formulas
//     or nothing moves
//   styleEntry(style) -> {params, ink?, cdot?, point?, stretch_pad?, op_shift?, bracket?, op_ink?, matrix_gap?, surd?, script_frac?}:
//     as a question carries it (maths_styles), each where its own

import fs from "node:fs";
import path from "node:path";
import { isAlnum, isDigit } from "../core/chars.ts";
import { canonical, writeAtomic } from "../core/json.ts";
import { median } from "../core/stats.ts";
import { ROOT } from "../core/root.ts";
import { DATA, fileStamp, moduleStamp, stamp } from "../core/stamp.ts";
import type { SourceName } from "../core/course.ts";
import type { QuestionContext } from "../run/context.ts";
import type { PageModel } from "../pdf/page.ts";
import { docStamp } from "../pdf/raw.ts";
import { canon } from "./canon.ts";
import { mathsContext, readFormulas, type FormulaRead } from "./formulas.ts";
import { print, TIGHT } from "./latex.ts";
import { mathJaxReady, numberShare, STYLE, typeset, type Style, type Typeset } from "./mathjax.ts";
import { pushTo } from "./items.ts";
import { drawnPlaces, places, printedPlaces } from "./places.ts";
import { settingsOf, spacingFit } from "./settings.ts";
import { isCon, type Con, type Expect, type MathNode, type MG, type Row } from "./tree.ts";

const MIN_PLACES = 5;               // a place kind measured fewer times leaves its parameter as it is
const KEEP = 0.01;                  // em: a median shift smaller than this moves nothing
const DOT_KEEP = 0.02;              // em: decimal points set this much further from (or nearer to) a digit keep their own
const INK_SHARE = 0.5;              // a document's points whose ink gaps spread less than this share of their boxes' gaps
                                    // are set by their ink (the spreads: quartile ranges, before and after summed)
const SPREAD = 0.03;                // em: unless their boxes' spread less than this (set by their boxes, whatever the ink)
const ROUNDS = 2;
const SURD_TALL = 0.78;             // em: a radicand reaching this high over its line sets its bar by its top (MathType's
                                    // normal sign holds x-height letters, digits and capitals under one bar height)

const styles = new Map<string, Style>();
const MATHJAX_PACKAGES = ["mathjax", "@mathjax/mathjax-termes-font"];   // (whose versions the measured style depends on)

type Kind = "num" | "den" | "sub" | "sup" | "cramped";
/** each kind's parameters and the way a part printed lower (shift > 0) moves them (cramped: a power in a denominator or
 *  under a radical, against what holds it: TeX sets it lower, sup3, MathType as on a line, the shared style's) */
const PARAMS: Readonly<Record<Kind, [string, 1 | -1][]>> = {
  num: [["num1", -1]], den: [["denom1", 1]], sub: [["sub1", 1], ["sub2", 1]], sup: [["sup1", -1], ["sup2", -1]], cramped: [["sup3", -1]],
};
const CRAMPED = /(^|\/)(den|rad)\/sup$/;
/** a fraction's parts on the formula's line: num1 and denom1 place a display fraction's (\dfrac), measured on those
 *  alone; a fraction in the line (\frac) is placed by num2 and denom2, its shifts no measure of them (old Higher
 *  Mathematics 2013's scheme: 75 in the line, 27 display; pooled, num1 went to 1.0 and denom1 to 1.09, its display
 *  fractions' parts drawn 0.27 and 0.29 em further out than printed) */
const FRACTION_PARTS = ["num", "den"];
const DEFAULTS: Readonly<Record<string, number>> = { sup1: 0.413, sup2: 0.363, sup3: 0.289, sub1: 0.15, sub2: 0.247, num1: 0.676, denom1: 0.686 };   // (Termes's)

const OPENS = "([", CLOSES = ")]";
const OPERATORS_INK = "=+−×÷±<>≤≥≈";
const SPACED = /^[+−\-–×±∓÷=<>≤≥≈≠∈∉→⇌]$/u;   // (an operator or relation: its space each formula's fit sets)
const POINTS = "·.";

export function documentStyle(ctx: QuestionContext, doc: SourceName): Style {
  const key = `${ctx.course.id}/${doc}`, hit = styles.get(key);
  if (hit) return hit;
  let style: Style = STYLE;
  if (!mathJaxReady() || ctx.course.config.formulas === false) { styles.set(key, style); return style; }
  const file = path.join(ctx.course.path.cache, "maths-styles", `${doc}.json`);   // (on disk, a course's workers share it)
  const stampNow = stamp(moduleStamp(import.meta.url), ...["glyphs.json", "advances.json", "style.json"].map((f) => fileStamp(path.join(ROOT, "shared", "mathjax", f))),
    docStamp(ctx.course.pdf(doc), ctx.names()), fileStamp(path.join(ctx.course.dir, "course.json")), fileStamp(DATA.vocabulary), fileStamp(DATA.metrics),
    // the document's model, course.json's code faces, the measures' inputs, MathJax's and its font's versions
    ...MATHJAX_PACKAGES.map((p) => fileStamp(path.join(ROOT, "node_modules", ...p.split("/"), "package.json"))));
  try {
    const kept = JSON.parse(fs.readFileSync(file, "utf8")) as { stamp: string; style: Style };
    if (kept.stamp === stampNow) { styles.set(key, kept.style); return kept.style; }
  } catch { /* none yet */ }
  style = measured(ctx, doc);
  writeAtomic(file, JSON.stringify({ stamp: stampNow, style }));
  styles.set(key, style);
  return style;
}

/** a document's formulas, as each stage of its style measures them */
interface Measuring { found: { f: FormulaRead; page: number }[]; prints: Map<FormulaRead, ReturnType<typeof print>>; page: (p: number) => PageModel }

/** every formula typeset in a style with its own settings; those MathJax sets */
const typesetsIn = (d: Measuring, style: Style) => d.found.flatMap(({ f, page }) => {
  const pr = d.prints.get(f)!, set = settingsOf(f, pr.expect, d.page(page), style, pr.tex), t = typeset(pr.tex, set.own, style);
  return t.ok ? [{ f, pr, set, t }] : [];
});

/** the same with each formula's operators spaced by its own fit */
const fittedIn = (d: Measuring, style: Style) => d.found.flatMap(({ f, page }) => {
  const pr = d.prints.get(f)!, set = settingsOf(f, pr.expect, d.page(page), style, pr.tex), first = typeset(pr.tex, set.own, style);
  const own = first.ok ? { ...set.own, ...spacingFit(pr.expect, first, f.size, style) } : set.own, t = typeset(pr.tex, own, style);
  return t.ok ? [{ f, pr, set: { own }, t }] : [];
});

/** each place kind's median shift moving its parameters, ROUNDS times */
function withParams(d: Measuring, start: Style): Style {
  let style = start;
  for (let round = 0; round < ROUNDS; round++) {
    const shifts: Record<Kind, number[]> = { num: [], den: [], sub: [], sup: [], cramped: [] };
    for (const { f, pr, set, t } of typesetsIn(d, style)) {
      const own = places(pr.expect, t, f.size, set.own.num ?? numberShare(style)).shifts, at = new Map(own.map((s) => [s.place, s.dy]));
      for (const s of own) {
        if (FRACTION_PARTS.includes(s.place) && pr.fractions.get("") !== "display") continue;
        if (s.place in PARAMS && s.place !== "cramped") shifts[s.place as Kind].push(s.dy / f.size);
        else if (CRAMPED.test(s.place)) shifts.cramped.push((s.dy - (at.get(s.place.slice(0, -4)) ?? 0)) / f.size);
      }
    }
    const params: Record<string, number> = { ...(style.params ?? {}) };
    let moved = false;
    for (const kind of Object.keys(PARAMS) as Kind[]) {
      if (shifts[kind].length < MIN_PLACES) continue;
      const m = median(shifts[kind]);
      if (Math.abs(m) < KEEP) continue;
      for (const [name, way] of PARAMS[kind]) params[name] = Math.round(((params[name] ?? DEFAULTS[name]!) + way * m) * 1000) / 1000;
      moved = true;
    }
    if (!moved) break;
    style = { ...style, params };
  }
  return style;
}

/** its points: by their ink, MathType's operator dot and a text point where its ink gaps hold steadier than its boxes'; what
 *  is left on their boxes, each kind's median against where the style puts them */
function withPoints(d: Measuring, start: Style): Style {
  let style = start;
  const printed = { "⋅": inkGaps(), point: inkGaps() };
  for (const { f } of d.found) printedGaps(f.glyphs, f.size, printed);
  const ink = { ...(style.ink ?? {}) } as Record<string, [number, number]>;
  const near = (got: [number, number], had: [number, number] | undefined) => !!had && Math.abs(got[0] - had[0]) < DOT_KEEP && Math.abs(got[1] - had[1]) < DOT_KEEP;
  const op = printed["⋅"], pt = printed.point;
  if (op.ink[0].length >= MIN_PLACES) { const g: [number, number] = [round3(median(op.ink[0])), round3(median(op.ink[1]))]; if (!near(g, ink["⋅"])) ink["⋅"] = g; }
  const spread = (xs: [number[], number[]]) => xs.reduce((sum, v) => sum + quartile(v, 0.75) - quartile(v, 0.25), 0);
  const inkSet = pt.ink[0].length >= MIN_PLACES && spread(pt.box) >= SPREAD && spread(pt.ink) < INK_SHARE * spread(pt.box);
  if (inkSet) ink.point = [round3(median(pt.ink[0])), round3(median(pt.ink[1]))];
  if (JSON.stringify(ink) !== JSON.stringify(style.ink ?? {})) style = { ...style, ink };
  const gaps: Record<"·" | "point", [number[], number[]]> = { "·": [[], []], point: [[], []] };
  for (const { f, pr, t } of typesetsIn(d, style)) pointGaps(f.glyphs, pr.expect, t, f.size, gaps);
  const kept = (kind: "·" | "point"): [number, number] | null => {
    const [b, a] = gaps[kind];
    if (b.length < MIN_PLACES) return null;
    const mb = median(b), ma = median(a);
    return Math.abs(mb) >= DOT_KEEP || Math.abs(ma) >= DOT_KEEP ? [round3(mb), round3(ma)] : null;
  };
  const word = kept("·"), point = inkSet ? null : kept("point"), [b0, a0] = style.cdot?.["·"] ?? [0, 0];
  return { ...style, ...(word ? { cdot: { ...style.cdot, "·": [round3(b0 + word[0]), round3(a0 + word[1])] } } : {}), ...(point ? { point } : {}) };
}

/** its brackets' ink gaps, each side's by its neighbour (letter or other), kept where that puts what stands beside them nearer
 *  the print than their boxes do: the old schemes' brackets not */
function withBrackets(d: Measuring, start: Style): Style {
  if (!start.bracket) return start;
  let style = start;
  const inks = new Map<string, number[]>();
  for (const { f } of d.found) bracketInk(f.glyphs, d.prints.get(f)!.expect, f.size, inks);
  const b = JSON.parse(JSON.stringify(style.bracket)) as NonNullable<Style["bracket"]>;
  let moved = false;
  for (const [key, xs] of inks) {
    const [side, i, kind] = key.split(":") as ["open" | "close", "0" | "1", "letter" | "other"], had = b[side][Number(i) as 0 | 1][kind];
    if (xs.length >= MIN_PLACES && Math.abs(median(xs) - had) >= KEEP) { b[side][Number(i) as 0 | 1][kind] = round3(median(xs)); moved = true; }
  }
  if (moved) style = { ...style, bracket: b };
  const { bracket: _, ...boxed } = style;
  return bracketMiss(typesetsIn(d, style)) > bracketMiss(typesetsIn(d, boxed)) ? boxed : style;
}

/** its operators' ink gaps (MathType's), kept where they set its formulas nearer the print than their boxes do with each
 *  formula's fit */
function withOperatorInk(d: Measuring, style: Style): Style {
  const opInk = new Map<string, [number[], number[]]>();
  for (const { f } of d.found) operatorInk(f.glyphs, f.size, opInk);
  const inkOf: Record<string, [number, number]> = {};
  for (const [c, [b, a]] of opInk) if (b.length >= MIN_PLACES) inkOf[c] = [round3(median(b)), round3(median(a))];
  if (!Object.keys(inkOf).length) return style;
  const withInk: Style = { ...style, op_ink: inkOf };
  return formulaMiss(fittedIn(d, withInk)) < formulaMiss(fittedIn(d, style)) ? withInk : style;
}

/** its matrices' columns, its own spacing, and its operators' places in their gaps */
function withPlaces(d: Measuring, start: Style): Style {
  let style = start;
  const sides = new Map<string, number[]>(), steps: number[] = [];
  for (const { f, pr, set, t } of typesetsIn(d, style)) {
    const pl = places(pr.expect, t, f.size, set.own.num ?? numberShare(style));
    opSides(pl, f.size, sides);
    matrixSteps(pl, f.size, steps);
  }
  if (style.matrix_gap !== undefined && steps.length >= MIN_PLACES && Math.abs(median(steps)) >= KEEP) style = { ...style, matrix_gap: round3(style.matrix_gap + median(steps)) };
  const shift: Record<string, number> = { ...(style.op_shift ?? {}) };
  for (const [c, xs] of sides) if (xs.length >= MIN_PLACES && Math.abs(median(xs)) >= KEEP) shift[c] = round3((shift[c] ?? 0) + median(xs));
  return Object.keys(shift).length ? { ...style, op_shift: shift } : style;
}

const SCRIPT_PART = /(^|\/)(sup|sub|over|under)\/(num|den)$/;   // a place: a fraction's part in a script or a limit
const SCRIPT_RULE = /(^|\/)(sup|sub|over|under)$/;              // a rule drawn in one
type ScriptKind = "sup" | "close" | "sub" | "over" | "under";
// (fitted in powers only: TeX raises a power from its foot, so its box grown by its parts leaves it where it is; a
//  subscript and a limit are placed by their boxes, each round's growth moving them further, AH Mathematics 2018 MS's
//  lower limits fitted 0.48 em down in two rounds)
const POWERS = ["sup", "close"] as const;
/** its fractions in powers (x^{3/2}; a subscript's and a limit's measured, not moved: POWERS), each position on its own
 *  (TeX places each by its own rules), a power on a letter or digit (sup) apart from one on a closing bracket (close: raised by the
 *  bracket's height or close_sup, its fractions near print already, median 0.4 pt short against a letter's 3.4): each
 *  part's median shift up from where TeX's rules set it, its bar's (printed against drawn, paired along where a formula
 *  prints and draws as many in that position), from formulas whose fractions in that place are all of one kind, ROUNDS
 *  times, MIN_PLACES of each at least and KEEP em off what the style has; and its bars' printed thickness. MathType leaves a script fraction's parts 0.3-0.4 of their
 *  size from its bar where TeX's \tfrac hugs them to a full-size one, and sets the whole higher (N5 Mathematics 2021
 *  Q15's 16^(3/2): numerator, bar and denominator 2.7, 1.6 and 1.4 pt over MathJax's, its bar 0.3 pt thick to 0.7) */
function withScriptFractions(d: Measuring, start: Style): Style {
  let style = start;
  const thick: number[] = [];
  for (const { f, page } of d.found) for (const { c } of scriptFractions(f.tree, undefined)) {
    const ds = d.page(page).drawings, bars = (c.node as Extract<MathNode, { k: "frac" }>).bar;
    for (const i of bars) thick.push((ds.stroke[i]! >= 0 && ds.fill[i] === -1 ? ds.width[i]! : ds.box[4 * i + 3]! - ds.box[4 * i + 1]!) / f.size);
  }
  for (let round = 0; round < ROUNDS; round++) {
    const got: Record<ScriptKind, [number[], number[], number[]]> = { sup: [[], [], []], close: [[], [], []], sub: [[], [], []], over: [[], [], []], under: [[], [], []] };
    for (const { f, page } of d.found) {
      const pr = d.prints.get(f)!, set = settingsOf(f, pr.expect, d.page(page), style, pr.tex), t = typeset(pr.tex, set.own, style);
      if (!t.ok) continue;
      const all = [...scriptFractions(f.tree, undefined)], one = (place: string) => {   // (the kind of all its fractions in that place)
        const ks = new Set(all.filter((x) => (x.kind === "close" || x.kind === null ? "sup" : x.kind) === place).map((x) => x.kind));   // (none: a power's)
        return ks.size === 1 && !ks.has(null) ? [...ks][0]! : null;
      };
      for (const sh of places(pr.expect, t, f.size, set.own.num ?? numberShare(style)).shifts) {
        const m = SCRIPT_PART.exec(sh.place), kind = m ? one(m[2]!) : null;
        if (kind) got[kind][m![3] === "num" ? 0 : 2].push(-sh.dy / f.size);
      }
      for (const place of ["sup", "sub", "over", "under"]) {
        const kind = one(place);
        if (!kind) continue;
        const printed = all.filter((x) => x.kind === kind).map((x) => x.c).sort((a, b) => a.box[0] - b.box[0]);
        const drawn = t.rules.filter((r) => SCRIPT_RULE.exec(r.place)?.[2] === place).sort((a, b) => a.x - b.x);
        if (printed.length && printed.length === drawn.length) printed.forEach((c, k) => got[kind][1].push((drawn[k]!.y + drawn[k]!.h / 2) - (c.axis - f.baseline) / f.size));
      }
    }
    const had = style.script_frac ?? {}, next: NonNullable<Style["script_frac"]> = { ...had };
    const own = (xs: number[], was: number) => (xs.length >= MIN_PLACES && Math.abs(median(xs)) >= KEEP ? round3(was + median(xs)) : was);
    for (const kind of POWERS) {                            // (its three together, or none: a bar moved without its parts runs into them)
      if (got[kind].some((xs) => xs.length < MIN_PLACES)) continue;
      const was = had[kind] ?? [0, 0, 0], now = was.map((v, k) => own(got[kind][k]!, v)) as [number, number, number];
      if (now.some((v, k) => v !== was[k])) next[kind] = now;
    }
    if (thick.length >= MIN_PLACES && Math.abs(median(thick) - (had.rule ?? 0)) >= KEEP) next.rule = round3(median(thick));
    if (canonical(next) === canonical(had)) break;
    style = { ...style, script_frac: next };
  }
  return style;
}

/** a formula's fractions in its scripts and limits (and theirs), each with its nearest position: a power's by its base,
 *  a letter or digit's (sup), a closing bracket's (close), another's none (an integral's beside it: placed by its height) */
function* scriptFractions(row: Row, kind: ScriptKind | null | undefined): Generator<{ c: Con; kind: ScriptKind | null }> {
  for (const a of row.atoms) {
    if (a.base && isCon(a.base)) yield* fractionsIn(a.base, kind);
    const b = a.base, up: ScriptKind | null = !b ? null : !isCon(b) ? (isAlnum(b.c) ? "sup" : CLOSES.includes(b.c) ? "close" : null)
      : b.node.k === "fence" && b.node.close ? "close" : null;
    for (const [s, k] of [[a.sup, up], [a.presup, null], [a.sub, "sub"], [a.presub, "sub"]] as const) if (s) yield* scriptFractions(s, k);
  }
}
function* fractionsIn(c: Con, kind: ScriptKind | null | undefined): Generator<{ c: Con; kind: ScriptKind | null }> {
  const n = c.node;
  if (n.k === "frac" && kind !== undefined) yield { c, kind };
  const rows: [Row, ScriptKind | null | undefined][] = n.k === "row" ? [[n, kind]] : n.k === "frac" || n.k === "case" ? [[n.num, kind], [n.den, kind]]
    : n.k === "sqrt" ? [[n.body, kind]] : n.k === "over" || n.k === "vec" ? [[n.body, kind]]
    : n.k === "fence" ? [[n.body, kind], ...(n.rows ?? []).map((r): [Row, ScriptKind | null | undefined] => [r, kind])] : n.k === "matrix" ? n.cells.flat().map((r): [Row, ScriptKind | null | undefined] => [r, kind])
    : n.k === "bigop" ? [...(n.lower ? [[n.lower, n.side ? "sub" : "under"]] : []), ...(n.upper ? [[n.upper, n.side ? null : "over"]] : [])] as [Row, ScriptKind | null][]
    : n.k === "arrow" ? [...(n.over ? [[n.over, "over"]] : []), ...(n.under ? [[n.under, "under"]] : [])] as [Row, ScriptKind][] : [];
  for (const [r, k] of rows) yield* scriptFractions(r, k);
}

/** its radicals: the bar's top over its line where the radicand is short (floor), over the radicand's top where it is tall
 *  (over), the sign's foot under the radicand's or its line (foot), as printed */
function withRadicals(d: Measuring, style: Style): Style {
  const floors: number[] = [], overs: number[] = [], feet: number[] = [];
  for (const { f, page } of d.found) for (const r of rootsOf(f.tree)) {
    const top = barTopOf(r, d.page(page)), body = inkTop(r.body);
    if (top === null || body === null) continue;
    const bar = (f.baseline - top) / f.size, radicand = (f.baseline - body) / f.size;
    (radicand < SURD_TALL ? floors : overs).push(radicand < SURD_TALL ? bar : bar - radicand);
    if (r.sign) feet.push((r.sign.ink[3] - Math.max(f.baseline, inkFoot(r.body) ?? f.baseline)) / f.size);
  }
  if (!style.surd) return style;
  const surd = { ...style.surd }, own = (xs: number[], had: number) => (xs.length >= MIN_PLACES && Math.abs(median(xs) - had) >= KEEP ? round3(median(xs)) : had);
  surd.floor = own(floors, surd.floor); surd.over = own(overs, surd.over); surd.foot = own(feet, surd.foot);
  return JSON.stringify(surd) !== JSON.stringify(style.surd) ? { ...style, surd } : style;
}

/** the document's style from its formulas */
function measured(ctx: QuestionContext, doc: SourceName): Style {
  const m = ctx.measures(doc), dm = ctx.doc(doc), maths = mathsContext(m, dm.fonts, (ctx.course.config.code_faces ?? []) as never, dm.dirs);
  const found: Measuring["found"] = [];
  for (let p = 0; p < dm.pages; p++) {
    const pg = ctx.page(doc, p), fu = m.furniture[p], g: number[] = [], d: number[] = [];
    for (let k = 0; k < pg.glyphs.n; k++) if (!fu?.glyph[k]) g.push(k);
    for (let i = 0; i < pg.drawings.n; i++) if (!fu?.drawing[i]) d.push(i);
    for (const f of readFormulas({ pg, glyphs: g, drawings: d, ...maths })) found.push({ f, page: p });
  }
  // (a tree's LaTeX: no style's)
  const d: Measuring = { found, prints: new Map(found.map(({ f }) => [f, print(f.tree, f.baseline, { size: f.size })])), page: (p) => ctx.page(doc, p) };
  let style = STYLE;
  for (const stage of [withParams, withScriptFractions, withPoints, withBrackets, withOperatorInk, withPlaces, withRadicals]) style = stage(d, style);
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
    if (key) pushTo(out, key, (gb.ink[0] - ga.ink[2]) / size);
  }
}

/** each step in a matrix from a row's column to the next (its last glyph to the next's first): printed less drawn, em */
function matrixSteps(pl: ReturnType<typeof places>, size: number, out: number[]): void {
  if (!pl.same) return;
  const cells = new Map<string, typeof pl.pairs>();
  for (const p of pl.pairs) if (/row\d+\/col\d+$/.test(p.place)) pushTo(cells, p.place, p);
  for (const [place, ps] of cells) {
    const m = /^(.*)\/col(\d+)$/.exec(place)!, next = cells.get(`${m[1]}/col${Number(m[2]) + 1}`);
    if (!next) continue;
    const a = ps.reduce((x, y) => (y.px > x.px ? y : x)), b = next.reduce((x, y) => (y.px < x.px ? y : x));
    out.push((b.dx - a.dx) / size);
  }
}

type Fitted = { f: { size: number }; pr: { expect: readonly Expect[] }; set: { own: { num?: number } }; t: Typeset };
/** how far from where printed the drawing sets each glyph from the one before it in its place (em, summed over the
 *  document), of the pairs `which` takes */
function missOf(sets: readonly Fitted[], which: (a: { c: string }, b: { c: string }) => boolean): number {
  let miss = 0;
  for (const { f, pr, set, t } of sets) {
    const pl = places(pr.expect, t, f.size, set.own.num ?? numberShare(STYLE));
    if (!pl.same) continue;
    const ps = [...pl.pairs].sort((a, b) => a.px - b.px);
    for (let i = 1; i < ps.length; i++) if (ps[i - 1]!.place === ps[i]!.place && which(ps[i - 1]!, ps[i]!)) miss += Math.abs(ps[i]!.dx - ps[i - 1]!.dx) / f.size;
  }
  return miss;
}
/** every glyph's (its drift from the formula's first instead leaves AH Mathematics 34 formulas worse off) */
const formulaMiss = (sets: readonly Fitted[]) => missOf(sets, () => true);
/** what stands beside a bracket */
const bracketMiss = (sets: readonly Fitted[]) => missOf(sets, (a, b) => (OPENS + CLOSES).split("").some((c) => a.c === c || b.c === c));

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

/** each operator or relation between two operands in its place: how far right of where it is drawn it printed, against
 *  the middle of its gaps (half its printed step before less the drawn, less the same after: the fit sets the rest) */
function opSides(pl: ReturnType<typeof places>, size: number, out: Map<string, number[]>): void {
  if (!pl.same) return;
  const ps = [...pl.pairs].sort((a, b) => a.px - b.px);
  for (let i = 1; i + 1 < ps.length; i++) {
    const a = ps[i - 1]!, o = ps[i]!, b = ps[i + 1]!;
    if (!SPACED.test(o.c) || SPACED.test(a.c) || SPACED.test(b.c) || a.place !== o.place || b.place !== o.place) continue;
    pushTo(out, o.c, ((o.dx - a.dx) - (b.dx - o.dx)) / 2 / size);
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
  op_shift?: Record<string, number>; bracket?: Style["bracket"]; op_ink?: Style["op_ink"]; matrix_gap?: number; surd?: Style["surd"];
  script_frac?: Style["script_frac"] } {
  // by value: a style read from the cache is a copy, never the shared style's own objects
  const own = (k: "ink" | "cdot" | "stretch_pad" | "bracket" | "matrix_gap" | "surd" | "script_frac") => !sameValue(st[k], STYLE[k]);
  return { params: st.params ?? {}, ...(own("ink") ? { ink: st.ink } : {}), ...(own("cdot") ? { cdot: st.cdot } : {}),
    ...(st.point ? { point: st.point } : {}), ...(own("stretch_pad") ? { stretch_pad: st.stretch_pad } : {}), ...(st.op_shift ? { op_shift: st.op_shift } : {}),
    ...(own("bracket") ? { bracket: st.bracket ?? null } : {}), ...(st.op_ink ? { op_ink: st.op_ink } : {}),
    ...(own("matrix_gap") ? { matrix_gap: st.matrix_gap } : {}), ...(own("surd") ? { surd: st.surd } : {}),
    ...(own("script_frac") ? { script_frac: st.script_frac } : {}) };
}
const sameValue = (a: unknown, b: unknown) => (a === undefined || b === undefined ? a === b : canonical(a) === canonical(b));

/** each decimal point's (a point between two digits in one place, read and typeset alike) printed steps from the digit
 *  before it and to the digit after, less the drawn ones, in its place's em: Word's operator dot (·), or a text
 *  face's point */
function pointGaps(glyphs: readonly MG[], expect: readonly Expect[], t: Typeset, size: number, out: Record<"·" | "point", [number[], number[]]>): void {
  // a printed glyph by its place: its origin
  const at = new Map(glyphs.filter((g) => g.k >= 0).map((g) => [g.box[0].toFixed(3), g]));
  const want = printedPlaces(expect, size), got = drawnPlaces(t, size);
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
