// Download PDF (docs/site/pages.md, "Export, keeping and sharing"): the paper builder's documents written as PDFs with
// pdf-lib, from the print view as laid out (builder.js's bdPrintView), so a PDF has Print's pages. Each page is walked
// in the order it is painted: backgrounds and borders (the grid's bubbles round) from computed style; pictures (a
// figure file's SVG as vector paths, pdfSvg; one with a mask or a pattern as a picture at PDF_RASTER px a point);
// inline SVG (formulas, rules); and text, each glyph where the browser set it (a Range round each character: its font's
// own advances and kerning, tracking, justified spacing), in the site's own fonts (SITE.faces) embedded whole, or as a
// picture at PDF_WORDS px a point where they lack a character of it (typed Urdu, Chinese: pdfWords). A JPEG
// goes in as it is, any other picture as its pixels; pages and pixels are compressed by the browser (pdfStream). A
// CSS transform (a turned text, a run's scale, a cross's strokes) is taken off its element while the page is measured
// and put back as a matrix. The PDF's y runs down the page, as the page lays out. What it cannot draw (an element, a
// font or a CSS feature it does not know) is named on the console (pdfOf's missing), and the tests fail on it.
const PDF_RASTER = 4, PDF_WORDS = 600 / 72, SVG_NS = "http://www.w3.org/2000/svg";
const pdfLoad = () => Promise.all(["pdf-lib/pdf-lib.min.js", "pdf-lib/fontkit.umd.min.js"].map(src => loadScript(src))).then(() => ({ ...window.PDFLib, fontkit: window.fontkit }));
const pdfSave = (name, bytes) => saveFile(name, bytes, "application/pdf", "paper.pdf");
// the documents (bdDocs') as one PDF -> {bytes, missing: what was not drawn}; step, after each page: false stops it (-> null)
async function pdfOf(docs, title, step) {
  const L = await pdfLoad(), doc = await L.PDFDocument.create();
  doc.registerFontkit(L.fontkit);
  doc.setTitle(title);
  doc.setCreator(SITE.name);
  const view = bdPrintView(docs, true), P = { L, doc, fonts: new Map(), glyphs: new Map(), images: new Map(), base: new Map(), missing: new Set(), view, pending: [] };
  try {
    await bdDrawn(view);
    for (const sheet of [...view.children]) {
      await pdfPage(P, sheet.firstElementChild);
      if (step?.() === false) return null;
    }
  } finally { view.remove(); }
  await Promise.all(P.pending);                            // (the streams compressed meanwhile)
  if (P.missing.size) console.warn(`Some parts could not be added to the PDF: ${[...P.missing].join("; ")}`);
  return { bytes: await doc.save(), missing: [...P.missing] };
}

// A map (Geography's Ordnance Survey maps) as a PDF of its own: each page at its printed size, the site's picture of
// it over the whole page (never the paper's own PDF page, whose cover carries the papers' fonts: docs/fonts.md)
async function pdfMap(s, title) {
  const L = await pdfLoad(), doc = await L.PDFDocument.create();
  doc.setTitle(title);
  doc.setCreator(SITE.name);
  for (const pg of s.pages) {
    const url = pg.full || pg.src, [w, h] = pg.size, bytes = await (await fetch(url)).arrayBuffer();
    const img = await (/\.png(\?|$)/.test(url) ? doc.embedPng(bytes) : doc.embedJpg(bytes));
    doc.addPage([w, h]).drawImage(img, { x: 0, y: 0, width: w, height: h });
  }
  return doc.save();
}

