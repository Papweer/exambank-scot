// Your own questions, kept in this browser (IndexedDB, with the builder's papers: paper.js): copies of the bank's
// questions and questions made from scratch, each course's its own (docs/site/editor.md). One of yours is a question in the bank's format
// (origin "local", created and modified; a copy's derived_from: the bank question's id and version), its drawings
// and pictures inside it as data URLs, so it stays as it is whatever happens to the bank's; with it, its last 10
// saved versions. What the editor has not saved yet is kept as a draft. Everything is read once, when the site
// starts (bkLoad), and kept in memory; each change is written at once.
// For the course shown, yours are index entries as the bank's are (C.byId, C.q, C.search; C.mine, newest first), so a
// question's page, Browse (its "Your own questions" filter), Practice and the builder take them as they take the
// bank's. While on the page their drawings are object URLs (bkShort); kept, data URLs again (bkPortable).
// Files: a bank file ({format, kind: "bank", course, questions, assets}) holds yours, to download as a backup or to
// share, and to import (a question whose id is taken by a different one comes in as a new one).

const BK_DB = "question-bank", BK_VERSIONS = 10;
// Practice's past sets (practice.js) are a database of their own, so adding them asked no upgrade of question-bank: an
// upgrade waits for every tab still open on the old version to close
const BK_SETS_DB = "practice-sets";
const BK = { db: null, setsDb: null, recs: new Map(), drafts: new Map(), papers: new Map(), sets: new Map(), toData: new Map(), toUrl: new Map(), writing: new Map() };
                                                           // recs: id -> {q, versions}; papers: course -> {course, papers, hand} (paper.js);
                                                           // sets: "course/id" -> {key, course, id, run} (practice.js); writing: "store key" -> writes not ended

