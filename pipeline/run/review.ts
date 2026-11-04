// The review list (docs/converter/6_checks.md, "The review list"): per exported question, why each
// side still needs a look, and each side's digest, so a verdict can say what it judged.
//   sideDigest(q, side) -> hex: what the side shows, frame by frame (each object's kind, its text, its box to 1 pt (a
//     text's width only where it is justified: else it shows nothing; each paragraph's alignment), a
//     slot's kind and part, a table's rules and a shape's stroke, fill and dash, a frame's max mark; a figure by its
//     box: the two writers' files differ in bytes, their look is the comparison's). Sub-point noise leaves it; a moved
//     line, a changed word, a re-set size, a moved figure or a rule lost or thickened changes it.
//   sideContent(q, side): what the digest covers, for a look at what changed
//   reviewEntry(q, work, reports, compared) -> the review page's row: {id, type, marks, paper, ms, reset, todo: {side:
//     {why, marks?, malformed?, digest}}}; a side with no reason and nothing malformed is cleared, re-set or not (the
//     maintainer, 2026-10-27: of Higher CS's judged re-set sides so cleared, 186 marked OK, 3 wrong)
// Malformed, apart (the user, 2026-10-25: what a reader sees broken, not spacing or sizes): formulas the maths check
// finds malformed, items lost or doubled, the export's and structure's failures, a formula not drawn, a picture drawn
// empty, and the comparison's collisions (a text or formula drawn across a line its print does not touch: a fraction's
// bar read apart, the formula set through it). Not re-setting's overlaps: boxes meeting, a power beside its letter as
// often as anything broken (AH Maths, 2026-10-25: 28 sides by them alone, most of them looking right).
// The reasons: a check not run; coverage's items and the paper's totals, marks or neighbours; the
// layout check's lines where nothing compares them; the structure's and the re-setting's failures; paragraphs re-set
// and re-broken, labels shrunk to fit; the comparison's failures (a house paper's words that fail leave its objects not cleared; elsewhere
// words, pictures, collisions, slots, overruns, rules and formulas are what the eye should check), or not compared; texts whose
// raised full stop (a decimal point) is drawn as a middle dot; on a side open for any of these, figures with labels far off or
// long. A reason with a place is marked there: a line found by its text, an object by its id, a box in its frame.

import crypto from "node:crypto";
import { canonical } from "../core/json.ts";
import { layout, metrics } from "../core/site.ts";
import { walk } from "../../site/js/core/frame.js";
import { addMaths } from "../../site/js/core/maths.js";
import type { Section, Style as LayoutStyle } from "../../site/js/core/layout.js";
import type { ExportFrame, ExportObj as Obj, ExportQuestion as Question, ExportRun as Run, MergedFrame, Work, WorkObject } from "../assemble/exported.ts";
import type { Report, StageFailure } from "./stages.ts";
import { r2 } from "../core/geom.ts";

type Frame = ExportFrame | MergedFrame;
export interface Mark { piece: string; box: number[]; title: string }
type Check = { bad: { id: string; why: string; box: number[]; malformed?: true }[] };
type Compared = { frames: Record<string, { words?: Check; pictures?: Check; collisions?: Check; slots?: Check; overrun?: Check; lines?: Check; formulas?: Check }> };
export interface SideTodo { why: string[]; marks?: Mark[]; digest: string; kinds: string[]; malformed?: string[] }   // (malformed:
                                    // what a reader sees broken, the review's first look: the user, 2026-10-25)
export interface ReviewEntry { id: string; type?: string; marks?: number; paper: string; ms?: string; reset: Record<string, boolean>; todo: Record<string, SideTodo> }

const VISIBLE = ["b", "i", "u", "sup", "sub", "size", "color", "font", "sx", "sy",   // (tracking is invisible by design)
  "eq", "ss", "ss2", "fs", "rel", "bin", "num", "vec", "arrow", "digits", "letters", "word", "dy"] as const;   // (a formula's own settings)

/** the frames a side shows, by key: the paper's pieces; the scheme's frames and its header. In the export's order
 *  (keys sorted), so a question as converted and as read back from its file (the comparison's) give one review entry */
