// The index command's work (docs/converter/2_index.md, "The command"): one paper's index from its documents, and the
// gate on its part trees.
//   unschemed(course, paper, questions, written) -> a problem for each written question with no scheme area
//   indexPaper(course, paper, names) -> { file, facts, problems, misread }: questions, scheme, parts, marks,
//     supplementary sheets and credits as the paper's index file; its facts checked. A series with a layout
//     definition is read by it instead (reader/read.ts); misread: the paper isn't as the definition says
//   treeChanges(course, file, facts) -> the questions whose part tree (labels and parents, in order) differs from the
//     committed index's, or whose marked labels differ from the classification's: part labels key the
//     classification, so a changed one is written only with --accept-parts

import fs from "node:fs";
import path from "node:path";
import { strip } from "../core/chars.ts";
import { essaysFor, type Course } from "../core/course.ts";
import { Code, PipelineError } from "../core/errors.ts";
import { readJson } from "../core/json.ts";
import { docMeasures } from "../measures/document.ts";
import type { NameTable } from "../pdf/names.ts";
import { loadDoc, type DocModel } from "../pdf/page.ts";
import { layoutOf } from "../reader/layout.ts";
import { readByLayout } from "../reader/read.ts";
import { cutRegions, leftOut } from "./columns.ts";
import { creditOverrides, pictured, readCredits } from "./credits.ts";
import { empty, ixDoc, linesOf, wordsIn } from "./doc.ts";
import { readFacts, type QuestionFacts } from "./facts.ts";
import { readLines } from "./lines.ts";
import { readMaps, unmapped } from "./maps.ts";
import { GENERAL_N, readGrid, readPrinciples } from "./principles.ts";
import { indexOverrides, keysAt, marksFixes, mergesAt, topsAt, typesAt } from "./overrides.ts";
import { readOverrides, readParts, type QuestionParts } from "./parts.ts";
import { findQuestions, type Region } from "./questions.ts";
import { clearHeads, handTops, settleHead, settlePaper, settleRows, settleSchemes } from "./regions.ts";
import { removals, startUnder, STUDY_REMOVED } from "./removed.ts";
import { offHeadings, sections } from "./headings.ts";
import { shortStudies, strayNames } from "./studies.ts";
import { onSoftware } from "./software.ts";
import { readScheme } from "./scheme.ts";
import { mentioned, missingSheets, readSupplements, SHOWN_HERE, wholePaper } from "./supplements.ts";
import { indexFile, readIndex, type IndexFile } from "./write.ts";

/** what no other check sees: a number missing from a part's run of questions (the totals print none on some papers; a
 *  part a question was removed from for copyright, `cut`, has one by rights), a multiple-choice question the scheme's
 *  key gives no letter (Practice would mark every choice wrong) */
export function unnumbered(course: Pick<Course, "isMcq">, paper: string, questions: { part: number; q: number }[], key: [number, string][] | null, cut: ReadonlySet<number> = new Set(), merged: ReadonlySet<string> = new Set()): string[] {
  const out: string[] = [], parts = new Map<number, number[]>(), keyed = new Set(key?.map(([n]) => Number(n)));
  for (const q of questions) (parts.get(q.part) ?? parts.set(q.part, []).get(q.part)!).push(q.q);
  for (const [part, ns] of parts) {
    const have = new Set(ns), gone = Array.from({ length: Math.max(...ns) - Math.min(...ns) + 1 }, (_, i) => Math.min(...ns) + i).filter((n) => !have.has(n) && !merged.has(`${part}_${n}`));
    if (gone.length && !cut.has(part)) out.push(`${paper} part ${part}: no question ${gone.join(", ")}`);
  }
  const unkeyed = key ? questions.filter((q) => course.isMcq(paper, q.part, q.q) && !keyed.has(q.q)).map((q) => q.q) : [];
  if (unkeyed.length) out.push(`${paper}: the scheme's key has no letter for ${unkeyed.join(", ")}`);
  return out;
}

/** the written questions no scheme area was found for, their part's shared one neither: nothing else tells (old Higher
 *  Mathematics 2009 lost all of its, each still with its marks from the paper) */
