// Re-breaking a paragraph's lines (the editor's, and the converter's re-setting): a paragraph as a row of atoms (a
// character with its style, a formula, a forced line break, a tab) with its soft breaks (where a printed line wrapped);
// an edit re-breaks the lines from the one edited, at the section's width, until the breaks meet the stored ones
// again, never across a forced break (docs/format.md, "The rules the format serves": "Lines are data"). Moved from
// edtext.js unchanged in rule.
import { lineWidth, paraStyle, isRtl, RTL } from "./layout.js";

export const TX_STYLE = ["b", "i", "u", "sup", "sub", "size", "color", "track", "font", "sx", "sy"];   // (a run's own tracking and scales: hidden
                                                                       //  data, kept through edits as InDesign keeps it)

// ---------- a paragraph as atoms ----------
// A text's characters as the caret steps over them: a sign with its variant (the character and U+FE00,
// docs/format.md "Characters") one character
export const txChars = s => s.match(/[\s\S][\uFE00-\uFE0F]?/gu) || [];
// Chinese and Japanese have no spaces: a line may break between two characters, but not before a mark that closes or
// after one that opens
const WIDE = /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}]/u;
const parts = (a, b) => !!a && !!b && (WIDE.test(a) || WIDE.test(b)) && !/[\s\p{Pe}\p{Pf}、。，．：；？！…ー,.:;?!]/u.test(b) && !/[\s\p{Ps}\p{Pi}]/u.test(a);
export const txUnspaced = (runs, k) => parts(/.$/u.exec(runs[k - 1]?.s || "")?.[0], /^./u.exec(runs[k + 1]?.s || "")?.[0]);   // (is the soft break at runs[k] one)
// A printed line that wrapped without a space before the break (the data often has none: the break is the space) gets
// a virtual space there (v), so the words stay apart if the lines are joined; written back, a virtual space still at a
// break goes again, so unchanged lines are stored as they were. (None after "-" or "/": a word split across the line.)
// starts: each run's first atom (where the caret is drawn from).
export function txAtoms(para) {
  const atoms = [], soft = new Set(), starts = new Map();
  for (const [k, r] of para.runs.entries()) {
    if (r.lb) {
      const prev = atoms[atoms.length - 1];
      if (prev?.c && !txIsSpace(prev) && !/[-/–−]/.test(prev.c) && !txUnspaced(para.runs, k)) atoms.push({ c: " ", st: prev.st, v: 1 });
      soft.add(atoms.length);
      continue;
    }
    starts.set(r, atoms.length);
    if ("s" in r) { const st = {}; for (const k of TX_STYLE) if (r[k] != null) st[k] = r[k]; for (const c of txChars(r.s)) atoms.push({ c, st }); continue; }
    atoms.push({ ...r });                                   // (a formula, a forced break, a tab, a page reference)
  }
  soft.delete(0);
  atoms.forEach((a, i) => {                                 // (a virtual space in the style of the word after it, neither
    if (!a.v) return;                                       //  raised nor lowered: the space between two words)
    const { sup, sub, size, ...st } = (atoms[i + 1]?.c ? atoms[i + 1].st : a.st) || {};
    a.st = st;
  });
  return { atoms, soft, starts };
}
export const txKey = st => TX_STYLE.map(k => st[k] ?? "").join("|");
// How the text stores a wrapped line's end: with its space before the break ("metal " | "plates") or without ("one" |
// "of"); a line re-broken is written the same way (the documents differ, the converter keeps what each printed).
export function txBareBreaks(o) {
  let bare = 0, spaced = 0;
  for (const p of o.paras) p.runs.forEach((r, k) => { if (!r.lb || txUnspaced(p.runs, k)) return; const prev = p.runs[k - 1]; if (prev?.s != null) (prev.s.endsWith(" ") ? spaced++ : bare++); });
  return bare > spaced;
}
// Where its words turn from one direction to the other a run ends, so that each is placed in its own (layout.js,
// turnRuns): the space between them stays with the paragraph's direction
export function txRuns(atoms, soft, bare = false) {
  const runs = [], turns = atoms.some(a => a.c > "\u0590" && RTL.test(a.c)), base = turns && isRtl({ runs: atoms.map(a => ({ s: a.c })) });
  let cur = null;
  atoms.forEach((a, i) => {
    if ((a.v || (bare && a.c === " ")) && soft.has(i + 1)) return;   // (a space at a break, where the text stores none)
    if (i > 0 && soft.has(i)) { runs.push({ lb: 1 }); cur = null; }
    if ("c" in a) {
      const same = cur && txKey(cur.st) === txKey(a.st), rtl = turns && /\p{L}/u.test(a.c) ? RTL.test(a.c) : null;
      if (same && (rtl ?? cur.rtl) === (cur.rtl ?? rtl)) { cur.s += a.c; cur.rtl ??= rtl; }
      else {
        const space = same && cur.rtl !== base ? / *$/.exec(cur.s)[0] : "";
        if (space) cur.s = cur.s.slice(0, -space.length);
        runs.push(cur = { s: space + a.c, st: a.st, rtl });
      }
    } else { runs.push({ ...a }); cur = null; }
  });
  return runs.map(r => r.st ? { s: r.s, ...r.st } : r);
}
export const txIsSpace = a => a && a.c === " ";
export function txStyleOf(o, base) { return { ...base, ...(o.size != null ? { size: o.size } : {}), ...(o.lf != null ? { lf: o.lf } : {}), ...(o.ps != null ? { ps: o.ps } : {}) }; }
export function txMeasure(atoms, st, hang = 0) {            // a line's width without its trailing spaces, a tab in it reaching to hang
  let e = atoms.length;
  while (e > 0 && txIsSpace(atoms[e - 1])) e--;
  return lineWidth(txRuns(atoms.slice(0, e), new Set()).filter(r => "s" in r || "tex" in r || r.tab), hang, st);
}
export function txLineRanges(atoms, soft) {                 // the lines: [{s, e, br}] (e: where the next begins, or its br)
  const out = [];
  let s = 0;
  for (let i = 0; i <= atoms.length; i++) {
    if (i === atoms.length) { out.push({ s, e: i, br: false }); break; }
    if (atoms[i].br) { out.push({ s, e: i, br: true }); s = i + 1; continue; }
    if (i > s && soft.has(i)) { out.push({ s, e: i, br: false }); s = i; }
  }
  return out;
}
// The lines re-broken from the one holding `from`, until a break falls where a stored one was (past the edit), or a
// forced break or the paragraph's end; from there on the stored breaks stay. Where the paragraph's other lines are
// broken as filling the width would break them (the papers set in their own font), each line takes the words that fit
// (breaking after a space; a word too long for a line has one to itself), pushing and pulling. Where they are not (a
// paper re-set in sqa-font keeps its printed breaks, its lines shorter than the width), a line keeps its stored break
// while it fits, and only a line that no longer fits pushes words on: a small change moves no other line.
export const TX_OVER = 1;                                   // pt a line may run past its width (as stored: the browser's widths
                                                            //  and the PDF's differ by a fraction; a digit changed moves nothing)
