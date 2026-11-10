// ---------- the answer spaces (docs/site/editor.md, "Answer spaces"): a part's own, under its piece (the part's
// `space` and `space_style`; the question's own where it has no parts), and those inside a piece with more of it after
// them (the piece's `spaces`, a note over some: "Space for working"). Each is drawn as the paper prints it, blank, ruled
// or boxed (a part's own: booklet.js's bdSpaceInk; one inside a piece: renderPiece), and is a thing on the page as any
// other (the maintainer, 2026-11-05): a faint outline where it is, pointed at the outline the
// others get; a click picks it, its outline, its name and a grip on its foot shown only then, its settings in the
// settings row (Blank, Lines or Box, its size in lines, Delete); only a space picked is dragged. Shift (or Pick several)
// adds one to what is picked, things or spaces, or takes it away, and a rectangle drawn takes in those inside it
// (`ED.spaces`, beside `ED.sels`: the maintainer); several picked, Delete takes them all away. Its grip makes it taller or shorter by whole lines (a
// ruled space's pitch, else the paper builder's half line, BD_SNAP); the space itself dragged moves it up or down
// between the rows of its piece, its note with it (the maintainer: "so that you can place them in the middle of a
// question"): under the last row it is the part's own, anywhere else one inside, what is under it moved down by it
// (spShift). ↑ and ↓ move it a place, Delete takes it away. More are added as any other thing (the toolbar's Answer
// space, then a click: the maintainer), three ruled lines, between the rows clicked or as the part's own under the
// last (in a course answered in a booklet only its own, never ruled there). A new ruling is the SQA's (Computing Science's 1,055 ruled
// spaces: the first line 24.87 pt under the top, every 27.37 pt, as far from the last line to the foot; a box 11.67 pt
// under the top and 24.85 over the foot; from the part's text edge to 19.3 pt short of its piece's width) ----------
const SP = { first: 24.87, pitch: 27.37, top: 11.67, pad: 24.85, edge: 19.3, max: 690 };
// A long one shown trimmed (Trim Answer Space, right of Marking, on by default: the maintainer, 2026-11-06): its top and
// foot, a torn fold of SP_FOLD between, SP_TRIMMED pt in all (the maintainer: smaller than 98), the sheet as much
// shorter; the paper and its size keep it whole. Only a part's own: the sheet's foot, nothing under it in its piece (one
// inside would move what is under it: 56 of the bank's are over 120 pt, against 17,358 parts' own). Its name and size on
// the fold; a click there shows it whole (`ED.spOpen`, its piece's key, till Trim Answer Space is pressed again: the
// maintainer)
const SP_TRIMMED = 68, SP_FOLD = 16;
const spLong = h => ED.trimSp && h > SP_TRIMMED + 30;      // (one Trim Answer Space trims, unless shown whole)
// its top and foot kept, [over the fold, under it]: as much of its ruling shown on each side past its own printed margin
// (a box's 11.67 pt over it and 24.85 under it, the maintainer: its sides as long over the tear as under it; a ruling's
// first line and its last's distance from the foot; a blank one's halves), at least 3 pt of it
function spKeeps(h, st) {
  const last = st?.k === "lines" ? st.first + Math.floor((h - 1 - st.first) / st.pitch) * st.pitch : 0;
  const [m0, m1] = st?.k === "box" ? [st.top, st.pad] : st?.k === "lines" ? [st.first, h - last] : [0, 0];
  const e = Math.max(3, (SP_TRIMMED - SP_FOLD - m0 - m1) / 2);
  return [m0 + e, m1 + e];
}
const SP_RULING = ["k", "first", "pitch", "top", "pad", "x0", "x1"];  // (a ruling's fields, as space_style has them)
let spDrag = null;                                          // a picked space's grip or body being dragged
const spInner = piece => (piece?.spaces || []).slice().sort((a, b) => a.y - b.y);
const spBooklet = () => C.profile.answers === "booklet";    // (its own space in the answer booklet, never ruled there)
// a piece that holds spaces: a part's, the question's (no source's, none printed in another's frame, no multiple choice's)
const spPiece = (key, q = ED.q) => !!q?.pieces?.[key] && !q.pieces[key].same && !key.startsWith("source:") && q.type !== "mcq";
// what holds the own space under a piece: a part with none under it, or the question where it has no parts
function spHolder(key, q = ED.q) {
  if (!q || q.type === "mcq" || q.pieces?.[key]?.same) return null;
  const parts = q.parts || [];
  if (key === "stem") return parts.length ? null : q;
  const p = parts.find(x => x.label === key);
  return p && !parts.some(x => x.parent === key) ? p : null;
}
// a space by its ref ({key, i}: "own", or its place among the piece's spaces top down): {own, o (its holder or itself),
// h, st (how it is ruled: null for blank)}
function spGet(ref, q = ED.q) {
  if (!ref || !q?.pieces?.[ref.key]) return null;
  if (ref.i === "own") { const o = spHolder(ref.key, q); return o ? { own: true, o, h: o.space || 0, st: o.space_style || null } : null; }
  const s = spInner(q.pieces[ref.key])[ref.i];
  return s ? { own: false, o: s, h: s.h, st: s.k === "blank" ? null : s } : null;
}
const spSame = (a, b) => !!a && !!b && a.key === b.key && a.i === b.i;
const spIs = ref => ED.spaces.some(r => spSame(r, ref));
const spOne = () => ED.spaces.length === 1 && !ED.sels.length ? ED.spaces[0] : null;   // (a space picked alone: its settings, ↑ and ↓)
const spLines = (h, st) => st?.k === "lines" ? (h - 1 >= st.first ? Math.floor((h - 1 - st.first) / st.pitch) + 1 : 0) : Math.round(h / BD_LINE * 2) / 2;
const spSize = (h, st) => { const n = spLines(h, st); return h ? `${n} line${n === 1 ? "" : "s"}` : "No space"; };
function spSnap(h, st) {                                    // a height as the paper's lines allow it (0: none)
  h = Math.max(0, Math.min(SP.max, h));
  if (st?.k === "lines") { const n = Math.round((h - 2 * st.first) / st.pitch) + 1; return n < 1 ? 0 : round2(2 * st.first + (n - 1) * st.pitch); }
  return round2(Math.round(h / BD_SNAP) * BD_SNAP);
}
function spRuling(k, key, q) {                              // a new ruling, as the SQA's papers rule theirs
  if (k === "blank") return null;
  const piece = q.pieces[key] || {}, texts = (piece.objects || []).filter(o => o.t === "text");
  const x0 = texts.length ? Math.min(...texts.map(o => o.x || 0)) : 0, x1 = round2((piece.w || 420) - SP.edge);
  return k === "lines" ? { k, first: SP.first, pitch: SP.pitch, x0, x1 } : { k, top: SP.top, pad: SP.pad, x0, x1 };
}
const spFields = st => st ? Object.fromEntries(SP_RULING.filter(f => st[f] != null).map(f => [f, st[f]])) : null;
// what starts at or under `from` in a piece moved d down (a space opened or closed over it): its objects, its spaces
// and their notes, where its later page regions start, a tick box's boxes; the piece as much taller. `own`: the space
// whose foot `from` is, made taller or shorter, which never moves itself (at no lines its top is its foot)
function spShift(piece, from, d, own = null) {
  if (!d) return;
  const under = y => y >= from - 0.5, by = y => round2(y + d);
  for (const o of piece.objects) if (under(o.y || 0)) o.y = by(o.y || 0);
  for (const s of piece.spaces || []) { if (s === own) continue; if (under(s.y)) s.y = by(s.y); if (s.note != null && under(s.note)) s.note = by(s.note); }
  for (const r of piece.source || []) if (r.dy > 0 && under(r.dy)) r.dy = by(r.dy);
  for (const t of piece.ticks || []) for (const b of [t.at, t.box]) if (b && under(b[1])) b[1] = by(b[1]);
  piece.h = round2(Math.max(0, (piece.h || 0) + d));
}
// a space taken out of q: {h, st, notes (its note's objects, y from its top), noteH}; one inside closed up, as
// closeSpaces does; a part's own set to none
function spTakeOut(ref, q) {
  const sp = spGet(ref, q), piece = q.pieces[ref.key];
  if (!sp) return null;
  if (sp.own) { delete sp.o.space_style; sp.o.space = 0; return { h: sp.h, st: spFields(sp.st), notes: [], noteH: 0 }; }
  const s = sp.o, top = s.note ?? s.y, end = s.y + s.h;
  const notes = piece.objects.filter(o => (o.y || 0) >= top - 0.5 && (o.y || 0) < end - 0.5);
  piece.objects = piece.objects.filter(o => !notes.includes(o));
  for (const n of notes) n.y = round2((n.y || 0) - top);
  piece.spaces = piece.spaces.filter(x => x !== s);
  if (!piece.spaces.length) delete piece.spaces;
  spShift(piece, end, top - end);
  return { h: s.h, st: s.k === "blank" ? null : spFields(s), notes, noteH: round2(s.y - top), top, end };
}
// a space put in at y (a row's top, in the piece as it now is), or as the part's own -> its ref
function spPutIn(key, q, at, it) {
  const piece = q.pieces[key];
  if (at.own) {
    const o = spHolder(key, q);
    o.space = it.h;
    if (it.st) o.space_style = it.st; else delete o.space_style;
    return { key, i: "own" };
  }
  spShift(piece, at.y, it.noteH + it.h);
  const first = piece.objects.findIndex(o => (o.y || 0) >= at.y + it.noteH + it.h - 0.5);
  piece.objects.splice(first < 0 ? piece.objects.length : first, 0, ...it.notes.map(n => ({ ...n, y: round2(n.y + at.y) })));
  const s = { y: round2(at.y + it.noteH), h: it.h, ...(it.st || { k: "blank" }), ...(it.notes.length ? { note: round2(at.y) } : {}) };
  piece.spaces = [...piece.spaces || [], s].sort((a, b) => a.y - b.y);
  return { key, i: piece.spaces.indexOf(s) };
}

