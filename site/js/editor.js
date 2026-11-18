// The question editor (docs/site/editor.md), on its own page (/<course>/edit/<id>,
// edpage.js): a question opened as a working copy, its pieces drawn by the rendering core on sheets of paper (each
// part's marking under it), what a click or tap picks (the whole thing first; a click again on it, its part under the
// pointer), the selection (one thing or several at one level), its outline and handles, moving with snapping and
// guides, resizing and turning, cut, copy, paste, grouping, undo and redo, the original, the touch gestures (pinch to
// zoom, a two-finger tap to undo, three to redo, a long press for the menu), and what the panel holds. Typing and
// formulas: edtext.js and edmaths.js; tables and options: edtables.js; the question's details: eddetails.js; its parts: edparts.js;
// keeping it: bank.js.
// Drawing: each sheet holds its content at 1 px per pt (padded by ED_PAD), scaled (a CSS transform) to the zoom; what
// the editor draws over it (outlines, handles, guides) is in screen px, so it stays one size whatever the zoom.

const { compact } = CORE.compact;
const { textBox } = CORE.layout;

const ED_ZOOMS = [0.5, 0.625, 0.75, 0.875, 1, 1.25, 1.5, 2, 2.5, 3];   // of the printed size
const ED_PAD = 16;                                          // pt of paper round a piece
const ED_SLOP = { mouse: 3, pen: 4, touch: 10 };            // px a click may miss by
const ED_DRAG = { mouse: 4, pen: 4, touch: 8 };             // px a press moves before it is a drag
const ED_NUDGE = [0.5, 5];                                  // pt an arrow moves (Shift, or the larger step)
const ED_SNAP = 8;                                          // px from a guide that snaps
const ED_PULL = 5;                                          // a mark's column snaps from this many times as far (edMarksCol)
const ED_TURN_HOLD = 2.5;                                   // degrees from a 15° step that a turning thing holds at
const ED_LONG = 500;                                        // ms: a long press
const ED_DBL = 400;                                         // ms: a double click or tap
const ED_EDGE = 40, ED_EDGE_SPEED = 900;                    // px from the screen's edge a drag scrolls the page within; px/s at the edge

const ED = {
  id: null, q: null, orig: null,                            // the question open (its id: the bank's, or yours), its working copy,
                                                            //  and what it came from (the bank's question; yours: as it was opened)
  from: null, isNew: false,                                 // the bank question it is a copy of; a question of your own made new
  back: null,                                               // where Cancel goes: {page, arg, name}
  undo: [], redo: [], saved: null, draftAt: null,           // the copy as last saved (a snapshot), a draft's time
  view: null,                                               // an earlier version shown in place of the copy: {i, name, q}
  sels: [],                                                 // what is picked: [{fk, id}], one frame and one level
  inside: null,                                             // {fk, id}: the group gone into (its children are the level)
  hover: null,
  zoom: null,                                               // of the printed size; null: fitted to the space
  showOrig: false,
  surfaces: [],                                             // the sheets: [{el, s, frames: [{fk, el}], boxes, over, make}]
  snap: store.get("ed-snap", true),                         // snapping on (Alt turns it off for a drag)
  mods: { add: false },                                     // Pick several (in the toolbar): each tap adds or takes away, as Shift
  step: 0,                                                  // the nudge pad's step (ED_NUDGE)
  lock: true,                                               // a picture keeps its proportions (Shift the other way)
  clip: null, lastFk: "q:stem",                             // what Copy keeps (edCopy); the frame last picked in or placed into
  pointer: null, menuAt: null,                              // the mouse on the screen; where the menu was opened (a paste's place)
  tbSel: null,                                              // a picked table's cells: {fk, id, r0, c0, r1, c1} (edtables.js)
  arming: null,                                             // the thing to add (Add › Text, …), waiting for a click or tap on the page
  part: null,                                               // the part worked on (the part of what is picked, or a part picked by its name;
                                                            //  "q", the question): its details in the panel, lit on the page and in the sidebar
  placing: false,                                           // the toolbar's Part: every place a part can go shown, for a click (edparts.js)
  spaces: [],                                               // answer spaces picked, beside sels: [{key (its piece), i ("own", or its place among the piece's)}], edspace.js
  cellSel: null,                                            // a marking row's cell picked, alone: {k (its row), r, c}, edparts.js
  hideMs: store.get("ed-hidems", false),                   // the marking under each part hidden (the toolbar's Marking), kept in this browser
  trimSp: store.get("ed-trimsp", true),                    // long answer spaces shown trimmed (Trim Answer Space, right of Marking; on by default:
                                                            //  the maintainer, 2026-11-06), kept in this browser (edspace.js, spPaint)
  spOpen: [],                                               // the pieces whose own space a click on its fold showed whole, till Trim Answer Space is pressed
  drawn: null,                                              // the canvas as last drawn: its blocks and what each is drawn from (edCanvas)
};

// ---------- opening ----------
const { mathsBox, mathsKey, mathsOwn } = CORE.maths;
const edMathsByTex = new Map();                             // its own settings and LaTeX -> [{sz, v}]: every size the question has it at
function edIndexOne(k, v) {
  const m = /^([\d.]+)([^|]*)\|([\s\S]*)$/.exec(k);
  if (m) { const id = `${m[2]}|${m[3]}`; if (!edMathsByTex.has(id)) edMathsByTex.set(id, []); edMathsByTex.get(id).push({ sz: +m[1], v }); }
}
function edIndexMaths(q) {
  edMathsByTex.clear();
  for (const [k, v] of Object.entries(q.maths || {})) edIndexOne(k, v);
}
const edAddMaths = entries => {                             // (a drawing made here, a formula typed or a draft's: scaled from too)
  addMaths(entries);
  for (const [k, v] of Object.entries(entries || {})) edIndexOne(k, v);
};
// A formula at a size it was not typeset at (its group scaled, its text's size changed): its SVG at the nearest size,
// scaled. One with no drawing at any size (typed in the formula editor before its text's size changed, or kept
// without one) is typeset at its size, then the page drawn again: never left a marked box
function edEnsureMaths(q) {
  let none = false;
  eachRun(q, (r, sz) => {
    if (!("tex" in r) || mathsBox(r, sz)) return;
    const have = edMathsByTex.get(`${mathsOwn(r)}|${r.tex}`);
    if (!have?.length) { none = true; return; }
    const near = have.reduce((a, b) => Math.abs(b.sz - sz) < Math.abs(a.sz - sz) ? b : a), f = sz / near.sz;
    addMaths({ [mathsKey(r.tex, sz, r)]: { ...near.v, w: near.v.w * f, h: near.v.h * f, d: near.v.d * f } });
  });
  if (none && q === ED.q) edTypesetMissing();
}
// A formula drawn with no drawing kept (a copy saved before formulas were kept with it, or a file without them), or
// typed in a part's given: typeset again as the formula editor does, then the question drawn again;
// until then it is a marked box. Each once: one MathJax cannot read is not asked again at every drawing (one it could
// not load for is, at the next)
const edTypesetTried = new Set();
async function edTypesetMissing() {
  const q = ED.q, todo = [];
  const want = (r, sz) => {
    const k = "tex" in r && !mathsBox(r, sz) && mathsKey(r.tex, sz, r);
    if (k && !edTypesetTried.has(k)) { edTypesetTried.add(k); todo.push([r, sz, k]); }
  };
  eachRun(q, want);
  for (const p of q.parts || []) for (const r of p.given || []) want(r, q.style.size);   // (a given: the paper's size)
  if (!todo.length) return;
  for (const [r, sz, k] of todo) {
    const own = fxOwnOf(r), res = await edTypeset(r.tex, sz, own, fxParams(own)).catch(() => null);
    if (!res) edTypesetTried.delete(k);
    else if (res.ok) edAddMaths({ [k]: { w: res.w, h: res.h, d: res.d, svg: res.svg } });
  }
  if (ED.q === q && state.page === "edit") edRefresh();
}
const edSnap = (q = ED.q) => bkSnapOf(q);                  // (what undo, saving and drafts keep: bank.js)
function edOpen(id) {                                       // a question to edit: the bank's (a copy made when it is saved), or yours
  const e = C.byId[id], base = e.local ? e.from && C.q[e.from] : C.q[id];   // (what it came from: the bank's question, when loaded)
  const q = bkShort(structuredClone(e.local ? BK.recs.get(id).q : C.q[id]));   // (pictures by the same object URLs in the copy and
  Object.assign(ED, { id, q, orig: base ? bkShort(structuredClone(base)) : structuredClone(q),                 //  its original: bank.js)
                      course: C.id, from: e.local ? e.from : id, isNew: e.local && !e.from,                      // (known by its course and id: bkQuestionKey)
                      undo: [], redo: [], sels: [], inside: null, hover: null, showOrig: false, view: null, tbSel: null, zoom: null, lastFk: "q:stem", spaces: [], spOpen: [], cellSel: null });
  ED.saved = edSnap();
  addMaths(q.maths);
  edIndexMaths(q);
  ED.rowSpace = new Map();                                  // (as opened, its formulas measured as drawn: after their drawings are in)
  for (const [fk, f] of edFramesOf(q)) for (const [t] of CORE.frame.walk(f.objects || [])) if (t.t === "table") edRowSpace(fk, t, edStyle(fk, q));
  edDraftBack();
}
const edDirty = () => edSnap() !== ED.saved;

// ---------- changes, undo, saving ----------
function edChange(fn, { merge = null, keepRedo = false } = {}) {   // merge: a key; a change with the last one's key joins its step
  const before = edSnap(), was = { ...ED.q }, feet = edFeetNow();
  try { fn(ED.q); edFitRows(); edKeepRoom(feet); }
  catch (err) {                                            // (a change made whole or not at all: on a throw the copy as it was)
    for (const k of Object.keys(ED.q)) if (!(k in was)) delete ED.q[k];
    Object.assign(ED.q, was);
    edRestore(before);
    console.error(err);
    return toast("That could not be done: your question is as it was");
  }
  if (edSnap() === before) return;
  const now = Date.now();
  if (!(merge && ED.lastMerge === merge && now - ED.lastAt < 1200)) { ED.undo.push(before); if (!keepRedo) ED.redo = []; }
  ED.lastMerge = merge; ED.lastAt = now;
  if (ED.undo.length > 200) ED.undo.shift();
  edRefresh();
}
const edBegin = () => { ED.gestBefore = edSnap(); ED.gestFeet = edFeetNow(); };        // a gesture changing the copy as it goes: one step at its end
function edCommit() {
  const before = ED.gestBefore;
  ED.gestBefore = null;
  edFitRows();
  if (ED.gestFeet) edKeepRoom(ED.gestFeet);
  ED.gestFeet = null;
  if (before && edSnap() !== before) { ED.undo.push(before); ED.redo = []; ED.lastMerge = null; }
  edRefresh();
}
// A marking row is a box round what it holds: after each change each row of its table is its least height (as printed:
// the bank's question's row, ED.orig; a question of your own: the row as it opened, ED.rowSpace), or, where what its
// cells hold needs more, that and the cells' bottom margin under it. Where what it holds ends higher than it did (its
// last line taken out), it is that and the margin, below its least; emptied, no taller than a new row (the maintainer's
// bug list: a row kept its printed height under what was left). Things may sit over its lines anywhere: only the
// height follows them. (The maintainer's bug list, 2026-10-26; a row kept the printed space under what it held, so a
// row printed with room to spare carried it all under what was typed.)
// The margin is the papers' one: the space a row its text fills leaves under it (4.2 to 4.6 pt in nine of ten of
// Higher Physics' recent rows; the tightest row of a question, in the lower quarter of questions, 4.1 to 4.5 pt in
// each of Higher and N5 Physics, AH Chemistry, Higher Computing Science and AH Mathematics)
const ED_CELL_FOOT = 4.3, ED_ROW = 40;                      // (ED_ROW: a new marking row's height, ptNewRow's)
const edTall = (m, st) => m.t === "text" ? textBox(m, st) : m.t === "table" ? sum(m.rows) : m.h ?? 0;
function edFeet(t, h) {                                     // each row's: the foot of what its cells ending there hold, from its top
  return t.rows.map((_, r) => {
    let f = null;
    for (const c of t.cells || []) if (c.children?.length && c.r + (c.rs || 1) - 1 === r)
      f = Math.max(f ?? -Infinity, Math.max(...c.children.map(m => (m.y || 0) + h(m))) - sum(t.rows.slice(c.r, r)));
    return f;
  });
}
// A table's rows as the question opened: each row's least height (as printed, or as first seen) and the space it keeps
// under what it holds: the papers' margin, or the row's own where it was printed tighter, so a row nothing changed in
// keeps its printed height (the first change anywhere regrew 7,253 printed rows by up to 14 pt)
// The printed table is found by its id in whichever frame of the bank's question holds it: a row renamed, the question's
// own made part (a)'s by Add parts, keeps its printed rows (it had been taken for one of yours, its rows cut to a new
// one's 40 pt with room under them reckoned from that, below nothing: every row of it 40 pt, what it held over the lines)
function edPrinted(fk, id) {
  if (ED.isNew || !ED.orig) return null;
  const own = edFind(edObjects(fk, ED.orig), id);
  if (own) return own;
  for (const [k, f] of edFramesOf(ED.orig)) if (edSplit(k)[0] === edSplit(fk)[0]) { const o = edFind(f.objects || [], id); if (o) return o; }
  return null;
}
const edRowKey = (fk, t) => `${fk}|${t.id}|${t.rows.length}`;   // (by its rows' count too: a section added and its Undo each keep theirs)
const edRowIds = t => t.rows.map((_, r) => t.cells.filter(c => c.r === r).sort((a, b) => a.c - b.c).map(c => c.children?.[0]?.id).find(Boolean) || "");
function edRowsFollow(space, ids) {                         // (each row's heights by the first thing in it: a row moved, or its Undo, takes its
  if (!space.ids) space.ids = ids;                          //  own; one whose first thing is new or gone, the place left)
  if (space.ids.join() === ids.join()) return space;
  const used = new Set(), from = ids.map(id => { const j = id ? space.ids.findIndex((x, i) => x === id && !used.has(i)) : -1; if (j >= 0) used.add(j); return j; });
  const left = space.ids.map((_, i) => i).filter(i => !used.has(i));
  for (let r = 0; r < from.length; r++) if (from[r] < 0) from[r] = left.shift();
  for (const k of ["floor", "feet", "margin"]) space[k] = from.map(j => space[k][j]);
  space.ids = ids;
  return space;
}
function edRowSpace(fk, t, style) {                         // -> {floor, margin, feet}
  const key = edRowKey(fk, t), had = ED.rowSpace?.get(key);
  if (had?.floor.length === t.rows.length) return edRowsFollow(had, edRowIds(t));
  const printed = edPrinted(fk, t.id), asPrinted = printed?.t === "table" && printed.rows.length === t.rows.length, rows = asPrinted ? printed.rows : t.rows;
  const floor = asPrinted ? printed.rows.slice() : t.rows.map(h => Math.min(h, edSplit(fk)[0] === "ms" ? ED_ROW : h));   // (a marking row of your own: no taller than a new one's, a saved row grown)
  const feet = edFeet(asPrinted ? printed : t, m => edTall(m, style));   // (its room under what it holds: as printed, or as it opened, never its floor's)
  const space = { floor, feet, margin: rows.map((h, r) => feet[r] == null ? ED_CELL_FOOT : Math.min(ED_CELL_FOOT, h - feet[r])), ids: edRowIds(t) };
  (ED.rowSpace ||= new Map()).set(key, space);
  return space;
}
const edFramesOf = q => [...Object.entries(q.pieces || {}).map(([k, f]) => [`q:${k}`, f]), ...Object.entries(q.ms || {}).map(([k, f]) => [`ms:${k}`, f])];
// A frame keeps the room under its lowest thing (the paper's, and a part's own answer space under it): whatever moved
// that thing, typed it longer or shorter, or took it away, its foot moves as far, up or down; a change that set the
// frame's height itself (compact.js, a row's fitting, an answer space's) is left as it set it. What lies under a thing
// that moved stays where it is. feet: edFeetNow before the change (fks: those frames only)
const edFeetNow = (fks = null, q = ED.q) => new Map(edFramesOf(q).filter(([fk]) => !fks || fks.includes(fk)).map(([fk, f]) => [fk, { f, h: f.h, foot: edFoot(f, edStyle(fk, q)) }]));
function edKeepRoom(feet, q = ED.q) {
  for (const [fk, f] of edFramesOf(q)) {
    const b = feet.get(fk);
    if (!b || b.f !== f || f.h == null || f.h !== b.h) continue;
    const d = edFoot(f, edStyle(fk, q)) - b.foot;
    if (Math.abs(d) > 0.005) f.h = round2(Math.max(0, Math.max(b.h, b.foot) + d));
  }
}
const edFoot = (f, st) => Math.max(CORE.frame.frameHeight({ objects: f.objects }, st), ...(f.objects || []).filter(o => o.t === "slot").map(o => (o.y || 0) + st.size * (st.lf || 1.2)),
                                   ...(f.spaces || []).map(s => s.y + s.h));   // (its lowest thing's foot, pt; a slot's line's)
