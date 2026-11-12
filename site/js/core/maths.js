// Formulas, typeset ahead of time: each question file carries a maths cache (the export runs MathJax 4 with the
// Termes font over its LaTeX), keyed by size, the formula's own settings where it has them (its scripts' share; e: the
// document's equation style it takes; s: its second-level scripts' share; r, b, n, a: the space either side of its
// relations and of its binary operators, em, its numbers' share of its size and its arrows' length, em; u, d: its display
// fraction's numerator and denominator shifts, em; t: its digits
// in Times's face; l: its upright letters in the house font's; y: its vertical scale, drawn squashed or stretched to
// its box) and LaTeX,
// giving each formula's SVG and its width, height above the baseline and depth below it in pt. The layout model measures formulas from it; piece.js draws them. (The pipeline keys
// the formulas it typesets by this mathsKey: pipeline/maths/run.ts.)
// The site's formulas draw their glyphs from the course's glyph sheet (site/data/<course>/glyphs.svg,
// pipeline/tools/glyphsheet.ts: <use href="#g…">, ids the glyphs' content), which the page holds before it draws one
// (useGlyphs); a formula typeset in the browser (the editor's) draws its own.
const cache = new Map();
let miss = null;                                        // (the converter's: a formula typeset when first measured)
const sheets = new Set();

/** a course's glyph sheet put in the page, once (sheets of several courses side by side agree: an id is its outline) */
export function useGlyphs(key, text) {
  if (sheets.has(key) || typeof document === "undefined") return;
  sheets.add(key);
  const holder = document.createElement("div");
  holder.setAttribute("aria-hidden", "true");
  holder.style.cssText = "position:absolute;width:0;height:0;overflow:hidden";   // (not display:none: its paths are drawn by <use>)
  holder.innerHTML = text;
  document.body.appendChild(holder);
}

/** a formula's SVG drawing its glyphs itself, from the sheets in the page: a question kept apart from the bank's */
export function inlineGlyphs(svg) {
  return svg.replace(/<use href="#(g[0-9a-f]{12})"([^>]*)\/>/g, (m, id, rest) => {
    const d = document.getElementById(id)?.getAttribute("d");
    return d ? `<path d="${d}"${rest}/>` : m;
  });
}

export function addMaths(entries) {
  for (const [key, v] of Object.entries(entries || {})) cache.set(key, v);
}

export function clearMaths() {
  cache.clear();
}

/** where no entry holds a formula, fn(run, sz) gives one (or null): the converter typesets as the layout measures */
export function onMathsMiss(fn) {
  miss = fn;
}

export function mathsOwn(own = {}) {                    // own: a formula's run (or {eq, ss, ss2, fs, rel, bin, num, n1, d1, arrow, vec, digits, letters, sy})
  const f = (p, v) => v != null ? p + v.toFixed(2) : "";
  return `${own.ss ? "/" + own.ss.toFixed(2) : ""}${own.eq != null ? "e" + own.eq : ""}${f("s", own.ss2)}${f("f", own.fs)}${f("r", own.rel)}${f("b", own.bin)}` +
    `${f("n", own.num)}${f("u", own.n1)}${f("d", own.d1)}${f("a", own.arrow)}${f("v", own.vec)}` +
    (own.digits === "serif" ? "t" : "") + (own.letters === "sans" ? "l" : "") + (own.word ? "w" : "") + (own.sy ? "y" + own.sy.toFixed(2) : "");
}

export function mathsKey(tex, sz, own) {
  return `${sz.toFixed(2)}${mathsOwn(own)}|${tex}`;
}

/** a drawing kept by its key (a question's `maths`, which the editor keeps with a question of yours: bank.js) */
export function mathsEntry(key) {
  return cache.get(key) || null;
}

/** a formula's box where it has neither a drawing nor a printed box (a copy kept without it): about its LaTeX's
 * length, drawn marked as missing, so one formula never stops its question drawing */
export function mathsStandIn(run, sz) {
  return { w: sz * Math.min(12, Math.max(1, run.tex.length * 0.45)), h: sz * 0.72, d: sz * 0.22 };
}

export function mathsBox(run, sz) {
  const key = mathsKey(run.tex, sz, run);
  let m = cache.get(key);
  if (!m && miss) { m = miss(run, sz); if (m) cache.set(key, m); }
  return m || null;
}
