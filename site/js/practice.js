// Practice: doing questions on screen. A short setup (a few of Browse's filters, with Practice's own choices, and the
// rest in All filters; or the questions Browse, the paper, results or a shared link sent here), in two columns: what
// across the page; how (the mode as two cards, how many, the order, a timer) and Start at the side. Two modes: one at a
// time (each question with the parts that match the filters and the answer beside it, its marking scheme once the
// question is done, a multiple-choice answer marked as it is clicked; a progress bar a step per question) and as a
// paper (one long page, an optional timer from the marks in the corner, then marked against the marking scheme set
// out as the papers' is, each part with its mark and its question in a window). Marks are optional, entered part by
// part as a bar of numbers; with marks, the results start with where marks were lost and offer similar questions. The
// course's sheets open in a panel at the side; a set goes as a short link (and a QR code); each try goes into the
// practice record (app.js). Under the setup, Your practice: the marks of the sets done in a period chosen, by topic, and
// each past set, which opens its results.

// ---------- the setup ----------
const PR = {
  src: null,                                               // questions sent here: {from, ids, name, match, onCourse, parts}; null: the filters below
  similar: null,                                           // the filters set by Practise similar, until a set starts: where from ("results", a past set's "past-<id>", "setup")
  units: new Set(), relQ: "", more: false,           // the units opened, the relationships' find box, All filters open
  opts: false,                                             // More options open (the order)
  count: "10", customBy: "marks", order: "shuffle", mode: "one", timer: "off", seed: newSeed(),   // count: a number, "0" (all) or "custom" (so many of each section)
  mcFirst: false,                                          // order: listed (as sent), shuffle or paper (newest paper first); mcFirst: multiple choice first
  custom: null,                                            // a custom set's sizes (prCustom), the course's own
  run: null,                                               // the set being done (startRun)
  sheet: null, showQ: null, resultsY: 0,                   // the sheet open in the panel; a part's question shown while marking; the results' scroll
  z: 1,                                                    // a paper's pages' size at rest, px per pt (prFit)
  marksOpen: false,                                        // a phone's marks panel opened from its one line (answerHtml)
  allTopics: false, allSets: false,                        // Your practice: every topic shown, every past set listed
};
// The filters' choices are Browse's (browse.js: B.sel, kept for each course there), so a filter chosen on either page is
// chosen on both; Browse's search and order stay its own
Object.defineProperty(PR, "sel", { get: () => B.sel, set: v => { B.sel = v; }, enumerable: true });
perCourse(PR, () => ({ src: null, similar: null, units: new Set(), relQ: "", run: prKept(), sheet: null, showQ: null, resultsY: 0, custom: prCustom(), allTopics: false, allSets: false }));
// A custom set's sizes to start from, for each of the course's sections: by marks about 40% of the
// section's in the exam (a written section's in fives), by questions ten multiple choice and four of a written section
function prCustom() {
  const marks = {}, questions = {};
  for (const [k] of courseSections()) {
    const m = (C.profile.exam?.[k]?.marks ?? 50) * 0.4;
    marks[k] = k === "mcq" ? Math.round(m) : Math.max(5, Math.round(m / 5) * 5);
    questions[k] = k === "mcq" ? 10 : 4;
  }
  return { marks, questions };
}
// The set being done, kept in this browser for each course ({course: run}, its questions seen as a list), so a reload,
// or a tab the browser dropped, finds it again: written after each click, key or change on Practice and when the page
// is hidden. A set not finished comes back with its clock stopped where it was last kept, until Carry on.
const prRuns = store.get("practice", {});
store.watch("practice", {}, v => refill(prRuns, v));       // (another tab's sets, each course's its own)
function prKept() {
  const R = prRuns[C.id], items = R?.items.filter(it => C.byId[it.id]);
  if (!items?.length) return null;
  return { ...R, id: R.id || R.start.toString(36), items, i: Math.min(R.i, items.length - 1), seen: new Set(R.seen), pausedAt: R.finished ? R.pausedAt : R.pausedAt ?? R.keptAt };
}
function prKeep() {                                        // (this course's set only: the others as stored)
  const run = PR.run && { ...PR.run, seen: [...PR.run.seen], keptAt: Date.now() };
  store.change("practice", {}, v => { if (run) v[C.id] = run; else delete v[C.id]; }, prRuns);
  prSetNote(PR.run);
}
const PR_TIMERS = [["off", "No timer"], ["reduced", "Less time (−20%)"], ["exam", "Exam pace"], ["extra", "Extra time (+25%)"]];
const PR_FACTOR = { off: 0, exam: 1, extra: 1.25, reduced: 0.8 };
const pace = section => { const x = C.profile.exam?.[section]; return x ? x.minutes * 60 / x.marks : 0; };   // s a mark, as in the course's exam (none: no such section)
const bySection = list => courseSections().flatMap(([k]) => list.filter(e => sectionOf(e) === k));   // (Section 1, then 2; Paper 1, then 2)
const sheetOf = id => id?.startsWith("supp:") ? suppById(id) : id?.startsWith("src:") ? sourceById(id) : C.sheets.find(s => s.id === id);
// the sources and supplementary sheets of the questions on the screen: the one shown (one at a time), or the set's
// (as a paper)
const prShown = () => { const R = PR.run; return !R || state.arg !== "do" ? [] : (R.mode === "one" ? [R.items[R.i]] : R.items).filter(Boolean).map(it => ({ id: it.id, keep: withRevealed(it.id, it.parts) })); };
function ctxSupps() {
  const seen = new Set();                                  // (a case study several share, one's copy: the
  const same = s => s.n === "case" ? `${s.paper}:${caseOf(C.byId[s.q])}` : s.id;   //  paper's, each question holding it)
  return prShown().flatMap(it => sidesOf(it.id, it.keep)).filter(s => !seen.has(same(s)) && seen.add(same(s)));
}

const prShuffled = (list, seed) => [...list].sort(shuffledBy(seed));
// a set's questions sharing a case study or booklet one after another, where the first of them falls: its pages read once
const caseOf = e => e.case_at ?? e.sources_h;              // (a case study's: where it is printed, else how tall it is)
const sharedOf = e => e.sources?.includes("case") ? `case:${e.source?.paper}:${caseOf(e)}` : e.supp?.length ? `supp:${e.source?.paper}:${e.supp[0]}` : null;
function together(list) {
  const groups = new Map(), out = [];
  for (const e of list) {
    const k = sharedOf(e), g = k != null && groups.get(k);
    if (g) g.push(e); else { const fresh = [e]; out.push(fresh); if (k != null) groups.set(k, fresh); }
  }
  return out.flat();
}

const prPool = () => pool(PR).filter(e => passes(e, null, PR));   // what the setup's filters give (Browse's filters, Practice's own choices)
const prFiltered = () => { redraw(); renderMore(); };       // (a filter changed: the setup and the All filters window again)
const prCandidates = () => PR.src ? PR.src.ids.map(id => C.byId[id]).filter(Boolean) : prPool();
// "Multiple choice first" is offered one at a time (a paper's sections already put it first), where the order is not
// As sent and the set holds both types
const prMcOffered = () => PR.mode === "one" && PR.order !== "listed" && new Set(prCandidates().map(e => e.type)).size > 1;
function prChosen() {                                      // the setup's questions in order, as many as asked for
  let list = prCandidates();
  if (PR.order === "shuffle") list = prShuffled(list, PR.seed);
  else if (PR.order === "paper") list = [...list].sort(newestFirst);
  if (PR.count === "custom") {                             // so many of each section: questions, or marks (a written
    const c = PR.custom[PR.customBy], keep = new Set(), match = prMatch();   // section's questions up to that many)
    for (const [k] of courseSections()) {
      const of = list.filter(e => sectionOf(e) === k);
      if (PR.customBy === "questions" || k === "mcq") { of.slice(0, c[k] ?? 0).forEach(e => keep.add(e)); continue; }
      let left = c[k] ?? 0;
      for (const e of of) if (left > 0) { const m = shownMarks(e, match); if (m <= left) { keep.add(e); left -= m; } }
    }
    list = list.filter(e => keep.has(e));
  } else if (+PR.count) list = list.slice(0, +PR.count);
  if (PR.order === "shuffle") list = together(list);
  if (PR.mode === "paper") list = bySection(list);
  else if (PR.mcFirst && prMcOffered()) list = [...list.filter(e => e.type === "mcq"), ...list.filter(e => e.type !== "mcq")];   // (after choosing: the same mix)
  return list;
}
// what the parts shown must match ({topics, kinds, rels}: lists, each optional), from the setup or what sent the questions
const prMatch = () => PR.src ? PR.src.match || null : filterMatch(PR);
// whether parts off the current course are left out: as the setup's filters say, or as Browse's did for a set it sent
const prOnCourse = () => PR.src ? PR.src.onCourse ?? true : filterOnCourse(PR);
// a question's parts shown (partsShown, browse.js); a paper is practised as it was made, with the parts it keeps
// (BD.keep: what Browse's filters or the course left out when it was added, or the parts chosen: an
// off-course part left out of the paper was practised)
const prParts = (e, match) => PR.src?.parts ? (PR.src.parts[e.id] ? keptParts(e, PR.src.parts[e.id]) : null) : partsShown(e, match, prOnCourse());
const shownMarks = (e, match) => keptMarks(e, prParts(e, match));
function matchText(m) {
  const bits = [m.topics?.length && m.topics.map(shortTopic).join(", "), m.kinds?.length && m.kinds.map(k => kindName(k).toLowerCase()).join(", "),
                m.rels?.length && `using ${m.rels.map(relText).join(", ")}`, m.demand?.length && m.demand.map(d => DEMAND_NAMES[d].toLowerCase()).join(" or "),
                m.hard?.length && m.hard.map(h => h === "yes" ? "challenging" : "not challenging").join(" or ")].filter(Boolean);
  return bits.join("; ");
}