function edFitRows(q = ED.q, only = null) {                 // (every marking row's tables; only: one table typed in, wherever it is)
  if (!q || q !== ED.q) return;
  for (const [fk, f] of edFramesOf(q)) for (const [t] of CORE.frame.walk(f.objects || [])) {
    if (t.t !== "table" || (only ? t !== only : edSplit(fk)[0] !== "ms")) continue;
    const style = edStyle(fk, q), { floor, feet, margin } = edRowSpace(fk, t, style), was = t.rows.slice(), line = edLineRow(style);
    edFeet(t, m => edTall(m, style)).forEach((ft, r) => {   // (nothing ending there: its least, what grew it gone; never under a
      const h = round2(Math.max(Math.min(floor[r], line), ft == null ? (feet[r] == null ? floor[r] : Math.min(floor[r], ED_ROW))   //  line's height
        : ft < feet[r] - 0.5 ? ft + margin[r] : Math.max(floor[r], ft + margin[r])));   //  unless printed so: the maintainer's bug list, 2026-11-10)
      if (Math.abs(h - t.rows[r]) > 0.005) t.rows[r] = h;
    });
    if (f.objects.includes(t)) edFollowRows(f, t, was);
  }
}
const edLineRow = st => st.size * (st.lf || 1.2) + 2 * ED_CELL_FOOT;   // (a row of one line: a text's, with a cell's room over and under it)
// A frame's table's rows grown or shrunk: what else the frame holds goes with the line it stands on or under (the rules
// the papers print as lines of their own, a box's foot) and the frame with its foot, so the marking always holds what it
// shows (the maintainer, 2026-11-05: its own rules had stayed where they were printed, over what had grown)
function edFollowRows(f, t, was) {
  const ty = t.y || 0, b0 = [ty], b1 = [ty];
  was.forEach((h, i) => b0.push(b0[i] + h));
  t.rows.forEach((h, i) => b1.push(b1[i] + h));
  if (b1.every((v, i) => Math.abs(v - b0[i]) < 0.005)) return;
  const by = y => { for (let i = b0.length - 1; i >= 0; i--) if (y >= b0[i] - 0.5) return b1[i] - b0[i]; return 0; };   // (above the table: none)
  for (const o of f.objects) {
    if (o === t) continue;
    const y = o.y || 0, d = by(y);
    if (o.t === "shape" && o.h > 0) { const foot = by(y + o.h); if (foot !== d) o.h = round2(o.h + foot - d); }   // (one standing over rows: its foot with theirs)
    if (d) o.y = round2(y + d);
  }
  f.h = round2(Math.max(0, (f.h || 0) + b1.at(-1) - b0.at(-1)));
}
// A marking row's sections: its table's cells, the main row's columns and the full-width rows under it (Notes, Commonly
// observed responses), each holding what is placed from its corner. A thing dragged in one joins the cell under the
// pointer when let go, lit with its name as it goes (the maintainer, 2026-11-05: by the pointer,
// not the thing's corner); the one it joins grows to hold it, the one it left back to its least (edFitRows). A piece's
// table the same, and a thing of the piece dragged over one of its cells goes into it; one of its cells' let go off
// every cell goes onto the piece
function edCellOf(fk, id, q = ED.q) {                       // {t, c}: a table of the frame's (at its top level) and the cell holding a thing
  for (const t of edHolder(fk, q)?.objects || []) {
    const c = t.t === "table" && t.cells.find(x => (x.children || []).some(o => o.id === id));
    if (c) return { t, c };
  }
  return null;
}
function edCellBox(t, c) {                                  // [x0, y0, x1, y1] in the frame
  const ex = tbOffsets(t.cols).map(v => v + (t.x || 0)), ey = tbOffsets(t.rows).map(v => v + (t.y || 0));
  return [ex[c.c], ey[c.r], ex[c.c + (c.cs || 1)], ey[c.r + (c.rs || 1)]];
}
function edCellAt(t, x, y) {                                // the cell over a point of the frame, or none
  const ex = tbOffsets(t.cols).map(v => v + (t.x || 0)), ey = tbOffsets(t.rows).map(v => v + (t.y || 0));
  if (y < ey[0] || y > ey.at(-1) || x < ex[0] || x > ex.at(-1)) return null;
  const at = (e, v) => Math.min(Math.max(0, e.findLastIndex(z => z <= v)), e.length - 2), k = tbCover(t)[at(ey, y)][at(ex, x)];
  return k >= 0 ? t.cells[k] : null;
}
// Things moved together into a table's cells keep their places to each other (the maintainer's bug list, 2026-11-10: a
// marking row's whole moved into another's went into one cell, each word on a line): each goes into the cell as many rows
// and columns from the one under the pointer (here) as its own is from the pressed thing's (held at the table's edge);
// one in no cell, or each when the pressed one is in none, into the pointer's -> the cell for a thing's own (or none)
function edCellShift(t, here, pressed) {
  const cover = tbCover(t), at = (v, n) => Math.max(0, Math.min(n - 1, v));
  return c => (c && pressed && t.cells[cover[at(c.r + here.r - pressed.r, t.rows.length)][at(c.c + here.c - pressed.c, t.cols.length)]]) || here;
}
const edPressed = p => { const gap = b => Math.hypot(Math.max(b.x - p.at.x, 0, p.at.x - b.x - b.w), Math.max(b.y - p.at.y, 0, p.at.y - b.y - b.h));
  return p.items.reduce((a, it) => gap(it.b) < gap(a.b) ? it : a); };   // (the dragged thing the press was on, or nearest it)
function edSecName(q, t, c) {                            // its first words (a row under the main one), or the header's over its column
  const words = o => o?.t === "text" ? o.paras.flatMap(p => p.runs.filter(r => "s" in r).map(r => r.s)).join("").trim() : "";
  const first = [...(c.children || [])].sort((a, b) => (a.y || 0) - (b.y || 0)).find(o => words(o));
  if (c.r > 0 && first) return words(first).replace(/:.*$/, "").slice(0, 40);
  const [x0, , x1] = edCellBox(t, c), head = [];
  const walk = (list, dx, dy) => { for (const o of list || []) {
    if (o.t === "text" && words(o)) head.push({ x: dx + (o.x || 0), y: dy + (o.y || 0), w: o.w || 0, s: words(o) });
    if (o.t === "table") { const ex = tbOffsets(o.cols), ey = tbOffsets(o.rows); for (const cl of o.cells || []) walk(cl.children, dx + (o.x || 0) + ex[cl.c], dy + (o.y || 0) + ey[cl.r]); }
    if (o.children) walk(o.children, dx + (o.x || 0), dy + (o.y || 0));
  } };
  walk(q.ms_head?.objects, 0, 0);
  const over = head.filter(h => Math.min(h.x + h.w, x1) - Math.max(h.x, x0) > Math.min(h.w, x1 - x0) / 2).sort((a, b) => a.y - b.y || a.x - b.x);
  return over.map(h => h.s).join(" ") || (c.r ? `Row ${c.r + 1}` : `Column ${c.c + 1}`);
}
function edSecUnder(p, ev) {                                // a drag's pointer over a cell of a table of the dragged things' frame: {t, c, fk, fr}, or none
  const fk = p.items[0]?.b.fk, list = fk && edObjects(fk);
  if (!list || !p.items.every(it => list.includes(it.o) || edCellOf(fk, it.b.id))) return null;   // (in a group: they stay in it)
  const fr = p.sf.frames.find(f => f.fk === fk), b = fr.el.getBoundingClientRect(), s = p.sf.s, x = (ev.clientX - b.left) / s, y = (ev.clientY - b.top) / s;
  for (const t of list) {
    const c = t.t === "table" && !p.items.some(it => it.o === t) && edCellAt(t, x, y);
    if (c) return { t, c, fk, fr };
  }
  return null;
}
function edSecLight(p, ev) {                                // (as it goes: the cell under the pointer lit, named where it is another;
  const u = edSecUnder(p, ev), k = u ? u.t.cells.indexOf(u.c) : -1;   //  drawn again only as it moves to another)
  if (p.sec?.k === k && (k < 0 || p.sf.over.querySelector(".ed-sec"))) return;
  p.sf.over.querySelector(".ed-sec")?.remove();
  p.sec = u && { fk: u.fk, t: u.t.id, k };
  if (!u) return;
  const base = p.sf.el.getBoundingClientRect(), fb = u.fr.el.getBoundingClientRect(), s = p.sf.s, b = edCellBox(u.t, u.c);
  const other = p.items.some(it => edCellOf(it.b.fk, it.b.id)?.c !== u.c);
  p.sf.over.insertAdjacentHTML("beforeend", `<div class="ed-sec${other ? " ed-secnew" : ""}" style="left:${fb.left - base.left + b[0] * s}px;top:${fb.top - base.top + b[1] * s}px;width:${(b[2] - b[0]) * s}px;height:${(b[3] - b[1]) * s}px"><span>${esc(edSecName(ED.q, u.t, u.c))}</span></div>`);
}
function edRestore(snap) {
  Object.assign(ED.q, JSON.parse(snap));
  if (ED.q.answer === null) delete ED.q.answer;
  edCheckSel();
  if (ET) { const o = txObj(); if (o) { ET.a = txClamp(o, ET.a); ET.f = txClamp(o, ET.f); } else ET = null; }   // (the text typed in shorter, or gone)
  edRefresh();
}
function edStep(from, to) {                                // (undo: from the undo list onto redo's; redo the other way)
  if (!from.length) return;
  const was = edSnap(), now = from.pop();
  to.push(was); ED.lastMerge = null; edRestore(now); edShowChange(was, now);
}
const edUndo = () => edStep(ED.undo, ED.redo), edRedo = () => edStep(ED.redo, ED.undo);
// a toast's Undo: the step it names, only while that step is still the last
function edUndoThis() {
  const top = ED.undo.at(-1);
  return () => ED.undo.at(-1) === top ? edUndo() : toast("Something was changed after it: undo from the bar");
}
// An undo or redo off the screen: the page scrolled to what it changed, the topmost of it in the first sheet it changed
// (what compacting moved under it is further down). A thing it took away: where that stood.
function edShowChange(was, to) {
  const a = JSON.parse(was), b = JSON.parse(to), flat = (list, m = new Map()) => { for (const o of list || []) { m.set(o.id, o); flat(edKids(o), m); } return m; };
  const changed = (list, old) => (list || []).flatMap(o => {
    if (JSON.stringify(old.get(o.id)) === JSON.stringify(o)) return [];
    const under = changed(edKids(o), old);
    return under.length ? under : [o.id];
  });
  for (const sf of ED.surfaces) for (const fr of sf.frames) {
    const objs = q => edHolder(fr.fk, q)?.objects, before = objs(a), now = objs(b);
    if (JSON.stringify(before) === JSON.stringify(now)) continue;
    const r = sf.el.getBoundingClientRect(), f = fr.el.getBoundingClientRect(), gone = (before || []).filter(o => !flat(now).has(o.id));
    const spans = [...changed(now, flat(before)).map(id => edBoxOf(sf, { fk: fr.fk, id })).filter(Boolean).map(x => [r.top + x.y, r.top + x.y + x.h]),
                   ...gone.map(o => [f.top + (o.y || 0) * sf.s, f.top + (o.y || 0) * sf.s])];
    const [top, foot] = spans.length ? spans.reduce((x, y) => y[0] < x[0] ? y : x) : [f.top, f.bottom];
    const high = $(".ea-bar")?.getBoundingClientRect().bottom ?? 0;
    if (top < high || foot > innerHeight) window.scrollBy({ top: foot - top > innerHeight - high ? top - high - 16 : (top + foot - high - innerHeight) / 2, behavior: "instant" });
    return;
  }
}

// ---------- the question's frames and objects ----------
const edSplit = fk => { const i = fk.indexOf(":"); return [fk.slice(0, i), fk.slice(i + 1)]; };
function edObjects(fk, q = edShown()) {
  const [kind, key] = edSplit(fk);
  return kind === "q" ? q.pieces[key]?.objects || [] : q.ms?.[key]?.objects || [];
}
const edStyle = (fk, q = edShown()) => edSplit(fk)[0] === "ms" ? q.ms_style : q.style;
const edHolder = (fk, q = ED.q) => { const [kind, key] = edSplit(fk); return kind === "q" ? q.pieces[key] : q.ms[key]; };   // (its w and h)
const edKids = o => o.children || (o.cells ? o.cells.flatMap(c => c.children || []) : null);
function edFind(list, id) {
  for (const o of list) { if (o.id === id) return o; const k = edKids(o), f = k && edFind(k, id); if (f) return f; }
  return null;
}
function edListOf(list, id) {                               // the array holding an object (its level)
  if (list.some(o => o.id === id)) return list;
  for (const o of list) {
    if (o.children) { const f = edListOf(o.children, id); if (f) return f; }
    if (o.cells) for (const c of o.cells) { const f = c.children && edListOf(c.children, id); if (f) return f; }
  }
  return null;
}
const edObj = ref => ref && edFind(edObjects(ref.fk), ref.id);
const edSame = (a, b) => !!a && !!b && a.fk === b.fk && a.id === b.id;
const edPicked = ref => ED.sels.some(r => edSame(r, ref));
const edOne = () => ED.sels.length === 1 ? ED.sels[0] : null;
const edSelObj = () => edObj(edOne());
function edCheckSel() {                                     // (after an undo what was picked may be gone)
  ED.sels = ED.sels.filter(r => edObj(r));
  if (ED.inside && !edObj(ED.inside)) ED.inside = null;
  const t = ED.tbSel && edObj(ED.tbSel);
  if (ED.tbSel && (!t || ED.tbSel.r1 >= t.rows.length || ED.tbSel.c1 >= t.cols.length)) ED.tbSel = null;
  if (ED.cellSel && !ptCellPicked()) ED.cellSel = null;
}
const edShown = () => ED.showOrig ? ED.view?.q || ED.orig : ED.q;   // (a version, or the bank's question)
function edFrameName(fk) {
  const [kind, key] = edSplit(fk);
  if (kind === "ms") return key === "q" ? "the marking" : `the marking for ${label(key)}`;
  return key === "stem" ? "the question text" : label(key);
}
function edKind(o) {
  if (o.t === "slot") return { num: "Question number", label: "Part label", marks: "Marks", key: "Option letter" }[o.k] || "Slot";
  if (o.t === "group") return o.role === "option" ? `Option ${o.key || ""}`.trim() : o.role === "figure" ? "Figure" : "Group";
  if (o.t === "text") {
    const runs = o.paras.flatMap(p => p.runs).filter(r => "s" in r || "tex" in r);
    return runs.length === 1 && "tex" in runs[0] ? "Formula" : o.rot ? "Turned text" : "Text";
  }
  if (o.t === "img") return /\.(png|jpe?g)$|^data:image\/(png|jpe?g)/.test(BK.toData.get(o.src) || o.src) ? "Picture" : "Drawing";   // (by its file: bank.js)
  return o.t === "table" ? "Table" : o.t;
}
function edSnippet(o) {                                     // a few words of what a text holds
  if (o.t !== "text") return "";
  const s = o.paras.flatMap(p => p.runs).map(r => r.s ?? (r.tex ? `${r.tex}` : r.lb || r.br ? " " : "")).join("").replace(/\s+/g, " ").trim();
  return s.length > 28 ? `${s.slice(0, 27)}…` : s;
}
const edNum = v => String(Math.round(v * 10) / 10);
function edMaxId(q = ED.q) {
  let n = 0;
  const walk = list => { for (const o of list || []) { const m = /^o(\d+)$/.exec(o.id || ""); if (m) n = Math.max(n, +m[1]); walk(edKids(o)); } };
  for (const p of Object.values(q.pieces)) walk(p.objects);
  for (const p of Object.values(q.ms || {})) walk(p.objects);
  return n;
}
function edReId(o, next) {                                  // fresh ids for a pasted copy (and its children)
  o.id = `o${next.n++}`;
  for (const k of edKids(o) || []) edReId(k, next);
  return o;
}
function edLetters(q = ED.q) {                              // the options' letters, as printed
  const out = [];
  const walk = list => { for (const o of list || []) { if (o.t === "group" && o.role === "option" && o.key) out.push(o.key); if (o.rowkeys) out.push(...o.rowkeys.filter(Boolean)); walk(edKids(o)); } };
  walk(q.pieces.stem?.objects);
  return out.length ? [...new Set(out)] : optionKeys();
}
// an answer's button: its letter, or a tick box's place in reading order (its key is never shown)
const edLetterName = (q, l, i) => q.ticks ? String(i + 1) : l;
const edMsKeys = q => CORE.scheme.schemeRows(q);            // the marking rows in part order

