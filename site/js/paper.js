// The paper in hand, the builder's: its questions (state.basket) and the rest of it (BD), added from any page (Add on
// Browse, a question's page, My library), with its covers' words (CV); each course's saved papers and its paper in hand,
// kept in this browser; a paper's file, its import, a paper opened, renamed, copied or started afresh (My library's and
// the builder's). Also what drawing any question needs of a paper's own rules: its lines about pages that only a built
// paper has (noMoreLines), and its answer spaces: their sizes, rulings and slices (bdSpaceInk, bdSlices: the editor's
// and Practice's too). The builder's page, its pages as printed, the covers' editor and the PDFs load when the builder
// is first opened (build.js: booklet.js, builder.js, cover.js, pdf.js).

// A new paper is a test: the exam's pages (covers, the answer grid and its instructions, blank pages to a booklet's
// fold, grey edges, extra answer pages) and the sheets off, so it opens on its first question;
// Exam pages in Layout turns the exam's on at once
const BD_LAYOUT = { time: null, booklets: true, space: true, numbering: "sections", cover: false, sheets: {}, extra: 0, back: true, pad: false, edges: false, relabel: true, source: false,
                    grid: false, gridHow: false };   // (Section 1's answer grid and its instructions page)
// A course answered on lined paper (course.json answer_booklet): its papers give no part a space, so a paper has none
const bdLined = () => C.profile?.answer_booklet === "lined";
const BD = {
  title: "Untitled paper",
  z: 1,                                // the pages' size at rest, px per pt (bdFit)
  view: store.get("bdview") === "spread" ? "spread" : "column",
  layOpen: false,                      // the layout column, where it opens on demand
  sideOpen: false,                     // the contents, as a panel over the pages on a narrow screen
  sel: null,                           // the question picked (in the contents or on the pages)
  hov: null, hovTimer: 0,              // the question under the pointer
  sp: null, spTimer: 0,                // the answer space under the pointer (or tapped): "id|part"
  inview: null,                        // the question being looked at on the pages
  later: null, drawGen: 0,             // the questions' blocks still to draw (the builder's pages, or Practice's paper), and the pages' drawing they are of (bdDrawLater)
  eager: false,                        // every block drawn as the pages are made (a check: builder.test.mjs)
  book: "1",                           // the booklet in view
  breaks: new Set(),                   // questions that start a new page
  pbreaks: new Set(),                  // "id|part": a new page after the part
  msbreaks: new Set(),                 // questions whose marking starts a new page of the scheme
  hist: { back: [], ahead: [], sig: null, snap: null, course: null },   // Ctrl+Z: the paper as it was, step by step (bdStep)
  space: new Map(),                    // "id|part" → answer space set by hand, pt
  backAt: new Map(),                   // "id|n" → the page the question's n-th line about graph paper names, as laid out (bdRepaged)
  keep: new Map(),                     // id → the leaf parts kept (none: the whole question)
  given: new Map(),                    // "id|part" → the stated result of a part left out, as edited
  scheme: false,                       // the marking instructions showing in place of the pages
  answers: false,                      // the answer booklets showing in place of the papers (a course answered in them)
  books: [], pagesNow: [],             // each booklet's page count and its pages, as last drawn (for Export, the covers' page references)
  docs: null, printing: null,          // the Print window: the documents as drawn for it (bdDocs), those ticked,
  pdfFiles: "each", pdfJob: null,      // and its PDFs: a file for each document or one, the PDFs being made
  savedSig: null, savedAt: 0,          // the paper as last saved or opened (null: never saved; "": changes not saved, kept from
                                       // an earlier visit), and when
  current: null, loadedAt: null,       // the saved paper being built (none: a new one), and when it was saved
  practice: null,                      // while Practice's set is laid out (bdAs): {space(id, label, frame, h, piece), skip, drew(el, frame, id)}
  L: { ...BD_LAYOUT },
};
const BD_LINE = 21;                                        // a line of answer space, pt
const BD_SNAP = BD_LINE / 2;                              // a dragged space changes by half lines
const BD_RULING = { first: 24.87, pitch: 27.37, edge: 19.3, max: 690 };   // the SQA's ruled lines (their right margin), a page's space
const BD_GRID = { first: 20, pitch: 59.53, cols: 11, rowH: 39.44, pad: 20 };   // the SQA's 2026 character-box writing grid default
// a new ruling's left and right across a piece, as the SQA's papers rule theirs: from its text's left
function bdRuleX(piece) {
  const texts = (piece.objects || []).filter(o => o.t === "text");
  return { x0: texts.length ? Math.min(...texts.map(o => o.x || 0)) : 0, x1: round2((piece.w || 420) - BD_RULING.edge) };
}
// An answer space's lines, and the heights it takes, in the builder and the editor alike: a ruled one's (st: its style,
// {first, pitch}: its first line `first` down, as much room under its last) by whole lines, any other by half lines
const spaceLines = (h, st) => st?.k === "grid" ? (h + 0.5 >= st.first + st.rowH ? Math.floor((h + 0.5 - st.first - st.rowH) / st.pitch) + 1 : 0)
  : st?.k === "lines" ? (h - 1 >= st.first ? Math.floor((h - 1 - st.first) / st.pitch) + 1 : 0) : Math.round(h / BD_LINE * 2) / 2;
