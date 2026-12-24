// Slots (docs/converter/3_structure.md, "Slots"): where the builder puts a question's number, its part labels and its
// marks; the printed ones are found here, claimed before anything else, and left out of the pieces' text.
//   slots(ctx, side, members, pieces) -> Slot[]: the side's number, labels and marks, each on its glyphs (members, the
//   pieces' membership: which piece a mark stands in)
// The number is the glyphs in the index's number box (a scheme's: its first row's number word); a label the glyphs in
// its index box, one printed for two rows ("(b)(i)" over row b.i) split into its parts' labels; marks are the index's
// marks reader's (index/marks.ts: the facts and the slots read them by one rule), a digit under SCRIPT_MAX of the
// body size being a script. A paper's mark goes to the part it marks: the piece it stands in when that part is marked,
// else the marked part above it (a part marked whole), else the first marked part under it with no mark of its own
// (a mark set on a parent's line); one in a stem goes to the next part when that prints none. A mark printed by steps
// ("2,2"), or one of several for one part, keeps its numbers (steps).

import { boxOf, centreAt, union, type Box } from "../core/geom.ts";
import { isSpace } from "../core/chars.ts";
import { marksColumn, paperMarks, schemeMarks, type MarkWord } from "../index/marks.ts";
import { isAlternative, questionColumn } from "../index/labels.ts";
import { indexOverrides, marksAt } from "../index/overrides.ts";
import { bodySize } from "../measures/document.ts";
import type { IxWord } from "../index/doc.ts";
import type { PieceSpec } from "../index/spec.ts";
import type { QuestionContext } from "../run/context.ts";
import type { PageModel } from "../pdf/page.ts";
import { textOf, wordsOf } from "../text/rows.ts";
import type { PageMembers } from "./regions.ts";

const SCRIPT_MAX = 0.8;      // of the body's size: a digit smaller is a script, never a mark (N5 2014 Q3's "A₂?")
const PAD = 0.5;                    // pt round an index box
const NUM = /^[A-Z]?(\p{Nd}{1,2})[.,:]?$/u;   // (old Higher Geography's "Question 6:", old AH Applied Mathematics' "A1.")
const SECTION_LETTER = /^[A-Z]$/;
const QUESTION = /^Question$/i, JOINED = /^Question(\p{Nd}{1,2})[.:]?$/iu;   // (a scheme's "Question 6" heading as its number,
                                    // AH History's; "Question79" joined, 2016)
