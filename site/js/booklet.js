// A paper's pages as printed, from the paper the builder holds (its questions, state.basket; the rest of it in BD,
// builder.js): its questions in their sections and booklets, each booklet made from its course's recipe (profiles.js):
// with two separate papers the question paper (cover, sheets, Section 1, its end) and the question and answer booklet
// (cover, Section 1's instructions, the answer grid and its blank back, a page turning over to Section 2, Section 2, its
// end, additional space), or all of it in one booklet, each filled with blank pages to a whole number of folded
// sheets (Mathematics: Paper 1 and Paper 2, each a question paper with no answer space, and each its answer booklet,
// shown in place of the papers by the builder's button); and its marking instructions as the SQA prints them. Pages
// are drawn in pt (1 px = 1 pt) and scaled as a whole.

const bdFormat = () => C.profile.booklet;
const bdHasEdges = () => { const F = bdFormat(); return [F.two, F.one, F.answerBooks?.two, F.answerBooks?.one].flat().some(b => b?.answers); };   // (an answer booklet: its grey edges, bdPage)
const bdMaxSpace = () => { const g = bdFormat().page.answers; return g.bottom - g.top - 40; };   // (the tallest a part's answer space can be, pt)
// a course's sheet in the paper: each in only when put in, by its own switch (a new paper is a test: the maintainer,
// 2026-11-03). One the SQA issues as a booklet of its own (course.json `separate`: Chemistry's data booklets) is never
// in it: the covers name it, and the Print window offers it as a document of its own (bdDocs)
const sheetOn = id => !!BD.L.sheets[id] && !C.sheets.find(s => s.id === id)?.separate;

// ---------- the paper's questions: their sections, numbers, parts kept and marks ----------
// The paper's sections in the exam's order, those it has questions in: {k, ids, n (its number among them)} (Section 1
// and 2: multiple choice and written; Mathematics' Paper 1 and 2: without and with a calculator)
function paperItems() {
  const ids = state.basket.filter(id => C.byId[id]);
  const groups = courseSections().map(([k]) => ({ k, ids: ids.filter(id => sectionOf(C.byId[id]) === k) })).filter(g => g.ids.length)
    .map((g, i) => ({ ...g, n: i + 1 }));
  // (multiple choice as a section of its own: in a course whose exam has none, Higher Mathematics' old papers, it is
  // answered on the question as any other; a tick box is answered there too, no grid)
  const mcq = courseSections().some(([k]) => k === "mcq") ? ids.filter(id => C.byId[id].type === "mcq") : [];
  return { groups, mcq, written: ids.filter(id => !mcq.includes(id)), grid: mcq.filter(id => !C.byId[id].ticks), all: groups.flatMap(g => g.ids) };
}
function bdNumbers() {                                     // each question's number in the paper
  const out = {};
  let n = 0;
  for (const g of paperItems().groups) {
    if (bdNumbering() === "sections") n = 0;
    for (const id of g.ids) out[id] = ++n;
  }
  return out;
}
const bdTwo = () => !!(BD.L.booklets && !bdFormat().single && paperItems().groups.length > 1);   // (Computing Science: one booklet)
const bdNumbering = () => bdFormat().numbering || BD.L.numbering;    // (a course's own: Computing Science numbers throughout)
// what a section is called: "Section 1"; in Mathematics, "Paper 1" in two booklets (each a paper), a section of one
// a booklet's name, its recipe's ("Question paper", "Answer booklet", "Supplementary sheets"; Mathematics' "Paper 1"),
// one with no name of its own but its cover's by what it is; the booklet a section is printed in
const bdBookName = def => def.tab === "Cover" ? def.name.replace(/\n/g, " ") : def.tab;
// the name a booklet's cover prints: with no answer grid in it (no answer space, or no multiple choice), its `plain`
// name where its recipe has one
const bdNameOf = def => def.plain && !(paperItems().grid.length && BD.L.space && BD.L.grid) ? def.plain : typeof def.name === "function" ? def.name() : def.name;   // (a function of the course for some)
const bdBookOf = k => bdFormat().two?.find(d => d.pages.includes(`section:${k}`));
const bdSecName = (g, two = bdTwo()) => twoPapers() && two ? `Paper ${courseSections().findIndex(([k]) => k === g.k) + 1}` : `Section ${g.n}`;
// what a paper of written questions and multiple choice calls the second (old Higher Mathematics), else its section
const bdSecOf = id => paperItems().groups.find(g => g.ids.includes(id));
const bdPart = (id, label) => (C.q[id]?.parts || []).find(p => p.label === label);
// A space's exam size and how it is ruled (lines, a box; none: blank): a part's ("a.i"), a question's that is one part
// ("q"), or one inside a part's piece, the working space or the lines before more of it ("a@1": its first, top down)
function bdExamSpace(id, label) {
  const q = C.q[id];
  if (label === "q") return { h: q?.space ?? 0, style: q?.space_style || null };
  const [key, n] = label.split("@");
  if (n) { const s = bdInner(q?.pieces?.[key])[n - 1]; return { h: s?.h ?? 0, style: s || null }; }
  const p = bdPart(id, label);
  return { h: p?.space ?? 0, style: p?.space_style || null };
}
const bdInner = piece => (piece?.spaces || []).slice().sort((a, b) => a.y - b.y);
// A part whose answer goes in the question itself: the exam gives it no space, or too little for a line, so it has none
const bdNoSpace = (id, label) => {
  const { h, style } = bdExamSpace(id, label);
  return !BD.space.has(`${id}|${label}`) && (style?.k === "lines" ? h - 1 < style.first : h < BD_LINE);
};
const bdSpaceOf = (id, label) => BD.space.get(`${id}|${label}`) ?? bdExamSpace(id, label).h;
// A question answered by one of its alternatives, the space under the last its only one ("Attempt either A or B. Write
// your answer in the space below": Biology's): the space all of theirs, drawn after whichever is kept last (the label
// of the part holding it), else null
function bdSharedSpace(id) {
  const q = C.q[id], alts = q?.alternatives, spaced = (q?.parts || []).filter(p => p.space);
  if (!alts || alts.length < 2 || spaced.length !== 1) return null;
  const [p] = spaced, top = p.label.split(".")[0], last = q.parts.filter(x => x.label === top || x.label.startsWith(`${top}.`)).at(-1);
  return top === alts.at(-1) && last === p ? p.label : null;
}
// how a space changes: a ruled one by its lines (the paper's pitch), any other by BD_LINE
const bdUnit = key => { const [id, label] = key.split("|"), s = bdExamSpace(id, label).style; return s?.k === "lines" ? s.pitch : BD_LINE; };
// a piece cut at the spaces inside it: [{piece, space, note}] top down, each slice but the last followed by its space,
// and by the space's note ("Space for working") over it where the space is drawn (shown(j): the j-th has height; one
// closed takes its note with it, as closeSpaces does)
function bdSlices(piece, shown = () => true) {
  const inner = bdInner(piece);
  if (!inner.length) return [{ piece, space: null, note: null }];
  const cut = (a, b) => bdCut(piece, a, b, 0.5);           // (an object a little above a space's foot: the slice under it)
  const out = [];
  let at = -Infinity;
  inner.forEach((s, j) => {
    const note = s.note != null && shown(j);
    out.push({ piece: cut(at, s.note ?? s.y), space: s, note: note ? cut(s.note, s.y) : null });
    at = s.y + s.h;
  });
  out.push({ piece: cut(at, Infinity), space: null, note: null });
  return out;
}
// a frame's objects from a down to b, moved up to start at its top, its page regions with them (tol: how far above a
// an object may start and be taken)
const bdCut = (frame, a, b, tol = 0) => ({ ...frame, spaces: undefined, h: b === Infinity ? Math.max(0, (frame.h || 0) - a) : b - Math.max(a, 0),
  objects: frame.objects.filter(o => (o.y || 0) >= a - tol && (o.y || 0) < b).map(o => ({ ...o, y: (o.y || 0) - Math.max(a, 0) })),
  source: frame.source?.map(r => ({ ...r, dy: r.dy - Math.max(a, 0) })) });
// Where a frame taller than the room left may be cut between pages: where its paper's own pages broke (a part or a
// marking row the SQA carried over a page is one frame, a region a page: its source's later regions start at dy); one
// of yours also wherever no object crosses (made taller than a page, perhaps). A single page of a paper taller than the
// builder's page is never cut (docs/site/pages.md, "Known problems").
// (each part takes what starts within BD_CUT_TOL above the line: a figure file is drawn with a point of margin)
const BD_CUT_TOL = 2;
const bdCutAt = (frame, c) => [bdCut(frame, -Infinity, c - BD_CUT_TOL), bdCut(frame, c, Infinity, BD_CUT_TOL)];
const bdCutsOf = (frame, q, style) => [...new Set([...(frame.source || []).map(r => r.dy),
  ...(q.origin === "local" ? CORE.frame.frameCuts(frame, style) : [])])].filter(d => d > 0 && d < (frame.h || 0)).sort((a, b) => a - b);
