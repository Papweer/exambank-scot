// The question's details (docs/editor.md, "The question's details"), in the panel's Question tab: what is the question's (its
// summary, for its card and search; a multiple-choice question's answer), then a card for each marked part, the one last
// worked on open: its marks, topic and skills, kind, routine or not, challenging, the relationships used, the parts it
// depends on and what a paper prints for them when they are left out; the parts listed as an outline (a lead-in among
// them, its sub-parts under it). The parts' structure is changed on the page, by each part's caption over its piece: a
// grip to drag it elsewhere (its sub-parts with it), + (a part after it or a sub-part under it, each named by the label
// it will have) and ⋯ (moving it up or down, its details here, removing it). The fields are the bank's classification's (shared/classification/fields.md); a multiple-choice question is one
// marked part. The question's own topics, unit, kind, relationships, marks and demand follow from its parts'. Labels
// are always as printed ((a), (i), (A)), following the parts' order. What a question still lacks (dtWarnings: marks,
// a part's marking, an answer) is listed here, said on saving, and badged on its card in My questions.

const DT = { open: null };                                  // (the panel's open part: null, the one last worked on; "", none)

// ---------- a marked part's labels (key: its label, or "q" for a multiple-choice question) ----------
const dtLeaves = (q = ED.q) => q.type === "mcq" ? [] : (q.parts || []).filter(p => !q.parts.some(c => c.parent === p.label));
const dtKeys = (q = ED.q) => q.type === "mcq" ? ["q"] : dtLeaves(q).map(p => p.label);
const dtPart = (q, key) => q.parts?.find(p => p.label === key);
const dtIsSkill = t => t?.startsWith("SKILLS.");
function dtGet(q, key, f) {
  const m = key === "q" ? q.meta || {} : dtPart(q, key)?.meta || {};
  if (key === "q" && f === "topic") return (m.topics || []).find(t => !dtIsSkill(t)) ?? null;   // (a multiple-choice question's: its own)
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
function dtSetMarks(q, key, d) {                            // a part's marks, its marking piece's with them
  const p = dtPart(q, key);
  p.marks = Math.max(0, (p.marks || 0) + d) || null;
  if (q.ms?.[key]) q.ms[key].marks = p.marks == null ? "" : String(p.marks);
  dtDerive(q);
}
const dtEarlier = (q, key) => { const ks = dtKeys(q); return ks.slice(0, ks.indexOf(key)); };


// ---------- what is missing (the plan: marks, an answer, a part's marking) ----------
// whether objects hold something to read: a text, a picture or a figure, in a table's cells too (its lines, slots and
// empty cells are no marking: a new part's row)
const dtHolds = list => list.some(o => o.t === "text" || o.t === "img" || o.t === "group" ||
                                       o.t === "table" && o.cells.some(c => dtHolds(c.children || [])));
function dtWarnings(q = ED.q) {
  const out = [];
  if (q.type === "mcq") { if (!q.answer) out.push({ key: "q", text: "No right answer is chosen" }); return out; }
  for (const p of dtLeaves(q)) {
    if (!p.marks) out.push({ key: p.label, text: `${label(p.label)} has no marks` });
    const ms = q.ms?.[p.label];
    if (!ms || !dtHolds(ms.objects)) out.push({ key: p.label, text: `${label(p.label)}'s marking is empty` });
  }
  return out;
}

// ---------- the parts' structure: added, removed, moved ----------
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
    const lbl = parent ? `${parent}.${partName(depth, k)}` : partName(0, k);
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
  for (const r of Object.values(q.ms || {})) fix(r.objects);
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
function dtNewRow(q, ref, lbl, next) {                      // a part's marking piece: the grid the part before it is
  const rp = q.ms?.[ref] || Object.values(q.ms || {}).find(m => m.objects?.some(o => o.t === "table"));   // marked in
  const t = rp?.objects.find(o => o.t === "table"), h = 40;                                              // (its columns,
  if (!t) return { w: rp?.w ?? 510, h, marks: "", objects: [{ id: next(), t: "text", x: 6, y: 4, w: (rp?.w ?? 510) - 12, paras: [{ runs: [] }] }] };
  const col = k => t.cells.find(c => (c.children || []).some(o => o.t === "slot" && o.k === k));       // one empty row,
  const lab = col("label"), mk = col("marks"), ms = mk?.children.find(o => o.t === "slot" && o.k === "marks");   // its label
  const cells = t.cols.map((_, c) => ({ r: 0, c, children: [                                           // and marks)
    ...(lab && c === lab.c ? [{ id: next(), t: "slot", k: "label", part: lbl, x: 4.2, y: 3 }] : []),
    ...(mk && c === mk.c ? [{ id: next(), t: "slot", k: "marks", part: lbl, x: ms.x, y: 3 }] : []) ] }));
  return { w: rp.w, h, marks: "", objects: [{ id: next(), t: "table", x: t.x, y: 0, w: t.cols.reduce((a, b) => a + b, 0), cols: [...t.cols], rows: [h], cells }] };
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
function dtRemove(key) {                                   // (a lead-in: its sub-parts with it)
  if (!dtLeaves().some(p => p.label !== key && !p.label.startsWith(`${key}.`))) return toast("A written question keeps one part at least");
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
const dtDepth = key => key.split(".").length - 1;
const dtUp = key => key.includes(".") ? key.slice(0, key.lastIndexOf(".")) : null;
const dtAfterLabel = key => {                               // what + adds: a part after this one, a sub-part under it, as labelled
  const at = dtFindNode(dtTree(ED.q), key), up = dtUp(key);
  return `${up ? `${up}.` : ""}${partName(dtDepth(key), at.list.indexOf(at.n) + 1)}`;
};
const dtUnderLabel = key => `${key}.${partName(dtDepth(key) + 1, dtFindNode(dtTree(ED.q), key).n.kids.length)}`;
// the lead-ins with no piece of their own whose label a part's piece prints ((a) in "(a) (i) Calculate:")
function dtCarried(key) {
  const out = [], order = ED.q.parts.map(p => p.label);
  for (let a = dtUp(key); a && !ED.q.pieces[a] && order.find(l => l.startsWith(`${a}.`) && ED.q.pieces[l]) === key; a = dtUp(a)) out.push(a);
  return out;
}
function dtDropMarks(list, part) {                          // a part's marks slots taken out of a piece (its sub-part prints them now)
  for (let i = list.length - 1; i >= 0; i--) {
    const o = list[i];
    if (o.t === "slot" && o.k === "marks" && o.part === part) list.splice(i, 1);
    else for (const kids of o.children ? [o.children] : o.cells ? o.cells.map(c => c.children || []) : []) dtDropMarks(kids, part);
  }
}
function dtRetarget(x, from, to) {                          // every slot of one part's, anywhere in a marking, made another's
  if (Array.isArray(x)) return x.forEach(y => dtRetarget(y, from, to));
  if (!x || typeof x !== "object") return;
  if (x.t === "slot" && x.part === from) x.part = to;
  for (const v of Object.values(x)) if (v && typeof v === "object") dtRetarget(v, from, to);
}
// A sub-part at the end of a part's own, set where the question's parts at that depth are (else indented a step from
// it). A marked part getting its first becomes a lead-in: its marks, classification, answer space, what it depends on
// (and what depends on it) and its marking go to the sub-part, whose label and marks print in a piece of its own.
function dtAddUnder(key) {
  const NEW = "+new";
  let text = null, map = null;
  edChange(q => {
    const roots = dtTree(q), at = dtFindNode(roots, key), was = at.n.p, first = !at.n.kids.length, d = dtDepth(key);
    const p = { label: NEW, marks: null, space: 150, meta: {} };
    let n = edMaxId(q); const next = () => `o${++n}`;
    const like = q.parts.find(o => dtDepth(o.label) === d + 1 && q.pieces[o.label])?.label;
    q.pieces[NEW] = dtNewPiece(q, like || (first ? key : at.n.kids.at(-1).p.label), NEW, next);
    if (!like) {                                            // (none at its depth yet: a step in from the part's own)
      const [lb, tx] = q.pieces[NEW].objects, step = tx.x - lb.x;
      lb.x = tx.x; tx.x += step; tx.w = Math.round((tx.w - step) * 100) / 100;
    }
    q.ms ||= {};
    if (first) {
      for (const f of ["marks", "space", "meta", "depends_on", "given"]) if (was[f] != null) { p[f] = was[f]; delete was[f]; }
      was.marks = null;
      if (q.ms[key]) { q.ms[NEW] = q.ms[key]; delete q.ms[key]; dtRetarget(q.ms[NEW], key, NEW); }
      for (const o of q.parts) if (o.depends_on?.includes(key)) o.depends_on = o.depends_on.map(l => l === key ? NEW : l);
      if (q.pieces[key]) dtDropMarks(q.pieces[key].objects, key);
    }
    if (!q.ms[NEW]) q.ms[NEW] = dtNewRow(q, key, NEW, next);
    at.n.kids.push({ p, kids: [] });
    q.parts.push(p);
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
function dtMoveTo(key, to, where) {                         // a part (its sub-parts with it) dropped before or after another, or first under it
  ED.sels = []; ED.inside = null; ED.tbSel = null;
  let map;
  edChange(q => {
    const r = dtTree(q), a = dtFindNode(r, key);
    a.list.splice(a.list.indexOf(a.n), 1);
    const b = dtFindNode(r, to);
    if (where === "into") b.n.kids.unshift(a.n); else b.list.splice(b.list.indexOf(b.n) + (where === "after" ? 1 : 0), 0, a.n);
    map = dtApply(q, r);
  });
  DT.open = map.get(key);
  toast(`Moved: it is ${label(map.get(key))} now`, () => edUndo());
}

// ---------- the fields (each part's card in the panel) ----------
const dtDemand = (q, key) => { const r = dtGet(q, key, "routine"); return r == null ? "" : r ? "routine" : "non"; };
function dtTopicOpts(cur) {
  const by = {};
  for (const [t, n] of Object.entries(C.tax.topics)) (by[unitOfTopic(t)] ||= []).push([t, n]);
  return `<option value="">No topic</option>${Object.entries(by).map(([u, ts]) => `<optgroup label="${esc(C.tax.units[u] || u)}">${ts.map(([t, n]) => `<option value="${t}" ${t === cur ? "selected" : ""}>${esc(n)}</option>`).join("")}</optgroup>`).join("")}`;
}
const dtKindOpts = cur => `<option value="">No kind</option>${(C.tax.kinds || []).map(k => `<option value="${k}" ${k === cur ? "selected" : ""}>${esc(kindName(k))}</option>`).join("")}`;
const dtSelect = (f, key, opts, aria) => `<span class="field select"><select data-dt="${f}" data-k="${key}" aria-label="${esc(aria)}">${opts}</select>${icon("down", "caret")}</span>`;
const dtSkillName = t => topicName(t).split(/ \/ | "| \(| design/)[0];   // ("Uncertainties", "Experimental", "Open-ended")
const dtWhose = key => key === "q" ? "the question" : label(key);
function dtMarksHtml(key) {
  const p = dtPart(ED.q, key);
  return `<span class="stepper">${iconbtn("minus", "One mark less", `data-dt-act="marks" data-k="${key}" data-d="-1" ${p.marks ? "" : "disabled"}`)}<output>${p.marks ? plural(p.marks, "mark") : "No marks"}</output>${iconbtn("plus", "One mark more", `data-dt-act="marks" data-k="${key}" data-d="1"`)}</span>`;
}
function dtSkillsHtml(key) {
  const on = dtGet(ED.q, key, "skills");
  return `<div class="chips dt-skills">${Object.keys(C.tax.topics).filter(dtIsSkill).map(t => `<button class="chip" data-dt-act="skill" data-k="${key}" data-v="${t}" aria-pressed="${on.includes(t)}" title="${esc(topicName(t))}">${esc(dtSkillName(t))}</button>`).join("")}</div>`;
}
const dtChallengingHtml = key => checkbox(`data-dt="challenging" data-k="${key}" ${dtGet(ED.q, key, "challenging") ? "checked" : ""}`, "Challenging: fewer than half of candidates get it right");
function dtRelsTags(key) {
  const rels = dtGet(ED.q, key, "formulas");
  return `<div class="chips dt-rels">${rels.map(r => `<span class="tag mono">${esc(r)}</span>`).join("")}${btn(rels.length ? "Change" : "Add", rels.length ? "edit" : "plus", { sm: true, kind: "ghost", attrs: `data-dt-act="rels" data-k="${key}"` })}</div>`;
}
function dtRelsPop(key) {                                   // the course's relationships, by unit, those used ticked; a search over them
  const on = dtGet(ED.q, key, "formulas"), all = { ...(on.length ? { "Used here": on } : {}), ...Object.fromEntries(Object.entries(C.tax.formulas || {}).map(([u, rs]) => [u, rs.filter(r => !on.includes(r))])) };
  return `<div class="dt-pop dt-relpop"><b class="ed-poph">${C.profile.rels.used} in ${esc(dtWhose(key))}</b>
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
      <textarea class="field" data-dt="given" data-k="${key}" rows="2" placeholder="The value it uses, as the paper would give it">${esc(runsText(p.given))}</textarea>
      ${p.given?.length ? `<span class="dt-givenp">${runsHtml(p.given)}</span>` : `<small class="hint">"^" raises to a space (m s^-2), "." between digits is the paper's decimal point.</small>`}</label>` : ""}`;
}
// ---------- a part's caption on the page (editor.js's edPieceLabel): its grip, + and ⋯ ----------
const dtTools = key => !ED.showOrig && key !== "stem" && ED.q.type !== "mcq";
const dtPieceGrip = key => dtTools(key) ? `<button class="ed-pgrip" data-k="${key}" title="Drag to move ${label(key)} (its sub-parts with it)" aria-label="Move ${label(key)}">${icon("grip")}</button>` : "";
const dtPieceTools = key => dtTools(key) ? `<span class="grow"></span>${iconbtn("plus", `Add a part after ${label(key)} or under it`, `data-dt-act="addmenu" data-k="${key}" aria-haspopup="true"`, "ed-ptool")}${
  iconbtn("more", `${label(key)}: move it, its details, remove it`, `data-dt-act="partmenu" data-k="${key}" aria-haspopup="true"`, "ed-ptool")}` : "";
function dtAddPop(key) {                                    // + : a part after it (or after a part it is under), a sub-part under it (three levels at most)
  const rows = [];
  for (let k = key; k; k = dtUp(k)) rows.push(bdItem(`data-dt-act="add" data-k="${k}"`, `${label(dtAfterLabel(k))} after ${label(k)}`, "plus"));
  if (dtDepth(key) < 2) rows.splice(1, 0, bdItem(`data-dt-act="addunder" data-k="${key}"`, `${label(dtUnderLabel(key))} under ${label(key)}`, "plus"));
  return `<div class="pop-list">${rows.join("")}</div>`;
}
function dtPartPop(key) {                                   // ⋯ : the part (and a lead-in whose label its piece prints) moved, its details, removed
  const whose = [key, ...dtCarried(key)];
  return `<div class="pop-list">${whose.map(k => bdItem(`data-dt-act="move" data-k="${k}" data-d="-1"`, `Move ${label(k)} up`, "up", { ok: dtCanMove(k, -1) })
      + bdItem(`data-dt-act="move" data-k="${k}" data-d="1"`, `Move ${label(k)} down`, "down", { ok: dtCanMove(k, 1) })).join("")}
    <div class="pop-sep">${bdItem(`data-dt-act="details" data-k="${key}"`, `${label(key)}'s details`, "sliders")}</div>
    <div class="pop-sep">${whose.map(k => bdItem(`data-dt-act="remove" data-k="${k}"`, `Remove ${label(k)}`, "trash", { danger: true })).join("")}</div></div>`;
}
function dtFieldsHtml(key) {                                // a marked part's fields, one under another (the panel; skills and
                                                           // relationships where the course has them: none in Computing Science)
  const q = ED.q, fld = (l, body) => `<div class="ed-fld"><span>${l}</span>${body}</div>`;
  return `${key === "q" ? "" : fld("Marks", dtMarksHtml(key))}
    ${fld("Topic", dtSelect("topic", key, dtTopicOpts(dtGet(q, key, "topic")), `Topic of ${dtWhose(key)}`))}
    ${Object.keys(C.tax.topics).some(t => t.startsWith("SKILLS.")) ? fld("Skills it also tests", dtSkillsHtml(key)) : ""}
    ${fld("Kind", dtSelect("kind", key, dtKindOpts(dtGet(q, key, "kind")), `Kind of ${dtWhose(key)}`))}
    ${fld("Demand", `<div class="tabs ed-seg dt-demand" role="radiogroup">${Object.entries(DEMAND_NAMES).map(([v, l]) => `<button role="radio" data-dt-act="demand" data-k="${key}" data-v="${v}" aria-checked="${dtDemand(q, key) === v}">${l}</button>`).join("")}</div>`)}
    ${dtChallengingHtml(key)}
    ${Object.keys(C.tax.formulas || {}).length ? fld(C.profile.rels.used, dtRelsTags(key)) : ""}
    ${key === "q" ? "" : fld("Depends on", dtDepsHtml(key))}`;
}

// ---------- the panel's Question tab ----------
function dtOpenKey() {                                      // the part open in the panel: chosen, else the one last worked on, else the first
  const keys = dtKeys(), last = edSplit(ED.lastFk || "q:stem")[1];
  if (DT.open === "") return null;                          // (the open one closed)
  return ED.q.parts?.some(p => p.label === DT.open) ? DT.open : keys.includes(last) ? last : keys[0];   // (a lead-in too, chosen)
}
function dtSummaryLine(key) {
  const q = ED.q, t = dtGet(q, key, "topic"), k = dtGet(q, key, "kind"), d = dtDemand(q, key), p = key === "q" ? null : dtPart(q, key);
  return [p ? (p.marks ? plural(p.marks, "mark") : "no marks") : "", t ? shortTopic(t) : "no topic", k ? kindName(k) : "", d === "non" ? "non-routine" : d ? "routine" : ""].filter(Boolean).join(" · ");
}
function edDetailsHtml() {
  const q = ED.q, mcq = q.type === "mcq", warn = dtWarnings(q), m = q.meta || {};
  const warns = warn.length ? `<div class="dt-warn">${icon("info")}<div><b>${warn.length === 1 ? "One thing" : `${warn.length} things`} to finish</b>${warn.map(w => `<button class="dt-wl" data-dt-act="go" data-k="${w.key}">${esc(w.text)}</button>`).join("")}</div></div>` : "";
  const answer = mcq ? `<div class="ed-fld"><span>The right answer</span><div class="answer-opts">${edLetters(q).map(l => `<button class="answer-opt" data-ed="answer" data-v="${l}" aria-checked="${q.answer === l}">${l}</button>`).join("")}</div></div>` : "";
  const summary = `<label class="ed-fld"><span>Summary</span><textarea class="field dt-summary" data-dt="summary" rows="3" placeholder="What it asks, in a line">${esc(m.summary ?? "")}</textarea><small class="hint">On its card in My questions, and what a search finds.</small></label>`;
  let parts;
  if (mcq) parts = `<div class="dt-fields">${dtFieldsHtml("q")}</div>`;
  else {
    const open = dtOpenKey(), parents = new Set(q.parts.map(p => p.parent).filter(Boolean));
    parts = `<div class="ed-fld"><span>Parts</span></div><div class="dt-parts">${q.parts.map(p => {
      const on = p.label === open, lead = parents.has(p.label);
      return `<div class="dt-part" data-k="${p.label}" data-open="${on}" style="--depth: ${dtDepth(p.label)}">
        <button class="dt-phead" data-dt-act="open" data-k="${p.label}" aria-expanded="${on}"><b>${esc(label(p.label))}</b><span class="dim">${lead ? "lead-in" : esc(dtSummaryLine(p.label))}</span>${icon("down", "chev")}</button>
        ${on ? `<div class="dt-pbody">${lead ? `<p class="hint">A lead-in: its sub-parts carry the marks.</p>` : dtFieldsHtml(p.label)}</div>` : ""}</div>`;
    }).join("")}</div><p class="hint">Add, move or remove a part from its caption on the page: + and ⋯, or drag it by its grip.</p>`;
  }
  return `<div class="ed-details">
    <div class="ed-phead"><b>This question</b><span class="dim">${esc(edWhat())}</span></div>${warns}
    <dl class="details">${oneSection() ? "" : `<div><dt>${sectionHead()}</dt><dd>${sectionName(C.byId[q.id] || q)}</dd></div>`}
      <div><dt>Marks</dt><dd>${plural(q.marks || 0, "mark")}</dd></div><div><dt>Unit</dt><dd>${esc(C.tax.units[m.unit] || "—")}</dd></div></dl>
    ${answer}${summary}${parts}
    ${ED.isNew ? "" : `<div class="ed-pacts">${btn("Show the original", "eye", { sm: true, attrs: 'data-ed="orig"' })}${edDirty() || ED.undo.length ? btn("Reset the whole question", "reset", { sm: true, attrs: 'data-ed="resetall"' }) : ""}</div>`}</div>`;
}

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
  if (a === "addmenu") return dtPopAt(t, dtAddPop(k));
  if (a === "partmenu") return dtPopAt(t, dtPartPop(k));
  edPopClose();
  if (a === "details") {                                    // (the panel's Question tab, the part open and in view)
    DT.open = k;
    if (!ED.drawer && getComputedStyle($(".ea-side")).position === "fixed") edDrawer(true);   // (a narrow screen: the panel over the page)
    edSideTab("question");
    return $(`.dt-part[data-k="${k}"]`)?.scrollIntoView({ block: "nearest", behavior: smooth() });
  }
  if (a === "move") return dtMove(k, +d);
  if (a === "add") return dtAdd(k || null);
  if (a === "addunder") return dtAddUnder(k);
  if (a === "remove") return dtRemove(k);
});
document.addEventListener("change", ev => {
  const t = ev.target, f = t.dataset?.dt, k = t.dataset?.k;
  if (!f) return;
  if (f === "topic" || f === "kind") return edChange(q => dtSet(q, k, f, t.value || null));
  if (f === "challenging") return edChange(q => dtSet(q, k, "challenging", t.checked || null));
  if (f === "rel") return edChange(q => { const s = dtGet(q, k, "formulas"); dtSet(q, k, "formulas", t.checked ? [...s, t.value] : s.filter(x => x !== t.value)); });
  if (f === "summary") return edChange(q => { (q.meta ||= {}).summary = t.value.trim(); });
  if (f === "given") return edChange(q => { const p = dtPart(q, k), runs = textRuns(t.value.trim(), txUsesMiddleDot()); if (runs.length) p.given = runs; else delete p.given; });
});
document.addEventListener("input", ev => {                  // (the relationships' search: the list narrowed as it is typed)
  const t = ev.target;
  if (!t.matches?.("[data-dt-find]")) return;
  const w = t.value.trim().toLowerCase();
  for (const el of $$(".dt-rel", t.closest(".dt-pop"))) el.hidden = !!w && !el.dataset.name.includes(w);
  for (const g of $$(".dt-relgroup", t.closest(".dt-pop"))) g.hidden = !$$(".dt-rel:not([hidden])", g).length;
});

// ---------- a part dragged by the grip on its caption (mouse, pen or touch), its sub-parts' pieces with it: a line shows
// where it goes. On a lead-in's lower half it goes first under it; elsewhere before or after the part pointed at (a
// marking: after its part); never into itself. Near the window's top or foot the page scrolls ----------
let dtDrag = null;
const dtDropShown = () => { for (const b of $$(".ed-block.drop-before, .ed-block.drop-after")) b.classList.remove("drop-before", "drop-after"); };
function dtDragAt(x, y) {
  dtDropShown();
  let b = document.elementFromPoint(x, y)?.closest(".ed-block"), low = null;
  if (b?.classList.contains("ed-msblock")) { do b = b.previousElementSibling; while (b && !b.dataset.key); low = true; }
  const k = b?.dataset.key, key = dtDrag.key;
  if (!k || k === "stem" || k === key || k.startsWith(`${key}.`)) { dtDrag.to = null; return; }
  if (low == null) { const r = b.getBoundingClientRect(); low = y > r.top + r.height / 2; }
  b.classList.add(low ? "drop-after" : "drop-before");
  dtDrag.to = { k, where: !low ? "before" : ED.q.parts.some(p => p.parent === k) ? "into" : "after" };
}
document.addEventListener("pointerdown", ev => {
  const g = ev.target.closest?.(".ed-pgrip");
  if (!g || ev.button > 0) return;
  ev.preventDefault();
  edPopClose();
  const key = g.dataset.k;
  dtDrag = { key, to: null, y: ev.clientY, x: ev.clientX, blocks: $$(".ed-block[data-key]").filter(b => b.dataset.key === key || b.dataset.key.startsWith(`${key}.`)) };
  for (const b of dtDrag.blocks) b.classList.add("dragging");
  g.setPointerCapture?.(ev.pointerId);
  dtDrag.timer = setInterval(() => {                        // (near an edge, the page scrolls on, the place found again)
    const d = dtDrag.y < 90 ? -14 : dtDrag.y > innerHeight - 60 ? 14 : 0;
    if (d) { window.scrollBy(0, d); dtDragAt(dtDrag.x, dtDrag.y); }
  }, 30);
});
document.addEventListener("pointermove", ev => {
  if (!dtDrag) return;
  Object.assign(dtDrag, { x: ev.clientX, y: ev.clientY });
  dtDragAt(ev.clientX, ev.clientY);
});
const dtDragEnd = ev => {
  if (!dtDrag) return;
  const { key, to, blocks, timer } = dtDrag;
  dtDrag = null;
  clearInterval(timer);
  for (const b of blocks) b.classList.remove("dragging");
  dtDropShown();
  if (to && ev.type === "pointerup") dtMoveTo(key, to.k, to.where);
};
document.addEventListener("pointerup", dtDragEnd);
document.addEventListener("pointercancel", dtDragEnd);