export function unschemed(course: Pick<Course, "isMcq">, paper: string, questions: readonly { part: number; q: number }[], written: readonly { part: number; q: number; regions: readonly unknown[] }[],
  shared: readonly { part: number; regions: readonly unknown[] }[] = []): string[] {
  return questions.filter((q) => !course.isMcq(paper, q.part, q.q) && !written.some((w) => w.part === q.part && w.q === q.q && w.regions.length)
    && !shared.some((x) => x.part === q.part && x.regions.length)).map((q) => `${paper} ${q.part}_${q.q}: no scheme found`);
}

function mergeRegions(rs: readonly Region[]): Region[] {
  const sorted = [...rs].map((r) => ({ page: r.page, rect: [...r.rect] as Region["rect"] }))
    .sort((a, b) => a.page - b.page || a.rect[1] - b.rect[1] || a.rect[0] - b.rect[0]);
  const out: Region[] = [];
  for (const r of sorted) {
    const last = out.at(-1);
    if (last && last.page === r.page && Math.abs(last.rect[0] - r.rect[0]) < 0.5 && Math.abs(last.rect[2] - r.rect[2]) < 0.5 && r.rect[1] <= last.rect[3] + 0.5) {
      last.rect[3] = Math.max(last.rect[3], r.rect[3]);
    } else out.push(r);
  }
  return out;
}

/** glyph_keys.json's places on the documents that name no glyph */
function stalePlaces(course: Course, names: NameTable, docs: readonly (DocModel | null | undefined)[]): string[] {
  const stale: string[] = [];
  for (const d of docs) {
    if (!d) continue;
    for (const place of Object.keys(names.positions).filter((k) => k.startsWith(`${course.id}/${d.source}:`))) {
      const page = Number(place.split(":")[1]);
      if (page < d.pages) d.page(page);                // (its page read: a glyph there is named through the place)
      if (!names.placed.has(place)) stale.push(`glyph_keys.json's position ${place} names no glyph (stale?)`);
    }
  }
  return stale;
}