// ---------- a set being done ----------
const itemLeaves = it => leafParts(C.byId[it.id]).filter(p => !it.parts || it.parts.includes(p.label));
const itemMarks = it => keptMarks(C.byId[it.id], it.parts);
const runMarks = () => sum(PR.run.items, itemMarks);
function mainTopic(it) {                                   // the topic carrying most of what is shown
  const by = {};
  for (const p of itemLeaves(it)) if (p.topic) by[p.topic] = (by[p.topic] || 0) + p.marks;
  return Object.entries(by).sort((a, b) => b[1] - a[1])[0]?.[0] || C.byId[it.id].topics[0];
}
function startRun(list, { match = null, parts = e => prParts(e, match), mode = PR.mode, timer = PR.timer, name = "Your set" } = {}) {
  const items = (mode === "paper" ? bySection(list) : list).filter(e => C.byId[e.id]).map(e => ({ id: e.id, parts: parts(e) }));
  if (!items.length) return toast("No questions to practise");
  const start = Date.now();
  PR.run = { id: start.toString(36), items, match, mode, timer: mode === "paper" ? timer : "off", name, i: 0,
             chosen: {}, done: {}, hid: {}, pgot: {}, mcOk: {}, seen: new Set(), start, paused: 0, pausedAt: null, finished: false, used: 0 };
  const R = PR.run;
  inkSetsLeft();                                           // (the set before's drawings dropped)
  R.limit = Math.round(sum(items, it => itemMarks(it) * pace(sectionOf(C.byId[it.id]))) * PR_FACTOR[R.timer]);
  PR.showQ = null; PR.similar = null;
  go("practice", "do");
}
function practiseFrom(src) {                               // questions sent from Browse or the paper: to the setup
  prSource(src);
  go("practice");
}
function prSource(src) {
  PR.src = src;
  PR.count = src.from === "link" || src.ids.length <= 20 ? "0" : "20";   // (a shared set: all of it)
  PR.order = "listed"; PR.mcFirst = false;                 // (as sent, whatever sent it)
}
// Marks are entered part by part (a question without parts as one, "q"; an essay its scheme's criteria, "c1"…, or one
// "q" with its bands); a question's mark is its marked parts', out of what those parts are worth
const markParts = it => {
  const ls = itemLeaves(it), cs = C.byId[it.id].criteria;
  if (ls.length) return ls;
  if (cs?.length > 1) return cs.map((c, k) => ({ label: `c${k + 1}`, name: c.name, marks: c.marks, bands: c.bands, topic: null }));
  return [{ label: "q", marks: itemMarks(it), bands: cs?.[0].bands, topic: null }];
};
const markName = p => p.name || (p.label === "q" ? "Question" : label(p.label));
// An either/or question's alternatives (e.alternatives) may both be marked: it takes the higher's marks, the other's bars
// greyed (once one is marked, the other; once both, the lower)
// (each takes the set it is in: the one being done, or a past one)
function prAlt(it, R = PR.run) {                           // the alternative counted: the higher marked (none marked: null)
  const e = C.byId[it.id], m = R.pgot[it.id] || {};
  let best = null, top = -1;
  for (const a of e.alternatives || []) {
    const marked = markParts(it).filter(p => altOf(e, p.label) === a && m[p.label] != null), got = sum(marked, p => m[p.label]);
    if (marked.length && got > top) [best, top] = [a, got];
  }
  return best;
}
function prCounted(it, R = PR.run) {                       // the parts whose marks count: an either/or's in the alternative counted
  const e = C.byId[it.id], ps = markParts(it);             //  (none marked yet: the first shown)
  const a = e.alternatives && (prAlt(it, R) || e.alternatives.find(x => ps.some(p => altOf(e, p.label) === x)));
  return a ? ps.filter(p => [null, a].includes(altOf(e, p.label))) : ps;
}
const prOpen = (it, R = PR.run) => prCounted(it, R).filter(p => R.pgot[it.id]?.[p.label] == null).length;   // (its parts that count, not marked)
function prScore(it, R = PR.run) {                         // a question's mark, or undefined (not marked)
  const e = C.byId[it.id];
  if (e.type === "mcq") {
    if (R.chosen[it.id]) return R.chosen[it.id] === e.answer ? e.marks : 0;
    if (R.mode === "paper" && R.items.some(x => R.mcOk[x.id])) return R.mcOk[it.id] ? e.marks : 0;   // (ticked when marking: unticked ones are wrong)
    return undefined;
  }
  const m = R.pgot[it.id] || {}, marked = prCounted(it, R).filter(p => m[p.label] != null);
  return marked.length ? sum(marked, p => m[p.label]) : undefined;
}
function prOf(it, R = PR.run) {                            // what the marked parts are worth (all of it when none is marked)
  const m = R.pgot[it.id] || {}, marked = C.byId[it.id].type === "written" ? prCounted(it, R).filter(p => m[p.label] != null) : [];
  return marked.length ? sum(marked, p => p.marks) : itemMarks(it);
}
// A set's marks: each question ({it, i, e, got, of, topic}), and what was marked part by part ({r, part, topic, got, of}: a
// multiple-choice question as one)
function prTally(R) {
  const rows = R.items.map((it, i) => ({ it, i, e: C.byId[it.id], got: prScore(it, R), of: prOf(it, R), topic: mainTopic(it) }));
  const bits = [];
  for (const r of rows) {
    if (r.got == null) continue;
    if (r.e.type === "mcq") { bits.push({ r, part: null, topic: r.topic, got: r.got, of: r.of }); continue; }
    const m = R.pgot[r.it.id] || {};
    for (const p of prCounted(r.it, R)) if (m[p.label] != null) bits.push({ r, part: p.label, name: p.name, topic: p.topic || r.topic, got: m[p.label], of: p.marks });
  }
  return { rows, bits };
}
// A mark's colour, by the grade it would be in the exam: A from 85% (band 1) and from 70%, B from 60%, C from 50%, then D
// and below
const prGrade = (got, of) => { const p = of ? got / of * 100 : 0; return p >= 85 ? "a1" : p >= 70 ? "a2" : p >= 60 ? "b" : p >= 50 ? "c" : "d"; };
const noteScore = it => { const got = prScore(it); noteTry(it.id, got ?? null, got == null ? itemMarks(it) : prOf(it)); };

// the time: limit and elapsed in seconds
const elapsed = () => { const R = PR.run; return Math.floor((Date.now() - R.start - R.paused - (R.pausedAt ? Date.now() - R.pausedAt : 0)) / 1000); };
const clock = s => { s = Math.abs(s); const h = Math.floor(s / 3600), m = Math.floor(s / 60) % 60, x = s % 60; return `${h ? `${h}:${String(m).padStart(2, "0")}` : m}:${String(x).padStart(2, "0")}`; };
const minutes = s => { const t = Math.max(1, Math.round(s / 60)), h = Math.floor(t / 60); return h ? `${h} h${t % 60 ? ` ${t % 60} min` : ""}` : `${t} min`; };   // (rounded first: 7,170 s is 2 h)
const timeLeft = () => PR.run.limit - elapsed();
const timeCls = left => `pr-time${left < 0 ? " over" : left < 300 ? " low" : ""}`;
const timeWords = left => left < 0 ? `Time's up · +${clock(left)}` : `${clock(left)} left`;
function timerHtml() {
  const R = PR.run, left = timeLeft();
  return `<span class="${timeCls(left)}">${icon("clock")}<b>${timeWords(left)}</b></span>
    ${iconbtn(R.pausedAt ? "play" : "pause", R.pausedAt ? "Continue" : "Pause", 'data-act="pr-pause"', "pr-pausebtn")}`;
}
// Each second only the clock's words change: Pause keeps its place and its focus; pressed, it is
// changed where it is. Time's up is said once, in a toast (a live region)
let prTick = 0;
function tick() {
  const el = $("#pr-timer"), R = PR.run;
  if (!el || !R || R.finished) { clearInterval(prTick); prTick = 0; return; }
  const left = timeLeft(), time = $(".pr-time", el), b = $(".pr-pausebtn", el), name = R.pausedAt ? "Continue" : "Pause";
  time.className = timeCls(left);
  time.querySelector("b").textContent = timeWords(left);
  if (b.getAttribute("aria-label") !== name) { b.innerHTML = icon(R.pausedAt ? "play" : "pause"); b.setAttribute("aria-label", name); b.title = name; }
  if (left < 0 && !R.saidUp) { R.saidUp = true; toast("Time's up. Continue, or finish and mark."); }
}

// ---------- drawing: a question with the parts shown, its scheme, one part's question ----------
function trimmed(q, keep, n = null) {                      // the question with only the pieces kept (null: all); a scheme numbered n
  const source = n == null ? q.source : { ...q.source, q: n };   // (a question's number is drawQuestion's num: the printed one's place kept)
  if (!keep) return { ...q, source };
  const pieces = framesKept(q.pieces, keep), ms = framesKept(q.ms, keep);   // (a part kept keeps the frame it is printed in)
  return { ...q, source, pieces: Object.fromEntries(Object.entries(q.pieces).filter(([k]) => k === "stem" || pieces.has(k))),
           ms: Object.fromEntries(Object.entries(q.ms || {}).filter(([k]) => k === "q" || ms.has(k))) };
}
// desks drawn as they come near the screen (their question loaded first): data-draw q (the question), ms (its marking
// scheme), part (one part's question, data-part); data-i: the item
const deskObs = new IntersectionObserver(entries => {
  for (const en of entries) if (en.isIntersecting && en.target.isConnected) { deskObs.unobserve(en.target); drawDesk(en.target); }   // (its page may have gone meanwhile)
}, { rootMargin: "800px" });
const gutterObs = new ResizeObserver(entries => { for (const en of entries) placeGutter(en.target); });
const widthObs = widthFitter();
function drawDesks(root) { for (const d of $$(".pr-desk:not(.drawn)", root)) deskObs.observe(d); }
function drawDesk(desk) {
  desk.classList.add("drawn");
  whenLoaded(desk, PR.run.items[+desk.dataset.i].id, q => paintDesk(desk, q), () => loadFailed(desk));
}
function paintDesk(desk, q) {
  const it = PR.run.items[+desk.dataset.i], id = it.id, kind = desk.dataset.draw;
  const ps = it.parts, n = +desk.dataset.i + 1;
  const answer = q.type === "mcq" && (PR.run.done[id] || PR.run.finished) ? C.byId[id].answer : null;   // (boxed once answered, or when marking,
  const chosen = PR.run.chosen[id], wrong = answer && chosen !== answer ? chosen : null;                //  with the letter given where it was wrong)
  const pick = q.type === "mcq" && !answer ? { act: PR.run.mode === "one" ? "pr-choose" : "pr-pick", i: n - 1, chosen } : null;   // (until then its options are clicked as printed)
  const spaces = (frame, h) => INK.open && INK.spaces || inkBelow(id, frame, h);   // (open as you draw; else those drawn in)
  desk.innerHTML = "";
  if (kind === "q") sheetInto(desk, drawQuestion(q, { num: n, answer, wrong, pick, spaces, ...cutsOf(id, ps) }), {}, QS_WORDS);
  else if (kind === "part") sheetInto(desk, drawQuestion(trimmed(q, desk.dataset.part === "q" ? null : keptParts(q, [desk.dataset.part])), { num: n, answer, wrong, spaces }), {}, QS_WORDS);
  else schemeInto(desk, trimmed(q, null, n), ps, { pad: 14, cls: "scheme-sheet" });
  fit(desk);
  widthObs.observe(desk);
  if (kind === "q") sheetsWidth();
  if (kind === "ms" && desk.nextElementSibling?.classList.contains("pr-gutter")) gutterObs.observe(desk);
}
// Draw opened or closed, or Expand answer spaces switched: the questions drawn again with their answer spaces opened or
// closed, the part at the top of the view kept where it is on the screen (one looked into as its space closes: what is
// under it, moved up). With Expand answer spaces off, a space closes as its drawing is erased
const hasSpaces = q => bdLined() ? !q.criteria : !!(q.space || q.parts?.some(p => p.space) || Object.values(q.pieces || {}).some(p => p.spaces?.length));
const qDesks = () => state.page === "practice" ? $$('.pr-desk.drawn:is([data-draw="q"], [data-draw="part"])') : [];
addEventListener("inkopen", () => {
  if ($(".pr-pages")) return prRelay();
  respace(qDesks().filter(d => hasSpaces(C.q[PR.run.items[+d.dataset.i].id] || {})));
});
addEventListener("inkchange", () => {
  if (!INK.open || INK.spaces) return;
  if ($(".pr-pages")) return prAsked.some(([id, frame, h, open]) => inkBelow(id, frame, h) !== open) && prRelay();
  respace(qDesks().filter(d => $$(".q-space", d).some(s => {
    let f = s.previousElementSibling;
    while (f && !f.dataset.key) f = f.previousElementSibling;
    return f && !inkBelow(PR.run.items[+d.dataset.i].id, f.dataset.key, f.offsetHeight);
  })));
});
function respace(desks) {                                   // (the line at the top of each frame kept there)
  for (const d of desks) {
    const v = $(":scope > .zm-view", d), top = v?.getBoundingClientRect().top;
    const at = v && $$(".qdraw > [data-key]", d).find(f => f.getBoundingClientRect().bottom > top), key = at?.dataset.key, y = at?.getBoundingClientRect().top;
    paintDesk(d, C.q[PR.run.items[+d.dataset.i].id]);
    const now = at && $$(".qdraw > [data-key]", d).find(f => f.dataset.key === key);
    if (now) $(":scope > .zm-view", d).scrollTop += now.getBoundingClientRect().top - y;
  }
}
// Each part's mark and Question button beside the row of the scheme that draws it, resolved as the scheme
// resolves it: its own row, or the row it is printed in (`same`), else a part's over it, else one under it, else the
// question's; bars sharing a row one under another. A part no row draws (its scheme row missing) goes under the bar
// before it: a bar is never hidden while its part is counted
function rowOf(desk, q, l) {
  const ms = q.ms || {}, byLabel = partsByLabel(q), at = k => k ? $(`[data-piece="${k}"]`, desk) : null, drawn = k => at(ms[k]?.same ?? k);
  if (l === "q") return $("[data-piece]", desk);
  for (let k = l; k; k = byLabel[k]?.parent) { const r = drawn(k); if (r) return r; }
  const sub = (q.parts || []).find(p => p.label.startsWith(`${l}.`) && drawn(p.label));
  return sub ? drawn(sub.label) : at("q");
}
function placeGutter(desk) {
  const gut = desk.nextElementSibling;
  if (!gut || getComputedStyle(gut).position !== "relative") return;
  const q = C.q[PR.run.items[+desk.dataset.i].id], top = gut.getBoundingClientRect().top;
  let last = -Infinity;
  for (const b of $$(".pr-gitem", gut)) {
    const row = q && rowOf(desk, q, b.dataset.part);
    const y = Math.max(row ? row.getBoundingClientRect().top - top + 2 : 0, last + 4);
    b.style.top = `${y}px`;
    b.style.visibility = "visible";
    last = y + b.offsetHeight;
  }
}