export function txFurthest(atoms, pos, limit, avail, st, hang = 0) {  // the last break that fits a line from pos (or the first, if none)
  let best = null;
  for (let j = pos + 1; j <= limit; j++) {
    if (j < limit && !(txIsSpace(atoms[j - 1]) && !txIsSpace(atoms[j])) && !parts(atoms[j - 1].c, atoms[j].c)) continue;   // (after a space, before a word)
    const fits = txMeasure(atoms.slice(pos, j), st, hang) <= avail + 0.01;
    if (fits || best === null) best = j;
    if (!fits) break;
  }
  return best;
}
export const txBrAfter = (atoms, pos) => { const b = atoms.findIndex((a, j) => j >= pos && a.br); return b < 0 ? atoms.length : b; };
export function txRebreak(atoms, soft, from, W, hang, st) {
  W += TX_OVER;
  const lines = txLineRanges(atoms, soft);
  let k = lines.findIndex(l => from >= l.s && (from < l.e || (from === l.e && (l.br || l === lines[lines.length - 1]))));
  if (k < 0) k = lines.length - 1;
  const furthest = (pos, limit, avail) => txFurthest(atoms, pos, limit, avail, st, hang), brAfter = pos => txBrAfter(atoms, pos);
  const filled = lines.every((l, idx) => idx === k || l.br || idx === lines.length - 1 || furthest(l.s, brAfter(l.s), W - (idx > 0 ? hang : 0)) === l.e);
  const out = new Set([...soft].filter(i => i <= lines[k].s));
  let pos = lines[k].s, n = k;
  for (;;) {
    const limit = brAfter(pos), avail = W - (n > 0 ? hang : 0);
    let best = furthest(pos, limit, avail);
    if (!filled) {                                          // (a printed break kept while its line fits)
      const kept = [...soft].filter(i => i > pos && i < limit).sort((a, b) => a - b)[0] ?? limit;
      if (txMeasure(atoms.slice(pos, kept), st, hang) <= avail + 0.01) best = kept;
    }
    if (best === null || best >= limit) {                  // (the rest of the line fits: what follows stays)
      for (const i of soft) if (i > limit) out.add(i);
      break;
    }
    out.add(best);
    if (best > from && soft.has(best)) { for (const i of soft) if (i > best) out.add(i); break; }
    pos = best; n++;
  }
  return out;
}
// A text's lines all broken again at its width (the width changed): each line takes the words that fit; a forced break
// stays where it is.
export function txReflow(o, base, bare = txBareBreaks(o)) {
  const st = txStyleOf(o, base), W = o.w + TX_OVER;
  for (const para of o.paras) {
    const { atoms } = txAtoms(para), soft = new Set(), hang = para.hang || 0;
    for (let pos = 0, n = 0; pos < atoms.length; pos++, n++) {   // (each stretch to a forced break, or the end)
      const limit = txBrAfter(atoms, pos);
      for (let best; (best = txFurthest(atoms, pos, limit, W - (n > 0 ? hang : 0), paraStyle(st, para), hang)) !== null && best < limit; pos = best, n++) soft.add(best);
      pos = limit;
    }
    para.runs = txRuns(atoms, soft, bare);
  }
}