// ---------- the settings ----------
function spKind(k) {
  const ref = spOne();
  edChange(q => {
    const sp = spGet(ref, q);
    if (!sp || (sp.st?.k || "blank") === k) return;
    const st = spRuling(k, ref.key, q), h = sp.h || (st ? 2 * SP.first + 3 * SP.pitch : 0);   // (none yet: four lines' worth)
    if (sp.own) { if (st) sp.o.space_style = st; else delete sp.o.space_style; sp.o.space = spSnap(h, st); return; }
    for (const f of SP_RULING) delete sp.o[f];
    Object.assign(sp.o, st || { k: "blank" });
    spSetH(ref, q, spSnap(h, st));
  });
}
function spSetH(ref, q, h) {                                // (one inside: what is under it moved with its foot)
  const sp = spGet(ref, q);
  if (!sp) return;
  if (sp.own) { sp.o.space = h; return; }
  spShift(q.pieces[ref.key], sp.o.y + sp.o.h, h - sp.o.h, sp.o);
  sp.o.h = h;
}
function spStep(d) {
  const ref = spOne(), sp = spGet(ref);
  if (!sp) return;
  const st = sp.st, n = st?.k === "lines" ? Math.max(0, spLines(sp.h, st) + d) : null;
  const h = st?.k === "lines" ? (n ? 2 * st.first + (n - 1) * st.pitch : 0) : spSnap(sp.h + d * BD_LINE, st);
  edChange(q => spSetH(ref, q, h), { merge: `sp:${ref.key}:${ref.i}` });
}
function spTakeAll(refs, q) {                              // (every one picked taken out, each piece's from the bottom up: its places hold)
  for (const r of [...refs].sort((a, b) => (b.i === "own" ? Infinity : b.i) - (a.i === "own" ? Infinity : a.i))) spTakeOut(r, q);
}
function spDelete() {
  const refs = ED.spaces.slice();
  ED.spaces = [];
  edChange(q => spTakeAll(refs, q));
}
function spPropsHtml() {
  const one = spOne(), sp = spGet(one);
  if (!one) {                                               // (several picked, spaces among them: how many, and Delete)
    const n = ED.spaces.length + ED.sels.length;
    return `<div class="ed-props"><div class="ed-phead"><b>${n} things</b><span class="dim">${plural(ED.spaces.length, "answer space")} among them</span></div>
      <div class="ed-pacts">${btn("Delete", "trash", { sm: true, kind: "danger", attrs: 'data-ed="delete"' })}</div></div>`;
  }
  if (!sp) return "";
  const where = one.key === "stem" ? "the question" : label(one.key), book = sp.own && spBooklet();
  return `<div class="ed-props"><div class="ed-phead"><b>Answer space</b><span class="dim">in ${esc(where)}${book ? ", in the answer booklet" : ""}</span></div>
    ${book ? "" : `<div class="tabs ed-seg ed-spkind" role="radiogroup" aria-label="How it is ruled">${[["blank", "Blank"], ["lines", "Lines"], ["box", "Box"]].map(([k, n]) =>
      `<button role="radio" data-ed="spkind" data-v="${k}" aria-selected="${(sp.st?.k || "blank") === k}">${n}</button>`).join("")}</div>`}
    <span class="ed-spstep">${iconbtn("minus", "A line less", `data-ed="spstep" data-d="-1" ${sp.h ? "" : "disabled"}`)}<b>${esc(spSize(sp.h, sp.st))}</b>${iconbtn("plus", "A line more", 'data-ed="spstep" data-d="1"')}</span>
    <div class="ed-pacts">${book ? "" : btn("Duplicate", "dup", { sm: true, attrs: 'data-ed="dup"' })}${btn("Delete", "trash", { sm: true, kind: "danger", attrs: `data-ed="spdel" ${sp.own && !sp.h ? "disabled" : ""}` })}</div></div>`;
}

