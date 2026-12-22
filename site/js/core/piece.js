// A piece drawn from its objects: every run absolutely placed at the layout model's position (layout.js), so the
// browser never wraps or shapes across runs and the converter can predict every line. 1 CSS px = 1 pt; scale the
// container by a transform to zoom (never CSS zoom: WebKit holds zoomed text at its minimum size, 9 px).
//   renderPiece(piece, style, opts) -> HTMLElement   (opts.fill: draw slots with their `_fill` text, as printed)
// Draws text, formulas (from the maths cache, maths.js), tables, groups (figures, options), drawings and slots, and
// the ruled or boxed answer space inside a piece.
import { getMetrics, face, family } from "./fontmetrics.js";
import { place, size, first, scriptShift, tracking, paraStyle } from "./layout.js";
import { mathsBox, mathsStandIn } from "./maths.js";
import { frameHeight } from "./frame.js";

// What a screen reader is told of a formula and a figure: nothing until the site sets its
// reader (core/speech.js, by ui.js), which no core module imports
let speech = null;
export function setSpeech(s) { speech = s; }

// How far below a run's top the browser puts its baseline. Browsers round the font's ascent and descent to whole
// pixels and snap the baseline, so it is measured (once per size) rather than taken from the metrics. Every face of
// every family has the same ascent and descent, and so the same baseline (16 faces, sizes 7 to 32 px, Chromium and
// Firefox, 2026-11-14): it is measured in sqa-font's Regular, which a page loads before drawing, and a face loading
// later moves nothing.
const baselineCache = new Map();
function setFace(st, run) {
  st.fontFamily = family(run);
  if (run.b) st.fontWeight = "bold";
  if (run.i) st.fontStyle = "italic";
}
export function baselineOffset(sz, lineHeight) {
  const key = `${sz}|${lineHeight}`;                        // (a scheme's line height differs from its paper's)
  if (!baselineCache.has(key)) {
    const probe = document.createElement("span");
    Object.assign(probe.style, { position: "absolute", left: "0", top: "0", visibility: "hidden", whiteSpace: "pre",
                                 fontSize: `${sz}px`, lineHeight: String(lineHeight), textRendering: "geometricPrecision" });
                                                         // (as its runs are drawn: Chromium places the baseline
                                                         // otherwise, a point off at 11 pt)
    setFace(probe.style, {});
    probe.textContent = "x";
    const mark = document.createElement("span");
    Object.assign(mark.style, { display: "inline-block", width: "0", height: "0", verticalAlign: "baseline" });
    probe.appendChild(mark);
    document.body.appendChild(probe);
    baselineCache.set(key, mark.getBoundingClientRect().bottom - probe.getBoundingClientRect().top);
    probe.remove();
  }
  return baselineCache.get(key);
}

function runSpan(run, x, baseline, sz, style, spacing) {
  const m = getMetrics()[face(run)];
  const a = m.ascent / m.upem, d = -m.descent / m.upem;
  const shift = scriptShift(run, style);
  const el = document.createElement("span");
  el.className = "run";
  el.textContent = run.s;
  const st = el.style;
  st.position = "absolute";
  const base = baselineOffset(sz, a + d);
  el._low = a * sz - base;                               // (how far below the model's line box, the font's ascent and descent about
                                                         //  the baseline, the browser's box of the run lies: 1.3 px at 11 px in
                                                         //  Chromium, none in Firefox; the editor's boxes take the model's: edRect)
  st.left = `${x}px`;
  st.top = `${baseline + shift - base}px`;
  const sx = run.sx ?? 1, sy = run.sy ?? 1;              // (printed scaled, as InDesign's horizontal and vertical scale: about
  if (sx !== 1 || sy !== 1) Object.assign(st, { transform: `scale(${sx},${sy})`, transformOrigin: `0 ${base}px` });   //  its baseline)
  st.fontSize = `${sz}px`;
  st.lineHeight = String(a + d);
  setFace(st, run);
  st.whiteSpace = "pre";
  st.fontKerning = style.kern === 0 ? "none" : "normal";   // (its paragraph printed unkerned: kern 0)
  st.fontVariantLigatures = "none";
  st.textRendering = "geometricPrecision";               // (the font's own advances: Chromium on Linux otherwise rounds
                                                         // each to whole pixels, a line 4.5% wider than layout.js sets it)
  if (run.u) {                                           // (its place and weight the font's, as the papers print them: a
    st.textDecoration = "underline";                     //  browser's own guess otherwise; not sqa-code's, which has none)
    if (run.font !== "code") st.textUnderlinePosition = st.textDecorationThickness = "from-font";
  }
  if (run.color) st.color = run.color;
  if (spacing) st.wordSpacing = `${spacing / sx}px`;     // (a justified line's spacing, as the model sets it: unscaled)
  const tr = tracking(run, style);
  if (tr) st.letterSpacing = `${tr}em`;                  // (its tracking, its own or its paragraph's)
  return el;
}

