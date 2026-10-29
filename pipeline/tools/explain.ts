// What the pipeline reads of a question or a page, and which rules decided it, in text (docs/converter/run_and_tools.md,
// "explain").
//   node pipeline/tools/explain.ts --course C ID                     the question's pieces, regions and each piece's lines
//   node pipeline/tools/explain.ts --course C ID glyphs [--in p3:x0,y0,x1,y1]   each glyph: character, family, size, sy, box, its
//                                                                  line's baseline, line and level
//   node pipeline/tools/explain.ts --course C ID rows [--piece K]    each piece's rows, lines (levels) and chunks
//   node pipeline/tools/explain.ts --course C SOURCE page N [--svg out.svg]   a page's items, coloured by kind and furniture
//   node pipeline/tools/explain.ts --course C index PAPER            a paper's index: questions, parts, marks, rows, problems
//   node pipeline/tools/explain.ts --course C ID claims [--piece K]   every item of the regions by owner and reason, unclaimed ones
//   node pipeline/tools/explain.ts --course C ID reset              each re-set text's decision (tracking, scaled, re-broken…)
//   node pipeline/tools/explain.ts --course C ID formulas [--piece K]   each formula: its place, size and LaTeX, its own
//                                                                  settings, MathJax's setting against the reading, the maths
//                                                                  check's verdicts (MathJax started: as a run sets them)
//   node pipeline/tools/explain.ts --course C ID why SELECTOR       the rule decisions that touched the selection, with their
//                                                                  measurements (g:<page>:<id> a glyph, d:<page>:<id> a drawing,
//                                                                  p<page>:x0,y0,x1,y1 an area)
// A question's ID is its site id (modern_2024_p2_q14); its spec comes from the committed index file (index/spec.ts). claims,
// reset and why build the run's own question context in-process, with its caches; MathJax is not started (but by
// formulas), so on a formula course a formula run stays as read and the layout measures it at its printed box (reset and why may differ
// from a run's there: the work file's `reset` holds the run's own).

import fs from "node:fs";
import { parseArgs } from "node:util";
import { isSpace } from "../core/chars.ts";
import { loadCourse, type Course } from "../core/course.ts";
import type { Box } from "../core/geom.ts";
import { indexPaper } from "../index/run.ts";
import { questionSpec, type SpecRegion } from "../index/spec.ts";
import { docMeasures } from "../measures/document.ts";
import { Furn } from "../measures/furniture.ts";
import { buildNames, type NameTable } from "../pdf/names.ts";
import { loadDoc, type DocModel, type PageModel } from "../pdf/page.ts";
import { DrawKind } from "../pdf/paths.ts";
import { chunks, Crossings, Ends } from "../text/chunks.ts";
import { segments, strokeEnds } from "../structure/decorations.ts";
import { tracing, type TraceEvent } from "../core/trace.ts";
import { QuestionContext, workerEnv } from "../run/context.ts";
import { runStages, STAGE_ORDER } from "../run/stages.ts";
import { claimedSides, claimSide } from "../structure/region.ts";
import { ItemKind, NOBODY, PAGE, PENDING, Why } from "../structure/claims.ts";

const { values, positionals } = parseArgs({ allowPositionals: true, options: { course: { type: "string" }, in: { type: "string" }, piece: { type: "string" }, svg: { type: "string" } } });
const USAGE = "usage: explain.ts --course C ID [glyphs|rows|claims|reset|formulas|why SELECTOR] | SOURCE page N [--svg F] | index PAPER";
if (!values.course || !positionals.length) { process.stderr.write(USAGE + "\n"); process.exit(2); }
const course = loadCourse(values.course);
let names: NameTable | null = null;
const docs = new Map<string, DocModel>();
const doc = (src: string) => { names ??= buildNames(course); let d = docs.get(src); if (!d) docs.set(src, (d = loadDoc(course, src, names))); return d; };
const f1 = (v: number) => v.toFixed(1), box = (b: ArrayLike<number>) => `[${Array.from(b, f1).join(", ")}]`;
const inside = (b: ArrayLike<number>, r: ArrayLike<number>) => { const cx = (b[0]! + b[2]!) / 2, cy = (b[1]! + b[3]!) / 2; return r[0]! <= cx && cx <= r[2]! && r[1]! <= cy && cy <= r[3]!; };

