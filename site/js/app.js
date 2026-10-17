// The website: a bank of past-paper questions, drawn as printed, to browse, practise and build papers from. One page
// (build.py) holds the list of courses (SITE), the rendering core (CORE) and these scripts, in order and in one scope:
// app.js (helpers, the course and its questions, drawing questions, page parts, routing), profiles.js (what a course is
// beyond its data), sample.js (stand-ins for what the bank does not have yet), nav.js (the bar and the course picker),
// themes.js (the colour schemes), browse.js (Browse and a question's page), practice.js, booklet.js (a paper's pages as
// printed), builder.js (the paper builder), cover.js (the covers and their editor), library.js (My library). A course's
// data is fetched when it is chosen (data/<course>/course.json), its questions a paper at a time.
"use strict";
const { setMetrics } = CORE.fontmetrics;
const { addMaths } = CORE.maths;
const { renderPiece } = CORE.piece;
const { renderScheme } = CORE.scheme;

const PRINT = 4 / 3;                                       // CSS px per pt: a question at its printed size
const ZOOMS = [0.75, 0.875, 1, 1.125, 1.25, 1.5, 1.75, 2]; // of the printed size
const PAGE = { w: 595.28, h: 841.89 };                     // A4, pt
const store = {                                            // the browser's storage (quiet where there is none)
  get(key, fallback = null) { try { const v = localStorage.getItem(`qb-${key}`); return v == null ? fallback : JSON.parse(v); } catch { return fallback; } },
  set(key, value) { try { localStorage.setItem(`qb-${key}`, JSON.stringify(value)); } catch {} },
};

// ---------- helpers ----------
const $ = (sel, el = document) => el.querySelector(sel);
const $$ = (sel, el = document) => [...el.querySelectorAll(sel)];
const esc = s => String(s ?? "").replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
const html = s => { const t = document.createElement("template"); t.innerHTML = s.trim(); return t.content; };
const plural = (n, w) => `${n} ${w}${n === 1 ? "" : "s"}`;
const hashOf = s => { let h = 2166136261; for (let k = 0; k < s.length; k++) h = Math.imul(h ^ s.charCodeAt(k), 16777619); return h >>> 0; };
const label = key => key.split(".").map(k => `(${k})`).join("");   // a part's label as printed: "a.ii" -> "(a)(ii)"
const smooth = () => matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth";

