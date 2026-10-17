// Your questions, kept in this browser (docs/editor_design.md, round 5): copies of the bank's questions and new ones,
// each with its last 10 versions; what is not saved is kept as a draft. (The prototype keeps them in localStorage;
// the site will use IndexedDB.) How changes are kept is round 5's choice (BANK.mode): "button", saved by Save (the
// plan's way: a draft kept until then, so a reload loses nothing; Cancel discards it, after asking), or "auto", saved
// as they are made (the copy made by the first change; a version kept of how it was each time it is opened to
// change; Done to leave; a copy left as the bank has it is not kept). Both: Versions, to look at an earlier one or go
// back to it, the bank's question last; a note when the bank's question has changed since the copy was made (the
// prototype pretends, from its bar); a new question; My questions as My library lists them, with a backup to download.
"use strict";

const BANK = { mode: "button", changed: false, ctx: "browse", open: null };   // (open: proto.js's, to edit one of yours)
const BK = "ed-bank5", BK_DRAFT = "ed-draft5", BK_VERSIONS = 10;
const bkAll = () => store.get(BK, {});
function bkWrite(all) {                                     // (false, and said, when the browser's storage is full)
  try { localStorage.setItem(`qb-${BK}`, JSON.stringify(all)); return true; }
  catch { toast("This browser's storage is full: download a backup, then delete some of your questions"); return false; }
}
const bkCopiesOf = id => Object.values(bkAll()).filter(r => r.from === id).sort((a, b) => b.modified - a.modified);
const bkHash = id => hashOf(edSnap(ED.data.questions[id]));
const bkChanged = rec => !!rec?.from && (BANK.changed || bkHash(rec.from) !== rec.hash);
function bkQuestion(rec) {                                  // a kept question as the editor and the renderer take it
  const orig = rec.from && ED.data.questions[rec.from];
  return { ...structuredClone(rec.q), maths: { ...(orig?.maths || {}), ...(rec.q.maths || {}) } };
}
function bkStored(q, orig) {                                // what is kept: the question, less the formulas the bank's already has
  const { maths = {}, ...rest } = q;
  return { ...structuredClone(rest), maths: Object.fromEntries(Object.entries(maths).filter(([k]) => !orig?.maths?.[k])) };
}
function bkWhen(t) {
  const d = new Date(t), now = new Date(), hm = d.toTimeString().slice(0, 5);
  if (d.toDateString() === now.toDateString()) return `today at ${hm}`;
  if (d.toDateString() === new Date(now - 86400000).toDateString()) return `yesterday at ${hm}`;
  return `on ${d.toLocaleDateString("en-GB", { day: "numeric", month: "short" })}`;
}
const bkTitle = () => ED.isNew ? (ED.q.meta?.summary_clean || (ED.q.type === "mcq" ? "Your new multiple-choice question" : "Your new written question"))
  : ED.lid ? `Your copy of ${edTitle(ED.orig)}` : edTitle(ED.orig);
const bkWhat = () => ED.isNew ? "a question of your own" : ED.lid ? `your copy of ${edTitle(ED.orig)}`
  : `the bank's question (your copy is made ${BANK.mode === "auto" ? "at your first change" : "when you save"})`;
function bkToast(msg, label, fn) {                          // a toast with its own button
  const t = html(`<div class="toast" role="status"><span>${esc(msg)}</span><button class="btn ghost sm"><span class="lbl">${esc(label)}</span></button></div>`).firstChild;
  t.querySelector("button").onclick = () => { fn(); t.remove(); };
  $("#toasts")?.appendChild(t);
  setTimeout(() => t.classList.add("leaving"), 6000);
  setTimeout(() => t.remove(), 6400);
}
function bkDownload(name, obj) {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([JSON.stringify(obj)], { type: "application/json" }));
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}
const bkFile = rec => ({ ...bkQuestion(rec), id: rec.id, origin: "local", created: new Date(rec.created).toISOString(), modified: new Date(rec.modified).toISOString(),
  ...(rec.from ? { derived_from: { id: rec.from, hash: String(rec.hash) } } : {}) });