// ---------- drawing: the question's sheets, each part's marking under it ----------
function edSheet(content, wPt, hPt, s, frames, make, cls = "") {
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
  const sf = { el, s, frames, boxes: null, over, make };
  el._sf = sf;
  ED.surfaces.push(sf);
  return el;
}
function edPieceSheet(q, key, left, wPt, s) {
  const piece = q.pieces[key];
  const p = renderPiece(fillSlots(q, piece, q.source?.q ?? 1), q.style, { fill: true });
  sizeFrame(p, piece, left);
  return spSheet(edSheet(p, wPt, Math.ceil(p.frameHeight) + 2 * ED_PAD, s, [{ fk: `q:${key}`, el: p.frame }], () => edPieceSheet(q, key, left, wPt, s)), q, key, left, s);   // (its answer spaces: edspace.js)
}
// A part's marking drawn apart from the row above it (under its part, without the header) has the line along its top
// that the scheme prints as the row above's bottom: drawn on the table of its first row where that table has no rule
// there, and never kept (the data stays as printed)
function edTopRuled(q, keys) {
  const k = CORE.scheme.schemeRows(q, x => keys.includes(x))[0], fr = k && q.ms[k];
  const t = fr?.objects?.find(o => o.t === "table" && o.y <= 0.5 && o.rules);
  if (!t || t.rules.h?.some(([e]) => e === 0)) return q;
  const ruled = { ...t, rules: { ...t.rules, h: [[0, 0, t.cols.length], ...(t.rules.h || [])] } };
  return { ...q, ms: { ...q.ms, [k]: { ...fr, objects: fr.objects.map(o => o === t ? ruled : o) } } };
}
function edSchemeSheet(q, keys, s, first) {
  const el = renderScheme(first ? q : edTopRuled(q, keys), { fill: true, keep: k => keys.includes(k), header: first, num: first ? `${q.source?.q ?? 1}.` : "" });
  if (!el) return null;
  const w = parseFloat(el.style.width), h = parseFloat(el.style.height);
  const frames = $$(".piece[data-piece]", el).filter(b => b.dataset.piece !== "head")   // (the header row is the scheme's,
    .map(b => ({ fk: `ms:${b.dataset.piece}`, el: b.frame || b }));                    // not a part's: not edited)
  const sheet = edSheet(el, w + 2 * ED_PAD, h + 2 * ED_PAD, s, frames, () => edSchemeSheet(q, keys, s, first), "ed-ms");
  const lines = ED.showOrig ? "" : keys.map(k => ptSectionLines(q, k, keys.length > 1)).join("");
  if (lines) {                                              // (the sections its course's schemes print and a row has not: lines on the paper
    sheet.style.height = "";                                //  under the rows to add them, ptAddSection; the paper drawn on stays as tall)
    sheet._sf.over.style.height = `${(h + 2 * ED_PAD) * s}px`;
    sheet.insertAdjacentHTML("beforeend", `<div class="ed-addsecs" style="margin-top: ${(h + ED_PAD) * s + 8}px; padding: 0 ${ED_PAD * s}px ${ED_PAD * s}px">${lines}</div>`);
  }
  return sheet;
}
function edAnswerCard(q) {                                  // a multiple-choice question's marking: its answer
  return html(`<div class="ed-answer"><span class="ed-answer-t">Answer</span><div class="answer-opts" role="radiogroup" aria-label="The right answer">${edLetters(q).map((l, i) =>
    `<button class="answer-opt" role="radio" data-ed="answer" data-v="${l}" aria-checked="${q.answer === l}" ${ED.showOrig ? "disabled" : ""}>${edLetterName(q, l, i)}</button>`).join("")}</div></div>`).firstChild;
}
const edBlock = (labelHtml, child, cls = "", key = "") => { // a sheet (or a card) under the bar naming it
  const b = document.createElement("div");
  b.className = `ed-block ${cls}`;
  if (key) b.dataset.key = key;
  if (labelHtml) b.insertAdjacentHTML("beforeend", `<div class="ed-plabel">${labelHtml}</div>`);
  if (child) b.appendChild(child);
  return b;
};
const edPieceLabel = key => ptCaption(key);                 // (its name, a click on it picking the part: edparts.js)
// Each formula's drawing as kept (mathsBox), by an id of its own: a sheet is drawn again when one of its formulas gets a
// drawing or another one (typeset, or a scaled one replaced)
const edMathsIds = new WeakMap();
let edMathsNext = 0;
function edMathsDrawn(frames, style) {
  const out = [];
  for (const f of frames) for (const [o] of CORE.frame.walk(f?.objects || [])) if (o.t === "text") for (const p of o.paras) for (const r of p.runs) {
    if (!("tex" in r)) continue;
    const m = mathsBox(r, r.size ?? o.size ?? style.size);
    if (m && !edMathsIds.has(m)) edMathsIds.set(m, ++edMathsNext);
    out.push(m ? edMathsIds.get(m) : 0);
  }
  return out;
}
const edSheetsIn = node => [...(node.matches?.(".ed-sheet") ? [node] : []), ...(node.querySelectorAll?.(".ed-sheet") || [])].map(el => el._sf);
// The sheets are made aside and put in at once, so the page never empties under the scroll (which would put it back at
// the top). After a change only the blocks whose inputs changed are made again (every sheet of a 17-sheet
// question was 69-82 ms a nudge): each block keeps what it is drawn from as a signature (its frames, their formulas'
// drawings, its name), and what every sheet is drawn from (the styles, the parts, the scale, the note) is one more;
// that one changed, or the blocks are others, and every block is made again. A sheet changed on the screen as it was
// (sf.touched: a drag moves its things, a resize draws it as it goes, a text typed in has its editable copy in it) is
// made again whatever its signature.
function edCanvas(box) {
  const scroll = window.scrollY;
  const q = edShown();
  edEnsureMaths(q);
  const note = ED.showOrig ? edViewNote() : edChangedNote();  // (a version or the bank's shown; the bank's changed since: edpage.js)
  const avail = Math.max(240, box.clientWidth - 24);
  const pieces = orderedPieces(q);
  const left = Math.min(0, ...pieces.map(([, p]) => p.x0 || 0));
  const qW = Math.max(...pieces.map(([, p]) => p.w)) - left + 8 + 2 * ED_PAD;
  const msKeys = edMsKeys(q);
  const msFrames = [...(q.ms_head ? [q.ms_head] : []), ...msKeys.map(k => q.ms[k])];
  const msW = msKeys.length ? Math.max(...msFrames.map(f => f.w)) - Math.min(0, ...msFrames.map(f => f.x0 || 0)) + 2 * ED_PAD : 0;
  const s = ED.zoom ? ED.zoom * PRINT : Math.min(1.25 * PRINT, avail / Math.max(qW, msW));
  ED.scale = s;
  const blocks = [];                                        // ({id, sig, make: -> its node}, in order)
  let first = true;
  const msShown = !ED.hideMs && !ED.placing;                // (the toolbar's Marking; Part's places found without it)
  const marking = keys => {
    if (!msShown || !CORE.scheme.schemeRows(q, k => keys.includes(k)).length) return;
    const head = first, name = `<b>Marking</b><span>${keys.map(k => k === "q" ? "the question" : label(k)).join(", ")}</span>`, rows = keys.map(k => q.ms[k]);
    first = false;
    blocks.push({ id: `ms:${keys}`, sig: [name, head, rows, edMathsDrawn(rows, q.ms_style)],
                  make: () => { const b = edBlock(name, edSchemeSheet(q, keys, s, head), "ed-msblock"); b.dataset.ms = keys[0]; return b; } });
  };
  const order = (q.parts || []).map(p => p.label), placing = ED.placing && q.type !== "mcq" && !ED.showOrig;   // (Part: the places between the parts)
  const places = (after, before) => { const h = ptSlotsHtml(after, before, "ed-pslots"); if (h) blocks.push({ id: `places:${after}|${before}`, sig: [h], make: () => html(h).firstChild }); };
  for (const [key] of pieces) {
    if (placing && order.includes(key)) {                   // (the place before a part: before the lead-ins whose label it prints; none by a source)
      const b = ptCarried(key)[0] || key;
      places(order[order.indexOf(b) - 1] || null, b);
    }
    if (q.type !== "mcq" && !ED.showOrig) for (const a of ptCarried(key)) {   // (a lead-in with no text of its own: a line to add one, ptAddLead)
      const h = `<button class="ed-addstem" data-pt="leadtext" data-k="${a}" style="width: ${Math.round(qW * s)}px" title="Text for ${esc(label(a))}, over the parts under it; left empty, it is not printed">${icon("plus")}<span>Text for ${esc(label(a))}</span><small>none: its label is on ${esc(label(key))}</small></button>`;
      blocks.push({ id: `addlead:${a}`, sig: [h], make: () => html(h).firstChild });
    }
    const name = edPieceLabel(key), piece = q.pieces[key];
    blocks.push({ id: `q:${key}`, sig: [name, piece, edMathsDrawn([piece], q.style)], make: () => edBlock(name, edPieceSheet(q, key, left, qW, s), "", key) });
    if (q.type === "mcq") {
      if (key === "stem" && msShown) blocks.push({ id: "answer", sig: [q.answer ?? null, edLetters(q)], make: () => edBlock(`<b>Marking</b>`, edAnswerCard(q), "ed-msblock") });
      continue;
    }
    const keys = msKeys.filter(k => k === key || (key === "stem" && k === "q"));
    if (keys.length) marking(keys);
  }
  const rest = msKeys.filter(k => k !== "q" && !q.pieces[k]);   // (rows of parts with no piece of their own)
  if (rest.length) marking(rest);
  if (placing) places(order.at(-1) || null, null);
  if (ptWhole(q) && !ED.showOrig) {                         // (a question of no parts: (a) and (b) at a click, one alone being no parts)
    const h = `<button class="ed-addstem" data-pt="op" data-op="parts" style="width: ${Math.round(qW * s)}px" title="Parts (a) and (b), the question's text over them">${icon("plus")}<span>Add parts</span></button>`;
    blocks.push({ id: "addparts", sig: [h], make: () => html(h).firstChild });
  }
  if (!q.pieces.stem && q.type !== "mcq" && order.length && !ED.showOrig) {   // (no text of its own: a line to add one, ptAddStem)
    const h = `<button class="ed-addstem" data-pt="stem" style="width: ${Math.round(qW * s)}px" title="The question's own text, over its parts; left empty, it is not printed">${icon("plus")}<span>Question text</span><small>none: ${esc(label(order[0]))} starts the question</small></button>`;
    blocks.unshift({ id: "addstem", sig: [h], make: () => html(h).firstChild });
  }
  for (const b of blocks) b.sig = JSON.stringify(b.sig);
  const all = JSON.stringify([note?.outerHTML ?? "", s, left, qW, ED.showOrig, ED.trimSp, ED.spOpen, q.type, q.marks, q.source ?? null, q.style, q.ms_style ?? null, q.space ?? null, q.space_style ?? null,
                              q.ms_head ?? null, (q.parts || []).map(({ meta, ...p }) => p), printedSteps(q)]);
  const was = ED.drawn;
  ED.surfaces = [];
  if (was && was.q === q && was.all === all && was.stack.parentNode === box && was.blocks.length === blocks.length && blocks.every((b, i) => b.id === was.blocks[i].id)) {
    blocks.forEach((b, i) => {
      const old = was.blocks[i];
      const sheets = edSheetsIn(old.node);
      if (old.sig === b.sig && !sheets.some(sf => sf.touched)) { b.node = old.node; ED.surfaces.push(...sheets); }
      else { b.node = b.make(); old.node.replaceWith(b.node); }
    });
  } else {
    const stack = document.createElement("div");
    stack.className = "ed-stack";
    for (const b of blocks) stack.appendChild(b.node = b.make());
    box.replaceChildren(...(note ? [note] : []), stack);
    ED.drawn = { stack };
  }
  Object.assign(ED.drawn, { q, all, blocks: blocks.map(({ id, sig, node }) => ({ id, sig, node })) });
  if (window.scrollY !== scroll) window.scrollTo(0, scroll);
  edOverlay();
  ptMark();
}
function edRebuild(sf) {                                    // one sheet drawn again (a resize as it goes)
  const i = ED.surfaces.indexOf(sf);
  const el = sf.make();
  const nsf = ED.surfaces.pop();
  nsf.touched = true;                                       // (drawn from the copy as the gesture leaves it: edCanvas)
  sf.el.replaceWith(el);
  if (i >= 0) ED.surfaces[i] = nsf;
  return nsf;
}

// ---------- what is where: each object's box on its sheet, in screen px ----------
// What an element draws, on its sheet. A run of words is its line box as the layout model has it, the font's ascent and
// descent about its baseline: the browser's box of a run sits where the browser puts the baseline in it, 1.3 pt lower in
// Chromium than in Firefox (piece.js draws its glyphs on the model's baseline either way: run._low), so a new thing
// placed under a text or a slot, or a snap to its foot, came lower in Chromium. Formulas and pictures count as drawn.
function edRect(el, base) {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  const add = r => { if (!r.width && !r.height) return; x0 = Math.min(x0, r.left); y0 = Math.min(y0, r.top); x1 = Math.max(x1, r.right); y1 = Math.max(y1, r.bottom); };
  const walk = e => {
    const r = e.getBoundingClientRect();
    if (e._low != null && e.offsetHeight) {                 // (a run: moved up onto the model's line box, as scaled)
      const dy = -e._low * r.height / e.offsetHeight;
      return add({ left: r.left, right: r.right, top: r.top + dy, bottom: r.bottom + dy, width: r.width, height: r.height });
    }
    add(r);
    if (e.matches(".maths, svg, img")) return;
    for (const c of e.children) walk(c);
  };
  walk(el);
  if (x0 === Infinity) { const r = el.getBoundingClientRect(); return { x: r.left - base.left - 5, y: r.top - base.top - 5, w: 10, h: 10 }; }
  return { x: x0 - base.left, y: y0 - base.top, w: x1 - x0, h: y1 - y0 };
}
// Each object's box with its level (parent: the group's id, or null at the top), the origin its x and y count from
// (ox, oy: its parent's corner), and a text's baselines (bl), all in px on the sheet. A marking row's table is no thing
// of its own: what its cells hold is at the row's level, picked as any text is, and it has no box (the maintainer's bug
// list, 2026-10-26: a marking scheme is a box round its texts, not a table: edFitRows).
function edBoxes(sf) {
  if (sf.boxes) return sf.boxes;
  const base = sf.el.getBoundingClientRect(), out = [];
  for (const fr of sf.frames) {
    const style = edStyle(fr.fk), marking = edSplit(fr.fk)[0] === "ms";
    const walk = (list, parent) => {
      for (const o of list) {
        const el = fr.el.querySelector(`[data-id="${o.id}"]`);
        if (!el) continue;
        const pr = el.parentElement.getBoundingClientRect(), ox = pr.left - base.left, oy = pr.top - base.top;
        const b = { fk: fr.fk, id: o.id, parent, o, ox, oy, ...edRect(el, base) };
        if (o.t === "text" && !o.rot) {
          b.bl = CORE.layout.place(o, style).map(l => oy + (o.y + l.baseline) * sf.s);
          const foot = oy + (o.y + textBox(o, style)) * sf.s;   // (down to its last line as laid out: empty lines at its end draw
          if (foot > b.y + b.h) b.h = foot - b.y;              //  nothing, but are in it, as while it is typed in)
        }
        if (o.t === "text" && !txHasText(o)) Object.assign(b, { x: ox + o.x * sf.s, y: oy + o.y * sf.s, w: o.w * sf.s, h: (o.size || style.size) * (style.lf || 1.2) * sf.s });   // (an empty text: the line it waits on)
        if (o.t === "slot") b.bl = [oy + (o.y + edSlotBase(style)) * sf.s];   // (a letter's, a mark's, a number's line: a text's first snaps onto it,
                                                                                  //  after a part's letter at edAfterLabel: the maintainer, 2026-11-05)
        const through = marking && o.t === "table";        // (a marking row's table: not picked, its cells' things at its level)
        if (!through) out.push(b);
        const k = edKids(o);
        if (k) walk(k, through ? parent : o.id);
      }
    };
    walk(edObjects(fr.fk), null);
  }
  return sf.boxes = out;
}
const edBoxOf = (sf, ref) => ref && edBoxes(sf).find(b => b.fk === ref.fk && b.id === ref.id);
const edSurfaceOf = ref => ref && ED.surfaces.find(sf => sf.frames.some(f => f.fk === ref.fk));
const edAt = (sf, ev) => { const r = sf.el.getBoundingClientRect(); return { x: ev.clientX - r.left, y: ev.clientY - r.top, type: ev.pointerType || "mouse" }; };
function edCands(sf, at) {                                  // every box under the point, smallest first (a drawing last)
  const slop = ED_SLOP[at.type] ?? 3;
  return edBoxes(sf).filter(b => at.x >= b.x - slop && at.x <= b.x + b.w + slop && at.y >= b.y - slop && at.y <= b.y + b.h + slop)
    .map(b => ({ ...b, area: Math.max(b.w, 4) * Math.max(b.h, 4) * (b.o.t === "img" ? 4 : 1) })).sort((a, b) => a.area - b.area);
}
const edLevel = sf => ED.inside && sf.frames.some(f => f.fk === ED.inside.fk) ? ED.inside.id : null;
// What stands for the deepest thing (Ctrl or Cmd with a click): a figure's drawing for the figure, an option's letter
// for the option.
function edStandFor(sf, b) {
  const p = b.parent && edBoxes(sf).find(x => x.fk === b.fk && x.id === b.parent);
  if (p && p.o.t === "group" && ((b.o.t === "img" && p.o.role === "figure") || (b.o.t === "slot" && p.o.role === "option"))) return p;
  return b;
}
// What a click picks: at the level gone into (the top first), the smallest thing under it; Ctrl or Cmd: the deepest.
// (A click on a picked group picks its part under the pointer: edPointerUp.)
function edPick(sf, at, { deep = false } = {}) {
  const cands = edCands(sf, at);
  if (!cands.length) return null;
  if (deep) return edStandFor(sf, cands[0]);
  const level = edLevel(sf);
  return cands.find(c => c.parent === level) || null;
}
const edPartUnder = (sf, at, b) => edKids(b.o)?.length ? edCands(sf, at).find(c => c.parent === b.id) || null : null;   // (a picked group's part)
function edNextUnder(sf, at, cur) {                         // Alt with a click on the picked thing: the next one under it
  const level = edLevel(sf);
  const list = edCands(sf, at).filter(c => c.parent === level).filter((c, i, a) => a.findIndex(d => d.id === c.id) === i);
  if (list.length < 2) return null;
  const i = list.findIndex(c => c.id === cur.id);
  return list[(i + 1) % list.length];
}

// ---------- the outlines, handles and guides over the sheets ----------
const edUnion = bs => { const x0 = Math.min(...bs.map(b => b.x)), y0 = Math.min(...bs.map(b => b.y)), x1 = Math.max(...bs.map(b => b.x + b.w)), y1 = Math.max(...bs.map(b => b.y + b.h));
  return { x: x0, y: y0, w: x1 - x0, h: y1 - y0 }; };