// ---------- drawn on the sheet (edPieceSheet): a part's own under the piece's frame, the paper made as much taller,
// its ink in the sheet's pt; over every space, unscaled, what picks it (its outline, name and grip shown when picked) ----------
function spSheet(el, q, key, left, s) {
  const holder = spHolder(key, q), inner = spInner(q.pieces[key]);
  if (!holder && !inner.length) return el;
  const box = el.querySelector(":scope > .ed-sheet-inner"), frame = box.firstElementChild, piece = q.pieces[key], x0 = Math.min(0, piece.x0 || 0);
  el._sp = { key, s, left, base: parseFloat(box.style.height), top: ED_PAD + parseFloat(frame.style.height), x: ED_PAD + x0 - left, w: piece.w - x0 };
  if (!ED.showOrig) {
    const one = (i, top, h) => `<div class="ed-sp${h ? "" : " ed-spzero"}" data-i="${i}" style="left:${el._sp.x * s}px;width:${el._sp.w * s}px;top:${top * s}px;height:${h * s}px">
      <span class="ed-tag">Answer space</span><span class="ed-spgrip" title="Drag to make it taller or shorter"><i></i><b></b></span></div>`;
    el.insertAdjacentHTML("beforeend", `<div class="ed-spaces">${inner.map((sp, i) => one(i, ED_PAD + sp.y, sp.h)).join("")}${holder ? one("own", el._sp.top, holder.space || 0) : ""}</div>`);
  }
  if (holder) spPaint(el, holder.space || 0, holder.space_style || null);
  return el;
}
function spPaint(el, h, st) {                               // (a part's own, at h: as drawn, and as a drag goes, trimmed or whole)
  const L = el._sp, box = el.querySelector(":scope > .ed-sheet-inner");
  const keep = spLong(h) && !ED.spOpen.includes(L.key) ? spKeeps(h, st) : null, vh = keep ? keep[0] + SP_FOLD + keep[1] : h;
  box.style.height = `${L.base + vh}px`;
  el.style.height = `${(L.base + vh) * L.s}px`;
  let ink = box.querySelector(":scope > .ed-spink");
  if (!ink) { ink = document.createElement("div"); ink.className = "ed-spink"; box.appendChild(ink); }
  Object.assign(ink.style, { top: `${L.top}px`, height: `${vh}px` });
  const all = spBooklet() ? "" : bdSpaceInk(st, h, ED_PAD - L.left), c = keep ? keep[0] + SP_FOLD / 2 : 0;   // (c: cut at the fold's middle,
  ink.innerHTML = !keep ? all : `<div class="ed-spcut" style="top:0;height:${c}px">${all}</div>`              //  its ruling running into the tear)
    + `<div class="ed-spcut" style="top:${c}px;height:${vh - c}px"><div class="ed-spcut" style="top:${vh - c - h}px;height:${h}px">${all}</div></div>`
    + `<div class="ed-spfold" style="left:${L.x}px;width:${L.w}px;top:${keep[0]}px;height:${SP_FOLD}px"></div>`;   // (its top, its foot, the tear over them)
  const e = el.querySelector(':scope > .ed-spaces > .ed-sp[data-i="own"]');
  if (!e) return;
  e.style.height = `${vh * L.s}px`;
  e.classList.toggle("ed-spzero", !h);
  e.querySelector(".ed-spgrip b").textContent = spSize(h, st);
  let f = e.querySelector(":scope > .ed-spunfold");         // (its name and size: on the fold, a click showing it whole; at the
  if (!keep && !spLong(h)) return f?.remove();             //  middle of one shown whole, a click trimming it again)
  if (!f) { f = document.createElement("button"); f.className = "ed-spunfold"; e.appendChild(f); }
  Object.assign(f.dataset, { ed: keep ? "spunfold" : "spfold" });
  f.title = keep ? "Show this answer space whole" : "Trim this answer space";
  Object.assign(f.style, { top: `${(keep ? keep[0] : (vh - SP_FOLD) / 2) * L.s}px`, height: `${SP_FOLD * L.s}px` });
  f.innerHTML = `<span>Answer space · ${esc(spSize(h, st))}</span>`;
}
function spMark() {                                         // (edOverlay: the space picked lit, whichever sheets were kept)
  ED.spaces = ED.spaces.filter(r => spGet(r));
  for (const sf of ED.surfaces) for (const e of sf.el.querySelectorAll(":scope > .ed-spaces > .ed-sp")) {
    const ref = { key: sf.el._sp.key, i: e.dataset.i === "own" ? "own" : +e.dataset.i }, on = spIs(ref);
    e.classList.toggle("on", on);
    if (on) { const sp = spGet(ref); e.querySelector(".ed-spgrip b").textContent = spSize(sp.h, sp.st); }
  }
}

