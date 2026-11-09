// The paper builder: the paper's pages (booklet.js) in the middle, as they will print; the contents at the left (two
// lines a question: number, where it is from, marks, its topic; dragged anywhere to reorder its section, a ⋯ menu over
// the marks, Add questions on its title, a preview of the question beside a row pointed at) with the marks breakdown
// under it; at the right the paper's name (its recent papers), whether it is saved, its summary, Export, Share and the
// layout settings in one list (below 1280 px a panel opened from the tools); the view tools floating at the foot of
// the pages (the booklet jump, one or two pages across, zoom, the answer booklets of a course answered in them and
// the marking instructions, each in place of the pages).
// Pointing at a question on the pages outlines it and shows its tools above it; the space under a part has a handle
// (half lines) and − and + buttons, as far as its page allows; a question's parts are chosen in a window, the result of
// a part left out stated before the part using it. Add questions goes to Browse with a bar back to the paper. The
// paper is saved when you choose (Ctrl+S); each course keeps its own papers and the one being built.

// A new paper is a test: the exam's pages (covers, the answer grid and its instructions, blank pages to a booklet's
// fold, grey edges, extra answer pages) and the sheets off, so it opens on its first question (the maintainer,
// 2026-11-03); Exam pages in Layout turns the exam's on at once
const BD_LAYOUT = { time: null, booklets: true, space: true, numbering: "sections", cover: false, sheets: {}, extra: 0, back: true, pad: false, edges: false, relabel: true, source: false,
                    grid: false, gridHow: false };   // (Section 1's answer grid and its instructions page: the maintainer's bug list, 2026-10-27)
const BD_EXAM = { cover: true, grid: true, gridHow: true, pad: true, edges: true, extra: 1 };   // (Exam pages on: the exam's, as printed)
const BD = {
  title: "Untitled paper",
  zoom: null,                          // of the printed size; null: the pages as wide as fits (never past the printed size)
  z: 1,                                // the zoom in use, px per pt
  view: store.get("bdview") === "spread" ? "spread" : "column",
  layOpen: false,                      // the layout column, where it opens on demand
  sideOpen: false,                     // the contents, as a panel over the pages on a narrow screen
  sel: null,                           // the question picked (in the contents or on the pages)
  hov: null, hovTimer: 0,              // the question under the pointer
  sp: null, spTimer: 0,                // the answer space under the pointer (or tapped): "id|part"
  inview: null,                        // the question being looked at on the pages
  later: null, drawGen: 0,             // the questions' blocks still to draw, and the pages' drawing they are of (bdDrawLater)
  eager: false,                        // every block drawn as the pages are made (a check: builder.test.mjs)
  book: "1",                           // the booklet in view
  breaks: new Set(),                   // questions that start a new page
  pbreaks: new Set(),                  // "id|part": a new page after the part
  msbreaks: new Set(),                 // questions whose marking starts a new page of the scheme
  hist: { back: [], ahead: [], sig: null, snap: null, course: null },   // Ctrl+Z: the paper as it was, step by step (bdStep)
  space: new Map(),                    // "id|part" → answer space set by hand, pt
  backAt: new Map(),                   // "id|n" → the page the question's n-th line about graph paper names, as laid out (bdRepaged)
  keep: new Map(),                     // id → the leaf parts kept (none: the whole question)
  given: new Map(),                    // "id|part" → the stated result of a part left out, as edited
  choosing: null,                      // the question whose parts are being chosen (in the window)
  scheme: false,                       // the marking instructions showing in place of the pages
  answers: false,                      // the answer booklets showing in place of the papers (a course answered in them)
  books: [], pagesNow: [],             // each booklet's page count and its pages, as last drawn (for Export, the covers' page references)
  docs: null, printing: null,          // the Print window: the documents as drawn for it (bdDocs), those ticked,
  pdfFiles: "each", pdfJob: null,      // and its PDFs: a file for each document or one, the PDFs being made
  savedSig: null, savedAt: 0,          // the paper as last saved or opened (null: never saved; "": changes not saved, kept from
                                       // an earlier visit), and when
  current: null, loadedAt: null,       // the saved paper being built (none: a new one), and when it was saved
  noClick: false,                      // (the click that ends a drag)
  L: { ...BD_LAYOUT },
};
const BD_ZOOMS = [0.5, 0.67, 0.75, 0.85, 1, 1.25, 1.5];
const BD_LINE = 21;                                        // a line of answer space, pt
const BD_SNAP = BD_LINE / 2;                              // a dragged space changes by half lines
const bdLines = (pt, key = null) => {                     // (a ruled space: the lines it draws)
  const s = key && bdExamSpace(...key.split("|")).style;
  const n = s?.k === "lines" ? (pt - 1 >= s.first ? Math.floor((pt - 1 - s.first) / s.pitch) + 1 : 0) : Math.round(pt / BD_LINE * 2) / 2;
  return `${n} line${n === 1 ? "" : "s"}`;
};

// ---------- the paper's questions, from anywhere (Add on Browse, a question's page) ----------
// A question goes in with the parts the page shows: Browse's left out by its filters or off the current course, a
// question's page's off the course, those brought back with Show kept (elsewhere: all of it)
function bdKeepShown(id) {
  const e = C.byId[id], keep = withRevealed(id, state.page === "browse" ? browseKeep(e) : state.page === "question" ? partsShown(e, null, filterOnCourse()) : null);
  if (keep) BD.keep.set(id, bdLeaves(id).map(p => p.label).filter(l => keep.includes(l))); else BD.keep.delete(id);
}
const bdAddedPart = id => BD.keep.has(id) ? `, ${bdMarks(id)} of ${plural(C.byId[id].marks, "mark")}` : "";
function toggleBasket(id) {                               // (kept soon after: bdKeepSoon)
  const had = state.basket.includes(id);
  state.basket = had ? state.basket.filter(x => x !== id) : [...state.basket, id];
  if (had) BD.keep.delete(id); else bdKeepShown(id);
  for (const b of $$(`[data-add="${id}"]`)) {
    b.setAttribute("aria-pressed", String(!had));
    b.title = had ? "Add to paper" : "In paper";
    b.innerHTML = `${icon(had ? "plus" : "check")}<span class="lbl">${had ? "Add to paper" : "In paper"}</span>`;
  }
  setActiveNav();
  bdAddingRefresh();
  if (!had) pulseCount();
  bdKeepSoon();
  toast(had ? `Removed ${shortLabel(C.byId[id])} from the paper` : `Added ${shortLabel(C.byId[id])} to the paper${bdAddedPart(id)}`, () => toggleBasket(id));
}
function addToPaper(ids) {                                 // (several: those not in it yet, after the others)
  const add = ids.filter(id => !state.basket.includes(id));
  add.forEach(bdKeepShown);
  state.basket.push(...add); setActiveNav(); bdAddingRefresh(); pulseCount(); bdKeepSoon();
  toast(`Added ${plural(add.length, "question")} to the paper`);
}

// ---------- each course's papers: a new course's paper put aside (its papers and the one being built), its own back;
// the first time in a visit, as this browser kept them (bdKeepNow), else an empty paper ----------
let bdPapers = null;                                       // the saved papers, {id, title, at, snap}
const bdShelves = {};
let bdShelfOf = null;
onCourse(() => {
  if (bdShelfOf) {
    if (bdKeepTimer) bdKeepNow();                          // (the last change kept before the paper is put aside)
    bdShelves[bdShelfOf] = { papers: bdPapers, snap: bdSnap(), current: BD.current, loadedAt: BD.loadedAt, savedSig: BD.savedSig, savedAt: BD.savedAt };
  }
  const shelf = bdShelves[C.id], kept = BK.papers.get(C.id);
  bdShelfOf = C.id;
  bdPapers = shelf?.papers || kept?.papers || null;
  if (shelf) { bdLoad(shelf.snap, shelf.current, shelf.loadedAt); Object.assign(BD, { savedSig: shelf.savedSig, savedAt: shelf.savedAt }); }
  else if (kept?.hand) bdLoad(kept.hand.snap, kept.hand.current, kept.hand.at, kept.hand.changed);
  else bdLoad(bdBlank(), null, null);
  bdKeptSig = bdSig();
});

// ---------- kept in this browser: each course's saved papers and its paper in hand, one record a course in bank.js's
// database ("papers", read when the site starts), written soon after a change to the paper in hand, at once when the
// saved papers change, when the page is hidden, and as it is left (bkLeave); the paper in hand kept with whether it has
// changes not saved ----------
let bdKeptSig = null, bdKeepTimer = 0;                    // (the paper in hand as last kept; a write to come)
function bdKeepNow(leaving = false) {
  clearTimeout(bdKeepTimer); bdKeepTimer = 0;
  bdKeptSig = bdSig();
  const rec = { course: bdShelfOf, papers: bdPaperList(), hand: { snap: bdSnap(), current: BD.current, at: BD.loadedAt, changed: !!BD.current && bdDirty() } };
  BK.papers.set(rec.course, rec);
  return leaving ? bkLeave("papers", rec.course, rec) : bkWrite("papers", s => s.put(rec), { key: rec.course });
}
// Another tab kept a course's papers (bank.js's channel): its saved papers here are the stored ones; the paper in hand
// stays this tab's own
function bdPapersHeard(course, rec) {
  const list = course === bdShelfOf ? bdPaperList() : bdShelves[course]?.papers;
  if (list) list.splice(0, list.length, ...(rec?.papers || []));
  if (rec) BK.papers.set(course, course === bdShelfOf ? { ...rec, papers: list, hand: BK.papers.get(course)?.hand ?? null } : rec);
  if (state.page === "build") redraw();
}
function bdKeepSoon() { if (bdShelfOf && !bdKeepTimer && bdSig() !== bdKeptSig) bdKeepTimer = setTimeout(bdKeepNow, 500); }   // (after a change)
onRender(bdKeepSoon);
document.addEventListener("visibilitychange", () => { if (document.hidden && bdShelfOf && (bdKeepTimer || bdSig() !== bdKeptSig)) bdKeepNow(); });
addEventListener("pagehide", () => { if (bdShelfOf && (bdKeepTimer || bdSig() !== bdKeptSig || BK.writing.has(`papers ${bdShelfOf}`))) bdKeepNow(true); });   // (before visibilitychange)
unsavedChecks.push(() => state.page === "build" && state.basket.length && bdDirty());   // (the builder left, reloaded or closed with a paper of questions not saved: the browser asks)
const bdBlank = () => ({ title: "Untitled paper", basket: [], keep: [], given: [], space: [], breaks: [], pbreaks: [], msbreaks: [], L: { ...BD_LAYOUT } });

// the pages as wide as fits (never past the printed size) or at the zoom chosen, without drawing them again
function bdFit() {
  const scroll = $(".bd-scroll");
  if (!scroll) return;
  const across = $(".bd-sheets .bd-land") ? PAGE.h : PAGE.w;   // (a page turned among them: as wide as it)
  const natural = BD.view === "spread" ? 2 * across + 18 : across, cs = getComputedStyle(scroll);
  const room = scroll.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight);
  BD.z = BD.zoom == null ? Math.max(0.2, Math.min(PRINT, (room - 8) / natural)) : BD.zoom * PRINT;
  scroll.style.setProperty("--bd-w", `${natural * BD.z}px`);   // (the pages' width: Add questions after them as wide)
  for (const [s, w, h] of $$(".bd-sheets").map(s => [s, s.offsetWidth, s.offsetHeight])) scaleBox(s, BD.z, w, h);
  for (const v of $$(".bd-zoomval")) v.textContent = `${Math.round(BD.z / PRINT * 100)}%`;
  bdPlaceTools();
}
const bdObs = new ResizeObserver(() => { if (!bdPinch?.live) bdFit(); });   // (a pinch's stretch fitted as it is made)

// The pages zoomed as a question or a sheet is (zoom.js; the maintainer's bug list, 2026-10-29): Ctrl and the wheel or
// a trackpad's pinch over them, a pinch on a touch screen (a finger alone scrolls), Safari's gesture; 30 % to 300 %,
// the point under the pointer or the fingers' middle kept where it is (moved with them): a gesture keeps the pages'
// point it started on (bdPointAt) and puts it back under its pointer or the fingers, so a long pinch gathers no
// rounding of the scroll. A touch screen's pinch only stretches the pages as the fingers move (bdPinchLive: a transform
// over their scale, nothing laid out or scrolled), and the zoom is made as a finger lifts (bdPinchSettle), as the
// editor's and a sheet's pinch are: on an iPhone, the page scrolled by the script while the fingers were down fought
// Safari's own scrolling, and jumped about. The browser's own pan is held off meanwhile (the touchmove below)
const BD_ZMIN = 0.3, BD_ZMAX = 3;
const bdPointAt = (sheets, [x, y]) => { const r = sheets.getBoundingClientRect(); return [(x - r.left) / BD.z, (y - r.top) / BD.z]; };   // (in pt)
function bdZoomAt(sheets, at, zoom, p = bdPointAt(sheets, at)) {   // zoomed, the pages' point p at a point of the screen
  BD.zoom = Math.min(BD_ZMAX, Math.max(BD_ZMIN, zoom));
  bdFit();
  const r = sheets.getBoundingClientRect();
  docScroller(sheets, "x").scrollLeft += r.left + p[0] * BD.z - at[0];
  docScroller(sheets, "y").scrollTop += r.top + p[1] * BD.z - at[1];
}
const bdSheetsAt = t => state.page === "build" && t.closest?.(".bd-sheets");
document.addEventListener("wheel", ev => {
  const s = ev.ctrlKey && bdSheetsAt(ev.target);
  if (!s) return;
  ev.preventDefault();                                     // (not the browser's zoom of the page)
  bdZoomAt(s, [ev.clientX, ev.clientY], BD.z / PRINT * Math.exp(-ev.deltaY * (ev.deltaMode === 1 ? 16 : ev.deltaMode === 2 ? 400 : 1) * 0.0025));
}, { passive: false });
let bdPinch = null, bdGesture = null;                      // (the fingers on the pages: where each is; Safari's gesture: its start)
function bdPinchNow() {                                    // a pinch from here: the zoom, the fingers' spread, the point between them
  bdPinchSettle();
  Object.assign(bdPinch, { k0: BD.z / PRINT, d0: zmSpread(bdPinch.ps), p: bdPointAt(bdPinch.s, zmMid(bdPinch.ps)) });
}
function bdPinchLive() {                                   // stretched to the fingers' spread, its point under their middle
  const g = bdPinch, m = zmMid(g.ps), k = Math.min(BD_ZMAX, Math.max(BD_ZMIN, g.k0 * zmSpread(g.ps) / g.d0)), z = k * PRINT;
  const t = g.live?.t || [0, 0], r = g.s.getBoundingClientRect(), lo = [r.left - t[0], r.top - t[1]];   // (where it lies, unmoved:
  g.live = { k, m, t: [0, 1].map(i => m[i] - lo[i] - g.p[i] * z) };                                       //  its scale is about its top left)
  g.s.style.transform = `translate(${g.live.t[0]}px, ${g.live.t[1]}px) scale(${z})`;
}
function bdPinchSettle() {                                 // the stretch made a zoom: the same view, the pages drawn at it
  const live = bdPinch?.live;
  if (!live) return;
  bdPinch.live = null;
  if (bdPinch.s.isConnected) bdZoomAt(bdPinch.s, live.m, live.k, bdPinch.p);
}
document.addEventListener("pointerdown", ev => {
  const s = ev.pointerType === "touch" && bdSheetsAt(ev.target);
  if (!s) return;
  if (bdPinch?.s !== s) { bdPinchSettle(); bdPinch = { s, ps: new Map() }; }
  bdPinch.ps.set(ev.pointerId, [ev.clientX, ev.clientY]);
  bdPinchNow();
});
document.addEventListener("pointermove", ev => {
  if (!bdPinch?.ps.has(ev.pointerId)) return;
  bdPinch.ps.set(ev.pointerId, [ev.clientX, ev.clientY]);
  if (bdPinch.ps.size > 1) bdPinchLive();                  // (one finger: the page's own scroll)
});
for (const type of ["pointerup", "pointercancel"]) document.addEventListener(type, ev => {
  if (!bdPinch?.ps.has(ev.pointerId)) return;
  bdPinchSettle();
  bdPinch.ps.delete(ev.pointerId);
  if (!bdPinch.ps.size) bdPinch = null;
  else bdPinchNow();
});
document.addEventListener("gesturestart", ev => {          // Safari's gesture zooms on a Mac's trackpad, which says where it
  const s = bdSheetsAt(ev.target);                         // is; on a touch screen the pointers do it, its gesture only kept
  if (!s) return;                                          // from zooming the page (both at once, an iPad's gesture with no
  ev.preventDefault();                                     // point threw the page to its top at every step)
  bdGesture = bdPinch?.ps.size > 1 || ev.clientX == null ? null : { s, z0: BD.z / PRINT, p: bdPointAt(s, [ev.clientX, ev.clientY]) };
});
document.addEventListener("gesturechange", ev => {
  if (!bdSheetsAt(ev.target)) return;
  ev.preventDefault();
  if (bdGesture) bdZoomAt(bdGesture.s, [ev.clientX, ev.clientY], bdGesture.z0 * ev.scale, bdGesture.p);
});
document.addEventListener("gestureend", () => { bdGesture = null; });

