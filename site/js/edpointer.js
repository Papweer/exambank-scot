// The editor's pointer (docs/site/editor.md): a click or tap picks, a second one goes in, a press and move drags
// what is picked (dropped into the sheet and cell under the pointer), a rectangle drawn on the paper picks what it
// holds, a handle resizes or turns, a long press or right click opens the menu; the page scrolls with a drag near
// the screen's edge. Two fingers zoom (zoom.js), which ends a press; a second finger held during a drag keeps it straight.
let edPress = null, edLastTap = null, edLongTimer = null;
function edPointerDown(ev) {
  if (zoomPinch()) return;                                  // (two fingers: zoom.js's pinch)
  if (ev.pointerType === "touch" && edPress?.drag && !edPress.resize && ev.pointerId !== edPress.id) { edPress.hold = ev.pointerId; return; }   // (a second finger held while dragging: a straight line)
  if (ev.button > 0 || ED.showOrig) return;
  if (ED.arming) {                                          // the thing to add goes where the press is (a finger: on lifting, as a
    const sheet = ev.target.closest(".ed-sheet");          //  scroll may follow)
    if (!sheet || ev.target.closest(".ed-addsecs")) return;
    edPress = { x: ev.clientX, y: ev.clientY, id: ev.pointerId, type: ev.pointerType || "mouse", sf: sheet._sf, place: true };
    if (edPress.type !== "touch") ev.preventDefault();
    return;
  }
  if (ev.target.closest(".ed-float, .answer-opt, button, a, input, select")) return;
  const hold = () => $("#ed-canvas").setPointerCapture(ev.pointerId);   // (the sheets drawn again under it: WebKit never sends the lift of a
  const focused = document.activeElement;                   //  finger whose element goes, so the canvas holds it; the canvas has the
  if (focused && focused !== document.body && !focused.closest("#ed-canvas")) { hold(); focused.blur(); }   //  keys: a button or field lets go of them)
  if (ET) {                                                 // typing: on the text, the caret; anywhere else, the typing ends
    if (ev.target.closest(".ed-ce")) return;                // (the browser's own caret and selection)
    const sh = ev.target.closest(".ed-sheet");
    if (sh && txOnText(sh._sf, ev)) {                       // (beside the copy's lines, still on the text: a formula, or nothing)
      if (txFormulaAt(ev.clientX, ev.clientY)) ev.preventDefault();
      return;
    }
    hold();
    txEnd({ quiet: true });
  }
  if (!ev.target.isConnected) {                             // (the typing ended or a field let go: the sheets drawn again, the press found
    const target = document.elementFromPoint(ev.clientX, ev.clientY);   //  on them as they are now, so it picks at once)
    if (target) ev = new Proxy(ev, { get: (o, k) => k === "target" ? target : typeof o[k] === "function" ? o[k].bind(o) : o[k] });
  }
  const sheet = ev.target.closest(".ed-sheet"), type = ev.pointerType || "mouse";
  const base = { x: ev.clientX, y: ev.clientY, type, id: ev.pointerId, shift: ev.shiftKey || ED.mods.add, mod: ev.ctrlKey || ev.metaKey, t: Date.now() };
  if (!sheet) { edPress = { ...base, sf: null }; return; }
  if (ev.target.closest(".ed-sp") && spPress(ev, base)) return;   // (an answer space: edspace.js)
  const sf = sheet._sf, at = edAt(sf, ev);
  const tb = tbPointerDown(ev, sf, at, base);               // (a picked table's lines, bars and cells first: edtables.js)
  if (tb === true) return;
  const handle = ev.target.closest(".ed-h");
  if (handle && edOne()) { ev.preventDefault(); return edResizeStart(sf, at, handle.dataset.h, base); }
  const onSel = tb === "move" || (!!ev.target.closest(".ed-selbox") && !base.shift);
  let hit = onSel ? null : edPick(sf, at, { deep: base.mod });
  if (!onSel && !hit && ED.inside) { ED.inside = null; hit = edPick(sf, at, { deep: base.mod }); }   // (a click outside the group gone into)
  edPress = { ...base, sf, at, hit, onSel, drag: false, band: false };
  if (type !== "touch") {                                   // (a mouse or pen picks at once; a finger on lifting, as a scroll may follow)
    if (hit && base.shift) edToggle(hit);
    else if (hit && !edPicked(hit)) { ED.inside = hit.parent ? { fk: hit.fk, id: hit.parent } : null; edSelect({ fk: hit.fk, id: hit.id }, { keepInside: true }); }
    if (hit || onSel) ev.preventDefault();
  } else {
    edLongTimer = setTimeout(() => edLongPress(), ED_LONG);
  }
}
function edCancelPress() { clearTimeout(edLongTimer); edPress = null; document.body.classList.remove("ed-dragging"); }
function edLongPress() {                                    // a finger held still: the menu (on a thing), or a rectangle (on the paper)
  const p = edPress;
  if (!p || p.drag || !p.sf) return;
  navigator.vibrate?.(8);
  const cands = edCands(p.sf, p.at);
  if (cands.length || p.onSel) { edPress = null; return edMenu(p.sf, p.at, p.x, p.y); }
  p.band = true; p.bandAt = p.at;
  edBandDraw(p, p.at);
}
function edPointerMove(ev) {
  if (spDrag) return;                                       // (an answer space dragged: edspace.js)
  if (zoomPinch()) return;
  const p = edPress;
  if (ED.arming && ev.pointerType === "mouse") {            // (where the thing to add would go, shown as the mouse moves)
    const sheet = ev.target.closest?.(".ed-sheet");
    return edAddGhost(sheet?._sf, sheet && edAddAt(sheet._sf, ev.clientX, ev.clientY));
  }
  if (p?.place) { if (Math.hypot(ev.clientX - p.x, ev.clientY - p.y) > (ED_DRAG[p.type] ?? 4)) edPress = null; return; }   // (moved: a scroll)
  if (!p) {                                                 // (a mouse over the paper: what a click would pick, outlined;
    if (ev.pointerType !== "mouse" || ED.showOrig || !(ev.target instanceof Element) || edFrame()?.k !== 1) return;   //  over a picked group, its part under the pointer; none mid-zoom;
    const sheet = ev.target.closest(".ed-sheet");                                                 //  a move over no element: nothing)
    let b = null;
    if (sheet && !ev.target.closest(".ed-float, .ed-h")) {
      const sf = sheet._sf, at = edAt(sf, ev), one = edOne();
      if (ev.target.closest(".ed-selbox")) { const sb = one && edBoxOf(sf, one); b = sb && edPartUnder(sf, at, sb); }
      else b = edPick(sf, at, { deep: ev.ctrlKey || ev.metaKey });
    }
    if ((b?.id ?? null) !== (ED.hover?.id ?? null) || (b?.fk ?? null) !== (ED.hover?.fk ?? null)) { ED.hover = b && { fk: b.fk, id: b.id }; edOverlay(); }
    return;
  }
  if (ev.pointerId !== p.id) return;                        // (another finger: only the one that pressed counts)
  if (p.tb) return tbPointerMove(ev);
  if (p.resize) return edResizeMove(p, ev);
  const dx = ev.clientX - p.x, dy = ev.clientY - p.y;
  if (p.band) return edBandDraw(p, edAt(p.sf, ev));
  if (!p.drag) {
    if (Math.hypot(dx, dy) < (ED_DRAG[p.type] ?? 4)) return;
    clearTimeout(edLongTimer);
    if (!p.sf) { edPress = null; return; }
    const canDrag = p.type === "touch" ? p.onSel : (p.onSel || (p.hit && edPicked(p.hit)));
    if (!canDrag) {
      if (p.type !== "touch" && !p.hit) { p.band = true; p.bandAt = p.at; return edBandDraw(p, edAt(p.sf, ev)); }   // (a mouse on the paper: a rectangle)
      edPress = null; return;                               // (a finger: the page scrolls)
    }
    edDragStart(p);
  }
  edDragMove(p, ev, dx, dy);
}
function edPointerUp(ev) {
  if (zoomPinch()) return;
  if (edPress && ev.pointerId !== edPress.id) { if (edPress.hold === ev.pointerId) edPress.hold = null; return; }   // (the held finger lifted)
  clearTimeout(edLongTimer);
  const p = edPress;
  edPress = null;
  document.body.classList.remove("ed-dragging");
  if (!p) return;
  if (p.place) { const kind = ED.arming, at = edAddAt(p.sf, ev.clientX, ev.clientY); edArm(null); return at && edAdd(kind, at); }
  if (p.tb) return tbPointerUp(ev, p);
  if (p.resize) return edCommit();
  if (p.band) return edBandEnd(p);
  if (p.drag) return edDragEnd(p);
  if (!p.sf) { if (ED.sels.length || ED.inside) { ED.inside = null; edSelect([]); } return; }
  const now = Date.now(), target = p.onSel ? edOne() : p.hit;
  const twice = edLastTap && now - edLastTap.t < ED_DBL && Math.hypot(ev.clientX - edLastTap.x, ev.clientY - edLastTap.y) < 24 && edLastTap.id === target?.id, dbl = twice && !!target;
  edLastTap = twice ? null : { t: now, x: ev.clientX, y: ev.clientY, id: target?.id };
  const cell = !p.shift && (twice || ED.cellSel) && ptCellAt(p.sf, p.at);   // (in a marking row's cell, nothing there: the cell;
  if (cell) return twice || !ptSameCell(cell, ED.cellSel) ? ptPickCell(cell) : ptTypeInCell();   //  a click on it picked, typing in it)
  const mk = !p.shift && target && edMarksSlot(p.sf, target);   // (a part's printed marks: − n + over them; a double click too)
  if (mk) {
    if (!p.onSel && p.type === "touch") { ED.inside = target.parent ? { fk: target.fk, id: target.parent } : null; edSelect({ fk: target.fk, id: target.id }, { keepInside: true }); }
    return dtMarksAt(mk.rect, mk.key);
  }
  if (dbl) {
    const b = edBoxOf(p.sf, target);
    if (b?.o.t === "text" && txFormulaAt(ev.clientX, ev.clientY)) return;   // (a formula in it: the formula)
    return b && edOpenObj(b, p.at, "word");
  }
  if (p.onSel) {                                            // a click on what was already picked
    const one = edOne(), b = one && edBoxOf(p.sf, one);
    if (!b) return;
    if (b.o.t === "table" && tbPickCellAt(p.sf, p.at)) return;   // (a table: the cell under the pointer)
    if (b.o.t === "text") {                                  // (a text: typing, where it was clicked; a formula in it: the formula)
      if (txFormulaAt(ev.clientX, ev.clientY)) return;
      return edKind(b.o) === "Formula" ? txFormula({ ref: one }) : txBegin(one, p.at);
    }
    const part = edPartUnder(p.sf, p.at, b);               // (a group: its part under the pointer)
    if (part) { ED.inside = { fk: b.fk, id: b.id }; return edSelect({ fk: part.fk, id: part.id }, { keepInside: true }); }
    return;
  }
  if (p.type === "touch") {                                 // (a finger picks on lifting)
    if (p.hit && p.shift) return edToggle(p.hit);
    if (p.hit) { ED.inside = p.hit.parent ? { fk: p.hit.fk, id: p.hit.parent } : null; return edSelect({ fk: p.hit.fk, id: p.hit.id }, { keepInside: true }); }
  }
  if (!p.hit && !p.shift) { ED.inside = null; ED.part = ptPartAt(p.sf, ev.clientY) || ED.part; edSelect([]); }   // (the paper: nothing picked, out of
}                                                           //  every group, the part it is in worked on)

