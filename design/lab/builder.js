// The paper builder (round 5), designed a step at a time. Decided in step 1, the frame: Contents at the left; the
// layout settings in a column at the right (below 1280 px a panel opened from the tools); the title, the counts and
// the paper's actions at the top, as on every page; the view tools floating at the foot of the pages (the booklet
// jump, one or two pages across, zoom, the marking scheme). Step 2 is the contents list, with what is open in it as
// options (crow: a row; cact: a question's actions; cbal: the marks breakdown). The layout settings, covers, the
// answer grid, choosing parts, the scheme and export are placeholders, tagged so, until their own steps.

const BD = {
  title: "Class test: waves and electricity",
  zoom: null,                          // of the printed size; null: the pages fit the space (never past the printed size)
  z: 1,                                // the zoom in use, px per pt
  view: (() => { try { return localStorage.getItem(`${STORE}-bdview`) === "spread" ? "spread" : "column"; } catch { return "column"; } })(),
  layOpen: false,                      // the layout column, where it opens on demand
  sideOpen: false,                     // the contents, as a panel over the pages on a narrow screen
  sel: null,                           // the question picked in the contents (outlined on the pages)
  inview: null,                        // the question being looked at on the pages
  book: "1",                           // the booklet in view
  breaks: new Set(),                   // questions that start a new page
  noClick: false,                      // (the click that ends a drag)
  L: { booklets: true, space: true, numbering: "sections", cover: true, data: true, rels: true, extra: 1, relabel: true, source: false },
};
const BD_ZOOMS = [0.5, 0.67, 0.75, 0.85, 1, 1.25, 1.5];
const BD_TOP = PAGE.m + 6, BD_BOTTOM = PAGE.h - PAGE.m - 18;
const BD_PH = `<span class="tag bd-ph" title="A placeholder: designed in a later step">placeholder</span>`;

function paperItems() {
  const ids = state.basket.filter(id => BY_ID[id]);
  const mcq = ids.filter(id => BY_ID[id].type === "mcq"), written = ids.filter(id => BY_ID[id].type === "written");
  return { mcq, written, all: [...mcq, ...written] };
}
function bdNumbers() {                                     // each question's number in the paper
  const { mcq, written } = paperItems(), out = {};
  mcq.forEach((id, k) => { out[id] = k + 1; });
  written.forEach((id, k) => { out[id] = (BD.L.numbering === "sections" ? 0 : mcq.length) + k + 1; });
  return out;
}
const bdTwo = () => { const { mcq, written } = paperItems(); return !!(BD.L.booklets && mcq.length && written.length); };

// ---------- the pages ----------
// The paper as booklets of A4 pages: Paper 1 (cover, the sheets, Section 1) and Paper 2 (cover, the answer grid,
// Section 2, extra answer pages), or all of it in one booklet. A page is {kind: cover | sheet | grid | questions |
// extra}; a questions page holds blocks {el, y, h, item, first} (el null: answer space).
function bdBooklets() {
  const { mcq, written } = paperItems(), L = BD.L, nums = bdNumbers();
  const books = [];
  let book = null, page = null, y = 0;
  const newBook = n => { book = { n, pages: [] }; books.push(book); page = null; };
  const own = (kind, o = {}) => { book.pages.push({ kind, ...o }); page = null; };
  const newPage = isWritten => { page = { kind: "questions", blocks: [], written: isWritten }; book.pages.push(page); y = BD_TOP + (isWritten ? 14 : 0); };
  const put = (el, h, isWritten, item = null, first = false) => {
    if (!page || (y + h > BD_BOTTOM && y > BD_TOP + 20)) newPage(isWritten);
    page.blocks.push({ el, y, h, item, first });
    y += h;
  };
  const place = (id, isWritten) => {
    const q = Q[id];
    if (BD.breaks.has(id) && page?.blocks.some(b => b.item)) newPage(isWritten);
    addMaths(q.maths);
    const pieces = orderedPieces(q), left = Math.min(0, ...pieces.map(([, p]) => p.x0 || 0));
    pieces.forEach(([key, piece], k) => {
      const el = renderPiece(fillSlots(q, piece, nums[id]), q.style, { fill: true });
      const x0 = Math.min(0, piece.x0 || 0);
      Object.assign(el.style, { width: `${Math.ceil(piece.w - x0)}px`, height: `${Math.ceil(piece.h)}px`, marginLeft: `${x0 - left}px` });
      if (k === 0 && L.source) el.dataset.src = shortLabel(BY_ID[id]);
      put(el, Math.ceil(piece.h) + 8, isWritten, id, k === 0);
      const part = (q.parts || []).find(p => p.label === key);
      if (isWritten && L.space && part?.marks != null && part.space) put(null, Math.min(part.space, BD_BOTTOM - BD_TOP - 40), isWritten, id);
    });
    if (!isWritten) y += 14;
  };
  const section = (ids, k, isWritten) => {
    if (!ids.length) return;
    newPage(isWritten);
    put(html(`<div class="bd-section"><b>SECTION ${k} — ${isWritten ? marksOf(ids) : ids.length} marks</b><span>Attempt ALL questions</span></div>`).firstChild, 44, isWritten);
    ids.forEach(id => place(id, isWritten));
  };
  const sheets = () => {
    if (L.data) for (const src of PR_SHEETS.data[1]) own("sheet", { src, alt: "Data sheet" });
    if (L.rels) for (const src of PR_SHEETS.rels[1]) own("sheet", { src, alt: "Relationships sheet" });
  };
  const grid = () => { if (mcq.length && L.space) own("grid", { ids: mcq }); };
  const extra = () => { for (let k = 0; k < L.extra; k++) own("extra"); };
  if (bdTwo()) {
    newBook("1"); if (L.cover) own("cover", { paper: 1 }); sheets(); section(mcq, 1, false);
    newBook("2"); if (L.cover) own("cover", { paper: 2 }); grid(); section(written, 2, true); extra();
  } else {
    newBook("1"); if (L.cover) own("cover", { paper: 0 }); sheets(); section(mcq, 1, false); grid(); section(written, mcq.length ? 2 : 1, true); extra();
  }
  return books;
}

