// The course list: every course with a review list and where its conversion stands, so the next one to look at can be
// seen at a glance. A course is a link: opening one never reads its outlines.
import { $, esc, json, report } from "./util.js";

const LEVELS = { "n5-": "National 5", "higher-": "Higher", "ah-": "Advanced Higher" };
const NEW = new Set([
  "n5-cantonese", "n5-drama", "n5-english", "n5-esol", "n5-french", "n5-gaelic-learners", "n5-german",
  "n5-italian", "n5-latin", "n5-mandarin-simplified", "n5-mandarin-traditional", "n5-spanish", "n5-urdu",
  "higher-cantonese", "higher-classical-studies", "higher-drama", "higher-english", "higher-esol",
  "higher-french", "higher-gaelic-learners", "higher-german", "higher-history", "higher-italian",
  "higher-latin", "higher-mandarin-simplified", "higher-mandarin-traditional", "higher-media",
  "higher-modern-studies", "higher-philosophy", "higher-politics", "higher-rmps", "higher-sociology",
  "higher-spanish", "higher-urdu",
  "ah-business-management", "ah-cantonese", "ah-classical-studies", "ah-english", "ah-french",
  "ah-gaelic-learners", "ah-german", "ah-history", "ah-italian", "ah-latin", "ah-mandarin-simplified",
  "ah-mandarin-traditional", "ah-modern-studies", "ah-rmps", "ah-spanish",
]);
const count = n => (n ? n.toLocaleString() : `<span class="zero">0</span>`);

/** how far a course's sides have got: done, wrong, changed since their verdict, still open */
export function meter(t) {
  const part = (cls, n) => (n ? `<i class="${cls}" style="flex-grow:${n}"></i>` : "");
  const done = t.ok + t.cleared;
  return `<span class="meter" title="${done} OK or cleared · ${t.wrong} wrong · ${t.changed} changed · ${t.open} not yet judged, of ${t.sides} sides">
    ${part("m-done", done)}${part("m-wrong", t.wrong)}${part("m-changed", t.changed)}${part("m-open", t.open)}</span>`;
}

function rows(list, current) {
  return list.map(c => `<tr${c.id === current ? ` class="here"` : ""}><td><a${NEW.has(c.id) ? ` class="new"` : ""} href="?course=${esc(c.id)}">${esc(c.name)}</a></td><td>${meter(c)}</td>
    <td>${count(c.open + c.changed)}</td><td${c.malformed ? ` class="bad"` : ""}>${count(c.malformed)}</td><td>${count(c.changed)}</td><td>${count(c.wrong)}</td></tr>`).join("");
}

export async function showCourses(current) {
  const dialog = $("courses");
  let list;
  try { list = await json("/api/courses"); } catch (e) { report(e.message); return; }
  const levels = Object.entries(LEVELS).map(([prefix, name]) => [name, list.filter(c => c.id.startsWith(prefix))]);
  const other = list.filter(c => !Object.keys(LEVELS).some(p => c.id.startsWith(p)));
  dialog.innerHTML = `<div class="dialog-head"><h2>Courses</h2><form method="dialog"><button class="btn">Close</button></form></div>
    <table class="courses"><thead><tr><th>Course</th><th>Paper and scheme sides</th><th>To look at</th><th>Malformed</th><th>Changed</th><th>Wrong</th></tr></thead>
    ${[...levels, ["Other", other]].filter(([, l]) => l.length).map(([name, l]) => `<tbody><tr><th colspan="6">${name}</th></tr>${rows(l, current)}</tbody>`).join("")}</table>`;
  if (!dialog.open) dialog.showModal();
}
