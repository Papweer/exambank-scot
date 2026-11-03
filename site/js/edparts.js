// The question's parts (docs/site/editor.md, "Parts"): the sidebar's outline of them, a row a part (its label at its
// level in its level's colour, tree lines joining it to the part it is under, its marks), its tools on hover (on the
// picked row with a finger: move up, move down, out a level, in a level, a part after it, a sub-part under it, ⋯ for
// the rest), dragged up or down for its place and a step left or right for its level; the toolbar's Part, every place a
// part can go shown (in the sidebar on hover, on the page between the parts) for a click to put it there; and the
// rules every change of the parts follows, so labels, indents and marking rows are always as the papers print them.
// A change shows itself: rows slide to their new places, the part changed flashes (its sheet too) and every row whose
// label changed says for a moment what it was; while a part is dragged its gap shows the label it will have, and the
// other rows theirs.

const PT = { drag: null, press: null, folded: new Set(), justDragged: false, open: store.get("ed-parts", true) };
const PT_MAX = 2;                                            // the deepest level: (a), (i), (A)

// ---------- the rules every change of the parts follows: the tree changed, then every label, indent and marking label
// put right
// A part is a node {p, kids} of the tree (p: its part object, which carries its marks, details and what it depends
// on). The pieces and marking rows go with the part object they were made for (by its label before the change), so a
// part keeps its content wherever it goes. A marked part that gets its first sub-part is split: its part object (its
// text, marks, marking and details) becomes the new first sub-part, and a new lead-in with no text of its own takes
// its place, its label printed on that sub-part's first line, "(b) (i) …", as the papers print it.
const ptDepth = k => k.split(".").length - 1;
const ptUp = k => k.includes(".") ? k.slice(0, k.lastIndexOf(".")) : null;
function ptTree(q) {
  const nodes = new Map((q.parts || []).map(p => [p.label, { p, kids: [] }])), roots = [];
  for (const p of q.parts || []) (p.parent && nodes.has(p.parent) ? nodes.get(p.parent).kids : roots).push(nodes.get(p.label));
  return roots;
}
function ptFind(list, key, parent = null) {
  for (const n of list) {
    if (n.p.label === key) return { n, list, parent };
    const f = ptFind(n.kids, key, n);
    if (f) return f;
  }
  return null;
}
const ptHeight = n => n.kids.length ? 1 + Math.max(...n.kids.map(ptHeight)) : 0;   // (levels under it)
function ptLabels(roots) {                                   // part object -> the label its place gives it (each level lettered as the question's)
  const out = new Map(), had = [];
  (function seen(list) { for (const n of list) { if (n.p.label && !n.p.label.startsWith("+")) had.push(n.p.label); seen(n.kids); } })(roots);
  const name = partNamer(had);
  const walk = (list, up, d) => list.forEach((n, k) => { const l = up ? `${up}.${name(d, k)}` : name(0, k); out.set(n.p, l); walk(n.kids, l, d + 1); });
  walk(roots, null, 0);
  return out;
}

// The question's own indents, learnt from its pieces (the house grid where it has none at a level): per level, its
// text's left edge and its label's (the top level's label set from its left, the deeper ones right-aligned, as the
// papers set (i), (ii), (iii)); and where each level's label prints in the marking rows (its cell and place).
function ptGrid(q) {
  const st = q.style || {}, lw = l => CORE.layout.width([{ s: `(${l.split(".").pop()})` }], st);
  const T = [[], [], []], L = [[], [], []], R = [[], [], []];
  for (const [k, pc] of Object.entries(q.pieces || {})) {
    if (k === "stem") continue;
    for (const o of pc.objects || []) {
      if (o.t !== "slot" || o.k !== "label" || !o.part) continue;
      const d = ptDepth(o.part);
      if (d > PT_MAX) continue;
      L[d].push(o.x); R[d].push(o.x + lw(o.part));
      if (o.part === k) { const t = pc.objects.filter(x => x.t === "text" && x.x > o.x).sort((a, b) => a.x - b.x)[0]; if (t) T[d].push(t.x); }
    }
  }
  const med = a => a.length ? [...a].sort((x, y) => x - y)[a.length >> 1] : null;
  const t = T.map(med), l = L.map(med), r = R.map(med), step = [0, 30, 51];   // (the house grid: text at 48.6, 78.6, 99.6)
  const base = t[0] ?? (t[1] != null ? t[1] - 30 : t[2] != null ? t[2] - 51 : 48.6);
  for (let d = 0; d <= PT_MAX; d++) { t[d] ??= base + step[d]; r[d] ??= t[d] - 11.3; }
  l[0] ??= t[0] - 22.7;
  const ms = [null, null, null], top = new Map();            // per level: {c (its cell's column, or null outside a table), x, y};
  let num = null, line = (q.ms_style?.size || 11) * (q.ms_style?.lf || 1.16);   // a column's top: where its first label prints
  for (const row of Object.values(q.ms || {})) {
    const seen = (o, c) => {
      if (o.t !== "slot") return;
      if (o.k === "num" && !num) num = { c, x: o.x, y: o.y };
      if (o.k !== "label" || !o.part) return;
      const d = ptDepth(o.part);
      if (d <= PT_MAX && !ms[d]) ms[d] = { c, x: o.x };
      const ys = top.get(c) || []; ys.push(Math.round(o.y * 10) / 10); top.set(c, ys);
    };
    for (const o of row.objects || []) {
      seen(o, null);
      if (o.t === "table") for (const cell of o.cells) for (const ch of cell.children || []) seen(ch, cell.c);
    }
  }
  ms[0] ??= q.ms_grid?.ms[0] ?? null;                        // (a new question's first parts: the course's grid, bkNew's)
  num ??= q.ms_grid?.num ?? null;
  for (let d = 1; d <= PT_MAX; d++) ms[d] ??= q.ms_grid?.ms[d] ?? (ms[d - 1] && { ...ms[d - 1] });
  const mode = ys => { const n = new Map(); for (const y of ys) n.set(y, (n.get(y) || 0) + 1); return [...n].sort((a, b) => b[1] - a[1] || a[0] - b[0])[0][0]; };
  for (const at of ms) if (at) at.y = top.has(at.c) ? Math.min(...(top.get(at.c)).filter(y => y >= mode(top.get(at.c)) - 0.5)) : at.y ?? 4;
  return { t, l, r, lw, ms, num, line };
}
const ED_WORDS_COL = 60;                                     // pt: a scheme's column this wide holds words (narrower: a number's, a label's, a mark bullet's)
const ptLabelX = (g, key) => ptDepth(key) === 0 ? g.l[0] : g.r[ptDepth(key)] - g.lw(key);

