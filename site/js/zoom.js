// Looking closer: a question zooms in place, a sheet as a PDF reader does, and a view of
// questions goes full screen.
// ---------- a question zooms in place (tried beside a window, kept alone) ----------
// A pinch, Ctrl and the wheel or a trackpad's pinch over a question zooms it inside its own box, the page staying
// still; zoomed, it is dragged about, its zoom in its corner with Back to its size, and a double click or tap zooms in
// or back. Once a gesture ends (the page laid out once, not at each step) the box grows with the zoom into the room beside it, to its container's width (Practice's one column, a
// question's page), and a short question's into the room under it in view, to the foot of what scrolls it,
// the point under the pointer or the fingers staying where it is. The
// content keeps its own transform (the sheet's size: scaleBox) and is moved by its CSS translate and scale, which act
// outside it about its transform-origin: nothing is drawn again, and questions, drawn as text and vector figures, stay
// sharp. A zoom goes with a redraw, except Practice's question drawn again as it is answered (zmCarry).
const ZM_ITEM = ".desk > .sheet";                         // (Browse's and Practice's questions and schemes)
const zmBtns = () => `<button class="zm-reset" data-zm="reset" hidden title="Reset zoom"></button>`;

// An item's view: its box, the content moved in it (its first child), the zoom k (1 to 6) and the shift t (px) about c,
// the content's transform-origin in the box. Points are the screen's (the box moves as it widens), the box's own only
// within a step
function zmPlace(box) {
  const v = box._zm ||= { box, content: box.firstElementChild, k: 1, t: [0, 0] };
  const [ox, oy] = getComputedStyle(v.content).transformOrigin.split(" ").map(parseFloat);
  v.c = [v.content.offsetLeft + ox, v.content.offsetTop + oy];
  return v;
}
const zmClamp = k => Math.min(6, Math.max(1, k));
const zmSize = v => {                                      // the content's place and size in the box at its size, unzoomed
  const z = v.content._z || 1;
  return [[v.content.offsetLeft, v.content.offsetTop], [v.content.offsetWidth * z, v.content.offsetHeight * z]];
};
function zmWiden(v) {                                      // the box as large as the zoomed content, to its container's width
  v.k = zmClamp(v.k);                                      // (max-width) and the room under it (zmRoomUnder), never less;
  if (v.live) return;                                      // during a gesture as it was: the page laid out once, at its end
  const on = v.k > 1.001, [, [w, h]] = zmSize(v);
  v.box.style.width = on ? `${Math.ceil(w * v.k)}px` : "";
  v.box.style.height = on ? `${Math.max(h, Math.min(zmRoomUnder(v.box), Math.ceil(h * v.k)))}px` : "";
}
function zmScroller(box) {                                 // what scrolls it: a panel, or the page
  let el = box.parentElement;
  while (el && el !== document.body && !/auto|scroll/.test(getComputedStyle(el).overflowY)) el = el.parentElement;
  return el && el !== document.body ? el : document.scrollingElement;
}
function zmRoomUnder(box) {                                // from its top to the foot of what scrolls it as seen, less its desk's padding
  const el = zmScroller(box);
  const foot = el !== document.scrollingElement && el !== document.documentElement ? el.getBoundingClientRect().top + el.clientTop + el.clientHeight : innerHeight;
  return Math.floor(foot - box.getBoundingClientRect().top - parseFloat(getComputedStyle(box.parentElement).paddingBottom));
}
function zmWrite(v) {                                      // the shift held so the content covers the box
  zmWiden(v);
  const box = [v.box.clientWidth, v.box.clientHeight], [lo, size] = zmSize(v);
  v.t = [0, 1].map(i => { const c = v.c[i]; return Math.min(-c - v.k * (lo[i] - c), Math.max(box[i] - c - v.k * (lo[i] + size[i] - c), v.t[i])); });
  const on = v.k > 1.001;
  Object.assign(v.content.style, { translate: on ? `${v.t[0]}px ${v.t[1]}px` : "", scale: on ? String(v.k) : "" });
  v.box.classList.toggle("zm-on", on);
  const r = $(":scope > .zm-reset", v.box);
  if (r) { r.hidden = !on; r.innerHTML = `${Math.round(v.k * 100)}%${icon("reset")}`; }
}
// Zoomed, a drag and the wheel are one movement (dragged up, the page's scroll could not
// reach its foot): the question moves by d (px) as far as its content goes, and what is left scrolls what holds it
function zmPan(v, d) {
  const t0 = [...v.t];
  v.t = [v.t[0] + d[0], v.t[1] + d[1]];
  zmWrite(v);
  const left = d[1] - (v.t[1] - t0[1]);
  if (Math.abs(left) > 0.5) zmScroller(v.box).scrollTop -= left;
  return [Math.abs(v.t[0] - t0[0]) > 0.5, Math.abs(v.t[1] - t0[1]) > 0.5];   // (whether it moved, each way)
}
const zmInBox = (v, [x, y]) => { const r = v.box.getBoundingClientRect(); return [x - r.left - v.box.clientLeft, y - r.top - v.box.clientTop]; };
const zmUnder = (v, at) => zmInBox(v, at).map((f, i) => v.c[i] + (f - v.c[i] - v.t[i]) / v.k);   // (the content's point there, unzoomed)
function zmTo(v, k, p, at) {                               // zoomed to k, the content's point p at a point of the screen
  v.k = zmClamp(k);
  zmWiden(v);                                              // (the box widened first: where it now is)
  v.t = zmInBox(v, at).map((f, i) => f - v.c[i] - v.k * (p[i] - v.c[i]));
  zmWrite(v);
}
const zmAt = (v, at, k) => zmTo(v, k, zmUnder(v, at), at);   // zoomed to k about a point of the screen, which stays where it is
// A desk's question drawn again (Practice's, its answer boxed once clicked) keeps its zoom and shift, and what scrolls
// it stays put: taken before it is emptied, the returned function puts them on its new drawing
function zmCarry(desk) {
  const old = $(":scope > .sheet", desk)?._zm;
  if (!old || old.k <= 1.001) return () => {};
  const { k, t } = old, el = zmScroller(old.box), top = el.scrollTop;
  return () => {
    const s = $(":scope > .sheet", desk);
    if (!s) return;
    Object.assign(zmPlace(s), { k, t: [...t] });
    zmWrite(s._zm);
    el.scrollTop = top;
  };
}
const zmViewAt = target => { const box = target.closest?.(ZM_ITEM); return box && zmPlace(box); };
document.addEventListener("click", ev => {
  const t = ev.target.closest("[data-zm]");
  if (!t) return;
  const act = t.dataset.zm;
  if (act === "reset") { const v = zmPlace(t.parentElement); v.k = 1; zmWrite(v); }
  else if (act === "docreset") { const doc = $(".sp-doc", t.parentElement), r = doc.getBoundingClientRect(); docAt(doc, [r.left, r.top], 1); }
  else if (act === "full") setFull(!fsOn());
}, true);

