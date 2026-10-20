// MathJax tuned to look like MathType (docs/converter.md, "MathJax"): the papers' digits, circled numbers, operators,
// brackets, arrows and big operators over Termes's (shared/mathjax/glyphs.json, tools/mathjax_glyphs.py), MathType's
// spacing, script sizes and font parameters (shared/mathjax/style.json, tools/fit_mathjax.py), and a formula's own
// settings, as its run carries them (docs/data_format.md): ss (its scripts' share of its size), rel and bin (the space
// either side of its relations and of its binary operators, em), num (its numbers' share of its size), arrow (its
// arrows' length, em: each drawn that long, its shaft lengthened as tools/mathjax_glyphs.py's lengthened; a labelled
// arrow, \xrightarrow, stretched to it at least), digits ("serif": Termes's, Times's clone, as the Word schemes print
// them; else the house font's, MathType's Trebuchet) and letters ("sans": its upright letters in the house font's
// face; else Termes's). One module for the converter (tools/mathcheck.mjs, under Node) and the editor (edmaths.js),
// so a formula typeset in either is drawn the same.
//   tuneMathJax(MathJax, style, glyphs) -> settings(own): the tuning put in place once; settings(own) before each
//       formula (they are MathJax-wide: one formula at a time)
//   strokedRules(svg, MathJax) -> the SVG with a table's rules (an augmented matrix's separator) stroked on them, a
//       fraction bar's thickness, so it draws them with no stylesheet (the site's)
// A radical's sign is as tall as its radicand needs, as MathType draws it: Termes has it in seven sizes 0.38 em apart,
// and MathJax centres the radicand in the first tall enough, its vinculum riding up to 0.19 em above where MathType's
// hugs it; so the sign comes in steps of SURD_STEP em to SURD_MAX, each Termes's size below it lengthened (its upper
// half moved up: the long stroke steeper, its check as it was).

const ARROWS = [0x2192, 0x2190, 0x2194, 0x21D2, 0x21D0, 0x21D4, 0x27F6, 0x27F5, 0x27F7, 0x27F9, 0x27F8, 0x27FA];
const PATH_ARGS = { M: "xy", L: "xy", T: "xy", H: "x", V: "y", Q: "xyxy", S: "xyxy", C: "xyxyxy", Z: "" };
const SQRT = 0x221A, SURD_STEP = 0.04, SURD_MAX = 6;

// a path's points beyond `at` along x or y (font units) moved on by `by`
function moved(p, axisOf, at, by) {
  let cmd = "M", k = 0;
  return p.replace(/([MLTHVQSCZ])|(-?[\d.]+)/g, (m, c, n) => {
    if (c) { cmd = c; k = 0; return c; }
    const axis = PATH_ARGS[cmd][k++ % PATH_ARGS[cmd].length];
    return axis === axisOf && +n > at ? String(Math.round(+n + by)) : n;
  });
}

// an arrow drawn len em long: its points right of its middle moved on
const lengthened = ([h, d, w, opts], len) => [h, d, len, { ...opts, p: moved(opts.p, "x", w * 500, (len - w) * 1000) }];

// a radical's sign `add` em taller: its points above its middle moved up
const taller = ([h, d, w, opts], add) => [h + add, d, w, { ...opts, p: moved(opts.p, "y", (h - d) * 500, add * 1000) }];

function surdSizes(font) {
  const delim = font.delimiters[SQRT];
  const own = delim.sizes.map((s, i) => ({ s, glyph: font.variant[font.sizeVariants[i]].chars[SQRT] }));
  const sizes = [own[0].s], variants = [0];
  for (let k = 1; own[0].s + k * SURD_STEP <= SURD_MAX; k++) {
    const H = own[0].s + k * SURD_STEP, from = own.filter(o => o.s <= H + 1e-9).pop(), name = `-surd${k}`;
    font.createVariant(name);
    font.variant[name].chars[SQRT] = taller(from.glyph, H - from.s);
    font.sizeVariants.push(name);
    sizes.push(Math.round(H * 1000) / 1000); variants.push(font.sizeVariants.length - 1);
  }
  Object.assign(delim, { sizes, variants });
}