function formula(run, x, baseline, sz) {
  const m = mathsBox(run, sz), ph = !m || !m.svg ? run._ph || m || mathsStandIn(run, sz) : null, dy = run.dy ?? 0;
  const el = document.createElement("span");
  el.className = "maths";
  const said = speech?.formula(run.tex);
  if (said) { el.setAttribute("role", "img"); el.setAttribute("aria-label", said); }   // (said as words)
  el.dataset.h = String(m && m.svg ? m.h - dy : ph.h);  // (its height over its line's baseline: the comparison's)
  if (ph) {                                              // not typeset: its printed box (or a stand-in), marked
    Object.assign(el.style, { position: "absolute", left: `${x}px`, top: `${baseline - ph.h}px`,
                              width: `${ph.w}px`, height: `${ph.h + ph.d}px` });
    el.classList.add("missing");
    return el;
  }
  el.innerHTML = m.svg;
  const svg = el.firstElementChild;
  svg.setAttribute("width", `${m.w}px`);
  svg.setAttribute("height", `${m.h + m.d}px`);
  svg.style.verticalAlign = "";
  svg.style.display = "block";
  svg.style.overflow = "visible";                      // glyphs reach a little past the box MathJax reports
  Object.assign(el.style, { position: "absolute", left: `${x}px`, top: `${baseline - m.h + dy}px`, width: `${m.w}px`,
                            height: `${m.h + m.d}px` });
  return el;
}

function renderText(obj, style) {
  const box = document.createElement("div");
  box.className = "text";
  Object.assign(box.style, { position: "absolute", left: `${obj.x}px`, top: `${obj.y}px`, width: `${obj.w}px` });
  if (obj.rot) Object.assign(box.style, { transform: `rotate(${obj.rot}deg)`, transformOrigin: "0 0" });
  const st = { ...style, ...(obj.size ? { size: obj.size } : {}) };
  for (const line of place(obj, style)) {
    const lst = paraStyle(st, line);                    // (its paragraph's tracking and kerning)
    for (const p of line.runs) {
      if ("tex" in p.run) box.appendChild(formula(p.run, p.x, line.baseline, size(p.run, st)));
      else box.appendChild(runSpan(p.run, p.x, line.baseline, size(p.run, st), lst, p.spacing)).style.direction = p.rtl ? "rtl" : "";
    }
  }
  return box;
}

function renderSlot(obj, style) {
  const el = document.createElement("div");
  el.className = `slot slot-${obj.k}`;
  Object.assign(el.style, { position: "absolute", left: `${obj.x}px`, top: `${obj.y}px` });
  if (obj._fill) {
    const run = obj._fill;
    el.appendChild(runSpan(run, 0, first([run], style), size(run, style), style, 0));
  }
  return el;
}

// rules (segments [x0, y0, x1, y1] in a w x h frame) as one stroked path, at their own weight where they are: a box
// this thin is snapped to whole pixels by the browser (a 0.5 pt rule drawn 1 px thick, heavier or lighter by where
// it falls on the pixel grid). A "square" cap carries each end on by half the weight (where a table's rules meet).
function renderRules(segments, weight, w, h, cap = "butt") {
  const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  svg.setAttribute("class", "rules");
  svg.setAttribute("width", w);
  svg.setAttribute("height", h);
  Object.assign(svg.style, { position: "absolute", left: "0", top: "0", overflow: "visible" });
  const path = document.createElementNS(svg.namespaceURI, "path");
  path.setAttribute("d", segments.map(([x0, y0, x1, y1]) => `M${x0} ${y0}L${x1} ${y1}`).join(""));
  for (const [k, v] of Object.entries({ fill: "none", stroke: "#000", "stroke-width": weight, "stroke-linecap": cap }))
    path.setAttribute(k, v);
  svg.appendChild(path);
  return svg;
}

