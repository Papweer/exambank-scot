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

type Say = (page: number, what: string) => void;
interface Span { first: number; last: number; total: number }
interface Piece { page: number; y: number; q: ReadQuestion | null; label: string; source: ReadSource | null }

const MARGIN = 24;                  // pt: a region's left edge, and its right edge where the paper has no marks column
const NEAR = 8;                     // pt: a number this near the page's leftmost one stands in its column
const LABEL_NEAR = 12;              // pt: a part's label this near the first one's
const SUB_IN = 14;                  // pt: a sub-part's label is set in further than this
const LABELS = 50;                  // pt: parts' and sub-parts' labels stand this near their question's text
const SHIFT = 4;                    // pt: text this far left of a part's isn't its own
const OVER = 3;                     // pt: a part starts this far over its first line
const HEAD_X = 0.75, HEAD_Y = 0.1;  // of the page: the marks column's heading stands right of this, and above this
export const MARK = /^\d{1,2}$/;
const PASSAGE: ReadSource = { n: "case", part: null, regions: [] };

/** each paper's pages and total: from its cover (a first page may print the total again) to its end line, the next cover
 *  or the last page */
function covers(ix: IxDoc, papers: readonly PaperLayout[]): Span[] {
  const found: { page: number; total: number }[] = [];
  for (let page = 0; page < ix.pages; page++) {
    if (found.at(-1)?.page === page - 1) continue;
    const { cover } = papers[found.length] ?? papers.at(-1)!, line = contentLines(ix, page).find((l) => begins(l.all, cover));
    const total = line && /\d+/.exec(line.allText);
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
  const own = Array.from({ length: ix.pages }, (_, p) => {
    const pg = ix.page(p);
    return pg.words.find((w) => w.text === word && w.box[0] > pg.w * HEAD_X && w.box[1] < pg.h * HEAD_Y)?.box ?? null;
  });
  return own.map((b, page) => b ?? own.find((o, p) => o && (p - page) % 2 === 0) ?? own.find((o) => o) ?? null);
}

export function readPaper(ix: IxDoc, layout: Layout): { papers: ReadPaper[]; problems: string[] } {
  const spans = covers(ix, layout.papers), problems: string[] = [];
  if (spans.length !== layout.papers.length) {
    const words = [...new Set(layout.papers.map((d) => d.cover))].join('" or "');
    return { papers: [], problems: [`the paper has ${spans.length} covers with "${words}", the definition ${layout.papers.length} papers`] };
  }
  const papers = layout.papers.map((d, i) => readOne(ix, d, i + 1, spans[i]!, problems));
  for (const [i, { last }] of spans.entries()) {
    for (let page = last + 1; page < (spans[i + 1]?.first ?? ix.pages + 1) - 1; page++) if (ix.page(page).words.some((w) => !w.furn)) problems.push(`paper ${i + 1}, page ${page + 1}: a page after "${layout.papers[i]!.end}" isn't read`);
  }
  return { papers, problems };
}

const sum = (ns: readonly (number | null)[]) => ns.reduce<number>((s, n) => s + (n ?? 0), 0);
/** a question's marks: its parts' added up, or of alternatives the most one is worth */
export function worth(q: ReadQuestion): number {
  const tops = q.parts.filter((p) => !p.parent).map((t) => sum([t.marks, ...q.parts.filter((p) => p.parent === t.label).map((p) => p.marks)]));
  return (q.marks ?? 0) + (q.alternatives ? Math.max(0, ...tops) : sum(tops));
}

const wide = (ix: IxDoc, p: number): [number, number] => [MARGIN, ix.page(p).w - MARGIN];

function answerPages(ix: IxDoc, heading: string, { first, last }: Span): Region[] {
  const headed = (p: number) => ix.furnitureText(p).split("\n").some((l) => l.startsWith(heading.toUpperCase()));
  return Array.from({ length: last - first + 1 }, (_, i) => first + i).filter(headed).map((page) => {
    const [x0, x1] = wide(ix, page), pg = ix.page(page);
    return { page, rect: [x0, pg.top, x1, footOf(pg)] };
  });
}

/** where questions are printed: across to the marks column's right edge, or that of any word past it */
function areaOf(ix: IxDoc, heads: readonly (Box | null)[]): Area {
  const rights = new Map<number, number>();
  return {
    top: (p) => ix.page(p).top, foot: (p) => footOf(ix.page(p)),
    x: (p) => {
      const column = heads[p];
      if (!column) return wide(ix, p);
      if (!rights.has(p)) rights.set(p, Math.max(column[2] + 1, ...ix.page(p).words.filter((w) => !w.furn && strip(w.text)).map((w) => w.box[2] + 2)));
      return [MARGIN, rights.get(p)!];
    },
  };
}

/** gives the questions, their parts and their sources the regions between the pieces' starts; returns the passage's */
function cutPieces(ix: IxDoc, questions: readonly ReadQuestion[], pieces: readonly Piece[], last: number, area: Area): Region[] {
  const end = { page: last, y: Infinity }, sources = [...new Set(pieces.flatMap((p) => p.source ?? []))];
  const by = (owner: (p: Piece) => string | null, a: Area) => cut(ix, pieces.map((p) => ({ page: p.page, y: p.y, owner: owner(p) })), end, a);
  const whole = by((p) => (p.q ? `${p.q.q}` : null), area), each = by((p) => (p.q ? `${p.q.q} ${p.label}` : null), area);
  const held = by((p) => (p.source ? `${sources.indexOf(p.source)}` : null), { ...area, x: (p) => wide(ix, p) });
  for (const x of questions) {
    x.regions = whole.get(`${x.q}`) ?? []; x.stem = each.get(`${x.q} `) ?? [];
    for (const p of x.parts) p.regions = each.get(`${x.q} ${p.label}`) ?? [];
    for (const r of [...x.regions, ...x.stem, ...x.parts.flatMap((p) => p.regions)]) reach(ix, r);
  }
  for (const s of sources) if (s !== PASSAGE) s.regions = held.get(`${sources.indexOf(s)}`) ?? [];
  return held.get(`${sources.indexOf(PASSAGE)}`) ?? [];
}

/** the counts and marks against the definition's and the printed totals; share: what each question to choose is worth */
function check(d: PaperLayout, span: Span, questions: readonly ReadQuestion[], groups: readonly Group[], share: number | null, say: Say): void {
  for (const x of questions) if (!worth(x)) say(x.page, `question ${x.q} has no marks`);
  if (d.mcq && questions.length !== d.mcq) say(span.first, `${questions.length} multiple-choice questions, the definition has ${d.mcq}`);
  if (d.questions && questions.length !== d.questions) say(span.first, `${questions.length} questions, the definition has ${d.questions}`);
  for (const g of groups) {
    const got = sum(g.questions.map(worth));
    if (got !== g.marks) say(g.questions[0]?.page ?? span.first, `the questions of "${g.title}" are worth ${got}, its section prints ${g.marks}`);
  }
  if (share) {
    for (const x of questions) if (worth(x) !== share) say(x.page, `question ${x.q} is worth ${worth(x)}, the cover gives each ${share}`);
    return;
  }
  const all = groups.length ? sum([...new Map(groups.map((g) => [g.section, g.marks])).values()]) : sum(questions.map(worth));
  if (all !== span.total) say(span.first, `the questions are worth ${all}, the cover prints ${span.total}`);
}

function readOne(ix: IxDoc, d: PaperLayout, part: number, span: Span, problems: string[]): ReadPaper {
  const say: Say = (page, what) => problems.push(`paper ${part}, page ${page + 1}: ${what}`), quote = (l: TextLine) => `"${l.text.slice(0, 60)}"`;
  const heads = marksHeads(ix, d.marks), area = areaOf(ix, d.mcq ? [] : heads), answers = d.answers ? answerPages(ix, d.answers, span) : [];
  if (d.answers && !answers.length) say(span.first, `no page is headed "${d.answers}"`);
  const last = answers.length ? answers[0]!.page - 1 : span.last;
  const pages = Array.from({ length: last - span.first + 1 }, (_, i) => contentLines(ix, span.first + i));
  const numeral = like(d.question), size = d.question.split(" ").length, partLabels = d.parts.map(like);
  const numbered = (l: TextLine) => numeral.test(l.words.slice(0, size).map((w) => w.text).join(" ").replace(/:$/, ""));
  const lefts = pages.map((ls) => Math.min(...ls.filter(numbered).map((l) => l.x))), columns = lefts.filter(Number.isFinite);
  if (!columns.length) {
    say(span.first, `no line starts with a number like "${d.question}"`);
    return { part, layout: d, first: span.first, last, total: span.total, questions: [], groups: [], passage: [], answers };
  }
  const usual = median(columns);

  const questions: ReadQuestion[] = [], groups: Group[] = [], pieces: Piece[] = [];
  let q: ReadQuestion | null = null, label: ReadLabel | null = null;   // (the open question and its open part)
  let indent = 0, column = 0;       // (the open part's text's indent, its question's labels' column)
  let marked = false, or = null as TextLine | null;   // (a mark, and an "OR", since the last label)
  let leading = true, ahead: TextLine[] = [];   // (whether lines lead into the next label, and those that do)
  let source = null as ReadSource | null, waiting: ReadSource[] = [];
  let started = !d.passage_to && !d.sections, section = { n: 0, title: "", marks: 0, groups: 0 };
  if (d.passage_to) pieces.push({ page: span.first, y: area.top(span.first), q: null, label: "", source: PASSAGE });

  const open = (l: TextLine, over: number, x: Omit<Piece, "page" | "y">) => {
    const [x0, x1] = area.x(l.page), y = uncut(ix, l.page, x0, x1, inkTop(ix, ix.page(l.page), l.y, x0, x1) - over), before = pieces.at(-1);
    pieces.push({ page: l.page, y: before?.page === l.page ? Math.max(before.y, y) : y, ...x });
  };
  /** the lines led nowhere: they stay with the question above when they stand at its text's indent */
  const settle = () => {
    const loose = ahead.find((z) => !q || z.x < q.text - SHIFT);
    if (loose) say(loose.page, `${quote(loose)} leads into no question`);
  };
  const noOther = () => {
    if (or) say(or.page, `"OR" after question ${q!.q}'s ${label?.label ?? "text"} leads into no alternative`);
    or = null;
  };
  const heading = (l: TextLine) => {
    settle(); noOther();
    pieces.push({ page: l.page, y: Math.min(...l.all.map((w) => w.box[1])) - OVER, q: null, label: "", source: null });
    q = label = source = null; leading = true; ahead = []; marked = false;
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
      const lettered = d.either && of.alternatives, subs = top ? of.parts.length - of.parts.indexOf(top) : 0;   // (subs: the next sub-part's place)
      let name: string, parent: string | null = null;
      if (lettered && first && w.bold && w.text === d.either![tops.length]) name = w.text;
      else if (top && d.parts[1] && x > column + SUB_IN && w.text === nth(d.parts[1], subs)) {
        parent = top.label;
        name = `${parent}.${partLabels[1]!.exec(w.text)![1]}`;
      } else if (first && !lettered && w.text === nth(d.parts[0]!, tops.length + 1)) name = partLabels[0]!.exec(w.text)![1]!;
      else break;
      if (!tops.length) column = x;
      const one: ReadLabel = { label: name, parent, page: l.page, box: w.box, text: w.text, marks: null, regions: [] };
      of.parts.push(one); got.push(one);
    }
    return got;
  };
  /** the line's first two words, bare: "Sources A" -> "Source", "A" */
  const sourceOf = (l: TextLine) => [strip(l.words[0]!.text).replace(/s$/, ""), strip(l.words[1]?.text ?? "").replace(/[^\p{L}]/gu, "")] as const;
  /** a section's or group's heading, printed among the page's furniture or not */
  const divides = (l: TextLine, left: number): boolean => {
    const marks = /\s*\p{Pd}\s*(\d+)\s+marks\b/iu.exec(l.allText);
    const after = (sample: string, text: string) => text.split(" ").slice(sample.split(" ").length).join(" ").replace(/^\p{Pd}\s*/u, "");
    if (marks && begins(l.all, nth(d.sections!, section.n + 1))) {
      started = true;
      section = { n: section.n + 1, title: after(d.sections!, l.allText.slice(0, marks.index)), marks: Number(marks[1]), groups: 0 };
      return true;
    }
    if (!started || !d.groups || !l.all[0]!.bold || l.all[0]!.box[0] > left || !begins(l.all, nth(d.groups, section.groups + 1))) return false;
    section.groups++;
    groups.push({ section: section.n, sectionTitle: section.title, title: after(d.groups, l.allText), marks: section.marks, questions: [] });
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
    const previous: ReadQuestion | null = q;
    const taken = l.x < left ? begins(l.words, nth(d.question, questions.length + 1)) : 0;
    if (taken) {
      noOther();
      q = {
        q: questions.length + 1, page: l.page, number: l.words[0]!, marks: null, regions: [], stem: [], parts: [], sources: [],
        text: l.words[taken]?.box[0] ?? l.x, alternatives: false, group: groups.at(-1) ?? null,
      };
      questions.push(q); q.group?.questions.push(q);
    }
    if (q && d.either && l.text.includes(`either ${d.either.join(" or ")}`)) q.alternatives = true;
    const labels: ReadLabel[] = q && !d.mcq ? labelsAt(q, l, taken) : [];
    if (taken || labels.length) {
      const own = taken && previous ? ahead.find((z) => z.x < previous.text - SHIFT) : ahead[0], lead = waiting.length ? undefined : own;
      if (waiting.length) settle();
      open(lead ?? l, taken && !lead ? 0 : OVER, { q, label: taken ? "" : labels[0]!.label, source: null });
      for (const x of taken ? labels : labels.slice(1)) {
        if (lead) open(l, OVER, { q, label: x.label, source: null });
        else pieces.push({ ...pieces.at(-1)!, label: x.label });
      }
      for (const s of waiting) { s.part = labels[0]?.label ?? null; q!.sources.push(s); }
      if (or) q!.alternatives = true;
      label = labels.at(-1) ?? null; indent = l.words[taken + labels.length]?.box[0] ?? q!.text;
      waiting = []; source = null; leading = false; ahead = []; or = null; marked = false;
    } else if (d.sources && l.x < left && like(d.sources).test(sourceOf(l).join(" "))) {
      const n = sourceOf(l)[1];
      if (source?.n !== n) {
        settle();
        waiting.push(source = { n, part: null, regions: [] }); leading = false; ahead = [];
        open(l, OVER, { q: null, label: "", source });
      }
      continue;
    } else if (source) continue;
    else if (q && l.text === "OR") { or = l; leading = true; ahead = []; continue; }
    else if (marked && l.x < indent - SHIFT) leading = true;
    if (d.mcq) continue;
    if (!taken && !labels.length) {
      if (l.x < left && numbered(l)) say(l.page, `${quote(l)} isn't the next question, "${nth(d.question, questions.length + 1)}"`);
      else if (l.x < (q?.text ?? left) + LABELS && partLabels.some((p) => p.test(l.words[0]!.text))) say(l.page, `${quote(l)} isn't the next part of question ${q?.q ?? "none"}`);
    }
    if (leading) ahead.push(l);
    else if (q) {
      const mark = markOf(l), holder: { marks: number | null } = label ?? q;
      if (mark !== null) { holder.marks = (holder.marks ?? 0) + mark; marked = true; }
    }
  }
  settle(); noOther();
  if (waiting.length) say(last, `source ${waiting[0]!.n} has no question under it`);

  const passage = cutPieces(ix, questions, pieces, last, area), share = !d.groups && d.choose ? span.total / d.choose : null;
  if (d.mcq) for (const x of questions) x.marks = 1;
  else if (share) for (const x of questions) if (!worth(x)) x.marks = share;
  check(d, span, questions, groups, share, say);
  return { part, layout: d, first: pieces[0]?.page ?? span.first, last, total: span.total, questions, groups, passage, answers };
}