const spaceWords = (h, st) => { const n = spaceLines(h, st), u = st?.k === "grid" ? "row" : "line"; return h ? `${n} ${u}${n === 1 ? "" : "s"}` : "No space"; };
const spaceRuled = (n, st) => n < 1 ? 0 : st?.k === "grid" ? round2(st.first + (n - 1) * st.pitch + st.rowH + BD_GRID.pad) : round2(2 * st.first + (n - 1) * st.pitch);
const spaceSnap = (h, st) => st?.k === "grid" ? spaceRuled(Math.max(0, Math.round((h - st.first - st.rowH - BD_GRID.pad) / st.pitch) + 1), st)
  : st?.k === "lines" ? spaceRuled(Math.round((h - 2 * st.first) / st.pitch) + 1, st) : round2(Math.max(0, Math.round(h / BD_SNAP) * BD_SNAP));
const spaceStep = (h, st, d) => st?.k === "lines" || st?.k === "grid" ? spaceRuled(Math.max(0, spaceLines(h, st) + d), st) : spaceSnap(h + d * BD_LINE, st);   // (a line or row more or less)
// a space's ink as the paper prints it, h tall: its lines every pitch from the first, its box, or its character grid
// (dx: the frame's x origin in the block)
function bdSpaceInk(style, h, dx = 0) {
  if (!style || style.k === "blank" || !h) return "";
  const x0 = style.x0 + dx, x1 = style.x1 + dx, b = h - style.pad;
  if (style.k === "box") return b - style.top > 4 ? rulesSvg(`M${x0 + 0.25} ${style.top + 0.25}H${x1 - 0.25}V${b - 0.25}H${x0 + 0.25}Z`, 0.5, "bd-ink") : "";
  if (style.k === "grid") {
    const cw = (x1 - x0) / style.cols, paths = [];
    for (let y = style.first; y + style.rowH <= h + 0.5; y += style.pitch) {
      paths.push(`M${x0 + 0.25} ${y + 0.25}H${x1 - 0.25}V${y + style.rowH - 0.25}H${x0 + 0.25}Z`);
      for (let c = 1; c < style.cols; c++) paths.push(`M${x0 + c * cw} ${y + 0.25}V${y + style.rowH - 0.25}`);
    }
    return paths.length ? rulesSvg(paths, 0.5, "bd-ink") : "";
  }
  const lines = [];
  for (let y = style.first; y <= h - 1; y += style.pitch) lines.push(`M${x0} ${y + 0.25}H${x1}`);
  return lines.length ? rulesSvg(lines, 0.5, "bd-ink") : "";
}
// the spaces inside a piece, top down (the builder's booklets and the editor's spaces)
const bdInner = piece => (piece?.spaces || []).slice().sort((a, b) => a.y - b.y);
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
// too little for a line: a part with such a space has its answer in the question itself
const bdNoRoom = ({ h, style }) => style?.k === "grid" ? h + 0.5 < style.first + style.rowH : style?.k === "lines" ? h - 1 < style.first : h < BD_LINE;
// a ruled space of one printed line stays shown wherever a question is drawn; tall outliers cap to one line's room
const bdAlwaysSpace = sp => sp?.style?.k === "lines" && spaceLines(sp.h, sp.style) === 1;
const bdAlwaysH = sp => sp.style.first > 0 ? Math.min(sp.h, sp.style.first + BD_RULING.first) : sp.h;
// A question answered by one of its alternatives, the space under the last its only one ("Attempt either A or B. Write
// your answer in the space below": Biology's): the space all of theirs, drawn after whichever is kept last (the label
// of the part holding it), else null
function bdSharedSpace(id) {
  const q = C.q[id], alts = q?.alternatives, spaced = (q?.parts || []).filter(p => p.space);
  if (!alts || alts.length < 2 || spaced.length !== 1) return null;
  const [p] = spaced, top = p.label.split(".")[0], last = q.parts.filter(x => x.label === top || x.label.startsWith(`${top}.`)).at(-1);
  return top === alts.at(-1) && last === p ? p.label : null;
}
// What follows a piece as printed (last: the last piece drawn): [its part's label ("q": a question of one part), the
// label of its space (null: none; the alternatives' shared one only after the last)], or null: no part's own (a stem)
function bdSpaceAfter(id, key, last) {
  const whole = last && !bdLeaves(id).length;
  if ((C.byId[id].parts || []).find(p => p.label === key)?.marks == null && !whole) return null;
  const label = whole ? "q" : key, shared = bdSharedSpace(id);
  return [label, shared && last ? shared : label === shared ? null : label];
}
// A part's space in Practice in a course answered on lined paper: 3 ruled lines a mark, a page at most (piece: the one
// it follows); null for an essay (a question marked by criteria, or a part of more than 12 marks)
function bdLinedSpace(q, label, piece) {
  const marks = label === "q" ? q.marks : bdPart(q.id, label)?.marks, { first, pitch, max } = BD_RULING;
  if (!marks || marks > 12 || q.criteria) return null;
  const style = { k: "lines", first, pitch, ...bdRuleX(piece) };
  return { h: spaceRuled(Math.min(3 * marks, Math.floor((max - 2 * first) / pitch) + 1), style), style };
}
// A space in Practice: a multiple-choice question's blank, for working, about a 3-mark Physics part's; else ruled for
// the part in a lined course (piece: the one it follows), else the exam's
const bdPracticeSpace = (q, label, piece) => {
  if (q.type === "mcq") return { h: 12 * BD_LINE, style: null };
  const exam = bdExamSpace(q.id, label);
  if (exam.style?.k === "grid") return exam;
  return piece && bdLined() ? bdLinedSpace(q, label, piece) : exam;
};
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