// a space's ink as the paper prints it, h tall: its lines every pitch from the first, or its box (dx: the frame's
// x origin in the block)
function bdSpaceInk(style, h, dx = 0) {
  if (!style || style.k === "blank" || !h) return "";
  const at = `left:${style.x0 + dx}px;width:${style.x1 - style.x0}px`;
  if (style.k === "box") return h - style.top - style.pad > 4 ? `<i class="bd-abox" style="${at};top:${style.top}px;height:${h - style.top - style.pad}px"></i>` : "";
  let out = "";
  for (let y = style.first; y <= h - 1; y += style.pitch) out += `<i class="bd-arule" style="${at};top:${y}px"></i>`;
  return out;
}
// A question's marks in the page's column, right-aligned as the print's: a paper's own column differs by year (489, 518, 547
// pt), and a built paper mixes years under one MARKS. Up to BD_PULL pt left, what stands beside it having room; one further
// out (a wider year's on a narrower page) stays
const BD_PULL = 8;
const bdInColumn = (piece, style, g) => ({ ...piece, objects: piece.objects.map(o => {
  if (o.t !== "slot" || o.k !== "marks" || !o._fill || !g.marks) return o;
  const dx = g.marks - g.x - o.x - CORE.layout.width([o._fill], style);
  return dx >= -BD_PULL ? { ...o, x: o.x + dx } : o;
}) });
const bdLeaves = id => leafParts(C.byId[id]);
// ---------- what a paper's lines about other pages bring. A question's own graph paper ("Using the square-ruled paper on
// page 43") comes straight after the question, as the papers print it. Additional graph paper ("(Additional graph paper, if
// required, can be found on page 47.)") and a diagram the paper offers again (course's additional.json, by hand: its
// `additional`) come at the back of its booklet, with Layout's switch. Only a built paper says where they are: the additional
// graph paper's line is taken out of a question anywhere else (noMoreLines), and a diagram's line, which the bank's text does
// not hold, is written here (bdLineOf). A question's answer pages ("Write your answer in the space below and on pages 26 and
// 27", Biology's; its share of those after its paper's questions, Environmental Science's: answer_pages) come straight
// after it too, blank as printed. Many of the papers' PDFs stop before these pages, so the graph paper is drawn here and a
// diagram copied from its question ----------
const BD_NUM = "(?:(?:twenty|thirty|forty|fifty)[\\s-]+)?[\\w-]+";   // (a page's number in figures or words, "thirty-four" perhaps over two lines)
const BD_PAGE_NO = `\\bpage\\s+(${BD_NUM})`;
const BD_MORE_LINE = new RegExp(`\\(?\\s*additional\\s+graph\\b(?:\\s+paper)?[^.()]{0,70}?${BD_PAGE_NO}\\s*\\.?\\s*\\)?\\.?`, "gi");
const BD_OWN_LINE = new RegExp(`(?:square-ruled|graph)\\s+paper\\s+on\\s+${BD_PAGE_NO}`, "gi");
const BD_ANSWERS_LINE = new RegExp(`\\bspace\\s+below\\s+and\\s+on\\s+pages?\\s+(${BD_NUM})(?:\\s+and\\s+(${BD_NUM}))?`, "gid");
const bdParaWords = p => p.runs.map(r => (r.lb || r.br ? " " : r.s || "")).join("");
// a piece's lines about those pages, one a page they name: [{key, id (the text), k (its para), from, to (the line's place in
// the para's words), at (its page number's), was, kind (own: its graph paper; more: additional; answers: an answer page),
// ref (which of the piece's lines of its kind)}]
function bdLinesOf(key, piece) {
  const out = [], count = { own: 0, more: 0, answers: 0 };
  for (const [o] of CORE.frame.walk(piece.objects || [])) if (o.t === "text") o.paras.forEach((p, k) => {
    const words = bdParaWords(p), line = (m, kind, g = 1) => out.push({ key, id: o.id, k, from: m.index, to: m.index + m[0].length,
      at: m.indices ? m.indices[g][0] : m.index + m[0].lastIndexOf(m[g]), was: m[g], kind, ref: `${kind[0]}${key}/${count[kind]++}` });
    for (const m of words.matchAll(BD_MORE_LINE)) line(m, "more");
    for (const m of words.matchAll(BD_OWN_LINE)) line(m, "own");
    for (const m of words.matchAll(BD_ANSWERS_LINE)) { line(m, "answers"); if (m[2]) line(m, "answers", 2); }
  });
  return out;
}
const bdPageLines = q => orderedPieces(q).filter(([k]) => !k.startsWith("source:")).flatMap(([k, p]) => bdLinesOf(k, p));
const bdPartOf = key => key === "stem" ? "q" : key;
const bdBackKept = (id, part) => part === "q" || bdKeeps(id, part);
const bdGraphPage = (id, l) => ({ kind: "graph", id, part: bdPartOf(l.key), n: l.ref, more: l.kind === "more" });
const bdOwnGraph = id => bdPageLines(C.q[id] || { pieces: {} }).filter(l => l.kind === "own").map(l => bdGraphPage(id, l)).filter(x => bdBackKept(id, x.part));
function bdOwnAnswers(id) {                                 // (as many as its line names, else its answer_pages)
  const q = C.q[id];
  if (!q) return [];
  const lines = bdPageLines(q).filter(l => l.kind === "answers");
  return Array.from({ length: lines.length || q.answer_pages || 0 }, (_, k) => ({ kind: "answers", id, part: "q", n: lines[k]?.ref ?? `a/${k}`, k }));
}
function bdBackOf(id) {                                    // what it brings to the booklet's back, in the order of its parts
  const q = C.q[id];
  if (!q) return [];
  const order = (q.parts || []).map(p => p.label), rank = x => order.indexOf(x.part);
  const copies = (q.additional || []).map((a, k) => ({ kind: "additional", id, part: a.part, from: a.from || a.part, object: a.object, what: a.kind || "diagram", n: `d${k}` }));
  return [...copies, ...bdPageLines(q).filter(l => l.kind === "more").map(l => bdGraphPage(id, l))].filter(x => bdBackKept(id, x.part)).sort((a, b) => rank(a) - rank(b));
}
// A line's words taken out of a para's runs: [from, to) of its words
function bdCutWords(p, from, to) {
  let at = 0;
  p.runs = p.runs.flatMap(r => {
    const n = (r.lb || r.br ? " " : r.s || "").length, a = at, b = at + n;
    at = b;
    if (b <= from || a >= to) return [r];
    if (!("s" in r)) return [];
    const s = r.s.slice(0, Math.max(0, from - a)) + r.s.slice(Math.min(n, to - a));
    return s ? [{ ...r, s }] : [];
  });
  while (p.runs.at(-1) && (p.runs.at(-1).lb || p.runs.at(-1).br || p.runs.at(-1).s?.trim() === "")) p.runs.pop();
}
const bdShiftUnder = (out, not, foot, dy) => {             // what stands from foot down, moved by dy, the piece with it
  for (const x of out.objects) if (x !== not && (x.y || 0) >= foot) x.y = round2(x.y + dy);
  for (const s of out.spaces || []) if (s.y >= foot) s.y += dy;
  out.h = Math.max(0, (out.h || 0) + dy);
};
// A piece without its lines about additional graph paper, what stood under them closed up
function noMoreLines(piece, style) {
  const lines = bdLinesOf("", piece).filter(l => l.kind === "more");
  if (!lines.length) return piece;
  const out = structuredClone(piece), objs = objectsIn(out.objects);
  for (const l of lines.reverse()) {                       // (the last first: places in a para stay right)
    const o = objs.find(x => x.id === l.id), was = CORE.layout.textBox(o, style);
    bdCutWords(o.paras[l.k], l.from, l.to);
    if (!bdParaWords(o.paras[l.k]).trim()) o.paras.splice(l.k, 1);
    const now = o.paras.length ? CORE.layout.textBox(o, style) : 0;
    if (!o.paras.length) out.objects = out.objects.filter(x => x !== o);
    bdShiftUnder(out, o, (o.y || 0) + now - 1, now - was);
  }
  return out;
}
const bdLineHome = (q, a) => { const k = a.part === "q" ? "stem" : a.part; return q.pieces[k] ? k : a.from || "stem"; };   // (the piece a copy's line goes in)
// A diagram's line, as the papers word it: under the question's words over the diagram, or where its entry says the paper prints
// it lower (`line: "below"`) under the diagram and any words under that ("Complete the diagram…"), a text of its own (a caption
// is too narrow to take it), over a mark total alone. A diagram in another piece leaves it at the end of the part's words
const BD_TOTAL = /^\(?\d+\)?$|^total marks/i;
function bdLineOf(out, a, page, style, key) {
  const para = { runs: [{ s: `(An additional ${a.kind || "diagram"}, if required, can be found on ` }, { i: 1, s: `page ${String(page).padStart(2, "0")}` }, { s: ".)" }] };
  const texts = out.objects.filter(o => o.t === "text"), drawn = out.objects.filter(bdIsDrawing), picks = !a.from || a.from === key ? [a.object ?? 1].flat().map(n => drawn[n - 1]).filter(Boolean) : [];
  const top = picks.length ? Math.min(...picks.map(o => o.y || 0)) : Infinity, t = texts.filter(o => (o.y || 0) < top).at(-1) || texts[0];
  if (!t) return;
  if (a.line === "below" && picks.length) {
    const low = Math.max(...picks.map(o => (o.y || 0) + bdObjH(o))), under = texts.filter(x => (x.y || 0) >= low - 1 && !BD_TOTAL.test(x.paras.map(bdParaWords).join(" ").trim()));
    const foot = Math.max(low, ...under.map(x => (x.y || 0) + CORE.layout.textBox(x, style))), o = { id: `add-${a.k}`, t: "text", x: t.x, y: foot + BD_LINE_GAP, w: Math.max(t.w, 300), paras: [para] };
    bdShiftUnder(out, null, foot, CORE.layout.textBox(o, style) + BD_LINE_GAP);
    return out.objects.push(o);
  }
  const was = CORE.layout.textBox(t, style);
  t.paras.push(para);
  bdShiftUnder(out, t, (t.y || 0) + was - 1, CORE.layout.textBox(t, style) - was);
}
const BD_LINE_GAP = 6;
// A piece as this paper has it: its lines' page numbers those of its pages (BD.backAt, "id|ref": the page, as the pages number
// themselves), a diagram's line added, and the additional ones gone where the paper has no such pages
function bdRepaged(id, key, piece, style) {
  const on = BD.L.space && BD.L.back, q = C.q[id], base = on ? piece : noMoreLines(piece, style);
  const lines = BD.L.space ? bdLinesOf(key, base) : [], copies = on ? (q.additional || []).map((a, k) => ({ ...a, k })).filter(a => bdLineHome(q, a) === key && BD.backAt.has(`${id}|d${a.k}`)) : [];
  if (!lines.length && !copies.length) return base;
  const out = structuredClone(base), objs = objectsIn(out.objects);
  for (const l of [...lines].sort((a, b) => b.at - a.at)) {   // (the last in a para first: places in it stay right)
    const page = BD.backAt.get(`${id}|${l.ref}`), p = objs.find(x => x.id === l.id)?.paras[l.k];
    if (page == null || !p) continue;
    bdCutWords(p, l.at, l.at + l.was.length);              // (the number, over runs perhaps: "Page thirty" and "three")
    let at = 0;
    for (const r of p.runs) { const n = (r.lb || r.br ? " " : r.s || "").length; if (r.s != null && l.at <= at + n) { r.s = `${r.s.slice(0, l.at - at)}${String(page).padStart(2, "0")}${r.s.slice(l.at - at)}`; break; } at += n; }
  }
  for (const a of copies) bdLineOf(out, a, BD.backAt.get(`${id}|d${a.k}`), style, key);
  return out;
}
const bdBackHead = pg => `${pg.kind === "graph" ? `${pg.more ? "Additional " : ""}graph paper` : pg.kind === "answers" ? "Space for answer" : `Additional ${pg.what}`} for question ${bdNumbers()[pg.id]}${pg.part === "q" ? "" : ` ${bdShown(pg.id, pg.part)}`}${pg.k ? " (continued)" : ""}`.toUpperCase().replace(/\(([A-Z]+)\)/g, m => m.toLowerCase());   // (an answer page's as the SQA's, "SPACE FOR ANSWER FOR QUESTION 9")
// a page of graph paper as the papers' (16 by 24 cm in 2 mm squares, each centimetre heavier, in turn lighter and heavier, the
// left and foot edges heaviest): one path a weight
function bdGraphPaper() {
  const mm = 72 / 25.4, W = 80, H = 120, u = v => round2(v * 2 * mm), path = { 0.2: "", 0.4: "", 0.7: "" };
  const weight = i => i % 5 ? 0.2 : i % 10 ? 0.4 : 0.7;
  for (let i = 0; i <= W; i++) path[weight(i)] += `M${u(i)} 0V${u(H)}`;
  for (let j = 0; j <= H; j++) path[weight(H - j)] += `M0 ${u(j)}H${u(W)}`;
  return `<svg class="bd-graph" viewBox="0 0 ${u(W)} ${u(H)}" aria-hidden="true">${Object.entries(path).map(([w, d]) => `<path d="${d}" fill="none" stroke="#222" stroke-width="${w}"/>`).join("")}<path d="M0 0V${u(H)}H${u(W)}" fill="none" stroke="#222" stroke-width="1.5"/></svg>`;
}
// a diagram's copy: what additional.json names of its piece (`object`: which of its figures, tables and pictures, in order,
// or several: at their places in the piece), over the page's writing area, drawn smaller only where it must be
const bdIsDrawing = o => (o.t === "group" && o.role === "figure") || o.t === "table" || o.t === "img";
const bdObjW = o => o.w ?? sum(o.cols || []), bdObjH = o => o.h ?? sum(o.rows || []);
function bdAdditional(pg) {
  const q = C.q[pg.id], all = (q.pieces[pg.from]?.objects || []).filter(bdIsDrawing), picks = [pg.object ?? 1].flat().map(n => all[n - 1]).filter(Boolean);
  const x0 = Math.min(...picks.map(o => o.x || 0)), y0 = Math.min(...picks.map(o => o.y || 0));
  const w = Math.max(...picks.map(o => (o.x || 0) + bdObjW(o))) - x0, h = Math.max(...picks.map(o => (o.y || 0) + bdObjH(o))) - y0;
  addMaths(q.maths);
  const el = renderPiece({ w, h, objects: picks.map(o => ({ ...o, x: (o.x || 0) - x0, y: (o.y || 0) - y0 })) }, q.style, { fill: true });
  Object.assign(el.style, { position: "absolute", left: `${pg.g.x + Math.max(0, (BD_BACK.w - w) / 2)}px`, top: `${BD_BACK.top}px`, width: `${Math.ceil(w)}px`, height: `${Math.ceil(h)}px` });
  const fit = Math.min(1, BD_BACK.w / w, BD_BACK.h / h);
  if (fit < 1) scaleBox(el, fit, Math.ceil(w), Math.ceil(h));
  return el;
}
const BD_BACK = { top: 90, w: 460, h: 650 };                 // (a diagram's copy on its page, pt: its top, the room it has)
const bdKept = new WeakMap();                              // (a keep list -> what it draws, keptParts: its lead-ins and what its marks cover)
const bdKeeps = (id, label) => { const k = BD.keep.get(id); if (!k) return true; if (!bdKept.has(k)) bdKept.set(k, new Set(keptParts(C.byId[id], k))); return bdKept.get(k).has(label); };
const bdTopic = id => { const k = BD.keep.get(id); return (k && bdLeaves(id).find(p => k.includes(p.label))?.topic) || C.byId[id].topics[0]; };   // (its first part kept's)
const bdMarks = id => { const k = BD.keep.get(id); return k ? partsMarks(C.byId[id], bdLeaves(id).filter(p => k.includes(p.label))) : C.byId[id].marks; };
const bdMarksOf = ids => sum(ids, bdMarks);
const bdMissing = (id, p) => (p.depends_on || []).filter(d => !bdKeeps(id, d));     // the parts it uses that are left out
function bdLabels(id) {                                    // relabelled in order, (a), (b)… at each level, when parts are left out
  if (!BD.keep.has(id) || !BD.L.relabel) return null;
  const map = {}, count = {}, parts = C.byId[id].parts || [], name = partNamer(parts.map(p => p.label));   // (as the question letters each level)
  for (const p of parts.filter(p => bdKeeps(id, p.label))) {
    const path = p.label.split("."), depth = path.length - 1, up = depth ? map[path.slice(0, -1).join(".")] : "";
    const n = count[`${up}|${depth}`] = (count[`${up}|${depth}`] ?? -1) + 1;
    map[p.label] = (up ? `${up}.` : "") + name(depth, n);
  }
  return map;
}
const bdShown = (id, l) => label((bdLabels(id) || {})[l] || l);   // a part's label as the paper shows it
// the result of a part left out, stated before the part using it: the bank's words (runs) or as edited (ui.js's way:
// "^" superscript, "_" subscript, "$…$" a formula)
const bdGivenText = (id, p) => BD.given.get(`${id}|${p.label}`) ?? runsText(p.given);
const bdGivenRuns = (id, p) => BD.given.has(`${id}|${p.label}`) ? textRuns(BD.given.get(`${id}|${p.label}`)) : p.given;
// The time allowed: as set, or from the marks at the exam's pace (practice.js), in 5 minutes; of: the sections a
// booklet holds (Mathematics' papers each have their own); of two sections the candidate chooses between (Computing
// Science's Database or Web), the longer
const bdTime = (of = null) => BD.L.time ?? bdMarksTime(of);
const bdMarksTime = (of = null) => {
  const gs = paperItems().groups.filter(g => !of || of.includes(g.k));
  const secs = Object.fromEntries(gs.map(g => [g.k, (g.k === "mcq" ? g.ids.length : bdMarksOf(g.ids)) * pace(g.k)]));
  const total = Object.entries(secs).reduce((s, [k, v]) => {
    const alt = C.profile.exam?.[k]?.or;
    return alt in secs ? (k < alt ? s + Math.max(v, secs[alt]) : s) : s + v;
  }, 0);
  return Math.max(5, Math.round(total / 300) * 5);
};
const bdDuration = m => [Math.floor(m / 60) && plural(Math.floor(m / 60), "hour"), m % 60 && plural(m % 60, "minute")].filter(Boolean).join(" ");

