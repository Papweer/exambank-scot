// The layout model: where a text section's lines and runs go. Its golden placements (tests/layout_golden.json, 531
// texts) hold it to them (tests/core.test.mjs).
//   size(run, style)            a run's size: its own, a script's share of the body size, or the body size
//   tracking(run, style)        its tracking, em: the run's own `track` or its paragraph's (thousandths of an em, as
//                               InDesign's), set after every character as CSS's letter spacing
//   sectionStyle(section, style)   the style a text section is set in: its own size, leading and paragraph step
//   paraStyle(style, p)         the style a paragraph's runs (or a placed line's) are set in: its tracking and kerning
//   units(s)                    its characters, a variation selector with the one before it (a sign's printed variant)
//   textWidth(s, face, size, kerned?)   advances plus sqa-font's kerning pairs (within one run: the browser shapes each
//                               span), none where not kerned (a paragraph's kern 0, printed unkerned); a variant ("×" +
//                               U+FE00) its own advance, kerned with nothing
//   isRtl(para) / alignOf(para) / setAlign(para, v)   whether it runs right to left; the side it is set from; to set that
//   runWidth(run, style)        its text's width (kerned unless its paragraph's kern is 0) and tracking, times its
//                               horizontal scale `sx`
//   lineSize(runs, style)       the size a line is led by (a script at its size before scaling)
//   step / first                lf x that size (more for a line of Urdu); a section's top to its first baseline (half-leading + ascent)
//   place(section, style, measure?)   [{x, baseline, width, runs: [{run, x, width, spacing, rtl?}], rtl?}] for each line; measure(run,
//                               style) a run's width in place of the house fonts' (the converter's layout check passes the
//                               printed fonts')
//   wordsOf(section, style, measure?)  each line's words: [{text, x0, x1, baseline, size, chars: [{c, x0, x1, f, size, baseline, sx, sy}]}]
//                               (size: its largest letter's; a letter's face, size, baseline and scales), a word a run's
//                               characters between spaces (overlaps and the comparison pair them with printed words)
//   textBox(section, style)     the section's height, from its top to its last line's text, subscript or formula depth
//   textRise(section, style)    how far above its top it draws: a formula taller than its line's half-leading and
//                               ascent (its top is its first line's, not its tallest formula's)
import { getMetrics, faceTables, face, isSelector } from "./fontmetrics.js";
import { mathsBox, mathsStandIn } from "./maths.js";

export function size(run, style) {
  if (run.size) return run.size;
  if ("tex" in run) return style.size;
  if (run.sup) return style.size * style.sup.size;
  if (run.sub) return style.size * style.sub.size;
  return style.size;
}

// a script's baseline shift (down positive): `up` (`down`) x the size it was set at before scaling
export function scriptShift(run, style) {
  if (run.sup) return -style.sup.up * size(run, style) / style.sup.size;
  if (run.sub) return style.sub.down * size(run, style) / style.sub.size;
  return 0;
}

export const tracking = (run, style) => (run.track ?? style.track ?? 0) / 1000;

export function sectionStyle(section, style) {
  const st = { ...style };
  for (const k of ["size", "lf", "ps"]) if (k in section) st[k] = section[k];
  return st;
}

export const paraStyle = (style, p) => (p.track !== undefined || p.kern === 0 ? { ...style, track: p.track, kern: p.kern } : style);

export function units(s) {
  const out = [];
  for (const c of s) { if (out.length && isSelector(c.codePointAt(0))) out[out.length - 1] += c; else out.push(c); }
  return out;
}

// A script no house face holds (Chinese, Urdu: only ever a person's own words, the papers' are drawings) is drawn in a
// font of the browser's, so its width is the browser's too (setOtherWidth, ui.js); in Node each character takes "?"'s
const OTHER = /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Hangul}\p{Script=Arabic}\p{Script=Hebrew}]/u;
export const RTL = /[\p{Script=Arabic}\p{Script=Hebrew}]/u;
const LTR = /(?![\p{Script=Arabic}\p{Script=Hebrew}])\p{L}/u;
let otherWidth = null;
export function setOtherWidth(f) { otherWidth = f; }

/** whether a paragraph runs from right to left: its first letter's script does */
export function isRtl(para) {
  for (const r of para.runs) { const c = /\p{L}/u.exec(r.s || ""); if (c) return RTL.test(c[0]); }
  return false;
}
export const alignOf = para => para.align || (isRtl(para) ? "r" : "l");
export function setAlign(para, v) {                      // (the side it starts from is no setting)
  delete para.align;
  if (v !== alignOf(para)) para.align = v;
}

