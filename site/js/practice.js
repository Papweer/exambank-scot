// Practice: doing questions on screen. A short setup (a few of Browse's filters, with Practice's own choices, and the
// rest in All filters; or the questions Browse, the paper, results or a shared link sent here), in two columns: what
// across the page; how (the mode as two cards, how many, the order, a timer) and Start at the side. Two modes: one at a
// time (each question with the parts that match the filters and the answer beside it, its marking scheme once the
// question is done, a multiple-choice answer marked as it is clicked; a progress bar a step per question) and as a
// paper (one long page, an optional timer from the marks in the corner, then marked against the marking scheme set
// out as the papers' is, each part with its mark and its question in a window). Marks are optional, entered part by
// part as a bar of numbers; with marks, the results start with where marks were lost and offer similar questions. The
// course's sheets and the marking scheme open as windows beside the questions; a set goes as a short link (and a QR code); each try goes into the
// practice record (app.js). Under the setup, Your practice: the marks of the sets done in a period chosen, by topic, and
// each past set, which opens its results.

// ---------- the setup ----------
const PR = {
  src: null,                                               // questions sent here: {from, ids, name, match, onCourse, parts}; null: the filters below
  similar: null,                                           // the filters set by Practise similar, until a set starts: where from ("results", a past set's "past-<id>", "setup")
  units: new Set(), relQ: "", more: false,           // the units opened, the relationships' find box, All filters open
  opts: false,                                             // More options open (the order)
  size: null, customBy: "marks", order: "shuffle", mode: "one", timer: "off", seed: newSeed(),   // size: a number (prSizes, the course's own), "0" (all) or "custom" (so much of each section)
  mcFirst: false,                                          // order: listed (as sent), shuffle or paper (newest paper first); mcFirst: multiple choice first
  custom: null,                                            // a custom set's sizes (prCustom), the course's own
  run: null,                                               // the set being done (startRun)
  wins: [], recent: [],                                    // the sheets open as windows, in their tabs' order; the windows last brought to the front, the latest first
  resultsY: 0,                                             // the results' scroll
  z: 1,                                                    // a paper's pages' size at rest, px per pt (prFit)
  marksOpen: null,                                         // Your marks open or folded to its one line (null: not chosen, marksOpen)
  allTopics: false, allSets: false,                        // Your practice: every topic shown, every past set listed
};
// The filters' choices are Browse's (browse.js: B.sel, kept for each course there), so a filter chosen on either page is
// chosen on both; Browse's search and order stay its own
Object.defineProperty(PR, "sel", { get: () => B.sel, set: v => { B.sel = v; }, enumerable: true });
perCourse(PR, () => ({ src: null, similar: null, units: new Set(), relQ: "", run: prKept(), wins: [], recent: [], resultsY: 0, size: prSizes().usual, custom: prCustom(), allTopics: false, allSets: false }));
// How many questions a set can have: the most of these that take the course's questions an hour or less on average, to
// start with (Higher Physics' 10, Higher History's 1), one fewer and two more
const PR_SIZES = [1, 2, 3, 5, 10, 20];
function prSizes() {
  const on = C.entries.filter(e => e.in_spec !== "no"), each = sum(on, e => e.marks * pace(sectionOf(e))) / on.length;
  const i = Math.max(0, PR_SIZES.findLastIndex(n => n <= 10 && n * each <= 3600));
  return { usual: String(PR_SIZES[i]), all: PR_SIZES.slice(Math.max(0, i - 1), i + 3).map(String) };
}
// A custom set's sizes to start from, for each of the course's sections: by marks about 40% of the section's in the
// exam (a written section's in fives), or its commonest question's if more (Higher History's essays are 22); by
// questions ten multiple choice and four of a written section
function prCustom() {
  const marks = {}, questions = {};
  for (const [k] of courseSections()) {
    const m = (C.profile.exam?.[k]?.marks ?? 50) * 0.4, worth = {};
    for (const e of C.entries) if (e.in_spec !== "no" && sectionOf(e) === k) worth[e.marks] = (worth[e.marks] || 0) + 1;
    const common = +Object.entries(worth).sort((a, b) => b[1] - a[1])[0]?.[0] || 0;
    marks[k] = Math.max(common, k === "mcq" ? Math.round(m) : Math.max(5, Math.round(m / 5) * 5));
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
const prSingle = () => PR.run.mode === "one" || marking(); // (one question on the screen, not a paper's pages)
// the sources and supplementary sheets of the questions on the screen: the one shown (one at a time, or marking), or the
// set's (as a paper)
const prShown = () => { const R = PR.run; return !R || state.arg !== "do" && !marking() ? [] : (prSingle() ? [R.items[R.i]] : R.items).filter(Boolean).map(it => ({ id: it.id, keep: withRevealed(it.id, it.parts) })); };
function ctxSupps() {                                      // (nums: the numbers, in the set shown, of the questions each is for)
  const seen = new Map();                                  // (a case study several share, one's copy: the
  const same = s => s.n === "case" ? `${s.paper}:${caseOf(C.byId[s.q])}` : s.id;   //  paper's, each question holding it)
  prShown().forEach((it, i) => { for (const s of sidesOf(it.id, it.keep)) (seen.get(same(s)) || seen.set(same(s), { ...s, nums: [] }).get(same(s))).nums.push(i + 1); });
  return [...seen.values()];
}
const numRanges = ns => ns.filter((n, i) => n !== ns[i - 1] + 1).map(a => { let b = a; while (ns.includes(b + 1)) b++; return a === b ? a : `${a}–${b}`; }).join(", ");   // "1–3, 5"

const caseOf = e => e.case_at ?? e.sources_h;              // (a case study's: where it is printed, else how tall it is)
const sharedOf = e => e.sources?.includes("case") ? `case:${e.source?.paper}:${caseOf(e)}` : e.supp?.length ? `supp:${e.source?.paper}:${e.supp[0]}` : null;
// A list as runs: the questions sharing a case study or booklet, in printed order, so its pages are read once; any
// other question alone
function runsOf(list) {
  const runs = new Map();
  for (const e of list) { const k = sharedOf(e) ?? e.id; if (runs.has(k)) runs.get(k).push(e); else runs.set(k, [e]); }
  return [...runs.values()].map(run => run.sort(inPaper));
}
function runsToMarks(runs, most, marks) {                  // whole runs as near that many marks as they can come, or one cut to fit
  const sets = new Map([[0, []]]);                         // (marks -> the first runs found that add up to them)
  for (const run of runs) {
    if (sets.has(most)) break;
    const m = sum(run, marks);
    for (const [at, set] of [...sets]) if (at + m <= most && !sets.has(at + m)) sets.set(at + m, [...set, run]);
  }
  if (sets.size > 1) return sets.get(Math.max(...sets.keys())).flat();
  const cut = (run, left) => run.filter(e => marks(e) <= left && ((left -= marks(e)), true));
  return runs.map(run => cut(run, most)).find(run => run.length) || [];
}

const prPool = () => pool(PR).filter(e => passes(e, null, PR));   // what the setup's filters give (Browse's filters, Practice's own choices)
const prFiltered = () => { redraw(); renderMore(); };       // (a filter changed: the setup and the All filters window again)
const prCandidates = () => PR.src ? PR.src.ids.map(id => C.byId[id]).filter(Boolean) : prPool();
// "Multiple choice first" is offered one at a time (a paper's sections already put it first), where the order is not
// As sent and the set holds both types
const prMcOffered = () => PR.mode === "one" && PR.order !== "listed" && new Set(prCandidates().map(e => e.type)).size > 1;
function prChosen() {                                      // the setup's questions in order, as many as asked for
  const match = prMatch(), marks = e => shownMarks(e, match), first = shuffledBy(PR.seed);
  const ordered = l => PR.order === "shuffle" ? runsOf(l).sort((a, b) => first(a[0], b[0])) : runsOf(l);
  let list = prCandidates();
  if (PR.order === "shuffle") list = ordered(list).flat();
  else if (PR.order === "paper") list = [...list].sort(newestFirst);
  if (PR.size === "custom") {
    const c = PR.custom[PR.customBy], keep = new Set(courseSections().flatMap(([k]) => {
      const own = list.filter(e => sectionOf(e) === k);
      return PR.customBy === "questions" ? own.slice(0, c[k] ?? 0) : runsToMarks(ordered(own), c[k] ?? 0, marks);
    }));
    list = list.filter(e => keep.has(e));
  } else if (+PR.size) list = list.slice(0, +PR.size);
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
  PR.similar = null;
  go("practice", "do");
}
function practiseFrom(src) {                               // questions sent from Browse or the paper: to the setup
  prSource(src);
  go("practice");
}
function prSource(src) {
  PR.src = src;
  PR.size = src.from === "link" || src.ids.length <= 20 ? "0" : prSizes().all.at(-1);   // (a shared set: all of it)
  PR.order = "listed"; PR.mcFirst = false;                 // (as sent, whatever sent it)
}
function prUnsource() { Object.assign(PR, { src: null, size: prSizes().usual, order: "shuffle", mcFirst: false }); }   // (back to the filters)
// Marks are entered part by part (a question without parts as one, "q"; an essay its scheme's criteria, "c1"…, or one
// "q" with its bands, or the only marks its grid gives, pegs; a translation its units, "c1"… too); a question's mark is
// its marked parts', out of what those parts are worth
const markParts = it => {
  const e = C.byId[it.id], ls = itemLeaves(it), cs = e.units ? Array.from({ length: e.units }, (_, k) => ({ name: `Unit ${k + 1}`, marks: e.marks / e.units })) : e.criteria;
  if (ls.length) return ls;
  if (cs?.length > 1) return cs.map((c, k) => ({ label: `c${k + 1}`, name: c.name, marks: c.marks, bands: c.bands, topic: null }));
  return [{ label: "q", marks: itemMarks(it), bands: cs?.[0].bands, pegs: e.pegs, topic: null }];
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

// ---------- drawing: a question with the parts shown, or its scheme ----------
// desks drawn as they come near the screen (their question loaded first): data-draw q (the question), ms (its marking
// scheme) or mp (its marking principles); data-i: the item
const deskObs = new IntersectionObserver(entries => {
  for (const en of entries) if (en.isIntersecting && en.target.isConnected) { deskObs.unobserve(en.target); drawDesk(en.target); }   // (its page may have gone meanwhile)
}, { rootMargin: "800px" });
const widthObs = widthFitter();
function drawDesks(root) { for (const d of $$(".pr-desk:not(.drawn)", root)) deskObs.observe(d); }
function drawDesk(desk) {
  desk.classList.add("drawn");
  whenLoaded(desk, PR.run.items[+desk.dataset.i].id, q => paintDesk(desk, q), () => loadFailed(desk));
}
const prCalled = id => qnBy(Object.fromEntries(PR.run.items.map((it, k) => [it.id, k + 1])))(id);   // (the numbers its words call the set's questions by: paper.js)
function paintDesk(desk, q) {
  const it = PR.run.items[+desk.dataset.i], id = it.id, kind = desk.dataset.draw;
  const ps = it.parts, n = +desk.dataset.i + 1;
  const answer = q.type === "mcq" && (PR.run.done[id] || PR.run.finished) ? C.byId[id].answer : null;   // (boxed once answered, or when marking,
  const chosen = PR.run.chosen[id], wrong = answer && chosen !== answer ? chosen : null;                //  with the letter given where it was wrong)
  const pick = q.type === "mcq" && !answer ? { act: PR.run.mode === "one" ? "pr-choose" : "pr-pick", i: n - 1, chosen } : null;   // (until then its options are clicked as printed)
  const spaces = (frame, h) => INK.open && INK.spaces || inkBelow(id, frame, h);   // (open as you draw; else those drawn in)
  desk.innerHTML = "";
  if (kind === "q") sheetInto(desk, drawQuestion(q, { num: n, called: prCalled(id), answer, wrong, pick, spaces, ...cutsOf(id, ps) }), {}, QS_WORDS);
  else if (kind === "mp") sheetInto(desk, drawPrinciples(q), { pad: 14, cls: "scheme-sheet" });
  else schemeInto(desk, { ...q, ms: qnScheme(q.ms, q.source?.q, prCalled(id)), source: { ...q.source, q: n } }, ps, { pad: 14, cls: "scheme-sheet" });   // (numbered as in the set)
  fit(desk);
  widthObs.observe(desk);
  winsFit();
}
// Draw opened or closed, or Expand answer spaces switched: the questions drawn again with their answer spaces opened or
// closed, the part at the top of the view kept where it is on the screen (one looked into as its space closes: what is
// under it, moved up). With Expand answer spaces off, a space closes as its drawing is erased
const hasSpaces = q => bdLined() ? !q.criteria : !!(q.type === "mcq" || q.space || q.parts?.some(p => p.space) || Object.values(q.pieces || {}).some(p => p.spaces?.length));
const qDesks = () => state.page === "practice" ? $$('.pr-desk.drawn[data-draw="q"]') : [];
addEventListener("inkopen", () => {
  if ($(".pr-pages")) return prRelay();
  respace(qDesks().filter(d => hasSpaces(C.q[PR.run.items[+d.dataset.i].id] || {})));
});
addEventListener("inkchange", () => {
  if (!INK.open || INK.spaces) return;
  if ($(".pr-pages")) return prAsked.some(([id, frame, h, open]) => inkBelow(id, frame, h) !== open) && prRelay();
  respace(qDesks().filter(d => $$(".q-space:not([data-fixed])", d).some(s => {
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
  widthObs.disconnect(); prPagesObs.disconnect();
  if (state.arg === "do" && R?.finished && R.mode === "one") R.finished = false;   // (Back from the results: the questions again)
  suppFollow();                                            // (before drawing: the sheet buttons drawn as they are)
  prSetNote(R);                                            // (one left as the page was hidden, its write not ended: kept again)
  const past = state.arg?.startsWith("past-") ? prSetOf(state.arg.slice(5)) : null;
  if (state.arg === "do" && R && !R.finished) R.mode === "one" ? renderOne(main) : renderPaper(main);
  else if (state.arg === "mark" && R?.mode === "paper") renderOne(main);
  else if (state.arg === "results" && R) renderResults(main);
  else if (past) renderResults(main, prPastRun(past), past);
  else {                                                   // (no set for the address: the setup's, Back not returning to it)
    if (state.arg) { history.replaceState(null, "", addressOf("practice")); state.arg = null; }
    renderSetup(main);
  }
  renderWins();
}
// The run bar's buttons, each opening and closing its own (data-v: a sheet, "sides" the questions' own, "all" a phone's one
// button, for every sheet)
const barName = s => s.title === "Relationships sheet" ? "Relationships" : s.title;
const sheetBtn = (name, v, ic = "book") => btn(name, ic, { kind: "ghost", attrs: `data-act="pr-sheet" data-v="${v}" aria-pressed="${winsOn(v)}" title="${esc(name)}"` });
const sheetsBtn = () => winIds("all").length ? sheetBtn(C.sheets.length ? "Sheets" : paneName(ctxSupps()), "all") : "";
const calcBtn = () => hasCalculator() ? sheetBtn("Calculator", "calc", "calculator") : "";
const sidesBtn = () => ctxSupps().length ? sheetBtn(sidesName(ctxSupps()), "sides") : "";
const sheetBtns = () => C.sheets.map(s => sheetBtn(barName(s), s.id)).join("") + sidesBtn();
// One at a time, a question's sources and supplementary sheets open with it (closed by hand, they stay closed for the set;
// those that only set the scene stay closed, their button the tab), and those of the question before close. A phone shows
// what is open in the question's place, so there each question opens with everything closed, its marking scheme too
// (but not as a paper is marked)
function suppFollow() {                                   // (open only on a set's own pages, where its buttons are: never over the
  const R = PR.run, mine = ctxSupps();                     //  setup's or the results')
  if (!prShowsQuestions()) { PR.wins = []; return; }
  if (prSingle() && state.mode === "phone") {
    PR.wins = [];
    if (!marking() && schemeShown()) R.hid[R.items[R.i].id] = true;
    return;
  }
  PR.wins = PR.wins.filter(id => !isSide(id) || mine.some(s => s.id === id));
  if (prSingle() && mine.length && !PR.wins.some(isSide) && !R.suppClosed && !mine[0].closed) winsAdd(winIds("sides"));
  if (marking()) winToFront("ms");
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
      <p class="pr-sum"><b>${plural(list.length, "question")}</b> · ${plural(marks, "mark")}${split.filter(Boolean).length > 1 ? ` <span class="dim">(${split.filter(Boolean).join(" + ")})</span>` : ""}${list.length ? ` · <span class="pr-time-sum">${time}</span>` : ""}</p>
      <div class="pr-start-actions">${btn("Share", "share", { kind: "ghost", attrs: `data-act="pr-share-setup" ${list.length ? "" : "disabled"}` })}
        ${btn(PR.mode === "one" ? "Start" : "Start the paper", "right", { kind: "primary", attrs: `data-act="pr-start" ${list.length ? "" : "disabled"}` })}</div></div>`;
}
function howHtml() {
  const all = prCandidates(), total = all.length, match = prMatch(), exam = C.profile.exam;
  const sizes = [...(PR.src && total <= 20 ? [] : prSizes().all.map(n => [n, n])), ["0", `All ${total}`], ["custom", "Custom"]];
  const by = PR.customBy, c = PR.custom[by], unit = by === "marks" ? "marks" : "questions", full = courseSections().filter(([k]) => exam?.[k]);
  const tooFew = k => { const own = by === "marks" && c[k] ? all.filter(e => sectionOf(e) === k) : []; return own.length && own.every(e => shownMarks(e, match) > c[k]); };
  const field = (k, name) => `<div class="pr-cfield"><span>${name}</span>${stepper(`data-act="pr-cstep" data-k="${k}"`,
      `<span class="field wide"><input inputmode="numeric" autocomplete="off" value="${c[k] ?? 0}" data-pr-custom="${k}" aria-label="${name} ${unit}"></span>`, ["Fewer", c[k]], ["More"], "pr-cstep")}<span class="dim">${unit}</span></div>${tooFew(k) ? `<p class="hint">No question is worth ${plural(c[k], "mark")} or less.</p>` : ""}`;
  const custom = PR.size === "custom" ? `<div class="pr-custom">${tabs([["marks", "By marks"], ["questions", "By questions"]], by, "pr-customby", "choice")}
      ${courseSections().map(([k, name]) => field(k, calcCourse() ? `Paper ${k === "calc" ? 2 : 1} (${name.toLowerCase()})` : name)).join("")}
      ${by === "marks" && full.length ? (choiceSections().length ? choiceSections() : [""]).map(pick => {   // (one a choice: Computing Science's with Database, with Web)
        const ks = examSections(pick || null).filter(k => exam[k]);
        return `<button class="chip" data-act="pr-fullexam" data-pick="${pick}" ${C.profile.exam_format ? `title="${C.profile.exam_format} exam format"` : ""} aria-pressed="${full.every(([k]) => c[k] === (ks.includes(k) ? exam[k].marks : 0))}">A full exam${pick ? ` with ${shortOfSection(pick)}` : ""}: ${ks.map(k => exam[k].marks).join(" + ")}${ks.length > 1 ? "" : " marks"}</button>`;
      }).join("") : ""}</div>` : "";
  return `<section class="panel pr-how"><div class="panel-head"><h2 class="panel-title">How</h2></div><div class="panel-body">
      ${modeHtml()}
      <div class="fgroup"><h3 class="fgroup-title">How many</h3>${PR.src?.from === "link" ? `<p class="hint">All ${plural(total, "question")}, as shared</p>`   // (a shared set: practised whole)
        : `${tabs(sizes, PR.size, "pr-size", "choice")}${custom}`}</div>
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
const PR_MAIN = ["topic", "type", "kind", "hard", "practice", "starred"];   // (the filters on the setup; every one, these too, in All filters)
function filtersHtml() {                                   // Browse's filters with Practice's own choices: a few, the rest behind All filters
  const main = PR_MAIN.map(id => FILTER[id]).filter(f => f && !f.hidden), others = FILTERS.filter(f => !main.includes(f) && isOn(f, PR));
  return `<section class="panel pr-what" data-fx="pr"><div class="panel-head"><h2 class="panel-title">What</h2>${btn("Clear all", "", { kind: "ghost", sm: true, attrs: `data-act="f-clear" ${clearable(PR) ? "" : "disabled"}` })}</div>
    ${PR.similar && clearable(PR) ? `<p class="hint pr-similar">Questions you haven't tried, from topics you lost marks on.</p>` : ""}
    <div class="panel-body">${allFiltersBtn(others.length)}
      ${main.map(f => filterSection(f, PR)).join("")}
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
// A phone's bar is End, the progress and Share, with Previous, Sheets and Next at the foot (.pr-onefoot).
// Marking a paper (/practice/mark) is this page too: each written question with its scheme shown, a section's multiple
// choice one step (prSteps) with its answers as the answer grid (mcGridHtml), See the results in place of End and Finish
const marking = () => state.arg === "mark";
function prSteps() {                                       // each step's questions, by their places in the set
  const R = PR.run;
  if (!marking()) return R.items.map((_, k) => [k]);
  return runSections().flatMap(g => {
    const mc = g.items.filter(([it]) => C.byId[it.id].type === "mcq").map(([, k]) => k);
    return [...mc.length ? [mc] : [], ...g.items.filter(([, k]) => !mc.includes(k)).map(([, k]) => [k])];
  });
}
function renderOne(main) {
  const R = PR.run, steps = prSteps(), s = steps.findIndex(st => st.includes(R.i)), last = s === steps.length - 1, mark = marking();
  const results = kind => btn("See the results", "right", { kind, attrs: 'data-go="practice" data-arg="results"' });
  const prev = btn("Previous", "left", { attrs: `data-act="pr-go" data-dir="-1" data-i="${steps[s - 1]?.[0] ?? 0}" ${s ? "" : "disabled"}` });
  const next = !last ? btn("Next", "right", { kind: "primary", attrs: `data-act="pr-go" data-dir="1" data-i="${steps[s + 1][0]}" title="Next question (→)"` })
    : mark ? results("primary") : btn("Finish", "check", { kind: "primary", attrs: 'data-act="pr-end"' });
  const tools = mark ? sidesBtn() + fullBtn() + (last ? "" : results())
    : `${sheetBtns()}${calcBtn()}${fullBtn()}${btn("Share", "share", { kind: "ghost", attrs: 'data-act="pr-share" title="Share"' })}${btn("End", "x", { attrs: 'data-act="pr-end"' })}`;
  main.innerHTML = `<div class="pr-onepage" data-zarea><h1 class="sr">${mark ? "Marking" : "Practice"}: ${esc(R.name)}</h1>
    <div class="pr-runbar pr-onebar">${prev}
      <div id="pr-progress">${progressHtml()}</div>
      ${next}
      <div class="pr-onetools">${tools}</div></div>
    <div class="pr-work pr-one${workCls()}">
      <section class="panel pr-spanel"><div class="panel-head pr-qhead">${qHeadHtml()}</div>
        <div class="pr-scroll" data-zarea tabindex="0" role="region" aria-label="The question"><div class="desk pr-desk" data-draw="q" data-i="${R.i}"></div></div></section>
      ${C.byId[R.items[R.i].id].type === "mcq" ? `<div class="pr-answer" id="pr-answer">${answerHtml()}</div>` : ""}
    </div><div class="pr-onefoot">${prev}<span class="pr-footmid">${mark ? sidesBtn() : sheetsBtn() + calcBtn()}</span>${next}</div></div>`;
  winEls.delete("ms"); winEls.delete("mp");                // (drawn again with its question)
  drawDesks(main);
  $(".pr-gridrow[aria-current]", main)?.scrollIntoView({ block: "nearest" });
  for (const x of [steps[s + 1], steps[s - 1]]) if (x) need([R.items[x[0]].id]).catch(() => {});   // (the next question ready before it is asked for)
}
const schemeShown = () => { const R = PR.run, id = R.items[R.i].id; return C.byId[id].type === "written" && (!!R.done[id] || marking()) && !R.hid[id]; };   // (shown once done, until hidden again)
function qHeadHtml() {                                     // where the question is from, Star, its marks; a written one's marking scheme shown and hidden
  const R = PR.run, it = R.items[R.i], e = C.byId[it.id], named = !e.local && /^ [A-Z][a-z]/.test(partOf(e));   // (" Directed writing": the long label takes two lines)
  return `<div class="pr-qtitle"><h2 class="panel-title"><span class="pr-hide-s">${esc(named ? shortLabel(e) : longLabel(e))}</span><span class="pr-only-s">${esc(shortLabel(e))}</span></h2>${prStar(e.id)}</div><span class="dim">${plural(itemMarks(it), "mark")}<span class="pr-calc">${calcNote(e)}</span></span>${e.type !== "written" ? "" : schemeShown()
    ? btn("Hide the marking scheme", "eyeoff", { kind: "ghost", sm: true, attrs: 'data-act="pr-scheme" title="Hide the marking scheme"' })
    : `<button class="btn primary sm" data-act="pr-scheme" aria-label="Show the marking scheme">${icon("eye")}<span class="lbl pr-hide-s">Show the marking scheme</span><span class="lbl pr-only-s">Marking</span></button>`}`;
}
// a question starred while it is practised, as on Browse's cards (toggleStar), its button after its title (.pr-qtitle: a
// button's baseline is its icon's foot, so the two are centred together, the title's text keeping the head's baseline)
const prStar = id => { const on = B.starred.has(id); return btn(on ? "Starred" : "Star", on ? "starfill" : "star", { kind: "ghost", sm: true, attrs: `data-act="pr-star" data-id="${id}" aria-pressed="${on}"` }); };
function answered() { $("#pr-answer").innerHTML = answerHtml(); $("#pr-progress").innerHTML = progressHtml(); }
// the progress bar: a step per question, coloured by its mark; one left without a mark shows as skipped
const PR_STEP = { current: "this one", full: "full marks", part: "some marks", zero: "no marks", skipped: "skipped: no mark", todo: "not done yet", none: "not marked" };
function markState(it) {                                   // full, part, zero or none; partial: some of its parts not marked
  const got = prScore(it);
  if (got == null) return { s: "none", partial: false };
  return { s: got >= prOf(it) ? "full" : got > 0 ? "part" : "zero", partial: C.byId[it.id].type === "written" && prOpen(it) > 0 };
}
function stepOf(ks) {                                     // a step of questions (their places): as one question's mark, its marks summed
  const R = PR.run, its = ks.map(k => R.items[k]), marked = its.filter(it => prScore(it) != null);
  if (ks.includes(R.i)) return { s: "current", partial: false };
  if (!marked.length) return { s: marking() ? "none" : R.seen.has(ks[0]) ? "skipped" : "todo", partial: false };
  const got = sum(marked, prScore), of = sum(marked, prOf);
  return { s: got >= of ? "full" : got > 0 ? "part" : "zero", partial: marked.length < its.length || its.some(it => markState(it).partial) };
}
function progressHtml() {
  const R = PR.run, all = prSteps(), steps = all.map(stepOf), cur = all.find(ks => ks.includes(R.i));
  const name = x => `${PR_STEP[x.s]}${x.partial ? ", some parts not marked" : ""}`, which = ks => ks.length > 1 ? `Questions ${ks[0] + 1} to ${ks.at(-1) + 1}` : `Question ${ks[0] + 1}`;
  return `<div class="pr-prog"><div class="pr-steps${all.length > 120 ? " dense2" : all.length > 40 ? " dense" : ""}" role="group" aria-label="Your progress">${steps.map((x, k) =>
      `<button class="pr-step${all[k].length > 1 ? " many" : ""}" data-act="pr-go" data-i="${all[k][0]}" data-s="${x.s}" data-partial="${x.partial}" aria-label="${which(all[k])}: ${name(x)}" title="${which(all[k])}: ${name(x)}"></button>`).join("")}</div>
    <span class="dim pr-count" title="${esc(R.name)}">${cur.length > 1 ? `${cur[0] + 1}–${cur.at(-1) + 1}` : R.i + 1} of ${R.items.length}</span></div>`;
}
function answerHtml() {                                    // multiple choice's column: its letters, or the answer grid
  const R = PR.run, it = R.items[R.i], e = C.byId[it.id], id = it.id;
  if (marking()) return mcGridHtml(prSteps().find(ks => ks.includes(R.i)));
  const chosen = R.chosen[id];
  return `<section class="panel"><div class="panel-head"><h2 class="panel-title">Your answer</h2></div><div class="panel-body">${e.ticks ? (chosen ? "" : `<p class="hint">${TICK_LINE}</p>`) : `<div class="answer-opts" role="radiogroup" aria-label="Options">${optionKeys().map(k => {
      const st = chosen ? (k === e.answer ? "right" : k === chosen ? "wrong" : "") : "";
      return `<button class="answer-opt" role="radio" data-act="pr-choose" data-v="${k}" aria-checked="${chosen === k}" data-state="${st}" ${chosen ? "disabled" : ""}>${k}</button>`;
    }).join("")}</div>`}
    ${chosen ? `<div class="result" data-ok="${chosen === e.answer}">${icon(chosen === e.answer ? "check" : "x")}<span><b>${chosen === e.answer ? `Correct: ${plural(e.marks, "mark")}.` : "Incorrect: 0 marks."}</b> ${e.ticks ? (chosen === e.answer ? "" : "The correct box is shown on the question.") : `The answer is ${e.answer}.`}</span></div>` : ""}</div></section>`;
}
// The marking scheme's window: the scheme scrolls on its own, the marks in view under it, or folded to one line, its
// total and Full marks (a phone's, until opened)
const marksOpen = () => PR.marksOpen ?? state.mode !== "phone";
function schemeHtml() {
  const i = PR.run.i;
  return `<div class="pr-scroll" data-zarea tabindex="0" role="region" aria-label="The marking scheme"><div class="desk pr-desk pr-msdesk" data-draw="ms" data-i="${i}"></div></div>
    <section class="panel pr-marks-panel scrolls${marksOpen() ? "" : " folded"}"><div class="panel-head"><h2 class="panel-title">Your marks <span class="dim pr-opt">(optional)</span><span class="dim pr-mtotal" id="pr-mtotal">${marksSum(i)}</span></h2>${
      btn("Full marks", "check", { kind: "ghost", sm: true, attrs: `data-act="pr-full" data-i="${i}"` })}${marksFold()}</div><div class="panel-body">${partsMarkHtml(i)}</div></section>`;
}
const rulesHtml = () => `<div class="pr-scroll" data-zarea tabindex="0" role="region" aria-label="The marking principles"><div class="desk pr-desk pr-mpdesk" data-draw="mp" data-i="${PR.run.i}"></div></div>`;
// Marking, a step of multiple choice as the answer grid: a row of letters for each question, your answer red where it is
// wrong and the answer green; one not answered on screen has its letters to give the answer written, a tick-box
// question its line (markedState). A click anywhere on its row shows the question (its number, for the keyboard)
function mcGridHtml(ks) {
  const R = PR.run, marked = ks.map(k => R.items[k]).filter(it => prScore(it) != null);
  const row = k => {
    const it = R.items[k], e = C.byId[it.id], chosen = R.chosen[it.id];
    const letters = e.ticks ? markedState(it) : `<div class="answer-opts" role="radiogroup" aria-label="Question ${k + 1}">${optionKeys().map(v =>
      `<button class="answer-opt" role="radio" data-act="pr-choose" data-i="${k}" data-v="${v}" aria-checked="${chosen === v}" data-state="${chosen ? (v === e.answer ? "right" : v === chosen ? "wrong" : "") : ""}" ${chosen ? "disabled" : ""}>${v}</button>`).join("")}</div>`;
    return `<div class="pr-gridrow" data-act="pr-go" data-i="${k}"${k === R.i ? ' aria-current="true"' : ""}><button class="pr-gridnum" data-act="pr-go" data-i="${k}" title="Question ${k + 1}">${k + 1}</button>${letters}<span class="pr-gridmark">${marksSum(k)}</span></div>`;
  };
  return `<section class="panel pr-gridpanel"><div class="panel-head"><h2 class="panel-title">Multiple choice</h2><span class="dim">${marked.length ? markStr(sum(marked, prScore)) : "–"} / ${plural(sum(ks, k => itemMarks(R.items[k])), "mark")}</span></div>
    <div class="panel-body"><div class="pr-grid">${ks.map(row).join("")}</div></div></section>`;
}
const marksSum = i => { const it = PR.run.items[i], got = prScore(it); return `${got == null ? "–" : markStr(got)} / ${itemMarks(it)}`; };
const marksFold = () => iconbtn(marksOpen() ? "down" : "up", marksOpen() ? "Hide the marks" : "Show the marks", `data-act="pr-mfold" aria-expanded="${marksOpen()}"`, "pr-mfold");
// A part's optional mark: one joined bar of numbers from 0 (pressed again, cleared), filled from the left up to your
// mark, in its colour (green full marks, amber some, red none), a thin light line between the marks; in halves where
// its scheme gives half marks (0, ½, 1, 1½…); an essay's in its scheme's bands, a short bar each
const markSteps = (i, { marks, pegs }) => { if (pegs) return pegs; const h = halves(C.byId[PR.run.items[i].id]) ? 2 : 1; return Array.from({ length: marks * h + 1 }, (_, k) => k / h); };
function numsHtml(i, p) {
  const { label: part, marks, name, bands } = p;
  const it = PR.run.items[i], got = PR.run.pgot[it.id]?.[part], tone = got == null ? "none" : got >= marks ? "ok" : got > 0 ? "warn" : "bad", steps = markSteps(i, p);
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
  const ps = markParts(PR.run.items[i]), most = of => Math.max(...ps.map(of));
  return `<div class="pr-pmarks${ps.some(p => p.name) && !C.byId[PR.run.items[i].id].units ? " named" : ""}" style="--nums:${most(p => markSteps(i, p).length)};--chars:${most(p => markName(p).length)}"><div class="pr-parts">${ps.map(p => `<div class="pr-pmark"><span class="pr-plabel">${esc(markName(p))}</span>${numsHtml(i, p)}</div>`).join("")}</div>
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
}

// ---------- as a paper ----------
// A paper's sections in the exam's order, each {k, title, items: [[item, its place in the set]]}: Section 1 (multiple
// choice) and Section 2, or Mathematics' Paper 1 (non-calculator) and Paper 2 (calculator)
function runSections() {
  const R = PR.run, keys = sectionKeys(), out = keys.map(k => ({ k, items: [] }));
  R.items.forEach((it, i) => out[Math.max(0, keys.indexOf(sectionOf(C.byId[it.id])))].items.push([it, i]));
  const own = out.filter(g => g.items.length);
  return own.map((g, i) => ({ ...g, title: calcCourse() ? `Paper ${keys.indexOf(g.k) + 1} · ${SECTION_NAMES[g.k].toLowerCase()}`
    : paperCourse() ? nameOfSection(g.k) : namedSections() ? sectionTitle(g.k, i + 1) : g.k === "mcq" ? "Section 1" : own.length > 1 ? "Section 2" : "" }));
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
  const s = bdPracticeSpace(C.q[id], label, piece);
  if (!s?.h || piece && bdNoRoom(s)) return null;
  const fixed = bdAlwaysSpace(s), sh = fixed ? bdAlwaysH(s) : 0;
  if (!fixed || s.h > sh) prAsked.push([id, frame, h, open]);
  return open ? s : fixed ? { ...s, h: sh } : null;
}
function prDrew(el, frame, id) {                           // (a block drawn: Star on its rule; a multiple-choice question's options
  const R = PR.run;                                        //  clicked where printed)
  $(".bd-src", el)?.insertAdjacentHTML("beforeend", prStar(id));
  if (C.byId[id].type === "mcq") optionsOn(el, frame, frame.objects, C.q[id].style, { pick: { act: "pr-pick", i: R.items.findIndex(it => it.id === id), chosen: R.chosen[id] } });
}
function renderPaper(main) {
  const R = PR.run;
  main.innerHTML = `<div class="pr-onepage"><h1 class="sr">Practice: ${esc(R.name)}</h1>
    <div class="pr-runbar"><span class="pr-pname"><b>${R.name === "Your set" ? "Practice paper" : esc(R.name)}</b><span class="dim">${plural(R.items.length, "question")} · ${plural(runMarks(), "mark")}${R.limit ? ` · ${minutes(R.limit)}` : ""}</span></span>
      ${R.limit ? `<div class="pr-timer" id="pr-timer" role="timer" aria-live="off">${timerHtml()}</div>` : ""}${sheetBtns()}${sheetsBtn()}${calcBtn()}${fullBtn()}<span class="grow"></span>
      ${btn("Share", "share", { kind: "ghost", attrs: 'data-act="pr-share" title="Share"' })}<button class="btn primary" data-act="pr-finish" title="Finish and mark">${icon("check")}<span class="lbl">Finish<span class="pr-finmore"> and mark</span></span></button></div>
    <div class="pr-work${workCls()}"><section class="pr-paper" aria-label="The paper"><div class="zm-view pr-pages" tabindex="0"><div class="zm-extent"></div><div class="bd-doc"><div class="bd-sheets"></div></div></div></section></div></div>`;
  const view = $(".pr-pages", main);
  frKeep(main, frNew(view, $(".bd-doc", view), $(".zm-extent", view), { key: `practice:${C.id}:${R.id}`, z0: () => PR.z, zmin: .3 * PRINT, zmax: ZMAX, drag: true, words: ".text, .maths" }));
  prLay();
  prPagesObs.observe(view);
  if (R.limit) prTick = setInterval(tick, 1000);
}
// The pages made, each question's blocks on a page in a sheet of their own, which ink.js draws on (each part's ink
// on its frame, data-key), drawn as the builder's are, those in view first (bdDrawLater)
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

// a tick-box question's mark in the answer grid: as ticked on screen, or Correct ticked by hand
function markedState(it) {
  const R = PR.run, e = C.byId[it.id], chosen = R.chosen[it.id];
  if (chosen) return `<span class="pr-auto" data-ok="${chosen === e.answer}">${icon(chosen === e.answer ? "check" : "x")}You ticked the ${chosen === e.answer ? "right" : "wrong"} box</span>`;
  return checkbox(`data-pr-ok="${R.items.indexOf(it)}" ${R.mcOk[it.id] ? "checked" : ""}`, "Correct", "", "pr-tick");
}

// ---------- the results ----------
// A set's results: the one just done, or a past one (`past`: its record), which has Try again and Delete in place of the
// way back to its questions
const scoreHtml = (got, of, open = 0) => `<span class="pr-score" ${got == null || open > 0 ? 'data-s="none"' : `data-g="${prGrade(got, of)}"`}>${got == null ? "Not marked" : `${markStr(got)} / ${of}`}</span>`;
function topicHtml(t, chips = "") {                        // a topic's marks: its bar, and Practise this topic where marks were lost
  return `<div class="pr-topic"><div class="pr-topic-head"><b>${esc(topicAlone(t.topic))}</b><span class="dim">${markStr(t.got)} / ${t.of}${t.of > t.got ? ` · lost ${markStr(t.of - t.got)}` : " · full marks"}</span>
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

// ---------- the windows beside the questions ----------
// The marking scheme ("ms"), its marking principles where it has both ("mp", opened and closed with it), the sheets open (PR.wins: their ids) and, docked, the calculator ("calc", in PR.wins too).
// Those sharing a section are its tabs, one in front:
// where the page is wide there are as many sections either side of the question as fit (winFold), else all share one, under the
// question or on a phone over it. Every window is an item of the one grid (.pr-work), its column its section's, and is
// kept while it is open, so that a new question or a new place loses neither its scroll nor its zoom
const winEls = new Map();                                  // the windows drawn, by id: one behind a tab only once it has been in front
const prWide = () => $(".app").offsetWidth >= 1024;
const schemeOpen = () => (marking() || state.arg === "do" && PR.run.mode === "one") && schemeShown();
const rulesOpen = () => schemeOpen() && ownRules(C.q[PR.run.items[PR.run.i].id] || {});
const winFront = g => PR.recent.find(id => g.includes(id)) ?? g[0];
// the answer's column, for the styles (mcq, or grid as it is marked)
const workCls = () => `${prSingle() ? C.byId[PR.run.items[PR.run.i].id].type === "mcq" ? marking() ? " grid" : " mcq" : "" : ""}`;
// Where each kind of window goes (winAt, kept in the browser): the sections in order, each its tabs in order, the
// closed in their places too, and the question ("q") a section among them, never shared. A kind is the scheme, a sheet
// of the course or a question's first, second… sheet, so that the next question's go where these were put
let winAt = store.get("windows", [["ms"]]);
const isQ = g => g[0] === "q";
if (!winAt.some(isQ)) winAt.unshift(["q"]);                // (kept without it: all to its right)
const winKind = id => isSide(id) ? `side:${ctxSupps().findIndex(s => s.id === id)}` : id;
const winOpen = () => new Map(["q", ...(schemeOpen() ? ["ms"] : []), ...(rulesOpen() ? ["mp"] : []), ...PR.wins.filter(id => id !== "calc" || calcDocked())].map(id => [winKind(id), id === "calc" && calcDrag?.on ? CALC_PLACE : id]));   // (kind: id)
const winIn = (secs, open) => secs.map(s => s.filter(k => open.has(k)).map(k => open.get(k))).filter(g => g.length);   // (the ids open, by section)
function winPlace(open) {                                  // (a sheet never open before: a tab with the sheets open; the principles, after the scheme)
  const sheets = seen => winAt.findLast(s => !isQ(s) && s.some(k => !["ms", "mp", "calc"].includes(k) && seen(k)));
  for (const k of open.keys()) if (!winAt.some(s => s.includes(k))) {
    if (k === "mp") { const s = winAt.find(x => x.includes("ms")); s.splice(s.indexOf("ms") + 1, 0, k); continue; }
    const s = k !== "calc" && (sheets(x => open.has(x)) || sheets(() => true));
    if (s) s.push(k); else winAt.push([k]);
  }
}
// The sections that fit: every window and the question at its least width or more, the last two sections joined until
// they are, on the left where the question is between them. A page's least is WIN_LEAST px per pt, the question's
// Q_LEAST px too; its most, the question's size. Worked out from the pages' printed widths (winPt), never from the room
// they have, so that joining two sections cannot make the room that parts them again
const WIN_LEAST = 0.7, Q_LEAST = 500;
const winPt = { q: 528, ms: 528, sides: 48 };              // (the question's and the scheme's as last drawn, pt; px beside a page in its section)
let winsDrawn = "";                                        // (the sections as last drawn)
const winSize = (g, z, most = PAGE.w) => Math.max(g.some(isCalc) ? calcWide(calcAlone(g)) : 0, pagesSize(g.filter(id => !isCalc(id)), z, most));
const pagesSize = (g, z, most) => g.length > 1 && g.includes("mp") ? pagesSize(g.filter(id => id !== "mp"), z, most) : !g.length ? 0 : Math.ceil(Math.max(...g.map(id => winPt[id] || Math.min(most, Math.max(0, ...(sheetOf(id)?.pages || []).map(sheetPt))) || winPt.q)) * z + winPt.sides);   // (a larger sheet, a map: as A4)
const winLeast = g => isQ(g) ? Math.max(Q_LEAST, winSize(g, WIN_LEAST)) : winSize(g, WIN_LEAST);
const winGap = () => parseFloat(getComputedStyle($(".pr-work")).getPropertyValue("--gap"));
function winRoom(n) {                                      // (for the question and n sections, their gaps taken off)
  const work = $(".pr-work"), ans = $(".pr-answer", work), gap = winGap();
  return work.clientWidth - (ans ? ans.offsetWidth + gap : 0) - n * gap;
}
function winFold(secs, open) {
  const out = secs.map(s => [...s]), wide = prWide();
  for (;;) {
    const on = [...out.keys()].filter(k => !isQ(out[k]) && out[k].some(x => open.has(x)));
    if (on.length < 2 || wide && sum(winIn(out, open), winLeast) <= winRoom(on.length)) return out;
    const [a, b] = on.slice(-2);
    out[a].push(...out.splice(b, 1)[0]);
  }
}
function winGroups() {                                     // (the question's among them, first where the page is narrow)
  const open = winOpen();
  winPlace(open);
  const gs = winIn(winFold(winAt, open), open);
  return prWide() ? gs : gs.sort((a, b) => isQ(b) - isQ(a));
}
const winIds = v => { const own = v === "sides" || v === "all" ? ctxSupps().map(s => s.id) : []; return v === "sides" ? own : v === "all" ? [...C.sheets.map(s => s.id), ...own] : [v]; };
const winsOn = v => winIds(v).some(id => PR.wins.includes(id));
const winToFront = id => { PR.recent = [id, ...PR.recent.filter(x => x !== id)]; };
function winsAdd(ids) {                                    // (a question's own in front of the course's)
  PR.wins = [...new Set([...PR.wins, ...ids])];
  winToFront(ids.find(isSide) ?? ids[0]);
}
function winsClose(ids) {
  const R = PR.run;
  if (ids.some(isSide)) R.suppClosed = true;
  PR.wins = PR.wins.filter(id => !ids.includes(id));
  if (ids.includes("ms")) return showScheme(false);
  renderWins();
}
function winsToggle(v) {
  if (winsOn(v)) return winsClose(winIds(v));
  if (state.mode === "phone" && v !== "calc") PR.wins = PR.wins.filter(id => id !== "calc");   // (it would cover them)
  winsAdd(winIds(v));
  if (marking()) PR.run.suppClosed = false;                // (the next question's open too)
  renderWins();
}
function showScheme(on) {                                  // (hidden, the marks are kept)
  const R = PR.run, it = R.items[R.i];
  if (on) { R.done[it.id] = true; delete R.hid[it.id]; noteScore(it); winToFront("ms"); } else R.hid[it.id] = true;
  keepingFocus($(".pr-qhead"), () => { $(".pr-qhead").innerHTML = qHeadHtml(); });
  $("#pr-progress").innerHTML = progressHtml();
  renderWins();
}
const SCHEME_WINS = { ms: "Marking scheme", mp: "Marking principles" };
function winEl(id) {                                       // a window, drawn unless it is as it was
  if (isCalc(id)) return calcEl(id);
  const s = SCHEME_WINS[id] ? null : sheetOf(id), was = winEls.get(id);
  const key = s ? `${sheetNote(s)}<div class="pr-scroll">${sheetPages(s, prSingle() ? prShown() : [])}</div>` : `${id}:${PR.run.id}:${PR.run.i}`;
  if (was?._key === key) return was;
  was?.remove();
  const el = html(`<section class="panel pr-win" aria-label="${s ? esc(s.title) : SCHEME_WINS[id]}">${s ? key : id === "ms" ? schemeHtml() : rulesHtml()}</section>`).firstChild;
  el._key = key;
  winEls.set(id, el);
  return el;
}
const winTab = (id, name, on) => `<span class="pr-wtab" role="presentation" data-v="${id}"><button role="tab" data-act="pr-tab" data-v="${id}" aria-selected="${on}">${icon("grip", "icon-grip")}<span>${esc(name)}</span></button>${id === "mp" ? "" : `<button class="pr-tabx" data-act="pr-close" data-v="${id}" aria-label="Close ${esc(name)}" title="Close">${icon("x")}</button>`}</span>`;
const winScrolled = el => { for (const v of $$(".zm-view", el)) if (v._at) [v.scrollLeft, v.scrollTop] = v._at; };   // (taken off the page, or as tall as its page for a moment, a frame forgets its scroll)
function renderWins({ still, dropped } = {}) {             // (still: nothing slides)
  const work = $(".pr-work");
  if (!work) return winEls.clear();
  winsSettle();
  if (work._open && !still && prWide() && !matchMedia("(prefers-reduced-motion: reduce)").matches) winsFrom ??= { parts: winsLook(work), dropped };
  const groups = winGroups(), qAt = groups.findIndex(isQ), open = groups.flat().filter(id => id !== "q"), supps = ctxSupps(), paper = PR.run && !prSingle();
  const name = (id, tab) => { const s = SCHEME_WINS[id] ? { title: SCHEME_WINS[id] } : isCalc(id) ? { title: "Calculator" } : supps.find(x => x.id === id) || sheetOf(id);
    return isSide(id) ? (paper && s.nums ? `Q${numRanges(s.nums)} ${suppShorter(s)}` : suppShort(s)) : tab ? s.title.replace(/ sheet$/, "") : barName(s); };
  const kept = prWide() ? [] : [...C.sheets, ...supps].map(s => s.id);   // (closed, a sheet keeps its scroll and zoom: a wide page's slide restyles it)
  const floats = PR.wins.includes("calc") && (calcDrag?.on || !calcDocked());
  for (const [id, el] of winEls) if (!open.includes(id) && !(id === "calc" && floats)) { el.remove(); if (!kept.includes(id)) winEls.delete(id); }
  const was = work._open || open;                          // (those a question comes with are there at once)
  winsDrawn = JSON.stringify(groups);
  winsWidths(groups);                                      // (first: a window in a column not there yet has no width, and loses its scroll)
  keepingFocus(work, () => {
    for (const h of $$(":scope > .pr-whead", work)) if (h.contains((winDrag ?? calcDrag)?.by)) h.className = "pr-held"; else h.remove();   // (what a finger went down on, taken off the page, can end its drag)
    let at = [...work.children].findLast(el => !el.matches(".pr-win"));   // (the question first, whatever is on its left: the arrows, a pinch and Draw take the page's first)
    for (const [k, g] of groups.entries()) {
      if (k === qAt) continue;
      const front = winFront(g), col = String(k < qAt ? k + 1 : k + 2), fades = !prWide() && !g.some(id => was.includes(id));   // (a new section; a tab joining one is there at once)
      const put = el => { el.classList.toggle("fades", fades); el.classList.toggle("left", k < qAt); el.style.setProperty("--col", col); if (at.nextElementSibling !== el) at.after(el); at = el; };
      if (!calcAlone(g)) put(html(`<div class="panel panel-head pr-whead"><div class="pr-tabs" role="tablist">${g.map(id => winTab(id, name(id, g.length > 1), id === front)).join("")}</div>${iconbtn("x", "Close", 'data-act="pr-closeall"')}</div>`).firstChild);
      for (const id of g) {
        const el = id === front || SCHEME_WINS[id] ? winEl(id) : winEls.get(id);
        if (!el) continue;
        put(el);
        el.classList.toggle("behind", id !== front);
        el.classList.toggle("alone", calcAlone(g));
      }
      if (g.includes("ms")) {                              // (Your marks under the principles too, in the scheme's section)
        const marks = $(".pr-marks-panel", work), home = winEls.get(front === "mp" ? "mp" : "ms");
        if (marks.parentElement !== home) home.append(marks);
      }
    }
  });
  if (floats) { const el = winEl("calc"); if (el.parentElement !== work) work.append(el); }   // (never moved while it is dragged: that ends a finger's drag)
  calcFit();
  work.classList.toggle("wins", open.length > 0);
  work.classList.toggle("drags", open.length > 0 && prWide());
  for (const b of $$('[data-act="pr-sheet"]')) b.setAttribute("aria-pressed", String(winsOn(b.dataset.v)));
  for (const b of $$('.pr-whead [aria-selected="true"]', work)) b.parentElement.scrollIntoView({ block: "nearest", inline: "nearest" });
  const ms = $(".pr-msdesk:not(.drawn)", work), q = ms && C.q[PR.run.items[+ms.dataset.i].id];
  if (q) { ms.classList.add("drawn"); paintDesk(ms, q); }  // (at once: its width sets the sections')
  drawDesks(work);
  if (winsDrawn === JSON.stringify(groups)) winsWidths(groups);   // (else drawn again for the scheme's width)
  for (const id of open) if (winEls.has(id)) winScrolled(winEls.get(id));
  work._open = open;
  if (winsFrom) winsSoon(work);
}
document.addEventListener("scroll", ev => { const v = ev.target; if (v.closest?.(".pr-win")) v._at = [v.scrollLeft, v.scrollTop]; else if (v.matches?.(".pr-tabs")) fadeEnds(v); }, { capture: true, passive: true });
addEventListener("resize", () => { if ($(".pr-work")) requestAnimationFrame(() => { winsFit(); }); }, { passive: true });
// The windows for the page's width and the pages as drawn: the sections again where others now fit, else their widths
function winsFit() {
  const work = $(".pr-work");
  if (!work) return;
  const q = $(".pr-spanel .sheet", work), view = $(".pr-pages", work), ms = $(".pr-msdesk .sheet", work), mp = $(".pr-mpdesk .sheet", work);
  if (view) Object.assign(winPt, { q: PAGE.w, sides: view.offsetWidth - roomOf(view) + 8 });   // (8: bdRestZ's)
  else if (q?._fit) Object.assign(winPt, { q: q._fit.w, sides: $(".pr-spanel", work).offsetWidth - sheetRoom(q) });
  if (ms?._fit) winPt.ms = ms._fit.w;
  if (mp?._fit) winPt.mp = mp._fit.w;
  const groups = winGroups();
  if (JSON.stringify(groups) === winsDrawn) winsWidths(groups); else renderWins({ still: true });
  calcFit();
}
// Where the page is wide, each section its least width and a share of the room left, up to its pages at the question's
// size: beside the scheme all grow together, beside sheets alone the question first. What is over is a map's, then the
// question's
function winWidths(groups) {                               // -> each section's, its gap in it
  const n = groups.length - 1, q = groups.findIndex(isQ), w = groups.map(winLeast), gap = winGap();
  let spare = winRoom(n) - sum(w, x => x);
  const grow = (gs, most) => {
    const more = groups.map((g, k) => gs.includes(g) ? Math.max(0, winSize(g, state.zoom * PRINT, most) - w[k]) : 0), t = Math.min(1, Math.max(0, spare) / (sum(more) || 1));
    more.forEach((m, k) => { w[k] += m * t; spare -= m * t; });
  };
  if (spare < 0) w[q === n ? n - 1 : n] += spare;
  if (!schemeOpen()) grow([groups[q]]);
  grow(groups);
  grow(groups, Infinity);
  return w.map(x => Math.floor(x) + gap);
}
function winsWidths(groups) {
  const root = document.documentElement.style;
  if (groups.length < 2 || !prWide()) { for (const p of ["--pr-left", "--pr-wins", "--pr-wins-w"]) root.removeProperty(p); return; }
  const w = winWidths(groups), q = groups.findIndex(isQ), right = w.slice(q + 1), cols = list => list.map(x => `${x}px`).join(" ");
  root.setProperty("--pr-left", cols(w.slice(0, q)));
  root.setProperty("--pr-wins", cols(right));
  root.setProperty("--pr-wins-w", `${sum(right)}px`);
  for (const t of $$(".pr-tabs")) { t.classList.toggle("over", t.scrollWidth > t.clientWidth); fadeEnds(t); }
}

// ---------- the windows' slide ----------
// Where the page is wide, a window opened slides in from the screen's edge on its side of the question, or from behind
// the one nearer that edge, one closed slides out, and the question and the others go with them from their old places
// and widths to their new. The new layout is made at once; only what is drawn moves
const WINS_MS = 120, WINS_FRAME = 34;                     // (ms: the slide, and the most of it in one frame)
const WIN_PAGE = ".sheet:not(.pr-qsheet), .sp-page, .bd-page";
let winsFrom = null, winsRuns = [], winsUndo = [];         // the places before a change not slid yet; the slide under way, what ends it
// the question, its answer and each section: {ids, els, l, w, boxes, page, ends}, its page and what keeps to its right edge
// (its buttons) from its own left
function winsLook(work) {
  const at = (el, by = 0) => { const b = el.getBoundingClientRect(); return { l: b.left - by, t: b.top, w: b.width, h: b.height }; };
  const part = (ids, els) => {
    const b = at(els.at(-1)), page = $(WIN_PAGE, els.at(-1));
    return { ids, els, l: b.l, w: b.w, row: $(".pr-tabs", els[0])?.scrollLeft, boxes: els.map(el => at(el)), page: page && at(page, b.l),
             ends: els.flatMap(el => $$(":scope > .pr-qhead > *, .ink-anchor", el)).map(el => [el, at(el, b.l).l]) };
  };
  const heads = $$(":scope > .pr-whead", work);
  return JSON.parse(winsDrawn).flatMap(ids => isQ(ids) ? $$(":scope > :is(.pr-spanel, .pr-paper, .pr-answer)", work).map(el => part([el.matches(".pr-answer") ? "answer" : "q"], [el]))
    : [part(ids, [...(calcAlone(ids) ? [] : [heads.shift()]), ids.map(id => winEls.get(id)).find(el => el?.matches(":not(.behind)"))])]);
}
function winsSettle() {
  const runs = winsRuns, undo = winsUndo;
  winsRuns = [];
  winsUndo = [];
  for (const a of runs) a.cancel();
  for (const f of undo) f();
}
function winsSoon(work) {                                  // (once the pages are fitted to the new widths, before they are painted)
  requestAnimationFrame(() => {
    const obs = new ResizeObserver(() => { obs.disconnect(); winsSlide(work); });
    if (winsFrom) obs.observe(work);
  });
}
function winsSlide(work) {
  const from = winsFrom;
  winsFrom = null;
  if (!from || !work.isConnected) return;
  winsSettle();
  const was = from.parts, now = winsLook(work), runs = winsRuns;
  const go = (el, a, b, zIndex = 1) => { const run = el.animate([{ ...a, zIndex }, { ...b, zIndex }], { duration: WINS_MS, easing: "cubic-bezier(.4,0,.2,1)" }); run.pause(); runs.push(run); };
  const like = (p, list) => list.find(x => x.ids.some(id => p.ids.includes(id)));
  const away = (p, list, others) => {                      // (where a section comes from or goes)
    const k = list.indexOf(p), left = k < list.findIndex(x => isQ(x.ids));
    const o = (left ? list.slice(0, k).reverse() : list.slice(k + 1)).map(x => like(x, others)).find(Boolean);
    return left ? (o ? o.l + o.w : -8) - p.w : o ? o.l : innerWidth + 8;
  };
  const x = px => ({ transform: `translateX(${px}px)` });
  for (const p of now) {
    const old = like({ ids: p.ids.filter(id => id !== from.dropped) }, was), held = was.find(o => o.ids.includes(from.dropped));
    if (p.ids.includes(from.dropped) && p.ids.every(id => held?.ids.includes(id))) continue;   // (its place was marked before it was let go)
    if (old) winsMorph(p, old, go, x);
    else for (const el of p.els) go(el, x(away(p, now, was) - p.l), x(0), 0);
  }
  for (const p of was) if (!like(p, now) && !p.els.some(el => el.matches(".floats"))) p.els.forEach((el, k) => {   // (closed: put back over its old place until it is gone)
    const b = p.boxes[k];
    el.inert = true;
    el.classList.remove("fades");
    el.style.cssText = `position: fixed; left: 0; top: 0; width: ${b.w}px; height: ${b.h}px; margin: 0; box-sizing: border-box;`;
    work.before(el);
    winsUndo.push(() => el.remove());
    const o = el.getBoundingClientRect();
    Object.assign(el.style, { left: `${b.l - o.left}px`, top: `${b.t - o.top}px` });
    winScrolled(el);
    go(el, x(0), x(away(p, was, now) - p.l));
  });
  if (!runs.length) return winsSettle();
  // One clock for all, set frame by frame: a browser left to run them moves the clips and the rest on two threads, and the
  // edges drift apart. A slow frame, such as the first of the new layout, holds the slide back and skips none of it
  let at = -2 * WINS_FRAME, t = performance.now();
  const frame = () => {
    if (winsRuns !== runs) return;
    const n = performance.now();
    at += Math.min(n - t, WINS_FRAME);
    t = n;
    if (at >= WINS_MS) return winsSettle();
    for (const a of runs) a.currentTime = Math.max(0, at);
    requestAnimationFrame(frame);
  };
  requestAnimationFrame(frame);
}
// A panel from its old place and width to its new: laid out at the wider of the two and its right edge moved by a clip, so
// that nothing in it is cut off or laid out again on the way
function winsMorph(p, old, go, x) {
  const narrows = old.w > p.w, most = Math.max(old.w, p.w), page = $(".zm-doc, .sp-doc, .bd-doc", p.els.at(-1));
  if (Math.abs(old.w - p.w) <= 1 && Math.abs(old.l - p.l) <= 1) return;
  const way = (el, a, b) => narrows ? go(el, a, b) : go(el, b, a);   // (from the layout it has, or to it)
  for (const el of p.els) {
    const round = getComputedStyle(el).borderRadius, edge = w => ({ clipPath: `inset(0px ${most - w}px 0px 0px round ${round})` });
    if (narrows) Object.assign(el.style, { width: `${old.w}px`, justifySelf: "start" });
    winsUndo.push(() => { el.style.width = el.style.justifySelf = ""; });
    go(el, { ...x(old.l - p.l), ...edge(old.w) }, { ...x(0), ...edge(p.w) });
  }
  const row = $(".pr-tabs", p.els[0]);
  if (p.row || row && old.row) {                           // (tabs with more than fit: at another width they scroll less)
    go(row, x(row.scrollLeft - old.row), x(row.scrollLeft - p.row));
    winsUndo.push(() => { row.scrollLeft = p.row; });
  }
  p.ends.forEach(([el, l], k) => {
    const by = l - (old.ends[old.ends.length - p.ends.length + k]?.[1] ?? l);
    if (Math.abs(by) > 1) way(el, x(0), x(narrows ? by : -by));
  });
  if (!page || !old.page?.w || !p.page?.w) return;
  const [a, b] = narrows ? [old.page, p.page] : [p.page, old.page], d = page.getBoundingClientRect(), o = $(WIN_PAGE, page).getBoundingClientRect();
  page.style.transformOrigin = `${o.left - d.left}px ${o.top - d.top}px`;
  winsUndo.push(() => { page.style.transformOrigin = ""; });
  way(page, { transform: "translate(0px, 0px) scale(1)" }, { transform: `translate(${b.l - a.l}px, ${b.t - a.t}px) scale(${b.w / a.w})` });
}

// ---------- dragging a window to another section ----------
// By its tab, where the page is wide. Its tab follows the pointer, and the windows are at once as they would be with it let
// go there, its section or its tab marked
let winDrag = null;
document.addEventListener("pointerdown", ev => {
  const by = ev.target.closest?.(".drags .pr-wtab");
  if (by && by.dataset.v !== "calc" && !(ev.button > 0) && !winDrag?.on) winDrag = { by, id: by.dataset.v, pid: ev.pointerId, x: ev.clientX, y: ev.clientY };
});
const winHead = id => $(`.pr-whead:has([data-v="${id}"])`);
function winPlaces() {                                     // (the sections as drawn; foot: of the strip across a section's top, its tabs or the question's head)
  const rect = el => el.getBoundingClientRect(), work = $(".pr-work"), { top } = rect(work), strip = top + winStrip();
  return JSON.parse(winsDrawn).map(g => {
    const els = isQ(g) ? $$(":scope > :is(.pr-spanel, .pr-paper, .pr-answer)", work) : [winHead(g[0]) ?? winEls.get(g[0])];
    return { q: isQ(g), left: rect(els[0]).left, right: rect(els.at(-1)).right, top, foot: calcAlone(g) ? top : strip, tabs: $$(".pr-wtab", els[0]).map(t => ({ id: t.dataset.v, mid: rect(t).left + rect(t).width / 2 })) };
  });
}
function winDragStart(d) {
  winsSettle();
  const open = winOpen();
  Object.assign(d, { on: true, open, places: winPlaces(), kind: winKind(d.id), secs: winFold(winAt, open), was: { at: winAt, recent: PR.recent, drawn: winsDrawn }, to: null });
  d.label = html(`<div class="pr-dragged">${$("button", d.by).innerHTML}</div>`).firstChild;
  d.mark = html('<div class="pr-drop" hidden></div>').firstChild;
  document.body.append(d.mark, d.label);
  d.w = d.label.offsetWidth;
  document.body.classList.add("pr-dragging");
  d.by.classList.add("held");
  $(".pr-work").setPointerCapture(d.pid);
}
// What a point was over as the drag began: {i, tab: the kind it would go before, or null for the end} or {i, side: 0
// before, 1 after}, i a section, the question's with its answer. Never what is there now, which moves as the pointer does:
// a place would come and go under it. The calculator can float anywhere else, so only the strip across a section's top
// takes it, its ends (CALC_END) for a section of its own
function winOver(d, x, y) {
  const work = $(".pr-work").getBoundingClientRect();
  if (y < work.top - 24 || y > work.bottom + 24) return null;
  const i = Math.max(0, d.places.findLastIndex(p => p.left <= x)), p = d.places[i], across = (x - p.left) / (p.right - p.left), calc = d.kind === "calc";
  if (calc && (y < p.top || y > p.foot)) return null;
  if (p.q) return { i, side: across < 1 / 2 ? 0 : 1 };
  if (calc && (x < p.left + CALC_END || x > p.right - CALC_END)) return { i, side: x < p.left + CALC_END ? 0 : 1 };
  if (y <= p.foot) { const tab = p.tabs.find(t => t.id !== d.id && x < t.mid); return { i, tab: tab ? winKind(tab.id) : null }; }
  return across < 1 / 3 ? { i, side: 0 } : across > 2 / 3 ? { i, side: 1 } : { i, tab: null, body: true };
}
// The sections with the window let go there, and whether it is then in one of its own: null where that changes nothing or
// does not fit
function winDropped(d, { i, side, tab, body }) {
  const ks = [...d.secs.keys()].filter(n => d.secs[n].some(x => d.open.has(x))), k = ks[i], secs = d.secs.map(s => s.filter(x => x !== d.kind));
  if (side != null) secs.splice(k + side, 0, [d.kind]);
  else if (body && d.secs[k].includes(d.kind)) return null;
  else secs[k].splice(tab ? secs[k].indexOf(tab) : secs[k].length, 0, d.kind);
  const to = secs.filter(s => s.length), gs = JSON.stringify(winIn(to, d.open));
  if (gs === d.was.drawn) return null;
  if (gs === JSON.stringify(winIn(winFold(to, d.open), d.open))) return { secs: to, own: side != null };
  // No room for another section: a tab, and beside the question one of those on that side, or its own section goes there whole
  if (side == null) return d.kind === "calc" ? { secs: to, own: false } : null;   // (joined with another as it is drawn)
  const by = isQ(d.secs[k]) ? i + (side ? 1 : -1) : i;
  if (d.places[by]) return winDropped(d, { i: by, tab: null, body: true });
  const all = d.secs.find(s => s.includes(d.kind)) ?? d.secs[ks[side ? i - 1 : i + 1]], rest = d.secs.filter(s => s !== all);
  rest.splice(rest.findIndex(isQ) + side, 0, all.includes(d.kind) ? all : [...all, d.kind]);
  return { secs: rest, own: true };
}
function winDragShow(d, to) {                              // (the windows as they would be, or as they were)
  d.to = to;
  winAt = to ? to.secs : d.was.at;
  PR.recent = d.was.recent;
  if (to) winToFront(d.id);
  renderWins({ dropped: d.id });
}
function winDragTo(d, x, y) {
  d.label.style.translate = `${clamp(x - d.w / 2, 8, innerWidth - d.w - 8)}px ${y + 16}px`;   // (under the pointer, off the mark among the tabs)
  const over = winOver(d, x, y), to = over && winDropped(d, over);
  if (JSON.stringify(to) === JSON.stringify(d.to)) return;
  winDragShow(d, to);
  const head = winHead(d.id), tab = $(`.pr-wtab[data-v="${d.id}"]`, head);
  tab.classList.toggle("held", !to);
  d.mark.hidden = !to;
  if (!to) return;
  winMark(d.mark, to.own ? head : tab, to.own ? winEls.get(d.id) : tab, !to.own);
}
function winMark(mark, from, to, tab) {                         // (an outline round a tab, or a section's head and window)
  const a = from.getBoundingClientRect(), b = to.getBoundingClientRect();
  mark.classList.toggle("tab", tab);
  Object.assign(mark.style, { left: `${a.left}px`, top: `${a.top}px`, width: `${a.width}px`, height: `${b.bottom - a.top}px` });
}
function winDragEnd(keep) {
  const d = winDrag;
  winDrag = null;
  if (!d?.on) return;
  d.label.remove();
  d.mark.remove();
  $(".pr-whead .held")?.classList.remove("held");
  d.by.closest(".pr-held")?.remove();
  document.body.classList.remove("pr-dragging");
  dragEnded();
  if (!d.to) return;
  if (keep) store.set("windows", winAt); else winDragShow(d, null);
}
document.addEventListener("pointermove", ev => {
  const d = winDrag;
  if (ev.pointerId !== d?.pid) return;
  if (!d.on) { if (Math.hypot(ev.clientX - d.x, ev.clientY - d.y) < 5) return; winDragStart(d); }
  winDragTo(d, ev.clientX, ev.clientY);
});
for (const type of ["pointerup", "pointercancel"]) document.addEventListener(type, ev => { if (ev.pointerId === winDrag?.pid) winDragEnd(type === "pointerup"); });
document.addEventListener("keydown", ev => { if (winDrag?.on) { ev.preventDefault(); ev.stopImmediatePropagation(); if (ev.key === "Escape") winDragEnd(false); } }, true);   // (nothing else is done by a key meanwhile)
// ---------- the calculator's window ----------
// Docked it is a window as the others are, with no tab while it is alone in its section; floating (always so where the page
// is narrow) the same element lies over the page, resized by its corners. Dragged by its handle or its tab, it comes loose
// and floats where it is let go; over the strip across a section's top, or pushed on past the screen's edge, it docks: the
// windows make room at once, round a place held for it (CALC_PLACE), as it is still being dragged. calcAt, kept in the
// browser: {float, x, y, w}, px, where it last floated (none yet: calcFirst). A phone's has one place, and is only dragged down, to close it
const CALC_LEAST = 280, CALC_MOST = 440, CALC_PUSH = 24, CALC_END = 40, CALC_SHUT = 80, CALC_PLACE = "calc-place";   // px: its widths, floating and docked; how far past the edge docks it; a strip's ends; how far down closes a phone's
const calcAt = store.get("calculator", { float: true });
let calcDrag = null;                                       // {by, pid, corner, x, y, at: its box as the drag began, on, box: its box now, kind, open, secs, places, to: as winDrag's, v: px/ms down and t: when, at its last move, was: what Esc brings back}
const isCalc = id => id === "calc" || id === CALC_PLACE;
const calcAlone = g => g.length === 1 && isCalc(g[0]);
const calcDocked = () => prWide() && (calcDrag?.on ? calcDrag.to != null : !calcAt.float);
const calcTall = w => w * CALC_H / CALC_W, calcBroad = h => h * CALC_W / CALC_H;
const rootPx = p => parseFloat(getComputedStyle(document.documentElement).getPropertyValue(p));
const winStrip = () => rootPx("--ctl-sm") + 14;            // px: a row of tabs' height, and the question's head's (practice.css)
function calcWide(alone) {                                 // its section's width, docked: what its height gives it
  const pad = rootPx("--pad");
  return Math.min(CALC_MOST, Math.floor(calcBroad($(".pr-work").clientHeight - pad - (alone ? pad : winStrip() + 4)))) + 2 * pad;
}
function calcEl(id) {
  if (!winEls.has(id)) winEls.set(id, html(`<section class="panel pr-win pr-calcwin" aria-label="Calculator">${id === "calc" ? calcHtml() : ""}</section>`).firstChild);
  return winEls.get(id);
}
function calcRoom() {                                      // where it can float: under the site's bar to the screen's foot; a phone's, the whole screen
  if (state.mode === "phone") return { left: 4, right: innerWidth - 4, top: 4, foot: innerHeight - 4 };
  return { left: 8, right: innerWidth - 8, top: $(".pr-runbar").getBoundingClientRect().top, foot: innerHeight - 8 };
}
function calcFirst(room) {                                 // (under the question's head and clear of the Draw button, if it can be)
  const q = $(".pr-work > :is(.pr-spanel, .pr-paper)"), b = q.getBoundingClientRect(), ink = $(".ink-anchor", q)?.getBoundingClientRect();
  const top = ($(":scope > .pr-qhead", q)?.getBoundingClientRect().bottom ?? b.top) + 8, right = b.right - 12, foot = room.foot;
  const w = clamp(calcBroad(foot - top), CALC_LEAST, matchMedia("(pointer: coarse)").matches ? 300 : 316), h = calcTall(w), over = ink ? ink.top - 8 : foot;
  return over - h >= top ? { x: right - w, y: over - h, w } : { x: (ink ? ink.left - 8 : right) - w, y: foot - h, w };
}
function calcBox() {
  if (calcDrag?.on) return calcDrag.box;
  const room = calcRoom(), tall = room.foot - room.top, most = Math.min(room.right - room.left, calcBroad(tall));
  if (state.mode === "phone") return { x: (innerWidth - most) / 2, y: room.foot - calcTall(most), w: most };   // (at the foot, in reach of a thumb)
  if (!calcAt.w) Object.assign(calcAt, calcFirst(room));   // (kept from then on: a sheet opened doesn't move it)
  const w = Math.min(calcAt.w, most);
  return { x: clamp(calcAt.x, room.left, room.right - w), y: clamp(calcAt.y, room.top, room.foot - calcTall(w)), w };
}
function calcFit() {                                       // (the element as it is now: docked, its place the grid's)
  const el = PR.wins.includes("calc") && winEls.get("calc");
  if (!el) return;
  const floats = calcDrag?.on || !calcDocked(), b = floats && calcBox();
  el.classList.toggle("floats", floats);
  el.classList.toggle("lands", !!calcDrag?.to);
  const grip = $(".calc-grip", el);
  grip.title = grip.ariaLabel = state.mode === "phone" ? "Close" : prWide() ? "Dock or float" : "Move";
  if (floats) el.classList.remove("behind", "fades");
  Object.assign(el.style, floats ? { left: `${b.x}px`, top: `${b.y}px`, width: `${b.w}px`, height: `${calcTall(b.w)}px` } : { left: "", top: "", width: "", height: "" });
  if (!calcDrag?.on) calcScroll();
}
document.addEventListener("pointerdown", ev => {
  const by = ev.target.closest?.('.calc-grip, .calc-corner, .drags .pr-wtab[data-v="calc"]');
  if (!by || ev.button > 0 || calcDrag || winDrag?.on) return;
  const b = by.closest(".calc, .pr-wtab").getBoundingClientRect();
  calcDrag = { by, pid: ev.pointerId, corner: by.dataset.corner, x: ev.clientX, y: ev.clientY, at: { x: b.left, y: b.top, w: b.width } };
});
function calcDragStart(d) {
  winsSettle();
  const docked = calcDocked(), tab = d.by.matches(".pr-wtab"), { at } = d;
  if (docked) {                                            // (it comes loose at the size it floats, held at the same place; by its tab, as if by its handle)
    const w = calcAt.w || calcFirst(calcRoom()).w;
    d.at = tab ? { x: d.x - w / 2, y: d.y - 16 * w / CALC_W, w } : { x: d.x - (d.x - at.x) * w / at.w, y: at.y, w };
  }
  Object.assign(d, { on: true, box: d.at, to: null, was: { at: winAt, recent: PR.recent }, mark: html('<div class="pr-drop" hidden></div>').firstChild });
  document.body.append(d.mark);
  if (!d.corner) document.body.classList.add("pr-dragging");
  (tab ? $(".pr-work") : d.by).setPointerCapture(d.pid);
  if (docked) renderWins();
  if (d.corner || !prWide()) return;
  const open = winOpen();                                  // (its places counted with it gone)
  Object.assign(d, { kind: "calc", places: winPlaces(), secs: winFold(winAt.map(g => g.filter(k => k !== "calc")).filter(g => g.length), open), open: new Map([...open, ["calc", CALC_PLACE]]) });
}
function calcDragTo(d, x, y) {
  const room = calcRoom(), dx = x - d.x, dy = y - d.y, { at } = d, h = calcTall(at.w);
  if (d.corner) {                                          // (the corner across from it stays)
    const top = d.corner[0] === "t", left = d.corner[1] === "l", across = left ? -dx : dx, down = calcBroad(top ? -dy : dy);
    const w = Math.min(Math.max(CALC_LEAST, at.w + (Math.abs(across) > Math.abs(down) ? across : down)), left ? at.x + at.w - room.left : room.right - at.x, calcBroad(top ? at.y + h - room.top : room.foot - at.y));
    d.box = { x: left ? at.x + at.w - w : at.x, y: top ? at.y + h - calcTall(w) : at.y, w };
    return calcFit();
  }
  if (state.mode === "phone") { d.box = { ...at, y: at.y + Math.max(0, dy) }; return calcFit(); }
  const most = room.right - at.w, left = at.x + dx;
  d.box = { x: clamp(left, room.left, most), y: clamp(at.y + dy, room.top, room.foot - h), w: at.w };
  if (!prWide()) return calcFit();
  const over = left > most + CALC_PUSH ? { i: d.places.length - 1, side: 1 } : left < room.left - CALC_PUSH ? { i: 0, side: 0 } : winOver(d, x, y);
  const to = over && winDropped(d, over);
  if (JSON.stringify(to) === JSON.stringify(d.to)) return calcFit();
  d.to = to;
  winAt = to ? to.secs : d.was.at;
  PR.recent = d.was.recent;
  if (to) winToFront(CALC_PLACE);
  renderWins();
  d.mark.hidden = !to;
  if (!to) return;
  const head = winHead(CALC_PLACE), el = winEls.get(CALC_PLACE), tab = head && $(`.pr-wtab[data-v="${CALC_PLACE}"]`, head);
  winMark(d.mark, tab ?? el, tab ?? el, !!tab);
}
function calcDropped(d, shut) {                             // a phone's, let go: down off the screen and closed, or back
  const el = winEls.get("calc"), y = d.box.y - d.at.y;
  calcFit();
  if (!el) return;
  if (!shut) return y && frEase(el, `translateY(${y}px)`);
  const close = () => { if (el.isConnected) winsClose(["calc"]); };
  if (matchMedia("(prefers-reduced-motion: reduce)").matches) return close();
  el.animate([{ transform: `translateY(${y}px)` }, { transform: `translateY(${innerHeight - d.at.y}px)` }], { duration: 150, easing: "ease-in", fill: "forwards" }).onfinish = close;
}
function calcDragEnd(keep, t) {
  const d = calcDrag;
  calcDrag = null;
  if (!d?.on) return;
  d.mark.remove();
  $(".pr-held")?.remove();
  document.body.classList.remove("pr-dragging");
  dragEnded();
  if (state.mode === "phone") {
    const v = t - d.t < 80 ? d.v : 0, y = d.box.y - d.at.y;   // (held still before it was let go: no flick)
    return calcDropped(d, keep && y > 0 && (v > .5 || y > CALC_SHUT && v > -.5));
  }
  PR.recent = d.was.recent;
  if (!keep) winAt = d.was.at;
  else if (d.to) { calcAt.float = false; winToFront("calc"); store.set("windows", winAt); }
  else Object.assign(calcAt, d.box, prWide() ? { float: true } : {});
  store.set("calculator", calcAt);
  renderWins({ still: true });
}
document.addEventListener("pointermove", ev => {
  const d = calcDrag;
  if (ev.pointerId !== d?.pid) return;
  if (!d.on) { if (Math.hypot(ev.clientX - d.x, ev.clientY - d.y) < 5) return; calcDragStart(d); }
  Object.assign(d, { v: (ev.clientY - (d.py ?? d.y)) / Math.max(1, ev.timeStamp - (d.t ?? 0)), py: ev.clientY, t: ev.timeStamp });
  calcDragTo(d, ev.clientX, ev.clientY);
});
for (const type of ["pointerup", "pointercancel"]) document.addEventListener(type, ev => { if (ev.pointerId === calcDrag?.pid) calcDragEnd(type === "pointerup", ev.timeStamp); });
document.addEventListener("keydown", ev => { if (calcDrag?.on) { ev.preventDefault(); ev.stopImmediatePropagation(); if (ev.key === "Escape") calcDragEnd(false); } }, true);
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
    case "pr-size": PR.size = d.v; return redraw();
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
    case "pr-unsrc": prUnsource(); return redraw();
    case "pr-start": { const list = prChosen(); PR.seed++; return startRun(list, { match: prMatch(), name: PR.src ? PR.src.name : "Your set" }); }
    case "pr-share-setup": return share(prChosen().map(e => e.id), prMatch(), PR.mode);
    case "pr-share": return share(R.items.map(it => it.id), R.match, R.mode);
    case "pr-go": if (ev.target.closest(".pr-gridrow .check")) return;   // (a tick-box question's Correct, in the row: ticked, not gone to)
      R.seen.add(R.i); R.i = Math.max(0, Math.min(R.items.length - 1, +d.i)); return render();
    case "pr-choose": {
      const it = R.items[d.i ? +d.i : R.i];                // (an option printed, or the answer grid's row)
      if (R.chosen[it.id]) return;
      const held = document.activeElement?.closest(".q-opt, .answer-opt");   // (the keyboard's: its button goes with the drawing)
      R.chosen[it.id] = d.v; R.done[it.id] = true;
      noteScore(it);                                       // (at its marks: old Higher Mathematics' are 2)
      if (marking()) { R.i = +d.i; return render(); }   // (the grid's row and its question shown)
      answered();
      const desk = $('.pr-one .pr-desk[data-draw="q"]');   // (the question again, its answer boxed)
      if (desk) { desk.classList.remove("drawn"); drawDesk(desk); }
      if (held) $(".pr-one .pr-scroll")?.focus({ preventScroll: true });
      return;
    }
    case "pr-scheme": return showScheme(!schemeShown());
    case "pr-star": toggleStar(d.id); for (const b of $$(`[data-act="pr-star"][data-id="${d.id}"]`)) b.outerHTML = prStar(d.id); return;
    case "pr-pmark": return setPartMark(+d.i, d.part, +d.v);
    case "pr-mfold": {                                     // (the marks: their one line, or the bars)
      PR.marksOpen = !marksOpen();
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
        R.used = elapsed(); R.finished = true; R.i = 0; R.suppClosed = true; PR.wins = [];
        for (const it of R.items) noteScore(it);
        go("practice", "mark");
      }]]);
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
    case "pr-new": if (PR.src) prUnsource(); return go("practice");
    case "pr-similar":                                     // (the setup's own filters: the topics marks were lost on, not tried; as many as asked for)
      Object.assign(PR, { src: null, similar: state.arg || "setup", sel: { topic: new Set(d.topics.split(" ")), practice: new Set(["new"]) }, units: new Set(), size: prSizes().usual, order: "shuffle", mcFirst: false, seed: newSeed() });
      return go("practice");
    case "pr-sheet": return winsToggle(d.v);
    case "pr-tab": winToFront(d.v); return renderWins();
    case "pr-close": {
      const rest = winGroups().find(g => g.includes(d.v)).filter(id => id !== d.v);
      winsClose([d.v]);
      return rest.length && $(`.pr-wtab[data-v="${winFront(rest)}"] > button`)?.focus({ preventScroll: true });
    }
    case "pr-calcclose": return winsClose(["calc"]);
    case "pr-calcgrip":
      if (state.mode === "phone") return winsClose(["calc"]);
      if (!prWide()) return;
      calcAt.float = !calcAt.float;
      store.set("calculator", calcAt);
      winToFront("calc");
      return renderWins();
    case "pr-closeall": return winsClose(winGroups().flat());
  }
});
document.addEventListener("change", ev => {
  if (state.page !== "practice") return;
  const t = ev.target, R = PR.run;
  if (t.dataset.prCustom) { PR.custom[PR.customBy][t.dataset.prCustom] = Math.max(0, Math.round(+t.value || 0)); return afterPress(redraw); }
  if ("prMcfirst" in t.dataset) { PR.mcFirst = t.checked; return redraw(); }
  if (t.dataset.prOk) { const it = R.items[+t.dataset.prOk]; R.mcOk[it.id] = t.checked; for (const x of R.items) if (C.byId[x.id].type === "mcq") noteScore(x); return answered(); }
});
document.addEventListener("keydown", ev => {
  if (state.page !== "practice" || ev.target.closest?.("input, select, textarea") || ev.ctrlKey || ev.metaKey || ev.altKey) return;
  const R = PR.run;
  if (ev.key === "Escape") { if (PR.wins.length) winsClose(PR.wins); return; }
  const doing = state.arg === "do" && R && !R.finished, mark = marking() && R?.mode === "paper", one = doing && R.mode === "one" || mark;
  if (one && (ev.key === "ArrowLeft" || ev.key === "ArrowRight")) {
    const b = $(`.pr-onebar [data-dir="${ev.key === "ArrowRight" ? 1 : -1}"]`);
    if (b && !b.disabled) { ev.preventDefault(); b.click(); }
    return;
  }
  if (!(doing || mark) || ev.key.length !== 1 || !keysOn(ev)) return;
  const k = ev.key.toUpperCase(), e = one ? C.byId[R.items[R.i].id] : null, keys = optionKeys();
  const press = sel => { const b = $(sel); if (b) { ev.preventDefault(); b.click(); } };
  if (e?.type === "mcq" && (keys.includes(k) || keys[+k - 1])) return press(`[data-act="pr-choose"][data-v="${keys.includes(k) ? k : keys[+k - 1]}"]${mark ? `[data-i="${R.i}"]` : ""}`);
  if (e?.type === "written" && k === "M") return press('[data-act="pr-scheme"]');
  if (e && k === "F") return press('[data-act="pr-full"]');
  if (e && k === "S") return press('[data-act="pr-star"]');
  const id = winIds("all")[+k - 1];                        // (a number: its sheet, in their order; in front already, closed)
  if (!mark && e?.type !== "mcq" && /\d/.test(k) && id) {
    ev.preventDefault();
    if (winGroups().some(g => winFront(g) === id)) return winsClose([id]);
    winsAdd([id]);
    renderWins();
  }
});
for (const type of ["click", "keydown", "change"]) document.addEventListener(type, () => { if (state.page === "practice") prKeep(); });   // (after the page's own)
addEventListener("pagehide", () => { if (state.page === "practice") prKeep(); });
document.addEventListener("visibilitychange", () => { if (document.hidden && state.page === "practice") prKeep(); });
onRoute(to => { if (to.page !== "practice") { PR.wins = []; PR.more = false; winEls.clear(); renderMore(); } });   // (leaving Practice: its windows close)
