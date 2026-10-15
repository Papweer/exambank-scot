// The paper builder (round 5), designed a step at a time. Decided: the frame (step 1): Contents at the left; the
// layout settings in a column at the right (below 1280 px a panel opened from the tools); the title, the counts and
// the paper's actions at the top, as on every page; the view tools floating at the foot of the pages (the booklet
// jump, one or two pages across, zoom, the marking scheme). The contents (step 2): two lines a question (number,
// where it is from, marks; its topic), dragged anywhere to reorder its section, a ⋯ menu over the marks, the marks
// breakdown under the list. Working on the pages (step 3): pointing at a question outlines it and shows a bar of its
// tools above it; the space under a part has a handle on its bottom edge and − and + buttons, as far as its page
// allows; answer space outlined on screen. Step 4 is the layout settings, with what is open as options (lgroup: how
// they are set out; lpreset: starting points). Covers, the answer grid, choosing parts, the scheme and export are
// placeholders, tagged so, until their own steps.

const BD = {
  title: "Class test: waves and electricity",
  zoom: null,                          // of the printed size; null: the pages fit the space (never past the printed size)
  z: 1,                                // the zoom in use, px per pt
  view: (() => { try { return localStorage.getItem(`${STORE}-bdview`) === "spread" ? "spread" : "column"; } catch { return "column"; } })(),
  layOpen: false,                      // the layout column, where it opens on demand
  sideOpen: false,                     // the contents, as a panel over the pages on a narrow screen
  sel: null,                           // the question picked (in the contents or on the pages)
  hov: null, hovTimer: 0,              // the question under the pointer
  sp: null, spTimer: 0,                // the answer space under the pointer (or tapped): "id|part"
  inview: null,                        // the question being looked at on the pages
  book: "1",                           // the booklet in view
  breaks: new Set(),                   // questions that start a new page
  pbreaks: new Set(),                  // "id|part": a new page after the part
  space: new Map(),                    // "id|part" → answer space set by hand, pt
  noClick: false,                      // (the click that ends a drag)
  moreOpen: false, open: new Set(["details"]), ltab: "paper",      // (how the settings were left: More, the open groups, the tab)
  L: { subtitle: "", time: null, booklets: true, space: true, numbering: "sections", cover: true, data: true, rels: true, extra: 1, relabel: true, source: false },
};
const BD_ZOOMS = [0.5, 0.67, 0.75, 0.85, 1, 1.25, 1.5];
const BD_TOP = PAGE.m + 6, BD_BOTTOM = PAGE.h - PAGE.m - 18, BD_MAXSPACE = BD_BOTTOM - BD_TOP - 40;
const BD_LINE = 21;                                        // a line of answer space, pt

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
const bdPart = (id, label) => (Q[id]?.parts || []).find(p => p.label === label);
const bdSpaceOf = (id, label) => BD.space.get(`${id}|${label}`) ?? bdPart(id, label)?.space ?? 0;
const bdLines = pt => { const n = Math.round(pt / BD_LINE * 2) / 2; return `${n} line${n === 1 ? "" : "s"}`; };

