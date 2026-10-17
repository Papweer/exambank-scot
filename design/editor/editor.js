// The editing basics every concept shares (docs/editor_design.md): a question opened as a working copy, its pieces
// drawn by the rendering core on sheets of paper at a zoom, what is under a click or tap, the selection and its
// outline, moving by drag and arrow keys, undo and redo, saving, the original, and what the panels hold (the selected
// thing's properties, the question's details). The concepts (frames.js) arrange it on the page; proto.js starts it.
// Drawing: each sheet holds its content at 1 px per pt, scaled (CSS transform) to the zoom; what the editor draws over
// it (outlines, handles, the floating tools) is in screen px, so it stays the same size whatever the zoom.
"use strict";

Object.assign(ICONS, {
  text: '<path d="M5 7V5h14v2M12 5v14M9 19h6"/>',
  maths: '<path d="M3.5 13H6l3.5 6.5L14 4.5h6.5"/>',
  picture: '<rect x="3.5" y="5" width="17" height="14" rx="2"/><circle cx="9" cy="10" r="1.6"/><path d="m4.5 17.5 5-5 4 4 2.5-2.5 3.5 3.5"/>',
  shape: '<rect x="3.5" y="10.5" width="9" height="9" rx="1.2"/><circle cx="15.5" cy="8.5" r="5"/>',
  redo: '<path d="M15 14l4.5-4.5L15 5"/><path d="M19.5 9.5H9a5 5 0 0 0 0 10h3.5"/>',
  group: '<rect x="3.5" y="3.5" width="17" height="17" rx="2.5" stroke-dasharray="2.5 2.5"/><rect x="7" y="7" width="5.5" height="5.5" rx="1"/><rect x="11.5" y="11.5" width="5.5" height="5.5" rx="1"/>',
  ungroup: '<rect x="3.5" y="3.5" width="7.5" height="7.5" rx="1.2"/><rect x="13" y="13" width="7.5" height="7.5" rx="1.2"/>',
  inside: '<path d="M9 4.5H4.5V9M15 4.5h4.5V9M9 19.5H4.5V15M15 19.5h4.5V15"/><circle cx="12" cy="12" r="2.2"/>',
  reset: '<path d="M4.5 12a7.5 7.5 0 1 0 2.2-5.3L4.5 9"/><path d="M4.5 4.5V9H9"/>',
  scheme: '<rect x="3.5" y="4.5" width="17" height="15" rx="2"/><path d="M3.5 9h17M8.5 9v10.5M15.5 9v10.5"/>',
  question: '<path d="M6 3.5h8l4 4v13H6z"/><path d="M14 3.5v4h4"/><path d="M9.5 12a2.5 2.5 0 1 1 3.4 2.3c-.6.3-.9.7-.9 1.3v.4M12 18.6v.2"/>',
  side: '<rect x="3.5" y="4.5" width="17" height="15" rx="2"/><path d="M14.5 4.5v15"/>',
  close: '<path d="M6 6l12 12M18 6 6 18"/>',
});
const KINDS = { recall: "Recall", formula: "Use a relationship", graph: "Graph", calculation: "Calculation", explanation: "Explanation",
                experimental: "Experimental", open: "Open-ended" };
const ED_ZOOMS = [0.5, 0.625, 0.75, 0.875, 1, 1.25, 1.5, 2];   // of the printed size
const ED_PAD = 16;                                          // pt of paper round a piece
const ED_GAP = 10;                                          // pt between the question's sheets
const ED_SLOP = { mouse: 3, pen: 4, touch: 10 };            // px a click may miss by
const ED_DRAG = { mouse: 4, pen: 4, touch: 8 };             // px a press moves before it is a drag
const ED_NUDGE = [0.5, 5];                                  // pt an arrow key moves (with Shift)

const ED = {
  data: null,                                               // {questions, order: [{id, covers}], taxonomy}
  id: null, q: null, orig: null,                            // the question open: its working copy and the official one
  undo: [], redo: [], saved: null, savedAt: null, copied: false,   // copied: saved once (the copy is in My questions)
  sel: null,                                                // {fk, id}: the frame ("q:<piece>" or "ms:<row>") and the object
  inside: null,                                             // {fk, id}: the group (figure, option, table) gone into
  hover: null,
  zoom: null,                                               // of the printed size; null: fitted to the space
  view: "question",                                         // with the scheme as a tab: "question" or "scheme"
  showOrig: false,
  surfaces: [],                                             // the sheets drawn: [{el, s, frames: [{fk, el}], boxes, over}]
  frame: null,                                              // the concept arranging the page (frames.js)
  scheme: "tab",                                            // where the marking goes: "tab", "under" each part, "beside"
};

// ---------- loading and opening ----------
async function edLoad() {
  const data = await fetch(PROTO.data).then(r => { if (!r.ok) throw new Error(`questions: ${r.status}`); return r.json(); });
  const urls = {};
  for (const [src, v] of Object.entries(data.figs)) urls[src] = v.startsWith("data:") ? v : URL.createObjectURL(new Blob([v], { type: "image/svg+xml" }));
  const point = o => {                                      // (each drawing at its object URL, as the site's loadPaper)
    if (Array.isArray(o)) o.forEach(point);
    else if (o && typeof o === "object") { if (o.t === "img" && urls[o.src]) o.src = urls[o.src]; for (const k in o) if (o[k] && typeof o[k] === "object") point(o[k]); }
  };
  for (const q of Object.values(data.questions)) { point(q.pieces); point(q.ms); addMaths(q.maths); }
  delete data.figs;
  ED.data = data;
}
const edSnap = (q = ED.q) => JSON.stringify({ pieces: q.pieces, ms: q.ms, parts: q.parts, answer: q.answer ?? null, meta: q.meta, marks: q.marks });
function edOpen(id) {
  ED.id = id;
  ED.orig = ED.data.questions[id];
  ED.q = structuredClone(ED.orig);
  Object.assign(ED, { undo: [], redo: [], saved: edSnap(), savedAt: null, copied: false, sel: null, inside: null, hover: null, showOrig: false, view: "question" });
}
const edDirty = () => edSnap() !== ED.saved;
const edTitle = (q = ED.q) => { const s = q.source, sec = (s.section || "").replace(/^p/, ""), y = s.paper.match(/\d{4}/)?.[0] || "";
  const era = s.paper.startsWith("old_") ? "Old Higher " : s.paper.startsWith("revised_") ? "Revised Higher " : "";
  return `${era}${y}${sec ? ` Paper ${sec}` : ""} · Question ${s.q}`; };