// ---------- a page ----------
async function pdfPage(P, el) {
  const [pw, ph] = el.classList.contains("bd-land") ? [PAGE.h, PAGE.w] : [PAGE.w, PAGE.h];   // (a page turned: across)
  const page = P.doc.addPage([pw, ph]), box = el.getBoundingClientRect();
  const W = { P, page, ops: [], x0: box.left, y0: box.top, keys: new Map() };
  for (const e of el.querySelectorAll("*")) {             // (each transform off its element, kept: measured as laid out)
    if (e.namespaceURI === SVG_NS) continue;
    const cs = getComputedStyle(e);
    if (cs.transform === "none") continue;
    const [ox, oy] = cs.transformOrigin.split(" ").map(parseFloat);
    e._pdfT = { m: new DOMMatrix(cs.transform), ox, oy };
    e.style.transform = "none";
  }
  W.ops.push(P.L.concatTransformationMatrix(1, 0, 0, -1, 0, ph));   // (y down)
  W.above = [];
  await pdfWalk(W, el, true);                              // (painted as CSS stacks them: what is lifted, z-index over 0 (the
  for (const [, e] of W.above.sort((a, b) => a[0] - b[0])) {   //  core's text, slots and rules over a figure), after the rest,
    const up = [];                                         //  under its ancestors' transforms and clips)
    for (let a = e.parentElement; a && a !== el; a = a.parentElement) up.unshift(a);
    W.ops.push(P.L.pushGraphicsState());
    for (const a of up) { const cs = getComputedStyle(a), r = pdfAt(W, a.getBoundingClientRect()); pdfFrame(W, a, cs, r); pdfClip(W, a, cs, r); }
    await pdfWalk(W, e, false, true);
    W.ops.push(P.L.popGraphicsState());
  }
  page.node.set(P.L.PDFName.of("Contents"), pdfStream(P, P.L.PDFContentStream.of(P.doc.context.obj({}), W.ops, false).getUnencodedContents()));
}
function pdfFrame(W, e, cs, r) {                           // an element's transform and clip, for what it holds
  const L = W.P.L, t = e._pdfT;
  if (t) {                                                 // (its transform about its origin)
    const ox = r.x + t.ox, oy = r.y + t.oy, m = t.m;
    W.ops.push(L.concatTransformationMatrix(m.a, m.b, m.c, m.d, ox - m.a * ox - m.c * oy + m.e, oy - m.b * ox - m.d * oy + m.f));
  }
  if (+cs.opacity < 1) pdfAlpha(W, +cs.opacity);
}
function pdfClip(W, e, cs, r) {                            // (what overflows it cut off: its padding box)
  if (cs.overflow === "visible" || e.tagName === "IMG") return;
  const L = W.P.L, bl = parseFloat(cs.borderLeftWidth), bt = parseFloat(cs.borderTopWidth);
  W.ops.push(L.rectangle(r.x + bl, r.y + bt, e.clientWidth || r.w, e.clientHeight || r.h), L.clip(), L.endPath());
}
const pdfAt = (W, r) => ({ x: r.left - W.x0, y: r.top - W.y0, w: r.width, h: r.height });
const pdfOp = (W, name, ...args) => W.P.L.PDFOperator.of(name, args.map(a => typeof a === "number" ? W.P.L.PDFNumber.of(+a.toFixed(4)) : a));
function pdfColour(c) {                                    // CSS "rgb(r, g, b)" / "rgba(r, g, b, a)" -> [r, g, b, a] (0..1), or null
  const m = c?.match(/rgba?\(([\d.]+),\s*([\d.]+),\s*([\d.]+)(?:,\s*([\d.]+))?\)/);
  return m ? [m[1] / 255, m[2] / 255, m[3] / 255, m[4] == null ? 1 : +m[4]] : null;
}
function pdfAlpha(W, a) {                                  // (an opacity: the page's graphics state for it)
  if (a >= 1) return;
  const k = `gs${a}`;
  if (!W.keys.has(k)) W.keys.set(k, W.page.node.newExtGState("GS", W.P.doc.context.obj({ Type: "ExtGState", ca: a, CA: a })));
  W.ops.push(W.P.L.setGraphicsState(W.keys.get(k)));
}
const pdfFill = (W, [r, g, b, a]) => { W.ops.push(W.P.L.setFillingRgbColor(r, g, b)); pdfAlpha(W, a); };
const pdfEllipse = (W, x, y, w, h) => {                   // (a box's ellipse: four curves)
  const k = 0.5523, rx = w / 2, ry = h / 2, cx = x + rx, cy = y + ry, L = W.P.L;
  W.ops.push(L.moveTo(cx + rx, cy), L.appendBezierCurve(cx + rx, cy + k * ry, cx + k * rx, cy + ry, cx, cy + ry), L.appendBezierCurve(cx - k * rx, cy + ry, cx - rx, cy + k * ry, cx - rx, cy),
             L.appendBezierCurve(cx - rx, cy - k * ry, cx - k * rx, cy - ry, cx, cy - ry), L.appendBezierCurve(cx + k * rx, cy - ry, cx + rx, cy - k * ry, cx + rx, cy), L.closePath());
};