/** a region's glyphs by the page's lines, each line's text with its level marks (^ a superscript, _ a subscript) */
function linesOf(pg: PageModel, rect: ArrayLike<number>): { text: string; ids: number[] }[] {
  const ls = pg.lines(), g = pg.glyphs, out: { text: string; ids: number[] }[] = [];
  for (let l = 0; l < ls.n; l++) {
    const ids: number[] = [];
    for (let i = ls.start[l]!; i < ls.start[l + 1]!; i++) { const k = ls.order[i]!; if (inside(g.box.subarray(4 * k, 4 * k + 4), rect)) ids.push(k); }
    if (!ids.some((k) => !isSpace(g.c[k]!))) continue;
    let text = "", lv = 0;
    for (const k of ids) {
      const v = ls.lv[k]!;
      if (v !== lv) { text += v > lv ? "^" : "_"; lv = v; }
      text += ls.c.get(k) ?? g.c[k]!;
    }
    out.push({ text: text.trim(), ids });
  }
  return out;
}

function question(id: string): void {
  const spec = questionSpec(course, id);
  console.log(`${spec.id}  ${spec.type}${spec.answer ? `  answer ${spec.answer}` : ""}  number p${spec.number.page} ${box(spec.number.box)}`);
  if (spec.parts.length) console.log(`parts: ${spec.parts.map((p) => `${p.label}${p.marks !== null ? `:${p.marks}` : ""}`).join(" ")}`);
  const side = (title: string, pieces: typeof spec.pieces) => {
    for (const p of pieces) {
      if (values.piece && p.key !== values.piece) continue;
      console.log(`\n${title} ${p.key}: ${p.regions.map((r) => `${r.doc.replace(/^.*_/, "")} p${r.page} ${box(r.rect)}`).join(", ")}${p.labels.length ? `  labels ${p.labels.map((l) => `${l.text}@p${l.page}`).join(" ")}` : ""}`);
      for (const r of p.regions) for (const l of linesOf(doc(r.doc).page(r.page), r.rect)) console.log(`  ${l.text}`);
    }
  };
  side("paper", spec.pieces);
  side("scheme", spec.msPieces);
  if (spec.head) console.log(`\nscheme head: p${spec.head.page} ${box(spec.head.rect)}`);
}

function regionsOf(id: string): SpecRegion[] {
  const spec = questionSpec(course, id);
  return [...spec.pieces, ...spec.msPieces].filter((p) => !values.piece || p.key === values.piece).flatMap((p) => p.regions);
}

function glyphs(id: string): void {
  let areas: SpecRegion[] = regionsOf(id);
  if (values.in) {
    const m = /^p(\d+):([\d.]+),([\d.]+),([\d.]+),([\d.]+)$/.exec(values.in);
    if (!m) throw new Error(`--in p3:x0,y0,x1,y1, not ${values.in}`);
    areas = areas.filter((r) => r.page === Number(m[1])).map((r) => ({ ...r, rect: [Number(m[2]), Number(m[3]), Number(m[4]), Number(m[5])] as Box }));
  }
  for (const r of areas) {
    const d = doc(r.doc), pg = d.page(r.page), g = pg.glyphs, ln = pg.lines(), fu = docMeasures(d, names!).furniture[r.page]!.glyph;
    console.log(`${r.doc} p${r.page} ${box(r.rect)}`);
    for (let k = 0; k < g.n; k++) {
      if (isSpace(g.c[k]!) || !inside(g.box.subarray(4 * k, 4 * k + 4), r.rect)) continue;
      const f = d.fonts[g.font[k]!]!;
      console.log(`  g:${r.page}:${k} ${JSON.stringify(g.c[k])} ${f.family}${g.bold[k] ? " bold" : ""}${g.italic[k] ? " italic" : ""} ${g.size[k]!.toFixed(2)}${g.sy[k] !== 1 ? ` sy ${g.sy[k]!.toFixed(2)}` : ""} box ${box(g.box.subarray(4 * k, 4 * k + 4))} y ${ln.y[k]!.toFixed(1)} line ${ln.line[k]} lv ${ln.lv[k]}${fu[k] ? `  furniture ${fu[k]}` : ""}`);
    }
  }
}