const BD_PAPER = { 0: "", 1: "Paper 1 — Section 1 questions", 2: "Paper 2 — Answer grid and Section 2" };
function bdOwnPage(pg) {                                   // (covers and the answer grid are placeholders for their own step)
  const nums = bdNumbers();
  switch (pg.kind) {
    case "cover": return `<div class="bd-cover"><div class="bd-cv-course">Higher Physics</div><div class="bd-cv-title">${esc(BD.title)}</div>
        <div class="bd-cv-paper">${BD_PAPER[pg.paper]}</div><div class="bd-cv-ph">The cover: a placeholder, designed in a later step</div></div>`;
    case "sheet": return `<img class="bd-sheetimg" src="${pg.src}" alt="${pg.alt}" loading="lazy">`;
    case "grid": return `<div class="bd-grid"><b>SECTION 1 — Answer grid</b><table>${pg.ids.map(id =>
        `<tr><th>${nums[id]}</th>${"ABCDE".split("").map(l => `<td><span class="bd-bub">${l}</span></td>`).join("")}</tr>`).join("")}</table><span class="bd-gridph">placeholder</span></div>`;
    case "extra": return `<div class="bd-extra"><b>ADDITIONAL SPACE FOR ANSWERS AND ROUGH WORK</b></div>`;
  }
  return "";
}

function bdPage(pg, k, last, spread) {
  const a4 = document.createElement("div");
  a4.className = `bd-page${spread && k ? (k % 2 ? " left" : " right") : ""}`;
  a4.dataset.kind = pg.kind;
  if (pg.kind === "questions") {
    for (const b of pg.blocks) {
      const wrap = document.createElement("div");
      wrap.className = b.el ? "bd-block" : "bd-block bd-space";
      if (b.item) wrap.dataset.item = b.item;
      if (b.first) wrap.dataset.first = "";
      Object.assign(wrap.style, { left: `${PAGE.m}px`, top: `${b.y}px`, width: `${PAGE.w - 2 * PAGE.m}px`, height: `${b.h}px` });
      if (b.el) wrap.appendChild(b.el);
      a4.appendChild(wrap);
    }
    if (pg.written) a4.appendChild(html(`<div class="bd-marks">MARKS</div>`));
  } else a4.innerHTML = bdOwnPage(pg);
  if (pg.kind !== "cover" && pg.kind !== "sheet") a4.appendChild(html(`<div class="bd-pnum">page ${String(k + 1).padStart(2, "0")}</div>`));
  if (!last && pg.kind !== "sheet") a4.appendChild(html(`<div class="bd-turn">[Turn over</div>`));
  return a4;
}

// the picked question outlined on each page it is on
function bdPaint() {
  for (const box of $$(".bd-pick")) box.remove();
  for (const r of $$(".bd-crow")) r.dataset.picked = String(r.dataset.id === BD.sel);
  if (!BD.sel) return;
  for (const page of $$(".bd-page")) {
    const blocks = $$(`.bd-block[data-item="${BD.sel}"]`, page);
    if (!blocks.length) continue;
    const y0 = parseFloat(blocks[0].style.top) - 4, last = blocks[blocks.length - 1], y1 = parseFloat(last.style.top) + parseFloat(last.style.height);
    page.appendChild(html(`<div class="bd-pick" style="top:${y0}px;height:${Math.max(24, y1 - y0)}px;left:${PAGE.m - 8}px;width:${PAGE.w - 2 * PAGE.m + 16}px"></div>`));
  }
}

// the pages fitted to the space (or at the zoom chosen), without drawing them again
function bdFit() {
  const scroll = $(".bd-scroll");
  if (!scroll) return;
  const natural = BD.view === "spread" ? 2 * PAGE.w : PAGE.w;
  const fitZ = Math.max(0.2, (scroll.clientWidth - 8) / natural);
  BD.z = BD.zoom == null ? Math.min(PRINT, fitZ) : BD.zoom * PRINT;
  for (const s of $$(".bd-sheets")) s.style.zoom = BD.z;
  for (const v of $$(".bd-zoomval")) v.textContent = `${Math.round(BD.z / PRINT * 100)}%`;
}
const bdObs = new ResizeObserver(() => bdFit());

