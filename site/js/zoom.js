// Looking closer: a question or a sheet's pages zoom in their frame (zoomview.js), and a view of questions goes full
// screen.
document.addEventListener("click", ev => {
  const t = ev.target.closest("[data-zm]");
  if (!t) return;
  const act = t.dataset.zm;
  if (act === "reset") frRest(t._zs);
  else if (act === "full") setFull(!fsOn());
}, true);

// ---------- one zoom for every surface: a question, a sheet, the builder's pages, the editor's ----------
// Ctrl and the wheel (a trackpad's pinch), Safari's gesture events (a Mac's trackpad) and two fingers on a touch screen
// zoom the frame they are over (zoomview.js frAreaAt), by the factor since they began (f) about a point of the screen
// (at: the pointer, or the fingers' middle, moving with them): frBegin, then frStep, which gives the factor it took
// (its zoom held in its range), and frEnd as a finger lifts, Safari's gesture ends, or 200 ms after the wheel's last
// step. A pinch starts again from where things are as a finger is added or lifts; one finger left scrolls as ever.
// While two fingers are down the browser's own pan and zoom are held off.
let zg = null;                                             // the gesture going on: {st, g, f, how: wheel, safari or pinch, d0, timer}
const zoomPinch = () => zg?.how === "pinch";
function zgStart(how, st, at, o = {}) { zgEnd(); zg = { how, st, f: 1, g: frBegin(st, at), ...o }; }
function zgTo(f, at) { zg.f = frStep(zg.g, f, at); }
function zgEnd() { const g = zg; zg = null; if (g) { clearTimeout(g.timer); frEnd(g.g); } }
const zmMid = ps => { const p = [...ps.values()]; return p.length > 1 ? [(p[0][0] + p[1][0]) / 2, (p[0][1] + p[1][1]) / 2] : p[0]; };
const zmSpread = ps => { const p = [...ps.values()]; return p.length > 1 ? Math.hypot(p[0][0] - p[1][0], p[0][1] - p[1][1]) : 0; };
const wheelZoom = ev => Math.exp(-ev.deltaY * (ev.deltaMode === 1 ? 16 : ev.deltaMode === 2 ? 400 : 1) * 0.0025);   // (a step's factor)
let pageZoomTill = 0;                                     // (the browser zooming the page: its gesture's, to its end)
document.addEventListener("wheel", ev => {                 // (a gesture is one surface's or the page's to its end: the page
  if (!ev.ctrlKey) return;                                 //  zoomed moves a question under the pointer, and a question's
  const at = [ev.clientX, ev.clientY], now = performance.now();   //  zoom moves the pointer off it)
  if (zg?.how !== "wheel") {
    const hit = now < pageZoomTill ? null : frAreaAt(ev.target);
    if (!hit) { pageZoomTill = now + 200; return; }
    zgStart("wheel", hit, at);
  }
  ev.preventDefault();                                     // (not the browser's zoom of the page)
  const g = zg;
  zgTo(g.f * wheelZoom(ev), at);
  clearTimeout(g.timer);
  g.timer = setTimeout(() => { if (zg === g) zgEnd(); }, 200);
}, { passive: false });
// Touch pointers down. WebKit sends no lift for a touch its text editing takes, nor for one whose element goes: once no
// finger is left on the screen, or a first one comes down, each still held gets a cancel.
const touchesDown = new Set();
const touchesLost = () => { for (const pointerId of touchesDown) document.body.dispatchEvent(new PointerEvent("pointercancel", { pointerId, pointerType: "touch", bubbles: true })); };
document.addEventListener("pointerdown", ev => { if (ev.pointerType === "touch") { if (ev.isPrimary) touchesLost(); touchesDown.add(ev.pointerId); } }, true);
for (const type of ["pointerup", "pointercancel"]) document.addEventListener(type, ev => touchesDown.delete(ev.pointerId), true);
for (const type of ["touchend", "touchcancel"]) document.addEventListener(type, ev => { if (!ev.touches.length) touchesLost(); }, true);
const zgTouches = new Map();                               // touch pointers down on a surface: id -> [x, y]; zgOn: that surface
let zgOn = null;
function zgPinch() {                                       // (two fingers or more: a pinch from here; fewer, the pinch made)
  if (zoomPinch()) zgEnd();
  if (zgTouches.size > 1 && (zgOn.allow?.() ?? true)) zgStart("pinch", zgOn, zmMid(zgTouches), { d0: zmSpread(zgTouches) || 1 });
}
document.addEventListener("pointerdown", ev => {
  if (ev.pointerType !== "touch") return;
  const hit = frAreaAt(ev.target);
  if (!hit) return;
  if (zgOn !== hit) { if (zoomPinch()) zgEnd(); zgTouches.clear(); zgOn = hit; }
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
  const hit = frAreaAt(ev.target);                         //  zooming the page: an iPad's gesture, with no point, threw the
  if (!hit) return;                                        //  page to its top at every step)
  ev.preventDefault();
  if (!zgTouches.size && ev.clientX != null) zgStart("safari", hit, [ev.clientX, ev.clientY]);
});
document.addEventListener("gesturechange", ev => {
  if (!frAreaAt(ev.target)) return;
  ev.preventDefault();
  if (zg?.how === "safari") zgTo(ev.scale, [ev.clientX, ev.clientY]);
});
document.addEventListener("gestureend", () => { if (zg?.how === "safari") zgEnd(); });