function rows(id: string): void {
  for (const r of regionsOf(id)) {
    const d = doc(r.doc), pg = d.page(r.page), m = docMeasures(d, names!), ds = pg.drawings;
    const vrules: Box[] = [], segs: number[][] = [], ends: number[][] = [];
    for (let i = 0; i < ds.n; i++) {
      if (ds.kind[i] === DrawKind.V) vrules.push([ds.box[4 * i]!, ds.box[4 * i + 1]!, ds.box[4 * i + 2]!, ds.box[4 * i + 3]!]);
      segs.push(...segments(pg, i));
      ends.push(...strokeEnds(pg, i));
    }
    const ctx = { widest: m.text.widest, space: m.text.space, vrules, crossings: new Crossings(segs), ends: new Ends(ends), starts: null, options: course.options, fonts: d.fonts };
    console.log(`${r.doc} p${r.page} ${box(r.rect)}`);
    for (const l of linesOf(pg, r.rect)) {
      const parts = chunks(pg, l.ids, ctx).map((ch) => ch.map((k) => pg.glyphs.c[k]).join(""));
      console.log(`  ${l.text}${parts.length > 1 ? `\n    chunks: ${parts.map((t) => JSON.stringify(t.trim())).join(" | ")}` : ""}`);
    }
  }
}

function page(src: string, p: number): void {
  const d = doc(src), pg = d.page(p), fu = docMeasures(d, names!).furniture[p]!, g = pg.glyphs, ds = pg.drawings, pics = pg.pictures;
  let furn = 0;
  for (let k = 0; k < g.n; k++) if (fu.glyph[k]) furn++;
  console.log(`${src} p${p}: ${pg.w} × ${pg.h} pt, ${g.n} glyphs (${furn} furniture), ${ds.n} drawings, ${pics.n} pictures`);
  for (const l of linesOf(pg, [0, 0, pg.w, pg.h])) console.log(`  ${l.text}`);
  if (!values.svg) return;
  const rect = (b: ArrayLike<number>, i: number, colour: string, w = 0.4) => `<rect x="${f1(b[4 * i]!)}" y="${f1(b[4 * i + 1]!)}" width="${f1(Math.max(0.3, b[4 * i + 2]! - b[4 * i]!))}" height="${f1(Math.max(0.3, b[4 * i + 3]! - b[4 * i + 1]!))}" fill="none" stroke="${colour}" stroke-width="${w}"/>`;
  const out: string[] = [`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${pg.w} ${pg.h}" width="${pg.w * 1.5}" height="${pg.h * 1.5}"><rect width="100%" height="100%" fill="white"/>`];
  for (let i = 0; i < pics.n; i++) out.push(rect(pics.box, i, "#2a9d8f", 0.8));
  for (let d2 = 0; d2 < ds.n; d2++) out.push(rect(ds.box, d2, fu.drawing[d2] ? "#bbbbbb" : "#e76f51"));
  for (let k = 0; k < g.n; k++) if (!isSpace(g.c[k]!)) out.push(rect(g.box, k, fu.glyph[k] === Furn.NONE ? "#264653" : "#bbbbbb", 0.25));
  out.push(`<line x1="0" y1="${f1(docMeasures(d, names!).footer[p]!)}" x2="${pg.w}" y2="${f1(docMeasures(d, names!).footer[p]!)}" stroke="#e9c46a"/></svg>`);
  fs.writeFileSync(values.svg, out.join("\n"));
  console.log(`(written ${values.svg}: glyphs dark, drawings red, pictures green, furniture grey, the footer line yellow)`);
}

function index(paper: string): void {
  names ??= buildNames(course);
  const { file, facts, problems } = indexPaper(course as Course, paper, names);
  console.log(`${paper}: ${file.questions.length} questions, ${file.key.length} key letters, ${file.supplements.length} sheets, ${Object.keys(file.credits).length} questions credited`);
  for (const q of file.questions) {
    const f = facts.find((x) => x.part === q.part && x.q === q.q);
    console.log(`  ${q.part}_${q.q} ${q.type} ${q.marks} p${q.page} ${box(q.box)} regions ${q.regions.map((r) => `p${r.page}`).join(",")}${q.parts ? `  parts ${q.parts.map((p) => p.label).join(" ")}` : ""}${f ? `  facts ${f.parts.map((p) => `${p.label}:${p.marks}`).join(" ")}` : ""}${q.scheme ? `  rows ${Object.keys(q.scheme.rows).join(" ") || "q"}` : ""}`);
  }
  for (const p of problems) console.log(`  problem: ${p}`);
}

const WHY = Object.fromEntries(Object.entries(Why).map(([k, v]) => [v, k.toLowerCase()]));