// ---------- a sheet zooms as a PDF reader does ----------
// A pinch, Ctrl and the wheel, a trackpad's pinch or a double click over a sheet's pages (sheetPages' .sp-doc) makes
// every page larger together, the doc's width its zoom (1 to 5, a map further: docMax), and its panel scrolls both
// ways through them, the point under the fingers or the pointer staying where it is; a finger alone scrolls as ever.
// Its zoom shows at its panel's top right as Back to its size. Zoomed, a supplementary sheet or a map (.sp-drag) is
// dragged about by the mouse too, as a question is; the course's sheets keep the mouse for
// their words. While a pinch or the wheel goes on, the doc is only stretched (docLive: a transform, its pages drawn
// once and scaled, blurred a moment, as a PDF reader's), and the zoom is made once it rests (docSettle: the width, its
// pages in view drawn sharp, its words fitted), 200 ms after the last step or as the fingers lift.
const docOf = target => target.closest?.(".sp-doc");
function docScroller(doc, axis) {                         // what scrolls it across (its panel) or down (its panel, or the page)
  for (let el = doc.parentElement; el; el = el.parentElement) {
    const o = getComputedStyle(el)[axis === "x" ? "overflowX" : "overflowY"];
    if (/auto|scroll/.test(o) && (axis === "x" || el.scrollHeight > el.clientHeight)) return el;
  }
  return document.scrollingElement;
}
// how far a sheet zooms: five times, or a large picture (a map: 4,600-7,400 px) until one of its pixels is two CSS
// pixels across (past 500%), 17 to 27 times in a column 540 px wide
const docMax = doc => Math.max(5, 2 * (+doc.dataset.px || 0) / (doc.offsetWidth / (doc._k || 1)));
function docSize(doc, k) {                                 // its width its zoom k, and its Back to its size
  doc._k = k;
  doc.style.width = k > 1.001 ? `${k * 100}%` : "";
  doc.classList.toggle("sp-zoomed", k > 1.001);
  docShow(doc, k);
}
const docShow = (doc, k) => {                              // its zoom shown (outside it: sheetPages' frame), Back to its size
  const b = doc.closest(".sp-frame")?.querySelector(":scope > .zm-reset");
  if (b) { b.hidden = k <= 1.001; b.innerHTML = docLabel(k); }
};
const docLabel = k => `${Math.round(k * 100)}%${icon("reset")}`;
function docAt(doc, [cx, cy], k) {                         // to k at once, about a point on the screen
  docSettle(doc);
  k = Math.min(docMax(doc), Math.max(1, k));
  const r = k / (doc._k || 1);
  if (Math.abs(r - 1) < 1e-4) return;
  const box = doc.getBoundingClientRect();
  docSize(doc, k);
  docScroller(doc, "x").scrollLeft += (cx - box.left) * (r - 1);   // (what scrolls it found at its new size)
  docScroller(doc, "y").scrollTop += (cy - box.top) * (r - 1);
}
const docLiveK = doc => (doc._k || 1) * (doc._live?.s || 1);   // (its zoom as shown, stretched or made)
function docLive(doc, [fx, fy], k, [dx, dy] = [0, 0]) {    // stretched to k about a point on the screen, moved by dx, dy
  const kc = doc._k || 1, live = doc._live ||= { s: 1, t: [0, 0] }, r = doc.getBoundingClientRect();
  const s = Math.min(docMax(doc), Math.max(1, k)) / kc;   // (its top left at r's: where it lay, moved by t)
  live.t = [[fx, r.left, dx], [fy, r.top, dy]].map(([f, edge, d], i) => f + d - (edge - live.t[i]) - s * (f - edge) / live.s);
  live.s = s;
  doc.classList.add("sp-live");
  doc.style.transform = `translate(${live.t[0]}px, ${live.t[1]}px) scale(${s})`;
  doc.parentElement.style.minHeight = `${Math.ceil(live.t[1] + s * doc.offsetHeight)}px`;   // (what scrolls it across as tall as the
  docShow(doc, kc * s);                                    //  stretch reaches, not cut under it; its zoom shown as it goes)
  clearTimeout(doc._rest);
  doc._rest = setTimeout(() => docSettle(doc), 200);
}
function docSettle(doc) {                                  // the zoom stretched made: the same view, drawn sharp
  const live = doc._live;
  if (!live) return;
  clearTimeout(doc._rest);
  doc._live = null;
  doc.classList.remove("sp-live");
  doc.style.transform = doc.parentElement.style.minHeight = "";
  if (!doc.isConnected) return;                            // (drawn again meanwhile)
  docSize(doc, (doc._k || 1) * live.s);
  docScroller(doc, "x").scrollLeft -= live.t[0];           // (where it lay moved as it was stretched)
  docScroller(doc, "y").scrollTop -= live.t[1];
}

