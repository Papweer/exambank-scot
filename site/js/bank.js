// Your own questions, kept in this browser (IndexedDB, with the builder's papers: paper.js): copies of the bank's
// questions and questions made from scratch, each course's its own (docs/site/editor.md). One of yours is a question in the bank's format
// (origin "local", created and modified; a copy's derived_from: the bank question's id), its drawings
// and pictures inside it as data URLs, so it stays as it is whatever happens to the bank's. What the editor has not
// saved yet is kept as a draft. Everything is read once, when the site
// starts (bkLoad), and kept in memory; each change is written at once.
// For the course shown, yours are index entries as the bank's are (C.byId, C.q, C.search; C.mine, newest first), so a
// question's page, Browse (its "Your own questions" filter), Practice and the builder take them as they take the
// bank's. While on the page their drawings are object URLs (bkShort); kept, data URLs again (bkPortable).
// Files: a bank file ({format, kind: "bank", course, questions, assets}) holds yours, to download as a backup or to
// share, and to import (a question whose id is taken by a different one comes in as a new one).

const BK_DB = "question-bank";
// Practice's past sets (practice.js) and the drawings on questions (ink.js) are databases of their own, so adding them
// asked no upgrade of question-bank: an upgrade waits for every tab still open on the old version to close
const BK_SETS_DB = "practice-sets", BK_INK_DB = "drawings";
const BK = { db: null, setsDb: null, inkDb: null, recs: new Map(), drafts: new Map(), papers: new Map(), sets: new Map(), ink: new Map(), toData: new Map(), toUrl: new Map(), writing: new Map() };
                                                           // recs: id -> {q} (a record kept with versions: they are ignored); papers: course -> {course, papers, hand} (paper.js);
                                                           // sets: "course/id" -> {key, course, id, run} (practice.js); ink: key -> {key, course, id, run?, ms?, format, strokes} (ink.js);
                                                           // writing: "store key" -> writes not ended

