// The question's details (docs/editor_design.md, round 5): what is set for a question of your own, and its parts
// added, removed and moved. Where they are is round 5's choice (DT.mode): "panel", the panel's Question tab with a card
// for each marked part (one open at a time: the part last worked on); or "page", chips in each part's bar over its
// sheet, the panel keeping what is the whole question's. The fields are the bank's classification's
// (shared/classification/fields.md): for each marked part (a multiple-choice question is one) its marks, topic and
// skills, kind, routine or not, challenging, the relationships used, the parts it depends on and what a paper prints
// for them when they are left out; for the question its summary (its card, and search), whether it is on the course,
// and a multiple-choice question's answer. The question's own topics, unit, kind, relationships, marks and demand
// follow from its parts'. Labels are always as printed ((a), (i), (A)), following the parts' order. A question saved
// without something important says so (dtWarnings): in the panel, when it is saved, and on its card.
"use strict";

const DT = { mode: "panel", open: null };                   // (the panel's open part: null, the one last worked on; "", none)

// ---------- a marked part's labels (key: its label, or "q" for a multiple-choice question) ----------
const dtLeaves = (q = ED.q) => q.type === "mcq" ? [] : (q.parts || []).filter(p => !q.parts.some(c => c.parent === p.label));
const dtKeys = (q = ED.q) => q.type === "mcq" ? ["q"] : dtLeaves(q).map(p => p.label);
const dtPart = (q, key) => q.parts?.find(p => p.label === key);
const dtIsSkill = t => t?.startsWith("SKILLS.");
function dtGet(q, key, f) {
  const m = key === "q" ? q.meta || {} : dtPart(q, key)?.meta || {};
  if (key === "q" && f === "topic") return (m.topics || []).find(t => !dtIsSkill(t)) ?? null;
  if (key === "q" && f === "skills") return (m.topics || []).filter(dtIsSkill);
  return m[f] ?? (f === "skills" || f === "formulas" ? [] : null);
}
function dtSet(q, key, f, v) {
  const m = key === "q" ? (q.meta ||= {}) : (dtPart(q, key).meta ||= {});
  if (key === "q" && (f === "topic" || f === "skills")) m.topics = [f === "topic" ? v : dtGet(q, key, "topic"), ...(f === "skills" ? v : dtGet(q, key, "skills"))].filter(Boolean);
  else if (v == null) delete m[f]; else m[f] = v;
  dtDerive(q);
}
function dtDerive(q) {                                      // the question's own labels, from its parts'
  const m = q.meta ||= {}, uniq = a => [...new Set(a.filter(Boolean))];
  if (q.type === "mcq") { q.marks = 1; m.unit = dtGet(q, "q", "topic")?.split(".")[0] ?? m.unit ?? null; return; }
  const leaves = dtLeaves(q), most = f => { const by = {}; for (const p of leaves) { const v = f(p); if (v) by[v] = (by[v] || 0) + (p.marks || 0) + 0.001; }
    return Object.entries(by).sort((a, b) => b[1] - a[1])[0]?.[0] ?? null; };
  q.marks = leaves.reduce((s, p) => s + (p.marks || 0), 0);
  m.topics = uniq(leaves.flatMap(p => [p.meta?.topic, ...(p.meta?.skills || [])]));
  m.unit = most(p => !dtIsSkill(p.meta?.topic) && p.meta?.topic?.split(".")[0]) ?? m.unit ?? null;
  m.kind = most(p => p.meta?.kind);
  m.formulas = uniq(leaves.flatMap(p => p.meta?.formulas || []));
  const r = leaves.map(p => p.meta?.routine).filter(v => v != null);
  if (r.length) m.routine = r.every(Boolean); else delete m.routine;
  m.challenging = leaves.some(p => p.meta?.challenging);
}
function dtSetMarks(q, key, d) {                            // a part's marks, its marking row's with them
  const p = dtPart(q, key);
  p.marks = Math.max(0, (p.marks || 0) + d) || null;
  if (q.ms?.[key]?.row) q.ms[key].row.marks = p.marks == null ? "" : String(p.marks);
  dtDerive(q);
}
const dtEarlier = (q, key) => { const ks = dtKeys(q); return ks.slice(0, ks.indexOf(key)); };

