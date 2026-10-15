// The Practice page (design round 4): doing questions on screen. Decided by the user (2026-10-14): a short setup (a
// few filters and More filters on Browse, or the questions Browse, the paper or a shared link sent here); two modes:
// one at a time (each question with the parts that match the filters, its marking scheme once the whole question is
// done; a multiple-choice answer marked as it is clicked) and as a paper (an optional timer from the marks, marked at
// the end against marking instructions set out as the papers' are, each part with its mark and a way to see its
// question beside its row; multiple choice answered on screen or ticked when marking). Marks are optional, entered
// part by part; with marks, the results show where marks were lost and offer similar questions. The data and
// relationships sheets beside the questions; a set shared as a link; each try goes into the practice record (app.js),
// which Browse filters by. The layout: the setup in two columns (what across the page; how and Start at the side), the
// modes as two cards; one at a time with a progress bar and the answer beside the question, narrow (multiple choice a
// column of letters) until a marking scheme shows, when the question moves over; marks as number buttons; a paper as
// one long page with a clock in the corner; the sheets in a panel at the side, the page moving over for it; a part's
// question in a window while marking; the results starting with where marks were lost.

// ---------- the setup ----------
const PR = {
  src: null,                                               // questions sent here: {from, ids, name, match}; null: the filters below
  f: { topics: new Set(), type: "", which: "any", spec: true }, units: new Set(),
  count: "10", customBy: "marks", custom: { marks: { mcq: 10, written: 40 }, questions: { mcq: 10, written: 5 } }, order: "shuffle", mode: "one", timer: "off", seed: 1,   // count: a number, "0" (all) or "custom" (marks of each type)
  run: null,                                               // the set being done (startRun)
  sheet: null, showQ: null,                                // the sheets panel; a part's question shown while marking
};
const PR_WHICH = [["any", "Any"], ["new", "Not tried"], ["lost", "Lost marks last time"], ["starred", "Starred"]];
const PR_PACE = { mcq: 45 * 60 / 25, written: 135 * 60 / 130 };   // s a mark, as in the exam: 45 min for Paper 1's 25, 2 h 15 for Paper 2's 130
const PR_TIMERS = [["off", "No timer"], ["exam", "Exam pace"], ["extra", "Extra time (+25%)"], ["reduced", "Less time (−20%)"]];
const PR_FACTOR = { off: 0, exam: 1, extra: 1.25, reduced: 0.8 };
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
  if (PR.count === "custom") {                             // so many of each type: questions, or marks (written ones up to that many)
    const c = PR.custom[PR.customBy], keep = new Set(list.filter(e => e.type === "mcq").slice(0, c.mcq));
    if (PR.customBy === "questions") for (const e of list.filter(e => e.type === "written").slice(0, c.written)) keep.add(e);
    else {
      const match = prMatch();
      let left = c.written;
      for (const e of list) if (e.type === "written" && left > 0) { const m = shownMarks(e, match); if (m <= left) { keep.add(e); left -= m; } }
    }
    list = list.filter(e => keep.has(e));
  } else if (+PR.count) list = list.slice(0, +PR.count);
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
const itemParts = it => it.parts;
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
             chosen: {}, done: {}, pgot: {}, mcOk: {}, seen: new Set(), start: Date.now(), paused: 0, pausedAt: null, finished: false, used: 0 };
  const R = PR.run;
  R.limit = Math.round(items.reduce((s, it) => s + itemMarks(it) * PR_PACE[BY_ID[it.id].type], 0) * PR_FACTOR[R.timer]);
  PR.showQ = null;
  go("practice", "do");
}
function practiseFrom(src) {                               // questions sent from Browse, the paper or results: to the setup
  PR.src = src;
  PR.count = src.ids.length <= 20 ? "0" : "20";
  PR.order = src.from === "paper" || src.from === "link" ? "listed" : "shuffle";
  go("practice");
}
const practiseOne = id => startRun([BY_ID[id]], { mode: "one", name: shortLabel(BY_ID[id]) });
// Marks are entered part by part (a question without parts as one, "q"); a question's mark is its marked parts', out
// of what those parts are worth
const markParts = it => { const ls = itemLeaves(it); return ls.length ? ls : [{ label: "q", marks: itemMarks(it), topic: null }]; };
function prScore(it) {                                     // a question's mark, or undefined (not marked)
  const R = PR.run, e = BY_ID[it.id];
  if (e.type === "mcq") {
    if (R.chosen[it.id]) return R.chosen[it.id] === e.answer ? 1 : 0;
    if (R.mode === "paper" && R.items.some(x => R.mcOk[x.id])) return R.mcOk[it.id] ? 1 : 0;   // (ticked when marking: unticked ones are wrong)
    return undefined;
  }
  const m = R.pgot[it.id] || {}, marked = markParts(it).filter(p => m[p.label] != null);
  return marked.length ? marked.reduce((s, p) => s + m[p.label], 0) : undefined;
}
function prOf(it) {                                        // what the marked parts are worth (all of it when none is marked)
  const m = PR.run.pgot[it.id] || {}, marked = BY_ID[it.id].type === "written" ? markParts(it).filter(p => m[p.label] != null) : [];
  return marked.length ? marked.reduce((s, p) => s + p.marks, 0) : itemMarks(it);
}
const noteScore = it => { const got = prScore(it); noteTry(it.id, got ?? null, got == null ? itemMarks(it) : prOf(it)); };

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
const widthObs = new ResizeObserver(entries => {
  for (const en of entries) { const w = Math.round(en.contentRect.width); if (en.target._w !== w) { en.target._w = w; fit(en.target); } }
});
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
    widthObs.observe(desk);
    if (kind === "ms" && desk.nextElementSibling?.classList.contains("pr-gutter")) gutterObs.observe(desk);
  }, () => { desk.innerHTML = `<p class="hint">Could not load this question.</p>`; });
}
function placeGutter(desk) {                               // each part's mark and Question button beside its row of the scheme
  const gut = desk.nextElementSibling;
  if (!gut || getComputedStyle(gut).position !== "relative") return;
  const top = gut.getBoundingClientRect().top;
  let last = -Infinity;
  for (const b of $$(".pr-gitem", gut)) {
    const row = $(`[data-piece="${b.dataset.part}"]`, desk) || (b.dataset.part === "q" ? $("[data-piece]", desk) : null);
    b.hidden = !row;
    if (!row) continue;
    const y = Math.max(row.getBoundingClientRect().top - top + 2, last + 4);
    b.style.top = `${y}px`;
    b.style.visibility = "visible";
    last = y + b.offsetHeight;
  }
}