// ---------- the contents ----------
// a question's actions: [act, label, icon, allowed, danger]; Open goes to the question's page (its back link returns)
function bdActs(id) {
  const { mcq, written } = paperItems(), list = BY_ID[id].type === "mcq" ? mcq : written, k = list.indexOf(id);
  return [["bd-up", "Move up", "up", k > 0], ["bd-down", "Move down", "down", k < list.length - 1],
          ["bd-parts", "Choose parts", "select", BY_ID[id].type === "written"],
          ["bd-break", BD.breaks.has(id) ? "Remove the page break" : "Start on a new page", "pagebreak", true],
          ["open", "Open the question", "eye", true], ["edit", "Edit a copy", "edit", true],
          ["bd-remove", "Remove from the paper", "trash", true, true]];
}
const bdActAttrs = (id, act) => act === "open" ? `data-go="question" data-arg="${id}"` : `data-act="${act}" data-id="${id}"`;
const BD_SHORT = { "bd-up": "Up", "bd-down": "Down", "bd-parts": "Parts", "bd-break": "New page", open: "Open", edit: "Edit", "bd-remove": "Remove" };

function bdRow(id, num) {
  const e = BY_ID[id], look = state.lab.crow, acts = state.lab.cact;
  const main = look === "thumb"
    ? `<span class="bd-cthumb"><span class="thumb-box" data-thumb="${id}"></span><small>${esc(shortLabel(e))}</small></span>`
    : `<span class="bd-ctext"><b>${esc(shortLabel(e))}</b>${look === "two" ? `<span data-unit="${e.unit}"><i class="dot"></i>${esc(shortTopic(e.topics[0]))}</span>` : ""}</span>`;
  const flag = BD.breaks.has(id) ? `<span class="bd-cflag" title="Starts on a new page">${icon("pagebreak")}</span>` : "";
  const more = acts === "menu" ? iconbtn("more", "Question options", `data-act="bd-qmenu" data-id="${id}" aria-haspopup="true"`, "bd-cmore") : "";
  const under = acts === "pick" && BD.sel === id ? `<div class="bd-cacts">${bdActs(id).map(([act, l, ic, ok, danger]) =>
    `<button class="btn sm ${danger ? "danger" : ""}" ${bdActAttrs(id, act)} title="${l}" ${ok ? "" : "disabled"}>${icon(ic)}<span class="lbl">${BD_SHORT[act]}</span></button>`).join("")}</div>` : "";
  return `<div class="bd-crow" role="listitem" tabindex="0" data-id="${id}" data-picked="${BD.sel === id}" data-inview="${BD.inview === id}" aria-label="Question ${num}, ${esc(shortLabel(e))}, ${plural(e.marks, "mark")}">
    <div class="bd-cline"><span class="bd-cnum">${num}</span>${main}${flag}<span class="bd-cmarks">${e.marks}</span>${more}</div>${under}</div>`;
}

function bdContents() {
  const { mcq, written, all } = paperItems(), nums = bdNumbers(), two = bdTwo();
  if (!all.length) return `<p class="hint">No questions yet.</p>`;
  const group = (title, ids, marks, type) => ids.length ? `<div class="bd-cgroup"><h3 class="fgroup-title split">${title}<span>${plural(marks, "mark")}</span></h3>
    <div class="bd-clist" role="list" data-type="${type}">${ids.map(id => bdRow(id, nums[id])).join("")}</div></div>` : "";
  const bar = state.lab.cact === "bar" ? `<div class="bd-cbar" role="toolbar" aria-label="The picked question">${(BD.sel ? bdActs(BD.sel) : bdActs(all[0]).map(a => [...a.slice(0, 3), false])).map(([act, l, ic, ok, danger]) =>
    `<button class="iconbtn${danger ? " danger" : ""}" ${bdActAttrs(BD.sel || "", act)} aria-label="${l}" title="${l}" ${ok && BD.sel ? "" : "disabled"}>${icon(ic)}</button>`).join("")}</div>` : "";
  return `${state.lab.cbal === "bar" ? bdBalanceBar(true) : ""}${bar}
    ${group(two ? "Paper 1 · Section 1" : "Section 1", mcq, mcq.length, "mcq")}${group(two ? "Paper 2 · Section 2" : mcq.length ? "Section 2" : "Section 1", written, marksOf(written), "written")}`;
}
function bdRefreshContents() {                             // (the list redrawn in place, keeping its scroll)
  const body = $(".bd-contents .panel-body");
  if (!body) return;
  body.innerHTML = bdContents();
  if (state.lab.crow === "thumb") observeThumbs(body);
}

