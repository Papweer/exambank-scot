// Formulas, typeset ahead of time: each question file carries a maths cache (the export runs MathJax 4 with the
// Termes font over its LaTeX), keyed by size, the formula's own settings where it has them (its scripts' share; e: the
// document's equation style it takes; s: its second-level scripts' share; r, b, n, a: the space either side of its
// relations and of its binary operators, em, its numbers' share of its size and its arrows' length, em; t: its digits
// in Times's face; l: its upright letters in the house font's; y: its vertical scale, drawn squashed or stretched to
// its box) and LaTeX,
// giving each formula's SVG and its width, height above the baseline and depth below it in pt. The layout model measures formulas from it; piece.js draws them. (tools/converter/layout.py's
// maths_key builds the same key.)
const cache = new Map();

export function addMaths(entries) {
  for (const [key, v] of Object.entries(entries || {})) cache.set(key, v);
}

export function mathsOwn(own = {}) {                    // own: a formula's run (or {eq, ss, ss2, rel, bin, num, arrow, digits, letters, sy})
  const f = (p, v) => v != null ? p + v.toFixed(2) : "";
  return `${own.ss ? "/" + own.ss.toFixed(2) : ""}${own.eq != null ? "e" + own.eq : ""}${f("s", own.ss2)}${f("r", own.rel)}${f("b", own.bin)}${f("n", own.num)}${f("a", own.arrow)}` +
    (own.digits === "serif" ? "t" : "") + (own.letters === "sans" ? "l" : "") + (own.sy ? "y" + own.sy.toFixed(2) : "");
}

export function mathsKey(tex, sz, own) {
  return `${sz.toFixed(2)}${mathsOwn(own)}|${tex}`;
}

export function mathsBox(run, sz) {
  return cache.get(mathsKey(run.tex, sz, run)) || null;
}
