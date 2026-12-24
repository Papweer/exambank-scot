// A paper's acknowledgements (docs/converter/2_index.md, "Credits"): its "Acknowledgement of
// copyright" page, on the question paper and on the supplementary sheets (the photographs, logos and designs of others
// it prints), carried to the questions and sheets they name.
//   readCredits(paper, supp, questions, parts, overrides, cut, sheets) -> { credits: {question id: Credit[]}, sheets:
//     {sheet n: Credit[]}, problems }
// A line opening with a reference starts an entry. A reference is read by one grammar (reference()): its paper,
// section and part, then a question, material named by its question's number (Geography's "Diagram 10B"), material of
// its own label ("Section 3 Part A Source A", "Section 2 Text A", "Case Study", "Exhibit 3") or a supplementary sheet;
// then the parts it names, a picture's place ("(Top image)") and a label before a separator. A question's number names
// it; material names the questions holding it (a source by its letter, a case study's exhibits the section's questions
// holding the case study, else the section's one question), or in a supplementary booklet, the sheet it is on. A label
// the reference column wraps ("(Bottom left" / "image)", before the tab the credit stands after) is its line's credit's.
// A credit's lines are one where a line wrapped (the next line's first word would not have fitted on it, or it ends
// in a word broken at its hyphen, or inside a quotation it opened); any other line ends its credit, so the photographs
// listed one a line under "Question 17" are a credit each, and so is a line after the setter's note, or opening with a
// label of its own where the entry's first did ("Pay icon: …"). The setter's note ("SQA has made every effort to trace
// the owners … Please contact …") is known by its first sentence wherever it falls on a line, and left out to the end
// of its address (or of its last sentence, where none follows). Every line is placed or a problem: a line following no
// reference, a reference missing its number, an entry crediting nothing, one naming no question or sheet. On a
// supplementary booklet, the lines no reference names are the booklet's own, each of its sheets'.
// credit_overrides.json moves a credit the paper numbers wrongly to its question, each with its why: {paper: {"Q14
// (a)": {to: "Q13", why}}}, or places one the paper prints without its number ({"Section 1 Question": {to: "Q2", why}});
// one that moves no credit is a problem. One to its own question confirms it, where the picture check cannot see the art
// (line art; vector art read as outlines). One with prints in place of to gives material to the questions whose
// passage prints those words ({"Article": {prints: "Random acts of kindness", why}}).
//   creditOverrides(course) -> CreditOverrides (a missing why is an error)

import path from "node:path";
import { isSpace } from "../core/chars.ts";
import { escaped, vocabulary } from "../core/vocabulary.ts";
import type { Course } from "../core/course.ts";
import { Code, PipelineError } from "../core/errors.ts";
import { readJsonOr } from "../core/json.ts";
import type { Box } from "../core/geom.ts";
import type { DocModel, PageModel } from "../pdf/page.ts";
import { DrawKind, Item } from "../pdf/paths.ts";
import { Picture } from "../pdf/trace.ts";
import type { QuestionParts } from "./parts.ts";
import type { Question, Region } from "./questions.ts";
import { paintText, refs, SPACES, type Sheet } from "./supplements.ts";

export interface Credit { text: string; parts?: string[]; what?: string }
export type CreditOverrides = Record<string, Record<string, { to?: string; prints?: string; why: string }>>;

const TO = /^(?:Paper (\d) )?Q(\d+)\s*(.*)$/s;      // an override's question: "Q13", "Q3 (b) (iii)", "Paper 2 Q1" (where each paper numbers afresh)
export function creditOverrides(course: Course): CreditOverrides {
  const ov = readJsonOr<CreditOverrides>(path.join(course.dir, "credit_overrides.json"), {});
  for (const [paper, moves] of Object.entries(ov)) {
    for (const [said, m] of Object.entries(moves)) {
      if (!(m?.prints?.trim() ? m.to === undefined : TO.test(m?.to ?? "")) || !m.why?.trim()) throw new PipelineError(Code.BAD_INPUT, `credit_overrides.json: ${paper} '${said}': {to: "[Paper <p>] Q<n> …" | prints, why} wanted`);
    }
  }
  return ov;
}

const ACK = /acknowledge?ment/i;
const HEADING = /^acknowledge?ments?(ofcopyright)?:?$/i;      // (matched without spaces)
const FURNITURE = new RegExp(`^(\\*X\\d+\\*|\\[?BLANK PAGE\\]?|DO NOT WRITE ON THIS PAGE|${escaped(vocabulary().stamp.start)}.*|page\\s+\\S+|\\[[A-Z]\\d+\\/\\d+\\/\\d+\\]|\\[(Turn over|END OF .*)\\]?)$`, "i");   // (the copy's stamp the vocabulary's)
const NOTE = /(?:SQA|Qualifications Scotland)\s+has\s+made\s+every\s+effort|We\s+(?:will\s+be|are)\s+happy\s+to\s+(?:discuss|incorporate)/i;   // the
                                                  // setter's note, by its first sentence, wherever it falls on a line