// ---------- dragging what is zoomed by the mouse: a question, and a supplementary sheet (zoomview.js frSheet); a finger
// scrolls them as ever. At its size a mouse selects words. An option to click where it is printed (.q-opt) is the
// question's, so a drag starts on it as on the rest; the pointer is held only once it moves, or its click would go to
// the question. ----------
let zmG = null;                                            // a drag: its frame, pointer, where it began and last was
document.addEventListener("pointerdown", ev => {
  if (ev.button > 0 || ev.target.closest("button:not(.q-opt), a, input, select, textarea, label, [contenteditable]")) return;
  const st = frViewAt(ev.target);
  if (st && zg?.how === "wheel" && zg.g.st === st) zgEnd();   // (a zoom by the wheel made first)
  if (!st?.z || !st.drag || ev.pointerType !== "mouse") return;
  zmG = { st, id: ev.pointerId, from: [ev.clientX, ev.clientY], last: [ev.clientX, ev.clientY], moved: false, hold: !!ev.target.closest(".q-opt") };
  if (!zmG.hold) st.view.setPointerCapture?.(ev.pointerId);
  ev.preventDefault();
});
document.addEventListener("pointermove", ev => {
  const g = zmG;
  if (g?.id !== ev.pointerId) return;
  const m = [ev.clientX, ev.clientY];
  if (!g.moved && Math.hypot(m[0] - g.from[0], m[1] - g.from[1]) > 4) { g.moved = true; if (g.hold) g.st.view.setPointerCapture?.(ev.pointerId); }
  g.st.view.scrollLeft += g.last[0] - m[0];
  g.st.view.scrollTop += g.last[1] - m[1];
  g.last = m;
});
function zmUp(ev) {
  if (zmG?.id !== ev.pointerId) return;
  if (zmG.moved && ev.type === "pointerup") dragEnded();
  zmG = null;
}
document.addEventListener("pointerup", zmUp);
document.addEventListener("pointercancel", zmUp);
let zmTapBy = "mouse";                                     // (a touch screen's double tap zooms nothing: a pinch does)
document.addEventListener("pointerdown", ev => { zmTapBy = ev.pointerType; }, true);
document.addEventListener("dblclick", ev => {               // in, about the point; zoomed, back to its size (on words the
  if (zmTapBy !== "mouse") return;                         //  browser's, choosing one, but where a drag moves it)
  const st = frViewAt(ev.target);
  if (!st || ev.target.closest("button:not(.q-opt), a, input") || (ev.target.closest(st.words) && !(st.drag && st.z))) return;
  getSelection()?.removeAllRanges();
  frZoomTo(st, [ev.clientX, ev.clientY], st.z ? 0 : Math.min(2.5 * frZ0(st), st.zmax));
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
