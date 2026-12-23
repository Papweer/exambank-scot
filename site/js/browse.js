// Browse: finding questions to practise or to put in a paper, and a question's own page. The filters are in a sidebar,
// the main ones there (unit and topic as a tree, type, routine or not, difficulty, kind: chips with counts; the labels a
// course has: labelled) under All
// filters, a window with every filter (marks and years as a bar with two handles) in fixed columns by group and the
// relationships (typeset as printed) along the bottom by unit; the search box above the results; the results as cards
// (or a table), each with the whole question shrunk as its picture; a question opening over the results; Add on each
// result while adding to a paper (the builder's Add questions) and a Select mode for many (a click picks, shift-click a
// run, a press dragged across the results the run it crosses, as in Photos); pages of 24; questions off the current
// course hidden until asked for; the filters in use as chips. Practise these, in Select mode, sends those selected to
// Practice, whose setup has these filters with its own choices. Your own questions (bank.js) are shown when their
// filter asks for them, in place of the bank's.

// ---------- what each question can be filtered by: made for each course from its data ----------
const relText = k => C.rels[k]?.text || k;
const relHtml = k => C.rels[k]?.svg ? (loadGlyphs(C).catch(() => {}), `<span class="b-math">${C.rels[k].svg}</span>`) : esc(relText(k));   // (its glyphs the course's relationships' sheet's)
const GROUP_NAMES = { content: "What it covers", question: "The question", source: "Where it comes from", work: "Your paper and practice", saved: "Your questions" };
let FILTERS = [], FILTER = {}, HAY = {};
function browseFilters() {
  const asked = new Set(C.entries.flatMap(e => e.commands || []));
  const commandsUsed = C.profile.commands.filter(([k]) => asked.has(k));   // (the family's, those this course's questions ask with)
  const kindsOf = e => markedParts(e).map(p => p.kind || e.kind), kindsUsed = new Set(C.entries.flatMap(kindsOf));   // (and the kinds they are)
  // (the questions each choice finds: two filters finding the same are one said twice)
  const found = of => { const by = {}; for (const e of C.entries) if (e.in_spec !== "no") for (const v of new Set(asList(of(e)))) (by[v] ||= []).push(e.id);
    return Object.values(by).map(String).sort().join("|"); };
  const units = found(e => e.topics.length ? e.topics.map(unitOfTopic) : e.unit), sections = found(sectionOf);
  // hidden: not offered, but an address or a kept choice of it still filters, shown as one of the other filters in use
  FILTERS = [
    { id: "topic", name: "Unit and topic", group: "content", main: true, ctl: "topics" },
    ...(sectioned() ? [{ id: "type", name: sectionHead(), group: "question", main: true, hidden: sections === units,
      opts: namedSections() ? courseSections().map(([k]) => [k, shortOfSection(k)]) : courseSections(), get: shownSection }] : []),
    { id: "kind", name: "Question type", group: "question", main: true, hidden: kindsUsed.size < 2 || found(kindsOf) === sections, opts: (C.tax.kinds || []).filter(k => kindsUsed.has(k)).map(k => [k, kindName(k)]), get: kindsOf },   // (by part, as drawn)
    ...(labelled("challenging") ? [{ id: "hard", name: "Difficulty", group: "question", main: true, get: e => markedParts(e).map(hardOf),
      opts: [["yes", "Challenging", "Fewer than half of candidates got it right"], ["no", "Normal", "Most candidates got it right"]],   // (an estimate where a year has no report)
      info: "How well candidates performed on a part. If more than 50% lost marks, it is marked as challenging.", infoSub: "Difficulties for questions without a course report are estimated and may be inaccurate." }] : []),
    ...(labelled("routine") ? [{ id: "demand", name: "Routine or non-routine", group: "question", main: true, get: e => markedParts(e).map(demandOf),
      opts: [["routine", DEMAND_NAMES.routine, "The question leads you through each step."],
             ["non", DEMAND_NAMES.non, "Questions that ask for something extra, such as a step the question doesn't lead you to, an open-ended question or several ideas put together."]],
      info: "Non-routine questions ask for something extra, such as a step the question doesn't lead you to, an open-ended question or several ideas put together." }] : []),
    { id: "marks", name: "Marks", group: "question", ctl: "range", unit: "marks", get: e => e.marks },
    { id: "year", name: "Years", group: "source", ctl: "range", unit: "", get: e => [e, ...copiesOf(e)].map(year) },   // (a copy's years too)
    ...(hasRels() ? [{ id: "rel", name: C.profile.rels.used, group: "content", ctl: "rels", get: e => e.formulas }] : []),
    ...(commandsUsed.length ? [{ id: "cmd", name: "Command words", group: "content", hidden: !C.profile.commandFilter, opts: commandsUsed, get: e => e.commands || [] }] : []),
    ...(C.series.length > 1 ? [{ id: "series", name: "Course version", group: "source", opts: C.series.map(s => [s.id, s.name]), get: e => seriesOf(e).id }] : []),
    { id: "inpaper", name: "Your paper", group: "work", dynamic: true, opts: [["in", "In your paper"], ["out", "Not in it"]], get: e => state.basket.includes(e.id) ? "in" : "out" },
    { id: "practice", name: "Your practice", group: "work", dynamic: true, opts: [["new", "Not tried"], ["full", "Full marks"], ["lost", "Lost marks"], ["unmarked", "Tried, not marked"]],
      get: e => recState(e.id) },
    { id: "starred", name: "Starred", group: "saved", dynamic: true, opts: [["yes", "Starred questions"]], get: e => B.starred.has(e.id) ? "yes" : "no" },
    { id: "mine", name: "Your own questions", group: "saved", dynamic: true, opts: [["yes", "Your own questions"]], get: e => e.local ? "yes" : "no" },
  ];
  for (const f of FILTERS) {
    f.ctl ||= "chips";
    if (f.ctl !== "range") continue;
    f.values = [...new Set(C.entries.flatMap(f.get))].sort((a, b) => a - b);
    [f.lo, f.hi] = [f.values[0], f.values.at(-1)];
  }
  FILTER = Object.fromEntries(FILTERS.map(f => [f.id, f]));
  relCodes();
  readHay();
}
function readHay() { HAY = Object.fromEntries(C.entries.map(e => [e.id, hayOf(e)])); ranks.clear(); }
const hayOf = e => ({ own: ownWords(e), filed: searchNorm([...e.topics.map(topicName), ...e.formulas.map(relText)].join(" ")), texts: (C.textsOf[e.id] || []).map(n => C.searchTexts[n]) });
const hay = e => e.local ? hayOf(e) : HAY[e.id];           // (yours change as they are edited: never kept)
// The filters work on a page's own choices (st: Browse's B, or Practice's PR: {sel, units, relQ, more}); a page's filter
// controls sit in an element marked data-fx (fxOf) so a click, a key or a drag changes that page's choices
const pool = (st = B) => st.sel.mine?.size ? C.mine || [] : C.entries;   // (the questions filtered: the bank's, or yours when asked for)

// ---------- the page's state ----------
const PAGE_SIZE = 24;
const B = {
  q: "", sel: {}, sort: null, view: "cards", pageNo: 0, units: new Set(), relQ: "",
  drawer: false, more: false, selecting: false, picked: new Set(), anchor: null, preview: null, previewTab: "question", previewSheet: null,   // (its sheet: the first where not one of its own)
  pvPane: null, starred: new Set(), seed: newSeed(), scrollY: 0,
};
// the starred questions, kept in this browser for each course: {course: [id]}
const starredQs = store.get("starred", {});
// a question starred from Browse, its results and the pane's Starred with it
function starShown(id) { toggleStar(id); if (isOn(FILTER.starred)) return update(); updateFilters(); updateResults(); }
function toggleStar(id) {                                  // (on the stars as stored: another tab's kept)
  store.change("starred", {}, v => { const on = new Set(v[C.id] || []); if (on.has(id)) on.delete(id); else on.add(id); v[C.id] = [...on]; }, starredQs);
  B.starred = new Set(starredQs[C.id]);
}
store.watch("starred", {}, v => { refill(starredQs, v); if (C) B.starred = new Set(starredQs[C.id]); });
onCourse(browseFilters);
perCourse(B, () => { const sel = choicesOf(store.get("filters", {})[C.id] || "", true).sel;   // (a course's first time this visit: the filters kept)
  return { q: "", sel, pageNo: 0, units: new Set([...sel.topic || []].map(unitOfTopic)), relQ: "", picked: new Set(), anchor: null, preview: null,
           full: new Set(), starred: new Set(starredQs[C.id]), scrollY: 0 }; });