// ---------- the page ----------
// whether the page drawn shows questions (a set being done, or its marking): the setup and the results show none
const prShowsQuestions = () => { const R = PR.run; return (state.arg === "do" && !!R && !R.finished) || (state.arg === "mark" && R?.mode === "paper"); };
function renderPractice(main) {
  const R = PR.run;
  if (location.hash.startsWith("#s-")) {                   // (a shared set's link: opened once, then the address is Practice's)
    const link = location.hash.slice(3);
    history.replaceState(null, "", location.pathname);
    openLink(link);
  }
  clearInterval(prTick); prTick = 0;
  gutterObs.disconnect(); widthObs.disconnect(); prPagesObs.disconnect();
  if (state.arg === "do" && R?.finished && R.mode === "one") R.finished = false;   // (Back from the results: the questions again)
  suppFollow();                                            // (before drawing: the sheet buttons drawn as they are)
  prSetNote(R);                                            // (one left as the page was hidden, its write not ended: kept again)
  const past = state.arg?.startsWith("past-") ? prSetOf(state.arg.slice(5)) : null;
  if (state.arg === "do" && R && !R.finished) R.mode === "one" ? renderOne(main) : renderPaper(main);
  else if (state.arg === "mark" && R?.mode === "paper") renderMarking(main);
  else if (state.arg === "results" && R) renderResults(main);
  else if (past) renderResults(main, prPastRun(past), past);
  else {                                                   // (no set for the address: the setup's, Back not returning to it)
    if (state.arg) { history.replaceState(null, "", addressOf("practice")); state.arg = null; }
    renderSetup(main);
  }
  renderSheets();
}
// a phone's one button for the sheets panel, whose tabs choose: it opens the question's own sheet, else the course's
// first, and shuts the panel
const sheetsBtn = () => { const first = ctxSupps()[0]?.id || C.sheets[0]?.id;
  return first ? btn(C.sheets.length ? "Sheets" : sidesName(ctxSupps()), "book", { kind: "ghost", attrs: `data-act="pr-sheet" data-v="${first}" data-all="" aria-pressed="${!!PR.sheet}"` }) : ""; };
const sheetBtns = () => C.sheets.map(s => btn(s.title, "book", { kind: "ghost", attrs: `data-act="pr-sheet" data-v="${s.id}" aria-pressed="${PR.sheet === s.id}" title="${esc(s.title)}"` })).join("")
  + (ctxSupps().length ? btn(sidesName(ctxSupps()), "book",   // (a question's own; the titles: where only the icons show)
      { kind: "ghost", attrs: `data-act="pr-sheet" data-v="${ctxSupps()[0].id}" data-supp="" aria-pressed="${isSide(PR.sheet)}" title="${sidesName(ctxSupps())}"` }) : "");
// One at a time, a question's source or supplementary sheet opens with it (the panel closed by hand stays closed for the set;
// one that only sets the scene stays closed, its button the tab), and one of the question before closes
function suppFollow() {                                   // (open only on a set's own pages, where its buttons are: never over the
  const R = PR.run, mine = ctxSupps();                     //  setup's, the results' or the marking's)
  if (!R || R.finished || state.arg !== "do") { PR.sheet = null; return; }
  if (isSide(PR.sheet) && !mine.some(s => s.id === PR.sheet)) PR.sheet = null;
  if (R.mode === "one" && mine.length && !PR.sheet && !R.suppClosed && !mine[0].closed) PR.sheet = mine[0].id;
}