// the printed marks a click is on: whose they are (a marked part, or a question of no parts) and where on the screen
function edMarksSlot(sf, ref) {
  const b = edBoxOf(sf, ref);
  if (b?.o.t !== "slot" || b.o.k !== "marks" || ED.showOrig || ptMcq()) return null;
  const key = b.o.part ?? "q";
  if (!edHasDetails(key) || ptLead(key)) return null;
  const r = sf.el.getBoundingClientRect(), left = r.left + b.x, top = r.top + b.y;
  return { key, rect: { left, top, right: left + b.w, bottom: top + b.h, width: b.w, height: b.h } };
}

// moving what is picked
function edDragStart(p) {
  p.drag = true;
  edScrolled(p);
  const sf = p.sf;
  sf.touched = true;                                        // (its things moved on the screen: edCanvas)
  const bs = ED.sels.map(r => edBoxOf(sf, r)).filter(Boolean);
  if (!bs.length) { p.drag = false; return; }
  const fr = sf.frames.find(f => f.fk === bs[0].fk);
  p.items = bs.map(b => ({ b, el: fr.el.querySelector(`[data-id="${b.id}"]`), o: b.o }));
  p.u = edUnion(bs);
  p.G = { u: p.u, t: edTargets(sf, bs), bl: bs.filter(b => b.bl?.length).map(b => b.bl[0]).sort((a, b) => a - b).slice(0, 1), orig: null };   // (the topmost text's first line)
  if (bs.length === 1) {                                    // (where the paper printed it, if it came from the paper)
    const was = edFind(edObjects(bs[0].fk, ED.orig), bs[0].id);
    if (was) p.G.orig = { dx: (was.x - bs[0].o.x) * sf.s, dy: (was.y - bs[0].o.y) * sf.s };   // (there or not: moved straight, it holds)
  }
  p.box = sf.over.querySelector(".ed-selbox");
  p.ones = [...sf.over.querySelectorAll(".ed-selone, .ed-tbsel, .ed-tbl, .ed-tbbar, .ed-tbcorner, .ed-tbadd")]   // (each picked thing's outline, a
    .map(el => ({ el, l: parseFloat(el.style.left), t: parseFloat(el.style.top) }));                            //  table's lines and bars: moved with it)
  p.room = edRoom(sf, ED.sels);                             // (never wholly off its page)
  p.box0 = p.box && { l: parseFloat(p.box.style.left), t: parseFloat(p.box.style.top) };
  ED.hover = null;
  sf.over.querySelector(".ed-hover")?.remove();
  document.body.classList.add("ed-dragging");
}
function edDragMove(p, ev, dx, dy) {
  const sc = edScrolled(p);
  dx += sc.x; dy += sc.y;
  const straight = ev.shiftKey || p.hold != null;           // (Shift, or a second finger held)
  if (straight) { if (Math.abs(dx) > Math.abs(dy)) dy = 0; else dx = 0; }
  const to = edDropUnder(p, ev), snapping = !to && ED.snap !== ev.altKey;
  edDropLight(p, to);
  p.G.lockX = dy === 0 && straight; p.G.lockY = dx === 0 && straight;
  const m = snapping ? edSnapMove(p.G, dx, dy) : { dx, dy };
  if (!to) {                                                // (over another part it goes as far as the pointer: its sheet takes it)
    m.dx = clamp(m.dx, -p.room.left, p.room.right);
    if (m.dy < -p.room.up) m.dy = -p.room.up;
  }
  const s = p.sf.s;
  p.dx = m.dx / s; p.dy = m.dy / s;
  for (const it of p.items) { it.el.style.left = `${it.o.x + p.dx}px`; it.el.style.top = `${it.o.y + p.dy}px`; }
  if (p.box) { p.box.style.left = `${p.box0.l + m.dx}px`; p.box.style.top = `${p.box0.t + m.dy}px`; }
  for (const o of p.ones) { o.el.style.left = `${o.l + m.dx}px`; o.el.style.top = `${o.t + m.dy}px`; }
  edGuides(p.sf, p.G, snapping ? m : { dx: m.dx, dy: m.dy });
  edSecLight(p, ev);                                        // (in a marking row: the section under the pointer)
}
// Dragged over another sheet (another part's, or its own part's question or marking), it goes into the frame under the
// pointer where it is let go: in a marking row, into the cell under the pointer (or the nearest); in a piece, into the
// cell of its table under the pointer, else onto the piece; there, as a paste goes, at the place between its rows nearest
// the pointer (edAddAt), what is under it moved down and the frame grown to hold it all, its texts fitted to the room
// there (edFitBlock); into a table's cells, each into the cell edCellShift gives, a block for each. A slot belongs to its
// part and an option to its letter, and what is inside a group is taken out first: picked with what goes, those go back
// where they were (a mark picked with them had kept them all in their part).
function edDropUnder(p, ev) {
  const from = p.items[0].b.fk, items = p.items.filter(it => it.o.t !== "slot" && it.o.role !== "option" && (edObjects(from).includes(it.o) || edCellOf(from, it.b.id)));
  if (!items.length) return null;
  const over = el => { const r = el.getBoundingClientRect(); return ev.clientX >= r.left && ev.clientX <= r.right && ev.clientY >= r.top && ev.clientY <= r.bottom; };
  let sf = ED.surfaces.find(x => over(x.el.closest(".ed-block") || x.el));   // (its heading too)
  const gap = f => { const r = f.el.getBoundingClientRect(); return Math.max(r.top - ev.clientY, ev.clientY - r.bottom, 0); };
  let fr = sf && sf.frames.reduce((a, f) => gap(f) < gap(a) ? f : a, sf.frames[0]);   // (between a sheet's frames: the nearest)
  if (!fr || fr.fk === from) return null;
  const b = fr.el.getBoundingClientRect();
  return { sf, fr, items, x: (ev.clientX - b.left) / sf.s, y: (ev.clientY - b.top) / sf.s, cx: ev.clientX, cy: ev.clientY };
}
function edDropLight(p, to) {                               // (its sheet over the others while it is dragged, the part it would go into lit,
  p.sf.el.classList.toggle("ed-dragfrom", !!to);            //  the place there shown as an add's is)
  if (p.to?.sf !== to?.sf) { p.to?.sf.el.classList.remove("ed-dropto"); to?.sf.el.classList.add("ed-dropto"); }
  edAddGhost(to?.sf ?? null, to && edDropAt(to));
  p.to = to;
}
function edDropInto(p, to) {                                // (as a paste at the pointer: the things as one block at the place there,
  const from = p.items[0].b.fk, here = edDropAt(to), base = p.sf.el.getBoundingClientRect(), s = p.sf.s;   //  fitted, what is under it moved down)
  if (!here) return edRefresh();
  const into = edDropCells(to, here, edCellOf(from, edPressed(p).b.id)?.c), blocks = new Map(), ids = [];
  for (const it of to.items) {
    const at = into(edCellOf(from, it.b.id)?.c);
    if (!blocks.has(at)) blocks.set(at, []);
    blocks.get(at).push({ id: it.b.id, x: (base.left + it.b.ox + (it.o.x + (p.dx || 0)) * s) / to.sf.s, y: (base.top + it.b.oy + (it.o.y + (p.dy || 0)) * s) / to.sf.s });
  }
  edChange(q => {
    for (const [at, placed] of blocks) {
      const objs = edTakeAway(q, placed.map(({ id }) => ({ fk: from, id })));
      objs.forEach((o, i) => Object.assign(o, { x: placed[i].x, y: placed[i].y }));
      const { w, h } = edFitBlock(objs, at.room, edStyle(at.fk, q), edStyle(from, q));
      ids.push(...edPut(q, { t: "group", w, h, children: objs }, h, at, true));
    }
    ED.sels = [];
  });
  edPlaced(here.fk, ids);
}
// Where each of a drop's things goes, by its cell (none: onto the frame): onto a piece, all at the place there; into a
// table's cells, each cell's place as edAddInCell gives it, at the pointer's height
function edDropCells(to, here, pressed) {
  if (!here.cell) return () => here;
  const t = edFind(edHolder(here.fk).objects, here.cell.id), c0 = t.cells.find(c => c.r === here.cell.r && c.c === here.cell.c);
  const shift = edCellShift(t, c0, pressed), all = edRows(to.sf, here.fk, [-Infinity, Infinity]), ats = new Map([[c0, here]]);
  return c => { const c1 = shift(c); if (!ats.has(c1)) ats.set(c1, edAddInCell(to.sf, here.fk, t, c1, edCellBox(t, c1), to.y, all)); return ats.get(c1); };
}
function edDropAt(to) {                                     // where a drop goes: as edAddAt says, or in a piece's table's cell under it
  const fk = to.fr.fk;
  if (edSplit(fk)[0] === "q") for (const t of edHolder(fk).objects) {
    const cell = t.t === "table" && edCellAt(t, to.x, to.y);
    if (cell) return edAddInCell(to.sf, fk, t, cell, edCellBox(t, cell), to.y, edRows(to.sf, fk, [-Infinity, Infinity]));
  }
  return edAddAt(to.sf, to.cx, to.cy);
}
function edDragEnd(p) {
  const to = p.to;
  edDropLight(p, null);
  if (to) return edDropInto(p, to);
  const refs = p.items.map(it => ({ fk: it.b.fk, id: it.b.id })), dx = p.dx || 0, dy = p.dy || 0, sec = p.sec;
  if (!dx && !dy) return edRefresh();
  edChange(q => {                                           // (let go over another cell: the one edCellShift gives, where it was let go;
    const fit = new Set(), t = sec && edObjects(sec.fk, q).find(x => x.id === sec.t), pressed = t && edCellOf(sec.fk, edPressed(p).b.id, q);   //  a piece's
    const into = t && edCellShift(t, t.cells[sec.k], pressed?.t === t ? pressed.c : null);   //  cell's off every cell, onto the piece; a marking row's stays in its cell)
    for (const r of refs) {
      const o = edFind(edObjects(r.fk, q), r.id);
      o.x = round2(o.x + dx); o.y = round2(o.y + dy);
      const at = edCellOf(r.fk, r.id, q), list = at ? at.c.children : edObjects(r.fk, q), piece = edSplit(r.fk)[0] === "q";
      const to = t && sec.fk === r.fk ? into(at?.t === t ? at.c : null) : null;
      if (to ? to === at?.c : !(at && piece)) continue;
      if (!list.includes(o)) continue;                      // (in a group: it stays there)
      const [ax, ay] = at ? edCellBox(at.t, at.c) : [0, 0], [bx, by, bx1] = to ? edCellBox(t, to) : [0, 0];
      list.splice(list.indexOf(o), 1);
      o.x = round2(o.x + ax - bx); o.y = round2(o.y + ay - by);
      if (to) { o.x = Math.max(0, o.x); o.y = Math.max(0, o.y); const st = edStyle(r.fk, q); edFitTo(o, bx1 - bx - o.x - 4, st, st); }   // (in the cell, fitted to it)
      const kids = to ? to.children ||= [] : edObjects(r.fk, q), i = kids.findIndex(m => (m.y || 0) > o.y);
      kids.splice(i < 0 ? kids.length : i, 0, o);           // (in the order read)
      if (piece) for (const x of [at?.t, t]) if (x) fit.add(x);
    }
    for (const x of fit) edFitRows(q, x);
  });
}

