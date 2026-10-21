// The editor's design prototype, round 7 (not part of the site: design/editor/build.py). Three things the user asked to
// be rethought, each a choice of three concepts in the prototype's bar, any with any:
//   Parts   how parts are added and rearranged: an outline at the left, on the page, or a view of their own
//   Details where the question's and the parts' details go (the right panel now shows only what is picked): as what
//           is picked (a part's name, the question's name), a view of their own, or a panel at the left
//   Bar     the bars over the page: one bar, two rows with named groups, or a slim bar with the tools at the foot
// Everything else is the editor as it is on the site; "Current editor" in the bar shows it as it is.

// ---------- the prototype's bar ----------
const P7_ABOUT = `<p>Three parts of the editor, each with three concepts to choose from in the bar above (any with any). Each works on the real editor: picking, typing, tables and formulas are as on the site.</p>
<p><b>Parts</b> (adding and rearranging them). Every concept uses the same rules: labels are lettered again from each part's place, its text moves to its level's indent, its label to its level's place, and its marking row's labels to their cells; a part that gets its first sub-part becomes a lead-in, its text, marks and marking going to the new (i).</p>
<ul><li><b>Outline</b>: the parts listed at the left, as a tree. Drag a row up or down; how far left or right you drag decides its level. Its ⋯ (or the keys: Alt+↑ ↓ to move, Tab and Shift+Tab to change level) does the rest. Add a part or a sub-part under the list.</li>
<li><b>On the page</b>: each part's name over it. Click it to pick the part: a bar beside it moves it up, down, in or out a level, duplicates or deletes it, each saying what it will become. Between parts, + adds one there, naming the label it will have. The name's grip drags it.</li>
<li><b>Parts view</b>: a view of their own (Parts, in the bar): each part a card with its picture, dragged into a new order or level, or moved with its buttons; + between cards adds one. Back to the question to edit their content.</li></ul>
<p><b>Details</b> (the right panel shows only what you picked).</p>
<ul><li><b>As what is picked</b>: click a part's name (on the page or in the outline) and the right panel shows that part's details; click the question's name in the bar for the question's own (summary, answer).</li>
<li><b>Details view</b>: a view of their own (Details, in the bar): the question's details, then every part's in one table.</li>
<li><b>Left panel</b>: a panel at the left with the question's details and those of the part you are working on (the part of what you picked).</li></ul>
<p><b>Bar</b>.</p>
<ul><li><b>One bar</b>: back, the question and its state; adding (Text, Formula, Picture, Table, Part); undo and redo; View (zoom, snap, the original); Versions; Save. While you type, the text's tools float just over the text.</li>
<li><b>Two rows</b>: the question's row (back, name, state, Show original, Versions, Cancel, Save), then the tools in named groups (Add, Edit, Arrange, View); while you type, the second row holds the text's tools, saying what you are typing in.</li>
<li><b>Tools at the foot</b>: a slim bar (back, name, state, Versions, Save), and the tools in a bar floating at the foot of the page, as the paper builder's are; while you type, the text's tools take its place.</li></ul>`;
const P7 = Object.assign({ on: true, parts: "outline", details: "picked", bar: "one", show: true }, store.get("ed-proto7", {}),
  { part: null, view: "edit", drag: null, partBar: null });
const P7_QS = [["higher-physics", "modern_2026_p2_q1", "2026 P2 Q1", "three levels of parts"], ["higher-physics", "modern_2026_p2_q6", "2026 P2 Q6", "parts, figures, a table"],
               ["higher-physics", "old_higher_2009_p1_q22", "Old 2009 Q22", "an old paper and scheme"], ["higher-physics", "modern_2026_p1_q1", "2026 P1 Q1", "multiple choice"]];
const P7_SAVE = () => store.set("ed-proto7", { on: P7.on, parts: P7.parts, details: P7.details, bar: P7.bar, show: P7.show });
function p7Bar() {
  let bar = $("#proto");
  if (!bar) { bar = document.createElement("header"); bar.id = "proto"; document.body.prepend(bar); }
  document.documentElement.style.setProperty("--proto-h", P7.show ? "44px" : "0px");
  if (!P7.show) { bar.className = "proto hidden"; bar.innerHTML = `<button class="proto-show" data-proto="show" title="Show the prototype's bar">${icon("down")}Prototype</button>`; return; }
  bar.className = "proto";
  const seg = (key, items) => `<span class="proto-seg">${items.map(([v, l]) => `<button data-proto="${key}" data-v="${v}" aria-pressed="${P7.on && P7[key] === v}" ${P7.on ? "" : "disabled"}>${l}</button>`).join("")}</span>`;
  bar.innerHTML = `<span class="proto-title">Editor · round 7</span>
    <span class="proto-lbl">Parts</span>${seg("parts", [["outline", "Outline"], ["page", "On the page"], ["view", "Parts view"]])}
    <span class="proto-lbl">Details</span>${seg("details", [["picked", "As what is picked"], ["view", "Details view"], ["left", "Left panel"]])}
    <span class="proto-lbl">Bar</span>${seg("bar", [["one", "One bar"], ["two", "Two rows"], ["foot", "Tools at the foot"]])}
    <span class="proto-lbl">Open</span><span class="proto-seg">${P7_QS.map(([c, id, l, t]) => `<button data-proto="open" data-c="${c}" data-v="${id}" title="${esc(`${l}: ${t}`)}">${esc(l)}</button>`).join("")}</span>
    <span class="proto-gap"></span><button data-proto="on" aria-pressed="${!P7.on}" title="The editor as it is on the site, to compare">Current editor</button>
    <button data-proto="about" title="What this round shows">${icon("help")}About</button><button data-proto="show" title="Hide this bar">${icon("up")}</button>`;
}
document.addEventListener("click", ev => {
  const t = ev.target.closest("[data-proto]");
  if (!t) return;
  ev.preventDefault();
  const d = t.dataset;
  if (["parts", "details", "bar"].includes(d.proto)) { P7[d.proto] = d.v; P7.view = "edit"; P7.partBar = null; }
  else if (d.proto === "on") { P7.on = !P7.on; P7.view = "edit"; }
  else if (d.proto === "show") { P7.show = !P7.show; P7_SAVE(); return p7Bar(); }
  else if (d.proto === "about") return dialog("The editor · round 7", P7_ABOUT);
  else if (d.proto === "open") {
    if (d.c !== C.id) { location.href = addressOf("edit", d.v, d.c); return; }
    P7.part = null; P7.view = "edit";
    return editQuestion(d.v);
  }
  P7_SAVE(); p7Bar();
  if (state.page === "edit" && ED.q) { if (ET) txEnd({ quiet: true }); render(); }
});
document.addEventListener("DOMContentLoaded", p7Bar);

// ---------- the parts' rules (every concept's): the tree changed, then every label, indent and marking label put right
// A part is a node {p, kids} of the tree (p: its part object, which carries its marks, details and what it depends
// on). The pieces and marking rows go with the part object they were made for (by its label before the change), so a
// part keeps its content wherever it goes. A marked part that gets its first sub-part is split: its part object (its
// text, marks, marking and details) becomes the new first sub-part, and a new lead-in with no text of its own takes
// its place, its label printed on that sub-part's first line, "(b) (i) …", as the papers print it.
const P7_MAX = 2;                                            // the deepest level: (a), (i), (A)
const p7Depth = k => k.split(".").length - 1;
const p7Up = k => k.includes(".") ? k.slice(0, k.lastIndexOf(".")) : null;
function p7Tree(q) {
  const nodes = new Map((q.parts || []).map(p => [p.label, { p, kids: [] }])), roots = [];
  for (const p of q.parts || []) (p.parent && nodes.has(p.parent) ? nodes.get(p.parent).kids : roots).push(nodes.get(p.label));
  return roots;
}
function p7Find(list, key, parent = null) {
  for (const n of list) {
    if (n.p.label === key) return { n, list, parent };
    const f = p7Find(n.kids, key, n);
    if (f) return f;
  }
  return null;
}
const p7Height = n => n.kids.length ? 1 + Math.max(...n.kids.map(p7Height)) : 0;   // (levels under it)
function p7Labels(roots) {                                   // part object -> the label its place gives it
  const out = new Map();
  const walk = (list, up, d) => list.forEach((n, k) => { const l = up ? `${up}.${partName(d, k)}` : partName(0, k); out.set(n.p, l); walk(n.kids, l, d + 1); });
  walk(roots, null, 0);
  return out;
}

