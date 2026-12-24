// A marking scheme read by its layout definition (docs/converter/2_index.md, "The layout reader"), against the questions
// its paper was read to have.
//   readScheme(ms, layout, papers, tops) -> { key, written, problems }; tops: a question's rows placed by hand

import type { Box } from "../core/geom.ts";
import type { IxDoc, IxPage, IxWord } from "../index/doc.ts";
import type { Region } from "../index/questions.ts";
import { begins, contentLines, cut, footOf, type Area, type TextLine } from "./cut.ts";
import type { Layout, SchemeLayout } from "./layout.ts";
import { MARK, worth, type ReadLabel, type ReadPaper, type ReadQuestion } from "./paper.ts";

export interface SchemeRow { label: string; labs: [string, { page: number; rect: Box; text: string }][]; marks: number[]; regions: Region[]; placed: boolean }   // (placed: by hand, where no rule is printed)
export interface ReadScheme { part: number; q: number; regions: Region[]; head: Region | null; rows: SchemeRow[] }

interface Table { head: Region; foot: number }
interface Asked { part: number; q: ReadQuestion }
interface RowStart { page: number; y: number; at: number; row: SchemeRow }   // (at: its question's place among those asked)
type Say = (page: number, what: string) => void;
type Tops = (key: string) => { part: string; page: number; y: number }[];

const HEADS = 25;                   // pt: the header row's titles stand this near one level
const ROW = 45;                     // pt: a row's rule is at most this far over its label
const RULE = 0.1;                   // pt: a row starts this far under its rule
const LINE = 3;                     // pt: a rule may lie this far under its label's top
const EDGE = [0.11, 0.85] as const; // of the page's width: a row's rule starts left of the first and ends right of the second
const NUMBER_X = 0.12, LABEL_X = 0.2;   // of the page's width: a question's number, and a part's label, start left of this

const bare = (t: string) => t.replace(/[().]/g, "");
const rowRules = (pg: IxPage) => pg.rules.filter((r) => r.x0 < pg.w * EDGE[0] && r.x1 > pg.w * EDGE[1]);

function tableOn(ms: IxDoc, page: number, d: SchemeLayout, lines: readonly TextLine[], say: Say): Table | null {
  const pg = ms.page(page), title = (t: string): IxWord | undefined => pg.words.find((w) => w.bold && w.text === t.split(" ")[0]);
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
  return { head: { page, rect: [Math.min(...drawn.map((k) => box[4 * k]!)), top, Math.max(...drawn.map((k) => box[4 * k + 2]!)), foot] }, foot: foot + RULE };
}

/** the multiple-choice answers, listed before the first table under their columns' titles */
function readKey(pages: readonly TextLine[][], tables: ReadonlyMap<number, Table>, titles: string, choices: readonly ReadQuestion[], say: Say): [number, string][] {
  const key: [number, string][] = [];
  let listing = false;
  for (const [page, lines] of pages.entries()) for (const l of lines) {
    const next = choices[key.length];
    if (!next) return key;
    if (begins(l.all, titles)) { listing = true; continue; }
    const row = listing && !tables.has(page) && /^(\d{1,2})\.? ([A-Z])\b/.exec(l.text);
    if (!row) continue;
    if (Number(row[1]) === next.q) key.push([next.q, row[2]!]);
    else say(page, `"${l.text.slice(0, 40)}" isn't the key's next answer, ${next.q}`);
  }
  say(0, `the key has ${key.length} answers, the paper ${choices.length} multiple-choice questions`);
  return key;
}

/** the parts whose labels start the words, after the open part's: "(c) (i)" is c, then c.i */
function labelled(of: ReadQuestion, words: readonly IxWord[], open: ReadLabel | null, right: number): [ReadLabel, IxWord][] {
  const found: [ReadLabel, IxWord][] = [];
  let label = open;
  for (const w of words) {
    if (w.box[0] > right || (w.text === bare(w.text) && !w.bold)) break;
    const top: string | null = label?.parent ?? label?.label ?? null, same = (p: ReadLabel) => bare(p.text) === bare(w.text);
    if (label && same(of.parts.find((p) => p.label === top)!)) continue;   // (its part's label again before a sub-part's)
    const next: ReadLabel | undefined = of.parts.find((p) => p.parent !== null && p.parent === top && same(p)) ?? of.parts.find((p) => !p.parent && same(p));
    if (!next) break;
    found.push([label = next, w]);
  }
  return found;
}