// the picked question outlined on each page it is on, and the one under the pointer more lightly
function bdPaint() {
  for (const box of $$(".bd-pick, .bd-hov")) box.remove();
  for (const r of $$(".bd-crow")) r.dataset.picked = String(r.dataset.id === BD.sel);
  const outline = (id, cls) => {
    for (const page of $$(".bd-page")) {
      const blocks = $$(`:is(.bd-block, .bd-msblock)[data-item="${id}"]`, page);
      if (!blocks.length) continue;
      const ms = page.classList.contains("bd-mspage"), last = blocks[blocks.length - 1];   // (a marking block's height is its row's)
      const y0 = parseFloat(blocks[0].style.top) - 4, y1 = ms ? (last.getBoundingClientRect().bottom - page.getBoundingClientRect().top) / BD.z : parseFloat(last.style.top) + parseFloat(last.style.height);
      const x = ms ? BD_MSX.scheme : +page.dataset.x, right = ms ? (page.classList.contains("bd-land") ? PAGE.h : PAGE.w) - BD_MSX.scheme : page.classList.contains("bd-ab") ? 532 : 548;
      page.appendChild(html(`<div class="${cls}" style="top:${y0}px;height:${Math.max(24, y1 - y0)}px;left:${x - 10}px;width:${right - x + 10}px"></div>`));
    }
  };
  if (BD.sel) outline(BD.sel, "bd-pick");
  if (BD.hov && BD.hov !== BD.sel) outline(BD.hov, "bd-hov");
}

// ---------- a question's actions (its ⋯ in the contents, its tools on the page) ----------
// [act, label, icon, allowed, danger, a short word, on (a toggle's)]; Open goes to the question's page (its back link returns)
function bdActs(id) {
  const broken = (BD.scheme ? BD.msbreaks : BD.breaks).has(id);   // (the marking scheme's pages their own)
  return [["bd-parts", "Choose parts", "select", C.byId[id].type === "written" && bdLeaves(id).length > 1, false, "Parts"],
          ["bd-break", broken ? "Remove the page break" : "Start on a new page", "pagebreak", true, false, "New page", broken],
          ["open", "Open the question", "eye", true, false, "Open"], ["edit", C.byId[id].local ? "Edit" : "Edit a copy", "edit", true, false, "Edit"],
          ["bd-remove", "Remove from the paper", "trash", true, true, "Remove"]];
}
const bdActAttrs = (id, act) => act === "open" ? `data-go="question" data-arg="${id}"` : `data-act="${act}" data-id="${id}"`;
const bdItem = (attrs, l, ic, { ok = true, danger = false } = {}) =>
  `<button class="pop-item${danger ? " danger" : ""}" ${attrs} ${ok ? "" : "disabled"}>${icon(ic)}<span class="pi-main"><b>${l}</b></span></button>`;

// ---------- choosing parts, in a window: a list of the parts ----------
function bdNeedHtml(id, p) {                               // a kept part using one left out: its result, stated before it
  const missing = bdMissing(id, p);
  const names = missing.map(label).join(" and ");
  return missing.length ? `<div class="bd-pneed">${label(p.label)} uses the answer to ${names}, which ${missing.length > 1 ? "are" : "is"} left out. Printed before ${label(p.label)} instead:
    <textarea data-bd-given="${id}|${p.label}" rows="2" placeholder="${givenHint()}">${esc(bdGivenText(id, p))}</textarea>
    <button class="bd-link" data-act="bd-pkeep" data-id="${id}" data-v="${missing.join(",")}">Keep ${missing.map(label).join(" and ")}</button></div>` : "";
}
function bdPartsList(id) {
  const kept = BD.keep.get(id);
  return bdLeaves(id).map(p => {
    const on = !kept || kept.includes(p.label);
    const moved = on && kept && BD.L.relabel && bdShown(id, p.label) !== label(p.label) ? `<span class="bd-pnew">→ ${bdShown(id, p.label)}</span>` : "";
    return checkbox(`data-bd-part="${id}|${p.label}" ${on ? "checked" : ""}`, `<b>${label(p.label)}</b>${moved}<span class="dim"> ${esc(shortTopic(p.topic || C.byId[id].topics[0]))}</span>`,
                    `<span class="count">${p.marks}</span>`, "bd-prow") + (on ? bdNeedHtml(id, p) : "");
  }).join("");
}
function bdPartsWindow() {                                 // (redrawn as parts are ticked; the pages update behind it)
  const id = BD.choosing, layer = $("#layer");
  if (!id || !state.basket.includes(id)) { if ($(".bd-pwin")) { layer.innerHTML = ""; $("#bd-rowpv")?.remove(); } return; }
  const y = $(".bd-plist")?.scrollTop || 0, typing = document.activeElement?.dataset?.bdGiven, caret = document.activeElement?.selectionStart;
  layer.innerHTML = `<div class="scrim-layer" data-act="bd-pdone" data-scrim="1"><div class="dialog bd-pwin" role="dialog" aria-modal="true" aria-labelledby="bd-pwin-t">
    <h2 class="dialog-title" id="bd-pwin-t">Parts of Q${bdNumbers()[id]} (${esc(shortLabel(C.byId[id]))})</h2>
    <div class="bd-plist">${bdPartsList(id)}</div>
    <div class="dialog-actions"><span class="bd-ptotal">${bdMarks(id)} of ${C.byId[id].marks} marks</span>${btn("All parts", "", { attrs: `data-act="bd-pall" data-id="${id}" ${BD.keep.has(id) ? "" : "disabled"}` })}${btn("Done", "", { kind: "primary", attrs: 'data-act="bd-pdone"' })}</div></div></div>`;
  $(".bd-plist").scrollTop = y;
  if (typing) { const box = $(`.bd-pwin [data-bd-given="${typing}"]`); box?.focus(); box?.setSelectionRange(caret, caret); }
}
function bdSetPart(id, part, on) {
  const all = bdLeaves(id).map(p => p.label), kept = new Set(BD.keep.get(id) || all);
  if (on) kept.add(part); else kept.delete(part);
  if (!kept.size) { toast("A question keeps at least one part"); return redraw(); }
  if (kept.size === all.length) BD.keep.delete(id); else BD.keep.set(id, all.filter(l => kept.has(l)));
  redraw();
}

// ---------- the contents ----------
// What a question's words say of the paper it was printed in: a question or a page by its number, which a built paper
// numbers otherwise; its row says to check (one text rule over its words, never a change to them)
const bdRefsSeen = new Map();                              // ("course/id": the courses share ids)
function bdRefs(id) {
  const back = BD.L.space, key = `${C.id}/${id}/${back}`;     // (a line about graph paper or a diagram: this paper's page, or gone: bdRepaged)
  if (bdRefsSeen.has(key)) return bdRefsSeen.get(key);
  const words = bkWords(C.q[id] || {}), refs = [...new Set([...(back ? words.replace(BD_OWN_LINE, "") : words).replace(BD_MORE_LINE, "").matchAll(/\b(question|page)\s+(\d+)/gi)].map(m => `${m[1].toLowerCase()} ${m[2]}`))];
  if (C.q[id] && !C.byId[id]?.local) bdRefsSeen.set(key, refs);   // (not loaded yet: asked again; yours change as they are edited)
  return refs;
}
function bdRow(id, num) {
  const e = C.byId[id], kept = BD.keep.get(id), refs = bdRefs(id);
  const flag = `${BD.breaks.has(id) ? `<span class="bd-cflag" title="Starts on a new page">${icon("pagebreak")}</span>` : ""}${refs.length
    ? `<span class="bd-cflag bd-crefs" title="It mentions ${esc(refs.join(", "))} as printed: check them against this paper, or edit a copy">${icon("info")}</span>` : ""}`;
  return `<div class="bd-crow" role="listitem" tabindex="0" data-id="${id}" data-picked="${BD.sel === id}" data-inview="${BD.inview === id}" aria-label="Question ${num}, ${esc(shortLabel(e))}, ${plural(bdMarks(id), "mark")}">
    <div class="bd-cline"><span class="bd-cnum">${num}</span><span class="bd-ctext"><b>${esc(shortLabel(e))}${kept ? `<small> · ${kept.length} of ${bdLeaves(id).length} parts</small>` : ""}</b><span data-unit="${unitOfTopic(bdTopic(id))}"><i class="dot"></i><span class="oneline">${esc(shortTopic(bdTopic(id)))}</span></span></span>${flag}
      <span class="bd-cend"><span class="bd-cmarks">${bdMarks(id)}</span>${iconbtn("more", "Question options", `data-act="bd-qmenu" data-id="${id}" aria-haspopup="true"`, "bd-cmore")}</span></div></div>`;
}
function bdContents() {                                   // Add questions first, the builder's main step, then the rows
  const { groups, all } = paperItems(), nums = bdNumbers(), two = bdTwo();
  const add = btn("Add questions", "plus", { kind: "primary bd-addtop", attrs: 'data-act="bd-addq"' });
  if (!all.length) return add;                             // (the empty paper says so in the middle)
  // a section's title: "Question paper · Section 1" in two booklets, the booklet it is printed in; Mathematics' "Paper 1 ·
  // Non-calculator"; Computing Science's "Section 2 · Database design and development"
  const title = g => calcCourse() ? `${bdSecName(g, true)} · ${SECTION_NAMES[g.k]}` : paperCourse() ? nameOfSection(g.k) : namedSections() ? [bdSecName(g), ownNameOf(g.k)].filter(Boolean).join(" · ")
    : `${two && bdBookOf(g.k) ? `${bdBookName(bdBookOf(g.k))} · ` : ""}${bdSecName(g)}`;
  return add + groups.map(g => `<div class="bd-cgroup"><h3 class="fgroup-title split">${title(g)}<span>${plural(g.k === "mcq" ? g.ids.length : bdMarksOf(g.ids), "mark")}</span></h3>
    <div class="bd-clist" role="list" data-type="${g.k}">${g.ids.map(id => bdRow(id, nums[id])).join("")}</div></div>`).join("");
}
// a row pointed at: the question drawn small beside the contents (at its own width); a part's row in the parts window:
// the question beside the window, over its scrim, the part outlined and in view (the maintainer, 2026-11-03)
const bdPreviews = new Map();
function bdRowPreview(row) {
  let box = $("#bd-rowpv");
  const win = row?.closest(".bd-pwin"), id = win ? BD.choosing : row?.dataset.id;
  if (!row || bdDrag?.on || !C.q[id] || $("#app").clientWidth < 1024) { box?.remove(); return; }
  if (!box) { box = document.createElement("div"); box.id = "bd-rowpv"; box.className = "bd-rowpv"; box.setAttribute("aria-hidden", "true"); $("#app").appendChild(box); }
  const key = `${C.id}/${id}${C.byId[id]?.local ? `@${C.byId[id].modified}` : ""}`;   // (yours: as last saved)
  if (box.dataset.id !== key) {
    box.dataset.id = key;
    box.innerHTML = "";
    let s = bdPreviews.get(key);
    if (!s) { s = sheet(drawQuestion(C.q[id], { marks: false }), { pad: 14, zoom: false }); scaleBox(s.firstChild, 0.6, s._fit.w, s._fit.h); bdPreviews.set(key, s); }
    box.appendChild(s);
  }
  box.classList.toggle("over", !!win);
  for (const p of $$(".bd-pvon", box)) p.classList.remove("bd-pvon");
  if (win) {                                               // (a part printed in its lead-in's piece: that piece)
    let part = $("input", row).dataset.bdPart.split("|")[1], piece = null;
    for (; part && !piece; part = part.split(".").slice(0, -1).join(".")) piece = $(`[data-key="${part}"]`, box);
    piece?.classList.add("bd-pvon");
    const w = win.getBoundingClientRect(), bw = box.offsetWidth;
    Object.assign(box.style, { left: `${innerWidth - w.right >= bw + 20 ? w.right + 12 : Math.max(8, w.left - bw - 12)}px`, top: `${Math.max(8, Math.min(w.top, innerHeight - box.offsetHeight - 8))}px` });
    if (piece) box.scrollTop += piece.getBoundingClientRect().top - box.getBoundingClientRect().top - 24;
    return;
  }
  const r = row.getBoundingClientRect(), side = row.closest(".bd-side").getBoundingClientRect();
  Object.assign(box.style, { left: `${side.right + 12}px`, top: `${Math.max(8, Math.min(r.top - 12, innerHeight - box.offsetHeight - 8))}px` });
}

// ---------- the marks breakdown: by unit and topic, by kind, routine or non-routine (each part's own; an either/or
// question's alternatives share its marks equally, half each of two: the maintainer, 2026-10-28) ----------
function bdTally() {
  const units = {}, kinds = {}, demand = { routine: 0, non: 0 };
  let total = 0;
  for (const id of paperItems().all) {
    const e = C.byId[id], leaves = bdLeaves(id).filter(p => bdKeeps(id, p.label));
    for (const p of leaves.length ? leaves : [{ marks: e.marks, topic: e.topics[0], kind: e.kind, routine: e.routine }]) {
      const t = p.topic || e.topics[0], u = unitOfTopic(t), k = p.kind || e.kind, n = p.label && altOf(e, p.label) ? p.marks / e.alternatives.length : p.marks;
      (units[u] ||= { marks: 0, topics: {} }).marks += n;
      units[u].topics[t] = (units[u].topics[t] || 0) + n;
      kinds[k] = (kinds[k] || 0) + n;
      demand[demandOf(p)] += n;
      total += n;
    }
  }
  return { units, kinds, demand, total };
}
function bdBalance() {
  const { units, kinds, demand, total } = bdTally(), order = C.units.map(u => u.id).filter(u => units[u]);
  const fig = n => { const h = Math.round(n * 2) / 2; return Math.abs(n - h) < 1e-6 ? markStr(h) : n.toFixed(1); };   // (an alternative's share: ½, or a third to a tenth)
  const row = (l, n, cls = "bd-brow", dot = "") => `<div class="${cls}"><span>${dot}<span class="oneline">${l}</span></span><b>${fig(n)}</b><small>${Math.round(100 * n / total)}%</small></div>`;
  return `<div class="bd-balbar" role="img" aria-label="Marks by unit">${order.map(u => `<i data-unit="${u}" style="flex:${units[u].marks}" title="${esc(C.unit[u]?.name || u)}: ${fig(units[u].marks)} mark${units[u].marks === 1 ? "" : "s"}"></i>`).join("")}</div>
    <div class="bd-bgroup">${order.map(u => `<details class="bd-bunit" data-unit="${u}"><summary>${row(esc(unitShort(u)), units[u].marks, "bd-brow", '<i class="dot"></i>')}</summary>
      ${Object.entries(units[u].topics).sort((a, b) => b[1] - a[1]).map(([t, n]) => row(esc(shortTopic(t)), n, "bd-brow sub")).join("")}</details>`).join("")}</div>
    <h3 class="fgroup-title">Kind</h3><div class="bd-bgroup">${Object.entries(kinds).sort((a, b) => b[1] - a[1]).map(([k, n]) => row(esc(kindName(k)), n)).join("")}</div>
    ${labelled("routine") ? `<h3 class="fgroup-title">Routine or non-routine</h3>
    <div class="bd-bgroup">${row("Routine", demand.routine)}${row("Non-routine", demand.non)}</div>` : ""}`;
}

