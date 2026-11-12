// Typing in a text, and formulas (docs/site/editor.md, "Text" and "Formulas"). A paragraph is edited as a row of atoms
// (a character with its style, a formula, a forced line break, a tab) with its soft breaks (where a printed line
// wrapped); an edit re-breaks the lines from the one edited, at the section's width, and stops where the breaks meet
// the stored ones again (lines before the edited one never change: docs/format.md, "The rules the format serves":
// "Lines are data"). A run of typing is one undo step. Typed with the browser's own caret
// (docs/site/editor.md, "Decisions"): while it is typed in, the section is an editable copy of its own lines, each
// where the printed one is, so the browser's caret, selection handles, magnifier, spelling, autocorrect and dictation
// work; the editor still makes every change (it re-breaks the lines and draws the copy again). The text's tools are in
// the toolbar's row; words highlighted bring a compact bar of them. Formulas open in a visual editor (MathLive), what
// they print as drawn by MathJax (edmaths.js), LaTeX on the side. Typing aids, always on (no switch since 2026-11-03):
// "." between digits is the papers' decimal point "·"; ^ and _ start a superscript or subscript run (to a space);
// "-" in a superscript run is the papers' minus; "x10^" is "× 10" with a superscript power. Ctrl+Z undoes one.

const { textWidth, size: txSize, paraStyle } = CORE.layout;
const { face: txFace, getMetrics } = CORE.fontmetrics;
let ET = null;                                              // the text being typed in: {ref, a, f (anchor, focus: {p, i}), style, comp, …}

// (a paragraph as atoms and its re-breaking: core/rebreak.js)
const { TX_STYLE, txChars, txAtoms, txKey, txBareBreaks, txRuns, txIsSpace, txStyleOf, txMeasure, txLineRanges, TX_OVER, txFurthest, txBrAfter, txRebreak, txReflow } = CORE.rebreak;
const txShift = (soft, at, n) => new Set([...soft].filter(i => n >= 0 || i <= at || i > at - n).map(i => i > at ? i + n : i));
// A paragraph's content (its characters with their styles, a formula, a break by force): typed back to what it was
// when the typing began, it takes back its lines as they were.
const txContent = atoms => atoms.map(a => a.c === " " ? " " : a.c != null ? `${a.c}\u0001${txKey(a.st)}` : JSON.stringify(a)).join("\u0002");   // (a space's style is not seen)
function txWrite(o, p, atoms, soft, from, st) {             // a paragraph's atoms back into its runs, re-broken
  const para = o.paras[p], bare = txBareBreaks(o), was = ET?.startParas?.get(txContent(atoms));
  para.runs = was ? JSON.parse(was) : txRuns(atoms, txRebreak(atoms, soft, from, o.w, para.hang || 0, paraStyle(st, para)), bare);
  return para;
}

// ---------- positions: {p, i} (a paragraph, an atom before which the caret stands) ----------
const txCmp = (a, b) => a.p - b.p || a.i - b.i;
const txMin = (a, b) => txCmp(a, b) <= 0 ? a : b, txMax = (a, b) => txCmp(a, b) <= 0 ? b : a;
const txRange = () => [txMin(ET.a, ET.f), txMax(ET.a, ET.f)];
const txObj = () => ET && edFind(edObjects(ET.ref.fk, ED.q), ET.ref.id);
const txLen = (o, p) => txAtoms(o.paras[p]).atoms.length;
function txClamp(o, pos) { const p = Math.max(0, Math.min(o.paras.length - 1, pos.p)); return { p, i: Math.max(0, Math.min(txLen(o, p), pos.i)) }; }
const txCollapsed = () => !txCmp(ET.a, ET.f);
function txStyleAt(o, pos) {                                // what typing at a place takes: the character before it, or after
  if (ET.style) return ET.style;
  const { atoms } = txAtoms(o.paras[pos.p]);
  const near = (pos.i > 0 && "c" in (atoms[pos.i - 1] || {})) ? atoms[pos.i - 1] : "c" in (atoms[pos.i] || {}) ? atoms[pos.i] : null;
  return near ? { ...near.st } : {};
}
// The words between two places, rich: each paragraph's atoms, their styles and formulas (o's whole: no places given);
// and as plain text, a paragraph a line, a formula as its LaTeX in $…$, as the system's clipboard has them
function txRich(o, A = { p: 0, i: 0 }, B = { p: o.paras.length - 1, i: txLen(o, o.paras.length - 1) }) {
  const out = [];
  for (let p = A.p; p <= B.p; p++) { const { atoms } = txAtoms(o.paras[p]); out.push(atoms.slice(p === A.p ? A.i : 0, p === B.p ? B.i : atoms.length)); }
  return out;
}
const txPlain = paras => paras.map(atoms => atoms.map(x => x.c ?? (x.tex != null ? `$${x.tex}$` : x.br ? "\n" : x.tab ? "\t" : "")).join("")).join("\n");
// Plain text as paragraphs of atoms in a style, a $…$ in it a formula (as Copy writes one; "$5 and $6" is words)
const txParse = (str, st) => str.replace(/\r\n?/g, "\n").split("\n")
  .map(line => line.split(/\$([^$\s](?:[^$\n]*[^$\s])?)\$/).flatMap((s, k) => k % 2 ? [{ tex: s }] : txChars(s).map(c => ({ c, st }))));

// ---------- changes to the text (each one step of undo, a run of typing one) ----------
function txEdit(fn, merge = null) {                         // (the question copied for undo once a run of typing, not each key)
  const o = txObj();
  if (!o) return;
  const now = Date.now(), joins = merge && ED.lastMerge === merge && now - ED.lastAt < 1500;
  const before = joins ? null : edSnap(), was = JSON.stringify(o.paras), h0 = textBox(o, edStyle(ET.ref.fk)), feet = edFeetNow([ET.ref.fk]);
  fn(o, txStyleOf(o, edStyle(ET.ref.fk)));
  if (JSON.stringify(o.paras) === was) return txDraw();
  txGrowCell(o, h0);
  edKeepRoom(feet);
  if (!joins) { ED.undo.push(before); ED.redo = []; }
  ED.lastMerge = merge; ED.lastAt = now;
  txDraw(true);
}
// A text typed longer or shorter in a table's cell (every marking row is a table): what starts under its foot in the
// cell moves with the foot, down or back up (compact.js only pushes down: what is under keeps its gap to everything
// above it, so it would never come back up), and the cell's row fits what it holds (edFitRows): the marking row grows
// and shrinks back as a piece does with a text (frameHeight)
function txGrowCell(o, h0) {
  const holder = edHolder(ET.ref.fk), style = edStyle(ET.ref.fk);
  let table = null, cell = null;
  for (const [t] of CORE.frame.walk(holder.objects)) if (t.t === "table") { cell = t.cells?.find(c => c.children?.includes(o)); if (cell) { table = t; break; } }
  if (!table) return;
  const foot0 = (o.y || 0) + h0, d = textBox(o, style) - h0;
  if (Math.abs(d) > 0.005) for (const m of cell.children) if (m !== o && (m.y || 0) >= foot0 - 1) m.y = round2((m.y || 0) + d);
  edFitRows(ED.q, table);
}
function txDelete(o, st, A, B) {                            // the text between two places taken out; the place it leaves
  if (!txCmp(A, B)) return A;
  const pa = txAtoms(o.paras[A.p]);
  if (A.p === B.p) {
    pa.atoms.splice(A.i, B.i - A.i);
    txWrite(o, A.p, pa.atoms, txShift(pa.soft, A.i, -(B.i - A.i)), A.i, st);
    return A;
  }
  const pb = txAtoms(o.paras[B.p]);
  const atoms = [...pa.atoms.slice(0, A.i), ...pb.atoms.slice(B.i)];
  const soft = new Set([...[...pa.soft].filter(i => i < A.i), ...[...pb.soft].filter(i => i > B.i).map(i => A.i + i - B.i)]);
  o.paras.splice(A.p + 1, B.p - A.p);
  txWrite(o, A.p, atoms, soft, A.i, st);
  return A;
}
function txInsertAtoms(list, merge = "type") {
  txEdit((o, st) => {
    const at = txDelete(o, st, ...txRange());
    const { atoms, soft } = txAtoms(o.paras[at.p]);
    atoms.splice(at.i, 0, ...list);
    txWrite(o, at.p, atoms, txShift(soft, at.i, list.length), at.i, st);
    ET.a = ET.f = { p: at.p, i: at.i + list.length };
  }, merge);
}
function txInsertParas(paras) {                             // (pasted: the first paragraph at the caret, each after it a new one)
  paras.forEach((atoms, k) => { if (k) txSplit(); if (atoms.length) txInsertAtoms(atoms.map(a => ({ ...a })), "paste"); });
}
// Pasted or dropped in: Copy's words as copied, their styles and formulas (edClipFor), else the clipboard's text in the
// style at the caret
function txPaste(dt) {
  const o = txObj(), own = edClipFor(dt), str = own ? null : dt?.getData("text/plain");
  if (!o || !(own || str)) return;
  const A = txMin(ET.a, ET.f), first = !txCollapsed() && txAtoms(o.paras[A.p]).atoms[A.i];   // (over a selection: its first character's style)
  txInsertParas(own ? own.paras : txParse(str, first && "c" in first && !ET.style ? { ...first.st } : txStyleAt(o, A)));
}
function txInsertText(str) {
  const o = txObj();
  if (!o || !str) return;
  str = str.replace(/\r\n?/g, "\n");
  if (str.includes("\n")) {                                 // (pasted lines: paragraphs)
    str.split("\n").forEach((line, k) => { if (k) txSplit(); if (line) txInsertText(line); });
    return;
  }
  if (str.length === 1 && txAid(o, str)) return;
  const A = txMin(ET.a, ET.f), first = !txCollapsed() && txAtoms(o.paras[A.p]).atoms[A.i];   // (over a selection: its first character's style)
  const st = first && "c" in first && !ET.style ? { ...first.st } : txStyleAt(o, A);
  txInsertAtoms(txChars(str).map(c => ({ c, st })));
}
function txAid(o, c) {                                      // the typing aids (each its own undo step after the plain key)
  const at = txMin(ET.a, ET.f), { atoms } = txAtoms(o.paras[at.p]), prev = atoms[at.i - 1];
  const st = txStyleAt(o, at);
  if (c === "." && prev?.c && /\d/.test(prev.c) && txUsesMiddleDot()) {
    txInsertAtoms([{ c: ".", st }]);
    txEdit((o2, s2) => { const x = txAtoms(o2.paras[at.p]); x.atoms[at.i] = { c: "·", st }; txWrite(o2, at.p, x.atoms, x.soft, at.i, s2); });
    ET.hint = "· the papers' decimal point (Ctrl+Z for a full stop)";
    return true;
  }
  if (c === "^" || c === "_") {
    if (ET.aidScript) { ET.style = null; ET.aidScript = false; ET.hint = ""; return false; }   // (typed twice: the character itself)
    const tail = atoms.slice(Math.max(0, at.i - 7), at.i).map(a => a.c ?? "").join("");
    const m = c === "^" && /\d ?[x*] ?10$/.exec(tail);
    if (m) {                                                // "x10^": "× 10" and a superscript power
      const n = m[0].length - 1;
      txEdit((o2, s2) => { const x = txAtoms(o2.paras[at.p]); const rep = Array.from(" × 10").map(ch => ({ c: ch, st }));
        x.atoms.splice(at.i - n, n, ...rep); txWrite(o2, at.p, x.atoms, txShift(x.soft, at.i - n, rep.length - n), at.i - n, s2); ET.a = ET.f = { p: at.p, i: at.i - n + rep.length }; });
    }
    const { sup, sub, ...rest } = st;
    ET.style = { ...rest, ...(c === "^" ? { sup: 1 } : { sub: 1 }) };
    ET.aidScript = true;
    ET.hint = c === "^" ? "Superscript (a space ends it; ^ again for the character)" : "Subscript (a space ends it; _ again for the character)";
    txDraw();
    return true;
  }
  if (c === " " && ET.aidScript) { const { sup, sub, ...rest } = ET.style || {}; ET.style = null; ET.aidScript = false; ET.hint = ""; txInsertAtoms([{ c: " ", st: rest }]); return true; }
  if (c === "-" && (st.sup || st.sub)) { txInsertAtoms([{ c: "−", st }]); return true; }   // (the papers' minus)
  return false;
}
const txDotCache = new Map();
function txUsesMiddleDot() {                                // does this question print decimal points as "·"? Its own text says,
  if (txDotCache.has(ED.id)) return txDotCache.get(ED.id);  // else its paper: up to 2020 "·", from 2022 "." (the whole bank)
  let dot = 0, stop = 0;
  const walk = list => { for (const o of list || []) { if (o.t === "text") for (const p of o.paras) for (const r of p.runs) { if (r.s) { dot += (r.s.match(/\d·\d/g) || []).length; stop += (r.s.match(/\d\.\d/g) || []).length; } }
    walk(edKids(o)); } };
  for (const p of Object.values(ED.q.pieces)) walk(p.objects);
  const year = +(ED.q.source?.paper.match(/\d{4}/)?.[0] || 9999);
  txDotCache.set(ED.id, dot || stop ? dot > stop : year <= 2020);
  return txDotCache.get(ED.id);
}
function txSplit() {                                        // Enter: a new paragraph
  txEdit((o, st) => {
    const at = txDelete(o, st, ...txRange());
    const para = o.paras[at.p], { atoms, soft } = txAtoms(para);
    const second = { ...para, runs: [] };
    o.paras.splice(at.p + 1, 0, second);
    para.runs = txRuns(atoms.slice(0, at.i), new Set([...soft].filter(i => i < at.i)));
    txWrite(o, at.p + 1, atoms.slice(at.i), new Set([...soft].filter(i => i > at.i).map(i => i - at.i)), 0, st);
    ET.a = ET.f = { p: at.p + 1, i: 0 };
  });
}
function txBreak() { txInsertAtoms([{ br: 1 }], null); }    // Shift+Enter: a forced line break
function txBackspace(word = false) {
  const o = txObj();
  if (!txCollapsed()) return txEdit((o2, st) => { ET.a = ET.f = txDelete(o2, st, ...txRange()); }, "type");
  const at = ET.f;
  if (at.i === 0 && at.p === 0) return;
  const from = at.i === 0 ? { p: at.p - 1, i: txLen(o, at.p - 1) } : { p: at.p, i: word ? txWordStart(o, at) : at.i - 1 };
  txEdit((o2, st) => { ET.a = ET.f = txDelete(o2, st, from, at); }, "type");
}
function txForwardDelete(word = false) {
  const o = txObj();
  if (!txCollapsed()) return txBackspace();
  const at = ET.f, n = txLen(o, at.p);
  if (at.i === n && at.p === o.paras.length - 1) return;
  const to = at.i === n ? { p: at.p + 1, i: 0 } : { p: at.p, i: word ? txWordEnd(o, at) : at.i + 1 };
  txEdit((o2, st) => { ET.a = ET.f = txDelete(o2, st, at, to); }, "type");
}
// whether a run stands in a face of its own (the Code tool's question): `font: "scheme"` is plain text, sqa-font's
// drawings on the widths its document printed (docs/fonts.md)
const txFaced = st => !!st.font && st.font !== "scheme";
function txRestyle(put) {                                   // each character of the selection: put(its style) -> its new style
  const [A, B] = txRange();
  txEdit((o2, s2) => {
    for (let p = A.p; p <= B.p; p++) {
      const { atoms, soft } = txAtoms(o2.paras[p]), a = p === A.p ? A.i : 0, b = p === B.p ? B.i : atoms.length;
      for (let i = a; i < b; i++) if (atoms[i].c) atoms[i] = { c: atoms[i].c, st: put(atoms[i].st) };
      txWrite(o2, p, atoms, soft, a, s2);
    }
  });
}
function txToggle(k, v = 1) {                               // bold, italic, underline, superscript, subscript, code (font: "code"): on the selection, or what is typed next
  const o = txObj(), on = st => k === "font" ? txFaced(st) : st[k];
  if (!o) return;
  const set = (st0, off) => {
    const st = { ...st0 };
    if (off) delete st[k]; else { st[k] = v; if (k === "sup") delete st.sub; if (k === "sub") delete st.sup; }
    if (k === "sup" || k === "sub") delete st.size;
    return st;
  };
  if (txCollapsed()) {
    const st = txStyleAt(o, ET.f);
    ET.style = set(st, on(st));
    return txDraw();
  }
  const [A, B] = txRange();
  let all = true;
  for (let p = A.p; p <= B.p; p++) { const { atoms } = txAtoms(o.paras[p]); for (let i = p === A.p ? A.i : 0; i < (p === B.p ? B.i : atoms.length); i++) if (atoms[i].c && !on(atoms[i].st)) all = false; }
  txRestyle(st => set(st, all));
}
function txWordStart(o, at) { const { atoms } = txAtoms(o.paras[at.p]); let i = at.i; while (i > 0 && txIsSpace(atoms[i - 1])) i--; while (i > 0 && atoms[i - 1].c && !txIsSpace(atoms[i - 1])) i--; return i === at.i ? Math.max(0, i - 1) : i; }
function txWordEnd(o, at) { const { atoms } = txAtoms(o.paras[at.p]); let i = at.i; while (i < atoms.length && txIsSpace(atoms[i])) i++; while (i < atoms.length && atoms[i].c && !txIsSpace(atoms[i])) i++; return i === at.i ? Math.min(atoms.length, i + 1) : i; }