// A new part's piece: its label (placed by ptApply), a text to type in at its level's indent, its marks; and its
// marking row: an empty row of the grid the scheme's other rows are ruled in (its label and marks placed by ptApply)
function ptNewPiece(next, w) {
  return { w, h: 13.29, objects: [{ id: next(), t: "text", x: 0, y: 0, w: 300, paras: [{ runs: [] }] }, { id: next(), t: "slot", k: "marks", part: "+", x: w, y: 0 }], _fresh: true };
}
// The row a new one is ruled from: a marking row in a table, the one printing most of the number, a label and the marks (a
// course's tables differ from row to row, so a new row takes all its columns from this one row)
const ptSlotIn = (row, k) => row.objects.find(o => o.t === "table")?.cells.flatMap(c => (c.children || []).filter(o => o.t === "slot" && o.k === k).map(o => ({ ...o, c: c.c }))) || [];
const ptRowNum = row => ptSlotIn(row, "num").find(o => o.c === 0);   // (a question's number, in the first column: a "1." further in is a list's)
const ptRowScore = row => (ptSlotIn(row, "marks").length ? 1 : 0) + (ptRowNum(row) ? 1 : 0) + (ptSlotIn(row, "label").length ? 1 : 0);
function ptModelRow(q) {
  const rows = Object.values(q.ms || {}).filter(m => m.objects?.some(o => o.t === "table"));
  return rows.reduce((best, r) => !best || ptRowScore(r) > ptRowScore(best) ? r : best, null);
}
const ptRowGrid = row => {                                   // where it prints its number and labels, by level
  const at = o => o && { c: o.c, x: o.x, y: Math.min(o.y, 4.3) }, labels = ptSlotIn(row, "label"), num = at(ptRowNum(row)) || { c: 0, x: 4, y: 4.3 };
  const ms = [0, 1, 2].map(d => at(labels.find(o => o.part && ptDepth(o.part) === d)) || null);
  ms[0] ??= { ...num, c: num.c + 1 };                        // (a course whose rows print no label, N5 History's: the column after the number)
  return { num, ms };
};
function ptNewRow(q, next) {
  const rp = ptModelRow(q);
  const t = rp?.objects.find(o => o.t === "table"), h = 40;
  if (!t) { const w = Object.values(q.ms || {})[0]?.w ?? 510; return { w, h, marks: "", objects: [{ id: next(), t: "text", x: 6, y: 4, w: w - 12, paras: [{ runs: [] }] }] }; }
  const mk = t.cells.find(c => (c.children || []).some(o => o.t === "slot" && o.k === "marks")), ms = mk?.children.find(o => o.t === "slot" && o.k === "marks");
  const cells = t.cols.map((w, c) => {                       // (a text to type in in each column of words: the answers, the additional guidance)
    const like = t.cells.filter(x => x.c === c).flatMap(x => x.children || []).find(o => o.t === "text"), x = like?.x ?? 4;
    return { r: 0, c, children: mk && c === mk.c ? [{ id: next(), t: "slot", k: "marks", part: "+", x: ms.x, y: Math.min(ms.y, 4) }]
      : w < ED_WORDS_COL ? [] : [{ id: next(), t: "text", x, y: Math.min(like?.y ?? 4, 4), w: w - 2 * x, paras: [{ runs: [] }] }] };
  });
  return { w: rp.w, h, marks: "", objects: [{ id: next(), t: "table", x: t.x, y: 0, w: sum(t.cols), cols: [...t.cols], rows: [h], cells }] };
}
function ptFresh(q, ids = null) {                            // a new part object, with its piece and marking row to come (ids: another's, made with it)
  let n = edMaxId(q);
  const next = ids || (() => `o${++n}`), w = Math.max(...Object.entries(q.pieces).filter(([k]) => k !== "stem").map(([, p]) => p.w), q.pieces.stem?.w || 0) || 457.9;
  const p = { label: "+", marks: null, space: 150, meta: {} };   // (its marks to give: one of the things to finish)
  p._piece = ptNewPiece(next, w); p._ms = ptNewRow(q, next);
  p._next = next;
  return p;
}

// The tree written back into the question: every part lettered from its place; pieces and marking rows renamed with
// their part objects; a part that changed level moved to its level's indent (its text and drawings, its marks left at
// the column's edge); every part label placed again: a part's on its piece's first line, and a lead-in's with no piece
// on the first line of the first piece under it, in its level's place; in the marking rows the same, each label in
// its level's cell (two in one cell set one under the other), the question's number in the first row. Only the parts'
// frames are written: every other frame (the stem, a source, the row of a question marked whole) stays as it was but
// for the part it names. A part printed in another's frame (`same`) points at that frame by its new key, and that frame
// prints its label too; the frame of a part gone goes to the first part printed in it
function ptApply(q, roots) {
  const g = ptGrid(q), was = new Map((q.parts || []).map(p => [p, p.label])), now = ptLabels(roots);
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
    return o && m?.has(o) && o.split(".").pop() === l.split(".").pop() && ptDepth(o) === ptDepth(l) ? m.get(o) : null;
  };
  const flat = [];
  const walk = (list, up) => list.forEach(n => { flat.push([n, up]); walk(n.kids, n); });
  walk(roots, null);
  const owned = new Set(was.values()), others = fs => Object.fromEntries(Object.entries(fs || {}).filter(([k]) => !owned.has(k)));
  const pieces = others(q.pieces), ms = others(q.ms);
  for (const [n] of flat) {
    const p = n.p, old = was.get(p), lbl = now.get(p), d = ptDepth(lbl);
    let pc = p._piece || (old != null ? q.pieces[old] : null), row = p._ms || (old != null ? q.ms?.[old] : null);
    if (pc?.objects && old != null && !p._piece && ptDepth(old) !== d) {   // (a part moved to another level: its text to that level's indent)
      const lbl = pc.objects.find(o => o.t === "slot" && o.k === "label" && o.part === old);
      const own = pc.objects.filter(o => o.t === "text" && (!lbl || o.x > lbl.x)).sort((a, b) => a.x - b.x)[0];
      const dx = g.t[d] - (own ? own.x : g.t[ptDepth(old)]);
      pc.objects = pc.objects.map(o => o.t === "slot" && o.k === "marks" ? o : { ...o, x: round2(o.x + dx), ...(o.t === "text" ? { w: Math.max(60, round2(o.w - dx)) } : {}) });
    }
    if (pc?._fresh) { const tx = pc.objects.find(o => o.t === "text"); tx.x = g.t[d]; tx.w = round2(pc.w - g.t[d] - 30); delete pc._fresh; }
    if (pc) pieces[lbl] = pc;
    if (row) ms[lbl] = row;
    p.label = lbl;
    if (n.kids.length) p.marks = null;
    const up = flat.find(([m]) => m === n)[1];
    if (up) p.parent = now.get(up.p); else delete p.parent;
    for (const f of ["_piece", "_ms", "_next"]) delete p[f];
  }
  for (const [fs, old] of [[pieces, q.pieces], [ms, q.ms || {}]]) {   // (`same`: the frame it names by its new key)
    const heir = new Map();                                  // (a frame whose part is gone: the key of the first part printed in it)
    for (const [k, f] of Object.entries(fs)) {
      if (f.same == null) continue;
      const to = owned.has(f.same) ? map.get(f.same) ?? heir.get(f.same) : f.same;
      if (to != null) { fs[k] = { ...f, same: to }; continue; }
      const { same, ...rest } = f;
      if (!old[same]?.objects) continue;
      fs[k] = { ...rest, ...old[same], objects: ptDropSlots(old[same].objects, o => o.part === same) };
      printed.set(fs[k], printed.get(old[same]));            // (its labels where they printed)
      heir.set(same, k);
    }
  }
  q.parts = flat.map(([n]) => n.p);
  if (q.alternatives) {                                      // (an either/or's: those still parts of their own)
    const alts = q.alternatives.map(a => map.get(a)).filter(l => l && !l.includes("."));
    if (alts.length > 1) q.alternatives = alts; else delete q.alternatives;
  }
  for (const p of q.parts) if (p.depends_on) {
    p.depends_on = p.depends_on.map(l => map.get(l)).filter(l => l && l !== p.label);
    if (!p.depends_on.length) { delete p.depends_on; delete p.given; }
  }
  const retarget = list => { for (const o of list || []) {     // (every slot's part, by the label it had)
    if (o.t === "slot" && o.part) o.part = o.part === "+" ? null : map.get(o.part) ?? null;
    retarget(edKids(o));
  } };
  const order = q.parts.map(p => p.label), lead = new Set(q.parts.filter(p => order.some(l => l.startsWith(`${p.label}.`))).map(p => p.label));
  for (const f of Object.values(pieces)) if (f.part != null && owned.has(f.part)) { const to = map.get(f.part); if (to) f.part = to; else delete f.part; }   // (a source a part names: that part's)
  for (const [k, pc] of Object.entries(pieces)) { retarget(pc.objects); if (order.includes(k)) for (const o of pc.objects || []) if (o.t === "slot" && o.k === "marks" && o.part == null) o.part = k; }   // (the text's: the question's own)
  for (const [k, row] of Object.entries(ms)) { retarget(row.objects); const own = list => { for (const o of list) { if (o.t === "slot" && o.k === "marks" && o.part == null) o.part = k; own(edKids(o) || []); } }; own(row.objects || []); }
  q.pieces = pieces; q.ms = ms;
  // the labels each piece prints: its own, and those of the lead-ins with no piece of their own it is the first under
  const prints = (has, k) => {
    const out = [];
    for (let a = ptUp(k); a && !has[a] && order.find(l => l.startsWith(`${a}.`) && has[l]) === k; a = ptUp(a)) out.unshift(a);
    if (has[k]) out.push(k);
    return out;
  };
  const printsIn = (has, k) => order.filter(l => l === k || has[l]?.same === k).flatMap(l => prints(has, l));   // (and those printed in it)
  for (const [k, pc] of Object.entries(pieces)) {
    if (!order.includes(k) || !pc.objects) continue;
    pc.objects = pc.objects.filter(o => !(o.t === "slot" && o.k === "label"));
    pc.objects.unshift(...printsIn(pieces, k).map(l => { const was = asBefore(pc, l)?.[0];
      return { id: `${k}-l-${l}`, t: "slot", k: "label", part: l, x: was ? was.x : round2(ptLabelX(g, l)), y: was ? was.y : 0 }; }));
    if (!lead.has(k) && !pc.objects.some(o => o.t === "slot" && o.k === "marks")) pc.objects.push({ id: `${k}-m`, t: "slot", k: "marks", part: k, x: pc.w, y: 0 });
    if (lead.has(k)) pc.objects = pc.objects.filter(o => !(o.t === "slot" && o.k === "marks"));
  }
  let first = !(ms.q?.objects || []).some(function has(o) { return o.t === "slot" && o.k === "num" || (edKids(o) || []).some(has); });
  for (const k of CORE.scheme.schemeRows(q)) {
    if (k === "q") continue;                                 // (a row for the whole question: as it is)
    const row = ms[k];
    row.objects = ptNoSlots(row.objects, ["label", "num"]);
    const tbl = row.objects.find(o => o.t === "table");
    const put = (slot, at0) => {
      const was = asBefore(row, slot.k === "num" ? null : slot.part) || (slot.k === "num" && printed.get(row)?.get("#")) || null;
      const at = was ? { c: was[1], x: was[0].x, y: was[0].y, kept: true } : at0;
      if (at.c != null && tbl) {
        let cell = tbl.cells.find(c => c.r === 0 && c.c === at.c);
        if (!cell) tbl.cells.push(cell = { r: 0, c: at.c, children: [] });
        const under = at.kept ? 0 : (cell.children || []).filter(o => o.t === "slot" && (o.k === "label" || o.k === "num") && Math.abs(o.x - at.x) < 12).length;
        (cell.children ||= []).push({ ...slot, x: at.x, y: round2(at.y + under * g.line) });
      } else row.objects.push({ ...slot, x: at.x, y: at.y });
    };
    if (first && g.num) put({ id: `${k}-n`, t: "slot", k: "num" }, g.num);
    for (const l of printsIn(ms, k)) { const at = g.ms[Math.min(ptDepth(l), PT_MAX)]; if (at) put({ id: `${k}-ml-${l}`, t: "slot", k: "label", part: l }, at); }
    first = false;
  }
  let n = edMaxId(q);                                        // (the slots made here take ids of the question's kind)
  const ids = list => { for (const o of list || []) { if (/-(l|m|n|ml)-?/.test(o.id) && !/^o\d+$/.test(o.id)) o.id = `o${++n}`; ids(edKids(o)); } };
  for (const pc of Object.values(pieces)) ids(pc.objects);
  for (const row of Object.values(ms)) ids(row.objects);
  dtDerive(q);
  return map;
}