// ---------- the page ----------
function renderPractice(main) {
  const R = PR.run;
  if (state.arg?.startsWith("s-")) { openLink(state.arg.slice(2)); history.replaceState(null, "", "#practice"); state.arg = null; }
  clearInterval(prTick); prTick = 0;
  gutterObs.disconnect(); widthObs.disconnect(); spyObs.disconnect();
  if (state.arg === "do" && R && !R.finished) R.mode === "one" ? renderOne(main) : renderPaper(main);
  else if (state.arg === "mark" && R?.mode === "paper") renderMarking(main);
  else if (state.arg === "results" && R) renderResults(main);
  else renderSetup(main);
  renderSheets();
}
const sheetBtns = () => `${btn("Data sheet", "book", { kind: "ghost", attrs: `data-act="pr-sheet" data-v="data" aria-pressed="${PR.sheet === "data"}"` })}${btn("Relationships", "book", { kind: "ghost", attrs: `data-act="pr-sheet" data-v="rels" aria-pressed="${PR.sheet === "rels"}"` })}`;

// ---------- the setup ----------
function renderSetup(main) {
  const list = prChosen(), match = prMatch(), R = PR.run;
  const going = R && !R.finished && R.items.length > 1;
  const cont = going ? `<div class="notice pr-continue">${icon("practice")}<span><b>Carry on with your set:</b> ${R.mode === "one" ? `question ${R.i + 1} of ${R.items.length}` : `${R.name}, as a paper`}</span>
      ${btn("Carry on", "right", { kind: "primary", sm: true, attrs: 'data-go="practice" data-arg="do"' })}</div>` : "";
  main.innerHTML = `<div class="pr-wrap">${pagehead("Practice", PR.src ? esc(PR.src.name) : "Pick what to practise and how, then start")}${cont}
    <div class="pr-setup"><div class="pr-col">${PR.src ? srcHtml() : filtersHtml()}</div><div class="pr-col">${howHtml()}</div>
      <div class="pr-startrow">${startHtml(list, match)}</div></div></div>`;
}
function startHtml(list, match) {                          // the set in a line (what the timer gives, when there is one), Share, Start
  const marks = list.reduce((s, e) => s + shownMarks(e, match), 0), mcq = list.filter(e => e.type === "mcq").length;
  const pace = list.reduce((s, e) => s + shownMarks(e, match) * PR_PACE[e.type], 0);
  const time = PR.mode === "one" ? `about ${minutes(pace)}` : PR.timer === "off" ? "no timer"
    : `${minutes(pace * PR_FACTOR[PR.timer])} timer${{ exam: "", extra: ", extra time", reduced: ", less time" }[PR.timer]}`;
  return `<div class="pr-start">
      <p class="pr-sum"><b>${plural(list.length, "question")}</b> · ${plural(marks, "mark")}${mcq && mcq < list.length ? ` <span class="dim">(${mcq} + ${marks - mcq})</span>` : ""}${list.length ? ` · <span class="pr-time-sum">${time}</span>` : ""}</p>
      <div class="pr-start-actions">${btn("Share", "share", { kind: "ghost", attrs: `data-act="pr-share-setup" ${list.length ? "" : "disabled"}` })}
        ${btn(PR.mode === "one" ? "Start" : "Start the paper", "right", { kind: "primary", attrs: `data-act="pr-start" ${list.length ? "" : "disabled"}` })}</div></div>`;
}
function howHtml() {
  const total = PR.src ? PR.src.ids.length : prPool().length;
  const counts = [...(PR.src && total <= 20 ? [] : [["5", "5"], ["10", "10"], ["20", "20"]]), ["0", `All ${total}`], ["custom", "Custom"]];
  const by = PR.customBy, c = PR.custom[by], unit = by === "marks" ? "marks" : "questions";
  const field = (k, name) => `<div class="pr-cfield"><span>${name}</span><span class="pr-cstep">${iconbtn("minus", "Fewer", `data-act="pr-cstep" data-k="${k}" data-d="-1" ${c[k] ? "" : "disabled"}`)}
      <span class="field text"><input type="number" min="0" step="1" inputmode="numeric" value="${c[k]}" data-pr-custom="${k}" aria-label="${name} ${unit}"></span>${iconbtn("plus", "More", `data-act="pr-cstep" data-k="${k}" data-d="1"`)}</span><span class="dim">${unit}</span></div>`;
  const custom = PR.count === "custom" ? `<div class="pr-custom">${tabs([["marks", "By marks"], ["questions", "By questions"]], by, "pr-customby", "choice")}
      ${field("mcq", "Multiple choice")}${field("written", "Written")}
      ${by === "marks" ? `<button class="chip" data-act="pr-fullexam" aria-pressed="${c.mcq === 25 && c.written === 130}">A full exam: 25 + 130</button>` : ""}</div>` : "";
  return `<section class="panel pr-how"><div class="panel-head"><h2 class="panel-title">How</h2></div><div class="panel-body">
      ${modeHtml()}
      <div class="fgroup"><h3 class="fgroup-title">How many</h3>${tabs(counts, String(PR.count), "pr-count", "choice")}${custom}</div>
      <div class="fgroup"><h3 class="fgroup-title">Order</h3>${tabs([["shuffle", "Shuffled"], ["listed", PR.src ? "As sent" : "By paper"]], PR.order, "pr-order", "choice")}</div>
      ${PR.mode === "paper" ? `<div class="fgroup"><h3 class="fgroup-title">Timer</h3><div class="chips">${PR_TIMERS.map(([v, l]) =>
        `<button class="chip" data-act="pr-timer" data-v="${v}" aria-pressed="${PR.timer === v}">${l}</button>`).join("")}</div></div>` : ""}
    </div></section>`;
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
  const topics = `<div class="fgroup"><h3 class="fgroup-title b-ftitle">Unit and topic${f.topics.size ? `<button class="b-reset" data-act="pr-topics-clear">Clear</button>` : ""}</h3><div class="b-tree">${tree}</div></div>`;
  const rest = `<div class="pr-what-rest">
      <div class="fgroup"><h3 class="fgroup-title">Question type</h3><div class="chips">${types.map(chip("pr-type", f.type)).join("")}</div></div>
      <div class="fgroup"><h3 class="fgroup-title">Which questions</h3><div class="chips">${which.map(chip("pr-which", f.which)).join("")}</div></div>
      <label class="switch"><input type="checkbox" data-pr-spec ${f.spec ? "checked" : ""}><span class="track"><i></i></span><span>Only questions on the current course</span></label></div>`;
  return `<section class="panel pr-what"><div class="panel-head"><h2 class="panel-title">What</h2>${btn("More filters on Browse", "right", { kind: "ghost", sm: true, attrs: 'data-act="pr-browse"' })}</div>
    <div class="panel-body">${topics}${rest}</div></section>`;
}
function modeHtml() {
  const modes = [["one", "One at a time", "Each question, then its marking scheme or answer straight away."],
                 ["paper", "As a paper", "All of them first, like an exam, then mark them against the marking instructions."]];
  return `<div class="fgroup"><h3 class="fgroup-title">Mode</h3><div class="pr-modes" role="radiogroup">${modes.map(([v, l, d]) =>
    `<button class="pr-modecard" role="radio" data-act="pr-mode" data-v="${v}" aria-checked="${PR.mode === v}">${icon(v === "one" ? "practice" : "build")}<b>${l}</b><span>${d}</span></button>`).join("")}</div></div>`;
}

