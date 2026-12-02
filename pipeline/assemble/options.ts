// Multiple-choice options (docs/converter/5_assembly.md, "Multiple-choice options"): a
// multiple-choice piece's options made groups, or a table's rows keyed by them. What each option holds is decided on
// the frame as printed (planOptions, before re-setting moves anything), the groups made of the objects as set
// (applyOptions, after: re-setting takes a text inside a group for a figure's label, and would scale the option whole);
// re-setting changes objects in place, so the plan's objects are the frame's.
//   planOptions(frame, keys) -> OptionsPlan;  applyOptions(frame, plan, style): frame.objects changed in place
// The letters (the course's, course.json "options") are the texts that are one of them alone, one of each, set in line
// (structure/options.ts chooseLetters: a letter elsewhere is a diagram's). Where they label a table's rows ("which row
// is correct?": the letters beside its rows, or in its first column) the table gets `rowkeys` and each letter becomes
// a key slot where it printed. Otherwise each letter becomes an option group's key slot, the group holding what is set
// after it up to the next option: an object belongs to the option whose letter is above it and to its left, the
// nearest such (options in a list, a row, a grid of graphs), by its middle; one set on a row of letters' line (covering
// most of a letter's height) and on no other goes with that row (a structural formula reaching up beside the option
// before: old Higher Chemistry 2009 Q22), and so do drawings that touch, set on one row as a whole (a structural formula
// drawn in pieces, its "O" over the option's line: old Higher Chemistry 2007 Q19).

import { r2, union, type Box } from "../core/geom.ts";
import { layout } from "../core/site.ts";
import type { Style } from "../structure/sections.ts";
import { chooseLetters, optionLetter, ROW, TOL } from "../structure/options.ts";
import { objectsOf, placed, type CellIR, type FrameIR, type ObjIR, type OptionIR, type SlotIR, type TableIR, type TextIR } from "./ir.ts";

const REACH = 0.6;                  // of a letter's height: an object covering this much of it is set on its line
const JOIN = 4.0;                   // pt: objects this close touch (a bond and the atom beside it)

export interface OptionsReport { kind: "groups" | "rowkeys" | "labels" | "ticks" | null; keys: string[] }   // (labels: its letters a diagram's or a
                                    // key's, each alone among its words, no list to group: Higher Biology 2022 Q11's mitochondrion)
interface OptionsPlan extends OptionsReport {
  letters: Map<TextIR, string>;     // each option's printed letter: its key slot
  table?: TableIR; rowkeys?: string[]; cells?: [CellIR, TextIR, string][];   // (row keys: by letters beside the rows, or in its cells)
  members: Map<ObjIR, string>;      // (groups: what each option holds)
}

const letterOf = (o: ObjIR, keys: string) => o.t === "text" && o.paras.length === 1 ? optionLetter(o.paras[0]!.runs.map((r) => r.s ?? "").join(""), keys) : null;

/** o covers most of letter l's height: it is set on l's line */
function reaches(o: { y: number; h: number }, l: TextIR): boolean {
  const top = l.y, bottom = l.y + l.h, h = bottom - top;
  return o.y <= top + REACH * h && Math.min(bottom, o.y + o.h) - Math.max(top, o.y) >= REACH * h;
}

/** the row of letters whose line o is set on, where it is one row (on more: a figure the options share): its y */
function rowOn(o: { y: number; h: number }, letters: readonly TextIR[]): number | null {
  const onto = letters.filter((l) => reaches(o, l)).map((l) => l.y);
  return onto.length && Math.max(...onto) - Math.min(...onto) <= ROW ? Math.max(...onto) : null;
}

/** a text a structural formula is drawn with: an atom or group, one word on one line ("CH₂OH", "O") */
const atom = (o: ObjIR) => o.t === "text" && o.paras.length === 1 && !o.paras[0]!.runs.some((r) => r.lb || r.br || /\s/.test(r.s?.trim() ?? ""));

/** drawings that touch, and the atoms they touch, as one (a structural formula: its bonds and its atoms; never text to
 *  text, which would join a paragraph's lines, or the stem with the first option): each one's row where the whole is set
 *  on one row of letters' line (glycerol's CH₂OH above its option's letter and below it: Higher Chemistry 2017 Q19); one
 *  starting on another row's line is that row's (old Higher Physics 2010 Q12, graph A's foot by graph B's top) */