// The paper's supplementary sheets (Graphic Communication's layouts, renders and larger drawings, AH Biology's passage:
// what a question uses printed apart, suppsOf in app.js), in the order of the questions using them, each with the paper's numbers of those
// questions and its name as the paper prints it ("Supplementary sheet 2", or "Supplementary sheet" where it has one):
// [{s, nums, name, label}]
function bdSupps() {
  const nums = bdNumbers(), out = new Map();
  for (const id of paperItems().all) for (const s of suppsOf(id)) {
    if (isWorksheet(s) && bdAnswerBooks()) continue;       // (in the answer booklet: bdWorksheets)
    if (!out.has(s.id)) out.set(s.id, { s, nums: [] });
    out.get(s.id).nums.push(nums[id]);
  }
  const list = [...out.values()];
  list.forEach((x, k) => {
    x.name = `Supplementary sheet${list.length > 1 ? ` ${k + 1}` : ""}`;
    x.label = `${x.name} for use with question${x.nums.length > 1 ? "s" : ""} ${bdAnd(x.nums)}`;
  });
  return list;
}
const bdAnd = l => l.length > 1 ? `${l.slice(0, -1).join(", ")} and ${l.at(-1)}` : `${l[0]}`;
// The paper's worksheets, where it has an answer booklet (else they are supplementary sheets): each is answered on, so it
// prints in that booklet in place of the spaces of the parts it serves, at the first kept, under the paper's numbers (a
// part left out takes its sheet with it): [{id, s, parts (their labels), name ("3 (a)")}]
function bdWorksheets() {
  if (!bdAnswerBooks()) return [];
  const nums = bdNumbers(), out = [];
  for (const id of paperItems().all) for (const s of suppsOf(id).filter(isWorksheet)) {
    const served = s.for.filter(f => f.q === C.byId[id].source.q).flatMap(f => f.parts);
    const kept = bdLeaves(id).length ? bdLeaves(id).map(p => p.label).filter(l => bdKeeps(id, l)) : ["q"];
    const parts = served.length ? kept.filter(l => served.some(p => l === p || l.startsWith(`${p}.`))) : kept.slice(0, 1);
    if (!parts.length) continue;
    const named = served.find(p => parts[0] === p || parts[0].startsWith(`${p}.`));
    out.push({ id, s, parts, paper: C.byId[id].source.paper, name: `${nums[id]}${named ? ` ${bdShown(id, named)}` : ""}` });
  }
  return out;
}
// the other worksheets printed on a worksheet's page (AH Engineering Science 2021's 7 (a) and (b) share one, each with its
// heading): the paper's number over that heading, a blank where that one is not in the paper
const bdOnPage = (w, pg, sheets) => pg.page == null ? [] : C.supps[w.paper].filter(s => s.n !== w.s.n && isWorksheet(s)).flatMap(s => s.pages.filter(o => o.page === pg.page && o.head).map(o => {
  const kept = sheets.find(x => x.paper === w.paper && x.s.n === s.n);
  return { ...o, label: kept ? `Worksheet for question ${kept.name}` : "\u00a0" };
}));

