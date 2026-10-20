// MathJax and MathLive in the editor (docs/editor.md, "Text and formulas": the site shows formulas from each
// question's maths cache, and loads MathJax only to typeset LaTeX the user changes). Both are loaded the first time a
// formula is opened, from build/mathjax/ (MathJax 4's loader, core, TeX input and SVG output, without its menu and
// speech, and the Termes font) and build/mathlive/ (site/build.py copies them from node_modules). MathJax is tuned by
// the module the converter's tools/mathcheck.mjs tunes it with (core/mjtune.js: the papers' glyphs, MathType's spacing
// and script sizes, SITE.mathjax), so a formula typeset here is drawn as the bank's are, its run's own settings too.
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
      startup: { typeset: false, ready() { MathJax.startup.defaultReady(); MathJax.startup.promise.then(() => {
        edSettings = CORE.mjtune.tuneMathJax(MathJax, SITE.mathjax.style, SITE.mathjax.glyphs); ok(MathJax); }, fail); } },
    };
    const s = document.createElement("script");
    s.src = `${base}startup.js`;
    s.onerror = () => { edMJ = null; fail(new Error("MathJax could not load")); };
    document.head.appendChild(s);
  });
}
let edSettings = null;                                      // a formula's own settings put in place (mjtune.js)
let edTypesetting = Promise.resolve();                      // (one at a time: the settings are MathJax-wide)
function edTypeset(tex, size, own = {}) {
  const job = edTypesetting.then(async () => {
    const MJ = await edMathJax();
    edSettings(own || {});
    const node = await MJ.tex2svgPromise(tex, { display: false });
    const svg = node.querySelector("svg");
    const err = svg.getAttribute("data-mjx-error") || (node.outerHTML.includes("merror") ? "This LaTeX has a mistake" : null);
    const vb = svg.getAttribute("viewBox").split(/\s+/).map(Number);
    if (own && own.sy) svg.setAttribute("preserveAspectRatio", "none");   // (its vertical scale: drawn to its box)
    const out = CORE.mjtune.strokedRules(svg.outerHTML, MathJax);
    const sy = (own && own.sy) || 1;
    return { ok: !err, error: err ? String(err) : null, svg: out, w: vb[2] / 1000 * size, h: -vb[1] / 1000 * size * sy, d: (vb[3] + vb[1]) / 1000 * size * sy };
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