const ADDRESS = /(\.uk|\.scot)\.?$/;               // (its end, the address to write to)
const NOTE_LAST = /acknowledge?ments?\.$/i;        // (or its last sentence, where no address follows: Higher Geography 2021)
const CONTACT = /^please\s+contact\b/i;
const URL = /^(?:https?:\/\/|www\.)/;
const STOCK = /\/\s*(shutterstock|pexels|pixabay)(\.com)?$/i;      // (a stock picture's credit ends there)
const CONTROL = /[\x00-\x08\x0b-\x1f]/g;                           // (a stray \x07 before a line: AH GC 2022)
const HYPHENS = /[‐‑]/g;                                // (an address's hyphens set unbreakable: H GC 2023)
const PICTURE = /shutterstock|image|photo|picture|logo|pexels|pixabay/i;   // (a credit for a picture)
const TITLED = /“[^”]*”|‘(?:[^’]|’(?=\p{L}))*’/gu;   // (a work's title in its credit, quoted: ’ before a letter its apostrophe)
export const GAP = 20;              // pt: text further right than this on a line is another column (the credit beside its reference)
const SAME_LINE = 3;                // pt: pieces whose middles lie this close are one line
const COLUMN = 2;                   // pt: a line starting this near its entry's reference starts in the reference column

// A reference, read by one grammar: locators (paper, section, part), then what it names, in any order: a question
// ("Question 9B", "Q4B", "Question 10.A", "Question 17b"), material named by its question's number (Geography's
// "Diagram Q5", "Diagram 10B", "Table Question 6"), material of its own label ("Source A", "Document 2", "Exhibit 3",
// "Text A", "Passage 1", a "Case Study", an "Article"), or a supplementary sheet ("Supplementary sheet 2", "… for use with question 2"); then the
// parts it names ("(b) and (c)"), a picture's place ("(Top image)"), and a label before a separator ("Backpack A –").
const TOKEN = {
  paper: /paper\s+(\d)(?!\w)/iy,
  section: /section\s+(\d{1,2}|one|two|three|four|five|[A-H])(?!\w)/iy,
  part: /part\s+([A-H])(?!\w)/iy,
  bare: /(?:paper|section|part)\s+(?=(?:paper|section|part)\s)|(?:images?|photo(?:graph)?s?|pictures?)\s+(?:in|for|on)\s+(?=(?:text|passage|source)\s+\w)|reading\s*,?\s*(?=text\s)|[a-z]+\s*[–—-]\s*(?=questions?\s+[a-h]?\d)/iy,   // (one printed
                                                  // without its number before another, read past: Higher English's "Section Part C Text 1"; so is a
                                                  // picture's place in its material, N5 French's "Image in Text 1", the paper's name, its 2015 "Reading, Text 1", and the subject before a section-lettered question, old AH Statistics 2015's "Statistics – Question A6")
  sheet: /supplementary\s+sheets?(?:\s+(\d{1,2}[a-z]?)(?!\w))?(?:\s+for\s+use\s+with\s+questions?\s+(\d{1,2})(?!\d))?/iy,
  question: /(?:questions?|q)\s*(?:([A-H])(\d{1,2})|(\d{1,2})(?:\.([A-Z])|([A-Za-z]))?)(?!\w)/iy,
  named: /(?:diagram|figure|fig\.?|table|map|graph|reference\s+photograph|photograph)\s*(?:(?:q\s*)?(\d{1,2})([A-Z])?(?!\w)|(?=questions?\s*\d))/iy,
  material: /(case\s+study|source|document|exhibit|text|passage|article|graphic|image|insert|stimulus)(?!\w)(?:\s+(\d{1,2}|[A-Z])(?!\w))?/iy,
};
const OPENS = /^(?:case\s+study|source|document|exhibit|text|passage|article|stimulus)$/i;   // (material that can open a line: the rest only after a locator)
const BETWEEN = /[ ,]*(?:and\s+)?/y;   // (never across a tab: the column the credit stands in)
const SEP_NEXT = /\s*(?:[–—:]|-\s|\t|$)/y;         // (material named without a label: a separator follows it)
const KEYWORD = /^(?:questions?|section|part|paper)\b/i;   // (one left unread: a reference missing its number)
const SECTIONS: Record<string, number> = { one: 1, two: 2, three: 3, four: 4, five: 5 };
const LEAD = /^(?:\s*(?:\([a-z]{1,4}\)|and\b|to\b|,))*/;   // the parts a reference names
const PLACE = /^\s*\([^()]{1,60}\)/;               // a picture's place, "(Top image)"
const SEP = /^(.*?)\s*(?:\t|(?:^|\s)[–—-]\s|[–—]\s?|:\s|\s-$)\s*(.*)$/;   // between a reference and its credit
const LABEL = /^[^\s:]+(?:\s+[^\s:]+){0,4}:\s/;   // a credit's own label, "Pay icon: …": where an entry's credit opens with one, each line opening with one is a credit

export interface Ref {
  paper?: number; section?: number; part?: string;   // locators
  q?: number; letter?: string; qText?: string;       // a question, and the letter after its number
  sheet?: string | null; sheetQ?: boolean;           // a supplementary sheet (null: unnumbered); one "for use with" a question
  material?: { kind: string; label?: string; text: string };
  broken?: string; end: number;                     // (broken: the word left without its number)
}