const ICONS = {
  browse: '<path d="M4 5h9M4 10h6M4 15h5"/><circle cx="15.5" cy="14.5" r="4"/><path d="m18.5 17.5 3 3"/>',
  practice: '<circle cx="12" cy="12" r="8.5"/><circle cx="12" cy="12" r="4.5"/><circle cx="12" cy="12" r="1.2" fill="currentColor" stroke="none"/>',
  build: '<path d="M6 3.5h8l4 4v13H6z"/><path d="M14 3.5v4h4M9 12h6M9 16h6"/>',
  papers: '<path d="M8 3.5h8l3 3v11H8z"/><path d="M5 7v13.5h11"/>',
  mine: '<circle cx="12" cy="8.5" r="3.5"/><path d="M5 20c.8-3.6 3.6-5.5 7-5.5s6.2 1.9 7 5.5"/>',
  search: '<circle cx="11" cy="11" r="6.5"/><path d="m16 16 4.5 4.5"/>',
  plus: '<path d="M12 5v14M5 12h14"/>', minus: '<path d="M5 12h14"/>', check: '<path d="m5 12.5 4.5 4.5L19 7.5"/>', x: '<path d="M6 6l12 12M18 6 6 18"/>',
  left: '<path d="m14.5 6-6 6 6 6"/>', right: '<path d="m9.5 6 6 6-6 6"/>', down: '<path d="m6 9.5 6 6 6-6"/>', up: '<path d="m6 14.5 6-6 6 6"/>',
  palette: '<path d="M12 3.5a8.5 8.5 0 1 0 0 17c1.2 0 1.8-.8 1.8-1.7 0-.5-.2-.9-.5-1.3s-.5-.8-.5-1.3c0-1 .8-1.7 1.8-1.7h2a3.9 3.9 0 0 0 3.9-3.9c0-3.9-3.8-7.1-8.5-7.1z"/><circle cx="7.8" cy="11" r="1.1" fill="currentColor" stroke="none"/><circle cx="10.5" cy="7.3" r="1.1" fill="currentColor" stroke="none"/><circle cx="15" cy="7.6" r="1.1" fill="currentColor" stroke="none"/>',
  monitor: '<rect x="3.5" y="4.5" width="17" height="11" rx="1.5"/><path d="M9 19.5h6M12 15.5v4"/>',
  sliders: '<path d="M4 7h10M18 7h2M4 17h4M12 17h8"/><circle cx="16" cy="7" r="2"/><circle cx="10" cy="17" r="2"/>',
  zoomin: '<circle cx="11" cy="11" r="6.5"/><path d="m16 16 4.5 4.5M8.5 11h5M11 8.5v5"/>',
  zoomout: '<circle cx="11" cy="11" r="6.5"/><path d="m16 16 4.5 4.5M8.5 11h5"/>',
  eye: '<path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12z"/><circle cx="12" cy="12" r="3"/>',
  edit: '<path d="M4 20h4L19 9l-4-4L4 16z"/><path d="m13.5 6.5 4 4"/>',
  grip: '<g fill="currentColor" stroke="none"><circle cx="9" cy="6" r="1.4"/><circle cx="15" cy="6" r="1.4"/><circle cx="9" cy="12" r="1.4"/><circle cx="15" cy="12" r="1.4"/><circle cx="9" cy="18" r="1.4"/><circle cx="15" cy="18" r="1.4"/></g>',
  more: '<g fill="currentColor" stroke="none"><circle cx="6" cy="12" r="1.6"/><circle cx="12" cy="12" r="1.6"/><circle cx="18" cy="12" r="1.6"/></g>',
  download: '<path d="M12 4v11m-4.5-4.5L12 15l4.5-4.5M5 19.5h14"/>',
  upload: '<path d="M12 15V4m-4.5 4.5L12 4l4.5 4.5M5 19.5h14"/>',
  shuffle: '<path d="M4 7h3.5c4 0 5 10 9 10H20M4 17h3.5c1.6 0 2.7-1.6 3.6-3.5M14 9.5c.9-1.4 1.6-2.5 2.6-2.5H20M17.5 4.5 20 7l-2.5 2.5M17.5 14.5 20 17l-2.5 2.5"/>',
  trash: '<path d="M5 7h14M10 7V4.5h4V7M7 7l1 13h8l1-13"/>',
  grid: '<rect x="4" y="4" width="7" height="7" rx="1.5"/><rect x="13" y="4" width="7" height="7" rx="1.5"/><rect x="4" y="13" width="7" height="7" rx="1.5"/><rect x="13" y="13" width="7" height="7" rx="1.5"/>',
  list: '<path d="M9 6h11M9 12h11M9 18h11"/><circle cx="4.5" cy="6" r="1"/><circle cx="4.5" cy="12" r="1"/><circle cx="4.5" cy="18" r="1"/>',
  copy: '<rect x="8" y="8" width="11" height="11" rx="2"/><path d="M5 15V6a1 1 0 0 1 1-1h9"/>',
  wave: '<path d="M2.5 12c1.6-5 3.2-5 4.8 0s3.2 5 4.8 0 3.2-5 4.8 0 2.4 3.6 4.6 2"/>',
  star: '<path d="m12 3.6 2.6 5.3 5.8.8-4.2 4.1 1 5.8L12 16.9l-5.2 2.7 1-5.8-4.2-4.1 5.8-.8z"/>',
  starfill: '<path fill="currentColor" d="m12 3.6 2.6 5.3 5.8.8-4.2 4.1 1 5.8L12 16.9l-5.2 2.7 1-5.8-4.2-4.1 5.8-.8z"/>',
  select: '<rect x="4" y="4" width="16" height="16" rx="3.5"/><path d="m8.5 12.3 2.4 2.4 4.6-5"/>',
  table: '<rect x="3.5" y="4.5" width="17" height="15" rx="2"/><path d="M3.5 9.5h17M3.5 14.5h17M9.5 9.5v10"/>',
  library: '<path d="M5 4.5h3.5v15H5zM10.25 4.5h3.5v15h-3.5z"/><path d="m15.4 5.6 3.3-.9 3.1 14.4-3.3.9z"/>',
  settings: '<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5v.2a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1h.2a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/>',
  help: '<circle cx="12" cy="12" r="9"/><path d="M9.6 9.4a2.5 2.5 0 1 1 3.4 2.4c-.6.3-1 .8-1 1.5v.5M12 16.8v.4"/>',
  info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v6M12 7.5v.4"/>',
  book: '<path d="M4 5.5A1.5 1.5 0 0 1 5.5 4H19v14H5.5A1.5 1.5 0 0 0 4 19.5z"/><path d="M4 19.5A1.5 1.5 0 0 0 5.5 21H19"/>',
  clock: '<circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/>',
  pause: '<path d="M9 6v12M15 6v12"/>', play: '<path d="M8 5.5v13l10-6.5z"/>',
  pagebreak: '<path d="M6 3.5v5h12v-5M6 20.5v-5h12v5"/><path d="M3 12h2.5M8.5 12h2.5M13.5 12h2.5M18.5 12H21"/>',
  undo: '<path d="M9 14 4.5 9.5 9 5"/><path d="M4.5 9.5H15a5 5 0 0 1 0 10h-3.5"/>',
  page1: '<rect x="7" y="3.5" width="10" height="17" rx="1.5"/>',
  page2: '<rect x="2.5" y="5" width="9" height="14" rx="1.5"/><rect x="12.5" y="5" width="9" height="14" rx="1.5"/>',
  share: '<circle cx="17.5" cy="5.5" r="2.5"/><circle cx="6.5" cy="12" r="2.5"/><circle cx="17.5" cy="18.5" r="2.5"/><path d="m8.7 10.8 6.6-4M8.7 13.2l6.6 4"/>',
};
const icon = (name, cls = "") => `<svg class="icon ${cls}" viewBox="0 0 24 24" aria-hidden="true">${ICONS[name] || ""}</svg>`;
// a button: kind "" (other actions), "primary" (the page's main one), "ghost" (least), "danger"
const btn = (text, ic, { kind = "", attrs = "", sm = false } = {}) =>
  `<button class="btn ${kind}${sm ? " sm" : ""}" title="${esc(text)}" ${attrs}>${ic ? icon(ic) : ""}<span class="lbl">${esc(text)}</span></button>`;
