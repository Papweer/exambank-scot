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
// What a person types in a script the papers' fonts lack is in the site's own Urdu and Chinese fonts (SITE.typed), each
// cut a face of every family of the papers', on its unicode-range: listed the first time such text is met, after which
// the browser fetches the cuts it draws from
const TYPED = /[\p{Script=Arabic}\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Bopomofo}]/u;
const typedFaces = () => once(fileLoads, "typed", async () => {
  const cuts = await (await fetch(SITE.typed.faces)).json();
  for (const [unicodeRange, ...files] of cuts) for (const [i, url] of files.entries()) for (const family of ["font", "scheme", "code", "serif"]) for (const style of ["normal", "italic"])
    document.fonts.add(new FontFace(`sqa-${family}`, `url("${url}") format("woff2")`, { weight: i ? "bold" : "normal", style, unicodeRange }));
});
const typedIn = async el => { if (TYPED.test(el.textContent)) await typedFaces().then(() => el.offsetHeight, () => {}); };   // (laid out: the browser asks for its cuts)
const otherPen = document.createElement("canvas").getContext("2d"), otherWidths = new Map(), otherAsked = new Set();
let otherWaiting = 0, otherAgain = () => {};               // (the editor's: its texts laid out again once their font is in)
function otherLoad(font, s) {
  const fresh = [...s].filter(c => TYPED.test(c) && !otherAsked.has(font + c));
  if (!fresh.length) return;
  for (const c of fresh) otherAsked.add(font + c);
  otherWaiting++;
  typedFaces().then(() => document.fonts.load(font, s)).then(() => true, () => false).then(ok => {   // (not in: the device's own font stays)
    if (--otherWaiting || !ok) return;
    otherWidths.clear();
    otherAgain();
  });
}
CORE.layout.setOtherWidth((s, face, sz) => {               // (at 100 px: a small size's widths are rounded in some browsers)
  const font = `${/Italic/.test(face) ? "italic " : ""}${/Bold/.test(face) ? "bold " : ""}100px sqa-${/^(?:Code|Serif|Scheme)/.exec(face)?.[0].toLowerCase() || "font"}`, key = `${font}|${s}`;
  if (!otherWidths.has(key)) { otherLoad(font, s); otherPen.font = font; otherWidths.set(key, otherPen.measureText(s).width / 100); }
  return otherWidths.get(key) * sz;
});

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
// whole question's): under the question's sheet, off the paper, in its frame (sheetInto), on a built paper's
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
// a printed page's rules as SVG strokes (each path's data in pt from the parent's corner, the stroke centred on it): a
// thin border is drawn in whole pixels before the page is scaled, so scaled down it can vanish, where a stroke is smoothed
const rulesSvg = (d, sw = 0.5, cls = "") => `<svg class="bd-rules${cls && ` ${cls}`}" aria-hidden="true">${[d].flat().map(p => `<path d="${p}" fill="none" stroke="#000" stroke-width="${sw}" stroke-linecap="square"/>`).join("")}</svg>`;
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