// ---------- the database ----------
const bkReq = r => new Promise((ok, fail) => { r.onsuccess = () => ok(r.result); r.onerror = () => fail(r.error); });
async function bkLoad() {                                  // (no IndexedDB, as in some private windows: kept for this visit only)
  await Promise.all([bkLoadBank(), bkLoadSets()]);
}
async function bkLoadSets() {
  try {
    const open = indexedDB.open(BK_SETS_DB, 1);
    open.onupgradeneeded = () => open.result.createObjectStore("sets", { keyPath: "key" });
    BK.setsDb = await bkReq(open);
    BK.setsDb.onversionchange = () => { BK.setsDb.close(); BK.setsDb = null; };   // (a later version's tab upgrading it: never kept waiting by this one)
    for (const rec of await bkReq(BK.setsDb.transaction("sets").objectStore("sets").getAll())) BK.sets.set(rec.key, rec);
  } catch { BK.setsDb = null; }
}
async function bkLoadBank() {
  try {
    const open = indexedDB.open(BK_DB, 2);
    open.onupgradeneeded = () => {                         // (the stores a database lacks)
      for (const [name, opts] of [["questions", { keyPath: "q.id" }], ["drafts"], ["papers", { keyPath: "course" }]])
        if (!open.result.objectStoreNames.contains(name)) open.result.createObjectStore(name, opts);
    };
    BK.db = await bkReq(open);
    const tx = BK.db.transaction(["questions", "drafts", "papers"]), drafts = tx.objectStore("drafts");
    const [recs, keys, values, papers] = await Promise.all([bkReq(tx.objectStore("questions").getAll()), bkReq(drafts.getAllKeys()), bkReq(drafts.getAll()),
                                                            bkReq(tx.objectStore("papers").getAll())]);
    for (const rec of recs) BK.recs.set(rec.q.id, rec);
    keys.forEach((k, i) => BK.drafts.set(k, values[i]));
    for (const rec of papers) BK.papers.set(rec.course, rec);
  } catch { BK.db = null; }
  if (BK.db) for (const [store, key, value] of Object.values(bkLeft())) {   // (what was kept as a page was left: bkLeave)
    const map = store === "papers" ? BK.papers : BK.drafts;
    if (value == null) map.delete(key); else map.set(key, value);
    bkWriteLeft(store, key, value, true);
  }
}
// A change written (fn gets the store) -> whether it was kept. A failure is said once a visit, unless the
// caller says it (quiet); what was kept is told to the site's other tabs (key: the record written; bkHeard)
let bkWarned = false;
const bkDbOf = store => store === "sets" ? BK.setsDb : BK.db;
function bkWrite(store, fn, { key = null, quiet = false } = {}) {
  const db = bkDbOf(store);
  if (!db) return Promise.resolve(false);
  const name = `${store} ${key}`, began = Date.now();
  if (key != null) BK.writing.set(name, (BK.writing.get(name) || 0) + 1);
  return new Promise(ok => {
    let over = false;
    const ended = () => { const n = BK.writing.get(name) - 1; if (n) BK.writing.set(name, n); else BK.writing.delete(name); };
    const failed = ev => {                                  // (an abort comes after its error: said once)
      ev?.preventDefault?.();
      if (over) return;
      over = true;
      if (key != null) ended();
      if (!quiet && !bkWarned) { bkWarned = true; toast("Saving failed. The browser's storage may be full. Download a backup from My library before you close the tab to keep your changes."); }
      ok(false);
    };
    try {
      const tx = db.transaction(store, "readwrite");
      fn(tx.objectStore(store));
      tx.oncomplete = () => { ok(true); if (key != null) { ended(); bkLeftDone(name, began); bkChannel?.postMessage({ store, key }); } };
      tx.onerror = tx.onabort = failed;
    } catch { failed(); }
  });
}
// Leaving the page: a write begun as it goes (pagehide) never ends, in Firefox as in Chromium, so what is kept then is
// handed to localStorage as well, which writes at once, and put in the database at the next start (bkLoad). A later
// write of the same record, from any tab, ends it. A value null: the record deleted
const BK_LEFT = "qb-left";
const bkLeft = () => { try { return JSON.parse(localStorage.getItem(BK_LEFT)) || {}; } catch { return {}; } };   // name -> [store, key, value, at]
function bkLeave(store, key, value) {
  const left = bkLeft();
  left[`${store} ${key}`] = [store, key, value, Date.now()];
  try { localStorage.setItem(BK_LEFT, JSON.stringify(left)); } catch {}   // (too big for it: only the database's write)
  return bkWriteLeft(store, key, value);
}
const bkWriteLeft = (store, key, value, quiet = false) => bkWrite(store, s => value == null ? s.delete(key) : s.keyPath ? s.put(value) : s.put(value, key), { key, quiet });
function bkLeftDone(name, began) {                          // (a write begun after it was left: it in the database)
  try { if (localStorage.getItem(BK_LEFT) == null) return; } catch { return; }
  const left = bkLeft();
  if (!(left[name]?.[3] < began)) return;
  delete left[name];
  try { Object.keys(left).length ? localStorage.setItem(BK_LEFT, JSON.stringify(left)) : localStorage.removeItem(BK_LEFT); } catch {}
}
// The site's other tabs: a record one of them kept is read again here, so each tab's questions, saved papers, past sets
// and backups are the stored ones
const bkChannel = typeof BroadcastChannel === "function" ? new BroadcastChannel(BK_DB) : null;
if (bkChannel) bkChannel.onmessage = async ({ data }) => {
  const { store, key } = data || {};
  const db = bkDbOf(store);
  if (!db || !["questions", "papers", "sets"].includes(store)) return;
  const rec = await bkReq(db.transaction(store).objectStore(store).get(key)).catch(() => undefined);
  if (store === "sets") return prSetHeard(key, rec);
  if (store === "questions" && !rec && state.page === "edit" && typeof ED !== "undefined" && ED.id === key) return toast("This question was deleted in another tab. Save to keep it.", null, "", true);   // (the one being edited here stays; ED: edit.js, once loaded)
  if (store === "questions") { if (rec) BK.recs.set(key, rec); else BK.recs.delete(key); bkSync(key); }
  else bdPapersHeard(key, rec);
  if (state.page === "library") redraw();
};
const bkPutRec = (rec, quiet = false) => { BK.recs.set(rec.q.id, rec); bkSync(rec.q.id); return bkWrite("questions", s => s.put(rec), { key: rec.q.id, quiet }); };
const bkDelRec = id => { BK.recs.delete(id); bkSync(id); return bkWrite("questions", s => s.delete(id), { key: id }); };
// A question known by its course and its id: a bank question's id is only its course's own (modern_2026_p1_q2 in each),
// so by the id alone one course's draft came back in another's question. A draft's course is always given, never C's:
// it is written as the editor is left, while the next course may be loading
const bkQuestionKey = (id, course) => `${course}/${id}`;
function bkDraft(id, course) { return BK.drafts.get(bkQuestionKey(id, course)) || null; }
function bkSetDraft(id, course, draft, leaving = false) { const key = bkQuestionKey(id, course); BK.drafts.set(key, draft); return leaving ? bkLeave("drafts", key, draft) : bkWrite("drafts", s => s.put(draft, key), { key }); }
function bkDropDraft(id, course, leaving = false) { const key = bkQuestionKey(id, course); if (!BK.drafts.delete(key) && !(leaving && BK.writing.has(`drafts ${key}`))) return Promise.resolve(true); return leaving ? bkLeave("drafts", key, null) : bkWrite("drafts", s => s.delete(key), { key }); }
// The browser asked to keep this site's storage only from a Save button (the maintainer, 2026-11-05: the whole site), a
// question's or a paper's, and on restoring a backup: the browser asks once, later calls answered at once
const bkKeep = () => navigator.storage?.persist?.().catch(() => false);