const iconbtn = (ic, text, attrs = "", cls = "") => `<button class="iconbtn ${cls}" aria-label="${esc(text)}" title="${esc(text)}" ${attrs}>${icon(ic)}</button>`;

// ---------- the course: its data (fetched when it is chosen) and its profile (profiles.js) ----------
const LEVELS = [["n5", "National 5", "N5"], ["higher", "Higher", "H"], ["ah", "Advanced Higher", "AH"]];   // (the short forms wherever space is short)
// The course shown: {id, name, level, subject, levelId, letter, profile, entries (the index), byId, q (questions in
// full, as their papers load), tax (the taxonomy), search, rels, sheets, papers (each one's version), units, unit,
// series, years, marks}
let C = null;
const courseHooks = [];
const onCourse = fn => courseHooks.push(fn);             // (a page's own course-derived data, made again for a new course)
// A page's state kept for each course: the fields make() gives are the course's own, put aside when another course is
// chosen and back when it is chosen again (made the first time); the page's other fields are every course's
function perCourse(state, make) {
  const kept = {};
  let keys = null, of = null;
  onCourse(() => {
    if (of) kept[of] = Object.fromEntries(keys.map(k => [k, state[k]]));
    const own = kept[C.id] || make();
    keys ||= Object.keys(own);
    Object.assign(state, own);
    of = C.id;
  });
}
const courses = {};                                        // (each course as first loaded, its questions kept as they load)
async function loadCourse(id) {
  C = courses[id] ||= await readCourse(SITE.courses.find(c => c.id === id));
  $("#unit-colours")?.remove();
  document.head.insertAdjacentHTML("beforeend", `<style id="unit-colours">${C.units.map(u => `[data-unit="${u.id}"] { --unit: var(--u-${u.colour}); }`).join("\n")}</style>`);
  store.set("course", C.id);
  history.replaceState(history.state, "", `${location.pathname}?c=${C.id}${location.hash}`);   // (the address names the course: a link or a bookmark opens on it)
  for (const fn of courseHooks) fn();
}
async function readCourse(meta) {
  const data = await fetch(`data/${meta.id}/course.json?v=${meta.v}`).then(r => { if (!r.ok) throw new Error(`${meta.id}: ${r.status}`); return r.json(); });
  const profile = profileOf(meta.id), level = LEVELS.find(l => l[1] === meta.level) || [meta.level.toLowerCase(), meta.level, meta.level];
  const entries = data.index, years = entries.map(year);
  const course = { ...meta, levelId: level[0], letter: level[2], profile, entries, byId: Object.fromEntries(entries.map(e => [e.id, e])), q: {}, loads: new Map(),
                   tax: data.taxonomy, search: data.search, rels: data.relationships || {}, sheets: data.sheets || [], papers: data.papers,
                   years: [Math.min(...years), Math.max(...years)], marks: [Math.min(...entries.map(e => e.marks)), Math.max(...entries.map(e => e.marks))] };
  // the units in the taxonomy's order, a colour each (one with no question on the course a grey)
  let slot = 0;
  course.units = Object.entries(data.taxonomy.units).map(([uid, name]) => {
    const off = !entries.some(e => e.unit === uid && e.in_spec !== "no");
    return { id: uid, name, short: profile.units[uid] || name, off, colour: off ? "off" : slot++ % 6 + 1 };
  });
  course.unit = Object.fromEntries(course.units.map(u => [u.id, u]));
  course.series = profile.series || [...new Set(entries.map(e => e.source.paper.replace(/_\d{4}.*$/, "")))].map(p => ({ id: p, prefix: p, name: p }));
  return course;
}
const year = e => +e.source.paper.match(/\d{4}/)[0];
const seriesOf = e => C.series.find(s => e.source.paper.startsWith(`${s.prefix}_`) && year(e) >= (s.from ?? 0) && year(e) <= (s.to ?? 9999)) || C.series[0];
function shortLabel(e) {                                   // "2026 P1 Q20", "Old 2010 Q4"
  const s = seriesOf(e), sec = (e.source.section || "").replace(/^p/, "");
  return s.tag ? `${s.tag} ${year(e)} Q${e.source.q}` : `${year(e)}${sec ? ` P${sec}` : ""} Q${e.source.q}`;
}
function longLabel(e) {                                    // "2026 Paper 1 · Question 20", "Old Higher 2010 · Question 4"
  const s = seriesOf(e), sec = (e.source.section || "").replace(/^p/, "");
  return s.tag ? `${s.long || s.tag} ${year(e)} · Question ${e.source.q}` : `${year(e)}${sec ? ` Paper ${sec}` : ""} · Question ${e.source.q}`;
}
const topicName = t => C.tax.topics[t] || t;
const shortTopic = t => topicName(t).split(/[:;]/)[0];
const unitOfTopic = t => t.split(".")[0];
const topicsOfUnit = u => Object.keys(C.tax.topics).filter(t => unitOfTopic(t) === u);
const unitShort = u => C.unit[u]?.short || u;
const kindName = k => C.profile.kinds[k] || KIND_NAMES[k] || k[0].toUpperCase() + k.slice(1);
// routine or non-routine, challenging or not: labels of a marked part (a question that is one part carries its part's)
const DEMAND_NAMES = { routine: "Routine", non: "Non-routine" };
const demandOf = p => p.routine === false ? "non" : "routine";
const hardOf = p => p.challenging ? "yes" : "no";
const leafParts = q => (q.parts || []).filter(p => p.marks != null);
const markedParts = e => { const ps = leafParts(e); return ps.length ? ps : [e]; };   // (an index entry: the question if one part)
const marksOf = ids => ids.reduce((s, id) => s + C.byId[id].marks, 0);
const haystack = e => `${C.search[e.id] || ""} ${e.topics.map(topicName).join(" ")} ${shortLabel(e)}`.toLowerCase();   // (what a search looks in)
const findWords = q => q.toLowerCase().split(/\s+/).filter(Boolean);