function clusterRows(objs: readonly ObjIR[], letters: readonly TextIR[]): Map<ObjIR, number> {
  const figs = objs.filter((o) => o.t !== "slot" && (o.t !== "text" || atom(o))), parent = figs.map((_, i) => i);
  const find = (i: number): number => { while (parent[i] !== i) { parent[i] = parent[parent[i]!]!; i = parent[i]!; } return i; };
  const box = (o: ObjIR): Box => [o.x, o.y, o.x + o.w, o.y + o.h];
  figs.forEach((a, i) => {
    const ba = box(a);
    for (let j = i + 1; j < figs.length; j++) {
      const bb = box(figs[j]!);
      if (a.t === "text" && figs[j]!.t === "text") continue;
      if (ba[0] - JOIN <= bb[2] && bb[0] - JOIN <= ba[2] && ba[1] - JOIN <= bb[3] && bb[1] - JOIN <= ba[3]) parent[find(j)] = find(i);
    }
  });
  const clusters = new Map<number, ObjIR[]>(), out = new Map<ObjIR, number>();
  figs.forEach((o, i) => clusters.set(find(i), [...(clusters.get(find(i)) ?? []), o]));
  for (const members of clusters.values()) {
    if (members.length < 2) continue;
    const b = members.map(box).reduce((a, c) => union(a, c));
    const row = rowOn({ y: b[1], h: b[3] - b[1] }, letters);
    if (row === null) continue;
    for (const m of members) if (!letters.some((l) => Math.abs(l.y - row) > ROW && l.y - TOL <= m.y && m.y <= l.y + l.h)) out.set(m, row);
  }
  return out;
}

/** the letters beside a table's rows (or in its first column) -> rowkeys, or null */
function rowkeys(t: TableIR, letters: Record<string, TextIR>): string[] | null {
  const ys = [t.y];
  for (const h of t.rows) ys.push(ys[ys.length - 1]! + h);
  const keys = t.rows.map(() => "");
  for (const [k, o] of Object.entries(letters)) {
    const cy = o.y + o.h / 2, row = keys.findIndex((_, r) => ys[r]! - TOL <= cy && cy <= ys[r + 1]! + TOL);
    if (row < 0 || keys[row] || o.x > t.x + (t.cols[0] ?? 0) + TOL) return null;
    keys[row] = k;
  }
  return keys.filter(Boolean).sort().join("") === Object.keys(letters).sort().join("") ? keys : null;
}

/** letters printed in a table's first column, one per row -> rowkeys and the cells' letters, or null */
function cellKeys(t: TableIR, keys: string): { rowkeys: string[]; cells: [CellIR, TextIR, string][] } | null {
  const out = t.rows.map(() => ""), cells: [CellIR, TextIR, string][] = [];
  for (const cell of t.cells) {
    if (cell.c !== 0) continue;
    const ls = cell.children.filter((o) => letterOf(o, keys));
    if (ls.length === 1 && !out[cell.r]) { out[cell.r] = letterOf(ls[0]!, keys)!; cells.push([cell, ls[0] as TextIR, out[cell.r]!]); }
  }
  return out.filter(Boolean).sort().join("") === keys ? { rowkeys: out, cells } : null;
}

/** each letter stands alone among the frame's words */
function labelled(frame: FrameIR, keys: string): boolean {
  const words = new Set<string>();
  for (const [o] of objectsOf(frame.objects)) if (o.t === "text") for (const p of o.paras) for (const r of p.runs) for (const w of (r.s ?? "").split(/[\s,.;:()]+/)) words.add(w);
  return [...keys].every((l) => words.has(l));
}

export function planOptions(frame: FrameIR, keys: string): OptionsPlan {
  const objects = frame.objects, cands = objects.filter((o): o is TextIR => !!letterOf(o, keys)), none = { letters: new Map(), members: new Map() };
  if (!cands.length) {                                // (the letters inside a table: its rows are the options)
    for (const t of objects) if (t.t === "table") { const got = cellKeys(t, keys); if (got) return { ...none, kind: "rowkeys", keys: [...keys], table: t, ...got }; }
  }
  const chosen = chooseLetters(cands.map((o) => ({ key: letterOf(o, keys)!, x: o.x, y: o.y, o })), keys);
  if (!chosen) {
    const read = [...new Set(cands.map((o) => letterOf(o, keys)!))].sort();
    return { ...none, kind: !read.length && labelled(frame, keys) ? "labels" : null, keys: read };
  }
  const letters = Object.fromEntries(Object.entries(chosen).map(([k, l]) => [k, l.o])), keyed = new Map(Object.entries(letters).map(([k, l]) => [l, k]));
  for (const t of objects) if (t.t === "table") {
    const rk = rowkeys(t, letters);
    if (rk) return { ...none, kind: "rowkeys", keys: [...keys], letters: keyed, table: t, rowkeys: rk };
  }
  const ls = Object.values(letters), members = new Map<ObjIR, string>();
  const clustered = clusterRows(objects.filter((o) => !keyed.has(o as TextIR)), ls);
  for (const o of objects) {
    if (keyed.has(o as TextIR)) continue;
    const cy = o.y + o.h / 2, row = clustered.get(o) ?? rowOn(o, ls);
    const owners = [...keys].map((k) => [k, letters[k]!] as const).filter(([, l]) => l.x - TOL <= o.x && (row !== null ? Math.abs(l.y - row) <= ROW : l.y - TOL <= cy));
    if (!owners.length) continue;                     // (the stem's, above the options)
    const top = Math.max(...owners.map(([, l]) => l.y));   // (the nearest row of letters above, then its nearest letter on the left)
    members.set(o, owners.filter(([, l]) => l.y >= top - ROW).reduce((a, b) => (b[1].x > a[1].x ? b : a))[0]);
  }
  return { kind: "groups", keys: [...keys], letters: keyed, members };
}

