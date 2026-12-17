// Looking closer: a question zooms in place, a sheet as a PDF reader does, and a view of
// questions goes full screen.
// ---------- a question zooms in place ----------
// A pinch, Ctrl and the wheel or a trackpad's pinch over a question zooms it in place, and a mouse's double click zooms
// in or back; zoomed, its desk's corner shows its zoom as Back to its size. Zoomed, its box is as tall as the zoomed content
// and as wide as its container lets it: the page (or the panel holding it) scrolls it down and the box scrolls it
// across, by the browser's own scrolling (a finger's keeps its momentum), and the mouse drags it both ways. The box
// grows at every step of a gesture, the point under the pointer or the fingers staying where it is. The content keeps
// its own transform (the sheet's size: scaleBox, about its top left) and is zoomed by its CSS scale, which acts outside
// it: nothing is drawn again, and questions, drawn as text and vector figures, stay sharp. A zoom goes with a redraw, except Practice's question drawn again as it is
// answered (zmCarry).
const ZM_ITEM = ".desk > .sheet";                         // (Browse's and Practice's questions and schemes)
const zmBtns = () => `<button class="zm-reset" data-zm="reset" hidden title="Reset zoom"></button>`;

// An item's view: its box, the content zoomed in it (its first child) and the zoom k (1 to 6)
const zmPlace = box => box._zm ||= { box, content: box.firstElementChild, k: 1 };
const zmClamp = k => clamp(k, 1, 6);
function zmWrite(v) {                                      // its zoom shown, the box sized to it; Back to its size in its desk's
  v.k = zmClamp(v.k);                                      // corner, outside the box, which scrolls
  const on = v.k > 1.001, { box, content } = v, z = content._z || 1, px = n => on ? `${Math.ceil(n * z * v.k)}px` : "";
  Object.assign(box.style, { width: px(content.offsetWidth), height: px(content.offsetHeight) });
  content.style.scale = on ? String(v.k) : "";
  box.classList.toggle("zm-on", on);
  if (!on) box.scrollLeft = 0;                             // (.sheet's overflow: hidden keeps a scroll no finger can undo)
  let r = $(":scope > .zm-reset", box.parentElement);
  if (!r && on) { box.parentElement.insertAdjacentHTML("beforeend", zmBtns()); r = box.parentElement.lastElementChild; }
  if (r) { r.hidden = !on; r.innerHTML = `${Math.round(v.k * 100)}%${icon("reset")}`; }
}
function zmScroller(box) {                                 // what scrolls it down: a panel, or the page
  let el = box.parentElement;
  while (el && el !== document.body && !/auto|scroll/.test(getComputedStyle(el).overflowY)) el = el.parentElement;
  return el && el !== document.body ? el : document.scrollingElement;
}
function zmOrigin(v) {                                     // the content's top left on the screen, the box not scrolled across
  const r = v.box.getBoundingClientRect();
  return [r.left + v.box.clientLeft + v.content.offsetLeft, r.top + v.box.clientTop + v.content.offsetTop];
}
const zmUnder = (v, at) => { const o = zmOrigin(v); return [(at[0] - o[0] + v.box.scrollLeft) / v.k, (at[1] - o[1]) / v.k]; };   // (the content's point there, unzoomed)
// A touch screen's pinch moves the box down by a translate, not by scrolling what holds it while the fingers are down
// (on an iPad, the page scrolled then fought Safari's own scrolling and shook); it is scrolled once at the end (zmLand)
function zmTo(v, k, p, at, hold = false) {                 // zoomed to k, the content's point p at a point of the screen
  v.k = zmClamp(k);
  zmWrite(v);                                              // (the box sized first: where it now is)
  const o = zmOrigin(v), dy = o[1] + v.k * p[1] - at[1], el = zmScroller(v.box);
  if (v.k > 1.001) v.box.scrollLeft = o[0] + v.k * p[0] - at[0];   // (as far as each goes)
  if (!hold) { el.scrollTop += dy; return; }
  v.dy = clamp((v.dy || 0) - dy, el.scrollTop - (el.scrollHeight - el.clientHeight), el.scrollTop);
  v.box.style.translate = v.dy ? `0 ${v.dy}px` : "";
}
function zmLand(v) {                                       // a pinch's translate made a scroll: the same view
  const dy = v.dy;
  if (!dy) return;
  v.dy = 0;
  v.box.style.translate = "";
  zmScroller(v.box).scrollTop -= dy;
}
const zmAt = (v, at, k) => zmTo(v, k, zmUnder(v, at), at);   // zoomed to k about a point of the screen, which stays where it is
// A desk's question drawn again (Practice's, its answer boxed once clicked) keeps its zoom and place, and what scrolls
// it stays put: taken before it is emptied, the returned function puts them on its new drawing
function zmCarry(desk) {
  const old = $(":scope > .sheet", desk)?._zm;
  if (!old || old.k <= 1.001) return () => {};
  const { k } = old, across = old.box.scrollLeft, el = zmScroller(old.box), top = el.scrollTop;
  return () => {
    const s = $(":scope > .sheet", desk);
    if (!s) return;
    zmPlace(s).k = k;
    zmWrite(s._zm);
    s.scrollLeft = across;
    el.scrollTop = top;
  };
}
const zmViewAt = target => { const box = target.closest?.(ZM_ITEM); return box && zmPlace(box); };
// A pinch round a question zooms it too, never the page: in what holds it (its desk, Practice's panel or a paper's
// question, a question's page, Browse's window; structure.css keeps the browser's pinch off them), the first question
// of the nearest that holds one (Practice's question before its scheme), but not over sheets beside it
const ZM_AREA = ".desk, .pr-scroll, .pr-pq, .pr-onepage, .qmain, .b-pv-q, .b-modal-box";
function zmAreaAt(target) {
  if (!target.closest || target.closest(".b-pv-sheets")) return null;
  let box = target.closest(ZM_ITEM);
  for (let a = target.closest(ZM_AREA); !box && a; a = a.parentElement?.closest(ZM_AREA)) box = $(ZM_ITEM, a);
  return box && zmPlace(box);
}
document.addEventListener("click", ev => {
  const t = ev.target.closest("[data-zm]");
  if (!t) return;
  const act = t.dataset.zm;
  if (act === "reset") { const box = $(":scope > .sheet", t.parentElement); if (box) { zmPlace(box).k = 1; zmWrite(box._zm); } else t.hidden = true; }
  else if (act === "docreset") { const doc = $(".sp-doc", t.parentElement), r = doc.getBoundingClientRect(); docAt(doc, [r.left, r.top], 1); }
  else if (act === "full") setFull(!fsOn());
}, true);