// ---------- one at a time ----------
function renderOne(main) {
  const R = PR.run, it = R.items[R.i], e = BY_ID[it.id], last = R.i === R.items.length - 1;
  main.innerHTML = `${pagehead("Practice", `${esc(R.name)} · question ${R.i + 1} of ${R.items.length}`,
      `${sheetBtns()}${btn("Share", "share", { kind: "ghost", attrs: 'data-act="pr-share"' })}${btn("End", "x", { attrs: 'data-act="pr-end"' })}`)}
    <div id="pr-progress">${progressHtml()}</div>
    <div class="pr-one${schemeShown() ? " wide" : ""}">
      <section class="pr-q"><div class="pr-qhead"><b>${esc(longLabel(e))}</b><span class="dim">${plural(itemMarks(it), "mark")}</span></div>
        <div class="desk pr-desk" data-draw="q" data-i="${R.i}"></div></section>
      <section class="panel pr-answer" id="pr-answer">${answerHtml()}</section>
    </div>
    <div class="pr-markbar" id="pr-markbar">${state.lab.m1marks === "bar" && schemeShown() ? markBarHtml(R.i) : ""}</div>
    <div class="practice-nav">${btn("Previous", "left", { attrs: `data-act="pr-go" data-i="${R.i - 1}" ${R.i ? "" : "disabled"}` })}
      ${last ? btn("Finish", "check", { kind: "primary", attrs: 'data-act="pr-end"' }) : `<button class="btn primary" data-act="pr-go" data-i="${R.i + 1}"><span class="lbl">Next question</span>${icon("right")}</button>`}</div>`;
  drawDesks(main);
}
const schemeShown = () => { const it = PR.run.items[PR.run.i]; return BY_ID[it.id].type === "written" && !!PR.run.done[it.id]; };
// the progress bar: a step per question, coloured by its mark; one left without a mark shows as skipped
const PR_STEP = { current: "this one", full: "full marks", part: "some marks", zero: "no marks", skipped: "skipped: no mark", todo: "not done yet", none: "not marked" };
function markState(it) {                                   // full, part, zero or none; partial: some of its parts not marked
  const got = prScore(it);
  if (got == null) return { s: "none", partial: false };
  return { s: got >= prOf(it) ? "full" : got > 0 ? "part" : "zero", partial: BY_ID[it.id].type === "written" && markParts(it).some(p => PR.run.pgot[it.id]?.[p.label] == null) };
}
function stepOf(it, k) {
  const R = PR.run, m = markState(it);
  if (k === R.i) return { s: "current", partial: false };
  return m.s !== "none" ? m : { s: R.seen.has(k) ? "skipped" : "todo", partial: false };
}
function progressHtml() {
  const R = PR.run, steps = R.items.map(stepOf), marked = R.items.filter(it => prScore(it) != null), skipped = steps.filter(x => x.s === "skipped").length;
  const got = marked.reduce((s, it) => s + prScore(it), 0), of = marked.reduce((s, it) => s + prOf(it), 0), n = R.items.length;
  const name = x => `${PR_STEP[x.s]}${x.partial ? ", some parts not marked" : ""}`;
  return `<div class="pr-prog"><div class="pr-steps${n > 120 ? " dense2" : n > 40 ? " dense" : ""}" role="group" aria-label="Your progress">${steps.map((x, k) =>
      `<button class="pr-step" data-act="pr-go" data-i="${k}" data-s="${x.s}" data-partial="${x.partial}" aria-label="Question ${k + 1}: ${name(x)}" title="Question ${k + 1}: ${name(x)}"></button>`).join("")}</div>
    <span class="dim">${marked.length} of ${plural(R.items.length, "question")} marked${of ? ` · ${got} / ${of} marks` : ""}${skipped ? ` · ${skipped} skipped` : ""}</span></div>`;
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
      ${chosen ? `<div class="result" data-ok="${chosen === e.answer}">${icon(chosen === e.answer ? "check" : "x")}<span><b>${chosen === e.answer ? "Correct: 1 mark." : "Not quite: 0 marks."}</b> The answer is ${e.answer}.</span></div>` : ""}</div>`;
  }
  if (!R.done[id]) return `<div class="panel-head"><h2 class="panel-title">Marking scheme</h2></div><div class="panel-body">
      ${btn("Show the marking scheme", "eye", { kind: "primary", attrs: 'data-act="pr-reveal"' })}</div>`;
  const scheme = `<div class="desk pr-desk pr-msdesk" data-draw="ms" data-i="${R.i}"></div>`, head = `<div class="panel-head"><h2 class="panel-title">Marking scheme</h2></div>`;
  return {
    pinned: () => `${head}<div class="pr-ms-scroll">${scheme}</div><div class="pr-marks-pin">${partsMarkHtml(R.i)}</div>`,
    top: () => `${head}<div class="pr-marks-pin top">${partsMarkHtml(R.i)}</div><div class="pr-ms-scroll">${scheme}</div>`,
    beside: () => `${head}<div class="panel-body"><div class="pr-mi-row">${scheme}<div class="pr-gutter" style="--n:${Math.max(...markParts(it).map(p => p.marks)) + 1}">${markParts(it).map(p =>
      `<div class="pr-gitem" data-part="${p.label}">${numsHtml(R.i, p.label, p.marks)}</div>`).join("")}</div></div><div class="pr-mark pr-total" id="pr-total-${R.i}">${totalHtml(R.i)}</div></div>`,
    bar: () => `${head}<div class="panel-body">${scheme}</div>`,
  }[state.lab.m1marks]();
}
function markBarHtml(i) {                                  // the marks in a bar along the bottom of the screen (the Marks option's bar)
  const ps = markParts(PR.run.items[i]);
  return `<span class="pr-mark-label">Your marks</span>${ps.map(p => `<span class="pr-bpart"><span class="pr-plabel">${p.label === "q" ? "Question" : label(p.label)}</span>${numsHtml(i, p.label, p.marks)}</span>`).join("")}
    <span class="pr-total" id="pr-total-${i}">${totalHtml(i)}</span>`;
}
// A part's optional mark: one joined bar of numbers from 0 (pressed again, cleared), filled from the left up to your
// mark, in its colour (green full marks, amber some, red none)
function numsHtml(i, part, marks) {
  const got = PR.run.pgot[PR.run.items[i].id]?.[part], tone = got == null ? "none" : got >= marks ? "ok" : got > 0 ? "warn" : "bad";
  return `<div class="pr-nums" data-i="${i}" data-part="${part}" data-tone="${tone}" role="group" aria-label="Your mark for ${part === "q" ? "the question" : label(part)}">${Array.from({ length: marks + 1 }, (_, k) =>
    `<button class="pr-num${got === k ? " cur" : ""}" data-act="pr-pmark" data-i="${i}" data-part="${part}" data-v="${k}" data-fill="${got != null && k <= got}" aria-pressed="${got === k}" aria-label="${plural(k, "mark")}"${got === k ? ' title="Press again to clear"' : ""}>${k}</button>`).join("")}</div>`;
}
function totalHtml(i) {
  const it = PR.run.items[i], got = prScore(it), open = markParts(it).filter(p => PR.run.pgot[it.id]?.[p.label] == null).length;
  return `<span class="pr-mark-label">Total</span> ${got == null ? `<span class="dim">– / ${itemMarks(it)}</span>` : `<b>${got}</b> <span class="dim">/ ${itemMarks(it)}${open ? ` · ${plural(open, "part")} not marked` : ""}</span>`}`;
}
function partsMarkHtml(i) {                                // one at a time: each part's mark under the scheme
  const ps = markParts(PR.run.items[i]);
  return `<div class="pr-pmarks"><h3 class="fgroup-title">Your marks <span class="dim">(optional)</span></h3>
    ${ps.map(p => `<div class="pr-pmark"><span class="pr-plabel">${p.label === "q" ? "Question" : label(p.label)}</span>${numsHtml(i, p.label, p.marks)}</div>`).join("")}
    ${ps.length > 1 ? `<div class="pr-pmark pr-total" id="pr-total-${i}">${totalHtml(i)}</div>` : ""}</div>`;
}
function setPartMark(i, part, v) {
  const R = PR.run, it = R.items[i], m = R.pgot[it.id] ||= {};
  if (m[part] === v) delete m[part]; else m[part] = v;
  noteScore(it);
  const nums = $(`.pr-nums[data-i="${i}"][data-part="${part}"]`), p = markParts(it).find(x => x.label === part);
  if (nums && p) nums.outerHTML = numsHtml(i, part, p.marks);
  const total = $(`#pr-total-${i}`), prog = $("#pr-progress");
  if (total) total.innerHTML = totalHtml(i);
  if (prog) prog.innerHTML = progressHtml();
  updateLeft();
}