// The practice record: each question's last try (the mark entered, or none), kept in this browser for each course;
// Practice writes it, Browse filters by it
const record = store.get("record", {});
const recOf = id => record[C.id]?.[id];
function noteTry(id, got, of) {                            // got: the mark entered, or null (tried, no mark)
  (record[C.id] ||= {})[id] = { got, of, at: Date.now() };
  store.set("record", record);
}
const recState = id => { const r = recOf(id); return !r ? "new" : r.got == null ? "unmarked" : r.got >= r.of ? "full" : "lost"; };
const recTag = id => { const r = recOf(id); return r ? `<span class="rec" data-r="${recState(id)}" title="Your last try">${r.got == null ? "Tried" : `${r.got}/${r.of}`}</span>` : ""; };

// ---------- loading: a paper's file holds its questions in full and their drawings ----------
function loadPaper(paper) {
  const course = C;
  if (!course.loads.has(paper)) course.loads.set(paper, fetch(`data/${course.id}/papers/${paper}.json?v=${course.papers[paper]}`).then(r => { if (!r.ok) throw new Error(`${paper}: ${r.status}`); return r.json(); })
    .then(({ questions, figs }) => {
      const urls = {};
      for (const [src, v] of Object.entries(figs)) urls[src] = v.startsWith("data:") ? v : URL.createObjectURL(new Blob([v], { type: "image/svg+xml" }));
      const point = o => {                              // (each drawing at its object URL)
        if (Array.isArray(o)) o.forEach(point);
        else if (o && typeof o === "object") { if (o.t === "img" && urls[o.src]) o.src = urls[o.src]; for (const k in o) if (o[k] && typeof o[k] === "object") point(o[k]); }
      };
      for (const [id, q] of Object.entries(questions)) { point(q.pieces); point(q.ms); course.q[id] = q; }
    }).catch(err => { course.loads.delete(paper); throw err; }));
  return course.loads.get(paper);
}
const need = ids => Promise.all([...new Set(ids.filter(id => C.byId[id] && !C.q[id]).map(id => C.byId[id].source.paper))].map(loadPaper));

