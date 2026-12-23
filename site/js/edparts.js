// The question's parts (docs/site/editor.md, "Parts"): their list in the panel under the part's details, a
// row a part (its whole name, (a)(i), under its lead-in, its marks; move up, move down and ⋯ for the
// rest always in view; Alt+↑ ↓ ← → on a row, its menu by a right click); the toolbar's Part, every place a part can go
// shown on the page between the parts for a click to put it there; and the rules every change of the parts follows, so
// labels, indents and marking rows are always as the papers print them. A change shows itself: rows slide to their
// new places, the part changed flashes (its sheet too) and every row whose label changed says for a moment what it was.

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
  const st = q.style || {}, lw = l => CORE.layout.width([{ s: labelOf(l.split(".").pop()) }], st);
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
  ms[0] ??= q.ms_grid?.ms[0] ?? null;                        // (a new question's first parts: the course's grid, edBlank's)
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
  const merged = mk ? t.cells.filter(x => x.r === mk.r && x.cs > 1) : [];   // (cells merged across there: a column each, AH Design and Manufacture's)
  const cols = t.cols.flatMap((_, c) => merged.some(m => c > m.c && c < m.c + m.cs) ? [] : [{ c, w: sum(t.cols.slice(c, c + (merged.find(m => m.c === c)?.cs || 1))) }]);
  const cells = cols.map(({ c, w }, n) => {                  // (a text to type in in each column of words: the answers, the additional guidance)
    const like = t.cells.filter(x => x.c === c).flatMap(x => x.children || []).find(o => o.t === "text"), x = like?.x ?? 4;
    return { r: 0, c: n, children: mk && c === mk.c ? [{ id: next(), t: "slot", k: "marks", part: "+", x: ms.x, y: Math.min(ms.y, 4) }]
      : w < ED_WORDS_COL ? [] : [{ id: next(), t: "text", x, y: Math.min(like?.y ?? 4, 4), w: w - 2 * x, paras: [{ runs: [] }] }] };
  });
  return { w: rp.w, h, marks: "", objects: [{ id: next(), t: "table", x: t.x, y: 0, w: sum(t.cols), cols: cols.map(x => x.w), rows: [h], cells }] };
}
// A marking row's sections: the Notes and Commonly observed responses its course's schemes print under the main row
// (the profile's sections: the mathematics courses'), full-width rows of its table, each headed by its name and running
// to the next one's heading or the table's foot. Higher Mathematics prints the heading in a shaded row of its own over
// what it holds, the others in the cell over it. A row without one has a dashed line under it to add it (a
// new part had no way to one): its heading as the course prints it, from this
// question's scheme where it prints one, else the course's newest, then a text typed in at once, at the place its
// content starts there. What a section holds is in its rows' cells, or on the frame over them (N5 Mathematics' responses).
// Left with nothing in it but its heading by a deletion or a text typed in it, a section folds away, and the line comes
// back; a section printed with only its heading stays.
const ptWords = o => (o.t === "text" ? o.paras.flatMap(p => p.runs.map(r => r.s || "")).join("") : (o.children || []).map(ptWords).join(" ")).trim();
function ptSections(t) {                                     // [{kind, r0, r1, cell (its heading's), title (its words), head (the heading's objects)}]
  const kinds = C.profile.sections || [], n = t.cols.length, byY = (a, b) => (a.y || 0) - (b.y || 0);
  const heads = t.cells.filter(c => c.r > 0 && (c.cs || 1) === n).flatMap(c => {
    const first = [...(c.children || [])].sort(byY).find(o => ptWords(o)), kind = first && kinds.find(k => k.head.test(ptWords(first)));
    return kind ? [{ kind, cell: c, title: ptWords(first) }] : [];
  }).sort((a, b) => a.cell.r - b.cell.r);
  return heads.map(({ kind, cell, title }, i) => {
    const only = o => { const w = ptWords(o); return !w || !w.replace(kind.head, "").replace(/^[\s:]+/, ""); };   // (its name alone, or a shading)
    return { kind, cell, title, r0: cell.r, r1: heads[i + 1]?.cell.r ?? t.rows.length, head: new Set((cell.children || []).filter(only)) };
  });
}
const ptSectionContent = (t, s) => t.cells.filter(c => c.r >= s.r0 && c.r < s.r1).sort((a, b) => a.r - b.r || a.c - b.c)
  .flatMap(c => [...(c.children || [])].sort((a, b) => (a.y || 0) - (b.y || 0)).filter(o => !s.head.has(o)).map(o => ({ o, r: c.r })));
