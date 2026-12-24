// A marking scheme read by its layout definition (docs/converter/2_index.md, "The layout reader"), against the questions
// its paper was read to have.
//   readScheme(ms, layout, papers, fixes) -> { key, written, problems }; fixes: a question's rows fixed by hand

import type { Box } from "../core/geom.ts";
import { wordsIn, type IxDoc, type IxPage, type IxWord } from "../index/doc.ts";
import type { Region } from "../index/questions.ts";
import { contentLines, cut, footOf, type Area, type TextLine } from "./cut.ts";
import type { Layout, SchemeLayout } from "./layout.ts";
import { chain, MARK, sum, worth, type ReadLabel, type ReadPaper, type ReadQuestion } from "./paper.ts";

export interface SchemeRow { label: string; labs: [string, { page: number; rect: Box; text: string }][]; marks: number[]; regions: Region[]; placed: boolean }   // (placed: by hand, where no rule is printed)
export interface ReadScheme { part: number; q: number; regions: Region[]; head: Region | null; rows: SchemeRow[] }

interface Table { head: Region; foot: number; marks: [number, number] }   // (marks: across its marks column's title)
interface Asked { part: number; q: ReadQuestion }
interface RowStart { page: number; y: number; at: number; row: SchemeRow }   // (at: its question's place among those asked, -1 where a paper's scheme ends)
type Say = (page: number, what: string) => void;
export interface Fixes {
  tops: { part: string; page: number; y: number }[];           // rows with no rule over them
  labels: { page: number; at: [number, number]; label: string }[];   // misprinted labels
  marks: string[];                                              // parts whose printed marks are wrong
}
type Fixed = (key: string) => Fixes;

const HEADS = 25;                   // pt: the header row's titles stand this near one level
const TITLE = 10;                   // pt: a mark stands this near its column's title, across
const ROW = 45;                     // pt: a row's rule is at most this far over its label
const RULE = 0.1;                   // pt: a row starts this far under its rule
const LINE = 3;                     // pt: a rule may lie this far under its label's top
const EDGE = [0.11, 0.85] as const; // of the page's width: a row's rule starts left of the first and ends right of the second
const NUMBER_X = 0.12, LABEL_X = 0.2, DEEP_X = 0.24;   // of the page's width: a question's number, a part's label and a third level's start left of this
const NEXT = 12;                    // pt: a label past that stands this near the one before it
const SUB_IN = 14;                  // pt: a sub-part's label is set in further than this
const LABEL = /^(\(?[a-z]{1,4}\)|\(?[A-Z]\)?|\d{1,2}\.?)$/;
const COVER = /marking instructions/i;   // a page of these words without a table starts the next paper's scheme

const bare = (t: string) => t.replace(/[().]/g, "");
const squeezed = (t: string) => t.replace(/[\s[\]]/g, "").toUpperCase();   // ("[END OFMARKING INSTRUCTIONS]": Higher Applications 2024)
export const endLine = (lines: readonly TextLine[], last: string) => lines.find((l) => squeezed(l.allText).includes(squeezed(last)));
/** a number and an alternative's letter printed as one word, "8.B" */
function apart(w: IxWord): IxWord[] {
  const [, n, letter] = /^(\d+\.)([A-Z])$/.exec(w.text) ?? [];
  return n ? [{ ...w, text: n }, { ...w, text: letter! }] : [w];
}
const rowRules = (pg: IxPage) => pg.rules.filter((r) => r.x0 < pg.w * EDGE[0] && r.x1 > pg.w * EDGE[1]);

function tableOn(ms: IxDoc, page: number, d: SchemeLayout, lines: readonly TextLine[], say: Say): Table | null {
  const pg = ms.page(page), title = (t: string): IxWord | undefined => { const ws = pg.words.filter((w) => w.text === t.split(" ")[0]); return ws.find((w) => w.bold) ?? ws[0]; };
  const a = title(d.header[0]!), b = title(d.header[1]!);
  if (!a || !b || Math.abs(a.box[1] - b.box[1]) > HEADS) return null;
  const rules = rowRules(pg), bands = ms.measures.furniture[page]!.bands;
  const i = bands.findLastIndex((y, k) => k % 2 === 0 && y <= Math.min(a.box[1], b.box[1])), end = bands[i + 1];
  if (end === undefined) { say(page, "the header row has no edges"); return null; }
  let foot = rules.findLast((r) => r.y1 > a.box[1] && r.y1 < end + LINE)?.y1 ?? end;
  const sub = d.subheader && lines.find((l) => l.words.length && l.y > foot - LINE);
  if (sub && sub.text === d.subheader) foot = rules.find((r) => r.y0 > sub.y + LINE)?.y1 ?? foot;
  const top = rules.find((r) => r.y1 > bands[i]! && r.y0 < a.box[1])?.y0 ?? bands[i]!;
  const { n, box } = pg.model.drawings, drawn = Array.from({ length: n }, (_, k) => k).filter((k) => box[4 * k + 1]! < foot && box[4 * k + 3]! > top);
  const first = lines.find((l) => l.words.length && l.y > foot - LINE), on = first && lines.some((l) => !l.words.length && l.y > foot && l.y < first.y);
  const under = (on && rules.findLast((r) => r.y1 > foot && r.y1 < first.y + LINE)?.y1) || foot;   // ("7. (b) Continued": N5 Applications of Mathematics 2025)
  return { head: { page, rect: [Math.min(...drawn.map((k) => box[4 * k]!)), top, Math.max(...drawn.map((k) => box[4 * k + 2]!)), foot + RULE] }, foot: under + RULE, marks: [b.box[0] - TITLE, b.box[2] + TITLE] };
}

