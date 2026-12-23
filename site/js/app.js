// The website: a bank of past-paper questions, drawn as printed, to browse, practise and build papers from. One script
// (build.py: build/app.js) holds the site's name and list of courses (SITE), the rendering core (CORE) and these
// scripts, in order and in one scope: ui.js (helpers, icons and buttons, drawing questions, page parts and overlays
// that know nothing of the course), app.js (the course and its questions, sheets and thumbnails, the page parts that
// know the course, share links, routing), zoom.js (zoom and full screen), edmaths.js (formulas typeset), profiles.js
// (what a course is beyond its data), bank.js (your own questions, kept in this browser), nav.js (the bar and the course
// picker), themes.js (the colour schemes), browse.js (Browse and a question's page), practice.js, paper.js (the paper in
// hand and the saved papers), library.js (My library) and home.js (the start page). Two parts load when their page is
// first opened, into the same scope (PARTS): the paper builder (build.js: booklet.js, a paper's pages as printed;
// builder.js, its page; pdf.js; cover.js, the covers and their editor) and the question editor (edit.js: editor.js,
// edtext.js, edtables.js, eddetails.js, edparts.js, edspace.js, edpage.js). A course's data is fetched when it is
// chosen (data/<course>/course.json), its questions one at a time as pages draw them.
const ZOOMS = [0.75, 0.875, 1, 1.125, 1.25, 1.5, 1.75, 2]; // of the printed size
const PAGE = { w: 595.28, h: 841.89 };                     // A4, pt