// ---------- an element and what it holds, in painting order ----------
async function pdfWalk(W, e, isPage = false, lifted = false) {   // (lifted: walked in the layer over the rest)
  const cs = getComputedStyle(e), L = W.P.L;
  if (cs.display === "none" || cs.visibility === "hidden" || +cs.opacity === 0) return;
  if (!lifted && !isPage && cs.position !== "static" && +cs.zIndex > 0) return W.above.push([+cs.zIndex, e]);
  if (e.namespaceURI === SVG_NS) return e.localName === "svg" ? pdfInlineSvg(W, e, cs) : W.P.missing.add(`a lone SVG ${e.localName}`);
  const r = pdfAt(W, e.getBoundingClientRect());
  W.ops.push(L.pushGraphicsState());
  pdfFrame(W, e, cs, r);
  if (!isPage) pdfBox(W, e, cs, r);
  pdfCheck(W, e, cs);
  if (e.tagName === "IMG") await pdfImg(W, e, cs, r);
  else {
    pdfClip(W, e, cs, r);
    for (const n of e.childNodes) {
      if (n.nodeType === Node.ELEMENT_NODE) await pdfWalk(W, n);
      else if (n.nodeType === Node.TEXT_NODE && n.data.trim()) await pdfText(W, n, cs);
    }
  }
  W.ops.push(L.popGraphicsState());
}
function pdfCheck(W, e, cs) {                              // (what this writer does not draw, named)
  const what = `${e.tagName.toLowerCase()}${e.classList[0] ? `.${e.classList[0]}` : ""}`;
  if (cs.backgroundImage !== "none") W.P.missing.add(`${what}'s background image`);
  if (cs.boxShadow !== "none") W.P.missing.add(`${what}'s shadow`);
  if (cs.filter !== "none") W.P.missing.add(`${what}'s filter`);
  if (cs.display === "list-item" && cs.listStyleType !== "none") W.P.missing.add(`${what}'s list marker`);
  for (const p of e.tagName === "IMG" ? [] : ["::before", "::after"]) {   // (a picture draws none: Firefox names one all the same)
    const ps = getComputedStyle(e, p);
    if (ps.content === "none" || ps.content === "normal" || ps.display === "none") continue;
    const shows = ps.content !== '""' || parseFloat(ps.borderTopWidth) || parseFloat(ps.borderLeftWidth) || pdfColour(ps.backgroundColor)?.[3];
    if (shows) W.P.missing.add(`${what}${p}`);
  }
}
function pdfBox(W, e, cs, r) {                             // its background, then its borders (a box rounded 50%: an ellipse)
  const L = W.P.L, round = cs.borderTopLeftRadius === "50%", bg = pdfColour(cs.backgroundColor);
  const radius = !round && parseFloat(cs.borderTopLeftRadius);
  if (radius) W.P.missing.add(`${e.tagName.toLowerCase()}.${e.classList[0]}'s rounded corners`);
  if (bg?.[3]) { W.ops.push(L.pushGraphicsState()); pdfFill(W, bg); if (round) pdfEllipse(W, r.x, r.y, r.w, r.h); else W.ops.push(L.rectangle(r.x, r.y, r.w, r.h)); W.ops.push(L.fill(), L.popGraphicsState()); }
  const sides = ["Top", "Right", "Bottom", "Left"].map(s => ({ s, w: parseFloat(cs[`border${s}Width`]), style: cs[`border${s}Style`], c: pdfColour(cs[`border${s}Color`]) }))
    .filter(b => b.w > 0 && b.style !== "none" && b.style !== "hidden" && b.c?.[3]);
  for (const b of sides) if (b.style !== "solid") W.P.missing.add(`a ${b.style} border`);
  if (!sides.length) return;
  W.ops.push(L.pushGraphicsState());
  if (round) {                                             // (an even border round an ellipse: its stroke)
    const b = sides[0];
    W.ops.push(L.setStrokingRgbColor(b.c[0], b.c[1], b.c[2]), L.setLineWidth(b.w));
    pdfAlpha(W, b.c[3]);
    pdfEllipse(W, r.x + b.w / 2, r.y + b.w / 2, r.w - b.w, r.h - b.w);
    W.ops.push(L.stroke());
  } else for (const b of sides) {
    pdfFill(W, b.c);
    const [x, y, w, h] = { Top: [r.x, r.y, r.w, b.w], Bottom: [r.x, r.y + r.h - b.w, r.w, b.w], Left: [r.x, r.y, b.w, r.h], Right: [r.x + r.w - b.w, r.y, b.w, r.h] }[b.s];
    W.ops.push(L.rectangle(x, y, w, h), L.fill());
  }
  W.ops.push(L.popGraphicsState());
}