// The page scrolled during a gesture: how far the sheet went (first called as the gesture starts), for what goes by the
// pointer's distance from where it pressed
function edScrolled(p) {
  const r = p.sf.el.getBoundingClientRect();
  p.sheet0 ||= { x: r.left, y: r.top };
  return { x: p.sheet0.x - r.left, y: p.sheet0.y - r.top };
}
// A gesture under way goes on as the page scrolls under a still pointer, and the page scrolls with the pointer near the
// screen's foot, or its top under the bar
let edLastMove = null, edEdgeFrame = 0;
const edGesture = () => spDrag?.moved || edPress?.drag || edPress?.band || (edPress?.tb && edPress.moved);
function edEdgeWatch(ev) {
  if (ev.pointerId !== (spDrag || edPress)?.id) return;
  edLastMove = ev;
  if (edEdgeFrame || !edGesture()) return;
  let last = performance.now();
  const step = now => {
    if (!edGesture()) { edEdgeFrame = 0; return; }
    const y = edLastMove.clientY, f = edSeen(), foot = f.foot - ED_EDGE, top = f.top + ED_EDGE;
    const d = y > foot ? y - foot : y < top ? y - top : 0, by = Math.min(1, Math.abs(d) / ED_EDGE) * ED_EDGE_SPEED * (now - last) / 1000;
    last = now;
    if (d) f.d.scrollTop += Math.sign(d) * Math.ceil(by);
    edEdgeFrame = requestAnimationFrame(step);
  };
  edEdgeFrame = requestAnimationFrame(step);
}
function edEdgeScrolled() {
  if (!edLastMove || !edGesture()) return;
  if (spDrag) spPointerMove(edLastMove); else edPointerMove(edLastMove);
}

