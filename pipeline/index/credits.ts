// A paper's acknowledgements (docs/converter/2_index.md, "Credits"): its "Acknowledgement of
// copyright" page, on the question paper and on the supplementary sheets (the photographs, logos and designs of others
// it prints), carried to the questions they name.
//   readCredits(paper, supp, questions, parts, overrides) -> { credits: {question id: Credit[]}, problems }
// A credit's lines are one where a line wrapped (the next line's first word would not have fitted on it, or it ends
// in a word broken at its hyphen); any other line ends its credit, so the photographs listed one a line under
// "Question 17" are a credit each. The setter's note ("SQA has made every effort to trace the owners … Please contact
// …") is left out, to the end of its address. credit_overrides.json moves a credit the paper numbers wrongly to its
// question, each with its why: {paper: {"Q14 (a)": {to: "Q13", why}}}; one that moves no credit is a problem. One to its
// own question confirms it, where the picture check cannot see the art (line art; vector art read as outlines).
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
import type { Question } from "./questions.ts";
import { paintText, refs, SPACES } from "./supplements.ts";

export interface Credit { text: string; parts?: string[]; what?: string }
export type CreditOverrides = Record<string, Record<string, { to: string; why: string }>>;

export function creditOverrides(course: Course): CreditOverrides {
  const ov = readJsonOr<CreditOverrides>(path.join(course.dir, "credit_overrides.json"), {});
  for (const [paper, moves] of Object.entries(ov)) {
    for (const [said, m] of Object.entries(moves)) {
      if (!/^Q\d+/.test(m?.to ?? "") || !m.why?.trim()) throw new PipelineError(Code.BAD_INPUT, `credit_overrides.json: ${paper} '${said}': {to: "Q<n> …", why} wanted`);
    }
  }
  return ov;
}

const ACK = /acknowledge?ment/i;
const HEADING = /^acknowledge?ments?(ofcopyright)?:?$/i;      // (matched without spaces)
const REF = /^(?:(supplementary\s+sheets?)\s+(?:\d+[a-z]?\s+)?for\s+use\s+with\s+)?(?:(?:section|paper)\s+(\d)\s+)?(?:(diagram|figure|map|table|graph|photograph)\s+(?=q\s*\d))?(?:questions?\s*|q\s*)(\d{1,2})((?<=[Qq]\s*\d{1,2})[A-Z](?![a-z]))?(?![\d.,])[ ]*(.*)$/i;   // (a
                                                  // diagram by its name, "Diagram Q4B": Geography's)
const LEAD = /^((?:\s*(?:\([a-z]{1,4}\)|and\b|to\b|,))*)\s*(.*)$/;   // the parts a reference names, then the rest
const SEP = /^(.*?)\s*(?:\t|(?:^|\s)[–—-]\s|[–—]\s?|:\s|\s-$)\s*(.*)$/;   // between a reference and its credit
const FURNITURE = new RegExp(`^(\\*X\\d+\\*|\\[?BLANK PAGE\\]?|DO NOT WRITE ON THIS PAGE|${escaped(vocabulary().stamp.start)}.*|page\\s+\\S+|\\[[A-Z]\\d+\\/\\d+\\/\\d+\\]|\\[(Turn over|END OF .*)\\]?)$`, "i");   // (the copy's stamp the vocabulary's)
const EFFORT = /^(SQA|Qualifications Scotland) has made every effort/i;   // the setter's note, to its address
const ADDRESS = /(\.uk|\.scot)\.?$/;
const URL = /^(?:https?:\/\/|www\.)/;
const STOCK = /\/\s*(shutterstock|pexels|pixabay)(\.com)?$/i;      // (a stock picture's credit ends there)
const SECTION = /^(?:section|paper)\s+(\d)$/i;
const CONTROL = /[\x00-\x08\x0b-\x1f]/g;                           // (a stray \x07 before a line: AH GC 2022)
const HYPHENS = /[\u2010\u2011]/g;                                // (an address's hyphens set unbreakable: H GC 2023)
const PICTURE = /shutterstock|image|photo|picture|logo|pexels|pixabay/i;   // (a credit for a picture)
export const GAP = 20;              // pt: text further right than this on a line is another column (the credit beside its reference)
const SAME_LINE = 3;                // pt: pieces whose middles lie this close are one line

type Piece = [string, number, number];   // text, x0, x1

/** the page's text lines, top to bottom, each as its pieces: a piece set apart from the next by more than GAP (another
 *  column); within one, a space where glyphs stand apart without one (as MuPDF's text) */
