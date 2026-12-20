// The choices a paper gives (docs/converter/2_index.md, "Questions"; rule G14): read for the totals.
//   choices(ix, questions, starts, heads) -> Choice[]: "Attempt EITHER Question 1 OR Question 2", "Attempt any TWO
//   questions" (the questions answered by one of their alternatives are the fixed list's choice phrases: findQuestions)

import { linesOf, wordsIn, type IxDoc } from "./doc.ts";
import { coverPage, covers, paperOf, type Heading, type SectionStart } from "./headings.ts";
import { CHOOSE, ONE_TASK } from "./numbers.ts";
import type { Choice, Question, Region } from "./questions.ts";

const COUNTS: Record<string, number> = { ONE: 1, TWO: 2, THREE: 3, FOUR: 4 };
const OR_REACH = 60;                // pt: an "or" over a choice's second heading stands this near it
const ONE_PART = /\bAttempt\s+(?:ONE\s+part|EITHER\s+Part\s+[A-Z](?:\s+AND\s+Question\s+\p{Nd}+)?\s+OR\s+Part\s+[A-Z]|ONLY\s+Part\s+[A-Z](?:\s+OR\s+Part\s+[A-Z])+)\b/iu;   // ("Attempt ONLY Part A OR Part B OR …": AH English)
const ONE_TEXT = /\bChoose\s+ONE\s+text\b/i;
const SECTIONS = /\b(?:Attempt|Choose)\s+(ONE|TWO)\s+Sections?\b/i;
export const EITHER_SECTION = /\bAttempt\s+EITHER\s+Section\s+(\p{Nd}+)\s+OR\s+Section\s+(\p{Nd}+)/iu;
export const EITHER_LIST = /\bEITHER\s+Question\s+\p{Nd}{1,2}\b(?:(?:(?!\b(?:EITHER|Question)\b).){0,60}\bOR\s+Question\s+\p{Nd}{1,2}\b)+/giu;   // (a title after a number: Higher Psychology's "Question 3 — depression OR Question 4 — memory …")
const EITHER_RUN = /\beither\s+questions\s+(\p{Nd}{1,2})\s*\(a\)\s*[-–—]\s*(?:\p{Nd}{1,2})?\s*\([a-z]\)\s+or\s+(?:questions\s+)?(\p{Nd}{1,2})\s*\(a\)/giu;   // (each way a run of its parts: N5 Philosophy 2022's "either questions 3(a) – 3(c) or 4(a) – 4(c)")
export const FROM_LIST = /\bAttempt\s+(?:Question\s+\p{Nd}{1,2}\s+and\s+)?(ONE|TWO|THREE|FOUR)\s+(?:other\s+)?(?:questions?\s+)?from\s+(?:Questions?\s+)?(Q?\p{Nd}{1,2}(?:\s*(?:,|or|and)\s*Q?\p{Nd}{1,2})+)/giu;
export const ANY_OF_REST = /\bAttempt\s+Questions?\s+(\p{Nd}{1,2}(?:\s+and\s+\p{Nd}{1,2})*)\s+and\s+any\s+(ONE|TWO|THREE|FOUR)\s+from\s+the\s+following\b/iu;
export const ALL_ON = /^Attempt\s+ALL\s+questions\s+on\s+(?:either\s+)?(.+?)\s+or\s+ALL\s+questions\s+on\s+(.+?)\.?$/i;
/** G14: the choices the paper gives: "EITHER Question a OR Question b" wherever printed (each pair once), and "Attempt
 *  (any) TWO …" in a section's rubric over the section's questions not in a pair; and History's (G15): a part
 *  heading's "Attempt TWO questions" over its questions, "Attempt ONE part" over the parts of its section (or of the
 *  paper, printed under no section), "Attempt ONE Section" or "Choose TWO sections" (the cover's too) over the first part's sections */
