// MathJax in the worker (docs/converter/4_formulas.md, "MathJax"): MathJax 4 with the Termes font, set up and tuned by
// site/js/core/mjtune.js as the editor's is, started once per process with every font range loaded, so a typeset is
// one synchronous call. A result is size-free (em) and memoised by (style, settings, LaTeX); its glyphs and rules carry
// their places in MathJax's structure (the walk below), which the maths check pairs with the printed glyphs' places.
//   await startMathJax(): MathJax started and tuned (a worker awaits it before a formula course's question)
//   typeset(tex, own, style) -> Typeset;  sized(t, size, sy) -> Sized (pt, y down from the baseline)
//   forgetTypesets(): the memo emptied (tests)
//   fills(t) -> every path and rule it draws with its matrix and clips, and its viewBox (the formula look draws them)
//   STYLE: shared/mathjax/style.json, the tuning's style; numberShare(style); ROLE: a MathML node's children's places
// Places: "" on the baseline; "sup", "sub", "num", "den", "rad", "idx", "over", "under" joined by "/"; a prescript's
// "sup" or "sub"; a matrix cell's "row0/col1".

import fs from "node:fs";
import path from "node:path";
import { canonical } from "../core/json.ts";
import { ROOT } from "../core/root.ts";
import { install, mathjaxConfig, sized as drawnAt, VARIANTS, type Own, type Style, type Tuned } from "../../site/js/core/mjtune.js";

export type { Own, Style } from "../../site/js/core/mjtune.js";
export interface Placed { c: string; x: number; y: number; s: number; place: string }      // em; s: its scale
export interface Rule { x: number; y: number; w: number; h: number; place: string }       // em, y: its top
export interface Typeset {
  ok: boolean; error: string | null;
  w: number; h: number; d: number;      // em: width, height above the baseline, depth below it
  glyphs: Placed[]; rules: Rule[];
  svg: string;                          // drawn at size 1 em; sized() scales it
  node: unknown;                        // the SVG element (LiteDOM), for the formula look's paths
}
export interface Sized { svg: string; w: number; h: number; d: number; glyphs: Placed[]; rules: Rule[] }

const SHARED = path.join(ROOT, "shared", "mathjax");
export const STYLE = JSON.parse(fs.readFileSync(path.join(SHARED, "style.json"), "utf8")) as Style;
/** a style's numbers' share of the maths size (the house digits' 11 pt in 12) */
export const numberShare = (s: Style): number => s.number ?? 11 / 12;
const MEMO = 4000;                      // typesets a worker keeps (each about 7 KB of SVG and its LiteDOM tree)

export const ROLE: Readonly<Record<string, readonly string[]>> = {
  mfrac: ["num", "den"], msup: ["", "sup"], msub: ["", "sub"], msubsup: ["", "sub", "sup"], msqrt: ["rad"],
  mroot: ["rad", "idx"], mover: ["", "over"], munder: ["", "under"], munderover: ["", "under", "over"],
};

interface Adaptor {
  kind(n: unknown): string; getAttribute(n: unknown, a: string): string | null; childNodes(n: unknown): unknown[];
}
let tuned: Tuned | null = null, A: Adaptor | null = null, starting: Promise<void> | null = null, RULE = 60;   // (RULE: the rule
                                                    //  thickness a line is stroked at, MathJax units: its font's)

export function startMathJax(): Promise<void> {
  return (starting ??= (async () => {
    const spec = "mathjax";             // (no types: the package is MathJax's bundled components)
    const MathJax = ((await import(spec)) as { default: Record<string, any> }).default;
    await MathJax.init(mathjaxConfig({ "mathjax-termes": path.join(ROOT, "node_modules", "@mathjax", "mathjax-termes-font") }));
    await MathJax.startup.output.font.loadDynamicFiles();   // (a synchronous typeset never waits for a range)
    const advances = path.join(SHARED, "advances.json");   // (tools/fit-mathjax.ts: each character's printed advance and
                                                           //  the scripts' shifts on it)
    tuned = install(MathJax, JSON.parse(fs.readFileSync(path.join(SHARED, "glyphs.json"), "utf8")),
      fs.existsSync(advances) ? JSON.parse(fs.readFileSync(advances, "utf8")) : {});
    A = MathJax.startup.adaptor as Adaptor;
    RULE = Math.round(MathJax.startup.output.font.params.rule_thickness * 1000);
  })());
}

type M = [number, number, number, number, number, number];
/** m then n's frame: the matrix of n applied inside m (an SVG group's transform under its parent's) */
export const mul = (m: M, n: M): M => [m[0] * n[0] + m[2] * n[1], m[1] * n[0] + m[3] * n[1], m[0] * n[2] + m[2] * n[3],
  m[1] * n[2] + m[3] * n[3], m[0] * n[4] + m[2] * n[5] + m[4], m[1] * n[4] + m[3] * n[5] + m[5]];

/** a nested viewport (an svg element: a stretched bracket's extender's) placed at x, y, its viewBox fitted to its
 *  size: its matrix under m, and its box */