function rows(pg: PageModel): Piece[][] {
  const g = pg.glyphs, rs = pg.rows();
  type Run = { mid: number; x0: number; ids: number[] };
  const runs: Run[] = [];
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
    const out: Piece[] = [];
    let text = "", x0 = 0, x1 = -Infinity, end = -Infinity, spaced = false, size = 0;
    for (const k of ids) {
      const c = g.c[k]!.replace(SPACES, " ").replace(CONTROL, "").replace(HYPHENS, "-");
      if (!c) continue;
      if (isSpace(c) && c !== "\t") { if (text) { text += " "; spaced = true; } continue; }
      const b0 = g.box[4 * k]!, gap = b0 - end;
      if (text && gap > GAP) { out.push([text, x0, x1]); text = ""; }
      if (!text) { x0 = b0; spaced = false; }
      else if (!spaced && c !== "\t" && gap > Math.max(1, 0.2 * size)) text += " ";
      text += c; spaced = c === "\t"; size = g.size[k]!;
      end = Math.max(end, g.box[4 * k + 2]!); x1 = end;
    }
    if (text) out.push([text, x0, x1]);
    return out.map(([t, a, b]) => [t.replace(/(^|\s)`+(?=\s|$)/g, "$1").replace(/ +/g, " ").replace(/^ +| +$/g, ""), a, b] as Piece).filter(([t]) => t.trim());   // (a
                                                  // stray backtick standing alone, N5 D&M 2018: no mark of anything)
  }).filter((l) => l.length);
}

interface Entry { q: number; section: number | null; sheet: boolean; ref: string; lines: Piece[] }

/** the page's acknowledgements, in printed order */
function entries(pg: PageModel): Entry[] {
  const rs = rows(pg), W = pg.w;
  const start = rs.findIndex((r) => HEADING.test(r.map(([t]) => t).join(" ").replace(/\s/g, "")));
  if (start < 0) return [];
  const out: Entry[] = [];
  let skip = false, under: number | null = null;
  for (const all of rs.slice(start + 1)) {
    const pieces = all.filter((p) => !FURNITURE.test(p[0].trim()) && p[1] < W * 0.85);   // (not the margin's)
    if (!pieces.length) continue;
    const text = pieces.map(([t]) => t).join("\t"), x0 = pieces[0]![1], x1 = pieces[pieces.length - 1]![2];
    const flat = text.replace(/\s+/g, " ").trim();
    if (EFFORT.test(flat)) skip = true;
    if (skip) { skip = !ADDRESS.test(flat); continue; }   // (the note to the end of its address)
    const sec = SECTION.exec(flat);
    if (sec) { under = Number(sec[1]); continue; }    // (a heading over the section's credits: H D&M 2019)
    const m = x0 < W * 0.2 ? REF.exec(text) : null;
    if (m) {
      const [, sheet, section, kind, q, letter, rest] = m;
      const sep = SEP.exec(rest!);
      let ref = sep ? sep[1]! : rest!, credit = sep ? sep[2]! : "";
      if (!sep && LEAD.exec(rest!)![2]!.length > 30) { ref = ""; credit = rest!; }   // (no reference words: the credit, on its line)
      if (kind) ref = [`${kind} Q${q}${letter ?? ""}`, ref.trim()].filter(Boolean).join(" ");   // (the diagram named: what it credits)
      out.push({ q: Number(q), section: section ? Number(section) : under, sheet: !!sheet, ref: ref.trim(), lines: [] });
      if (credit.trim()) out[out.length - 1]!.lines.push([credit.replace(/\t/g, " ").trim(), x1 - credit.length * (x1 - x0) / text.length, x1]);
    } else if (out.length) out[out.length - 1]!.lines.push([flat, x0, x1]);
  }
  return out;
}

/** a reference's lines as its credits: a line runs on into the next where the next one's first word would not have
 *  fitted on it (the line wrapped), or where it ends in a word broken at its hyphen, a comma or a dash; else it ends
 *  its credit (an address under an address, H GC 2022; a line after one ending at a stock library's name) */
function joined(lines: Piece[], right: number): string[] {
  const out: string[] = [];
  let prev: number | null = null;
  for (const [text, x0, x1] of lines) {
    const first = text.split(/\s+/).filter(Boolean)[0]!.length * (x1 - x0) / Math.max(1, text.length);   // (its first word's width, about)
    const last = out.length ? out[out.length - 1]! : "";
    const url = /(https?:\/\/|www\.|\.com|\/)\S*$/.test(last), runs = /([A-Za-z]-|[,:;–—])$/.test(last);
    if (prev !== null && (runs || (prev + first + 3 > right && !(url && URL.test(text)) && !STOCK.test(last)))) {
      const tight = (url && !runs && !(last.endsWith(".") && /^\p{Lu}/u.test(text))) || last.endsWith("-");   // (an address broken: no space; nor a word's)
      out[out.length - 1] = last + (tight ? "" : " ") + text;
    } else out.push(text);
    prev = x1;
  }
  return out.map((t) => t.replace(/\s+/g, " ").trim().replace(/^`+/, "").trim());   // (a stray ` before one: N5 D&M 2018)
}

/** the question a number names in a paper numbering its sections apart, the section not said (old Higher Chemistry's
 *  "Question 8"): the one whose words the credit shares most; of those alike, the one printing a picture for a credit
 *  of a picture, then the one in the section the acknowledgements page closes (its last question before the page: AH
 *  Biology 2016's booklet ends with Section 2's credits); else the last */
function namedBy(hits: Question[], lines: Piece[], paper: string, problems: string[], prints: (e: Question) => boolean | null,
  closes: number | null): Question {
  const skip = new Set(["image", "images", "taken", "reproduced", "permission", "shutterstock"]);
  const words = (t: string) => new Set([...t.toLowerCase().matchAll(/[a-z]{5,}/g)].map((m) => m[0]).filter((w) => !skip.has(w)));
  const said = words(lines.map(([t]) => t).join(" "));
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

export function readCredits(paper: DocModel, supp: DocModel | null, questions: readonly Question[], parts: ReadonlyMap<string, QuestionParts>,
  overrides: CreditOverrides, cut = false): { credits: Record<string, Credit[]>; problems: string[] } {
  const name = paper.source, key = name.replace(/_paper$/, ""), docs = supp ? [paper, supp] : [paper];
  const out: Record<string, Credit[]> = {}, problems: string[] = [], fixes = overrides[name] ?? {}, used = new Set<string>();
  const sections = new Set(questions.map((x) => x.part)).size;
  for (const doc of docs) {
    for (let p = 0; p < doc.pages; p++) {
      const pg = doc.page(p);
      if (!ACK.test(paintText(pg))) continue;        // (most pages: their plain text is enough to pass over)
      const found = entries(pg);
      if (!found.length) continue;
      const right = Math.max(pg.w * 0.9, ...found.flatMap((f) => f.lines.map((l) => l[2])));   // (the column's edge)
      for (const f of found) {
        let { q, ref } = f;
        const said = `Q${q} ${ref}`.trim();           // (as credit_overrides.json names it)
        if (said in fixes) { const m = /^Q(\d+)\s*(.*)$/s.exec(fixes[said]!.to)!; q = Number(m[1]); ref = m[2]!; used.add(said); }
        const hits = questions.filter((e) => e.q === q && (f.section === null || sections === 1 || e.part === f.section));
        if (!hits.length) { if (!cut) problems.push(`${name}: no question ${q} (section ${f.section})`); continue; }   // (a paper that lost a
                                                    // question for copyright still credits it: N5 Business Management 2021's Q1)
        const picture = joined(f.lines, right).some((t) => PICTURE.test(t)) || null;   // (a picture's credit: its question prints one)
        const closes = doc === paper ? questions.filter((x) => x.page <= p).sort((a, b) => a.page - b.page).at(-1)?.part ?? null : null;
        const e = hits.length === 1 ? hits[0]! : namedBy(hits, f.lines, name, problems, (x) => (picture && doc === paper ? pictured(doc, x) : null), closes);
        const [, lead, rest] = LEAD.exec(ref)!;
        const onSheet = f.sheet || doc !== paper;     // (the sheets' own page: their pictures')
        const what = [onSheet ? "Supplementary sheet" : "", rest!.replace(/^[ –—\-:]+|[ –—\-:]+$/g, "")].filter(Boolean).join(" ");
        const named = lead!.trim() ? refs(`for use with question ${q} ${lead}`) : [];
        let ps = named.length ? named[0]![1] : [];
        const known = new Set((parts.get(`${e.part}_${q}`)?.parts ?? []).map((x) => x.label));
        if (ps.some((x) => !known.has(x))) {
          problems.push(`${name}: '${said}' names parts [${ps.join(", ")}], the question has [${[...known].sort().join(", ")}]`);
          ps = ps.filter((x) => known.has(x));
        }
        const texts = joined(f.lines, right);
        if (doc === paper && !(said in fixes) && !what.toLowerCase().includes("supplementary") && texts.some((t) => PICTURE.test(t)) && !pictured(doc, e)) problems.push(`${name}: '${said}' '${texts[0]!.slice(0, 40)}': the question prints no picture`);
        const id = `${key}_p${e.part}_q${q}`;
        for (const text of texts) {
          const credit: Credit = { text, ...(ps.length ? { parts: ps } : {}), ...(what ? { what } : {}) }, list = (out[id] ??= []);
          const same = (c: Credit) => c.text === text && (c.parts ?? []).join() === (credit.parts ?? []).join();
          if (!list.some((c) => same(c) && c.what === credit.what) && !(doc !== paper && list.some(same))) list.push(credit);   // (one printed twice, on the paper and its sheets: the paper's)
        }
      }
    }
  }
  for (const said of Object.keys(fixes)) if (!used.has(said)) problems.push(`${name}: credit_overrides.json's '${said}' moves no credit (stale?)`);
  return { credits: out, problems };
}