// ---------- the booklets ----------
// A page is {kind: cover | sheet | mcqhow | grid | blank | turnfor | questions | extra | marker, g: where its text
// sits}; a questions page holds blocks {el, y, h, item, first, part, given, head, num} (el null: a part's answer space;
// num, its number in an answer booklet's margin) and brk, where a page break set by hand ends it; spaces, an answer
// booklet's (each part's space under its number).
// The booklets in view: the paper's, or (answers) its answer booklets, the course's (profiles.js answerBooks)
const bdAnswerBooks = () => !!(bdFormat().answerBooks && BD.L.space);
const bdRecipes = (answers = BD.answers) => {
  const F = bdFormat(), set = answers && bdAnswerBooks() ? F.answerBooks : F;
  return (bdTwo() ? set.two : set.one).filter(def => def.only !== "supps" || bdSupps().length);   // (the supplementary sheets:
};                                                                                           //  when the paper has any)
// A single printed page taller than the builder's (a frame no cut of which fits a page, first on its page): its page
// opened as far as it needs, at most to the room the papers printed in: its foot down to just over the page number, then
// its top up, what is printed over the text (a question paper's MARKS heading, an answer booklet's margin and its MARKS)
// moving up with it, no nearer the sheet's edge than printers print. What still does not fit is drawn as much smaller as
// it must be (bdShrunk). Other pages keep the exam's.
const BD_TALL = { foot: 805, top: 28, edge: 18 };          // pt: the page number at 811; old papers' text from 28; about 6 mm
const BD_OVER = { margin: 46.2, marks: 30 };               // (the furniture's top over the text: builder.css, .bd-margin b, .bd-markshead)
function bdTall(g, need, over = null) {                     // -> g grown by need at most, with how far it moved (lift, down)
  const down = Math.min(need, Math.max(0, BD_TALL.foot - g.bottom));
  const lift = Math.max(0, Math.min(need - down, g.top - BD_TALL.top, over == null ? Infinity : over - BD_TALL.edge));
  return { ...g, top: g.top - lift, bottom: g.bottom + down, lift, down };
}
function bdShrunk(b, room) {                                // a block drawn smaller to fit its room (its gap kept), else as it is
  const h = b.h - (b.gap || 0);
  if (h <= room + 0.5 || !(b.el || b.draw)) return b;
  if (b.el) scaleBox(b.el, room / h, parseFloat(b.el.style.width), parseFloat(b.el.style.height));
  return { ...b, h: room + (b.gap || 0), scale: room / h };   // (not drawn yet: so when it is, bdBlockEl)
}
// A question's blocks are placed by their frames' heights, as renderPiece will draw them, and drawn only when their page
// is (bdBlockEl: drawing is most of a placing's cost, and the builder draws the pages in view first)
const bdFrameH = (frame, style) => Math.ceil(CORE.frame.frameHeight(frame, style));
function bdBlockEl(b) {
  if (b.el || !b.draw) return b.el;
  const el = b.draw(b.frame, b.top);
  if (b.scale) scaleBox(el, b.scale, parseFloat(el.style.width), parseFloat(el.style.height));
  return b.el = el;
}
function bdBooklets(answers = BD.answers && bdAnswerBooks()) {
  const { groups, mcq, written } = paperItems(), L = BD.L, F = bdFormat();
  const books = [], nums = bdNumbers(), groupOf = k => groups.find(g => g.k === k);
  const held = () => sectionKeys().filter(k => !book.def.of || book.def.of.includes(k));   // (the sections its recipe holds: all, but in a paper of two)
  let book = null, page = null, y = 0, G = null;
  const newBook = (def, n) => { G = F.page[def.answers ? "answers" : "questions"]; book = { n, def, pages: [], ids: [], sheets: [], g: G }; books.push(book); page = null; };
  const own = (kind, o = {}) => { book.pages.push({ kind, g: G, ...o }); page = null; };
  const ownGraph = [], ownGraphNow = () => { for (const x of ownGraph.splice(0)) own(x.kind, x); };   // (a question's graph paper: after it, on the page after what ends there)
  const newPage = (isWritten, o = {}) => { page = { kind: "questions", g: G, blocks: [], written: isWritten, ...o }; book.pages.push(page); y = G.top; };
  const breakPage = isWritten => { page.brk = y; newPage(isWritten); };
  const tallen = need => {                                 // (this page, fresh, opened for a printed page taller than it)
    page.g = bdTall(G, need, page.written ? BD_OVER[book.def.answers ? "margin" : "marks"] : null);
    y = page.g.top;
  };
  const put = (el, h, isWritten, head = null) => {
    if (!page || (y + h > page.g.bottom && y > page.g.top + 20)) newPage(isWritten);
    page.blocks.push({ el, y, h, head });
    y += h;
  };
  // A question in units: each part with its answer space, with what comes before the part (its sources, History's, above
  // it as N5's papers print them, one a part names above the part; the stem, a part's lead-in, the stated result of a
  // part left out). A question that fits on a page is never split: when it does not fit in what is left, it starts the
  // next page; a longer one breaks between units, and a unit no page holds between its pieces, a part kept with its
  // space where a page holds them. A space is never cut: it moves to the next page. A frame taller than a page is cut
  // where its paper's page broke (bdCutsOf). Parts left out are not drawn. A question paper whose answers go in an
  // answer booklet has no space.
  const place = (id, isWritten) => {
    ownGraphNow();
    if (!page) newPage(isWritten);
    const q = C.q[id], labels = bdLabels(id);
    book.ids.push(id);
    addMaths(q.maths);
    const kept = orderedPieces(q).filter(([key, p]) => key === "stem" || (key.startsWith("source:") ? !p.part || bdKeeps(id, p.part) : bdKeeps(id, key))
      || Object.entries(q.pieces).some(([k, p]) => p.same === key && bdKeeps(id, k)));   // (a frame printing a part kept; a source its part's)
    const srcs = kept.filter(([k]) => k.startsWith("source:")), rest = kept.filter(([k]) => !k.startsWith("source:"));
    const pieces = [...srcs.filter(([, p]) => !rest.some(([k]) => k === p.part)),          // (its sources above it, one a part
                    ...rest.flatMap(r => [...srcs.filter(([, p]) => p.part === r[0]), r])];   //  names above that part)
    const on = new Set(rest.map(([k]) => k));
    const frames = BD.keep.has(id) ? carrySlots(q.pieces, orderedPieces(q).map(([k]) => k).filter(k => !k.startsWith("source:")), k => on.has(k),
                                                keptParts(C.byId[id], BD.keep.get(id))) : q.pieces;   // (a label or the number printed in a part left out)
    const units = [];
    let cur = [];
    pieces.forEach(([key, piece], k) => {
      const own = cur.length;                              // (where the part's own blocks start: after what comes before it)
      const meta = (C.byId[id].parts || []).find(p => p.label === key);
      if (meta && bdMissing(id, meta).length) {          // (drawn as the pages draw it; a formula typed in it typeset, then
        const runs = bdGivenRuns(id, meta), g = givenFrame(runs, q.style, piece.w);   //  the paper drawn again)
        g.classList.add("bd-given");
        Object.assign(g.style, { width: `${Math.ceil(piece.w)}px`, height: `${Math.ceil(g.frameHeight)}px` });
        $(".text", g).style.height = `${Math.ceil(g.frameHeight)}px`;   // (its words' box, marked on screen: builder.css)
        cur.push({ el: g, h: Math.ceil(g.frameHeight) + 8, item: id, part: key, given: true });
        edTypesetRuns(runs, q.style.size, q.maths_styles?.[0]).then(n => { if (n && state.page === "build") redraw(); });
      }
      const spaced = isWritten && L.space && book.def.answers;
      const inner = j => spaced ? Math.min(bdSpaceOf(id, `${key}@${j + 1}`), bdMaxSpace()) : 0;
      const slices = bdSlices(bdInColumn(fillSlots(q, bdRepaged(id, key, frames[key] || piece, q.style), nums[id], { labels }), q.style, G), j => inner(j) > 0);
      const draw = (part, src) => {                        // (src: where the question is from, over its first block)
        const el = renderPiece(part, q.style, { fill: true });
        sizeFrame(el, piece, 0);
        if (src && L.source) el.insertAdjacentHTML("afterbegin", `<span class="bd-src">${esc(shortLabel(C.byId[id]))}</span>`);
        return el;
      };
      slices.forEach(({ piece: part, space, note }, j) => {  // (a piece with spaces inside it: drawn in slices, each
        const first = k === 0 && j === 0, last = j === slices.length - 1, gap = last ? 8 : 0;   //  space between them a space of its own)
        cur.push({ el: null, h: bdFrameH(part, q.style) + gap, gap, frame: part, top: true, draw: (p, top) => draw(p, top && first), item: id, first, part: key });
        if (note) cur.push({ el: null, h: bdFrameH(note, q.style), frame: note, top: false, draw: p => draw(p, false), item: id, part: key });
        if (!last) cur.push({ el: null, h: inner(j), item: id, part: `${key}@${j + 1}`, style: space });
      });
      const whole = k === pieces.length - 1 && !bdLeaves(id).length && C.byId[id].type === "written";   // (one part, the question's own: after its last piece)
      if (meta?.marks == null && !whole) return;
      const label = whole ? "q" : key, shared = bdSharedSpace(id);
      const sp = shared && k === pieces.length - 1 ? shared : label === shared ? null : label;   // (the alternatives' space after the last kept)
      if (spaced && sp && !bdNoSpace(id, sp)) cur.push({ el: null, h: Math.min(bdSpaceOf(id, sp), bdMaxSpace()), item: id, part: sp, style: bdExamSpace(id, sp).style });
      units.push({ blocks: cur, own, brk: BD.pbreaks.has(`${id}|${label}`) });
      cur = [];
    });
    if (cur.length) { if (units.length) units[units.length - 1].blocks.push(...cur); else units.push({ blocks: cur, own: 0, brk: false }); }
    const full = G.bottom - G.top, tall = bs => sum(bs, b => b.h) - (bs.at(-1)?.gap || 0);   // (a last gap may hang past the foot)
    const placed = () => page.blocks.some(b => b.item);  // (a question on the page already, not only the section's heading)
    const fits = bs => y + tall(bs) <= page.g.bottom + 0.5;
    const whole = bs => { if (placed() && !fits(bs) && tall(bs) <= full) newPage(isWritten); };   // (blocks a page holds: on the next, together)
    // a block where it fits, else on the next page; a frame taller than a page cut as low as the room allows, the rest
    // carried on; a single page of a paper taller than this one (one that cannot be cut, or cut no lower than its first
    // printed page) on a page opened for it (bdTall), drawn smaller where even that is too short
    const putBlock = b => {
      const g = page.g, h = b.h - (b.gap || 0), at = () => { page.blocks.push({ ...bdShrunk(b, g.bottom - y), y }); y += page.blocks.at(-1).h; };
      if (y + h <= g.bottom + 0.5) return at();
      const cuts = b.frame ? bdCutsOf(b.frame, q, q.style) : [];
      let cut = cuts.filter(c => y + c <= g.bottom + 0.5).at(-1);
      if (cut == null) {                                   // (nothing to cut at here: the next page, where it or a cut fits;
        if (y > g.top + 0.5) { newPage(isWritten); return putBlock(b); }   //  at the top of a page, the page opened for
        if (g === G) { tallen((cuts.length ? bdFrameH(bdCutAt(b.frame, cuts[0])[0], q.style) : h) - (g.bottom - y)); return putBlock(b); }   //  it (as drawn), then the
        if (!cuts.length) return at();                     //  first printed page's foot, drawn as small as it must be)
        cut = cuts[0];
      }
      const [top, rest] = bdCutAt(b.frame, cut);
      page.blocks.push({ ...bdShrunk({ ...b, el: null, frame: top, top: true, h: bdFrameH(top, q.style), gap: 0 }, g.bottom - y), y });
      newPage(isWritten);
      putBlock({ ...b, el: null, frame: rest, top: false, h: bdFrameH(rest, q.style) + (b.gap || 0), first: false });
    };
    const brk = units.findIndex(u => u.brk), head = brk < 0 ? units : units.slice(0, brk + 1);   // (kept whole to a new page
    if (BD.breaks.has(id) && placed()) breakPage(isWritten);                                      //  chosen after a part)
    else whole(head.flatMap(u => u.blocks));
    units.forEach((u, i) => {
      whole(u.blocks);
      if (fits(u.blocks)) u.blocks.forEach(putBlock);
      else {                                               // (no page holds it, or a section's heading is over it: broken
        u.blocks.slice(0, u.own).forEach(putBlock);        //  between its pieces, the part with its space where a page holds them)
        whole(u.blocks.slice(u.own));
        u.blocks.slice(u.own).forEach(putBlock);
      }
      if (u.brk && i < units.length - 1) breakPage(isWritten);
    });
    if (!isWritten || !book.def.answers) y += 14;
  };
  // A section's heading: its number and marks where its booklet holds more than one (Mathematics: whether a calculator
  // is allowed; Statistics' papers in one booklet: only the number), else the booklet's total
  const section = g => {
    if (!g) return;
    const isWritten = g.k !== "mcq", marks = isWritten ? bdMarksOf(g.ids) : g.ids.length;
    const many = twoPapers() ? held().filter(groupOf).length > 1 : sectioned();
    newPage(isWritten);
    const named = namedSections() && F.sectionNames !== false && ownNameOf(g.k) ? ` — ${ownNameOf(g.k).toUpperCase()}`   // (the technologies print
      : calcCourse() ? ` (${SECTION_NAMES[g.k].toUpperCase()})` : "";                                  //  theirs without names)
    put(html(`<div class="bd-section"><b>${many ? `SECTION ${g.n}${named} — ${plural(marks, "mark")}` : `Total marks — ${plural(marks, "mark")}`}</b><b>Attempt ALL questions</b></div>`).firstChild, 48, isWritten, "section");
    g.ids.forEach(id => { place(id, isWritten); if (isWritten && L.space && book.def.answers) ownGraph.push(...bdOwnGraph(id), ...bdOwnAnswers(id)); });
  };
  // An answer booklet's spaces: each marked part kept, under its number in the margin ("3.(a)"; a question marked as a
  // whole, "3."), as tall as set
  const spaces = g => {
    if (!g) return;
    const sheets = bdWorksheets(), done = new Set();
    for (const id of g.ids) {
      const leaves = bdLeaves(id).length ? bdLeaves(id).filter(p => bdKeeps(id, p.label)) : C.byId[id].type === "written" ? [{ label: "q" }] : [];
      leaves.forEach((p, k) => {
        const sheet = sheets.find(w => w.id === id && w.parts.includes(p.label));
        if (sheet) {
          if (sheet.parts[0] === p.label) sheet.s.pages.forEach((pg, j) => {
            if (pg.page != null && done.has(`${sheet.paper}|${pg.page}`)) return;   // (a page two share: once)
            done.add(`${sheet.paper}|${pg.page}`);
            own("supp", { pg, label: `Worksheet for question ${sheet.name}${j ? " (continued)" : ""}`, alt: sheet.s.title, more: bdOnPage(sheet, pg, sheets) });
          });
          if (sheet.parts[0] === p.label) book.sheets.push({ s: sheet.s, name: `Worksheet for question ${sheet.name}` });   // (its acknowledgements at the booklet's end)
          return;
        }
        const h = Math.min(bdSpaceOf(id, p.label), bdMaxSpace());
        if (!page || (y + h > G.bottom && y > G.top)) newPage(true, { spaces: true });
        page.blocks.push({ el: null, y, h, item: id, part: p.label, first: k === 0, num: `${nums[id]}.${p.label === "q" ? "" : bdShown(id, p.label)}` });
        y += h;
      });
    }
  };
  // (the multiple choice answered on this booklet's grid, and its instructions, as Layout has them: a paper's own)
  const gridded = () => L.space && L.grid ? paperItems().grid.filter(id => held().includes(sectionOf(C.byId[id]))) : [];
  const steps = {
    cover: () => { if (L.cover) own("cover", { cover: book.def.key }); },
    sheets: () => { for (const s of C.sheets) if (sheetOn(s.id)) for (const { src } of s.pages) own("sheet", { src, sheet: s.id, alt: s.title }); },
    sections: () => { for (const k of held()) section(groupOf(k)); },   // (every section it holds, in order)
    spaces: () => { for (const k of held()) spaces(groupOf(k)); },
    supps: () => { for (const x of bdSupps()) { x.s.pages.forEach((pg, k) => own("supp", { pg, label: k ? `${x.name} (continued)` : x.label, alt: x.s.title })); book.sheets.push(x); } },
    mcqHow: () => { if (gridded().length && L.gridHow) own("mcqhow"); },
    grid: () => { const ids = gridded(); for (let k = 0; k < ids.length; k += BD_GRID_ROWS) own("grid", { ids: ids.slice(k, k + BD_GRID_ROWS) }); },   // (carried on, numbering continued)
    gridBack: () => { if (Math.ceil(gridded().length / BD_GRID_ROWS) % 2) own("blank"); },   // (a grid page's back, where no grid page is on it)
    startEven: () => { if (book.pages.length && (book.pages.length + 1) % 2) own("turnfor", { next: sectioned() ? `SECTION ${mcq.length ? 2 : 1}` : "QUESTION 1" }); },   // (a section starts on a left-hand page)
    extra: () => {                                         // (additional space only with answer space)
      ownGraphNow();
      if (!L.space) return;
      if (L.back) for (const k of held()) for (const id of groupOf(k)?.ids || []) for (const x of bdBackOf(id)) own(x.kind, x);
      for (let k = 0; k < L.extra; k++) own("extra");
    },
    marker: () => own("marker"),
    pad: () => {                                           // (its questions' acknowledgements of copyright on the last pages)
      const credits = bdCreditPages(book.ids, book.sheets);
      if (!credits.length && book.pages.at(-1)?.g.down) own("blank");   // (the last page's notice over its number: not on a page opened down)
      if (L.pad) while ((book.pages.length + credits.length) % 4) own("blank");
      for (const c of credits) own("credits", c);
    },
  };
  // The end mark: under the last question as printed, nearer on a short page, and at the last in the foot's "[Turn over"
  // spot, so it takes a page of its own only where even that is filled
  const end = key => {
    if (!page) return ownGraphNow();
    const last = page.blocks.at(-1), ink = last ? last.y + last.h - (last.gap || 0) : page.g.top;
    let top = Math.max(ink + BD_END.near, Math.min(y + BD_END.gap, page.g.bottom - BD_END.h));
    if (top + BD_END.h > page.g.bottom + BD_END.foot) { newPage(page.written); top = y + BD_END.gap; }
    page.blocks.push({ el: html(`<div class="bd-endmark">${F.end[key]}</div>`).firstChild, y: top, h: BD_END.h, head: "end" });
    y = top + BD_END.h;
    ownGraphNow();
  };
  bdRecipes(answers).forEach((def, i) => {
    newBook(def, String(i + 1));
    for (const step of def.pages) {
      if (step === "startEven" && !written.length) continue;
      if (step.startsWith("end:")) end(step.slice(4));
      else if (step.startsWith("section:")) section(groupOf(step.slice(8)));
      else steps[step]();
    }
  });
  // these pages known only now: where they differ from those printed in the questions, laid out again with them
  const at = new Map(books.flatMap(b => b.pages.flatMap((pg, k) => ["graph", "additional", "answers"].includes(pg.kind) ? [[`${pg.id}|${pg.n}`, k + 1]] : [])));
  const moved = [...at].filter(([key, n]) => BD.backAt.get(key) !== n);
  if (moved.length) { for (const [key, n] of moved) BD.backAt.set(key, n); return bdBooklets(answers); }
  for (const b of books) for (const pg of b.pages) if (pg.kind === "questions") pg.over = pg.blocks.some(bl => bl.head !== "end" && bl.y + bl.h - (bl.gap || 0) > pg.g.bottom + 0.5);
  return books;
}
const BD_GRID_ROWS = 27;                                    // (an answer grid page's rows: from 132.5 pt, 24.1 pt each, above its [Turn over)
// What a cover or Section 1's instructions say where things are: the page each sheet starts on, the grid, its
// instructions, Section 1
function bdWhere(books) {
  const pageRef = k => `<i>page ${String(k + 1).padStart(2, "0")}</i>`;
  const at = test => { for (const b of books) { const k = b.pages.findIndex(test); if (k >= 0) return k; } return -1; };
  const ref = test => { const k = at(test); return k >= 0 ? pageRef(k) : ""; };
  const s1 = books.flatMap(b => b.pages.map((p, k) => ({ p, k }))).find(x => x.p.kind === "questions" && !x.p.written);
  return { sheets: Object.fromEntries(C.sheets.map(s => [s.id, ref(p => p.kind === "sheet" && p.sheet === s.id)])), grid: ref(p => p.kind === "grid"),
           how: ref(p => p.kind === "mcqhow"), s1: s1 ? pageRef(s1.k) : "", gridFaces: Math.max(0, at(p => p.kind === "grid")) % 2 === 0 };
}
// A row of bubbles, a letter each, on a grey band, some filled, crossed or ticked, as in Section 1's instructions
const bdBand = (filled = "", crossed = "", ticked = "") => `<div class="bd-band"><div class="bd-bandl">${optionKeys().map(l => `<span>${l}</span>`).join("")}</div><div class="bd-bandb">${optionKeys().map(l =>
  `<span><i class="bd-o${filled.includes(l) ? " on" : ""}${crossed.includes(l) ? " x" : ""}">${crossed.includes(l) ? "<i></i><i></i>" : ""}</i>${ticked.includes(l) ? "<b>✓\uFE01</b>" : ""}</span>`).join("")}</div></div>`;   // (a cross: two strokes)