function edStatus() {                                       // [text, kind]: what the page says of saving
  if (edDirty()) return [ED.copied ? "Unsaved changes" : "Unsaved changes · your copy is made when you save", "dirty"];
  if (ED.copied) return [`Saved in My questions at ${new Date(ED.savedAt).toTimeString().slice(0, 5)}`, "saved"];
  return ["No changes yet", "clean"];
}

// ---------- changes, undo, saving ----------
function edChange(fn, { merge = null } = {}) {              // merge: a key; a change with the last one's key joins its step
  const before = edSnap();
  fn(ED.q);
  if (edSnap() === before) return;
  const now = Date.now();
  if (!(merge && ED.lastMerge === merge && now - ED.lastAt < 1200)) { ED.undo.push(before); ED.redo = []; }
  ED.lastMerge = merge; ED.lastAt = now;
  if (ED.undo.length > 200) ED.undo.shift();
  edRefresh();
}
function edRestore(snap) { Object.assign(ED.q, JSON.parse(snap)); if (ED.q.answer === null) delete ED.q.answer; edCheckSel(); edRefresh(); }
function edUndo() { if (!ED.undo.length) return; ED.redo.push(edSnap()); ED.lastMerge = null; edRestore(ED.undo.pop()); }
function edRedo() { if (!ED.redo.length) return; ED.undo.push(edSnap()); ED.lastMerge = null; edRestore(ED.redo.pop()); }
function edSave() {
  const first = !ED.copied;
  ED.saved = edSnap(); ED.savedAt = Date.now(); ED.copied = true;
  edRefreshChrome();
  toast(first ? "Saved: your copy is in My questions" : "Saved");
}
function edLeave(then) {                                    // (asks first when there are changes not saved)
  if (!edDirty()) return then();
  dialog("Discard your changes?", `<p>The changes you have not saved will go. (While you edit they are kept as a draft, so a reload or a closed tab loses nothing.)</p>`,
    [["Keep editing", "", null], ["Discard changes", "danger", then]]);
}

// ---------- the question's frames and objects ----------
const edSplit = fk => { const i = fk.indexOf(":"); return [fk.slice(0, i), fk.slice(i + 1)]; };
function edObjects(fk, q = edShown()) {
  const [kind, key] = edSplit(fk);
  return kind === "q" ? q.pieces[key]?.objects || [] : q.ms?.[key]?.row?.body?.objects || [];
}
const edKids = o => o.children || (o.cells ? o.cells.flatMap(c => c.children || []) : null);
function edFind(list, id) {
  for (const o of list) { if (o.id === id) return o; const k = edKids(o), f = k && edFind(k, id); if (f) return f; }
  return null;
}
const edObj = ref => ref && edFind(edObjects(ref.fk), ref.id);
const edSelObj = () => edObj(ED.sel);
function edCheckSel() {                                     // (after an undo the selection may be gone)
  if (ED.sel && !edSelObj()) ED.sel = null;
  if (ED.inside && !edObj(ED.inside)) ED.inside = null;
}
const edShown = () => ED.showOrig ? ED.orig : ED.q;
const edPartOf = key => ED.q.parts?.find(p => p.label === key);
const edMarksText = n => n == null ? "" : plural(n, "mark");
function edFrameName(fk) {
  const [kind, key] = edSplit(fk);
  if (kind === "ms") return key === "q" ? "the marking" : `the marking for ${label(key)}`;
  return key === "stem" ? (ED.q.type === "mcq" ? "the question" : "the stem") : label(key);
}
function edKind(o) {
  if (o.t === "slot") return { num: "Question number", label: "Part label", marks: "Marks", key: "Option letter" }[o.k] || "Slot";
  if (o.t === "group") return o.role === "option" ? `Option ${o.key || ""}`.trim() : o.role === "figure" ? "Figure" : "Group";
  if (o.t === "text") {
    const runs = o.paras.flatMap(p => p.runs).filter(r => "s" in r || "tex" in r);
    return runs.length === 1 && "tex" in runs[0] ? "Formula" : o.rot ? "Rotated text" : "Text";
  }
  if (o.t === "img") return /\.(png|jpe?g)$|^data:image\/(png|jpe?g)/.test(o.src) ? "Picture" : "Drawing";
  return o.t === "table" ? "Table" : o.t;
}
const edNum = v => String(Math.round(v * 10) / 10);
function edNextId(q = ED.q) {
  let n = 0;
  const walk = list => { for (const o of list || []) { const m = /^o(\d+)$/.exec(o.id || ""); if (m) n = Math.max(n, +m[1]); walk(edKids(o)); } };
  for (const p of Object.values(q.pieces)) walk(p.objects);
  for (const p of Object.values(q.ms || {})) walk(p.row?.body?.objects);
  return `o${n + 1}`;
}
function edLetters(q = ED.q) {                              // the options' letters, as printed
  const out = [];
  const walk = list => { for (const o of list || []) { if (o.t === "group" && o.role === "option" && o.key) out.push(o.key); if (o.rowkeys) out.push(...o.rowkeys.filter(Boolean)); walk(edKids(o)); } };
  walk(q.pieces.stem?.objects);
  return out.length ? [...new Set(out)] : ["A", "B", "C", "D", "E"];
}
function edMsKeys(q) {                                      // the marking rows in part order
  const order = ["q", ...(q.parts || []).map(p => p.label)], rank = k => { const i = order.indexOf(k); return i < 0 ? order.length : i; };
  return Object.keys(q.ms || {}).filter(k => { const r = q.ms[k].row; return r && (r.body.objects.length || r.marks); }).sort((a, b) => rank(a) - rank(b));
}