// ---------- as a paper ----------
function renderPaper(main) {                               // one long page, Section 1 then 2; the clock in the corner
  const R = PR.run, mcq = R.items.filter(it => BY_ID[it.id].type === "mcq");
  const qHtml = (it, k) => {
    const e = BY_ID[it.id];
    return `<article class="pr-pq" id="pq-${k}"><div class="pr-qhead"><b>Question ${k + 1}</b><span class="dim">${esc(shortLabel(e))} · ${plural(itemMarks(it), "mark")}</span></div>
      <div class="pr-pq-body"><div class="desk pr-desk" data-draw="q" data-i="${k}"></div>${e.type === "mcq" ? `<div class="pr-mc" id="pr-mc-${k}">${mcPickHtml(k)}</div>` : ""}</div></article>`;
  };
  const sec = (title, list, from) => list.length ? `<h2 class="pr-section">${title} <span class="dim">${plural(list.reduce((s, it) => s + itemMarks(it), 0), "mark")}</span></h2>${list.map((it, j) => qHtml(it, from + j)).join("")}` : "";
  main.innerHTML = `${pagehead(R.name === "Your set" ? "Practice paper" : esc(R.name), `As a paper · ${plural(R.items.length, "question")} · ${plural(runMarks(), "mark")}${R.limit ? ` · ${minutes(R.limit)}` : ""}`,
      btn("Share", "share", { kind: "ghost", attrs: 'data-act="pr-share"' }))}
    <div class="pr-runbar">${sheetBtns()}<span class="grow"></span>
      ${btn("Finish and mark", "check", { kind: "primary", attrs: 'data-act="pr-finish"' })}</div>
    ${R.limit ? `<div class="pr-timer" id="pr-timer" role="timer" aria-live="off">${timerHtml()}</div>` : ""}
    <div class="pr-paper">${sec("Section 1 · multiple choice", mcq, 0)}${sec(mcq.length ? "Section 2" : "Questions", R.items.slice(mcq.length), mcq.length)}
      <div class="pr-paperend">${btn("Finish and mark", "check", { kind: "primary", attrs: 'data-act="pr-finish"' })}</div></div>`;
  drawDesks(main);
  if (R.limit) prTick = setInterval(tick, 1000);
}
function mcPickHtml(k) {                                   // a multiple-choice answer given on screen (optional): marked at the end
  const R = PR.run, it = R.items[k], chosen = R.chosen[it.id];
  return `<span class="pr-mark-label" title="Optional: marked when you finish">Answer</span><div class="answer-opts sm" role="radiogroup" aria-label="Your answer to question ${k + 1} (optional)">${"ABCDE".split("").map(x =>
    `<button class="answer-opt" role="radio" data-act="pr-pick" data-i="${k}" data-v="${x}" aria-checked="${chosen === x}">${x}</button>`).join("")}</div>`;
}

