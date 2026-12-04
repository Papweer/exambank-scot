// MathJax tuned to look like MathType (docs/converter/4_formulas.md, "The tuning"): the papers' letters (Times New
// Roman's, traced), digits, circled numbers, operators, brackets, arrows and big operators over Termes's
// (shared/mathjax/glyphs.json, tools/mathjax_glyphs.py), MathType's
// spacing, script sizes and font parameters (a style: shared/mathjax/style.json's shape, a document's own vertical
// metrics merged in), and a formula's own settings, as its run carries them (docs/format.md): ss and ss2 (its first-
// and second-level scripts' share of its size), fs (a fraction set in the line: its parts' share, where not ss), rel
// and bin (the space either side of its relations and of its binary operators, em), num (its numbers' share of its
// size), n1 and d1 (its display fraction's numerator and denominator shifts, TeX's num1 and denom1, em), arrow (its
// arrows' length, em: each drawn that long, its shaft lengthened as tools/mathjax_glyphs.py's lengthened; a labelled arrow, \xrightarrow, stretched to it at least), vec (its vectors' arrows' height, em:
// \overrightarrow's head that tall, MathType's 0.14, where it is no 0.5), digits ("serif": Times New Roman's, as the
// Word schemes print them; else the house font's, MathType's Trebuchet) and letters ("sans": its upright letters in the
// house font's face; else Times New Roman's). Decimal points as printed: a point's variant picked by the variation
// selector after it (VARIANTS), operator dots and a document's text points spaced by the style's ink, cdot and point.
// One module for the converter (pipeline/maths/mathjax.ts, under Node) and the editor (edmaths.js), so a formula
// typeset in either is drawn the same.
//   mathjaxConfig(paths) -> MathJax's configuration (its loader's paths given: the font's, under Node or the site)
//   install(MathJax, glyphs) -> {setStyle, settings, typesetOne, typesetAsync}: the tuning put in place once per
//       MathJax; hooks read the current style when they run, so a style is set (setStyle) without reinstalling
//     setStyle(style): the style the next formulas are typeset in
//     settings(own): a formula's own settings, before it is typeset (MathJax-wide: one formula at a time)
//     typesetOne(tex, own) -> {ok, error, w, h, d, svg, node}: typeset now (every font range already loaded: the
//       converter preloads them); error TeX's message; w, h above the baseline, d below it, in em; node the SVG
//       element (the converter walks it for glyph places before the next formula)
//     typesetAsync(tex, own) -> Promise<the same>: loading what font ranges it needs (the editor)
//   sized(t, size, sy) -> {svg, w, h, d}: a typeset at a size (pt) and vertical scale (drawn squashed or stretched to
//       its box)
//   strokedRules(svg, MathJax) -> the SVG with a table's rules (an augmented matrix's separator) stroked on them, a
//       fraction bar's thickness, so it draws them with no stylesheet (the site's)
// MathType draws letters with no italic correction: TeX's (f 0.15 em, V and T 0.08, I 0.05) is taken off every
// letter, so a formula is as wide as printed and its scripts sit where MathType's do. Both digit faces are drawn at the
// glyph set's `number` of the size, so `num` sizes them alike.
// A radical's sign is as tall as its radicand needs and drawn as it prints, never Termes's heavy check: one filled outline
// at every height (surdGlyph), its widths in ems and its heights a share of its own, in steps of SURD_STEP em to SURD_MAX.

// what MathJax loads, the same in the converter and the editor: every TeX extension a formula may use loaded up front
// (\prescript: a nuclide's numbers set right, as printed; \cancel: a scheme's working struck through; \boldsymbol),
// nothing loaded on demand (the converter typesets synchronously), and an undefined command an error (MathJax 4 draws
// one as red text by default, which passed for typeset)
export function mathjaxConfig(paths) {
  return {
    loader: { load: ["input/tex", "output/svg", "[tex]/mathtools", "[tex]/cancel", "[tex]/boldsymbol"], paths },
    tex: { packages: { "[+]": ["mathtools", "cancel", "boldsymbol"], "[-]": ["noundefined", "autoload", "require"] },
      // (each macro the editor's formula field knows too: edtext.js, FX_MACROS)
      macros: { tallint: ['\\mmlToken{mo}[stretchy="true",minsize="#1em",maxsize="#1em"]{∫}', 1],   // (∫ of pieces at a height, em: MathType's tall one;
                symint: ['\\mmlToken{mo}[largeop="false",mathsize="#1em"]{∫}', 1],                //  Symbol's own at a size, em, under MathType's display one)
                caret: '\\mmlToken{mi}[mathvariant="normal"]{^}' } },                            // (a caret as printed: TeX's ^ is a script's sign)
    output: { font: "mathjax-termes", fontCache: "none", linebreaks: { inline: false } },
  };
}

const ARROWS = [0x2192, 0x2190, 0x2194, 0x21D2, 0x21D0, 0x21D4, 0x27F6, 0x27F5, 0x27F7, 0x27F9, 0x27F8, 0x27FA];
const PATH_ARGS = { M: "xy", L: "xy", T: "xy", H: "x", V: "y", Q: "xyxy", S: "xyxy", C: "xyxyxy", Z: "" };
const SQRT = 0x221A, SURD_STEP = 0.04, SURD_MAX = 6;
// a radical's sign as printed, the same in 1,982 outlines of the N5, Higher and AH Maths and Physics papers from 0.9 em tall
// to 4: points [across, em; up, a share of its height] from its tick's end over to the bar and back under it. SURD_LEFT
// em before its ink in its box, SURD_WIDE em of ink, what its bar's rule starts from
const SURD_OVER = [[0, 0.329], [0.137, 0.399], [0.35, 0.09], [0.595, 1]], SURD_UNDER = [[0.375, 0], [0.326, 0], [0.083, 0.345], [0.02, 0.31]];
const SURD_LEFT = 0.02, SURD_WIDE = 0.632;
// letters, as MathJax keys them: Latin, Greek, and the mathematical alphanumerics (its italic and bold forms), digits
// (U+1D7CE on) left out
const LETTERS = [[0x41, 0x5A], [0x61, 0x7A], [0x391, 0x3A9], [0x3B1, 0x3F5], [0x1D400, 0x1D7CB]];

// a path's numbers rewritten: f(n, axis) for each, by the command it belongs to
function mapPath(p, f) {
  let cmd = "M", k = 0;
  return p.replace(/([MLTHVQSCZ])|(-?[\d.]+)/g, (m, c, n) => {
    if (c) { cmd = c; k = 0; return c; }
    return f(+n, PATH_ARGS[cmd][k++ % PATH_ARGS[cmd].length], n);
  });
}

// a path's points beyond `at` along x or y (font units) moved on by `by`
const moved = (p, axisOf, at, by) => mapPath(p, (n, axis, s) => (axis === axisOf && n > at ? String(Math.round(n + by)) : s));

const RIGHT_ARROW = 0x2192, LEFT_ARROW = 0x2190;        // (the pieces of a stretched arrow: a right arrow's head, a left arrow's shaft)
const VEC_HEAD = 0.36, VEC_SHAFT = 0.04, VEC_RISE = 0.115;   // em: the stretched arrow's head; a vector's shaft, MathType's (a picture's 5 px at 128
                                                        // an em); how far its foot stands over MathJax's place: 0.88 over the baseline, as printed

// an arrow drawn len em long: its points right of its middle moved on
const lengthened = ([h, d, w, opts], len) => [h, d, len, { ...opts, p: moved(opts.p, "x", w * 500, (len - w) * 1000) }];

// a radical's sign H em tall, d em of it under the line, ending in a stub of its bar, `rule` em thick
function surdGlyph(H, d, rule) {
  const point = ([x, y]) => `${Math.round((x + SURD_LEFT) * 1000)} ${Math.round((y * H - d) * 1000)}`;
  const p = [...SURD_OVER, [SURD_WIDE, 1], [SURD_WIDE, 1 - rule / H], ...SURD_UNDER].map(point).join("L");
  return [H - d, d, SURD_LEFT + SURD_WIDE, { p }];
}