// ---------- drawing: the question's sheets ----------
// A sheet: its content at 1 px per pt (padded by ED_PAD), scaled to s px per pt; `frames` the pieces drawn in it.
function edSheet(content, wPt, hPt, s, frames, cls = "") {
  const el = document.createElement("div");
  el.className = `ed-sheet ${cls}`;
  Object.assign(el.style, { width: `${wPt * s}px`, height: `${hPt * s}px` });
  const inner = document.createElement("div");
  inner.className = "ed-sheet-inner";
  Object.assign(inner.style, { width: `${wPt}px`, height: `${hPt}px`, padding: `${ED_PAD}px`, transform: `scale(${s})` });
  inner.appendChild(content);
  const over = document.createElement("div");
  over.className = "ed-over";
  el.append(inner, over);
  const sf = { el, s, frames, boxes: null, over };
  el._sf = sf;
  ED.surfaces.push(sf);
  return el;
}
function edPieceSheet(q, key, piece, left, wPt, s) {
  const p = renderPiece(fillSlots(q, piece, q.source.q), q.style, { fill: true });
  const x0 = Math.min(0, piece.x0 || 0);
  Object.assign(p.style, { width: `${Math.ceil(piece.w - x0)}px`, height: `${Math.ceil(piece.h)}px`, marginLeft: `${x0 - left}px` });
  return edSheet(p, wPt, Math.ceil(piece.h) + 2 * ED_PAD, s, [{ fk: `q:${key}`, el: p.frame }]);
}
function edSchemeSheet(q, keys, s, { header = true, first = true } = {}) {
  const el = renderScheme(withScheme({ ...q }), { fill: true, keep: k => keys.includes(k), header, num: first ? `${q.source.q}.` : "" });
  if (!el) return null;
  const w = parseFloat(el.style.width), h = parseFloat(el.style.height);
  const frames = $$(".piece[data-piece]", el).map(b => ({ fk: `ms:${b.dataset.piece}`, el: b.frame || b }));
  return edSheet(el, w + 2 * ED_PAD, h + 2 * ED_PAD, s, frames, "ed-ms");
}
function edAnswerCard(q) {                                  // a multiple-choice question's marking: its answer
  const el = html(`<div class="ed-answer"><span class="ed-answer-t">Answer</span><div class="answer-opts" role="radiogroup" aria-label="The right answer">${edLetters(q).map(l =>
    `<button class="answer-opt" role="radio" data-ed="answer" data-v="${l}" aria-checked="${q.answer === l}" ${ED.showOrig ? "disabled" : ""}>${l}</button>`).join("")}</div></div>`).firstChild;
  return el;
}
const edBlock = (labelHtml, sheet, cls = "") => {           // a sheet under the bar naming it
  const b = document.createElement("div");
  b.className = `ed-block ${cls}`;
  if (labelHtml) b.insertAdjacentHTML("beforeend", `<div class="ed-plabel">${labelHtml}</div>`);
  if (sheet) b.appendChild(sheet);
  return b;
};
const edPieceLabel = key => {
  const part = edPartOf(key), name = key === "stem" ? (ED.q.type === "mcq" ? "Question" : "Stem") : label(key);
  return `<b>${esc(name)}</b>${part?.marks != null ? `<span>${edMarksText(part.marks)}</span>` : ""}`;
};
// The schemes's place: a tab, under each part or beside it (beside needs the width; under it otherwise).
function edSchemeMode(width) {
  if (ED.scheme !== "beside") return ED.scheme;
  return width >= 900 ? "beside" : "under";
}
function edCanvas(box) {
  const keepScroll = box.closest(".ed-scroll")?.scrollTop;
  ED.surfaces = [];
  box.innerHTML = "";
  const q = edShown();
  if (ED.showOrig) box.insertAdjacentHTML("beforeend", `<div class="ed-orig-note">${icon("eye")}<span><b>The original question</b>, as the bank has it. Nothing here can be changed.</span>${btn("Back to your copy", "", { sm: true, attrs: 'data-ed="orig"' })}</div>`);
  const avail = Math.max(240, box.clientWidth - 2 * 12);
  const mode = edSchemeMode(box.clientWidth);
  const pieces = orderedPieces(q);
  const left = Math.min(0, ...pieces.map(([, p]) => p.x0 || 0));
  const qW = Math.max(...pieces.map(([, p]) => p.w)) - left + 8 + 2 * ED_PAD;
  const msKeys = edMsKeys(q);
  const msW = msKeys.length ? 3 * 28.33 + q.ms[msKeys[0]].row.cols.reduce((s, c) => s + c.w, 0) + 2 * ED_PAD : 0;
  const showsScheme = mode === "tab" ? ED.view === "scheme" : true;
  const wantW = mode === "beside" ? qW + ED_GAP * 2 + (msW || 160) : mode === "tab" ? (showsScheme ? msW || qW : qW) : Math.max(qW, msW);
  const s = ED.zoom ? ED.zoom * PRINT : Math.min(1.25 * PRINT, avail / wantW);
  ED.scale = s;
  const stack = document.createElement("div");
  stack.className = `ed-stack mode-${mode}`;
  box.appendChild(stack);
  const rowOf = (key, firstRow) => {                        // the marking that goes with a piece (beside or under it)
    const keys = msKeys.filter(k => k === key || (key === "stem" && k === "q"));
    if (q.type === "mcq") { if (key !== "stem") return null; const b = edBlock(`<b>Marking</b>`, null, "ed-msblock"); b.appendChild(edAnswerCard(q)); return b; }
    if (!keys.length) return null;
    const sh = edSchemeSheet(q, keys, s, { header: firstRow, first: firstRow });
    return sh && edBlock(`<b>Marking</b><span>${keys.map(k => k === "q" ? "the question" : label(k)).join(", ")}</span>`, sh, "ed-msblock");
  };
  if (mode === "tab" && ED.view === "scheme") {
    if (q.type === "mcq") { const b = edBlock(`<b>Marking</b><span>a multiple-choice question is marked by its answer</span>`, null, "ed-msblock"); b.appendChild(edAnswerCard(q)); stack.appendChild(b); }
    else { const sh = edSchemeSheet(q, msKeys, s); stack.appendChild(edBlock(`<b>Marking instructions</b>`, sh, "ed-msblock")); }
  } else {
    let firstRow = true;
    for (const [key, piece] of pieces) {
      const pb = edBlock(edPieceLabel(key), edPieceSheet(q, key, piece, left, qW, s));
      if (mode === "tab") { stack.appendChild(pb); continue; }
      const mb = rowOf(key, firstRow);
      if (mb && q.type !== "mcq") firstRow = false;
      if (mode === "beside") {
        const row = document.createElement("div");
        row.className = "ed-pair";
        row.append(pb, mb || edBlock("", null, "ed-msblock ed-none"));
        stack.appendChild(row);
      } else { stack.appendChild(pb); if (mb) stack.appendChild(mb); }
    }
    const rest = msKeys.filter(k => k !== "q" && !q.pieces[k]);   // (rows of parts with no piece of their own)
    if (mode !== "tab" && rest.length) {
      const sh = edSchemeSheet(q, rest, s, { header: firstRow, first: firstRow });
      if (sh) stack.appendChild(edBlock(`<b>Marking</b><span>${rest.map(label).join(", ")}</span>`, sh, "ed-msblock"));
    }
  }
  if (keepScroll != null) box.closest(".ed-scroll").scrollTop = keepScroll;
  edOverlay();
}

