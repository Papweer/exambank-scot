// Drawing on a question: its Draw button floats in a corner of the question's area (Practice's question, a question's
// page, Browse's window) and opens a short bar of tools there. While it is open a finger and the mouse draw on any
// question sheet of the page (ui.js marks them, data-q); a pencil's first touch makes the pencil draw and fingers
// scroll and zoom (a palm's stroke just before it removed), and the bar's More menu then has a switch for drawing with
// a finger. A stroke or a text belongs to the part it starts on, in that part's own points, so it moves with the
// part as parts are shown or hidden. A question's ink is kept in this browser (bank.js's drawings database), and
// Practice's apart from it, with the set in hand.
const INK_COLOURS = { pen: ["#1d1d1f", "#1f5fd6", "#d32f2f", "#1a8f4a", "#8a3ffc"], hl: ["#ffd84a", "#8ee06e", "#ff9ccf", "#8fd0ff", "#ff6b6b"] };
INK_COLOURS.text = INK_COLOURS.pen;
// (pt, as the question is printed: a line's width, a text's size; the rubber's radius in px on the screen, whatever the zoom)
const INK_WIDTHS = { pen: [.7, 1.2, 1.8, 2.8, 4.2], hl: [6, 9, 13, 18, 24], text: [9, 11, 13, 16, 20], erase: [5, 10, 18] };
const INK_AREAS = [[".b-modal .b-desk", "tr"], [".pr-one .pr-scroll", "br"], [".pr-paper", "br"], [".qmain > .desk", "br"]];
const INK = { open: false, tool: "pen", pen: { c: 1, w: 2 }, hl: { c: 0, w: 2 }, text: { c: 0, w: 2 }, erase: { w: 1 }, emode: "part",
              pencil: false, finger: false, spaces: store.get("ink-spaces", true), card: false, area: null, corner: "br", anchor: null, ring: null, last: null, edit: null };
const inks = new Map();                                    // (a question's ink: its strokes and texts, and what undo and redo step through)
let inkSeq = 0;
const inkFingers = () => !INK.pencil || INK.finger;
// whose ink a sheet shows: a question's, by its course and id (data-ink: a card's picture, app.js), its scheme's apart
// (data-ms); in Practice, the set's too (a past set's while its results show)
function inkWhere(sheet) {
  const id = sheet.dataset.ink ?? sheet.dataset.q, course = C.id, ms = "ms" in sheet.dataset, side = ms ? { ms } : {}, end = ms ? "#ms" : "";
  if (state.page !== "practice" || sheet.dataset.ink) return { key: `${course}/${id}${end}`, course, id, ...side };
  const run = state.arg?.startsWith("past-") ? state.arg.slice(5) : PR.run?.id ?? "";
  return { key: `p/${course}/${run}/${id}${end}`, course, id, run, ...side };
}
const inkKey = sheet => inkWhere(sheet).key;
// whether the ink of a question (data-q) on the page reaches below a frame of it h tall: into an answer space under it
function inkBelow(id, frame, h) {
  const key = inkWhere({ dataset: { q: id } }).key;
  return (inks.get(key)?.strokes ?? BK.ink.get(key)?.strokes ?? []).some(s => s.key === frame && s.pts.some(([, y]) => y > h));
}
const inkOf = sheet => {
  const w = inkWhere(sheet);
  if (!inks.has(w.key)) inks.set(w.key, { ...w, strokes: (BK.ink.get(w.key)?.strokes || []).map(s => ({ ...s, n: ++inkSeq })), done: [], undone: [], v: 0 });
  return inks.get(w.key);
};

