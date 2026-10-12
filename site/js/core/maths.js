// Formulas, typeset ahead of time: each question file carries a maths cache (the export runs MathJax 4 with the
// Termes font over its LaTeX), keyed by size and LaTeX, giving each formula's SVG and its width, height above the
// baseline and depth below it in pt. The layout model measures formulas from it; piece.js draws them.
const cache = new Map();

export function addMaths(entries) {
  for (const [key, v] of Object.entries(entries || {})) cache.set(key, v);
}

export function mathsKey(tex, sz) {
  return `${sz.toFixed(2)}|${tex}`;
}

export function mathsBox(tex, sz) {
  return cache.get(mathsKey(tex, sz)) || null;
}
