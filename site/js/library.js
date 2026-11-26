// My library: the saved papers and your own questions, kept in this browser, each course its own. One page with both
// lists: Saved papers as rows, My questions as cards with their pictures; everything on an item in its ⋯ (a click
// opens it); each list has Select, which ticks items (a click, shift-click for a run) for a bar that acts on them. Your
// questions (bank.js) are found by a search box, the type as a switch and the units as chips; a line says where they
// are kept, with a backup to download; Import takes files (the page's one button, or dropped anywhere on it); a question
// still lacking something important (eddetails.js) has a badge on its picture, one whose bank question has changed
// since you copied it says so. The saved papers are the builder's (opened there).

const LB = { selecting: null, picked: new Set(), anchor: null, q: "", unit: "", type: "", toMine: false };   // toMine: My questions scrolled to (the editor's way back)
perCourse(LB, () => ({ selecting: null, picked: new Set(), anchor: null, q: "", unit: "", type: "" }));
const lbMine = () => C.mine || [];
const lbPapers = () => [...bdPaperList()].sort((a, b) => b.at - a.at);
function lbFound() {                                       // your questions as the search and filters leave them
  const words = findWords(LB.q);
  return lbMine().filter(e => { const text = haystack(e);
    return (!LB.unit || e.unit === LB.unit) && (!LB.type || sectionOf(e) === LB.type) && words.every(w => text.includes(w)); });
}
const lbSafari = () => /^((?!chrome|chromium|android|crios|fxios|edg).)*safari/i.test(navigator.userAgent);

// ---------- a saved paper (a row), one of your questions (a card) ----------
const lbTick = () => `<span class="lb-tick" aria-hidden="true">${icon("check")}</span>`;
const lbMore = key => iconbtn("more", "More", `data-act="lb-menu" data-v="${key}" aria-haspopup="true"`);
function lbPaper(p) {
  const key = `paper:${p.id}`, sel = LB.selecting === "paper", picked = LB.picked.has(key);
  const here = p.id === BD.current ? `<span class="tag">In the builder</span>` : "";
  return `<div class="lb-item lb-row" data-lb-open="${key}" ${sel ? `aria-selected="${picked}"` : ""}>${sel ? lbTick() : ""}<span class="lb-row-icon">${icon("build")}</span>
    <div class="lb-row-main"><b>${esc(p.title)} ${here}</b><span class="dim">${plural(p.snap.basket.length, "question")} · ${plural(bdSnapMarks(p.snap), "mark")} · changed ${dayWord(p.at)}</span></div>
    <div class="lb-row-actions">${sel ? "" : lbMore(key)}</div></div>`;
}
function lbQuestion(e) {
  const key = `q:${e.id}`, sel = LB.selecting === "q", picked = LB.picked.has(key), warn = dtWarnings(C.q[e.id]).map(w => w.text).join("; ");
  const badge = warn ? `<span class="lb-badge" role="img" title="${esc(warn)}" aria-label="${esc(warn)}">${icon("info")}</span>` : "";
  return `<div class="lb-item lb-card" data-lb-open="${key}" ${sel ? `aria-selected="${picked}"` : ""}>${sel ? lbTick() : ""}
    <div class="lb-thumb"><div class="thumb-box" data-thumb="${e.id}" data-whole="1"></div>${badge}</div>
    <div class="lb-meta"><b>${esc(shortLabel(e))} <span class="tag">${e.from ? "your copy" : "your own"}</span></b>
      ${bkBankChanged(e) ? `<span class="lb-changed">${icon("info")}The original question has changed</span>` : ""}
      <span class="lb-topic" data-unit="${e.unit || ""}"><i class="dot"></i><span class="oneline">${esc(shortTopic(e.topics[0]))}</span></span>
      <span>${plural(e.marks, "mark")} · changed ${dayWord(e.modified)}</span></div>
    <div class="lb-acts">${sel ? "" : `${btn("Edit", "edit", { sm: true, attrs: `data-act="edit" data-id="${e.id}"` })}${lbMore(key)}`}</div></div>`;
}