// ---------- what is where: each object's box on its sheet, in screen px ----------
function edRect(el, base) {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  const add = r => { if (!r.width && !r.height) return; x0 = Math.min(x0, r.left); y0 = Math.min(y0, r.top); x1 = Math.max(x1, r.right); y1 = Math.max(y1, r.bottom); };
  const walk = e => { add(e.getBoundingClientRect()); if (e.matches(".maths, svg, img")) return; for (const c of e.children) walk(c); };
  walk(el);
  if (x0 === Infinity) { const r = el.getBoundingClientRect(); return { x: r.left - base.left - 5, y: r.top - base.top - 5, w: 10, h: 10 }; }
  return { x: x0 - base.left, y: y0 - base.top, w: x1 - x0, h: y1 - y0 };
}
function edBoxes(sf) {
  if (sf.boxes) return sf.boxes;
  const base = sf.el.getBoundingClientRect(), out = [];
  for (const fr of sf.frames) {
    const walk = (list, parent) => {
      for (const o of list) {
        const el = fr.el.querySelector(`[data-id="${o.id}"]`);
        if (!el) continue;
        out.push({ fk: fr.fk, id: o.id, parent, o, ...edRect(el, base) });
        const k = edKids(o);
        if (k) walk(k, o.id);
      }
    };
    walk(edObjects(fr.fk), null);
  }
  return sf.boxes = out;
}
const edBoxOf = (sf, ref) => ref && edBoxes(sf).find(b => b.fk === ref.fk && b.id === ref.id);
const edSurfaceOf = ref => ref && ED.surfaces.find(sf => sf.frames.some(f => f.fk === ref.fk));
// What a click at (x, y) on a sheet picks: at the level gone into (a group's children) or the top level, the smallest
// box it falls in (a label over a drawing before the drawing), within the pointer's slop.
function edHit(sf, x, y, type) {
  const slop = ED_SLOP[type] ?? 3, level = ED.inside && sf.frames.some(f => f.fk === ED.inside.fk) ? ED.inside.id : null;
  let best = null;
  for (const b of edBoxes(sf)) {
    if (b.parent !== level) continue;
    if (x < b.x - slop || x > b.x + b.w + slop || y < b.y - slop || y > b.y + b.h + slop) continue;
    const area = Math.max(b.w, 4) * Math.max(b.h, 4) * (b.o.t === "img" ? 4 : 1);   // (a drawing loses to what is on it)
    if (!best || area <= best.area) best = { ...b, area };
  }
  return best;
}

// ---------- the outlines and handles over the sheets ----------
function edOverlay() {
  for (const sf of ED.surfaces) {
    sf.over.innerHTML = "";
    if (ED.showOrig) continue;
    if (ED.inside) {
      const g = edBoxOf(sf, ED.inside);
      if (g) sf.over.insertAdjacentHTML("beforeend", `<div class="ed-inbox" style="left:${g.x - 3}px;top:${g.y - 3}px;width:${g.w + 6}px;height:${g.h + 6}px"></div>`);
    }
    const h = edBoxOf(sf, ED.hover);
    if (h && !(ED.sel && ED.sel.fk === h.fk && ED.sel.id === h.id))
      sf.over.insertAdjacentHTML("beforeend", `<div class="ed-hover" style="left:${h.x - 2}px;top:${h.y - 2}px;width:${h.w + 4}px;height:${h.h + 4}px"></div>`);
    const b = edBoxOf(sf, ED.sel);
    if (!b) continue;
    const slot = b.o.t === "slot";
    const box = html(`<div class="ed-selbox${slot ? " ed-slotsel" : ""}" style="left:${b.x - 3}px;top:${b.y - 3}px;width:${b.w + 6}px;height:${b.h + 6}px">
      <span class="ed-tag">${esc(edKind(b.o))}</span>${slot ? "" : '<i class="ed-h nw"></i><i class="ed-h ne"></i><i class="ed-h sw"></i><i class="ed-h se"></i>'}</div>`).firstChild;
    sf.over.appendChild(box);
    ED.frame?.overlay?.(sf, b, box);
  }
}
function edSelect(ref) {
  const same = ref && ED.sel && ref.fk === ED.sel.fk && ref.id === ED.sel.id;
  ED.sel = ref;
  if (!same) { ED.lastMerge = null; ED.frame?.selected?.(); }
  edOverlay();
  edPanels();
  for (const el of $$('[data-ed="delete"]')) el.disabled = !ref;
}
function edEnter(b, at) {                                   // into a group: its child under the point, or the group's first
  if (!edKids(b.o)?.length) return false;
  ED.inside = { fk: b.fk, id: b.id };
  const sf = edSurfaceOf(ED.inside);
  const child = at && edHit(sf, at.x, at.y, at.type);
  edSelect(child ? { fk: child.fk, id: child.id } : { fk: b.fk, id: edKids(b.o)[0].id });
  return true;
}
function edUp() {                                           // out of the group gone into (Esc, or the path in the panel)
  if (ED.inside) { const g = ED.inside; ED.inside = null; edSelect(g); }
  else if (ED.sel) edSelect(null);
}
function edOpenObj(b, at) {                                 // a double click or double tap: in, or what that edits
  if (b.o.t === "group" || b.o.t === "table") { if (b.o.t === "table") toast("Editing a table's cells is round 4"); return edEnter(b, at); }
  if (b.o.t === "text") return toast(edKind(b.o) === "Formula" ? "Editing a formula is round 3 (text and maths)" : "Typing in a text is round 3 (text and maths)");
  if (b.o.t === "slot") return toast("The paper fills this in when the question is put in a paper: it moves, but is not typed");
}

