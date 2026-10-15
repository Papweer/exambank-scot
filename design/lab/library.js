// My library (round 6), designed a step at a time: the saved papers and the user's own questions, kept in this
// browser. Decided (step 1): one page with both lists, Saved papers above as rows, My questions below as cards with
// their pictures; everything on an item in its ⋯ (a click opens it); each list has Select, which ticks items (a click,
// shift-click for a run) for a bar that downloads or deletes them. Step 2 is finding, importing and warnings, with
// what is open as options (qfind, imp, qwarn). The saved papers are the builder's (opened there); the questions are
// sample data, copies of bank questions drawn as their originals (the prototype has no editor).

const LB = { mine: null, selecting: null, picked: new Set(), anchor: null, q: "", unit: "", type: "" };
const LB_DAY = 864e5;
const LB_SAMPLE = [["local-1", "modern_2024_p2_q11", 0.2], ["local-2", "modern_2026_p2_q5", 2], ["local-3", "modern_2025_p1_q9", 5],
                   ["local-4", "modern_2023_p2_q4", 9, "No marking for (b)"], ["local-5", "modern_2022_p2_q7", 21]];
const lbMine = () => LB.mine ||= LB_SAMPLE.filter(([, from]) => BY_ID[from]).map(([id, from, days, warn]) => ({ id, from, at: Date.now() - days * LB_DAY, warn }));
const lbPapers = () => [...bdPaperList()].sort((a, b) => b.at - a.at);
function lbFound() {                                       // your questions as the search and filters leave them
  const words = LB.q.toLowerCase().split(/\s+/).filter(Boolean);
  return lbMine().filter(q => { const e = BY_ID[q.from], text = `${DATA.search[q.from] || ""} ${shortLabel(e)} ${e.topics.map(topicName).join(" ")}`.toLowerCase();
    return (!LB.unit || e.unit === LB.unit) && (!LB.type || e.type === LB.type) && words.every(w => text.includes(w)); });
}

// ---------- a saved paper (a row), one of the user's questions (a card) ----------
const lbTick = key => `<span class="lb-tick" aria-hidden="true">${icon("check")}</span>`;
const lbMore = key => iconbtn("more", "More", `data-act="lb-menu" data-v="${key}" aria-haspopup="true"`);
function lbPaper(p) {
  const key = `paper:${p.id}`, sel = LB.selecting === "paper", picked = LB.picked.has(key);
  const here = p.id === BD.current ? `<span class="tag">In the builder</span>` : "";
  return `<div class="lb-item lrow" data-lb-open="${key}" ${sel ? `aria-selected="${picked}"` : ""}>${sel ? lbTick(key) : ""}<span class="lrow-icon">${icon("build")}</span>
    <div class="lrow-main"><b>${esc(p.title)} ${here}</b><span class="dim">${plural(p.snap.basket.length, "question")} · ${bdSnapMarks(p.snap)} marks · changed ${bdWhen(p.at)}</span></div>
    <div class="lrow-actions">${sel ? "" : lbMore(key)}</div></div>`;
}
function lbQuestion(q) {
  const e = BY_ID[q.from], key = `q:${q.id}`, sel = LB.selecting === "q", picked = LB.picked.has(key), look = state.lab.qwarn;
  const warnLine = q.warn && look === "line" ? `<span class="lb-warn">${icon("info")}${esc(q.warn)}</span>` : "";
  const badge = q.warn && look === "badge" ? `<span class="lb-badge" title="${esc(q.warn)}">${icon("info")}</span>` : "";
  return `<div class="lb-item lb-card" data-lb-open="${key}" ${sel ? `aria-selected="${picked}"` : ""}>${sel ? lbTick(key) : ""}
    <div class="lb-thumb"><div class="thumb-box" data-thumb="${q.from}" data-whole="1"></div>${badge}</div>
    <div class="lb-meta"><b>${esc(shortLabel(e))} <span class="tag">your copy</span></b><span class="lb-topic" data-unit="${e.unit}"><i class="dot"></i>${esc(shortTopic(e.topics[0]))}</span>
      <span>${plural(e.marks, "mark")} · changed ${bdWhen(q.at)}</span>${warnLine}</div>
    <div class="lb-acts">${sel ? "" : lbMore(key)}</div></div>`;
}