// The question's own indents, learnt from its pieces (the house grid where it has none at a level): per level, its
// text's left edge and its label's (the top level's label set from its left, the deeper ones right-aligned, as the
// papers set (i), (ii), (iii)); and where each level's label prints in the marking rows (its cell and place).
function p7Grid(q) {
  const st = q.style || {}, lw = l => CORE.layout.width([{ s: `(${l.split(".").pop()})`, ...(st.label?.b ? { b: 1 } : {}) }], st);
  const T = [[], [], []], L = [[], [], []], R = [[], [], []];
  for (const [k, pc] of Object.entries(q.pieces || {})) {
    if (k === "stem") continue;
    for (const o of pc.objects) {
      if (o.t !== "slot" || o.k !== "label" || !o.part) continue;
      const d = p7Depth(o.part);
      if (d > P7_MAX) continue;
      L[d].push(o.x); R[d].push(o.x + lw(o.part));
      if (o.part === k) { const t = pc.objects.filter(x => x.t === "text" && x.x > o.x).sort((a, b) => a.x - b.x)[0]; if (t) T[d].push(t.x); }
    }
  }
  const med = a => a.length ? [...a].sort((x, y) => x - y)[a.length >> 1] : null;
  const t = T.map(med), l = L.map(med), r = R.map(med), step = [0, 30, 51];   // (the house grid: text at 50, 79, 101)
  const base = t[0] ?? (t[1] != null ? t[1] - 30 : t[2] != null ? t[2] - 51 : 48.6);
  for (let d = 0; d <= P7_MAX; d++) { t[d] ??= base + step[d]; r[d] ??= t[d] - 11.3; }
  l[0] ??= t[0] - 22.7;
  const ms = [null, null, null], top = new Map();            // per level: {c (its cell's column, or null outside a table), x, y};
  let num = null, line = (q.ms_style?.size || 11) * (q.ms_style?.lf || 1.16);   // a column's top: where its first label prints
  for (const row of Object.values(q.ms || {})) {
    const seen = (o, c) => {
      if (o.t !== "slot") return;
      if (o.k === "num" && !num) num = { c, x: o.x, y: o.y };
      if (o.k !== "label" || !o.part) return;
      const d = p7Depth(o.part);
      if (d <= P7_MAX && !ms[d]) ms[d] = { c, x: o.x };
      const ys = top.get(c) || []; ys.push(Math.round(o.y * 10) / 10); top.set(c, ys);
    };
    for (const o of row.objects || []) {
      seen(o, null);
      if (o.t === "table") for (const cell of o.cells) for (const ch of cell.children || []) seen(ch, cell.c);
    }
  }
  for (let d = 1; d <= P7_MAX; d++) ms[d] ??= ms[d - 1] && { ...ms[d - 1] };
  const mode = ys => { const n = new Map(); for (const y of ys) n.set(y, (n.get(y) || 0) + 1); return [...n].sort((a, b) => b[1] - a[1] || a[0] - b[0])[0][0]; };
  for (const at of ms) if (at) at.y = top.has(at.c) ? Math.min(...(top.get(at.c)).filter(y => y >= mode(top.get(at.c)) - 0.5)) : 4;
  return { t, l, r, lw, ms, num, line };
}
const p7LabelX = (g, key) => p7Depth(key) === 0 ? g.l[0] : g.r[p7Depth(key)] - g.lw(key);

// A new part's piece: its label (placed by p7Apply), a text to type in at its level's indent, its marks; and its
// marking row: an empty row of the grid the scheme's other rows are ruled in (its label and marks placed by p7Apply)
function p7NewPiece(q, next, w) {
  return { w, h: 13.29, objects: [{ id: next(), t: "text", x: 0, y: 0, w: 300, paras: [{ runs: [] }] }, { id: next(), t: "slot", k: "marks", part: "+", x: w, y: 0 }], _fresh: true };
}
function p7NewRow(q, next) {
  const rp = Object.values(q.ms || {}).find(m => m.objects?.some(o => o.t === "table"));
  const t = rp?.objects.find(o => o.t === "table"), h = 40;
  if (!t) { const w = Object.values(q.ms || {})[0]?.w ?? 510; return { w, h, marks: "", objects: [{ id: next(), t: "text", x: 6, y: 4, w: w - 12, paras: [{ runs: [] }] }] }; }
  const mk = t.cells.find(c => (c.children || []).some(o => o.t === "slot" && o.k === "marks")), ms = mk?.children.find(o => o.t === "slot" && o.k === "marks");
  const cells = t.cols.map((_, c) => ({ r: 0, c, children: mk && c === mk.c ? [{ id: next(), t: "slot", k: "marks", part: "+", x: ms.x, y: Math.min(ms.y, 4) }] : [] }));
  return { w: rp.w, h, marks: "", objects: [{ id: next(), t: "table", x: t.x, y: 0, w: t.cols.reduce((a, b) => a + b, 0), cols: [...t.cols], rows: [h], cells }] };
}
function p7Fresh(q) {                                        // a new part object, with its piece and marking row to come
  let n = edMaxId(q);
  const next = () => `o${++n}`, w = Math.max(...Object.entries(q.pieces).filter(([k]) => k !== "stem").map(([, p]) => p.w), q.pieces.stem?.w || 0) || 457.9;
  const p = { label: "+", marks: 1, space: 150, meta: {} };
  p._piece = p7NewPiece(q, next, w); p._ms = p7NewRow(q, next);
  p._next = next;
  return p;
}

// The tree written back into the question: every part lettered from its place; pieces and marking rows renamed with
// their part objects; a part that changed level moved to its level's indent (its text and drawings, its marks left at
// the column's edge); every part label placed again: a part's on its piece's first line, and a lead-in's with no piece
// on the first line of the first piece under it, in its level's place; in the marking rows the same, each label in
// its level's cell (two in one cell set one under the other), the question's number in the first row
function p7Apply(q, roots) {
  const g = p7Grid(q), was = new Map((q.parts || []).map(p => [p, p.label])), now = p7Labels(roots);
  const map = new Map([...was].filter(([p]) => now.has(p)).map(([p, l]) => [l, now.get(p)]));   // old label -> new
  for (const p of now.keys()) if (!was.has(p) && p.label?.startsWith("+")) map.set(p.label, now.get(p));   // (a copy's own)
  const back = new Map([...map].map(([o, n]) => [n, o]));    // (new label -> old: a label printed as before keeps its place)
  const printed = new Map();                                 // frame -> {old label: [slot, cell column]}
  const note = (frame, list, c = null) => { for (const o of list || []) {
    if (o.t === "slot" && (o.k === "label" || o.k === "num")) { const m = printed.get(frame) || new Map(); m.set(o.k === "num" ? "#" : o.part, [o, c]); printed.set(frame, m); }
    if (o.t === "table") for (const cell of o.cells) note(frame, cell.children, cell.c); else note(frame, o.children, c);
  } };
  for (const f of [...Object.values(q.pieces || {}), ...Object.values(q.ms || {})]) note(f, f.objects);
  const asBefore = (frame, l) => {                           // the slot that printed this label here before, if its text and level are the same
    if (l == null) return null;
    const o = back.get(l), m = printed.get(frame);
    return o && m?.has(o) && o.split(".").pop() === l.split(".").pop() && p7Depth(o) === p7Depth(l) ? m.get(o) : null;
  };
  const flat = [];
  const walk = (list, up) => list.forEach(n => { flat.push([n, up]); walk(n.kids, n); });
  walk(roots, null);
  const pieces = q.pieces.stem ? { stem: q.pieces.stem } : {}, ms = q.ms?.q ? { q: q.ms.q } : {};
  for (const [n] of flat) {
    const p = n.p, old = was.get(p), lbl = now.get(p), d = p7Depth(lbl);
    let pc = p._piece || (old != null ? q.pieces[old] : null), row = p._ms || (old != null ? q.ms?.[old] : null);
    if (pc && old != null && !p._piece && p7Depth(old) !== d) {   // (a part moved to another level: to its indent)
      const dx = g.t[d] - g.t[p7Depth(old)];
      pc.objects = pc.objects.map(o => o.t === "slot" && o.k === "marks" ? o : { ...o, x: Math.round((o.x + dx) * 100) / 100, ...(o.t === "text" ? { w: Math.max(60, Math.round((o.w - dx) * 100) / 100) } : {}) });
    }
    if (pc?._fresh) { const tx = pc.objects.find(o => o.t === "text"); tx.x = g.t[d]; tx.w = Math.round((pc.w - g.t[d] - 30) * 100) / 100; delete pc._fresh; }
    if (pc) pieces[lbl] = pc;
    if (row) ms[lbl] = row;
    p.label = lbl;
    if (n.kids.length) p.marks = null;
    const up = flat.find(([m]) => m === n)[1];
    if (up) p.parent = now.get(up.p); else delete p.parent;
    for (const f of ["_piece", "_ms", "_next"]) delete p[f];
  }
  q.parts = flat.map(([n]) => n.p);
  for (const p of q.parts) if (p.depends_on) {
    p.depends_on = p.depends_on.map(l => map.get(l)).filter(l => l && l !== p.label);
    if (!p.depends_on.length) { delete p.depends_on; delete p.given; }
  }
  const retarget = list => { for (const o of list || []) {     // (every slot's part, by the label it had)
    if (o.t === "slot" && o.part) o.part = o.part === "+" ? null : map.get(o.part) ?? null;
    retarget(edKids(o));
  } };
  for (const [k, pc] of Object.entries(pieces)) { retarget(pc.objects); for (const o of pc.objects) if (o.t === "slot" && o.k === "marks" && o.part == null) o.part = k; }
  for (const [k, row] of Object.entries(ms)) { retarget(row.objects); const own = list => { for (const o of list) { if (o.t === "slot" && o.k === "marks" && o.part == null) o.part = k; own(edKids(o) || []); } }; own(row.objects); }
  q.pieces = pieces; q.ms = ms;
  const order = q.parts.map(p => p.label), lead = new Set(q.parts.filter(p => order.some(l => l.startsWith(`${p.label}.`))).map(p => p.label));
  // the labels each piece prints: its own, and those of the lead-ins with no piece of their own it is the first under
  const prints = (has, k) => {
    const out = [];
    for (let a = p7Up(k); a && !has[a] && order.find(l => l.startsWith(`${a}.`) && has[l]) === k; a = p7Up(a)) out.unshift(a);
    if (has[k]) out.push(k);
    return out;
  };
  for (const [k, pc] of Object.entries(pieces)) {
    if (k === "stem") continue;
    pc.objects = pc.objects.filter(o => !(o.t === "slot" && o.k === "label"));
    pc.objects.unshift(...prints(pieces, k).map(l => { const was = asBefore(pc, l)?.[0];
      return { id: `${k}-l-${l}`, t: "slot", k: "label", part: l, x: was ? was.x : Math.round(p7LabelX(g, l) * 100) / 100, y: was ? was.y : 0 }; }));
    if (!lead.has(k) && !pc.objects.some(o => o.t === "slot" && o.k === "marks")) pc.objects.push({ id: `${k}-m`, t: "slot", k: "marks", part: k, x: pc.w, y: 0 });
    if (lead.has(k)) pc.objects = pc.objects.filter(o => !(o.t === "slot" && o.k === "marks"));
  }
  let first = !(ms.q?.objects || []).some(function has(o) { return o.t === "slot" && o.k === "num" || (edKids(o) || []).some(has); });
  for (const k of CORE.scheme.schemeRows(q)) {
    if (k === "q") continue;                                 // (a row for the whole question: as it is)
    const row = ms[k];
    const strip = list => list.filter(o => !(o.t === "slot" && (o.k === "label" || o.k === "num"))).map(o => o.t === "table" ? { ...o, cells: o.cells.map(c => ({ ...c, children: strip(c.children || []) })) } : o);
    row.objects = strip(row.objects);
    const tbl = row.objects.find(o => o.t === "table");
    const put = (slot, at0) => {
      const was = asBefore(row, slot.k === "num" ? null : slot.part) || (slot.k === "num" && printed.get(row)?.get("#")) || null;
      const at = was ? { c: was[1], x: was[0].x, y: was[0].y, kept: true } : at0;
      if (at.c != null && tbl) {
        let cell = tbl.cells.find(c => c.r === 0 && c.c === at.c);
        if (!cell) tbl.cells.push(cell = { r: 0, c: at.c, children: [] });
        const under = at.kept ? 0 : (cell.children || []).filter(o => o.t === "slot" && (o.k === "label" || o.k === "num") && Math.abs(o.x - at.x) < 12).length;
        (cell.children ||= []).push({ ...slot, x: at.x, y: Math.round((at.y + under * g.line) * 100) / 100 });
      } else row.objects.push({ ...slot, x: at.x, y: at.y });
    };
    if (first && g.num) put({ id: `${k}-n`, t: "slot", k: "num" }, g.num);
    for (const l of prints(ms, k)) { const at = g.ms[Math.min(p7Depth(l), P7_MAX)]; if (at) put({ id: `${k}-ml-${l}`, t: "slot", k: "label", part: l }, at); }
    first = false;
  }
  let n = edMaxId(q);                                        // (the slots made here take ids of the question's kind)
  const ids = list => { for (const o of list || []) { if (/-(l|m|n|ml)-?/.test(o.id) && !/^o\d+$/.test(o.id)) o.id = `o${++n}`; ids(edKids(o)); } };
  for (const pc of Object.values(pieces)) ids(pc.objects);
  for (const row of Object.values(ms)) ids(row.objects);
  dtDerive(q);
  return map;
}