// ---------- a sheet zooms as a PDF reader does ----------
// A pinch, Ctrl and the wheel, a trackpad's pinch or a mouse's double click over a sheet's pages (sheetPages' .sp-doc) makes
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
  k = clamp(k, 1, docMax(doc));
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
  const s = clamp(k, 1, docMax(doc)) / kc;   // (its top left at r's: where it lay, moved by t)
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
// or lifts; one finger left scrolls as ever. While two fingers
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
let pageZoomTill = 0;                                     // (the browser zooming the page: its gesture's, to its end)
document.addEventListener("wheel", ev => {                 // (a gesture is one surface's or the page's to its end: the page
  if (!ev.ctrlKey) return;                                 //  zoomed moves a question under the pointer, and a question's
  const at = [ev.clientX, ev.clientY], now = performance.now();   //  zoom moves the pointer off it)
  if (zg?.how !== "wheel") {
    const hit = now < pageZoomTill ? null : zoomOf(ev.target);
    if (!hit) { pageZoomTill = now + 200; return; }
    zgStart("wheel", hit, at);
  }
  ev.preventDefault();                                     // (not the browser's zoom of the page)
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
// a sheet stretched as it goes, its zoom made at the end; a question's box grown at every step
zoomable({ find: docOf,
  begin: (doc, at) => ({ doc, k0: docLiveK(doc), m: at }),
  live: (g, f, at) => { docLive(g.doc, g.m, g.k0 * f, [at[0] - g.m[0], at[1] - g.m[1]]); g.m = at; return docLiveK(g.doc) / g.k0; },
  end: g => docSettle(g.doc) });
zoomable({ find: zmAreaAt,
  begin: (v, at) => ({ v, k0: v.k, p: zmUnder(v, at) }),
  live: (g, f, at) => { zmTo(g.v, g.k0 * f, g.p, at, zoomPinch()); return g.v.k / g.k0; },
  end: g => { zmLand(g.v); if (g.v.k > 1.001 && g.v.k < 1.06) { g.v.k = 1; zmWrite(g.v); } } });   // (a two-finger scroll, its pinch's wobble undone)

// ---------- dragging what is zoomed by the mouse: a question, and a sheet that moves (.sp-drag); a finger scrolls them as
// ever. At its size a mouse selects words. An option to click where it is printed (.q-opt) is the question's, so a drag
// starts on it as on the rest; the pointer is held only once it moves, or its click would go to the question. ----------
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
  if (!v || v.k <= 1.001 || ev.pointerType !== "mouse") return;
  zmG = { v, id: ev.pointerId, from: [ev.clientX, ev.clientY], last: [ev.clientX, ev.clientY], moved: false, hold: !!ev.target.closest(".q-opt") };
  if (!zmG.hold) v.box.setPointerCapture?.(ev.pointerId);
  ev.preventDefault();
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
  const m = [ev.clientX, ev.clientY];
  if (!g.moved && Math.hypot(m[0] - g.from[0], m[1] - g.from[1]) > 4) { g.moved = true; if (g.hold) g.v.box.setPointerCapture?.(ev.pointerId); }
  g.v.box.scrollLeft -= m[0] - g.last[0];
  zmScroller(g.v.box).scrollTop -= m[1] - g.last[1];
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
let zmTapBy = "mouse";                                     // (a touch screen's double tap zooms nothing: a pinch does)
document.addEventListener("pointerdown", ev => { zmTapBy = ev.pointerType; }, true);
document.addEventListener("dblclick", ev => {               // in, about the point; zoomed, back to its size (words, a
  if (zmTapBy !== "mouse") return;
  const doc = docOf(ev.target), v = !doc && zmViewAt(ev.target);       //  question's or a sheet's: the browser's, choosing
  if (ev.target.closest("button:not(.q-opt), a, input") || (v && ev.target.closest(".text, .maths"))   //  one, but where a drag
      || (ev.target.closest(".sp-words > span") && !docPans(doc))) return;                               //  moves a sheet)
  if (!doc && !v) return;
  getSelection()?.removeAllRanges();
  if (doc) docAt(doc, [ev.clientX, ev.clientY], docLiveK(doc) > 1.001 ? 1 : 2);
  else zmAt(v, [ev.clientX, ev.clientY], v.k > 1.001 ? 1 : 2.5);
});

// ---------- full screen ----------
// One button on a view of questions (Practice's, a question's page, Browse's window) fills the screen with its
// question and its sheets: the bar, the foot and the page's head go, what moves on and the marking scheme stay. The
// browser's own full screen where it has one, but on an iPad or an iPhone the page alone (Safari's, once left, leaves a
// strip at the screen's top and foot, and an upward scroll leaves it). It ends with the button, Esc, the browser's own
// leaving, a move to another page or the window closing.
const fsOn = () => document.documentElement.classList.contains("full");
const fsApple = /iPad|iPhone|iPod/.test(navigator.userAgent) || (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1);   // (an iPad says Macintosh)
const fullBtn = () => iconbtn(fsOn() ? "fullx" : "full", fsOn() ? "Leave full screen (Esc)" : "Full screen", 'data-zm="full"', "zm-full");
function setFull(on) {
  const root = document.documentElement, api = !fsApple && (root.requestFullscreen || root.webkitRequestFullscreen);
  if (on === fsOn()) return;
  root.classList.toggle("full", on);
  if (on) api && api.call(root)?.catch?.(() => {});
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
