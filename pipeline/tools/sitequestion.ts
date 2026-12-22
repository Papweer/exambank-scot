// A question as the site gets it (docs/converter/5_assembly.md, "The site export"): the
// development export's question with its classification (each marked part's labels and the command words it asks with,
// the question's labels from its parts'), its parts' givens as runs and, in a course answered in a separate booklet,
// each part's space there; its index entry; its words for search.
//   labelsOf(entry) -> the question's labels from its parts' (classification fields.md)
//   commandWords(family) -> {ask(piece): the command words its own text asks with, in the family's order; order}
//   siteQuestion(entry, dev, ask, booklet, formulas) -> the site's question (dev changed in place; formulas: the course
//     sets them, so a given's $…$ is one)
//   indexEntry(entry, q, section) -> its index.json entry
//   pieceWords(q, drawn) -> its words for search, a piece at a time;  searchWords(questions) -> the course's

import { vocabulary } from "../core/vocabulary.ts";
import { isAlternative } from "../index/labels.ts";
import { SYMBOL_TEX } from "../maths/latex.ts";

type Json = Record<string, any>;

/** a marked part in a classification file (shared/classification/fields.md) */
interface ClassPart {
  label: string; marks: number; topic?: string; secondary_topics?: string[]; skills?: string[]; kind?: string; relationships?: string[];
  depends_on?: string[]; given?: string; routine?: boolean; challenging?: boolean; material?: "uses" | "helps" | "context";
}
/** a question of a classification file, with what the catalogue adds: its paper ("<folder>_<year>_paper"), id and the
 *  sources of its identical copies (also_in: each as a question's `source`, its label left to the site) */
export interface Entry {
  part: number; q: number; type: "mcq" | "written"; marks: number; parts: ClassPart[]; on_course?: string; course_note?: string; dated?: boolean; dated_note?: string;
  paper: string; id: string; also_in: { paper: string; section: string; q: number }[];
}
export interface Labels {
  unit?: string; kind?: string; topics?: string[]; relationships?: string[]; routine?: boolean; challenging?: boolean; material?: ClassPart["material"];
}

/** the first key with the most (the first of equals) */
const most = (m: Map<string, number>): string => {
  let best = "", n = -Infinity;
  for (const [k, v] of m) if (v > n) { best = k; n = v; }
  return best;
};

/** a question's labels from its parts': its topics and skills, the content unit and the kind with most marks, every
 *  relationship; routine, challenging and material only for a question that is one part, as its part's ({} when
 *  unlabelled) */
export function labelsOf(e: Entry): Labels {
  const parts = e.parts.filter((p) => p.topic !== undefined);
  if (!parts.length) return {};
  const units = new Map<string, number>(), kinds = new Map<string, number>();
  for (const p of parts) {
    const u = p.topic!.split(".")[0]!;
    units.set(u, (units.get(u) ?? 0) + p.marks);
    kinds.set(p.kind!, (kinds.get(p.kind!) ?? 0) + p.marks);
  }
  const content = new Map([...units].filter(([u]) => u !== "SKILLS"));
  const one = e.parts.length === 1 && e.parts[0]!.label === "q";
  return { unit: most(content.size ? content : units), kind: most(kinds),
    topics: [...new Set(parts.flatMap((p) => [p.topic!, ...(p.secondary_topics ?? []), ...(p.skills ?? [])]))],
    relationships: [...new Set(parts.flatMap((p) => p.relationships ?? []))],
    ...(one ? { routine: parts[0]!.routine, challenging: parts[0]!.challenging, ...(parts[0]!.material ? { material: parts[0]!.material } : {}) } : {}) };
}

const SUP: Record<string, string> = Object.fromEntries([..."⁰¹²³⁴⁵⁶⁷⁸⁹⁻⁺"].map((c, i) => [c, "0123456789−+"[i]!]));

const SCRIPT = /([\^_])(?:\{([^{}]*)\}|([−+-]?[A-Za-z0-9]+))/y;

/** a given (plain text, powers as superscript characters, ^x or ^{…}, subscripts as _x or _{…}, formulas as $LaTeX$) as
 *  runs: a formula a run of its own, {tex}, which the export typesets into the question's maths (export-site.ts); the
 *  script rules only outside one ("R_{A}", "log_3(x)", "f^{-1}(x)", "m^{3}" in the classification's words). A course whose
 *  papers set no formulas (course.json "formulas": false) has none in its givens: its "$" and "_" are the text's (AH
 *  Computing Science's PHP, "$query", "mysqli_query") */