// ---------- the setup ----------
function renderSetup(main) {
  const list = prChosen(), match = prMatch(), R = PR.run;
  const going = R && !R.finished;
  const cont = going ? `<div class="notice pr-continue">${icon("practice")}<span><b>Continue your set:</b> ${R.mode === "one" ? `question ${R.i + 1} of ${R.items.length}` : `${R.name}, as a paper`}</span>
      ${btn("Continue", "right", { kind: "primary", sm: true, attrs: 'data-go="practice" data-arg="do"' })}</div>` : "";
  const back = (PR.similar === "results" ? R?.finished : PR.similar?.startsWith("past-") && prSetOf(PR.similar.slice(5)))
    ? btn("Back to results", "left", { kind: "ghost", attrs: `data-go="practice" data-arg="${PR.similar}"` }) : "";
  main.innerHTML = `<div class="pr-wrap">${pagehead("Practice", PR.src ? esc(PR.src.name) : "", cont + back)}
    <div class="pr-setup"><div class="pr-col">${PR.src ? srcHtml() : filtersHtml()}</div><div class="pr-col">${howHtml()}</div>
      <div class="pr-startrow">${startHtml(list, match)}</div></div>${pastHtml()}</div>`;   // (the set going: beside the heading; Start under How)
  keepFilters();
}
function startHtml(list, match) {                          // the set in a line (what the timer gives, when there is one), Share, Start
  const marks = sum(list, e => shownMarks(e, match));
  const split = courseSections().map(([k]) => sum(list.filter(e => sectionOf(e) === k), e => shownMarks(e, match)));
  const secs = sum(list, e => shownMarks(e, match) * pace(sectionOf(e)));
  const time = PR.mode === "one" ? `about ${minutes(secs)}` : PR.timer === "off" ? "no timer"
    : `${minutes(secs * PR_FACTOR[PR.timer])} timer${{ exam: "", extra: ", extra time", reduced: ", less time" }[PR.timer]}`;
  return `<div class="pr-start">
      <p class="pr-sum"><b>${plural(list.length, "question")}</b> · ${plural(marks, "mark")}${split.filter(Boolean).length > 1 ? ` <span class="dim">(${split.join(" + ")})</span>` : ""}${list.length ? ` · <span class="pr-time-sum">${time}</span>` : ""}</p>
      <div class="pr-start-actions">${btn("Share", "share", { kind: "ghost", attrs: `data-act="pr-share-setup" ${list.length ? "" : "disabled"}` })}
        ${btn(PR.mode === "one" ? "Start" : "Start the paper", "right", { kind: "primary", attrs: `data-act="pr-start" ${list.length ? "" : "disabled"}` })}</div></div>`;
}
function howHtml() {
  const total = PR.src ? PR.src.ids.length : prPool().length, exam = C.profile.exam;
  const counts = [...(PR.src && total <= 20 ? [] : [["5", "5"], ["10", "10"], ["20", "20"]]), ["0", `All ${total}`], ["custom", "Custom"]];
  const by = PR.customBy, c = PR.custom[by], unit = by === "marks" ? "marks" : "questions", full = courseSections().filter(([k]) => exam?.[k]);
  const field = (k, name) => `<div class="pr-cfield"><span>${name}</span>${stepper(`data-act="pr-cstep" data-k="${k}"`,
      `<span class="field wide"><input type="number" min="0" step="1" inputmode="numeric" value="${c[k] ?? 0}" data-pr-custom="${k}" aria-label="${name} ${unit}"></span>`, ["Fewer", c[k]], ["More"], "pr-cstep")}<span class="dim">${unit}</span></div>`;
  const custom = PR.count === "custom" ? `<div class="pr-custom">${tabs([["marks", "By marks"], ["questions", "By questions"]], by, "pr-customby", "choice")}
      ${courseSections().map(([k, name]) => field(k, calcCourse() ? `Paper ${k === "calc" ? 2 : 1} (${name.toLowerCase()})` : name)).join("")}
      ${by === "marks" && full.length ? (choiceSections().length ? choiceSections() : [""]).map(pick => {   // (one a choice: Computing Science's with Database, with Web)
        const ks = examSections(pick || null).filter(k => exam[k]);
        return `<button class="chip" data-act="pr-fullexam" data-pick="${pick}" ${C.profile.exam_format ? `title="${C.profile.exam_format} exam format"` : ""} aria-pressed=""${full.every(([k]) => c[k] === (ks.includes(k) ? exam[k].marks : 0))}">A full exam${pick ? ` with ${shortOfSection(pick)}` : ""}: ${ks.map(k => exam[k].marks).join(" + ")}${ks.length > 1 ? "" : " marks"}</button>`;
      }).join("") : ""}</div>` : "";
  return `<section class="panel pr-how"><div class="panel-head"><h2 class="panel-title">How</h2></div><div class="panel-body">
      ${modeHtml()}
      <div class="fgroup"><h3 class="fgroup-title">How many</h3>${PR.src?.from === "link" ? `<p class="hint">All ${plural(total, "question")}, as shared</p>`   // (a shared set: practised whole)
        : `${tabs(counts, String(PR.count), "pr-count", "choice")}${custom}`}</div>
      ${PR.mode === "paper" ? `<div class="fgroup"><h3 class="fgroup-title">Timer</h3><div class="chips">${PR_TIMERS.map(([v, l]) =>
        `<button class="chip" data-act="pr-timer" data-v="${v}" aria-pressed="${PR.timer === v}">${l}</button>`).join("")}</div></div>` : ""}
      ${PR.opts ? `<div class="fgroup"><h3 class="fgroup-title b-ftitle">Order${infoTip("The order in which questions are shown.")}</h3>
        ${tabs([...(PR.src ? [["listed", "As shared"]] : []), ["shuffle", "Shuffled"], ["paper", "Newest paper first"]], PR.order, "pr-order", "choice")}
        ${prMcOffered() ? checkbox(`data-pr-mcfirst ${PR.mcFirst ? "checked" : ""}`, "Multiple choice first", "", "pr-mcfirst") : ""}</div>` : ""}
      ${btn(PR.opts ? "Fewer options" : "More options", PR.opts ? "up" : "down", { kind: "ghost", sm: true, attrs: `data-act="pr-opts" aria-expanded="${PR.opts}"` })}
    </div></section>`;   // (the order behind More options: fewer choices before Start)
}
function srcHtml() {                                       // the questions sent here, in place of the filters
  const S = PR.src, ids = S.ids.filter(id => C.byId[id]), shown = ids.slice(0, 12);
  const back = { browse: btn("Back to Browse", "left", { attrs: 'data-go="browse"' }), paper: btn("Back to your paper", "left", { attrs: 'data-go="build"' }) }[S.from] || "";
  return `<section class="panel pr-src"><div class="panel-head"><h2 class="panel-title">${esc(S.name)}</h2><span class="dim">${plural(ids.length, "question")}</span></div><div class="panel-body">
      <div class="chips">${shown.map(id => `<span class="tag">${esc(shortLabel(C.byId[id]))}</span>`).join("")}${ids.length > shown.length ? `<span class="dim">and ${ids.length - shown.length} more</span>` : ""}</div>
      ${S.match && matchText(S.match) ? `<p class="hint">Only parts matching ${esc(matchText(S.match))} are shown.</p>` : ""}
      <div class="row">${back}${btn("Choose with filters instead", "sliders", { kind: "ghost", attrs: 'data-act="pr-unsrc"' })}</div></div></section>`;
}
const PR_MAIN = ["topic", "type", "hard", "practice", "starred"];   // (the filters on the setup; every one, these too, in All filters)
function filtersHtml() {                                   // Browse's filters with Practice's own choices: a few, the rest behind All filters
  const others = FILTERS.filter(f => !PR_MAIN.includes(f.id) && isOn(f, PR));
  return `<section class="panel pr-what" data-fx="pr"><div class="panel-head"><h2 class="panel-title">What</h2>${btn("Clear all", "", { kind: "ghost", sm: true, attrs: `data-act="f-clear" ${clearable(PR) ? "" : "disabled"}` })}</div>
    ${PR.similar && clearable(PR) ? `<p class="hint pr-similar">Questions you haven't tried, from topics you lost marks on.</p>` : ""}
    <div class="panel-body">${allFiltersBtn(others.length)}
      ${PR_MAIN.map(id => FILTER[id]).filter(Boolean).map(f => filterSection(f, PR)).join("")}
      ${othersInUse(others, PR)}</div></section>`;
}
function modeHtml() {
  const modes = [["one", "One at a time", "Mark each as you go"], ["paper", "As a paper", "Mark them all at the end"]];
  return `<div class="fgroup"><h3 class="fgroup-title">Mode</h3><div class="pr-modes" role="radiogroup">${modes.map(([v, l, d]) =>
    `<button class="pr-modecard" role="radio" data-act="pr-mode" data-v="${v}" aria-checked="${PR.mode === v}">${icon(v === "one" ? "practice" : "build")}<b>${l}</b><span>${d}</span></button>`).join("")}</div></div>`;
}

// ---------- one at a time ----------
// The page has no head of its own: the run bar is its top (the question gets the screen's height: an iPad's, under its
// browser's bars), with the sheets, Share and End after Next; the question's head says where it is from and its marks.
// A phone's bar is End, the progress and Share, with Previous, Sheets and Next at the foot (.pr-onefoot)
function renderOne(main) {
  const R = PR.run, last = R.i === R.items.length - 1;
  const prev = btn("Previous", "left", { attrs: `data-act="pr-go" data-i="${R.i - 1}" ${R.i ? "" : "disabled"}` });
  const next = last ? btn("Finish", "check", { kind: "primary", attrs: 'data-act="pr-end"' }) : btn("Next", "right", { kind: "primary", attrs: `data-act="pr-go" data-i="${R.i + 1}" title="Next question (→)"` });
  main.innerHTML = `<div class="pr-onepage" data-zarea><h1 class="sr">Practice: ${esc(R.name)}</h1>
    <div class="pr-runbar pr-onebar">${prev}
      <div id="pr-progress">${progressHtml()}</div>
      ${next}
      <div class="pr-onetools">${sheetBtns()}${fullBtn()}${btn("Share", "share", { kind: "ghost", attrs: 'data-act="pr-share" title="Share"' })}${btn("End", "x", { attrs: 'data-act="pr-end"' })}</div></div>
    <div class="pr-one${oneCols()}">
      <section class="panel pr-spanel"><div class="panel-head pr-qhead">${qHeadHtml()}</div>
        <div class="pr-scroll" data-zarea tabindex="0" role="region" aria-label="The question"><div class="desk pr-desk" data-draw="q" data-i="${R.i}"></div></div></section>
      <div class="pr-answer" id="pr-answer">${answerHtml()}</div>
    </div><div class="pr-onefoot">${prev}${sheetsBtn()}${next}</div></div>`;
  drawDesks(main);
  for (const x of [R.items[R.i + 1], R.items[R.i - 1]]) if (x) need([x.id]).catch(() => {});   // (the next question ready before it is asked for)
}
const schemeShown = () => { const id = PR.run.items[PR.run.i].id; return C.byId[id].type === "written" && !!PR.run.done[id] && !PR.run.hid[id]; };   // (shown once done, until hidden again)
// the columns: a written question the whole width until its scheme is shown (solo), then the scheme beside it (wide);
// multiple choice its letters in a column
const oneCols = () => schemeShown() ? " wide" : C.byId[PR.run.items[PR.run.i].id].type === "written" ? " solo" : "";
function qHeadHtml() {                                     // where the question is from, Star, its marks; Show the marking scheme until it is
  const R = PR.run, it = R.items[R.i], e = C.byId[it.id];
  return `<div class="pr-qtitle"><h2 class="panel-title">${esc(longLabel(e))}</h2>${prStar(e.id)}</div><span class="dim">${plural(itemMarks(it), "mark")}${calcNote(e)}</span>${e.type === "written" && !schemeShown()
    ? btn("Show the marking scheme", "eye", { kind: "primary", sm: true, attrs: 'data-act="pr-reveal"' }) : ""}`;
}
// a question starred while it is practised, as on Browse's cards (toggleStar), its button after its title (.pr-qtitle: a
// button's baseline is its icon's foot, so the two are centred together, the title's text keeping the head's baseline)
const prStar = id => { const on = B.starred.has(id); return btn(on ? "Starred" : "Star", on ? "starfill" : "star", { kind: "ghost", sm: true, attrs: `data-act="pr-star" data-id="${id}" aria-pressed="${on}"` }); };
function answered() { $("#pr-answer").innerHTML = answerHtml(); $("#pr-progress").innerHTML = progressHtml(); }
function setOneCols() { $(".pr-qhead").innerHTML = qHeadHtml(); const one = $(".pr-one"); one.className = `pr-one${oneCols()}`; }   // (the question moves over for the scheme, or back)
// the progress bar: a step per question, coloured by its mark; one left without a mark shows as skipped
const PR_STEP = { current: "this one", full: "full marks", part: "some marks", zero: "no marks", skipped: "skipped: no mark", todo: "not done yet", none: "not marked" };
function markState(it) {                                   // full, part, zero or none; partial: some of its parts not marked
  const got = prScore(it);
  if (got == null) return { s: "none", partial: false };
  return { s: got >= prOf(it) ? "full" : got > 0 ? "part" : "zero", partial: C.byId[it.id].type === "written" && prOpen(it) > 0 };
}
function stepOf(it, k) {
  const R = PR.run, m = markState(it);
  if (k === R.i) return { s: "current", partial: false };
  return m.s !== "none" ? m : { s: R.seen.has(k) ? "skipped" : "todo", partial: false };
}
function progressHtml() {
  const R = PR.run, steps = R.items.map(stepOf), marked = R.items.filter(it => prScore(it) != null), skipped = steps.filter(x => x.s === "skipped").length;
  const got = sum(marked, prScore), of = sum(marked, prOf), n = R.items.length;
  const name = x => `${PR_STEP[x.s]}${x.partial ? ", some parts not marked" : ""}`;
  return `<div class="pr-prog"><div class="pr-steps${n > 120 ? " dense2" : n > 40 ? " dense" : ""}" role="group" aria-label="Your progress">${steps.map((x, k) =>
      `<button class="pr-step" data-act="pr-go" data-i="${k}" data-s="${x.s}" data-partial="${x.partial}" aria-label="Question ${k + 1}: ${name(x)}" title="Question ${k + 1}: ${name(x)}"></button>`).join("")}</div>
    <span class="dim pr-count" title="${esc(R.name)}"><span class="pr-cword">Question </span>${R.i + 1} of ${n}<span class="pr-cmore"> · ${marked.length} marked${of ? ` · ${markStr(got)} / ${of} marks` : ""}${skipped ? ` · ${skipped} skipped` : ""}</span></span></div>`;
}
function answerHtml() {                                    // the answer column's panels
  const R = PR.run, it = R.items[R.i], e = C.byId[it.id], id = it.id;
  const box = (title, body, cls = "", actions = "") => `<section class="panel ${cls}"><div class="panel-head"><h2 class="panel-title">${title}</h2>${actions}</div>${body}</section>`;
  if (e.type === "mcq") {
    const chosen = R.chosen[id];
    return box("Your answer", `<div class="panel-body">${e.ticks ? (chosen ? "" : `<p class="hint">${TICK_LINE}</p>`) : `<div class="answer-opts" role="radiogroup" aria-label="Options">${optionKeys().map(k => {
        const st = chosen ? (k === e.answer ? "right" : k === chosen ? "wrong" : "") : "";
        return `<button class="answer-opt" role="radio" data-act="pr-choose" data-v="${k}" aria-checked="${chosen === k}" data-state="${st}" ${chosen ? "disabled" : ""}>${k}</button>`;
      }).join("")}</div>`}
      ${chosen ? `<div class="result" data-ok="${chosen === e.answer}">${icon(chosen === e.answer ? "check" : "x")}<span><b>${chosen === e.answer ? `Correct: ${plural(e.marks, "mark")}.` : "Incorrect: 0 marks."}</b> ${e.ticks ? (chosen === e.answer ? "" : "The correct box is shown on the question.") : `The answer is ${e.answer}.`}</span></div>` : ""}</div>`);
  }
  if (!R.done[id] || R.hid[id]) return "";                // (not shown: its button in the question's head, qHeadHtml)
  return box("Marking scheme", `<div class="pr-scroll" data-zarea tabindex="0" role="region" aria-label="The marking scheme"><div class="desk pr-desk pr-msdesk" data-draw="ms" data-i="${R.i}"></div></div>`, "pr-spanel",   // (the scheme scrolls on its own;
          btn("Hide", "eyeoff", { kind: "ghost", sm: true, attrs: 'data-act="pr-hide" title="Hide the marking scheme"' }))
    + box(`Your marks <span class="dim pr-opt">(optional)</span><span class="dim pr-mtotal" id="pr-mtotal">${marksSum(R.i)}</span>`,   // the marks stay in view under it;
          `<div class="panel-body">${partsMarkHtml(R.i)}</div>`, `pr-marks-panel scrolls${PR.marksOpen ? "" : " folded"}`,                    //  a phone's one line, its total and Full
          btn("Full marks", "check", { kind: "ghost", sm: true, attrs: `data-act="pr-full" data-i="${R.i}"` }) + marksFold());                  //  marks, until opened)
}
const marksSum = i => { const it = PR.run.items[i], got = prScore(it); return `${got == null ? "–" : markStr(got)} / ${itemMarks(it)}`; };
const marksFold = () => iconbtn(PR.marksOpen ? "down" : "up", PR.marksOpen ? "Hide the marks" : "Show the marks", `data-act="pr-mfold" aria-expanded="${PR.marksOpen}"`, "pr-mfold");
// A part's optional mark: one joined bar of numbers from 0 (pressed again, cleared), filled from the left up to your
// mark, in its colour (green full marks, amber some, red none), a thin light line between the marks; in halves where
// its scheme gives half marks (0, ½, 1, 1½…); an essay's in its scheme's bands, a short bar each
const markSteps = (i, marks) => { const h = halves(C.byId[PR.run.items[i].id]) ? 2 : 1; return Array.from({ length: marks * h + 1 }, (_, k) => k / h); };
function numsHtml(i, { label: part, marks, name, bands }) {
  const it = PR.run.items[i], got = PR.run.pgot[it.id]?.[part], tone = got == null ? "none" : got >= marks ? "ok" : got > 0 ? "warn" : "bad", steps = markSteps(i, marks);
  const alt = altOf(C.byId[it.id], part), off = !!alt && !!prAlt(it) && alt !== prAlt(it);   // (an either/or's alternative not counted)
  return `<div class="pr-nums${steps.length > marks + 1 ? " halves" : ""}${bands ? " banded" : ""}" data-i="${i}" data-part="${part}" data-tone="${tone}"${off ? ` data-off="true" title="Not counted. Only the alternative with more marks counts."` : ""} role="group" aria-label="Your mark for ${name ? esc(name) : (part === "q" ? "the question" : label(part))}${off ? " (not counted)" : ""}">${bandsOf(steps, bands).map(g => `${bands ? '<div class="pr-band">' : ""}${g.map(k =>
    `<button class="pr-num" data-act="pr-pmark" data-i="${i}" data-part="${part}" data-v="${k}" data-fill="${got != null && k <= got}" aria-pressed="${got === k}" aria-label="${markStr(k)} mark${k === 1 ? "" : "s"}"${got === k ? ' title="Press again to clear"' : ""}>${markStr(k)}</button>`).join("")}${bands ? "</div>" : ""}`).join("")}</div>`;
}
const bandsOf = (steps, bands) => bands ? bands.map(([a, b], k) => steps.filter(x => x <= b && (k ? x > bands[k - 1][1] : x >= a))) : [steps];
function totalHtml(i) {
  const it = PR.run.items[i], got = prScore(it), open = prOpen(it);
  return `<span class="pr-mark-label">Total</span> ${got == null ? `<span class="dim">– / ${itemMarks(it)}</span>` : `<b>${markStr(got)}</b> <span class="dim">/ ${itemMarks(it)}${open ? ` · ${plural(open, "part")} not marked` : ""}</span>`}`;
}
function partsMarkHtml(i) {                                // one at a time: each part's mark, in a panel under the scheme
  const ps = markParts(PR.run.items[i]);
  return `<div class="pr-pmarks${ps.some(p => p.name) ? " named" : ""}">${ps.map(p => `<div class="pr-pmark"><span class="pr-plabel">${esc(markName(p))}</span>${numsHtml(i, p)}</div>`).join("")}
    ${ps.length > 1 ? `<div class="pr-pmark pr-total" id="pr-total-${i}">${totalHtml(i)}</div>` : ""}</div>`;
}
function setPartMark(i, part, v) {
  const R = PR.run, it = R.items[i], m = R.pgot[it.id] ||= {};
  if (m[part] === v) delete m[part]; else m[part] = v;
  noteScore(it);
  for (const p of markParts(it)) {                         // (each: an either/or's other alternative greys or comes back)
    const nums = $(`.pr-nums[data-i="${i}"][data-part="${p.label}"]`);
    if (nums) nums.outerHTML = numsHtml(i, p);
  }
  const total = $(`#pr-total-${i}`), prog = $("#pr-progress"), sumEl = $("#pr-mtotal");
  if (total) total.innerHTML = totalHtml(i);
  if (sumEl) sumEl.textContent = marksSum(i);
  if (prog) prog.innerHTML = progressHtml();
  updateLeft();
}