// ---------- adding questions: Browse, with a bar at its top back to the paper ----------
// the paper's marks as its cover counts them: of two sections a candidate chooses between, the larger, with both said
// too (Computing Science's "55 marks (69 with both choices)")
function bdSummaryMarks(ids) {
  const all = bdMarksOf(ids), marks = {};
  if (!choiceSections().length) return plural(all, "mark");
  for (const [k] of courseSections()) { const n = bdMarksOf(ids.filter(id => sectionOf(C.byId[id]) === k)); if (n) marks[k] = n; }
  const once = csTotal({ marks });
  return once < all ? `${plural(once, "mark")} (${all} with both choices)` : plural(all, "mark");
}
const bdAddingSum = () => `${plural(paperItems().all.length, "question")}, ${plural(bdMarksOf(paperItems().all), "mark")}`;
const bdAddingBar = () => state.adding ? `<div class="b-adding">${icon("build")}<span>Adding to <b>${esc(BD.title)}</b> · <span class="b-adding-n">${bdAddingSum()}</span></span>${btn("Back to the paper", "left", { sm: true, kind: "primary", attrs: 'data-go="build"' })}</div>` : "";
function bdAddingRefresh() { const n = $(".b-adding-n"); if (n) n.textContent = bdAddingSum(); }
onRoute(to => { if (!["browse", "question"].includes(to.page)) state.adding = false; });
onRoute(to => { if (to.page !== "build") { BD.choosing = BD.pdfJob = null; if (CV.open) cvClose(false); } });   // (leaving the builder: its windows close)

// ---------- the layout settings: one list, under the paper's summary, Export and ⋯ ----------
// Changing the answer space (or choosing the exam's again) with spaces changed by hand asks first, and keeping them
// changes nothing. The time allowed comes from the marks at the exam's pace until it is changed.
function bdApply(changes, resetSpaces = false) {
  const spaces = resetSpaces || ("space" in changes && changes.space !== BD.L.space);
  const apply = () => { if (spaces) BD.space.clear(); Object.assign(BD.L, changes); redraw(); };
  if (BD.space.size && spaces)
    return dialog("Reset the answer space you changed?", `<p>${plural(BD.space.size, "part")} ${BD.space.size === 1 ? "has" : "have"} answer space set by hand.</p>`,
                  [["Keep them", "", redraw], ["Reset", "primary", apply]]);   // (Keep: the controls back as they were)
  apply();
}
const bdSeg = (k, items) => `<div class="tabs choice" role="radiogroup">${items.map(([v, l, title]) =>
  `<button role="radio" data-act="bd-set" data-k="${k}" data-v="${v}" aria-checked="${String(BD.L[k]) === v}"${title ? ` title="${title}"` : ""}>${l}</button>`).join("")}</div>`;
const bdSwitch = (attrs, on, l) => `<label class="switch"><input type="checkbox" ${attrs} ${on ? "checked" : ""}><span class="track"><i></i></span><span>${l}</span></label>`;
const bdStepper = (act, shown, step, [less, lessOk], [more, moreOk]) => `<span class="stepper">${iconbtn("minus", less, `data-act="${act}" data-d="-${step}" ${lessOk ? "" : "disabled"}`)}<output>${shown}</output>${iconbtn("plus", more, `data-act="${act}" data-d="${step}" ${moreOk ? "" : "disabled"}`)}</span>`;
// The exam's pages that the paper has room for: each a tick box under Exam pages, whose box is ticked with all of them,
// shows − with some, and ticks them all (or, all ticked, none); its name and count fold them. Folded or open as last
// chosen (bdexam); until one is chosen, open where the panel then needs no scrolling (bdExamFit)
function bdExamPieces() {
  const L = BD.L, grid = paperItems().grid.length && L.space;
  return [{ k: "cover", on: L.cover, l: "Covers", after: cvEditLink() },
          ...grid ? [{ k: "grid", on: L.grid, l: "Multiple choice answer grid" }] : [], ...grid && L.grid ? [{ k: "gridHow", on: L.gridHow, l: "Answer grid instructions" }] : [],
          { k: "pad", on: L.pad, l: `Blank pages for booklet printing<small class="bd-setsub">Up to a multiple of 4 pages</small>` },
          ...bdHasEdges() ? [{ k: "edges", on: L.edges, l: `Grey edges<small class="bd-setsub">On the answer booklet's outer edges, as printed</small>` }] : [],
          ...L.space ? [{ k: "extra", on: L.extra > 0, l: "Extra answer pages" }] : []];   // (made only with answer space)
}
function bdExamHtml() {
  const L = BD.L, ps = bdExamPieces(), n = ps.filter(p => p.on).length, open = bdExamOpen();
  const piece = p => p.k === "extra" ? `${checkbox(`data-bd-extra ${p.on ? "checked" : ""}`, p.l)}${p.on ? `<div class="bd-examcount">${bdStepper("bd-extra", L.extra, 1, ["Fewer", L.extra > 1], ["More", L.extra < 6])}</div>` : ""}`
    : `<div class="bd-setrow">${checkbox(`data-bd-set="${p.k}" ${p.on ? "checked" : ""}`, p.l)}${p.after || ""}</div>`;
  return `<div class="bd-group bd-exam"><div class="bd-setrow">${checkbox(`data-bd-exam aria-label="All the exam's pages" ${n === ps.length ? "checked" : ""} data-mixed="${n && n < ps.length ? 1 : 0}"`, "", "", "bd-examall")}
      <button class="bd-examfold" data-act="bd-examfold" aria-expanded="${open}" title="${open ? "Fold them" : "Each of them"}"><b>Exam pages</b><span class="bd-link">${n} of ${ps.length}${icon(open ? "up" : "down")}</span></button></div>
    <div class="bd-exampieces"${open ? "" : " hidden"}>${ps.map(piece).join("")}</div></div>`;
}
const bdExamOpen = () => { const kept = store.get("bdexam"); return kept ? kept === "open" : BD.examFit?.open ?? true; };
// Whether it fits, once for a height of screen and for a paper empty or not (not at each change, which would fold the
// list under the pointer): the panel drawn open, measured; hidden (a narrower screen's Layout, not open), not known yet
function bdExamFit(main) {
  const side = $(".bd-right", main), key = `${innerHeight}|${!paperItems().all.length}`;
  if (store.get("bdexam") || BD.examFit?.key === key || !side?.offsetHeight) return;
  bdExamShow(main, true);
  BD.examFit = { key, open: side.scrollHeight <= side.clientHeight };
  bdExamShow(main, BD.examFit.open);
}
function bdExamShow(main, open) {
  const fold = $(".bd-examfold", main);
  if (!fold) return;
  $(".bd-exampieces", main).hidden = !open;
  fold.setAttribute("aria-expanded", open);
  fold.title = open ? "Fold them" : "Each of them";
  $(".bd-link", fold).lastElementChild.replaceWith(html(icon(open ? "up" : "down")).firstChild);
}
function bdExamAll(on) { bdApply(on ? { ...BD_EXAM, extra: Math.max(1, BD.L.extra) } : Object.fromEntries(Object.keys(BD_EXAM).map(k => [k, k === "extra" ? 0 : false]))); }
// compact, to fit beside the pages without scrolling: a setting with one control is a row (its name, the control at the
// right), then Exam pages, what the questions use (each sheet and the graph paper: the maintainer, 2026-11-03), Questions
function bdLayout() {
  const L = BD.L, hand = BD.space.size, time = bdTime(), typed = CV.words.time?.trim(), inPaper = C.sheets.filter(s => !s.separate);   // (typed: the cover's own words for it, which the marks no longer reach)
  const row = (name, control, note = "") => `<div class="bd-setrow"><span>${name}</span>${control}</div>${note ? `<div class="bd-setnote">${note}</div>` : ""}`;
  const group = (title, body) => `<div class="bd-group">${title ? `<h3 class="fgroup-title">${title}</h3>` : ""}${body}</div>`;
  return `<div class="bd-lay">
    ${group("", `${row("Time allowed", bdStepper("bd-time", typed ? "–" : minutes(time * 60), 5, ["5 minutes less", !typed && time > 5], ["5 minutes more", !typed]),
                      L.time == null && !typed ? "" : `${typed ? "Set by hand on the cover" : "Set by hand"} · <button class="bd-link" data-act="bd-time" data-d="0" title="From the marks, at the exam's pace">Use the marks</button>`)}
      ${bdFormat().single || !sectioned() ? "" : row("Booklets", bdSeg("booklets", twoPapers() ? [["true", "Two", "Paper 1 and Paper 2, each its own booklet"], ["false", "One", "Both papers in one booklet"]]
                                                       : [["true", "Two", "A question paper, and a question and answer booklet"], ["false", "One", "One question and answer booklet"]]))}
      ${row("Answer space", bdSeg("space", [["true", "As in the exam"], ["false", "None"]]),
            L.space && hand ? `${plural(hand, "part")} changed by hand · <button class="bd-link" data-act="bd-spaceall">Reset</button>` : "")}`)}
    ${bdExamHtml()}
    ${inPaper.length || (L.space && paperItems().all.some(id => bdBackOf(id).length)) ? group("For the questions", `${inPaper.map(s => bdSwitch(`data-bd-sheet="${s.id}"`, sheetOn(s.id), esc(s.title))).join("")}
      ${L.space && paperItems().all.some(id => bdBackOf(id).length) ? bdSwitch('data-bd-set="back"', L.back, "Additional graph paper and diagrams") : ""}`) : ""}
    ${group("Questions", `${bdFormat().numbering ? "" : row("Numbering", bdSeg("numbering", [["sections", "Per section"], ["throughout", "Throughout"]]))}
      ${bdSwitch('data-bd-set="relabel"', L.relabel, "Relabel parts")}${bdSwitch('data-bd-set="source"', L.source, "Show where each question is from")}`)}</div>`;
}