// ---------- finding your questions: a search box, the type as a switch, the units as chips ----------
function lbFind() {
  return `<div class="lb-tools"><label class="field search lb-search">${icon("search")}<input type="search" id="lb-q" placeholder="Search your questions" aria-label="Search your questions" value="${esc(LB.q)}" autocomplete="off"></label>
    ${sectioned() ? tabs([["", "All"], ...courseSections()], LB.type, "lb-type", "choice") : ""}
    <div class="chips">${C.units.filter(u => !u.off).map(u => `<button class="chip lb-unit" data-act="lb-unit" data-v="${u.id}" data-unit="${u.id}" aria-pressed="${LB.unit === u.id}">${esc(u.short)}</button>`).join("")}</div></div>`;
}
// where yours are kept, with a backup (Safari clears a site's storage after 7 days without a visit)
// (none kept: this browser keeps nothing, as with blocked site data; said here and once in the editor)
const lbKept = () => `<div class="lb-kept">${icon("info")}<span>${!BK.db ? "Your questions are not being saved because this browser is blocking site data. Download them from My library before you leave to keep them."
  : lbSafari() ? "Your questions are stored on this device, and Safari will delete them after 7 days of inactivity. Download a backup to preserve them, or to import them on another device."
  : "Your questions are stored on this device. To transfer them to another device, download a backup and import it there."}</span>
  ${btn("Download backup (all courses)", "download", { sm: true, attrs: `data-act="lb-backup" ${BK.recs.size ? "" : "disabled"}` })}</div>`;

// ---------- the page ----------
function lbSection(kind) {
  const isPaper = kind === "paper", items = isPaper ? lbPapers() : lbFound(), all = isPaper ? items : lbMine(), sel = LB.selecting === kind;
  const head = `<div class="lb-sechead"><h2>${isPaper ? "Saved papers" : "My questions"} <span class="count">${all.length}</span></h2><div class="ph-actions">
    ${all.length ? btn(sel ? "Done" : "Select", sel ? "check" : "select", { kind: sel ? "primary" : "", attrs: `data-act="lb-select" data-v="${kind}" aria-pressed="${sel}"` }) : ""}
    ${isPaper ? btn("New paper", "plus", { attrs: 'data-act="lb-new"' }) : btn("New question", "plus", { attrs: 'data-act="new-question"' })}</div></div>`;
  let body;
  if (!all.length) body = isPaper
    ? panel("", `<div class="empty"><span class="empty-icon">${icon("build")}</span><h2>No saved papers yet</h2><p>Papers you save in the builder appear here.</p>${btn("Start a paper", "plus", { kind: "primary", attrs: 'data-act="lb-new"' })}</div>`)
    : panel("", `<div class="empty"><span class="empty-icon">${icon("edit")}</span><h2>No questions of your own yet</h2><p>Questions you edit or create appear here.</p>
        <div class="row">${btn("Browse questions", "browse", { kind: "primary", attrs: 'data-go="browse"' })}${btn("New question", "plus", { attrs: 'data-act="new-question"' })}</div></div>`);
  else if (isPaper) body = panel("", items.map(lbPaper).join(""), { cls: `list${sel ? " lb-selecting" : ""}`, flush: true });
  else body = `${lbFind()}${items.length ? `<div class="lb-cards${sel ? " lb-selecting" : ""}">${items.map(lbQuestion).join("")}</div>` : `<p class="hint lb-none">None of your questions match.</p>`}`;
  return `<section class="lb-sec" id="${isPaper ? "lb-papers" : "lb-mine"}">${head}${isPaper ? "" : lbKept()}${body}${sel ? lbBar(kind, items) : ""}</section>`;
}
function lbBar(kind, items) {                              // the selection's bar: what is ticked, and what can be done with it
  const n = LB.picked.size, word = kind === "paper" ? "paper" : "question";
  return `<div class="lb-bar"><b>${n ? `${plural(n, word)} selected` : `Click ${word}s to select them`}</b><span class="grow"></span>
    ${btn(n === items.length ? "Select none" : "Select all", "", { sm: true, kind: "ghost", attrs: `data-act="lb-all" data-v="${kind}"` })}
    ${kind === "q" ? btn("Add to the paper", "plus", { sm: true, attrs: `data-act="lb-badd" ${n ? "" : "disabled"}` }) : ""}
    ${btn("Download", "download", { sm: true, attrs: `data-act="lb-bdown" ${n ? "" : "disabled"}` })}${btn("Delete", "trash", { sm: true, kind: "danger", attrs: `data-act="lb-bdel" ${n ? "" : "disabled"}` })}
    ${btn("Done", "", { sm: true, kind: "primary", attrs: 'data-act="lb-select" data-v="done"' })}</div>`;
}
function lbRender(main) {
  const keepFocus = document.activeElement?.id === "lb-q" ? document.activeElement.selectionStart : null;
  main.innerHTML = `<div class="lb">${pagehead("My library", "", btn("Import", "upload", { attrs: 'data-act="lb-import"' }))}${lbSection("paper")}${lbSection("q")}</div>`;
  observeThumbs(main);
  if (keepFocus != null) { const q = $("#lb-q"); q.focus(); q.setSelectionRange(keepFocus, keepFocus); }
  if (LB.toMine) { LB.toMine = false; requestAnimationFrame(() => $("#lb-mine")?.scrollIntoView({ block: "start" })); }
}
const renderLibrary = lbRender;
onRoute(() => { LB.selecting = null; LB.picked.clear(); });