// ---------- the course: its data (fetched when it is chosen) and its profile (profiles.js) ----------
const LEVELS = [["n5", "National 5", "N5"], ["higher", "Higher", "H"], ["ah", "Advanced Higher", "AH"]];   // (the short forms wherever space is short)
// The course shown: {id, name, level, subject, levelId, letter, profile, entries (the index, yours among them),
// byId, q (questions in full, as they load), loads (what has been fetched: once), mine (your questions: bank.js), tax
// (the taxonomy), search, rels, sheets, supps (each paper's supplementary sheets), papers (each one's version), units,
// unit, series, years, marks}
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
async function loadCourse(id, keep = true) {               // (keep: as the course last chosen; not a first visit's stand-in)
  C = courses[id] ||= await readCourse(SITE.courses.find(c => c.id === id));
  $("#unit-colours")?.remove();
  document.head.insertAdjacentHTML("beforeend", `<style id="unit-colours">${C.units.map(u => `[data-unit="${u.id}"] { --unit: var(--u-${u.colour}); }`).join("\n")}</style>`);
  if (keep) store.set("course", C.id);
  for (const fn of courseHooks) fn();
}
const hasData = id => SITE.courses.some(c => c.id === id);
async function readCourse(meta) {                         // (a question's page preloads its course's file by a fixed name: build.py)
  const fixed = $(`link[rel="preload"][href="${meta.id}/course.json"]`)?.getAttribute("href");
  const data = await getJson(fixed || `data/${meta.id}/course.${meta.v}.json?v=${meta.v}`, meta.id);
  const profile = profileOf(data.profile), level = LEVELS.find(l => l[1] === meta.level) || [meta.level.toLowerCase(), meta.level, meta.level];
  const entries = data.index, years = entries.flatMap(e => [e, ...copiesOf(e)]).map(year);
  const course = { ...meta, levelId: level[0], letter: level[2], profile, entries, byId: Object.fromEntries(entries.map(e => [e.id, e])), q: {}, loads: new Map(),
                   tax: data.taxonomy, search: {}, searchTexts: [], textsOf: {}, searchV: data.search, rels: data.relationships || {}, sheets: data.sheets || [], supps: data.supps || {}, sharedNames: data.shared_names, files: data.files,
                   glyphs: data.glyphs || null, principles: data.principles || null, rules: null,
                   years: [Math.min(...years), Math.max(...years)], asked: new Set(entries.flatMap(e => e.topics)) };
  // the units in the taxonomy's order, a colour each (the unit off the current course, OFF, and one no question on the
  // course has a topic of, a grey: as the filter tests); OFF only where a question is off the course, wholly
  // or in part (no empty filter, Higher Photography's)
  let slot = 0;
  const offUsed = entries.some(e => e.in_spec === "no" || e.topics.some(t => t.split(".")[0] === "OFF"));
  course.units = Object.entries(data.taxonomy.units).filter(([uid]) => uid !== "OFF" || offUsed).map(([uid, name]) => {
    const off = uid === "OFF" || !entries.some(e => e.in_spec !== "no" && (e.topics.length ? e.topics.some(t => t.split(".")[0] === uid) : e.unit === uid));
    return { id: uid, name, short: profile.units_short[uid] || name, off };
  });
  unitSections(course);
  for (const u of course.units) u.colour = u.off ? "off" : slot++ % 6 + 1;
  course.unit = Object.fromEntries(course.units.map(u => [u.id, u]));
  course.series = profile.series;
  return course;
}
// A long list of units is grouped by the exam's sections, where each unit is in one section alone (each unit's `section`)
const UNITS_GROUPED = 9;
function unitSections(course) {
  const on = course.units.filter(u => !u.off), order = Object.keys(course.profile.exam || {}), of = Object.fromEntries(on.map(u => [u.id, new Set()]));
  if (on.length < UNITS_GROUPED || order.length < 2) return;
  for (const e of course.entries) if (e.in_spec !== "no") for (const t of e.topics) of[t.split(".")[0]]?.add(e.section);
  if (!on.every(u => of[u.id].size === 1 && order.includes([...of[u.id]][0]))) return;
  for (const u of on) [u.section] = of[u.id];
  course.units.sort((a, b) => (a.off - b.off) || order.indexOf(a.section) - order.indexOf(b.section));
}
function unitGroups() {                                    // the units a section at a time: {name: the section's, or "", units}
  const out = [];
  for (const u of C.units) {
    if (!out.length || out.at(-1).section !== u.section) out.push({ section: u.section, name: u.section ? nameOfSection(u.section) : "", units: [] });
    out.at(-1).units.push(u);
  }
  return out;
}
const year = e => +e.source.paper.match(/\d{4}/)[0];
// how lists are ordered: a paper's questions, the newest paper first (a year's papers one after another, not question by
// question), shuffled by a seed. A paper's sections by their numbers (p2 before p10: N5 History 2014 has twenty parts)
const inPaper = (a, b) => a.source.paper.localeCompare(b.source.paper) || (a.source.section || "").localeCompare(b.source.section || "", "en", { numeric: true }) || a.source.q - b.source.q;
const newestFirst = (a, b) => year(b) - year(a) || inPaper(a, b);
const oldestFirst = (a, b) => year(a) - year(b) || inPaper(a, b);   // (build.py's oldest_first)
const shuffledBy = seed => (a, b) => hashOf(`${seed}|${a.id}`) - hashOf(`${seed}|${b.id}`);
// the other papers an identical question was printed in (the index's also_in, each a source: the copy kept is the one
// shown), as entries enough for year, seriesOf and the labels
const copiesOf = e => (e.also_in || []).map(source => ({ source }));
const seriesOf = e => C.series.find(s => e.source.paper.startsWith(`${s.folder}_`) && year(e) >= (s.from ?? 0) && year(e) <= (s.to ?? 9999)) || C.series[0];
const halves = e => !!seriesOf(e).halves;                 // its scheme gives half marks (the old schemes' "(½)": course.json)
const markStr = n => n % 1 ? `${Math.floor(n) || ""}½` : String(n);   // a mark as the schemes print it: 1½, ½
function partOf(e, long) {                                 // " P1", " Paper 1" (" S2", " Section 2": as the series names its parts, " SC
  const s = seriesOf(e), n = (e.source.section || "").replace(/^p/, ""), kind = s.part_name || "Paper";   //  Biotechnology" by its
  const name = Array.isArray(kind) ? kind[n - 1] || kind.at(-1) : kind;   // (one for all its parts, or each part's: old Higher History's "Paper 1")
  const own = s.part_names?.[n - 1] || n;                  //  part_names, a name that is a word alone, " Reading"; one part: "")
  return n && s.parts >= 2 ? ` ${/^[A-Z][a-z]/.test(own) ? "" : long ? `${name} ` : name[0]}${own}` : "";
}
function shortLabel(e) {                                   // "2026 P1 Q20", "CfE 2018 S2 Q3", "Old 2010 Q4" (yours: bank.js)
  if (e.local) return bkLabel(e, false);
  const s = seriesOf(e);
  return `${s.tag ? `${s.tag} ` : ""}${year(e)}${partOf(e)} Q${e.source.q}`;
}
function longLabel(e) {                                    // "2026 Paper 1 · Question 20", "Old Higher 2010 · Question 4"
  if (e.local) return bkLabel(e, true);
  const s = seriesOf(e);
  return `${s.tag ? `${s.long || s.tag} ` : ""}${year(e)}${partOf(e, true)} · Question ${e.source.q}`;
}
const topicName = t => t ? C.tax.topics[t] || t : "No topic yet";   // (one of yours may have none yet)
const shortTopic = t => topicName(t).split(/[:;]/)[0];
const unitOfTopic = t => t?.split(".")[0] ?? null;   // (a question of your own may have no topic yet)
const unitTopics = u => Object.keys(C.tax.topics).filter(t => unitOfTopic(t) === u);
const topicsOfUnit = u => unitTopics(u).filter(t => C.asked.has(t) || C.mine?.some(e => e.topics.includes(t)));   // (those a question has, the bank's or yours)
const soloUnit = u => unitTopics(u).length === 1;          // (said once: its topic's name is left out)
// a topic named with no unit beside it: with its unit where another topic has its name, a unit's only topic by the unit
function topicAlone(t) {
  const u = unitOfTopic(t), name = shortTopic(t);
  C.topicNames ||= Object.keys(C.tax.topics).reduce((n, x) => { n[shortTopic(x)] = (n[shortTopic(x)] || 0) + 1; return n; }, {});
  return u && soloUnit(u) ? C.unit[u]?.name || name : C.topicNames[name] > 1 ? `${name} (${unitShort(u)})` : name;
}
const unitShort = u => C.unit[u]?.short || u;
const kindName = k => !k ? "No type yet" : C.profile.kinds[k] || (k === "formula" && !hasRels() ? "One-step calculation" : KIND_NAMES[k]) || capFirst(k);
const hasRels = () => Object.keys(C.tax.formulas || {}).length > 0;   // (biology's and environmental science's courses have no relationships sheet)
// routine or non-routine, challenging or not: labels of a marked part (a question that is one part carries its part's)
const DEMAND_NAMES = { routine: "Routine", non: "Non-routine" };
// The exam's section a question is from (the index's `section`, a key of the course's exam): multiple choice or written
// in the sciences, without or with a calculator in Mathematics (its Paper 1 and Paper 2; its older papers allowed one).
// Yours: as you set it, else as the question it was copied from, else your type's (or the exam's last: a calculator)
// A course may name its own sections (course.json's exam: Computing Science's Section 1, then Database or Web, the
// candidate answering one of the two: `or`; AH Statistics' Paper 1 and Paper 2). Old Higher Mathematics' multiple choice
// is in Paper 1, among the written questions: a question's type and its section are told apart
const SECTION_NAMES = { mcq: "Multiple choice", written: "Written", noncalc: "Non-calculator", calc: "Calculator" };
const SECTION_SHORT = { mcq: "MC", written: "Written", noncalc: "Non-calc", calc: "Calc" };
const sectionOf = e => e.section || (C.profile.exam?.[e.type] || !C.profile.exam ? e.type : Object.keys(C.profile.exam).at(-1));
const nameOfSection = k => C.profile.exam?.[k]?.name || SECTION_NAMES[k] || k;   // (a course's own first: Higher Photography's "Analysis" for written)
const shortOfSection = k => C.profile.exam?.[k]?.short || C.profile.exam?.[k]?.name || SECTION_SHORT[k] || k;
const sectionName = e => nameOfSection(sectionOf(e));
const ownNameOf = k => /^Section \d+$/.test(nameOfSection(k)) ? "" : nameOfSection(k);   // (none where a course's go by number: Higher Fashion and Textile Technology's)
// a section's title in a set or a paper, its nth there: "Section 2 · Database design and development"; its name alone where
// the course's own papers number it otherwise (site/settings.py, SECTION_NAMES_ONLY)
const numberedSections = () => C.profile.section_numbers !== false;
const sectionTitle = (k, n, sep = " · ") => [numberedSections() && `Section ${n}`, ownNameOf(k)].filter(Boolean).join(sep);
const courseSections = () => {                              // the sections of the course's exam, in its order (Advanced
  const own = Object.keys(C.profile.exam || {}).filter(k => SECTION_NAMES[k] || C.profile.exam[k].name);   // Higher Physics
  return (own.length ? own : ["mcq", "written"]).map(k => [k, nameOfSection(k)]);                        // has no multiple choice)
};
const sectionKeys = () => courseSections().map(([k]) => k);
const sectioned = () => courseSections().length > 1;           // (an exam of one section, as Advanced Higher Physics': no type said anywhere, no "SECTION 1" printed)
const namedSections = () => courseSections().some(([k]) => !SECTION_NAMES[k] || C.profile.exam?.[k]?.name);
const sectionHead = () => calcCourse() ? "Calculator" : paperCourse() ? "Paper" : "Section";
// A full exam's sections: each of the course's, one of each choice (the first; the other with `pick`): [key]
const examSections = (pick = null) => sectionKeys().filter(k => {
  const alt = C.profile.exam?.[k]?.or;
  return !alt || (pick ? k === pick || (alt !== pick && C.profile.exam[pick]?.or !== k) : Object.keys(C.profile.exam).indexOf(k) < Object.keys(C.profile.exam).indexOf(alt));
});
const choiceSections = () => sectionKeys().filter(k => C.profile.exam?.[k]?.or);   // (the sections a candidate chooses between)
const calcCourse = () => !!C.profile.exam?.calc;            // (Mathematics: its two papers, without and with a calculator)
const paperCourse = () => !!C.profile.exam?.paper1;         // (a course of two papers, named: AH Statistics', Higher Environmental Science's)
const twoPapers = () => calcCourse() || paperCourse();      // (a built paper's booklets: each section a paper)
// the section a question is shown and counted under: none where the course has two papers now and the question's year had
// one, though it's still filed under one of them (sectionOf) for its timing and a built paper
const shownSection = e => paperCourse() && !e.local && e.source && (seriesOf(e).parts < 2 || seriesOf(e).part_name) ? null : sectionOf(e);
const calcNote = e => calcCourse() ? ` · ${sectionName(e)}` : "";   // (said beside a question wherever it is shown alone)
const demandOf = p => p.routine === false ? "non" : "routine";
const hardOf = p => p.challenging ? "yes" : "no";
// whether the course's parts carry a label ("routine", "challenging"): not where its profile names it unlabelled (either
// or both: docs/courses/classification.md, Decisions), its filters, fields and breakdown then left out
const labelled = k => !C.profile.unlabelled?.includes(k);
const leafParts = q => (q.parts || []).filter(p => p.marks != null);
const partsByLabel = q => Object.fromEntries((q.parts || []).map(p => [p.label, p]));
const markedParts = e => { const ps = leafParts(e); return ps.length ? ps : [e]; };   // (an index entry: the question if one part)
// The parts a keep list draws (one rule wherever parts are kept alone: Browse's and Practice's filters, Choose parts,
// the builder, the editor's marked parts): those kept, the lead-ins they sit under, and every unmarked
// part a kept part's mark covers: the parts under it (a mark printed over them), and the unmarked parts just before it
// at its level (a mark printed once over a run, on its last part). e: an index entry or a question
function keptParts(e, labels) {
  const parts = e.parts || [], byLabel = partsByLabel(e), keep = new Set(labels), under = l => parts.filter(c => c.label.startsWith(`${l}.`));
  const unmarked = p => p.marks == null && !under(p.label).some(c => c.marks != null);
  for (const l of labels) {
    const p = byLabel[l];
    if (p?.marks == null) continue;
    const level = parts.filter(s => (s.parent ?? null) === (p.parent ?? null)), covered = [l];
    for (let j = level.indexOf(p) - 1; j >= 0 && unmarked(level[j]); j--) covered.push(level[j].label);
    for (const k of covered) { keep.add(k); for (const c of under(k)) keep.add(c.label); }
  }
  for (const l of [...keep]) for (let up = byLabel[l]?.parent; up; up = byLabel[up]?.parent) keep.add(up);
  return [...keep];
}
const marksOf = ids => sum(ids, id => C.byId[id].marks);
// An either/or question ("Attempt either A or B": e.alternatives, ["A", "B"], its parts labelled "A", "A.i") is answered
// in one alternative: its marks are one alternative's, never both
const altOf = (e, label) => e.alternatives?.find(a => label === a || label.startsWith(`${a}.`)) || null;
function partsMarks(e, parts) {                            // what some of a question's parts are worth: of its alternatives, the larger
  const by = {};
  for (const p of parts) if (p.marks != null) { const a = altOf(e, p.label) || ""; by[a] = (by[a] || 0) + p.marks; }
  const { "": rest = 0, ...alts } = by;
  return rest + Math.max(0, ...Object.values(alts));
}
const keptMarks = (e, keep) => keep ? partsMarks(e, (e.parts || []).filter(p => keep.includes(p.label))) : e.marks;   // (keep: the labels kept; none, all)
// A search matches what a keyboard types with what the papers print: letters without their accents (a Latin letter's
// only: "≠" is no "="), œ as "oe", each sign below as the one before it, no spaces round a sign ("m s − 1" is "m s-1"),
// and a phrase in quotes one word. PRINTED: what is typed -> the ways it is printed
const PRINTED = { ".": "·⋅∙·", "-": "−–—―‐‑", "'": "‘’‛", '"': "“”„‟", "°": "º∘", "μ": "µ", "Δ": "∆", oe: "œ", OE: "Œ", ae: "æ", AE: "Æ", ss: "ß", ffi: "ﬃ", ffl: "ﬄ", ff: "ﬀ", fi: "ﬁ", fl: "ﬂ" };
const TYPED_AS = Object.fromEntries(Object.entries(PRINTED).flatMap(([typed, signs]) => [...signs].map(ch => [ch, typed])));
const PRINTED_SIGN = new RegExp(`[${Object.keys(TYPED_AS).join("")}]`, "g");
const asTyped = s => s.normalize("NFD").replace(/(\p{Script=Latin})\p{M}+/gu, "$1").normalize("NFC").replace(PRINTED_SIGN, ch => TYPED_AS[ch]).replace(/\s*([-+=×÷/^<>])\s*/g, "$1");
const searchNorm = s => asTyped(s).toLowerCase();
// what a search looks in: a question's own words (its label's with them), then what it is filed under
const ownWords = e => searchNorm(`${C.search[e.id] || ""} ${[e, ...copiesOf(e)].map(shortLabel).join(" ")}`);
const haystack = e => `${ownWords(e)} ${searchNorm(e.topics.map(topicName).join(" "))}`;
const typedWords = q => [...asTyped(q).matchAll(/"([^"]*)"?|[^\s"]+/g)].map(m => (m[1] ?? m[0]).trim()).filter(Boolean);
const findWords = q => typedWords(q).map(w => w.toLowerCase());

// The practice record: each question's last try (the mark entered, or none), kept in this browser for each course;
// Practice writes it, Browse filters by it
const record = store.get("record", {});
store.watch("record", {}, v => refill(record, v));         // (another tab's tries)
const recOf = id => record[C.id]?.[id];
function noteTry(id, got, of) {                            // got: the mark entered, or null (tried, no mark)
  store.change("record", {}, r => { (r[C.id] ||= {})[id] = { got, of, at: Date.now() }; }, record);
}
function clearRecord() {                                   // (Settings: this course's record and past sets forgotten, Undo bringing them back)
  const was = record[C.id], sets = prSets();
  if ((!was || !Object.keys(was).length) && !sets.length) return toast("No practice record to clear for this course.");
  store.change("record", {}, r => { delete r[C.id]; }, record);
  const undoSets = prSetsDrop(sets);
  redraw();
  toast(`Your practice record for ${C.name} has been cleared.`, () => { if (was) store.change("record", {}, r => { r[C.id] = { ...was, ...r[C.id] }; }, record); undoSets(); redraw(); });
}
const recState = id => { const r = recOf(id); return !r ? "new" : r.got == null ? "unmarked" : r.got >= r.of ? "full" : "lost"; };
const recTag = id => { const r = recOf(id); return r ? `<span class="rec" data-r="${recState(id)}" title="Your last try">${r.got == null ? "Tried" : `${markStr(r.got)}/${r.of}`}</span>` : ""; };