// ---------- where things are: the edited text's lines and its caret places ----------
function txFix(o) { ET.a = txClamp(o, ET.a); ET.f = txClamp(o, ET.f); }   // (an undo can take away where the caret was)
function txGeom() {
  const o = txObj(), base = edStyle(ET.ref.fk), st = txStyleOf(o, base);
  txFix(o);
  const placed = CORE.layout.place(o, base), out = [];
  let k = 0;
  o.paras.forEach((para, p) => {
    const { atoms, soft, starts } = txAtoms(para);
    for (const ln of txLineRanges(atoms, soft)) out.push({ p, ...ln, ...(placed[k++] || { x: 0, baseline: 0, width: 0, runs: [] }), starts, atoms });
  });
  return { o, st, lines: out };
}
function txX(L, i, st) {
  for (const pr of L.runs) {
    const r = pr.run, s0 = L.starts.get(r);
    if (s0 == null) continue;
    const len = "s" in r ? txChars(r.s).length : 1;
    if (i < s0 || i > s0 + len) continue;
    if (!("s" in r)) return i === s0 ? pr.x : pr.x + pr.width;
    const pre = txChars(r.s).slice(0, i - s0).join(""), sz = txSize(r, st);
    return pr.x + (textWidth(pre, txFace(r), sz) + ((r.track ?? L.track ?? 0) / 1000) * sz * (i - s0)) * (r.sx ?? 1) + (pr.spacing || 0) * (pre.match(/ /g) || []).length;
  }
  return i <= L.s ? L.x : L.x + L.width;
}
const txAsc = st => 0.92 * st.size, txDesc = st => 0.26 * st.size;
function txLineOf(G, pos) {                                 // the line a place is on (a place at a soft break: the next line's start)
  const ls = G.lines.filter(l => l.p === pos.p);
  return ls.find(l => pos.i >= l.s && pos.i < l.e) || ls.find(l => pos.i === l.e && (l.br || l === ls[ls.length - 1])) || ls[ls.length - 1];
}
function txPosAt(G, lx, ly) {                               // the caret place nearest a point (pt, the section's own frame)
  let best = null;
  for (const L of G.lines) { const d = ly < L.baseline - txAsc(G.st) ? L.baseline - txAsc(G.st) - ly : ly > L.baseline + txDesc(G.st) ? ly - L.baseline - txDesc(G.st) : 0;
    if (!best || d < best.d - 0.01) best = { L, d }; }
  const L = best.L;
  let pick = L.s, dist = Infinity;
  for (let i = L.s; i <= L.e; i++) { const d = Math.abs(txX(L, i, G.st) - lx); if (d < dist) { dist = d; pick = i; } }
  return { p: L.p, i: pick };
}
// the edited text's frame on its sheet: its corner in px, its turn, the zoom (a point there -> the section's own pt)
function txFrame() {
  const sf = edSurfaceOf(ET.ref), b = sf && edBoxOf(sf, ET.ref), o = txObj();
  if (!b || !o) return null;
  return { sf, b, o, x: b.ox + o.x * sf.s, y: b.oy + o.y * sf.s, rot: (o.rot || 0) * Math.PI / 180, s: sf.s };
}
function txLocal(F, px, py) {                               // a point on the sheet (px) to the section's own pt
  const dx = (px - F.x) / F.s, dy = (py - F.y) / F.s, c = Math.cos(-F.rot), n = Math.sin(-F.rot);
  return { x: dx * c - dy * n, y: dx * n + dy * c };
}
function txOnText(sf, ev) {                                 // is a press on the text typed in (its box, a little round it)?
  const F = txFrame();
  if (!F || F.sf.el !== sf.el) return false;
  const at = edAt(sf, ev), l = txLocal(F, at.x, at.y), G = txGeom(), m = 8 / F.s;
  const H = Math.max(...G.lines.map(L => L.baseline + txDesc(G.st)), G.st.size);
  return l.x >= -m && l.x <= G.o.w + m && l.y >= -m && l.y <= H + m;
}