// ---------- the database ----------
const bkReq = r => new Promise((ok, fail) => { r.onsuccess = () => ok(r.result); r.onerror = () => fail(r.error); });
async function bkLoad() {                                  // (no IndexedDB, as in some private windows: kept for this visit only)
  await Promise.all([bkLoadBank(), bkLoadOwn("setsDb", BK_SETS_DB, "sets", BK.sets), bkLoadOwn("inkDb", BK_INK_DB, "ink", BK.ink)]);
  inkSetsLeft();
}
async function bkLoadOwn(field, name, store, into) {       // (a database of one store, its records by their key)
  try {
    const open = indexedDB.open(name, 1);
    open.onupgradeneeded = () => open.result.createObjectStore(store, { keyPath: "key" });
    const db = BK[field] = await bkReq(open);
    db.onversionchange = () => { db.close(); BK[field] = null; };   // (a later version's tab upgrading it: never kept waiting by this one)
    for (const rec of await bkReq(db.transaction(store).objectStore(store).getAll())) into.set(rec.key, rec);
  } catch { BK[field] = null; }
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
    const map = { questions: BK.recs, papers: BK.papers, drafts: BK.drafts }[store];
    if (value == null) map.delete(key); else map.set(key, value);
    bkWriteLeft(store, key, value, true);
  }
}
// A change written (fn gets the store) -> whether it was kept. A failure is said once a visit, unless the
// caller says it (quiet); what was kept leaves a stamp for the site's other tabs (key: the record written; bkReread)
let bkWarned = false;
const bkDbOf = store => store === "sets" ? BK.setsDb : store === "ink" ? BK.inkDb : BK.db;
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
      tx.oncomplete = () => { ok(true); if (key != null) { ended(); bkLeftDone(name, began); bkStampWrite(); } };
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
// The site's other tabs: when this tab is back (focus) after another kept something (the stamp each write leaves), its
// questions, saved papers, past sets and drawings are read again, so each tab's are the stored ones. Only the questions
// that changed are put on the page again (each makes object URLs: bkShort)
const BK_STAMP = "qb-written";
const bkStamp = () => { try { return localStorage.getItem(BK_STAMP); } catch { return null; } };
let bkSeen = bkStamp();
function bkStampWrite() { try { localStorage.setItem(BK_STAMP, bkSeen = `${Date.now()}.${Math.random()}`); } catch {} }
addEventListener("focus", async () => {
  if (bkStamp() === bkSeen) return;
  bkSeen = bkStamp();
  const all = (db, store) => db ? bkReq(db.transaction(store).objectStore(store).getAll()).catch(() => null) : null;
  const [qs, papers, sets, ink] = await Promise.all([all(BK.db, "questions"), all(BK.db, "papers"), all(BK.setsDb, "sets"), all(BK.inkDb, "ink")]);
  if (qs) {
    const got = new Map(qs.map(r => [r.q.id, r])), editing = state.page === "edit" && typeof ED !== "undefined" && ED.q ? ED.id : null;   // (ED: the editor's, once loaded)
    for (const id of new Set([...BK.recs.keys(), ...got.keys()])) {
      const rec = got.get(id);
      if (!rec && id === editing) { toast("This question was deleted in another tab. Save to keep it.", null, "", true); continue; }   // (the one being edited here stays)
      if (JSON.stringify(BK.recs.get(id)?.q) === JSON.stringify(rec?.q)) continue;
      if (rec) BK.recs.set(id, rec); else BK.recs.delete(id);
      bkSync(id, false);
    }
    if (C) bkList();
  }
  if (papers) { const got = new Map(papers.map(r => [r.course, r])); for (const course of new Set([...BK.papers.keys(), ...got.keys()])) bdPapersHeard(course, got.get(course)); }
  if (sets) { prSetJson.clear(); BK.sets.clear(); for (const r of sets) BK.sets.set(r.key, r); }
  if (ink) {
    const got = new Map(ink.map(r => [r.key, r]));
    for (const key of new Set([...BK.ink.keys(), ...got.keys()])) {
      const rec = got.get(key);
      if (JSON.stringify(BK.ink.get(key)) === JSON.stringify(rec)) continue;
      if (rec) BK.ink.set(key, rec); else BK.ink.delete(key);
      inkHeard(key);
    }
  }
  if (["library", "build"].includes(state.page) || (state.page === "practice" && (!state.arg || state.arg.startsWith("past-")))) redraw();
});
const bkPutRec = (rec, quiet = false, leaving = false) => { BK.recs.set(rec.q.id, rec); bkSync(rec.q.id); return leaving ? bkLeave("questions", rec.q.id, rec) : bkWrite("questions", s => s.put(rec), { key: rec.q.id, quiet }); };
const bkDelRec = id => { BK.recs.delete(id); bkSync(id); return bkWrite("questions", s => s.delete(id), { key: id }); };
// A question known by its course and its id: a bank question's id is only its course's own (modern_2026_p1_q2 in each),
// so by the id alone one course's draft came back in another's question. A draft's course is always given, never C's:
// it is written as the editor is left, while the next course may be loading
const bkQuestionKey = (id, course) => `${course}/${id}`;
function bkDraft(id, course) { return BK.drafts.get(bkQuestionKey(id, course)) || null; }
function bkSetDraft(id, course, draft, leaving = false) { const key = bkQuestionKey(id, course); BK.drafts.set(key, draft); return leaving ? bkLeave("drafts", key, draft) : bkWrite("drafts", s => s.put(draft, key), { key }); }
function bkDropDraft(id, course, leaving = false) { const key = bkQuestionKey(id, course); if (!BK.drafts.delete(key) && !(leaving && BK.writing.has(`drafts ${key}`))) return Promise.resolve(true); return leaving ? bkLeave("drafts", key, null) : bkWrite("drafts", s => s.delete(key), { key }); }
// A drawing kept (null: deleted); heard: ink.js told, as it did not make the change
function bkSetInk(key, rec, heard = true) {
  if (rec) BK.ink.set(key, rec); else if (!BK.ink.delete(key)) return;
  bkWrite("ink", s => rec ? s.put(rec) : s.delete(key), { key });
  if (heard) inkHeard(key);
}
// The browser asked to keep this site's storage only from a Save button (the whole site), a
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
const bkImages = q => [...Object.values(q.pieces || {}), ...Object.values(q.ms || {})].flatMap(p => objectsIn(p.objects)).filter(o => o.t === "img");   // (every picture and drawing in it)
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
  if (r.lb && CORE.rebreak.txUnspaced(runs, k)) return out;
  if (r.lb || r.br || r.tab) return `${out} `;
  const power = r.sup && !runs[k - 1]?.sup && !runs[k - 1]?.sub && /\p{Nd}$/u.test(out) && /^[\p{Nd}+\-−–]/u.test(r.s);
  return `${out}${power ? "^" : ""}${r.s || ""}`;
}, "");
const bkWords = q => Object.values(q.pieces || {}).flatMap(p => objectsIn(p.objects)).filter(o => o.t === "text").flatMap(o => o.paras.map(p => bkRuns(p.runs))).join(" ").replace(/[︀-️]/g, "").replace(/\s+/g, " ").trim();   // (a sign's second width, "90°" + U+FE00, found as typed)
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
  (function walk(o) {                                        // (its scheme's words in Urdu or Chinese: their fonts listed, ui.js typedFaces)
    if (!o || typeof o !== "object") return;
    if (typeof o.s === "string" && TYPED.test(o.s)) add(o.font || "font", o.b, o.i, o.s);
    for (const v of Object.values(o)) walk(v);
  })(q.ms);
  return Object.fromEntries(Object.entries(found).map(([k, s]) => [k, [...new Set(s)].sort().join("")]));
}
function bkEntry(q) {                                       // an index entry, as the bank's (site/build.py makes theirs): what its pages need
  const m = q.meta || {}, created = new Date(q.created), bank = C?.byId[q.derived_from?.id], srcs = Object.keys(q.pieces || {}).filter(k => k.startsWith("source:"));
  const parts = (q.parts || []).map(p => ({ label: p.label, parent: p.parent ?? null, marks: p.marks ?? null, topic: p.meta?.topic ?? null,
    ...(p.meta?.secondary_topics?.length ? { secondary_topics: p.meta.secondary_topics } : {}),
    skills: p.meta?.skills || [], kind: p.meta?.kind ?? null, formulas: p.meta?.formulas || [], routine: p.meta?.routine ?? null, challenging: p.meta?.challenging ?? null,
    ...(p.meta?.material ? { material: p.meta.material } : {}), depends_on: p.depends_on || [], given: p.given ?? null }));
  return { id: q.id, local: true, from: q.derived_from?.id ?? null, modified: q.modified,
           source: q.source || { paper: `local_${created.getFullYear()}`, section: "", q: 1, label: "" }, type: q.type, marks: q.marks || 0,
           section: q.section ?? C?.byId[q.derived_from?.id]?.section ?? null,
           unit: m.unit ?? null, topics: m.topics || [], kind: m.kind ?? null, routine: m.routine ?? null, challenging: m.challenging ?? null,
           in_spec: m.in_spec || "yes", formulas: m.formulas || [], commands: m.commands || [], ...(m.dated_note ? { dated_note: m.dated_note } : {}),
           ...(m.material ? { material: m.material } : {}), ...(q.alternatives ? { alternatives: q.alternatives } : {}),
           ...(q.criteria && !q.parts?.length && sum(q.criteria, c => c.marks) === q.marks   // (an essay's, while its marks are the scheme's; a criterion's bands while its own are)
             ? { criteria: q.criteria.filter(c => c.marks).map(({ bands, ...c }) => bands?.at(-1)[1] === c.marks ? { ...c, bands } : c) } : {}),
           ...(q.pegs && !q.parts?.length && q.pegs.at(-1) === q.marks ? { pegs: q.pegs } : {}),
           ...(q.units && !q.parts?.length && q.units * 2 === q.marks ? { units: q.units } : {}),   // (a translation's, 2 marks each)
           ...(bank?.supp ? { supp: bank.supp } : {}),          // (a copy's supplementary sheets, its paper's: the bank question's)
           answer: q.answer ?? null, ...(q.ticks ? { ticks: true } : {}), parts,
           sources: srcs.map(k => k.slice(7)).sort(), sources_h: Math.round(sum(srcs, k => q.pieces[k].h || 0)), faces: bkFaces(q),
           ...(q.pieces["source:case"]?.source?.length ? { case_at: `${q.pieces["source:case"].source[0].page}:${Math.round(q.pieces["source:case"].source[0].at[1])}` } : {}) };
}
function bkSync(id, listed = true) {                        // one of yours on the course's pages again (or gone from them)
  if (!C) return;
  const rec = BK.recs.get(id);
  if (rec && rec.q.course === C.id) { C.byId[id] = bkEntry(rec.q); C.q[id] = bkShort(structuredClone(rec.q)); C.search[id] = `${bkWords(rec.q)} ${bkWords({ pieces: rec.q.ms })}`.trim(); }
  else if (C.byId[id]?.local) { delete C.byId[id]; delete C.q[id]; delete C.search[id]; }
  if (listed) bkList();
}
const bkList = () => { C.mine = [...BK.recs.values()].filter(r => r.q.course === C.id).sort((a, b) => b.q.modified.localeCompare(a.q.modified)).map(r => C.byId[r.q.id]); };
onCourse(() => { for (const id of new Set([...BK.recs.keys(), ...Object.keys(C.byId).filter(id => C.byId[id].local)])) bkSync(id, false); bkList(); });
const bkCopiesOf = id => (C.mine || []).filter(e => e.from === id);
// what a question of yours is called: the name you gave it (meta.summary: the editor's title, My library's
// Rename), else a copy by the question it came from, yours by its first words (bkDefaultLabel)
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
// an essay's criteria, each with marks of its own, while they add up to the question's; null where it has one mark
const dtCriteria = q => !q.parts?.length && q.criteria?.length > 1 && sum(q.criteria, c => c.marks) === q.marks ? q.criteria : null;
// whether objects hold something to read: a text, a picture or a figure, in a table's cells too (its lines, slots and
// empty cells are no marking: a new part's row)
const dtHolds = list => list.some(o => (o.t === "text" && o.paras?.some(p => p.runs.some(r => r.s?.trim() || "tex" in r))) || o.t === "img" || o.t === "group" ||   // (an empty text, a new row's, is nothing yet)
                                       o.t === "table" && o.cells.some(c => dtHolds(c.children || [])));