// ---------- drawings and pictures: object URLs on the page, data URLs kept ----------
function bkUrlOf(data) {                                    // a data URL as an object URL (the same one each time)
  let url = BK.toUrl.get(data);
  if (!url) {
    const [head, body] = data.split(","), bytes = /;base64$/.test(head) ? Uint8Array.from(atob(body), c => c.charCodeAt(0)) : new TextEncoder().encode(decodeURIComponent(body));
    url = URL.createObjectURL(new Blob([bytes], { type: head.slice(5).replace(/;.*$/, "") }));
    BK.toUrl.set(data, url); BK.toData.set(url, data);
  }
  return url;
}
async function bkDataOf(url) {                              // an object URL's file as a data URL (the bank's drawings: fetched once)
  if (!BK.toData.has(url)) {
    const blob = await fetch(url).then(r => r.blob());
    const data = await new Promise((ok, fail) => { const r = new FileReader(); r.onload = () => ok(r.result); r.onerror = () => fail(r.error); r.readAsDataURL(blob); });
    BK.toData.set(url, data); BK.toUrl.set(data, url);
  }
  return BK.toData.get(url);
}
function bkImages(q) {                                      // every picture and drawing in a question
  const out = [];
  const walk = list => { for (const o of list || []) { if (o.t === "img") out.push(o); walk(o.children); for (const c of o.cells || []) walk(c.children); } };
  for (const p of Object.values(q.pieces || {})) walk(p.objects);
  for (const p of Object.values(q.ms || {})) walk(p.objects);
  return out;
}
function bkShort(q) { for (const o of bkImages(q)) if (o.src.startsWith("data:")) o.src = bkUrlOf(o.src); return q; }
async function bkLink(q) {                                  // a bank question's drawings known by their data URLs: a copy of one shows
  for (const o of bkImages(q)) if (o.src.startsWith("blob:")) await bkDataOf(o.src).catch(() => {});   //  them by the bank's own URLs
}
async function bkPortable(q) {
  for (const o of bkImages(q)) if (o.src.startsWith("blob:")) await bkDataOf(o.src);
  return bkPortableNow(q);
}
function bkPortableNow(q) {                                 // (its formulas drawing their own glyphs, not the course's sheet's) -> q,
  const imgs = bkImages(q).filter(o => o.src.startsWith("blob:"));   //  or null with a picture's data not fetched yet
  if (imgs.some(o => !BK.toData.has(o.src))) return null;
  for (const o of imgs) o.src = BK.toData.get(o.src);
  for (const m of Object.values(q.maths || {})) if (m.svg) m.svg = CORE.maths.inlineGlyphs(m.svg);
  return q;
}