// a rectangle drawn on the paper: what it holds wholly, at the level
function edBandDraw(p, at) {
  const r = { x: Math.min(p.bandAt.x, at.x), y: Math.min(p.bandAt.y, at.y), w: Math.abs(at.x - p.bandAt.x), h: Math.abs(at.y - p.bandAt.y) };
  let el = p.sf.over.querySelector(".ed-band");
  if (!el) { el = document.createElement("div"); el.className = "ed-band"; p.sf.over.appendChild(el); }
  el.setAttribute("style", edPx(r));
  p.rect = r;
}
function edBandEnd(p) {
  p.sf.over.querySelector(".ed-band")?.remove();
  const r = p.rect;
  if (!r || (r.w < 3 && r.h < 3)) return;
  const level = edLevel(p.sf);
  const inBand = edBoxes(p.sf).filter(b => b.parent === level && b.x >= r.x && b.y >= r.y && b.x + b.w <= r.x + r.w && b.y + b.h <= r.y + r.h);
  const byFrame = inBand.length ? inBand.filter(b => b.fk === inBand[0].fk) : [];
  const refs = byFrame.map(b => ({ fk: b.fk, id: b.id }));
  const spaces = level == null ? spInBand(p.sf, r) : [];   // (the answer spaces wholly in it, at the top: edspace.js)
  if (p.shift) { const keep = ED.sels.filter(s => s.fk === refs[0]?.fk && edBoxOf(p.sf, s)?.parent === level); edSelect([...keep, ...refs.filter(x => !keep.some(k => edSame(k, x)))], { keepInside: true, keepSpaces: true }); }
  else edSelect(refs, { keepInside: true });
  if (spaces.length) { ED.spaces = [...ED.spaces.filter(x => !spaces.some(y => spSame(x, y))), ...spaces]; edRefresh(); }
}

