// MathJax and MathLive in the editor (docs/site/editor.md, "Formulas": the site shows formulas from each
// question's maths cache, and loads MathJax only to typeset LaTeX the user changes), and MathJax for a given's formula
// typed in the builder (in app.js, so the builder needs no editor). Both are loaded the first time a formula is opened,
// from build/mathjax/ (MathJax 4's loader, core, TeX input and SVG output, without its menu and
// speech, and the Termes font, and the papers' glyphs, mathjax/glyphs.json) and build/mathlive/ (site/build.py copies them
// from node_modules). MathJax is set up and
// tuned by the module the converter's is (core/mjtune.js: the same extensions, the papers' glyphs, MathType's spacing
// and script sizes, SITE.mathjax), so a formula typeset here is drawn as the bank's are, its run's own settings too.
//   edTypeset(tex, size, own, doc?) -> Promise<{ok, error, svg, w, h, d}>   (w, h above the baseline, d below it: pt;
//     doc: its document's equation style, the question's maths_styles[eq] ({params, cdot?, point?, and the ink and spacing
//     measures it was fitted with: ink, op_ink, op_shift, bracket, surd, matrix_gap, stretch_pad}), over the shared style)
//   edTypesetRuns(runs, size, doc?) -> Promise<how many were added>  (runs' formulas with no drawing typeset into the
//     page's cache: a given's typed in the builder or the editor)
//   edMathLive() -> Promise<MathLive>                                (the visual formula editor, edtext.js)

// MathJax started once a page (its startup script loaded again would start a second MathJax over the first's
// components), then the papers' glyphs fetched and its tuning installed; a failure in either lets the next formula try
// again, the startup itself only where its script never loaded
let edMJ = null, edMJStart = null;
// What MathLive writes from its keys and typing that MathJax has no macro for, drawn as MathLive shows it (the
// converter never writes these: only a formula edited here holds one)
const ED_ML_MACROS = {
  degree: "°", pounds: "£", bm: ["\\boldsymbol{#1}", 1], slash: "/",
  exponentialE: "\\mathrm{e}", imaginaryI: "\\mathrm{i}", imaginaryJ: "\\mathrm{j}", differentialD: "\\mathrm{d}",
  Colon: "\\mathrel{∷}", questeq: "\\mathrel{≟}", roundimplies: "\\mathrel{⥰}", twoheadrightarrowtail: "\\mathrel{⤖}",
  larr: "\\leftarrow", lArr: "\\Leftarrow", lrArr: "\\Leftrightarrow", biconditional: "\\leftrightarrow",
  nsubset: "\\not\\subset", nsupset: "\\not\\supset",
  intclockwise: "\\mathop{∱}", varointclockwise: "\\mathop{∲}", ointctrclockwise: "\\mathop{∳}", intctrclockwise: "\\mathop{⨑}",
  overlinesegment: ["\\overline{#1}", 1], underlinesegment: ["\\underline{#1}", 1],
  overgroup: ["\\overparen{#1}", 1], undergroup: ["\\underparen{#1}", 1],
};
// The TeX extensions loaded one after another, each after those it needs (MathJax's own dependency map), before MathJax
// is made: its loader in a browser fetches an extension with the ones it needs, and runs whichever arrives first, so
// \cancel came before the enclose it is built on and failed (13 of 25 loads with the files' timings varied).
// Under Node, the converter's, they are read in order.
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
      tex: { ...config.tex, macros: { ...config.tex.macros, ...ED_ML_MACROS } },
      loader: { ...config.loader, load: config.loader.load.filter(n => !ext.includes(n)) },
      startup: { typeset: false, ready() {
        edLoadInOrder(ext).then(() => { MathJax.startup.defaultReady(); return MathJax.startup.promise; })
          .then(() => MathJax.startup.output.font.loadDynamicFiles()).then(ok, no);   // (every range of the font first, as the converter:
      } },                                                                          //  the tuning changes glyphs in them all)
    };
    loadScript(`${base}startup.js`).catch(() => { edMJStart = null; no(new Error("MathJax failed to load")); });
  });
  return edMJ = edMJStart.then(() => getJson(new URL(SITE.mathjax.glyphs, document.baseURI), "glyphs"))   // (the papers' glyphs)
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
// Each formula typeset once at a time; one MathJax cannot read is not tried again (a page drawing it again at each
// change asks once), one MathJax failed to load for is, at the next draw
const edRunsBusy = new Map(), edRunsBad = new Set();
async function edTypesetRuns(runs, size, doc = null) {
  let added = 0;
  for (const r of runs || []) {
    if (!("tex" in r) || CORE.maths.mathsBox(r, size)) continue;
    const key = CORE.maths.mathsKey(r.tex, size, r);
    if (edRunsBad.has(key)) continue;
    if (!edRunsBusy.has(key)) edRunsBusy.set(key, edTypeset(r.tex, size, {}, doc).then(res => {
      if (!res.ok) { edRunsBad.add(key); return false; }
      addMaths({ [key]: { w: res.w, h: res.h, d: res.d, svg: res.svg } });
      return true;
    }, () => false).finally(() => edRunsBusy.delete(key)));
    if (await edRunsBusy.get(key)) added++;
  }
  return added;
}
let edML = null;
function edMathLive() {
  return edML ||= import(new URL("mathlive/mathlive.min.mjs", document.baseURI).href).then(ML => {
    ML.MathfieldElement.fontsDirectory = new URL("mathlive/fonts/", document.baseURI).href;
    ML.MathfieldElement.soundsDirectory = null;
    return ML;
  }, e => { edML = null; throw e; });
}