// ---------- yours as the course's entries ----------
// a question's words, as the bank's search text reads (plainText, docs/converter/5_assembly.md), but for its formulas: a run
// holds its own spaces, so runs meet as printed and only a line's end or a tab adds one; a number raised on a number is a power
const bkRuns = runs => runs.reduce((out, r, k) => {
  if (r.lb || r.br || r.tab) return `${out} `;
  const power = r.sup && !runs[k - 1]?.sup && !runs[k - 1]?.sub && /\p{Nd}$/u.test(out) && /^[\p{Nd}+\-−–]/u.test(r.s);
  return `${out}${power ? "^" : ""}${r.s || ""}`;
}, "");
const bkWords = q => Object.values(q.pieces || {}).flatMap(p => p.objects || []).flatMap(function words(o) {
  return o.t === "text" ? o.paras.map(p => bkRuns(p.runs)) : (o.children || o.cells?.flatMap(c => c.children || []) || []).flatMap(words);
}).join(" ").replace(/[︀-️]/g, "").replace(/\s+/g, " ").trim();   // (a sign's second width, "90°" + U+FE00, found as typed)
// the faces its page draws it in, read as build.py faces_of reads the site's, each with every character it draws in that
// face (a face's files are fetched as those need: app.js faces)
function bkFaces(q) {
  const found = {}, add = (family, b, i, s = "") => { const k = `${family}${b ? " b" : ""}${i ? " i" : ""}`; found[k] = (found[k] || "") + s; };
  (function walk(o) {
    if (Array.isArray(o)) return o.forEach(walk);
    if (!o || typeof o !== "object") return;
    if (o.t === "slot") {                                    // (as fillSlots fills them: the number bold where not printed
      if (o.k === "num") add(o.font || "font", o.b ?? 1, 0); //  otherwise, a label italic where printed so, marks bold)
      else if (o.k === "label" || o.k === "key") add("font", 0, o.k === "label" && o.i);
      else if (o.k === "marks") add("font", 1, 0);
    }
    for (const [k, v] of Object.entries(o)) if (k === "runs" && Array.isArray(v)) for (const r of v) add(r.font || "font", r.b, r.i, r.s || ""); else walk(v);
  })(q.pieces || {});
  return Object.fromEntries(Object.entries(found).map(([k, s]) => [k, [...new Set(s)].sort().join("")]));
}
function bkEntry(q) {                                       // an index entry, as the bank's (site/build.py makes theirs): what its pages need
  const m = q.meta || {}, created = new Date(q.created), bank = C?.byId[q.derived_from?.id], srcs = Object.keys(q.pieces || {}).filter(k => k.startsWith("source:"));
  const parts = (q.parts || []).map(p => ({ label: p.label, parent: p.parent ?? null, marks: p.marks ?? null, topic: p.meta?.topic ?? null,
    skills: p.meta?.skills || [], kind: p.meta?.kind ?? null, formulas: p.meta?.formulas || [], routine: p.meta?.routine ?? null, challenging: p.meta?.challenging ?? null,
    ...(p.meta?.material ? { material: p.meta.material } : {}), depends_on: p.depends_on || [], given: p.given ?? null }));
  return { id: q.id, local: true, from: q.derived_from?.id ?? null, modified: q.modified,
           source: q.source || { paper: `local_${created.getFullYear()}`, section: "", q: 1, label: "" }, type: q.type, marks: q.marks || 0,
           section: q.section ?? C?.byId[q.derived_from?.id]?.section ?? null,
           unit: m.unit ?? null, topics: m.topics || [], kind: m.kind ?? null, routine: m.routine ?? null, challenging: m.challenging ?? null,
           in_spec: m.in_spec || "yes", formulas: m.formulas || [], commands: m.commands || [], ...(m.dated_note ? { dated_note: m.dated_note } : {}),
           ...(m.material ? { material: m.material } : {}), ...(q.alternatives ? { alternatives: q.alternatives } : {}),
           ...(bank?.supp ? { supp: bank.supp } : {}),          // (a copy's supplementary sheets, its paper's: the bank question's)
           answer: q.answer ?? null, ...(q.ticks ? { ticks: true } : {}), parts,
           sources: srcs.map(k => k.slice(7)).sort(), sources_h: Math.round(sum(srcs, k => q.pieces[k].h || 0)), faces: bkFaces(q) };
}
function bkSync(id, listed = true) {                        // one of yours on the course's pages again (or gone from them)
  if (!C) return;
  const rec = BK.recs.get(id);
  if (rec && rec.q.course === C.id) { C.byId[id] = bkEntry(rec.q); C.q[id] = bkShort(structuredClone(rec.q)); C.search[id] = bkWords(rec.q); }
  else if (C.byId[id]?.local) { delete C.byId[id]; delete C.q[id]; delete C.search[id]; }
  if (listed) bkList();
}
const bkList = () => { C.mine = [...BK.recs.values()].filter(r => r.q.course === C.id).sort((a, b) => b.q.modified.localeCompare(a.q.modified)).map(r => C.byId[r.q.id]); };
onCourse(() => { for (const id of new Set([...BK.recs.keys(), ...Object.keys(C.byId).filter(id => C.byId[id].local)])) bkSync(id, false); bkList(); });
const bkCopiesOf = id => (C.mine || []).filter(e => e.from === id);
// what a question of yours is called: the name you gave it (meta.summary: the editor's title, My library's Rename; the
// maintainer, 2026-11-05), else a copy by the question it came from, yours by its first words (bkDefaultLabel)
const bkCut = (words, long) => words.length > (long ? 80 : 34) ? `${words.slice(0, long ? 78 : 32).replace(/\s+\S*$/, "")}…` : words;
const bkName = q => (q?.meta?.summary || "").trim();
function bkLabel(e, long) {
  const name = bkName(C.q[e.id]);
  return name ? bkCut(name, long) : bkDefaultLabel(e, long);
}
function bkDefaultLabel(e, long) {
  if (e.from) { const o = C.byId[e.from]; return o ? (long ? `Your copy of ${longLabel(o)}` : `Your ${shortLabel(o)}`) : "Your copy"; }
  const words = bkWords(C.q[e.id] || {});
  return words ? bkCut(words, long) : "Your own question";
}
async function bkRename(id, name) {                         // a question of yours named, kept at once ("": its name as made); its draft too
  const rec = BK.recs.get(id);
  if (!rec) return;
  const named = q => ({ ...q, meta: { ...q.meta, summary: name } });
  rec.q = { ...named(rec.q), modified: new Date().toISOString() };
  const d = bkDraft(id, rec.q.course);
  if (d) bkSetDraft(id, rec.q.course, { ...d, snap: JSON.stringify(named(JSON.parse(d.snap))) });
  await bkPutRec(rec);
}
const bkBankChanged = e => !!e?.from && !!C.byId[e.from] && BK.recs.get(e.id)?.q.derived_from?.hash !== C.byId[e.from].v;

// ---------- what one still lacks (the plan: marks, an answer, a part's marking): My library's badges and the editor's
// details (eddetails.js); q the editor's question (ED) by default ----------
// A question marked as a whole over parts none of which carries a mark (its marks, or a row of its own: N5 Modern
// Studies' source questions, Higher Geography's 12 marks over (a) and (b)) has its own marks and details, as one of no
// parts does
const dtMarkedWhole = q => q.type !== "mcq" && !!(q.parts || []).length && !q.parts.some(p => p.marks != null) && (q.marks > 0 || !!q.ms?.q);
// the parts that carry the marks or still need them: each marked part, and each part with none under it that no mark
// covers (keptParts: a mark printed over its sub-parts, or once over a run of them)
const dtLeaves = (q = ED.q) => {
  if (q.type === "mcq" || dtMarkedWhole(q)) return [];
  const parts = q.parts || [], covered = new Set(keptParts(q, parts.filter(p => p.marks != null).map(p => p.label)));
  return parts.filter(p => p.marks != null || (!covered.has(p.label) && !parts.some(c => c.parent === p.label)));
};
// whether objects hold something to read: a text, a picture or a figure, in a table's cells too (its lines, slots and
// empty cells are no marking: a new part's row)
const dtHolds = list => list.some(o => (o.t === "text" && o.paras?.some(p => p.runs.some(r => r.s?.trim() || "tex" in r))) || o.t === "img" || o.t === "group" ||   // (an empty text, a new row's, is nothing yet)
                                       o.t === "table" && o.cells.some(c => dtHolds(c.children || [])));
