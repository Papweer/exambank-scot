// The Browse page (design round 3): finding questions to practise or to put in a paper. A search box, the filters
// (every one we could think of; those whose metadata does not exist yet run on sample data, marked so), the results
// and what can be done with them. What is open is an option (options.json, state.lab): where the filters go and how
// they fold, the topic control, filter counts, the search box's place, the results' layout and thumbnails, how a
// question opens, adding to the paper, grouping, paging and how the applied filters show. There are no variants: each
// question stands on its own (the user, 2026-10-14).

// ---------- what each question can be filtered by ----------
const DER = DATA.derived;
const hashOf = s => { let h = 2166136261; for (let k = 0; k < s.length; k++) h = Math.imul(h ^ s.charCodeAt(k), 16777619); return h >>> 0; };
const sampleOne = (id, key, values) => values[hashOf(`${id}|${key}`) % values.length];          // (sample data until the metadata exists)
const sampleSome = (id, key, values, every = 4) => values.filter((_, k) => hashOf(`${id}|${key}|${k}`) % every === 0);
const leaves = e => Math.max(1, e.parts.filter(p => p.marks != null).length);
const RANGE_Q = {};                                        // (each paper's first and last question of each type: the place in the paper)
for (const e of ENTRIES) { const k = `${e.source.paper}|${e.type}`, r = RANGE_Q[k] ||= [e.source.q, e.source.q]; r[0] = Math.min(r[0], e.source.q); r[1] = Math.max(r[1], e.source.q); }
function placeOf(e) {
  const [a, b] = RANGE_Q[`${e.source.paper}|${e.type}`], f = b > a ? (e.source.q - a) / (b - a) : 0;
  return f < 1 / 3 ? "early" : f < 2 / 3 ? "middle" : "late";
}
const HAY = Object.fromEntries(ENTRIES.map(e => [e.id, `${e.summary_clean} ${DATA.search[e.id] || ""} ${e.topics.map(topicName).join(" ")} ${shortLabel(e)} ${e.formulas.join(" ")}`.toLowerCase()]));
const SERIES_NAMES = { current: "Higher (2019 on)", cfe: "Higher CfE (2015–18)", revised: "Revised Higher (2012–15)", old: "Old Higher (2007–15)" };
const COMMANDS = ["Calculate", "State", "Explain", "Determine", "Justify", "Use", "Show that", "Suggest", "Describe", "Complete", "Sketch", "Name", "Identify", "Compare", "Draw", "Estimate"];
const GROUP_NAMES = { content: "What it covers", question: "The question", source: "Where it comes from", yours: "Yours" };
const TOPICS_BY_UNIT = UNITS.map(u => [u, Object.keys(T.topics).filter(t => t.startsWith(`${u}.`))]);

const FILTERS = [
  { id: "topic", name: "Unit and topic", group: "content", main: true, ctl: "topics" },
  { id: "type", name: "Question type", group: "question", main: true, ctl: "seg", opts: [["mcq", "Multiple choice"], ["written", "Written"]], get: e => e.type },
  { id: "kind", name: "Kind of question", group: "question", main: true, opts: T.kinds.map(k => [k, KIND_NAMES[k]]), get: e => e.kind },
  { id: "diff", name: "Difficulty", group: "question", main: true, opts: [1, 2, 3].map(d => [String(d), DIFF_NAMES[d]]), get: e => String(e.difficulty) },
  { id: "marks", name: "Marks", group: "question", main: true, ctl: "range", lo: 1, hi: 17, unit: "marks", get: e => e.marks },
  { id: "year", name: "Years", group: "source", main: true, ctl: "range", lo: 2007, hi: 2026, unit: "", get: year },
  { id: "rel", name: "Relationships used", group: "content", ctl: "rels", get: e => e.formulas },
  { id: "cmd", name: "Command words", group: "content", opts: COMMANDS.map(c => [c, c]), get: e => DER[e.id].commands },
  { id: "has", name: "Contains", group: "content", opts: [["diagram", "A diagram"], ["table", "A table"]],
    get: e => [DER[e.id].figs && "diagram", DER[e.id].tables && "table"].filter(Boolean) },
  { id: "drawing", name: "Kind of drawing", group: "content", sample: true, opts: [["graph", "Graph"], ["circuit", "Circuit"], ["rays", "Rays or waves"], ["apparatus", "Apparatus"], ["photo", "Photograph"]],
    get: e => DER[e.id].figs ? sampleSome(e.id, "drawing", ["graph", "circuit", "rays", "apparatus", "photo"].filter(k => k !== "circuit" || e.unit === "ELEC"), 3) : [] },
  { id: "context", name: "Context", group: "content", sample: true, opts: [["space", "Space"], ["transport", "Transport"], ["sport", "Sport"], ["medicine", "Medicine"], ["energy", "Energy"], ["home", "Everyday life"], ["lab", "Laboratory"]],
    get: e => sampleOne(e.id, "context", ["space", "transport", "sport", "medicine", "energy", "home", "lab", "lab"]) },
  { id: "maths", name: "Maths needed", group: "content", sample: true, opts: [["rearrange", "Rearranging"], ["trig", "Trigonometry"], ["vectors", "Vectors"], ["uncert", "Uncertainties"], ["sigfig", "Significant figures"], ["gradient", "Gradients"], ["powers", "Powers of ten"]],
    get: e => sampleSome(e.id, "maths", ["rearrange", "trig", "vectors", "uncert", "sigfig", "gradient", "powers"]) },
  { id: "parts", name: "Number of parts", group: "question", opts: [["1", "One"], ["2", "2 or 3"], ["4", "4 or more"]], get: e => { const n = leaves(e); return n <= 1 ? "1" : n <= 3 ? "2" : "4"; } },
  { id: "length", name: "Reading", group: "question", opts: [["short", "Short"], ["medium", "Medium"], ["long", "Long"]],
    get: e => DER[e.id].words < 60 ? "short" : DER[e.id].words <= 150 ? "medium" : "long" },
  { id: "facility", name: "How candidates did", group: "question", sample: true, opts: [["high", "Most got it right"], ["mid", "About half"], ["low", "Few got it right"]],
    get: e => sampleOne(e.id, "facility", { 1: ["high", "high", "mid"], 2: ["high", "mid", "mid", "low"], 3: ["mid", "low", "low"] }[e.difficulty]) },
  { id: "grade", name: "Grade demand", group: "question", sample: true, opts: [["c", "C-type"], ["a", "A-type"]], get: e => sampleOne(e.id, "grade", e.difficulty === 3 ? ["a"] : ["c", "c", "a"]) },
  { id: "datasheet", name: "Data sheet", group: "question", sample: true, opts: [["yes", "Needs the data sheet"], ["no", "Does not"]], get: e => sampleOne(e.id, "data", ["yes", "no", "no", "no"]) },
  { id: "series", name: "Course version", group: "source", opts: SERIES.map(s => [s, SERIES_NAMES[s]]), get: series },
  { id: "spec", name: "Current course", group: "source", opts: [["yes", "On the course"], ["partial", "Partly"], ["no", "Not on it"]], get: e => e.in_spec },
  { id: "place", name: "Place in the paper", group: "source", opts: [["early", "Early"], ["middle", "Middle"], ["late", "Late"]], get: placeOf },
  { id: "inpaper", name: "Your paper", group: "yours", dynamic: true, opts: [["in", "In your paper"], ["out", "Not in it"]], get: e => state.basket.includes(e.id) ? "in" : "out" },
  { id: "used", name: "Used before", group: "yours", sample: true, opts: [["saved", "In a saved paper"], ["never", "Never used"]], get: e => sampleOne(e.id, "used", ["saved", "never", "never", "never", "never"]) },
  { id: "practice", name: "Your practice", group: "yours", sample: true, opts: [["new", "Not tried"], ["right", "Got it right"], ["wrong", "Got it wrong"]], get: e => sampleOne(e.id, "practice", ["new", "new", "new", "right", "wrong"]) },
  { id: "starred", name: "Starred", group: "yours", dynamic: true, opts: [["yes", "Starred questions"]], get: e => B.starred.has(e.id) ? "yes" : "no" },
];
const FILTER = Object.fromEntries(FILTERS.map(f => [f.id, f]));
for (const f of FILTERS) f.ctl ||= "chips";