onCourse(() => { B.starred = new Set(starredQs[C.id]); });   // (as stored: another tab may have starred since this course was last shown)
const selOf = (id, st = B) => st.sel[id] ||= FILTER[id].ctl === "range" ? { lo: FILTER[id].lo, hi: FILTER[id].hi } : new Set();
const isOn = (f, st = B) => f.ctl === "range" ? (st.sel[f.id] && (st.sel[f.id].lo > f.lo || st.sel[f.id].hi < f.hi)) : st.sel[f.id]?.size > 0;
const asList = v => Array.isArray(v) ? v : [v];
const values = (f, e) => f.dynamic || e.local ? asList(f.get(e)) : ((f.cache ||= {})[e.id] ||= asList(f.get(e)));   // (cached: the bank's never change)
const unitChosen = (u, s) => { const ts = topicsOfUnit(u); return ts.length > 0 && ts.every(t => s.has(t)); };
function test(f, e, st = B) {
  const s = st.sel[f.id];
  if (f.ctl === "range") return values(f, e).some(v => v >= s.lo && v <= s.hi);
  if (f.ctl === "topics") return e.topics.length ? e.topics.some(t => s.has(t)) : unitChosen(e.unit, s);
  return values(f, e).some(v => s.has(v));
}
// a word searched for as a pattern of the text as printed (app.js PRINTED), its accents apart (NFD): a letter with any
// accent, spaces or none round a sign
const PAIRS = new RegExp(`${Object.keys(PRINTED).filter(k => k.length > 1).join("|")}|.`, "gsu");
const literal = s => s.normalize("NFD").replace(/[\\^$.*+?()[\]{}|/]/g, "\\$&");
const asPrinted = w => w.replace(PAIRS, t => {
  const signs = PRINTED[t] || PRINTED[t.toUpperCase()];
  if (t.length > 1) return `(?:${[...t].map(ch => `${ch}\\p{M}*`).join("")}|${signs})`;
  const one = signs ? `[${literal(t)}${signs}]` : literal(t);
  return /\p{L}/u.test(t) ? `${one}\\p{M}*` : /[-+=×÷/^<>]/.test(t) ? `\\s*${one}\\s*` : one;
});
// The words searched for, each with the patterns that find it in a question's own words, the best first: as typed where
// that is in capitals (SELECT), whole, at the start of a longer one, anywhere
const LETTER = "(?!\\p{Script=Han})[\\p{L}\\p{N}\\p{M}]";   // (Chinese has no spaces: its words begin and end anywhere)
let wordsOf = { q: "", words: [], patterns: [] }, ranks = new Map();   // (ranks: {question: how well it matches}, as worked out)
function words() {
  if (B.q.trim()) searchReady();
  if (wordsOf.q !== B.q) {
    ranks.clear();
    wordsOf = { q: B.q, words: findWords(B.q), patterns: typedWords(B.q).map(t => {
      const w = asPrinted(t.toLowerCase()), start = `(?<!${LETTER})`, end = `(?!${LETTER})`;
      return [/^(?=.*\p{Lu}.*\p{Lu})[^\p{Ll}]+$/u.test(t) ? new RegExp(start + asPrinted(t) + end, "u") : null, new RegExp(start + w + end, "iu"), new RegExp(start + w, "iu"), new RegExp(w, "iu")];
    }) };
  }
  return wordsOf.words;
}
const matches = e => { const h = hay(e); return words().every(w => h.own.includes(w) || h.filed.includes(w) || h.texts.some(t => t.norm.includes(w))); };
// How well a question matches the search, the best lowest: each word by its first pattern above to find it, then the words
// only what the question is filed under has (its topics), then those only its sheet or a shared source has
function rankOf(e) {
  if (ranks.has(e.id)) return ranks.get(e.id);
  const h = hay(e), text = (C.search[e.id] || "").normalize("NFD");
  const rank = sum(words().map((w, i) => {
    if (!h.own.includes(w)) return h.filed.includes(w) ? 4 : 5;
    const k = wordsOf.patterns[i].findIndex(re => re?.test(text));
    return k < 0 ? 1 : k;                                  // (in its label alone: as a whole word)
  }));
  if (!e.local) ranks.set(e.id, rank);
  return rank;
}
// The course's question words, fetched as its search is first used (app.js loadSearch; the search box's focus starts
// it): in, every question's words go into what the search looks in, and a search typed meanwhile is shown again. Until
// then a search finds by topics and labels; a failed fetch is said once and tried again at the next search
function searchReady() {
  const course = C;
  if (course.searchIn) return;
  course.searchIn = "asked";
  loadSearch(course).then(() => {
    course.searchIn = true;
    if (course !== C) return;                              // (another course shown meanwhile: its words kept for its return)
    readHay();
    if (state.page === "browse" && B.q.trim()) { updateFilters(); updateResults(); renderMore(); }
  }, err => {
    course.searchIn = false;
    if (!course.searchSaid) { course.searchSaid = true; toast(`Search for ${course.title} failed to load (${err.message})`); }
  });
}
document.addEventListener("focusin", ev => { if (ev.target.id === "b-q") searchReady(); });
// The unit off the current course (every course's taxonomy puts what its current course lacks in a unit OFF) filters as
// any topic does: with none of its topics chosen, questions wholly off the course are left
// out and the off-course parts of the others hidden; with one chosen, they come in, and its parts that match show
const offChosen = (st = B) => [...(st.sel.topic || [])].some(t => unitOfTopic(t) === "OFF");
function passes(e, skip = null, st = B, withOff = offChosen(st)) {   // (withOff: questions wholly off the course counted in)
  if (st === B && words().length && !matches(e)) return false;   // (the search: Browse's)
  if (e.in_spec === "no" && !withOff) return false;
  for (const f of FILTERS) if (f.id !== skip && isOn(f, st) && !test(f, e, st)) return false;
  const m = filterMatch(st, skip);                         // (one part matches all the part filters, not each a part of its own)
  return !m || Object.keys(m).length < 2 || markedParts(e).some(p => (withOff || !offPart(p)) && partFits(p, m, e));
}
const activeFilters = (st = B) => FILTERS.filter(f => isOn(f, st));
const activeCount = () => activeFilters().length + (B.q.trim() ? 1 : 0);
const clearable = (st = B) => (st === B && !!B.q.trim()) || FILTERS.some(f => isOn(f, st));
const ownSort = (st = B) => st.q.trim() ? "match" : "new";   // (the order where none was chosen: B.sort null)
function sortList(list) {
  const tOrder = Object.keys(C.tax.topics);
  const by = { new: newestFirst, old: oldestFirst, marks: (a, b) => b.marks - a.marks || newestFirst(a, b),
               fewest: (a, b) => a.marks - b.marks || newestFirst(a, b),
               topic: (a, b) => tOrder.indexOf(a.topics[0]) - tOrder.indexOf(b.topics[0]) || newestFirst(a, b),
               match: (a, b) => rankOf(a) - rankOf(b) || newestFirst(a, b),
               shuffle: shuffledBy(B.seed) }[B.sort || ownSort()];
  return [...list].sort(by);
}
const results = () => sortList(pool().filter(e => passes(e)));

// ---------- the filter controls ----------
function counts(f, st = B) {                                // choice -> how many questions it would give with the other filters as they are
  const topics = f.ctl === "topics", off = offChosen(st);   // (a topic off the course: what choosing it lists, those wholly off it too)
  const base = (f.id === "mine" ? C.mine || [] : pool(st)).filter(e => passes(e, f.id, st, topics || off)), out = {};
  const pf = PART_FILTERS.find(x => x[1] === f.id), m = pf && filterMatch(st, f.id);   // (a part filter: the values of the parts the others match)
  const of = m ? e => markedParts(e).filter(p => (topics || off || !offPart(p)) && partFits(p, m, e)).flatMap(p => pf[2](p, e)) : e => topics ? e.topics : values(f, e);
  for (const e of base) for (const v of new Set(of(e)))
    if (!topics || off || e.in_spec !== "no" || unitOfTopic(v) === "OFF") out[v] = (out[v] || 0) + 1;
  return out;
}
const chipsHtml = (f, c, s) => `<div class="chips">${f.opts.map(([v, l, tip]) => `<button class="chip${!c[v] && !s.has(v) ? " zero" : ""}" data-act="f-chip" data-f="${f.id}" data-v="${esc(v)}" aria-pressed="${s.has(v)}"${tip ? ` title="${esc(tip)}"` : ""}>${esc(l)}<span class="count">${c[v] || 0}</span></button>`).join("")}</div>`;
function yearChips(f, s) {                                 // the newest course version, the two newest, all the years
  const firsts = C.series.slice(0, 2).map(sr => Math.min(...C.entries.filter(e => seriesOf(e) === sr).map(year))).filter(Number.isFinite);
  const chips = [...firsts.map((y, i) => [y, i === 0 && C.series.length > 1 ? `Current course (${y} onwards)` : `${y} onwards`])
    .filter(([y], i, all) => y !== f.lo && all.findIndex(x => x[0] === y) === i), [f.lo, "All years"]];
  return `<div class="chips b-quick">${chips.map(([lo, l]) => `<button class="chip" data-act="f-years" data-v="${lo}" aria-pressed="${s.lo === lo && s.hi === f.hi}">${l}</button>`).join("")}</div>`;
}
function controlHtml(f, st = B) {
  const c = counts(f, st), s = selOf(f.id, st);
  if (f.ctl === "range") return rangeHtml(f, s) + (f.id === "year" ? yearChips(f, s) : "");
  if (f.ctl === "topics") return unitTree({ chosen: s, open: st.units, count: c,
    unitCount: u => pool(st).filter(e => (e.topics.length ? e.topics.some(t => unitOfTopic(t) === u) : e.unit === u) && passes(e, "topic", st, u === "OFF" || offChosen(st))).length,
                                            acts: { unit: "f-unit", open: "f-unit-open", topic: "data-topic" } });
  if (f.ctl === "rels") return relsHtml(c, s, st);
  return chipsHtml(f, c, s);
}
// a range: its lowest and highest, each a list (one chosen past the other: the two change places, setRange)
function rangeHtml(f, s) {
  const values = [...new Set([...f.values, s.lo, s.hi])].sort((a, b) => a - b);   // (an address may give one no question has)
  const end = (k, l) => `<label class="field select"><span class="sr">${l} ${esc(f.name.toLowerCase())}</span><select data-range="${f.id}" data-end="${k}">${values.map(v => `<option${v === s[k] ? " selected" : ""}>${v}</option>`).join("")}</select>${icon("down", "caret")}</label>`;
  return `<div class="b-range">${end("lo", "Lowest")}<span>to</span>${end("hi", "Highest")}${f.unit ? `<span>${f.unit}</span>` : ""}</div>`;
}
// the relationships sheet's relationships, a group per unit, with a box to find one; a group at least as wide as its widest
// typeset relationship (from its picture's width, in ex), the groups wrapping onto as many rows as they need
const relWidth = f => parseFloat(/width="([\d.]+)ex"/.exec(C.rels[f]?.svg || "")?.[1]) || 0;
function relsHtml(c, s, st = B) {
  const q = st.relQ.trim().toLowerCase();
  const units = Object.entries(C.tax.formulas).map(([u, fs]) => [u, fs.filter(f => !q || `${f} ${relText(f)}`.toLowerCase().includes(q))]).filter(([, fs]) => fs.length);
  return `<label class="field search b-rel-find">${icon("search")}<span class="sr">Find a relationship</span><input id="f-rel-q" type="search" placeholder="Find a relationship" value="${esc(st.relQ)}" autocomplete="off"></label>
    <div class="b-rel-cols">${units.map(([u, fs]) => `<div class="b-subchips" style="--w: ${Math.max(...fs.map(relWidth)).toFixed(1)}ex"><span class="fgroup-title">${esc(u)}</span><div class="chips">${fs.map(f =>
      `<button class="chip b-rel${!c[f] && !s.has(f) ? " zero" : ""}" data-act="f-chip" data-f="rel" data-v="${esc(f)}" aria-pressed="${s.has(f)}" aria-label="${esc(relText(f))}">${relHtml(f)}<span class="count">${c[f] || 0}</span></button>`).join("")}</div></div>`).join("")
      || `<p class="hint">No relationship matches.</p>`}</div>`;
}
// a filter's heading, with its explanation (info: an icon showing it on hover, or on a tap)
const infoTip = (text, sub = "") => `<button type="button" class="b-info" aria-label="${esc(sub ? `${text} ${sub}` : text)}">${icon("info")}<span class="b-tip">${esc(text)}${sub ? `<small>${esc(sub)}</small>` : ""}</span></button>`;
const filterSection = (f, st = B) => `<section class="fgroup b-f" data-f="${f.id}"><h3 class="fgroup-title b-ftitle">${esc(f.name)}${f.info ? infoTip(f.info, f.infoSub) : ""}${isOn(f, st) ? `<button class="b-reset" data-act="f-reset" data-f="${f.id}">Clear</button>` : ""}</h3><div class="b-fbody">${controlHtml(f, st)}</div></section>`;
const chipLabel = (f, v) => f.ctl === "topics" ? topicAlone(v) : f.ctl === "rels" ? relText(v) : f.opts.find(o => o[0] === v)?.[1] || v;
function chipsOf(list, st = B) {                           // the choices in use, each a chip that removes it (a unit's every topic: the unit)
  const out = [];
  for (const f of list) {
    const s = st.sel[f.id];
    if (f.ctl === "range") { out.push([f.id, "", `${f.name}: ${s.lo}–${s.hi}`]); continue; }
    const whole = new Set(f.ctl === "topics" ? C.units.map(u => u.id).filter(u => topicsOfUnit(u).every(t => s.has(t))) : []), done = new Set();
    for (const v of s) {
      const u = whole.has(unitOfTopic(v)) && unitOfTopic(v);
      if (u && done.has(u)) continue;
      if (u) { done.add(u); out.push([f.id, u, C.unit[u].name, esc(C.unit[u].name), " data-unit"]); continue; }
      const text = f.main || f.opts?.length === 1 ? chipLabel(f, v) : `${f.name}: ${chipLabel(f, v)}`;   // (one choice: says it all)
      out.push([f.id, v, text, f.ctl === "rels" ? relHtml(v) : esc(text)]);
    }
  }
  return out.map(([f, v, text, h = esc(text), unit = ""]) => `<button class="chip removable${f === "rel" ? " b-rel" : ""}" data-act="f-remove" data-f="${f}" data-v="${esc(v)}"${unit} aria-label="Remove ${esc(text)}">${h}${icon("x")}</button>`).join("");
}