// ---------- the ink on a sheet: an SVG and the texts over its content, in the content's own points, so they zoom with it ----------
function inkScale(inner) { const r = inner.getBoundingClientRect(); return [r, r.width / inner.offsetWidth]; }
function inkOrigins(inner) {                               // each part drawn (a scheme's row): its frame's top left
  const [r, s] = inkScale(inner), out = {};
  for (const p of $$(".qdraw > [data-key], .scheme > [data-piece]", inner)) { const b = p.getBoundingClientRect(); out[p.dataset.key ?? p.dataset.piece] = [(b.left - r.left) / s, (b.top - r.top) / s]; }
  return out;
}
const inkPartAt = (at, y) => Object.entries(at).reduce((best, [k, o]) => o[1] <= y && (!best || o[1] > at[best][1]) ? k : best, null) ?? Object.keys(at)[0];
function inkPath(pts, [ox, oy]) {                          // through the midpoints between points: smooth, and as drawn
  const p = pts.map(([x, y]) => `${round2(x + ox)},${round2(y + oy)}`);
  if (p.length < 3) return `M${p[0]}L${p.at(-1)}`;
  let d = `M${p[0]}`;
  for (let k = 1; k < pts.length - 1; k++) d += `Q${p[k]} ${round2((pts[k][0] + pts[k + 1][0]) / 2 + ox)},${round2((pts[k][1] + pts[k + 1][1]) / 2 + oy)}`;
  return `${d}L${p.at(-1)}`;
}
const inkStroke = (s, o) => `<path d="${inkPath(s.pts, o)}" stroke="${s.c}" stroke-width="${s.w}"/>`;
const inkTextCss = ([x, y], [ox, oy], c, w) => `left:${round2(x + ox)}px;top:${round2(y + oy)}px;color:${c};font-size:${w}px`;
function inkDraw(sheet) {
  const inner = sheet.firstElementChild, key = inkKey(sheet);
  if (sheet.dataset.ink && !inner._ink && !inks.has(key) && !BK.ink.has(key) || !inner.offsetWidth) return;   // (a picture of a question not drawn on; not laid out yet)
  const ink = inkOf(sheet), at = inner._at = inkOrigins(inner);
  inner._of = ink;
  inner._v = ink.v;
  let svg = inner._ink;
  if (!svg?.isConnected) {
    svg = inner._ink = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    svg.setAttribute("class", "ink");
    svg.setAttribute("aria-hidden", "true");
    inner.appendChild(svg);
    inner._tx = inner.appendChild(Object.assign(document.createElement("div"), { className: "ink-tx" }));
  }
  const shown = s => at[s.key] && s !== INK.edit?.from;
  const of = tool => ink.strokes.filter(s => s.tool === tool && shown(s)).map(s => inkStroke(s, at[s.key])).join("");
  svg.innerHTML = `<g class="ink-hl">${of("hl")}</g><g>${of("pen")}</g>`;
  inner._tx.innerHTML = ink.strokes.filter(s => s.tool === "text" && shown(s))
    .map(s => `<div class="ink-text" data-n="${s.n}" style="${inkTextCss(s.pts[0], at[s.key], s.c, s.w)}">${esc(s.text)}</div>`).join("");
}

// ---------- undo and redo: each step strokes added and strokes removed, and other questions' with them (Clear all) ----------
function inkApply(ink, { add, del, also = [] }, back = false) {
  const [plus, minus] = back ? [del, add] : [add, del];
  ink.strokes = [...ink.strokes.filter(s => !minus.includes(s)), ...plus].sort((a, b) => a.n - b.n);
  ink.v++;
  inkSave(ink);
  for (const [i, step] of also) inkApply(i, step, back);
}
function inkDo(ink, step) {
  if (!step.add.length && !step.del.length) return;
  ink.done.push(step);
  ink.undone = [];
  ink.v++;
  inkSave(ink);
  INK.last = ink;
}
function inkUndo(redo = false) {
  inkTextDone();
  const ink = INK.last, step = ink && (redo ? ink.undone : ink.done).pop();
  if (!step) return;
  inkApply(ink, step, !redo);
  (redo ? ink.done : ink.undone).push(step);
  inkRedraw();
}
const inkRedraw = () => { for (const s of $$(".sheet[data-q]")) inkDraw(s); inkBar(); };