// ---------- opening: a bank question (a copy made later), one of yours, a new one ----------
function bkOpenBank(id) {
  const orig = ED.data.questions[id];
  edOpen(structuredClone(orig), orig);
  Object.assign(ED, { id, lid: null, from: id, isNew: false, savedAt: null });
  bkSession();
}
function bkOpenLocal(lid) {
  const rec = bkAll()[lid], orig = rec.from ? ED.data.questions[rec.from] : null, q = bkQuestion(rec);
  edOpen(q, orig || structuredClone(q));                    // (a new question: its first state stands for the original)
  Object.assign(ED, { id: rec.from || lid, lid, from: rec.from, isNew: !rec.from, savedAt: rec.modified });
  bkSession();
}
const bkKey = () => ED.lid || `bank:${ED.from}`;
function bkSession() {                                      // (the Save button: a draft from before put back, which Undo takes out)
  Object.assign(ED, { openSnap: ED.saved, openAt: Date.now(), versionKept: false, madeNow: false, view: null, draftSnap: null });
  const d = BANK.mode === "button" && store.get(`${BK_DRAFT}:${bkKey()}`);
  if (!d?.snap || d.snap === ED.saved) return;
  ED.undo.push(ED.saved);
  Object.assign(ED.q, JSON.parse(d.snap));
  if (ED.q.answer === null) delete ED.q.answer;
  ED.draftSnap = d.snap;
  setTimeout(() => bkToast(`Your changes not saved, from ${bkWhen(d.at)}, are back`, "Discard them", () => { edRestore(ED.saved); bkClearDraft(); }), 0);
}
function bkClearDraft(key = bkKey()) {
  try { localStorage.removeItem(`qb-${BK_DRAFT}:${key}`); } catch {}
  if (key === bkKey()) ED.draftSnap = null;
}

// ---------- saving ----------
let bkTimer = 0;
function bkTouch() {                                        // (edRefreshChrome, after every change: a draft written, or the change saved, soon)
  if (!ED.q) return;
  const snap = edSnap();
  if (snap === (BANK.mode === "auto" ? ED.saved : ED.draftSnap ?? ED.saved)) return;
  clearTimeout(bkTimer);
  bkTimer = setTimeout(bkFlush, BANK.mode === "auto" ? 700 : 400);
}
function bkFlush() {
  clearTimeout(bkTimer); bkTimer = 0;
  if (!ED.q) return;
  const snap = edSnap();
  if (BANK.mode === "auto") { if (snap !== ED.saved && bkSaveNow(true).first) toast("Your copy is in My questions: your changes are saved as you make them"); return; }
  if (snap === ED.saved) bkClearDraft();
  else { store.set(`${BK_DRAFT}:${bkKey()}`, { at: Date.now(), snap }); ED.draftSnap = snap; }
}
function bkSaveNow(auto) {                                  // {ok, first}: your copy made the first time; a version kept
  const snap = edSnap(), now = Date.now(), all = bkAll(), first = !ED.lid || !all[ED.lid];
  const rec = first ? { id: `local-${now.toString(36)}`, from: ED.from, hash: ED.from ? bkHash(ED.from) : null, created: now, versions: [], paper: BANK.ctx === "build" } : all[ED.lid];
  if (auto) { if (!first && !ED.versionKept && ED.openSnap !== snap) { rec.versions.unshift({ at: ED.openAt, snap: ED.openSnap, why: "open" }); ED.versionKept = true; } }
  else if (rec.versions[0]?.snap !== snap) rec.versions.unshift({ at: now, snap, why: "save" });
  rec.versions = rec.versions.slice(0, BK_VERSIONS);
  rec.q = bkStored(ED.q, ED.isNew ? null : ED.orig);
  rec.modified = now;
  all[rec.id] = rec;
  if (!bkWrite(all)) return { ok: false };
  if (first) { ED.lid = rec.id; ED.madeNow = true; navigator.storage?.persist?.().catch(() => {}); }   // (the first save asks to be kept)
  ED.saved = snap; ED.savedAt = now;
  if (ED.from) bkClearDraft(`bank:${ED.from}`);
  bkClearDraft();
  edRefreshChrome();
  return { ok: true, first };
}
function edSave() {                                         // Save (Ctrl+S)
  if (ED.showOrig) return toast("Back to your copy first");
  if (ET) txEnd({ quiet: true });
  if (BANK.mode === "auto") { bkFlush(); return toast(ED.lid ? "Saved: your changes are saved as you make them" : "Nothing changed yet"); }
  const { ok, first } = bkSaveNow(false);
  if (!ok) return;
  const w = dtWarnings();
  toast(`${first ? "Saved: your copy is in My questions" : "Saved"}${w.length ? `, with ${w.length === 1 ? "one thing" : `${w.length} things`} to finish (the Question tab says what)` : ""}`);
  edPanels();
}
function edStatus() {                                       // [text, kind]: what the page says of saving
  const at = ED.savedAt ? ` ${bkWhen(ED.savedAt)}` : "";
  if (BANK.mode === "auto") {
    if (bkTimer && edSnap() !== ED.saved) return ["Saving…", "saving"];
    return ED.lid ? [`Saved in My questions${at}`, "saved"] : ["Your copy is made at your first change", "clean"];
  }
  if (edDirty()) return [ED.lid ? "Unsaved changes" : "Unsaved changes · your copy is made when you save", "dirty"];
  return ED.lid ? [`Saved in My questions${at}`, "saved"] : ["No changes yet", "clean"];
}
function edLeave(then) {                                    // Cancel (asks first when there are changes not saved), or Done
  if (BANK.mode === "auto") {
    bkFlush();
    if (ED.madeNow && ED.lid && ED.from && edSnap() === edSnap(ED.orig)) {   // (a copy made this time, left as the bank has it, is not kept)
      const all = bkAll(); delete all[ED.lid]; bkWrite(all); ED.lid = null;
      toast("Your copy was as the bank has it, so it was not kept");
    }
    return then();
  }
  if (!edDirty()) { bkClearDraft(); return then(); }
  dialog("Discard your changes?", `<p>The changes you have not saved will go${ED.lid ? "" : ", and no copy is made"}. (While you edit they are kept as a draft, so a reload or a closed tab loses nothing.)</p>`,
    [["Keep editing", "", null], ["Discard changes", "danger", () => { bkClearDraft(); then(); }]]);
}