// resizing and turning one picked thing (the copy changed as it goes: the sheet drawn again; one undo step)
function edResizeStart(sf, at, h, base) {
  const ref = edOne(), b = edBoxOf(sf, ref);
  edBegin();
  const o = edFind(edObjects(ref.fk, ED.q), ref.id);
  edPress = { ...base, sf, resize: h, ref, start: structuredClone(o), b, at0: at, style: edStyle(ref.fk), drag: true };
  if (h === "rot") {                                        // (about what it turns about: a text's corner, else its centre)
    const [cx, cy] = o.t === "text" ? [0, 0] : [o.w / 2, o.h / 2], px = b.ox + (o.x + cx) * sf.s, py = b.oy + (o.y + cy) * sf.s;
    edPress.pivot = { x: px, y: py }; edPress.a0 = Math.atan2(at.y - py, at.x - px) * 180 / Math.PI;
  }
  document.body.classList.add("ed-dragging");
}
function edScaleInto(o, s0, f, style) {                     // a group's content scaled: positions, sizes, text sizes
  o.x = s0.x * f; o.y = s0.y * f;
  edScaleBody(o, s0, f, style);
}
function edScaleBody(o, s0, f, style) {
  if ("w" in s0 && o.t !== "text") o.w = s0.w * f;
  if ("h" in s0) o.h = s0.h * f;
  if (o.t === "text") {
    o.w = s0.w * f; o.size = (s0.size ?? style.size) * f; o.ps = (s0.ps ?? style.ps) * f;
    o.paras.forEach((p, i) => p.runs.forEach((r, j) => { const r0 = s0.paras[i].runs[j]; if (r0.size) r.size = r0.size * f; }));
  }
  if (o.children) o.children.forEach((c, i) => edScaleInto(c, s0.children[i], f, style));
  if (o.t === "table") { o.cols = s0.cols.map(w => w * f); o.rows = s0.rows.map(h => h * f); o.cells.forEach((c, i) => (c.children || []).forEach((k, j) => edScaleInto(k, s0.cells[i].children[j], f, style))); }
}
function edResizeMove(p, ev) {
  const at = edAt(p.sf, ev), s = p.sf.s, h = p.resize, o0 = p.start;
  const o = edFind(edObjects(p.ref.fk, ED.q), p.ref.id);
  const dx = (at.x - p.at0.x) / s, dy = (at.y - p.at0.y) / s;
  if (h === "rot") {
    let a = (o0.rot || 0) + Math.atan2(at.y - p.pivot.y, at.x - p.pivot.x) * 180 / Math.PI - p.a0;
    a = ((a % 360) + 540) % 360 - 180;
    const step = Math.round(a / 15) * 15;                   // (free, held at each 15°; Shift: by 15°, held near 90°; Alt or Snap off: no hold)
    if (ev.shiftKey) { const r90 = Math.round(a / 90) * 90; a = Math.abs(a - r90) < 8 ? r90 : step; }
    else if (ED.snap !== ev.altKey && Math.abs(a - step) < ED_TURN_HOLD) a = step;
    a = Math.round(a * 10) / 10;
    if (a) o.rot = a; else delete o.rot;
    p.angle = a;
  } else if (o.t === "text") {                              // (its width: its lines broken again to it, from as they were)
    const w = Math.max(8, h === "e" ? o0.w + dx : o0.w - dx);
    o.w = Math.round(w * 10) / 10;
    if (h === "w") o.x = Math.round((o0.x + o0.w - w) * 10) / 10;
    o.paras = structuredClone(o0.paras);
    txReflow(o, p.style);
  } else {                                                   // a corner: proportions kept (a picture freed by Shift)
    const sx = h.includes("e") ? 1 : -1, sy = h.includes("s") ? 1 : -1;
    let w = Math.max(6, o0.w + sx * dx), hh = Math.max(6, o0.h + sy * dy);
    const free = o.t === "img" && ED.lock === (ev.shiftKey || ED.mods.add);   // (Shift the other way from the panel's lock)
    if (!free) { const f = Math.max(w / o0.w, hh / o0.h); w = o0.w * f; hh = o0.h * f; }
    if (o.t === "group" || o.t === "table") edScaleBody(o, o0, w / o0.w, p.style);
    else { o.w = round2(w); o.h = round2(hh); }
    o.x = round2(sx > 0 ? o0.x : o0.x + o0.w - w);
    o.y = round2(sy > 0 ? o0.y : o0.y + o0.h - hh);
  }
  edEnsureMaths(ED.q);                                      // (a formula in a scaled group, at its new size)
  p.sf = edRebuild(p.sf);
  edOverlay();
  const box = p.sf.over.querySelector(".ed-selbox");
  if (box) box.insertAdjacentHTML("beforeend", `<span class="ed-measure">${h === "rot" ? `${edNum(p.angle || 0)}°` : o.t === "text" ? `${edNum(o.w)} pt wide` : `${edNum(o.w)} × ${edNum(o.h)} pt`}</span>`);
}