// ---------- kept: each question's ink a record (bank.js's bkSetInk), its points to a tenth of a point, as it changes;
// Practice's while its set is the one in hand (inkSetsLeft drops the others'). Undo's steps last the visit ----------
const inkDirty = new Set();
function inkSave(ink) {
  if (!inkDirty.size) queueMicrotask(inkFlush);
  inkDirty.add(ink);
}
const inkRun = course => C?.id === course ? PR.run?.id : (R => R && (R.id || R.start.toString(36)))(prRuns[course]);
function inkFlush() {
  const r1 = v => Math.round(v * 10) / 10;
  for (const ink of inkDirty) {
    if (inks.get(ink.key) !== ink || (ink.run != null && ink.run !== inkRun(ink.course))) continue;   // (read again since; a past set's)
    const { key, course, id, run, ms } = ink, strokes = ink.strokes.map(({ n, ...s }) => ({ ...s, pts: s.pts.map(([x, y]) => [r1(x), r1(y)]) }));
    bkSetInk(key, strokes.length ? { key, course, id, ...(run != null ? { run } : {}), ...(ms ? { ms } : {}), format: 1, strokes } : null, false);
  }
  inkDirty.clear();
  dispatchEvent(new Event("inkchange"));
}
function inkHeard(key) {                                   // (changed elsewhere: another tab, a backup, a question deleted)
  const ink = inks.get(key);
  if (!ink) return;
  inks.delete(key);
  if (INK.last === ink) INK.last = null;
  if (!inkSoon) inkSoon = requestAnimationFrame(inkMount);
}
function inkSetsLeft() {
  for (const r of [...BK.ink.values()]) if (r.run != null && r.run !== inkRun(r.course)) bkSetInk(r.key, null, false);
  for (const [key, ink] of inks) if (ink.run != null && ink.run !== inkRun(ink.course)) inks.delete(key);
}
// A backup's drawings (bank.js's bkImport), each checked first: a file can be anyone's. Its questions of yours have new
// ids here (map); one replaces this browser's drawing on its question (or scheme) -> how many changed
function inkTake(list, map) {
  let n = 0;
  for (const raw of list.slice(0, 20000)) {
    const course = raw?.course, id = map.get(raw?.id) || raw?.id, ms = raw?.ms === true, key = `${course}/${id}${ms ? "#ms" : ""}`;
    if (!SITE.courses.some(c => c.id === course) || typeof id !== "string" || !BK_KEY.test(id) || !Array.isArray(raw.strokes)) continue;
    const strokes = raw.strokes.slice(0, 20000).map(inkClean).filter(Boolean);
    if (!strokes.length || JSON.stringify(BK.ink.get(key)?.strokes) === JSON.stringify(strokes)) continue;
    bkSetInk(key, { key, course, id, ...(ms ? { ms } : {}), format: 1, strokes });
    n++;
  }
  return n;
}
const INK_FRAME = /^(source:|principle:)?[\w.@+-]{1,80}$/;   // (a question's frame key, or a scheme's row: its marking principles' "principle:…")
const inkNum = v => Number.isFinite(v) && Math.abs(v) < 1e5;
function inkClean(s) {                                     // -> the stroke or text with only what the format allows, or null
  if (!isObj(s) || !["pen", "hl", "text"].includes(s.tool) || !/^#[0-9a-f]{3,8}$/i.test(s.c) || !(inkNum(s.w) && s.w > 0) || typeof s.key !== "string" || !INK_FRAME.test(s.key)
      || !Array.isArray(s.pts) || !s.pts.length || s.pts.length > 20000 || !s.pts.every(p => Array.isArray(p) && p.length === 2 && p.every(inkNum))) return null;
  const { tool, c, w, key } = s;
  if (tool !== "text") return { tool, c, w, key, pts: s.pts.map(([x, y]) => [x, y]) };
  return typeof s.text === "string" && s.text.trim() && s.text.length <= 5000 ? { tool, c, w, key, pts: [[...s.pts[0]]], text: s.text } : null;
}

// ---------- the rubber: whole strokes, or the stretch of a stroke under it; a text whole ----------
function inkNear([ax, ay], [bx, by], [cx, cy]) {           // how far c is from the segment ab
  const dx = bx - ax, dy = by - ay, t = dx || dy ? clamp(((cx - ax) * dx + (cy - ay) * dy) / (dx * dx + dy * dy), 0, 1) : 0;
  return Math.hypot(ax + t * dx - cx, ay + t * dy - cy);
}
function inkThin(pts, tol = .15) {                        // (Douglas–Peucker: the points a line through the rest keeps within tol)
  if (pts.length < 3) return pts;
  const keep = new Uint8Array(pts.length);
  keep[0] = keep[pts.length - 1] = 1;
  (function span(a, b) {
    let far = tol, k = -1;
    for (let i = a + 1; i < b; i++) { const d = inkNear(pts[a], pts[b], pts[i]); if (d > far) { far = d; k = i; } }
    if (k > 0) { keep[k] = 1; span(a, k); span(k, b); }
  })(0, pts.length - 1);
  return pts.filter((_, i) => keep[i]);
}
const inkHits = (pts, c, r) => pts.length === 1 ? Math.hypot(pts[0][0] - c[0], pts[0][1] - c[1]) < r : pts.some((p, k) => k && inkNear(pts[k - 1], p, c) < r);
function inkCut(pts, [cx, cy], r) {                        // the runs of a stroke left outside a circle
  const out = [], inside = ([x, y]) => Math.hypot(x - cx, y - cy) < r;
  let run = inside(pts[0]) ? null : [pts[0]];
  for (let k = 1; k < pts.length; k++) {
    const [ax, ay] = pts[k - 1], [bx, by] = pts[k], dx = bx - ax, dy = by - ay, A = dx * dx + dy * dy;
    const B = 2 * ((ax - cx) * dx + (ay - cy) * dy), C = (ax - cx) ** 2 + (ay - cy) ** 2 - r * r, D = B * B - 4 * A * C;
    const at = t => [ax + t * dx, ay + t * dy];
    if (!A || D <= 0) { if (run) run.push(pts[k]); else if (!inside(pts[k])) run = [pts[k]]; continue; }
    const t1 = (-B - Math.sqrt(D)) / (2 * A), t2 = (-B + Math.sqrt(D)) / (2 * A);
    if (t2 <= 0 || t1 >= 1) { if (run) run.push(pts[k]); else run = [pts[k]]; continue; }
    if (run && t1 > 0) { run.push(at(t1)); out.push(run); }
    run = t2 < 1 ? [at(t2), pts[k]] : null;
  }
  if (run) out.push(run);
  const long = p => p.reduce((l, q, k) => k ? l + Math.hypot(q[0] - p[k - 1][0], q[1] - p[k - 1][1]) : 0, 0);
  return out.filter(p => long(p) > 0.5);
}
const inkRadius = g => INK_WIDTHS.erase[INK.erase.w] / g.s;
function inkErase(g, [x, y]) {
  const { ink, step } = g, r = inkRadius(g);
  let changed = false;
  for (const s of [...ink.strokes]) {
    const o = g.at[s.key];
    if (!o) continue;
    let rest = [];
    if (s.tool === "text") {
      const el = $(`[data-n="${s.n}"]`, g.inner._tx);
      if (!el || Math.hypot(clamp(x, el.offsetLeft, el.offsetLeft + el.offsetWidth) - x, clamp(y, el.offsetTop, el.offsetTop + el.offsetHeight) - y) >= r) continue;
    } else {
      const c = [x - o[0], y - o[1]], reach = r + s.w / 2;
      if (!inkHits(s.pts, c, reach)) continue;
      if (INK.emode === "part" && s.pts.length > 1) rest = inkCut(s.pts, c, reach).map(pts => ({ ...s, pts }));
    }
    ink.strokes.splice(ink.strokes.indexOf(s), 1, ...rest);
    if (step.add.includes(s)) step.add.splice(step.add.indexOf(s), 1); else step.del.push(s);
    step.add.push(...rest);
    changed = true;
  }
  return changed;
}
function inkRing(ev, on) {                                 // (the rubber's circle, under the pointer)
  const r = INK.ring;
  if (!r) return;
  r.hidden = !(on && INK.open && INK.tool === "erase");
  if (r.hidden) return;
  const d = 2 * INK_WIDTHS.erase[INK.erase.w];
  r.style.cssText = `width:${d}px;height:${d}px;translate:${ev.clientX - d / 2}px ${ev.clientY - d / 2}px`;
}