// ---------- finding your questions (qfind: a search box; with unit and type chips; with a Filters menu) ----------
function lbFind() {
  const look = state.lab.qfind, units = UNITS.filter(u => u !== "OFF");
  const search = `<label class="field search lb-search">${icon("search")}<input type="search" id="lb-q" placeholder="Search your questions" aria-label="Search your questions" value="${esc(LB.q)}" autocomplete="off"></label>`;
  if (look === "chips") return `<div class="lb-tools">${search}${tabs([["", "All"], ["mcq", "Multiple choice"], ["written", "Written"]], LB.type, "lb-type", "choice")}
    <div class="chips">${units.map(u => `<button class="chip lb-unit" data-act="lb-unit" data-v="${u}" data-unit="${u}" aria-pressed="${LB.unit === u}">${esc(UNIT_SHORT[u])}</button>`).join("")}</div></div>`;
  if (look === "menu") {
    const on = [LB.unit && [`unit`, UNIT_SHORT[LB.unit]], LB.type && ["type", LB.type === "mcq" ? "Multiple choice" : "Written"]].filter(Boolean);
    return `<div class="lb-tools">${search}${btn(`Filters${on.length ? ` (${on.length})` : ""}`, "sliders", { attrs: 'data-act="lb-filters" aria-haspopup="true"' })}
      ${on.length ? `<div class="chips">${on.map(([k, l]) => `<button class="chip removable" data-act="lb-unfilter" data-v="${k}">${esc(l)}${icon("x")}</button>`).join("")}</div>` : ""}</div>`;
  }
  return `<div class="lb-tools">${search}</div>`;
}
const lbFilterMenu = () => `<div class="pop-pad stack lb-filtermenu"><b>Type</b>${tabs([["", "All"], ["mcq", "Multiple choice"], ["written", "Written"]], LB.type, "lb-type", "choice")}
  <b>Unit</b><div class="chips">${["", ...UNITS.filter(u => u !== "OFF")].map(u => `<button class="chip lb-unit" data-act="lb-unit" data-v="${u}" aria-pressed="${LB.unit === u}">${u ? esc(UNIT_SHORT[u]) : "Any"}</button>`).join("")}</div></div>`;