// ---------- questions drawn by the rendering core ----------
// The paper's own marks go into the slots: the number, part labels, marks and option letters.
function fillSlots(q, piece, num, { marks = true, labels = null, own = null } = {}) {   // labels: the parts relabelled (the builder); own: a scheme row's max mark
  const partMarks = Object.fromEntries((q.parts || []).map(p => [p.label, p.marks]));
  const st = q.style || {};
  const walk = (objs, key) => objs.map(o => {
    const k = o.t === "group" && o.key ? o.key : key;
    if (o.t === "slot") {
      let run = null;
      if (o.k === "num") run = { s: `${num}.`, b: st.num?.b ?? 1 };
      else if (o.k === "label") run = { s: `(${String(labels?.[o.part] ?? o.part).split(".").pop()})`, ...(st.label?.b ? { b: 1 } : {}) };
      else if (o.k === "marks" && marks && (own ?? partMarks[o.part]) != null) run = { s: String(own ?? partMarks[o.part]), b: 1 };
      else if (o.k === "key") run = { s: o.key || k || "", ...(st.key?.b ? { b: 1 } : {}) };
      return run ? { ...o, _fill: run } : o;
    }
    const out = { ...o };
    if (o.children) out.children = walk(o.children, k);
    if (o.cells) out.cells = o.cells.map(c => ({ ...c, children: walk(c.children || [], o.rowkeys?.[c.r] || k) }));
    return out;
  });
  return { ...piece, objects: walk(piece.objects, null) };
}
function orderedPieces(q) {
  const order = ["stem", ...(q.parts || []).map(p => p.label)];
  const rank = k => { const i = order.indexOf(k); return i < 0 ? order.length : i; };
  return Object.entries(q.pieces || {}).sort((a, b) => rank(a[0]) - rank(b[0]));
}
// a question's pieces stacked (no answer space), the number edges in line: {el, w, h}
function drawQuestion(q, { num = q.source.q, gap = 9, marks = true } = {}) {
  addMaths(q.maths);
  const pieces = orderedPieces(q);
  const left = Math.min(0, ...pieces.map(([, p]) => p.x0 || 0));
  const el = document.createElement("div");
  el.className = "qdraw";
  let w = 0, h = 0;
  for (const [, piece] of pieces) {
    const p = renderPiece(fillSlots(q, piece, num, { marks }), q.style, { fill: true });
    const x0 = Math.min(0, piece.x0 || 0);
    Object.assign(p.style, { width: `${Math.ceil(piece.w - x0)}px`, height: `${Math.ceil(piece.h)}px`,
                             marginLeft: `${x0 - left}px`, marginBottom: `${gap}px` });
    el.appendChild(p);
    w = Math.max(w, piece.w - left + 8);                 // (the marks reach a little past the column)
    h += Math.ceil(piece.h) + gap;
  }
  el.style.width = `${w}px`;
  return { el, w, h };
}
// a question with its scheme's slots filled: each row's max mark, as its scheme gives it (made once a question)
const schemesFilled = new WeakMap();
function withScheme(q) {
  if (!schemesFilled.has(q)) schemesFilled.set(q, { ...q, ms: Object.fromEntries(Object.entries(q.ms || {}).map(([k, p]) =>
    [k, p.row ? { ...p, row: { ...p.row, body: fillSlots(q, p.row.body, "", { own: p.row.marks }) } } : p])) });
  return schemesFilled.get(q);
}
function drawScheme(q) {
  addMaths(q.maths);
  const el = renderScheme(withScheme(q), { fill: true });
  return el ? { el, w: parseFloat(el.style.width) } : null;
}
const answerKey = e => html(`<div class="answer-key"><span>Answer</span><b>${esc(e.answer)}</b></div>`);

// Drawn content (in pt, 1 px = 1 pt) shown at z px per pt: scaled by a transform, its margins giving it the scaled size
// in the page (w, h: its size unscaled). Never CSS zoom: WebKit (Safari, and every browser on an iPad) draws no zoomed
// text below its minimum font size, 9 px, so a question drawn small had text too large for its lines.
function scaleBox(el, z, w = el.offsetWidth, h = el.offsetHeight) {
  Object.assign(el.style, { transformOrigin: "0 0", transform: `scale(${z})`, marginRight: `${w * (z - 1)}px`, marginBottom: `${h * (z - 1)}px` });
  el._z = z;
}
// a white sheet holding drawn content at a scale: `pref` px per pt, fitted down to its container's width
function sheet({ el, w, h = null }, { pad = 22, pref = null, cls = "" } = {}) {
  const outer = document.createElement("div");
  outer.className = `sheet ${cls}`;
  const inner = document.createElement("div");
  inner.className = "sheet-inner";
  Object.assign(inner.style, { padding: `${pad}px`, width: `${w + 2 * pad}px` });
  inner.appendChild(el);
  outer.appendChild(inner);
  outer._fit = { w: w + 2 * pad, h: h == null ? null : h + 2 * pad, pref };   // (h: measured when first fitted if not known)
  return outer;
}
function fit(root = document) {
  const todo = [];                                         // (every size read, then every sheet scaled: no layout between)
  for (const s of $$(".sheet", root)) {
    const f = s._fit;
    if (!f || !s.parentElement) continue;
    const cs = getComputedStyle(s.parentElement);
    const avail = s.parentElement.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight);
    if (avail <= 0) continue;
    f.h ??= s.firstChild.offsetHeight;
    todo.push([s, Math.max(0.2, Math.min(f.pref ?? state.zoom * PRINT, avail / f.w))]);
  }
  for (const [s, z] of todo) scaleBox(s.firstChild, z, s._fit.w, s._fit.h);
}
// thumbnails drawn when they come into view (their paper loaded first), kept for the next render; a box fits its
// question to its width (the top shows), or whole (data-whole: the question scaled to fit the box)
const thumbs = new Map();
const thumbObserver = new IntersectionObserver(entries => {
  for (const en of entries) {
    if (!en.isIntersecting) continue;
    const box = en.target, id = box.dataset.thumb;
    thumbObserver.unobserve(box);
    need([id]).then(() => {
      if (!box.isConnected) return;
      const key = `${C.id}/${id}|${box.dataset.whole ? "whole" : "top"}`;
      let s = thumbs.get(key);
      if (!s || s.isConnected) {
        const d = drawQuestion(C.q[id], { marks: false });
        s = sheet(d, { pad: 16, pref: 99, cls: "thumb-sheet" });
        thumbs.set(key, s);
      }
      box.appendChild(s);
      fitThumb(box);
    }, () => { box.textContent = "Could not load"; });
  }
}, { rootMargin: "400px" });
function fitThumb(box) {
  const s = box.firstElementChild;
  if (!s?._fit) return;
  if (!box.dataset.whole) return fit(box);
  const cs = getComputedStyle(box);
  const w = box.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight), h = box.clientHeight - parseFloat(cs.paddingTop) - parseFloat(cs.paddingBottom);
  scaleBox(s.firstChild, Math.max(0.1, Math.min(w / s._fit.w, h / s._fit.h)), s._fit.w, s._fit.h);
}
const observeThumbs = root => { for (const box of $$("[data-thumb]", root)) thumbObserver.observe(box); };