function dtWarnings(q = ED.q) {
  const out = [];
  if (q.type === "mcq") { if (!q.answer) out.push({ key: "q", text: "No correct answer selected" }); return out; }
  if (!(q.parts || []).length || dtMarkedWhole(q)) {        // (a question of no parts, or marked as a whole: its own marks and marking)
    if (!q.marks) out.push({ key: "q", text: "The question has no marks" });
    if (!(dtMarkedWhole(q) ? Object.values(q.ms || {}) : [q.ms?.q]).some(r => r && dtHolds(r.objects || []))) out.push({ key: "q", text: "The question's marking is empty" });   // (marked whole: any of its rows)
    return out;
  }
  for (const p of dtLeaves(q)) {
    if (!p.marks) out.push({ key: p.label, text: `${label(p.label)} has no marks` });
    const rows = keptParts(q, [p.label]).map(k => q.ms?.[k]).map(r => r?.same ? q.ms[r.same] : r);   // (its own row, the one it is printed in, those of what its mark covers)
    if (!rows.some(r => r && dtHolds(r.objects || []))) out.push({ key: p.label, text: `${label(p.label)}'s marking is empty` });
  }
  return out;
}

// ---------- keeping one: a copy made the first time, a version each time ----------
const bkSnapOf = q => JSON.stringify({ pieces: q.pieces, ms: q.ms, parts: q.parts, answer: q.answer ?? null, meta: q.meta, marks: q.marks });
// The formulas a question draws, each by the key its drawing is kept under in the question's `maths` (core/maths.js's
// mathsKey: its size, as the layout sizes it, its own settings and its LaTeX)
function bkFormulaKeys(q) {
  const out = new Set();
  eachRun(q, (r, sz) => { if ("tex" in r) out.add(CORE.maths.mathsKey(r.tex, sz, r)); });
  for (const p of q.parts || []) for (const r of p.given || []) if ("tex" in r) out.add(CORE.maths.mathsKey(r.tex, q.style?.size ?? 0, r));   // (a given: the paper's size)
  return out;
}
// What a question of yours keeps of its formulas' drawings: each it draws, and each its versions draw (so
// going back to one draws it), from its own `maths`, the ones given, or the page's (a formula typeset, scaled or pasted
// in the editor: core/maths.js's cache); none it no longer draws
function bkMathsOf(q, versions = [], from = []) {
  const out = {};
  for (const k of new Set([q, ...versions].flatMap(x => [...bkFormulaKeys(x)]))) {
    const v = [q.maths, ...from].map(m => m?.[k]).find(Boolean) ?? CORE.maths.mathsEntry(k);
    if (v) out[k] = v;
  }
  return out;
}
async function bkSave(q, from) {                           // q: the editor's (object URLs); from: the bank question a new copy is of. -> {id, ok: kept}
  const was = BK.recs.get(q.id), copy = structuredClone(q);
  copy.maths = bkMathsOf(copy, (was?.versions || []).map(v => JSON.parse(v.snap)), [was?.q.maths]);
  const kept = await bkPortable(copy), now = new Date().toISOString();
  let rec = BK.recs.get(kept.id);
  if (!rec) {                                              // (the first save of a copy: a question of yours)
    const id = `local-${Date.now().toString(36)}`;
    Object.assign(kept, { id, origin: "local", created: now, derived_from: { id: from, hash: C.byId[from]?.v ?? null } });
    rec = { q: kept, versions: [] };
  }
  bkKeep();                                                 // (every save: a question New question made asks at its first)
  kept.modified = now;
  const snap = bkSnapOf(kept);
  if (rec.versions[0]?.snap !== snap) rec.versions = [{ at: now, snap }, ...rec.versions].slice(0, BK_VERSIONS);
  rec.q = kept;
  BK.recs.set(kept.id, rec); bkSync(kept.id);
  const ok = await bkWrite("questions", s => {              // (versions another tab kept meanwhile merged in)
    const got = s.get(kept.id);
    got.onsuccess = () => {
      const seen = new Set(rec.versions.map(v => v.snap));
      if (got.result) rec.versions = [...rec.versions, ...(got.result.versions || []).filter(v => !seen.has(v.snap))].sort((a, b) => b.at.localeCompare(a.at)).slice(0, BK_VERSIONS);
      s.put(rec);
    };
  }, { key: kept.id, quiet: true });
  return { id: kept.id, ok };
}
async function bkNew(type) {                                // a new question, in the course's newest style, kept at once -> its id
  const byYear = [...C.entries].filter(e => !e.local).sort((a, b) => year(b) - year(a));
  const written = byYear.filter(e => e.type === "written"), newest = written[0] || byYear[0];   // (its style: a written one's has the scheme's too)
  await need([newest.id, ...written.slice(1, 6).map(e => e.id)]);   // (and a few, for one with the scheme's header row and a whole grid)
  const base = C.q[newest.id], now = new Date().toISOString(), id = `local-${Date.now().toString(36)}`;
  const near = written.slice(0, 6).map(e => C.q[e.id]);
  let n = 0;
  const next = () => `o${++n}`, text = (x, w) => ({ id: next(), t: "text", x, y: 0, w, paras: [{ runs: [] }] });
  const stem = { w: 436.08, h: type === "mcq" ? 160 : 13.29, objects: [{ id: next(), t: "slot", k: "num", x: 3.39, y: 0 }, text(24.76, 400)] };
  const q = { format: 1, course: C.id, id, origin: "local", created: now, modified: now, type, marks: type === "mcq" ? 1 : 0,
              meta: { unit: null, topics: [], kind: null, formulas: [], commands: [], in_spec: "yes", summary: "" }, parts: [], style: structuredClone(base.style),
              pieces: { stem }, ms: {}, maths: {} };
  if (type === "mcq") {                                    // (an option for each of the course's letters, each its letter and what it holds)
    optionKeys().forEach((key, k) => stem.objects.push({ id: next(), t: "group", role: "option", key, x: 24.76, y: 40 + 18.87 * k, w: 150, h: 12.99,
                                                              children: [{ id: next(), t: "slot", k: "key", x: 0, y: 0 }, text(28.43, 120)] }));
  } else {                                                 // (no parts: its text, its marks and its marking row in the course's columns; Add parts makes (a) and (b))
    q.ms_style = structuredClone(base.ms_style);
    const from = near.filter(x => ptModelRow(x)).reduce((a, b) => !a || (ptRowScore(ptModelRow(b)) > ptRowScore(ptModelRow(a)) || (ptRowScore(ptModelRow(b)) === ptRowScore(ptModelRow(a)) && b.ms_head && !a.ms_head)) ? b : a, null) || base;   // (the scheme it is ruled from)
    if (from.ms_head) q.ms_head = structuredClone(from.ms_head);   // (its table's header row, as the papers' schemes print it)
    const grid = ptModelRow(from) ? ptRowGrid(ptModelRow(from)) : { num: null, ms: [null, null, null] };   // (where a row prints its number and labels, its parts' to come)
    q.ms_grid = grid;
    stem.w = 457.9;
    stem.objects.push({ id: next(), t: "slot", k: "marks", part: null, x: stem.w, y: 0 });
    q.space = 150;
    q.ms.q = ptNewRow(from, next);
    const mine = list => { for (const o of list) { if (o.t === "slot" && o.part === "+") o.part = null; mine(edKids(o) || []); } };
    mine(q.ms.q.objects);
    const at = grid.num, cell = at?.c != null && q.ms.q.objects.find(o => o.t === "table")?.cells.find(c => c.c === at.c);
    if (cell) cell.children.push({ id: next(), t: "slot", k: "num", x: at.x, y: at.y });
  }
  await bkPutRec({ q, versions: [] });                     // (the browser not asked yet: at its first Save)
  return id;
}
async function bkDuplicate(id) {
  const rec = BK.recs.get(id), copy = structuredClone(rec.q), now = new Date().toISOString();
  Object.assign(copy, { id: `local-${Date.now().toString(36)}`, created: now, modified: now });
  await bkPutRec({ q: copy, versions: [] });
  return copy.id;
}
function bkDelete(ids) {                                    // -> undo: puts them back, their drafts too
  const gone = ids.map(id => BK.recs.get(id)).filter(Boolean), drafts = gone.map(r => [r.q.id, r.q.course, bkDraft(r.q.id, r.q.course)]).filter(([, , d]) => d);
  for (const rec of gone) { bkDelRec(rec.q.id); bkDropDraft(rec.q.id, rec.q.course); }
  return () => { for (const rec of gone) bkPutRec(rec); for (const [id, course, d] of drafts) bkSetDraft(id, course, d); };
}

