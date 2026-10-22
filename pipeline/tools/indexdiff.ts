// The index against the committed files and Python's converted regions (stage1-index 8; until stage 5).
//   node pipeline/tools/indexdiff.ts COURSE [PAPER...] [--examples N] [--json FILE] [--record]
// Questions: (part, number, page) against index/<paper>_paper.json, number boxes within 0.5 pt across and their
// middles within 2 pt (word quads reach the font's ascender, glyph boxes are one em), the pages of their regions (a
// region Python kept holding nothing outside furniture is none now: G4); the number columns per parity against
// profile.number_x (the median of the committed boxes). Schemes: the key, the written questions and their pages, and
// each question's top: under a row rule equal to Python's (G5), else its line's ink (class). Part trees and scheme
// rows' labels against parts_<paper>.json; facts against the classification files; supplementary sheets and credits
// against <paper>_supp.json and <paper>_credits.json.

import fs from "node:fs";
import path from "node:path";
import { parseArgs } from "node:util";
import { loadCourse } from "../core/course.ts";
import { readJson, readJsonOr } from "../core/json.ts";
import { median } from "../core/stats.ts";
import { pyRound } from "../core/py.ts";
import { ixDoc, type IxDoc } from "../index/doc.ts";
import { empty, findQuestions } from "../index/questions.ts";
import { readScheme } from "../index/scheme.ts";
import { readOverrides, readParts, type QuestionParts } from "../index/parts.ts";
import { readFacts, type Fixes } from "../index/facts.ts";
import { readSupplements, type Sheet } from "../index/supplements.ts";
import { readCredits, type Credit, type CreditOverrides } from "../index/credits.ts";
import { docMeasures } from "../measures/document.ts";
import { buildNames } from "../pdf/names.ts";
import { loadDoc } from "../pdf/page.ts";
import { DrawKind } from "../pdf/paths.ts";
import { Differences } from "./accepted.ts";

const { values, positionals } = parseArgs({ allowPositionals: true, options: { examples: { type: "string" }, json: { type: "string" }, record: { type: "boolean" } } });
const [course, ...only] = positionals;
if (!course) throw new Error("usage: indexdiff.ts COURSE [PAPER...]");
const c = loadCourse(course), names = buildNames(c), diffs = new Differences("index", [
  { id: "empty-regions", explains: (k) => k === "regions: an empty region dropped" },
  { id: "scheme-ink-tops", explains: (k) => k === "scheme top: ink" },
  { id: "scheme-boundaries", explains: (k) => k === "scheme regions: pages by the boundary" },
  { id: "scheme-rules-from-levels", explains: (k, e) => k === "scheme top under a row rule" && (e.committed as number) < (e.ours as number) },
  { id: "facts-of-merged-questions", explains: (k, e) => k === "facts" && e.merged === true && String(e.classification).split(" ")[1] === String(e.ours).split(" ")[1] },
  { id: "missed-labels", explains: (k, e) => k === "facts: problem" && String(e.problem).includes(": a missed label?") },
  { id: "supp-heads-from-glyphs", explains: (k) => k === "supplementary sheet heading box: the em box" },
  { id: "spreads-across-the-fold", explains: (k, e) => k === "supplementary sheet: spread" && e.spread === true },
  { id: "sheets-sharing-a-page", explains: (k, e) => k === "supplementary sheet: ours alone" && e.shared === true },
], Number(values.examples ?? 8));
const creditFixes = readJsonOr<CreditOverrides>(path.join(c.dir, "credit_overrides.json"), {});
const merged = readJsonOr<{ merged?: Record<string, string> }>(path.join(c.path.classification, "identical.json"), {}).merged ?? {};

/** a region of Python's holding nothing outside furniture under the page's content top but its header bands' ink and,
 *  in a scheme, table rules (G4, rule A: a repeated table header and its rules are no region; its row is the next
 *  question's head) */
