// The Browse page (design round 3): finding questions to practise or to put in a paper. Decided so far (2026-10-14):
// the filters in a sidebar, the main ones there (unit and topic as a tree, type, kind, difficulty, marks, years) and
// every filter in an All filters window; counts on every choice; the search box above the results; the results as a
// list (a layout switch offers cards, a table and large previews), each with the whole question shrunk as its
// picture; a question opens over the results; Add to paper on each result and a Select mode for many; pages of 24;
// questions not on the current course hidden until asked for (the Current course filter starts on); the filters in
// use as chips. No variants: each question stands on its own. Filters whose metadata does not exist yet run on
// sample data, marked so. What is still open is an option (options.json): the question type control, the marks
// graph, the All filters window's layout and where its button sits.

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
  q: "", sel: { spec: new Set(["yes", "partial"]) }, sort: "new", view: "list", pageNo: 0, units: new Set(), relQ: "",   // (off the course: hidden until asked for)
  drawer: false, more: false, moreTab: "content", selecting: false, picked: new Set(), preview: null, previewTab: "question", full: new Set(),
  starred: new Set(["modern_2026_p2_q3", "modern_2024_p2_q11"]), seed: 1, scrollY: 0,
};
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
const results = () => sortList(ENTRIES.filter(e => passes(e)));

// ---------- the filter controls ----------
function counts(f) {                                       // choice -> how many questions it would give with the other filters as they are
  const base = ENTRIES.filter(e => passes(e, f.id)), out = {};
  for (const e of base) for (const v of new Set(f.ctl === "topics" ? e.topics : f.ctl === "range" ? [f.get(e)] : values(f, e))) out[v] = (out[v] || 0) + 1;
  return out;
}
const sampleTag = f => f.sample ? `<span class="b-sample" title="Sample data: this metadata is not in the bank yet">sample</span>` : "";
const chipsHtml = (f, c, s) => `<div class="chips">${f.opts.map(([v, l]) => `<button class="chip${!c[v] && !s.has(v) ? " zero" : ""}" data-act="b-chip" data-f="${f.id}" data-v="${esc(v)}" aria-pressed="${s.has(v)}">${esc(l)}<span class="count">${c[v] || 0}</span></button>`).join("")}</div>`;
function controlHtml(f) {
  const c = counts(f), s = selOf(f.id);
  if (f.id === "type") return typeHtml(f, c, s);
  if (f.ctl === "range") return sliderHtml(f, s, c) + (f.id === "year" ? `<div class="chips b-quick">${[["2019", "Current course (2019 on)"], ["2015", "2015 on"], ["2007", "All years"]].map(([lo, l]) =>
    `<button class="chip" data-act="b-years" data-v="${lo}" aria-pressed="${s.lo === +lo && s.hi === f.hi}">${l}</button>`).join("")}</div>` : "");
  if (f.ctl === "topics") return topicsHtml(c, s);
  if (f.ctl === "rels") return relsHtml(c, s);
  return chipsHtml(f, c, s);
}

// the question type (the Question type option): check boxes, chips, segments with the counts under the names, segments
// with short names, or segments without counts
function typeHtml(f, c, s) {
  const how = state.lab.typectl, all = (c.mcq || 0) + (c.written || 0), on = v => v ? s.has(v) : !s.size;
  const seg = (items, inner) => `<div class="tabs choice full b-type-${how}" role="tablist" aria-label="Question type">${items.map(([v, ...rest]) =>
    `<button role="tab" data-act="b-seg" data-f="type" data-v="${v}" aria-selected="${on(v)}">${inner(...rest)}</button>`).join("")}</div>`;
  if (how === "chips") return chipsHtml(f, c, s);
  if (how === "stacked") return seg([["", "All", all], ...f.opts.map(([v, l]) => [v, l, c[v] || 0])], (l, n) => `<span>${esc(l)}</span><span class="count">${n}</span>`);
  if (how === "short") return seg([["", "All", all], ["mcq", "MC", c.mcq || 0], ["written", "Written", c.written || 0]], (l, n) => `${esc(l)} <span class="count">${n}</span>`);
  if (how === "plain") return seg([["", "All"], ...f.opts], l => esc(l));
  return `<div class="b-checks">${f.opts.map(([v, l]) => `<label class="check"><input type="checkbox" data-chip-f="type" value="${v}" ${s.has(v) ? "checked" : ""}><span class="box">${icon("check")}</span><span class="check-label">${esc(l)}</span><span class="count">${c[v] || 0}</span></label>`).join("")}</div>`;
}

