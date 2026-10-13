// A piece drawn from its objects: every run absolutely placed at the layout model's position (layout.js), so the
// browser never wraps or shapes across runs and the converter can predict every line. 1 CSS px = 1 pt; scale the
// container (or the device pixel ratio) to zoom.
//   renderPiece(piece, style, opts) -> HTMLElement   (opts.fill: draw slots with their `_fill` text; development)
// Draws text, formulas (from the maths cache, maths.js), tables, groups (figures, options), drawings and slots.
import { getMetrics, face } from "./fontmetrics.js";
import { place, size, first, scriptShift } from "./layout.js";
import { mathsBox } from "./maths.js";

const FAMILY = "sqa-font";

// How far below a run's top the browser puts its baseline. Browsers round the font's ascent and descent to whole
// pixels and snap the baseline, so it is measured (once per face and size) rather than taken from the metrics.
const baselineCache = new Map();
function setFace(st, run) {
  st.fontFamily = FAMILY;
  if (run.b) st.fontWeight = "bold";
  if (run.i) st.fontStyle = "italic";
}
function baselineOffset(run, sz, lineHeight) {
  const key = `${face(run)}|${sz}|${lineHeight}`;           // (a scheme's line height differs from its paper's)
  if (!baselineCache.has(key)) {
    const probe = document.createElement("span");
    Object.assign(probe.style, { position: "absolute", left: "0", top: "0", visibility: "hidden", whiteSpace: "pre",
                                 fontSize: `${sz}px`, lineHeight: String(lineHeight) });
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
  if (run.u) st.textDecoration = "underline";
  if (run.color) st.color = run.color;
  if (spacing) st.wordSpacing = `${spacing}px`;
  return el;
}

function placeholder(ph, x, baseline) {
  const el = document.createElement("span");
  el.className = "ph";
  Object.assign(el.style, { position: "absolute", left: `${x}px`, top: `${baseline - ph.h}px`, width: `${ph.w}px`,
                            height: `${ph.h + ph.d}px` });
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
      if (p.run.ph) box.appendChild(placeholder(p.run.ph, p.x, line.baseline));
      else if ("tex" in p.run) box.appendChild(formula(p.run, p.x, line.baseline, size(p.run, st)));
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

function rule(x, y, w, h) {
  const el = document.createElement("div");
  el.className = "rule";
  Object.assign(el.style, { position: "absolute", left: `${x}px`, top: `${y}px`, width: `${w}px`, height: `${h}px`,
                            background: "#000" });
  return el;
}

// a table: its rules (exactly the segments drawn) and its cells, each cell's children placed in the cell
function renderTable(obj, style, opts) {
  const el = document.createElement("div");
  el.className = "table";
  const cx = [0], cy = [0];
  for (const w of obj.cols) cx.push(cx[cx.length - 1] + w);
  for (const h of obj.rows) cy.push(cy[cy.length - 1] + h);
  Object.assign(el.style, { position: "absolute", left: `${obj.x}px`, top: `${obj.y}px`, width: `${cx[cx.length - 1]}px`,
                            height: `${cy[cy.length - 1]}px` });
  const s = obj.stroke || 0.5;
  const rules = obj.rules || { h: cy.map((_, e) => [e, 0, obj.cols.length]), v: cx.map((_, e) => [e, 0, obj.rows.length]) };
  for (const [e, c0, c1] of rules.h) el.appendChild(rule(cx[c0] - s / 2, cy[e] - s / 2, cx[c1] - cx[c0] + s, s));
  for (const [e, r0, r1] of rules.v) el.appendChild(rule(cx[e] - s / 2, cy[r0] - s / 2, s, cy[r1] - cy[r0] + s));
  for (const cell of obj.cells) {
    const box = document.createElement("div");
    box.className = "cell";
    Object.assign(box.style, { position: "absolute", left: `${cx[cell.c]}px`, top: `${cy[cell.r]}px` });
    for (const child of cell.children || []) box.appendChild(renderObject(child, style, opts));
    el.appendChild(box);
  }
  return el;
}

// a group (an option, later a figure): its children placed in it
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
  if (obj.t === "text") return renderText(obj, style);
  if (obj.t === "img") return renderImg(obj, opts);
  if (obj.t === "group") return renderGroup(obj, style, opts);
  if (obj.t === "table") return renderTable(obj, style, opts);
  if (obj.t === "slot" && opts.fill) return renderSlot(obj, style);
  return document.createComment(obj.t);
}

export function renderPiece(piece, style, opts = {}) {
  const el = document.createElement("div");
  el.className = "piece";
  Object.assign(el.style, { position: "relative", width: `${piece.w}px`, height: `${piece.h}px` });
  for (const obj of piece.objects) el.appendChild(renderObject(obj, style, opts));
  // drawings under everything else (the papers print text over a figure's white shapes): text, slots and rules a layer
  // up; groups, tables and cells get no z-index, so they make no layer of their own and their contents share this one
  for (const child of el.querySelectorAll(".text, .slot, .rule")) child.style.zIndex = "1";
  return el;
}