function dtWarnings(q = ED.q) {
  const out = [];
  if (q.type === "mcq") { if (!q.answer) out.push({ key: "q", text: "No correct answer selected" }); return out; }
  if (!(q.parts || []).length || dtMarkedWhole(q)) {        // (a question of no parts, or marked as a whole: its own marks and marking)
    if (!q.marks) out.push({ key: "q", text: "The question has no marks" });
    const rows = (dtMarkedWhole(q) ? Object.values(q.ms || {}) : [q.ms?.q]).filter(Boolean);   // (marked whole: any of its rows)
    if (!rows.some(r => dtHolds(r.objects || [])) && (rows.length || !q.principles?.types?.length)) out.push({ key: "q", text: "The question's marking is empty" });   // (no row: its marking principles mark it)
    return out;
  }
  for (const p of dtLeaves(q)) {
    if (!p.marks) out.push({ key: p.label, text: `${label(p.label)} has no marks` });
    const rows = keptParts(q, [p.label]).map(k => q.ms?.[k]).map(r => r?.same ? q.ms[r.same] : r);   // (its own row, the one it is printed in, those of what its mark covers)
    if (!rows.some(r => r && dtHolds(r.objects || []))) out.push({ key: p.label, text: `${label(p.label)}'s marking is empty` });
  }
  return out;
}

