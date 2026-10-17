// Typing in a text section, and formulas (docs/editor_design.md, round 3). A paragraph is edited as a row of atoms (a
// character with its style, a formula, a forced line break, a tab) with its soft breaks (where a printed line
// wrapped); an edit re-breaks the lines from the one edited, at the section's width, and stops where the breaks meet
// the stored ones again (lines before the edited one never change: docs/editor_plan.md, "Text sections"). A run of
// typing is one undo step. Two ways to type, round 3's concepts (TX.mode):
//   "drawn"   a hidden text field takes the keys (and the on-screen keyboard), the editor draws the caret, the
//             selection and, on touch, its own handles, from the layout engine's positions (the plan's way)
//   "native"  the section becomes an editable copy of its lines while it is typed in, so the browser's own caret,
//             selection handles, loupe, autocorrect and dictation work; the editor still makes every change
// Formulas open in a visual editor (MathLive), what they print as drawn by MathJax (mathjax.js), LaTeX on the side.
// Typing aids (TX.aids): "." between digits is the papers' decimal point "·"; ^ and _ start a raised or lowered run
// (to a space); "-" in a raised run is the papers' minus; "x10^" is "× 10" with a raised power. Ctrl+Z undoes one.
"use strict";

const TX = { mode: "drawn", aids: true };
const TX_STYLE = ["b", "i", "u", "sup", "sub", "size", "color", "ls"];
const { textWidth, width: txRunsWidth, size: txSize } = CORE.layout;
const { face: txFace, getMetrics } = CORE.fontmetrics;
let ET = null;                                              // the text being typed in: {ref, a, f (anchor, focus: {p, i}), style, comp, …}

// ---------- a paragraph as atoms ----------
// A printed line that wrapped without a space before the break (the data often has none: the break is the space) gets
// a virtual space there (v), so the words stay apart if the lines are joined; written back, a virtual space still at a
// break goes again, so unchanged lines are stored as they were. (None after "-" or "/": a word split across the line.)
// starts: each run's first atom (where the caret is drawn from).
function txAtoms(para) {
  const atoms = [], soft = new Set(), starts = new Map();
  for (const r of para.runs) {
    if (r.lb) {
      const prev = atoms[atoms.length - 1];
      if (prev?.c && !txIsSpace(prev) && !/[-/–−]/.test(prev.c)) atoms.push({ c: " ", st: prev.st, v: 1 });
      soft.add(atoms.length);
      continue;
    }
    starts.set(r, atoms.length);
    if ("s" in r) { const st = {}; for (const k of TX_STYLE) if (r[k] != null) st[k] = r[k]; for (const c of Array.from(r.s)) atoms.push({ c, st }); continue; }
    atoms.push({ ...r });                                   // (a formula, a forced break, a tab, a page reference)
  }
  soft.delete(0);
  atoms.forEach((a, i) => {                                 // (a virtual space in the style of the word after it, neither
    if (!a.v) return;                                       //  raised nor lowered: the space between two words)
    const { sup, sub, size, ...st } = (atoms[i + 1]?.c ? atoms[i + 1].st : a.st) || {};
    a.st = st;
  });
  return { atoms, soft, starts };
}
const txKey = st => TX_STYLE.map(k => st[k] ?? "").join("|");
// How the text stores a wrapped line's end: with its space before the break ("metal " | "plates") or without ("one" |
// "of"); a line re-broken is written the same way (the documents differ, the converter keeps what each printed).
function txBareBreaks(o) {
  let bare = 0, spaced = 0;
  for (const p of o.paras) p.runs.forEach((r, k) => { if (!r.lb) return; const prev = p.runs[k - 1]; if (prev?.s != null) (prev.s.endsWith(" ") ? spaced++ : bare++); });
  return bare > spaced;
}
function txRuns(atoms, soft, bare = false) {
  const runs = [];
  let cur = null;
  atoms.forEach((a, i) => {
    if ((a.v || (bare && a.c === " ")) && soft.has(i + 1)) return;   // (a space at a break, where the text stores none)
    if (i > 0 && soft.has(i)) { runs.push({ lb: 1 }); cur = null; }
    if ("c" in a) {
      if (cur && txKey(cur.st) === txKey(a.st)) cur.s += a.c;
      else { cur = { s: a.c, st: a.st }; runs.push(cur); }
    } else { runs.push({ ...a }); cur = null; }
  });
  return runs.map(r => r.st ? { s: r.s, ...r.st } : r);
}
const txIsSpace = a => a && a.c === " ";
function txStyleOf(o, base) { return { ...base, ...(o.size != null ? { size: o.size } : {}), ...(o.lf != null ? { lf: o.lf } : {}), ...(o.ps != null ? { ps: o.ps } : {}) }; }
function txMeasure(atoms, st) {                             // a line's width without its trailing spaces
  let e = atoms.length;
  while (e > 0 && txIsSpace(atoms[e - 1])) e--;
  return txRunsWidth(txRuns(atoms.slice(0, e), new Set()).filter(r => "s" in r || "tex" in r), st);
}
function txLineRanges(atoms, soft) {                        // the lines: [{s, e, br}] (e: where the next begins, or its br)
  const out = [];
  let s = 0;
  for (let i = 0; i <= atoms.length; i++) {
    if (i === atoms.length) { out.push({ s, e: i, br: false }); break; }
    if (atoms[i].br) { out.push({ s, e: i, br: true }); s = i + 1; continue; }
    if (i > s && soft.has(i)) { out.push({ s, e: i, br: false }); s = i; }
  }
  return out;
}
// The lines re-broken from the one holding `from`, until a break falls where a stored one was (past the edit), or a
// forced break or the paragraph's end; from there on the stored breaks stay. Where the paragraph's other lines are
// broken as filling the width would break them (the papers set in their own font), each line takes the words that fit
// (breaking after a space; a word too long for a line has one to itself), pushing and pulling. Where they are not (a
// paper re-set in sqa-font keeps its printed breaks, its lines shorter than the width), a line keeps its stored break
// while it fits, and only a line that no longer fits pushes words on: a small change moves no other line.
const TX_OVER = 1;                                          // pt a line may run past its width (as stored: the browser's widths
function txRebreak(atoms, soft, from, W, hang, st) {        //  and the PDF's differ by a fraction; a digit changed moves nothing)
  W += TX_OVER;
  const lines = txLineRanges(atoms, soft);
  let k = lines.findIndex(l => from >= l.s && (from < l.e || (from === l.e && (l.br || l === lines[lines.length - 1]))));
  if (k < 0) k = lines.length - 1;
  const furthest = (pos, limit, avail) => {                 // the last break that fits from pos (or the first, if none)
    let best = null;
    for (let j = pos + 1; j <= limit; j++) {
      if (j < limit && !(txIsSpace(atoms[j - 1]) && !txIsSpace(atoms[j]))) continue;
      const fits = txMeasure(atoms.slice(pos, j), st) <= avail + 0.01;
      if (fits || best === null) best = j;
      if (!fits) break;
    }
    return best;
  };
  const brAfter = pos => { const b = atoms.findIndex((a, j) => j >= pos && a.br); return b < 0 ? atoms.length : b; };
  const filled = lines.every((l, idx) => idx === k || l.br || idx === lines.length - 1 || furthest(l.s, brAfter(l.s), W - (idx > 0 ? hang : 0)) === l.e);
  const out = new Set([...soft].filter(i => i <= lines[k].s));
  let pos = lines[k].s, n = k;
  for (;;) {
    const limit = brAfter(pos), avail = W - (n > 0 ? hang : 0);
    let best = furthest(pos, limit, avail);
    if (!filled) {                                          // (a printed break kept while its line fits)
      const kept = [...soft].filter(i => i > pos && i < limit).sort((a, b) => a - b)[0] ?? limit;
      if (txMeasure(atoms.slice(pos, kept), st) <= avail + 0.01) best = kept;
    }
    if (best === null || best >= limit) {                  // (the rest of the line fits: what follows stays)
      for (const i of soft) if (i > limit) out.add(i);
      break;
    }
    out.add(best);
    if (best > from && soft.has(best)) { for (const i of soft) if (i > best) out.add(i); break; }
    pos = best; n++;
  }
  return out;
}
const txShift = (soft, at, n) => new Set([...soft].filter(i => n >= 0 || i <= at || i > at - n).map(i => i > at ? i + n : i));
// A paragraph's content (its characters with their styles, a formula, a break by force): typed back to what it was
// when the typing began, it takes back its lines as they were.
const txContent = atoms => atoms.map(a => a.c === " " ? " " : a.c != null ? `${a.c}\u0001${txKey(a.st)}` : JSON.stringify(a)).join("\u0002");   // (a space's style is not seen)
function txWrite(o, p, atoms, soft, from, st) {             // a paragraph's atoms back into its runs, re-broken
  const para = o.paras[p], bare = txBareBreaks(o), was = ET?.startParas?.get(txContent(atoms));
  para.runs = was ? JSON.parse(was) : txRuns(atoms, txRebreak(atoms, soft, from, o.w, para.hang || 0, st), bare);
  return para;
}