// ---------- the page's state ----------
const PAGE_SIZE = 24;
const B = {
  q: "", sel: {}, sort: "new", view: null, limit: PAGE_SIZE, pageNo: 0, more: false, open: new Set(["topic", "type", "kind", "diff", "marks", "year"]),
  units: new Set(), relQ: "", topicQ: "", drawer: false, selecting: false, picked: new Set(), preview: null, previewTab: "question",
  expanded: null, full: new Set(), starred: new Set(["modern_2026_p2_q3", "modern_2024_p2_q11"]), popF: null, seed: 1, defaults: null, scrollY: 0,
};
function applyDefaults() {                                 // (the Old-course option: off-course questions hidden until asked for)
  if (state.lab.offspec === "hide") B.sel.spec = new Set(["yes", "partial"]); else if (B.sel.spec && [...B.sel.spec].sort().join() === "partial,yes") delete B.sel.spec;
  B.defaults = state.lab.offspec;
}
const selOf = id => B.sel[id] ||= FILTER[id].ctl === "range" ? { lo: FILTER[id].lo, hi: FILTER[id].hi } : new Set();
const isOn = f => f.ctl === "range" ? (B.sel[f.id] && (B.sel[f.id].lo > f.lo || B.sel[f.id].hi < f.hi)) : B.sel[f.id]?.size > 0;
const asList = v => Array.isArray(v) ? v : [v];
const values = (f, e) => f.dynamic ? asList(f.get(e)) : ((f.cache ||= {})[e.id] ||= asList(f.get(e)));   // (cached: they never change)
function test(f, e) {
  const s = B.sel[f.id];
  if (f.ctl === "range") { const v = f.get(e); return v >= s.lo && v <= s.hi; }
  if (f.ctl === "topics") return e.topics.some(t => s.has(t));
  return values(f, e).some(v => s.has(v));
}
let wordsOf = ["", []];
const words = () => wordsOf[0] === B.q ? wordsOf[1] : (wordsOf = [B.q, B.q.toLowerCase().split(/\s+/).filter(Boolean)])[1];
function passes(e, skip = null) {
  const ws = words();
  if (ws.length && !ws.every(w => HAY[e.id].includes(w))) return false;
  for (const f of FILTERS) if (f.id !== skip && isOn(f) && !test(f, e)) return false;
  return true;
}
const activeFilters = () => FILTERS.filter(isOn);
const activeCount = () => activeFilters().length + (B.q.trim() ? 1 : 0);

function sortList(list) {
  const ws = words(), score = e => ws.reduce((n, w) => n + (e.summary_clean.toLowerCase().includes(w) ? 3 : 0) + (HAY[e.id].includes(w) ? 1 : 0), 0);
  const tOrder = Object.keys(T.topics), newest = (a, b) => year(b) - year(a) || a.source.q - b.source.q;
  const by = { new: newest, old: (a, b) => year(a) - year(b) || a.source.q - b.source.q, marks: (a, b) => b.marks - a.marks || newest(a, b),
               fewest: (a, b) => a.marks - b.marks || newest(a, b), easy: (a, b) => a.difficulty - b.difficulty || newest(a, b),
               hard: (a, b) => b.difficulty - a.difficulty || newest(a, b),
               topic: (a, b) => tOrder.indexOf(a.topics[0]) - tOrder.indexOf(b.topics[0]) || newest(a, b),
               match: (a, b) => score(b) - score(a) || newest(a, b),
               shuffle: (a, b) => hashOf(`${B.seed}|${a.id}`) - hashOf(`${B.seed}|${b.id}`) }[B.sort === "match" && !ws.length ? "new" : B.sort];
  return [...list].sort(by);
}

// the results as shown: the matches, sorted
const results = () => sortList(ENTRIES.filter(e => passes(e)));

// ---------- the filter controls ----------
function counts(f) {                                       // option -> how many questions it would give with the other filters as they are
  const base = ENTRIES.filter(e => passes(e, f.id)), out = {};
  if (f.ctl === "topics") { for (const e of base) for (const t of new Set(e.topics)) out[t] = (out[t] || 0) + 1; return out; }
  if (f.ctl === "range") return out;
  for (const e of base) for (const v of new Set(values(f, e))) out[v] = (out[v] || 0) + 1;
  return out;
}
const showCounts = () => state.lab.counts === "shown";
const cnt = n => showCounts() ? `<span class="count">${n || 0}</span>` : "";
const sampleTag = f => f.sample ? `<span class="b-sample" title="Sample data: this metadata is not in the bank yet">sample</span>` : "";

function controlHtml(f) {
  const c = counts(f), s = selOf(f.id);
  switch (f.ctl) {
    case "seg": return `<div class="tabs choice full" role="tablist">${[["", "All"], ...f.opts].map(([v, l]) =>
      `<button role="tab" data-act="b-seg" data-f="${f.id}" data-v="${v}" aria-selected="${v ? s.has(v) : !s.size}">${esc(l)}${v ? cnt(c[v]) : ""}</button>`).join("")}</div>`;
    case "range": {
      return `${sliderHtml(f, s)}
        ${f.id === "year" ? `<div class="chips b-quick">${[["2019", "Current course (2019 on)"], ["2015", "2015 on"], ["2007", "All years"]].map(([lo, l]) =>
          `<button class="chip" data-act="b-years" data-v="${lo}" aria-pressed="${s.lo === +lo && s.hi === f.hi}">${l}</button>`).join("")}</div>` : ""}`;
    }
    case "topics": return topicsHtml(c, s);
    case "rels": return relsHtml(c, s);
    default: return `<div class="chips">${f.opts.map(([v, l]) => `<button class="chip${showCounts() && !c[v] && !s.has(v) ? " zero" : ""}" data-act="b-chip" data-f="${f.id}" data-v="${esc(v)}" aria-pressed="${s.has(v)}">${esc(l)}${cnt(c[v])}</button>`).join("")}</div>`;
  }
}