// ---------- the covers' words and layout, kept with the paper (cover.js draws them and edits them) ----------
const CV_WORDS = { mast: "", date: "", time: "" };       // (the line beside the level is the school's: a prelim, a class test)
const CV = {
  words: { ...CV_WORDS },               // the covers' words, the same on both (the title is the paper's name, BD.title)
  names: {},                            // a booklet's name where it is not the format's
  off: {},                              // the parts left out, "<booklet>|<part>" (and "answers|official")
  fieldOrder: null,                     // every detail in its order, on or off (null: the format's, then the rest of CV_FIELDS)
  fieldOn: null,                        // the details on the cover (null: the format's)
  own: [],                              // the details of the teacher's own naming, {key, label}
  partOrder: {},                        // a cover's paragraphs in their order (none: the format's), with the teacher's own
  texts: {},                            // the teacher's own paragraphs, key ("text-…") -> its words
  edits: {},                            // a paragraph's words where they are not the format's, "<booklet>|<part>" -> HTML (bold, italic, line breaks)
  labels: {},                           // a detail's label where it is not CV_FIELDS'
  widths: {},                           // a detail's box's least width (pt) where it is not CV_FIELDS' (or a custom one's CV_CUSTOM_W)
  open: false,                          // the editor open
  adding: false,                        // its field of the teacher's own being named
  tab: null,                            // the list's tab
  book: null,                           // the cover shown where they show one at a time (a phone: cvSize)
  editing: null,                        // the list's row whose words are being changed: "fields:<detail>" or "<booklet>:<part>"
};
const CV_KEPT = ["words", "names", "off", "fieldOrder", "fieldOn", "own", "partOrder", "texts", "edits", "labels", "widths"];
const cvSaved = () => JSON.parse(JSON.stringify(Object.fromEntries(CV_KEPT.map(k => [k, CV[k]]))));   // (kept with a paper)
function cvLoad(saved = {}) {
  Object.assign(CV, { words: { ...CV_WORDS, ...saved.words }, names: { ...saved.names }, off: { ...saved.off }, fieldOrder: saved.fieldOrder || null,
                      fieldOn: saved.fieldOn || null, own: saved.own || [], partOrder: { ...saved.partOrder }, texts: { ...saved.texts },
                      edits: { ...saved.edits }, labels: { ...saved.labels }, widths: { ...saved.widths }, open: false, editing: null });
}
// A cover as kept, from a file or a link (anyone's: nothing in it may run): its parts' keys plain, its words text, a
// changed paragraph's HTML cleaned as the editor cleans it (bold, italic, line breaks), read inert (DOMParser)
function cvFromFile(raw) {
  const KEY = /^[\w|:.@+-]{1,80}$/, o = isObj(raw) ? raw : {};   // (BK_KEY, and a part's "id|label" or a source's "source:A")
  const map = (v, val) => Object.fromEntries(Object.entries(isObj(v) ? v : {})
    .filter(([k]) => KEY.test(k)).map(([k, x]) => [k, val(x)]).filter(([, x]) => x != null));
  const text = x => typeof x === "string" ? x.slice(0, 2000) : null, list = v => Array.isArray(v) ? v.filter(k => typeof k === "string" && KEY.test(k)) : null;
  return { words: map(o.words, text), names: map(o.names, text), off: map(o.off, x => x === true || null), fieldOrder: list(o.fieldOrder), fieldOn: list(o.fieldOn),
           own: listOf(o.own).filter(f => KEY.test(f?.key ?? "") && typeof f.label === "string").map(f => ({ key: f.key, label: f.label.slice(0, 200) })),
           partOrder: map(o.partOrder, list), texts: map(o.texts, text), labels: map(o.labels, text), widths: map(o.widths, x => Number.isFinite(x) ? x : null),
           edits: map(o.edits, x => typeof x === "string" ? cvClean(new DOMParser().parseFromString(x, "text/html").body) : null) };
}
function cvClean(node) {                                   // (changed words as HTML: bold, italic and line breaks kept, nothing else)
  let out = "";
  for (const n of node.childNodes) {
    if (n.nodeType === Node.TEXT_NODE) { out += esc(n.textContent); continue; }
    if (n.nodeType !== Node.ELEMENT_NODE) continue;
    const inner = cvClean(n), st = n.style || {};
    if (n.tagName === "BR") out += "<br>";
    else if (n.tagName === "B" || n.tagName === "STRONG" || st.fontWeight === "bold" || +st.fontWeight >= 600) out += inner && `<b>${inner}</b>`;
    else if (n.tagName === "I" || n.tagName === "EM" || st.fontStyle === "italic") out += inner && `<i>${inner}</i>`;
    else if (n.tagName === "DIV" || n.tagName === "P") out += (out && !out.endsWith("<br>") ? "<br>" : "") + inner;
    else out += inner;
  }
  return out.replace(/(<br>)+$/, "");
}

