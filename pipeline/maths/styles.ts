// A document's equation style (stage3-formulas 5.8): where its formulas' parts stand against where MathJax's style
// sets them. Every formula of the document is read (each page's glyphs and drawings but its furniture), typeset with
// the style, and paired glyph by glyph (maths/places.ts); each place kind's median shift (a numerator, a denominator,
// a first-level subscript or superscript, MIN_PLACES of them at least, beyond KEEP em) moves the font parameter that
// sets it, twice over (MathJax takes the larger of several rules, so one step can fall short). Old schemes set their
// subscripts 0.12 em higher than the style; modern schemes their superscripts 0.03 em lower (Higher Physics).
//   documentStyle(ctx, doc) -> Style: once a course run a document (kept in the course's cache, stamped by this code,
//     MathJax's tables and the document); the shared style where MathJax is not started, the course reads no formulas
//     or nothing moves

import fs from "node:fs";
import path from "node:path";
import { median } from "../core/stats.ts";
import { ROOT } from "../core/root.ts";
import { fileStamp, moduleStamp, stamp } from "../core/stamp.ts";
import type { SourceName } from "../core/course.ts";
import type { QuestionContext } from "../run/context.ts";
import { mathsContext } from "../structure/region.ts";
import { readFormulas } from "./formulas.ts";
import { print } from "./latex.ts";
import { mathJaxReady, STYLE, typeset, type Style } from "./mathjax.ts";
import { places } from "./places.ts";
import { settingsOf } from "./settings.ts";

export const MIN_PLACES = 5;        // a place kind measured fewer times leaves its parameter as it is
export const KEEP = 0.01;           // em: a median shift smaller than this moves nothing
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
  for (let round = 0; round < ROUNDS; round++) {
    const shifts: Record<Kind, number[]> = { num: [], den: [], sub: [], sup: [] };
    for (const { f, page } of found) {
      const pr = print(f.tree, f.baseline, { size: f.size }), set = settingsOf(f, pr.expect, ctx.page(doc, page), style), t = typeset(pr.tex, set.own, style);
      if (!t.ok) continue;
      for (const s of places(pr.expect, t, f.size, set.own.num ?? style.number ?? 11 / 12).shifts) if (s.place in PARAMS) shifts[s.place as Kind].push(s.dy / f.size);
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
  return style;
}