// a range: a bar with a handle at each end, dragged (or moved with the arrow keys) to set the bounds; over it, how many
// questions each value has (with counts shown)
const pctOf = (f, v) => (v - f.lo) / (f.hi - f.lo) * 100;
function histOf(f) { const out = {}; for (const e of ENTRIES) if (passes(e, f.id)) { const v = f.get(e); out[v] = (out[v] || 0) + 1; } return out; }
function sliderHtml(f, s) {
  const h = histOf(f), max = Math.max(1, ...Object.values(h)), vals = Array.from({ length: f.hi - f.lo + 1 }, (_, k) => f.lo + k);
  return `<div class="range2" data-range="${f.id}">
    <div class="range2-value"><b data-out="lo">${s.lo}</b> to <b data-out="hi">${s.hi}</b>${f.unit ? ` ${f.unit}` : ""}</div>
    ${showCounts() ? `<div class="range2-hist" aria-hidden="true">${vals.map(v => `<i data-v="${v}" class="${v >= s.lo && v <= s.hi ? "in" : ""}" style="height:${Math.max(h[v] ? 8 : 0, (h[v] || 0) / max * 100)}%"></i>`).join("")}</div>` : ""}
    <div class="range2-track"><div class="range2-rail"></div><div class="range2-fill" style="left:${pctOf(f, s.lo)}%;right:${100 - pctOf(f, s.hi)}%"></div>
      ${["lo", "hi"].map(end => `<button class="range2-thumb" data-end="${end}" role="slider" aria-label="${end === "lo" ? `Lowest ${f.name.toLowerCase()}` : `Highest ${f.name.toLowerCase()}`}" aria-valuemin="${f.lo}" aria-valuemax="${f.hi}" aria-valuenow="${s[end]}" style="left:${pctOf(f, s[end])}%"></button>`).join("")}</div>
    <div class="range2-ends"><span>${f.lo}</span><span>${f.hi}</span></div></div>`;
}
function paintRange(box, f, lo, hi) {                      // (while dragging: the bar, the handles and the values, without a re-render)
  $(".range2-fill", box).style.cssText = `left:${pctOf(f, lo)}%;right:${100 - pctOf(f, hi)}%`;
  for (const t of $$(".range2-thumb", box)) { const v = t.dataset.end === "lo" ? lo : hi; t.style.left = `${pctOf(f, v)}%`; t.setAttribute("aria-valuenow", v); }
  $("[data-out=lo]", box).textContent = lo; $("[data-out=hi]", box).textContent = hi;
  for (const i of $$(".range2-hist i", box)) i.classList.toggle("in", +i.dataset.v >= lo && +i.dataset.v <= hi);
}

function topicsHtml(c, s, how = state.lab.topics) {      // the units and their topics: a tree, chips, or a menu holding the tree
  const unitState = u => { const ts = TOPICS_BY_UNIT.find(x => x[0] === u)[1], n = ts.filter(t => s.has(t)).length; return n === 0 ? "none" : n === ts.length ? "all" : "some"; };
  const unitCount = u => showCounts() ? `<span class="count">${ENTRIES.filter(e => e.unit === u && passes(e, "topic")).length}</span>` : "";
  if (how === "chips") {
    const shown = TOPICS_BY_UNIT.filter(([u]) => unitState(u) !== "none" || B.units.has(u));
    return `<div class="chips">${UNITS.map(u => `<button class="chip" data-unit="${u}" data-act="b-unit" data-v="${u}" aria-pressed="${unitState(u) === "all"}"><i class="dot"></i>${esc(UNIT_SHORT[u])}${unitCount(u)}</button>`).join("")}</div>
      ${shown.map(([u, ts]) => `<div class="b-subchips"><span class="fgroup-title">${esc(T.units[u])}</span><div class="chips">${ts.map(t =>
        `<button class="chip" data-act="b-topic" data-v="${t}" aria-pressed="${s.has(t)}">${esc(shortTopic(t))}${cnt(c[t])}</button>`).join("")}</div></div>`).join("")}
      ${shown.length ? "" : `<p class="hint">Choose a unit to pick its topics.</p>`}`;
  }
  const q = B.topicQ.trim().toLowerCase();
  const tree = `<div class="b-tree">${TOPICS_BY_UNIT.map(([u, ts]) => {
    const st = unitState(u), open = B.units.has(u) || st === "some" || (q && ts.some(t => topicName(t).toLowerCase().includes(q)));
    const list = ts.filter(t => !q || topicName(t).toLowerCase().includes(q));
    return `<div class="b-unit" data-unit="${u}"><div class="b-unit-row">
        <button class="b-box" data-act="b-unit" data-v="${u}" role="checkbox" aria-checked="${st === "all" ? "true" : st === "some" ? "mixed" : "false"}"><span class="box">${icon(st === "some" ? "minus" : "check")}</span><i class="dot"></i><span class="b-unit-name">${esc(T.units[u])}</span>${unitCount(u)}</button>
        <button class="iconbtn b-unit-open" data-act="b-unit-open" data-v="${u}" aria-expanded="${open}" aria-label="${open ? "Hide" : "Show"} its topics">${icon(open ? "up" : "down")}</button></div>
      ${open ? `<div class="b-topics">${list.map(t => `<label class="check"><input type="checkbox" data-topic="${t}" ${s.has(t) ? "checked" : ""}><span class="box">${icon("check")}</span><span class="check-label">${esc(topicName(t))}</span>${cnt(c[t])}</label>`).join("")}</div>` : ""}</div>`;
  }).join("")}</div>`;
  if (how === "dropdown") {
    const n = s.size;
    return `<button class="btn b-dd" data-act="b-topics-menu" aria-haspopup="true">${icon("layers")}<span class="lbl">${n ? `${plural(n, "topic")} chosen` : "All units and topics"}</span>${icon("down", "chev")}</button>
      ${n ? `<div class="chips b-dd-chosen">${[...s].map(t => `<button class="chip removable" data-act="b-topic" data-v="${t}">${esc(shortTopic(t))}${icon("x")}</button>`).join("")}</div>` : ""}`;
  }
  return tree;
}
const topicsMenuHtml = () => `<div class="pop-pad"><label class="field search">${icon("search")}<input id="b-topic-q" type="search" placeholder="Find a topic" value="${esc(B.topicQ)}" autocomplete="off"></label></div>
  <div class="b-topics-pop">${topicsHtml(counts(FILTER.topic), selOf("topic"), "tree")}</div>`;

function relsHtml(c, s) {                                  // the relationships sheet's relationships, by unit, with a filter box
  const q = B.relQ.trim().toLowerCase();
  const units = Object.entries(T.formulas).map(([u, fs]) => [u, fs.filter(f => !q || f.toLowerCase().includes(q))]).filter(([, fs]) => fs.length);
  return `<label class="field search b-rel-find">${icon("search")}<span class="sr">Find a relationship</span><input id="b-rel-q" type="search" placeholder="Find a relationship" value="${esc(B.relQ)}" autocomplete="off"></label>
    ${units.map(([u, fs]) => `<div class="b-subchips"><span class="fgroup-title">${esc(u)}</span><div class="chips">${fs.map(f =>
      `<button class="chip b-rel" data-act="b-chip" data-f="rel" data-v="${esc(f)}" aria-pressed="${s.has(f)}">${esc(f)}${cnt(c[f])}</button>`).join("")}</div></div>`).join("")
      || `<p class="hint">No relationship matches.</p>`}`;
}