// ---------- one zoom for every surface: a question, a sheet, the builder's pages, the editor's ----------
// Ctrl and the wheel (a trackpad's pinch), Safari's gesture events (a Mac's trackpad) and two fingers on a touch screen
// zoom what they are over, by the factor since they began (f) about a point of the screen (at: the pointer, or the
// fingers' middle, moving with them). A surface (zoomable) says whether it is under a target (find), and gives
// begin(el, at) -> its gesture, live(g, f, at) -> the factor it took (its zoom held in its range), and end(g): a surface
// only stretched as it goes (a transform, nothing laid out again) makes its zoom then, as a finger lifts, Safari's
// gesture ends, or 200 ms after the wheel's last step. A pinch starts again from where things are as a finger is added
// or lifts; one finger left is the page's (it scrolls), or a zoomed question's or sheet's own drag. While two fingers
// are down the browser's own pan and zoom are held off.
const ZOOMERS = [];
const zoomable = spec => ZOOMERS.push(spec);
const zoomOf = t => { for (const z of ZOOMERS) { const el = z.find(t); if (el) return { z, el }; } return null; };
let zg = null;                                             // the gesture going on: {z, el, g, f, how: wheel, safari or pinch, d0, timer}
const zoomPinch = () => zg?.how === "pinch";
function zgStart(how, hit, at, o = {}) { zgEnd(); zg = { how, ...hit, f: 1, g: hit.z.begin(hit.el, at), ...o }; }
function zgTo(f, at) { zg.f = zg.z.live(zg.g, f, at) ?? f; }
function zgEnd() { const g = zg; zg = null; if (g) { clearTimeout(g.timer); g.z.end?.(g.g); } }
const zmMid = ps => { const p = [...ps.values()]; return p.length > 1 ? [(p[0][0] + p[1][0]) / 2, (p[0][1] + p[1][1]) / 2] : p[0]; };
const zmSpread = ps => { const p = [...ps.values()]; return p.length > 1 ? Math.hypot(p[0][0] - p[1][0], p[0][1] - p[1][1]) : 0; };
const wheelZoom = ev => Math.exp(-ev.deltaY * (ev.deltaMode === 1 ? 16 : ev.deltaMode === 2 ? 400 : 1) * 0.0025);   // (a step's factor)
document.addEventListener("wheel", ev => {
  if (!ev.ctrlKey) return;
  const hit = zoomOf(ev.target), at = [ev.clientX, ev.clientY];
  if (!hit) return;
  ev.preventDefault();                                     // (not the browser's zoom of the page)
  if (zg?.how !== "wheel" || zg.el !== hit.el) zgStart("wheel", hit, at);
  const g = zg;
  zgTo(g.f * wheelZoom(ev), at);
  clearTimeout(g.timer);
  g.timer = setTimeout(() => { if (zg === g) zgEnd(); }, 200);
}, { passive: false });
const zgTouches = new Map();                               // touch pointers down on a surface: id -> [x, y]; zgOn: that surface
let zgOn = null;
function zgPinch() {                                       // (two fingers or more: a pinch from here; fewer, the pinch made)
  if (zoomPinch()) zgEnd();
  if (zgTouches.size > 1 && (zgOn.z.allow?.() ?? true)) zgStart("pinch", zgOn, zmMid(zgTouches), { d0: zmSpread(zgTouches) || 1 });
}
document.addEventListener("pointerdown", ev => {
  if (ev.pointerType !== "touch") return;
  const hit = zoomOf(ev.target);
  if (!hit) return;
  if (zgOn?.el !== hit.el) { if (zoomPinch()) zgEnd(); zgTouches.clear(); zgOn = hit; }
  zgTouches.set(ev.pointerId, [ev.clientX, ev.clientY]);
  if (zgTouches.size > 1) zgPinch();
}, true);
document.addEventListener("pointermove", ev => {
  if (!zgTouches.has(ev.pointerId)) return;
  zgTouches.set(ev.pointerId, [ev.clientX, ev.clientY]);
  if (zoomPinch()) zgTo(zmSpread(zgTouches) / zg.d0, zmMid(zgTouches));
}, true);
for (const type of ["pointerup", "pointercancel"]) document.addEventListener(type, ev => {
  if (!zgTouches.delete(ev.pointerId)) return;
  if (zoomPinch()) zgPinch();
  if (!zgTouches.size) zgOn = null;
}, true);
document.addEventListener("touchmove", ev => { if (zoomPinch()) ev.preventDefault(); }, { passive: false });
document.addEventListener("gesturestart", ev => {          // (on a touch screen the pointers do it, its gesture only kept from
  const hit = zoomOf(ev.target);                           //  zooming the page: an iPad's gesture, with no point, threw the
  if (!hit) return;                                        //  page to its top at every step)
  ev.preventDefault();
  if (!zgTouches.size && ev.clientX != null) zgStart("safari", hit, [ev.clientX, ev.clientY]);
});
document.addEventListener("gesturechange", ev => {
  if (!zoomOf(ev.target)) return;
  ev.preventDefault();
  if (zg?.how === "safari") zgTo(ev.scale, [ev.clientX, ev.clientY]);
});
document.addEventListener("gestureend", () => { if (zg?.how === "safari") zgEnd(); });
// a sheet stretched as it goes, its zoom made at the end; a question zoomed in its box as it goes, the box grown at the end
zoomable({ find: docOf,
  begin: (doc, at) => ({ doc, k0: docLiveK(doc), m: at }),
  live: (g, f, at) => { docLive(g.doc, g.m, g.k0 * f, [at[0] - g.m[0], at[1] - g.m[1]]); g.m = at; return docLiveK(g.doc) / g.k0; },
  end: g => docSettle(g.doc) });
