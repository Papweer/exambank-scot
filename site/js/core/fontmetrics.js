// The house fonts' metrics (written by tools/sqa_font.py): per face (sqa-font's Regular, Bold, Italic, BoldItalic;
// sqa-code's CodeRegular … CodeBoldItalic) the units per em, ascent, descent, every character's advance and the
// kerning pairs, in font units; a sign printed at two widths has its variant's advance under the character and its
// variation selector ("×" + U+FE00: Trebuchet 2010's ×, where the plain × is Symbol's; docs/fonts.md). The layout
// model measures text with them.
// For speed, each face compiles once into numeric tables: code point -> advance, a pair's two code points -> kern, and
// a variant's base code point * 0x10000 + its selector's offset (from U+FE00) -> advance.
//   isSelector(cp)      a variation selector (U+FE00-FE0F): no width of its own, it picks its base's glyph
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
    const adv = new Map(), kern = new Map(), variant = new Map();
    for (const [c, a] of Object.entries(f.adv)) {
      const cps = Array.from(c, (x) => x.codePointAt(0));
      if (cps.length === 2 && isSelector(cps[1])) variant.set(cps[0] * 0x10000 + cps[1] - 0xfe00, a); else adv.set(cps[0], a);
    }
    for (const [pair, k] of Object.entries(f.kern)) { const [a, b] = Array.from(pair); kern.set(a.codePointAt(0) * 0x110000 + b.codePointAt(0), k); }
    compiled[name] = { adv, kern, variant, missing: f.adv["?"] ?? Math.floor(f.upem / 2), upem: f.upem };
  }
}

export function getMetrics() {
  if (!metrics) throw new Error("font metrics not loaded");
  return metrics;
}

export const isSelector = (cp) => cp >= 0xfe00 && cp <= 0xfe0f;

/** a face's compiled tables: {adv: Map(code point -> advance), kern: Map(a * 0x110000 + b -> kern), variant: Map(base *
 *  0x10000 + selector - 0xFE00 -> advance), missing, upem} */
export function faceTables(faceName) {
  if (!compiled) throw new Error("font metrics not loaded");
  return compiled[faceName];
}

// a run's face: sqa-font's style, or sqa-code's ("Code" before it) for a run of code ({"font": "code"}), sqa-serif's
// ("Serif") for one in the older papers' Times ({"font": "serif"}), sqa-scheme's ("Scheme") for one printed in Trebuchet MS
// ({"font": "scheme"}: sqa-font's drawings on Trebuchet MS's widths)
const PREFIX = { code: "Code", serif: "Serif", scheme: "Scheme" }, FAMILY = { code: "sqa-code", serif: "sqa-serif", scheme: "sqa-scheme" };
export function face(run) {
  const b = !!run.b, i = !!run.i;
  return (PREFIX[run.font] || "") + (b && i ? "BoldItalic" : b ? "Bold" : i ? "Italic" : "Regular");
}

export const family = run => FAMILY[run.font] || "sqa-font";