// ---------- the paper's questions, from anywhere (Add on Browse, a question's page) ----------
// A question goes in with the parts the page shows: Browse's left out by its filters or off the current course, a
// question's page's off the course, those brought back with Show kept (elsewhere: all of it)
function bdKeepShown(id) {
  const e = C.byId[id], keep = withRevealed(id, state.page === "browse" ? browseKeep(e) : state.page === "question" ? partsShown(e, null, filterOnCourse()) : null);
  if (keep) BD.keep.set(id, bdLeaves(id).map(p => p.label).filter(l => keep.includes(l))); else BD.keep.delete(id);
}
// A paper's fields that name its questions, each by how: an id, a question's part ("id|label"), or a pair led by either
const BD_ID_FIELDS = { basket: "id", breaks: "id", msbreaks: "id", pbreaks: "key", keep: "id pair", given: "key pair", space: "key pair" };
const bdIdIn = (how, v) => { const k = how.endsWith("pair") ? v[0] : v; return how.startsWith("key") ? k.slice(0, k.indexOf("|")) : k; };
const bdFields = make => Object.fromEntries(Object.entries(BD_ID_FIELDS).map(([f, how]) => [f, make(f, how)]));
const bdOnly = (snap, yes) => bdFields((f, how) => (snap[f] || []).filter(v => yes(bdIdIn(how, v))));   // (its questions that pass, with their settings)
// A paper without some of its questions and their settings, and what puts them back in it as it is by then
function bdWithout(snap, ids) {
  const gone = bdFields((f, how) => (snap[f] || []).map((v, i) => [i, v]).filter(([, v]) => ids.includes(bdIdIn(how, v))));
  const back = now => ({ ...now, ...bdFields((f, how) => {
    const list = [...now[f] || []];
    for (const [i, v] of gone[f]) if (!now.basket.includes(bdIdIn(how, v))) list.splice(i, 0, v);
    return list;
  }) });
  return [{ ...snap, ...bdOnly(snap, id => !ids.includes(id)) }, back];
}
function bdPut(sn) {                                       // (a paper's questions and their settings into the paper in hand)
  state.basket = sn.basket;
  Object.assign(BD, { keep: new Map(sn.keep), given: new Map(sn.given), space: new Map(sn.space), breaks: new Set(sn.breaks), pbreaks: new Set(sn.pbreaks), msbreaks: new Set(sn.msbreaks) });
  setActiveNav();
}
function bdTakeOut(ids) {                                  // -> undo: puts them back, unless another paper is in hand by then (each has its own BD.hist)
  const { hist } = BD, [left, back] = bdWithout(bdSnap(), ids);
  bdPut(left);
  for (const f of ["sel", "hov"]) if (ids.includes(BD[f])) BD[f] = null;
  return () => { if (BD.hist === hist) bdPut(back(bdSnap())); };
}
const bdAddedPart = id => BD.keep.has(id) ? `, ${bdMarks(id)} of ${plural(C.byId[id].marks, "mark")}` : "";
function toggleBasket(id) {                               // (kept soon after: bdKeepSoon)
  if (state.basket.includes(id)) {
    const back = bdTakeOut([id]);
    bdBasketShown(id);
    return toast(`Removed ${shortLabel(C.byId[id])} from the paper`, () => { back(); bdBasketShown(id); if (state.page === "build") redraw(); });
  }
  state.basket = [...state.basket, id];
  bdKeepShown(id);
  bdBasketShown(id);
  pulseCount();
  toast(`Added ${shortLabel(C.byId[id])} to the paper${bdAddedPart(id)}`, () => toggleBasket(id));
}
function bdBasketShown(id) {                               // (its Add buttons and the counts as the paper now is)
  const has = state.basket.includes(id), word = has ? "In paper" : "Add to paper";
  for (const b of $$(`[data-add="${id}"]`)) {
    b.setAttribute("aria-pressed", String(has));
    b.title = word;
    b.innerHTML = `${icon(has ? "check" : "plus")}<span class="lbl">${word}</span>`;
  }
  setActiveNav();
  bdAddingRefresh();
  bdKeepSoon();
}
function addToPaper(ids) {                                 // (several: those not in it yet, after the others)
  const add = ids.filter(id => !state.basket.includes(id));
  add.forEach(bdKeepShown);
  state.basket.push(...add); setActiveNav(); bdAddingRefresh(); pulseCount(); bdKeepSoon();
  toast(`Added ${plural(add.length, "question")} to the paper`);
}

// ---------- the paper's questions: their sections, the parts kept and their marks ----------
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
const severalSections = () => paperItems().groups.length > 1;   // (a paper of one prints no section's number: only its total)
const bdLeaves = id => leafParts(C.byId[id]);
const bdKept = new WeakMap();                              // (a keep list -> what it draws, keptParts: its lead-ins and what its marks cover)
const bdKeeps = (id, label) => { const k = BD.keep.get(id); if (!k) return true; if (!bdKept.has(k)) bdKept.set(k, new Set(keptParts(C.byId[id], k))); return bdKept.get(k).has(label); };
const bdMarks = id => keptMarks(C.byId[id], BD.keep.get(id));
const bdMarksOf = ids => sum(ids, bdMarks);

// ---------- each course's papers: a new course's paper put aside (its papers and the one being built), its own back;
// the first time in a visit, as this browser kept them (bdKeepNow), else an empty paper ----------
let bdPapers = null;                                       // the saved papers, {id, title, at, snap}
const bdShelves = {};
let bdShelfOf = null;
onCourse(() => {
  if (bdShelfOf) {
    if (bdKeepTimer) bdKeepNow();                          // (the last change kept before the paper is put aside)
    bdShelves[bdShelfOf] = { papers: bdPapers, snap: bdSnap(), current: BD.current, loadedAt: BD.loadedAt, savedSig: BD.savedSig, savedAt: BD.savedAt };
  }
  const shelf = bdShelves[C.id], kept = BK.papers.get(C.id);
  bdShelfOf = C.id;
  bdPapers = shelf?.papers || kept?.papers || null;
  if (shelf) { bdLoad(shelf.snap, shelf.current, shelf.loadedAt); Object.assign(BD, { savedSig: shelf.savedSig, savedAt: shelf.savedAt }); }
  else if (kept?.hand) bdLoad(kept.hand.snap, kept.hand.current, kept.hand.at, kept.hand.changed);
  else bdLoad(bdBlank(), null, null);
  bdKeptSig = bdSig();
});