// ---------- pointer: select, go in, drag ----------
let edPress = null, edLastTap = null;
function edLocal(sf, ev) { const r = sf.el.getBoundingClientRect(); return { x: ev.clientX - r.left, y: ev.clientY - r.top, type: ev.pointerType }; }
function edPointerDown(ev) {
  if (ev.button > 0 || ED.showOrig) return;
  const sheet = ev.target.closest(".ed-sheet");
  if (ev.target.closest(".ed-float, .answer-opt, button, a, input, select")) return;
  if (!sheet) { edPress = { ev, sf: null, x: ev.clientX, y: ev.clientY, type: ev.pointerType }; return; }
  const sf = sheet._sf, at = edLocal(sf, ev);
  const onSel = !!ev.target.closest(".ed-selbox");
  let hit = edHit(sf, at.x, at.y, at.type);
  if (onSel && ED.sel) hit = { ...edBoxOf(sf, ED.sel) };    // (a press on the selection moves the selection)
  edPress = { sf, at, hit, x: ev.clientX, y: ev.clientY, type: ev.pointerType, id: ev.pointerId, drag: false,
              canDrag: !!hit && (onSel || ev.pointerType !== "touch") };   // (touch: select first, then drag; a drag elsewhere scrolls)
  if (ev.pointerType !== "touch" && hit && !onSel) edSelect({ fk: hit.fk, id: hit.id });
  if (edPress.canDrag) ev.preventDefault();
}
function edPointerMove(ev) {
  if (!edPress) {                                           // (a mouse over the paper: what a click would pick, outlined)
    if (ev.pointerType !== "mouse" || ED.showOrig) return;
    const sheet = ev.target.closest(".ed-sheet");
    let b = null;
    if (sheet && !ev.target.closest(".ed-float")) { const at = edLocal(sheet._sf, ev); b = edHit(sheet._sf, at.x, at.y, "mouse"); }
    if ((b?.id ?? null) !== (ED.hover?.id ?? null) || (b?.fk ?? null) !== (ED.hover?.fk ?? null)) { ED.hover = b && { fk: b.fk, id: b.id }; edOverlay(); }
    return;
  }
  const p = edPress, dx = ev.clientX - p.x, dy = ev.clientY - p.y;
  if (!p.drag) {
    if (Math.hypot(dx, dy) < (ED_DRAG[p.type] ?? 4)) return;
    if (!p.canDrag) { edPress = null; return; }
    p.drag = true;
    try { ev.target.setPointerCapture?.(p.id); } catch {}
    const fr = p.sf.frames.find(f => f.fk === p.hit.fk);
    p.el = fr.el.querySelector(`[data-id="${p.hit.id}"]`);
    p.o = edFind(edObjects(p.hit.fk), p.hit.id);
    p.box = p.sf.over.querySelector(".ed-selbox");
    p.box0 = p.box && { left: parseFloat(p.box.style.left), top: parseFloat(p.box.style.top) };
    document.body.classList.add("ed-dragging");
  }
  const s = p.sf.s;
  p.dx = dx / s; p.dy = dy / s;
  p.el.style.left = `${p.o.x + p.dx}px`;
  p.el.style.top = `${p.o.y + p.dy}px`;
  if (p.box) { p.box.style.left = `${p.box0.left + dx}px`; p.box.style.top = `${p.box0.top + dy}px`; }
  ED.frame?.dragging?.(p);
}
function edPointerUp(ev) {
  const p = edPress;
  edPress = null;
  document.body.classList.remove("ed-dragging");
  if (!p) return;
  if (p.drag) {
    const { fk, id } = p.hit, dx = p.dx, dy = p.dy;
    edChange(q => { const o = edFind(edObjects(fk, q), id); o.x = Math.round((o.x + dx) * 100) / 100; o.y = Math.round((o.y + dy) * 100) / 100; });
    return;
  }
  const now = Date.now(), dbl = edLastTap && now - edLastTap.t < 400 && Math.hypot(ev.clientX - edLastTap.x, ev.clientY - edLastTap.y) < 24 && p.hit && edLastTap.id === p.hit.id;
  edLastTap = dbl ? null : { t: now, x: ev.clientX, y: ev.clientY, id: p.hit?.id };
  if (!p.sf) { if (ED.sel || ED.inside) { ED.inside = null; edSelect(null); } return; }
  if (dbl) return edOpenObj(p.hit, p.at);
  if (p.hit) edSelect({ fk: p.hit.fk, id: p.hit.id });
  else if (ED.inside) { const g = edBoxOf(p.sf, ED.inside); if (!g || p.at.x < g.x || p.at.x > g.x + g.w || p.at.y < g.y || p.at.y > g.y + g.h) edUp(); }
  else edSelect(null);
}

// ---------- keys ----------
function edKey(ev) {
  if (!ED.q || $("#layer .scrim-layer")) return;
  const typing = ev.target.closest?.("input, select, textarea");
  const mod = ev.ctrlKey || ev.metaKey;
  if (mod && ev.key.toLowerCase() === "s") { ev.preventDefault(); return edSave(); }
  if (ev.key === "Escape") { if (typing) return ev.target.blur(); if ($(".pop-layer")) return edPopClose(); if (ED.frame?.escape?.()) return; return edUp(); }
  if (typing || ED.showOrig) return;
  if (mod && ev.key.toLowerCase() === "z") { ev.preventDefault(); return ev.shiftKey ? edRedo() : edUndo(); }
  if (mod && ev.key.toLowerCase() === "y") { ev.preventDefault(); return edRedo(); }
  const o = edSelObj();
  if (!o) return;
  const arrows = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };
  if (arrows[ev.key]) {
    ev.preventDefault();
    const [ax, ay] = arrows[ev.key], step = ED_NUDGE[ev.shiftKey ? 1 : 0], { fk, id } = ED.sel;
    return edChange(q => { const t = edFind(edObjects(fk, q), id); t.x = Math.round((t.x + ax * step) * 100) / 100; t.y = Math.round((t.y + ay * step) * 100) / 100; }, { merge: `nudge:${fk}:${id}` });
  }
  if (ev.key === "Delete" || ev.key === "Backspace") { ev.preventDefault(); return edDelete(); }
  if (ev.key === "Enter") { const sf = edSurfaceOf(ED.sel), b = sf && edBoxOf(sf, ED.sel); if (b) { ev.preventDefault(); edOpenObj(b, null); } }
}