function viewport(a: Adaptor, node: unknown, m: M): { m: M; box: { x: number; y: number; w: number; h: number; m: M } } {
  const n = (k: string) => Number(a.getAttribute(node, k)) || 0;
  const [vx, vy, vw, vh] = (a.getAttribute(node, "viewBox") ?? `0 0 ${n("width")} ${n("height")}`).split(/[ ,]+/).map(Number) as [number, number, number, number];
  const box = { x: n("x"), y: n("y"), w: n("width"), h: n("height"), m };
  const sx = vw ? box.w / vw : 1, sy = vh ? box.h / vh : 1;
  return { m: mul(m, [sx, 0, 0, sy, box.x - vx * sx, box.y - vy * sy]), box };
}

function transform(t: string | null): M {
  let m: M = [1, 0, 0, 1, 0, 0];
  for (const [, op, args] of (t ?? "").matchAll(/(translate|scale|matrix)\(([^)]*)\)/g)) {
    const v = args!.split(/[ ,]+/).filter(Boolean).map(Number);
    m = mul(m, op === "translate" ? [1, 0, 0, 1, v[0]!, v[1] ?? 0] : op === "scale" ? [v[0]!, 0, 0, v[1] ?? v[0]!, 0, 0] : v as M);
  }
  return m;
}

/** each glyph's and rule's place (em from the origin, y down) through MathJax's SVG: its MathML node per group */
function walk(node: unknown, m: M, place: string[], out: Typeset, root = false): void {
  const a = A!;
  if (a.kind(node) === "#text") return;
  const tag = a.kind(node), mml = a.getAttribute(node, "data-mml-node") ?? "";
  if (tag === "svg" && !root) m = viewport(a, node, m).m;
  else m = mul(m, transform(a.getAttribute(node, "transform")));
  const data = a.getAttribute(node, "data-c");
  if (tag === "path" && data) {
    const c = String.fromCodePoint(parseInt(data, 16));   // (a point's variant: the point it draws)
    out.glyphs.push({ c: VARIANTS[c]?.[0] ?? c, x: m[4] / 1000, y: m[5] / 1000, s: Math.abs(m[0]), place: place.join("/") });   // (its size
                                    // across: a stretched bracket's upright scale is its height's, not its size's)
  } else if (tag === "rect") {
    const n = (k: string) => Number(a.getAttribute(node, k)) || 0, y = n("y"), h = n("height");
    out.rules.push({ x: (m[0] * n("x") + m[4]) / 1000, y: (m[3] * (y + h) + m[5]) / 1000, w: Math.abs(m[0] * n("width")) / 1000,
      h: Math.abs(m[3] * h) / 1000, place: place.join("/") });
  }
  const kids = a.childNodes(node).filter((k) => a.kind(k) !== "#text");
  const into = (k: unknown, p: string | null) => walk(k, m, p === null || p === "" ? place : [...place, p], out);
  const elems = kids.filter((k) => a.getAttribute(k, "data-mml-node"));
  if (mml === "msqrt" || mml === "mroot") {              // the surd and all under it the radicand's, but a root's index
    kids.forEach((k) => into(k, mml === "mroot" && k === elems[1] ? "idx" : "rad"));   // (its second named child)
    return;
  }
  if (mml === "mtable" || mml === "mtr") {               // a matrix's cells: places of their own
    const inner = mml === "mtable" ? "mtr" : "mtd", word = mml === "mtable" ? "row" : "col";
    const cells = kids.filter((k) => a.getAttribute(k, "data-mml-node") === inner);
    kids.forEach((k) => into(k, cells.includes(k) ? word + cells.indexOf(k) : null));
    return;
  }
  if (mml === "mmultiscripts") {                         // (pre)scripts in unnamed wrappers: raised, a superscript
    kids.forEach((k) => into(k, a.getAttribute(k, "data-mml-node") ? null : transform(a.getAttribute(k, "transform"))[5] > 0 ? "sup" : "sub"));
    return;
  }
  let roles = ROLE[mml];
  if (mml === "msubsup" && elems.length === 3) {         // the higher script is the superscript, whatever the order
    const up = (k: unknown) => transform(a.getAttribute(k, "transform"))[5];
    roles = up(elems[1]) > up(elems[2]) ? ["", "sup", "sub"] : ["", "sub", "sup"];
  }
  kids.forEach((k) => into(k, roles && a.getAttribute(k, "data-mml-node") ? roles[elems.indexOf(k)] ?? null : null));
}

/** a path MathJax fills: its SVG data (MathJax units, absolute commands) under a matrix to the root's units (y down),
 *  cut to the clips of the viewports it is nested in (a stretched bracket's extender), each a rectangle under its matrix */
export interface Fill { d: string; m: M; clips: { x: number; y: number; w: number; h: number; m: M }[] }
export type { M as Matrix };