// ---------- starting and ending ----------
function txBegin(ref, at = null, how = "point") {
  const o = edFind(edObjects(ref.fk, ED.q), ref.id);
  if (!o || o.t !== "text" || ED.showOrig) return;
  if (ET) txEnd({ keepSel: false, quiet: true });
  ED.sels = [ref]; ED.hover = null;
  ET = { ref, a: { p: 0, i: 0 }, f: { p: 0, i: 0 }, style: null, hint: "",
         heads: edSplit(ref.fk)[0] === "ms" ? ptHeadedSections(ED.q, edSplit(ref.fk)[1], [ref.id]) : [] };   // (a marking's section it heads)
  const last = { p: o.paras.length - 1, i: txLen(o, o.paras.length - 1) };
  if (how === "all") { ET.a = { p: 0, i: 0 }; ET.f = last; }
  else if (at) { const F = txFrame(), l = txLocal(F, at.x, at.y), G = txGeom(); ET.a = ET.f = txPosAt(G, l.x, l.y); if (how === "word") txSelectWord(); }
  else ET.a = ET.f = last;
  ET.startParas = new Map(o.paras.map(p => [txContent(txAtoms(p).atoms), JSON.stringify(p.runs)]));
  edPageSelected();
  txCeMount();
  txDraw();
  edRefreshChrome();
}
function txEnd({ keepSel = true, quiet = false } = {}) {
  if (!ET) return;
  const ref = ET.ref, o = txObj(), cell = ET.cell, [kind, key] = edSplit(ref.fk), heads = ET.heads;
  txCeUnmount();
  $(".ed-selbar")?.remove();
  ET = null;
  ED.lastMerge = null;
  if (o && !txHasText(o) && !txKeepEmpty(ref)) {            // (a text left empty goes: not an option's, nor a piece's only one; what an undo
    edChange(q => { const list = edListOf(edObjects(ref.fk, q), ref.id); if (list) list.splice(list.findIndex(x => x.id === ref.id), 1); }, { keepRedo: true });   //  emptied it of can still be redone)
    ED.sels = [];
    if (!quiet && !cell) toast("Empty text removed");   // (a cell left empty: as it was)
  }
  if (!keepSel) ED.sels = [];
  else if (cell && edSplit(cell.ref.fk)[0] === "ms") { ED.sels = []; ED.cellSel = { k: edSplit(cell.ref.fk)[1], r: cell.at.r0, c: cell.at.c0 }; }   // (a marking row's cell: back to it picked)
  else if (cell) { ED.sels = [cell.ref]; ED.tbSel = { ...cell.ref, ...cell.at }; }   // (a table's cell: back to the cell picked)
  if (ref.fk === "q:stem" && ptFoldStem(structuredClone(ED.q))) { edChange(q => ptFoldStem(q), { keepRedo: true }); ED.sels = []; }   // (the question's text left empty: folded away)
  if (kind === "q" && ptFoldLead(structuredClone(ED.q), key)) { edChange(q => ptFoldLead(q, key), { keepRedo: true }); ED.sels = []; }   // (a lead-in's too)
  if (heads.length && !(o && txHasText(o)) && ptFoldSections(structuredClone(ED.q), key, heads)) { edChange(q => ptFoldSections(q, key, heads), { keepRedo: true }); ED.sels = []; }   // (a section's heading typed away, nothing under it)
  edRefresh();
}
const txHasText = o => o.paras?.some(p => p.runs.some(r => ("s" in r && r.s.trim()) || "tex" in r));
function txKeepEmpty(ref) {                                 // an option's text, the only text of a piece (where its words go), and a cell's
  const list = edObjects(ref.fk, ED.q);
  if (list.some(o => o.id === ref.id)) return list.filter(o => o.t === "text").length === 1;
  for (const [t] of CORE.frame.walk(list)) if (t.t === "table" && t.cells?.some(c => c.children?.some(o => o.id === ref.id) && c.children.filter(o => o.t === "text").length === 1)) return true;
  const inOption = objs => objs.some(o => (o.t === "group" && o.role === "option" && o.children.some(c => c.id === ref.id)) || inOption(edKids(o) || []));
  return inOption(list);
}
function txSelectWord() {
  const o = txObj(), at = ET.f, { atoms } = txAtoms(o.paras[at.p]);
  let a = at.i, b = at.i;
  if (atoms[a] && !atoms[a].c) { b = a + 1; }
  else { while (a > 0 && atoms[a - 1].c && !txIsSpace(atoms[a - 1])) a--; while (b < atoms.length && atoms[b].c && !txIsSpace(atoms[b])) b++; }
  ET.a = { p: at.p, i: a }; ET.f = { p: at.p, i: b };
}

// ---------- drawing: the copy again after a change; the text's box ----------
function txDraw(changed = false) {
  if (!ET) return;
  const o = txObj();
  if (!o) { ET = null; return edRefresh(); }
  ET.a = txClamp(o, ET.a); ET.f = txClamp(o, ET.f);
  if (changed && txResized()) edRefresh();                  // (its piece taller or shorter to hold it: the sheets drawn again)
  else if (changed || !ET.ce?.isConnected) txCeRender(); else txCeSelect();
  edOverlay();
  edRefreshChrome();                                        // (the panel: typing changes nothing it shows)
  txSelBar();
}
function txResized() {                                     // does the piece (or marking row) the text is in now need another
  const fr = edSurfaceOf(ET.ref)?.frames.find(f => f.fk === ET.ref.fk), p = fr?.el.closest(".piece");   //  height (as tall as its
  return !!p && Math.ceil(CORE.frame.frameHeight(edHolder(ET.ref.fk), edStyle(ET.ref.fk))) !== Math.ceil(p.frameHeight);   //  lowest object)?
}
function txOverlay(sf) {                                    // (edOverlay, for the sheet the edited text is on)
  const F = txFrame();
  if (!F || F.sf.el !== sf.el) return;
  const G = txGeom(), st = G.st, s = F.s;
  const H = Math.max(...G.lines.map(L => L.baseline + txDesc(st)), st.size);
  const parts = [`<div class="ed-txbox" style="width:${G.o.w * s}px;height:${H * s + 4}px"></div>`];   // (the section: its width as a dashed edge)
  const layer = document.createElement("div");
  layer.className = "ed-txlayer";
  Object.assign(layer.style, { left: `${F.x}px`, top: `${F.y}px`, transform: F.rot ? `rotate(${F.o.rot}deg)` : "" });
  layer.innerHTML = parts.join("");
  sf.over.appendChild(layer);
}

function txKeydown(ev) {                                    // keys while typing (the browser moves the caret itself; Enter,
  if (!ET) return;                                          //  Backspace and the rest come as beforeinput)
  const mod = ev.ctrlKey || ev.metaKey, k = ev.key.toLowerCase();
  const fmt = { b: "b", i: "i", u: "u", ".": "sup", ",": "sub" };
  if ((ev.key === "ArrowUp" || ev.key === "ArrowDown") && !mod && !ev.altKey && !ET.composing) { ev.preventDefault(); return txVertical(ev.key === "ArrowUp" ? -1 : 1, ev.shiftKey); }
  if ((ev.key === "ArrowLeft" || ev.key === "ArrowRight") && !mod && !ev.altKey && !ET.composing && txOverFormula(ev.key === "ArrowLeft" ? -1 : 1, ev.shiftKey)) return ev.preventDefault();
  if ((ev.key === "Home" || ev.key === "End") && !mod && !ev.altKey && !ET.composing && txToLineEnd(ev.key === "Home" ? -1 : 1, ev.shiftKey)) return ev.preventDefault();
  if (mod && fmt[k]) { ev.preventDefault(); return txToggle(fmt[k]); }
  if (mod && k === "m") { ev.preventDefault(); return txFormula(null); }
  if (mod && k === "z") { ev.preventDefault(); return ev.shiftKey ? txRedo() : txUndo(); }
  if (mod && k === "y") { ev.preventDefault(); return txRedo(); }
  if (mod && k === "s") { ev.preventDefault(); return edSave(); }
  if (ev.key === "Escape") { ev.preventDefault(); ev.stopPropagation(); return txEnd(); }   // (the text stays picked: not up a level too)
  if (ev.key === "Tab") { ev.preventDefault(); if (ET.cell) { txEnd(); if (tbTab(ev.shiftKey ? -1 : 1)) tbTypeIn(ED.tbSel, ED.tbSel); } }   // (in a table: the next cell)
}
// ↑ and ↓: the line above or below, wrapped or not and across paragraphs, at the same place across (the place the first
// press left from, kept while they are pressed again); on the first line the text's start, on the last its end, as
// Kate does. The browser's own move went by its layout of the copy's lines, each set where ours is: Firefox's took the
// caret to the text's start (the maintainer's bug list, 2026-10-27).
function txVertical(d, extend) {
  const o = txObj();
  if (!o) return;
  txSyncSel();
  const G = txGeom(), cur = txLineOf(G, ET.f), to = G.lines[G.lines.indexOf(cur) + d];
  const x = ET.goal && !txCmp(ET.goal.at, ET.f) ? ET.goal.x : txX(cur, ET.f.i, G.st);
  let pos;
  if (!to) pos = d < 0 ? { p: 0, i: 0 } : { p: o.paras.length - 1, i: txLen(o, o.paras.length - 1) };
  else {                                                    // (a wrapped line's end is the next line's start: not on it)
    const end = !to.br && G.lines.some(l => l !== to && l.p === to.p && l.s === to.e) ? to.e - 1 : to.e;
    let pick = to.s, dist = Infinity;
    for (let i = to.s; i <= Math.max(to.s, end); i++) { const dx = Math.abs(txX(to, i, G.st) - x); if (dx < dist) { dist = dx; pick = i; } }
    pos = { p: to.p, i: pick };
  }
  ET.f = pos;
  if (!extend) ET.a = pos;
  ET.goal = { x, at: pos };
  txDraw();
}
// ← and → over a formula, and Home and End: a formula is one character with a place either side, as a typed one is. The
// browser's own move stops short of a formula that starts a line (Firefox), leaving no way to type before it, and its
// End stays before or just after one (both browsers); ← and → keep it for every other move
const txIsFormula = a => !!a && a.c == null && !a.br;
function txMoveTo(i, extend) {
  ET.f = { p: ET.f.p, i };
  if (!extend) ET.a = ET.f;
  ET.style = null;
  txDraw();
  return true;
}
function txOverFormula(d, extend) {
  txSyncSel();
  if (!extend && !txCollapsed()) {                          // (a selection: the caret to its end that way, Chromium's own stays at a guard: txCeGuard)
    ET.a = ET.f = txRange()[d < 0 ? 0 : 1];
    ET.style = null;
    txDraw();
    return true;
  }
  const i = ET.f.i, { atoms } = txAtoms(txObj().paras[ET.f.p]);
  return txIsFormula(atoms[d < 0 ? i - 1 : i]) && txMoveTo(i + d, extend);
}
function txToLineEnd(d, extend) {
  txSyncSel();
  const G = txGeom(), L = txLineOf(G, ET.f), wraps = !L.br && G.lines.some(l => l !== L && l.p === L.p && l.s === L.e);   // (a wrapped line's end is the next line's start: not on it)
  return txMoveTo(d < 0 ? L.s : wraps ? L.e - 1 : L.e, extend);
}
function txUndo() { if (!ED.undo.length) return; const pos = { a: ET.a, f: ET.f }; edUndo(); if (ET) { ET.a = pos.a; ET.f = pos.f; txDraw(true); } }
function txRedo() { if (!ED.redo.length) return; edRedo(); if (ET) txDraw(true); }