// ---------- the page ----------
function lbSection(kind) {
  const isPaper = kind === "paper", items = isPaper ? lbPapers() : lbFound(), all = isPaper ? items : lbMine(), sel = LB.selecting === kind;
  const head = `<div class="lb-sechead"><h2>${isPaper ? "Saved papers" : "My questions"} <span class="count">${all.length}</span></h2><div class="ph-actions">
    ${all.length ? btn(sel ? "Done" : "Select", sel ? "check" : "select", { kind: sel ? "primary" : "", attrs: `data-act="lb-select" data-v="${kind}" aria-pressed="${sel}"` }) : ""}
    ${btn("Import", "upload", { attrs: 'data-act="lb-import"' })}${isPaper ? btn("New paper", "plus", { attrs: 'data-act="lb-new"' }) : btn("New question", "plus", { attrs: 'data-act="edit"' })}</div></div>`;
  let body;
  if (!all.length) body = isPaper
    ? panel("", `<div class="empty"><span class="empty-icon">${icon("build")}</span><h2>No saved papers yet</h2><p>Papers you save in the builder appear here.</p>${btn("Start a paper", "plus", { kind: "primary", attrs: 'data-act="lb-new"' })}</div>`)
    : panel("", `<div class="empty"><span class="empty-icon">${icon("edit")}</span><h2>No questions of your own yet</h2><p>Edit a question in the bank and your copy is kept here.</p>${btn("Browse questions", "browse", { kind: "primary", attrs: 'data-go="browse"' })}</div>`);
  else if (isPaper) body = panel("", items.map(lbPaper).join(""), { cls: `list${sel ? " lb-selecting" : ""}`, flush: true });
  else body = `${lbFind()}${items.length ? `<div class="lb-cards${sel ? " lb-selecting" : ""}">${items.map(lbQuestion).join("")}</div>` : `<p class="hint lb-none">None of your questions match.</p>`}`;
  return `<section class="lb-sec" id="${isPaper ? "lb-papers" : "lb-mine"}">${head}${body}${sel ? lbBar(kind, items) : ""}</section>`;
}
function lbBar(kind, items) {                              // the selection's bar: what is ticked, and what can be done with it
  const n = LB.picked.size, word = kind === "paper" ? "paper" : "question";
  return `<div class="lb-bar"><b>${n ? `${plural(n, word)} selected` : `Click ${word}s to select them`}</b><span class="grow"></span>
    ${btn(n === items.length ? "Select none" : "Select all", "", { sm: true, kind: "ghost", attrs: `data-act="lb-all" data-v="${kind}"` })}
    ${kind === "q" ? btn("Add to the paper", "plus", { sm: true, attrs: `data-act="todo" data-msg="Prototype: your copies would go in the paper being built." ${n ? "" : "disabled"}` }) : ""}
    ${btn("Download", "download", { sm: true, attrs: `data-act="lb-bdown" ${n ? "" : "disabled"}` })}${btn("Delete", "trash", { sm: true, kind: "danger", attrs: `data-act="lb-bdel" ${n ? "" : "disabled"}` })}
    ${btn("Done", "", { sm: true, kind: "primary", attrs: 'data-act="lb-select" data-v="done"' })}</div>`;
}
function lbRender(main, which) {
  const keepFocus = document.activeElement?.id === "lb-q" ? document.activeElement.selectionStart : null;
  main.innerHTML = `<div class="lb">${pagehead("My library", `${plural(lbPapers().length, "paper")} · ${plural(lbMine().length, "question")} of your own`)}${lbSection("paper")}${lbSection("q")}</div>`;
  observeThumbs(main);
  if (keepFocus != null) { const q = $("#lb-q"); q.focus(); q.setSelectionRange(keepFocus, keepFocus); }
  if (which === "mine" && !LB.scrolled) { LB.scrolled = true; requestAnimationFrame(() => $("#lb-mine")?.scrollIntoView({ block: "start" })); }
}
function renderPapers(main) { lbRender(main, "papers"); }
function renderMine(main) { lbRender(main, "mine"); }
function renderLibrary(main) { lbRender(main, "library"); }
addEventListener("hashchange", () => { LB.scrolled = false; LB.selecting = null; LB.picked.clear(); });

