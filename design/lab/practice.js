// The Practice page (design round 4): doing questions on screen. Decided by the user (2026-10-14): a short setup (a
// few filters and More filters on Browse, or the questions Browse, the paper or a shared link sent here); two modes:
// one at a time (each question with the parts that match the filters, its marking scheme once the whole question is
// done; a multiple-choice answer marked as it is clicked) and as a paper (an optional timer from the marks, marked at
// the end against marking instructions set out as the papers' are, each part with a way to see its question;
// multiple choice answered on screen or ticked when marking). A mark is optional: a number out of the question's
// marks; with marks, the results show where marks were lost and offer similar questions. The data and relationships
// sheets beside the questions; a set shared as a link; each try goes into the practice record (app.js), which Browse
// filters by. What is still open is in options.json.

// ---------- the setup ----------
const PR = {
  src: null,                                               // questions sent here: {from, ids, name, match}; null: the filters below
  f: { topics: new Set(), type: "", which: "any", spec: true }, units: new Set(),
  count: 10, order: "shuffle", mode: "one", timer: "off", seed: 1,
  run: null,                                               // the set being done (startRun)
  sheet: null, sheetTab: "data", showQ: null,              // the sheets panel; a part's question shown while marking
};
const PR_WHICH = [["any", "Any"], ["new", "Not tried"], ["lost", "Lost marks last time"], ["starred", "Starred"]];
const PR_PACE = { mcq: 45 * 60 / 25, written: 135 * 60 / 130 };   // s a mark, as in the exam: 45 min for Paper 1's 25, 2 h 15 for Paper 2's 130
const PR_TIMERS = [["off", "No timer"], ["exam", "Exam pace"], ["extra", "Extra time (+25%)"]];
const PR_SHEETS = { data: ["Data sheet", ["data/res/datasheet-1.png"]], rels: ["Relationships", ["data/res/relationships-1.png", "data/res/relationships-2.png", "data/res/relationships-3.png"]] };

const allTopics = e => (e._topics ||= new Set([...e.topics, ...e.parts.map(p => p.topic).filter(Boolean)]));
const prShuffled = (list, seed) => [...list].sort((a, b) => hashOf(`${seed}|${a.id}`) - hashOf(`${seed}|${b.id}`));
const byPaper = (a, b) => year(b) - year(a) || a.source.paper.localeCompare(b.source.paper) || (a.source.section || "").localeCompare(b.source.section || "") || a.source.q - b.source.q;

function prPool(skip = null) {                             // what the setup's filters give (skip: one left out, for its counts)
  const f = PR.f;
  return ENTRIES.filter(e => (skip === "topics" || !f.topics.size || [...allTopics(e)].some(t => f.topics.has(t)))
    && (skip === "type" || !f.type || e.type === f.type)
    && (skip === "which" || f.which === "any" || (f.which === "starred" ? B.starred.has(e.id) : recState(e.id) === f.which))
    && (!f.spec || e.in_spec !== "no"));
}
function prChosen() {                                      // the setup's questions in order, as many as asked for
  let list = PR.src ? PR.src.ids.map(id => BY_ID[id]).filter(Boolean) : prPool();
  if (PR.order === "shuffle") list = prShuffled(list, PR.seed);
  else if (!PR.src) list = [...list].sort(byPaper);
  if (PR.count) list = list.slice(0, PR.count);
  if (PR.mode === "paper") list = [...list.filter(e => e.type === "mcq"), ...list.filter(e => e.type === "written")];   // (Section 1, then 2)
  return list;
}
// what the parts shown must match ({topics, kinds, rels}: lists, each optional), from the setup or what sent the questions
const prMatch = () => PR.src ? PR.src.match || null : PR.f.topics.size ? { topics: [...PR.f.topics] } : null;
const shownMarks = (e, match) => { const ps = shownParts(e, match); return ps ? e.parts.filter(p => p.marks != null && ps.includes(p.label)).reduce((s, p) => s + p.marks, 0) : e.marks; };
function matchText(m) {
  const bits = [m.topics?.length && m.topics.map(shortTopic).join(", "), m.kinds?.length && m.kinds.map(k => KIND_NAMES[k].toLowerCase()).join(", "),
                m.rels?.length && `using ${m.rels.map(relText).join(", ")}`].filter(Boolean);
  return bits.join("; ");
}

// The parts a question shows: those matching the filters (their topic, kind and relationships), with the parts they
// build on and their lead-ins (null: all of it). A question matched by its overall classification alone shows whole.
function shownParts(e, match) {
  const { topics, kinds, rels } = match || {};
  if (!topics?.length && !kinds?.length && !rels?.length) return null;
  const leaves = e.parts.filter(p => p.marks != null), byLabel = Object.fromEntries(e.parts.map(p => [p.label, p]));
  const fits = p => (!topics?.length || topics.includes(p.topic)) && (!kinds?.length || kinds.includes(p.kind)) && (!rels?.length || p.formulas.some(f => rels.includes(f)));
  const keep = new Set(leaves.filter(fits).map(p => p.label));
  if (!keep.size || keep.size === leaves.length) return null;
  for (let grew = true; grew;) {
    grew = false;
    for (const l of [...keep]) for (const d of byLabel[l]?.depends_on || []) if (byLabel[d] && !keep.has(d)) { keep.add(d); grew = true; }
  }
  for (const l of [...keep]) for (let up = byLabel[l]?.parent; up; up = byLabel[up]?.parent) keep.add(up);
  return leaves.every(p => keep.has(p.label)) ? null : [...keep];
}

// ---------- a set being done ----------
const itemParts = it => PR.run.whole[it.id] ? null : it.parts;
const itemLeaves = it => { const ps = itemParts(it); return BY_ID[it.id].parts.filter(p => p.marks != null && (!ps || ps.includes(p.label))); };
const itemMarks = it => itemParts(it) ? itemLeaves(it).reduce((s, p) => s + p.marks, 0) : BY_ID[it.id].marks;
const runMarks = () => PR.run.items.reduce((s, it) => s + itemMarks(it), 0);
function mainTopic(it) {                                   // the topic carrying most of what is shown
  const by = {};
  for (const p of itemLeaves(it)) if (p.topic) by[p.topic] = (by[p.topic] || 0) + p.marks;
  return Object.entries(by).sort((a, b) => b[1] - a[1])[0]?.[0] || BY_ID[it.id].topics[0];
}

