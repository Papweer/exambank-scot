// The review page (docs/converter/6_checks.md, "The review page"): loads a course, keeps the filters, the list and the
// entry on show, and takes verdicts and keys. The address keeps the course (?course=), and the question and side
// (#<id>:<side>) or the tab (#glyphs, #outlines, #pages): a tab is never carried to another course, so opening one reads no
// outlines. A verdict counts at once and goes to the server behind it (util.js).
import { meter, showCourses } from "./courses.js";
import { glyphKey, showGlyphs } from "./glyphs.js";
import { showOutlines } from "./outlines.js";
import { showPages } from "./pages.js";
import { nextMark, paintVerdict, preload, ready, setZoom, showQuestion, stepZoom, toggleDiff, toggleMarks } from "./question.js";
import { CHANGED, CHECKS, DOUBTS, SIDES, STATES, STATUSES, course, entries, groupOf, key, malformed, natural, noteOf, numberOf, sidesOf, stateOf, tally, verdictOf } from "./queue.js";
import { $, esc, json, pref, report, save } from "./util.js";

const FIND_WAIT = 150;                                   // ms after the last key before a search is applied
const remembered = (() => { try { return JSON.parse(pref("review-filters")) ?? {}; } catch { return {}; } })();
const filters = { status: "look", checks: "", side: "", doubt: "", series: "", reset: false, q: "", ...remembered };
const kept = new Set();                                  // (sides judged or opened since the filters last changed: listed still)
const none = new Set();
let shown = [], cur = 0, side = "paper", tab = "questions", finding = 0;

const onShow = () => shown[cur];
const hasChanged = it => Object.values(it.todo).some(t => t.verdict === "changed");

function paintProgress() {
  const t = tally(), left = t.open + t.changed;
  $("progress").innerHTML = `${meter(t)}<span><b>${left.toLocaleString()}</b> to look at</span>
    ${t.malformed ? `<span class="bad"><b>${t.malformed}</b> malformed</span>` : ""}
    ${t.changed ? `<span class="warn"><b>${t.changed}</b> changed</span>` : ""}
    ${t.wrong ? `<span><b>${t.wrong}</b> wrong</span>` : ""}`;
}

function options(names, selected, n) {
  return Object.entries(names).map(([v, name]) => `<option value="${v}"${v === selected ? " selected" : ""}>${esc(name)}${n ? ` (${n(v).toLocaleString()})` : ""}</option>`).join("");
}

function paintFilters() {
  $("status").innerHTML = options(STATUSES, filters.status, v => entries({ ...filters, status: v }, none).length);
  $("checks").innerHTML = options(CHECKS, filters.checks, v => entries({ ...filters, checks: v }, none).length);
  $("doubt").innerHTML = options(DOUBTS, filters.doubt, v => entries({ ...filters, doubt: v }, none).length);
  $("doubt-row").hidden = filters.side !== "labels";
  for (const b of $("side-filter").children) b.setAttribute("aria-pressed", b.dataset.side === filters.side);
}

function row({ it, s }, k, group) {
  const dots = (s ? [s] : sidesOf(it).filter(x => x !== "labels" || verdictOf(it, x))).map(x => `<i class="dot ${stateOf(it, x)}" title="${SIDES[x]}: ${esc(STATES[stateOf(it, x)])}"></i>`);
  const broken = (s ? [s] : Object.keys(it.todo)).some(x => malformed(it, x));
  const name = group === CHANGED ? `${groupOf(it)} ${numberOf(it)}` : numberOf(it);
  return `<button data-k="${k}"${k === cur ? ` class="sel"` : ""}><span>${esc(name)}</span>${broken ? `<b class="flag" title="Malformed">!</b>` : ""}${s ? `<small>${SIDES[s]}</small>` : ""}${dots.join("")}</button>`;
}

function paintList() {
  const html = [];
  let last = null;
  shown.forEach((e, k) => {
    const group = hasChanged(e.it) ? CHANGED : groupOf(e.it);
    if (group !== last) html.push(`<h3>${esc(group === CHANGED ? "Changed since your verdict" : group)}</h3>`);
    html.push(row(e, k, group));
    last = group;
  });
  const list = $("list");
  list.innerHTML = html.join("");
  list.querySelector(".sel")?.scrollIntoView({ block: "nearest" });
  $("shown").textContent = `${shown.length.toLocaleString()} ${shown[0]?.s ? "sides" : "questions"}`;
}

function paintEmpty() {
  const filtered = filters.status === "look" && !filters.checks && !filters.series && !filters.reset && !filters.q;
  $("empty").innerHTML = `<p>${filtered ? "Nothing left to look at here." : "Nothing matches these filters."}</p><button class="btn" id="all">Show every question</button>`;
  $("all").onclick = () => {
    $("find").value = "";
    setFilters({ status: "", checks: "", side: "", doubt: "", series: "", reset: false, q: "" });
  };
}