// ---------- the marks breakdown: by unit and topic (each part's own), by kind, by the grade aimed at ----------
function bdTally() {
  const units = {}, kinds = {}, grades = { c: 0, a: 0 };
  let total = 0;
  for (const id of paperItems().all) {
    const e = BY_ID[id], leaves = (e.parts || []).filter(p => p.marks != null);
    for (const p of leaves.length ? leaves : [{ marks: e.marks, topic: e.topics[0], kind: e.kind }]) {
      const t = p.topic || e.topics[0], u = t.split(".")[0], k = p.kind || e.kind;
      (units[u] ||= { marks: 0, topics: {} }).marks += p.marks;
      units[u].topics[t] = (units[u].topics[t] || 0) + p.marks;
      kinds[k] = (kinds[k] || 0) + p.marks;
      total += p.marks;
    }
    grades[gradeOf(e)] += e.marks;
  }
  return { units, kinds, grades, total };
}
const bdPct = (n, total) => `${Math.round(100 * n / (total || 1))}%`;
function bdBalanceBar(top) {
  const { units, total } = bdTally(), order = UNITS.filter(u => units[u]);
  if (!total) return "";
  return `<div class="bd-bal${top ? " bd-baltop" : ""}">
    <div class="bd-balbar" role="img" aria-label="Marks by unit">${order.map(u => `<i data-unit="${u}" style="flex:${units[u].marks}" title="${esc(T.units[u] || u)}: ${units[u].marks} marks"></i>`).join("")}</div>
    <div class="bd-ballegend">${order.map(u => `<span data-unit="${u}"><i class="dot"></i>${esc(UNIT_SHORT[u])} <b>${units[u].marks}</b></span>`).join("")}
      ${top ? `<button class="bd-balmore" data-act="bd-balance" aria-haspopup="true">Details</button>` : ""}</div></div>`;
}
function bdBalance() {
  const { units, kinds, grades, total } = bdTally(), order = UNITS.filter(u => units[u]);
  if (!total) return `<p class="hint">No questions yet.</p>`;
  const row = (l, n, attrs = "") => `<div class="bd-brow" ${attrs}><span>${l}</span><b>${n}</b><small>${bdPct(n, total)}</small></div>`;
  return `${bdBalanceBar(false)}
    <div class="bd-bgroup">${order.map(u => `<details class="bd-bunit" data-unit="${u}"><summary>${row(`<i class="dot"></i>${esc(UNIT_SHORT[u])}`, units[u].marks)}</summary>
      ${Object.entries(units[u].topics).sort((a, b) => b[1] - a[1]).map(([t, n]) => row(esc(shortTopic(t)), n, 'class="bd-brow sub"')).join("")}</details>`).join("")}</div>
    <h3 class="fgroup-title">Kind</h3><div class="bd-bgroup">${Object.entries(kinds).sort((a, b) => b[1] - a[1]).map(([k, n]) => row(esc(KIND_NAMES[k] || k), n)).join("")}</div>
    <h3 class="fgroup-title">Aimed at <span class="tag" title="Sample data until the metadata exists">sample</span></h3>
    <div class="bd-bgroup">${row("Grade C", grades.c)}${row("Grade A", grades.a)}</div>`;
}

// ---------- the layout settings (a placeholder for their own step) ----------
const bdSeg = (k, items) => `<div class="tabs choice full" role="radiogroup">${items.map(([v, l]) =>
  `<button role="radio" data-act="bd-set" data-k="${k}" data-v="${v}" aria-checked="${String(BD.L[k]) === v}" aria-selected="${String(BD.L[k]) === v}">${l}</button>`).join("")}</div>`;
const bdSwitch = (k, l) => `<label class="switch"><input type="checkbox" data-bd-set="${k}" ${BD.L[k] ? "checked" : ""}><span class="track"><i></i></span><span>${l}</span></label>`;
const bdLayout = () => `<div class="bd-lay">
    <div class="bd-field"><h3 class="fgroup-title">Booklets</h3>${bdSeg("booklets", [["true", "Paper 1 and Paper 2"], ["false", "One"]])}</div>
    <div class="bd-field"><h3 class="fgroup-title">Answer space</h3>${bdSeg("space", [["true", "As in the exam"], ["false", "None"]])}</div>
    <div class="bd-field"><h3 class="fgroup-title">Numbering</h3>${bdSeg("numbering", [["sections", "Per section"], ["throughout", "Throughout"]])}</div>
    <div class="bd-field"><h3 class="fgroup-title">Pages</h3>${bdSwitch("cover", "Covers")}${bdSwitch("data", "Data sheet")}${bdSwitch("rels", "Relationships sheet")}
      <div class="bd-extrarow"><span>Extra answer pages</span><span class="stepper">${iconbtn("minus", "Fewer", `data-act="bd-extra" data-d="-1" ${BD.L.extra ? "" : "disabled"}`)}<output>${BD.L.extra}</output>${iconbtn("plus", "More", `data-act="bd-extra" data-d="1" ${BD.L.extra < 6 ? "" : "disabled"}`)}</span></div></div>
    <div class="bd-field"><h3 class="fgroup-title">Questions</h3>${bdSwitch("relabel", "Relabel parts")}${bdSwitch("source", "Show where each question is from")}</div></div>`;