// The changes the concepts make, each one undo step; each returns the label the part it is about has now
function p7Op(fn, { say = null, pick = true } = {}) {
  if (ET) txEnd({ quiet: true });
  ED.sels = []; ED.inside = null; ED.tbSel = null;
  let res = null, refused = null;
  edChange(q => {
    const roots = p7Tree(q), r = fn(q, roots);
    if (typeof r === "string") { refused = r; return; }
    const target = r?.p, map = p7Apply(q, roots);
    res = target ? target.label : null;
    void map;
  });
  if (refused) return toast(refused);
  if (pick && res) { P7.part = res; p7Show(res); }
  if (say && res) toast(say(res), () => edUndo());
  edPanels(); edRefreshChrome();
  return res;
}
const p7Under = (roots, key) => key ? p7Find(roots, key) : null;
function p7Split(q, n) {                                     // a marked part getting its first sub-part: it becomes its (i)
  const lead = { p: { label: "+lead", marks: null, meta: {} }, kids: [{ p: n.p, kids: [] }] };
  return lead;
}
const P7_OPS = {
  addEnd: () => (q, roots) => { const p = p7Fresh(q), n = { p, kids: [] }; roots.push(n); return n; },
  addAfter: key => (q, roots) => { const at = p7Find(roots, key), p = p7Fresh(q), n = { p, kids: [] }; at.list.splice(at.list.indexOf(at.n) + 1, 0, n); return n; },
  addBefore: key => (q, roots) => { const at = p7Find(roots, key), p = p7Fresh(q), n = { p, kids: [] }; at.list.splice(at.list.indexOf(at.n), 0, n); return n; },
  addSub: key => (q, roots) => {
    const at = p7Find(roots, key);
    if (p7Depth(key) >= P7_MAX) return "Three levels at most: (a), (i), (A)";
    const p = p7Fresh(q), n = { p, kids: [] };
    if (at.n.kids.length) { at.n.kids.push(n); return n; }
    const lead = p7Split(q, at.n);
    at.list.splice(at.list.indexOf(at.n), 1, lead);
    lead.kids.push(n);
    return n;
  },
  indent: key => (q, roots) => {                             // in a level: a sub-part of the part before it
    const at = p7Find(roots, key), i = at.list.indexOf(at.n);
    if (i === 0) return "It needs a part before it to go under";
    if (p7Depth(key) + 1 + p7Height(at.n) > P7_MAX) return "Three levels at most: (a), (i), (A)";
    const prev = at.list[i - 1];
    at.list.splice(i, 1);
    if (prev.kids.length) { prev.kids.push(at.n); return at.n; }
    const lead = p7Split(q, prev);
    at.list.splice(at.list.indexOf(prev), 1, lead);
    lead.kids.push(at.n);
    return at.n;
  },
  outdent: key => (q, roots) => {                            // out a level: after the part it was under (those after it stay there)
    const at = p7Find(roots, key);
    if (!at.parent) return "It is a part of its own already";
    const up = p7Find(roots, at.parent.p.label);
    at.list.splice(at.list.indexOf(at.n), 1);
    up.list.splice(up.list.indexOf(up.n) + 1, 0, at.n);
    if (!up.n.kids.length && !q.pieces[up.n.p.label]) up.list.splice(up.list.indexOf(up.n), 1);   // (a lead-in left with nothing: gone)
    return at.n;
  },
  move: (key, d) => (q, roots) => {                          // up or down among its own level
    const at = p7Find(roots, key), i = at.list.indexOf(at.n);
    if (i + d < 0 || i + d >= at.list.length) return d < 0 ? "It is the first at its level" : "It is the last at its level";
    [at.list[i], at.list[i + d]] = [at.list[i + d], at.list[i]];
    return at.n;
  },
  moveTo: (key, parentKey, beforeKey) => (q, roots) => {   // (a drag: under a part or at the top level, before a part or last)
    const at = p7Find(roots, key), from = at.parent;
    if (parentKey && (parentKey === key || parentKey.startsWith(`${key}.`))) return "A part cannot go inside itself";
    if ((parentKey ? p7Depth(parentKey) + 1 : 0) + p7Height(at.n) > P7_MAX) return "Three levels at most: (a), (i), (A)";
    const before = beforeKey && beforeKey !== key ? p7Find(roots, beforeKey)?.n : null;
    at.list.splice(at.list.indexOf(at.n), 1);
    let list = roots;
    if (parentKey) {
      const into = p7Find(roots, parentKey);
      if (into.n.kids.length) list = into.n.kids;
      else { const lead = p7Split(q, into.n); into.list.splice(into.list.indexOf(into.n), 1, lead); list = lead.kids; }   // (into a marked part: it is split)
    }
    const j = before ? list.indexOf(before) : -1;
    list.splice(j < 0 ? list.length : j, 0, at.n);
    if (from && !from.kids.length && !q.pieces[from.p.label]) { const up = p7Find(roots, from.p.label); if (up) up.list.splice(up.list.indexOf(up.n), 1); }   // (a lead-in left with nothing: gone)
    return at.n;
  },
  remove: key => (q, roots) => {
    const at = p7Find(roots, key);
    const leaves = [];
    const walk = list => list.forEach(n => n.kids.length ? walk(n.kids) : leaves.push(n));
    walk(roots);
    if (leaves.every(n => n === at.n || p7Find(at.n.kids, n.p.label))) return "A written question keeps one part at least";
    const i = at.list.indexOf(at.n);
    at.list.splice(i, 1);
    let gone = false;
    if (at.parent && !at.parent.kids.length && !q.pieces[at.parent.p.label]) { const up = p7Find(roots, at.parent.p.label); if (up) { up.list.splice(up.list.indexOf(up.n), 1); gone = true; } }
    return at.list[Math.min(i, at.list.length - 1)] || (!gone && at.parent) || roots[0];
  },
  duplicate: key => (q, roots) => {                          // a copy after it, its sub-parts too
    const at = p7Find(roots, key);
    let n = edMaxId(q);
    const next = () => `o${++n}`;
    const copy = node => {
      const p = JSON.parse(JSON.stringify(node.p)), old = node.p.label;
      const mine = list => { for (const o of list || []) { if (o.t === "slot" && o.part === old) o.part = `+${old}`; mine(edKids(o)); } };
      if (q.pieces[old]) { p._piece = JSON.parse(JSON.stringify(q.pieces[old])); edReIdAll(p._piece.objects, next); mine(p._piece.objects); }
      if (q.ms?.[old]) { p._ms = JSON.parse(JSON.stringify(q.ms[old])); edReIdAll(p._ms.objects, next); mine(p._ms.objects); }
      p.label = `+${old}`;
      return { p, kids: node.kids.map(copy) };
    };
    const c = copy(at.n);
    at.list.splice(at.list.indexOf(at.n) + 1, 0, c);
    return c;
  },
};
function edReIdAll(list, next) { for (const o of list || []) { o.id = next(); edReIdAll(edKids(o), next); } }
function p7Show(key) {                                       // a part's sheets brought into view
  $(`.ed-block[data-key="${key}"]`)?.scrollIntoView({ block: "nearest", behavior: smooth() });
}
// what a change would make of a part (its label after it): for the buttons that say so
function p7Would(op) {
  const q = JSON.parse(edSnap()), roots = p7Tree(q), r = op(q, roots);
  if (typeof r === "string" || !r) return null;
  return p7Labels(roots).get(r.p) ?? null;
}