// a glyph on an advance of w em, its ink centred on it
const advanced = ([h, d, w0, opts], w) => [h, d, w, { ...opts, p: mapPath(opts.p, (n, axis, s) => (axis === "x" ? String(Math.round(n + (w - w0) * 500)) : s)) }];

// a point's variants, picked by a variation selector after the point (docs/format.md, "Decimal points in formulas"),
// each drawn from a private code (Supplementary Private Use Area-A: Termes has glyphs of its own in the BMP's): Times
// New Roman's full stop, Trebuchet MS's (0.367 em, Trebuchet 2010's 0.302), a middle dot on its face's full stop's
// advance. The faces' widths are the installed fonts' (Times New Roman's middle dot 0.333 em, Termes's 0.25)
export const VARIANTS = { "\u{F0000}": ".\uFE00", "\u{F0001}": ".\uFE01", "\u{F0002}": "·\uFE00" };
const TIMES_MIDDLE_DOT = 0.333, MS_STOP = 0.367;

// a glyph drawn at k of its size
const scaled = ([h, d, w, opts], k) => [h * k, d * k, w * k,
  { ...opts, p: mapPath(opts.p, n => String(Math.round(n * k))), ...(opts.sk ? { sk: opts.sk * k } : {}) }];

function surdSizes(font) {
  const delim = font.delimiters[SQRT], first = delim.sizes[0], d = font.variant[font.sizeVariants[0]].chars[SQRT][1];
  const sizes = [], variants = [];
  for (let k = 0; first + k * SURD_STEP <= SURD_MAX; k++) {
    const H = first + k * SURD_STEP, name = `-surd${k}`;
    font.createVariant(name);
    font.variant[name].chars[SQRT] = surdGlyph(H, d, font.params.rule_thickness);
    font.sizeVariants.push(name);
    sizes.push(Math.round(H * 1000) / 1000); variants.push(font.sizeVariants.length - 1);
  }
  Object.assign(delim, { sizes, variants });
}

// no italic correction on any letter (the variants share Termes's entries: each changed once)
function uncorrected(font) {
  const ics = new Map();                                // (what it takes off, by variant and code: a superscript's)
  for (const [name, v] of Object.entries(font.variant))
    for (const [lo, hi] of LETTERS)
      for (let c = lo; c <= hi; c++) {
        const opts = v.chars[c]?.[3];
        if (opts && (opts.ic || opts.oc)) { if (opts.ic) ics.set(`${name}:${c}`, opts.ic); delete opts.ic; delete opts.oc; }
      }
  return ics;
}