// ---------- keeping the paper: saved when you choose (Save, Ctrl+S; the panel says when changes are not saved), the
// recent papers opened from its name. Share says what it would download.
const bdSig = () => JSON.stringify([state.basket, [...BD.keep], [...BD.given], [...BD.space], [...BD.breaks], [...BD.pbreaks], [...BD.msbreaks], BD.L, BD.title, cvSaved()]);
const bdSnap = () => ({ title: BD.title, basket: [...state.basket], keep: [...BD.keep], given: [...BD.given], space: [...BD.space], breaks: [...BD.breaks], pbreaks: [...BD.pbreaks], msbreaks: [...BD.msbreaks], L: structuredClone(BD.L), cover: cvSaved() });
const bdPaperList = () => bdPapers ||= [];
const bdSnapMarks = sn => sn.basket.reduce((t, id) => { const kept = new Map(sn.keep).get(id); return t + (kept ? partsMarks(C.byId[id], bdLeaves(id).filter(p => kept.includes(p.label))) : C.byId[id]?.marks || 0); }, 0);
const bdWhen = dayWord;
const bdDirty = () => bdSig() !== BD.savedSig;            // (changes not saved)
const bdAgo = t => { const m = Math.round((Date.now() - t) / 60000); return m < 1 ? "just now" : m === 1 ? "a minute ago" : m < 60 ? `${m} minutes ago` : m < 1440 ? `at ${new Date(t).toTimeString().slice(0, 5)}` : `on ${bdWhen(t)}`; };
function bdSaveLine() {
  const dirty = bdDirty();
  return `<div class="bd-saveline"><span class="${dirty ? "bd-unsaved" : "bd-saved"}">${!dirty ? `${icon("check")}Saved ${bdAgo(BD.savedAt)}` : "Unsaved"}</span>${btn("Save", "", { sm: true, kind: dirty ? "" : "ghost", attrs: `data-act="bd-save" title="Save (Ctrl+S)" ${dirty ? "" : "disabled"}` })}</div>`;
}
// A paper's name, changed in a window (the paper's name menu, or a saved paper's ⋯ in My library): with Covers off or no
// questions yet, its only way
function bdRename(p = null) {
  let name = p ? p.title : BD.title;
  const done = () => bdRenameTo(p, name);
  dialog("Rename the paper", `<label class="field wide"><span class="sr">The paper's name</span><input type="text" id="bd-rename" maxlength="200" value="${esc(name)}" autocomplete="off"></label>`,
    [["Cancel", "", null], ["Rename", "primary", done]]);
  const input = $("#bd-rename");
  input.oninput = () => { name = input.value; };
  input.onkeydown = ev => { if (ev.key === "Enter") { ev.preventDefault(); $("#layer").innerHTML = ""; done(); } };
  input.focus(); input.select();
}
function bdRenameTo(p, raw) {
  const title = raw.trim().slice(0, 200) || "Untitled paper", clean = p && p.id === BD.current && !bdDirty();
  if (!p || p.id === BD.current) BD.title = title;
  if (p) { p.title = title; p.snap.title = title; if (clean) BD.savedSig = bdSig(); }   // (a saved paper: renamed as saved)
  bdKeepNow();
  redraw();
}
function bdPaperPanel(summary) {                           // the paper's name (its recent papers), whether it is saved, its summary, Export and the rest
  return `<section class="panel bd-panel bd-paper"><div class="panel-body">
    <button class="bd-pname" data-act="bd-papers" aria-haspopup="true" title="Your papers"><b>${esc(BD.title)}</b>${icon("down")}</button>${bdSaveLine()}<p class="bd-sum">${summary}</p>
    <div class="bd-paperacts">${btn("Print…", "print", { kind: "primary", attrs: 'data-act="bd-printwin" aria-haspopup="true"' })}</div>
    <div class="bd-paperacts">${btn("Share", "share", { sm: true, attrs: 'data-act="bd-share"' })}${btn("Start a new paper", "plus", { sm: true, attrs: 'data-act="bd-new"' })}${iconbtn("more", "More", 'data-act="bd-more" aria-haspopup="true"')}</div></div></section>`;
}
function bdSaveNow() {                                     // (into the saved papers: this one's entry, or a new one)
  const list = bdPaperList();
  let p = list.find(x => x.id === BD.current);
  if (!p) { p = { id: `paper-${Date.now()}` }; list.push(p); BD.current = p.id; }
  Object.assign(p, { title: BD.title, at: Date.now(), snap: bdSnap() });
  BD.savedSig = bdSig();
  BD.savedAt = p.at;
  bdKeepNow();
  bkKeep();                                                // (the browser asked to keep this site's storage)
}
function bdSave() { bdSaveNow(); redraw(); toast("Saved"); }
function bdCopyOf(snap, title) {                           // a paper's copy, kept with the saved papers -> its title
  const t = `${title} (copy)`;
  bdPaperList().push({ id: `paper-${Date.now()}`, title: t, at: Date.now(), snap: { ...snap, title: t } });
  bdKeepNow();
  return t;
}
function bdCopy() { toast(`Saved a copy, “${bdCopyOf(bdSnap(), BD.title)}”`); }
function bdAskToSave(then) {                               // (changes not saved: save them first, or leave them) -> whether it asks
  if (!bdDirty() || !state.basket.length && BD.savedSig == null) { then(); return false; }
  dialog("Save the changes first?", `<p>“${esc(BD.title)}” has changes not saved.</p>`, [["Cancel", "", null], ["Don't save", "", then], ["Save", "primary", () => { bdSaveNow(); then(); }]]);
  return true;
}
// A paper into the builder: one of the saved papers (current, its id) as saved unless kept with changes not saved,
// any other (new, shared) not saved yet; a question no longer on the site left out
function bdLoad(sn, current, at, changed = false) {
  Object.assign(BD, { title: sn.title, keep: new Map(sn.keep), given: new Map(sn.given), space: new Map(sn.space), breaks: new Set(sn.breaks), pbreaks: new Set(sn.pbreaks), msbreaks: new Set(sn.msbreaks),
                      hist: { back: [], ahead: [], sig: null, snap: null, course: null }, L: { ...BD_LAYOUT, ...structuredClone(sn.L) }, current, loadedAt: at, sel: null, hov: null, sp: null, choosing: null, zoom: null });
  state.basket = sn.basket.filter(id => C.byId[id]);
  cvLoad(sn.cover);
  Object.assign(BD, { savedSig: !current ? null : changed ? "" : bdSig(), savedAt: at });
  setActiveNav();
}
function bdOpenPaper(id) {
  const p = bdPaperList().find(x => x.id === id);
  if (p) bdAskToSave(() => { bdLoad(p.snap, p.id, p.at); if (state.page === "build") redraw(); else go("build"); window.scrollTo(0, 0); toast(`Opened “${p.title}”`); });
}
// Share: a paper of bank questions only goes as a link (and its QR code), or as a file; one with questions of the
// user's own goes as a file, which carries them. The link holds the whole paper: its questions in order (share codes,
// app.js), the parts kept, stated results as edited, answer space set by hand, page breaks, the layout and the title,
// as base64url JSON, the address naming the course; opening it puts a copy in the builder, not yet saved.
const bdOwnQuestions = () => paperItems().all.some(id => id.startsWith("local-"));
function bdLink() {
  const ids = paperItems().all, at = id => ids.indexOf(id), pairs = m => Object.fromEntries([...m].map(([k, v]) => { const [id, part] = k.split("|"); return [`${at(id)}|${part}`, v]; }));
  const data = { t: BD.title, q: packIds(ids), L: BD.L };
  if (BD.keep.size) data.k = Object.fromEntries([...BD.keep].map(([id, ls]) => [at(id), ls]));
  if (BD.given.size) data.g = pairs(BD.given);
  if (BD.space.size) data.s = pairs(BD.space);
  if (BD.breaks.size) data.b = [...BD.breaks].map(at);
  if (BD.pbreaks.size) data.p = [...BD.pbreaks].map(k => { const [id, part] = k.split("|"); return `${at(id)}|${part}`; });
  if (BD.msbreaks.size) data.m = [...BD.msbreaks].map(at);
  const cover = Object.fromEntries(Object.entries(cvSaved()).map(([k, v]) => [k, k === "words" ? Object.fromEntries(Object.entries(v).filter(([w, x]) => x !== CV_WORDS[w])) : v])
    .filter(([, v]) => v && (typeof v !== "object" || Object.keys(v).length)));   // (the cover as changed)
  if (Object.keys(cover).length) data.c = cover;
  const bytes = new TextEncoder().encode(JSON.stringify(data));
  return `${location.origin}${addressOf("build")}#p-${btoa(String.fromCharCode(...bytes)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "")}`;
}
function bdOpenLink(payload) {                             // a shared paper: a copy of it in the builder, not saved yet
  try {
    const bin = atob(payload.replace(/-/g, "+").replace(/_/g, "/")), data = JSON.parse(new TextDecoder().decode(Uint8Array.from(bin, c => c.charCodeAt(0))));
    const ids = unpackIds(String(data.q || "")), keyed = m => Object.entries(m && typeof m === "object" ? m : {}).map(([k, v]) => { const [i, part] = k.split("|"); return [`${ids[+i]}|${part}`, v]; });
    const snap = bdCleanSnap({ title: data.t || "A shared paper", basket: ids.filter(id => C.byId[id]), keep: Object.entries(data.k && typeof data.k === "object" ? data.k : {}).map(([i, ls]) => [ids[+i], ls]),
                               given: keyed(data.g), space: keyed(data.s), breaks: (Array.isArray(data.b) ? data.b : []).map(i => ids[i]),
                               pbreaks: (Array.isArray(data.p) ? data.p : []).map(k => { const [i, part] = String(k).split("|"); return `${ids[+i]}|${part}`; }), msbreaks: (Array.isArray(data.m) ? data.m : []).map(i => ids[+i]), L: data.L, cover: data.c }, BD.L);
    bdLoad(snap, null, null);
    const lost = ids.length - snap.basket.length;          // (questions the site no longer has: said)
    toast(`Opened a shared paper, “${BD.title}”${lost ? `: ${lost} of its questions ${lost === 1 ? "is" : "are"} not on the site` : ""}`);
  } catch { toast("This link isn't a paper we can open"); }
}
// A paper as kept, from a link or a file (anyone's): the layout's own settings only, each of its kind and
// in its range (from base where missing), ids and part labels of the format's kind, stated results text, the cover
// cleaned (cvFromFile) -> the paper, or null
const BD_ID = /^[\w.-]{1,80}$/, BD_PART = /^[\w.@+-]{1,24}$/;
function bdCleanLayout(raw, base = BD_LAYOUT) {
  const L = raw && typeof raw === "object" ? raw : {}, bool = k => typeof L[k] === "boolean" ? L[k] : base[k];
  return { time: Number.isFinite(L.time) ? Math.max(5, Math.min(600, Math.round(L.time / 5) * 5)) : L.time === null ? null : base.time, booklets: bool("booklets"), space: bool("space"),
           numbering: ["sections", "throughout"].includes(L.numbering) ? L.numbering : base.numbering, cover: bool("cover"),
           sheets: Object.fromEntries(Object.entries(L.sheets && typeof L.sheets === "object" ? L.sheets : base.sheets).filter(([k, v]) => BD_ID.test(k) && typeof v === "boolean")),
           extra: Number.isInteger(L.extra) ? Math.max(0, Math.min(6, L.extra)) : base.extra, back: bool("back"), pad: bool("pad"), edges: bool("edges"), relabel: bool("relabel"), source: bool("source"),
           grid: bool("grid"), gridHow: bool("gridHow") };
}
function bdCleanSnap(raw, base = BD_LAYOUT) {
  if (!raw || typeof raw !== "object") return null;
  const list = v => Array.isArray(v) ? v : [], basket = [...new Set(list(raw.basket).filter(id => typeof id === "string" && BD_ID.test(id)))];
  const key = k => { if (typeof k !== "string") return false; const [id, part, ...more] = k.split("|"); return !more.length && basket.includes(id) && BD_PART.test(part ?? ""); };
  const pairs = (v, ok) => list(v).filter(p => Array.isArray(p) && p.length === 2 && ok(...p));
  return { title: typeof raw.title === "string" && raw.title.trim() ? raw.title.trim().slice(0, 200) : "Untitled paper", basket,
           keep: pairs(raw.keep, (id, ls) => basket.includes(id) && Array.isArray(ls) && ls.length > 0 && ls.every(l => typeof l === "string" && BD_PART.test(l))),
           given: pairs(raw.given, (k, v) => key(k) && typeof v === "string").map(([k, v]) => [k, v.slice(0, 2000)]),
           space: pairs(raw.space, (k, v) => key(k) && Number.isFinite(v)).map(([k, v]) => [k, Math.max(0, Math.min(v, PAGE.h))]),
           breaks: list(raw.breaks).filter(id => basket.includes(id)), pbreaks: list(raw.pbreaks).filter(key), msbreaks: list(raw.msbreaks).filter(id => basket.includes(id)),
           L: bdCleanLayout(raw.L, base), cover: cvFromFile(raw.cover) };
}

// ---------- paper files: a paper as kept (bdSnap) with the questions of your own it holds, to share or keep; My library's
// Import puts one in its course's saved papers (docs/format.md, "What the browser keeps: the bank format": a paper file) ----------
const bdFileOf = (snap, course = C.id) => ({ format: 1, kind: "paper", course, paper: snap,
                                            questions: snap.basket.filter(id => BK.recs.has(id)).map(id => BK.recs.get(id).q), assets: {} });
const bdDownloadPaper = (title, snap) => bkDownload(`${title}.paper.json`, bdFileOf(snap));
// A paper's fields that name its questions, each by how: an id, a question's part ("id|label"), or a pair led by either
// (one list, so a question taken under a new id is renamed everywhere in a paper)
const BD_ID_FIELDS = { basket: "id", breaks: "id", msbreaks: "id", pbreaks: "key", keep: "id pair", given: "key pair", space: "key pair" };
function bdRenamed(snap, own) {
  const key = k => { const i = k.indexOf("|"); return `${own(k.slice(0, i))}${k.slice(i)}`; }, one = { id: own, key };
  return { ...snap, ...Object.fromEntries(Object.entries(BD_ID_FIELDS).map(([f, how]) => {
    const [kind, pair] = how.split(" ");
    return [f, (snap[f] || []).map(v => pair ? [one[kind](v[0]), v[1]] : one[kind](v))];
  })) };
}
// a paper file's paper into its course's saved papers, with the questions of your own it holds (data.known: ids already
// renamed, a backup's) -> {title, course, id, refused (its questions left out), same (one here already as it is)} or null
// (not a paper of a course here)
async function bdImportPaper(data) {
  const course = SITE.courses.find(c => c.id === data?.course), raw = bdCleanSnap(data?.paper);
  if (!course || !raw) return null;
  const { map, refused } = await bkTake(Array.isArray(data.questions) ? data.questions : [], course.id), own = id => map.get(id) ?? data.known?.get(id) ?? id;
  const snap = bdRenamed(raw, own), here = course.id === bdShelfOf;
  const rec = here ? null : BK.papers.get(course.id) || { course: course.id, papers: bdShelves[course.id]?.papers || [], hand: null };
  const list = here ? bdPaperList() : rec.papers, same = list.find(p => JSON.stringify(p.snap) === JSON.stringify(snap));
  if (same) return { title: snap.title, course, id: same.id, refused, same: true };
  const entry = { id: `paper-${Date.now()}${list.length}`, title: snap.title, at: Date.now(), snap };
  if (here) { list.push(entry); await bdKeepNow(); }
  else {                                                   // (another course's: into its record, read when it is next shown)
    if (bdShelves[course.id] && !bdShelves[course.id].papers) bdShelves[course.id].papers = rec.papers;
    rec.papers.push(entry);
    BK.papers.set(course.id, rec);
    await bkWrite("papers", st => st.put(rec), { key: course.id });
  }
  return { title: snap.title, course, id: entry.id, refused };
}
function bdShareWindow() {
  const own = bdOwnQuestions(), link = own ? "" : bdLink();
  $("#layer").innerHTML = `<div class="scrim-layer" data-act="bd-shareclose" data-scrim="1"><div class="dialog bd-sharewin" role="dialog" aria-modal="true" aria-labelledby="bd-share-t">
    <h2 class="dialog-title" id="bd-share-t">Share “${esc(BD.title)}”</h2>
    ${own ? `<p>It has questions of your own, so it goes as a file with them inside.</p><div class="row">${btn("Download the paper file", "download", { kind: "primary", attrs: 'data-act="bd-sharefile"' })}</div>`
      : `<p>The link opens a copy of this paper in the builder.</p><div class="bd-qr" id="bd-qr"><span class="hint">Creating the QR code…</span></div>
        ${linkRowHtml(link)}
        <div class="bd-sharefile"><span>Or as a file</span>${btn("Download", "download", { sm: true, attrs: 'data-act="bd-sharefile"' })}</div>`}
    <div class="dialog-actions">${btn("Close", "", { kind: own || !navigator.share ? "primary" : "", attrs: 'data-act="bd-shareclose"' })}${own || !navigator.share ? "" : btn("Share…", "share", { kind: "primary", attrs: 'data-act="bd-sheet"' })}</div></div></div>`;
  if (!own) qrInto("#bd-qr", link, 200);
}
function bdNewPaper() {                                    // (this one put aside: kept in the saved papers if saved, or back with Undo)
  bdAskToSave(() => {
    const before = { snap: bdSnap(), current: BD.current, at: BD.loadedAt, saved: BD.savedSig, savedAt: BD.savedAt };
    bdLoad({ ...bdBlank(), L: { ...BD.L } }, null, null);
    if (state.page === "build") redraw(); else go("build");
    toast("Started a new paper", () => { bdLoad(before.snap, before.current, before.at); Object.assign(BD, { savedSig: before.saved, savedAt: before.savedAt }); redraw(); });
  });
}

