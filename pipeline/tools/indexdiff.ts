// The index against Python's (its files at the python-final tag once deleted) and its converted regions (stage1-index 8;
// until stage 5).
//   node pipeline/tools/indexdiff.ts COURSE [PAPER...] [--examples N] [--json FILE] [--record]
// Questions: (part, number, page) against index/<paper>_paper.json, number boxes within 0.5 pt across and their
// middles within 2 pt (word quads reach the font's ascender, glyph boxes are one em), the pages of their regions (a
// region Python kept holding nothing outside furniture is none now: G4); the number columns per parity against
// profile.number_x (the median of the committed boxes). Schemes: the key, the written questions and their pages, and
// each question's top: under a row rule equal to Python's (G5), else its line's ink (class). Part trees and scheme
// rows' labels against parts_<paper>.json; facts against the classification files; supplementary sheets and credits
// against <paper>_supp.json and <paper>_credits.json. Regions: each piece's against Python's converted ones (py-final's
// sources), rects within a point, and which piece each printed item lies in on both sides.

import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { parseArgs } from "node:util";
import { loadCourse } from "../core/course.ts";
import { ROOT } from "../core/root.ts";
import { readJson, readJsonOr } from "../core/json.ts";
import { median } from "../core/stats.ts";
import { pyRound } from "../core/py.ts";
import { ixDoc, type IxDoc } from "../index/doc.ts";
import { empty, findQuestions } from "../index/questions.ts";
import { readScheme } from "../index/scheme.ts";
import { readOverrides, readParts, type QuestionParts } from "../index/parts.ts";
import { readFacts } from "../index/facts.ts";
import { indexOverrides, marksFixes } from "../index/overrides.ts";
import { readSupplements, type Sheet } from "../index/supplements.ts";
import { readCredits, type Credit, type CreditOverrides } from "../index/credits.ts";
import { docMeasures } from "../measures/document.ts";
import { buildNames } from "../pdf/names.ts";
import { loadDoc } from "../pdf/page.ts";
import { DrawKind } from "../pdf/paths.ts";
import { Differences, type Example } from "./accepted.ts";
import { Snapshot } from "./regress.ts";
import type { Region } from "../index/questions.ts";
import type { SchemeQuestion } from "../index/scheme.ts";
import { settleHead, settlePaper, settleRows, settleSchemes } from "../index/regions.ts";

const { values, positionals } = parseArgs({ allowPositionals: true, options: { examples: { type: "string" }, json: { type: "string" }, record: { type: "boolean" }, regions: { type: "boolean" } } });   // (--regions: always, now)
const [course, ...only] = positionals;
if (!course) throw new Error("usage: indexdiff.ts COURSE [PAPER...]");
// (region differences judged one by one on the page: question → why; its side's every difference)
// (part trees fixed by hand, the design's accepted fixes: a part (a) the paper prints unreadably, the question's every
// difference from Python's following from it)
const FIXED = new Set(["ah-chemistry/old_ah_2014 2_8", "ah-chemistry/revised_ah_2014 2_9", "ah-graphic-communication/modern_2019 1_1"]);
const fixedQ = (e: Example) => FIXED.has(`${course}/${String(e.paper ?? "")} ${String(e.q ?? "").replace(":", "_")}`)
  || FIXED.has(`${course}/${String(e.q ?? "").replace(/_p(\d+)_q(\d+)$/, " $1_$2")}`);
// (papers whose number Python placed by hand, an old question override, which the index now reads: the box and the
// paper's number column from the printed number)
const PLACED = new Set(["higher-physics/modern_2016"]);
const REVIEWED: Record<string, string> = {
  "higher-physics/revised_higher_2014_p1_q25": "\"independent marks\", a note in a row of its own between two rules over (b)(iii): with (b)(ii), the row before, where Python gave it to (iii); either reads",
};
// (Python's index files, the oracle: from the tag of its last run once the TypeScript index replaced them)
const ORACLE = "python-final";
function legacy<T>(file: string, fallback: T): T {
  if (fs.existsSync(file)) return readJson<T>(file);
  try {
    return JSON.parse(execFileSync("git", ["show", `${ORACLE}:${path.relative(ROOT, file)}`], { cwd: ROOT, encoding: "utf8", maxBuffer: 1 << 28, stdio: ["ignore", "pipe", "ignore"] })) as T;
  } catch {
    return fallback;
  }
}
const exists = (file: string) => legacy<unknown>(file, null) !== null;