// ---------- picked, and dragged ----------
const spRefOf = e => ({ key: e.closest(".ed-sheet")._sp.key, i: e.dataset.i === "own" ? "own" : +e.dataset.i });
function spInBand(sf, r) {                                  // the spaces wholly in a rectangle drawn on a sheet (its px)
  return [...sf.el.querySelectorAll(":scope > .ed-spaces > .ed-sp")].filter(e => {
    const x = parseFloat(e.style.left), y = parseFloat(e.style.top), w = parseFloat(e.style.width), h = parseFloat(e.style.height);
    return x >= r.x && y >= r.y && x + w <= r.x + r.w && y + h <= r.y + r.h;
  }).map(spRefOf);
}
function spPress(ev, base) {                                // (edPointerDown: a press on a space) -> handled
  const e = ev.target.closest(".ed-sp"), ref = spRefOf(e);
  if (base.type !== "touch") ev.preventDefault();          // (the page keeps the keys: ↑, ↓, Delete)
  if (base.shift) {                                         // (Shift, or Pick several: added to what is picked, or taken away)
    ED.spaces = spIs(ref) ? ED.spaces.filter(r => !spSame(r, ref)) : [...ED.spaces, ref];
    if (!ED.sels.length && ED.spaces.length) ED.part = ptPartOfFk(`q:${ED.spaces[0].key}`);
    edRefresh();
    return true;
  }
  if (!spIs(ref)) {                                         // (not picked: picked alone, a drag only once it is)
    edSelect([]);
    ED.spaces = [ref];
    ED.part = ptPartOfFk(`q:${ref.key}`);
    edRefresh();
    return true;
  }
  const sp = spGet(ref), sf = e.closest(".ed-sheet")._sf;
  spDrag = { ref, grip: !!ev.target.closest(".ed-spgrip"), sf, sheet: e.closest(".ed-sheet"), x: base.x, y: base.y, id: base.id, h0: sp.h, h: sp.h, st: sp.st, s: sf.s, moved: false, y0: scrollY };
  if (spDrag.grip && !sp.own) edBegin();
  document.body.classList.add(spDrag.grip ? "ed-spsizing" : "ed-spmoving");
  return true;
}
// the places a space can go in a piece, top down: before each row but the first ({y: the row's top, line: where it
// shows, pt in the frame}), and under the last: the part's own where `own` (it has none, or this is it), else one
// inside at the last row's foot. band: a space's own [top, foot], its note's objects left out of the rows (they go with it)
function spPlacesIn(sf, key, band, own) {
  const inBand = b => band && b.o.y >= band[0] - 0.5 && b.o.y < band[1] - 0.5;
  const rows = edRows(sf, `q:${key}`, [-Infinity, Infinity], b => b.parent == null && !inBand(b));
  const out = rows.slice(1).map((r, k) => ({ y: Math.min(...r.items.map(i => i.o.y || 0)), line: (rows[k].bottom + r.vtop) / 2 }));   // (its things' own tops: a space moved back is where it was)
  const foot = rows.length ? rows.at(-1).bottom : 0;
  out.push(own && spHolder(key) ? { own: true, line: foot + 3 } : { y: round2(foot), line: foot + 3 });
  return out;
}
function spPlaces(sf, ref) {                                // (a noted one never the part's own: own spaces have no note)
  const sp = spGet(ref), holder = spHolder(ref.key), noted = !sp.own && sp.o.note != null;
  return spPlacesIn(sf, ref.key, sp.own ? null : [sp.o.note ?? sp.o.y, sp.o.y + sp.o.h], !noted && (sp.own || !(holder?.space > 0)));
}
const spNearest = (places, line) => places.reduce((a, p) => Math.abs(p.line - line) < Math.abs(a.line - line) ? p : a);
// Add › Answer space: where the click put it (edAddAt's place), three ruled lines, picked
function spAdd(at) {
  const [kind, key] = edSplit(at.fk), holder = spHolder(key), book = spBooklet();
  if (kind !== "q" || ED.q.type === "mcq") return toast(kind !== "q" ? "An answer space goes in the question, not its marking" : "A multiple-choice question is answered in the grid");
  if (book && !holder) return toast("This course is answered in a booklet: a part's space there is the one under it");
  if (book && holder.space > 0) return toast("This course is answered in a booklet: this part has its space there");
  const sf = edSurfaceOf({ fk: at.fk }), place = spNearest(spPlacesIn(sf, key, null, !!holder && !(holder.space > 0)), at.line);
  const st = book ? null : spRuling("lines", key, ED.q), h = st ? round2(2 * SP.first + 2 * SP.pitch) : 3 * BD_LINE;
  let ref = null;
  edChange(q => { ref = spPutIn(key, q, place, { h, st, notes: [], noteH: 0 }); });
  if (!ref) return;
  if (!document.activeElement?.closest("#ed-canvas")) document.activeElement?.blur();   // (the Add button lets go of the keys: ↑, ↓, Delete)
  edSelect([]);
  ED.spaces = [ref];
  ED.part = ptPartOfFk(at.fk);
  edRefresh();
}
// where a space is among its places: the one under its band (or the last, the part's own)
function spPlaceNow(places, ref) {
  const sp = spGet(ref);
  if (sp.own) return places.length - 1;
  const i = places.findIndex(p => !p.own && Math.abs(p.y - (sp.o.y + sp.o.h)) < 1);
  return i < 0 ? places.length - 1 : i;
}
function spMove(ref, at) {                                  // (one undo step; the space picked where it went: at.key, another part's piece)
  let now = null;
  const key = at.key ?? ref.key;
  edChange(q => {
    const it = spTakeOut(ref, q);
    if (!it) return;
    const to = at.own || key !== ref.key ? at : { y: it.end != null && at.y >= it.end - 0.5 ? round2(at.y - (it.end - it.top)) : at.y };
    now = spPutIn(key, q, to, it);
  });
  if (now) { ED.spaces = [now]; ED.part = ptPartOfFk(`q:${key}`); edRefresh(); }
}
// the places a space dragged can go in a piece (key: its own, or another part's): its own piece's as spPlaces; another's
// as spPlacesIn, its own place only where it has none and the space has no note; in a booklet only that
function spPlacesFor(sf, ref, key) {
  if (key === ref.key) return spPlaces(sf, ref);
  const sp = spGet(ref), holder = spHolder(key), own = !!holder && !(holder.space > 0) && (sp.own || sp.o.note == null);
  const places = spPlacesIn(sf, key, null, own);
  return spBooklet() ? places.filter(p => p.own) : places;
}

