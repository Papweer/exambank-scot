// The design lab: one small clickable site (Browse, a question, Practice, the paper builder, saved papers, My
// questions, a kit of every component) drawn from real questions with the rendering core, in the structure decided in
// the structure round (structure.css). The round in progress varies one part: now the navigation bar, built from its
// options (options.json) and the width it has (nav.css). The pages are placeholders: each gets its own design round.
// Data, the core and the options are inlined by build.py (DATA, CORE, OPTIONS).
"use strict";
const { setMetrics } = CORE.fontmetrics;
const { addMaths } = CORE.maths;
const { renderPiece } = CORE.piece;
const { renderScheme } = CORE.scheme;

const T = DATA.taxonomy;
const ENTRIES = DATA.index;
const BY_ID = Object.fromEntries(ENTRIES.map(e => [e.id, e]));
const Q = DATA.questions;
const PRINT = 4 / 3;                                       // CSS px per pt: a question at its printed size
const ZOOMS = [0.75, 0.875, 1, 1.125, 1.25, 1.5, 1.75, 2]; // of the printed size
const PAGE = { w: 595.28, h: 841.89, m: 36 };
const UNITS = ["ODU", "PW", "ELEC", "SKILLS", "OFF"];
const UNIT_SHORT = { ODU: "Dynamic Universe", PW: "Particles & Waves", ELEC: "Electricity", SKILLS: "Skills", OFF: "Off-spec" };
const KIND_NAMES = { recall: "Recall", formula: "Use a relationship", graph: "Graph", calculation: "Calculation",
                     explanation: "Explanation", experimental: "Experimental", open: "Open-ended" };
const SERIES = ["current", "cfe", "revised", "old"];
const SERIES_SHORT = { current: "H 2019–", cfe: "CfE H 2015–18", revised: "Revised H", old: "Old H" };
const DIFF_NAMES = { 1: "Straightforward", 2: "Standard", 3: "Demanding" };
const PAGES = [["browse", "Browse", "Browse"], ["practice", "Practice", "Practice"], ["build", "Paper builder", "Paper"],
               ["papers", "Saved papers", "Saved"], ["mine", "My questions", "Mine"], ["library", "My library", "Library"]];
const PAGE_NOTES = { browse: "Find questions by topic, type and paper", practice: "Work through questions, then check the scheme",
                     build: "Put questions together into a paper", papers: "Papers kept in this browser", mine: "Questions you have edited",
                     library: "Your saved papers and your own questions" };
const SAVED = [["Class test: waves and electricity", 6, 34, "14 Oct"], ["Prelim practice, Paper 1", 25, 25, "9 Oct"],
               ["Our Dynamic Universe homework", 4, 21, "2 Oct"], ["Uncertainties starter", 3, 7, "28 Sep"]];

const AXES = OPTIONS.axes;
const PRESETS = OPTIONS.presets;
const STORE = "qb-nav-lab";
const LEVELS = [["n5", "National 5", "N5"], ["higher", "Higher", "H"], ["ah", "Advanced Higher", "AH"]];   // (the short forms wherever space is short)
// The course catalogue a full site might carry (illustrative; only Higher Physics has questions): curriculum areas,
// each with groups of subjects, and the subjects a level does not offer.
const CATALOGUE = [
  ["STEM", [["Sciences", ["Biology", "Chemistry", "Environmental Science", "Human Biology", "Physics"]],
            ["Mathematics", ["Applications of Mathematics", "Mathematics", "Mathematics of Mechanics", "Statistics"]],
            ["Technologies", ["Computing Science", "Design and Manufacture", "Engineering Science", "Fashion and Textile Technology", "Graphic Communication",
                              "Practical Electronics", "Practical Metalworking", "Practical Woodworking"]]]],
  ["Languages", [["English and Gaelic", ["English", "Gaelic (Learners)", "Gàidhlig"]],
                 ["Modern languages", ["Cantonese", "French", "German", "Italian", "Mandarin", "Spanish", "Urdu"]],
                 ["Classical languages", ["Latin"]]]],
  ["Social studies", [["People, past and place", ["Classical Studies", "Geography", "History", "Modern Studies", "People and Society"]],
                      ["Ideas and beliefs", ["Philosophy", "Politics", "Psychology", "Religious, Moral and Philosophical Studies", "Sociology"]]]],
  ["Business", [["Business and economics", ["Business Management", "Economics"]], ["Accounts and administration", ["Accounting", "Administration and IT"]]]],
  ["Expressive arts", [["Art and design", ["Art and Design", "Photography"]], ["Performing arts", ["Dance", "Drama", "Music", "Music Technology"]], ["Media", ["Media"]]]],
  ["Health and wellbeing", [["Physical education", ["Physical Education"]], ["Food and care", ["Care", "Health and Food Technology", "Practical Cake Craft", "Practical Cookery"]]]],
];
const NOT_OFFERED = {
  n5: ["Human Biology", "Mathematics of Mechanics", "Statistics", "Philosophy", "Politics", "Psychology", "Sociology", "Economics", "Photography", "Care"],
  higher: ["Mathematics of Mechanics", "Statistics", "Practical Electronics", "Practical Metalworking", "Practical Woodworking", "Practical Cake Craft",
           "Practical Cookery", "People and Society"],
  ah: ["Environmental Science", "Human Biology", "Applications of Mathematics", "Fashion and Textile Technology", "Practical Electronics", "Practical Metalworking",
       "Practical Woodworking", "Gaelic (Learners)", "Cantonese", "Urdu", "People and Society", "Philosophy", "Politics", "Psychology", "Sociology",
       "Administration and IT", "Photography", "Media", "Music Technology", "Care", "Health and Food Technology", "Practical Cake Craft", "Practical Cookery"],
};
const ALL_SUBJECTS = CATALOGUE.flatMap(([, groups]) => groups.flatMap(([, ss]) => ss));
const offered = (s, lv) => !NOT_OFFERED[lv].includes(s);
const SUBJECTS = Object.fromEntries(LEVELS.map(([id]) => [id, ALL_SUBJECTS.filter(s => offered(s, id))]));
const areaOf = s => CATALOGUE.find(([, groups]) => groups.some(([, ss]) => ss.includes(s)))[0];
function groups() {                                      // (the menus the Page links and Saved options make)
  const sep = state.nav.saved === "separate";
  return { questions: ["Questions", ["browse", "practice", ...(sep ? ["mine"] : [])]], papers: ["Papers", ["build", sep ? "papers" : "library"]],
           more: ["More", sep ? ["papers", "mine"] : ["library"]], library: ["My library", ["papers", "mine"]] };
}
const MODES = [[1024, "desktop"], [720, "tablet"], [0, "phone"]];  // (by the bar's width)

const state = {
  page: "browse", arg: null, nav: { ...PRESETS[0].values }, optsOpen: false, mode: "desktop",
  course: { level: "higher", subject: "Physics" }, recent: [], starred: new Set(["Physics"]), cpLevel: null, cpQuery: "", cpArea: null, cpStarEdit: false,
  popAnchor: null, libTab: "papers",
  optsW: 340,
  zoom: 1, tab: "question", view: "grid", sort: "new",
  filters: { units: new Set(), type: "", kinds: new Set(), diff: new Set(), series: new Set(), q: "" },
  filtersOpen: false,
  basket: ["modern_2026_p1_q20", "modern_2026_p1_q19", "modern_2025_p1_q20", "modern_2024_p1_q2", "modern_2026_p2_q13", "modern_2024_p2_q11"],
  practice: { set: ["modern_2026_p1_q19", "modern_2026_p2_q13", "modern_2024_p1_q2", "modern_2025_p2_q14", "modern_2026_p1_q14",
                    "modern_2024_p2_q11", "revised_higher_2014_p1_q13", "modern_2026_p2_q5"], i: 0, chosen: {}, checked: {}, revealed: {}, marks: {} },
  selected: 0,
};

// ---------- helpers ----------
const $ = (sel, el = document) => el.querySelector(sel);
const $$ = (sel, el = document) => [...el.querySelectorAll(sel)];
const esc = s => String(s ?? "").replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
const html = s => { const t = document.createElement("template"); t.innerHTML = s.trim(); return t.content; };
const year = e => +e.source.paper.match(/\d{4}/)[0];
const series = e => e.source.paper.startsWith("old") ? "old" : e.source.paper.startsWith("revised") ? "revised" : year(e) >= 2019 ? "current" : "cfe";
function shortLabel(e) {
  const y = year(e), s = series(e), n = e.source.q;
  if (s === "current") return `${y} P${e.source.section.slice(1)} Q${n}`;
  return `${{ cfe: "CfE", revised: "Revised", old: "Old" }[s]} ${y} Q${n}`;
}
function longLabel(e) {
  const y = year(e), s = series(e), n = e.source.q;
  if (s === "current") return `${y} Paper ${e.source.section.slice(1)} · Question ${n}`;
  return `${{ cfe: "CfE", revised: "Revised Higher", old: "Old Higher" }[s]} ${y} · Question ${n}`;
}
const topicName = t => T.topics[t] || t;
const shortTopic = t => topicName(t).split(/[:;]/)[0];
const familyOf = id => DATA.families.find(f => f.members.includes(id));
const label = key => key.split(".").map(k => `(${k})`).join("");
const leafParts = q => (q.parts || []).filter(p => p.marks != null);
const marksOf = ids => ids.reduce((s, id) => s + BY_ID[id].marks, 0);
const plural = (n, w) => `${n} ${w}${n === 1 ? "" : "s"}`;

const ICONS = {
  browse: '<path d="M4 5h9M4 10h6M4 15h5"/><circle cx="15.5" cy="14.5" r="4"/><path d="m18.5 17.5 3 3"/>',
  practice: '<circle cx="12" cy="12" r="8.5"/><circle cx="12" cy="12" r="4.5"/><circle cx="12" cy="12" r="1.2" fill="currentColor" stroke="none"/>',
  build: '<path d="M6 3.5h8l4 4v13H6z"/><path d="M14 3.5v4h4M9 12h6M9 16h6"/>',
  papers: '<path d="M8 3.5h8l3 3v11H8z"/><path d="M5 7v13.5h11"/>',
  mine: '<circle cx="12" cy="8.5" r="3.5"/><path d="M5 20c.8-3.6 3.6-5.5 7-5.5s6.2 1.9 7 5.5"/>',
  search: '<circle cx="11" cy="11" r="6.5"/><path d="m16 16 4.5 4.5"/>',
  plus: '<path d="M12 5v14M5 12h14"/>', minus: '<path d="M5 12h14"/>', check: '<path d="m5 12.5 4.5 4.5L19 7.5"/>', x: '<path d="M6 6l12 12M18 6 6 18"/>',
  left: '<path d="m14.5 6-6 6 6 6"/>', right: '<path d="m9.5 6 6 6-6 6"/>', down: '<path d="m6 9.5 6 6 6-6"/>', up: '<path d="m6 14.5 6-6 6 6"/>',
  menu: '<path d="M4 7h16M4 12h16M4 17h16"/>',
  moon: '<path d="M19.5 14.5A8 8 0 0 1 9.5 4.5a8 8 0 1 0 10 10z"/>',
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
  layers: '<path d="m12 4 8.5 4.5L12 13 3.5 8.5z"/><path d="m3.5 12.5 8.5 4.5 8.5-4.5"/>',
  grid: '<rect x="4" y="4" width="7" height="7" rx="1.5"/><rect x="13" y="4" width="7" height="7" rx="1.5"/><rect x="4" y="13" width="7" height="7" rx="1.5"/><rect x="13" y="13" width="7" height="7" rx="1.5"/>',
  list: '<path d="M9 6h11M9 12h11M9 18h11"/><circle cx="4.5" cy="6" r="1"/><circle cx="4.5" cy="12" r="1"/><circle cx="4.5" cy="18" r="1"/>',
  copy: '<rect x="8" y="8" width="11" height="11" rx="2"/><path d="M5 15V6a1 1 0 0 1 1-1h9"/>',
  wave: '<path d="M2.5 12c1.6-5 3.2-5 4.8 0s3.2 5 4.8 0 3.2-5 4.8 0 2.4 3.6 4.6 2"/>',
  star: '<path d="m12 3.6 2.6 5.3 5.8.8-4.2 4.1 1 5.8L12 16.9l-5.2 2.7 1-5.8-4.2-4.1 5.8-.8z"/>',
  starfill: '<path fill="currentColor" d="m12 3.6 2.6 5.3 5.8.8-4.2 4.1 1 5.8L12 16.9l-5.2 2.7 1-5.8-4.2-4.1 5.8-.8z"/>',
  library: '<path d="M5 4.5h3.5v15H5zM10.25 4.5h3.5v15h-3.5z"/><path d="m15.4 5.6 3.3-.9 3.1 14.4-3.3.9z"/>',
  settings: '<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5v.2a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1h.2a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/>',
  help: '<circle cx="12" cy="12" r="9"/><path d="M9.6 9.4a2.5 2.5 0 1 1 3.4 2.4c-.6.3-1 .8-1 1.5v.5M12 16.8v.4"/>',
  info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v6M12 7.5v.4"/>',
  book: '<path d="M4 5.5A1.5 1.5 0 0 1 5.5 4H19v14H5.5A1.5 1.5 0 0 0 4 19.5z"/><path d="M4 19.5A1.5 1.5 0 0 0 5.5 21H19"/>',
};
const icon = (name, cls = "") => `<svg class="icon ${cls}" viewBox="0 0 24 24" aria-hidden="true">${ICONS[name] || ""}</svg>`;
// a button: kind "" (other actions), "primary" (the page's main one), "ghost" (least), "danger"
const btn = (text, ic, { kind = "", attrs = "", sm = false } = {}) =>
  `<button class="btn ${kind}${sm ? " sm" : ""}" title="${esc(text)}" ${attrs}>${ic ? icon(ic) : ""}<span class="lbl">${esc(text)}</span></button>`;