// ---------- the browser's own: an editable copy of the section's lines while it is typed in ----------
function txBaselineIn(run, sz) {                            // (the browser's baseline in a run's box: the core measures it)
  const m = getMetrics()[txFace(run)];
  return CORE.piece.baselineOffset(run, sz, (m.ascent - m.descent) / m.upem);
}
function txCeMount() {
  const sf = edSurfaceOf(ET.ref), fr = sf?.frames.find(f => f.fk === ET.ref.fk), el = fr?.el.querySelector(`[data-id="${ET.ref.id}"]`);
  if (!el) return;
  const ce = document.createElement("div");
  ce.className = "ed-ce";
  ce.contentEditable = "true";
  ce.spellcheck = true;
  ce.setAttribute("autocapitalize", "off");
  ce.setAttribute("aria-label", "Typing in the text");
  el.parentElement.appendChild(ce);
  ET.ce = ce; ET.hidden = el;
  sf.touched = true;                                        // (the copy in its sheet: drawn again after, edCanvas)
  ce.addEventListener("beforeinput", txCeBefore);
  ce.addEventListener("keydown", txKeydown);
  ce.addEventListener("compositionstart", () => { ET.composing = true; });
  ce.addEventListener("compositionend", () => { ET.composing = false; setTimeout(txCeReconcile, 0); });
  ce.addEventListener("paste", ev => { ev.preventDefault(); txSyncSel(); txPaste(ev.clipboardData); });
  const copy = ev => {                                      // (Copy's: its words, kept rich for a paste here, edClipOut)
    txSyncSel();
    if (txCollapsed()) return false;
    ev.preventDefault();
    ED.clip = edClipWords(txRich(txObj(), ...txRange()));
    edClipOut(ev.clipboardData);
    return true;
  };
  ce.addEventListener("copy", copy);
  ce.addEventListener("cut", ev => { if (copy(ev)) txBackspace(); });
  ce.addEventListener("mousedown", txCeEdge);
  ce.addEventListener("click", ev => { if (ev.target.closest(".ed-cem") && !ev.target.closest(".ed-cemb")) txFormulaAt(ev.clientX, ev.clientY); });   // (a formula in it: the formula)
  txCeRender();
  ce.focus({ preventScroll: true });
  txCeSelect();
}
function txCeUnmount() { if (ET?.ce) { ET.ce.remove(); if (ET.hidden) ET.hidden.style.visibility = ""; ET.ce = null; } }
function txCeRender() {                                     // the lines as the browser lays them out, each where ours is
  let ce = ET.ce;
  if (!ce || !ce.isConnected) { ET.ce = null; txCeMount(); return; }
  const G = txGeom(), o = G.o, st = G.st;
  const sf = edSurfaceOf(ET.ref), fr = sf.frames.find(f => f.fk === ET.ref.fk), el = fr.el.querySelector(`[data-id="${ET.ref.id}"]`);
  if (el && el !== ce) { el.style.visibility = "hidden"; ET.hidden = el; }
  Object.assign(ce.style, { left: `${o.x}px`, top: `${o.y}px`, width: `${o.w}px`, transform: o.rot ? `rotate(${o.rot}deg)` : "", transformOrigin: "0 0" });
  const m = getMetrics().Regular, a = m.ascent / m.upem, d = -m.descent / m.upem;
  ce.innerHTML = G.lines.map(L => {
    const { soft } = txAtoms(o.paras[L.p]);
    let wordsBefore = false;                                // (a run of words just drawn: a caret has a text to stand in before what comes next)
    const spans = L.runs.map(pr => {
      const r = pr.run, s0 = L.starts.get(r), sz = txSize(r, st), guard = wordsBefore ? "" : txCeGuard(s0);
      wordsBefore = "s" in r;
      if ("tex" in r) {                                     // (a formula: its box no height on the line, its drawing hung from the baseline
        const mb = mathsBox(r, sz);                         //  as the page draws it: one taller than the line moved its words down as
                                                            //  typing began, the maintainer 2026-11-05)
        const place = `height:${mb ? mb.h + mb.d : sz}px;bottom:${-(mb?.d || 0)}px`, [before, after] = txFormulaFree(L.atoms, soft, s0);
        const edge = (side, free) => free ? `<b class="ed-cemb ${side}" style="${place}"></b>` : "";   // (where a click puts the caret: txCeEdge)
        return `${guard}<span class="ed-cem" contenteditable="false" data-a="${s0}" style="width:${pr.width}px"><i style="${place}">${mb?.svg || ""}</i>${edge("l", before)}${edge("r", after)}</span>`;
      }
      if (!("s" in r)) return "";
      const shift = CORE.layout.scriptShift(r, st), sx = r.sx ?? 1, sy = r.sy ?? 1, scaled = sx !== 1 || sy !== 1;
      // (an underline where the page draws it, the font's: piece.js; not sqa-code's, which has none)
      const scale = scaled ? `display:inline-block;transform:scale(${sx},${sy});transform-origin:0 ${txBaselineIn(r, sz)}px;margin-right:${pr.width - pr.width / sx}px;` : "";   // (as the page draws it, about its baseline)
      return `<span data-a="${s0}" style="font-size:${sz}px;line-height:${a + d};${r.font ? `font-family:${CORE.fontmetrics.family(r)};` : ""}${r.b ? "font-weight:bold;" : ""}${r.i ? "font-style:italic;" : ""}${r.u ? `text-decoration:underline;${r.font !== "code" ? "text-underline-position:from-font;text-decoration-thickness:from-font;" : ""}` : ""}${r.color ? `color:${r.color};` : ""}${shift ? `position:relative;top:${shift}px;` : ""}${pr.spacing ? `word-spacing:${pr.spacing / sx}px;` : ""}${(r.track ?? L.track) ? `letter-spacing:${(r.track ?? L.track) / 1000}em;` : ""}${scale}">${esc(r.s)}</span>`;
    }).join("") + (L.runs.at(-1) && "tex" in L.runs.at(-1).run ? txCeGuard(L.starts.get(L.runs.at(-1).run) + 1) : "");
    const top = L.baseline - txBaselineIn({}, st.size), unkerned = o.paras[L.p]?.kern === 0;   // (a paragraph printed unkerned, as the page sets it)
    return `<div class="ed-cel" data-p="${L.p}" data-s="${L.s}" data-e="${L.e}" style="left:${L.x}px;top:${top}px;font-size:${st.size}px;line-height:${a + d}${unkerned ? ";font-kerning:none" : ""}">${spans || "<br>"}</div>`;
  }).join("");
  const svgs = ce.querySelectorAll(".ed-cem svg");
  for (const s of svgs) { s.setAttribute("width", "100%"); s.setAttribute("height", "100%"); s.style.display = "block"; s.style.overflow = "visible"; }
  ce.style.height = `${Math.max(...G.lines.map(L => L.baseline + txDesc(st)), st.size)}px`;
  txCeSelect();
}
// A zero-width character for the caret to stand in where a formula has no words beside it: Firefox draws no caret next
// to a formula with no text there, as at the start of a text. It is no place of its own: only where it stands (txCePos)
const txCeGuard = i => `<span class="ed-cez" data-a="${i}">\u200b</span>`;
function txFormulaFree(atoms, soft, i) {                    // [no words before it on its line, none after]
  const words = a => a?.c != null && !a.v;
  return [soft.has(i) || !words(atoms[i - 1]), soft.has(i + 1) || !words(atoms[i + 1])];
}
function txCeEdge(ev) {                                     // a press on a formula's edge: the caret that side of it (Shift: the selection to there)
  const b = ev.target.closest?.(".ed-cemb");
  if (!b) return;
  ev.preventDefault();
  const m = b.parentElement, at = { p: +m.parentElement.dataset.p, i: +m.dataset.a + (b.classList.contains("r") ? 1 : 0) };
  ET.f = at;
  if (!ev.shiftKey) ET.a = at;
  ET.style = null;
  txDraw();
}
function txCePos(node, off) {                               // a place in the copy (the browser's) to ours
  let el = node.nodeType === 3 ? node.parentElement : node;
  if (el?.classList?.contains("ed-cez")) { return { p: +el.parentElement.dataset.p, i: +el.dataset.a }; }
  const line = el?.closest?.(".ed-cel");
  if (!line) {
    if (el === ET.ce) { const ls = [...ET.ce.children]; const L = ls[Math.min(off, ls.length - 1)]; return L ? { p: +L.dataset.p, i: off >= ls.length ? +L.dataset.e : +L.dataset.s } : { p: 0, i: 0 }; }
    return null;
  }
  const p = +line.dataset.p;
  if (node.nodeType === 3) { const span = el.closest("[data-a]"); return { p, i: +span.dataset.a + txChars(node.data.slice(0, off)).length }; }
  if (el === line) { const kids = [...line.children].filter(k => k.dataset.a != null); if (off >= line.childNodes.length || !kids.length) return { p, i: +line.dataset.e }; const k = line.childNodes[off]; return { p, i: k?.dataset?.a != null ? +k.dataset.a : +line.dataset.e }; }
  const span = el.closest("[data-a]");
  if (span) return { p, i: +span.dataset.a + (off > 0 ? (span.classList.contains("ed-cem") ? 1 : txChars(span.textContent).length) : 0) };
  return { p, i: +line.dataset.s };
}
function txCeDom(pos) {                                     // ours to a place in the copy
  const lines = [...ET.ce.querySelectorAll(`.ed-cel[data-p="${pos.p}"]`)];
  const line = lines.find(l => pos.i >= +l.dataset.s && pos.i < +l.dataset.e) || lines.find(l => pos.i === +l.dataset.e) || lines[lines.length - 1];
  if (!line) return { node: ET.ce, off: 0 };
  const spans = [...line.querySelectorAll("[data-a]")];
  for (const sp of spans) {
    const a = +sp.dataset.a;
    if (sp.classList.contains("ed-cez")) { if (pos.i === a) return { node: sp.firstChild, off: sp.nextSibling ? 0 : 1 }; continue; }   // (the side the browser's keys go on from)
    const len = sp.classList.contains("ed-cem") ? 1 : txChars(sp.textContent).length;
    if (pos.i < a || pos.i > a + len) continue;
    if (sp.classList.contains("ed-cem")) { const k = [...line.childNodes].indexOf(sp); return { node: line, off: k + (pos.i > a ? 1 : 0) }; }
    const t = sp.firstChild;
    return { node: t || sp, off: t ? txChars(t.data).slice(0, pos.i - a).join("").length : 0 };
  }
  return { node: line, off: pos.i <= +line.dataset.s ? 0 : line.childNodes.length };
}
function txCeSelect() {
  if (!ET?.ce || ET.composing) return;
  const a = txCeDom(ET.a), f = txCeDom(ET.f), sel = getSelection();
  try { sel.setBaseAndExtent(a.node, a.off, f.node, f.off); } catch {}
  txCeMarks();
}
function txCeMarks() {                                      // the formulas in the selection lit (the browser's own highlight draws nothing on one)
  const [A, B] = txRange();
  for (const el of ET.ce.querySelectorAll(".ed-cem")) {
    const at = { p: +el.parentElement.dataset.p, i: +el.dataset.a };
    el.classList.toggle("ed-cemon", txCmp(A, at) <= 0 && txCmp(at, B) < 0);
  }
}
function txSyncSel() {                                      // the browser's selection (in the copy) to ours
  if (!ET?.ce) return;
  const sel = getSelection();
  if (!sel.rangeCount || !ET.ce.contains(sel.anchorNode)) return;
  const a = txCePos(sel.anchorNode, sel.anchorOffset), f = txCePos(sel.focusNode, sel.focusOffset);
  if (a) ET.a = a;
  if (f) ET.f = f;
}
document.addEventListener("selectionchange", () => {    // (the style chosen for what is typed next goes only when the caret is moved
  if (!ET?.ce || ET.composing) return;                     //  elsewhere, not where the editor put it: "x10^" raises its power)
  const a = ET.a, f = ET.f;
  txSyncSel();
  if (a?.p !== ET.a?.p || a?.i !== ET.a?.i || f?.p !== ET.f?.p || f?.i !== ET.f?.i) ET.style = null;
  txCeMarks();
  edRefreshChrome(); txSelBar();
});
function txCeBefore(ev) {
  if (!ET || ev.isComposing || ev.inputType === "insertCompositionText") return;
  ev.preventDefault();
  const r = ev.getTargetRanges?.()[0];                      // (where it would change; a caret's own place from the selection: Firefox
  if (r && !r.collapsed) { const a = txCePos(r.startContainer, r.startOffset), b = txCePos(r.endContainer, r.endOffset); if (a && b) { ET.a = a; ET.f = b; } }   //  puts a caret before a formula after it here)
  else txSyncSel();
  const del = txCmp(ET.a, ET.f) !== 0;
  switch (ev.inputType) {
    case "insertText": case "insertReplacementText": return txInsertText(ev.data ?? ev.dataTransfer?.getData("text/plain") ?? "");
    case "insertFromPaste": case "insertFromDrop": return txPaste(ev.dataTransfer);
    case "insertParagraph": return txSplit();
    case "insertLineBreak": return txBreak();
    case "deleteContentBackward": case "deleteWordBackward": case "deleteSoftLineBackward": case "deleteHardLineBackward": return del ? txBackspace() : txBackspace(ev.inputType !== "deleteContentBackward");
    case "deleteContentForward": case "deleteWordForward": return del ? txBackspace() : txForwardDelete(ev.inputType === "deleteWordForward");
    case "formatBold": return txToggle("b");
    case "formatItalic": return txToggle("i");
    case "formatUnderline": return txToggle("u");
    case "formatSuperscript": return txToggle("sup");
    case "formatSubscript": return txToggle("sub");
    case "historyUndo": return txUndo();
    case "historyRedo": return txRedo();
  }
}
function txCeReconcile() {                                  // an input method's text, which the browser put in itself: ours from it
  if (!ET?.ce) return;
  const o = txObj(), sel = getSelection(), caret = sel.rangeCount ? txCePos(sel.focusNode, sel.focusOffset) : null;
  for (const line of ET.ce.querySelectorAll(".ed-cel")) {
    const p = +line.dataset.p, s = +line.dataset.s, e = +line.dataset.e, { atoms } = txAtoms(o.paras[p]);
    const now = [...line.childNodes].map(n => n.nodeType === 3 ? n.data : n.classList?.contains("ed-cem") ? "\ufffc" : n.nodeName === "BR" ? "" : n.textContent).join("").replace(/\u200b/g, "");
    const was = atoms.slice(s, e).filter(a => !a.v).map(a => a.c ?? (a.br ? "" : "\ufffc")).join("");   // (a virtual space is not drawn)
    if (now === was) continue;
    const A = txChars(was), B = txChars(now);
    let k = 0; while (k < A.length && k < B.length && A[k] === B[k]) k++;
    let j = 0; while (j < A.length - k && j < B.length - k && A[A.length - 1 - j] === B[B.length - 1 - j]) j++;
    ET.a = { p, i: s + k }; ET.f = { p, i: s + A.length - j };
    const add = B.slice(k, B.length - j).join("").replace(/\ufffc/g, "");
    if (add) txInsertText(add); else txBackspace();
    return;
  }
  if (caret) { ET.a = ET.f = caret; }
  txCeRender();
}

