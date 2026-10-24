// The outline trial's run (stage1-pdf 5.11, task 1.11): outline characters found and read on the papers that print
// them, with a contact sheet of every match (the printed shape grey, the reference matched red over it).
//   node pipeline/tools/outlines.ts COURSE SOURCE[:PAGES] … [--sheet out.html]

import fs from "node:fs";
import path from "node:path";
import { parseArgs } from "node:util";
import { loadCourse } from "../core/course.ts";
import { ROOT } from "../core/root.ts";
import { referenceFonts } from "../core/fonts.ts";
import { buildNames } from "../pdf/names.ts";
import { loadDoc } from "../pdf/page.ts";
import { docReferences, fontReferences, outlineClusters, readCluster, type Reference } from "../pdf/outlines.ts";

const { values, positionals } = parseArgs({ allowPositionals: true, options: { sheet: { type: "string" } } });
const [courseId, ...specs] = positionals;
const course = loadCourse(courseId!), names = buildNames(course);
const fontsDir = path.join(ROOT, "site", "fonts");
const installed = referenceFonts();
const projectRefs: Reference[] = [
  ...["times.ttf", "timesi.ttf", "timesbd.ttf", "timesbi.ttf"].flatMap((f) => fontReferences(installed[f]!, "serif")),
  ...fontReferences(installed["symbol.ttf"]!, "symbol", "symbol"), ...fontReferences(installed["mtextra.ttf"]!, "maths-extra", "maths-extra"),
  ...["sqa-serif-Regular", "sqa-serif-Italic", "sqa-font-Regular", "sqa-font-Italic"].flatMap((f) => fontReferences(path.join(fontsDir, `${f}.ttf`), f))];
const svg: string[] = [];
let clusters = 0, complete = 0, chars = 0, matched = 0;
for (const spec of specs) {
  const [src, pages] = spec.split(":") as [string, string | undefined];
  const doc = loadDoc(course, src, names), refs = [...docReferences(doc), ...projectRefs];
  const want = pages ? new Set(pages.split(",").map(Number)) : null;
  for (let p = 0; p < doc.pages; p++) {
    if (want && !want.has(p)) continue;
    const pg = doc.page(p);
    for (const cl of outlineClusters(pg)) {
      const found = readCluster(pg, cl, refs);
      clusters++; chars += found.length; matched += found.filter((f) => f.c).length;
      if (found.every((f) => f.c)) complete++;
      console.log(`${src} p${p} [${cl.box.map((v) => v.toFixed(0)).join(",")}] em ${cl.em.toFixed(1)}: ${found.map((f) => f.c ?? `?(${f.rival ?? ""} ${f.score.toFixed(2)})`).join(" ")}`);
      if (!values.sheet) continue;
      const pad = 4, [x0, y0, x1, y1] = cl.box, w = x1 - x0 + 2 * pad, h = y1 - y0 + 2 * pad, k = 4;
      const parts: string[] = [];
      for (const f of found) {
        for (const d of f.drawings) {
          const it = pg.drawings.items;
          let dd = "";
          for (let i = it.start[d]!; i < it.start[d + 1]!; i++) {
            const xy = it.xy.subarray(8 * i, 8 * i + 8), kind = it.kind[i];
            const P = (j: number) => `${((xy[2 * j]! - x0 + pad) * k).toFixed(1)},${((xy[2 * j + 1]! - y0 + pad) * k).toFixed(1)}`;
            dd += kind === 0 ? `M${P(0)}L${P(1)}` : kind === 1 ? `M${P(0)}C${P(1)} ${P(2)} ${P(3)}` : kind === 2 ? `M${P(0)}H${((xy[2]! - x0 + pad) * k).toFixed(1)}V${((xy[3]! - y0 + pad) * k).toFixed(1)}H${((xy[0]! - x0 + pad) * k).toFixed(1)}Z` : `M${P(0)}L${P(1)}L${P(3)}L${P(2)}Z`;
          }
          parts.push(`<path d="${dd}" fill="#ccc"/>`);
        }
        if (f.ref) {   // (the reference's outline fitted to the shape's box: em, y up, to page space, y down)
          const s = f.ref.shape, bw = f.box[2] - f.box[0], bh = f.box[3] - f.box[1];
          const sx = (bw / Math.max(1e-6, s.aspect * s.height)) * k, sy = (bh / Math.max(1e-6, s.height)) * k;
          const tx = (f.box[0] - x0 + pad) * k, ty = (f.box[3] - y0 + pad) * k;
          parts.push(`<path d="${f.ref.d}" fill="none" stroke="red" stroke-width="${(0.6 / sy).toFixed(4)}" transform="translate(${tx.toFixed(1)} ${(ty + s.bottom * sy).toFixed(1)}) scale(${sx.toFixed(3)} ${(-sy).toFixed(3)}) translate(0 0)"/>`);
        }
        parts.push(`<text x="${((f.box[0] - x0 + pad) * k).toFixed(1)}" y="${(h * k - 2).toFixed(1)}" font-size="10" fill="${f.c ? "red" : "blue"}">${f.c ?? "?"}</text>`);
      }
      svg.push(`<div>${src} p${p}</div><svg width="${(w * k).toFixed(0)}" height="${(h * k + 12).toFixed(0)}">${parts.join("")}</svg>`);
    }
  }
}
console.log(`${clusters} clusters, ${complete} read whole; ${matched} of ${chars} characters matched`);
if (values.sheet) fs.writeFileSync(values.sheet, `<!doctype html><meta charset="utf-8"><body style="font:12px sans-serif">${svg.join("\n")}</body>`);