// A change of the parts, one undo step (fn: one of PT_OPS, or a refusal's words); it returns the label the part it is
// about has now, which is picked, shown, and settled into place (from: where a dragged part was let go)
function ptOp(fn, { say = null, pick = true, from = null } = {}) {
  if (ET) txEnd({ quiet: true });
  ED.sels = []; ED.inside = null; ED.tbSel = null;
  const before = ptSnapshot();
  let res = null, refused = null, said = null;
  edChange(q => {
    const whole = ptWhole(q), roots = ptTree(q), r = fn(q, roots);
    if (typeof r === "string") { refused = r; return; }
    if (whole && roots.length) ptToParts(q, roots);          // (a part added to a question of none: its marking the part's)
    ptApply(q, roots);
    if (whole && roots.length) ptFoldStem(q);                // (its text not typed yet: a line to add it, as a lead-in's)
    res = r?.p ? r.p.label : null;
    said = r?.whole || null;
  });
  if (refused) return toast(refused);
  if (said) toast(said, edUndoThis());
  if (pick && res) { ED.part = res; ptShow(res); }
  if (say && res) toast(say(res), edUndoThis());
  edPanels(); edRefreshChrome();
  if (res) ptSettle(before, (ED.q.parts || []).find(p => p.label === res) || null, from);
  return res;
}
function ptSplit(n) {                                        // a marked part getting its first sub-part: it becomes its (i)
  return { p: { label: "+lead", marks: null, meta: {} }, kids: [{ p: n.p, kids: [] }] };
}
const ptAddBeside = (key, after) => (q, roots) => { const at = ptFind(roots, key), p = ptFresh(q), n = { p, kids: [] }; at.list.splice(at.list.indexOf(at.n) + after, 0, n); return n; };
const ptDropSlots = (list, drop) => list.filter(o => !(o.t === "slot" && drop(o))).map(o => o.children ? { ...o, children: ptDropSlots(o.children, drop) }
  : o.cells ? { ...o, cells: o.cells.map(c => ({ ...c, children: ptDropSlots(c.children || [], drop) })) } : o);   // (in groups and table cells too)
const ptNoSlots = (list, kinds) => list.filter(o => !(o.t === "slot" && kinds.includes(o.k))).map(o => o.t === "table" ? { ...o, cells: o.cells.map(c => ({ ...c, children: ptNoSlots(c.children || [], kinds) })) } : o);   // (in a table's cells too)
const PT_OPS = {
  whole: key => (q, roots) => roots.length === 1 && !roots[0].kids.length && roots[0].p.label === key ? ptToWhole(q, roots, roots[0].p) : "Only a question's one part can be the question itself",
  addEnd: () => (q, roots) => { const p = ptFresh(q), n = { p, kids: [] }; roots.push(n); return n; },
  addParts: () => (q, roots) => { const a = ptFresh(q), b = ptFresh(q, a._next), n = { p: a, kids: [] }; roots.push(n, { p: b, kids: [] }); return n; },   // (a question of none: one part alone would be no parts)
  addAfter: key => ptAddBeside(key, 1),
  addBefore: key => ptAddBeside(key, 0),
  addSub: key => (q, roots) => {
    const at = ptFind(roots, key);
    if (ptDepth(key) >= PT_MAX) return "Three levels at most: (a), (i), (A)";
    const p = ptFresh(q), n = { p, kids: [] };
    if (at.n.kids.length) { at.n.kids.push(n); return n; }
    const lead = ptSplit(at.n);
    at.list.splice(at.list.indexOf(at.n), 1, lead);
    lead.kids.push(n);
    return n;
  },
  indent: key => (q, roots) => {                             // in a level: a sub-part of the part before it
    const at = ptFind(roots, key), i = at.list.indexOf(at.n);
    if (i === 0) return "It needs a part before it to go under";
    if (ptDepth(key) + 1 + ptHeight(at.n) > PT_MAX) return "Three levels at most: (a), (i), (A)";
    const prev = at.list[i - 1];
    at.list.splice(i, 1);
    if (prev.kids.length) { prev.kids.push(at.n); return at.n; }
    const lead = ptSplit(prev);
    at.list.splice(at.list.indexOf(prev), 1, lead);
    lead.kids.push(at.n);
    return at.n;
  },
  outdent: key => (q, roots) => {                            // out a level: after the part it was under (those after it stay there)
    const at = ptFind(roots, key);
    if (!at.parent) return "It is a part of its own already";
    const up = ptFind(roots, at.parent.p.label);
    at.list.splice(at.list.indexOf(at.n), 1);
    up.list.splice(up.list.indexOf(up.n) + 1, 0, at.n);
    if (!up.n.kids.length && !q.pieces[up.n.p.label]) up.list.splice(up.list.indexOf(up.n), 1);   // (a lead-in left with nothing: gone)
    return at.n;
  },
  move: (key, d) => (q, roots) => {                          // up or down among its own level
    const at = ptFind(roots, key), i = at.list.indexOf(at.n);
    if (i + d < 0 || i + d >= at.list.length) return d < 0 ? "It is the first at its level" : "It is the last at its level";
    [at.list[i], at.list[i + d]] = [at.list[i + d], at.list[i]];
    return at.n;
  },
  moveTo: (key, parentKey, beforeKey) => (q, roots) => {   // (a drag: under a part or at the top level, before a part or last)
    const at = ptFind(roots, key), from = at.parent;
    if (parentKey && (parentKey === key || parentKey.startsWith(`${key}.`))) return "A part cannot go inside itself";
    if ((parentKey ? ptDepth(parentKey) + 1 : 0) + ptHeight(at.n) > PT_MAX) return "Three levels at most: (a), (i), (A)";
    const before = beforeKey && beforeKey !== key ? ptFind(roots, beforeKey)?.n : null;
    at.list.splice(at.list.indexOf(at.n), 1);
    let list = roots;
    if (parentKey) {
      const into = ptFind(roots, parentKey);
      if (into.n.kids.length) list = into.n.kids;
      else { const lead = ptSplit(into.n); into.list.splice(into.list.indexOf(into.n), 1, lead); list = lead.kids; }   // (into a marked part: it is split)
    }
    const j = before ? list.indexOf(before) : -1;
    list.splice(j < 0 ? list.length : j, 0, at.n);
    if (from && !from.kids.length && !q.pieces[from.p.label]) { const up = ptFind(roots, from.p.label); if (up) up.list.splice(up.list.indexOf(up.n), 1); }   // (a lead-in left with nothing: gone)
    return at.n;
  },
  remove: key => (q, roots) => {
    const at = ptFind(roots, key);
    const leaves = [];
    const walk = list => list.forEach(n => n.kids.length ? walk(n.kids) : leaves.push(n));
    walk(roots);
    if (leaves.every(n => n === at.n || ptFind(at.n.kids, n.p.label))) return ptToWhole(q, roots, null);   // (its last: a question of no parts)
    const i = at.list.indexOf(at.n);
    at.list.splice(i, 1);
    let gone = false;
    if (at.parent && !at.parent.kids.length && !q.pieces[at.parent.p.label]) { const up = ptFind(roots, at.parent.p.label); if (up) { up.list.splice(up.list.indexOf(up.n), 1); gone = true; } }
    return at.list[Math.min(i, at.list.length - 1)] || (!gone && at.parent) || roots[0];
  },
  duplicate: key => (q, roots) => {                          // a copy after it, its sub-parts too
    const at = ptFind(roots, key);
    let n = edMaxId(q);
    const next = () => `o${++n}`;
    const copy = node => {
      const p = JSON.parse(JSON.stringify(node.p)), old = node.p.label;
      const mine = list => { for (const o of list || []) { if (o.t === "slot" && o.part === old) o.part = `+${old}`; mine(edKids(o)); } };
      const frame = fs => fs?.[old]?.same == null ? fs?.[old]   // (one printed in another's frame: a copy of that frame, with its own slots only)
        : fs[fs[old].same]?.objects && { ...fs[fs[old].same], objects: ptDropSlots(fs[fs[old].same].objects, o => o.part && o.part !== old) };
      if (frame(q.pieces)) { p._piece = JSON.parse(JSON.stringify(frame(q.pieces))); ptReId(p._piece.objects, next); mine(p._piece.objects); }
      if (frame(q.ms)) { p._ms = JSON.parse(JSON.stringify(frame(q.ms))); ptReId(p._ms.objects, next); mine(p._ms.objects); }
      p.label = `+${old}`;
      return { p, kids: node.kids.map(copy) };
    };
    const c = copy(at.n);
    at.list.splice(at.list.indexOf(at.n) + 1, 0, c);
    return c;
  },
};
function ptReId(list, next) { for (const o of list || []) { o.id = next(); ptReId(edKids(o), next); } }
function ptShow(key) {                                       // a part's sheets brought into view
  $(`.ed-block[data-key="${key}"]`)?.scrollIntoView({ block: "nearest", behavior: smooth() });
}