export function givenRuns(text: string, formulas = true): Json[] {
  const runs: Json[] = [];
  const add = (c: string, kind: "" | "sup" | "sub"): void => {
    const last = runs.at(-1);
    if (last && last.s !== undefined && (last.sup ? "sup" : last.sub ? "sub" : "") === kind) last.s += c;
    else runs.push({ s: c, ...(kind ? { [kind]: 1 } : {}) });
  };
  for (const part of formulas ? text.split(/(\$[^$]+\$)/) : [text]) {
    if (formulas && part.length > 2 && part.startsWith("$") && part.endsWith("$")) { runs.push({ tex: part.slice(1, -1) }); continue; }
    const cs = [...part];
    for (let k = 0; k < cs.length; k++) {
      let c = cs[k]!, kind: "" | "sup" | "sub" = "";
      if (formulas && (c === "_" || (c === "^" && cs[k + 1] === "{"))) {
        SCRIPT.lastIndex = cs.slice(0, k).join("").length;
        const m = SCRIPT.exec(part);
        if (m) {
          add((m[2] ?? m[3]!).replace(/-/g, c === "^" ? "−" : "-"), c === "^" ? "sup" : "sub");
          k += [...m[0]].length - 1;
          continue;
        }
      }
      if (c === "^" && k + 1 < cs.length) { k++; c = cs[k]!; kind = "sup"; } else if (SUP[c]) { c = SUP[c]!; kind = "sup"; }
      add(c, kind);
    }
  }
  return runs;
}

/** a piece's sentences: its text objects' paragraphs, and those inside figures that are whole sentences (the question's
 *  words a figure took as labels, "Calculate:"), never a label or an option's content */
function sentences(objs: readonly Json[], inFigure = false, out: string[] = []): string[] {
  for (const o of objs) {
    if (o.t === "text") {
      for (const para of o.paras) {
        const text = para.runs.map((r: Json) => r.s || r.tex || " ").join("").replace(/\s+/g, " ").trim();
        for (const s of text.split(/(?<=[.?!:;])\s+/)) if (s && (!inFigure || ".:?".includes(s.at(-1)!))) out.push(s);
      }
    } else if (o.t === "group" && o.role !== "option") sentences(o.children, true, out);
  }
  return out;
}

/** the command words a piece's own text asks with (vocabulary.json `commands`: a task verb at a sentence's start or after
 *  a lead-in; in a sentence with none so, "Use … to <verb>" or a lead-in phrase with no comma before it), in the family's
 *  order */
export function commandWords(family: string): { ask: (piece: Json | undefined) => string[]; order: string[] } {
  const c = vocabulary().commands, fam = c.families[family] ?? c.families.sciences!;
  const verb = fam.verbs.map(([name, w]) => `(?<${name}>${w})`).join("|"), after = [...c.after, ...(fam.after ?? [])].join("|");
  const at = new RegExp(`(?:^|${after})(?:${verb})\\b`, "gi");
  const use = new RegExp(`^(?:use|using)\\b[^.,]*?\\bto (?:${verb})\\b`, "i"), led = new RegExp(`^(?:using|by|on|for)\\b[^,]*?\\b(?:${verb})\\b`, "i");
  const named = (m: RegExpMatchArray) => Object.entries(m.groups ?? {}).find(([, v]) => v !== undefined)?.[0];
  const order = fam.verbs.map(([name]) => name);
  return { order, ask: (piece) => {
    const found = new Set<string>();
    for (const s of sentences(piece?.objects ?? [])) {
      const ms = [...s.matchAll(at)];
      if (!ms.length) { const m = use.exec(s) ?? led.exec(s); if (m) ms.push(m); }
      for (const m of ms) { const n = named(m); if (n) found.add(n); }
    }
    return order.filter((n) => found.has(n));
  } };
}

/** a course answered in a separate booklet (course.json "answers": "booklet"): its answer_space.json and the most space a
 *  part takes there, a page's writing area */
export interface Booklet { spaces: Record<string, Record<string, number>>; per_mark: number | null }
const PAGE_SPACE = 690.0;

/** a marked part's space in the booklet: the SQA's booklet's where it is published, else its marks at the booklets'
 *  space a mark ("q": a question that is one part) */
function bookletSpace(b: Booklet, id: string, label: string, marks: number | undefined): number | undefined {
  const got = b.spaces[id]?.[label];
  if (got !== undefined || !marks || b.per_mark === null) return got;
  return Math.min(PAGE_SPACE, Math.round(marks * b.per_mark * 10) / 10);
}