// ---------- loading: a question's file holds it in full and its drawings ----------
// (one file a question, so a page fetches only what it draws)
const MASKED = new Set();                                  // (drawings through a mask: printed as pictures, bdPrint)
const figUrls = figs => Object.fromEntries(Object.entries(figs).map(([src, v]) => {
  if (v.startsWith("data:")) return [src, v];
  const url = URL.createObjectURL(new Blob([v], { type: "image/svg+xml" }));
  if (v.includes("<mask")) MASKED.add(url);
  return [src, url];
}));
function pointAt(o, urls) {                                 // each drawing in frames at its object URL
  if (Array.isArray(o)) for (const v of o) pointAt(v, urls);
  else if (o && typeof o === "object") { if (o.t === "img" && urls[o.src]) o.src = urls[o.src]; for (const k in o) if (o[k] && typeof o[k] === "object") pointAt(o[k], urls); }
}
// a course's marking principles (the social subjects': principles.json, a set a course revision, each question naming its
// set and its types, q.principles), fetched once with its first question -> course.rules {set id: set}
const loadPrinciples = course => course.principles && once(course.loads, "principles", () => getJson(`data/${course.id}/principles.json?v=${course.principles}`, "principles")
  .then(d => { pointAt(d.sets, figUrls(d.figs)); course.rules = Object.fromEntries(d.sets.map(s => [s.id, s])); }));
// the course's search text, a file of its own (build.py): fetched when Browse's search is first used, not with the
// course, whose pages it held up (three quarters of its file); yours are in C.search already (bank.js)
const loadSearch = (course = C) => !course.searchV ? Promise.resolve() : once(course.loads, "search", () =>
  getJson(`data/${course.id}/search.${course.searchV}.json?v=${course.searchV}`, `${course.title}'s search`).then(({ words, texts, of }) => {
    Object.assign(course.search, words);
    course.searchTexts = texts.map(t => ({ ...t, norm: searchNorm(t.s) }));   // (the sheets and shared sources, each once; textsOf: a question's)
    course.textsOf = of;
  }));
// a question's formulas' glyphs, with it in its file (build.py glyphs_of: what of the course's glyph sheet it draws, a
// few of its hundreds), put in the page before it is drawn, each once (an id is its outline, whichever question brought it)
function addGlyphs(paths = {}) {
  const fresh = Object.entries(paths).filter(([id]) => !document.getElementById(id));
  if (fresh.length) CORE.maths.useGlyphs(fresh[0][0], `<svg xmlns="http://www.w3.org/2000/svg"><defs>${fresh.map(([id, d]) => `<path id="${id}" d="${d}"/>`).join("")}</defs></svg>`);
}
// its relationships' glyphs (build.py: a file of their own), fetched when one is first drawn (Browse's filters, a
// question's Formulas), not with the course or its questions
const loadGlyphs = course => !course.glyphs ? Promise.resolve() : once(course.loads, "glyphs", () =>
  getJson(`data/${course.id}/glyphs.${course.glyphs}.json?v=${course.glyphs}`, `${course.title}'s formulas`).then(addGlyphs));
// The site updated under an open tab. Its data files and the editor's scripts are named by what they hold (build.py),
// so a tab opened before a deploy asks for files the host no longer has, and gets the page instead (replaced); a
// question's page is another version's, or the start page (questionData). Where
// the file was asked for by a navigation (arriving: the address it goes to, until something is done on the page) and
// nothing would be lost, that address loads anew, in the new version: the navigation just works.
// Otherwise it is said once, with Reload. Never twice in a minute (sessionStorage), so a build missing a file
// does not reload over and over
let arriving = location.pathname, saidUpdated = false, reloading = false;
for (const t of ["pointerdown", "keydown", "wheel"]) addEventListener(t, () => { arriving = null; }, { capture: true, passive: true });
const replaced = r => r.ok && /text\/html/.test(r.headers.get("content-type") || "");
const reloadedLately = () => { try { const last = +sessionStorage.getItem("qb-reloaded") || 0; sessionStorage.setItem("qb-reloaded", Date.now()); return Date.now() - last < 60000; } catch { return true; } };
function siteUpdated(at) {
  if (reloading) return;
  if (at && !unsaved() && !reloadedLately()) { reloading = true; return location.assign(at); }
  if (!saidUpdated) { saidUpdated = true; toast("The site has been updated. Reload to continue.", () => location.reload(), "Reload", true); }
}
function jsonOf(r, what, at) {
  if (!r.ok) throw new Error(`${what}: ${r.status}`);
  if (!replaced(r)) return r.json();
  siteUpdated(at);
  throw new Error(`${what}: the site has been updated`);
}
const getJson = (url, what, at = arriving) => fetch(url).then(r => jsonOf(r, what, at));
// A question in full ({q, figs, glyphs}): the data block of its page (/<course>/question/<id>, build.py write_questions),
// of the version the course's file names: the page's own where this is that question's page, else its page fetched by
// that version (?v=), the browser's copy taken without asking the host again (force-cache: a version's data is never
// another's). A page of another version, or none (a question taken down: the host serves the start page), or a copy
// that fails (an error kept, or a page cut short: force-cache would give it back for good) is fetched from the host
// again, its copy replaced (reload: a page cut short can carry its whole page's date), and is then the site updated since
const dataOf = (text, v) => {                              // (the block as build.py question_page writes it)
  const open = `<script type="application/json" id="q-data" data-v="${v}">`, at = text.indexOf(open);
  return at < 0 ? null : JSON.parse(text.slice(at + open.length, text.indexOf("</script>", at)));
};
function questionData(course, id, v, at) {
  const own = $("#q-data");
  if (own?.dataset.v === v) { own.remove(); return Promise.resolve(JSON.parse(own.textContent)); }
  const get = cache => fetch(`${course.id}/question/${encodeURIComponent(id)}?v=${v}`, { cache })
    .then(r => { if (!r.ok) throw new Error(`${id}: ${r.status}`); return r.text(); }).then(text => dataOf(text, v));
  return get("force-cache").catch(() => null).then(data => data || get("reload")).then(data => {
    if (data) return data;
    siteUpdated(at);
    throw new Error(`${id}: the site has been updated`);
  });
}
function loadQuestion(id) {
  const course = C, v = course.files[id], at = arriving;
  return once(course.loads, id, () => Promise.all([questionData(course, id, v, at), loadPrinciples(course)])
    .then(([{ q, figs, glyphs }]) => { addGlyphs(glyphs); pointAt([q.pieces, q.ms, q.ms_head], figUrls(figs)); course.q[id] = q; }));
}
const need = ids => Promise.all([faces(facesOf(ids)), ...[...new Set(ids)].filter(id => C.files[id] && !C.q[id]).map(loadQuestion)]);
// The faces a page draws its questions in, fetched when it first draws one, not before (a page with none draws at once;
// fetched with app.js, they would hold it up as long as they save: the connection is the limit, measured 2026-11-14):
// each question's own (its index entry's faces, build.py faces_of: the faces its page draws, each with the characters
// it draws from the face's second file; yours read off them, bank.js bkFaces), and sqa-font's Regular always (core/piece.js
// measures baselines in it). A question is drawn once its are in (need, render), so nothing is drawn in a fallback and
// again; a scheme's the browser fetches as it shows them. One that fails stops nothing: the question is drawn in the
// face the browser falls back to, and a toast says so once
const EVERY_FACE = { font: "", "font b": "", "font i": "", "font b i": "" };
const facesOf = ids => {                                   // -> {"font": "", "serif i": "θ"…}
  const all = { font: "" };
  for (const id of ids) for (const [k, more] of Object.entries(C.byId[id]?.faces || EVERY_FACE)) all[k] = [...new Set((all[k] || "") + more)].sort().join("");
  return all;
};
const facesIn = new Map(), facesHere = new Set();
let facesSaid = false;
const faces = want => Promise.all(Object.entries(want).map(([k, more]) => {
  const key = `${k}|${more}`, [family, ...style] = k.split(" ");
  if (!facesIn.has(key)) facesIn.set(key, Promise.resolve(TYPED.test(more) && typedFaces()).then(() => document.fonts.load(`${style.includes("i") ? "italic" : "normal"} ${style.includes("b") ? "bold" : "normal"} 11px "sqa-${family}"`, ` ${more}`))
    .catch(() => { if (!facesSaid) { facesSaid = true; toast("The question's font failed to load. Reload to try again."); } })
    .then(() => { facesHere.add(key); }));
  return facesIn.get(key);
}));
const facesReady = ids => Object.entries(facesOf(ids)).every(([k, more]) => facesHere.has(`${k}|${more}`));
// draw(the question) once it is in, unless the page has moved on meanwhile: el gone, the course changed or the question
// gone (yours deleted)
function whenLoaded(el, id, draw, failed) {
  const course = C;
  need([id]).then(() => { if (el.isConnected && course === C && C.q[id]) draw(C.q[id]); }, failed);
}
// The builder's and the editor's scripts and styles (build.js and .css, edit.js and .css: build.py PARTS), each loaded
// when its page is first opened, the scripts in this script's scope, nothing drawn until both are in (a failure from a
// deploy since: siteUpdated, at the address it was opened for). Practice's paper is laid out as the builder's (prPaperIds)
const PARTS = { build: ["builder", "The paper builder"], edit: ["editor", "The editor"], practice: ["builder", "The paper"] };   // (a page's part, and what it is)
const partsIn = new Set();
const loadPart = (name, at = arriving) => { const { js, css } = SITE.parts[name];
  return Promise.all([loadScript(js), loadStyle(css)]).then(() => { partsIn.add(name); },
    err => fetch(js).then(r => { if (replaced(r)) siteUpdated(at); throw err; }, () => { throw err; })); };
