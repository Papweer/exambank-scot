// The house fonts' metrics (written by tools/sqa_font.py): per face (sqa-font's Regular, Bold, Italic, BoldItalic;
// sqa-code's CodeRegular … CodeBoldItalic) the units per em, ascent, descent, every character's advance and the
// kerning pairs, in font units. The layout model measures text with them.
let metrics = null;

export async function loadMetrics(url) {
  metrics = await (await fetch(url)).json();
  return metrics;
}

export function setMetrics(m) { metrics = m; }

export function getMetrics() {
  if (!metrics) throw new Error("font metrics not loaded");
  return metrics;
}

// a run's face: sqa-font's style, or sqa-code's ("Code" before it) for a run of code ({"font": "code"})
export function face(run) {
  const b = !!run.b, i = !!run.i;
  return (run.font === "code" ? "Code" : "") + (b && i ? "BoldItalic" : b ? "Bold" : i ? "Italic" : "Regular");
}

export const family = run => run.font === "code" ? "sqa-code" : "sqa-font";