/** the site's question: the export's with its source label, classification and parts' metadata (a marked part's command
 *  words its own, else its nearest ancestor's: the stem's last) */
export function siteQuestion(e: Entry, labels: Labels, q: Json, ask: (piece: Json | undefined) => string[], order: readonly string[],
  booklet: Booklet | null, formulas = true, lettered = false): Json {
  const own = new Map(Object.entries(q.pieces as Json).map(([key, piece]) => [key, ask(piece)]));
  const parent = new Map((q.parts as Json[]).map((p) => [p.label as string, (p.parent as string | undefined) ?? "stem"]));
  const asked = (label: string | undefined): string[] => {
    while (label && !own.get(label)?.length) label = parent.get(label);
    return (label && own.get(label)) || [];
  };
  const marked = new Map(e.parts.map((p) => [p.label, p]));
  const alts = e.parts.length && (lettered || e.parts.every((p) => isAlternative(p.label))) ? [...new Set(e.parts.map((p) => p.label.split(".")[0]!))] : [];   // (lettered:
                                                    // the index's "(a) OR (b)" alternatives, N5 History 2022-23)
  if (alts.length > 1) q.alternatives = alts;     // (a candidate answers one: the question's marks are one's, docs/format.md)
  q.parts = (q.parts as Json[]).map((p) => {
    const m = marked.get(p.label), space = booklet ? bookletSpace(booklet, e.id, p.label, m?.marks) : p.space;
    const { space: _s, space_style: ruled, marks: _m, ...rest } = p;
    return { ...rest, marks: m?.marks ?? null, ...(space !== undefined ? { space } : {}), ...(ruled && !booklet ? { space_style: ruled } : {}),
      meta: { topic: m?.topic ?? null, ...(m?.secondary_topics?.length ? { secondary_topics: m.secondary_topics } : {}), skills: m?.skills ?? [], kind: m?.kind ?? null, formulas: m?.relationships ?? [],
        routine: m?.routine ?? null, challenging: m?.challenging ?? null, commands: m?.marks ? asked(p.label) : [], ...(m?.material ? { material: m.material } : {}) },
      ...(m?.depends_on?.length ? { depends_on: m.depends_on } : {}), ...(m?.given ? { given: givenRuns(m.given, formulas) } : {}) };
  });
  const whole = e.parts.length === 1 && e.parts[0]!.label === "q";   // (marked as one, its printed parts together: Higher
  if (booklet && (!q.parts.length || whole) && q.type === "written") {   //  Geography's "(a) …, and (b) …"; or one part: its own space)
    delete q.space; delete q.space_style;
    const space = bookletSpace(booklet, e.id, "q", e.marks);
    if (space !== undefined) q.space = space;
  }
  const asks = new Set<string>(q.parts.length ? q.parts.flatMap((p: Json) => p.meta.commands) : asked("stem"));
  q.meta = { unit: labels.unit ?? null, topics: labels.topics ?? [], kind: labels.kind ?? null,
    ...(labels.routine !== undefined ? { routine: labels.routine } : {}),
    ...(labels.challenging !== undefined ? { challenging: labels.challenging } : {}), ...(labels.material ? { material: labels.material } : {}),
    in_spec: e.on_course ?? null, spec_notes: e.course_note ?? null, formulas: labels.relationships ?? [],
    commands: order.filter((c) => asks.has(c)), ...(e.dated ? { dated_note: e.dated_note ?? "" } : {}) };
  return q;
}

export function indexEntry(e: Entry, q: Json, section: string): Json {
  return { id: e.id, source: q.source, also_in: e.also_in, type: q.type, section, marks: q.marks, ...q.meta, answer: q.answer ?? null,
    ...(q.alternatives ? { alternatives: q.alternatives } : {}), ...(q.criteria ? { criteria: q.criteria } : {}), ...(q.pegs ? { pegs: q.pegs } : {}), ...(q.units ? { units: q.units } : {}),
    parts:(q.parts as Json[]).map((p) => ({ label: p.label, parent: p.parent ?? null, marks: p.marks, space: p.space ?? null, ...p.meta,
      depends_on: p.depends_on ?? [], given: p.given ?? null })) };
}