// a table: its rules (exactly the segments drawn, each run at its own width where it has one, the thin under the thick:
// a 2 pt border round the cells to fill) and its cells, each cell's children placed in the cell
function renderTable(obj, style, opts) {
  const el = document.createElement("div");
  el.className = "table";
  const cx = [0], cy = [0];
  for (const w of obj.cols) cx.push(cx[cx.length - 1] + w);
  for (const h of obj.rows) cy.push(cy[cy.length - 1] + h);
  const w = cx[cx.length - 1], h = cy[cy.length - 1];
  Object.assign(el.style, { position: "absolute", left: `${obj.x}px`, top: `${obj.y}px`, width: `${w}px`, height: `${h}px` });
  const rules = obj.rules || { h: cy.map((_, e) => [e, 0, obj.cols.length]), v: cx.map((_, e) => [e, 0, obj.rows.length]) };
  const byWidth = new Map(), stroke = obj.stroke || 0.5;
  const add = (wt, seg) => (byWidth.get(wt) ?? byWidth.set(wt, []).get(wt)).push(seg);
  for (const [e, c0, c1, wt] of rules.h) add(wt ?? stroke, [cx[c0], cy[e], cx[c1], cy[e]]);
  for (const [e, r0, r1, wt] of rules.v) add(wt ?? stroke, [cx[e], cy[r0], cx[e], cy[r1]]);
  for (const wt of [...byWidth.keys()].sort((a, b) => a - b)) el.appendChild(renderRules(byWidth.get(wt), wt, w, h, "square"));
  for (const cell of obj.cells) {
    const box = document.createElement("div");
    box.className = "cell";
    Object.assign(box.style, { position: "absolute", left: `${cx[cell.c]}px`, top: `${cy[cell.r]}px` });
    for (const child of cell.children || []) box.appendChild(renderObject(child, style, opts));
    el.appendChild(box);
  }
  return el;
}

// a shape (docs/format.md): a line from (x, y) to (x + w, y + h), `stroke` thick (pt), its `color`, dashed where
// `dash`; a rect filled with `fill` (a header's shading), under the text
const BAND = 2;                     // pt: a line this thick or more is a band of shading (an old scheme header's grey title band)

function renderShape(obj) {
  if (obj.k === "rect") {
    const el = document.createElement("div");
    el.className = "shape";
    Object.assign(el.style, { position: "absolute", left: `${obj.x}px`, top: `${obj.y}px`, width: `${obj.w}px`,
                              height: `${obj.h}px`, background: obj.fill || "transparent" });
    return el;
  }
  if (obj.k !== "line") return null;
  const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  svg.setAttribute("class", (obj.stroke || 0.5) >= BAND ? "shape" : "rules");   // (a line as thick as a band is shading:
                                                                                  //  under the text, as a filled shape)
  Object.assign(svg.style, { position: "absolute", left: "0", top: "0", width: "1px", height: "1px", overflow: "visible" });
  const line = document.createElementNS(svg.namespaceURI, "path");
  line.setAttribute("d", `M${obj.x} ${obj.y}L${obj.x + (obj.w || 0)} ${obj.y + (obj.h || 0)}`);
  for (const [k, v] of Object.entries({ fill: "none", stroke: obj.color || "#000", "stroke-width": obj.stroke || 0.5,
                                         "stroke-linecap": obj.cap || "square", ...(obj.dash ? { "stroke-dasharray": "3 2" } : {}) }))
    line.setAttribute(k, v);
  svg.appendChild(line);
  return svg;
}

// a group (a figure, an option): its children placed in it
// a turned picture or group turns about its centre (a turned text about its corner: renderText)
function turnAboutCentre(el, obj) {
  if (obj.rot) Object.assign(el.style, { transform: `rotate(${obj.rot}deg)`, transformOrigin: "50% 50%" });
}

function renderGroup(obj, style, opts) {
  const el = document.createElement("div");
  el.className = `group ${obj.role || ""}`;
  Object.assign(el.style, { position: "absolute", left: `${obj.x}px`, top: `${obj.y}px`, width: `${obj.w}px`, height: `${obj.h}px` });
  turnAboutCentre(el, obj);
  const said = obj.role === "figure" && speech?.figure(obj);
  if (said) { el.setAttribute("role", "img"); el.setAttribute("aria-label", said); }   // (a figure named, with the words printed in it)
  for (const child of obj.children || []) el.appendChild(renderObject(child, style, opts));
  return el;
}