/** the list again under the filters, staying on question id if it is still there */
function refilter(id = onShow()?.it.id) {
  shown = entries(filters, kept);
  cur = shown.findIndex(e => e.it.id === id && (!e.s || e.s === side));
  if (cur < 0) cur = Math.max(0, shown.findIndex(e => e.it.id === id));
  if (onShow()?.s) side = onShow().s;
  paintFilters();
  paintList();
}

function open(stay = false) {
  const e = onShow();
  $("empty").hidden = !!e;
  for (const id of ["bar", "heads", "panes"]) $(id).hidden = !e;
  if (!e) { paintEmpty(); return; }
  if (!sidesOf(e.it).includes(side)) side = "paper";     // (a multiple-choice question has no scheme side)
  history.replaceState(null, "", `#${key(e.it, side)}`);
  showQuestion(e.it, side, stay).then(() => {
    const next = shown[cur + 1];
    if (next && onShow() === e) preload(next.it, next.s ?? side);
  });
}

function setFilters(changes) {
  Object.assign(filters, changes);
  pref("review-filters", JSON.stringify({ status: filters.status, checks: filters.checks, side: filters.side }));
  kept.clear();
  refilter();
  open();
}

function goTo(k) {
  if (k < 0 || k >= shown.length) return;
  cur = k;
  if (shown[k].s) side = shown[k].s;
  paintList();
  open();
}

function toSide(s) {
  const e = onShow();
  if (!e || !sidesOf(e.it).includes(s)) return;
  side = s;
  kept.add(key(e.it, s));
  refilter(e.it.id);
  open();
}

/** a verdict on the side on show, counted at once; "" takes it back */
function judge(status, note = $("note").value.trim()) {
  const e = onShow();
  if (!e) return;
  const k = key(e.it, side), t = e.it.todo[side];
  if (status) course.verdicts[k] = { status, note };
  else { delete course.verdicts[k]; note = $("note").value = ""; }
  if (t?.verdict === "changed") { t.verdict = "holds"; t.why = t.why.filter(w => w !== CHANGED); }   // (it judges what shows now)
  kept.add(k);
  save(`/api/review/${course.id}`, { key: k, status, note, ...(t?.digest ? { digest: t.digest } : {}), ...(t?.kinds ? { kinds: t.kinds } : {}) });   // (what it drew)
  paintVerdict(e.it, side);
  paintProgress();
  paintFilters();
  paintList();
}

/** a note left, kept: on the verdict there is, else as Wrong (a note says what is wrong) */
function keepNote() {
  const e = onShow(), note = $("note").value.trim();
  if (e && note !== noteOf(e.it, side)) judge(verdictOf(e.it, side)?.status || "wrong", note);
}

function toggleFilter(name, value) {
  setFilters({ [name]: filters[name] === value ? "" : value });
}

const KEYS = {
  j: () => goTo(cur + 1), ArrowDown: () => goTo(cur + 1), k: () => goTo(cur - 1), ArrowUp: () => goTo(cur - 1),
  p: () => toSide("paper"), s: () => toSide("ms"), l: () => toSide("labels"),
  o: () => { judge("ok"); goTo(cur + 1); },
  w: () => { judge("wrong"); $("note").focus(); },
  u: () => judge(""),
  n: () => toggleFilter("status", "look"), f: () => toggleFilter("checks", "fail"),
  m: toggleMarks, d: () => { toggleDiff(); open(true); }, x: nextMark,
  "+": () => stepZoom(1), "=": () => stepZoom(1), "-": () => stepZoom(-1),
  "/": () => $("find").focus(),
};

document.addEventListener("keydown", e => {
  const t = e.target, typing = (t.tagName === "INPUT" && t.type !== "checkbox") || t.tagName === "TEXTAREA" || t.tagName === "SELECT";
  if (e.key === "Escape" && typing) { t.blur(); return; }
  if (typing || e.ctrlKey || e.metaKey || e.altKey || document.querySelector("dialog[open]")) return;
  if (e.key === "?") $("keys").showModal();
  else if (e.key === "c") showCourses(course.id);
  else if (e.key === "g") toTab(tab === "glyphs" ? "questions" : "glyphs");
  else if (tab === "glyphs") glyphKey(e);
  else if (tab === "questions" && KEYS[e.key]) { KEYS[e.key](); e.preventDefault(); }
});

function toTab(t) {
  tab = t;
  for (const id of ["questions", "glyphs", "outlines", "pages"]) $(id).hidden = id !== t;
  for (const b of document.querySelectorAll("[data-tab]")) b.setAttribute("aria-pressed", b.dataset.tab === t);
  history.replaceState(null, "", t === "questions" ? (onShow() ? `#${key(onShow().it, side)}` : "#") : `#${t}`);
  if (t === "glyphs") showGlyphs($("glyphs"));
  if (t === "outlines") showOutlines($("outlines"), course.id);
  if (t === "pages") showPages($("pages"), course.id, onShow()?.it.id, side);
}