// ---------- as a paper ----------
// A paper's sections in the exam's order, each {k, title, items: [[item, its place in the set]]}: Section 1 (multiple
// choice) and Section 2, or Mathematics' Paper 1 (non-calculator) and Paper 2 (calculator)
function runSections() {
  const R = PR.run, keys = sectionKeys(), out = keys.map(k => ({ k, items: [] }));
  R.items.forEach((it, i) => out[Math.max(0, keys.indexOf(sectionOf(C.byId[it.id])))].items.push([it, i]));
  const own = out.filter(g => g.items.length);
  return own.map((g, i) => ({ ...g, title: calcCourse() ? `Paper ${keys.indexOf(g.k) + 1} · ${SECTION_NAMES[g.k].toLowerCase()}`
    : paperCourse() ? nameOfSection(g.k) : namedSections() ? [`Section ${i + 1}`, ownNameOf(g.k)].filter(Boolean).join(" · ") : g.k === "mcq" ? "Section 1" : own.length > 1 ? "Section 2" : "" }));
}
// As a paper: the set laid out on pages as the builder lays out a paper (booklet.js, bdAs), one booklet, its questions
// numbered throughout as the marking numbers them, in one frame (the page never scrolls). A multiple-choice question is
// answered on its options, marked at the end; its sheets are in the panel, not the pages. A part's answer space opens
// as you draw (prSpace), and the pages are laid out again as drawing opens or closes
const prPaperIds = () => { const R = PR.run; return state.arg === "do" && R?.mode === "paper" && !R.finished ? R.items.map(it => it.id) : []; };
const PR_SKIP = new Set(["supps", "startEven", "marker"]);   // (a recipe's steps a set has no use for)
function prPaper() {
  const R = PR.run, keep = it => { const k = withRevealed(it.id, it.parts); return k && bdLeaves(it.id).map(p => p.label).filter(l => k.includes(l)); };
  prAsked = [];
  return { ids: R.items.map(it => it.id), keep: new Map(R.items.map(it => [it.id, keep(it)]).filter(([, k]) => k)), space: new Map(), breaks: new Set(), pbreaks: new Set(),
           backAt: new Map(), given: new Map(), answers: false, practice: { space: prSpace, skip: PR_SKIP, drew: prDrew },
           L: { ...BD_LAYOUT, booklets: false, space: false, numbering: "throughout", back: false, relabel: false, source: true } };
}
// A part's answer space: open as you draw (Expand answer spaces), else where its drawing reaches below the frame over
// it (frame: its key, h tall); a course answered on lined paper ruled for the part (piece: its own space's, not one
// inside a piece). Each asked is kept, so a stroke that opens or closes one lays the pages out again
let prAsked = [];
function prSpace(id, label, frame, h, piece) {
  const open = INK.open && INK.spaces || inkBelow(id, frame, h);
  prAsked.push([id, frame, h, open]);
  if (!open) return null;
  const s = piece && bdLined() ? bdLinedSpace(C.q[id], label, piece) : bdExamSpace(id, label);
  return s?.h && !(piece && bdNoRoom(s)) ? s : null;
}
function prDrew(el, frame, id) {                           // (a block drawn: a multiple-choice question's options clicked where printed)
  const R = PR.run;
  if (C.byId[id].type === "mcq") optionsOn(el, frame, frame.objects, C.q[id].style, { pick: { act: "pr-pick", i: R.items.findIndex(it => it.id === id), chosen: R.chosen[id] } });
}
function renderPaper(main) {
  const R = PR.run;
  main.innerHTML = `<div class="pr-onepage"><h1 class="sr">Practice: ${esc(R.name)}</h1>
    <div class="pr-runbar"><span class="pr-pname"><b>${R.name === "Your set" ? "Practice paper" : esc(R.name)}</b><span class="dim">${plural(R.items.length, "question")} · ${plural(runMarks(), "mark")}${R.limit ? ` · ${minutes(R.limit)}` : ""}</span></span>
      ${R.limit ? `<div class="pr-timer" id="pr-timer" role="timer" aria-live="off">${timerHtml()}</div>` : ""}${sheetBtns()}${sheetsBtn()}${fullBtn()}<span class="grow"></span>
      ${btn("Share", "share", { kind: "ghost", attrs: 'data-act="pr-share" title="Share"' })}<button class="btn primary" data-act="pr-finish" title="Finish and mark">${icon("check")}<span class="lbl">Finish<span class="pr-finmore"> and mark</span></span></button></div>
    <section class="pr-paper" aria-label="The paper"><div class="zm-view pr-pages" tabindex="0"><div class="zm-extent"></div><div class="bd-doc"><div class="bd-sheets"></div></div></div></section></div>`;
  const view = $(".pr-pages", main);
  frKeep(main, frNew(view, $(".bd-doc", view), $(".zm-extent", view), { key: `practice:${C.id}:${R.id}`, z0: () => PR.z, zmin: .3 * PRINT, zmax: ZMAX, drag: true, words: ".text, .maths" }));
  prLay();
  prPagesObs.observe(view);
  if (R.limit) prTick = setInterval(tick, 1000);
}
// The pages made, each question's blocks on a page in a sheet of their own, which ink.js draws on (each part's ink
// on its frame, data-key), with Star in the margin; drawn as the builder's are, those in view first (bdDrawLater)
function prLay() {
  const box = $(".pr-pages .bd-sheets"), later = [];
  box.replaceChildren(...bdAs(prPaper(), () => bdBooklets(false).flatMap(b => b.pages.map((pg, k) => bdPage(pg, k, k === b.pages.length - 1, b, later)))));
  for (const a4 of box.children) {
    const by = new Map(), at = w => parseFloat(w.style.top);
    for (const w of $$(":scope > .bd-block[data-item]", a4)) by.set(w.dataset.item, [...by.get(w.dataset.item) || [], w]);
    for (const [id, ws] of by) {
      const top = at(ws[0]), foot = Math.max(...ws.map(w => at(w) + parseFloat(w.style.height)));
      const s = html(`<div class="sheet pr-qsheet" data-q="${id}" style="top:${top}px;height:${foot - top}px"><div class="qdraw"></div></div>`).firstChild;
      for (const w of ws) w.style.top = `${at(w) - top}px`;
      s.firstChild.append(...ws);
      a4.appendChild(s);
      if (ws[0].dataset.first != null) a4.insertAdjacentHTML("beforeend", `<span class="pr-pstar" style="top:${top}px">${prStar(id)}</span>`);
    }
  }
  prFit();
  BD.later = later;
  bdDrawLater();
}
function prFit() {                                         // (the pages as wide as the frame, never past the question size)
  const view = $(".pr-pages"), box = view && $(".bd-sheets", view);
  if (!box) return;
  PR.z = bdRestZ(view, PAGE.w, state.zoom * PRINT);
  scaleBox(box, PR.z, box.offsetWidth, box.offsetHeight);
  frFit(view);
}
const prPagesObs = new ResizeObserver(() => prFit());
// laid out again (drawing opened or closed, a space drawn in or rubbed out): the part at the top of the view kept where
// it is on the screen
function prRelay() {
  const view = $(".pr-pages"), top = view.getBoundingClientRect().top;
  const at = $$(".pr-qsheet .bd-block[data-key]", view).find(b => b.getBoundingClientRect().bottom > top);
  const find = at && `.pr-qsheet[data-q="${at.closest(".pr-qsheet").dataset.q}"] .bd-block[data-key="${at.dataset.key}"]`, y = at?.getBoundingClientRect().top;
  prLay();
  const now = find && $(find, view), st = ZS.get(view);
  if (!now) return;
  const d = now.getBoundingClientRect().top - y;
  if (st.z) frSettle(st, [frShown(st)[0], frShown(st)[1] - d]); else view.scrollTop += d;
}
const TICK_LINE = "Tick a box on the question";            // (a tick-box question's, in the place of the letters: answered where it is printed)

// ---------- marking a paper: the marking scheme as the papers set it out ----------
function renderMarking(main) {
  const R = PR.run, groups = runSections();
  const qbtn = (k, part, text) => `<button class="btn sm ghost pr-qbtn" data-act="pr-showq" data-i="${k}" data-part="${part}" title="Show the question${part === "q" ? "" : ` (${text})`}">${icon("eye")}<span class="lbl">${text}</span></button>`;
  const mcRows = list => list.map(([it, k]) => `<tr id="mi-${k}" class="pr-mi-mc"><td class="pr-mi-c">${k + 1}</td><td class="pr-mi-c">${C.byId[it.id].ticks ? "On the question" : esc(C.byId[it.id].answer)}</td><td class="pr-mi-c">${C.byId[it.id].marks}</td>
      <td class="pr-mi-side" id="pr-row-${k}">${markedState(it)}</td><td class="pr-mi-side">${qbtn(k, "q", "Question")}</td></tr>`).join("");
  const mcTable = g => `<h2 class="pr-section">${g.title}</h2>
      <table class="pr-mi-table"><thead><tr><th>Question</th><th>Answer</th><th>Max<br>mark</th><th class="pr-mi-side"><span class="sr">Your mark</span></th><th class="pr-mi-side"></th></tr></thead><tbody>${mcRows(g.items)}</tbody></table>`;
  // (beside the scheme, each part's bar at its row; an essay's, or a whole question's too long for beside it, above)
  const above = ps => ps.some(p => p.bands || p.name) || ps.length === 1 && ps[0].label === "q" && ps[0].marks > 12;
  const bars = (it, k, ps = markParts(it)) => above(ps)
    ? `<div class="pr-mabove">${ps.map(p => `<div class="pr-macol"><span class="pr-plabel">${p.name ? esc(p.name) : "Your mark"}</span>${numsHtml(k, p)}</div>`).join("")}${qbtn(k, "q", "Question")}</div>
        <div class="pr-mi-row"><div class="desk pr-desk pr-msdesk" data-draw="ms" data-i="${k}"></div></div>`
    : `<div class="pr-mi-row"><div class="desk pr-desk pr-msdesk" data-draw="ms" data-i="${k}"></div>
        <div class="pr-gutter" style="--n:${Math.max(...ps.map(p => markSteps(k, p.marks).length))}">${ps.map(p => `<div class="pr-gitem" data-part="${p.label}">${numsHtml(k, p)}${qbtn(k, p.label, markName(p))}</div>`).join("")}</div></div>`;
  const schemes = g => `<h2 class="pr-section">${g.title || "Marking scheme"}</h2>${g.items.map(([it, k]) =>
    `<section class="pr-mi-q" id="mi-${k}">${bars(it, k)}
      <div class="pr-mark pr-total" id="pr-total-${k}">${totalHtml(k)}</div></section>`).join("")}`;
  const section = g => {                                   // (old Higher Mathematics: multiple choice in a section of written ones, their table first)
    const mc = g.items.filter(([it]) => C.byId[it.id].type === "mcq"), rest = g.items.filter(x => !mc.includes(x));
    return (mc.length ? mcTable({ ...g, items: mc }) : "") + (rest.length ? schemes({ ...g, items: rest, title: mc.length ? "" : g.title }) : "");
  };
  main.innerHTML = `${pagehead("Marking", `${esc(R.name)} · ${plural(R.items.length, "question")} · ${plural(runMarks(), "mark")}${R.used ? ` · done in ${minutes(R.used)}` : ""}`)}
    <div class="pr-runbar">${leftHtml()}<span class="grow"></span>${fullBtn()}${btn("See the results", "right", { kind: "primary", attrs: 'data-go="practice" data-arg="results"' })}</div>
    <div class="pr-marking">${markNavHtml()}<div class="pr-mi">${groups.map(section).join("")}</div></div>`;
  drawDesks(main);
  spy();
}
// The navigation at the left while marking: a rail of numbered dots, each question by its mark (none yet, full, some,
// none; dashed when some parts have no mark), a click to go to it; the question being marked lit, the rail scrolling
// to keep it in view
function markNavHtml() {
  const item = (it, k) => {
    const m = markState(it), name = `Question ${k + 1}: ${PR_STEP[m.s]}${m.partial ? ", some parts not marked" : ""}`;
    return `<button class="pr-navitem" data-act="pr-jump" data-i="${k}" data-s="${m.s}" data-partial="${m.partial}" aria-label="${name}" title="${name}">${k + 1}</button>`;
  };
  return `<nav class="pr-mnav" id="pr-mnav" aria-label="Questions">${runSections().map(g => `<div class="pr-navgroup">${g.items.map(([it, k]) => item(it, k)).join("")}</div>`).join("")}</nav>`;
}
function updateNav() {
  PR.run.items.forEach((it, k) => {
    const el = $(`.pr-navitem[data-i="${k}"]`), m = markState(it);
    if (el) { el.dataset.s = m.s; el.dataset.partial = m.partial; }
  });
}
let spying = false;
function spy() {                                           // the question being marked: the last whose top has passed a third of the screen
  spying = false;
  const nav = $("#pr-mnav");
  if (!nav) return;
  const line = innerHeight / 3, qs = $$(".pr-mi-q, .pr-mi-mc");
  let cur = qs[0];
  for (const q of qs) { if (q.getBoundingClientRect().top <= line) cur = q; else break; }
  const k = cur?.id.slice(3);
  for (const el of $$(".pr-navitem", nav)) {
    const on = el.dataset.i === k;
    el.toggleAttribute("aria-current", on);
    if (on) {                                              // (the rail scrolls itself to keep it in view, down or across)
      const r = el.getBoundingClientRect(), n = nav.getBoundingClientRect();
      if (r.top < n.top + 8) nav.scrollTop -= n.top + 8 - r.top; else if (r.bottom > n.bottom - 8) nav.scrollTop += r.bottom - n.bottom + 8;
      if (r.left < n.left + 8) nav.scrollLeft -= n.left + 8 - r.left; else if (r.right > n.right - 8) nav.scrollLeft += r.right - n.right + 8;
    }
  }
}
addEventListener("scroll", () => { if (!spying && state.page === "practice" && state.arg === "mark") { spying = true; requestAnimationFrame(spy); } }, { passive: true });
function leftHtml() {                                      // how many parts (and multiple-choice questions) have no mark yet
  const R = PR.run;
  let n = 0;
  for (const it of R.items) n += C.byId[it.id].type === "mcq" ? (prScore(it) == null ? 1 : 0) : prOpen(it);
  return `<span class="pr-left" data-done="${!n}">${n ? `${plural(n, "part")} not marked yet` : `${icon("check")}All marked`}</span>`;
}
const updateLeft = () => { for (const el of $$(".pr-left")) el.outerHTML = leftHtml(); updateNav(); };
function markedState(it) {                                 // a multiple-choice row's mark: from the answer given on screen, or ticked
  const R = PR.run, e = C.byId[it.id], chosen = R.chosen[it.id];
  if (chosen) return `<span class="pr-auto" data-ok="${chosen === e.answer}">${icon(chosen === e.answer ? "check" : "x")}${e.ticks ? `You ticked the ${chosen === e.answer ? "right" : "wrong"} box` : `You answered ${esc(chosen)}`}</span>`;
  return checkbox(`data-pr-ok="${R.items.indexOf(it)}" ${R.mcOk[it.id] ? "checked" : ""}`, "Correct", "", "pr-tick");
}
function shownQHtml() {                                    // the question of the part asked for
  const { i, part } = PR.showQ, it = PR.run.items[i], e = C.byId[it.id];
  return `<div class="pr-shownq"><div class="pr-shownq-head"><b>Question ${i + 1}${part === "q" ? "" : ` ${label(part)}`}</b><span class="dim">${esc(shortLabel(e))}</span>
      ${iconbtn("x", "Close", 'data-act="pr-showq-close"')}</div><div class="desk pr-desk" data-draw="part" data-part="${part}" data-i="${i}"></div></div>`;   // (the results' page has no wording: the window its own)
}
function showQ(i, part) {
  PR.showQ = { i, part };
  drawDesks(openWindow("pr-qwin", "The question", shownQHtml(), closeQ));
}
function closeQ() { PR.showQ = null; $("#layer").innerHTML = ""; }

