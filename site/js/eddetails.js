// The question's details (docs/site/editor.md, "The question's details"): at the right panel's top, a line saying what
// it has (its marks, unit, what is left to do), opening a window over the editor, its facts in its title line (a
// multiple-choice question's answer and labels under it) and every part's details in a table (marks, topic, kind,
// non-routine, challenging, where the course has them: labelled; a row's ⌄ for the skills across it, the
// relationships used and what it depends on); and a part's, in the right panel under that line, its marks by its name
// and the rarer fields folded under More, when the part is picked (its name on the page, its row in Parts) or
// something in it. The fields are the bank's classification's (shared/classification/fields.md); a multiple-choice question
// is one marked part. The question's own topics, unit, kind, relationships, marks and demand follow from its parts'. What a question still lacks
// (dtWarnings, bank.js: marks, a part's marking, an answer) is listed there, said on saving, and badged on its card
// in My questions. The parts themselves (added, moved, removed): edparts.js.

const DT = { top: false, more: null };                      // (the details' window open; the table row opened for the rest)

// ---------- a marked part's labels (key: its label, or "q" for a multiple-choice question; dtLeaves: bank.js) ----------
const dtKeys = (q = ED.q) => q.type === "mcq" || ptWhole(q) || dtMarkedWhole(q) ? ["q"] : dtLeaves(q).map(p => p.label);   // (a question of no parts, or marked whole: its own)
const dtPart = (q, key) => q.parts?.find(p => p.label === key);
const dtIsSkill = t => t?.startsWith("SKILLS.");
const dtIsContent = t => !!t && !dtIsSkill(t) && unitOfTopic(t) !== "OFF";
function dtGet(q, key, f) {
  const m = key === "q" ? q.meta || {} : dtPart(q, key)?.meta || {};
  if (key === "q" && f === "topic") return (m.topics || []).find(t => !dtIsSkill(t)) ?? null;   // (a multiple-choice question's: its own)
  if (key === "q" && f === "secondary_topics") return (m.topics || []).filter(t => !dtIsSkill(t)).slice(1);
  if (key === "q" && f === "skills") return (m.topics || []).filter(dtIsSkill);
  return m[f] ?? (f === "skills" || f === "secondary_topics" || f === "formulas" ? [] : null);
}
function dtSet(q, key, f, v) {
  const m = key === "q" ? (q.meta ||= {}) : (dtPart(q, key).meta ||= {});
  if (key === "q" && (f === "topic" || f === "secondary_topics" || f === "skills")) {
    const topic = f === "topic" ? v : dtGet(q, key, "topic");
    const sec = (f === "secondary_topics" ? v : dtGet(q, key, "secondary_topics")).filter(t => t !== topic && dtIsContent(t));
    const skills = f === "skills" ? v : dtGet(q, key, "skills");
    m.topics = [...new Set([topic, ...(topic && unitOfTopic(topic) === "OFF" ? [] : sec), ...skills].filter(Boolean))];
  } else if (f === "secondary_topics") {
    const topic = m.topic, sec = (v || []).filter(t => t !== topic && dtIsContent(t));
    if (sec.length && (!topic || unitOfTopic(topic) !== "OFF")) m.secondary_topics = sec; else delete m.secondary_topics;
  } else {
    if (v == null) delete m[f]; else m[f] = v;
    if (f === "topic" && m.secondary_topics?.length) {
      const sec = v && unitOfTopic(v) === "OFF" ? [] : m.secondary_topics.filter(t => t !== v);
      if (sec.length) m.secondary_topics = sec; else delete m.secondary_topics;
    }
  }
  dtDerive(q);
}
function dtDerive(q) {                                      // the question's own labels, from its parts'
  const m = q.meta ||= {}, uniq = a => [...new Set(a.filter(Boolean))];
  if (q.type === "mcq" || ptWhole(q) || dtMarkedWhole(q)) {   // (its own details: a multiple-choice question's 1 mark, 2 in old Higher Mathematics; one of no parts' or marked whole its own)
    if (q.type === "mcq") q.marks ||= 1;
    m.unit = dtGet(q, "q", "topic")?.split(".")[0] ?? m.unit ?? null;
    return;
  }
  const leaves = dtLeaves(q), most = f => { const by = {}; for (const p of leaves) { const v = f(p); if (v) by[v] = (by[v] || 0) + (p.marks || 0) + 0.001; }
    return Object.entries(by).sort((a, b) => b[1] - a[1])[0]?.[0] ?? null; };
  q.marks = partsMarks(q, leaves);                          // (an either/or's: one alternative's)
  m.topics = uniq(leaves.flatMap(p => [p.meta?.topic, ...(p.meta?.secondary_topics || []), ...(p.meta?.skills || [])]));
  m.unit = most(p => !dtIsSkill(p.meta?.topic) && p.meta?.topic?.split(".")[0]) ?? m.unit ?? null;
  m.kind = most(p => p.meta?.kind);
  m.formulas = uniq(leaves.flatMap(p => p.meta?.formulas || []));
  const r = leaves.map(p => p.meta?.routine).filter(v => v != null);
  if (r.length) m.routine = r.every(Boolean); else delete m.routine;
  m.challenging = leaves.some(p => p.meta?.challenging);
}
const DT_MAX = 100;                                         // (the most marks a part, or a criterion, can have)
const dtMarksOf = (q, key, c = null) => (c != null ? q.criteria[c] : key === "q" ? q : dtPart(q, key))?.marks || 0;
function dtSetMarks(q, key, n, c = null) {                  // a part's marks (a question of no parts: its own, or its criterion c's), its marking piece's with them
  const p = key === "q" ? q : dtPart(q, key);
  if (c != null) { q.criteria[c].marks = n; n = sum(q.criteria, x => x.marks); }
  p.marks = n;                                              // (0 shown as 0, as a new part's)
  if (q.ms?.[key]) q.ms[key].marks = String(p.marks);
  dtDerive(q);
}
const dtEarlier = (q, key) => { const ks = dtKeys(q); return ks.slice(0, ks.indexOf(key)); };

