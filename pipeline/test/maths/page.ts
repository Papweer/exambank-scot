// Synthetic pages for the formula reader's tests: glyphs as Python's tests made them (a box 0.75 em over the baseline
// and 0.25 under, sqa-font's widths when not given; their ink 0.7 em up from the baseline, descenders 0.21 em under
// it) in six fonts, and drawings (rules, strokes, filled shapes).
import type { Box } from "../../core/geom.ts";
import { hasChar } from "../../core/site.ts";
import { readFormulas, type FormulaRead } from "../../maths/formulas.ts";
import { NUMBER, print } from "../../maths/latex.ts";
import type { FontInfo, Glyphs, PageModel } from "../../pdf/page.ts";
import type { Family } from "../../pdf/faces.ts";
import { DrawKind, Item } from "../../pdf/paths.ts";
import { buildRules } from "../../structure/rulelines.ts";
import { buildLines, buildRows } from "../../text/rows.ts";
import { width } from "../text/glyphs.ts";

// fonts: the house face, Times italic, Times, Symbol, the house italic, a sans face (MathType's digits), MT Extra
export const TEXT = 0, IT = 1, UP = 2, SYM = 3, TEXT_IT = 4, SANS = 5, MTX = 6;
const font = (name: string, family: FontInfo["family"], role: FontInfo["role"], italic = false): FontInfo =>
  ({ name, family, role, encoding: family === "symbol" ? "symbol" : null, bold: false, italic, mono: false, asc: 0.8 });
export const FONTS: FontInfo[] = [font("Trebuchet2010", "house", "text"), font("TimesNewRomanPS-ItalicMT", "serif", "maths", true),
  font("TimesNewRomanPSMT", "serif", "maths"), font("SymbolMT", "symbol", "symbol"), font("Trebuchet2010-Italic", "house", "text", true),
  font("ArialMT", "sans", "text"), font("MT-Extra", "maths-extra", "maths")];

const DESCENDS = "gjpqyf(),;";      // (their ink reaches under the baseline; the others' stands on it)
export interface G { c: string; x: number; y?: number; sz?: number; w?: number; f?: number; box?: Box; ink?: Box; sy?: number; b?: boolean; o?: number; color?: number }
/** glyphs set one after another from x */
export const word = (text: string, x: number, o: Omit<G, "c" | "x"> = {}): G[] => {
  const out: G[] = [];
  for (const c of text) { const w = o.w ?? width(c, o.sz ?? 11); out.push({ ...o, c, x }); x += w; }
  return out;
};
export interface D { box: Box; kind?: "h" | "v" | "shape"; lines?: [number, number, number, number][]; fill?: number; stroke?: number; dash?: number }
/** a horizontal rule from x0 to x1 at y, half a point thick */
export const bar = (x0: number, x1: number, y: number): D => ({ box: [x0, y - 0.25, x1, y + 0.25], kind: "h" });
/** a stroked line as a shape */
export const stroke = (x0: number, y0: number, x1: number, y1: number): D => ({ box: [Math.min(x0, x1), Math.min(y0, y1), Math.max(x0, x1), Math.max(y0, y1)], kind: "shape", lines: [[x0, y0, x1, y1]], stroke: 0 });