// ---------- the page as the concepts draw it (the site's own while "Current editor" is on) ----------
const P7_ORIG = { edPageHtml, edCanvas, edPanelHtml, edSideTab, edSelect, edPageChrome };
const P7_ADDS = [["text", "Text"], ["maths", "Formula"], ["picture", "Picture"], ["table", "Table"]];
const p7Mcq = () => ED.q?.type === "mcq";
const p7Parts = () => (ED.q?.parts || []).map(p => p.label);
const p7Lead = k => p7Parts().some(l => l.startsWith(`${k}.`));
function p7PartOfFk(fk) { const [kind, key] = edSplit(fk || ""); return key === "q" || key === "stem" ? (kind === "ms" && key !== "q" ? key : "q") : key || null; }
const p7Cur = () => P7.part || (ED.sels[0] ? p7PartOfFk(ED.sels[0].fk) : null);
function p7Views() {
  const v = [["edit", "Question"]];
  if (P7.parts === "view") v.push(["parts", "Parts"]);
  if (P7.details === "view") v.push(["details", "Details"]);
  return v;
}
const p7Btn = (ic, l, attrs, cls = "ghost") => `<button class="btn ${cls}" ${attrs} title="${esc(l)}">${ic ? icon(ic) : ""}<span class="lbl">${esc(l)}</span></button>`;
const p7Adds = () => `${P7_ADDS.map(([k, l]) => `<button class="btn ghost" data-ed="add" data-v="${k}" aria-pressed="false" aria-label="Add a ${l.toLowerCase()}" title="Add a ${l.toLowerCase()}, then click where it goes"><span class="ed-addico">${icon(k)}${icon("plus", "ed-addplus")}</span><span class="lbl">${l}</span></button>`).join("")}
  <button class="btn ghost" data-p7="addpart" ${p7Mcq() ? "disabled" : ""} title="${p7Mcq() ? "A multiple-choice question has no parts" : "Add a part after the one you are working on"}"><span class="ed-addico">${icon("list")}${icon("plus", "ed-addplus")}</span><span class="lbl">Part</span></button>`;
const p7Title = () => P7.details === "picked"
  ? `<button class="p7-qname" data-p7="pickq" aria-pressed="${P7.part === "q" && !ED.sels.length}" title="The question's details: its summary${p7Mcq() ? " and answer" : ""}"><h1 data-ed-title>${esc(edTitleText())}</h1>${icon("sliders")}</button>`
  : `<h1 data-ed-title>${esc(edTitleText())}</h1>`;
const p7ViewsHtml = () => { const v = p7Views(); return v.length < 2 ? "" : `<div class="tabs p7-views" role="tablist">${v.map(([k, l]) => `<button role="tab" data-p7="view" data-v="${k}" aria-selected="${P7.view === k}">${l}</button>`).join("")}</div>`; };
const p7Crumb = (short = false) => `<a class="crumb ea-crumb${short ? " p7-short" : ""}" href="#" data-ed="leave" title="Back to ${esc(ED.back?.name || "where it was opened")} (changes not saved are asked about)">${icon("left")}<span>${esc(ED.back?.name || "Back")}</span></a>`;
const p7Zoom = () => `<span class="ed-zoom">${iconbtn("zoomout", "Smaller", 'data-ed="zoom" data-d="-1"')}<button class="zoomval" data-ed="zoom" data-d="0" title="Fit to the space" data-ed-zoom></button>${iconbtn("zoomin", "Larger", 'data-ed="zoom" data-d="1"')}</span>`;
const p7Text = () => `<div class="ea-tools ea-ttools" role="toolbar" aria-label="Text" hidden><span class="p7-typing" data-p7-typing></span>${edTextTools()}</div>`;
function p7BarHtml() {
  const save = btn("Save", "check", { kind: "primary", attrs: 'data-ed="save" title="Save (Ctrl+S)"' }), versions = p7Btn("clock", "Versions", 'data-ed="versions" aria-haspopup="true"', "");
  const orig = ED.isNew ? "" : `<button class="btn ed-origbtn" data-ed="orig" aria-pressed="false" title="Show the question as ${ED.printed ? "the paper prints it" : "the bank has it"}">${icon("eye")}<span class="lbl">Show original</span></button>`;
  const status = `<span class="ed-status" data-ed-status></span>`;
  if (P7.bar === "one") return `<div class="ea-bar p7-bar1"><div class="ea-row">
      <div class="p7-left-bit">${p7Crumb(true)}<div class="ea-title">${p7Title()}${status}</div></div>
      ${p7ViewsHtml()}
      <div class="ea-tools p7-mid" role="toolbar" aria-label="Tools"><span class="ea-group ed-addgroup">${p7Adds()}</span>${edSep()}${iconbtn("undo", "Undo (Ctrl+Z)", 'data-ed="undo"')}${iconbtn("redo", "Redo (Ctrl+Shift+Z)", 'data-ed="redo"')}</div>
      ${p7Text()}
      <div class="ea-acts">${p7Btn("sliders", "View", 'data-p7="viewmenu" aria-haspopup="true"', "")}${versions}${save}</div></div></div>`;
  if (P7.bar === "two") return `<div class="ea-bar p7-bar2"><div class="ea-row">${p7Crumb()}<div class="ea-title">${p7Title()}${status}</div>${p7ViewsHtml()}
      <div class="ea-acts">${orig}${versions}${btn("Cancel", "", { attrs: 'data-ed="leave"' })}${save}</div></div>
      <div class="ea-tools p7-groups" role="toolbar" aria-label="Tools">
        <div class="p7-grp"><span class="p7-gcap">Add</span><div class="ea-group ed-addgroup">${p7Adds()}</div></div>
        <div class="p7-grp"><span class="p7-gcap">Edit</span><div class="ea-group">${p7Btn("undo", "Undo", 'data-ed="undo" title="Undo (Ctrl+Z)"')}${p7Btn("redo", "Redo", 'data-ed="redo" title="Redo (Ctrl+Shift+Z)"')}${p7Btn("dup", "Duplicate", 'data-ed="dup" title="Duplicate (Ctrl+D)"')}${p7Btn("trash", "Delete", 'data-ed="delete"')}</div></div>
        <div class="p7-grp"><span class="p7-gcap">Arrange</span><div class="ea-group"><button class="btn ghost ed-severalbtn" data-ed="mod" data-v="add" data-ed-mod="add" aria-pressed="false" title="Pick several things: each tap or click adds one or takes it away">${icon("select")}<span class="lbl">Pick several</span></button>${p7Btn("group", "Group", 'data-ed="group" title="Group (Ctrl+G)"')}${p7Btn("ungroup", "Ungroup", 'data-ed="ungroup" title="Ungroup (Ctrl+Shift+G)"')}</div></div>
        <div class="p7-grp"><span class="p7-gcap">View</span><div class="ea-group"><button class="btn ghost ed-snapbtn" data-ed="snap" aria-pressed="true" title="Snap to edges, centres, baselines and the printed place (hold Alt to move freely)">${icon("magnet")}<span class="lbl">Snap</span></button>${p7Zoom()}</div></div>
      </div>${p7Text()}</div>`;
  return `<div class="ea-bar p7-bar3"><div class="ea-row">${p7Crumb()}<div class="ea-title">${p7Title()}${status}</div>${p7ViewsHtml()}
      <div class="ea-acts">${iconbtn("more", "More: Show original, Cancel", 'data-p7="moremenu" aria-haspopup="true"')}${versions}${save}</div></div></div>`;
}
function p7FootHtml() {                                      // (the tools at the foot: floating, centred over the page)
  return `<div class="p7-foot"><div class="ea-tools" role="toolbar" aria-label="Tools"><span class="ea-group ed-addgroup">${p7Adds()}</span>${edSep()}
      <button class="btn ghost ed-severalbtn" data-ed="mod" data-v="add" data-ed-mod="add" aria-pressed="false" title="Pick several things: each tap or click adds one or takes it away">${icon("select")}<span class="lbl">Pick several</span></button>${edSep()}
      ${iconbtn("undo", "Undo (Ctrl+Z)", 'data-ed="undo"')}${iconbtn("redo", "Redo (Ctrl+Shift+Z)", 'data-ed="redo"')}${edSep()}${p7Zoom()}
      <button class="btn ghost ed-snapbtn" data-ed="snap" aria-pressed="true" title="Snap to edges, centres, baselines and the printed place (hold Alt to move freely)">${icon("magnet")}<span class="lbl">Snap</span></button></div>${p7Text()}</div>`;
}
function p7PageHtml() {
  const left = P7.parts === "outline" || P7.details === "left";
  return `<div class="ea p7" data-bar="${P7.bar}" data-parts="${P7.parts}" data-details="${P7.details}" data-view="${P7.view}" data-left="${left}">
    ${p7BarHtml()}
    <div class="ea-body">
      ${left ? `<aside class="p7-leftp panel" data-ed-panel="p7left"></aside>` : ""}
      <div class="ea-desk"><div class="ed-armstrip" hidden>${icon("plus")}<span data-ed-armtext></span>${btn("Cancel", "", { sm: true, attrs: 'data-ed="disarm"' })}</div>
        <div class="ed-pickstrip" hidden>${icon("select")}<span>Tap or click things to add them or take them away · <b data-ed-count></b></span>${btn("Done", "check", { sm: true, kind: "primary", attrs: 'data-ed="mod" data-v="add"' })}</div>
        <div class="desk ed-desk" ${P7.view === "edit" ? "" : "hidden"}><div id="ed-canvas" class="ed-canvas"></div></div>
        <div class="p7-view" data-ed-panel="p7view" ${P7.view === "edit" ? "hidden" : ""}></div></div>
      <aside class="ea-side panel" ${P7.view === "edit" ? "" : "hidden"}><div data-ed-panel="item"></div></aside></div>
    ${P7.bar === "foot" ? p7FootHtml() : ""}</div>`;
}
edPageHtml = () => P7.on ? p7PageHtml() : P7_ORIG.edPageHtml();
edSideTab = v => { if (!P7.on) return P7_ORIG.edSideTab(v); edPanels(); };
edSelect = function (refs, opts) {                           // (what is picked: its part is the one being worked on)
  P7_ORIG.edSelect(refs, opts);
  if (!P7.on) return;
  if (ED.sels.length) P7.part = p7PartOfFk(ED.sels[0].fk);
  p7Mark();
};
edPageChrome = function () {
  P7_ORIG.edPageChrome();
  if (!P7.on) return;
  for (const z of $$(".p7 .ed-zoom")) z.hidden = P7.view !== "edit";
  const st = $(".p7-bar1 [data-ed-status]"); if (st && st.textContent.startsWith("Unsaved")) { st.title = st.textContent; st.textContent = "Unsaved changes"; }
  const t = ET && txToolsState(), typing = $("[data-p7-typing]");
  if (typing) typing.textContent = t ? `Typing in ${edFrameName(ET.ref.fk)}` : "";
  $(".p7-bar1")?.classList.toggle("p7-typing-now", !!t);
  for (const b of $$('[data-p7="view"]')) b.setAttribute("aria-selected", String(b.dataset.v === P7.view));
  const q = $(".p7-qname"); if (q) q.setAttribute("aria-pressed", String(P7.part === "q" && !ED.sels.length));
};