// ---------- printing: a window to tick what prints (each booklet, the answer booklets, the marking instructions), and
// the print view: those pages, each on its own A4 sheet, sent to the browser's print, which also saves a PDF ----------
function bdDocs() {                                        // the paper's documents, drawn afresh: [{key, name, books, book} |
  if (!paperItems().all.length) return [];                 //  {key, name, ms: the marking instructions' pages}]
  const papers = bdBooklets(false), abs = bdAnswerBooks() ? bdBooklets(true) : [];
  return [...papers.map((book, k) => ({ key: `p${k + 1}`, name: papers.length > 1 ? bdBookName(book.def) : "The paper", books: papers, book })),
          ...abs.map((book, k) => ({ key: `a${k + 1}`, name: abs.length > 1 ? bdBookName(book.def) : "The answer booklet", books: abs, book })),
          { key: "ms", name: "Marking scheme", ms: bdSchemePages() },
          ...C.sheets.filter(s => s.separate).map(s => ({ key: `sheet-${s.id}`, name: s.title, apart: s }))];   // (issued apart: ticked if wanted, bdPrintWindow)
}
function bdDocPages(d) {                                   // (a booklet's covers and instructions refer to pages of its own set)
  if (d.ms) return d.ms;
  if (d.apart) { const pages = d.apart.pages.map(({ src }) => ({ kind: "sheet", g: { x: 0, right: PAGE.w, bottom: PAGE.h }, src, sheet: d.apart.id, alt: d.apart.title })); return pages.map((pg, k) => bdPage(pg, k, false, { pages, def: {} })); }
  const was = BD.pagesNow;
  BD.pagesNow = d.books;
  const out = d.book.pages.map((pg, k) => bdPage(pg, k, k === d.book.pages.length - 1, d.book));
  BD.pagesNow = was;
  return out;
}
const bdDocCount = d => d.ms ? d.ms.length : d.apart ? d.apart.pages.length : d.book.pages.length;
const bdDocOver = d => d.apart ? [] : d.ms ? d.ms.map((a4, k) => "over" in a4.dataset ? k + 1 : 0).filter(Boolean) : d.book.pages.map((pg, k) => pg.over ? k + 1 : 0).filter(Boolean);
function bdPrintWindow() {
  const docs = BD.docs ||= bdDocs();
  BD.printing ||= new Set(docs.filter(d => !d.apart).map(d => d.key));
  const row = d => { const n = bdDocCount(d), over = bdDocOver(d);
    return checkbox(`data-bd-print="${d.key}" ${BD.printing.has(d.key) ? "checked" : ""}`, `<b>${d.name}</b>${over.length ? `<small class="bd-printover">${over.length > 1 ? "Pages" : "Page"} ${over.join(", ")} ${over.length > 1 ? "run" : "runs"} past the page</small>` : ""}`,
      `<span class="count">${plural(n, "page")}</span>`); };
  $("#layer").innerHTML = `<div class="scrim-layer" data-act="bd-printclose" data-scrim="1"><div class="dialog bd-printwin" role="dialog" aria-modal="true" aria-labelledby="bd-print-t">
    <h2 class="dialog-title" id="bd-print-t">Print</h2>
    <div class="bd-printlist">${docs.map(row).join("")}</div>${bdMapsHtml()}
    <div class="bd-field"><h3 class="fgroup-title">Download as</h3>${tabs([["each", "A PDF for each"], ["one", "One PDF"]], BD.pdfFiles, "bd-pdffiles", "choice full")}</div>
    <p class="hint">Print on A4 at its actual size (100%), without the browser's headers and footers.</p>
    <div class="dialog-actions">${btn("Cancel", "", { attrs: 'data-act="bd-printclose"' })}<span class="grow"></span>${btn(BD.pdfJob ? "Making the PDF…" : "Download PDF", "download", { attrs: `data-act="bd-pdfgo" ${BD.pdfJob ? "disabled" : ""}` })}${btn("Print", "print", { kind: "primary", attrs: BD.pdfFiles === "each"
      ? 'data-act="bd-printmenu" aria-haspopup="true"' : 'data-act="bd-printgo"' })}</div></div></div>`;   // (a PDF for each: a menu of the documents, each its own print job)
}
// The paper's maps (Geography's Ordnance Survey maps), each a PDF of its own at its printed size (the maintainer's
// decision, docs/courses/subjects.md#decisions): listed under the documents, never printed with them on A4
const bdMaps = () => bdSupps().filter(x => x.s.map);
function bdMapsHtml() {
  const maps = bdMaps(), cm = pt => Math.round(pt / 72 * 2.54);
  return maps.length ? `<div class="bd-field"><h3 class="fgroup-title">${maps.length > 1 ? "Maps, a PDF each" : "Map, a PDF of its own"}</h3>${maps.map((x, k) => {
    const [w, h] = x.s.pages[0].size;
    return `<div class="bd-maprow"><span><b>${esc(x.s.title)}</b><small>${cm(w)} × ${cm(h)} cm, as printed · for question${x.nums.length > 1 ? "s" : ""} ${x.nums.join(", ")}</small></span>${btn("PDF", "download", { sm: true, attrs: `data-act="bd-mappdf" data-v="${k}" title="Download the map as a PDF"` })}</div>`;
  }).join("")}</div>` : "";
}
async function bdMapPdf(x) {
  const name = `${BD.title} – ${x.s.title}.pdf`;
  try { pdfSave(name, await pdfMap(x.s, name)); toast(`Downloaded “${name}”`); }
  catch (err) { console.error(err); toast("The PDF could not be made"); }
}
const bdPrintName = d => { const n = d.name[0].toLowerCase() + d.name.slice(1); return n.startsWith("the ") ? n : `the ${n}`; };   // ("the marking scheme")
const bdDrawn = view => Promise.all([document.fonts.ready, ...$$("img", view).map(img => img.decode().catch(() => {}))]);   // (fonts and pictures in)
function bdPrintView(docs, raw = false) {                  // (off screen: only print shows it; raw: a point a pixel, for the PDF)
  const old = $("#printview");
  for (const url of old?._urls || []) URL.revokeObjectURL(url);
  old?.remove();
  const view = document.createElement("div");
  view.id = "printview";
  view._urls = [];
  view.classList.toggle("pv-raw", raw);
  for (const d of docs) for (const pg of bdDocPages(d)) {
    const sheet = document.createElement("div");
    sheet.className = "pv-sheet";
    sheet.appendChild(pg);
    view.appendChild(sheet);
  }
  for (const img of $$("img", view)) img.loading = "eager";
  document.body.appendChild(view);
  return view;
}
async function bdPrint(keys, docs = BD.docs.filter(d => keys.includes(d.key))) {   // (its pictures and fonts in before the browser's print)
  if (!docs.length) return toast("Nothing ticked to print");
  const view = bdPrintView(docs);
  await bdDrawn(view);
  await bdFlatten(view);
  print();
}
// Chromium prints a drawing through a mask (Graphic Communication's drawings carry soft masks) with a faint frame round
// it: each printed as a picture instead, as Download PDF draws it (PDF_RASTER px a point)
async function bdFlatten(view) {
  for (const img of $$("img", view)) {
    if (!MASKED.has(img.src) || !img.naturalWidth) continue;
    const w = Math.ceil(img.offsetWidth * PDF_RASTER), cv = Object.assign(document.createElement("canvas"), { width: w, height: Math.ceil(w * img.naturalHeight / img.naturalWidth) });
    cv.getContext("2d").drawImage(img, 0, 0, cv.width, cv.height);
    const blob = await new Promise(done => cv.toBlob(done));
    cv.width = cv.height = 0;                              // (its pixels let go: one at a time)
    if (!blob) continue;
    img.src = URL.createObjectURL(blob);
    view._urls.push(img.src);
    await img.decode().catch(() => {});
  }
}
// Download PDF: the documents ticked, as drawn for the window, a PDF each or one, named the paper's and (holding one)
// the document's. The window shows how far it has got; closing it stops it
async function bdDownloadPdf() {
  const docs = BD.docs.filter(d => BD.printing.has(d.key)), files = BD.pdfFiles === "one" ? [docs] : docs.map(d => [d]);
  if (!docs.length) return toast("Nothing ticked to download");
  const job = BD.pdfJob = {}, all = sum(docs, bdDocCount), names = [];
  let done = 0;
  bdPrintWindow();
  const step = () => { if (BD.pdfJob !== job) return false;
    const l = $('.bd-printwin [data-act="bd-pdfgo"] .lbl');
    if (l) l.textContent = `Making the PDF… ${Math.round(++done / all * 100)}%`; };
  try {
    for (const ds of files) {
      const out = await pdfOf(ds, BD.title, step), name = `${BD.title}${ds.length === 1 ? ` – ${ds[0].name}` : ""}.pdf`;
      if (!out) return;
      pdfSave(name, out.bytes);
      names.push(name);
    }
    toast(names.length > 1 ? `Downloaded ${names.length} PDFs` : `Downloaded “${names[0]}”`);
  } catch (err) { console.error(err); toast("The PDF could not be made"); }
  finally { if (BD.pdfJob === job) { BD.pdfJob = BD.docs = null; bdCloseLayer(); } }
}
addEventListener("afterprint", () => { const v = $("#printview"); for (const url of v?._urls || []) URL.revokeObjectURL(url); v?.remove(); });
const bdInView = () => { const shown = BD.scheme ? "ms" : BD.answers && bdAnswerBooks() ? "a" : "p"; return bdDocs().filter(d => d.key.startsWith(shown)); };
addEventListener("beforeprint", () => {                    // (the browser's own print from its menu, on the builder: the pages in
  if (state.page !== "build" || $("#printview") || !paperItems().all.length) return;   //  view, as drawn: it gives no time to
  bdPrintView(bdInView());                                 //  print a drawing through a mask as a picture, as Ctrl+P does)
});

// ---------- working on the pages: a question's tools, a part's answer space ----------
// They float over the pages (in the canvas, at the screen's size whatever the zoom), placed from what they belong to.
function bdQuestionAt(ev) {                                // the question at the pointer's height on a page, margins included
  const page = ev.target.closest?.(".bd-page");
  if (!page) return null;
  if (page.classList.contains("bd-mspage")) return $$(".bd-msblock[data-item]", page).find(b => { const r = b.getBoundingClientRect(); return ev.clientY >= r.top - 6 && ev.clientY < r.bottom; })?.dataset.item ?? null;
  const y = (ev.clientY - page.getBoundingClientRect().top) / BD.z;
  for (const b of $$(".bd-block[data-item]", page)) { const t = parseFloat(b.style.top); if (y >= t - 6 && y < t + parseFloat(b.style.height)) return b.dataset.item; }
  return null;
}
const bdToolsHtml = id => `<span class="bd-qlabel" title="${esc(shortLabel(C.byId[id]))}">Q${bdNumbers()[id]}</span>${bdActs(id).map(([act, l, ic, ok, danger, word, on]) =>
  `<button class="btn sm ghost${danger ? " danger" : ""}" ${bdActAttrs(id, act)} title="${l}" ${ok ? "" : "disabled"}${on == null ? "" : ` aria-pressed="${on}"`}>${icon(ic)}<span class="lbl">${word}</span></button>`).join("")}`;
const bdSpaceEl = key => { const [id, part] = key.split("|"); return $(`.bd-space[data-item="${id}"][data-part="${part}"]`); };
// how much more a space can take: down to the foot of its page, the parts after it then going to the next page
// (bdOverflows: the maintainer's bug list, 2026-10-29); a working space inside a part only down to the rest of its
// question there (a part is not split)
const bdUnder = key => {                                   // the room under its question's blocks on its page
  const el = bdSpaceEl(key), id = el.dataset.item;
  return +el.parentElement.dataset.bottom - Math.max(...$$(`.bd-block[data-item="${id}"]`, el.parentElement).map(b => parseFloat(b.style.top) + parseFloat(b.style.height)));
};
function bdSpaceRoom(key) {
  const el = bdSpaceEl(key);
  if (!el) return 0;
  return Math.max(0, key.includes("@") ? bdUnder(key) : +el.parentElement.dataset.bottom - parseFloat(el.style.top) - parseFloat(el.style.height));
}
// a space grown past the room under its question (under: bdUnder before it grew): a new page after its part, so the
// parts after it go to the next page and the question stays (place in booklet.js keeps it whole only to that break)
const bdOverflows = (key, grow, under) => { if (!key.includes("@") && grow > under + 0.5) BD.pbreaks.add(key); };
function bdSpaceHtml(key) {
  const [id, part] = key.split("|"), el = bdSpaceEl(key), pt = el ? parseFloat(el.style.height) : bdSpaceOf(id, part), room = bdSpaceRoom(key);
  const first = $(`.bd-block[data-item="${id}"][data-first]`), page = el?.parentElement;
  const canBreak = !BD.breaks.has(id) && first?.parentElement === page && $$(".bd-block[data-item]", page).some(b => b.dataset.item !== id && parseFloat(b.style.top) < parseFloat(first.style.top));
  const whose = part === "q" ? `question ${bdNumbers()[id]}` : bdShown(id, part.split("@")[0]), inner = part.includes("@");
  return `<div class="bd-shandle" data-key="${key}" title="Drag to change the space; double-click for the exam's size" role="separator" aria-label="${inner ? "Working space" : "Answer space"} for ${whose}"><i></i><span class="bd-shsize"></span></div>
    <div class="bd-spill">${iconbtn("minus", "A line less", `data-act="bd-sp" data-key="${key}" data-d="-1" ${pt > 0 ? "" : "disabled"}`)}<span class="bd-slabel">${bdLines(pt, key)}</span>${iconbtn("plus", "A line more", `data-act="bd-sp" data-key="${key}" data-d="1" ${room >= 1 ? "" : "disabled"}`)}
      ${iconbtn("undo", "The exam's size", `data-act="bd-spreset" data-key="${key}" ${BD.space.has(key) ? "" : "disabled"}`)}
      ${inner ? "" : iconbtn("pagebreak", BD.pbreaks.has(key) ? "Remove the page break after this part" : "Start a new page after this part", `data-act="bd-pbreak" data-key="${key}" aria-pressed="${BD.pbreaks.has(key)}"`)}</div>
    <div class="bd-sfull">The page is full${canBreak ? `<button data-act="bd-break" data-id="${id}">Start Q${bdNumbers()[id]} on a new page</button>` : ""}</div>`;
}
function bdTools() {                                       // what the tools show, then where
  bdPaint();
  const q = $(".bd-qtools"), s = $(".bd-stools");
  if (!q || !s) return;
  const id = BD.hov || BD.sel, key = BD.sp;                // (on touch, the question tapped)
  q.hidden = !id || !$(`:is(.bd-block, .bd-msblock)[data-item="${id}"][data-first]`);
  if (!q.hidden && q.dataset.id !== id) {
    q.innerHTML = bdToolsHtml(id); q.dataset.id = id;
    q.classList.remove("narrow"); Object.assign(q.style, { maxWidth: "", left: "0px" });
    q.dataset.w = q.offsetWidth;                           // (its width with its words, nothing limiting it: bdPlaceTools)
  }
  s.hidden = !key || !bdSpaceEl(key);
  for (const el of $$(".bd-space.on")) el.classList.remove("on");
  if (!s.hidden) bdSpaceEl(key).classList.add("on");
  if (!s.hidden && s.dataset.key !== key) { s.innerHTML = bdSpaceHtml(key); s.dataset.key = key; s.classList.toggle("full", bdSpaceRoom(key) < 1); }
  bdPlaceTools();
}
function bdPlaceTools() {
  const canvas = $(".bd-canvas"), q = $(".bd-qtools"), s = $(".bd-stools");
  if (!canvas || !q) return;
  const c = canvas.getBoundingClientRect();
  if (!q.hidden) {                                         // (over the question's first block, at its right, inside its page as
    const first = $(`:is(.bd-block, .bd-msblock)[data-item="${q.dataset.id}"][data-first]`);   //  the canvas shows it: on a narrow
    if (first) {                                           //  page its words go, its icons keeping their names)
      const r = first.getBoundingClientRect(), pg = first.closest(".bd-page").getBoundingClientRect();
      const lo = Math.max(pg.left, c.left) + 4, hi = Math.min(pg.right, c.right) - 4;
      q.classList.toggle("narrow", +q.dataset.w > hi - lo);
      q.style.maxWidth = `${Math.max(0, hi - lo)}px`;
      const w = q.offsetWidth;
      Object.assign(q.style, { left: `${Math.max(lo, Math.min(hi - w, r.right + 6 - w)) - c.left}px`, top: `${r.top - c.top - q.offsetHeight - 3}px` });
    }
  }
  if (!s.hidden) {
    const sp = bdSpaceEl(s.dataset.key);
    if (sp) { const r = sp.getBoundingClientRect(); Object.assign(s.style, { left: `${r.left - c.left}px`, top: `${r.top - c.top}px`, width: `${r.width}px`, height: `${r.height}px` }); }
  }
  const x = $(".bd-pdrop");
  if (x && !x.hidden) {
    const block = bdPartBlock(x.dataset.id, x.dataset.part);
    if (block) { const r = block.getBoundingClientRect(); Object.assign(x.style, { left: `${r.left - c.left - 24}px`, top: `${r.top - c.top - 2}px` }); }
  }
}
// ---------- a part taken out where it stands: an × beside it as it is pointed at, Undo in the message. Choose parts holds
// the rest; a part kept that used the one taken out opens it, for what to state instead ----------
const bdPartBlock = (id, part) => $(`.bd-block[data-item="${id}"][data-part="${part}"]:not(.bd-space, .bd-givenblock)`);
function bdPartsOut(id, part) {                            // the leaves part takes out; none where it is no part, or all that is left
  const kept = BD.keep.get(id) || bdLeaves(id).map(p => p.label), out = kept.filter(l => l === part || l.startsWith(`${part}.`));
  return C.byId[id]?.type === "written" && out.length < kept.length ? out : [];
}
function bdPartHover(ev) {
  const x = $(".bd-pdrop");
  if (!x) return;
  const block = ev.target.closest?.(".bd-block[data-part]"), id = block?.dataset.item, part = block?.dataset.part.split("@")[0];
  const on = id && !BD.scheme && !block.closest(".bd-abspace, .bd-ab .bd-abspace") && bdPartsOut(id, part).length && bdPartBlock(id, part);
  if (!on) { if (!x.hidden) BD.pxTimer ||= setTimeout(() => { BD.pxTimer = 0; x.hidden = true; }, 300); return; }
  clearTimeout(BD.pxTimer); BD.pxTimer = 0;
  if (x.hidden || x.dataset.id !== id || x.dataset.part !== part) {
    x.hidden = false;
    Object.assign(x.dataset, { id, part });
    x.title = `Remove ${bdShown(id, part)}`;
    x.setAttribute("aria-label", x.title);
    bdPlaceTools();
  }
}
function bdDropPart(id, part) {
  const was = BD.keep.get(id), name = bdShown(id, part), out = new Set(bdPartsOut(id, part));
  BD.keep.set(id, (was || bdLeaves(id).map(p => p.label)).filter(l => !out.has(l)));
  if (bdLeaves(id).some(p => bdKeeps(id, p.label) && bdMissing(id, p).length)) BD.choosing = id;
  $(".bd-pdrop").hidden = true;
  redraw();
  toast(`${name} removed`, () => bdUndo(-1));
}
// A space's change re-flows the pages; the space's top stays where it was on the screen (the page scrolls to keep it
// there), so its tools stay under the pointer even when its question moves to another page.
function bdRedrawAt(key) {
  const top = bdSpaceEl(key)?.getBoundingClientRect().top;
  redraw();
  const now = bdSpaceEl(key)?.getBoundingClientRect().top;
  if (top != null && now != null && Math.abs(now - top) > 1) window.scrollBy(0, now - top);
}
function bdKeepSpace(key, pt) {                            // (a space as set, or forgotten when it is the exam's)
  const [id, part] = key.split("|"), exam = bdExamSpace(id, part).h;
  if (Math.abs(pt - exam) < 0.5) BD.space.delete(key); else BD.space.set(key, pt);
}
// a question's answer spaces in a window (its ⋯'s Answer space…, for the keyboard): each with a line less, a
// line more and the exam's size, as the pill over a space has
function bdSpacesHtml(id) {
  const keys = [...new Set($$(`.bd-space[data-item="${id}"]`).map(el => `${id}|${el.dataset.part}`))];
  return keys.map(key => {
    const part = key.split("|")[1], pt = parseFloat(bdSpaceEl(key)?.style.height) || 0, inner = part.includes("@");
    return `<div class="bd-sprow"><span>${part === "q" ? "The question" : esc(bdShown(id, part.split("@")[0]))}${inner ? " (working space)" : ""}</span><span class="stepper">
      ${iconbtn("minus", "A line less", `data-act="bd-sp" data-key="${key}" data-d="-1" ${pt > 0 ? "" : "disabled"}`)}<span class="bd-slabel">${bdLines(pt, key)}</span>
      ${iconbtn("plus", "A line more", `data-act="bd-sp" data-key="${key}" data-d="1" ${bdSpaceRoom(key) >= 1 ? "" : "disabled"}`)}
      ${iconbtn("undo", "The exam's size", `data-act="bd-spreset" data-key="${key}" ${BD.space.has(key) ? "" : "disabled"}`)}</span></div>`;
  }).join("");
}
function bdSpacesAgain(t) {                                // (the window's rows as the pages now draw them, the button pressed focused again)
  const w = $("[data-spaces]");
  if (!w) return;
  const at = `[data-act="${t.dataset.act}"][data-key="${t.dataset.key}"]${t.dataset.d ? `[data-d="${t.dataset.d}"]` : ""}`;
  requestAnimationFrame(() => { w.innerHTML = bdSpacesHtml(w.dataset.spaces); $(at, w)?.focus(); });
}
function bdSetSpace(key, pt) { bdKeepSpace(key, Math.max(0, Math.min(bdMaxSpace(), pt))); bdRedrawAt(key); }