// what a paper prints for the parts a part depends on: typed as text, the typing aids' way ("^" raised and "_" lowered
// to a space, "x10^" a power of ten, "." between digits the paper's decimal point)
const dtGivenText = runs => (runs || []).map(r => r.sup ? `^${r.s}` : r.sub ? `_${r.s}` : r.s).join("");
function dtGivenRuns(text) {
  text = text.replace(/(\d) ?[x×] ?10 ?\^/g, "$1 × 10^");   // ("3 x10^" is "3 × 10" with a raised power)
  if (txUsesMiddleDot()) text = text.replace(/(\d)\.(?=\d)/g, "$1·");
  const runs = [], re = /([\^_])(\S+)/g;
  let k = 0, m;
  while ((m = re.exec(text))) {
    if (m.index > k) runs.push({ s: text.slice(k, m.index) });
    runs.push({ s: m[1] === "^" ? m[2].replace(/-/g, "−") : m[2], [m[1] === "^" ? "sup" : "sub"]: 1 });
    k = re.lastIndex;
  }
  if (k < text.length) runs.push({ s: text.slice(k) });
  return runs.filter(r => r.s);
}
const dtRunsHtml = runs => (runs || []).map(r => r.sup ? `<sup>${esc(r.s)}</sup>` : r.sub ? `<sub>${esc(r.s)}</sub>` : esc(r.s)).join("");

// ---------- what is missing (the plan: marks, an answer, a part's marking) ----------
function dtWarnings(q = ED.q) {
  const out = [];
  if (q.type === "mcq") { if (!q.answer) out.push({ key: "q", text: "No right answer is chosen" }); return out; }
  for (const p of dtLeaves(q)) {
    if (!p.marks) out.push({ key: p.label, text: `${label(p.label)} has no marks` });
    const row = q.ms?.[p.label]?.row;
    if (!row || !row.body.objects.some(o => o.t !== "slot")) out.push({ key: p.label, text: `${label(p.label)}'s marking is empty` });
  }
  return out;
}