// ---------- text: a box typed into where the text tool taps, and what it taps edited or dragged ----------
function inkTextStyle() {                                  // (the text tool's colour and size, on the text being typed)
  const e = INK.edit;
  if (!e) return;
  e.c = INK_COLOURS.text[INK.text.c];
  e.w = INK_WIDTHS.text[INK.text.w];
  Object.assign(e.el.style, { color: e.c, fontSize: `${e.w}px` });
}
function inkTextOpen(sheet, p, from = null) {
  const inner = sheet.firstElementChild, at = inner._at, key = from ? from.key : inkPartAt(at, p[1]), o = at[key];
  if (!o) return;
  if (from) INK.text = { c: Math.max(0, INK_COLOURS.text.indexOf(from.c)), w: Math.max(0, INK_WIDTHS.text.indexOf(from.w)) };
  const w = INK_WIDTHS.text[INK.text.w], el = document.createElement("div");
  const e = INK.edit = { el, sheet, ink: inkOf(sheet), from, key, x: from ? from.pts[0][0] : p[0] - o[0] - 2, y: from ? from.pts[0][1] : p[1] - o[1] - .65 * w };
  el.className = "ink-text ink-edit";
  try { el.contentEditable = "plaintext-only"; } catch { el.contentEditable = "true"; }
  el.textContent = from?.text ?? "";
  el.style.cssText = inkTextCss([e.x, e.y], o, "", w);
  inkTextStyle();
  inner.appendChild(el);
  if (from) inkDraw(sheet);
  el.addEventListener("focusout", () => { if (INK.edit === e) inkTextDone(); });
  el.addEventListener("keydown", ev => { if (ev.key === "Escape") { ev.stopPropagation(); el.blur(); } });
  el.focus();
  getSelection().selectAllChildren(el);
  getSelection().collapseToEnd();
  inkBar();
}
function inkTextDone() {
  const e = INK.edit;
  if (!e) return;
  INK.edit = null;
  const text = e.el.innerText.replace(/\s+$/, ""), f = e.from;
  e.el.remove();
  let step = null;
  if (!text.trim()) step = f && { add: [], del: [f] };
  else if (!f || f.text !== text || f.c !== e.c || f.w !== e.w) {
    step = { add: [{ n: f ? f.n : ++inkSeq, tool: "text", c: e.c, w: e.w, key: e.key, pts: [[e.x, e.y]], text }], del: f ? [f] : [] };
  }
  if (step) { inkApply(e.ink, step); inkDo(e.ink, step); }
  inkDraw(e.sheet);
  inkBar();
}
function inkTextStart(g, ev) {
  g.p = inkPoint(g, ev);
  g.xy = [ev.clientX, ev.clientY];
  g.typing = !!INK.edit;
  inkTextDone();                                           // (a tap off the text being typed ends it)
  const near = b => ev.clientX >= b.left - 4 && ev.clientX <= b.right + 4 && ev.clientY >= b.top - 4 && ev.clientY <= b.bottom + 4;
  g.el = $$(".ink-text", g.inner._tx).findLast(el => near(el.getBoundingClientRect()));
  g.hit = g.el && g.ink.strokes.find(s => s.n === +g.el.dataset.n);
}
function inkTextEnd(g) {
  if (g.hit && g.d) {
    const [x, y] = g.hit.pts[0], step = { add: [{ ...g.hit, pts: [[x + g.d[0], y + g.d[1]]] }], del: [g.hit] };
    inkApply(g.ink, step);
    inkDo(g.ink, step);
  } else if (g.hit && !g.moved) return inkTextOpen(g.sheet, null, g.hit);
  else if (!g.moved && !g.typing) return inkTextOpen(g.sheet, g.p);
  inkDraw(g.sheet);
}

