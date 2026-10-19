// MathJax 4 (Termes font, SVG) under Node: LaTeX in, typeset formulas out (docs/converter.md, "MathJax"), with the
// papers' digits and operators (shared/mathjax/glyphs.json) and MathType's spacing (shared/mathjax/style.json).
//   echo '[{"id": "f1", "tex": "r=\\frac{2GM}{c^{2}}", "size": 11}]' | node tools/mathcheck.mjs
// A job may carry a formula's own settings (docs/data_format.md): script (its scripts' share of its size), rel and bin
// (the space either side of its relations and of its binary operators, em), num (its numbers' share of its size),
// arrow (its arrows' length, em: each drawn that long, its shaft lengthened, as tools/mathjax_glyphs.py's lengthened).
//   node tools/mathcheck.mjs --serve: one batch per line in, one line of results out, until stdin closes (the
//   converter keeps one process for a run: tools/converter/mathjax.py)
// For each: {id, ok, error, svg, w, h, d (pt: width, height above the baseline, depth below it), glyphs: [{c, x, y,
// s, path}], rules: [{x, y, w, h, path}]} with x, y in pt from the formula's origin (y down), s the glyph's scale
// (1 at the formula's size), path its place in the structure ("" on the baseline; "sup", "sub", "num", "den", "rad",
// "idx", "over", "under" joined by "/"; a prescript's "sup" or "sub" too; a matrix's cell "row0/col1"). Inline maths
// is never split across lines
// (output.linebreaks.inline = false).
import MathJax from "mathjax";
import fs from "node:fs";

await MathJax.init({
  loader: { load: ["input/tex", "output/svg", "[tex]/mathtools", "[tex]/cancel"], paths: { "mathjax-termes": "@mathjax/mathjax-termes-font" } },
  tex: { packages: { "[+]": ["mathtools", "cancel"] } },    // (\prescript: a nuclide's numbers set right, as printed;
                                                            //  \cancel: a scheme's working struck through)
  output: { font: "mathjax-termes", fontCache: "none", linebreaks: { inline: false } },
});
const A = MathJax.startup.adaptor;
// MathType's spacing and sizes (shared/mathjax/style.json, or MATHJAX_TUNE in its place when fitting): {"params": {font
// parameters: sub1, sup1, num1, denom1…}, "space": {thinmathspace…: em}, "script": the script size multiplier}
const tune = process.env.MATHJAX_TUNE ? JSON.parse(process.env.MATHJAX_TUNE)
  : JSON.parse(fs.readFileSync(new URL("../shared/mathjax/style.json", import.meta.url), "utf8"));
{                                                        // the papers' digits and operators (tools/mathjax_glyphs.py)
  const glyphs = JSON.parse(fs.readFileSync(new URL("../shared/mathjax/glyphs.json", import.meta.url), "utf8"));
  const font = MathJax.startup.output.font;
  for (const [code, data] of Object.entries(glyphs.normal || {}))
    for (const v of ["normal", ...font.stretchVariants])  // (stretched brackets take their pieces from these)
      if (v === "normal" || font.variant[v]?.chars[+code]) font.variant[v].chars[+code] = data;
  for (const [code, d] of Object.entries(glyphs.delimiters || {}))   // tall brackets from the pieces
    Object.assign(font.delimiters[+code], d);
  for (const [code, data] of Object.entries(glyphs.arrows || {}))     // (the normal variant's alone: a labelled arrow
    font.variant.normal.chars[+code] = data;                          //  is stretched from Termes's own pieces)
}
Object.assign(MathJax.startup.output.font.params, tune.params || {});
Object.assign(MathJax._.util.lengths.MATHSPACE, tune.space || {});
const N = MathJax._.core.MmlTree.MmlNodes;
const SPACE = MathJax._.util.lengths.MATHSPACE, STYLE_SPACE = { ...SPACE };
const SCRIPT = tune.script || 1 / Math.sqrt(2), NUMBER = tune.number || 11 / 12;
let numbers = null;                                       // the numbers' size against the style's, for this formula
const ARROWS = Object.fromEntries([0x2192, 0x2190, 0x2194, 0x21D2, 0x21D0, 0x21D4, 0x27F6, 0x27F5, 0x27F7, 0x27F9, 0x27F8, 0x27FA]
  .filter(c => MathJax.startup.output.font.variant.normal.chars[c]).map(c => [c, MathJax.startup.output.font.variant.normal.chars[c]]));