// ---------- kept in this browser: each course's saved papers and its paper in hand, one record a course in bank.js's
// database ("papers", read when the site starts), written soon after a change to the paper in hand, at once when the
// saved papers change, when the page is hidden, and as it is left (bkLeave); the paper in hand kept with whether it has
// changes not saved ----------
let bdKeptSig = null, bdKeepTimer = 0;                    // (the paper in hand as last kept; a write to come)
function bdKeepNow(leaving = false) {
  clearTimeout(bdKeepTimer); bdKeepTimer = 0;
  bdKeptSig = bdSig();
  const rec = { course: bdShelfOf, papers: bdPaperList(), hand: { snap: bdSnap(), current: BD.current, at: BD.loadedAt, changed: !!BD.current && bdDirty() } };
  BK.papers.set(rec.course, rec);
  return leaving ? bkLeave("papers", rec.course, rec) : bkWrite("papers", s => s.put(rec), { key: rec.course });
}
// Another tab kept a course's papers (bank.js, read again): its saved papers here are the stored ones; the paper in
// hand stays this tab's own
function bdPapersHeard(course, rec) {
  const list = course === bdShelfOf ? bdPaperList() : bdShelves[course]?.papers;
  if (list) list.splice(0, list.length, ...(rec?.papers || []));
  if (rec) BK.papers.set(course, course === bdShelfOf ? { ...rec, papers: list, hand: BK.papers.get(course)?.hand ?? null } : rec);
}
function bdKeepSoon() { if (bdShelfOf && !bdKeepTimer && bdSig() !== bdKeptSig) bdKeepTimer = setTimeout(bdKeepNow, 500); }   // (after a change)
onRender(bdKeepSoon);
document.addEventListener("visibilitychange", () => { if (document.hidden && bdShelfOf && (bdKeepTimer || bdSig() !== bdKeptSig)) bdKeepNow(); });
addEventListener("pagehide", () => { if (bdShelfOf && (bdKeepTimer || bdSig() !== bdKeptSig || BK.writing.has(`papers ${bdShelfOf}`))) bdKeepNow(true); });   // (before visibilitychange)
unsavedChecks.push(() => state.page === "build" && state.basket.length && bdDirty());   // (the builder left, reloaded or closed with a paper of questions not saved: the browser asks)
const bdBlank = () => ({ title: "Untitled paper", basket: [], keep: [], given: [], space: [], breaks: [], pbreaks: [], msbreaks: [], L: { ...BD_LAYOUT } });

// ---------- adding questions: Browse, with a bar at its top back to the paper ----------
const bdAddingSum = () => `${plural(paperItems().all.length, "question")}, ${plural(bdMarksOf(paperItems().all), "mark")}`;
const bdAddingBar = () => state.adding ? `<div class="b-adding">${icon("build")}<span>Adding to <b>${esc(BD.title)}</b> · <span class="b-adding-n">${bdAddingSum()}</span></span>${btn("Back to the paper", "left", { sm: true, kind: "primary", attrs: 'data-go="build"' })}</div>` : "";
function bdAddingRefresh() { const n = $(".b-adding-n"); if (n) n.textContent = bdAddingSum(); }
onRoute(to => { if (!["browse", "question"].includes(to.page)) state.adding = false; });