/** each option's letter and the text of its option set on its line after it, the nearest: re-setting keeps the letter
 *  on that line, as its key slot is kept after (reset.ts; revised Higher Biology 2012 Q21's C and D, left over their
 *  texts as B's grew a line under them) */
export function optionLines(plan: OptionsPlan): Map<TextIR, TextIR> {
  const out = new Map<TextIR, TextIR>();
  if (plan.kind !== "groups") return out;
  for (const [l, k] of plan.letters) {
    const on = [...plan.members.entries()].filter(([o, m]) => m === k && o.t === "text" && o.x >= l.x + l.w - TOL && Math.abs(o.y - l.y) <= ROW);
    if (on.length) out.set(l, on.reduce((a, b) => (b[0].x < a[0].x ? b : a))[0] as TextIR);
  }
  return out;
}

export const TICK_BOX: readonly [number, number] = [18, 26];   // pt: a printed tick box's side
/** a tick-box question's options (a paper with no letters, course.json's series `ticks`): each box, in reading order,
 *  takes a letter of keys, never shown: `at`, the box where a tick is drawn; `box`, what a click takes, the box with what
 *  it labels (a list: its row to its words' end, or a table's edge; a row or grid of pictures: joined with the picture over it, or its share of the width under one
 *  image all share, from that image's top; with none, its share up to the row above, where words over a box are read). */
export interface Tick { key: string; at: Box; box: Box; text: string }
export function tickOptions(frame: FrameIR, squares: readonly Box[], keys: string): Tick[] {
  const rowOf = (b: Box) => Math.round(b[1] / ROW), sorted = [...squares].sort((a, b) => rowOf(a) - rowOf(b) || a[0] - b[0]);
  const list = new Set(sorted.map((b) => Math.round(b[0] / ROW))).size === 1, texts: [TextIR, number, number][] = [];
  const tables: Box[] = [], pictures: Box[] = [];
  for (const [o, x, y] of placed(frame.objects)) {   // (a table's cells' too: Higher Photography 2026 Q3's options, a row's two cells)
    if (o.t === "text") texts.push([o, x - o.x, y - o.y]);
    else if (o.t === "table") tables.push([x, y, x + o.cols.reduce((a, c) => a + c, 0), y + o.rows.reduce((a, c) => a + c, 0)]);
    else if (o.t === "group" && o.role === "figure" && Math.min(o.w, o.h) > TICK_BOX[1] + ROW) pictures.push([x, y, x + o.w, y + o.h]);   // (a box's own drawing is none)
  }
  return sorted.slice(0, keys.length).map((at, i) => {
    const rows = sorted.filter((b) => rowOf(b) === rowOf(at)), j = rows.indexOf(at), above = Math.max(0, ...sorted.filter((b) => rowOf(b) < rowOf(at)).map((b) => b[3]));
    const words = (b: Box) => texts.filter(([t, dx, dy]) => t.y + dy + t.h / 2 > b[1] && t.y + dy + t.h / 2 < b[3] && t.x + dx + 2 >= b[0] && t.x + dx < b[2]);
    const x0 = list || j === 0 ? at[0] : (rows[j - 1]![2] + at[0]) / 2, x1 = list ? frame.w : j === rows.length - 1 ? frame.w : (at[2] + rows[j + 1]![0]) / 2;
    const y0 = list ? at[1] : Math.max(above, at[1] - PICTURE_REACH);
    const over = list ? undefined : pictures.filter((p) => p[3] <= at[1] + ROW && p[3] > above && p[0] < x1 && p[2] > x0).sort((a, b) => b[3] - a[3])[0];   // (the nearest over it)
    const own = over && !rows.some((o) => o !== at && over[0] <= (o[0] + o[2]) / 2 && (o[0] + o[2]) / 2 <= over[2]);   // (no other box's: one image holding four, Higher Photography 2024 Q6, keeps the share)
    const on = words([x0, list ? at[1] - 2 : y0, x1, at[3] + 2]);
    const mid = (at[1] + at[3]) / 2, end = list ? Math.max(at[2], ...on.map(([t, dx]) => t.x + dx + t.w), ...tables.filter((t) => t[1] <= mid && mid <= t[3]).map((t) => t[2])) : x1;   // (a table's row: to its edge)
    return { key: keys[i]!, at, box: [r2(own ? Math.min(at[0], over[0]) : x0), r2(over ? over[1] : y0), r2(own ? Math.max(at[2], over[2]) : end), r2(at[3])] as Box, text: on.flatMap(([t]) => t.paras.flatMap((p) => p.runs.map((r) => r.s ?? ""))).join(" ") };
  });
}
const PICTURE_REACH = 260;          // pt: a picture a box stands under is no taller