const GLYPH_BOX = 3.2;               // pt: a boundary at a line's glyph box top, MuPDF's word quad standing this much higher at most
const INK_TOP = 9.0;                 // pt: a first region from its number's ink (G12), Python's 6 pt above the word quad
const SCHEME_TOP = 20.0;             // pt: a scheme question's from its number line's ink or the row rule over it, Python's 9 pt above the quad
const FOOT = 12.0;                   // pt: a region's foot at the footer line (G10), Python's higher
const c = loadCourse(course), names = buildNames(c), diffs = new Differences("index", [
  { id: "empty-regions", explains: (k) => k === "regions: an empty region dropped" },
  { id: "scheme-ink-tops", explains: (k) => k === "scheme top: ink" },
  { id: "scheme-boundaries", explains: (k) => k === "scheme regions: pages by the boundary" },
  { id: "scheme-rules-from-levels", explains: (k, e) => k === "scheme top under a row rule" && (e.committed as number) < (e.ours as number) },
  { id: "facts-of-merged-questions", explains: (k, e) => k === "facts" && e.merged === true && String(e.classification).split(" ")[1] === String(e.ours).split(" ")[1] },
  { id: "missed-labels", explains: (k, e) => k === "facts: problem" && String(e.problem).includes(": a missed label?") },
  { id: "supp-heads-from-glyphs", explains: (k) => k === "supplementary sheet heading box: the em box" },
  // (regions against Python's converted ones, --regions)
  { id: "part-trees-fixed", explains: (_k, e) => fixedQ(e) },
  { id: "numbers-read-not-placed", explains: (k, e) => (k === "question box" || k === "number column") && PLACED.has(`${course}/${String(e.paper)}`) },
  { id: "region-reviewed", explains: (k, e) => k.startsWith("regions: ") && `${course}/${String(e.q)}` in REVIEWED },
  { id: "empty-pieces", explains: (k) => k === "regions: an empty piece dropped" },
  { id: "region-sides-from-glyph-boxes", explains: (k, e) => /^regions: (paper|ms) (top|bottom)$/.test(k) && (e.d as number) > 1 && (e.d as number) <= GLYPH_BOX },
  { id: "region-ink-tops", explains: (k, e) => /^regions: (paper|ms) top \(first\)$/.test(k) && (e.d as number) > 0 && (e.d as number) <= (k.includes(" ms ") ? SCHEME_TOP : INK_TOP) },
  { id: "region-boundaries-at-ink-tops", explains: (k, e) => /^regions: (paper|ms) bottom$/.test(k) && e.next === true && Math.abs(e.d as number) <= (k.includes(" ms ") ? SCHEME_TOP : INK_TOP) },
  { id: "region-content-tops", explains: (k, e) => /^regions: (paper|ms) top$/.test(k) && e.content === true && (e.d as number) > -GLYPH_BOX },
  { id: "region-boundaries-in-gaps", explains: (k, e) => /^regions: (paper|ms) (top|bottom)( \(first\))?$/.test(k) && e.gap === true },
  { id: "region-boundaries-clear-of-lines", explains: (k, e) => /^regions: (paper|ms) (top|bottom)( \(first\))?$/.test(k) && e.clear === true },
  { id: "region-heads-past-a-rule", explains: (k) => k === "regions: head, Python's a lone rule" },
  { id: "region-ink-python-left-out", explains: (k, e) => /^regions: (paper|ms) content moved$/.test(k) && String(e.what).startsWith("none → ") && e.claimed === false },
  { id: "region-header-rows-to-none", explains: (k, e) => /^regions: (paper|ms) content moved$/.test(k) && e.header === true },
  { id: "region-rows-keep-their-last-line", explains: (k, e) => k === "regions: ms content moved" && e.back === true && (course === "ah-mathematics" || course === "ah-physics") && String(e.q).startsWith("old_ah_") },
  { id: "region-lead-ins", explains: (k, e) => (/^regions: (paper|ms) content moved$/.test(k) && e.lead === true)
    || (/^regions: (paper|ms) (top|bottom|left|right|pages|pieces)( \(first\))?$/.test(k) && e.lead === true) },
  { id: "region-geometry-same-content", explains: (k, e) => /^regions: (paper|ms) (top|bottom|left|right|pages|pieces)( \(first\))?$/.test(k) && e.same === true },
  { id: "region-feet-at-the-footer", explains: (k, e) => /^regions: (paper|ms) bottom$/.test(k) && e.foot === true && (e.d as number) > 0 && (e.d as number) <= FOOT },
  { id: "spreads-across-the-fold", explains: (k, e) => k === "supplementary sheet: spread" && e.spread === true },
  { id: "sheets-sharing-a-page", explains: (k, e) => k === "supplementary sheet: ours alone" && e.shared === true },
], Number(values.examples ?? 8));
const creditFixes = readJsonOr<CreditOverrides>(path.join(c.dir, "credit_overrides.json"), {});
const pyFinalFile = path.join(c.path.snapshots, "py-final.sqlite"), pyFinal = fs.existsSync(pyFinalFile) ? new Snapshot(pyFinalFile) : null;

