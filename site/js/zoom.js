// ---------- zooming a question or a sheet's page in place (the maintainer, 2026-10-28: tried beside a window, kept alone) ----------
// A pinch, Ctrl and the wheel or a trackpad's pinch over a question or a page zooms it inside its own box, the page
// staying still; zoomed, it is dragged about, its zoom in its corner with Back to its size, and a double click or tap
// zooms in or back. The content keeps its own transform (the sheet's size: scaleBox) and is moved by its CSS translate
// and scale, which act outside it about its transform-origin: nothing is drawn again, and questions, drawn as text and
// vector figures, stay sharp. A zoom goes with a redraw.
const ZM_ITEM = ".desk > .sheet, .sp-page";               // (Browse's and Practice's questions and schemes, every sheet's pages)
const zmBtns = () => `<button class="zm-reset" data-zm="reset" hidden title="Back to its size"></button>`;

// An item's view: its box, the content moved in it (its first child), the zoom k (1 to 6) and the shift t (px) about c,
// the content's transform-origin in the box
function zmPlace(box) {
  const v = box._zm ||= { box, content: box.firstElementChild, k: 1, t: [0, 0] };
  const [ox, oy] = getComputedStyle(v.content).transformOrigin.split(" ").map(parseFloat);
  v.c = [v.content.offsetLeft + ox, v.content.offsetTop + oy];
  return v;
}
const zmClamp = k => Math.min(6, Math.max(1, k));
function zmWrite(v) {                                      // the shift held so the content covers the box
  const size = [v.box.clientWidth, v.box.clientHeight];
  v.k = zmClamp(v.k);
  v.t = [0, 1].map(i => { const S = size[i], c = v.c[i]; return Math.min(-c * (1 - v.k), Math.max(S - c - v.k * (S - c), v.t[i])); });
  const on = v.k > 1.001;
  Object.assign(v.content.style, { translate: on ? `${v.t[0]}px ${v.t[1]}px` : "", scale: on ? String(v.k) : "" });
  v.box.classList.toggle("zm-on", on);
  const r = $(":scope > .zm-reset", v.box);
  if (r) { r.hidden = !on; r.innerHTML = `${Math.round(v.k * 100)}%${icon("reset")}`; }
}
function zmAt(v, [fx, fy], k) {                            // zoomed to k about a point of the box, which stays where it is
  k = zmClamp(k);
  const r = k / v.k;
  v.t = [fx - v.c[0] - r * (fx - v.c[0] - v.t[0]), fy - v.c[1] - r * (fy - v.c[1] - v.t[1])];
  v.k = k;
  zmWrite(v);
}
const zmPoint = (v, ev) => { const r = v.box.getBoundingClientRect(); return [ev.clientX - r.left - v.box.clientLeft, ev.clientY - r.top - v.box.clientTop]; };
const zmViewAt = target => { const box = target.closest?.(ZM_ITEM); return box && zmPlace(box); };
document.addEventListener("click", ev => {
  if (zmMoved) { zmMoved = false; ev.preventDefault(); ev.stopPropagation(); return; }   // (the end of a drag, not a click)
  const t = ev.target.closest('[data-zm="reset"]');
  if (t) { const v = zmPlace(t.parentElement); v.k = 1; zmWrite(v); }
}, true);