// resizing a space by its handle (the first button or one finger): it starts once the pointer has moved 3 px (a click
// changes nothing, so a double-click can reset it), goes by half lines from where it was, from nothing up to as far
// as its page allows; the content under it on the page moves as it goes, the size shows on the handle, and the pages
// re-flow on release. A space at nothing stays as a dashed line, to be pulled open again.
let bdSpaceDrag = null;
document.addEventListener("pointerdown", ev => {
  const h = ev.target.closest?.(".bd-shandle");
  if (!h || ev.button > 0 || bdSpaceDrag) return;
  ev.preventDefault();
  const el = bdSpaceEl(h.dataset.key);
  if (!el) return;
  const top = parseFloat(el.style.top), h0 = parseFloat(el.style.height);
  const style = bdExamSpace(...h.dataset.key.split("|")).style;
  bdSpaceDrag = { key: h.dataset.key, el, handle: h, pid: ev.pointerId, y: ev.clientY, h0, pt: h0, on: false, max: h0 + bdSpaceRoom(h.dataset.key), under: bdUnder(h.dataset.key),
                  style, dx: +el.dataset.dx || 0, snap: style?.k === "lines" ? style.pitch : BD_SNAP,
                  after: $$(".bd-block, .bd-brkmark", el.parentElement).filter(b => b !== el && parseFloat(b.style.top) >= top + (h0 ? 0.5 : 0)) };
  h.setPointerCapture(ev.pointerId);
});
document.addEventListener("pointermove", ev => {
  const d = bdSpaceDrag;
  if (!d || ev.pointerId !== d.pid) return;
  if (!d.on) {
    if (Math.abs(ev.clientY - d.y) < 3) return;
    d.on = true;
    document.body.classList.add("bd-resizing");
  }
  d.pt = Math.max(0, Math.min(d.max, d.h0 + Math.round((ev.clientY - d.y) / BD.z / d.snap) * d.snap));
  const dy = d.pt - d.h0;
  d.el.style.height = `${d.pt}px`;
  if (d.style) { for (const x of d.el.querySelectorAll(".bd-arule, .bd-abox")) x.remove(); d.el.insertAdjacentHTML("beforeend", bdSpaceInk(d.style, d.pt, d.dx)); }
  d.el.classList.toggle("bd-zero", !d.pt);
  for (const b of d.after) b.style.transform = dy ? `translateY(${dy}px)` : "";
  const s = $(".bd-stools");
  for (const lbl of $$(".bd-slabel, .bd-shsize", s)) lbl.textContent = bdLines(d.pt, d.key);
  s.classList.toggle("full", d.pt >= d.max - 0.5);
  bdPlaceTools();
});
// However the drag ends (released, cancelled, the pointer lost), the pages are drawn again from the sizes kept, once
// the browser has finished with the release.
function bdSpaceDone(ev, commit) {
  const d = bdSpaceDrag;
  if (!d || ev.pointerId !== d.pid) return;
  bdSpaceDrag = null;
  if (!d.on) return;                                       // (a click: nothing changed)
  document.body.classList.remove("bd-resizing");
  BD.noClick = true;                                       // (the click that ends the drag lands nowhere)
  if (commit && d.pt !== d.h0) { bdOverflows(d.key, d.pt - d.h0, d.under); bdKeepSpace(d.key, d.pt); }
  requestAnimationFrame(() => bdRedrawAt(d.key));
}
document.addEventListener("pointerup", ev => bdSpaceDone(ev, true));
document.addEventListener("pointercancel", ev => bdSpaceDone(ev, false));
document.addEventListener("lostpointercapture", ev => { if (ev.target.closest?.(".bd-shandle")) bdSpaceDone(ev, true); });
document.addEventListener("dragstart", ev => { if (state.page === "build" && ev.target.closest?.(".bd-stools, .bd-page")) ev.preventDefault(); });
document.addEventListener("dblclick", ev => {                // (a double-click on the handle: the exam's size)
  const h = ev.target.closest?.(".bd-shandle");
  if (!h || !BD.space.has(h.dataset.key)) return;
  BD.space.delete(h.dataset.key);
  bdRedrawAt(h.dataset.key);
});

// the pointer (a mouse) over the pages: the question and the space under it, with a moment's grace on leaving so the
// pointer can reach their tools; over the contents: a row's preview
document.addEventListener("pointermove", ev => {
  if (state.page !== "build" || ev.pointerType !== "mouse" || bdDrag?.on || bdSpaceDrag) return;
  bdRowPreview(ev.target.closest?.(".bd-crow, .bd-pwin .bd-prow"));
  const near = el => { if (!el || el.hidden) return false; const r = el.getBoundingClientRect(); return ev.clientX > r.left - 10 && ev.clientX < r.right + 10 && ev.clientY > r.top - 10 && ev.clientY < r.bottom + 10; };
  if (near($(".bd-pdrop"))) { clearTimeout(BD.pxTimer); BD.pxTimer = 0; return; }        // (on a part's ×)
  bdPartHover(ev);
  if (near($(".bd-qtools"))) { clearTimeout(BD.hovTimer); BD.hovTimer = 0; return; }    // (on its tools, or on the way to them)
  if (ev.target.closest?.(".bd-shandle, .bd-spill, .bd-sfull") || near($(".bd-stools:not([hidden]) .bd-spill"))) { clearTimeout(BD.spTimer); BD.spTimer = 0; clearTimeout(BD.hovTimer); BD.hovTimer = 0; return; }
  const id = bdQuestionAt(ev), sp = ev.target.closest?.(".bd-space"), key = sp ? `${sp.dataset.item}|${sp.dataset.part}` : null;
  if (id) { clearTimeout(BD.hovTimer); BD.hovTimer = 0; if (id !== BD.hov) { BD.hov = id; bdTools(); } }
  else if (BD.hov && !BD.hovTimer) BD.hovTimer = setTimeout(() => { BD.hovTimer = 0; BD.hov = null; bdTools(); }, 400);
  if (key) { clearTimeout(BD.spTimer); BD.spTimer = 0; if (key !== BD.sp) { BD.sp = key; bdTools(); } }
  else if (BD.sp && !BD.spTimer) BD.spTimer = setTimeout(() => { BD.spTimer = 0; BD.sp = null; bdTools(); }, 400);
});

// Undo and redo (Ctrl+Z, Ctrl+Y or Ctrl+Shift+Z): every change to the paper a step, seen as the pages are drawn again. A
// paper opened starts afresh
function bdStep() {
  const H = BD.hist, sig = bdSig();
  if (H.course !== C.id) Object.assign(H, { back: [], ahead: [], snap: null, sig: null, course: C.id });
  if (sig === H.sig) return;
  if (H.snap) { H.back.push(H.snap); if (H.back.length > 100) H.back.shift(); H.ahead = []; }
  Object.assign(H, { sig, snap: bdSnap() });
}
function bdUndo(dir) {
  const H = BD.hist, [from, to] = dir < 0 ? [H.back, H.ahead] : [H.ahead, H.back];
  if (!from.length) return toast(dir < 0 ? "Nothing to undo" : "Nothing to redo");
  const sn = from.pop(), { savedSig, savedAt, zoom } = BD;
  to.push(H.snap);
  bdLoad(sn, BD.current, BD.loadedAt);
  Object.assign(BD, { hist: H, savedSig, savedAt, zoom });
  Object.assign(H, { snap: sn, sig: bdSig() });
  redraw();
}
// Undo and Redo in the site's bar while the builder is open, on a tablet or a desktop (a phone has no room for them:
// the maintainer, 2026-11-03), each greyed with nothing to take back or bring back
function bdBarTools() {
  const box = $("#nb-tools");
  if (!box) return;
  const H = BD.hist, on = state.page === "build" && state.mode !== "phone";
  box.innerHTML = on ? `${iconbtn("undo", "Undo (Ctrl+Z)", `data-act="bd-undo" data-d="-1" ${H.back.length ? "" : "disabled"}`)}${iconbtn("redo", "Redo (Ctrl+Y)", `data-act="bd-undo" data-d="1" ${H.ahead.length ? "" : "disabled"}`)}<span class="nb-sep" aria-hidden="true"></span>` : "";
}
onRender(bdBarTools);
onBar(bdBarTools);
// The paper, its answer booklet or its marking scheme in turn: the question at the top of the view stays there
function bdSwapView(change) {
  const line = Math.max($("#navbar").getBoundingClientRect().bottom + 8, $(".bd-head")?.getBoundingClientRect().bottom ?? 0), pick = ":is(.bd-block, .bd-msblock)[data-item]";   // (under the view's switch)
  const id = $$(pick).find(b => b.getBoundingClientRect().bottom > line)?.dataset.item;
  const top = id ? Math.max(line, $(`${pick.replace("[data-item]", `[data-item="${id}"]`)}`).getBoundingClientRect().top) : 0;
  change();
  redraw();
  const now = id && $(`${pick.replace("[data-item]", `[data-item="${id}"]`)}`), sheets = $(".bd-sheets");
  if (now && sheets) docScroller(sheets, "y").scrollTop += now.getBoundingClientRect().top - top;
}