// ---------- keeping one: a copy made the first time ----------
const bkSnapOf = q => JSON.stringify({ pieces: q.pieces, ms: q.ms, parts: q.parts, answer: q.answer ?? null, meta: q.meta, marks: q.marks, alternatives: q.alternatives ?? null, space: q.space ?? null, space_style: q.space_style ?? null, ...(q.criteria && { criteria: q.criteria }) });
// The formulas a question draws, each by the key its drawing is kept under in the question's `maths` (core/maths.js's
// mathsKey: its size, as the layout sizes it, its own settings and its LaTeX)
function bkFormulaKeys(q) {
  const out = new Set();
  eachRun(q, (r, sz) => { if ("tex" in r) out.add(CORE.maths.mathsKey(r.tex, sz, r)); });
  for (const p of q.parts || []) for (const r of p.given || []) if ("tex" in r) out.add(CORE.maths.mathsKey(r.tex, q.style?.size ?? 0, r));   // (a given: the paper's size)
  return out;
}
// What a question of yours keeps of its formulas' drawings: each it draws, from its own `maths`, the ones given, or the
// page's (a formula typeset, scaled or pasted in the editor: core/maths.js's cache); none it no longer draws
function bkMathsOf(q, from = []) {
  const out = {};
  for (const k of bkFormulaKeys(q)) {
    const v = [q.maths, ...from].map(m => m?.[k]).find(Boolean) ?? CORE.maths.mathsEntry(k);
    if (v) out[k] = v;
  }
  return out;
}
// q: the editor's (object URLs); from: the bank question a new copy is of; leaving: the tab closing (kept at once, bkLeave,
// or null with a picture's data not fetched yet). -> {id, ok: kept}. Yours are the new ones at once, before the write ends
async function bkSave(q, from, leaving = false) {
  const was = BK.recs.get(q.id), copy = structuredClone(q);
  copy.maths = bkMathsOf(copy, [was?.q.maths]);
  const kept = bkPortableNow(copy) || (leaving ? null : await bkPortable(copy)), now = new Date().toISOString();
  if (!kept) return null;
  if (!BK.recs.has(kept.id)) {                             // (the first save of a copy: a question of yours)
    const id = `local-${Date.now().toString(36)}`;
    Object.assign(kept, { id, origin: "local", created: now, derived_from: { id: from } });
  }
  if (!leaving) bkKeep();                                   // (every save: a question New question made asks at its first)
  kept.modified = now;
  const ok = await bkPutRec({ q: kept }, true, leaving);
  return { id: kept.id, ok };
}
async function bkDuplicate(id) {
  const rec = BK.recs.get(id), copy = structuredClone(rec.q), now = new Date().toISOString();
  Object.assign(copy, { id: `local-${Date.now().toString(36)}`, created: now, modified: now });
  await bkPutRec({ q: copy });
  return copy.id;
}
function bkDelete(ids) {                                    // -> undo: puts them back, their drafts and drawings too
  const gone = ids.map(id => BK.recs.get(id)).filter(Boolean), drafts = gone.map(r => [r.q.id, r.q.course, bkDraft(r.q.id, r.q.course)]).filter(([, , d]) => d);
  const inked = gone.flatMap(r => ["", "#ms"].map(end => BK.ink.get(`${r.q.course}/${r.q.id}${end}`))).filter(Boolean);
  for (const rec of gone) { bkDelRec(rec.q.id); bkDropDraft(rec.q.id, rec.q.course); }
  for (const r of inked) bkSetInk(r.key, null);
  return () => { for (const rec of gone) bkPutRec(rec); for (const [id, course, d] of drafts) bkSetDraft(id, course, d); for (const r of inked) bkSetInk(r.key, r); };
}