// a range: a bar with a handle at each end, dragged (or moved with the arrow keys) to set the bounds; over the marks,
// a graph of how many questions have each value (the Marks graph option: none, gentler heights, the tallest cut)
const pctOf = (f, v) => (v - f.lo) / (f.hi - f.lo) * 100;
function sliderHtml(f, s, c) {
  const how = f.id === "marks" ? state.lab.marksgraph : "none", vals = Array.from({ length: f.hi - f.lo + 1 }, (_, k) => f.lo + k);
  let graph = "";
  if (how !== "none") {
    const ns = vals.map(v => c[v] || 0), max = Math.max(1, ...ns), second = Math.max(1, ...ns.filter(n => n < max));
    const top = how === "cut" ? Math.min(max, second * 1.25) : max;
    const height = n => how === "sqrt" ? Math.sqrt(n / max) * 100 : Math.min(100, n / top * 100);
    graph = `<div class="range2-hist${how === "cut" ? " cut" : ""}" aria-hidden="true">${vals.map((v, k) => { const n = ns[k], cut = how === "cut" && n > top;
      return `<i data-v="${v}" class="${v >= s.lo && v <= s.hi ? "in" : ""}${cut ? " over" : ""}" style="height:${n ? Math.max(5, height(n)) : 0}%" title="${n} with ${v} mark${v === 1 ? "" : "s"}">${cut ? `<b>${n}</b>` : ""}</i>`; }).join("")}</div>`;
  }
  return `<div class="range2" data-range="${f.id}">
    <div class="range2-value"><b data-out="lo">${s.lo}</b> to <b data-out="hi">${s.hi}</b>${f.unit ? ` ${f.unit}` : ""}</div>${graph}
    <div class="range2-track"><div class="range2-rail"></div><div class="range2-fill" style="left:${pctOf(f, s.lo)}%;right:${100 - pctOf(f, s.hi)}%"></div>
      ${["lo", "hi"].map(end => `<button class="range2-thumb" data-end="${end}" role="slider" aria-label="${end === "lo" ? "Lowest" : "Highest"} ${esc(f.name.toLowerCase())}" aria-valuemin="${f.lo}" aria-valuemax="${f.hi}" aria-valuenow="${s[end]}" style="left:${pctOf(f, s[end])}%"></button>`).join("")}</div>
    <div class="range2-ends"><span>${f.lo}</span><span>${f.hi}</span></div></div>`;
}
function paintRange(box, f, lo, hi) {                      // (while dragging: the bar, the handles and the values, without a re-render)
  $(".range2-fill", box).style.cssText = `left:${pctOf(f, lo)}%;right:${100 - pctOf(f, hi)}%`;
  for (const t of $$(".range2-thumb", box)) { const v = t.dataset.end === "lo" ? lo : hi; t.style.left = `${pctOf(f, v)}%`; t.setAttribute("aria-valuenow", v); }
  $("[data-out=lo]", box).textContent = lo; $("[data-out=hi]", box).textContent = hi;
  for (const i of $$(".range2-hist i", box)) i.classList.toggle("in", +i.dataset.v >= lo && +i.dataset.v <= hi);
}

