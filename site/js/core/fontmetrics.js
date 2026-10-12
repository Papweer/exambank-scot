// sqa-font's metrics (written by tools/sqa_font.py): per style the units per em, ascent, descent, every character's
// advance and the kerning pairs, in font units. The layout model measures text with them.
let metrics = null;

export async function loadMetrics(url) {
  metrics = await (await fetch(url)).json();
  return metrics;
}

export function setMetrics(m) { metrics = m; }

export function getMetrics() {
  if (!metrics) throw new Error("sqa-font metrics not loaded");
  return metrics;
}

export function face(run) {
  const b = !!run.b, i = !!run.i;
  return b && i ? "BoldItalic" : b ? "Bold" : i ? "Italic" : "Regular";
}