const resizeObs = new ResizeObserver(([en]) => {           // (refit on a width change only: a new scale changes the height)
  if (Math.abs(en.contentRect.width - resizeObs.width) > 1) { resizeObs.width = en.contentRect.width; fit($("#main")); }
});
const modeObs = new ResizeObserver(([en]) => {
  const mode = MODES.find(([min]) => en.contentRect.width >= min)[1];
  if (mode !== state.mode) { state.mode = mode; closePop(); navbar(); } else measureNav();
});
function shell() {
  $("#app").innerHTML = `<header class="navbar" id="navbar"></header><main class="main" id="main"></main><nav class="bottomnav" id="bottomnav" aria-label="Main" hidden></nav>
    <div class="toasts" id="toasts" aria-live="polite"></div><div id="layer"></div>`;
  resizeObs.observe($("#main"));
}

// ---------- page parts ----------
function pagehead(title, sub, actions = "", { crumb = null, titleHtml = null } = {}) {   // crumb: [page, label] or [null, label, its attributes]
  return `<header class="pagehead">
    ${crumb ? `<a class="crumb" href="#" ${crumb[2] || `data-go="${crumb[0]}"`}>${icon("left")}<span>${esc(crumb[1])}</span></a>` : ""}
    <div class="ph-text">${titleHtml || `<h1 class="ph-title">${esc(title)}</h1>`}${sub ? `<p class="ph-sub">${sub}</p>` : ""}</div>
    <div class="ph-actions">${actions}</div></header>`;
}
const panel = (title, body, { actions = "", cls = "", flush = false } = {}) =>
  `<section class="panel ${cls}">${title ? `<div class="panel-head"><h2 class="panel-title">${title}</h2>${actions}</div>` : ""}<div class="panel-body${flush ? " flush" : ""}">${body}</div></section>`;
const tabs = (items, current, act, cls = "") =>
  `<div class="tabs ${cls}" role="tablist">${items.map(([v, l, ic, title]) => `<button role="tab" data-act="${act}" data-v="${v}" aria-selected="${String(current === v)}" title="${esc(title || l.replace(/<[^>]+>/g, ""))}">${ic ? icon(ic) : ""}<span class="lbl">${l}</span></button>`).join("")}</div>`;
const checkbox = (attrs, labelHtml, extra = "", cls = "") => `<label class="check${cls ? ` ${cls}` : ""}"><input type="checkbox" ${attrs}><span class="box">${icon("check")}</span><span class="check-label">${labelHtml}</span>${extra}</label>`;
const unitTag = (u, long = false) => `<span class="tag unit" data-unit="${u}"><i class="dot"></i>${esc(long ? C.unit[u]?.name || u : unitShort(u))}</span>`;
const addBtn = (id, { kind = "", sm = false } = {}) => {
  const inPaper = state.basket.includes(id);
  return `<button class="btn ${kind}${sm ? " sm" : ""} add" data-add="${id}" aria-pressed="${inPaper}" title="${inPaper ? "In paper" : "Add to paper"}">${icon(inPaper ? "check" : "plus")}<span class="lbl">${inPaper ? "In paper" : "Add to paper"}</span></button>`;
};
// The units with three-state boxes, each opened for its topics (Browse's filters, Practice's): the units and topics
// counted; acts: what the unit's box, its opener and a topic's box do (data-act and the topic's data attribute)
function unitTree({ chosen, open, count, unitCount, acts }) {
  return `<div class="b-tree">${C.units.map(u => {
    const ts = topicsOfUnit(u.id);
    if (!ts.length) return "";
    const n = ts.filter(t => chosen.has(t)).length, st = n === 0 ? "false" : n === ts.length ? "true" : "mixed", shown = open.has(u.id) || st === "mixed";
    return `<div class="b-unit" data-unit="${u.id}"><div class="b-unit-row">
        <button class="b-box" data-act="${acts.unit}" data-v="${u.id}" role="checkbox" aria-checked="${st}"><span class="box">${icon(st === "mixed" ? "minus" : "check")}</span><i class="dot"></i><span class="b-unit-name">${esc(u.name)}</span><span class="count">${unitCount(u.id)}</span></button>
        <button class="iconbtn b-unit-open" data-act="${acts.open}" data-v="${u.id}" aria-expanded="${shown}" aria-label="${shown ? "Hide" : "Show"} its topics">${icon(shown ? "up" : "down")}</button></div>
      ${shown ? `<div class="b-topics">${ts.map(t => checkbox(`${acts.topic}="${t}" ${chosen.has(t) ? "checked" : ""}`, esc(topicName(t)), `<span class="count">${count[t] || 0}</span>`)).join("")}</div>` : ""}</div>`;
  }).join("")}</div>`;
}