const ptRowTable = (q, k) => q.ms?.[k]?.objects?.find(o => o.t === "table");
function ptRowAt(t, y) {                                     // the table's row over a height of its frame, or null
  const ey = tbOffsets(t.rows).map(v => v + (t.y || 0)), r = ey.findLastIndex(v => v <= y + 0.5);
  return r >= 0 && r < t.rows.length ? r : null;
}
const ptHeadedSections = (q, k, ids) => { const t = ptRowTable(q, k);   // the sections whose heading's words are among those things
  return t ? ptSections(t).filter(s => [...s.head].some(o => ids.includes(o.id) && ptWords(o)))   //  -> [{r0, r1, head: its objects' ids}]
    .map(s => ({ r0: s.r0, r1: s.r1, head: new Set([...s.head].map(o => o.id)) })) : [];
};
function ptSectionLines(q, k, named) {                       // the dashed lines on a marking's paper under its row, its sections to add, in the
  const t = ptRowTable(q, k), kinds = C.profile.sections || [];   //  order they go in (named: the part's name on them, a sheet of several rows)
  if (!t || !kinds.length || q.type === "mcq") return "";
  const has = ptSections(t).map(s => s.kind), of = k === "q" ? "the question" : label(k);
  return kinds.filter(x => !has.includes(x)).map(x => `<button class="ed-addstem" data-pt="section" data-k="${k}" data-sec="${x.key}">${icon("plus")}<span>${x.name}</span>${named ? `<small>${esc(of)}</small>` : ""}</button>`).join("");
}
async function ptSectionModel(kind) {                        // a scheme printing the section as now headed: this question's, else the course's newest
  const find = q => { for (const k of Object.keys(q?.ms || {})) { const t = ptRowTable(q, k), s = t && ptSections(t).find(x => x.kind === kind && x.head.size && kind.now.test(x.title)); if (s) return { t, s }; } return null; };
  let m = find(ED.q);
  const list = C.entries.filter(e => !e.local && e.type === "written").sort(newestFirst).map(e => e.id);
  for (let i = 0; !m && i < Math.min(list.length, 48); i += 8) {   // (eight at a time: nearly every recent row prints one)
    await need(list.slice(i, i + 8));
    for (const id of list.slice(i, i + 8)) if ((m = find(C.q[id]))) break;
  }
  return m;
}
function ptPutSection(q, k, { t: mt, s: ms }, next) {          // the section's rows put into the row's table, as the model prints them -> its text's id
  const fk = `ms:${k}`, f = q.ms[k], t = ptRowTable(q, k), style = edStyle(fk, q), C1 = t.cols.length, w = sum(t.cols);
  const space = edRowSpace(fk, t, style), was = t.rows.slice();
  const fresh = o => { const c = structuredClone(o); for (const x of objectsIn([c])) if (x.id) x.id = next(); return c; };
  const foot = list => list.length ? Math.max(...list.map(o => (o.y || 0) + edTall(o, style))) : null;
  const head = [...ms.cell.children].filter(o => ms.head.has(o)).map(fresh), first = ptSectionContent(mt, ms)[0], mg = tbGrids(mt);
  const at = { x: first?.o.x ?? 4.2, y: first?.o.y ?? (foot(head) ?? 0) + 2 }, text = { id: next(), t: "text", x: at.x, y: at.y, w: round2(w - 2 * at.x), paras: [{ runs: [] }] };
  const own = first && first.r > ms.r0;                       // (its heading a row of its own: Higher Mathematics')
  const rows = own ? [{ h: mt.rows[ms.r0], children: head, line: mg.H[ms.r0][0] }, { h: 0, children: [text], line: mg.H[first.r][0] }]
                   : [{ h: 0, children: [...head, text], line: mg.H[ms.r0][0] }];
  const later = ptSections(t).find(s => (C.profile.sections || []).indexOf(s.kind) > (C.profile.sections || []).indexOf(ms.kind)), r = later ? later.r0 : t.rows.length;
  for (let i = 0; i < rows.length; i++) tbInsert(t, "r", r + i);
  const g = tbGrids(t), edges = [g.V[0][0], g.V[C1][0]];
  rows.forEach((row, i) => {
    t.rows[r + i] = row.h;
    g.H[r + i] = Array(C1).fill(row.line);
    for (let e = 0; e <= C1; e++) g.V[e][r + i] = e === 0 ? edges[0] : e === C1 ? edges[1] : false;
    t.cells.push({ r: r + i, c: 0, cs: C1, children: row.children });
  });
  if (later) g.H[r + rows.length] = Array(C1).fill(mg.H[ms.r1][0]);
  tbSetGrids(t, g);
  const add = rows.map(row => { const ft = foot(row.children.filter(o => o !== text)); return row.h && ft != null ? { floor: row.h, feet: ft, margin: Math.min(ED_CELL_FOOT, row.h - ft) } : { floor: 0, feet: null, margin: ED_CELL_FOOT }; });
  const put = key => { const a = space[key].slice(); a.splice(r, 0, ...add.map(x => x[key])); return a; };
  ED.rowSpace.set(edRowKey(fk, t), { floor: put("floor"), feet: put("feet"), margin: put("margin") });
  const zeros = was.slice(); zeros.splice(r, 0, ...rows.map(() => 0));
  edFollowRows(f, t, zeros);                                 // (what the frame holds below them, its foot too, down by their heights)
  return text.id;
}
async function ptAddSection(k, key) {
  const kind = (C.profile.sections || []).find(x => x.key === key), id = ED.id;
  if (!ED.q || !kind) return;
  if (ET) txEnd({ quiet: true });
  const m = await ptSectionModel(kind);
  if (ED.id !== id || !ED.q || ED.showOrig) return;
  if (!m) return toast(`No marking scheme in this course has a ${kind.name} section to copy from.`);
  const t = ptRowTable(ED.q, k);
  if (!t || ptSections(t).some(s => s.kind === kind)) return;
  let text = null;
  edChange(q => { let n = edMaxId(q); text = ptPutSection(q, k, m, () => `o${++n}`); });
  edPanels(); edRefreshChrome();
  txBegin({ fk: `ms:${k}`, id: text }, null);
}
function ptFoldSections(q, k, secs) {                        // those sections (ptHeadedSections), their headings taken out, folded away when
  const f = q.ms?.[k], t = ptRowTable(q, k);                //  nothing is left in them but what the heading was drawn with -> whether any
  if (!t) return false;                                     // (a section emptied but headed stays, as a printed one with only its heading)
  const over = f.objects.filter(o => o.t !== "table" && o.t !== "shape" && o.t !== "slot").map(o => [o, ptRowAt(t, o.y || 0)]);   // (on the frame over a row)
  const bare = s => { const empty = o => s.head.has(o.id) || (o.t === "text" && !txHasText(o));
    return t.cells.every(c => c.r < s.r0 || c.r >= s.r1 || (c.children || []).every(empty)) && over.every(([o, r]) => r == null || r < s.r0 || r >= s.r1 || empty(o)); };
  return ptTakeRows(q, k, secs.filter(bare));
}
const ptWithin = (t, o, r0, r1) => { const ey = tbOffsets(t.rows).map(v => v + (t.y || 0)), y = o.y || 0;   // (a thing on the frame over those rows, its foot too)
  return y >= ey[r0] - 0.5 && y < ey[r1] - 0.5 && (o.t !== "shape" || y + (o.h || 0) <= ey[r1] + 0.5); };