// ---------- files: a backup, a question or a few to share; importing them ----------
const bkFile = ids => ({ format: 1, kind: "bank", course: C.id, questions: ids.map(id => BK.recs.get(id)?.q).filter(Boolean), assets: {} });
// a backup: every course's questions of yours with their versions, each going back to its own course,
// every course's saved papers (restored as paper files are) and Practice's past sets
const bkBackup = () => ({ format: 1, kind: "bank", course: C.id, questions: [...BK.recs.values()].map(r => r.q),
                          versions: Object.fromEntries([...BK.recs.values()].filter(r => r.versions.length).map(r => [r.q.id, r.versions])),
                          papers: [...new Set([...BK.papers.keys(), ...(bdShelfOf ? [bdShelfOf] : [])])].flatMap(course =>
                            (course === bdShelfOf ? bdPaperList() : BK.papers.get(course)?.papers || []).map(p => ({ course, title: p.title, snap: p.snap }))),
                          sets: [...BK.sets.values()].map(({ course, id, run }) => ({ course, id, run })),
                          assets: {} });
const bkDownload = (name, obj) => saveFile(name, JSON.stringify(obj), "application/json", "questions.json");
async function bkImport(files) {                            // -> {added, refused, papers (the paper files' contents: paper.js), other, courses, sets}
  let added = 0, refused = 0, other = 0, sets = 0;
  const papers = [], courses = {};                         // (courses: how many went to each course)
  for (const f of files) {
    let data;
    try { data = JSON.parse(await f.text()); } catch { other++; continue; }
    if (data?.kind === "paper") { papers.push(data); continue; }
    const qs = data?.kind === "bank" ? data.questions : data?.pieces ? [data] : null;
    if (!Array.isArray(qs)) { other++; continue; }
    const took = await bkTake(qs, data.course, data.versions);
    added += took.added; refused += took.refused;
    for (const p of Array.isArray(data.papers) ? data.papers : []) papers.push({ course: p?.course, paper: p?.snap, questions: [], known: took.map });   // (a backup's papers)
    for (const [c, n] of Object.entries(took.courses)) courses[c] = (courses[c] || 0) + n;
    if (Array.isArray(data.sets)) sets += prSetsTake(data.sets, took.map);   // (a backup's past sets: practice.js)
  }
  return { added, refused, papers, other, courses, sets };
}
// Questions from a file kept as yours, each under an id of its own (one here already as it is: that one), checked first
// (bkClean), each in its own course where the site has it, with the versions a backup holds of it (each checked as the
// question is) -> {map: the file's id -> the id kept, added, refused, courses: {course: how many}}
async function bkTake(qs, course, versions = {}) {
  const map = new Map(), now = new Date().toISOString(), have = new Map([...BK.recs.values()].map(r => [bkSnapOf(r.q), r.q.id])), courses = {};
  const known = c => typeof c === "string" && SITE.courses.some(x => x.id === c);
  let added = 0, refused = 0;
  for (const raw of qs) {
    const q = bkClean(raw);
    if (!q) { refused++; continue; }
    const same = have.get(bkSnapOf(q));
    if (same) { map.set(raw.id, same); continue; }
    const id = `local-${Date.now().toString(36)}${added}`, when = t => typeof t === "string" && !isNaN(Date.parse(t)) ? t : now;
    const own = known(q.course) ? q.course : known(course) ? course : C.id;
    await bkPutRec({ q: { ...q, id, course: own, origin: "local", created: when(q.created), modified: when(q.modified) }, versions: bkVersionsOf(q, versions?.[raw.id]) });
    map.set(raw.id, id);
    courses[own] = (courses[own] || 0) + 1;
    added++;
  }
  if (added) bkKeep();                                      // (a backup restored asks too: the maintainer, 2026-11-05)
  return { map, added, refused, courses };
}
function bkVersionsOf(q, list) {                            // a backup's versions of a question: those that pass as the question does
  if (!Array.isArray(list)) return [];
  return list.filter(v => typeof v?.at === "string" && !isNaN(Date.parse(v.at)) && typeof v.snap === "string" && v.snap.length < 5e6).flatMap(v => {
    try { const ok = bkClean({ ...q, ...JSON.parse(v.snap) }); return ok ? [{ at: v.at, snap: bkSnapOf(ok) }] : []; } catch { return []; }
  }).slice(0, BK_VERSIONS);
}

