// What the website's pages share: the rendering core's entry points, small helpers, the icons and buttons, short rich
// text (a stated result), page parts that know nothing of the course (a crumb links to a page of the course shown:
// app.js's addressOf), how a question is drawn (its slots filled with the paper's number, labels, marks and option
// letters), toasts and dialogs. The first of the site's scripts (build.py), in their one scope; it starts nothing.
"use strict";
const { setMetrics } = CORE.fontmetrics;
const { addMaths } = CORE.maths;
const { renderPiece } = CORE.piece;
const { closeSpaces } = CORE.frame;
const { renderScheme } = CORE.scheme;
CORE.piece.setSpeech(CORE.speech.speech);                  // (what a screen reader is told of formulas and figures: core/speech.js)

const PRINT = 4 / 3;                                       // CSS px per pt: a question at its printed size
// Qualifications Scotland's wording, carried wherever its questions are reproduced
// (docs/site/overview.md, "Qualifications Scotland's wording and credits"): the foot of a page showing them, the printed papers' covers and ends, the
// marking instructions
const QS_WORDS = "This content is an original creation of Qualifications Scotland. Qualifications Scotland does not promote or endorse the use of any content associated with its reproduction. Copyright © Qualifications Scotland.";
// the start page's, which shows no question: the same sentences, of the site's past-paper content
const SITE_WORDS = "The past-paper questions and marking instructions on this website are an original creation of Qualifications Scotland. Qualifications Scotland does not promote or endorse the use of any content associated with its reproduction. Copyright © Qualifications Scotland.";
// A question of yours copied from the bank's (or from someone's bank file) is no longer the original: a faint line in
// the corner of its sheet, and of its scheme's, says so (drawQuestion and drawScheme give it, sheet places it); a
// paper built lists such questions at its end instead (booklet.js)
const isAdapted = q => !!(q?.derived_from || C.byId[q?.id]?.from);
const ADAPTED = { q: "Modified from an original question © Qualifications Scotland. This version is not the original.",
                  ms: "Modified from original marking instructions © Qualifications Scotland. This version is not the original." };
const NOTE_ROOM = 20;                                      // pt: the sheet's margin under a question with the line in it
// The acknowledgements a question's paper printed for others' material in it (photographs, logos, extracts:
// the index's credits), those of the parts drawn (drawn: the keys of the pieces drawn; a credit naming no part is the
// whole question's): under the question's sheet, off the paper, in Browse and Practice (sheetInto), on a built paper's
// last page (booklet.js)
const CREDITS_HEAD = "Acknowledgement of copyright";
const creditsOf = (q, drawn = null) => (q?.credits || []).filter(c => !c.parts?.length || !drawn || c.parts.some(p => drawn.some(k => k === p || k.startsWith(`${p}.`))));
const creditRef = (c, labelOf = label) => [(c.parts || []).map(labelOf).join(" and "), c.what].filter(Boolean).join(" ");   // "(b) Fig 4A"
// A line for each reference ("(b) Fig 4A", "Supplementary sheet"), named once, its credits running on after it; one
// this short kept on a line of its own, a longer one wrapping as words do (structure.css)
const CREDIT_WHOLE = 48;                                   // characters
function creditsHtml(cs) {
  const byRef = new Map();
  for (const c of cs) { const r = creditRef(c); if (!byRef.has(r)) byRef.set(r, []); byRef.get(r).push(c.text); }
  const one = t => `<span${t.length <= CREDIT_WHOLE ? ' class="whole"' : ""}>${esc(t)}</span>`;
  return `<div class="q-credits"><b>${CREDITS_HEAD}</b>${[...byRef].map(([r, ts]) => `<p>${r ? `<i>${esc(r)}:</i> ` : ""}${ts.map(one).join(" ")}</p>`).join("")}</div>`;
}
const store = {                                            // the browser's storage; a write it refuses (full, blocked) said once a visit
  get(key, fallback = null) { try { const v = localStorage.getItem(`qb-${key}`); return v == null ? fallback : JSON.parse(v); } catch { return fallback; } },
  set(key, value) {                                        // -> whether it was kept
    try { localStorage.setItem(`qb-${key}`, JSON.stringify(value)); return true; }
    catch { if (!this.said && $("#toasts")) { this.said = true; toast("This browser is not saving your practice and settings: its storage is full or blocked", null, "", true); } return false; }
  },
  // A value every tab of the site shares, changed where it stands now, not as this tab last read it (another tab may
  // have written since); `into`, this tab's copy, made the stored value. -> the value stored
  change(key, fallback, fn, into = null) {
    const v = this.get(key, fallback);
    fn(v);
    this.set(key, v);
    if (into) refill(into, v);
    return v;
  },
  // fn(value) when the tab is back (focus): read again, for what another tab wrote meanwhile
  watch(key, fallback, fn) { addEventListener("focus", () => fn(this.get(key, fallback))); },
};
const refill = (obj, from) => { for (const k of Object.keys(obj)) delete obj[k]; Object.assign(obj, from); };   // (an object's contents another's, the object kept)