/** a piece's keys in reading order: the stem, then the parts', then any other (sorted) */
function pieceOrder(q: Json, of: Json): string[] {
  const order = ["stem", "q", ...(q.parts as Json[]).map((p) => p.label as string)], rank = (k: string) => { const i = order.indexOf(k); return i < 0 ? order.length : i; };
  return Object.keys(of).sort((a, b) => rank(a) - rank(b) || (a < b ? -1 : a > b ? 1 : 0));
}

const GREEK = "alpha beta gamma delta epsilon zeta eta theta iota kappa lambda mu nu xi omicron pi rho sigma tau upsilon phi chi psi omega".split(" ");
const LETTERS: Readonly<Record<string, string>> = {
  ...Object.fromEntries(GREEK.map((g, k) => [g, String.fromCodePoint(0x3b1 + k + (k >= 17 ? 1 : 0))])),   // (α…ω, skipping final ς)
  ...Object.fromEntries(GREEK.map((g, k) => [g[0]!.toUpperCase() + g.slice(1), String.fromCodePoint(0x391 + k + (k >= 17 ? 1 : 0))])),
  varepsilon: "ε", vartheta: "θ", varphi: "φ", varrho: "ρ", varsigma: "ς", varpi: "π", ell: "ℓ", cdot: "·", vert: "|", surd: "√", caret: "^",
  ...Object.fromEntries(Object.entries(SYMBOL_TEX).filter(([, t]) => /^\\[A-Za-z]+$/.test(t)).map(([c, t]) => [t.slice(1), c])),   // (the converter's own
};                                                                                                            //  table, read backwards)
const SPACING = new Set(["left", "right", "big", "Big", "bigg", "Bigg", "bigl", "bigr", "Bigl", "Bigr", "biggl", "biggr", "Biggl", "Biggr", "large", "Large", "LARGE", "huge", "Huge",
  "displaystyle", "textstyle", "scriptstyle", "limits", "nolimits", "quad"]);
const CONTENT = new Set(["mathrm", "mathit", "mathbf", "mathsf", "mathtt", "mathbb", "mathop", "boldsymbol", "operatorname", "text", "textrm", "textit",
  "bar", "vec", "hat", "dot", "ddot", "tilde", "overline", "underline", "overrightarrow", "widehat", "cancel", "boxed"]);

/** a formula's LaTeX as the words and signs a search finds and a snippet shows: a fraction a/b (a side bracketed unless
 *  it is one word: \dfrac{dy}{dx} is dy/dx), a root √, a power ^, a command its character, an environment's name, its
 *  alignment marks and the sizing commands left out (AH Mathematics' "pmatrix 2 & 0") */