function ptTakeRows(q, k, gone) {                            // those rows ([{r0, r1}]) taken out, and what is on the frame over them -> whether any
  if (!gone.length) return false;
  const fk = `ms:${k}`, f = q.ms[k], t = ptRowTable(q, k);
  const space = structuredClone(edRowSpace(fk, t, edStyle(fk, q)));   // (the rows' count's own: Undo finds the other's as it was)
  for (const s of [...gone].sort((a, b) => b.r0 - a.r0)) {  // (the last first: the rows above keep their places)
    f.objects = f.objects.filter(o => o === t || o.t === "slot" || !ptWithin(t, o, s.r0, s.r1));
    const was = t.rows.slice();
    for (let r = s.r0; r < s.r1; r++) t.rows[r] = 0;
    edFollowRows(f, t, was);
    for (let r = s.r1 - 1; r >= s.r0; r--) { tbDelete(t, "r", r); for (const a of [space.floor, space.feet, space.margin]) a.splice(r, 1); }
  }
  delete space.ids;                                         // (its rows' firsts taken as they now are: edRowsFollow)
  ED.rowSpace.set(edRowKey(fk, t), space);
  return true;
}
// A marking row's cell picked: a double click in it where nothing but empty texts is. A
// click on it again or Enter types in it; Delete takes it out (the cell beside it widened, or its row with it, alone
// there), its row's main row's cells only typed in; ↑ and ↓ move its row past the next under the main row, ← and → swap
// what it holds with the cell beside it
function ptCellAt(sf, at) {                                  // -> {k, r, c} or null
  if (edCands(sf, at).some(b => !(b.o.t === "text" && !txHasText(b.o)))) return null;   // (an empty text: as nothing)
  const base = sf.el.getBoundingClientRect();
  for (const fr of sf.frames) {
    const [kind, k] = edSplit(fr.fk), t = kind === "ms" && ptRowTable(ED.q, k);
    if (!t) continue;
    const b = fr.el.getBoundingClientRect(), c = edCellAt(t, (at.x - b.left + base.left) / sf.s, (at.y - b.top + base.top) / sf.s);
    if (c) return { k, r: c.r, c: c.c };
  }
  return null;
}
function ptCellPicked() {                                    // the cell picked, as its row now has it: {k, t, cell}, or null
  const p = ED.cellSel, t = p && ptRowTable(ED.q, p.k), cell = t?.cells.find(x => x.r === p.r && x.c === p.c);
  return cell ? { k: p.k, t, cell } : null;
}
function ptPickCell(sel) { edSelect([]); ED.cellSel = sel; edOverlay(); edPanels(); edRefreshChrome(); }
const ptSameCell = (a, b) => !!a && !!b && a.k === b.k && a.r === b.r && a.c === b.c;
function ptCellMark() {                                      // (edOverlay: its outline)
  const p = !ED.showOrig && ptCellPicked(), fk = p && `ms:${p.k}`, sf = p && ED.surfaces.find(x => x.frames.some(f => f.fk === fk));
  if (!sf) return;
  const b = sf.frames.find(f => f.fk === fk).el.getBoundingClientRect(), base = sf.el.getBoundingClientRect(), [x0, y0, x1, y1] = edCellBox(p.t, p.cell);
  const box = { x: b.left - base.left + x0 * sf.s, y: b.top - base.top + y0 * sf.s, w: (x1 - x0) * sf.s, h: (y1 - y0) * sf.s };
  sf.over.insertAdjacentHTML("beforeend", `<div class="ed-selbox ed-cellsel" style="${edPx(box, 2)}"><span class="ed-tag">${esc(edSecName(ED.q, p.t, p.cell))}</span></div>`);
}
const ptBeside = (t, cell, d) => t.cells.find(x => x.r === cell.r && (x.rs || 1) === (cell.rs || 1) && (d < 0 ? x.c + (x.cs || 1) === cell.c : x.c === cell.c + (cell.cs || 1)));   // (left or right of it, as tall)
const ptRowMoves = (t, r, d) => r > 0 && r + d > 0 && r + d < t.rows.length && tbMovable(t, "r", r) && tbMovable(t, "r", r + d);   // (under the main row, nothing merged across)
function ptCellPropsHtml() {
  const { t, cell } = ptCellPicked(), r = cell.r;
  const mv = (ic, text, dr, dc, ok) => iconbtn(ic, text, `data-ed="cellmove" data-dr="${dr}" data-dc="${dc}" ${ok ? "" : "disabled"}`);
  return `<div class="ed-props"><div class="ed-phead"><b>Cell</b><span class="dim">${esc(edSecName(ED.q, t, cell))}</span></div>
    <div class="ed-pacts">${mv("up", "Move row up", -1, 0, ptRowMoves(t, r, -1))}${mv("down", "Move row down", 1, 0, ptRowMoves(t, r, 1))}${mv("left", "Swap with the cell on its left", 0, -1, r > 0 && ptBeside(t, cell, -1))}${mv("right", "Swap with the cell on its right", 0, 1, r > 0 && ptBeside(t, cell, 1))}
    ${btn("Edit text", "edit", { sm: true, attrs: 'data-ed="celltype"' })}${btn("Delete", "trash", { sm: true, kind: "danger", attrs: `data-ed="delete" ${r > 0 ? "" : "disabled"}` })}</div></div>`;
}
function ptTypeInCell() {
  const p = ptCellPicked();
  if (!p) return;
  const { cell } = p;
  ED.cellSel = null;
  tbTypeIn({ fk: `ms:${p.k}`, id: p.t.id }, { r0: cell.r, c0: cell.c, r1: tbEnd(cell, "r"), c1: tbEnd(cell, "c") }, null, null);
}
function ptDeleteCell() {
  const p = ptCellPicked();
  if (!p) return;
  const { r, c } = p.cell, alone = (p.cell.cs || 1) === p.t.cols.length, nb = !alone && (ptBeside(p.t, p.cell, -1) || ptBeside(p.t, p.cell, 1));
  if (!r) return toast("A part's main row cannot be deleted. Edit its cells instead.");
  if (!alone && !nb) return toast("No cell of the same height beside it to swap with.");
  ED.cellSel = null;
  edChange(q => {
    const t = ptRowTable(q, p.k), cell = t.cells.find(x => x.r === r && x.c === c);
    if (alone) return ptTakeRows(q, p.k, [{ r0: r, r1: tbEnd(cell, "r") + 1 }]);
    cell.children = [];                                     // (the one beside it as wide as both, what it holds where it was)
    tbMerge(t, { r0: r, r1: tbEnd(cell, "r"), c0: Math.min(c, nb.c), c1: Math.max(tbEnd(cell, "c"), tbEnd(nb, "c")) });
  });
  toast("Cell deleted", edUndoThis());
}
function ptMoveCell(dr, dc) {                                // ↑ ↓: its row past the next; ← →: what it holds swapped with the cell beside it
  const p = ptCellPicked();
  if (!p) return;
  const { t, cell } = p, r = cell.r, nb = dc && r > 0 && ptBeside(t, cell, dc);
  if (dr ? !ptRowMoves(t, r, dr) : !nb) return;
  ED.cellSel = { k: p.k, r: r + dr, c: dc ? nb.c : cell.c };
  edChange(q => {
    const f = q.ms[p.k], tt = ptRowTable(q, p.k), at = c => tt.cells.find(x => x.r === r && x.c === c);
    if (dc) { const a = at(cell.c), b = at(nb.c); [a.children, b.children] = [b.children, a.children]; return; }
    const [u, v] = dr < 0 ? [r - 1, r] : [r, r + 1], hu = tt.rows[u], hv = tt.rows[v];   // (u over v: v put over it)
    for (const x of f.objects) {                            // (on the frame over their rows: with them)
      if (x === tt || x.t === "slot") continue;
      if (ptWithin(tt, x, u, u + 1)) x.y = round2((x.y || 0) + hv);
      else if (ptWithin(tt, x, v, v + 1)) x.y = round2((x.y || 0) - hu);
    }
    tbMove(tt, "r", v, u);
  });
}