// ---------- importing (imp: a button; a button and a drop anywhere on the page; a window) ----------
// The prototype imports nothing: it says what it would do with the file (a paper file to Saved papers, a question file
// or a bank to My questions).
const lbImported = files => toast(`Prototype: nothing is imported. ${files.length ? `“${files.map(f => f.name).join("”, “")}” would` : "A paper file would"} go to Saved papers, or My questions for questions.`);
function lbPick() {
  const input = document.createElement("input");
  input.type = "file";
  input.multiple = true;
  input.accept = ".json";
  input.onchange = () => lbImported([...input.files]);
  input.click();
}
function lbImport() {
  if (state.lab.imp !== "window") return lbPick();
  $("#layer").innerHTML = `<div class="scrim-layer" data-act="lb-impclose" data-scrim="1"><div class="dialog lb-impwin" role="dialog" aria-modal="true" aria-labelledby="lb-imp-t">
    <h2 class="dialog-title" id="lb-imp-t">Import</h2>
    <div class="lb-drop" data-act="lb-choose">${icon("upload")}<b>Drop files here</b><span>or</span>${btn("Choose files", "", { sm: true, attrs: 'data-act="lb-choose"' })}</div>
    <p class="hint">Papers go to Saved papers; questions, or a whole bank of them, to My questions.</p>
    <div class="dialog-actions">${btn("Close", "", { attrs: 'data-act="lb-impclose"' })}</div></div></div>`;
}
let lbDragDepth = 0;
const lbDropping = () => state.lab.imp !== "button" && ["papers", "mine", "library"].includes(state.page);
document.addEventListener("dragenter", ev => {
  if (!lbDropping() || ![...(ev.dataTransfer?.types || [])].includes("Files")) return;
  lbDragDepth++;
  if (state.lab.imp === "drop" && !$(".lb-dropall")) $("#app").insertAdjacentHTML("beforeend", `<div class="lb-dropall">${icon("upload")}<b>Drop to import</b><span>Papers go to Saved papers, questions to My questions</span></div>`);
  $(".lb-drop")?.classList.add("over");
});
document.addEventListener("dragover", ev => { if (lbDropping() && [...(ev.dataTransfer?.types || [])].includes("Files")) ev.preventDefault(); });
document.addEventListener("dragleave", () => { if (lbDropping() && --lbDragDepth <= 0) { lbDragDepth = 0; $(".lb-dropall")?.remove(); $(".lb-drop")?.classList.remove("over"); } });
document.addEventListener("drop", ev => {
  if (!lbDropping() || !ev.dataTransfer?.files?.length) return;
  ev.preventDefault();
  lbDragDepth = 0;
  $(".lb-dropall")?.remove();
  if (state.lab.imp === "window" && !$(".lb-impwin")) return;   // (with the window, files go in through it)
  $("#layer").innerHTML = "";
  lbImported([...ev.dataTransfer.files]);
});