// ---------- the page ----------
function renderBuild(main) {
  const keep = [$(".bd-left")?.scrollTop || 0, $(".bd-right")?.scrollTop || 0];
  const { all } = paperItems();
  const books = all.length ? bdBooklets() : [];
  const pageCount = books.reduce((s, b) => s + b.pages.length, 0);
  const summary = all.length ? `${plural(all.length, "question")} · ${marksOf(all)} marks · ${plural(pageCount, "page")}` : "No questions yet";
  const title = `<input class="title-input ph-title" id="bd-title" value="${esc(BD.title)}" aria-label="Paper title" spellcheck="false">`;
  const actions = `${btn("Add questions", "plus", { attrs: 'data-go="browse"' })}${iconbtn("more", "More", 'data-act="bd-more" aria-haspopup="true"')}${btn("Export PDF", "download", { kind: "primary", attrs: 'data-act="todo" data-msg="Export comes in a later step."' })}`;
  const x = cls => iconbtn("x", "Close", 'data-act="bd-close"', `bd-x ${cls}`);
  const balance = all.length ? panel("Marks breakdown", bdBalance(), { cls: "bd-panel" }) : "";
  const tools = `${btn("Contents", "list", { kind: "bd-sidebtn", attrs: 'data-act="bd-side"' })}${btn("Layout", "sliders", { kind: "bd-laybtn", attrs: `data-act="bd-lay" aria-pressed="${BD.layOpen}"` })}
    ${books.length > 1 ? tabs([["1", "Paper 1"], ["2", "Paper 2"]], BD.book, "bd-jump", "choice bd-jump") : ""}
    ${tabs([["column", "One page", "page1", "One page across"], ["spread", "Two pages", "page2", "Two pages across, as the booklet opens"]], BD.view, "bd-view", "choice icons-only")}
    <div class="zoom">${iconbtn("zoomout", "Zoom out", 'data-act="bd-zoom" data-d="-1"')}<button class="zoomval bd-zoomval" data-act="bd-zoom" data-d="0" title="Fit the pages to the space">100%</button>${iconbtn("zoomin", "Zoom in", 'data-act="bd-zoom" data-d="1"')}</div>
    ${btn("Marking scheme", "book", { attrs: 'data-act="bd-scheme"' })}`;
  const empty = `<div class="empty"><span class="empty-icon">${icon("build")}</span><h2>No questions yet</h2><p>Questions you add in Browse appear here as pages.</p>${btn("Browse questions", "browse", { kind: "primary", attrs: 'data-go="browse"' })}</div>`;
  main.innerHTML = `<div class="bd${BD.layOpen ? " lay-open" : ""}${BD.sideOpen ? " side-open" : ""}">${pagehead("", summary, actions, { titleHtml: title })}
    <div class="bd-body">
      <aside class="bd-side bd-left" aria-label="Contents">${panel(`Contents <span class="count">${all.length || ""}</span>`, bdContents(),
        { actions: `${all.length ? iconbtn("more", "Contents options", 'data-act="bd-cmenu" aria-haspopup="true"') : ""}${x("bd-x-side")}`, cls: "bd-panel bd-contents" })}${state.lab.cbal === "under" ? balance : ""}</aside>
      <section class="bd-canvas" aria-label="The paper's pages">
        <div class="bd-scroll">${all.length ? books.map(b => `<section class="bd-book" id="bd-book-${b.n}" data-n="${b.n}">${books.length > 1 ? `<h2 class="bd-booklabel">Paper ${b.n}<span> · ${plural(b.pages.length, "page")}</span></h2>` : ""}<div class="bd-sheets" data-view="${BD.view}"></div></section>`).join("") : empty}</div>
        <div class="bd-float" role="toolbar" aria-label="View">${tools}</div></section>
      <aside class="bd-side bd-right" aria-label="Layout">${state.lab.cbal === "right" ? balance : ""}${panel(`Layout ${BD_PH}`, bdLayout(), { actions: x("bd-x-lay"), cls: "bd-panel" })}</aside>
    </div><div class="bd-scrim" data-act="bd-close"></div></div>`;
  books.forEach((b, i) => {
    const box = $$(".bd-sheets", main)[i];
    b.pages.forEach((pg, k) => box.appendChild(bdPage(pg, k, k === b.pages.length - 1, BD.view === "spread")));
  });
  [$(".bd-left", main).scrollTop, $(".bd-right", main).scrollTop] = keep;
  bdPaint();
  if (state.lab.crow === "thumb") observeThumbs($(".bd-left", main));
  bdObs.disconnect();
  bdObs.observe($(".bd-scroll", main));
  bdFit();
  bdSpy();
}