const loadEditor = at => loadPart("editor", at);
const withEditor = (fn, at) => loadEditor(at).then(fn, () => { if (!reloading) toast("The editor failed to load. Check your connection and try again."); });

// A question's supplementary sheets (Graphic Communication prints its layouts, renders and larger drawings apart from
// the question paper, "for use with question 2 (a)"): those of its paper it uses, [{n, title, for, spread, pages}], each
// with its id ("supp:<paper>:<n>")
const suppsOf = id => {
  const e = C.byId[id], all = e?.supp && C.supps[e.source?.paper];
  return all ? all.filter(s => e.supp.includes(s.n)).map(s => ({ ...s, id: `supp:${e.source.paper}:${s.n}`, paper: e.source.paper })) : [];
};
const isWorksheet = s => /^worksheet\b/i.test(s.title);    // (a sheet answered on: AH Engineering Science's "Worksheet for question 2 (a)")
const suppById = sid => { const [, paper, n] = sid.split(":"), s = (C.supps[paper] || []).find(x => x.n === n); return s && { ...s, id: sid, paper }; };
// A question's sources (History's: the extracts and documents it names, which the paper prints together before a
// part's questions or above the one naming them; its pieces "source:A", "source:1" …, the index's letters and numbers,
// a case study, article or shared passage's "source:case"), shown beside it as its sheets are, each drawn as printed
// (drawSource): [{n, title, key, keys (its pieces), q, id
// ("src:<question>:<letters>"), paper}]. Sources together no taller than a printed page's text (SRC_STACK, the index's
// sources_h: History's two to four short extracts) are one, "Sources B and C", shown one after another, each under its
// own printed name
const SRC_STACK = 700;
const sharedName = e => C.sharedNames[e?.section] ?? C.sharedNames[""];   // "Passage", "Case study" (site/settings.py)
const sourcesName = (ns, e) => {                           // "Source A", "Sources 1, 2 and 3", "Passage"
  const named = ns.filter(n => n !== "case"), more = named.length > 1 ? `Sources ${named.slice(0, -1).join(", ")} and ${named.at(-1)}` : named.length ? `Source ${named[0]}` : "";
  return ns.includes("case") ? (more ? `${sharedName(e)}, ${more}` : sharedName(e)) : more;
};
const sourcesOf = id => {
  const e = C.byId[id], ns = e?.sources || [], paper = e?.source?.paper;
  if (ns.length > 1 && e.sources_h <= SRC_STACK)
    return [{ n: ns.join(""), title: sourcesName(ns, e), key: "sources", keys: ns.map(n => `source:${n}`), q: id, id: `src:${id}:${ns.join("")}`, paper }];
  return ns.map(n => ({ n, title: sourcesName([n], e), key: `source:${n}`, keys: [`source:${n}`], q: id, id: `src:${id}:${n}`, paper }));
};
const sourceById = sid => sourcesOf(sid.split(":")[1]).find(s => s.id === sid) || null;
// How open a question's material is for the parts drawn (keep; null: all), by what each does with it (the index's
// `material`): `uses` and `helps` open it beside them, `context` keeps it a closed tab, a part that says nothing asks
// for nothing, and the most open wins, the panel being shared. A question none of whose parts say (a course not
// labelled for it: History's sources) has it open.
const MATERIAL = { uses: 2, helps: 2, context: 1 };
const materialOf = (id, keep) => {
  const parts = markedParts(C.byId[id]), kept = keep && new Set(keep);
  if (!parts.some(p => MATERIAL[p.material])) return 2;
  return Math.max(0, ...parts.filter(p => !kept || kept.has(p.label)).map(p => MATERIAL[p.material] || 0));
};
// What is beside a question: its sources, its sheets, each closed where its material is a closed tab, none where the
// parts drawn ask for none
const sidesOf = (id, keep = null) => {
  const list = [...sourcesOf(id), ...suppsOf(id)], open = list.length ? materialOf(id, keep) : 0;
  return open ? list.map(s => ({ ...s, closed: open === 1 })) : [];
};
const isSide = id => /^(supp|src):/.test(id || "");
// The lines the questions shown name in a passage beside them (a question's `lines`: those of the parts drawn, shown:
// [{id, keep}]), as boxes on it: on a sheet's page ({page, rect}, fractions of the page) or on a source's extract
// ({piece, rect}, its pt)
const lineBoxes = (shown, s) => shown.flatMap(({ id, keep }) => {
  const e = C.byId[id], drawn = l => !l.part || !keep || keep.some(k => k === l.part || k.startsWith(`${l.part}.`) || l.part.startsWith(`${k}.`));
  if (s.key ? s.q !== id : e?.source?.paper !== s.paper) return [];
  return (C.q[id]?.lines || []).filter(drawn).flatMap(l => l.boxes.filter(b => s.key ? s.keys.includes(b.piece) : b.sheet === s.n));
});
const lineMark = r => `<i class="ln-mark" style="left: ${100 * r[0]}%; top: ${100 * r[1]}%; width: ${100 * (r[2] - r[0])}%; height: ${100 * (r[3] - r[1])}%"></i>`;
// a sheet's pages drawn (sheetPages): its lines marked once the questions shown are in, and scrolled to
function fillLines(frame) {
  const shown = JSON.parse(frame.dataset.shown), s = suppById(frame.dataset.sheet);
  delete frame.dataset.shown;
  need(shown.map(x => x.id)).then(() => {
    const imgs = $$(".sp-img", frame);
    if (!frame.isConnected) return;
    for (const m of lineBoxes(shown, s)) imgs[m.page]?.querySelector("img").insertAdjacentHTML("afterend", lineMark(m.rect));
    toLines(frame);
  }, () => {});
}
// The first of them in view in what scrolls the passage, a quarter of the way down, and kept there as the passage is
// sized again (a panel fitting its width), until the reader moves it
function toLines(root) {
  const m = $(".ln-mark", root);
  let box = m?.parentElement;
  while (box && box !== document.body && !/(auto|scroll)/.test(getComputedStyle(box).overflowY)) box = box.parentElement;
  if (!box || box === document.body) return;
  const put = () => { box.scrollTop += m.getBoundingClientRect().top - box.getBoundingClientRect().top - box.clientHeight / 4; };
  const held = new ResizeObserver(put), moves = ["wheel", "pointerdown", "touchstart", "keydown"];
  const free = () => { held.disconnect(); for (const t of moves) box.removeEventListener(t, free); };
  held.observe(root);
  for (const t of moves) box.addEventListener(t, free, { passive: true });
  put();
}
// what one of them is, and what they are called together: "Passage", "Sources", "Maps", "Sources and sheets"
const sideKind = s => s.key ? (s.keys.includes("source:case") ? sharedName(C.byId[s.q]) : "Source") : s.map ? "Map" : isWorksheet(s) ? "Worksheet"
  : C.id.endsWith("-latin") ? "Prescribed text" : /source booklet/i.test(s.title) ? "Source booklet" : /^(Passages|Case study)$/.test(s.title) ? s.title : "Supplementary sheet";
const manyOf = kind => /(s|Stimuli)$/.test(kind) ? kind : kind.endsWith("y") ? `${kind.slice(0, -1)}ies` : `${kind}s`;
function sidesName(list) {
  const all = [...new Set(list.map(sideKind))], kinds = all.length > 1 ? all.filter(k => k !== "Instructions") : all;
  if (kinds.length === 1) return list.length > 1 || list[0].keys?.length > 1 ? manyOf(kinds[0]) : kinds[0];
  return kinds.every(k => /^(Passages?|Text)$/.test(k)) ? "Passages" : list.every(s => s.key) ? "Sources" : "Sources and sheets";
}
// a sheet's name where space is short: "Sheet 1", "Map A", "Source B"
// (a sheet's name where it has one of its own, as its questions call it: Higher Applications of Mathematics' "Honeybees")
const suppShort = s => s.key ? s.title : !/^\d*$/.test(s.n || "") ? s.n
  : /^(supplementary sheet|image for use with)/i.test(s.title) ? `Sheet${s.n ? ` ${s.n}` : ""}` : s.title.replace(/^\d+\.\s*/, "");
const suppShorter = s => suppShort(s).replace(/^Supplementary (\w)/, (_, c) => c.toUpperCase());   // ("Source booklet")

// A sheet's pages as images (Practice's panel, a question's page): each page with most of its margin cut away (its crop,
// from build.py), the image moved and scaled inside a box of the crop's shape.
// A page printed turned (a landscape drawing on a portrait page: its turn, the degrees clockwise to read it) is shown
// upright, its box the crop's shape turned. The pages zoom together in their frame, as a PDF reader's do (zoomview.js
// frSheet). Over each page, its text where it has a layer (sheetText). A page that
// is a large picture (an Ordnance Survey map) is drawn from a smaller copy until it is drawn larger (fullCheck).
// Each box has its height before its picture loads, as a question's lines are placed and scrolled to by it (toLines)
const sheetImg = (s, { src, full, text, crop: [x0, y0, x1, y1] }, k) => `<div class="sp-img" style="width: ${100 / (x1 - x0)}%; height: ${100 / (y1 - y0)}%; left: ${-100 * x0 / (x1 - x0)}%; top: ${-100 * y0 / (y1 - y0)}%">
  <img src="${src}"${full ? ` data-full="${full}"` : ""} alt="${text ? "" : `${esc(s.title)}, page ${k + 1}`}" loading="lazy">${text ? `<div class="sp-text" data-text="${text}"></div>` : ""}</div>`;