// ---------- actions ----------
function edDelete() {
  const o = edSelObj();
  if (!o) return;
  if (o.t === "slot") return toast("The paper fills this in: it can be moved, not removed");
  const { fk, id } = ED.sel;
  ED.sel = null;
  edChange(q => {
    const strip = list => { const i = list.findIndex(x => x.id === id); if (i >= 0) { list.splice(i, 1); return true; }
      return list.some(x => (x.children && strip(x.children)) || (x.cells && x.cells.some(c => c.children && strip(c.children)))); };
    strip(edObjects(fk, q));
  });
  toast(`${edKind(o)} deleted`, () => edUndo());
}
function edTargetFrame() {                                  // where a new object goes: the selection's piece, else the first
  if (ED.sel) return ED.sel.fk;
  if (ED.scheme === "tab" && ED.view === "scheme" && ED.q.type !== "mcq") { const k = edMsKeys(ED.q)[0]; if (k) return `ms:${k}`; }
  return "q:stem";
}
function edAdd(kind) {
  if (ED.showOrig) return toast("Back to your copy first");
  if (kind === "maths") return toast("Adding a formula comes with round 3 (text and maths)");
  if (kind === "shape") return toast("Drawing lines, arrows and boxes comes with round 2");
  if (kind === "table") return toast("Adding a table comes with round 4 (tables and options)");
  if (kind === "picture") {
    const input = document.createElement("input");
    input.type = "file"; input.accept = "image/png,image/jpeg,image/svg+xml";
    input.onchange = () => {
      const f = input.files?.[0];
      if (!f) return;
      const r = new FileReader();
      r.onload = () => { const img = new Image(); img.onload = () => {
        const w = Math.min(240, img.naturalWidth * 0.75), h = w * img.naturalHeight / img.naturalWidth;
        edPlace({ t: "img", src: r.result, w: Math.round(w * 10) / 10, h: Math.round(h * 10) / 10 }, h);
      }; img.src = r.result; };
      r.readAsDataURL(f);
    };
    return input.click();
  }
  edPlace({ t: "text", w: 220, paras: [{ runs: [{ s: "New text" }] }] }, 14);
}
function edPlace(obj, h) {                                  // a new object below what the piece holds, at its text's left edge
  const fk = edTargetFrame(), [kind, key] = edSplit(fk);
  const objs = edObjects(fk, ED.q), sf = edSurfaceOf({ fk });
  const boxes = sf ? edBoxes(sf).filter(b => b.fk === fk && b.parent == null) : [];
  const frEl = sf?.frames.find(f => f.fk === fk)?.el, base = sf?.el.getBoundingClientRect(), fr = frEl?.getBoundingClientRect();
  const bottom = boxes.length && fr ? Math.max(...boxes.map(b => (b.y + b.h - (fr.top - base.top)) / sf.s)) : 0;
  const texts = objs.filter(o => o.t === "text");
  const id = edNextId();
  const o = { id, ...obj, x: texts.length ? Math.min(...texts.map(t => t.x)) : 24.8, y: Math.round((bottom + 8) * 10) / 10 };
  edChange(q => {
    edObjects(fk, q).push(o);
    const holder = kind === "q" ? q.pieces[key] : q.ms[key].row.body;
    holder.h = Math.max(holder.h, o.y + h + 4);
    if (kind === "ms") q.ms[key].h = Math.max(q.ms[key].h || 0, holder.h);
  });
  edSelect({ fk, id });
}
function edResetObj() {
  const ref = ED.sel, mine = edSelObj(), theirs = ref && edFind(edObjects(ref.fk, ED.orig), ref.id);
  if (!mine) return;
  if (!theirs) return toast("This was added in your copy: the original has nothing to go back to");
  edChange(q => { const t = edFind(edObjects(ref.fk, q), ref.id); for (const k of Object.keys(t)) delete t[k]; Object.assign(t, structuredClone(theirs)); });
}
const edChanged = ref => { const a = edObj(ref), b = ref && edFind(edObjects(ref.fk, ED.orig), ref.id); return !!a && (!b || JSON.stringify(a) !== JSON.stringify(b)); };
function edResetAll() {
  dialog("Reset the whole question?", `<p>Every change in your copy goes, and it is as the bank has it again. Undo brings your changes back.</p>`,
    [["Keep my changes", "", null], ["Reset the question", "danger", () => { ED.sel = null; ED.inside = null; edChange(q => Object.assign(q, JSON.parse(edSnap(ED.orig)))); ED.showOrig = false; edRefresh(); }]]);
}
function edSetProp(prop, raw) {
  const ref = ED.sel, o = edSelObj();
  if (!o && !["answer", "kind", "partmarks", "parttopic", "partkind"].includes(prop)) return;
  const v = parseFloat(String(raw).replace(",", "."));
  const num = k => { if (!Number.isFinite(v)) return; edChange(q => { edFind(edObjects(ref.fk, q), ref.id)[k] = v; }, { merge: `${prop}:${ref.id}` }); };
  switch (prop) {
    case "x": case "y": case "w": case "size": case "lf": case "ps": return num(prop);
    case "rot": return edChange(q => { const t = edFind(edObjects(ref.fk, q), ref.id); if (Number.isFinite(v) && v) t.rot = v; else delete t.rot; });
    case "h": return num("h");
    case "align": return edChange(q => { for (const p of edFind(edObjects(ref.fk, q), ref.id).paras) { if (raw === "l") delete p.align; else p.align = raw; } });
    case "keep": return edChange(q => { const t = edFind(edObjects(ref.fk, q), ref.id); if (raw) delete t.free; else t.free = 1; });
  }
}
function edSetSize(dim, raw) {                              // a picture's width or height, its proportions kept unless freed
  const ref = ED.sel, o = edSelObj(), v = parseFloat(String(raw).replace(",", "."));
  if (!o || !Number.isFinite(v) || v <= 0) return;
  edChange(q => { const t = edFind(edObjects(ref.fk, q), ref.id), r = t.h / t.w;
    if (dim === "w") { t.w = v; if (!t.free) t.h = Math.round(v * r * 100) / 100; } else { t.h = v; if (!t.free) t.w = Math.round(v / r * 100) / 100; } }, { merge: `size:${ref.id}` });
}

// ---------- the panels: the selection's properties, or the question's details ----------
const edField = (lbl, prop, value, unit = "pt", attrs = "") =>
  `<label class="ed-fld"><span>${lbl}</span><span class="field ed-num"><input inputmode="decimal" data-ed-prop="${prop}" value="${esc(value)}" ${attrs}>${unit ? `<i>${unit}</i>` : ""}</span></label>`;
const edSeg = (prop, value, items) => `<div class="tabs ed-seg" role="radiogroup">${items.map(([v, l, t]) =>
  `<button role="radio" data-ed="prop" data-p="${prop}" data-v="${v}" aria-selected="${value === v}" title="${esc(t || l)}"><span class="lbl">${l}</span></button>`).join("")}</div>`;