export function indexPaper(course: Course, paper: string, names: NameTable): { file: IndexFile; facts: QuestionFacts[]; problems: string[]; misread: boolean } {
  const layout = layoutOf(course, course.series(paper).id, paper);
  if (layout) {
    const { file, facts, problems } = readByLayout(course, paper, names, layout);
    return { file, facts, problems: [...problems, ...stalePlaces(course, names, [`${paper}_paper`, `${paper}_ms`].map((s) => loadDoc(course, s, names)))], misread: problems.length > 0 };
  }
  const sources = new Set(course.sources()), at = (src: string) => { const d = loadDoc(course, src, names); return { doc: d, ix: ixDoc(d, docMeasures(d, names)) }; };
  const p = at(`${paper}_paper`), msSrc = sources.has(`${paper}_ms`) ? `${paper}_ms` : null, suppSrc = sources.has(`${paper}_supp`) ? `${paper}_supp` : null;
  const ms = msSrc ? at(msSrc) : null, supp = suppSrc ? loadDoc(course, suppSrc, names) : null;
  const found = findQuestions(p.ix), scheme = ms ? readScheme(ms.ix, found.questions) : { key: [], written: [], shared: [], start: { page: 0, y: Infinity } };
  const { choices, lettered, numbers } = found, ov = indexOverrides(course), merges = mergesAt(ov, paper), merged = new Set<string>();
  const questions = [...found.questions];
  for (const [key, ns] of merges) {
    const head = questions.find((q) => `${q.part}_${q.q}` === key);
    if (!head) throw new PipelineError(Code.BAD_INPUT, `index_overrides.json: ${paper} ${key}: merge target not found`);
    const abs = ns.map((n) => {
      const q = questions.find((x) => x.part === head.part && x.q === n);
      if (!q || q === head) throw new PipelineError(Code.BAD_INPUT, `index_overrides.json: ${paper} ${key}: merge question ${n} not found`);
      return q;
    });
    head.regions = mergeRegions([head, ...abs].flatMap((q) => q.regions));
    head.text = [head.text, ...abs.map((q) => (q.text.includes(" | ") ? q.text.split(" | ").slice(1).join(" | ") : q.text))].join(" ");
    const wHead = scheme.written.find((w) => w.part === head.part && w.q === head.q);
    if (wHead) wHead.regions = mergeRegions([wHead, ...abs.map((q) => scheme.written.find((w) => w.part === q.part && w.q === q.q)).filter((w): w is NonNullable<typeof w> => !!w)].flatMap((w) => w.regions));
    for (const q of abs) {
      merged.add(`${q.part}_${q.q}`);
      const qi = questions.indexOf(q);
      if (qi >= 0) questions.splice(qi, 1);
      const wi = scheme.written.findIndex((w) => w.part === q.part && w.q === q.q);
      if (wi >= 0) scheme.written.splice(wi, 1);
    }
  }
  const gone = removals(Array.from({ length: p.ix.pages }, (_, i) => (/removed/i.test(p.ix.text(i)) && !/\backnowledge?ment\s+of\s+copyright\b/i.test(p.ix.text(i)) ? linesOf(p.ix.page(i)) : [])), questions, paper);
  if (gone.notices.length) {                         // (a removed question's notice is no region's: those it opens start under it)
    const above = (r: Region, y: number) => wordsIn(p.ix.page(r.page), [r.rect[0], r.rect[1], r.rect[2], y - 1]).some((w) => strip(w.text) && !w.furn);
    const blank = (r: Region) => empty(p.ix, r.page, r.rect);
    for (const q of questions) {
      q.regions = startUnder(gone.notices, q.regions, above, blank);
      for (const x of q.sources ?? []) x.regions = startUnder(gone.notices, x.regions, above, blank);
    }
  }
  const overrides = readOverrides(p.ix), parts = new Map<string, QuestionParts>();
  const areas = ms ? settleSchemes(ms.ix, scheme.written) : new Map<string, Region[]>(), heads = new Map<string, Region | null>();
  for (const q of questions) {
    if (course.isMcq(paper, q.part, q.q)) continue;
    const k = `${q.part}_${q.q}`, was = scheme.written.find((x) => x.part === q.part && x.q === q.q) ?? null;
    const w = was ? { ...was, regions: areas.get(k) ?? was.regions } : null;   // (its rows read in its settled area)
    let got = settlePaper(p.ix, q, readParts(p.ix, ms?.ix ?? null, q, w, overrides));   // (rules A and B: the regions as converted)
    got = handTops(got, topsAt(indexOverrides(course), paper, k, "paper"), "paper");   // (parts' tops placed by hand)
    if (ms && w) {
      got = handTops(settleRows(ms.ix, w.regions, got), topsAt(indexOverrides(course), paper, k, "scheme"), "scheme");
      heads.set(k, settleHead(ms.ix, [...got.ms.values()].find((rs) => rs.length)?.[0] ?? areas.get(k)?.[0]));
    }
    parts.set(k, got);
  }
  const settled = [...heads.values()].filter((h): h is Region => !!h);   // (no row runs on into the next question's head)
  if (ms && settled.length) clearHeads(ms.ix, [...areas.values(), ...[...parts.values()].flatMap((g) => [...g.ms.values()])], settled);
  const leave = msSrc ? course.series(msSrc).scheme_columns?.leave_out ?? [] : [], columnProblems: string[] = [];
  if (ms && leave.length) {                          // (the scheme's columns left out: every region ends at the column)
    const { kept, problems } = leftOut(ms.ix, leave), regions = [...areas.values(), ...scheme.written.map((w) => w.regions)].flat();
    for (const got of parts.values()) for (const rs of got.ms.values()) regions.push(...rs);
    for (const h of heads.values()) if (h) regions.push(h);
    columnProblems.push(...problems, ...cutRegions(ms.ix, new Set(regions), kept, true));
  }
  const written = scheme.written.map((w) => { const k = `${w.part}_${w.q}`; return { ...w, regions: areas.get(k) ?? w.regions, head: heads.get(k) ?? null }; });
  const fixes = marksFixes(indexOverrides(course));
  for (const [q, answer] of keysAt(indexOverrides(course), paper)) {   // (answers the scheme prints as pictures: over any words read beside them)
    scheme.key.splice(0, scheme.key.length, ...scheme.key.filter(([n]) => Number(n) !== q), [q, answer]);
  }
  const facts = readFacts(p.ix, ms?.ix ?? null, questions, written, parts, fixes, choices, lettered, gone.parts);
  const named = mentioned(p.ix, questions);
  if (supp) wholePaper(p.ix, supp, questions, named, sections(p.ix));
  const suppMeasures = supp ? docMeasures(supp, names) : null;
  const sheets = supp ? readSupplements(supp, suppMeasures!.furniture, named, course.series(`${paper}_paper`).parts) : [];
  const missing = missingSheets(named, sheets);
  for (const s of sheets) if (STUDY_REMOVED.test(s.text)) for (const f of s.for) gone.left.add(`${f.part ?? 1}_${f.q}`);   // (a case study
                                                    // removed from its booklet: its questions have nothing to work from, AH Business Management 2019's)
  for (const q of questions) if (SHOWN_HERE.test(q.text) && pictured(p.doc, q)) missing.delete(`${q.part}_${q.q}`);
  const credits = readCredits(p.doc, supp, questions, parts, creditOverrides(course), gone.parts.size > 0, sheets, (r) => wordsIn(p.ix.page(r.page), r.rect).map((w) => w.text).join(" "));
  for (const s of sheets) { const cs = credits.sheets.get(s.n); if (cs?.length) s.credits = cs; }
  for (const q of questions) for (const src of q.sources ?? []) {   // (the part naming a source, where one does: N5 History
    const named = new RegExp(`\\bSources?\\s+(?:[A-Z]\\s*(?:,|and|&)\\s*)*${src.n}\\b`);   //  2022-23's (b) names Source E)
    const part = parts.get(`${q.part}_${q.q}`)?.parts.find((x) => named.test(x.regions.map((r) => wordsIn(p.ix.page(r.page), r.rect).map((w) => w.text).join(" ")).join(" ")));
    if (part && (parts.get(`${q.part}_${q.q}`)?.parts.length ?? 0) > 1) src.part = part.label;
  }
  const lines = readLines(p.ix, supp ? ixDoc(supp, suppMeasures!) : null, questions, parts, sheets, gone.left);
  const maps = readMaps(course, paper, questions);
  const lo = course.series(paper).left_out, out = (w: { part: number; q: number }) =>
    (lo?.q ?? []).some(([pt, n]) => pt === w.part && n === w.q) || !!lo?.parts?.includes(w.part) || !!lo?.ids?.includes(course.questionId(paper, w.part, w.q)), kept = written.findIndex((w) => !out(w));   // (the series' left-out
  const after = kept > 0 && written[kept]!.regions.length && written[kept - 1]!.regions.length ? {                  //  questions:
    from: { page: written[kept - 1]!.regions.at(-1)!.page, y: written[kept - 1]!.regions.at(-1)!.rect[3] },        //  the index file is
    to: { page: written[kept]!.regions[0]!.page, y: written[kept]!.regions[0]!.rect[1] } } : undefined;            //  being written)
  const principles = ms && !course.series(paper).mcq ? readPrinciples(ms.ix, scheme.start, questions, new Map([...parts].map(([k, v]) => [k, v.parts])), p.ix, after) : null;
  const given = typesAt(indexOverrides(course), paper), types = [...principles?.types ?? []], gridless: string[] = [];
  const addType = (title: string, regions: Region[]) => {
    let c = 65;
    while (types.some((t) => t.n === String.fromCharCode(c))) c++;
    const n = String.fromCharCode(c);
    types.push({ n, title, regions });
    return n;
  };
  for (const x of ms && principles ? course.config.essays ?? [] : []) {   // (an essay's grid, a principle each essay it marks takes)
    if (!x.grid) continue;
    const marked = facts.facts.filter((f) => essaysFor(course, paper, { marks: f.marks, parts: f.parts.length > 0 }).includes(x));
    if (!marked.length) continue;
    const regions = readGrid(ms!.ix, x.grid.opens, new Set(written.flatMap((w) => w.regions.map((r) => r.page)))), on = new Set(regions.map((r) => r.page));
    if (!regions.length) { gridless.push(`${paper}: no page opens with the essays' grid (${x.grid.opens.join(", ")})`); continue; }
    for (const t of types) t.regions = t.regions.filter((r) => !on.has(r.page));   // (the type before it ends there)
    const n = addType(x.grid.title, regions);
    for (const f of marked) { const k = `${f.part}_${f.q}`; principles!.used.set(k, [...(principles!.used.get(k) ?? []).filter((u) => u === GENERAL_N), n]); }
  }
  for (const x of scheme.shared) {                   // (a part's scheme printed once: a principle each of its questions takes)
    const n = addType(x.title, x.regions);
    for (const q of questions) if (q.part === x.part && (x.section === undefined || q.section === x.section)) principles?.used.set(`${q.part}_${q.q}`, [...principles.used.get(`${q.part}_${q.q}`) ?? [], n]);
  }
  for (const q of questions) {
    const k = `${q.part}_${q.q}`, u = principles?.used.get(k), by = given.get(k);
    if (by) q.principles = [...(u ?? []).filter((n) => n === GENERAL_N), ...by]; else if (u) q.principles = u;
  }
  const file = indexFile({ paper, ms: msSrc, supp: suppSrc, numbers, questions, choices, key: scheme.key, schemes: written, parts, facts: facts.facts, sheets, maps, lines: lines.refs,
    principles: types.length ? types : undefined,
    credits: credits.credits, missing, unmapped: unmapped(course, paper, questions), removed: gone.left, software: onSoftware(p.ix.text(0), questions) });
  offHeadings(file, p.ix, ms?.ix ?? null);
  const unmatched = [...missing].map(([q, ns]) => `Q${q} names supplementary sheet ${ns.join(", ")}, which the paper lacks`);
  return { file, facts: facts.facts, problems: [...unnumbered(course, paper, questions, ms ? scheme.key : null, gone.parts, merged), ...(ms ? unschemed(course, paper, questions.filter((q) => !out(q) && !gone.left.has(`${q.part}_${q.q}`)), scheme.written, scheme.shared) : []), ...gone.problems, ...[...strayNames(p.ix, questions), ...shortStudies(p.ix, questions)].map((x) => `${paper}: ${x}`), ...facts.problems, ...credits.problems, ...lines.problems, ...stalePlaces(course, names, [p.doc, ms?.doc, supp]), ...unmatched, ...columnProblems, ...gridless], misread: false };
}