// A large picture's copy gives way to the picture once it is drawn wider than the copy's pixels (zoomed in, full
// screen), the picture swapped in when it has loaded: a map's 5-8 MB only for those who look closer
const fullObs = new ResizeObserver(es => { for (const en of es) fullCheck(en.target); });
document.addEventListener("load", ev => { if (ev.target.dataset?.full) fullCheck(ev.target); }, true);
function fullCheck(img) {
  const url = img.dataset.full;
  if (!url || !img.naturalWidth || img.getBoundingClientRect().width * devicePixelRatio <= img.naturalWidth * 1.1) return;   // (as drawn: zoomed, by a transform)
  delete img.dataset.full;
  fullObs.unobserve(img);
  const big = new Image();
  big.onload = () => { img.src = url; };
  big.src = url;
}
// A page's text layer: the export's runs of text (each a line's stretch in one size: its
// words, where its baseline starts, its size and printed width, its turn), laid over the page invisibly so that they
// are selected, copied, found by the browser's Find and read aloud, each at its size (a share of the page's width:
// the layer's own, cqw, so a zoomed sheet's grows with it) and stretched to its printed width. A sheet's layers are
// filled once one of its pages is near the screen, all of them at once (Find sees every page); nothing of the
// papers' fonts, only their words (drawn in sqa-font, unseen).
const textFiles = new Map();
const textObs = new IntersectionObserver(es => { for (const en of es) if (en.isIntersecting) for (const l of $$(".sp-text:not(.on)", en.target.closest(".sp-doc") || en.target)) fillText(l); }, { rootMargin: "800px" });
new MutationObserver(ms => { for (const m of ms) for (const n of m.addedNodes) if (n.nodeType === 1) {
  for (const l of n.matches(".sp-text") ? [n] : n.querySelectorAll(".sp-text")) textObs.observe(l);
  for (const img of n.querySelectorAll("img[data-full]")) fullObs.observe(img);
  for (const d of n.matches(".src-stack") ? [n] : n.querySelectorAll(".src-stack")) fillSource(d);
  for (const f of n.matches(".sp-frame[data-shown]") ? [n] : n.querySelectorAll(".sp-frame[data-shown]")) fillLines(f);
} }).observe(document.body, { childList: true, subtree: true });
// what is drawn in a box fitted again as the box's width changes (only then: a new scale changes its height)
const widthFitter = () => new ResizeObserver(es => { for (const { target: d, contentRect: r } of es) if (d.isConnected && Math.abs(r.width - (d._w ?? -9)) > 1) { d._w = r.width; fit(d); } });
const loadFailed = (box, what = "question") => { box.innerHTML = `<p class="hint">This ${what} failed to load.</p>`; };
const srcObs = widthFitter();
// a source's extracts (sheetPages'), one under another in one desk and one frame, drawn once their question is in, at
// the questions' zoom within their width, fitted again as that changes
function fillSource(stack) {
  const s = sourceById(stack.dataset.src);
  if (!s || stack.firstChild) return;
  need([s.q]).then(() => {
    const q = C.q[s.q], keys = s.keys.filter(k => q?.pieces?.[k]), marks = lineBoxes(JSON.parse(stack.dataset.shown || "[]"), s);
    if (!stack.isConnected || stack.firstChild || !keys.length) return;
    const desk = document.createElement("div"), credits = [];
    desk.className = "desk src-desk";
    const sheets = keys.map(k => {
      const d = drawSource(q, k, state.page === "practice" && PR.run ? prCalled(s.q) : null), x0 = Math.min(0, q.pieces[k].x0 || 0);
      d.el.insertAdjacentHTML("beforeend", marks.filter(m => m.piece === k).map(({ rect: [a, b, c, e] }) => lineMark([(a - x0) / d.w, b / d.h, (c - x0) / d.w, e / d.h])).join(""));
      credits.push(...d.credits.filter(c => !credits.includes(c)));
      return sheet(d, { pad: 16 });
    });
    stack.appendChild(desk);
    frameInto(desk, sheets, `${s.id}|src`, credits.length ? creditsHtml(credits) : "");
    desk.dataset.zarea = "";
    fit(stack);
    srcObs.observe(stack);
    toLines(stack);
  }, () => loadFailed(stack, "source"));
}
// A page's words are laid out once at the page's own size (a point a pixel) and scaled to its width by a transform as
// that changes (textFit): a zoom step moves 17 boxes, not the data booklet's 4,109 words laid out again (at 2 frames a
// second)
const textFit = new ResizeObserver(es => { for (const { target: l, contentRect: r } of es) if (l.firstChild) l.firstChild.style.transform = `scale(${r.width / l._tw})`; });
async function fillText(layer) {
  layer.classList.add("on");
  textObs.unobserve(layer);
  const url = layer.dataset.text;
  if (!textFiles.has(url)) textFiles.set(url, fetch(url).then(r => r.ok ? r.json() : null).catch(() => null));
  const t = await textFiles.get(url);
  if (!t || !layer.isConnected) return;
  const px = v => `${+v.toFixed(2)}px`;
  const sep = (r, was) => Math.abs(r.y - was.y) >= Math.max(r.size, was.size) * .7 ? "<br>"            // (another line)
    : r.x - was.x - was.w < Math.min(r.size, was.size) * .15 || /\s$/.test(was.s) || /^\s/.test(r.s) ? "" : " ";   // (touching, a script's: nothing)
  layer._tw = t.w;
  layer.innerHTML = `<div class="sp-words" style="width:${px(t.w)};height:${px(t.h)}">${t.runs.map((r, i) => `${i ? sep(r, t.runs[i - 1]) : ""}<span style="left:${px(r.x)};top:${px(r.y)};font-size:${px(r.size)}${r.a ? `;--a:${r.a}deg` : ""}">${esc(r.s)}</span>`).join("")}</div>`;
  // (between runs what a copy holds between them: a space, nothing where they touch, a line break where the next is lower)
  const spans = [...layer.firstChild.querySelectorAll(":scope > span")], widths = spans.map(x => x.offsetWidth);   // (all written, then all measured, then all set)
  spans.forEach((x, i) => { if (widths[i]) x.style.setProperty("--k", +(t.runs[i].w / widths[i]).toFixed(4)); });
  textFit.observe(layer);
}
const sheetPage = s => (pg, k) => {
  const { aspect, turn } = pg, img = sheetImg(s, pg, k);
  const inner = turn ? `<div class="sp-turned" style="width: ${100 * aspect}%; aspect-ratio: ${aspect}; transform: translate(-50%, -50%) rotate(${turn}deg)">${img}</div>` : img;
  const flex = s.spread && !turn ? `; flex: ${aspect} 1 0` : "";   // (a spread's pages one height, their widths by aspect)
  return `<div class="sp-page" style="aspect-ratio: ${turn ? 1 / aspect : aspect}${flex}">${inner}</div>`;
};
// a sheet's pages: one after another; a spread's side by side (unturned: its picture runs across the fold), as printed.
// A supplementary sheet's (a map's) are dragged about once zoomed (sp-drag); the course's keep the mouse for their
// words. Their printed width (pw) is their zoom's 100 %, and a large picture's pixels across (px) let it zoom further
// (zoomview.js frSheet).
// Under a supplementary sheet's pages, the acknowledgements its booklet prints for it, as a question's are under it
// ("Source B" and its photograph's licence). On it, the lines the questions shown name (shown: [{id, keep}]: fillLines,
// fillSource)
const sheetPt = ({ w, size, crop: [x0, y0, x1, y1], turn }) => !size ? w || 0   // (a page's printed width as shown: its picture a point a pixel,
  : turn % 180 ? (y1 - y0) * size[1] : (x1 - x0) * size[0];                        //  but a map's, finer: its page's size)
const sheetPages = (s, shown = []) => { const lines = shown.length ? ` data-shown="${esc(JSON.stringify(shown))}"` : "";
  if (s.key) return `<div class="src-stack" data-src="${s.id}"${lines}></div>`;
  const spread = s.spread && !s.pages.some(p => p.turn), ws = s.pages.map(sheetPt), pw = spread ? ws.reduce((a, b) => a + b, 0) : Math.max(...ws);
  return `<div class="sp-frame"${s.id?.startsWith("supp:") ? ` data-sheet="${s.id}"${lines}` : ""}>
  <div class="zm-view sp-scroll"><div class="zm-extent"></div><div class="sp-doc${s.id?.startsWith("supp:") ? " sp-drag" : ""}"${pw ? ` data-pw="${pw}"` : ""}${s.pages.some(p => p.px) ? ` data-px="${Math.max(...s.pages.map(p => p.px || 0))}"` : ""}>${
  spread ? `<div class="sp-spread">${s.pages.map(sheetPage(s)).join("")}</div>` : s.pages.map(sheetPage(s)).join("")}${s.credits?.length ? creditsHtml(s.credits) : ""}</div></div></div>`; };

// ---------- questions on the pages: the answer key, sheets at the zoom chosen, thumbnails ----------
const answerKey = e => html(`<div class="answer-key"><span>Answer</span><b>${esc(e.answer)}</b></div>`);

