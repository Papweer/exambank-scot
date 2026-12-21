// A question's labels as the site has them (site/data/<course>/index.json, after tools/classify.py merge and
// export-site): its unit and whether it is on the course, and for each marked part its topic and skills, kind,
// relationships, routine or not and challenging or not, with the model's reasons and doubts
// (classification/runs.json) and the course reports' results (course_reports.json). A wrong label is fixed in the paper's
// classification file (docs/courses/classification.md).
import { course, marked, reportHard } from "./queue.js";
import { esc } from "./util.js";

const IN_SPEC = { yes: "yes", partial: "partly", no: "no" };
const none = `<span class="unsure">none</span>`;
const printed = label => (label === "q" ? "Whole question" : label.split(".").map(p => `(${p})`).join(""));
const field = (name, html) => `<div><span class="field">${name}</span>${html}</div>`;
const doubt = sure => (sure === false ? ` <span class="unsure">unsure</span>` : "");
const topic = t => (t ? `${esc(course.tax.topics?.[t] || t)} <span class="note">${esc(t)}</span>` : none);
const runs = list => list.map(r => (r.sup ? `<sup>${esc(r.s)}</sup>` : r.sub ? `<sub>${esc(r.s)}</sub>` : esc(r.s))).join("");

function relationship(code) {
  const r = course.tax.relationships?.[code];
  return `<span class="rel" title="${esc(code)}">${r?.svg || esc(r?.text || code)}</span>`;
}

function partHtml(it, p) {
  const a = course.answers[`${it.id}:${p.label}`] ?? {}, rs = course.reports[`${it.id}:${p.label}`];
  const said = rs ? ` <span class="note">reports: ${rs.map(r => `${r.year} ${esc(r.band)}`).join(", ")}${reportHard(rs) ? " (under half)" : ""}</span>` : "";
  const uses = p.depends_on?.length ? `${p.depends_on.map(printed).join(", ")}${p.given?.length ? ` · given: ${runs(p.given)}` : ""}` : "";
  const routine = p.routine ? `<span class="tag rou">Routine</span>` : `<span class="tag non">Non-routine</span>`;
  const challenging = p.challenging ? `<span class="tag hard">Challenging</span>` : `<span class="tag easy">Not challenging</span>`;
  return `<div class="part"><span class="lab">${printed(p.label)}<br><span class="note">${p.marks} mark${p.marks === 1 ? "" : "s"}</span></span>
    ${field("Topic", topic(p.topic))}
    ${p.secondary_topics?.length ? field("Secondary topics", p.secondary_topics.map(topic).join("; ")) : ""}
    ${p.skills?.length ? field("Skills", p.skills.map(topic).join("; ")) : ""}
    ${field("Kind", esc(p.kind || "–"))}
    ${field("Relationships", p.formulas?.length ? p.formulas.map(relationship).join("") : `<span class="note">none</span>`)}
    ${field("Demand", p.routine == null ? none : routine + doubt(a.sure))}
    ${a.why ? `<div class="why">${esc(a.why)}</div>` : ""}
    ${field("Challenging", p.challenging == null ? none : challenging + doubt(a.challenging_sure) + said)}
    ${a.challenging_why ? `<div class="why">${esc(a.challenging_why)}</div>` : ""}
    ${uses ? field("Uses", uses) : ""}</div>`;
}

export function labelsHtml(it) {
  const e = course.index[it.id];
  if (!e) return `<p class="note">Not in the site's dataset yet: run tools/classify.py merge, then node pipeline/run/cli.ts export-site.</p>`;
  const onCourse = esc(IN_SPEC[e.in_spec] ?? e.in_spec ?? "–") + (e.spec_notes ? ` <span class="note">${esc(e.spec_notes)}</span>` : "");
  const courseNote = course.answers[it.id]?.course_note;
  return `<div class="labels"><div class="qrow">${field("Unit", esc(course.tax.units?.[e.unit] || e.unit || "–"))}
      ${field("On the course", onCourse)}
      ${e.type === "mcq" ? field("Answer", esc(e.answer || "–")) : ""}</div>
    ${courseNote && courseNote !== e.spec_notes ? `<div class="why">${esc(courseNote)}</div>` : ""}${marked(e).map(p => partHtml(it, p)).join("")}</div>`;
}