// ---------- the fields (a part's, in the panel; in the table over the question) ----------
const dtDemand = (q, key) => { const r = dtGet(q, key, "routine"); return r == null ? "" : r ? "routine" : "non"; };
function dtTopicOpts(cur) {
  const by = {};
  for (const [t, n] of Object.entries(C.tax.topics)) (by[unitOfTopic(t)] ||= []).push([t, n]);
  return `<option value="">No topic</option>${Object.entries(by).map(([u, ts]) => `<optgroup label="${esc(C.tax.units[u] || u)}">${ts.map(([t, n]) => `<option value="${t}" ${t === cur ? "selected" : ""}>${esc(n)}</option>`).join("")}</optgroup>`).join("")}`;
}
const dtKindOpts = cur => `<option value="">No type</option>${(C.tax.kinds || []).map(k => `<option value="${k}" ${k === cur ? "selected" : ""}>${esc(kindName(k))}</option>`).join("")}`;
const dtSelect = (f, key, opts, aria) => `<span class="field select"><select data-dt="${f}" data-k="${key}" aria-label="${esc(aria)}">${opts}</select>${icon("down", "caret")}</span>`;
const dtSkillName = t => topicName(t).split(/ \/ | "| \(| design/)[0];   // ("Uncertainties", "Experimental", "Open-ended")
const dtWhose = key => key === "q" ? "the question" : label(key);
const dtMarksStep = (key, c, whose) => numStepper(`data-dt-act="marks" data-k="${key}"${c == null ? "" : ` data-c="${c}"`}`, dtMarksOf(ED.q, key, c), 0, DT_MAX, `Marks for ${whose}`, "Remove a mark", "Add a mark");
function dtMarksHtml(key) {                                 // (the number alone: what it counts is named beside it; an essay's criteria one under another)
  const cs = key === "q" && dtCriteria(ED.q);
  if (!cs) return dtMarksStep(key, null, dtWhose(key));
  return `<div class="dt-crits">${cs.map((c, k) => `<span>${esc(c.name)}</span>${dtMarksStep(key, k, c.name)}`).join("")}<span>Total</span><output>${ED.q.marks}</output></div>`;
}
function dtMarksNote() {                                    // (its grid's marks no longer the question's: Practice marks it on a plain bar, markParts)
  const q = ED.q, of = q.parts?.length ? 0 : q.criteria ? sum(q.criteria, c => c.marks) : q.pegs?.at(-1) ?? (q.units || 0) * 2;
  return of && q.marks && of !== q.marks ? `<p class="hint">The marking grid is for ${plural(of, "mark")}, so Practice offers every mark from 0 to ${q.marks}.</p>` : "";
}
// a − or + pressed, or a number typed, in dtMarksHtml's; edit: what makes the change
function dtMarksFrom(t, edit) {
  const { k, d } = t.dataset, c = t.dataset.c == null ? null : +t.dataset.c;
  const n = d ? clamp(dtMarksOf(ED.q, k, c) + +d, 0, DT_MAX) : numTyped(t, 0, DT_MAX, true);
  if (n != null) edit(q => dtSetMarks(q, k, n, c), { merge: `marks:${k}:${c}` });
}
// the skills it tests besides its topic: those chosen, and Add or Change for a menu of the course's, as Relationships
// (AH Chemistry's ten as chips ran long)
function dtSkillsHtml(key) {
  const on = dtGet(ED.q, key, "skills").filter(dtIsSkill);
  return `<div class="chips dt-skills">${on.map(t => `<span class="tag" title="${esc(topicName(t))}">${esc(dtSkillName(t))}</span>`).join("")}${btn(on.length ? "Change" : "Add", on.length ? "edit" : "plus", { sm: true, attrs: `data-dt-act="skills" data-k="${key}"` })}</div>`;
}
function dtSkillsPop(key) {                                 // the course's skills, those it tests ticked
  const on = dtGet(ED.q, key, "skills");
  return `<div class="dt-pop dt-skillpop"><b class="ed-poph">Skills ${esc(dtWhose(key))} also tests</b>
    <div class="dt-rellist">${Object.keys(C.tax.topics).filter(dtIsSkill).map(t =>
      `<label class="check dt-rel"><input type="checkbox" data-dt="skill" data-k="${key}" value="${esc(t)}" ${on.includes(t) ? "checked" : ""}><span class="box">${icon("check")}</span><span>${esc(topicName(t))}</span></label>`).join("")}</div>
    <div class="dt-popacts">${btn("Done", "check", { sm: true, kind: "primary", attrs: 'data-dt-act="close"' })}</div></div>`;
}
function dtOtherTopicsHtml(key) {
  const on = dtGet(ED.q, key, "secondary_topics").filter(dtIsContent);
  return `<div class="chips dt-skills">${on.map(t => `<span class="tag" title="${esc(topicName(t))}">${esc(shortTopic(t))}</span>`).join("")}${btn(on.length ? "Change" : "Add", on.length ? "edit" : "plus", { sm: true, attrs: `data-dt-act="other_topics" data-k="${key}"` })}</div>`;
}
function dtOtherTopicsPop(key) {
  const main = dtGet(ED.q, key, "topic"), on = dtGet(ED.q, key, "secondary_topics"), by = {};
  for (const [t, n] of Object.entries(C.tax.topics)) if (dtIsContent(t) && t !== main) (by[unitOfTopic(t)] ||= []).push([t, n]);
  return `<div class="dt-pop dt-relpop"><b class="ed-poph">Other topics in ${esc(dtWhose(key))}</b>
    <label class="field search">${icon("search")}<input type="search" data-dt-find placeholder="Find a topic" aria-label="Find a topic" autocomplete="off"></label>
    <div class="dt-rellist">${Object.entries(by).map(([u, ts]) => `<div class="dt-relgroup"><span class="dt-relunit">${esc(C.tax.units[u] || u)}</span>${ts.map(([t, n]) =>
      `<label class="check dt-rel" data-name="${esc(`${n} ${C.tax.units[u] || ""}`.toLowerCase())}"><input type="checkbox" data-dt="other_topic" data-k="${key}" value="${esc(t)}" ${on.includes(t) ? "checked" : ""}><span class="box">${icon("check")}</span><span>${esc(shortTopic(t))}</span></label>`).join("")}</div>`).join("")}</div>
    <div class="dt-popacts">${btn("Done", "check", { sm: true, kind: "primary", attrs: 'data-dt-act="close"' })}</div></div>`;
}
// non-routine and challenging, two ticks of one kind on a line (a routine part
// unticked, as one not yet said)
const DT_HARD = "Fewer than half of candidates get it right";
const dtNonRoutineAttrs = key => `data-dt="nonroutine" data-k="${key}" ${dtDemand(ED.q, key) === "non" ? "checked" : ""}`;
const dtHardAttrs = key => `data-dt="challenging" data-k="${key}" ${dtGet(ED.q, key, "challenging") ? "checked" : ""}`;
const dtFlagsHtml = key => `<div class="dt-flags">${labelled("routine") ? checkbox(dtNonRoutineAttrs(key), DEMAND_NAMES.non) : ""}${labelled("challenging") ? checkbox(`${dtHardAttrs(key)} title="${DT_HARD}"`, "Challenging") : ""}</div>`;
function dtRelsTags(key) {
  const rels = dtGet(ED.q, key, "formulas");
  return `<div class="chips dt-rels">${rels.map(r => `<span class="tag b-rel" role="img" aria-label="${esc(relText(r))}">${relHtml(r)}</span>`).join("")}${btn(rels.length ? "Change" : "Add", rels.length ? "edit" : "plus", { sm: true, attrs: `data-dt-act="rels" data-k="${key}"` })}</div>`;
}
function dtRelsPop(key) {                                   // the course's relationships, by unit, those used ticked; a search over them
  const on = dtGet(ED.q, key, "formulas"), all = { ...(on.length ? { "Used here": on } : {}), ...Object.fromEntries(Object.entries(C.tax.formulas || {}).map(([u, rs]) => [u, rs.filter(r => !on.includes(r))])) };
  return `<div class="dt-pop dt-relpop"><b class="ed-poph">${C.profile.rels.used} in ${esc(dtWhose(key))}</b>
    <label class="field search">${icon("search")}<input type="search" data-dt-find placeholder="Find one" aria-label="Find a relationship" autocomplete="off"></label>
    <div class="dt-rellist">${Object.entries(all).map(([u, rs]) => `<div class="dt-relgroup"><span class="dt-relunit">${esc(u)}</span>${rs.map(r =>
      `<label class="check dt-rel" data-name="${esc(`${r} ${relText(r)}`.toLowerCase())}"><input type="checkbox" data-dt="rel" data-k="${key}" value="${esc(r)}" ${on.includes(r) ? "checked" : ""}><span class="box">${icon("check")}</span>${relHtml(r)}</label>`).join("")}</div>`).join("")}</div>
    <div class="dt-popacts">${btn("Done", "check", { sm: true, kind: "primary", attrs: 'data-dt-act="close"' })}</div></div>`;
}
function dtDepsHtml(key) {                                  // the earlier parts it depends on, and what a paper prints for them
  const p = dtPart(ED.q, key), earlier = dtEarlier(ED.q, key), on = p.depends_on || [], named = esc(on.map(label).join(" and "));
  if (!earlier.length) return `<p class="hint">The first part depends on no other.</p>`;
  return `<div class="chips dt-deps">${earlier.map(l => `<button class="chip" data-dt-act="dep" data-k="${key}" data-v="${l}" aria-pressed="${on.includes(l)}">${esc(label(l))}</button>`).join("")}</div>
    ${on.length ? `<label class="ed-fld dt-given"><span>If ${named} ${on.length > 1 ? "are" : "is"} removed, this is printed in ${on.length > 1 ? "their" : "its"} place:</span>
      <textarea class="field" data-dt="given" data-k="${key}" rows="2" placeholder="The result from ${named}">${esc(runsText(p.given))}</textarea>
      ${p.given?.length ? `<span class="dt-givenp" data-k="${key}"></span>` : ""}</label>` : ""}`;
}
// a marked part's fields, one under another (skills and relationships where the course has them: none in Computing
// Science): in the window all of them; in the panel its marks by its name (dtPartHtml) and the skills, relationships
// and what it depends on folded under More, saying which are set (the panel
// shorter, for the parts' list under it)
function dtFieldsHtml(key, panel = false) {
  const q = ED.q, fld = (l, body) => `<div class="ed-fld"><span>${l}</span>${body}</div>`;
  const others = Object.keys(C.tax.topics).filter(dtIsContent).length > 1, skills = Object.keys(C.tax.topics).some(dtIsSkill), rels = Object.keys(C.tax.formulas || {}).length;
  const rare = `${others ? fld("Other topics", dtOtherTopicsHtml(key)) : ""}${skills ? fld("Skills it also tests", dtSkillsHtml(key)) : ""}${rels ? fld(C.profile.rels.used, dtRelsTags(key)) : ""}${key === "q" ? "" : fld("Depends on", dtDepsHtml(key))}`;
  const set = [others && dtGet(q, key, "secondary_topics").length && "Other topics", skills && dtGet(q, key, "skills").length && "Skills", rels && dtGet(q, key, "formulas").length && C.profile.rels.group,
               key !== "q" && dtPart(q, key).depends_on?.length && "Depends on"].filter(Boolean);
  const marks = key === "q" && dtCriteria(q) ? dtMarksHtml(key) : panel || (key === "q" && !ptWhole(q) && !dtMarkedWhole(q)) ? "" : fld("Marks", dtMarksHtml(key));
  return `${marks}${key === "q" ? dtMarksNote() : ""}
    ${fld("Topic", dtSelect("topic", key, dtTopicOpts(dtGet(q, key, "topic")), `Topic of ${dtWhose(key)}`))}
    ${fld("Type", dtSelect("kind", key, dtKindOpts(dtGet(q, key, "kind")), `Type of ${dtWhose(key)}`))}
    ${labelled("routine") || labelled("challenging") ? dtFlagsHtml(key) : ""}
    ${!rare ? "" : panel ? `<details class="ed-fold dt-rare" data-ed-fold="dtmore" ${store.get("ed-dtmore") ? "open" : ""}><summary>More${icon("down", "caret")}<span class="dim">${esc(set.join(" · "))}</span></summary>
      <div class="dt-fields">${rare}</div></details>` : rare}`;
}

// ---------- over the question: a line, opening into its details and every part's ----------
function dtSummaryLine(key) {
  const q = ED.q, t = dtGet(q, key, "topic"), k = dtGet(q, key, "kind"), d = dtDemand(q, key), p = key === "q" ? null : dtPart(q, key);
  return [p ? (p.marks ? plural(p.marks, "mark") : "no marks") : "", t ? shortTopic(t) : "no topic", k ? kindName(k) : "", d === "non" ? "non-routine" : d ? "routine" : ""].filter(Boolean).join(" · ");
}
function dtWarnHtml(q) {
  const warn = dtWarnings(q);
  return warn.length ? `<div class="dt-warn">${icon("info")}<div><b>${warn.length === 1 ? "One thing" : `${warn.length} things`} to finish</b>${warn.map(w => `<button class="dt-wl" data-pt="pick" data-k="${w.key}">${esc(w.text)}</button>`).join("")}</div></div>` : "";
}
function dtLine(q = ED.q) {                                 // the question in a line: what it has, what is left to do
  const m = q.meta || {}, warn = dtWarnings(q);
  return [plural(q.marks || 0, "mark"), C.tax.units[m.unit],
          q.type === "mcq" ? (q.answer ? (q.ticks ? "answer chosen" : `answer ${q.answer}`) : "no answer chosen") : "", warn.length ? `${plural(warn.length, "thing")} to finish` : ""].filter(Boolean).map(esc).join(" · ");
}
function dtTopHtml() {                                    // the line over the question, opening its details' window
  return `<button class="dt-topline" data-dt-act="top" aria-haspopup="dialog" aria-expanded="${DT.top}" title="Question details">${icon("sliders")}<b>This question</b><span>${dtLine()}</span><span class="dt-tmore">Details</span>${icon("down")}</button>`;
}
function dtCardHtml() {                                   // the window's: the question's facts in its title line, then every part's
  const q = ED.q;                                           //  (no summary box; Show the original in ⋯)
  const mcq = q.type === "mcq", m = q.meta || {};
  const facts = [sectioned() ? sectionName(C.byId[q.id] || q) : "", plural(q.marks || 0, "mark"), C.tax.units[m.unit] || ""].filter(Boolean).map(esc).join(" · ");
  const answer = mcq ? `<div class="ed-fld"><span>The correct answer</span><div class="answer-opts">${edLetters(q).map((l, i) => `<button class="answer-opt" data-ed="answer" data-v="${l}" aria-checked="${q.answer === l}">${edLetterName(q, l, i)}</button>`).join("")}</div></div>` : "";
  const reset = !ED.isNew && (edDirty() || ED.undo.length) ? btn("Reset the whole question", "reset", { sm: true, attrs: 'data-ed="resetall"' }) : "";
  const own = mcq || ptWhole(q) || dtMarkedWhole(q), warn = dtWarnHtml(q);
  return `<section class="dt-card"><div class="dt-thead"><b>This question</b><span class="dim">${facts}</span><span class="grow"></span>${reset}${iconbtn("x", "Close", 'data-dt-act="top"')}</div>
    ${answer || warn || own ? `<div class="ed-details dt-wide">${answer || warn ? `<div class="dt-wcol">${answer}${warn}</div>` : ""}${own ? `<div class="dt-fields dt-wfields">${dtFieldsHtml("q")}</div>` : ""}</div>` : ""}${own ? "" : dtEveryHtml()}</section>`;
}
function dtEveryHtml() {                                    // every part's details in one table, a row's ⌄ for the rest
  const q = ED.q, others = Object.keys(C.tax.topics).filter(dtIsContent).length > 1, rels = Object.keys(C.tax.formulas || {}).length, skills = Object.keys(C.tax.topics).some(dtIsSkill);
  const demand = labelled("routine"), hard = labelled("challenging"), span = 4 + demand + hard, free = (demand ? 0 : 10) + (hard ? 0 : 10);   // (a label's column given to topic and kind)
  const rows = (q.parts || []).map(p => {
    const k = p.label, name = `<th><button class="ed-cname" data-pt="pick" data-k="${k}"><b>${esc(label(k))}</b></button></th>`;
    if (q.parts.some(c => c.parent === k)) return `<tr class="lead" data-k="${k}" style="--d: ${dtDepth(k)}">${name}<td colspan="${span}" class="dim">lead-in · ${plural(sum(q.parts.filter(x => x.label.startsWith(`${k}.`) && x.marks != null), x => x.marks), "mark")}</td></tr>`;
    const more = DT.more === k ? `<tr class="dt-more"><td></td><td colspan="${span}"><div class="dt-mgrid">${others ? `<div class="ed-fld dt-mwide"><span>Other topics</span>${dtOtherTopicsHtml(k)}</div>` : ""}${skills ? `<div class="ed-fld dt-mwide"><span>Skills it also tests</span>${dtSkillsHtml(k)}</div>` : ""}
      ${rels ? `<div class="ed-fld"><span>${esc(C.profile.rels.used)}</span>${dtRelsTags(k)}</div>` : ""}<div class="ed-fld"><span>Depends on</span>${dtDepsHtml(k)}</div></div></td></tr>` : "";   // (the skills, the widest, across the row and first)
    return `<tr data-k="${k}" style="--d: ${dtDepth(k)}">${name}<td>${dtMarksHtml(k)}</td><td>${dtSelect("topic", k, dtTopicOpts(dtGet(q, k, "topic")), `Topic of ${label(k)}`)}</td>
      <td>${dtSelect("kind", k, dtKindOpts(dtGet(q, k, "kind")), `Kind of ${label(k)}`)}</td>
      ${demand ? `<td><label class="check"><input type="checkbox" ${dtNonRoutineAttrs(k)} aria-label="${label(k)} non-routine"><span class="box">${icon("check")}</span></label></td>` : ""}
      ${hard ? `<td><label class="check" title="${DT_HARD}"><input type="checkbox" ${dtHardAttrs(k)} aria-label="${label(k)} challenging"><span class="box">${icon("check")}</span></label></td>` : ""}
      <td>${iconbtn(DT.more === k ? "up" : "down", `${label(k)}: ${rels ? "relationships, " : ""}what it depends on`, `data-dt-act="more" data-k="${k}"`)}</td></tr>${more}`;
  }).join("");
  return `<div class="ed-dt"><table><colgroup><col style="width: 11%"><col style="width: 15%"><col style="width: ${27 + free / 2}%"><col style="width: ${22 + free / 2}%">${demand ? '<col style="width: 10%">' : ""}${hard ? '<col style="width: 10%">' : ""}<col style="width: 5%"></colgroup>
    <thead><tr><th>Part</th><th>Marks</th><th>Topic</th><th>Type</th>${demand ? "<th>Non-routine</th>" : ""}${hard ? `<th title="${DT_HARD}">Challenging</th>` : ""}<th></th></tr></thead><tbody>${rows}</tbody></table></div>`;
}
// The details' window over the editor, not opened in place over the question (where it pushed the question down),
// wide enough for every part's table; drawn again with the panels (edPanels), closed by its ✕,
// Esc (edKey) or a click outside, and on leaving the page
function dtWindow() {
  const layer = $("#layer");
  let win = $(".dt-win", layer);
  if (!DT.top || state.page !== "edit" || !ED.q) { if (win) layer.innerHTML = ""; return; }
  const first = !win;
  if (first) win = openWindow("dt-win", "This question", "", () => { DT.top = false; edPanels(); });
  const y = win.scrollTop;
  win.innerHTML = dtCardHtml();
  win.scrollTop = y;
  if (first) $('[data-dt-act="top"]', win)?.focus();
}
// each part's given as the paper prints it (ui.js's givenFrame), under its field: drawn each time the panels are, so a
// formula typeset since shows
function dtGivens() {
  for (const el of $$(".dt-givenp[data-k]")) {
    const p = dtPart(ED.q, el.dataset.k);
    if (p?.given?.length) el.replaceChildren(givenFrame(p.given, ED.q.style, Math.max(120, el.clientWidth - 16), 0));
  }
}
onRoute(to => { if (to.page !== "edit") DT.top = false; });

// ---------- in the panel: a picked part's details (a lead-in: its sub-parts); a question of no parts' own ----------
// (its name as the site's panels name theirs, its marks at its right)
const dtWholeHtml = () => `<div class="ed-details"><div class="ed-phead"><b>The question</b>${dtCriteria(ED.q) ? "" : dtMarksHtml("q")}</div><div class="dt-fields">${dtFieldsHtml("q", true)}</div></div>`;
function dtPartHtml(key) {
  const q = ED.q, p = dtPart(q, key);
  if (!p) return "";
  const kids = q.parts.filter(x => x.parent === key), total = sum(q.parts.filter(x => x.label.startsWith(`${key}.`) && x.marks != null), x => x.marks);
  const head = `<div class="ed-phead"><b>Part ${esc(label(key))}</b>${kids.length ? `<span class="dim">a lead-in · ${plural(total, "mark")}</span>` : dtMarksHtml(key)}</div>`;
  if (kids.length) return `<div class="ed-details">${head}<p class="hint">A lead-in. Its sub-parts have the marks.</p><div class="dt-kids">${kids.map(k => `<button class="dt-kid" data-pt="pick" data-k="${k.label}"><b>${esc(label(k.label))}</b><span class="dim">${esc(dtSummaryLine(k.label) || "lead-in")}</span>${icon("right")}</button>`).join("")}</div></div>`;
  return `<div class="ed-details">${head}<div class="dt-fields">${dtFieldsHtml(key, true)}</div></div>`;
}
const dtDepth = key => key.split(".").length - 1;

// ---------- a part's marks changed where they print: a click or a tap on its printed marks opens − n + over them (an
// essay's criteria each theirs), each step or number typed its marks (its marking row's max mark following: dtSetMarks),
// the whole one undo step; Enter or a click elsewhere keeps them, Esc puts them back, the arrow keys step ----------
function dtMarksAt(rect, key) {
  edBegin();
  const pop = edPopAt(0, 0, `<div class="dt-markstep" role="group" aria-label="Marks for ${esc(dtWhose(key))}">${dtMarksHtml(key)}</div>`, "dt-markpop ed-ownkeys", true);   // (kept through the scroll a touch keyboard makes)
  popBy(pop, rect, true);
  const show = but => {
    for (const el of $$("[data-dt-act]", pop)) {
      const n = dtMarksOf(ED.q, key, el.dataset.c ?? null), d = +el.dataset.d;
      if (d) el.disabled = d < 0 ? !n : n >= DT_MAX; else if (el !== but) el.value = el.defaultValue = String(n);
    }
    const total = $("output", pop);
    if (total) total.textContent = ED.q.marks;
  };
  const edit = fn => { fn(ED.q); edFitRows(); edRefresh(); show(); };
  pop.onClose = edCommit;
  pop.addEventListener("click", ev => { const b = ev.target.closest("[data-d]"); if (!b) return; ev.stopPropagation(); if (!b.disabled) dtMarksFrom(b, edit); });
  pop.addEventListener("input", ev => {                     // (as it's typed: a click elsewhere closes this before the field's change)
    const t = ev.target, c = t.dataset.c ?? null, n = parseInt(t.value);
    if (n >= 0) { dtSetMarks(ED.q, key, Math.min(n, DT_MAX), c); edFitRows(); edRefresh(); show(t); }
  });
  pop.addEventListener("change", ev => { ev.stopPropagation(); show(); });
  pop.addEventListener("keydown", ev => {
    const d = { ArrowUp: 1, ArrowRight: 1, ArrowDown: -1, ArrowLeft: -1 }[ev.key], field = ev.target.matches("input");
    if (d && !(field && /Left|Right/.test(ev.key))) { ev.preventDefault(); ev.target.closest(".stepper")?.querySelector(`[data-d="${d}"]`)?.click(); }
    else if (ev.key === "Enter") { ev.preventDefault(); edPopClose(); }
    else if (ev.key === "Escape") {                          // (back as they were: no step)
      ev.preventDefault(); ev.stopPropagation();
      const before = ED.gestBefore;
      ED.gestBefore = null; pop.onClose = null;
      edPopClose();
      if (before) edRestore(before);
    }
  });
  const touch = matchMedia("(pointer: coarse)").matches, first = $(touch ? '[data-d="1"]' : "input", pop);   // (a finger's: no keyboard until the field is tapped)
  first.focus();
  first.select?.();
}

// ---------- the controls ----------
function dtPopAt(t, content) { const pop = edPop(t, content, "dt-popw"); pop.querySelector("input[data-dt-find]")?.focus(); }
document.addEventListener("click", ev => {
  const t = ev.target.closest("[data-dt-act]");
  if (!t || t.disabled) return;
  ev.preventDefault();
  const { dtAct: a, k, v, d } = t.dataset;
  if (a === "close") return edPopClose();
  if (a === "top") { DT.top = !DT.top; return edPanels(); }
  if (a === "more") { DT.more = DT.more === k ? null : k; return edPanels(); }
  if (a === "marks") return d && dtMarksFrom(t, edChange);
  if (a === "dep") return edChange(q => { const p = dtPart(q, k), s = p.depends_on || []; p.depends_on = s.includes(v) ? s.filter(x => x !== v) : [...s, v].sort((x, y) => dtKeys(q).indexOf(x) - dtKeys(q).indexOf(y));
    if (!p.depends_on.length) { delete p.depends_on; delete p.given; } });
  if (a === "rels") return dtPopAt(t, dtRelsPop(k));
  if (a === "skills") return dtPopAt(t, dtSkillsPop(k));
  if (a === "other_topics") return dtPopAt(t, dtOtherTopicsPop(k));
  edPopClose();
});
document.addEventListener("change", ev => {
  const t = ev.target, f = t.dataset?.dt, k = t.dataset?.k;
  if (t.dataset?.dtAct === "marks") return edTyped(() => dtMarksFrom(t, edChange));
  if (!f) return;
  if (f === "topic" || f === "kind") return edChange(q => dtSet(q, k, f, t.value || null));
  if (f === "nonroutine") return edChange(q => dtSet(q, k, "routine", !t.checked));
  if (f === "challenging") return edChange(q => dtSet(q, k, "challenging", t.checked || null));
  if (f === "rel") return edChange(q => { const s = dtGet(q, k, "formulas"); dtSet(q, k, "formulas", t.checked ? [...s, t.value] : s.filter(x => x !== t.value)); });
  if (f === "skill") return edChange(q => { const s = dtGet(q, k, "skills"); dtSet(q, k, "skills", t.checked ? [...s, t.value] : s.filter(x => x !== t.value)); });
  if (f === "other_topic") return edChange(q => { const s = dtGet(q, k, "secondary_topics"); dtSet(q, k, "secondary_topics", t.checked ? [...s, t.value] : s.filter(x => x !== t.value)); });
  if (f === "given") {                                     // (a formula typed in it typeset, then drawn: edTypesetMissing)
    edChange(q => { const p = dtPart(q, k), runs = textRuns(t.value.trim(), txUsesMiddleDot()); if (runs.length) p.given = runs; else delete p.given; });
    return edTypesetMissing();
  }
});
document.addEventListener("input", ev => {                  // (the relationships' search: the list narrowed as it is typed)
  const t = ev.target;
  if (!t.matches?.("[data-dt-find]")) return;
  const w = t.value.trim().toLowerCase();
  for (const el of $$(".dt-rel", t.closest(".dt-pop"))) el.hidden = !!w && !el.dataset.name.includes(w);
  for (const g of $$(".dt-relgroup", t.closest(".dt-pop"))) g.hidden = !$$(".dt-rel:not([hidden])", g).length;
});