function startRun(list, { match = null, mode = PR.mode, timer = PR.timer, name = "Your set" } = {}) {
  const items = list.filter(e => BY_ID[e.id]).map(e => ({ id: e.id, parts: shownParts(e, match) }));
  if (!items.length) return toast("No questions to practise");
  PR.run = { items, match, mode, timer: mode === "paper" ? timer : "off", name, i: 0,
             chosen: {}, done: {}, got: {}, mcOk: {}, whole: {}, flagged: new Set(), start: Date.now(), paused: 0, pausedAt: null, finished: false, used: 0 };
  const R = PR.run;
  R.limit = R.timer === "off" ? 0 : Math.round(items.reduce((s, it) => s + itemMarks(it) * PR_PACE[BY_ID[it.id].type], 0) * (R.timer === "extra" ? 1.25 : 1));
  PR.showQ = null;
  go("practice", "do");
}
function practiseFrom(src) {                               // questions sent from Browse, the paper or results: to the setup
  PR.src = src;
  PR.count = src.ids.length <= 20 ? 0 : 20;
  PR.order = src.from === "paper" || src.from === "link" ? "listed" : "shuffle";
  go("practice");
}
const practiseOne = id => startRun([BY_ID[id]], { mode: "one", name: shortLabel(BY_ID[id]) });
function prScore(it) {                                     // a question's mark, or undefined (not marked)
  const R = PR.run, e = BY_ID[it.id];
  if (e.type === "mcq") {
    if (R.chosen[it.id]) return R.chosen[it.id] === e.answer ? 1 : 0;
    if (R.mode === "paper" && R.items.some(x => R.mcOk[x.id])) return R.mcOk[it.id] ? 1 : 0;   // (ticked when marking: unticked ones are wrong)
    return undefined;
  }
  return R.got[it.id];
}