function topicsHtml(c, s) {                                // the units with three-state boxes; open one for its topics
  const unitState = ts => { const n = ts.filter(t => s.has(t)).length; return n === 0 ? "none" : n === ts.length ? "all" : "some"; };
  return `<div class="b-tree">${TOPICS_BY_UNIT.map(([u, ts]) => {
    const st = unitState(ts), open = B.units.has(u) || st === "some", n = ENTRIES.filter(e => e.unit === u && passes(e, "topic")).length;
    return `<div class="b-unit" data-unit="${u}"><div class="b-unit-row">
        <button class="b-box" data-act="b-unit" data-v="${u}" role="checkbox" aria-checked="${st === "all" ? "true" : st === "some" ? "mixed" : "false"}"><span class="box">${icon(st === "some" ? "minus" : "check")}</span><i class="dot"></i><span class="b-unit-name">${esc(T.units[u])}</span><span class="count">${n}</span></button>
        <button class="iconbtn b-unit-open" data-act="b-unit-open" data-v="${u}" aria-expanded="${open}" aria-label="${open ? "Hide" : "Show"} its topics">${icon(open ? "up" : "down")}</button></div>
      ${open ? `<div class="b-topics">${ts.map(t => `<label class="check"><input type="checkbox" data-topic="${t}" ${s.has(t) ? "checked" : ""}><span class="box">${icon("check")}</span><span class="check-label">${esc(topicName(t))}</span><span class="count">${c[t] || 0}</span></label>`).join("")}</div>` : ""}</div>`;
  }).join("")}</div>`;
}
function relsHtml(c, s) {                                  // the relationships sheet's relationships, by unit, with a box to find one
  const q = B.relQ.trim().toLowerCase();
  const units = Object.entries(T.formulas).map(([u, fs]) => [u, fs.filter(f => !q || f.toLowerCase().includes(q))]).filter(([, fs]) => fs.length);
  return `<label class="field search b-rel-find">${icon("search")}<span class="sr">Find a relationship</span><input id="b-rel-q" type="search" placeholder="Find a relationship" value="${esc(B.relQ)}" autocomplete="off"></label>
    ${units.map(([u, fs]) => `<div class="b-subchips"><span class="fgroup-title">${esc(u)}</span><div class="chips">${fs.map(f =>
      `<button class="chip b-rel${!c[f] && !s.has(f) ? " zero" : ""}" data-act="b-chip" data-f="rel" data-v="${esc(f)}" aria-pressed="${s.has(f)}">${esc(f)}<span class="count">${c[f] || 0}</span></button>`).join("")}</div></div>`).join("")
      || `<p class="hint">No relationship matches.</p>`}`;
}
const filterSection = f => `<section class="fgroup b-f" data-f="${f.id}"><h3 class="fgroup-title b-ftitle">${esc(f.name)}${sampleTag(f)}${isOn(f) ? `<button class="b-reset" data-act="b-reset" data-f="${f.id}">Clear</button>` : ""}</h3><div class="b-fbody">${controlHtml(f)}</div></section>`;
const chipLabel = (f, v) => f.ctl === "topics" ? shortTopic(v) : f.ctl === "rels" ? v : f.opts.find(o => o[0] === v)?.[1] || v;
function chipsOf(list) {                                   // the choices in use, each a chip that removes it
  const out = [];
  for (const f of list) {
    const s = B.sel[f.id];
    if (f.ctl === "range") out.push([f.id, "", `${f.name}: ${s.lo}–${s.hi}`]);
    else for (const v of s) out.push([f.id, v, f.main ? chipLabel(f, v) : `${f.name}: ${chipLabel(f, v)}`]);
  }
  return out.map(([f, v, l]) => `<button class="chip removable" data-act="b-remove" data-f="${f}" data-v="${esc(v)}" aria-label="Remove ${esc(l)}">${esc(l)}${icon("x")}</button>`).join("");
}

// ---------- the sidebar, and the All filters window ----------
const moreBtn = (cls = "") => { const n = FILTERS.filter(f => !f.main && isOn(f)).length;
  return `<button class="btn ${cls}" data-act="b-more" aria-haspopup="dialog">${icon("sliders")}<span class="lbl">All filters</span>${n ? `<b class="badge">${n}</b>` : ""}</button>`; };