// a filter as a section: always open (a heading), or foldable (a button with the chosen count)
function filterSection(f, foldable) {
  const on = isOn(f), open = !foldable || B.open.has(f.id);
  const head = foldable
    ? `<button class="b-fold" data-act="b-fold" data-f="${f.id}" aria-expanded="${open}"><span class="b-fold-name">${esc(f.name)}</span>${sampleTag(f)}${on ? `<span class="b-dot" aria-label="in use"></span>` : ""}${icon(open ? "up" : "down", "chev")}</button>`
    : `<h3 class="fgroup-title b-ftitle">${esc(f.name)}${sampleTag(f)}${on ? `<button class="b-reset" data-act="b-reset" data-f="${f.id}">Clear</button>` : ""}</h3>`;
  return `<section class="fgroup b-f${open ? " open" : ""}" data-f="${f.id}">${head}${open ? `<div class="b-fbody">${controlHtml(f)}</div>` : ""}</section>`;
}
function filtersBody(list = FILTERS) {
  const how = list === FILTERS || state.lab.fold !== "more" ? state.lab.fold : "open";   // (the top bar's drawer holds only the rest)
  const search = state.lab.search === "filters" ? searchField("b-q-side") : "";
  const groups = Object.keys(GROUP_NAMES).map(g => [g, list.filter(f => f.group === g)]).filter(([, fs]) => fs.length);
  if (how === "more") {
    const main = list.filter(f => f.main), rest = list.filter(f => !f.main), restOn = rest.filter(isOn).length;
    return `${search}${main.map(f => filterSection(f, false)).join("")}
      ${rest.length ? `<button class="btn b-more-btn" data-act="b-more" aria-expanded="${B.more}">${icon(B.more ? "up" : "sliders")}<span class="lbl">${B.more ? "Fewer filters" : `More filters (${rest.length})`}</span>${restOn ? `<b class="badge">${restOn}</b>` : ""}</button>` : ""}
      ${B.more ? groups.map(([g, fs]) => fs.filter(f => !f.main)).filter(fs => fs.length).map(fs => `<div class="b-group"><h2 class="b-group-title">${GROUP_NAMES[fs[0].group]}</h2>${fs.map(f => filterSection(f, false)).join("")}</div>`).join("") : ""}`;
  }
  return `${search}${groups.map(([g, fs]) => `<div class="b-group"><h2 class="b-group-title">${GROUP_NAMES[g]}</h2>${fs.map(f => filterSection(f, how === "folded")).join("")}</div>`).join("")}`;
}
const searchField = id => `<label class="field search b-search">${icon("search")}<span class="sr">Search questions</span><input id="${id}" class="b-q" type="search" placeholder="Search ${DATA.total} questions: words, topics, relationships" value="${esc(B.q)}" autocomplete="off"></label>`;

// the filters in their place: a sidebar, a bar of buttons across the top (each opens its control; More filters opens
// the rest in a drawer), or a drawer opened by one Filters button; on narrow screens a sheet from the bottom
function filtersHtml() {
  const place = state.lab.place, n = activeFilters().length;
  const head = `<div class="panel-head"><h2 class="panel-title">Filters${n ? ` <b class="badge">${n}</b>` : ""}</h2>
    ${btn("Clear all", "", { kind: "ghost", sm: true, attrs: `data-act="b-clear" ${activeCount() ? "" : "disabled"}` })}${iconbtn("x", "Close filters", 'data-act="b-drawer-close"', place === "side" ? "narrow-only" : "")}</div>`;
  const foot = `<div class="filters-foot b-foot"><button class="btn primary block" data-act="b-drawer-close"><span class="lbl">Show ${plural(results().length, "question")}</span></button></div>`;
  if (place === "top") {
    const label = f => {
      if (!isOn(f)) return esc(f.name);
      const s = B.sel[f.id];
      if (f.ctl === "range") return `${esc(f.name)}: ${s.lo}–${s.hi}`;
      if (s.size === 1 && f.opts) return esc(f.opts.find(o => o[0] === [...s][0])?.[1] || f.name);
      return `${esc(f.name)} <b class="badge">${s.size}</b>`;
    };
    const rest = FILTERS.filter(f => !f.main), restOn = rest.filter(isOn).length;
    return `<div class="b-topbar" role="toolbar" aria-label="Filters">${FILTERS.filter(f => f.main).map(f =>
        `<button class="btn b-fbtn${isOn(f) ? " on" : ""}" data-act="b-pop" data-f="${f.id}" aria-haspopup="true" aria-expanded="false">${label(f)}${icon("down", "chev")}</button>`).join("")}
      <button class="btn b-fbtn${restOn ? " on" : ""}" data-act="b-drawer"><span class="lbl">More filters</span>${restOn ? `<b class="badge">${restOn}</b>` : ""}${icon("sliders")}</button>
      ${activeCount() ? btn("Clear all", "", { kind: "ghost", sm: true, attrs: 'data-act="b-clear"' }) : ""}</div>
      <aside class="panel filters b-drawer${B.drawer ? " open" : ""}" aria-label="More filters"><div class="panel-head"><h2 class="panel-title">More filters</h2>${iconbtn("x", "Close", 'data-act="b-drawer-close"')}</div>
        <div class="panel-body">${filtersBody(rest)}</div>${foot}</aside>`;
  }
  return `<aside class="panel filters${place === "drawer" ? " b-drawer" : ""}${B.drawer ? " open" : ""}" aria-label="Filters">${head}<div class="panel-body">${filtersBody()}</div>${foot}</aside>`;
}

// ---------- the results ----------
function appliedHtml() {                                   // the filters in use: chips to remove, a sentence, or both
  const how = state.lab.applied, on = activeFilters();
  if (!on.length && !B.q.trim()) return "";
  const parts = [];
  if (B.q.trim()) parts.push(["q", "", `“${B.q.trim()}”`]);
  for (const f of on) {
    const s = B.sel[f.id];
    if (f.ctl === "range") parts.push([f.id, "", `${f.name}: ${s.lo}–${s.hi}`]);
    else for (const v of s) parts.push([f.id, v, f.ctl === "topics" ? shortTopic(v) : f.ctl === "rels" ? v : f.opts.find(o => o[0] === v)?.[1] || v]);
  }
  const chips = `<div class="active-filters">${parts.map(([f, v, l]) => `<button class="chip removable" data-act="b-remove" data-f="${f}" data-v="${esc(v)}" aria-label="Remove ${esc(l)}">${esc(l)}${icon("x")}</button>`).join("")}
    ${btn("Clear all", "", { kind: "ghost", sm: true, attrs: 'data-act="b-clear"' })}</div>`;
  const sentence = `<p class="b-sentence">${sentenceOf(on)}</p>`;
  return how === "chips" ? chips : how === "sentence" ? sentence + `<div class="b-sentence-clear">${btn("Clear all", "", { kind: "ghost", sm: true, attrs: 'data-act="b-clear"' })}</div>` : sentence + chips;
}
function sentenceOf(on) {                                  // "Showing calculation questions on Capacitors, 2019–2026, with 5–17 marks, matching “charge”"
  const phrase = f => {
    const s = B.sel[f.id], names = [...(s instanceof Set ? s : [])].map(v => f.ctl === "topics" ? shortTopic(v) : f.ctl === "rels" ? v : (f.opts.find(o => o[0] === v)?.[1] || v).toLowerCase());
    const list = names.length > 2 ? `${names.slice(0, -1).join(", ")} or ${names.at(-1)}` : names.join(" or ");
    if (f.ctl === "range") return f.id === "year" ? `from ${s.lo} to ${s.hi}` : `with ${s.lo}–${s.hi} marks`;
    return { topic: `on ${list}`, type: list, kind: `${list}`, diff: `${list}`, rel: `using ${list}` }[f.id] || `${f.name.toLowerCase()}: ${list}`;
  };
  const bits = on.map(phrase);
  return `Showing <b>${bits.join(", ")}</b> questions${B.q.trim() ? ` matching <b>“${esc(B.q.trim())}”</b>` : ""}.`.replace("<b></b> questions", "questions");
}

const thumbBox = (e, cls = "") => state.lab.thumb === "none" ? "" :
  `<button class="card-thumb ${cls}" data-act="b-open" data-id="${e.id}" aria-label="Open ${esc(shortLabel(e))}"><div class="thumb-box" data-thumb="${e.id}"${state.lab.thumb === "whole" ? ' data-whole="1"' : ""}></div></button>`;
