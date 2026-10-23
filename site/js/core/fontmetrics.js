// The house fonts' metrics (written by tools/sqa_font.py): per face (sqa-font's Regular, Bold, Italic, BoldItalic;
// sqa-code's CodeRegular … CodeBoldItalic) the units per em, ascent, descent, every character's advance and the
// kerning pairs, in font units. The layout model measures text with them.
// For speed, each face compiles once into numeric tables: code point -> advance, and a pair's two code points -> kern.
// In Node (the converter, the tests) setMetrics takes site/fonts/metrics.json read from disk: fetch cannot read file:.
let metrics = null, compiled = null;

export async function loadMetrics(url) {
  setMetrics(await (await fetch(url)).json());
  return metrics;
}

export function setMetrics(m) {
  metrics = m;
  compiled = {};
  for (const [name, f] of Object.entries(m)) {
    const adv = new Map(), kern = new Map();
    for (const [c, a] of Object.entries(f.adv)) adv.set(c.codePointAt(0), a);
    for (const [pair, k] of Object.entries(f.kern)) { const [a, b] = Array.from(pair); kern.set(a.codePointAt(0) * 0x110000 + b.codePointAt(0), k); }
    compiled[name] = { adv, kern, missing: f.adv["?"] ?? Math.floor(f.upem / 2), upem: f.upem };
  }
}

export function getMetrics() {
  if (!metrics) throw new Error("font metrics not loaded");
  return metrics;
}

/** a face's compiled tables: {adv: Map(code point -> advance), kern: Map(a * 0x110000 + b -> kern), missing, upem} */
export function faceTables(faceName) {
  if (!compiled) throw new Error("font metrics not loaded");
  return compiled[faceName];
}

// a run's face: sqa-font's style, or sqa-code's ("Code" before it) for a run of code ({"font": "code"}), sqa-serif's
// ("Serif") for one in the older papers' Times ({"font": "serif"})
const PREFIX = { code: "Code", serif: "Serif" }, FAMILY = { code: "sqa-code", serif: "sqa-serif" };
export function face(run) {
  const b = !!run.b, i = !!run.i;
  return (PREFIX[run.font] || "") + (b && i ? "BoldItalic" : b ? "Bold" : i ? "Italic" : "Regular");
}

export const family = run => FAMILY[run.font] || "sqa-font";