// the sheets (ui.js) fitted to their container's width at the zoom chosen
const roomOf = el => { const cs = getComputedStyle(el); return el.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight); };
const sheetRoom = s => roomOf(s.closest(".zm-view") || s.parentElement);   // (a frame's sheets as wide as its room, not their doc's)
function fit(root = document) {
  const todo = [];                                         // (every size read, then every sheet scaled: no layout between)
  for (const s of $$(".sheet", root)) {
    const f = s._fit;
    if (!f || !s.parentElement) continue;
    const avail = sheetRoom(s);
    if (avail <= 0) continue;
    f.h ??= s.firstChild.offsetHeight;
    todo.push([s, clamp(avail / f.w, 0.2, f.pref ?? state.zoom * PRINT)]);
  }
  for (const [s, z] of todo) {
    scaleBox(s.firstChild, z, s._fit.w, s._fit.h);
    s.closest(".zm-doc")?.style.setProperty("--qz", z);    // (the lines under it at its words' size: structure.css)
  }
  for (const v of new Set(todo.map(([s]) => s.closest(".zm-view")))) frFit(v);
}
// the largest question size the page can draw (of the printed size): its widest room for a sheet drawn at the size
// chosen, or, with none on the page, the main column's for a page's width
function zoomRoom() {
  const rooms = $$(".sheet").filter(s => s._fit && s._fit.pref == null && s.parentElement).map(s => sheetRoom(s) / s._fit.w);
  return (rooms.length ? Math.max(...rooms) : roomOf($("#main")) / PAGE.w) / PRINT;
}
// thumbnails drawn when they come into view (their question loaded first), kept for the next render; a box fits its
// question to its width (the top shows), or whole (data-whole: the question scaled to fit the box). The last THUMBS
// used are kept, the course's only: every one ever drawn held a long session's memory (a Physics question's drawing
// is about 1,100 nodes; paging through a course kept them all, other courses' too)
const thumbs = new Map(), THUMBS = 120;                    // (five pages of Browse's results)
onCourse(() => { for (const k of thumbs.keys()) if (!k.startsWith(`${C.id}/`)) thumbs.delete(k); });
function keepThumb(key, s) {                               // (the newest last; the oldest not on the page let go past THUMBS)
  thumbs.delete(key);
  thumbs.set(key, s);
  for (const [k, v] of thumbs) { if (thumbs.size <= THUMBS) break; if (!v.isConnected) thumbs.delete(k); }
}
const thumbObserver = new IntersectionObserver(entries => {
  for (const en of entries) {
    if (!en.isIntersecting) continue;
    const box = en.target, id = box.dataset.thumb;
    thumbObserver.unobserve(box);
    whenLoaded(box, id, q => {
      const keep = box.dataset.keep?.split(" ") || null;    // (data-keep: the parts drawn, as Browse's filters leave them)
      const key = `${C.id}/${id}${C.byId[id]?.local ? `@${C.byId[id].modified}` : ""}|${box.dataset.whole ? "whole" : "top"}|${box.dataset.keep || ""}`;   // (yours: as last saved)
      let s = thumbs.get(key);
      if (!s || s.isConnected) {
        s = sheet(drawQuestion(q, { marks: false, keep }), { pad: 16, pref: 99, cls: "thumb-sheet" });
        s.dataset.ink = id;                                // (its drawing shown on it: ink.js)
      }
      box.appendChild(s);
      keepThumb(key, s);
      fitThumb(box);
    }, () => loadFailed(box));
  }
}, { rootMargin: "400px" });
function fitThumb(box) {
  const s = box.firstElementChild;
  if (!s?._fit) return;
  if (!box.dataset.whole) return fit(box);
  const cs = getComputedStyle(box), h = box.clientHeight - parseFloat(cs.paddingTop) - parseFloat(cs.paddingBottom);
  scaleBox(s.firstChild, Math.max(0.1, Math.min(roomOf(box) / s._fit.w, h / s._fit.h)), s._fit.w, s._fit.h);
}
const observeThumbs = root => { for (const box of $$("[data-thumb]", root)) thumbObserver.observe(box); };

const resizeObs = widthFitter();
const modeObs = new ResizeObserver(([en]) => {
  const mode = MODES.find(([min]) => en.contentRect.width >= min)[1];
  if (mode !== state.mode) { state.mode = mode; closePop(); navbar(); } else measureNav();
});
// A page's foot: Qualifications Scotland's wording where the page shows its questions, the start page's own line about
// the site's content, no wording where no question is shown (the wording is kept wherever
// the original questions are shown); then About, the site's contact address (build.py's CONTACT), where to report an issue (ISSUES) and who made it, linked
// to their GitHub (MAKER). The builder has no
// foot (its paper carries the wording, as Practice's one-screen page does in its own scroll), and Browse's is under its
// results, so the filters' column runs to the page's end and nothing pushes them up (browse.js)
const contactLink = () => `<a href="mailto:${esc(SITE.contact)}">${esc(SITE.contact)}</a>`;
const makerLink = ([who, at]) => `<a class="sf-maker" href="${esc(at)}" target="_blank" rel="noopener">${esc(who)}</a>`;
const footHtml = words => `<div class="sf-in">${words ? `<p>${esc(words)}</p>` : ""}<p><a class="sf-about" href="${C ? addressOf("about") : `${BASE_PATH}about`}" ${C ? 'data-go="about"' : 'data-act="root-about"'}>About and privacy</a>${SITE.contact ? `&nbsp;· <span class="sf-item">Contact: ${contactLink()}</span>` : ""}${SITE.issues ? `&nbsp;· <span class="sf-item"><a href="${esc(SITE.issues)}" target="_blank" rel="noopener">Report issues</a></span>` : ""}${SITE.maker ? `&nbsp;· <span class="sf-item">Made by ${makerLink(SITE.maker)}</span>` : ""}</p></div>`;   // (no course yet: About at /about, rootRoute; each item kept on one line, a dot with the one before it)
function pageFoot() {                                      // the page's wording: QS_WORDS, SITE_WORDS, "" (none) or null (no foot)
  switch (state.page) {
    case "home": return SITE_WORDS;
    case "about": return "";                               // (its text gives the wording)
    case "build": case "browse": return null;
    case "practice": return prShowsQuestions() ? QS_WORDS : "";
    case "library": return $("#main [data-thumb]") ? QS_WORDS : "";   // (questions of yours listed)
    default: return QS_WORDS;                              // (a question's page, the editor)
  }
}
function setFoot() {
  const words = pageFoot(), foot = $("#sitefoot");
  foot.hidden = words === null;
  foot.innerHTML = words === null ? "" : footHtml(words);
}
const popScrolled = () => { if ($(".pop-layer:not(.as-sheet, .as-screen, .ed-keep)")) closePop(); };   // (the formula editor stays: a touch keyboard scrolls)
function shell() {
  $("#app").innerHTML = `<a class="skip" href="#main" data-act="skip">Skip to content</a><header class="navbar" id="navbar"></header><main class="main" id="main" tabindex="-1"></main><footer class="site-foot" id="sitefoot"></footer>
    <nav class="bottomnav" id="bottomnav" aria-label="Main" hidden></nav><div class="toasts" id="toasts" aria-live="polite"></div><div id="layer"></div>`;
  resizeObs.observe($("#main"));
  layerObs.observe($("#layer"), { childList: true });       // (a window closed: focus back where it was, ui.js)
}

// ---------- page parts ----------
const unitTag = (u, long = false) => u ? `<span class="tag unit" data-unit="${u}"><i class="dot"></i>${esc(long ? C.unit[u]?.name || u : unitShort(u))}</span>` : "";
const addBtn = (id, { kind = "", sm = false } = {}) => {
  const inPaper = state.basket.includes(id);
  return `<button class="btn ${kind}${sm ? " sm" : ""} add" data-add="${id}" aria-pressed="${inPaper}" title="${inPaper ? "In paper" : "Add to paper"}">${icon(inPaper ? "check" : "plus")}<span class="lbl">${inPaper ? "In paper" : "Add to paper"}</span></button>`;
};
// The units with three-state boxes, each opened for its topics (Browse's filters, Practice's): the units and topics
// counted; acts: what the unit's box, its opener and a topic's box do (data-act and the topic's data attribute)
function unitTree({ chosen, open, count, unitCount, acts }) {   // (a unit's box picks every topic; its name opens or closes them, or toggles a one-topic unit)
  const unit = u => {
    const ts = topicsOfUnit(u.id);
    if (!ts.length) return "";
    const n = ts.filter(t => chosen.has(t)).length, st = n === 0 ? "false" : n === ts.length ? "true" : "mixed";
    const solo = soloUnit(u.id), shown = !solo && open.has(u.id);
    return `<div class="b-unit" data-unit="${u.id}"><div class="b-unit-row">
        <button class="b-box" data-act="${acts.unit}" data-v="${u.id}" role="checkbox" aria-checked="${st}" aria-label="${esc(u.name)}${solo ? "" : ": every topic"}"><span class="box">${icon(st === "mixed" ? "minus" : "check")}</span></button>
        <button class="b-unit-open" data-act="${solo ? acts.unit : acts.open}" data-v="${u.id}"${solo ? ' tabindex="-1"' : ` aria-expanded="${shown}" title="${shown ? "Hide" : "Show"} its topics"`}><i class="dot"></i><span class="b-unit-name">${esc(u.name)}</span><span class="count">${unitCount(u.id)}</span>${solo ? "" : icon(shown ? "up" : "down")}</button></div>
      ${shown ? `<div class="b-topics">${ts.map(t => checkbox(`${acts.topic}="${t}" ${chosen.has(t) ? "checked" : ""}`, esc(topicName(t)), `<span class="count">${count[t] || 0}</span>`)).join("")}</div>` : ""}</div>`;
  };
  return `<div class="b-tree">${unitGroups().map(g => `<div class="b-usec">${g.name ? `<h4 class="fgroup-title">${esc(g.name)}</h4>` : ""}${g.units.map(unit).join("")}</div>`).join("")}</div>`;
}

// ---------- QR codes ----------
// A QR code of a link, in a box (the maker, qrcode-generator, served with the site: build.py; loaded the first time one
// is needed)
function qrInto(sel, link, size) {
  loadScript("qrcode/qrcode.js").then(() => {
    const box = $(sel);
    if (!box) return;
    try { const qr = qrcode(0, "L"); qr.addData(link); qr.make(); box.innerHTML = qr.createSvgTag(Math.max(2, Math.floor(size / qr.getModuleCount())), 3); }
    catch { box.innerHTML = `<span class="hint">Too long for a QR code. Share the link instead.</span>`; }
  }, () => { const box = $(sel); if (box) box.innerHTML = `<span class="hint">The QR code failed to load.</span>`; });
}
// A share window's link: in a box, with a button beside it to copy it; and the device's own share sheet where it has
// one (a phone's or a tablet's, on a secure address only: navigator.share)
const linkRowHtml = link => `<div class="share-link"><label class="field wide"><span class="sr">Link</span><input readonly value="${esc(link)}"></label>${iconbtn("copy", "Copy the link", 'data-act="copy-link"')}</div>`;
const shareSheet = (title, url) => navigator.share?.({ title, url }).catch(() => {});   // (cancelled: nothing)