// ---------- the text tools (edpage.js shows them in the toolbar's row while a text is typed in) ----------
const TX_SYMBOLS = [                                        // (rows: signs and units, a reaction's arrows, a step's number)
  ["Signs", ["×", "·", "−", "±", "°", "Ω", "μ", "λ", "θ", "Δ", "π", "ρ", "≈", "⁻¹", "²", "³"]],
  ["Reactions", ["⇌", "→", "←", "↔"]],                       // (chemistry's equations are text: sqa-font's arrows, as printed)
  ["Steps", Array.from({ length: 20 }, (_, i) => String.fromCodePoint(0x2460 + i))],   // (① to ⑳: sqa-font draws them)
];
// A character's size, colour and scale (sx and sy as one), on the selection or what is typed next, and the indent of the
// paragraphs it is in (`hang`: where the lines after the first start): the text controls the hidden-data decision keeps
// (docs/site/editor.md, Decisions). A value as the text's own (its size, black, 100%) is no setting.
function txSetChar(k, raw) {
  const o = txObj();
  if (!o) return;
  const v = k === "color" ? raw : parseFloat(String(raw).replace(",", "."));
  if (k !== "color" && !(Number.isFinite(v) && v >= 0)) return;
  if (k === "hang") return txEdit((o2, s2) => {
    const [A, B] = txRange();
    for (let p = A.p; p <= B.p; p++) {
      if (v > 0) o2.paras[p].hang = v; else delete o2.paras[p].hang;
      const { atoms, soft } = txAtoms(o2.paras[p]);
      txWrite(o2, p, atoms, soft, 0, s2);
    }
  });
  const own = txStyleOf(o, edStyle(ET.ref.fk));
  const put = st0 => {
    const st = { ...st0 };
    if (k === "size") { if (v > 0 && v !== own.size) st.size = v; else delete st.size; }
    if (k === "scale") { if (v > 0 && v !== 100) st.sx = st.sy = v / 100; else { delete st.sx; delete st.sy; } }
    if (k === "color") { if (v && v.toLowerCase() !== "#000000") st.color = v; else delete st.color; }
    return st;
  };
  if (txCollapsed()) { ET.style = put(txStyleAt(o, ET.f)); return txDraw(); }
  txRestyle(put);
}
function txCharPop(anchor) {                                // (its values: the caret's, or the selection's first character's)
  const o = txObj(), st = txToolsState()?.st || {}, own = txStyleOf(o, edStyle(ET.ref.fk)), para = o.paras[txMin(ET.a, ET.f).p] || {};
  const fld = (l, k, v, unit) => `<label class="ed-fld"><span>${l}</span><span class="field ed-num"><input inputmode="decimal" data-txset="${k}" value="${esc(v)}"><i>${unit}</i></span></label>`;
  edPop(anchor, `<div class="pop-pad">
    <div class="ed-grid3">${fld("Size", "size", edNum(st.size ?? own.size), "pt")}${fld("Scale", "scale", edNum(Math.round((st.sx ?? 1) * 1000) / 10), "%")}
      <label class="ed-fld"><span>Colour</span><input type="color" data-txset="color" value="${/^#[0-9a-f]{6}$/i.test(st.color || "") ? st.color : "#000000"}"></label></div>
    ${fld("Lines after the first start at", "hang", edNum(para.hang || 0), "pt")}
    <p class="hint">On the words highlighted, or what you type next; the start, on the paragraphs they are in.</p></div>`, "ed-charpop");
}
document.addEventListener("change", ev => { const k = ev.target.dataset?.txset; if (k && ET) txSetChar(k, ev.target.value); });
function txRefocus() { ET?.ce?.focus({ preventScroll: true }); }
document.addEventListener("pointerdown", ev => { if (ev.target.closest?.("[data-tx]") && ev.pointerType === "mouse") ev.preventDefault(); });   // (the caret keeps the keys)
document.addEventListener("click", ev => {
  const t = ev.target.closest("[data-tx]");
  if (!t || !ET) return;
  ev.preventDefault();
  const d = t.dataset;
  if (d.tx !== "char") txRefocus();
  switch (d.tx) {
    case "char": return txCharPop(t);                       // (its fields take the keys: the caret's place kept, ET)
    case "b": case "i": case "u": case "sup": case "sub": return txToggle(d.tx);
    case "font": return txToggle("font", "code");             // (code: set in sqa-code)
    case "maths": return txFormula(null);
    case "undo": return txUndo();
    case "redo": return txRedo();
    case "align": if (t.closest(".ed-poplayer")) edPopClose(); return txEdit(o => { for (const p of o.paras) { if (d.v === "l") delete p.align; else p.align = d.v; } });
    case "alignmenu": return edPop(t, txAlignHtml(), "ed-alignpop");   // (the four, the one set lit: edpage.js)
    case "sym": return edPop(t, `<div class="pop-pad">${TX_SYMBOLS.map(([name, row]) => `<div class="ed-symhead">${name}</div><div class="ed-syms">${row
      .map(s => `<button class="ed-sym" data-tx="ins" data-v="${esc(s)}">${esc(s)}</button>`).join("")}</div>`).join("")}</div>`, "ed-sympop");
    case "ins": {
      edPopClose(); txRefocus();
      const v = d.v;
      if (v === "⁻¹" || v === "²" || v === "³") {           // (a unit's power: superscript digits, as the papers set them)
        const o = txObj(), st = { ...txStyleAt(o, txMin(ET.a, ET.f)), sup: 1 };
        delete st.sub; delete st.size;
        return txInsertAtoms(Array.from(v === "⁻¹" ? "−1" : v === "²" ? "2" : "3").map(c => ({ c, st })), null);
      }
      return txInsertText(v);
    }
  }
});
// bold to subscript, the same keys in the toolbar's row and the compact bar (attr: how each says what it does), and Code
// in a computing course's
const txStyleBtns = attr => [["b", "Bold", "Ctrl+B", "<b>B</b>"], ["i", "Italic", "Ctrl+I", "<i>I</i>"], ["u", "Underline", "Ctrl+U", "<u>U</u>"], ["sup", "Superscript", "Ctrl+.", "<span>x<sup>2</sup></span>"], ["sub", "Subscript", "Ctrl+,", "<span>x<sub>2</sub></span>"]]
  .map(([k, name, keys, l]) => `<button class="iconbtn ed-tb" ${attr}="${k}" aria-pressed="false" aria-label="${name}" title="${name} (${keys})">${l}</button>`).join("");
const txCoded = () => C.profile.family === "computing";
const TX_CODE_TITLE = "Set as code, in the code font (as the papers print programs)";
// words highlighted: a compact bar of the text tools by them (above with a mouse; below on a touch screen, where the
// system's own menu is above); its keys act on the press, so the highlight stays
function txSelBar() {
  let bar = $(".ed-selbar");
  const sel = getSelection();
  const on = ET?.ce && !ET.composing && !FX && !txCollapsed() && sel.rangeCount && ET.ce.contains(sel.anchorNode);
  const r = on && sel.getRangeAt(0).getBoundingClientRect();
  if (!on || (!r.width && !r.height)) { bar?.remove(); return; }
  if (!bar) {
    bar = html(`<div class="ed-selbar ed-float" role="toolbar" aria-label="The words highlighted">
      ${txStyleBtns("data-txq")}${txCoded() ? `<button class="iconbtn ed-tb" data-txq="font" aria-pressed="false" aria-label="Code" title="${TX_CODE_TITLE}"><span class="ed-code">{ }</span></button>` : ""}</div>`).firstChild;
    $("#app").appendChild(bar);
  }
  const st = txToolsState()?.st || {};
  for (const b of bar.querySelectorAll("[data-txq]")) b.setAttribute("aria-pressed", String(b.dataset.txq === "font" ? txFaced(st) : !!st[b.dataset.txq]));
  const bw = bar.offsetWidth, bh = bar.offsetHeight;
  let top = edCoarse() ? r.bottom + 30 : r.top - bh - 8;
  if (top < ($(".ea-bar")?.getBoundingClientRect().bottom ?? 0) + 8) top = r.bottom + 12;   // (not under the editor's bar)
  bar.style.left = `${Math.max(8, Math.min(innerWidth - bw - 8, r.left + r.width / 2 - bw / 2))}px`;
  bar.style.top = `${Math.min(innerHeight - bh - 8, top)}px`;
}
document.addEventListener("pointerdown", ev => { const b = ev.target.closest?.("[data-txq]"); if (!b || !ET) return; ev.preventDefault(); txToggle(b.dataset.txq, b.dataset.txq === "font" ? "code" : 1); }, true);
addEventListener("scroll", () => { if ($(".ed-selbar")) txSelBar(); }, { passive: true });
function txToolsState() {                                   // what the text tools show: the style at the caret, the hints
  if (!ET) return null;
  const o = txObj();
  if (!o) return null;
  txFix(o);
  const st = txCollapsed() ? txStyleAt(o, ET.f) : (() => { const A = txMin(ET.a, ET.f), { atoms } = txAtoms(o.paras[A.p]); return atoms[A.i]?.st || {}; })();
  return { st, align: o.paras[0]?.align || "l", note: ET.hint || "" };
}

