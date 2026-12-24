// A question paper read by its layout definition (docs/converter/2_index.md, "The layout reader").
//   readPaper(ix, layout) -> { papers, problems }: each paper's questions, their parts, marks, regions and sources
// Numbers and labels are taken only in order, where the definition puts them. Anything else that looks like one, and
// marks that don't add up to a printed total, are problems, never guesses.

import type { Box } from "../core/geom.ts";
import { strip } from "../core/chars.ts";
import { median } from "../core/stats.ts";
import { inkTop, type IxDoc, type IxWord } from "../index/doc.ts";
import type { Region } from "../index/questions.ts";
import { reach } from "../index/regions.ts";
import { begins, contentLines, cut, footOf, uncut, type Area, type TextLine } from "./cut.ts";
import { like, nth, type Layout, type PaperLayout } from "./layout.ts";

export interface ReadLabel { label: string; parent: string | null; page: number; box: Box; text: string; marks: number | null; regions: Region[] }
export interface ReadSource { n: string; part: string | null; regions: Region[] }
export interface Group { section: number; sectionTitle: string; title: string; marks: number; questions: ReadQuestion[] }
export interface ReadQuestion {
  q: number; page: number; number: IxWord; marks: number | null; regions: Region[]; stem: Region[]; parts: ReadLabel[]; sources: ReadSource[];
  text: number;                     // its text's indent
  alternatives: boolean;            // one of its parts is answered
  group: Group | null;
}
export interface ReadPaper { part: number; layout: PaperLayout; first: number; last: number; total: number; questions: ReadQuestion[]; groups: Group[]; passage: Region[]; answers: Region[] }

interface Piece { page: number; y: number; q: ReadQuestion | null; label: string; source: ReadSource | null }

const MARGIN = 24;                  // pt: a region's left edge, and its right edge where the paper has no marks column
const NEAR = 8;                     // pt: a number this near the page's leftmost one stands in its column
const LABEL_NEAR = 12;              // pt: a part's label this near the first one's
const SUB_IN = 14;                  // pt: a sub-part's label is set in further than this
const LABELS = 50;                  // pt: parts' and sub-parts' labels stand this near their question's text
const SHIFT = 4;                    // pt: text this far left of a part's isn't its own
const OVER = 3;                     // pt: a part starts this far over its first line
const MARK = /^\d{1,2}$/;
const PASSAGE: ReadSource = { n: "case", part: null, regions: [] };

/** each paper's pages and total: from its cover (a first page may print the total again) to its end line, the next cover
 *  or the last page */
function covers(ix: IxDoc, papers: readonly PaperLayout[]): { first: number; last: number; total: number }[] {
  const found: { page: number; total: number }[] = [];
  for (let page = 0; page < ix.pages; page++) {
    if (found.at(-1)?.page === page - 1) continue;
    const { cover } = papers[found.length] ?? papers.at(-1)!, line = contentLines(ix, page).find((l) => begins(l.all, cover)), total = line && /\d+/.exec(line.allText);
    if (total) found.push({ page, total: Number(total[0]) });
  }
  return found.map((c, i) => {
    let last = c.page;
    const next = found[i + 1]?.page ?? ix.pages, { end } = papers[i] ?? papers.at(-1)!;
    while (last < next - 1 && !ix.furnitureText(last).includes(end.toUpperCase())) last++;
    return { first: c.page + 1, last, total: c.total };
  });
}

/** the marks column's heading on each page, or on a page without one, that of a page of its side */
function marksHeads(ix: IxDoc, word: string): (Box | null)[] {
  const own = Array.from({ length: ix.pages }, (_, p) => { const pg = ix.page(p); return pg.words.find((w) => w.text === word && w.box[0] > pg.w * 0.75 && w.box[1] < pg.h * 0.1)?.box ?? null; });
  return own.map((b, page) => b ?? own.find((o, p) => o && (p - page) % 2 === 0) ?? own.find((o) => o) ?? null);
}

export function readPaper(ix: IxDoc, layout: Layout): { papers: ReadPaper[]; problems: string[] } {
  const spans = covers(ix, layout.papers), problems: string[] = [];
  if (spans.length !== layout.papers.length) return { papers: [], problems: [`the paper has ${spans.length} covers with "${[...new Set(layout.papers.map((d) => d.cover))].join('" or "')}", the definition ${layout.papers.length} papers`] };
  return { papers: layout.papers.map((d, i) => readOne(ix, d, i + 1, spans[i]!, problems)), problems };
}