// ---------- overlays ----------
function toast(msg, undo) {
  const t = html(`<div class="toast" role="status"><span>${esc(msg)}</span>${undo ? `<button class="btn ghost sm"><span class="lbl">Undo</span></button>` : ""}</div>`).firstChild;
  if (undo) t.querySelector("button").onclick = () => { undo(); t.remove(); };
  $("#toasts").appendChild(t);
  setTimeout(() => t.classList.add("leaving"), 3200);
  setTimeout(() => t.remove(), 3600);
}
function dialog(title, body, actions = [["Close", "primary", null]]) {
  const layer = $("#layer");
  layer.innerHTML = `<div class="scrim-layer" data-close="1"><div class="dialog" role="dialog" aria-modal="true" aria-labelledby="dlg-title">
    <h2 class="dialog-title" id="dlg-title">${esc(title)}</h2><div class="dialog-body">${body}</div>
    <div class="dialog-actions">${actions.map(([l, c], k) => `<button class="btn ${c}" data-dlg="${k}"><span class="lbl">${esc(l)}</span></button>`).join("")}</div></div></div>`;
  layer.firstChild.addEventListener("click", ev => {
    if (ev.target.dataset.close) { layer.innerHTML = ""; return; }
    const b = ev.target.closest("[data-dlg]");
    if (b) { const fn = actions[+b.dataset.dlg][2]; layer.innerHTML = ""; fn?.(); }
  });
  layer.querySelector("[data-dlg]")?.focus();
}
function copyText(text) {                                  // a link to the clipboard (or a word on copying it by hand)
  if (navigator.clipboard?.writeText) navigator.clipboard.writeText(text).then(() => toast("Link copied"), () => toast("Copy it from the box"));
  else toast("Copy it from the box");
}
// A QR code of a link, in a box (the maker loaded the first time one is needed)
let qrLib = null;
const loadQr = () => qrLib ||= new Promise((ok, fail) => {
  const s = document.createElement("script");
  s.src = "https://cdn.jsdelivr.net/npm/qrcode-generator@1.4.4/qrcode.js";
  s.onload = () => ok(window.qrcode);
  s.onerror = () => { qrLib = null; fail(); };
  document.head.appendChild(s);
});
function qrInto(sel, link, size) {
  loadQr().then(qrcode => {
    const box = $(sel);
    if (!box) return;
    try { const qr = qrcode(0, "L"); qr.addData(link); qr.make(); box.innerHTML = qr.createSvgTag(Math.max(2, Math.floor(size / qr.getModuleCount())), 3); }
    catch { box.innerHTML = `<span class="hint">Too much for a QR code: share the link.</span>`; }
  }, () => { const box = $(sel); if (box) box.innerHTML = `<span class="hint">The QR code couldn't load.</span>`; });
}

// ---------- share links: a list of questions in a few characters ----------
// Each question as three characters: its version's place in the profile's codes, its year, paper and number packed into
// 18 bits (a full exam's 40 or so make about 120, and the whole bank fits a QR code). A course whose ids the converter
// did not name so goes as its ids, "~" before each.
const B64 = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_";
const ID_RX = /^(.+)_(\d{4})_p(\d)_q(\d+)$/;
const codePrefixes = () => C.profile.codes || [...new Set(C.series.map(s => s.prefix))];
function codeOf(id) {
  const m = id.match(ID_RX), k = m ? codePrefixes().indexOf(m[1]) : -1;
  if (k < 0 || k > 15 || +m[2] < 2000 || +m[2] > 2031 || !["1", "2"].includes(m[3]) || +m[4] > 63) return null;
  const n = ((k * 32 + (+m[2] - 2000)) * 2 + (+m[3] - 1)) * 64 + +m[4];
  return B64[n >> 12 & 63] + B64[n >> 6 & 63] + B64[n & 63];
}
function idOf(c) {
  const n = B64.indexOf(c[0]) << 12 | B64.indexOf(c[1]) << 6 | B64.indexOf(c[2]);
  return `${codePrefixes()[n >> 12]}_${2000 + (n >> 7 & 31)}_p${(n >> 6 & 1) + 1}_q${n & 63}`;
}
const packIds = ids => { const codes = ids.map(codeOf); return codes.every(Boolean) ? codes.join("") : ids.map(id => `~${id}`).join(""); };
const unpackIds = s => s.startsWith("~") ? s.slice(1).split("~") : (s.match(/.{3}/g) || []).map(idOf);   // (every one: a link's other parts count by place)

// ---------- routing and actions ----------
const PAGES = [["browse", "Browse", "Browse"], ["practice", "Practice", "Practice"], ["build", "Paper builder", "Paper"],
               ["papers", "Saved papers", "Saved"], ["mine", "My questions", "Mine"], ["library", "My library", "Library"]];
const PAGE_NOTES = { browse: "Find questions by topic, type and paper", practice: "Work through questions, then check the scheme",
                     build: "Put questions together into a paper", papers: "Papers kept in this browser", mine: "Questions you have edited",
                     library: "Your saved papers and your own questions" };
