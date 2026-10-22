// Rows, words (and, with tasks 2.4-2.5, lines and chunks) of sampled pages against Python's (tools/rows_json.py;
// stage1-text 8; until stage 5).
//   node pipeline/tools/rowsdiff.ts [COURSE/SOURCE:PAGE...]      the 40 pages of SAMPLE when none is named
// A glyph is its origin (x, y): characters the page model names otherwise (accepted, pagediff) don't count. Rows are
// compared as a set, then in order: boxes from ink (accepted) can move a row in the order, whose key is its top.

import { execFileSync } from "node:child_process";
import path from "node:path";
import { allCourses, loadCourse } from "../core/course.ts";
import { ROOT } from "../core/root.ts";
import { buildNames } from "../pdf/names.ts";
import { loadDoc, type PageModel } from "../pdf/page.ts";
import { buildLines, buildRows } from "../text/rows.ts";

/** two pages a course (its latest paper's 4th page, its scheme's 4th), and the pages the design names */
function sample(): string[] {
  const out: string[] = [];
  for (const c of allCourses()) {
    const course = loadCourse(c), latest = course.papers().filter((p) => p.startsWith("modern_")).at(-1) ?? course.papers().at(-1)!;
    out.push(`${c}/${latest}_paper:3`, `${c}/${latest}_ms:3`);
  }
  return [...out, "ah-mathematics/old_ah_2012_ms:8", "ah-mathematics/old_ah_2013_ms:12", "higher-physics/modern_2023_paper:38",
    "higher-physics/revised_higher_2015_paper:5", "n5-graphic-communication/modern_2016_paper:18", "higher-chemistry/revised_higher_2014_paper:11",
    "n5-computing-science/modern_2025_paper:10", "ah-physics/old_ah_2011_ms:17"];
}

type G = [string, number, number];
const specs = process.argv.slice(2).length ? process.argv.slice(2) : sample();
const byCourse = new Map<string, string[]>();
for (const s of specs) { const [c, rest] = s.split("/") as [string, string]; (byCourse.get(c) ?? byCourse.set(c, []).get(c)!).push(rest); }

let pages = 0, rowsSame = 0, rowsDiff = 0, wordsSame = 0, wordsDiff = 0, ordered = 0, linesSame = 0, linesDiff = 0, linesOrdered = 0;
for (const [c, list] of byCourse) {
  const course = loadCourse(c), names = buildNames(course);
  const lines = execFileSync(path.join(ROOT, ".venv", "bin", "python"), [path.join(ROOT, "tools", "rows_json.py"), c, ...list],
    { env: { ...process.env, COURSE: c }, maxBuffer: 1 << 28 }).toString().trim().split("\n");
  for (const line of lines) {
    const py = JSON.parse(line) as { source: string; page: number; rows: G[][]; words: G[][][]; lines: [string, number, number, number][][] };
    const pg: PageModel = loadDoc(course, py.source, names).page(py.page), g = pg.glyphs, rows = buildRows(pg);
    const ident = (k: number): G => ["", g.x[k]!, g.y[k]!];
    const ours: G[][] = [], words: G[][][] = [];
    for (let r = 0; r < rows.n; r++) {
      const ids = [...rows.order.subarray(rows.start[r]!, rows.start[r + 1]!)];
      ours.push(ids.map(ident));
      const ws = new Map<number, G[]>();
      for (const k of ids) if (rows.word[k]! >= 0) (ws.get(rows.word[k]!) ?? ws.set(rows.word[k]!, []).get(rows.word[k]!)!).push(ident(k));
      words.push([...ws.values()]);
    }
    pages++;
    const key = (x: unknown) => JSON.stringify(x), at = (r: G[]) => key(r.map((e) => [e[1], e[2]]));
    const pyRows = py.rows.map(at), pyWords = new Map(py.rows.map((r, i) => [at(r), key(py.words[i]!.map((w) => w.map((e) => [e[1], e[2]])))]));
    const mine = ours.map(at), pyHas = new Set(pyRows), oursHas = new Set(mine), shown: string[] = [];
    mine.forEach((r, i) => {
      if (!pyHas.has(r)) { rowsDiff++; if (shown.length < 3) shown.push(`ours alone: ${r.slice(0, 200)}`); return; }
      rowsSame++;
      if (pyWords.get(r) === key(words[i]!.map((w) => w.map((e) => [e[1], e[2]])))) wordsSame++;
      else { wordsDiff++; shown.push(`words: ours ${key(words[i]!.map((w) => w.map((e) => [e[1], e[2]]))).slice(0, 240)} | Python's ${pyWords.get(r)!.slice(0, 240)}`); }
    });
    pyRows.forEach((r) => { if (!oursHas.has(r)) { rowsDiff++; if (shown.length < 3) shown.push(`Python's alone: ${r.slice(0, 200)}`); } });
    const common = mine.filter((r) => pyHas.has(r)), pyCommon = pyRows.filter((r) => oursHas.has(r));
    if (key(common) !== key(pyCommon)) { ordered++; shown.push("the same rows in another order"); }
    // lines: glyphs by origin as the line reads it, with their levels
    const ln = buildLines(pg), lineKey = (l: [number, number, number][]) => key(l);
    const oursLines = Array.from({ length: ln.n }, (_, i) => lineKey([...ln.order.subarray(ln.start[i]!, ln.start[i + 1]!)].map((k) => [g.x[k]!, ln.y[k]!, ln.lv[k]!])));
    const pyLines = py.lines.map((l) => lineKey(l.map((e) => [e[1], e[2], e[3]])));
    const pyL = new Set(pyLines), ourL = new Set(oursLines);
    for (const l of oursLines) { if (pyL.has(l)) linesSame++; else { linesDiff++; if (shown.length < 6) shown.push(`line, ours alone: ${l.slice(0, 220)}`); } }
    for (const l of pyLines) if (!ourL.has(l)) { linesDiff++; if (shown.length < 6) shown.push(`line, Python's alone: ${l.slice(0, 220)}`); }
    if (key(oursLines.filter((l) => pyL.has(l))) !== key(pyLines.filter((l) => ourL.has(l)))) { linesOrdered++; shown.push("the same lines in another order"); }
    if (shown.length) console.log(`${c}/${py.source} p${py.page + 1}: ${ours.length} rows against ${py.rows.length}\n  ${shown.join("\n  ")}`);
  }
}
console.log(`${pages} pages: rows ${rowsSame} the same, ${rowsDiff} not; words of ${wordsSame} rows the same, ${wordsDiff} not; ${ordered} pages ordered otherwise`);
console.log(`lines ${linesSame} the same, ${linesDiff} not; ${linesOrdered} pages ordered otherwise`);
process.exitCode = rowsDiff || wordsDiff || linesDiff ? 1 : 0;