function ptFresh(q, ids = null) {                            // a new part object, with its piece and marking row to come (ids: another's, made with it)
  let n = edMaxId(q);
  const next = ids || (() => `o${++n}`), w = Math.max(...Object.entries(q.pieces).filter(([k]) => k !== "stem").map(([, p]) => p.w), q.pieces.stem?.w || 0) || 457.9;
  const p = { label: "+", marks: 0, ...(bdLined() ? {} : { space: 150 }), meta: {} };   // (0, shown: its marks to give, one of the things to finish)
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
  const num = !q.pieces?.stem && [...owned].map(k => ptNumIn(q.pieces?.[k]?.objects)?.[1]).find(Boolean);   // (no text of its own: its number on a part's line)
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
  const top = order.map(k => pieces[k]).find(pc => pc?.objects);   // (the question's number on the first part's line, where that part moved or went)
  if (num && top && !ptNumIn(top.objects)) {
    for (const k of order) if (pieces[k]?.objects) pieces[k].objects = pieces[k].objects.filter(o => !(o.t === "slot" && o.k === "num"));
    top.objects.unshift({ ...num, y: top.objects.find(o => o.t === "slot" && o.k === "label")?.y ?? 0 });
  }
  let first = !objectsIn(ms.q?.objects).some(o => o.t === "slot" && o.k === "num");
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
  const ids = list => { for (const o of objectsIn(list)) if (/-(l|m|n|ml)-?/.test(o.id) && !/^o\d+$/.test(o.id)) o.id = `o${++n}`; };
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
  const one = before.size > 1 && (ED.q.parts || []).length === 1 ? ED.q.parts[0].label : null;   // (one part left: making it the question offered)
  if (say && res) toast(say(res), edUndoThis(), "Undo", false, one && [`Make ${label(one)} the question itself`, () => ptDo("whole", one)]);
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
  whole: key => (q, roots) => roots.length === 1 && !roots[0].kids.length && roots[0].p.label === key ? ptToWhole(q, roots, roots[0].p) : "Only a question with one part can be made the question itself.",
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
    if (i === 0) return "There is no part before it to go under.";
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
    if (!at.parent) return "It is already at the top level.";
    const up = ptFind(roots, at.parent.p.label);
    at.list.splice(at.list.indexOf(at.n), 1);
    up.list.splice(up.list.indexOf(up.n) + 1, 0, at.n);
    if (!up.n.kids.length && !q.pieces[up.n.p.label]) up.list.splice(up.list.indexOf(up.n), 1);   // (a lead-in left with nothing: gone)
    return at.n;
  },
  move: (key, d) => (q, roots) => {                          // up or down among its own level
    const at = ptFind(roots, key), i = at.list.indexOf(at.n);
    if (i + d < 0 || i + d >= at.list.length) return d < 0 ? "It is already first at its level." : "It is already last at its level.";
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
      const mine = list => { for (const o of objectsIn(list)) if (o.t === "slot" && o.part === old) o.part = `+${old}`; };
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
function ptReId(list, next) { for (const o of objectsIn(list)) o.id = next(); }
function ptShow(key) {                                       // a part's sheets brought into view
  $(`.ed-block[data-key="${key === "q" ? "stem" : key}"]`)?.scrollIntoView({ block: "nearest", behavior: smooth() });
}

// ---------- which part: a frame's, the one worked on ----------
function ptPartOfFk(fk) { const [kind, key] = edSplit(fk || ""); return key === "q" || key === "stem" ? (kind === "ms" && key !== "q" ? key : "q") : key || null; }
function ptPartAt(sf, y) {                                   // the part a point on a sheet is in: the frame it is in, or the nearest
  const off = f => { const r = f.el.getBoundingClientRect(); return Math.max(r.top - y, y - r.bottom, 0); };   //  (the paper round them)
  const fr = sf.frames.reduce((a, f) => !a || off(f) < off(a) ? f : a, null);
  return fr && ptPartOfFk(fr.fk);
}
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
  const part = ED.q.parts?.find(p => p.label === key), name = key === "stem" ? (ptMcq() ? "Question" : "Question text") : key.startsWith("source:") ? edSourceName(key) : label(key);
  return `${ptCarried(key).map(a => `<button class="ed-cname lead" data-pt="pick" data-k="${a}" title="${label(a)}: a lead-in. Its label is printed here.">${esc(label(a))}</button>`).join("")}<button class="ed-cname" data-pt="pick" data-k="${key === "stem" ? "q" : key}"><b>${esc(name)}</b></button>${part?.marks != null ? `<span>${plural(part.marks, "mark")}</span>` : ""}${part && ED.q.parts.length === 1 && !ptMcq() && !ED.showOrig   // (one part alone: making it the question itself, PT_OPS.whole)
    ? `<button class="ed-pwhole" data-pt="op" data-op="whole" data-k="${key}">${icon("group")}<span>Make ${esc(label(key))} the question itself</span><small>A single part does not need a letter</small></button>` : ""}${part && !ED.showOrig ? `<span class="ed-oacts" data-k="${key}">${ptActsHtml(key, true)}</span>` : ""}`;   // (a part's: its row's
}                                                            //  tools, always in view)
function ptMark() {                                          // the part worked on: lit on the page and in the sidebar
  if (!ED.q) return;
  const cur = ptCur(), on = k => cur && cur !== "q" && (k === cur || k.startsWith(`${cur}.`));
  for (const b of $$(".ed-block[data-key], .ed-block[data-ms]")) b.classList.toggle("ed-on", !!on(b.dataset.key || b.dataset.ms));
  for (const r of $$(".ed-orow[data-k]")) r.setAttribute("aria-selected", String(r.dataset.k === cur));
  $(".ed-orow[data-stem]")?.setAttribute("aria-selected", String(cur === "q"));
  for (const r of $$(".ed-dt tr[data-k]")) r.classList.toggle("on", r.dataset.k === cur);
  ptSeen();
}
// The parts on the screen, their rows marked in the list and kept in its sight as the page scrolls (it did not
// show where the page was). A part's frames on the screen, not its sheet's paper
// round them (a lead-in's text gone under the bar was marked by its paper's foot); a lead-in with no
// piece of its own with the piece printing its label.
function ptSeen() {
  cancelAnimationFrame(ptSeen.f); ptSeen.f = 0;
  const rows = $$(".ed-orow"), box = $(".ea-ppanel");
  if (!rows.length || !box) return;
  const { top, foot } = edSeen(), seen = new Set();
  for (const sf of ED.surfaces) for (const f of sf.frames) {
    const r = f.el.getBoundingClientRect(), [kind, key] = edSplit(f.fk);
    if (!f.el.isConnected || r.bottom <= top || r.top >= foot) continue;
    seen.add(ptPartOfFk(f.fk));
    if (kind === "q") for (const a of ptCarried(key)) seen.add(a);
  }
  const on = k => seen.has(k);
  for (const r of rows) r.classList.toggle("ed-oseen", on(r.dataset.stem ? "q" : r.dataset.k));
  const key = [...seen].join(), lit = rows.filter(r => r.classList.contains("ed-oseen"));
  if (key === box._seen || !lit.length) return;             // (on the panel: a page made again starts afresh)
  box._seen = key;
  const b = box.getBoundingClientRect(), a = lit[0].getBoundingClientRect(), z = lit.at(-1).getBoundingClientRect();
  if (a.top < b.top) box.scrollTop -= b.top - a.top + 12;     // (the first in view at its top, the last at its foot: the first
  else if (z.bottom > b.bottom) box.scrollTop += Math.min(z.bottom - b.bottom + 12, a.top - b.top - 12);   //  kept in sight)
}
addEventListener("resize", () => { if (ED.q && !ptSeen.f) ptSeen.f = requestAnimationFrame(ptSeen); });