// ---------- which part: a frame's, the one worked on ----------
function ptPartOfFk(fk) { const [kind, key] = edSplit(fk || ""); return key === "q" || key === "stem" ? (kind === "ms" && key !== "q" ? key : "q") : key || null; }
const ptCur = () => ED.part || (ED.sels[0] ? ptPartOfFk(ED.sels[0].fk) : null);
const ptMcq = () => ED.q?.type === "mcq";
const ptParts = () => (ED.q?.parts || []).map(p => p.label);
const ptLead = k => ptParts().some(l => l.startsWith(`${k}.`));
const ptSum = k => sum((ED.q.parts || []).filter(x => x.label.startsWith(`${k}.`) && x.marks != null), x => x.marks);
const ptCarried = key => {                                   // (the lead-ins with no piece of their own whose labels this piece prints)
  const out = [];
  if (key !== "stem") for (let a = ptUp(key); a && !ED.q.pieces[a]; a = ptUp(a)) if (ptParts().find(l => l.startsWith(`${a}.`) && ED.q.pieces[l]) === key) out.unshift(a);
  return out;
};
// a piece's name over it, a click on it picking the part (a lead-in whose label it prints, before it)
function ptCaption(key) {
  const part = ED.q.parts?.find(p => p.label === key), name = key === "stem" ? (ptMcq() ? "Question" : "Question text") : label(key);
  return `${ptCarried(key).map(a => `<button class="ed-cname lead" data-pt="pick" data-k="${a}" title="${label(a)}: a lead-in, its label printed here">${esc(label(a))}</button>`).join("")}<button class="ed-cname" data-pt="pick" data-k="${key === "stem" ? "q" : key}"><b>${esc(name)}</b></button>${part?.marks != null ? `<span>${plural(part.marks, "mark")}</span>` : ""}${part ? `<span class="ed-oacts" data-k="${key}"></span>` : ""}`;   // (a part's: the sidebar row's tools, on hover)
}
function ptMark() {                                          // the part worked on: lit on the page and in the sidebar
  if (!ED.q) return;
  const cur = ptCur(), on = k => cur && cur !== "q" && (k === cur || k.startsWith(`${cur}.`));
  for (const b of $$(".ed-block[data-key], .ed-block[data-ms]")) b.classList.toggle("ed-on", !!on(b.dataset.key || b.dataset.ms));
  for (const r of $$(".ed-orow[data-k]")) r.setAttribute("aria-selected", String(r.dataset.k === cur));
  $(".ed-orow[data-stem]")?.setAttribute("aria-selected", String(cur === "q"));
  for (const r of $$(".ed-dt tr[data-k]")) r.classList.toggle("on", r.dataset.k === cur);
  const sel = $(`.ed-orow[data-k="${cur}"]`), bar = $(`.ed-block[data-key="${cur}"] > .ed-plabel`);
  if (sel) ptActs(sel);
  if (bar) ptActs(bar, true);
}