const edPx = (b, pad = 0) => `left:${b.x - pad}px;top:${b.y - pad}px;width:${b.w + 2 * pad}px;height:${b.h + 2 * pad}px`;
const edCoarse = () => matchMedia("(pointer: coarse)").matches;
function edHandles(b) {                                     // the handles a picked thing has
  const o = b.o, small = edCoarse() && b.w < 44 && b.h < 44;
  if (o.t === "slot" || o.t === "table") return [];
  if (o.t === "text") return o.rot ? ["rot"] : small ? ["e", "rot"] : ["w", "e", "rot"];
  const turns = o.t === "img" || (o.t === "group" && o.role !== "option");
  if (o.rot) return ["rot"];                                // (turned: sized from Layout, as a turned text is)
  return [...small ? ["se"] : ["nw", "ne", "sw", "se"], ...turns ? ["rot"] : []];
}
function edOverlay() {
  for (const sf of ED.surfaces) {
    sf.over.innerHTML = "";
    if (ED.showOrig) continue;
    const parts = [];
    const g = edBoxOf(sf, ED.inside);
    if (g) parts.push(`<div class="ed-inbox" style="${edPx(g, 4)}"></div>`);
    const h = edBoxOf(sf, ED.hover);
    if (h && !edPicked(ED.hover)) parts.push(`<div class="ed-hover" style="${edPx(h, 2)}"></div>`);
    const bs = ED.sels.filter(r => !(ET && edSame(r, ET.ref))).map(r => edBoxOf(sf, r)).filter(Boolean);   // (a text typed in: its caret instead)
    if (bs.length > 1) for (const b of bs) parts.push(`<div class="ed-selone" style="${edPx(b, 2)}"></div>`);
    sf.over.innerHTML = parts.join("");
    if (ET) txOverlay(sf);
    edEmptyHints(sf);
    if (!bs.length) continue;
    const u = bs.length > 1 ? edUnion(bs) : bs[0], one = bs.length === 1 ? bs[0] : null;
    const box = html(`<div class="ed-selbox${one?.o.t === "slot" ? " ed-slotsel" : ""}${bs.length > 1 ? " ed-multi" : ""}" style="${edPx(u, 3)}">
      <span class="ed-tag">${esc(one ? edKind(one.o) : `${bs.length} things`)}</span>
      ${(one ? edHandles(one) : []).map(k => `<i class="ed-h ${k}" data-h="${k}"></i>`).join("")}</div>`).firstChild;
    sf.over.appendChild(box);
    tbOverlay(sf);                                          // (a picked table's lines, cells and bars, over its outline)
  }
  spMark();                                                  // (the answer space picked: edspace.js)
  ptCellMark();                                              // (a marking row's cell: edparts.js)
}
function edEmptyHints(sf) {                                 // an empty text: where its words go ("Type here", "Option C")
  if (ED.showOrig || !sf.frames.some(fr => [...CORE.frame.walk(edObjects(fr.fk))].some(([o]) => o.t === "text" && !txHasText(o)))) return;   // (none: its boxes not measured)
  const parts = [];
  for (const b of edBoxes(sf)) {
    if (b.o.t !== "text" || txHasText(b.o) || (ET && edSame(ET.ref, b))) continue;
    const opt = b.parent && edBoxes(sf).find(x => x.fk === b.fk && x.id === b.parent)?.o;
    parts.push(`<div class="ed-empty-text" style="${edPx(b)}"><span>${opt?.role === "option" ? `Option ${esc(opt.key)}` : "Type here"}</span></div>`);
  }
  if (parts.length) sf.over.insertAdjacentHTML("beforeend", parts.join(""));
}
function edSelect(refs, { keepInside = false, keepSpaces = false } = {}) {
  refs = (Array.isArray(refs) ? refs : refs ? [refs] : []).filter(Boolean);
  if (!keepSpaces) ED.spaces = [];                          // (answer spaces picked let go of, but where Shift adds to them: edspace.js)
  if (ET && !(refs.length === 1 && edSame(refs[0], ET.ref))) txEnd({ quiet: true });   // (picking something else ends the typing)
  if (ED.tbSel && !(refs.length === 1 && edSame(refs[0], ED.tbSel))) ED.tbSel = null;  // (and lets go of a table's cells)
  ED.cellSel = null;                                        // (and of a marking row's cell)
  const same = refs.length === ED.sels.length && refs.every((r, i) => edSame(r, ED.sels[i]));
  ED.sels = refs;
  if (refs[0]) ED.lastFk = refs[0].fk;
  if (!keepInside) ED.inside = null;
  if (!same) { ED.lastMerge = null; if (refs[0]) ED.part = ptPartOfFk(refs[0].fk); }   // (the part worked on: the part of what is picked)
  edOverlay();
  edPanels();
  edRefreshChrome();
}
function edToggle(b) {                                      // Shift: add to what is picked, or take away (one level only; the answer
  const ref = { fk: b.fk, id: b.id }, keep = { keepInside: true, keepSpaces: !b.parent };   //  spaces picked kept beside things at the top)
  if (edPicked(ref)) return edSelect(ED.sels.filter(r => !edSame(r, ref)), keep);
  const sf = edSurfaceOf(ref), first = ED.sels[0] && edBoxOf(sf, ED.sels[0]);
  if (first && (first.fk !== b.fk || first.parent !== b.parent)) { ED.inside = b.parent ? { fk: b.fk, id: b.parent } : null; return edSelect(ref, keep); }
  edSelect([...ED.sels, ref], keep);
}
function edEnter(b, at) {                                   // into a group: its child under the point, or its first
  if (!edKids(b.o)?.length) return false;
  ED.inside = { fk: b.fk, id: b.id };
  const sf = edSurfaceOf(ED.inside);
  const child = at && edCands(sf, at).find(c => c.parent === b.id);
  edSelect(child ? { fk: child.fk, id: child.id } : { fk: b.fk, id: edKids(b.o)[0].id }, { keepInside: true });
  return true;
}
function edUp() {                                           // up a level: the group around what is picked, else nothing
  if (ED.tbSel) { ED.tbSel = null; edOverlay(); return edPanels(); }   // (a table's cells: back to the table)
  const one = edOne(), sf = one && edSurfaceOf(one), b = sf && edBoxOf(sf, one);
  if (b?.parent) {
    const p = { fk: b.fk, id: b.parent }, pb = edBoxOf(sf, p);
    ED.inside = pb?.parent ? { fk: b.fk, id: pb.parent } : null;
    return edSelect(p, { keepInside: true });
  }
  if (ED.inside && !one) { const g = ED.inside; ED.inside = null; return edSelect(g); }
  ED.inside = null;
  edSelect([]);
}
function edOpenObj(b, at, how = "point") {                  // a double click or tap: in, or what that edits
  if (b.o.t === "table") {                                  // (a table: typing in the cell under the pointer)
    const sf = edSurfaceOf(b), G = at && sf && tbGeom(sf, b), cell = G && tbCellAt(G, at.x, at.y);
    if (!cell) { const first = tbSpan(b.o, { r0: 0, c0: 0, r1: 0, c1: 0 }); return tbPickRange(b, first, first); }   // (no pointer: the first cell)
    tbPickRange(b, cell, cell);
    return tbTypeIn(b, cell, sf, at);
  }
  if (b.o.t === "group") return edEnter(b, at);
  if (b.o.t === "text") return edKind(b.o) === "Formula" ? txFormula({ ref: { fk: b.fk, id: b.id } }) : txBegin({ fk: b.fk, id: b.id }, at, how);
  if (b.o.t === "slot") return toast("Filled in when the question goes into a paper; can be moved");
}

// ---------- snapping: guides for a moving box ----------
// Targets: the other things at the level (their edges and centres, a text's baselines), the piece's column (the
// number edge, the text edge, the right edge) and, for one thing, where the paper printed it.
// What a move snaps to: few, where a text starts after its letter first (the maintainer, 2026-11-10: "the most important
// snapping is the left edge ... which text should sit up against, on the right of the question number/letter"). On x,
// the left edge of what moves onto that start (edAfterLabel; not while its letter moves with it), the piece's text edge,
// its other texts' left edges and the frame's left; a picture, group or table's middle onto the column's (from that
// start to the frame's right). On y, a text's first line onto a letter's or number's line or another text's in reach;
// what has no line, its top onto others' tops. Never onto a mark, nor any right edge or a box's middle. A mark moved
// alone: across, only onto its column (edMarksCol), from far off (the maintainer, 2026-11-10: "snap very heavily").
function edTargets(sf, moving) {
  const ids = new Set(moving.map(b => b.id)), fk = moving[0].fk, parent = moving[0].parent, lined = moving.some(b => b.bl?.length);
  const xs = [], ys = [];
  for (const b of edBoxes(sf)) {
    if (b.fk !== fk || b.parent !== parent || ids.has(b.id)) continue;
    if (b.o.t === "slot") { if (b.o.k === "label" || b.o.k === "num") for (const v of b.bl || []) ys.push({ v, b, bl: 1 }); continue; }
    if (b.o.t === "text") { xs.push({ v: b.x, b }); for (const v of b.bl || []) ys.push({ v, b, bl: 1 }); }
    else if (!lined) ys.push({ v: b.y, b });
  }
  if (moving.every(b => b.o.t === "slot" && b.o.k === "marks")) return { xs: edMarksCol(moving[0]).map(v => ({ v: moving[0].ox + v * sf.s, col: 1, pull: 1 })), ys };
  if (parent == null) {                                     // (the column: in the piece's own frame)
    const fr = sf.frames.find(f => f.fk === fk), base = sf.el.getBoundingClientRect(), o0 = fr.el.getBoundingClientRect();
    const fx = o0.left - base.left, w = edHolder(fk, edShown()).w, col = (v, k = {}) => ({ v: fx + v * sf.s, col: 1, ...k });
    const edge = edTextEdge(fk, ids), after = moving.some(b => b.o.t === "slot" && (b.o.k === "label" || b.o.k === "num")) ? null : edAfterLabel(fk);
    xs.push(col(0));
    if (edge != null && edge > 1) xs.push(col(edge));
    if (after != null) xs.push(col(after, { start: 1 }));   // (the start: wins a near tie)
    if (!lined) xs.push(col(((after ?? edge ?? 0) + w) / 2, { mid: 1 }));
  }
  return { xs, ys };
}
// Where a mark goes across (pt, from its cell's corner or its frame's): a piece's at the frame's right edge, where the paper
// sets it; in a table's cell, where the other marks in that column of the tables (the marking's, or its piece's) stand
// most often; at a marking row's top, where its others do
function edMarksCol(b) {
  const [kind] = edSplit(b.fk), at = edCellOf(b.fk, b.id), xs = [];
  if (kind === "q" && !at) return [edHolder(b.fk).w];
  const mark = o => o.t === "slot" && o.k === "marks" && o.id !== b.id;
  for (const h of kind === "q" ? [edHolder(b.fk)] : Object.values(ED.q.ms)) for (const o of h.objects || []) {
    if (!at) { if (mark(o)) xs.push(o.x); }
    else if (o.t === "table") for (const c of o.cells) if (c.c === at.c.c) for (const m of c.children || []) if (mark(m)) xs.push(m.x);
  }
  const n = v => xs.filter(x => Math.abs(x - v) < 0.5).length;
  return xs.length ? [xs.sort((a, b) => n(b) - n(a))[0]] : [];
}
// a slot's baseline under its top, pt: as a line of text in its frame's style sets it (each style's once)
const edSlotBases = new Map();
function edSlotBase(st) {
  const k = `${st.size}|${st.lf}|${st.font || ""}`;
  if (!edSlotBases.has(k)) edSlotBases.set(k, CORE.layout.place({ t: "text", x: 0, y: 0, w: 1000, paras: [{ runs: [{ s: "(a)" }] }] }, st)[0]?.baseline ?? st.size * 0.8);
  return edSlotBases.get(k);
}
// Where text goes after a part's letter, pt in its piece (the maintainer, 2026-11-05: a snap there): its own label's
// right edge and the gap the question's parts leave after theirs (ptGrid), or, with no label of its own, its level's
// text place; the question's text, after the question's number
function edAfterLabel(fk) {
  const [kind, key] = edSplit(fk);
  if (kind !== "q" || !ED.q.pieces?.[key]) return null;
  const g = ptGrid(ED.q), d = key === "stem" ? 0 : Math.min(ptDepth(key), PT_MAX), st = ED.q.style || {};
  if (key === "stem") {                                     // (the question's text: after its number as drawn, where its text on the
    const n = fillSlots(ED.q, ED.q.pieces.stem, ED.q.source?.q ?? 1).objects.find(o => o.t === "slot" && o.k === "num" && o._fill);   //  number's line
    if (!n) return null;                                    //  starts, or the parts' gap after it; not a part's text place: the maintainer,
    const right = n.x + CORE.layout.width([n._fill], st);  //  2026-11-06. No number in it: none)
    const t = edObjects(fk).filter(o => o.t === "text" && !o.rot && o.x > right - 0.5 && Math.abs(o.y - n.y) < 4).sort((a, b) => a.x - b.x)[0];
    return round2(t ? t.x : right + (g.t[d] - g.r[d]));
  }
  const own = edObjects(fk).find(o => o.t === "slot" && o.k === "label" && o.part === key);
  if (!own) return g.t[d];
  return round2(own.x + CORE.layout.width([{ s: `(${key.split(".").pop()})` }], st) + (g.t[d] - g.r[d]));
}
function edTextEdge(fk, skip = new Set(), col = null) {   // a piece's text edge: the left edge most of its texts share (col: in [l, r))
  const xs = edObjects(fk).filter(o => o.t === "text" && !o.rot && !skip.has(o.id) && (!col || (o.x >= col[0] && o.x < col[1]))).map(o => o.x);
  return xs.length ? xs.sort((a, b) => xs.filter(v => Math.abs(v - b) < 0.5).length - xs.filter(v => Math.abs(v - a) < 0.5).length)[0] : null;
}
// Where the paper printed it snaps on each axis by itself (moved straight down, a thing stays in line with its printed
// place) and wins a near tie, the text's start next; the other targets (edTargets) snap the box's left edge (its middle
// onto the column's), and its first line (the topmost text's, of several) onto a line, or its top onto a top.
function edSnapMove(G, dx, dy) {
  const T = ED_SNAP, U = G.u, out = { dx, dy, gx: null, gy: null };
  const near = (lines, vals, d) => { let best = null; for (const t of lines) for (const v of vals) { const e = t.v - (v + d), score = Math.abs(e) - (t.pull ? 99 : t.orig ? 3 : t.start ? 2 : 0);
    if (Math.abs(e) <= T * (t.pull ? ED_PULL : 1) && (!best || score < best.score)) best = { e, t, v, score }; } return best; };
  const best = (...c) => c.filter(Boolean).sort((a, b) => a.score - b.score)[0] ?? null, was = t => G.orig ? [t] : [];
  const bx = G.lockY ? null : best(near([...G.t.xs.filter(t => !t.mid), ...was({ v: U.x + G.orig?.dx, orig: 1 })], [U.x], dx), near(G.t.xs.filter(t => t.mid), [U.x + U.w / 2], dx));
  const by = G.lockX ? null : best(near(G.t.ys, G.bl.length ? G.bl : [U.y], dy), near(was({ v: U.y + G.orig?.dy, orig: 1 }), [U.y], dy));
  if (bx) { out.dx = dx + bx.e; out.gx = bx; }
  if (by) { out.dy = dy + by.e; out.gy = by; }
  return out;
}
function edGuides(sf, G, m) {                               // the guides a snap shows, while a box moves
  const U = { x: G.u.x + m.dx, y: G.u.y + m.dy, w: G.u.w, h: G.u.h };
  const ox = m.gx?.t.orig, oy = m.gy?.t.orig, P = G.orig && { x: G.u.x + G.orig.dx, y: G.u.y + G.orig.dy, w: G.u.w, h: G.u.h };   // (P: the printed place)
  const parts = [];
  if (ox || oy) parts.push(`<div class="ed-ghost${ox && oy ? " both" : ""}" style="${edPx(P, 3)}"><span>${ox && oy ? "As printed" : "In line with where it was printed"}</span></div>`);
  const other = t => t.orig ? P : t.b;                      // (what a guide runs to: the printed place, or the thing snapped to)
  if (m.gx) {
    const t = m.gx.t, o = other(t), y0 = t.col ? 0 : Math.min(U.y, o.y), y1 = t.col ? sf.over.offsetHeight : Math.max(U.y + U.h, o.y + o.h);
    parts.push(`<div class="ed-guide v${t.col || t.orig ? " col" : ""}" style="left:${t.v}px;top:${y0 - 6}px;height:${y1 - y0 + 12}px"></div>`);
  }
  if (m.gy) {
    const t = m.gy.t, o = other(t), x0 = Math.min(U.x, o.x), x1 = Math.max(U.x + U.w, o.x + o.w);
    parts.push(`<div class="ed-guide h${t.bl || t.orig ? " bl" : ""}" style="top:${t.v}px;left:${x0 - 6}px;width:${x1 - x0 + 12}px"></div>`);
  }
  let layer = sf.over.querySelector(".ed-guides");
  if (!layer) { layer = document.createElement("div"); layer.className = "ed-guides"; sf.over.appendChild(layer); }
  layer.innerHTML = parts.join("");
}