interface PySource { doc: string; page: number; rect: number[] }
interface PyQuestion { type: "mcq" | "written"; pieces?: Record<string, { source: PySource[] }>; ms?: Record<string, { source: PySource[] }>; ms_head?: { source: PySource[] } }

/** nothing printed between y0 and y1 across [x0, x1] but furniture and column rules: glyph ink, shapes, level rules and
 *  pictures (a boundary moved only through white space between two lines changes no region's content) */
function blank(ix: IxDoc, page: number, x0: number, x1: number, y0: number, y1: number): boolean {
  const pg = ix.doc.page(page), fu = ix.measures.furniture[page]!, g = pg.glyphs, ds = pg.drawings, pics = pg.pictures;
  const meets = (b: ArrayLike<number>, i: number) => b[4 * i]! < x1 && b[4 * i + 2]! > x0 && b[4 * i + 1]! < y1 - 0.3 && b[4 * i + 3]! > y0 + 0.3;
  for (let k = 0; k < g.n; k++) if (!fu.glyph[k] && g.c[k]!.trim() && meets(g.ink, k)) return false;
  for (let d = 0; d < ds.n; d++) if (!fu.drawing[d] && ds.kind[d] !== DrawKind.V && meets(ds.box, d)) return false;
  for (let i = 0; i < pics.n; i++) if (meets(pics.box, i)) return false;
  return true;
}

/** a boundary at y across [x0, x1] cuts something printed: glyph ink, a shape or a picture reaching past it both ways
 *  (furniture and column rules aside) */
function cuts(ix: IxDoc, page: number, x0: number, x1: number, y: number): boolean {
  const pg = ix.doc.page(page), fu = ix.measures.furniture[page]!, g = pg.glyphs, ds = pg.drawings, pics = pg.pictures;
  const across = (b: ArrayLike<number>, i: number) => b[4 * i]! < x1 && b[4 * i + 2]! > x0 && b[4 * i + 1]! < y - 0.5 && b[4 * i + 3]! > y + 0.5;
  for (let k = 0; k < g.n; k++) if (!fu.glyph[k] && g.c[k]!.trim() && across(g.ink, k)) return true;
  for (let d = 0; d < ds.n; d++) if (!fu.drawing[d] && ds.kind[d] === DrawKind.SHAPE && across(ds.box, d)) return true;
  for (let i = 0; i < pics.n; i++) if (across(pics.box, i)) return true;
  return false;
}

/** the printed items (glyphs, shapes, pictures outside furniture) whose piece differs between ours and Python's: each
 *  item goes to the first piece whose region holds its centre -> [Python's piece → ours, count, a sample of its text] */
