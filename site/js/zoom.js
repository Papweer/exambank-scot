// ---------- zooming a question or a sheet's page, in place or in a window (the maintainer, 2026-10-28: both, to try) ----------
// In place: a pinch, Ctrl and the wheel or a trackpad's pinch over a question or a page zooms it inside its own box,
// the page staying still; zoomed, it is dragged about, and a double click or tap zooms in or back. Its corner button
// opens it in a window over everything, a copy at the screen's size, zoomed and dragged the same way (the wheel moves
// it), with − + and Fit (the keys − + 0, the arrows; Esc closes). Zoomed content keeps its own transform (the sheet's
// size: scaleBox) and is moved by its CSS translate and scale, which act outside it about its transform-origin: nothing
// is drawn again, and questions, drawn as text and vector figures, stay sharp. A zoom in place goes with a redraw.
const ZM_ITEM = ".desk > .sheet, .sp-page";               // (Browse's and Practice's questions and schemes, every sheet's pages)
const zmBtns = what => `<button class="zm-reset" data-zm="reset" hidden title="Back to its size"></button>`
  + `<button class="zm-btn" data-zm="open" title="Zoom" aria-label="Zoom in on this ${what}">${icon("zoomin")}</button>`;

// A view: a box, the content moved in it, the zoom k and the shift t (px) about c, the content's transform-origin in the
// box; ext the content's extent unzoomed ([x, y, w, h], in the box). In place the content is the box's first child, its
// extent the box's own, k at least 1; in the window a copy, k from what fits to six times as much.
function zmPlace(box) {
  const v = box._zm ||= { box, content: box.firstElementChild, k: 1, t: [0, 0], min: 1, max: 6, place: true };
  const [ox, oy] = getComputedStyle(v.content).transformOrigin.split(" ").map(parseFloat);
  v.c = [v.content.offsetLeft + ox, v.content.offsetTop + oy];
  v.ext = [0, 0, box.clientWidth, box.clientHeight];
  return v;
}
const zmClamp = (v, k) => Math.min(v.max, Math.max(v.min, k));
function zmWrite(v) {                                      // the shift held so the content covers the box (or, smaller, is centred in it)
  const size = [v.box.clientWidth, v.box.clientHeight];
  v.k = zmClamp(v, v.k);
  v.t = [0, 1].map(i => {
    const S = size[i], c = v.c[i], a = v.ext[i], n = v.ext[i + 2], k = v.k;
    return k * n <= S ? S / 2 - c - k * (a + n / 2 - c) : Math.min(-c - k * (a - c), Math.max(S - c - k * (a + n - c), v.t[i]));
  });
  const on = !v.place || v.k > 1.001;
  Object.assign(v.content.style, { translate: on ? `${v.t[0]}px ${v.t[1]}px` : "", scale: on ? String(v.k) : "" });
  if (v.place) {
    v.box.classList.toggle("zm-on", on);
    const r = $(":scope > .zm-reset", v.box);
    if (r) { r.hidden = !on; r.innerHTML = `${Math.round(v.k * 100)}%${icon("reset")}`; }
  } else $(".zm-pct", ZM.layer).textContent = `${Math.round(v.k / v.fit * 100)}%`;
}
function zmAt(v, [fx, fy], k) {                            // zoomed to k about a point of the box, which stays where it is
  k = zmClamp(v, k);
  const r = k / v.k;
  v.t = [fx - v.c[0] - r * (fx - v.c[0] - v.t[0]), fy - v.c[1] - r * (fy - v.c[1] - v.t[1])];
  v.k = k;
  zmWrite(v);
}
const zmPoint = (v, ev) => { const r = v.box.getBoundingClientRect(); return [ev.clientX - r.left - v.box.clientLeft, ev.clientY - r.top - v.box.clientTop]; };
function zmViewAt(target) {                                // the view a pointer is over: the window's, or an item's in place
  const view = target.closest?.(".zm-view");
  if (view) return ZM.v;
  const box = target.closest?.(ZM_ITEM);
  return box && !box.closest(".zm-view") ? zmPlace(box) : null;
}