// ---------- gestures: pointers (a touch's pinch and drag, a mouse's drag), the wheel, Safari's gesture events ----------
// A gesture keeps where it started (the zoom, the shift, the pointers' middle and spread) and works from there; with
// another finger down or up it starts again from where things are. At its size a one-finger touch is the page's (it
// scrolls) and a mouse selects words; zoomed (touch-action: none) either drags.
let zmG = null, zmMoved = false;
const zmMid = ps => { const p = [...ps.values()]; return p.length > 1 ? [(p[0][0] + p[1][0]) / 2, (p[0][1] + p[1][1]) / 2] : p[0]; };
const zmSpread = ps => { const p = [...ps.values()]; return p.length > 1 ? Math.hypot(p[0][0] - p[1][0], p[0][1] - p[1][1]) : 0; };
function zmBase(g) { Object.assign(g, { k0: g.v.k, t0: [...g.v.t], m0: zmMid(g.ps), d0: zmSpread(g.ps) }); }
document.addEventListener("pointerdown", ev => {
  if (ev.button > 0 || ev.target.closest("button, a, input, select, textarea, label, [contenteditable]")) return;
  const v = zmG?.v.box.contains(ev.target) ? zmG.v : zmViewAt(ev.target);
  if (!v) return;
  const drags = v.k > 1.001;
  if (ev.pointerType === "mouse" && !drags) return;        // (words to select)
  if (!zmG || zmG.v !== v) zmG = { v, ps: new Map(), moved: false };
  zmG.ps.set(ev.pointerId, zmPoint(v, ev));
  if (drags || zmG.ps.size > 1) { v.box.setPointerCapture?.(ev.pointerId); if (ev.pointerType === "mouse") ev.preventDefault(); }
  zmBase(zmG);
});
document.addEventListener("pointermove", ev => {
  const g = zmG;
  if (!g?.ps.has(ev.pointerId)) return;
  g.ps.set(ev.pointerId, zmPoint(g.v, ev));
  const v = g.v, m = zmMid(g.ps);
  if (Math.hypot(m[0] - g.m0[0], m[1] - g.m0[1]) > 4 || g.ps.size > 1) g.moved = true;
  if (g.ps.size > 1) {                                     // a pinch: the point under the fingers' middle stays under it
    const k = zmClamp(g.k0 * zmSpread(g.ps) / g.d0), r = k / g.k0;
    v.t = [0, 1].map(i => m[i] - v.c[i] - r * (g.m0[i] - v.c[i] - g.t0[i]));
    v.k = k;
    zmWrite(v);
  } else if (v.k > 1.001) { v.t = [g.t0[0] + m[0] - g.m0[0], g.t0[1] + m[1] - g.m0[1]]; zmWrite(v); }
});
function zmUp(ev) {
  const g = zmG;
  if (!g?.ps.delete(ev.pointerId)) return;
  if (g.ps.size) return zmBase(g);
  if (g.moved && ev.type === "pointerup") zmMoved = true, setTimeout(() => { zmMoved = false; });   // (its click, if one comes, swallowed)
  zmG = null;
}
document.addEventListener("pointerup", zmUp);
document.addEventListener("pointercancel", zmUp);
document.addEventListener("wheel", ev => {                 // Ctrl and the wheel, and a trackpad's pinch (the browser's Ctrl)
  const v = ev.ctrlKey && zmViewAt(ev.target);
  if (!v) return;
  ev.preventDefault();
  zmAt(v, zmPoint(v, ev), v.k * Math.exp(-ev.deltaY * (ev.deltaMode === 1 ? 16 : ev.deltaMode === 2 ? 400 : 1) * 0.0025));
}, { passive: false });
let zmSafari = null;                                       // Safari's pinch (a Mac's trackpad; on a touch screen the pointers do it)
document.addEventListener("gesturestart", ev => {
  const v = zmViewAt(ev.target);
  if (!v) return;
  ev.preventDefault();                                     // (not the page's zoom)
  zmSafari = zmG?.ps.size > 1 ? null : { v, k0: v.k };
});
document.addEventListener("gesturechange", ev => {
  if (!zmViewAt(ev.target)) return;
  ev.preventDefault();
  if (zmSafari) zmAt(zmSafari.v, zmPoint(zmSafari.v, ev), zmSafari.k0 * ev.scale);
});
document.addEventListener("gestureend", () => { zmSafari = null; });
document.addEventListener("dblclick", ev => {               // in, about the point; zoomed, back to its size
  if (ev.target.closest("button, a, input")) return;
  const v = zmViewAt(ev.target);
  if (!v) return;
  getSelection()?.removeAllRanges();
  if (v.k > 1.001) { v.k = 1; zmWrite(v); } else zmAt(v, zmPoint(v, ev), 2.5);
});