// a drawing from the paper (SVG) or a picture, from the course's data (opts.base)
function renderImg(obj, opts) {
  const el = document.createElement("img");
  el.className = "img";
  el.src = (opts.base || "") + obj.src;
  el.alt = obj.alt || "";                                // (an original's picture: the converted frame's words, ui.js printed)
  Object.assign(el.style, { position: "absolute", left: `${obj.x}px`, top: `${obj.y}px`, width: `${obj.w}px`, height: `${obj.h}px`,
                            zIndex: "0" });
  turnAboutCentre(el, obj);
  return el;
}

function renderObject(obj, style, opts) {
  const el = obj.t === "text" ? renderText(obj, style) : obj.t === "img" ? renderImg(obj, opts)
    : obj.t === "group" ? renderGroup(obj, style, opts) : obj.t === "table" ? renderTable(obj, style, opts)
    : obj.t === "shape" ? renderShape(obj) : obj.t === "slot" && opts.fill ? renderSlot(obj, style) : null;
  if (!el) return document.createComment(obj.t);
  if (obj.id) el.dataset.id = obj.id;                   // (what the review page outlines and the editor picks)
  return el;
}

// The answer space inside a piece, ruled or boxed as the paper prints it (docs/format.md, "A piece": its `spaces`; the
// builder draws its own, in slices)
function renderSpace(s) {
  const el = document.createElement("div");
  el.className = "aspace";
  Object.assign(el.style, { position: "absolute", left: "0", top: `${s.y}px`, width: "0", height: `${s.h}px` });
  const mark = (top, height) => {
    const m = document.createElement("div");
    Object.assign(m.style, { position: "absolute", left: `${s.x0}px`, width: `${s.x1 - s.x0}px`, top: `${top}px`, boxSizing: "border-box",
                             ...(height == null ? { borderTop: "0.5px solid currentColor" } : { height: `${height}px`, border: "0.5px solid currentColor" }) });
    el.appendChild(m);
  };
  if (s.k === "box" && s.h - s.top - s.pad > 4) mark(s.top, s.h - s.top - s.pad);
  if (s.k === "lines") for (let y = s.first; y <= s.h - 1; y += s.pitch) mark(y);
  if (s.k === "grid") {
    const cellW = (s.x1 - s.x0) / s.cols;
    for (let y = s.first; y + s.rowH <= s.h + 0.5; y += s.pitch) {
      for (let c = 0; c < s.cols; c++) {
        const m = document.createElement("div");
        Object.assign(m.style, { position: "absolute", left: `${s.x0 + c * cellW}px`, width: `${cellW + (c ? 0.5 : 0)}px`, top: `${y}px`, height: `${s.rowH}px`,
                                 boxSizing: "border-box", border: "0.5px solid currentColor", ...(c ? { borderLeft: "none" } : {}) });
        el.appendChild(m);
      }
    }
  }
  return el;
}

// A piece drawn from its frame's left edge: x0 (0 or less) where something is printed left of the number edge (x = 0:
// a figure's labels in the margin, a two-digit number); its objects go in `el.frame`, a layer whose origin is x = 0.
// el.frameHeight: how tall it is drawn (frameHeight)
export function renderPiece(piece, style, opts = {}) {
  const el = document.createElement("div");
  el.className = "piece";
  const x0 = Math.min(0, piece.x0 || 0);
  el.frameHeight = frameHeight(piece, style);
  Object.assign(el.style, { position: "relative", width: `${piece.w - x0}px`, height: `${el.frameHeight}px` });
  el.frame = el;
  if (x0) {
    el.frame = document.createElement("div");        // (no z-index: no layer of its own, as a group)
    Object.assign(el.frame.style, { position: "absolute", left: `${-x0}px`, top: "0" });
    el.appendChild(el.frame);
  }
  for (const obj of piece.objects) el.frame.appendChild(renderObject(obj, style, opts));
  for (const s of piece.spaces || []) if (s.k === "lines" || s.k === "box" || s.k === "grid") el.frame.appendChild(renderSpace(s));
  // drawings under everything else (the papers print text over a figure's white shapes): text, slots and rules a layer
  // up; groups, tables and cells get no z-index, so they make no layer of their own and their contents share this one
  for (const child of el.querySelectorAll(".text, .slot, .rules")) child.style.zIndex = "1";
  return el;
}