// a Phosphor icon (@phosphor-icons/core, regular: filled shapes on 256 units), drawn as heavy as the others
const phosphor = d => `<g transform="scale(.09375)" fill="currentColor" stroke-width="2.1"><path d="${d}"/></g>`;
// the site's icons: Tabler's (@tabler/icons, outline), the drawing tools' Phosphor's, a few the site's own
const ICONS = {
  browse: '<path d="M11 15a4 4 0 1 0 8 0a4 4 0 1 0 -8 0"/><path d="M18.5 18.5l2.5 2.5"/><path d="M4 6h16"/><path d="M4 12h4"/><path d="M4 18h4"/>',
  practice: '<path d="M11 12a1 1 0 1 0 2 0a1 1 0 1 0 -2 0"/><path d="M7 12a5 5 0 1 0 10 0a5 5 0 1 0 -10 0"/><path d="M3 12a9 9 0 1 0 18 0a9 9 0 1 0 -18 0"/>',
  build: '<path d="M14 3v4a1 1 0 0 0 1 1h4"/><path d="M17 21h-10a2 2 0 0 1 -2 -2v-14a2 2 0 0 1 2 -2h7l5 5v11a2 2 0 0 1 -2 2"/><path d="M9 9l1 0"/><path d="M9 13l6 0"/><path d="M9 17l6 0"/>',
  papers: '<path d="M15 3v4a1 1 0 0 0 1 1h4"/><path d="M18 17h-7a2 2 0 0 1 -2 -2v-10a2 2 0 0 1 2 -2h4l5 5v7a2 2 0 0 1 -2 2"/><path d="M16 17v2a2 2 0 0 1 -2 2h-7a2 2 0 0 1 -2 -2v-10a2 2 0 0 1 2 -2h2"/>',
  mine: '<path d="M8 7a4 4 0 1 0 8 0a4 4 0 0 0 -8 0"/><path d="M6 21v-2a4 4 0 0 1 4 -4h4a4 4 0 0 1 4 4v2"/>',
  search: '<path d="M3 10a7 7 0 1 0 14 0a7 7 0 1 0 -14 0"/><path d="M21 21l-6 -6"/>',
  full: '<path d="M4 8v-2a2 2 0 0 1 2 -2h2"/><path d="M4 16v2a2 2 0 0 0 2 2h2"/><path d="M16 4h2a2 2 0 0 1 2 2v2"/><path d="M16 20h2a2 2 0 0 0 2 -2v-2"/>', fullx: '<path d="M15 19v-2a2 2 0 0 1 2 -2h2"/><path d="M15 5v2a2 2 0 0 0 2 2h2"/><path d="M5 15h2a2 2 0 0 1 2 2v2"/><path d="M5 9h2a2 2 0 0 0 2 -2v-2"/>',
  plus: '<path d="M12 5l0 14"/><path d="M5 12l14 0"/>', minus: '<path d="M5 12l14 0"/>', check: '<path d="M5 12l5 5l10 -10"/>', x: '<path d="M18 6l-12 12"/><path d="M6 6l12 12"/>',
  left: '<path d="M15 6l-6 6l6 6"/>', right: '<path d="M9 6l6 6l-6 6"/>', down: '<path d="M6 9l6 6l6 -6"/>', up: '<path d="M6 15l6 -6l6 6"/>',
  palette: '<path d="M12 21a9 9 0 0 1 0 -18c4.97 0 9 3.582 9 8c0 1.06 -.474 2.078 -1.318 2.828c-.844 .75 -1.989 1.172 -3.182 1.172h-2.5a2 2 0 0 0 -1 3.75a1.3 1.3 0 0 1 -1 2.25"/><path d="M6.5 11a1 1 0 1 0 2 0a1 1 0 1 0 -2 0"/><path d="M9.5 7a1 1 0 1 0 2 0a1 1 0 1 0 -2 0"/><path d="M14 7.5a1 1 0 1 0 2 0a1 1 0 1 0 -2 0"/>',
  monitor: '<path d="M3 5a1 1 0 0 1 1 -1h16a1 1 0 0 1 1 1v10a1 1 0 0 1 -1 1h-16a1 1 0 0 1 -1 -1v-10"/><path d="M7 20h10"/><path d="M9 16v4"/><path d="M15 16v4"/>',
  sliders: '<path d="M12 6a2 2 0 1 0 4 0a2 2 0 1 0 -4 0"/><path d="M4 6l8 0"/><path d="M16 6l4 0"/><path d="M6 12a2 2 0 1 0 4 0a2 2 0 1 0 -4 0"/><path d="M4 12l2 0"/><path d="M10 12l10 0"/><path d="M15 18a2 2 0 1 0 4 0a2 2 0 1 0 -4 0"/><path d="M4 18l11 0"/><path d="M19 18l1 0"/>',
  zoomin: '<path d="M3 10a7 7 0 1 0 14 0a7 7 0 1 0 -14 0"/><path d="M7 10l6 0"/><path d="M10 7l0 6"/><path d="M21 21l-6 -6"/>',
  zoomout: '<path d="M3 10a7 7 0 1 0 14 0a7 7 0 1 0 -14 0"/><path d="M7 10l6 0"/><path d="M21 21l-6 -6"/>',
  eye: '<path d="M10 12a2 2 0 1 0 4 0a2 2 0 0 0 -4 0"/><path d="M21 12c-2.4 4 -5.4 6 -9 6c-3.6 0 -6.6 -2 -9 -6c2.4 -4 5.4 -6 9 -6c3.6 0 6.6 2 9 6"/>',
  subadd: '<path d="M6 6v6a3 3 0 0 0 3 3h10l-4 -4m0 8l4 -4"/>',   // (a sub-part: in under it)
  eyeoff: '<path d="M10.585 10.587a2 2 0 0 0 2.829 2.828"/><path d="M16.681 16.673a8.717 8.717 0 0 1 -4.681 1.327c-3.6 0 -6.6 -2 -9 -6c1.272 -2.12 2.712 -3.678 4.32 -4.674m2.86 -1.146a9.055 9.055 0 0 1 1.82 -.18c3.6 0 6.6 2 9 6c-.666 1.11 -1.379 2.067 -2.138 2.87"/><path d="M3 3l18 18"/>',
  edit: '<path d="M4 20h4l10.5 -10.5a2.828 2.828 0 1 0 -4 -4l-10.5 10.5v4"/><path d="M13.5 6.5l4 4"/>',
  draw: '<circle cx="12" cy="12" r="9"/><path d="M7.5 19.8V16.5L12 6.75l4.5 9.75v3.3"/><path d="M9.58 12h4.84"/>',   // (Phosphor's pencil-circle, its pencil simpler)
  pen: phosphor("M227.31,73.37,182.63,28.68a16,16,0,0,0-22.63,0L36.69,152A15.86,15.86,0,0,0,32,163.31V208a16,16,0,0,0,16,16H92.69A15.86,15.86,0,0,0,104,219.31L227.31,96a16,16,0,0,0,0-22.63ZM92.69,208H48V163.31l88-88L180.69,120ZM192,108.68,147.31,64l24-24L216,84.68Z"),
  highlight: phosphor("M253.66,106.34a8,8,0,0,0-11.32,0L192,156.69,107.31,72l50.35-50.34a8,8,0,1,0-11.32-11.32L96,60.69A16,16,0,0,0,93.18,79.5L72,100.69a16,16,0,0,0,0,22.62L76.69,128,18.34,186.34a8,8,0,0,0,3.13,13.25l72,24A7.88,7.88,0,0,0,96,224a8,8,0,0,0,5.66-2.34L136,187.31l4.69,4.69a16,16,0,0,0,22.62,0l21.19-21.18A16,16,0,0,0,203.31,168l50.35-50.34A8,8,0,0,0,253.66,106.34ZM93.84,206.85l-55-18.35L88,139.31,124.69,176ZM152,180.69,83.31,112,104,91.31,172.69,160Z"),
  erase: phosphor("M225,80.4,183.6,39a24,24,0,0,0-33.94,0L31,157.66a24,24,0,0,0,0,33.94l30.06,30.06A8,8,0,0,0,66.74,224H216a8,8,0,0,0,0-16h-84.7L225,114.34A24,24,0,0,0,225,80.4ZM108.68,208H70.05L42.33,180.28a8,8,0,0,1,0-11.31L96,115.31,148.69,168Zm105-105L160,156.69,107.31,104,161,50.34a8,8,0,0,1,11.32,0l41.38,41.38a8,8,0,0,1,0,11.31Z"),
  grip: '<path d="M8 5a1 1 0 1 0 2 0a1 1 0 1 0 -2 0"/><path d="M8 12a1 1 0 1 0 2 0a1 1 0 1 0 -2 0"/><path d="M8 19a1 1 0 1 0 2 0a1 1 0 1 0 -2 0"/><path d="M14 5a1 1 0 1 0 2 0a1 1 0 1 0 -2 0"/><path d="M14 12a1 1 0 1 0 2 0a1 1 0 1 0 -2 0"/><path d="M14 19a1 1 0 1 0 2 0a1 1 0 1 0 -2 0"/>',
  more: '<path d="M4 12a1 1 0 1 0 2 0a1 1 0 1 0 -2 0"/><path d="M11 12a1 1 0 1 0 2 0a1 1 0 1 0 -2 0"/><path d="M18 12a1 1 0 1 0 2 0a1 1 0 1 0 -2 0"/>',
  download: '<path d="M4 17v2a2 2 0 0 0 2 2h12a2 2 0 0 0 2 -2v-2"/><path d="M7 11l5 5l5 -5"/><path d="M12 4l0 12"/>',
  print: '<path d="M17 17h2a2 2 0 0 0 2 -2v-4a2 2 0 0 0 -2 -2h-14a2 2 0 0 0 -2 2v4a2 2 0 0 0 2 2h2"/><path d="M17 9v-4a2 2 0 0 0 -2 -2h-6a2 2 0 0 0 -2 2v4"/><path d="M7 15a2 2 0 0 1 2 -2h6a2 2 0 0 1 2 2v4a2 2 0 0 1 -2 2h-6a2 2 0 0 1 -2 -2l0 -4"/>',
  upload: '<path d="M4 17v2a2 2 0 0 0 2 2h12a2 2 0 0 0 2 -2v-2"/><path d="M7 9l5 -5l5 5"/><path d="M12 4l0 12"/>',
  shuffle: '<path d="M18 4l3 3l-3 3"/><path d="M18 20l3 -3l-3 -3"/><path d="M3 7h3a5 5 0 0 1 5 5a5 5 0 0 0 5 5h5"/><path d="M21 7h-5a4.978 4.978 0 0 0 -3 1m-4 8a4.984 4.984 0 0 1 -3 1h-3"/>',
  trash: '<path d="M4 7l16 0"/><path d="M10 11l0 6"/><path d="M14 11l0 6"/><path d="M5 7l1 12a2 2 0 0 0 2 2h8a2 2 0 0 0 2 -2l1 -12"/><path d="M9 7v-3a1 1 0 0 1 1 -1h4a1 1 0 0 1 1 1v3"/>',
  grid: '<path d="M4 5a1 1 0 0 1 1 -1h4a1 1 0 0 1 1 1v4a1 1 0 0 1 -1 1h-4a1 1 0 0 1 -1 -1l0 -4"/><path d="M14 5a1 1 0 0 1 1 -1h4a1 1 0 0 1 1 1v4a1 1 0 0 1 -1 1h-4a1 1 0 0 1 -1 -1l0 -4"/><path d="M4 15a1 1 0 0 1 1 -1h4a1 1 0 0 1 1 1v4a1 1 0 0 1 -1 1h-4a1 1 0 0 1 -1 -1l0 -4"/><path d="M14 15a1 1 0 0 1 1 -1h4a1 1 0 0 1 1 1v4a1 1 0 0 1 -1 1h-4a1 1 0 0 1 -1 -1l0 -4"/>',
  list: '<path d="M9 6l11 0"/><path d="M9 12l11 0"/><path d="M9 18l11 0"/><path d="M5 6l0 .01"/><path d="M5 12l0 .01"/><path d="M5 18l0 .01"/>',
  copy: '<path d="M7 9.667a2.667 2.667 0 0 1 2.667 -2.667h8.666a2.667 2.667 0 0 1 2.667 2.667v8.666a2.667 2.667 0 0 1 -2.667 2.667h-8.666a2.667 2.667 0 0 1 -2.667 -2.667l0 -8.666"/><path d="M4.012 16.737a2.005 2.005 0 0 1 -1.012 -1.737v-10c0 -1.1 .9 -2 2 -2h10c.75 0 1.158 .385 1.5 1"/>',
  heart: '<path d="M19.5 12.572l-7.5 7.428l-7.5 -7.428a5 5 0 1 1 7.5 -6.566a5 5 0 1 1 7.5 6.572"/>',
  star: '<path d="M12 17.75l-6.172 3.245l1.179 -6.873l-5 -4.867l6.9 -1l3.086 -6.253l3.086 6.253l6.9 1l-5 4.867l1.179 6.873l-6.158 -3.245"/>',
  starfill: '<path fill="currentColor" d="M12 17.75l-6.172 3.245l1.179 -6.873l-5 -4.867l6.9 -1l3.086 -6.253l3.086 6.253l6.9 1l-5 4.867l1.179 6.873l-6.158 -3.245"/>',
  select: '<path d="M3 5a2 2 0 0 1 2 -2h14a2 2 0 0 1 2 2v14a2 2 0 0 1 -2 2h-14a2 2 0 0 1 -2 -2v-14"/><path d="M9 12l2 2l4 -4"/>',
  space: '<path d="M4 6l16 0"/><path d="M4 12l16 0"/><path d="M4 18l10 0"/>',   // (an answer space: ruled lines under a question's line)
  spacefold: '<path d="M3 10l3-3 3 3 3-3 3 3 3-3 3 3M3 17l3-3 3 3 3-3 3 3 3-3 3 3"/>',   // (Trim Answer Space: jagged lines, as the fold of one trimmed;
  spacefoldoff: '<path d="M3 10L4.8 8.2"/><path d="M11.2 7.8L12 7L15 10L18 7L21 10"/><path d="M3 17L6 14L9 17L11.3 14.7"/><path d="M17.7 14.3L18 14L21 17"/><path d="M3 3l18 18"/>',   //  off: struck through, as eyeoff)
  table: '<path d="M3 5a2 2 0 0 1 2 -2h14a2 2 0 0 1 2 2v14a2 2 0 0 1 -2 2h-14a2 2 0 0 1 -2 -2v-14"/><path d="M3 10h18"/><path d="M10 3v18"/>',
  library: '<path d="M5 5a1 1 0 0 1 1 -1h2a1 1 0 0 1 1 1v14a1 1 0 0 1 -1 1h-2a1 1 0 0 1 -1 -1l0 -14"/><path d="M9 5a1 1 0 0 1 1 -1h2a1 1 0 0 1 1 1v14a1 1 0 0 1 -1 1h-2a1 1 0 0 1 -1 -1l0 -14"/><path d="M5 8h4"/><path d="M9 16h4"/><path d="M13.803 4.56l2.184 -.53c.562 -.135 1.133 .19 1.282 .732l3.695 13.418a1.02 1.02 0 0 1 -.634 1.219l-.133 .041l-2.184 .53c-.562 .135 -1.133 -.19 -1.282 -.732l-3.695 -13.418a1.02 1.02 0 0 1 .634 -1.219l.133 -.041"/><path d="M14 9l4 -1"/><path d="M16 16l3.923 -.98"/>',
  settings: '<path d="M10.325 4.317c.426 -1.756 2.924 -1.756 3.35 0a1.724 1.724 0 0 0 2.573 1.066c1.543 -.94 3.31 .826 2.37 2.37a1.724 1.724 0 0 0 1.065 2.572c1.756 .426 1.756 2.924 0 3.35a1.724 1.724 0 0 0 -1.066 2.573c.94 1.543 -.826 3.31 -2.37 2.37a1.724 1.724 0 0 0 -2.572 1.065c-.426 1.756 -2.924 1.756 -3.35 0a1.724 1.724 0 0 0 -2.573 -1.066c-1.543 .94 -3.31 -.826 -2.37 -2.37a1.724 1.724 0 0 0 -1.065 -2.572c-1.756 -.426 -1.756 -2.924 0 -3.35a1.724 1.724 0 0 0 1.066 -2.573c-.94 -1.543 .826 -3.31 2.37 -2.37c1 .608 2.296 .07 2.572 -1.065"/><path d="M9 12a3 3 0 1 0 6 0a3 3 0 0 0 -6 0"/>',
  help: '<path d="M3 12a9 9 0 1 0 18 0a9 9 0 0 0 -18 0"/><path d="M12 16v.01"/><path d="M12 13a2 2 0 0 0 .914 -3.782a1.98 1.98 0 0 0 -2.414 .483"/>',
  alert: '<path d="M12 9v4"/><path d="M10.363 3.591l-8.106 13.534a1.914 1.914 0 0 0 1.636 2.871h16.214a1.914 1.914 0 0 0 1.636 -2.87l-8.106 -13.536a1.914 1.914 0 0 0 -3.274 0"/><path d="M12 16h.01"/>',
  info: '<path d="M3 12a9 9 0 1 0 18 0a9 9 0 0 0 -18 0"/><path d="M12 9h.01"/><path d="M11 12h1v4h1"/>',
  calculator: '<path d="M4 5a2 2 0 0 1 2 -2h12a2 2 0 0 1 2 2v14a2 2 0 0 1 -2 2h-12a2 2 0 0 1 -2 -2l0 -14"/><path d="M8 8a1 1 0 0 1 1 -1h6a1 1 0 0 1 1 1v1a1 1 0 0 1 -1 1h-6a1 1 0 0 1 -1 -1l0 -1"/><path d="M8 14l0 .01"/><path d="M12 14l0 .01"/><path d="M16 14l0 .01"/><path d="M8 17l0 .01"/><path d="M12 17l0 .01"/><path d="M16 17l0 .01"/>',
  book: '<path d="M19 4v16h-12a2 2 0 0 1 -2 -2v-12a2 2 0 0 1 2 -2h12"/><path d="M19 16h-12a2 2 0 0 0 -2 2"/><path d="M9 8h6"/>',
  clock: '<path d="M3 12a9 9 0 1 0 18 0a9 9 0 0 0 -18 0"/><path d="M12 7v5l3 3"/>',
  pause: '<path d="M6 6a1 1 0 0 1 1 -1h2a1 1 0 0 1 1 1v12a1 1 0 0 1 -1 1h-2a1 1 0 0 1 -1 -1l0 -12"/><path d="M14 6a1 1 0 0 1 1 -1h2a1 1 0 0 1 1 1v12a1 1 0 0 1 -1 1h-2a1 1 0 0 1 -1 -1l0 -12"/>', play: '<path d="M7 4v16l13 -8l-13 -8"/>',
  pagebreak: '<path d="M14 3v4a1 1 0 0 0 1 1h4"/><path d="M19 18v1a2 2 0 0 1 -2 2h-10a2 2 0 0 1 -2 -2v-1"/><path d="M3 14h3m4.5 0h3m4.5 0h3"/><path d="M5 10v-5a2 2 0 0 1 2 -2h7l5 5v2"/>',
  undo: '<path d="M9 14l-4 -4l4 -4"/><path d="M5 10h11a4 4 0 1 1 0 8h-1"/>',
  page1: '<rect x="6.5" y="3" width="11" height="18" rx="2"/>',
  page2: '<rect x="3" y="5" width="7.5" height="14" rx="2"/><rect x="13.5" y="5" width="7.5" height="14" rx="2"/>',
  external: '<path d="M12 6h-6a2 2 0 0 0 -2 2v10a2 2 0 0 0 2 2h10a2 2 0 0 0 2 -2v-6"/><path d="M11 13l9 -9"/><path d="M15 4h5v5"/>',   // (a new tab)
  share: '<path d="M3 12a3 3 0 1 0 6 0a3 3 0 1 0 -6 0"/><path d="M15 6a3 3 0 1 0 6 0a3 3 0 1 0 -6 0"/><path d="M15 18a3 3 0 1 0 6 0a3 3 0 1 0 -6 0"/><path d="M8.7 10.7l6.6 -3.4"/><path d="M8.7 13.3l6.6 3.4"/>',
  // (the question editor's)
  text: '<path d="M5 7v-2h14v2"/><path d="M12 5v14"/><path d="M10 19h4"/>',
  maths: '<path d="M3 12h2l4 8l4 -16h8"/>',
  picture: '<path d="M15 8h.01"/><path d="M3 6a3 3 0 0 1 3 -3h12a3 3 0 0 1 3 3v12a3 3 0 0 1 -3 3h-12a3 3 0 0 1 -3 -3v-12"/><path d="M3 16l5 -5c.928 -.893 2.072 -.893 3 0l5 5"/><path d="M14 14l1 -1c.928 -.893 2.072 -.893 3 0l3 3"/>',
  redo: '<path d="M15 14l4 -4l-4 -4"/><path d="M19 10h-11a4 4 0 1 0 0 8h1"/>',
  group: '<rect x="3.5" y="3.5" width="17" height="17" rx="2.5" stroke-dasharray="2.5 2.5"/><rect x="7" y="7" width="6" height="6" rx="1"/><rect x="11" y="11" width="6" height="6" rx="1"/>',
  ungroup: '<rect x="3" y="3" width="8" height="8" rx="2"/><rect x="13" y="13" width="8" height="8" rx="2"/>',
  inside: '<path d="M11 12a1 1 0 1 0 2 0a1 1 0 1 0 -2 0"/><path d="M4 8v-2a2 2 0 0 1 2 -2h2"/><path d="M4 16v2a2 2 0 0 0 2 2h2"/><path d="M16 4h2a2 2 0 0 1 2 2v2"/><path d="M16 20h2a2 2 0 0 0 2 -2v-2"/>',
  reset: '<path d="M21 21l-6 -6"/><path d="M3.268 12.043a7.017 7.017 0 0 0 6.634 4.957a7.012 7.012 0 0 0 7.043 -6.131a7 7 0 0 0 -5.314 -7.672a7.021 7.021 0 0 0 -8.241 4.403"/><path d="M3 4v4h4"/>',
  magnet: '<path d="M4 13v-8a2 2 0 0 1 2 -2h1a2 2 0 0 1 2 2v8a2 2 0 0 0 6 0v-8a2 2 0 0 1 2 -2h1a2 2 0 0 1 2 2v8a8 8 0 0 1 -16 0"/><path d="M4 8l5 0"/><path d="M15 8l4 0"/>',
  cut: '<path d="M3 7a3 3 0 1 0 6 0a3 3 0 1 0 -6 0"/><path d="M3 17a3 3 0 1 0 6 0a3 3 0 1 0 -6 0"/><path d="M8.6 8.6l10.4 10.4"/><path d="M8.6 15.4l10.4 -10.4"/>',
  paste: '<path d="M9 5h-2a2 2 0 0 0 -2 2v12a2 2 0 0 0 2 2h10a2 2 0 0 0 2 -2v-12a2 2 0 0 0 -2 -2h-2"/><path d="M9 5a2 2 0 0 1 2 -2h2a2 2 0 0 1 2 2a2 2 0 0 1 -2 2h-2a2 2 0 0 1 -2 -2"/>',
  dup: '<path d="M7 9.667a2.667 2.667 0 0 1 2.667 -2.667h8.666a2.667 2.667 0 0 1 2.667 2.667v8.666a2.667 2.667 0 0 1 -2.667 2.667h-8.666a2.667 2.667 0 0 1 -2.667 -2.667l0 -8.666"/><path d="M4.012 16.737a2 2 0 0 1 -1.012 -1.737v-10c0 -1.1 .9 -2 2 -2h10c.75 0 1.158 .385 1.5 1"/><path d="M11 14h6"/><path d="M14 11v6"/>',
  alignl: '<path d="M4 4l0 16"/><path d="M8 11a2 2 0 0 1 2 -2h8a2 2 0 0 1 2 2v2a2 2 0 0 1 -2 2h-8a2 2 0 0 1 -2 -2l0 -2"/>', alignr: '<path d="M20 4l0 16"/><path d="M4 11a2 2 0 0 1 2 -2h8a2 2 0 0 1 2 2v2a2 2 0 0 1 -2 2h-8a2 2 0 0 1 -2 -2l0 -2"/>',
  alignc: '<path d="M12 4l0 5"/><path d="M12 15l0 5"/><path d="M6 11a2 2 0 0 1 2 -2h8a2 2 0 0 1 2 2v2a2 2 0 0 1 -2 2h-8a2 2 0 0 1 -2 -2l0 -2"/>', alignt: '<path d="M4 4l16 0"/><path d="M9 10a2 2 0 0 1 2 -2h2a2 2 0 0 1 2 2v8a2 2 0 0 1 -2 2h-2a2 2 0 0 1 -2 -2l0 -8"/>',
  alignb: '<path d="M4 20l16 0"/><path d="M9 6a2 2 0 0 1 2 -2h2a2 2 0 0 1 2 2v8a2 2 0 0 1 -2 2h-2a2 2 0 0 1 -2 -2l0 -8"/>', alignm: '<path d="M4 12l5 0"/><path d="M15 12l5 0"/><path d="M9 8a2 2 0 0 1 2 -2h2a2 2 0 0 1 2 2v8a2 2 0 0 1 -2 2h-2a2 2 0 0 1 -2 -2l0 -8"/>',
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
// a stepper whose number is typed too: its field has the buttons' attributes, without a step
const numStepper = (attrs, n, lo, hi, aria, less, more) => stepper(attrs,
  `<span class="field"><input inputmode="numeric" autocomplete="off" ${attrs} value="${n}" aria-label="${esc(aria)}"></span>`, [less, n > lo], [more, n < hi]);
// the number typed in a field, the nearest from lo to hi, which the field then shows; null, the field put back, where it
// is no number or no other than it was
function numTyped(el, lo, hi, whole = false) {
  const v = parseFloat(el.value.replace(",", ".").replace("−", "-"));
  if (!Number.isFinite(v) || el.value === el.defaultValue) { el.value = el.defaultValue; return null; }
  const n = clamp(whole ? Math.round(v) : round2(v), lo, hi);
  el.value = el.defaultValue = String(n);
  return n;
}
// A field's change can come in the middle of a press on something else, which a redraw then would take from under the
// pointer: fn is run once the press is over
let pressing = false;
document.addEventListener("pointerdown", () => { pressing = true; }, true);
for (const end of ["pointerup", "pointercancel"]) document.addEventListener(end, () => { pressing = false; }, true);
const afterPress = fn => requestAnimationFrame(() => pressing ? afterPress(fn) : fn());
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
const fadeEnds = el => {                                   // (an end with more past it fades: structure.css)
  el.classList.toggle("before", el.scrollLeft > 1);
  el.classList.toggle("after", el.scrollLeft + el.clientWidth < el.scrollWidth - 1);
};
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
const cutEl = (id, labels, words, act, word) => html(`<div class="q-cut${act === "q-hide" ? " q-shown" : ""}"><span>${esc(words)}</span><button type="button" class="q-cut-show" data-act="${act}" data-id="${esc(id)}" data-labels="${esc(labels.join(" "))}">${word}</button></div>`).firstChild;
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
function drawQuestion(q, { num = q.source?.q ?? 1, gap = 9, marks = true, answer = null, wrong = null, pick = null, keep = null, cut = null, shown = [], spaces = null, called = null } = {}) {   // (a question of your own made new: no paper, number 1)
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
  const keys = pieces.map(([k]) => k), isDrawn = k => !kept || k === "stem" || kept.has(k), lastKey = keys.findLast(isDrawn);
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
    const lines = noMoreLines(piece, q.style), ticked = answer || wrong || pick;   // (a page only a built paper has not named)
    const base = !ticked ? lines : closeSpaces(lines), fills = fillSlots(q, qnRenumbered(base, q.source?.q, called), num, { marks });
    const own = !ticked && bdSpaceAfter(q.id, key, key === lastKey)?.[1], ownSpace = own && (spaces ? bdPracticeSpace(q, own, piece) : bdExamSpace(q.id, own));
    const slices = bdSlices(fills);
    let p, end;
    slices.forEach(({ piece: part, space, note }, j) => {  // (a slice a frame of its own: what is drawn on it moves with it)
      end = p = renderPiece(part, q.style, { fill: true });
      sizeFrame(p, piece, left);
      p.dataset.key = j ? `${key}@${j}` : key;
      el.appendChild(p);
      h += Math.ceil(p.frameHeight);
      const sp = space ? { h: space.h, style: space } : j === slices.length - 1 && ownSpace && !bdNoRoom(ownSpace) ? ownSpace : null;
      const open = !!(sp?.h && spaces?.(p.dataset.key, Math.ceil(p.frameHeight))), always = !!sp?.h && bdAlwaysSpace(sp);
      if (!open && !always) return;
      const cap = always ? bdAlwaysH(sp) : 0, sh = open ? sp.h : cap, fixed = always && sp.h === cap;
      if (note) {
        const n = el.appendChild(renderPiece(note, q.style, { fill: true }));
        sizeFrame(n, piece, left);
        h += Math.ceil(n.frameHeight);
      }
      end = el.appendChild(html(`<div class="q-space"${fixed ? " data-fixed" : ""} style="height:${sh}px">${bdSpaceInk(sp.style, sh, -left)}</div>`).firstChild);
      h += sh;
    });
    if (ticked) answered += optionsOn(p, piece, base.objects, q.style, { answer, wrong, pick });
    end.style.marginBottom = `${gap}px`;
    w = Math.max(w, piece.w - left + marksRoom(fills, q.style));   // (the marks reach a little past the column)
    h += gap;
  });
  cutLine();
  el.style.width = `${w}px`;
  return { el, w, h, id: q.id, answered, note: isAdapted(q) ? "q" : null, credits: creditsOf(q, drawn), dated: C.byId[q.id]?.dated_note };
}
// A multiple-choice question's options on a frame of it (p, renderPiece's; piece: the frame, its objects as drawn): the
// answer boxed in green and a wrong one in red, each option a button where picked (pick: {act, i, chosen}), a tick box's ✓;
// -> 1 where the answer is boxed, else 0
function optionsOn(p, piece, objects, style, { answer = null, wrong = null, pick = null }) {
  let answered = 0;
  (piece.ticks || optionBoxes(objects, style)).forEach(({ key, box: [x, y, bw, bh], at }, k) => {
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
  return answered;
}
// a question's source ("source:B": History's) drawn alone, as the panel beside the question shows it
function drawSource(q, key, called = null) {
  addMaths(q.maths);
  const piece = qnRenumbered(q.pieces[key], q.source?.q, called), x0 = Math.min(0, piece.x0 || 0), el = document.createElement("div"), p = renderPiece(piece, q.style, { fill: true });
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
// what has changed since a question's answers were written (its `dated_note`); its credits under the sheet, and words
// (Qualifications Scotland's) under them, in its frame
function sheetInto(desk, d, opts = {}, words = "") {
  if (d.dated) desk.insertAdjacentHTML("beforeend", `<div class="q-dated">${icon("info")}<span>${esc(d.dated)}</span></div>`);
  const s = sheet(d, opts);
  if (d.id) s.dataset.q = d.id;                            // (a question's, or its scheme's, which can be drawn on: ink.js)
  if (d.ms) s.dataset.ms = "";
  frameInto(desk, [s], `${d.id}|${d.rules ? "rules" : d.ms ? "ms" : "q"}`, (d.credits?.length ? creditsHtml(d.credits) : "") + (words && `<p class="q-words">${esc(words)}</p>`));
  desk.dataset.zarea = "";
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
// ("(b)" with "(ii)", where "(b) (i)" shared a row). A question with no rows of its own (an essay marked by its grid
// alone) has its marking principles; any other's are a sheet of their own (ownRules, drawPrinciples).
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
// (its types': the general ones are the builder's)
const ownRules = q => !!rulesOf(q)?.types.length && CORE.scheme.schemeRows(q).length > 0;
function drawPrinciples(q) {                               // each of its types', a gap under each
  addMaths(q.maths);
  const parts = rulesOf(q).types.map(r => { const el = ruleEl(r); return [el, schemeLeft([r.piece]), parseFloat(el.style.width)]; });
  const left = Math.min(...parts.map(([, l]) => l)), w = Math.max(...parts.map(([, l, pw]) => pw + l - left)), el = document.createElement("div");
  for (const [p, l] of parts) Object.assign(p.style, { marginLeft: `${l - left}px`, ...(p !== parts.at(-1)[0] && { marginBottom: "12px" }) });
  el.append(...parts.map(([p]) => p));
  el.style.width = `${w}px`;
  return { el, w, note: null, id: q.id, ms: true, rules: true };
}
function drawScheme(q, keep = null, opts = {}) {
  addMaths(q.maths);
  const dated = C.byId[q.id]?.dated_note;
  if (rulesOf(q)?.types.length && !ownRules(q)) return { ...drawPrinciples(q), note: isAdapted(q) ? "ms" : null, dated };
  const d = drawRows(q, keep, opts);
  return d && { ...d, dated, id: q.id, ms: true };
}
// the frames' origin (a frame printing left of its rule reaches further left), as renderScheme lines them up
const schemeLeft = frames => Math.min(0, ...frames.filter(Boolean).map(f => f.x0 || 0));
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
  for (const s of $$(".zm-doc > .sheet")) {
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
  if (undo && label === "Undo") t.dataset.undo = "";         // (closed by a change of course: nav.js)
  if (undo) b0.onclick = () => { undo(); t.remove(); };
  if (more) (undo ? b1 : b0).onclick = () => { more[1](); t.remove(); };
  if (stay) { t.querySelector(".toast-x").onclick = () => t.remove(); $("#toasts").appendChild(t); return; }
  $("#toasts").appendChild(t);
  setTimeout(() => t.classList.add("leaving"), 3200);
  setTimeout(() => t.remove(), 3600);
}
// ---------- the keyboard's focus kept: a control redrawn is found again by what it does (its id, or its
// data-act, data-v, data-id…) and focused again; a window gives the focus back to what opened it ----------
const FOCUS_KEYS = ["act", "go", "arg", "v", "id", "d", "i", "k", "c", "f", "key", "part", "add", "tb", "ed", "pt", "dt", "dlg", "dt-act", "ed-prop", "tbsize", "axis", "bd-time", "pr-custom"];
function focusSelector(el) {
  if (!el || el === document.body || !el.tagName) return null;
  if (el.id) return `#${CSS.escape(el.id)}`;
  const keys = FOCUS_KEYS.filter(k => el.hasAttribute(`data-${k}`)).map(k => `[data-${k}="${CSS.escape(el.getAttribute(`data-${k}`))}"]`);
  return keys.length ? el.tagName.toLowerCase() + keys.join("") : null;
}
// A number's field drawn again: what was typed in it since it was drawn, not yet its value, or its number selected, so
// the next key does what it would have done
const typedSince = el => el?.matches?.("input[inputmode]") && el.value !== el.defaultValue ? el.value : null;
function focusAgain(el, typed) {
  if (!el) return;
  el.focus({ preventScroll: true });
  if (typed != null) { el.value = typed; el.setSelectionRange(typed.length, typed.length); } else if (el.matches("input[inputmode]")) el.select();
}
function keepingFocus(root, draw) {                          // (draw replaces what root holds)
  const at = document.activeElement, sel = root && at && root.contains(at) ? focusSelector(at) : null, typed = typedSince(at);
  draw();
  if (sel && root.isConnected && !root.contains(document.activeElement)) focusAgain(root.querySelector(sel), typed);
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
