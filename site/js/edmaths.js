// MathJax and MathLive in the editor (docs/site/editor.md, "Formulas": the site shows formulas from each
// question's maths cache, and loads MathJax only to typeset LaTeX the user changes). Both are loaded the first time a
// formula is opened, from build/mathjax/ (MathJax 4's loader, core, TeX input and SVG output, without its menu and
// speech, and the Termes font, and the papers' glyphs, mathjax/glyphs.json) and build/mathlive/ (site/build.py copies them
// from node_modules). MathJax is set up and
// tuned by the module the converter's is (core/mjtune.js: the same extensions, the papers' glyphs, MathType's spacing
// and script sizes, SITE.mathjax), so a formula typeset here is drawn as the bank's are, its run's own settings too.
//   edTypeset(tex, size, own, doc?) -> Promise<{ok, error, svg, w, h, d}>   (w, h above the baseline, d below it: pt;
//     doc: its document's equation style, the question's maths_styles[eq] ({params, cdot?, point?}), over the shared style)
//   edMathLive() -> Promise<MathLive>                                (the visual formula editor, edtext.js)

let edMJ = null;
function edMathJax() {
  if (edMJ) return edMJ;
  return edMJ = new Promise((ok, no) => {
    const fail = err => { edMJ = null; no(err); };         // (any failure: the next formula tries again)
    const base = new URL("mathjax/", document.baseURI).href, config = CORE.mjtune.mathjaxConfig({ mathjax: base.replace(/\/$/, ""), "mathjax-termes": `${base}termes` });
    config.loader.load.splice(config.loader.load.indexOf("[tex]/cancel"), 0, "[tex]/enclose");   // (cancel's own package first: the browser's
    window.MathJax = {                                                                            //  loader sometimes ran cancel before it)
      ...config,
      startup: { typeset: false, ready() {
        MathJax.startup.defaultReady();
        const glyphs = fetch(new URL(SITE.mathjax.glyphs, document.baseURI)).then(r => r.json());       // (the papers' glyphs:
        Promise.all([glyphs, MathJax.startup.promise.then(() => MathJax.startup.output.font.loadDynamicFiles())]).then(([g]) => {   //  every
          const tuned = CORE.mjtune.install(MathJax, g, SITE.mathjax.tuning);                               //  range of the font
          tuned.setStyle(SITE.mathjax.style);                                                               //  first, as the
          ok(tuned);                                                                                        //  converter: the tuning
        }, fail);                                                                                           //  changes glyphs in them all)
      } },
    };
    const s = document.createElement("script");
    s.src = `${base}startup.js`;
    s.onerror = () => fail(new Error("MathJax could not load"));
    document.head.appendChild(s);
  });
}
let edTypesetting = Promise.resolve();                      // (one at a time: a formula's settings are MathJax-wide)
function edTypeset(tex, size, own = {}, doc = null) {
  const job = edTypesetting.then(async () => {
    const tuned = await edMathJax(), style = SITE.mathjax.style;
    tuned.setStyle(doc ? { ...style, ...doc, params: { ...style.params, ...doc.params } } : style);
    const t = await tuned.typesetAsync(tex, own || {});
    return { ok: t.ok, error: t.ok ? null : "This LaTeX has a mistake", ...CORE.mjtune.sized(t, size, (own && own.sy) || 1) };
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