// ---------- helpers ----------
const $ = (sel, el = document) => el.querySelector(sel);
const $$ = (sel, el = document) => [...el.querySelectorAll(sel)];
const esc = s => String(s ?? "").replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
const html = s => { const t = document.createElement("template"); t.innerHTML = s.trim(); return t.content; };
const plural = (n, w) => `${n} ${w}${n === 1 ? "" : "s"}`;
const sum = (list, f = x => x) => list.reduce((s, x) => s + f(x), 0);
const round2 = v => Math.round(v * 100) / 100;
// a string's hash, for shuffling (a list sorted by the hashes of seed|id): FNV-1a, then murmur3's final mixing, without
// which ids sharing a long prefix ("modern_2025_p1_q…") stay together and a set clusters by paper (Higher
// Physics' 10 questions from 4.3 papers on average, 8.2 mixed, as a true shuffle)
const hashOf = s => {
  let h = 2166136261;
  for (let k = 0; k < s.length; k++) h = Math.imul(h ^ s.charCodeAt(k), 16777619);
  h ^= h >>> 16; h = Math.imul(h, 0x85ebca6b); h ^= h >>> 13; h = Math.imul(h, 0xc2b2ae35); h ^= h >>> 16;
  return h >>> 0;
};
const newSeed = () => crypto.getRandomValues(new Uint32Array(1))[0];   // (a shuffle's seed: another every visit)
const labelOf = k => (/^\p{Nd}+$/u.test(k) ? `${k}.` : `(${k})`);   // one letter of a label as printed: "(a)", a passage's block "1."
const label = key => key.split(".").map(labelOf).join("");   // a part's label as printed: "a.ii" -> "(a)(ii)"
const smooth = () => matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth";
// what a load gives, kept for whoever asks again; one that failed forgotten, so the next asks afresh
const once = (loads, key, load) => {
  if (!loads.has(key)) loads.set(key, load().catch(err => { loads.delete(key); throw err; }));
  return loads.get(key);
};
function saveFile(name, data, type, fallback) {            // (a file to the downloads)
  const a = Object.assign(document.createElement("a"), { href: URL.createObjectURL(new Blob([data], { type })), download: name.replace(/[\\/:*?"<>|]+/g, "").trim() || fallback });
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}
const fileLoads = new Map();                              // (a script or a stylesheet of the site's, the first time it is needed)
const loadFile = (tag, props) => new Promise((ok, fail) => {
  const el = Object.assign(document.createElement(tag), props, { onload: ok, onerror: () => { el.remove(); fail(new Error(`${props.src || props.href} failed to load`)); } });
  document.head.appendChild(el);
});
const loadScript = src => once(fileLoads, src, () => loadFile("script", { src }));
const loadStyle = href => once(fileLoads, href, () => loadFile("link", { rel: "stylesheet", href }));

const ICONS = {
  browse: '<path d="M4 5h9M4 10h6M4 15h5"/><circle cx="15.5" cy="14.5" r="4"/><path d="m18.5 17.5 3 3"/>',
  practice: '<circle cx="12" cy="12" r="8.5"/><circle cx="12" cy="12" r="4.5"/><circle cx="12" cy="12" r="1.2" fill="currentColor" stroke="none"/>',
  build: '<path d="M6 3.5h8l4 4v13H6z"/><path d="M14 3.5v4h4M9 12h6M9 16h6"/>',
  papers: '<path d="M8 3.5h8l3 3v11H8z"/><path d="M5 7v13.5h11"/>',
  mine: '<circle cx="12" cy="8.5" r="3.5"/><path d="M5 20c.8-3.6 3.6-5.5 7-5.5s6.2 1.9 7 5.5"/>',
  search: '<circle cx="11" cy="11" r="6.5"/><path d="m16 16 4.5 4.5"/>',
  full: '<path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/>', fullx: '<path d="M9 4v5H4M15 4v5h5M9 20v-5H4M15 20v-5h5"/>',
  plus: '<path d="M12 5v14M5 12h14"/>', minus: '<path d="M5 12h14"/>', check: '<path d="m5 12.5 4.5 4.5L19 7.5"/>', x: '<path d="M6 6l12 12M18 6 6 18"/>',
  left: '<path d="m14.5 6-6 6 6 6"/>', right: '<path d="m9.5 6 6 6-6 6"/>', down: '<path d="m6 9.5 6 6 6-6"/>', up: '<path d="m6 14.5 6-6 6 6"/>',
  palette: '<path d="M12 3.5a8.5 8.5 0 1 0 0 17c1.2 0 1.8-.8 1.8-1.7 0-.5-.2-.9-.5-1.3s-.5-.8-.5-1.3c0-1 .8-1.7 1.8-1.7h2a3.9 3.9 0 0 0 3.9-3.9c0-3.9-3.8-7.1-8.5-7.1z"/><circle cx="7.8" cy="11" r="1.1" fill="currentColor" stroke="none"/><circle cx="10.5" cy="7.3" r="1.1" fill="currentColor" stroke="none"/><circle cx="15" cy="7.6" r="1.1" fill="currentColor" stroke="none"/>',
  monitor: '<rect x="3.5" y="4.5" width="17" height="11" rx="1.5"/><path d="M9 19.5h6M12 15.5v4"/>',
  sliders: '<path d="M4 7h10M18 7h2M4 17h4M12 17h8"/><circle cx="16" cy="7" r="2"/><circle cx="10" cy="17" r="2"/>',
  zoomin: '<circle cx="11" cy="11" r="6.5"/><path d="m16 16 4.5 4.5M8.5 11h5M11 8.5v5"/>',
  zoomout: '<circle cx="11" cy="11" r="6.5"/><path d="m16 16 4.5 4.5M8.5 11h5"/>',
  eye: '<path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12z"/><circle cx="12" cy="12" r="3"/>',
  subadd: '<path d="M6 4v7a3 3 0 0 0 3 3h10"/><path d="m15.5 10.5 3.5 3.5-3.5 3.5"/>',   // (a sub-part: in under it)
  eyeoff: '<path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12z"/><circle cx="12" cy="12" r="3"/><path d="m4.5 4.5 15 15"/>',
  edit: '<path d="M4 20h4L19 9l-4-4L4 16z"/><path d="m13.5 6.5 4 4"/>',
  grip: '<g fill="currentColor" stroke="none"><circle cx="9" cy="6" r="1.4"/><circle cx="15" cy="6" r="1.4"/><circle cx="9" cy="12" r="1.4"/><circle cx="15" cy="12" r="1.4"/><circle cx="9" cy="18" r="1.4"/><circle cx="15" cy="18" r="1.4"/></g>',
  more: '<g fill="currentColor" stroke="none"><circle cx="6" cy="12" r="1.6"/><circle cx="12" cy="12" r="1.6"/><circle cx="18" cy="12" r="1.6"/></g>',
  download: '<path d="M12 4v11m-4.5-4.5L12 15l4.5-4.5M5 19.5h14"/>',
  print: '<path d="M7 9V3.5h10V9M7 17H4.5V9h15v8H17"/><path d="M7 13.5h10v7H7z"/>',
  upload: '<path d="M12 15V4m-4.5 4.5L12 4l4.5 4.5M5 19.5h14"/>',
  shuffle: '<path d="M4 7h3.5c4 0 5 10 9 10H20M4 17h3.5c1.6 0 2.7-1.6 3.6-3.5M14 9.5c.9-1.4 1.6-2.5 2.6-2.5H20M17.5 4.5 20 7l-2.5 2.5M17.5 14.5 20 17l-2.5 2.5"/>',
  trash: '<path d="M5 7h14M10 7V4.5h4V7M7 7l1 13h8l1-13"/>',
  grid: '<rect x="4" y="4" width="7" height="7" rx="1.5"/><rect x="13" y="4" width="7" height="7" rx="1.5"/><rect x="4" y="13" width="7" height="7" rx="1.5"/><rect x="13" y="13" width="7" height="7" rx="1.5"/>',
  list: '<path d="M9 6h11M9 12h11M9 18h11"/><circle cx="4.5" cy="6" r="1"/><circle cx="4.5" cy="12" r="1"/><circle cx="4.5" cy="18" r="1"/>',
  copy: '<rect x="8" y="8" width="11" height="11" rx="2"/><path d="M5 15V6a1 1 0 0 1 1-1h9"/>',
  heart: '<path d="M19 14c1.49-1.46 3-3.21 3-5.5A5.5 5.5 0 0 0 16.5 3c-1.76 0-3 .5-4.5 2-1.5-1.5-2.74-2-4.5-2A5.5 5.5 0 0 0 2 8.5c0 2.3 1.5 4.05 3 5.5l7 7Z"/>',
  star: '<path d="m12 3.6 2.6 5.3 5.8.8-4.2 4.1 1 5.8L12 16.9l-5.2 2.7 1-5.8-4.2-4.1 5.8-.8z"/>',
  starfill: '<path fill="currentColor" d="m12 3.6 2.6 5.3 5.8.8-4.2 4.1 1 5.8L12 16.9l-5.2 2.7 1-5.8-4.2-4.1 5.8-.8z"/>',
  select: '<rect x="4" y="4" width="16" height="16" rx="3.5"/><path d="m8.5 12.3 2.4 2.4 4.6-5"/>',
  space: '<path d="M4 5h8M4 11h16M4 15.5h16M4 20h16"/>',   // (an answer space: ruled lines under a question's line)
  spacefold: '<path d="M3 10l3-3 3 3 3-3 3 3 3-3 3 3M3 17l3-3 3 3 3-3 3 3 3-3 3 3"/>',   // (Trim Answer Space: jagged lines, as the fold of one trimmed;
  spacefoldoff: '<path d="M3 10l3-3 3 3 3-3 3 3 3-3 3 3M3 17l3-3 3 3 3-3 3 3 3-3 3 3"/><path d="m4.5 3.5 15 17"/>',   //  off: struck through, as eyeoff)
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
  external: '<path d="M13.5 4.5h6v6M19.5 4.5l-8 8M17.5 13.5v5a1 1 0 0 1-1 1h-11a1 1 0 0 1-1-1v-11a1 1 0 0 1 1-1h5"/>',   // (a new tab)
  share: '<circle cx="17.5" cy="5.5" r="2.5"/><circle cx="6.5" cy="12" r="2.5"/><circle cx="17.5" cy="18.5" r="2.5"/><path d="m8.7 10.8 6.6-4M8.7 13.2l6.6 4"/>',
  // (the question editor's)
  text: '<path d="M5 7V5h14v2M12 5v14M9 19h6"/>',
  maths: '<path d="M3.5 13H6l3.5 6.5L14 4.5h6.5"/>',
  picture: '<rect x="3.5" y="5" width="17" height="14" rx="2"/><circle cx="9" cy="10" r="1.6"/><path d="m4.5 17.5 5-5 4 4 2.5-2.5 3.5 3.5"/>',
  redo: '<path d="M15 14l4.5-4.5L15 5"/><path d="M19.5 9.5H9a5 5 0 0 0 0 10h3.5"/>',
  group: '<rect x="3.5" y="3.5" width="17" height="17" rx="2.5" stroke-dasharray="2.5 2.5"/><rect x="7" y="7" width="5.5" height="5.5" rx="1"/><rect x="11.5" y="11.5" width="5.5" height="5.5" rx="1"/>',
  ungroup: '<rect x="3.5" y="3.5" width="7.5" height="7.5" rx="1.2"/><rect x="13" y="13" width="7.5" height="7.5" rx="1.2"/>',
  inside: '<path d="M9 4.5H4.5V9M15 4.5h4.5V9M9 19.5H4.5V15M15 19.5h4.5V15"/><circle cx="12" cy="12" r="2.2"/>',
  reset: '<path d="M4.5 12a7.5 7.5 0 1 0 2.2-5.3L4.5 9"/><path d="M4.5 4.5V9H9"/>',
  magnet: '<path d="M6 4.5v7a6 6 0 0 0 12 0v-7"/><path d="M6 8.5h3.5M14.5 8.5H18M9.5 4.5v7a2.5 2.5 0 0 0 5 0v-7"/>',
  cut: '<circle cx="6.5" cy="17.5" r="2.5"/><circle cx="17.5" cy="17.5" r="2.5"/><path d="M8.3 15.7 17 4.5M15.7 15.7 7 4.5"/>',
  paste: '<rect x="5.5" y="5" width="13" height="15.5" rx="2"/><path d="M9 5V3.5h6V5M9 11h6M9 15h4"/>',
  dup: '<rect x="8" y="8" width="11" height="11" rx="2"/><path d="M5 15V6a1 1 0 0 1 1-1h9M13.5 11v5M11 13.5h5"/>',
  alignl: '<path d="M4.5 3.5v17M8 7.5h10M8 14.5h6"/>', alignr: '<path d="M19.5 3.5v17M6 7.5h10M10 14.5h6"/>',
  alignc: '<path d="M12 3.5v17M6 7.5h12M8.5 14.5h7"/>', alignt: '<path d="M3.5 4.5h17M7.5 8v10M14.5 8v6"/>',
  alignb: '<path d="M3.5 19.5h17M7.5 6v10M14.5 10v6"/>', alignm: '<path d="M3.5 12h17M7.5 6v12M14.5 8.5v7"/>',
};
const icon = (name, cls = "") => `<svg class="icon ${cls}" viewBox="0 0 24 24" aria-hidden="true">${ICONS[name] || ""}</svg>`;
// a button: kind "" (other actions), "primary" (the page's main one), "ghost" (least), "danger"; its text its tip, unless
// attrs give a title; a forward arrow after its word, on the side it goes (Next ›, Start ›)
const btn = (text, ic, { kind = "", attrs = "", sm = false } = {}) => {
  const i = ic ? icon(ic) : "", l = `<span class="lbl">${esc(text)}</span>`;
  return `<button class="btn ${kind}${sm ? " sm" : ""}" ${attrs}>${ic === "right" ? l + i : i + l}</button>`;
};
const iconbtn = (ic, text, attrs = "", cls = "") => `<button class="iconbtn ${cls}" aria-label="${esc(text)}" title="${esc(text)}" ${attrs}>${icon(ic)}</button>`;
// − what it shows +: each button the attributes, its data-d the step; less and more as [name, allowed]; in a span of
// cls (none: the three alone, in the caller's row)
const stepper = (attrs, shown, [less, lessOk = true], [more, moreOk = true], cls = "stepper", step = 1) => {
  const b = (ic, name, d, ok) => iconbtn(ic, name, `${attrs} data-d="${d}" ${ok ? "" : "disabled"}`);
  const inner = `${b("minus", less, -step, lessOk)}${shown}${b("plus", more, step, moreOk)}`;
  return cls ? `<span class="${cls}">${inner}</span>` : inner;
};
// an item of a pop-up's list (a ⋯ menu): its icon and words, greyed where not allowed, red where it destroys
const popItem = (attrs, l, ic, { ok = true, danger = false } = {}) =>
  `<button class="pop-item${danger ? " danger" : ""}" ${attrs} ${ok ? "" : "disabled"}>${icon(ic)}<span class="pi-main"><b>${l}</b></span></button>`;

// a part's letter at its depth, as the papers number them: (a), (i), (A); partNamer(labels), as a question's parts letter
// each level (its first label there: an either/or's A and B, Higher Philosophy's (i) at the top), the house's where it
// has none
const ROMAN = ["i", "ii", "iii", "iv", "v", "vi", "vii", "viii", "ix", "x", "xi", "xii"];
const LETTERING = { a: k => String.fromCharCode(97 + k), i: k => ROMAN[k] || String(k + 1), A: k => String.fromCharCode(65 + k),
                    I: k => (ROMAN[k] || String(k + 1)).toUpperCase(), 1: k => String(k + 1) };
const partName = (depth, k) => LETTERING[["a", "i", "A"][depth] || "A"](k);
function partNamer(labels) {                               // (a level's first label: "i" and "I" can only be roman there)
  const kind = l => ROMAN.includes(l) ? "i" : ROMAN.includes(l?.toLowerCase()) && l === l.toUpperCase() && l !== "V" && l !== "X" ? "I"
    : /^[a-z]$/.test(l) ? "a" : /^[A-Z]$/.test(l) ? "A" : /^\d+$/.test(l) ? "1" : null;
  const own = {};
  for (const l of labels) { const path = l.split("."), d = path.length - 1; if (!(d in own)) own[d] = kind(path[d]); }
  return (depth, k) => own[depth] ? LETTERING[own[depth]](k) : partName(depth, k);
}
// a day as the pages say it: "today", "yesterday", "Tue 24 Nov" (its year when not this one); with time, "today at 16:48"
function dayWord(t, time) {
  const d = new Date(t), now = new Date(), ago = Math.round((new Date(now.toDateString()) - new Date(d.toDateString())) / 864e5);
  const day = ago === 0 ? "today" : ago === 1 ? "yesterday"
    : d.toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short", ...(d.getFullYear() === now.getFullYear() ? {} : { year: "numeric" }) });
  return time && ago < 2 ? `${day} at ${d.toTimeString().slice(0, 5)}` : day;
}
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));   // (lo when hi is under it)
// an undo history's two lists: a change keeps the state before it (at most `most` kept; what was undone dropped, unless
// kept), and a step moves the state now onto one list and returns the other's last (null: nothing there)
function undoKeep(back, ahead, before, most, keepAhead = false) { back.push(before); if (back.length > most) back.shift(); if (!keepAhead) ahead.length = 0; }
const undoMove = (from, to, now) => { if (!from.length) return null; to.push(now); return from.pop(); };
// data from a file or a link (anyone's) taken by its kind: an object that is not a list; a list, else an empty one
const isObj = v => !!v && typeof v === "object" && !Array.isArray(v);
const listOf = v => Array.isArray(v) ? v : [];
const capFirst = s => s && s[0].toUpperCase() + s.slice(1);

// ---------- a short rich text (a part's stated result): runs, typed as text the typing aids' way ----------
// "^" raises and "_" lowers what follows, a signed run of letters and digits or what is in braces ("m s^-2", "R_A",
// "u_{n+1}"; "_" only in a course with formulas: Computing Science's "mysqli_query" is a name), "x10^" is a power of ten;
// "." between digits becomes the paper's "·" where it prints that (middleDot); "$…$" is a formula, its LaTeX kept whole,
// in a course whose questions have formulas (its profile's `formulas`: not Computing Science's "$query")
const hasFormulas = () => C.profile.formulas !== false;
const givenHint = () => `^ for a power: m s^-1${hasFormulas() ? "; _ to lower: R_A; $…$ for a formula" : ""}`;
const SCRIPT_PLAIN = /^[−+-]?[\p{L}\p{N}]+(?:[.·]\p{N}+)?$/u;
const runsText = runs => (runs || []).map((r, i) => {
  if ("tex" in r) return `$${r.tex}$`;
  if (!r.sup && !r.sub) return r.s;
  const bare = SCRIPT_PLAIN.test(r.s) && !/^[\p{L}\p{N}]/u.test(runs[i + 1]?.s ?? "");   // (braces where letters would run on from it)
  return `${r.sup ? "^" : "_"}${bare ? r.s : `{${r.s}}`}`;
}).join("");
function textRuns(text, middleDot = false, formulas = hasFormulas()) {
  if (formulas) return text.split(/(\$[^$]+\$)/).flatMap((t, i) => i % 2 ? [{ tex: t.slice(1, -1).trim() }] : textRuns(t, middleDot, false)).filter(r => r.tex || r.s);
  text = text.replace(/(\d) ?[x×] ?10 ?\^/g, "$1 × 10^");   // ("3 x10^" is "3 × 10" with a raised power)
  if (middleDot) text = text.replace(/(\d)\.(?=\d)/g, "$1·");
  const runs = [], re = new RegExp(`(${hasFormulas() ? "[\\^_]" : "\\^"})(?:\\{([^{}]*)\\}|([−+-]?[\\p{L}\\p{N}]+(?:[.·]\\p{N}+)?))`, "gu");
  let k = 0, m;
  while ((m = re.exec(text))) {
    if (m.index > k) runs.push({ s: text.slice(k, m.index) });
    const script = m[2] ?? m[3];
    runs.push({ s: m[1] === "^" ? script.replace(/-/g, "−") : script, [m[1] === "^" ? "sup" : "sub"]: 1 });
    k = re.lastIndex;
  }
  if (k < text.length) runs.push({ s: text.slice(k) });
  return runs.filter(r => r.s);
}

// ---------- questions drawn by the rendering core ----------
// every object in a frame's objects, and every run of a question's texts with its size (its pieces', its scheme's)
const objectsIn = objs => [...CORE.frame.walk(objs)].map(([o]) => o);
function eachRun(q, fn) {
  const each = (frames, style) => { for (const f of frames) for (const o of objectsIn(f?.objects)) if (o.t === "text") for (const p of o.paras || []) for (const r of p.runs || []) fn(r, r.size ?? o.size ?? style?.size ?? 0); };
  each(Object.values(q.pieces || {}), q.style);
  each([...Object.values(q.ms || {}), q.ms_head], q.ms_style);
}
// a frame drawn, as wide as its piece and as tall as it draws; a piece printing left of its rule reaches past its origin
function sizeFrame(el, piece, left) {
  const x0 = Math.min(0, piece.x0 || 0);
  Object.assign(el.style, { width: `${Math.ceil(piece.w - x0)}px`, height: `${Math.ceil(el.frameHeight)}px`, marginLeft: `${x0 - left}px` });
}
// The paper's own marks go into the slots: the number, part labels, marks and option letters. A number other than the
// printed one keeps the printed one's right edge, as the papers set them (a wider one reaching further left, never into
// the text after it). A mark is its part's (a question without parts, or one marked as a whole, its slot under "q":
// the question's), shown by the steps its slots print ("2,2") while they add up to it.
function fillSlots(q, piece, num, { marks = true, labels = null } = {}) {   // labels: the parts relabelled (the builder)
  const partMarks = Object.fromEntries((q.parts || []).map(p => [p.label, p.marks]));
  const own = part => part === "q" ? q.marks : part != null ? partMarks[part] : q.parts?.length ? null : q.marks;
  let steps = null;
  const st = q.style || {};
  const walk = (objs, key) => objs.map(o => {
    const k = o.t === "group" && o.key ? o.key : key;
    if (o.t === "slot") {
      let run = null, x = o.x;
      if (o.k === "num") {                     // (its printed form where words or a code stand with it: "Question 3", form "Question #")
        const shown = n => (n === "" ? "" : o.form ? CORE.scheme.numberIn(o.form, n) : `${n}.`);
        run = CORE.scheme.numberRun(o, shown(num));
        const was = q.source?.q;
        if (num !== "" && was != null && String(was) !== String(num)) x += CORE.layout.width([{ ...run, s: shown(was) }], st) - CORE.layout.width([run], st);
      }
      else if (o.k === "label") run = { s: labelOf(String(labels?.[o.part] ?? o.part).split(".").pop()), ...(o.i && { i: 1 }) };   // (italic where its letter printed so)
      else if (o.k === "marks" && marks && own(o.part) != null) {
        if (o.steps) steps ??= printedSteps(q);
        run = { s: o.steps && steps[o.part ?? ""] === own(o.part) ? o.steps.join(",") : String(own(o.part)), b: 1 };
      }
      else if (o.k === "key") run = { s: o.key || k || "" };
      return run ? { ...o, x, _fill: run } : o;
    }
    const out = { ...o };
    if (o.children) out.children = walk(o.children, k);
    if (o.cells) out.cells = o.cells.map(c => ({ ...c, children: walk(c.children || [], o.rowkeys?.[c.r] || k) }));
    return out;
  });
  return { ...piece, objects: walk(piece.objects, null) };
}
// the room past a filled frame's column its marks take: 8 pt, a digit's; a wider mark its own (History's "12", "20")
function marksRoom(piece, style) {
  let room = 8;
  for (const o of piece.objects || []) if (o.t === "slot" && o.k === "marks" && o._fill) room = Math.max(room, o.x + CORE.layout.width([o._fill], style) - piece.w);
  return room;
}
// each part's marks as its slots print them by steps or paragraphs ("2,2"; old AH Mathematics 2009 Q12's "1,1", "2",
// "1,1" beside its three paragraphs), summed: NaN where one of its slots prints a plain mark
function printedSteps(q) {
  const out = {};
  for (const p of Object.values(q.pieces || {})) for (const [o] of CORE.frame.walk(p.objects))
    if (o.t === "slot" && o.k === "marks") out[o.part ?? ""] = (out[o.part ?? ""] ?? 0) + (o.steps ? sum(o.steps) : NaN);
  return out;
}
// a question's pieces in reading order, those of parts printed in another's frame (`same`: Higher CS 2021 Q8's (b) in
// (a)'s) drawn with it; framesKept(frames, keep): the parts kept and the frames they are printed in (pieces or ms)
function orderedPieces(q) {
  const order = ["stem", ...(q.parts || []).map(p => p.label)];
  const rank = k => { const i = order.indexOf(k); return i < 0 ? order.length : i; };
  return Object.entries(q.pieces || {}).filter(([, p]) => !p.same).sort((a, b) => rank(a[0]) - rank(b[0]));
}
const framesKept = (frames, keep) => new Set([...keep].flatMap(k => [k, frames?.[k]?.same].filter(Boolean)));
// Where a multiple-choice question prints its options, as {key, box: [x, y, w, h]} in a piece's frame: each option (a
// group), or each row of a table of options, reaching its letter where that is printed beside the table. An option
// whose box runs into another option's (its bounds not told apart: structural formulas set higher and lower than their
// letters) is its letter alone
const overlaps = (a, b, by = 2) => Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x) > by && Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y) > by;
function optionBoxes(objects, style, ox = 0, oy = 0, out = []) {
  for (const o of objects) {
    const x = ox + (o.x || 0), y = oy + (o.y || 0);
    if (o.t === "group") {
      if (o.role !== "option") { optionBoxes(o.children || [], style, x, y, out); continue; }
      const slot = objects.some(b => b !== o && b.role === "option" && overlaps(o, b)) && o.children?.find(c => c.t === "slot" && c.k === "key");
      out.push({ key: o.key, box: slot ? [x + slot.x, y + slot.y, CORE.layout.width([{ s: o.key }], style), (style?.size || 11) * (style?.lf || 1.2)] : [x, y, o.w, o.h] });
    } else if (o.t === "table") {
      const cx = [0], cy = [0];
      for (const w of o.cols) cx.push(cx.at(-1) + w);
      for (const h of o.rows) cy.push(cy.at(-1) + h);
      (o.rowkeys || []).forEach((key, r) => {
        if (!key) return;
        const beside = objects.find(c => c.t === "slot" && c.k === "key" && c.key === key), left = beside ? Math.min(x, ox + beside.x) : x;
        out.push({ key, box: [left, y + cy[r], x + cx.at(-1) - left, o.rows[r]] });
      });
      for (const c of o.cells) optionBoxes(c.children || [], style, x + cx[c.c], y + cy[c.r], out);
    }
  }
  return out;
}
// What a tick box labels (a piece's `ticks`): the words on its own row, "" where it is a picture (its `box` reaches up over
// the picture, where the question's mark or a diagram's numbers label nothing)
function tickWords(piece, { box: [x, , w], at: [, y, , h] }) {
  const words = [];
  for (const [o, ox, oy] of CORE.frame.walk(piece.objects))
    if (o.t === "text" && ox + o.x >= x - 2 && ox + o.x < x + w && oy + o.y >= y - 4 && oy + o.y < y + h)
      words.push(...o.paras.flatMap(p => p.runs.map(r => r.s || "")));
  return words.join(" ").replace(/\s+/g, " ").trim();
}
// a tick-box question's answer named as a scheme's table can: its words, or which box it is (a key is never shown)
function tickAnswer(q, key) {
  const pieces = Object.values(q.pieces).filter(p => p.ticks), all = pieces.flatMap(p => p.ticks), i = all.findIndex(t => t.key === key);
  const piece = pieces.find(p => p.ticks.includes(all[i]));
  return piece ? tickWords(piece, all[i]) || `Box ${i + 1} of ${all.length}` : "–";
}
// a question's pieces stacked (no answer space), the number edges in line: {el, w, h, answered, dated}; answer: a
// multiple-choice letter to box in green where it is printed (answered: how many boxes were drawn), wrong: one to box in
// red. pick: each option a button where it is printed, {act, i, chosen}, its data-act and data-i, the letter chosen
// pressed. A tick-box question's options are its piece's `ticks`: each the same, a ✓ drawn in the printed box of the
// one ticked (a button's while it is pressed; else the wrong one chosen, or the answer). keep:
// the parts drawn (their labels, lead-ins among them; null: all); a part kept that uses one left out has that one's
// result stated before it (its `given`, set as a text of the paper's). cut(labels): where parts are left out, a line
// naming them (its words) with Show (q-show: parts shown anyway); null: left out without a word (a thumbnail). shown:
// the parts drawn only because Show brought them back, a like line over them with Hide (q-hide: left out again)
const GIVEN_X = 30, CUT_H = 18;                            // pt: a stated result's left edge (as the builder sets it); a cut's line
const cutBar = (words, word, open, attrs) => html(`<div class="q-cut${open ? " q-shown" : ""}"><span>${esc(words)}</span><button type="button" class="q-cut-show" ${attrs}>${word}</button></div>`).firstChild;
const cutEl = (id, labels, words, act, word) => cutBar(words, word, act === "q-hide", `data-act="${act}" data-id="${esc(id)}" data-labels="${esc(labels.join(" "))}"`);
// A part's stated result (its `given`, runs with formulas among them) drawn as a text of the paper's at x, broken into
// lines at its width (a given has no breaks of its own), in a frame w wide: the pages', the builder's and the editor's.
// Its lines are a new text's, with no printed places, so they are spaced for the formulas on them (a
// fraction): the pitch the tallest pair of lines needs with the paper's leading between them, at least the paper's,
// the first moved down for its own, and the frame as tall as the last one's depth (textBox; a frame's reach counts the
// font's only). A formula with no drawing yet is drawn marked as missing (edTypesetRuns typesets one typed).
function givenFrame(runs, style, w, x = GIVEN_X) {
  const given = { id: "given", t: "text", x, y: 0, w: Math.min(400, w - x), paras: [{ runs }] };
  CORE.rebreak.txReflow(given, style);
  const L = CORE.layout, m = CORE.fontmetrics.getMetrics().Regular, sz = style.size, a = m.ascent / m.upem * sz, d = -m.descent / m.upem * sz;
  const lines = L.place(given, style), ext = lines.map(l => l.runs.reduce(([up, down], { run }) => {   // (each line's ink above and
    const b = "tex" in run && CORE.maths.mathsBox(run, sz);                                            //  below its baseline)
    return b ? [Math.max(up, b.h), Math.max(down, b.d)] : [up, down];
  }, [a, d]));
  if (lines.length) {
    const lead = Math.max(0, style.lf * sz - a - d), pitch = Math.max(style.lf * sz, ...ext.slice(1).map(([up], k) => ext[k][1] + up + lead));
    if (pitch > style.lf * sz + 0.01) given.lf = pitch / sz;
    given.y = Math.max(0, ext[0][0] - L.first(lines[0].runs.map(p => p.run), L.sectionStyle(given, style)));
  }
  return renderPiece({ w, h: given.y + L.textBox(given, style), objects: [given] }, style);
}
function drawQuestion(q, { num = q.source?.q ?? 1, gap = 9, marks = true, answer = null, wrong = null, pick = null, keep = null, cut = null, shown = [] } = {}) {   // (a question of your own made new: no paper, number 1)
  addMaths(q.maths);
  const pieces = orderedPieces(q).filter(([k]) => !k.startsWith("source:")), kept = keep && framesKept(q.pieces, keep), metas = C.byId[q.id]?.parts || q.parts || [];   // (its sources beside it: drawSource)
  const left = Math.min(0, ...pieces.map(([, p]) => p.x0 || 0)), colW = Math.max(...pieces.map(([, p]) => p.w));
  const el = document.createElement("div");
  el.className = "qdraw";
  let w = 0, h = 0, answered = 0, out = [], back = null, drawn = [];
  const line = (labels, words, act, word) => {
    const c = cutEl(q.id, labels, words, act, word);
    Object.assign(c.style, { width: `${Math.ceil(colW)}px`, height: `${CUT_H}px`, marginLeft: `${-left}px`, marginBottom: `${gap}px` });
    el.appendChild(c);
    h += CUT_H + gap;
  };
  const cutLine = () => {                                  // (the parts left out since the last one drawn)
    if (cut && out.length) line(out, cut(out), "q-show", "Show");
    out = [];
  };
  const keys = pieces.map(([k]) => k), isDrawn = k => !kept || k === "stem" || kept.has(k);
  const frames = kept ? carrySlots(q.pieces, keys, isDrawn, keep) : q.pieces;   // ("(b)" of "(b) (i) …" left out: on (ii)'s line)
  pieces.forEach(([key], i) => {
    const piece = frames[key];
    if (!isDrawn(key)) { out.push(key); return; }
    cutLine();
    if (cut && shown.includes(key) && !back?.includes(key)) {   // (a run of parts shown anyway: one line over them all)
      back = [];
      for (let j = i; j < pieces.length && shown.includes(pieces[j][0]); j++) back.push(pieces[j][0]);
      line(back, `${cut(back)}, shown anyway`, "q-hide", "Hide");
    }
    const meta = kept && metas.find(m => m.label === key);
    if (meta?.given && (meta.depends_on || []).some(d => !kept.has(d))) {
      const g = givenFrame(meta.given, q.style, piece.w);
      g.classList.add("q-given");
      Object.assign(g.style, { width: `${Math.ceil(piece.w)}px`, height: `${Math.ceil(g.frameHeight)}px`, marginLeft: `${-left}px`, marginBottom: `${gap}px` });
      el.appendChild(g);
      h += Math.ceil(g.frameHeight) + gap;
    }
    drawn.push(key);
    const closed = closeSpaces(noMoreLines(piece, q.style));   // (the answer space inside it closed, as its own is; a page only a built paper has not named)
    const fills = fillSlots(q, closed, num, { marks }), p = renderPiece(fills, q.style, { fill: true });
    if (answer || wrong || pick) (piece.ticks || optionBoxes(closed.objects, q.style)).forEach(({ key, box: [x, y, bw, bh], at }, k) => {
      const place = el => { Object.assign(el.style, { left: `${x - 4}px`, top: `${y - 2.5}px`, width: `${bw + 8}px`, height: `${bh + 5}px` }); p.frame.appendChild(el); };
      if (key === answer || key === wrong) {
        const box = document.createElement("div");
        box.className = key === answer ? "answer-box" : "answer-box wrong";
        place(box);
        if (key === answer) answered++;
      }
      if (pick) {
        const b = document.createElement("button");
        Object.assign(b, { type: "button", className: "q-opt" });
        Object.assign(b.dataset, { act: pick.act, i: pick.i, v: key });
        b.setAttribute("aria-label", at ? `Tick: ${tickWords(piece, { box: [x, y, bw, bh], at }) || `box ${k + 1}`}` : `Option ${key}`);
        b.setAttribute("aria-pressed", String(key === pick.chosen));
        place(b);
      }
      if (at) {
        const tick = html(`<span class="q-tick${!pick && key === (wrong ?? answer) ? " on" : ""}">${icon("check")}</span>`).firstChild;
        Object.assign(tick.style, { left: `${at[0]}px`, top: `${at[1]}px`, width: `${at[2]}px`, height: `${at[3]}px` });
        p.frame.appendChild(tick);
      }
    });
    sizeFrame(p, piece, left);
    p.style.marginBottom = `${gap}px`;
    p.dataset.key = key;                                   // (which piece: the builder's preview outlines a part's)
    el.appendChild(p);
    w = Math.max(w, piece.w - left + marksRoom(fills, q.style));   // (the marks reach a little past the column)
    h += Math.ceil(p.frameHeight) + gap;
  });
  cutLine();
  el.style.width = `${w}px`;
  return { el, w, h, answered, note: isAdapted(q) ? "q" : null, credits: creditsOf(q, drawn), dated: C.byId[q.id]?.dated_note };
}
// a question's source ("source:B": History's) drawn alone, as the panel beside the question shows it
function drawSource(q, key) {
  addMaths(q.maths);
  const piece = q.pieces[key], x0 = Math.min(0, piece.x0 || 0), el = document.createElement("div"), p = renderPiece(piece, q.style, { fill: true });
  el.className = "qdraw";
  Object.assign(p.style, { width: `${Math.ceil(piece.w - x0)}px`, height: `${Math.ceil(p.frameHeight)}px` });
  el.appendChild(p);
  el.style.width = `${piece.w - x0}px`;
  return { el, w: piece.w - x0, h: Math.ceil(p.frameHeight), credits: (q.credits || []).filter(c => c.parts?.includes(key)) };   // (the question's own under it)
}
// parts shown anyway (a cut's Show, until its Hide), over what the filters keep: question id -> their labels, for this
// visit; shownAnyway, those of them the filters would leave out (drawQuestion's shown)
const revealed = new Map();
const withRevealed = (id, keep) => keep && revealed.has(id) ? [...new Set([...keep, ...revealed.get(id)])] : keep;
const shownAnyway = (id, keep) => keep && revealed.has(id) ? [...revealed.get(id)].filter(l => !keep.includes(l)) : [];
document.addEventListener("click", ev => {
  const t = ev.target.closest('[data-act="q-show"], [data-act="q-hide"]');
  if (!t) return;
  const set = revealed.get(t.dataset.id) || new Set();
  for (const l of t.dataset.labels.split(" ")) set[t.dataset.act === "q-show" ? "add" : "delete"](l);
  revealed.set(t.dataset.id, set);
  redraw();                                                // (where it was: the results under a window stay put)
});
// a question or its scheme drawn (drawQuestion's, drawScheme's) on its sheet into a desk: over the sheet, off the paper,
// what has changed since a question's answers were written (its `dated_note`); its credits under the sheet
function sheetInto(desk, d, opts) {
  if (d.dated) desk.insertAdjacentHTML("beforeend", `<div class="q-dated">${icon("info")}<span>${esc(d.dated)}</span></div>`);
  desk.appendChild(sheet(d, opts));
  if (d.credits?.length) desk.insertAdjacentHTML("beforeend", creditsHtml(d.credits));
}
// a multiple-choice question with its answer boxed in green, into a desk (where its options are not marked out in the
// data, its letter under it)
function answeredInto(desk, q, answer, opts = {}) {
  const d = drawQuestion(q, { answer });
  sheetInto(desk, d, opts);
  if (!d.answered) desk.appendChild(answerKey({ answer }));
}
// A question's marking scheme as printed: {el, w, note}. keep, cut and shown as drawQuestion's: the rows of the parts
// kept, a line naming the rows left out with Show, and one over rows shown anyway with Hide. A label
// printed in a row left out, or the question's number, goes on the first row drawn under it, on that row's label's line
// ("(b)" with "(ii)", where "(b) (i)" shared a row). The marking principles for its types of question (a social
// subject's, its set's: rulesOf) are folded into a like line over it, with Show, and drawn
// under that line once shown; a question with no rows of its own (an essay marked by its grid alone) has them open.
// A question's marking principles (its course revision's set: principles.json, app.js loadPrinciples): {set, general,
// types}, each {key ("principle:…"), piece (a frame as a scheme's), style (its scheme style)}; null where its course
// prints none. Drawn as a scheme's rows are (ruleEl)
function rulesOf(q) {
  const P = q.principles, set = P && C.rules?.[P.set];
  if (!set) return null;
  const rule = (key, piece) => ({ key: `principle:${key}`, piece, style: piece.ms_style ?? set.ms_style });
  return { set, general: set.general ? rule("general", set.general) : null,
           types: (P.types || []).map(k => set.types.find(t => t.key === k)).filter(Boolean).map(t => rule(t.key, t)) };
}
const ruleEl = (r, piece = r.piece) => renderScheme({ ms: { [r.key]: piece }, ms_style: r.style, maths: {} }, { fill: true, header: false, num: "", keep: k => k === r.key });
const principlesShown = new Set();                         // (the questions whose principles are shown, for this visit)
function drawScheme(q, keep = null, opts = {}) {
  addMaths(q.maths);
  const types = rulesOf(q)?.types || [], dated = C.byId[q.id]?.dated_note;   // (its types': the general ones are the builder's)
  const bare = types.length > 0 && !CORE.scheme.schemeRows(q).length, d = bare ? null : drawRows(q, keep, opts);
  if (!d && !bare) return d;
  if (!types.length) return { ...d, dated };
  const open = bare || principlesShown.has(q.id), titles = types.map(r => r.piece.title);
  const words = `Marking principles for ${titles.every(Boolean) ? `${titles.map(t => `“${t}”`).join(" and ")} questions` : types.length > 1 ? "these types of question" : "this type of question"}`;
  const bar = bare ? null : cutBar(words, open ? "Hide" : "Show", open, `data-act="q-principles" data-id="${esc(q.id)}" aria-expanded="${open}"`);
  const rules = open ? types.map(r => { const el = ruleEl(r); return [el, schemeLeft([r.piece]), parseFloat(el.style.width)]; }) : [];
  const parts = [...rules, ...d ? [[d.el, d.left, d.w]] : []];   // (each principle, then the scheme, a gap under each)
  const left = Math.min(...parts.map(([, l]) => l)), w = Math.max(...parts.map(([, l, pw]) => pw + l - left)), el = document.createElement("div");
  if (bar) Object.assign(bar.style, { width: `${Math.ceil(w)}px`, height: `${CUT_H}px`, margin: "0 0 6px" });
  for (const [p, l] of parts) Object.assign(p.style, { marginLeft: `${l - left}px`, ...(p !== d?.el && p !== parts.at(-1)[0] && { marginBottom: "12px" }) });
  el.append(...bar ? [bar] : [], ...parts.map(([p]) => p));
  el.style.width = `${w}px`;
  return { el, w, note: d ? d.note : isAdapted(q) ? "ms" : null, dated };
}
// the frames' origin (a frame printing left of its rule reaches further left), as renderScheme lines them up
const schemeLeft = frames => Math.min(0, ...frames.filter(Boolean).map(f => f.x0 || 0));
document.addEventListener("click", ev => {
  const t = ev.target.closest('[data-act="q-principles"]');
  if (!t) return;
  principlesShown[principlesShown.has(t.dataset.id) ? "delete" : "add"](t.dataset.id);
  redraw();
});
// the scheme's rows: {el, w, note, left}, left the origin of el's frames
function drawRows(q, keep, { cut = null, shown = [] }) {
  const S = CORE.scheme, ms = q.ms || {}, note = isAdapted(q) ? "ms" : null;
  if (!keep) {
    const el = renderScheme(q, { fill: true });
    return el && { el, w: parseFloat(el.style.width), note, left: schemeLeft([q.ms_head, ...S.schemeRows(q).map(k => ms[k])]) };
  }
  const all = S.schemeRows(q), kept = new Set(S.schemeRows(q, k => k === "q" || keep.includes(k)));
  if (!kept.size) return null;
  const partsOf = k => Object.keys(ms).filter(j => (ms[j]?.same ?? j) === k);   // (a row's parts: its own and those printed in it)
  const runs = [];                                         // (rows in order, in runs: left out, shown anyway, or kept)
  for (const k of all) {
    const as = !kept.has(k) ? "out" : partsOf(k).some(j => shown.includes(j)) ? "anyway" : "in";
    if (runs.at(-1)?.as === as) runs.at(-1).rows.push(k); else runs.push({ as, rows: [k] });
  }
  const frames = carrySlots(ms, all, k => kept.has(k), keep);
  const r = { ...q, ms: frames }, el = document.createElement("div"), segs = [];
  let first = true;
  for (const run of runs) {
    const parts = run.rows.flatMap(partsOf);
    if (run.as === "out") { if (cut) segs.push(cutEl(q.id, parts, cut(parts), "q-show", "Show")); continue; }
    if (run.as === "anyway" && cut) segs.push(cutEl(q.id, parts, `${cut(parts)}, shown anyway`, "q-hide", "Hide"));
    const rows = new Set(run.rows), seg = renderScheme(r, { fill: true, header: first, ...(!first && { num: "" }), keep: k => rows.has(ms[k]?.same ?? k) });
    if (seg) { seg._left = schemeLeft([first && q.ms_head, ...run.rows.map(k => frames[k])]); segs.push(seg); first = false; }
  }
  const left = Math.min(0, ...segs.map(s => s._left ?? 0)), w = Math.max(...segs.map(s => s._left == null ? 0 : parseFloat(s.style.width) + s._left - left));
  for (const s of segs) {
    if (s._left == null) Object.assign(s.style, { width: `${Math.ceil(w)}px`, height: `${CUT_H}px`, margin: "6px 0" });
    else s.style.marginLeft = `${s._left - left}px`;
    el.appendChild(s);
  }
  el.style.width = `${w}px`;
  return { el, w, note, left };
}
// A label printed in a frame left out ("(b)" of "(b) (i) How many …", (b)(ii) kept), or the question's number, goes on
// the first frame drawn under it, on that frame's own label's line, as the scheme's rows always did (a question's
// pieces, its scheme's rows; the builder's too): the frames, those given a slot copied. One printed in a table's column
// of its own goes in that column of the label's row ("(b)" before "(iii)", not over it). keys: the frames in order; isDrawn(key); keep: the parts kept, lead-ins among them
function carrySlots(frames, keys, isDrawn, keep) {
  const out = { ...frames }, drawn = keys.filter(isDrawn);
  for (const k of keys.filter(k => !isDrawn(k))) for (const [, , s, cell] of schemeSlots(frames[k]?.objects)) {
    if (s.k !== "num" && !(s.k === "label" && keep.includes(s.part))) continue;   // (a label of a part kept, the number)
    const at = keys.indexOf(k), mine = t => t.k === "label" && (s.k === "num" || !!t.part?.startsWith(`${s.part}.`));
    const to = drawn.find(d => keys.indexOf(d) > at && schemeSlots(out[d].objects).some(([, , t]) => mine(t)));
    if (!to || schemeSlots(out[to].objects).some(([, , t]) => t.k === s.k && t.part === s.part)) continue;
    out[to] = structuredClone(out[to]);
    const [list, i, own, ownCell, table] = schemeSlots(out[to].objects).find(([, , t]) => mine(t));
    const { id, ...slot } = s, copy = { ...slot, y: own.y };   // (a copy drawn, not the slot itself)
    if (cell && ownCell && cell.c !== ownCell.c && cell.c < table.cols.length) {   // (its column, in the label's row)
      let into = table.cells.find(x => x.r === ownCell.r && x.c === cell.c);
      if (!into) table.cells.splice(table.cells.indexOf(ownCell), 0, into = { r: ownCell.r, c: cell.c, children: [] });
      (into.children ||= []).push(copy);
    } else list.splice(i, 0, copy);                        // (before that label, read in order: "(b) (ii)")
  }
  return out;
}
function schemeSlots(objs, out = [], cell = null, table = null) {   // a frame's slots, as [the list holding it, its index,
  (objs || []).forEach((o, i) => {                                   //  the slot, the table cell holding it and its table]
    if (o.t === "slot") out.push([objs, i, o, cell, table]);
    schemeSlots(o.children, out, cell, table);
    for (const c of o.cells || []) schemeSlots(c.children, out, c, o);
  });
  return out;
}
// Drawn content (in pt, 1 px = 1 pt) shown at z px per pt: scaled by a transform, its margins giving it the scaled size
// in the page (w, h: its size unscaled). Never CSS zoom: WebKit (Safari, and every browser on an iPad) draws no zoomed
// text below its minimum font size, 9 px, so a question drawn small had text too large for its lines.
function scaleBox(el, z, w = el.offsetWidth, h = el.offsetHeight) {
  Object.assign(el.style, { transformOrigin: "0 0", transform: `scale(${z})`, marginRight: `${w * (z - 1)}px`, marginBottom: `${h * (z - 1)}px` });
  el._z = z;
}
// a white sheet holding drawn content at a scale: `pref` px per pt, fitted down to its container's width (app.js's fit);
// note: a modified question's line (ADAPTED's kind), in the sheet's lower corner, the margin under the content enough for it;
function sheet({ el, w, h = null, note = null }, { pad = 22, pref = null, cls = "" } = {}) {
  const outer = document.createElement("div");
  outer.className = `sheet ${cls}`;
  const inner = document.createElement("div");
  inner.className = "sheet-inner";
  const under = note ? Math.max(pad, NOTE_ROOM) : pad;
  Object.assign(inner.style, { padding: `${pad}px ${pad}px ${under}px`, width: `${w + 2 * pad}px` });
  inner.appendChild(el);
  if (note) inner.insertAdjacentHTML("beforeend", `<div class="q-adapted">${esc(ADAPTED[note])}</div>`);
  outer.appendChild(inner);
  outer.style.setProperty("--sw", w + 2 * pad);             // (its width at a point a pixel: its size in print, structure.css)
  outer._fit = { w: w + 2 * pad, h: h == null ? null : h + pad + under, pref };   // (h: measured when first fitted if not known)
  return outer;
}
// In print a sheet's frames and scheme rows are kept whole on a page (structure.css), but for one taller than a page,
// which would leave a page empty over it and be cut anyway: marked as it goes to print, at the sheet's printed size
const PRINT_ROOM = { w: 703, h: 1031 };                    // (A4 less structure.css's print margins, in CSS px)
addEventListener("beforeprint", () => {
  for (const s of $$(".desk > .sheet")) {
    const z = Math.min(PRINT, PRINT_ROOM.w / s._fit.w);    // (as structure.css's print sizes it)
    for (const p of $$(":is(.qdraw, .scheme) > .piece", s)) p.classList.toggle("pv-tall", p.offsetHeight * z > PRINT_ROOM.h);
  }
});