// ---------- the results ----------
// A set's results: the one just done, or a past one (`past`: its record), which has Try again and Delete in place of the
// way back to its questions
const scoreHtml = (got, of, open = 0) => `<span class="pr-score" ${got == null || open > 0 ? 'data-s="none"' : `data-g="${prGrade(got, of)}"`}>${got == null ? "Not marked" : `${markStr(got)} / ${of}`}</span>`;
function topicHtml(t, chips = "") {                        // a topic's marks: its bar, and Practise this topic where marks were lost
  return `<div class="pr-topic"><div class="pr-topic-head"><b>${esc(shortTopic(t.topic))}</b><span class="dim">${markStr(t.got)} / ${t.of}${t.of > t.got ? ` · lost ${markStr(t.of - t.got)}` : " · full marks"}</span>
      ${t.of > t.got ? btn("Practise this topic", "practice", { kind: "ghost", sm: true, attrs: `data-act="pr-similar" data-topics="${t.topic}"` }) : ""}</div>
    <div class="pr-bar-track"><i data-g="${prGrade(t.got, t.of)}" style="width:${t.got / t.of * 100}%"></i></div>${chips}</div>`;
}
function byTopic(bits) {                                   // the topics marked, most lost first: {topic, got, of, lost}
  const topics = {};
  for (const x of bits) { const t = topics[x.topic] ||= { topic: x.topic, got: 0, of: 0, lost: [] }; t.got += x.got; t.of += x.of; if (x.got < x.of) t.lost.push(x); }
  return Object.values(topics).sort((a, b) => (b.of - b.got) - (a.of - a.got) || b.of - a.of);
}
function renderResults(main, R = PR.run, past = null) {
  const { rows, bits } = prTally(R), marked = rows.filter(r => r.got != null), got = sum(marked, r => r.got), of = sum(marked, r => r.of);
  const lost = marked.filter(r => r.got < r.of);
  const lostTopics = list => [...new Set(list.filter(x => x.got < x.of).map(x => x.topic))].join(" ");
  const actions = past ? `${btn("Try again", "shuffle", { attrs: `data-act="pr-again" data-set="${past.id}"` })}${btn("Delete", "trash", { kind: "danger", attrs: `data-act="pr-setdel" data-set="${past.id}"` })}`
    : `${R.mode === "paper" ? btn("Back to the marking", "left", { kind: "ghost", attrs: 'data-go="practice" data-arg="mark"' }) : btn("Back to the questions", "left", { kind: "ghost", attrs: 'data-act="pr-reopen"' })}
     ${btn("Try again", "shuffle", { attrs: 'data-act="pr-again"' })}${btn("New set", "plus", { kind: "primary", attrs: 'data-act="pr-new"' })}`;
  const head = pagehead("Results", `${esc(R.name)}${past ? ` · ${dayWord(R.start, true)}` : ""} · ${plural(rows.length, "question")}${R.used ? ` · done in ${minutes(R.used)}${R.limit ? ` (of ${minutes(R.limit)})` : ""}` : ""}`,
    actions, past ? { crumb: ["practice", "Practice"] } : {});
  const list = `<section class="panel"><div class="panel-head"><h2 class="panel-title">Each question</h2></div><div class="panel-body flush"><table class="dtable pr-qtable"><tbody>${rows.map(r => {
    const open = r.got == null || r.e.type === "mcq" ? 0 : prOpen(r.it, R), tops = lostTopics(bits.filter(x => x.r === r));
    return `<tr><td class="num">${r.i + 1}</td><td><a href="${addressOf("question", r.e.id)}" data-go="question" data-arg="${r.e.id}">${esc(shortLabel(r.e))}</a>${r.it.parts ? ` <span class="dim">${itemLeaves(r.it).map(p => label(p.label)).join(" ")}</span>` : ""}</td>
      <td class="pr-hide-s">${unitTag(r.e.unit)}</td><td class="pr-hide-s">${esc(shortTopic(r.topic))}</td><td class="num">${scoreHtml(r.got, open > 0 ? itemMarks(r.it) : r.of, open)}${r.e.type === "written" && open > 0 ? `<span class="dim"> · ${plural(open, "part")} not marked</span>` : ""}</td>
      <td class="pr-tact">${tops ? btn("Similar", "practice", { kind: "ghost", sm: true, attrs: `data-act="pr-similar" data-topics="${tops}"` }) : ""}</td></tr>`;
  }).join("")}</tbody></table></div></section>`;
  if (!marked.length) {
    main.innerHTML = `${head}<div class="empty pr-nomarks"><span class="empty-icon">${icon("check")}</span><h2>Set complete</h2>
        <p>No marks entered. Enter them to see where you lost marks.</p>
        ${R.mode === "paper" && !past ? btn("Mark the paper", "edit", { kind: "primary", attrs: 'data-go="practice" data-arg="mark"' }) : ""}</div><div class="pr-results">${list}</div>`;
    return;
  }
  const topics = `<section class="panel"><div class="panel-head"><h2 class="panel-title">By topic</h2></div><div class="panel-body pr-topics">${byTopic(bits).map(t => topicHtml(t,
    t.lost.length ? `<div class="chips">${t.lost.map(x => `<a class="tag" href="${addressOf("question", x.r.e.id)}" data-go="question" data-arg="${x.r.e.id}">Q${x.r.i + 1}${x.part && x.part !== "q" ? ` ${x.name ? esc(x.name) : label(x.part)}` : ""} · ${markStr(x.got)}/${x.of}</a>`).join("")}</div>` : "")).join("")}</div></section>`;
  const stats = `<div class="stats pr-stats">
      ${panel("", `<div class="stat"><span class="stat-label">Your marks</span><span class="stat-value" data-g="${prGrade(got, of)}">${markStr(got)}<small> / ${of}</small></span><span class="dim">${Math.round(got / of * 100)}%${marked.length < rows.length ? ` · ${marked.length} of ${rows.length} questions marked` : ""}</span></div>`)}
      ${panel("", `<div class="stat"><span class="stat-label">Marks lost</span><span class="stat-value">${markStr(of - got)}</span><span class="dim">in ${plural(lost.length, "question")}</span></div>
        ${lost.length ? btn("Practise similar questions", "practice", { kind: "primary", attrs: `data-act="pr-similar" data-topics="${lostTopics(bits)}"` }) : ""}`)}</div>`;
  main.innerHTML = `${head}<div class="pr-results">${stats}${topics}${list}</div>`;
  if (PR.resultsY) { const y = PR.resultsY; PR.resultsY = 0; requestAnimationFrame(() => window.scrollTo(0, y)); }   // (back from a question: where you were)
}