/** the reference a line opens with, or null where it opens with none */
export function reference(t: string): Ref | null {
  const r: Ref = { end: 0 };
  let i = 0, any = false, namedAt = -1;
  const at = (re: RegExp) => { re.lastIndex = i; const m = re.exec(t); if (m) i = re.lastIndex; return m; };
  for (;;) {
    const was = i;
    if (any) at(BETWEEN);
    const from = i;
    let m: RegExpExecArray | null;
    if ((m = at(TOKEN.paper))) r.paper = Number(m[1]);
    else if ((m = at(TOKEN.section))) { const k = m[1]!.toLowerCase(); r.section = SECTIONS[k] ?? (/^\d/.test(k) ? Number(k) : k.charCodeAt(0) - 96); }
    else if ((m = at(TOKEN.part))) r.part = m[1]!.toUpperCase();
    else if (at(TOKEN.bare)) continue;
    else if ((m = at(TOKEN.sheet))) { r.sheet = m[1] ?? null; if (m[2]) { r.q = Number(m[2]); r.sheetQ = true; } }
    else if ((m = at(TOKEN.named))) {
      r.material = { kind: "named", text: m[0].trim() };
      if (m[1]) r.q = Number(m[1]); else namedAt = from;   // (its number the question's; else a question's, read next)
    } else if ((m = at(TOKEN.question))) {
      if (m[1]) { r.section = m[1].toLowerCase().charCodeAt(0) - 96; r.q = Number(m[2]); }
      else { r.q = Number(m[3]); r.letter = m[4] ?? m[5]; }
      r.qText = m[0];
      if (namedAt >= 0) { r.material!.text = t.slice(namedAt, i).replace(/\s+/g, " "); namedAt = -1; }
    } else if ((m = at(TOKEN.material)) && (any || OPENS.test(m[1]!.replace(/\s+/g, " "))) && (m[2] || (SEP_NEXT.lastIndex = i, SEP_NEXT.test(t)))) {
      if (r.material && !m[2] && /^(?:image|graphic)$/i.test(m[1]!)) continue;   // (its picture, after the material: N5 French's "Text 1 Image")
      r.material = { kind: m[1]!.toLowerCase().replace(/\s+/g, " "), ...(m[2] ? { label: m[2] } : {}), text: m[0].replace(/\s+/g, " ") };
    } else { i = was; break; }
    any = true;
  }
  if (!any || namedAt >= 0) return null;
  r.end = i;
  const gap = /^[ ,]*/.exec(t.slice(i))![0], left = /^[ ,]*\t/.test(t.slice(i)) ? null : KEYWORD.exec(t.slice(i + gap.length));   // (not past the tab:
  if (left) { r.broken = left[0]; r.end = i + gap.length + left[0].length; }   // the credit's words; "Section 1 Question – …": its number left out, N5 Art and Design 2018)
  return r;
}

/** a row's text, each character's left and right x, and where its ink ends (a tab set after its text counted: a line
 *  Word ended in tabs reaches the column's edge) */
interface Run { t: string; a: number[]; b: number[]; x1: number }
interface Piece { t: string; x0: number; x1: number; opens?: boolean }   // a credit's line, and whether it opens a credit (after the note)
const slice = (r: Run, i: number, j = r.t.length): Run => {
  const x1 = Math.max(-Infinity, ...r.b.slice(i, j));
  while (i < j && /\s/.test(r.t[i]!)) i++;
  while (j > i && /\s/.test(r.t[j - 1]!)) j--;
  return { t: r.t.slice(i, j), a: r.a.slice(i, j), b: r.b.slice(i, j), x1 };
};
const piece = (r: Run, opens = false): Piece => ({ t: r.t.replace(/\s+/g, " ").trim(), x0: r.a[0]!, x1: r.x1, ...(opens ? { opens } : {}) });

/** a piece's characters tidied: a stray backtick standing alone left out (N5 D&M 2018: no mark of anything), spaces
 *  run together, none at its ends */
function tidy(cs: string[], a: number[], b: number[]): Run | null {
  const keep: number[] = [];
  for (let i = 0; i < cs.length; i++) {
    if (cs[i] === "`") {
      let j = i;
      while (j < cs.length && cs[j] === "`") j++;
      if ((i === 0 || /\s/.test(cs[i - 1]!)) && (j === cs.length || /\s/.test(cs[j]!))) { i = j - 1; continue; }
    }
    if (cs[i] === " " && (!keep.length || cs[keep[keep.length - 1]!] === " ")) continue;
    keep.push(i);
  }
  while (keep.length && cs[keep[keep.length - 1]!] === " ") keep.pop();
  if (!keep.some((i) => cs[i]!.trim())) return null;
  return { t: keep.map((i) => cs[i]).join(""), a: keep.map((i) => a[i]!), b: keep.map((i) => b[i]!), x1: Math.max(...b) };
}

/** the page's text lines, top to bottom, each as its pieces: a piece set apart from the next by more than GAP (another
 *  column); within one, a space where glyphs stand apart without one (as MuPDF's text) */
