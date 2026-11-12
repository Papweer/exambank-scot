// A formula's run made ready to draw (docs/converter/4_formulas.md, "A formula's own settings"): its own settings
// measured (maths/settings.ts), its spacing fitted, and the run in its text given them (the format's formula run),
// where it is read (structure/region.ts), so every copy of the run carries them. The site's maths cache asks the
// converter for a formula it has not met (its miss handler), so the layout measures each formula as MathJax draws it,
// at whatever size the text is set.
//   settle(f, pg, style): f's run given its own settings (MathJax started; else left as read)
//   ownOf(run) -> Own: a run's own settings as MathJax takes them
//   useStyles(styles): the question's document styles (maths/styles.ts), as its runs' eq name them
//   entryOf(run, size) -> {w, h, d, svg} | null: the formula drawn at a size in its style (null: it does not compile)
//   mathsMisses(): the site's maths cache asks entryOf (once a worker, after MathJax starts)
//   formulaRuns(ctx, side) -> FormulaRun[]: the side's formulas typeset with their runs' settings in their document's
//     style (once a side)
//   mathsOf(runs, size) -> {key: entry}: the export's maths entries for formula runs in text of that size (none
//     without MathJax: a tool's export, its formulas drawn as their printed boxes)

import { mathsKey, onMathsMiss, type MathsBox } from "../../site/js/core/maths.js";
import type { PageModel } from "../pdf/page.ts";
import type { QuestionContext } from "../run/context.ts";
import type { Run } from "../structure/runs.ts";
import type { Side, SideFormula } from "../structure/region.ts";
import { mathJaxReady, numberShare, sized, STYLE, typeset, type Own, type Style, type Typeset } from "./mathjax.ts";
import { offLine } from "./places.ts";
import { fractionParts, settingsOf, spacingFit } from "./settings.ts";
import type { FractionKind } from "./latex.ts";
import { documentStyle } from "./styles.ts";

interface FormulaRun { f: SideFormula; own: Own; sy: number; style: Style; typeset: Typeset }
export type MathsEntry = MathsBox & { svg: string };

const OWN = ["ss", "ss2", "rel", "bin", "num", "arrow", "vec", "digits", "letters", "word", "n1", "d1"] as const;
const r3 = (v: number) => Math.round(v * 1000) / 1000;

export function settle(f: { tex: string; size: number; a0: number; a1: number; glyphs: SideFormula["glyphs"]; expect: SideFormula["expect"]; run: Run;
  fractions?: ReadonlyMap<string, FractionKind> }, pg: PageModel, style: Style = STYLE): void {
  if (!mathJaxReady()) return;
  const set = settingsOf(f, f.expect, pg, style, f.tex);
  const first = typeset(f.tex, set.own, style);   // (in its document's style, as it is drawn)
  Object.assign(f.run, set.own, first.ok ? nearest(f, first, set.own, style) : {}, set.sy !== 1 ? { sy: set.sy } : {});
  // (its display fraction's parts where its own print sets them, before what is left is one move off its line)
  const parts = first.ok && f.fractions ? fractionParts(f.expect, first, f.size, set.own.num ?? numberShare(style), style, f.fractions) : {};
  const placed = parts.n1 !== undefined || parts.d1 !== undefined ? typeset(f.tex, { ...ownOf(f.run), ...parts }, style) : first;
  if (placed !== first && placed.ok) Object.assign(f.run, parts);
  const dy = placed.ok ? offLine(f.expect, placed, f.size, f.run._ph) : first.ok ? offLine(f.expect, first, f.size, f.run._ph) : 0;
  if (dy) f.run.dy = dy;
}

/** the spacing fit by its line's signs, or by its fractions' too where that draws it nearer its printed width: what a fraction's
 *  parts say of its spaces runs through their glyphs' own widths, and alone it set N5 Mathematics 2026 P2 Q10 19 pt short */
function nearest(f: { tex: string; size: number; a0: number; a1: number; expect: SideFormula["expect"] }, first: Typeset, own: Own, style: Style): { rel?: number; bin?: number } {
  const line = spacingFit(f.expect, first, f.size, style, false), all = spacingFit(f.expect, first, f.size, style);
  if (all.rel === line.rel && all.bin === line.bin) return line;
  const miss = (fit: { rel?: number; bin?: number }) => { const t = typeset(f.tex, { ...own, ...fit }, style); return t.ok ? Math.abs(t.w * f.size - (f.a1 - f.a0)) : Infinity; };
  return miss(all) < miss(line) ? all : line;
}

function ownOf(run: Run): Own {
  const out: Record<string, unknown> = {};
  for (const k of OWN) if (run[k] !== undefined) out[k] = run[k];
  return out as Own;
}

let table: Style[] = [STYLE];
/** the question's styles (the paper's document's, the scheme's), as its runs' eq name them */
export function useStyles(styles: Style[]): void {
  table = styles;
}
const styleOf = (run: Run): Style => table[run.eq ?? 0] ?? STYLE;

function entryOf(run: Run, size: number): MathsEntry | null {
  const t = typeset(run.tex!, ownOf(run), styleOf(run));
  if (!t.ok) return null;
  const d = sized(t, size, run.sy ?? 1);
  return { w: r3(d.w), h: r3(d.h), d: r3(d.d), svg: d.svg };
}

let installed = false;
export function mathsMisses(): void {
  if (installed) return;
  installed = true;
  onMathsMiss((run, sz) => entryOf(run as Run, sz));
}

export function formulaRuns(ctx: QuestionContext, s: Side): FormulaRun[] {
  return ctx.node(`maths:${s.side}`, () => {
    const style = documentStyle(ctx, s.doc);
    return s.formulas.map((f) => ({ f, own: ownOf(f.run), sy: f.run.sy ?? 1, style, typeset: typeset(f.tex, ownOf(f.run), style) }));
  });
}

/** the export's entries: each formula run of a text set at `size` (its own size where it has one) */
export function mathsOf(runs: readonly Run[], size: number, out: Record<string, MathsEntry> = {}): Record<string, MathsEntry> {
  if (!mathJaxReady()) return out;                    // (a tool's export without MathJax: its formulas drawn as placeholders)
  for (const run of runs) {
    if (run.tex === undefined) continue;
    const sz = run.size ?? size, key = mathsKey(run.tex, sz, run as unknown as Record<string, unknown>);
    if (out[key]) continue;
    const e = entryOf(run, sz);
    if (e) out[key] = e;
  }
  return out;
}