// ---------- drawing: a pointer down on a sheet while Draw is open ----------
let inkG = null;                                           // (the stroke, erasing or text tap going on)
let inkFingerStep = null;                                  // (a finger's last stroke and when it began: a palm's, if the pencil comes)
function inkPoint(g, ev) {
  const [r, s] = inkScale(g.inner);
  g.s = s;
  return [(ev.clientX - r.left) / s, (ev.clientY - r.top) / s];
}
function inkStart(ev, sheet, passive) {
  const inner = sheet.firstElementChild, ink = inkOf(sheet);
  if (!inner._ink?.isConnected) inkDraw(sheet);
  if (!inner._ink) return;
  const g = inkG = { id: ev.pointerId, type: ev.pointerType, sheet, inner, ink, at: inner._at, t0: performance.now(), passive };
  INK.last = ink;
  if (INK.card) { INK.card = false; inkBar(); }
  if (!passive) try { sheet.setPointerCapture(ev.pointerId); } catch {}
  if (INK.tool === "text") { g.text = true; return inkTextStart(g, ev); }
  const p = inkPoint(g, ev);
  if (INK.tool === "erase") { g.step = { add: [], del: [] }; g.p = p; inkRing(ev, true); if (inkErase(g, p)) inkDraw(sheet); return; }
  const key = inkPartAt(g.at, p[1]), o = g.at[key], { c, w } = INK[INK.tool];
  g.stroke = { n: ++inkSeq, tool: INK.tool, c: INK_COLOURS[INK.tool][c], w: INK_WIDTHS[INK.tool][w], key, pts: [[p[0] - o[0], p[1] - o[1]]] };
  g.path = document.createElementNS("http://www.w3.org/2000/svg", "path");
  for (const [k, v] of [["stroke", g.stroke.c], ["stroke-width", g.stroke.w], ["d", inkPath(g.stroke.pts, o)]]) g.path.setAttribute(k, v);
  inner._ink.children[INK.tool === "hl" ? 0 : 1].appendChild(g.path);
}
function inkMove(g, ev) {
  if (g.text) {                                            // (a tap that moves is a drag: of a text, or a finger's scroll)
    const dx = ev.clientX - g.xy[0], dy = ev.clientY - g.xy[1];
    g.moved ||= Math.hypot(dx, dy) >= 6;
    if (g.moved && g.hit && !g.passive) { g.d = [dx / g.s, dy / g.s]; g.el.style.translate = `${g.d[0]}px ${g.d[1]}px`; }
    return;
  }
  const p = inkPoint(g, ev);
  if (g.step) {                                            // (the rubber swept between the points it was seen at)
    const n = Math.max(1, Math.ceil(Math.hypot(p[0] - g.p[0], p[1] - g.p[1]) / (inkRadius(g) / 2)));
    let changed = false;
    for (let k = 1; k <= n; k++) changed = inkErase(g, [g.p[0] + (p[0] - g.p[0]) * k / n, g.p[1] + (p[1] - g.p[1]) * k / n]) || changed;
    g.p = p;
    if (changed) inkDraw(g.sheet);
    return;
  }
  const o = g.at[g.stroke.key], pts = g.stroke.pts, q = [p[0] - o[0], p[1] - o[1]], last = pts.at(-1);
  if (Math.hypot(q[0] - last[0], q[1] - last[1]) * g.s >= 1) pts.push(q);   // (a point a screen pixel or more on)
}
function inkEnd(keep = true) {
  const g = inkG;
  inkG = null;
  if (!g) return;
  if (g.text) { if (keep) inkTextEnd(g); else inkDraw(g.sheet); return inkBar(); }
  if (g.step) inkDo(g.ink, g.step);
  else if (keep) {
    const step = { add: [g.stroke], del: [] };
    g.stroke.pts = inkThin(g.stroke.pts);
    g.ink.strokes.push(g.stroke);
    inkDo(g.ink, step);
    inkFingerStep = g.type === "touch" ? { ink: g.ink, step, t0: g.t0 } : null;
  }
  inkDraw(g.sheet);
  inkBar();
}
function inkPencil() {                                     // (the first touch of a pencil: fingers scroll from now on)
  INK.pencil = true;
  if (inkG?.type === "touch") inkEnd(false);
  const f = inkFingerStep;
  if (f && performance.now() - f.t0 < 1000 && f.ink.done.at(-1) === f.step) { f.ink.done.pop(); inkApply(f.ink, f.step, true); inkRedraw(); }
  inkFingerStep = null;
  inkOn();
}
const inkSheetAt = t => INK.open && t.closest?.(".sheet[data-q]") && !t.closest("button:not(.q-opt), a, input, .ink-edit") ? t.closest(".sheet[data-q]") : null;
document.addEventListener("pointerdown", ev => {           // (after zoom.js's: it sees every finger, for a pinch)
  const sheet = inkSheetAt(ev.target);
  if (!sheet) return;
  if (ev.pointerType === "pen" && !INK.pencil) inkPencil();
  let passive = false;
  if (ev.pointerType === "touch") {
    if (inkG?.type === "touch") inkEnd(false);             // (a second finger: a pinch or a scroll, not a stroke)
    if (inkG || zgTouches.size > 1) return;
    if (!inkFingers()) { if (INK.tool !== "text") return; passive = true; }   // (a finger's tap still places a text; its drag scrolls)
  } else {
    if (ev.pointerType === "mouse" && ev.button !== 0) return;
    if (inkG?.type === "touch") inkEnd(false);             // (a palm's stroke as the pencil comes down)
    if (inkG) return;                                      // (the mouse as the pencil draws, or the pencil as the mouse does)
  }
  if (!passive) {
    ev.preventDefault();
    ev.stopPropagation();                                  // (not zoom.js's drag of a zoomed question)
  }
  inkStart(ev, sheet, passive);
}, true);
document.addEventListener("pointermove", ev => {
  const g = inkG?.id === ev.pointerId ? inkG : null;
  if (g) {
    const all = ev.getCoalescedEvents?.();
    for (const e of all?.length ? all : [ev]) inkMove(g, e);
    if (g.stroke) g.path.setAttribute("d", inkPath(g.stroke.pts, g.at[g.stroke.key]));
  }
  inkRing(ev, g ? !!g.step : !inkG && ev.pointerType !== "touch" && !!inkSheetAt(ev.target));
}, true);
document.addEventListener("pointerup", ev => {
  if (inkG?.id === ev.pointerId) inkEnd();
  if (ev.pointerType !== "mouse") inkRing(ev, false);
}, true);
document.addEventListener("pointercancel", ev => {
  if (inkG?.id === ev.pointerId) inkEnd(inkG.type !== "touch");
  inkRing(ev, false);
}, true);
// Safari scrolls under a pencil as under a finger, whatever touch-action says: its touches are held, and a palm's
// while the pencil draws
for (const type of ["touchstart", "touchmove"]) document.addEventListener(type, ev => {
  if (inkSheetAt(ev.target) && ([...ev.changedTouches].some(t => t.touchType === "stylus") || inkG?.type === "pen")) ev.preventDefault();
}, { passive: false });
for (const type of ["click", "dblclick"]) document.addEventListener(type, ev => {   // (an option is not chosen, nor the question zoomed, by drawing on it)
  if (inkSheetAt(ev.target)) { ev.preventDefault(); ev.stopPropagation(); }
}, true);
document.addEventListener("mousedown", ev => {             // (the text being typed keeps the focus as the bar is used,
  if (INK.edit && (ev.target.closest?.(".ink-anchor") || inkSheetAt(ev.target))) ev.preventDefault();   //  and from a touch's mousedown after the tap that opened it)
}, true);
const INK_KEYS = { p: "pen", h: "hl", t: "text", r: "erase" };
addEventListener("keydown", ev => {
  const k = ev.key.toLowerCase();
  if (!INK.anchor || inkG || ev.defaultPrevented || ev.altKey) return;
  if (ev.ctrlKey || ev.metaKey) {
    if (!INK.open || !(k === "z" || k === "y") || ev.target.closest?.(TYPED_IN)) return;
    ev.preventDefault();
    return inkUndo(k === "y" || ev.shiftKey);
  }
  if (!keysOn(ev, INK.area.closest('[aria-modal="true"]'))) return;
  if (INK_KEYS[k]) {
    ev.preventDefault();
    if (INK_KEYS[k] !== "text") inkTextDone();
    INK.tool = INK_KEYS[k];
    INK.card = false;
    if (INK.open) return inkOn();
    INK.open = true;
    inkOn();
    return dispatchEvent(new Event("inkopen"));
  }
});
addEventListener("keydown", ev => {                        // (Esc: the tool's card, then Draw, before the page's own Esc)
  if (ev.key !== "Escape" || !INK.open || $(".pop-layer") || $("#layer").innerHTML || ev.target.closest?.(TYPED_IN)) return;
  ev.stopImmediatePropagation();
  if (INK.card) { INK.card = false; return inkBar(); }
  $('.ink-anchor [data-ink="open"]').click();
}, true);