// ---------- your practice: past sets, and their marks over a period ----------
// Each set finished, or with a mark, is kept in this browser (IndexedDB, BK.sets: bank.js), the newest 200 of each course,
// as it stood when last changed: written by prKeep whenever it changed, so a paper marked after Finish is kept marked. A
// set deleted while it is the one in hand is marked `dropped`, so it is not kept again.
const PR_SETS_MAX = 200, PR_SHOWN = 8, PR_TOPICS = 4;
const PR_SET_FIELDS = ["id", "items", "match", "mode", "timer", "name", "chosen", "done", "pgot", "mcOk", "start", "used", "limit", "finished"];
const prSetJson = new Map();                               // key -> the set as last written (written again only when it changed)
const prSets = (course = C.id) => [...BK.sets.values()].filter(r => r.course === course).sort((a, b) => b.run.start - a.run.start);
const prSetOf = id => BK.sets.get(`${C.id}/${id}`) || null;
const prPastRun = rec => ({ ...rec.run, items: rec.run.items.filter(it => C.byId[it.id]) });   // (questions no longer on the site left out)
// a past set and its marks, worked out once for each record (a set changed is a new one) while the course is the same:
// the setup is drawn again at every filter chosen, with up to 200 of them
const prTallies = new WeakMap();
function prPast(rec) {
  let x = prTallies.get(rec);
  if (x?.C !== C) { const R = prPastRun(rec); prTallies.set(rec, x = { C, rec, R, ...prTally(R) }); }
  return x;
}
function prSetNote(R) {
  if (!R || R.dropped || !(R.finished || R.items.some(it => C.byId[it.id] && prScore(it, R) != null))) return;
  const key = `${C.id}/${R.id}`, json = JSON.stringify(Object.fromEntries(PR_SET_FIELDS.map(k => [k, R[k]])));
  const was = prSetJson.get(key) ?? (BK.sets.has(key) ? JSON.stringify(BK.sets.get(key).run) : null);
  if (was === json) return;
  prSetJson.set(key, json);
  const fresh = !BK.sets.has(key), rec = { key, course: C.id, id: R.id, run: JSON.parse(json) };   // (a copy: the set goes on changing)
  BK.sets.set(key, rec);
  bkWrite("sets", st => st.put(rec), { key });
  if (fresh) for (const old of prSets().slice(PR_SETS_MAX)) prSetDel(old.key);
}
function prSetDel(key) { BK.sets.delete(key); prSetJson.delete(key); bkWrite("sets", st => st.delete(key), { key }); }
function prSetsDrop(recs) {                                // -> undo: puts them back
  const R = PR.run, mine = !!R && recs.some(r => r.course === C.id && r.id === R.id);
  for (const r of recs) prSetDel(r.key);
  if (mine) R.dropped = true;
  return () => {
    for (const r of recs) { BK.sets.set(r.key, r); bkWrite("sets", st => st.put(r), { key: r.key }); }
    if (mine) delete R.dropped;
  };
}
// A backup's past sets (bank.js's bkImport), each checked first: a file can be anyone's. Its questions of yours have new
// ids here (map); a set already kept is not kept twice -> how many were added
function prSetsTake(list, map) {
  let added = 0;
  for (const raw of list.slice(0, 5000)) {
    const course = raw?.course, rec = SITE.courses.some(c => c.id === course) && prSetClean(raw.run, raw.id, map);
    const key = rec && `${course}/${rec.id}`;
    if (!rec || BK.sets.has(key)) continue;
    const r = { key, course, id: rec.id, run: rec };
    BK.sets.set(key, r); bkWrite("sets", st => st.put(r), { key });
    added++;
  }
  return added;
}
function prSetClean(run, id, map) {                        // -> the set with only what the format allows, or null
  const ok = (v, re) => typeof v === "string" && re.test(v), num = v => Number.isFinite(v) && v >= 0;
  const ids = v => map?.get(v) || v;
  if (!isObj(run) || !ok(id, /^[a-z0-9]{1,16}$/) || !Array.isArray(run.items) || !run.items.length || run.items.length > 500 || !["one", "paper"].includes(run.mode)
      || !(run.timer in PR_FACTOR) || typeof run.name !== "string" || run.name.length > 200 || !num(run.start) || ![run.used, run.limit].every(v => v == null || num(v))) return null;
  const items = [];
  for (const it of run.items) {
    if (!ok(it?.id, BK_KEY) || !(it.parts == null || Array.isArray(it.parts) && it.parts.every(l => ok(l, BK_KEY)))) return null;
    items.push({ id: ids(it.id), parts: it.parts ?? null });
  }
  const each = (v, test) => Object.fromEntries(Object.entries(isObj(v) ? v : {}).filter(([k, x]) => ok(k, BK_KEY) && test(x)).map(([k, x]) => [ids(k), x]));
  return { id, items, match: null, mode: run.mode, timer: run.timer, name: run.name, chosen: each(run.chosen, x => ok(x, /^[A-Z]$/)), done: each(run.done, x => x === true),
           pgot: each(run.pgot, x => isObj(x) && Object.entries(x).every(([l, m]) => ok(l, BK_KEY) && num(m))), mcOk: each(run.mcOk, x => typeof x === "boolean"),
           start: run.start, used: run.used ?? 0, limit: run.limit ?? 0, finished: run.finished === true };
}
// The period whose sets count (one choice for every course): from the start of a day so many days back, today the first
const PR_PERIODS = [["1", "Today"], ["3", "3 days"], ["7", "Week"], ["14", "2 weeks"], ["30", "Month"], ["90", "3 months"], ["all", "All"]];
let prPeriod = store.get("period", "30");
const prSince = () => prPeriod === "all" ? -Infinity : new Date().setHours(0, 0, 0, 0) - (+prPeriod - 1) * 864e5;
// Under the setup: the sets of the period chosen, their marks (each question by its latest try in the period: full marks,
// marks lost, not marked) and by topic, then every past set, newest first, the ones outside the period faded
function pastHtml() {
  const since = prSince(), sets = prSets().map(prPast).filter(x => x.R.items.length).map(x => ({ ...x, counted: x.R.start >= since }));
  if (!sets.length) return "";
  const counted = sets.filter(x => x.counted), latest = new Map();
  for (const x of [...counted].reverse()) for (const r of x.rows) latest.set(r.it.id, r);   // (oldest first: the latest try stays)
  const tries = [...latest.values()], bits = counted.flatMap(x => x.bits), got = sum(bits, b => b.got), of = sum(bits, b => b.of);
  const full = tries.filter(r => r.got != null && r.got >= r.of).length, lost = tries.filter(r => r.got != null && r.got < r.of).length, unmarked = tries.length - full - lost;
  const topics = byTopic(bits), shownTopics = PR.allTopics ? topics : topics.slice(0, PR_TOPICS);
  const figures = !counted.length ? `<p class="hint pr-nosets">No sets in this period.</p>` : !of ? `<p class="hint pr-nosets">No marks entered in this period.</p>` : `<div class="stats pr-stats">
      ${panel("", `<div class="stat"><span class="stat-label">Your marks</span><span class="stat-value" data-g="${prGrade(got, of)}">${markStr(got)}<small> / ${of}</small></span><span class="dim">${Math.round(got / of * 100)}% over ${plural(counted.length, "set")}</span></div>`)}
      ${panel("", `<div class="stat"><span class="stat-label">Full marks</span><span class="stat-value">${full}</span><span class="dim">${full === 1 ? "question" : "questions"}</span></div>`)}
      ${panel("", `<div class="stat"><span class="stat-label">Lost marks</span><span class="stat-value">${lost}</span><span class="dim">${lost === 1 ? "question" : "questions"}${unmarked ? ` · ${unmarked} not marked` : ""}</span></div>`)}</div>
    ${panel("By topic", `<div class="pr-topics">${shownTopics.map(t => topicHtml(t)).join("")}</div>`,
      { actions: topics.length > PR_TOPICS ? btn(PR.allTopics ? "Fewer topics" : "All topics", PR.allTopics ? "up" : "down", { kind: "ghost", sm: true, attrs: `data-act="pr-alltopics" aria-expanded="${PR.allTopics}"` }) : "" })}`;
  const row = ({ rec, R, counted, rows, bits }) => {
    const g = sum(bits, b => b.got), o = sum(bits, b => b.of), at = `data-go="practice" data-arg="past-${rec.id}"`, href = addressOf("practice", `past-${rec.id}`);
    return `<tr class="${counted ? "" : "pr-off"}" data-set="${rec.id}"><td><a href="${href}" ${at}>${esc(R.name)}</a><div class="dim">${capFirst(dayWord(R.start, true))}${counted ? "" : " · not counted"}</div></td>
      <td class="pr-hide-s">${R.mode === "paper" ? "As a paper" : "One at a time"}</td><td class="num pr-hide-s">${rows.length}</td><td class="num pr-hide-s">${R.used ? minutes(R.used) : "–"}</td>
      <td class="num">${o ? `${scoreHtml(g, o)}<div class="pr-pct" data-g="${prGrade(g, o)}">${Math.round(g / o * 100)}%</div>` : scoreHtml(null)}</td>
      <td class="pr-tact"><a href="${href}" ${at} tabindex="-1" aria-hidden="true">${icon("right")}</a></td></tr>`;
  };
  const shown = PR.allSets ? sets : sets.slice(0, PR_SHOWN);
  return `<section class="pr-past"><div class="pr-past-head"><h2 class="pr-past-title">Your practice</h2>${tabs(PR_PERIODS, prPeriod, "pr-period", "choice pr-periods")}</div>
    ${figures}
    ${panel("Past sets", `<table class="dtable pr-qtable pr-sets"><thead><tr><th>Set</th><th class="pr-hide-s">Mode</th><th class="num pr-hide-s">Questions</th><th class="num pr-hide-s">Time</th><th class="num">Marks</th><th></th></tr></thead>
      <tbody>${shown.map(row).join("")}</tbody></table>${sets.length > PR_SHOWN ? `<div class="pr-more">${btn(PR.allSets ? "Show fewer" : `Show all ${sets.length} sets`, PR.allSets ? "up" : "down", { kind: "ghost", sm: true, attrs: `data-act="pr-allsets" aria-expanded="${PR.allSets}"` })}</div>` : ""}`, { flush: true })}</section>`;
}

// ---------- the sheets beside the questions ----------
function renderSheets() {
  let box = $("#pr-sheets");
  const s = PR.sheet && state.page === "practice" ? sheetOf(PR.sheet) : null;
  if (!s) { box?.remove(); document.body.classList.remove("pr-sheets-open"); sheetsWidth(); return; }
  if (!box) { box = document.createElement("div"); box.id = "pr-sheets"; box.className = "pr-sheets-side"; $("#app").appendChild(box); }
  document.body.classList.add("pr-sheets-open");             // (what is under the run bar moves over for it, where there is room)
  const supps = ctxSupps(), years = new Set(supps.map(x => x.paper)).size > 1;
  box.innerHTML = `<div class="pr-sheets" role="complementary" aria-label="${esc(s.title)}">
      <div class="pr-sheets-head">${tabs([...C.sheets.map(x => [x.id, esc(x.title)]), ...supps.map(x => [x.id, esc(suppShort(x, years))])], PR.sheet, "pr-sheet-tab")}${iconbtn("x", "Close", 'data-act="pr-sheet-close"')}</div>
      ${sheetNote(s)}<div class="pr-sheets-body">${sheetPages(s, prShown())}</div></div>`;   // (a supplementary sheet prints its own title: the tab names it)
  sheetsTop();
}
// The panel's top: under the run bar, which keeps its width, following it as it sticks
// (a paper's bar starts under the page's head)
function sheetsTop() {
  const box = $("#pr-sheets");
  if (!box) return;
  const bar = $(".main .pr-runbar")?.getBoundingClientRect(), nav = $("#navbar").getBoundingClientRect().bottom;
  box.style.top = `${Math.round(Math.max(nav + 8, bar ? bar.bottom + 12 : 0))}px`;
  sheetsWidth();
}
for (const type of ["scroll", "resize"]) addEventListener(type, () => { if ($("#pr-sheets")) requestAnimationFrame(sheetsTop); }, { passive: true });
// The panel's width where the page holds both: the room the questions leave drawn at their size, up to the sheet's
// pages at that size, never under --pr-sheet-base (a case study or a landscape sheet beside a question narrower than its
// column). Measured from what the questions need, not the room they have, so the panel's own move changes nothing;
// one at a time, with the scheme hidden, kept as it shows
function sheetsWidth() {
  const root = document.documentElement.style, box = $("#pr-sheets"), s = box && sheetOf(PR.sheet), col = $(".main :is(.pr-one, .pr-paper)");
  if (!s?.pages?.every(p => p.w) || !col || $(".app").offsetWidth < 1024) return root.removeProperty("--pr-sheet-fit");
  if (col.matches(".pr-one:not(.solo)")) return;
  const qs = $$(".desk:not(.pr-msdesk) > .zm-view > .zm-doc > .sheet", col).filter(q => q._fit), z = q => q._fit.pref ?? state.zoom * PRINT;
  if (!qs.length) return;
  const at = col.getBoundingClientRect(), need = Math.max(...qs.map(q => at.width - sheetRoom(q) + q._fit.w * z(q)));
  const room = box.getBoundingClientRect().right - at.left - need - parseFloat(getComputedStyle(col).getPropertyValue("--gutter"));
  const most = Math.max(...s.pages.map(sheetPt)) * z(qs[0]) + box.offsetWidth - $(".sp-scroll", box).clientWidth;
  root.setProperty("--pr-sheet-fit", `${Math.floor(Math.min(room, most))}px`);
}
// a note over a sheet where the question shown (a whole paper: any of its questions) was sat with an older edition of
// it than the one shown (Chemistry's data booklet: course.json "older", the last year sat with one)
function sheetNote(s) {
  const R = PR.run, o = s.older;
  if (!o || !R || state.arg !== "do") return "";
  const ids = (R.mode === "one" ? [R.items[R.i]?.id] : R.items.map(it => it.id)).filter(id => C.byId[id]);
  const n = ids.filter(id => year(C.byId[id]) <= o.to).length;
  if (!n) return "";
  const who = n < ids.length ? "Some of these questions" : n > 1 ? "These questions" : "This question";
  return `<div class="pr-sheets-note">${icon("info")}<span>${who} originally used an older version of the ${esc(s.title.toLowerCase())}. Some values may have changed.</span></div>`;
}
function setSheet(id) {
  PR.sheet = id;
  renderSheets();
  for (const b of $$("[data-act=pr-sheet]")) b.setAttribute("aria-pressed", String(b.dataset.all != null ? !!PR.sheet : b.dataset.supp != null ? isSide(PR.sheet) : PR.sheet === b.dataset.v));
}

// ---------- sharing: the questions as share codes (app.js), what the parts match as a character per topic, kind,
// relationship, routine or not and challenging or not (their places in the taxonomy), the mode as one letter; the
// address names the course (app.js) ----------
const MATCH_KEYS = ["topics", "kinds", "rels", "demand", "hard"];
const matchKeys = () => ({ topics: Object.keys(C.tax.topics), kinds: C.tax.kinds || [], rels: [...new Set(Object.values(C.tax.formulas || {}).flat())],
                           demand: Object.keys(DEMAND_NAMES), hard: ["yes", "no"] });
