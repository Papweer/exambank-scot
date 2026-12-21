// A question zooms in its frame (.zm-view, sheetInto's: its sheet and the lines under it, .zm-doc), which fills its
// desk, a sheet's pages in theirs (app.js sheetPages: .sp-doc in .sp-scroll), a source's extracts in theirs
// (fillSource), the builder's pages in theirs (.bd-scroll) and the editor's sheets in theirs (.ed-desk). What is zoomed
// keeps the size the page lays it out at and is zoomed by a transform, so a zoom moves nothing else on the page; the
// editor's sheets are laid out again at a gesture's end instead (frLay). The screen sets the frame's room
// (structure.css), and the page never scrolls it: the frame scrolls down at rest, and both ways zoomed over a box
// (.zm-extent) as large as the zoomed content and its margins, the content's one scroller.
// A gesture (zoom.js) begins, steps and ends: a step writes the transform alone, and the end lays out the scroll.
// Zooms are in px per pt, as scaleBox's: z0 the resting size, its zoom z (0 at rest), from zmin (z0 if none) to zmax.
const ZS = new WeakMap();                                  // a frame's state
const ZD = new WeakMap();                                  // a desk's last frame's state
const ZMAX = 6 * PRINT;
const ZSTEPS = [.3, .4, .5, .625, .75, .875, 1, 1.25, 1.5, 2, 2.5, 3].map(z => z * PRINT);   // (− and +: frNudge)