function moved(ix: IxDoc, ours: Map<string, Region[]>, theirs: Record<string, { source: PySource[] }>, elsewhere: PySource[]): [string, number, string, boolean, boolean][] {
  const owner = (pieces: [string, { page: number; rect: ArrayLike<number> }[]][], page: number, cx: number, cy: number) =>
    pieces.find(([, rs]) => rs.some((r) => r.page === page && r.rect[0]! - 0.5 <= cx && cx <= r.rect[2]! + 0.5 && r.rect[1]! <= cy && cy <= r.rect[3]!))?.[0] ?? "none";
  const a = [...ours], b = Object.entries(theirs).map(([k, v]) => [k, v.source] as [string, PySource[]]);
  const pages = new Set([...a.flatMap(([, rs]) => rs.map((r) => r.page)), ...b.flatMap(([, rs]) => rs.map((r) => r.page))]);
  const out = new Map<string, [number, string, boolean, boolean]>();
  const claimed = (page: number, cx: number, cy: number) => elsewhere.some((r) => r.page === page && r.rect[0]! <= cx && cx <= r.rect[2]! && r.rect[1]! <= cy && cy <= r.rect[3]!);
  for (const page of pages) {
    const pg = ix.doc.page(page), fu = ix.measures.furniture[page]!, g = pg.glyphs, ds = pg.drawings, pics = pg.pictures;
    const banded = (cy: number) => { for (let k = 0; k < fu.bands.length; k += 2) if (fu.bands[k]! <= cy && cy <= fu.bands[k + 1]!) return true; return false; };
    const visit = (box: ArrayLike<number>, i: number, text: string) => {
      const cx = (box[4 * i]! + box[4 * i + 2]!) / 2, cy = (box[4 * i + 1]! + box[4 * i + 3]!) / 2, o = owner(a, page, cx, cy), t = owner(b, page, cx, cy);
      if (o === t) return;
      const key = `${t} → ${o}`, was = out.get(key) ?? [0, "", true, false];   // (in a header band, every item of it: a table's
      out.set(key, [was[0] + 1, was[1].length < 40 ? was[1] + text : was[1], was[2] && banded(cy), was[3] || claimed(page, cx, cy)]);   // titles;
    };                                                                       // claimed: by another question of Python's)
    for (let k = 0; k < g.n; k++) if (!fu.glyph[k] && g.c[k]!.trim()) visit(g.box, k, g.c[k]!);
    for (let d = 0; d < ds.n; d++) if (!fu.drawing[d] && ds.kind[d] === DrawKind.SHAPE) visit(ds.box, d, "▭");
    for (let i = 0; i < pics.n; i++) visit(pics.box, i, "▣");
  }
  return [...out].map(([k, [n, t, h, c]]) => [k, n, t, h, c]);
}

/** one side's pieces against Python's: the keys, each piece's pages, each rect's sides (within 1 pt), by the side that
 *  moved and whether it is a question's first top (its number's line) */