function emptyBelowTop(ix: IxDoc, s: { page: number; rect: number[] }, rules = false): boolean {
  const r = s.rect, top = Math.max(r[1]!, ix.page(s.page).top), pg = ix.doc.page(s.page), fu = ix.measures.furniture[s.page]!, bands = fu.bands;
  const free = (b: ArrayLike<number>, i: number) => {
    const cx = (b[4 * i]! + b[4 * i + 2]!) / 2, cy = (b[4 * i + 1]! + b[4 * i + 3]!) / 2;
    if (!(r[0]! <= cx && cx <= r[2]! && top <= cy && cy <= r[3]!)) return false;
    for (let k = 0; k < bands.length; k += 2) if (bands[k]! <= cy && cy <= bands[k + 1]!) return false;
    return true;
  };
  const g = pg.glyphs, ds = pg.drawings;
  for (let k = 0; k < g.n; k++) if (!fu.glyph[k] && g.c[k]!.trim() && free(g.box, k)) return false;
  for (let d = 0; d < ds.n; d++) if (!fu.drawing[d] && (rules || ds.kind[d] === DrawKind.SHAPE) && free(ds.box, d)) return false;   // (a paper's
                                                    // ruled answer space is content; a scheme table's borders are not)
  for (let i = 0; i < pg.pictures.n; i++) if (free(pg.pictures.box, i)) return false;
  return true;
}

/** a region's ink (outside furniture, header bands and rules) all at or below y: the next question's, which starts there */
function inkAbove(ix: IxDoc, s: { page: number; rect: number[] }, y: number): boolean {
  return emptyBelowTop(ix, { page: s.page, rect: [s.rect[0]!, s.rect[1]!, s.rect[2]!, Math.min(s.rect[3]!, y - 0.5)] });
}

interface OldQuestion { part: number; q: number; page: number; box: number[]; segments: { page: number; rect: number[] }[]; text: string }