export function mathsPage(gs: G[], ds: D[] = []): PageModel {
  const n = gs.length;
  const g: Glyphs = {
    n, c: gs.map((s) => s.c), font: Uint16Array.from(gs, (s) => s.f ?? TEXT), size: Float64Array.from(gs, (s) => s.sz ?? 11), sy: Float32Array.from(gs, (s) => s.sy ?? 1),
    bold: Uint8Array.from(gs, (s) => (s.b ? 1 : 0)), italic: Uint8Array.from(gs, (s) => (s.f === IT || s.f === TEXT_IT ? 1 : 0)), slant: new Uint8Array(n), color: Uint32Array.from(gs, (s) => s.color ?? 0), dir: new Uint16Array(n),
    x: Float64Array.from(gs, (s) => s.x), y: Float64Array.from(gs, (s) => s.y ?? 100), box: new Float64Array(4 * n), ink: new Float64Array(4 * n),
    a0: new Float64Array(n), a1: new Float64Array(n), across: new Float64Array(n), seq: new Int32Array(n), last: new Int32Array(n), raw: Int32Array.from(gs, (_, i) => i),
    op: new Int32Array(n), ring: new Int32Array(n).fill(-1), outline: new Int32Array(n).fill(-1), px: new Float64Array(n).fill(NaN), py: new Float64Array(n).fill(NaN), cls: new Uint32Array(n),
  };
  gs.forEach((s, k) => {
    const sz = s.sz ?? 11, y = s.y ?? 100, w = s.w ?? width(s.c, sz), box = s.box ?? [s.x, y - 0.75 * sz, s.x + w, y + 0.25 * sz];
    const ink = s.ink ?? (s.box ? box : [box[0], y - 0.7 * sz, box[2], y + (DESCENDS.includes(s.c) ? 0.21 * sz : 0)]);
    g.box.set(box, 4 * k); g.ink.set(ink, 4 * k);
    g.a0[k] = box[0]; g.a1[k] = box[2]; g.across[k] = y;
  });
  const m = ds.length, starts = [0], kinds: number[] = [], xy: number[] = [];
  for (const d of ds) {
    for (const l of d.lines ?? [[d.box[0], (d.box[1] + d.box[3]) / 2, d.box[2], (d.box[1] + d.box[3]) / 2]]) { kinds.push(Item.L); xy.push(...l, 0, 0, 0, 0); }
    starts.push(kinds.length);
  }
  const drawings = { n: m, kind: Uint8Array.from(ds, (d) => (d.kind === "v" ? DrawKind.V : d.kind === "shape" ? DrawKind.SHAPE : DrawKind.H)),
    box: Float64Array.from(ds.flatMap((d) => [...d.box])), fill: Int32Array.from(ds, (d) => d.fill ?? (d.kind === "shape" ? -1 : 0)),
    stroke: Int32Array.from(ds, (d) => d.stroke ?? -1), width: new Float32Array(m).fill(0.5), dash: Uint8Array.from(ds, (d) => d.dash ?? 0), cap: new Uint8Array(m),
    seq: new Int32Array(m), op: new Int32Array(m), op2: new Int32Array(m).fill(-1),
    items: { start: Int32Array.from(starts), kind: Uint8Array.from(kinds), xy: Float64Array.from(xy), cmd: new Int32Array(kinds.length) } };
  let rows: ReturnType<typeof buildRows> | undefined, lines: ReturnType<typeof buildLines> | undefined, rules: ReturnType<typeof buildRules> | undefined;
  const pg = { doc: "test", index: 0, w: 600, h: 800, glyphs: g, drawings, pictures: { n: 0 }, paintOuts: { n: 0 }, rulesRead: [],
    rows: () => (rows ??= buildRows(pg)), lines: () => (lines ??= buildLines(pg)), rules: () => (rules ??= buildRules(pg)),
    objects: () => (gs.some((s) => s.o !== undefined) ? Int32Array.from(gs, (s) => s.o ?? -1) : new Int32Array(g.n).fill(-1)) } as unknown as PageModel;
  return pg;
}

/** the formulas the reader finds on a synthetic page, each with its LaTeX (body: the document's body face) */
export function read(gs: G[], ds: D[] = [], size = 11, body: Family = "house"): (FormulaRead & { tex: string })[] {
  const pg = mathsPage(gs, ds);
  const { formulas } = readFormulas({ pg, glyphs: gs.map((_, k) => k), drawings: ds.map((_, d) => d), fonts: FONTS, body, codeFaces: [], size,
    widest: 0.38, ss: 0.6664, number: NUMBER, hasChar });
  return formulas.map((f) => ({ ...f, tex: print(f.tree, f.baseline, { size: f.size }).tex }));
}