/** a subject in words: a glyph's character, a drawing's kind and box */
function said(subject: string): string {
  const m = /^(.+)\/(\d+)\/([gdpo])(\d+)$/.exec(subject);
  if (!m) return subject;
  const pg = doc(m[1]!).page(Number(m[2])), k = Number(m[4]);
  if (m[3] === "g") return `g:${m[2]}:${k} ${JSON.stringify(pg.glyphs.c[k])}`;
  if (m[3] === "d") return `d:${m[2]}:${k} ${["H", "V", "shape"][pg.drawings.kind[k]!]} ${box(pg.drawings.box.subarray(4 * k, 4 * k + 4))}`;
  if (m[3] === "p") return `picture p${m[2]}:${k} ${box(pg.pictures.box.subarray(4 * k, 4 * k + 4))}`;
  return `object ${k} p${m[2]}`;
}
const show = (e: TraceEvent) => `${e.rule}${e.verdict === undefined ? "" : e.verdict ? " yes" : " no"}  ${e.subjects.slice(0, 6).map((x) => said(String(x))).join(", ")}${e.subjects.length > 6 ? ` …(${e.subjects.length})` : ""}${e.measured ? `  ${Object.entries(e.measured).map(([k, v]) => `${k} ${Math.round(v * 1000) / 1000}`).join(", ")}` : ""}`;

function claimsOf(id: string): void {
  const ctx = new QuestionContext(course, id as never, workerEnv());
  for (const side of ["paper", "ms"] as const) {
    if (side === "ms" && !ctx.spec().msPieces.length) continue;
    const s = claimSide(ctx, side);
    console.log(`${side} (${s.doc}): pieces ${s.pieces.map((p) => p.key).join(" ")}${s.same.size ? `, merged ${[...s.same].map(([a, b]) => `${a}→${b}`).join(" ")}` : ""}; ${s.slots.length} slots, ${s.objects.length} objects, ${s.claims.conflicts.length} conflicts`);
    for (const [page, m] of s.members) {
      const pg = ctx.page(s.doc, page), counts = new Map<string, number>(), lost: string[] = [];
      for (const [kind, of, n] of [[ItemKind.GLYPH, m.glyph, "glyph"], [ItemKind.DRAWING, m.drawing, "drawing"], [ItemKind.PICTURE, m.picture, "picture"]] as const) {
        for (let i = 0; i < of.length; i++) {
          if (of[i]! < 0 || (values.piece && s.pieces[of[i]!]?.key !== values.piece) || (kind === ItemKind.GLYPH && isSpace(pg.glyphs.c[i]!))) continue;
          const owner = s.claims.owner(kind, page, i), why = WHY[s.claims.why(kind, page, i)] ?? "none";
          const key = `${n} ${owner === NOBODY ? "unclaimed" : owner === PENDING ? "pending" : owner === PAGE ? why : why}`;
          counts.set(key, (counts.get(key) ?? 0) + 1);
          if (owner === NOBODY || owner === PENDING) lost.push(kind === ItemKind.GLYPH ? `g:${page}:${i} ${JSON.stringify(pg.glyphs.c[i])}` : `${n[0]}:${page}:${i}`);
        }
      }
      console.log(`  p${page}: ${[...counts].sort().map(([k, v]) => `${k} ${v}`).join(", ")}`);
      if (lost.length) console.log(`    unclaimed: ${lost.slice(0, 30).join(", ")}${lost.length > 30 ? " …" : ""}`);
    }
  }
}

/** a selector as a test of subjects */
function selector(sel: string, ctx: QuestionContext): (s: string) => boolean {
  let m = /^([gdp]):(\d+):(\d+)$/.exec(sel);
  if (m) { const end = `/${m[2]}/${m[1]}${m[3]}`; return (s) => s.endsWith(end); }
  m = /^p(\d+):([\d.]+),([\d.]+),([\d.]+),([\d.]+)$/.exec(sel);
  if (!m) throw new Error(`a selector is g:<page>:<id>, d:<page>:<id> or p<page>:x0,y0,x1,y1, not ${sel}`);
  const page = Number(m[1]), r = [m[2], m[3], m[4], m[5]].map(Number), want = new Set<string>();
  const spec = ctx.spec();
  for (const d of new Set([...spec.pieces, ...spec.msPieces].flatMap((p) => p.regions.filter((x) => x.page === page).map((x) => x.doc)))) {
    const pg = ctx.page(d, page);
    for (const [items, n, tag] of [[pg.glyphs.box, pg.glyphs.n, "g"], [pg.drawings.box, pg.drawings.n, "d"], [pg.pictures.box, pg.pictures.n, "p"]] as const)
      for (let i = 0; i < n; i++) if (inside(items.subarray(4 * i, 4 * i + 4), r)) want.add(`${d}/${page}/${tag}${i}`);
  }
  return (s) => want.has(s);
}

