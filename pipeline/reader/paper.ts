// A question paper read by its layout definition (docs/converter/2_index.md, "The layout reader").
//   readPaper(ix, layout) -> { papers, problems }: each paper's questions, their parts, marks, regions, sections and
//     sources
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
export interface Group { title: string; questions: ReadQuestion[] }
export interface Section { n: number; title: string; marks: number; questions: ReadQuestion[]; groups: Group[] }
export interface ReadQuestion {
  q: number; page: number; number: IxWord; marks: number | null; regions: Region[]; stem: Region[]; parts: ReadLabel[]; sources: ReadSource[];
  text: number;                     // its text's indent
  alternatives: boolean;            // one of its parts is answered
  section: Section | null; group: Group | null;
  pages: number;                    // its share of the answer pages, a direction sending it there
}
export interface ReadPaper { part: number; layout: PaperLayout; first: number; last: number; total: number | null; questions: ReadQuestion[]; sections: Section[]; passage: Region[]; answers: Region[]; headings: TextLine[] }

type Say = (page: number, what: string) => void;
interface Span { cover: number; first: number; last: number; total: number | null }
interface Shared { source: ReadSource; from: number; to: number }   // (lines the questions from one number to another share)
interface Piece { page: number; y: number; q: ReadQuestion | null; label: string; source: ReadSource | null }

const MARGIN = 24;                  // pt: a region's left edge, and its right edge where the paper has no marks column
const NEAR = 8;                     // pt: a number this near the page's leftmost one stands in its column
const LABEL_NEAR = 12;              // pt: a part's label this near the first one's
const SUB_IN = 14;                  // pt: a sub-part's label is set in further than this
const LABELS = 50;                  // pt: parts' labels stand this near their question's text, and sub-parts' this near their part's label
const SHIFT = 4;                    // pt: text this far left of a part's isn't its own
const SET = 6;                      // pt: a sub-part's label is set in about this far from its part's text
const LEAD = 2;                     // pt: a line that leads into a part stands this near where its parent's text does
const OVER = 3;                     // pt: a part starts this far over its first line
const CENTRED = 0.15;               // of the page's width: a cover's total starts left of this, one over the questions right of it
const HEAD_X = 0.75, HEAD_Y = 0.1;  // of the page: the marks column's heading stands right of this, and above this
const WORD = /^\p{Ll}{2,}/u;        // (a line that leads into a part is prose: not N5 Biology 2018 Q1 (a)'s "1 Structure")
export const MARK = /^\d{1,2}$/;
const PASSAGE: ReadSource = { n: "case", part: null, regions: [] };

/** each paper's pages and total: from its cover, or the first page of questions where only that prints the total (Higher
 *  Physics 2019's Paper 2), to its end line, the next cover or the last page */