// ---------- marking a paper: the marking instructions as the papers set them out ----------
function renderMarking(main) {
  const R = PR.run, mcq = R.items.map((it, k) => [it, k]).filter(([it]) => BY_ID[it.id].type === "mcq"), written = R.items.map((it, k) => [it, k]).filter(([it]) => BY_ID[it.id].type === "written");
  const qbtn = (k, part, text) => `<button class="btn sm ghost pr-qbtn" data-act="pr-showq" data-i="${k}" data-part="${part}" title="Show the question${part === "q" ? "" : ` (${text})`}">${icon("eye")}<span class="lbl">${text}</span></button>`;
  const mcRows = mcq.map(([it, k]) => {
    const e = BY_ID[it.id], chosen = R.chosen[it.id];
    return `<tr id="mi-${k}" class="pr-mi-mc"><td class="mi-c">${k + 1}</td><td class="mi-c">${esc(e.answer)}</td><td class="mi-c">1</td>
      <td class="mi-side" id="pr-row-${k}">${markedState(it)}</td><td class="mi-side">${qbtn(k, "q", "Question")}</td></tr>`;
  }).join("");
  const section1 = mcq.length ? `<h2 class="pr-section">Section 1</h2>
      <table class="mi-table"><thead><tr><th>Question</th><th>Answer</th><th>Max<br>mark</th><th class="mi-side"><span class="sr">Your mark</span></th><th class="mi-side"></th></tr></thead><tbody>${mcRows}</tbody></table>` : "";
  const section2 = written.length ? `<h2 class="pr-section">${mcq.length ? "Section 2" : "Marking instructions"}</h2>${written.map(([it, k]) => {
    return `<section class="pr-mi-q" id="mi-${k}"><div class="pr-mi-row"><div class="desk pr-desk pr-msdesk" data-draw="ms" data-i="${k}"></div>
        <div class="pr-gutter" style="--n:${Math.max(...markParts(it).map(p => p.marks)) + 1}">${markParts(it).map(p => `<div class="pr-gitem" data-part="${p.label}">${numsHtml(k, p.label, p.marks)}${qbtn(k, p.label, p.label === "q" ? "Question" : label(p.label))}</div>`).join("")}</div></div>
      <div class="pr-mark pr-total" id="pr-total-${k}">${totalHtml(k)}</div></section>`;
  }).join("")}` : "";
  main.innerHTML = `${pagehead("Marking", `${esc(R.name)} · ${plural(R.items.length, "question")} · ${plural(runMarks(), "mark")}${R.used ? ` · done in ${minutes(R.used)}` : ""}`,
      `${leftHtml()}${btn("See the results", "right", { kind: "primary", attrs: 'data-go="practice" data-arg="results"' })}`)}
    <p class="hint pr-lead">Your paper's marking instructions. Marking is optional: give each part its mark beside its row, and the results show where you lost marks.${mcq.length ? " Multiple-choice answers you gave on screen are marked for you; tick the others you got right." : ""}</p>
    <div class="pr-marking nav-${state.lab.marknav}">${markNavHtml()}<div class="pr-mi">${section1}${section2}</div></div>
    <div class="pr-paperend">${leftHtml()}${btn("See the results", "right", { kind: "primary", attrs: 'data-go="practice" data-arg="results"' })}</div>`;
  drawDesks(main);
  spyObs.disconnect();
  for (const el of $$(".pr-mi-q, .pr-mi-mc", main)) spyObs.observe(el);
}
// The navigation at the left while marking (the Navigation option: a list, a grid of numbers or a rail of dots): each
// question by its mark (none yet, full, some, none; dashed when some parts have no mark), the one in view marked, a
// click to go to it
function markNavHtml() {
  const R = PR.run, style = state.lab.marknav, mcq = R.items.filter(it => BY_ID[it.id].type === "mcq").length;
  const item = (it, k) => {
    const m = markState(it), name = `Question ${k + 1}: ${PR_STEP[m.s]}${m.partial ? ", some parts not marked" : ""}`;
    return `<button class="pr-navitem" data-act="pr-jump" data-i="${k}" data-s="${m.s}" data-partial="${m.partial}" aria-label="${name}" title="${name}">
      <span class="pr-navnum">${k + 1}</span>${style === "list" ? `<span class="pr-navref">${esc(shortLabel(BY_ID[it.id]))}</span><span class="pr-navmark">${navMark(it)}</span>` : ""}</button>`;
  };
  const group = (title, from, to) => from < to ? `<div class="pr-navgroup">${style === "rail" ? "" : `<h3 class="pr-navtitle">${title}</h3>`}<div class="pr-navitems">${R.items.slice(from, to).map((it, j) => item(it, from + j)).join("")}</div></div>` : "";
  return `<nav class="pr-mnav ${style}" id="pr-mnav" aria-label="Questions">${group("Section 1", 0, mcq)}${group(mcq ? "Section 2" : "Questions", mcq, R.items.length)}</nav>`;
}
const navMark = it => { const got = prScore(it); return got == null ? "–" : `${got}/${prOf(it)}`; };
function updateNav() {                                     // (in place: the list keeps its scroll)
  PR.run.items.forEach((it, k) => {
    const el = $(`.pr-navitem[data-i="${k}"]`);
    if (!el) return;
    const m = markState(it);
    el.dataset.s = m.s; el.dataset.partial = m.partial;
    const mk = $(".pr-navmark", el);
    if (mk) mk.textContent = navMark(it);
  });
}
const spyObs = new IntersectionObserver(entries => {       // (the question in view, marked in the navigation)
  for (const en of entries) if (en.isIntersecting) {
    const k = en.target.id.slice(3);
    for (const el of $$(".pr-navitem")) el.toggleAttribute("aria-current", el.dataset.i === k);
  }
}, { rootMargin: "-35% 0px -60% 0px" });
function leftHtml() {                                      // how many parts (and multiple-choice questions) have no mark yet
  const R = PR.run;
  let n = 0;
  for (const it of R.items) n += BY_ID[it.id].type === "mcq" ? (prScore(it) == null ? 1 : 0) : markParts(it).filter(p => R.pgot[it.id]?.[p.label] == null).length;
  return `<span class="pr-left" data-done="${!n}">${n ? `${plural(n, "part")} not marked yet` : `${icon("check")}All marked`}</span>`;
}
const updateLeft = () => { for (const el of $$(".pr-left")) el.outerHTML = leftHtml(); updateNav(); };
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
function showQ(i, part) { PR.showQ = { i, part }; openQWindow(); }
function closeQ() { PR.showQ = null; $("#layer").innerHTML = ""; }

