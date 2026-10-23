// The layout model: where a text section's lines and runs go. The Python twin is tools/converter/layout.py; the
// fixtures in tools/tests/layout_fixtures.json run against both (tests/layout.test.mjs, pytest), so they cannot drift.
//   size(run, style)            a run's size: its own, a script's share of the body size, or the body size
//   textWidth(s, face, size, kerned?)   advances plus sqa-font's kerning pairs (within one run: the browser shapes each
//                               span; a run printed unkerned, kern 0, none)
//   lineSize(runs, style)       the size a line is led by (a script at its size before scaling)
//   step / first                lf x that size; a section's top to its first baseline (half-leading + ascent)
//   place(section, style, measure?)   [{x, baseline, width, runs: [{run, x, width, spacing}]}] for each line; measure(run,
//                               style) a run's width in place of the house fonts' (the converter's layout check passes the
//                               printed fonts')
//   wordsOf(section, style, measure?)  each line's words: [{text, x0, x1, baseline, size, chars: [{c, x0, x1, f, size, baseline, sy}]}]
//                               (size: its largest letter's; a letter's face, size, baseline and vertical scale), a word a run's
//                               characters between spaces (overlaps and the comparison pair them with printed words)
//   textBox(section, style)     the section's height, from its top to its last line's text or formula depth
import { getMetrics, faceTables, face } from "./fontmetrics.js";
import { mathsBox } from "./maths.js";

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

export function textWidth(s, faceName, sz, kerned = true) {
  const t = faceTables(faceName);
  let w = 0, prev = -1;
  for (const c of s) {
    const cp = c.codePointAt(0);
    w += t.adv.get(cp) ?? t.missing;
    if (prev >= 0 && kerned) w += t.kern.get(prev * 0x110000 + cp) ?? 0;
    prev = cp;
  }
  return w * sz / t.upem;
}

export function runWidth(run, style) {
  if ("tex" in run) {                                    // typeset, else as printed (before the cache exists)
    const m = mathsBox(run, size(run, style));
    return m ? m.w : run._ph.w;
  }
  const sz = size(run, style);                            // (letter spacing: after every character, as CSS sets it; kern 0:
  return textWidth(run.s, face(run), sz, run.kern !== 0) + (run.ls || 0) * sz * [...run.s].length;   //  printed unkerned)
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

export function step(runs, style) {
  return style.lf * lineSize(runs, style);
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

export function place(section, style, measure = runWidth) {
  style = { ...style };
  for (const k of ["size", "lf", "ps"]) if (k in section) style[k] = section[k];
  const out = [];
  let y = null;
  for (const para of section.paras) {
    const hang = para.hang || 0;
    const lns = linesOf(para);
    lns.forEach((ln, n) => {
      y = y === null ? first(ln, style) : y + step(ln, style) + (n === 0 ? style.ps : 0);
      let w = lineWidth(ln, hang, style, measure);
      let x = n > 0 ? hang : 0;
      let spacing = 0;
      if (para.align === "c") x = (section.w - w) / 2;
      else if (para.align === "r") x = section.w - w;
      else if (para.align === "j" || para.align === "ja") {
        const count = ln.reduce((c, r) => c + spaces(r), 0);
        if (para.align === "ja" || n < lns.length - 1) {        // fitted to w: every line but the last (all: ja)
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
      out.push({ x, baseline: y, width: w, runs });
    });
  }
  return out;
}

/** each line's words with their characters' extents (house fonts; justification's spacing at each space) */
export function wordsOf(section, style, measure = runWidth) {
  const st = { ...style };
  for (const k of ["size", "lf", "ps"]) if (k in section) st[k] = section[k];
  return place(section, style, measure).map((line) => {
    const words = [];
    let cur = null;
    const end = () => { if (cur) { words.push(cur); cur = null; } };
    for (const { run, x, width: rw, spacing } of line.runs) {
      if ("tex" in run || !run.s) {                   // (a formula: one word)
        end();
        if ("tex" in run) words.push({ text: run.tex, x0: x, x1: x + rw, baseline: line.baseline, size: size(run, st), chars: [], formula: true });
        continue;
      }
      const sz = size(run, st), f = face(run), chars = Array.from(run.s), scale = measure(run, st) / Math.max(1e-9, runWidth(run, st));   // (the house
                                                      // fonts' advances fitted to the measured width)
      let cx = x, prev = null;
      for (const c of chars) {
        const kerned = run.kern !== 0, adv = (textWidth(prev === null ? c : prev + c, f, sz, kerned) - (prev === null ? 0 : textWidth(prev, f, sz, kerned)) + (run.ls || 0) * sz) * scale;
        if (c === " ") { end(); cx += adv + spacing; prev = c; continue; }
        if (!cur) cur = { text: "", x0: cx, x1: cx, baseline: line.baseline + scriptShift(run, st), size: sz, chars: [] };
        cur.text += c; cur.chars.push({ c, x0: cx, x1: cx + adv, f, size: sz, baseline: line.baseline + scriptShift(run, st), sy: run.sy || 1 }); cur.x1 = cx + adv; cur.size = Math.max(cur.size, sz);
        cx += adv; prev = c;
      }
    }
    end();
    return words;
  });
}

/** the section's height: its last line's baseline and the deepest descent on it, a formula's included */
export function textBox(section, style) {
  const st = { ...style };
  for (const k of ["size", "lf", "ps"]) if (k in section) st[k] = section[k];
  const lines = place(section, style), m = getMetrics().Regular;
  if (!lines.length) return 0;
  const last = lines[lines.length - 1];
  let depth = -m.descent / m.upem * lineSize(last.runs.map((r) => r.run), st);
  for (const { run } of last.runs) {
    if ("tex" in run) { const b = mathsBox(run, size(run, st)); if (b) depth = Math.max(depth, b.d ?? b.depth ?? 0); }
  }
  return last.baseline + depth;
}
