// A marking scheme read by its layout definition (docs/converter/2_index.md, "The layout reader"), against the questions
// its paper was read to have.
//   readScheme(ms, layout, papers, tops) -> { key, written, problems }; tops: a question's rows placed by hand

import type { Box } from "../core/geom.ts";
import type { IxDoc, IxPage, IxWord } from "../index/doc.ts";
import type { Region } from "../index/questions.ts";
import { begins, contentLines, cut, footOf, type TextLine } from "./cut.ts";
import type { Layout, SchemeLayout } from "./layout.ts";
import { worth, type ReadLabel, type ReadPaper, type ReadQuestion } from "./paper.ts";

export interface SchemeRow { label: string; lab: { page: number; rect: Box; text: string } | null; marks: number[]; regions: Region[]; placed: boolean }   // (placed: by hand, where no rule is printed)
export interface ReadScheme { part: number; q: number; regions: Region[]; head: Region | null; rows: SchemeRow[] }

interface Table { head: Region; foot: number }

const HEADS = 25;                   // pt: the header row's titles stand this near one level
const ROW = 45;                     // pt: a row's rule is at most this far over its label
const RULE = 0.1;                   // pt: a row starts this far under its rule
const LINE = 3;                     // pt: a rule may lie this far under its label's top
const MARK = /^\d{1,2}$/;

const bare = (t: string) => t.replace(/[().]/g, "");
const rowRules = (pg: IxPage) => pg.rules.filter((r) => r.x0 < pg.w * 0.11 && r.x1 > pg.w * 0.85);

function tableOn(ms: IxDoc, page: number, d: SchemeLayout, lines: readonly TextLine[], say: (page: number, what: string) => void): Table | null {
  const pg = ms.page(page), title = (t: string): IxWord | undefined => pg.words.find((w) => w.bold && w.text === t.split(" ")[0]);
  const a = title(d.header[0]!), b = title(d.header[1]!);
  if (!a || !b || Math.abs(a.box[1] - b.box[1]) > HEADS) return null;
  const rules = rowRules(pg), bands = ms.measures.furniture[page]!.bands, i = bands.findLastIndex((y, k) => k % 2 === 0 && y <= Math.min(a.box[1], b.box[1])), end = bands[i + 1], across = rules[0];
  if (end === undefined || !across) { say(page, "the header row has no edges"); return null; }
  let foot = rules.findLast((r) => r.y1 > a.box[1] && r.y1 < end + LINE)?.y1 ?? end;
  const sub = d.subheader && lines.find((l) => l.words.length && l.y > foot - LINE);
  if (sub && sub.text === d.subheader) foot = rules.find((r) => r.y0 > sub.y + LINE)?.y1 ?? foot;
  return { head: { page, rect: [across.x0, bands[i]!, across.x1, foot] }, foot: foot + RULE };
}