// ---------- a question's text and a question of no parts ----------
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
// A marking row for a question that has none of its own, in the course's columns; typed in at once
async function ptAddMarking() {
  const id = ED.id, { from, style } = await edSchemeModel();
  if (ED.id !== id || !ED.q || ED.q.ms?.q || !ptWhole(ED.q)) return;
  if (ET) txEnd({ quiet: true });
  edChange(q => {
    let n = edMaxId(q);
    q.ms_style ??= structuredClone(style ?? q.style);
    q.ms_head ??= structuredClone(from.ms_head);
    q.ms = { ...q.ms, q: edOwnRow(from, () => `o${++n}`) };
  });
  edPanels(); edRefreshChrome();
  const text = objectsIn(ED.q.ms.q.objects).find(o => o.t === "text");
  if (text) txBegin({ fk: "ms:q", id: text.id }, null);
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
  if (!bdLined()) q.space = part?.space ?? (roots.flatMap(function leaves(r) { return r.kids.length ? r.kids.flatMap(leaves) : [r.p]; })[0]?.space ?? 150);
  const m = q.meta ||= {}, pm = part?.meta || {};             // (its details the question's: its topic, secondary topics and skills, kind, …)
  m.topics = [pm.topic, ...(pm.secondary_topics || []), ...(pm.skills || [])].filter(Boolean);
  for (const f of ["kind", "formulas", "routine", "challenging"]) if (pm[f] != null) m[f] = pm[f]; else if (part) delete m[f];
  roots.length = 0;
  return { whole: part ? `${label(part.label)} is now the question itself, with no parts.` : "The question has no parts now." };
}
function ptToParts(q, roots) {                               // the first part of a question of none: its marks, marking, space and details
  const p = roots.flatMap(function leaves(r) { return r.kids.length ? r.kids.flatMap(leaves) : [r]; })[0]?.p, m = q.meta || {};
  if (!p) return;
  if (q.ms?.q) { p._ms = q.ms.q; delete q.ms.q; }
  p.marks = q.marks ?? 0;
  if (q.space != null) { p.space = q.space; delete q.space; }
  const content = (m.topics || []).filter(t => !dtIsSkill(t));
  p.meta = { topic: content[0] ?? null, ...(content.length > 1 ? { secondary_topics: content.slice(1) } : {}), skills: (m.topics || []).filter(dtIsSkill), ...Object.fromEntries(["kind", "formulas", "routine", "challenging"].filter(f => m[f] != null).map(f => [f, m[f]])) };
  const stem = q.pieces.stem;                                // (the question's marks now its part's)
  if (stem) stem.objects = stem.objects.filter(o => !(o.t === "slot" && o.k === "marks"));
}