// ---------- versions; the bank's question changed ----------
const bkVersionName = v => v.why === "open" ? `As it was ${bkWhen(v.at)}` : `Saved ${bkWhen(v.at)}`;
function bkVersionsHtml() {
  const rec = ED.lid && bkAll()[ED.lid], vs = rec?.versions || [];
  const row = (title, sub, acts = "", cls = "") => `<div class="bk-v ${cls}"><div class="bk-vt"><b>${esc(title)}</b>${sub ? `<span class="dim">${esc(sub)}</span>` : ""}</div>${acts ? `<div class="bk-vacts">${acts}</div>` : ""}</div>`;
  const acts = i => `${btn("Show", "eye", { sm: true, kind: "ghost", attrs: `data-bk="show" data-v="${i}"` })}${btn("Go back to it", "reset", { sm: true, kind: "ghost", attrs: `data-bk="restore" data-v="${i}"` })}`;
  const now = row("Now", BANK.mode === "button" && edDirty() ? "with changes not saved yet" : ED.lid ? "as saved" : "nothing saved yet", "", "cur");
  const none = vs.length ? "" : `<p class="hint bk-vnone">${BANK.mode === "auto" ? "How it was each time you come back to change it is kept: the last 10." : "Each save keeps a version: the last 10."}</p>`;
  const bank = ED.isNew ? "" : row("The bank's question", bkChanged(rec) ? "as the bank has it now (it changed after you copied it)" : "what your copy started from", acts("bank"), "bank");
  return `<div class="bk-versions"><b class="dt-poph">Versions</b>${now}${vs.map((v, i) => row(bkVersionName(v), "", acts(i))).join("")}${none}${bank}</div>`;
}
function bkVersion(i) {                                     // {name, snap} of a version, or the bank's question
  if (i === "bank") return { name: "The bank's question", snap: edSnap(ED.orig) };
  const v = bkAll()[ED.lid]?.versions?.[+i];
  return v && { name: bkVersionName(v), snap: v.snap };
}
function bkShow(i) {
  if (ET) txEnd({ quiet: true });
  ED.sels = []; ED.inside = null; ED.tbSel = null; ED.hover = null;
  if (i === "bank") { ED.view = null; ED.showOrig = true; return edRefresh(); }
  const v = bkVersion(i);
  if (!v) return;
  ED.view = { ...v, i, q: { ...ED.q, ...JSON.parse(v.snap) } };
  ED.showOrig = true;
  edRefresh();
}
function bkRestore(i) {
  const v = bkVersion(i);
  if (!v) return;
  if (ET) txEnd({ quiet: true });
  ED.showOrig = false; ED.view = null; ED.sels = []; ED.inside = null; ED.tbSel = null;
  edChange(q => { Object.assign(q, JSON.parse(v.snap)); if (q.answer === null) delete q.answer; });
  toast(i === "bank" ? "Back to the bank's question" : `Back to the version: ${v.name.toLowerCase()}`, () => edUndo());
}
function bkViewNote() {                                     // over the sheets while a version or the bank's question is shown
  const v = ED.view;
  return html(`<div class="ed-orig-note">${icon("eye")}<span><b>${esc(v ? v.name : "The original question")}</b>, ${v ? "a version of your copy" : "as the bank has it"}. Nothing here can be changed.</span>
    ${v ? btn("Go back to this version", "reset", { sm: true, attrs: `data-bk="restore" data-v="${v.i}"` }) : ""}${btn(ED.isNew ? "Back to your question" : "Back to your copy", "", { sm: true, kind: v ? "primary" : "", attrs: 'data-ed="orig"' })}</div>`).firstChild;
}
function bkViewPanel() {
  const v = ED.view;
  return `<div class="ed-details"><div class="ed-phead"><b>${esc(v ? v.name : "The original")}</b></div><p class="hint">${v ? "An earlier version of your copy. Go back to it, or back to your copy as it is now." : "This is the question as the bank has it. Go back to your copy to change it."}</p>
    ${v ? btn("Go back to this version", "reset", { attrs: `data-bk="restore" data-v="${v.i}"` }) : ""}${btn("Back to your copy", "", { attrs: 'data-ed="orig"' })}
    ${!v && (edDirty() || ED.undo.length) ? btn("Reset my copy to this", "reset", { kind: "ghost", attrs: 'data-ed="resetall"' }) : ""}</div>`;
}
function bkBanner() {                                       // your copy, when the bank's question has changed since it was made
  const rec = ED.lid && bkAll()[ED.lid];
  if (!bkChanged(rec)) return null;
  return html(`<div class="ed-orig-note bk-changed">${icon("info")}<span><b>The bank's question has changed</b> since you copied it ${bkWhen(rec.created)}. Your copy stays as it is; nothing is merged.</span>
    ${btn("Show the bank's question", "eye", { sm: true, attrs: 'data-ed="orig"' })}</div>`).firstChild;
}