function why(id: string, sel: string): void {
  const ctx = new QuestionContext(course, id as never, workerEnv()), select = selector(sel, ctx);
  const { events } = tracing(() => runStages(ctx, STAGE_ORDER), { select });
  console.log(`${id} ${sel}: ${events.length} decisions`);
  for (const e of events) console.log(`  ${show(e)}`);
}

function resetOf(id: string): void {
  const ctx = new QuestionContext(course, id as never, workerEnv());
  const { events } = tracing(() => runStages(ctx, ["export"]), { select: () => true });
  const mine = events.filter((e) => e.rule.startsWith("reset."));
  console.log(`${id}: ${mine.length} re-set texts changed (the others fit as they are)`);
  for (const e of mine) console.log(`  ${show(e)}`);
}

/** each formula of a question as a run reads, sets and checks it (MathJax started, as in a worker) */
async function formulasOf(id: string): Promise<void> {
  const [{ startMathJax, numberShare }, { formulaRuns, mathsMisses }, { places }, { mathsCheck }, { clearMaths }] = await Promise.all([import("../maths/mathjax.ts"),
    import("../maths/run.ts"), import("../maths/places.ts"), import("../checks/maths.ts"), import("../../site/js/core/maths.js")]);
  await startMathJax();
  mathsMisses();
  clearMaths();
  const ctx = new QuestionContext(course, id as never, workerEnv()), failures = mathsCheck(ctx).failures;
  for (const s of claimedSides(ctx)) for (const r of formulaRuns(ctx, s)) {
    const f = r.f, key = s.pieces[f.piece]?.key ?? "?", at = `p${f.page} [${f.box.map((v) => v.toFixed(0)).join(",")}]`;
    if (values.piece && key !== values.piece) continue;
    console.log(`${s.side} ${key} ${at} ${f.size.toFixed(2)} pt  ${f.tex}`);
    console.log(`    own ${JSON.stringify(r.own)}${r.sy !== 1 ? `, sy ${r.sy}` : ""}${r.typeset.ok ? "" : `; does not compile: ${r.typeset.error}`}`);
    if (r.typeset.ok) {
      const pl = places(f.expect, r.typeset, f.size, r.own.num ?? numberShare(r.style)), em = f.size;
      const worst = (k: (p: (typeof pl.pairs)[number]) => number) => pl.pairs.reduce<(typeof pl.pairs)[number] | null>((a, b) => (a === null || k(b) > k(a) ? b : a), null);
      const dx = worst((p) => Math.abs(p.dx)), dy = worst((p) => Math.abs(p.dy ?? 0));
      console.log(`    ${pl.same ? "set as read" : `set otherwise: ${pl.differs.map((d) => `${d.place || "base"} "${d.printed}" drawn "${d.drawn}"`).join("; ")}`}; width ${f1(pl.width[0])} printed, ${f1(pl.width[1])} drawn`
        + `${dx ? `; most along "${dx.c}" ${(dx.dx / em).toFixed(2)} em` : ""}${dy?.dy ? `; most up or down "${dy.c}" ${(dy.dy / em).toFixed(2)} em` : ""}`);
    }
    for (const x of failures.filter((x) => x.side === s.side && x.text === f.tex && x.message.startsWith(at))) console.log(`    ${x.code}: ${x.message.slice(at.length + 1)}`);
  }
}

const [first, second, third] = positionals as [string, string | undefined, string | undefined];
if (first === "index" && second) index(second);
else if (second === "page" && third !== undefined) page(first, Number(third));
else if (second === "glyphs") glyphs(first);
else if (second === "rows") rows(first);
else if (second === "claims") claimsOf(first);
else if (second === "reset") resetOf(first);
else if (second === "formulas") await formulasOf(first);
else if (second === "why" && third) why(first, third);
else if (!second) question(first);
else { process.stderr.write(USAGE + "\n"); process.exit(2); }
