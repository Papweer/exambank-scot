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

// MathJax started once a page (its startup script loaded again would start a second MathJax over the first's
// components), then the papers' glyphs fetched and its tuning installed; a failure in either lets the next formula try
// again, the startup itself only where its script never loaded
let edMJ = null, edMJStart = null;
// The TeX extensions loaded one after another, each after those it needs (MathJax's own dependency map), before MathJax
// is made: its loader in a browser fetches an extension with the ones it needs, and runs whichever arrives first, so
// \cancel came before the enclose it is built on and failed (13 of 25 loads with the files' timings varied: audit
// ). Under Node, the converter's, they are read in order.
async function edLoadInOrder(names) {
  const needs = MathJax.config.loader.dependencies || {}, asked = new Set();
  const loaded = name => MathJax._.components.package.Package.packages.get(name)?.isLoaded;   // (what input/tex holds: tex-base, ams…)
  const one = async name => {
    if (asked.has(name) || loaded(name)) return;
    asked.add(name);
    for (const d of needs[name] || []) await one(d);
    await MathJax.loader.load(name);
  };
  for (const name of names) await one(name);
}
function edMathJax() {
  if (edMJ) return edMJ;
  edMJStart ||= new Promise((ok, no) => {
    const base = new URL("mathjax/", document.baseURI).href;
    const config = CORE.mjtune.mathjaxConfig({ mathjax: base.replace(/\/$/, ""), "mathjax-termes": `${base}termes` });
    const ext = config.loader.load.filter(n => n.startsWith("[tex]/"));
    window.MathJax = {
      ...config,
      loader: { ...config.loader, load: config.loader.load.filter(n => !ext.includes(n)) },
      startup: { typeset: false, ready() {
        edLoadInOrder(ext).then(() => { MathJax.startup.defaultReady(); return MathJax.startup.promise; })
          .then(() => MathJax.startup.output.font.loadDynamicFiles()).then(ok, no);   // (every range of the font first, as the converter:
      } },                                                                          //  the tuning changes glyphs in them all)
    };
    const s = document.createElement("script");
    s.src = `${base}startup.js`;
    s.onerror = () => { edMJStart = null; no(new Error("MathJax could not load")); };
    document.head.appendChild(s);
  });
  return edMJ = edMJStart.then(() => fetch(new URL(SITE.mathjax.glyphs, document.baseURI)).then(r => jsonOf(r, "glyphs")))   // (the papers' glyphs)
    .then(g => { const tuned = CORE.mjtune.install(MathJax, g, SITE.mathjax.tuning); tuned.setStyle(SITE.mathjax.style); return tuned; })
    .catch(err => { edMJ = null; throw err; });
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