// Section 1's instructions (the answer booklet's second page), with the course's sample question
function bdMcqHow(c) {
  const s = C.profile.sample, keys = optionKeys(), qs = "The questions for Section 1";
  return `<h3>SECTION 1 — ${plural(c.mcq, "mark")}</h3>
    <p>${c.two || bdFormat().answerBooks ? `${qs} are contained in the question paper.` : `${qs} are on ${c.s1} onwards.`}</p>
    <p>Read these and record your answers on the answer grid on ${c.grid}${c.gridFaces ? " opposite" : ""}.</p>
    <p>Use <b>blue</b> or <b>black</b> ink. Do NOT use gel pens or pencil.</p>
    <div class="bd-mlist"><p><span>1. </span>The answer to each question is <b>either</b> ${keys.slice(0, -1).join(", ")} or ${keys.at(-1)}. Decide what your answer is, then fill in the appropriate bubble (see sample question below).</p>
      <p><span>2. </span>There is <b>only one correct</b> answer to each question.</p>
      <p><span>3. </span>Any rough work must be written in the ${bdFormat().extra.toLowerCase()} at the end of this booklet.</p></div>
    <p><b>Sample question</b></p><p>${esc(s.q)}</p>
    <table class="bd-mopts">${s.options.map((o, k) => `<tr><td>${keys[k]}</td><td>${esc(o)}</td></tr>`).join("")}</table>
    <p>The correct answer is <b>${s.answer}</b> — ${esc(s.options[keys.indexOf(s.answer)].replace(/\.$/, ""))}. The answer <b>${s.answer}</b> bubble has been clearly filled in (see below).</p>
    ${bdBand(s.answer)}
    <p><b>Changing an answer</b></p>
    <p>If you decide to change your answer, cancel your first answer by putting a cross through it (see below) and fill in the answer you want. The answer below has been changed to <b>${s.changed}</b>.</p>
    ${bdBand(s.changed, s.answer)}
    <p>If you then decide to change back to an answer you have already scored out, put a tick (✓\uFE01) to the <b>right</b> of the answer you want, as shown below:</p>
    <div class="bd-bands">${bdBand("", s.answer + s.changed, s.answer)}<span>or</span>${bdBand("", s.answer, s.answer)}</div>`;
}
// A supplementary sheet's page as printed (its picture of the page, the paper's footer left out), its printed heading
// covered by the paper's own (its questions' numbers in this paper), set the way the page turns (a turned page's
// heading runs up its side)
// (over the printed heading, no wider than it or its words. One on a turned page runs up its side, Graphic Communication's;
// a worksheet's stays upright over a turned drawing: its box tells)
const bdSuppHead = ({ head: [x0, y0, x1, y1], turn }, words) => {
  const turned = (turn === 90 || turn === 270) && y1 - y0 > x1 - x0;
  return `<div class="bd-supphead${turned ? ` bd-turn${turn}` : ""}" style="left:${x0 * 100}%;top:${y0 * 100}%;${turned ? `height:${(y1 - y0) * 100}%` : `min-width:${(x1 - x0) * 100}%`}"><b>${esc(words)}</b></div>`;
};
function bdSuppPage({ pg, label, alt, more = [] }) {
  return `<div class="bd-supp"><img class="bd-sheetimg" src="${pg.src}" alt="${esc(alt)}" loading="lazy">${pg.head ? bdSuppHead(pg, label) : ""}${more.map(m => bdSuppHead(m, m.label)).join("")}</div>`;
}
// The acknowledgements of copyright of a booklet's questions, as the papers print them on their last page: a row for
// each question and what of it a credit names, "Question 3 (b)" (the parts as the paper labels them; "Section 2
// Question 3" where each section counts from 1), its credits beside it, one a line; only the parts kept's (ui.js's
// creditsOf). Pages of them: a short list low on a blank page, as the papers set it; a long one from the top, over as
// many pages as it takes (each row's height from its length)
const BD_CREDITS = { top: 74, low: 482, bottom: 740, chars: 60, line: 13, gap: 5 };   // pt; a line's characters, about
function bdCreditRows(ids, sheets = []) {                  // (sheets: the supplementary sheets and worksheets it printed, {s, name})
  const nums = bdNumbers(), rows = [];
  for (const id of ids) {
    const by = new Map(), sec = bdNumbering() === "sections" && sectioned() ? `${bdSecName(bdSecOf(id))} ` : "";
    for (const c of creditsOf(C.q[id])) {
      const parts = (c.parts || []).filter(p => bdKeeps(id, p));
      if (c.parts?.length && !parts.length) continue;
      const ref = creditRef({ ...c, parts }, l => bdShown(id, l));
      by.set(ref, [...(by.get(ref) || []), c.text]);
    }
    for (const [ref, texts] of by) rows.push({ ref: `${sec}Question ${nums[id]}${ref ? ` ${ref}` : ""}`, texts });
  }
  for (const { s, name } of sheets) {                      // (a sheet's own, by its name in this paper)
    const by = new Map();
    for (const c of s.credits || []) by.set(c.what || "", [...(by.get(c.what || "") || []), c.text]);
    for (const [what, texts] of by) rows.push({ ref: `${name}${what ? ` ${what}` : ""}`, texts });
  }
  return rows;
}
function bdCreditPages(ids, sheets = []) {
  const B = BD_CREDITS, pages = [];
  let page = null, y = 0;
  for (const r of bdCreditRows(ids, sheets)) {
    const h = sum(r.texts, t => Math.ceil(t.length / B.chars) * B.line) + B.gap;
    if (!page || y + h > B.bottom) { page = { rows: [] }; pages.push(page); y = B.top + B.line + B.gap; }
    page.rows.push(r);
    y += h;
  }
  if (pages.length === 1 && y - B.top <= B.bottom - B.low) pages[0].low = true;
  return pages;
}
const BD_MARKER_ROWS = 20;                                 // (the marker's grid's empty rows, as the SQA's answer booklets)
function bdOwnPage(pg) {
  const nums = bdNumbers(), { mcq } = paperItems();
  switch (pg.kind) {
    case "cover": return cvCover(pg);
    case "graph": return `<div class="bd-extra bd-backhead">${esc(bdBackHead(pg))}</div>${bdGraphPaper()}`;
    case "additional": case "answers": return `<div class="bd-extra bd-backhead">${esc(bdBackHead(pg))}</div>`;
    case "sheet": return `<img class="bd-sheetimg" src="${pg.src}" alt="${esc(pg.alt)}" loading="lazy">`;
    case "supp": return bdSuppPage(pg);
    case "mcqhow": return `<div class="bd-mcqhow">${bdMcqHow({ mcq: bdMarksOf(mcq), two: bdTwo(), ...bdWhere(BD.pagesNow || []) })}</div>`;
    case "grid": return `<div class="bd-grid"><h3>SECTION 1 — Answer grid</h3><div class="bd-gridh">${optionKeys().map(l => `<b>${l}</b>`).join("")}</div>
      <div class="bd-grows">${pg.ids.map((id, i) => `<div class="bd-grow${i % 2 ? "" : " alt"}"><span>${nums[id]}</span>${optionKeys().map(() => `<i class="bd-o"></i>`).join("")}</div>`).join("")}</div></div>`;
    case "blank": return `<div class="bd-blank"><b>[BLANK PAGE]</b><b>DO NOT WRITE ON THIS PAGE</b></div>`;
    case "credits": return `${pg.low ? `<div class="bd-blank bd-cblank"><b>[BLANK PAGE]</b><b>DO NOT WRITE ON THIS PAGE</b></div>` : ""}<div class="bd-credits${pg.low ? " low" : ""}">
      <b>${CREDITS_HEAD}</b><table>${pg.rows.map(r => `<tr><td>${esc(r.ref)}</td><td>${r.texts.map(esc).join("<br>")}</td></tr>`).join("")}</table></div>`;
    case "turnfor": return `<div class="bd-blank"><b>[Turn over for ${pg.next}</b><b>DO NOT WRITE ON THIS PAGE</b></div>`;
    case "extra": return `<div class="bd-extra${bdFormat().answerBooks ? " bd-abextra" : ""}">${bdFormat().extra}</div>`;
    case "marker": return `<table class="bd-marker"><tr><th colspan="2">For marker’s use</th></tr><tr><th>Question</th><th>Marks</th></tr>${"<tr><td></td><td></td></tr>".repeat(BD_MARKER_ROWS)}</table>`;
  }
  return "";
}
// The questions modified from the originals (yours copied from the bank's), as the paper numbers them (with their
// section where each section counts from 1): "Section 1 Q3 and Q5, and Section 2 Q2, have been modified from the
// Qualifications Scotland originals." at the end of each booklet holding any and of the marking instructions, with the
// wording, in place of the line under each question elsewhere on the site (ui.js)
function bdAdaptedLine(ids) {
  const nums = bdNumbers(), by = new Map();
  for (const id of new Set(ids)) {
    if (!isAdapted(C.q[id])) continue;
    const sec = bdNumbering() === "sections" && sectioned() ? bdSecName(bdSecOf(id)) : "";
    by.set(sec, [...(by.get(sec) || []), nums[id]]);
  }
  const n = [...by.values()].flat().length;
  if (!n) return "";
  const and = l => l.length > 1 ? `${l.slice(0, -1).join(", ")} and ${l.at(-1)}` : l[0];
  const groups = [...by].map(([sec, l]) => `${sec ? `${sec} ` : ""}${and(l.sort((a, b) => a - b).map(k => `Q${k}`))}`);
  return `${groups.length > 1 ? `${groups.slice(0, -1).join(", ")}, and ${groups.at(-1)},` : groups[0]} ${n === 1 ? "has" : "have"} been modified from the Qualifications Scotland original${n === 1 ? "" : "s"}.`;
}
const bdEndnote = changed => html(`<div class="bd-notice bd-endnote">${changed ? `<p>${esc(changed)}</p>` : ""}<p>${esc(bdFormat().notice)}</p></div>`);
// A page as printed: its blocks (or its own content), the number at its foot, [Turn over on a right-hand page that
// goes on; in an answer booklet the corner marks, the grey edge on the outer side and, where answers are written, the
// MARKS column with its margin (a separate answer booklet's: the QUESTION NUMBER column at the left, each part's
// space ruled off under its number, and the margin); a written question paper's MARKS over its marks (Mathematics'); a
// cover opens the cover editor (on hover it lights up with a pencil)
const BD_END = { gap: 34, near: 8, h: 13.5, foot: 17.5 };   // (the end mark, pt: its gap under the last question, the nearest it comes, its line, its reach past the page's foot)
const BD_AB = { x0: 59.8, x1: 564.3, num: 63, head: 76.6 };   // (an answer booklet's spaces: from its margin's left rule
                                                              // to the right one's, the numbers in the margin, the first
                                                              // under its heading; the SQA's AH Mathematics booklets, pt)
