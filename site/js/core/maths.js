// Formulas, typeset ahead of time: each question file carries a maths cache (the export runs MathJax 4 with the
// Termes font over its LaTeX), keyed by size (with its own script share when it has one) and LaTeX, giving each formula's SVG and its width, height above the
// baseline and depth below it in pt. The layout model measures formulas from it; piece.js draws them.
const cache = new Map();

export function addMaths(entries) {
  for (const [key, v] of Object.entries(entries || {})) cache.set(key, v);
}

export function mathsKey(tex, sz, ss) {                  // ss: the formula's own script share, when it has one
  return `${sz.toFixed(2)}${ss ? "/" + ss.toFixed(2) : ""}|${tex}`;
}

export function mathsBox(run, sz) {
  return cache.get(mathsKey(run.tex, sz, run.ss)) || null;
}
