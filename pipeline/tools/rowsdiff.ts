// Rows, words, lines, chunks and row rules of sampled pages against Python's (tools/rows_json.py; stage1-text 8; until
// stage 5).
//   node pipeline/tools/rowsdiff.ts [COURSE/SOURCE[:PAGE]...]    the 40 pages of SAMPLE when none is named; a source
//                                                                named alone: all its pages
// A glyph is its origin (x, y): characters the page model names otherwise (accepted, pagediff) don't count. Rows are
// compared as a set, then in order: boxes from ink (accepted) can move a row in the order, whose key is its top. Chunks
// are compared on the lines both have, cut with Python's text profile and the inputs rows_json.py names.

import { execFileSync } from "node:child_process";
import path from "node:path";
import { allCourses, loadCourse } from "../core/course.ts";
import { ROOT } from "../core/root.ts";
import { buildNames } from "../pdf/names.ts";
import { isSpace } from "../core/chars.ts";
import type { Box } from "../core/geom.ts";
import { pyRound } from "../core/py.ts";
import { loadDoc, type PageModel } from "../pdf/page.ts";
import { DrawKind } from "../pdf/paths.ts";
import { chunks } from "../text/chunks.ts";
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
let chunksSame = 0, chunksDiff = 0, rulesSame = 0, rulesDiff = 0;
for (const [c, list] of byCourse) {
  const course = loadCourse(c), names = buildNames(course), options = course.config.options ?? "ABCDE";
  const lines = execFileSync(path.join(ROOT, ".venv", "bin", "python"), [path.join(ROOT, "tools", "rows_json.py"), c, ...list],
    { env: { ...process.env, COURSE: c }, maxBuffer: 1 << 28 }).toString().trim().split("\n");
  for (const line of lines) {
    const py = JSON.parse(line) as { source: string; page: number; rows: G[][]; words: G[][][]; lines: [string, number, number, number][][];
      tp: { widest: number; space: number | null }; chunks: [number, number][][][]; chunks_mcq: [number, number][][][]; row_rules: number[] };
    const doc = loadDoc(course, py.source, names), pg: PageModel = doc.page(py.page), g = pg.glyphs, rows = buildRows(pg);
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
    // chunks of the lines both have, plain and in a multiple-choice piece (the page's line starts)
    const ds = pg.drawings, boxOf = (i: number): Box => [ds.box[4 * i]!, ds.box[4 * i + 1]!, ds.box[4 * i + 2]!, ds.box[4 * i + 3]!];
    const vrules: Box[] = [], strokes: Box[] = [];
    for (let i = 0; i < ds.n; i++) {
      const b = boxOf(i);
      if (ds.kind[i] === DrawKind.V) vrules.push(b);
      else if (ds.kind[i] === DrawKind.SHAPE && b[2] - b[0] < 40 && b[3] - b[1] < 40) strokes.push(b);
    }
    const lineIds = (i: number) => ln.order.subarray(ln.start[i]!, ln.start[i + 1]!);
    const starts = [...new Set(Array.from({ length: ln.n }, (_, i) => [...lineIds(i)].find((k) => !isSpace(ln.c.get(k) ?? g.c[k]!)))
      .filter((k) => k !== undefined).map((k) => pyRound(g.a0[k]!, 1)))];
    const ctx = { widest: py.tp.widest, space: py.tp.space, vrules, strokes, starts: null, options, fonts: doc.fonts };
    for (const [mcq, pyChunks] of [[false, py.chunks], [true, py.chunks_mcq]] as const) {
      const pyBy = new Map(pyLines.map((l, i) => [l, key(pyChunks[i])]));
      oursLines.forEach((l, i) => {
        if (!pyBy.has(l)) return;
        const mine = key(chunks(pg, lineIds(i), { ...ctx, starts: mcq ? starts : null }).map((ch) => ch.map((k) => [g.x[k]!, ln.y[k]!])));
        if (mine === pyBy.get(l)) chunksSame++;
        else { chunksDiff++; if (shown.length < 9) shown.push(`chunks${mcq ? " (mcq)" : ""}: ours ${mine.slice(0, 200)} | Python's ${pyBy.get(l)!.slice(0, 200)}`); }
      });
    }
    // row rules: spec.py's _row_rules
    const rules = pg.rules(), rowRules = [...rules.rowRules(0.4 * pg.w, 0.8)].map((i) => rules.levels.at[i]!);
    if (key(rowRules) === key(py.row_rules)) rulesSame++;
    else { rulesDiff++; shown.push(`row rules: ours ${key(rowRules)} | Python's ${key(py.row_rules)}`); }
    if (shown.length) console.log(`${c}/${py.source} p${py.page + 1}: ${ours.length} rows against ${py.rows.length}\n  ${shown.join("\n  ")}`);
  }
}
console.log(`${pages} pages: rows ${rowsSame} the same, ${rowsDiff} not; words of ${wordsSame} rows the same, ${wordsDiff} not; ${ordered} pages ordered otherwise`);
console.log(`lines ${linesSame} the same, ${linesDiff} not; ${linesOrdered} pages ordered otherwise`);
console.log(`chunks of ${chunksSame} lines the same, ${chunksDiff} not (each line twice: plain and multiple-choice)`);
console.log(`row rules of ${rulesSame} pages the same, ${rulesDiff} not`);
process.exitCode = rowsDiff || wordsDiff || linesDiff || chunksDiff || rulesDiff ? 1 : 0;