const sum = (ns: readonly (number | null)[]) => ns.reduce<number>((s, n) => s + (n ?? 0), 0);
/** a question's marks: its parts' added up, or of alternatives the most one is worth */
export function worth(q: ReadQuestion): number {
  const tops = q.parts.filter((p) => !p.parent).map((t) => sum([t.marks, ...q.parts.filter((p) => p.parent === t.label).map((p) => p.marks)]));
  return (q.marks ?? 0) + (q.alternatives ? Math.max(0, ...tops) : sum(tops));
}

function readOne(ix: IxDoc, d: PaperLayout, part: number, span: { first: number; last: number; total: number }, problems: string[]): ReadPaper {
  const say = (page: number, what: string) => problems.push(`paper ${part}, page ${page + 1}: ${what}`), quote = (l: TextLine) => `"${l.text.slice(0, 60)}"`;
  const heads = marksHeads(ix, d.marks), answers: Region[] = [];
  if (d.answers) for (let p = span.first; p <= span.last; p++) if (ix.furnitureText(p).split("\n").some((l) => l.startsWith(d.answers!.toUpperCase()))) answers.push({ page: p, rect: [MARGIN, ix.page(p).top, ix.page(p).w - MARGIN, footOf(ix.page(p))] });
  if (d.answers && !answers.length) say(span.first, `no page is headed "${d.answers}"`);
  const last = answers.length ? answers[0]!.page - 1 : span.last, wide = (p: number): [number, number] => [MARGIN, ix.page(p).w - MARGIN], rights = new Map<number, number>();
  const area: Area = {
    top: (p) => ix.page(p).top, foot: (p) => footOf(ix.page(p)),
    x: (p) => {
      const column = d.mcq ? null : heads[p];
      if (!column) return wide(p);
      if (!rights.has(p)) rights.set(p, Math.max(column[2] + 1, ...ix.page(p).words.filter((w) => !w.furn && strip(w.text)).map((w) => w.box[2] + 2)));
      return [MARGIN, rights.get(p)!];
    },
  };
  const pages = Array.from({ length: last - span.first + 1 }, (_, i) => contentLines(ix, span.first + i)), numeral = like(d.question), size = d.question.split(" ").length;
  const numbered = (l: TextLine) => numeral.test(l.words.slice(0, size).map((w) => w.text).join(" ").replace(/:$/, ""));
  const lefts = pages.map((ls) => Math.min(...ls.filter(numbered).map((l) => l.x))), usual = median(lefts.filter(Number.isFinite)), partLabels = d.parts.map(like);

  const questions: ReadQuestion[] = [], groups: Group[] = [], pieces: Piece[] = [];
  let q: ReadQuestion | null = null, label: ReadLabel | null = null, indent = 0, column = 0;   // (the open question, its open part, its text's
                                                    // indent, its labels' column)
  let marked = false, ahead: TextLine[] | null = [], or = null as TextLine | null;   // (a mark set since the last label; the lines
                                                    // leading into the next; an "OR" since the last label)
  let source = null as ReadSource | null, waiting: ReadSource[] = [], started = !d.passage_to && !d.sections;
  let section = 0, sectionTitle = "", sectionMarks = 0, letter = 0;
  if (d.passage_to) pieces.push({ page: span.first, y: area.top(span.first), q: null, label: "", source: PASSAGE });

  const open = (l: TextLine, over: number, x: Omit<Piece, "page" | "y">) => {
    const [x0, x1] = area.x(l.page), y = uncut(ix, l.page, x0, x1, inkTop(ix, ix.page(l.page), l.y, x0, x1) - over), before = pieces.at(-1);
    pieces.push({ page: l.page, y: before?.page === l.page ? Math.max(before.y, y) : y, ...x });
  };
  /** the lines led nowhere: they stay with the question above when they stand at its text's indent */
  const settle = () => { const loose = ahead?.find((z) => !q || z.x < q.text - SHIFT); if (loose) say(loose.page, `${quote(loose)} leads into no question`); };
  const noOther = () => { if (or) say(or.page, `"OR" after question ${q!.q}'s ${label?.label ?? "text"} leads into no alternative`); or = null; };
  const heading = (l: TextLine) => {
    settle(); noOther();
    pieces.push({ page: l.page, y: Math.min(...l.all.map((w) => w.box[1])) - OVER, q: null, label: "", source: null });
    q = label = source = null; ahead = []; marked = false;
  };
  const markOf = (l: TextLine): number | null => {
    const w = l.words.at(-1)!, c = heads[l.page];
    return c && MARK.test(w.text) && w.box[1] > c[1] && w.box[0] > c[0] - 2 && w.box[2] < c[2] + NEAR ? Number(w.text) : null;
  };
  /** the labels from the line's word at, each the next of its kind */
  const labelsAt = (of: ReadQuestion, l: TextLine, at: number): ReadLabel[] => {
    const got: ReadLabel[] = [];
    for (const w of l.words.slice(at)) {
      const x = w.box[0], tops = of.parts.filter((p) => !p.parent), top = tops.at(-1), first = !tops.length || x < column + LABEL_NEAR;
      let name: string, parent: string | null = null;
      if (d.either && of.alternatives && first && w.bold && w.text === d.either[tops.length]) name = w.text;
      else if (top && d.parts[1] && x > column + SUB_IN && w.text === nth(d.parts[1], of.parts.length - of.parts.indexOf(top))) { parent = top.label; name = `${parent}.${partLabels[1]!.exec(w.text)![1]}`; }
      else if (first && !(d.either && of.alternatives) && w.text === nth(d.parts[0]!, tops.length + 1)) name = partLabels[0]!.exec(w.text)![1]!;
      else break;
      if (!tops.length) column = x;
      const one: ReadLabel = { label: name, parent, page: l.page, box: w.box, text: w.text, marks: null, regions: [] };
      of.parts.push(one); got.push(one);
    }
    return got;
  };
  /** a section's or group's heading, printed among the page's furniture or not */
  const divides = (l: TextLine, left: number): boolean => {
    const marks = /\s*\p{Pd}\s*(\d+)\s+marks\b/iu.exec(l.allText), title = (sample: string, to?: number) => l.allText.split(" ").slice(sample.split(" ").length).join(" ").slice(0, to).replace(/^\p{Pd}\s*/u, "");
    if (marks && begins(l.all, nth(d.sections!, section + 1))) {
      section++; letter = 0; started = true; sectionMarks = Number(marks[1]);
      sectionTitle = title(d.sections!, marks.index - l.allText.length);
      return true;
    }
    if (!started || !d.groups || !l.all[0]!.bold || l.all[0]!.box[0] > left || !begins(l.all, nth(d.groups, letter + 1))) return false;
    letter++;
    groups.push({ section, sectionTitle, title: title(d.groups), marks: sectionMarks, questions: [] });
    return true;
  };

  for (const [i, lines] of pages.entries()) for (const l of lines) {
    const left = Math.min(lefts[i]!, usual + NEAR) + NEAR;
    if (d.sections && divides(l, left)) { heading(l); continue; }
    if (!l.words.length) continue;
    if (!started) {
      if (l.text === d.passage_to) { started = true; heading(l); ahead = [l]; }
      continue;
    }
    const previous: ReadQuestion | null = q, taken = l.x < left ? begins(l.words, nth(d.question, questions.length + 1)) : 0;
    if (taken) {
      noOther();
      q = { q: questions.length + 1, page: l.page, number: l.words[0]!, marks: null, regions: [], stem: [], parts: [], sources: [], text: l.words[taken]?.box[0] ?? l.x, alternatives: false, group: groups.at(-1) ?? null };
      questions.push(q); q.group?.questions.push(q);
    }
    if (q && d.either && l.text.includes(`either ${d.either.join(" or ")}`)) q.alternatives = true;
    const labels: ReadLabel[] = q && !d.mcq ? labelsAt(q, l, taken) : [];
    if (taken || labels.length) {
      const lead: TextLine | undefined = waiting.length ? undefined : taken && previous ? ahead?.find((z) => z.x < previous.text - SHIFT) : ahead?.[0];
      if (waiting.length) settle();
      open(lead ?? l, taken && !lead ? 0 : OVER, { q, label: taken ? "" : labels[0]!.label, source: null });
      for (const x of labels) if (taken || x !== labels[0]) { if (lead) open(l, OVER, { q, label: x.label, source: null }); else pieces.push({ ...pieces.at(-1)!, label: x.label }); }
      for (const s of waiting) { s.part = labels[0]?.label ?? null; q!.sources.push(s); }
      if (or) q!.alternatives = true;
      label = labels.at(-1) ?? null; indent = l.words[taken + labels.length]?.box[0] ?? q!.text;
      waiting = []; source = null; ahead = null; or = null; marked = false;
    } else if (d.sources && l.x < left && like(d.sources).test(`${strip(l.words[0]!.text).replace(/s$/, "")} ${strip(l.words[1]?.text ?? "").replace(/[^\p{L}]/gu, "")}`)) {
      const n = l.words[1]!.text.replace(/[^\p{L}]/gu, "");
      if (source?.n !== n) {
        settle();
        waiting.push(source = { n, part: null, regions: [] }); ahead = null;
        open(l, OVER, { q: null, label: "", source });
      }
      continue;
    } else if (source) continue;
    else if (q && l.text === "OR") { or = l; ahead = []; continue; }
    else if (marked && !ahead && l.x < indent - SHIFT) ahead = [];
    if (d.mcq) continue;
    if (!taken && !labels.length) {
      if (l.x < left && numbered(l)) say(l.page, `${quote(l)} isn't the next question, "${nth(d.question, questions.length + 1)}"`);
      else if (l.x < (q?.text ?? left) + LABELS && partLabels.some((p) => p.test(l.words[0]!.text))) say(l.page, `${quote(l)} isn't the next part of question ${q?.q ?? "none"}`);
    }
    if (ahead) ahead.push(l);
    else if (q) {
      const mark = markOf(l), holder: { marks: number | null } = label ?? q;
      if (mark !== null) { holder.marks = (holder.marks ?? 0) + mark; marked = true; }
    }
  }
  settle(); noOther();
  if (waiting.length) say(last, `source ${waiting[0]!.n} has no question under it`);

  const end = { page: last, y: Infinity }, by = (owner: (p: Piece) => string | null, a: Area) => cut(ix, pieces.map((p) => ({ page: p.page, y: p.y, owner: owner(p) })), end, a);
  const whole = by((p) => (p.q ? `${p.q.q}` : null), area), each = by((p) => (p.q ? `${p.q.q} ${p.label}` : null), area);
  const sources = [...new Set(pieces.flatMap((p) => p.source ?? []))], held = by((p) => (p.source ? `${sources.indexOf(p.source)}` : null), { ...area, x: wide });
  for (const x of questions) {
    x.regions = whole.get(`${x.q}`) ?? []; x.stem = each.get(`${x.q} `) ?? [];
    for (const p of x.parts) p.regions = each.get(`${x.q} ${p.label}`) ?? [];
    for (const r of [...x.regions, ...x.stem, ...x.parts.flatMap((p) => p.regions)]) reach(ix, r);
  }
  for (const s of sources) if (s !== PASSAGE) s.regions = held.get(`${sources.indexOf(s)}`) ?? [];
  const passage = held.get(`${sources.indexOf(PASSAGE)}`) ?? [];
  if (d.mcq) for (const x of questions) x.marks = 1;
  const share = !d.groups && d.choose ? span.total / d.choose : null;
  if (share) for (const x of questions) if (!worth(x)) x.marks = share;

  for (const x of questions) if (!worth(x)) say(x.page, `question ${x.q} has no marks`);
  if (d.mcq && questions.length !== d.mcq) say(span.first, `${questions.length} multiple-choice questions, the definition has ${d.mcq}`);
  if (d.questions && questions.length !== d.questions) say(span.first, `${questions.length} questions, the definition has ${d.questions}`);
  for (const g of groups) { const got = sum(g.questions.map(worth)); if (got !== g.marks) say(g.questions[0]?.page ?? span.first, `the questions of "${g.title}" are worth ${got}, its section prints ${g.marks}`); }
  if (share) for (const x of questions) if (worth(x) !== share) say(x.page, `question ${x.q} is worth ${worth(x)}, the cover gives each ${share}`);
  const all = groups.length ? sum([...new Map(groups.map((g) => [g.section, g.marks])).values()]) : sum(questions.map(worth));
  if (!share && all !== span.total) say(span.first, `the questions are worth ${all}, the cover prints ${span.total}`);
  return { part, layout: d, first: pieces[0]?.page ?? span.first, last, total: span.total, questions, groups, passage, answers };
}