// ---------- a question's text and a question of no parts (the maintainer, 2026-10-29) ----------
// A written question's text is optional where it has parts: with none, its number prints on its first part's line,
// "1. (a) …", as Higher Computing Science 2026's Q1; the editor shows a line to add it (edCanvas: data-pt="stem"), and
// one left empty is folded away on saving (ptFoldStem). A question of no parts is its text alone, its marks, marking,
// space and details its own (as the bank's whole questions): made from its one part (Make it the question itself:
// PT_OPS.whole) or by deleting its last part; a part added to it takes its marking over (ptToParts).
const ptWhole = q => q.type !== "mcq" && !(q.parts || []).length;
const ptNumIn = list => { for (const o of list || []) if (o.t === "slot" && o.k === "num") return [list, o]; return null; };
function ptAddStem() {                                       // a text for the question, its number moved to it; typed in at once
  if (!ED.q || ED.q.pieces.stem || ptMcq()) return;
  let id = null;
  edChange(q => {
    let n = edMaxId(q);
    const first = orderedPieces(q).find(([k]) => !k.startsWith("source:"))?.[1], found = first && ptNumIn(first.objects), x = ptLabelX(ptGrid(q), "a");
    const num = found ? found[1] : { id: `o${++n}`, t: "slot", k: "num", x: 3.39, y: 0 };
    if (found) found[0].splice(found[0].indexOf(num), 1);
    id = `o${++n}`;
    q.pieces = { stem: { w: first?.w ?? 457.9, h: 13.29, objects: [{ ...num, y: 0 }, { id, t: "text", x, y: 0, w: round2((first?.w ?? 457.9) - x - 30), paras: [{ runs: [] }] }] }, ...q.pieces };
  });
  edPanels(); edRefreshChrome();
  txBegin({ fk: "q:stem", id }, null);
}
// A lead-in's text, over the parts under it: its label moved to it from the first of them; typed in at once. Left empty it
// is folded away, the label back on that part's line (ptFoldLead)
function ptAddLead(k) {
  if (!ED.q || ED.q.pieces[k]) return;
  if (ET) txEnd({ quiet: true });
  let id = null;
  edChange(q => {
    let n = edMaxId(q);
    const pc = ptNewPiece(() => `o${++n}`, Math.max(...Object.values(q.pieces).map(p => p.w)));
    pc.objects = pc.objects.filter(o => o.t === "text");
    id = pc.objects[0].id;
    q.pieces[k] = pc;
    ptApply(q, ptTree(q));
  });
  edPanels(); edRefreshChrome();
  txBegin({ fk: `q:${k}`, id }, null);
}
function ptFoldLead(q, key) {
  const pc = q.pieces?.[key];
  if (!pc || key === "stem" || !(q.parts || []).some(p => p.label.startsWith(`${key}.`))) return false;
  if (!(pc.objects || []).every(o => o.t === "slot" || (o.t === "text" && !txHasText(o)))) return false;
  delete q.pieces[key];
  ptApply(q, ptTree(q));
  return true;
}
function ptFoldStem(q) {                                     // a question's text left empty, where it has parts: folded away, its
  const stem = q.pieces?.stem;                               //  number on its first part's line -> whether it was
  if (!stem || ptWhole(q) || q.type === "mcq") return false;
  if (!(stem.objects || []).every(o => (o.t === "slot" && o.k === "num") || (o.t === "text" && !txHasText(o)))) return false;
  const num = ptNumIn(stem.objects)?.[1], first = orderedPieces(q).find(([k]) => k !== "stem" && !k.startsWith("source:"))?.[1];
  if (!first) return false;
  if (num) { const lbl = first.objects.find(o => o.t === "slot" && o.k === "label"); first.objects.unshift({ ...num, y: lbl ? lbl.y : 0 }); }
  delete q.pieces.stem;
  return true;
}
// The question of no parts made from its parts (part: the one made the question itself, its text under the question's,
// its label gone; else the last deleted, its content with it): a text made where it has none, its marks slot, and its
// marking row, kept from that part or made
function ptToWhole(q, roots, part) {
  let n = edMaxId(q);
  const next = () => `o${++n}`, pc = part && q.pieces[part.label], row = part && q.ms?.[part.label];
  const keep = list => ptNoSlots(list, ["label"]);
  let stem = q.pieces.stem;
  if (pc) {                                                  // (its text under the question's, a piece's gap between them, at
    const own = pc.objects.filter(o => o.t === "text").sort((a, b) => a.x - b.x)[0], lbl = pc.objects.find(o => o.t === "slot" && o.k === "label");   //  its indent)
    const to = stem?.objects.filter(o => o.t === "text").sort((a, b) => a.x - b.x)[0]?.x ?? lbl?.x ?? own?.x ?? 0, dx = own ? to - own.x : 0;
    const objs = keep(pc.objects || []).map(o => o.t === "slot" && (o.k === "marks" || o.k === "num") ? o
      : { ...o, x: round2(o.x + dx), ...(o.t === "text" ? { w: round2(o.w - dx) } : {}) });
    if (stem) { const dy = stem.h + 9; stem.objects.push(...objs.map(o => ({ ...o, y: round2(o.y + dy) }))); stem.h = dy + pc.h; stem.w = Math.max(stem.w, pc.w); }
    else q.pieces.stem = stem = { ...pc, objects: objs };
  } else if (!stem) {                                        // (no text left: one made, the number kept)
    const old = Object.values(q.pieces).map(p => ptNumIn(p.objects)?.[1]).find(Boolean), w = Object.values(q.pieces)[0]?.w ?? 457.9, x = ptLabelX(ptGrid(q), "a");
    q.pieces.stem = stem = { w, h: 13.29, objects: [{ ...(old || { t: "slot", k: "num", x: 3.39 }), id: next(), y: 0 }, { id: next(), t: "text", x, y: 0, w: round2(w - x - 30), paras: [{ runs: [] }] }] };
  }
  if (!stem.objects.some(o => o.t === "slot" && o.k === "marks")) stem.objects.push({ id: next(), t: "slot", k: "marks", part: null, x: stem.w, y: Math.max(0, stem.h - 13.29) });
  const rest = row ? { ...row, objects: keep(row.objects) } : ptNewRow(q, next);
  if (!ptNumIn(rest.objects) && !(rest.objects.find(o => o.t === "table")?.cells || []).some(c => ptNumIn(c.children))) {   // (the number in its row)
    const at = ptGrid(q).num, tbl = rest.objects.find(o => o.t === "table"), cell = at?.c != null && tbl?.cells.find(c => c.r === 0 && c.c === at.c);
    if (cell) (cell.children ||= []).push({ id: next(), t: "slot", k: "num", x: at.x, y: at.y });
  }
  (q.ms ||= {}).q = rest;
  q.marks = part?.marks || 0;
  q.space = part?.space ?? (roots.flatMap(function leaves(r) { return r.kids.length ? r.kids.flatMap(leaves) : [r.p]; })[0]?.space ?? 150);
  const m = q.meta ||= {}, pm = part?.meta || {};             // (its details the question's: its topic and skills, kind, …)
  m.topics = [pm.topic, ...(pm.skills || [])].filter(Boolean);
  for (const f of ["kind", "formulas", "routine", "challenging"]) if (pm[f] != null) m[f] = pm[f]; else if (part) delete m[f];
  roots.length = 0;
  return { whole: part ? `${label(part.label)} is the question itself now: no parts` : "The last part deleted: the question has no parts now, its text the whole question" };
}
function ptToParts(q, roots) {                               // the first part of a question of none: its marks, marking, space and details
  const p = roots.flatMap(function leaves(r) { return r.kids.length ? r.kids.flatMap(leaves) : [r]; })[0]?.p, m = q.meta || {};
  if (!p) return;
  if (q.ms?.q) { p._ms = q.ms.q; delete q.ms.q; }
  p.marks = q.marks || null;
  if (q.space != null) { p.space = q.space; delete q.space; }
  p.meta = { topic: (m.topics || []).find(t => !dtIsSkill(t)) ?? null, skills: (m.topics || []).filter(dtIsSkill), ...Object.fromEntries(["kind", "formulas", "routine", "challenging"].filter(f => m[f] != null).map(f => [f, m[f]])) };
  const stem = q.pieces.stem;                                // (the question's marks now its part's)
  if (stem) stem.objects = stem.objects.filter(o => !(o.t === "slot" && o.k === "marks"));
}