// ---------- the parts' structure: added, removed, moved ----------
const DT_ROMAN = ["i", "ii", "iii", "iv", "v", "vi", "vii", "viii", "ix", "x", "xi", "xii"];
const dtName = (depth, k) => depth === 0 ? String.fromCharCode(97 + k) : depth === 1 ? DT_ROMAN[k] : String.fromCharCode(65 + k);
function dtTree(q) {                                        // the parts as a tree, in printed order
  const nodes = new Map(q.parts.map(p => [p.label, { p, kids: [] }])), roots = [];
  for (const p of q.parts) (p.parent && nodes.has(p.parent) ? nodes.get(p.parent).kids : roots).push(nodes.get(p.label));
  return roots;
}
function dtFindNode(list, key) { for (const n of list) { if (n.p.label === key) return { n, list }; const f = dtFindNode(n.kids, key); if (f) return f; } return null; }
// The tree written back: every part labelled again from its place, and every reference to a label following it (the
// pieces, the marking rows, the slots in them, what depends on what). A part's label slot goes with the first piece
// it heads ((a)'s with (a)(i)'s when (a) has no text of its own).
function dtApply(q, roots) {
  const map = new Map(), flat = [];
  const walk = (list, parent, depth) => list.forEach((n, k) => {
    const lbl = parent ? `${parent}.${dtName(depth, k)}` : dtName(0, k);
    map.set(n.p.label, lbl); flat.push([n.p, parent]); walk(n.kids, lbl, depth + 1);
  });
  walk(roots, null, 0);
  const lost = [];                                          // (label slots in the pieces that go, for parts that stay)
  for (const [k, pc] of Object.entries(q.pieces)) if (k !== "stem" && !map.has(k)) lost.push(...pc.objects.filter(o => o.t === "slot" && o.k === "label" && map.has(o.part)));
  const keep = obj => Object.fromEntries(Object.entries(obj || {}).filter(([k]) => k === "stem" || k === "q" || map.has(k)).map(([k, v]) => [map.get(k) ?? k, v]));
  q.pieces = keep(q.pieces);
  if (q.ms) q.ms = keep(q.ms);
  q.parts = flat.map(([p, parent]) => {
    p.label = map.get(p.label);
    if (parent) p.parent = parent; else delete p.parent;
    if (p.depends_on) { p.depends_on = p.depends_on.filter(l => map.has(l)).map(l => map.get(l)); if (!p.depends_on.length) { delete p.depends_on; delete p.given; } }
    return p;
  });
  const fix = list => { for (const o of list || []) { if (o.t === "slot" && o.part) o.part = map.get(o.part) ?? o.part; fix(edKids(o)); } };
  for (const pc of Object.values(q.pieces)) fix(pc.objects);
  for (const r of Object.values(q.ms || {})) fix(r.row?.body?.objects);
  for (const o of lost) o.part = map.get(o.part);
  const order = q.parts.map(p => p.label), home = lbl => q.pieces[lbl] ? lbl : order.find(l => l.startsWith(`${lbl}.`) && q.pieces[l]);
  for (const [k, pc] of Object.entries(q.pieces)) for (const o of [...pc.objects]) {
    if (o.t !== "slot" || o.k !== "label" || k === "stem") continue;
    const h = home(o.part);
    if (h && h !== k) { pc.objects.splice(pc.objects.indexOf(o), 1); q.pieces[h].objects.unshift({ ...o, y: 0 }); }
  }
  for (const o of lost) { const h = home(o.part); if (h) q.pieces[h].objects.unshift({ ...o, y: 0 }); }
  dtDerive(q);
  return map;
}
function dtNewPiece(q, ref, lbl, next) {                    // a part's piece: its label, a text to type in, its marks (as the part before it)
  const rp = q.pieces[ref] || Object.entries(q.pieces).filter(([k]) => k !== "stem").pop()?.[1];
  const slot = rp?.objects.find(o => o.t === "slot" && o.k === "label" && o.part === ref) || rp?.objects.find(o => o.t === "slot" && o.k === "label");
  const w = rp?.w ?? 457.9, lx = slot?.x ?? 27.6, tx = rp?.objects.find(o => o.t === "text" && o.x > lx)?.x ?? lx + 22.7;
  return { w, h: 13.29, objects: [{ id: next(), t: "slot", k: "label", part: lbl, x: lx, y: 0 }, { id: next(), t: "text", x: tx, y: 0, w: Math.round((w - tx - 30) * 100) / 100, paras: [{ runs: [] }] },
    { id: next(), t: "slot", k: "marks", part: lbl, x: w, y: 0 }] };
}
function dtNewRow(q, ref, lbl, next) {                      // a part's marking row: the course's columns, empty, its marks
  const tr = q.ms?.[ref]?.row || Object.values(q.ms || {}).find(m => m.row)?.row;
  const cols = tr ? structuredClone(tr.cols) : [{ role: "response", w: 192.77 }, { role: "marks", w: 39.72 }, { role: "guidance", w: 192.77 }];
  const xs = tbOffsets(cols.map(c => c.w)), h = 40, mi = cols.findIndex(c => c.role === "marks");
  return { row: { cols, marks: "", body: { w: xs[xs.length - 1], h, rules: xs.slice(1, -1).map(x => [x, 0, h]),
    objects: mi >= 0 ? [{ id: next(), t: "slot", k: "marks", part: lbl, x: Math.round((xs[mi] + cols[mi].w / 2 - 3.3) * 100) / 100, y: 0 }] : [] } } };
}
function dtAdd(after) {                                     // a part after another, at its level (none: after the last top-level part)
  const NEW = "+new";
  let text = null, map = null;
  edChange(q => {
    const roots = dtTree(q), at = after ? dtFindNode(roots, after) : null, ref = after || q.parts.filter(p => !p.parent).pop()?.label;
    const p = { label: NEW, marks: null, space: 150, meta: {} };
    if (at) at.list.splice(at.list.indexOf(at.n) + 1, 0, { p, kids: [] }); else roots.push({ p, kids: [] });
    q.parts.push(p);
    let n = edMaxId(q); const next = () => `o${++n}`;
    q.pieces[NEW] = dtNewPiece(q, ref, NEW, next);
    q.ms ||= {};
    q.ms[NEW] = dtNewRow(q, ref, NEW, next);
    text = q.pieces[NEW].objects[1].id;
    map = dtApply(q, roots);
  });
  const lbl = map.get(NEW);
  DT.open = lbl;
  ED.sels = []; ED.inside = null;
  txBegin({ fk: `q:${lbl}`, id: text }, null);
  $(`.ed-block[data-key="${lbl}"]`)?.scrollIntoView({ block: "center", behavior: smooth() });
  toast(`${label(lbl)} added: type what it asks`);
}
function dtRemove(key) {
  if (dtLeaves().length < 2 && dtLeaves().some(p => p.label === key)) return toast("A written question keeps one part at least");
  const was = label(key);
  ED.sels = []; ED.inside = null; ED.tbSel = null;
  edChange(q => { const roots = dtTree(q), at = dtFindNode(roots, key); at.list.splice(at.list.indexOf(at.n), 1); dtApply(q, roots); });
  toast(`${was} removed, its marking with it`, () => edUndo());
}
function dtMove(key, d) {                                   // a part before or after its neighbour (the labels follow)
  const roots = dtTree(ED.q), at = dtFindNode(roots, key), i = at.list.indexOf(at.n);
  if (i + d < 0 || i + d >= at.list.length) return;
  ED.sels = []; ED.inside = null; ED.tbSel = null;
  let map;
  edChange(q => { const r = dtTree(q), a = dtFindNode(r, key), k = a.list.indexOf(a.n); [a.list[k], a.list[k + d]] = [a.list[k + d], a.list[k]]; map = dtApply(q, r); });
  DT.open = map.get(key);
  toast(`Moved: it is ${label(map.get(key))} now`, () => edUndo());
}
const dtCanMove = (key, d) => { const at = dtFindNode(dtTree(ED.q), key); const i = at ? at.list.indexOf(at.n) : -1; return i >= 0 && i + d >= 0 && i + d < at.list.length; };