function sidebarHtml() {
  const n = activeFilters().length, where = state.lab.morebtn, others = FILTERS.filter(f => !f.main && isOn(f));
  return `<aside class="panel filters${B.drawer ? " open" : ""}" aria-label="Filters">
    <div class="panel-head"><h2 class="panel-title">Filters${n ? ` <b class="badge">${n}</b>` : ""}</h2>${where === "head" ? moreBtn("sm b-more-head") : ""}
      ${btn("Clear all", "", { kind: "ghost", sm: true, attrs: `data-act="b-clear" ${activeCount() ? "" : "disabled"}` })}${iconbtn("x", "Close filters", 'data-act="b-drawer-close"', "narrow-only")}</div>
    <div class="panel-body">${FILTERS.filter(f => f.main).map(filterSection).join("")}
      ${others.length ? `<section class="fgroup b-f"><h3 class="fgroup-title b-ftitle">Other filters in use</h3><div class="chips">${chipsOf(others)}</div></section>` : ""}
      ${where === "inline" ? moreBtn("block") : ""}</div>
    <div class="b-foot">${where === "foot" ? moreBtn("block") : ""}<button class="btn primary block narrow-only" data-act="b-drawer-close"><span class="lbl">Show ${plural(results().length, "question")}</span></button></div>
  </aside>`;
}
function moreHtml() {                                      // every filter, by group (the All filters window option: columns, tabs, one list)
  const how = state.lab.morelayout, groups = Object.keys(GROUP_NAMES).map(g => [g, FILTERS.filter(f => f.group === g)]);
  const onIn = fs => fs.filter(isOn).length;
  const body = how === "tabs"
    ? `<div class="b-mw-tabs"><nav class="b-mw-nav pop-list" aria-label="Groups">${groups.map(([g, fs]) => `<button class="pop-item" data-act="b-more-tab" data-v="${g}" aria-current="${B.moreTab === g}"><span class="pi-main"><b>${GROUP_NAMES[g]}</b><small>${plural(fs.length, "filter")}</small></span>${onIn(fs) ? `<b class="badge">${onIn(fs)}</b>` : ""}</button>`).join("")}</nav>
        <div class="b-mw-pane">${groups.find(([g]) => g === B.moreTab)[1].map(filterSection).join("")}</div></div>`
    : `<div class="b-mw-${how}">${groups.map(([g, fs]) => `<section class="b-group"><h2 class="b-group-title">${GROUP_NAMES[g]}</h2>${fs.map(filterSection).join("")}</section>`).join("")}</div>`;
  return `<div class="b-mw-head"><h2 class="dialog-title">All filters</h2>${btn("Clear all", "", { kind: "ghost", sm: true, attrs: `data-act="b-clear" ${activeCount() ? "" : "disabled"}` })}${iconbtn("x", "Close", 'data-act="b-more-close"')}</div>
    <div class="b-mw-body">${body}</div>
    <div class="b-mw-foot"><div class="chips">${chipsOf(activeFilters())}</div><button class="btn primary" data-act="b-more-close"><span class="lbl">Show ${plural(results().length, "question")}</span></button></div>`;
}
function renderMore() {                                    // (kept open across updates: its scroll and focused field kept)
  let w = $(".b-mw");
  if (!B.more || state.page !== "browse") { w?.remove(); return; }
  if (!w) { w = html(`<div class="scrim-layer b-mw" data-act="b-more-scrim"><div class="dialog b-mw-box b-mw-${state.lab.morelayout}-box" role="dialog" aria-modal="true" aria-label="All filters"></div></div>`).firstChild; $("#app").appendChild(w); }
  const box = $(".b-mw-box", w), scrolls = $$(".b-mw-body, .b-mw-pane", box).map(el => el.scrollTop);
  const focus = document.activeElement?.id, caret = document.activeElement?.selectionStart;
  box.className = `dialog b-mw-box b-mw-${state.lab.morelayout}-box`;
  box.innerHTML = moreHtml();
  $$(".b-mw-body, .b-mw-pane", box).forEach((el, k) => { el.scrollTop = scrolls[k] || 0; });
  if (focus && $(`#${focus}`, box)) { const f = $(`#${focus}`, box); f.focus(); try { f.setSelectionRange(caret, caret); } catch {} }
}

// ---------- the results ----------
const searchField = () => `<label class="field search b-search">${icon("search")}<span class="sr">Search questions</span><input id="b-q" class="b-q" type="search" placeholder="Search ${DATA.total} questions: words, topics, relationships" value="${esc(B.q)}" autocomplete="off"></label>`;
const appliedHtml = () => activeCount() ? `<div class="active-filters">${B.q.trim() ? `<button class="chip removable" data-act="b-remove" data-f="q" data-v="" aria-label="Remove the search">“${esc(B.q.trim())}”${icon("x")}</button>` : ""}${chipsOf(activeFilters())}
  ${btn("Clear all", "", { kind: "ghost", sm: true, attrs: 'data-act="b-clear"' })}</div>` : "";
const thumbBox = (e, cls = "") => `<button class="card-thumb ${cls}" data-act="b-open" data-id="${e.id}" aria-label="Open ${esc(shortLabel(e))}"><div class="thumb-box" data-thumb="${e.id}" data-whole="1"></div></button>`;
const pickBox = e => B.selecting ? `<label class="check b-pick"><input type="checkbox" data-pick="${e.id}" ${B.picked.has(e.id) ? "checked" : ""}><span class="box">${icon("check")}</span><span class="sr">Select ${esc(shortLabel(e))}</span></label>` : "";
const starBtn = e => iconbtn(B.starred.has(e.id) ? "starfill" : "star", B.starred.has(e.id) ? "Unstar" : "Star", `data-act="b-star" data-id="${e.id}" aria-pressed="${B.starred.has(e.id)}"`, "b-star");
const actions = e => `${btn("Practise", "practice", { kind: "ghost", sm: true, attrs: `data-act="practise-one" data-id="${e.id}"` })}${starBtn(e)}${addBtn(e.id, { sm: true })}`;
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
const itemClass = e => `b-item${B.picked.has(e.id) ? " picked" : ""}${B.preview === e.id ? " current" : ""}`;