// ---------- the sidebar: the outline ----------
function ptSideHtml() {
  const q = ED.q;
  if (!PT.open && ($("#app")?.clientWidth || innerWidth) >= 900) return `<button class="ed-rail" data-pt="side" title="Show the parts">${icon("right")}<span>Parts</span></button>`;   // (folded away; a narrow screen's drawer is never)
  const marked = (q.parts || []).filter(p => p.marks != null), total = marked.length ? partsMarks(q, marked) : q.marks || 0;   // (no parts: its own; either/or: one alternative's)
  const head = `<div class="ed-ohead"><span class="ed-otitle">Parts</span>${ptMcq() ? "" : `<span class="ed-ototal">${plural(total, "mark")}</span>`}<span class="grow"></span>
    <span class="ed-ohelp" title="Point at a row for its tools. Drag a row: up or down for its place, left or right for its level. Keys on a row: Alt+↑ ↓ move it, Alt+← → change its level. Right click for its menu.">${icon("help")}</span>${iconbtn("left", "Fold the sidebar away", 'data-pt="side"', "ed-ofoldside")}${iconbtn("x", "Close", 'data-ed="drawer" data-v=""', "ed-oclose")}</div>`;
  const qrow = `<div class="ed-orow ed-oq" role="treeitem" aria-level="1" data-stem="1" aria-selected="${ptCur() === "q"}" tabindex="0"><span class="ed-olbl">Question</span><span class="ed-omarks">${ptMcq() ? "1" : ptWhole(q) ? q.marks || "–" : ""}</span></div>`;
  if (ptMcq()) return `${head}<div class="ed-orows" role="tree" aria-label="Parts">${qrow}</div>`;
  const cur = ptCur(), parts = q.parts || [], hidden = k => [...PT.folded].some(f => k.startsWith(`${f}.`));
  const kids = new Map();
  for (const p of parts) { const u = ptUp(p.label); kids.set(u, [...(kids.get(u) || []), p.label]); }
  const lastOf = k => (kids.get(ptUp(k)) || []).at(-1) === k;
  const shown = parts.filter(p => !hidden(p.label));
  let rows = "";
  shown.forEach((p, i) => { if (ED.placing) rows += ptGapHtml(shown[i - 1]?.label || null, p.label); rows += ptRowHtml(p, cur, lastOf); });
  if (ED.placing) rows += ptGapHtml(shown.at(-1)?.label || null, null);
  return `${head}<div class="ed-orows" role="tree" aria-label="Parts">${qrow}${rows}</div>
    ${ptWhole(q) ? `<button class="ed-oaddrow" data-pt="op" data-op="parts" title="Parts (a) and (b)">${icon("plus")}<span>Add parts</span></button>`
      : `<button class="ed-oaddrow" data-pt="op" data-op="end" title="A new part at the end">${icon("plus")}<span>Add a part at the end</span></button>`}`;
}
function ptRowHtml(p, cur, lastOf) {
  const k = p.label, lead = ptLead(k), d = ptDepth(k), m = lead ? ptSum(k) : p.marks;
  const guides = [];                                         // (a step a level: a line down it, and the joint to its part)
  for (let a = 1; a <= d; a++) {
    const anc = k.split(".").slice(0, a + 1).join(".");
    guides.push(a === d ? `<span class="ed-g ${lastOf(k) ? "end" : "mid"}"></span>` : `<span class="ed-g ${lastOf(anc) ? "" : "run"}"></span>`);
  }
  const fold = lead ? `<button class="ed-ofold" data-pt="fold" data-k="${k}" aria-expanded="${!PT.folded.has(k)}" title="${PT.folded.has(k) ? "Show" : "Fold"} its sub-parts">${icon(PT.folded.has(k) ? "right" : "down")}</button>` : `<span class="ed-ofold"></span>`;
  return `<div class="ed-orow${lead ? " lead" : ""}" role="treeitem" aria-level="${d + 2}" data-k="${k}" data-d="${d}" style="--d: ${d}" aria-selected="${cur === k}" tabindex="0" title="${esc(label(k))}${lead ? ": a lead-in" : ""}">
    <span class="ed-ogs">${guides.join("")}</span><button class="ed-ogrip" data-pt-grip="${k}" title="Drag to move it" aria-label="Move ${label(k)}">${icon("grip")}</button>${fold}
    <span class="ed-olbl">(${esc(k.split(".").pop())})</span><span class="ed-omarks" title="${lead ? "Its sub-parts' marks" : "Its marks"}">${m ?? "–"}</span>
    <span class="ed-oacts" data-k="${k}"></span></div>`;
}
const PT_ACTS = [["up", "up", "Move up"], ["down", "down", "Move down"]];   // (the rest in ⋯: the row's middle never under a tool)
function ptActs(row, again = false) {                        // a row's tools, made when it is pointed at (or picked), each saying what it makes
  const box = row.querySelector(".ed-oacts");                //  (again: a part's bar on the page, kept through changes of the parts)
  if (!box || (box.dataset.made && !again)) return;
  const k = box.dataset.k, page = box.closest(".ed-plabel");
  box.innerHTML = (page ? [...PT_ACTS, ["after", "plus", "Add a part after it"], ...(ptDepth(k) < PT_MAX ? [["sub", "subadd", "Add a sub-part"]] : [])]   // (on the page, room for them;
                   : edCoarse() ? [] : PT_ACTS).map(([d, ic, l]) => {   //  a sidebar row on a touch screen: ⋯ alone, its label and marks in view)
    const r = ptWould(PT_OPNAMES[d](k));
    const say = !r ? `${l}: not possible here` : d === "after" || d === "sub" ? `${l}: the new part is ${label(r)}${d === "sub" && !ptLead(k) ? `, and ${label(k)} becomes ${label(`${k}.${partNamer(ptParts())(ptDepth(k) + 1, 0)}`)}` : ""}` : `${l}: it becomes ${label(r)}`;
    return `<button class="iconbtn" data-pt="op" data-op="${d}" data-k="${k}" ${r ? "" : "disabled"} aria-label="${esc(say)}" title="${esc(say)}">${icon(ic)}</button>`;
  }).join("") + iconbtn("more", `${label(k)}: duplicate, delete…`, `data-pt="rowmenu" data-k="${k}" aria-haspopup="true"`);
  box.dataset.made = "1";
}
function ptRowMenu(key) {                                    // a row's menu (⋯, a right click, a long press), each item naming what it makes
  const item = (op, d, ic, l, { danger = false } = {}) => { const r = op ? ptWould(op) : true; return bdItem(`data-pt="op" data-op="${d}" data-k="${key}"`, r && r !== true ? `${l} → ${label(r)}` : l, ic, { ok: !!r, danger }); };
  return `<div class="pop-list">${item(PT_OPS.addAfter(key), "after", "plus", `Add a part after ${label(key)}`)}${ptDepth(key) < PT_MAX ? item(PT_OPS.addSub(key), "sub", "subadd", `Add a sub-part of ${label(key)}`) : ""}
    <div class="pop-sep">${item(PT_OPS.move(key, -1), "up", "up", "Move up")}${item(PT_OPS.move(key, 1), "down", "down", "Move down")}${item(PT_OPS.indent(key), "indent", "right", "In a level")}${item(PT_OPS.outdent(key), "outdent", "left", "Out a level")}</div>
    <div class="pop-sep">${item(PT_OPS.duplicate(key), "duplicate", "dup", "Duplicate")}${(ED.q.parts || []).length === 1 ? bdItem(`data-pt="op" data-op="whole" data-k="${key}"`, "Make it the question itself", "group") : ""}${item(null, "remove", "trash", `Delete ${label(key)}${ptLead(key) ? " and its sub-parts" : ""}`, { danger: true })}</div></div>`;
}

// ---------- where a new part can go: at each place between two parts, a part at each level that place is at (after
// the part it ends, before the part it starts), and a sub-part under a marked part there (which it splits); each
// named by the label the new part will have, and what the part it pushes on becomes ----------
function ptPlacesAt(after, before) {
  const order = ptParts(), out = [];
  const last = a => order.filter(l => l === a || l.startsWith(`${a}.`)).pop(), firstOf = a => order.find(l => l === a || l.startsWith(`${a}.`));
  const add = (d, k, depth, why) => { const r = ptWould(PT_OPNAMES[d](k)); if (r) out.push({ d, k, depth, label: r, why: why(r) }); };
  const becomes = (d, k) => { const m = ptPreview(PT_OPNAMES[d](k))?.map.get(k); return m && m !== k ? `: it becomes ${label(m)}` : ""; };
  if (after && ptDepth(after) < PT_MAX && !ptLead(after)) add("sub", after, ptDepth(after) + 1, () => `under ${label(after)}${becomes("sub", after)}`);
  const levels = new Map();
  if (after) for (let a = after; a; a = ptUp(a)) { if (last(a) !== after) break; levels.set(ptDepth(a), ["after", a]); }
  if (before) for (let b = before; b; b = ptUp(b)) { if (firstOf(b) !== before && b !== before) break; if (!levels.has(ptDepth(b))) levels.set(ptDepth(b), ["before", b]); }
  for (const [depth, [d, k]] of [...levels].sort((x, y) => y[0] - x[0])) add(d, k, depth, () => `${d} ${label(k)}${d === "before" ? becomes(d, k) : ""}`);
  if (!after && !before) add("end", "", 0, () => "the first part");
  return out;
}
const ptSlotsHtml = (after, before, cls = "") => {
  const ps = ptPlacesAt(after, before);
  return ps.length ? `<div class="ed-slots ${cls}">${ps.map(x => `<button class="ed-slot" data-pt="place" data-op="${x.d}" data-k="${x.k}" data-lv="${Math.min(x.depth, PT_MAX)}" style="--d: ${x.depth}" title="A new part ${esc(label(x.label))} here">${icon("plus")}<b>${esc(label(x.label))}</b><span>${esc(x.why)}</span></button>`).join("")}</div>` : "";
};
const ptGapHtml = (after, before) => {                       // (the sidebar's: a line, opening on hover or a tap)
  const h = ptSlotsHtml(after, before);
  return h ? `<div class="ed-gapz" title="Parts it can add here">${h}</div>` : "";
};
function ptPlacing(on) {                                     // Part: the places shown, or not (the part in view kept where it is on the screen)
  const line = ($(".ea-bar")?.getBoundingClientRect().bottom || 0) + 4;
  const anchor = $$(".ed-block[data-key], .ed-block[data-ms]").find(b => b.getBoundingClientRect().bottom > line);
  const key = anchor && (anchor.dataset.key ? `[data-key="${anchor.dataset.key}"]` : `[data-ms="${anchor.dataset.ms}"]`), top = anchor?.getBoundingClientRect().top;
  if (on) { edArm(null); PT.folded.clear(); if (ET) txEnd({ quiet: true }); }
  ED.placing = on;
  edRefresh();
  const now = key && $(`.ed-block${key}`);
  if (now) window.scrollBy(0, now.getBoundingClientRect().top - top);
}