/** the option a scheme's answer names: a letter of the ticks' own, or in words, its words the same or the start of them (a long option wrapped) */
export function tickAnswer(ticks: readonly Tick[], answer: string): string | null {
  if (ticks.some((t) => t.key === answer)) return answer;   // (a key given by hand: index_overrides.json's `key`)
  const plain = (s: string) => s.toLowerCase().replace(/[^\p{L}\p{N}]/gu, ""), a = plain(answer);
  const hit = ticks.filter((t) => plain(t.text) === a), near = hit.length ? hit : ticks.filter((t) => a && (plain(t.text).startsWith(a) || a.startsWith(plain(t.text) || "\0")));
  return near.length === 1 ? near[0]!.key : null;
}

/** an option's printed letter as its key slot (the builder fills in the letter the option gets), its letter on the
 *  baseline the text set it on (a slot is drawn in the frame's style: a re-set paper's text has its own size) */
function keySlot(l: TextIR, style: Style, key: string | null = null): SlotIR {
  const run = l.paras[0]!.runs.find((r) => r.s?.trim())!, size = run.size ?? l.size;
  const fill = { ...run, s: l.paras[0]!.runs.map((r) => r.s ?? "").join("").trim(), ...(size !== undefined ? { size } : {}) };
  const own = { ...style, ...(l.size !== undefined ? { size: l.size } : {}), ...(l.lf !== undefined ? { lf: l.lf } : {}) };
  const y = r2(l.y + layout.first(l.paras[0]!.runs, own) - layout.first([fill], style));
  return { t: "slot", k: "key", id: l.id, printed: l.printed, x: l.x, y, w: 0, h: l.h, fill, ...(key ? { key } : {}) };
}

export function applyOptions(frame: FrameIR, plan: OptionsPlan, style: Style): void {
  if (plan.kind === "rowkeys") {
    plan.table!.rowkeys = plan.rowkeys!;
    for (const [cell, o, k] of plan.cells ?? []) cell.children[cell.children.indexOf(o)] = keySlot(o, style, k);
    frame.objects = frame.objects.map((o) => (plan.letters.has(o as TextIR) ? keySlot(o as TextIR, style, plan.letters.get(o as TextIR)!) : o));
    return;
  }
  if (plan.kind !== "groups") return;
  const byKey = new Map([...plan.letters].map(([l, k]) => [k, l]));
  const groups: OptionIR[] = plan.keys.map((k) => {
    const l = byKey.get(k)!, ms = frame.objects.filter((o) => plan.members.get(o) === k), all = [l, ...ms];
    const x0 = Math.min(...all.map((o) => o.x)), y0 = Math.min(...all.map((o) => o.y));
    const x1 = Math.max(...all.map((o) => o.x + o.w)), y1 = Math.max(...all.map((o) => o.y + o.h));
    const printed = { ...l.printed, box: ms.reduce<Box>((b, o) => (o.printed.page === l.printed.page ? union(b, o.printed.box) : b), l.printed.box) };
    for (const o of ms) { o.x = r2(o.x - x0); o.y = r2(o.y - y0); }   // (moved in place: the writer knows each object as it is)
    return { t: "group", role: "option", key: k, id: -1, printed, x: r2(x0), y: r2(y0), w: r2(x1 - x0), h: r2(y1 - y0),
      children: [(() => { const s = keySlot(l, style); return { ...s, x: r2(s.x - x0), y: r2(s.y - y0) }; })(), ...ms] };
  });
  frame.objects = [...frame.objects.filter((o) => !plan.letters.has(o as TextIR) && !plan.members.has(o)), ...groups];
}