function bdPage(pg, k, last, book, later = null) {          // (later: its question blocks' drawings left to the caller, [block's box, block])
  const a4 = document.createElement("div"), g = pg.g, answers = book?.def.answers, n = k + 1;
  a4.className = `bd-page${answers ? " bd-ab" : ""}`;
  a4.dataset.kind = pg.kind;
  Object.assign(a4.dataset, { x: g.x, right: g.right, bottom: g.bottom });
  const tall = g.lift != null;                             // (opened for a printed page taller than it: bdTall; what is
  if (tall) a4.style.cssText = `--lift:${g.lift}px;--down:${g.down}px`;   //  printed over its text moves up with it)
  let foot = g.bottom;                                    // (where the page's content ends, for its [Turn over)
  if (pg.kind === "questions") {
    for (const b of pg.blocks) {
      const wrap = document.createElement("div"), wide = b.head === "section" || b.head === "end";
      const el = later && !b.el && b.draw ? null : bdBlockEl(b), drawn = el || b.draw;
      wrap.className = `bd-block${drawn ? "" : " bd-space"}${!drawn && !b.h ? " bd-zero" : ""}${b.given ? " bd-givenblock" : ""}${pg.spaces ? ` bd-abspace${b.y > g.top + 0.5 ? " bd-abrule" : ""}` : ""}`;
      if (b.item) wrap.dataset.item = b.item;
      if (b.part) wrap.dataset.part = b.part;
      if (b.first) wrap.dataset.first = "";
      Object.assign(wrap.style, pg.spaces ? { left: `${BD_AB.x0}px`, top: `${b.y}px`, width: `${BD_AB.x1 - BD_AB.x0}px`, height: `${b.h}px` }
        : { left: `${wide ? 0 : g.x}px`, top: `${b.y}px`, width: `${wide ? PAGE.w : (answers ? 532 : 540) - g.x}px`, height: `${b.h}px` });
      if (el) wrap.appendChild(el);
      else if (drawn) later.push([wrap, b]);
      else if (b.style && !pg.spaces) wrap.insertAdjacentHTML("beforeend", bdSpaceInk(b.style, b.h, b.dx));   // (ruled, boxed)
      if (b.style) wrap.dataset.dx = b.dx || 0;
      if (pg.spaces) wrap.insertAdjacentHTML("beforeend", `<b class="bd-abnum" style="top:${Math.max(6, BD_AB.head - b.y)}px">${esc(b.num)}</b>`);
      a4.appendChild(wrap);
    }
    if (pg.brk != null) a4.appendChild(html(`<div class="bd-brkmark" style="top:${pg.brk + 6}px"><span>Page break</span></div>`));
    if (pg.over) a4.appendChild(html(`<div class="bd-overmark" title="Something on this page runs past its foot">Runs past the page</div>`));
    const lastB = pg.blocks[pg.blocks.length - 1];
    foot = lastB ? lastB.y + lastB.h : g.top;
  } else {
    a4.innerHTML = bdOwnPage(pg);
    if (pg.kind === "additional") a4.appendChild(bdAdditional(pg));
  }
  if (answers) {
    if (!tall) a4.insertAdjacentHTML("beforeend", `${pg.kind === "supp" ? "" : `<i class="bd-crop tl"></i><i class="bd-crop tr"></i>`}<i class="bd-crop bl"></i><i class="bd-crop br"></i>`);   // (a page opened past them: none. A worksheet prints its own top two, its foot cut with the barcode)
    if (pg.kind !== "cover" && BD.L.edges) a4.insertAdjacentHTML("beforeend", `<i class="bd-edge ${n % 2 ? "left" : "right"}"></i>`);   // (as printed, unless left out: Layout's Grey edges)
    const back = ["extra", "graph", "additional", "answers"].includes(pg.kind);
    if (bdFormat().answerBooks && (pg.spaces || back))
      a4.insertAdjacentHTML("beforeend", `<div class="bd-abcol"><span>${pg.spaces ? "QUESTION NUMBER" : "ENTER NUMBER OF QUESTION"}</span></div><div class="bd-margin bd-abmargin"><span>DO NOT WRITE IN THIS MARGIN</span></div>`);
    else if ((pg.kind === "questions" && pg.written) || back) a4.insertAdjacentHTML("beforeend", `<div class="bd-margin"><b>MARKS</b><span>DO NOT WRITE IN THIS MARGIN</span></div>`);
  } else if (pg.kind === "questions" && pg.written) a4.insertAdjacentHTML("beforeend", `<b class="bd-markshead">MARKS</b>`);
  if (pg.kind === "cover") {
    Object.assign(a4, { tabIndex: 0, title: "Edit the covers" });
    a4.setAttribute("role", "button");
    a4.insertAdjacentHTML("beforeend", `<span class="bd-coveredit" aria-hidden="true">${icon("edit")}</span>`);
  }
  if (pg.kind !== "cover" && pg.kind !== "sheet") a4.appendChild(html(`<div class="bd-pnum">page ${String(n).padStart(2, "0")}</div>`));   // (a supplementary sheet's: its booklet's own)
  if (last && pg.kind !== "cover") a4.appendChild(bdEndnote(bdAdaptedLine(book.pages.flatMap(p => p.blocks || []).map(b => b.item).filter(Boolean))));   // (the booklet's end says it too)
  const ends = pg.kind === "questions" && pg.blocks.some(b => b.head === "end");
  if (!last && n % 2 && !ends && !pg.spaces && (pg.kind === "questions" || pg.kind === "grid")) {
    const room = g.bottom - foot, mine = pg.blocks?.findLast(b => b.item)?.item, after = book?.pages[k + 1]?.blocks?.find(b => b.item)?.item;
    const next = pg.kind === "questions" && room > 260 && after !== mine;   // (a question going on overleaf: only turned over)
    const top = pg.kind === "grid" ? 790 : Math.min(g.bottom + 4, foot + 16);
    a4.appendChild(html(`<div class="bd-turn" style="top:${top}px;right:${PAGE.w - g.right}px">[Turn over${next ? " for next question" : ""}</div>`));
  }
  return a4;
}