// ---------- a question from a file, checked before it is kept: a file can be anyone's, and nothing in it may run on the
// site. Every field the pages write into HTML must be of the format's kind (an id, a unit, a topic, a
// part's label, a key: BK_KEY; a question's frame key: BK_FRAME), a frame's objects of the format's types, a picture a
// data URL, and each formula's SVG is cut down to what MathJax draws; a copy's source (its paper and number, which it
// prints) kept where it is of the format's kind -> the question, its id and origin left to the taker, or
// null ----------
const BK_KEY = /^[\w.@+-]{1,80}$/, BK_REL = /^[^<>"&`]{1,120}$/;   // (a relationship's name is a formula: "n=m/GFM", "l'=l√(1-v²/c²)")
const BK_FRAME = /^(source:)?[\w.@+-]{1,80}$/;              // (docs/format.md's frame keys: stem, a part's label, a source's "source:A")
const BK_MATHS = /^\d+\.\d\d[\w./]*\|[^]{1,4000}$/;     // (a formula's key, core/maths.js's mathsKey: a lookup, never written into the page)
const BK_SVG = new Set(["svg", "g", "use", "rect", "line", "path"]);   // (MathJax's elements, and a copy's glyphs drawn as paths)
const BK_SVG_ATTRS = new Set(["xmlns", "width", "height", "viewBox", "stroke", "fill", "stroke-width", "transform", "x", "y", "x1", "y1", "x2", "y2", "d", "preserveAspectRatio", "style", "href"]);
function bkSvg(svg) {                                       // -> the SVG with only those elements and attributes, or null
  const doc = new DOMParser().parseFromString(svg, "image/svg+xml"), root = doc.documentElement;
  if (root.nodeName !== "svg" || doc.querySelector("parsererror")) return null;
  const tidy = el => {
    for (const c of [...el.children]) if (BK_SVG.has(c.nodeName)) tidy(c); else c.remove();
    for (const a of [...el.attributes]) if (!BK_SVG_ATTRS.has(a.name) || (a.name === "href" && !/^#[\w-]+$/.test(a.value))
                                          || (a.name === "style" && !/^vertical-align: ?-?[\d.]+(ex)?;?$/.test(a.value))) el.removeAttribute(a.name);
  };
  tidy(root);
  return new XMLSerializer().serializeToString(root);
}
const BK_OBJECTS = new Set(["text", "slot", "group", "table", "shape", "img"]);
function bkObjectOk(o) {
  if (!o || typeof o !== "object" || !BK_OBJECTS.has(o.t) || ["x", "y", "w", "h"].some(k => o[k] != null && !Number.isFinite(o[k]))) return false;
  if ([o.id, o.part, o.key, o.k, o.role].some(v => v != null && !(typeof v === "string" && BK_KEY.test(v)))) return false;
  if (o.t === "text") return Array.isArray(o.paras) && o.paras.every(p => Array.isArray(p?.runs) && p.runs.every(r => r && typeof r === "object"
    && (r.s == null || typeof r.s === "string") && (r.tex == null || typeof r.tex === "string") && (r.font == null || BK_KEY.test(r.font)) && (r.color == null || /^#[0-9a-f]{3,8}$/i.test(r.color))));
  if (o.t === "img") return typeof o.src === "string" && /^data:image\/(png|jpeg|svg\+xml)[;,]/.test(o.src);
  if (o.t === "group") return (o.children || []).every(bkObjectOk);
  if (o.t === "table") return Array.isArray(o.rows) && Array.isArray(o.cols) && [...o.rows, ...o.cols].every(Number.isFinite)
    && (o.cells || []).every(c => Number.isInteger(c?.r) && Number.isInteger(c?.c) && (c.children || []).every(bkObjectOk));
  return true;
}
const bkFrameOk = f => !!f && typeof f === "object" && (f.same != null && f.objects == null ? BK_FRAME.test(f.same)   // (a part printed in another's frame: that one's key)
  : Array.isArray(f.objects) && f.objects.every(bkObjectOk) && ["w", "h", "x0"].every(k => f[k] == null || Number.isFinite(f[k])) && (f.same == null || BK_FRAME.test(f.same)));
const bkSource = s => s && typeof s === "object" && BK_KEY.test(s.paper) && [s.ms, s.section].every(v => v == null || v === "" || BK_KEY.test(v))
  && Number.isFinite(s.q) && s.q > 0 && (s.label == null || s.label === "" || BK_REL.test(s.label))
  ? { paper: s.paper, ...(s.ms ? { ms: s.ms } : {}), section: s.section || "", q: s.q, label: s.label || "" } : undefined;
function bkClean(q) {
  const key = v => v == null || (typeof v === "string" && BK_KEY.test(v)), keys = (v, re = BK_KEY) => v == null || (Array.isArray(v) && v.every(x => typeof x === "string" && re.test(x)));
  const frames = (fs, re = BK_KEY) => fs == null || (typeof fs === "object" && Object.entries(fs).every(([k, f]) => re.test(k) && bkFrameOk(f)));
  const part = p => p && typeof p === "object" && BK_KEY.test(p.label) && key(p.parent) && (p.marks == null || Number.isFinite(p.marks)) && (p.space == null || Number.isFinite(p.space))
    && key(p.meta?.topic) && key(p.meta?.kind) && keys(p.meta?.skills) && keys(p.meta?.formulas, BK_REL) && keys(p.depends_on) && (p.given == null || Array.isArray(p.given) && p.given.every(r => typeof r?.s === "string" || typeof r?.tex === "string"));
  const m = q?.meta || {};
  if (!q || typeof q !== "object" || !["mcq", "written"].includes(q.type) || !Number.isFinite(q.marks ?? 0) || !key(q.section) || (q.answer != null && !/^[A-Z]$/.test(q.answer))
      || !key(m.unit) || !keys(m.topics) || !key(m.kind) || !keys(m.formulas, BK_REL) || !keys(m.commands) || (m.summary != null && typeof m.summary !== "string")
      || !frames(q.pieces, BK_FRAME) || !frames(q.ms) || (q.ms_head != null && !bkFrameOk(q.ms_head)) || !(q.parts == null || Array.isArray(q.parts) && q.parts.every(part))
      || (q.derived_from != null && !key(q.derived_from.id))) return null;
  const maths = {};
  for (const [k, v] of Object.entries(q.maths || {})) if (BK_MATHS.test(k) && v && typeof v === "object") {
    maths[k] = Object.fromEntries(Object.entries(v).filter(([f, x]) => Number.isFinite(x) || (f === "tex" && typeof x === "string")));
    const svg = typeof v.svg === "string" && bkSvg(v.svg);
    if (svg) maths[k].svg = svg;
  }
  return { ...structuredClone(q), maths, id: undefined, origin: undefined, source: bkSource(q.source),
           derived_from: q.derived_from ? { id: q.derived_from.id, hash: typeof q.derived_from.hash === "string" ? q.derived_from.hash : null } : undefined };
}