const LEADS = /^(\p{Nd}{1,2})\.?(?=[(\p{L}])/u;   // a scheme's number printed joined to its label: "10(a).", "1A", a block's "5(b)"
const JOINED_FORM = "#";            // (the number shown as printed, with no stop of its own before the label)
const CODE = /^(\p{Nd})\.(\p{Nd}{2})$/u;   // a scheme's heading coding paper and question, the question's two digits: old Higher
                                    // Mathematics 2007-09's "1.06", at the left of its first line or (2009) at its right
const HEADING = 1.2;                // of the body's size: a heading is set larger (the codes at 14 and 17 pt; a value "1.09"
                                    // in a line, Higher Engineering Science 2021 Q9's, the body's)
export const LINE = 0.5;            // of the body's size: words whose middles are closer are on one line (a scheme row's first)
const TOKEN = /\((?:[a-z]|i{1,3}|iv|v|vi{1,3}|ix|x|[A-Z])\)/g;   // one part's label in a label printed for several

export interface Slot {
  kind: "num" | "label" | "marks";
  part: string | null;              // a label's part, a mark's (null: the question's, marked whole)
  page: number;
  box: Box;
  glyphs: number[];                 // glyph ids on the page, in reading order
  text: string;
  steps?: number[];
  form?: string;                    // a number's printed form (the site's slot form), where its text cannot say it
}

/** the printed glyphs whose centres lie in the box (grown by PAD), left to right */
function glyphsIn(pg: PageModel, box: ArrayLike<number>): number[] {
  const g = pg.glyphs, out: number[] = [];
  for (let k = 0; k < g.n; k++) {
    if (!isSpace(g.c[k]!) && centreAt(g.box, k, box, PAD)) out.push(k);
  }
  return out.sort((a, b) => g.box[4 * a]! - g.box[4 * b]! || a - b);
}

const text = (pg: PageModel, ids: readonly number[]) => ids.map((k) => pg.glyphs.c[k]).join("");

/** a printed label as its parts' labels: "(b)(i)" over row b.i is (b)'s and (b)(i)'s, each on its own glyphs */
function labelParts(pg: PageModel, ids: number[], part: string, key: string): [string, number[]][] {
  const t = text(pg, ids), keys = key.split("."), tokens = [...t.matchAll(TOKEN)];
  if (tokens.length === 1 && tokens[0]![0] === t.replace(/\s/g, "")) {   // (one level's label on a deeper part's row: the
    const own = part.split("."), at = own.lastIndexOf(t.replace(/[\s()]/g, ""));   //  level's, N5 CS 2016 Q19's "(iii)" on (iii)(A)'s)
    return [[at >= 0 && at < own.length - 1 ? own.slice(0, at + 1).join(".") : part, ids]];
  }
  if (tokens.length < 2 || tokens.length !== keys.length || tokens.map((m) => m[0]).join("") !== t.replace(/\s/g, "")) return [[part, ids]];
  return tokens.map((m, k) => [keys.slice(0, k + 1).join("."), ids.slice(m.index, m.index + m[0].length)]);
}

/** a scheme's number printed joined to the label after it ("10(a).", "1A"): its glyphs and the label's, or null */
function leading(pg: PageModel, ids: number[], q: number): [number[], number[]] | null {
  const m = LEADS.exec(text(pg, ids));
  return m && Number(m[1]) === q ? [ids.slice(0, m[0].length), ids.slice(m[0].length)] : null;
}

/** a number slot on its glyphs (one joined to its label shown as printed, with no stop of its own) */
const numSlot = (pg: PageModel, page: number, ids: number[], joined: boolean): Slot => ({ kind: "num", part: null, page, box: boxOf(pg.glyphs.box, ids), glyphs: ids,
  text: text(pg, ids), ...(joined && !text(pg, ids).endsWith(".") ? { form: JOINED_FORM } : {}) });

/** the pieces' printed labels; q, a scheme's: a number printed joined to a label is the question's number slot */
function labels(ctx: QuestionContext, doc: string, pieces: readonly PieceSpec[], q: number | null = null): Slot[] {
  const out: Slot[] = [], seen = new Set<string>();
  for (const p of pieces) for (const lab of p.labels) {
    const pg = ctx.page(doc, lab.page), boxed = glyphsIn(pg, lab.box), lead = q === null ? null : leading(pg, boxed, q);
    const own = lead ? lead[1] : boxed, stop = own.length > 1 && pg.glyphs.c[own.at(-1)!] === "." && pg.glyphs.c[own.at(-2)!] === ")";
    const ids = stop ? own.slice(0, -1) : own;      // (a stop after the label is the text's, drawn as printed: "10(a).", "21(b)(i).")
    if (lead && !seen.has(`${lab.page}:${lead[0][0]}`)) { seen.add(`${lab.page}:${lead[0][0]}`); out.push(numSlot(pg, lab.page, lead[0], true)); }
    if (!ids.length) continue;
    for (const [part, gs] of labelParts(pg, ids, lab.part, p.key)) {
      if (!gs.length || seen.has(`${lab.page}:${gs[0]}`)) continue;
      seen.add(`${lab.page}:${gs[0]}`);
      out.push({ kind: "label", part, page: lab.page, box: boxOf(pg.glyphs.box, gs), glyphs: gs, text: text(pg, gs) });
    }
  }
  return out;
}

const markSlot = (m: MarkWord, part: string | null): Slot =>
  ({ kind: "marks", part, page: m.page, box: [...m.word.box] as Box, glyphs: [...m.word.ids].filter((k) => k >= 0), text: m.word.text.trim() });

/** where each of a paper's marks belongs: by the piece it stands in (key: its piece's key, null outside any) and the
 *  parts the index marks */
function attribute(marks: Slot[], key: (s: Slot) => string | null, parts: readonly { label: string; marks: number | null }[], pieces: readonly PieceSpec[], body: number): void {
  const marked = parts.filter((p) => p.marks !== null).map((p) => p.label), own = new Set<string>(), later: Slot[] = [];
  if (parts.length && !marked.length) { for (const s of marks) s.part = "q"; return; }   // (a question with parts marked whole,
                                                    // its facts' "q": Higher Geography's "(a) …, and (b) …" printing one mark)
  const under = (label: string) => marked.find((m) => m.startsWith(label + ".") && !own.has(m));
  for (const s of marks) {
    const k = key(s);
    if (k === null || k === "stem") { later.push(s); continue; }
    const above = marked.filter((m) => k.startsWith(m + ".")).sort((x, y) => y.length - x.length)[0];
    if (!marked.length || marked.includes(k)) s.part = k;
    else if (above) s.part = above;
    else { s.part = k; later.push(s); continue; }   // (on a parent's line: the part under it it marks, below)
    own.add(s.part);
  }
  for (const s of later) {
    const k = key(s);
    if (k !== null && k !== "stem") { const kid = under(k); if (kid) { s.part = kid; own.add(kid); } continue; }
    s.part = null;
    if (!parts.length) continue;                      // (a question without parts: its own mark)
    const mid = (s.box[1] + s.box[3]) / 2, next = pieces.filter((p) => p.key !== "stem")
      .flatMap((p) => p.regions.filter((r) => r.page === s.page && 0 <= r.rect[1] - mid && r.rect[1] - mid <= body).map((r) => [r.rect[1] - mid, p.key] as const))
      .sort((x, y) => x[0] - y[0])[0]?.[1];         // (a stem's last line marking the part that starts under it)
    const part = next === undefined ? undefined : !marked.length || marked.includes(next) ? next : under(next);
    if (part && !own.has(part)) { s.part = part; own.add(part); }
  }
}

export function slots(ctx: QuestionContext, side: "paper" | "ms", members: Map<number, PageMembers>, pieces: readonly PieceSpec[]): Slot[] {
  const spec = ctx.spec(), out: Slot[] = [];
  if (side === "paper") {
    const doc = `${spec.paper}_paper`, pg = ctx.page(doc, spec.number.page), ids = glyphsIn(pg, spec.number.box);
    if (ids.length) out.push({ kind: "num", part: null, page: spec.number.page, box: boxOf(pg.glyphs.box, ids), glyphs: ids,
      text: wordsOf(pg, ids).map((w) => textOf(pg, w)).join(" ") });   // (its words a space apart: a heading's "Question 1", its
                                                    //  gap no space character)
    out.push(...labels(ctx, doc, spec.pieces));
    if (spec.type === "mcq") return out;              // (multiple choice prints no marks)
    const ix = ctx.ix(doc), column = ctx.docWork(doc, () => marksColumn(ix)), body = bodySize(ctx.measures(doc));
    for (const p of spec.pieces) for (const r of p.regions) ctx.ixPage(doc, r.page);   // (the document's work, read once)
    const [, sec, qn] = /_p(\d+)_q(\d+)$/.exec(spec.id)!, given = marksAt(indexOverrides(ctx.course), spec.paper, `${sec}_${qn}`);
    const words: MarkWord[] = [], seen = new Set<string>();   // (piece by piece, as the facts read them: parts may print
    for (const p of spec.pieces) {                            //  the same words, old 2017 Q4 (a)(ii)-(iv)'s "(B) … 2")
      const regions = p.regions.map((r) => ({ page: r.page, rect: [...r.rect] as [number, number, number, number] }));
      const own = paperMarks(ix, regions, column, false, undefined, given), whole = !spec.parts.length || (isAlternative(p.key) && !p.key.includes(".") && !own.length);
      const totals = whole ? paperMarks(ix, regions, column, true).filter((m) => regions.some((r) => r.page === m.page && m.word.box[1] <= r.rect[3])
        && !spec.partTotals?.some((t) => t.page === m.page && Math.abs(t.box[0] - m.word.box[0]) < 0.5 && Math.abs(t.box[1] - m.word.box[1]) < 0.5)) : [];
      for (const m of [...own, ...totals]) {   // (a question without parts, or an alternative marked whole, prints its total:
                                                    //  its own, never the next one's just under it, nor its part's, as the facts read it)
        const at = `${m.page}:${m.word.ids[0]}`;
        if (m.word.size >= SCRIPT_MAX * body && !seen.has(at)) { seen.add(at); words.push(m); }
      }
    }
    words.sort((a, b) => a.page - b.page || a.word.box[1] - b.word.box[1]);
    const marks = words.map((m) => markSlot(m, null));
    const pieceOf = (s: Slot) => { const k = members.get(s.page)?.glyph[s.glyphs[0]!] ?? -1; return k >= 0 ? pieces[k]!.key : null; };
    attribute(marks, pieceOf, spec.parts, spec.pieces, body);
    const per = new Map<string | null, number>();
    for (const s of marks) per.set(s.part, (per.get(s.part) ?? 0) + 1);
    for (const s of marks) if (s.text.includes(",") || per.get(s.part)! > 1) s.steps = s.text.replace(/[()]/g, "").split(",").map(Number);
    return [...out, ...marks];
  }
  const doc = `${spec.paper}_ms`, ix = ctx.ix(doc), [, sec, qn] = /_p(\d+)_q(\d+)$/.exec(spec.id)!, q = Number(qn), seen = new Set<string>(), parents: Slot[] = [];
  const body = bodySize(ctx.measures(doc)), same = LINE * body;   // (a number set lower than its row's first line: N5 2017's "1.")
  ctx.docWork(doc, () => ix.maxColumns());
  if (!spec.whole) for (const [i, p] of spec.msPieces.entries()) if (!p.key.startsWith("principle:")) for (const r of p.regions) {   // (the number on a row's first line of content, leftmost
    const mid = (w: { box: Box }) => (w.box[1] + w.box[3]) / 2;   // on it: a row's, and each page's reprint of it)
    const pg = ctx.ixPage(doc, r.page), column = questionColumn(pg);   // (a number stands under its header: a part with no number has its row's top word out in a column, AH 2024 Q1 (b)'s power's ½, Higher 2026 Q4 (b)(i)'s 4/5)
    const others = (w: IxWord) => { const at = members.get(r.page)?.glyph[w.ids[0]!] ?? -1; return at >= 0 && at !== i; };   // (the
                                                    //  row over it ending a point into its first line: old Higher Mathematics 2007 P2 Q2 (a)'s triangle's 2)
    const words = pg.words.filter((w) => w.text.trim() && !w.furn && mid(w) >= r.rect[1] - 1 && mid(w) <= r.rect[3] && w.box[0] >= r.rect[0] - 1 && !others(w));
    const lineAt = (top: number) => words.filter((w) => Math.abs(mid(w) - top) < same).sort((a, b) => a.box[0] - b.box[0]);
    // (its words: the number, "Question" and its number, section letter and number, or the heading coding paper and question)
    const numberOn = (line: IxWord[]): { line: IxWord[]; num: IxWord[]; form?: string } | null => {
      const w = line[0], t = w?.text.trim() ?? "", m = NUM.exec(t) ?? JOINED.exec(t);
      const lead = !m && (QUESTION.test(t) || SECTION_LETTER.test(t)) && line[1] ? NUM.exec(line[1].text.trim()) : null;
      if (w && Number((m ?? lead)?.[1]) === q && !(column && w.box[0] > column[1])) return { line, num: line.slice(0, lead ? 2 : 1) };
      const code = line.find((x) => { const c = CODE.exec(x.text.trim()); return !!c && c[1] === sec && Number(c[2]) === q && x.size >= HEADING * body; });
      return code ? { line, num: [code], form: `${sec}.##` } : null;   // (the site pads "##" to two digits)
    };
    // (on its first line, or its first at its left: what stands higher out to the right is none of its lines, a formula's
    //  limits or arrows, a mark set high, a header's second line, a direction over the table: AH Mathematics 2018 Q12, Higher
    //  Art and Design 2019 Q1)
    const left = (column ? column[0] : Math.min(...words.map((w) => w.box[0]))) + same;   // (a number stands at its header's
                                                    //  start or before it: Art and Design's "1." at 47 under a header at 62-108)
    const found = numberOn(lineAt(Math.min(...words.map(mid)))) ?? numberOn(lineAt(Math.min(...words.filter((w) => w.box[0] <= left).map(mid))));
    if (!found) continue;
    const { line, num, form } = found, w = num[0]!;
    const ids = num.flatMap((x) => [...x.ids]).filter((k) => k >= 0), at = `${r.page}:${ids[0]}`;
    const above = p.key.includes(".") ? p.key.split(".").slice(0, -1) : [];   // (its ancestors' letters reprinted after it, in
    above.forEach((label, i) => {                                             //  order: old schemes' "6 c iii", the parent
      const x = line[i + num.length], t = x?.text.trim().replace(/^\(|\)?\.?$/g, "");    //  as a label of its own, drawn "(c)")
      if (x && t === label && line.slice(num.length, i + num.length).every((y, j) => y.text.trim().replace(/^\(|\)?\.?$/g, "") === above[j]))
        parents.push({ kind: "label", part: above.slice(0, i + 1).join("."), page: r.page, box: [...x.box] as Box, glyphs: [...x.ids].filter((k) => k >= 0), text: x.text.trim() });
    });
    if (seen.has(at)) continue;
    seen.add(at);
    out.push({ kind: "num", part: null, page: r.page, box: num.reduce((b, x) => union(b, x.box), [...w.box] as Box), glyphs: ids, text: num.map((x) => x.text.trim()).join(" "), ...(form ? { form } : {}) });
  }
  const heads: Slot[] = [];                          // (a row's heading further down it, the question's number and then the
  for (const p of spec.msPieces) {                   //  row's own label opening a line at its left: a marking block's "22 (c)"
    if (p.key === "q" || p.key.includes(".")) continue;   //  under the restatement that opens its row, old Higher Mathematics
    for (const r of p.regions) {                           //  2010-12: number and label slots, as the row's first heading)
      const pg = ctx.ixPage(doc, r.page), column = questionColumn(pg), lines = new Map<number, IxWord[]>();
      for (const w of pg.words) if (w.text.trim() && !w.furn && w.box[1] >= r.rect[1] - 1 && w.box[3] <= r.rect[3] + 1 && w.box[0] >= r.rect[0] - 1) (lines.get(w.row) ?? lines.set(w.row, []).get(w.row)!).push(w);
      const mid = (w: IxWord) => (w.box[1] + w.box[3]) / 2, top = Math.min(...[...lines.values()].flat().map(mid));   // (never its first
      for (const ws of lines.values()) {                                                                             //  line: a page's reprint, above)
        const [n, l] = ws.sort((a, b) => a.box[0] - b.box[0]);
        if (!n || mid(n) - top < same || (column && n.box[0] > column[1])) continue;
        const pm = ctx.page(doc, r.page), ids = [...n.ids].filter((k) => k >= 0), joined = leading(pm, ids, q);
        if (joined && joined[1].length && text(pm, joined[1]) === `(${p.key})`) {   // (one word, "5(b)": old 2012 P2 Q5)
          if (!seen.has(`${r.page}:${ids[0]}`)) { seen.add(`${r.page}:${ids[0]}`); out.push(numSlot(pm, r.page, joined[0], true)); }
          heads.push({ kind: "label", part: p.key, page: r.page, box: boxOf(pm.glyphs.box, joined[1]), glyphs: joined[1], text: text(pm, joined[1]) });
          continue;
        }
        if (!l || Number(NUM.exec(n.text.trim())?.[1]) !== q || l.text.trim() !== `(${p.key})`) continue;
        if (!seen.has(`${r.page}:${ids[0]}`)) { seen.add(`${r.page}:${ids[0]}`); out.push({ kind: "num", part: null, page: r.page, box: [...n.box] as Box, glyphs: ids, text: n.text.trim() }); }
        heads.push({ kind: "label", part: p.key, page: r.page, box: [...l.box] as Box, glyphs: [...l.ids].filter((k) => k >= 0), text: l.text.trim() });
      }
    }
  }
  const labelled = labels(ctx, doc, spec.msPieces, q).filter((l) => l.kind !== "num" || (!seen.has(`${l.page}:${l.glyphs[0]}`) && (seen.add(`${l.page}:${l.glyphs[0]}`), true)));
  const taken = new Set(labelled.map((l) => `${l.page}:${l.glyphs[0]}`));
  out.push(...labelled, ...[...parents, ...heads].filter((l) => l.glyphs.length && !taken.has(`${l.page}:${l.glyphs[0]}`) && (taken.add(`${l.page}:${l.glyphs[0]}`), true)));
  if (spec.type === "mcq") return out;
  const tops = new Set(spec.parts.filter((pt) => !pt.label.includes(".")).map((pt) => pt.label));
  const restated = (m: MarkWord): string | null => {   // (a question's row restating its parts, each with its marks: old AH
    const mid = (m.word.box[1] + m.word.box[3]) / 2;  //  Mathematics 2013's "(a) |z + i| = 1   2": the line's first word)
    const first = ctx.ixPage(doc, m.page).words.filter((w) => w.text.trim() && Math.abs((w.box[1] + w.box[3]) / 2 - mid) < same && w.box[2] < m.word.box[0])
      .sort((a, b) => a.box[0] - b.box[0]).find((w) => !NUM.test(w.text.trim()));   // (after the question's number, on its first row)
    const label = first && /^\(?([a-z])\)$/.exec(first.text.trim())?.[1];
    return label && tops.has(label) ? label : null;
  };
  for (const p of spec.msPieces) for (const m of schemeMarks(ix, p.regions.map((r) => ({ page: r.page, rect: [...r.rect] as [number, number, number, number] }))))
    out.push(markSlot(m, (p.key === "q" || p.key === "stem") && spec.parts.length ? restated(m) ?? p.key : p.key));
  return out;
}