// ---------- the window ----------
const ZM = { layer: null, v: null, from: null };
function zmOpen(item, from) {
  zmClose();
  const copy = item.cloneNode(true), w = item.offsetWidth, h = item.offsetHeight;
  for (const b of copy.querySelectorAll(":scope > .zm-btn, :scope > .zm-reset")) b.remove();
  copy.classList.remove("zm-on");
  Object.assign(copy.firstElementChild.style, { translate: "", scale: "" });   // (a copy as drawn, not as zoomed in place)
  Object.assign(copy.style, { position: "absolute", left: "0", top: "0", width: `${w}px`, height: `${h}px`, maxWidth: "none", margin: "0", transformOrigin: "0 0", touchAction: "none" });
  ZM.layer = html(`<div class="zm-layer" role="dialog" aria-modal="true" aria-label="Zoom">
    <div class="zm-bar">${iconbtn("zoomout", "Zoom out (−)", 'data-zm="out"')}<span class="zm-pct"></span>${iconbtn("zoomin", "Zoom in (+)", 'data-zm="in"')}
      <button class="btn sm ghost" data-zm="fit" title="Fit it to the screen (0)">Fit</button><span class="grow"></span>
      <span class="zm-hint dim">Pinch, Ctrl and the wheel, or − + to zoom; drag to move</span>${iconbtn("x", "Close (Esc)", 'data-zm="close"')}</div>
    <div class="zm-view" tabindex="0"></div></div>`).firstChild;
  const view = $(".zm-view", ZM.layer);
  view.appendChild(copy);
  document.body.appendChild(ZM.layer);
  ZM.v = { box: view, content: copy, k: 1, t: [0, 0], c: [0, 0], ext: [0, 0, w, h], place: false };
  ZM.from = from;
  zmFit();
  view.focus({ preventScroll: true });
}
function zmFit() {
  const v = ZM.v, fit = Math.min((v.box.clientWidth - 32) / v.ext[2], (v.box.clientHeight - 32) / v.ext[3]);
  Object.assign(v, { fit, min: fit, max: Math.max(fit, 1) * 6, k: fit, t: [0, 0] });
  zmWrite(v);
}
function zmClose() {
  if (!ZM.layer) return;
  ZM.layer.remove();
  ZM.layer = ZM.v = null;
  ZM.from?.focus({ preventScroll: true });
  ZM.from = null;
}
const zmMiddle = v => [v.box.clientWidth / 2, v.box.clientHeight / 2];
document.addEventListener("click", ev => {
  if (zmMoved) { zmMoved = false; ev.preventDefault(); ev.stopPropagation(); return; }   // (the end of a drag, not a click)
  const t = ev.target.closest("[data-zm]");
  if (!t) return;
  const v = ZM.v, act = t.dataset.zm;
  if (act === "open") return zmOpen(t.closest(ZM_ITEM), t);
  if (act === "reset") { const p = zmPlace(t.parentElement); p.k = 1; return zmWrite(p); }
  if (act === "close") return zmClose();
  if (act === "fit") return zmFit();
  if (act === "in" || act === "out") zmAt(v, zmMiddle(v), v.k * (act === "in" ? 1.25 : 0.8));
}, true);
addEventListener("keydown", ev => {                        // (before the page's own: Esc closes the window, not what is under it)
  if (!ZM.layer || ev.ctrlKey || ev.metaKey || ev.altKey) return;
  const v = ZM.v, k = ev.key, pan = { ArrowLeft: [60, 0], ArrowRight: [-60, 0], ArrowUp: [0, 60], ArrowDown: [0, -60] }[k];
  if (k === "Escape") zmClose();
  else if (k === "+" || k === "=") zmAt(v, zmMiddle(v), v.k * 1.25);
  else if (k === "-" || k === "_") zmAt(v, zmMiddle(v), v.k * 0.8);
  else if (k === "0") zmFit();
  else if (pan) { v.t = [v.t[0] + pan[0], v.t[1] + pan[1]]; zmWrite(v); }
  else return;
  ev.preventDefault();
  ev.stopImmediatePropagation();
}, true);
addEventListener("resize", () => { if (ZM.v) ZM.v.k <= ZM.v.fit * 1.001 ? zmFit() : zmWrite(ZM.v); });

// ---------- gestures: pointers (a touch's pinch and drag, a mouse's drag), the wheel, Safari's gesture events ----------
// A gesture keeps where it started (the zoom, the shift, the pointers' middle and spread) and works from there; with
// another finger down or up it starts again from where things are. In place a one-finger touch at its size is the
// page's (it scrolls), and a mouse at its size selects words; zoomed (touch-action: none) either drags.
let zmG = null, zmMoved = false;
const zmMid = ps => { const p = [...ps.values()]; return p.length > 1 ? [(p[0][0] + p[1][0]) / 2, (p[0][1] + p[1][1]) / 2] : p[0]; };
const zmSpread = ps => { const p = [...ps.values()]; return p.length > 1 ? Math.hypot(p[0][0] - p[1][0], p[0][1] - p[1][1]) : 0; };
function zmBase(g) { Object.assign(g, { k0: g.v.k, t0: [...g.v.t], m0: zmMid(g.ps), d0: zmSpread(g.ps) }); }
document.addEventListener("pointerdown", ev => {
  if (ev.button > 0 || ev.target.closest("button, a, input, select, textarea, label, [contenteditable]")) return;
  const v = zmG?.v.box.contains(ev.target) ? zmG.v : zmViewAt(ev.target);
  if (!v) return;
  const drags = !v.place || v.k > 1.001;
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
    const k = zmClamp(v, g.k0 * zmSpread(g.ps) / g.d0), r = k / g.k0;
    v.t = [0, 1].map(i => m[i] - v.c[i] - r * (g.m0[i] - v.c[i] - g.t0[i]));
    v.k = k;
    zmWrite(v);
  } else if (!v.place || v.k > 1.001) { v.t = [g.t0[0] + m[0] - g.m0[0], g.t0[1] + m[1] - g.m0[1]]; zmWrite(v); }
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
document.addEventListener("wheel", ev => {                 // Ctrl and the wheel, and a trackpad's pinch (the browser's Ctrl), zoom;
  const v = zmViewAt(ev.target);                           //  in the window the wheel alone moves it
  if (!v || (v.place && !ev.ctrlKey)) return;
  ev.preventDefault();
  const step = ev.deltaMode === 1 ? 16 : ev.deltaMode === 2 ? 400 : 1;
  if (ev.ctrlKey) zmAt(v, zmPoint(v, ev), v.k * Math.exp(-ev.deltaY * step * 0.0025));
  else { v.t = [v.t[0] - ev.deltaX * step, v.t[1] - ev.deltaY * step]; zmWrite(v); }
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
document.addEventListener("dblclick", ev => {               // in, about the point; zoomed, back to its size (in the window: to fit)
  if (ev.target.closest("button, a, input")) return;
  const v = zmViewAt(ev.target);
  if (!v) return;
  getSelection()?.removeAllRanges();
  if (v.place) v.k > 1.001 ? (v.k = 1, zmWrite(v)) : zmAt(v, zmPoint(v, ev), 2.5);
  else v.k > v.fit * 1.05 ? zmFit() : zmAt(v, zmPoint(v, ev), v.fit * 2.5);
});
