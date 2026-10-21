// The editor's design prototype, round 7 (not part of the site: design/editor/build.py). Picked (2026-10-21): the parts in
// an outline at the left, compact, each row's tools on hover (on the picked row with a finger); the bars as two rows
// with named groups; the question's details over the question, folded to a line that opens into them with every
// part's in a table; the sidebar's tree lines in level colours. Now, in the prototype's bar: how the toolbar's Part
// says where the new part goes (a click on a place, or a list of the places).
// Everything else is the editor as it is on the site; "Current editor" in the bar shows it as it is.

// ---------- the prototype's bar ----------
ICONS.subadd = '<path d="M6 4v7a3 3 0 0 0 3 3h10"/><path d="m15.5 10.5 3.5 3.5-3.5 3.5"/>';   // (a sub-part: in under it)
const P7_ABOUT = `<p>Picked so far: the parts in an <b>outline</b> at the left, compact, with tree lines in <b>level colours</b>, a row's tools on hover; the bars as <b>two rows</b>; the question's details at the <b>top of the page, folded</b>, with every part's.</p>
<p>Now: where a part added from the toolbar's <b>Part</b> goes (the bar above). Either way, each place names the label the new part will have; parts after it are lettered on.</p>
<ul><li><b>Click a place</b>: Part shows every place a part can go, in the sidebar between its rows and on the page between the parts, each at its level: a click puts it there. Esc (or Cancel, or Part again) lets go.</li>
<li><b>From a list</b>: Part opens a list of every place, in the parts' order.</li></ul>
<p>A row's tools still add a part right after it (+) or under it (↳), and Add a part at the sidebar's foot adds one at the end.</p>`;
const P7 = Object.assign({ on: true, adding: "click", show: true, sideOpen: true }, store.get("ed-proto7e", {}),
  { part: null, drag: null, topOpen: false, folded: new Set(), inview: null, rowOpen: null, placing: false });
const P7_QS = [["higher-physics", "modern_2026_p2_q1", "2026 P2 Q1", "three levels of parts"], ["higher-physics", "modern_2026_p2_q6", "2026 P2 Q6", "parts, figures, a table"],
               ["higher-physics", "old_higher_2009_p1_q22", "Old 2009 Q22", "an old paper and scheme"], ["higher-physics", "modern_2026_p1_q1", "2026 P1 Q1", "multiple choice"]];