// the time: limit and elapsed in seconds
const elapsed = () => { const R = PR.run; return Math.floor((Date.now() - R.start - R.paused - (R.pausedAt ? Date.now() - R.pausedAt : 0)) / 1000); };
const clock = s => { s = Math.abs(s); const h = Math.floor(s / 3600), m = Math.floor(s / 60) % 60, x = s % 60; return `${h ? `${h}:${String(m).padStart(2, "0")}` : m}:${String(x).padStart(2, "0")}`; };
const minutes = s => s >= 3600 ? `${Math.floor(s / 3600)} h ${Math.round(s / 60) % 60 ? `${Math.round(s / 60) % 60} min` : ""}`.trim() : `${Math.max(1, Math.round(s / 60))} min`;
function timerHtml() {
  const R = PR.run, left = R.limit - elapsed();
  return `<span class="pr-time${left < 0 ? " over" : left < 300 ? " low" : ""}">${icon("clock")}<b>${left < 0 ? `Time's up · +${clock(left)}` : `${clock(left)} left`}</b></span>
    ${iconbtn(R.pausedAt ? "play" : "pause", R.pausedAt ? "Carry on" : "Pause", 'data-act="pr-pause"', "pr-pausebtn")}`;
}
let prTick = 0;
function tick() {
  const el = $("#pr-timer");
  if (!el || !PR.run || PR.run.finished) { clearInterval(prTick); prTick = 0; return; }
  el.innerHTML = timerHtml();
}

// ---------- drawing: a question with the parts shown, its scheme, one part's question ----------
function trimmed(q, keep, n) {                             // the question with only the pieces kept (null: all), numbered n
  if (!keep) return { ...q, source: { ...q.source, q: n } };
  return { ...q, source: { ...q.source, q: n }, pieces: Object.fromEntries(Object.entries(q.pieces).filter(([k]) => k === "stem" || keep.has(k))),
           ms: Object.fromEntries(Object.entries(q.ms || {}).filter(([k]) => k === "q" || keep.has(k))) };
}
function partWithLeadIns(q, label) {
  const keep = new Set([label]), byLabel = Object.fromEntries((q.parts || []).map(p => [p.label, p]));
  for (let up = byLabel[label]?.parent; up; up = byLabel[up]?.parent) keep.add(up);
  return keep;
}
// desks drawn as they come near the screen (their paper loaded first): data-draw q (the question), ms (its marking
// scheme), part (one part's question, data-part); data-i: the item
const deskObs = new IntersectionObserver(entries => {
  for (const en of entries) if (en.isIntersecting) { deskObs.unobserve(en.target); drawDesk(en.target); }
}, { rootMargin: "800px" });
const gutterObs = new ResizeObserver(entries => { for (const en of entries) placeGutter(en.target); });
function drawDesks(root) { for (const d of $$(".pr-desk:not(.drawn)", root)) deskObs.observe(d); }
function drawDesk(desk) {
  const it = PR.run.items[+desk.dataset.i], id = it.id, kind = desk.dataset.draw;
  desk.classList.add("drawn");
  need([id]).then(() => {
    if (!desk.isConnected) return;
    const q = Q[id], ps = itemParts(it), n = +desk.dataset.i + 1;
    desk.innerHTML = "";
    if (kind === "q") desk.appendChild(sheet(drawQuestion(trimmed(q, ps && new Set(ps), n))));
    else if (kind === "part") desk.appendChild(sheet(drawQuestion(trimmed(q, desk.dataset.part === "q" ? null : partWithLeadIns(q, desk.dataset.part), n))));
    else { const s = drawScheme(trimmed(q, ps && new Set(ps), n)); if (s) desk.appendChild(sheet(s, { pad: 14, cls: "scheme-sheet" })); }
    fit(desk);
    if (kind === "ms" && desk.nextElementSibling?.classList.contains("pr-gutter")) gutterObs.observe(desk);
  }, () => { desk.innerHTML = `<p class="hint">Could not load this question.</p>`; });
}
function placeGutter(desk) {                               // each part's Question button beside its first row of the scheme
  const gut = desk.nextElementSibling;
  if (!gut || getComputedStyle(gut).position !== "relative") return;
  const top = gut.getBoundingClientRect().top;
  let last = -Infinity;
  for (const b of $$("button", gut)) {
    const row = $(`[data-piece="${b.dataset.part}"]`, desk) || (b.dataset.part === "q" ? $("[data-piece]", desk) : null);
    b.hidden = !row;
    if (!row) continue;
    const y = Math.max(row.getBoundingClientRect().top - top + 2, last + 4);
    b.style.top = `${y}px`;
    last = y + b.offsetHeight;
  }
}

// ---------- the page ----------
function renderPractice(main) {
  const R = PR.run;
  if (state.arg?.startsWith("set-")) { openLink(state.arg.slice(4)); history.replaceState(null, "", "#practice"); state.arg = null; }
  clearInterval(prTick); prTick = 0;
  gutterObs.disconnect();
  if (state.arg === "do" && R && !R.finished) R.mode === "one" ? renderOne(main) : renderPaper(main);
  else if (state.arg === "mark" && R?.mode === "paper") renderMarking(main);
  else if (state.arg === "results" && R) renderResults(main);
  else renderSetup(main);
  renderSheets();
}
const sheetBtns = () => `${btn("Data sheet", "book", { kind: "ghost", attrs: `data-act="pr-sheet" data-v="data" aria-pressed="${PR.sheet === "data"}"` })}${btn("Relationships", "book", { kind: "ghost", attrs: `data-act="pr-sheet" data-v="rels" aria-pressed="${PR.sheet === "rels"}"` })}`;

// ---------- the setup ----------
function renderSetup(main) {
  const list = prChosen(), match = prMatch(), R = PR.run, layout = state.lab.setup;
  const marks = list.reduce((s, e) => s + shownMarks(e, match), 0), pace = list.reduce((s, e) => s + shownMarks(e, match) * PR_PACE[e.type], 0);
  const going = R && !R.finished && R.items.length > 1;
  const cont = going ? `<div class="notice pr-continue">${icon("practice")}<span><b>Carry on with your set:</b> ${R.mode === "one" ? `question ${R.i + 1} of ${R.items.length}` : `${R.name}, as a paper`}</span>
      ${btn("Carry on", "right", { kind: "primary", sm: true, attrs: 'data-go="practice" data-arg="do"' })}</div>` : "";
  const what = PR.src ? srcHtml() : filtersHtml();
  const how = `<section class="panel pr-how"><div class="panel-head"><h2 class="panel-title">How</h2></div><div class="panel-body">
      ${modeHtml()}
      <div class="fgroup"><h3 class="fgroup-title">How many</h3>${tabs([...(PR.src && PR.src.ids.length <= 20 ? [] : [[5, "5"], [10, "10"], [20, "20"]]), [0, `All ${PR.src ? PR.src.ids.length : prPool().length}`]].map(([v, l]) => [String(v), l]), String(PR.count), "pr-count", "choice")}</div>
      <div class="fgroup"><h3 class="fgroup-title">Order</h3>${tabs([["shuffle", "Shuffled"], ["listed", PR.src ? "As sent" : "By paper"]], PR.order, "pr-order", "choice")}</div>
      ${PR.mode === "paper" ? `<div class="fgroup"><h3 class="fgroup-title">Timer</h3>${tabs(PR_TIMERS, PR.timer, "pr-timer", "choice")}
        <p class="hint">${PR.timer === "off" ? "Time yourself if you like: the exam allows 45 minutes for Paper 1's 25 marks and 2 h 15 for Paper 2's 130." : `${minutes(pace * (PR.timer === "extra" ? 1.25 : 1))} for these ${marks} marks, at the exam's pace${PR.timer === "extra" ? " with a quarter more" : ""}.`}</p></div>` : ""}
    </div></section>`;
  const start = `<div class="pr-start">
      <p class="pr-sum"><b>${plural(list.length, "question")}</b> · ${plural(marks, "mark")}${list.length ? ` · <span class="dim">about ${minutes(pace)} at exam pace</span>` : ""}</p>
      <div class="pr-start-actions">${btn("Share", "share", { kind: "ghost", attrs: `data-act="pr-share-setup" ${list.length ? "" : "disabled"}` })}
        ${btn(PR.mode === "one" ? "Start" : "Start the paper", "right", { kind: "primary", attrs: `data-act="pr-start" ${list.length ? "" : "disabled"}` })}</div></div>`;
  main.innerHTML = `${pagehead("Practice", PR.src ? esc(PR.src.name) : "Pick what to practise and how, then start")}${cont}
    <div class="pr-setup ${layout === "two" ? "two" : "one"}">
      <div class="pr-setup-main">${what}${layout === "two" ? "" : how}</div>
      ${layout === "two" ? `<div class="pr-setup-side">${how}${start}</div>` : ""}
    </div>${layout === "two" ? "" : start}`;
}
function srcHtml() {                                       // the questions sent here, in place of the filters
  const S = PR.src, ids = S.ids.filter(id => BY_ID[id]), shown = ids.slice(0, 12);
  const back = { browse: btn("Back to Browse", "left", { attrs: 'data-go="browse"' }), paper: btn("Back to your paper", "left", { attrs: 'data-go="build"' }) }[S.from] || "";
  return `<section class="panel pr-src"><div class="panel-head"><h2 class="panel-title">${esc(S.name)}</h2><span class="dim">${plural(ids.length, "question")}</span></div><div class="panel-body">
      <div class="chips">${shown.map(id => `<span class="tag">${esc(shortLabel(BY_ID[id]))}</span>`).join("")}${ids.length > shown.length ? `<span class="dim">and ${ids.length - shown.length} more</span>` : ""}</div>
      ${S.match && matchText(S.match) ? `<p class="hint">Each question shows only its parts that match: ${esc(matchText(S.match))}.</p>` : ""}
      <div class="row">${back}${btn("Choose with filters instead", "sliders", { kind: "ghost", attrs: 'data-act="pr-unsrc"' })}</div></div></section>`;
}
function filtersHtml() {                                   // a few filters; the rest are on Browse
  const f = PR.f, base = prPool("topics"), tcount = {};
  for (const e of base) for (const t of allTopics(e)) tcount[t] = (tcount[t] || 0) + 1;
  const tree = TOPICS_BY_UNIT.filter(([, ts]) => ts.length).map(([u, ts]) => {
    const n = ts.filter(t => f.topics.has(t)).length, st = n === 0 ? "false" : n === ts.length ? "true" : "mixed", open = PR.units.has(u) || st === "mixed";
    const un = base.filter(e => e.unit === u).length;
    return `<div class="b-unit" data-unit="${u}"><div class="b-unit-row">
        <button class="b-box" data-act="pr-unit" data-v="${u}" role="checkbox" aria-checked="${st}"><span class="box">${icon(st === "mixed" ? "minus" : "check")}</span><i class="dot"></i><span class="b-unit-name">${esc(T.units[u])}</span><span class="count">${un}</span></button>
        <button class="iconbtn b-unit-open" data-act="pr-unit-open" data-v="${u}" aria-expanded="${open}" aria-label="${open ? "Hide" : "Show"} its topics">${icon(open ? "up" : "down")}</button></div>
      ${open ? `<div class="b-topics">${ts.map(t => `<label class="check"><input type="checkbox" data-pr-topic="${t}" ${f.topics.has(t) ? "checked" : ""}><span class="box">${icon("check")}</span><span class="check-label">${esc(topicName(t))}</span><span class="count">${tcount[t] || 0}</span></label>`).join("")}</div>` : ""}</div>`;
  }).join("");
  const counted = (key, opts, test) => { const pool = prPool(key); return opts.map(([v, l]) => [v, l, v === opts[0][0] ? pool.length : pool.filter(e => test(e, v)).length]); };
  const chip = (act, cur) => ([v, l, n]) => `<button class="chip" data-act="${act}" data-v="${v}" aria-pressed="${cur === v}">${esc(l)}<span class="count">${n}</span></button>`;
  const types = counted("type", [["", "Any"], ["mcq", "Multiple choice"], ["written", "Written"]], (e, v) => e.type === v);
  const which = counted("which", PR_WHICH, (e, v) => v === "starred" ? B.starred.has(e.id) : recState(e.id) === v);
  return `<section class="panel pr-what"><div class="panel-head"><h2 class="panel-title">What</h2>${btn("More filters on Browse", "right", { kind: "ghost", sm: true, attrs: 'data-act="pr-browse"' })}</div><div class="panel-body">
      <div class="fgroup"><h3 class="fgroup-title b-ftitle">Unit and topic${f.topics.size ? `<button class="b-reset" data-act="pr-topics-clear">Clear</button>` : ""}</h3><div class="b-tree">${tree}</div></div>
      <div class="fgroup"><h3 class="fgroup-title">Question type</h3><div class="chips">${types.map(chip("pr-type", f.type)).join("")}</div></div>
      <div class="fgroup"><h3 class="fgroup-title">Which questions</h3><div class="chips">${which.map(chip("pr-which", f.which)).join("")}</div></div>
      <label class="switch"><input type="checkbox" data-pr-spec ${f.spec ? "checked" : ""}><span class="track"><i></i></span><span>Only questions on the current course</span></label>
    </div></section>`;
}
function modeHtml() {
  const modes = [["one", "One at a time", "Each question, then its marking scheme or answer straight away."],
                 ["paper", "As a paper", "All of them first, like an exam, then mark them against the marking instructions."]];
  if (state.lab.modepick === "toggle") return `<div class="fgroup"><h3 class="fgroup-title">Mode</h3>${tabs(modes.map(([v, l]) => [v, l]), PR.mode, "pr-mode", "choice")}
      <p class="hint">${modes.find(m => m[0] === PR.mode)[2]}</p></div>`;
  return `<div class="fgroup"><h3 class="fgroup-title">Mode</h3><div class="pr-modes" role="radiogroup">${modes.map(([v, l, d]) =>
    `<button class="pr-modecard" role="radio" data-act="pr-mode" data-v="${v}" aria-checked="${PR.mode === v}">${icon(v === "one" ? "practice" : "build")}<b>${l}</b><span>${d}</span></button>`).join("")}</div></div>`;
}

// ---------- one at a time ----------
function renderOne(main) {
  const R = PR.run, it = R.items[R.i], e = BY_ID[it.id], last = R.i === R.items.length - 1, under = state.lab.m1layout === "under";
  main.innerHTML = `${pagehead("Practice", `${esc(R.name)} · question ${R.i + 1} of ${R.items.length}`,
      `${sheetBtns()}${btn("Share", "share", { kind: "ghost", attrs: 'data-act="pr-share"' })}${btn("End", "x", { attrs: 'data-act="pr-end"' })}`)}
    <div id="pr-progress">${progressHtml()}</div>
    <div class="pr-one ${under ? "under" : "beside"}">
      <section class="pr-q"><div class="pr-qhead"><b>${esc(longLabel(e))}</b><span class="dim">${plural(itemMarks(it), "mark")}</span>${partsNote(it)}</div>
        <div class="desk pr-desk" data-draw="q" data-i="${R.i}"></div></section>
      <section class="panel pr-answer" id="pr-answer">${answerHtml()}</section>
    </div>
    <div class="practice-nav">${btn("Previous", "left", { attrs: `data-act="pr-go" data-i="${R.i - 1}" ${R.i ? "" : "disabled"}` })}
      ${last ? btn("Finish", "check", { kind: "primary", attrs: 'data-act="pr-end"' }) : `<button class="btn primary" data-act="pr-go" data-i="${R.i + 1}"><span class="lbl">Next question</span>${icon("right")}</button>`}</div>`;
  drawDesks(main);
}
function partsNote(it) {                                   // which parts are shown, and a way to see them all
  if (!it.parts) return "";
  const R = PR.run, e = BY_ID[it.id], all = e.parts.filter(p => p.marks != null);
  if (R.whole[it.id]) return `<button class="btn-text pr-partsnote" data-act="pr-whole" data-id="${it.id}">Show only the parts that match your filters</button>`;
  return `<span class="pr-partsnote">${itemLeaves(it).length} of ${all.length} parts, the ones that match your filters · <button class="btn-text" data-act="pr-whole" data-id="${it.id}">Show the whole question</button></span>`;
}
function stepState(it, k) {
  const R = PR.run, got = prScore(it);
  if (k === R.i && R.mode === "one") return "current";
  if (got != null) return got >= itemMarks(it) ? "right" : "wrong";
  return R.done[it.id] || (R.mode === "paper" && R.chosen[it.id]) ? "done" : "todo";
}
function progressHtml() {
  const R = PR.run, style = state.lab.m1nav;
  if (style === "none") return "";
  if (style === "bar") {
    const done = R.items.filter(it => R.done[it.id]).length, marked = R.items.filter(it => prScore(it) != null);
    const got = marked.reduce((s, it) => s + prScore(it), 0), of = marked.reduce((s, it) => s + itemMarks(it), 0);
    return `<div class="pr-bar"><div class="pr-bar-track"><i style="width:${done / R.items.length * 100}%"></i></div>
      <span class="dim">${done} of ${R.items.length} done${of ? ` · ${got} / ${of} marks so far` : ""}</span></div>`;
  }
  return `<div class="steps" aria-label="Questions in this set">${R.items.map((it, k) =>
    `<button class="step" data-act="pr-go" data-i="${k}" data-state="${stepState(it, k)}" aria-label="Question ${k + 1}">${k + 1}</button>`).join("")}</div>`;
}
function answerHtml() {
  const R = PR.run, it = R.items[R.i], e = BY_ID[it.id], id = it.id;
  if (e.type === "mcq") {
    const chosen = R.chosen[id];
    return `<div class="panel-head"><h2 class="panel-title">Your answer</h2></div><div class="panel-body">
      <div class="answer-opts" role="radiogroup" aria-label="Options">${"ABCDE".split("").map(k => {
        const st = chosen ? (k === e.answer ? "right" : k === chosen ? "wrong" : "") : "";
        return `<button class="answer-opt" role="radio" data-act="pr-choose" data-v="${k}" aria-checked="${chosen === k}" data-state="${st}" ${chosen ? "disabled" : ""}>${k}</button>`;
      }).join("")}</div>
      ${chosen ? `<div class="result" data-ok="${chosen === e.answer}">${icon(chosen === e.answer ? "check" : "x")}<span><b>${chosen === e.answer ? "Correct: 1 mark." : "Not quite: 0 marks."}</b> The answer is ${e.answer}.</span></div>`
        : `<p class="hint">Pick an answer (or press A–E): it is marked straight away.</p>`}</div>`;
  }
  if (!R.done[id]) return `<div class="panel-head"><h2 class="panel-title">Marking scheme</h2></div><div class="panel-body">
      <p class="hint">Work through the whole question on paper first, then check it against the marking scheme.</p>
      ${btn("I've finished: show the marking scheme", "eye", { kind: "primary", attrs: 'data-act="pr-reveal"' })}</div>`;
  return `<div class="panel-head"><h2 class="panel-title">Marking scheme</h2></div><div class="panel-body">
      <div class="desk pr-desk" data-draw="ms" data-i="${R.i}"></div>${markHtml(R.i)}</div>`;
}
function markHtml(i) {                                     // the optional mark: a number out of the question's marks
  const R = PR.run, it = R.items[i], of = itemMarks(it), got = R.got[it.id], style = state.lab.markin;
  let ctl;
  if (style === "field") ctl = `<label class="field text pr-markfield"><span class="sr">Your mark</span><input type="number" inputmode="numeric" min="0" max="${of}" data-pr-mark="${i}" value="${got ?? ""}" placeholder="–"></label>`;
  else if (style === "stepper" || of > 12) ctl = `<div class="stepper" role="group" aria-label="Your mark">${iconbtn("minus", "One fewer", `data-act="pr-mark" data-i="${i}" data-d="-1" ${got ? "" : "disabled"}`)}
      <output>${got ?? "–"}</output>${iconbtn("plus", "One more", `data-act="pr-mark" data-i="${i}" data-d="1" ${(got ?? 0) < of ? "" : "disabled"}`)}</div>`;
  else ctl = `<div class="pr-nums" role="group" aria-label="Your mark">${Array.from({ length: of + 1 }, (_, k) =>
      `<button class="pr-num" data-act="pr-mark" data-i="${i}" data-v="${k}" aria-pressed="${got === k}">${k}</button>`).join("")}</div>`;
  return `<div class="pr-mark" data-i="${i}"><span class="pr-mark-label">Your mark <span class="dim">(optional)</span></span>${ctl}<span class="dim">out of ${of}</span>
    ${got != null ? `<button class="btn-text" data-act="pr-mark" data-i="${i}" data-v="">Clear</button>` : ""}</div>`;
}
function setMark(i, v) {
  const R = PR.run, it = R.items[i], of = itemMarks(it);
  if (v == null || Number.isNaN(v)) delete R.got[it.id]; else R.got[it.id] = Math.max(0, Math.min(of, v));
  noteTry(it.id, R.got[it.id] ?? null, of);
  const box = $(`.pr-mark[data-i="${i}"]`);
  if (box && !box.contains(document.activeElement?.closest("input"))) box.outerHTML = markHtml(i);
  const prog = $("#pr-progress");
  if (prog) prog.innerHTML = progressHtml();
  const rs = $(`#pr-row-${i}`);
  if (rs) rs.innerHTML = markedState(it);
}

// ---------- as a paper ----------
function renderPaper(main) {
  const R = PR.run, single = state.lab.paper === "single", mcq = R.items.filter(it => BY_ID[it.id].type === "mcq");
  const timer = R.limit ? `<div class="pr-timer${state.lab.timerpos === "float" ? " float" : ""}" id="pr-timer" role="timer" aria-live="off">${timerHtml()}</div>` : "";
  const bar = `<div class="pr-runbar">${state.lab.timerpos === "float" ? "" : timer}<span class="dim pr-answered">${plural(R.items.length, "question")} · ${plural(runMarks(), "mark")}</span><span class="grow"></span>
      ${btn("Finish and mark", "check", { kind: "primary", attrs: 'data-act="pr-finish"' })}</div>`;
  const qHtml = (it, k) => {
    const e = BY_ID[it.id];
    return `<article class="pr-pq" id="pq-${k}"><div class="pr-qhead"><b>Question ${k + 1}</b><span class="dim">${esc(shortLabel(e))} · ${plural(itemMarks(it), "mark")}</span>
        ${single ? iconbtn(R.flagged.has(k) ? "flagfill" : "flag", R.flagged.has(k) ? "Unflag" : "Flag to come back to", `data-act="pr-flag" data-i="${k}" aria-pressed="${R.flagged.has(k)}"`, "pr-flagbtn") : ""}${partsNote(it)}</div>
      <div class="desk pr-desk" data-draw="q" data-i="${k}"></div>${e.type === "mcq" ? `<div class="pr-mc" id="pr-mc-${k}">${mcPickHtml(k)}</div>` : ""}</article>`;
  };
  let body;
  if (single) {
    const k = R.i;
    body = `<div class="pr-grid" aria-label="Questions">${R.items.map((it, j) => `<button class="step" data-act="pr-go" data-i="${j}" data-state="${j === k ? "current" : BY_ID[it.id].type === "mcq" && R.chosen[it.id] ? "done" : "todo"}" ${R.flagged.has(j) ? 'data-flag="1"' : ""} aria-label="Question ${j + 1}">${j + 1}</button>`).join("")}</div>
      ${qHtml(R.items[k], k)}
      <div class="practice-nav">${btn("Previous", "left", { attrs: `data-act="pr-go" data-i="${k - 1}" ${k ? "" : "disabled"}` })}
        ${k < R.items.length - 1 ? `<button class="btn" data-act="pr-go" data-i="${k + 1}"><span class="lbl">Next</span>${icon("right")}</button>` : btn("Finish and mark", "check", { kind: "primary", attrs: 'data-act="pr-finish"' })}</div>`;
  } else {
    const sec = (title, list, from) => list.length ? `<h2 class="pr-section">${title} <span class="dim">${plural(list.reduce((s, it) => s + itemMarks(it), 0), "mark")}</span></h2>${list.map((it, j) => qHtml(it, from + j)).join("")}` : "";
    body = `${sec("Section 1 · multiple choice", mcq, 0)}${sec(mcq.length ? "Section 2" : "Questions", R.items.slice(mcq.length), mcq.length)}
      <div class="pr-paperend">${btn("Finish and mark", "check", { kind: "primary", attrs: 'data-act="pr-finish"' })}</div>`;
  }
  main.innerHTML = `${pagehead(R.name === "Your set" ? "Practice paper" : esc(R.name), `As a paper · ${plural(R.items.length, "question")} · ${plural(runMarks(), "mark")}${R.limit ? ` · ${minutes(R.limit)}` : ""}`,
      `${sheetBtns()}${btn("Share", "share", { kind: "ghost", attrs: 'data-act="pr-share"' })}`)}
    ${bar}${state.lab.timerpos === "float" ? timer : ""}<div class="pr-paper">${body}</div>`;
  drawDesks(main);
  if (R.limit) { prTick = setInterval(tick, 1000); }
}
function mcPickHtml(k) {                                   // a multiple-choice answer given on screen (optional): marked at the end
  const R = PR.run, it = R.items[k], chosen = R.chosen[it.id];
  return `<span class="pr-mark-label">Your answer <span class="dim">(optional)</span></span><div class="answer-opts sm" role="radiogroup" aria-label="Options for question ${k + 1}">${"ABCDE".split("").map(x =>
    `<button class="answer-opt" role="radio" data-act="pr-pick" data-i="${k}" data-v="${x}" aria-checked="${chosen === x}">${x}</button>`).join("")}</div>`;
}

// ---------- marking a paper: the marking instructions as the papers set them out ----------
function renderMarking(main) {
  const R = PR.run, mcq = R.items.map((it, k) => [it, k]).filter(([it]) => BY_ID[it.id].type === "mcq"), written = R.items.map((it, k) => [it, k]).filter(([it]) => BY_ID[it.id].type === "written");
  const how = state.lab.showq, qbtn = (k, part, text) => `<button class="btn sm ghost pr-qbtn" data-act="pr-showq" data-i="${k}" data-part="${part}" aria-pressed="${PR.showQ?.i === k && PR.showQ?.part === part}" title="Show the question">${icon("eye")}<span class="lbl">${text}</span></button>`;
  const mcRows = mcq.map(([it, k]) => {
    const e = BY_ID[it.id], chosen = R.chosen[it.id];
    return `<tr><td class="mi-c">${k + 1}</td><td class="mi-c">${esc(e.answer)}</td><td class="mi-c">1</td>
      <td class="mi-side" id="pr-row-${k}">${markedState(it)}</td><td class="mi-side">${qbtn(k, "q", "Question")}</td></tr>
      ${how === "inline" && PR.showQ?.i === k ? `<tr><td colspan="5" class="mi-inline">${shownQHtml()}</td></tr>` : ""}`;
  }).join("");
  const section1 = mcq.length ? `<h2 class="pr-section">Section 1</h2>
      <table class="mi-table"><thead><tr><th>Question</th><th>Answer</th><th>Max<br>mark</th><th class="mi-side"><span class="sr">Your mark</span></th><th class="mi-side"></th></tr></thead><tbody>${mcRows}</tbody></table>` : "";
  const section2 = written.length ? `<h2 class="pr-section">${mcq.length ? "Section 2" : "Marking instructions"}</h2>${written.map(([it, k]) => {
    const leaves = itemLeaves(it), parts = leaves.length ? leaves.map(p => p.label) : ["q"];
    return `<section class="pr-mi-q" id="mi-${k}"><div class="pr-mi-row"><div class="desk pr-desk pr-msdesk" data-draw="ms" data-i="${k}"></div>
        <div class="pr-gutter">${parts.map(l => qbtn(k, l, l === "q" ? "Question" : label(l))).join("")}</div></div>
      ${markHtml(k)}${how === "inline" && PR.showQ?.i === k ? `<div class="mi-inline">${shownQHtml()}</div>` : ""}</section>`;
  }).join("")}` : "";
  main.innerHTML = `${pagehead("Marking", `${esc(R.name)} · ${plural(R.items.length, "question")} · ${plural(runMarks(), "mark")}${R.used ? ` · done in ${minutes(R.used)}` : ""}`,
      btn("See the results", "right", { kind: "primary", attrs: 'data-go="practice" data-arg="results"' }))}
    <p class="hint pr-lead">Your paper's marking instructions. Entering your marks is optional: with them, the results show where you lost marks.${mcq.length ? " Answers you gave on screen are marked for you; tick the others you got right." : ""}</p>
    <div class="pr-marking${how === "side" ? " with-side" : ""}"><div class="pr-mi">${section1}${section2}</div>
      ${how === "side" ? `<aside class="panel pr-side" id="pr-side">${PR.showQ ? shownQHtml() : sideHint()}</aside>` : ""}</div>
    <div class="pr-paperend">${btn("See the results", "right", { kind: "primary", attrs: 'data-go="practice" data-arg="results"' })}</div>`;
  drawDesks(main);
  if (how === "window" && PR.showQ) openQWindow();
}
function markedState(it) {                                 // a multiple-choice row's mark: from the answer given on screen, or ticked
  const R = PR.run, e = BY_ID[it.id], chosen = R.chosen[it.id];
  if (chosen) return `<span class="pr-auto" data-ok="${chosen === e.answer}">${icon(chosen === e.answer ? "check" : "x")}You put ${esc(chosen)}</span>`;
  const k = R.items.indexOf(it);
  return `<label class="check pr-tick"><input type="checkbox" data-pr-ok="${k}" ${R.mcOk[it.id] ? "checked" : ""}><span class="box">${icon("check")}</span><span class="check-label">Got it right</span></label>`;
}
function shownQHtml() {                                    // the question of the part asked for
  const { i, part } = PR.showQ, it = PR.run.items[i], e = BY_ID[it.id];
  return `<div class="pr-shownq"><div class="pr-shownq-head"><b>Question ${i + 1}${part === "q" ? "" : ` ${label(part)}`}</b><span class="dim">${esc(shortLabel(e))}</span>
      ${iconbtn("x", "Close", 'data-act="pr-showq-close"')}</div><div class="desk pr-desk" data-draw="part" data-part="${part}" data-i="${i}"></div></div>`;
}
function openQWindow() {
  const layer = $("#layer");
  layer.innerHTML = `<div class="scrim-layer" data-act="pr-showq-close" data-scrim="1"><div class="dialog pr-qwin" role="dialog" aria-modal="true" aria-label="The question">${shownQHtml()}</div></div>`;
  drawDesks(layer);
}
const sideHint = () => `<div class="panel-body"><p class="hint">Choose a part's ${icon("eye")} button to see its question here.</p></div>`;
function closeQ() {
  PR.showQ = null;
  $("#layer").innerHTML = "";
  if (state.lab.showq === "inline") return prRefresh();
  const side = $("#pr-side");
  if (side) side.innerHTML = sideHint();
  for (const b of $$(".pr-qbtn")) b.setAttribute("aria-pressed", "false");
}
function showQ(i, part) {
  const how = state.lab.showq, same = PR.showQ?.i === i && PR.showQ?.part === part;
  PR.showQ = same && how !== "window" ? null : { i, part };
  if (how === "window") return openQWindow();
  if (how === "side") {
    const side = $("#pr-side");
    side.innerHTML = PR.showQ ? shownQHtml() : sideHint();
    for (const b of $$(".pr-qbtn")) b.setAttribute("aria-pressed", String(PR.showQ?.i === +b.dataset.i && PR.showQ?.part === b.dataset.part));
    return drawDesks(side);
  }
  const y = scrollY;                                       // (inline: under its question's scheme)
  render();
  window.scrollTo(0, y);
}

// ---------- the results ----------
function renderResults(main) {
  const R = PR.run, rows = R.items.map((it, i) => ({ it, i, e: BY_ID[it.id], of: itemMarks(it), got: prScore(it), topic: mainTopic(it) }));
  const marked = rows.filter(r => r.got != null), got = marked.reduce((s, r) => s + r.got, 0), of = marked.reduce((s, r) => s + r.of, 0);
  const lost = marked.filter(r => r.got < r.of);
  const head = pagehead("Results", `${esc(R.name)} · ${plural(rows.length, "question")}${R.used ? ` · done in ${minutes(R.used)}${R.limit ? ` (of ${minutes(R.limit)})` : ""}` : ""}`,
    `${btn("Do them again", "shuffle", { attrs: 'data-act="pr-again"' })}${btn("New set", "plus", { kind: "primary", attrs: 'data-act="pr-new"' })}`);
  const list = `<section class="panel"><div class="panel-head"><h2 class="panel-title">Each question</h2></div><div class="panel-body flush"><table class="dtable pr-qtable"><tbody>${rows.map(r =>
    `<tr><td class="num">${r.i + 1}</td><td><a href="#" data-go="question" data-arg="${r.e.id}">${esc(shortLabel(r.e))}</a>${r.it.parts && !R.whole[r.it.id] ? ` <span class="dim">${itemLeaves(r.it).map(p => label(p.label)).join(" ")}</span>` : ""}</td>
      <td class="pr-hide-s">${esc(shortTopic(r.topic))}</td><td class="num"><span class="pr-score" data-s="${r.got == null ? "none" : r.got >= r.of ? "full" : "lost"}">${r.got == null ? "Not marked" : `${r.got} / ${r.of}`}</span></td>
      <td class="pr-tact">${r.got != null && r.got < r.of ? btn("Similar", "practice", { kind: "ghost", sm: true, attrs: `data-act="pr-similar" data-ids="${r.e.id}"` }) : ""}</td></tr>`).join("")}</tbody></table></div></section>`;
  if (!marked.length) {
    main.innerHTML = `${head}<div class="empty pr-nomarks"><span class="empty-icon">${icon("check")}</span><h2>Set done</h2>
        <p>You didn't enter any marks, so there is nothing to sum up. Enter them to see where you lost marks and to practise similar questions.</p>
        ${R.mode === "paper" ? btn("Mark the paper", "edit", { kind: "primary", attrs: 'data-go="practice" data-arg="mark"' }) : btn("Back to the questions", "left", { attrs: 'data-act="pr-reopen"' })}</div><div class="pr-results">${list}</div>`;
    return;
  }
  const topics = {};
  for (const r of marked) { const t = topics[r.topic] ||= { topic: r.topic, got: 0, of: 0, lost: [] }; t.got += r.got; t.of += r.of; if (r.got < r.of) t.lost.push(r); }
  const tlist = Object.values(topics).sort((a, b) => (b.of - b.got) - (a.of - a.got) || b.of - a.of);
  const byTopic = `<section class="panel"><div class="panel-head"><h2 class="panel-title">Where you lost marks</h2></div><div class="panel-body pr-topics">${tlist.map(t =>
    `<div class="pr-topic"><div class="pr-topic-head"><b>${esc(shortTopic(t.topic))}</b><span class="dim">${t.got} / ${t.of}${t.of > t.got ? ` · lost ${t.of - t.got}` : " · full marks"}</span>
        ${t.lost.length ? btn("Practise this topic", "practice", { kind: "ghost", sm: true, attrs: `data-act="pr-similar" data-ids="${t.lost.map(r => r.e.id).join(" ")}"` }) : ""}</div>
      <div class="pr-bar-track"><i style="width:${t.got / t.of * 100}%"></i></div>
      ${t.lost.length ? `<div class="chips">${t.lost.map(r => `<a class="tag" href="#" data-go="question" data-arg="${r.e.id}">Q${r.i + 1} · ${esc(shortLabel(r.e))} · ${r.got}/${r.of}</a>`).join("")}</div>` : ""}</div>`).join("")}</div></section>`;
  const stats = `<div class="stats pr-stats">
      ${panel("", `<div class="stat"><span class="stat-label">Your marks</span><span class="stat-value">${got}<small> / ${of}</small></span><span class="dim">${Math.round(got / of * 100)}%${marked.length < rows.length ? ` · ${marked.length} of ${rows.length} questions marked` : ""}</span></div>`)}
      ${panel("", `<div class="stat"><span class="stat-label">Marks lost</span><span class="stat-value">${of - got}</span><span class="dim">in ${plural(lost.length, "question")}</span></div>
        ${lost.length ? btn("Practise similar questions", "practice", { kind: "primary", attrs: `data-act="pr-similar" data-ids="${lost.map(r => r.e.id).join(" ")}"` }) : ""}`)}</div>`;
  main.innerHTML = `${head}<div class="pr-results">${stats}${state.lab.results === "questions" ? list + byTopic : byTopic + list}</div>`;
}
function similarTo(ids) {                                  // questions on the same topics, not in this set: untried first, then lost before (the parts on them)
  const R = PR.run, inSet = new Set(R.items.map(it => it.id)), topics = new Set(ids.map(id => mainTopic(R.items.find(it => it.id === id))));
  const rank = { new: 0, lost: 1, unmarked: 2, full: 3 };
  const pool = ENTRIES.filter(e => !inSet.has(e.id) && e.in_spec !== "no" && [...allTopics(e)].some(t => topics.has(t)));
  return { ids: prShuffled(pool, Date.now()).sort((a, b) => rank[recState(a.id)] - rank[recState(b.id)]).slice(0, 10).map(e => e.id), topics: [...topics] };
}

// ---------- the sheets beside the questions ----------
function renderSheets() {
  let box = $("#pr-sheets");
  if (!PR.sheet || state.page !== "practice") { box?.remove(); document.body.classList.remove("pr-sheets-open"); return; }
  const win = state.lab.sheets === "window";
  if (!box) { box = document.createElement("div"); box.id = "pr-sheets"; $("#app").appendChild(box); }
  box.className = win ? "scrim-layer pr-sheets-layer" : "pr-sheets-side";
  if (win) box.dataset.act = "pr-sheet-close"; else delete box.dataset.act;
  document.body.classList.toggle("pr-sheets-open", !win);
  const [title, pages] = PR_SHEETS[PR.sheet];
  box.innerHTML = `<div class="${win ? "dialog " : ""}pr-sheets" role="${win ? "dialog" : "complementary"}" aria-label="${title}">
      <div class="pr-sheets-head">${tabs([["data", "Data sheet"], ["rels", "Relationships"]], PR.sheet, "pr-sheet-tab")}${iconbtn("x", "Close", 'data-act="pr-sheet-close"')}</div>
      <div class="pr-sheets-body">${pages.map((src, k) => `<img src="${src}" alt="${title}, page ${k + 1}" loading="lazy">`).join("")}</div></div>`;
}

// ---------- sharing ----------
function shareLink(ids, match, mode) {
  return `${location.href.split("#")[0]}#practice.set-${ids.join("~")}!${match ? encodeURIComponent(JSON.stringify(match)) : ""}!${mode}`;
}
function openLink(arg) {                                   // a shared set: its questions in the setup, its mode chosen
  const [ids = "", match = "", mode = "one"] = arg.split("!");
  const list = ids.split("~").filter(id => BY_ID[id]);
  if (!list.length) return toast("This link has no questions we know");
  let m = null;
  try { m = match ? JSON.parse(decodeURIComponent(match)) : null; } catch {}
  PR.mode = mode === "paper" ? "paper" : "one";
  practiseFrom({ from: "link", ids: list, name: "A set shared with you", match: m });
}
function share(ids, match, mode) {
  dialog("Share this set", `<p>Anyone with the link gets the same ${plural(ids.length, "question")} in Practice${mode === "paper" ? ", as a paper" : ""}. Their answers and marks stay in their own browser.</p>
    <label class="field text pr-sharefield"><span class="sr">Link</span><input id="pr-link" readonly value="${esc(shareLink(ids, match, mode))}"></label>`,
    [["Close", "", null], ["Copy the link", "primary", () => {
      const text = shareLink(ids, match, mode);
      if (navigator.clipboard?.writeText) navigator.clipboard.writeText(text).then(() => toast("Link copied"), () => toast("Copy it from the box"));
      else toast("Copy it from the box");
    }]]);
  $("#pr-link")?.select();
}

// ---------- actions ----------
function prRefresh() { const y = scrollY; render(); window.scrollTo(0, y); }   // (the setup redrawn in place)
document.addEventListener("click", ev => {
  const t = ev.target.closest("[data-act]");
  if (!t || t.disabled) return;
  const d = t.dataset, R = PR.run;
  if (d.act === "pr-paper") { const ids = paperItems().all; return practiseFrom({ from: "paper", ids, name: "Your paper" }); }
  if (state.page !== "practice") return;
  switch (d.act) {
    case "pr-unit": { const ts = TOPICS_BY_UNIT.find(x => x[0] === d.v)[1], on = !ts.every(x => PR.f.topics.has(x)); for (const x of ts) on ? PR.f.topics.add(x) : PR.f.topics.delete(x); return prRefresh(); }
    case "pr-unit-open": PR.units.has(d.v) ? PR.units.delete(d.v) : PR.units.add(d.v); return prRefresh();
    case "pr-topics-clear": PR.f.topics.clear(); return prRefresh();
    case "pr-type": PR.f.type = d.v; return prRefresh();
    case "pr-which": PR.f.which = d.v; return prRefresh();
    case "pr-count": PR.count = +d.v; return prRefresh();
    case "pr-order": PR.order = d.v; return prRefresh();
    case "pr-mode": PR.mode = d.v; return prRefresh();
    case "pr-timer": PR.timer = d.v; return prRefresh();
    case "pr-unsrc": PR.src = null; PR.count = 10; PR.order = "shuffle"; return prRefresh();
    case "pr-browse": {                                    // the same choices on Browse, with all its filters
      const f = PR.f;
      B.sel = { ...(f.topics.size && { topic: new Set(f.topics) }), ...(f.type && { type: new Set([f.type]) }), ...(f.spec && { spec: new Set(["yes", "partial"]) }),
                ...(f.which === "starred" && { starred: new Set(["yes"]) }), ...(["new", "lost"].includes(f.which) && { practice: new Set([f.which]) }) };
      B.pageNo = 0;
      return go("browse");
    }
    case "pr-start": { const list = prChosen(); PR.seed++; return startRun(list, { match: prMatch(), name: PR.src ? PR.src.name : "Your set" }); }
    case "pr-share-setup": return share(prChosen().map(e => e.id), prMatch(), PR.mode);
    case "pr-share": return share(R.items.map(it => it.id), R.match, R.mode);
    case "pr-go": R.i = Math.max(0, Math.min(R.items.length - 1, +d.i)); render(); return window.scrollTo(0, 0);
    case "pr-choose": {
      const it = R.items[R.i], e = BY_ID[it.id];
      if (R.chosen[it.id]) return;
      R.chosen[it.id] = d.v; R.done[it.id] = true;
      noteTry(it.id, d.v === e.answer ? 1 : 0, 1);
      $("#pr-answer").innerHTML = answerHtml(); $("#pr-progress").innerHTML = progressHtml();
      return;
    }
    case "pr-reveal": {
      const it = R.items[R.i];
      R.done[it.id] = true;
      noteTry(it.id, R.got[it.id] ?? null, itemMarks(it));
      $("#pr-answer").innerHTML = answerHtml(); $("#pr-progress").innerHTML = progressHtml();
      return drawDesks($("#pr-answer"));
    }
    case "pr-mark": {
      const it = R.items[+d.i];
      return setMark(+d.i, d.v !== undefined ? (d.v === "" ? null : +d.v) : (R.got[it.id] ?? 0) + +d.d);
    }
    case "pr-whole": R.whole[d.id] ? delete R.whole[d.id] : (R.whole[d.id] = true); return prRefresh();
    case "pr-end": R.finished = true; return go("practice", "results");
    case "pr-reopen": R.finished = false; R.i = 0; return go("practice", "do");
    case "pr-pick": { const it = R.items[+d.i]; R.chosen[it.id] = R.chosen[it.id] === d.v ? undefined : d.v; if (!R.chosen[it.id]) delete R.chosen[it.id]; $(`#pr-mc-${d.i}`).innerHTML = mcPickHtml(+d.i); return; }
    case "pr-flag": { const k = +d.i; R.flagged.has(k) ? R.flagged.delete(k) : R.flagged.add(k); return prRefresh(); }
    case "pr-pause": { if (R.pausedAt) { R.paused += Date.now() - R.pausedAt; R.pausedAt = null; } else R.pausedAt = Date.now(); return tick(); }
    case "pr-finish": return dialog("Finish and mark?", `<p>You'll mark your answers against the marking instructions next${R.limit && elapsed() < R.limit ? `, with ${clock(R.limit - elapsed())} still on the clock` : ""}.</p>`,
      [["Keep going", "", null], ["Finish and mark", "primary", () => {
        R.used = elapsed(); R.finished = true;
        for (const it of R.items) noteTry(it.id, prScore(it) ?? null, itemMarks(it));
        go("practice", "mark");
      }]]);
    case "pr-showq": return showQ(+d.i, d.part);
    case "pr-showq-close": if (d.scrim && ev.target !== t) return; return closeQ();
    case "pr-again": return startRun(R.items.map(it => BY_ID[it.id]), { match: R.match, mode: R.mode, timer: R.timer, name: R.name });
    case "pr-new": PR.src = null; return go("practice");
    case "pr-similar": {
      const s = similarTo(d.ids.split(" "));
      if (!s.ids.length) return toast("No similar questions left to practise");
      return practiseFrom({ from: "similar", ids: s.ids, name: `Similar questions: ${s.topics.map(shortTopic).join(", ")}`, match: { topics: s.topics } });
    }
    case "pr-sheet": PR.sheet = PR.sheet === d.v ? null : d.v; renderSheets(); for (const b of $$("[data-act=pr-sheet]")) b.setAttribute("aria-pressed", String(PR.sheet === b.dataset.v)); return;
    case "pr-sheet-tab": PR.sheet = d.v; renderSheets(); for (const b of $$("[data-act=pr-sheet]")) b.setAttribute("aria-pressed", String(PR.sheet === b.dataset.v)); return;
    case "pr-sheet-close": if (t.id === "pr-sheets" && ev.target !== t) return; PR.sheet = null; renderSheets(); for (const b of $$("[data-act=pr-sheet]")) b.setAttribute("aria-pressed", "false"); return;
  }
});
document.addEventListener("change", ev => {
  if (state.page !== "practice") return;
  const t = ev.target, R = PR.run;
  if (t.dataset.prTopic) { t.checked ? PR.f.topics.add(t.dataset.prTopic) : PR.f.topics.delete(t.dataset.prTopic); return prRefresh(); }
  if ("prSpec" in t.dataset) { PR.f.spec = t.checked; return prRefresh(); }
  if (t.dataset.prOk) { const it = R.items[+t.dataset.prOk]; R.mcOk[it.id] = t.checked; for (const x of R.items) if (BY_ID[x.id].type === "mcq") noteTry(x.id, prScore(x) ?? null, 1); return; }
  if (t.dataset.prMark) setMark(+t.dataset.prMark, t.value === "" ? null : Math.round(+t.value));
});
document.addEventListener("keydown", ev => {
  if (state.page !== "practice" || ev.target.closest?.("input, select, textarea") || ev.ctrlKey || ev.metaKey || ev.altKey) return;
  const R = PR.run;
  if (ev.key === "Escape") {
    if (PR.sheet) { PR.sheet = null; renderSheets(); }
    else if (PR.showQ && state.lab.showq !== "inline") closeQ();
    return;
  }
  const k = ev.key.toUpperCase();
  if (state.arg !== "do" || !R || R.finished || k.length !== 1 || !"ABCDE".includes(k)) return;
  const it = R.items[R.i];
  if (BY_ID[it.id].type !== "mcq") return;
  if (R.mode === "one") $(`[data-act="pr-choose"][data-v="${k}"]`)?.click();
  else if (state.lab.paper === "single") $(`[data-act="pr-pick"][data-i="${R.i}"][data-v="${k}"]`)?.click();
});
addEventListener("hashchange", () => {                     // (leaving Practice: its windows close)
  if (!location.hash.startsWith("#practice")) { PR.sheet = null; PR.showQ = null; renderSheets(); }
});