// ---------- the pieces on the page: each under its name (On the page: the part's grip, + between parts, its bar) ----------
edCanvas = function (box) {
  if (!P7.on) return P7_ORIG.edCanvas(box);
  ED.surfaces = [];
  const scroll = window.scrollY, q = edShown();
  edEnsureMaths(q);
  const out = [], note = ED.showOrig ? edViewNote() : edChangedNote();
  if (note) out.push(note);
  const avail = Math.max(240, box.clientWidth - 24), pieces = orderedPieces(q);
  const left = Math.min(0, ...pieces.map(([, p]) => p.x0 || 0)), qW = Math.max(...pieces.map(([, p]) => p.w)) - left + 8 + 2 * ED_PAD;
  const msKeys = edMsKeys(q), msFrames = [...(q.ms_head ? [q.ms_head] : []), ...msKeys.map(k => q.ms[k])];
  const msW = msKeys.length ? Math.max(...msFrames.map(f => f.w)) - Math.min(0, ...msFrames.map(f => f.x0 || 0)) + 2 * ED_PAD : 0;
  const s = ED.zoom ? ED.zoom * PRINT : Math.min(1.25 * PRINT, avail / Math.max(qW, msW));
  ED.scale = s;
  const stack = document.createElement("div");
  stack.className = "ed-stack";
  out.push(stack);
  let first = true;
  const onPage = P7.parts === "page" && !ED.showOrig && !p7Mcq(), order = p7Parts();
  const marking = (keys, key) => {
    const sh = edSchemeSheet(q, keys, s, first);
    if (!sh) return;
    first = false;
    const b = edBlock(`<b>Marking</b><span>${keys.map(k => k === "q" ? "the question" : label(k)).join(", ")}</span>`, sh, "ed-msblock");
    b.dataset.ms = key;
    stack.appendChild(b);
  };
  const gap = (after, before) => { if (!onPage) return; const g = document.createElement("div"); g.className = "p7-gap"; g.innerHTML = `<button class="p7-gapbtn" data-p7="gap" data-after="${after || ""}" data-before="${before || ""}" title="Add a part here">${icon("plus")}<span>Add a part here</span></button>`; stack.appendChild(g); };
  let prev = null;
  for (const [key] of pieces) {
    if (key !== "stem") gap(prev, key);
    const b = edBlock(p7Caption(key), edPieceSheet(q, key, left, qW, s), "", key);
    stack.appendChild(b);
    if (q.type === "mcq") { if (key === "stem") stack.appendChild(edBlock(`<b>Marking</b><span>the answer</span>`, edAnswerCard(q), "ed-msblock")); continue; }
    const keys = msKeys.filter(k => k === key || (key === "stem" && k === "q"));
    if (keys.length) marking(keys, key);
    if (key !== "stem") prev = order.filter(l => l === key || l.startsWith(`${key}.`)).pop() || key;
  }
  const rest = msKeys.filter(k => k !== "q" && !q.pieces[k]);
  if (rest.length) marking(rest, rest[0]);
  if (prev) gap(prev, null);
  box.replaceChildren(...out);
  if (window.scrollY !== scroll) window.scrollTo(0, scroll);
  edOverlay();
  p7Mark();
};
function p7Caption(key) {                                    // a piece's name over it
  const part = ED.q.parts?.find(p => p.label === key), name = key === "stem" ? (p7Mcq() ? "Question" : "Question text") : label(key);
  const carried = key === "stem" ? [] : (() => { const out = []; for (let a = p7Up(key); a && !ED.q.pieces[a]; a = p7Up(a)) if (p7Parts().find(l => l.startsWith(`${a}.`) && ED.q.pieces[l]) === key) out.unshift(a); return out; })();
  const marks = part?.marks != null ? `<span>${plural(part.marks, "mark")}</span>` : "";
  const leads = carried.map(a => `<button class="p7-cname lead" data-p7="pick" data-k="${a}" title="${label(a)}: a lead-in, its label printed here">${esc(label(a))}</button>`).join("");
  if (key === "stem" || P7.parts !== "page" || ED.showOrig || p7Mcq())
    return `${leads}<button class="p7-cname" data-p7="pick" data-k="${key === "stem" ? "q" : key}" title="${key === "stem" ? "The question" : `${label(key)}: pick the part`}"><b>${esc(name)}</b></button>${marks}`;
  return `${leads}<button class="p7-grip" data-p7-grip="${key}" title="Drag to move ${label(key)} (its sub-parts with it)" aria-label="Move ${label(key)}">${icon("grip")}</button><button class="p7-cname" data-p7="pick" data-k="${key}" title="Pick ${label(key)}: its bar moves it, adds after it, deletes it"><b>${esc(name)}</b></button>${marks}<span class="grow"></span><span class="p7-pbar" data-p7-pbar="${key}"></span>`;
}
function p7Mark() {                                          // the part being worked on: lit on the page, in the outline, its bar shown
  if (!P7.on || !ED.q) return;
  const cur = p7Cur(), on = k => cur && cur !== "q" && (k === cur || k.startsWith(`${cur}.`));
  for (const b of $$(".ed-block[data-key], .ed-block[data-ms]")) b.classList.toggle("p7-on", on(b.dataset.key || b.dataset.ms));
  for (const r of $$(".p7-orow[data-k]")) r.setAttribute("aria-selected", String(r.dataset.k === cur));
  for (const c of $$(".p7-card[data-k]")) c.classList.toggle("on", c.dataset.k === cur);
  for (const el of $$("[data-p7-pbar]")) el.innerHTML = el.dataset.p7Pbar === cur && P7.part === cur && !ED.sels.length ? p7PartBar(cur) : "";
}
function p7PartBar(key) {                                    // On the page: the picked part's bar, each button saying what it makes of it
  const w = (op, ic, l, d) => { const r = p7Would(op); return `<button class="btn sm ghost" ${r ? "" : "disabled"} data-p7="op" data-op="${d}" data-k="${key}" title="${esc(r ? `${l}: it becomes ${label(r)}` : l)}">${icon(ic)}<span class="lbl">${l}</span></button>`; };
  return `${w(P7_OPS.move(key, -1), "up", "Up", "up")}${w(P7_OPS.move(key, 1), "down", "Down", "down")}${w(P7_OPS.indent(key), "right", "In a level", "indent")}${w(P7_OPS.outdent(key), "left", "Out a level", "outdent")}
    <button class="btn sm ghost" data-p7="op" data-op="duplicate" data-k="${key}" title="A copy after it">${icon("dup")}<span class="lbl">Duplicate</span></button><button class="btn sm ghost danger" data-p7="op" data-op="remove" data-k="${key}" title="Delete ${label(key)}${p7Lead(key) ? " and its sub-parts" : ""}, its marking with it">${icon("trash")}<span class="lbl">Delete</span></button>`;
}