function browseCard(e) {                                   // a result as a card (also the kit's card)
  return `<article class="card ${itemClass(e)}" data-unit="${e.unit}" data-id="${e.id}">
    ${pickBox(e)}${thumbBox(e)}
    <div class="card-body">
      <div class="card-ref"><a href="#" data-act="b-open" data-id="${e.id}">${esc(shortLabel(e))}</a><span>${e.type === "mcq" ? "Multiple choice" : "Written"}</span><span class="card-marks">${plural(e.marks, "mark")}</span></div>
      <p class="card-summary">${esc(e.summary_clean)}</p>${snippet(e)}
      <div class="card-tags">${metaTags(e)}${diff(e.difficulty)}</div>
    </div>
    <div class="card-foot">${actions(e)}</div>
  </article>`;
}
const rowHtml = e => `<article class="b-row ${itemClass(e)}" data-unit="${e.unit}" data-id="${e.id}">
    ${pickBox(e)}${thumbBox(e, "b-row-thumb")}
    <div class="b-row-main"><div class="card-ref"><a href="#" data-act="b-open" data-id="${e.id}">${esc(shortLabel(e))}</a><span>${e.type === "mcq" ? "Multiple choice" : `Written · ${plural(leaves(e), "part")}`}</span>
        <span>${plural(e.marks, "mark")}</span>${diff(e.difficulty)}</div>
      <p class="card-summary">${esc(e.summary_clean)}</p>${snippet(e)}${e.type === "written" && partMarks(e) ? `<p class="b-parts">${partMarks(e)}</p>` : ""}
      <div class="card-tags">${metaTags(e)}<span class="tag">${esc(KIND_NAMES[e.kind])}</span></div></div>
    <div class="b-row-actions">${actions(e)}</div></article>`;
const tableHtml = items => `<div class="b-table-wrap"><table class="dtable b-table"><thead><tr>${B.selecting ? `<th class="b-tc"><span class="sr">Select</span></th>` : ""}<th>Question</th><th>Description</th><th class="b-hide-s">Topic</th><th class="b-hide-s">Type</th><th class="num">Marks</th><th class="b-hide-s">Difficulty</th><th><span class="sr">Actions</span></th></tr></thead>
  <tbody>${items.map(e => `<tr class="${itemClass(e)}" data-id="${e.id}">${B.selecting ? `<td class="b-tc">${pickBox(e)}</td>` : ""}<td class="b-tref"><a href="#" data-act="b-open" data-id="${e.id}">${esc(shortLabel(e))}</a></td>
    <td class="b-tsum" data-act="b-open" data-id="${e.id}">${esc(e.summary_clean)}</td><td class="b-hide-s">${unitTag(e.unit)} ${esc(shortTopic(e.topics[0]))}</td>
    <td class="b-hide-s">${e.type === "mcq" ? "MC" : "Written"}</td><td class="num">${e.marks}</td><td class="b-hide-s">${diff(e.difficulty)}</td><td class="b-tact">${addBtn(e.id, { sm: true })}</td></tr>`).join("")}</tbody></table></div>`;