// ---------- copied, pasted and duplicated: Copy with spaces alone picked keeps them (ED.clip.spaces), a paste puts them in
// at the place nearest where it goes (edPasteAt), in their order; Duplicate puts a copy under each ----------
const spCopyOf = ref => spTakeOut(ref, structuredClone({ type: ED.q.type, parts: ED.q.parts, pieces: ED.q.pieces }));   // ({h, st, notes, noteH}, the question as it is)
function spCopy() {
  const spaces = ED.spaces.map(spCopyOf).filter(Boolean);
  if (!spaces.length) return false;
  ED.clip = { ...edClipWords([]), spaces };
  toast(spaces.length > 1 ? `${spaces.length} answer spaces copied` : "Answer space copied");
  return true;
}
// spaces put in a piece at a place (an own place: the last of them the part's own, if it can be; the rest, and any
// with a note, one inside at the last row's foot), each over the one after: their order kept -> picked
function spPutAll(key, place, spaces) {
  const sf = edSurfaceOf({ fk: `q:${key}` }), foot = sf && spPlacesIn(sf, key, null, false).at(-1).y;
  if (foot == null) return;
  let refs = [];
  edChange(q => {
    let n = edMaxId(q);
    const next = () => `o${++n}`, inside = [];
    for (const it of spaces.slice().reverse()) {
      const own = place.own && !it.notes.length && !(spHolder(key, q)?.space > 0) && !refs.length;
      const fresh = { ...it, notes: it.notes.map(o => { const c = structuredClone(o); c.id = next(); ptReId(edKids(c), next); return c; }) };
      const r = spPutIn(key, q, own ? place : { y: place.own ? foot : place.y }, fresh);
      if (own) refs.push(r); else inside.push(r);
    }
    if (inside.length) { const i0 = Math.min(...inside.map(r => r.i)); refs = [...refs, ...inside.map((_, k) => ({ key, i: i0 + k }))]; }
  });
  if (!refs.length) return;
  edSelect([]);
  ED.spaces = refs;
  ED.part = ptPartOfFk(`q:${key}`);
  edRefresh();
}
function spPaste(spaces, at) {
  const [kind, key] = edSplit(at.fk);
  if (kind !== "q" || !spPiece(key)) return toast(kind !== "q" ? "An answer space goes in the question, not its marking" : "A multiple-choice question is answered in the grid");
  const holder = spHolder(key), own = !!holder && !(holder.space > 0);
  if (spBooklet() && !own) return toast("This course is answered in a booklet: a part's space there is the one under it");
  spPutAll(key, spNearest(spPlacesIn(edSurfaceOf({ fk: at.fk }), key, null, own), at.line), spBooklet() ? spaces.slice(-1) : spaces);
}
function spDuplicate() {                                    // (each under itself, the last picked's piece: one inside, under it)
  const ref = ED.spaces.at(-1), sp = spGet(ref);
  if (!sp || spBooklet()) return spBooklet() && toast("This course is answered in a booklet: a part has one space there");
  const sf = edSurfaceOf({ fk: `q:${ref.key}` });
  spPutAll(ref.key, sp.own ? { y: spPlacesIn(sf, ref.key, null, false).at(-1).y } : { y: round2(sp.o.y + sp.o.h) }, ED.spaces.filter(r => r.key === ref.key).map(spCopyOf));
}
function spMoveBy(d) {                                      // ↑ and ↓: a place up or down
  const ref = spOne(), sf = ref && edSurfaceOf({ fk: `q:${ref.key}` });
  if (!sf) return;
  const places = spPlaces(sf, ref), i = spPlaceNow(places, ref), j = i + d;
  if (j < 0 || j >= places.length || j === i) return;
  spMove(ref, places[j]);
}
function spPointerMove(ev) {
  const d = spDrag;
  if (!d || ev.pointerId !== d.id) return;
  if (!d.moved && Math.hypot(ev.clientX - d.x, ev.clientY - d.y) < 4) return;
  if (!d.moved && (ED.sels.length || ED.spaces.length > 1)) { ED.sels = []; ED.spaces = [d.ref]; }   // (one of several dragged: it alone)
  d.moved = true;
  if (d.grip) {
    const h = spSnap(d.h0 + (ev.clientY - d.y + scrollY - d.y0) / d.s, d.st);
    if (h === d.h) return;
    d.h = h;
    if (spGet(d.ref).own) spPaint(d.sheet, h, d.st);        // (drawn as it will stay: trimmed, its size alone grows or shrinks, the maintainer)
    else { spSetH(d.ref, ED.q, h); edRefresh(); }           // (one inside: drawn again as it goes, one step at its end)
    return;
  }
  // the body: the place it would go, shown as a line, in its piece or the piece of another part under the pointer
  const inside = r => ev.clientX >= r.left && ev.clientX <= r.right && ev.clientY >= r.top && ev.clientY <= r.bottom;
  const sf = ED.surfaces.find(s => inside((s.el.closest(".ed-block") || s.el).getBoundingClientRect()) && s.frames.some(f => f.fk.startsWith("q:") && spPiece(edSplit(f.fk)[1]))) || d.sf;
  const fr = sf.frames.find(f => f.fk === `q:${d.ref.key}`) || sf.frames.find(f => f.fk.startsWith("q:") && spPiece(edSplit(f.fk)[1])), key = edSplit(fr.fk)[1];
  const places = (d.places ||= {})[key] ||= spPlacesFor(sf, d.ref, key);
  for (const s of ED.surfaces) if (s !== sf) s.over.querySelector(".ed-addghost")?.remove();
  if (!places.length) { d.at = null; return sf.over.querySelector(".ed-addghost")?.remove(); }
  const b = fr.el.getBoundingClientRect(), base = sf.el.getBoundingClientRect();
  d.at = { ...spNearest(places, (ev.clientY - b.top) / d.s), key };
  sf.over.querySelector(".ed-addghost")?.remove();
  sf.over.insertAdjacentHTML("beforeend", `<div class="ed-addghost" style="left:${b.left - base.left}px;top:${b.top - base.top + d.at.line * sf.s}px;width:${b.width}px"></div>`);
}
addEventListener("pointermove", spPointerMove);
function spDragEnd(done) {
  const d = spDrag;
  if (!d) return;
  spDrag = null;
  document.body.classList.remove("ed-spsizing", "ed-spmoving");
  for (const s of ED.surfaces) s.over.querySelector(".ed-addghost")?.remove();
  if (!d.moved) {                                           // (a click, no drag: one of several picked is then picked alone)
    if (d.grip && !spGet(d.ref)?.own) ED.gestBefore = null;
    if (ED.sels.length || ED.spaces.length > 1) { edSelect([]); ED.spaces = [d.ref]; }
    return edRefresh();
  }
  if (d.grip && !spGet(d.ref)?.own) {                       // (one inside: changed as it went, one step; let go of, as it was)
    if (done) return edCommit();
    const was = ED.gestBefore;
    ED.gestBefore = null;
    return was ? edRestore(was) : edRefresh();
  }
  if (d.grip) return done && d.h !== d.h0 ? edChange(q => spSetH(d.ref, q, d.h)) : edRefresh();
  const mine = d.places?.[d.ref.key], now = mine?.[spPlaceNow(mine, d.ref)];
  if (done && d.at && (d.at.key !== d.ref.key || now?.line !== d.at.line || !!now?.own !== !!d.at.own)) return spMove(d.ref, d.at);
  edRefresh();                                              // (where it was: what is picked drawn again)
}
addEventListener("pointerup", ev => { if (spDrag && ev.pointerId === spDrag.id) spDragEnd(true); });
addEventListener("pointercancel", ev => { if (spDrag && ev.pointerId === spDrag.id) spDragEnd(false); });