// ---------- the panels ----------
edPanelHtml = function (kind) {
  if (!P7.on) return P7_ORIG.edPanelHtml(kind);
  if (kind === "p7left") return p7LeftHtml();
  if (kind === "p7view") return P7.view === "parts" ? p7PartsViewHtml() : P7.view === "details" ? p7DetailsViewHtml() : "";
  if (ED.showOrig) return edViewPanel();
  if (ED.sels.length) {                                      // (what is picked; the way to its part's details where they are shown so)
    const cur = p7Cur(), to = P7.details === "picked" && cur && cur !== "q" ? `<button class="p7-inpart" data-p7="pick" data-k="${cur}">${icon("sliders")}<span>In ${esc(label(cur))}: its details</span>${icon("right")}</button>` : "";
    return `${to}${edPropsHtml()}`;
  }
  if (P7.details === "picked" && P7.part) return P7.part === "q" ? p7QuestionHtml() : p7PartHtml(P7.part);
  return `<div class="empty ed-empty"><span class="empty-icon">${icon("select")}</span><p>Pick something on the question to see and change it${P7.details === "picked" ? ": a part's name for its details, the question's name above for the question's" : ""}.</p></div>`;
};
function p7QuestionHtml() {                                  // the question's own details: what it is, its summary, its answer, what is left to do
  const q = ED.q, mcq = q.type === "mcq", warn = dtWarnings(q), m = q.meta || {};
  const warns = warn.length ? `<div class="dt-warn">${icon("info")}<div><b>${warn.length === 1 ? "One thing" : `${warn.length} things`} to finish</b>${warn.map(w => `<button class="dt-wl" data-p7="pick" data-k="${w.key === "q" ? "q" : w.key}">${esc(w.text)}</button>`).join("")}</div></div>` : "";
  return `<div class="ed-details"><div class="ed-phead"><b>This question</b><span class="dim">${esc(edWhat())}</span></div>${warns}
    <dl class="details">${oneSection() ? "" : `<div><dt>${sectionHead()}</dt><dd>${sectionName(C.byId[q.id] || q)}</dd></div>`}
      <div><dt>Marks</dt><dd>${plural(q.marks || 0, "mark")}</dd></div><div><dt>Unit</dt><dd>${esc(C.tax.units[m.unit] || "—")}</dd></div></dl>
    ${mcq ? `<div class="ed-fld"><span>The right answer</span><div class="answer-opts">${edLetters(q).map(l => `<button class="answer-opt" data-ed="answer" data-v="${l}" aria-checked="${q.answer === l}">${l}</button>`).join("")}</div></div>` : ""}
    <label class="ed-fld"><span>Summary</span><textarea class="field dt-summary" data-dt="summary" rows="3" placeholder="What it asks, in a line">${esc(m.summary ?? "")}</textarea><small class="hint">On its card in My questions, and what a search finds.</small></label>
    ${mcq ? `<div class="dt-fields">${dtFieldsHtml("q")}</div>` : ""}
    ${ED.isNew ? "" : `<div class="ed-pacts">${btn("Show the original", "eye", { sm: true, attrs: 'data-ed="orig"' })}${edDirty() || ED.undo.length ? btn("Reset the whole question", "reset", { sm: true, attrs: 'data-ed="resetall"' }) : ""}</div>`}</div>`;
}
function p7PartHtml(key, { head = true } = {}) {            // a part's details: its fields, or a lead-in's sub-parts
  const p = ED.q.parts?.find(x => x.label === key);
  if (!p) return "";
  const kids = ED.q.parts.filter(x => x.parent === key), total = ED.q.parts.filter(x => x.label.startsWith(`${key}.`) && x.marks != null).reduce((a, x) => a + x.marks, 0);
  const top = head ? `<div class="ed-phead"><b>Part ${esc(label(key))}</b><span class="dim">${kids.length ? `a lead-in · ${plural(total, "mark")}` : esc(dtSummaryLine(key))}</span></div>` : "";
  if (kids.length) return `<div class="ed-details">${top}<p class="hint">A lead-in: its sub-parts carry the marks.</p><div class="p7-kids">${kids.map(k => `<button class="p7-kid" data-p7="pick" data-k="${k.label}"><b>${esc(label(k.label))}</b><span class="dim">${esc(dtSummaryLine(k.label) || "lead-in")}</span>${icon("right")}</button>`).join("")}</div></div>`;
  return `<div class="ed-details">${top}<div class="dt-fields">${dtFieldsHtml(key)}</div></div>`;
}
function p7LeftHtml() {                                      // the left panel: the outline (Outline), the details (Left panel)
  const parts = [];
  if (P7.parts === "outline") parts.push(p7OutlineHtml());
  if (P7.details === "left") {
    const cur = p7Cur();
    parts.push(`<section class="p7-lsec">${p7QuestionHtml()}</section>`);
    if (!p7Mcq()) parts.push(`<section class="p7-lsec">${cur && cur !== "q" ? p7PartHtml(cur) : `<p class="hint">Pick something in a part, or a part's name, for its details here.</p>`}</section>`);
  }
  return parts.join("");
}
function p7OutlineHtml() {                                   // Outline: the parts as a tree
  const q = ED.q;
  if (p7Mcq()) return `<section class="p7-outline"><div class="p7-ohead"><b>Parts</b></div><p class="hint">A multiple-choice question has no parts: its options are on the question.</p></section>`;
  const cur = p7Cur(), total = (q.parts || []).filter(p => p.marks != null).reduce((a, p) => a + p.marks, 0);
  const text = k => { const pc = q.pieces[k] || q.pieces[p7Parts().find(l => l.startsWith(`${k}.`) && q.pieces[l])]; const t = pc?.objects.find(o => o.t === "text"); return t ? edSnippet(t) : ""; };
  const row = p => { const lead = p7Lead(p.label), m = lead ? q.parts.filter(x => x.label.startsWith(`${p.label}.`) && x.marks != null).reduce((a, x) => a + x.marks, 0) : p.marks;
    return `<div class="p7-orow" data-k="${p.label}" style="--d: ${p7Depth(p.label)}" aria-selected="${cur === p.label}" tabindex="0">
      <button class="p7-ogrip" data-p7-grip="${p.label}" title="Drag to move it: up or down for its place, left or right for its level" aria-label="Move ${label(p.label)}">${icon("grip")}</button>
      <button class="p7-opick" data-p7="pick" data-k="${p.label}"><b>${esc(label(p.label))}</b><span class="p7-osnip">${esc(lead && !q.pieces[p.label] ? "lead-in" : text(p.label) || "…")}</span></button>
      <span class="p7-omarks${lead ? " lead" : ""}" title="${lead ? "Its sub-parts' marks" : "Its marks"}">${m ?? "–"}</span>
      ${iconbtn("more", `${label(p.label)}: move it, add after it, delete it`, `data-p7="rowmenu" data-k="${p.label}" aria-haspopup="true"`, "p7-omore")}</div>`; };
  return `<section class="p7-outline"><div class="p7-ohead"><b>Parts</b><span class="dim">${plural(total, "mark")}</span></div>
    <div class="p7-orows" role="tree"><div class="p7-orow stem" aria-selected="${cur === "q"}"><button class="p7-opick" data-p7="pick" data-k="q"><b>Question text</b><span class="p7-osnip">${esc(text("stem"))}</span></button></div>${(q.parts || []).map(row).join("")}</div>
    <div class="p7-oadd">${btn("Part", "plus", { sm: true, attrs: `data-p7="op" data-op="${cur && cur !== "q" ? "after" : "end"}" data-k="${cur && cur !== "q" ? p7Top(cur) : ""}" title="A new part after ${cur && cur !== "q" ? label(p7Top(cur)) : "the last"}"` })}${cur && cur !== "q" && p7Depth(cur) < P7_MAX ? btn(`Sub-part of ${label(cur)}`, "plus", { sm: true, attrs: `data-p7="op" data-op="sub" data-k="${cur}"` }) : ""}</div>
    <p class="hint p7-okeys">Drag a row by its grip: up or down for its place, left or right for its level. Keys on a row: Alt+↑ ↓ move it, Tab and Shift+Tab change its level.</p></section>`;
}
const p7Top = k => k;                                        // (a part added after the one worked on, at its level)
function p7RowMenu(key) {                                    // a part's menu (the outline's ⋯, the Parts view's), each item naming what it makes
  const item = (op, d, ic, l, { danger = false } = {}) => { const r = op ? p7Would(op) : true; return bdItem(`data-p7="op" data-op="${d}" data-k="${key}"`, r && r !== true ? `${l} → ${label(r)}` : l, ic, { ok: !!r, danger }); };
  return `<div class="pop-list">${item(P7_OPS.addAfter(key), "after", "plus", `Add a part after ${label(key)}`)}${p7Depth(key) < P7_MAX ? item(P7_OPS.addSub(key), "sub", "plus", `Add a sub-part of ${label(key)}`) : ""}
    <div class="pop-sep">${item(P7_OPS.move(key, -1), "up", "up", "Move up")}${item(P7_OPS.move(key, 1), "down", "down", "Move down")}${item(P7_OPS.indent(key), "indent", "right", "In a level")}${item(P7_OPS.outdent(key), "outdent", "left", "Out a level")}</div>
    <div class="pop-sep">${item(P7_OPS.duplicate(key), "duplicate", "dup", "Duplicate")}${item(null, "remove", "trash", `Delete ${label(key)}${p7Lead(key) ? " and its sub-parts" : ""}`, { danger: true })}</div></div>`;
}
function p7PartsViewHtml() {                                 // Parts view: a card a part, its picture, its buttons; + between cards
  const q = ED.q;
  if (p7Mcq()) return `<div class="empty"><p>A multiple-choice question has no parts: its options are on the question.</p></div>`;
  const cur = p7Cur(), parts = q.parts || [];
  const gap = (after, before) => `<div class="p7-cgap"><button class="p7-gapbtn" data-p7="gap" data-after="${after || ""}" data-before="${before || ""}" title="Add a part here">${icon("plus")}<span>Add a part here</span></button></div>`;
  const ops = k => [["up", "up", "Up"], ["down", "down", "Down"], ["indent", "right", "In a level"], ["outdent", "left", "Out a level"]].map(([d, ic, l]) => {
    const op = { up: P7_OPS.move(k, -1), down: P7_OPS.move(k, 1), indent: P7_OPS.indent(k), outdent: P7_OPS.outdent(k) }[d], r = p7Would(op);
    return `<button class="btn sm ghost" data-p7="op" data-op="${d}" data-k="${k}" ${r ? "" : "disabled"} title="${esc(r ? `${l}: it becomes ${label(r)}` : l)}">${icon(ic)}<span class="lbl">${l}</span></button>`; }).join("");
  const card = p => { const lead = p7Lead(p.label);
    return `<div class="p7-card${cur === p.label ? " on" : ""}" data-k="${p.label}" style="--d: ${p7Depth(p.label)}"><div class="p7-chead">
      <button class="p7-grip" data-p7-grip="${p.label}" title="Drag to move it: up or down for its place, left or right for its level" aria-label="Move ${label(p.label)}">${icon("grip")}</button>
      <button class="p7-cname" data-p7="pick" data-k="${p.label}"><b>${esc(label(p.label))}</b></button><span class="dim">${lead ? "lead-in" : plural(p.marks ?? 0, "mark")}</span><span class="grow"></span>${ops(p.label)}
      ${iconbtn("dup", "Duplicate", `data-p7="op" data-op="duplicate" data-k="${p.label}"`)}${iconbtn("trash", `Delete ${label(p.label)}`, `data-p7="op" data-op="remove" data-k="${p.label}"`, "danger")}</div>
      ${q.pieces[p.label] ? `<div class="p7-cpic" data-pic="${p.label}"></div>` : `<p class="hint p7-cnone">Its label prints on ${label(parts.find(x => x.label.startsWith(`${p.label}.`) && q.pieces[x.label])?.label || "")}'s first line.</p>`}</div>`; };
  let html = `<div class="p7-cards"><div class="p7-vhead"><b>The parts</b><span class="dim">Drag a card by its grip: up or down for its place, left or right for its level. Back to Question to change what a part says.</span></div>
    <div class="p7-card stem"><div class="p7-chead"><b>Question text</b></div><div class="p7-cpic" data-pic="stem"></div></div>`;
  parts.forEach((p, i) => { html += gap(parts[i - 1]?.label, p.label) + card(p); });
  return `${html}${gap(parts.at(-1)?.label, null)}</div>`;
}
function p7DetailsViewHtml() {                              // Details view: the question's, then every part's in one table
  const q = ED.q, mcq = q.type === "mcq";
  const head = `<div class="p7-vhead"><b>Details</b><span class="dim">The question's, then each part's. A part's name takes you to it on the question.</span></div>`;
  if (mcq) return `<div class="p7-details">${head}<div class="p7-dq">${p7QuestionHtml()}</div></div>`;
  const rows = (q.parts || []).map(p => {
    const k = p.label, lead = p7Lead(k), cell = h => `<td>${h}</td>`;
    if (lead) return `<tr class="lead" style="--d: ${p7Depth(k)}"><th><button class="p7-cname" data-p7="goto" data-k="${k}"><b>${esc(label(k))}</b></button></th><td colspan="7" class="dim">lead-in: its sub-parts carry the marks</td></tr>`;
    return `<tr style="--d: ${p7Depth(k)}"><th><button class="p7-cname" data-p7="goto" data-k="${k}"><b>${esc(label(k))}</b></button></th>${cell(dtMarksHtml(k))}${cell(dtSelect("topic", k, dtTopicOpts(dtGet(q, k, "topic")), `Topic of ${label(k)}`))}
      ${cell(dtSelect("kind", k, dtKindOpts(dtGet(q, k, "kind")), `Kind of ${label(k)}`))}
      ${cell(`<div class="tabs ed-seg dt-demand" role="radiogroup">${Object.entries(DEMAND_NAMES).map(([v, l]) => `<button role="radio" data-dt-act="demand" data-k="${k}" data-v="${v}" aria-checked="${dtDemand(q, k) === v}">${l}</button>`).join("")}</div>`)}
      ${cell(`<input type="checkbox" data-dt="challenging" data-k="${k}" ${dtGet(q, k, "challenging") ? "checked" : ""} aria-label="${label(k)} challenging">`)}
      ${Object.keys(C.tax.formulas || {}).length ? cell(dtRelsTags(k)) : ""}${cell(dtDepsHtml(k))}</tr>`;
  }).join("");
  return `<div class="p7-details">${head}<div class="p7-dq">${p7QuestionHtml()}</div>
    <div class="p7-dtable"><table><thead><tr><th>Part</th><th>Marks</th><th>Topic</th><th>Kind</th><th>Demand</th><th>Challenging</th>${Object.keys(C.tax.formulas || {}).length ? `<th>${esc(C.profile.rels.used)}</th>` : ""}<th>Depends on</th></tr></thead><tbody>${rows}</tbody></table></div></div>`;
}
edPanels = (orig => function () { orig(); if (P7.on) { p7Pictures(); p7Mark(); } })(edPanels);
function p7Pictures() {                                      // the Parts view's pictures: each piece drawn small
  const q = ED.q;
  for (const el of $$(".p7-cpic[data-pic]")) {
    if (el.firstChild) continue;
    const pc = q.pieces[el.dataset.pic];
    if (!pc) continue;
    const p = renderPiece(fillSlots(q, closeSpaces ? pc : pc, q.source?.q ?? 1), q.style, { fill: true }), s = 0.62;
    Object.assign(p.style, { width: `${Math.ceil(pc.w)}px`, height: `${Math.ceil(p.frameHeight)}px`, transform: `scale(${s})`, transformOrigin: "0 0" });
    Object.assign(el.style, { width: `${Math.ceil(pc.w * s)}px`, height: `${Math.ceil(Math.min(p.frameHeight, 320) * s)}px` });
    el.appendChild(p);
  }
}

// ---------- what the concepts' controls do ----------
function p7Pick(key) {                                       // a part's name (or the question's) picked: its details where they are shown so
  if (ET) txEnd({ quiet: true });
  P7.part = key;
  P7_ORIG.edSelect([]);
  if (P7.details === "left" || P7.details === "picked") edPanels();
  if (key !== "q") p7Show(key);
  p7Mark();
}
const P7_OPNAMES = { end: () => P7_OPS.addEnd(), after: k => P7_OPS.addAfter(k), before: k => P7_OPS.addBefore(k), sub: k => P7_OPS.addSub(k), up: k => P7_OPS.move(k, -1), down: k => P7_OPS.move(k, 1),
  indent: k => P7_OPS.indent(k), outdent: k => P7_OPS.outdent(k), duplicate: k => P7_OPS.duplicate(k), remove: k => P7_OPS.remove(k) };
const P7_SAY = { end: l => `${label(l)} added: type what it asks`, after: l => `${label(l)} added: type what it asks`, before: l => `${label(l)} added: type what it asks`, sub: l => `${label(l)} added: type what it asks`,
  up: l => `Moved: it is ${label(l)} now`, down: l => `Moved: it is ${label(l)} now`, indent: l => `In a level: it is ${label(l)} now`, outdent: l => `Out a level: it is ${label(l)} now`,
  duplicate: l => `Copied: the copy is ${label(l)}`, remove: () => "Deleted, its marking with it" };
function p7Do(op, key) {
  const was = key && label(key), res = p7Op(P7_OPNAMES[op](key), { say: op === "remove" ? () => `${was} deleted, its marking with it` : P7_SAY[op] });
  if (res && ["end", "after", "before", "sub"].includes(op) && P7.view === "edit") {   // (a new part: typed in at once)
    const t = ED.q.pieces[res]?.objects.find(o => o.t === "text");
    if (t) txBegin({ fk: `q:${res}`, id: t.id }, null);
  }
  if (P7.view !== "edit") edPanels();
}
function p7GapMenu(t) {                                      // + between parts: the parts it can add there, each by the label it will have
  const after = t.dataset.after || null, before = t.dataset.before || null, rows = [];
  const add = (op, d, k, l) => { const r = p7Would(op); if (r) rows.push(bdItem(`data-p7="op" data-op="${d}" data-k="${k}"`, l(r), "plus")); };
  const order = p7Parts(), last = a => order.filter(l => l === a || l.startsWith(`${a}.`)).pop(), firstOf = a => order.find(l => l === a || l.startsWith(`${a}.`));
  const levels = new Map();                                  // (each level this gap is a place at: a part there, after or before)
  if (after) for (let a = after; a; a = p7Up(a)) { if (last(a) !== after) break; levels.set(p7Depth(a), ["after", a]); }
  if (before) for (let b = before; b; b = p7Up(b)) { if (firstOf(b) !== before && b !== before) break; if (!levels.has(p7Depth(b))) levels.set(p7Depth(b), ["before", b]); }
  for (const [, [d, k]] of [...levels].sort((x, y) => y[0] - x[0])) add(d === "after" ? P7_OPS.addAfter(k) : P7_OPS.addBefore(k), d, k, r => `${label(r)}, ${d} ${label(k)}`);
  if (after && p7Depth(after) < P7_MAX && !p7Lead(after)) add(P7_OPS.addSub(after), "sub", after, r => `${label(r)}: ${label(after)} split into sub-parts`);
  if (!after && !before) add(P7_OPS.addEnd(), "end", "", r => label(r));
  edPop(t, `<div class="pop-list"><b class="ed-poph">Add a part here</b>${rows.join("")}</div>`, "dt-popw");
}
function p7ViewMenu(t) {                                     // One bar's View: zoom, snap, the original, picking several
  edPop(t, `<div class="pop-list p7-viewpop"><b class="ed-poph">View</b><div class="p7-vrow"><span>Size</span>${p7Zoom()}</div>
    ${bdItem('data-ed="snap"', `Snap to edges and the printed place: ${ED.snap ? "on" : "off"}`, "magnet")}${ED.isNew ? "" : bdItem('data-ed="orig"', ED.showOrig ? "Back to your copy" : "Show the original", "eye")}
    ${bdItem('data-ed="mod" data-v="add"', `Pick several: ${ED.mods.add ? "on" : "off"}`, "select")}<div class="pop-sep">${bdItem('data-ed="leave"', "Cancel: leave without saving", "x")}</div></div>`, "dt-popw");
  edRefreshChrome();
}
document.addEventListener("click", ev => {
  if (!P7.on || state.page !== "edit") return;
  const t = ev.target.closest("[data-p7]");
  if (!t || t.disabled) return;
  ev.preventDefault();
  const d = t.dataset;
  if (t.closest(".ed-poplayer")) edPopClose();
  switch (d.p7) {
    case "pick": return p7Pick(d.k);
    case "pickq": return p7Pick("q");
    case "goto": P7.view = "edit"; render(); return requestAnimationFrame(() => p7Pick(d.k));
    case "view": P7.view = d.v; P7.partBar = null; if (ET) txEnd({ quiet: true }); return render();
    case "op": return p7Do(d.op, d.k || null);
    case "addpart": { const cur = p7Cur(); return cur && cur !== "q" ? p7Do("after", cur) : p7Do("end", null); }
    case "gap": return p7GapMenu(t);
    case "rowmenu": return edPop(t, p7RowMenu(d.k), "dt-popw");
    case "viewmenu": return p7ViewMenu(t);
    case "moremenu": return edPop(t, `<div class="pop-list">${ED.isNew ? "" : bdItem('data-ed="orig"', ED.showOrig ? "Back to your copy" : "Show the original", "eye")}${bdItem('data-ed="leave"', "Cancel: leave without saving", "x")}</div>`, "dt-popw");
  }
});
document.addEventListener("keydown", ev => {                 // the outline's keys, on a row: Alt+↑ ↓ move it, Tab and Shift+Tab its level
  if (!P7.on || state.page !== "edit") return;
  const row = ev.target.closest?.(".p7-orow[data-k]");
  if (!row) return;
  const k = row.dataset.k;
  const go = op => { ev.preventDefault(); ev.stopPropagation(); const r = p7Op(P7_OPNAMES[op](k), { say: P7_SAY[op] }); if (r) requestAnimationFrame(() => $(`.p7-orow[data-k="${r}"]`)?.focus()); };
  if (ev.altKey && ev.key === "ArrowUp") return go("up");
  if (ev.altKey && ev.key === "ArrowDown") return go("down");
  if (ev.key === "Tab") return go(ev.shiftKey ? "outdent" : "indent");
  if (ev.key === "Enter") { ev.preventDefault(); return p7Pick(k); }
}, true);

// ---------- dragging a part (the outline's rows, the names on the page, the Parts view's cards): up or down for its
// place, a step left or right for its level (at most one deeper than the part above it, never past (A)); a line at
// its level shows where it goes and what it will be called, the page scrolling near the window's top or foot ----------
function p7Rows(key) {                                       // the parts it can go between, with their boxes on the screen, in order
  const where = P7.drag.where, order = p7Parts().filter(l => l !== key && !l.startsWith(`${key}.`));
  const box = l => {
    if (where === "outline") return $(`.p7-orow[data-k="${l}"]`)?.getBoundingClientRect();
    if (where === "cards") return $(`.p7-card[data-k="${l}"]`)?.getBoundingClientRect();
    const a = $(`.ed-block[data-key="${l}"]`), m = $(`.ed-block[data-ms="${l}"]`);
    if (!a) return null;
    const r = a.getBoundingClientRect(), b = (m || a).getBoundingClientRect();
    return { left: r.left, right: r.right, top: r.top, bottom: b.bottom };
  };
  return order.map(l => ({ k: l, d: p7Depth(l), r: box(l) })).filter(x => x.r);
}
function p7DragAt(x, y) {
  const D = P7.drag, rows = p7Rows(D.key);
  if (!rows.length) return;
  let i = rows.findIndex(r => y < (r.r.top + r.r.bottom) / 2);
  if (i < 0) i = rows.length;
  const prev = rows[i - 1], next = rows[i], h = D.height;
  const max = prev ? Math.min(P7_MAX - h, prev.d + 1) : 0, min = next ? Math.min(next.d, max) : 0;
  const d = Math.max(min, Math.min(max, D.depth0 + Math.round((x - D.x0) / D.step)));
  let parent = null;
  if (d > 0 && prev) { parent = prev.k; while (p7Depth(parent) > d - 1) parent = p7Up(parent); }
  const before = next && next.d === d && p7Up(next.k) === parent ? next.k : null;
  D.to = { parent, before };
  const same = parent === p7Up(D.key) && (before === D.next || (!before && !D.next && !p7Parts().some(l => p7Up(l) === parent && l !== D.key && p7Parts().indexOf(l) > p7Parts().indexOf(D.key))));
  const r = same ? null : p7Would(P7_OPS.moveTo(D.key, parent, before));
  const yLine = prev && next ? (prev.r.bottom + next.r.top) / 2 : prev ? prev.r.bottom + 3 : next.r.top - 3;
  const left = (next || prev).r.left + (d - (next || prev).d) * D.step;
  Object.assign(D.line.style, { top: `${yLine}px`, left: `${left}px`, width: `${Math.max(120, (next || prev).r.right - left)}px` });
  D.line.querySelector("span").textContent = same ? "where it is" : r ? `→ ${label(r)}` : "not here";
  D.ok = !same && !!r;
  Object.assign(D.ghost.style, { left: `${x + 14}px`, top: `${y + 10}px` });
}
document.addEventListener("pointerdown", ev => {
  if (!P7.on || state.page !== "edit" || ev.button > 0) return;
  const g = ev.target.closest?.("[data-p7-grip]");
  if (!g) return;
  ev.preventDefault(); ev.stopPropagation();
  if (ET) txEnd({ quiet: true });
  edPopClose();
  const key = g.dataset.p7Grip, where = g.closest(".p7-outline") ? "outline" : g.closest(".p7-cards") ? "cards" : "page";
  const tree = p7Tree(ED.q), at = p7Find(tree, key), sib = at.list[at.list.indexOf(at.n) + 1];
  const line = document.createElement("div"); line.className = "p7-drop"; line.innerHTML = "<span></span>";
  const ghost = document.createElement("div"); ghost.className = "p7-ghost"; ghost.textContent = label(key);
  document.body.append(line, ghost);
  document.body.classList.add("p7-dragmode");
  P7.drag = { key, where, x0: ev.clientX, y0: ev.clientY, x: ev.clientX, y: ev.clientY, depth0: p7Depth(key), height: p7Height(at.n), next: sib?.p.label ?? null,
              step: where === "outline" ? 16 : where === "cards" ? 36 : 30 * (ED.scale || PRINT), line, ghost, to: null, ok: false };
  const sel = where === "outline" ? ".p7-orow[data-k]" : where === "cards" ? ".p7-card[data-k]" : ".ed-block[data-key], .ed-block[data-ms]";
  for (const el of $$(sel)) { const k = el.dataset.k || el.dataset.key || el.dataset.ms; if (k === key || k.startsWith(`${key}.`)) el.classList.add("p7-dragging"); }
  g.setPointerCapture?.(ev.pointerId);
  p7DragAt(ev.clientX, ev.clientY);
  P7.drag.timer = setInterval(() => {                        // (near an edge the page, or the outline, scrolls on)
    const D = P7.drag;
    if (!D) return;
    const pane = D.where === "outline" ? $(".p7-leftp") : null, r = pane?.getBoundingClientRect();
    const v = D.y < (r ? r.top + 40 : 140) ? -14 : D.y > (r ? r.bottom - 40 : innerHeight - 60) ? 14 : 0;
    if (v) { if (pane) pane.scrollBy(0, v); else window.scrollBy(0, v); p7DragAt(D.x, D.y); }
  }, 30);
}, true);
document.addEventListener("pointermove", ev => { const D = P7.drag; if (!D) return; D.x = ev.clientX; D.y = ev.clientY; p7DragAt(ev.clientX, ev.clientY); });
const p7DragEnd = ev => {
  const D = P7.drag;
  if (!D) return;
  P7.drag = null;
  clearInterval(D.timer);
  D.line.remove(); D.ghost.remove();
  document.body.classList.remove("p7-dragmode");
  for (const el of $$(".p7-dragging")) el.classList.remove("p7-dragging");
  const moved = Math.hypot(ev.clientX - D.x0, ev.clientY - D.y0) > 4;
  if (ev.type === "pointerup" && moved && D.ok && D.to) p7Op(P7_OPS.moveTo(D.key, D.to.parent, D.to.before), { say: l => `Moved: it is ${label(l)} now` });
  else if (ev.type === "pointerup" && !moved) p7Pick(D.key);
  if (P7.view !== "edit") edPanels();
};
document.addEventListener("pointerup", p7DragEnd);
document.addEventListener("pointercancel", p7DragEnd);