zoomable({ find: zmViewAt,
  begin: (v, at) => { v.live = true; return { v, k0: v.k, p: zmUnder(v, at), at }; },
  live: (g, f, at) => { g.at = at; zmTo(g.v, g.k0 * f, g.p, at); return g.v.k / g.k0; },
  end: g => { g.v.live = false; if (g.v.box.isConnected) zmTo(g.v, g.v.k, g.p, g.at); } });

// ---------- dragging what is zoomed: a question by a mouse or one finger (touch-action: none once zoomed), a sheet that
// moves (.sp-drag) by the mouse (a finger scrolls its panel). At its size a mouse selects words. An option to click where
// it is printed (.q-opt) is the question's, so a drag starts on it as on the rest; the pointer is held only once it
// moves, or its click would go to the question. ----------
let zmG = null;                                            // a question dragged: its pointer, where it began and last was
let docPan = null;                                         // a sheet dragged: its pointer, where it was and began
const docPans = doc => !!doc && doc.classList.contains("sp-drag") && doc._k > 1.001;   // (doc: an element, or false for a finger)
document.addEventListener("pointerdown", ev => {
  if (ev.button > 0 || ev.target.closest("button:not(.q-opt), a, input, select, textarea, label, [contenteditable]")) return;
  const pan = ev.pointerType !== "touch" && docOf(ev.target);
  if (pan) docSettle(pan);                                 // (a zoom still stretched made first)
  if (docPans(pan)) {                                      // (its words not selected: the drag is the sheet's)
    docPan = { doc: pan, id: ev.pointerId, at: [ev.clientX, ev.clientY], from: [ev.clientX, ev.clientY], moved: false };
    pan.setPointerCapture?.(ev.pointerId);
    ev.preventDefault();
    return;
  }
  const v = !docOf(ev.target) && zmViewAt(ev.target);
  if (!v || v.k <= 1.001 || zoomPinch()) return;
  zmG = { v, id: ev.pointerId, from: [ev.clientX, ev.clientY], last: [ev.clientX, ev.clientY], moved: false, hold: !!ev.target.closest(".q-opt") };
  if (!zmG.hold) v.box.setPointerCapture?.(ev.pointerId);
  if (ev.pointerType === "mouse") ev.preventDefault();
});
document.addEventListener("pointermove", ev => {
  if (docPan?.id === ev.pointerId) {
    docScroller(docPan.doc, "x").scrollLeft -= ev.clientX - docPan.at[0];
    docScroller(docPan.doc, "y").scrollTop -= ev.clientY - docPan.at[1];
    docPan.at = [ev.clientX, ev.clientY];
    docPan.moved ||= Math.hypot(ev.clientX - docPan.from[0], ev.clientY - docPan.from[1]) > 4;
    return;
  }
  const g = zmG;
  if (g?.id !== ev.pointerId) return;
  if (zoomPinch()) { zmG = null; return; }                 // (a second finger: the pinch's)
  const m = [ev.clientX, ev.clientY];
  if (!g.moved && Math.hypot(m[0] - g.from[0], m[1] - g.from[1]) > 4) { g.moved = true; if (g.hold) g.v.box.setPointerCapture?.(ev.pointerId); }
  zmPan(g.v, [m[0] - g.last[0], m[1] - g.last[1]]);       // (past its edge, the page scrolled on)
  g.last = m;
});
function zmUp(ev) {
  if (docPan?.id === ev.pointerId) {
    if (docPan.moved && ev.type === "pointerup") dragEnded();
    docPan = null;
  }
  if (zmG?.id === ev.pointerId) {
    if (zmG.moved && ev.type === "pointerup") dragEnded();
    zmG = null;
  }
}
document.addEventListener("pointerup", zmUp);
document.addEventListener("pointercancel", zmUp);
document.addEventListener("wheel", ev => {                 // (the wheel alone over a zoomed question: it moves, then the page)
  if (ev.ctrlKey) return;
  const v = zmViewAt(ev.target), f = ev.deltaMode === 1 ? 16 : ev.deltaMode === 2 ? innerHeight : 1;
  if (!v || v.k <= 1.001) return;
  const across = ev.shiftKey && !ev.deltaX, moved = zmPan(v, [-(across ? ev.deltaY : ev.deltaX) * f, across ? 0 : -ev.deltaY * f]);
  if (moved[0] || moved[1]) ev.preventDefault();           // (at its edge already: the page's own scroll)
}, { passive: false });
document.addEventListener("dblclick", ev => {               // in, about the point; zoomed, back to its size (a sheet's
  const doc = docOf(ev.target), v = !doc && zmViewAt(ev.target);       //  words: the browser's, choosing one, but where
  if (ev.target.closest("button:not(.q-opt), a, input") || (ev.target.closest(".sp-words > span") && !docPans(doc))) return;   //  a drag moves it)
  if (!doc && !v) return;
  getSelection()?.removeAllRanges();
  if (doc) docAt(doc, [ev.clientX, ev.clientY], docLiveK(doc) > 1.001 ? 1 : 2);
  else if (v.k > 1.001) { v.k = 1; zmWrite(v); } else zmAt(v, [ev.clientX, ev.clientY], 2.5);
});