// ---------- what a change makes of the parts, for the buttons that say so and a drag's gap: each part's label after
// it (old label -> new) and the part's own ----------
function ptWould(op) {
  const q = { ...ED.q, parts: (ED.q.parts || []).map(p => ({ ...p })) }, roots = ptTree(q), r = op(q, roots);
  return typeof r === "string" || !r ? null : ptLabels(roots).get(r.p) ?? null;
}
function ptPreview(op) {
  const was = (ED.q.parts || []).map(p => ({ ...p })), q = { ...ED.q, parts: was }, roots = ptTree(q), r = op(q, roots);
  if (typeof r === "string" || !r) return null;
  const now = ptLabels(roots), old = (ED.q.parts || []).map(p => p.label);
  return { map: new Map(was.map((p, i) => [old[i], now.get(p) ?? null])), label: now.get(r.p) ?? null };
}

// ---------- after a change: the rows slide from where they were to where they are, the part changed flashes (on the
// page too), and each row whose label changed says for a moment what it was ----------
function ptSnapshot() {                                      // (each part's row as it is, by its part object)
  return new Map((ED.q.parts || []).map(p => [p, { label: p.label, r: $(`.ed-orow[data-k="${p.label}"]`)?.getBoundingClientRect() }]));
}
function ptSettle(before, target, from = null) {
  const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
  for (const p of ED.q.parts || []) {
    const row = $(`.ed-orow[data-k="${p.label}"]`), b = before.get(p);
    if (!row) continue;
    const r1 = row.getBoundingClientRect(), r0 = p === target && from ? from : b?.r;
    if (r0 && Math.abs(r0.top - r1.top) > 1 && !still) row.animate([{ transform: `translateY(${r0.top - r1.top}px)` }, { transform: "none" }], { duration: 280, easing: "cubic-bezier(.2,.7,.3,1)" });
    if (b && b.label !== p.label) {
      row.classList.add("ed-changed");
      row.querySelector(".ed-olbl")?.insertAdjacentHTML("afterend", `<span class="ed-was">was (${esc(b.label.split(".").pop())})</span>`);
    }
  }
  if (target) {
    $(`.ed-orow[data-k="${target.label}"]`)?.classList.add("ed-moved");
    for (const b of $$(`.ed-block[data-key="${target.label}"], .ed-block[data-ms="${target.label}"]`)) { b.classList.remove("ed-pulse"); void b.offsetWidth; b.classList.add("ed-pulse"); }
  }
  clearTimeout(ptSettle.t);
  ptSettle.t = setTimeout(() => { for (const el of $$(".ed-was")) el.remove(); for (const el of $$(".ed-changed, .ed-moved")) el.classList.remove("ed-changed", "ed-moved"); }, 2200);
}

// ---------- the part in view, marked in the sidebar as the page scrolls ----------
let ptSpyAt = 0;
function ptSpy() {
  if (state.page !== "edit" || !ED.q) return;
  const line = ($(".ea-bar")?.getBoundingClientRect().bottom || 0) + 80;
  let key = null;
  for (const b of $$(".ed-block[data-key]")) { if (b.getBoundingClientRect().top <= line) key = b.dataset.key; else break; }
  if (key === "stem") key = null;
  const rowOf = k => { for (let a = k; a; a = ptUp(a)) if ($(`.ed-orow[data-k="${a}"]`)) return a; return null; };   // (a folded part: its lead-in's row)
  const at = key && rowOf(key);
  for (const r of $$(".ed-orow[data-k]")) r.classList.toggle("inview", r.dataset.k === at);
  $(".ed-orow[data-stem]")?.classList.toggle("inview", !key);
}
addEventListener("scroll", () => { if (!ptSpyAt) ptSpyAt = requestAnimationFrame(() => { ptSpyAt = 0; ptSpy(); }); }, { passive: true });

// ---------- what the controls do ----------
function ptPick(key) {                                       // a part picked (its name on the page, its row): its details in the panel
  if (ET) txEnd({ quiet: true });
  ED.part = key;
  edSelect([]);
  if (key === "q") { DT.top = true; return edPanels(); }   // (the question's: its details' window)
  ptShow(key);
}
const PT_OPNAMES = { whole: k => PT_OPS.whole(k), end: () => PT_OPS.addEnd(), parts: () => PT_OPS.addParts(), after: k => PT_OPS.addAfter(k), before: k => PT_OPS.addBefore(k), sub: k => PT_OPS.addSub(k), up: k => PT_OPS.move(k, -1), down: k => PT_OPS.move(k, 1),
  indent: k => PT_OPS.indent(k), outdent: k => PT_OPS.outdent(k), duplicate: k => PT_OPS.duplicate(k), remove: k => PT_OPS.remove(k) };
const ptAdded = l => `${label(l)} added: type what it asks`;
const PT_SAY = { end: ptAdded, parts: () => "Parts (a) and (b) added", after: ptAdded, before: ptAdded, sub: ptAdded, up: l => `Moved: it is ${label(l)} now`, down: l => `Moved: it is ${label(l)} now`,
  indent: l => `In a level: it is ${label(l)} now`, outdent: l => `Out a level: it is ${label(l)} now`, duplicate: l => `Copied: the copy is ${label(l)}` };
function ptDo(op, key) {
  if (op === "after" && !key) op = "end";
  const was = key && label(key), res = ptOp(PT_OPNAMES[op](key), { say: op === "remove" ? () => `${was} deleted, its marking with it` : PT_SAY[op] });
  if (res && ["end", "parts", "after", "before", "sub"].includes(op)) {   // (a new part: typed in at once)
    const t = ED.q.pieces[res]?.objects.find(o => o.t === "text");
    if (t) txBegin({ fk: `q:${res}`, id: t.id }, null);
  }
}
document.addEventListener("click", ev => {
  if (state.page !== "edit" || !ED.q) return;
  if (PT.justDragged) { PT.justDragged = false; if (ev.target.closest(".ed-orow")) { ev.preventDefault(); ev.stopPropagation(); return; } }
  const t = ev.target.closest("[data-pt]");
  if (!t) {
    const gz = ev.target.closest(".ed-gapz");                // (a gap tapped: open, the others shut)
    if (gz) { for (const g of $$(".ed-gapz.open")) if (g !== gz) g.classList.remove("open"); gz.classList.toggle("open"); return; }
    const row = ev.target.closest(".ed-orow");               // (anywhere on a row picks it)
    if (row && !ev.target.closest("button")) { ev.preventDefault(); ptPick(row.dataset.k || "q"); }
    return;
  }
  if (t.disabled) return;
  ev.preventDefault();
  const d = t.dataset;
  if (t.closest(".ed-poplayer")) edPopClose();
  switch (d.pt) {
    case "pick": return ptPick(d.k);
    case "op": return ptDo(d.op, d.k || null);
    case "addpart": return ptWhole(ED.q) ? ptDo("parts") : ptPlacing(!ED.placing);   // (a question of none: nowhere to choose)
    case "unplace": return ptPlacing(false);
    case "place": ED.placing = false; return ptDo(d.op, d.k || null);
    case "rowmenu": return edPop(t, ptRowMenu(d.k), "dt-popw");
    case "fold": PT.folded.has(d.k) ? PT.folded.delete(d.k) : PT.folded.add(d.k); return edPanels();
    case "side": PT.open = !PT.open; store.set("ed-parts", PT.open); return render();
    case "stem": return ptAddStem();
    case "leadtext": return ptAddLead(d.k);
  }
}, true);
document.addEventListener("pointerover", ev => {
  if (state.page !== "edit" || PT.drag) return;
  const row = ev.target.closest?.(".ed-orow[data-k]");
  if (row) return ptActs(row);
  const bar = ev.target.closest?.(".ed-block[data-key] > .ed-plabel");   // (a part's bar on the page: the same tools, made again
  if (bar && !bar.contains(ev.relatedTarget)) ptActs(bar, true);          //  as the pointer comes onto it)
});
document.addEventListener("contextmenu", ev => {             // (a row's menu by a right click or a long press)
  if (state.page !== "edit") return;
  const row = ev.target.closest?.(".ed-orow[data-k]");
  if (!row) return;
  ev.preventDefault();
  edPopAt(ev.clientX, ev.clientY, ptRowMenu(row.dataset.k), "dt-popw");
});
document.addEventListener("keydown", ev => {                 // Esc lets go of Part; on a row: Alt+↑ ↓ move it, Alt+← → its level (Tab moves on: )
  if (state.page !== "edit" || !ED.q) return;
  if (ED.placing && ev.key === "Escape") { ev.preventDefault(); ev.stopPropagation(); return ptPlacing(false); }
  const row = ev.target.closest?.(".ed-orow[data-k]");
  if (!row) return;
  const k = row.dataset.k;
  const go = op => { ev.preventDefault(); ev.stopPropagation(); const r = ptOp(PT_OPNAMES[op](k), { say: PT_SAY[op] }); if (r) requestAnimationFrame(() => $(`.ed-orow[data-k="${r}"]`)?.focus()); };
  if (ev.altKey && ev.key === "ArrowUp") return go("up");
  if (ev.altKey && ev.key === "ArrowDown") return go("down");
  if (ev.altKey && ev.key === "ArrowLeft") return go("outdent");
  if (ev.altKey && ev.key === "ArrowRight") return go("indent");
  if (ev.key === "Enter") { ev.preventDefault(); return ptPick(k); }
}, true);