function compareRegions(ix: IxDoc | null, id: string, side: string, ours: Map<string, Region[]>, theirs: Record<string, { source: PySource[] }>, tops: Map<number, number[]>,
  elsewhere: PySource[] = []): void {
  // what moves between pieces (a geometric difference moving nothing printed is the same content)
  const moves = ix ? moved(ix, ours, theirs, elsewhere) : [], same = ix !== null && !moves.length, order = [...ours.keys()];
  const leadIn = (what: string) => {               // (to the part after it: a lead-in, ours with the part it sets up)
    const [x, y] = what.split(" → ") as [string, string], i = order.indexOf(x), j = order.indexOf(y);
    return x !== "stem" && i >= 0 && j > i && order.slice(i + 1, j).every((k) => k.startsWith(x + "."));
  };
  const headed = (what: string, h: boolean) => h && what.endsWith(" → none");   // (a page's header row, no row's: the next question's head)
  const back = (what: string) => { const [x, y] = what.split(" → ") as [string, string]; return order.indexOf(y) >= 0 && order.indexOf(y) < order.indexOf(x); };   // (to the row before)
  const kept = (what: string) => side === "ms" && (course === "ah-mathematics" || course === "ah-physics") && id.startsWith("old_ah_") && back(what);   // (a row its last line)
  // (rule B2: ink over a question's first line on its first page is its first part's, Python's a stem of it)
  const toFirst = (what: string) => side === "paper" && !order.includes("stem") && what === `stem → ${order[0]}`;
  const leftOut = (what: string, claimed: boolean) => what.startsWith("none → ") && !claimed;   // (what Python's left in no piece of any question)
  const lead = moves.length > 0 && moves.every(([w, , , h, c]) => leadIn(w) || headed(w, h) || kept(w) || toFirst(w) || leftOut(w, c));
  for (const [what, n, text, h, claimed] of moves) diffs.note(`regions: ${side} content moved`, { q: id, what, n, text, lead: leadIn(what) || toFirst(what), header: headed(what, h), back: back(what), claimed });
  // (a piece of Python's holding nothing outside furniture is none now: G4)
  const emptyPiece = (k: string) => !ours.has(k) && ix !== null && theirs[k]!.source.every((t) => emptyBelowTop(ix, t, side === "paper"));
  for (const k of Object.keys(theirs).filter(emptyPiece)) diffs.note("regions: an empty piece dropped", { q: id, side, piece: k });
  const a = [...ours.keys()].sort().join(" "), b = Object.keys(theirs).filter((k) => !emptyPiece(k)).sort().join(" ");
  if (a !== b) diffs.note(`regions: ${side} pieces`, { q: id, python: b, ours: a, same, lead });
  let first = true;
  for (const [key, rs] of ours) {
    let py = theirs[key]?.source;
    if (!py) { first = false; continue; }
    // (a region of Python's holding nothing outside furniture is none now: G4)
    const empty = py.filter((t, i) => (i > 0 || py!.length > 1) && ix && emptyBelowTop(ix, t, side === "paper")
      && (!rs.some((r) => r.page === t.page) || py!.filter((o) => o.page === t.page).length > rs.filter((r) => r.page === t.page).length));   // (a
                                                    // paper's rules are content; a scheme page's header band appended)
    if (empty.length) { diffs.note("regions: an empty region dropped", { q: id, piece: key, pages: empty.map((t) => t.page).join() }); py = py.filter((t) => !empty.includes(t)); }
    if (rs.map((r) => r.page).join() !== py.map((r) => r.page).join()) {
      diffs.note(`regions: ${side} pages`, { q: id, piece: key, python: py.map((r) => r.page).join(), ours: rs.map((r) => r.page).join(), same, lead, doc: py[0]?.doc,
        sets: [py.map((r) => ({ page: r.page, rect: r.rect.map((v) => pyRound(v, 2)) })), rs.map((r) => ({ page: r.page, rect: r.rect.map((v) => pyRound(v, 2)) }))] });
      first = false; continue;
    }
    rs.forEach((r, i) => {
      const t = py[i]!.rect;
      ["left", "top", "right", "bottom"].forEach((name, j) => {
        const d = r.rect[j]! - t[j]!;
        if (Math.abs(d) <= 1) return;
        const foot = name === "bottom" && ix !== null && Math.abs(r.rect[3] - ix.page(r.page).bottom) < 0.5;   // (the page's content foot)
        const next = name === "bottom" && (tops.get(r.page) ?? []).some((y) => Math.abs(y - r.rect[3]) < 0.5);   // (the next question's top)
        const content = name === "top" && ix !== null && Math.abs(r.rect[1] - ix.page(r.page).top) < 0.5;       // (the page's content top)
        const gap = (name === "top" || name === "bottom") && ix !== null && blank(ix, r.page, r.rect[0], r.rect[2], Math.min(r.rect[j]!, t[j]!), Math.max(r.rect[j]!, t[j]!));
        const clear = (name === "top" || name === "bottom") && ix !== null && !cuts(ix, r.page, r.rect[0], r.rect[2], r.rect[j]!) && cuts(ix, r.page, r.rect[0], r.rect[2], t[j]!);
        diffs.note(`regions: ${side} ${name}${first && i === 0 && name === "top" ? " (first)" : ""}`, { q: id, piece: key, page: r.page, python: pyRound(t[j]!, 2), ours: pyRound(r.rect[j]!, 2), d: pyRound(d, 2),
          foot, next, content, gap, clear, same, lead, doc: py[i]!.doc, rects: [t.map((v) => pyRound(v, 2)), r.rect.map((v) => pyRound(v, 2))] });
      });
    });
    first = false;
  }
}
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
  if (!exists(file)) continue;
  papers++;
  partsOf.clear();
  const old = legacy<OldQuestion[]>(file, []), src = `${paper}_paper`, doc = loadDoc(c, src, names), ix = ixDoc(doc, docMeasures(doc, names));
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
  let written: SchemeQuestion[] = [], schemeIx: IxDoc | null = null, areas = new Map<string, Region[]>();
  if (exists(msFile) && c.sources().includes(msSrc)) {
    const oldMs = legacy<{ mcq: Record<string, string>; written: { part: number; q: number; segments: { page: number; rect: number[] }[] }[] }>(msFile, { mcq: {}, written: [] });
    const msDoc = loadDoc(c, msSrc, names), msIx = ixDoc(msDoc, docMeasures(msDoc, names)), scheme = readScheme(msIx, questions);
    const keyOurs = JSON.stringify(scheme.key.map(([n, l]) => [String(n), l]).sort()), keyTheirs = JSON.stringify(Object.entries(oldMs.mcq).sort());
    if (keyOurs !== keyTheirs) diffs.note("scheme key", { paper, committed: keyTheirs.slice(0, 200), ours: keyOurs.slice(0, 200) });
    const sOurs = new Map(scheme.written.map((w) => [key(w), w]));
    schemeIx = msIx; areas = settleSchemes(msIx, scheme.written);
    written = scheme.written.map((w) => ({ ...w, regions: areas.get(key(w).replace(":", "_")) ?? w.regions }));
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
    if (exists(partsFile)) {
      const oldParts = legacy<Record<string, { parts: { label: string; parent: string | null }[]; ms: Record<string, unknown[]> }>>(partsFile, {}), overrides = readOverrides(ix);
      for (const q of questions) {
        const k = `${q.part}_${q.q}`, was = oldParts[k];
        if (!was) continue;
        trees++;
        const sq = sOurs.get(key(q)), w = sq ? { ...sq, regions: areas.get(k) ?? sq.regions } : undefined;   // (rows read in
        const mine = readParts(ix, msIx, q, w ?? null, overrides);                                            // its settled area)
        let settled = settlePaper(ix, q, mine);      // (rules A and B: the regions as converted, read by the facts)
        if (w) settled = settleRows(msIx, w.regions, settled);
        partsOf.set(k, settled);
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
      const fixes = marksFixes(indexOverrides(c)), { facts, problems } = readFacts(ix, msIx, questions, written, partsOf, fixes);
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
    const sheets = readSupplements(loadDoc(c, `${paper}_supp`, names), ix, questions), was = legacy<Omit<Sheet, "text">[]>(suppFile, []);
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
  // regions against Python's converted ones (py-final's pieces[k].source, ms[k].source, ms_head.source): each piece's
  // pages, and each rect's sides within a point, else counted by the side that moved
  if (pyFinal) {

    const topsOf = (firsts: (Region | undefined)[]) => { const m = new Map<number, number[]>(); for (const r of firsts) if (r) m.set(r.page, [...(m.get(r.page) ?? []), r.rect[1]]); return m; };
    const paperTops = topsOf(questions.map((x) => x.regions[0])), msTops = topsOf([...areas.values()].map((rs) => rs[0]));
    const items = new Map(questions.map((x) => [c.questionId(paper, x.part, x.q), pyFinal.get("q", c.questionId(paper, x.part, x.q)) as PyQuestion | undefined]));
    const sources = (except: string, side: "pieces" | "ms") => [...items].flatMap(([qid, it]) => (qid === except || !it ? [] : Object.values(it[side] ?? {}).flatMap((p) => p.source)));
    for (const q of questions) {
      const id = c.questionId(paper, q.part, q.q), item = pyFinal.get("q", id) as PyQuestion | undefined;
      if (!item) continue;
      const k = `${q.part}_${q.q}`, w = written.find((x) => x.part === q.part && x.q === q.q);
      const p = partsOf.get(k);
      const pieces = new Map<string, Region[]>();
      if (!p?.parts.length) pieces.set("stem", q.regions);
      else {
        if (p.stem.length) pieces.set("stem", p.stem);
        for (const t of p.parts) if (t.regions.length) pieces.set(t.label, t.regions);
      }
      const rows = new Map<string, Region[]>();
      if (item.type === "written" && w) {
        for (const [l, rs] of p?.ms ?? []) if (rs.length) rows.set(l, rs);
        if (!rows.size) rows.set("q", areas.get(k) ?? w.regions);
      }
      compareRegions(ix, id, "paper", pieces, item.pieces ?? {}, paperTops, sources(id, "pieces"));
      compareRegions(schemeIx, id, "ms", rows, item.ms ?? {}, msTops, sources(id, "ms"));
      const firstRow = [...rows.values()][0]?.[0], head = schemeIx && item.type === "written" ? settleHead(schemeIx, firstRow) : null, theirs = item.ms_head?.source ?? [];
      if ((head ? 1 : 0) !== theirs.length) diffs.note("regions: head", { q: id, python: theirs.length, ours: head ? 1 : 0 });
      else if (head && theirs[0]!.rect[2]! - theirs[0]!.rect[0]! < 1) diffs.note("regions: head, Python's a lone rule", { q: id, python: theirs[0]!.rect, ours: head.rect });
      else if (head) compareRegions(null, id, "head", new Map([["head", [head]]]), { head: item.ms_head! }, new Map());
    }
  }
  // credits against <paper>_credits.json: each question's, in order
  {
    const supp = c.sources().includes(`${paper}_supp`) ? loadDoc(c, `${paper}_supp`, names) : null;
    const { credits, problems } = readCredits(doc, supp, questions, partsOf, creditFixes), was = legacy<Record<string, Credit[]>>(path.join(c.path.index, `${paper}_credits.json`), {});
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