export const framesOf = (q: Question, side: "paper" | "ms"): Record<string, Frame> => {
  const frames = side === "paper" ? q.pieces ?? {} : { ...(q.ms ?? {}), ...(q.ms_head ? { head: q.ms_head } : {}) };
  return Object.fromEntries(Object.keys(frames).sort().map((k) => [k, frames[k]!]));
};

function seen(o: Obj): unknown {
  const box = [o.x, o.y, (o.x ?? 0) + (o.w ?? 0), (o.y ?? 0) + (o.h ?? 0)].map((v) => Math.round(v ?? 0));
  const kids = (xs: readonly Obj[] | undefined) => [...(xs ?? [])].map(seen).sort((a, b) => (canonical(a) < canonical(b) ? -1 : 1));
  switch (o.t) {
    case "text": return ["text", box.slice(0, (o.paras ?? []).some((p) => p.align) ? 3 : 2), o.size ?? null, o.rot ?? null, (o.paras ?? []).map((p) => [p.align ?? null, ...p.runs.map((r) =>
      r.lb || r.br ? "/" : r.tab ? "\t" : [r.s ?? null, r.tex ?? null, ...VISIBLE.map((k) => r[k] ?? null)])])];   // (its width shows only justified)
    case "slot": return ["slot", box.slice(0, 2), o.k, o.part ?? null];
    case "table": return ["table", box.slice(0, 2), (o.cols ?? []).map(Math.round), (o.rows ?? []).map(Math.round), (o.cells ?? []).map((c) => [c.r, c.c, c.rs ?? 1, c.cs ?? 1, kids(c.children)]),
      o.rules ?? null, o.stroke ?? null];             // (its rules as written: their widths the PDF's, to 0.01 pt)
    case "shape": return ["shape", o.k ?? null, box, o.stroke ?? null, o.fill ?? null, o.color ?? null, o.dash ?? null, o.cap ?? null];
    case "group": return [o.role === "figure" ? "figure" : "group", box, kids((o.children ?? []).filter((c) => c.t !== "img"))];
    default: return [o.t, o.k ?? null, box];
  }
}

/** what a side's digest covers, frame by frame (for a look at what changed), and what the side tells beside them: its
 *  parts' marks and spaces, the question's marks, key and space, and the entries of its style its runs read (its size
 *  and spacing; the scripts' where a run is one), not the whole style, which would reopen sides on any drift (audit
 *  : marks, the key, a subscript's size and a formula's settings changed under verdicts that held) */
export function sideContent(q: Question, side: "paper" | "ms"): unknown[] {
  const style = (side === "paper" ? q.style : q.ms_style) as unknown as Record<string, unknown> | undefined, runs: Run[] = [];
  for (const f of Object.values(framesOf(q, side))) for (const [o] of walk(f.objects ?? [])) for (const p of o.paras ?? []) runs.push(...p.runs);
  const out: unknown[] = [["question", q.marks ?? null, q.answer ?? null, q.space ?? null, (q.parts ?? []).map((p) => [p.label, p.marks ?? null, p.space ?? null]),
    ["size", "lf", "ps", ...(runs.some((r) => r.sup) ? ["sup"] : []), ...(runs.some((r) => r.sub) ? ["sub"] : [])].map((k) => style?.[k] ?? null)]];
  for (const [key, f] of Object.entries(framesOf(q, side))) {
    out.push([key, f.marks ?? null, [...(f.objects ?? [])].map(seen).sort((a, b) => (canonical(a) < canonical(b) ? -1 : 1)),
      (f.spaces ?? []).map((s) => [s.k, Math.round(s.y), Math.round(s.h)])]);
  }
  return out;
}

export const sideDigest = (q: Question, side: "paper" | "ms"): string => crypto.createHash("sha256").update(canonical(sideContent(q, side))).digest("hex").slice(0, 16);

/** a reason's kind: its words without its measures and the texts it quotes, which move on every run */
export const kindOf = (why: string): string => why.replace(/"[^"]*"/g, '"…"').replace(/[-+]?\d+(?:\.\d+)?/g, "N");
/** a side's reasons' kinds, each a short hash, sorted: a verdict keeps them, and a kind not among them reopens it (audit
 *  : an OK verdict outranked every reason found after it) */