// ---------- changes to the paper ----------
function bdRedraw() { const y = scrollY; render(); window.scrollTo(0, y); }
function bdSetSection(ids) {                               // a section's new order (multiple choice stays in Section 1)
  const { mcq, written } = paperItems();
  state.basket = BY_ID[ids[0]].type === "mcq" ? [...ids, ...written] : [...mcq, ...ids];
}
function bdMove(id, d) {
  const { mcq, written } = paperItems(), ids = [...(BY_ID[id].type === "mcq" ? mcq : written)], k = ids.indexOf(id), j = k + d;
  if (j < 0 || j >= ids.length) return;
  [ids[k], ids[j]] = [ids[j], ids[k]];
  bdSetSection(ids);
  bdRedraw();
  $(`.bd-crow[data-id="${id}"]`)?.focus({ preventScroll: true });
}
function bdRemove(id) {
  const k = state.basket.indexOf(id);
  if (k < 0) return;
  state.basket.splice(k, 1);
  if (BD.sel === id) BD.sel = null;
  setActiveNav();
  bdRedraw();
  toast(`Removed ${shortLabel(BY_ID[id])}`, () => { state.basket.splice(k, 0, id); setActiveNav(); bdRedraw(); });
}
function bdArrange(by) {                                   // each section sorted (or shuffled) on its own
  const { mcq, written } = paperItems();
  const key = { topic: e => [UNITS.indexOf(e.unit), e.topics[0], year(e), e.source.q], year: e => [year(e), e.source.paper, e.source.q], marks: e => [e.marks, year(e), e.source.q] }[by];
  const cmp = (a, b) => { for (let k = 0; k < a.length; k++) if (a[k] !== b[k]) return a[k] < b[k] ? -1 : 1; return 0; };
  const sort = ids => {
    if (by !== "shuffle") return [...ids].sort((a, b) => cmp(key(BY_ID[a]), key(BY_ID[b])));
    const out = [...ids];
    for (let k = out.length - 1; k > 0; k--) { const j = Math.floor(Math.random() * (k + 1)); [out[k], out[j]] = [out[j], out[k]]; }
    return out;
  };
  const before = [...state.basket];
  state.basket = [...sort(mcq), ...sort(written)];
  bdRedraw();
  toast(by === "shuffle" ? "Shuffled each section" : `Arranged by ${by}`, () => { state.basket = before; bdRedraw(); });
}
function bdPick(id, scroll = true) {
  BD.sel = id;
  if (state.lab.cact === "menu") bdPaint(); else { bdRefreshContents(); bdPaint(); }
  if ($("#app").clientWidth < 1024) { BD.sideOpen = false; bdClass(); }     // (the contents panel over the pages closes)
  if (scroll) $(`.bd-block[data-item="${id}"][data-first]`)?.scrollIntoView({ behavior: bdSmooth(), block: "start" });
}

// ---------- reordering: drag a row anywhere (on touch, press and hold first); the rows slide aside as it moves ----------
let bdDrag = null;
function bdDragStart() {
  const d = bdDrag;
  d.on = true;
  d.rows = $$(".bd-crow", d.row.parentElement);
  d.k = d.rows.indexOf(d.row);
  d.rects = d.rows.map(r => r.getBoundingClientRect());
  const r = d.rects, k = d.k;
  d.step = r[k].height + (r[k + 1] ? r[k + 1].top - r[k].bottom : r[k - 1] ? r[k].top - r[k - 1].bottom : 0);
  d.scroller = d.row.closest(".bd-side");
  d.scroll0 = d.scroller.scrollTop;
  d.to = k;
  d.row.classList.add("dragging");
  document.body.classList.add("bd-dragging");
  try { d.row.setPointerCapture(d.pid); } catch {}
  navigator.vibrate?.(8);
}
function bdDragLayout() {
  const d = bdDrag, r = d.rects, k = d.k;
  const dy = d.cy - d.y + (d.scroller.scrollTop - d.scroll0);
  d.row.style.transform = `translateY(${dy}px)`;
  const mid = r[k].top + r[k].height / 2 + dy;           // (in the rows' starting positions)
  let to = k;
  for (let i = 0; i < k; i++) if (mid < r[i].top + r[i].height / 2) { to = i; break; }
  if (to === k) for (let i = d.rows.length - 1; i > k; i--) if (mid > r[i].top + r[i].height / 2) { to = i; break; }
  d.to = to;
  d.rows.forEach((row, i) => { if (i !== k) row.style.transform = i >= to && i < k ? `translateY(${d.step}px)` : i <= to && i > k ? `translateY(${-d.step}px)` : ""; });
}
function bdDragMove() {                                    // (and the list scrolls itself near its edges)
  const d = bdDrag;
  bdDragLayout();
  if (d.raf) return;
  const tick = () => {
    d.raf = 0;
    if (bdDrag !== d || !d.on) return;
    const s = d.scroller.getBoundingClientRect(), edge = 48;
    const v = d.cy < s.top + edge ? d.cy - (s.top + edge) : d.cy > s.bottom - edge ? d.cy - (s.bottom - edge) : 0;
    if (!v || d.scroller.scrollHeight <= d.scroller.clientHeight) return;
    const before = d.scroller.scrollTop;
    d.scroller.scrollTop += Math.max(-16, Math.min(16, v / 3));
    if (d.scroller.scrollTop === before) return;
    bdDragLayout();
    d.raf = requestAnimationFrame(tick);
  };
  d.raf = requestAnimationFrame(tick);
}
function bdDragEnd(commit) {
  const d = bdDrag;
  bdDrag = null;
  if (!d) return;
  clearTimeout(d.timer);
  if (!d.on) return;
  cancelAnimationFrame(d.raf);
  document.body.classList.remove("bd-dragging");
  BD.noClick = true;
  if (commit && d.to !== d.k) {
    const ids = d.rows.map(r => r.dataset.id), [moved] = ids.splice(d.k, 1);
    ids.splice(d.to, 0, moved);
    bdSetSection(ids);
    BD.sel = d.id;
    bdRedraw();
  } else {
    for (const row of d.rows) row.style.transform = "";
    d.row.classList.remove("dragging");
  }
}
document.addEventListener("pointerdown", ev => {
  BD.noClick = false;
  const row = ev.target.closest(".bd-crow");
  if (!row || ev.button > 0 || ev.target.closest("button, a, input, .bd-cacts")) return;
  bdDrag = { row, id: row.dataset.id, x: ev.clientX, y: ev.clientY, cy: ev.clientY, pid: ev.pointerId, touch: ev.pointerType !== "mouse", on: false, raf: 0, timer: 0 };
  if (bdDrag.touch) bdDrag.timer = setTimeout(() => { if (bdDrag?.row === row) { bdDragStart(); bdDragLayout(); } }, 380);
});
document.addEventListener("pointermove", ev => {
  const d = bdDrag;
  if (!d || ev.pointerId !== d.pid) return;
  if (!d.on) {
    if (d.touch) { if (Math.hypot(ev.clientX - d.x, ev.clientY - d.y) > 8) { clearTimeout(d.timer); bdDrag = null; } return; }   // (a scroll, not a hold)
    if (Math.abs(ev.clientY - d.y) < 5) return;
    bdDragStart();
  }
  d.cy = ev.clientY;
  bdDragMove();
});
document.addEventListener("pointerup", () => bdDragEnd(true));
document.addEventListener("pointercancel", () => bdDragEnd(false));
document.addEventListener("touchmove", ev => { if (bdDrag?.on) ev.preventDefault(); }, { passive: false });   // (no scrolling while a row is held)
document.addEventListener("contextmenu", ev => { if (bdDrag?.touch && ev.target.closest?.(".bd-crow")) ev.preventDefault(); });   // (a long press holds the row)
document.addEventListener("click", ev => { if (BD.noClick) { BD.noClick = false; ev.stopPropagation(); ev.preventDefault(); } }, true);