const pickBox = e => (state.lab.add !== "button" && (B.selecting || state.lab.add === "select"))
  ? `<label class="check b-pick"><input type="checkbox" data-pick="${e.id}" ${B.picked.has(e.id) ? "checked" : ""}><span class="box">${icon("check")}</span><span class="sr">Select ${esc(shortLabel(e))}</span></label>` : "";
const starBtn = e => iconbtn(B.starred.has(e.id) ? "starfill" : "star", B.starred.has(e.id) ? "Unstar" : "Star", `data-act="b-star" data-id="${e.id}" aria-pressed="${B.starred.has(e.id)}"`, "b-star");
const actions = e => `${btn("Practise", "practice", { kind: "ghost", sm: true, attrs: `data-act="practise-one" data-id="${e.id}"` })}${starBtn(e)}
  ${state.lab.add !== "select" ? addBtn(e.id, { sm: true }) : ""}`;
function snippet(e) {                                      // (when searching: the question's words around the first match, the matches marked)
  const ws = words(), text = DATA.search[e.id] || "";
  if (!ws.length) return "";
  const at = text.toLowerCase().indexOf(ws[0]);
  if (at < 0) return "";
  const a = Math.max(0, text.lastIndexOf(" ", Math.max(0, at - 50))), b = Math.min(text.length, text.indexOf(" ", at + 70) < 0 ? text.length : text.indexOf(" ", at + 70));
  const re = new RegExp(`(${ws.map(w => w.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("|")})`, "gi");
  return `<p class="b-snip">${a > 0 ? "…" : ""}${esc(text.slice(a, b)).replace(re, "<mark>$1</mark>")}${b < text.length ? "…" : ""}</p>`;
}
const partMarks = e => e.parts.filter(p => p.marks != null).map(p => `${label(p.label)} ${p.marks}`).join(" · ");
const metaTags = e => `${unitTag(e.unit)}<span class="tag">${esc(shortTopic(e.topics[0]))}</span>`;

function browseCard(e) {                                   // a result as a card (also the kit's card)
  return `<article class="card b-item${B.picked.has(e.id) ? " picked" : ""}${B.preview === e.id ? " current" : ""}" data-unit="${e.unit}" data-id="${e.id}">
    ${pickBox(e)}${thumbBox(e)}
    <div class="card-body">
      <div class="card-ref"><a href="#" data-act="b-open" data-id="${e.id}">${esc(shortLabel(e))}</a><span>${e.type === "mcq" ? "Multiple choice" : "Written"}</span><span class="card-marks">${plural(e.marks, "mark")}</span></div>
      <p class="card-summary">${esc(e.summary_clean)}</p>${snippet(e)}
      <div class="card-tags">${metaTags(e)}${diff(e.difficulty)}</div>
    </div>
    <div class="card-foot">${actions(e)}</div>
  </article>`;
}
function rowHtml(e) {
  return `<article class="b-row b-item${B.picked.has(e.id) ? " picked" : ""}${B.preview === e.id ? " current" : ""}" data-unit="${e.unit}" data-id="${e.id}">
    ${pickBox(e)}${thumbBox(e, "b-row-thumb")}
    <div class="b-row-main"><div class="card-ref"><a href="#" data-act="b-open" data-id="${e.id}">${esc(shortLabel(e))}</a><span>${e.type === "mcq" ? "Multiple choice" : `Written · ${plural(leaves(e), "part")}`}</span>
        <span>${plural(e.marks, "mark")}</span>${diff(e.difficulty)}</div>
      <p class="card-summary">${esc(e.summary_clean)}</p>${snippet(e)}${e.type === "written" && partMarks(e) ? `<p class="b-parts">${partMarks(e)}</p>` : ""}
      <div class="card-tags">${metaTags(e)}<span class="tag">${esc(KIND_NAMES[e.kind])}</span></div></div>
    <div class="b-row-actions">${actions(e)}</div></article>`;
}
function tableHtml(items) {
  const pick = state.lab.add !== "button" && (B.selecting || state.lab.add === "select");
  return `<div class="b-table-wrap"><table class="table b-table"><thead><tr>${pick ? `<th class="b-tc"><span class="sr">Select</span></th>` : ""}<th>Question</th><th>Description</th><th class="b-hide-s">Topic</th><th class="b-hide-s">Type</th><th class="num">Marks</th><th class="b-hide-s">Difficulty</th><th><span class="sr">Actions</span></th></tr></thead>
    <tbody>${items.map(e => `<tr class="b-item${B.picked.has(e.id) ? " picked" : ""}${B.preview === e.id ? " current" : ""}" data-id="${e.id}">
      ${pick ? `<td class="b-tc">${pickBox(e)}</td>` : ""}<td class="b-tref"><a href="#" data-act="b-open" data-id="${e.id}">${esc(shortLabel(e))}</a></td>
      <td class="b-tsum" data-act="b-open" data-id="${e.id}">${esc(e.summary_clean)}</td><td class="b-hide-s">${unitTag(e.unit)} ${esc(shortTopic(e.topics[0]))}</td>
      <td class="b-hide-s">${e.type === "mcq" ? "MC" : "Written"}</td><td class="num">${e.marks}</td><td class="b-hide-s">${diff(e.difficulty)}</td>
      <td class="b-tact">${state.lab.add !== "select" ? addBtn(e.id, { sm: true }) : ""}</td></tr>`).join("")}</tbody></table></div>`;
}
function previewItemHtml(e) {                              // a large, readable preview of the question itself
  const full = B.full.has(e.id);
  return `<article class="b-big b-item${B.picked.has(e.id) ? " picked" : ""}" data-unit="${e.unit}" data-id="${e.id}">
    <div class="b-big-head">${pickBox(e)}<div class="b-big-text"><div class="card-ref"><a href="#" data-act="b-open" data-id="${e.id}">${esc(shortLabel(e))}</a><span>${e.type === "mcq" ? "Multiple choice" : "Written"}</span><span>${plural(e.marks, "mark")}</span>${diff(e.difficulty)}</div>
      <p class="card-summary">${esc(e.summary_clean)}</p><div class="card-tags">${metaTags(e)}</div></div><div class="b-big-actions">${actions(e)}</div></div>
    <div class="b-big-paper${full ? " full" : ""}"><div class="desk b-desk" data-q="${e.id}"></div>
      <button class="btn sm b-big-more" data-act="b-full" data-id="${e.id}">${icon(full ? "up" : "down")}<span class="lbl">${full ? "Show less" : "Show the whole question"}</span></button></div></article>`;
}
function expandedHtml(e) {                                 // a question opened in place (the Open option: expand)
  return `<div class="b-expanded" data-id="${e.id}"><div class="b-expanded-bar">${tabs([["question", "Question"], ["scheme", e.type === "mcq" ? "Answer" : "Marking scheme"]], B.previewTab, "b-tab")}
    ${btn("Open the page", "right", { kind: "ghost", sm: true, attrs: `data-go="question" data-arg="${e.id}"` })}${iconbtn("x", "Close", 'data-act="b-close"')}</div>
    <div class="desk b-desk" data-${B.previewTab === "scheme" ? "scheme" : "q"}="${e.id}"></div></div>`;
}