// ---------- a new question: a template in the course's current style, saved at once ----------
function bkTemplate(type) {
  const base = Object.values(ED.data.questions).filter(q => q.source.paper.startsWith("modern_")).sort((a, b) => b.source.paper.localeCompare(a.source.paper))
    .find(q => q.ms_style) || Object.values(ED.data.questions)[0];
  let n = 0;
  const next = () => `o${++n}`, text = (x, w) => ({ id: next(), t: "text", x, y: 0, w, paras: [{ runs: [] }] });
  const q = { format: 1, course: base.course, origin: "local", type, marks: type === "mcq" ? 1 : 0, meta: { unit: null, topics: [], kind: null, formulas: [], in_spec: "yes", summary: "", summary_clean: "" },
    parts: [], style: structuredClone(base.style), pieces: { stem: { w: 436.08, h: 13.29, objects: [{ id: next(), t: "slot", k: "num", x: 3.39, y: 0 }, text(24.76, 400)] } }, ms: {}, maths: {} };
  if (type === "mcq") {
    q.pieces.stem.h = 160;
    "ABCDE".split("").forEach((L, k) => q.pieces.stem.objects.push({ id: next(), t: "group", role: "option", key: L, x: 24.76, y: 40 + 18.87 * k, w: 150, h: 12.99,
      children: [{ id: next(), t: "slot", k: "key", x: 0, y: 0 }, text(28.43, 120)] }));
  } else {
    q.ms_style = structuredClone(base.ms_style);
    q.parts = [{ label: "a", marks: null, space: 150, meta: {} }];
    q.pieces.a = { w: 457.9, h: 13.29, objects: [{ id: next(), t: "slot", k: "label", part: "a", x: 27.6, y: 0 }, text(50.28, 380), { id: next(), t: "slot", k: "marks", part: "a", x: 457.9, y: 0 }] };
    q.ms.a = dtNewRow(q, null, "a", next);
  }
  return q;
}
function bkNew(type) {
  const now = Date.now(), all = bkAll(), id = `local-${now.toString(36)}`;
  const q = { ...bkTemplate(type), id };
  all[id] = { id, from: null, hash: null, created: now, modified: now, versions: [], paper: false, q };
  if (!bkWrite(all)) return;
  BANK.open(id);
  const t = ED.q.pieces.stem.objects.find(o => o.t === "text");
  txBegin({ fk: "q:stem", id: t.id }, null);
}
function bkNewDialog() {
  dialog("A new question", `<p>Which kind? A multiple-choice question starts with five options, A to E; a written one with a part, (a), and its marking. Either is in My questions at once.</p>`,
    [["Cancel", "", null], ["Written", "", () => bkNew("written")], ["Multiple choice", "primary", () => bkNew("mcq")]]);
}