export function tuneMathJax(MathJax, style, glyphs) {
  const font = MathJax.startup.output.font, chars = font.variant.normal.chars;
  const digits = [..."0123456789"].map(c => c.codePointAt(0));
  // the digits' two faces: Termes's own and the house font's (glyphs.json's); the upright letters' two: Termes's and
  // the house font's (glyphs.json's "letters")
  const serif = Object.fromEntries(digits.map(c => [c, chars[c]]));
  const lettersSans = glyphs.letters || {};
  const lettersSerif = Object.fromEntries(Object.keys(lettersSans).map(c => [c, chars[+c]]));
  for (const [code, data] of Object.entries(glyphs.normal || {}))
    for (const v of ["normal", ...font.stretchVariants])     // (stretched brackets take their pieces from these)
      if (v === "normal" || font.variant[v]?.chars[+code]) font.variant[v].chars[+code] = data;
  for (const [code, d] of Object.entries(glyphs.delimiters || {}))   // tall brackets from the pieces
    Object.assign(font.delimiters[+code], d);
  for (const [code, data] of Object.entries(glyphs.arrows || {}))     // (the normal variant's alone: a labelled arrow
    chars[+code] = data;                                              //  is stretched from Termes's own pieces)
  for (const [code, data] of Object.entries(glyphs.largeop || {}))    // MathType's large ∫ ∑ ∏ (display style's)
    font.variant["-largeop"].chars[+code] = data;
  const sans = Object.fromEntries(digits.map(c => [c, chars[c]]));
  surdSizes(font);
  Object.assign(font.params, style.params || {});
  const Mo = MathJax.startup.output.factory.getNodeClass("mo"), getWH = Mo.prototype.getWH;   // a tall bracket over
  Mo.prototype.getWH = function (WH) {                                // and under its content by MathType's margin
    const s = getWH.call(this, WH);                                   // (style.fence, em each way; TeX's meet it)
    return WH.length === 2 && s > 0 ? s + 2 * (style.fence || 0) : s;
  };
  if (style.surd_gap) {                                   // a radical's vinculum over its radicand by MathType's gap:
    const Msqrt = MathJax.startup.output.factory.getNodeClass("msqrt");   // TeX's clearance and style.surd_gap more,
    const clearance = node => {                                           // the sign as much taller (a root's index
      const t = node.font.params.rule_thickness;                          // the same: mroot is an msqrt)
      return node.font.params.surd_height + (node.node.attributes.get("displaystyle") ? node.font.params.x_height : t) / 4;
    };
    Msqrt.prototype.getStretchedSurd = function () {
      const { h, d } = this.childNodes[this.base].getOuterBBox();
      this.surdH = h + d + this.font.params.rule_thickness + clearance(this) + style.surd_gap;
      this.surd.getStretchedVariant([this.surdH - d, d], true);
    };
    Msqrt.prototype.getPQ = function (sbox) {             // (a sign taller than asked: the radicand centred in it)
      const p = this.node.attributes.get("displaystyle") ? this.font.params.x_height : this.font.params.rule_thickness;
      return [p, clearance(this) + style.surd_gap + Math.max(0, sbox.h + sbox.d - this.surdH) / 2];
    };
  }
  const SPACE = MathJax._.util.lengths.MATHSPACE;
  Object.assign(SPACE, style.space || {});
  const styleSpace = { ...SPACE }, N = MathJax._.core.MmlTree.MmlNodes;
  const script = style.script || 1 / Math.sqrt(2), number = style.number || 11 / 12;
  const arrows = Object.fromEntries(ARROWS.filter(c => chars[c]).map(c => [c, chars[c]]));
  let numbers = null, arrowLength = null;                 // the numbers' size against the style's; the arrows' length
  const labelled = n => {                                 // the arrow of \xrightarrow and its like: an over or under
    const p = n.isKind("mo") && n.parent;                 // script's stretchy base
    return !!p && (p.isKind("mover") || p.isKind("munder") || p.isKind("munderover")) && p.childNodes[0] === n &&
      arrows[n.getText().codePointAt(0)] !== undefined;
  };
  MathJax.startup.input[0].postFilters.add(({ data }) => {
    if (numbers) data.root.walkTree(n => { if (n.isKind("mn")) n.attributes.set("mathsize", numbers); });
    if (arrowLength) data.root.walkTree(n => { if (labelled(n)) n.attributes.set("minsize", `${arrowLength}em`); });
    if (style.close_sup) data.root.walkTree(n => {        // a power on a closing bracket raised as MathType raises
      const b = (n.isKind("msup") || n.isKind("msubsup")) && n.childNodes[0];   // it (style.close_sup, em: TeX's
      if (b && b.isKind("mo") && ")]}".includes(b.getText()))                   //  sits as on a letter)
        n.attributes.set("superscriptshift", `${style.close_sup}em`);
    });
  });
  return function settings(own = {}) {
    N.math.MmlMath.defaults.scriptsizemultiplier = own.ss || script;
    N.mstyle.MmlMstyle.defaults.scriptsizemultiplier = own.ss || script;
    SPACE.thickmathspace = (own.rel ?? styleSpace.thickmathspace) || 1e-4;     // (0 is no space to MathJax: none
    SPACE.mediummathspace = (own.bin ?? styleSpace.mediummathspace) || 1e-4;   //  set, so a ten-thousandth of an em)
    numbers = own.num ? `${(own.num / number * 100).toFixed(3)}%` : null;      // (the digits are drawn at `number`)
    arrowLength = own.arrow || null;
    for (const [c, glyph] of Object.entries(arrows)) chars[c] = own.arrow ? lengthened(glyph, own.arrow) : glyph;
    Object.assign(chars, own.digits === "serif" ? serif : sans);
    Object.assign(chars, own.letters === "sans" ? lettersSans : lettersSerif);
  };
}

export function strokedRules(svg, MathJax) {
  const width = Math.round(MathJax.startup.output.font.params.rule_thickness * 1000);
  return svg.replace(/<line data-line="([^"]*)" class="mjx-(solid|dashed|dotted)"/g, (m, k, style) =>
    `<line data-line="${k}" stroke="currentColor" stroke-width="${width}"` +
    (style === "dashed" ? ' stroke-dasharray="140"' : style === "dotted" ? ' stroke-dasharray="0,140" stroke-linecap="round"' : ""));
}