function rows(pg: PageModel): Run[][] {
  const g = pg.glyphs, rs = pg.rows();
  type Line = { mid: number; x0: number; ids: number[] };
  const runs: Line[] = [];
  for (let r = 0; r < rs.n; r++) {
    const ids: number[] = [];
    for (let i = rs.start[r]!; i < rs.start[r + 1]!; i++) ids.push(rs.order[i]!);
    const ink = ids.filter((k) => !isSpace(g.c[k]!) && g.c[k] !== "\t");
    if (!ink.length || g.dir[ids[0]!] !== 0) continue;
    const y0 = Math.min(...ink.map((k) => g.box[4 * k + 1]!)), y1 = Math.max(...ink.map((k) => g.box[4 * k + 3]!));
    runs.push({ mid: (y0 + y1) / 2, x0: g.box[4 * ink[0]!]!, ids });
  }
  runs.sort((a, b) => a.mid - b.mid || a.x0 - b.x0);
  const lines: number[][] = [];
  let last = -Infinity;
  for (const r of runs) {                           // (rows whose middles lie together: one line)
    if (lines.length && Math.abs(r.mid - last) <= SAME_LINE) lines[lines.length - 1]!.push(...r.ids);
    else lines.push([...r.ids]);
    last = r.mid;
  }
  return lines.map((ids) => {
    ids.sort((a, b) => g.box[4 * a]! - g.box[4 * b]! || a - b);
    const out: Run[] = [];
    let cs: string[] = [], a: number[] = [], b: number[] = [], end = -Infinity, spaced = false, size = 0;
    const flush = () => { const r = tidy(cs, a, b); if (r) out.push(r); cs = []; a = []; b = []; };
    for (const k of ids) {
      const c = g.c[k]!.replace(SPACES, " ").replace(CONTROL, "").replace(HYPHENS, "-");
      if (!c) continue;
      const b0 = g.box[4 * k]!, b1 = g.box[4 * k + 2]!;
      if (isSpace(c) && c !== "\t") { if (cs.length) { cs.push(" "); a.push(b0); b.push(b0); spaced = true; } continue; }
      const gap = b0 - end;
      if (cs.length && gap > GAP) flush();
      if (!cs.length) spaced = false;
      else if (!spaced && c !== "\t" && gap > Math.max(1, 0.2 * size)) { cs.push(" "); a.push(end); b.push(b0); }
      for (const ch of c) { cs.push(ch); a.push(b0); b.push(b1); }
      spaced = c === "\t"; size = g.size[k]!;
      end = Math.max(end, b1);
    }
    flush();
    return out;
  }).filter((l) => l.length);
}

interface Group { what: string[]; lines: Piece[]; labels: { at: number; text: string }[]; open: boolean }   // the credits under one label: its
                                                    // lines, and the labels the reference column sets beside them (at: the line's)
interface Entry { ref: Ref; under: Pick<Ref, "paper" | "section" | "part">; lead: string; x0: number; placed: boolean; groups: Group[]; said: string }

/** the page's acknowledgements, in printed order, its lines that follow no reference, and its column's right edge (the
 *  furthest its lines reach: the setter's note and the references run to it; a page set narrower than another wraps
 *  sooner, N5 Classical Studies 2021) */
function entries(pg: PageModel): { found: Entry[]; orphans: Piece[]; edge: number } {
  const rs = rows(pg), W = pg.w;
  const start = rs.findIndex((r) => HEADING.test(r.map(({ t }) => t).join(" ").replace(/\s/g, "")));
  if (start < 0) return { found: [], orphans: [], edge: 0 };
  const out: Entry[] = [], orphans: Piece[] = [];
  let edge = 0;
  let cur: Entry | null = null, note: "" | "open" | "ending" = "", fresh = false, under: Entry["under"] = {};
  const noteFrom = (t: string) => (ADDRESS.test(t) ? "" : NOTE_LAST.test(t) ? "ending" : "open");
  /** a label in the reference column: one opening before the tab its line's credit stands after, "(Bottom left", or the
   *  rest of one left open, to its ")", "image)" (N5 Art and Design 2019); the credit's the line's, else the line's
   *  above (where the note stands beside it). The line after it, the credit's */
  const label = (r: Run): Run => {
    const g = cur?.groups[cur.groups.length - 1], tab = r.t.indexOf("\t");
    if (!cur || !g || Math.abs(r.a[0]! - cur.x0) > COLUMN) return r;
    if (g.open && g.labels.length) {
      const end = r.t.indexOf(")");
      if (end < 0 || (tab >= 0 && end > tab)) return r;
      g.labels[g.labels.length - 1]!.text += " " + r.t.slice(0, end + 1).trim();
      g.open = false;
      return slice(r, end + 1);
    }
    if (tab < 0 || !r.t.startsWith("(")) return r;
    const text = r.t.slice(0, tab).trim(), body = slice(r, tab), own = !!body.t && !note && !NOTE.test(body.t.slice(0, 40));
    g.labels.push({ at: own ? g.lines.length : g.lines.length - 1, text });
    g.open = !text.endsWith(")");
    return body;
  };
  const content = (r: Run, ref: Ref | null) => {
    if (!r.t) return;
    if (!ref) {
      const place = cur?.placed ? PLACE.exec(r.t) : null;   // (a picture's place opening a line, as on its reference's:
      if (place) {                                          //  the next picture's credit, N5 Art and Design 2023)
        const rest = slice(r, place[0].length + (/^\s*(?:[–—]\s*|-\s)/.exec(r.t.slice(place[0].length))?.[0].length ?? 0));
        cur!.groups.push({ what: [place[0].trim()], lines: rest.t ? [piece(rest)] : [], labels: [], open: false });
      } else if (cur) cur.groups[cur.groups.length - 1]!.lines.push(piece(r, fresh));
      else orphans.push(piece(r));
      fresh = false;
      return;
    }
    const rest = slice(r, ref.end), gap = r.t.slice(ref.end);   // (the gap kept: a tab there separates)
    if (!rest.t && ref.q === undefined && ref.material === undefined && ref.sheet === undefined) {   // (a heading over the
      under = { paper: ref.paper, section: ref.section, part: ref.part }; cur = null; return;         //  section's credits: H D&M 2019)
    }
    const lead = LEAD.exec(gap)![0], what: string[] = [];
    let k = lead.length, m: RegExpExecArray | null;
    while ((m = PLACE.exec(gap.slice(k)))) { what.push(m[0].trim()); k += m[0].length; }
    const sep = SEP.exec(gap.slice(k));
    if (sep && sep[1]!.trim()) what.push(sep[1]!.trim());
    let credit = slice(r, sep ? r.t.length - sep[2]!.length : ref.end + k);
    const again = reference(credit.t), dash = /^(?:[–—]\s*|-\s)/.exec(credit.t);   // (the reference printed again in the credit's
    if (again && again.q === ref.q && again.section === ref.section && again.part === ref.part && again.material?.text === ref.material?.text) {   //  column, Higher
      const after = SEP.exec(credit.t.slice(again.end));                                                                       //  Classical Studies 2022;
      credit = slice(credit, after ? credit.t.length - after[2]!.length : again.end);                                          //  a dash after the tab)
    } else if (dash) credit = slice(credit, dash[0].length);
    const said = ref.q !== undefined ? `Q${ref.q} ${lead.trim()}`.trim() : r.t.slice(0, ref.end).replace(/\s+/g, " ").trim();
    cur = { ref, under, lead, x0: r.a[0]!, placed: what.length > 0 && PLACE.test(what[0]!), groups: [{ what, lines: credit.t ? [piece(credit)] : [], labels: [], open: false }], said };
    out.push(cur);
    fresh = false;
  };
  for (const all of rs.slice(start + 1)) {
    const pieces = all.filter((p) => !FURNITURE.test(p.t.trim()) && p.a[0]! < W * 0.85);   // (not the margin's)
    if (!pieces.length) continue;
    const r: Run = { t: pieces.map((p) => p.t).join("\t"), a: pieces.flatMap((p, i) => (i ? [p.a[0]!, ...p.a] : p.a)),
      b: pieces.flatMap((p, i) => (i ? [p.a[0]!, ...p.b] : p.b)), x1: Math.max(...pieces.map((p) => p.x1)) };
    edge = Math.max(edge, r.x1);
    const ref = r.a[0]! < W * 0.2 ? reference(r.t) : null, body = ref ? r : label(r);
    if (note) {                                     // (the note to its address, or to its last sentence where none follows;
      if (ref || (note === "ending" && !CONTACT.test(body.t))) note = "";   //  a line naming a reference never joins it)
      else { note = noteFrom(body.t); continue; }
    }
    const n = NOTE.exec(body.t);
    if (n) {                                        // (the line before it the credit's; the line after it opens a credit)
      content(slice(body, 0, n.index), n.index ? ref : null);
      note = noteFrom(body.t.slice(n.index).trim());
      fresh = true;
      continue;
    }
    content(body, ref);
  }
  return { found: out, orphans, edge };
}