// ---------- the Draw button and its bar ----------
function inkOn() {                                         // (what the open state changes on the page)
  const root = document.documentElement;
  root.classList.toggle("ink-open", INK.open);
  root.classList.toggle("ink-finger", INK.open && inkFingers());
  if (INK.open) root.dataset.inkTool = INK.tool; else delete root.dataset.inkTool;
  if (INK.ring && !(INK.open && INK.tool === "erase")) INK.ring.hidden = true;
  inkBar();
}
function inkBar() {
  const a = INK.anchor;
  if (!a) return;
  const last = INK.last, was = $(".ink-card", a)?.dataset.of, of = INK.card === "more" ? "more" : INK.tool;
  const btn = (act, ic, name, { v, on, ok = true, dot } = {}) => `<button class="iconbtn ink-t" data-ink="${act}"${v ? ` data-v="${v}"` : ""} aria-label="${name}" title="${name}"${on == null ? "" : ` aria-pressed="${on}"`}${ok ? "" : " disabled"}>${icon(ic)}${dot ? `<svg class="ink-tdot" viewBox="0 0 22 22" aria-hidden="true"><circle cx="11" cy="11" r="11" fill="var(--base)"/><circle cx="11" cy="11" r="8" fill="${dot}"/></svg>` : ""}</button>`;
  const tool = (v, ic, name) => btn("tool", ic, name, { v, on: INK.tool === v, dot: INK_COLOURS[v]?.[INK[v].c] });
  const sep = '<span class="ink-sep"></span>';
  let items = [iconbtn("draw", "Draw", 'data-ink="open"')];
  if (INK.open) {
    const tools = [tool("pen", "pen", "Pen"), tool("hl", "highlight", "Highlighter"), tool("text", "text", "Text"), tool("erase", "erase", "Rubber"),
      btn("more", "more", "More", { on: INK.card === "more" }), sep,
      btn("undo", "undo", "Undo", { ok: !!last?.done.length }), btn("redo", "redo", "Redo", { ok: !!last?.undone.length })];
    const close = iconbtn("x", "Stop drawing", 'data-ink="open"');
    items = INK.corner === "br" ? [...tools, sep, close] : [close, sep, ...tools];
  }
  keepingFocus(a, () => {
    a.innerHTML = `<div class="ink-bar"${INK.open ? ' role="toolbar" aria-label="Drawing tools"' : ""}>${items.join("")}</div>${INK.open && INK.card ? (INK.card === "more" ? inkMore() : inkCard()) : ""}`;
  });
  const card = $(".ink-card", a), b = card && $(INK.card === "more" ? '[data-ink="more"]' : `[data-ink="tool"][data-v="${INK.tool}"]`, a);
  if (card) {
    card.dataset.of = of;
    if (was === of) card.style.animation = "none";        // (the same card drawn again: no pop-in)
    card.style.top = `${clamp(b.offsetTop + b.offsetHeight / 2 - card.offsetHeight / 2, 0, a.firstElementChild.offsetHeight - card.offsetHeight)}px`;
  }
  INK.area?.style.setProperty("--ink-h", `${a.firstElementChild.offsetHeight}px`);   // (ink.css: the bar taking no room in the area, the open area as tall as it)
}
const inkDrawn = () => $$(".sheet[data-q]", INK.area).map(inkOf).filter(ink => ink.strokes.length);   // (the area's: a paper's every question)
const inkMore = () => `<div class="pop ink-card">${state.page === "practice" ? switchHtml('data-ink="spaces"', INK.spaces, "Expand answer spaces") : ""}${INK.pencil ? switchHtml('data-ink="finger"', INK.finger, "Draw with finger") : ""}
  <div class="pop-list pop-sep"><button class="pop-item danger" data-ink="clear"${inkDrawn().length ? "" : " disabled"}>${icon("trash")}<span>Clear all</span></button></div></div>`;
