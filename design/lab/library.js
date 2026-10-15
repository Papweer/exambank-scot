// My library (round 6), designed a step at a time: the saved papers and the user's own questions, kept in this
// browser. Step 1 is its frame, with what is open as options (options.json): how the library is set out (libpages:
// two pages, one page with two tabs, one page with both lists), a saved paper in its list (paperlist), one of the
// user's questions in its list (qlist), the actions on each (libacts). The saved papers are the builder's (opened
// there, or from the paper's name in the builder); the questions are sample data, copies of bank questions drawn as
// their originals (the prototype has no editor). Search and filters, importing and exporting, a question's details
// and its warnings are placeholders for later steps.

const LB = { tab: "papers", picked: new Set(), mine: null };
const LB_DAY = 864e5;
const LB_SAMPLE = [["local-1", "modern_2024_p2_q11", 0.2], ["local-2", "modern_2026_p2_q5", 2], ["local-3", "modern_2025_p1_q9", 5],
                   ["local-4", "modern_2023_p2_q4", 9, "No marking for (b)"], ["local-5", "modern_2022_p2_q7", 21]];
const lbMine = () => LB.mine ||= LB_SAMPLE.filter(([, from]) => BY_ID[from]).map(([id, from, days, warn]) => ({ id, from, at: Date.now() - days * LB_DAY, warn }));
const lbPapers = () => [...bdPaperList()].sort((a, b) => b.at - a.at);
const LB_PH = `<span class="tag lb-ph" title="A placeholder: designed in a later step">placeholder</span>`;

// ---------- a saved paper, and one of the user's questions, in their lists ----------
const lbTick = key => state.lab.libacts === "select"
  ? `<label class="check lb-tick" title="Select"><input type="checkbox" data-lb-pick="${key}" ${LB.picked.has(key) ? "checked" : ""}><span class="box">${icon("check")}</span></label>` : "";