// ---------- the marking instructions: a question's rows as kept, numbered and labelled as in the paper ----------
function bdScheme(id, { header = true, rows = null, num = true, ms = null } = {}) {   // (ms: rows drawn from part of their frame;
  const q = { ...C.q[id], ms: { ...bdMsFrames(id), ...ms } };                //  rows: those drawn, a principle among them)
  addMaths(q.maths);
  return renderScheme(q, { fill: true, num: num ? `${bdNumbers()[id]}.` : "", header, labels: bdLabels(id), keep: rows ? k => rows.includes(k) : k => bdRowKept(id, k) });
}
const bdRowKept = (id, k) => k === "q" || bdKeeps(id, k);    // (a question's rows kept: its parts')
// a question's scheme frames, a label or the number printed in a row left out on the first row kept under it (carrySlots)
function bdMsFrames(id) {
  const ms = C.q[id].ms, all = CORE.scheme.schemeRows(C.q[id]);
  return BD.keep.has(id) ? carrySlots(ms, all, k => bdRowKept(id, k), keptParts(C.byId[id], BD.keep.get(id))) : ms;
}
function bdSchemeRows(id) {                                // its rows in order, each with its frame and height (to split it between pages)
  const ms = bdMsFrames(id);
  return CORE.scheme.schemeRows(C.q[id], k => bdRowKept(id, k)).map(k => bdMsRow(id, k, ms[k]));
}
// The marking principles the paper's questions take (a social subject's: rulesOf), as their papers print them: for each
// set its questions use (a course revision's), in the paper's order, its general principles (their printed heading
// their own), then the types its questions take, in the set's printed order, each once: [rule]
function bdRules() {
  const sets = new Map();
  for (const id of paperItems().all) {
    const R = rulesOf(C.q[id]);
    if (!R) continue;
    const s = sets.get(R.set.id) || sets.set(R.set.id, { R, used: new Set() }).get(R.set.id);
    for (const r of R.types) s.used.add(r.key);
  }
  return [...sets.values()].flatMap(({ R, used }) => [...(R.general ? [R.general] : []),
    ...R.set.types.map(t => ({ key: `principle:${t.key}`, piece: t, style: t.ms_style ?? R.set.ms_style })).filter(r => used.has(r.key))]);
}
// a rule's frame (or the part of it a page holds) as a block: its height drawn
const bdRuleRow = (r, frame = r.piece, cut = false) => ({ frame, cut, h: parseFloat(ruleEl(r, frame)?.style.height || 0) });
// a scheme printed across pages turned (Higher History's: its rows' source pages wider than an upright one): its pages
// in the marking instructions turned too (bdSchemePages)
const bdWide = id => CORE.scheme.schemeRows(C.q[id]).some(k => (C.q[id].ms[k].source?.[0]?.rect?.[2] || 0) > PAGE.w + 1);
const bdMsRow = (id, k, frame, cut = false) => ({ k, frame, cut, h: parseFloat(bdScheme(id, { header: false, rows: [k], ...cut && { ms: { [k]: frame } } })?.style.height || 0) });
const BD_MCH = 22.2, BD_MCR = 23.1;                         // Section 1's answers table: its header and its rows, pt (the SQA's)
function bdMcTable(ids) {                                  // the multiple choice answers in one table, as the marking instructions give them
  const el = document.createElement("div");
  el.className = "bd-mstable";
  el.innerHTML = `<table><tr><th>Question</th><th>Answer</th><th>Mark</th></tr>${ids.map(id => `<tr><td>${bdNumbers()[id]}.</td><td>${esc(C.byId[id].ticks ? tickAnswer(C.q[id], C.byId[id].answer) : C.byId[id].answer || "–")}</td><td>${C.byId[id].marks}</td></tr>`).join("")}</table>`;
  return el;
}
// The marking instructions as the SQA prints them (measured from the 2025 National 5 instructions): a cover; "Marking
// instructions for each question" and Section 1's answers in a table (its header repeated on each page it is carried
// to); then Section 2, each question starting a page under the table's header (repeated over a question carried to
// the next page), split between pages between rows, and a row taller than a page where its paper's page broke
// (bdCutsOf). A heading is never left at a page's foot: it goes on with what follows it.
const BD_MSX = { head: 42.6, mcq: 43.9, scheme: 40.2 }, BD_MSTOP = 42.6, BD_MSBOTTOM = PAGE.h - 60;   // where they sit, pt
const BD_MSG = { top: BD_MSTOP, bottom: BD_MSBOTTOM };     // (a page's text, as a booklet page's g: one opened for a tall row, bdTall)
const BD_MSGL = { top: BD_MSTOP, bottom: PAGE.w - 60, land: true };   // (a page turned: its foot as an upright one's)
function bdSchemePages() {
  const { groups } = paperItems(), F = bdFormat(), pages = [{ cover: true, items: [] }];
  let page = null, y = 0;
  const newPage = (land = false) => { page = { items: [], g: land ? BD_MSGL : BD_MSG, land }; pages.push(page); y = BD_MSTOP; };
  const turn = land => {                                   // (a page turned for a scheme printed across one, or back: a new
    if (!!page.land === land) return;                      //  page, or this one where it holds only headings)
    if (page.items.some(it => !it.head)) newPage(land); else Object.assign(page, { land, g: land ? BD_MSGL : BD_MSG });
  };
  const tallen = need => {                                 // (this page opened for a printed page taller than it: its
    page.g = bdTall(BD_MSG, need);                         //  headings moved up with its top)
    for (const it of page.items) it.y -= page.g.lift;
    y -= page.g.lift;
  };
  const put = (el, h, x, item = null, first = false, gap = 10, here = false) => {   // (here: placed already, room or not)
    if (!page || (!here && y + h > page.g.bottom && y > BD_MSTOP)) newPage(!!page?.land);
    page.items.push({ el, x, y, h, item, first, gap });
    y += h + gap;
  };
  const onward = () => {                                   // the next page, with the headings this one would end with (none
    const heads = page.items.splice(page.items.findLastIndex(it => !it.head) + 1);   //  moved off a page of headings only)
    if (!page.items.length) { page.items = heads; return false; }
    newPage(!!page.land);
    for (const it of heads) { page.items.push({ ...it, y }); y += it.h + it.gap; }
    return true;
  };
  const heading = (text, gap) => { put(html(`<div class="bd-mshead">${esc(text)}</div>`).firstChild, 14, BD_MSX.head, null, false, gap); page.items.at(-1).head = true; };
  // the principles of the paper's types of question once, first, as the papers print them before the questions' (each
  // at its printed place across the page; one taller than a page cut where its paper's page broke)
  const rules = bdRules();
  if (rules.length) {
    newPage();
    if (rules[0].key !== "principle:general") heading(`General marking principles for ${C.name}`, 14);   // (the general ones print their own)
    for (const rule of rules) {
      const rows = [bdRuleRow(rule)], x = rule.piece.source?.[0]?.at?.[0] ?? 0;
      while (rows.length) {
        const r = rows[0];
        if (y + r.h > page.g.bottom + 0.5) {
          const cut = bdCutsOf(r.frame, {}, rule.style).filter(c => y + c <= page.g.bottom).at(-1);
          if (cut != null) { rows.splice(0, 1, ...bdCutAt(r.frame, cut).map(f => bdRuleRow(rule, f, true))); continue; }
          if (y > BD_MSTOP + 0.5) { newPage(); continue; }
        }
        const el = ruleEl(rule, r.frame);
        put(el, bdShrunk({ el, h: r.h }, page.g.bottom - y).h, x, null, false, 10, true);
        rows.shift();
      }
    }
  }
  newPage();                                               // (the questions' on a page of their own)
  heading("Marking instructions for each question", 14);
  groups.forEach((g, gi) => {
    const units = [];                                      // (the section's parts so far: History's, each under its heading)
    const mc = g.ids.filter(id => C.byId[id].type === "mcq"), written = g.ids.filter(id => !mc.includes(id));   // (a section may hold both: old Higher Mathematics')
    if (mc.length) {
      turn(false);
      heading(bdSecName(g), 13);
      for (let k = 0; k < mc.length;) {
        const n = Math.min(mc.length - k, Math.floor((page.g.bottom - y - BD_MCH) / BD_MCR));
        if (n < 1) { if (!onward()) newPage(); continue; }
        put(bdMcTable(mc.slice(k, k + n)), BD_MCH + n * BD_MCR, BD_MSX.mcq);
        k += n;
      }
    }
    written.forEach((id, qi) => {
      const q = C.q[id], rows = bdSchemeRows(id), u = C.byId[id].unit;
      turn(bdWide(id));
      const head = rows.length ? parseFloat(bdScheme(id, { rows: [rows[0].k] })?.style.height || 0) - rows[0].h : 0;   // (its header row as drawn)
      // a part's heading over the first of its questions where the course prints them (History's PART A — …: the
      // maintainer's bug list, 2026-10-29), its parts lettered in the paper's order
      if (!units.includes(u)) units.push(u);
      const part = F.msPart && u && u !== C.byId[written[qi - 1]]?.unit ? F.msPart(units.indexOf(u), C.tax.units[u] || u) : null;
      const sec = qi === 0 && !mc.length && sectioned() ? (F.msSection ? F.msSection(g) : bdSecName(g)) : "";   // (none where the papers name none)
      const heads = (sec ? 14 + 12 : 0) + (part ? 14 + 12 : 0);
      // where the last ended when the whole of it fits there (the maintainer, 2026-10-27), its rows joining the question's
      // above as one table (as Computing Science's print), else on a new page under its section's heading and its header
      const later = qi > 0 || gi > 0 || mc.length > 0, after = page.items.at(-1), follows = later && !!after?.item && !heads;
      const tall = sum(rows, r => r.h), whole = follows ? tall - after.gap : heads + head + tall;
      if (later && (y + whole > page.g.bottom || BD.msbreaks.has(id))) newPage(!!page.land);   // (New page, as a question's marking asks)
      if (sec) heading(sec, 12);
      if (part) heading(part, 12);
      let first = true, joined = follows && page.items.at(-1) === after;
      if (joined) { y -= after.gap; after.gap = 0; }
      while (rows.length) {
        let n = 0, h = joined ? 0 : head;                   // (the header over the rows on this page, but joined)
        while (n < rows.length && (n === 0 || y + h + rows[n].h <= page.g.bottom)) { h += rows[n].h; n++; }
        if (y + h > page.g.bottom) {                        // (not even its first row fits)
          const r = rows[0], alone = !page.items.some(it => !it.head);   // (alone: only headings over it, as on a page of its own:
          const cuts = r.h > BD_MSBOTTOM - BD_MSTOP - head || alone ? bdCutsOf(r.frame, q, q.ms_style) : [];   //  a part's heading takes room a whole page has not)
          let cut = cuts.filter(c => y + head + c <= page.g.bottom).at(-1);
          if (cut == null && y > BD_MSTOP + 0.5 && onward()) continue;   // (the next page, unless this one holds only headings)
          if (cut == null && page.g === BD_MSG) { tallen((cuts.length ? head + bdMsRow(id, r.k, bdCutAt(r.frame, cuts[0])[0], true).h : h) - (page.g.bottom - y)); continue; }   // (else this
          cut ??= cuts[0];                                  //  page opened for it; not even then its first page: cut there)
          if (cut != null) { rows.splice(0, 1, ...bdCutAt(r.frame, cut).map(f => bdMsRow(id, r.k, f, true))); continue; }
        }
        const shown = rows.slice(0, n), el = bdScheme(id, { header: !joined, rows: shown.map(r => r.k), num: first, ms: Object.fromEntries(shown.filter(r => r.cut).map(r => [r.k, r.frame])) });
        if (el) put(el, bdShrunk({ el, h: parseFloat(el.style.height) }, page.g.bottom - y).h, BD_MSX.scheme, id, first, 10, true);   // (drawn smaller where even an opened page is too short)
        first = joined = false;
        rows.splice(0, n);
      }
    });
  });
  if (page.g.down) newPage();                               // (the last page's notice over its number: not on a page opened down)
  const last = pages.length - 1;
  return pages.map((pg, k) => {
    const a4 = document.createElement("div");
    a4.className = `bd-page bd-mspage${pg.land ? " bd-land" : ""}`;
    if (pg.g) a4.dataset.bottom = pg.g.bottom;
    if (pg.cover) a4.innerHTML = `<div class="bd-mscover"><i class="bd-msrule"></i><div class="cv-badge" data-lv="${C.levelId}">${C.letter}</div><div class="bd-msmast">${esc(CV.words.mast)}</div>
        <div class="bd-mslines">${F.msCover({ title: BD.title, course: C.name }).map(l => `<b>${esc(l)}</b>`).join("")}</div><div class="bd-msnote">${F.msNote.map(p => `<p>${esc(p)}</p>`).join("")}</div></div>`;
    for (const it of pg.items) {
      const wrap = document.createElement("div");
      wrap.className = "bd-msblock";
      if (it.item) wrap.dataset.item = it.item;
      if (it.first) wrap.dataset.first = "";
      Object.assign(wrap.style, { left: `${it.x}px`, top: `${it.y}px` });
      wrap.appendChild(it.el);
      a4.appendChild(wrap);
    }
    if (pg.items.some(it => it.y + it.h > pg.g.bottom + 0.5)) {   // (what runs past the foot: builder.js bdDocOver)
      a4.dataset.over = "";
      a4.appendChild(html(`<div class="bd-overmark" title="Something on this page runs past its foot">Runs past the page</div>`));
    }
    if (!pg.cover) a4.appendChild(html(`<div class="bd-pnum">page ${String(k + 1).padStart(2, "0")}</div>`));
    if (k === last && !pg.cover) a4.appendChild(bdEndnote(bdAdaptedLine(paperItems().all)));   // (the cover has the wording too)
    return a4;
  });
}