// ---------- the sidebar, and the All filters window ----------
const allFiltersBtn = n => `<button class="btn block b-all-btn" data-act="f-more" aria-haspopup="dialog">${icon("sliders")}<span class="lbl">All filters</span>${n ? `<b class="badge">${n}</b>` : ""}</button>`;
const othersInUse = (others, st = B) => others.length ? `<section class="fgroup b-f"><h3 class="fgroup-title b-ftitle">Other filters in use</h3><div class="chips">${chipsOf(others, st)}</div></section>` : "";
// the sidebar's filters: your starred questions first once you have starred one,
// then the main ones, the kinds' wide chips last but for your own questions once you have some
const inSidebar = f => (f.main && !f.hidden) || (f.id === "mine" && C.mine?.length > 0) || (f.id === "starred" && (B.starred.size > 0 || isOn(f)));
const SIDE_ORDER = { starred: -1, kind: 1, mine: 2 };
const sideFilters = () => FILTERS.filter(inSidebar).sort((a, b) => (SIDE_ORDER[a.id] || 0) - (SIDE_ORDER[b.id] || 0));
function sidebarHtml() {
  const n = activeFilters().length, others = FILTERS.filter(f => !inSidebar(f) && isOn(f));
  return `<aside class="panel scrolls filters${B.drawer ? " open" : ""}" aria-label="Filters" data-fx="b">
    <div class="panel-head"><h2 class="panel-title">Filters${n ? ` <b class="badge">${n}</b>` : ""}</h2>
      ${btn("Clear all", "", { kind: "ghost", sm: true, attrs: `data-act="f-clear" ${clearable() ? "" : "disabled"}` })}${iconbtn("x", "Close filters", 'data-act="b-drawer-close"', "narrow-only")}</div>
    <div class="panel-body">${allFiltersBtn(others.length)}
      ${sideFilters().map(f => filterSection(f)).join("")}
      ${othersInUse(others)}</div>
    <div class="b-foot narrow-only"><button class="btn primary block" data-act="b-drawer-close"><span class="lbl">Show ${plural(results().length, "question")}</span></button></div>
  </aside>`;
}
// every filter: the groups in fixed columns (so nothing moves as the counts change), each filter on a grey panel, the
// relationships along the bottom with a column per unit
const MW_COLUMNS = [["content", "work"], ["question"], ["source", "saved"]];   // (about as tall as each other, so the relationships sit high)
function moreHtml(st) {
  const group = g => `<section class="b-group" data-g="${g}"><h2 class="b-group-title">${GROUP_NAMES[g]}</h2>${FILTERS.filter(f => f.group === g && f.id !== "rel" && !f.hidden).map(f => filterSection(f, st)).join("")}</section>`;
  const n = st === B ? results().length : pool(st).filter(e => passes(e, null, st)).length;
  return `<div class="b-mw-head"><h2 class="dialog-title">All filters</h2>${btn("Clear all", "", { kind: "ghost", sm: true, attrs: `data-act="f-clear" ${clearable(st) ? "" : "disabled"}` })}${iconbtn("x", "Close", 'data-act="f-more-close"')}</div>
    <div class="b-mw-body"><div class="b-mw-cols">${MW_COLUMNS.map(gs => `<div class="b-mw-col">${gs.map(group).join("")}</div>`).join("")}</div>
      ${FILTER.rel ? `<div class="b-mw-rels b-group"><h2 class="b-group-title">${C.profile.rels.group}</h2>${filterSection(FILTER.rel, st)}</div>` : ""}</div>
    <div class="b-mw-foot"><div class="chips">${chipsOf(activeFilters(st), st)}</div><button class="btn primary" data-act="f-more-close"><span class="lbl">Show ${plural(n, "question")}</span></button></div>`;
}
const fxPage = () => ({ browse: B, practice: PR })[state.page] || null;   // (the page whose filters are shown: its All filters window)
function renderMore() {                                    // (kept open across updates: its scroll and focused field kept)
  let w = $(".b-mw");
  const st = fxPage();
  if (!st?.more) { if (w) { w.remove(); giveFocusBack($('[data-act="f-more"]')); } return; }   // (closed: the focus back on All filters)
  const opening = !w;
  if (!w) { w = openWindow("b-mw-box", "All filters", "", () => { st.more = false; renderMore(); }, $("#app")).parentElement; w.classList.add("b-mw"); }
  w.dataset.fx = st === B ? "b" : "pr";
  const box = $(".b-mw-box", w), scrolls = $$(".b-mw-body", box).map(el => el.scrollTop);
  const found = keepingCaret(box, () => {
    box.innerHTML = moreHtml(st);
    $$(".b-mw-body", box).forEach((el, k) => { el.scrollTop = scrolls[k] || 0; });
  });
  if (!found && opening) $('[data-act="f-more-close"]', box)?.focus({ preventScroll: true });   // (opened: the focus in it)
}

// ---------- the results ----------
const searchField = () => `<label class="field search b-search">${icon("search")}<span class="sr">Search questions</span><input id="b-q" class="b-q" type="search" placeholder="Search ${C.entries.filter(e => e.in_spec !== "no").length} questions" value="${esc(B.q)}" autocomplete="off"></label>`;
const appliedHtml = () => activeCount() ? `<div class="active-filters">${B.q.trim() ? `<button class="chip removable" data-act="f-remove" data-f="q" data-v="" aria-label="Remove the search">“${esc(B.q.trim())}”${icon("x")}</button>` : ""}${chipsOf(activeFilters())}
  ${clearable() ? btn("Clear all", "", { kind: "ghost", sm: true, attrs: 'data-act="f-clear"' }) : ""}</div>` : "";
const thumbBox = e => { const k = browseKeep(e);
  return `<button class="card-thumb" data-act="b-open" data-id="${e.id}" aria-label="Open ${esc(shortLabel(e))}"><div class="thumb-box" data-thumb="${e.id}" data-whole="1"${k ? ` data-keep="${k.join(" ")}"` : ""}></div></button>`; };
const marksText = e => { const k = browseKeep(e); return k ? `${keptMarks(e, k)} of ${e.marks} marks` : plural(e.marks, "mark"); };   // (parts hidden: the marks of those shown)
const pickBox = e => B.selecting ? `<label class="check b-pick"><input type="checkbox" data-pick="${e.id}" ${B.picked.has(e.id) ? "checked" : ""}><span class="box">${icon("check")}</span><span class="sr">Select ${esc(shortLabel(e))}</span></label>` : "";
const starBtn = e => iconbtn(B.starred.has(e.id) ? "starfill" : "star", B.starred.has(e.id) ? "Unstar" : "Star", `data-act="b-star" data-id="${e.id}" aria-pressed="${B.starred.has(e.id)}"`, "b-star");
// (when searching: the words round the best match, in the question or else in its sheet or shared source, named; every
// match marked)
function snippet(e) {
  if (!words().length) return "";
  const near = s => {
    const text = s.normalize("NFD"), at = wordsOf.patterns.map(ps => ps.map(re => re ? text.search(re) : -1).find(k => k >= 0)).find(k => k >= 0);
    if (at === undefined) return "";
    const before = text.lastIndexOf(" ", at - 50), after = text.indexOf(" ", at + 70);   // (at a space where one is near)
    const a = at <= 50 ? 0 : at - 50 - before > 30 ? at - 50 : before, b = at + 100 >= text.length ? text.length : after < 0 || after > at + 100 ? at + 70 : after;
    const cut = text.slice(a, b).split(new RegExp(`(${wordsOf.patterns.map(ps => ps.at(-1).source).join("|")})`, "giu"));
    return `${a > 0 ? "…" : ""}${cut.map((t, i) => i % 2 ? `<mark>${esc(t.normalize("NFC"))}</mark>` : esc(t.normalize("NFC"))).join("")}${b < text.length ? "…" : ""}`;
  };
  const own = near(C.search[e.id] || "");
  if (own) return `<p class="b-snip">${own}</p>`;
  for (const { k, s } of hay(e).texts) {
    const theirs = near(s), [kind, n] = k.split(":");
    if (theirs) return `<p class="b-snip"><b>${esc(kind === "source" ? sourcesName([n], e) : sidesName([suppById(`supp:${e.source.paper}:${n}`)]))}:</b> ${theirs}</p>`;
  }
  return "";
}
// a written question's marked parts with their marks, those matching the part filters in use marked (only while such a
// filter is on): all of them on the question opened, those matching on a card
function partsLine(e, all = false) {
  const ps = leafParts(e), m = filterMatch();
  if (!ps.length || !m) return "";
  return `<p class="b-parts">${ps.filter(p => all || partFits(p, m, e)).map(p => { const t = `${label(p.label)} ${p.marks}`; return partFits(p, m, e) ? `<mark>${t}</mark>` : `<span>${t}</span>`; }).join(" · ")}</p>`;
}
// a question's topics (its own, then its parts'), those in the unit off the current course left out unless every one is
// (one of yours may have none yet); their units, the question's own first
const allTopics = e => (e._topics ||= new Set([...e.topics, ...e.parts.flatMap(p => [p.topic, ...(p.secondary_topics || [])]).filter(Boolean)]));
function topicsOf(e) {
  const all = [...allTopics(e)], on = all.filter(t => unitOfTopic(t) !== "OFF");
  return on.length ? on : all.length ? all : [null];
}
function unitsOf(e) {
  const us = topicsOf(e).filter(Boolean).map(unitOfTopic);
  return [...new Set([e.unit, ...us])].filter(u => u && (!us.length || us.includes(u)));
}
// as a result names them: those chosen in the filters first, the units in their topics' order, and no topic that says
// its unit again
function resultTopics(e) {
  const on = B.sel.topic, all = topicsOf(e), ts = on?.size ? [...all].sort((a, b) => on.has(b) - on.has(a)) : all;
  const first = on?.size ? ts.filter(t => on.has(t)).map(unitOfTopic) : [];
  return { units: [...new Set([...first, ...unitsOf(e)])].filter(Boolean), topics: ts.filter(t => !t || !soloUnit(unitOfTopic(t))) };
}
const topicTag = t => `<span class="tag topic" title="${esc(topicName(t))}">${esc(shortTopic(t))}</span>`;
// on a card, the units on one line and the topics on the next: as many as fit (browse.css), every one named on hover;
// in Browse's window, all of them
const tagRow = (tags, names = []) => `<div class="b-tagrow"${names.length ? ` title="${esc(names.join(", "))}"` : ""}>${tags.join("")}</div>`;
const itemClass = e => `b-item${B.picked.has(e.id) ? " picked" : ""}`;