const lbActs = (kind, id, main) => `${state.lab.libacts === "buttons" ? main : ""}${iconbtn("more", "More", `data-act="lb-menu" data-v="${kind}:${id}" aria-haspopup="true"`)}`;
function lbPaper(p, look) {
  const n = p.snap.basket.length, marks = bdSnapMarks(p.snap), here = p.id === BD.current ? `<span class="tag">In the builder</span>` : "", key = `paper:${p.id}`;
  const acts = lbActs("paper", p.id, btn("Open", "", { sm: true, attrs: `data-act="bd-open" data-v="${p.id}"` }));
  if (look === "card") return `<div class="lb-item lb-card" data-lb-open="${key}">${lbTick(key)}
      <div class="lb-cover"><div class="lb-page"><span>Higher Physics</span><b>${esc(p.title)}</b><small>${plural(n, "question")} · ${marks} marks</small></div></div>
      <div class="lb-meta"><b>${esc(p.title)}</b>${here}<span>changed ${bdWhen(p.at)}</span></div><div class="lb-acts">${acts}</div></div>`;
  if (look === "table") return `<tr class="lb-item" data-lb-open="${key}">${state.lab.libacts === "select" ? `<td class="lb-tickcell">${lbTick(key)}</td>` : ""}
      <td><b>${esc(p.title)}</b> ${here}</td><td class="num">${n}</td><td class="num">${marks}</td><td>${bdWhen(p.at)}</td><td class="lb-actcell">${acts}</td></tr>`;
  return `<div class="lb-item lrow" data-lb-open="${key}">${lbTick(key)}<span class="lrow-icon">${icon("build")}</span>
      <div class="lrow-main"><b>${esc(p.title)} ${here}</b><span class="dim">${plural(n, "question")} · ${marks} marks · changed ${bdWhen(p.at)}</span></div><div class="lrow-actions">${acts}</div></div>`;
}
function lbQuestion(q, look) {
  const e = BY_ID[q.from], key = `q:${q.id}`, copy = `<span class="tag">your copy</span>`;
  const warn = q.warn ? `<span class="lb-warn">${icon("info")}${esc(q.warn)} ${LB_PH}</span>` : "";
  const acts = lbActs("q", q.id, btn("Edit", "edit", { sm: true, attrs: 'data-act="edit"' }));
  const topic = `<span class="lb-topic" data-unit="${e.unit}"><i class="dot"></i>${esc(shortTopic(e.topics[0]))}</span>`;
  if (look === "table") return `<tr class="lb-item" data-lb-open="${key}">${state.lab.libacts === "select" ? `<td class="lb-tickcell">${lbTick(key)}</td>` : ""}
      <td><b>${esc(shortLabel(e))}</b> ${copy}${q.warn ? ` ${icon("info", "lb-warnicon")}` : ""}</td><td>${e.type === "mcq" ? "Multiple choice" : "Written"}</td><td class="num">${e.marks}</td><td>${topic}</td><td>${bdWhen(q.at)}</td><td class="lb-actcell">${acts}</td></tr>`;
  const thumb = `<div class="lb-thumb"><div class="thumb-box" data-thumb="${q.from}" data-whole="1"></div></div>`;
  const meta = `<div class="lb-meta"><b>${esc(shortLabel(e))} ${copy}</b>${topic}<span>${plural(e.marks, "mark")} · changed ${bdWhen(q.at)}</span>${warn}</div>`;
  return `<div class="lb-item ${look === "row" ? "lb-qrow" : "lb-card"}" data-lb-open="${key}">${lbTick(key)}${thumb}${meta}<div class="lb-acts">${acts}</div></div>`;
}
function lbList(kind) {                                    // the papers or the questions, as their option says
  const look = state.lab[kind === "paper" ? "paperlist" : "qlist"], items = kind === "paper" ? lbPapers() : lbMine(), draw = kind === "paper" ? lbPaper : lbQuestion;
  if (!items.length) return kind === "paper"
    ? panel("", `<div class="empty"><span class="empty-icon">${icon("build")}</span><h2>No saved papers yet</h2><p>Papers you save in the builder appear here.</p>${btn("Start a paper", "plus", { kind: "primary", attrs: 'data-act="lb-new"' })}</div>`)
    : panel("", `<div class="empty"><span class="empty-icon">${icon("edit")}</span><h2>No questions of your own yet</h2><p>Edit a question in the bank and your copy is kept here.</p>${btn("Browse questions", "browse", { kind: "primary", attrs: 'data-go="browse"' })}</div>`);
  if (look === "table") {
    const head = kind === "paper" ? "<th>Name</th><th class=\"num\">Questions</th><th class=\"num\">Marks</th><th>Changed</th>" : "<th>Question</th><th>Type</th><th class=\"num\">Marks</th><th>Topic</th><th>Changed</th>";
    return panel("", `<table class="dtable lb-table"><thead><tr>${state.lab.libacts === "select" ? "<th></th>" : ""}${head}<th></th></tr></thead><tbody>${items.map(x => draw(x, look)).join("")}</tbody></table>`, { flush: true });
  }
  return look === "card" ? `<div class="lb-cards ${kind === "paper" ? "lb-papercards" : ""}">${items.map(x => draw(x, look)).join("")}</div>` : panel("", items.map(x => draw(x, look)).join(""), { cls: "list", flush: true });
}