function inkCard() {
  const t = INK.tool, { c, w } = INK[t];
  const sizes = (label, names, glyph) => `<div class="tabs full" role="radiogroup" aria-label="${label}">${INK_WIDTHS[t].map((n, k) =>
    `<button role="radio" data-ink="width" data-v="${k}" aria-checked="${k === w}" aria-label="${names[k]}" title="${names[k]}">${glyph(n, k)}</button>`).join("")}</div>`;
  if (t === "erase") {
    const mode = (v, ic, l) => `<button class="pop-item" data-ink="emode" data-v="${v}" aria-current="${INK.emode === v}">${icon(ic)}<span>${l}</span></button>`;
    return `<div class="pop ink-card"><div class="pop-list">${mode("whole", "erase", "Line rubber")}${mode("part", "cut", "Partial rubber")}</div>
      ${sizes("Size", ["Small", "Medium", "Large"], (n, k) => `<i class="ink-sz" style="width:${[8, 13, 19][k]}px;height:${[8, 13, 19][k]}px"></i>`)}</div>`;
  }
  const dots = `<div class="ink-dots" role="radiogroup" aria-label="Colour">${INK_COLOURS[t].map((col, k) =>
    `<button class="ink-dot" role="radio" data-ink="colour" data-v="${k}" aria-checked="${k === c}" aria-label="Colour ${k + 1}"><i style="background:${col}"></i></button>`).join("")}</div>`;
  const glyph = t === "text" ? n => `<span class="ink-a" style="font-size:${Math.round(n * 1.1)}px">A</span>`
    : n => `<i class="ink-w" style="height:${Math.max(1, Math.round(n * (t === "hl" ? .7 : 2)))}px${t === "hl" ? `;background:${INK_COLOURS.hl[c]}` : ""}"></i>`;
  return `<div class="pop ink-card">${dots}${t === "text" ? sizes("Size", ["Extra small", "Small", "Medium", "Large", "Extra large"], glyph)
    : sizes("Width", ["Extra thin", "Thin", "Medium", "Thick", "Extra thick"], glyph)}</div>`;
}
document.addEventListener("click", ev => {
  const b = ev.target.closest?.(".ink-anchor [data-ink]");   // (not a card's picture, data-ink too)
  if (b && inkG?.type === "pen") return;                 // (a palm on the bar as the pencil draws)
  if (!b) { if (INK.card && !ev.target.closest?.(".ink-anchor")) { INK.card = false; inkBar(); } return; }
  const v = b.dataset.v;
  switch (b.dataset.ink) {
    case "open": inkTextDone(); INK.open = !INK.open; INK.card = false; if (!INK.open) inkEnd(); inkOn(); return dispatchEvent(new Event("inkopen"));   // (Practice's answer spaces)
    case "tool": if (v !== "text") inkTextDone(); INK.card = INK.tool === v && INK.card !== "tool" && "tool"; INK.tool = v; break;
    case "colour": INK[INK.tool].c = +v; inkTextStyle(); break;
    case "width": INK[INK.tool].w = +v; inkTextStyle(); break;
    case "emode": INK.emode = v; break;
    case "more": INK.card = INK.card !== "more" && "more"; break;
    case "finger": INK.finger = b.checked; break;
    case "spaces": INK.spaces = b.checked; store.set("ink-spaces", INK.spaces); inkOn(); return dispatchEvent(new Event("inkopen"));
    case "undo": case "redo": return inkUndo(b.dataset.ink === "redo");
    case "clear": {
      const [ink, ...rest] = inkDrawn(), clear = i => ({ add: [], del: [...i.strokes] });
      INK.card = false;
      if (ink) { const step = { ...clear(ink), also: rest.map(i => [i, clear(i)]) }; inkApply(ink, step); inkDo(ink, step); }
      return inkRedraw();
    }
  }
  inkOn();
});