export function textWidth(s, faceName, sz, kerned = true) {
  const t = faceTables(faceName), cps = Array.from(s, (c) => c.codePointAt(0));
  let w = 0, prev = -1;
  for (let i = 0; i < cps.length; i++) {
    const cp = cps[i], sel = cps[i + 1];
    if (isSelector(cp)) continue;                       // (a selector no variant takes: nothing)
    const v = sel !== undefined && isSelector(sel) ? t.variant.get(cp * 0x10000 + sel - 0xfe00) : undefined;
    if (v !== undefined) { w += v; prev = -1; i++; continue; }   // (a variant: its own glyph, no pair kerns it)
    const a = t.adv.get(cp);
    if (a === undefined && otherWidth && OTHER.test(s)) return otherWidth(s, faceName, sz);
    w += a ?? t.missing;
    if (prev >= 0 && kerned) w += t.kern.get(prev * 0x110000 + cp) ?? 0;
    prev = cp;
  }
  return w * sz / t.upem;
}

export function runWidth(run, style) {
  if ("tex" in run) {                                    // typeset, else as printed (before the cache exists)
    const sz = size(run, style), m = mathsBox(run, sz);
    return m ? m.w : (run._ph || mathsStandIn(run, sz)).w;
  }
  const sz = size(run, style);                            // (tracking: after every character, as CSS sets it; a horizontal
  return (textWidth(run.s, face(run), sz, style.kern !== 0) + tracking(run, style) * sz * units(run.s).length) * (run.sx ?? 1);   //  scale: all of it)
}

export function width(runs, style, measure = runWidth) {
  return runs.reduce((w, r) => w + measure(r, style), 0);
}

export function lineSize(runs, style) {
  let best = null;
  for (const r of runs) {
    if (!("s" in r) && !("tex" in r)) continue;
    const v = r.sup ? size(r, style) / style.sup.size : r.sub ? size(r, style) / style.sub.size : size(r, style);
    best = best === null ? v : Math.max(best, v);
  }
  return best ?? style.size;
}

// (Urdu's Nastaliq rises and falls about twice as far as Latin letters: a line of it is led by as much more, near the
// papers' own spacing)
const ARABIC = /\p{Script=Arabic}/u, ARABIC_LF = 1.5;
export function step(runs, style) {
  return style.lf * lineSize(runs, style) * (runs.some(r => ARABIC.test(r.s || "")) ? ARABIC_LF : 1);
}

export function first(runs, style) {
  const m = getMetrics().Regular;
  const a = m.ascent / m.upem, d = -m.descent / m.upem, s = lineSize(runs, style);
  return (style.lf * s - (a + d) * s) / 2 + a * s;
}

export function linesOf(para) {
  const out = [[]];
  for (const r of para.runs) {
    if (r.lb || r.br) out.push([]);
    else out[out.length - 1].push(r);
  }
  return out;
}

function spaces(run) {
  return run.s ? (run.s.match(/ /g) || []).length : 0;
}

export function lineWidth(ln, hang, style, measure = runWidth) {
  const k = ln.findIndex(r => r.tab);
  if (k >= 0) return Math.max(width(ln.slice(0, k), style, measure), hang) + width(ln.slice(k + 1), style, measure);
  return width(ln, style, measure);
}

// A line's runs, placed from the left as they are read, put where they are seen: from the right in a right-to-left
// paragraph, and those of the other direction side by side in their own order (rtl: how the browser is to draw a run)
function turnRuns(runs, rtl, w) {
  if (rtl) for (const r of runs) { r.x = w - r.x - r.width; r.rtl = true; }
  else if (!runs.some(r => RTL.test(r.run.s || ""))) return;
  const across = ({ run: { s = "", tex } }) => rtl ? !RTL.test(s) && (tex != null || /[\p{L}\p{N}]/u.test(s)) : RTL.test(s) && !LTR.test(s);
  for (let i = 0, j; i < runs.length; i = j + 1) {
    for (j = i; j < runs.length && across(runs[j]); j++);
    if (j - i < 2) continue;
    const some = runs.slice(i, j), ends = Math.min(...some.map(r => r.x)) + Math.max(...some.map(r => r.x + r.width));
    for (const r of some) { r.x = ends - r.x - r.width; r.rtl = !rtl; }
  }
}