function previewItemHtml(e) {                              // a large, readable preview of the question itself
  const full = B.full.has(e.id);
  return `<article class="b-big ${itemClass(e)}" data-unit="${e.unit}" data-id="${e.id}">
    <div class="b-big-head">${pickBox(e)}<div class="b-big-text"><div class="card-ref"><a href="#" data-act="b-open" data-id="${e.id}">${esc(shortLabel(e))}</a><span>${e.type === "mcq" ? "Multiple choice" : "Written"}</span><span>${plural(e.marks, "mark")}</span>${diff(e.difficulty)}</div>
      <p class="card-summary">${esc(e.summary_clean)}</p><div class="card-tags">${metaTags(e)}</div></div><div class="b-big-actions">${actions(e)}</div></div>
    <div class="b-big-paper${full ? " full" : ""}"><div class="desk b-desk" data-q="${e.id}"></div>
      <button class="btn sm b-big-more" data-act="b-full" data-id="${e.id}">${icon(full ? "up" : "down")}<span class="lbl">${full ? "Show less" : "Show the whole question"}</span></button></div></article>`;
}
function listHtml(items) {
  if (B.view === "table") return tableHtml(items);
  if (B.view === "cards") return `<div class="cards">${items.map(browseCard).join("")}</div>`;
  if (B.view === "previews") return `<div class="b-bigs">${items.map(previewItemHtml).join("")}</div>`;
  return `<div class="b-list">${items.map(rowHtml).join("")}</div>`;
}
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
  if (words().length && activeFilters().length) {                // (matches the filters hide)
    const all = ENTRIES.filter(e => words().every(w => HAY[e.id].includes(w))).length - n;
    if (all > 0) out += ` · <button class="btn-text" data-act="b-search-all">${all} more outside your filters: search all</button>`;
  }
  return out;
}
function headHtml(n) {                                     // the search box; the count, Filters (narrow), sorting, the layout switch, Select
  const sortOpts = [["new", "Newest first"], ["old", "Oldest first"], ["marks", "Most marks"], ["fewest", "Fewest marks"], ["easy", "Easiest first"], ["hard", "Hardest first"], ["topic", "By topic"], ["shuffle", "Shuffled"], ...(B.q.trim() ? [["match", "Best match"]] : [])];
  return `<div class="b-searchrow">${searchField()}</div>
    <div class="b-bar"><p class="b-count" id="b-count">${countText(n)}</p>
      <div class="b-tools">
        <button class="btn b-filters-btn narrow-only" data-act="b-drawer">${icon("sliders")}<span class="lbl">Filters</span>${activeFilters().length ? `<b class="badge">${activeFilters().length}</b>` : ""}</button>
        ${state.lab.morebtn === "results" ? moreBtn("desk-wide") : ""}
        <label class="field select"><span class="sr">Sort</span><select id="b-sort">${sortOpts.map(([v, l]) => `<option value="${v}" ${B.sort === v ? "selected" : ""}>${l}</option>`).join("")}</select>${icon("down", "caret")}</label>
        ${tabs([["list", "List", "list"], ["cards", "Cards", "grid"], ["table", "Table", "table"], ["previews", "Large previews", "eye"]], B.view, "b-view", "choice icons-only")}
        ${btn(B.selecting ? "Done" : "Select", B.selecting ? "check" : "select", { attrs: `data-act="b-selecting" aria-pressed="${B.selecting}"` })}
      </div></div>`;
}
function bulkHtml(items) {                                 // the selection's bar
  if (!B.selecting) return "";
  const n = B.picked.size;
  return `<div class="b-bulk${n ? " has" : ""}" role="region" aria-label="Selection"><span><b>${n}</b> selected${n ? ` · ${marksOf([...B.picked])} marks` : ""}</span>
    ${btn("Select this page", "", { kind: "ghost", sm: true, attrs: `data-act="b-all" data-ids="${items.map(e => e.id).join(" ")}"` })}
    ${n ? btn("Clear", "", { kind: "ghost", sm: true, attrs: 'data-act="b-none"' }) : ""}<span class="grow"></span>
    ${btn("Practise these", "practice", { sm: true, attrs: `data-act="b-bulk-practise" ${n ? "" : "disabled"}` })}${btn(`Add ${n || ""} to the paper`, "plus", { kind: "primary", sm: true, attrs: `data-act="b-bulk-add" ${n ? "" : "disabled"}` })}</div>`;
}
function modalHtml() {                                     // a question opened over the results, with previous and next
  const e = BY_ID[B.preview], items = results(), i = items.findIndex(x => x.id === e.id);
  return `<div class="b-pv-head"><div class="b-pv-title"><span class="dim">${esc(longLabel(e))}</span><b>${esc(e.summary_clean)}</b></div>
      ${iconbtn("left", "Previous", `data-act="b-step" data-d="-1" ${i > 0 ? "" : "disabled"}`)}${iconbtn("right", "Next", `data-act="b-step" data-d="1" ${i >= 0 && i < items.length - 1 ? "" : "disabled"}`)}${iconbtn("x", "Close", 'data-act="b-close"')}</div>
    <div class="b-pv-tags">${metaTags(e)}<span class="tag">${esc(KIND_NAMES[e.kind])}</span><span class="tag">${plural(e.marks, "mark")}</span>${diff(e.difficulty)}</div>
    <div class="b-pv-bar">${tabs([["question", "Question"], ["scheme", e.type === "mcq" ? "Answer" : "Marking scheme"]], B.previewTab, "b-tab")}</div>
    <div class="desk b-desk" data-${B.previewTab === "scheme" ? "scheme" : "q"}="${e.id}"></div>
    <div class="b-pv-actions">${addBtn(e.id, { kind: "primary" })}${btn("Practise", "practice", { attrs: `data-act="practise-one" data-id="${e.id}"` })}${btn("Open the page", "right", { kind: "ghost", attrs: `data-go="question" data-arg="${e.id}"` })}</div>`;
}
function renderModal() {
  let m = $(".b-modal");
  if (!B.preview || state.page !== "browse") { m?.remove(); return; }
  if (!m) { m = html(`<div class="scrim-layer b-modal" data-act="b-close-scrim"><div class="dialog b-modal-box" role="dialog" aria-modal="true" aria-label="The question"></div></div>`).firstChild; $("#app").appendChild(m); }
  const box = $(".b-modal-box", m);
  box.innerHTML = modalHtml();
  fillDesks(box);
}

