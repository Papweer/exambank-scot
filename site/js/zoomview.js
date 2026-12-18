// A question zooms in its frame (.zm-view, sheetInto's: its sheet and the lines under it, .zm-doc), which fills its
// desk, a sheet's pages in theirs (app.js sheetPages: .sp-doc in .sp-scroll) and a source's extracts in theirs
// (fillSource). What is zoomed keeps the
// size the page lays it out at and is zoomed by a transform, so a zoom moves nothing else on the page. Where the screen
// sets the frame's room (structure.css), the page never scrolls it: the frame scrolls down at rest, and both ways
// zoomed over a box (.zm-extent) as large as the zoomed content and its margins, the content's one scroller. Elsewhere
// (Practice's paper all at once, which the page scrolls) the frame clips it at rest and is held, zoomed, no taller
// than what shows it (frHold).
// A gesture (zoom.js) begins, steps and ends: a step writes the transform alone, and the end lays out the scroll.
// Zooms are in px per pt, as scaleBox's: z0 the resting size, its zoom z (0 at rest), up to zmax.
const ZS = new WeakMap();                                  // a frame's state
const ZD = new WeakMap();                                  // a desk's last frame's state
const ZMAX = 6 * PRINT;

// One axis. V: the frame's room; Z: the zoomed content's size; m0, m1: the frame's padding; c: where the content's
// edge is asked to be, from the frame's; W, r: its size and place at rest. Larger than the room, the content covers it
// within the padding; smaller, it stays inside it, and nearer its place at rest the nearer it is to its size at rest, so
// a zoom out ends where the rest layout puts it. s: the scroll that shows it at c; extent: how far the frame scrolls.
function zmPlace(V, Z, m0, m1, c, W, r) {
  const a = V - m1 - Z, room = V - m0 - m1, u = Z < room ? clamp((Z - W) / (room - W), 0, 1) : 1;
  c = clamp(c, r + (Math.min(m0, a) - r) * u, r + (Math.max(m0, a) - r) * u);
  const s = Math.max(0, m0 - c);
  return { c, s, extent: Math.max(V, Z + m0 + m1) };
}

// sheets, one under another, and the lines under them (foot: HTML, off the paper) into a frame in desk
function frameInto(desk, sheets, key, foot = "") {
  const view = document.createElement("div"), ext = document.createElement("div"), doc = document.createElement("div"), inner = sheets[0].firstElementChild;
  view.className = "zm-view";
  ext.className = "zm-extent";
  doc.className = "zm-doc";
  doc.append(...sheets);
  doc.insertAdjacentHTML("beforeend", foot);
  view.append(ext, doc);
  desk.appendChild(view);
  const old = ZD.get(desk), st = frNew(view, doc, ext, { key, z0: () => inner._z || 1, zmax: ZMAX, drag: true, words: ".text, .maths" });
  if (old && zg?.g?.st === old) zgEnd();
  if (old?.z && old.key === key && !old.view.isConnected) st.carry = { z: old.z, c: frShown(old, old.s) };   // (drawn again: its zoom kept)
  ZD.set(desk, st);
}
// A sheet's frame, made as it is first zoomed. z0 from its printed width (data-pw); a large picture (a map: data-px,
// its pixels across) zooms until one of its pixels is two CSS pixels across. Only a supplementary sheet (.sp-drag) is
// dragged by the mouse: the course's keep it for their words
function frSheet(view) {
  const doc = $(":scope > .sp-doc", view), pw = +doc.dataset.pw || PAGE.w;
  return frNew(view, doc, $(":scope > .zm-extent", view), { z0: () => doc.offsetWidth / pw, zmax: Math.max(ZMAX, 2 * (+doc.dataset.px || 0) / pw),
    drag: doc.classList.contains("sp-drag"), words: ".sp-words > span" });
}
function frNew(view, content, ext, o) {
  const st = { view, content, ext, ...o, z: 0, k: 1, t: [0, 0], s: [0, 0], ctl: null };
  ZS.set(view, st);
  view.addEventListener("scroll", () => { if (st.z) st.s = [view.scrollLeft, view.scrollTop]; }, { passive: true });
  return st;
}
const frOf = v => v && (ZS.get(v) || (v.classList.contains("sp-scroll") ? frSheet(v) : null));
const frZ0 = st => st.z0();
const frZoomed = st => st.z > frZ0(st) * 1.001;
const frScroll = view => [view.scrollLeft, view.scrollTop];
const frShown = (st, s = frScroll(st.view)) => [0, 1].map(i => st.P0[i] + st.t[i] - s[i]);   // (the content's top left in the frame)
function frWrite(st) {
  st.content.style.transform = st.z ? `translate(${st.t[0]}px, ${st.t[1]}px) scale(${st.k})` : "";
  frLabel(st);
}
function frMeasure(st) {
  const { view, content } = st, cs = getComputedStyle(view), r = view.getBoundingClientRect(), b = content.getBoundingClientRect(), s = frScroll(view);
  st.at = [r.left + view.clientLeft, r.top + view.clientTop];
  st.V = [view.clientWidth, view.clientHeight];
  st.m = [[parseFloat(cs.paddingLeft), parseFloat(cs.paddingRight)], [parseFloat(cs.paddingTop), parseFloat(cs.paddingBottom)]];
  st.W = [b.width / st.k, b.height / st.k];                // (not offsetWidth: rounded, and times 6 a jump at an edge)
  st.P0 = [b.left - st.at[0] + s[0] - st.t[0], b.top - st.at[1] + s[1] - st.t[1]];
}
// The zoom in the desk's corner, as Back to its size. Its text a text node's: a change the ink's watch on the page skips
function frLabel(st) {
  const on = frZoomed(st);
  if (!st.ctl && !on) return;
  if (!st.ctl) {
    st.ctl = Object.assign(document.createElement("button"), { className: "zm-reset", title: "Reset zoom", _zs: st });
    st.ctl.dataset.zm = "reset";
    st.ctl.innerHTML = icon("reset");
    st.ctl.prepend("");
    st.view.parentElement.prepend(st.ctl);
  }
  st.ctl.hidden = !on;
  if (on) st.ctl.firstChild.data = `${Math.round(st.z / PRINT * 100)}%`;
}