interface TreeChange { q: string; was: string; now: string; against: "index" | "classification" }

const tree = (parts: readonly { label: string; parent: string | null }[]) => parts.map((p) => `${p.label}<${p.parent ?? ""}`).join(" ");

/** the committed trees: the paper's index file's */
function committedTrees(course: Course, paper: string): Map<string, string> | null {
  const was = readIndex(course, paper);
  return was ? new Map(was.questions.filter((q) => q.parts).map((q) => [`${q.part}_${q.q}`, tree(q.parts!)])) : null;
}

export function treeChanges(course: Course, file: IndexFile, facts: readonly QuestionFacts[]): TreeChange[] {
  const out: TreeChange[] = [], trees = committedTrees(course, file.paper);
  if (trees) {
    const now = new Map(file.questions.filter((q) => q.parts).map((q) => [`${q.part}_${q.q}`, tree(q.parts!)]));
    for (const k of new Set([...trees.keys(), ...now.keys()])) if ((trees.get(k) ?? "") !== (now.get(k) ?? "")) out.push({ q: k, was: trees.get(k) ?? "", now: now.get(k) ?? "", against: "index" });
  }
  const classified = path.join(course.path.classification, `${file.paper}_paper.json`);
  if (fs.existsSync(classified)) {
    const labels = (ps: { label: string }[]) => ps.map((p) => p.label).join(" ");
    for (const c of readJson<{ part: number; q: number; parts: { label: string }[] }[]>(classified)) {
      const f = facts.find((x) => x.part === c.part && x.q === c.q), now = f ? labels(f.parts) : "";
      if (labels(c.parts) !== now) out.push({ q: `${c.part}_${c.q}`, was: labels(c.parts), now, against: "classification" });
    }
  }
  return out;
}