let papers = 0, same = 0, total = 0, twoPages = 0, schemes = 0, schemeSame = 0, trees = 0, treeSame = 0, factsTotal = 0, factsSame = 0;
const partsOf = new Map<string, QuestionParts>();
for (const paper of c.papers()) {
  if (only.length && !only.includes(paper)) continue;
  const file = path.join(c.path.index, `${paper}_paper.json`);
  if (!fs.existsSync(file)) continue;
  papers++;
  partsOf.clear();
  const old = readJson<OldQuestion[]>(file), src = `${paper}_paper`, doc = loadDoc(c, src, names), ix = ixDoc(doc, docMeasures(doc, names));
  const { questions, numbers, twoColumn, gutters } = findQuestions(ix), key = (q: { part: number; q: number }) => `${q.part}:${q.q}`;
  twoPages += twoColumn.length;
  for (const p of gutters) diffs.note("two-column page without a rule", { paper, page: p });
  const ours = new Map(questions.map((q) => [key(q), q])), theirs = new Map(old.map((q) => [key(q), q]));
  total += old.length;
  for (const [k, q] of theirs) {
    const o = ours.get(k);
    if (!o) { diffs.note("question: committed alone", { paper, q: k, page: q.page, box: q.box.map((v) => pyRound(v, 2)) }); continue; }
    if (o.page !== q.page) { diffs.note("question page", { paper, q: k, committed: q.page, ours: o.page }); continue; }
    if (Math.abs(o.box[0] - q.box[0]!) > 0.5 || Math.abs((o.box[1] + o.box[3]) / 2 - (q.box[1]! + q.box[3]!) / 2) > 2) diffs.note("question box", { paper, q: k, committed: q.box.map((v) => pyRound(v, 2)), ours: o.box.map((v) => pyRound(v, 2)) });
    else same++;
    // regions: the same pages; each rect's sides within a point, else counted by the side that moved
    const pages = (rs: { page: number }[]) => rs.map((r) => r.page).join(",");
    // (Python's regions holding nothing outside furniture are none now, G4)
    const kept = q.segments.filter((s, i) => i === 0 || !emptyBelowTop(ix, s, true));
    if (pages(o.regions) !== pages(q.segments)) {
      if (pages(o.regions) === pages(kept)) diffs.note("regions: an empty region dropped", { paper, q: k, committed: pages(q.segments), ours: pages(o.regions) });
      else { diffs.note("regions: pages", { paper, q: k, committed: pages(q.segments), ours: pages(o.regions) }); continue; }
    }
    // (the rects are compared with Python's converted regions, by part: 3.5)
  }
  for (const [k, q] of ours) if (!theirs.has(k)) diffs.note("question: ours alone", { paper, q: k, page: q.page, box: q.box.map((v) => pyRound(v, 2)) });
  // the scheme: the key, and each written question's area
  const msFile = path.join(c.path.index, `${paper}_ms.json`), msSrc = `${paper}_ms`;
  if (fs.existsSync(msFile) && c.sources().includes(msSrc)) {
    const oldMs = readJson<{ mcq: Record<string, string>; written: { part: number; q: number; segments: { page: number; rect: number[] }[] }[] }>(msFile);
    const msDoc = loadDoc(c, msSrc, names), msIx = ixDoc(msDoc, docMeasures(msDoc, names)), scheme = readScheme(msIx, questions);
    const keyOurs = JSON.stringify(scheme.key.map(([n, l]) => [String(n), l]).sort()), keyTheirs = JSON.stringify(Object.entries(oldMs.mcq).sort());
    if (keyOurs !== keyTheirs) diffs.note("scheme key", { paper, committed: keyTheirs.slice(0, 200), ours: keyOurs.slice(0, 200) });
    const sOurs = new Map(scheme.written.map((w) => [key(w), w]));
    schemes += oldMs.written.length;
    for (const w of oldMs.written) {
      const o = sOurs.get(key(w));
      if (!o) { diffs.note("scheme question: committed alone", { paper, q: key(w), page: w.segments[0]?.page }); continue; }
      const kept = w.segments.filter((s, i) => i === 0 || !emptyBelowTop(msIx, s));
      const pages = (rs: { page: number }[]) => rs.map((r) => r.page).join(",");
      if (pages(o.regions) !== pages(kept) && pages(o.regions) !== pages(w.segments)) {
        // (Python's extra page holding only the next question's first ink, which ours starts above; or ours holding ink
        // no region of Python's covered: a "(½)" printed at a page's top edge)
        const next = scheme.written.find((x) => x.part === w.part && x.q === w.q + 1);
        const extraTheirs = kept.filter((sg) => !o.regions.some((r) => r.page === sg.page));
        const extraOurs = o.regions.filter((r) => !kept.some((sg) => sg.page === r.page));
        const theirsFollow = extraTheirs.length > 0 && extraTheirs.every((sg) => { const n = next?.regions.find((r) => r.page === sg.page); return !!n && inkAbove(msIx, sg, n.rect[1]); });
        const oursCovered = (r: { page: number; rect: number[] }) => oldMs.written.some((x) => x.segments.some((sg) => sg.page === r.page && sg.rect[1]! <= r.rect[1]! + 1 && sg.rect[3]! >= r.rect[3]! - 1));
        const oursNew = extraOurs.length > 0 && extraOurs.every((r) => !oursCovered(r));
        if ((extraTheirs.length === 0 || theirsFollow) && (extraOurs.length === 0 || oursNew)) diffs.note("scheme regions: pages by the boundary", { paper, q: key(w), committed: pages(w.segments), ours: pages(o.regions) });
        else diffs.note("scheme regions: pages", { paper, q: key(w), committed: pages(w.segments), ours: pages(o.regions) });
        continue;
      }
      if (pages(o.regions) !== pages(w.segments)) diffs.note("regions: an empty region dropped", { paper, q: key(w), committed: pages(w.segments), ours: pages(o.regions) });
      const t = kept[0]!.rect[1]!, ours = o.regions[0]!.rect[1];
      if (Math.abs(t - ours) > 1) diffs.note(o.ruled ? "scheme top under a row rule" : "scheme top: ink", { paper, q: key(w), committed: pyRound(t, 2), ours: pyRound(ours, 2) });
      else schemeSame++;
    }
    for (const [k, o] of sOurs) if (!oldMs.written.some((w) => key(w) === k)) diffs.note("scheme question: ours alone", { paper, q: k, page: o.page });
    // part trees (labels and parents, in order) and the scheme rows' labels against parts_<paper>.json: the gate
    const partsFile = path.join(c.path.index, `parts_${paper}.json`);
    if (fs.existsSync(partsFile)) {
      const oldParts = readJson<Record<string, { parts: { label: string; parent: string | null }[]; ms: Record<string, unknown[]> }>>(partsFile), overrides = readOverrides(ix);
      for (const q of questions) {
        const k = `${q.part}_${q.q}`, was = oldParts[k];
        if (!was) continue;
        trees++;
        const mine = readParts(ix, msIx, q, sOurs.get(key(q)) ?? null, overrides);
        partsOf.set(k, mine);
        const t1 = was.parts.map((p) => `${p.label}<${p.parent ?? ""}`).join(" "), t2 = mine.parts.map((p) => `${p.label}<${p.parent ?? ""}`).join(" ");
        if (t1 !== t2) { diffs.note("part tree", { paper, q: k, committed: t1, ours: t2 }); continue; }
        treeSame++;
        const r1 = Object.entries(was.ms).filter(([, rs]) => rs.length).map(([l]) => l).sort().join(" "), r2 = [...mine.ms].filter(([, rs]) => rs.length).map(([l]) => l).sort().join(" ");
        if (r1 !== r2) diffs.note("scheme rows", { paper, q: k, committed: r1, ours: r2 });
      }
    }
    // facts against the classification file: type, marks and each marked part's marks, question by question
    const classFile = path.join(c.path.classification, `${paper}_paper.json`);
    if (fs.existsSync(classFile)) {
      const fixes = readJsonOr<Fixes>(path.join(c.dir, "facts_overrides.json"), {}), { facts, problems } = readFacts(ix, msIx, questions, scheme.written, partsOf, fixes);
      const have = readJson<{ part: number; q: number; type: string; marks: number; parts: { label: string; marks: number }[] }[]>(classFile);
      const shape = (f: { type: string; marks: number; parts: { label: string; marks: number | null }[] }) => `${f.type} ${f.marks} ${f.parts.map((p) => `${p.label}:${p.marks}`).join(" ")}`;
      have.forEach((b, i) => {
        const a = facts.find((f) => f.part === b.part && f.q === b.q);
        factsTotal++;
        if (!a) diffs.note("facts: question missing", { paper, q: `${b.part}_${b.q}` });
        else if (shape(a) !== shape(b)) diffs.note("facts", { paper, q: `${b.part}_${b.q}`, classification: shape(b), ours: shape(a), merged: `${paper}_p${b.part}_q${b.q}` in merged });
        else factsSame++;
        void i;
      });
      for (const p of problems) diffs.note("facts: problem", { problem: p });
    }
  }
  // supplementary sheets against <paper>_supp.json: numbers, titles, pages and turns, what each serves, spreads; the
  // heading boxes within a point (line boxes from glyphs)
  const suppFile = path.join(c.path.index, `${paper}_supp.json`);
  if (c.sources().includes(`${paper}_supp`)) {
    const sheets = readSupplements(loadDoc(c, `${paper}_supp`, names), ix, questions), was = readJsonOr<Omit<Sheet, "text">[]>(suppFile, []);
    const brief = (s: Omit<Sheet, "text">) => `${s.n} "${s.title}" p${s.pages.map((x) => `${x.page}${x.turn ? `↻${x.turn}` : ""}${x.head ? "h" : ""}`).join("+")}${s.spread ? " spread" : ""} for ${s.for.map((f) => `Q${f.q}${f.parts.length ? `(${f.parts.join(",")})` : ""}`).join(" ")}`;
    for (const b of was) if (!sheets.some((a) => a.n === b.n)) diffs.note("supplementary sheet: committed alone", { paper, committed: brief(b) });
    for (const a of sheets) {
      const b = was.find((x) => x.n === a.n);
      if (!b) { diffs.note("supplementary sheet: ours alone", { paper, ours: brief(a), shared: a.pages.every((x) => sheets.some((o) => o !== a && o.pages.some((y) => y.page === x.page))) }); continue; }
      if (brief(a) !== brief(b)) {
        diffs.note(brief({ ...a, spread: b.spread }) === brief(b) ? "supplementary sheet: spread" : "supplementary sheet", { paper, committed: brief(b), ours: brief(a), spread: a.spread });
        continue;
      }
      a.pages.forEach((x, j) => {                    // (MuPDF's line box: from the font's ascender, about 2 pt over the
        const h = b.pages[j]!.head;                  //  em box, to its descender, about 0.5 pt under it, across the text)
        if (!x.head || !h) return;
        const d = x.head.map((v, k) => v - h[k]!), inside = (lo: number, hi: number) => 0.3 <= lo && lo <= 2.5 && 0.3 <= hi && hi <= 2.5 && Math.abs(lo - hi) > 1;
        const em = (Math.abs(d[0]!) < 0.05 && Math.abs(d[2]!) < 0.05 && inside(d[1]!, -d[3]!)) || (Math.abs(d[1]!) < 0.05 && Math.abs(d[3]!) < 0.05 && inside(d[0]!, -d[2]!));
        if (d.some((v) => Math.abs(v) > 0.05)) diffs.note(em ? "supplementary sheet heading box: the em box" : "supplementary sheet heading box", { paper, sheet: a.n, page: x.page, committed: h, ours: x.head });
      });
    }
  }
  // credits against <paper>_credits.json: each question's, in order
  {
    const supp = c.sources().includes(`${paper}_supp`) ? loadDoc(c, `${paper}_supp`, names) : null;
    const { credits, problems } = readCredits(doc, supp, questions, partsOf, creditFixes), was = readJsonOr<Record<string, Credit[]>>(path.join(c.path.index, `${paper}_credits.json`), {});
    for (const id of new Set([...Object.keys(was), ...Object.keys(credits)])) {
      const a = JSON.stringify(credits[id] ?? []), b = JSON.stringify(was[id] ?? []);
      if (a !== b) diffs.note("credits", { paper, q: id, committed: was[id], ours: credits[id] });
    }
    for (const p of problems) diffs.note("credits: problem", { problem: p });
  }
  const xs: [number[], number[]] = [[], []];
  for (const q of old) xs[(q.page % 2) as 0 | 1].push(q.box[0]!);
  for (const p of [0, 1] as const) {
    const want = xs[p].length ? pyRound(median(xs[p]), 2) : undefined, have = numbers?.x[p];
    if ((want === undefined) !== (have === undefined) || (want !== undefined && Math.abs(want - have!) > 0.5)) diffs.note("number column", { paper, parity: p, committed: want, ours: have });
  }
}
if (values.json) fs.writeFileSync(values.json, diffs.json({ course, papers }));
console.log(`${course}: ${papers} papers, ${same} of ${total} questions the same; ${twoPages} two-column pages; ${schemeSame} of ${schemes} scheme tops the same; ${treeSame} of ${trees} part trees the same; facts of ${factsSame} of ${factsTotal} questions the same`);
process.exitCode = diffs.report(course, values.record === true) ? 1 : 0;