function edPropsHtml() {
  const o = edSelObj(), ref = ED.sel;
  if (!o) return "";
  const path = ED.inside ? `<nav class="ed-path"><button class="btn ghost sm" data-ed="up">${icon("left")}<span class="lbl">${esc(edKind(edObj(ED.inside)))}</span></button><span>›</span><b>${esc(edKind(o))}</b></nav>` : "";
  let body = `<div class="ed-grid2">${edField("X", "x", edNum(o.x))}${edField("Y", "y", edNum(o.y))}</div>`;
  if (o.t === "slot") {
    const what = { num: "the question's number", label: "the part's label", marks: "the part's marks", key: "the option's letter" }[o.k];
    body += `<p class="hint">The paper fills in ${what} when the question goes into a paper. You can move it, not change it.</p>`;
  } else if (o.t === "text") {
    const st = ED.q.style, p0 = o.paras[0] || {};
    body += `<div class="ed-grid2">${edField("Width", "w", edNum(o.w))}${edField("Turned", "rot", edNum(o.rot || 0), "°")}</div>
      <div class="ed-grid3">${edField("Size", "size", edNum(o.size || st.size))}${edField("Lines", "lf", edNum(o.lf || st.lf), "×")}${edField("Paragraphs", "ps", edNum(o.ps ?? st.ps))}</div>
      <div class="ed-fld"><span>Alignment</span>${edSeg("align", p0.align || "l", [["l", "Left"], ["c", "Centre"], ["r", "Right"], ["j", "Justify"]])}</div>
      ${btn(edKind(o) === "Formula" ? "Edit the formula" : "Edit the text", edKind(o) === "Formula" ? "maths" : "text", { attrs: 'data-ed="open"' })}`;
  } else if (o.t === "img") {
    body += `<div class="ed-grid2">${edField("Width", "imgw", edNum(o.w))}${edField("Height", "imgh", edNum(o.h))}</div>
      ${checkbox(`data-ed-check="keep" ${o.free ? "" : "checked"}`, "Keep its proportions")}`;
  } else if (o.t === "group") {
    const kids = o.children || [];
    body += `<p class="hint">${o.role === "option" ? `Option ${esc(o.key)}: its letter and what it holds (${plural(kids.length - kids.filter(k => k.t === "slot").length, "thing")}).` : `${plural(kids.length, "thing")} in it: the drawing and its labels.`} Double click (or double tap) to go in and change one.</p>
      ${btn("Go inside", "inside", { attrs: 'data-ed="enter"' })}`;
    if (o.role === "option" && ED.q.type === "mcq") body += checkbox(`data-ed-check="answer" data-v="${esc(o.key)}" ${ED.q.answer === o.key ? "checked" : ""}`, "The right answer");
  } else if (o.t === "table") {
    body += `<p class="hint">${plural(o.cols.length, "column")} and ${plural(o.rows.length, "row")}. Its cells, lines and sizes are round 4.</p>`;
  }
  const changed = edChanged(ref);
  return `<div class="ed-props">${path}<div class="ed-phead"><b>${esc(edKind(o))}</b><span class="dim">in ${esc(edFrameName(ref.fk))}</span></div>${body}
    <div class="ed-pacts">${changed ? btn("Reset to the original", "reset", { sm: true, attrs: 'data-ed="reset"' }) : ""}${o.t !== "slot" ? btn("Delete", "trash", { sm: true, kind: "danger", attrs: 'data-ed="delete"' }) : ""}</div></div>`;
}
function edDetailsHtml() {
  const q = ED.q, tax = ED.data.taxonomy, mcq = q.type === "mcq";
  const topicOpts = cur => `<option value="">No topic</option>${Object.entries(tax.topics).map(([k, n]) => `<option value="${k}" ${k === cur ? "selected" : ""}>${esc(n)}</option>`).join("")}`;
  const kindOpts = cur => `<option value="">No kind</option>${Object.entries(KINDS).map(([k, n]) => `<option value="${k}" ${k === cur ? "selected" : ""}>${esc(n)}</option>`).join("")}`;
  const parts = (q.parts || []).filter(p => p.marks != null);
  const total = mcq ? 1 : parts.reduce((s, p) => s + (p.marks || 0), 0);
  return `<div class="ed-details">
    <div class="ed-phead"><b>This question</b><span class="dim">your copy of ${esc(edTitle(ED.orig))}</span></div>
    <dl class="details"><div><dt>Type</dt><dd>${mcq ? "Multiple choice" : "Written"}</dd></div>
      <div><dt>Marks</dt><dd>${plural(total, "mark")}</dd></div>
      <div><dt>Unit</dt><dd>${esc(tax.units[q.meta?.unit] || "—")}</dd></div></dl>
    ${mcq ? `<div class="ed-fld"><span>Answer</span><div class="answer-opts">${edLetters(q).map(l => `<button class="answer-opt" data-ed="answer" data-v="${l}" aria-checked="${q.answer === l}">${l}</button>`).join("")}</div></div>
      <label class="ed-fld"><span>Topic</span><span class="field select"><select data-ed-q="topic">${topicOpts(q.meta?.topics?.[0])}</select>${icon("down", "caret")}</span></label>
      <label class="ed-fld"><span>Kind</span><span class="field select"><select data-ed-q="kind">${kindOpts(q.meta?.kind)}</select>${icon("down", "caret")}</span></label>`
    : `<div class="ed-fld"><span>Parts</span></div><div class="ed-parts">${parts.map(p => `<div class="ed-part">
        <div class="ed-part-top"><b>${esc(label(p.label))}</b><span class="stepper">${iconbtn("minus", "One mark less", `data-ed="pmarks" data-v="${p.label}" data-d="-1" ${p.marks <= 0 ? "disabled" : ""}`)}<output>${p.marks}</output>${iconbtn("plus", "One mark more", `data-ed="pmarks" data-v="${p.label}" data-d="1"`)}</span></div>
        <span class="field select"><select data-ed-part="topic" data-v="${p.label}" aria-label="Topic of ${esc(label(p.label))}">${topicOpts(p.meta?.topic)}</select>${icon("down", "caret")}</span>
        <span class="field select"><select data-ed-part="kind" data-v="${p.label}" aria-label="Kind of ${esc(label(p.label))}">${kindOpts(p.meta?.kind)}</select>${icon("down", "caret")}</span></div>`).join("")}</div>
      ${btn("Add a part", "plus", { sm: true, attrs: 'data-ed="todo" data-msg="Adding and removing parts is round 5 (the details)"' })}`}
    <p class="hint ed-r5">The details get their own round (5): what is shown here is for judging where they go.</p>
    <div class="ed-pacts">${btn("Show the original", "eye", { sm: true, attrs: 'data-ed="orig"' })}${edDirty() || ED.undo.length ? btn("Reset the whole question", "reset", { sm: true, attrs: 'data-ed="resetall"' }) : ""}</div></div>`;
}
const edAddHtml = () => `<div class="ed-addlist">${[["text", "Text", "A text box, typed where it goes"], ["maths", "Formula", "Maths, from LaTeX or a palette"],
  ["picture", "Picture", "A photo or drawing from a file"], ["shape", "Line or shape", "Lines, arrows, boxes, circles"], ["table", "Table", "Rows and columns"]].map(([k, l, d]) =>
  `<button class="ed-addtile" data-ed="add" data-v="${k}">${icon(k === "maths" ? "maths" : k === "table" ? "table" : k)}<span><b>${l}</b><small>${d}</small></span></button>`).join("")}
  <p class="hint">A new thing goes below what the piece holds, in the piece you last picked from.</p></div>`;
