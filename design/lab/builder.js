// The paper builder (round 5), designed a step at a time. Step 1 is the frame: where the layout settings go (option
// bframe: a column at the right, a panel opened from the bar, a tab beside Contents, a strip over the pages), the
// paper's bar (bhead: a title then a bar that stays, one bar, a title with floating tools) and how the pages are shown
// (bview: one under another, or in pairs as the booklet opens). What the contents, the settings and the pages' own
// furniture (covers, the answer grid) hold is a placeholder, tagged so, until its own step.

const BD = {
  title: "Class test: waves and electricity",
  zoom: null,                          // of the printed size; null: the pages fit the space (never past the printed size)
  z: 1,                                // the zoom in use, px per pt
  layOpen: false,                      // the layout panel, where it opens on demand
  sideOpen: false,                     // the contents, as a panel over the pages on a narrow screen
  tab: "contents",                     // the sidebar's tab (layout as a tab beside Contents)
  sel: null,                           // the question picked in the contents
  book: "1",                           // the booklet in view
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

// ---------- the pages ----------
// The paper as booklets of A4 pages: Paper 1 (cover, the sheets, Section 1) and Paper 2 (cover, the answer grid,
// Section 2, extra answer pages), or all of it in one booklet. A page is {kind: cover | sheet | grid | questions |
// extra}; a questions page holds blocks {el, y, h, item} (el null: answer space).
function bdBooklets() {
  const { mcq, written } = paperItems(), L = BD.L, nums = bdNumbers();
  const two = L.booklets && mcq.length && written.length;
  const books = [];
  let book = null, page = null, y = 0;
  const newBook = n => { book = { n, pages: [] }; books.push(book); page = null; };
  const own = (kind, o = {}) => { book.pages.push({ kind, ...o }); page = null; };
  const newPage = isWritten => { page = { kind: "questions", blocks: [], written: isWritten }; book.pages.push(page); y = BD_TOP + (isWritten ? 14 : 0); };
  const put = (el, h, isWritten, item = null) => {
    if (!page || (y + h > BD_BOTTOM && y > BD_TOP + 20)) newPage(isWritten);
    page.blocks.push({ el, y, h, item });
    y += h;
  };
  const place = (id, isWritten) => {
    const q = Q[id];
    addMaths(q.maths);
    const pieces = orderedPieces(q), left = Math.min(0, ...pieces.map(([, p]) => p.x0 || 0));
    pieces.forEach(([key, piece], k) => {
      const el = renderPiece(fillSlots(q, piece, nums[id]), q.style, { fill: true });
      const x0 = Math.min(0, piece.x0 || 0);
      Object.assign(el.style, { width: `${Math.ceil(piece.w - x0)}px`, height: `${Math.ceil(piece.h)}px`, marginLeft: `${x0 - left}px` });
      if (k === 0 && L.source) el.dataset.src = shortLabel(BY_ID[id]);
      put(el, Math.ceil(piece.h) + 8, isWritten, id);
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
  if (two) {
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
  for (const r of $$(".bd-crow")) r.setAttribute("aria-current", String(r.dataset.id === BD.sel));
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
  const natural = state.lab.bview === "spread" ? 2 * PAGE.w : PAGE.w;
  const fitZ = Math.max(0.2, (scroll.clientWidth - 8) / natural);
  BD.z = BD.zoom == null ? Math.min(PRINT, fitZ) : BD.zoom * PRINT;
  for (const s of $$(".bd-sheets")) s.style.zoom = BD.z;
  for (const v of $$(".bd-zoomval")) v.textContent = `${Math.round(BD.z / PRINT * 100)}%`;
}
const bdObs = new ResizeObserver(() => bdFit());

// ---------- the contents and the layout settings (placeholders for their own steps) ----------
function bdContents() {
  const { mcq, written } = paperItems(), nums = bdNumbers(), two = BD.L.booklets && mcq.length && written.length;
  const row = id => { const e = BY_ID[id];
    return `<button class="bd-crow" data-act="bd-pick" data-id="${id}" aria-current="${BD.sel === id}"><span class="bd-cnum">${nums[id]}</span>
      <span class="bd-ctext"><b>${esc(shortLabel(e))}</b><span>${esc(shortTopic(e.topics[0]))}</span></span><span class="bd-cmarks">${e.marks}</span></button>`; };
  const group = (title, ids, marks) => ids.length ? `<div class="bd-cgroup"><h3 class="fgroup-title split">${title}<span>${plural(marks, "mark")}</span></h3>${ids.map(row).join("")}</div>` : "";
  return mcq.length || written.length
    ? group(two ? "Paper 1 · Section 1" : "Section 1", mcq, mcq.length) + group(two ? "Paper 2 · Section 2" : mcq.length ? "Section 2" : "Section 1", written, marksOf(written))
    : `<p class="hint">No questions yet.</p>`;
}

const bdSeg = (k, items, cls = "") => `<div class="tabs choice ${cls}" role="radiogroup">${items.map(([v, l]) =>
  `<button role="radio" data-act="bd-set" data-k="${k}" data-v="${v}" aria-checked="${String(BD.L[k]) === v}" aria-selected="${String(BD.L[k]) === v}">${l}</button>`).join("")}</div>`;
const bdSwitch = (k, l) => `<label class="switch"><input type="checkbox" data-bd-set="${k}" ${BD.L[k] ? "checked" : ""}><span class="track"><i></i></span><span>${l}</span></label>`;
const bdExtra = () => `<div class="bd-extrarow"><span>Extra answer pages</span><span class="stepper">${iconbtn("minus", "Fewer", `data-act="bd-extra" data-d="-1" ${BD.L.extra ? "" : "disabled"}`)}<output>${BD.L.extra}</output>${iconbtn("plus", "More", `data-act="bd-extra" data-d="1" ${BD.L.extra < 6 ? "" : "disabled"}`)}</span></div>`;
const bdPagesOpts = () => `${bdSwitch("cover", "Covers")}${bdSwitch("data", "Data sheet")}${bdSwitch("rels", "Relationships sheet")}${bdExtra()}`;
const bdQuestionOpts = () => `${bdSwitch("relabel", "Relabel parts")}${bdSwitch("source", "Show where each question is from")}`;
const bdLayout = () => `<div class="bd-lay">
    <div class="bd-field"><h3 class="fgroup-title">Booklets</h3>${bdSeg("booklets", [["true", "Paper 1 and Paper 2"], ["false", "One"]], "full")}</div>
    <div class="bd-field"><h3 class="fgroup-title">Answer space</h3>${bdSeg("space", [["true", "As in the exam"], ["false", "None"]], "full")}</div>
    <div class="bd-field"><h3 class="fgroup-title">Numbering</h3>${bdSeg("numbering", [["sections", "Per section"], ["throughout", "Throughout"]], "full")}</div>
    <div class="bd-field"><h3 class="fgroup-title">Pages</h3>${bdPagesOpts()}</div>
    <div class="bd-field"><h3 class="fgroup-title">Questions</h3>${bdQuestionOpts()}</div></div>`;
const bdStrip = () => `<div class="bd-strip" role="toolbar" aria-label="Layout">
    <span class="bd-sf"><span class="bd-sl">Booklets</span>${bdSeg("booklets", [["true", "Two"], ["false", "One"]])}</span>
    <span class="bd-sf"><span class="bd-sl">Answer space</span>${bdSeg("space", [["true", "Exam"], ["false", "None"]])}</span>
    <span class="bd-sf"><span class="bd-sl">Numbering</span>${bdSeg("numbering", [["sections", "Per section"], ["throughout", "Throughout"]])}</span>
    <button class="btn sm" data-act="bd-menu" data-v="pages" aria-haspopup="true"><span class="lbl">Pages</span>${icon("down")}</button>
    <button class="btn sm" data-act="bd-menu" data-v="questions" aria-haspopup="true"><span class="lbl">Questions</span>${icon("down")}</button>${BD_PH}</div>`;
const bdMenu = v => `<div class="pop-pad stack">${v === "pages" ? bdPagesOpts() : bdQuestionOpts()}</div>`;

// ---------- the page ----------
function renderBuild(main) {
  const { all } = paperItems();
  const books = all.length ? bdBooklets() : [];
  const frame = state.lab.bframe, head = state.lab.bhead, view = state.lab.bview;
  const pageCount = books.reduce((s, b) => s + b.pages.length, 0);
  const summary = all.length ? `${plural(all.length, "question")} · ${marksOf(all)} marks · ${plural(pageCount, "page")}` : "No questions yet";
  const title = cls => `<input class="title-input ${cls}" id="bd-title" value="${esc(BD.title)}" aria-label="Paper title" spellcheck="false">`;
  const toggles = `${btn("Contents", "list", { kind: "bd-sidebtn", attrs: 'data-act="bd-side"' })}${frame === "right" || frame === "drawer" ? btn("Layout", "sliders", { kind: "bd-laybtn", attrs: `data-act="bd-lay" aria-pressed="${BD.layOpen}"` }) : ""}`;
  const viewTools = `${books.length > 1 ? tabs([["1", "Paper 1"], ["2", "Paper 2"]], BD.book, "bd-jump", "choice bd-jump") : ""}
    <div class="zoom">${iconbtn("zoomout", "Zoom out", 'data-act="bd-zoom" data-d="-1"')}<button class="zoomval bd-zoomval" data-act="bd-zoom" data-d="0" title="Fit the pages to the space">100%</button>${iconbtn("zoomin", "Zoom in", 'data-act="bd-zoom" data-d="1"')}</div>`;
  const scheme = btn("Marking scheme", "book", { attrs: 'data-act="bd-scheme"' });
  const more = iconbtn("more", "More", 'data-act="bd-more" aria-haspopup="true"');
  const add = btn("Add questions", "plus", { attrs: 'data-go="browse"' });
  const exportBtn = btn("Export PDF", "download", { kind: "primary", attrs: 'data-act="todo" data-msg="Export comes in a later step."' });
  let top = "";
  if (head === "title") top = `${pagehead("", summary, "", { titleHtml: title("ph-title") })}
    <div class="bd-bar">${toggles}${viewTools}<span class="grow"></span>${add}${scheme}${more}${exportBtn}</div>`;
  else if (head === "one") top = `<div class="bd-bar"><div class="bd-titlebox">${title("bd-title-sm")}<span class="bd-sum">${summary}</span></div>${toggles}
    <span class="grow"></span>${viewTools}<span class="bd-sep" aria-hidden="true"></span>${add}${scheme}${more}${exportBtn}</div>`;
  else top = pagehead("", summary, `${add}${more}${exportBtn}`, { titleHtml: title("ph-title") });
  const x = (act, cls) => iconbtn("x", "Close", `data-act="${act}"`, `bd-x ${cls}`);
  const contentsPanel = panel(`Contents ${BD_PH}`, bdContents(), { actions: x("bd-side", "bd-x-side"), cls: "bd-panel" });
  const layoutPanel = panel(`Layout ${BD_PH}`, bdLayout(), { actions: x("bd-lay", "bd-x-lay"), cls: "bd-panel" });
  const left = frame === "tabs"
    ? `<section class="panel bd-panel"><div class="bd-tabhead">${tabs([["contents", "Contents"], ["layout", "Layout"]], BD.tab, "bd-tab", "full")}${x("bd-side", "bd-x-side")}</div>
       <div class="panel-body"><p class="bd-phline">${BD_PH}</p>${BD.tab === "contents" ? bdContents() : bdLayout()}</div></section>`
    : contentsPanel;
  const empty = `<div class="empty"><span class="empty-icon">${icon("build")}</span><h2>No questions yet</h2><p>Questions you add in Browse appear here as pages.</p>${btn("Browse questions", "browse", { kind: "primary", attrs: 'data-go="browse"' })}</div>`;
  main.innerHTML = `<div class="bd${BD.layOpen ? " lay-open" : ""}${BD.sideOpen ? " side-open" : ""}" data-frame="${frame}" data-head="${head}">${top}
    <div class="bd-body">
      <aside class="bd-side bd-left" aria-label="Contents">${left}</aside>
      <section class="bd-canvas" aria-label="The paper's pages">${frame === "strip" ? bdStrip() : ""}
        <div class="bd-scroll">${all.length ? books.map(b => `<section class="bd-book" id="bd-book-${b.n}" data-n="${b.n}">${books.length > 1 ? `<h2 class="bd-booklabel">Paper ${b.n}<span> · ${plural(b.pages.length, "page")}</span></h2>` : ""}<div class="bd-sheets" data-view="${view}"></div></section>`).join("") : empty}</div>
        ${head === "float" ? `<div class="bd-float" role="toolbar" aria-label="View">${toggles}${viewTools}${scheme}</div>` : ""}</section>
      ${frame === "right" || frame === "drawer" ? `<aside class="bd-side bd-right" aria-label="Layout">${layoutPanel}</aside>` : ""}
    </div><div class="bd-scrim" data-act="bd-close"></div></div>`;
  books.forEach((b, i) => {
    const box = $$(".bd-sheets", main)[i];
    b.pages.forEach((pg, k) => box.appendChild(bdPage(pg, k, k === b.pages.length - 1, view === "spread")));
  });
  bdPaint();
  bdObs.disconnect();
  const scroll = $(".bd-scroll", main);
  if (scroll) bdObs.observe(scroll);
  bdFit();
}

// ---------- actions ----------
function bdRedraw() { const y = scrollY; render(); window.scrollTo(0, y); if ($(".pop-layer") && state.popMenu) refillPop(bdMenu(state.popMenu)); }
const bdClass = () => { const el = $(".bd"); if (el) { el.classList.toggle("lay-open", BD.layOpen); el.classList.toggle("side-open", BD.sideOpen); } };
const bdSmooth = () => matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth";
document.addEventListener("click", ev => {
  const t = ev.target.closest("[data-act]");
  if (!t || t.disabled || !t.dataset.act.startsWith("bd-")) return;
  const d = t.dataset;
  switch (d.act) {
    case "bd-pick": {
      BD.sel = d.id;
      bdPaint();
      if ($("#app").clientWidth < 1024) { BD.sideOpen = false; bdClass(); }     // (the contents panel over the pages closes)
      $(`.bd-block[data-item="${d.id}"]`)?.scrollIntoView({ behavior: bdSmooth(), block: "center" });
      return;
    }
    case "bd-side": BD.sideOpen = !BD.sideOpen; return bdClass();
    case "bd-lay": BD.layOpen = !BD.layOpen; $(".bd-laybtn")?.setAttribute("aria-pressed", String(BD.layOpen)); return bdClass();
    case "bd-close": BD.sideOpen = BD.layOpen = false; return bdClass();
    case "bd-tab": BD.tab = d.v; return bdRedraw();
    case "bd-set": BD.L[d.k] = d.v === "true" ? true : d.v === "false" ? false : d.v; return bdRedraw();
    case "bd-extra": BD.L.extra = Math.max(0, Math.min(6, BD.L.extra + +d.d)); return bdRedraw();
    case "bd-zoom": {
      const p = BD.z / PRINT;
      BD.zoom = +d.d === 0 ? null : +d.d > 0 ? (BD_ZOOMS.find(z => z > p + 0.01) ?? BD.zoom) : ([...BD_ZOOMS].reverse().find(z => z < p - 0.01) ?? BD.zoom);
      return bdFit();
    }
    case "bd-jump": BD.book = d.v; for (const b of $$(".bd-jump button")) b.setAttribute("aria-selected", String(b === t));
      return $(`#bd-book-${d.v}`)?.scrollIntoView({ behavior: bdSmooth(), block: "start" });
    case "bd-scheme": return toast("The marking scheme beside the pages comes in a later step");
    case "bd-more": state.popMenu = null; return openPop(t, `<div class="pop-list">
        <button class="pop-item" data-act="pr-paper">${icon("practice")}<span class="pi-main"><b>Practise this paper</b></span></button>
        <button class="pop-item" data-act="todo" data-msg="Saving and sharing come in a later step.">${icon("copy")}<span class="pi-main"><b>Save a copy</b></span></button>
        <button class="pop-item" data-act="todo" data-msg="Saving and sharing come in a later step.">${icon("share")}<span class="pi-main"><b>Share</b></span></button>
        <button class="pop-item" data-act="todo" data-msg="A new paper comes in a later step.">${icon("plus")}<span class="pi-main"><b>Start a new paper</b></span></button></div>`);
    case "bd-menu": openPop(t, bdMenu(d.v)); state.popMenu = d.v; return;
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
document.addEventListener("keydown", ev => { if (ev.key === "Escape" && (BD.sideOpen || BD.layOpen) && !$(".pop-layer")) { BD.sideOpen = BD.layOpen = false; bdClass(); } });
let bdSpying = false;
addEventListener("scroll", () => {                         // (the booklet in view lit in the jump buttons)
  if (bdSpying || state.page !== "build") return;
  bdSpying = true;
  requestAnimationFrame(() => {
    bdSpying = false;
    const books = $$(".bd-book");
    if (books.length < 2) return;
    let cur = books[0];
    for (const b of books) if (b.getBoundingClientRect().top < innerHeight / 3) cur = b;
    if (cur.dataset.n === BD.book) return;
    BD.book = cur.dataset.n;
    for (const b of $$(".bd-jump button")) b.setAttribute("aria-selected", String(b.dataset.v === BD.book));
  });
}, { passive: true });