// ---------- the page ----------
function renderBrowse(main) {
  main.innerHTML = `${pagehead("Browse questions", `${DATA.total} questions from SQA Higher Physics past papers, 2007–2026`)}
    <div class="browse" id="b-root"><div id="b-filters" class="b-filters-slot">${sidebarHtml()}</div>
      <div class="scrim b-scrim" data-act="b-drawer-close"></div><section class="results" id="b-results"></section></div>`;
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
  if (head || !$("#b-count", res)) res.innerHTML = `<div id="b-head">${headHtml(items.length)}</div><div id="b-applied"></div><div id="b-list"></div><div id="b-pager"></div><div id="b-bulkslot"></div>`;
  else $("#b-count").innerHTML = countText(items.length);
  $("#b-applied").innerHTML = appliedHtml();
  $("#b-list").innerHTML = items.length ? listHtml(shown) : `<div class="empty"><span class="empty-icon">${icon("search")}</span><h2>No questions match</h2>
      <p>Remove a filter, or search for fewer words.</p>${btn("Clear all filters", "", { attrs: 'data-act="b-clear"' })}</div>`;
  $("#b-pager").innerHTML = pagerHtml(items.length);
  $("#b-bulkslot").innerHTML = bulkHtml(shown);
  observeThumbs(res);
  fillDesks(res);
  renderModal();
}
function updateFilters() {                                  // the sidebar again, keeping its scroll and the focused field
  const slot = $("#b-filters");
  if (!slot) return;
  const y = $(".panel-body", slot)?.scrollTop || 0, own = slot.querySelector(".filters")?.scrollTop || 0;
  const focus = document.activeElement?.id, caret = document.activeElement?.selectionStart;
  slot.innerHTML = sidebarHtml();
  $(".panel-body", slot).scrollTop = y; slot.querySelector(".filters").scrollTop = own;
  if (focus && $(`#${focus}`, slot)) { const f = $(`#${focus}`, slot); f.focus(); try { f.setSelectionRange(caret, caret); } catch {} }
}
function update() { B.pageNo = 0; updateFilters(); updateResults(); renderMore(); }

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