function covers(ix: IxDoc, papers: readonly PaperLayout[]): Span[] {
  const found: { page: number; first: number; total: number | null }[] = [];
  const ends = (page: number, i: number) => ix.furnitureText(page).includes((papers[i] ?? papers.at(-1)!).end.toUpperCase());
  let open = false;                 // (whether the last paper found has yet to end)
  for (let page = 0; page < ix.pages; page++) {
    const { cover, mcq } = papers[found.length] ?? papers.at(-1)!, line = contentLines(ix, page).find((l) => begins(l.all, cover)), before = found.at(-1);
    const digits = line && /\d+/.exec(line.all.slice(cover.split(" ").length).map((w) => w.text).join(" ")), total = digits ? Number(digits[0]) : null;
    const again = open && total === before!.total && (papers[found.length - 1] ?? papers.at(-1)!).cover === cover;
    if (line && !again && (total !== null || mcq)) { found.push({ page, first: line.all[0]!.box[0] > ix.page(page).w * CENTRED ? page : page + 1, total }); open = true; }
    if (open && ends(page, found.length - 1)) open = false;
  }
  return found.map((c, i) => {
    let last = c.page;
    const next = found[i + 1]?.page ?? ix.pages;
    while (last < next - 1 && !ends(last, i)) last++;
    if (!ends(last, i)) while (last > c.first && !ix.page(last).words.some((w) => !w.furn)) last--;   // (spare graph paper: AH Physics 2026)
    return { cover: c.page, first: c.first, last, total: c.total };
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

type Tops = (key: string) => { part: string; page: number; y: number }[];

export function readPaper(ix: IxDoc, layout: Layout, tops: Tops = () => []): { papers: ReadPaper[]; problems: string[] } {
  const spans = covers(ix, layout.papers), problems: string[] = [];
  if (spans.length !== layout.papers.length) {
    const words = [...new Set(layout.papers.map((d) => d.cover))].join('" or "');
    return { papers: [], problems: [`the paper has ${spans.length} covers with "${words}", the definition ${layout.papers.length} papers`] };
  }
  const papers = layout.papers.map((d, i) => readOne(ix, d, i + 1, spans[i]!, tops, problems));
  for (const [i, { last }] of spans.entries()) {
    for (let page = last + 1; page < (spans[i + 1]?.cover ?? ix.pages); page++) if (ix.page(page).words.some((w) => !w.furn) && !layout.papers[i]!.spare?.some((h) => headed(ix, page, h))) problems.push(`paper ${i + 1}, page ${page + 1}: a page after "${layout.papers[i]!.end}" isn't read`);
  }
  return { papers, problems };
}

export const sum = (ns: readonly (number | null)[]) => ns.reduce<number>((s, n) => s + (n ?? 0), 0);
const depthOf = (p: ReadLabel) => p.label.split(".").length;
/** the label's part under the part it's in, and so on up: a, a.i, a.i.A */
export function chain(parts: readonly ReadLabel[], label: ReadLabel | null | undefined): ReadLabel[] {
  return label ? [...chain(parts, parts.find((p) => p.label === label.parent)), label] : [];
}

/** a question's marks: its parts' added up, or of alternatives the most one is worth */
export function worth(q: ReadQuestion): number {
  const whole = (t: ReadLabel): number => sum([t.marks, ...q.parts.filter((p) => p.parent === t.label).map(whole)]);
  const tops = q.parts.filter((p) => !p.parent).map(whole);
  return (q.marks ?? 0) + (q.alternatives ? Math.max(0, ...tops) : sum(tops));
}

const wide = (ix: IxDoc, p: number): [number, number] => [MARGIN, ix.page(p).w - MARGIN];

/** whether a line of the page starts with the heading */
const headed = (ix: IxDoc, page: number, heading: string) => contentLines(ix, page).some((l) => l.allText.toUpperCase().startsWith(heading.toUpperCase()));

function answerPages(ix: IxDoc, heading: string, { first, last }: Span): Region[] {
  return Array.from({ length: last - first + 1 }, (_, i) => first + i).filter((p) => headed(ix, p, heading)).map((page) => {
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
function check(d: PaperLayout, span: Span, questions: readonly ReadQuestion[], sections: readonly Section[], share: number | null, say: Say): void {
  const unseen = d.mcq ? d.missing?.length ?? 0 : 0;   // (each worth 1 of the cover's total)
  for (const x of questions) if (!worth(x) !== !!d.cut?.includes(x.q)) say(x.page, `question ${x.q} is worth ${worth(x)}`);
  if (d.mcq && questions.length + unseen !== d.mcq) say(span.first, `${questions.length} multiple-choice questions, the definition has ${d.mcq - unseen}`);
  if (d.questions && questions.length !== d.questions) say(span.first, `${questions.length} questions, the definition has ${d.questions}`);
  for (const s of sections) for (const { title, questions: of } of s.groups.length ? s.groups : [s]) {
    const got = sum(of.map(worth));
    if (got !== s.marks) say(of[0]?.page ?? span.first, `the questions of "${title}" are worth ${got}, its section prints ${s.marks}`);
  }
  if (share) {
    for (const x of questions) if (worth(x) !== share) say(x.page, `question ${x.q} is worth ${worth(x)}, the cover gives each ${share}`);
    return;
  }
  const all = sum(sections.length ? sections.map((s) => s.marks) : questions.map(worth));
  if (span.total !== null && (d.cut ? all >= span.total : all + unseen !== span.total)) say(span.first, `the questions are worth ${all}, the cover prints ${span.total}`);
}

function readOne(ix: IxDoc, d: PaperLayout, part: number, span: Span, tops: Tops, problems: string[]): ReadPaper {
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
    return { part, layout: d, first: span.first, last, total: span.total, questions: [], sections: [], passage: [], answers, headings: [] };
  }
  const usual = median(columns);

  const questions: ReadQuestion[] = [], sections: Section[] = [], pieces: Piece[] = [], headings: TextLine[] = [], shared: Shared[] = [], intros: { source: ReadSource; section: Section | null }[] = [];
  const naming = (words: string, before = "") => new RegExp(`${before}${words.replace(/\d+/g, "(\\d+)")}\\b`);
  const sharing = d.shared ? naming(d.shared, "^") : null, sending = d.answers_to ? naming(d.answers_to) : null;
  const sendings: { from: number; to: number }[] = [];
  let sent = null as { from: number; to: number } | null;   // (the questions a direction above sends to the answer pages)
  let q: ReadQuestion | null = null, label: ReadLabel | null = null;   // (the open question and its open part)
  let indent = 0, column = 0;       // (the open part's text's indent, its question's labels' column)
  const texts: number[] = [];       // (where each depth's text last stood)
  let marked = false, or = null as TextLine | null;   // (a mark, and an "OR", since the last label)
  let leading = true, ahead: TextLine[] = [];   // (whether lines lead into the next label, and those that do)
  let source = null as ReadSource | null, waiting: ReadSource[] = [];
  let started = !d.passage_to && !d.sections;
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
    settle(); noOther(); headings.push(l);
    pieces.push({ page: l.page, y: Math.min(...l.all.map((w) => w.box[1])) - OVER, q: null, label: "", source: null });
    q = label = source = sent = null; leading = true; ahead = []; marked = false;
  };
  const markOf = (l: TextLine): number | null => {
    const w = l.words.at(-1)!, c = heads[l.page];
    const alone = l.words.length === 1 || l.words.some((o) => !/^\d+$/.test(o.text));   // (a graph's scale isn't marks)
    return c && alone && MARK.test(w.text) && w.box[1] > c[1] && w.box[0] > c[0] - 2 && w.box[2] < c[2] + NEAR ? Number(w.text) : null;
  };
  /** the labels from the line's word at, each the next of its kind */
  const labelsAt = (of: ReadQuestion, l: TextLine, at: number): ReadLabel[] => {
    const got: ReadLabel[] = [];
    for (const w of l.words.slice(at)) {
      const x = w.box[0], tops = of.parts.filter((p) => !p.parent), first = tops.length ? x < column + LABEL_NEAR : x < of.text + LABELS;
      const next = (depth: number, parent: string | null) => w.text === nth(d.parts[depth]!, of.parts.filter((p) => p.parent === parent).length + 1);
      if (at && !got.length && d.either && w.bold && w.text === d.either[0]) of.alternatives = true;
      const lettered = d.either && of.alternatives, above = x > column + SUB_IN ? chain(of.parts, of.parts.at(-1)).filter((p) => x < p.box[0] + LABELS) : [];
      const parent = above.findLast((p) => depthOf(p) < d.parts.length && next(depthOf(p), p.label))?.label ?? null;
      let name: string;
      if (lettered && first && w.text === d.either![tops.length]) name = w.text;
      else if (parent) name = `${parent}.${partLabels[parent.split(".").length]!.exec(w.text)![1]}`;
      else if (first && !lettered && next(0, null)) name = partLabels[0]!.exec(w.text)![1]!;
      else break;
      if (!tops.length) column = x;
      const one: ReadLabel = { label: name, parent, page: l.page, box: w.box, text: w.text, marks: null, regions: [] };
      of.parts.push(one); got.push(one);
    }
    return got;
  };
  /** whether the line starts with a label like the next few of its kind, where such labels stand */
  const strays = (of: ReadQuestion | null, l: TextLine): boolean => d.parts.some((sample, i) => {
    if (i > 0 && !chain(of?.parts ?? [], of?.parts.at(-1))[i - 1]) return false;
    const after = of ? chain(of.parts, of.parts.at(-1))[i - 1]?.label ?? null : null, n = of?.parts.filter((p) => p.parent === after).length ?? 0;
    const inside = !!of?.parts.length && l.x > column + SUB_IN;
    return inside === i > 0 && !(i === 0 && of?.alternatives) && Array.from({ length: n + 3 }, (_, k) => nth(sample, k + 1)).includes(l.words[0]!.text);
  });
  /** the line's first two words, bare: "Sources A" -> "Source", "A" */
  const sourceOf = (l: TextLine) => [strip(l.words[0]!.text).replace(/s$/, ""), strip(l.words[1]?.text ?? "").replace(/[^\p{L}]/gu, "")] as const;
  /** a section's or group's heading, printed among the page's furniture or not */
  const divides = (l: TextLine, left: number): boolean => {
    const marks = /\s*\p{Pd}\s*(\d+)\s+marks\b/iu.exec(l.allText);
    const titled = (label: string, text: string) => text.split(" ").slice(label.split(" ").length).filter((w) => w !== d.marks).join(" ").replace(/^\p{Pd}\s*/u, "") || label;
    const section = sections.at(-1), n = [1, 2].map((k) => (section?.n ?? 0) + k).find((k) => begins(l.all, nth(d.sections!, k)));   // (N5
                                    // Environmental Science 2021 has no Section 2)
    if (marks && n) {
      started = true;
      sections.push({ n, title: titled(nth(d.sections!, n), l.allText.slice(0, marks.index)), marks: Number(marks[1]), questions: [], groups: [] });
      return true;
    }
    const label = nth(d.groups ?? d.sections!, (section?.groups.length ?? 0) + 1);
    if (!started || !d.groups || !l.all[0]!.bold || l.all[0]!.box[0] > left || !begins(l.all, label)) return false;
    section!.groups.push({ title: titled(label, l.allText), questions: [] });
    return true;
  };

  for (const [i, lines] of pages.entries()) for (const l of lines) {
    if (!q && d.spare?.some((h) => headed(ix, l.page, h))) break;
    const left = Math.min(lefts[i]!, usual + NEAR) + NEAR;
    if (d.sections && divides(l, left)) { heading(l); continue; }
    const names = sending?.exec(l.allText);
    if (names) { sent = { from: Number(names[1]), to: Number(names[2]) }; sendings.push(sent); }
    if (!l.words.length || names) continue;
    if (!started) {
      if (l.text === d.passage_to) { started = true; heading(l); ahead = [l]; }
      continue;
    }
    const previous: ReadQuestion | null = q;
    let n = (questions.at(-1)?.q ?? 0) + 1;
    while (d.missing?.includes(n)) n++;
    const numeral = nth(d.question, n), unstopped = l.words[0]!.bold && `${l.words[0]!.text}.` === numeral;   // (Higher Environmental Science 2024's "10")
    const taken = l.x < left ? begins(l.words, numeral) || Number(unstopped) : 0;
    if (taken) {
      noOther();
      q = {
        q: n, page: l.page, number: l.words[0]!, marks: null, regions: [], stem: [], parts: [], sources: [],
        text: l.words[taken]?.box[0] ?? l.x, alternatives: false, section: sections.at(-1) ?? null, group: sections.at(-1)?.groups.at(-1) ?? null, pages: 0,
      };
      questions.push(q); q.section?.questions.push(q); q.group?.questions.push(q);
    }
    if (q && d.either && l.text.includes(`either ${d.either.join(" or ")}`)) q.alternatives = true;
    const labels: ReadLabel[] = q && !d.mcq ? labelsAt(q, l, taken) : [];
    if (taken || labels.length) {
      const put = tops(`${part}_${q!.q}`).find((t) => t.page === l.page && t.part === labels[0]?.label);
      if (taken && !previous && ahead.length && ahead[0]!.page < l.page) {   // (Higher Environmental Science's Paper 1)
        const intro: ReadSource = { ...PASSAGE };
        intros.push({ source: intro, section: q!.section });
        open(ahead[0]!, OVER, { q: null, label: "", source: intro });
        ahead = ahead.filter((z) => z.page === l.page);
      }
      const depth = taken ? 0 : depthOf(labels[0]!), over = depth > 1 && texts[depth - 1] || (labels[0]?.box[0] ?? 0) - (depth > 1 ? SET : 0);   // (where its parent's text stands)
      const own = ahead.find((z) => (!taken ? Math.abs(z.x - over) < LEAD && z.words.some((w) => WORD.test(w.text)) : !previous || z.x < left)), lead = waiting.length ? undefined : own;
      if (waiting.length) settle();
      if (put && !taken) pieces.push({ page: put.page, y: put.y, q, label: put.part, source: null });
      else open(lead ?? l, taken && !lead ? 0 : OVER, { q, label: taken ? "" : labels[0]!.label, source: null });
      for (const x of taken ? labels : labels.slice(1)) {
        if (lead) open(l, OVER, { q, label: x.label, source: null });
        else pieces.push({ ...pieces.at(-1)!, label: x.label });
      }
      for (const s of waiting) { s.part = labels[0]?.label ?? null; q!.sources.push(s); }
      if (or) q!.alternatives = true;
      label = labels.at(-1) ?? null; sent = null;
      const said = l.words[taken + labels.length]?.box[0];
      indent = said ?? q!.text;
      if (label && said) texts[depthOf(label)] = said;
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
    else if (sent || (d.mcq && sharing?.test(l.text))) {
      const [from, to] = sent ? [sent.from, sent.to] : sharing!.exec(l.text)!.slice(1).map(Number) as [number, number];
      shared.push({ source: source = { n: "", part: null, regions: [] }, from, to });
      open(l, OVER, { q: null, label: "", source });
      continue;
    }
    else if (q && l.text === "OR" && (q.parts.length || d.either)) { or = l; leading = true; ahead = []; continue; }
    else if (marked && l.x < indent - SHIFT) leading = true;
    if (d.mcq) continue;
    if (!taken && !labels.length) {
      if (l.x < left && numbered(l)) say(l.page, `${quote(l)} isn't the next question, "${numeral}"`);
      else if (l.x < (q?.text ?? left) + LABELS && strays(q, l)) say(l.page, `${quote(l)} isn't the next part of question ${q?.q ?? "none"}`);
    }
    if (leading) ahead.push(l);
    else if (q) {
      const mark = markOf(l), holder: { marks: number | null } = label ?? q;
      if (mark !== null) { holder.marks = (holder.marks ?? 0) + mark; marked = true; }
    }
  }
  settle(); noOther();
  if (waiting.length) say(last, `source ${waiting[0]!.n} has no question under it`);

  const passage = cutPieces(ix, questions, pieces, last, area), share = !d.groups && d.choose && span.total ? span.total / d.choose : null;
  const under = (top: readonly Region[], own: readonly Region[]): Region[] => {   // (joined where they touch)
    const a = top.at(-1), b = own[0];
    if (!a || !b || a.page !== b.page || Math.abs(a.rect[3] - b.rect[1]) >= 1) return [...top, ...own];
    return [...top.slice(0, -1), { page: b.page, rect: [b.rect[0], a.rect[1], b.rect[2], b.rect[3]] }, ...own.slice(1)];
  };
  for (const { source, from, to } of shared) for (const x of questions) if (from <= x.q && x.q <= to) { x.regions = under(source.regions, x.regions); x.stem = under(source.regions, x.stem); }
  for (const { source, section } of intros) for (const x of questions) if (x.section === section) x.sources.unshift(source);
  for (const { from, to } of sendings) for (const x of questions) if (from <= x.q && x.q <= to) x.pages = Math.ceil(answers.length / (to - from + 1));
  if (d.answers_to && !sendings.length) say(span.first, `no line says "${d.answers_to}"`);
  if (d.mcq) for (const x of questions) x.marks = 1;
  else if (share) for (const x of questions) if (!worth(x)) x.marks = share;
  check(d, span, questions, sections, share, say);
  return { part, layout: d, first: pieces[0]?.page ?? span.first, last, total: span.total, questions, sections, passage, answers, headings };
}