export function place(section, style, measure = runWidth) {
  style = sectionStyle(section, style);
  const out = [];
  let y = null;
  for (const para of section.paras) {
    const hang = para.hang || 0, base = style, rtl = isRtl(para), align = alignOf(para);
    const lns = linesOf(para), forced = new Set();    // (forced: the lines a br ends, never fitted: a block's last)
    para.runs.reduce((n, r) => (r.br && forced.add(n), r.lb || r.br ? n + 1 : n), 0);
    style = paraStyle(base, para);                    // (its runs' tracking where they have none; its kerning)
    lns.forEach((ln, n) => {
      y = y === null ? first(ln, style) : y + step(ln, style) + (n === 0 ? style.ps : 0);
      let w = lineWidth(ln, hang, style, measure);
      let x = n > 0 ? hang : 0;
      let spacing = 0;
      if (align === "c") x = (section.w - w) / 2;
      else if (align === (rtl ? "l" : "r")) x = section.w - w;
      else if (align === "j" || align === "ja") {
        const count = ln.reduce((c, r) => c + spaces(r), 0);
        if (!forced.has(n) && (align === "ja" || n < lns.length - 1)) {   // fitted to w: every line but the last
                                                                               //  (all: ja), never one a br ends
          if (count) spacing = (section.w - x - w) / count;
          w = section.w - x;
        } else if (count && x + w > section.w) {                 // the last squeezed when it would run over
          spacing = (section.w - x - w) / count;
          w = section.w - x;
        }
      }
      const runs = [];
      let cx = x;
      for (const r of ln) {
        if (r.tab) { cx = Math.max(cx, hang); continue; }
        const rw = measure(r, style) + spacing * spaces(r);
        runs.push({ run: r, x: cx, width: rw, spacing });
        cx += rw;
      }
      turnRuns(runs, rtl, section.w);
      out.push({ x: rtl ? section.w - x - w : x, baseline: y, width: w, runs, track: para.track, kern: para.kern, ...(rtl && { rtl }) });
    });
    style = base;
  }
  return out;
}

/** each line's words with their characters' extents (house fonts; justification's spacing at each space) */
export function wordsOf(section, style, measure = runWidth) {
  const st = sectionStyle(section, style);
  return place(section, style, measure).map((line) => {
    const words = [], lst = paraStyle(st, line), kerned = lst.kern !== 0;
    let cur = null;
    const end = () => { if (cur) { words.push(cur); cur = null; } };
    for (const { run, x, width: rw, spacing } of line.runs) {
      if ("tex" in run || !run.s) {                   // (a formula: one word)
        end();
        if ("tex" in run) words.push({ text: run.tex, x0: x, x1: x + rw, baseline: line.baseline, size: size(run, st), chars: [], formula: true });
        continue;
      }
      const sz = size(run, lst), f = face(run), chars = units(run.s), sx = run.sx ?? 1, scale = measure(run, lst) / Math.max(1e-9, runWidth(run, lst));   // (the
                                                      // house fonts' advances fitted to the measured width)
      let cx = x, prev = null;
      for (const c of chars) {
        const adv = (textWidth(prev === null ? c : prev + c, f, sz, kerned) - (prev === null ? 0 : textWidth(prev, f, sz, kerned)) + tracking(run, lst) * sz) * sx * scale;
        if (c === " ") { end(); cx += adv + spacing; prev = c; continue; }
        if (!cur) cur = { text: "", x0: cx, x1: cx, baseline: line.baseline + scriptShift(run, lst), size: sz, chars: [] };
        cur.text += c; cur.chars.push({ c, x0: cx, x1: cx + adv, f, size: sz, baseline: line.baseline + scriptShift(run, lst), sx, sy: run.sy ?? 1 }); cur.x1 = cx + adv; cur.size = Math.max(cur.size, sz);
        cx += adv; prev = c;
      }
    }
    end();
    return words;
  });
}

/** the section's height: its last line's baseline and the deepest descent on it, a formula's and a subscript's included */
export function textBox(section, style) {
  const st = sectionStyle(section, style);
  const lines = place(section, style), m = getMetrics().Regular, d = -m.descent / m.upem;
  if (!lines.length) return 0;
  const last = lines[lines.length - 1];
  let depth = d * lineSize(last.runs.map((r) => r.run), st);
  for (const { run } of last.runs) {
    if ("tex" in run) { const b = mathsBox(run, size(run, st)); if (b) depth = Math.max(depth, b.d ?? b.depth ?? 0); }
    else if (run.sub && run.s) depth = Math.max(depth, scriptShift(run, st) + d * size(run, st));
  }
  return last.baseline + depth;
}

/** how far above its top a section draws (0 where nothing does): its top is its first line's, half its leading over
 *  its ascent, so a formula taller than that (as drawn, `dy` lower) reaches above it, as old AH Mathematics 2011 P1
 *  Q4 (b)'s matrix does by 16.7 pt. (A superscript's ascent passes the line's top by a point at most, its ink not at
 *  all: no letter's ink reaches its face's ascent.) textBox's other end: a frame starting on one holds it */
export function textRise(section, style) {
  const st = sectionStyle(section, style);
  let rise = 0;
  for (const line of place(section, style)) for (const { run } of line.runs) {
    if (!("tex" in run)) continue;
    const b = mathsBox(run, size(run, st));
    if (b) rise = Math.max(rise, b.h - (run.dy ?? 0) - line.baseline);
  }
  return rise;
}