// ---------- actions ----------
function setRange(id, lo, hi) { const s = selOf(id); s.lo = Math.min(lo, hi); s.hi = Math.max(lo, hi); update(); }
function toggleTopics(ts, on) { const s = selOf("topic"); for (const t of ts) on ? s.add(t) : s.delete(t); update(); }
function setDrawer(open) { B.drawer = open; document.body.classList.toggle("sheet-open", open); $("#b-filters .filters")?.classList.toggle("open", open); }
function leaveOverlays() { B.preview = null; B.more = false; renderModal(); renderMore(); }
document.addEventListener("click", ev => {
  if (state.page !== "browse") return;
  if (ev.target.closest("[data-go]")) { if (ev.target.closest("[data-go='question']")) B.scrollY = window.scrollY; return leaveOverlays(); }
  const t = ev.target.closest("[data-act]");
  if (!t || t.disabled) return;
  const d = t.dataset;
  switch (d.act) {
    case "b-chip": { const s = selOf(d.f); s.has(d.v) ? s.delete(d.v) : s.add(d.v); return update(); }
    case "b-seg": { const s = selOf(d.f); s.clear(); if (d.v) s.add(d.v); return update(); }
    case "b-years": return setRange("year", +d.v, FILTER.year.hi);
    case "b-unit": { const ts = TOPICS_BY_UNIT.find(x => x[0] === d.v)[1]; return toggleTopics(ts, !ts.every(x => selOf("topic").has(x))); }
    case "b-unit-open": B.units.has(d.v) ? B.units.delete(d.v) : B.units.add(d.v); updateFilters(); return renderMore();
    case "b-reset": delete B.sel[d.f]; return update();
    case "b-remove": if (d.f === "q") { B.q = ""; const i = $("#b-q"); if (i) i.value = ""; } else if (FILTER[d.f].ctl === "range") delete B.sel[d.f]; else selOf(d.f).delete(d.v);
      return update();
    case "b-clear": { B.sel = {}; B.q = ""; const i = $("#b-q"); if (i) i.value = ""; return update(); }
    case "b-search-all": B.sel = {}; return update();
    case "b-drawer": return setDrawer(true);
    case "b-drawer-close": return setDrawer(false);
    case "b-more": B.more = true; return renderMore();
    case "b-more-close": B.more = false; return renderMore();
    case "b-more-scrim": if (ev.target === t) { B.more = false; renderMore(); } return;
    case "b-more-tab": B.moreTab = d.v; return renderMore();
    case "b-view": B.view = d.v; for (const b of t.parentElement.children) b.setAttribute("aria-selected", String(b === t)); return updateResults();
    case "b-selecting": B.selecting = !B.selecting; if (!B.selecting) B.picked.clear(); return updateResults(true);
    case "b-all": for (const id of d.ids.split(" ")) B.picked.add(id); return updateResults();
    case "b-none": B.picked.clear(); return updateResults();
    case "b-bulk-add": {
      const add = [...B.picked].filter(id => !state.basket.includes(id));
      state.basket.push(...add); B.picked.clear(); setActiveNav();
      for (const b of $$(".paper-count")) { b.classList.remove("pulse"); void b.offsetWidth; b.classList.add("pulse"); }
      toast(`Added ${plural(add.length, "question")} to the paper`);
      return updateResults();
    }
    case "b-bulk-practise": { const ids = [...B.picked]; Object.assign(state.practice, { set: ids, i: 0, chosen: {}, checked: {}, revealed: {}, marks: {} }); B.picked.clear(); B.selecting = false; return go("practice"); }
    case "b-open": ev.preventDefault(); B.preview = d.id; B.previewTab = "question"; return updateResults();
    case "b-close": B.preview = null; return updateResults();
    case "b-close-scrim": if (ev.target === t) { B.preview = null; updateResults(); } return;
    case "b-step": {
      const items = results(), i = items.findIndex(x => x.id === B.preview), next = items[i + +d.d];
      if (next) { B.preview = next.id; B.previewTab = "question"; renderModal(); }
      return;
    }
    case "b-tab": B.previewTab = d.v; return renderModal();
    case "b-full": B.full.has(d.id) ? B.full.delete(d.id) : B.full.add(d.id); return updateResults();
    case "b-star": B.starred.has(d.id) ? B.starred.delete(d.id) : B.starred.add(d.id); return isOn(FILTER.starred) ? update() : updateResults();
    case "b-page": B.pageNo = +d.v; updateResults(); return $("#b-results")?.scrollIntoView({ block: "start" });
  }
});
document.addEventListener("input", ev => {
  if (state.page !== "browse") return;
  const t = ev.target;
  if (t.id === "b-q") { B.q = t.value; B.pageNo = 0; updateFilters(); updateResults(); renderMore(); return; }
  if (t.id === "b-rel-q") { B.relQ = t.value; updateFilters(); renderMore(); }
});
document.addEventListener("change", ev => {
  if (state.page !== "browse") return;
  const t = ev.target;
  if (t.dataset.topic) toggleTopics([t.dataset.topic], t.checked);
  if (t.dataset.chipF) { const s = selOf(t.dataset.chipF); t.checked ? s.add(t.value) : s.delete(t.value); update(); }
  if (t.dataset.pick) { t.checked ? B.picked.add(t.dataset.pick) : B.picked.delete(t.dataset.pick); updateResults(); }
  if (t.id === "b-sort") { B.sort = t.value; if (B.sort === "shuffle") B.seed++; B.pageNo = 0; updateResults(); }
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
});
document.addEventListener("keydown", ev => {
  const t = ev.target.closest?.(".range2-thumb");
  if (t) {                                                 // (a handle with the keyboard)
    const f = FILTER[t.closest(".range2").dataset.range], s = selOf(f.id), end = t.dataset.end;
    const step = { ArrowLeft: -1, ArrowDown: -1, ArrowRight: 1, ArrowUp: 1, PageDown: -5, PageUp: 5 }[ev.key];
    let v = ev.key === "Home" ? f.lo : ev.key === "End" ? f.hi : step ? s[end] + step : null;
    if (v == null) return;
    ev.preventDefault();
    v = Math.max(f.lo, Math.min(f.hi, v));
    setRange(f.id, end === "lo" ? Math.min(v, s.hi) : s.lo, end === "hi" ? Math.max(v, s.lo) : s.hi);
    $(`.range2[data-range=${f.id}] .range2-thumb[data-end=${end}]`)?.focus();
    return;
  }
  if (state.page !== "browse" || ev.key !== "Escape") return;
  if (B.preview) { B.preview = null; updateResults(); }
  else if (B.more) { B.more = false; renderMore(); }
  else if (B.drawer) setDrawer(false);
});
addEventListener("hashchange", () => {                     // (leaving Browse by any way: its windows close)
  if (!["", "#browse"].includes(location.hash)) { B.preview = null; B.more = false; $(".b-modal")?.remove(); $(".b-mw")?.remove(); setDrawer(false); }
});