/** the multiple-choice answers, listed under their columns' titles ("Question Answer Mark"), in one column or more */
function readKey(pages: readonly TextLine[][], [first, marks]: readonly string[], choices: readonly ReadQuestion[], missing: readonly number[], say: Say): [number, string][] {
  if (!choices.length) return [];
  const at = pages.findIndex((ls) => ls.some((l) => l.all[0]!.text === first && l.all[2]?.text === marks));
  if (at < 0) { say(0, `no multiple-choice answers under "${first}" and "${marks}"`); return []; }
  const key = pages[at]!.flatMap((l) => [...l.text.matchAll(/(?<=^| )(\d{1,2})\.? ([A-Z])(?= \d( |$))/g)]).map((m): [number, string] => [Number(m[1]), m[2]!]).sort((a, b) => a[0] - b[0]);
  if (key.flatMap(([q]) => (missing.includes(q) ? [] : [q])).join() !== choices.map((c) => c.q).join()) say(at, `the key answers questions ${key.map(([q]) => q).join(", ")}, the paper has ${choices.length} multiple-choice questions`);
  return key;
}

/** the parts whose labels start the words, after the open part's: "(c) (i)" is c, then c.i. column: the last part's label's
 *  left edge, or null; a sub-part's is set in from it */
function labelled(of: ReadQuestion, words: readonly IxWord[], open: ReadLabel | null, column: number | null, width: number): [ReadLabel, IxWord][] {
  const found: [ReadLabel, IxWord][] = [];
  let label = open, edge = column;
  for (const w of words) {
    const far = w.box[0] > width * LABEL_X && w.box[0] - (found.at(-1)?.[1].box[2] ?? 0) > NEXT;
    if (far && w.box[0] > width * DEEP_X) break;
    const above = chain(of.parts, label), same = (p: ReadLabel) => bare(p.text) === bare(w.text), sub = edge !== null && w.box[0] > edge + SUB_IN;
    if (above.some((p) => same(p) && !!p.parent === sub && (p !== label || !p.parent))) continue;   // (its part's label again before a sub-part's)
    const up = above.toReversed().map((p) => p.label), ups = sub ? [...up, null] : [null, ...up];
    const next: ReadLabel | undefined = ups.map((up) => of.parts.find((p) => p.parent === up && same(p))).find((p) => p);
    if (far && next?.label.split(".").length !== 3) break;
    if (next) found.push([label = next, w]);
    else if (!of.alternatives || !LABEL.test(w.text)) break;
    if (next && !next.parent) edge = w.box[0];
  }
  return found;
}