export function install(MathJax, glyphs, tuning = {}) {
  const out = MathJax.startup.output, font = out.font, chars = font.variant.normal.chars, A = MathJax.startup.adaptor;
  const { advances = {}, sub: subShift = {}, sup: supShift = {}, fence = {}, fence_l: fenceL = {}, fence_glyph: fenceGlyph = {}, word = {} } = tuning;
  const number = glyphs.number || 11 / 12;                 // (the house digits' share of the size, as drawn)
  const digits = [..."0123456789.·"].map(c => c.codePointAt(0));   // (a text face's points drawn with its digits)
  // the digits' two faces at `number`: Times New Roman's (glyphs.json's "serif", traced) and the house font's (its
  // "normal", drawn at it); the upright letters' two: Times New Roman's (its "normal") and the house font's (its "letters")
  const serif = Object.fromEntries(digits.map(c => [c, glyphs.serif?.[c] ?? scaled(chars[c], number)]));
  serif[0xB7] = advanced(serif[0xB7], TIMES_MIDDLE_DOT * number);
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
  for (const [code, d] of Object.entries(advances))       // each character's advance as the papers print it (advances.json:
    for (const v of Object.values(font.variant)) {        //  tools/fit-mathjax.ts), in every variant drawing it, over the
      const c = v.chars && Object.hasOwn(v.chars, +code) ? v.chars[+code] : null;   //  glyphs above (a variant's own: the
      if (c) v.chars[+code] = [c[0], c[1], c[2] + d, ...c.slice(3)];                 //  others inherit the normal one's)
    }
  for (const code of Object.keys(lettersSerif)) lettersSerif[code] = chars[+code];   // (the letters settings() swaps in: Times New Roman's
                                                                                     //  as corrected; the house font's are its own)
  const sans = Object.fromEntries(digits.map(c => [c, chars[c]]));
  for (const face of [serif, sans])                       // (the variants: fixed, but the middle dot on its face's stop)
    Object.assign(face, { 0xF0000: serif[0x2E], 0xF0001: advanced(sans[0x2E], MS_STOP * number), 0xF0002: advanced(face[0xB7], face[0x2E][2]) });
  const ics = uncorrected(font);
  // a formula Word set (own.word): its letters and digits drawn as they are, on Cambria Math's printed widths (advances.json's
  // word: tools/word_widths.py), a far wider face than Times: x 0.532 em against 0.444, every digit 0.554; its signs and
  // brackets have their spaces of their own
  const wordLetters = Object.keys(word).filter(c => +c >= 0x1D400 && chars[+c]);   // (its italics, as MathJax keys them: an upright letter's entry is another's)
  const letterFaces = ["normal", "italic"].map(n => font.variant[n].chars);
  const printedLetters = Object.fromEntries(wordLetters.map(c => [c, chars[+c]]));
  const onWord = Object.fromEntries(wordLetters.map(c => [c, advanced(chars[+c], word[c])]));
  const wordDigits = new Map();                           // (by the size digits are drawn at: their widths are of the em, not the glyph's)
  const digitsOnWord = () => {
    const key = numRatio, at = wordDigits.get(key) ?? new Map();
    wordDigits.set(key, at);
    for (let d = 0x30; d <= 0x39; d++) {
      const known = at.get(chars[d]) ?? advanced(chars[d], (word[d] ?? chars[d][2]) / numRatio);
      at.set(chars[d], known);
      chars[d] = known;
    }
  };
  // scripts as MathType sets them on a character: a subscript right at its base's advance (TeX's extra_ic gap only
  // before a superscript), a superscript after a letter's italic correction, which its advance no longer holds
  // then each script on a character shifted as the papers set it there (advances.json's sub and sup, by the base's last
  // character: a letter, a fence's closing bracket)
  const codeOf = core => {                                // (its last character's code, remapped where its variant does: smp)
    const t = core?.node?.isToken ? [...core.node.getText()] : [];
    if (!t.length) return null;
    const c = t[t.length - 1].codePointAt(0), smp = font.variant[core.variant]?.chars[c]?.[3]?.smp;
    return smp ?? c;
  };
  const lastToken = w => { while (w && !w.node.isToken && w.childNodes?.length) w = w.childNodes[w.childNodes.length - 1]; return w?.node?.isToken ? w : null; };
  const icOf = core => {
    const c = core?.node?.isKind?.("mi") && [...core.node.getText()].length === 1 ? codeOf(core) : null;
    return c === null ? 0 : ics.get(`${core.variant}:${c}`) ?? ics.get(`normal:${c}`) ?? 0;
  };
  const shift = (table, w) => { const c = codeOf(w.baseIsChar ? w.baseCore : lastToken(w.baseChild)); return c === null ? 0 : (table[c] ?? 0) * w.baseScale; };
  const scripted = kind => out.factory.getNodeClass(kind).prototype;
  const gap = w => w.font.params.extra_ic;
  const Sub = scripted("msub"), subOffset = Sub.getOffset, subWidth = Sub.getBaseWidth;
  Sub.getBaseWidth = function () { return subWidth.call(this) - (this.baseIsChar ? gap(this) : 0); };
  Sub.getOffset = function () { const [x, y] = subOffset.call(this); return [x + shift(subShift, this), y]; };
  const Sup = scripted("msup"), supOffset = Sup.getOffset;
  Sup.getOffset = function () { const [x, y] = supOffset.call(this); return [x + (this.baseIsChar ? icOf(this.baseCore) * this.baseScale : 0) + shift(supShift, this), y]; };
  const Both = scripted("msubsup"), bothWidth = Both.getBaseWidth, bothIc = Both.getAdjustedIc;   // (its subscript at the
  Both.getBaseWidth = function () { return bothWidth.call(this) - (this.baseIsChar ? gap(this) - shift(subShift, this) : 0); };   //  base width, its
  Both.getAdjustedIc = function () {                                                                                             //  superscript the gap,
    return bothIc.call(this) + (this.baseIsChar ? gap(this) + icOf(this.baseCore) * this.baseScale - shift(subShift, this) : 0) + shift(supShift, this);   //  the italic
  };                                                                                                                             //  correction and its shift on)
  // limits beside a tall ∫ where MathType sets them, whatever its height: their baselines style.tall_limits within it (em,
  // [from its top, from its foot])
  const stackOf = w => { let c = w.baseChild; while (c && !c.node.isKind("mo") && c.childNodes?.length) c = c.childNodes[0]; return c?.node.isKind("mo") && c.node.attributes.getExplicit("minsize") ? c : null; };
  const limitsOf = w => { const b = stackOf(w)?.getOuterBBox(), [top, foot] = style.tall_limits ?? []; return b && top !== undefined ? [b.h - top, b.d - foot] : null; };
  const bothUVQ = Both.getUVQ, supU = Sup.getU, subV = Sub.getV;
  Both.getUVQ = function (sub = this.subChild.getOuterBBox(), sup = this.supChild.getOuterBBox()) {
    const l = limitsOf(this);
    if (!l) return bothUVQ.call(this, sub, sup);
    return this.UVQ ??= [l[0], -l[1], l[0] - sup.d * sup.rscale - (sub.h * sub.rscale + l[1])];   // (v up, in its table)
  };
  Sup.getU = function () { return limitsOf(this)?.[0] ?? supU.call(this); };
  Sub.getV = function () { return limitsOf(this)?.[1] ?? subV.call(this); };
  surdSizes(font);
  const params = { ...font.params }, SPACE = MathJax._.util.lengths.MATHSPACE, spaces = { ...SPACE };
  const N = MathJax._.core.MmlTree.MmlNodes;
  let style = {}, styleSpace = { ...SPACE }, script = 1 / Math.sqrt(2), scale1 = script;   // (scale1: this formula's scripts')
  let styled = {};                                      // (the style's display fraction shifts: a formula's own n1, d1 over them)

  // a tall bracket as MathType sets one: its normal glyph stretched upright, about the axis, to the height asked up to
  // style.stretch (em; pieces beyond it), its sides set by the papers' ink
  // (docs/converter/4_formulas.md, "Fitting the tuning"): a side spaceBrackets set by ink keeps that ink gap (its
  // pieces' bearing for the normal glyph's it was set by); another (a fraction or a matrix beside it) MathType's, as
  // fitted to the printed ink (tools/fit-fences.ts: style.stretch_pad for a stretched glyph, advances.json's fence and
  // fence_l, right and left, for one of pieces; fence_glyph, [left, right], what an ink-set side of pieces keeps more)
  const Mo = out.factory.getNodeClass("mo"), stretched = Mo.prototype.getStretchedVariant, VERTICAL = "v";
  Mo.prototype.getStretchedVariant = function (WH, exact) {
    this.vscale = null;
    this.spaced ??= [this.bbox.L ?? 0, this.bbox.R ?? 0];   // (its spaces before any of these: a second stretch adds none)
    [this.bbox.L, this.bbox.R] = this.spaced;
    stretched.call(this, WH, exact);
    if (this.stretch.dir !== VERTICAL || !style.stretch) return void spacePieces(this);
    const c = this.getText().codePointAt(0), normal = this.font.getDelimiter(c)?.sizes?.[0];
    const D = Math.max(this.getSize("minsize", 0), Math.min(this.getSize("maxsize", Infinity), this.getWH(WH)));
    if (!normal || D <= normal || D > style.stretch) return void spacePieces(this);
    if (this.size === -1) { this.stretch = this.font.getDelimiter(c); this.invalidateBBox(); }
    this.setDelimSize(this.stretch.c || c, 0);
    this.vscale = D / normal;
    this.invalidateBBox();
    const [L, R] = style.stretch_pad?.[")]}⟩".includes(String.fromCodePoint(c)) ? "close" : "open"] ?? [0, 0];   // (a stretched glyph's ink
    this.bbox.L = this.spaced[0] + (this.node.getProperty("inkL") ? 0 : L);                                     //  across is its normal
    this.bbox.R = this.spaced[1] + (this.node.getProperty("inkR") ? 0 : R);                                     //  glyph's)
  };
  // an operator off its gap's middle as MathType sets it (style.op_shift, em right, by character: its document's
  // own): the space before it more by that, after it less (TeX spaces an atom on its left: its right space negative)
  const space = Mo.prototype.getSpace;
  Mo.prototype.getSpace = function () {
    space.call(this);
    const d = style.op_shift?.[this.node.getText()];
    if (d && (this.bbox.L ?? 0) > 1e-3) { this.bbox.L += d; this.bbox.R = (this.bbox.R ?? 0) - d; }   // (a spaced one: not unary)
  };
  const spacePieces = mo => {                               // (a bracket of pieces: MathType keeps what stands by it as far
    if (mo.size !== -1) return;                             //  from its stem as from its normal glyph's, its hooks reaching
    const c = mo.getText().codePointAt(0), parts = (mo.font.getDelimiter(c)?.stretch ?? []).filter(Boolean);   //  further in:
    if (!parts.length || !chars[c]) return;                 //  an ink-set side by the stems' places in their boxes, the other
    const open = "([{⟨".includes(String.fromCodePoint(c)), n = bearingOf(chars[c]), wn = chars[c][2];   //  fitted, fence_l and fence)
    const wp = Math.max(...parts.map(p => chars[p][2])), stem = Math.min(...parts.map(p => bearingOf(chars[p])[open ? 0 : 1]));
    const sn = n[open ? 0 : 1], inside = (wn - sn) - (wp - stem), outside = sn - stem;   // (the stem's side: outside it)
    const [gl, gr] = fenceGlyph[c] ?? [0, 0];               // (what the stems leave, by character: fence_glyph)
    mo.bbox.L = mo.spaced[0] + (mo.node.getProperty("inkL") ? (open ? outside : inside) + gl : fenceL[c] ?? 0);
    mo.bbox.R = mo.spaced[1] + (mo.node.getProperty("inkR") ? (open ? inside : outside) + gr : fence[c] ?? 0);
  };
  const moBox = Mo.prototype.computeBBox, moSvg = Mo.prototype.toSVG;
  Mo.prototype.computeBBox = function (bbox, recompute) {
    moBox.call(this, bbox, recompute);
    if (!this.vscale) return;
    const a = this.font.params.axis_height;
    bbox.h = a + (bbox.h - a) * this.vscale;
    bbox.d = (bbox.d + a) * this.vscale - a;
  };
  Mo.prototype.toSVG = function (parents) {
    moSvg.call(this, parents);
    const g = this.vscale && this.dom?.[0];
    if (!g) return;
    const a = this.fixed(this.font.params.axis_height), was = A.getAttribute(g, "transform") || "";
    A.setAttribute(g, "transform", `translate(0 ${a}) scale(1 ${this.vscale.toFixed(4)}) translate(0 -${a}) ${was}`.trim());
  };
  const getWH = Mo.prototype.getWH;                                         // a tall bracket over and under its
  Mo.prototype.getWH = function (WH) {                                      // content by MathType's margin (style.fence,
    if (WH.length === 2 && style.surd && this.getText() === "\u221A") return WH[0] + WH[1];   // (a radical's sign: as asked)
    if (WH.length === 2 && style.strut)                                     // em each way; TeX's meet it), what it holds
      WH = [Math.max(WH[0], style.strut[0]), Math.max(WH[1], style.strut[1])];   // at least a line's height and depth
    const s = getWH.call(this, WH);                                         // (style.strut: MathType's fences reach as
    return WH.length === 2 && s > 0 ? s + 2 * (style.fence || 0) : s;       //  far round a line of letters as round "y")
  };
  // a radical's vinculum as MathType sets it (docs/converter/4_formulas.md, "What `install` does"): its top
  // style.surd.over em over its radicand's top, never lower than style.surd.floor em over its line (MathType's sign at
  // its normal size: √3's bar and √y's at one height, where TeX's stand by their radicands'), the sign from it down to
  // style.surd.foot em under the radicand's foot or its line, what a size step gives more below that (a root's index
  // the same: mroot is an msqrt); along its line by its ink, spaceRoots
  const Msqrt = out.factory.getNodeClass("msqrt"), { getStretchedSurd, getPQ } = Msqrt.prototype;
  const barTop = h => Math.max(style.surd.floor, h + style.surd.over);
  Msqrt.prototype.getStretchedSurd = function () {
    if (!style.surd) return getStretchedSurd.call(this);
    const { h, d } = this.childNodes[this.base].getOuterBBox(), D = Math.max(0, d) + style.surd.foot;
    this.surdH = barTop(h) + D;
    this.surd.getStretchedVariant([this.surdH - D, D], true);
  };
  Msqrt.prototype.getPQ = function (sbox) {
    if (!style.surd) return getPQ.call(this, sbox);
    const p = this.node.attributes.get("displaystyle") ? this.font.params.x_height : this.font.params.rule_thickness;
    const { h } = this.childNodes[this.base].getOuterBBox();
    return [p, barTop(h) - h - this.font.params.rule_thickness];
  };

  // a root's index where it prints (style.surd.index: [its ink's end from its sign's left ink, em; its foot over the sign's, a
  // share of the sign's height; its size's share]), clear of the tick, where MathJax's goes by a sign's box and 0.55 of its height
  const Mroot = out.factory.getNodeClass("mroot"), rootDimens = Mroot.prototype.getRootDimens;
  Mroot.prototype.getRootDimens = function (sbox, H) {
    if (!style.surd?.index) return rootDimens.call(this, sbox, H);
    const index = this.childNodes[this.root], { w, d, rscale } = index.getOuterBBox(), tall = sbox.h + sbox.d;
    const reach = SURD_LEFT + style.surd.index[0] + bearing(edgeOf(index.node, true), true) * rscale, W = Math.max(w, reach / rscale);
    return [W * rscale - reach, style.surd.index[1] * tall - (tall - H) + Math.max(0, d * rscale), Math.max(0, W - w)];
  };

  const arrows = Object.fromEntries(ARROWS.filter(c => chars[c]).map(c => [c, chars[c]]));
  const long = new Map();                                 // (arrows lengthened, by code and length)
  const longArrow = (c, len) => {
    const key = `${c}:${len}`;
    if (!long.has(key)) long.set(key, lengthened(arrows[c], len));
    return long.get(key);
  };
  // a vector's arrow as tall as it is printed: a head of the font's shape on a shaft of VEC_SHAFT, MathJax's place for
  // it, always of the stretched pieces (the short sizes are the tall glyph's)
  const over = font.delimiters[RIGHT_ARROW], piece = k => font.variant[font.stretchVariants[over.stretchv[k]]].chars;
  const plainOver = { ...over }, plainShaft = piece(1)[LEFT_ARROW], plainHead = piece(2)[RIGHT_ARROW];
  const vectorArrow = height => {
    if (!height) { Object.assign(over, plainOver); piece(1)[LEFT_ARROW] = plainShaft; piece(2)[RIGHT_ARROW] = plainHead; return; }
    const axis = (plainOver.hd[0] - plainOver.hd[1]) / 2, half = height / 2, t = VEC_SHAFT / 2, s = height / VEC_HEAD;
    const n = v => Math.round(v * 1000), y = v => n(axis + VEC_RISE + v), w = 0.379 * s, back = 0.134 * s, barb = 0.199 * s, inner = back + half - t;
    const p = `${n(w)} ${y(0)}L${n(barb)} ${y(half)}L${n(back)} ${y(half)}L${n(inner)} ${y(t)}L0 ${y(t)}L0 ${y(-t)}L${n(inner)} ${y(-t)}L${n(back)} ${y(-half)}L${n(barb)} ${y(-half)}`;
    piece(2)[RIGHT_ARROW] = [axis + VEC_RISE + half, half - axis, w, { ...plainHead[3], p }];
    piece(1)[LEFT_ARROW] = [axis + VEC_RISE + t, t - axis, plainShaft[2], { ...plainShaft[3], p: `0 ${y(t)}L${n(plainShaft[2])} ${y(t)}L${n(plainShaft[2])} ${y(-t)}L0 ${y(-t)}` }];
    Object.assign(over, { sizes: [], variants: [], schar: [], HDW: [axis + VEC_RISE + half, half - axis, plainOver.HDW[2]], hd: [axis + VEC_RISE + t, t - axis] });
  };
  const spaceOf = (mml, w) => { const n = mml.create("mspace"); n.setProperty("em", w); return n; };   // (its place's em)
  const rowsOf = root => {                                // (every row of atoms: an mrow's, an inferred one's)
    const rows = [];
    root.walkTree(n => { if (n.childNodes?.length && !n.isToken && (n.isKind("mrow") || n.isInferred || n.arity < 0)) rows.push(n); });
    return rows;
  };
  // the dots between two operands spaced as printed (docs/converter/4_formulas.md, "What `install` does"): MathType
  // sets its operator dot (⋅, \cdot: a product's or a decimal point) by its ink, a gap from its neighbours' ink its
  // document's own (style.ink["⋅"], em before and after), as some schemes set a text face's point between digits
  // (style.ink.point); other text points (and Symbol's set tight, {\cdot}) stand on their boxes, a document's own space
  // more either side (style.point), and Word's Cambria Math "·" its box's space either side (style.cdot["·"])
  const POINTS = [".", "·", ...Object.keys(VARIANTS)];   // (a text face's points: drawn with the digits)
  const BRACED = [...POINTS, "⋅"];                        // (and Symbol's set tight, {\cdot}: a point)
  const bearings = new WeakMap();
  const bearingOf = data => {                             // (a glyph's ink from its box's left and right edges, em)
    if (!data?.[3]?.p) return [0, 0];
    let b = bearings.get(data);
    if (!b) {
      let lo = Infinity, hi = -Infinity;
      mapPath(data[3].p, (n, axis, str) => { if (axis === "x") { lo = Math.min(lo, n); hi = Math.max(hi, n); } return str; });
      bearings.set(data, b = lo <= hi ? [lo / 1000, data[2] - hi / 1000] : [0, 0]);
    }
    return b;
  };
  const DESCEND = ["mrow", "TeXAtom", "mstyle"];
  const edgeOf = (n, right) => {                          // (the token at a node's left or right edge and its character)
    for (let k = 0; n && k < 12; k++) {
      if (n.isToken) { const t = [...n.getText()]; return t.length ? [n, t[right ? t.length - 1 : 0]] : null; }
      const scripted = n.isKind("msub") || n.isKind("msup") || n.isKind("msubsup");
      if (!n.childNodes?.length || !(n.isInferred || DESCEND.some(kind => n.isKind(kind)) || (scripted && !right))) return null;
      n = n.childNodes[right && !scripted ? n.childNodes.length - 1 : 0];
    }
    return null;
  };
  const sizeOf = t => (numbers && (t.isKind("mn") || (t.isKind("mo") && POINTS.includes(t.getText()))) ? numRatio : 1);
  const bearing = (edge, right) => {                      // (em, at its drawn size)
    if (!edge) return 0;
    const [t, c] = edge, code = c.codePointAt(0);
    let data = chars[code];
    if (t.isKind("mi")) {
      const v = t.attributes.get("mathvariant") || ([...t.getText()].length === 1 ? "italic" : "normal");
      data = font.variant[v]?.chars[code] ?? data;
      if (data?.[3]?.smp) data = chars[data[3].smp];
    }
    return bearingOf(data)[right ? 1 : 0] * sizeOf(t);
  };
  const operand = n => n && !n.isKind("mspace") && !(coreOf(n)?.isKind("mo") && !"([{)]}".includes(coreOf(n).getText()));
  const digitAt = (n, end) => { const e = n && edgeOf(n, end); return !!e && e[0].isKind("mn") && /\d/.test(e[1]); };
  const dotOf = n => { const c = coreOf(n); return c?.isKind("mo") ? c : null; };   // (a dot, bare or braced)
  function spacePoints(root, factory) {
    const mml = factory.mmlFactory, ink = style.ink || {}, cdot = style.cdot || {};
    const token = (n, text) => {                          // (a part of a number: its attributes)
      const t = mml.create("mn");
      t.appendChild(mml.create("text").setText(text));
      for (const a of n.attributes.getExplicitNames()) t.attributes.set(a, n.attributes.getExplicit(a));
      for (const [a, v] of Object.entries(n.attributes.getAllInherited())) t.attributes.setInherited(a, v);   // (its script level: an exponent's decimal)
      return t;
    };
    const spaces = (prev, dot, next, kind) => {           // (before and after a dot, em: by ink, or its box's)
      const gap = ink[kind];
      if (gap) return [gap[0] - bearing(edgeOf(prev, true), true) - bearing(edgeOf(dot, false), false),
                       gap[1] - bearing(edgeOf(dot, true), true) - bearing(edgeOf(next, false), false)];
      return kind === "point" ? style.point || null : cdot[kind] || null;
    };
    for (const row of rowsOf(root)) {
      const all = row.childNodes, kids = [];
      const put = (prev, dot, next, kind, before = [], after = []) => {
        const sp = spaces(prev, dot, next, kind);
        kids.push(...before, ...(sp ? [spaceOf(mml, sp[0]), dot, spaceOf(mml, sp[1])] : [dot]), ...after);
      };
      all.forEach((n, i) => {
        const t = n.isKind("mn") ? [...n.getText()] : [];
        const at = t.findIndex((c, k) => k > 0 && POINTS.includes(c) && /\d/.test(t[k - 1]) && (k + 1 < t.length ? /\d/.test(t[k + 1]) : digitAt(all[i + 1], false)));
        if (at > 0) {                                     // (a number's own point: "1.6" in one token, or "1" + a variant)
          const a = token(n, t.slice(0, at).join("")), p = token(n, t[at]), b = at + 1 < t.length ? token(n, t.slice(at + 1).join("")) : null;
          put(a, p, b ?? all[i + 1], "point", [a], b ? [b] : []);
          return;
        }
        const dot = dotOf(n), c = dot?.getText();
        if (c === "⋅" && n === dot && operand(all[i - 1]) && operand(all[i + 1])) { n.texClass = TEXCLASS.ORD; put(all[i - 1], n, all[i + 1], "⋅"); return; }
        if (c === "·" && n === dot && operand(all[i - 1]) && operand(all[i + 1])) { n.texClass = TEXCLASS.ORD; put(all[i - 1], n, all[i + 1], "·"); return; }
        if (dot && (n === dot ? POINTS : BRACED).includes(c) && digitAt(all[i - 1], true) && digitAt(all[i + 1], false)) { put(all[i - 1], n, all[i + 1], "point"); return; }
        kids.push(n);
      });
      if (kids.length !== all.length) row.setChildren(kids);
    }
  }
  // a point's variation selector (VARIANTS: TeX reads it as an operator of its own) taken into the point before it,
  // which becomes the variant's private code; a script on the selector (5.44\u2026\u00B2, TeX's base for it) goes to the point
  const CODES = Object.fromEntries(Object.entries(VARIANTS).map(([code, v]) => [v, code]));
  function selectors(root) {
    const found = [];
    root.walkTree(n => { if (n.isToken && /^[\uFE00-\uFE0F]$/.test(n.getText()) && n.parent) found.push(n); });
    for (const sel of found) {
      const script = ["msub", "msup", "msubsup"].some(k => sel.parent.isKind(k)) && sel.parent.childNodes[0] === sel ? sel.parent : null;
      const at = script ?? sel, row = at.parent, before = row.childNodes[row.childNodes.indexOf(at) - 1];
      let prev = before;
      while (prev && !prev.isToken && prev.childNodes?.length) prev = prev.childNodes[prev.childNodes.length - 1];
      const t = prev?.isToken ? prev.getText() : "", code = CODES[t.slice(-1) + sel.getText()];
      if (!code) continue;                                // (a selector no point takes: drawn as MathJax draws it)
      prev.childNodes[0].setText(t.slice(0, -1) + code);
      if (script) script.setChildren([before, ...script.childNodes.slice(1)]);
      row.setChildren(row.childNodes.filter(k => k !== (script ? before : sel)));
    }
  }
  // a fraction as MathType sets one (style.frac): its bar over its parts by `over` em each side (MathJax's 0.1), and
  // beside it, past the space its neighbour's class gives, `ord` em more against an ordinary atom or a sign that is no
  // operator there (a unary minus), `rel` against a relation, `bin` against a binary operator; none at a row's ends or
  // against a bracket
  const RELS = "=≈≠<>≤≥≪≫∝≡→←↔⇒⇌⟶∴", BINS = "+−-×÷±∓·⋅";
  const coreOf = n => { while (n && (n.isKind("mstyle") || n.isKind("TeXAtom") || n.isInferred || (n.isKind("mrow") && !n.getProperty("open"))) && n.childNodes.length === 1) n = n.childNodes[0]; return n; };
  const opOf = n => { const c = coreOf(n); return c?.isKind("mo") ? c.getText() : null; };
  function spaceFractions(root, factory, frac) {
    const mml = factory.mmlFactory;
    for (const row of rowsOf(root)) {
      const all = row.childNodes, kids = [];
      const classOf = (i, after) => {                     // (the atom beside the fraction: i its index, after: it follows it)
        const op = opOf(all[i]);
        if (op === null || !op) return "ord";
        if ("([{⟨)]}⟩|".includes(op)) return "fence";      // (a bracket round it: MathType's fence sets its own gap)
        if (RELS.includes(op)) return "rel";
        if (!BINS.includes(op)) return "ord";
        const before = i > 0 ? opOf(all[i - 1]) : "";      // (a sign after nothing, an operator or an opening bracket: unary)
        return after || !(i === 0 || (before !== null && (RELS.includes(before) || BINS.includes(before) || "([{".includes(before)))) ? "bin" : "ord";
      };
      all.forEach((n, i) => {
        if (!coreOf(n)?.isKind("mfrac")) { kids.push(n); return; }
        if (i > 0) kids.push(spaceOf(mml, frac[classOf(i - 1, false)] ?? 0));
        kids.push(n);
        if (i + 1 < all.length) kids.push(spaceOf(mml, frac[classOf(i + 1, true)] ?? 0));
      });
      if (kids.length !== all.length) row.setChildren(kids);
    }
  }
  // brackets set by their ink, as MathType sets them (docs/converter/4_formulas.md, "What `install` does"): the gap
  // from an ordinary's ink to a bracket's, and from a bracket's to what it holds, its document's own (style.bracket,
  // em: open [before, inside], close [inside, after], each by the neighbour, a letter's or other: an italic letter's
  // box reaches past its nearest ink); beside an operator or a relation its own space (each formula's fit), a sign just
  // inside an opening bracket unary; a script's row as MathJax sets it
  const OPENS = "([", CLOSES = ")]";
  const kindOf = c => (/\p{L}/u.test(c) ? "letter" : "other");
  const bracketGap = (b, ca, cc) => {                     // (the gap wanted between two atoms' edge characters, or none)
    const spaced = c => RELS.includes(c) || BINS.includes(c);
    if (OPENS.includes(ca)) return spaced(cc) && !"−-+±".includes(cc) ? null : b.open[1][kindOf(cc)];
    if (CLOSES.includes(cc)) return spaced(ca) ? null : b.close[0][kindOf(ca)];
    if (OPENS.includes(cc)) return spaced(ca) ? null : b.open[0][kindOf(ca)];
    if (CLOSES.includes(ca)) return spaced(cc) ? null : b.close[1][kindOf(cc)];
    return null;
  };
  const scriptEdge = n => {                               // (a scripted atom's right edge: its last script's, a power's
    const k = n?.isKind("msup") || n?.isKind("msubsup") ? n.childNodes.length - 1 : n?.isKind("msub") || n?.isKind("mmultiscripts") ? 1 : -1;   //  over an
                                                          //  index's; ⁴C₀'s index)
    const e = k > 0 && n.childNodes[k] ? edgeOf(n.childNodes[k], true) : null;
    return e && !"′″‴⁗".includes(e[1]) ? e : null;   // (a prime is its letter's: f′(x)'s bracket as after a letter)
  };
  // what stands before a gap MathType sets by ink: its edge glyph, and how far its box runs past that glyph's ink (a
  // script's: its bearing at its size and TeX's script space, less style.script_gap, em: MathType's ink gap after a
  // script that much wider than after a letter, before an operator, a relation, a bracket or a name alike)
  const before = a => {
    const e = edgeOf(a, true);
    if (e) return { edge: e, past: bearing(e, true) };
    const s = scriptEdge(a);
    return s ? { edge: s, past: bearing(s, true) * scale1 + (font.params.scriptspace ?? 0.05) - (style.script_gap ?? 0) } : null;
  };
  function spaceBrackets(root, factory, b) {
    const mml = factory.mmlFactory;
    for (const row of rowsOf(root)) {
      if ((row.attributes.get("scriptlevel") ?? 0) > 0) continue;
      const all = row.childNodes, kids = all.length ? [all[0]] : [];
      for (let i = 1; i < all.length; i++) {
        let a = all[i - 1], pre = 0;                      // (after a function's name, its function application, or a big
        if (coreOf(a)?.isKind("mo") && coreOf(a).getText() === "\u2061" && i >= 2) { a = all[i - 2]; pre = SPACE.thinmathspace; }   //  operator:
        else if (coreOf(a)?.texClass === TEXCLASS.OP) pre = SPACE.thinmathspace;                                                   //  TeX's thin
        const ec = edgeOf(all[i], false), bf = edgeOf(a, true) || (ec && OPENS.includes(ec[1])) ? before(a) : null;   //  space there;
        const ea = bf?.edge, gap = ea && ec ? bracketGap(b, ea[1], ec[1]) : null;                     //  an opening one after
        if (gap !== null && gap !== undefined) {                                                      //  a script too)
          kids.push(spaceOf(mml, gap - pre - bf.past - bearing(ec, false)));
          if (ea[0].isKind("mo")) ea[0].setProperty("inkR", true);   // (the bracket sides spaced so: a stretched one's
          if (ec[0].isKind("mo")) ec[0].setProperty("inkL", true);   //  own pad left to the others, a fraction or a script beside)
        }
        kids.push(all[i]);
      }
      if (kids.length !== all.length) row.setChildren(kids);
    }
  }
  // operators set by their ink, as MathType sets them (docs/converter/4_formulas.md, "What `install` does"): a
  // relation's or binary operator's gaps from its operands' ink, its document's own (style.op_ink, em: [before,
  // after] by character), with the formula's fit (its rel or bin less the style's) on both; set as an ordinary atom
  // with those spaces beside it (after a script from the script's ink, before), a side with no ink to measure (a
  // fraction beside it) its fitted space; a sign TeX takes as unary as MathJax sets it
  function spaceOperators(root, factory, opInk) {
    const mml = factory.mmlFactory;
    for (const row of rowsOf(root)) {
      if ((row.attributes.get("scriptlevel") ?? 0) > 0) continue;
      const all = row.childNodes, kids = [];
      all.forEach((n, i) => {
        const core = coreOf(n), c = core?.isKind("mo") ? core.getText() : null, gap = c !== null ? opInk[c] : undefined;
        const cls = core?.texClass, spaced = cls === TEXCLASS.BIN || cls === TEXCLASS.REL;
        const pe = i > 0 ? edgeOf(all[i - 1], true)?.[1] : undefined, ne = i + 1 < all.length ? edgeOf(all[i + 1], false)?.[1] : undefined;
        const opensBefore = !!pe && "([{".includes(pe), closesAfter = !!ne && ")]}".includes(ne);   // (no edge, a script's or a
                                                          //  fraction's: no bracket; "" is in every string)
        if (!gap || !spaced || i === 0 || i + 1 >= all.length || !operand(all[i - 1]) || !operand(all[i + 1]) || opensBefore || closesAfter) { kids.push(n); return; }
        const fitted = cls === TEXCLASS.REL ? SPACE.thickmathspace : SPACE.mediummathspace;   // (the formula's fit: its spaces'
        const d = fitted - (cls === TEXCLASS.REL ? styleSpace.thickmathspace : styleSpace.mediummathspace);   //  change, on the ink's)
        const bf = before(all[i - 1]), eo = edgeOf(n, false), eb = edgeOf(all[i + 1], false), er = edgeOf(n, true);
        const pre = coreOf(all[i - 1])?.texClass === TEXCLASS.OP ? SPACE.thinmathspace : 0;
        core.texClass = TEXCLASS.ORD;
        kids.push(spaceOf(mml, bf && eo ? gap[0] + d - pre - bf.past - bearing(eo, false) : fitted), n,
                  spaceOf(mml, eb && er ? gap[1] + d - bearing(er, true) - bearing(eb, false) : fitted));
      });
      if (kids.length !== all.length) row.setChildren(kids);
    }
  }
  // a function's name set by its ink, as MathType sets it (docs/converter/4_formulas.md, "What `install` does"):
  // style.fn em from an operand's ink before it (a script's, before) and to its argument's after it, TeX's thin space
  // part of it; a bracket either side by its own ink (spaceBrackets), an operator's or a relation's by theirs, a name
  // with a script of its own as TeX sets it after it
  const applied = n => coreOf(n)?.isKind("mo") && coreOf(n).getText() === "\u2061";
  function spaceFunctions(root, factory, fn) {
    const mml = factory.mmlFactory, thin = SPACE.thinmathspace;
    for (const row of rowsOf(root)) {
      const all = row.childNodes, kids = [];
      all.forEach((n, i) => {
        const prev = all[i - 1], cls = coreOf(prev)?.texClass;
        if (applied(all[i + 1]) && prev && !prev.isKind("mspace") && operand(prev) && cls !== TEXCLASS.OPEN) {
          const bf = before(prev), en = edgeOf(n, false);
          if (bf && en && !OPENS.includes(bf.edge[1])) kids.push(spaceOf(mml, fn - bf.past - thin - bearing(en, false)));
        }
        kids.push(n);
        const name = all[i - 1], next = all[i + 1];
        if (!applied(n) || !name || !next || next.isKind("mspace")) return;
        const ea = edgeOf(name, true), eb = edgeOf(next, false);
        if (ea && eb && !OPENS.includes(eb[1])) kids.push(spaceOf(mml, fn - thin - bearing(ea, true) - bearing(eb, false)));
      });
      if (kids.length !== all.length) row.setChildren(kids);
    }
  }
  // a sign ending a formula spaced from what it follows, as MathType sets it ("uv −": a formula run to a line's end),
  // where TeX sets a binary operator ending its list as an ordinary atom, unspaced: its gap before it by its ink where
  // its document's (style.op_ink), else the formula's fitted space; none after it
  function spaceTrailing(root, factory, opInk) {
    let row = root;
    while (row.childNodes?.length === 1 && row.childNodes[0].isInferred) row = row.childNodes[0];
    const all = row.childNodes, i = all.length - 1, n = all[i], core = coreOf(n), c = n?.isKind("mo") ? n.getText() : null;
    if (i < 1 || c === null || !BINS.includes(c) || !operand(all[i - 1])) return;   // (a braced sign, {-}, an ordinary: a hyphen)
    const bf = before(all[i - 1]), eo = edgeOf(n, false), gap = opInk?.[c];
    const pre = coreOf(all[i - 1])?.texClass === TEXCLASS.OP ? SPACE.thinmathspace : 0;
    const d = SPACE.mediummathspace - styleSpace.mediummathspace;
    core.texClass = TEXCLASS.ORD;
    row.setChildren([...all.slice(0, i), spaceOf(factory.mmlFactory, gap && bf && eo ? gap[0] + d - pre - bf.past - bearing(eo, false) : SPACE.mediummathspace - pre), n]);
  }
  // a radical set by its ink, as printed (docs/converter/4_formulas.md, "What `install` does"): what it holds style.surd.inside
  // em from its sign's left ink, whatever it starts with; its bar style.surd.end em past that ink's end (before: after a
  // script style.script_gap more); an operand before it style.surd.left em from the sign's ink, an operator's and a
  // fraction's gaps beside it theirs
  function spaceRoots(root, factory, surd) {
    const mml = factory.mmlFactory, isRoot = n => n?.isKind("msqrt") || n?.isKind("mroot"), roots = [];
    root.walkTree(n => { if (isRoot(n)) roots.push(n); });
    for (const row of rowsOf(root)) {
      const all = row.childNodes, kids = [];
      all.forEach((n, i) => {
        const bf = i > 0 && isRoot(coreOf(n)) && operand(all[i - 1]) ? before(all[i - 1]) : null;
        if (bf) kids.push(spaceOf(mml, surd.left - SURD_LEFT - bf.past));
        kids.push(n);
      });
      if (kids.length !== all.length) row.setChildren(kids);
    }
    for (const n of roots) {
      const base = n.childNodes[0], row = base.isInferred || base.isKind("mrow"), last = row ? base.childNodes[base.childNodes.length - 1] : base;
      const start = spaceOf(mml, surd.inside - SURD_WIDE - bearing(edgeOf(base, false), false));
      const end = spaceOf(mml, surd.end - (before(last)?.past ?? 0));
      if (row) base.setChildren([start, ...base.childNodes, end]);
      else n.setChildren([mml.create("mrow", {}, [start, base, end]), ...n.childNodes.slice(1)]);
    }
  }
  const Mfrac = out.factory.getNodeClass("mfrac"), fracBox = Mfrac.prototype.getFractionBBox;
  const overOf = () => style.frac?.over ?? 0.1;
  // a fraction in a power (x^{\tfrac{3}{2}}) stacked as MathType stacks it (style.script_frac, by the power's base, sup a
  // letter's or digit's, close a closing bracket's: its numerator, bar and denominator raised that far over where TeX's
  // rules set them; rule, its bar's thickness; em of the formula's size): TeX sets
  // a \tfrac's parts at a script's size hugging a bar as thick as the line's, and raises the power only so far that its
  // foot clears a quarter of an x-height; MathType leaves its parts 0.3-0.4 of their size from a thinner bar, the whole
  // set higher (docs/converter/4_formulas.md, "A document's equation style")
  const SCRIPTED = ["msub", "msubsup", "munder", "mover", "munderover"];
  const lastOf = b => {                                   // (a group's last: {2x}'s x; a fence, \left(…\right), as it is)
    while (b && b.childNodes?.length && !b.isToken && b.getProperty("close") === undefined) b = b.childNodes[b.childNodes.length - 1];
    return b;
  };
  const powerOf = base => {                               // (a power's by its base: a letter's or digit's, a closing
    const b = lastOf(base);                               //  bracket's, raised by its height or close_sup, or none: an
    if (b?.isKind("mi") || b?.isKind("mn")) return "sup"; //  integral's beside it)
    return b && ((b.isKind("mo") && ")]}".includes(b.getText())) || b.getProperty("close") !== undefined) ? "close" : null;
  };
  const positionOf = node => {                           // (its nearest script's position: msubsup's and munderover's children
    for (let n = node, p = node.parent; p; n = p, p = p.parent) {   //  are base, sub or under, sup or over)
      const i = p.childNodes.indexOf(n);
      if (i < 1) continue;
      if (p.isKind("msup") || (p.isKind("msubsup") && i === 2)) return powerOf(p.childNodes[0]);
      if (SCRIPTED.some(k => p.isKind(k))) return null;   // (a subscript's or a limit's: placed by its box, which a
                                                          //  shift would grow, so as TeX sets it)
    }
    return null;
  };
  const scriptShifts = w => {                             // (in the fraction's own em: its scale against the formula's)
    const sf = style.script_frac, at = sf && positionOf(w.node);
    if (!at || (!sf[at] && !sf.rule)) return null;
    let scale = 1;
    for (let x = w; x; x = x.parent) scale *= x.bbox?.rscale ?? 1;
    return [...(sf[at] ?? [0, 0, 0]), sf.rule ?? 0].map(v => v / scale);
  };
  Mfrac.prototype.getFractionBBox = function (bbox, display, t) {
    fracBox.call(this, bbox, display, t);
    bbox.w += 2 * (overOf() - 0.1);
    const s = scriptShifts(this);                         // (it grows by what its parts move out, never shrinks: a power's
    if (s) { bbox.h += Math.max(0, s[0]); bbox.d += Math.max(0, -s[2]); }   //  rise is TeX's from its foot as set)
  };
  Mfrac.prototype.makeFraction = function (display, t) {  // (MathJax's, its parts and bar set by over)
    const svg = this.dom, { numalign, denomalign } = this.node.attributes.getList("numalign", "denomalign");
    const [num, den] = this.childNodes, nbox = num.getOuterBBox(), dbox = den.getOuterBBox(), tex = this.font.params, a = tex.axis_height;
    const pad = this.node.getProperty("withDelims") ? 0 : tex.nulldelimiterspace, over = overOf();
    const W = Math.max((nbox.L + nbox.w + nbox.R) * nbox.rscale, (dbox.L + dbox.w + dbox.R) * dbox.rscale);
    const { T, u, v } = this.getTUV(display, t);
    const [sn, sb, sd, st] = scriptShifts(this) ?? [0, 0, 0, 0], bar = st > 0 ? st : t;   // (st: its bar's printed thickness, 0 TeX's)
    num.toSVG(svg); num.place(this.getAlignX(W, nbox, numalign) + over + pad, a + T + Math.max(nbox.d * nbox.rscale, u) + sn);
    den.toSVG(svg); den.place(this.getAlignX(W, dbox, denomalign) + over + pad, a - T - Math.max(dbox.h * dbox.rscale, v) + sd);
    this.adaptor.append(svg[0], this.svg("rect", { width: this.fixed(W + 2 * over), height: this.fixed(bar), x: this.fixed(pad), y: this.fixed(a - bar / 2 + sb) }));
  };
  const Mspace = out.factory.getNodeClass("mspace"), spaceBox = Mspace.prototype.computeBBox;   // (its width in its place's
  Mspace.prototype.computeBBox = function (bbox, recompute) {                                       //  em: a space's own scale
    spaceBox.call(this, bbox, recompute);                                                           //  undoes a script's)
    const w = this.node.getProperty("em");
    if (w !== undefined) bbox.w = w / (this.bbox.rscale || 1);
  };
  let numbers = null, numRatio = 1, arrowLength = null, level2 = null, fracShare = null;   // the numbers' size against `number`; the arrows' length; the
  const labelled = n => {                                 // second-level scripts' and a fraction's parts' multipliers. The arrow of \xrightarrow
    const p = n.isKind("mo") && n.parent;                 // and its like: an over or under script's stretchy base
    return !!p && (p.isKind("mover") || p.isKind("munder") || p.isKind("munderover")) && p.childNodes[0] === n &&
      arrows[n.getText().codePointAt(0)] !== undefined;
  };
  const TEXCLASS = MathJax._.core.MmlTree.MmlNode.TEXCLASS;
  MathJax.startup.input[0].postFilters.add(({ data }) => {
    data.root.walkTree(n => {                             // a bracket pair spaced as what it holds is (MathType's
      if (n.isKind("mrow") && n.texClass === TEXCLASS.INNER && n.getProperty("open") !== undefined) n.texClass = TEXCLASS.ORD;   //  fence: TeX's
    });                                                   //  \left...\right is an inner atom, a thin space either side)
    selectors(data.root);
    spacePoints(data.root, data.nodeFactory);
    if (style.bracket) spaceBrackets(data.root, data.nodeFactory, style.bracket);
    if (style.op_ink) spaceOperators(data.root, data.nodeFactory, style.op_ink);
    spaceTrailing(data.root, data.nodeFactory, style.op_ink);
    if (style.fn) spaceFunctions(data.root, data.nodeFactory, style.fn);
    if (style.frac) spaceFractions(data.root, data.nodeFactory, style.frac);
    if (style.surd?.inside) spaceRoots(data.root, data.nodeFactory, style.surd);
    if (numbers) data.root.walkTree(n => { if (sizeOf(n) !== 1) n.attributes.set("mathsize", numbers); });   // (a text point with its digits)
    if (arrowLength) data.root.walkTree(n => { if (labelled(n)) n.attributes.set("minsize", `${arrowLength}em`); });
    if (level2) data.root.walkTree(n => {                 // (MathJax scales level 2 by the multiplier squared, to
      if (n.attributes.get("scriptlevel") < 2) return;    //  0.4 at least)
      n.attributes.set("scriptsizemultiplier", level2);
      n.attributes.set("scriptminsize", "0em");
    });
    if (fracShare) data.root.walkTree(n => {              // a fraction set in the line, its parts at their own share
      if (!n.isKind("mfrac") || n.attributes.get("scriptlevel") !== 0) return;   // (MathJax sets them a level down, at
      for (const part of n.childNodes) part.walkTree(k => {                     //  the scripts' share; what is a level
        if (k.attributes.get("scriptlevel") !== 1) return;                     //  further down stays at ss² or ss2)
        k.attributes.set("scriptsizemultiplier", fracShare);
        k.attributes.set("scriptminsize", "0em");
      });
    });
    if (style.surd?.index) data.root.walkTree(n => {      // (a root's index, a digit at its share as a letter is: its formula's
      if (!n.isKind("mroot")) return;                     //  numbers' size no measure of it)
      n.childNodes[1].walkTree(k => {
        k.attributes.set("scriptsizemultiplier", Math.sqrt(style.surd.index[2]));
        k.attributes.set("scriptminsize", "0em");
        if (k.isKind("mn")) k.attributes.set("mathsize", `${(100 / number).toFixed(3)}%`);
      });
    });
    if (style.matrix_gap) data.root.walkTree(n => {       // a matrix's columns and rows as far apart as MathType sets them
      if (!n.isKind("mtable")) return;                    //  (style.matrix_gap, em: TeX's 1; style.matrix_row, em between its rows'
      const align = String(n.attributes.get("columnalign") ?? "center").split(/\s+/);   //  struts: TeX's 4 pt; a pile, aligned or
      if (!align.every(a => a === "center") || n.attributes.get("data-latex") === "{gathered}") return;   //  gathered, its rows as printed: as it is)
      n.attributes.set("columnspacing", `${style.matrix_gap}em`);
      if (style.matrix_row !== undefined) n.attributes.set("rowspacing", `${style.matrix_row}em`);
      if (n.attributes.get("data-latex") === "{array}")   // (an augmented matrix as near its brackets as any: TeX's array
        n.attributes.set("framespacing", "0em .125em");   //  pads its ends 0.5 em)
    });
    if (style.close_sup) data.root.walkTree(n => {        // a power on a closing bracket raised as MathType raises
      const b = (n.isKind("msup") || n.isKind("msubsup")) && n.childNodes[0];   // it (style.close_sup, em: TeX's
      if (b && b.isKind("mo") && ")]}".includes(b.getText()))                   //  sits as on a letter)
        n.attributes.set("superscriptshift", `${style.close_sup}em`);
    });
  });

  function setStyle(s) {
    style = s || {};
    for (const k of Object.keys(font.params)) font.params[k] = params[k];
    Object.assign(font.params, style.params || {});
    styled = { num1: font.params.num1, denom1: font.params.denom1 };
    Object.assign(SPACE, spaces, style.space || {});
    styleSpace = { ...SPACE };
    script = style.script || 1 / Math.sqrt(2);
  }

  function settings(own = {}) {
    N.math.MmlMath.defaults.scriptsizemultiplier = scale1 = own.ss || script;
    N.mstyle.MmlMstyle.defaults.scriptsizemultiplier = own.ss || script;
    level2 = own.ss2 ? Math.sqrt(own.ss2) : null;
    fracShare = own.fs || null;
    font.params.num1 = own.n1 ?? styled.num1;            // (its display fraction's parts where its print sets them)
    font.params.denom1 = own.d1 ?? styled.denom1;
    SPACE.thickmathspace = (own.rel ?? styleSpace.thickmathspace) || 1e-4;     // (0 is no space to MathJax: none
    SPACE.mediummathspace = (own.bin ?? styleSpace.mediummathspace) || 1e-4;   //  set, so a ten-thousandth of an em)
    numbers = own.num ? `${(own.num / number * 100).toFixed(3)}%` : null;      // (the digits are drawn at `number`)
    numRatio = own.num ? own.num / number : 1;
    arrowLength = own.arrow || null;
    for (const [c, glyph] of Object.entries(arrows)) chars[c] = own.arrow ? longArrow(c, own.arrow) : glyph;
    vectorArrow(own.vec);
    Object.assign(chars, own.digits === "serif" ? serif : sans);
    Object.assign(chars, own.letters === "sans" ? lettersSans : lettersSerif);
    for (const v of letterFaces) Object.assign(v, own.word ? onWord : printedLetters);
    if (own.word) digitsOnWord();
  }

  function result(node) {
    const svg = A.firstChild(node), html = A.outerHTML(svg), err = /data-mjx-error="([^"]*)"/.exec(html)?.[1] ?? null;
    const [, y, w, h] = A.getAttribute(svg, "viewBox").split(/\s+/).map(Number);
    return { ok: err === null, error: err, w: w / 1000, h: -y / 1000, d: (h + y) / 1000,
             svg: strokedRules(html, MathJax), node: svg };
  }

  setStyle({});
  return {
    setStyle, settings,
    typesetOne(tex, own) { settings(own); return result(MathJax.tex2svg(tex, { display: false })); },
    async typesetAsync(tex, own) { settings(own); return result(await MathJax.tex2svgPromise(tex, { display: false })); },
  };
}

export function sized(t, size, sy = 1) {
  return { svg: sy !== 1 ? t.svg.replace("<svg ", '<svg preserveAspectRatio="none" ') : t.svg,
           w: t.w * size, h: t.h * size * sy, d: t.d * size * sy };
}

export function strokedRules(svg, MathJax) {
  const width = Math.round(MathJax.startup.output.font.params.rule_thickness * 1000);
  return svg.replace(/<line data-line="([^"]*)" class="mjx-(solid|dashed|dotted)"/g, (m, k, style) =>
    `<line data-line="${k}" stroke="currentColor" stroke-width="${width}"` +
    (style === "dashed" ? ' stroke-dasharray="140"' : style === "dotted" ? ' stroke-dasharray="0,140" stroke-linecap="round"' : ""));
}