export const kindsOf = (why: readonly string[]): string[] => [...new Set(why.map((w) => crypto.createHash("sha256").update(kindOf(w)).digest("hex").slice(0, 6)))].sort();

/** where things are drawn on one side: each frame's text lines (placed by the layout model) and its objects' boxes */
class Places {
  private placed = new Map<string, { lines: { id: string; chars: string; box: number[] }[]; boxes: Map<string, number[]>; formulas: { tex: string; box: number[] }[] }>();
  private used = new Set<string>();
  private frames: Record<string, Frame>;
  private style: LayoutStyle;
  constructor(frames: Record<string, Frame>, style: LayoutStyle) { this.frames = frames; this.style = style; }

  private of(name: string) {
    let p = this.placed.get(name);
    if (p) return p;
    const reg = metrics("Regular"), a = reg.ascent / reg.upem, d = -reg.descent / reg.upem, lines: { id: string; chars: string; box: number[] }[] = [], boxes = new Map<string, number[]>();
    const formulas: { tex: string; box: number[] }[] = [];
    for (const [o, ox, oy] of walk(this.frames[name]?.objects ?? [])) {
      const x = ox + (o.x ?? 0), y = oy + (o.y ?? 0);
      if (o.t === "text" && o.id) {
        for (const ln of layout.place(o as Section, this.style)) {
          const sz = layout.lineSize(ln.runs.map((r) => r.run), this.style), base = y + ln.baseline;
          const box = [x + ln.x, base - a * sz, x + ln.x + ln.width, base + d * sz];
          lines.push({ id: o.id, chars: ln.runs.map((r) => (r.run as Run).s ?? "").join("").replace(/\s/g, ""), box });
          for (const r of ln.runs) { const tex = (r.run as Run).tex; if (tex !== undefined) formulas.push({ tex, box: [x + r.x, box[1]!, x + r.x + r.width, box[3]!] }); }   // (a run's x: its section's)
          const b = boxes.get(o.id);
          boxes.set(o.id, b ? [Math.min(b[0]!, box[0]!), Math.min(b[1]!, box[1]!), Math.max(b[2]!, box[2]!), Math.max(b[3]!, box[3]!)] : box);
        }
      } else if (o.id && o.w !== undefined && o.h !== undefined) boxes.set(o.id, [x, y, x + o.w, y + o.h]);
    }
    p = { lines, boxes, formulas };
    this.placed.set(name, p);
    return p;
  }

  private mark(piece: string, box: readonly number[], title: string): Mark[] { return [{ piece, box: box.map(r2), title }]; }

  /** a line a check names by its text (the first not yet marked), else the text it falls in */
  line(name: string | undefined, text: string, title: string): Mark[] {
    if (!name || !this.frames[name]) return [];
    const want = text.replace(/\s/g, ""), { lines, boxes } = this.of(name);
    for (const [k, l] of lines.entries()) if (want && l.chars.startsWith(want) && !this.used.has(`${name}:${k}`)) { this.used.add(`${name}:${k}`); return this.mark(name, l.box, title); }
    const whole = new Map<string, string>();
    for (const l of lines) whole.set(l.id, (whole.get(l.id) ?? "") + l.chars);
    const id = [...whole].find(([, c]) => want && c.includes(want))?.[0];
    return id ? this.mark(name, boxes.get(id)!, title) : [];
  }

  box(name: string | undefined, box: readonly number[], title: string): Mark[] { return name && this.frames[name] ? this.mark(name, box, title) : []; }

  /** a box on the printed page, where its frame's region (the one holding its middle) places it */
  printed(name: string | undefined, at: { page: number; box: number[] }, title: string): Mark[] {
    const b = at.box, cx = (b[0]! + b[2]!) / 2, cy = (b[1]! + b[3]!) / 2;
    const r = name ? this.frames[name]?.source?.find((s) => s.page === at.page && s.rect[0]! <= cx && cx <= s.rect[2]! && s.rect[1]! <= cy && cy <= s.rect[3]!) : undefined;
    return r ? this.mark(name!, [b[0]! - r.at[0]!, b[1]! - r.at[1]! + r.dy, b[2]! - r.at[0]!, b[3]! - r.at[1]! + r.dy], title) : [];
  }