const cardSection = e => {                                 // (none where the label beside it is the section's name already)
  const k = shownSection(e), name = k && (namedSections() ? shortOfSection(k) : nameOfSection(k));
  return !k || (!e.local && partOf(e).trim() === name) ? "" : `<span>${name}</span>`;
};
// a result as a card: the marks and the star on the picture, the units and the topics a line each (every card the same
// height)
function browseCard(e) {
  const { units, topics } = resultTopics(e);
  return `<article class="card ${itemClass(e)}" data-unit="${e.unit}" data-id="${e.id}">
    ${pickBox(e)}<div class="card-media">${thumbBox(e)}<div class="card-corner"><span class="card-marks">${marksText(e)}</span>${starBtn(e)}</div></div>
    <div class="card-body">
      <div class="card-ref"><a href="${addressOf("question", e.id)}" data-act="b-open" data-id="${e.id}">${esc(shortLabel(e))}</a>${sectioned() ? cardSection(e) : ""}${recTag(e.id)}</div>${snippet(e)}${partsLine(e)}
      <div class="card-tags">${tagRow(units.map(u => unitTag(u)), units.map(u => C.unit[u]?.name || u))}${topics.length ? tagRow(topics.map(topicTag), topics.map(topicName)) : ""}</div>
    </div>
    ${state.adding ? `<div class="card-foot">${addBtn(e.id, { sm: true })}</div>` : ""}
  </article>`;
}
function topicCell(e) {
  const { units, topics: [t, ...more] } = resultTopics(e);
  return `${unitTag(units[0])}${t !== undefined ? ` ${esc(shortTopic(t))}` : ""}${more.length ? ` <span class="dim" title="${esc(more.map(topicName).join(", "))}">+${more.length}</span>` : ""}`;
}
const tableHtml = items => `<div class="b-table-wrap"><table class="dtable b-table"><thead><tr>${B.selecting ? `<th class="b-tc"><span class="sr">Select</span></th>` : ""}<th>Question</th><th class="b-hide-s">Topic</th>${sectioned() ? `<th class="b-hide-s">${sectionHead()}</th>` : ""}<th class="num">Marks</th>${state.adding ? `<th><span class="sr">Add</span></th>` : ""}</tr></thead>
  <tbody>${items.map(e => `<tr class="${itemClass(e)}" data-act="b-open" data-id="${e.id}">${B.selecting ? `<td class="b-tc">${pickBox(e)}</td>` : ""}<td class="b-tref"><a href="${addressOf("question", e.id)}" data-act="b-open" data-id="${e.id}">${esc(shortLabel(e))}</a></td><td class="b-hide-s">${topicCell(e)}</td>
    ${sectioned() ? `<td class="b-hide-s">${shownSection(e) ? shortOfSection(shownSection(e)) : "—"}</td>` : ""}<td class="num">${browseKeep(e) ? `${keptMarks(e, browseKeep(e))} of ${e.marks}` : e.marks}</td>${state.adding ? `<td class="b-tact">${addBtn(e.id, { sm: true })}</td>` : ""}</tr>`).join("")}</tbody></table></div>`;
const listHtml = items => B.view === "table" ? tableHtml(items) : `<div class="cards">${items.map(browseCard).join("")}</div>`;
function pagerHtml(n) {                                    // pages of 24
  const pages = Math.ceil(n / PAGE_SIZE);
  if (pages <= 1) return "";
  const nums = Array.from({ length: pages }, (_, k) => k).filter(k => k === 0 || k === pages - 1 || Math.abs(k - B.pageNo) <= 2);
  return `<nav class="b-pager" aria-label="Pages">${btn("Previous", "left", { sm: true, attrs: `data-act="b-page" data-v="${B.pageNo - 1}" ${B.pageNo ? "" : "disabled"}` })}
    ${nums.map((k, i) => `${i && k - nums[i - 1] > 1 ? `<span class="dim">…</span>` : ""}<button class="b-pnum" data-act="b-page" data-v="${k}" aria-current="${k === B.pageNo ? "page" : "false"}">${k + 1}</button>`).join("")}
    ${btn("Next", "right", { sm: true, attrs: `data-act="b-page" data-v="${B.pageNo + 1}" ${B.pageNo < pages - 1 ? "" : "disabled"}` })}</nav>`;
}
function countText(n) {
  const from = B.pageNo * PAGE_SIZE;
  let out = `<b>${plural(n, "question")}</b>${n > PAGE_SIZE ? ` <span class="dim">· ${from + 1}–${Math.min(n, from + PAGE_SIZE)} shown</span>` : ""}`;
  if (words().length && FILTERS.some(f => isOn(f))) {     // (matches the filters hide)
    const all = pool().filter(e => matches(e) && passes(e, null, { sel: {} })).length - n;
    if (all > 0) out += ` · <button class="btn-text" data-act="b-search-all">${all} more hidden by filters. Search all</button>`;
  }
  if (words().length && !offChosen()) {                    // (and those in questions off the course: shown when its unit is chosen)
    const off = pool().filter(e => e.in_spec === "no" && matches(e) && passes(e, null, B, true)).length;
    if (off) out += ` · <button class="btn-text" data-act="b-search-off">${off} more not on the current course. Show them</button>`;
  }
  return out;
}
const sortOpts = () => [["new", "Newest first"], ["old", "Oldest first"], ["marks", "Most marks"], ["fewest", "Fewest marks"], ["topic", "By topic"], ["shuffle", "Shuffled"], ...(B.q.trim() ? [["match", "Best match"]] : [])]
  .map(([v, l]) => `<option value="${v}" ${(B.sort || ownSort()) === v ? "selected" : ""}>${l}</option>`).join("");
function headHtml(n) {                                     // the search box; the count, Filters (narrow), sorting, the layout switch, Select
  return `<div class="b-searchrow">${searchField()}</div>
    <div class="b-bar"><p class="b-count" id="b-count">${countText(n)}</p>
      <div class="b-tools">
        <button class="btn b-filters-btn narrow-only" data-act="b-drawer">${icon("sliders")}<span class="lbl">Filters</span>${activeFilters().length ? `<b class="badge">${activeFilters().length}</b>` : ""}</button>
        <label class="field select"><span class="sr">Sort</span><select id="b-sort">${sortOpts()}</select>${icon("down", "caret")}</label>
        ${tabs([["cards", "Cards", "grid"], ["table", "Table", "table"]], B.view, "b-view", "choice icons-only")}
        ${btn(B.selecting ? "Done" : "Select", B.selecting ? "check" : "select", { attrs: `data-act="b-selecting" aria-pressed="${B.selecting}"` })}
      </div></div>`;
}
function bulkHtml(items) {                                 // the selection's bar
  if (!B.selecting) return "";
  const n = B.picked.size;
  return `<div class="b-bulk${n ? " has" : ""}" role="region" aria-label="Selection"><span><b>${n}</b> selected${n ? ` · ${plural(marksOf([...B.picked]), "mark")}` : ""}</span>
    ${btn("Select this page", "", { kind: "ghost", sm: true, attrs: `data-act="b-all" data-ids="${items.map(e => e.id).join(" ")}" title="Select this page (Ctrl+A for all results)"` })}
    ${n ? btn("Clear", "", { kind: "ghost", sm: true, attrs: 'data-act="b-none"' }) : ""}<span class="grow"></span>
    ${btn("Practise these", "practice", { sm: true, kind: state.adding ? "" : "primary", attrs: `data-act="b-bulk-practise" ${n ? "" : "disabled"}` })}${state.adding ? btn(`Add ${n || ""} to the paper`, "plus", { kind: "primary", sm: true, attrs: `data-act="b-bulk-add" ${n ? "" : "disabled"}` }) : ""}</div>`;
}
// A question's supplementary sheets beside it (Browse's window, the question's page): a tab for each where it has
// several, the one chosen drawn as printed (its pages open full size)
function suppColHtml(supps, cur, act, shown) {
  const s = supps.find(x => x.id === cur) || supps[0];
  return `${supps.length > 1 ? `<div class="b-sheets-bar">${tabs(supps.map(x => [x.id, esc(suppShort(x))]), s.id, act)}</div>` : ""}<div class="b-sheets-body" role="figure" aria-label="${esc(s.title)}">${sheetPages(s, shown)}</div>`;
}
// A question's material where it only sets the scene (sidesOf's closed): a tab in the question's bar, its panel opened
// by a click (Browse's window, the question's page). Open otherwise: nothing to press
let sideOpened = null;                                     // (the question whose closed material was opened)
const sideOpen = (id, supps) => supps.length > 0 && (!supps[0].closed || sideOpened === id);
const sideTab = (id, supps) => supps[0]?.closed ? btn(sidesName(supps), "book", { kind: "ghost", attrs: `data-act="side-tab" data-id="${id}" aria-pressed="${sideOpened === id}" title="${sidesName(supps)}"` }) : "";
document.addEventListener("click", ev => {
  const t = ev.target.closest('[data-act="side-tab"]');
  if (!t) return;
  sideOpened = sideOpened === t.dataset.id ? null : t.dataset.id;
  redraw();
});
// the papers a kept question was also printed in, under its title (Browse's window, the question's page)
const alsoIn = e => { const ls = copiesOf(e).map(longLabel); return ls.length ? `Also in ${ls.join(", ")}` : ""; };
function modalHtml() {                                     // a question opened over the results, with previous and next; its
  const e = C.byId[B.preview], items = results(), i = items.findIndex(x => x.id === e.id), supps = pvSides(e);   //  sheets beside it
  // (as much height for the question as can be: its head one row; Question and Marking scheme at its frame's foot's left and Open in new tab and Add to paper at its
  //  right, over the frame: with sheets beside it, over theirs, with their switch)
  const q = `<div class="desk b-desk" data-${B.previewTab === "scheme" ? "scheme" : "q"}="${e.id}"></div>
    <div class="b-pv-float">${questionTabs(e, B.previewTab, "b-tab", "b-pv-tabs", supps.length ? [["sheet", paneName(supps)]] : [])}${sideTab(e.id, supps)}${pvActs(e)}</div>`;
  return `<div class="b-pv-head"><div class="b-pv-title"><b${alsoIn(e) ? ` title="${esc(alsoIn(e))}"` : ""}>${esc(longLabel(e))}</b><span>${plural(e.marks, "mark")}</span>${recTag(e.id)}</div><span class="b-pv-edit">${editBtns(e, { kind: "ghost", sm: true })}</span>
      ${iconbtn("left", "Previous", `data-act="b-step" data-d="-1" ${i > 0 ? "" : "disabled"}`)}${iconbtn("right", "Next", `data-act="b-step" data-d="1" ${i >= 0 && i < items.length - 1 ? "" : "disabled"}`)}${fullBtn()}${iconbtn("x", "Close", 'data-act="b-close"')}</div>
    ${partsLine(e, true)}
    ${sideOpen(e.id, supps) ? `<div class="b-pv-cols"><div class="b-pv-q" data-zarea>${q}</div><aside class="b-pv-sheets" aria-label="${sidesName(supps)}">${pvSheetsHtml(e)}</aside></div>` : `<div class="b-pv-q">${q}</div>`}`;
}
// (where sheets are beside the question, its actions are theirs, at the right of their frame's foot; one column, the
//  question's again: browse.css shows the one in place)
const questionTabs = (e, cur, act, cls, panes = []) => tabs([["question", "Question"], ["scheme", e.type === "mcq" ? "Answer" : `Marking<span class="pr-hide-s"> scheme</span>`], ...panes], cur, act, cls);
// What is beside a question, as a tab where there is no room for it beside or under it (browse.css): its sheets on a
// phone, its details on its page below 1100 px. Chosen, it covers the question's place in place, with no redraw, the
// question kept as it was under it; at a width with room for it, the question's tab again
const PANE_W = { sheet: 720, details: 1100 };
const paneName = supps => (supps.length > 1 ? sidesName(supps) : suppShorter(supps[0]));   // ("Source booklet", "Sheets")
function showPane(box, pane, tab) {                       // (the pane kept, or null where it has no tab or no room)
  const tabsEl = box && $('[role="tablist"]:has(> [data-v="question"])', box);
  if (!tabsEl) return null;
  if (pane && !(tabsEl.querySelector(`[data-v="${pane}"]`) && $("#app").clientWidth < PANE_W[pane])) pane = null;
  box.dataset.pane = pane || "";
  for (const b of tabsEl.children) b.setAttribute("aria-selected", String(b.dataset.v === (pane || tab)));
  return pane;
}
function choosePane(v, id, sheets, redraw) {             // a tab chosen: the pane, or null for the question's own tabs
  if (!PANE_W[v]) return null;
  if (v === "sheet" && !$(sheets)) { sideOpened = id; redraw(); }   // (its sheets, closed, opened)
  return v;
}
const qPaneShow = () => { qPane = showPane($(".layout:has(> .qmain)"), qPane, state.tab === "scheme" ? "scheme" : "question"); };
const pvPaneShow = () => { B.pvPane = showPane($(".b-modal-box"), B.pvPane, B.previewTab); };
function questionTab(v) {                                  // (app.js: a question's page's tabs)
  const was = state.tab;
  qPane = choosePane(v, state.arg, ".q-sheets", render);
  if (!qPane && v !== was) { state.tab = v; return render(); }
  qPaneShow();
}
addEventListener("resize", () => { if (qPane) qPaneShow(); if (B.pvPane) pvPaneShow(); });
const pvActs = e => `<span class="b-pv-acts"><a class="btn ghost" href="${addressOf("question", e.id)}" target="_blank" rel="noopener" data-go="question" data-arg="${e.id}" title="Open in new tab">${icon("external")}<span class="lbl">Open in new tab</span></a>${addBtn(e.id, { kind: "primary" })}</span>`;
const pvShown = e => [{ id: e.id, keep: withRevealed(e.id, browseKeep(e)) }];   // (the parts the window draws)
const pvSides = e => sidesOf(e.id, pvShown(e)[0].keep);
function pvSheetsHtml(e) {                                 // the window's sheets: the one chosen, and a switch like the question's where there are several
  const supps = pvSides(e), s = supps.find(x => x.id === B.previewSheet) || supps[0];
  return `<div class="b-sheets-body" role="figure" aria-label="${esc(s.title)}">${sheetPages(s, pvShown(e))}</div>
    <div class="b-pv-float">${supps.length > 1 ? tabs(supps.map(x => [x.id, esc(suppShort(x))]), s.id, "b-sheet", "b-pv-tabs") : ""}${pvActs(e)}</div>`;
}
// The question's window takes the keyboard's focus as it opens and keeps it as it steps; closed, the focus goes back to
// the result last shown
let modalShown = null;
function renderModal() {
  let m = $(".b-modal");
  if (!B.preview || state.page !== "browse") {
    if (m) { m.remove(); setFull(false); giveFocusBack($(`#b-list [data-act="b-open"][data-id="${CSS.escape(modalShown || "")}"]`)); }
    return;
  }
  const opening = !m;
  if (!m) { m = openWindow("b-modal-box", "The question", "", () => { B.preview = null; updateResults(); }, $("#app")).parentElement; m.classList.add("b-modal"); }
  const box = $(".b-modal-box", m);
  box.dataset.zarea = "";
  box.classList.toggle("with-sheets", sideOpen(B.preview, pvSides(C.byId[B.preview])));   // (wider: the sheets beside the question)
  keepingFocus(box, () => { box.innerHTML = modalHtml(); });
  modalShown = B.preview;
  if (opening) $('[data-act="b-close"]', box)?.focus({ preventScroll: true });
  fillDesks(box);
  pvPaneShow();
}