// ---------- keeping the paper: saved when you choose (the builder's Save, Ctrl+S), opened, renamed, copied, a new one ----------
const bdSig = () => JSON.stringify([state.basket, [...BD.keep], [...BD.given], [...BD.space], [...BD.breaks], [...BD.pbreaks], [...BD.msbreaks], BD.L, BD.title, cvSaved()]);
const bdSnap = () => ({ title: BD.title, basket: [...state.basket], keep: [...BD.keep], given: [...BD.given], space: [...BD.space], breaks: [...BD.breaks], pbreaks: [...BD.pbreaks], msbreaks: [...BD.msbreaks], L: structuredClone(BD.L), cover: cvSaved() });
const bdPaperList = () => bdPapers ||= [];
const bdSnapMarks = sn => { const keep = new Map(sn.keep); return sum(sn.basket, id => C.byId[id] ? keptMarks(C.byId[id], keep.get(id)) : 0); };
const bdDirty = () => bdSig() !== BD.savedSig;            // (changes not saved)
// A paper's name, changed in a window (the paper's name menu, or a saved paper's ⋯ in My library): with Covers off or no
// questions yet, its only way
const bdRename = (p = null) => askName("Rename the paper", "The paper's name", p ? p.title : BD.title, 200, name => bdRenameTo(p, name));
function bdRenameTo(p, raw) {
  const title = raw.trim().slice(0, 200) || "Untitled paper", clean = p && p.id === BD.current && !bdDirty();
  if (!p || p.id === BD.current) BD.title = title;
  if (p) { p.title = title; p.snap.title = title; if (clean) BD.savedSig = bdSig(); }   // (a saved paper: renamed as saved)
  bdKeepNow();
  redraw();
}
function bdSaveNow() {                                     // (into the saved papers: this one's entry, or a new one)
  const list = bdPaperList();
  let p = list.find(x => x.id === BD.current);
  if (!p) { p = { id: `paper-${Date.now()}` }; list.push(p); BD.current = p.id; }
  Object.assign(p, { title: BD.title, at: Date.now(), snap: bdSnap() });
  BD.savedSig = bdSig();
  BD.savedAt = p.at;
  bdKeepNow();
  bkKeep();                                                // (the browser asked to keep this site's storage)
}
function bdCopyOf(snap, title) {                           // a paper's copy, kept with the saved papers -> its title
  const t = `${title} (copy)`;
  bdPaperList().push({ id: `paper-${Date.now()}`, title: t, at: Date.now(), snap: { ...snap, title: t } });
  bdKeepNow();
  return t;
}
function bdAskToSave(then) {                               // (changes not saved: save them first, or leave them) -> whether it asks
  if (!bdDirty() || !state.basket.length && BD.savedSig == null) { then(); return false; }
  dialog("Save the changes first?", `<p>“${esc(BD.title)}” has unsaved changes.</p>`, [["Cancel", "", null], ["Don't save", "", then], ["Save", "primary", () => { bdSaveNow(); then(); }]]);
  return true;
}
// A paper into the builder: one of the saved papers (current, its id) as saved unless kept with changes not saved,
// any other (new, shared) not saved yet; a question no longer on the site left out, and settings of one not in it
function bdLoad(sn, current, at, changed = false) {
  Object.assign(BD, { title: sn.title,
                      hist: { back: [], ahead: [], sig: null, snap: null, course: null }, L: { ...BD_LAYOUT, ...structuredClone(sn.L), ...bdLined() ? { space: false } : {} }, current, loadedAt: at, sel: null, hov: null, sp: null });
  bdPut(bdOnly(sn, id => C.byId[id] && sn.basket.includes(id)));
  cvLoad(sn.cover);
  Object.assign(BD, { savedSig: !current ? null : changed ? "" : bdSig(), savedAt: at });
}
function bdOpenPaper(id) {
  const p = bdPaperList().find(x => x.id === id);
  if (p) bdAskToSave(() => { bdLoad(p.snap, p.id, p.at); if (state.page === "build") redraw(); else go("build"); window.scrollTo(0, 0); toast(`Opened “${p.title}”`); });
}
function bdNewPaper() {                                    // (this one put aside: kept in the saved papers if saved, or back with Undo)
  bdAskToSave(() => {
    const before = { snap: bdSnap(), current: BD.current, at: BD.loadedAt, saved: BD.savedSig, savedAt: BD.savedAt };
    bdLoad({ ...bdBlank(), L: { ...BD.L } }, null, null);
    if (state.page === "build") redraw(); else go("build");
    toast("Started a new paper", () => { bdLoad(before.snap, before.current, before.at); Object.assign(BD, { savedSig: before.saved, savedAt: before.savedAt }); redraw(); });
  });
}
function bdSwapQuestion(from, to) {                        // a question replaced by your copy of it: its parts, space and breaks kept
  if (!state.basket.includes(from)) return;
  bdPut(bdRenamed(bdSnap(), id => id === from ? to : id));
  for (const f of ["sel", "hov", "inview"]) if (BD[f] === from) BD[f] = to;
  bdKeepSoon();
}
const BD_TIMES = [5, 1440];                                 // (the least and most minutes a paper can be given)
// A paper as kept, from a link or a file (anyone's): the layout's own settings only, each of its kind and
// in its range (from base where missing), ids and part labels of the format's kind, stated results text, the cover
// cleaned (cvFromFile) -> the paper, or null
function bdCleanLayout(raw, base = BD_LAYOUT) {
  const L = isObj(raw) ? raw : {}, bool = k => typeof L[k] === "boolean" ? L[k] : base[k];
  return { time: Number.isFinite(L.time) ? clamp(Math.round(L.time), ...BD_TIMES) : L.time === null ? null : base.time, booklets: bool("booklets"), space: bool("space"),
           numbering: ["sections", "throughout"].includes(L.numbering) ? L.numbering : base.numbering, cover: bool("cover"),
           sheets: Object.fromEntries(Object.entries(isObj(L.sheets) ? L.sheets : base.sheets).filter(([k, v]) => BK_KEY.test(k) && typeof v === "boolean")),
           extra: Number.isInteger(L.extra) ? clamp(L.extra, 0, 6) : base.extra, back: bool("back"), pad: bool("pad"), edges: bool("edges"), relabel: bool("relabel"), source: bool("source"),
           grid: bool("grid"), gridHow: bool("gridHow") };
}
function bdCleanSnap(raw, base = BD_LAYOUT) {
  if (!isObj(raw)) return null;
  const basket = [...new Set(listOf(raw.basket).filter(id => typeof id === "string" && BK_KEY.test(id)))];
  const key = k => { if (typeof k !== "string") return false; const [id, part, ...more] = k.split("|"); return !more.length && basket.includes(id) && BK_KEY.test(part ?? ""); };
  const pairs = (v, ok) => listOf(v).filter(p => Array.isArray(p) && p.length === 2 && ok(...p));
  return { title: typeof raw.title === "string" && raw.title.trim() ? raw.title.trim().slice(0, 200) : "Untitled paper", basket,
           keep: pairs(raw.keep, (id, ls) => basket.includes(id) && Array.isArray(ls) && ls.length > 0 && ls.every(l => typeof l === "string" && BK_KEY.test(l))),
           given: pairs(raw.given, (k, v) => key(k) && typeof v === "string").map(([k, v]) => [k, v.slice(0, 2000)]),
           space: pairs(raw.space, (k, v) => key(k) && Number.isFinite(v)).map(([k, v]) => [k, clamp(v, 0, 4 * PAGE.h)]),
           breaks: listOf(raw.breaks).filter(id => basket.includes(id)), pbreaks: listOf(raw.pbreaks).filter(key), msbreaks: listOf(raw.msbreaks).filter(id => basket.includes(id)),
           L: bdCleanLayout(raw.L, base), cover: cvFromFile(raw.cover) };
}