  /** a formula a check names by its LaTeX (the first not yet marked), on its line, in the named frame */
  formula(name: string | undefined, tex: string, title: string): Mark[] {
    if (!name || !this.frames[name]) return [];
    const k = this.of(name).formulas.findIndex((f, n) => f.tex === tex && !this.used.has(`${name}:f${n}`));
    if (k < 0) return [];
    this.used.add(`${name}:f${k}`);
    return this.mark(name, this.of(name).formulas[k]!.box, title);
  }

  /** an object by its id, in the named frame or whichever has it */
  object(name: string | undefined, id: string, title: string): Mark[] {
    for (const n of name && this.frames[name] ? [name] : Object.keys(this.frames)) { const b = this.of(n).boxes.get(id); if (b) return this.mark(n, b, title); }
    return [];
  }
}

const plural = (n: number, w: string) => `${n} ${w}${n === 1 ? "" : "s"}`;
const CHECKS = ["coverage", "layout", "spacing", "structure", "reset"] as const;
const NAMED = 3;                    // formulas a maths reason names (its LaTeX and its measure), the rest marked only

type Reviewed = { objects?: Record<string, Pick<WorkObject, "far" | "long" | "raised">>; reset?: Partial<Record<"paper" | "ms", ResetNotes>> };
type ResetNotes = Pick<NonNullable<NonNullable<Work["reset"]>["paper"]>, "rebroken" | "shrunk" | "squeezed" | "overlaps">;
/** a side's reasons as they are gathered: why it is listed, where on it, and what makes it malformed */
interface Reasons { why: string[]; marks: Mark[]; malformed: string[]; at: Places }

export function reviewEntry(q: Question, work: Reviewed, reports: ReadonlyMap<string, Report>, compared: unknown = null): ReviewEntry {
  const todo: Record<string, SideTodo> = {}, reset: Record<string, boolean> = {};
  if (q.maths) addMaths(q.maths);                       // (its formulas' boxes as the site sets them, so each mark is placed as the
                                                        //  page draws it, whoever asks: the comparison's are its own)
  const failed = [...reports.values()].flatMap((r) => r.failures.filter((f) => !f.side)   // (a stage that threw: no side, both sides')
    .map((f) => `conversion failed in ${r.stage}${f.at ? ` at ${f.at}` : ""}: ${f.message}`));
  for (const side of ["paper", "ms"] as const) {
    const frames = framesOf(q, side);
    if (!Object.keys(side === "paper" ? q.pieces ?? {} : q.ms ?? {}).length) continue;
    const out: Reasons = { why: [...failed], marks: [], malformed: [...failed], at: new Places(frames, (side === "paper" ? q.style : q.ms_style) ?? ({} as LayoutStyle)) };
    const isReset = !!work.reset?.[side];
    if (isReset) { const r = work.reset![side]!; reset[side] = !!(r.rebroken.length || r.shrunk.length || r.overlaps.length); }
    if (CHECKS.some((c) => !reports.has(c))) out.why.push("not checked");
    else checkReasons(out, side, reports, compared, isReset);
    if (isReset) resetReasons(out, work.reset![side]!);
    if (!compared) out.why.push("not compared");
    else comparisonReasons(out, side, compared as Compared, isReset);
    objectReasons(out, frames, work);
    const { why, marks, malformed } = out;
    todo[side] = { why, ...(marks.length ? { marks } : {}), ...(malformed.length ? { malformed } : {}), digest: sideDigest(q, side), kinds: kindsOf([...why, ...malformed]) };
  }
  return { id: q.id, type: q.type, marks: q.marks, paper: q.source.paper, ...(q.source.ms ? { ms: q.source.ms } : {}), reset, todo };
}

/** the checks' reasons: coverage, the layout and spacing checks, the maths check's formulas by their worst reason, and
 *  the export's, structure's and re-setting's failures */