// ---------- the page ----------
// Browse's choices in its address (/higher-physics/browse?topic=ODU.motion,ODU.forces&marks=4-8&q=projectile), so a
// link or a reload shows them: the filters on the questions themselves (not those on what this browser keeps: your
// paper, your practice, stars, your own questions), the search and the order. An address asking for other choices
// than those made has them in their place, nothing else chosen (a start page's topic's link: that topic's questions);
// an address asking none keeps what was chosen (the bar's Browse). As they change the address follows, in place (no
// step in history). Its names and values are kept as they are: links people have shared use them
const ADDRESS_KEY = { demand: "routine", series: "version" };
const keyOf = f => ADDRESS_KEY[f.id] || f.id;
const SORTS = ["new", "old", "marks", "fewest", "topic", "shuffle"];
// a relationship by a code made from it, letters and digits as they are (Ek=½mv²: Ek-half-mv2, dsinθ=mλ:
// dsintheta-mlambda, ΔG°: DeltaGo; a code already of them as it is), one in a course another's would be: -2 after it
const LETTERS = { "°": "o", ...Object.fromEntries("alpha beta gamma delta epsilon zeta eta theta iota kappa lambda mu nu xi omicron pi rho sigma sigma tau upsilon phi chi psi omega"
  .split(" ").flatMap((n, i) => [[String.fromCharCode(0x3b1 + i), n], [String.fromCharCode(0x391 + i), n[0].toUpperCase() + n.slice(1)]])) };