// ---------- share links: a list of questions in a few characters ----------
// Each question as three characters: its version's place in the profile's codes, its year, paper and number packed into
// 18 bits (a full exam's 40 or so make about 120, and the whole bank fits a QR code). A course whose ids the converter
// did not name so goes as its ids, "~" before each.
const B64 = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_";
const ID_RX = /^(.+)_(\d{4})_p(\d)_q(\d+)$/;
const codePrefixes = () => C.profile.share_codes || [...new Set(C.series.map(s => s.folder))];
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
// An address is <base><course>/<page>[/<arg>]: /higher-physics/browse, /higher-physics/question/<id>,
// /higher-physics/practice/results; a course's start page <base><course> (its old /home put right in place, as the
// host's _redirects sends it on). The base is where the site is served (the page's <base href>, its root "/").
// A shared set or paper rides in the fragment (/higher-physics/practice#s-…,
// /higher-physics/build#p-…), which never goes to the server. Moving between pages changes the address in place
// (history.pushState); a reload or a link opens the same page (the host serves the site's page at every address).
const PAGES = [["browse", "Browse", "Browse"], ["practice", "Practice", "Practice"], ["build", "Paper builder", "Paper"], ["library", "My library", "Library"]];
const ROUTES = ["home", "browse", "question", "practice", "build", "library", "edit", "about"];
const BASE_PATH = new URL(document.baseURI).pathname;
const addressOf = (page, arg = null, course = C.id) => `${BASE_PATH}${course}${page === "home" ? "" : `/${page}`}${arg ? `/${encodeURIComponent(arg)}` : ""}`;   // (the start page: /<course>)
const decoded = s => { try { return decodeURIComponent(s); } catch { return s; } };   // (a malformed escape: as it is)
function here() {                                          // what the address names: {course, page, arg}
  const [course = null, page = null, ...rest] = location.pathname.slice(BASE_PATH.length).split("/").filter(Boolean).map(decoded);
  return { course, page, arg: rest.join("/") || null };
}
// What leaving the page would lose (the editor's changes, the builder's paper not saved): the browser asks first
const unsavedChecks = [], unsaved = () => unsavedChecks.some(fn => fn());
addEventListener("beforeunload", ev => { if (!reloading && unsaved()) { ev.preventDefault(); ev.returnValue = ""; } });
const routeHooks = [], renderHooks = [];
const onRoute = fn => routeHooks.push(fn);                 // (a page's own, run with where the address now goes before it is drawn: its windows closed on leaving)
const onRender = fn => renderHooks.push(fn);               // (run after any page is drawn: what changed kept)
const state = {
  page: null, arg: null, mode: "desktop",                  // the page shown (ROUTES) and what it shows (a question's id…)
  course: null,                                            // the course shown ({level, subject})
  starred: new Set(store.get("starred-courses", [])),
  cpStarEdit: false,                                       // (the course pickers' Choose starred)
  popAnchor: null,
  zoom: ZOOMS.includes(store.get("zoom")) ? store.get("zoom") : 1, tab: "question", fromBrowse: false,
  keys: store.get("keys", true),                           // the one-key shortcuts (Settings' Keyboard shortcuts: keysOn)   // fromBrowse: a question's page opened from Browse
  adding: false,                                           // Browse opened from the builder's Add questions (its bar back to the paper)
  basket: [],                                              // the paper's questions (paper.js)
};
store.watch("starred-courses", [], v => { state.starred = new Set(v); });   // (another tab's)
function go(page, arg = null, search = "") {              // (to a page of the course shown, with its query if any; the same
  const url = addressOf(page, arg);                        //  address: drawn again)
  if (url === location.pathname && (!search || search === location.search)) return route();
  history.pushState(null, "", url + search);
  moved();
}
function moved() {                                         // (the address changed: by go, Back or Forward)
  const to = here();
  arriving = location.pathname;
  for (const fn of routeHooks) fn(to);
  closePop();
  $("#layer").innerHTML = "";                              // (a window open: closed with its page)
  route();
}
function redirect(page, why) {                             // (a page that cannot be drawn: another in its place, Back not
  history.replaceState(null, "", addressOf(page));         //  returning to it)
  toast(why);
  route();
}
const NOT_HERE = "Question not found.";
function route() {
  const at = here();
  if (!C || !at.course) return rootRoute();               // (the site's start page; with no course yet, About from its foot too)
  if (at.course === "about" && !at.page) Object.assign(at, { course: C.id, page: "about" });   // (/about, the site's start page's: the course's About)
  if (at.course !== C.id && hasData(at.course)) {          // (another course's address: Back or Forward over a change of course)
    $("#main").innerHTML = `<p class="hint loading">Loading…</p>`;
    loadCourse(at.course).then(() => { state.course = { level: C.levelId, subject: C.subject }; navbar(); route(); }, () => courseFailed(at.course, route));
    return;
  }
  const page = ROUTES.includes(at.page) ? at.page : "home", arg = page === at.page ? at.arg : null;
  if (at.course && !hasData(at.course)) toast(`Course not found. Showing ${C.name} instead.`);   // (said, not a silent move)
  else if (at.page && page !== at.page) toast("Page not found. Showing the start page instead.");
  const url = addressOf(page, arg);                        // (the address as the site writes it: an unknown course the current one's, an unknown page or none the start page)
  if (url !== location.pathname) history.replaceState(null, "", url + location.hash);
  const changed = page !== state.page || arg !== state.arg;
  state.page = page; state.arg = arg;
  if (changed && page !== "question") state.tab = "question";
  render();
  if (changed) window.scrollTo(0, 0);
}
let retry = null;
function courseFailed(id, again) {                         // (a course's data not fetched: said in the page, with Try again)
  $("#main").innerHTML = `<div class="empty"><span class="empty-icon">${icon("info")}</span><h2>${esc(SITE.courses.find(c => c.id === id).name)} failed to load</h2>
    <p>Check your connection and try again.</p>${btn("Try again", "", { kind: "primary", attrs: 'data-act="retry"' })}</div>`;
  retry = again;
}
// what a page draws, loaded before it renders (Browse loads its own as cards come into view)
const pageNeeds = () => ({ question: [state.arg], build: state.basket, edit: [state.arg, C.byId[state.arg]?.from], practice: prPaperIds() }[state.page] || []).filter(Boolean);
let drawn = null;                                          // (the page last drawn: page|arg)
function render() {
  const main = $("#main"), needs = pageNeeds(), missing = needs.filter(id => C.byId[id] && !C.q[id]);
  const [part, partName] = (state.page !== "practice" || prPaperIds().length) && PARTS[state.page] || [], opening = part && !partsIn.has(part);   // (its questions and its scripts fetched together)
  if (missing.length || opening || (needs.length && !facesReady(needs))) {
    main.innerHTML = `<p class="hint loading">${opening ? `Opening ${partName.toLowerCase()}…` : "Loading questions…"}</p>`;
    const or = (load, words) => load.catch(err => { throw new Error(words(err)); });   // (what failed, said in the page)
    Promise.all([or(need(needs), err => `The questions failed to load (${esc(err.message)}).`),
                 opening && or(loadPart(part), () => `${partName} failed to load. Check your connection and reload.`)])
      .then(() => render(), err => { main.innerHTML = `<p class="hint">${err.message}</p>`; });
    return;
  }
  main.classList.toggle("ea-main-page", state.page === "edit");   // (the editor's page: its own bars, edge to edge)
  setBare(state.page === "edit" && state.mode !== "phone" && matchMedia("(pointer: coarse)").matches);   // (a phone's says it needs a bigger screen)
  const draw = () => ({ home: renderHome, browse: renderBrowse, question: m => renderQuestion(m, state.arg), practice: renderPractice,
     build: m => renderBuild(m), library: renderLibrary, edit: m => renderEdit(m, state.arg), about: renderAbout })[state.page](main);   // (a part's: named once loaded)
  const same = drawn === `${state.page}|${state.arg}`;
  drawn = `${state.page}|${state.arg}`;
  if (same) keepingFocus(main, draw); else { draw(); focusHeading(main); }   // (the same page again: its control keeps the focus; a new one says so)
  setActiveNav();
  setFoot();
  fit(main);
  document.title = pageTitle();
  pageHead();
  for (const fn of renderHooks) fn();
}
// What a search engine reads of the page beside its title, kept as the page the app is drawn on has it, and as the
// build writes them (build.py write_pages, question_page): a question's page its own description, its title and
// opening words, and its own canonical address; any other page the description of the page it was opened at, and its
// canonical only where the address is the one it names, so none ever names another page (the start page's, /, served
// at every address without a page, kept where the app has moved such an address to /: rootRoute)
const HEAD = { description: $('meta[name="description"]')?.content, canonical: $('link[rel="canonical"]')?.href ?? null };
function pageHead() {
  const e = state.page === "question" && C?.byId[state.arg];
  let description = HEAD.description, canonical = HEAD.canonical && new URL(HEAD.canonical).pathname === location.pathname ? HEAD.canonical : null;
  if (e && !e.local) {
    const sup = d => [...d].map(c => "⁻⁰¹²³⁴⁵⁶⁷⁸⁹"["-0123456789".indexOf(c)]).join("");   // (a power as printed, not search's "^")
    const words = bkWords(C.q[e.id] || {}).replace(/\^(-?\d+)/g, (_, d) => sup(d)), lead = `${C.title} ${titleOf(e)}: `, room = 158 - lead.length;
    description = lead + (words.length > room ? `${words.slice(0, words.lastIndexOf(" ", room - 1))}…` : words);
    canonical = `https://${SITE.domain}${addressOf("question", e.id)}`;
  }
  if (description) $('meta[name="description"]')?.setAttribute("content", description);
  let link = $('link[rel="canonical"]');
  if (!canonical) link?.remove();
  else (link ||= document.head.appendChild(Object.assign(document.createElement("link"), { rel: "canonical" }))).href = canonical;
  // where the page sits, as build.py's crumbs: a course's start page, Browse, Practice's setup and a question's page
  const trail = e && !e.local ? [["Browse", addressOf("browse")], [titleOf(e), addressOf("question", e.id)]]
    : C && !state.arg && { home: [], browse: [["Browse", addressOf("browse")]], practice: [["Practice", addressOf("practice")]] }[state.page];
  let ld = $("#ld-crumbs");
  if (!trail) return ld?.remove();
  const items = [["Home", BASE_PATH], [C.title, addressOf("home")], ...trail].map(([name, at], i) => ({ "@type": "ListItem", position: i + 1, name, item: `https://${SITE.domain}${at}` }));
  (ld ||= document.head.appendChild(Object.assign(document.createElement("script"), { type: "application/ld+json", id: "ld-crumbs" })))
    .textContent = JSON.stringify({ "@context": "https://schema.org", "@type": "BreadcrumbList", itemListElement: items });
}
// A page's title in the words people search for, as the build titles the pages search engines read (build.py's
// write_pages): "Higher Physics 2026 Paper 2 Question 7 – Wave-particle duality | ExamBank Scot"
const titleOf = e => { const s = seriesOf(e); return `${year(e)}${partOf(e, true)} Question ${e.source.q}${s.tag ? ` (${s.long || s.tag})` : ""}`; };   // (build.py's question_name)
function pageTitle() {
  if (!C || !state.page) return `${SITE.name} – SQA Past Paper Questions for N5, Higher and Advanced Higher`;   // (the site's start page: build.py's start_page)
  const e = C.byId[state.arg], t = C.title;
  const own = { home: `${t} Question Bank – Past Paper Questions by Topic`, browse: `${t} Past Paper Questions by Topic`,
                practice: `${t} Practice Questions with Marking Schemes`, about: "About",
                question: e && (e.local ? longLabel(e) : `${t} ${titleOf(e)}${e.topics[0] ? ` – ${shortTopic(e.topics[0])}` : ""}`),
                edit: e && `Editing ${shortLabel(e)} · ${t}` }[state.page];
  return `${own ?? `${pageLabel(state.page)?.[1]} · ${t}`} | ${SITE.name}`;
}
function redraw() { const y = scrollY; render(); window.scrollTo(0, y); }   // (the page drawn again where it is scrolled)

