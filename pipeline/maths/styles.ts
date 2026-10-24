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
// 2019-20 schemes' Trebuchet MS middle dot); Word's Cambria Math · on its box (cdot["·"]).
//   documentStyle(ctx, doc) -> Style: once a course run a document (kept in the course's cache, stamped by this code,
//     MathJax's tables and the document); the shared style where MathJax is not started, the course reads no formulas
//     or nothing moves
//   styleEntry(style) -> {params, ink?, cdot?, point?}: as a question carries it (maths_styles), its dots' where its own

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
import { byPlace, places } from "./places.ts";
import { OPERATORS, RELATIONS, settingsOf } from "./settings.ts";
import { MATHTYPE_FACES as MATHTYPE, type Expect, type MG } from "./tree.ts";
import type { Typeset } from "./mathjax.ts";

export const MIN_PLACES = 5;        // a place kind measured fewer times leaves its parameter as it is
export const KEEP = 0.01;           // em: a median shift smaller than this moves nothing
export const DOT_KEEP = 0.02;       // em: decimal points set this much further from (or nearer to) a digit keep their own
export const INK_SHARE = 0.5;       // a document's points whose ink gaps spread less than this share of their boxes' gaps
                                    // are set by their ink (the spreads: quartile ranges, before and after summed)
export const SPREAD = 0.03;         // em: unless their boxes' spread less than this (set by their boxes, whatever the ink)
const ROUNDS = 2;

const styles = new Map<string, Style>();

type Kind = "num" | "den" | "sub" | "sup";
/** each kind's parameters and the way a part printed lower (shift > 0) moves them */
const PARAMS: Readonly<Record<Kind, [string, 1 | -1][]>> = {
  num: [["num1", -1]], den: [["denom1", 1]], sub: [["sub1", 1], ["sub2", 1]], sup: [["sup1", -1], ["sup2", -1], ["sup3", -1]],
};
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
    const shifts: Record<Kind, number[]> = { num: [], den: [], sub: [], sup: [] };
    for (const { f, pr, set, t } of typesets())
      for (const s of places(pr.expect, t, f.size, set.own.num ?? style.number ?? 11 / 12).shifts) if (s.place in PARAMS) shifts[s.place as Kind].push(s.dy / f.size);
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
  const printed = { "⋅": inkGaps(), point: inkGaps(), rel: inkGaps(), bin: inkGaps() };
  for (const { f } of found) printedGaps(f.glyphs, f.size, printed);
  const ink = { ...(style.ink ?? {}) } as Record<string, [number, number]>;
  const near = (got: [number, number], had: [number, number] | undefined) => !!had && Math.abs(got[0] - had[0]) < DOT_KEEP && Math.abs(got[1] - had[1]) < DOT_KEEP;
  for (const kind of ["⋅", "rel", "bin"] as const) {   // (MathType's operators: each kind's gaps, its document's own)
    const op = printed[kind];
    if (op.ink[0].length < MIN_PLACES) continue;
    const g: [number, number] = [round3(median(op.ink[0])), round3(median(op.ink[1]))];
    if (!near(g, ink[kind])) ink[kind] = g;
  }
  const pt = printed.point;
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
  return { ...style, ...(word ? { cdot: { ...style.cdot, "·": [round3(b0 + word[0]), round3(a0 + word[1])] } } : {}), ...(point ? { point } : {}) };
}

/** MathType's operator dot: Symbol's, set apart from its digits (one set tight is a point, as the printer prints it) */
const operatorDot = (a: MG, d: MG, b: MG) => (d.family === "symbol" || d.family === "maths-extra")
  && !(d.box[0] - a.box[2] < TIGHT * d.size && b.box[0] - d.box[2] < TIGHT * d.size);
const quartile = (xs: readonly number[], p: number) => [...xs].sort((a, b) => a - b)[Math.floor(p * (xs.length - 1))]!;
const inkGaps = () => ({ ink: [[], []] as [number[], number[]], box: [[], []] as [number[], number[]] });

/** each printed point between two digits (on one line), and each of MathType's relations and binary operators between
 *  two glyphs at its size or so: the gaps from its neighbours' ink to its own and from their boxes to its box, in its
 *  formula's em, by its kind (MathType's operator dot, Symbol's; a text face's point; a relation; a binary operator) */
function printedGaps(glyphs: readonly MG[], size: number, out: Record<"⋅" | "point" | "rel" | "bin", ReturnType<typeof inkGaps>>): void {
  const gs = glyphs.filter((g) => g.k >= 0 && g.dir === 0).sort((a, b) => a.x - b.x);
  const note = (e: ReturnType<typeof inkGaps>, a: MG, d: MG, b: MG) => {
    e.ink[0].push((d.ink[0] - a.ink[2]) / size); e.ink[1].push((b.ink[0] - d.ink[2]) / size);
    e.box[0].push((d.box[0] - a.box[2]) / size); e.box[1].push((b.box[0] - d.box[2]) / size);
  };
  for (let i = 1; i + 1 < gs.length; i++) {
    const a = gs[i - 1]!, d = gs[i]!, b = gs[i + 1]!, kind = RELATIONS.has(d.c) ? "rel" : OPERATORS.includes(d.c) ? "bin" : null;
    if (kind) {
      if (MATHTYPE.includes(d.family) && BEFORE.test(a.c) && AFTER.test(b.c) && [a, b].every((g) => Math.abs(g.y - d.y) < 0.5 && g.size > FULL * d.size)) note(out[kind], a, d, b);
      continue;
    }
    if (!POINTS.includes(canon(d.c)) || !isDigit(a.c) || !isDigit(b.c) || Math.abs(a.y - b.y) > 0.5 || Math.abs(a.y - d.y) > 0.5) continue;
    if (d.family === "word-maths") continue;
    note(out[operatorDot(a, d, b) ? "⋅" : "point"], a, d, b);
  }
}
const BEFORE = /[\p{L}\p{N})\]]/u, AFTER = /[\p{L}\p{N}(\[]/u, FULL = 0.8;   // (an operator's operands: letters, digits,
                                                                              //  brackets, at its size or so)

const round3 = (v: number) => Math.round(v * 1000) / 1000;

export function styleEntry(st: Style): { params: Record<string, number>; ink?: Style["ink"]; cdot?: Style["cdot"]; point?: [number, number] } {
  return { params: st.params ?? {}, ...(st.ink !== STYLE.ink ? { ink: st.ink } : {}), ...(st.cdot !== STYLE.cdot ? { cdot: st.cdot } : {}),
    ...(st.point ? { point: st.point } : {}) };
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