const SIGNS = { "½": "half", "√": "sqrt", "∫": "int", "∑": "Sigma", "±": "pm", "∞": "inf", "%": "pc" };
let REL_CODE = {}, REL_OF = {};
const codesNow = x => C.tax.moved?.[x] || [x];             // (a code the course has replaced: those it has now)
function relCodes() {
  REL_CODE = {}; REL_OF = {};
  const now = new Set(Object.values(C.tax.formulas || {}).flat());
  for (const k of [...[...now].sort(), ...Object.keys(C.tax.moved || {})]) {   // (those replaced last: no code of one now changes)
    const base = [...[...k].map(ch => SIGNS[ch] ? `-${SIGNS[ch]}-` : ch).join("").normalize("NFKD").replace(/[\u0300-\u036f]/g, "")]
      .map(ch => LETTERS[ch] || ch).join("").replace(/[^A-Za-z0-9]+/g, "-").replace(/^-|-$/g, "") || "rel";
    let code = base;
    for (let n = 2; REL_OF[code]; n++) code = `${base}-${n}`;
    REL_CODE[k] = code; REL_OF[code] = codesNow(k).filter(x => now.has(x));
  }
}
// (kept: the filters as this browser keeps them, those on what it keeps too, without the search and the order)
function choicesAddress(st = B, kept = false) {            // (choices as the address writes them: "?…", or "" for none)
  const out = [];
  for (const f of FILTERS) if ((kept || !f.dynamic) && isOn(f, st)) {
    const s = st.sel[f.id];
    out.push([keyOf(f), f.ctl === "range" ? `${s.lo}-${s.hi < f.hi ? s.hi : ""}` : f.ctl === "topics" ? topicsAddress(s).join(",")
      : [...s].map(v => f.ctl === "rels" ? REL_CODE[v] : v).join(",")]);
  }
  if (!kept && st.q.trim()) out.push(["q", st.q.trim()]);
  if (!kept && st.sort && st.sort !== ownSort(st)) out.push(["sort", st.sort]);
  const query = new URLSearchParams(out).toString().replace(/%2C/g, ",");   // (its commas as they are)
  return query && `?${query}`;
}
// (a unit whose every topic is chosen by its own id, ODU, and a range to the course's highest open at that end,
// year=2018-: a link keeps meaning that unit, those years on, as topics and papers come)
const topicsAddress = s => [...new Set([...s].map(t => topicsOfUnit(unitOfTopic(t)).every(x => s.has(x)) ? unitOfTopic(t) : t))];
function choicesOf(query, kept = false) {                 // (an address's choices: {sel, q, sort}, what this course has not left out)
  const p = new URLSearchParams(query), sel = {};
  for (const f of FILTERS) {
    const v = p.get(keyOf(f));
    if ((f.dynamic && !kept) || v === null) continue;
    if (f.ctl === "range") {
      const [lo, hi] = v.split("-").map((n, i) => n === "" ? [f.lo, f.hi][i] : Number(n)).map(n => clamp(n, f.lo, f.hi));
      if (lo <= hi) sel[f.id] = { lo, hi };
      continue;
    }
    const now = f.ctl === "rels" ? x => REL_OF[x] || [] : f.ctl === "topics" ? x => codesNow(x).flatMap(t => C.tax.units[t] ? topicsOfUnit(t) : C.tax.topics[t] ? [t] : [])
      : x => codesNow(x).filter(k => f.opts.some(o => o[0] === k));
    sel[f.id] = new Set(v.split(",").flatMap(now));
  }
  const q = p.get("q") || "", sort = p.get("sort");
  return { sel, q, sort: SORTS.includes(sort) ? sort : null };
}
function choicesFromAddress() {
  if (!location.search || addressSoon) return;             // (a write still to come: the choices are newer than the address)
  const asked = choicesOf(location.search);
  if (choicesAddress(asked) === choicesAddress()) return;
  Object.assign(B, asked, { pageNo: 0, preview: null });
  for (const t of B.sel.topic || []) B.units.add(unitOfTopic(t));   // (their units open in the sidebar)
}
// The filters kept in this browser for each course ({course: "?topic=…&practice=new"}, as choicesAddress writes them),
// so a reload or another visit finds them; read when a course is first shown in a visit
function keepFilters() {
  const s = choicesAddress(B, true);
  if (s !== (store.get("filters", {})[C.id] || "")) store.change("filters", {}, v => { if (s) v[C.id] = s; else delete v[C.id]; });
}
// (Safari refuses more than 100 changes of address in 30 seconds: a search typed fast. 20 go in at once, so that a
// reload finds what was just chosen, then one every 400 ms, the last written when its time comes; meanwhile the address
// is not read back, choicesFromAddress)
const ADDRESS_BURST = 20, ADDRESS_MS = 400;
let addressFrom = 0, addressSoon = 0;
function choicesToAddress() {
  clearTimeout(addressSoon); addressSoon = 0;
  const wait = addressFrom - Date.now();
  if (wait > 0) { addressSoon = setTimeout(choicesToAddress, wait); return; }
  const search = choicesAddress();
  if (state.page !== "browse" || location.search === search) return;
  addressFrom = Math.max(addressFrom, Date.now() - ADDRESS_BURST * ADDRESS_MS) + ADDRESS_MS;
  history.replaceState(null, "", location.pathname + search);
}
function renderBrowse(main) {                             // (no heading shown: the search box says how many questions)
  choicesFromAddress();
  main.innerHTML = `${bdAddingBar()}<h1 class="sr">Browse questions</h1>
    <div class="browse" id="b-root"><div id="b-filters" class="b-filters-slot">${sidebarHtml()}</div>
      <div class="scrim" data-act="b-drawer-close"></div><section class="results" id="b-results"></section></div>`;
  document.body.classList.toggle("sheet-open", B.drawer);
  updateResults(true);
  renderMore();
  if (B.scrollY) { const y = B.scrollY; B.scrollY = 0; requestAnimationFrame(() => window.scrollTo(0, y)); }   // (back from a question's page: the same place)
}
function updateResults(head = false) {                     // the results (and their head when needed), the selection bar, the open question
  const res = $("#b-results");
  if (!res) return;
  const items = results(), pages = Math.max(1, Math.ceil(items.length / PAGE_SIZE));
  B.pageNo = Math.min(B.pageNo, pages - 1);
  const shown = items.slice(B.pageNo * PAGE_SIZE, (B.pageNo + 1) * PAGE_SIZE);
  res.classList.toggle("selecting", B.selecting);
  if (head || !$("#b-count", res)) res.innerHTML = `<div id="b-head">${headHtml(items.length)}</div><div id="b-applied"></div><div id="b-list"></div><div id="b-pager"></div><div id="b-bulkslot" class="b-bulkslot"></div>
    <footer class="site-foot b-sitefoot">${footHtml(QS_WORDS)}</footer>`;   // (the page's foot, under the results: app.js's pageFoot)
  else { $("#b-count").innerHTML = countText(items.length); $("#b-sort").innerHTML = sortOpts(); }   // (Best match comes and goes with a search)
  $("#b-applied").innerHTML = appliedHtml();
  $("#b-list").innerHTML = items.length ? listHtml(shown) : `<div class="empty"><span class="empty-icon">${icon("search")}</span><h2>No questions match</h2>
      <p>Try removing a filter or searching for fewer words.</p>${clearable() ? btn("Clear all filters", "", { attrs: 'data-act="f-clear"' }) : ""}</div>`;
  $("#b-pager").innerHTML = pagerHtml(items.length);
  $("#b-bulkslot").innerHTML = bulkHtml(shown);
  observeThumbs(res);
  fillDesks(res);
  renderModal();
  choicesToAddress();
  keepFilters();
}
function updateFilters() {                                  // the sidebar again, keeping its scroll and the focused field
  const slot = $("#b-filters");
  if (!slot) return;
  const y = $(".panel-body", slot)?.scrollTop || 0, own = slot.querySelector(".filters")?.scrollTop || 0;
  keepingCaret(slot, () => {
    slot.innerHTML = sidebarHtml();
    $(".panel-body", slot).scrollTop = y; slot.querySelector(".filters").scrollTop = own;
  });
}
function update() { B.pageNo = 0; updateFilters(); updateResults(); renderMore(); }
function fillDesks(root) {                                 // question and scheme drawings in previews, loaded as needed
  for (const desk of $$(".b-desk:not(.filled)", root)) {
    const id = desk.dataset.q || desk.dataset.scheme, scheme = !!desk.dataset.scheme;
    desk.classList.add("filled");
    desk.innerHTML = `<p class="hint">Loading…</p>`;
    whenLoaded(desk, id, q => {
      desk.innerHTML = "";
      const e = C.byId[id], base = browseKeep(e);
      if (scheme && q.type === "mcq") answeredInto(desk, q, e.answer, { pad: 20 });   // (the question, its answer boxed)
      else if (scheme) schemeOrRules(desk, q, base, { pad: 14 });
      else sheetInto(desk, drawQuestion(q, cutsOf(id, base)), { pad: 20 });
      if (desk.closest(".b-modal-box:not(.with-sheets)")) pvGrows(desk);
      fit(desk.parentElement);
    }, () => loadFailed(desk));
  }
}
// Zoomed, Browse's window grows round a stand-in the size its question is shown at, as far as the screen allows
// (browse.css). The question's frame is then as large as its desk can grow, still on the screen and centred on the desk,
// which clips it; the question stays centred in it while it fits, as the stand-in does in the desk, so the two keep
// together without the frame being laid out again. At rest the frame is in the desk's flow, its scroll bar at the
// desk's edge. Not where something is under the question in its desk (a multiple-choice answer's box)
function pvGrows(desk) {
  const st = frOf($(":scope > .zm-view", desk));
  if (!st || st.view.nextElementSibling) return;
  const stand = desk.appendChild(Object.assign(document.createElement("div"), { className: "zm-stand" }));
  const size = (w, h) => Object.assign(stand.style, { width: `${w}px`, height: `${h}px` });
  let F = null;                                            // (the frame's size, grown)
  st.mid = true;
  st.grow = () => {                                        // (the desk's size and the room its window has left on the screen)
    const box = desk.closest(".b-modal-box"), scrim = box.parentElement, cs = getComputedStyle(scrim);
    F = [desk.offsetWidth + roomOf(scrim) - box.offsetWidth,
         desk.offsetHeight + scrim.clientHeight - parseFloat(cs.paddingTop) - parseFloat(cs.paddingBottom) - box.offsetHeight];
    Object.assign(st.view.style, { width: `${F[0]}px`, height: `${F[1]}px` });
  };
  st.start = () => {
    if (F) return;
    const b = st.content.getBoundingClientRect();
    size(b.width + st.view.offsetWidth - st.view.clientWidth, b.height);   // (its scroll bar's gutter beside it, as at rest)
    st.grow();
    desk.classList.add("zm-grow");
  };
  st.moved = () => {
    if (st.z) {
      if (!F) st.start();
      size(...[0, 1].map(i => Math.min(st.W[i] * st.k, st.V[i] - st.m[i][0] - st.m[i][1]) + F[i] - st.V[i]));   // (no larger than the frame's room)
    } else if (F) {
      F = null;
      desk.classList.remove("zm-grow");
      st.view.style.width = st.view.style.height = "";
    }
  };
}
addEventListener("resize", () => { const d = $(".b-modal .zm-grow"); if (d) frOf($(":scope > .zm-view", d)).grow(); });
// a question's Edit: yours, Edit; the bank's, Edit a copy (or, when you have one, Edit your copy and another)
function editBtns(e, { kind = "", sm = false } = {}) {   // (each with its icon and named on hover: Browse's window shows the icons alone where it is narrow)
  const b = (l, ic, id, k = kind) => btn(l, ic, { kind: k, sm, attrs: `data-act="edit" data-id="${id}" title="${l}"` });
  if (e.local) return b("Edit", "edit", e.id);
  const yours = bkCopiesOf(e.id)[0];
  return yours ? `${b("Edit your copy", "edit", yours.id)}${b("Edit another copy", "copy", e.id, "ghost")}` : b("Edit a copy", "edit", e.id);
}

// ---------- a question's own page: the question or its scheme at a zoom, its supplementary sheets beside it, its details,
// parts and relationships ----------
let qSheet = null, qPane = null;                           // (the sheet shown where the question has several: the first where not its own; the tab shown over the question)
document.addEventListener("click", ev => {
  const t = ev.target.closest('[data-act="q-sheet"]');
  if (!t || state.page !== "question") return;
  qSheet = t.dataset.v;
  $(".q-sheets").innerHTML = suppColHtml(qSides(C.byId[state.arg]), qSheet, "q-sheet", qShown(C.byId[state.arg]));
});
const qShown = e => [{ id: e.id, keep: withRevealed(e.id, partsShown(e, null, filterOnCourse())) }];   // (the parts the page draws)
const qSides = e => sidesOf(e.id, qShown(e)[0].keep);
function renderQuestion(main, id) {
  const e = C.byId[id], q = C.q[id];
  if (!e) return redirect("browse", NOT_HERE);
  const parts = leafParts(q), supps = qSides(e), tab = state.tab === "scheme" ? "scheme" : "question";
  const list = state.fromBrowse ? results() : [], at = list.findIndex(x => x.id === id);   // (opened from Browse: its results' previous and next)
  const step = (d, name) => { const x = list[at + d]; return x ? `<a class="iconbtn" href="${addressOf("question", x.id)}" data-go="question" data-arg="${x.id}" aria-label="${name}" title="${name}">${icon(d < 0 ? "left" : "right")}</a>`
    : `<button class="iconbtn" disabled aria-label="${name}">${icon(d < 0 ? "left" : "right")}</button>`; };
  const actions = `${at >= 0 ? `<span class="q-steps">${step(-1, "Previous result")}${step(1, "Next result")}</span>` : ""}${e.local ? "" : paperSteps(e)}${editBtns(e)}${addBtn(id, { kind: "primary" })}`;
  const qTopics = !parts.length ? topicsOf(e).filter(t => t && !t.startsWith("SKILLS.")) : [];
  const detailTopics = qTopics.length ? qTopics : [e.topics[0]];
  const details = `<dl class="details">
      <div><dt>Unit</dt><dd>${e.unit ? unitTag(e.unit, true) : "No unit yet"}</dd></div>
      <div><dt>${detailTopics.length > 1 ? "Topics" : "Topic"}</dt><dd>${detailTopics.map(t => esc(shortTopic(t))).join(", ")}</dd></div>
      <div><dt>Marks</dt><dd>${e.marks}</dd></div>
      ${sectioned() && shownSection(e) ? `<div><dt>${sectionHead()}</dt><dd>${sectionName(e)}</dd></div>` : ""}
      <div><dt>Type</dt><dd>${esc(kindName(e.kind))}</dd></div>
      ${parts.length || !labelled("routine") ? "" : `<div><dt>Routine</dt><dd>${DEMAND_NAMES[demandOf(e)]}</dd></div>`}
      ${parts.length || !labelled("challenging") ? "" : `<div><dt>Challenging</dt><dd>${e.challenging ? "Yes" : "No"}</dd></div>`}</dl>`;
  const partsBody = `<table class="dtable"><thead><tr><th>Part</th><th>Topic</th><th class="num">Marks</th></tr></thead><tbody>
      ${parts.map(p => `<tr><td class="q-plabel">${label(p.label)}</td><td>${esc([p.meta?.topic, ...(p.meta?.secondary_topics || [])].filter(Boolean).map(shortTopic).join(", ") || "—")}${partTags(p.meta || {})}</td><td class="num">${p.marks}</td></tr>`).join("")}</tbody>
      <tfoot><tr><td colspan="2">Total</td><td class="num">${q.marks}</td></tr></tfoot></table>`;
  // where it sits, its title the last step (as pageHead's breadcrumbs for search engines): Home, the subjects (its link
  // opens the picker: / is the course's own start page once one is chosen), the course, Browse
  const trail = [["Home", BASE_PATH, 'data-act="course-menu" aria-haspopup="true" title="Choose a subject"'], [C.title, addressOf("home"), 'data-go="home"'],
    ["Browse", addressOf("browse"), 'data-go="browse"']];
  main.innerHTML = `${pagehead(longLabel(e), esc(alsoIn(e)), actions, { trail })}
    <div class="layout side-right${sideOpen(id, supps) ? " with-sheets" : ""}">
      <section class="qmain" data-zarea>
        <div class="qbar">${questionTabs(q, tab, "tab", "", [...supps.length ? [["sheet", paneName(supps)]] : [], ["details", "Details"]])}${sideTab(id, supps)}${fullBtn()}</div>
        <div class="desk" id="desk"></div>${tab === "question" ? schemeWords(e, q) : ""}
      </section>
      <aside class="side">${sideOpen(id, supps) ? `<section class="panel q-sheets" aria-label="${sidesName(supps)}">${suppColHtml(supps, qSheet, "q-sheet", qShown(e))}</section>` : ""}
        <div class="q-info">${panel("Details", details)}
        ${parts.length ? panel("Parts", partsBody, { flush: true }) : ""}
        ${e.formulas.length ? panel(C.profile.rels.used, `<div class="chips">${e.formulas.map(f => `<span class="tag b-rel" role="img" aria-label="${esc(relText(f))}">${relHtml(f)}</span>`).join("")}</div>`) : ""}
        <footer class="site-foot q-foot">${footHtml(QS_WORDS)}</footer></div>
      </aside>
    </div>`;
  const desk = $("#desk", main), base = partsShown(e, null, filterOnCourse());   // (its parts off the current course cut)
  if (tab === "question") sheetInto(desk, drawQuestion(q, cutsOf(id, base)));
  else if (q.type === "mcq") answeredInto(desk, q, e.answer);
  else schemeOrRules(desk, q, base, { pad: 14, cls: "scheme-sheet" });
  qPaneShow();
}

