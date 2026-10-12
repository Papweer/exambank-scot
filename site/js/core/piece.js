// A piece drawn from its objects: every run absolutely placed at the layout model's position (layout.js), so the
// browser never wraps or shapes across runs and the converter can predict every line. 1 CSS px = 1 pt; scale the
// container (or the device pixel ratio) to zoom.
//   renderPiece(piece, style, opts) -> HTMLElement   (opts.fill: draw slots with their `_fill` text; development)
// Milestone 3 draws text, formula placeholders and slots; maths, figures and tables come with milestones 4-6.
import { getMetrics, face } from "./fontmetrics.js";
import { place, size, first, scriptShift } from "./layout.js";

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
  const key = `${face(run)}|${sz}`;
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

export function renderText(obj, style) {
  const box = document.createElement("div");
  box.className = "text";
  Object.assign(box.style, { position: "absolute", left: `${obj.x}px`, top: `${obj.y}px`, width: `${obj.w}px` });
  if (obj.rot) Object.assign(box.style, { transform: `rotate(${obj.rot}deg)`, transformOrigin: "0 0" });
  const st = { ...style, ...(obj.size ? { size: obj.size } : {}) };
  for (const line of place(obj, style)) {
    for (const p of line.runs) {
      if (p.run.ph) box.appendChild(placeholder(p.run.ph, p.x, line.baseline));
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

export function renderPiece(piece, style, opts = {}) {
  const el = document.createElement("div");
  el.className = "piece";
  Object.assign(el.style, { position: "relative", width: `${piece.w}px`, height: `${piece.h}px` });
  for (const obj of piece.objects) {
    if (obj.t === "text") el.appendChild(renderText(obj, style));
    else if (obj.t === "slot" && opts.fill) el.appendChild(renderSlot(obj, style));
  }
  return el;
}