function listHtml(items) {
  const view = B.view || state.lab.view, expand = state.lab.open === "expand";
  const one = e => {
    const item = view === "cards" ? browseCard(e) : view === "previews" ? previewItemHtml(e) : rowHtml(e);
    return `<div class="b-cell${expand && B.expanded === e.id ? " wide" : ""}">${item}${expand && B.expanded === e.id ? expandedHtml(e) : ""}</div>`;
  };
  if (view === "table") return tableHtml(items);
  const cls = { cards: "cards", list: "b-list", previews: "b-bigs" }[view];
  const group = state.lab.group;
  if (group === "none") return `<div class="${cls}" data-view="${view}">${items.map(one).join("")}</div>`;
  const keyOf = group === "topic" ? (e => e.topics[0]) : (e => `${e.source.paper}|${e.source.section}`);
  const nameOf = group === "topic" ? (e => `${UNIT_SHORT[e.unit]} · ${shortTopic(e.topics[0])}`) : (e => `${shortLabel(e).replace(/ Q\d+$/, "").replace(/ P(\d)$/, " Paper $1")}`);
  const groups = new Map();
  for (const e of items) { const k = keyOf(e); if (!groups.has(k)) groups.set(k, []); groups.get(k).push(e); }
  return [...groups.values()].map(g => `<section class="b-groupres"><h2 class="b-groupres-title">${esc(nameOf(g[0]))}<span class="count">${g.length}</span>
      ${group === "paper" && state.lab.add !== "select" ? btn("Add all", "plus", { kind: "ghost", sm: true, attrs: `data-act="b-add-all" data-ids="${g.map(e => e.id).join(" ")}"` }) : ""}</h2>
    <div class="${cls}" data-view="${view}">${g.map(one).join("")}</div></section>`).join("");
}

function pagerHtml(n) {                                    // more results: on scrolling, a button, or pages
  const how = state.lab.paging;
  if (how === "pages") {
    const pages = Math.ceil(n / PAGE_SIZE);
    if (pages <= 1) return "";
    const nums = Array.from({ length: pages }, (_, k) => k).filter(k => k === 0 || k === pages - 1 || Math.abs(k - B.pageNo) <= 2);
    return `<nav class="b-pager" aria-label="Pages">${btn("Previous", "left", { sm: true, attrs: `data-act="b-page" data-v="${B.pageNo - 1}" ${B.pageNo ? "" : "disabled"}` })}
      ${nums.map((k, i) => `${i && k - nums[i - 1] > 1 ? `<span class="dim">…</span>` : ""}<button class="b-pnum" data-act="b-page" data-v="${k}" aria-current="${k === B.pageNo ? "page" : "false"}">${k + 1}</button>`).join("")}
      ${btn("Next", "right", { sm: true, attrs: `data-act="b-page" data-v="${B.pageNo + 1}" ${B.pageNo < pages - 1 ? "" : "disabled"}` })}</nav>`;
  }
  if (n <= B.limit) return n > PAGE_SIZE ? `<p class="hint b-end">That is all ${n}.</p>` : "";
  return how === "more" ? `<div class="b-morewrap"><button class="btn" data-act="b-more-results">${icon("down")}<span class="lbl">Show ${Math.min(PAGE_SIZE, n - B.limit)} more</span></button><span class="dim">${B.limit} of ${n}</span></div>`
    : `<div class="b-sentinel" id="b-sentinel"><span class="dim">Loading more…</span></div>`;
}

function headHtml(n) {                              // the count, sorting, the view switch, Select; the search box (Search option: top)
  const o = state.lab, view = B.view || o.view;
  const sortOpts = [["new", "Newest first"], ["old", "Oldest first"], ["marks", "Most marks"], ["fewest", "Fewest marks"], ["easy", "Easiest first"], ["hard", "Hardest first"], ["topic", "By topic"], ["shuffle", "Shuffled"], ...(B.q.trim() ? [["match", "Best match"]] : [])];
  return `${o.search === "top" ? `<div class="b-searchrow">${searchField("b-q-top")}</div>` : ""}
    <div class="b-bar"><p class="b-count" id="b-count">${countText(n)}</p>
      <div class="b-tools">
        ${o.place !== "top" ? `<button class="btn b-filters-btn${o.place === "side" ? " narrow-only" : ""}" data-act="b-drawer">${icon("sliders")}<span class="lbl">Filters</span>${activeFilters().length ? `<b class="badge">${activeFilters().length}</b>` : ""}</button>` : ""}
        <label class="field select"><span class="sr">Sort</span><select id="b-sort">${sortOpts.map(([v, l]) => `<option value="${v}" ${B.sort === v ? "selected" : ""}>${l}</option>`).join("")}</select>${icon("down", "caret")}</label>
        ${o.viewswitch === "shown" ? tabs([["cards", "Cards", "grid"], ["list", "List", "list"], ["table", "Table", "sliders"], ["previews", "Previews", "eye"]], view, "b-view", "choice icons-only") : ""}
        ${o.add === "both" ? btn(B.selecting ? "Done" : "Select", B.selecting ? "check" : "copy", { attrs: 'data-act="b-selecting"' }) : ""}
      </div></div>`;
}
function countText(n) {
  let out = `<b>${plural(n, "question")}</b>`;
  if (words().length && activeFilters().length) {                // (matches the filters hide)
    const all = ENTRIES.filter(e => words().every(w => HAY[e.id].includes(w))).length - n;
    if (all > 0) out += ` · <button class="btn-text" data-act="b-search-all">${all} more outside your filters: search all</button>`;
  }
  return out;
}

function bulkHtml(items) {                                 // the selection's bar (Add option: select or both)
  const on = state.lab.add === "select" || B.selecting;
  if (!on) return "";
  const n = B.picked.size;
  return `<div class="b-bulk${n ? " has" : ""}" role="region" aria-label="Selection"><span><b>${n}</b> selected${n ? ` · ${marksOf([...B.picked])} marks` : ""}</span>
    ${btn("Select all shown", "", { kind: "ghost", sm: true, attrs: `data-act="b-all" data-ids="${items.map(e => e.id).join(" ")}"` })}
    ${n ? btn("Clear", "", { kind: "ghost", sm: true, attrs: 'data-act="b-none"' }) : ""}<span class="grow"></span>
    ${btn("Practise these", "practice", { sm: true, attrs: `data-act="b-bulk-practise" ${n ? "" : "disabled"}` })}${btn(`Add ${n || ""} to the paper`, "plus", { kind: "primary", sm: true, attrs: `data-act="b-bulk-add" ${n ? "" : "disabled"}` })}</div>`;
}

function previewPanelHtml() {                              // the question opened beside the results (panel) or over them (modal)
  const e = BY_ID[B.preview];
  if (!e) return "";
  const items = results(), i = items.findIndex(x => x.id === e.id);
  const nav = `${iconbtn("up", "Previous", `data-act="b-step" data-d="-1" ${i > 0 ? "" : "disabled"}`)}${iconbtn("down", "Next", `data-act="b-step" data-d="1" ${i >= 0 && i < items.length - 1 ? "" : "disabled"}`)}`;
  return `<div class="b-pv-head"><div class="b-pv-title"><span class="dim">${esc(longLabel(e))}</span><b>${esc(e.summary_clean)}</b></div>${nav}${iconbtn("x", "Close", 'data-act="b-close"')}</div>
    <div class="b-pv-tags">${metaTags(e)}<span class="tag">${esc(KIND_NAMES[e.kind])}</span><span class="tag">${plural(e.marks, "mark")}</span>${diff(e.difficulty)}</div>
    <div class="b-pv-bar">${tabs([["question", "Question"], ["scheme", e.type === "mcq" ? "Answer" : "Marking scheme"]], B.previewTab, "b-tab")}</div>
    <div class="desk b-desk" data-${B.previewTab === "scheme" ? "scheme" : "q"}="${e.id}"></div>
    <div class="b-pv-actions">${addBtn(e.id, { kind: "primary" })}${btn("Practise", "practice", { attrs: `data-act="practise-one" data-id="${e.id}"` })}${btn("Open the page", "right", { kind: "ghost", attrs: `data-go="question" data-arg="${e.id}"` })}</div>`;
}