function wire() {
  $("course").onclick = () => showCourses(course.id);
  $("help").onclick = () => $("keys").showModal();
  for (const b of document.querySelectorAll("[data-tab]")) b.onclick = () => toTab(b.dataset.tab);
  $("list").onclick = e => { const b = e.target.closest("[data-k]"); if (b) goTo(+b.dataset.k); };
  $("sides").onclick = e => { const b = e.target.closest("[data-side]"); if (b) toSide(b.dataset.side); };
  $("side-filter").onclick = e => {
    const b = e.target.closest("[data-side]");
    if (b) setFilters({ side: b.dataset.side, doubt: "" });
  };
  for (const id of ["status", "checks", "doubt", "series"]) $(id).onchange = e => { e.target.blur(); setFilters({ [id]: e.target.value }); };   // (blurred: the keys work again)
  $("reset").onchange = e => setFilters({ reset: e.target.checked });
  $("find").oninput = e => {
    clearTimeout(finding);
    finding = setTimeout(() => setFilters({ q: e.target.value }), FIND_WAIT);
  };
  const status = () => verdictOf(onShow().it, side)?.status;      // (as it stands: a verdict given since toggles from there)
  $("ok").onclick = () => judge(status() === "ok" ? "" : "ok");
  $("wrong").onclick = () => judge(status() === "wrong" ? "" : "wrong");
  const note = $("note");
  note.onblur = keepNote;
  note.onkeydown = e => {
    if (e.key === "Enter") { note.blur(); if (!verdictOf(onShow().it, side)) judge("wrong"); goTo(cur + 1); }
    else if (e.key === "Escape") note.value = noteOf(onShow().it, side);
  };
  $("zoom").onclick = () => setZoom("fit");
  $("zoom-in").onclick = () => stepZoom(1);
  $("zoom-out").onclick = () => stepZoom(-1);
  $("marks").onclick = toggleMarks;
  $("diff").onclick = () => { toggleDiff(); open(true); };
}

async function load(id) {
  const wantedTab = ["glyphs", "outlines", "pages"].find(t => location.hash === `#${t}`) ?? "questions";
  const [wantedId, wantedSide] = location.hash.slice(1).split(":");
  const nameOf = s => s.replace(/-/g, " ");
  $("course").textContent = nameOf(id);
  course.id = id;
  const [review, about, profile, index, tax, runs, reports] = await Promise.all([
    json(`/api/questions/${id}`, null), json(`/courses/${id}/course.json`, {}),
    json(`/site/data/${id}/profile.json`, {}), json(`/site/data/${id}/index.json`, []), json(`/site/data/${id}/taxonomy.json`, {}),
    json(`/courses/${id}/classification/runs.json`, {}), json(`/courses/${id}/course_reports.json`, {}), ready]);
  if (!review) {
    report(`${id} has no review list yet: node pipeline/run/cli.ts convert --course ${id}`);
    showCourses(id);
    return;
  }
  const papers = [...new Set(index.map(e => e.id.replace(/_p\d+_q\d+$/, "")))];
  const labelled = await Promise.all(papers.map(async k => [k, await json(`/courses/${id}/classification/${k}_paper.json`, [])]));
  const notes = Object.fromEntries(labelled.flatMap(([k, qs]) => qs.map(q => [`${k}_p${q.part}_q${q.q}`, q.course_note])));
  const first = it => (hasChanged(it) ? 0 : 1);          // (sides changed since their verdict first)
  course.items = review.items.sort((a, b) => first(a) - first(b) || (natural(a.id) < natural(b.id) ? -1 : 1));
  Object.assign(course, { verdicts: review.verdicts, tax, reports, notes, answers: runs.parts ?? {}, series: profile.series ?? [], index: Object.fromEntries(index.map(e => [e.id, e])) });
  pref("review-course", id);
  $("course").textContent = about.name ?? nameOf(id);
  document.title = `Review: ${$("course").textContent}`;
  $("series").innerHTML = options({ "": "All", ...Object.fromEntries(course.series.map(s => [s.id, s.name])) }, "");
  $("series-row").hidden = course.series.length < 2;
  if (SIDES[wantedSide]) {                               // (the side the address names is on show, whatever the filters say)
    side = wantedSide;
    kept.add(`${wantedId}:${side}`);
  }
  refilter(wantedId);
  paintProgress();
  open();
  toTab(wantedTab);
}

wire();
const chosen = new URLSearchParams(location.search).get("course") || pref("review-course");
if (chosen) load(chosen).catch(e => report(e.message));
else showCourses("");
