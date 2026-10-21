// A piece drawn from its objects: every run absolutely placed at the layout model's position (layout.js), so the
// browser never wraps or shapes across runs and the converter can predict every line. 1 CSS px = 1 pt; scale the
// container by a transform to zoom (never CSS zoom: WebKit holds zoomed text at its minimum size, 9 px).
//   renderPiece(piece, style, opts) -> HTMLElement   (opts.fill: draw slots with their `_fill` text, as printed)
//   frameHeight(frame, style)        how tall a piece (or a marking row's body) is drawn: its h, or its lowest object
//   closeSpaces(piece)               the piece with the answer spaces inside it closed up (every page but the builder)
// Draws text, formulas (from the maths cache, maths.js), tables, groups (figures, options), drawings and slots, and
// the ruled or boxed answer space inside a piece.
import { getMetrics, face, family } from "./fontmetrics.js";
import { place, size, first, scriptShift, lineSize } from "./layout.js";
import { mathsBox } from "./maths.js";

// How far below a run's top the browser puts its baseline. Browsers round the font's ascent and descent to whole
// pixels and snap the baseline, so it is measured (once per face and size) rather than taken from the metrics.
const baselineCache = new Map();
function setFace(st, run) {
  st.fontFamily = family(run);
  if (run.b) st.fontWeight = "bold";
  if (run.i) st.fontStyle = "italic";
}
export function baselineOffset(run, sz, lineHeight) {
  run = { b: run.b, i: run.i };                            // (measured in sqa-font, loaded before anything is drawn:
                                                           // sqa-code has its vertical metrics, and loads when used)
  const key = `${face(run)}|${sz}|${lineHeight}`;           // (a scheme's line height differs from its paper's)
  if (!baselineCache.has(key)) {
    const probe = document.createElement("span");
    Object.assign(probe.style, { position: "absolute", left: "0", top: "0", visibility: "hidden", whiteSpace: "pre",
                                 fontSize: `${sz}px`, lineHeight: String(lineHeight), textRendering: "geometricPrecision" });
                                                         // (as its runs are drawn: Chromium places the baseline
                                                         // otherwise, a point off at 11 pt)
    setFace(probe.style, run);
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
  st.left = `${x}px`;
  st.top = `${baseline + shift - baselineOffset(run, sz, a + d)}px`;
  st.fontSize = `${sz}px`;
  st.lineHeight = String(a + d);
  setFace(st, run);
  st.whiteSpace = "pre";
  st.fontKerning = "normal";
  st.fontVariantLigatures = "none";
  st.textRendering = "geometricPrecision";               // (the font's own advances: Chromium on Linux otherwise rounds
                                                         // each to whole pixels, a line 4.5% wider than layout.js sets it)
  if (run.u) st.textDecoration = "underline";
  if (run.color) st.color = run.color;
  if (spacing) st.wordSpacing = `${spacing}px`;
  if (run.ls) st.letterSpacing = `${run.ls}em`;          // (a line printed condensed: its tracking)
  return el;
}

function formula(run, x, baseline, sz) {
  const m = mathsBox(run, sz);
  const el = document.createElement("span");
  el.className = "maths";
  if (!m || !m.svg) {                                    // not typeset: its printed box, marked
    Object.assign(el.style, { position: "absolute", left: `${x}px`, top: `${baseline - run._ph.h}px`,
                              width: `${run._ph.w}px`, height: `${run._ph.h + run._ph.d}px` });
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
  Object.assign(el.style, { position: "absolute", left: `${x}px`, top: `${baseline - m.h}px`, width: `${m.w}px`,
                            height: `${m.h + m.d}px` });
  return el;
}

export function renderText(obj, style) {
  const box = document.createElement("div");
  box.className = "text";
  Object.assign(box.style, { position: "absolute", left: `${obj.x}px`, top: `${obj.y}px`, width: `${obj.w}px` });
  if (obj.rot) Object.assign(box.style, { transform: `rotate(${obj.rot}deg)`, transformOrigin: "0 0" });
  const st = { ...style, ...(obj.size ? { size: obj.size } : {}) };
  for (const line of place(obj, style)) {
    for (const p of line.runs) {
      if ("tex" in p.run) box.appendChild(formula(p.run, p.x, line.baseline, size(p.run, st)));
      else box.appendChild(runSpan(p.run, p.x, line.baseline, size(p.run, st), st, p.spacing));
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
export function renderRules(segments, weight, w, h, cap = "butt") {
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

// a table: its rules (exactly the segments drawn) and its cells, each cell's children placed in the cell
function renderTable(obj, style, opts) {
  const el = document.createElement("div");
  el.className = "table";
  const cx = [0], cy = [0];
  for (const w of obj.cols) cx.push(cx[cx.length - 1] + w);
  for (const h of obj.rows) cy.push(cy[cy.length - 1] + h);
  const w = cx[cx.length - 1], h = cy[cy.length - 1];
  Object.assign(el.style, { position: "absolute", left: `${obj.x}px`, top: `${obj.y}px`, width: `${w}px`, height: `${h}px` });
  const rules = obj.rules || { h: cy.map((_, e) => [e, 0, obj.cols.length]), v: cx.map((_, e) => [e, 0, obj.rows.length]) };
  el.appendChild(renderRules([...rules.h.map(([e, c0, c1]) => [cx[c0], cy[e], cx[c1], cy[e]]),
                              ...rules.v.map(([e, r0, r1]) => [cx[e], cy[r0], cx[e], cy[r1]])], obj.stroke || 0.5, w, h, "square"));
  for (const cell of obj.cells) {
    const box = document.createElement("div");
    box.className = "cell";
    Object.assign(box.style, { position: "absolute", left: `${cx[cell.c]}px`, top: `${cy[cell.r]}px` });
    for (const child of cell.children || []) box.appendChild(renderObject(child, style, opts));
    el.appendChild(box);
  }
  return el;
}

// a shape (docs/data_format.md): a line from (x, y) to (x + w, y + h), `stroke` thick (pt), its `color`, dashed where
// `dash`; a rect filled with `fill` (a header's shading), under the text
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
  svg.setAttribute("class", "rules");
  Object.assign(svg.style, { position: "absolute", left: "0", top: "0", width: "1px", height: "1px", overflow: "visible" });
  const line = document.createElementNS(svg.namespaceURI, "path");
  line.setAttribute("d", `M${obj.x} ${obj.y}L${obj.x + (obj.w || 0)} ${obj.y + (obj.h || 0)}`);
  for (const [k, v] of Object.entries({ fill: "none", stroke: obj.color || "#000", "stroke-width": obj.stroke || 0.5,
                                         "stroke-linecap": "square", ...(obj.dash ? { "stroke-dasharray": "3 2" } : {}) }))
    line.setAttribute(k, v);
  svg.appendChild(line);
  return svg;
}

// a group (a figure, an option): its children placed in it
function renderGroup(obj, style, opts) {
  const el = document.createElement("div");
  el.className = `group ${obj.role || ""}`;
  Object.assign(el.style, { position: "absolute", left: `${obj.x}px`, top: `${obj.y}px`, width: `${obj.w}px`, height: `${obj.h}px` });
  for (const child of obj.children || []) el.appendChild(renderObject(child, style, opts));
  return el;
}

// a drawing from the paper (SVG) or a picture, from the course's data (opts.base)
function renderImg(obj, opts) {
  const el = document.createElement("img");
  el.className = "img";
  el.src = (opts.base || "") + obj.src;
  el.alt = "";
  Object.assign(el.style, { position: "absolute", left: `${obj.x}px`, top: `${obj.y}px`, width: `${obj.w}px`, height: `${obj.h}px`,
                            zIndex: "0" });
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

// A piece drawn from its frame's left edge: x0 (0 or less) where something is printed left of the number edge (x = 0:
// a figure's labels in the margin, a two-digit number); its objects go in `el.frame`, a layer whose origin is x = 0.
// How tall a frame of objects (a piece, a marking row's body) is drawn: its h, its least height, or as far down as its
// lowest object reaches if that is lower (docs/data_format.md), so a text typed longer stays inside it. A text reaches
// its last line's descent; a turned one counts from its top only. (No question as converted reaches below its h.)
export function frameHeight(frame, style) {
  const d = -getMetrics().Regular.descent / getMetrics().Regular.upem;
  const reach = (list, oy) => list.reduce((y, o) => {
    const top = oy + (o.y || 0);
    if (o.rot) return Math.max(y, top);
    if (o.t === "text") {
      const st = { ...style };
      for (const k of ["size", "lf", "ps"]) if (k in o) st[k] = o[k];
      const last = place(o, style).at(-1);
      return last ? Math.max(y, top + last.baseline + d * lineSize(last.runs.map(p => p.run), st)) : y;
    }
    if (o.t === "group") return Math.max(y, top + (o.h || 0), reach(o.children || [], top));
    if (o.t === "table") return Math.max(y, top + o.rows.reduce((a, b) => a + b, 0));
    if (o.t === "slot") return y;
    return Math.max(y, top + (o.h || 0));
  }, 0);
  return Math.max(frame.h || 0, reach(frame.objects || [], 0));
}

// A piece with the answer spaces inside it closed up, as every page but the paper builder leaves a part's own answer
// space out (docs/data_format.md: a piece's `spaces`): what is under a space moves up to where it starts, its note
// ("Space for working") going with it. The objects in it are those the builder's slices leave out (booklet.js)
export function closeSpaces(piece) {
  const inner = (piece?.spaces || []).slice().sort((a, b) => b.y - a.y);   // (bottom up: each moves what is under it)
  if (!inner.length) return piece;
  let objects = piece.objects, h = piece.h || 0;
  for (const s of inner) {
    const top = s.note ?? s.y, end = s.y + s.h, d = end - top;
    objects = objects.filter(o => (o.y || 0) < top - 0.5 || (o.y || 0) >= end - 0.5)
                     .map(o => (o.y || 0) >= end - 0.5 ? { ...o, y: (o.y || 0) - d } : o);
    h = Math.max(0, h - d);
  }
  return { ...piece, h, objects, spaces: undefined };
}

// The answer space inside a piece, ruled or boxed as the paper prints it (docs/data_format.md: a piece's `spaces`; the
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
  return el;
}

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
  for (const s of piece.spaces || []) if (s.k === "lines" || s.k === "box") el.frame.appendChild(renderSpace(s));
  // drawings under everything else (the papers print text over a figure's white shapes): text, slots and rules a layer
  // up; groups, tables and cells get no z-index, so they make no layer of their own and their contents share this one
  for (const child of el.querySelectorAll(".text, .slot, .rules")) child.style.zIndex = "1";
  return el;
}