// ---------- formulas: edited as they look (MathLive), what they print as beside it (MathJax), LaTeX on the side ----------
// MathLive is the visual editor: a formula is typed and changed as it looks (a fraction with "/", a power with "^", the
// keys below, or its own keyboard on a touch screen), without LaTeX. It keeps the LaTeX of whatever is not changed as it
// was, so a formula opened and closed is untouched and an edit changes only what was edited (on the test set, 118 of
// 119 formulas drawn as before but for the digit changed); \prescript (nuclides) and ½ are its macros, written back as
// the bank has them. "Prints as" is MathJax's drawing (the field's own look is MathLive's); the LaTeX is a side option.
// A sign or a digit picked in the field (or at its caret) shows the formula's own setting for it, as the converter
// fitted it to the paper: the space either side of its relations (= ≈ < →) or of its binary operators (+ − ×), its
// arrows' length, its numbers' size (MathType's, smaller than its letters, or as big); a run's rel, bin, arrow and num
// (docs/format.md).
const TX_PAL = {
  Shapes: [["\\frac{□}{□}", "A fraction"], ["□^{□}", "A power"], ["□_{□}", "A subscript"], ["\\sqrt{□}", "A root"], ["\\vec{□}", "A vector"], ["\\bar{□}", "A mean"],
           ["\\prescript{□}{□}{\\mathrm{X}}", "A nuclide"], ["\\Delta □", "A change in"], ["\\left(□\\right)", "Tall brackets"], ["\\mathrm{□}", "Upright letters"]],
  Signs: ["\\times", "\\cdot", "\\pm", "-", "\\div", "=", "\\approx", "\\neq", "\\le", "\\ge", "\\to", "\\propto", "^{\\circ}", "\\infty", "\\sum"],
  Greek: ["\\alpha", "\\beta", "\\gamma", "\\delta", "\\Delta", "\\epsilon", "\\theta", "\\lambda", "\\mu", "\\pi", "\\rho", "\\sigma", "\\tau", "\\phi", "\\omega", "\\Omega"],
};
// Into the field and back: the bank's ½ (one character, as printed) as a macro; a nuclide's \prescript{A}{Z}{X} (which
// MathLive does not know) as scripts on an empty base, {}^{A}_{Z}X, whose numbers it edits, and back (in either order,
// braced or not, as MathLive writes them; only before a symbol or a letter, as a nuclide is).
const FX_ARG = "((?:[^{}]|\\{[^{}]*\\})*)", FX_SCR = "(\\{(?:[^{}]|\\{[^{}]*\\})*\\}|\\\\[a-zA-Z]+|[^\\\\{}\\s])";
const FX_PRE = new RegExp(`\\\\prescript\\{${FX_ARG}\\}\\{${FX_ARG}\\}\\{${FX_ARG}\\}`, "g");
const FX_NUC = new RegExp(`\\{\\}(?:\\^${FX_SCR}_${FX_SCR}|_${FX_SCR}\\^${FX_SCR})(\\\\mathrm\\{[^{}]*\\}|\\{(?:[^{}]|\\{[^{}]*\\})*\\}|[A-Za-z])`, "g");
const fxUnbrace = s => s.startsWith("{") ? s.slice(1, -1) : s;
const fxInto = t => t.replace(/½/g, "\\half ").replace(FX_PRE, (m, a, z, x) => `{}^{${a}}_{${z}}${/^(\\mathrm\{[^{}]*\}|[A-Za-z])$/.test(x) ? x : `{${x}}`}`);
const fxOutOf = t => t.replace(/\\half ?/g, "½").replace(FX_NUC, (m, a1, z1, z2, a2, x) => `\\prescript{${fxUnbrace(a1 ?? a2)}}{${fxUnbrace(z1 ?? z2)}}{${fxUnbrace(x)}}`);
let FX = null;                                              // the formula open: {target, fresh, tex, size, own, own0, mf, pop, snap0, undo0, shown}
const FX_SETTINGS = ["ss", "ss2", "fs", "rel", "bin", "num", "n1", "d1", "arrow", "vec", "digits", "letters", "word", "sy", "dy", "eq"];   // a formula's own settings (its scripts' share, its digits' face: the converter's alone; its document's style)
const fxOwnOf = r => Object.fromEntries(FX_SETTINGS.filter(k => r[k] != null).map(k => [k, r[k]]));
const fxParams = own => ED.q?.maths_styles?.[own.eq ?? 0] ?? null;   // (its document's equation style, {params, cdot?, point?}: absent eq, the paper's)
const FX_REL = { "=": "=", "\\approx": "≈", "\\ne": "≠", "\\neq": "≠", "<": "<", ">": ">", "\\le": "≤", "\\leq": "≤", "\\ge": "≥",
  "\\geq": "≥", "\\to": "→", "\\rightarrow": "→", "\\longrightarrow": "⟶", "\\leftarrow": "←", "\\Rightarrow": "⇒", "\\propto": "∝",
  "\\equiv": "≡", "\\sim": "∼" };