export function texWords(tex: string): string {
  let i = 0;
  const wrap = (a: string) => (/^[\p{L}\p{N}.·′']+$/u.test(a) ? a : `(${a.trim()})`);
  const group = (): string => {
    while (tex[i] === " ") i++;
    if (tex[i] !== "{") return token();
    i++;
    let out = "";
    while (i < tex.length && tex[i] !== "}") out += token();
    i++;
    return out;
  };
  const token = (): string => {
    const c = tex[i]!;
    if (c === "{") return group();
    if (c === "^") { i++; const a = group(); return a === "∘" ? "°" : `^${wrap(a)}`; }
    if (c === "_") { i++; return group(); }
    if (c === "&" || c === "~") { i++; return " "; }
    if (c !== "\\") { i++; return c; }
    const m = /^\\([A-Za-z]+|.)/.exec(tex.slice(i))!, name = m[1]!;
    i += m[0].length;
    if (name === "frac" || name === "dfrac" || name === "tfrac" || name === "cfrac") { const a = group(), b = group(); return `${wrap(a)}/${wrap(b)}`; }
    if (name === "sqrt") { if (tex[i] === "[") i = tex.indexOf("]", i) + 1; return `√${wrap(group())}`; }
    if (name === "begin" || name === "end") { group(); if (tex[i] === "{") group(); return " "; }
    if (name === "\\") { if (tex[i] === "[") i = tex.indexOf("]", i) + 1; return "; "; }
    if (name === "xrightarrow") return `→${group()}`;
    if (name === "kern") { i += /^-?[\d.]+[a-z]*/.exec(tex.slice(i))?.[0].length ?? 0; return ""; }   // (what it sets, no words: the printer's)
    if (name === "rule") { if (tex[i] === "[") i = tex.indexOf("]", i) + 1; group(); group(); return ""; }
    if (name === "tallint" || name === "symint") { group(); return "∫"; }
    if (name === "prescript") { const up = group(), down = group(); return `${up}${down} ${group()}`.trim(); }
    if (SPACING.has(name)) return "";
    if (CONTENT.has(name)) return group();
    if (Object.hasOwn(LETTERS, name)) return LETTERS[name]!;
    if (name.length === 1) return /[A-Za-z]/.test(name) ? "" : name === "," || name === ";" || name === ":" || name === "!" || name === " " ? " " : name;
    return ` ${name} `;                                 // (a function's name: sin, log)
  };
  let out = "";
  while (i < tex.length) out += token();
  return out.replace(/\s+/g, " ").trim();
}

/** a paragraph's words: a run holds its own spaces, so runs meet as printed ("I" + "n your", "CO" + "2", "part (" + a
 *  formula), a space only where a line ends or a tab stands. A number raised on a number is a power, written as a
 *  formula's is ("10^8", never "108"); other raised runs read as typed ("cm3", "Cu2+", "1st") */
function runWords(runs: readonly Json[]): string {
  let out = "";
  runs.forEach((r, k) => {
    const before = runs[k - 1];
    if (r.lb || r.br || r.tab) out += " ";
    else if (r.s) out += (r.sup && !before?.sup && !before?.sub && /\p{Nd}$/u.test(out) && /^[\p{Nd}+\-−–]/u.test(r.s) ? "^" : "") + r.s;
    else out += texWords(r.tex ?? "");
  });
  return out;
}

/** a question's words, for search, a piece at a time ([key, words], those with none left out): its text runs and its
 *  formulas as words (texWords), stem and parts in order, then its marking scheme's rows (not its header). drawn: {key:
 *  words the piece prints as drawings} ("": the question's), each after its piece's own */
export function pieceWords(q: Json, drawn: ReadonlyMap<string, string> = new Map()): [string, string][] {
  const read = (piece: Json): string => {
    const out: string[] = [];
    const walk = (objs: readonly Json[]) => {
      for (const o of objs) {
        for (const para of o.paras ?? []) out.push(runWords(para.runs));
        walk(o.children ?? []);
        for (const cell of o.cells ?? []) walk(cell.children);
      }
    };
    walk(piece.objects ?? []);
    return out.join(" ");
  };
  const tidy = (s: string) => s.replace(/[\ufe00-\ufe0f]/g, "").replace(/\s+/g, " ").trim();   // (a sign's second width, "90°" + U+FE00, found as typed)
  const list = (frames: Json, own: boolean) => pieceOrder(q, frames).map((k): [string, string] => [k, tidy(`${read(frames[k])} ${(own && drawn.get(k)) || ""}`)]);
  return [...list(q.pieces, true), ...list(q.ms ?? {}, false), ["", drawn.get("") ?? ""] as [string, string]].filter(([, w]) => w);
}

/** what a course's search reads: words, each question's own ({id: words}), and shared, the texts they are asked about,
 *  each once: a sheet's words, and a source's that several questions of its paper show ({texts: [{k: "supp:<n>" or its
 *  piece's key, s: words}], of: {id: their places in texts}}; null: none). A source only one question shows is its own */
export function searchWords(questions: readonly { id: string; paper: string; pieces: readonly [string, string][]; sheets?: readonly { n: string; words: string }[] }[]):
  { words: Record<string, string>; shared: { texts: { k: string; s: string }[]; of: Record<string, number[]> } | null } {
  const source = (k: string) => k.startsWith("source:"), shows = new Map<string, number>(), places = new Map<string, number>();
  const words: Record<string, string> = {}, texts: { k: string; s: string }[] = [], of: Record<string, number[]> = {};
  for (const { paper, pieces } of questions) for (const [k, w] of pieces) if (source(k)) shows.set(`${paper}|${k}|${w}`, (shows.get(`${paper}|${k}|${w}`) ?? 0) + 1);
  for (const { id, paper, pieces, sheets = [] } of questions) {
    const apart = ([k, w]: readonly [string, string]) => source(k) && shows.get(`${paper}|${k}|${w}`)! > 1;
    words[id] = pieces.filter((p) => !apart(p)).map(([, w]) => w).join(" ");
    const mine = [...pieces.filter(apart), ...sheets.filter((s) => s.words).map((s): [string, string] => [`supp:${s.n}`, s.words])].map(([k, w]) => {
      const key = `${paper}|${k}|${w}`;
      if (!places.has(key)) places.set(key, texts.push({ k, s: w }) - 1);
      return places.get(key)!;
    });
    if (mine.length) of[id] = mine;
  }
  return { words, shared: texts.length ? { texts, of } : null };
}