const P7_SAVE = () => store.set("ed-proto7e", { on: P7.on, adding: P7.adding, show: P7.show, sideOpen: P7.sideOpen });
function p7Bar() {
  let bar = $("#proto");
  if (!bar) { bar = document.createElement("header"); bar.id = "proto"; document.body.prepend(bar); }
  document.documentElement.style.setProperty("--proto-h", P7.show ? "44px" : "0px");
  if (!P7.show) { bar.className = "proto hidden"; bar.innerHTML = `<button class="proto-show" data-proto="show" title="Show the prototype's bar">${icon("down")}Prototype</button>`; return; }
  bar.className = "proto";
  const seg = (key, items) => `<span class="proto-seg">${items.map(([v, l]) => `<button data-proto="${key}" data-v="${v}" aria-pressed="${P7.on && P7[key] === v}" ${P7.on ? "" : "disabled"}>${l}</button>`).join("")}</span>`;
  bar.innerHTML = `<span class="proto-title">Editor · round 7e</span>
    <span class="proto-lbl">Add part</span>${seg("adding", [["click", "Click a place"], ["list", "From a list"]])}
    <span class="proto-lbl">Open</span><span class="proto-seg">${P7_QS.map(([c, id, l, t]) => `<button data-proto="open" data-c="${c}" data-v="${id}" title="${esc(`${l}: ${t}`)}">${esc(l)}</button>`).join("")}</span>
    <span class="proto-gap"></span><button data-proto="on" aria-pressed="${!P7.on}" title="The editor as it is on the site, to compare">Current editor</button>
    <button data-proto="about" title="What this round shows">${icon("help")}About</button><button data-proto="show" title="Hide this bar">${icon("up")}</button>`;
}
document.addEventListener("click", ev => {
  const t = ev.target.closest("[data-proto]");
  if (!t) return;
  ev.preventDefault();
  const d = t.dataset;
  if (d.proto === "adding") { P7.adding = d.v; P7.placing = false; }
  else if (d.proto === "on") P7.on = !P7.on;
  else if (d.proto === "show") { P7.show = !P7.show; P7_SAVE(); return p7Bar(); }
  else if (d.proto === "about") return dialog("The editor · round 7e", P7_ABOUT);
  else if (d.proto === "open") {
    if (d.c !== C.id) { location.href = addressOf("edit", d.v, d.c); return; }
    P7.part = null;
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
  const q = { ...ED.q, parts: (ED.q.parts || []).map(p => ({ ...p })) }, roots = p7Tree(q), r = op(q, roots);
  if (typeof r === "string" || !r) return null;
  return p7Labels(roots).get(r.p) ?? null;
}

// ---------- the page: the two rows of bars, the sidebar (the outline), the page with the question's details where they
// go, the right panel (what is picked) ----------
const P7_ORIG = { edPageHtml, edCanvas, edPanelHtml, edSideTab, edSelect, edPageChrome };
const P7_ADDS = [["text", "Text"], ["maths", "Formula"], ["picture", "Picture"], ["table", "Table"]];
const p7Mcq = () => ED.q?.type === "mcq";
const p7Parts = () => (ED.q?.parts || []).map(p => p.label);
const p7Lead = k => p7Parts().some(l => l.startsWith(`${k}.`));
const p7Sum = k => (ED.q.parts || []).filter(x => x.label.startsWith(`${k}.`) && x.marks != null).reduce((a, x) => a + x.marks, 0);
function p7PartOfFk(fk) { const [kind, key] = edSplit(fk || ""); return key === "q" || key === "stem" ? (kind === "ms" && key !== "q" ? key : "q") : key || null; }
const p7Cur = () => P7.part || (ED.sels[0] ? p7PartOfFk(ED.sels[0].fk) : null);
const p7Btn = (ic, l, attrs, cls = "ghost") => `<button class="btn ${cls}" ${attrs} title="${esc(l)}">${ic ? icon(ic) : ""}<span class="lbl">${esc(l)}</span></button>`;
const p7Adds = () => `${P7_ADDS.map(([k, l]) => `<button class="btn ghost" data-ed="add" data-v="${k}" aria-pressed="false" aria-label="Add a ${l.toLowerCase()}" title="Add a ${l.toLowerCase()}, then click where it goes"><span class="ed-addico">${icon(k)}${icon("plus", "ed-addplus")}</span><span class="lbl">${l}</span></button>`).join("")}
  <button class="btn ghost" data-p7="addpart" aria-pressed="${P7.placing}" ${p7Mcq() ? "disabled" : ""} title="${p7Mcq() ? "A multiple-choice question has no parts" : P7.adding === "list" ? "Add a part: choose where it goes" : "Add a part, then click where it goes"}" ${P7.adding === "list" ? 'aria-haspopup="true"' : ""}><span class="ed-addico">${icon("list")}${icon("plus", "ed-addplus")}</span><span class="lbl">Part</span></button>`;
const p7Zoom = () => `<span class="ed-zoom">${iconbtn("zoomout", "Smaller", 'data-ed="zoom" data-d="-1"')}<button class="zoomval" data-ed="zoom" data-d="0" title="Fit to the space" data-ed-zoom></button>${iconbtn("zoomin", "Larger", 'data-ed="zoom" data-d="1"')}</span>`;
function p7BarHtml() {                                       // the two rows: the question's, then the tools in named groups
  const orig = ED.isNew ? "" : `<button class="btn ed-origbtn" data-ed="orig" aria-pressed="false" title="Show the question as ${ED.printed ? "the paper prints it" : "the bank has it"}">${icon("eye")}<span class="lbl">Show original</span></button>`;
  return `<div class="ea-bar p7-bar2"><div class="ea-row"><a class="crumb ea-crumb" href="#" data-ed="leave">${icon("left")}<span>${esc(ED.back?.name || "Back")}</span></a>
      <div class="ea-title"><h1 data-ed-title>${esc(edTitleText())}</h1><span class="ed-status" data-ed-status></span></div>
      <div class="ea-acts">${orig}${p7Btn("clock", "Versions", 'data-ed="versions" aria-haspopup="true"', "")}${btn("Cancel", "", { attrs: 'data-ed="leave"' })}${btn("Save", "check", { kind: "primary", attrs: 'data-ed="save" title="Save (Ctrl+S)"' })}</div></div>
    <div class="ea-tools p7-groups" role="toolbar" aria-label="Tools">
      <div class="p7-grp"><span class="p7-gcap">Add</span><div class="ea-group ed-addgroup">${p7Adds()}</div></div>
      <div class="p7-grp"><span class="p7-gcap">Edit</span><div class="ea-group">${p7Btn("undo", "Undo", 'data-ed="undo" title="Undo (Ctrl+Z)"')}${p7Btn("redo", "Redo", 'data-ed="redo" title="Redo (Ctrl+Shift+Z)"')}${p7Btn("dup", "Duplicate", 'data-ed="dup" title="Duplicate (Ctrl+D)"')}${p7Btn("trash", "Delete", 'data-ed="delete"')}</div></div>
      <div class="p7-grp"><span class="p7-gcap">Arrange</span><div class="ea-group"><button class="btn ghost ed-severalbtn" data-ed="mod" data-v="add" data-ed-mod="add" aria-pressed="false" title="Pick several things: each tap or click adds one or takes it away">${icon("select")}<span class="lbl">Pick several</span></button>${p7Btn("group", "Group", 'data-ed="group" title="Group (Ctrl+G)"')}${p7Btn("ungroup", "Ungroup", 'data-ed="ungroup" title="Ungroup (Ctrl+Shift+G)"')}</div></div>
      <div class="p7-grp"><span class="p7-gcap">View</span><div class="ea-group"><button class="btn ghost ed-snapbtn" data-ed="snap" aria-pressed="true" title="Snap to edges, centres, baselines and the printed place (hold Alt to move freely)">${icon("magnet")}<span class="lbl">Snap</span></button>${p7Zoom()}</div></div>
    </div><div class="ea-tools ea-ttools" role="toolbar" aria-label="Text" hidden><span class="p7-typing" data-p7-typing></span>${edTextTools()}</div></div>`;
}
function p7PageHtml() {
  const top = true;
  return `<div class="ea p7" data-look="levels" data-side="${P7.sideOpen ? "open" : "folded"}" data-placing="${P7.placing}">
    ${p7BarHtml()}
    <div class="ea-body">
      <aside class="p7-leftp panel" data-ed-panel="p7side"></aside>
      <div class="ea-desk"><div class="ed-armstrip" hidden>${icon("plus")}<span data-ed-armtext></span>${btn("Cancel", "", { sm: true, attrs: 'data-ed="disarm"' })}</div>
        <div class="ed-armstrip p7-placestrip" ${P7.placing ? "" : "hidden"}>${icon("plus")}<span>Click where the part goes: in the list of parts, or between the parts on the page · Esc to cancel</span>${btn("Cancel", "", { sm: true, attrs: 'data-p7="unplace"' })}</div>
        <div class="ed-pickstrip" hidden>${icon("select")}<span>Tap or click things to add them or take them away · <b data-ed-count></b></span>${btn("Done", "check", { sm: true, kind: "primary", attrs: 'data-ed="mod" data-v="add"' })}</div>
        <div class="desk ed-desk">${top ? `<div class="p7-top" data-ed-panel="p7top"></div>` : ""}<div id="ed-canvas" class="ed-canvas"></div></div></div>
      <aside class="ea-side panel"><div data-ed-panel="item"></div></aside></div></div>`;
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
  const t = ET && txToolsState(), typing = $("[data-p7-typing]");
  if (typing) typing.textContent = t ? `Typing in ${edFrameName(ET.ref.fk)}` : "";
};

// ---------- the pieces on the page, each under its name (a click on it picks the part) ----------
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
  const marking = (keys, key) => {
    const sh = edSchemeSheet(q, keys, s, first);
    if (!sh) return;
    first = false;
    const b = edBlock(`<b>Marking</b><span>${keys.map(k => k === "q" ? "the question" : label(k)).join(", ")}</span>`, sh, "ed-msblock");
    b.dataset.ms = key;
    stack.appendChild(b);
  };
  const order = p7Parts(), placing = P7.placing && q.type !== "mcq" && !ED.showOrig;
  const gap = (after, before) => { const h = p7SlotsHtml(after, before, "p7-pslots"); if (h) stack.insertAdjacentHTML("beforeend", h); };
  for (const [key] of pieces) {
    if (placing && key !== "stem") {                         // (the place before a part: before the lead-ins whose label it prints)
      let b = key;
      for (let a = p7Up(key); a && !q.pieces[a] && order.find(l => l.startsWith(`${a}.`) && q.pieces[l]) === key; a = p7Up(a)) b = a;
      gap(order[order.indexOf(b) - 1] || null, b);
    }
    stack.appendChild(edBlock(p7Caption(key), edPieceSheet(q, key, left, qW, s), "", key));
    if (q.type === "mcq") { if (key === "stem") stack.appendChild(edBlock(`<b>Marking</b><span>the answer</span>`, edAnswerCard(q), "ed-msblock")); continue; }
    const keys = msKeys.filter(k => k === key || (key === "stem" && k === "q"));
    if (keys.length) marking(keys, key);
  }
  const rest = msKeys.filter(k => k !== "q" && !q.pieces[k]);
  if (rest.length) marking(rest, rest[0]);
  if (placing) gap(order.at(-1) || null, null);
  box.replaceChildren(...out);
  if (window.scrollY !== scroll) window.scrollTo(0, scroll);
  edOverlay();
  p7Mark(); p7FitTop();
};
function p7Caption(key) {                                    // a piece's name over it (a lead-in whose label it prints, before it)
  const part = ED.q.parts?.find(p => p.label === key), name = key === "stem" ? (p7Mcq() ? "Question" : "Question text") : label(key);
  const leads = [];
  if (key !== "stem") for (let a = p7Up(key); a && !ED.q.pieces[a]; a = p7Up(a)) if (p7Parts().find(l => l.startsWith(`${a}.`) && ED.q.pieces[l]) === key) leads.unshift(a);
  return `${leads.map(a => `<button class="p7-cname lead" data-p7="pick" data-k="${a}" title="${label(a)}: a lead-in, its label printed here">${esc(label(a))}</button>`).join("")}<button class="p7-cname" data-p7="pick" data-k="${key === "stem" ? "q" : key}"><b>${esc(name)}</b></button>${part?.marks != null ? `<span>${plural(part.marks, "mark")}</span>` : ""}`;
}
function p7FitTop() {                                        // (the card over the question as wide as the question's sheets)
  // (the card takes the page's whole width: no longer fitted to the sheets)
}
function p7Mark() {                                          // the part being worked on: lit on the page and in the sidebar
  if (!P7.on || !ED.q) return;
  const cur = p7Cur(), on = k => cur && cur !== "q" && (k === cur || k.startsWith(`${cur}.`));
  for (const b of $$(".ed-block[data-key], .ed-block[data-ms]")) b.classList.toggle("p7-on", !!on(b.dataset.key || b.dataset.ms));
  for (const r of $$(".p7-orow[data-k]")) r.setAttribute("aria-selected", String(r.dataset.k === cur));
  $(".p7-orow[data-stem]")?.setAttribute("aria-selected", String(cur === "q"));
  for (const r of $$(".p7-dt tr[data-k]")) r.classList.toggle("on", r.dataset.k === cur);
  const sel = $(`.p7-orow[data-k="${cur}"]`); if (sel) p7Acts(sel);
}

// ---------- the question's own details: a card over the question, a line over it, or the sidebar's top ----------
function p7Warn(q) {
  const warn = dtWarnings(q);
  return warn.length ? `<div class="dt-warn">${icon("info")}<div><b>${warn.length === 1 ? "One thing" : `${warn.length} things`} to finish</b>${warn.map(w => `<button class="dt-wl" data-p7="pick" data-k="${w.key === "q" ? "q" : w.key}">${esc(w.text)}</button>`).join("")}</div></div>` : "";
}
function p7QuestionHtml({ wide = false } = {}) {
  const q = ED.q, mcq = q.type === "mcq", m = q.meta || {};
  const facts = `<dl class="details">${oneSection() ? "" : `<div><dt>${sectionHead()}</dt><dd>${sectionName(C.byId[q.id] || q)}</dd></div>`}
      <div><dt>Marks</dt><dd>${plural(q.marks || 0, "mark")}</dd></div><div><dt>Unit</dt><dd>${esc(C.tax.units[m.unit] || "—")}</dd></div></dl>`;
  const answer = mcq ? `<div class="ed-fld"><span>The right answer</span><div class="answer-opts">${edLetters(q).map(l => `<button class="answer-opt" data-ed="answer" data-v="${l}" aria-checked="${q.answer === l}">${l}</button>`).join("")}</div></div>` : "";
  const summary = `<label class="ed-fld"><span>Summary</span><textarea class="field dt-summary" data-dt="summary" rows="${wide ? 2 : 3}" placeholder="What it asks, in a line">${esc(m.summary ?? "")}</textarea><small class="hint">On its card in My questions, and what a search finds.</small></label>`;
  const acts = ED.isNew ? "" : `<div class="ed-pacts">${btn("Show the original", "eye", { sm: true, attrs: 'data-ed="orig"' })}${edDirty() || ED.undo.length ? btn("Reset the whole question", "reset", { sm: true, attrs: 'data-ed="resetall"' }) : ""}</div>`;
  if (!wide) return `<div class="ed-details">${p7Warn(q)}${facts}${answer}${summary}${mcq ? `<div class="dt-fields">${dtFieldsHtml("q")}</div>` : ""}${acts}</div>`;
  return `<div class="ed-details p7-wide"><div class="p7-wcol">${facts}${answer}${acts}</div><div class="p7-wcol">${p7Warn(q)}${summary}</div>
    ${mcq ? `<div class="dt-fields p7-wfields">${dtFieldsHtml("q")}</div>` : ""}</div>`;
}
function p7QLine() {                                         // the question in a line: what it has, what is left to do
  const q = ED.q, m = q.meta || {}, warn = dtWarnings(q);
  return [plural(q.marks || 0, "mark"), C.tax.units[m.unit], m.summary ? `“${m.summary.length > 60 ? `${m.summary.slice(0, 58)}…` : m.summary}”` : "no summary yet",
          q.type === "mcq" ? (q.answer ? `answer ${q.answer}` : "no answer chosen") : "", warn.length ? `${plural(warn.length, "thing")} to finish` : ""].filter(Boolean).map(esc).join(" · ");
}
function p7TopHtml() {                                       // over the question: a line, opening into its details and every part's
  if (!P7.topOpen) return `<button class="p7-topline" data-p7="toptoggle" title="The question's details, and every part's">${icon("sliders")}<b>This question</b><span>${p7QLine()}</span><span class="p7-tmore">Details</span>${icon("down")}</button>`;
  return `<section class="p7-tcard"><div class="p7-thead"><b>This question</b><span class="dim">${esc(edWhat())}</span><span class="grow"></span>${btn("Fold", "up", { sm: true, kind: "ghost", attrs: 'data-p7="toptoggle"' })}</div>
    ${p7QuestionHtml({ wide: true })}${p7Mcq() ? "" : p7EveryHtml()}</section>`;
}
function p7EveryHtml() {                                     // Top, every part: each part's details in one table, a row's ⌄ for the rest
  const q = ED.q, rels = Object.keys(C.tax.formulas || {}).length, open = P7.rowOpen;
  const rows = (q.parts || []).map(p => {
    const k = p.label;
    if (p7Lead(k)) return `<tr class="lead" data-k="${k}" style="--d: ${p7Depth(k)}"><th><button class="p7-cname" data-p7="pick" data-k="${k}"><b>${esc(label(k))}</b></button></th><td colspan="6" class="dim">lead-in · ${plural(p7Sum(k), "mark")}</td></tr>`;
    const more = open === k ? `<tr class="p7-more"><td></td><td colspan="6"><div class="p7-mgrid">${rels ? `<div class="ed-fld"><span>${esc(C.profile.rels.used)}</span>${dtRelsTags(k)}</div>` : ""}<div class="ed-fld"><span>Depends on</span>${dtDepsHtml(k)}</div>
      ${Object.keys(C.tax.topics).some(t => t.startsWith("SKILLS.")) ? `<div class="ed-fld"><span>Skills it also tests</span>${dtSkillsHtml(k)}</div>` : ""}</div></td></tr>` : "";
    return `<tr data-k="${k}" style="--d: ${p7Depth(k)}"><th><button class="p7-cname" data-p7="pick" data-k="${k}"><b>${esc(label(k))}</b></button></th><td>${dtMarksHtml(k)}</td>
      <td>${dtSelect("topic", k, dtTopicOpts(dtGet(q, k, "topic")), `Topic of ${label(k)}`)}</td><td>${dtSelect("kind", k, dtKindOpts(dtGet(q, k, "kind")), `Kind of ${label(k)}`)}</td>
      <td><div class="tabs ed-seg dt-demand" role="radiogroup">${Object.entries(DEMAND_NAMES).map(([v, l]) => `<button role="radio" data-dt-act="demand" data-k="${k}" data-v="${v}" aria-checked="${dtDemand(q, k) === v}">${l}</button>`).join("")}</div></td>
      <td><input type="checkbox" data-dt="challenging" data-k="${k}" ${dtGet(q, k, "challenging") ? "checked" : ""} aria-label="${label(k)} challenging" title="Challenging: fewer than half of candidates get it right"></td>
      <td>${iconbtn(open === k ? "up" : "down", `${label(k)}: ${rels ? "relationships, " : ""}what it depends on`, `data-p7="rowmore" data-k="${k}"`)}</td></tr>${more}`;
  }).join("");
  return `<div class="p7-dt"><table><colgroup><col style="width: 11%"><col style="width: 15%"><col style="width: 23%"><col style="width: 20%"><col style="width: 20%"><col style="width: 6%"><col style="width: 5%"></colgroup>
    <thead><tr><th>Part</th><th>Marks</th><th>Topic</th><th>Kind</th><th>Demand</th><th title="Challenging: fewer than half of candidates get it right">Chall.</th><th></th></tr></thead><tbody>${rows}</tbody></table></div>`;
}
function p7PartHtml(key, { head = true } = {}) {            // a part's details: its fields, or a lead-in's sub-parts
  const p = ED.q.parts?.find(x => x.label === key);
  if (!p) return "";
  const kids = ED.q.parts.filter(x => x.parent === key);
  const top = head ? `<div class="ed-phead"><b>Part ${esc(label(key))}</b><span class="dim">${kids.length ? `a lead-in · ${plural(p7Sum(key), "mark")}` : esc(dtSummaryLine(key))}</span></div>` : "";
  if (kids.length) return `<div class="ed-details">${top}<p class="hint">A lead-in: its sub-parts carry the marks.</p><div class="p7-kids">${kids.map(k => `<button class="p7-kid" data-p7="pick" data-k="${k.label}"><b>${esc(label(k.label))}</b><span class="dim">${esc(dtSummaryLine(k.label) || "lead-in")}</span>${icon("right")}</button>`).join("")}</div></div>`;
  return `<div class="ed-details">${top}<div class="dt-fields">${dtFieldsHtml(key)}</div></div>`;
}

// ---------- the sidebar: the outline, a compact row a part (its label at its level, its marks), its tools on hover ----------
function p7SideHtml() {
  const q = ED.q;
  if (!P7.sideOpen) return `<button class="p7-rail" data-p7="sidefold" title="Show the parts">${icon("right")}<span>Parts</span></button>`;
  const total = (q.parts || []).filter(p => p.marks != null).reduce((a, p) => a + p.marks, 0);
  const head = `<div class="p7-ohead"><span class="p7-otitle">Parts</span>${p7Mcq() ? "" : `<span class="p7-ototal">${plural(total, "mark")}</span>`}<span class="grow"></span>
    <span class="p7-ohelp" title="Point at a row for its tools. Drag a row: up or down for its place, left or right for its level. Keys on a row: Alt+↑ ↓ move it, Tab and Shift+Tab change its level. Right click for its menu.">${icon("help")}</span>${iconbtn("left", "Fold the sidebar away", 'data-p7="sidefold"')}</div>`;
  const qrow = `<div class="p7-orow p7-oq" data-stem="1" aria-selected="${p7Cur() === "q"}" tabindex="0"><span class="p7-olbl">Question</span><span class="p7-omarks">${p7Mcq() ? "1" : ""}</span></div>`;
  if (p7Mcq()) return `${head}<div class="p7-orows">${qrow}</div><p class="hint p7-onote">A multiple-choice question has no parts: its options are on the question.</p>`;
  const cur = p7Cur(), parts = q.parts || [], hidden = k => [...P7.folded].some(f => k.startsWith(`${f}.`));
  const kids = new Map(); for (const p of parts) { const u = p7Up(p.label); kids.set(u, [...(kids.get(u) || []), p.label]); }
  const lastOf = k => { const sib = kids.get(p7Up(k)) || []; return sib.at(-1) === k; };
  let rows = "";
  const shown = parts.filter(p => !hidden(p.label));
  shown.forEach((p, i) => { if (P7.placing) rows += p7SlotsHtml(shown[i - 1]?.label || null, p.label); rows += p7RowHtml(p, cur, lastOf, total); });
  if (P7.placing) rows += p7SlotsHtml(shown.at(-1)?.label || null, null);
  return `${head}<div class="p7-orows" role="tree">${qrow}${rows}</div>
    <button class="p7-oaddrow" data-p7="op" data-op="end" title="A new part at the end">${icon("plus")}<span>Add a part at the end</span></button>`;
}
function p7RowHtml(p, cur, lastOf, total) {
  const k = p.label, lead = p7Lead(k), d = p7Depth(k), m = lead ? p7Sum(k) : p.marks;
  const topic = lead ? ED.q.parts.find(x => x.label.startsWith(`${k}.`) && x.meta?.topic)?.meta.topic : p.meta?.topic, unit = topic ? unitOfTopic(topic) : null;
  const guides = [];                                         // (a step a level: a line down it, and a tree's joint)
  for (let a = 1; a <= d; a++) {
    const anc = k.split(".").slice(0, a + 1).join(".");      // (the part at this level of the path)
    guides.push(a === d ? `<span class="p7-g ${lastOf(k) ? "end" : "mid"}"></span>` : `<span class="p7-g ${lastOf(anc) ? "" : "run"}"></span>`);
  }
  const fold = lead ? `<button class="p7-ofold" data-p7="fold" data-k="${k}" aria-expanded="${!P7.folded.has(k)}" title="${P7.folded.has(k) ? "Show" : "Fold"} its sub-parts">${icon(P7.folded.has(k) ? "right" : "down")}</button>` : `<span class="p7-ofold"></span>`;
  return `<div class="p7-orow${lead ? " lead" : ""}" data-k="${k}" ${unit ? `data-unit="${unit}"` : ""} data-d="${d}" style="--d: ${d}; --share-n: ${total ? Math.round((m || 0) / total * 1000) / 1000 : 0}" aria-selected="${cur === k}" tabindex="0" title="${esc(label(k))}${lead ? ": a lead-in" : ""}${unit ? ` · ${esc(C.unit[unit]?.name || unit)}` : ""}">
    <span class="p7-ogs">${guides.join("")}</span><button class="p7-ogrip" data-p7-grip="${k}" title="Drag to move it" aria-label="Move ${label(k)}">${icon("grip")}</button>${fold}
    <span class="p7-olbl">(${esc(k.split(".").pop())})</span><span class="p7-omarks" title="${lead ? "Its sub-parts' marks" : "Its marks"}">${m ?? "–"}</span>
    <span class="p7-oacts" data-k="${k}"></span></div>`;
}
const P7_ACTS = [["up", "up", "Move up"], ["down", "down", "Move down"], ["outdent", "left", "Out a level"], ["indent", "right", "In a level"], ["after", "plus", "Add a part after it"], ["sub", "subadd", "Add a sub-part under it"]];
function p7Acts(row) {                                       // a row's tools, made when it is pointed at (or picked): each saying what it makes
  const box = row.querySelector(".p7-oacts");
  if (!box || box.dataset.made === ED.undo.length + ":" + box.dataset.k) return;
  const k = box.dataset.k;
  box.innerHTML = P7_ACTS.map(([d, ic, l]) => {
    const r = p7Would(P7_OPNAMES[d](k));
    const say = r ? (d === "after" || d === "sub" ? `${l}: the new part is ${label(r)}${d === "sub" && !p7Lead(k) ? `, and ${label(k)} becomes ${label(`${k}.${partName(p7Depth(k) + 1, 0)}`)}` : ""}` : `${l}: it becomes ${label(r)}`) : `${l}: not possible here`;
    return `<button class="iconbtn" data-p7="op" data-op="${d}" data-k="${k}" ${r ? "" : "disabled"} aria-label="${esc(say)}" title="${esc(say)}">${icon(ic)}</button>`;
  }).join("") + iconbtn("more", `${label(k)}: duplicate, delete…`, `data-p7="rowmenu" data-k="${k}" aria-haspopup="true"`);
  box.dataset.made = ED.undo.length + ":" + k;
}
document.addEventListener("pointerover", ev => {
  if (!P7.on || P7.drag) return;
  const row = ev.target.closest?.(".p7-orow[data-k]");
  if (row) p7Acts(row);
});
function p7RowMenu(key) {                                    // a row's menu, each item naming what it makes
  const item = (op, d, ic, l, { danger = false } = {}) => { const r = op ? p7Would(op) : true; return bdItem(`data-p7="op" data-op="${d}" data-k="${key}"`, r && r !== true ? `${l} → ${label(r)}` : l, ic, { ok: !!r, danger }); };
  return `<div class="pop-list">${item(P7_OPS.addAfter(key), "after", "plus", `Add a part after ${label(key)}`)}${p7Depth(key) < P7_MAX ? item(P7_OPS.addSub(key), "sub", "plus", `Add a sub-part of ${label(key)}`) : ""}
    <div class="pop-sep">${item(P7_OPS.move(key, -1), "up", "up", "Move up")}${item(P7_OPS.move(key, 1), "down", "down", "Move down")}${item(P7_OPS.indent(key), "indent", "right", "In a level")}${item(P7_OPS.outdent(key), "outdent", "left", "Out a level")}</div>
    <div class="pop-sep">${item(P7_OPS.duplicate(key), "duplicate", "dup", "Duplicate")}${item(null, "remove", "trash", `Delete ${label(key)}${p7Lead(key) ? " and its sub-parts" : ""}`, { danger: true })}</div></div>`;
}
// ---------- where a new part can go: at each place between two parts, a part at each level that place is at (after
// the part it ends, before the part it starts), and a sub-part under a marked part there (which it splits); each
// named by the label the new part will have ----------
function p7PlacesAt(after, before) {
  const order = p7Parts(), out = [];
  const last = a => order.filter(l => l === a || l.startsWith(`${a}.`)).pop(), firstOf = a => order.find(l => l === a || l.startsWith(`${a}.`));
  const add = (op, d, k, depth, why) => { const r = p7Would(P7_OPNAMES[d](k)); if (r) out.push({ d, k, depth, label: r, why: why(r) }); };
  const becomes = (d, k) => { const m = p7Preview(P7_OPNAMES[d](k))?.map.get(k); return m && m !== k ? `: it becomes ${label(m)}` : ""; };
  if (after && p7Depth(after) < P7_MAX && !p7Lead(after)) add(null, "sub", after, p7Depth(after) + 1, () => `under ${label(after)}${becomes("sub", after)}`);
  const levels = new Map();
  if (after) for (let a = after; a; a = p7Up(a)) { if (last(a) !== after) break; levels.set(p7Depth(a), ["after", a]); }
  if (before) for (let b = before; b; b = p7Up(b)) { if (firstOf(b) !== before && b !== before) break; if (!levels.has(p7Depth(b))) levels.set(p7Depth(b), ["before", b]); }
  for (const [depth, [d, k]] of [...levels].sort((x, y) => y[0] - x[0])) add(null, d, k, depth, () => `${d} ${label(k)}${d === "before" ? becomes(d, k) : ""}`);
  if (!after && !before) add(null, "end", "", 0, () => "the first part");
  return out;
}
const p7SlotsHtml = (after, before, cls = "") => {
  const ps = p7PlacesAt(after, before);
  return ps.length ? `<div class="p7-slots ${cls}">${ps.map(x => `<button class="p7-slot" data-p7="place" data-op="${x.d}" data-k="${x.k}" data-lv="${Math.min(x.depth, 2)}" style="--d: ${x.depth}" title="A new part ${esc(label(x.label))} here">${icon("plus")}<b>${esc(label(x.label))}</b><span>${esc(x.why)}</span></button>`).join("")}</div>` : "";
};
function p7PlaceList(t) {                                    // From a list: every place, in the parts' order
  const order = p7Parts(), groups = [];
  for (let i = 0; i <= order.length; i++) {
    const ps = p7PlacesAt(order[i - 1] || null, order[i] || null);
    if (ps.length) groups.push(ps.map(x => bdItem(`data-p7="place" data-op="${x.d}" data-k="${x.k}"`, `${label(x.label)}  ·  ${x.why}`, x.d === "sub" ? "subadd" : "plus")).join(""));
  }
  edPop(t, `<div class="pop-list p7-placelist"><b class="ed-poph">Add a part: where it goes</b>${groups.map((g, i) => i ? `<div class="pop-sep">${g}</div>` : g).join("")}</div>`, "dt-popw");
}
function p7Placing(on) {
  P7.placing = on;
  if (on) { P7.folded.clear(); if (ET) txEnd({ quiet: true }); }
  render();
}

// ---------- the panels: the sidebar, the card over the question, the right panel (what is picked) ----------
edPanelHtml = function (kind) {
  if (!P7.on) return P7_ORIG.edPanelHtml(kind);
  if (kind === "p7side") return p7SideHtml();
  if (kind === "p7top") return p7TopHtml();
  if (ED.showOrig) return edViewPanel();
  const cur = p7Cur();
  if (ED.sels.length) {
    const to = cur && cur !== "q" ? `<button class="p7-inpart" data-p7="pick" data-k="${cur}">${icon("sliders")}<span>In ${esc(label(cur))}: its details</span>${icon("right")}</button>` : "";
    return `${to}${edPropsHtml()}`;
  }
  if (P7.part && P7.part !== "q") return p7PartHtml(P7.part);
  return `<div class="empty ed-empty"><span class="empty-icon">${icon("select")}</span><p>Pick something on the question to see and change it, or a part in the sidebar for its details.</p></div>`;
};
edPanels = (orig => function () { orig(); if (P7.on) { p7Mark(); p7FitTop(); p7Spy(); } })(edPanels);
// ---------- the part in view, marked in the sidebar as the page scrolls ----------
let p7SpyAt = 0;
function p7Spy() {
  if (!P7.on || state.page !== "edit" || !ED.q) return;
  const line = ($(".ea-bar")?.getBoundingClientRect().bottom || 0) + 80;
  let key = null;
  for (const b of $$(".ed-block[data-key]")) { if (b.getBoundingClientRect().top <= line) key = b.dataset.key; else break; }
  if (key === "stem") key = null;
  P7.inview = key;
  for (const r of $$(".p7-orow[data-k]")) r.classList.toggle("inview", r.dataset.k === key || (!!key && key.startsWith(`${r.dataset.k}.`) && !p7Parts().some(l => l.startsWith(`${r.dataset.k}.`) && $(`.p7-orow[data-k="${l}"]`) && key.startsWith(l))));
  const stem = $('.p7-orow[data-stem]'); if (stem) stem.classList.toggle("inview", !key);
}
addEventListener("scroll", () => { if (!p7SpyAt) p7SpyAt = requestAnimationFrame(() => { p7SpyAt = 0; p7Spy(); }); }, { passive: true });

// ---------- what the controls do ----------
function p7Pick(key) {                                       // a part picked (its name on the page, its row): its details where they go
  if (ET) txEnd({ quiet: true });
  P7.part = key;
  P7_ORIG.edSelect([]);
  if (key === "q") { P7.topOpen = true; window.scrollTo({ top: 0, behavior: smooth() }); }   // (the question's: its details opened over it)
  edPanels();
  if (key !== "q") p7Show(key);
}
const P7_OPNAMES = { end: () => P7_OPS.addEnd(), after: k => P7_OPS.addAfter(k), before: k => P7_OPS.addBefore(k), sub: k => P7_OPS.addSub(k), up: k => P7_OPS.move(k, -1), down: k => P7_OPS.move(k, 1),
  indent: k => P7_OPS.indent(k), outdent: k => P7_OPS.outdent(k), duplicate: k => P7_OPS.duplicate(k), remove: k => P7_OPS.remove(k) };
const P7_SAY = { end: l => `${label(l)} added: type what it asks`, after: l => `${label(l)} added: type what it asks`, before: l => `${label(l)} added: type what it asks`, sub: l => `${label(l)} added: type what it asks`,
  up: l => `Moved: it is ${label(l)} now`, down: l => `Moved: it is ${label(l)} now`, indent: l => `In a level: it is ${label(l)} now`, outdent: l => `Out a level: it is ${label(l)} now`,
  duplicate: l => `Copied: the copy is ${label(l)}`, remove: () => "Deleted, its marking with it" };
function p7Do(op, key) {
  if (op === "after" && !key) op = "end";
  const was = key && label(key), res = p7Op(P7_OPNAMES[op](key), { say: op === "remove" ? () => `${was} deleted, its marking with it` : P7_SAY[op] });
  if (res && ["end", "after", "before", "sub"].includes(op)) {   // (a new part: typed in at once)
    const t = ED.q.pieces[res]?.objects.find(o => o.t === "text");
    if (t) txBegin({ fk: `q:${res}`, id: t.id }, null);
  }
}
document.addEventListener("click", ev => {
  if (!P7.on || state.page !== "edit") return;
  if (P7.justDragged) { P7.justDragged = false; if (ev.target.closest(".p7-orow")) { ev.preventDefault(); ev.stopPropagation(); return; } }
  const t = ev.target.closest("[data-p7]");
  if (!t) { const row = ev.target.closest(".p7-orow"); if (row && !ev.target.closest("button")) { ev.preventDefault(); p7Pick(row.dataset.k || "q"); } return; }   // (anywhere on a row picks it)
  if (t.disabled) return;
  ev.preventDefault();
  const d = t.dataset;
  if (t.closest(".ed-poplayer")) edPopClose();
  switch (d.p7) {
    case "pick": return p7Pick(d.k);
    case "op": return p7Do(d.op, d.k || null);
    case "addpart": return P7.adding === "list" ? p7PlaceList(t) : p7Placing(!P7.placing);
    case "unplace": return p7Placing(false);
    case "place": { P7.placing = false; return p7Do(d.op, d.k || null); }
    case "rowmenu": return edPop(t, p7RowMenu(d.k), "dt-popw");
    case "fold": P7.folded.has(d.k) ? P7.folded.delete(d.k) : P7.folded.add(d.k); return edPanels();
    case "sidefold": P7.sideOpen = !P7.sideOpen; P7_SAVE(); return render();
    case "toptoggle": P7.topOpen = !P7.topOpen; return edPanels();
    case "rowmore": P7.rowOpen = P7.rowOpen === d.k ? null : d.k; return edPanels();
  }
}, true);
document.addEventListener("contextmenu", ev => {             // (a row's menu by right click or a long press)
  if (!P7.on || state.page !== "edit") return;
  const row = ev.target.closest?.(".p7-orow[data-k]");
  if (!row) return;
  ev.preventDefault();
  edPopAt(ev.clientX, ev.clientY, p7RowMenu(row.dataset.k), "dt-popw");
});
document.addEventListener("keydown", ev => {                 // the keys on a row: Alt+↑ ↓ move it, Tab and Shift+Tab its level
  if (!P7.on || state.page !== "edit") return;
  if (P7.placing && ev.key === "Escape") { ev.preventDefault(); ev.stopPropagation(); return p7Placing(false); }
  const row = ev.target.closest?.(".p7-orow[data-k]");
  if (!row) return;
  const k = row.dataset.k;
  const go = op => { ev.preventDefault(); ev.stopPropagation(); const r = p7Op(P7_OPNAMES[op](k), { say: P7_SAY[op] }); if (r) requestAnimationFrame(() => $(`.p7-orow[data-k="${r}"]`)?.focus()); };
  if (ev.altKey && ev.key === "ArrowUp") return go("up");
  if (ev.altKey && ev.key === "ArrowDown") return go("down");
  if (ev.key === "Tab") return go(ev.shiftKey ? "outdent" : "indent");
  if (ev.key === "Enter") { ev.preventDefault(); return p7Pick(k); }
}, true);

// ---------- what a change would make of every part: each part's label after it (old label -> new), and the part's own
function p7Preview(op) {
  const was = (ED.q.parts || []).map(p => ({ ...p })), q = { ...ED.q, parts: was }, roots = p7Tree(q), r = op(q, roots);
  if (typeof r === "string" || !r) return null;
  const now = p7Labels(roots), old = (ED.q.parts || []).map(p => p.label);
  return { map: new Map(was.map((p, i) => [old[i], now.get(p) ?? null])), label: now.get(r.p) ?? null };
}

// ---------- after a change: the rows slide from where they were to where they are, the part changed flashes (on the
// page too), and each row whose label changed says for a moment what it was ----------
function p7Snapshot() {                                      // (each part's row as it is, by its part object)
  return new Map((ED.q.parts || []).map(p => [p, { label: p.label, r: $(`.p7-orow[data-k="${p.label}"]`)?.getBoundingClientRect() }]));
}
function p7Settle(before, target, from = null) {
  if (!before) return;
  for (const p of ED.q.parts || []) {
    const row = $(`.p7-orow[data-k="${p.label}"]`), b = before.get(p);
    if (!row) continue;
    const r1 = row.getBoundingClientRect(), r0 = p === target && from ? from : b?.r;
    if (r0 && Math.abs(r0.top - r1.top) > 1 && !matchMedia("(prefers-reduced-motion: reduce)").matches)
      row.animate([{ transform: `translateY(${r0.top - r1.top}px)` }, { transform: "none" }], { duration: 280, easing: "cubic-bezier(.2,.7,.3,1)" });
    if (b && b.label !== p.label) {
      row.classList.add("p7-changed");
      row.querySelector(".p7-olbl")?.insertAdjacentHTML("afterend", `<span class="p7-was">was (${esc(b.label.split(".").pop())})</span>`);
    }
  }
  if (target) {
    $(`.p7-orow[data-k="${target.label}"]`)?.classList.add("p7-moved");
    for (const b of $$(`.ed-block[data-key="${target.label}"], .ed-block[data-ms="${target.label}"]`)) { b.classList.remove("p7-pulse"); void b.offsetWidth; b.classList.add("p7-pulse"); }
  }
  clearTimeout(p7Settle.t);
  p7Settle.t = setTimeout(() => { for (const el of $$(".p7-was")) el.remove(); for (const el of $$(".p7-changed, .p7-moved")) el.classList.remove("p7-changed", "p7-moved"); }, 2200);
}
p7Op = (orig => function (fn, opts = {}) {                   // (every change of the parts: settled so)
  const before = P7.on ? p7Snapshot() : null;
  const res = orig(fn, opts);
  if (res && before) {
    const target = (ED.q.parts || []).find(p => p.label === res) || null;
    p7Settle(before, target, opts.from || null);
  }
  return res;
})(p7Op);

// ---------- dragging a row: up or down for its place, a step left or right for its level (at most one deeper than
// the part above it, never past (A)). The rows open a gap where it will go, the gap shows the label it will have, the
// other rows the labels they will have (those that change marked). Anywhere on the row with a mouse; by the grip on
// the picked row with a finger ----------
function p7DragStart(key, ev) {
  if (ET) txEnd({ quiet: true });
  edPopClose();
  const tree = p7Tree(ED.q), at = p7Find(tree, key), sib = at.list[at.list.indexOf(at.n) + 1];
  const pane = $(".p7-leftp"), all = $$(".p7-orow[data-k]");
  const own = all.filter(el => el.dataset.k === key || el.dataset.k.startsWith(`${key}.`));
  const rows = all.filter(el => !own.includes(el)).map(el => ({ el, k: el.dataset.k, d: p7Depth(el.dataset.k), r: el.getBoundingClientRect(), lbl: el.querySelector(".p7-olbl") }));
  const h = own.reduce((a, el) => a + el.getBoundingClientRect().height, 0), first = own[0].getBoundingClientRect();
  const top0 = first.top, otop = $(".p7-orows").getBoundingClientRect().top;
  for (const el of own) el.classList.add("p7-lifted");       // (its rows taken out of the list, the others closing up)
  const place = document.createElement("div"); place.className = "p7-place"; place.innerHTML = `<span class="p7-placelbl"></span><span class="p7-placewhy"></span>`;
  $(".p7-orows")?.appendChild(place);
  $(".p7-orows").style.paddingBottom = `${first.height}px`;   // (room for the gap: the rows under it move down into it)
  const ghost = document.createElement("div"); ghost.className = "p7-ghost"; ghost.textContent = label(key);
  document.body.append(ghost);
  document.body.classList.add("p7-dragmode");
  for (const r of rows) if (r.r.top > top0) r.r = { ...r.r.toJSON(), top: r.r.top - h, bottom: r.r.bottom - h };   // (where they are with its rows out)
  P7.drag = { key, x0: ev.clientX, y0: ev.clientY, x: ev.clientX, y: ev.clientY, depth0: p7Depth(key), height: p7Height(at.n), next: sib?.p.label ?? null,
              step: 16, rows, own, place, ghost, otop, gap: first.height, scroll0: pane?.scrollTop || 0, pane, to: null, ok: false, at: null, from: first };
  p7DragAt(ev.clientX, ev.clientY);
  P7.drag.timer = setInterval(() => {                        // (near the sidebar's top or foot, it scrolls on)
    const D = P7.drag;
    if (!D || !D.pane) return;
    const r = D.pane.getBoundingClientRect(), v = D.y < r.top + 40 ? -10 : D.y > r.bottom - 40 ? 10 : 0;
    if (v) { D.pane.scrollBy(0, v); p7DragAt(D.x, D.y); }
  }, 30);
}
function p7DragAt(x, y) {
  const D = P7.drag, sc = (D.pane?.scrollTop || 0) - D.scroll0, rows = D.rows, gap = D.gap;
  if (!rows.length) return;
  let i = rows.findIndex((r, j) => y < (r.r.top + r.r.bottom) / 2 - sc + (D.at != null && j >= D.at ? gap : 0));
  if (i < 0) i = rows.length;
  const prev = rows[i - 1], next = rows[i];
  const max = prev ? Math.min(P7_MAX - D.height, prev.d + 1) : 0, min = next ? Math.min(next.d, max) : 0;
  const d = Math.max(min, Math.min(max, D.depth0 + Math.round((x - D.x0) / D.step)));
  let parent = null;
  if (d > 0 && prev) { parent = prev.k; while (p7Depth(parent) > d - 1) parent = p7Up(parent); }
  const before = next && next.d === d && p7Up(next.k) === parent ? next.k : null;
  const same = parent === p7Up(D.key) && before === D.next;
  const sig = `${i}|${d}`;
  if (sig !== D.sig) {                                       // (the place changed: the gap, the labels)
    D.sig = sig; D.at = i; D.to = { parent, before };
    const pv = same ? null : p7Preview(P7_OPS.moveTo(D.key, parent, before));
    D.ok = !!pv;
    rows.forEach((r, j) => {
      r.el.style.transform = j >= i ? `translateY(${gap}px)` : "";
      const now = pv?.map.get(r.k), short = `(${(now || r.k).split(".").pop()})`;
      r.lbl.textContent = short;
      r.el.classList.toggle("p7-relabel", !!now && now !== r.k);
    });
    const top = next ? next.r.top : prev.r.bottom;
    Object.assign(D.place.style, { top: `${top - D.otop}px`, height: `${gap}px`, paddingLeft: `${8 + d * 16}px` });
    D.place.querySelector(".p7-placelbl").textContent = same ? label(D.key) : pv ? label(pv.label) : "not here";
    D.place.querySelector(".p7-placewhy").textContent = same ? "where it is" : pv ? (pv.label === D.key ? "" : `was ${label(D.key)}`) : "three levels at most";
    D.place.classList.toggle("bad", !same && !pv);
  }
  Object.assign(D.ghost.style, { left: `${x + 14}px`, top: `${y + 10}px` });
}
document.addEventListener("pointerdown", ev => {
  if (!P7.on || state.page !== "edit" || ev.button > 0) return;
  const g = ev.target.closest?.("[data-p7-grip]");
  if (g) { ev.preventDefault(); ev.stopPropagation(); g.setPointerCapture?.(ev.pointerId); return p7DragStart(g.dataset.p7Grip, ev); }
  const row = ev.target.closest?.(".p7-orow[data-k]");       // (a row pressed anywhere, with a mouse: a drag once it moves)
  if (row && ev.pointerType === "mouse" && !ev.target.closest("button")) P7.press = { key: row.dataset.k, x: ev.clientX, y: ev.clientY };
}, true);
document.addEventListener("pointermove", ev => {
  const P = P7.press;
  if (P && !P7.drag && Math.hypot(ev.clientX - P.x, ev.clientY - P.y) > 5) { P7.press = null; p7DragStart(P.key, { clientX: P.x, clientY: P.y }); }
  const D = P7.drag;
  if (!D) return;
  D.x = ev.clientX; D.y = ev.clientY;
  p7DragAt(ev.clientX, ev.clientY);
});
const p7DragEnd = ev => {
  P7.press = null;
  const D = P7.drag;
  if (!D) return;
  P7.drag = null;
  clearInterval(D.timer);
  const from = D.place.getBoundingClientRect();
  D.place.remove(); D.ghost.remove();
  document.body.classList.remove("p7-dragmode");
  for (const r of D.rows) { r.el.style.transform = ""; r.el.classList.remove("p7-relabel"); r.lbl.textContent = `(${r.k.split(".").pop()})`; }
  for (const el of D.own) el.classList.remove("p7-lifted");
  const list = $(".p7-orows"); if (list) list.style.paddingBottom = "";
  const moved = Math.hypot(ev.clientX - D.x0, ev.clientY - D.y0) > 4;
  if (moved) P7.justDragged = true;
  if (ev.type === "pointerup" && moved && D.ok && D.to) p7Op(P7_OPS.moveTo(D.key, D.to.parent, D.to.before), { say: l => `Moved: it is ${label(l)} now`, from });
  else if (ev.type === "pointerup" && !moved) p7Pick(D.key);
};
document.addEventListener("pointerup", p7DragEnd);
document.addEventListener("pointercancel", p7DragEnd);
