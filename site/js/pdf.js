// PDF export with pdf-lib (loaded globally in index.html). The question paper copies the rendered pages (pages.js):
// every crop, text run, ruled line and sheet is drawn at the position the browser gave it, so the PDF matches the
// preview and the print. Crops are rasterised in the browser with the web fonts embedded first, because pdf-lib
// cannot embed SVG. The marking scheme is laid out here (it is not previewed).
import { svgText } from "./svg.js";
import { itemParts, itemMarks, isPartial, hasPartCrops, relabelMap, shownLabel, numbering, partOverlays } from "./papermodel.js";
import { PAGE, PX_PER_PT } from "./blocks.js";
import { pagesHtml, layoutPages } from "./pages.js";
import { hasText, textMsRows } from "./qtext.js";
import { fitMath, bracePath, parenPath } from "./content.js";
import { partLabel, esc } from "./util.js";

const A4 = [PAGE.w, PAGE.h], MARGIN = PAGE.margin, GAP = 14;
const TARGET_TEXT_HEIGHT = 12.5;   // as in render.js
const RASTER_PX_PER_PT = 3;
const scaleFor = fs => (fs ? TARGET_TEXT_HEIGHT / fs : 1);

// ---- fonts: every face used by a crop is inlined as a data: URI so an <img> can render it
let fontFiles = null;              // css family id -> [{file, weight, style}]
const fontData = new Map();        // file -> data: URI
async function fontCss(svg) {
  if (!fontFiles) {
    fontFiles = {};
    const maps = await fetch("data/fonts.json").then(r => r.json());
    for (const [src, m] of Object.entries(maps)) {
      if (src === "_std") { Object.assign(fontFiles, m); continue; }
      for (const [name, v] of Object.entries(m)) {
        if (name.startsWith("_") || !v.file) continue;
        const low = v.family.toLowerCase();
        fontFiles[v.family] = [{ file: v.file, weight: /bold/.test(low) ? "bold" : "normal", style: /italic|oblique/.test(low) ? "italic" : "normal" }];
      }
    }
  }
  const ids = [...new Set([...svg.matchAll(/font-family="(f_[A-Za-z0-9_-]+)/g)].map(m => m[1]))];
  const rules = [];
  for (const id of ids) for (const face of fontFiles[id] || []) {
    if (!fontData.has(face.file)) fontData.set(face.file, fetch("fonts/" + face.file).then(r => r.blob()).then(blob => new Promise(res => {
      const fr = new FileReader(); fr.onload = () => res(fr.result); fr.readAsDataURL(blob);
    })));
    rules.push(`@font-face{font-family:"${id}";src:url(${await fontData.get(face.file)});font-weight:${face.weight};font-style:${face.style};}`);
  }
  return rules.join("");
}

async function fetchPng(url, wpt, hpt) {
  if (!url.endsWith(".svgz") && !url.endsWith(".svg")) {     // a page image (data / relationships sheet)
    const blob = await fetch(url).then(r => r.blob());
    return new Uint8Array(await blob.arrayBuffer());
  }
  let svg = await svgText(url);
  const css = await fontCss(svg);
  svg = svg.replace(/<svg ([^>]*)>/, m => `${m}<style>${css}</style>`);
  const blobUrl = URL.createObjectURL(new Blob([svg], { type: "image/svg+xml" }));
  const img = new Image(); img.src = blobUrl; await img.decode(); URL.revokeObjectURL(blobUrl);
  const c = document.createElement("canvas");
  c.width = Math.ceil(wpt * RASTER_PX_PER_PT); c.height = Math.ceil(hpt * RASTER_PX_PER_PT);
  const ctx = c.getContext("2d");
  ctx.fillStyle = "#fff"; ctx.fillRect(0, 0, c.width, c.height); ctx.drawImage(img, 0, 0, c.width, c.height);
  const blob = await new Promise(res => c.toBlob(res, "image/png"));
  return new Uint8Array(await blob.arrayBuffer());
}

/** a growing A4 document with a text cursor (marking scheme) and absolute drawing helpers (question paper) */
class Doc {
  constructor(pdf, fonts) { this.pdf = pdf; this.fonts = fonts; this.page = null; this.y = 0; this.images = new Map(); }
  newPage() {
    this.page = this.pdf.addPage(A4); this.y = MARGIN;
    this.page.drawText(`page ${String(this.pdf.getPageCount()).padStart(2, "0")}`, { x: A4[0] / 2 - 12, y: 18, size: 8, font: this.fonts.reg, color: PDFLib.rgb(.4, .4, .4) });
  }
  space() { return A4[1] - MARGIN - 10 - this.y; }
  text(str, size = 10.5, bold = false, color = [0, 0, 0], width = A4[0] - 2 * MARGIN) {
    const font = bold ? this.fonts.bold : this.fonts.reg;
    str = safeText(str, this.fonts.charset);
    let line = "";
    const flush = () => {
      if (!this.page || this.space() < size * 1.4) this.newPage();
      this.page.drawText(line, { x: MARGIN, y: A4[1] - this.y - size, size, font, color: PDFLib.rgb(...color) });
      this.y += size * 1.4; line = "";
    };
    for (const w of str.split(/\s+/)) {
      const candidate = line ? line + " " + w : w;
      if (line && font.widthOfTextAtSize(candidate, size) > width) flush();
      line = line ? line + " " + w : w;
    }
    if (line) flush();
  }
  heading(str, size = 13) { if (!this.page || this.space() < 120) this.newPage(); this.y += 4; this.text(str, size, true); this.y += 8; }
  async image(url, w, h) {
    if (!this.images.has(url)) this.images.set(url, this.pdf.embedPng(await fetchPng(url, w, h)));
    return this.images.get(url);
  }
  // -- absolute drawing, r = {x, y, w, h} in pt from the top-left of the page's content box
  async imageAt(url, r) {
    const img = await this.image(url, r.w, r.h);
    this.page.drawImage(img, { x: MARGIN + r.x, y: A4[1] - MARGIN - r.y - r.h, width: r.w, height: r.h });
  }
  rectAt(r, color) { this.page.drawRectangle({ x: MARGIN + r.x, y: A4[1] - MARGIN - r.y - r.h, width: r.w, height: r.h, color: PDFLib.rgb(...color) }); }
  textAt(str, x, baseline, size, bold, color = [0, 0, 0]) {
    const font = bold ? this.fonts.bold : this.fonts.reg;
    this.page.drawText(safeText(str, this.fonts.charset), { x: MARGIN + x, y: A4[1] - MARGIN - baseline, size, font, color: PDFLib.rgb(...color) });
  }
  /** the face for a run: the paper's family the browser used (SQA / SQAMath / SQASymbol) when its subset has every
   *  character, else DejaVu */
  fontFor(family, bold, italic, text) {
    const faces = this.fonts.faces?.[family];
    if (faces) {
      const want = faces[(bold ? 1 : 0) + (italic ? 2 : 0)], order = [want, faces[italic ? 2 : 0], faces[0]];
      for (const f of order) if (f && [...text].every(c => c === " " || f.charset.has(c.codePointAt(0)))) return { font: f.font, exact: true };
    }
    return { font: bold ? this.fonts.bold : this.fonts.reg, exact: false };
  }
  /** a measured run from textRuns: {text, x, baseline, size, bold, italic, family, color, w, underline} */
  run(r) {
    const text = r.text.replace(/\u00a0/g, " ").replace(/\u22c5/g, "·");      // KaTeX's no-break spaces and \cdot
    const { font, exact } = this.fontFor(r.family, r.bold, r.italic, text);
    // KaTeX's stretched delimiters are ordinary brackets in its Size1-4 fonts: taller glyphs at the same font size
    const grow = { KaTeX_Size1: 1.2, KaTeX_Size2: 1.8, KaTeX_Size3: 2.4, KaTeX_Size4: 3.0 }[r.family] || 1;
    const size = r.size * grow, baseline = r.baseline + (grow - 1) * r.size * 0.4;
    this.page.drawText(exact ? text : safeText(text, this.fonts.charset), { x: MARGIN + r.x, y: A4[1] - MARGIN - baseline, size, font, color: PDFLib.rgb(...r.color) });
    if (r.underline) this.lineAt(r.x, r.baseline + r.size * 0.12, r.x + r.w, r.baseline + r.size * 0.12, Math.max(.5, r.size * 0.05), r.color);
  }
  strokeAt(r, thickness = .6, color = [0, 0, 0]) {
    this.page.drawRectangle({ x: MARGIN + r.x, y: A4[1] - MARGIN - r.y - r.h, width: r.w, height: r.h, borderWidth: thickness, borderColor: PDFLib.rgb(...color) });
  }
  circleAt(r, fill = null, thickness = .6) {
    this.page.drawEllipse({ x: MARGIN + r.x + r.w / 2, y: A4[1] - MARGIN - r.y - r.h / 2, xScale: r.w / 2, yScale: r.h / 2, borderWidth: thickness, borderColor: PDFLib.rgb(0, 0, 0), color: fill ? PDFLib.rgb(...fill) : undefined });
  }
  lineAt(x1, y1, x2, y2, thickness = .6, color = [0, 0, 0]) {
    this.page.drawLine({ start: { x: MARGIN + x1, y: A4[1] - MARGIN - y1 }, end: { x: MARGIN + x2, y: A4[1] - MARGIN - y2 }, thickness, color: PDFLib.rgb(...color) });
  }
  /** draw a list of crops ({url, w, h, k, overlays: [{box, text, bold, white}]}, box as fractions of the crop) with
   *  the cursor, for the marking scheme; `label` is printed small above the first */
  async placePieces(pieces, label) {
    const avail = A4[0] - 2 * MARGIN;
    if (!this.page) this.newPage();
    let first = true;
    for (const piece of pieces) {
      const img = await this.image(piece.url, piece.w, piece.h);
      const w0 = piece.w * piece.k, h0 = piece.h * piece.k;
      const scale = Math.min(avail / w0, 1, (A4[1] - 2 * MARGIN - 24) / h0);
      const w = w0 * scale, h = h0 * scale;
      if (this.space() < h + (first ? 14 : 4) && this.y > MARGIN + 30) this.newPage();
      if (first && label) this.sourceLabel(label);
      const top = this.y;
      this.page.drawImage(img, { x: MARGIN, y: A4[1] - top - h, width: w, height: h });
      for (const o of piece.overlays || []) {
        const [fx, fy, fw, fh] = o.box;
        const right = MARGIN + (fx + fw) * w, bottom = top + (fy + fh) * h, size = Math.max(7, Math.min(11, fh * h * 0.85));
        const font = o.bold ? this.fonts.bold : this.fonts.reg;
        if (o.white) this.page.drawRectangle({ x: MARGIN + fx * w - 1, y: A4[1] - bottom - 1, width: fw * w + 2, height: fh * h + 2, color: PDFLib.rgb(1, 1, 1) });
        if (o.text) this.page.drawText(o.text, { x: Math.max(4, right - 1 - font.widthOfTextAtSize(o.text, size)), y: A4[1] - bottom + 2, size, font });
      }
      this.y += h + 4;
      first = false;
    }
    this.y += GAP;
  }
  sourceLabel(label) {
    this.page.drawText(label, { x: A4[0] - MARGIN - this.fonts.reg.widthOfTextAtSize(label, 7.5), y: A4[1] - this.y - 7, size: 7.5, font: this.fonts.reg, color: PDFLib.rgb(.45, .45, .45) });
    this.y += 10;
  }
}

/** DejaVu Sans (or Liberation Sans) shipped with the site, embedded through fontkit, so "given" text with superscripts
 *  and Greek letters prints; without fontkit the built-in Helvetica is used and unencodable characters are simplified */
const SQA_FACES = {   // family -> [regular, bold, italic, bold italic] files (site/fonts, as content.js declares them)
  SQA: ["f_Trebuchet2010.ttf", "f_Trebuchet2010-Bold.ttf", "f_Trebuchet2010-Italic.ttf", "f_Trebuchet2010-Bold.ttf"],
  SQAMath: ["f_TimesNewRomanPSMT.ttf", "f_TimesNewRomanPS-BoldMT.ttf", "f_TimesNewRomanPS-ItalicMT.ttf", "f_TimesNewRomanPS-BoldItalicMT.ttf"],
  SQASymbol: ["f_SymbolMT.ttf", "f_SymbolMT.ttf", "f_SymbolMT.ttf", "f_SymbolMT.ttf"],
};
async function makeDoc() {
  const pdf = await PDFLib.PDFDocument.create();
  try {
    if (!window.fontkit) throw new Error("fontkit not loaded");
    pdf.registerFontkit(window.fontkit);
    const load = names => Promise.all(names.map(n => fetch(`fonts/std/${n}.ttf`).then(r => { if (!r.ok) throw new Error(n); return r.arrayBuffer(); })));
    const [reg, bold] = await load(["DejaVuSans", "DejaVuSans-Bold"]).catch(() => load(["LiberationSans-Regular", "LiberationSans-Bold"]));
    const fonts = { reg: await pdf.embedFont(reg, { subset: true }), bold: await pdf.embedFont(bold, { subset: true }) };
    fonts.charset = new Set(fonts.reg.getCharacterSet());
    fonts.faces = {};                                        // the papers' own faces (subsets): used when they cover the text
    const embedded = new Map();
    for (const [family, files] of Object.entries(SQA_FACES)) {
      fonts.faces[family] = [];
      for (const file of files) {
        if (!embedded.has(file)) embedded.set(file, fetch(`fonts/${file}`).then(r => r.ok ? r.arrayBuffer() : null).then(buf => buf ? pdf.embedFont(buf, { subset: true }) : null).catch(() => null));
        const f = await embedded.get(file);
        fonts.faces[family].push(f ? { font: f, charset: new Set(f.getCharacterSet()) } : null);
      }
    }
    return new Doc(pdf, fonts);
  } catch (err) {
    console.warn("PDF: using Helvetica -", err.message);
    return new Doc(pdf, { reg: await pdf.embedFont(PDFLib.StandardFonts.Helvetica), bold: await pdf.embedFont(PDFLib.StandardFonts.HelveticaBold) });
  }
}
const ASCII = { "⁻": "^-", "⁰": "0", "¹": "1", "²": "2", "³": "3", "⁴": "4", "⁵": "5", "⁶": "6", "⁷": "7", "⁸": "8", "⁹": "9", "Δ": "delta ", "λ": "lambda", "θ": "theta", "μ": "u", "Ω": "ohm", "→": "->", "≈": "~", "−": "-", "·": ".", "…": "...", "⋮": "" };
/** text the font can show: characters it lacks are simplified (charset = the embedded font's code points,
 *  or WinAnsi for the built-in fonts) */
function safeText(str, charset) {
  const ok = c => charset ? charset.has(c.codePointAt(0)) : c.charCodeAt(0) < 256;
  return [...str].map(c => ok(c) ? c : (ASCII[c] ?? "?")).join("");
}
function cover(d, title, subtitle, lines) {
  d.newPage(); d.y = 110;
  d.text("Higher Physics", 13, true, [.3, .3, .3]); d.y += 10;
  d.text(title, 22, true); d.y += 6;
  if (subtitle) { d.text(subtitle, 13, false, [.3, .3, .3]); d.y += 6; }
  d.y += 6;
  for (const l of lines) { d.text(l, 10.5); d.y += 5; }
}

// ---- the question paper: copy the rendered pages
const SKIP = new Set(["break", "drop", "lines"]);                                 // nothing to draw (answer space is blank)
const CHROME = ".seg, .chrome, .pchrome, .handle, .hidden-num, .katex-mathml";    // not text to copy (KaTeX keeps hidden MathML)
const familyOf = st => (st.fontFamily.split(",")[0] || "").trim().replace(/^["']|["']$/g, "");
const cssRgb = s => { const m = s.match(/[\d.]+/g) || [0, 0, 0]; return [m[0] / 255, m[1] / 255, m[2] / 255]; };

/** the text of a block as the browser laid it out: [{text, x, baseline, size, bold, color}], pt from `origin` */
function textRuns(block, origin) {
  const runs = [], range = document.createRange();
  const walker = document.createTreeWalker(block, NodeFilter.SHOW_TEXT);
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    if (!node.data.trim() || node.parentElement.closest(CHROME)) continue;
    const st = getComputedStyle(node.parentElement);
    if (st.display === "none" || st.visibility === "hidden") continue;
    const size = parseFloat(st.fontSize) / PX_PER_PT, bold = Number(st.fontWeight) >= 600, color = cssRgb(st.color);
    const italic = st.fontStyle === "italic", family = familyOf(st), underline = !!node.parentElement.closest("u");
    const text = node.data;
    let start = 0;
    const push = end => {
      const t = text.slice(start, end).trim();
      if (t) {
        const from = start + text.slice(start, end).search(/\S/);           // measure from the first printed character
        range.setStart(node, from); range.setEnd(node, end);
        const r = range.getBoundingClientRect();
        runs.push({ text: t, x: (r.left - origin.left) / PX_PER_PT, baseline: (r.top - origin.top + r.height * 0.8) / PX_PER_PT, size, bold, italic, family, color, w: r.width / PX_PER_PT, underline });
      }
      start = end;
    };
    for (let i = 1; i <= text.length; i++) {
      range.setStart(node, start); range.setEnd(node, i);
      if (range.getClientRects().length > 1) push(i - 1);       // the line wrapped before character i-1
    }
    push(text.length);
  }
  return runs;
}

/** the question paper, copied from the rendered pages element (.pages of the builder or the paper view) */
export async function exportPaperPdf(paper, S, pages, booklet = null) {
  if (!pages) throw new Error("the paper is not on screen");
  const d = await makeDoc();
  await copyPages(d, pages, booklet);
  return d.pdf.save();
}
/** draw every page of a rendered .pages element into the document, at print scale */
async function copyPages(d, pages, booklet = null) {
  const zoom = pages.style.zoom;
  pages.style.zoom = 1;                                                            // measure at print scale
  try {
    for (const pg of pages.querySelectorAll(booklet ? `.booklet[data-n="${booklet}"] .pg` : ".pg")) {
      d.newPage();
      const origin = pg.querySelector(".content").getBoundingClientRect();
      const rectOf = el => { const r = el.getBoundingClientRect(); return { x: (r.left - origin.left) / PX_PER_PT, y: (r.top - origin.top) / PX_PER_PT, w: r.width / PX_PER_PT, h: r.height / PX_PER_PT }; };
      for (const f of pg.querySelectorAll(".turn, .pghead")) {       // page furniture outside the content box
        const r = rectOf(f), st = getComputedStyle(f);
        d.textAt(f.textContent, r.x, r.y + r.h * 0.8, parseFloat(st.fontSize) / PX_PER_PT, Number(st.fontWeight) >= 600);
      }
      for (const b of pg.querySelectorAll(".blk")) {
        const type = b.dataset.type;
        if (SKIP.has(type)) continue;
        if (type === "sheet") { const img = b.querySelector("img"); await d.imageAt(img.getAttribute("src"), rectOf(img)); continue; }
        if (type === "given") d.rectAt(rectOf(b), [1, .973, .902]);
        if (type === "answergrid") for (const row of b.querySelectorAll("tr.alt")) d.rectAt(rectOf(row), [.98, .86, .9]);
        for (const box of b.querySelectorAll(".bx")) d.strokeAt(rectOf(box));
        for (const bub of b.querySelectorAll(".bub")) {
          const r = rectOf(bub);
          d.circleAt(r, bub.classList.contains("filled") ? [0, 0, 0] : null);
          if (bub.classList.contains("crossed")) { d.lineAt(r.x, r.y, r.x + r.w, r.y + r.h); d.lineAt(r.x, r.y + r.h, r.x + r.w, r.y); }
          if (bub.classList.contains("ticked")) d.textAt("✓", r.x + r.w + 1, r.y + r.h, 8, true);
        }
        for (const seg of b.querySelectorAll(".seg")) {
          const svg = seg.querySelector(".svg");
          await d.imageAt(svg.dataset.src, rectOf(svg));
          for (const ov of seg.querySelectorAll(".qnum, .plab")) {              // redrawn question numbers / part labels
            const o = rectOf(ov), text = ov.textContent, bold = ov.classList.contains("qnum");
            if (!bold) d.rectAt({ x: o.x - 1, y: o.y - 1, w: o.w + 2, h: o.h + 2 }, [1, 1, 1]);
            if (!text) continue;
            const size = parseFloat(getComputedStyle(ov).fontSize) / PX_PER_PT, font = bold ? d.fonts.bold : d.fonts.reg;
            d.textAt(text, o.x + o.w - 1 - font.widthOfTextAtSize(text, size), o.y + o.h / 2 + size * 0.35, size, bold);
          }
        }
        for (const cell of b.querySelectorAll(".ctable td, .ctable th, .mstable td, .mstable th")) {   // table rules
          const cs = getComputedStyle(cell), bw = Math.max(...["Top", "Right", "Bottom", "Left"].map(side => parseFloat(cs[`border${side}Width`]) || 0));
          if (bw > 0) d.strokeAt(rectOf(cell), Math.min(1, bw / PX_PER_PT));
        }
        for (const g of b.querySelectorAll(".cbrace-glyph")) {                  // a brace beside grouped lines
          const r = rectOf(g), left = g.closest(".cbrace")?.classList.contains("left");
          d.page.drawSvgPath(bracePath(r.w, r.h, left), { x: MARGIN + r.x, y: A4[1] - MARGIN - r.y, borderWidth: 0.8, borderColor: PDFLib.rgb(0, 0, 0) });
        }
        for (const g of b.querySelectorAll(".katex .cparen")) {                 // a tall parenthesis drawn as a path
          const r = rectOf(g);
          d.page.drawSvgPath(parenPath(r.w * 0.7, r.h, g.dataset.side === "right"), { x: MARGIN + r.x + r.w * 0.15, y: A4[1] - MARGIN - r.y, borderWidth: 0.8, borderColor: PDFLib.rgb(0, 0, 0) });
        }
        for (const ln of b.querySelectorAll(".katex .frac-line, .katex .overline-line, .katex .underline-line, .katex .hline")) {   // fraction bars
          const r = rectOf(ln), bw = (parseFloat(getComputedStyle(ln).borderBottomWidth) || 1) / PX_PER_PT;
          d.lineAt(r.x, r.y + r.h, r.x + r.w, r.y + r.h, Math.max(.4, bw));
        }
        for (const run of textRuns(b, origin)) d.run(run);
      }
    }
  } finally {
    pages.style.zoom = zoom;
  }
}

// ---- the marking scheme (its own layout)
const split = (paper, S) => {
  const items = paper.items.filter(it => S.byId[it.id]);
  return { mcq: items.filter(it => S.byId[it.id].type === "mcq"), written: items.filter(it => S.byId[it.id].type === "written") };
};

/** the rows of a question's marking scheme for the PDF: [{label, was, pieces}] (the parts used, relabelled) */
function msPieces(q, it, layout, num) {
  const chosen = new Set(itemParts(q, it)), map = layout.relabel && isPartial(q, it) ? relabelMap(q, chosen) : null;
  const km = scaleFor(q.fs_ms || q.fs);
  const parts = q.parts.filter(p => chosen.has(p.label) && (p.ms_imgs || []).length);
  if (hasPartCrops(q) && parts.length) {
    const overlays = partOverlays(q, chosen, map, "ms_");
    return parts.map((p, i) => ({ label: `${i === 0 ? `${num}. ` : ""}${shownLabel(p.label, map)}`, was: map && map[p.label] !== p.label ? `was ${partLabel(p.label)}` : "",
      own: !!(p.ms_lab || p.ms_imgs.some(im => im.num)),
      pieces: p.ms_imgs.map((im, j) => ({ url: `img/p/${q.id}/${im.file}`, w: im.w, h: im.h, k: km,
        overlays: [...(im.num ? [{ box: im.num.slice(0, 4), text: `${num}.${im.num[4] || ""}` }] : []), ...(j === 0 ? (overlays[p.label] || []).map(o => ({ ...o, white: true })) : [])] })) }));
  }
  if (q.ms_img.length)
    return [{ label: `${num}.`, was: "", own: q.ms_img.some(s => s.num), pieces: q.ms_img.map(s => ({ url: `img/ms/${q.id}/${s.file}`, w: s.w, h: s.h, k: km, overlays: s.num ? [{ box: s.num.slice(0, 4), text: `${num}.${s.num[4] || ""}` }] : [] })) }];
  return [{ label: `${num}.`, was: "", pieces: [] }];
}

const MS_LABEL_W = 64;   // the "Question" column of the marking table
/** the marking scheme in the SQA marking-instructions style: a cover, the Section 1 answers and, for Section 2,
 *  a table of Question | Expected response | Max mark | Additional guidance with the original rows per part */
export async function exportMarkingSchemePdf(paper, S) {
  const { mcq, written } = split(paper, S);
  if (written.every(it => hasText(S.byId[it.id]))) return exportMarkingSchemeText(paper, S, mcq, written);
  return exportMarkingSchemeCrops(paper, S);
}
/** the marking scheme as rendered pages: the cover text, the Section 1 key and one block per marking row (the SQA
 *  table, its header on a question's first row), paginated off screen and copied into the PDF */
async function exportMarkingSchemeText(paper, S, mcq, written) {
  const nums = numbering(paper), layout = paper.layout;
  const blk = (type, html) => `<div class="blk ${type}" data-type="${type}">${html}</div>`;
  let html = blk("mscover", `<h2 class="mstitle">Marking Instructions</h2><p class="msub">Higher Physics — ${esc(paper.title)}${paper.subtitle ? ` · ${esc(paper.subtitle)}` : ""}</p>
    <h3>General marking principles</h3>
    <p>Marks for each candidate response must always be assigned in line with these general marking principles and the detailed marking instructions for this assessment.</p>
    <p>Marks are awarded for the demonstration of knowledge and understanding, and skills, in a question's expected response; alternative correct approaches should be credited.</p>
    <p>The marking instructions here are the SQA instructions for the original questions, numbered to match this paper. Old Higher and Revised Higher schemes award half marks and use (½) / (1) beside each step; apply current SQA marking principles where they differ.</p>`);
  if (mcq.length) html += blk("break", "") + blk("mskey", `<h3>Section 1</h3><table class="mstable key"><thead><tr><th>Question</th><th>Answer</th><th>Max mark</th></tr></thead><tbody>${mcq.map(it => `<tr><td class="mslab">${nums[it.id]}.</td><td class="msmark"><b>${esc(S.byId[it.id].answer || "?")}</b></td><td class="msmark">1</td></tr>`).join("")}</tbody></table>`);
  if (written.length) {
    html += blk("break", "") + blk("mshead", `<h3>Section 2</h3>`);
    for (const it of written) {
      const q = S.byId[it.id], chosen = new Set(itemParts(q, it)), map = layout.relabel && isPartial(q, it) ? relabelMap(q, chosen) : null;
      const rows = textMsRows(q, chosen, { num: nums[it.id], map });
      const src = layout.showSource ? `<div class="mssrc">${esc(q.source.label)}</div>` : "";
      if (!rows.length) { html += blk("msrow", `${src}<div class="cbody"><p>${nums[it.id]}. Marking instructions not available.</p></div>`); continue; }
      rows.forEach((r, i) => { html += blk("msrow", `${i === 0 ? src : ""}<div class="cbody">${r.html}</div>`); });
    }
  }
  const host = document.createElement("div");
  host.className = "pdfstage";
  host.style.cssText = "position:absolute;left:-20000px;top:0;width:640pt";
  host.innerHTML = pagesHtml(html);
  document.body.appendChild(host);
  try {
    await document.fonts?.ready;
    layoutPages(host);
    fitMath(host);
    const d = await makeDoc();
    await copyPages(d, host.querySelector(".pages"));
    return d.pdf.save();
  } finally {
    host.remove();
  }
}
async function exportMarkingSchemeCrops(paper, S) {
  const d = await makeDoc();
  const { mcq, written } = split(paper, S), layout = paper.layout, nums = numbering(paper);
  const avail = A4[0] - 2 * MARGIN;
  d.newPage(); d.y = 110;
  d.text("National Qualifications", 12, false, [.3, .3, .3]); d.y += 4;
  d.text("Higher Physics", 20, true); d.y += 4;
  d.text(paper.title, 15, true); d.y += 2;
  if (paper.subtitle) d.text(paper.subtitle, 11, false, [.3, .3, .3]);
  d.y += 10; d.text("Marking Instructions", 22, true); d.y += 24;
  d.text("General marking principles", 12, true); d.y += 4;
  for (const l of [
    "Marks for each candidate response must always be assigned in line with these general marking principles and the detailed marking instructions for this assessment.",
    "Marks are awarded for the demonstration of knowledge and understanding, and skills, in a question's expected response; alternative correct approaches should be credited.",
    "The marking instructions here are the SQA instructions for the original questions, numbered to match this paper. Old Higher and Revised Higher schemes award half marks and use (1/2) / (1) beside each step; apply current SQA marking principles where they differ.",
  ]) { d.text(l, 10.5); d.y += 4; }
  const header = (cols) => {   // the bordered header row with centred column titles, as in the SQA instructions
    if (!d.page || d.space() < 80) d.newPage();
    const h = 22, top = d.y;
    let x = MARGIN;
    for (const [title, w] of cols) {
      d.page.drawRectangle({ x, y: A4[1] - top - h, width: w, height: h, borderWidth: .6, borderColor: PDFLib.rgb(0, 0, 0) });
      const lines = title.split(" ").length > 1 && w < 70 ? title.split(" ") : [title];
      lines.forEach((l, i) => d.page.drawText(l, { x: x + (w - d.fonts.bold.widthOfTextAtSize(l, 9)) / 2, y: A4[1] - top - (lines.length > 1 ? 9 + i * 9.5 : 14), size: 9, font: d.fonts.bold }));
      x += w;
    }
    d.y += h;
  };
  if (mcq.length) {
    d.page = null; d.heading("Marking instructions for each question");
    d.text("Section 1", 12, true); d.y += 4;
    header([["Question", 70], ["Answer", 80], ["Max mark", 60]]);
    for (const it of mcq) {
      const q = S.byId[it.id];
      if (d.space() < 20) { d.newPage(); header([["Question", 70], ["Answer", 80], ["Max mark", 60]]); }
      const top = d.y, h = 16;
      d.page.drawRectangle({ x: MARGIN, y: A4[1] - top - h, width: 210, height: h, borderWidth: .6, borderColor: PDFLib.rgb(0, 0, 0) });
      d.page.drawText(`${nums[it.id]}.`, { x: MARGIN + 4, y: A4[1] - top - 11.5, size: 9.5, font: d.fonts.reg });
      d.page.drawText(q.answer || "?", { x: MARGIN + 74, y: A4[1] - top - 11.5, size: 9.5, font: d.fonts.bold });
      d.page.drawText("1", { x: MARGIN + 154, y: A4[1] - top - 11.5, size: 9.5, font: d.fonts.reg });
      d.y += h;
    }
    d.y += GAP;
  }
  if (written.length) {
    const cols = [["Question", MS_LABEL_W], ["Expected response", avail - MS_LABEL_W - 60 - 150], ["Max mark", 60], ["Additional guidance", 150]];
    d.page = null; d.heading("Marking instructions for each question");
    d.text("Section 2", 12, true); d.y += 4;
    header(cols);
    for (const it of written) {
      const q = S.byId[it.id], num = nums[it.id];
      const rows = msPieces(q, it, layout, num);
      for (const [ri, row] of rows.entries()) {
        const labW = row.own ? 0 : MS_LABEL_W;    // rows printing their own number / labels fill the table width
        for (const [pi, piece] of row.pieces.entries()) {
          const img = await d.image(piece.url, piece.w, piece.h);
          const w0 = piece.w * piece.k, h0 = piece.h * piece.k, scale = Math.min((avail - labW - 4) / w0, 1, (A4[1] - 2 * MARGIN - 60) / h0);
          const w = w0 * scale, h = h0 * scale;
          if (d.space() < h + 6) { d.newPage(); header(cols); }
          const top = d.y;
          d.page.drawRectangle({ x: MARGIN, y: A4[1] - top - h - 4, width: avail, height: h + 4, borderWidth: .6, borderColor: PDFLib.rgb(0, 0, 0) });
          if (labW) d.page.drawLine({ start: { x: MARGIN + labW, y: A4[1] - top }, end: { x: MARGIN + labW, y: A4[1] - top - h - 4 }, thickness: .6, color: PDFLib.rgb(0, 0, 0) });
          if (pi === 0 && labW) {
            d.page.drawText(safeText(row.label, d.fonts.charset), { x: MARGIN + 4, y: A4[1] - top - 12, size: 9.5, font: d.fonts.bold });
            if (row.was) d.page.drawText(safeText(row.was, d.fonts.charset), { x: MARGIN + 4, y: A4[1] - top - 22, size: 7, font: d.fonts.reg, color: PDFLib.rgb(.4, .4, .4) });
          }
          const x0 = MARGIN + labW + 2;
          d.page.drawImage(img, { x: x0, y: A4[1] - top - 2 - h, width: w, height: h });
          for (const o of piece.overlays || []) {
            const [fx, fy, fw, fh] = o.box, right = x0 + (fx + fw) * w, bottom = top + 2 + (fy + fh) * h, size = Math.max(7, Math.min(11, fh * h * 0.85));
            if (o.white) d.page.drawRectangle({ x: x0 + fx * w - 1, y: A4[1] - bottom - 1, width: fw * w + 2, height: fh * h + 2, color: PDFLib.rgb(1, 1, 1) });
            if (o.text) d.page.drawText(o.text, { x: Math.max(4, right - 1 - d.fonts.reg.widthOfTextAtSize(o.text, size)), y: A4[1] - bottom + 2, size, font: d.fonts.reg });
          }
          // small grey notes inside the row's bottom edge (drawn after the crop so it cannot cover them)
          if (pi === 0 && row.own && row.was) d.page.drawText(safeText(`${row.label} ${row.was}`, d.fonts.charset), { x: MARGIN + 3, y: A4[1] - top - h - 1, size: 6.5, font: d.fonts.reg, color: PDFLib.rgb(.4, .4, .4) });
          if (pi === 0 && ri === 0 && layout.showSource) d.page.drawText(q.source.label, { x: A4[0] - MARGIN - 3 - d.fonts.reg.widthOfTextAtSize(q.source.label, 6.5), y: A4[1] - top - h - 1, size: 6.5, font: d.fonts.reg, color: PDFLib.rgb(.45, .45, .45) });
          d.y += h + 4;
        }
        if (!row.pieces.length) {
          if (d.space() < 20) { d.newPage(); header(cols); }
          const top = d.y;
          d.page.drawRectangle({ x: MARGIN, y: A4[1] - top - 16, width: avail, height: 16, borderWidth: .6, borderColor: PDFLib.rgb(0, 0, 0) });
          d.page.drawText(row.label, { x: MARGIN + 4, y: A4[1] - top - 11.5, size: 9.5, font: d.fonts.bold });
          d.page.drawText("Marking instructions not available", { x: MARGIN + MS_LABEL_W + 4, y: A4[1] - top - 11.5, size: 9.5, font: d.fonts.reg });
          d.y += 16;
        }
      }
    }
  }
  return d.pdf.save();
}
