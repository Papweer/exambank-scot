// MathJax and MathLive in the editor (docs/editor.md, "Text and formulas": the site shows formulas from each
// question's maths cache, and loads MathJax only to typeset LaTeX the user changes). Both are loaded the first time a
// formula is opened, from build/mathjax/ (MathJax 4's loader, core, TeX input and SVG output, without its menu and
// speech, and the Termes font) and build/mathlive/ (site/build.py copies them from node_modules). MathJax is tuned
// exactly as the converter's tools/mathcheck.mjs tunes it (the papers' digits and operators, MathType's spacing and
// script sizes: SITE.mathjax), so a formula typeset here is drawn as the bank's are, its own settings too (its run's
// ss, rel, bin, num and arrow: its scripts' share of its size, the space either side of its relations and of its
// binary operators, its numbers' share, its arrows' length; docs/data_format.md).
//   edTypeset(tex, size, own) -> Promise<{ok, error, svg, w, h, d}>   (w, h above the baseline, d below it: pt)
//   edMathLive() -> Promise<MathLive>                                (the visual formula editor, edtext.js)

let edMJ = null;
function edMathJax() {
  if (edMJ) return edMJ;
  return edMJ = new Promise((ok, fail) => {
    const base = new URL("mathjax/", document.baseURI).href;
    window.MathJax = {
      loader: { load: ["input/tex", "[tex]/mathtools", "[tex]/cancel", "output/svg"], paths: { mathjax: base.replace(/\/$/, ""), "mathjax-termes": `${base}termes` } },
      tex: { packages: { "[+]": ["mathtools", "cancel"] } },   // (\prescript: a nuclide's numbers set right, as printed;
                                                                //  \cancel: a scheme's working struck through)
      output: { font: "mathjax-termes", fontCache: "none", linebreaks: { inline: false } },
      startup: { typeset: false, ready() { MathJax.startup.defaultReady(); MathJax.startup.promise.then(() => { edTune(); ok(MathJax); }, fail); } },
    };
    const s = document.createElement("script");
    s.src = `${base}startup.js`;
    s.onerror = () => { edMJ = null; fail(new Error("MathJax could not load")); };
    document.head.appendChild(s);
  });
}
let edSpace = null, edNumbers = null, edArrows = null;      // the style's spaces; the numbers' size for the formula; the arrows
const ED_PATH_ARGS = { M: "xy", L: "xy", T: "xy", H: "x", V: "y", Q: "xyxy", S: "xyxy", C: "xyxyxy", Z: "" };
function edLengthened([h, d, w, opts], len) {               // an arrow drawn len em long (tools/mathcheck.mjs's lengthened)
  const dx = (len - w) * 1000, mid = w * 500;
  let cmd = "M", k = 0;
  const p = opts.p.replace(/([MLTHVQSCZ])|(-?[\d.]+)/g, (m, c, n) => {
    if (c) { cmd = c; k = 0; return c; }
    const axis = ED_PATH_ARGS[cmd][k++ % ED_PATH_ARGS[cmd].length];
    return axis === "x" && +n > mid ? String(Math.round(+n + dx)) : n;
  });
  return [h, d, len, { ...opts, p }];
}
function edTune() {                                         // (tools/mathcheck.mjs, line for line)
  const { style, glyphs } = SITE.mathjax, font = MathJax.startup.output.font;
  for (const [code, data] of Object.entries(glyphs.normal || {}))
    for (const v of ["normal", ...font.stretchVariants])
      if (v === "normal" || font.variant[v]?.chars[+code]) font.variant[v].chars[+code] = data;
  for (const [code, d] of Object.entries(glyphs.delimiters || {})) Object.assign(font.delimiters[+code], d);
  for (const [code, data] of Object.entries(glyphs.arrows || {})) font.variant.normal.chars[+code] = data;   // (the normal variant's alone)
  Object.assign(font.params, style.params || {});
  Object.assign(MathJax._.util.lengths.MATHSPACE, style.space || {});
  edSpace = { ...MathJax._.util.lengths.MATHSPACE };
  edArrows = Object.fromEntries([0x2192, 0x2190, 0x2194, 0x21D2, 0x21D0, 0x21D4, 0x27F6, 0x27F5, 0x27F7, 0x27F9, 0x27F8, 0x27FA]
    .filter(c => font.variant.normal.chars[c]).map(c => [c, font.variant.normal.chars[c]]));
  MathJax.startup.input[0].postFilters.add(({ data }) => {
    if (edNumbers) data.root.walkTree(n => { if (n.isKind("mn")) n.attributes.set("mathsize", edNumbers); });
  });
}
function edSettings(own) {                                  // a formula's own settings, else the style's
  const { style } = SITE.mathjax, N = MathJax._.core.MmlTree.MmlNodes, S = MathJax._.util.lengths.MATHSPACE;
  const share = own.ss || style.script || 1 / Math.SQRT2;
  N.math.MmlMath.defaults.scriptsizemultiplier = share;
  N.mstyle.MmlMstyle.defaults.scriptsizemultiplier = share;
  S.thickmathspace = (own.rel ?? edSpace.thickmathspace) || 1e-4;       // (0 is no space to MathJax: none set)
  S.mediummathspace = (own.bin ?? edSpace.mediummathspace) || 1e-4;
  edNumbers = own.num ? `${(own.num / (style.number || 11 / 12) * 100).toFixed(3)}%` : null;
  const chars = MathJax.startup.output.font.variant.normal.chars;
  for (const [c, glyph] of Object.entries(edArrows)) chars[c] = own.arrow ? edLengthened(glyph, own.arrow) : glyph;
}
let edTypesetting = Promise.resolve();                      // (one at a time: the settings are MathJax-wide)
function edTypeset(tex, size, own = {}) {
  const job = edTypesetting.then(async () => {
    const MJ = await edMathJax();
    edSettings(own || {});
    const node = await MJ.tex2svgPromise(tex, { display: false });
    const svg = node.querySelector("svg");
    const err = svg.getAttribute("data-mjx-error") || (node.outerHTML.includes("merror") ? "This LaTeX has a mistake" : null);
    const vb = svg.getAttribute("viewBox").split(/\s+/).map(Number);
    return { ok: !err, error: err ? String(err) : null, svg: svg.outerHTML, w: vb[2] / 1000 * size, h: -vb[1] / 1000 * size, d: (vb[3] + vb[1]) / 1000 * size };
  });
  edTypesetting = job.catch(() => {});
  return job;
}
let edML = null;
function edMathLive() {
  return edML ||= import(new URL("mathlive/mathlive.min.mjs", document.baseURI).href).then(ML => {
    ML.MathfieldElement.fontsDirectory = new URL("mathlive/fonts/", document.baseURI).href;
    ML.MathfieldElement.soundsDirectory = null;
    return ML;
  }, e => { edML = null; throw e; });
}