// ---------- paper files: a paper as kept (bdSnap) with the questions of your own it holds, to share or keep; My library's
// Import puts one in its course's saved papers (docs/format.md, "What the browser keeps: the bank format": a paper file) ----------
const bdFileOf = (snap, course = C.id) => ({ format: 1, kind: "paper", course, paper: snap,
                                            questions: snap.basket.filter(id => BK.recs.has(id)).map(id => BK.recs.get(id).q), assets: {} });
const bdDownloadPaper = (title, snap) => bkDownload(`${title}.paper.json`, bdFileOf(snap));
function bdRenamed(snap, own) {                            // (a paper's questions under other ids, everywhere it names them)
  const key = k => { const i = k.indexOf("|"); return `${own(k.slice(0, i))}${k.slice(i)}`; }, one = { id: own, key };
  return { ...snap, ...bdFields((f, how) => {
    const [kind, pair] = how.split(" ");
    return (snap[f] || []).map(v => pair ? [one[kind](v[0]), v[1]] : one[kind](v));
  }) };
}
// a paper file's paper into its course's saved papers, with the questions of your own it holds (data.known: ids already
// renamed, a backup's) -> {title, course, id, refused (its questions left out), same (one here already as it is)} or null
// (not a paper of a course here)
async function bdImportPaper(data) {
  const course = SITE.courses.find(c => c.id === data?.course), raw = bdCleanSnap(data?.paper);
  if (!course || !raw) return null;
  const { map, refused } = await bkTake(Array.isArray(data.questions) ? data.questions : [], course.id), own = id => map.get(id) ?? data.known?.get(id) ?? id;
  const snap = bdRenamed(raw, own), here = course.id === bdShelfOf;
  const rec = here ? null : BK.papers.get(course.id) || { course: course.id, papers: bdShelves[course.id]?.papers || [], hand: null };
  const list = here ? bdPaperList() : rec.papers, same = list.find(p => JSON.stringify(p.snap) === JSON.stringify(snap));
  if (same) return { title: snap.title, course, id: same.id, refused, same: true };
  const entry = { id: `paper-${Date.now()}${list.length}`, title: snap.title, at: Date.now(), snap };
  if (here) { list.push(entry); await bdKeepNow(); }
  else {                                                   // (another course's: into its record, read when it is next shown)
    if (bdShelves[course.id] && !bdShelves[course.id].papers) bdShelves[course.id].papers = rec.papers;
    rec.papers.push(entry);
    BK.papers.set(course.id, rec);
    await bkWrite("papers", st => st.put(rec), { key: course.id });
  }
  return { title: snap.title, course, id: entry.id, refused };
}

// ---------- a question's lines about pages of its paper (booklet.js: what a built paper does with them) ----------
const BD_NUM = "(?:(?:twenty|thirty|forty|fifty)[\\s-]+)?[\\w-]+";   // (a page's number in figures or words, "thirty-four" perhaps over two lines)
const BD_PAGE_NO = `\\bpage\\s+(${BD_NUM})`;
const BD_MORE_LINE = new RegExp(`\\(?\\s*additional\\s+graph\\b(?:\\s+paper)?[^.()]{0,70}?${BD_PAGE_NO}\\s*\\.?\\s*\\)?\\.?`, "gi");
const BD_OWN_LINE = new RegExp(`(?:square-ruled|graph)\\s+paper\\s+on\\s+${BD_PAGE_NO}`, "gi");
const BD_ANSWERS_LINE = new RegExp(`\\bspace\\s+below\\s+and\\s+on\\s+pages?\\s+(${BD_NUM})(?:\\s+and\\s+(${BD_NUM}))?`, "gid");
const bdAnd = l => l.length > 1 ? `${l.slice(0, -1).join(", ")} and ${l.at(-1)}` : `${l[0]}`;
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
function bdPutWords(p, from, to, words) {                  // (other words in their place, in the run they start in)
  bdCutWords(p, from, to);
  let at = 0;
  for (const r of p.runs) {
    const n = (r.lb || r.br ? " " : r.s || "").length;
    if (r.s != null && from <= at + n) { r.s = `${r.s.slice(0, from - at)}${words}${r.s.slice(from - at)}`; return; }
    at += n;
  }
  p.runs.push({ s: words });
}