// ---------- importing: Import picks files, or they are dropped anywhere on the page. Questions and banks of them come
// into My questions (bank.js, checked first); a paper file into its course's saved papers, with the questions of the
// file's own it holds (paper.js) ----------
async function lbImported(files) {
  if (!files.length) return;
  const { added, refused: alone, papers, other, courses, sets } = await bkImport(files), took = [];
  for (const data of papers) took.push(await bdImportPaper(data));
  const refused = alone + sum(took.filter(Boolean), t => t.refused);   // (a paper's questions left out too)
  const fresh = took.filter(t => t && !t.same), here = fresh.filter(t => t.course.id === C.id), there = fresh.filter(t => t.course.id !== C.id), bad = took.filter(t => !t).length + other;
  const elsewhere = Object.entries(courses).filter(([c]) => c !== C.id).map(([c, n]) => `${plural(n, "question")} to ${shortName(SITE.courses.find(x => x.id === c))}'s`);
  const said = [courses[C.id] ? `${plural(courses[C.id], "question")} added to My questions` : "", ...elsewhere, refused ? `${plural(refused, "question")} could not be read and ${refused === 1 ? "was" : "were"} skipped` : "",
    ...here.map(t => `“${t.title}” added to Saved papers`), ...there.map(t => `“${t.title}” added to ${shortName(t.course)}'s saved papers`),
    sets ? `${plural(sets, "practice set")} added` : "", bad ? `${plural(bad, "file")} not a question or paper file` : ""].filter(Boolean);
  toast(said.length ? `${said.join("; ")}.`.replace(/^./, c => c.toUpperCase()) : "These questions are already in your library.", here.length === 1 ? () => bdOpenPaper(here[0].id) : null, "Open");
  if (added || sets || took.some(Boolean)) redraw();
}
const shortName = c => `${LEVELS.find(l => l[1] === c.level)?.[2] || c.level} ${subjectName(c.subject)}`;   // ("H Physics": another course)
function lbPick() {
  const input = document.createElement("input");
  input.type = "file";
  input.multiple = true;
  input.accept = ".json";
  input.onchange = () => lbImported([...input.files]);
  input.click();
}
let lbDragDepth = 0;
const lbOnPage = () => state.page === "library";
const lbFiles = ev => [...(ev.dataTransfer?.types || [])].includes("Files");
document.addEventListener("dragenter", ev => {
  if (!lbOnPage() || !lbFiles(ev)) return;
  lbDragDepth++;
  if (!$(".lb-dropall")) $("#app").insertAdjacentHTML("beforeend", `<div class="lb-dropall">${icon("upload")}<b>Drop to import</b><span>Questions go to My questions</span></div>`);
});
document.addEventListener("dragover", ev => { if (lbOnPage() && lbFiles(ev)) ev.preventDefault(); });
document.addEventListener("dragleave", () => { if (lbOnPage() && --lbDragDepth <= 0) { lbDragDepth = 0; $(".lb-dropall")?.remove(); } });
document.addEventListener("drop", ev => {
  if (!lbOnPage() || !ev.dataTransfer?.files?.length) return;
  ev.preventDefault();
  lbDragDepth = 0;
  $(".lb-dropall")?.remove();
  lbImported([...ev.dataTransfer.files]);
});