function frBegin(st, at) {
  for (const a of st.content.getAnimations()) a.finish();
  frMeasure(st);
  const z = st.z || frZ0(st), s = frScroll(st.view), c = frShown(st, s);
  st.s = s;
  st.content.style.willChange = "transform";
  return { st, z, s, p: [0, 1].map(i => (at[i] - st.at[i] - c[i]) / z) };
}
function frStep(g, f, at) {
  const { st } = g, z0 = frZ0(st);
  st.z = clamp(g.z * f, z0, Math.max(z0, st.zmax));
  st.k = st.z / z0;
  st.t = [0, 1].map(i => zmPlace(st.V[i], st.W[i] * st.k, ...st.m[i], at[i] - st.at[i] - st.z * g.p[i], st.W[i], st.P0[i]).c + g.s[i] - st.P0[i]);
  frWrite(st);
  return st.z / g.z;
}
function frEnd(g, snap = true) {                           // (snap: a pinch's wobble eased back)
  const { st } = g;
  if (!st.view.isConnected) return;
  if (!frZoomed(st) || (snap && st.z < 1.06 * frZ0(st))) frRest(st, snap);
  else frSettle(st, frShown(st));
}
function frSettle(st, c) {
  const { view, ext } = st;
  frMeasure(st);
  st.z = Math.max(st.z, frZ0(st));
  if (!frZoomed(st)) return frRest(st);
  st.k = st.z / frZ0(st);
  const d = frHold(st);
  if (d) { frMeasure(st); c = [c[0], c[1] - d]; }
  view.classList.add("zm-on");
  for (let i = 0; i < 2; i++) {                            // (again where its scroll bars took room from it)
    if (i) frMeasure(st);
    const P = [0, 1].map(j => zmPlace(st.V[j], st.W[j] * st.k, ...st.m[j], c[j], st.W[j], st.P0[j]));
    Object.assign(ext.style, { display: "block", width: `${P[0].extent}px`, height: `${P[1].extent}px` });
    view.scrollLeft = P[0].s;
    view.scrollTop = P[1].s;
    st.s = frScroll(view);                                 // (as the browser rounded it: the content placed by it)
    st.t = [0, 1].map(j => P[j].c + st.s[j] - st.P0[j]);
    frWrite(st);
    if (view.clientWidth === st.V[0] && view.clientHeight === st.V[1]) break;
  }
  st.content.style.willChange = "";
  frObs.observe(view);
  for (const img of st.content.querySelectorAll("img[data-full]")) fullCheck(img);   // (a map's picture once drawn past its copy)
}
// Zoomed taller than its frame while the frame reaches past what shows it, the frame is held at the part that shows
// (half the room at least), so its content scrolls down in it alone: the browser keeps a gesture on one scroller, and
// a frame scrolling inside a page that scrolls it too took two to scroll through. Where its top was above the room,
// what scrolls it scrolls by as much, so nothing on the screen moves. Returns how far its top moved down the screen
function frHold(st) {
  const { view } = st, { lo, hi, a, b, r } = frSeen(view);
  if (st.W[1] * st.k + st.m[1][0] + st.m[1][1] <= st.V[1] + 0.5 || (r.top >= lo - 0.5 && r.bottom <= hi + 0.5) || b <= a) return 0;   // (off the screen: left where it is)
  st.held ??= r.height;
  const H = Math.max(b - a, Math.min(st.held, (hi - lo) / 2)), T = H > b - a ? clamp(r.top, lo, hi - H) : a;
  Object.assign(view.style, { flex: "none", height: `${H}px` });
  scrollChain(scrollerOf(view), 0, view.getBoundingClientRect().top - T);
  return view.getBoundingClientRect().top - r.top;
}
// Back to its size. A frame taller than what shows of it (a booklet, a long question, full screen's) keeps the point
// at the middle of what shows (or under the pointer: at) where it is on the screen, by its own scroll down at rest
// where it has one (full screen's), or by what scrolls it
function frRest(st, ease = false, at) {
  const { view, content } = st;
  for (const a of content.getAnimations()) a.finish();
  frMeasure(st);
  const { lo, hi, a, b } = frSeen(view), y = at?.[1] ?? (a + b) / 2, top = view.getBoundingClientRect().top;
  const z0 = frZ0(st), c = frShown(st), k = st.k, py = (y - st.at[1] - c[1]) / (st.z || z0);
  view.scrollLeft = view.scrollTop = 0;
  view.classList.remove("zm-on");
  st.ext.style.display = "none";
  if (st.held) { Object.assign(view.style, { flex: "", height: "" }); st.held = null; }
  if (/auto|scroll/.test(getComputedStyle(view).overflowY)) view.scrollTop = st.P0[1] + z0 * py - (y - st.at[1]);
  else if (view.offsetHeight > hi - lo + 1) scrollChain(scrollerOf(view), 0, st.at[1] + st.P0[1] + z0 * py - y);
  const dy = top - view.getBoundingClientRect().top;      // (what scrolls it moved it)
  Object.assign(st, { z: 0, k: 1, t: [0, 0], s: frScroll(view) });
  frWrite(st);
  content.style.willChange = "";
  frObs.unobserve(view);
  if (ease && k !== 1 && !matchMedia("(prefers-reduced-motion: reduce)").matches)
    content.animate([{ transform: `translate(${c[0] - st.P0[0] + st.s[0]}px, ${c[1] - st.P0[1] + st.s[1] + dy}px) scale(${k})` }, { transform: "none" }], { duration: 150, easing: "ease-out" });
}
// The room that shows the frame down the screen: what scrolls it, in the window, less the page's bars. [lo, hi] the
// room's, [a, b] the frame's part in it, r the frame's rect
function frSeen(view) {
  const r = view.getBoundingClientRect(), sc = scrollerOf(view);
  let lo = 0, hi = innerHeight;
  if (sc !== document.scrollingElement) { const p = sc.getBoundingClientRect(); lo = Math.max(lo, p.top); hi = Math.min(hi, p.bottom); }
  for (const bar of $$("#navbar, #bottomnav, .pr-onefoot")) {
    const p = bar.getBoundingClientRect();
    if (!p.height) continue;
    if (p.top < innerHeight / 2) lo = Math.max(lo, p.bottom);
    else hi = Math.min(hi, p.top);
  }
  return { lo, hi, a: Math.max(r.top, lo), b: Math.min(r.bottom, hi), r };
}
function frZoomTo(st, at, z) {
  zgEnd();
  if (!z) return frRest(st, false, at);
  const g = frBegin(st, at);
  frStep(g, z / g.z, at);
  frEnd(g, false);
}
// Laid out again (fitted to a new width, the window resized): the zoom's size kept, and the point at the middle of
// what shows of the frame
function frRefit(st) {
  if (zg?.g?.st === st) zgEnd();
  if (!st.z) return;
  const V0 = st.V, c = frShown(st, st.s), r = st.view.getBoundingClientRect(), V = [st.view.clientWidth, st.view.clientHeight];
  const mid = (v, a, b) => { const lo = Math.max(0, -a), hi = Math.min(v, b - a); return hi > lo ? (lo + hi) / 2 : v / 2; };
  frSettle(st, [0, 1].map(i => c[i] + mid(V[i], i ? r.top : r.left, i ? innerHeight : innerWidth) - mid(V0[i], i ? r.top : r.left, i ? innerHeight : innerWidth)));
}
const frObs = new ResizeObserver(es => {
  for (const { target } of es) {
    const st = ZS.get(target);
    if (!target.isConnected) frObs.unobserve(target);     // (drawn again: gone from the page)
    else if (st?.z && (target.clientWidth !== st.V[0] || target.clientHeight !== st.V[1])) frRefit(st);
  }
});
function frFit(view) {                                     // (app.js fit: the question fitted to its room)
  const st = ZS.get(view);
  if (!st) return;
  if (!st.carry) return frRefit(st);
  const { z, c } = st.carry;
  st.carry = null;
  st.z = z;
  frSettle(st, c);
}
const frViewAt = t => frOf(t.closest?.(".zm-view"));
// Where the page never scrolls, ↑ ↓ and Page Up and Down scroll the question's frame: the one in the panel or window
// that has the focus (Practice's scheme, Browse's window), else the page's first. Not where the focus is in a frame
// (the browser scrolls it), in what scrolls or takes those keys itself, or in a window over the page
addEventListener("keydown", ev => {
  const step = { ArrowDown: 1, ArrowUp: -1, PageDown: 1, PageUp: -1 }[ev.key], t = ev.target;
  if (!step || ev.defaultPrevented || ev.altKey || ev.ctrlKey || ev.metaKey || !t.closest
      || t.closest('.zm-view, input, textarea, select, [contenteditable], [role="radiogroup"], [role="tablist"], .q-info, #pr-sheets, #layer, .pop-layer')) return;
  const v = $(".desk > .zm-view", t.closest(".pr-scroll, .b-modal-box") || $("#main"));
  if (!v || getComputedStyle(v).overflowY !== "auto" || getComputedStyle(v).visibility === "hidden") return;
  ev.preventDefault();
  v.scrollBy({ top: step * (ev.key.startsWith("Page") ? v.clientHeight * .9 : 40) });
});
// A pinch over a frame is its own; round a question, the question's: in what holds it (data-zarea), the first
// question of the nearest that holds one (Practice's question before its scheme), but not over sheets beside it, nor
// while a tab covers it
function frAreaAt(t) {
  if (!t.closest) return null;
  let v = t.closest(".zm-view");
  if (!v && t.closest(".b-pv-sheets")) return null;
  for (let a = t.closest("[data-zarea]"); !v && a; a = a.parentElement?.closest("[data-zarea]")) v = $(".desk > .zm-view", a);
  return v && getComputedStyle(v).visibility !== "hidden" ? frOf(v) : null;
}

function scrollerOf(el) {                                  // what scrolls it down: a panel, or the page
  for (el = el.parentElement; el && el !== document.body; el = el.parentElement) if (/auto|scroll/.test(getComputedStyle(el).overflowY)) return el;
  return document.scrollingElement;
}
function scrollChain(el, dx, dy) {                         // as far as el goes, the rest by what scrolls it, out to the page
  while (el && (Math.abs(dx) >= 0.5 || Math.abs(dy) >= 0.5)) {
    const [x, y] = frScroll(el);
    el.scrollLeft = x + dx;
    el.scrollTop = y + dy;
    dx -= el.scrollLeft - x;
    dy -= el.scrollTop - y;
    el = el === document.scrollingElement ? null : scrollerOf(el);
  }
}