// ---------- the page ----------
function renderBrowse(main) {
  const o = state.lab;
  if (B.defaults !== o.offspec) applyDefaults();
  main.innerHTML = `${pagehead("Browse questions", `${DATA.total} questions from SQA Higher Physics past papers, 2007–2026`)}
    <div class="browse b-place-${o.place}${B.preview && o.open === "panel" ? " b-has-pv" : ""}" id="b-root">
      <div id="b-filters" class="b-filters-slot">${filtersHtml()}</div>
      <div class="scrim b-scrim" data-act="b-drawer-close"></div>
      <section class="results" id="b-results"></section>
      <aside class="b-pv panel" id="b-pv" aria-label="The question"></aside>
    </div>`;
  updateResults(true);
  if (B.scrollY) { const y = B.scrollY; B.scrollY = 0; requestAnimationFrame(() => window.scrollTo(0, y)); }   // (back from a question: the same place)
}

let sentinelObs = null;
function updateResults(head = false) {                     // the results (and their head when needed), the selection bar, the preview
  const root = $("#b-root");
  if (!root) return;
  const o = state.lab, items = results();
  const shown = o.paging === "pages" ? items.slice(B.pageNo * PAGE_SIZE, (B.pageNo + 1) * PAGE_SIZE) : items.slice(0, B.limit);
  const res = $("#b-results");
  if (head || !$("#b-count", res)) res.innerHTML = `<div id="b-head">${headHtml(items.length)}</div><div id="b-applied"></div><div id="b-list"></div><div id="b-pager"></div><div id="b-bulkslot"></div>`;
  else $("#b-count").innerHTML = countText(items.length);
  $("#b-applied").innerHTML = appliedHtml();
  $("#b-list").innerHTML = items.length ? listHtml(shown) : `<div class="empty"><span class="empty-icon">${icon("search")}</span><h2>No questions match</h2>
      <p>Remove a filter, or search for fewer words.</p>${btn("Clear all filters", "", { attrs: 'data-act="b-clear"' })}</div>`;
  $("#b-pager").innerHTML = items.length ? pagerHtml(items.length) : "";
  $("#b-bulkslot").innerHTML = bulkHtml(shown);
  const pv = $("#b-pv"), panelOpen = B.preview && (o.open === "panel" || (o.open === "expand" && (B.view || o.view) === "table")) && state.mode !== "phone";
  root.classList.toggle("b-has-pv", !!panelOpen);
  pv.innerHTML = panelOpen ? previewPanelHtml() : "";
  if (B.preview && !panelOpen) openModal(); else $(".b-modal")?.remove();
  observeThumbs(res);
  fillDesks(root);
  sentinelObs?.disconnect();
  const sentinel = $("#b-sentinel");
  if (sentinel) (sentinelObs = new IntersectionObserver(([en]) => { if (en.isIntersecting) { B.limit += PAGE_SIZE; updateResults(); } }, { rootMargin: "600px" })).observe(sentinel);
}
function updateFilters() {                                  // the controls again, keeping the panel's scroll and the focused field
  const slot = $("#b-filters");
  if (!slot) return;
  const scrollers = $$(".panel-body, .b-topbar", slot).map(el => el.scrollTop);
  const focus = document.activeElement?.id, caret = document.activeElement?.selectionStart;
  slot.innerHTML = filtersHtml();
  $$(".panel-body, .b-topbar", slot).forEach((el, k) => { el.scrollTop = scrollers[k] || 0; });
  if (focus && $(`#${focus}`) && focus !== "b-q-top") { const f = $(`#${focus}`); f.focus(); try { f.setSelectionRange(caret, caret); } catch {} }
  if (B.popF && $(".pop.b-fpop")) refillPop(B.popF === "topic-menu" ? topicsMenuHtml() : `<div class="pop-pad b-pop-body">${controlHtml(FILTER[B.popF])}</div>`);
}
function update() { B.limit = PAGE_SIZE; B.pageNo = 0; updateFilters(); updateResults(); }

function fillDesks(root) {                                 // question and scheme drawings in previews, loaded as needed
  for (const desk of $$(".b-desk:not(.filled)", root)) {
    const id = desk.dataset.q || desk.dataset.scheme, scheme = !!desk.dataset.scheme;
    desk.classList.add("filled");
    desk.innerHTML = `<p class="hint">Loading…</p>`;
    need([id]).then(() => {
      if (!desk.isConnected) return;
      desk.innerHTML = "";
      const q = Q[id];
      if (scheme && q.type === "mcq") desk.appendChild(html(`<div class="answer-key"><span>Answer</span><b>${esc(BY_ID[id].answer)}</b></div>`));
      else { const d = scheme ? drawScheme(q) : drawQuestion(q); if (d) desk.appendChild(sheet(d, { pad: scheme ? 14 : 20, pref: desk.closest(".b-big") ? 1.15 : null })); }
      fit(desk.parentElement);
    }, () => { desk.innerHTML = `<p class="hint">Could not load this question.</p>`; });
  }
}
function openModal() {
  let m = $(".b-modal");
  if (!m) { m = html(`<div class="scrim-layer b-modal" data-act="b-close-scrim"><div class="dialog b-modal-box" role="dialog" aria-modal="true" aria-label="The question"></div></div>`).firstChild; $("#app").appendChild(m); }
  const box = $(".b-modal-box", m);
  box.innerHTML = previewPanelHtml();
  fillDesks(box);
}