/** where each row starts, and where the last one ends */
function rowStarts(ms: IxDoc, pages: readonly TextLine[][], tables: ReadonlyMap<number, Table>, last: string, asked: readonly Asked[], fixed: Fixed, say: Say): { starts: RowStart[]; end: { page: number; y: number } } {
  const starts: RowStart[] = [], stop = (page: number, y: number) => starts.push({ page, y, at: -1, row: { label: "", labs: [], marks: [], regions: [], placed: false } });
  let at = -1, label: ReadLabel | null = null, column: number | null = null;
  for (const [page, lines] of pages.entries()) {
    const pg = ms.page(page), table = tables.get(page), rules = rowRules(pg), right = pg.w * LABEL_X, foot = endLine(lines, last);
    if (!table && starts.length && starts.at(-1)!.at >= 0 && COVER.test(lines.filter((l) => l !== foot).map((l) => l.allText).join(" "))) stop(page, 0);
    const answers = !!table || (starts.at(-1)?.at ?? -1) >= 0;   // (Higher Physics 2020's last page has no header row)
    for (const l of answers ? lines : []) {
      if (!l.words.length || (table && l.y < table.foot - LINE)) continue;
      const next = asked[at + 1], fixes = [asked[at], next].map((a) => (a ? fixed(`${a.part}_${a.q.q}`) : null));
      const words = l.words.flatMap(apart).map((w) => {
        const o = fixes.flatMap((f) => f?.labels ?? []).find((o) => o.page === page && Math.abs(o.at[0] - w.box[1]) < LINE && Math.abs(o.at[1] - w.box[0]) < LINE);
        return o ? { ...w, text: o.label } : w;
      });
      const rule = rules.findLast((r) => r.y1 <= l.y + LINE), over = lines.filter((o) => rule && o.y > rule.y1 && o.y < l.y - LINE).flatMap((o) => o.words.flatMap(apart));
      const cell = (ws: readonly IxWord[]) => ws.every((w) => w.box[0] > right || LABEL.test(w.text));   // (only labels: a note's words start there too)
      const y = rule && l.y - rule.y1 < ROW ? rule.y1 + RULE : null, first = !!rule && cell(over);
      const numbered = (a?: Asked) => !!a && l.x < pg.w * NUMBER_X && bare(words[0]!.text) === `${a.q.q}` && first && y !== null && (words[0]!.bold || cell(words));
      const opens = numbered(next) && (next!.part === asked[at]?.part || starts.at(-1)?.at !== at);
      if (opens) { at++; label = null; }
      const now = asked[at];
      if (!now) continue;
      const labs = labelled(now.q, numbered(now) ? words.slice(1) : words, label, column, pg.w), named = labs.at(-1)?.[0] ?? null;
      if (!labs.length && !opens) continue;
      const above = starts.at(-1), hand = fixes[opens ? 1 : 0]!.tops.find((t) => t.page === page && t.part === named?.label);
      const row = { label: named?.label ?? "", labs: labs.filter(([, w]) => w.box[0] < right || w.text.startsWith("(")).map(([p, w]): SchemeRow["labs"][number] => [p.label, { page, rect: w.box, text: w.text }]) };   // ("A – increased habitat"
                                    // is the answer's own A: Higher Environmental Science 2019 Q1 (c)(i))
      const same = above?.at === at && !hand;
      if (first && same && above.page === page && above.y === y) { above.row.label = row.label; above.row.labs.push(...row.labs); }
      else if (hand || (first && y !== null)) {
        const again = starts.some((s) => s.at === at && s.row.label === row.label);
        if (again && above?.row.label !== row.label) continue;   // (an alternative method: AH Mathematics of Mechanics 2024 Q19 (a))
        if (!again) starts.push({ page, y: hand?.y ?? y!, at, row: { ...row, marks: [], regions: [], placed: !!hand } });
      } else continue;
      label = named; column = labs.findLast(([p]) => !p.parent)?.[1].box[0] ?? column;
    }
    if (foot && starts.length) stop(page, foot.y - LINE);
  }
  if (starts.at(-1)?.at === -1) return { end: starts.pop()!, starts };
  if (!tables.has(ms.pages - 1)) say(ms.pages - 1, `no "${last}"`);
  return { starts, end: { page: ms.pages - 1, y: Infinity } };
}

/** gives each row the marks printed in the marks column beside it */
function readMarks(ms: IxDoc, starts: readonly RowStart[], tables: ReadonlyMap<number, Table>, last: number): void {
  const columns = ms.maxColumns();
  for (let page = starts[0]?.page ?? Infinity; page <= last; page++) {
    const column = columns[page] ?? tables.get(page)?.marks;   // (N5 Mathematics 2025 misprints "markl")
    if (column) for (const w of ms.page(page).words) {
      const x = (w.box[0] + w.box[2]) / 2, y = (w.box[1] + w.box[3]) / 2;
      if (w.furn || !MARK.test(w.text) || x < column[0] || x > column[1]) continue;
      starts.findLast((s) => s.page < page || (s.page === page && s.y <= y))?.row.marks.push(Number(w.text));
    }
  }
}