// ---------- actions ----------
const lbRedraw = () => { const y = scrollY; render(); window.scrollTo(0, y); };
function lbDelete(keys) {                                  // (papers and questions, back with Undo)
  const papers = bdPaperList(), before = { papers: [...papers], mine: [...lbMine()], current: BD.current, saved: BD.savedSig };
  for (const k of keys) {
    const [kind, id] = k.split(":");
    if (kind === "paper") { const i = papers.findIndex(p => p.id === id); if (i >= 0) papers.splice(i, 1); if (BD.current === id) { BD.current = null; BD.savedSig = null; } }
    else LB.mine = lbMine().filter(q => q.id !== id);
    LB.picked.delete(k);
  }
  lbRedraw();
  toast(`Deleted ${keys.length === 1 ? "it" : plural(keys.length, keys[0].startsWith("paper") ? "paper" : "question")}`,
        () => { papers.splice(0, papers.length, ...before.papers); LB.mine = before.mine; BD.current = before.current; BD.savedSig = before.saved; lbRedraw(); });
}
function lbDuplicate(key) {
  const [kind, id] = key.split(":");
  if (kind === "paper") { const p = bdPaperList().find(x => x.id === id), title = `${p.title} (copy)`; bdPaperList().push({ id: `paper-${Date.now()}`, title, at: Date.now(), snap: { ...p.snap, title } }); }
  else { const q = lbMine().find(x => x.id === id); LB.mine.unshift({ ...q, id: `local-${Date.now()}`, at: Date.now() }); }
  lbRedraw();
  toast("Duplicated");
}
function lbToggle(key, run) {                              // a tick, or (shift-click) the run from the last one ticked
  const keys = $$(`[data-lb-open^="${key.split(":")[0]}:"]`).map(el => el.dataset.lbOpen);
  if (run && LB.anchor && keys.includes(LB.anchor)) {
    const [a, b] = [keys.indexOf(LB.anchor), keys.indexOf(key)].sort((x, y) => x - y);
    for (const k of keys.slice(a, b + 1)) LB.picked.add(k);
  } else if (LB.picked.has(key)) LB.picked.delete(key); else LB.picked.add(key);
  LB.anchor = key;
  lbRedraw();
}
document.addEventListener("click", ev => {
  if (!["papers", "mine", "library"].includes(state.page)) return;
  const t = ev.target.closest("[data-act]");
  const item = !t && !ev.target.closest("input, label, a, button") ? ev.target.closest("[data-lb-open]") : null;
  if (item) {                                              // an item: ticked while selecting, else opened (a paper in the builder, a question on its page)
    const key = item.dataset.lbOpen, [kind, id] = key.split(":");
    if (LB.selecting === (kind === "paper" ? "paper" : "q")) return lbToggle(key, ev.shiftKey);
    if (kind === "paper") return bdOpenPaper(id);
    state.back = "My library";
    return go("question", lbMine().find(q => q.id === id).from);
  }
  if (t?.dataset.act === "bd-open") { if (t.closest(".pop")) closePop(); return bdOpenPaper(t.dataset.v); }   // (the builder's own handler is for its page)
  if (!t?.dataset.act?.startsWith("lb-")) return;
  const d = t.dataset;
  if (d.scrim && ev.target !== t) return;
  if (t.closest(".pop") && !["lb-unit", "lb-type"].includes(d.act)) closePop();
  switch (d.act) {
    case "lb-new": return bdNewPaper();
    case "lb-select": LB.selecting = d.v === "done" || LB.selecting === d.v ? null : d.v; LB.picked.clear(); LB.anchor = null; return lbRedraw();
    case "lb-all": {
      const keys = $$(`[data-lb-open^="${d.v === "paper" ? "paper" : "q"}:"]`).map(el => el.dataset.lbOpen), all = keys.every(k => LB.picked.has(k));
      for (const k of keys) all ? LB.picked.delete(k) : LB.picked.add(k);
      return lbRedraw();
    }
    case "lb-menu": {
      const [kind, id] = d.v.split(":");
      if (kind === "paper") return openPop(t, `<div class="pop-list">${bdItem(`data-act="bd-open" data-v="${id}"`, "Open in the builder", "build")}${bdItem(`data-act="lb-dup" data-v="${d.v}"`, "Duplicate", "copy")}
        ${bdItem('data-act="todo" data-msg="Prototype: this would download the paper as a file."', "Download as a file", "download")}<div class="pop-sep">${bdItem(`data-act="lb-del" data-v="${d.v}"`, "Delete", "trash", { danger: true })}</div></div>`);
      const q = lbMine().find(x => x.id === id);
      return openPop(t, `<div class="pop-list">${bdItem(`data-go="question" data-arg="${q.from}"`, "Open", "eye")}${bdItem('data-act="edit"', "Edit", "edit")}
        ${bdItem('data-act="todo" data-msg="Prototype: your copy would go in the paper being built."', "Add to the paper", "plus")}${bdItem(`data-act="lb-dup" data-v="${d.v}"`, "Duplicate", "copy")}
        ${bdItem('data-act="todo" data-msg="Prototype: this would download the question as a file."', "Download as a file", "download")}<div class="pop-sep">${bdItem(`data-act="lb-del" data-v="${d.v}"`, "Delete", "trash", { danger: true })}</div></div>`);
    }
    case "lb-dup": return lbDuplicate(d.v);
    case "lb-del": return lbDelete([d.v]);
    case "lb-bdown": return toast(`Prototype: this would download ${plural(LB.picked.size, "file")}.`);
    case "lb-bdel": return lbDelete([...LB.picked]);
    case "lb-unit": LB.unit = LB.unit === d.v ? "" : d.v; lbRedraw(); return $(".pop") && refillPop(lbFilterMenu());
    case "lb-type": LB.type = d.v; lbRedraw(); return $(".pop") && refillPop(lbFilterMenu());
    case "lb-unfilter": LB[d.v] = ""; return lbRedraw();
    case "lb-filters": return openPop(t, lbFilterMenu());
    case "lb-import": return lbImport();
    case "lb-choose": return lbPick();
    case "lb-impclose": $("#layer").innerHTML = ""; return;
  }
});
document.addEventListener("input", ev => { if (ev.target.id === "lb-q") { LB.q = ev.target.value; lbRedraw(); } });
document.addEventListener("keydown", ev => {
  if (ev.key === "Escape" && LB.selecting && ["papers", "mine", "library"].includes(state.page) && !$(".pop-layer") && !$("#layer").innerHTML) { LB.selecting = null; LB.picked.clear(); lbRedraw(); }
});