function checkReasons(out: Reasons, side: "paper" | "ms", reports: ReadonlyMap<string, Report>, compared: unknown, isReset: boolean): void {
  const { why, marks, malformed, at } = out, mine = (r: Report | undefined) => (r?.failures ?? []).filter((f: StageFailure) => f.side === side);
  const cov = mine(reports.get("coverage")), items = cov.filter((f) => ["lost", "doubled", "unnamed"].includes(f.code)).length;
  if (items) why.push(`coverage: ${plural(items, "item")}`);
  const lost = cov.filter((f) => f.code === "lost" || f.code === "doubled").length;
  if (lost) malformed.push(`coverage: ${plural(lost, "item")} lost or doubled`);
  for (const f of cov.filter((x) => x.code === "furniture" || x.code === "border")) { why.push(`coverage: ${f.message}`); malformed.push(`coverage: ${f.message}`); }
  const ink = cov.filter((f) => f.code === "ink");    // (printed and lost before anything read it: content gone)
  if (ink.length) {
    why.push(`coverage: ${plural(ink.length, "piece")} of printed ink the reading lost`);
    for (const f of ink) { malformed.push(`coverage: ${f.message}`); if (f.printed) marks.push(...at.printed(f.piece, f.printed, `lost ink: ${f.message}`)); }
  }
  if (side === "paper" && cov.some((f) => ["outside", "totals"].includes(f.code))) why.push("coverage: the question's totals, marks or neighbours");
  const lines = compared && side === "paper" && !isReset ? [] : mine(reports.get("layout"));
  if (lines.length) {
    why.push(`layout: ${plural(lines.length, "line")} off`);
    for (const l of lines) marks.push(...at.line(l.piece, l.text ?? "", `layout check: ${l.message}`));
  }
  for (const l of mine(reports.get("spacing"))) { why.push(l.message); marks.push(...at.line(l.piece, l.text ?? "", `spacing: ${l.message}`)); }
  const maths = mine(reports.get("maths"));        // (the maths check's formulas, by their worst reason: named, the first
  for (const [code, what] of [["maths-compile", "not compiling"], ["maths-structure", "set otherwise than read"], ["maths-place", "set off their print"], ["maths-look", "drawn unlike their print"], ["maths-fine", "drawn a little unlike their print"]] as const) {
    if (compared && code !== "maths-compile" && code !== "maths-structure") continue;   // (compared: the comparison's look and place
                                                                                      //  of what the page drew, one reason a formula)
    const fs = maths.filter((f) => f.code === code);                                 //  few, each marked)
    if (!fs.length) continue;
    const named = fs.slice(0, NAMED).map((f) => `${f.text ?? "?"} (${f.measure})`).join("; ");
    why.push(`maths: ${plural(fs.length, "formula")} ${what}: ${named}${fs.length > NAMED ? "; …" : ""}`);
    for (const f of fs) marks.push(...at.formula(f.piece, f.text ?? "", `maths: ${f.text ?? ""}: ${f.measure}`));
  }
  for (const f of maths.filter((m) => m.code === "maths-malformed")) {
    malformed.push(`${f.text ?? "a formula"}: ${f.measure}`);
  }
  const resets = new Set(mine(reports.get("reset")));
  for (const f of [...mine(reports.get("export")), ...cov.filter((x) => x.code === "foreign" || x.code === "overprinted"), ...mine(reports.get("structure")), ...resets]) {
    if (!resets.has(f)) malformed.push(f.message);   // (re-setting's: a text past its room, often a little, or objects' boxes
                                                     //  meeting, as often a power beside its letter; the collisions are by ink)
    why.push(f.message);
    marks.push(...(f.box ? at.box(f.piece, f.box, f.message) : (f.ids ?? []).flatMap((id) => at.object(f.piece, id, f.message))));
  }
}