// ---------- the numbers a question's words call questions by, as its paper numbered them: "answer question 11", "Diagram
// Q4B", "Questions 5 and 6 refer to…" (a set and a built paper number them otherwise) ----------
const QN_GAP = "[\\s\\ufe00-\\ufe0f]*", QN_DASH = "[-\\u2010-\\u2015\\u2212]", QN_PART = "(?:\\s*\\([a-z]+\\))";
const QN_JOIN = `${QN_GAP}(?:,|\\band\\b|\\bor\\b|\\bto\\b|${QN_DASH})${QN_GAP}`;
const QN_WORDS = new RegExp(`\\b(question)(s?)(\\s+)(\\d+${QN_PART}*(?:${QN_JOIN}\\d+${QN_PART}*)*)(?!\\d|\\s+marks?\\b)`, "gi");   // (not "in question 3 marks for…")
const QN_FIGURE = /\bQ\s?(\d+)(?=[A-Z]?\b)(?!\s*=|\s+(?:19|20)\d\d)/g;
const QN_NAMES = /\b(?:diagram|image|map|table|graph|figure|worksheet)s?\b/i;
const QN_LEADS = /(?:\b(?:in|from|for|of|to|that|attempt|either|or|and|answer|answering)\s+)$/i;   // (what comes before another question's number: not "create question 3 for the app")
// A para's changes, last first, by to(n), the number here of the paper's question n (null: not here): [{from, to, s}],
// and those left as printed, to be checked: ["question 5"]
function qnChanges(words, own, to) {
  const out = [], left = [];
  for (const m of words.matchAll(QN_FIGURE)) {
    const at = m.index + m[0].length - m[1].length;
    if (+m[1] === own && (QN_NAMES.test(words.slice(0, m.index)) || /^\s*\(/.test(words.slice(m.index + m[0].length)))) out.push({ from: at, to: at + m[1].length, s: String(to(own)) });
  }
  for (const m of words.matchAll(QN_WORDS)) {
    const [whole, word, plural, gap] = m, start = m.index + word.length + plural.length + gap.length;
    let list = m[4];
    if (!plural && !/\d\s*\(/.test(list)) list = /^\d+/.exec(list)[0];   // ("question 2, 3 marks": one question)
    const ns = [...list.matchAll(/\d+/g)].map(d => ({ n: +d[0], at: start + d.index, len: d[0].length }));
    const put = to => ns.forEach((d, k) => out.push({ from: d.at, to: d.at + d.len, s: String(to[k]) })), parts = /\(/.test(list);
    if (parts || ns.length === 1) {
      const here = ns.map(d => to(d.n));
      if (here.every(n => n != null) && (ns.every(d => d.n === own) || QN_LEADS.test(words.slice(0, m.index)) || parts && !words.slice(0, m.index).trim())) put(here);
      else left.push(`${word}${plural} ${list}`.toLowerCase());
      continue;
    }
    const span = new RegExp(`\\bto\\b|${QN_DASH}`, "i"), all = [];
    ns.forEach((d, k) => {                                 // (a range's between its ends)
      const ranged = k && span.test(words.slice(ns[k - 1].at + ns[k - 1].len, d.at));
      for (let n = ranged ? all.at(-1) + 1 : d.n; n <= d.n && all.length < 60; n++) all.push(n);
    });
    const here = all.map(to).filter(n => n != null).sort((a, b) => a - b), run = here.at(-1) - here[0] === here.length - 1;
    if (!here.length) { left.push(`${word}${plural} ${list}`.toLowerCase()); continue; }
    if (here.length === all.length && ns.length === all.length) { put(here); continue; }
    if (here.length === all.length && run && ns.length === 2) { put([here[0], here.at(-1)]); continue; }
    const dash = span.exec(list), s = here.length > 2 && run && dash ? `${here[0]}${/to/i.test(dash) ? " to " : dash[0]}${here.at(-1)}` : bdAnd(here);
    out.push({ from: start, to: start + list.length, s });
    if (here.length > 1) continue;
    out.push({ from: m.index + word.length, to: m.index + word.length + plural.length, s: "" });
    const verb = /^\s+(?:refer|relate)\b/i.exec(words.slice(start + list.length));   // ("Question 3 refers to")
    if (verb) out.push({ from: start + list.length + verb[0].length, to: start + list.length + verb[0].length, s: "s" });
  }
  return { changes: out.sort((a, b) => b.from - a.from), left };
}
const qnParas = piece => objectsIn(piece.objects).filter(o => o.t === "text").flatMap(o => o.paras || []);
// the questions of a set or paper by their papers' numbers (nums: {id: its number here}) -> a question's `to`, or null
// for one of yours made new, whose words are about no paper
function qnBy(nums) {
  const key = (s, q = s.q) => `${s.paper}|${s.section || ""}|${q}`, at = new Map(Object.entries(nums).map(([id, n]) => [key(C.byId[id].source), n]));
  return id => { const e = C.byId[id]; return e.local && !e.from ? null : n => n === e.source.q ? nums[id] : at.get(key(e.source, n)) ?? null; };
}
function qnRenumbered(piece, own, to) {
  if (!to || !qnParas(piece).some(p => qnChanges(bdParaWords(p), own, to).changes.length)) return piece;
  const out = structuredClone(piece);
  for (const p of qnParas(out)) for (const c of qnChanges(bdParaWords(p), own, to).changes) bdPutWords(p, c.from, c.to, c.s);
  return out;
}
// a marking scheme's frames so numbered, without its paper's choice of questions, which a built paper or a set doesn't
// give ("Optional question — candidates select one from questions 2, 3, 4, 5, 6")
const QN_CHOICE = /\b(optional question)(s?\s*[-\u2010-\u2015]\s*candidates select (?:one|two) from questions [\d,\s]*\d)/i;
function qnScheme(ms, own, to) {
  if (!to) return ms;
  return Object.fromEntries(Object.entries(ms || {}).map(([k, frame]) => {
    if (qnParas(frame).some(p => QN_CHOICE.test(bdParaWords(p)))) {
      frame = structuredClone(frame);
      for (const p of qnParas(frame)) { const m = QN_CHOICE.exec(bdParaWords(p)); if (m) bdCutWords(p, m.index + m[1].length, m.index + m[0].length); }
    }
    return [k, qnRenumbered(frame, own, to)];
  }));
}
const qnLeft = (q, own, to) => Object.values(q.pieces || {}).flatMap(piece => qnParas(piece)).flatMap(p => qnChanges(bdParaWords(p), own, to || (() => null)).left);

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