// ---------- the pages ----------
// The paper as booklets of A4 pages: Paper 1 (cover, the sheets, Section 1) and Paper 2 (cover, the answer grid,
// Section 2, extra answer pages), or all of it in one booklet. A page is {kind: cover | sheet | grid | questions |
// extra}; a questions page holds blocks {el, y, h, item, first, part} (el null: a part's answer space) and brk, where
// a page break set by hand ends it.
function bdBooklets() {
  const { mcq, written } = paperItems(), L = BD.L, nums = bdNumbers();
  const books = [];
  let book = null, page = null, y = 0;
  const newBook = n => { book = { n, pages: [] }; books.push(book); page = null; };
  const own = (kind, o = {}) => { book.pages.push({ kind, ...o }); page = null; };
  const newPage = isWritten => { page = { kind: "questions", blocks: [], written: isWritten }; book.pages.push(page); y = BD_TOP + (isWritten ? 14 : 0); };
  const breakPage = isWritten => { page.brk = y; newPage(isWritten); };
  const put = (el, h, isWritten) => {
    if (!page || (y + h > BD_BOTTOM && y > BD_TOP + 20)) newPage(isWritten);
    page.blocks.push({ el, y, h });
    y += h;
  };
  // A question in units: each part with its answer space (never parted from it), with what comes before the part
  // (the stem, a part's lead-in). A question that fits on a page is never split: when it does not fit in what is left,
  // it starts the next page; a longer one breaks between units.
  const place = (id, isWritten) => {
    const q = Q[id];
    addMaths(q.maths);
    const pieces = orderedPieces(q), left = Math.min(0, ...pieces.map(([, p]) => p.x0 || 0));
    const units = [];
    let cur = [];
    pieces.forEach(([key, piece], k) => {
      const el = renderPiece(fillSlots(q, piece, nums[id]), q.style, { fill: true });
      const x0 = Math.min(0, piece.x0 || 0);
      Object.assign(el.style, { width: `${Math.ceil(piece.w - x0)}px`, height: `${Math.ceil(piece.h)}px`, marginLeft: `${x0 - left}px` });
      if (k === 0 && L.source) el.dataset.src = shortLabel(BY_ID[id]);
      cur.push({ el, h: Math.ceil(piece.h) + 8, item: id, first: k === 0, part: key });
      if ((q.parts || []).find(p => p.label === key)?.marks == null) return;
      const sp = isWritten && L.space ? bdSpaceOf(id, key) : 0;
      if (sp > 0) cur.push({ el: null, h: Math.min(sp, BD_MAXSPACE), item: id, part: key });
      units.push({ blocks: cur, brk: BD.pbreaks.has(`${id}|${key}`) });
      cur = [];
    });
    if (cur.length) { if (units.length) units[units.length - 1].blocks.push(...cur); else units.push({ blocks: cur, brk: false }); }
    const height = u => u.blocks.reduce((s, b) => s + b.h, 0), total = units.reduce((s, u) => s + height(u), 0);
    const placed = () => page.blocks.some(b => b.item);  // (a question on the page already, not only the section's heading)
    if (BD.breaks.has(id) && placed()) breakPage(isWritten);
    else if (placed() && y + total > BD_BOTTOM && total <= BD_BOTTOM - BD_TOP - (isWritten ? 14 : 0)) newPage(isWritten);
    units.forEach((u, i) => {
      if (placed() && y + height(u) > BD_BOTTOM) newPage(isWritten);
      for (const b of u.blocks) {
        const h = b.el ? b.h : Math.max(0, Math.min(b.h, BD_BOTTOM - y));   // (a part too tall for any page: its space cut to fit)
        page.blocks.push({ ...b, y, h });
        y += h;
      }
      if (u.brk && i < units.length - 1) breakPage(isWritten);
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
        <div class="bd-cv-sub">${esc(BD.L.subtitle)}</div><div class="bd-cv-paper">${BD_PAPER[pg.paper]}</div>
        <div class="bd-cv-meta">Duration — ${bdDuration(bdTime())}<br>Total marks — ${marksOf(paperItems().all)}</div><div class="bd-cv-ph">The cover: a placeholder, designed in a later step</div></div>`;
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
      if (b.part) wrap.dataset.part = b.part;
      if (b.first) wrap.dataset.first = "";
      Object.assign(wrap.style, { left: `${PAGE.m}px`, top: `${b.y}px`, width: `${PAGE.w - 2 * PAGE.m}px`, height: `${b.h}px` });
      if (b.el) wrap.appendChild(b.el);
      a4.appendChild(wrap);
    }
    if (pg.brk != null) a4.appendChild(html(`<div class="bd-brkmark" style="top:${pg.brk + 6}px"><span>Page break</span></div>`));
    if (pg.written) a4.appendChild(html(`<div class="bd-marks">MARKS</div>`));
  } else a4.innerHTML = bdOwnPage(pg);
  if (pg.kind !== "cover" && pg.kind !== "sheet") a4.appendChild(html(`<div class="bd-pnum">page ${String(k + 1).padStart(2, "0")}</div>`));
  if (!last && pg.kind !== "sheet") a4.appendChild(html(`<div class="bd-turn">[Turn over</div>`));
  return a4;
}

// the picked question outlined on each page it is on, and the one under the pointer more lightly
function bdPaint() {
  for (const box of $$(".bd-pick, .bd-hov")) box.remove();
  for (const r of $$(".bd-crow")) r.dataset.picked = String(r.dataset.id === BD.sel);
  const outline = (id, cls) => {
    for (const page of $$(".bd-page")) {
      const blocks = $$(`.bd-block[data-item="${id}"]`, page);
      if (!blocks.length) continue;
      const y0 = parseFloat(blocks[0].style.top) - 4, last = blocks[blocks.length - 1], y1 = parseFloat(last.style.top) + parseFloat(last.style.height);
      page.appendChild(html(`<div class="${cls}" style="top:${y0}px;height:${Math.max(24, y1 - y0)}px;left:${PAGE.m - 8}px;width:${PAGE.w - 2 * PAGE.m + 16}px"></div>`));
    }
  };
  if (BD.sel) outline(BD.sel, "bd-pick");
  if (BD.hov && BD.hov !== BD.sel) outline(BD.hov, "bd-hov");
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
  bdPlaceTools();
}
const bdObs = new ResizeObserver(() => bdFit());

// ---------- a question's actions (its ⋯ in the contents, its tools on the page) ----------
// [act, label, icon, allowed, danger]; Open goes to the question's page (its back link returns)
function bdActs(id) {
  return [["bd-parts", "Choose parts", "select", BY_ID[id].type === "written"],
          ["bd-break", BD.breaks.has(id) ? "Remove the page break" : "Start on a new page", "pagebreak", true],
          ["open", "Open the question", "eye", true], ["edit", "Edit a copy", "edit", true],
          ["bd-remove", "Remove from the paper", "trash", true, true]];
}
const bdActAttrs = (id, act) => act === "open" ? `data-go="question" data-arg="${id}"` : `data-act="${act}" data-id="${id}"`;

// ---------- the contents ----------
function bdRow(id, num) {
  const e = BY_ID[id];
  const flag = BD.breaks.has(id) ? `<span class="bd-cflag" title="Starts on a new page">${icon("pagebreak")}</span>` : "";
  return `<div class="bd-crow" role="listitem" tabindex="0" data-id="${id}" data-picked="${BD.sel === id}" data-inview="${BD.inview === id}" aria-label="Question ${num}, ${esc(shortLabel(e))}, ${plural(e.marks, "mark")}">
    <div class="bd-cline"><span class="bd-cnum">${num}</span><span class="bd-ctext"><b>${esc(shortLabel(e))}</b><span data-unit="${e.unit}"><i class="dot"></i>${esc(shortTopic(e.topics[0]))}</span></span>${flag}
      <span class="bd-cend"><span class="bd-cmarks">${e.marks}</span>${iconbtn("more", "Question options", `data-act="bd-qmenu" data-id="${id}" aria-haspopup="true"`, "bd-cmore")}</span></div></div>`;
}
function bdContents() {
  const { mcq, written, all } = paperItems(), nums = bdNumbers(), two = bdTwo();
  if (!all.length) return `<p class="hint">No questions yet.</p>`;
  const group = (title, ids, marks, type) => ids.length ? `<div class="bd-cgroup"><h3 class="fgroup-title split">${title}<span>${plural(marks, "mark")}</span></h3>
    <div class="bd-clist" role="list" data-type="${type}">${ids.map(id => bdRow(id, nums[id])).join("")}</div></div>` : "";
  return group(two ? "Paper 1 · Section 1" : "Section 1", mcq, mcq.length, "mcq") + group(two ? "Paper 2 · Section 2" : mcq.length ? "Section 2" : "Section 1", written, marksOf(written), "written");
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
function bdBalance() {
  const { units, kinds, grades, total } = bdTally(), order = UNITS.filter(u => units[u]);
  const row = (l, n, cls = "bd-brow") => `<div class="${cls}"><span>${l}</span><b>${n}</b><small>${Math.round(100 * n / total)}%</small></div>`;
  return `<div class="bd-balbar" role="img" aria-label="Marks by unit">${order.map(u => `<i data-unit="${u}" style="flex:${units[u].marks}" title="${esc(T.units[u] || u)}: ${units[u].marks} marks"></i>`).join("")}</div>
    <div class="bd-bgroup">${order.map(u => `<details class="bd-bunit" data-unit="${u}"><summary>${row(`<i class="dot"></i>${esc(UNIT_SHORT[u])}`, units[u].marks)}</summary>
      ${Object.entries(units[u].topics).sort((a, b) => b[1] - a[1]).map(([t, n]) => row(esc(shortTopic(t)), n, "bd-brow sub")).join("")}</details>`).join("")}</div>
    <h3 class="fgroup-title">Kind</h3><div class="bd-bgroup">${Object.entries(kinds).sort((a, b) => b[1] - a[1]).map(([k, n]) => row(esc(KIND_NAMES[k] || k), n)).join("")}</div>
    <h3 class="fgroup-title">Aimed at <span class="tag" title="Sample data until the metadata exists">sample</span></h3>
    <div class="bd-bgroup">${row("Grade C", grades.c)}${row("Grade A", grades.a)}</div>`;
}

// ---------- the layout settings ----------
// Starting points set several at once; changing the answer space (or choosing the exam's again) with spaces changed
// by hand asks first, and keeping them changes nothing. The time allowed comes from the marks at the exam's pace until
// it is changed.
const BD_STARTS = [
  ["exam", "Full exam", "Two booklets with covers, the sheets, the exam's answer space", { booklets: true, space: true, cover: true, data: true, rels: true, extra: 1 }],
  ["test", "Class test", "One booklet with a cover, the sheets and answer space", { booklets: false, space: true, cover: true, data: true, rels: true, extra: 0 }],
  ["sheet", "Worksheet", "Only the questions, answered on paper", { booklets: false, space: false, cover: false, data: false, rels: false, extra: 0 }],
];
const bdStart = () => BD_STARTS.find(([, , , v]) => Object.entries(v).every(([k, x]) => BD.L[k] === x))?.[0] || "custom";
const bdTime = () => { const { mcq, written } = paperItems(); return BD.L.time ?? Math.max(5, Math.round((mcq.length * PR_PACE.mcq + marksOf(written) * PR_PACE.written) / 300) * 5); };
const bdDuration = m => [Math.floor(m / 60) && plural(Math.floor(m / 60), "hour"), m % 60 && plural(m % 60, "minute")].filter(Boolean).join(" ");
function bdApply(changes, resetSpaces = false) {
  const go = () => { if (resetSpaces || ("space" in changes && changes.space !== BD.L.space)) BD.space.clear(); Object.assign(BD.L, changes); bdRedraw(); };
  if (BD.space.size && (resetSpaces || ("space" in changes && changes.space !== BD.L.space)))
    return dialog("Reset the answer space you changed?", `<p>${plural(BD.space.size, "part")} ${BD.space.size === 1 ? "has" : "have"} answer space set by hand.</p>`,
                  [["Keep them", "", bdRedraw], ["Reset", "primary", go]]);
  go();
}

const bdSeg = (k, items) => `<div class="tabs choice full" role="radiogroup">${items.map(([v, l]) =>
  `<button role="radio" data-act="bd-set" data-k="${k}" data-v="${v}" aria-checked="${String(BD.L[k]) === v}" aria-selected="${String(BD.L[k]) === v}">${l}</button>`).join("")}</div>`;
const bdSwitch = (k, l) => `<label class="switch"><input type="checkbox" data-bd-set="${k}" ${BD.L[k] ? "checked" : ""}><span class="track"><i></i></span><span>${l}</span></label>`;
// the settings in groups: [id, title, what it is set to, its controls, main (shown before More)]
function bdGroups() {
  const L = BD.L, hand = BD.space.size;
  return [
    ["details", "Details", [L.subtitle, bdDuration(bdTime())].filter(Boolean).join(" · "), `
      <label class="field text bd-subfield"><input data-bd-text="subtitle" value="${esc(L.subtitle)}" placeholder="Subtitle: class, date" aria-label="Subtitle"></label>
      <div class="bd-setrow"><span>Time allowed</span><span class="stepper">${iconbtn("minus", "5 minutes less", `data-act="bd-time" data-d="-5" ${bdTime() > 5 ? "" : "disabled"}`)}<output>${minutes(bdTime() * 60)}</output>${iconbtn("plus", "5 minutes more", 'data-act="bd-time" data-d="5"')}</span></div>
      <div class="bd-setnote">${L.time == null ? "From the marks, at the exam's pace" : `Set by hand · <button class="bd-link" data-act="bd-time" data-d="0">Use the marks</button>`}</div>`, true],
    ["booklets", "Booklets", L.booklets ? "Paper 1 and Paper 2" : "One booklet", bdSeg("booklets", [["true", "Paper 1 and Paper 2"], ["false", "One"]]), true],
    ["space", "Answer space", L.space ? `As in the exam${hand ? `, ${hand} changed` : ""}` : "None", `${bdSeg("space", [["true", "As in the exam"], ["false", "None"]])}
      ${L.space && hand ? `<div class="bd-setnote">${plural(hand, "part")} changed by hand · <button class="bd-link" data-act="bd-spaceall">Reset</button></div>` : ""}`, true],
    ["pages", "Pages", [L.cover && "covers", L.data && "data sheet", L.rels && "relationships sheet"].filter(Boolean).join(", ") || "None added",
      `${bdSwitch("cover", "Covers")}${bdSwitch("data", "Data sheet")}${bdSwitch("rels", "Relationships sheet")}`, true],
    ["extra", "Extra answer pages", L.extra ? String(L.extra) : "None", `<div class="bd-setrow"><span>At the end</span><span class="stepper">${iconbtn("minus", "Fewer", `data-act="bd-extra" data-d="-1" ${L.extra ? "" : "disabled"}`)}<output>${L.extra}</output>${iconbtn("plus", "More", `data-act="bd-extra" data-d="1" ${L.extra < 6 ? "" : "disabled"}`)}</span></div>`, false],
    ["numbering", "Numbering", L.numbering === "sections" ? "Per section" : "Throughout", bdSeg("numbering", [["sections", "Per section"], ["throughout", "Throughout"]]), false],
    ["questions", "Questions", [L.relabel && "parts relabelled", L.source && "sources shown"].filter(Boolean).join(", ") || "As printed", `${bdSwitch("relabel", "Relabel parts")}${bdSwitch("source", "Show where each question is from")}`, false],
  ];
}
const BD_TABS = [["paper", "Paper", ["details", "booklets", "space"]], ["pages", "Pages", ["pages", "extra"]], ["questions", "Questions", ["numbering", "questions"]]];
function bdLayout() {
  const groups = bdGroups(), field = ([id, title, , body]) => `<div class="bd-field" data-g="${id}"><h3 class="fgroup-title">${title}</h3>${body}</div>`;
  const start = bdStart(), starts = {
    none: "",
    cards: `<div class="bd-starts" role="group" aria-label="Start from">${BD_STARTS.map(([v, name, desc]) =>
      `<button class="bd-startcard" data-act="bd-start" data-v="${v}" aria-pressed="${start === v}"><b>${name}</b><span>${desc}</span></button>`).join("")}</div>`,
    menu: `<div class="bd-startmenu"><span class="fgroup-title">Start from</span><label class="field select"><select data-bd-start aria-label="Start from">${BD_STARTS.map(([v, name]) =>
      `<option value="${v}" ${start === v ? "selected" : ""}>${name}</option>`).join("")}${start === "custom" ? `<option value="custom" selected>Custom</option>` : ""}</select>${icon("down", "caret")}</label></div>`,
  }[state.lab.lpreset];
  let body;
  switch (state.lab.lgroup) {
    case "more": body = `${groups.filter(g => g[4]).map(field).join("")}<details class="bd-moregrp" ${BD.moreOpen ? "open" : ""}><summary>More settings</summary>
        <div class="bd-lay">${groups.filter(g => !g[4]).map(field).join("")}</div></details>`; break;
    case "accordion": body = groups.map(([id, title, sum, html]) => `<details class="bd-acc" data-g="${id}" ${BD.open.has(id) ? "open" : ""}><summary><b>${title}</b><span>${esc(sum)}</span></summary><div class="bd-accbody">${html}</div></details>`).join(""); break;
    case "tabs": body = `${tabs(BD_TABS.map(([v, l]) => [v, l]), BD.ltab, "bd-ltab", "full")}<div class="bd-lay">${groups.filter(g => BD_TABS.find(t => t[0] === BD.ltab)[2].includes(g[0])).map(field).join("")}</div>`; break;
    default: body = groups.map(field).join("");
  }
  return `${starts}<div class="bd-lay bd-lay-${state.lab.lgroup}">${body}</div>`;
}

// ---------- working on the pages: a question's tools, a part's answer space ----------
// Both float over the pages (in the canvas, at the screen's size whatever the zoom), placed from what they belong to.
function bdQuestionAt(ev) {                                // the question at the pointer's height on a page, margins included
  const page = ev.target.closest?.(".bd-page");
  if (!page) return null;
  const y = (ev.clientY - page.getBoundingClientRect().top) / BD.z;
  for (const b of $$(".bd-block[data-item]", page)) { const t = parseFloat(b.style.top); if (y >= t - 6 && y < t + parseFloat(b.style.height)) return b.dataset.item; }
  return null;
}
const bdToolsFor = () => BD.hov || BD.sel;           // (on touch, the question tapped)
function bdToolsHtml(id) {
  return `<span class="bd-qlabel" title="${esc(shortLabel(BY_ID[id]))}">Q${bdNumbers()[id]}</span>${bdActs(id).map(([act, l, ic, ok, danger]) =>
    `<button class="iconbtn${danger ? " danger" : ""}" ${bdActAttrs(id, act)} aria-label="${l}" title="${l}" ${ok ? "" : "disabled"}>${icon(ic)}</button>`).join("")}`;
}
const bdSpaceEl = key => { const [id, part] = key.split("|"); return $(`.bd-space[data-item="${id}"][data-part="${part}"]`); };
// how much more a space can take: down to the foot of its page, below the rest of its question there (more needs the
// question on a new page)
function bdSpaceRoom(key) {
  const el = bdSpaceEl(key);
  if (!el) return 0;
  const id = el.dataset.item, bottom = Math.max(...$$(`.bd-block[data-item="${id}"]`, el.parentElement).map(b => parseFloat(b.style.top) + parseFloat(b.style.height)));
  return Math.max(0, BD_BOTTOM - bottom);
}
function bdSpaceHtml(key) {
  const [id, part] = key.split("|"), el = bdSpaceEl(key), pt = el ? parseFloat(el.style.height) : bdSpaceOf(id, part), room = bdSpaceRoom(key);
  const first = $(`.bd-block[data-item="${id}"][data-first]`), page = el?.parentElement;
  const canBreak = !BD.breaks.has(id) && first?.parentElement === page && $$(".bd-block[data-item]", page).some(b => b.dataset.item !== id && parseFloat(b.style.top) < parseFloat(first.style.top));
  return `<div class="bd-shandle" data-key="${key}" title="Drag to change the space; double-click for the exam's size" role="separator" aria-label="Answer space for ${label(part)}"><i></i></div>
    <div class="bd-spill">${iconbtn("minus", "A line less", `data-act="bd-sp" data-key="${key}" data-d="-1" ${pt > 0 ? "" : "disabled"}`)}<span class="bd-slabel">${bdLines(pt)}</span>${iconbtn("plus", "A line more", `data-act="bd-sp" data-key="${key}" data-d="1" ${room >= 1 ? "" : "disabled"}`)}
      ${iconbtn("undo", "The exam's size", `data-act="bd-spreset" data-key="${key}" ${BD.space.has(key) ? "" : "disabled"}`)}
      ${iconbtn("pagebreak", BD.pbreaks.has(key) ? "Remove the page break after this part" : "Start a new page after this part", `data-act="bd-pbreak" data-key="${key}" aria-pressed="${BD.pbreaks.has(key)}"`)}</div>
    <div class="bd-sfull">The page is full${canBreak ? `<button data-act="bd-break" data-id="${id}">Start Q${bdNumbers()[id]} on a new page</button>` : ""}</div>`;
}
function bdTools() {                                       // what the tools show, then where
  bdPaint();
  const q = $(".bd-qtools"), s = $(".bd-stools");
  if (!q || !s) return;
  const id = bdToolsFor(), key = BD.sp;
  q.hidden = !id || !$(`.bd-block[data-item="${id}"][data-first]`);
  if (!q.hidden && q.dataset.id !== id) { q.innerHTML = bdToolsHtml(id); q.dataset.id = id; }
  s.hidden = !key || !$(`.bd-space[data-item="${key.split("|")[0]}"][data-part="${key.split("|")[1]}"]`);
  if (!s.hidden && s.dataset.key !== key) { s.innerHTML = bdSpaceHtml(key); s.dataset.key = key; s.classList.toggle("full", bdSpaceRoom(key) < 1); }
  bdPlaceTools();
}
function bdPlaceTools() {
  const canvas = $(".bd-canvas"), q = $(".bd-qtools"), s = $(".bd-stools");
  if (!canvas || !q) return;
  const c = canvas.getBoundingClientRect();
  if (!q.hidden) {
    const first = $(`.bd-block[data-item="${q.dataset.id}"][data-first]`);
    if (first) {
      const r = first.getBoundingClientRect();
      Object.assign(q.style, { left: `${r.right - c.left - q.offsetWidth + 6}px`, top: `${r.top - c.top - q.offsetHeight - 3}px` });
    }
  }
  if (!s.hidden) {
    const sp = bdSpaceEl(s.dataset.key);
    if (sp) { const r = sp.getBoundingClientRect(); Object.assign(s.style, { left: `${r.left - c.left}px`, top: `${r.top - c.top}px`, width: `${r.width}px`, height: `${r.height}px` }); }
  }
}
function bdSetSpace(key, pt) {
  const [id, part] = key.split("|"), exam = bdPart(id, part)?.space ?? 0;
  pt = Math.max(0, Math.min(BD_MAXSPACE, pt));
  if (Math.abs(pt - exam) < 0.5) BD.space.delete(key); else BD.space.set(key, pt);
  bdRedraw();
}

// resizing a space by its handle, as far as its page allows: the content under it on the page moves as it goes; the
// pages re-flow on release
let bdSpaceDrag = null;
document.addEventListener("pointerdown", ev => {
  const h = ev.target.closest?.(".bd-shandle");
  if (!h) return;
  ev.preventDefault();
  const el = bdSpaceEl(h.dataset.key);
  if (!el) return;
  const top = parseFloat(el.style.top), h0 = parseFloat(el.style.height);
  bdSpaceDrag = { key: h.dataset.key, el, y: ev.clientY, h0, pt: h0, max: h0 + bdSpaceRoom(h.dataset.key),
                  after: $$(".bd-block, .bd-brkmark", el.parentElement).filter(b => b !== el && parseFloat(b.style.top) > top) };
  h.setPointerCapture(ev.pointerId);
  document.body.classList.add("bd-resizing");
});
document.addEventListener("pointermove", ev => {
  const d = bdSpaceDrag;
  if (!d) return;
  d.pt = Math.max(0, Math.min(d.max, Math.round((d.h0 + (ev.clientY - d.y) / BD.z) / (BD_LINE / 2)) * (BD_LINE / 2)));
  const dy = d.pt - d.h0;
  d.el.style.height = `${d.pt}px`;
  for (const b of d.after) b.style.transform = dy ? `translateY(${dy}px)` : "";
  const s = $(".bd-stools"), label = $(".bd-slabel", s);
  if (label) label.textContent = bdLines(d.pt);
  s.classList.toggle("full", d.pt >= d.max - 0.5);
  bdPlaceTools();
});
const bdSpaceDone = commit => {
  const d = bdSpaceDrag;
  if (!d) return;
  bdSpaceDrag = null;
  document.body.classList.remove("bd-resizing");
  if (commit && d.pt !== d.h0) bdSetSpace(d.key, d.pt);
  else { d.el.style.height = `${d.h0}px`; for (const b of d.after) b.style.transform = ""; bdPlaceTools(); }
};
document.addEventListener("pointerup", () => bdSpaceDone(true));
document.addEventListener("pointercancel", () => bdSpaceDone(false));
document.addEventListener("dblclick", ev => {
  const h = ev.target.closest?.(".bd-shandle");
  if (h && BD.space.has(h.dataset.key)) { BD.space.delete(h.dataset.key); bdRedraw(); }
});

// the pointer over the pages (a mouse): the question and the space under it, with a moment's grace on leaving so the
// pointer can reach their tools
document.addEventListener("pointermove", ev => {
  if (state.page !== "build" || ev.pointerType !== "mouse" || bdDrag?.on || bdSpaceDrag) return;
  const near = el => { if (!el || el.hidden) return false; const r = el.getBoundingClientRect(); return ev.clientX > r.left - 10 && ev.clientX < r.right + 10 && ev.clientY > r.top - 10 && ev.clientY < r.bottom + 10; };
  if (near($(".bd-qtools"))) { clearTimeout(BD.hovTimer); BD.hovTimer = 0; return; }    // (on its tools, or on the way to them)
  if (ev.target.closest?.(".bd-shandle, .bd-spill, .bd-sfull") || near($(".bd-stools:not([hidden]) .bd-spill"))) { clearTimeout(BD.spTimer); BD.spTimer = 0; clearTimeout(BD.hovTimer); BD.hovTimer = 0; return; }
  const id = bdQuestionAt(ev), sp = ev.target.closest?.(".bd-space"), key = sp ? `${sp.dataset.item}|${sp.dataset.part}` : null;
  if (id) { clearTimeout(BD.hovTimer); BD.hovTimer = 0; if (id !== BD.hov) { BD.hov = id; bdTools(); } }
  else if (BD.hov && !BD.hovTimer) BD.hovTimer = setTimeout(() => { BD.hovTimer = 0; BD.hov = null; bdTools(); }, 400);
  if (key) { clearTimeout(BD.spTimer); BD.spTimer = 0; if (key !== BD.sp) { BD.sp = key; bdTools(); } }
  else if (BD.sp && !BD.spTimer) BD.spTimer = setTimeout(() => { BD.spTimer = 0; BD.sp = null; bdTools(); }, 400);
});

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
  const tools = `${btn("Contents", "list", { kind: "bd-sidebtn", attrs: 'data-act="bd-side"' })}${btn("Layout", "sliders", { kind: "bd-laybtn", attrs: `data-act="bd-lay" aria-pressed="${BD.layOpen}"` })}
    ${books.length > 1 ? tabs([["1", "Paper 1"], ["2", "Paper 2"]], BD.book, "bd-jump", "choice bd-jump") : ""}
    ${tabs([["column", "One page", "page1", "One page across"], ["spread", "Two pages", "page2", "Two pages across, as the booklet opens"]], BD.view, "bd-view", "choice icons-only")}
    <div class="zoom">${iconbtn("zoomout", "Zoom out", 'data-act="bd-zoom" data-d="-1"')}<button class="zoomval bd-zoomval" data-act="bd-zoom" data-d="0" title="Fit the pages to the space">100%</button>${iconbtn("zoomin", "Zoom in", 'data-act="bd-zoom" data-d="1"')}</div>
    ${btn("Marking scheme", "book", { attrs: 'data-act="bd-scheme"' })}`;
  const empty = `<div class="empty"><span class="empty-icon">${icon("build")}</span><h2>No questions yet</h2><p>Questions you add in Browse appear here as pages.</p>${btn("Browse questions", "browse", { kind: "primary", attrs: 'data-go="browse"' })}</div>`;
  main.innerHTML = `<div class="bd${BD.layOpen ? " lay-open" : ""}${BD.sideOpen ? " side-open" : ""}">${pagehead("", summary, actions, { titleHtml: title })}
    <div class="bd-body">
      <aside class="bd-side bd-left" aria-label="Contents">${panel(`Contents <span class="count">${all.length || ""}</span>`, bdContents(),
        { actions: `${all.length ? iconbtn("more", "Contents options", 'data-act="bd-cmenu" aria-haspopup="true"') : ""}${x("bd-x-side")}`, cls: "bd-panel bd-contents" })}
        ${all.length ? panel("Marks breakdown", bdBalance(), { cls: "bd-panel" }) : ""}</aside>
      <section class="bd-canvas" aria-label="The paper's pages">
        <div class="bd-scroll">${all.length ? books.map(b => `<section class="bd-book" id="bd-book-${b.n}" data-n="${b.n}">${books.length > 1 ? `<h2 class="bd-booklabel">Paper ${b.n}<span> · ${plural(b.pages.length, "page")}</span></h2>` : ""}<div class="bd-sheets" data-view="${BD.view}"></div></section>`).join("") : empty}</div>
        <div class="bd-qtools" role="toolbar" aria-label="The question's tools" hidden></div><div class="bd-stools" hidden></div>
        <div class="bd-float" role="toolbar" aria-label="View">${tools}</div></section>
      <aside class="bd-side bd-right" aria-label="Layout">${panel("Layout", bdLayout(), { actions: x("bd-x-lay"), cls: "bd-panel bd-layout" })}</aside>
    </div><div class="bd-scrim" data-act="bd-close"></div></div>`;
  books.forEach((b, i) => {
    const box = $$(".bd-sheets", main)[i];
    b.pages.forEach((pg, k) => box.appendChild(bdPage(pg, k, k === b.pages.length - 1, BD.view === "spread")));
  });
  [$(".bd-left", main).scrollTop, $(".bd-right", main).scrollTop] = keep;
  bdObs.disconnect();
  const scroll = $(".bd-scroll", main);
  bdObs.observe(scroll);
  scroll.addEventListener("scroll", bdPlaceTools, { passive: true });
  bdFit();
  bdTools();
  bdSpy();
}

// ---------- changes to the paper ----------
function bdRedraw() { const y = scrollY; render(); window.scrollTo(0, y); }
function bdSetSection(ids) {                               // a section's new order (multiple choice stays in Section 1)
  const { mcq, written } = paperItems();
  state.basket = BY_ID[ids[0]].type === "mcq" ? [...ids, ...written] : [...mcq, ...ids];
}
function bdMove(id, d) {                                   // (Alt with the arrows on a row)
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
  if (BD.hov === id) BD.hov = null;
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
function bdRowIntoView(id) {                               // (the contents list scrolled, not the page)
  const side = $(".bd-left"), row = $(`.bd-crow[data-id="${id}"]`);
  if (!row || !side.offsetParent || side.scrollHeight <= side.clientHeight) return;
  const r = row.getBoundingClientRect(), s = side.getBoundingClientRect();
  if (r.top < s.top + 40) side.scrollTop -= s.top + 40 - r.top;
  else if (r.bottom > s.bottom - 40) side.scrollTop += r.bottom - (s.bottom - 40);
}
function bdPick(id, scroll = true) {
  BD.sel = id;
  bdTools();
  if (scroll) {
    if ($("#app").clientWidth < 1024) { BD.sideOpen = false; bdClass(); }   // (the contents panel over the pages closes)
    $(`.bd-block[data-item="${id}"][data-first]`)?.scrollIntoView({ behavior: bdSmooth(), block: "start" });
  } else bdRowIntoView(id);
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
  const row = ev.target.closest?.(".bd-crow");
  if (!row || ev.button > 0 || ev.target.closest("button, a, input")) return;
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
document.addEventListener("touchmove", ev => { if (bdDrag?.on || bdSpaceDrag) ev.preventDefault(); }, { passive: false });   // (no scrolling while a row or a handle is held)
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
  const page = ev.target.closest(".bd-page");
  if (page) {                                              // a question on the pages picked (a space's tools shown on touch)
    const id = bdQuestionAt(ev), sp = ev.target.closest(".bd-space");
    BD.sp = sp ? `${sp.dataset.item}|${sp.dataset.part}` : null;
    if (id) bdPick(id, false); else { BD.sel = null; bdTools(); }
    return;
  }
  const t = ev.target.closest("[data-act], [data-go]");
  if (t?.closest(".pop")) closePop();                      // (a menu's item done, or a window opened from it)
  if (!t?.dataset.act?.startsWith("bd-") || t.disabled) return;
  const d = t.dataset;
  switch (d.act) {
    case "bd-side": BD.sideOpen = !BD.sideOpen; return bdClass();
    case "bd-lay": BD.layOpen = !BD.layOpen; $(".bd-laybtn")?.setAttribute("aria-pressed", String(BD.layOpen)); return bdClass();
    case "bd-close": BD.sideOpen = BD.layOpen = false; $(".bd-laybtn")?.setAttribute("aria-pressed", "false"); return bdClass();
    case "bd-set": {
      const v = d.v === "true" ? true : d.v === "false" ? false : d.v;
      if (v === BD.L[d.k]) return d.k === "space" && v && BD.space.size ? bdApply({}, true) : undefined;   // (the exam's again: the spaces reset, after asking)
      return bdApply({ [d.k]: v });
    }
    case "bd-start": return bdApply(BD_STARTS.find(x => x[0] === d.v)[3]);
    case "bd-ltab": BD.ltab = d.v; return bdRedraw();
    case "bd-time": BD.L.time = +d.d ? Math.max(5, bdTime() + +d.d) : null; return bdRedraw();
    case "bd-spaceall": { const before = new Map(BD.space); BD.space.clear(); bdRedraw(); return toast("Answer space back to the exam's", () => { BD.space = before; bdRedraw(); }); }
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
    case "bd-qmenu": BD.sel = d.id; bdTools(); return openPop(t, `<div class="pop-list">${bdActs(d.id).map(([act, l, ic, ok, danger]) => bdItem(bdActAttrs(d.id, act), l, ic, { ok, danger })).join("")}</div>`);
    case "bd-arrange": return bdArrange(d.v);
    case "bd-clear": return dialog("Remove every question?", `<p>The paper keeps its title and layout.</p>`, [["Cancel", "", null], ["Remove them all", "danger", () => {
        const before = [...state.basket];
        state.basket = []; BD.sel = BD.hov = null; setActiveNav(); bdRedraw();
        toast("Removed every question", () => { state.basket = before; setActiveNav(); bdRedraw(); });
      }]]);
    case "bd-break": if (BD.breaks.has(d.id)) BD.breaks.delete(d.id); else BD.breaks.add(d.id); return bdRedraw();
    case "bd-parts": return toast("Choosing parts comes in a later step");
    case "bd-remove": return bdRemove(d.id);
    case "bd-sp": { const el = bdSpaceEl(d.key), h = el ? parseFloat(el.style.height) : 0;
      return bdSetSpace(d.key, +d.d > 0 ? h + Math.min(BD_LINE, bdSpaceRoom(d.key)) : h - BD_LINE); }
    case "bd-spreset": BD.space.delete(d.key); return bdRedraw();
    case "bd-pbreak": if (BD.pbreaks.has(d.key)) BD.pbreaks.delete(d.key); else BD.pbreaks.add(d.key); return bdRedraw();
  }
});
document.addEventListener("change", ev => {
  const k = ev.target.dataset?.bdSet;
  if (k) return bdApply({ [k]: ev.target.checked });
  if (ev.target.matches?.("[data-bd-start]") && ev.target.value !== "custom") bdApply(BD_STARTS.find(x => x[0] === ev.target.value)[3]);
});
document.addEventListener("input", ev => {                 // (the title and subtitle change the covers as they are typed)
  if (ev.target.id === "bd-title") { BD.title = ev.target.value; for (const el of $$(".bd-cv-title")) el.textContent = BD.title; }
  if (ev.target.dataset?.bdText === "subtitle") { BD.L.subtitle = ev.target.value; for (const el of $$(".bd-cv-sub")) el.textContent = BD.L.subtitle; }
});
document.addEventListener("toggle", ev => {                // (the settings' groups stay as they were left)
  const el = ev.target;
  if (el.classList?.contains("bd-moregrp")) BD.moreOpen = el.open;
  if (el.classList?.contains("bd-acc")) { if (el.open) BD.open.add(el.dataset.g); else BD.open.delete(el.dataset.g); }
}, true);
document.addEventListener("keydown", ev => {
  if (state.page !== "build") return;
  const row = ev.target.closest?.(".bd-crow");
  if (row && ev.target === row) {                          // a row: Enter picks it, Alt with the arrows moves it
    if (ev.key === "Enter" || ev.key === " ") { ev.preventDefault(); return bdPick(row.dataset.id); }
    if (ev.altKey && (ev.key === "ArrowUp" || ev.key === "ArrowDown")) { ev.preventDefault(); return bdMove(row.dataset.id, ev.key === "ArrowUp" ? -1 : 1); }
  }
  if (ev.key !== "Escape" || $(".pop-layer") || $("#layer").innerHTML) return;
  if (BD.sideOpen || BD.layOpen) { BD.sideOpen = BD.layOpen = false; return bdClass(); }
  if (BD.sel || BD.sp) { BD.sel = BD.sp = null; bdTools(); }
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
  if (cur && !bdDrag?.on) bdRowIntoView(cur);
}
addEventListener("scroll", () => { if (!bdSpying && state.page === "build") { bdSpying = true; requestAnimationFrame(bdSpy); } }, { passive: true });