export function choices(ix: IxDoc, questions: Question[], starts: SectionStart[], heads: Heading[]): Choice[] {
  const out: Choice[] = [], seen = new Set<string>(), paired = new Set<string>(), scopes = new Set<string>();   // (scopes: what a
                                                    // rule has read, "n2" a section, "p1" a paper)
  const text = Array.from({ length: ix.pages }, (_, p) => (coverPage(ix, p) ? "" : ix.text(p)));
  const partAt = (p: number) => (questions.find((q) => q.page >= p) ?? questions[questions.length - 1])?.part ?? 1;
  const listed = (p: number, k: number, ns: number[]) => {   // (a choice naming its questions, a cover's too: each list once)
    const part = partAt(p), key = `${part}|${ns.join("|")}`;
    if (seen.has(key)) return;
    seen.add(key); for (const n of ns) paired.add(`${part}|${n}`);
    out.push({ part, k, of: ns.map((n) => [n]) });
  };
  const numbers = (t: string) => [...t.matchAll(/\p{Nd}{1,2}/gu)].map((m) => Number(m[0]));
  for (let p = 0; p < ix.pages; p++) {
    const t = ix.text(p);
    for (const m of t.matchAll(EITHER_LIST)) {
      const ns = [...m[0].matchAll(/\bQuestion\s+(\p{Nd}{1,2})/giu)].map((n) => Number(n[1]));
      if (new Set(ns).size === ns.length && ns.length > 1) listed(p, 1, ns);
    }
    for (const m of t.matchAll(EITHER_RUN)) listed(p, 1, [Number(m[1]), Number(m[2])]);
    for (const m of t.matchAll(FROM_LIST)) listed(p, COUNTS[m[1]!.toUpperCase()]!, numbers(m[2]!));
    const rest = ANY_OF_REST.exec(t);               // (N5 Health and Food Technology's: the paper's others, its questions those all answer)
    if (rest) { const must = numbers(rest[1]!), part = partAt(p); listed(p, COUNTS[rest[2]!.toUpperCase()]!, questions.filter((q) => q.part === part && !must.includes(q.q)).map((q) => q.q)); }
    for (const line of linesOf(ix.page(p))) {      // ("Choose one of the following two scenarios" over a part's questions, before
      const m = CHOOSE.exec(line.text.trim());      //  any of them: Higher French's Directed Writing)
      const after = (q: Question) => q.page > p || (q.page === p && q.box[1] > line.y), first = m && questions.find(after);
      if (!m || !first?.unnumbered || questions.some((q) => q.part === first.part && !after(q))) continue;   // (over unnumbered tasks: never a
                                                    // list of texts, each with questions of its own, N5 Media's)
      const mine = questions.filter((q) => q.part === first.part).map((q) => q.q);
      if (mine.length > COUNTS[m[1]!.toUpperCase()]!) listed(p, COUNTS[m[1]!.toUpperCase()]!, mine);
    }
    for (const line of linesOf(ix.page(p))) {      // ("Attempt ONE task only" inside the first task it chooses among: it and the
      const m = ONE_TASK.exec(line.text.trim());    //  part's tasks after it, Higher ESOL's Part 2)
      const at = m && questions.filter((q) => q.page < p || (q.page === p && q.box[1] <= line.y)).at(-1);
      const mine = at?.unnumbered ? questions.filter((q) => q.part === at.part && q.unnumbered && (q.page > at.page || (q.page === at.page && q.box[1] >= at.box[1]))).map((q) => q.q) : [];
      if (m && mine.length > COUNTS[m[1]!.toUpperCase()]!) listed(p, COUNTS[m[1]!.toUpperCase()]!, mine);
    }
  }
  starts.forEach((s) => {                         // ("Attempt Question 5 and ONE other question": the rest of its section
    const plus = /\bAttempt\s+Question\s+(\p{Nd}{1,2})\s+and\s+(ONE|TWO|THREE)\s+others?\b/iu.exec(s.rubric);   //  but the one all answer)
    if (plus) {
      const qs = questions.filter((q) => q.section === s.n && String(q.q) !== plus[1] && !paired.has(`${q.part}|${q.q}`)), k = COUNTS[plus[2]!.toUpperCase()]!;
      if (qs.length > k) { out.push({ part: qs[0]!.part, k, of: qs.map((q) => [q.q]) }); scopes.add(`n${s.n}`); }
      return;
    }
    const m = /\bAttempt\s+(?:any\s+)?(ONE|TWO|THREE|FOUR)\b(?!\s+parts?\b)(?!\s+questions?\s+from\b(?!\s+the\s+following\b))/i.exec(s.rubric);   // (not History's
                                                    // "one question from the Part you have chosen": its own rule, below)
    if (!m) return;
    const qs = questions.filter((q) => q.section === s.n && !paired.has(`${q.part}|${q.q}`));
    const k = COUNTS[m[1]!.toUpperCase()]!;
    if (qs.length > k) { out.push({ part: qs[0]!.part, k, of: qs.map((q) => [q.q]) }); scopes.add(`n${s.n}`); }   // (its section
  });                                                                                                          //  read: no other rule's)
  // (G15) each question's heading above it, of a kind, by its place in the heads list
  const coverPages = covers(ix), paperAt = paperOf(ix, questions);
  const at = (q: Question, kind: Heading["kind"]) => heads.filter((h) => h.kind === kind && paperAt(h.page) === paperAt(q.page) && (h.page < q.page || (h.page === q.page && h.y <= q.box[1]))).at(-1);
  const groupsBy = (qs: Question[], kind: Heading["kind"]) => {
    const g = new Map<Heading | undefined, number[]>();
    for (const q of qs) (g.get(at(q, kind)) ?? g.set(at(q, kind), []).get(at(q, kind))!).push(q.q);
    return [...g].filter(([h]) => h).map(([, ns]) => ns);
  };
  heads.forEach((h, i) => {                        // ("Attempt ONE question" under a part's heading; "Answer ONE question" under a
    const m = /\b(?:Attempt|Answer)\s+(?:any\s+)?(ONE|TWO|THREE|FOUR)\s+questions?\b(?!\s+from\b(?!\s+the\s+following\b))/i.exec(`${h.title} ${h.rubric}`);   //  section's,
    if (!m || (h.kind === "section" && starts.length)) return;   //  its questions, where no "SECTION n" rule reads them: old Higher History's Paper 1)
    const next = heads.slice(i + 1).find((x) => x.kind === "section" || (h.kind === "part" && x.kind === "part"));
    const qs = questions.filter((q) => at(q, h.kind) === h && (!next || q.page < next.page || (q.page === next.page && q.box[1] < next.y)));
    const k = COUNTS[m[1]!.toUpperCase()]!;
    if (qs.length > k) out.push({ part: qs[0]!.part, k, of: qs.map((q) => [q.q]) });
  });
  for (let p = 0; p < ix.pages; p++) {           // "Attempt ONE part" (a cover's too: N5 History prints it only there,
    if (!ONE_PART.test(ix.text(p))) continue;     //  under each section), or "EITHER Part A OR Part B": its section's parts, the
    const cover = coverPages.includes(p), lines = linesOf(ix.page(p)), mine = (h: { page: number }) => paperAt(h.page) === paperAt(p);   // section
    lines.forEach((line, i) => {                  //  named on the line above it or printed before it, else the paper's (its
      if (!ONE_PART.test(line.text) || !/^Attempt\b/i.test(line.text.trim())) return;   //  own: Higher History's Paper 2, bound before Paper 1's sections)
      const named = lines.slice(0, i).reverse().map((l) => /^SECTION\s+(\p{Nd}{1,2})\b/iu.exec(l.text.trim())).find(Boolean)?.[1];
      const sec = named ? null : cover ? undefined : heads.filter((h) => h.kind === "section" && mine(h) && (h.page < p || (h.page === p && h.y <= line.y))).at(-1);
      if (!named && !sec && heads.some((h) => h.kind === "section" && mine(h))) return;   // (a cover's line above its sections' list:
      const key = named ? `n${named}` : sec ? `n${sec.key}` : `paper${paperAt(p)}`;          //  the sections' own rubrics say, Higher 2015)
      if (scopes.has(key)) return;
      scopes.add(key);
      const inSection = (q: Question) => (key.startsWith("paper") ? mine(q) : at(q, "section")?.key === key.slice(1));
      const shared = /\bAND\s+Question\s+(\p{Nd}+)/iu.exec(line.text)?.[1];   // (N5 Modern Studies': either part, and the question all answer,
      for (const q of questions) if (inSection(q) && String(q.q) === shared) { delete q.context?.part; delete q.partKey; }   //  in neither part, though printed after the last)
      const qs = questions.filter((q) => inSection(q) && (cover || q.part === partAt(p)) && String(q.q) !== shared);
      const of = groupsBy(qs, "part");
      if (of.length > 1 && new Set(qs.map((q) => q.part)).size === 1) out.push({ part: qs[0]!.part, k: 1, of });   // (within one
                                                    // of the series' parts: N5 History 2014-17 numbers each context afresh)
    });
  }
  for (let p = 0; p < ix.pages; p++) {           // "Attempt one question from the Part you have chosen": one part of its
    const lines = linesOf(ix.page(p));            //  section, one question of the part (Higher 2015-18's essay sections)
    lines.forEach((line, i) => {
      if (!/^Attempt\s+ONE\s+question\s+from\s+the\s+Part\s+you\s+have\s+chosen/i.test(line.text.trim())) return;
      const named = lines.slice(0, i).reverse().map((l) => /^SECTION\s+(\p{Nd}{1,2})\b/iu.exec(l.text.trim())).find(Boolean)?.[1];
      if (!named || scopes.has(`n${named}`)) return;
      scopes.add(`n${named}`);
      const qs = questions.filter((q) => at(q, "section")?.key === named), of = groupsBy(qs, "part");
      if (of.length > 1) out.push({ part: qs[0]!.part, k: 1, of });
      for (const g of of) if (g.length > 1) out.push({ part: qs[0]!.part, k: 1, of: g.map((n) => [n]) });
    });
  }
  if (!ix.series.sections) for (let p = 0; p < ix.pages; p++) {   // ("Answer any two questions" on a paper of no sections:
    for (const line of linesOf(ix.page(p))) {                        //  old Higher Geography's Paper 2, its cover's) over the
      const m = /^(?:Attempt|Answer)\s+any\s+(ONE|TWO|THREE|FOUR)\s+questions?\.?$/i.exec(line.text.trim());   // questions of the
      if (!m) continue;                                              // paper the page opens
      const part = (questions.find((q) => q.page >= p) ?? questions[questions.length - 1])?.part, key = `p${part}`;
      if (part === undefined || scopes.has(key)) continue;
      scopes.add(key);
      const qs = questions.filter((q) => q.part === part && !paired.has(`${q.part}|${q.q}`)), k = COUNTS[m[1]!.toUpperCase()]!;
      if (qs.length > k) out.push({ part, k, of: qs.map((q) => [q.q]) });
    }
  }
  for (let p = 0; p < ix.pages; p++) {           // "Attempt ALL questions on DESCARTES or ALL questions on HUME": the section's
    const lines = linesOf(ix.page(p));            //  questions under one line and the other's, those two names' (Higher Philosophy)
    for (const line of lines) {
      const m = ALL_ON.exec(line.text.trim());
      if (!m) continue;
      const sec = heads.filter((h) => h.kind === "section" && (h.page < p || (h.page === p && h.y <= line.y))).at(-1), next = heads.find((h) => h.kind === "section" && (h.page > p || (h.page === p && h.y > line.y)));
      let split: { page: number; y: number } | null = null;
      for (let o = p; o < ix.pages && !split; o++) for (const l of linesOf(ix.page(o))) if ((o > p || l.y > line.y) && l.text.trim().toUpperCase() === m[2]!.toUpperCase()) { split = { page: o, y: l.y }; break; }
      if (!sec || !split) continue;
      const after = (q: Question, at: { page: number; y: number }) => q.page > at.page || (q.page === at.page && q.box[1] >= at.y);
      const qs = questions.filter((q) => after(q, sec) && (!next || !after(q, next)));
      const a = qs.filter((q) => !after(q, split!)).map((q) => q.q), b = qs.filter((q) => after(q, split!)).map((q) => q.q);
      if (a.length && b.length && !out.some((c) => c.of[0]![0] === a[0] && c.of[1]?.[0] === b[0])) out.push({ part: qs[0]!.part, k: 1, of: [a, b] });
      const before = linesOf(ix.page(split.page)).filter((l) => l.y < split.y && split.y - l.y < OR_REACH).at(-1), top = (before && /^or$/i.test(before.text.trim()) ? before.y : split.y) - 2;
      const last = qs.find((q) => q.q === a.at(-1));   // (the second name's heading and the "or" over it are no question's: Higher Philosophy 2021 Q16's foot)
      if (last) {
        last.regions = last.regions.flatMap((r) => (r.page !== split!.page || r.rect[3] <= top ? [r] : r.rect[1] >= top ? [] : [{ page: r.page, rect: [r.rect[0], r.rect[1], r.rect[2], top] as Region["rect"] }]));
        last.text = last.regions.map((r) => wordsIn(ix.page(r.page), r.rect).map((w) => w.text).join(" ")).join(" | ");
      }
    }
  }
  for (let p = 0; p < ix.pages; p++) {           // "Choose ONE text" (a cover's too: N5 English's): the questions on each extract
    if (!ONE_TEXT.test(ix.text(p)) || scopes.has(`t${partAt(p)}`)) continue;   //  (their case study) answered together, one extract's
    const part = partAt(p), by = new Map<string, number[]>();
    scopes.add(`t${part}`);
    for (const q of questions) {
      const r = q.part === part ? q.sources?.find((s) => s.n === "case")?.regions[0] : undefined;
      if (r) (by.get(`${r.page} ${r.rect[1]}`) ?? by.set(`${r.page} ${r.rect[1]}`, []).get(`${r.page} ${r.rect[1]}`)!).push(q.q);
    }
    if (by.size > 1) out.push({ part, k: 1, of: [...by.values()] });
  }
  for (let p = 0; p < ix.pages; p++) {           // "Attempt EITHER Section 2 OR Section 3" (a cover's too): those two, the others all answer
    const m = EITHER_SECTION.exec(ix.text(p));
    if (!m) continue;
    const part = partAt(p), of = [m[1]!, m[2]!].map((key) => questions.filter((q) => q.part === part && at(q, "section")?.key === key).map((q) => q.q));
    if (of.every((g) => g.length)) { out.push({ part, k: 1, of }); break; }   // (its own paper's: AH Latin's Translating numbers its sections too)
  }
  const at0 = SECTIONS.test(ix.text(0)) ? 0 : text.findIndex((t) => SECTIONS.test(t));   // (AH Classical Studies' cover: "Choose ONE
  if (at0 >= 0) {                                   //  section."; Latin's, "Choose TWO sections": its part's)
    const part = partAt(at0), of = groupsBy(questions.filter((q) => q.part === part), "section"), k = COUNTS[SECTIONS.exec(ix.text(at0))![1]!.toUpperCase()]!;
    if (of.length > k) out.push({ part, k, of });
  }
  const seenOut = new Set<string>();
  return out.filter((c) => { const k = JSON.stringify(c); if (seenOut.has(k)) return false; seenOut.add(k); return true; });
}

