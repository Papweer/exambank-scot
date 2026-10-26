// The comparison's words on a sheet (docs/converter/run_and_tools.md, "Contact sheets"): each word the area rule failed
// (or every word, --all; or a word's every place, --word) from a course's
// last captures, three panels a row: its printed ink, its drawn ink placed where it fitted, and both (printed red,
// drawn green, what neither explains blue). With --collisions, each text over a line instead (every one with --all):
// its print and its drawing placed, text black and lines grey, and both, the ink over a line the print does not
// explain blue. With --lines, each frame's lines that fail (every one with --all; one with --frame K): the print's,
// the drawing's, both; with --pictures, each picture that fails so. The rows are listed on stdout in order.
//   node pipeline/tools/comparesheet.ts --course C [ids…] [--all | --word W | --collisions | --lines [--frame K] | --pictures] [--most 80] --out sheet.png

import fs from "node:fs";
import path from "node:path";
import { parseArgs } from "node:util";
import { loadCourse } from "../core/course.ts";
import { encodePng } from "../core/png.ts";
import { at, type Mask } from "../look/ink.ts";
import { compareQuestion } from "../compare/report.ts";
import { QuestionContext, workerEnv } from "../run/context.ts";
import type { DrawMeta } from "../compare/browser.ts";

const { values, positionals } = parseArgs({ allowPositionals: true, options: { course: { type: "string" }, all: { type: "boolean" }, word: { type: "string" }, collisions: { type: "boolean" }, lines: { type: "boolean" }, pictures: { type: "boolean" }, frame: { type: "string" }, most: { type: "string" }, out: { type: "string" } } });
if (!values.course || !values.out) { process.stderr.write("usage: comparesheet.ts --course C [ids…] [--all] [--most 80] --out sheet.png\n"); process.exit(2); }
const course = loadCourse(values.course), dir = path.join(course.path.cache, "captures"), most = Number(values.most ?? 80), env = workerEnv();
const ids = positionals.length ? positionals : fs.readdirSync(dir).filter((f) => f.endsWith(".json")).map((f) => f.slice(0, -5)).sort();
const rows: { label: string; p: Mask; d: Mask; u: Mask; pl?: Mask; dl?: Mask }[] = [];
for (const id of ids) {
  if (rows.length >= most) break;
  const meta = JSON.parse(fs.readFileSync(path.join(dir, `${id}.json`), "utf8")) as DrawMeta, pngs = meta.columns.map((_, k) => new Uint8Array(fs.readFileSync(path.join(dir, `${id}-${k}.png`))));
  compareQuestion(new QuestionContext(course, id as never, env), meta, pngs, { digest: null, checker: "" }, values.pictures ? {
    onPicture: (c) => { if ((values.all || c.failed) && rows.length < most) rows.push({ label: `${id} ${c.id}`, p: c.printed, d: c.drawn, u: c.unexplained }); },
  } : values.lines ? {
    onLines: (c) => { if ((values.all || c.failed || values.frame) && (!values.frame || c.key === values.frame) && rows.length < most) rows.push({ label: `${id} ${c.key}`, p: c.printed, d: c.drawn, u: c.unexplained }); },
  } : values.collisions ? {
    onCollision: (c) => { if ((values.all || c.failed) && rows.length < most) rows.push({ label: `${id} ${c.id}`, p: c.printed, d: c.drawn, u: c.unexplained, pl: c.printedLines, dl: c.drawnLines }); },
  } : {
    onWord: (w) => { if ((values.all || w.failed || w.text === values.word) && (!values.word || w.text === values.word) && rows.length < most) rows.push({ label: `${id} ${w.id} "${w.text}" ${w.area.toFixed(4)} em²`, p: w.printed, d: w.drawn, u: w.unexplained }); },
  });
}
if (!rows.length) { console.log(values.lines ? "no lines" : values.collisions ? "no collisions" : "no words"); process.exit(0); }
const G = 6, W = Math.max(...rows.map((r) => r.p.w)) , H = rows.reduce((n, r) => n + r.p.h + G, 0), WW = 3 * W + 4 * G, img = new Uint8Array(WW * H * 3).fill(255);
let y = 0;
rows.forEach((r, k) => {
  console.log(`${k + 1}. ${r.label}`);
  for (let j = 0; j < r.p.h; j++) for (let i = 0; i < r.p.w; i++) {
    const p = at(r.p, i, j), d = at(r.d, i, j), u = at(r.u, i, j), put = (x: number, c: number[]) => img.set(c, 3 * ((y + j) * WW + x));
    if (r.pl && at(r.pl, i, j)) put(G + i, [170, 170, 170]);
    if (r.dl && at(r.dl, i, j)) put(2 * G + W + i, [170, 170, 170]);
    if (p) put(G + i, [0, 0, 0]);
    if (d) put(2 * G + W + i, [0, 0, 0]);
    if (p || d || u) put(3 * G + 2 * W + i, u ? [40, 80, 255] : p && d ? [90, 90, 90] : p ? [230, 40, 40] : [40, 170, 40]);
  }
  y += r.p.h + G;
});
fs.writeFileSync(values.out, encodePng(WW, H, img));
console.log(`${rows.length} ${values.lines ? "frames" : values.collisions ? "texts" : "words"} on ${values.out}`);