// the menu at a point (a right click, or a long press): what is under it, then the actions
function edMenu(sf, at, cx, cy) {
  const cands = edCands(sf, at).filter((c, i, a) => a.findIndex(d => d.id === c.id) === i);
  const pick = edPick(sf, at);                              // (what the click would pick is picked first)
  if (pick && !edPicked(pick)) { ED.inside = pick.parent ? { fk: pick.fk, id: pick.parent } : null; edSelect({ fk: pick.fk, id: pick.id }, { keepInside: true }); }
  const item = (act, ic, l, extra = "", dis = false) => `<button class="pop-item" data-ed="${act}" ${extra} ${dis ? "disabled" : ""}>${icon(ic)}<span class="pi-main"><b>${l}</b></span></button>`;
  const here = cands.length > 1 ? `<div class="ed-menuh">Items here</div>${cands.map(c => `<button class="pop-item ed-hereitem" data-ed="pickref" data-fk="${c.fk}" data-id="${c.id}" aria-current="${edPicked(c)}">
      <span class="pi-main"><b>${esc(edKind(c.o))}</b>${edSnippet(c.o) ? `<small>${esc(edSnippet(c.o))}</small>` : ""}</span>${c.parent ? `<span class="dim ed-depth">in ${esc(edKind(edBoxes(sf).find(x => x.id === c.parent && x.fk === c.fk)?.o || {}))}</span>` : ""}</button>`).join("")}<div class="pop-sep"></div>` : "";
  const P = tbPicked();                                     // (a table: the cell under the pointer picked, its rows' and columns' actions)
  if (P) {
    const G = tbGeom(sf, P.ref), cell = G && tbCellAt(G, at.x, at.y), s = ED.tbSel;
    if (cell && !(s && edSame(s, P.ref) && cell.r0 >= s.r0 && cell.r1 <= s.r1 && cell.c0 >= s.c0 && cell.c1 <= s.c1)) tbPickRange(P.ref, cell, cell);
  }
  const n = ED.sels.length, one = edSelObj(), noGroup = n > 1 && edNoGroup();
  ED.menuAt = { x: cx, y: cy };
  edPopAt(cx, cy, `<div class="pop-list ed-menu">${here}${P ? tbMenuItems() : ""}${item("cut", "cut", "Cut", "", !n)}${item("copy", "copy", "Copy", "", !n)}${item("paste", "paste", "Paste")}${item("dup", "dup", "Duplicate", "", !edCanDup())}
    <div class="pop-sep"></div>${n > 1 ? item("group", "group", "Group", noGroup ? `title="${esc(noGroup)}"` : "", !!noGroup) : ""}${one?.t === "group" && one.role !== "option" ? item("ungroup", "ungroup", "Ungroup") : ""}${one && edKids(one)?.length ? item("enter", "inside", "Select inside") : ""}
    ${item("delete", "trash", "Delete", "", !n)}</div>`);
}
document.addEventListener("pointerdown", ev => {          // (on the sheets, or the frame's room beside them: not its scroll bars)
  const t = ev.target;
  if (t.closest?.("#ed-canvas") || (t.classList?.contains("ed-desk") && ev.offsetX < t.clientWidth && ev.offsetY < t.clientHeight)) edPointerDown(ev);
});
document.addEventListener("pointermove", edPointerMove);
document.addEventListener("pointermove", ev => { if (ev.pointerType === "mouse") ED.pointer = { x: ev.clientX, y: ev.clientY }; });
document.addEventListener("pointermove", edEdgeWatch);
document.addEventListener("pointerup", edPointerUp);
document.addEventListener("pointercancel", ev => {          // (the browser took the touch to scroll: nothing moves)
  if (edPress && ev.pointerId !== edPress.id) { if (edPress.hold === ev.pointerId) edPress.hold = null; return; }
  const p = edPress;
  edCancelPress();
  if (p?.resize) edCommit(); else if (p?.drag) { edDropLight(p, null); edRefresh(); } else if (p?.band) p.sf.over.querySelector(".ed-band")?.remove(); else if (p?.mv) edOverlay();
});
document.addEventListener("contextmenu", ev => {           // (a right click: the menu, with what is under the pointer)
  const sheet = ev.target.closest?.("#ed-canvas .ed-sheet");
  if (!sheet || ED.showOrig) return;
  ev.preventDefault();
  if (edPress?.type === "touch") return;                    // (a long press already opens it)
  edMenu(sheet._sf, edAt(sheet._sf, ev), ev.clientX, ev.clientY);
});
document.addEventListener("touchmove", ev => { if (edPress?.band || edPress?.drag) ev.preventDefault(); }, { passive: false });