/** a question offering one of its lettered parts (a) or (b) (or (c), (d), …), an "OR" alone on its line between them */
export function orBetweenParts(ix: IxDoc, q: Question): boolean {
  if (!q.regions.some((r) => /\bOR\b/.test(ix.text(r.page)))) return false;
  const lines = q.regions.flatMap((r) => linesOf(ix.page(r.page)).filter((l) => r.rect[1] - 4 <= l.y && l.y < r.rect[3])
    .map((l) => l.words.filter((w) => !w.furn && w.box[0] < ix.page(r.page).w * 0.85).map((w) => w.text).join(" ").trim()));
  const partAt = (l: string) => /^(?:(?:Question\s+)?\p{Nd}{1,2}\.?\s*)?\(([a-z])\)(?:\s|$)/iu.exec(l)?.[1]?.toLowerCase() ?? null;
  const parts = lines.flatMap((l, i) => { const k = partAt(l); return k ? [{ k, i }] : []; });
  if (parts.length < 2 || parts[0]!.k !== "a") return false;
  if (new Set(parts.map((x) => x.k)).size !== parts.length) return false;
  for (let j = 0; j < parts.length; j++) if (parts[j]!.k !== String.fromCharCode(97 + j)) return false;
  return parts.slice(0, -1).every((a, j) => lines.slice(a.i + 1, parts[j + 1]!.i).includes("OR"));
}
