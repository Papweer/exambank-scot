// The layout model: where a text section's lines and runs go. The Python twin is tools/converter/layout.py; the
// fixtures in tools/tests/layout_fixtures.json run against both (tests/layout.test.mjs, pytest), so they cannot drift.
//   size(run, style)            a run's size: its own, a script's share of the body size, or the body size
//   textWidth(s, face, size)    advances plus sqa-font's kerning pairs (within one run: the browser shapes each span)
//   lineSize(runs, style)       the size a line is led by (a script at its size before scaling)
//   step / first                lf x that size; a section's top to its first baseline (half-leading + ascent)
//   place(section, style)       [{x, baseline, width, runs: [{run, x, width, spacing}]}] for each line
import { getMetrics, face } from "./fontmetrics.js";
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

export function textWidth(s, faceName, sz) {
  const m = getMetrics()[faceName];
  const chars = Array.from(s);
  let w = 0;
  for (const c of chars) w += m.adv[c] ?? m.adv["?"] ?? Math.floor(m.upem / 2);
  for (let k = 1; k < chars.length; k++) w += m.kern[chars[k - 1] + chars[k]] ?? 0;
  return w * sz / m.upem;
}

export function runWidth(run, style) {
  if ("tex" in run) {                                    // typeset, else as printed (before the cache exists)
    const m = mathsBox(run, size(run, style));
    return m ? m.w : run._ph.w;
  }
  const sz = size(run, style);                            // (letter spacing: after every character, as CSS sets it)
  return textWidth(run.s, face(run), sz) + (run.ls || 0) * sz * [...run.s].length;
}

export function width(runs, style) {
  return runs.reduce((w, r) => w + runWidth(r, style), 0);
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

export function lineWidth(ln, hang, style) {
  const k = ln.findIndex(r => r.tab);
  if (k >= 0) return Math.max(width(ln.slice(0, k), style), hang) + width(ln.slice(k + 1), style);
  return width(ln, style);
}

export function place(section, style) {
  style = { ...style };
  for (const k of ["size", "lf", "ps"]) if (k in section) style[k] = section[k];
  const out = [];
  let y = null;
  for (const para of section.paras) {
    const hang = para.hang || 0;
    const lns = linesOf(para);
    lns.forEach((ln, n) => {
      y = y === null ? first(ln, style) : y + step(ln, style) + (n === 0 ? style.ps : 0);
      let w = lineWidth(ln, hang, style);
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
        const rw = runWidth(r, style) + spacing * spaces(r);
        runs.push({ run: r, x: cx, width: rw, spacing });
        cx += rw;
      }
      out.push({ x, baseline: y, width: w, runs });
    });
  }
  return out;
}