// ---------- the page ----------
const bdAddSlot = () => `<button class="bd-addslot" data-act="bd-addq">${icon("plus")}<span>Add questions</span></button>`;
const BD_SLOT = { gap: 12, least: 44, most: 120 };           // (Add questions on the paper, pt: its gap under the end mark, its height)
// Add questions right under the paper's last end mark, on the screen's page only (print and PDF lay out their own), where
// the page has room; else after the last page
function bdPlaceAddSlot(books, main) {
  const b = books.at(-1), k = b.pages.findLastIndex(pg => pg.blocks?.some(x => x.head === "end"));
  if (k < 0) return;
  const pg = b.pages[k], mark = pg.blocks.find(x => x.head === "end"), top = mark.y + mark.h + BD_SLOT.gap, room = pg.g.bottom - top;
  if (room < BD_SLOT.least) return;
  const slot = $(".bd-scroll > .bd-addslot", main), page = $$(`#bd-book-${b.n} .bd-page`, main)[k];
  Object.assign(slot.style, { left: `${pg.g.x}px`, top: `${top}px`, right: `${595.28 - pg.g.right}px`, height: `${Math.min(BD_SLOT.most, room)}px` });
  page.appendChild(slot);
}
function renderBuild(main) {
  if (location.hash.startsWith("#p-")) {                   // (a shared paper's link: opened once, then the address is the builder's;
    const payload = location.hash.slice(3);                //  the paper in hand's changes not saved asked about first, the paper
    history.replaceState(null, "", location.pathname);     //  drawn under the question)
    if (!bdAskToSave(() => { bdOpenLink(payload); render(); })) return;   // (its questions loaded first)
  }
  const keep = [$(".bd-left")?.scrollTop || 0, $(".bd-right")?.scrollTop || 0];
  const { all } = paperItems();
  if (!bdAnswerBooks()) BD.answers = false;
  const books = all.length ? bdBooklets() : [];
  BD.books = books.map(b => b.pages.length);
  BD.pagesNow = books;                                     // (the covers give the page a sheet or the grid is on)
  const pageCount = sum(books, b => b.pages.length);
  const ms = BD.scheme && all.length;
  const summary = all.length ? `${plural(all.length, "question")} · ${bdSummaryMarks(all)} · ${plural(pageCount, "page")}` : "";
  const x = cls => iconbtn("x", "Close", 'data-act="bd-close"', `bd-x ${cls}`);
  // over the pages, what they show as one switch, the panels' buttons beside it where those are closed; the zoom and
  // pages across in the canvas's corner at their foot (the maintainer, 2026-11-04)
  const add = `<button class="btn narrow-only" data-act="bd-addq" title="Add questions">${icon("plus")}<span class="lbl">Add<span class="bd-addmore"> questions</span></span></button>`;
  const head = `<div class="bd-head"><div class="bd-hpanels">${btn("Contents", "list", { kind: "bd-sidebtn", attrs: 'data-act="bd-side" title="Contents"' })}${add}</div>
      ${all.length ? `<div class="bd-views">${tabs(bdShows(), bdViewOn(), "bd-jump", "choice bd-jump")}</div>` : ""}
      <div class="bd-hpaper">${btn("Paper", "sliders", { kind: "bd-laybtn", attrs: `data-act="bd-lay" aria-pressed="${BD.layOpen}" title="The paper: saving, printing, sharing and its layout"` })}</div></div>`;
  const corner = all.length ? `<div class="bd-corner" role="toolbar" aria-label="Zoom and pages across">
      <div class="zoom">${iconbtn("zoomout", "Zoom out", 'data-act="bd-zoom" data-d="-1"')}<button class="zoomval bd-zoomval" data-act="bd-zoom" data-d="0" title="Fit the pages to the space">100%</button>${iconbtn("zoomin", "Zoom in", 'data-act="bd-zoom" data-d="1"')}</div>
      ${tabs([["column", "One page", "page1", "One page across"], ["spread", "Two pages", "page2", "Two pages across"]], BD.view, "bd-view", "choice icons-only")}</div>` : "";
  const empty = `<div class="empty"><span class="empty-icon">${icon("build")}</span><h2>No questions yet</h2><p>Add questions and they appear here as pages.</p>${btn("Add questions", "plus", { kind: "primary", attrs: 'data-act="bd-addq"' })}</div>`;
  const contentsActs = `${all.length ? iconbtn("more", "Contents options", 'data-act="bd-cmenu" aria-haspopup="true"') : ""}${x("bd-x-side")}`;
  main.innerHTML = `<h1 class="sr">Paper builder: ${esc(BD.title)}</h1><div class="bd${BD.layOpen ? " lay-open" : ""}${BD.sideOpen ? " side-open" : ""}">
    <div class="bd-body">
      <aside class="bd-side bd-left" aria-label="Contents">${panel(`Contents <span class="count">${all.length || ""}</span>`, bdContents(), { actions: contentsActs, cls: "bd-panel bd-contents" })}
        ${all.length ? panel("Marks breakdown", bdBalance(), { cls: "bd-panel" }) : ""}</aside>
      <section class="bd-canvas" aria-label="The paper's pages">${head}
        <div class="bd-scroll">${!all.length ? empty : ms ? `<section class="bd-book" data-n="ms"><h2 class="bd-booklabel">Marking scheme</h2><div class="bd-sheets" data-view="${BD.view}"></div></section>`
          : books.map(b => `<section class="bd-book" id="bd-book-${b.n}" data-n="${b.n}">${books.length > 1 || BD.answers ? `<h2 class="bd-booklabel">${esc(books.length > 1 || BD.answers ? bdBookName(b.def) : "The paper")}<span> · ${plural(b.pages.length, "page")}</span></h2>` : ""}<div class="bd-sheets" data-view="${BD.view}"></div></section>`).join("")
          + bdAddSlot()}</div>
        <div class="bd-qtools" role="toolbar" aria-label="The question's tools" hidden></div><div class="bd-stools" hidden></div><button class="bd-pdrop" data-act="bd-pdrop" hidden>${icon("x")}</button>
        ${corner}</section>
      <aside class="bd-side bd-right" aria-label="The paper and its layout">${bdPaperPanel(summary)}${panel("Layout", bdLayout(), { actions: x("bd-x-lay"), cls: "bd-panel bd-layout" })}</aside>
    </div><div class="bd-scrim" data-act="bd-close"></div></div>`;
  if (ms) for (const pg of bdSchemePages()) $(".bd-sheets", main).appendChild(pg);
  else {
    const later = BD.later = BD.eager ? null : [];          // (the questions' drawings: those in view first, bdDrawLater)
    books.forEach((b, i) => {
      const box = $$(".bd-sheets", main)[i];
      b.pages.forEach((pg, k) => box.appendChild(bdPage(pg, k, k === b.pages.length - 1, b, later)));
    });
  }
  if (!ms && all.length) bdPlaceAddSlot(books, main);
  [$(".bd-left", main).scrollTop, $(".bd-right", main).scrollTop] = keep;
  const exam = $("[data-bd-exam]", main);
  if (exam) exam.indeterminate = exam.dataset.mixed === "1";   // (some of the exam's pages: −)
  bdExamFit(main);
  $("#bd-rowpv")?.remove();
  bdObs.disconnect();
  const scroll = $(".bd-scroll", main);
  bdObs.observe(scroll);
  scroll.addEventListener("scroll", bdPlaceTools, { passive: true });
  bdFit();
  bdTools();
  bdSpy();
  bdPartsWindow();
  cvFit();
  bdStep();
  queueMicrotask(bdDrawLater);                             // (after the page is scrolled back to where it was, before it is seen)
}
// Every change draws the pages again, and a question's blocks were most of that (a full exam's 68 pages: 57 of 71 ms
// placing them, on the laptop, 2026-11-03). So the pages are made whole but for their questions' drawings, each block
// its box at its place and size; the blocks in view, and a screen round them, are drawn at once, the rest a few at a
// time after, in the background, a newer drawing of the pages ending an older's (the maintainer's choice).
// bdDrawAll draws what is left at once; BD.eager draws everything as the pages are made, as before.
const bdDrawBlock = ([wrap, b]) => { if (wrap.isConnected && !b.el) wrap.prepend(bdBlockEl(b)); };
function bdDrawLater() {
  const gen = ++BD.drawGen, list = BD.later || [];
  const near = ([wrap]) => { const r = wrap.getBoundingClientRect(); return r.bottom > -innerHeight && r.top < 2 * innerHeight; };
  const now = list.filter(near);
  BD.later = list.filter(x => !near(x));
  now.forEach(bdDrawBlock);
  const step = () => {
    if (BD.drawGen !== gen) return;
    const until = performance.now() + 8;
    while (BD.later.length && performance.now() < until) bdDrawBlock(BD.later.shift());
    if (BD.later.length) setTimeout(step, 0);
  };
  if (BD.later.length) setTimeout(step, 0);
}
function bdDrawAll() { for (const x of (BD.later || []).splice(0)) bdDrawBlock(x); }

// ---------- changes to the paper ----------
function bdSetSection(ids) {                               // a section's new order (a question stays in its section)
  const k = sectionOf(C.byId[ids[0]]);
  state.basket = paperItems().groups.flatMap(g => g.k === k ? ids : g.ids);
}
function bdMove(id, d) {                                   // (Alt with the arrows on a row)
  const ids = [...bdSecOf(id).ids], k = ids.indexOf(id), j = k + d;
  if (j < 0 || j >= ids.length) return;
  [ids[k], ids[j]] = [ids[j], ids[k]];
  bdSetSection(ids);
  redraw();
  $(`.bd-crow[data-id="${id}"]`)?.focus({ preventScroll: true });
}
function bdSwapQuestion(from, to) {                        // a question replaced by your copy of it: its parts, space and breaks kept
  const k = state.basket.indexOf(from);
  if (k < 0) return;
  state.basket[k] = to;
  const key = x => x === from ? to : x.startsWith(`${from}|`) ? `${to}${x.slice(from.length)}` : x;
  BD.keep = new Map([...BD.keep].map(([x, v]) => [key(x), v])); BD.given = new Map([...BD.given].map(([x, v]) => [key(x), v]));
  BD.space = new Map([...BD.space].map(([x, v]) => [key(x), v]));
  BD.breaks = new Set([...BD.breaks].map(key)); BD.pbreaks = new Set([...BD.pbreaks].map(key)); BD.msbreaks = new Set([...BD.msbreaks].map(key));
  for (const f of ["sel", "hov", "choosing", "inview"]) if (BD[f] === from) BD[f] = to;
  setActiveNav();
  bdKeepSoon();
}
function bdRemove(id) {
  const k = state.basket.indexOf(id);
  if (k < 0) return;
  state.basket.splice(k, 1);
  if (BD.sel === id) BD.sel = null;
  if (BD.hov === id) BD.hov = null;
  if (BD.choosing === id) BD.choosing = null;
  setActiveNav();
  redraw();
  toast(`Removed ${shortLabel(C.byId[id])}`, () => { state.basket.splice(k, 0, id); setActiveNav(); redraw(); });
}
function bdArrange(by) {                                   // each section sorted (or shuffled) on its own
  const { groups } = paperItems(), unitOrder = C.units.map(u => u.id);
  const key = { topic: e => [unitOrder.indexOf(unitOfTopic(bdTopic(e.id))), bdTopic(e.id), year(e), e.source.q], year: e => [year(e), e.source.paper, e.source.q], marks: e => [e.marks, year(e), e.source.q] }[by];
  const cmp = (a, b) => { for (let k = 0; k < a.length; k++) if (a[k] !== b[k]) return a[k] < b[k] ? -1 : 1; return 0; };
  const sort = ids => {
    if (by !== "shuffle") return [...ids].sort((a, b) => cmp(key(C.byId[a]), key(C.byId[b])));
    const out = [...ids];
    for (let k = out.length - 1; k > 0; k--) { const j = Math.floor(Math.random() * (k + 1)); [out[k], out[j]] = [out[j], out[k]]; }
    return out;
  };
  const before = [...state.basket];
  state.basket = groups.flatMap(g => sort(g.ids));
  redraw();
  toast(by === "shuffle" ? "Shuffled each section" : `Arranged by ${by}`, () => { state.basket = before; redraw(); });
}
function bdRowIntoView(id) {                               // (the contents list scrolled, not the page)
  const side = $(".bd-left"), row = $(`.bd-crow[data-id="${id}"]`);
  if (!row || !side.offsetParent || side.scrollHeight <= side.clientHeight) return;
  const r = row.getBoundingClientRect(), s = side.getBoundingClientRect();
  if (r.top < s.top + 40) side.scrollTop -= s.top + 40 - r.top;
  else if (r.bottom > s.bottom - 40) side.scrollTop += r.bottom - (s.bottom - 40);
}
function bdPick(id, scroll = true) {
  BD.sel = id;
  bdTools();
  if (scroll) {
    if ($("#app").clientWidth < 1024) { BD.sideOpen = false; bdClass(); }   // (the contents panel over the pages closes)
    $(`:is(.bd-block, .bd-msblock)[data-item="${id}"][data-first]`)?.scrollIntoView({ behavior: smooth(), block: "start" });
  } else bdRowIntoView(id);
}
function bdGivenPop(anchor, key) {                         // the stated result of a part left out, edited in place
  const [id, part] = key.split("|"), p = bdLeaves(id).find(x => x.label === part);
  openPop(anchor, `<div class="pop-pad stack bd-givenpop"><b>Printed before ${bdShown(id, part)} in place of ${bdMissing(id, p).map(label).join(" and ")}</b>
    <textarea data-bd-given="${key}" rows="3" placeholder="${givenHint()}">${esc(bdGivenText(id, p))}</textarea>
    <div class="row">${btn("Original wording", "undo", { sm: true, kind: "ghost", attrs: `data-act="bd-givenreset" data-key="${key}" ${BD.given.has(key) ? "" : "disabled"}` })}${btn("Done", "", { sm: true, kind: "primary", attrs: 'data-act="bd-popclose"' })}</div></div>`);
}

// ---------- reordering: drag a row anywhere (on touch, press and hold first); the rows slide aside as it moves ----------
let bdDrag = null;
function bdDragStart() {
  const d = bdDrag;
  d.on = true;
  $("#bd-rowpv")?.remove();
  d.rows = $$(".bd-crow", d.row.parentElement);
  d.k = d.rows.indexOf(d.row);
  d.rects = d.rows.map(r => r.getBoundingClientRect());
  const r = d.rects, k = d.k;
  d.step = r[k].height + (r[k + 1] ? r[k + 1].top - r[k].bottom : r[k - 1] ? r[k].top - r[k - 1].bottom : 0);
  d.scroller = d.row.closest(".bd-side");
  d.scroll0 = d.scroller.scrollTop;
  d.to = k;
  d.row.classList.add("dragging");
  document.body.classList.add("bd-dragging");
  try { d.row.setPointerCapture(d.pid); } catch {}
  navigator.vibrate?.(8);
}
function bdDragLayout() {
  const d = bdDrag, r = d.rects, k = d.k;
  const dy = d.cy - d.y + (d.scroller.scrollTop - d.scroll0);
  d.row.style.transform = `translateY(${dy}px)`;
  const mid = r[k].top + r[k].height / 2 + dy;           // (in the rows' starting positions)
  let to = k;
  for (let i = 0; i < k; i++) if (mid < r[i].top + r[i].height / 2) { to = i; break; }
  if (to === k) for (let i = d.rows.length - 1; i > k; i--) if (mid > r[i].top + r[i].height / 2) { to = i; break; }
  d.to = to;
  d.rows.forEach((row, i) => { if (i !== k) row.style.transform = i >= to && i < k ? `translateY(${d.step}px)` : i <= to && i > k ? `translateY(${-d.step}px)` : ""; });
}
function bdDragMove() {                                    // (and the list scrolls itself near its edges)
  const d = bdDrag;
  bdDragLayout();
  if (d.raf) return;
  const tick = () => {
    d.raf = 0;
    if (bdDrag !== d || !d.on) return;
    const s = d.scroller.getBoundingClientRect(), edge = 48;
    const v = d.cy < s.top + edge ? d.cy - (s.top + edge) : d.cy > s.bottom - edge ? d.cy - (s.bottom - edge) : 0;
    if (!v || d.scroller.scrollHeight <= d.scroller.clientHeight) return;
    const before = d.scroller.scrollTop;
    d.scroller.scrollTop += Math.max(-16, Math.min(16, v / 3));
    if (d.scroller.scrollTop === before) return;
    bdDragLayout();
    d.raf = requestAnimationFrame(tick);
  };
  d.raf = requestAnimationFrame(tick);
}
function bdDragEnd(commit) {
  const d = bdDrag;
  bdDrag = null;
  if (!d) return;
  clearTimeout(d.timer);
  if (!d.on) return;
  cancelAnimationFrame(d.raf);
  document.body.classList.remove("bd-dragging");
  BD.noClick = true;
  if (commit && d.to !== d.k) {
    const ids = d.rows.map(r => r.dataset.id), [moved] = ids.splice(d.k, 1);
    ids.splice(d.to, 0, moved);
    bdSetSection(ids);
    BD.sel = d.id;
    redraw();
  } else {
    for (const row of d.rows) row.style.transform = "";
    d.row.classList.remove("dragging");
  }
}
document.addEventListener("pointerdown", ev => {
  BD.noClick = false;
  const row = ev.target.closest?.(".bd-crow");
  if (!row || ev.button > 0 || ev.target.closest("button, a, input, label, textarea")) return;
  bdDrag = { row, id: row.dataset.id, x: ev.clientX, y: ev.clientY, cy: ev.clientY, pid: ev.pointerId, touch: ev.pointerType !== "mouse", on: false, raf: 0, timer: 0 };
  if (bdDrag.touch) bdDrag.timer = setTimeout(() => { if (bdDrag?.row === row) { bdDragStart(); bdDragLayout(); } }, 380);
});
document.addEventListener("pointermove", ev => {
  const d = bdDrag;
  if (!d || ev.pointerId !== d.pid) return;
  if (!d.on) {
    if (d.touch) { if (Math.hypot(ev.clientX - d.x, ev.clientY - d.y) > 8) { clearTimeout(d.timer); bdDrag = null; } return; }   // (a scroll, not a hold)
    if (Math.abs(ev.clientY - d.y) < 5) return;
    bdDragStart();
  }
  d.cy = ev.clientY;
  bdDragMove();
});
document.addEventListener("pointerup", () => bdDragEnd(true));
document.addEventListener("pointercancel", () => bdDragEnd(false));
document.addEventListener("touchmove", ev => { if (bdDrag?.on || bdSpaceDrag || bdPinch?.ps.size > 1) ev.preventDefault(); }, { passive: false });   // (no scrolling while a row or a handle is held, or the pages pinched)
document.addEventListener("contextmenu", ev => { if (bdDrag?.touch && ev.target.closest?.(".bd-crow")) ev.preventDefault(); });   // (a long press holds the row)
document.addEventListener("click", ev => { if (BD.noClick) { BD.noClick = false; ev.stopPropagation(); ev.preventDefault(); } }, true);