// ---------- actions ----------
const bdClass = () => { const el = $(".bd"); if (el) { el.classList.toggle("lay-open", BD.layOpen); el.classList.toggle("side-open", BD.sideOpen); } };
const bdSmooth = () => matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth";
const bdItem = (attrs, l, ic, { ok = true, danger = false } = {}) =>
  `<button class="pop-item${danger ? " danger" : ""}" ${attrs} ${ok ? "" : "disabled"}>${icon(ic)}<span class="pi-main"><b>${l}</b></span></button>`;
document.addEventListener("click", ev => {
  if (state.page !== "build") return;
  const row = ev.target.closest(".bd-crow");
  if (row && !ev.target.closest("button, a, input")) return bdPick(row.dataset.id);
  const t = ev.target.closest("[data-act], [data-go]");
  if (t?.closest(".pop")) closePop();                      // (a menu's item done, or a window opened from it)
  if (!t?.dataset.act?.startsWith("bd-") || t.disabled) return;
  const d = t.dataset;
  switch (d.act) {
    case "bd-side": BD.sideOpen = !BD.sideOpen; return bdClass();
    case "bd-lay": BD.layOpen = !BD.layOpen; $(".bd-laybtn")?.setAttribute("aria-pressed", String(BD.layOpen)); return bdClass();
    case "bd-close": BD.sideOpen = BD.layOpen = false; $(".bd-laybtn")?.setAttribute("aria-pressed", "false"); return bdClass();
    case "bd-set": BD.L[d.k] = d.v === "true" ? true : d.v === "false" ? false : d.v; return bdRedraw();
    case "bd-extra": BD.L.extra = Math.max(0, Math.min(6, BD.L.extra + +d.d)); return bdRedraw();
    case "bd-view": BD.view = d.v; try { localStorage.setItem(`${STORE}-bdview`, d.v); } catch {} return bdRedraw();
    case "bd-zoom": {
      const p = BD.z / PRINT;
      BD.zoom = +d.d === 0 ? null : +d.d > 0 ? (BD_ZOOMS.find(z => z > p + 0.01) ?? BD.zoom) : ([...BD_ZOOMS].reverse().find(z => z < p - 0.01) ?? BD.zoom);
      return bdFit();
    }
    case "bd-jump": BD.book = d.v; for (const b of $$(".bd-jump button")) b.setAttribute("aria-selected", String(b === t));
      return $(`#bd-book-${d.v}`)?.scrollIntoView({ behavior: bdSmooth(), block: "start" });
    case "bd-scheme": return toast("The marking scheme beside the pages comes in a later step");
    case "bd-more": return openPop(t, `<div class="pop-list">${bdItem('data-act="pr-paper"', "Practise this paper", "practice")}
        ${bdItem('data-act="todo" data-msg="Saving and sharing come in a later step."', "Save a copy", "copy")}${bdItem('data-act="todo" data-msg="Saving and sharing come in a later step."', "Share", "share")}
        ${bdItem('data-act="todo" data-msg="A new paper comes in a later step."', "Start a new paper", "plus")}</div>`);
    case "bd-cmenu": return openPop(t, `<div class="pop-list">${[["topic", "Arrange by topic", "list"], ["year", "Arrange by year", "clock"], ["marks", "Arrange by marks", "sliders"], ["shuffle", "Shuffle each section", "shuffle"]]
        .map(([v, l, ic]) => bdItem(`data-act="bd-arrange" data-v="${v}"`, l, ic)).join("")}<div class="pop-sep">${bdItem('data-act="bd-clear"', "Remove every question", "trash", { danger: true })}</div></div>`);
    case "bd-qmenu": BD.sel = d.id; bdPaint(); return openPop(t, `<div class="pop-list">${bdActs(d.id).map(([act, l, ic, ok, danger]) => bdItem(bdActAttrs(d.id, act), l, ic, { ok, danger })).join("")}</div>`);
    case "bd-balance": return openPop(t, `<div class="pop-pad bd-balpop">${bdBalance()}</div>`);
    case "bd-arrange": return bdArrange(d.v);
    case "bd-clear": return dialog("Remove every question?", `<p>The paper keeps its title and layout.</p>`, [["Cancel", "", null], ["Remove them all", "danger", () => {
        const before = [...state.basket];
        state.basket = []; BD.sel = null; setActiveNav(); bdRedraw();
        toast("Removed every question", () => { state.basket = before; setActiveNav(); bdRedraw(); });
      }]]);
    case "bd-up": case "bd-down": return bdMove(d.id, d.act === "bd-up" ? -1 : 1);
    case "bd-break": if (BD.breaks.has(d.id)) BD.breaks.delete(d.id); else BD.breaks.add(d.id); return bdRedraw();
    case "bd-parts": return toast("Choosing parts comes in a later step");
    case "bd-remove": return bdRemove(d.id);
  }
});
document.addEventListener("change", ev => {
  const k = ev.target.dataset?.bdSet;
  if (k) { BD.L[k] = ev.target.checked; bdRedraw(); }
});
document.addEventListener("input", ev => {
  if (ev.target.id !== "bd-title") return;
  BD.title = ev.target.value;
  for (const el of $$(".bd-cv-title")) el.textContent = BD.title;
});
document.addEventListener("keydown", ev => {
  if (state.page !== "build") return;
  const row = ev.target.closest?.(".bd-crow");
  if (row && ev.target === row) {                          // a row: Enter picks it, Alt with the arrows moves it
    if (ev.key === "Enter" || ev.key === " ") { ev.preventDefault(); return bdPick(row.dataset.id); }
    if (ev.altKey && (ev.key === "ArrowUp" || ev.key === "ArrowDown")) { ev.preventDefault(); return bdMove(row.dataset.id, ev.key === "ArrowUp" ? -1 : 1); }
  }
  if (ev.key !== "Escape" || $(".pop-layer") || $("#layer").innerHTML) return;
  if (BD.sideOpen || BD.layOpen) { BD.sideOpen = BD.layOpen = false; return bdClass(); }
  if (BD.sel) { BD.sel = null; if (state.lab.cact === "menu") bdPaint(); else { bdRefreshContents(); bdPaint(); } }
});