// ---------- a row dragged: up or down for its place, a step left or right for its level (at most one deeper than
// the part above it, never past (A)). The rows open a gap where it will go, the gap shows the label it will have, the
// other rows the labels they will have (those that change marked). Anywhere on the row with a mouse; by the grip on
// the picked row with a finger ----------
function ptDragStart(key, ev) {
  if (ET) txEnd({ quiet: true });
  edPopClose();
  const tree = ptTree(ED.q), at = ptFind(tree, key), sib = at.list[at.list.indexOf(at.n) + 1];
  const pane = $(".ed-outline"), list = $(".ed-orows"), all = $$(".ed-orow[data-k]");
  const own = all.filter(el => el.dataset.k === key || el.dataset.k.startsWith(`${key}.`));
  const rows = all.filter(el => !own.includes(el)).map(el => ({ el, k: el.dataset.k, d: ptDepth(el.dataset.k), r: el.getBoundingClientRect(), lbl: el.querySelector(".ed-olbl") }));
  const h = sum(own, el => el.getBoundingClientRect().height), first = own[0].getBoundingClientRect(), otop = list.getBoundingClientRect().top;
  for (const el of own) el.classList.add("ed-lifted");       // (its rows taken out of the list, the others closing up)
  for (const r of rows) if (r.r.top > first.top) r.r = { ...r.r.toJSON(), top: r.r.top - h, bottom: r.r.bottom - h };
  const place = document.createElement("div");
  place.className = "ed-place";
  place.innerHTML = `<span class="ed-placelbl"></span><span class="ed-placewhy"></span>`;
  list.appendChild(place);
  list.style.paddingBottom = `${first.height}px`;            // (room for the gap: the rows under it move down into it)
  const ghost = document.createElement("div");
  ghost.className = "ed-ghost";
  ghost.textContent = label(key);
  document.body.append(ghost);
  document.body.classList.add("ed-ptdrag");
  PT.drag = { key, x0: ev.clientX, y0: ev.clientY, x: ev.clientX, y: ev.clientY, depth0: ptDepth(key), height: ptHeight(at.n), next: sib?.p.label ?? null,
              step: 16, rows, own, place, ghost, otop, gap: first.height, scroll0: pane?.scrollTop || 0, pane, list, to: null, ok: false, at: null };
  ptDragAt(ev.clientX, ev.clientY);
  PT.drag.timer = setInterval(() => {                        // (near the sidebar's top or foot, it scrolls on)
    const D = PT.drag;
    if (!D?.pane) return;
    const r = D.pane.getBoundingClientRect(), v = D.y < r.top + 40 ? -10 : D.y > r.bottom - 40 ? 10 : 0;
    if (v) { D.pane.scrollBy(0, v); ptDragAt(D.x, D.y); }
  }, 30);
}
function ptDragAt(x, y) {
  const D = PT.drag, sc = (D.pane?.scrollTop || 0) - D.scroll0, rows = D.rows, gap = D.gap;
  let i = rows.findIndex((r, j) => y < (r.r.top + r.r.bottom) / 2 - sc + (D.at != null && j >= D.at ? gap : 0));
  if (i < 0) i = rows.length;
  const prev = rows[i - 1], next = rows[i];
  const max = prev ? Math.min(PT_MAX - D.height, prev.d + 1) : 0, min = next ? Math.min(next.d, max) : 0;
  const d = Math.max(min, Math.min(max, D.depth0 + Math.round((x - D.x0) / D.step)));
  let parent = null;
  if (d > 0 && prev) { parent = prev.k; while (ptDepth(parent) > d - 1) parent = ptUp(parent); }
  const before = next && next.d === d && ptUp(next.k) === parent ? next.k : null, same = parent === ptUp(D.key) && before === D.next;
  if (`${i}|${d}` !== D.sig) {                               // (the place changed: the gap, the labels)
    D.sig = `${i}|${d}`; D.at = i; D.to = { parent, before };
    const pv = same ? null : ptPreview(PT_OPS.moveTo(D.key, parent, before));
    D.ok = !!pv;
    rows.forEach((r, j) => {
      r.el.style.transform = j >= i ? `translateY(${gap}px)` : "";
      const now = pv?.map.get(r.k);
      r.lbl.textContent = `(${(now || r.k).split(".").pop()})`;
      r.el.classList.toggle("ed-relabel", !!now && now !== r.k);
    });
    Object.assign(D.place.style, { top: `${(next ? next.r.top : prev ? prev.r.bottom : D.otop) - D.otop}px`, height: `${gap}px`, paddingLeft: `${8 + d * 16}px` });
    D.place.querySelector(".ed-placelbl").textContent = same ? label(D.key) : pv ? label(pv.label) : "not here";
    D.place.querySelector(".ed-placewhy").textContent = same ? "where it is" : pv ? (pv.label === D.key ? "" : `was ${label(D.key)}`) : "three levels at most";
    D.place.classList.toggle("bad", !same && !pv);
  }
  Object.assign(D.ghost.style, { left: `${x + 14}px`, top: `${y + 10}px` });
}
document.addEventListener("pointerdown", ev => {
  if (state.page !== "edit" || ev.button > 0) return;
  const g = ev.target.closest?.("[data-pt-grip]");
  if (g) { ev.preventDefault(); ev.stopPropagation(); g.setPointerCapture?.(ev.pointerId); return ptDragStart(g.dataset.ptGrip, ev); }
  const row = ev.target.closest?.(".ed-orow[data-k]");       // (a row pressed anywhere, with a mouse: a drag once it moves)
  if (row && ev.pointerType === "mouse" && !ev.target.closest("button")) PT.press = { key: row.dataset.k, x: ev.clientX, y: ev.clientY };
}, true);
document.addEventListener("pointermove", ev => {
  const P = PT.press;
  if (P && !PT.drag && Math.hypot(ev.clientX - P.x, ev.clientY - P.y) > 5) { PT.press = null; ptDragStart(P.key, { clientX: P.x, clientY: P.y }); }
  const D = PT.drag;
  if (!D) return;
  D.x = ev.clientX; D.y = ev.clientY;
  ptDragAt(ev.clientX, ev.clientY);
});
const ptDragEnd = ev => {
  PT.press = null;
  const D = PT.drag;
  if (!D) return;
  PT.drag = null;
  clearInterval(D.timer);
  const from = D.place.getBoundingClientRect();
  D.place.remove(); D.ghost.remove();
  D.list.style.paddingBottom = "";
  document.body.classList.remove("ed-ptdrag");
  for (const r of D.rows) { r.el.style.transform = ""; r.el.classList.remove("ed-relabel"); r.lbl.textContent = `(${r.k.split(".").pop()})`; }
  for (const el of D.own) el.classList.remove("ed-lifted");
  const moved = Math.hypot(ev.clientX - D.x0, ev.clientY - D.y0) > 4;
  if (moved) { PT.justDragged = true; setTimeout(() => { PT.justDragged = false; }); }   // (the click a drag ends with, if any, comes before)
  if (ev.type === "pointerup" && moved && D.ok && D.to) ptOp(PT_OPS.moveTo(D.key, D.to.parent, D.to.before), { say: l => `Moved: it is ${label(l)} now`, from });
  else if (ev.type === "pointerup" && !moved) ptPick(D.key);
};
document.addEventListener("pointerup", ptDragEnd);
document.addEventListener("pointercancel", ptDragEnd);