// ---------- actions ----------
const bdClass = () => { const el = $(".bd"); if (el) { el.classList.toggle("lay-open", BD.layOpen); el.classList.toggle("side-open", BD.sideOpen); bdExamFit(el); } };
const bdCloseLayer = () => { $("#layer").innerHTML = ""; };
document.addEventListener("click", ev => {
  if (state.page !== "build") return;
  const row = ev.target.closest(".bd-crow");
  if (row && !ev.target.closest("button, a, input, label, textarea")) return bdPick(row.dataset.id);
  const given = ev.target.closest(".bd-givenblock");
  if (given) return bdGivenPop(given, given.dataset.item + "|" + given.dataset.part);
  const page = ev.target.closest(".bd-page");
  if (page && !ev.target.closest(".bd-addslot")) {         // a question on the pages picked (a space's tools shown on touch)
    const id = bdQuestionAt(ev), sp = ev.target.closest(".bd-space");
    BD.sp = sp ? `${sp.dataset.item}|${sp.dataset.part}` : null;
    if (id) bdPick(id, false); else { BD.sel = null; bdTools(); }
    return;
  }
  const t = ev.target.closest("[data-act], [data-go]");
  if (t?.closest(".pop") && $("#main").contains(state.popAnchor)) closePop();   // (a menu of the page's done, or a window opened from it; the bar's own stay open)
  if (!t?.dataset.act?.startsWith("bd-") || t.disabled) return;
  const d = t.dataset;
  if (d.scrim && ev.target !== t) return;                  // (a window's own clicks, not its backdrop's)
  switch (d.act) {
    case "bd-side": BD.sideOpen = !BD.sideOpen; return bdClass();
    case "bd-undo": return bdUndo(+d.d);
    case "bd-lay": BD.layOpen = !BD.layOpen; $(".bd-laybtn")?.setAttribute("aria-pressed", String(BD.layOpen)); return bdClass();
    case "bd-close": BD.sideOpen = BD.layOpen = false; $(".bd-laybtn")?.setAttribute("aria-pressed", "false"); return bdClass();
    case "bd-set": {
      const v = d.v === "true" ? true : d.v === "false" ? false : d.v;
      if (v === BD.L[d.k]) return d.k === "space" && v && BD.space.size ? bdApply({}, true) : undefined;   // (the exam's again: the spaces reset, after asking)
      return bdApply({ [d.k]: v });
    }
    case "bd-time": { const t = Math.max(5, bdTime() + +d.d); BD.L.time = +d.d && t !== bdMarksTime() ? t : null; if (!+d.d) CV.words.time = ""; return redraw(); }   // (back at the marks' time: from the marks again)
    case "bd-spaceall": { const before = new Map(BD.space); BD.space.clear(); redraw(); return toast("Answer space back to the exam's", () => { BD.space = before; redraw(); }); }
    case "bd-extra": BD.L.extra = Math.max(1, Math.min(6, BD.L.extra + +d.d)); return redraw();   // (none: its tick box)
    case "bd-examfold": store.set("bdexam", bdExamOpen() ? "folded" : "open"); return redraw();
    case "bd-view": BD.view = d.v; BD.zoom = null; store.set("bdview", d.v); return redraw();   // (fitted to the width again: two pages at a zoom set by hand ran off the right)
    case "bd-zoom": {
      const p = BD.z / PRINT;
      BD.zoom = +d.d === 0 ? null : +d.d > 0 ? (BD_ZOOMS.find(z => z > p + 0.01) ?? BD.zoom) : ([...BD_ZOOMS].reverse().find(z => z < p - 0.01) ?? BD.zoom);
      return bdFit();
    }
    case "bd-jump": {                                      // (a booklet, the answer booklets or the marking scheme)
      if (d.v === "ms" || d.v === "answers") return bdViewOn() === d.v ? undefined : bdSwapView(() => { BD.scheme = d.v === "ms"; BD.answers = d.v === "answers"; });
      const from = BD.scheme || BD.answers;                 // (from them, back to the papers with the question in view kept, then
      if (from) bdSwapView(() => { BD.scheme = BD.answers = false; });   //  to the booklet if that question is not in it)
      if (!from || bdBookInView() !== d.v) $(`#bd-book-${d.v}`)?.scrollIntoView({ behavior: smooth(), block: "start" });
      BD.book = d.v; return bdMarkShown();
    }
    case "bd-printwin": BD.docs = BD.printing = null; return bdPrintWindow();
    case "bd-printclose": BD.docs = BD.pdfJob = null; return bdCloseLayer();
    case "bd-printgo": bdCloseLayer(); bdPrint([...BD.printing]); BD.docs = null; return;
    case "bd-printmenu": return openPop(t, `<div class="pop-list">${BD.docs.filter(x => BD.printing.has(x.key)).map(x => bdItem(`data-act="bd-printone" data-key="${x.key}"`, `Print ${bdPrintName(x)}`, "print")).join("")}</div>`);
    case "bd-printone": closePop(); return bdPrint([d.key]);  // (one document, the window open for the next: the maintainer's bug list)
    case "bd-pdffiles": BD.pdfFiles = d.v; return bdPrintWindow();
    case "bd-pdfgo": return bdDownloadPdf();
    case "bd-mappdf": return bdMaps()[+d.v] && bdMapPdf(bdMaps()[+d.v]);
    case "bd-more": return openPop(t, `<div class="pop-list">${bdItem('data-act="pr-paper"', "Practise this paper", "practice")}${bdItem('data-act="bd-dup"', "Save a copy", "copy")}</div>`);
    case "bd-save": return bdSave();
    case "bd-share": return bdShareWindow();
    case "bd-shareclose": return bdCloseLayer();
    case "bd-sheet": bdCloseLayer(); return shareSheet(BD.title, bdLink());
    case "bd-sharefile": bdCloseLayer(); return bdDownloadPaper(BD.title, bdSnap());
    case "bd-dup": return bdCopy();
    case "bd-new": return bdNewPaper();
    case "bd-rename": return bdRename();
    case "bd-open": return bdOpenPaper(d.v);
    case "bd-papers": return openPop(t, `<div class="pop-list">${bdPaperList().filter(p => p.id !== BD.current).sort((a, b) => b.at - a.at).slice(0, 5).map(p =>
        `<button class="pop-item" data-act="bd-open" data-v="${p.id}"><span class="pi-main"><b>${esc(p.title)}</b><small>${plural(p.snap.basket.length, "question")} · ${plural(bdSnapMarks(p.snap), "mark")} · ${bdWhen(p.at)}</small></span></button>`).join("")}
        <div class="pop-sep">${bdItem('data-act="bd-rename"', "Rename", "edit")}${bdItem('data-act="bd-new"', "Start a new paper", "plus")}<a class="pop-item" href="${addressOf("library")}" data-go="library">${icon("papers")}<span class="pi-main"><b>All saved papers</b></span></a></div></div>`);
    case "bd-cmenu": return openPop(t, `<div class="pop-list">${[["topic", "Arrange by topic", "list"], ["year", "Arrange by year", "clock"], ["marks", "Arrange by marks", "sliders"], ["shuffle", "Shuffle each section", "shuffle"]]
        .map(([v, l, ic]) => bdItem(`data-act="bd-arrange" data-v="${v}"`, l, ic)).join("")}<div class="pop-sep">${bdItem('data-act="bd-clear"', "Remove every question", "trash", { danger: true })}</div></div>`);
    case "bd-qmenu": BD.sel = d.id; bdTools(); return openPop(t, `<div class="pop-list">${bdActs(d.id).map(([act, l, ic, ok, danger]) => bdItem(bdActAttrs(d.id, act), l, ic, { ok, danger })).join("")}
        ${$(`.bd-space[data-item="${d.id}"]`) ? bdItem(`data-act="bd-spaces" data-id="${d.id}"`, "Answer space…", "sliders") : ""}</div>`);
    case "bd-spaces": return dialog(`Answer space, Q${bdNumbers()[d.id]}`, `<div class="bd-sprows" data-spaces="${d.id}">${bdSpacesHtml(d.id)}</div>`, [["Done", "primary", null]]);
    case "bd-arrange": return bdArrange(d.v);
    case "bd-clear": return dialog("Remove every question?", `<p>The paper keeps its title and layout.</p>`, [["Cancel", "", null], ["Remove them all", "danger", () => {
        const before = [...state.basket];
        state.basket = []; BD.sel = BD.hov = BD.choosing = null; setActiveNav(); redraw();
        toast("Removed every question", () => { state.basket = before; setActiveNav(); redraw(); });
      }]]);
    case "bd-break": { const set = BD.scheme ? BD.msbreaks : BD.breaks; if (set.has(d.id)) set.delete(d.id); else set.add(d.id); return redraw(); }
    case "bd-remove": return bdRemove(d.id);
    case "bd-sp": { const el = bdSpaceEl(d.key), h = el ? parseFloat(el.style.height) : 0, unit = bdUnit(d.key);   // (a ruled space: a line of its own)
      const grow = +d.d > 0 ? Math.min(unit, bdSpaceRoom(d.key)) : -unit;
      if (el) bdOverflows(d.key, grow, bdUnder(d.key));
      bdSetSpace(d.key, h + grow); return bdSpacesAgain(t); }
    case "bd-spreset": BD.space.delete(d.key); bdRedrawAt(d.key); return bdSpacesAgain(t);
    case "bd-pbreak": if (BD.pbreaks.has(d.key)) BD.pbreaks.delete(d.key); else BD.pbreaks.add(d.key); return bdRedrawAt(d.key);
    case "bd-addq": state.adding = true; return go("browse");
    // choosing parts (the window)
    case "bd-parts": BD.choosing = d.id; BD.sel = d.id; return redraw();
    case "bd-pdrop": return bdDropPart(d.id, d.part);
    case "bd-pkeep": { const all = bdLeaves(d.id).map(p => p.label), want = d.v.split(","), kept = new Set(BD.keep.get(d.id) || all);
      for (const l of all) if (want.some(w => l === w || l.startsWith(`${w}.`))) kept.add(l);
      if (kept.size === all.length) BD.keep.delete(d.id); else BD.keep.set(d.id, all.filter(l => kept.has(l)));
      return redraw(); }
    case "bd-pall": BD.keep.delete(d.id); return redraw();
    case "bd-pdone": BD.choosing = null; return redraw();
    case "bd-givenreset": BD.given.delete(d.key); return redraw();
    case "bd-popclose": return;
  }
});
let bdGivenTimer = 0;
document.addEventListener("input", ev => {
  const g = ev.target.dataset?.bdGiven;
  if (g) {                                                 // (the pages follow a moment after the typing stops)
    BD.given.set(g, ev.target.value);
    clearTimeout(bdGivenTimer);
    bdGivenTimer = setTimeout(() => { const el = document.activeElement, pos = el?.selectionStart; redraw(); if (el?.isConnected) { el.focus(); el.setSelectionRange?.(pos, pos); } }, 500);
  }
});
document.addEventListener("change", ev => {
  const d = ev.target.dataset || {};
  if (d.bdSet) return bdApply({ [d.bdSet]: ev.target.checked });
  if ("bdExam" in d) return bdExamAll(ev.target.checked);
  if ("bdExtra" in d) return bdApply({ extra: ev.target.checked ? Math.max(1, BD.L.extra) : 0 });
  if (d.bdSheet) return bdApply({ sheets: { ...BD.L.sheets, [d.bdSheet]: ev.target.checked } });
  if (d.bdPrint) { if (ev.target.checked) BD.printing.add(d.bdPrint); else BD.printing.delete(d.bdPrint); return; }
  if (d.bdPart) { const [id, part] = d.bdPart.split("|"); bdSetPart(id, part, ev.target.checked); }
});
document.addEventListener("keydown", ev => {
  if (state.page !== "build") return;
  const row = ev.target.closest?.(".bd-crow");
  if (row && ev.target === row) {                          // a row: Enter picks it, Alt with the arrows moves it
    if (ev.key === "Enter" || ev.key === " ") { ev.preventDefault(); return bdPick(row.dataset.id); }
    if (ev.altKey && (ev.key === "ArrowUp" || ev.key === "ArrowDown")) { ev.preventDefault(); return bdMove(row.dataset.id, ev.key === "ArrowUp" ? -1 : 1); }
  }
  if ((ev.ctrlKey || ev.metaKey) && ev.key === "s") { ev.preventDefault(); return bdSave(); }
  const k = ev.key.toLowerCase();
  if ((ev.ctrlKey || ev.metaKey) && (k === "z" || k === "y") && !ev.target.closest?.("input, textarea, [contenteditable]") && !CV.open) { ev.preventDefault(); return bdUndo(k === "y" || ev.shiftKey ? 1 : -1); }
  if ((ev.ctrlKey || ev.metaKey) && ev.key === "p" && paperItems().all.length) { ev.preventDefault(); return bdPrint(null, bdInView()); }   // (the pages in view, as Print prints them)
  if (ev.key !== "Escape" || $(".pop-layer") || $("#layer").innerHTML) return;
  if (BD.sideOpen || BD.layOpen) { BD.sideOpen = BD.layOpen = false; return bdClass(); }
  if (BD.choosing) { BD.choosing = null; return redraw(); }
  if (BD.sel || BD.sp) { BD.sel = BD.sp = null; bdTools(); }
});

// what the pages can show, the switch over them: each of the paper's booklets (a jump to it), the answer booklets where
// the course has them apart, and the marking scheme (each in the papers' place); which is shown
function bdShows() {
  const defs = bdRecipes(false), named = defs.length > 1 || bdAnswerBooks();
  return [...defs.map((def, i) => [String(i + 1), named ? esc(bdBookName(def)) : "The paper"]), ...(bdAnswerBooks() ? [["answers", "Answer booklet"]] : []), ["ms", "Marking scheme"]];
}
const bdViewOn = () => BD.scheme ? "ms" : BD.answers ? "answers" : String(BD.book ?? 1);
const bdMarkShown = () => { for (const b of $$(".bd-jump button")) b.setAttribute("aria-selected", String(b.dataset.v === bdViewOn())); };
const bdBookInView = () => { let cur = null; for (const b of $$(".bd-book")) if (!cur || b.getBoundingClientRect().top < innerHeight / 3) cur = b; return cur?.dataset.n; };
// the question and the booklet in view as the pages scroll: lit in the contents (kept in sight there) and the switch
let bdSpying = false;
function bdSpy() {
  bdSpying = false;
  if (!BD.scheme && !BD.answers && $$(".bd-book").length > 1) {
    const n = bdBookInView();
    if (n !== BD.book) { BD.book = n; bdMarkShown(); }
  }
  let cur = null;
  for (const b of $$(":is(.bd-block, .bd-msblock)[data-first]")) { if (b.getBoundingClientRect().top < innerHeight / 3) cur = b.dataset.item; else break; }
  if (cur === BD.inview) return;
  BD.inview = cur;
  for (const r of $$(".bd-crow")) r.dataset.inview = String(r.dataset.id === cur);
  if (cur && !bdDrag?.on) bdRowIntoView(cur);
}
addEventListener("scroll", () => { if (!bdSpying && state.page === "build") { bdSpying = true; requestAnimationFrame(bdSpy); } }, { passive: true });