// The question before and after it in the papers, oldest paper first (Browse's Oldest first): its own paper's, then
// the paper's before and after it. Links, so search engines go from question to question (build.py question_page's
// words for them link the same two). In the head, beside the results' arrows: "‹ Q1", "Q3 ›", a question in another
// part or paper by its short label ("CfE 2015 S2 Q1"); none at the first or last
const paperOrder = () => C.inOrder ||= C.entries.filter(x => !x.local).sort(oldestFirst);
function paperSteps(e) {
  const order = paperOrder(), at = order.indexOf(e);
  const step = (x, d, name) => x && `<a class="btn ghost sm q-pstep" href="${addressOf("question", x.id)}" data-go="question" data-arg="${x.id}" title="${name}">${d < 0 ? icon("left") : ""}<span class="lbl">${
      esc(x.source.paper === e.source.paper && x.source.section === e.source.section ? `Q${x.source.q}` : shortLabel(x))}</span>${d > 0 ? icon("right") : ""}</a>`;
  return at < 0 ? "" : `<nav class="q-psteps" aria-label="Questions in paper order">${step(order[at - 1], -1, "Previous question") || ""}${step(order[at + 1], 1, "Next question") || ""}</nav>`;
}

// The marking scheme's words, while the question is shown: what the Marking scheme tab draws, in words, kept closed
// as the tab is, so a search engine reading the page has the answer with the question (a multiple-choice one: its letter)
const schemeWords = (e, q) => `<section class="q-scheme-words" hidden aria-label="${e.type === "mcq" ? "Answer" : "Marking scheme"}">${
  esc(q.type === "mcq" ? (e.answer ? `The answer is ${e.answer}.` : "") : bkWords({ pieces: q.ms || {} }))}</section>`;

// ---------- actions ----------
// The filters a part matches, by its name in a match, its filter, and its values (a part with no topic is classified as
// its question is; the question: e itself, if one part)
const PART_FILTERS = [["topics", "topic", (p, e) => p.topic ? [p.topic, ...(p.secondary_topics || []), ...(p.skills || [])] : e.topics], ["kinds", "kind", (p, e) => [p.kind || e.kind]],
  ["rels", "rel", (p, e) => (p.topic ? p.formulas : e.formulas) || []], ["demand", "demand", p => [demandOf(p)]], ["hard", "hard", p => [hardOf(p)]]];
const filterMatch = (st = B, skip = null) => {             // what the parts shown must match: the part filters in use
  const m = Object.fromEntries(PART_FILTERS.filter(([, f]) => f !== skip && st.sel[f]?.size).map(([k, f]) => [k, [...st.sel[f]]]));
  return Object.keys(m).length ? m : null;
};
// a marked part of e matches (each list optional): its topic or a skill, its kind, a relationship, routine or not,
// challenging or not
const partFits = (p, m, e) => PART_FILTERS.every(([k, , of]) => !m[k]?.length || of(p, e).some(v => m[k].includes(v)));
// The parts of a question to show (their labels, lead-ins among them; null: all of it): those matching the part filters
// (match), less those off the current course (onCourse); a part another builds on stays only where that one's result
// cannot be stated (it has no `given`). A question matched by its overall classification alone shows its parts on the
// course. Browse's cards, the question opened, its page and Practice all show these.
const offPart = p => !!p.topic && unitOfTopic(p.topic) === "OFF";   // (every course's taxonomy puts what its current course lacks in a unit OFF)
function partsShown(e, match, onCourse = false) {
  const leaves = leafParts(e), byLabel = partsByLabel(e);
  const on = leaves.filter(p => !(onCourse && offPart(p)));
  let fits = match ? on.filter(p => partFits(p, match, e)) : on;
  if (!fits.length) fits = on;
  if (!fits.length || fits.length === leaves.length) return null;
  const keep = new Set(fits.map(p => p.label));
  for (let grew = true; grew;) {
    grew = false;
    for (const l of [...keep]) if (!byLabel[l]?.given) for (const d of byLabel[l]?.depends_on || []) if (byLabel[d] && !keep.has(d)) { keep.add(d); grew = true; }
  }
  return leaves.every(p => keep.has(p.label)) ? null : keptParts(e, [...keep]);
}
// what a cut line says: the parts left out, and why (off the course, or the filters); a part whose marked parts are all
// left out is named by itself ("Part (a)", not "Parts (a)(i) to (a)(iii)")
function partsCut(e) {
  const byLabel = partsByLabel(e), leavesOf = l => leafParts(e).filter(p => p.label.startsWith(`${l}.`)).map(p => p.label);
  return labels => {
    const ls = labels.filter(l => byLabel[l]?.marks != null), cut = new Set(ls);
    const whole = l => { let top = l; for (let up = byLabel[l]?.parent; up; up = byLabel[up]?.parent) if (leavesOf(up).every(x => cut.has(x))) top = up; return top; };
    const names = [...new Set((ls.length ? ls.map(whole) : labels))].map(label);
    const why = ls.length && ls.every(l => offPart(byLabel[l])) ? "not on the current course" : "hidden by your filters";
    return `${names.length > 1 ? `Parts ${names[0]} to ${names.at(-1)}` : `Part ${names[0]}`} ${why}`;
  };
}
// what drawing a question with these parts takes (base: those kept), and its scheme into a desk: parts left out cut, with
// Show, those shown anyway with Hide
const cutsOf = (id, base) => ({ keep: withRevealed(id, base), cut: partsCut(C.byId[id]), shown: shownAnyway(id, base) });
function schemeInto(desk, q, base, opts) {
  const { keep, ...how } = cutsOf(q.id, base), d = drawScheme(q, keep, how);
  if (d) sheetInto(desk, d, opts);
}
// in Browse's window and on a question's page, a switch beside the question's tabs from its scheme to its marking
// principles where it has both
let rulesShown = null;                                     // (the question showing its principles: another opens on its scheme)
function schemeOrRules(desk, q, base, opts) {
  if (!ownRules(q)) return schemeInto(desk, q, base, opts);
  const on = rulesShown === q.id;
  $('[role="tablist"]:has(> [data-v="question"])', desk.parentElement).after(html(tabs([["scheme", "Marking scheme"], ["principles", "Marking principles"]], on ? "principles" : "scheme", "q-rules", "choice q-rules")));
  if (on) sheetInto(desk, drawPrinciples(q), opts); else schemeInto(desk, q, base, opts);
}
document.addEventListener("click", ev => {
  const t = ev.target.closest('[data-act="q-rules"]');
  if (!t) return;
  rulesShown = t.dataset.v === "principles" ? (state.page === "question" ? state.arg : B.preview) : null;
  redraw();
});
const filterOnCourse = (st = B) => !offChosen(st);   // (off-course parts hidden unless a topic off the course is chosen)
const browseKeep = e => partsShown(e, filterMatch(), filterOnCourse());
const partTags = p => `${p.routine === false ? ` <span class="tag demand" data-g="non">Non-routine</span>` : ""}${p.challenging ? ` <span class="tag">Challenging</span>` : ""}`;
// ---------- Select mode: a click (or tap) anywhere on a question picks it; shift-click picks the run from the last
// one picked; a press dragged across the results, with a mouse or a finger, picks the run from where it started to
// where it is, as in Photos (on touch a sideways swipe starts it, an up or down one scrolls; a mouse drag starts any
// way); near the screen's top or bottom the page scrolls on
const PICK_SKIP = '[data-add], [data-act="b-star"]';     // (these keep their own job)
const pageItems = () => $$("#b-list .b-item");
function refreshPicks() {                                  // (in place: the pictures are not drawn again)
  for (const el of pageItems()) {
    const on = B.picked.has(el.dataset.id), cb = $("input[data-pick]", el);
    el.classList.toggle("picked", on);
    if (cb) cb.checked = on;
  }
  const n = $(".b-bulk b");
  if (n) n.textContent = B.picked.size;
}
function picksDone() {                                     // (the selection bar again, its totals and buttons)
  const items = results(), slot = $("#b-bulkslot");
  if (slot) slot.innerHTML = bulkHtml(items.slice(B.pageNo * PAGE_SIZE, (B.pageNo + 1) * PAGE_SIZE));
}
function pickItem(id, run) {
  const ids = results().map(e => e.id), a = ids.indexOf(B.anchor), b = ids.indexOf(id);
  if (run && a >= 0 && b >= 0 && a !== b) {                // (the run takes the state of the one it starts from)
    const on = B.picked.has(B.anchor);
    for (const x of ids.slice(Math.min(a, b), Math.max(a, b) + 1)) on ? B.picked.add(x) : B.picked.delete(x);
  } else B.picked.has(id) ? B.picked.delete(id) : B.picked.add(id);
  B.anchor = id;
  refreshPicks(); picksDone();
}
let paint = null;                                          // a press being dragged across the results
function paintTo(x, y) {
  const el = document.elementFromPoint(x, y)?.closest("#b-list .b-item");
  if (!el) return;
  const ids = pageItems().map(e => e.dataset.id), a = ids.indexOf(paint.id), b = ids.indexOf(el.dataset.id);
  B.picked = new Set(paint.before);
  for (const x of ids.slice(Math.min(a, b), Math.max(a, b) + 1)) paint.on ? B.picked.add(x) : B.picked.delete(x);
  refreshPicks();
}
function paintScroll() {                                   // (near the top or bottom of the screen the page scrolls on)
  if (!paint?.active) return;
  const edge = 72, y = paint.cy, top = $("#navbar").getBoundingClientRect().bottom;
  const speed = y < top + edge ? -Math.ceil((top + edge - y) / 4) : y > innerHeight - edge ? Math.ceil((y - innerHeight + edge) / 4) : 0;
  if (speed) { scrollBy(0, clamp(speed, -24, 24)); paintTo(paint.cx, paint.cy); }
  paint.raf = requestAnimationFrame(paintScroll);
}
document.addEventListener("pointerdown", ev => {
  if (state.page !== "browse" || !B.selecting || ev.button > 0) return;
  const el = ev.target.closest("#b-list .b-item");
  if (!el || ev.target.closest(PICK_SKIP)) return;
  if (ev.pointerType === "mouse") ev.preventDefault();       // (no text selection, no dragging a picture away)
  paint = { id: el.dataset.id, on: !B.picked.has(el.dataset.id), before: new Set(B.picked), x: ev.clientX, y: ev.clientY, pid: ev.pointerId, touch: ev.pointerType !== "mouse", active: false };
});
document.addEventListener("pointermove", ev => {
  if (!paint || ev.pointerId !== paint.pid) return;
  const dx = ev.clientX - paint.x, dy = ev.clientY - paint.y;
  if (!paint.active) {
    if (Math.hypot(dx, dy) < 8) return;
    if (paint.touch && Math.abs(dy) > Math.abs(dx)) { paint = null; return; }   // (up or down: a scroll)
    paint.active = true;
    document.body.classList.add("b-painting");
    paint.raf = requestAnimationFrame(paintScroll);
  }
  paint.cx = ev.clientX; paint.cy = ev.clientY;
  paintTo(ev.clientX, ev.clientY);
});
function paintEnd(ev) {
  if (!paint || ev.pointerId !== paint.pid) return;
  if (paint.active) { cancelAnimationFrame(paint.raf); document.body.classList.remove("b-painting"); B.anchor = paint.id; dragEnded(); picksDone(); }
  paint = null;
}
document.addEventListener("pointerup", paintEnd);
document.addEventListener("pointercancel", paintEnd);