// Where the button goes: the first area of INK_AREAS on the page with a question in it, at its corner (ink.css holds it
// there as the area scrolls); none, and drawing ends. A question sheet drawn (again) gets its ink.
function inkMount() {
  inkSoon = 0;
  let area = null, corner = "br";
  for (const [sel, c] of INK_AREAS) { area = $$(sel).find(el => $(".sheet[data-q]", el)); if (area) { corner = c; break; } }
  if (!area) {
    INK.anchor?.remove();
    INK.ring?.remove();
    INK.anchor = INK.ring = INK.area = null;
    if (INK.open) { INK.open = false; inkTextDone(); inkEnd(false); inkOn(); }
  } else {
    const host = area.closest(".b-modal") || document.body, last = INK.last, fresh = INK.anchor?.parentElement !== area;
    if (fresh) {
      INK.anchor?.remove();
      INK.anchor = Object.assign(document.createElement("div"), { className: "ink-anchor" });
      INK.anchor.dataset.corner = corner;
      corner === "br" ? area.append(INK.anchor) : area.prepend(INK.anchor);
    }
    if (INK.ring?.parentElement !== host) {
      INK.ring?.remove();
      INK.ring = host.appendChild(Object.assign(document.createElement("div"), { className: "ink-ring", hidden: true }));
    }
    INK.area = area;
    INK.corner = corner;
    if (!$$(".sheet[data-q]").some(s => inkOf(s) === last)) INK.last = inkOf($(".sheet[data-q]", area));   // (undo for the question shown)
    if (fresh || INK.last !== last) inkBar();              // (not at every change of the page: the bar is one)
  }
  for (const s of $$(".sheet[data-q], .sheet[data-ink]")) {   // (drawn again, or drawn on since: a card's picture behind Browse's window)
    const inner = s.firstElementChild, ink = inks.get(inkKey(s));
    if (!inner._ink?.isConnected || inner._of !== ink || inner._v !== ink?.v) inkDraw(s);
  }
}
let inkSoon = 0;
new MutationObserver(recs => {                             // (not the ink's own changes: its strokes, texts and bar)
  if (!inkSoon && recs.some(r => !r.target.closest?.(".ink, .ink-tx, .ink-edit, .ink-anchor"))) inkSoon = requestAnimationFrame(inkMount);
}).observe(document.body, { childList: true, subtree: true });
onRoute(() => { inkTextDone(); INK.open = false; INK.card = false; inkEnd(false); inkOn(); });