// ---------- actions ----------
const lbFileName = ids => ids.length === 1 ? `${shortLabel(C.byId[ids[0]])}.json` : `My questions (${C.name}, ${new Date().toISOString().slice(0, 10)}).json`;
function lbDelete(keys) {                                  // (papers and questions, back with Undo; questions a paper uses: asked first)
  const ids = keys.filter(k => k.startsWith("q:")).map(k => k.slice(2));
  const uses = basket => basket.some(id => ids.includes(id)), saved = lbPapers().filter(p => p.id !== BD.current && uses(p.snap.basket));
  const using = [...(uses(state.basket) ? [`“${BD.title}”, being built`] : []), ...saved.map(p => `“${p.title}”`)];
  if (using.length) return dialog(ids.length === 1 ? "Delete a question a paper uses?" : "Delete questions papers use?",
    `<p>${esc(using.join(", "))} ${using.length === 1 ? "uses" : "use"} ${ids.length === 1 ? "it" : "some of them"}. Deleting also removes ${ids.length === 1 ? "it" : "them"} from ${using.length === 1 ? "that paper" : "those papers"}.</p>`,
    [["Keep", "", null], ["Delete", "danger", () => lbDeleteNow(keys)]]);
  if (keys.length > 1) return dialog(`Delete ${plural(keys.length, keys.every(k => k.startsWith("paper:")) ? "paper" : keys.every(k => k.startsWith("q:")) ? "question" : "item")}?`, "",   // (several: asked first)
    [["Keep", "", null], ["Delete", "danger", () => lbDeleteNow(keys)]]);
  lbDeleteNow(keys);
}
function lbDeleteNow(keys) {
  const papers = bdPaperList(), before = { papers: structuredClone(papers), current: BD.current, saved: BD.savedSig, basket: [...state.basket] };
  const ids = [];
  for (const k of keys) {
    const [kind, id] = k.split(":");
    if (kind === "paper") { const i = papers.findIndex(p => p.id === id); if (i >= 0) papers.splice(i, 1); if (BD.current === id) { BD.current = null; BD.savedSig = null; } }
    else ids.push(id);
    LB.picked.delete(k);
  }
  for (const p of papers) p.snap.basket = p.snap.basket.filter(id => !ids.includes(id));   // (a question gone: out of the papers too)
  state.basket = state.basket.filter(id => !ids.includes(id));
  const putBack = ids.length ? bkDelete(ids) : () => {};
  setActiveNav();
  bdKeepNow();
  redraw();
  toast(`Deleted ${keys.length === 1 ? "it" : plural(keys.length, keys[0].startsWith("paper") ? "paper" : "question")}`, () => {
    putBack();
    papers.splice(0, papers.length, ...before.papers); BD.current = before.current; BD.savedSig = before.saved; state.basket = before.basket;
    setActiveNav(); bdKeepNow(); redraw();
  }, "Undo", true);                                        // (the Undo stays until it is closed)
}
// A question of yours renamed (its ⋯'s Rename: the maintainer, 2026-11-05), as a paper is: in a window, empty for its
// name as made; the editor's copy of it, if it is the one last opened there, named with it
function lbRenameQuestion(id) {
  const e = C.byId[id];
  let name = bkName(C.q[id]) || bkDefaultLabel(e, true);
  const done = async () => {
    const v = name.trim().slice(0, 120), now = v === bkDefaultLabel(e, true) || v === bkDefaultLabel(e, false) ? "" : v;
    if (now === bkName(C.q[id])) return;
    await bkRename(id, now);
    if (typeof ED !== "undefined" && ED.id === id && ED.course === C.id && ED.q) {
      const clean = !edDirty();
      ED.q.meta = { ...ED.q.meta, summary: now };
      if (clean) ED.saved = edSnap();
    }
    redraw();
  };
  dialog("Rename the question", `<label class="field wide"><span class="sr">The question's name</span><input type="text" id="lb-qrename" maxlength="120" value="${esc(name)}" autocomplete="off"></label>
    <p class="hint">If left empty, its original name is used: ${esc(bkDefaultLabel(e, true))}.</p>`, [["Cancel", "", null], ["Rename", "primary", done]]);
  const input = $("#lb-qrename");
  input.oninput = () => { name = input.value; };
  input.onkeydown = ev => { if (ev.key === "Enter") { ev.preventDefault(); $("#layer").innerHTML = ""; done(); } };
  input.focus(); input.select();
}
async function lbDuplicate(key) {
  const [kind, id] = key.split(":");
  if (kind === "paper") { const p = bdPaperList().find(x => x.id === id); bdCopyOf(p.snap, p.title); }
  else await bkDuplicate(id);
  redraw();
  toast("Duplicated");
}
function lbToggle(key, run) {                              // a tick, or (shift-click) the run from the last one ticked
  const keys = $$(`[data-lb-open^="${key.split(":")[0]}:"]`).map(el => el.dataset.lbOpen);
  if (run && LB.anchor && keys.includes(LB.anchor)) {
    const [a, b] = [keys.indexOf(LB.anchor), keys.indexOf(key)].sort((x, y) => x - y);
    for (const k of keys.slice(a, b + 1)) LB.picked.add(k);
  } else if (LB.picked.has(key)) LB.picked.delete(key); else LB.picked.add(key);
  LB.anchor = key;
  redraw();
}
document.addEventListener("click", ev => {
  if (!lbOnPage()) return;
  const t = ev.target.closest("[data-act]");
  const item = !t && !ev.target.closest("input, label, a, button") ? ev.target.closest("[data-lb-open]") : null;
  if (item) {                                              // an item: ticked while selecting, else opened (a paper in the builder, a question on its page)
    const key = item.dataset.lbOpen, [kind, id] = key.split(":");
    if (LB.selecting === (kind === "paper" ? "paper" : "q")) return lbToggle(key, ev.shiftKey);
    if (kind === "paper") return bdOpenPaper(id);
    return go("question", id);
  }
  if (t?.dataset.act === "bd-open") { if (t.closest(".pop")) closePop(); return bdOpenPaper(t.dataset.v); }   // (the builder's own handler is for its page)
  if (!t?.dataset.act?.startsWith("lb-")) return;
  const d = t.dataset;
  if (d.scrim && ev.target !== t) return;
  if (t.closest(".pop")) closePop();
  const qIds = () => [...LB.picked].filter(k => k.startsWith("q:")).map(k => k.slice(2));
  switch (d.act) {
    case "lb-new": return bdNewPaper();
    case "lb-select": LB.selecting = d.v === "done" || LB.selecting === d.v ? null : d.v; LB.picked.clear(); LB.anchor = null; return redraw();
    case "lb-all": {
      const keys = $$(`[data-lb-open^="${d.v === "paper" ? "paper" : "q"}:"]`).map(el => el.dataset.lbOpen), all = keys.every(k => LB.picked.has(k));
      for (const k of keys) all ? LB.picked.delete(k) : LB.picked.add(k);
      return redraw();
    }
    case "lb-menu": {
      const [kind, id] = d.v.split(":");
      if (kind === "paper") return openPop(t, `<div class="pop-list">${popItem(`data-act="bd-open" data-v="${id}"`, "Open in the builder", "build")}${popItem(`data-act="lb-rename" data-v="${id}"`, "Rename", "edit")}${popItem(`data-act="lb-dup" data-v="${d.v}"`, "Duplicate", "copy")}
        ${popItem(`data-act="lb-pdown" data-v="${id}"`, "Download as a file", "download")}<div class="pop-sep">${popItem(`data-act="lb-del" data-v="${d.v}"`, "Delete", "trash", { danger: true })}</div></div>`);
      const inPaper = state.basket.includes(id);
      return openPop(t, `<div class="pop-list">${popItem(`data-go="question" data-arg="${id}"`, "Open", "eye")}${popItem(`data-act="edit" data-id="${id}"`, "Edit", "edit")}${popItem(`data-act="lb-qrename" data-v="${id}"`, "Rename", "text")}
        ${popItem(`data-act="lb-add" data-v="${id}"`, inPaper ? "Remove from the paper" : "Add to the paper", inPaper ? "check" : "plus")}${popItem(`data-act="lb-dup" data-v="${d.v}"`, "Duplicate", "copy")}
        ${popItem(`data-act="lb-down" data-v="${id}"`, "Download as a file", "download")}<div class="pop-sep">${popItem(`data-act="lb-del" data-v="${d.v}"`, "Delete", "trash", { danger: true })}</div></div>`);
    }
    case "lb-add": return toggleBasket(d.v);
    case "lb-rename": return bdRename(bdPaperList().find(p => p.id === d.v));
    case "lb-qrename": return lbRenameQuestion(d.v);
    case "lb-dup": return lbDuplicate(d.v);
    case "lb-del": return lbDelete([d.v]);
    case "lb-down": return bkDownload(lbFileName([d.v]), bkFile([d.v]));
    case "lb-backup": return bkDownload(`My questions (${new Date().toISOString().slice(0, 10)}).json`, bkBackup());
    case "lb-pdown": { const p = bdPaperList().find(x => x.id === d.v); return p && bdDownloadPaper(p.title, p.snap); }
    case "lb-bdown": {                                     // (the papers ticked: a file each; the questions: one bank file)
      const ids = qIds();
      for (const k of LB.picked) if (k.startsWith("paper:")) { const p = bdPaperList().find(x => x.id === k.slice(6)); if (p) bdDownloadPaper(p.title, p.snap); }
      return ids.length ? bkDownload(lbFileName(ids), bkFile(ids)) : undefined;
    }
    case "lb-badd": return addToPaper(qIds());
    case "lb-bdel": return lbDelete([...LB.picked]);
    case "lb-unit": LB.unit = LB.unit === d.v ? "" : d.v; return redraw();
    case "lb-type": LB.type = d.v; return redraw();
    case "lb-import": return lbPick();
  }
});
document.addEventListener("input", ev => { if (ev.target.id === "lb-q") { LB.q = ev.target.value; redraw(); } });
document.addEventListener("keydown", ev => {
  if (ev.key === "Escape" && LB.selecting && lbOnPage() && !$(".pop-layer") && !$("#layer").innerHTML) { LB.selecting = null; LB.picked.clear(); redraw(); }
});