const PATH_ARGS = { M: "xy", L: "xy", T: "xy", H: "x", V: "y", Q: "xyxy", S: "xyxy", C: "xyxyxy", Z: "" };
function lengthened([h, d, w, opts], len) {               // an arrow drawn len em long: its points right of its middle moved on
  const dx = (len - w) * 1000, mid = w * 500;
  let cmd = "M", k = 0;
  const p = opts.p.replace(/([MLTHVQSCZ])|(-?[\d.]+)/g, (m, c, n) => {
    if (c) { cmd = c; k = 0; return c; }
    const axis = PATH_ARGS[cmd][k++ % PATH_ARGS[cmd].length];
    return axis === "x" && +n > mid ? String(Math.round(+n + dx)) : n;
  });
  return [h, d, len, { ...opts, p }];
}
MathJax.startup.input[0].postFilters.add(({ data }) => {
  if (numbers) data.root.walkTree(n => { if (n.isKind("mn")) n.attributes.set("mathsize", numbers); });
});
function settings(job) {                                  // a formula's own settings, else the style's (MathJax-wide:
  N.math.MmlMath.defaults.scriptsizemultiplier = job.script || SCRIPT;                    //  one formula at a time)
  N.mstyle.MmlMstyle.defaults.scriptsizemultiplier = job.script || SCRIPT;
  SPACE.thickmathspace = (job.rel ?? STYLE_SPACE.thickmathspace) || 1e-4;     // (0 is no space to MathJax: none
  SPACE.mediummathspace = (job.bin ?? STYLE_SPACE.mediummathspace) || 1e-4;   //  set, so a ten-thousandth of an em)
  numbers = job.num ? `${(job.num / NUMBER * 100).toFixed(3)}%` : null;   // (the digits are drawn at NUMBER of the size)
  for (const [c, glyph] of Object.entries(ARROWS))
    MathJax.startup.output.font.variant.normal.chars[c] = job.arrow ? lengthened(glyph, job.arrow) : glyph;
}
const ROLE = { mfrac: ["num", "den"], msup: ["", "sup"], msub: ["", "sub"], msubsup: ["", "sub", "sup"],
               msqrt: ["rad"], mroot: ["rad", "idx"], mover: ["", "over"], munder: ["", "under"],
               munderover: ["", "under", "over"] };

function parseTransform(t) {
  let m = [1, 0, 0, 1, 0, 0];
  for (const [, op, args] of (t || "").matchAll(/(translate|scale|matrix)\(([^)]*)\)/g)) {
    const v = args.split(/[ ,]+/).filter(Boolean).map(Number);
    let n;
    if (op === "translate") n = [1, 0, 0, 1, v[0], v[1] || 0];
    else if (op === "scale") n = [v[0], 0, 0, v.length > 1 ? v[1] : v[0], 0, 0];
    else n = v;
    m = [m[0] * n[0] + m[2] * n[1], m[1] * n[0] + m[3] * n[1], m[0] * n[2] + m[2] * n[3], m[1] * n[2] + m[3] * n[3],
         m[0] * n[4] + m[2] * n[5] + m[4], m[1] * n[4] + m[3] * n[5] + m[5]];
  }
  return m;
}
const mul = (m, n) => [m[0] * n[0] + m[2] * n[1], m[1] * n[0] + m[3] * n[1], m[0] * n[2] + m[2] * n[3],
                       m[1] * n[2] + m[3] * n[3], m[0] * n[4] + m[2] * n[5] + m[4], m[1] * n[4] + m[3] * n[5] + m[5]];