// the question and the booklet in view as the pages scroll: lit in the contents (kept in sight there) and the jump
let bdSpying = false;
function bdSpy() {
  bdSpying = false;
  const books = $$(".bd-book");
  if (books.length > 1) {
    let cur = books[0];
    for (const b of books) if (b.getBoundingClientRect().top < innerHeight / 3) cur = b;
    if (cur.dataset.n !== BD.book) {
      BD.book = cur.dataset.n;
      for (const b of $$(".bd-jump button")) b.setAttribute("aria-selected", String(b.dataset.v === BD.book));
    }
  }
  let cur = null;
  for (const b of $$(".bd-block[data-first]")) { if (b.getBoundingClientRect().top < innerHeight / 3) cur = b.dataset.item; else break; }
  if (cur === BD.inview) return;
  BD.inview = cur;
  for (const r of $$(".bd-crow")) r.dataset.inview = String(r.dataset.id === cur);
  const side = $(".bd-left"), row = cur && $(`.bd-crow[data-id="${cur}"]`);
  if (!row || bdDrag?.on || side.scrollHeight <= side.clientHeight || !side.offsetParent) return;
  const r = row.getBoundingClientRect(), s = side.getBoundingClientRect();
  if (r.top < s.top + 40) side.scrollTop -= s.top + 40 - r.top;
  else if (r.bottom > s.bottom - 40) side.scrollTop += r.bottom - (s.bottom - 40);
}
addEventListener("scroll", () => { if (!bdSpying && state.page === "build") { bdSpying = true; requestAnimationFrame(bdSpy); } }, { passive: true });