const FX_BIN = { "+": "+", "-": "−", "\\times": "×", "\\pm": "±", "\\mp": "∓", "\\div": "÷" };
const FX_ARROW = new Set(["→", "⟶", "←", "⇒", "↔"]);       // (the relations that are arrows: theirs is a length too)
// A new formula's size over its text's: as the question's other formulas in its document stand to theirs (the median),
// else MathType's 12 pt maths in 11 pt text, as the papers print them (their formulas 1.09 times their text's size, the
// schemes' 1.07-1.10 at the median, by the document)
function txFxShare(doc) {
  const q = ED.q, style = doc === "ms" ? q.ms_style : q.style, f = [];
  const frames = doc === "ms" ? [...Object.values(q.ms || {}), q.ms_head] : Object.values(q.pieces || {});
  for (const fr of frames) for (const o of objectsIn(fr?.objects)) if (o.t === "text") for (const p of o.paras || [])
    for (const r of p.runs || []) if ("tex" in r) f.push((r.size ?? o.size ?? style.size) / (o.size ?? style.size));
  f.sort((a, b) => a - b);
  return f.length ? f[f.length >> 1] : 12 / 11;
}
function txFormula(target) {                                // target: null (a new one at the caret), {p, i} (the edited text's),
  const fresh = target?.fresh;                              //  {ref} (a formula object), {fresh} (a new formula object)
  const o = fresh ? null : target?.ref ? edFind(edObjects(target.ref.fk, ED.q), target.ref.id) : txObj();
  if (!o && !fresh) return;
  let tex = "", size = null, own = {}, at = null;
  const fresh0 = !target || fresh, inScheme = fresh0 && edSplit(fresh ? target.at.fk : ET?.ref?.fk ?? "q:")[0] === "ms";
  if (inScheme && ED.q?.maths_styles?.length > 1) own = { eq: 1 };   // (a new one in the scheme: the scheme's equation style)
  if (fresh) size = round2(edStyle(target.at.fk).size * txFxShare(edSplit(target.at.fk)[0]));
  else if (target?.ref) { const r = o.paras[0].runs.find(x => "tex" in x); tex = r.tex; size = r.size ?? o.size ?? edStyle(target.ref.fk).size; own = fxOwnOf(r); at = target; }
  else if (target) { const a = txAtoms(o.paras[target.p]).atoms[target.i]; tex = a.tex; size = a.size ?? o.size ?? edStyle(ET.ref.fk).size; own = fxOwnOf(a); at = target; }
  else size = round2((txStyleAt(o, ET.f).size ?? o.size ?? edStyle(ET.ref.fk).size) * txFxShare(edSplit(ET.ref.fk)[0]));
  const tab = TX_PAL[store.get("ed-fxtab")] ? store.get("ed-fxtab") : "Shapes";
  const keys = name => TX_PAL[name].map(x => { const [t, d] = Array.isArray(x) ? x : [x, x];
    return `<button class="ed-fxkey" data-fx="ins" data-v="${esc(t)}" title="${esc(d)}"><span class="ed-fxk" data-tex="${esc(t.replace(/□/g, "\\square"))}"></span></button>`; }).join("");
  const pop = edPopAt(0, 0, `<div class="ed-fx" role="dialog" aria-label="Formula">
    <div class="ed-fxhead"><b>${at ? "Formula" : "New formula"}</b></div>
    <div class="ed-mfbox"><span class="hint">Loading…</span></div>
    <div class="ed-fxprints"><span class="ed-fxlbl">Prints as</span><div class="ed-fxpre" aria-live="polite"></div></div><div class="ed-fxerr" hidden></div>
    <div class="ed-fxown" hidden></div>
    <details class="ed-fxmore"><summary>This formula</summary><div class="ed-fxall"></div></details>
    <div class="tabs ed-fxtabs">${Object.keys(TX_PAL).map(n => `<button data-fx="tab" data-v="${n}" aria-selected="${n === tab}"><span class="lbl">${n}</span></button>`).join("")}</div>
    <div class="ed-fxpal">${keys(tab)}</div>
    <details class="ed-fxlatex"><summary>LaTeX</summary><textarea class="ed-fxsrc" spellcheck="false" autocapitalize="off" autocomplete="off" autocorrect="off" rows="2" aria-label="The formula in LaTeX">${esc(tex)}</textarea></details>
    <div class="ed-fxacts">${at ? btn("Remove", "trash", { sm: true, kind: "ghost", attrs: 'data-fx="remove"' }) : ""}<span class="grow"></span>${btn("Cancel", "", { sm: true, attrs: 'data-fx="cancel"' })}${btn("Done", "check", { sm: true, kind: "primary", attrs: 'data-fx="done"' })}</div></div>`, "ed-fxpop", true);
  FX = { target: at, fresh, place: fresh ? target.at : null, tex, size, own, own0: { ...own }, pop, keys,   // (place: where a new one goes;
          at0: at, snap0: edSnap(), undo0: ED.undo.length, shown: at ? JSON.stringify([tex.trim(), own]) : null };   //  as it opened, and as shown: txFxApply)
  txFxAll();
  txFxPlace(at);
  FX.grown = new ResizeObserver(txFxAgain);                 // (MathLive come, a fold opened: placed again, in view)
  FX.grown.observe(pop);
  pop.addEventListener("keydown", ev => {                   // (Enter: done; Esc: as it was)
    if (ev.key === "Enter" && !ev.shiftKey && !ev.target.closest("textarea")) { ev.preventDefault(); txFxDone(); }
    if (ev.key === "Escape") { ev.preventDefault(); ev.stopPropagation(); txFxEnd(false); }
  }, true);
  $(".ed-fxsrc", pop).addEventListener("input", ev => { if (FX?.mf) { FX.mf.value = fxInto(ev.target.value); } txFxPreview(); });
  edMathLive().then(ML => {
    if (!FX || FX.pop !== pop) return;
    const mf = new ML.MathfieldElement();
    mf.className = "ed-mf";
    $(".ed-mfbox", pop).replaceChildren(mf);                // (on the page before it is set up: MathLive's rule)
    mf.macros = { ...mf.macros, half: { args: 0, def: "\\frac{1}{2}", expand: false } };
    mf.smartMode = false;
    mf.value = fxInto(tex);
    FX.mf = mf;
    if (!txFxAgain.heard) { window.mathVirtualKeyboard?.addEventListener?.("geometrychange", txFxAgain); txFxAgain.heard = true; }
    if (at) FX.shown = JSON.stringify([txFxTex(), FX.own]);   // (as the field writes it: opening changes nothing)
    mf.addEventListener("input", () => { const s = $(".ed-fxsrc", pop); if (document.activeElement !== s) s.value = fxOutOf(mf.getValue("latex")); txFxPreview(); txFxOwn(); });
    mf.addEventListener("selection-change", () => txFxOwn());
    mf.focus();
    txFxPreview();
  }, () => { $(".ed-mfbox", pop).innerHTML = `<span class="hint">The formula editor could not load: change the LaTeX below.</span>`; $(".ed-fxlatex", pop).open = true; });
  txFxKeys(pop);
}
// Where the formula editor stands (the maintainer, 2026-11-03). With a mouse: clear of the formula, under
// it where it fits, else over it; where neither holds it, the page scrolled to bring the formula up under the editor's
// bar, then under it; beside it only where no height does. On a touch screen: over the page, from the editor's bar to
// the keyboard (the system's, or MathLive's formula keyboard), as wide as the screen, the formula left under it.
function txFxPlace(at) {
  const pop = FX.pop, bar = ($(".ea-bar")?.getBoundingClientRect().bottom ?? 0) + 8;
  if (edCoarse()) {
    const vv = window.visualViewport, kb = innerHeight - (window.mathVirtualKeyboard?.visible ? mathVirtualKeyboard.boundingRect.height : 0);   // (its height: it says it has come as it starts to slide up)
    const top = Math.max(bar, (vv?.offsetTop ?? 0) + 8), bottom = Math.min(kb, vv ? vv.offsetTop + vv.height : innerHeight) - 8;
    Object.assign(pop.style, { left: "8px", top: `${top}px`, width: `${innerWidth - 16}px`, height: `${Math.max(160, bottom - top)}px`, maxHeight: "none" });
    return;
  }
  const pw = pop.offsetWidth, ph = pop.offsetHeight, fits = a => innerHeight - a.bottom >= ph + 12 || a.top - bar >= ph + 8;
  let a = txAnchor(at);
  if (!fits(a) && a.top > bar + 12) { window.scrollBy({ top: a.top - bar - 12, behavior: "instant" }); a = txAnchor(at); }
  let left = Math.max(8, Math.min(innerWidth - pw - 8, a.left)), top;
  if (innerHeight - a.bottom >= ph + 12) top = a.bottom + 4;
  else if (a.top - bar >= ph + 8) top = a.top - ph - 4;
  else {                                                    // (no height holds it: beside, at the right where there is room)
    top = Math.max(bar, Math.min(innerHeight - ph - 8, a.top));
    left = innerWidth - a.right >= pw + 16 ? a.right + 8 : Math.max(8, a.left - pw - 8);
  }
  Object.assign(pop.style, { left: `${left}px`, top: `${top}px`, maxHeight: `${innerHeight - top - 8}px` });   // (never past the screen's foot: taller
}                                                           //  than the room under the bar, its Cancel and Done stay at its foot, the rest scrolling)
const txFxAgain = () => { if (FX?.pop.isConnected) txFxPlace(FX.target); };   // (the keyboard come or gone, the editor grown)
window.visualViewport?.addEventListener("resize", txFxAgain);
function txAnchor(at) {                                     // the formula, or the place it goes: {left, right, top, bottom} on the screen
  const P = FX?.place, psf = P && edSurfaceOf(P), pfr = psf?.frames.find(f => f.fk === P.fk);   // (a new one placed: its place)
  const box = (left, top, w, h) => ({ left, top, right: left + w, bottom: top + h });
  if (pfr) { const b = pfr.el.getBoundingClientRect(); return box(b.left + P.x * psf.s, b.top + P.y * psf.s, 20, 24); }
  const F = ET ? txFrame() : null;
  if (at?.ref) { const sf = edSurfaceOf(at.ref), b = sf && edBoxOf(sf, at.ref), r = sf?.el.getBoundingClientRect(); return b ? box(r.left + b.x, r.top + b.y, b.w, b.h) : box(100, 180, 20, 20); }
  if (F) { const G = txGeom(), pos = at || ET.f, L = txLineOf(G, pos), x = txX(L, pos.i, G.st), r = F.sf.el.getBoundingClientRect(), y = r.top + F.y;   // (the caret's line)
    return { left: r.left + F.x + x * F.s - 20, right: r.left + F.x + x * F.s + 20, top: y + (L.baseline - txAsc(G.st)) * F.s - 4, bottom: y + (L.baseline + txDesc(G.st)) * F.s + 6 }; }
  return box(100, 180, 20, 20);
}
async function txFxKeys(pop) {                              // (the keys drawn by MathJax, as they will print)
  for (const k of $$(".ed-fxk:empty", pop)) {
    try { const r = await edTypeset(k.dataset.tex, 14); if (r.ok && k.isConnected) k.innerHTML = r.svg; } catch { k.textContent = k.dataset.tex; }
  }
}
const txFxTex = () => FX?.mf ? fxOutOf(FX.mf.getValue("latex")).trim() : $(".ed-fxsrc", FX.pop).value.trim();
let fxTimer = null;
function txFxPreview() {                                    // what the formula prints as, drawn by MathJax as it is typed
  clearTimeout(fxTimer);
  fxTimer = setTimeout(async () => {
    if (!FX) return;
    const tex = txFxTex(), pre = $(".ed-fxpre", FX.pop), err = $(".ed-fxerr", FX.pop);
    if (!tex) { pre.innerHTML = ""; err.hidden = true; return; }
    try {
      const own = { ...FX.own }, r = await edTypeset(tex, FX.size, own, fxParams(own));
      if (!FX || txFxTex() !== tex || JSON.stringify(own) !== JSON.stringify(FX.own)) return;
      if (r.ok) {
        txFxApply(tex, own, r);                             // (into the question at once)
        pre.innerHTML = r.svg;
        const svg = pre.firstElementChild, k = 1.6;
        svg.setAttribute("width", `${r.w * k}px`); svg.setAttribute("height", `${(r.h + r.d) * k}px`); svg.style.overflow = "visible";
        err.hidden = true;
      } else { err.hidden = false; err.textContent = "Not finished yet: the formula has a gap or a mistake"; }
    } catch (e) { err.hidden = false; err.textContent = e.message; }
  }, 100);
}
function txFxIns(t) {                                       // a key: into the field, what is picked inside its first box
  if (!FX.mf) return txFxInsLatex(t);
  const k = t.indexOf("□");
  const ml = k < 0 ? t : t.slice(0, k) + "#@" + t.slice(k + 1).replace(/□/g, "#?");
  FX.mf.executeCommand(["insert", fxInto(ml), { selectionMode: "placeholder", focus: true }]);
  FX.mf.focus();
}
function txFxInsLatex(t) {                                  // (the field not loaded: the key into the LaTeX)
  const src = $(".ed-fxsrc", FX.pop), a = src.selectionStart, b = src.selectionEnd, sel = src.value.slice(a, b);
  const first = t.indexOf("□"), ins = first >= 0 ? t.replace("□", sel).replace(/□/g, "") : t;
  src.setRangeText(ins, a, b, "end");
  src.focus();
  txFxPreview();
}
// The formula as typed goes into the question at once (the maintainer's bug list, 2026-10-26), with each
// change that typesets: a new one placed (or put in at the caret) with its first, then changed in place; one left with
// a gap or a mistake keeps its last good form. The session is one undo step (FX.snap0, FX.undo0: the question and its
// undo list as it opened). Done, Enter, a click outside, another popover, the site's mode changing or leaving the page
// keep it; Cancel and Esc put the question back as it was (txFxEnd)
function txFxApply(tex, own, r) {
  const shown = JSON.stringify([tex, own]);
  if (shown === FX.shown) return;                           // (as it is in the question already)
  FX.shown = shown;
  edAddMaths({ [mathsKey(tex, FX.size, own)]: { w: r.w, h: r.h, d: r.d, svg: r.svg } });   // (scaled from when its text's size changes)
  const t = FX.target, set = (run, was) => {               // (its settings as left; a printed box no longer its own)
    for (const k of FX_SETTINGS) { if (own[k] != null) run[k] = own[k]; else delete run[k]; }
    if (was !== tex) delete run._ph;
    return run;
  };
  if (FX.fresh) {                                           // (a new formula object: placed, then changed in place)
    edPlace({ t: "text", w: Math.ceil(r.w + 2), paras: [{ runs: [set({ tex, size: FX.size })] }] }, r.h + r.d, FX.place);
    FX.fresh = false; FX.target = { ref: ED.sels[0] };
  } else if (t?.ref) {
    const o = edFind(edObjects(t.ref.fk), t.ref.id);
    const run = o?.paras[0].runs.find(x => "tex" in x);
    if (run) { set(run, run.tex).tex = tex; o.w = Math.ceil(r.w + 2); edRefresh(); }   // (its width the formula's, as one placed)
  } else if (t) {                                           // (one in the text typed in)
    const o = txObj();
    if (o) { const { atoms, soft } = txAtoms(o.paras[t.p]); atoms[t.i] = set({ ...atoms[t.i], tex }, atoms[t.i].tex); txWrite(o, t.p, atoms, soft, t.i, txStyleOf(o, edStyle(ET.ref.fk))); txDraw(true); }
  } else {                                                  // (a new one at the caret: put in, then changed in place)
    txInsertAtoms([set({ tex, size: FX.size })], null);
    FX.target = { p: ET.a.p, i: ET.a.i - 1 };
  }
  if (FX.mf && !FX.pop.contains(document.activeElement)) FX.mf.focus();   // (the text drawn again took the focus)
}
async function txFxDone() {
  if (!FX) return;
  const tex = txFxTex();
  if (!tex) return FX.target ? txFxRemove() : txFxEnd(false);   // (emptied: the formula goes; a new one never typed: nothing)
  const own = { ...FX.own };
  let r;
  try { r = await edTypeset(tex, FX.size, own, fxParams(own)); }
  catch (err) {                                            // (MathJax not loaded: said, and Done tries again next time)
    if (FX) { const box = $(".ed-fxerr", FX.pop); box.hidden = false; box.textContent = `The formula could not be drawn (${err?.message || "MathJax did not load"}): check the connection and press Done again`; }
    return;
  }
  if (!FX) return;
  if (!r.ok) { const err = $(".ed-fxerr", FX.pop); err.hidden = false; err.textContent = "The formula has a gap or a mistake: finish it, or Cancel"; return; }
  txFxApply(tex, own, r);
  txFxEnd(true);
}
function txFxAt() {                                        // the relations, binary operators and digits picked in the field, or either side of its caret
  const mf = FX?.mf;
  if (!mf) return [];
  const near = mf.selectionIsCollapsed ? [mf.position, mf.position + 1].map(k => mf.getElementInfo(k)?.latex) : [mf.getValue(mf.selection, "latex")];
  const out = [], add = at => { if (!out.some(x => x.k === at.k)) out.push(at); };
  for (const t of near.map(x => (x || "").trim())) {
    if (FX_REL[t]) { add({ k: "rel", c: FX_REL[t] }); if (FX_ARROW.has(FX_REL[t])) add({ k: "arrow", c: FX_REL[t] }); }
    else if (FX_BIN[t]) add({ k: "bin", c: FX_BIN[t] });
    else if (/^\d+$/.test(t)) add({ k: "num" });
  }
  return out;
}
const FX_STEP = {                                           // a stepped setting: its step, bounds, what it is without one of its own
  rel: { step: 0.05, min: 0, max: 1, std: () => SITE.mathjax.style.space.thickmathspace, label: c => `Space around ${c}`, every: "Every =, ≈, <, → in this formula" },
  bin: { step: 0.05, min: 0, max: 1, std: () => SITE.mathjax.style.space.mediummathspace, label: c => `Space around ${c}`, every: "Every +, −, ×, ± in this formula" },
  arrow: { step: 0.1, min: 0.5, max: 4, std: c => SITE.mathjax.arrows?.[c.codePointAt(0)] ?? 1, label: () => "Arrow length", every: "Every arrow in this formula" },
};
function txFxOwn() {                                        // the formula's own settings for what is picked: its spaces, arrows, numbers' size
  const box = FX && $(".ed-fxown", FX.pop);
  if (!box) return;
  const ats = txFxAt();
  FX.at = ats;
  box.hidden = !ats.length;
  box.innerHTML = ats.map(at => {
    if (at.k === "num") {
      const full = FX.own.num != null;
      return `<div class="ed-fxset"><span class="ed-fxlbl">Numbers</span><div class="tabs ed-seg" role="radiogroup" aria-label="The numbers' size">
        <button role="radio" data-fx="own" data-k="num" data-v="" aria-checked="${!full}" title="Smaller than its letters, as the papers set them (11 pt in 12 pt)">Smaller</button>
        <button role="radio" data-fx="own" data-k="num" data-v="1" aria-checked="${full}" title="As big as its letters">Full size</button></div></div>`;
    }
    const S = FX_STEP[at.k], v = FX.own[at.k] ?? S.std(at.c), mine = FX.own[at.k] != null;
    return `<div class="ed-fxset"><span class="ed-fxlbl" title="${esc(S.every)}">${esc(S.label(at.c))}</span><span class="stepper">${iconbtn("minus", at.k === "arrow" ? "Shorter" : "Less space", `data-fx="own" data-k="${at.k}" data-d="-1"${v <= S.min ? " disabled" : ""}`)}<output>${v.toFixed(2)} em</output>${iconbtn("plus", at.k === "arrow" ? "Longer" : "More space", `data-fx="own" data-k="${at.k}" data-d="1"${v >= S.max ? " disabled" : ""}`)}</span>${btn("Standard", "", { sm: true, kind: "ghost", attrs: `data-fx="own" data-k="${at.k}" data-d="0"${mine ? "" : " disabled"}` })}</div>`;
  }).join("");
}
function txFxOwnSet(d) {                                    // a setting changed: a step more or less, or standard; the numbers' size
  const k = d.k;
  if (k === "num") { if (d.v) FX.own.num = 1; else delete FX.own.num; }
  else if (d.d === "0") delete FX.own[k];
  else {
    const S = FX_STEP[k], c = FX.at?.find(x => x.k === k)?.c ?? "→";
    FX.own[k] = round2(Math.min(S.max, Math.max(S.min, (FX.own[k] ?? S.std(c)) + S.step * +d.d)));
  }
  txFxOwn();
  txFxPreview();
}
// The formula's own settings for all of it, as the converter fitted them to the paper (docs/format.md): its
// document's equation style (the paper's or the scheme's, where the question has both), its scripts' share of its size,
// its second-level scripts' (ss² unless its own), its fractions' parts' (ss unless its own), its height (squashed or
// stretched as printed), its digits' face and its upright letters'. One set back to what the style gives is not stored.
const FX_ALL = {
  ss: { step: 0.02, min: 0.4, max: 1, std: () => SITE.mathjax.style.script, label: "Scripts", title: "A script's share of the formula's size" },
  ss2: { step: 0.02, min: 0.16, max: 1, std: () => (FX.own.ss ?? SITE.mathjax.style.script) ** 2, label: "Scripts on scripts", title: "A script's script: its share of the formula's size" },
  fs: { step: 0.02, min: 0.4, max: 1, std: () => FX.own.ss ?? SITE.mathjax.style.script, label: "Fractions", title: "A fraction set in the line: its parts' share of the formula's size" },
  sy: { step: 0.05, min: 0.5, max: 2, std: () => 1, label: "Height", title: "Drawn squashed or stretched to this share of its height, at its width" },
};
function txFxAll() {
  const box = FX && $(".ed-fxall", FX.pop);
  if (!box) return;
  const seg = (k, label, opts) => `<div class="ed-fxset"><span class="ed-fxlbl">${label}</span><div class="tabs ed-seg" role="radiogroup" aria-label="${label}">${opts
    .map(([v, l, t]) => `<button role="radio" data-fx="all" data-k="${k}" data-v="${v}" aria-checked="${String(String(FX.own[k] ?? "") === v)}" title="${t}">${l}</button>`).join("")}</div></div>`;
  box.innerHTML = [
    ED.q?.maths_styles?.length > 1 ? seg("eq", "Set as", [["", "The paper", "Spaced as the paper's formulas"], ["1", "The scheme", "Spaced as the marking scheme's formulas"]]) : "",
    ...Object.entries(FX_ALL).map(([k, S]) => {
      const v = FX.own[k] ?? S.std(), mine = FX.own[k] != null;
      return `<div class="ed-fxset"><span class="ed-fxlbl" title="${esc(S.title)}">${S.label}</span><span class="stepper">${iconbtn("minus", "Smaller", `data-fx="all" data-k="${k}" data-d="-1"${v <= S.min ? " disabled" : ""}`)}<output>${v.toFixed(2)}</output>${iconbtn("plus", "Larger", `data-fx="all" data-k="${k}" data-d="1"${v >= S.max ? " disabled" : ""}`)}</span>${btn("Standard", "", { sm: true, kind: "ghost", attrs: `data-fx="all" data-k="${k}" data-d="0"${mine ? "" : " disabled"}` })}</div>`;
    }),
    seg("digits", "Digits", [["", "House", "The house font's digits"], ["serif", "Serif", "Serif digits, as a paper printed them"]]),
    seg("letters", "Upright letters", [["", "Serif", "Serif upright letters"], ["sans", "House", "The house font's, as a paper printed them in a sans face"]]),
  ].join("");
}
function txFxAllSet(d) {
  const k = d.k;
  if (d.v !== undefined) { if (d.v === "") delete FX.own[k]; else FX.own[k] = k === "eq" ? +d.v : d.v; }
  else if (d.d === "0") delete FX.own[k];
  else {
    const S = FX_ALL[k], v = round2(Math.min(S.max, Math.max(S.min, (FX.own[k] ?? S.std()) + S.step * +d.d)));
    if (Math.abs(v - S.std()) < 0.005) delete FX.own[k]; else FX.own[k] = v;
  }
  for (const k of ["ss2", "fs"]) if (FX.own[k] != null && Math.abs(FX.own[k] - FX_ALL[k].std()) < 0.005) delete FX.own[k];   // (as ss gives now: not its own)
  txFxAll();
  txFxPreview();
}
function txFxRemove() {                                    // (the formula put back as it opened, then taken out: one step;
  const t = FX?.at0;                                        //  a new one, never in the question but as typed, is just gone)
  txFxEnd(false);
  if (t?.ref && edFind(edObjects(t.ref.fk), t.ref.id)) { ED.sels = [t.ref]; return edDelete(); }
  if (t && !t.ref && txObj()) txEdit((o, st) => { ET.a = ET.f = txDelete(o, st, t, { p: t.p, i: t.i + 1 }); });
}
function txFxEnd(keep) {                                    // the session ended: its change kept (one step), or put back
  const S = FX;
  if (!S) return;
  S.mf?.blur();
  S.grown?.disconnect();
  window.mathVirtualKeyboard?.hide?.();
  FX = null;
  edPopClose();
  ED.undo.length = Math.min(ED.undo.length, S.undo0);
  if (edSnap() !== S.snap0) { if (keep) { ED.undo.push(S.snap0); ED.redo = []; ED.lastMerge = null; } else edRestore(S.snap0); }
  ET?.ce?.focus({ preventScroll: true });
}
popHooks.push(() => { if (FX && !FX.pop.isConnected) txFxEnd(true); });   // (its popover gone with the site's: closePop)
document.addEventListener("click", ev => {
  const t = ev.target.closest("[data-fx]");
  if (!t || !FX) return;
  ev.preventDefault();
  const d = t.dataset;
  if (d.fx === "ins") return txFxIns(d.v);
  if (d.fx === "tab") { store.set("ed-fxtab", d.v); for (const b of $$('[data-fx="tab"]', FX.pop)) b.setAttribute("aria-selected", String(b.dataset.v === d.v));
    $(".ed-fxpal", FX.pop).innerHTML = FX.keys(d.v); return txFxKeys(FX.pop); }
  if (d.fx === "own") return txFxOwnSet(d);
  if (d.fx === "all") return txFxAllSet(d);
  if (d.fx === "done") return txFxDone();
  if (d.fx === "cancel") return txFxEnd(false);
  if (d.fx === "remove") return txFxRemove();
});
function txRunOfBox(box) {                                  // which formula of which text a drawn formula is
  const textEl = box.closest(".text, .ed-ce"), objEl = box.closest("[data-id]");
  if (box.classList.contains("ed-cem")) { const line = box.closest(".ed-cel"); return { ref: ET.ref, p: +line.dataset.p, i: +box.dataset.a }; }
  const id = objEl?.dataset.id, sheet = box.closest(".ed-sheet"), fk = sheet?._sf.frames.find(f => f.el.contains(box))?.fk;
  if (!id || !fk || !textEl) return null;
  const o = edFind(edObjects(fk, ED.q), id), order = [];
  o.paras.forEach((para, p) => txAtoms(para).atoms.forEach((a, i) => { if ("tex" in a) order.push({ p, i }); }));
  const k = [...textEl.querySelectorAll(".maths")].indexOf(box);
  return order[k] ? { ref: { fk, id }, ...order[k] } : null;
}
function txOpenFormula(run) {                               // a formula: the edited text's, or a formula object's
  if (ET && edSame(ET.ref, run.ref)) return txFormula({ p: run.p, i: run.i });
  const o = edFind(edObjects(run.ref.fk, ED.q), run.ref.id);
  if (edKind(o) === "Formula") return txFormula({ ref: run.ref });
  txBegin(run.ref, null);
  ET.a = ET.f = { p: run.p, i: run.i };
  txFormula({ p: run.p, i: run.i });
}
function txOnFormulaEdge(box, run, x) {                     // a formula drawn on the page, with no words on that side: its first or last 4 pt
  const o = edFind(edObjects(run.ref.fk, ED.q), run.ref.id), { atoms, soft } = txAtoms(o.paras[run.p]), [before, after] = txFormulaFree(atoms, soft, run.i);
  const r = box.getBoundingClientRect(), z = Math.min(4 * edSurfaceOf(run.ref).s, r.width / 4);
  return before && x <= r.left + z || after && x >= r.right - z;
}
function txFormulaAt(x, y) {                                // a click on a drawn formula, at a point (under the outline of what is picked too)
  if (ED.showOrig) return false;
  const target = document.elementsFromPoint(x, y).find(e => e.closest?.(".maths, .ed-cem") && e.closest(".ed-sheet"));
  const box = target?.closest(".maths, .ed-cem"), run = box && txRunOfBox(box);
  if (!run || txOnFormulaEdge(box, run, x)) return false;   // (its edge: the caret beside it, as where the click starts typing)
  txOpenFormula(run);
  return true;
}