// ---------- the results ----------
function renderResults(main) {
  const R = PR.run, rows = R.items.map((it, i) => ({ it, i, e: BY_ID[it.id], got: prScore(it), of: prOf(it), topic: mainTopic(it) }));
  const marked = rows.filter(r => r.got != null), got = marked.reduce((s, r) => s + r.got, 0), of = marked.reduce((s, r) => s + r.of, 0);
  const lost = marked.filter(r => r.got < r.of);
  const bits = [];                                         // what was marked, part by part: {r, part, topic, got, of}
  for (const r of marked) {
    if (r.e.type === "mcq") { bits.push({ r, part: null, topic: r.topic, got: r.got, of: 1 }); continue; }
    const m = R.pgot[r.it.id] || {};
    for (const p of markParts(r.it)) if (m[p.label] != null) bits.push({ r, part: p.label, topic: p.topic || r.topic, got: m[p.label], of: p.marks });
  }
  const lostTopics = list => [...new Set(list.filter(x => x.got < x.of).map(x => x.topic))].join(" ");
  const head = pagehead("Results", `${esc(R.name)} · ${plural(rows.length, "question")}${R.used ? ` · done in ${minutes(R.used)}${R.limit ? ` (of ${minutes(R.limit)})` : ""}` : ""}`,
    `${btn("Do them again", "shuffle", { attrs: 'data-act="pr-again"' })}${btn("New set", "plus", { kind: "primary", attrs: 'data-act="pr-new"' })}`);
  const list = `<section class="panel"><div class="panel-head"><h2 class="panel-title">Each question</h2></div><div class="panel-body flush"><table class="dtable pr-qtable"><tbody>${rows.map(r => {
    const open = r.got == null ? 0 : markParts(r.it).filter(p => R.pgot[r.it.id]?.[p.label] == null).length, tops = lostTopics(bits.filter(x => x.r === r));
    return `<tr><td class="num">${r.i + 1}</td><td><a href="#" data-go="question" data-arg="${r.e.id}">${esc(shortLabel(r.e))}</a>${r.it.parts ? ` <span class="dim">${itemLeaves(r.it).map(p => label(p.label)).join(" ")}</span>` : ""}</td>
      <td class="pr-hide-s">${esc(shortTopic(r.topic))}</td><td class="num"><span class="pr-score" data-s="${r.got == null ? "none" : r.got >= r.of ? "full" : "lost"}">${r.got == null ? "Not marked" : `${r.got} / ${r.of}`}</span>${r.e.type === "written" && open > 0 ? `<span class="dim"> · ${plural(open, "part")} not marked</span>` : ""}</td>
      <td class="pr-tact">${tops ? btn("Similar", "practice", { kind: "ghost", sm: true, attrs: `data-act="pr-similar" data-topics="${tops}"` }) : ""}</td></tr>`;
  }).join("")}</tbody></table></div></section>`;
  if (!marked.length) {
    main.innerHTML = `${head}<div class="empty pr-nomarks"><span class="empty-icon">${icon("check")}</span><h2>Set done</h2>
        <p>You didn't enter any marks, so there is nothing to sum up. Enter them to see where you lost marks and to practise similar questions.</p>
        ${R.mode === "paper" ? btn("Mark the paper", "edit", { kind: "primary", attrs: 'data-go="practice" data-arg="mark"' }) : btn("Back to the questions", "left", { attrs: 'data-act="pr-reopen"' })}</div><div class="pr-results">${list}</div>`;
    return;
  }
  const topics = {};
  for (const x of bits) { const t = topics[x.topic] ||= { topic: x.topic, got: 0, of: 0, lost: [] }; t.got += x.got; t.of += x.of; if (x.got < x.of) t.lost.push(x); }
  const tlist = Object.values(topics).sort((a, b) => (b.of - b.got) - (a.of - a.got) || b.of - a.of);
  const byTopic = `<section class="panel"><div class="panel-head"><h2 class="panel-title">Where you lost marks</h2></div><div class="panel-body pr-topics">${tlist.map(t =>
    `<div class="pr-topic"><div class="pr-topic-head"><b>${esc(shortTopic(t.topic))}</b><span class="dim">${t.got} / ${t.of}${t.of > t.got ? ` · lost ${t.of - t.got}` : " · full marks"}</span>
        ${t.lost.length ? btn("Practise this topic", "practice", { kind: "ghost", sm: true, attrs: `data-act="pr-similar" data-topics="${t.topic}"` }) : ""}</div>
      <div class="pr-bar-track"><i style="width:${t.got / t.of * 100}%"></i></div>
      ${t.lost.length ? `<div class="chips">${t.lost.map(x => `<a class="tag" href="#" data-go="question" data-arg="${x.r.e.id}">Q${x.r.i + 1}${x.part && x.part !== "q" ? ` ${label(x.part)}` : ""} · ${x.got}/${x.of}</a>`).join("")}</div>` : ""}</div>`).join("")}</div></section>`;
  const stats = `<div class="stats pr-stats">
      ${panel("", `<div class="stat"><span class="stat-label">Your marks</span><span class="stat-value">${got}<small> / ${of}</small></span><span class="dim">${Math.round(got / of * 100)}%${marked.length < rows.length ? ` · ${marked.length} of ${rows.length} questions marked` : ""}</span></div>`)}
      ${panel("", `<div class="stat"><span class="stat-label">Marks lost</span><span class="stat-value">${of - got}</span><span class="dim">in ${plural(lost.length, "question")}</span></div>
        ${lost.length ? btn("Practise similar questions", "practice", { kind: "primary", attrs: `data-act="pr-similar" data-topics="${lostTopics(bits)}"` }) : ""}`)}</div>`;
  main.innerHTML = `${head}<div class="pr-results">${stats}${byTopic}${list}</div>`;
}
function similarTo(topics) {                               // questions on these topics, not in this set: untried first, then lost before
  const inSet = new Set(PR.run.items.map(it => it.id)), want = new Set(topics), rank = { new: 0, lost: 1, unmarked: 2, full: 3 };
  const pool = ENTRIES.filter(e => !inSet.has(e.id) && e.in_spec !== "no" && [...allTopics(e)].some(t => want.has(t)));
  return prShuffled(pool, Date.now()).sort((a, b) => rank[recState(a.id)] - rank[recState(b.id)]).slice(0, 10).map(e => e.id);
}