const iconbtn = (ic, text, attrs = "", cls = "") => `<button class="iconbtn ${cls}" aria-label="${esc(text)}" title="${esc(text)}" ${attrs}>${icon(ic)}</button>`;

// ---------- questions drawn by the rendering core ----------
// The builder's chrome goes into the slots: the number, part labels, marks and option letters.
function fillSlots(q, piece, num, { marks = true } = {}) {
  const partMarks = Object.fromEntries((q.parts || []).map(p => [p.label, p.marks]));
  const st = q.style || {};
  const walk = (objs, key) => objs.map(o => {
    const k = o.t === "group" && o.key ? o.key : key;
    if (o.t === "slot") {
      let run = null;
      if (o.k === "num") run = { s: `${num}.`, b: st.num?.b ?? 1 };
      else if (o.k === "label") run = { s: `(${String(o.part).split(".").pop()})`, ...(st.label?.b ? { b: 1 } : {}) };
      else if (o.k === "marks" && marks && partMarks[o.part] != null) run = { s: String(partMarks[o.part]), b: 1 };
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

// a question's pieces stacked (no answer space), the number edges in line: {el, w}
function drawQuestion(q, { num = q.source.q, gap = 9, marks = true } = {}) {
  addMaths(q.maths);
  const pieces = orderedPieces(q);
  const left = Math.min(0, ...pieces.map(([, p]) => p.x0 || 0));
  const el = document.createElement("div");
  el.className = "qdraw";
  let w = 0;
  for (const [, piece] of pieces) {
    const p = renderPiece(fillSlots(q, piece, num, { marks }), q.style, { fill: true });
    const x0 = Math.min(0, piece.x0 || 0);
    Object.assign(p.style, { width: `${Math.ceil(piece.w - x0)}px`, height: `${Math.ceil(piece.h)}px`,
                             marginLeft: `${x0 - left}px`, marginBottom: `${gap}px` });
    el.appendChild(p);
    w = Math.max(w, piece.w - left + 8);                 // (the marks reach a little past the column)
  }
  el.style.width = `${w}px`;
  return { el, w };
}

function drawScheme(q) {
  addMaths(q.maths);
  const el = renderScheme(q, {});
  return el ? { el, w: parseFloat(el.style.width) } : null;
}

// a white sheet holding drawn content at a zoom: `pref` px per pt, fitted down to its container's width
function sheet({ el, w }, { pad = 22, pref = null, cls = "" } = {}) {
  const outer = document.createElement("div");
  outer.className = `sheet ${cls}`;
  const inner = document.createElement("div");
  inner.className = "sheet-inner";
  Object.assign(inner.style, { padding: `${pad}px`, width: `${w + 2 * pad}px` });
  inner.appendChild(el);
  outer.appendChild(inner);
  outer._fit = { w: w + 2 * pad, pref };
  return outer;
}

function fit(root = document) {
  for (const s of $$(".sheet", root)) {
    const f = s._fit;
    if (!f || !s.parentElement) continue;
    const cs = getComputedStyle(s.parentElement);
    const avail = s.parentElement.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight);
    if (avail <= 0) continue;
    const pref = f.pref ?? state.zoom * PRINT;
    s.firstChild.style.zoom = Math.max(0.2, Math.min(pref, avail / f.w));
  }
}

// thumbnails drawn when they come into view, kept for the next render (a page re-renders on every filter change)
const thumbs = new Map();
const thumbObserver = new IntersectionObserver(entries => {
  for (const en of entries) {
    if (!en.isIntersecting) continue;
    const box = en.target, id = box.dataset.thumb;
    thumbObserver.unobserve(box);
    let s = thumbs.get(id);
    if (!s || s.isConnected) {
      s = sheet(drawQuestion(Q[id], { marks: false }), { pad: 16, pref: 99, cls: "thumb-sheet" });
      thumbs.set(id, s);
    }
    box.appendChild(s);
    fit(box);
  }
}, { rootMargin: "300px" });
const observeThumbs = root => { for (const box of $$("[data-thumb]", root)) thumbObserver.observe(box); };

// ---------- filters ----------
function matches(e, f = state.filters, skip = null) {
  if (skip !== "units" && f.units.size && !f.units.has(e.unit)) return false;
  if (skip !== "type" && f.type && e.type !== f.type) return false;
  if (skip !== "kinds" && f.kinds.size && !f.kinds.has(e.kind)) return false;
  if (skip !== "diff" && f.diff.size && !f.diff.has(e.difficulty)) return false;
  if (skip !== "series" && f.series.size && !f.series.has(series(e))) return false;
  const words = f.q.toLowerCase().split(/\s+/).filter(Boolean);
  if (words.length) {
    const hay = `${e.summary_clean} ${e.summary} ${e.topics.map(topicName).join(" ")} ${shortLabel(e)} ${e.formulas.join(" ")}`.toLowerCase();
    if (!words.every(w => hay.includes(w))) return false;
  }
  return true;
}
const activeCount = () => { const f = state.filters; return f.units.size + (f.type ? 1 : 0) + f.kinds.size + f.diff.size + f.series.size + (f.q.trim() ? 1 : 0); };
function sorted(list) {
  const by = { new: (a, b) => year(b) - year(a) || a.source.q - b.source.q, old: (a, b) => year(a) - year(b) || a.source.q - b.source.q,
               marks: (a, b) => b.marks - a.marks, topic: (a, b) => UNITS.indexOf(a.unit) - UNITS.indexOf(b.unit) || a.topics[0].localeCompare(b.topics[0]) }[state.sort];
  return [...list].sort(by);
}

// ---------- courses ----------
const levelOf = id => LEVELS.find(l => l[0] === id);
const courseName = (c = state.course, short = false) => `${levelOf(c.level)[short ? 2 : 1]} ${c.subject}`;
const hasQuestions = c => c.level === "higher" && c.subject === "Physics";

// ---------- the navigation bar: built from its options and the width it has ----------
const pageLabel = p => PAGES.find(x => x[0] === p) || [p, "Kit", "Kit"];
const count = () => `<b class="badge paper-count">${state.basket.length}</b>`;
const brand = (nameShown = true) => `<a class="brand" href="#" data-go="browse" aria-label="Question bank, home"><span class="brand-mark">${icon("wave")}</span>${nameShown ? `<span class="brand-name">Question bank</span>` : ""}</a>`;
const allPages = () => ["browse", "practice", "build", ...(state.nav.saved === "separate" ? ["papers", "mine"] : ["library"])];
const navPages = () => allPages().filter(p => !(state.nav.paper !== "item" && p === "build"));   // (the paper may have its own button)
const LIB = ["library", "papers", "mine"];
const currentPageName = () => pageLabel(state.page === "question" ? "browse" : state.page)[1];
const link = (p, short = state.mode === "tablet" && state.nav.tablet === "short", menus = true) => {
  if (p === "library" && menus && state.nav.saved === "menu") return groupBtn("library");
  const [, l, s] = pageLabel(p);
  return `<a class="nb-link" href="#" data-go="${p}" title="${l}">${icon(p)}<span class="lbl">${short ? s : l}</span>${p === "build" ? count() : ""}</a>`; };
function groupPages(g) { const [, pages] = groups()[g]; return g === "library" ? pages : pages.filter(p => navPages().includes(p)); }
function groupBtn(g) {
  const pages = groupPages(g), short = state.mode === "tablet" && state.nav.tablet === "short";
  if (pages.length === 1) return link(pages[0]);
  const name = g === "library" && short ? "Library" : groups()[g][0];
  return `<button class="nb-link nb-group" data-act="nav-group" data-v="${g}" data-pages="${pages.join(" ")}${pages.some(p => LIB.includes(p)) ? " library" : ""}" aria-haspopup="true" aria-expanded="false">${icon({ more: "more", questions: "browse", papers: "papers", library: "library" }[g])}<span class="lbl">${name}</span>${icon("down", "chev")}</button>`;
}
function pageLinks() {
  const g = state.nav.pages, pages = navPages();
  if (g === "more") return pages.filter(p => !groups().more[1].includes(p)).map(p => link(p)).join("") + groupBtn("more");
  if (g === "groups") return groupBtn("questions") + groupBtn("papers");
  if (g === "clusters") return pages.map((p, k) => (k > 0 && pages[k - 1] === "practice" ? `<span class="nb-divider" aria-hidden="true"></span>` : "") + link(p)).join("");
  return pages.map(p => link(p)).join("");
}
function courseLabel(compact) {              // the course's name as the Course name option writes it
  const c = state.course, lvl = levelOf(c.level), how = state.nav.label;
  if (how === "stacked") return `<span class="cstack"><small>${esc(lvl[1])}</small><span class="cname">${esc(c.subject)}</span></span>`;
  return `<span class="cname">${esc(courseName(c, compact || how === "short"))}</span>`;
}
function courseCtl(compact = false) {
  const c = state.course, kind = state.nav.course, lvl = levelOf(c.level);
  compact ||= state.nav.label === "short";
  if (kind === "split" || kind === "crumb") {
    const cls = kind === "split" ? "btn sm nb-part" : "nb-crumb", sep = kind === "crumb" ? `<span class="sep">/</span>` : "";
    return `<div class="nb-course nb-${kind}">${sep}<button class="${cls}" data-act="course-level" aria-haspopup="true" aria-expanded="false" title="Level">${esc(compact ? lvl[2] : lvl[1])}${icon("down", "chev")}</button>${sep}<button class="${cls}" data-act="course-subject" aria-haspopup="true" aria-expanded="false" title="Subject"><span class="cname">${esc(c.subject)}</span>${icon("down", "chev")}</button></div>`;
  }
  return `<button class="nb-course nb-course-btn" data-act="course-${kind}" aria-haspopup="true" aria-expanded="false" title="Change course">${courseLabel(compact)}${icon("down", "chev")}</button>`;
}
function tools(compact = false) {
  const t = compact ? "menu" : state.nav.tools;
  if (t === "icons") return `${iconbtn("moon", "Light or dark", 'data-act="theme"')}${iconbtn("help", "Help", 'data-act="help"')}`;
  if (t === "both") return `${iconbtn("settings", "Appearance", 'data-act="settings" aria-haspopup="true" aria-expanded="false"')}${iconbtn("help", "Help", 'data-act="help"')}`;
  return iconbtn("settings", "Settings", 'data-act="settings" aria-haspopup="true" aria-expanded="false"');
}
function paperBtn(compact = false) {
  const tray = state.nav.paper === "tray";
  return `<button class="btn nb-paper" ${tray ? 'data-act="paper-tray" aria-haspopup="true" aria-expanded="false"' : 'data-go="build"'} title="Your paper">${icon("build")}${compact ? "" : `<span class="lbl">Paper</span>`}${count()}${tray ? icon("down", "chev") : ""}</button>`;
}

function navbar() {
  const o = state.nav, mode = state.mode, title = o.coursepos === "title", head = $("#navbar");
  let row1, row2 = "";
  if (mode === "phone") {
    const course = courseCtl(true);
    row1 = o.phone === "drawer"
      ? `<div class="nb-left">${iconbtn("menu", "Menu", 'data-act="drawer"')}${brand(false)}${course}</div><div class="nb-right">${paperBtn(true)}</div>`
      : `<div class="nb-left">${brand(false)}${course}</div><div class="nb-right">${tools(true)}</div>`;
    if (o.phone === "scroll") row2 = `<nav class="nb-row2 nb-scroll" aria-label="Main">${allPages().map(p => link(p)).join("")}</nav>`;
  } else {
    const course = courseCtl();
    const left = `${brand(!title)}${o.coursepos !== "right" ? course : ""}`;
    const right = `${o.coursepos === "right" ? course : ""}${o.paper !== "item" ? paperBtn(mode === "tablet" && o.tablet === "icons") : ""}${tools()}`;
    let centre = `<nav class="nb-center" aria-label="Main">${pageLinks()}</nav>`;
    if (mode === "tablet" && o.tablet === "row") { row2 = `<nav class="nb-row2" aria-label="Main">${pageLinks()}</nav>`; centre = ""; }
    if (mode === "tablet" && o.tablet === "menu")
      centre = `<nav class="nb-center" aria-label="Main"><button class="nb-link nb-group" data-act="pages-menu" aria-haspopup="true" aria-expanded="false">${icon("menu")}<span class="lbl" id="nb-here"></span>${icon("down", "chev")}</button></nav>`;
    row1 = `<div class="nb-left">${left}</div>${centre}<div class="nb-right">${right}</div>`;
  }
  head.className = `navbar mode-${mode}`;
  Object.assign(head.dataset, { bar: o.bar, current: o.current, align: o.align, title: String(title), tablet: o.tablet, phone: o.phone, course: o.course });
  head.innerHTML = `<div class="nb-row1">${row1}</div>${row2}`;
  const tabsOn = mode === "phone" && o.phone === "tabs", bottom = $("#bottomnav");
  bottom.innerHTML = tabsOn ? allPages().map(p => link(p, true, false)).join("") : "";
  bottom.hidden = !tabsOn;
  head.classList.remove("nb-hidden");
  document.documentElement.style.removeProperty("--sticky-top");
  setActiveNav();
  requestAnimationFrame(measureNav);
  showWidth($("#app").clientWidth);
}
function showWidth(w) {
  $("#proto-mode").textContent = `Site ${Math.round(w)} px wide: ${state.mode} layout`;
  const o = $("#opts-w");
  if (o) o.textContent = `${Math.round(w)} px · ${state.mode}`;
}
function measureNav() {
  const root = document.documentElement.style;
  root.setProperty("--nav-h", `${$("#navbar").offsetHeight}px`);
  root.setProperty("--bottom-h", `${$("#bottomnav").hidden ? 0 : $("#bottomnav").offsetHeight}px`);
}

function setActiveNav() {
  const p = state.page === "question" ? "browse" : state.page;
  const here = go => go === p || (go === "library" && LIB.includes(p));
  for (const a of $$(".app [data-go].nb-link, .drawer [data-go], .pop [data-go].pop-item")) a.setAttribute("aria-current", here(a.dataset.go) ? "page" : "false");
  for (const b of $$(".nb-group[data-pages]")) b.setAttribute("aria-current", b.dataset.pages.split(" ").some(here) ? "page" : "false");
  for (const b of $$(".nb-paper")) b.setAttribute("aria-current", p === "build" ? "page" : "false");
  for (const b of $$(".paper-count")) { b.textContent = state.basket.length; b.hidden = !state.basket.length; }
  const named = $("#nb-here");
  if (named) named.textContent = currentPageName();
}
const resizeObs = new ResizeObserver(([en]) => {                 // (refit on a width change only: a zoom changes the height)
  if (Math.abs(en.contentRect.width - resizeObs.width) > 1) { resizeObs.width = en.contentRect.width; fit($("#main")); }
});
const modeObs = new ResizeObserver(([en]) => {
  const mode = MODES.find(([min]) => en.contentRect.width >= min)[1];
  if (mode !== state.mode) { state.mode = mode; closePop(); navbar(); } else { measureNav(); showWidth(en.contentRect.width); }
});

function shell() {
  $("#app").innerHTML = `<header class="navbar" id="navbar"></header><main class="main" id="main"></main><nav class="bottomnav" id="bottomnav" aria-label="Main" hidden></nav>
    <div class="toasts" id="toasts" aria-live="polite"></div><div id="layer"></div>`;
  resizeObs.observe($("#main"));
  modeObs.observe($("#app"));
}

// ---------- popovers: the course picker, page menus, the paper's preview, settings (sheets on phones) ----------
function openPop(anchor, content, cls = "") {
  closePop();
  const layer = document.createElement("div");
  layer.className = `pop-layer${state.mode === "phone" ? " as-sheet" : ""}`;
  layer.innerHTML = `<div class="pop ${cls}" role="dialog">${content}</div>`;
  $("#app").appendChild(layer);
  placePop(anchor);
  layer.addEventListener("click", ev => { if (ev.target === layer) closePop(); });
  state.popAnchor = anchor;
  anchor.setAttribute("aria-expanded", "true");
  setActiveNav();
  (state.mode !== "phone" && $("#cp-q") || layer.querySelector(".pop :is(button, a)"))?.focus({ preventScroll: true });
}
function placePop(anchor) {
  const pop = $(".pop");
  if (!pop || state.mode === "phone") return;
  const r = anchor.getBoundingClientRect(), w = pop.offsetWidth;
  const edge = innerWidth - (state.optsOpen && innerWidth >= 900 ? state.optsW : 0) - 8;   // (clear of the options panel)
  const left = r.left + w > edge ? Math.max(8, Math.min(r.right, edge) - w) : r.left;
  Object.assign(pop.style, { top: `${r.bottom + 6}px`, left: `${left}px` });
}
function refillPop(content) { const pop = $(".pop"); if (pop) { pop.innerHTML = content; setActiveNav(); } }
function closePop() {
  $(".pop-layer")?.remove();
  state.popAnchor?.setAttribute("aria-expanded", "false");
  state.popAnchor = null;
  state.cpLevel = null; state.cpQuery = ""; state.cpArea = null; state.cpStarEdit = false;
}

// The course picker. kind: menu (level tabs, then subjects), level and subject (the two menus and the breadcrumb),
// panel (every course at once: each subject with its levels). The Subjects option sets how the subjects are laid out
// (A-Z, grouped, nested boxes, two steps, two columns), Find by typing adds a filter box, Shortcuts what comes first.
const cpWide = kind => kind === "panel" || ["boxes", "columns"].includes(state.nav.subjects);
const cpClass = kind => `cp ${cpWide(kind) ? "wide-pop" : "course-pop"}`;
function coursePop(kind) {
  const c = state.course;
  if (kind === "level") return `<div class="pop-list">${LEVELS.map(([id, name]) => `<button class="pop-item" data-act="cp-set-level" data-v="${id}" aria-current="${c.level === id}"><span class="pi-main"><b>${name}</b><small>${SUBJECTS[id].length} subjects</small></span>${c.level === id ? icon("check") : ""}</button>`).join("")}</div>`;
  const levelTabs = kind === "menu" || (kind === "panel" && state.nav.subjects === "boxes");   // (nested boxes choose the level first)
  const lv = kind === "subject" ? c.level : levelTabs ? state.cpLevel || c.level : "";
  const top = `${levelTabs ? tabs(LEVELS.map(([id, name, short]) => [id, short, "", name]), lv, "cp-level", "choice cp-levels") : ""}${state.nav.filter === "on"
    ? `<label class="field search">${icon("search")}<span class="sr">Find a subject</span><input id="cp-q" type="search" placeholder="Find a subject" value="${esc(state.cpQuery)}" autocomplete="off" enterkeyhint="go"></label>` : ""}`;
  return `${top ? `<div class="cp-top">${top}</div>` : ""}<div class="cp-body" data-kind="${kind}" data-level="${lv}">${cpBody(kind, lv)}</div>`;
}
function cpEntry(s, lv) {                                  // a subject: one button (a level chosen), or its levels as buttons (the panel)
  const c = state.course, star = state.nav.top === "starred"
    ? `<button class="iconbtn cp-star" data-act="cp-star" data-subject="${esc(s)}" aria-pressed="${state.starred.has(s)}" aria-label="${state.starred.has(s) ? "Unstar" : "Star"} ${esc(s)}" title="${state.starred.has(s) ? "Starred" : "Star this subject"}">${icon(state.starred.has(s) ? "starfill" : "star")}</button>` : "";
  if (!lv) return `<div class="cp-row cp-row-lv"><span class="cp-sname">${esc(s)}</span><span class="cp-chips">${LEVELS.map(([id, name, short]) => offered(s, id)
      ? `<button class="cp-chip" data-act="cp-pick" data-level="${id}" data-subject="${esc(s)}" aria-current="${c.level === id && c.subject === s}" title="${esc(`${name} ${s}`)}" data-has="${hasQuestions({ level: id, subject: s })}">${esc(short)}</button>`
      : `<span class="cp-chip none" aria-hidden="true"></span>`).join("")}</span>${star}</div>`;
  const cur = c.level === lv && c.subject === s, has = hasQuestions({ level: lv, subject: s });
  return `<div class="cp-row"><button class="pop-item cp-item" data-act="cp-pick" data-level="${lv}" data-subject="${esc(s)}" aria-current="${cur}"><span class="pi-main"><b>${esc(s)}</b></span>${has ? `<span class="tag">${DATA.total} questions</span>` : ""}${cur ? icon("check") : ""}</button>${star}</div>`;
}
function cpPill(s, lv) {                                   // a subject in the nested boxes: a compact pill (or a star toggle while choosing)
  const c = state.course, starred = state.starred.has(s);
  if (state.cpStarEdit) return `<button class="cp-pill" data-act="cp-star" data-subject="${esc(s)}" aria-pressed="${starred}" title="${starred ? "Unstar" : "Star"} ${esc(s)}">${icon(starred ? "starfill" : "star")}${esc(s)}</button>`;
  return `<button class="cp-pill" data-act="cp-pick" data-level="${lv}" data-subject="${esc(s)}" aria-current="${c.level === lv && c.subject === s}" data-has="${hasQuestions({ level: lv, subject: s })}" title="${esc(courseName({ level: lv, subject: s }))}">${esc(s)}</button>`;
}
function cpBody(kind, lv) {
  const avail = s => lv ? offered(s, lv) : true;
  const pills = state.nav.subjects === "boxes", q = state.cpQuery.trim().toLowerCase(), entry = s => cpEntry(s, lv);
  if (q) {
    const hits = ALL_SUBJECTS.filter(s => avail(s) && s.toLowerCase().includes(q)).sort();
    return hits.length ? (pills ? `<div class="cp-pills cp-hits">${hits.map(s => cpPill(s, lv)).join("")}</div>` : `<div class="pop-list">${hits.map(entry).join("")}</div>`) : `<p class="hint pop-pad">No subject matches “${esc(state.cpQuery.trim())}”${lv ? ` at ${levelOf(lv)[1]}` : ""}.</p>`;
  }
  const tree = CATALOGUE.map(([area, groups]) => [area, groups.map(([g, ss]) => [g, ss.filter(avail)]).filter(([, ss]) => ss.length)]).filter(([, gs]) => gs.length);
  const groupsHtml = groups => groups.map(([g, ss]) => `<h4 class="cp-sub-h">${esc(g)}</h4><div class="pop-list">${ss.map(entry).join("")}</div>`).join("");
  let body;
  switch (state.nav.subjects) {
    case "az": {
      const ss = ALL_SUBJECTS.filter(avail).sort((a, b) => a.localeCompare(b));
      const letters = [...new Set(ss.map(s => s[0].toUpperCase()))];
      body = `<div class="cp-letters" role="group" aria-label="Jump to a letter">${letters.map(L => `<button class="cp-letter" data-act="cp-letter" data-v="${L}">${L}</button>`).join("")}</div>
        <div class="pop-list">${ss.map((s, k) => (k === 0 || ss[k - 1][0].toUpperCase() !== s[0].toUpperCase() ? `<h4 class="cp-sub-h" id="cp-L-${s[0].toUpperCase()}">${s[0].toUpperCase()}</h4>` : "") + entry(s)).join("")}</div>`;
      break;
    }
    case "boxes":
      body = `<div class="cp-boxes">${tree.map(([area, groups]) => `<section class="cp-box"><h3 class="cp-box-h">${esc(area)}</h3>${groups.map(([g, ss]) =>
        `<div class="cp-sub"><h4 class="cp-sub-h">${esc(g)}</h4><div class="cp-pills">${ss.map(s => cpPill(s, lv)).join("")}</div></div>`).join("")}</section>`).join("")}</div>`;
      break;
    case "steps": {
      const open = tree.find(([area]) => area === state.cpArea);
      body = open
        ? `<div class="cp-step-head"><button class="btn ghost sm" data-act="cp-area" data-v="">${icon("left")}<span class="lbl">All areas</span></button><b>${esc(open[0])}</b></div>${groupsHtml(open[1])}`
        : `<div class="pop-list">${tree.map(([area, groups]) => `<button class="pop-item" data-act="cp-area" data-v="${esc(area)}"><span class="pi-main"><b>${esc(area)}</b><small>${esc(groups.map(g => g[0]).join(", "))}</small></span><span class="count">${groups.reduce((n, g) => n + g[1].length, 0)}</span>${icon("right")}</button>`).join("")}</div>`;
      break;
    }
    case "columns": {
      const sel = tree.find(([area]) => area === (state.cpArea || areaOf(state.course.subject))) || tree[0];
      body = `<div class="cp-cols"><div class="pop-list cp-arealist">${tree.map(([area, groups]) => `<button class="pop-item" data-act="cp-area" data-v="${esc(area)}" aria-current="${area === sel[0]}"><span class="pi-main"><b>${esc(area)}</b></span><span class="count">${groups.reduce((n, g) => n + g[1].length, 0)}</span></button>`).join("")}</div>
        <div class="cp-colbody">${groupsHtml(sel[1])}</div></div>`;
      break;
    }
    default:                                               // grouped
      body = tree.map(([area, groups]) => `<section class="cp-group"><h3 class="cp-area-h">${esc(area)}</h3>${groupsHtml(groups)}</section>`).join("");
  }
  return cpShortcuts(lv, entry) + body;
}
function cpShortcuts(lv, entry) {
  if (state.nav.top === "recent") return state.recent.length ? `<div class="cp-short"><h4 class="cp-sub-h">Recent</h4><div class="chips">${state.recent.map(r =>
    `<button class="chip" data-act="cp-pick" data-level="${r.level}" data-subject="${esc(r.subject)}">${esc(courseName(r, true))}</button>`).join("")}</div></div>` : "";
  if (state.nav.top === "starred") {
    const ss = [...state.starred].filter(s => !lv || offered(s, lv));
    if (state.nav.subjects === "boxes")                    // (the pills have no room for stars: a Choose mode turns them into star toggles)
      return `<div class="cp-short"><div class="cp-short-head"><h4 class="cp-sub-h">Starred</h4>${btn(state.cpStarEdit ? "Done" : "Choose subjects", state.cpStarEdit ? "check" : "star", { kind: "ghost", sm: true, attrs: 'data-act="cp-star-edit"' })}</div>
        ${state.cpStarEdit ? `<p class="hint">Tap subjects below to star or unstar them.</p>` : ss.length ? `<div class="cp-pills">${ss.map(s => cpPill(s, lv)).join("")}</div>` : `<p class="hint">Star the subjects you teach or take to keep them here.</p>`}</div>`;
    return `<div class="cp-short"><h4 class="cp-sub-h">Starred</h4>${ss.length ? `<div class="pop-list">${ss.map(entry).join("")}</div>` : `<p class="hint">Star the subjects you teach or take to keep them here.</p>`}</div>`;
  }
  return "";
}
function refillCourse() {                                  // (the body only, so the filter box keeps its focus)
  const b = $(".cp-body");
  if (b) { b.innerHTML = cpBody(b.dataset.kind, b.dataset.level); setActiveNav(); }
}

const pageItem = p => { const [, l] = pageLabel(p);
  return `<a class="pop-item" href="#" data-go="${p}">${icon(p)}<span class="pi-main"><b>${l}</b><small>${PAGE_NOTES[p]}</small></span>${p === "build" ? count() : ""}</a>`; };
const groupPop = g => `<div class="pop-list">${groupPages(g).map(p => p === "library" && state.nav.saved === "menu" ? ["papers", "mine"].map(pageItem).join("") : pageItem(p)).join("")}</div>`;
function trayPop() {
  const ids = state.basket;
  return `<div class="tray-head"><b>Your paper</b><span class="dim">${plural(ids.length, "question")} · ${marksOf(ids)} marks</span></div>
    <div class="pop-list">${ids.map(id => `<div class="tray-row"><b>${esc(shortLabel(BY_ID[id]))}</b><span class="tray-sum">${esc(BY_ID[id].summary_clean)}</span><span class="dim">${BY_ID[id].marks}</span>${iconbtn("x", "Remove", `data-act="tray-remove" data-id="${id}"`)}</div>`).join("")
      || `<p class="hint pop-pad">No questions yet. Add them from Browse.</p>`}</div>
    <div class="tray-foot">${btn("Clear", "", { kind: "ghost", sm: true, attrs: `data-act="tray-clear" ${ids.length ? "" : "disabled"}` })}${btn("Open the paper", "build", { kind: "primary", sm: true, attrs: 'data-go="build"' })}</div>`;
}
function settingsPop() {
  const t = document.documentElement.dataset.theme || "system";
  return `<div class="pop-pad stack"><span class="fgroup-title">Theme</span>${tabs([["light", "Light"], ["dark", "Dark"], ["system", "System"]], t, "set-theme", "full choice")}
      <span class="hint">More themes come later.</span>
      <span class="fgroup-title">Question size</span><div class="row between"><span>${Math.round(state.zoom * 100)}% of the printed size</span>
      <span class="stepper">${iconbtn("minus", "Smaller", 'data-act="zoom" data-d="-1"')}${iconbtn("plus", "Larger", 'data-act="zoom" data-d="1"')}</span></div></div>
    ${state.nav.tools === "both" && state.mode !== "phone" ? "" : `<div class="pop-list pop-sep"><button class="pop-item" data-act="help">${icon("help")}<span class="pi-main"><b>Help</b></span></button>
      <button class="pop-item" data-act="about">${icon("info")}<span class="pi-main"><b>About this site</b></span></button></div>`}`;
}

// ---------- page parts ----------
function pagehead(title, sub, actions = "", { crumb = null, titleHtml = null } = {}) {
  return `<header class="pagehead">
    ${crumb ? `<a class="crumb" href="#" data-go="${crumb[0]}">${icon("left")}<span>${esc(crumb[1])}</span></a>` : ""}
    <div class="ph-text">${titleHtml || `<h1 class="ph-title">${esc(title)}</h1>`}${sub ? `<p class="ph-sub">${sub}</p>` : ""}</div>
    <div class="ph-actions">${actions}</div></header>`;
}
const panel = (title, body, { actions = "", cls = "", flush = false } = {}) =>
  `<section class="panel ${cls}">${title ? `<div class="panel-head"><h2 class="panel-title">${title}</h2>${actions}</div>` : ""}<div class="panel-body${flush ? " flush" : ""}">${body}</div></section>`;
const tabs = (items, current, act, cls = "") =>
  `<div class="tabs ${cls}" role="tablist">${items.map(([v, l, ic, title]) => `<button role="tab" data-act="${act}" data-v="${v}" aria-selected="${String(current === v)}" title="${esc(title || l.replace(/<[^>]+>/g, ""))}">${ic ? icon(ic) : ""}<span class="lbl">${l}</span></button>`).join("")}</div>`;
const diff = d => `<span class="diff" data-d="${d}" title="${DIFF_NAMES[d]}"><i></i><i></i><i></i><span class="sr">${DIFF_NAMES[d]}</span></span>`;
const unitTag = (u, long = false) => `<span class="tag unit" data-unit="${u}"><i class="dot"></i>${esc(long ? T.units[u] : UNIT_SHORT[u])}</span>`;
const addBtn = (id, { kind = "", sm = false } = {}) => {
  const inPaper = state.basket.includes(id);
  return `<button class="btn ${kind}${sm ? " sm" : ""} add" data-add="${id}" aria-pressed="${inPaper}" title="${inPaper ? "In paper" : "Add to paper"}">${icon(inPaper ? "check" : "plus")}<span class="lbl">${inPaper ? "In paper" : "Add to paper"}</span></button>`;
};

// ---------- browse ----------
function cardHtml(e) {
  const fam = familyOf(e.id);
  return `<article class="card" data-unit="${e.unit}">
    <button class="card-thumb" data-go="question" data-arg="${e.id}" aria-label="Open ${esc(shortLabel(e))}"><div class="thumb-box" data-thumb="${e.id}"></div></button>
    <div class="card-body">
      <div class="card-ref"><a href="#" data-go="question" data-arg="${e.id}">${esc(shortLabel(e))}</a><span>${e.type === "mcq" ? "Multiple choice" : "Written"}</span><span class="card-marks">${plural(e.marks, "mark")}</span></div>
      <p class="card-summary">${esc(e.summary_clean)}</p>
      <div class="card-tags">${unitTag(e.unit)}<span class="tag">${esc(shortTopic(e.topics[0]))}</span>${fam ? `<span class="tag">${icon("layers")}${fam.members.length} versions</span>` : ""}${diff(e.difficulty)}</div>
    </div>
    <div class="card-foot">${btn("Practise", "practice", { kind: "ghost", sm: true, attrs: `data-act="practise-one" data-id="${e.id}"` })}${addBtn(e.id, { sm: true })}</div>
  </article>`;
}

function checkRow(group, value, text, n, extra = "") {
  return `<label class="check" ${extra}><input type="checkbox" data-f="${group}" value="${value}" ${state.filters[group].has(value) ? "checked" : ""}><span class="box">${icon("check")}</span><span class="check-label">${text}</span><span class="count">${n}</span></label>`;
}
function filtersHtml(shown) {
  const f = state.filters, n = k => v => ENTRIES.filter(e => matches(e, f, k) && v(e)).length;
  const chips = (group, options) => `<div class="chips">${options.map(([v, l, c]) => `<button type="button" class="chip" data-chip="${group}" data-v="${v}" aria-pressed="${f[group].has(v)}">${l}<span class="count">${c}</span></button>`).join("")}</div>`;
  const group = (title, body) => `<section class="fgroup"><h3 class="fgroup-title">${title}</h3>${body}</section>`;
  return `<div class="panel-head"><h2 class="panel-title">Filters</h2>
      ${btn("Clear", "", { kind: "ghost", sm: true, attrs: `data-act="clear-filters" ${activeCount() ? "" : "disabled"}` })}
      ${iconbtn("x", "Close filters", 'data-act="close-filters"', "narrow-only")}</div>
    <div class="panel-body">
      <label class="field search filter-search">${icon("search")}<span class="sr">Search</span><input id="f-q" type="search" placeholder="Search questions" value="${esc(f.q)}" autocomplete="off"></label>
      ${group("Unit", UNITS.map(u => checkRow("units", u, esc(T.units[u]), n("units")(e => e.unit === u), `data-unit="${u}"`)).join(""))}
      ${group("Question type", tabs([["", "All"], ["mcq", "Multiple choice"], ["written", "Written"]], f.type, "type", "choice full"))}
      ${group("Kind", chips("kinds", T.kinds.map(k => [k, KIND_NAMES[k], n("kinds")(e => e.kind === k)])))}
      ${group("Difficulty", chips("diff", [1, 2, 3].map(d => [d, DIFF_NAMES[d], n("diff")(e => e.difficulty === d)])))}
      ${group("Papers", chips("series", SERIES.map(s => [s, SERIES_SHORT[s], n("series")(e => series(e) === s)])))}
    </div>
    <div class="filters-foot narrow-only"><button class="btn primary block" data-act="close-filters"><span class="lbl">Show ${plural(shown, "question")}</span></button></div>`;
}

function activeChips() {
  const f = state.filters, out = [];
  for (const u of f.units) out.push(["units", u, UNIT_SHORT[u]]);
  if (f.type) out.push(["type", f.type, f.type === "mcq" ? "Multiple choice" : "Written"]);
  for (const k of f.kinds) out.push(["kinds", k, KIND_NAMES[k]]);
  for (const d of f.diff) out.push(["diff", d, DIFF_NAMES[d]]);
  for (const s of f.series) out.push(["series", s, SERIES_SHORT[s]]);
  if (f.q.trim()) out.push(["q", f.q, `“${f.q.trim()}”`]);
  return out.map(([g, v, l]) => `<button class="chip removable" data-unchip="${g}" data-v="${esc(v)}" aria-label="Remove ${esc(l)}">${esc(l)}${icon("x")}</button>`).join("");
}

function renderBrowse(main) {
  const list = sorted(ENTRIES.filter(e => matches(e)));
  const actions = `<button class="btn narrow-only" data-act="open-filters" title="Filters">${icon("sliders")}<span class="lbl">Filters</span>${activeCount() ? `<b class="badge">${activeCount()}</b>` : ""}</button>
    <label class="field select"><span class="sr">Sort</span><select id="sort">${[["new", "Newest first"], ["old", "Oldest first"], ["marks", "Most marks"], ["topic", "By unit"]].map(([v, l]) => `<option value="${v}" ${state.sort === v ? "selected" : ""}>${l}</option>`).join("")}</select>${icon("down", "caret")}</label>
    ${tabs([["grid", "Grid", "grid"], ["list", "List", "list"]], state.view, "view", "choice icons-only")}`;
  main.innerHTML = `${pagehead("Browse", `${plural(list.length, "question")} <span class="dim">· a sample of ${ENTRIES.length} from the bank's ${DATA.total}</span>`, actions)}
    <div class="layout side-left browse ${state.filtersOpen ? "filters-open" : ""}">
      <aside class="panel filters" aria-label="Filters">${filtersHtml(list.length)}</aside>
      <div class="scrim narrow-only" data-act="close-filters"></div>
      <section class="results">
        ${activeCount() ? `<div class="active-filters">${activeChips()}${btn("Clear all", "", { kind: "ghost", sm: true, attrs: 'data-act="clear-filters"' })}</div>` : ""}
        <div class="cards" data-view="${state.view}">${list.map(cardHtml).join("") || `<div class="empty"><h2>No questions match</h2><p>Remove a filter to see more.</p>${btn("Clear all filters", "", { attrs: 'data-act="clear-filters"' })}</div>`}</div>
      </section>
    </div>`;
  observeThumbs(main);
}

// ---------- a question ----------
function renderQuestion(main, id) {
  const e = BY_ID[id], q = Q[id];
  if (!e) return go("browse");
  const fam = familyOf(id), parts = leafParts(q), tab = state.tab;
  const actions = `${btn("Edit a copy", "edit", { attrs: 'data-act="edit"' })}${btn("Practise", "practice", { attrs: `data-act="practise-one" data-id="${id}"` })}${addBtn(id, { kind: "primary" })}`;
  const details = `<dl class="details">
      <div><dt>Unit</dt><dd>${unitTag(e.unit, true)}</dd></div>
      <div><dt>Topic</dt><dd>${esc(shortTopic(e.topics[0]))}</dd></div>
      <div><dt>Marks</dt><dd>${e.marks}</dd></div>
      <div><dt>Type</dt><dd>${e.type === "mcq" ? "Multiple choice" : "Written"}</dd></div>
      <div><dt>Kind</dt><dd>${KIND_NAMES[e.kind]}</dd></div>
      <div><dt>Difficulty</dt><dd>${diff(e.difficulty)} ${DIFF_NAMES[e.difficulty]}</dd></div></dl>`;
  const partsBody = `<table class="table"><thead><tr><th>Part</th><th>Topic</th><th class="num">Marks</th></tr></thead><tbody>
      ${parts.map(p => `<tr><td>${label(p.label)}</td><td>${esc(shortTopic(p.meta?.topic || "") || "—")}</td><td class="num">${p.marks}</td></tr>`).join("")}</tbody>
      <tfoot><tr><td colspan="2">Total</td><td class="num">${q.marks}</td></tr></tfoot></table>`;
  main.innerHTML = `${pagehead(longLabel(e), esc(e.summary_clean), actions, { crumb: ["browse", "Browse"] })}
    <div class="layout side-right">
      <section class="qmain">
        <div class="qbar">${tabs([["question", "Question"], ["scheme", q.type === "mcq" ? "Answer" : "Marking scheme"]], tab, "tab")}
          <div class="zoom" role="group" aria-label="Zoom">${iconbtn("zoomout", "Smaller", 'data-act="zoom" data-d="-1"')}<button class="zoomval" data-act="zoom" data-d="0" title="Printed size">${Math.round(state.zoom * 100)}%</button>${iconbtn("zoomin", "Larger", 'data-act="zoom" data-d="1"')}</div></div>
        <div class="desk" id="desk"></div>
      </section>
      <aside class="side">
        ${panel("Details", details)}
        ${parts.length ? panel("Parts", partsBody, { flush: true }) : ""}
        ${e.formulas.length ? panel("Relationships used", `<div class="chips">${e.formulas.map(f => `<span class="tag mono">${esc(f)}</span>`).join("")}</div>`) : ""}
        ${fam ? panel(`Other versions <span class="count">${fam.members.length - 1}</span>`, `<div class="versions">${fam.members.filter(m => m !== id).map(m => `<button class="version" data-go="question" data-arg="${m}"><div class="thumb-box" data-thumb="${m}"></div><span>${esc(shortLabel(BY_ID[m]))}</span></button>`).join("")}</div>`) : ""}
      </aside>
    </div>`;
  const desk = $("#desk", main);
  if (tab === "question") desk.appendChild(sheet(drawQuestion(q)));
  else if (q.type === "mcq") desk.appendChild(html(`<div class="answer-key"><span>Answer</span><b>${esc(e.answer)}</b></div>`));
  else { const s = drawScheme(q); if (s) desk.appendChild(sheet(s, { pad: 14, cls: "scheme-sheet" })); }
  observeThumbs(main);
}

// ---------- practice ----------
function renderPractice(main) {
  const P = state.practice;
  if (P.i >= P.set.length) return renderPracticeDone(main);
  const id = P.set[P.i], e = BY_ID[id], q = Q[id];
  const steps = P.set.map((qid, k) => {
    const st = k === P.i ? "current" : BY_ID[qid].type === "mcq" ? (P.checked[qid] ? (P.chosen[qid] === BY_ID[qid].answer ? "right" : "wrong") : "todo")
      : (P.revealed[qid] ? "done" : "todo");
    return `<button class="step" data-act="step" data-i="${k}" data-state="${st}" aria-label="Question ${k + 1}">${k + 1}</button>`;
  }).join("");
  main.innerHTML = `${pagehead("Practice", `Mixed set · question ${P.i + 1} of ${P.set.length} · ${esc(shortLabel(e))} · ${plural(e.marks, "mark")}`,
                               btn("New set", "shuffle", { attrs: 'data-act="practice-restart"' }))}
    <div class="practice">
      <div class="steps" aria-label="Questions in this set">${steps}</div>
      <div class="desk" id="desk"></div>
      <section class="panel answer" id="answer"></section>
      <div class="practice-nav">${btn("Previous", "left", { attrs: `data-act="practice-prev" ${P.i ? "" : "disabled"}` })}
        <button class="btn primary" data-act="practice-next"><span class="lbl">${P.i === P.set.length - 1 ? "Finish" : "Next question"}</span>${icon("right")}</button></div>
    </div>`;
  $("#desk", main).appendChild(sheet(drawQuestion(q)));
  renderAnswer();
}

function renderAnswer() {
  const P = state.practice, id = P.set[P.i], e = BY_ID[id], q = Q[id], box = $("#answer");
  if (e.type === "mcq") {
    const chosen = P.chosen[id], checked = P.checked[id];
    box.innerHTML = `<div class="panel-head"><h2 class="panel-title">Your answer</h2></div><div class="panel-body">
      <div class="options" role="radiogroup" aria-label="Options">${["A", "B", "C", "D", "E"].map(k => {
        const st = checked ? (k === e.answer ? "right" : k === chosen ? "wrong" : "") : "";
        return `<button class="option" role="radio" data-act="choose" data-v="${k}" aria-checked="${chosen === k}" data-state="${st}" ${checked ? "disabled" : ""}>${k}</button>`;
      }).join("")}</div>
      ${checked ? `<div class="result" data-ok="${chosen === e.answer}">${icon(chosen === e.answer ? "check" : "x")}<span><b>${chosen === e.answer ? "Correct." : "Not quite."}</b> The answer is ${e.answer}.</span></div>`
        : `<div class="row">${btn("Check answer", "", { kind: "primary", attrs: `data-act="check" ${chosen ? "" : "disabled"}` })}<span class="hint">Keys A–E choose, Enter checks</span></div>`}</div>`;
    return;
  }
  if (!P.revealed[id]) {
    box.innerHTML = `<div class="panel-head"><h2 class="panel-title">Marking scheme</h2></div><div class="panel-body">
      <p class="hint">Work it out on paper first, then compare with the scheme.</p>${btn("Show marking scheme", "eye", { kind: "primary", attrs: 'data-act="reveal"' })}</div>`;
    return;
  }
  const parts = leafParts(q), m = P.marks[id] ||= {};
  const total = parts.reduce((s, p) => s + (m[p.label] || 0), 0);
  box.innerHTML = `<div class="panel-head"><h2 class="panel-title">Marking scheme</h2></div><div class="panel-body">
    <div class="desk" id="scheme-desk"></div>
    <h3 class="fgroup-title">Your marks</h3>
    <div class="selfmark">${parts.map(p => `<div class="selfmark-row"><span>${label(p.label)}</span>
        <div class="stepper" role="group" aria-label="Marks for ${label(p.label)}">${iconbtn("minus", "One fewer", `data-act="mark" data-part="${p.label}" data-d="-1" ${m[p.label] ? "" : "disabled"}`)}
          <output>${m[p.label] || 0}</output><span class="dim">/ ${p.marks}</span>${iconbtn("plus", "One more", `data-act="mark" data-part="${p.label}" data-d="1" ${(m[p.label] || 0) < p.marks ? "" : "disabled"}`)}</div></div>`).join("")}
      <div class="selfmark-row total"><span>Total</span><span><b>${total}</b> <span class="dim">/ ${q.marks}</span></span></div></div></div>`;
  const s = drawScheme(q);
  if (s) $("#scheme-desk", box).appendChild(sheet(s, { pad: 14, cls: "scheme-sheet" }));
  fit(box);
}

function renderPracticeDone(main) {
  const P = state.practice;
  const mcq = P.set.filter(id => BY_ID[id].type === "mcq"), written = P.set.filter(id => BY_ID[id].type === "written");
  const right = mcq.filter(id => P.chosen[id] === BY_ID[id].answer).length;
  const got = written.reduce((s, id) => s + Object.values(P.marks[id] || {}).reduce((a, b) => a + b, 0), 0);
  const stat = (l, v, of, note) => panel("", `<div class="stat"><span class="stat-label">${l}</span><span class="stat-value">${v}${of != null ? `<small> / ${of}</small>` : ""}</span><span class="dim">${note}</span></div>`);
  main.innerHTML = `${pagehead("Set finished", "Mixed set", btn("Start a new set", "shuffle", { kind: "primary", attrs: 'data-act="practice-restart"' }))}
    <div class="stats">${stat("Multiple choice", right, mcq.length, "correct")}${stat("Written", got, marksOf(written), "marks, as you marked them")}${stat("Questions", P.set.length, null, `${P.set.filter(id => P.checked[id] || P.revealed[id]).length} answered`)}</div>
    <div class="practice-nav">${btn("Back to question 1", "left", { attrs: 'data-act="step" data-i="0"' })}</div>`;
}

// ---------- paper builder ----------
// The paper as A4 pages, at a glance: Section 1 the multiple-choice questions, Section 2 the written ones with their
// exam answer space; the number, labels and marks in the booklet's places.
function paperItems() {
  const ids = state.basket.filter(id => BY_ID[id]);
  const mcq = ids.filter(id => BY_ID[id].type === "mcq"), written = ids.filter(id => BY_ID[id].type === "written");
  return { mcq, written, all: [...mcq, ...written] };
}

function paginate() {
  const { mcq, written, all } = paperItems();
  const top = PAGE.m + 6, bottom = PAGE.h - PAGE.m - 18;
  const pages = [];
  let page = null, y = 0;
  const newPage = isWritten => { page = { blocks: [], written: isWritten }; pages.push(page); y = top + (isWritten ? 14 : 0); };
  const put = (el, h, opts = {}) => {
    if (!page || (y + h > bottom && y > top + 20)) newPage(opts.written ?? page?.written);
    page.blocks.push({ el, y, h, ...opts });
    y += h;
  };
  const heading = (title, marks) => put(html(`<div class="pg-section"><b>SECTION ${title} — ${marks} marks</b><span>Attempt ALL questions</span></div>`).firstChild, 40);
  let n = 0;
  const place = (id, isWritten) => {
    const q = Q[id], num = ++n, item = all.indexOf(id);
    addMaths(q.maths);
    const left = Math.min(0, ...orderedPieces(q).map(([, p]) => p.x0 || 0));
    for (const [key, piece] of orderedPieces(q)) {
      const el = renderPiece(fillSlots(q, piece, num), q.style, { fill: true });
      const x0 = Math.min(0, piece.x0 || 0);
      Object.assign(el.style, { width: `${Math.ceil(piece.w - x0)}px`, height: `${Math.ceil(piece.h)}px`, marginLeft: `${x0 - left}px` });
      put(el, Math.ceil(piece.h) + 8, { item, written: isWritten });
      const part = (q.parts || []).find(p => p.label === key);
      if (isWritten && part?.marks != null && part.space) put(null, Math.min(part.space, 260), { item, written: isWritten });
    }
    if (!isWritten) y += 14;
  };
  if (mcq.length) { newPage(false); heading(1, mcq.length); mcq.forEach(id => place(id, false)); }
  if (written.length) { newPage(true); heading(2, marksOf(written)); written.forEach(id => place(id, true)); }
  return pages;
}

function renderBuild(main) {
  const { mcq, written, all } = paperItems();
  const pages = all.length ? paginate() : [];
  const row = (id, k) => {
    const e = BY_ID[id];
    return `<div class="crow" data-act="select" data-i="${k}" aria-current="${state.selected === k}">
      <span class="grip" aria-hidden="true">${icon("grip")}</span><span class="cnum">${k + 1}</span>
      <span class="ctext"><b>${esc(shortLabel(e))}</b><span>${esc(e.summary_clean)}</span></span><span class="cmarks">${e.marks}</span>
      <span class="cmove">${iconbtn("up", "Move up", `data-act="move" data-i="${k}" data-d="-1" ${k === 0 || k === mcq.length ? "disabled" : ""}`)}${iconbtn("down", "Move down", `data-act="move" data-i="${k}" data-d="1" ${k === all.length - 1 || k === mcq.length - 1 ? "disabled" : ""}`)}${iconbtn("trash", "Remove", `data-act="remove" data-id="${id}"`)}</span></div>`;
  };
  const contents = `${mcq.length ? `<h3 class="fgroup-title split">Section 1 <span>${mcq.length} marks</span></h3>${mcq.map((id, k) => row(id, k)).join("")}` : ""}
    ${written.length ? `<h3 class="fgroup-title split">Section 2 <span>${marksOf(written)} marks</span></h3>${written.map((id, k) => row(id, mcq.length + k)).join("")}` : ""}
    ${all.length ? "" : `<p class="hint">The paper is empty. Add questions from Browse.</p>`}`;
  const actions = `${btn("Layout", "sliders", { attrs: 'data-act="layout"' })}${btn("Marking scheme", "book", { attrs: 'data-act="todo" data-msg="The scheme beside the pages comes with the builder\'s own design round."' })}${btn("Export PDF", "download", { kind: "primary", attrs: 'data-act="todo" data-msg="PDF export is not part of this prototype."' })}`;
  main.innerHTML = `${pagehead("", `${plural(all.length, "question")} · ${marksOf(all)} marks · ${plural(pages.length, "page")}`, actions,
                              { titleHtml: `<label class="sr" for="paper-title">Paper title</label><input class="ph-title title-input" id="paper-title" value="Class test: waves and electricity">` })}
    <div class="layout side-left builder">
      ${panel("Contents", contents, { cls: "contents", actions: btn("Add", "plus", { kind: "ghost", sm: true, attrs: 'data-go="browse"' }) })}
      <div class="canvas" id="canvas"></div>
    </div>`;
  const canvas = $("#canvas", main);
  pages.forEach((pg, k) => {
    const a4 = document.createElement("div");
    a4.className = "a4";
    Object.assign(a4.style, { width: `${PAGE.w}px`, height: `${PAGE.h}px` });
    for (const b of pg.blocks) {
      if (!b.el) continue;
      const wrap = document.createElement("div");
      wrap.className = "pg-block";
      if (b.item != null) wrap.dataset.item = b.item;
      Object.assign(wrap.style, { left: `${PAGE.m}px`, top: `${b.y}px`, width: `${PAGE.w - 2 * PAGE.m}px` });
      wrap.appendChild(b.el);
      a4.appendChild(wrap);
    }
    const sel = pg.blocks.filter(b => b.item === state.selected);
    if (sel.length) {
      const y0 = sel[0].y - 4, last = sel[sel.length - 1], y1 = last.y + last.h;
      a4.appendChild(html(`<div class="pg-selection" style="top:${y0}px;height:${Math.max(24, y1 - y0 + 4)}px;left:${PAGE.m - 8}px;width:${PAGE.w - 2 * PAGE.m + 16}px"></div>`));
    }
    if (pg.written) a4.appendChild(html(`<div class="pg-marks">MARKS</div>`));
    a4.appendChild(html(`<div class="pg-num">page ${String(k + 1).padStart(2, "0")}</div>`));
    if (k < pages.length - 1) a4.appendChild(html(`<div class="pg-turn">[Turn over</div>`));
    canvas.appendChild(sheet({ el: a4, w: PAGE.w }, { pad: 0, pref: 1.15, cls: "page-sheet" }));
  });
  if (!pages.length) canvas.innerHTML = `<div class="empty"><h2>No questions yet</h2><p>Questions you add in Browse appear here as pages.</p>${btn("Browse questions", "browse", { kind: "primary", attrs: 'data-go="browse"' })}</div>`;
}

// ---------- saved papers, my questions (two pages, or one library page with two tabs) ----------
const papersActions = () => `${btn("Import", "upload", { attrs: 'data-act="todo" data-msg="Import comes with this page\'s own round."' })}${btn("New paper", "plus", { kind: "primary", attrs: 'data-go="build"' })}`;
const mineActions = () => `${btn("Import", "upload", { attrs: 'data-act="todo" data-msg="Import comes with this page\'s own round."' })}${btn("New question", "plus", { kind: "primary", attrs: 'data-act="edit"' })}`;
function papersBody() {
  const rows = SAVED.map(([t, n, m, d], k) => `<div class="lrow"><span class="lrow-icon">${icon("build")}</span>
      <div class="lrow-main"><b>${esc(t)}</b><span class="dim">${plural(n, "question")} · ${m} marks · changed ${d}</span></div>
      <div class="lrow-actions">${btn("Open", "", { sm: true, attrs: k ? 'data-act="todo" data-msg="Prototype: only the first paper opens."' : 'data-go="build"' })}${iconbtn("copy", "Duplicate", 'data-act="todo" data-msg="Prototype"')}${iconbtn("more", "More", 'data-act="todo" data-msg="Prototype"')}</div></div>`).join("");
  return panel("", rows, { cls: "list", flush: true });
}
const mineBody = () => panel("", `<div class="empty"><span class="empty-icon">${icon("edit")}</span><h2>No questions of your own yet</h2>
      <p>Edit any question in the bank and your copy is saved here. The original stays as it is.</p>
      <div class="row center">${btn("Browse questions", "browse", { kind: "primary", attrs: 'data-go="browse"' })}${btn("Start a blank question", "plus", { attrs: 'data-act="edit"' })}</div></div>`);
function renderPapers(main) { main.innerHTML = pagehead("Saved papers", "Kept in this browser. Export a paper to keep a copy or share it.", papersActions()) + papersBody(); }
function renderMine(main) { main.innerHTML = pagehead("My questions", "Kept in this browser.", mineActions()) + mineBody(); }
function renderLibrary(main) {
  const t = state.libTab;
  main.innerHTML = `${pagehead("My library", "Your saved papers and your own questions, kept in this browser.", t === "papers" ? papersActions() : mineActions())}
    <div class="lib-tabs">${tabs([["papers", `Papers <span class="count">${SAVED.length}</span>`], ["mine", `Questions <span class="count">0</span>`]], t, "lib-tab")}</div>
    ${t === "papers" ? papersBody() : mineBody()}`;
}

// ---------- the kit: every component under the current options ----------
function renderKit(main) {
  const names = "The decided structure's components: tonal buttons, rounded corners, tinted panels, compact, segmented, filled inputs.";
  const sec = (title, body, note = "") => `<section class="kit-sec"><h2 class="kit-title">${title}</h2>${note ? `<p class="hint">${note}</p>` : ""}${body}</section>`;
  main.innerHTML = `${pagehead("Kit", names)}
    <div class="kit">
    ${sec("Buttons", `<div class="row">${btn("Add to paper", "plus", { kind: "primary" })}${btn("Edit a copy", "edit")}${btn("Practise", "practice")}${btn("Clear", "", { kind: "ghost" })}${btn("Remove", "trash", { kind: "danger" })}${btn("Disabled", "", { attrs: "disabled" })}</div>
      <div class="row">${btn("Small main", "plus", { kind: "primary", sm: true })}${btn("Small", "copy", { sm: true })}${btn("Small least", "", { kind: "ghost", sm: true })}${iconbtn("zoomin", "Zoom in")}${iconbtn("more", "More")}${iconbtn("trash", "Remove")}</div>`,
      "A page's main action is solid; the others are tonal.")}
    ${sec("Tabs and toggles", `<div class="row">${tabs([["q", "Question"], ["s", "Marking scheme"]], "q", "noop")}</div>
      <div class="row">${tabs([["", "All"], ["mcq", "Multiple choice"], ["written", "Written"]], "", "noop", "choice")}${tabs([["grid", "Grid", "grid"], ["list", "List", "list"]], "grid", "noop", "choice icons-only")}</div>
      <div class="row"><div class="chips"><button class="chip" aria-pressed="true">Calculation<span class="count">4</span></button><button class="chip" aria-pressed="false">Recall<span class="count">3</span></button><button class="chip removable">Electricity${icon("x")}</button></div></div>`)}
    ${sec("Inputs", `<div class="row kit-fields"><label class="field search">${icon("search")}<input type="search" placeholder="Search questions" aria-label="Search"></label>
        <label class="field select"><select aria-label="Sort"><option>Newest first</option><option>Oldest first</option></select>${icon("down", "caret")}</label>
        <label class="field text"><input type="text" value="Class test: waves and electricity" aria-label="Title"></label></div>
      <div class="row"><label class="check"><input type="checkbox" checked><span class="box">${icon("check")}</span><span class="check-label">Our Dynamic Universe</span><span class="count">6</span></label>
        <label class="check"><input type="checkbox"><span class="box">${icon("check")}</span><span class="check-label">Electricity</span><span class="count">4</span></label>
        <label class="switch"><input type="checkbox" checked><span class="track"><i></i></span><span>Exam answer space</span></label></div>`)}
    ${sec("Panels", `<div class="kit-panels">${panel("Details", `<dl class="details"><div><dt>Marks</dt><dd>11</dd></div><div><dt>Type</dt><dd>Written</dd></div><div><dt>Difficulty</dt><dd>${diff(2)} Standard</dd></div></dl>`, { actions: iconbtn("more", "More") })}
        ${panel("Parts", `<table class="table"><thead><tr><th>Part</th><th class="num">Marks</th></tr></thead><tbody><tr><td>(a)(i)</td><td class="num">2</td></tr><tr><td>(a)(ii)</td><td class="num">5</td></tr><tr><td>(b)</td><td class="num">3</td></tr></tbody></table>`, { flush: true })}
        ${panel("", SAVED.slice(0, 2).map(([t, n, m]) => `<div class="lrow"><span class="lrow-icon">${icon("build")}</span><div class="lrow-main"><b>${esc(t)}</b><span class="dim">${plural(n, "question")} · ${m} marks</span></div>${iconbtn("more", "More")}</div>`).join(""), { cls: "list", flush: true })}</div>
      <div class="cards kit-cards" data-view="grid">${cardHtml(BY_ID.modern_2026_p2_q3)}${cardHtml(BY_ID.modern_2026_p1_q20)}</div>`)}
    ${sec("Labels and feedback", `<div class="row">${UNITS.slice(0, 4).map(u => unitTag(u)).join("")}<span class="tag">Gravitation</span><span class="tag">${icon("layers")}3 versions</span>${diff(1)}${diff(2)}${diff(3)}<b class="badge">6</b></div>
      <div class="row"><div class="result" data-ok="true">${icon("check")}<span><b>Correct.</b> The answer is B.</span></div><div class="result" data-ok="false">${icon("x")}<span><b>Not quite.</b> The answer is C.</span></div></div>
      <div class="row"><div class="toast static"><span>Added 2026 P2 Q3 to the paper</span><button class="btn ghost sm"><span class="lbl">Undo</span></button></div>${btn("Show a toast", "", { attrs: 'data-act="toast-demo"' })}${btn("Open a dialog", "", { attrs: 'data-act="dialog-demo"' })}</div>`)}
    ${sec("A menu", `<div class="menu static" role="menu"><button role="menuitem">${icon("practice")}Practise</button><button role="menuitem">${icon("layers")}Show versions</button><button role="menuitem">${icon("copy")}Copy link</button><hr><button role="menuitem" class="danger">${icon("trash")}Remove from paper</button></div>`)}
    </div>`;
  observeThumbs(main);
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

function openDrawer() {
  closePop();
  const layer = $("#layer"), t = document.documentElement.dataset.theme || "system";
  layer.innerHTML = `<div class="scrim-layer drawer-layer" data-close="1"><nav class="drawer" aria-label="Main">${brand()}
    <div class="drawer-sec"><span class="fgroup-title">Course</span>${courseCtl()}</div>
    <div class="pop-list">${allPages().flatMap(p => p === "library" && state.nav.saved === "menu" ? ["papers", "mine"] : [p]).map(pageItem).join("")}</div>
    <div class="drawer-sec drawer-foot"><span class="fgroup-title">Theme</span>${tabs([["light", "Light"], ["dark", "Dark"], ["system", "System"]], t, "set-theme", "full choice")}
      <div class="pop-list"><button class="pop-item" data-act="help">${icon("help")}<span class="pi-main"><b>Help</b></span></button></div></div></nav></div>`;
  layer.firstChild.addEventListener("click", ev => { if (ev.target.dataset.close || ev.target.closest("[data-go]")) layer.innerHTML = ""; });
  setActiveNav();
  layer.querySelector(".pop-item[aria-current='page']")?.focus();
}

// ---------- the options panel (the prototype's own, not part of the design) ----------
const choicesText = () => AXES.map(a => `${a.name}: ${a.choices.find(c => c.id === state.nav[a.id]).name}`).join("; ");
function optsPanel() {
  $("#opts").innerHTML = `<div class="opts-drag" role="separator" aria-orientation="vertical" tabindex="0" aria-label="Drag to change the site's width" title="Drag to change the site's width"><i></i></div>
    <div class="opts-head"><b>${esc(OPTIONS.title)}</b><button class="opts-x" data-act="opts" aria-label="Close options">${icon("x")}</button></div>
    <div class="opts-widths"><span>Site width <b id="opts-w">–</b></span><span class="opts-gap"></span>${[["Phone", 390], ["Tablet", 820], ["Tablet wide", 1024], ["Laptop", 1280]].map(([l, w]) =>
      `<button data-act="opts-width" data-v="${w}" title="${w} px">${l}</button>`).join("")}</div>
    <div class="opts-body">
      <section><h3>Start from</h3><div class="opts-presets">${PRESETS.map(p => `<button data-act="preset" data-v="${p.id}"><b>${esc(p.name)}</b><span>${esc(p.desc)}</span></button>`).join("")}</div></section>
      ${AXES.map(a => `<section><h3>${esc(a.name)}</h3>${a.hint ? `<p>${esc(a.hint)}</p>` : ""}<div class="opts-choices">${a.choices.map(c =>
        `<button data-act="opt" data-axis="${a.id}" data-v="${c.id}" title="${esc(c.desc)}"><b>${esc(c.name)}</b>${c.desc ? `<span>${esc(c.desc)}</span>` : ""}</button>`).join("")}</div></section>`).join("")}
      <section><h3>Tell me what you picked</h3><p>Your choices as text, to paste into the chat.</p><button class="opts-copy" data-act="copy-opts">${icon("copy")}Copy my choices</button><textarea id="opts-text" readonly rows="5" aria-label="Your choices"></textarea></section>
    </div>`;
  syncOpts();
}
function syncOpts() {                                     // (in place, so the panel keeps its scroll position)
  const o = state.nav, preset = PRESETS.find(p => AXES.every(a => p.values[a.id] === o[a.id]));
  for (const b of $$("#opts [data-act=opt]")) b.setAttribute("aria-pressed", String(o[b.dataset.axis] === b.dataset.v));
  for (const b of $$("#opts [data-act=preset]")) b.setAttribute("aria-pressed", String(preset?.id === b.dataset.v));
  $("#opts-text").value = choicesText();
}

function applyOpts() {
  try { localStorage.setItem(STORE, JSON.stringify(state.nav)); } catch {}
  closePop();
  navbar();
  syncOpts();
}

// The panel's width: dragging its edge (or a set width) narrows the site beside it, so every layout can be tried on
// one screen; on a narrow screen the panel covers the site instead.
const OPTS_MIN = 280, SITE_MIN = 320;
function setOptsWidth(w) {
  state.optsW = Math.round(Math.max(OPTS_MIN, Math.min(innerWidth - SITE_MIN, w)));
  document.documentElement.style.setProperty("--opts-w", `${state.optsW}px`);
  try { localStorage.setItem(`${STORE}-w`, state.optsW); } catch {}
}
function dragOpts(ev) {
  const handle = ev.target.closest(".opts-drag");
  if (!handle) return;
  ev.preventDefault();
  handle.setPointerCapture(ev.pointerId);
  document.body.classList.add("opts-dragging");
  const move = e => setOptsWidth(innerWidth - e.clientX);
  const up = () => { handle.removeEventListener("pointermove", move); document.body.classList.remove("opts-dragging"); fit($("#main")); };
  handle.addEventListener("pointermove", move);
  handle.addEventListener("pointerup", up, { once: true });
  handle.addEventListener("pointercancel", up, { once: true });
}
function toggleOpts(open = !state.optsOpen) {
  state.optsOpen = open;
  document.body.classList.toggle("opts-open", open);
  $("#opts").hidden = !open;
  $(".proto-opts").setAttribute("aria-pressed", String(open));
  requestAnimationFrame(() => fit($("#main")));
}

// ---------- routing and actions ----------
function go(page, arg = null) {
  const h = "#" + [page, arg].filter(Boolean).join(".");
  if (location.hash === h) route(); else location.hash = h;
}

function route() {
  const [page = "browse", arg = null] = location.hash.slice(1).split(".");
  const changed = page !== state.page || arg !== state.arg;
  state.page = page || "browse"; state.arg = arg;
  if (changed && page !== "question") state.tab = "question";
  render();
  if (changed) window.scrollTo(0, 0);
}

function render() {
  const main = $("#main");
  state.filtersOpen &&= state.page === "browse";
  document.body.classList.toggle("sheet-open", state.filtersOpen);
  ({ browse: renderBrowse, question: m => renderQuestion(m, state.arg), practice: renderPractice, build: renderBuild,
     papers: renderPapers, mine: renderMine, library: renderLibrary, kit: renderKit }[state.page] || renderBrowse)(main);
  if (!hasQuestions(state.course))
    main.insertAdjacentHTML("afterbegin", `<div class="notice">${icon("info")}<span><b>${esc(courseName())}</b> has no questions in this prototype, so the pages show Higher Physics.</span>${btn("Back to Higher Physics", "", { sm: true, attrs: 'data-act="cp-pick" data-level="higher" data-subject="Physics"' })}</div>`);
  setActiveNav();
  $(".proto-kit").setAttribute("aria-pressed", String(state.page === "kit"));
  fit(main);
}

function cycleTheme() {
  const root = document.documentElement;
  const now = root.dataset.theme || getComputedStyle(root).colorScheme;
  root.dataset.theme = now === "dark" ? "light" : "dark";
}
function setTheme(t) {
  if (t === "system") delete document.documentElement.dataset.theme; else document.documentElement.dataset.theme = t;
}

function toggleBasket(id) {
  const had = state.basket.includes(id);
  state.basket = had ? state.basket.filter(x => x !== id) : [...state.basket, id];
  for (const b of $$(`[data-add="${id}"]`)) {
    b.setAttribute("aria-pressed", String(!had));
    b.title = had ? "Add to paper" : "In paper";
    b.innerHTML = `${icon(had ? "plus" : "check")}<span class="lbl">${had ? "Add to paper" : "In paper"}</span>`;
  }
  setActiveNav();
  if (!had) for (const b of $$(".paper-count")) { b.classList.remove("pulse"); void b.offsetWidth; b.classList.add("pulse"); }
  if ($(".pop .tray-head")) refillPop(trayPop());
  toast(had ? `Removed ${shortLabel(BY_ID[id])} from the paper` : `Added ${shortLabel(BY_ID[id])} to the paper`, () => toggleBasket(id));
}

function setSearch(el) {
  state.filters.q = el.value;
  if (state.page !== "browse") return go("browse");
  render();
  if (el.id === "f-q") { const k = $("#f-q"); k.focus(); k.setSelectionRange(k.value.length, k.value.length); }
}

document.addEventListener("click", ev => {
  const t = ev.target.closest("[data-go],[data-act],[data-add],[data-chip],[data-unchip]");
  if (!t || t.disabled) return;
  if (t.tagName === "A") ev.preventDefault();
  const d = t.dataset, P = state.practice, f = state.filters;
  if (d.go) return go(d.go, d.arg);
  if (d.add) return toggleBasket(d.add);
  if (d.chip) { const v = d.chip === "diff" ? +d.v : d.v; f[d.chip].has(v) ? f[d.chip].delete(v) : f[d.chip].add(v); return render(); }
  if (d.unchip) {
    const g = d.unchip;
    if (g === "type" || g === "q") f[g] = ""; else f[g].delete(g === "diff" ? +d.v : d.v);
    return render();
  }
  switch (d.act) {
    case "opts": return toggleOpts();
    case "opts-width": return setOptsWidth(innerWidth - +d.v);
    case "opt": state.nav[d.axis] = d.v; return applyOpts();
    case "preset": state.nav = { ...PRESETS.find(x => x.id === d.v).values }; return applyOpts();
    case "copy-opts": {
      const area = $("#opts-text");
      const fallback = () => { area.focus(); area.select(); toast("Select the text and copy it"); };
      if (navigator.clipboard?.writeText) navigator.clipboard.writeText(choicesText()).then(() => toast("Copied your choices"), fallback);
      else fallback();
      return;
    }
    case "kit": return go(state.page === "kit" ? "browse" : "kit");
    case "theme": return cycleTheme();
    case "course-menu": return openPop(t, coursePop("menu"), cpClass("menu"));
    case "course-panel": return openPop(t, coursePop("panel"), cpClass("panel"));
    case "course-level": return openPop(t, coursePop("level"), "list-pop");
    case "course-subject": return openPop(t, coursePop("subject"), cpClass("subject"));
    case "cp-level": state.cpLevel = d.v; for (const b of t.parentElement.children) b.setAttribute("aria-selected", String(b === t));
      $(".cp-body").dataset.level = d.v; return refillCourse();
    case "cp-area": state.cpArea = d.v || null; refillCourse(); return $(".cp-body").scrollTo?.(0, 0);
    case "cp-letter": return $(`#cp-L-${d.v}`)?.scrollIntoView({ block: "start", behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
    case "cp-star": state.starred.has(d.subject) ? state.starred.delete(d.subject) : state.starred.add(d.subject); return refillCourse();
    case "cp-star-edit": state.cpStarEdit = !state.cpStarEdit; return refillCourse();
    case "cp-set-level": {
      if (SUBJECTS[d.v].includes(state.course.subject)) { state.course = { ...state.course, level: d.v }; closePop(); navbar(); return render(); }
      state.course = { level: d.v, subject: SUBJECTS[d.v][0] };   // (the subject is not taught at that level: choose one)
      navbar(); render();
      const sub = $("[data-act=course-subject]");
      return sub ? openPop(sub, coursePop("subject"), cpClass("subject")) : closePop();
    }
    case "cp-pick": {
      const was = state.course;
      if (was.level !== d.level || was.subject !== d.subject)
        state.recent = [was, ...state.recent.filter(r => !(r.level === was.level && r.subject === was.subject) && !(r.level === d.level && r.subject === d.subject))].slice(0, 3);
      state.course = { level: d.level, subject: d.subject };
    }
      closePop(); $("#layer").innerHTML = ""; navbar(); return render();
    case "nav-group": return openPop(t, groupPop(d.v), "list-pop");
    case "pages-menu": return openPop(t, `<div class="pop-list">${navPages().flatMap(p => p === "library" && state.nav.saved === "menu" ? ["papers", "mine"] : [p]).map(pageItem).join("")}</div>`, "list-pop");
    case "paper-tray": return openPop(t, trayPop(), "tray-pop");
    case "tray-remove": toggleBasket(d.id); if (state.page === "build") render(); return;
    case "tray-clear": { const was = [...state.basket]; state.basket = []; refillPop(trayPop()); setActiveNav(); if (state.page === "build") render();
      return toast("Cleared the paper", () => { state.basket = was; setActiveNav(); if (state.page === "build") render(); }); }
    case "settings": return openPop(t, settingsPop(), "settings-pop");
    case "set-theme": setTheme(d.v); for (const b of t.parentElement.children) b.setAttribute("aria-selected", String(b === t)); return;
    case "drawer": return openDrawer();
    case "help": closePop(); return toast("Help pages come later");
    case "about": closePop(); return dialog("About this site", "<p>A bank of SQA past-paper questions, drawn as printed, to browse, practise and build papers from. This is a design prototype: only Higher Physics has questions.</p>");
    case "open-filters": state.filtersOpen = true; return render();
    case "close-filters": state.filtersOpen = false; return render();
    case "clear-filters": Object.assign(f, { units: new Set(), type: "", kinds: new Set(), diff: new Set(), series: new Set(), q: "" }); return render();
    case "type": f.type = d.v; return render();
    case "view": state.view = d.v; return render();
    case "tab": state.tab = d.v; return render();
    case "lib-tab": state.libTab = d.v; return render();
    case "zoom": {
      const k = ZOOMS.indexOf(state.zoom);
      state.zoom = +d.d === 0 ? 1 : ZOOMS[Math.max(0, Math.min(ZOOMS.length - 1, k + +d.d))];
      render();
      if ($(".pop.settings-pop")) refillPop(settingsPop());
      return;
    }
    case "practise-one": {
      const k = P.set.indexOf(d.id);
      if (k < 0) P.set.splice(P.i, 0, d.id);
      P.i = k < 0 ? P.i : k;
      return go("practice");
    }
    case "edit": return dialog("Editing comes later", `<p>Editing a question makes your own copy, saved in this browser under My questions. The editor is designed in its own rounds after the pages.</p>`);
    case "layout": return dialog("Paper layout", `<div class="stack">
        <label class="switch"><input type="checkbox" checked><span class="track"><i></i></span><span>Exam answer space</span></label>
        <label class="switch"><input type="checkbox" checked><span class="track"><i></i></span><span>Cover page</span></label>
        <label class="switch"><input type="checkbox"><span class="track"><i></i></span><span>Data sheet and relationships sheet</span></label>
        ${tabs([["s", "Number per section"], ["t", "Number throughout"]], "s", "noop", "choice")}</div>`,
      [["Cancel", "", null], ["Apply", "primary", () => toast("Prototype: layout options are not applied")]]);
    case "todo": return toast(d.msg || "Not part of this prototype");
    case "noop": for (const b of t.parentElement.children) b.setAttribute("aria-selected", String(b === t)); return;   // (the kit's tabs)
    case "dialog-demo": return dialog("Remove 2026 P2 Q3?", `<p>It comes out of this paper, with its answer space and page breaks.</p>`, [["Cancel", "", null], ["Remove", "danger", () => toast("Removed (demo)")]]);
    case "toast-demo": return toast("Added 2026 P2 Q3 to the paper", () => {});
    case "choose": P.chosen[P.set[P.i]] = d.v; return renderAnswer();
    case "check": P.checked[P.set[P.i]] = true; return render();
    case "reveal": P.revealed[P.set[P.i]] = true; return render();
    case "mark": {
      const id = P.set[P.i], m = P.marks[id] ||= {}, part = leafParts(Q[id]).find(p => p.label === d.part);
      m[d.part] = Math.max(0, Math.min(part.marks, (m[d.part] || 0) + +d.d));
      return renderAnswer();
    }
    case "step": P.i = +d.i; return go("practice");
    case "practice-prev": P.i = Math.max(0, P.i - 1); render(); return window.scrollTo(0, 0);
    case "practice-next": P.i += 1; render(); return window.scrollTo(0, 0);
    case "practice-restart": Object.assign(P, { i: 0, chosen: {}, checked: {}, revealed: {}, marks: {} }); P.set.sort(() => Math.random() - 0.5); return go("practice");
    case "select": {
      if (ev.target.closest(".cmove")) return;
      state.selected = +d.i;
      render();
      $(`.pg-block[data-item="${state.selected}"]`)?.scrollIntoView({ behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth", block: "center" });
      return;
    }
    case "move": {
      const { all } = paperItems(), i = +d.i, j = i + +d.d;
      const a = state.basket.indexOf(all[i]), b = state.basket.indexOf(all[j]);
      [state.basket[a], state.basket[b]] = [state.basket[b], state.basket[a]];
      state.selected = j;
      return render();
    }
    case "remove": toggleBasket(d.id); return render();
  }
});

document.addEventListener("input", ev => {
  const t = ev.target;
  if (t.id === "f-q") setSearch(t);
  if (t.id === "cp-q") { state.cpQuery = t.value; refillCourse(); }
});
document.addEventListener("change", ev => {
  const t = ev.target;
  if (t.dataset.f) { const s = state.filters[t.dataset.f]; t.checked ? s.add(t.value) : s.delete(t.value); render(); }
  if (t.id === "sort") { state.sort = t.value; render(); }
});
document.addEventListener("keydown", ev => {
  if (ev.target.id === "cp-q" && ev.key === "Enter") { $(".cp-body [data-act=cp-pick]")?.click(); return; }   // (the first match)
  const P = state.practice, id = P.set[P.i];
  if (state.page === "practice" && BY_ID[id]?.type === "mcq" && !P.checked[id] && !ev.target.closest("input, select, textarea")
      && !ev.ctrlKey && !ev.metaKey && !ev.altKey) {
    const k = ev.key.toUpperCase();
    if (k.length === 1 && "ABCDE".includes(k)) { P.chosen[id] = k; renderAnswer(); return; }
    if (ev.key === "Enter" && P.chosen[id] && !ev.target.closest("button")) { P.checked[id] = true; render(); return; }
  }
  if (ev.key === "Escape") {
    if ($(".pop-layer")) { const a = state.popAnchor; closePop(); a?.focus(); }
    else if ($("#layer").innerHTML) $("#layer").innerHTML = "";
    else if (state.filtersOpen) { state.filtersOpen = false; render(); }
  }
});

// ---------- start ----------
async function start() {
  setMetrics(DATA.metrics);
  for (const w of ["normal", "bold"]) for (const s of ["normal", "italic"]) await document.fonts.load(`${s} ${w} 11px "sqa-font"`);
  try {
    const saved = JSON.parse(localStorage.getItem(STORE) || "null");
    if (saved) for (const a of AXES) if (a.choices.some(c => c.id === saved[a.id])) state.nav[a.id] = saved[a.id];
  } catch {}
  $("#proto").innerHTML = `<span class="proto-title">Navigation bar · the structure as decided · the pages are placeholders</span><span class="proto-mode" id="proto-mode"></span><span class="proto-gap"></span>
    <button class="proto-btn proto-opts" data-act="opts" aria-pressed="false">${icon("sliders")}Options</button>
    <button class="proto-btn proto-kit" data-act="kit" aria-pressed="false">Kit</button>
    <button class="proto-btn" data-act="theme">${icon("moon")}Light / dark</button>`;
  try { setOptsWidth(+localStorage.getItem(`${STORE}-w`) || 340); } catch { setOptsWidth(340); }
  shell();
  state.mode = MODES.find(([min]) => $("#app").clientWidth >= min)[1];
  navbar();
  optsPanel();
  toggleOpts(innerWidth >= 1100);
  $("#opts").addEventListener("pointerdown", dragOpts);
  $("#opts").addEventListener("keydown", ev => {
    if (!ev.target.closest(".opts-drag") || !["ArrowLeft", "ArrowRight"].includes(ev.key)) return;
    ev.preventDefault();
    setOptsWidth(state.optsW + (ev.key === "ArrowLeft" ? 20 : -20));
  });
  addEventListener("resize", () => setOptsWidth(state.optsW));
  let lastY = scrollY;
  addEventListener("scroll", () => {                     // (the plain bar's line, hiding on the way down)
    const y = scrollY, head = $("#navbar");
    head.classList.toggle("scrolled", y > 46);
    if (state.nav.scroll === "hide") {
      const hide = y > lastY + 3 && y > head.offsetHeight + 60 ? true : y < lastY - 3 ? false : null;
      if (hide !== null && hide !== head.classList.contains("nb-hidden")) {
        head.classList.toggle("nb-hidden", hide);
        document.documentElement.style.setProperty("--sticky-top", hide ? "0px" : "var(--nav-h)");
      }
    }
    lastY = y;
    if ($(".pop-layer:not(.as-sheet)")) closePop();
  }, { passive: true });
  addEventListener("hashchange", () => { closePop(); route(); });
  route();
}
start();