// ---------- positions: {p, i} (a paragraph, an atom before which the caret stands) ----------
const txCmp = (a, b) => a.p - b.p || a.i - b.i;
const txMin = (a, b) => txCmp(a, b) <= 0 ? a : b, txMax = (a, b) => txCmp(a, b) <= 0 ? b : a;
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
function txText(o, A, B) {                                  // the plain text between two places (a formula as its LaTeX)
  let s = "";
  for (let p = A.p; p <= B.p; p++) {
    const { atoms } = txAtoms(o.paras[p]);
    const a = p === A.p ? A.i : 0, b = p === B.p ? B.i : atoms.length;
    s += atoms.slice(a, b).map(x => x.c ?? (x.tex != null ? `$${x.tex}$` : x.br ? "\n" : x.tab ? "\t" : "")).join("");
    if (p < B.p) s += "\n";
  }
  return s;
}

// ---------- changes to the text (each one step of undo, a run of typing one) ----------
function txEdit(fn, merge = null) {                         // (the question copied for undo once a run of typing, not each key)
  const o = txObj();
  if (!o) return;
  const now = Date.now(), joins = merge && ED.lastMerge === merge && now - ED.lastAt < 1500;
  const before = joins ? null : edSnap(), was = JSON.stringify(o.paras);
  fn(o, txStyleOf(o, edStyle(ET.ref.fk)));
  if (JSON.stringify(o.paras) === was) return txDraw();
  if (!joins) { ED.undo.push(before); ED.redo = []; }
  ED.lastMerge = merge; ED.lastAt = now;
  ET.dirty = true;
  txDraw(true);
}
function txRerender() {                                     // the edited text drawn again, alone (its sheet as it was)
  const sf = edSurfaceOf(ET.ref), fr = sf?.frames.find(f => f.fk === ET.ref.fk), old = fr?.el.querySelector(`[data-id="${ET.ref.id}"]`), o = txObj();
  if (!old || !o) { if (sf) edRebuild(sf); return; }
  const style = edStyle(ET.ref.fk), el = CORE.piece.renderText(o, style);
  el.dataset.id = o.id;
  el.style.zIndex = "1";
  old.replaceWith(el);
  const b = sf.boxes?.find(x => x.fk === ET.ref.fk && x.id === o.id);
  if (b) Object.assign(b, edRect(el, sf.el.getBoundingClientRect()), { o, bl: o.rot ? undefined : CORE.layout.place(o, style).map(l => b.oy + (o.y + l.baseline) * sf.s) });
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
    const at = txDelete(o, st, txMin(ET.a, ET.f), txMax(ET.a, ET.f));
    const { atoms, soft } = txAtoms(o.paras[at.p]);
    atoms.splice(at.i, 0, ...list);
    txWrite(o, at.p, atoms, txShift(soft, at.i, list.length), at.i, st);
    ET.a = ET.f = { p: at.p, i: at.i + list.length };
  }, merge);
}
function txInsertText(str) {
  const o = txObj();
  if (!o || !str) return;
  str = str.replace(/\r\n?/g, "\n");
  if (str.includes("\n")) {                                 // (pasted lines: paragraphs)
    str.split("\n").forEach((line, k) => { if (k) txSplit(); if (line) txInsertText(line); });
    return;
  }
  if (TX.aids && str.length === 1 && txAid(o, str)) return;
  const st = txStyleAt(o, txMin(ET.a, ET.f));
  txInsertAtoms(Array.from(str).map(c => ({ c, st })));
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
    if (m) {                                                // "x10^": "× 10" and a raised power
      const n = m[0].length - 1;
      txEdit((o2, s2) => { const x = txAtoms(o2.paras[at.p]); const rep = Array.from(" × 10").map(ch => ({ c: ch, st }));
        x.atoms.splice(at.i - n, n, ...rep); txWrite(o2, at.p, x.atoms, txShift(x.soft, at.i - n, rep.length - n), at.i - n, s2); ET.a = ET.f = { p: at.p, i: at.i - n + rep.length }; });
    }
    const { sup, sub, ...rest } = st;
    ET.style = { ...rest, ...(c === "^" ? { sup: 1 } : { sub: 1 }) };
    ET.aidScript = true;
    ET.hint = c === "^" ? "Raised (a space ends it; ^ again for the character)" : "Lowered (a space ends it; _ again for the character)";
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
    const at = txDelete(o, st, txMin(ET.a, ET.f), txMax(ET.a, ET.f));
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
  if (!txCollapsed()) return txEdit((o2, st) => { ET.a = ET.f = txDelete(o2, st, txMin(ET.a, ET.f), txMax(ET.a, ET.f)); }, "type");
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
function txToggle(k) {                                      // bold, italic, underline, raised, lowered: on the selection, or what is typed next
  const o = txObj();
  if (!o) return;
  if (txCollapsed()) {
    const st = { ...txStyleAt(o, ET.f) };
    if (st[k]) delete st[k]; else { st[k] = 1; if (k === "sup") delete st.sub; if (k === "sub") delete st.sup; }
    if (k === "sup" || k === "sub") delete st.size;
    ET.style = st;
    return txDraw();
  }
  const A = txMin(ET.a, ET.f), B = txMax(ET.a, ET.f);
  let all = true;
  for (let p = A.p; p <= B.p; p++) { const { atoms } = txAtoms(o.paras[p]); for (let i = p === A.p ? A.i : 0; i < (p === B.p ? B.i : atoms.length); i++) if (atoms[i].c && !atoms[i].st[k]) all = false; }
  txEdit((o2, s2) => {
    for (let p = A.p; p <= B.p; p++) {
      const { atoms, soft } = txAtoms(o2.paras[p]), a = p === A.p ? A.i : 0, b = p === B.p ? B.i : atoms.length;
      for (let i = a; i < b; i++) if (atoms[i].c) {
        const st = { ...atoms[i].st };
        if (all) delete st[k]; else { st[k] = 1; if (k === "sup") delete st.sub; if (k === "sub") delete st.sup; }
        if (k === "sup" || k === "sub") delete st.size;
        atoms[i] = { c: atoms[i].c, st };
      }
      txWrite(o2, p, atoms, soft, a, s2);
    }
  });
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
    const len = "s" in r ? Array.from(r.s).length : 1;
    if (i < s0 || i > s0 + len) continue;
    if (!("s" in r)) return i === s0 ? pr.x : pr.x + pr.width;
    const pre = Array.from(r.s).slice(0, i - s0).join(""), sz = txSize(r, st);
    return pr.x + textWidth(pre, txFace(r), sz) + (pr.spacing || 0) * (pre.match(/ /g) || []).length + (r.ls || 0) * sz * (i - s0);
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
  if (ev.target.closest?.(".ed-txh")) return true;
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
  ET = { ref, a: { p: 0, i: 0 }, f: { p: 0, i: 0 }, style: null, hint: "", dirty: false, mode: TX.mode, startBoxes: null };
  const last = { p: o.paras.length - 1, i: txLen(o, o.paras.length - 1) };
  if (how === "all") { ET.a = { p: 0, i: 0 }; ET.f = last; }
  else if (at) { const F = txFrame(), l = txLocal(F, at.x, at.y), G = txGeom(); ET.a = ET.f = txPosAt(G, l.x, l.y); if (how === "word") txSelectWord(); }
  else ET.a = ET.f = last;
  ET.startHits = new Set(txRunsInto().map(b => b.id));      // (what it ran into already, as printed, is not said)
  ET.startParas = new Map(o.paras.map(p => [txContent(txAtoms(p).atoms), JSON.stringify(p.runs)]));
  ED.frame?.selected?.();
  if (ET.mode === "native") txCeMount(); else txImeFocus();
  txDraw();
  edRefreshChrome();
}
function txEnd({ keepSel = true, quiet = false } = {}) {
  if (!ET) return;
  const ref = ET.ref, o = txObj();
  txCeUnmount();
  $("#ed-ime")?.blur();
  ET = null;
  ED.lastMerge = null;
  if (o && !o.paras.some(p => p.runs.some(r => ("s" in r && r.s.trim()) || "tex" in r))) {   // (a text left empty goes)
    edChange(q => { const list = edListOf(edObjects(ref.fk, q), ref.id); if (list) list.splice(list.findIndex(x => x.id === ref.id), 1); });
    ED.sels = [];
    if (!quiet) toast("The empty text went");
  }
  if (!keepSel) ED.sels = [];
  edRefresh();
}
function txSelectWord() {
  const o = txObj(), at = ET.f, { atoms } = txAtoms(o.paras[at.p]);
  let a = at.i, b = at.i;
  if (atoms[a] && !atoms[a].c) { b = a + 1; }
  else { while (a > 0 && atoms[a - 1].c && !txIsSpace(atoms[a - 1])) a--; while (b < atoms.length && atoms[b].c && !txIsSpace(atoms[b])) b++; }
  ET.a = { p: at.p, i: a }; ET.f = { p: at.p, i: b };
}

// ---------- drawing: the sheet again after a change; the caret, the selection, the guides ----------
function txDraw(changed = false) {
  if (!ET) return;
  const o = txObj();
  if (!o) { ET = null; return edRefresh(); }
  ET.a = txClamp(o, ET.a); ET.f = txClamp(o, ET.f);
  if (changed && ET.mode === "drawn") txRerender();
  if (ET.mode === "native") { if (changed || !ET.ce?.isConnected) txCeRender(); else txCeSelect(); }
  edOverlay();
  edRefreshChrome();                                        // (the panel: typing changes nothing it shows)
  if (ET.mode === "drawn") txImePlace();
}
function txOverlay(sf) {                                    // (edOverlay, for the sheet the edited text is on)
  const F = txFrame();
  if (!F || F.sf.el !== sf.el) return;
  const G = txGeom(), st = G.st, s = F.s, parts = [];
  const A = txMin(ET.a, ET.f), B = txMax(ET.a, ET.f);
  const top = L => (L.baseline - txAsc(st)) * s, h = (txAsc(st) + txDesc(st)) * s;
  const H = Math.max(...G.lines.map(L => L.baseline + txDesc(st)), st.size);
  parts.push(`<div class="ed-txbox" style="width:${G.o.w * s}px;height:${H * s + 4}px"></div>`);   // (the section: its width as a dashed edge)
  if (ET.mode === "drawn") {
    if (txCmp(A, B)) for (const L of G.lines) {
      const a = txCmp({ p: L.p, i: L.e }, A) < 0 || txCmp({ p: L.p, i: L.s }, B) > 0 ? null : [Math.max(L.s, L.p === A.p ? A.i : -1), L.p === B.p ? Math.min(L.e, B.i) : L.e];
      if (!a || (a[0] >= a[1] && !(L.p < B.p && L.e === a[0]))) continue;
      const x0 = txX(L, a[0] < 0 ? L.s : a[0], st), x1 = a[1] >= L.e && (L.p < B.p || B.i > L.e) ? Math.max(txX(L, L.e, st) + 3, x0 + 3) : txX(L, a[1], st);
      parts.push(`<div class="ed-txsel" style="left:${x0 * s}px;top:${top(L)}px;width:${Math.max(1, (x1 - x0) * s)}px;height:${h}px"></div>`);
    }
    const L = txLineOf(G, ET.f), cx = txX(L, ET.f.i, st);
    if (ET.comp) parts.push(`<div class="ed-txcomp" style="left:${txX(L, ET.comp.start, st) * s}px;top:${(L.baseline + 1.5) * s}px;width:${Math.max(2, (cx - txX(L, ET.comp.start, st)) * s)}px"></div>`);
    if (!txCmp(A, B) || !edCoarse()) parts.push(`<div class="ed-caret${ET.style?.sup ? " up" : ET.style?.sub ? " down" : ""}" style="left:${cx * s}px;top:${top(L)}px;height:${h}px"></div>`);
    if (txCmp(A, B) && edCoarse()) {                         // (touch: handles to move the selection's ends)
      const la = txLineOf(G, A), lb = txLineOf(G, B);
      parts.push(`<div class="ed-txh a" data-txh="a" style="left:${txX(la, A.i, st) * s}px;top:${top(la)}px;height:${h}px"></div>`,
                 `<div class="ed-txh b" data-txh="b" style="left:${txX(lb, B.i, st) * s}px;top:${top(lb)}px;height:${h}px"></div>`);
    }
  }
  const layer = document.createElement("div");
  layer.className = "ed-txlayer";
  Object.assign(layer.style, { left: `${F.x}px`, top: `${F.y}px`, transform: F.rot ? `rotate(${F.o.rot}deg)` : "" });
  layer.innerHTML = parts.join("");
  sf.over.appendChild(layer);
  const hits = txRunsInto().filter(b => !ET.startHits?.has(b.id));   // (what the text now runs into: outlined, and said)
  for (const b of hits) sf.over.insertAdjacentHTML("beforeend", `<div class="ed-runinto" style="${edPx(b, 3)}"></div>`);
  ET.runsInto = hits.length ? edKind(hits[0].o).toLowerCase() : null;
}
function txRunsInto() {                                     // the things at its level the edited text's lines cover
  const F = txFrame();
  if (!F || F.rot) return [];
  const G = txGeom(), H = Math.max(...G.lines.map(L => L.baseline + txDesc(G.st)), G.st.size), me = edBoxOf(F.sf, ET.ref);
  const box = { x: F.x, y: F.y, w: G.o.w * F.s, h: H * F.s };
  return edBoxes(F.sf).filter(b => b.fk === ET.ref.fk && b.id !== ET.ref.id && b.parent === me?.parent && b.o.t !== "slot"
    && b.x < box.x + box.w - 1 && box.x < b.x + b.w - 1 && b.y < box.y + box.h - 1 && box.y < b.y + b.h - 1);
}

// ---------- the drawn caret: a hidden field takes the keys ----------
const TX_SENT = "\u200b\u200b";                             // (two zero-width spaces round the caret: Backspace has
function txIme() {                                          //  something to take on every keyboard)
  let t = $("#ed-ime");
  if (t) return t;
  t = document.createElement("textarea");
  t.id = "ed-ime";
  t.setAttribute("autocapitalize", "off"); t.setAttribute("autocomplete", "off"); t.setAttribute("autocorrect", "off"); t.spellcheck = false;
  t.setAttribute("aria-label", "Typing in the text");
  document.body.appendChild(t);
  t.addEventListener("beforeinput", txImeBefore);
  t.addEventListener("keydown", txKeydown);
  t.addEventListener("compositionstart", () => { if (!ET) return; ET.comp = { start: txMin(ET.a, ET.f).i, p: txMin(ET.a, ET.f).p, len: 0 }; if (!txCollapsed()) txBackspace(); ET.comp.start = ET.f.i; });
  t.addEventListener("compositionupdate", ev => txCompose(ev.data || ""));
  t.addEventListener("compositionend", ev => { txCompose(ev.data || "", true); setTimeout(txImeReset, 0); });
  t.addEventListener("copy", ev => { if (!ET || txCollapsed()) return; ev.preventDefault(); ev.clipboardData.setData("text/plain", txText(txObj(), txMin(ET.a, ET.f), txMax(ET.a, ET.f))); });
  t.addEventListener("cut", ev => { if (!ET || txCollapsed()) return; ev.preventDefault(); ev.clipboardData.setData("text/plain", txText(txObj(), txMin(ET.a, ET.f), txMax(ET.a, ET.f))); txBackspace(); });
  t.addEventListener("paste", ev => { if (!ET) return; ev.preventDefault(); txInsertText(ev.clipboardData.getData("text/plain")); });
  return t;
}
function txImeReset() { const t = $("#ed-ime"); if (!t) return; t.value = TX_SENT; t.setSelectionRange(1, 1); }
function txImeFocus() { const t = txIme(); txImeReset(); t.focus({ preventScroll: true }); txImePlace(); }
function txImePlace() {                                     // (the field at the caret, so a keyboard's suggestions sit there)
  const c = $(".ed-caret"), t = $("#ed-ime");
  if (!c || !t) return;
  const r = c.getBoundingClientRect();
  Object.assign(t.style, { left: `${Math.max(0, r.left)}px`, top: `${Math.max(0, r.top)}px` });
}
function txCompose(text, done = false) {                    // an input method's text, shown as it is typed (underlined)
  if (!ET?.comp) return;
  const c = ET.comp, o = txObj(), st = txStyleAt(o, { p: c.p, i: c.start });
  ET.a = { p: c.p, i: c.start }; ET.f = { p: c.p, i: c.start + c.len };
  txInsertAtoms(Array.from(text).map(ch => ({ c: ch, st })), "compose");
  c.len = Array.from(text).length;
  if (done) ET.comp = null;
  txDraw();
}
function txImeBefore(ev) {
  if (!ET || ev.isComposing || ev.inputType === "insertCompositionText") return;
  ev.preventDefault();
  switch (ev.inputType) {
    case "insertText": case "insertReplacementText": return txInsertText(ev.data ?? ev.dataTransfer?.getData("text/plain") ?? "");
    case "insertFromPaste": case "insertFromDrop": return txInsertText(ev.dataTransfer?.getData("text/plain") ?? ev.data ?? "");
    case "insertParagraph": return txSplit();
    case "insertLineBreak": return ED._shift ? txBreak() : txSplit();
    case "deleteContentBackward": return txBackspace();
    case "deleteWordBackward": case "deleteSoftLineBackward": case "deleteHardLineBackward": return txBackspace(true);
    case "deleteContentForward": return txForwardDelete();
    case "deleteWordForward": return txForwardDelete(true);
    case "historyUndo": return txUndo();
    case "historyRedo": return txRedo();
  }
}
function txMove(pos, extend) { ET.f = pos; if (!extend) ET.a = pos; ET.style = null; ET.aidScript = false; txDraw(); }
function txKeydown(ev) {                                    // keys while typing (both ways: the browser's own moves its caret itself)
  if (!ET) return;
  ED._shift = ev.shiftKey;
  const mod = ev.ctrlKey || ev.metaKey, k = ev.key, o = txObj();
  const fmt = { b: "b", i: "i", u: "u", ".": "sup", ",": "sub" };
  if (mod && fmt[k.toLowerCase()]) { ev.preventDefault(); return txToggle(fmt[k.toLowerCase()]); }
  if (mod && k.toLowerCase() === "m") { ev.preventDefault(); return txFormula(null); }
  if (mod && k.toLowerCase() === "z") { ev.preventDefault(); return ev.shiftKey ? txRedo() : txUndo(); }
  if (mod && k.toLowerCase() === "y") { ev.preventDefault(); return txRedo(); }
  if (mod && k.toLowerCase() === "s") { ev.preventDefault(); return edSave(); }
  if (k === "Escape") { ev.preventDefault(); return txEnd(); }
  if (k === "Tab") { ev.preventDefault(); return; }
  if (ET.mode === "native") return;                         // (the browser moves the caret, Enter comes as beforeinput)
  if (mod && k.toLowerCase() === "a") { ev.preventDefault(); ET.a = { p: 0, i: 0 }; ET.f = { p: o.paras.length - 1, i: txLen(o, o.paras.length - 1) }; return txDraw(); }
  if (k === "Enter") { ev.preventDefault(); return ev.shiftKey ? txBreak() : txSplit(); }
  if (k === "Backspace") { ev.preventDefault(); return txBackspace(ev.altKey || ev.ctrlKey); }
  if (k === "Delete") { ev.preventDefault(); return txForwardDelete(ev.altKey || ev.ctrlKey); }
  const G = txGeom();
  const lineIdx = pos => G.lines.indexOf(txLineOf(G, pos));
  if (k === "ArrowLeft" || k === "ArrowRight") {
    ev.preventDefault();
    const d = k === "ArrowLeft" ? -1 : 1;
    if (!ev.shiftKey && !txCollapsed()) return txMove(d < 0 ? txMin(ET.a, ET.f) : txMax(ET.a, ET.f), false);
    let p = ET.f.p, i = ET.f.i;
    if (mod || ev.altKey) i = d < 0 ? txWordStart(o, ET.f) : txWordEnd(o, ET.f);
    else i += d;
    if (i < 0) { if (p > 0) { p--; i = txLen(o, p); } else i = 0; }
    else if (i > txLen(o, p)) { if (p < o.paras.length - 1) { p++; i = 0; } else i = txLen(o, p); }
    ET.goal = null;
    return txMove({ p, i }, ev.shiftKey);
  }
  if (k === "ArrowUp" || k === "ArrowDown") {
    ev.preventDefault();
    const n = lineIdx(ET.f) + (k === "ArrowUp" ? -1 : 1);
    ET.goal ??= txX(txLineOf(G, ET.f), ET.f.i, G.st);
    if (n < 0) return txMove({ p: 0, i: 0 }, ev.shiftKey);
    if (n >= G.lines.length) return txMove({ p: o.paras.length - 1, i: txLen(o, o.paras.length - 1) }, ev.shiftKey);
    const L = G.lines[n];
    let pick = L.s, dist = Infinity;
    for (let i = L.s; i <= L.e; i++) { const dd = Math.abs(txX(L, i, G.st) - ET.goal); if (dd < dist) { dist = dd; pick = i; } }
    const goal = ET.goal;
    txMove({ p: L.p, i: pick }, ev.shiftKey);
    ET.goal = goal;
    return;
  }
  if (k === "Home" || k === "End") { ev.preventDefault(); const L = txLineOf(G, ET.f); return txMove({ p: L.p, i: k === "Home" ? L.s : L.e }, ev.shiftKey); }
}
function txUndo() { if (!ED.undo.length) return; const pos = { a: ET.a, f: ET.f }; edUndo(); if (ET) { ET.a = pos.a; ET.f = pos.f; txDraw(true); } }
function txRedo() { if (!ED.redo.length) return; edRedo(); if (ET) txDraw(true); }
// the pointer on the edited text (the drawn caret): click places, drag selects, double click a word, triple a
// paragraph; on touch a tap places, a long press takes a word, and the handles move the ends
let txPress = null;
function txPointerDown(ev, sf, at) {
  const F = txFrame(), G = txGeom(), l = txLocal(F, at.x, at.y), pos = txPosAt(G, l.x, l.y);
  const h = ev.target.closest(".ed-txh");
  txImeFocus();
  if (h) { txPress = { handle: h.dataset.txh, id: ev.pointerId }; ev.preventDefault(); return; }
  const now = Date.now(), n = txPress?.last && now - txPress.last.t < ED_DBL && Math.hypot(ev.clientX - txPress.last.x, ev.clientY - txPress.last.y) < 12 ? txPress.last.n + 1 : 1;
  txPress = { id: ev.pointerId, last: { t: now, x: ev.clientX, y: ev.clientY, n }, type: ev.pointerType, x: ev.clientX, y: ev.clientY, moved: false };
  if (ev.pointerType === "touch") {
    txPress.long = setTimeout(() => { if (txPress && !txPress.moved) { ET.f = pos; txSelectWord(); txPress.done = true; navigator.vibrate?.(8); txDraw(); } }, ED_LONG);
    txPress.pos = pos;
    return;                                                 // (a finger: the caret on lifting, as a scroll may follow)
  }
  ev.preventDefault();
  if (n === 2) { ET.f = pos; txSelectWord(); }
  else if (n >= 3) { const o = txObj(); ET.a = { p: pos.p, i: 0 }; ET.f = { p: pos.p, i: txLen(o, pos.p) }; }
  else { ET.f = pos; if (!ev.shiftKey) ET.a = pos; txPress.drag = true; }
  ET.style = null; ET.goal = null;
  txDraw();
}
function txPointerMove(ev) {
  if (!txPress || ev.pointerId !== txPress.id) return false;
  const F = txFrame();
  if (!F) return false;
  const base = F.sf.el.getBoundingClientRect(), l = txLocal(F, ev.clientX - base.left, ev.clientY - base.top);
  if (txPress.handle) { const pos = txPosAt(txGeom(), l.x, l.y); if (txPress.handle === "a") { if (txCmp(ET.a, ET.f) <= 0) ET.a = pos; else ET.f = pos; } else { if (txCmp(ET.a, ET.f) <= 0) ET.f = pos; else ET.a = pos; } txDraw(); return true; }
  if (Math.hypot(ev.clientX - txPress.x, ev.clientY - txPress.y) > 8) { txPress.moved = true; clearTimeout(txPress.long); }
  if (txPress.drag) { ET.f = txPosAt(txGeom(), l.x, l.y); txDraw(); return true; }
  return txPress.type === "touch";
}
function txPointerUp(ev) {
  if (!txPress || ev.pointerId !== txPress.id) return false;
  clearTimeout(txPress.long);
  if (txPress.type === "touch" && !txPress.moved && !txPress.done && !txPress.handle) {
    const n = txPress.last.n;
    if (n === 2) { ET.f = txPress.pos; txSelectWord(); } else { ET.a = ET.f = txPress.pos; }
    ET.style = null; txDraw();
  }
  const last = txPress.last;
  txPress = { last };
  return true;
}

// ---------- the browser's own: an editable copy of the section's lines while it is typed in ----------
const txBase = new Map();                                   // (the browser's baseline in a run's box, by face and size)
function txBaselineIn(run, sz) {
  const key = `${txFace(run)}|${sz}`;
  if (!txBase.has(key)) {
    const m = getMetrics()[txFace(run)], a = m.ascent / m.upem, d = -m.descent / m.upem;
    const probe = document.createElement("span");
    Object.assign(probe.style, { position: "absolute", visibility: "hidden", whiteSpace: "pre", fontFamily: "sqa-font", fontSize: `${sz}px`, lineHeight: String(a + d),
                                 fontWeight: run.b ? "bold" : "normal", fontStyle: run.i ? "italic" : "normal" });
    probe.textContent = "x";
    const mark = document.createElement("span");
    Object.assign(mark.style, { display: "inline-block", width: "0", height: "0", verticalAlign: "baseline" });
    probe.appendChild(mark);
    document.body.appendChild(probe);
    txBase.set(key, mark.getBoundingClientRect().bottom - probe.getBoundingClientRect().top);
    probe.remove();
  }
  return txBase.get(key);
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
  ce.addEventListener("beforeinput", txCeBefore);
  ce.addEventListener("keydown", txKeydown);
  ce.addEventListener("compositionstart", () => { ET.composing = true; });
  ce.addEventListener("compositionend", () => { ET.composing = false; setTimeout(txCeReconcile, 0); });
  ce.addEventListener("paste", ev => { ev.preventDefault(); txSyncSel(); txInsertText(ev.clipboardData.getData("text/plain")); });
  ce.addEventListener("copy", ev => { txSyncSel(); if (txCollapsed()) return; ev.preventDefault(); ev.clipboardData.setData("text/plain", txText(txObj(), txMin(ET.a, ET.f), txMax(ET.a, ET.f))); });
  ce.addEventListener("cut", ev => { txSyncSel(); if (txCollapsed()) return; ev.preventDefault(); ev.clipboardData.setData("text/plain", txText(txObj(), txMin(ET.a, ET.f), txMax(ET.a, ET.f))); txBackspace(); });
  ce.addEventListener("click", ev => { if (ev.target.closest(".ed-cem")) txFormulaAt(ev.clientX, ev.clientY); });   // (a formula in it: the formula)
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
    const spans = L.runs.map(pr => {
      const r = pr.run, s0 = L.starts.get(r), sz = txSize(r, st);
      if ("tex" in r) { const mb = mathsBox(r, sz); return `<span class="ed-cem" contenteditable="false" data-a="${s0}" style="width:${pr.width}px;height:${mb ? mb.h + mb.d : sz}px;vertical-align:${-(mb?.d || 0)}px">${mb?.svg || ""}</span>`; }
      if (!("s" in r)) return "";
      const shift = CORE.layout.scriptShift(r, st);
      return `<span data-a="${s0}" style="font-size:${sz}px;line-height:${a + d};${r.b ? "font-weight:bold;" : ""}${r.i ? "font-style:italic;" : ""}${r.u ? "text-decoration:underline;" : ""}${shift ? `position:relative;top:${shift}px;` : ""}${pr.spacing ? `word-spacing:${pr.spacing}px;` : ""}${r.ls ? `letter-spacing:${r.ls}em;` : ""}">${esc(r.s)}</span>`;
    }).join("");
    const top = L.baseline - txBaselineIn({}, st.size);
    return `<div class="ed-cel" data-p="${L.p}" data-s="${L.s}" data-e="${L.e}" style="left:${L.x}px;top:${top}px;font-size:${st.size}px;line-height:${a + d}">${spans || "<br>"}</div>`;
  }).join("");
  const svgs = ce.querySelectorAll(".ed-cem svg");
  for (const s of svgs) { s.setAttribute("width", "100%"); s.setAttribute("height", "100%"); s.style.display = "block"; s.style.overflow = "visible"; }
  ce.style.height = `${Math.max(...G.lines.map(L => L.baseline + txDesc(st)), st.size)}px`;
  txCeSelect();
}
function txCePos(node, off) {                               // a place in the copy (the browser's) to ours
  let el = node.nodeType === 3 ? node.parentElement : node;
  const line = el?.closest?.(".ed-cel");
  if (!line) {
    if (el === ET.ce) { const ls = [...ET.ce.children]; const L = ls[Math.min(off, ls.length - 1)]; return L ? { p: +L.dataset.p, i: off >= ls.length ? +L.dataset.e : +L.dataset.s } : { p: 0, i: 0 }; }
    return null;
  }
  const p = +line.dataset.p;
  if (node.nodeType === 3) { const span = el.closest("[data-a]"); return { p, i: +span.dataset.a + Array.from(node.data.slice(0, off)).length }; }
  if (el === line) { const kids = [...line.children].filter(k => k.dataset.a != null); if (off >= line.childNodes.length || !kids.length) return { p, i: +line.dataset.e }; const k = line.childNodes[off]; return { p, i: k?.dataset?.a != null ? +k.dataset.a : +line.dataset.e }; }
  const span = el.closest("[data-a]");
  if (span) return { p, i: +span.dataset.a + (off > 0 ? (span.classList.contains("ed-cem") ? 1 : Array.from(span.textContent).length) : 0) };
  return { p, i: +line.dataset.s };
}
function txCeDom(pos) {                                     // ours to a place in the copy
  const lines = [...ET.ce.querySelectorAll(`.ed-cel[data-p="${pos.p}"]`)];
  const line = lines.find(l => pos.i >= +l.dataset.s && pos.i < +l.dataset.e) || lines.find(l => pos.i === +l.dataset.e) || lines[lines.length - 1];
  if (!line) return { node: ET.ce, off: 0 };
  const spans = [...line.querySelectorAll("[data-a]")];
  for (const sp of spans) {
    const a = +sp.dataset.a, len = sp.classList.contains("ed-cem") ? 1 : Array.from(sp.textContent).length;
    if (pos.i < a || pos.i > a + len) continue;
    if (sp.classList.contains("ed-cem")) { const k = [...line.childNodes].indexOf(sp); return { node: line, off: k + (pos.i > a ? 1 : 0) }; }
    const t = sp.firstChild;
    return { node: t || sp, off: t ? Array.from(t.data).slice(0, pos.i - a).join("").length : 0 };
  }
  return { node: line, off: pos.i <= +line.dataset.s ? 0 : line.childNodes.length };
}
function txCeSelect() {
  if (!ET?.ce || ET.composing) return;
  const a = txCeDom(ET.a), f = txCeDom(ET.f), sel = getSelection();
  try { sel.setBaseAndExtent(a.node, a.off, f.node, f.off); } catch {}
}
function txSyncSel() {                                      // the browser's selection (in the copy) to ours
  if (!ET?.ce) return;
  const sel = getSelection();
  if (!sel.rangeCount || !ET.ce.contains(sel.anchorNode)) return;
  const a = txCePos(sel.anchorNode, sel.anchorOffset), f = txCePos(sel.focusNode, sel.focusOffset);
  if (a) ET.a = a;
  if (f) ET.f = f;
}
document.addEventListener("selectionchange", () => { if (ET?.mode === "native" && ET.ce && !ET.composing) { txSyncSel(); ET.style = null; edRefreshChrome(); } });
function txCeBefore(ev) {
  if (!ET || ev.isComposing || ev.inputType === "insertCompositionText") return;
  ev.preventDefault();
  const r = ev.getTargetRanges?.()[0];
  if (r) { const a = txCePos(r.startContainer, r.startOffset), b = txCePos(r.endContainer, r.endOffset); if (a && b) { ET.a = a; ET.f = b; } }
  else txSyncSel();
  const del = !!r && txCmp(ET.a, ET.f) !== 0;
  switch (ev.inputType) {
    case "insertText": case "insertReplacementText": return txInsertText(ev.data ?? ev.dataTransfer?.getData("text/plain") ?? "");
    case "insertFromPaste": case "insertFromDrop": return txInsertText(ev.dataTransfer?.getData("text/plain") ?? "");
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
    const now = [...line.childNodes].map(n => n.nodeType === 3 ? n.data : n.classList?.contains("ed-cem") ? "\ufffc" : n.nodeName === "BR" ? "" : n.textContent).join("");
    const was = atoms.slice(s, e).filter(a => !a.v).map(a => a.c ?? (a.br ? "" : "\ufffc")).join("");   // (a virtual space is not drawn)
    if (now === was) continue;
    const A = Array.from(was), B = Array.from(now);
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

// ---------- the text tools (frames.js shows them in the toolbar while a text is typed in) ----------
const TX_SYMBOLS = ["×", "·", "−", "±", "°", "Ω", "μ", "λ", "θ", "Δ", "π", "ρ", "≈", "→", "⁻¹", "²", "³"];
function txRefocus() { if (!ET) return; if (ET.mode === "native") ET.ce?.focus({ preventScroll: true }); else txImeFocus(); }
document.addEventListener("pointerdown", ev => { if (ev.target.closest?.("[data-tx]") && ev.pointerType === "mouse") ev.preventDefault(); });   // (the caret keeps the keys)
document.addEventListener("click", ev => {
  const t = ev.target.closest("[data-tx]");
  if (!t || !ET) return;
  ev.preventDefault();
  const d = t.dataset;
  if (d.tx !== "done") txRefocus();
  switch (d.tx) {
    case "done": return txEnd();
    case "b": case "i": case "u": case "sup": case "sub": return txToggle(d.tx);
    case "maths": return txFormula(null);
    case "undo": return txUndo();
    case "redo": return txRedo();
    case "aids": TX.aids = !TX.aids; store.set("ed-aids", TX.aids); return edRefreshChrome();
    case "align": return txEdit(o => { for (const p of o.paras) { if (d.v === "l") delete p.align; else p.align = d.v; } });
    case "sym": return edPop(t, `<div class="pop-pad ed-syms">${TX_SYMBOLS.map(s => `<button class="ed-sym" data-tx="ins" data-v="${esc(s)}">${esc(s)}</button>`).join("")}</div>`, "ed-sympop");
    case "ins": {
      edPopClose(); txRefocus();
      const v = d.v;
      if (v === "⁻¹" || v === "²" || v === "³") {           // (a unit's power: raised digits, as the papers set them)
        const o = txObj(), st = { ...txStyleAt(o, txMin(ET.a, ET.f)), sup: 1 };
        delete st.sub; delete st.size;
        return txInsertAtoms(Array.from(v === "⁻¹" ? "−1" : v === "²" ? "2" : "3").map(c => ({ c, st })), null);
      }
      return txInsertText(v);
    }
  }
});
function txToolsState() {                                   // what the text tools show: the style at the caret, the hints
  if (!ET) return null;
  const o = txObj();
  if (!o) return null;
  txFix(o);
  const st = txCollapsed() ? txStyleAt(o, ET.f) : (() => { const A = txMin(ET.a, ET.f), { atoms } = txAtoms(o.paras[A.p]); return atoms[A.i]?.st || {}; })();
  return { st, align: o.paras[0]?.align || "l", note: ET.runsInto ? `It now runs into a ${ET.runsInto}: move one of them, or make the text narrower` : ET.hint || "" };
}

// ---------- formulas: edited as they look (MathLive), what they print as beside it (MathJax), LaTeX on the side ----------
// MathLive is the visual editor: a formula is typed and changed as it looks (a fraction with "/", a power with "^", the
// keys below, or its own keyboard on a touch screen), without LaTeX. It keeps the LaTeX of whatever is not changed as it
// was, so a formula opened and closed is untouched and an edit changes only what was edited (on the test set, 118 of
// 119 formulas drawn as before but for the digit changed); \prescript (nuclides) and ½ are its macros, written back as
// the bank has them. "Prints as" is MathJax's drawing (the field's own look is MathLive's); the LaTeX is a side option.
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
let edML = null;
function edMathLive() {                                     // (loaded the first time a formula is opened)
  return edML ||= import(new URL("mathlive/mathlive.min.mjs", location.href).href).then(ML => {
    ML.MathfieldElement.fontsDirectory = new URL("mathlive/fonts/", location.href).href;
    ML.MathfieldElement.soundsDirectory = null;
    return ML;
  }, e => { edML = null; throw e; });
}
let FX = null;                                              // the formula open: {target, fresh, tex, size, ss, mf, initial, pop}
function txFormula(target) {                                // target: null (a new one at the caret), {p, i} (the edited text's),
  const fresh = target?.fresh;                              //  {ref} (a formula object), {fresh} (a new formula object)
  const o = fresh ? null : target?.ref ? edFind(edObjects(target.ref.fk, ED.q), target.ref.id) : txObj();
  if (!o && !fresh) return;
  let tex = "", size = null, ss = null, at = null;
  if (fresh) size = edStyle(edTargetFrame()).size;
  else if (target?.ref) { const r = o.paras[0].runs.find(x => "tex" in x); tex = r.tex; size = r.size ?? o.size ?? edStyle(target.ref.fk).size; ss = r.ss ?? null; at = target; }
  else if (target) { const a = txAtoms(o.paras[target.p]).atoms[target.i]; tex = a.tex; size = a.size ?? o.size ?? edStyle(ET.ref.fk).size; ss = a.ss ?? null; at = target; }
  else size = o.size ?? edStyle(ET.ref.fk).size;
  const tab = TX_PAL[store.get("ed-fxtab")] ? store.get("ed-fxtab") : "Shapes";
  const keys = name => TX_PAL[name].map(x => { const [t, d] = Array.isArray(x) ? x : [x, x];
    return `<button class="ed-fxkey" data-fx="ins" data-v="${esc(t)}" title="${esc(d)}"><span class="ed-fxk" data-tex="${esc(t.replace(/□/g, "\\square"))}"></span></button>`; }).join("");
  const pop = edPopAt(0, 0, `<div class="ed-fx" role="dialog" aria-label="Formula">
    <div class="ed-fxhead"><b>${at ? "Formula" : "New formula"}</b><span class="hint">Type it as it looks: / a fraction, ^ a power, _ below</span></div>
    <div class="ed-mfbox"><span class="hint">Loading…</span></div>
    <div class="ed-fxprints"><span class="ed-fxlbl">Prints as</span><div class="ed-fxpre" aria-live="polite"></div></div><div class="ed-fxerr" hidden></div>
    <div class="tabs ed-fxtabs">${Object.keys(TX_PAL).map(n => `<button data-fx="tab" data-v="${n}" aria-selected="${n === tab}"><span class="lbl">${n}</span></button>`).join("")}</div>
    <div class="ed-fxpal">${keys(tab)}</div>
    <details class="ed-fxlatex"><summary>LaTeX</summary><textarea class="ed-fxsrc" spellcheck="false" autocapitalize="off" autocomplete="off" autocorrect="off" rows="2" aria-label="The formula in LaTeX">${esc(tex)}</textarea></details>
    <div class="ed-fxacts">${at ? btn("Remove", "trash", { sm: true, kind: "ghost", attrs: 'data-fx="remove"' }) : ""}<span class="grow"></span>${btn("Cancel", "", { sm: true, attrs: 'data-fx="cancel"' })}${btn("Done", "check", { sm: true, kind: "primary", attrs: 'data-fx="done"' })}</div></div>`, "ed-fxpop");
  FX = { target: at, fresh, tex, size, ss, pop, keys };
  txFxPlace(at);
  pop.addEventListener("keydown", ev => {                   // (Enter: done; Esc: as it was)
    if (ev.key === "Enter" && !ev.shiftKey && !ev.target.closest("textarea")) { ev.preventDefault(); txFxDone(); }
    if (ev.key === "Escape") { ev.preventDefault(); ev.stopPropagation(); txFxClose(); }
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
    FX.mf = mf; FX.initial = mf.getValue("latex");
    mf.addEventListener("input", () => { const s = $(".ed-fxsrc", pop); if (document.activeElement !== s) s.value = fxOutOf(mf.getValue("latex")); txFxPreview(); });
    mf.focus();
    txFxPreview();
  }, () => { $(".ed-mfbox", pop).innerHTML = `<span class="hint">The formula editor could not load: change the LaTeX below.</span>`; $(".ed-fxlatex", pop).open = true; });
  txFxKeys(pop);
}
function txFxPlace(at) {                                    // (under the formula or the caret; on a touch screen, near the top,
  const a = txAnchor(at), pop = FX.pop, pw = pop.offsetWidth, ph = pop.offsetHeight;   //  clear of the formula keyboard)
  const top = edCoarse() ? 12 : innerHeight - a.y >= ph + 12 ? a.y + 4 : Math.max(8, a.y - ph - 40);
  pop.style.left = `${Math.max(8, Math.min(innerWidth - pw - 8, a.x))}px`;
  pop.style.top = `${top}px`;
}
function txAnchor(at) {                                     // where the formula editor opens: under the formula or the caret
  const F = ET ? txFrame() : null;
  if (at?.ref) { const sf = edSurfaceOf(at.ref), b = sf && edBoxOf(sf, at.ref), r = sf?.el.getBoundingClientRect(); return b ? { x: r.left + b.x, y: r.top + b.y + b.h } : { x: 100, y: 200 }; }
  if (F) { const G = txGeom(), pos = at || ET.f, L = txLineOf(G, pos), x = txX(L, pos.i, G.st), r = F.sf.el.getBoundingClientRect();
    return { x: r.left + F.x + x * F.s - 20, y: r.top + F.y + (L.baseline + txDesc(G.st)) * F.s + 6 }; }
  return { x: 100, y: 200 };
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
      const r = await edTypeset(tex, FX.size, FX.ss);
      if (!FX || txFxTex() !== tex) return;
      if (r.ok) {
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
async function txFxDone() {
  if (!FX) return;
  if (FX.mf && FX.mf.getValue("latex") === FX.initial && FX.target) return txFxClose();   // (nothing changed: the formula as it was)
  const tex = txFxTex();
  if (!tex) return FX.target ? txFxRemove() : txFxClose();
  const r = await edTypeset(tex, FX.size, FX.ss);
  if (!r.ok) { const err = $(".ed-fxerr", FX.pop); err.hidden = false; err.textContent = "The formula has a gap or a mistake: finish it, or Cancel"; return; }
  addMaths({ [mathsKey(tex, FX.size, FX.ss)]: { w: r.w, h: r.h, d: r.d, svg: r.svg } });
  const t = FX.target, fresh = FX.fresh;
  txFxClose();
  if (fresh) return edPlace({ t: "text", w: Math.ceil(r.w + 2), paras: [{ runs: [{ tex }] }] }, r.h + r.d, { type: false });
  if (t?.ref) return edChange(q => { const o = edFind(edObjects(t.ref.fk, q), t.ref.id); o.paras[0].runs.find(x => "tex" in x).tex = tex; });
  if (t) return txEdit((o, st) => { const { atoms, soft } = txAtoms(o.paras[t.p]); atoms[t.i] = { ...atoms[t.i], tex }; txWrite(o, t.p, atoms, soft, t.i, st); });
  txInsertAtoms([{ tex }], null);
}
function txFxRemove() {
  const t = FX?.target;
  txFxClose();
  if (t?.ref) { ED.sels = [t.ref]; return edDelete(); }
  if (t) txEdit((o, st) => { ET.a = ET.f = txDelete(o, st, t, { p: t.p, i: t.i + 1 }); });
}
function txFxClose() {
  FX?.mf?.blur();
  window.mathVirtualKeyboard?.hide?.();
  FX = null;
  edPopClose();
  if (ET?.mode === "native") ET.ce?.focus({ preventScroll: true }); else if (ET) txImeFocus();
}
document.addEventListener("click", ev => {
  const t = ev.target.closest("[data-fx]");
  if (!t || !FX) return;
  ev.preventDefault();
  const d = t.dataset;
  if (d.fx === "ins") return txFxIns(d.v);
  if (d.fx === "tab") { store.set("ed-fxtab", d.v); for (const b of $$('[data-fx="tab"]', FX.pop)) b.setAttribute("aria-selected", String(b.dataset.v === d.v));
    $(".ed-fxpal", FX.pop).innerHTML = FX.keys(d.v); return txFxKeys(FX.pop); }
  if (d.fx === "done") return txFxDone();
  if (d.fx === "cancel") return txFxClose();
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
function txFormulaAt(x, y) {                                // a click on a drawn formula, at a point (under the outline of what is picked too)
  if (ED.showOrig) return false;
  const target = document.elementsFromPoint(x, y).find(e => e.closest?.(".maths, .ed-cem") && e.closest(".ed-sheet"));
  const box = target?.closest(".maths, .ed-cem"), run = box && txRunOfBox(box);
  if (!run) return false;
  txOpenFormula(run);
  return true;
}