const BACK_NAMES = { browse: "Browse", build: "Paper builder", library: "My library" };
document.addEventListener("click", ev => { if (ev.target.closest?.('a[href="#"]')) ev.preventDefault(); }, true);   // (an action's link goes nowhere)
document.addEventListener("click", ev => {
  const t = ev.target.closest("[data-go],[data-act],[data-add]");
  if (!t || t.disabled) return;
  const real = t.tagName === "A" && !!t.getAttribute("href") && t.getAttribute("href") !== "#";
  if (real && ((t.dataset.go && t.target) || ev.ctrlKey || ev.metaKey || ev.shiftKey)) return;   // (a page's link: the browser's own where it
                                                           //  opens elsewhere: its target, Ctrl or Cmd for a tab, Shift for a window)
  if (t.tagName === "A") ev.preventDefault();
  const d = t.dataset;
  if (d.go === "question" && state.page !== "question") state.fromBrowse = state.page === "browse";   // (opened from Browse: it steps through its results)
  if (d.go) return go(d.go, d.arg, real ? new URL(t.href).search : "");
  if (d.add) return toggleBasket(d.add);
  switch (d.act) {
    case "skip": return $("#main").focus();
    case "root": case "root-about":                       // (the site's start page; with no course yet, About by its address)
      if (location.pathname !== BASE_PATH || d.act === "root-about") history.pushState(null, "", d.act === "root" ? BASE_PATH : `${BASE_PATH}about`);
      return moved();
    case "back": return history.back();
    case "tab": return questionTab(d.v);
    case "zoom": {
      const k = ZOOMS.indexOf(state.zoom);
      state.zoom = +d.d === 0 ? 1 : ZOOMS[clamp(k + +d.d, 0, ZOOMS.length - 1)];
      store.set("zoom", state.zoom);
      render();
      if ($(".pop.settings-pop")) refillPop(settingsPop());
      return;
    }
    case "edit": return withEditor(() => editQuestion(d.id || state.arg), addressOf("edit", d.id || state.arg));   // (a bank question: a copy; yours: itself; edpage.js)
    case "new-question": return withEditor(() => edNewQuestion(), location.pathname);
    case "retry": return retry?.();
    case "copy-link": { const box = t.parentElement.querySelector("input"); box.select(); return copyText(box.value); }
  }
});
// a one-key shortcut taken (Practice's letters, M, F, S and numbers; Browse's /, M and S; ?): where they are on (Settings),
// a key with no Ctrl, Alt or Cmd, typed outside a box, with no menu open and no window but the one it acts in (scope)
const TYPED_IN = 'input:not([type="checkbox"], [type="radio"]), select, textarea, [contenteditable]';
const keysOn = (ev, scope) => { const win = $$('[aria-modal="true"]').at(-1);
  return state.keys && !ev.ctrlKey && !ev.metaKey && !ev.altKey && !ev.target.closest?.(TYPED_IN)
    && !$(".pop-layer") && (!win || !!scope?.contains(win)); };
const shortcuts = (o = C ? optionKeys() : [..."ABCDE"], mc = !C || C.entries.some(e => e.type === "mcq")) => [["Practice", [...(mc ? [[`${o[0]}–${o.at(-1)}, 1–${o.length}`, "Answer multiple choice"]] : []), ["M", "Show or hide the marking scheme"], ["F", "Give full marks, while the marking scheme is shown"],
                                   ["S", "Star the question"], ["1, 2, 3…", `Open or close a sheet${mc ? ", on a question that is not multiple choice" : ""}`], ["← →", "Previous or next question"], ["↑ ↓", "Scroll the question"]]],
                   ...(!C || hasCalculator() ? [["Calculator, once clicked", [["0–9 + - * / ^ ( )", "Type a calculation"], ["F, R, P, E", "Fraction, square root, π and e"], ["S, C, T, L, N", "sin, cos, tan, log and ln"], ["Enter", "Work it out"], ["Shift+Enter", "Work it out as a decimal"], ["Delete", "Clear"]]]] : []),
                   ["Browse", [["/", "Search"], ["M", "Switch between the question and its marking scheme"], ["S", "Star the question"], ["← →", "Previous or next result"]]],
                   ["Drawing", [["P", "Pen"], ["H", "Highlighter"], ["T", "Text"], ["R", "Rubber"], ["Esc", "Stop drawing"], ["Ctrl+Z", "Undo"], ["Ctrl+Shift+Z, Ctrl+Y", "Redo"]]],
                   ["Everywhere", [["?", "Show this list"], ["Esc", "Close"]]]];
const shortcutsHtml = () => shortcuts().map(([where, keys]) => `<table class="dtable keys-table"><colgroup><col class="keys-k"><col></colgroup><thead><tr><th colspan="2">${where}</th></tr></thead><tbody>${
  keys.map(([k, does]) => `<tr><td><kbd>${k}</kbd></td><td>${does}</td></tr>`).join("")}</tbody></table>`).join("") + `<p class="hint keys-off">Disable in Settings.</p>`;
document.addEventListener("keydown", ev => {               // (over a menu, Settings' among them: the menu closed for it)
  if (ev.key !== "?" || !state.keys || ev.target.closest?.(TYPED_IN)) return;
  if ($(".pop-layer")) closePop();
  if (keysOn(ev)) { ev.preventDefault(); dialog("Keyboard shortcuts", shortcutsHtml()); }
});
document.addEventListener("keydown", ev => {
  if (ev.key !== "Escape") return;
  if ($(".pop-layer")) { const a = state.popAnchor; closePop(); a?.focus(); }
  else if ($("#layer").innerHTML) $("#layer").innerHTML = "";
});

// ---------- start: the course the address names (or the one last chosen), then the address's page; on a first visit (no
// course named or chosen before) no course, the site's start page ----------
async function start() {
  applyTheme();                                            // (at once: page.html's first script has coloured the page until now)
  setMetrics(SITE.metrics);
  shell();
  document.fonts?.ready.then(() => measureNav());          // (the bar and the page's foot measured again in the site's font)
  if (!SITE.courses.length) { $("#main").innerHTML = `<p class="hint">No course has questions yet.</p>`; return; }
  const named = [here().course, store.get("course")].find(hasData);
  const early = named && readCourse(SITE.courses.find(c => c.id === named)).then(c => { courses[named] ||= c; }, () => {});   // (the course's file
  await Promise.all([bkLoad(), early]);                    //  fetched at once, beside your own questions)
  if (named) {
    try { await loadCourse(named); } catch { return courseFailed(named, () => location.reload()); }
    state.course = { level: C.levelId, subject: C.subject };
  } else state.course = { level: LEVELS[0][0], subject: null };   // (none yet: the picker opens on the first level)
  state.mode = MODES.find(([min]) => $("#app").clientWidth >= min)[1];
  navbar();
  modeObs.observe($("#app"));                              // (the bar drawn again when the width changes its mode)
  addEventListener("scroll", popScrolled, { passive: true });
  addEventListener("popstate", moved);
  if (here().course && !hasData(here().course) && here().course !== "about" && !named) toast("Course not found. Choose a course.");
  route();
}
// The site's start page (/): the course picker as the page (home.js renderRoot), the bar its logo, the course last shown
// (or Choose a subject, its pages greyed) and the theme; with no course yet, About from its foot (/about). Picking a
// course goes to its start page (pickCourse)
function rootRoute() {
  const about = !C && here().course === "about" && !here().page, main = $("#main"), foot = $("#sitefoot");
  if (!about && location.pathname !== BASE_PATH) history.replaceState(null, "", BASE_PATH);
  const changed = state.page !== null || drawn !== (about ? "about" : "root");
  state.page = state.arg = null;
  drawn = about ? "about" : "root";
  main.classList.remove("ea-main-page");
  setBare(false);
  if (about) renderAbout(main); else renderRoot(main);
  focusHeading(main);
  setActiveNav();
  foot.hidden = false;
  foot.innerHTML = footHtml(about ? "" : SITE_WORDS);
  document.title = about ? `About | ${SITE.name}` : pageTitle();
  pageHead();
  if (changed) window.scrollTo(0, 0);
}
document.addEventListener("DOMContentLoaded", () => start().catch(err => {   // (never a blank page)
  console.error(err);
  ($("#main") || document.body).innerHTML = `<div class="empty"><span class="empty-icon">${icon("info")}</span><h2>The site failed to load</h2>
    <p>Check your connection and reload.</p></div>`;
}));