// ---------- text: each glyph where the browser set it ----------
async function pdfFont(W, cs) {                            // -> {font, key (the page's name for it), family} or null
  const family = cs.fontFamily.split(",")[0].trim().replace(/^["']|["']$/g, ""), weight = +cs.fontWeight >= 600 ? "bold" : "normal";
  const face = `${family}|${weight}|${cs.fontStyle === "italic" ? "italic" : "normal"}`, url = SITE.faces[face];
  if (!url) { W.P.missing.add(`text in ${family}`); return null; }
  if (!W.P.fonts.has(face)) W.P.fonts.set(face, fetch(url).then(r => r.arrayBuffer()).then(b => W.P.doc.embedFont(b, { subset: false })).then(font => pdfVariants(font, face)));
  const font = await W.P.fonts.get(face);
  if (!W.keys.has(face)) W.keys.set(face, W.page.node.newFontDictionary(font.name, font.ref));
  return { font, key: W.keys.get(face), face };
}
// The font whole (pdf-lib's subsets lose glyphs), with its variants in its width and Unicode tables: a sign's other print,
// reached through a variation selector (docs/fonts.md, "Signs printed at two widths"), which pdf-lib's tables leave out,
// so a viewer would advance past it by the default width. Each is listed under its base character.
function pdfVariants(font, face) {
  const [family, weight, style] = face.split("|"), b = weight === "bold", i = style === "italic";
  const t = CORE.fontmetrics.faceTables(({ "sqa-scheme": "Scheme", "sqa-code": "Code", "sqa-serif": "Serif" }[family] || "") + (b && i ? "BoldItalic" : b ? "Bold" : i ? "Italic" : "Regular"));
  const emb = font.embedder, glyphs = emb.glyphCache.access(), have = new Set(glyphs.map(g => g.id));
  for (const key of t.variant.keys()) {
    const cp = Math.floor(key / 0x10000), g = emb.font.layout(String.fromCodePoint(cp, 0xfe00 + key % 0x10000)).glyphs[0];
    if (g && !have.has(g.id)) { glyphs.push({ id: g.id, advanceWidth: g.advanceWidth, codePoints: [cp] }); have.add(g.id); }
  }
  glyphs.sort((a, b) => a.id - b.id);
  return font;
}
function pdfBaseline(W, cs, face, ch = "x") {              // how far below a character's box its baseline is (measured once a face and size;
  const k = `${face}|${cs.fontSize}|${ch}`;                //  ch: one of another font, whose box Firefox makes that font's)
  if (!W.P.base.has(k)) {
    const probe = document.createElement("span"), mark = document.createElement("span");
    Object.assign(probe.style, { position: "absolute", left: "0", top: "0", font: `${cs.fontStyle} ${cs.fontWeight} ${cs.fontSize} ${cs.fontFamily}`, whiteSpace: "pre", textRendering: "geometricPrecision" });
    Object.assign(mark.style, { display: "inline-block", width: "0", height: "0", verticalAlign: "baseline" });
    probe.append(ch, mark);
    W.P.view.appendChild(probe);
    const rg = document.createRange();
    rg.setStart(probe.firstChild, 0); rg.setEnd(probe.firstChild, ch.length);
    W.P.base.set(k, mark.getBoundingClientRect().bottom - rg.getBoundingClientRect().top);
    probe.remove();
  }
  return W.P.base.get(k);
}
const pdfCase = (s, t) => t === "uppercase" ? s.toUpperCase() : t === "lowercase" ? s.toLowerCase() : s;
async function pdfText(W, node, cs) {                     // (set vertically, vertical-rl or -lr: its glyphs turned a quarter
  const vert = cs.writingMode.startsWith("vertical");      //  clockwise, a line a column)
  if (vert ? cs.textOrientation === "upright" : cs.writingMode !== "horizontal-tb") return W.P.missing.add(`text set ${cs.writingMode}, ${cs.textOrientation}`);
  const f = await pdfFont(W, cs);
  if (!f) return;
  const L = W.P.L, size = parseFloat(cs.fontSize), base = pdfBaseline(W, cs, f.face), s = node.data, rg = document.createRange(), lines = [];
  const has = ch => f.font.embedder.font.hasGlyphForCodePoint(ch.codePointAt(0));
  const glyph = ch => {                                    // (its code and its advance at 1000, once a face and character:
    const k = `${f.face}|${ch}`;                           //  fontkit shapes each call)
    if (!W.P.glyphs.has(k)) {
      if (!has(ch)) W.P.missing.add(`"${ch}" (not in ${f.face.split("|")[0]})`);
      W.P.glyphs.set(k, { hex: f.font.encodeText(ch), w: f.font.widthOfTextAtSize(ch, 1000) });
    }
    return W.P.glyphs.get(k);
  };
  for (let i = 0; i < s.length;) {                         // (a character, a variation selector with the one before it)
    let j = i + (s.codePointAt(i) > 0xffff ? 2 : 1);
    while (j < s.length && /[︀-️]/.test(s[j])) j++;
    const ch = s.slice(i, j);
    rg.setStart(node, i); rg.setEnd(node, j);
    const rect = rg.getBoundingClientRect();
    i = j;
    if (!rect.width && !rect.height || !ch.trim()) continue;
    const at = pdfAt(W, rect), [x, y, w] = vert ? [at.y, at.x, at.w] : [at.x, at.y, at.h];   // (x along the line, y and w across)
    const top = vert || has(ch) ? y : y + pdfBaseline(W, cs, f.face, ch) - base, line = lines.find(l => Math.abs(l.y - top) < 0.5);
    (line || (lines.push({ y: top, w, chars: [] }), lines.at(-1))).chars.push({ ch: pdfCase(ch, cs.textTransform), x, end: x + (vert ? at.h : at.w), i: i - ch.length });
  }
  if (!lines.length) return;
  const c = pdfColour(cs.color) || [0, 0, 0, 1];
  const under = lines.map(({ y, chars }) => { const last = chars.at(-1); return { y, x: Math.min(...chars.map(k => k.x)), end: has(last.ch) ? last.x + glyph(last.ch).w * size / 1000 : Math.max(...chars.map(k => k.end)) }; });
  if (!vert) for (const ln of lines) {                     // (what no font here draws, as pictures: each stretch of it, or all of a line of Urdu)
    const all = CORE.layout.RTL.test(ln.chars.map(k => k.ch).join("")), rest = [];
    let some = [];
    const put = async () => { if (some.length) await pdfWords(W, cs, s.slice(some[0].i, some.at(-1).i + some.at(-1).ch.length), Math.min(...some.map(k => k.x)), Math.max(...some.map(k => k.end)), ln.y + base, size, c); some = []; };
    for (const k of ln.chars) if (all || !has(k.ch)) some.push(k); else { await put(); rest.push(k); }
    await put();
    ln.chars = rest;
  }
  W.ops.push(L.pushGraphicsState());
  pdfFill(W, c);
  W.ops.push(L.beginText(), L.setFontAndSize(f.key, size));
  for (const ln of lines) {                                // (a line: its first glyph placed, each after it moved by what the
    const items = [];                                      //  font's advance does not give)
    if (!ln.chars.length) continue;
    let pen = ln.chars[0].x;
    for (const { ch, x } of ln.chars) {
      if (items.length) items.push(L.PDFNumber.of(+(-(x - pen) / size * 1000).toFixed(3)));
      const g = glyph(ch);
      items.push(g.hex);
      pen = x + g.w * size / 1000;
    }
    W.ops.push(vert ? L.setTextMatrix(0, 1, 1, 0, ln.y + ln.w - base, ln.chars[0].x) : L.setTextMatrix(1, 0, 0, -1, ln.chars[0].x, ln.y + base), pdfOp(W, "TJ", W.P.doc.context.obj(items)));
  }
  W.ops.push(L.endText());
  if (vert && cs.textDecorationLine !== "none") W.P.missing.add("a vertical text's line");
  else if (cs.textDecorationLine.includes("underline")) {      // (sqa-font gives no underline: the browser's own, a tenth of the size
    const th = Math.max(1, size / 10), gap = Math.max(1, Math.ceil(th / 2));   //  thick, half that below the baseline, as Chromium sets it)
    for (const { x, end, y } of under) W.ops.push(L.rectangle(x, y + base + gap, end - x, th), L.fill());
  }
  W.ops.push(L.popGraphicsState());
}

// Words the PDF's fonts cannot draw, from x to end on the baseline y, as a picture by the browser, which joins and orders
// Urdu's letters: fitted between its ends (a justified line's), with room for Nastaliq's height
async function pdfWords(W, cs, words, x, end, y, size, [r, g, b, a]) {
  const k = PDF_WORDS, up = 2.4 * size, side = size, w = Math.ceil((end - x + 2 * side) * k), h = Math.ceil((up + 1.4 * size) * k);
  const font = `${cs.fontStyle} ${cs.fontWeight} ${size * k}px ${cs.fontFamily}`;
  const key = await pdfRaster(W, `words:${[font, cs.color, cs.direction, w, words].join("|")}`, () => {
    const cv = Object.assign(document.createElement("canvas"), { width: w, height: h }), pen = cv.getContext("2d", { willReadFrequently: true });
    Object.assign(pen, { font, direction: cs.direction, textAlign: "left", fillStyle: `rgba(${r * 255}, ${g * 255}, ${b * 255}, ${a})` });
    pen.translate(side * k, up * k);
    pen.scale((end - x) * k / pen.measureText(words).width, 1);
    pen.fillText(words, 0, 0);
    return pdfPixels(W, cv);
  });
  pdfPlace(W, key, x - side, y - up, w / k, h / k);
}

// ---------- pictures ----------
async function pdfBytes(src) { return new Uint8Array(await (await fetch(src)).arrayBuffer()); }
function pdfStream(P, bytes, dict = {}) {                  // a stream deflated by the browser (pdf-lib's deflate, in script, is
  const C = P.doc.context, ref = C.nextRef();               //  slower), its ref at once, the stream itself before the PDF is saved
  P.pending.push(new Response(new Blob([bytes]).stream().pipeThrough(new CompressionStream("deflate"))).arrayBuffer()
    .then(z => C.assign(ref, C.stream(new Uint8Array(z), { ...dict, Filter: "FlateDecode" }))));
  return ref;
}
async function pdfRaster(W, src, make) {                   // a picture embedded once (make -> its ref) -> the page's name for it
  if (!W.P.images.has(src)) W.P.images.set(src, make());
  const ref = await W.P.images.get(src), k = `im:${src}`;
  if (!W.keys.has(k)) W.keys.set(k, W.page.node.newXObject("Im", ref));
  return W.keys.get(k);
}
const pdfPicture = (W, src, bytes) => pdfRaster(W, src, async () => {   // (a JPEG as it is; any other as its pixels, as the
  const b = bytes || await pdfBytes(src);                                //  browser decodes it)
  if (b[0] === 0xff && b[1] === 0xd8) return (await W.P.doc.embedJpg(b)).ref;
  const bm = await createImageBitmap(new Blob([b])), cv = Object.assign(document.createElement("canvas"), { width: bm.width, height: bm.height });
  cv.getContext("2d", { willReadFrequently: true }).drawImage(bm, 0, 0);   // (read back: kept off the GPU)
  return pdfPixels(W, cv);
});
function pdfPixels(W, cv) {                                // a canvas as an image, its alpha a soft mask where it has any
  const { width: w, height: h } = cv, px = cv.getContext("2d").getImageData(0, 0, w, h).data, rgb = new Uint8Array(w * h * 3), a = new Uint8Array(w * h);
  let opaque = true;
  for (let i = 0, j = 0, k = 0; i < px.length; i += 4, j += 3, k++) {
    rgb[j] = px[i]; rgb[j + 1] = px[i + 1]; rgb[j + 2] = px[i + 2]; a[k] = px[i + 3];
    if (px[i + 3] !== 255) opaque = false;
  }
  const img = { Type: "XObject", Subtype: "Image", Width: w, Height: h, BitsPerComponent: 8 };
  return pdfStream(W.P, rgb, { ...img, ColorSpace: "DeviceRGB", ...opaque ? {} : { SMask: pdfStream(W.P, a, { ...img, ColorSpace: "DeviceGray" }) } });
}
const pdfPlace = (W, key, x, y, w, h) => W.ops.push(W.P.L.pushGraphicsState(), W.P.L.concatTransformationMatrix(w, 0, 0, -h, x, y + h), W.P.L.drawObject(key), W.P.L.popGraphicsState());
async function pdfImg(W, e, cs, r) {
  const src = e.currentSrc || e.src;
  if (!src || !e.naturalWidth) return W.P.missing.add("a picture that did not load");
  const bytes = await pdfBytes(src), head = new TextDecoder().decode(bytes.slice(0, 200));
  const iw = e.naturalWidth, ih = e.naturalHeight, fit = cs.objectFit;   // (its drawing in its box: contain, or filling it)
  const s = fit === "contain" ? Math.min(r.w / iw, r.h / ih) : 0, box = s ? { x: r.x + (r.w - iw * s) / 2, y: r.y + (r.h - ih * s) / 2, w: iw * s, h: ih * s } : r;
  if (fit !== "contain" && fit !== "fill") W.P.missing.add(`a picture fitted ${fit}`);
  if (/<svg|<\?xml/.test(head)) {
    const svg = new DOMParser().parseFromString(new TextDecoder().decode(bytes), "image/svg+xml").documentElement;
    const ops = W.ops;
    W.ops = [];
    W.svgImages = new Map();                               // (its pictures embedded first: the drawing itself is synchronous)
    for (const im of svg.querySelectorAll("image")) {
      const href = im.getAttribute("href") || im.getAttribute("xlink:href") || "";
      if (href.startsWith("data:image/") && !W.svgImages.has(href)) W.svgImages.set(href, await pdfPicture(W, href));
    }
    try { pdfSvgRoot(W, svg, box, [0, 0, 0]); ops.push(...W.ops); }
    catch (err) {                                          // (a mask, a pattern: drawn as a picture)
      if (!(err instanceof PdfAsPicture)) throw err;
      const key = await pdfRaster(W, `${src}#raster`, () => {
        const cv = Object.assign(document.createElement("canvas"), { width: Math.ceil(box.w * PDF_RASTER), height: Math.ceil(box.h * PDF_RASTER) });
        cv.getContext("2d", { willReadFrequently: true }).drawImage(e, 0, 0, cv.width, cv.height);
        return pdfPixels(W, cv);
      });
      W.ops = ops;
      pdfPlace(W, key, box.x, box.y, box.w, box.h);
      return;
    }
    W.ops = ops;
    return;
  }
  pdfPlace(W, await pdfPicture(W, src, bytes), box.x, box.y, box.w, box.h);
}

// ---------- SVG: the figure files' (MuPDF's), the formulas' (MathJax's) and the rules' ----------
class PdfAsPicture extends Error {}
function pdfInlineSvg(W, svg, cs) {                        // (a formula, a table's rules: drawn where it lies, in its colour)
  try { pdfSvgRoot(W, svg, pdfAt(W, svg.getBoundingClientRect()), pdfColour(cs.color) || [0, 0, 0, 1]); }
  catch (err) { if (err instanceof PdfAsPicture) W.P.missing.add(`an SVG with ${err.message}`); else throw err; }
}
function pdfSvgRoot(W, svg, box, colour) {                 // the SVG fitted to its box (its viewBox; preserveAspectRatio: meet, centred)
  const L = W.P.L, vb = (svg.getAttribute("viewBox") || "").trim().split(/[\s,]+/).map(Number);
  const vw = vb.length === 4 ? vb[2] : parseFloat(svg.getAttribute("width")) || box.w, vh = vb.length === 4 ? vb[3] : parseFloat(svg.getAttribute("height")) || box.h;
  const none = /none/.test(svg.getAttribute("preserveAspectRatio") || ""), sx = box.w / vw, sy = box.h / vh, s = Math.min(sx, sy);
  const [kx, ky] = none ? [sx, sy] : [s, s], tx = box.x + (none ? 0 : (box.w - vw * s) / 2) - (vb[0] || 0) * kx, ty = box.y + (none ? 0 : (box.h - vh * s) / 2) - (vb[1] || 0) * ky;
  W.ops.push(L.pushGraphicsState(), L.concatTransformationMatrix(kx, 0, 0, ky, tx, ty));
  const st = { fill: "black", stroke: "none", "stroke-width": "1", "stroke-linecap": "butt", "stroke-linejoin": "miter", "stroke-miterlimit": "4", "stroke-dasharray": "none",
               "stroke-dashoffset": "0", "fill-rule": "nonzero", "fill-opacity": "1", "stroke-opacity": "1", colour };
  for (const c of svg.children) pdfSvgNode(W, c, st, svg.ownerDocument);
  W.ops.push(L.popGraphicsState());
}
const PDF_SVG_STYLE = ["fill", "stroke", "stroke-width", "stroke-linecap", "stroke-linejoin", "stroke-miterlimit", "stroke-dasharray", "stroke-dashoffset", "fill-rule", "fill-opacity", "stroke-opacity"];
function pdfSvgStyle(n, st) {                              // its own presentation attributes over what it inherits
  const out = { ...st };
  for (const k of PDF_SVG_STYLE) { const v = n.getAttribute(k); if (v != null) out[k] = v.trim(); }
  for (const decl of (n.getAttribute("style") || "").split(";")) { const [k, v] = decl.split(":").map(x => x?.trim()); if (PDF_SVG_STYLE.includes(k) && v) out[k] = v; }
  return out;
}
const pdfRef = (doc, v) => { const id = (v || "").match(/^url\(#([^)]+)\)$|^#(.+)$/); return id ? doc.getElementById(id[1] || id[2]) : null; };
function pdfMatrix(tr) {                                   // an SVG transform list -> [a, b, c, d, e, f]
  let m = new DOMMatrix();
  for (const [, fn, args] of tr.matchAll(/(\w+)\s*\(([^)]*)\)/g)) {
    const a = args.split(/[\s,]+/).filter(Boolean).map(Number);
    if (fn === "matrix") m = m.multiply(new DOMMatrix(a));
    else if (fn === "translate") m = m.translate(a[0], a[1] || 0);
    else if (fn === "scale") m = m.scale(a[0], a[1] ?? a[0]);
    else if (fn === "rotate") m = a.length === 3 ? m.translate(a[1], a[2]).rotate(a[0]).translate(-a[1], -a[2]) : m.rotate(a[0]);
    else if (fn === "skewX") m = m.skewX(a[0]); else if (fn === "skewY") m = m.skewY(a[0]);
  }
  return [m.a, m.b, m.c, m.d, m.e, m.f];
}
function pdfSvgNode(W, n, st, doc) {
  const L = W.P.L, tag = n.localName;
  if (["defs", "clipPath", "mask", "pattern", "symbol", "title", "desc", "metadata", "style", "linearGradient", "radialGradient"].includes(tag)) return;
  if (n.getAttribute("mask")) throw new PdfAsPicture("a mask");
  const s = pdfSvgStyle(n, st), tr = n.getAttribute("transform"), clip = n.getAttribute("clip-path"), opacity = +(n.getAttribute("opacity") ?? 1);
  W.ops.push(L.pushGraphicsState());
  if (tr) W.ops.push(L.concatTransformationMatrix(...pdfMatrix(tr)));
  if (clip) {                                              // (its clip path: every shape in it, at its own transform)
    const cp = pdfRef(doc, clip);
    if (!cp) throw new PdfAsPicture("a clip path not found");
    let evenodd = false;
    for (const c of cp.children) {
      evenodd ||= c.getAttribute("clip-rule") === "evenodd";
      pdfShape(W, c, c.getAttribute("transform") ? pdfMatrix(c.getAttribute("transform")) : null, doc);
    }
    W.ops.push(evenodd ? L.clipEvenOdd() : L.clip(), L.endPath());
  }
  if (opacity < 1) pdfAlpha(W, opacity);
  if (tag === "g" || tag === "svg" || tag === "a") for (const c of n.children) pdfSvgNode(W, c, s, doc);
  else if (tag === "use") {
    const target = pdfRef(doc, n.getAttribute("href") || n.getAttribute("xlink:href"));
    if (!target) throw new PdfAsPicture("a use of nothing");
    const x = parseFloat(n.getAttribute("x") || 0), y = parseFloat(n.getAttribute("y") || 0);
    if (x || y) W.ops.push(L.concatTransformationMatrix(1, 0, 0, 1, x, y));
    if (target.localName === "symbol" || target.localName === "g") for (const c of target.children) pdfSvgNode(W, c, s, doc);
    else pdfSvgNode(W, target, s, doc);
  } else if (tag === "image") {
    const href = n.getAttribute("href") || n.getAttribute("xlink:href") || "";
    const key = W.svgImages?.get(href);
    if (!key) throw new PdfAsPicture("a picture not inside it");
    pdfPlace(W, key, +n.getAttribute("x") || 0, +n.getAttribute("y") || 0, +n.getAttribute("width"), +n.getAttribute("height"));
  } else {                                                 // (its paint set before its outline: no state may change inside a path)
    const paint = pdfPaint(W, s);
    if (!pdfShape(W, n, null, doc)) throw new PdfAsPicture(`a ${tag}`);
    W.ops.push(paint);
  }
  W.ops.push(L.popGraphicsState());
}
function pdfPaint(W, s) {                                  // its fill and stroke set -> the operator that paints the path after
  const L = W.P.L, col = v => v === "currentColor" ? s.colour : v;
  const fill = col(s.fill), stroke = col(s.stroke), sw = parseFloat(s["stroke-width"]);
  if (/^url\(/.test(fill) || /^url\(/.test(stroke)) throw new PdfAsPicture("a pattern");
  const f = fill !== "none" && pdfSvgColour(fill), k = stroke !== "none" && sw > 0 && pdfSvgColour(stroke);
  if (f) { W.ops.push(L.setFillingRgbColor(...f)); pdfAlpha(W, +s["fill-opacity"]); }
  if (k) {
    W.ops.push(L.setStrokingRgbColor(...k), L.setLineWidth(sw), L.setLineCap({ butt: 0, round: 1, square: 2 }[s["stroke-linecap"]] ?? 0),
               L.setLineJoin({ miter: 0, round: 1, bevel: 2 }[s["stroke-linejoin"]] ?? 0), pdfOp(W, "M", +s["stroke-miterlimit"]));
    if (s["stroke-dasharray"] !== "none") W.ops.push(L.setDashPattern(s["stroke-dasharray"].split(/[\s,]+/).map(Number), +s["stroke-dashoffset"]));
    if (+s["stroke-opacity"] < 1) pdfAlpha(W, +s["stroke-opacity"]);
  }
  const odd = s["fill-rule"] === "evenodd";
  return f && k ? pdfOp(W, odd ? "B*" : "B") : f ? (odd ? pdfOp(W, "f*") : L.fill()) : k ? L.stroke() : L.endPath();
}
function pdfSvgColour(v) {                                 // "#rgb", "#rrggbb", "rgb(…)", "black", "white" -> [r, g, b]
  if (Array.isArray(v)) return v.slice(0, 3);
  const h = v.match(/^#([0-9a-f]{3}|[0-9a-f]{6})$/i);
  if (h) { const x = h[1].length === 3 ? [...h[1]].map(c => c + c).join("") : h[1]; return [0, 2, 4].map(i => parseInt(x.slice(i, i + 2), 16) / 255); }
  const c = pdfColour(v);
  if (c) return c.slice(0, 3);
  const named = { black: [0, 0, 0], white: [1, 1, 1] }[v];
  if (named) return named;
  throw new PdfAsPicture(`the colour ${v}`);
}
// A shape's outline as path operators (m: a matrix its points go through, for a clip path's shapes) -> false if not a shape
function pdfShape(W, n, m, doc) {
  const L = W.P.L, at = (x, y) => m ? [m[0] * x + m[2] * y + m[4], m[1] * x + m[3] * y + m[5]] : [x, y], num = k => { const v = n.getAttribute(k) || "0"; return v.endsWith("%") ? n[k].baseVal.value : parseFloat(v); };   // (a share of its drawing's box)
  switch (n.localName) {
    case "path": pdfPath(W, n.getAttribute("d") || "", at); return true;
    case "rect": { const [x, y, w, h] = ["x", "y", "width", "height"].map(num), p = [at(x, y), at(x + w, y), at(x + w, y + h), at(x, y + h)];
      W.ops.push(L.moveTo(...p[0]), L.lineTo(...p[1]), L.lineTo(...p[2]), L.lineTo(...p[3]), L.closePath()); return true; }
    case "line": W.ops.push(L.moveTo(...at(num("x1"), num("y1"))), L.lineTo(...at(num("x2"), num("y2")))); return true;
    case "polyline": case "polygon": {
      const p = (n.getAttribute("points") || "").trim().split(/[\s,]+/).map(Number);
      for (let i = 0; i + 1 < p.length; i += 2) W.ops.push(i ? L.lineTo(...at(p[i], p[i + 1])) : L.moveTo(...at(p[i], p[i + 1])));
      if (n.localName === "polygon") W.ops.push(L.closePath());
      return true;
    }
    case "circle": case "ellipse": {
      if (m) throw new PdfAsPicture("a round clip");
      const rx = num(n.localName === "circle" ? "r" : "rx"), ry = num(n.localName === "circle" ? "r" : "ry");
      pdfEllipse(W, num("cx") - rx, num("cy") - ry, 2 * rx, 2 * ry); return true;
    }
    case "use": {                                          // (in a clip path)
      const t = pdfRef(doc, n.getAttribute("href") || n.getAttribute("xlink:href"));
      return !!t && pdfShape(W, t, m, doc);
    }
  }
  return false;
}
function pdfPath(W, d, at) {                               // SVG path data -> m, l, c, h (arcs drawn as a picture)
  const L = W.P.L, tok = d.match(/[a-zA-Z]|-?(?:\d+\.?\d*|\.\d+)(?:e[-+]?\d+)?/gi) || [];
  let i = 0, cmd = "", x = 0, y = 0, sx = 0, sy = 0, cx = 0, cy = 0, qx = 0, qy = 0, last = "";
  const n = () => +tok[i++];
  const cubic = (x1, y1, x2, y2, x3, y3) => { W.ops.push(L.appendBezierCurve(...at(x1, y1), ...at(x2, y2), ...at(x3, y3))); cx = x2; cy = y2; x = x3; y = y3; };
  while (i < tok.length) {
    if (/[a-zA-Z]/.test(tok[i])) cmd = tok[i++];
    const rel = cmd === cmd.toLowerCase(), C = cmd.toUpperCase(), ox = rel ? x : 0, oy = rel ? y : 0;
    if (C === "M") { x = ox + n(); y = oy + n(); sx = x; sy = y; W.ops.push(L.moveTo(...at(x, y))); cmd = rel ? "l" : "L"; }
    else if (C === "L") { x = ox + n(); y = oy + n(); W.ops.push(L.lineTo(...at(x, y))); }
    else if (C === "H") { x = ox + n(); W.ops.push(L.lineTo(...at(x, y))); }
    else if (C === "V") { y = oy + n(); W.ops.push(L.lineTo(...at(x, y))); }
    else if (C === "C") cubic(ox + n(), oy + n(), ox + n(), oy + n(), ox + n(), oy + n());
    else if (C === "S") { const [x1, y1] = /[CS]/i.test(last) ? [2 * x - cx, 2 * y - cy] : [x, y]; cubic(x1, y1, ox + n(), oy + n(), ox + n(), oy + n()); }
    else if (C === "Q" || C === "T") {
      const [px, py] = C === "Q" ? [ox + n(), oy + n()] : /[QT]/i.test(last) ? [2 * x - qx, 2 * y - qy] : [x, y], ex = ox + n(), ey = oy + n();
      cubic(x + 2 / 3 * (px - x), y + 2 / 3 * (py - y), ex + 2 / 3 * (px - ex), ey + 2 / 3 * (py - ey), ex, ey);
      qx = px; qy = py;
    } else if (C === "Z") { W.ops.push(L.closePath()); x = sx; y = sy; }
    else throw new PdfAsPicture(`a path's ${cmd}`);
    last = C;
  }
}