/** a question's rows against its parts, its marks and the rows placed by hand */
function checkRows(ms: IxDoc, q: ReadQuestion, rows: readonly SchemeRow[], fixes: Fixes, say: (what: string) => void): void {
  const own = (p: ReadLabel) => rows.some((r) => r.label === p.label), subs = (p: ReadLabel) => q.parts.filter((s) => s.parent === p.label);
  for (const p of q.parts) if (!subs(p).length && !chain(q.parts, p).some(own)) say(`no row for ${p.label}`);   // (one row may answer all of a part's:
                                    // Higher Mathematics 2023 Q4 (a))
  for (const r of rows) if (!r.regions.length) say(`${r.label || "its row"} has no region`);
  if (!rows.some((r) => r.marks.length)) say("its rows print no mark");
  for (const t of fixes.tops) if (!rows.some((r) => r.placed && r.label === t.part)) say(`no row for ${t.part} on page ${t.page + 1}, where index_overrides.json puts it`);
  const under = (p: ReadLabel): number => sum([p.marks, ...subs(p).filter((s) => !own(s)).map(under)]);
  const printed = (r: SchemeRow) => (r.label ? under(q.parts.find((p) => p.label === r.label)!) || null : q.parts.length ? null : worth(q) || null);
  for (const [k, r] of rows.entries()) {
    if (fixes.marks.includes(r.label || "q")) continue;
    const inside = q.parts.filter((p) => p.parent === r.label && !own(p) && !subs(p).some(own));
    const several = r.marks.length > 1 && r.regions.some((a) => wordsIn(ms.page(a.page), a.rect).some((w) => inside.some((p) => p.text === w.text)));   // (N5
                                    // Environmental Science 2019 Q10 (b) (i) prints (A) and (B), and no rule between them)
    let marks = r.marks.length ? printed(r) : null;
    for (const s of rows.slice(k + 1)) { if (marks === null || !s.placed || s.marks.length) break; marks += printed(s) ?? 0; }   // (one mark for both)
    if (marks !== null && r.marks[0] !== marks && (several || sum(r.marks) !== marks)) say(`${r.label || "its row"} is worth ${r.marks.join(" and ")}, the paper prints ${marks}`);
  }
}

export function readScheme(ms: IxDoc, layout: Layout, papers: readonly ReadPaper[], fixed: Fixed = () => ({ tops: [], labels: [], marks: [] })): { key: [number, string][]; written: ReadScheme[]; problems: string[] } {
  const d = layout.scheme, problems: string[] = [], say: Say = (page, what) => { problems.push(`scheme, page ${page + 1}: ${what}`); };
  const choices = papers.filter((p) => p.layout.mcq).flatMap((p) => p.questions);
  const asked = papers.filter((p) => !p.layout.mcq && p.layout.scheme !== "none").flatMap((p) => p.questions.map((q): Asked => ({ part: p.part, q })));
  const pages = Array.from({ length: ms.pages }, (_, p) => contentLines(ms, p));
  const tables = new Map(pages.flatMap((lines, p) => { const t = tableOn(ms, p, d, lines, say); return t ? [[p, t] as const] : []; }));
  const key = readKey(pages, d.key, choices, papers.flatMap((p) => (p.layout.mcq ? p.layout.missing ?? [] : [])), say), { starts, end } = rowStarts(ms, pages, tables, d.end, asked, fixed, say);
  readMarks(ms, starts, tables, end.page);
  for (const { at, row } of starts) {   // ("(ii)" alone over a row for its (A): Higher Physics 2023 Q10 (c))
    const has = (p: ReadLabel) => starts.some((s) => s.at === at && `${s.row.label}.`.startsWith(`${p.label}.`));
    const subs = asked[at]?.q.parts.filter((p) => p.parent === row.label) ?? [], without = subs.filter((p) => !has(p));
    if (row.label && subs.length > 1 && without.length === 1 && without[0] === subs[0]) row.label = subs[0]!.label;
  }

  const area: Area = { x: (p) => [0, ms.page(p).w], top: (p) => tables.get(p)?.foot ?? ms.page(p).top, foot: (p) => footOf(ms.page(p)) };
  const by = (owner: (s: RowStart) => string) => cut(ms, starts.map((s) => ({ page: s.page, y: s.y, owner: s.at < 0 ? null : owner(s) })), end, area);
  const whole = by((s) => `${s.at}`), each = by((s) => `${s.at} ${s.row.label}`);
  const written = asked.flatMap(({ part, q }, i): ReadScheme[] => {
    const own = starts.filter((s) => s.at === i), rows = own.map((s) => ({ ...s.row, regions: each.get(`${i} ${s.row.label}`) ?? [] }));
    const where = `scheme, question ${q.q}${papers.length > 1 ? ` of paper ${part}` : ""}`;
    if (!own.length) { problems.push(`${where}: no row`); return []; }
    checkRows(ms, q, rows, fixed(`${part}_${q.q}`), (what) => problems.push(`${where}: ${what}`));
    return [{ part, q: q.q, regions: whole.get(`${i}`) ?? [], head: tables.get(own[0]!.page)?.head ?? null, rows }];
  });
  return { key, written, problems };
}