// ---------- My questions (My library's), as the site lists them, with a backup ----------
const bkSafari = () => /^((?!chrome|chromium|android|crios|fxios).)*safari/i.test(navigator.userAgent);
function bkName(rec) {                                      // a copy: the bank's question; yours: its summary, else its first words
  if (rec.from) return edTitle(ED.data.questions[rec.from]);
  const words = (rec.q.pieces.stem?.objects || []).filter(o => o.t === "text").flatMap(o => o.paras.flatMap(p => p.runs.map(r => r.s || ""))).join("").trim();
  return rec.q.meta?.summary_clean || (words.length > 48 ? `${words.slice(0, 46).replace(/\s+\S*$/, "")}…` : words) || "A question of your own";
}
function bkCard(rec) {
  const q = bkQuestion(rec), w = dtWarnings(q), t = (q.meta?.topics || []).find(x => !dtIsSkill(x));
  return `<div class="lb-item lb-card bk-card" data-bk="edit" data-v="${rec.id}">
    <div class="lb-thumb"><div class="thumb-box" data-bk-thumb="${rec.id}"></div>${w.length ? `<span class="lb-badge" title="${esc(w.map(x => x.text).join("; "))}" aria-label="${esc(w.map(x => x.text).join("; "))}">${icon("info")}</span>` : ""}</div>
    <div class="lb-meta"><b>${esc(bkName(rec))} <span class="tag">${rec.from ? "your copy" : "your own"}</span></b>
      ${bkChanged(rec) ? `<span class="bk-tagchanged">${icon("info")}The bank's question has changed</span>` : ""}
      <span class="lb-topic" data-unit="${t?.split(".")[0] || ""}"><i class="dot"></i>${esc(t ? dtShort(t) : "No topic yet")}</span>
      <span>${plural(q.marks || 0, "mark")} · changed ${bkWhen(rec.modified)}</span></div>
    <div class="lb-acts">${btn("Edit", "edit", { sm: true, attrs: `data-bk="edit" data-v="${rec.id}"` })}${iconbtn("more", "More", `data-bk="menu" data-v="${rec.id}" aria-haspopup="true"`)}</div></div>`;
}
function bkMinePage(app) {
  const recs = Object.values(bkAll()).sort((a, b) => b.modified - a.modified);
  const keep = `<div class="bk-keep">${icon("info")}<span>Your questions are kept in this browser, on this device only${bkSafari() ? ", and Safari clears them after 7 days without a visit (unless this site is on your Home Screen)" : ""}. Download a backup now and then: Import puts it back, here or in another browser.</span>
    ${btn("Download a backup", "download", { sm: true, attrs: `data-bk="backup" ${recs.length ? "" : "disabled"}` })}</div>`;
  const body = recs.length ? `<div class="lb-cards">${recs.map(bkCard).join("")}</div>`
    : panel("", `<div class="empty"><span class="empty-icon">${icon("edit")}</span><h2>No questions of your own yet</h2><p>Edit a question in the bank and your copy is kept here, or start a new one.</p>${btn("New question", "plus", { kind: "primary", attrs: 'data-bk="new"' })}</div>`);
  app.innerHTML = `${siteBar()}<main class="main pr-outside">${pagehead("My library", `${plural(recs.length, "question")} of your own`)}
    <section class="lb-sec"><div class="lb-sechead"><h2>My questions <span class="count">${recs.length}</span></h2><div class="ph-actions">${btn("Import", "upload", { attrs: notHere })}${btn("New question", "plus", { attrs: 'data-bk="new"' })}</div></div>
    ${keep}${body}</section></main><div class="toasts" id="toasts"></div><div id="layer"></div>`;
  const all = bkAll();
  for (const box of $$("[data-bk-thumb]", app)) {
    const rec = all[box.dataset.bkThumb], q = bkQuestion(rec);
    const sh = sheet(drawQuestion(q, { num: q.source?.q ?? 1, marks: false }), { pad: 14 });
    box.appendChild(sh);
    sh.firstChild.style.zoom = Math.max(0.2, Math.min(PRINT, box.clientWidth / sh._fit.w));
  }
}
function bkMenu(t, lid) {
  const item = (act, ic, l, danger = false) => `<button class="pop-item${danger ? " danger" : ""}" data-bk="${act}" data-v="${lid}">${icon(ic)}<span class="pi-main"><b>${l}</b></span></button>`;
  edPop(t, `<div class="pop-list">${item("edit", "edit", "Edit")}${item("dup", "dup", "Duplicate")}${item("download", "download", "Download as a file")}<div class="pop-sep"></div>${item("delete", "trash", "Delete", true)}</div>`);
}
function bkDelete(lid) {
  const all = bkAll(), rec = all[lid], go = () => {
    delete all[lid]; bkWrite(all); outsidePage($("#app"));
    bkToast(`Deleted ${bkName(rec)}`, "Undo", () => { const a = bkAll(); a[lid] = rec; bkWrite(a); outsidePage($("#app")); });
  };
  if (rec.paper) return dialog("Delete it from your paper too?", `<p>Your paper (the one being built) uses this question: deleting it takes it out of the paper as well.</p>`, [["Keep it", "", null], ["Delete it", "danger", go]]);
  go();
}
document.addEventListener("click", ev => {
  const t = ev.target.closest("[data-bk]");
  if (!t || t.disabled) return;
  ev.preventDefault();
  const { bk: a, v } = t.dataset;
  if (t.closest(".ed-poplayer")) edPopClose();
  switch (a) {
    case "versions": return edPop(t, bkVersionsHtml(), "bk-vpop");
    case "show": return bkShow(v);
    case "restore": return bkRestore(v);
    case "new": return bkNewDialog();
    case "edit": return BANK.open(v);
    case "menu": return bkMenu(t, v);
    case "dup": { const all = bkAll(), now = Date.now(), id = `local-${now.toString(36)}`; all[id] = { ...structuredClone(all[v]), id, created: now, modified: now, versions: [], paper: false }; bkWrite(all); toast("Duplicated"); return outsidePage($("#app")); }
    case "download": { const rec = bkAll()[v]; return bkDownload(`${bkName(rec).replace(/[^\w ·-]+/g, "").replace(/\s+/g, "-").toLowerCase()}.json`, bkFile(rec)); }
    case "delete": return bkDelete(v);
    case "backup": { const recs = Object.values(bkAll()); return bkDownload(`my-questions-${new Date().toISOString().slice(0, 10)}.json`, { format: 1, kind: "bank", course: recs[0]?.q.course, questions: recs.map(bkFile), assets: {} }); }
  }
});

// ---------- empty texts on the sheet: a hint where the words go (a new question's, an option left empty) ----------
function bkEmptyHints(sf) {
  if (ED.showOrig) return;
  const parts = [];
  for (const b of edBoxes(sf)) {
    if (b.o.t !== "text" || txHasText(b.o) || (ET && edSame(ET.ref, b))) continue;
    const opt = b.parent && edBoxes(sf).find(x => x.fk === b.fk && x.id === b.parent)?.o;
    parts.push(`<div class="bk-empty" style="${edPx(b)}"><span>${opt?.role === "option" ? `Option ${esc(opt.key)}` : "Type here"}</span></div>`);
  }
  if (parts.length) sf.over.insertAdjacentHTML("beforeend", parts.join(""));
}