// ---------- full screen ----------
// One button on a view of questions (Practice's, a question's page, Browse's window) fills the screen with its
// question and its sheets: the bar, the foot and the page's head go, what moves on and the marking scheme stay. The
// browser's own full screen where it has one (not an iPhone's: there the page alone). It ends with the button, Esc,
// the browser's own leaving, a move to another page or the window closing.
const fsOn = () => document.documentElement.classList.contains("full");
const fullBtn = () => iconbtn(fsOn() ? "fullx" : "full", fsOn() ? "Leave full screen (Esc)" : "Full screen", 'data-zm="full"', "zm-full");
function setFull(on) {
  const root = document.documentElement, api = root.requestFullscreen || root.webkitRequestFullscreen;
  if (on === fsOn()) return;
  root.classList.toggle("full", on);
  if (on) api?.call(root)?.catch?.(() => {});
  else if (document.fullscreenElement || document.webkitFullscreenElement) (document.exitFullscreen || document.webkitExitFullscreen).call(document)?.catch?.(() => {});
  for (const b of $$('[data-zm="full"]')) b.outerHTML = fullBtn();
  measureNav();                                            // (the bar gone: what sticks under it goes to the top)
  requestAnimationFrame(() => { fit(); if ($("#pr-sheets")) sheetsTop(); });
}
for (const type of ["fullscreenchange", "webkitfullscreenchange"])
  document.addEventListener(type, () => { if (!(document.fullscreenElement || document.webkitFullscreenElement)) setFull(false); });
addEventListener("keydown", ev => {                        // (where the browser has no full screen of its own; before the page's Esc)
  if (ev.key === "Escape" && fsOn() && !$(".pop-layer") && !$("#layer").innerHTML) { ev.stopImmediatePropagation(); setFull(false); }
}, true);
onRoute(() => setFull(false));