// ---------- the fields (the panel's cards and the page's chips share them) ----------
const DT_DEMAND = [["", "Routine or not?"], ["routine", "Routine"], ["non", "Non-routine"]];
const dtDemand = (q, key) => { const r = dtGet(q, key, "routine"); return r == null ? "" : r ? "routine" : "non"; };
function dtTopicOpts(cur) {
  const tax = ED.data.taxonomy, by = {};
  for (const [t, n] of Object.entries(tax.topics)) (by[t.split(".")[0]] ||= []).push([t, n]);
  return `<option value="">No topic</option>${Object.entries(by).map(([u, ts]) => `<optgroup label="${esc(tax.units[u] || u)}">${ts.map(([t, n]) => `<option value="${t}" ${t === cur ? "selected" : ""}>${esc(n)}</option>`).join("")}</optgroup>`).join("")}`;
}
const dtKindOpts = cur => `<option value="">No kind</option>${Object.entries(KINDS).map(([k, n]) => `<option value="${k}" ${k === cur ? "selected" : ""}>${esc(n)}</option>`).join("")}`;
const dtSelect = (f, key, opts, aria, cls = "") => `<span class="field select ${cls}"><select data-dt="${f}" data-k="${key}" aria-label="${esc(aria)}">${opts}</select>${icon("down", "caret")}</span>`;
const dtShort = t => (ED.data.taxonomy.topics[t] || t || "").split(/[:;]/)[0];
const dtSkillName = t => (ED.data.taxonomy.topics[t] || t).split(/ \/ | "| \(| design/)[0];   // ("Uncertainties", "Experimental", "Open-ended")
const dtWhose = key => key === "q" ? "the question" : label(key);
function dtMarksHtml(key, chip = false) {
  const p = dtPart(ED.q, key);
  return `<span class="stepper${chip ? " dt-chip dt-marks" : ""}">${iconbtn("minus", "One mark less", `data-dt-act="marks" data-k="${key}" data-d="-1" ${p.marks ? "" : "disabled"}`)}<output>${p.marks ? plural(p.marks, "mark") : "No marks"}</output>${iconbtn("plus", "One mark more", `data-dt-act="marks" data-k="${key}" data-d="1"`)}</span>`;
}
function dtSkillsHtml(key) {
  const on = dtGet(ED.q, key, "skills");
  return `<div class="chips dt-skills">${Object.keys(ED.data.taxonomy.topics).filter(dtIsSkill).map(t => `<button class="chip" data-dt-act="skill" data-k="${key}" data-v="${t}" aria-pressed="${on.includes(t)}" title="${esc(ED.data.taxonomy.topics[t])}">${esc(dtSkillName(t))}</button>`).join("")}</div>`;
}
const dtChallengingHtml = key => checkbox(`data-dt="challenging" data-k="${key}" ${dtGet(ED.q, key, "challenging") ? "checked" : ""}`, "Challenging: fewer than half of candidates get it right");
function dtRelsTags(key) {
  const rels = dtGet(ED.q, key, "formulas");
  return `<div class="chips dt-rels">${rels.map(r => `<span class="tag mono">${esc(r)}</span>`).join("")}${btn(rels.length ? "Change" : "Add", rels.length ? "edit" : "plus", { sm: true, kind: "ghost", attrs: `data-dt-act="rels" data-k="${key}"` })}</div>`;
}
function dtRelsPop(key) {                                   // the course's relationships, by unit, those used ticked; a search over them
  const on = dtGet(ED.q, key, "formulas"), all = { ...(on.length ? { "Used here": on } : {}), ...Object.fromEntries(Object.entries(ED.data.taxonomy.formulas || {}).map(([u, rs]) => [u, rs.filter(r => !on.includes(r))])) };
  return `<div class="dt-pop dt-relpop"><b class="dt-poph">Relationships used in ${esc(dtWhose(key))}</b>
    <label class="field search">${icon("search")}<input type="search" data-dt-find placeholder="Find one" aria-label="Find a relationship" autocomplete="off"></label>
    <div class="dt-rellist">${Object.entries(all).map(([u, rs]) => `<div class="dt-relgroup"><span class="dt-relunit">${esc(u)}</span>${rs.map(r =>
      `<label class="dt-rel" data-name="${esc(r.toLowerCase())}"><input type="checkbox" data-dt="rel" data-k="${key}" value="${esc(r)}" ${on.includes(r) ? "checked" : ""}><span class="mono">${esc(r)}</span></label>`).join("")}</div>`).join("")}</div>
    <div class="dt-popacts">${btn("Done", "check", { sm: true, kind: "primary", attrs: 'data-dt-act="close"' })}</div></div>`;
}
function dtDepsHtml(key) {                                  // the earlier parts it depends on, and what a paper prints for them
  const p = dtPart(ED.q, key), earlier = dtEarlier(ED.q, key), on = p.depends_on || [];
  if (!earlier.length) return `<p class="hint">The first part depends on no other.</p>`;
  return `<div class="chips dt-deps">${earlier.map(l => `<button class="chip" data-dt-act="dep" data-k="${key}" data-v="${l}" aria-pressed="${on.includes(l)}">${esc(label(l))}</button>`).join("")}</div>
    ${on.length ? `<label class="ed-fld dt-given"><span>When ${esc(on.map(label).join(" and "))} ${on.length > 1 ? "are" : "is"} left out of a paper, it prints</span>
      <textarea class="field" data-dt="given" data-k="${key}" rows="2" placeholder="The value it uses, as the paper would give it">${esc(dtGivenText(p.given))}</textarea>
      ${p.given?.length ? `<span class="dt-givenp">${dtRunsHtml(p.given)}</span>` : `<small class="hint">"^" raises to a space (m s^-2), "." between digits is the paper's decimal point.</small>`}</label>` : ""}`;
}
function dtActsHtml(key) {                                  // move, add after, remove
  return `<div class="ed-btnrow dt-acts">${iconbtn("up", "Move it up", `data-dt-act="move" data-k="${key}" data-d="-1" ${dtCanMove(key, -1) ? "" : "disabled"}`)}${iconbtn("down", "Move it down", `data-dt-act="move" data-k="${key}" data-d="1" ${dtCanMove(key, 1) ? "" : "disabled"}`)}
    ${btn("Add a part after it", "plus", { sm: true, attrs: `data-dt-act="add" data-k="${key}"` })}${btn("Remove", "trash", { sm: true, kind: "danger", attrs: `data-dt-act="remove" data-k="${key}"` })}</div>`;
}
function dtFieldsHtml(key) {                                // a marked part's fields, one under another (the panel)
  const q = ED.q, fld = (l, body) => `<div class="ed-fld"><span>${l}</span>${body}</div>`;
  return `${key === "q" ? "" : fld("Marks", dtMarksHtml(key))}
    ${fld("Topic", dtSelect("topic", key, dtTopicOpts(dtGet(q, key, "topic")), `Topic of ${dtWhose(key)}`))}
    ${fld("Skills it also tests", dtSkillsHtml(key))}
    ${fld("Kind", dtSelect("kind", key, dtKindOpts(dtGet(q, key, "kind")), `Kind of ${dtWhose(key)}`))}
    ${fld("Demand", `<div class="tabs ed-seg dt-demand" role="radiogroup">${DT_DEMAND.slice(1).map(([v, l]) => `<button role="radio" data-dt-act="demand" data-k="${key}" data-v="${v}" aria-checked="${dtDemand(q, key) === v}">${l}</button>`).join("")}</div>`)}
    ${dtChallengingHtml(key)}
    ${fld("Relationships used", dtRelsTags(key))}
    ${key === "q" ? "" : fld("Depends on", dtDepsHtml(key))}`;
}

// ---------- the panel's Question tab ----------
function dtOpenKey() {                                      // the part open in the panel: chosen, else the one last worked on, else the first
  const keys = dtKeys(), last = edSplit(ED.lastFk || "q:stem")[1];
  if (DT.open === "") return null;                          // (the open one closed)
  return keys.includes(DT.open) ? DT.open : keys.includes(last) ? last : keys[0];
}
function dtSummaryLine(key) {
  const q = ED.q, t = dtGet(q, key, "topic"), k = dtGet(q, key, "kind"), d = dtDemand(q, key), p = key === "q" ? null : dtPart(q, key);
  return [p ? (p.marks ? plural(p.marks, "mark") : "no marks") : "", t ? dtShort(t) : "no topic", k ? KINDS[k] : "", d === "non" ? "non-routine" : d ? "routine" : ""].filter(Boolean).join(" · ");
}
function edDetailsHtml() {
  const q = ED.q, tax = ED.data.taxonomy, mcq = q.type === "mcq", warn = dtWarnings(q), m = q.meta || {};
  const warns = warn.length ? `<div class="dt-warn">${icon("info")}<div><b>${warn.length === 1 ? "One thing" : `${warn.length} things`} to finish</b>${warn.map(w => `<button class="dt-wl" data-dt-act="go" data-k="${w.key}">${esc(w.text)}</button>`).join("")}</div></div>` : "";
  const answer = mcq ? `<div class="ed-fld"><span>The right answer</span><div class="answer-opts">${edLetters(q).map(l => `<button class="answer-opt" data-ed="answer" data-v="${l}" aria-checked="${q.answer === l}">${l}</button>`).join("")}</div></div>` : "";
  const spec = `<label class="ed-fld"><span>On the course</span><span class="field select"><select data-dt="spec">${[["yes", "On the current course"], ["partial", "Partly"], ["no", "Not on it"]].map(([v, l]) => `<option value="${v}" ${(m.in_spec || "yes") === v ? "selected" : ""}>${l}</option>`).join("")}</select>${icon("down", "caret")}</span></label>`;
  const summary = `<label class="ed-fld"><span>Summary</span><textarea class="field dt-summary" data-dt="summary" rows="3" placeholder="What it asks, in a line">${esc(m.summary_clean ?? m.summary ?? "")}</textarea><small class="hint">On its card in My questions, and what a search finds.</small></label>`;
  let parts;
  if (DT.mode === "page") parts = `<p class="hint dt-where">${icon("info")}${mcq ? "The question's topic, kind and the rest are in its bar on the page." : "Each part's marks, topic, kind and the rest are in its bar on the page, over the part."}</p>`;
  else if (mcq) parts = `<div class="dt-fields">${dtFieldsHtml("q")}</div>`;
  else {
    const open = dtOpenKey(), parents = new Set(q.parts.map(p => p.parent).filter(Boolean));
    parts = `<div class="ed-fld"><span>Parts</span></div><div class="dt-parts">${q.parts.filter(p => !parents.has(p.label)).map(p => {
      const on = p.label === open;
      return `<div class="dt-part" data-open="${on}"><button class="dt-phead" data-dt-act="open" data-k="${p.label}" aria-expanded="${on}"><b>${esc(label(p.label))}</b><span class="dim">${esc(dtSummaryLine(p.label))}</span>${icon("down", "chev")}</button>
        ${on ? `<div class="dt-pbody">${dtFieldsHtml(p.label)}${dtActsHtml(p.label)}</div>` : ""}</div>`;
    }).join("")}</div>${btn("Add a part", "plus", { sm: true, attrs: 'data-dt-act="add"' })}`;
  }
  return `<div class="ed-details">
    <div class="ed-phead"><b>This question</b><span class="dim">${esc(bkWhat())}</span></div>${warns}
    <dl class="details"><div><dt>Type</dt><dd>${mcq ? "Multiple choice" : "Written"}</dd></div>
      <div><dt>Marks</dt><dd>${plural(q.marks || 0, "mark")}</dd></div><div><dt>Unit</dt><dd>${esc(tax.units[m.unit] || "—")}</dd></div></dl>
    ${answer}${summary}${spec}${parts}
    ${ED.isNew ? "" : `<div class="ed-pacts">${btn("Show the original", "eye", { sm: true, attrs: 'data-ed="orig"' })}${edDirty() || ED.undo.length ? btn("Reset the whole question", "reset", { sm: true, attrs: 'data-ed="resetall"' }) : ""}</div>`}</div>`;
}

// ---------- the page: chips in each part's bar (round 5, "page") ----------
function dtBarHtml(key) {
  const plain = edPieceLabel(key), q = ED.q;
  if (DT.mode !== "page" || ED.showOrig) return plain;
  const k = key === "stem" ? (q.type === "mcq" ? "q" : null) : key, leaf = k === "q" || dtKeys(q).includes(k);
  if (!k) return plain;
  const name = `<b>${esc(key === "stem" ? "Question" : label(key))}</b>`;
  if (!leaf) return `${name}${iconbtn("more", `More about ${label(key)}`, `data-dt-act="more" data-k="${key}"`, "dt-chip dt-more")}`;
  const deps = k !== "q" && dtEarlier(q, k).length ? (dtPart(q, k).depends_on || []) : null;
  const rels = dtGet(q, k, "formulas");
  return `${name}${k === "q" ? "" : dtMarksHtml(k, true)}
    ${dtSelect("topic", k, dtTopicOpts(dtGet(q, k, "topic")), `Topic of ${dtWhose(k)}`, `dt-chip${dtGet(q, k, "topic") ? "" : " dt-unset"}`)}
    ${dtSelect("kind", k, dtKindOpts(dtGet(q, k, "kind")), `Kind of ${dtWhose(k)}`, `dt-chip${dtGet(q, k, "kind") ? "" : " dt-unset"}`)}
    ${dtSelect("demand", k, DT_DEMAND.map(([v, l]) => `<option value="${v}" ${dtDemand(q, k) === v ? "selected" : ""}>${l}</option>`).join(""), `Demand of ${dtWhose(k)}`, `dt-chip${dtDemand(q, k) ? "" : " dt-unset"}`)}
    <button class="dt-chip dt-btnchip${rels.length ? "" : " dt-unset"}" data-dt-act="rels" data-k="${k}" title="${esc(rels.join(", ") || "No relationships")}">${rels.length ? esc(rels.length > 2 ? `${rels.slice(0, 2).join(", ")} +${rels.length - 2}` : rels.join(", ")) : "Relationships"}</button>
    ${deps ? `<button class="dt-chip dt-btnchip${deps.length ? "" : " dt-unset"}" data-dt-act="deps" data-k="${k}">${deps.length ? `Uses ${esc(deps.map(label).join(", "))}` : "Depends on"}</button>` : ""}
    ${iconbtn("more", `More about ${dtWhose(k)}`, `data-dt-act="more" data-k="${k}"`, "dt-chip dt-more")}`;
}
function dtMorePop(key) {                                   // the bar's "more": skills, challenging, and (a part) moving it, adding after it, removing it
  const leaf = key === "q" || dtKeys().includes(key);
  return `<div class="dt-pop"><b class="dt-poph">${esc(key === "q" ? "The question" : label(key))}</b>
    ${leaf ? `<div class="ed-fld"><span>Skills it also tests</span>${dtSkillsHtml(key)}</div>${dtChallengingHtml(key)}` : ""}
    ${key === "q" ? "" : dtActsHtml(key)}</div>`;
}
const dtAddGap = () => DT.mode === "page" && ED.q.type !== "mcq" && !ED.showOrig ? html(`<button class="dt-addpart" data-dt-act="add">${icon("plus")}<span>Add a part</span></button>`).firstChild : null;

// ---------- the controls ----------
function dtPopAt(t, content) { const pop = edPop(t, content, "dt-popw"); pop.querySelector("input[data-dt-find]")?.focus(); }
document.addEventListener("click", ev => {
  const t = ev.target.closest("[data-dt-act]");
  if (!t || t.disabled) return;
  ev.preventDefault();
  const { dtAct: a, k, v, d } = t.dataset;
  if (a === "close") return edPopClose();
  if (a === "open") { DT.open = dtOpenKey() === k ? "" : k; return edPanels(); }
  if (a === "go") {                                         // a warning: its part shown (and open in the panel)
    DT.open = k;
    const b = $(`.ed-block[data-key="${k === "q" ? "stem" : k}"]`);
    b?.scrollIntoView({ block: "center", behavior: smooth() });
    return edPanels();
  }
  if (a === "marks") return edChange(q => dtSetMarks(q, k, +d), { merge: `marks:${k}` });
  if (a === "demand") return edChange(q => dtSet(q, k, "routine", dtDemand(q, k) === v ? null : v === "routine"));
  if (a === "skill") return edChange(q => { const s = dtGet(q, k, "skills"); dtSet(q, k, "skills", s.includes(v) ? s.filter(x => x !== v) : [...s, v]); });
  if (a === "dep") return edChange(q => { const p = dtPart(q, k), s = p.depends_on || []; p.depends_on = s.includes(v) ? s.filter(x => x !== v) : [...s, v].sort((x, y) => dtKeys(q).indexOf(x) - dtKeys(q).indexOf(y));
    if (!p.depends_on.length) { delete p.depends_on; delete p.given; } });
  if (a === "rels") return dtPopAt(t, dtRelsPop(k));
  if (a === "deps") return dtPopAt(t, `<div class="dt-pop"><b class="dt-poph">What ${esc(label(k))} depends on</b>${dtDepsHtml(k)}</div>`);
  if (a === "more") return dtPopAt(t, dtMorePop(k));
  edPopClose();
  if (a === "move") return dtMove(k, +d);
  if (a === "add") return dtAdd(k || null);
  if (a === "remove") return dtRemove(k);
});
document.addEventListener("change", ev => {
  const t = ev.target, f = t.dataset?.dt, k = t.dataset?.k;
  if (!f) return;
  if (f === "topic" || f === "kind") return edChange(q => dtSet(q, k, f, t.value || null));
  if (f === "demand") return edChange(q => dtSet(q, k, "routine", t.value ? t.value === "routine" : null));
  if (f === "challenging") return edChange(q => dtSet(q, k, "challenging", t.checked || null));
  if (f === "rel") return edChange(q => { const s = dtGet(q, k, "formulas"); dtSet(q, k, "formulas", t.checked ? [...s, t.value] : s.filter(x => x !== t.value)); });
  if (f === "summary") return edChange(q => { const v = t.value.trim(); q.meta.summary = v; q.meta.summary_clean = v; });
  if (f === "spec") return edChange(q => { q.meta.in_spec = t.value; });
  if (f === "given") return edChange(q => { const p = dtPart(q, k), runs = dtGivenRuns(t.value.trim()); if (runs.length) p.given = runs; else delete p.given; });
});
document.addEventListener("input", ev => {                  // (the relationships' search: the list narrowed as it is typed)
  const t = ev.target;
  if (!t.matches?.("[data-dt-find]")) return;
  const w = t.value.trim().toLowerCase();
  for (const el of $$(".dt-rel", t.closest(".dt-pop"))) el.hidden = !!w && !el.dataset.name.includes(w);
  for (const g of $$(".dt-relgroup", t.closest(".dt-pop"))) g.hidden = !$$(".dt-rel:not([hidden])", g).length;
});