function walk(node, m, path, out, k) {
  if (A.kind(node) === "#text") return;
  const t = A.getAttribute(node, "transform");
  if (t) m = mul(m, parseTransform(t));
  const tag = A.kind(node);
  const mml = A.getAttribute(node, "data-mml-node");
  if (tag === "path" && A.getAttribute(node, "data-c")) {
    const c = String.fromCodePoint(parseInt(A.getAttribute(node, "data-c"), 16));
    out.glyphs.push({ c, x: m[4] / 1000 * k, y: -m[5] / 1000 * k, s: Math.abs(m[3]), path: path.join("/") });
  } else if (tag === "rect") {
    const x = +A.getAttribute(node, "x") || 0, y = +A.getAttribute(node, "y") || 0;
    const w = +A.getAttribute(node, "width") || 0, h = +A.getAttribute(node, "height") || 0;
    out.rules.push({ x: (m[0] * x + m[4]) / 1000 * k, y: -(m[3] * (y + h) + m[5]) / 1000 * k,
                     w: Math.abs(m[0] * w) / 1000 * k, h: Math.abs(m[3] * h) / 1000 * k, path: path.join("/") });
  }
  const kids = A.childNodes(node).filter(n => A.kind(n) !== "#text");
  if (mml === "msqrt") {                                   // the surd and everything under it: the radicand
    kids.forEach(child => walk(child, m, path.concat("rad"), out, k));
    return;
  }
  const elems = kids.filter(n => A.getAttribute(n, "data-mml-node"));
  let roles = ROLE[mml];
  if (mml === "msubsup" && elems.length === 3) {          // the higher script is the superscript, whatever the order
    const up = n => parseTransform(A.getAttribute(n, "transform"))[5];
    roles = up(elems[1]) > up(elems[2]) ? ["", "sup", "sub"] : ["", "sub", "sup"];
  }
  if (mml === "mtable" || mml === "mtr") {                 // a matrix's cells: places of their own, "row0/col1"
    const inner = mml === "mtable" ? "mtr" : "mtd", word = mml === "mtable" ? "row" : "col";
    const cells = kids.filter(n => A.getAttribute(n, "data-mml-node") === inner);
    kids.forEach(child => walk(child, m, cells.includes(child) ? path.concat(word + cells.indexOf(child)) : path, out, k));
    return;
  }
  if (mml === "mmultiscripts") {                           // (pre)scripts in unnamed wrappers: raised, a superscript
    kids.forEach(child => {
      const up = A.getAttribute(child, "data-mml-node") ? null : parseTransform(A.getAttribute(child, "transform"))[5];
      walk(child, m, up === null ? path : path.concat(up > 0 ? "sup" : "sub"), out, k);
    });
    return;
  }
  kids.forEach(child => {
    let p = path;
    if (roles && A.getAttribute(child, "data-mml-node")) {
      const role = roles[elems.indexOf(child)];
      if (role) p = path.concat(role);
    }
    walk(child, m, p, out, k);
  });
}

async function typeset(jobs) {
  const results = [];
  for (const job of jobs) results.push(await one(job));
  return results;
}

async function one(job) {
  const r = { id: job.id, ok: false };
  try {
    settings(job);
    const node = await MathJax.tex2svgPromise(job.tex, { display: false });
    const svg = A.firstChild(node);
    const err = A.getAttribute(svg, "data-mjx-error") || (A.outerHTML(node).includes("merror") ? "error" : null);
    const vb = A.getAttribute(svg, "viewBox").split(/\s+/).map(Number);
    const k = job.size;
    r.w = vb[2] / 1000 * k; r.h = -vb[1] / 1000 * k; r.d = (vb[3] + vb[1]) / 1000 * k;
    r.glyphs = []; r.rules = [];
    const out = { glyphs: r.glyphs, rules: r.rules };
    walk(svg, [1, 0, 0, 1, 0, 0], [], out, k);
    for (const g of r.glyphs) g.y = -g.y;          // y down, like the page
    for (const x of r.rules) x.y = -x.y;
    r.svg = A.outerHTML(svg);
    r.ok = !err;
    if (err) r.error = String(err);
  } catch (e) {
    r.error = e.message;
  }
  return r;
}

if (process.argv.includes("--serve")) {
  const { createInterface } = await import("node:readline");
  for await (const line of createInterface({ input: process.stdin, crlfDelay: Infinity }))
    if (line.trim()) process.stdout.write(JSON.stringify(await typeset(JSON.parse(line))) + "\n");
} else {
  process.stdout.write(JSON.stringify(await typeset(JSON.parse(fs.readFileSync(0, "utf8")))));
}