/** where each row starts, and where the last one ends */
function rowStarts(ms: IxDoc, pages: readonly TextLine[][], tables: ReadonlyMap<number, Table>, last: string, asked: readonly Asked[], tops: Tops, say: Say): { starts: RowStart[]; end: { page: number; y: number } } {
  const starts: RowStart[] = [];
  let at = -1, label: ReadLabel | null = null;
  for (const [page, lines] of pages.entries()) {
    const pg = ms.page(page), table = tables.get(page), rules = rowRules(pg);
    for (const l of table ? lines : []) {
      if (!l.words.length || l.y < table!.foot - LINE) continue;
      const numbered = (a?: Asked) => !!a && l.x < pg.w * NUMBER_X && bare(l.words[0]!.text) === `${a.q.q}`, opens = numbered(asked[at + 1]);
      if (opens) { at++; label = null; }
      const now = asked[at];
      if (!now) continue;
      const labs = labelled(now.q, numbered(now) ? l.words.slice(1) : l.words, label, pg.w * LABEL_X);
      if (!labs.length && !opens) continue;
      label = labs.at(-1)?.[0] ?? null;
      const above = starts.at(-1), from = Math.max(l.y - ROW, above?.page === page ? above.y : 0);   // (the row above's rule isn't this one's)
      const rule = rules.findLast((r) => r.y1 <= l.y + LINE && r.y1 > from), hand = tops(`${now.part}_${now.q.q}`).find((t) => t.page === page && t.part === label?.label);
      if (!rule && !hand) { say(page, `the row of "${l.text.slice(0, 40)}" has no rule over it`); continue; }
      starts.push({ page, y: hand?.y ?? rule!.y1 + RULE, at, row: { label: label?.label ?? "", labs: labs.map(([p, w]) => [p.label, { page, rect: w.box, text: w.text }]), marks: [], regions: [], placed: !!hand } });
    }
    const stop = starts.length && lines.find((l) => l.allText.toUpperCase().includes(last.toUpperCase()));
    if (stop) return { starts, end: { page, y: stop.y - LINE } };
  }
  say(ms.pages - 1, `no "${last}"`);
  return { starts, end: { page: ms.pages - 1, y: Infinity } };
}

/** gives each row the marks printed in the marks column beside it */
function readMarks(ms: IxDoc, starts: readonly RowStart[], last: number): void {
  const columns = ms.maxColumns();
  for (let page = starts[0]?.page ?? Infinity; page <= last; page++) {
    const column = columns[page];
    if (column) for (const w of ms.page(page).words) {
      const x = (w.box[0] + w.box[2]) / 2, y = (w.box[1] + w.box[3]) / 2;
      if (w.furn || !MARK.test(w.text) || x < column[0] || x > column[1]) continue;
      starts.findLast((s) => s.page < page || (s.page === page && s.y <= y))?.row.marks.push(Number(w.text));
    }
  }
}

/** a question's rows against its parts, its marks and the rows placed by hand */
function checkRows(q: ReadQuestion, rows: readonly SchemeRow[], tops: ReturnType<Tops>, say: (what: string) => void): void {
  for (const p of q.parts) if (!rows.some((r) => r.label === p.label) && !q.parts.some((s) => s.parent === p.label)) say(`no row for ${p.label}`);
  for (const r of rows) if (!r.regions.length) say(`${r.label || "its row"} has no region`);
  if (new Set(rows.map((r) => r.label)).size !== rows.length) say("a part has two rows");
  if (!rows.some((r) => r.marks.length)) say("its rows print no mark");
  for (const t of tops) if (!rows.some((r) => r.placed && r.label === t.part)) say(`no row for ${t.part} on page ${t.page + 1}, where index_overrides.json puts it`);
  const printed = (r: SchemeRow) => (r.label ? q.parts.find((p) => p.label === r.label)!.marks : q.parts.length ? null : worth(q));
  for (const [k, r] of rows.entries()) {
    let marks = r.marks.length ? printed(r) : null;
    for (const s of rows.slice(k + 1)) { if (marks === null || !s.placed || s.marks.length) break; marks += printed(s) ?? 0; }   // (one mark for both)
    if (marks !== null && (r.marks.length > 1 || r.marks[0] !== marks)) say(`${r.label || "its row"} is worth ${r.marks.join(" and ")}, the paper prints ${marks}`);
  }
}

export function readScheme(ms: IxDoc, layout: Layout, papers: readonly ReadPaper[], tops: Tops = () => []): { key: [number, string][]; written: ReadScheme[]; problems: string[] } {
  const d = layout.scheme, problems: string[] = [], say: Say = (page, what) => { problems.push(`scheme, page ${page + 1}: ${what}`); };
  const choices = papers.filter((p) => p.layout.mcq).flatMap((p) => p.questions);
  const asked = papers.filter((p) => !p.layout.mcq && p.layout.scheme !== "none").flatMap((p) => p.questions.map((q): Asked => ({ part: p.part, q })));
  const pages = Array.from({ length: ms.pages }, (_, p) => contentLines(ms, p));
  const tables = new Map(pages.flatMap((lines, p) => { const t = tableOn(ms, p, d, lines, say); return t ? [[p, t] as const] : []; }));
  const key = readKey(pages, tables, d.key.join(" "), choices, say), { starts, end } = rowStarts(ms, pages, tables, d.end, asked, tops, say);
  readMarks(ms, starts, end.page);

  const area: Area = { x: (p) => [0, ms.page(p).w], top: (p) => tables.get(p)?.foot ?? ms.page(p).top, foot: (p) => footOf(ms.page(p)) };
  const by = (owner: (s: RowStart) => string) => cut(ms, starts.map((s) => ({ page: s.page, y: s.y, owner: owner(s) })), end, area);
  const whole = by((s) => `${s.at}`), each = by((s) => `${s.at} ${s.row.label}`);
  const written = asked.flatMap(({ part, q }, i): ReadScheme[] => {
    const own = starts.filter((s) => s.at === i), rows = own.map((s) => ({ ...s.row, regions: each.get(`${i} ${s.row.label}`) ?? [] }));
    const where = `scheme, question ${q.q}${papers.length > 1 ? ` of paper ${part}` : ""}`;
    if (!own.length) { problems.push(`${where}: no row`); return []; }
    checkRows(q, rows, tops(`${part}_${q.q}`), (what) => problems.push(`${where}: ${what}`));
    return [{ part, q: q.q, regions: whole.get(`${i}`) ?? [], head: tables.get(own[0]!.page)?.head ?? null, rows }];
  });
  return { key, written, problems };
}