// ---------- the sheets beside the questions ----------
function renderSheets() {
  let box = $("#pr-sheets");
  if (!PR.sheet || state.page !== "practice") { box?.remove(); document.body.classList.remove("pr-sheets-open"); return; }
  if (!box) { box = document.createElement("div"); box.id = "pr-sheets"; box.className = "pr-sheets-side"; $("#app").appendChild(box); }
  document.body.classList.add("pr-sheets-open");             // (the page moves over for it, where there is room)
  const [title, pages] = PR_SHEETS[PR.sheet];
  box.innerHTML = `<div class="pr-sheets" role="complementary" aria-label="${title}">
      <div class="pr-sheets-head">${tabs([["data", "Data sheet"], ["rels", "Relationships"]], PR.sheet, "pr-sheet-tab")}${iconbtn("x", "Close", 'data-act="pr-sheet-close"')}</div>
      <div class="pr-sheets-body">${pages.map((src, k) => `<img src="${src}" alt="${title}, page ${k + 1}" loading="lazy">`).join("")}</div></div>`;
}

// ---------- sharing ----------
// A shared set in a short link: each question as three characters (its series, year, paper and number packed into 18
// bits), what the parts match as a character per topic, kind and relationship (their places in the taxonomy), the mode
// as one letter. 3 characters a question: a full exam's 40 or so make about 130, and the whole bank fits a QR code.
const B64 = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_";
const SERIES_KEYS = ["modern", "old_higher", "revised_higher"], ID_RX = /^(modern|old_higher|revised_higher)_(\d{4})_p(\d)_q(\d+)$/;
const MATCH_KEYS = { topics: Object.keys(T.topics), kinds: T.kinds, rels: [...new Set(Object.values(T.formulas).flat())] };
function codeOf(id) {
  const [, s, y, p, q] = id.match(ID_RX), n = ((SERIES_KEYS.indexOf(s) * 32 + (+y - 2000)) * 2 + (+p - 1)) * 64 + +q;
  return B64[n >> 12 & 63] + B64[n >> 6 & 63] + B64[n & 63];
}
function idOf(c) {
  const n = B64.indexOf(c[0]) << 12 | B64.indexOf(c[1]) << 6 | B64.indexOf(c[2]);
  return `${SERIES_KEYS[n >> 12]}_${2000 + (n >> 7 & 31)}_p${(n >> 6 & 1) + 1}_q${n & 63}`;
}
function shareLink(ids, match, mode) {
  const m = match ? ["topics", "kinds", "rels"].map(k => (match[k] || []).map(v => B64[MATCH_KEYS[k].indexOf(v)] || "").join("")).join(".") : "";
  return `${location.href.split("#")[0]}#practice.s-${ids.map(codeOf).join("")}!${m}!${mode === "paper" ? "p" : "1"}`;
}
function openLink(arg) {                                   // a shared set: its questions in the setup, its mode chosen
  const [codes = "", m = "", mode = "1"] = arg.split("!");
  const list = (codes.match(/.{3}/g) || []).map(idOf).filter(id => BY_ID[id]);
  if (!list.length) return toast("This link has no questions we know");
  const parts = m.split("."), match = Object.fromEntries(["topics", "kinds", "rels"].map((k, j) => [k, [...(parts[j] || "")].map(c => MATCH_KEYS[k][B64.indexOf(c)]).filter(Boolean)]).filter(([, v]) => v.length));
  PR.mode = mode === "p" ? "paper" : "one";
  practiseFrom({ from: "link", ids: list, name: "A set shared with you", match: Object.keys(match).length ? match : null });
}
let qrLib = null;                                          // (the QR code maker, loaded the first time a set is shared)
const loadQr = () => qrLib ||= new Promise((ok, fail) => {
  const s = document.createElement("script");
  s.src = "https://cdn.jsdelivr.net/npm/qrcode-generator@1.4.4/qrcode.js";
  s.onload = () => ok(window.qrcode);
  s.onerror = () => { qrLib = null; fail(); };
  document.head.appendChild(s);
});
function share(ids, match, mode) {                         // the link, and a QR code of it to scan from a board or a phone
  const link = shareLink(ids, match, mode);
  dialog("Share this set", `<p>Anyone with the link gets the same ${plural(ids.length, "question")} in Practice${mode === "paper" ? ", as a paper" : ""}. Their answers and marks stay in their own browser.</p>
    <div class="pr-qr" id="pr-qr"><span class="hint">Making the QR code…</span></div>
    <label class="field text pr-sharefield"><span class="sr">Link</span><input id="pr-link" readonly value="${esc(link)}"></label>`,
    [["Close", "", null], ["Copy the link", "primary", () => {
      if (navigator.clipboard?.writeText) navigator.clipboard.writeText(link).then(() => toast("Link copied"), () => toast("Copy it from the box"));
      else toast("Copy it from the box");
    }]]);
  $("#pr-link")?.select();
  loadQr().then(qrcode => {
    const box = $("#pr-qr");
    if (!box) return;
    try {
      const qr = qrcode(0, "L");
      qr.addData(link);
      qr.make();
      box.innerHTML = qr.createSvgTag(Math.max(2, Math.floor(220 / qr.getModuleCount())), 3);
    } catch { box.innerHTML = `<span class="hint">Too many questions for a QR code: share the link.</span>`; }
  }, () => { const box = $("#pr-qr"); if (box) box.innerHTML = `<span class="hint">The QR code couldn't load.</span>`; });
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
    case "pr-count": PR.count = d.v; return prRefresh();
    case "pr-fullexam": PR.custom.marks = { mcq: 25, written: 130 }; return prRefresh();
    case "pr-customby": PR.customBy = d.v; return prRefresh();
    case "pr-cstep": {                                     // (written marks go in fives)
      const c = PR.custom[PR.customBy], step = PR.customBy === "marks" && d.k === "written" ? 5 : 1;
      c[d.k] = Math.max(0, c[d.k] + +d.d * step);
      return prRefresh();
    }
    case "pr-order": PR.order = d.v; return prRefresh();
    case "pr-mode": PR.mode = d.v; return prRefresh();
    case "pr-timer": PR.timer = d.v; return prRefresh();
    case "pr-unsrc": PR.src = null; PR.count = "10"; PR.order = "shuffle"; return prRefresh();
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
    case "pr-go": R.seen.add(R.i); R.i = Math.max(0, Math.min(R.items.length - 1, +d.i)); render(); return window.scrollTo(0, 0);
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
      noteScore(it);
      $("#pr-answer").innerHTML = answerHtml(); $("#pr-progress").innerHTML = progressHtml();
      $(".pr-one").classList.add("wide");                  // (the question moves over for the scheme)
      if (state.lab.m1marks === "bar") $("#pr-markbar").innerHTML = markBarHtml(R.i);
      return drawDesks($("#pr-answer"));
    }
    case "pr-pmark": return setPartMark(+d.i, d.part, +d.v);
    case "pr-end": R.seen.add(R.i); R.finished = true; return go("practice", "results");
    case "pr-reopen": R.finished = false; R.i = 0; return go("practice", "do");
    case "pr-pick": { const it = R.items[+d.i]; R.chosen[it.id] = R.chosen[it.id] === d.v ? undefined : d.v; if (!R.chosen[it.id]) delete R.chosen[it.id]; $(`#pr-mc-${d.i}`).innerHTML = mcPickHtml(+d.i); return; }
    case "pr-pause": { if (R.pausedAt) { R.paused += Date.now() - R.pausedAt; R.pausedAt = null; } else R.pausedAt = Date.now(); return tick(); }
    case "pr-finish": return dialog("Finish and mark?", `<p>You'll mark your answers against the marking instructions next${R.limit && elapsed() < R.limit ? `, with ${clock(R.limit - elapsed())} still on the clock` : ""}.</p>`,
      [["Keep going", "", null], ["Finish and mark", "primary", () => {
        R.used = elapsed(); R.finished = true;
        for (const it of R.items) noteScore(it);
        go("practice", "mark");
      }]]);
    case "pr-showq": return showQ(+d.i, d.part);
    case "pr-jump": return $(`#mi-${d.i}`)?.scrollIntoView({ behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth", block: "start" });
    case "pr-showq-close": if (d.scrim && ev.target !== t) return; return closeQ();
    case "pr-again": return startRun(R.items.map(it => BY_ID[it.id]), { match: R.match, mode: R.mode, timer: R.timer, name: R.name });
    case "pr-new": PR.src = null; return go("practice");
    case "pr-similar": {
      const topics = d.topics.split(" "), ids = similarTo(topics);
      if (!ids.length) return toast("No similar questions left to practise");
      return practiseFrom({ from: "similar", ids, name: `Similar questions: ${topics.map(shortTopic).join(", ")}`, match: { topics } });
    }
    case "pr-sheet": PR.sheet = PR.sheet === d.v ? null : d.v; renderSheets(); for (const b of $$("[data-act=pr-sheet]")) b.setAttribute("aria-pressed", String(PR.sheet === b.dataset.v)); return;
    case "pr-sheet-tab": PR.sheet = d.v; renderSheets(); for (const b of $$("[data-act=pr-sheet]")) b.setAttribute("aria-pressed", String(PR.sheet === b.dataset.v)); return;
    case "pr-sheet-close": PR.sheet = null; renderSheets(); for (const b of $$("[data-act=pr-sheet]")) b.setAttribute("aria-pressed", "false"); return;
  }
});
document.addEventListener("change", ev => {
  if (state.page !== "practice") return;
  const t = ev.target, R = PR.run;
  if (t.dataset.prTopic) { t.checked ? PR.f.topics.add(t.dataset.prTopic) : PR.f.topics.delete(t.dataset.prTopic); return prRefresh(); }
  if ("prSpec" in t.dataset) { PR.f.spec = t.checked; return prRefresh(); }
  if (t.dataset.prCustom) { PR.custom[PR.customBy][t.dataset.prCustom] = Math.max(0, Math.round(+t.value || 0)); return prRefresh(); }
  if (t.dataset.prOk) { const it = R.items[+t.dataset.prOk]; R.mcOk[it.id] = t.checked; for (const x of R.items) if (BY_ID[x.id].type === "mcq") noteScore(x); return updateLeft(); }
});
document.addEventListener("keydown", ev => {
  if (state.page !== "practice" || ev.target.closest?.("input, select, textarea") || ev.ctrlKey || ev.metaKey || ev.altKey) return;
  const R = PR.run;
  if (ev.key === "Escape") {
    if (PR.sheet) { PR.sheet = null; renderSheets(); }
    else if (PR.showQ) closeQ();
    return;
  }
  const k = ev.key.toUpperCase();
  if (state.arg !== "do" || !R || R.finished || k.length !== 1 || !"ABCDE".includes(k)) return;
  const it = R.items[R.i];
  if (BY_ID[it.id].type !== "mcq") return;
  if (R.mode === "one") $(`[data-act="pr-choose"][data-v="${k}"]`)?.click();
});
addEventListener("hashchange", () => {                     // (leaving Practice: its windows close)
  if (!location.hash.startsWith("#practice")) { PR.sheet = null; PR.showQ = null; renderSheets(); }
});