// ---------- files: a backup, a question or a few to share; importing them ----------
const bkFile = ids => ({ format: 1, kind: "bank", course: C.id, questions: ids.map(id => BK.recs.get(id)?.q).filter(Boolean), assets: {} });
// a backup: every course's questions of yours, each going back to its own course,
// every course's saved papers (restored as paper files are), Practice's past sets and the drawings on questions
const bkBackup = () => ({ format: 1, kind: "bank", course: C.id, questions: [...BK.recs.values()].map(r => r.q),
                          papers: [...new Set([...BK.papers.keys(), ...(bdShelfOf ? [bdShelfOf] : [])])].flatMap(course =>
                            (course === bdShelfOf ? bdPaperList() : BK.papers.get(course)?.papers || []).map(p => ({ course, title: p.title, snap: p.snap }))),
                          sets: [...BK.sets.values()].map(({ course, id, run }) => ({ course, id, run })),
                          ink: [...BK.ink.values()].filter(r => r.run == null).map(({ course, id, ms, strokes }) => ({ course, id, ...(ms ? { ms } : {}), strokes })),
                          assets: {} });
const bkAnything = () => { const { questions, papers, sets, ink } = bkBackup(); return [questions, papers, sets, ink].some(l => l.length); };
const bkDownload = (name, obj) => saveFile(name, JSON.stringify(obj), "application/json", "questions.json");
async function bkImport(files) {                            // -> {added, refused, papers (the paper files' contents: paper.js), other, courses, sets, drawings}
  let added = 0, refused = 0, other = 0, sets = 0, drawings = 0;
  const papers = [], courses = {};                         // (courses: how many went to each course)
  for (const f of files) {
    let data;
    try { data = JSON.parse(await f.text()); } catch { other++; continue; }
    if (data?.kind === "paper") { papers.push(data); continue; }
    const qs = data?.kind === "bank" ? data.questions : data?.pieces ? [data] : null;
    if (!Array.isArray(qs)) { other++; continue; }
    const took = await bkTake(qs, data.course);   // (a backup's versions, from before they were dropped: ignored)
    added += took.added; refused += took.refused;
    for (const p of Array.isArray(data.papers) ? data.papers : []) papers.push({ course: p?.course, paper: p?.snap, questions: [], known: took.map });   // (a backup's papers)
    for (const [c, n] of Object.entries(took.courses)) courses[c] = (courses[c] || 0) + n;
    if (Array.isArray(data.sets)) sets += prSetsTake(data.sets, took.map);   // (a backup's past sets: practice.js)
    if (Array.isArray(data.ink)) drawings += inkTake(data.ink, took.map);   // (its drawings: ink.js)
  }
  return { added, refused, papers, other, courses, sets, drawings };
}
// Questions from a file kept as yours, each under an id of its own (one here already as it is: that one), checked first
// (bkClean), each in its own course where the site has it -> {map: the file's id -> the id kept, added, refused, courses: {course: how many}}
async function bkTake(qs, course) {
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
    await bkPutRec({ q: { ...q, id, course: own, origin: "local", created: when(q.created), modified: when(q.modified) } });
    map.set(raw.id, id);
    courses[own] = (courses[own] || 0) + 1;
    added++;
  }
  if (added) bkKeep();                                      // (a backup restored asks too)
  return { map, added, refused, courses };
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
    && key(p.meta?.topic) && keys(p.meta?.secondary_topics) && key(p.meta?.kind) && keys(p.meta?.skills) && keys(p.meta?.formulas, BK_REL) && keys(p.depends_on) && (p.given == null || Array.isArray(p.given) && p.given.every(r => typeof r?.s === "string" || typeof r?.tex === "string"));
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
           derived_from: q.derived_from ? { id: q.derived_from.id } : undefined };
}