// ---------- the pages ----------
const lbPaperActs = () => `${btn("Import a paper", "upload", { attrs: 'data-act="todo" data-msg="Importing comes in a later step."' })}${btn("New paper", "plus", { kind: "primary", attrs: 'data-act="lb-new"' })}`;
const lbMineActs = () => `${btn("Import", "upload", { attrs: 'data-act="todo" data-msg="Importing comes in a later step."' })}${btn("New question", "plus", { kind: "primary", attrs: 'data-act="edit"' })}`;
const lbSearch = () => `<div class="lb-tools"><label class="field search lb-search">${icon("search")}<input type="search" placeholder="Search your questions" aria-label="Search your questions" disabled></label>${LB_PH}</div>`;
const lbCounts = () => `${plural(lbPapers().length, "paper")} · ${plural(lbMine().length, "question")} of your own`;
function lbBar() {                                         // the selection's bar (libacts select)
  if (state.lab.libacts !== "select" || !LB.picked.size) return "";
  const papers = [...LB.picked].filter(k => k.startsWith("paper:")).length, qs = LB.picked.size - papers;
  return `<div class="lb-bar"><b>${[papers && plural(papers, "paper"), qs && plural(qs, "question")].filter(Boolean).join(" and ")} selected</b><span class="grow"></span>
    ${btn("Download", "download", { sm: true, attrs: 'data-act="lb-bdown"' })}${btn("Delete", "trash", { sm: true, kind: "danger", attrs: 'data-act="lb-bdel"' })}${btn("Clear", "", { sm: true, kind: "ghost", attrs: 'data-act="lb-bclear"' })}</div>`;
}
function lbRender(main, which) {
  const mode = state.lab.libpages;
  if (which !== "library") LB.tab = which;
  let html;
  if (mode === "two" && which !== "library") html = which === "papers"
    ? `${pagehead("Saved papers", plural(lbPapers().length, "paper"), lbPaperActs())}${lbList("paper")}`
    : `${pagehead("My questions", plural(lbMine().length, "question"), lbMineActs())}${lbSearch()}${lbList("q")}`;
  else if (mode === "both") html = `${pagehead("My library", lbCounts())}
    <section class="lb-sec"><div class="lb-sechead"><h2>Saved papers</h2><div class="ph-actions">${lbPaperActs()}</div></div>${lbList("paper")}</section>
    <section class="lb-sec" id="lb-mine"><div class="lb-sechead"><h2>My questions</h2><div class="ph-actions">${lbMineActs()}</div></div>${lbSearch()}${lbList("q")}</section>`;
  else html = `${pagehead("My library", lbCounts(), LB.tab === "papers" ? lbPaperActs() : lbMineActs())}
    <div class="lib-tabs">${tabs([["papers", `Papers <span class="count">${lbPapers().length}</span>`], ["mine", `Questions <span class="count">${lbMine().length}</span>`]], LB.tab, "lb-tab")}</div>
    ${LB.tab === "papers" ? lbList("paper") : `${lbSearch()}${lbList("q")}`}`;
  main.innerHTML = `<div class="lb">${html}${lbBar()}</div>`;
  observeThumbs(main);
  if (mode === "both" && which === "mine") requestAnimationFrame(() => $("#lb-mine")?.scrollIntoView({ block: "start" }));
}
function renderPapers(main) { lbRender(main, "papers"); }
function renderMine(main) { lbRender(main, "mine"); }
function renderLibrary(main) { lbRender(main, "library"); }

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
  toast(`Deleted ${keys.length === 1 ? "it" : plural(keys.length, "item")}`, () => { papers.splice(0, papers.length, ...before.papers); LB.mine = before.mine; BD.current = before.current; BD.savedSig = before.saved; lbRedraw(); });
}
function lbDuplicate(key) {
  const [kind, id] = key.split(":");
  if (kind === "paper") { const p = bdPaperList().find(x => x.id === id), title = `${p.title} (copy)`; bdPaperList().push({ id: `paper-${Date.now()}`, title, at: Date.now(), snap: { ...p.snap, title } }); }
  else { const q = lbMine().find(x => x.id === id); LB.mine.unshift({ ...q, id: `local-${Date.now()}`, at: Date.now() }); }
  lbRedraw();
  toast("Duplicated");
}
document.addEventListener("click", ev => {
  if (!["papers", "mine", "library"].includes(state.page)) return;
  const t = ev.target.closest("[data-act]");
  const item = !t && !ev.target.closest("input, label, a, button") ? ev.target.closest("[data-lb-open]") : null;
  if (item) {                                              // an item clicked: a paper opens in the builder, a question on its page
    const [kind, id] = item.dataset.lbOpen.split(":");
    if (kind === "paper") return bdOpenPaper(id);
    state.back = { papers: "Saved papers", mine: "My questions", library: "My library" }[state.page];
    return go("question", lbMine().find(q => q.id === id).from);
  }
  if (t?.dataset.act === "bd-open") { if (t.closest(".pop")) closePop(); return bdOpenPaper(t.dataset.v); }   // (the builder's own handler is for its page)
  if (!t?.dataset.act?.startsWith("lb-")) return;
  if (t.closest(".pop")) closePop();
  const d = t.dataset;
  switch (d.act) {
    case "lb-tab": LB.tab = d.v; return render();
    case "lb-new": return bdNewPaper();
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
    case "lb-bclear": LB.picked.clear(); return lbRedraw();
  }
});
document.addEventListener("change", ev => {
  const k = ev.target.dataset?.lbPick;
  if (!k) return;
  if (ev.target.checked) LB.picked.add(k); else LB.picked.delete(k);
  const bar = $(".lb-bar"), html = lbBar();
  if (bar) bar.outerHTML = html || ""; else if (html) $(".lb").insertAdjacentHTML("beforeend", html);
});