function setRange(id, lo, hi, st = B) { const s = selOf(id, st); s.lo = Math.min(lo, hi); s.hi = Math.max(lo, hi); fxChanged(st); }
function toggleTopics(ts, on, st = B) { const s = selOf("topic", st); for (const t of ts) on ? s.add(t) : s.delete(t); fxChanged(st); }
// The filters' own acts (f-), on any page that shows them: the choices of the page whose controls they are (fxOf); a
// change redraws that page (fxChanged), a unit opened only its controls (fxRedraw)
const fxOf = el => el.closest("[data-fx]")?.dataset.fx === "pr" ? PR : B;
const fxChanged = st => { PR.similar = null; return st === B ? update() : prFiltered(); };   // (the filters no longer Practise similar's)
const clearSearch = () => { B.q = ""; const box = $("#b-q"); if (box) box.value = ""; };
const fxRedraw = st => { if (st === B) updateFilters(); else prFiltered(); renderMore(); };
document.addEventListener("click", ev => {
  const t = ev.target.closest("[data-act]");
  if (!t || t.disabled || !t.dataset.act.startsWith("f-")) return;
  const d = t.dataset, st = fxOf(t);
  switch (d.act) {
    case "f-chip": { const s = selOf(d.f, st); s.has(d.v) ? s.delete(d.v) : s.add(d.v); return fxChanged(st); }
    case "f-years": return setRange("year", +d.v, FILTER.year.hi, st);
    case "f-unit": { const ts = topicsOfUnit(d.v); return toggleTopics(ts, !ts.every(x => selOf("topic", st).has(x)), st); }
    case "f-unit-open": st.units.has(d.v) ? st.units.delete(d.v) : st.units.add(d.v); return fxRedraw(st);
    case "f-reset": delete st.sel[d.f]; return fxChanged(st);
    case "f-remove": if (d.f === "q") clearSearch(); else if (FILTER[d.f].ctl === "range") delete st.sel[d.f];
      else if ("unit" in d) for (const x of topicsOfUnit(d.v)) selOf(d.f, st).delete(x); else selOf(d.f, st).delete(d.v);
      return fxChanged(st);
    case "f-clear": st.sel = {}; if (st === B) clearSearch(); return fxChanged(st);
    case "f-more": st.more = true; return renderMore();
    case "f-more-close": st.more = false; return renderMore();
  }
});
document.addEventListener("input", ev => { if (ev.target.id === "f-rel-q") { const st = fxOf(ev.target); st.relQ = ev.target.value; fxRedraw(st); } });
document.addEventListener("change", ev => { if (ev.target.dataset?.topic) toggleTopics([ev.target.dataset.topic], ev.target.checked, fxOf(ev.target)); });
document.addEventListener("keydown", ev => { if (ev.key === "Escape" && fxPage()?.more && !B.preview) { fxPage().more = false; renderMore(); ev.stopImmediatePropagation(); } }, true);
function setDrawer(open) { B.drawer = open; document.body.classList.toggle("sheet-open", open); $("#b-filters .filters")?.classList.toggle("open", open); }
function leaveOverlays() { B.preview = null; B.more = false; renderModal(); renderMore(); }
function addPicked() {
  addToPaper([...B.picked]);
  B.picked.clear();
  updateResults();
}
document.addEventListener("click", ev => {
  if (state.page !== "browse") return;
  const item = B.selecting && ev.target.closest("#b-list .b-item");
  if (item && !ev.target.closest(PICK_SKIP)) { ev.preventDefault(); return pickItem(item.dataset.id, ev.shiftKey); }
  if (ev.target.closest("[data-go]")) { if (ev.target.closest("[data-go='question']")) B.scrollY = window.scrollY; return leaveOverlays(); }
  const t = ev.target.closest("[data-act], [data-add]");    // (the nearest: an Add in a table's row is the Add, not the row)
  if (!t || t.disabled || !t.dataset.act) return;
  const d = t.dataset;
  switch (d.act) {
    case "b-search-all": B.sel = {}; return update();
    case "b-search-off": return toggleTopics(topicsOfUnit("OFF"), true);
    case "b-drawer": return setDrawer(true);
    case "b-drawer-close": return setDrawer(false);
    case "b-view": B.view = d.v; for (const b of t.parentElement.children) b.setAttribute("aria-selected", String(b === t)); return updateResults();
    case "b-selecting": B.selecting = !B.selecting; B.anchor = null; if (!B.selecting) B.picked.clear(); return updateResults(true);
    case "b-all": for (const id of d.ids.split(" ")) B.picked.add(id); refreshPicks(); return picksDone();
    case "b-none": B.picked.clear(); B.anchor = null; refreshPicks(); return picksDone();
    case "b-bulk-add": return addPicked();
    case "b-bulk-practise": { const ids = [...B.picked]; B.picked.clear(); B.selecting = false; return practiseFrom({ from: "browse", ids, name: `${plural(ids.length, "question")} you selected in Browse`, match: filterMatch(), onCourse: filterOnCourse() }); }
    case "b-open": if (t.tagName === "A" && (ev.ctrlKey || ev.metaKey || ev.shiftKey)) return;   // (the browser's: a tab or a window)
      ev.preventDefault(); B.preview = d.id; B.previewTab = "question"; B.pvPane = null; return updateResults();
    case "b-close": B.preview = null; return updateResults();
    case "b-step": {
      const items = results(), i = items.findIndex(x => x.id === B.preview), next = items[i + +d.d];
      if (next) { B.preview = next.id; B.previewTab = "question"; B.pageNo = Math.floor((i + +d.d) / PAGE_SIZE); renderModal(); }   // (closed: the list at its page)
      return;
    }
    case "b-tab":
      B.pvPane = choosePane(d.v, B.preview, ".b-pv-sheets", renderModal);
      if (!B.pvPane && d.v !== B.previewTab) { B.previewTab = d.v; return renderModal(); }
      return pvPaneShow();
    case "b-sheet": B.previewSheet = d.v; $(".b-pv-sheets").innerHTML = pvSheetsHtml(C.byId[B.preview]); return;
    case "b-star": return starShown(d.id);
    case "b-page": B.pageNo = +d.v; updateResults(); return $("#b-results")?.scrollIntoView({ block: "start" });
  }
});
document.addEventListener("input", ev => {
  if (state.page !== "browse") return;
  const t = ev.target;
  if (t.id === "b-q") { B.q = t.value; B.pageNo = 0; updateFilters(); updateResults(); renderMore(); }
});
document.addEventListener("change", ev => {
  if (state.page !== "browse") return;
  const t = ev.target;
  if (t.id === "b-sort") { B.sort = t.value === ownSort() ? null : t.value; if (B.sort === "shuffle") B.seed++; B.pageNo = 0; updateResults(); }
});
document.addEventListener("change", ev => {                // (a range's end, on any page that shows the filters)
  const t = ev.target.closest?.("select[data-range]");
  if (!t) return;
  const f = FILTER[t.dataset.range], st = fxOf(t), s = selOf(f.id, st);
  setRange(f.id, +t.value, t.dataset.end === "lo" ? s.hi : s.lo, st);
});
document.addEventListener("keydown", ev => {
  if (state.page === "browse" && B.selecting && !B.preview && !B.more && (ev.ctrlKey || ev.metaKey) && ev.key.toLowerCase() === "a"
      && !ev.target.closest?.("input, textarea, [contenteditable]")) {   // (Select mode: Ctrl+A picks every result, on every page)
    ev.preventDefault();
    for (const e of results()) B.picked.add(e.id);
    refreshPicks();
    return picksDone();
  }
  if (state.page === "browse" && B.preview && (ev.key === "ArrowLeft" || ev.key === "ArrowRight") && !ev.ctrlKey && !ev.metaKey && !ev.altKey
      && !ev.target.closest?.("input, select, textarea, [contenteditable]")) {   // (the question window: the previous and next result, as ‹ and ›)
    const b = $(`.b-modal [data-act="b-step"][data-d="${ev.key === "ArrowRight" ? 1 : -1}"]`);
    if (b && !b.disabled) { ev.preventDefault(); b.click(); }
    return;
  }
  const k = ev.key.toLowerCase(), id = state.page === "browse" ? B.preview : state.page === "question" ? state.arg : null;
  if (id && (k === "m" || k === "s") && keysOn(ev, $(".b-modal"))) {   // (the question opened: M its other tab, its marking scheme or
    ev.preventDefault();                                   //  back; S its star, said, as the window and the page show none)
    if (k === "m") return $(`[data-act="${state.page === "browse" ? "b-tab" : "tab"}"][aria-selected="false"]`)?.click();
    if (state.page === "browse") starShown(id); else toggleStar(id);
    return toast(B.starred.has(id) ? "Starred" : "Star removed");
  }
  if (k === "/" && state.page === "browse" && !B.preview && keysOn(ev)) { ev.preventDefault(); return $("#b-q")?.focus(); }
  if (state.page !== "browse" || ev.key !== "Escape") return;
  if (B.preview) { B.preview = null; updateResults(); }
  else if (B.more) { B.more = false; renderMore(); }
  else if (B.drawer) setDrawer(false);
  else if (B.selecting) { B.selecting = false; B.picked.clear(); updateResults(true); }
});
onRoute(to => {                                            // (leaving Browse by any way: its windows close)
  if (to.page !== "browse") { B.preview = null; B.more = false; $(".b-modal")?.remove(); $(".b-mw")?.remove(); setDrawer(false); }
});