// ---------- actions ----------
function setRange(id, lo, hi) { const s = selOf(id); s.lo = Math.min(lo, hi); s.hi = Math.max(lo, hi); update(); }
function toggleTopics(ts, on) { const s = selOf("topic"); for (const t of ts) on ? s.add(t) : s.delete(t); update(); }
function openQuestion(id) {
  let how = state.mode === "phone" && state.lab.open === "panel" ? "modal" : state.lab.open;
  if (how === "expand" && (B.view || state.lab.view) === "table") how = "panel";   // (a table row has nowhere to open in place)
  if (how === "page") { B.scrollY = window.scrollY; return go("question", id); }
  if (how === "expand") { B.expanded = B.expanded === id ? null : id; B.previewTab = "question"; return updateResults(); }
  B.preview = id; B.previewTab = "question";
  updateResults();
}
document.addEventListener("click", ev => {
  const t = ev.target.closest("[data-act]");
  if (!t || t.disabled || state.page !== "browse") return;
  const d = t.dataset;
  switch (d.act) {
    case "b-chip": { const s = selOf(d.f); s.has(d.v) ? s.delete(d.v) : s.add(d.v); return update(); }
    case "b-seg": { const s = selOf(d.f); s.clear(); if (d.v) s.add(d.v); return update(); }
    case "b-years": return setRange("year", +d.v, FILTER.year.hi);
    case "b-unit": {
      const ts = TOPICS_BY_UNIT.find(x => x[0] === d.v)[1], all = ts.every(x => selOf("topic").has(x));
      if (state.lab.topics === "chips") all ? B.units.delete(d.v) : B.units.add(d.v);
      return toggleTopics(ts, !all);
    }
    case "b-unit-open": B.units.has(d.v) ? B.units.delete(d.v) : B.units.add(d.v); return updateFilters();
    case "b-topic": { const s = selOf("topic"); return toggleTopics([d.v], !s.has(d.v)); }
    case "b-topics-menu": B.popF = "topic-menu"; return openPop(t, topicsMenuHtml(), "list-pop b-fpop b-topics-menu");
    case "b-fold": B.open.has(d.f) ? B.open.delete(d.f) : B.open.add(d.f); return updateFilters();
    case "b-more": B.more = !B.more; return updateFilters();
    case "b-reset": delete B.sel[d.f]; return update();
    case "b-remove": if (d.f === "q") B.q = ""; else if (FILTER[d.f].ctl === "range") delete B.sel[d.f]; else selOf(d.f).delete(d.v);
      for (const i of $$(".b-q")) i.value = B.q;
      return update();
    case "b-clear": B.sel = {}; B.q = ""; for (const i of $$(".b-q")) i.value = ""; return update();
    case "b-drawer": B.drawer = true; document.body.classList.add("sheet-open"); return $$(".filters", $("#b-filters")).forEach(a => a.classList.add("open"));
    case "b-drawer-close": B.drawer = false; document.body.classList.remove("sheet-open"); return $$(".filters", $("#b-filters")).forEach(a => a.classList.remove("open"));
    case "b-pop":
      if (d.f === "topic") { B.popF = "topic-menu"; return openPop(t, topicsMenuHtml(), "list-pop b-fpop b-topics-menu"); }
      B.popF = d.f; return openPop(t, `<div class="pop-pad b-pop-body">${controlHtml(FILTER[d.f])}</div>`, "list-pop b-fpop");
    case "b-view": B.view = d.v; for (const b of t.parentElement.children) b.setAttribute("aria-selected", String(b === t)); return updateResults();
    case "b-selecting": B.selecting = !B.selecting; return updateResults(true);
    case "b-all": for (const id of d.ids.split(" ")) B.picked.add(id); return updateResults();
    case "b-none": B.picked.clear(); return updateResults();
    case "b-search-all": { const q = B.q; B.sel = {}; B.q = q; return update(); }
    case "b-add-all": case "b-bulk-add": {
      const add = (d.act === "b-add-all" ? d.ids.split(" ") : [...B.picked]).filter(id => !state.basket.includes(id));
      state.basket.push(...add); B.picked.clear(); setActiveNav();
      for (const b of $$(".paper-count")) { b.classList.remove("pulse"); void b.offsetWidth; b.classList.add("pulse"); }
      toast(`Added ${plural(add.length, "question")} to the paper`);
      return updateResults(true);
    }
    case "b-bulk-practise": { const ids = [...B.picked]; Object.assign(state.practice, { set: ids, i: 0, chosen: {}, checked: {}, revealed: {}, marks: {} }); B.picked.clear(); return go("practice"); }
    case "b-open": ev.preventDefault(); return openQuestion(d.id);
    case "b-close": case "b-close-scrim":
      if (d.act === "b-close-scrim" && ev.target !== t) return;
      B.preview = null; B.expanded = null; return updateResults();
    case "b-step": {
      const items = results(), i = items.findIndex(x => x.id === B.preview), next = items[i + +d.d];
      if (next) { B.preview = next.id; B.previewTab = "question"; updateResults(); }
      return;
    }
    case "b-tab": B.previewTab = d.v; return updateResults();
    case "b-full": B.full.has(d.id) ? B.full.delete(d.id) : B.full.add(d.id); return updateResults();
    case "b-star": B.starred.has(d.id) ? B.starred.delete(d.id) : B.starred.add(d.id); return isOn(FILTER.starred) ? update() : updateResults();
    case "b-more-results": B.limit += PAGE_SIZE; return updateResults();
    case "b-page": B.pageNo = +d.v; updateResults(); return $("#b-results")?.scrollIntoView({ block: "start" });
  }
});
document.addEventListener("input", ev => {
  const t = ev.target;
  if (t.classList.contains("b-q")) { B.q = t.value; for (const i of $$(".b-q")) if (i !== t) i.value = B.q; B.limit = PAGE_SIZE; B.pageNo = 0; updateFilters(); updateResults(); return; }
  if (t.id === "b-rel-q") { B.relQ = t.value; return updateFilters(); }
  if (t.id === "b-topic-q") { B.topicQ = t.value; const box = $(".b-topics-pop"); if (box) box.innerHTML = topicsHtml(counts(FILTER.topic), selOf("topic"), "tree"); }
});
document.addEventListener("change", ev => {
  const t = ev.target;
  if (state.page !== "browse") return;
  if (t.dataset.topic) toggleTopics([t.dataset.topic], t.checked);
  if (t.dataset.pick) { t.checked ? B.picked.add(t.dataset.pick) : B.picked.delete(t.dataset.pick); updateResults(); }
  if (t.id === "b-sort") { B.sort = t.value; if (B.sort === "shuffle") B.seed++; updateResults(); }
});
document.addEventListener("pointerdown", ev => {           // a range's handles: drag one (or press the bar: the nearer end moves there)
  const track = ev.target.closest(".range2-track");
  if (!track || ev.button > 0) return;
  const box = track.closest(".range2"), f = FILTER[box.dataset.range], s = selOf(f.id);
  const valueAt = x => { const r = track.getBoundingClientRect(); return Math.round(f.lo + Math.min(1, Math.max(0, (x - r.left) / r.width)) * (f.hi - f.lo)); };
  const v0 = valueAt(ev.clientX);
  const end = ev.target.closest(".range2-thumb")?.dataset.end || (s.lo === s.hi ? (v0 < s.lo ? "lo" : "hi") : Math.abs(v0 - s.lo) <= Math.abs(v0 - s.hi) ? "lo" : "hi");
  const drag = { lo: s.lo, hi: s.hi };
  const move = x => { const v = valueAt(x); if (end === "lo") drag.lo = Math.min(v, drag.hi); else drag.hi = Math.max(v, drag.lo); paintRange(box, f, drag.lo, drag.hi); };
  ev.preventDefault();
  track.setPointerCapture(ev.pointerId);
  box.classList.add("dragging");
  move(ev.clientX);
  const onMove = e => move(e.clientX);
  const done = () => { track.removeEventListener("pointermove", onMove); box.classList.remove("dragging"); setRange(f.id, drag.lo, drag.hi); };
  track.addEventListener("pointermove", onMove);
  track.addEventListener("pointerup", done, { once: true });
  track.addEventListener("pointercancel", done, { once: true });
  $(`.range2-thumb[data-end=${end}]`, box).focus({ preventScroll: true });
});
document.addEventListener("keydown", ev => {               // (a handle with the keyboard)
  const t = ev.target.closest?.(".range2-thumb");
  if (!t) return;
  const f = FILTER[t.closest(".range2").dataset.range], s = selOf(f.id), end = t.dataset.end;
  const step = { ArrowLeft: -1, ArrowDown: -1, ArrowRight: 1, ArrowUp: 1, PageDown: -5, PageUp: 5 }[ev.key];
  let v = ev.key === "Home" ? f.lo : ev.key === "End" ? f.hi : step ? s[end] + step : null;
  if (v == null) return;
  ev.preventDefault();
  v = Math.max(f.lo, Math.min(f.hi, v));
  setRange(f.id, end === "lo" ? Math.min(v, s.hi) : s.lo, end === "hi" ? Math.max(v, s.lo) : s.hi);
  $(`.range2[data-range=${f.id}] .range2-thumb[data-end=${end}]`)?.focus();
});
document.addEventListener("keydown", ev => {
  if (state.page !== "browse" || ev.key !== "Escape") return;
  if (B.preview || B.expanded) { B.preview = null; B.expanded = null; updateResults(); }
  else if (B.drawer) { B.drawer = false; document.body.classList.remove("sheet-open"); $$(".filters", $("#b-filters")).forEach(a => a.classList.remove("open")); }
});