// ---------- page parts ----------
// crumb: the way back, [page, label] or [null, label, its attributes]; trail: where the page sits, [label, address,
// attributes]…, one without an address its words alone
function pagehead(title, sub, actions = "", { crumb = null, trail = null } = {}) {
  return `<header class="pagehead">
    ${crumb ? `<div class="ph-crumb"><a class="crumb" href="${crumb[0] ? addressOf(crumb[0]) : "#"}" ${crumb[2] || `data-go="${crumb[0]}"`}>${icon("left")}<span>${esc(crumb[1])}</span></a></div>` : ""}
    ${trail ? `<nav class="ph-crumb ph-trail" aria-label="Breadcrumb"><ol>${trail.map(([label, at, attrs]) =>
      `<li>${at ? `<a class="crumb" href="${at}" ${attrs}>${esc(label)}</a>` : `<span>${esc(label)}</span>`}</li>`).join("")}</ol></nav>` : ""}
    <div class="ph-text"><h1 class="ph-title">${esc(title)}</h1>${sub ? `<p class="ph-sub">${sub}</p>` : ""}</div>
    <div class="ph-actions">${actions}</div></header>`;
}
const panel = (title, body, { actions = "", cls = "", flush = false } = {}) =>
  `<section class="panel ${cls}">${title ? `<div class="panel-head"><h2 class="panel-title">${title}</h2>${actions}</div>` : ""}<div class="panel-body${flush ? " flush" : ""}">${body}</div></section>`;
const tabs = (items, current, act, cls = "") =>
  `<div class="tabs ${cls}" role="tablist">${items.map(([v, l, ic, title]) => `<button role="tab" data-act="${act}" data-v="${v}" aria-selected="${String(current === v)}"${title || /icons-only/.test(cls) ? ` title="${esc(title || l.replace(/<[^>]+>/g, ""))}"` : ""}>${ic ? icon(ic) : ""}<span class="lbl">${l}</span></button>`).join("")}</div>`;
const switchHtml = (attrs, on, l) => `<label class="switch"><input type="checkbox" ${attrs} ${on ? "checked" : ""}><span class="track"><i></i></span><span>${l}</span></label>`;
const checkbox = (attrs, labelHtml, extra = "", cls = "") => `<label class="check${cls ? ` ${cls}` : ""}"><input type="checkbox" ${attrs}><span class="box">${icon("check")}</span><span class="check-label">${labelHtml}</span>${extra}</label>`;

// ---------- overlays ----------
// A toast stands clear of a bar a page floats at the screen's foot (the builder's tools, a selection's bar, Practice's
// Start and marks on a phone), else 20 px over the foot (the phone's tabs above it)
const FOOT_BARS = ".bd-corner, .lb-bar, .b-bulkslot, .pr-startrow, .pr-marks-panel, .pr-onefoot";
function toastsClear() {
  const nav = $("#bottomnav"), foot = nav.hidden ? innerHeight : nav.getBoundingClientRect().top;
  const tops = $$(FOOT_BARS).map(b => b.getBoundingClientRect()).filter(r => r.height && r.top < foot && r.bottom > foot - 64).map(r => r.top);
  $("#toasts").style.setProperty("--toast-up", `${tops.length ? Math.max(20, Math.ceil(foot - Math.min(...tops)) + 10) : 20}px`);
}
function toast(msg, undo, label = "Undo", stay = false, more = null) {   // (undo: what its button does; label: its word; stay: until closed;
  const btn = l => `<button class="btn ghost sm"><span class="lbl">${esc(l)}</span></button>`;   //  more: [word, what it does], a second button)
  const t = html(`<div class="toast" role="status"><span>${esc(msg)}</span>${undo ? btn(label) : ""}${more ? btn(more[0]) : ""}${stay ? iconbtn("x", "Close", "", "toast-x") : ""}</div>`).firstChild;
  toastsClear();
  const [b0, b1] = t.querySelectorAll(".btn");
  if (undo) b0.onclick = () => { undo(); t.remove(); };
  if (more) (undo ? b1 : b0).onclick = () => { more[1](); t.remove(); };
  if (stay) { t.querySelector(".toast-x").onclick = () => t.remove(); $("#toasts").appendChild(t); return; }
  $("#toasts").appendChild(t);
  setTimeout(() => t.classList.add("leaving"), 3200);
  setTimeout(() => t.remove(), 3600);
}
// ---------- the keyboard's focus kept: a control redrawn is found again by what it does (its id, or its
// data-act, data-v, data-id…) and focused again; a window gives the focus back to what opened it ----------
const FOCUS_KEYS = ["act", "go", "arg", "v", "id", "d", "i", "k", "f", "key", "part", "add", "tb", "ed", "pt", "dt", "dlg"];
function focusSelector(el) {
  if (!el || el === document.body || !el.tagName) return null;
  if (el.id) return `#${CSS.escape(el.id)}`;
  const keys = FOCUS_KEYS.filter(k => el.dataset?.[k] != null).map(k => `[data-${k}="${CSS.escape(el.dataset[k])}"]`);
  return keys.length ? el.tagName.toLowerCase() + keys.join("") : null;
}
function keepingFocus(root, draw) {                          // (draw replaces what root holds)
  const at = document.activeElement, sel = root && at && root.contains(at) ? focusSelector(at) : null;
  draw();
  if (sel && root.isConnected && !root.contains(document.activeElement)) root.querySelector(sel)?.focus({ preventScroll: true });
}
function keepingCaret(root, draw) {                          // (draw replaces what root holds: the field being typed in found again by its id, its caret kept) -> found?
  const { id, selectionStart: caret } = document.activeElement || {};
  draw();
  const f = id && $(`#${id}`, root);
  if (f) { f.focus(); try { f.setSelectionRange(caret, caret); } catch {} }
  return !!f;
}
// The click a drag ends with, if one comes (straight after it), does nothing: a row let go is not opened, a box not ticked
let dragClick = false;
function dragEnded() { dragClick = true; setTimeout(() => { dragClick = false; }); }
document.addEventListener("click", ev => { if (dragClick) { dragClick = false; ev.preventDefault(); ev.stopImmediatePropagation(); } }, true);
const giveFocusBack = el => { if (el?.isConnected && el !== document.body) el.focus({ preventScroll: true }); };
// Whatever closes a window (#layer: Esc, its buttons, its scrim, a page change), focus goes back to what last had it
// outside the window, never to the body; a page drawn anew takes it on its heading, unless it has put it
// inside itself, so a screen reader says where it is (render)
let focusOutside = null;
document.addEventListener("focusin", ev => { if (!ev.target.closest?.("#layer")) focusOutside = ev.target; });
const layerObs = new MutationObserver(([m]) => {
  const at = document.activeElement;
  if (!m.target.childElementCount && (!at || at === document.body || !at.isConnected)) giveFocusBack(focusOutside);
});
function focusHeading(main) {
  if (main.contains(document.activeElement)) return;
  const h = $("h1", main) || main;
  h.tabIndex = -1;
  h.focus({ preventScroll: true });
}
// A window: its scrim, a click on which closes it (as Esc does #layer's: app.js), and its box, named (name: its words,
// or "#id", the heading inside it that names it); in #layer, or the page's own (into: #app, the bars staying in use
// beside it) -> the box
function openWindow(cls, name, body, close = () => { $("#layer").innerHTML = ""; }, into = $("#layer")) {
  const scrim = html(`<div class="scrim-layer"><div class="dialog ${cls}" role="dialog" aria-modal="true" ${name.startsWith("#") ? `aria-labelledby="${name.slice(1)}"` : `aria-label="${esc(name)}"`}>${body}</div></div>`).firstChild;
  scrim.addEventListener("click", ev => { if (ev.target === scrim) close(); });
  if (into.id === "layer") into.replaceChildren(scrim); else into.appendChild(scrim);
  return scrim.firstChild;
}
function dialog(title, body, actions = [["Close", "primary", null]]) {
  const layer = $("#layer"), opener = document.activeElement, shut = () => { layer.innerHTML = ""; giveFocusBack(opener); };
  const box = openWindow("", "#dlg-title", `<h2 class="dialog-title" id="dlg-title">${esc(title)}</h2><div class="dialog-body">${body}</div>
    <div class="dialog-actions">${actions.map(([l, c], k) => `<button class="btn ${c}" data-dlg="${k}"><span class="lbl">${esc(l)}</span></button>`).join("")}</div>`, shut);
  box.addEventListener("click", ev => { const b = ev.target.closest("[data-dlg]"); if (b) { shut(); actions[+b.dataset.dlg][2]?.(); } });
  box.querySelector("[data-dlg]")?.focus();
}
// A window asking for a name (Rename): Enter or Rename keeps it, done(the words typed)
function askName(title, what, value, max, done, hint = "") {
  dialog(title, `<label class="field wide"><span class="sr">${esc(what)}</span><input type="text" id="dlg-name" maxlength="${max}" value="${esc(value)}" autocomplete="off"></label>${hint}`,
    [["Cancel", "", null], ["Rename", "primary", () => done(input.value)]]);
  const input = $("#dlg-name");
  input.onkeydown = ev => { if (ev.key === "Enter") { ev.preventDefault(); $("#layer").innerHTML = ""; done(input.value); } };
  input.focus(); input.select();
}
// Tab kept inside a window (the last one opened, over any other), from its last control to its first and back
const FOCUSABLE = 'a[href], button:not(:disabled), input:not(:disabled), select:not(:disabled), textarea:not(:disabled), [tabindex]:not([tabindex="-1"]), [contenteditable="true"]';
document.addEventListener("keydown", ev => {
  if (ev.key !== "Tab") return;
  const win = $$('[aria-modal="true"]').at(-1), stops = win ? $$(FOCUSABLE, win).filter(el => el.getClientRects().length) : [];
  if (!stops.length) return;
  const at = document.activeElement, end = ev.shiftKey ? stops[0] : stops.at(-1);
  if (win.contains(at) && at !== end) return;
  ev.preventDefault();
  (ev.shiftKey ? stops.at(-1) : stops[0]).focus();
});
function copyText(text) {                                  // a link to the clipboard (or a word on copying it by hand)
  if (navigator.clipboard?.writeText) navigator.clipboard.writeText(text).then(() => toast("Link copied"), () => toast("Copying failed. Copy the link from the box."));
  else toast("Copying failed. Copy the link from the box.");
}