/** every path and rule MathJax draws for a typeset, in the root's units (y down from the viewBox's origin) */
export function fills(t: Typeset): { fills: Fill[]; viewBox: [number, number, number, number] } {
  const a = A!, out: Fill[] = [];
  const vb = (a.getAttribute(t.node, "viewBox") ?? "0 0 0 0").split(/[ ,]+/).map(Number) as [number, number, number, number];
  const visit = (node: unknown, m: M, clips: Fill["clips"]): void => {
    if (a.kind(node) === "#text") return;
    const tag = a.kind(node), n = (k: string) => Number(a.getAttribute(node, k)) || 0;
    if (tag === "svg" && node !== t.node) {           // (a nested viewport: its matrix, and its box as a clip)
      const v = viewport(a, node, m);
      m = v.m; clips = [...clips, v.box];
    } else m = mul(m, transform(a.getAttribute(node, "transform")));
    if (tag === "path") { const d = a.getAttribute(node, "d"); if (d) out.push({ d, m, clips }); }
    else if (tag === "rect") {
      const x = n("x"), y = n("y"), w = n("width"), h = n("height");
      out.push({ d: `M${x} ${y}H${x + w}V${y + h}H${x}Z`, m, clips });
    } else if (tag === "line") {                      // (an array's column or row line, the page's stroked at the rule's
      const x1 = n("x1"), y1 = n("y1"), x2 = n("x2"), y2 = n("y2"), t = RULE / 2;   //  thickness: strokedRules)
      const [dx, dy] = Math.abs(x2 - x1) >= Math.abs(y2 - y1) ? [0, t] : [t, 0];
      out.push({ d: `M${x1 - dx} ${y1 - dy}L${x2 - dx} ${y2 - dy}L${x2 + dx} ${y2 + dy}L${x1 + dx} ${y1 + dy}Z`, m, clips });
    }
    for (const k of a.childNodes(node)) visit(k, m, clips);
  };
  visit(t.node, [1, 0, 0, 1, 0, 0], []);
  return { fills: out, viewBox: vb };
}

const memo = new Map<string, Typeset>();
const styleKeys = new WeakMap<Style, string>();
let current: Style | null = null;

/** the formula typeset in a style with its own settings (memoised) */
export function typeset(tex: string, own: Own = {}, style: Style = STYLE): Typeset {
  if (!tuned) throw new Error("MathJax not started: await startMathJax() first");
  let sk = styleKeys.get(style);
  if (sk === undefined) styleKeys.set(style, (sk = canonical(style)));
  const key = `${sk}\u0000${canonical(own)}\u0000${tex}`, hit = memo.get(key);
  if (hit) { memo.delete(key); memo.set(key, hit); return hit; }
  if (current !== style) { tuned.setStyle(style); current = style; }
  const t = tuned.typesetOne(tex, own);
  const out: Typeset = { ok: t.ok, error: t.error, w: t.w, h: t.h, d: t.d, glyphs: [], rules: [], svg: t.svg, node: t.node };
  walk(t.node, [1, 0, 0, 1, 0, 0], [], out, true);
  memo.set(key, out);
  if (memo.size > MEMO) memo.delete(memo.keys().next().value!);
  return out;
}

/** the heights (em, box) MathJax draws a bracket and a bar at, plain ("") and at TeX's fixed sizes (\big, \Big, \bigg,
 *  \Bigg), and a big operator at in text and display style, measured once from the tuned font: the printer sets the
 *  nearest to a print */
export interface DrawnHeights { delims: Readonly<Record<"[" | "|", Readonly<Record<string, number>>>>; ops: Readonly<Record<string, readonly [number, number]>>; symint: number }
let drawnHeights: DrawnHeights | null = null;
export function drawn(): DrawnHeights {
  if (drawnHeights) return drawnHeights;
  const tall = (tex: string) => { const t = typeset(tex); return t.h + t.d; };
  const sizes = (d: string) => Object.fromEntries(["", "\\big", "\\Big", "\\bigg", "\\Bigg"].map((s) => [s, tall(s + d)]));
  return (drawnHeights = { delims: { "[": sizes("["), "|": sizes("|") }, symint: tall("\\symint{1.00}"),
    ops: Object.fromEntries(["\\int", "\\sum", "\\prod", "\\oint"].map((n) => [n, [tall(`\\textstyle${n}`), tall(`\\displaystyle${n}`)] as const])) });
}

/** MathJax started (a worker's formula course): a formula's settings can be fitted where it is read */
export const mathJaxReady = (): boolean => tuned !== null;

export function forgetTypesets(): void {
  memo.clear();
}

/** a typeset at a size (pt) and vertical scale: the one place both apply */
export function sized(t: Typeset, size: number, sy = 1): Sized {
  return { ...drawnAt(t, size, sy),
    glyphs: t.glyphs.map((g) => ({ ...g, x: g.x * size, y: g.y * size * sy })),
    rules: t.rules.map((r) => ({ ...r, x: r.x * size, y: r.y * size * sy, w: r.w * size, h: r.h * size * sy })) };
}