function edPanelHtml(kind) {
  if (ED.showOrig) return `<div class="ed-details"><div class="ed-phead"><b>The original</b></div><p class="hint">This is the question as the bank has it. Go back to your copy to change it.</p>${btn("Back to your copy", "", { attrs: 'data-ed="orig"' })}${edDirty() || ED.undo.length ? btn("Reset my copy to this", "reset", { kind: "ghost", attrs: 'data-ed="resetall"' }) : ""}</div>`;
  if (kind === "add") return edAddHtml();
  if (kind === "question") return edDetailsHtml();
  if (kind === "item") return edSelObj() ? edPropsHtml() : `<div class="empty ed-empty"><span class="empty-icon">${icon("select")}</span><p>Pick something on the question to see and change it.</p></div>`;
  return edSelObj() ? edPropsHtml() : edDetailsHtml();
}
function edPanels() {                                       // every panel shown, filled again (the focused field kept)
  const f = document.activeElement?.dataset?.edProp;
  for (const el of $$("[data-ed-panel]")) el.innerHTML = edPanelHtml(el.dataset.edPanel);
  if (f) { const i = $(`[data-ed-prop="${f}"]`); if (i) { i.focus(); i.select?.(); } }
  ED.frame?.panels?.();
}
function edRefreshChrome() {
  const [text, kind] = edStatus();
  for (const el of $$("[data-ed-status]")) { el.textContent = text; el.dataset.kind = kind; }
  for (const el of $$('[data-ed="undo"]')) el.disabled = !ED.undo.length || ED.showOrig;
  for (const el of $$('[data-ed="redo"]')) el.disabled = !ED.redo.length || ED.showOrig;
  for (const el of $$('[data-ed="delete"]')) el.disabled = !ED.sel || ED.showOrig;
  for (const el of $$('[data-ed="orig"]')) el.setAttribute("aria-pressed", String(ED.showOrig));
  for (const el of $$("[data-ed-zoom]")) el.textContent = ED.zoom ? `${Math.round(ED.zoom * 100)}%` : `Fit ${Math.round(ED.scale / PRINT * 100)}%`;
  for (const el of $$('[data-ed="view"]')) el.setAttribute("aria-selected", String(el.dataset.v === ED.view));
  ED.frame?.chrome?.();
}
function edRefresh() {                                      // after a change: the sheets, the panels, the page's state
  const box = $("#ed-canvas");
  if (box) edCanvas(box);
  edPanels();
  edRefreshChrome();
}
function edZoom(d) {
  const cur = ED.zoom ?? ED.scale / PRINT;
  if (d === 0) ED.zoom = null;
  else { const k = ED_ZOOMS.findIndex(z => z >= cur - 0.001); ED.zoom = ED_ZOOMS[Math.max(0, Math.min(ED_ZOOMS.length - 1, (k < 0 ? ED_ZOOMS.length : k) + (d > 0 ? (ED_ZOOMS[k] > cur + 0.001 ? 0 : 1) : -1)))]; }
  edRefresh();
}

// ---------- popovers (the concepts' own, anchored to a button) ----------
function edPop(anchor, content, cls = "") {
  edPopClose();
  const layer = document.createElement("div");
  layer.className = "pop-layer ed-poplayer";
  layer.innerHTML = `<div class="pop ${cls}" role="dialog">${content}</div>`;
  $("#app").appendChild(layer);
  const pop = layer.firstChild, r = anchor.getBoundingClientRect(), pw = pop.offsetWidth, ph = pop.offsetHeight;
  const below = innerHeight - r.bottom, above = r.top;
  pop.style.left = `${Math.max(8, Math.min(innerWidth - pw - 8, r.left + r.width / 2 - pw / 2))}px`;
  pop.style.top = `${below >= ph + 12 || below >= above ? Math.min(r.bottom + 6, innerHeight - ph - 8) : Math.max(8, r.top - ph - 6)}px`;
  layer.addEventListener("pointerdown", ev => { if (ev.target === layer) edPopClose(); });
  ED.popAnchor = anchor;
  return pop;
}
function edPopClose() { $(".ed-poplayer")?.remove(); ED.popAnchor = null; }

// ---------- clicks on the editor's controls ----------
function edAction(t) {
  const d = t.dataset;
  switch (d.ed) {
    case "undo": return edUndo();
    case "redo": return edRedo();
    case "save": return edSave();
    case "add": edPopClose(); return edAdd(d.v);
    case "delete": return edDelete();
    case "reset": return edResetObj();
    case "resetall": return edResetAll();
    case "orig": ED.showOrig = !ED.showOrig; ED.hover = null; return edRefresh();
    case "view": ED.view = d.v; ED.sel = null; ED.inside = null; return edRefresh();
    case "zoom": return edZoom(+d.d);
    case "enter": { const sf = edSurfaceOf(ED.sel), b = sf && edBoxOf(sf, ED.sel); if (b) edEnter(b, null); return; }
    case "open": { const sf = edSurfaceOf(ED.sel), b = sf && edBoxOf(sf, ED.sel); if (b) edOpenObj(b, null); return; }
    case "up": return edUp();
    case "answer": return edChange(q => { q.answer = d.v; });
    case "pmarks": return edChange(q => { const p = q.parts.find(x => x.label === d.v); p.marks = Math.max(0, p.marks + +d.d); q.marks = q.parts.reduce((s, x) => s + (x.marks || 0), 0); }, { merge: `marks:${d.v}` });
    case "prop": return edSetProp(d.p, d.v);
    case "group": case "ungroup": return toast("Grouping needs several things picked at once: round 2");
    case "todo": return toast(d.msg || "Not in this round");
  }
}
document.addEventListener("click", ev => { const t = ev.target.closest("[data-ed]"); if (t && !t.disabled) { ev.preventDefault(); edAction(t); } });
document.addEventListener("change", ev => {
  const t = ev.target;
  if (t.dataset.edProp) { const p = t.dataset.edProp; return p === "imgw" ? edSetSize("w", t.value) : p === "imgh" ? edSetSize("h", t.value) : edSetProp(p, t.value); }
  if (t.dataset.edCheck === "keep") return edSetProp("keep", t.checked);
  if (t.dataset.edCheck === "answer") return edChange(q => { if (t.checked) q.answer = t.dataset.v; });
  if (t.dataset.edQ === "topic") return edChange(q => { q.meta.topics = t.value ? [t.value] : []; });
  if (t.dataset.edQ === "kind") return edChange(q => { q.meta.kind = t.value || null; });
  if (t.dataset.edPart) return edChange(q => { const p = q.parts.find(x => x.label === t.dataset.v); (p.meta ||= {})[t.dataset.edPart] = t.value || null; });
});
document.addEventListener("keydown", ev => { if (ev.key === "Enter" && ev.target.dataset?.edProp) { ev.target.dispatchEvent(new Event("change", { bubbles: true })); ev.target.select(); } }, true);
document.addEventListener("keydown", edKey);
document.addEventListener("pointerdown", ev => { if (ev.target.closest?.("#ed-canvas")) edPointerDown(ev); });
document.addEventListener("pointermove", edPointerMove);
document.addEventListener("pointerup", edPointerUp);
document.addEventListener("pointercancel", () => {        // (the browser took the touch to scroll: nothing moves)
  const dragged = edPress?.drag;
  edPress = null;
  document.body.classList.remove("ed-dragging");
  if (dragged) edRefresh();
});