// ---------- pointer: pick, go in, drag, draw a rectangle, resize, turn ----------
let edPress = null, edLastTap = null, edLongTimer = null;
const edTouches = new Map();                                // touch pointers down on the paper (pinch, two-finger tap)
let edPinch = null;
function edPointerDown(ev) {
  if (ev.pointerType === "touch") {
    edTouches.set(ev.pointerId, { x: ev.clientX, y: ev.clientY, t: Date.now(), x0: ev.clientX, y0: ev.clientY });
    if (edTouches.size >= 2) {                              // (a second finger: a pinch, or a two- or three-finger tap)
      if (edPinch) { edPinch.n = Math.max(edPinch.n, edTouches.size); return; }
      if (edPress?.drag && !edPress.resize) { edPress.hold = ev.pointerId; return; }   // (held while dragging: a straight line)
      const p = edPress;
      edCancelPress();
      if (p?.resize) edCommit(); else if (p?.drag) edRefresh();
      return edPinchStart();
    }
  }
  if (ev.button > 0 || ED.showOrig) return;
  if (ED.arming) {                                          // the thing to add goes where the press is (a finger: on lifting, as a
    const sheet = ev.target.closest(".ed-sheet");          //  scroll may follow)
    if (!sheet || ev.target.closest(".ed-addsecs")) return;
    edPress = { x: ev.clientX, y: ev.clientY, id: ev.pointerId, type: ev.pointerType || "mouse", sf: sheet._sf, place: true };
    if (edPress.type !== "touch") ev.preventDefault();
    return;
  }
  if (ev.target.closest(".ed-float, .answer-opt, button, a, input, select")) return;
  const focused = document.activeElement;                   // (the canvas has the keys: a button or field lets go of them)
  if (focused && focused !== document.body && !focused.closest("#ed-canvas")) focused.blur();
  if (ET) {                                                 // typing: on the text, the caret; anywhere else, the typing ends
    if (ev.target.closest(".ed-ce")) return;                // (the browser's own caret and selection)
    const sh = ev.target.closest(".ed-sheet");
    if (sh && txOnText(sh._sf, ev)) {                       // (beside the copy's lines, still on the text: a formula, or nothing)
      if (txFormulaAt(ev.clientX, ev.clientY)) ev.preventDefault();
      return;
    }
    txEnd({ quiet: true });
  }
  if (!ev.target.isConnected) {                             // (the typing ended or a field let go: the sheets drawn again, the press found
    const target = document.elementFromPoint(ev.clientX, ev.clientY);   //  on them as they are now, so it picks at once)
    if (target) ev = new Proxy(ev, { get: (o, k) => k === "target" ? target : typeof o[k] === "function" ? o[k].bind(o) : o[k] });
  }
  const sheet = ev.target.closest(".ed-sheet"), type = ev.pointerType || "mouse";
  const base = { x: ev.clientX, y: ev.clientY, type, id: ev.pointerId, shift: ev.shiftKey || ED.mods.add, alt: ev.altKey, mod: ev.ctrlKey || ev.metaKey, t: Date.now() };
  if (!sheet) { edPress = { ...base, sf: null }; return; }
  if (ev.target.closest(".ed-sp") && spPress(ev, base)) return;   // (an answer space: edspace.js)
  const sf = sheet._sf, at = edAt(sf, ev);
  const tb = tbPointerDown(ev, sf, at, base);               // (a picked table's lines, bars and cells first: edtables.js)
  if (tb === true || tb === "button") return;
  const handle = ev.target.closest(".ed-h");
  if (handle && edOne()) { ev.preventDefault(); return edResizeStart(sf, at, handle.dataset.h, base); }
  const onSel = tb === "move" || (!!ev.target.closest(".ed-selbox") && !base.shift);
  let hit = onSel ? null : edPick(sf, at, { deep: base.mod });
  if (!onSel && !hit && ED.inside) { ED.inside = null; hit = edPick(sf, at, { deep: base.mod }); }   // (a click outside the group gone into)
  edPress = { ...base, sf, at, hit, onSel, was: ED.sels.slice(), drag: false, band: false };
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
  if (ev.pointerType === "touch" && edTouches.has(ev.pointerId)) { const t = edTouches.get(ev.pointerId); t.x = ev.clientX; t.y = ev.clientY; if (edPinch) return edPinchMove(); }
  const p = edPress;
  if (ED.arming && ev.pointerType === "mouse") {            // (where the thing to add would go, shown as the mouse moves)
    const sheet = ev.target.closest?.(".ed-sheet");
    return edAddGhost(sheet?._sf, sheet && edAddAt(sheet._sf, ev.clientX, ev.clientY));
  }
  if (p?.place) { if (Math.hypot(ev.clientX - p.x, ev.clientY - p.y) > (ED_DRAG[p.type] ?? 4)) edPress = null; return; }   // (moved: a scroll)
  if (!p) {                                                 // (a mouse over the paper: what a click would pick, outlined;
    if (ev.pointerType !== "mouse" || ED.showOrig || !(ev.target instanceof Element)) return;   //  over a picked group, its part under the pointer;
    const sheet = ev.target.closest(".ed-sheet");                                                 //  a move over no element: nothing)
    let b = null;
    if (sheet && !ev.target.closest(".ed-float, .ed-h")) {
      const sf = sheet._sf, at = edAt(sf, ev), one = edOne();
      if (ev.target.closest(".ed-selbox")) { const sb = one && edBoxOf(sf, one); b = sb && !ev.altKey ? edPartUnder(sf, at, sb) : null; }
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
  if (ev.pointerType === "touch") {
    edTouches.delete(ev.pointerId);
    if (edPinch) { if (!edTouches.size) edPinchEnd(); return; }
  }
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
  const cell = !p.shift && !p.alt && (twice || ED.cellSel) && ptCellAt(p.sf, p.at);   // (in a marking row's cell, nothing there: the cell;
  if (cell) return twice || !ptSameCell(cell, ED.cellSel) ? ptPickCell(cell) : ptTypeInCell();   //  a click on it picked, typing in it)
  const mk = !p.shift && !p.alt && target && edMarksSlot(p.sf, target);   // (a part's printed marks: − n + over them; a double click too)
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
    if (b.o.t === "table" && !p.alt && tbPickCellAt(p.sf, p.at)) return;   // (a table: the cell under the pointer)
    if (b.o.t === "text" && !p.alt) {                       // (a text: typing, where it was clicked; a formula in it: the formula)
      if (txFormulaAt(ev.clientX, ev.clientY)) return;
      return edKind(b.o) === "Formula" ? txFormula({ ref: one }) : txBegin(one, p.at);
    }
    if (p.alt) {                                            // (Alt: the next thing under it, at its level)
      const next = edNextUnder(p.sf, p.at, b);
      return next && edSelect({ fk: next.fk, id: next.id }, { keepInside: true });
    }
    const part = edPartUnder(p.sf, p.at, b);               // (a group: its part under the pointer)
    if (part) { ED.inside = { fk: b.fk, id: b.id }; return edSelect({ fk: part.fk, id: part.id }, { keepInside: true }); }
    return;
  }
  if (p.type === "touch") {                                 // (a finger picks on lifting)
    if (p.hit && p.shift) return edToggle(p.hit);
    if (p.hit) { ED.inside = p.hit.parent ? { fk: p.hit.fk, id: p.hit.parent } : null; return edSelect({ fk: p.hit.fk, id: p.hit.id }, { keepInside: true }); }
  } else if (p.hit && p.alt && p.was.length === 1) {        // (Alt-click: the next thing under the point at this level)
    const next = edNextUnder(p.sf, p.at, edBoxOf(p.sf, p.was[0]) || p.hit);
    if (next) return edSelect({ fk: next.fk, id: next.id }, { keepInside: true });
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
    .map(el => ({ el, l: parseFloat(el.style.left), t: parseFloat(el.style.top) }));                            //  table's lines and bars: moved with it, the maintainer)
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
    m.dx = Math.max(-p.room.left, Math.min(p.room.right, m.dx));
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
// where they were (the maintainer's bug list, 2026-11-10: a mark picked with them had kept them all in their part).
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
    const y = edLastMove.clientY, foot = innerHeight - ED_EDGE, top = ($(".ea-bar")?.getBoundingClientRect().bottom ?? 0) + ED_EDGE;
    const d = y > foot ? y - foot : y < top ? y - top : 0, by = Math.min(1, Math.abs(d) / ED_EDGE) * ED_EDGE_SPEED * (now - last) / 1000;
    last = now;
    if (d) window.scrollBy({ top: Math.sign(d) * Math.ceil(by), behavior: "instant" });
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

// two fingers: pinch to zoom; a two-finger tap undoes, a three-finger tap redoes
function edPinchStart() {
  const [a, b] = [...edTouches.values()];
  const stack = $("#ed-canvas .ed-stack");
  if (!stack || !b) return;
  const r = stack.getBoundingClientRect(), mid = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
  edPinch = { d0: Math.hypot(a.x - b.x, a.y - b.y), z0: ED.scale / PRINT, mid, t: Date.now(), n: edTouches.size, moved: false, stack, anchor: edZoomAnchor(mid.x, mid.y) };
  stack.style.transformOrigin = `${mid.x - r.left}px ${mid.y - r.top}px`;
}
function edPinchMove() {
  const ts = [...edTouches.values()];
  if (ts.length < 2 || !edPinch) return;
  edPinch.n = Math.max(edPinch.n, ts.length);
  const d = Math.hypot(ts[0].x - ts[1].x, ts[0].y - ts[1].y), f = d / edPinch.d0;
  if (Math.abs(f - 1) > 0.04 || ts.some(t => Math.hypot(t.x - t.x0, t.y - t.y0) > 12)) edPinch.moved = true;
  edPinch.f = edZoomRange(edPinch.z0 * f) / edPinch.z0;
  if (edPinch.moved) edPinch.stack.style.transform = `scale(${edPinch.f})`;
}
function edPinchEnd() {
  const p = edPinch;
  edPinch = null;
  if (!p) return;
  if (!p.moved && Date.now() - p.t < 350) {                // (two fingers tapped undo, three redo: said, with the way back)
    p.stack.style.transform = "";
    if (p.n >= 3) { if (!ED.redo.length) return; edRedo(); return toast("Redone", () => edUndo()); }
    if (!ED.undo.length) return;
    edUndo(); return toast("Undone", () => edRedo(), "Redo");
  }
  if (!p.f || Math.abs(p.f - 1) < 0.04) { p.stack.style.transform = ""; return; }
  edZoomTo(p.z0 * p.f, p.anchor);                           // (the place under the fingers kept under them)
}

// the menu at a point (a right click, or a long press): what is under it, then the actions
function edMenu(sf, at, cx, cy) {
  const cands = edCands(sf, at).filter((c, i, a) => a.findIndex(d => d.id === c.id) === i);
  const pick = edPick(sf, at);                              // (what the click would pick is picked first)
  if (pick && !edPicked(pick)) { ED.inside = pick.parent ? { fk: pick.fk, id: pick.parent } : null; edSelect({ fk: pick.fk, id: pick.id }, { keepInside: true }); }
  const item = (act, ic, l, extra = "", dis = false) => `<button class="pop-item" data-ed="${act}" ${extra} ${dis ? "disabled" : ""}>${icon(ic)}<span class="pi-main"><b>${l}</b></span></button>`;
  const here = cands.length > 1 ? `<div class="ed-menuh">What is here</div>${cands.map(c => `<button class="pop-item ed-hereitem" data-ed="pickref" data-fk="${c.fk}" data-id="${c.id}" aria-current="${edPicked(c)}">
      <span class="pi-main"><b>${esc(edKind(c.o))}</b>${edSnippet(c.o) ? `<small>${esc(edSnippet(c.o))}</small>` : ""}</span>${c.parent ? `<span class="dim ed-depth">in ${esc(edKind(edBoxes(sf).find(x => x.id === c.parent && x.fk === c.fk)?.o || {}))}</span>` : ""}</button>`).join("")}<div class="pop-sep"></div>` : "";
  const P = tbPicked();                                     // (a table: the cell under the pointer picked, its rows' and columns' actions)
  if (P) {
    const G = tbGeom(sf, P.ref), cell = G && tbCellAt(G, at.x, at.y), s = ED.tbSel;
    if (cell && !(s && edSame(s, P.ref) && cell.r0 >= s.r0 && cell.r1 <= s.r1 && cell.c0 >= s.c0 && cell.c1 <= s.c1)) tbPickRange(P.ref, cell, cell);
  }
  const n = ED.sels.length, one = edSelObj(), noGroup = n > 1 && edNoGroup();
  ED.menuAt = { x: cx, y: cy };
  edPopAt(cx, cy, `<div class="pop-list ed-menu">${here}${P ? tbMenuItems() : ""}${item("cut", "cut", "Cut", "", !n)}${item("copy", "copy", "Copy", "", !n)}${item("paste", "paste", "Paste")}${item("dup", "dup", "Duplicate", "", !n)}
    <div class="pop-sep"></div>${n > 1 ? item("group", "group", "Group", noGroup ? `title="${esc(noGroup)}"` : "", !!noGroup) : ""}${one?.t === "group" && one.role !== "option" ? item("ungroup", "ungroup", "Ungroup") : ""}${one && edKids(one)?.length ? item("enter", "inside", "Go inside") : ""}
    ${item("delete", "trash", "Delete", "", !n)}</div>`);
}

// ---------- keys ----------
function edKey(ev) {                                        // (in the capture phase: before the site's own Esc, which then never sees
  const details = !!$("#layer .dt-win");                    //  one the editor took)
  if (state.page !== "edit" || !ED.q || ($("#layer .scrim-layer") && !details) || !$("#ed-canvas") || FX) return;
  if (ev.target.closest?.(".ed-ownkeys")) return;           // (a popover with keys of its own: the marks' stepper, dtMarksAt)
  const esc = ev.key === "Escape" && !ev.target.closest?.(".ed-ce, .ed-poplayer");   // (Esc in the text typed in, or a popover: theirs)
  if (esc) ev.stopPropagation();
  // the question's details' window: Esc closes it (a popover over it first), Ctrl+S saves, and out of a field Ctrl+Z and
  // Ctrl+Y undo and redo; no other key reaches what is picked on the page under it
  if (details) {
    const mod = ev.ctrlKey || ev.metaKey, k = ev.key.toLowerCase(), field = ev.target.closest?.("input, select, textarea");
    if (esc) { if ($(".ed-poplayer")) return edPopClose(); DT.top = false; edPanels(); return $(".dt-topline")?.focus(); }
    if (mod && k === "s") { ev.preventDefault(); return edSave(); }
    if (!field && mod && (k === "z" || k === "y")) { ev.preventDefault(); return k === "y" || ev.shiftKey ? edRedo() : edUndo(); }
    return;
  }
  if (ET) {                                                 // (typing: the text's own keys; the focus off it, undo and redo still go)
    if (esc) txEnd();
    const mod = ev.ctrlKey || ev.metaKey, k = ev.key.toLowerCase();
    if (mod && (k === "z" || k === "y") && !ev.target.closest?.(".ed-ce, input, select, textarea")) { ev.preventDefault(); return k === "y" || ev.shiftKey ? txRedo() : txUndo(); }
    return;
  }
  const typing = ev.target.closest?.("input, select, textarea");
  const onPage = !document.activeElement || document.activeElement === document.body || !!document.activeElement.closest?.("#ed-canvas");   // (not a button with the focus)
  const mod = ev.ctrlKey || ev.metaKey, k = ev.key.toLowerCase();
  if (mod && k === "s") { ev.preventDefault(); return edSave(); }
  if (ev.key === "Escape") { if (typing) return ev.target.blur(); if ($(".ed-poplayer")) return edPopClose(); if (ED.arming) return edArm(null);
    if (ED.mods.add) { ED.mods.add = false; return edRefreshChrome(); } if (ED.cellSel) return edSelect([]); if (ED.spaces.length) { ED.spaces = []; if (!ED.sels.length) return edRefresh(); } return edUp(); }
  if (typing || ED.showOrig) return;
  if (mod && k === "z") { ev.preventDefault(); return ev.shiftKey ? edRedo() : edUndo(); }
  if (mod && k === "y") { ev.preventDefault(); return edRedo(); }
  if (mod && k === "d") { ev.preventDefault(); return edDuplicate(); }
  if (mod && k === "g") { ev.preventDefault(); return ev.shiftKey ? edUngroup() : edGroup(); }
  if (mod && k === "a") { ev.preventDefault(); return edSelectAll(); }
  if (ev.key === "Tab" && onPage && (ED.sels.length || ED.tbSel)) { ev.preventDefault(); if (ED.tbSel && tbTab(ev.shiftKey ? -1 : 1)) return; return edTab(ev.shiftKey ? -1 : 1); }   // (nothing picked: Tab leaves the page)
  if (ED.tbSel && onPage && (ev.key === "Delete" || ev.key === "Backspace")) { ev.preventDefault(); return tbClear(); }   // (a table's cells: what they hold)
  if (ED.tbSel && onPage && ev.key === "Enter") { ev.preventDefault(); return tbTypeIn(ED.tbSel, ED.tbSel, null, null); }
  if (ED.spaces.length && onPage) {                         // (answer spaces picked: one alone ↑ and ↓ a place; Delete them, and what else is)
    if (spOne() && (ev.key === "ArrowUp" || ev.key === "ArrowDown")) { ev.preventDefault(); return spMoveBy(ev.key === "ArrowUp" ? -1 : 1); }
    if (ev.key === "Delete" || ev.key === "Backspace") { ev.preventDefault(); return edDelete(); }
  }
  if (ED.cellSel && !ev.target.closest?.("button, a") && ptCellPicked()) {   // (a marking row's cell picked: its row ↑ and ↓, it ← and →; Delete it; Enter types)
    const mv = { ArrowUp: [-1, 0], ArrowDown: [1, 0], ArrowLeft: [0, -1], ArrowRight: [0, 1] }[ev.key];
    if (mv) { ev.preventDefault(); return ptMoveCell(...mv); }
    if (ev.key === "Delete" || ev.key === "Backspace") { ev.preventDefault(); return edDelete(); }
    if (ev.key === "Enter") { ev.preventDefault(); return ptTypeInCell(); }
  }
  if (!ED.sels.length) return;
  const arrows = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };
  if (arrows[ev.key]) { ev.preventDefault(); return edNudge(...arrows[ev.key], ED_NUDGE[ev.shiftKey ? 1 : 0]); }
  if (ev.key === "Delete" || ev.key === "Backspace") { ev.preventDefault(); return edDelete(); }
  if (ev.key === "Enter" && onPage) { const one = edOne(), sf = one && edSurfaceOf(one), b = sf && edBoxOf(sf, one); if (b) { ev.preventDefault(); edOpenObj(b, null); } }
}

// ---------- actions ----------
// How far what is picked can go up, left and right, px on its surface: never wholly off its page, ED_ON pt of it (all of
// it, where it is smaller) kept on the page past its top, left or right edge; down as far as it likes, the page
// growing (the maintainer, 2026-11-05, in place of no higher than its frame's top)
const ED_ON = 8;
function edRoom(sf, refs) {                                 // -> {up, left, right}
  const bs = sf ? refs.map(r => edBoxOf(sf, r)).filter(Boolean) : [];
  if (!bs.length) return { up: Infinity, left: Infinity, right: Infinity };
  const u = edUnion(bs), on = ED_ON * sf.s, w = sf.el.getBoundingClientRect().width, kh = Math.min(on, u.h), kw = Math.min(on, u.w);
  return { up: Math.max(0, u.y + u.h - kh), left: Math.max(0, u.x + u.w - kw), right: Math.max(0, w - u.x - kw) };
}
function edNudge(ax, ay, step) {
  const refs = ED.sels.slice(), sf = edSurfaceOf(refs[0]), r = edRoom(sf, refs);   // (never wholly off its page)
  step = Math.min(step, round2((ay < 0 ? r.up : ax < 0 ? r.left : ax > 0 ? r.right : Infinity) / (sf?.s || 1)));
  if (!(step > 0)) return;
  edChange(q => { for (const r of refs) { const t = edFind(edObjects(r.fk, q), r.id); t.x = round2(t.x + ax * step); t.y = round2(t.y + ay * step); } },
           { merge: `nudge:${refs.map(r => r.id).join(",")}` });
}
function edTab(d) {                                         // the next thing at the level (Tab), or the one before
  const one = ED.sels[ED.sels.length - 1] || null, fk = one?.fk || ED.lastFk;
  const list = (one ? edListOf(edObjects(fk), one.id) : null) || (ED.inside ? edKids(edObj(ED.inside)) : edObjects(fk));
  if (!list?.length) return;
  const i = one ? list.findIndex(o => o.id === one.id) : -1;
  edSelect({ fk, id: list[(i + d + list.length) % list.length].id }, { keepInside: true });
}
function edSelectAll() {
  const fk = ED.sels[0]?.fk || ED.lastFk, list = ED.sels[0] ? edListOf(edObjects(fk), ED.sels[0].id) : edObjects(fk);
  edSelect(list.map(o => ({ fk, id: o.id })), { keepInside: true });
}
function edDelete() {
  if (!ED.sels.length && ED.spaces.length) return spDelete();
  if (!ED.sels.length && ptCellPicked()) return ptDeleteCell();
  const refs = ED.sels.filter(r => edObj(r) && edObj(r).t !== "slot"), objs = refs.map(edObj);   // (the paper's slots picked with them: left)
  if (!objs.length) return ED.spaces.length ? spDelete() : ED.sels.length && toast("The paper fills in the number, labels, marks and letters: they can be moved, not removed");
  const spaces = ED.spaces.slice(), ms = new Set(refs.filter(r => edSplit(r.fk)[0] === "ms").map(r => edSplit(r.fk)[1]));
  const heads = [...ms].map(k => [k, ptHeadedSections(ED.q, k, refs.filter(r => r.fk === `ms:${k}`).map(r => r.id))]);   // (a marking's sections whose headings go)
  ED.sels = []; ED.spaces = [];
  edChange(q => {                                           // (the answer spaces picked too, the same step; a section unheaded with nothing in it folded away)
    edTakeAway(q, refs);
    spTakeAll(spaces, q);
    for (const [k, secs] of heads) ptFoldSections(q, k, secs);
  });
  toast(objs.length > 1 ? `${objs.length} things deleted` : `${edKind(objs[0])} deleted`, edUndoThis());
}
const edTakeAway = (q, refs) => refs.map(r => { const list = edListOf(edObjects(r.fk, q), r.id); return list.splice(list.findIndex(o => o.id === r.id), 1)[0]; });   // (things taken out -> them)
// ---------- copy and paste (docs/site/editor.md, "Copy and paste") ----------
// Copy keeps (ED.clip) {id, objs, fk, paras, text}: the things picked (none: words copied as they were typed in), their
// words rich (each paragraph's atoms: styles, formulas) and plain (a formula as $…$), and writes those to the system's
// clipboard with its id (edClipOut). A paste whose clipboard holds that id is Copy's; any other comes from elsewhere,
// a picture a new picture and words a new text. What is pasted goes where a thing added would (edPasteAt), fitted to
// the room there
const edClipWords = (paras, objs = null, fk = null) => ({ id: Math.random().toString(36).slice(2), objs, fk, paras, text: txPlain(paras) });
function edClipOut(dt = null) {                             // (dt: a copy event's; none, the menu's Copy)
  const c = ED.clip, html = `<span data-ed-clip="${c.id}">${esc(c.text)}</span>`;
  if (dt) { dt.setData("text/plain", c.text); dt.setData("text/html", html); return; }
  try { navigator.clipboard.write([new ClipboardItem({ "text/plain": new Blob([c.text], { type: "text/plain" }), "text/html": new Blob([html], { type: "text/html" }) })]).catch(() => {}); } catch {}
}
const edClipFor = dt => !dt ? ED.clip : ED.clip && dt.getData("text/html").includes(`data-ed-clip="${ED.clip.id}"`) ? ED.clip : null;
function edCopy() {                                        // (the paper's slots picked with them: left out)
  const refs = ED.sels.filter(r => edObj(r) && edObj(r).t !== "slot"), objs = refs.map(edObj);
  if (!objs.length) { if (ED.sels.length) toast("The paper fills in the number, labels, marks and letters: copy what is around them"); return ED.spaces.length ? spCopy() : false; }
  const texts = [], walk = list => { for (const o of list) if (o.t === "text") texts.push(o); else walk(edKids(o) || []); };
  walk(objs.slice().sort((a, b) => (a.y || 0) - (b.y || 0)));
  ED.clip = edClipWords(texts.flatMap(o => txRich(o)), structuredClone(objs), refs[0].fk);
  toast(objs.length > 1 ? `${objs.length} things copied` : `${edKind(objs[0])} copied`);
  return true;
}
const edCut = () => edCopy() && (edDelete(), true);
// A paste (dt: its clipboard; none, Copy's), where it goes (point: the menu's, on the screen)
function edPasteFrom(dt, point = null) {
  if (ED.showOrig) return toast("Back to your copy first");
  const own = edClipFor(dt), file = !own && [...(dt?.files || [])].find(f => /^image\/(png|jpeg|svg\+xml)$/.test(f.type)), text = !own && !file && dt?.getData("text/plain");
  if (!own && !file && !text) return toast("Nothing copied yet");
  const at = edPasteAt(point);
  if (!at) return;
  if (file) return edPictureFrom(file, at);
  if (own?.spaces) return spPaste(own.spaces, at);
  if (!own?.objs) return edPasteWords(own ? own.paras : txParse(text, {}), at);
  const next = { n: edMaxId() + 1 }, objs = own.objs.map(o => edReId(structuredClone(o), next)), { w, h } = edFitBlock(objs, at.room, edStyle(at.fk), edStyle(own.fk));
  edPlace({ t: "group", w, h, children: objs }, h, at, { unwrap: true });   // (one block: what comes after moved under it all)
}
function edPasteWords(paras, at) {                          // words pasted: a new text, as wide as the room
  const style = edStyle(at.fk), o = { t: "text", w: Math.round(at.room), paras: paras.map(atoms => ({ runs: txRuns(atoms.map(a => ({ ...a })), new Set()) })) };
  txReflow(o, style);
  edPlace(o, textBox(o, style), at);
}
// A thing put where there is less room than it had, or into another kind of piece (was: the style it was set in): a
// text narrowed and its lines broken again, a picture made smaller; a group or a table as it was
function edFitTo(o, room, style, was) {
  room = Math.max(30, room);
  if (o.t === "text" && !o.rot && (o.w > room || was !== style)) { o.w = round2(Math.min(o.w, room)); txReflow(o, style); }
  else if (o.t === "img" && o.w > room) { o.h = round2(o.h * room / o.w); o.w = round2(room); }
}
// Where a paste goes: under what is picked, while it is in view (in its table's cell, if in one; under its group, if in
// one); else at the point (the menu's, or the pointer over a sheet), else the middle of the screen; as edAddAt says
function edPasteAt(point) {
  const top = $(".ea-bar")?.getBoundingClientRect().bottom ?? 0, one = !point && ED.sels.at(-1), sf = one && edSurfaceOf(one);
  let b = sf && edBoxOf(sf, one);
  for (let up; b?.parent != null && (up = edBoxOf(sf, { fk: b.fk, id: b.parent }))?.o.t !== "table";) b = up;
  const r = sf?.el.getBoundingClientRect();
  if (b && r.top + b.y + b.h > top && r.top + b.y < innerHeight) {
    const at = edCellOf(b.fk, b.id), fr = sf.frames.find(f => f.fk === b.fk);
    if (at) return edAddInCell(sf, b.fk, at.t, at.c, edCellBox(at.t, at.c), (r.top + b.y + b.h + 1 - fr.el.getBoundingClientRect().top) / sf.s, edRows(sf, b.fk, [-Infinity, Infinity]));
    return edAddAt(sf, r.left + b.x + 1, r.top + b.y + b.h + 1);
  }
  const over = p => ED.surfaces.find(s => { const q = s.el.getBoundingClientRect(); return p.x >= q.left && p.x <= q.right && p.y >= q.top && p.y <= q.bottom; });
  const box = $("#ed-canvas")?.getBoundingClientRect(), mid = box && { x: (box.left + box.right) / 2, y: (Math.max(top, box.top) + Math.min(innerHeight, box.bottom)) / 2 };
  const p = point || (ED.pointer && over(ED.pointer) ? ED.pointer : mid);
  if (!p) return null;
  const gap = s => { const q = s.el.getBoundingClientRect(); return Math.max(q.top - p.y, p.y - q.bottom, 0); };
  const near = over(p) || ED.surfaces.reduce((a, s) => !a || gap(s) < gap(a) ? s : a, null);
  return near && edAddAt(near, p.x, p.y);
}
async function edPasteMenu() {                              // the menu's: where it was opened; Copy's, else the system's clipboard
  if (ED.clip) return edPasteFrom(null, ED.menuAt);         //  (read with the browser's leave, where it gives it)
  const files = [];
  let text = "";
  try { for (const item of await navigator.clipboard.read()) for (const type of item.types) {
    if (type === "text/plain") text = await (await item.getType(type)).text();
    else if (type.startsWith("image/")) files.push(new File([await item.getType(type)], "pasted", { type }));
  } } catch { return toast("Nothing copied yet: Ctrl+V pastes what was copied elsewhere"); }
  edPasteFrom({ files, getData: t => t === "text/plain" ? text : "" }, ED.menuAt);
}
function edDuplicate() {                                    // (a copy beside it, at its level; the clipboard as it was)
  const refs = ED.sels.filter(r => edObj(r)?.t !== "slot"), fk = refs[0]?.fk;
  if (!refs.length) return ED.spaces.length && spDuplicate();
  const next = { n: edMaxId() + 1 }, objs = refs.map(r => { const c = edReId(structuredClone(edObj(r)), next); c.x += 8; c.y += 8; return c; });
  edChange(q => edListOf(edObjects(fk, q), refs[0].id).push(...structuredClone(objs)));
  edSelect(objs.map(o => ({ fk, id: o.id })), { keepInside: true });
}
// Why the things picked cannot be grouped, or "" when they can: Group's tooltip while greyed, and said when pressed anyway
function edNoGroup() {
  if (ED.sels.length < 2) return "Pick two things or more to group them (Shift-click, or draw a rectangle round them)";
  const fk = ED.sels[0].fk, list = edListOf(edObjects(fk), ED.sels[0].id);
  return ED.sels.some(r => r.fk !== fk || !list?.some(o => o.id === r.id))   // (a marking row's columns: each its own list)
    ? "Only things in the same place can be grouped: in a marking row, in the same column" : "";
}
function edGroup() {
  const no = edNoGroup();
  if (no) return toast(no);
  const sf = edSurfaceOf(ED.sels[0]), bs = ED.sels.map(r => edBoxOf(sf, r)).filter(Boolean), s = sf.s;
  const u = edUnion(bs), ox = bs[0].ox, oy = bs[0].oy;
  const gx = round2((u.x - ox) / s), gy = round2((u.y - oy) / s);
  const fk = ED.sels[0].fk, ids = bs.map(b => b.id), next = { n: edMaxId() + 1 }, gid = `o${next.n}`;
  edChange(q => {
    const list = edListOf(edObjects(fk, q), ids[0]), at = Math.min(...ids.map(id => list.findIndex(o => o.id === id)));
    const kids = list.filter(o => ids.includes(o.id)).map(o => ({ ...o, x: round2(o.x - gx), y: round2(o.y - gy) }));
    for (const id of ids) list.splice(list.findIndex(o => o.id === id), 1);
    list.splice(at, 0, { id: gid, t: "group", x: gx, y: gy, w: round2(u.w / s), h: round2(u.h / s), children: kids });
  });
  edSelect({ fk, id: gid }, { keepInside: true });
}
function edUngroup() {
  const one = edOne(), g = edSelObj();
  if (!g || g.t !== "group") return toast("Pick a group to ungroup it");
  if (g.role === "option") return toast("An option stays a group: its letter goes with what it holds");
  const ids = g.children.map(c => c.id);
  edChange(q => {
    const list = edListOf(edObjects(one.fk, q), g.id), i = list.findIndex(o => o.id === g.id), grp = list[i];
    list.splice(i, 1, ...grp.children.map(c => ({ ...c, x: round2(c.x + grp.x), y: round2(c.y + grp.y) })));
  });
  edSelect(ids.map(id => ({ fk: one.fk, id })), { keepInside: true });
}
function edAlign(how) {                                     // several picked things lined up by their boxes
  const sf = edSurfaceOf(ED.sels[0]), bs = ED.sels.map(r => edBoxOf(sf, r)).filter(Boolean), s = sf.s;
  if (bs.length < 2) return;
  const u = edUnion(bs);
  const want = b => ({ l: [u.x - b.x, 0], c: [u.x + u.w / 2 - (b.x + b.w / 2), 0], r: [u.x + u.w - (b.x + b.w), 0],
                       t: [0, u.y - b.y], m: [0, u.y + u.h / 2 - (b.y + b.h / 2)], b: [0, u.y + u.h - (b.y + b.h)] }[how]);
  edChange(q => { for (const b of bs) { const [dx, dy] = want(b), o = edFind(edObjects(b.fk, q), b.id); o.x = round2(o.x + dx / s); o.y = round2(o.y + dy / s); } });
}
// ---------- adding a text, a formula, a picture or a table: where it goes ----------
// Add › Text (or Formula, Picture, Table) waits for a click or tap on the page. It goes into the piece there (or the
// nearest, up or down), at the place between what the piece holds that is nearest: before or after a row of it (things
// side by side are one row), at the piece's text edge; in a marking row, in the column clicked. What comes after it
// moves down to make room, keeping its gap.
const ED_ADD = { text: "Text", maths: "Formula", picture: "Picture", table: "Table", space: "Answer space" };
const ED_GAP = 8;                                           // pt above an added thing, at most (a smaller gap there: that one)
function edAdd(kind, at = null) {                           // at: where it goes (edAddAt); none, the next click or tap on the page
  if (ED.showOrig) return toast("Back to your copy first");
  if (!at) return edArm(ED.arming === kind ? null : kind);
  edArm(null);
  if (kind === "maths") return txFormula({ fresh: true, at });
  if (kind === "table") return tbNew(at);
  if (kind === "space") return spAdd(at);
  if (kind === "picture") {
    const input = document.createElement("input");
    input.type = "file"; input.accept = "image/png,image/jpeg,image/svg+xml";
    input.onchange = () => { if (input.files?.[0]) edPictureFrom(input.files[0], at); };
    return input.click();
  }
  const st = edStyle(at.fk);
  edPlace({ t: "text", w: Math.round(at.room), paras: [{ runs: [{ s: "New text" }] }] }, st.size * (st.lf || 1.2), at, { type: true });   // (a line high)
}
function edPictureFrom(f, at) {                             // a picture file (chosen, or pasted) placed
  const r = new FileReader();
  r.onload = () => { const img = new Image(); img.onload = () => {
    const w = Math.min(240, at.room, img.naturalWidth * 0.75), h = w * img.naturalHeight / img.naturalWidth;
    edPlace({ t: "img", src: bkUrlOf(edPictureData(img, f.type, r.result)), w: Math.round(w * 10) / 10, h: Math.round(h * 10) / 10 }, h, at);
  }; img.src = r.result; };
  r.readAsDataURL(f);
}
function edArm(kind) {                                      // the next click or tap on the page places it
  if (kind && ED.placing) ptPlacing(false);                 // (Part's places let go)
  ED.arming = kind;
  edAddGhost(null);
  document.body.classList.toggle("ed-arming", !!kind);
  edRefreshChrome();
}
// The rows of what a piece holds at its top level (or what pick takes: a table cell's), top to bottom, in its pt (in a
// column [l, r) only): {top (the highest y), vtop and bottom (as drawn), items (boxes)}
function edRows(sf, fk, col, pick = b => b.parent == null) {
  const fr = sf.frames.find(f => f.fk === fk), base = sf.el.getBoundingClientRect(), o0 = fr.el.getBoundingClientRect(), s = sf.s;
  const fx = o0.left - base.left, fy = o0.top - base.top, rows = [];
  const items = edBoxes(sf).filter(b => b.fk === fk && pick(b)).map(b => ({ b, mid: (b.x - fx + b.w / 2) / s, vtop: (b.y - fy) / s, bottom: (b.y + b.h - fy) / s }))
    .filter(r => r.mid >= col[0] && r.mid < col[1]).sort((a, b) => a.vtop - b.vtop);
  for (const r of items) {
    const row = rows[rows.length - 1];
    if (row && r.vtop < row.bottom - 1) { row.bottom = Math.max(row.bottom, r.bottom); row.top = Math.min(row.top, r.b.o.y); row.items.push(r.b); }
    else rows.push({ top: Math.min(r.b.o.y, r.vtop), vtop: r.vtop, bottom: r.bottom, items: [r.b] });
  }
  return rows;
}
// Where a press on a sheet puts a new thing: {fk, x, y (its corner, pt), room (its width at most), line (where the place is
// shown), move (the ids after it), below (the gap kept under it), next (the y of the row after it), last and bottom
// (the column's lowest, and the piece's)}
function edAddAt(sf, cx, cy) {
  let best = null;
  for (const fr of sf.frames) {                             // (its height as the question has it: a frame may not be as tall)
    const b = fr.el.getBoundingClientRect(), bottom = b.top + edHolder(fr.fk).h * sf.s, d = cy < b.top ? b.top - cy : cy > bottom ? cy - bottom : 0;
    if (!best || d < best.d) best = { fr, b, d };
  }
  if (!best) return null;
  const { fr, b } = best, fk = fr.fk, [kind, key] = edSplit(fk), s = sf.s, px = (cx - b.left) / s, py = (cy - b.top) / s;
  const all = edRows(sf, fk, [-Infinity, Infinity]);
  const inside = kind === "ms" ? ED.q.ms[key].objects.filter(o => o.t === "table") : [];   // (a marking piece: into the cell
  const nearest = (t, v) => Math.abs(v - Math.max(t.y, Math.min(v, t.y + sum(t.rows))));   //  clicked, or the nearest: nothing goes outside its lines)
  for (const t of inside.sort((a, b) => nearest(a, py) - nearest(b, py)).slice(0, 1)) {
    const ex = tbOffsets(t.cols).map(v => v + t.x), ey = tbOffsets(t.rows).map(v => v + t.y);
    const at = (e, v) => Math.min(Math.max(0, e.findLastIndex(x => x <= v)), e.length - 2);
    const k = tbCover(t)[at(ey, py)][at(ex, px)], cell = t.cells[k];
    if (!cell) break;
    return edAddInCell(sf, fk, t, cell, [ex[cell.c], ey[cell.r], ex[cell.c + (cell.cs || 1)], ey[cell.r + (cell.rs || 1)]], py, all);
  }
  const col = [0, edHolder(fk).w], rows = all, { k, prev, next } = edRowAt(rows, py), between = prev && next ? next.top - prev.bottom : null;   // (lines a text each: a little under 0)
  const x = kind === "q" ? edAfterLabel(fk) ?? edTextEdge(fk) ?? 24.8   // (the question's: where text goes after its letter, as the snap,
    : edTextEdge(fk, undefined, col) ?? col[0] + 3;                     //  never left of the letter: the maintainer, 2026-11-05)
  const y = prev ? prev.bottom + Math.min(ED_GAP, between ?? ED_GAP) : next ? next.top : ED_GAP;
  return { fk, x, y: Math.round(y * 10) / 10, room: Math.max(30, col[1] - x - 4), line: edAddLine(prev, next, y),
           move: rows.slice(k).flatMap(r => r.items).filter(i => !edPinned(i.o)).map(i => i.id), below: between ?? ED_GAP, next: next?.top ?? 0,
           last: rows.at(-1)?.bottom ?? 0, bottom: edRowsFoot(all) };
}
// the rows either side of a press (what edRows gives), the line that shows the place, and how far down the rows reach
const edRowAt = (rows, py) => { const i = rows.findIndex(r => py < (r.vtop + r.bottom) / 2), k = i < 0 ? rows.length : i; return { k, prev: rows[k - 1], next: rows[k] }; };
const edAddLine = (prev, next, y) => prev && next ? (prev.bottom + next.vtop) / 2 : next ? next.vtop - 3 : prev ? prev.bottom + 4 : y;
const edRowsFoot = rows => rows.length ? Math.max(...rows.map(r => r.bottom)) : 0;
// Where a press in a marking table's cell (box: its frame pt) puts a new thing: as edAddAt's, in the frame's pt, with
// `cell` (the table, the cell and its box): at the cell's text edge, under what the cell holds above the press
function edAddInCell(sf, fk, t, cell, box, py, all) {
  const ids = new Set((cell.children || []).map(o => o.id));
  const rows = edRows(sf, fk, [-Infinity, Infinity], b => ids.has(b.id)), { k, prev, next } = edRowAt(rows, py), between = prev && next ? next.vtop - prev.bottom : null;
  const texts = (cell.children || []).filter(o => o.t === "text"), x = box[0] + (texts.length ? Math.min(...texts.map(o => o.x)) : 4);
  const y = prev ? prev.bottom + Math.min(ED_GAP, between ?? ED_GAP) : next ? next.vtop : box[1] + 4;
  return { fk, x, y: Math.round(y * 10) / 10, room: Math.max(30, box[2] - x - 4), line: edAddLine(prev, next, y),
           move: rows.slice(k).flatMap(r => r.items).map(i => i.id), below: between ?? ED_GAP, next: next?.vtop ?? 0,
           last: rows.at(-1)?.bottom ?? 0, bottom: edRowsFoot(all),
           cell: { id: t.id, r: cell.r, c: cell.c, box } };
}
function edAddGhost(sf, at) {                               // where it would go, as the mouse moves: a line at the place
  const key = at && `${at.fk}|${at.x}|${at.line}`;
  for (const other of ED.surfaces) if (other !== sf || !at) { other.over.querySelector(".ed-addghost")?.remove(); other.ghost = null; }
  const had = sf?.over.querySelector(".ed-addghost");
  if (!at || (had && sf.ghost === key)) return;             // (the same place: as it is)
  had?.remove();
  const fr = sf.frames.find(f => f.fk === at.fk), base = sf.el.getBoundingClientRect(), b = fr.el.getBoundingClientRect(), s = sf.s;
  sf.over.insertAdjacentHTML("beforeend", `<div class="ed-addghost" style="left:${b.left - base.left + at.x * s}px;top:${b.top - base.top + at.line * s}px;width:${at.room * s}px"></div>`);
  sf.ghost = key;
}
function edPictureData(img, type, data) {                   // a picture over 2000 px across: made smaller (a JPEG kept a JPEG; any other a PNG, its transparency kept)
  const big = Math.max(img.naturalWidth, img.naturalHeight);
  if (type === "image/svg+xml" || big <= 2000) return data;
  const k = 2000 / big, c = document.createElement("canvas");
  c.width = Math.round(img.naturalWidth * k); c.height = Math.round(img.naturalHeight * k);
  c.getContext("2d").drawImage(img, 0, 0, c.width, c.height);
  return type === "image/jpeg" ? c.toDataURL("image/jpeg", 0.85) : c.toDataURL("image/png");
}
const edPinned = o => o.t === "slot" && (o.k === "num" || o.k === "label");   // (a question's number and a part's label stay at its start)
// What rides a text beside it as things move down (compact.js's anchors): each slot but a number or a label, with the
// text whose box holds its middle (the nearest across), at its place from the text's top
function edAnchors(holder, style) {
  const out = new Map(), lists = [holder.objects || []];
  for (const list of lists) {
    const texts = list.filter(t => t.t === "text").map(t => ({ t, y1: t.y + textBox(t, style) }));
    for (const s of list) {
      if (s.children) lists.push(s.children);
      for (const c of s.cells || []) if (c.children) lists.push(c.children);
      if (s.t !== "slot" || edPinned(s)) continue;
      const mid = s.y + (s.h || 0) / 2, gap = ({ t }) => Math.min(Math.abs(t.x - (s.x + (s.w || 0))), Math.abs(t.x + (t.w || 0) - s.x));
      const own = texts.filter(({ t, y1 }) => t.y - 1 <= mid && mid <= y1 + 1).sort((a, b) => gap(a) - gap(b))[0];
      if (own) out.set(s, { to: own.t, line: 0, dy: s.y - own.t.y });
    }
  }
  return out;
}
function edPlace(obj, h, at, { type = false, unwrap = false } = {}) {   // a new object where edAddAt says, what comes after it moved down
  let ids;                                                  //  (type: a new text, typed in at once, its words picked; unwrap: a group
  edChange(q => { ids = edPut(q, obj, h, at, unwrap); });   //  placed as one, then its things each on their own, a paste's)
  edPlaced(at.fk, ids);
  if (type) txBegin({ fk: at.fk, id: ids[0] }, null, "all");
}
function edPut(q, obj, h, at, unwrap) {                     // (in the copy being changed) -> the ids placed
  const { fk } = at, id = `o${edMaxId() + 1}`;
  const from = at.move.length ? at.next - at.below : at.last || at.y;   // (the foot of the place it goes in: what is
  const holder = edHolder(fk, q), style = edStyle(fk, q), [ox, oy] = at.cell ? at.cell.box : [0, 0];   //  under it keeps the gap it had to that, compact.js)
  let list = holder.objects;
  if (at.cell) {                                            // (in a table's cell: its row grows to hold it, what is under the
    const t = edFind(list, at.cell.id);                     //  table moving down with it)
    list = t.cells.find(x => x.r === at.cell.r && x.c === at.cell.c).children ||= [];
  }
  const o = { id, ...obj, x: round2(at.x - ox), y: round2(at.y - oy) }, first = list.findIndex(m => at.move.includes(m.id));
  list.splice(first < 0 ? list.length : first, 0, o);       // (in the order read: before what comes after it)
  const f = from - oy, w = o.w;
  o.w = Math.max(w ?? (o.cols ? sum(o.cols) : 0), at.room);   // (as wide as its room while what is under it moves: beside it too,
  compact(holder, { height: m => m === o ? h : m.t === "text" ? textBox(m, style) : undefined, was: m => m === o ? [f, f] : undefined,   //  a step's mark)
                    anchors: edAnchors(holder, style), lineTop: () => 0 });
  if (w == null) delete o.w; else o.w = w;
  if (!unwrap) return [id];
  list.splice(list.indexOf(o), 1, ...o.children.map(c => ({ ...c, x: round2(c.x + o.x), y: round2(c.y + o.y) })));
  return o.children.map(c => c.id);
}
// Things put somewhere as one (a paste's, a drop's), each fitted to the room there (from its own left edge) and in the
// style there (was: the one they were set in): the block from (0, 0), what grew taller pushing down what was under it
// in the block (compact.js) -> {w, h}
function edFitBlock(objs, room, style, was) {
  const x0 = Math.min(...objs.map(o => o.x || 0)), y0 = Math.min(...objs.map(o => o.y || 0)), before = new Map();
  for (const o of objs) {
    o.x = round2((o.x || 0) - x0); o.y = round2((o.y || 0) - y0);
    before.set(o, [o.y, o.y + edTall(o, was)]);
    edFitTo(o, room - o.x, style, was);
  }
  compact({ children: objs }, { height: m => m.t === "text" ? textBox(m, style) : undefined, was: m => before.get(m) });
  return { w: Math.max(...objs.map(o => o.x + (o.w ?? (o.cols ? sum(o.cols) : 0)))), h: Math.max(...objs.map(o => o.y + edTall(o, style))) };
}
function edPlaced(fk, ids) {                                // what was placed picked, and brought into view (a finger may have placed it low)
  ED.inside = null;
  ED.lastFk = fk;
  edSelect(ids.map(i => ({ fk, id: i })));
  const nsf = edSurfaceOf({ fk }), bs = nsf && ids.map(i => edBoxOf(nsf, { fk, id: i })).filter(Boolean), nb = bs?.length && edUnion(bs), top = $(".ea-bar")?.getBoundingClientRect().bottom ?? 0;
  if (nb) { const r = nsf.el.getBoundingClientRect(), y0 = r.top + nb.y, y1 = y0 + nb.h;
    if (y1 > innerHeight - 20 || y0 < top + 10) window.scrollBy({ top: y0 - (top + innerHeight) / 2, behavior: smooth() }); }
}
function edResetObj() {
  const ref = edOne(), theirs = ref && edFind(edObjects(ref.fk, ED.orig), ref.id);
  if (!ref) return;
  if (!theirs) return toast(ED.isNew ? "Your question was made new: it has no original to go back to" : "This was added in your copy: the original has nothing to go back to");
  edChange(q => { const t = edFind(edObjects(ref.fk, q), ref.id); for (const k of Object.keys(t)) delete t[k]; Object.assign(t, structuredClone(theirs)); });
}
const edChanged = ref => { const a = edObj(ref), b = ref && edFind(edObjects(ref.fk, ED.orig), ref.id); return !!a && (!b || JSON.stringify(a) !== JSON.stringify(b)); };
function edResetAll() {
  dialog("Reset the whole question?", `<p>Every change in your copy goes, and it is as the bank has it again. Undo brings your changes back.</p>`,
    [["Keep my changes", "", null], ["Reset the question", "danger", () => edGoBackTo("bank")]]);
}
// A text's size as its field shows it: its formula's where it is one, else its own. Set, every size its runs carry is
// scaled with it, so a formula printed bigger than its words keeps its share; a formula's width with it (it holds the
// formula, as one placed is made), a text's lines broken again to its width
const edTextSize = (o, st) => (edKind(o) === "Formula" ? o.paras[0].runs.find(r => "tex" in r) : null)?.size ?? o.size ?? st.size;
function edSetTextSize(t, v, st) {
  const f = v / edTextSize(t, st);
  if (edKind(t) === "Formula") t.w = round2(t.w * f);
  t.size = round2((t.size ?? st.size) * f);
  for (const p of t.paras) for (const r of p.runs) if (r.size) r.size = round2(r.size * f);
  txReflow(t, st);
}
function edSetProp(prop, raw) {
  const ref = edOne(), o = edSelObj();
  if (!o) return;
  const v = parseFloat(String(raw).replace(",", "."));
  const set = fn => edChange(q => fn(edFind(edObjects(ref.fk, q), ref.id)), { merge: `${prop}:${ref.id}` });
  switch (prop) {
    case "x": case "y": case "lf": case "ps": if (Number.isFinite(v)) set(t => { t[prop] = v; }); return;
    case "size": if (Number.isFinite(v) && v > 0) set(t => edSetTextSize(t, v, edStyle(ref.fk))); return;
    case "w": if (Number.isFinite(v) && v > 0) set(t => { t.w = v; if (t.t === "text") txReflow(t, edStyle(ref.fk)); }); return;
    case "rot": return set(t => { if (Number.isFinite(v) && v) t.rot = v; else delete t.rot; });
    case "align": return set(t => { for (const p of t.paras) { if (raw === "l") delete p.align; else p.align = raw; } });
  }
}
function edSetSize(dim, raw) {                              // a picture's or a group's size (a group scales what it holds)
  const ref = edOne(), o = edSelObj(), v = parseFloat(String(raw).replace(",", "."));
  if (!o || !Number.isFinite(v) || v <= 0) return;
  const style = edStyle(ref.fk);
  edChange(q => { const t = edFind(edObjects(ref.fk, q), ref.id), s0 = structuredClone(t), r = t.h / t.w;
    if (t.t === "group") return edScaleBody(t, s0, dim === "w" ? v / s0.w : v / s0.h, style);
    if (dim === "w") { t.w = v; if (ED.lock) t.h = round2(v * r); } else { t.h = v; if (ED.lock) t.w = round2(v / r); } }, { merge: `size:${ref.id}` });
}

// ---------- the panel: what is picked, or the question's details ----------
const edField = (lbl, prop, value, unit = "pt", attrs = "") =>
  `<label class="ed-fld"><span>${lbl}</span><span class="field ed-num"><input inputmode="decimal" data-ed-prop="${prop}" value="${esc(value)}" ${attrs}>${unit ? `<i>${unit}</i>` : ""}</span></label>`;
const edNudgePad = () => `<div class="ed-fld"><span>Move by</span><div class="ed-nudge">
  ${iconbtn("left", "Left", 'data-ed="nudge" data-x="-1" data-y="0"')}${iconbtn("up", "Up", 'data-ed="nudge" data-x="0" data-y="-1"')}${iconbtn("down", "Down", 'data-ed="nudge" data-x="0" data-y="1"')}${iconbtn("right", "Right", 'data-ed="nudge" data-x="1" data-y="0"')}
  <div class="tabs ed-step">${ED_NUDGE.map((v, i) => `<button data-ed="step" data-v="${i}" aria-selected="${ED.step === i}"><span class="lbl">${v} pt</span></button>`).join("")}</div></div></div>`;
function edPath() {                                         // where the picked thing is: its groups, each a way back up
  const one = edOne(), sf = one && edSurfaceOf(one);
  if (!sf) return "";
  const chain = [];
  for (let b = edBoxOf(sf, one); b?.parent;) { b = edBoxes(sf).find(x => x.fk === b.fk && x.id === b.parent); if (b) chain.unshift(b); }
  if (!chain.length) return "";
  return `<nav class="ed-path">${chain.map(b => `<button class="btn ghost sm" data-ed="pickref" data-fk="${b.fk}" data-id="${b.id}">${esc(edKind(b.o))}</button><span>›</span>`).join("")}<b>${esc(edKind(edSelObj()))}</b></nav>`;
}
function edPropsHtml() {
  if (ED.sels.length > 1) {
    const n = ED.sels.length;
    return `<div class="ed-props"><div class="ed-phead"><b>${n} things</b><span class="dim">in ${esc(edFrameName(ED.sels[0].fk))}</span></div>
      <div class="ed-fld"><span>Line them up</span><div class="ed-align">${[["l", "alignl", "Left edges"], ["c", "alignc", "Centres, across"], ["r", "alignr", "Right edges"], ["t", "alignt", "Tops"], ["m", "alignm", "Middles"], ["b", "alignb", "Bottoms"]]
        .map(([v, ic, t]) => iconbtn(ic, t, `data-ed="align" data-v="${v}"`)).join("")}</div></div>${edNudgePad()}
      <div class="ed-pacts">${btn("Group", "group", { sm: true, attrs: `data-ed="group" ${edNoGroup() ? `disabled title="${esc(edNoGroup())}"` : ""}` })}${btn("Duplicate", "dup", { sm: true, attrs: 'data-ed="dup"' })}${btn("Delete", "trash", { sm: true, kind: "danger", attrs: 'data-ed="delete"' })}</div></div>`;
  }
  const o = edSelObj(), ref = edOne();
  if (!o) return "";
  // what it is and says first; where it stands, its size and its spacing under Layout, folded until opened (kept open
  // or folded as last left: ed-layout)
  let body = "", layout = `<div class="ed-grid2">${edField("X", "x", edNum(o.x))}${edField("Y", "y", edNum(o.y))}</div>${edNudgePad()}`;
  if (o.t === "slot") {
    body += `<p class="hint">Filled in when the question goes into a paper; can be moved.</p>`;
  } else if (o.t === "text") {
    const st = edStyle(ref.fk), p0 = o.paras[0] || {};
    body += `<div class="ed-grid2">${edField("Size", "size", edNum(edTextSize(o, st)))}</div>
      <div class="tabs ed-seg ed-alignseg" role="radiogroup" aria-label="Alignment">${ED_ALIGNS.map(([v, ic, l]) => `<button role="radio" data-ed="prop" data-p="align" data-v="${v}" aria-selected="${(p0.align || "l") === v}" title="${l}" aria-label="${l}">${icon(ic)}</button>`).join("")}</div>`;   // (typed in, or its formula opened, by a double click or Enter: no button)
    layout += `<div class="ed-grid2">${edField("Width", "w", edNum(o.w))}${edField("Turned", "rot", edNum(o.rot || 0), "°")}</div>
      <div class="ed-grid2">${edField("Lines", "lf", edNum(o.lf || st.lf), "×")}${edField("Paragraphs", "ps", edNum(o.ps ?? st.ps))}</div>`;
  } else if (o.t === "img") {
    layout += `<div class="ed-grid2">${edField("Width", "imgw", edNum(o.w))}${edField("Height", "imgh", edNum(o.h))}</div>
      <div class="ed-grid2">${edField("Turned", "rot", edNum(o.rot || 0), "°")}</div>
      ${checkbox(`data-ed-check="keep" ${ED.lock ? "checked" : ""}`, "Keep its proportions")}`;
  } else if (o.t === "group") {
    const kids = o.children || [];
    body += `<p class="hint">${o.role === "option" ? `Option ${esc(o.key)}: its letter and what it holds.` : `${plural(kids.length, "thing")} in it.`}</p>`;   // (gone into by a double click, Enter or its menu)
    layout += `<div class="ed-grid2">${edField("Width", "imgw", edNum(o.w))}${edField("Height", "imgh", edNum(o.h))}</div>${o.role === "option" ? "" : `<div class="ed-grid2">${edField("Turned", "rot", edNum(o.rot || 0), "°")}</div>`}`;
    if (o.role === "option" && ED.q.type === "mcq") {
      body += checkbox(`data-ed-check="answer" data-v="${esc(o.key)}" ${ED.q.answer === o.key ? "checked" : ""}`, "The right answer");
      const others = optGroups().map(g => g.key).filter(k => k && k !== o.key);   // (its contents and another's swapped, the letters as printed)
      if (others.length) body += `<div class="ed-fld"><span>Swap what it holds with</span><div class="ed-btnrow">${others.map(k => `<button class="btn sm ed-swap" data-ed="swap" data-v="${esc(k)}">${esc(k)}</button>`).join("")}</div></div>`;
    }
  } else if (o.t === "table") {
    body += tbPanelHtml(o);
  }
  const changed = !ED.isNew && edChanged(ref);
  return `<div class="ed-props">${edPath()}<div class="ed-phead"><b>${esc(edKind(o))}</b><span class="dim">in ${esc(edFrameName(ref.fk))}</span></div>${body}
    <details class="ed-fold" data-ed-fold="layout" ${store.get("ed-layout") ? "open" : ""}><summary>Layout${icon("down", "caret")}</summary><div class="ed-props">${layout}</div></details>
    <div class="ed-pacts">${changed ? btn("Reset to the original", "reset", { sm: true, attrs: 'data-ed="reset"' }) : ""}${o.t !== "slot" ? `${btn("Duplicate", "dup", { sm: true, attrs: 'data-ed="dup"' })}${btn("Delete", "trash", { sm: true, kind: "danger", attrs: 'data-ed="delete"' })}` : ""}</div></div>`;
}
// The panels: the question's line at the right panel's top (its details' window: eddetails.js); under it the details
// of the part worked on (the maintainer's layout, 2026-11-04): the part picked by its name, or the part of what is
// picked, else the part last worked on (ED.lastPart), or, before any, a word on what to do; under those the parts' list
// (edparts.js); and what is picked, its settings in the bars' third row ("props")
const edHasDetails = k => k === "q" ? ptWhole(ED.q) : !!ED.q.parts?.some(p => p.label === k);
function edPanelHtml(kind) {
  if (kind === "parts") return ptSideHtml();
  if (kind === "top") return dtTopHtml();
  if (kind === "props") return ED.showOrig ? "" : ED.spaces.length ? spPropsHtml() : ptCellPicked() ? ptCellPropsHtml() : ED.sels.length ? edPropsHtml() : "";
  if (ED.showOrig) return edViewPanel();
  const cur = ptCur();
  if (cur && edHasDetails(cur)) ED.lastPart = { id: ED.id, course: ED.course, k: cur };
  const k = cur && edHasDetails(cur) ? cur : ED.part || (ED.lastPart?.id === ED.id && ED.lastPart.course === ED.course ? ED.lastPart.k : null);
  if (k && k !== "q" && edHasDetails(k)) return dtPartHtml(k);
  if (k === "q" && ptWhole(ED.q)) return dtWholeHtml();   // (a question of no parts: its own details)
  return `<div class="empty ed-empty"><span class="empty-icon">${icon("select")}</span><p>${ptMcq() ? "Its details are in This question, over this panel." : "Pick a part, on the page or in Parts, for its details."}</p></div>`;
}
document.addEventListener("toggle", ev => { if (ev.target.dataset?.edFold) store.set(`ed-${ev.target.dataset.edFold}`, ev.target.open); }, true);   // (a fold left open or folded)
let edPanelsBusy = false, edPanelsAgain = false;
function edPanels() {                                       // every panel shown, filled again (the focused field kept)
  if (edPanelsBusy) { edPanelsAgain = true; return; }       // (a field's change fired by its own removal: drawn once more after)
  edPanelsBusy = true;
  try {
    const f = document.activeElement?.dataset?.edProp;
    for (const el of $$("[data-ed-panel]")) {               // (a panel whose HTML is the same: left as it is)
      const h = edPanelHtml(el.dataset.edPanel);
      if (el._html !== h || !el.firstChild) { el.innerHTML = h; el._html = h; }
    }
    if (f) { const i = $(`[data-ed-prop="${f}"]`); if (i) { i.focus(); i.select?.(); } }
    dtWindow();                                             // (the question's details' window: eddetails.js)
    dtGivens();
    ptMark();
  } finally { edPanelsBusy = false; }
  if (edPanelsAgain) { edPanelsAgain = false; edPanels(); }
}
function edRefreshChrome() {
  edDraftSoon();                                            // (what is not saved, kept as a draft: edpage.js)
  const [text, kind] = edStatus();
  for (const el of $$("[data-ed-status]")) { el.textContent = text; el.dataset.kind = kind; }
  const n = ED.sels.length, one = edSelObj(), noGroup = edNoGroup();
  const dis = { undo: !ED.undo.length, redo: !ED.redo.length, delete: !n && !ED.spaces.length && !ED.cellSel, group: !!noGroup, ungroup: !(one?.t === "group" && one.role !== "option"), dup: !n && !ED.spaces.length, leave: !edDirty() };   // (Discard changes: only with some)
  for (const [k, v] of Object.entries(dis)) for (const el of $$(`[data-ed="${k}"]:not(.pop-item)`)) el.disabled = v || ED.showOrig;
  for (const el of $$('[data-ed="group"]:not(.pop-item)')) el.title = ED.showOrig ? "" : noGroup;   // (why it is greyed)
  for (const el of $$('[data-ed="orig"]')) el.setAttribute("aria-pressed", String(ED.showOrig));
  for (const el of $$('[data-ed="snap"]')) el.setAttribute("aria-pressed", String(ED.snap));
  for (const el of $$('[data-ed="marking"]')) {              // (shown or hidden; hidden too while a part is placed, said so: the maintainer)
    const shown = !ED.hideMs && !ED.placing;
    el.setAttribute("aria-pressed", String(shown));
    el.disabled = ED.placing || ED.showOrig;
    el.title = ED.placing ? "The marking is hidden while you place a part" : "Show or hide the marking under each part";
    el.querySelector(".icon").outerHTML = icon(shown ? "eye" : "eyeoff");
  }
  for (const el of $$('[data-ed="trimsp"]')) {               // (off: struck through and dimmed, as Marking off: the maintainer)
    el.setAttribute("aria-pressed", String(ED.trimSp));
    el.querySelector(".icon").outerHTML = icon(ED.trimSp ? "spacefold" : "spacefoldoff");
  }
  for (const el of $$("[data-ed-mod]")) el.setAttribute("aria-pressed", String(!!ED.mods[el.dataset.edMod]));
  for (const el of $$("[data-ed-zoom]")) el.textContent = ED.zoom ? `${Math.round(ED.zoom * 100)}%` : `Fit ${Math.round(ED.scale / PRINT * 100)}%`;
  edPageChrome();
}
function edRefresh() {                                      // after a change: the sheets, the panel, the page's state
  const box = $("#ed-canvas");
  if (box) edCanvas(box);
  if (ET) { ET.ce = null; txCeMount(); }                    // (the sheets drawn again: the text's editable copy again)
  edPanels();
  edRefreshChrome();
}
function edZoom(d) {                                        // the toolbar's − and +, and Fit: about the middle of the page in view
  const cur = ED.zoom ?? ED.scale / PRINT;
  const z = d === 0 ? null : d > 0 ? ED_ZOOMS.find(z => z > cur + 0.001) ?? ED_ZOOMS.at(-1) : [...ED_ZOOMS].reverse().find(z => z < cur - 0.001) ?? ED_ZOOMS[0];
  const desk = $(".ed-desk")?.getBoundingClientRect(), top = Math.max(desk?.top ?? 0, $(".ea-bar")?.getBoundingClientRect().bottom ?? 0);
  edZoomTo(z, desk && edZoomAnchor((desk.left + desk.right) / 2, (top + Math.min(desk.bottom, innerHeight)) / 2));
}
// ---------- zoom as the site's pages zoom (zoom.js): Ctrl and the wheel or a trackpad's pinch over the page (Safari's
// gesture events on a Mac), two fingers on a touch screen, the toolbar's − and + (the maintainer, 2026-11-05: "zoom in
// the same as anywhere else"). A gesture stretches the page as it goes (a transform about the point under it), and once
// it stops the page is drawn again at its new size (edZoomTo), the place under that point put back under it ----------
const edZoomRange = z => Math.min(ED_ZOOMS.at(-1), Math.max(ED_ZOOMS[0], z));
function edZoomAnchor(x, y) {                               // a point on the screen as a place on the page: the block it is in
  let best = null;                                          // (or the nearest) and how far across and down it, in its sheet
  $$("#ed-canvas .ed-stack > *").forEach((b, i) => {        // where it is on one (a name over it keeps its size: a share of the
    const r = b.getBoundingClientRect(), d = y < r.top ? r.top - y : y > r.bottom ? y - r.bottom : 0;   //  block's would drift)
    if (!best || d < best.d) best = { i, d, b };
  });
  if (!best) return null;
  const sh = best.b.querySelector(":scope > .ed-sheet"), sr = sh?.getBoundingClientRect(), on = sr && y >= sr.top && y <= sr.bottom;
  const r = on ? sr : best.b.getBoundingClientRect();
  return { i: best.i, sheet: on, fx: (x - r.left) / (r.width || 1), fy: (y - r.top) / (r.height || 1), x, y };
}
function edZoomTo(z, anchor) {                              // z: of the printed size (null: fitted to the pane)
  const stack = $("#ed-canvas .ed-stack");
  if (stack) stack.style.transform = "";
  ED.zoom = z == null ? null : round2(edZoomRange(z));
  edRefresh();
  if (ET) { ET.ce = null; txCeMount(); }                    // (the sheets drawn again: the text's editable copy again)
  const bl = anchor && $$("#ed-canvas .ed-stack > *")[anchor.i], b = anchor?.sheet ? bl?.querySelector(":scope > .ed-sheet") : bl, desk = $(".ed-desk");
  if (!b || !desk) return;
  const r = b.getBoundingClientRect();
  desk.scrollLeft += r.left + anchor.fx * r.width - anchor.x;
  window.scrollBy(0, r.top + anchor.fy * r.height - anchor.y);
}
let edWheel = null;                                         // Ctrl and the wheel going on: {z0, f, anchor, stack, timer}
function edStretch(x, y) {                                  // (a wheel's or Safari's gesture's start: the page about the point)
  const stack = $("#ed-canvas .ed-stack");
  if (!stack) return null;
  const r = stack.getBoundingClientRect();
  stack.style.transformOrigin = `${x - r.left}px ${y - r.top}px`;
  return { z0: ED.scale / PRINT, f: 1, anchor: edZoomAnchor(x, y), stack };
}
const edStretchTo = (g, z) => { g.f = edZoomRange(z) / g.z0; g.stack.style.transform = `scale(${g.f})`; };
document.addEventListener("wheel", ev => {
  if (!ev.ctrlKey || state.page !== "edit" || !ED.q || !ev.target.closest?.(".ed-desk")) return;
  ev.preventDefault();                                      // (not the browser's zoom of the whole page)
  edWheel ||= edStretch(ev.clientX, ev.clientY);
  const w = edWheel;
  if (!w) return;
  edStretchTo(w, w.z0 * w.f * Math.exp(-ev.deltaY * (ev.deltaMode === 1 ? 16 : ev.deltaMode === 2 ? 400 : 1) * 0.0025));   // (zoom.js's step)
  clearTimeout(w.timer);
  w.timer = setTimeout(() => { edWheel = null; edZoomTo(w.z0 * w.f, w.anchor); }, 200);
}, { passive: false });
let edSafari = null;                                        // Safari's pinch on a Mac's trackpad (on a touch screen the pointers do it)
document.addEventListener("gesturestart", ev => {
  if (state.page !== "edit" || !ED.q || !ev.target.closest?.(".ed-desk")) return;
  ev.preventDefault();
  edSafari = edTouches.size ? null : edStretch(ev.clientX, ev.clientY);
});
document.addEventListener("gesturechange", ev => { if (edSafari) { ev.preventDefault(); edStretchTo(edSafari, edSafari.z0 * ev.scale); } });
document.addEventListener("gestureend", () => { const g = edSafari; edSafari = null; if (g && Math.abs(g.f - 1) > 0.01) edZoomTo(g.z0 * g.f, g.anchor); else if (g) g.stack.style.transform = ""; });

// ---------- popovers (anchored to a button, or at a point) ----------
function edPopAt(x, y, content, cls = "", keep = false) {    // keep: not closed by a scroll (the formula editor, as a
  edPopClose();                                             //  touch keyboard opening scrolls the page)
  const layer = document.createElement("div");
  layer.className = `pop-layer ed-poplayer${keep ? " ed-keep" : ""}`;
  layer.innerHTML = `<div class="pop ${cls}" role="dialog">${content}</div>`;
  $("#app").appendChild(layer);
  const pop = layer.firstChild, pw = pop.offsetWidth, ph = pop.offsetHeight;
  pop.style.left = `${Math.max(8, Math.min(innerWidth - pw - 8, x))}px`;
  pop.style.top = `${innerHeight - y >= ph + 12 ? y + 4 : Math.max(8, y - ph - 4)}px`;
  const opened = Date.now();                                // (the second click of the double click that opened it does not close it)
  layer.addEventListener("pointerdown", ev => { if (ev.target === layer && Date.now() - opened > ED_DBL) edPopClose(); });
  layer.addEventListener("contextmenu", ev => { ev.preventDefault(); edPopClose(); });
  return pop;
}
function edPop(anchor, content, cls = "") {                 // (one opened from the bars or the panel kept through a scroll: they do not
  const r = anchor.getBoundingClientRect();                 //  scroll, as a part moved from the parts' list scrolls the page to it meanwhile)
  const pop = edPopAt(0, 0, content, cls, !!anchor.closest?.(".ea-bar, .ea-side")), pw = pop.offsetWidth, ph = pop.offsetHeight;
  const below = innerHeight - r.bottom, above = r.top;
  pop.style.left = `${Math.max(8, Math.min(innerWidth - pw - 8, r.left + r.width / 2 - pw / 2))}px`;
  pop.style.top = `${below >= ph + 12 || below >= above ? Math.min(r.bottom + 6, innerHeight - ph - 8) : Math.max(8, r.top - ph - 6)}px`;
  return pop;
}
function edPopClose() {                                    // (the formula editor's: its session ended, its change kept; another's
  if (FX?.pop.isConnected) return txFxEnd(true);            //  onClose: its own ending, the marks' stepper keeping its change)
  const layer = $(".ed-poplayer");
  layer?.remove();
  layer?.firstChild.onClose?.();
}

// ---------- clicks on the editor's controls ----------
function edAction(t) {
  const d = t.dataset;
  if (t.closest(".ed-poplayer") && !["step"].includes(d.ed)) edPopClose();
  switch (d.ed) {
    case "undo": return edUndo();
    case "redo": return edRedo();
    case "save": return edSave();
    case "add": return edAdd(d.v);
    case "rename": return edRename();
    case "spkind": return spKind(d.v);
    case "spstep": return spStep(Number(d.d));
    case "spdel": return spDelete();
    case "cellmove": return ptMoveCell(Number(d.dr), Number(d.dc));
    case "celltype": return ptTypeInCell();
    case "disarm": return edArm(null);
    case "delete": return edDelete();
    case "cut": return edCut() && edClipOut();
    case "copy": return edCopy() && edClipOut();
    case "paste": return edPasteMenu();
    case "dup": return edDuplicate();
    case "group": return edGroup();
    case "ungroup": return edUngroup();
    case "align": return edAlign(d.v);
    case "nudge": return edNudge(+d.x, +d.y, ED_NUDGE[ED.step]);
    case "step": ED.step = +d.v; return edPanels();
    case "reset": return edResetObj();
    case "resetall": return edResetAll();
    case "versions": return edPop(t, edVersionsHtml(), "ed-vpop");
    case "more": return edPop(t, edMoreHtml(), "dt-popw");
    case "marking": ED.hideMs = !ED.hideMs; store.set("ed-hidems", ED.hideMs); return edRefresh();
    case "trimsp": ED.trimSp = !ED.trimSp; ED.spOpen = []; store.set("ed-trimsp", ED.trimSp); return edRefresh();   // (each shown whole trimmed again)
    case "spunfold": ED.spOpen = [...ED.spOpen, t.closest(".ed-sheet")._sp.key]; return edRefresh();   // (a trimmed one's fold: shown whole, edspace.js)
    case "spfold": { const k = t.closest(".ed-sheet")._sp.key; ED.spOpen = ED.spOpen.filter(x => x !== k); return edRefresh(); }   // (its name on one shown whole: trimmed again)
    case "vshow": return edShowVersion(d.v);
    case "vback": return edGoBackTo(d.v);
    case "orig": return edShowOrig(!ED.showOrig);
    case "zoom": return edZoom(+d.d);
    case "snap": ED.snap = !ED.snap; store.set("ed-snap", ED.snap); return edRefreshChrome();
    case "mod": ED.mods[d.v] = !ED.mods[d.v]; return edRefreshChrome();
    case "enter": { const one = edOne(), sf = one && edSurfaceOf(one), b = sf && edBoxOf(sf, one); if (b) edEnter(b, null); return; }
    case "swap": return optSwap(d.v);
    case "pickref": { const ref = { fk: d.fk, id: d.id }, sf = edSurfaceOf(ref), b = sf && edBoxOf(sf, ref);
      ED.inside = b?.parent ? { fk: d.fk, id: b.parent } : null; return edSelect(ref, { keepInside: true }); }
    case "answer": return edChange(q => { q.answer = d.v; });
    case "prop": return edSetProp(d.p, d.v);
    case "leave": return edLeave();
    case "back": return edBack();
    case "drawer": return edDrawer(d.v && ED.drawer !== d.v ? d.v : null);
  }
}
document.addEventListener("click", ev => { const t = ev.target.closest("[data-ed]"); if (t && !t.disabled) { ev.preventDefault(); edAction(t); } });
document.addEventListener("change", ev => {
  const t = ev.target;
  if (t.dataset.edProp) { const p = t.dataset.edProp; return p === "imgw" ? edSetSize("w", t.value) : p === "imgh" ? edSetSize("h", t.value) : edSetProp(p, t.value); }
  if (t.dataset.edCheck === "keep") { ED.lock = t.checked; return; }
  if (t.dataset.edCheck === "answer") return edChange(q => { if (t.checked) q.answer = t.dataset.v; });
});
document.addEventListener("keydown", ev => { if (ev.key === "Enter" && ev.target.dataset?.edProp) { ev.target.dispatchEvent(new Event("change", { bubbles: true })); ev.target.select(); } }, true);
document.addEventListener("keydown", edKey, true);
document.addEventListener("pointerdown", ev => { if (ev.target.closest?.("#ed-canvas")) edPointerDown(ev); });
document.addEventListener("pointermove", edPointerMove);
document.addEventListener("pointermove", ev => { if (ev.pointerType === "mouse") ED.pointer = { x: ev.clientX, y: ev.clientY }; });
// Copy, Cut and Paste by the browser's events (its keys, its Edit menu), so the system's clipboard goes both ways; not
// in a field, the text typed in (its own: edtext.js), the formula editor or a window
const edClipHere = ev => state.page === "edit" && !!ED.q && !ET && !FX && !$("#layer .scrim-layer, #layer .dt-win") && !ev.target.closest?.("input, select, textarea, [contenteditable], .ed-poplayer");
for (const cut of [false, true]) document.addEventListener(cut ? "cut" : "copy", ev => {
  if (!edClipHere(ev) || ED.showOrig || !(cut ? edCut() : edCopy())) return;
  ev.preventDefault();
  edClipOut(ev.clipboardData);
});
document.addEventListener("paste", ev => { if (edClipHere(ev)) { ev.preventDefault(); edPasteFrom(ev.clipboardData); } });
document.addEventListener("pointermove", edEdgeWatch);
addEventListener("scroll", edEdgeScrolled, { passive: true, capture: true });
document.addEventListener("pointerup", edPointerUp);
document.addEventListener("pointercancel", ev => {          // (the browser took the touch to scroll: nothing moves)
  edTouches.delete(ev.pointerId);
  if (edPinch && edTouches.size < 1) edPinchEnd();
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
document.addEventListener("touchmove", ev => { if (edPress?.band || edPress?.drag || edPinch) ev.preventDefault(); }, { passive: false });