/** a reference's lines as its credits: a line runs on into the next where the next one's first word would not have
 *  fitted on it (the line wrapped), or where it ends in a word broken at its hyphen, a comma or a dash, or inside a
 *  quotation it opened; else it ends
 *  its credit (an address under an address, H GC 2022; a line after one ending at a stock library's name) */
function joined(lines: Piece[], right: number): { text: string; from: number; to: number }[] {
  const out: string[] = [], from: number[] = [], labelled = !!lines.length && LABEL.test(lines[0]!.t);
  let prev: number | null = null;
  for (const [i, { t: text, x0, x1, opens }] of lines.entries()) {
    if (opens || (labelled && LABEL.test(text))) prev = null;   // (a credit after the note; one opening with its own label)
    const first = (text.split(/\s+/).filter(Boolean)[0]?.length ?? 0) * (x1 - x0) / Math.max(1, text.length);   // (its first word's width, about)
    const last = out.length ? out[out.length - 1]! : "";
    const count = (re: RegExp) => (last.match(re) ?? []).length;   // (a quotation opened and not closed runs on: N5 A&D 2022's
    const url = /(https?:\/\/|www\.|\.com|\/)\S*$/.test(last), runs = /([A-Za-z]-|[,:;–—])$/.test(last) || count(/“/g) > count(/”/g);   //  "“Carna folding")
    const scheme = /(https?:\/\/|www\.)$/.test(last);   // (an address broken after its scheme, "https://": H A&D 2025)
    if (prev !== null && (runs || scheme || (prev + first + 3 > right && !(url && URL.test(text)) && !STOCK.test(last)))) {
      const tight = scheme || (url && !runs && !(last.endsWith(".") && /^\p{Lu}/u.test(text))) || last.endsWith("-");   // (an address broken: no space; nor a word's)
      out[out.length - 1] = last + (tight ? "" : " ") + text;
    } else { out.push(text); from.push(i); }
    prev = x1;
  }
  return out.map((t, k) => ({ text: t.replace(/\s+/g, " ").trim().replace(/^`+/, "").trim(), from: from[k]!, to: (from[k + 1] ?? lines.length) - 1 }));   // (a stray ` before
                                                    // one: N5 D&M 2018)
}

/** the question a number names in a paper numbering its sections apart, the section not said (old Higher Chemistry's
 *  "Question 8"): the one whose words the credit shares most; of those alike, the one printing a picture for a credit
 *  of a picture, then the one in the section the acknowledgements page closes (its last question before the page: AH
 *  Biology 2016's booklet ends with Section 2's credits); else the last */
function namedBy(hits: Question[], lines: Piece[], paper: string, problems: string[], prints: (e: Question) => boolean | null,
  closes: number | null): Question {
  const skip = new Set(["image", "images", "taken", "reproduced", "permission", "shutterstock"]);
  const words = (t: string) => new Set([...t.toLowerCase().matchAll(/[a-z]{5,}/g)].map((m) => m[0]).filter((w) => !skip.has(w)));
  const said = words(lines.map(({ t }) => t).join(" "));
  const score = hits.map((e) => [...words(e.text)].filter((w) => said.has(w)).length), best = Math.max(...score);
  let tied = hits.filter((_, i) => score[i] === best);
  const pictured = tied.filter((e) => prints(e) === true);
  if (pictured.length && tied.some((e) => prints(e) === false)) tied = pictured;
  if (tied.length > 1 && closes !== null && tied.some((e) => e.part === closes)) tied = tied.filter((e) => e.part === closes);
  if (tied.length === 1) return tied[0]!;
  if (score.filter((s) => s === best).length > 1) {
    problems.push(`${paper}: Q${hits[0]!.q} could be any of parts [${hits.map((e) => e.part).join(", ")}]: the last taken`);
    return hits[hits.length - 1]!;
  }
  return hits[score.indexOf(best)]!;
}

/** the question prints a picture on its regions or its sources' (a case study's exhibit): an image (a photograph, a scan), or vector art (a coloured fill, a
 *  path of many curves: a stock icon, or a dark solid shape: Higher Photography 2025 Q2's histogram), never plain lines and grey */
const ICON_CURVES = 24;             // curves a region's drawings draw together, a picture drawn as vectors
const DARK = 64, SOLID = 40;        // of 255, its brightest channel; pt each way
export function pictured(doc: DocModel, e: Question): boolean {
  const meets = (r: Box, b: ArrayLike<number>, i: number) => Math.min(r[2], b[4 * i + 2]!) > Math.max(r[0], b[4 * i]!) && Math.min(r[3], b[4 * i + 3]!) > Math.max(r[1], b[4 * i + 1]!);
  for (const s of [...e.regions, ...(e.sources ?? []).flatMap((x) => x.regions)]) {
    const pg = doc.page(s.page), pics = pg.pictures, ds = pg.drawings;
    for (let i = 0; i < pics.n; i++) if (pics.kind[i]! <= Picture.IMAGE_MASK && pics.full[4 * i + 2]! - pics.full[4 * i]! > 20 && meets(s.rect, pics.full, i)) return true;
    let all = 0;                                    // (curves over the region's drawings: an icon drawn as many small grey
    for (let d = 0; d < ds.n; d++) {                //  paths, N5 Geography 2026 Q11's tractor)
      if (!meets(s.rect, ds.box, d)) continue;
      const f = ds.fill[d]!, ch = [f >> 16 & 255, f >> 8 & 255, f & 255];
      let curves = 0;
      for (let k = ds.items.start[d]!; k < ds.items.start[d + 1]!; k++) if (ds.items.kind[k] === Item.C) curves++;
      if ((f !== -1 && Math.max(...ch) - Math.min(...ch) > 0.2 * 255) || curves >= 12) return true;
      if (f !== -1 && Math.max(...ch) < DARK && ds.kind[d] === DrawKind.SHAPE && ds.box[4 * d + 2]! - ds.box[4 * d]! > SOLID && ds.box[4 * d + 3]! - ds.box[4 * d + 1]! > SOLID) return true;
      all += curves;
    }
    if (all >= ICON_CURVES) return true;
  }
  return false;
}

const AUTHOR = /\bby\s+(\p{Lu}(?:\.|[\p{L}’'-]*)(?:\s+(?:\p{Lu}(?:\.|[\p{L}’'-]*)|d[aeiu]|de[ln]?|van|von|la|le))*)/u;   // ("‘Home’ by Iain Crichton Smith", "by Ann Marie di Mambro", "by D H Lawrence": to a sentence's end)
const CAPS = /\bfrom\s+(\p{Lu}{2,}(?:\s+\p{Lu}{2,})*)\b/u;   // (a title set in capitals: "Excerpt from BOLD GIRLS ©")

const flat = (t: string) => t.toLowerCase().replace(/[^\p{L}]+/gu, "");   // (letters only: "D. H. Lawrence" printed)
const passage = (e: Question, read: (r: Region) => string) => flat((e.sources ?? []).filter((x) => x.n === "case").flatMap((x) => x.regions).map(read).join(" "));

/** material's credit naming its work ("‘Title’ by Author"): the questions holding it whose passage prints the author's
 *  name, as its heading's "Title by Author" does (one English Scottish text's extract, never the essays' guidance in its
 *  part); none printing it, those printing its title (a name misspelt, an editor's); none, all */
function byHeading(hits: Question[], given: readonly { text: string }[], read: (r: Region) => string): Question[] {
  if (hits.length < 2) return hits;
  const text = given.map((c) => c.text).join(" "), quoted = text.match(TITLED)?.[0];
  const title = quoted?.slice(1, -1) ?? CAPS.exec(text)?.[1];
  const name = AUTHOR.exec(quoted ? text.slice(text.indexOf(quoted) + quoted.length) : text)?.[1];   // (after its title: "… Species by Means of …")
  const passages = hits.map((e) => passage(e, read));
  for (const want of [name, title]) {
    const kept = want ? hits.filter((_, i) => passages[i]!.includes(flat(want))) : [];
    if (kept.length) return kept;
  }
  return hits;
}

/** where a credit goes: its questions, or a supplementary sheet; else why it goes nowhere. A question's number names
 *  it, in the paper, section and part named; material of its own names the questions holding it (a source by its
 *  letter, a case study's exhibits the section's questions holding the case study, else the section's one question),
 *  or in a supplementary booklet, the sheet it is on. A locator is checked by what the paper records: a section by its
 *  questions' section (or its heading's number, AH History's fields), or by the paper's part where each part is
 *  numbered afresh and no paper is named; a part by its heading's letter. One the paper does not record is passed over
 *  where a question's number names the question, and leaves material unplaced */
function placeOf(f: Entry, q: number | undefined, questions: readonly Question[], sheets: readonly Sheet[], inSupp: boolean, fixed: { paper?: number } | null = null, read: (r: Region) => string = () => ""): Question[] | Sheet | string {
  const numbered = new Set(questions.map((x) => x.part)).size > 1;   // (each part numbered afresh)
  const sectionOf = (e: Question) => e.section ?? (e.sectionKey && /^\d+$/.test(e.sectionKey) ? Number(e.sectionKey) : null);
  const { paper, section, part }: Entry["under"] = fixed ?? { paper: f.ref.paper ?? f.under.paper, section: f.ref.section ?? f.under.section, part: f.ref.part ?? f.under.part };   // (one
                                                    // credit_overrides.json places: the question it names, wherever the page put it)
  const checks: ((e: Question) => boolean)[] = [], unchecked: string[] = [];
  if (paper !== undefined && numbered) checks.push((e) => e.part === paper);
  if (section !== undefined) {
    if (questions.some((e) => sectionOf(e) !== null)) checks.push((e) => sectionOf(e) === section);
    else if (numbered && paper === undefined) checks.push((e) => e.part === section);   // (old Higher Business Management's "Section One")
    else unchecked.push(`section ${section}`);
  }
  if (part !== undefined) {
    if (questions.some((e) => e.partKey)) checks.push((e) => e.partKey === part); else unchecked.push(`part ${part}`);
  }
  const pool = questions.filter((e) => checks.every((c) => c(e)));
  const where = [paper !== undefined ? `paper ${paper}` : "", section !== undefined ? `section ${section}` : "", part ? `part ${part}` : ""].filter(Boolean).join(", ");
  if (q !== undefined) {
    let hits = pool.filter((e) => e.q === q);
    if (hits.length > 1 && f.ref.material?.kind === "source" && f.ref.material.label) {
      const has = hits.filter((e) => e.sources?.some((s) => s.n === f.ref.material!.label));
      if (has.length) hits = has;
    }
    return hits.length ? hits : `no question ${q}${where ? ` (${where})` : ""}`;
  }
  if (f.ref.sheet !== undefined) {
    return sheets.find((s) => s.n === f.ref.sheet) ?? (f.ref.sheet === null && sheets.length === 1 ? sheets[0]! : `no supplementary sheet ${f.ref.sheet ?? ""}`.trim());
  }
  const m = f.ref.material, label = m?.label;
  const booklet = sheets.find((s) => label !== undefined && s.n === label) ?? (sheets.length === 1 ? sheets[0]! : null);
  if (booklet && inSupp) return booklet;
  let holding = m?.kind === "source" && label ? pool.filter((e) => e.sources?.some((s) => s.n === label)) : pool.filter((e) => e.sources?.some((s) => s.n === "case"));
  if (m && m.kind !== "source" && label && holding.length > 1) {
    const re = new RegExp(`\\b${m.kind}\\s+${label}\\b`, "iu");
    const named = holding.filter((e) => re.test((e.sources ?? []).filter((s) => s.n === "case").flatMap((s) => s.regions).map(read).join(" ")));
    if (named.length) holding = named;
  }
  if (!holding.length && label && /^(?:text|passage)$/.test(m!.kind)) holding = pool.filter((e) => new RegExp(`^${m!.kind}\\s+${label}\\b`, "iu").test(e.text.trim()));   // (a
                                                    // question headed by it, its own passage: N5 French's "Text 2")
  if (unchecked.length && !holding.length) return `${unchecked.join(" and ")} not recorded in the paper's index`;   // (one its
                                                    // material places all the same: AH French 2016's "Section 1 Reading – Article")
  const own = holding.length || m?.kind === "source" || (section === undefined && part === undefined) || pool.length !== 1 ? holding : pool;   // (a
                                                    // section's material no question holds: its one question's, N5 Media's "Section 2 Text A")
  if (booklet && !own.length) return booklet;
  return own.length ? own : `no question holds ${m?.text ?? "it"}${where ? ` (${where})` : ""}`;
}

export function readCredits(paper: DocModel, supp: DocModel | null, questions: readonly Question[], parts: ReadonlyMap<string, QuestionParts>,
  overrides: CreditOverrides, cut = false, sheets: readonly Sheet[] = [], read: (r: Region) => string = () => ""): { credits: Record<string, Credit[]>; sheets: Map<string, Credit[]>; problems: string[] } {
  const name = paper.source, key = name.replace(/_paper$/, ""), docs = supp ? [paper, supp] : [paper];
  const out: Record<string, Credit[]> = {}, onSheets = new Map<string, Credit[]>(), problems: string[] = [], fixes = overrides[name] ?? {}, used = new Set<string>();
  for (const doc of docs) {
    for (let p = 0; p < doc.pages; p++) {
      const pg = doc.page(p);
      if (!ACK.test(paintText(pg))) continue;        // (most pages: their plain text is enough to pass over)
      const { found, orphans, edge: right } = entries(pg);
      const own = doc !== paper && sheets.length ? orphans.filter((o) => !(o.t in fixes)) : [];   // (a booklet's lines naming nothing:
      for (const s of own.length ? sheets : []) {    //  the booklet's own, each sheet's, Latin's prescribed text's to Oxford University Press)
        const list = onSheets.get(s.n) ?? onSheets.set(s.n, []).get(s.n)!;
        for (const c of joined(own, right)) list.push({ text: c.text });
      }
      for (const o of orphans) {                     // (a line no reference names, placed by credit_overrides.json where it says
        if (own.includes(o)) continue;
        if (!(o.t in fixes)) { problems.push(`${doc.source}: acknowledgements line '${o.t.slice(0, 60)}' follows no reference`); continue; }   //  where it goes)
        found.push({ ref: { end: 0 }, under: {}, lead: "", x0: o.x0, placed: false, groups: [{ what: [], lines: [o], labels: [], open: false }], said: o.t });
      }
      for (const f of found) {
        const at = `${doc.source}: '${f.said}'`, lines = f.groups.flatMap((g) => g.lines);
        const given = f.groups.flatMap((g) => joined(g.lines, right).map((c) => ({ text: c.text,
          what: [...g.what, ...g.labels.filter((l) => (l.at >= c.from && l.at <= c.to) || (l.at < 0 && c.from === 0)).map((l) => l.text)] })));
        const fixed = f.said in fixes;               // (as credit_overrides.json names it)
        if (f.ref.broken && !fixed) { problems.push(`${at}: a reference without its number, placed nowhere`); continue; }
        if (!given.length) { problems.push(`${at} credits nothing`); continue; }
        let q = f.ref.q, lead = f.lead;
        const prints = fixed ? fixes[f.said]!.prints : undefined, to = fixed && !prints ? TO.exec(fixes[f.said]!.to!)! : null;
        if (to) { q = Number(to[2]); lead = to[3]!; }
        if (fixed) used.add(f.said);
        const place = prints ? questions.filter((e) => passage(e, read).includes(flat(prints)))
          : placeOf(f, q, questions, sheets, doc !== paper, to && (to[1] ? { paper: Number(to[1]) } : {}), read);
        if (prints && Array.isArray(place) && !place.length) { problems.push(`${at}: no question's passage prints '${prints}'`); continue; }
        if (typeof place === "string") { if (!(cut && q !== undefined)) problems.push(`${at}: ${place}`); continue; }   // (a paper that
                                                    // lost a question for copyright still credits it: N5 Business Management 2021's Q1)
        const material = f.ref.material?.text ?? "";
        if (!Array.isArray(place)) {                 // (a sheet's own: shown with the sheet)
          const list = onSheets.get(place.n) ?? onSheets.set(place.n, []).get(place.n)!;
          for (const { text, what: own } of given) {
            const what = [material, lead.trim(), ...own].filter(Boolean).join(" ");
            if (!list.some((c) => c.text === text && (c.what ?? "") === what)) list.push({ text, ...(what ? { what } : {}) });
          }
          continue;
        }
        const picture = given.some((c) => PICTURE.test(c.text.replace(TITLED, ""))) || null;   // (a picture's credit: its question prints one; a
                                                    // title's word none, the poem "War Photographer")
        const closes = doc === paper ? questions.filter((x) => x.page <= p).sort((a, b) => a.page - b.page).at(-1)?.part ?? null : null;
        const targets = q !== undefined && place.length > 1 ? [namedBy(place, lines, name, problems, (x) => (picture && doc === paper ? pictured(doc, x) : null), closes)]
          : q === undefined && !prints ? byHeading(place, given, read) : place;
        const onSheet = f.ref.sheet !== undefined || doc !== paper;   // (the sheets' own page: their pictures')
        for (const e of targets) {
          const known = new Set((parts.get(`${e.part}_${e.q}`)?.parts ?? []).map((x) => x.label)), what: string[] = [onSheet ? "Supplementary sheet" : "", material];
          let ps = q !== undefined && lead.trim() ? refs(`for use with question ${q} ${lead}`)[0]?.[1] ?? [] : [];
          if (q === undefined && lead.trim()) what.push(lead.trim());
          const letter = fixed ? undefined : f.ref.letter;
          if (letter && known.has(letter)) ps = [...ps, letter]; else if (letter && f.ref.qText) what.push(f.ref.qText.replace(/\s+/g, " "));   // ("Question 10.A": its
                                                    // alternative A; "Question 9B": Geography's diagram B, named)
          if (ps.some((x) => !known.has(x))) {
            problems.push(`${at} names parts [${ps.join(", ")}], the question has [${[...known].sort().join(", ")}]`);
            ps = ps.filter((x) => known.has(x));
          }
          if (doc === paper && !fixed && !onSheet && picture && !pictured(doc, e)) problems.push(`${at} '${given[0]!.text.slice(0, 40)}': the question prints no picture`);
          const id = `${key}_p${e.part}_q${e.q}`;
          for (const { text, what: own } of given) {
            const w = [...what, ...own].filter(Boolean).join(" ").replace(/^[ –—\-:]+|[ –—\-:]+$/g, "");
            const credit: Credit = { text, ...(ps.length ? { parts: ps } : {}), ...(w ? { what: w } : {}) }, list = (out[id] ??= []);
            const same = (c: Credit) => c.text === text && (c.parts ?? []).join() === (credit.parts ?? []).join();
            if (!list.some((c) => same(c) && c.what === credit.what) && !(doc !== paper && list.some(same))) list.push(credit);   // (one printed twice, on the paper and its sheets: the paper's)
          }
        }
      }
    }
  }
  for (const said of Object.keys(fixes)) if (!used.has(said)) problems.push(`${name}: credit_overrides.json's '${said}' moves no credit (stale?)`);
  return { credits: out, sheets: onSheets, problems };
}