const placeWidth = list => list.length > 64 ? 2 : 1;      // (characters a value's place takes: two past 64 values)
function shareLink(ids, match, mode) {
  const keys = matchKeys(), code = (n, w) => w === 2 ? B64[n >> 6] + B64[n & 63] : B64[n];
  const m = match ? MATCH_KEYS.map(k => (match[k] || []).map(v => keys[k].indexOf(v)).filter(n => n >= 0).map(n => code(n, placeWidth(keys[k]))).join("")).join(".") : "";
  return `${location.origin}${addressOf("practice")}#s-${packIds(ids)}!${m}!${mode === "paper" ? "p" : "1"}`;
}
function openLink(arg) {                                   // a shared set: its questions in the setup, its mode chosen
  const [codes = "", m = "", mode = "1"] = arg.split("!"), keys = matchKeys();
  const named = unpackIds(codes), list = named.filter(id => C.byId[id]), lost = named.length - list.length;
  if (!list.length) return toast("No questions in this link were found.");
  if (lost) toast(`${lost} of the set's questions ${lost === 1 ? "is" : "are"} not on the site`);   // (a link cut short, or a question taken down)
  const values = (k, s = "") => {
    const w = placeWidth(keys[k]), out = [];
    for (let i = 0; i + w <= s.length; i += w) out.push(keys[k][w === 2 ? B64.indexOf(s[i]) * 64 + B64.indexOf(s[i + 1]) : B64.indexOf(s[i])]);
    return out.filter(Boolean);
  };
  const parts = m.split("."), match = Object.fromEntries(MATCH_KEYS.map((k, j) => [k, values(k, parts[j])]).filter(([, v]) => v.length));
  PR.mode = mode === "p" ? "paper" : "one";
  prSource({ from: "link", ids: list, name: "A set shared with you", match: Object.keys(match).length ? match : null });
}
function share(all, match, mode) {                         // the link, and a QR code of it to scan from a board or a phone
  const ids = all.filter(id => !C.byId[id]?.local), own = all.length - ids.length;   // (yours are in your browser only: said)
  if (!ids.length) return toast("Custom questions cannot be shared by link, as they are only stored in your browser.");
  const link = shareLink(ids, match, mode);
  dialog("Share this set", `<p>Anyone with the link gets the same ${plural(ids.length, "question")} in Practice${mode === "paper" ? ", as a paper" : ""}. Their answers and marks stay in their own browser.</p>
    ${own ? `<p class="hint">${own === 1 ? "Your custom question is" : `Your ${own} custom questions are`} not in the link, as ${own === 1 ? "it is" : "they are"} only stored in your browser.</p>` : ""}
    <div class="pr-qr" id="pr-qr"><span class="hint">Creating the QR code…</span></div>${linkRowHtml(link)}`,
    navigator.share ? [["Close", "", null], ["Share…", "primary", () => shareSheet(`${C.name}: ${plural(ids.length, "question")} to practise`, link)]] : [["Close", "primary", null]]);
  $(".share-link input")?.select();
  qrInto("#pr-qr", link, 220);
}

// ---------- actions ----------
document.addEventListener("click", ev => {
  if (state.page === "practice" && (state.arg === "results" || state.arg?.startsWith("past-")) && ev.target.closest('[data-go="question"]')) PR.resultsY = scrollY;
  const t = ev.target.closest("[data-act]");
  if (!t || t.disabled) return;
  const d = t.dataset, R = PR.run;
  if (d.act === "pr-paper") return practiseFrom({ from: "paper", ids: paperItems().all, name: "Your paper", parts: Object.fromEntries(BD.keep) });
  if (state.page !== "practice") return;
  switch (d.act) {
    case "pr-count": PR.count = d.v; return redraw();
    case "pr-fullexam": {
      const ks = examSections(d.pick || null);
      for (const [k] of courseSections()) PR.custom.marks[k] = ks.includes(k) ? C.profile.exam[k]?.marks ?? 0 : 0;
      return redraw();
    }
    case "pr-customby": PR.customBy = d.v; return redraw();
    case "pr-cstep": {                                     // (a written section's marks go in fives)
      const c = PR.custom[PR.customBy], step = PR.customBy === "marks" && d.k !== "mcq" ? 5 : 1;
      c[d.k] = Math.max(0, (c[d.k] ?? 0) + +d.d * step);
      return redraw();
    }
    case "pr-order": PR.order = d.v; return redraw();
    case "pr-opts": PR.opts = !PR.opts; return redraw();
    case "pr-mode": PR.mode = d.v; return redraw();
    case "pr-timer": PR.timer = d.v; return redraw();
    case "pr-unsrc": PR.src = null; PR.count = "10"; PR.order = "shuffle"; PR.mcFirst = false; return redraw();
    case "pr-start": { const list = prChosen(); PR.seed++; return startRun(list, { match: prMatch(), name: PR.src ? PR.src.name : "Your set" }); }
    case "pr-share-setup": return share(prChosen().map(e => e.id), prMatch(), PR.mode);
    case "pr-share": return share(R.items.map(it => it.id), R.match, R.mode);
    case "pr-go": R.seen.add(R.i); R.i = Math.max(0, Math.min(R.items.length - 1, +d.i)); return render();
    case "pr-choose": {
      const it = R.items[R.i];
      if (R.chosen[it.id]) return;
      const held = document.activeElement?.closest(".q-opt, .answer-opt");   // (the keyboard's: its button goes with the drawing)
      R.chosen[it.id] = d.v; R.done[it.id] = true;
      noteScore(it);                                       // (at its marks: old Higher Mathematics' are 2)
      answered();
      const desk = $('.pr-one .pr-desk[data-draw="q"]');   // (the question again, its answer boxed)
      if (desk) { desk.classList.remove("drawn"); drawDesk(desk); }
      if (held) $(".pr-one .pr-scroll")?.focus({ preventScroll: true });
      return;
    }
    case "pr-reveal": {
      const it = R.items[R.i];
      R.done[it.id] = true; delete R.hid[it.id];
      noteScore(it);
      answered();
      setOneCols();
      return drawDesks($("#pr-answer"));
    }
    case "pr-hide": {                                      // (the scheme and the marks out of view, the marks kept)
      R.hid[R.items[R.i].id] = true;
      $("#pr-answer").innerHTML = answerHtml();
      return setOneCols();
    }
    case "pr-star": toggleStar(d.id); for (const b of $$(`[data-act="pr-star"][data-id="${d.id}"]`)) b.outerHTML = prStar(d.id); return;
    case "pr-pmark": return setPartMark(+d.i, d.part, +d.v);
    case "pr-mfold": {                                     // (a phone's marks: their one line, or the bars)
      PR.marksOpen = !PR.marksOpen;
      $(".pr-marks-panel").classList.toggle("folded", !PR.marksOpen);
      t.outerHTML = marksFold();
      return $(".pr-mfold")?.focus();
    }
    case "pr-full": {                                      // (every part that counts its full marks: an either/or's one alternative)
      const it = R.items[+d.i], m = R.pgot[it.id] ||= {};
      for (const p of prCounted(it)) m[p.label] = p.marks;
      noteScore(it);
      $(".pr-marks-panel .panel-body").innerHTML = partsMarkHtml(+d.i);
      $("#pr-mtotal").textContent = marksSum(+d.i);
      $("#pr-progress").innerHTML = progressHtml();
      return;
    }
    case "pr-end": {                                       // (asked first while questions are left undone)
      R.seen.add(R.i);
      const end = () => { R.finished = true; go("practice", "results"); }, left = R.items.filter(it => !R.done[it.id]).length;
      return left ? dialog(`End with ${plural(left, "question")} not done?`, "", [["Keep going", "", null], ["End", "primary", end]]) : end();
    }
    case "pr-reopen": R.finished = false; return go("practice", "do");
    case "pr-pick": {
      const it = R.items[+d.i];
      if (R.chosen[it.id] === d.v) delete R.chosen[it.id]; else R.chosen[it.id] = d.v;
      for (const b of $$(`.q-opt[data-i="${d.i}"]`)) b.setAttribute("aria-pressed", String(b.dataset.v === R.chosen[it.id]));
      return;
    }
    case "pr-pause": { if (R.pausedAt) { R.paused += Date.now() - R.pausedAt; R.pausedAt = null; } else R.pausedAt = Date.now(); return tick(); }
    case "pr-finish": return dialog("Finish and mark?", `<p>You'll mark your answers against the marking scheme next${R.limit && elapsed() < R.limit ? `, with ${clock(R.limit - elapsed())} still on the clock` : ""}.</p>`,
      [["Keep going", "", null], ["Finish and mark", "primary", () => {
        R.used = elapsed(); R.finished = true;
        for (const it of R.items) noteScore(it);
        go("practice", "mark");
      }]]);
    case "pr-showq": return showQ(+d.i, d.part);
    case "pr-jump": return $(`#mi-${d.i}`)?.scrollIntoView({ behavior: smooth(), block: "start" });
    case "pr-showq-close": return closeQ();
    case "pr-again": { const S = d.set ? prSetOf(d.set) && prPastRun(prSetOf(d.set)) : R;   // (the same parts again; a past set's too)
      if (!S) return;
      const was = new Map(S.items.map(it => [it.id, it.parts]));
      return startRun(S.items.map(it => C.byId[it.id]), { match: S.match, parts: e => was.get(e.id), mode: S.mode, timer: S.timer, name: S.name }); }
    case "pr-setdel": { const rec = prSetOf(d.set);
      if (!rec) return;
      const undo = prSetsDrop([rec]);
      go("practice");
      return toast("Set deleted.", () => { undo(); go("practice", `past-${rec.id}`); }); }
    case "pr-period": prPeriod = d.v; store.set("period", d.v); return redraw();
    case "pr-alltopics": PR.allTopics = !PR.allTopics; return redraw();
    case "pr-allsets": PR.allSets = !PR.allSets; return redraw();
    case "pr-new": PR.src = null; return go("practice");
    case "pr-similar":                                     // (the setup's own filters: the topics marks were lost on, not tried; as many as asked for)
      Object.assign(PR, { src: null, similar: state.arg || "setup", sel: { topic: new Set(d.topics.split(" ")), practice: new Set(["new"]) }, units: new Set(), count: "10", order: "shuffle", mcFirst: false, seed: newSeed() });
      return go("practice");
    case "pr-sheet":
      if (d.all != null) { if (!PR.sheet) return setSheet(d.v); if (isSide(PR.sheet) && PR.run) PR.run.suppClosed = true; return setSheet(null); }   // (a phone's Sheets: open or shut)
      if (d.supp != null && isSide(PR.sheet)) { if (PR.run) PR.run.suppClosed = true; return setSheet(null); }   // (the questions' sheets: shut, or the first)
      return setSheet(PR.sheet === d.v ? null : d.v);
    case "pr-sheet-tab": return setSheet(d.v);
    case "pr-sheet-close": if (isSide(PR.sheet) && PR.run) PR.run.suppClosed = true; return setSheet(null);
  }
});
document.addEventListener("change", ev => {
  if (state.page !== "practice") return;
  const t = ev.target, R = PR.run;
  if (t.dataset.prCustom) { PR.custom[PR.customBy][t.dataset.prCustom] = Math.max(0, Math.round(+t.value || 0)); return redraw(); }
  if ("prMcfirst" in t.dataset) { PR.mcFirst = t.checked; return redraw(); }
  if (t.dataset.prOk) { const it = R.items[+t.dataset.prOk]; R.mcOk[it.id] = t.checked; for (const x of R.items) if (C.byId[x.id].type === "mcq") noteScore(x); return updateLeft(); }
});
document.addEventListener("keydown", ev => {
  if (state.page !== "practice" || ev.target.closest?.("input, select, textarea") || ev.ctrlKey || ev.metaKey || ev.altKey) return;
  const R = PR.run;
  if (ev.key === "Escape") {
    if (PR.sheet) setSheet(null);
    else if (PR.showQ) closeQ();
    return;
  }
  const one = state.arg === "do" && R && !R.finished && R.mode === "one";
  if (one && (ev.key === "ArrowLeft" || ev.key === "ArrowRight")) {
    const j = R.i + (ev.key === "ArrowRight" ? 1 : -1);
    if (j >= 0 && j < R.items.length) { ev.preventDefault(); $(`.pr-onebar [data-act="pr-go"][data-i="${j}"]`)?.click(); }
    return;
  }
  if (state.arg !== "do" || !R || R.finished || ev.key.length !== 1 || !keysOn(ev)) return;
  const k = ev.key.toUpperCase(), e = R.mode === "one" ? C.byId[R.items[R.i].id] : null, keys = optionKeys();
  const press = sel => { const b = $(sel); if (b) { ev.preventDefault(); b.click(); } };
  if (e?.type === "mcq" && (keys.includes(k) || keys[+k - 1])) return press(`[data-act="pr-choose"][data-v="${keys.includes(k) ? k : keys[+k - 1]}"]`);
  if (e?.type === "written" && k === "M") return press('[data-act="pr-hide"], [data-act="pr-reveal"]');
  if (e && k === "F") return press('[data-act="pr-full"]');
  if (e && k === "S") return press('[data-act="pr-star"]');
  const sheet = [...C.sheets, ...ctxSupps()][+k - 1];      // (a number: the sheets panel's tab, in its order; its own number again closes it)
  if (e?.type !== "mcq" && /\d/.test(k) && sheet) {
    ev.preventDefault();
    if (PR.sheet !== sheet.id) return setSheet(sheet.id);
    if (isSide(sheet.id)) R.suppClosed = true;
    setSheet(null);
  }
});
for (const type of ["click", "keydown", "change"]) document.addEventListener(type, () => { if (state.page === "practice") prKeep(); });   // (after the page's own)
addEventListener("pagehide", () => { if (state.page === "practice") prKeep(); });
document.addEventListener("visibilitychange", () => { if (document.hidden && state.page === "practice") prKeep(); });
onRoute(to => { PR.showQ = null; if (to.page !== "practice") { PR.sheet = null; PR.more = false; renderSheets(); renderMore(); } });   // (a move: the question's window
                                                           //  closed with #layer's; leaving Practice: its panels close)