const state = {
  page: "build", arg: null, mode: "desktop",
  course: null,                                            // the course chosen ({level, subject}); one without questions shows the last with them
  starred: new Set(store.get("starred-courses", ["higher|Physics", "n5|Physics"])), cpLevel: null, cpStarEdit: false,
  popAnchor: null,
  zoom: 1, tab: "question", back: null,                    // back: where a question's page was opened from
  adding: false,                                           // Browse opened from the builder's Add questions (its bar back to the paper)
  basket: [],                                              // the paper's questions (builder.js)
};
function go(page, arg = null) {
  const h = "#" + [page, arg].filter(Boolean).join(".");
  if (location.hash === h) route(); else location.hash = h;
}
function route() {
  const h = location.hash.slice(1), dot = h.indexOf(".");
  const page = dot < 0 ? h : h.slice(0, dot), arg = dot < 0 ? null : h.slice(dot + 1);
  const changed = page !== state.page || arg !== state.arg;
  state.page = page || "build"; state.arg = arg;
  if (changed && page !== "question") state.tab = "question";
  render();
  if (changed) window.scrollTo(0, 0);
}
// what a page draws, loaded before it renders (Browse loads its own as cards come into view)
const pageNeeds = () => ({ question: [state.arg], build: state.basket }[state.page] || []).filter(Boolean);
function render() {
  const main = $("#main"), missing = pageNeeds().filter(id => C.byId[id] && !C.q[id]);
  if (missing.length) {
    main.innerHTML = `<p class="hint loading">Loading questions…</p>`;
    need(missing).then(() => render(), err => { main.innerHTML = `<p class="hint">Could not load the questions (${esc(err.message)}).</p>`; });
    return;
  }
  ({ browse: renderBrowse, question: m => renderQuestion(m, state.arg), practice: renderPractice, build: renderBuild,
     papers: renderPapers, mine: renderMine, library: renderLibrary }[state.page] || renderBrowse)(main);
  if (state.course.level !== C.levelId || state.course.subject !== C.subject)
    main.insertAdjacentHTML("afterbegin", `<div class="notice">${icon("info")}<span><b>${esc(courseName())}</b> has no questions yet, so the pages show ${esc(C.name)}.</span>${btn(`Back to ${courseName({ level: C.levelId, subject: C.subject }, true)}`, "", { sm: true, attrs: `data-act="cp-pick" data-level="${C.levelId}" data-subject="${esc(C.subject)}"` })}</div>`);
  setActiveNav();
  fit(main);
}

const BACK_NAMES = { browse: "Browse", build: "Paper builder", papers: "Saved papers", mine: "My questions", library: "My library" };
document.addEventListener("click", ev => {
  const t = ev.target.closest("[data-go],[data-act],[data-add]");
  if (!t || t.disabled) return;
  if (t.tagName === "A") ev.preventDefault();
  const d = t.dataset;
  if (d.go === "question" && state.page !== "question")  // (its back link returns to the page it was opened from)
    state.back = BACK_NAMES[state.page] || (state.page === "practice" ? (state.arg === "results" ? "Results" : "Practice") : null);
  if (d.go) return go(d.go, d.arg);
  if (d.add) return toggleBasket(d.add);
  switch (d.act) {
    case "back": return history.back();
    case "tab": state.tab = d.v; return render();
    case "zoom": {
      const k = ZOOMS.indexOf(state.zoom);
      state.zoom = +d.d === 0 ? 1 : ZOOMS[Math.max(0, Math.min(ZOOMS.length - 1, k + +d.d))];
      render();
      if ($(".pop.settings-pop")) refillPop(settingsPop());
      return;
    }
    case "edit": return dialog("Editing comes later", `<p>Editing a question makes your own copy, saved in this browser under My questions.</p>`);
    case "todo": return toast(d.msg || "Not built yet");
  }
});
document.addEventListener("keydown", ev => {
  if (ev.key !== "Escape") return;
  if ($(".pop-layer")) { const a = state.popAnchor; closePop(); a?.focus(); }
  else if ($("#layer").innerHTML) $("#layer").innerHTML = "";
});

// ---------- start: the course the address names (or the one last chosen, or the first), then its page ----------
async function start() {
  setMetrics(SITE.metrics);
  shell();
  if (!SITE.courses.length) { $("#main").innerHTML = `<p class="hint">No course has questions yet.</p>`; return; }
  await Promise.all(["normal", "bold"].flatMap(w => ["normal", "italic"].map(s => document.fonts.load(`${s} ${w} 11px "sqa-font"`))));
  applyTheme();
  const has = id => SITE.courses.some(c => c.id === id);     // (the course the address names, else the one last chosen, else the first)
  await loadCourse([new URLSearchParams(location.search).get("c"), store.get("course")].find(has) || SITE.courses[0].id);
  state.course = { level: C.levelId, subject: C.subject };
  state.mode = MODES.find(([min]) => $("#app").clientWidth >= min)[1];
  navbar();
  modeObs.observe($("#app"));                              // (the bar drawn again when the width changes its mode)
  addEventListener("scroll", () => { if ($(".pop-layer:not(.as-sheet, .as-screen)")) closePop(); }, { passive: true });
  addEventListener("hashchange", () => { closePop(); route(); });
  route();
}
document.addEventListener("DOMContentLoaded", start);