export function readScheme(ms: IxDoc, layout: Layout, papers: readonly ReadPaper[], tops: (key: string) => { part: string; page: number; y: number }[] = () => []): { key: [number, string][]; written: ReadScheme[]; problems: string[] } {
  const d = layout.scheme, key: [number, string][] = [], problems: string[] = [], say = (page: number, what: string) => { problems.push(`scheme, page ${page + 1}: ${what}`); };
  const choices = papers.filter((p) => p.layout.mcq).flatMap((p) => p.questions), asked = papers.filter((p) => !p.layout.mcq && p.layout.scheme !== "none").flatMap((p) => p.questions.map((q) => ({ part: p.part, q })));
  const tables = new Map<number, Table>(), starts: { page: number; y: number; at: number; row: SchemeRow }[] = [], columns = ms.maxColumns();
  let at = -1, label = null as ReadLabel | null, listing = false, end: { page: number; y: number } | null = null;

  for (let page = 0; page < ms.pages && !end; page++) {
    const pg = ms.page(page), lines = contentLines(ms, page), table = tableOn(ms, page, d, lines, say), rules = rowRules(pg), stop = lines.find((l) => l.allText.toUpperCase().includes(d.end.toUpperCase()));
    if (table) tables.set(page, table);
    for (const l of lines) {
      if (choices.length && begins(l.all, d.key.join(" "))) { listing = true; continue; }
      if (listing && !table && key.length < choices.length) {
        const row = /^(\d{1,2})\.? ([A-Z])\b/.exec(l.text);
        if (row && Number(row[1]) === choices[key.length]!.q) key.push([Number(row[1]), row[2]!]);
        else if (row) say(page, `"${l.text.slice(0, 40)}" isn't the key's next answer, ${choices[key.length]!.q}`);
        continue;
      }
      if (!table || !l.words.length || l.y < table.foot - LINE) continue;
      const left = l.x < pg.w * 0.12, next = asked[at + 1];
      let words = l.words, opened: ReadLabel | null | undefined;
      if (next && left && bare(words[0]!.text) === `${next.q.q}`) { at++; label = null; opened = null; words = words.slice(1); }
      else if (at >= 0 && left && bare(words[0]!.text) === `${asked[at]!.q.q}`) words = words.slice(1);
      const of: ReadQuestion | undefined = asked[at]?.q;
      if (!of) continue;
      for (const w of words) {
        if (w.box[0] > pg.w * 0.2 || (w.text === bare(w.text) && !w.bold)) break;
        const top: string | null = label?.parent ?? label?.label ?? null, same = (p: ReadLabel) => bare(p.text) === bare(w.text);
        if (label && same(of.parts.find((p) => p.label === top)!)) continue;   // (its part's label again before a sub-part's)
        const found: ReadLabel | undefined = of.parts.find((p) => p.parent !== null && p.parent === top && same(p)) ?? of.parts.find((p) => !p.parent && same(p));
        if (!found) break;
        opened = label = found;
      }
      if (opened === undefined) continue;
      const above = starts.at(-1), from = Math.max(l.y - ROW, above?.page === page ? above.y : 0);   // (the row above's rule isn't this one's)
      const rule = rules.findLast((r) => r.y1 <= l.y + LINE && r.y1 > from), hand = tops(`${asked[at]!.part}_${of.q}`).find((t) => t.page === page && t.part === opened?.label);
      if (!rule && !hand) { say(page, `the row of "${l.text.slice(0, 40)}" has no rule over it`); continue; }
      const word = opened && l.words.find((w) => bare(w.text) === bare(opened!.text));
      starts.push({ page, y: hand?.y ?? rule!.y1 + RULE, at, row: { label: opened?.label ?? "", lab: word ? { page, rect: word.box, text: word.text } : null, marks: [], regions: [], placed: !!hand } });
    }
    if (stop && starts.length) end = { page, y: stop.y - LINE };
  }
  if (!end) { say(ms.pages - 1, `no "${d.end}"`); end = { page: ms.pages - 1, y: Infinity }; }

  const area = { x: (p: number): [number, number] => [0, ms.page(p).w], top: (p: number) => tables.get(p)?.foot ?? ms.page(p).top, foot: (p: number) => footOf(ms.page(p)) };
  for (let page = starts[0]?.page ?? Infinity; page <= end.page; page++) {
    const column = columns[page];
    if (column) for (const w of ms.page(page).words) {
      const x = (w.box[0] + w.box[2]) / 2, y = (w.box[1] + w.box[3]) / 2;
      if (!w.furn && MARK.test(w.text) && column[0] <= x && x <= column[1]) starts.findLast((s) => s.page < page || (s.page === page && s.y <= y))?.row.marks.push(Number(w.text));
    }
  }
  const whole = cut(ms, starts.map((s) => ({ ...s, owner: `${s.at}` })), end, area), each = cut(ms, starts.map((s) => ({ ...s, owner: `${s.at} ${s.row.label}` })), end, area);
  const written = asked.flatMap(({ part, q }, i): ReadScheme[] => {
    const own = starts.filter((s) => s.at === i), rows = own.map((s) => ({ ...s.row, regions: each.get(`${i} ${s.row.label}`) ?? [] })), where = `scheme, question ${q.q}${papers.length > 1 ? ` of paper ${part}` : ""}`;
    if (!own.length) { problems.push(`${where}: no row`); return []; }
    for (const p of q.parts) if (!rows.some((r) => r.label === p.label) && !q.parts.some((s) => s.parent === p.label)) problems.push(`${where}: no row for ${p.label}`);
    for (const r of rows) if (!r.regions.length) problems.push(`${where}: ${r.label || "its row"} has no region`);
    if (new Set(rows.map((r) => r.label)).size !== rows.length) problems.push(`${where}: a part has two rows`);
    if (!rows.some((r) => r.marks.length)) problems.push(`${where}: its rows print no mark`);
    for (const t of tops(`${part}_${q.q}`)) if (!rows.some((r) => r.placed && r.label === t.part)) problems.push(`${where}: no row for ${t.part} on page ${t.page + 1}, where index_overrides.json puts it`);
    const printed = (r: SchemeRow) => (r.label ? q.parts.find((p) => p.label === r.label)!.marks : q.parts.length ? null : worth(q));
    for (const [k, r] of rows.entries()) {
      let marks = r.marks.length ? printed(r) : null;
      for (const s of rows.slice(k + 1)) { if (marks === null || !s.placed || s.marks.length) break; marks += printed(s) ?? 0; }   // (one mark for both)
      if (marks !== null && (r.marks.length > 1 || r.marks[0] !== marks)) problems.push(`${where}: ${r.label || "its row"} is worth ${r.marks.join(" and ")}, the paper prints ${marks}`);
    }
    return [{ part, q: q.q, regions: whole.get(`${i}`) ?? [], head: tables.get(own[0]!.page)?.head ?? null, rows }];
  });
  if (key.length !== choices.length) say(0, `the key has ${key.length} answers, the paper ${choices.length} multiple-choice questions`);
  return { key, written, problems };
}