/** what re-setting changed beside its failures: paragraphs re-broken, labels shrunk */
function resetReasons(out: Reasons, r: ResetNotes): void {
  for (const [ids, what, done] of [[r.rebroken, "paragraph", "re-broken"], [r.shrunk, "label", "shrunk to fit"]] as const) {
    if (!ids.length) continue;
    out.why.push(`re-set: ${plural(ids.length, what)} ${done}`);
    for (const id of ids) out.marks.push(...out.at.object(undefined, id, `re-set: this ${what} was ${done}`));
  }
  for (const id of r.squeezed) {
    out.why.push("re-set: justified lines set over each other");
    out.malformed.push(`re-set: ${id}'s justified lines are set over each other`);
    out.marks.push(...out.at.object(undefined, id, "re-set: these lines are set over each other"));
  }
}

/** the comparison's failures, each marked where it found it; its worst ones malformed by their flag */
function comparisonReasons(out: Reasons, side: "paper" | "ms", compared: Compared, isReset: boolean): void {
  const { why, marks, malformed, at } = out;
  const frames = Object.entries(compared.frames).filter(([k]) => k.startsWith(`${side}/`)).map(([k, c]) => [k.slice(side.length + 1), c] as const);
  const items = (kind: keyof Compared["frames"][string]) => frames.flatMap(([piece, c]) => (c[kind]?.bad ?? []).map((b) => [piece, b] as const));
  const words = items("words");
  if (side === "paper" && !isReset) { const ids = new Set(words.map(([, b]) => b.id)); if (ids.size) why.push(`comparison: ${plural(ids.size, "object")} not cleared`); }
  else if (words.length) why.push(`look: ${plural(words.length, "word")} drawn unlike the print`);
  for (const [piece, b] of words) marks.push(...at.box(piece, b.box, `comparison: ${b.why}`));
  for (const kind of ["formulas", "pictures", "overrun", "collisions"] as const) for (const [, b] of items(kind)) if (b.malformed) malformed.push(`look: ${b.why}`);
  for (const [kind, what] of [["pictures", "picture"], ["collisions", "text"], ["slots", "label"], ["overrun", "line"], ["lines", "rule"], ["formulas", "formula"]] as const) {
    const bad = items(kind);
    if (!bad.length) continue;
    why.push(`look: ${plural(bad.length, what)} ${{ pictures: "not drawn as printed", collisions: "running into a line", slots: "not as printed", overrun: "running past their text", lines: "drawn or left out unlike the print", formulas: "drawn unlike or away from the print" }[kind]}`);
    for (const [piece, b] of bad) marks.push(...at.box(piece, b.box, `look: ${b.why}`));
  }
}

/** what the export noted of its objects: texts with a raised full stop for a decimal point, figures with labels far
 *  off or of five words or more */
function objectReasons(out: Reasons, frames: ReturnType<typeof framesOf>, work: Reviewed): void {
  const { why, marks, at } = out;
  const where = (pred: (o: Obj, w: NonNullable<typeof work.objects>[string] | undefined) => boolean): [string, string][] =>   // (each object
    Object.entries(frames).flatMap(([name, f]) => [...walk(f.objects ?? [])].flatMap(([o]) => (o.id && pred(o, work.objects?.[o.id]) ? [[name, o.id] as [string, string]] : [])));   //  pred picks: its frame and id)
  const figure = (o: Obj) => o.t === "group" && o.role === "figure";
  const far = where((o, w) => figure(o) && !!w?.far), long = where((o, w) => figure(o) && !!w?.long), raised = where((o, w) => o.t === "text" && !!w?.raised);
  if (raised.length) { why.push(`printed: ${plural(raised.length, "text")} with a raised full stop for a decimal point, drawn as a middle dot`); for (const [n, id] of raised) marks.push(...at.object(n, id, "a decimal point printed as a raised full stop: drawn as the middle dot it stands for (does it fit?)")); }
  if (!why.length) return;                            // (a figure's labels hold no side open on their own: its words have passed, and 30 such sides judged
                                                      //  against the print were all right, their "long labels" boxed passages and tables: )
  if (far.length) { why.push(`figures: ${far.length} with labels far off`); for (const [n, id] of far) marks.push(...at.object(n, id, "figure: labels far from where they were printed")); }
  if (long.length) { why.push(`figures: ${plural(long.length, "label")} of five words or more`); for (const [n, id] of long) marks.push(...at.object(n, id, "figure label of five words or more: a sentence the figure took?")); }
}