// ---------- the parts' list (in the panel) ----------
function ptSideHtml() {
  const q = ED.q;
  const marked = (q.parts || []).filter(p => p.marks != null), total = marked.length ? partsMarks(q, marked) : q.marks || 0;   // (no parts: its own; either/or: one alternative's)
  const head = `<div class="ed-ohead"><span class="ed-otitle">Parts</span>${ptMcq() ? "" : `<span class="ed-ototal">${plural(total, "mark")}</span>`}</div>`;
  const qrow = `<div class="ed-orow ed-oq" role="treeitem" aria-level="1" data-stem="1" aria-selected="${ptCur() === "q"}" tabindex="0"><span class="ed-olbl">${ptMcq() ? "The question" : "Question text"}</span><span class="ed-omarks">${ptMcq() ? "1 mark" : ptWhole(q) ? plural(q.marks || 0, "mark") : ""}</span></div>`;
  if (ptMcq()) return `${head}<div class="ed-orows" role="tree" aria-label="Parts">${qrow}</div>`;
  const cur = ptCur(), parts = q.parts || [];
  return `${head}<div class="ed-orows" role="tree" aria-label="Parts">${qrow}${parts.map(p => ptRowHtml(p, cur)).join("")}</div>
    ${ptWhole(q) ? `<button class="ed-oaddrow" data-pt="op" data-op="parts" title="Parts (a) and (b)">${icon("plus")}<span>Add parts</span></button>`
      : `<button class="ed-oaddrow" data-pt="op" data-op="end" title="Add a part at the end">${icon("plus")}<span>Add a part at the end</span></button>`}`;
}
function ptRowHtml(p, cur) {                                 // its name whole, under its lead-in; its tools, whole as it is drawn (none
  const k = p.label, lead = ptLead(k), d = ptDepth(k), m = lead ? ptSum(k) : p.marks;   //  made again under a pointer: a click lands where aimed)
  return `<div class="ed-orow" role="treeitem" aria-level="${d + 2}" data-k="${k}" data-d="${d}" style="--d: ${d}" aria-selected="${cur === k}" tabindex="0">
    <span class="ed-olbl">${esc(label(k))}</span><span class="ed-omarks" title="${lead ? "Its sub-parts' marks" : "Its marks"}">${m != null ? plural(m, "mark") : "–"}</span>
    <span class="ed-oacts" data-k="${k}">${ptActsHtml(k, false)}</span></div>`;
}
const PT_ACTS = [["up", "up", "Move up"], ["down", "down", "Move down"]];   // (the rest in ⋯: the row's middle never under a tool)
function ptActsHtml(k, page) {                               // a part's tools, each saying what it makes: a row in Parts ↑ ↓ and ⋯;
  return (page ? [...PT_ACTS, ["after", "plus", "Add a part after it"], ...(ptDepth(k) < PT_MAX ? [["sub", "subadd", "Add a sub-part"]] : [])]   // its bar on
                   : PT_ACTS).map(([d, ic, l]) => {           //  the page, room for a part after it and a sub-part too
    const r = ptWould(PT_OPNAMES[d](k));
    const say = !r ? `${l}: not possible here` : d === "after" || d === "sub" ? `${l}: the new part is ${label(r)}${d === "sub" && !ptLead(k) ? `, and ${label(k)} becomes ${label(`${k}.${partNamer(ptParts())(ptDepth(k) + 1, 0)}`)}` : ""}` : `${l}: it becomes ${label(r)}`;
    return `<button class="iconbtn" data-pt="op" data-op="${d}" data-k="${k}" ${r ? "" : "disabled"} aria-label="${esc(say)}" title="${esc(say)}">${icon(ic)}</button>`;
  }).join("") + iconbtn("more", `${label(k)}: duplicate, delete…`, `data-pt="rowmenu" data-k="${k}" aria-haspopup="true"`);
}
function ptRowMenu(key) {                                    // a row's menu (⋯, a right click, a long press), each item naming what it makes
  const item = (op, d, ic, l, { danger = false } = {}) => { const r = op ? ptWould(op) : true; return popItem(`data-pt="op" data-op="${d}" data-k="${key}"`, r && r !== true ? `${l} → ${label(r)}` : l, ic, { ok: !!r, danger }); };
  return `<div class="pop-list">${item(PT_OPS.addAfter(key), "after", "plus", `Add a part after ${label(key)}`)}${ptDepth(key) < PT_MAX ? item(PT_OPS.addSub(key), "sub", "subadd", `Add a sub-part of ${label(key)}`) : ""}
    <div class="pop-sep">${item(PT_OPS.move(key, -1), "up", "up", "Move up")}${item(PT_OPS.move(key, 1), "down", "down", "Move down")}${item(PT_OPS.indent(key), "indent", "right", "Indent")}${item(PT_OPS.outdent(key), "outdent", "left", "Unindent")}</div>
    <div class="pop-sep">${item(PT_OPS.duplicate(key), "duplicate", "dup", "Duplicate")}${(ED.q.parts || []).length === 1 ? popItem(`data-pt="op" data-op="whole" data-k="${key}"`, "Make it the question itself", "group") : ""}${item(null, "remove", "trash", `Delete ${label(key)}${ptLead(key) ? " and its sub-parts" : ""}`, { danger: true })}</div></div>`;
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
  return ps.length ? `<div class="ed-slots ${cls}">${ps.map(x => `<button class="ed-slot" data-pt="place" data-op="${x.d}" data-k="${x.k}" data-lv="${Math.min(x.depth, PT_MAX)}" style="--d: ${x.depth}" title="Add a part ${esc(label(x.label))} here">${icon("plus")}<b>${esc(label(x.label))}</b><span>${esc(x.why)}</span></button>`).join("")}</div>` : "";
};
function ptPlacing(on) {                                     // Part: the places shown, or not (the part in view kept where it is on the screen)
  const line = edSeen().top + 4;
  const anchor = $$(".ed-block[data-key], .ed-block[data-ms]").find(b => b.getBoundingClientRect().bottom > line);
  const key = anchor && (anchor.dataset.key ? `[data-key="${anchor.dataset.key}"]` : `[data-ms="${anchor.dataset.ms}"]`), top = anchor?.getBoundingClientRect().top;
  if (on) { edArm(null); if (ET) txEnd({ quiet: true }); }
  ED.placing = on;
  edRefresh();
  const now = key && $(`.ed-block${key}`);
  if (now) edSeen().d.scrollTop += now.getBoundingClientRect().top - top;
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

// ---------- what the controls do ----------
function ptPick(key) {                                       // a part picked (its name on the page, its row): its details in the panel
  if (ET) txEnd({ quiet: true });
  ED.part = key;
  edSelect([]);
  if (key === "q" && !dtOwn(ED.q)) { DT.top = true; return edPanels(); }   // (the question's, with parts: every part's, in the window)
  ptShow(key);
}
const PT_OPNAMES = { whole: k => PT_OPS.whole(k), end: () => PT_OPS.addEnd(), parts: () => PT_OPS.addParts(), after: k => PT_OPS.addAfter(k), before: k => PT_OPS.addBefore(k), sub: k => PT_OPS.addSub(k), up: k => PT_OPS.move(k, -1), down: k => PT_OPS.move(k, 1),
  indent: k => PT_OPS.indent(k), outdent: k => PT_OPS.outdent(k), duplicate: k => PT_OPS.duplicate(k), remove: k => PT_OPS.remove(k) };
const ptAdded = l => `${label(l)} added: type what it asks`;
const PT_SAY = { end: ptAdded, parts: () => "Parts (a) and (b) added", after: ptAdded, before: ptAdded, sub: ptAdded, up: l => `Moved: it is ${label(l)} now`, down: l => `Moved: it is ${label(l)} now`,
  indent: l => `Indented. It is now ${label(l)}`, outdent: l => `Unindented. It is now ${label(l)}`, duplicate: l => `Copied: the copy is ${label(l)}` };
function ptDo(op, key) {
  if (op === "after" && !key) op = "end";
  const was = key && label(key), res = ptOp(PT_OPNAMES[op](key), { say: op === "remove" ? () => `${was} and its marking deleted` : PT_SAY[op] });
  if (res && ["end", "parts", "after", "before", "sub"].includes(op)) {   // (a new part: typed in at once)
    const t = ED.q.pieces[res]?.objects.find(o => o.t === "text");
    if (t) txBegin({ fk: `q:${res}`, id: t.id }, null);
  }
}
document.addEventListener("click", ev => {
  if (state.page !== "edit" || !ED.q) return;
  const t = ev.target.closest("[data-pt]");
  if (!t) {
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
    case "stem": return ptAddStem();
    case "marking": return ptAddMarking();
    case "leadtext": return ptAddLead(d.k);
    case "section": return ptAddSection(d.k, d.sec);
  }
}, true);
document.addEventListener("contextmenu", ev => {             // (a row's menu by a right click or a long press)
  if (state.page !== "edit") return;
  const row = ev.target.closest?.(".ed-orow[data-k]");
  if (!row) return;
  ev.preventDefault();
  edPopAt(ev.clientX, ev.clientY, ptRowMenu(row.dataset.k), "dt-popw", true);   // (the panel held in view: kept through a scroll)
});
document.addEventListener("keydown", ev => {                 // Esc lets go of Part; on a row: Alt+↑ ↓ move it, Alt+← → its level (Tab moves on)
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