// One axis. V: the frame's room; Z: the zoomed content's size; m0, m1: the frame's padding; c: where the content's
// edge is asked to be, from the frame's; W, r: its size and place at rest. Larger than the room, the content covers it
// within the padding; smaller, it stays inside it, and nearer its place at rest the nearer it is to its size at rest, so
// a zoom out ends where the rest layout puts it. Smaller than at rest, it stays at its place at rest, centred on it
// where mid (across). s: the scroll that shows it at c; extent: how far the frame scrolls.
function zmPlace(V, Z, m0, m1, c, W, r, mid) {
  const a = V - m1 - Z, room = V - m0 - m1, u = Z < room ? clamp((Z - W) / (room - W), 0, 1) : 1;
  if (mid && Z < W) r += (W - Z) / 2;
  c = clamp(c, r + (Math.min(m0, a) - r) * u, r + (Math.max(m0, a) - r) * u);
  const s = Math.max(0, m0 - c);
  return { c, s, extent: Math.max(V, Z + m0 + m1) };
}
// One axis (i) of a frame's content at size Z, asked to be at c: centred while it fits where its rest layout centres
// it (mid: both ways; a surface laid out at each zoom: across, at its top down), else kept near its place at rest
function frPlace(st, i, Z, c) {
  const V = st.V[i], [m0, m1] = st.m[i];
  return st.mid || st.lay ? zmPlace(V, Z, m0, m1, c, Z, i && !st.mid ? m0 : (V + m0 - m1 - Z) / 2)
    : zmPlace(V, Z, m0, m1, c, st.W[i], st.P0[i], !i);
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
  frKeep(desk, frNew(view, doc, ext, { key, z0: () => inner._z || 1, zmax: ZMAX, drag: true, words: ".text, .maths" }));
}
// A frame drawn again in what held it (at: a desk, or the builder's page) with the same key: its zoom, or its place,
// kept, for frFit to put back
function frKeep(at, st) {
  const old = ZD.get(at);
  if (old && zg?.g?.st === old) zgEnd();
  if (old?.key === st.key && !old.view.isConnected) st.carry = old.z ? { z: old.z, c: frShown(old, old.s) } : { s: old.s[1], zr: old.zr };
  ZD.set(at, st);
}
// A sheet's frame, made as it is first zoomed. z0 from its printed width (data-pw); a large picture (a map: data-px,
// its pixels across) zooms until one of its pixels is two CSS pixels across. Only a supplementary sheet (.sp-drag) is
// dragged by the mouse: the course's keep it for their words
function frSheet(view) {
  const doc = $(":scope > .sp-doc", view), pw = +doc.dataset.pw || PAGE.w;
  return frNew(view, doc, $(":scope > .zm-extent", view), { z0: () => doc.offsetWidth / pw, zmax: Math.max(ZMAX, 2 * (+doc.dataset.px || 0) / pw),
    drag: doc.classList.contains("sp-drag"), words: ".sp-words > span" });
}
// o: key, z0(), zmin, zmax, drag, words (where a double click is the page's), lab (the surface's own % button, else
// frLabel's), moved (told of every transform), allow() (may a pinch start), start() (told a gesture starts), lay(at)
// (frLay: the surface laid out at the frame's zoom), mid (centred both ways while it fits, as its rest layout puts it)
function frNew(view, content, ext, o) {
  const st = { view, content, ext, ...o, z: 0, k: 1, t: [0, 0], s: [0, 0], ctl: null };
  ZS.set(view, st);
  view.addEventListener("scroll", () => { st.s = [view.scrollLeft, view.scrollTop]; }, { passive: true });
  frLabel(st);
  return st;
}
const frOf = v => v && (ZS.get(v) || (v.classList.contains("sp-scroll") ? frSheet(v) : null));
const frZ0 = st => st.z0();
const frRange = st => { const z0 = frZ0(st); return [Math.min(z0, st.zmin ?? z0), Math.max(z0, st.zmax)]; };
const frZoomed = st => !!st.z && Math.abs(st.z / frZ0(st) - 1) > .001;
const frScroll = view => [view.scrollLeft, view.scrollTop];
const frShown = (st, s = frScroll(st.view)) => [0, 1].map(i => st.P0[i] + st.t[i] - s[i]);   // (the content's top left in the frame)
function frWrite(st) {
  st.content.style.transform = st.k !== 1 || st.t[0] || st.t[1] ? `translate(${st.t[0]}px, ${st.t[1]}px) scale(${st.k})` : "";
  frLabel(st);
  st.moved?.();
}
function frMeasure(st) {
  const { view, content } = st, cs = getComputedStyle(view), r = view.getBoundingClientRect(), b = content.getBoundingClientRect(), s = frScroll(view);
  st.at = [r.left + view.clientLeft, r.top + view.clientTop];
  st.V = [view.clientWidth, view.clientHeight];
  st.m = [[parseFloat(cs.paddingLeft), parseFloat(cs.paddingRight)], [parseFloat(cs.paddingTop), parseFloat(cs.paddingBottom)]];
  st.W = [b.width / st.k, b.height / st.k];                // (not offsetWidth: rounded, and times 6 a jump at an edge)
  st.P0 = [b.left - st.at[0] + s[0] - st.t[0], b.top - st.at[1] + s[1] - st.t[1]];
}
// The zoom, of the printed size: in the surface's own button (lab), or in the desk's corner as Back to its size. Its
// text a text node's: a change the ink's watch on the page skips
function frLabel(st) {
  const on = frZoomed(st);
  if (st.lab) return void (st.lab.textContent = `${Math.round((st.z || frZ0(st)) / PRINT * 100)}%`);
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
  st.start?.();
  for (const a of st.content.getAnimations()) a.finish();
  frMeasure(st);
  const z = st.z || frZ0(st), s = frScroll(st.view), c = frShown(st, s);
  st.s = s;
  st.content.style.willChange = "transform";
  return { st, z, s, p: [0, 1].map(i => (at[i] - st.at[i] - c[i]) / z) };
}
function frStep(g, f, at) {
  const { st } = g;
  st.z = clamp(g.z * f, ...frRange(st));
  st.k = st.z / (st.lay ? g.z : frZ0(st));                 // (laid out at its zoom as the gesture began, or at rest)
  g.at = at;
  st.t = [0, 1].map(i => {
    const { c } = frPlace(st, i, st.W[i] * st.k, at[i] - st.at[i] - st.z * g.p[i]);
    if (st.mid) g.p[i] = (at[i] - st.at[i] - c) / st.z;  // (centred, the point under the pointer now the one it zooms about once
    return c + g.s[i] - st.P0[i];                          //  the content is too large to stay centred: no jump as it starts to)
  });
  frWrite(st);
  return st.z / g.z;
}
function frEnd(g, snap = true) {                           // (snap: a pinch's wobble, either side of its size, eased back)
  const { st } = g;
  if (!st.view.isConnected) return;
  const rest = !frZoomed(st) || (snap && Math.abs(st.z / frZ0(st) - 1) < .06);
  if (st.lay) frLay(st, rest ? 0 : st.z, g.at, rest && snap);
  else if (rest) frRest(st, snap);
  else frSettle(st, frShown(st));
}
function frSettle(st, c) {
  const { view, ext } = st;
  frMeasure(st);
  st.z = clamp(st.z, ...frRange(st));
  if (!frZoomed(st)) return frRest(st);
  st.k = st.z / frZ0(st);
  view.classList.add("zm-on");
  st.content.style.marginBottom = st.k < 1 ? `${-st.W[1] * (1 - st.k)}px` : "";   // (smaller than at rest: its box at rest, which
                                                                                  //  sets how far the frame scrolls, as short as it shows)
  for (let i = 0; i < 2; i++) {                            // (again where its scroll bars took room from it)
    if (i) frMeasure(st);
    const P = [0, 1].map(j => frPlace(st, j, st.W[j] * st.k, c[j]));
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
// Back to its size, the point at the frame's middle (or under the pointer: at) kept where it is on the screen by the
// frame's own scroll down
function frRest(st, ease = false, at) {
  if (st.lay) return frLay(st, 0, at, ease);
  const { view, content } = st;
  for (const a of content.getAnimations()) a.finish();
  frMeasure(st);
  const y = at ? at[1] - st.at[1] : st.V[1] / 2;
  const z0 = frZ0(st), c = frShown(st), k = st.k, py = (y - c[1]) / (st.z || z0);
  view.scrollLeft = view.scrollTop = 0;
  view.classList.remove("zm-on");
  st.ext.style.display = "none";
  content.style.marginBottom = "";
  if (frScrolls(view)) view.scrollTop = st.P0[1] + z0 * py - y;
  Object.assign(st, { z: 0, k: 1, t: [0, 0], s: frScroll(view) });
  frWrite(st);
  content.style.willChange = "";
  frObs.unobserve(view);
  if (ease && k !== 1) frEase(content, `translate(${c[0] - st.P0[0] + st.s[0]}px, ${c[1] - st.P0[1] + st.s[1]}px) scale(${k})`);
}
const frEase = (el, from) => matchMedia("(prefers-reduced-motion: reduce)").matches || el.animate([{ transform: from }, { transform: "none" }], { duration: 150, easing: "ease-out" });
// A surface laid out at each zoom (the editor's): lay(at) lays it out at st.z and returns where the place at the point
// at is now, which the frame's scroll puts back there
function frLay(st, z, at = frMid(st), ease = false) {
  const { view, content } = st, was = st.z || frZ0(st);
  st.z = z && clamp(z, ...frRange(st));
  const now = st.lay(at);
  Object.assign(st, { k: 1, t: [0, 0] });
  frWrite(st);
  content.style.willChange = "";
  const p = now();
  view.scrollLeft += p[0] - at[0];
  view.scrollTop += p[1] - at[1];
  st.s = frScroll(view);
  const k = was / (st.z || frZ0(st)), b = content.getBoundingClientRect();   // (eased from the size it was shown at, about the point)
  if (ease && Math.abs(k - 1) > .001) frEase(content, `translate(${(at[0] - b.left) * (1 - k)}px, ${(at[1] - b.top) * (1 - k)}px) scale(${k})`);
}
const frMid = st => { const r = st.view.getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; };
function frZoomTo(st, at, z) {
  zgEnd();
  if (!z) return frRest(st, false, at);
  const g = frBegin(st, at);
  frStep(g, z / g.z, at);
  frEnd(g, false);
}
// − and +: the next step out or in, within its range, about the frame's middle
function frNudge(st, d) {
  const z = st.z || frZ0(st), [lo, hi] = frRange(st);
  const to = d > 0 ? ZSTEPS.find(s => s > z * 1.01) ?? hi : ZSTEPS.findLast(s => s < z / 1.01) ?? lo;
  frZoomTo(st, frMid(st), clamp(to, lo, hi));
}
// Laid out again (fitted to a new width, the window resized): the zoom's size kept, and the point at the frame's middle
function frRefit(st) {
  if (zg?.g?.st === st) zgEnd();
  if (!st.z) return;
  const V0 = st.V, c = frShown(st, st.s), V = [st.view.clientWidth, st.view.clientHeight];
  frSettle(st, [0, 1].map(i => c[i] + (V[i] - V0[i]) / 2));
}
const frObs = new ResizeObserver(es => {
  for (const { target } of es) {
    const st = ZS.get(target);
    if (!target.isConnected) frObs.unobserve(target);     // (drawn again: gone from the page)
    else if (st?.z && (target.clientWidth !== st.V[0] || target.clientHeight !== st.V[1])) frRefit(st);
  }
});
function frFit(view) {                                     // (app.js fit: the question fitted to its room)
  const st = ZS.get(view), carry = st?.carry;
  if (!st) return;
  st.carry = null;
  if (carry?.z) { st.z = carry.z; frSettle(st, carry.c); }
  else if (st.z) frRefit(st);
  else frTop(st, carry || { s: st.s[1], zr: st.zr });
  st.zr = frZ0(st);
  frLabel(st);
}
// At rest, drawn again or fitted to a new width: the line at the frame's top kept there, from its scroll (s) at its
// size then (zr)
function frTop(st, { s, zr }) {
  const z0 = frZ0(st);
  if (!zr || (zr === z0 && s === st.view.scrollTop) || !frScrolls(st.view)) return;
  frMeasure(st);
  st.view.scrollTop = st.P0[1] + (s - st.P0[1]) * z0 / zr;
  st.s = frScroll(st.view);                                // (fitted again before its scroll event: from here)
}
const frScrolls = view => /auto|scroll/.test(getComputedStyle(view).overflowY);
const frViewAt = t => frOf(t.closest?.(".zm-view"));
// Where the page never scrolls, ↑ ↓ and Page Up and Down scroll the question's frame (or the builder's or editor's): the one
// in the panel or window that has the focus (Practice's scheme, Browse's window), else the page's first. Not where the focus is in a frame
// (the browser scrolls it), in what scrolls or takes those keys itself, or in a window over the page
addEventListener("keydown", ev => {
  const step = { ArrowDown: 1, ArrowUp: -1, PageDown: 1, PageUp: -1 }[ev.key], t = ev.target;
  if (!step || ev.defaultPrevented || ev.altKey || ev.ctrlKey || ev.metaKey || !t.closest
      || t.closest('.zm-view, input, textarea, select, [contenteditable], [role="radiogroup"], [role="tablist"], .q-info, .bd-side, .ea-side, #layer, .pop-layer')) return;
  const v = $$(".desk > .zm-view, .sp-scroll, .bd-scroll.zm-view, .pr-pages, .ed-desk.zm-view", t.closest(".pr-scroll, .b-modal-box") || $("#main")).find(v => getComputedStyle(v).visibility !== "hidden");
  if (!v || getComputedStyle(v).overflowY !== "auto") return;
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
