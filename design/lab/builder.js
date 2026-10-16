// The paper builder (round 5), designed a step at a time. Decided: the frame (step 1): Contents at the left; the
// layout settings in a column at the right with the paper's summary and Export (below 1280 px a panel opened from the
// tools); no heading at the top (the title and subtitle are the cover's: cover.js); the view tools floating
// at the foot of the pages (the booklet jump, one or two pages across, zoom, the marking scheme). The contents (step
// 2): two lines a question (number, where it is from, marks; its topic), dragged anywhere to reorder its section, a
// ⋯ menu over the marks, Add questions on its title, a preview of the question beside a row pointed at, the marks
// breakdown under the list (a bar and a list). Working on the pages (step 3): pointing at a question outlines it
// (dashed) and shows a bar of its tools above it (icons with words); the space under a part has a handle on its
// bottom edge (snapping to half lines) and − and + buttons, in lines, as far as its page allows; answer space and
// page breaks set by hand shown dashed on screen. The layout settings (step 4): one list. Adding questions and
// choosing parts (step 5, round 5f): Add questions goes to Browse, with a bar at its top back to the paper; an added
// question goes at the end of its section; a question's parts are chosen in a window (a list); the result of a part
// left out is stated before the part using it, marked on screen. The marking scheme (step 6): Marking scheme in the
// floating tools shows the marking instructions in place of the pages, as pages of their own as they will print (a
// header over every question, Section 1's answers in one table, a long scheme split between rows). Export (step 7):
// Export PDF opens a window to tick each booklet and the marking instructions, a PDF each or one PDF, or Print.
// Keeping the paper (step 8): saved when you choose; Share and Start a new paper under Export, Practise and Save a
// copy in ⋯; the paper's name opens the recent papers. Round 8: the booklets follow their course's layout (formats.js,
// measured from the SQA's 2025 booklets) and the covers are cover.js, changed in a window with both of them.

const BD = {
  title: "Class test: waves and electricity",
  zoom: null,                          // of the printed size; null: the pages as wide as fits (never past the printed size)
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
  keep: new Map(),                     // id → the leaf parts kept (none: the whole question)
  given: new Map(),                    // "id|part" → the stated result of a part left out, as edited
  choosing: null,                      // the question whose parts are being chosen (in the window)
  scheme: false,                       // the marking instructions showing in place of the pages
  books: [],                           // each booklet's page count, as last drawn (for Export)
  exp: null, expFiles: null,           // the export window: what is ticked, and as one PDF or a PDF each
  lastSig: null, savedSig: null, savedAt: 0, fresh: false,   // the paper as last drawn and as last saved, when; a new paper
  current: null, loadedAt: null,       // the saved paper being built (none: a new one), and when it was saved
  noClick: false,                      // (the click that ends a drag)
  L: { time: null, booklets: true, space: true, numbering: "sections", cover: true, data: true, rels: true, extra: 1, pad: true, relabel: true, source: false },
};
const BD_ZOOMS = [0.5, 0.67, 0.75, 0.85, 1, 1.25, 1.5];
const bdMaxSpace = () => { const g = bdFormat().page.answers; return g.bottom - g.top - 40; };   // (the tallest a part's answer space can be, pt)
const BD_LINE = 21;                                        // a line of answer space, pt
const BD_SNAP = BD_LINE / 2;                              // a dragged space changes by half lines
const BD_GIVEN_X = 30, BD_GIVEN_W = 400;                   // a stated result: where it sits (from the question's number), how wide (pt)
const ROMAN = ["i", "ii", "iii", "iv", "v", "vi", "vii", "viii", "ix", "x"];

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

// ---------- a question's parts: those kept, their marks, their labels, the results stated for parts left out ----------
const bdLeaves = id => (BY_ID[id].parts || []).filter(p => p.marks != null);
const bdKeeps = (id, label) => { const k = BD.keep.get(id); return !k || k.some(l => l === label || l.startsWith(`${label}.`)); };   // (a parent: any part under it)
const bdMarks = id => { const k = BD.keep.get(id); return k ? bdLeaves(id).filter(p => k.includes(p.label)).reduce((s, p) => s + p.marks, 0) : BY_ID[id].marks; };
const bdMarksOf = ids => ids.reduce((s, id) => s + bdMarks(id), 0);
const bdMissing = (id, p) => (p.depends_on || []).filter(d => !bdKeeps(id, d));     // the parts it uses that are left out
function bdLabels(id) {                                    // relabelled in order, (a), (b)… at each level, when parts are left out
  if (!BD.keep.has(id) || !BD.L.relabel) return null;
  const map = {}, count = {}, seq = [n => String.fromCharCode(97 + n), n => ROMAN[n] || String(n + 1), n => String.fromCharCode(65 + n)];
  for (const p of (BY_ID[id].parts || []).filter(p => bdKeeps(id, p.label))) {
    const path = p.label.split("."), depth = path.length - 1, up = depth ? map[path.slice(0, -1).join(".")] : "";
    const n = count[`${up}|${depth}`] = (count[`${up}|${depth}`] ?? -1) + 1;
    map[p.label] = (up ? `${up}.` : "") + (seq[depth] || seq[2])(n);
  }
  return map;
}
const bdShown = (id, l) => label((bdLabels(id) || {})[l] || l);   // a part's label as the paper shows it
const runsHtml = runs => (runs || []).map(r => { let h = esc(r.s); if (r.sup) h = `<sup>${h}</sup>`; if (r.sub) h = `<sub>${h}</sub>`; if (r.b) h = `<b>${h}</b>`; if (r.i) h = `<i>${h}</i>`; return h; }).join("");
const bdGivenText = (id, p) => BD.given.get(`${id}|${p.label}`) ?? (p.given || []).map(r => r.sup ? `^${r.s}` : r.s).join("");
const bdGivenHtml = (id, p) => BD.given.has(`${id}|${p.label}`) ? esc(BD.given.get(`${id}|${p.label}`)).replace(/\^(\S+)/g, "<sup>$1</sup>") : runsHtml(p.given);
let bdProbe = null;
function bdGivenHeight(h) {                                // (measured once laid out in the paper's face, for the pages)
  if (!bdProbe) { bdProbe = document.createElement("div"); bdProbe.className = "bd-given bd-probe"; bdProbe.style.width = `${BD_GIVEN_W}px`; document.body.appendChild(bdProbe); }
  bdProbe.innerHTML = h;
  return Math.ceil(bdProbe.offsetHeight) + 8;
}

// ---------- the pages ----------
// The paper as booklets of A4 pages, each made from its course's recipe (formats.js): with two separate papers the
// question paper (cover, sheets, Section 1, its end) and the question and answer booklet (cover, Section 1's
// instructions, the answer grid and its blank back, a page turning over to Section 2, Section 2, its end, additional
// space), or all of it in one booklet; each filled with blank pages to a whole number of folded sheets. A page is
// {kind: cover | sheet | mcqhow | grid | blank | turnfor | questions | extra, g: where its text sits}; a questions page
// holds blocks {el, y, h, item, first, part, given, head} (el null: a part's answer space) and brk, where a page break
// set by hand ends it.
function bdBooklets() {
  const { mcq, written } = paperItems(), L = BD.L, F = bdFormat();
  const books = [];
  let book = null, page = null, y = 0, G = null;
  const newBook = (def, n) => { G = F.page[def.answers ? "answers" : "questions"]; book = { n, def, pages: [] }; books.push(book); page = null; };
  const own = (kind, o = {}) => { book.pages.push({ kind, g: G, ...o }); page = null; };
  const newPage = isWritten => { page = { kind: "questions", g: G, blocks: [], written: isWritten }; book.pages.push(page); y = G.top; };
  const breakPage = isWritten => { page.brk = y; newPage(isWritten); };
  const put = (el, h, isWritten, head = null) => {
    if (!page || (y + h > G.bottom && y > G.top + 20)) newPage(isWritten);
    page.blocks.push({ el, y, h, head });
    y += h;
  };
  // A question in units: each part with its answer space (never parted from it), with what comes before the part
  // (the stem, a part's lead-in, the stated result of a part left out). A question that fits on a page is never
  // split: when it does not fit in what is left, it starts the next page; a longer one breaks between units. Parts
  // left out are not drawn.
  const place = (id, isWritten) => {
    const q = Q[id], labels = bdLabels(id), nums = bdNumbers();
    addMaths(q.maths);
    const pieces = orderedPieces(q).filter(([key]) => key === "stem" || bdKeeps(id, key));
    const left = Math.min(0, ...pieces.map(([, p]) => p.x0 || 0));
    const units = [];
    let cur = [];
    pieces.forEach(([key, piece], k) => {
      const meta = (BY_ID[id].parts || []).find(p => p.label === key);
      if (meta && bdMissing(id, meta).length) {
        const g = document.createElement("div");
        g.className = "bd-given";
        g.style.width = `${BD_GIVEN_W}px`;
        g.innerHTML = bdGivenHtml(id, meta);
        cur.push({ el: g, h: bdGivenHeight(g.innerHTML), item: id, part: key, given: true });
      }
      const el = renderPiece(fillSlots(q, piece, nums[id], { labels }), q.style, { fill: true });
      const x0 = Math.min(0, piece.x0 || 0);
      Object.assign(el.style, { width: `${Math.ceil(piece.w - x0)}px`, height: `${Math.ceil(piece.h)}px`, marginLeft: `${x0 - left}px` });
      if (k === 0 && L.source) el.dataset.src = shortLabel(BY_ID[id]);
      cur.push({ el, h: Math.ceil(piece.h) + 8, item: id, first: k === 0, part: key });
      if (meta?.marks == null) return;
      if (isWritten && L.space) cur.push({ el: null, h: Math.min(bdSpaceOf(id, key), bdMaxSpace()), item: id, part: key });
      units.push({ blocks: cur, brk: BD.pbreaks.has(`${id}|${key}`) });
      cur = [];
    });
    if (cur.length) { if (units.length) units[units.length - 1].blocks.push(...cur); else units.push({ blocks: cur, brk: false }); }
    const height = u => u.blocks.reduce((s, b) => s + b.h, 0), total = units.reduce((s, u) => s + height(u), 0);
    const placed = () => page.blocks.some(b => b.item);  // (a question on the page already, not only the section's heading)
    if (BD.breaks.has(id) && placed()) breakPage(isWritten);
    else if (placed() && y + total > G.bottom && total <= G.bottom - G.top) newPage(isWritten);
    units.forEach((u, i) => {
      if (placed() && y + height(u) > G.bottom) newPage(isWritten);
      for (const b of u.blocks) {
        const h = b.el ? b.h : Math.max(0, Math.min(b.h, G.bottom - y));   // (a part too tall for any page: its space cut to fit)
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
    put(html(`<div class="bd-section"><b>SECTION ${k} — ${isWritten ? bdMarksOf(ids) : ids.length} marks</b><b>Attempt ALL questions</b></div>`).firstChild, 48, isWritten, "section");
    ids.forEach(id => place(id, isWritten));
  };
  const grid = mcq.length && L.space;
  const steps = {
    cover: () => { if (L.cover) own("cover", { cover: book.def.key }); },
    sheets: () => {
      if (L.data) for (const src of PR_SHEETS.data[1]) own("sheet", { src, alt: "Data sheet" });
      if (L.rels) for (const src of PR_SHEETS.rels[1]) own("sheet", { src, alt: "Relationships sheet" });
    },
    mcqHow: () => { if (grid) own("mcqhow"); },
    grid: () => { if (grid) own("grid", { ids: mcq }); },
    gridBack: () => { if (grid) own("blank"); },
    startEven: () => { if (book.pages.length && (book.pages.length + 1) % 2) own("turnfor", { next: `SECTION ${mcq.length ? 2 : 1}` }); },   // (a section starts on a left-hand page)
    "section:mcq": () => section(mcq, 1, false),
    "section:written": () => section(written, mcq.length ? 2 : 1, true),
    extra: () => { for (let k = 0; k < L.extra; k++) own("extra"); },
    pad: () => { if (L.pad) while (book.pages.length % 4) own("blank"); },
  };
  const end = key => { if (page) put(html(`<div class="bd-endmark">${F.end[key]}</div>`).firstChild, 64, page.written, "end"); };
  (bdTwo() ? F.two : F.one).forEach((def, i) => {
    newBook(def, String(i + 1));
    for (const step of def.pages) {
      if (step === "startEven" && !written.length) continue;
      if (step.startsWith("end:")) end(step.slice(4));
      else steps[step]();
    }
  });
  return books;
}
// What a cover or Section 1's instructions say where things are: the page a booklet's sheet or the grid is on
function bdWhere(books) {
  const at = (kind, alt) => { for (const b of books) { const k = b.pages.findIndex(p => p.kind === kind && (!alt || p.alt === alt)); if (k >= 0) return { book: b, k }; } return null; };
  const ref = hit => hit ? `<i>page ${String(hit.k + 1).padStart(2, "0")}</i>` : "";
  const s1 = books.flatMap(b => b.pages.map((p, k) => ({ b, p, k }))).find(x => x.p.kind === "questions" && !x.p.written);
  return { data: ref(at("sheet", "Data sheet")), rels: ref(at("sheet", "Relationships sheet")), grid: ref(at("grid")), how: ref(at("mcqhow")),
           s1: s1 ? `<i>page ${String(s1.k + 1).padStart(2, "0")}</i>` : "", gridFaces: (at("grid")?.k ?? 0) % 2 === 0 };
}
function bdOwnPage(pg, k) {
  const nums = bdNumbers(), { mcq } = paperItems(), F = bdFormat(), two = bdTwo();
  switch (pg.kind) {
    case "cover": return cvCover(pg);
    case "sheet": return `<img class="bd-sheetimg" src="${pg.src}" alt="${pg.alt}" loading="lazy">`;
    case "mcqhow": return `<div class="bd-mcqhow">${F.mcqHow({ mcq: mcq.length, two, ...bdWhere(BD.pagesNow || []) })}</div>`;
    case "grid": return `<div class="bd-grid"><h3>SECTION 1 — Answer grid</h3><div class="bd-gridh">${"ABCDE".split("").map(l => `<b>${l}</b>`).join("")}</div>
      <div class="bd-grows">${pg.ids.map((id, i) => `<div class="bd-grow${i % 2 ? "" : " alt"}"><span>${nums[id]}</span>${"ABCDE".split("").map(() => `<i class="bd-o"></i>`).join("")}</div>`).join("")}</div></div>`;
    case "blank": return `<div class="bd-blank"><b>[BLANK PAGE]</b><b>DO NOT WRITE ON THIS PAGE</b></div>`;
    case "turnfor": return `<div class="bd-blank"><b>[Turn over for ${pg.next}</b><b>DO NOT WRITE ON THIS PAGE</b></div>`;
    case "extra": return `<div class="bd-extra">ADDITIONAL SPACE FOR ANSWERS AND ROUGH WORK</div>`;
  }
  return "";
}

// A page as printed: its blocks (or its own content), the number at its foot, [Turn over on a right-hand page that
// goes on; in an answer booklet the corner marks, the grey edge on the outer side and, where answers are written, the
// MARKS column with its margin
function bdPage(pg, k, last, book) {
  const a4 = document.createElement("div"), g = pg.g, answers = book?.def.answers, n = k + 1;
  a4.className = `bd-page${answers ? " bd-ab" : ""}`;
  a4.dataset.kind = pg.kind;
  Object.assign(a4.dataset, { x: g.x, right: g.right, bottom: g.bottom });
  let foot = g.bottom;                                     // (where the page's content ends, for its [Turn over)
  if (pg.kind === "questions") {
    for (const b of pg.blocks) {
      const wrap = document.createElement("div"), wide = b.head === "section" || b.head === "end";
      wrap.className = `bd-block${b.el ? "" : " bd-space"}${!b.el && !b.h ? " bd-zero" : ""}${b.given ? " bd-givenblock" : ""}`;
      if (b.item) wrap.dataset.item = b.item;
      if (b.part) wrap.dataset.part = b.part;
      if (b.first) wrap.dataset.first = "";
      Object.assign(wrap.style, { left: `${wide ? 0 : g.x}px`, top: `${b.y}px`, width: `${wide ? PAGE.w : (answers ? 532 : 540) - g.x}px`, height: `${b.h}px` });
      if (b.el) wrap.appendChild(b.el);
      a4.appendChild(wrap);
    }
    if (pg.brk != null) a4.appendChild(html(`<div class="bd-brkmark" style="top:${pg.brk + 6}px"><span>Page break</span></div>`));
    const lastB = pg.blocks[pg.blocks.length - 1];
    foot = lastB ? lastB.y + lastB.h : g.top;
  } else a4.innerHTML = bdOwnPage(pg, k);
  if (answers) {
    a4.insertAdjacentHTML("beforeend", `<i class="bd-crop tl"></i><i class="bd-crop tr"></i><i class="bd-crop bl"></i><i class="bd-crop br"></i>`);
    if (pg.kind !== "cover") a4.insertAdjacentHTML("beforeend", `<i class="bd-edge ${n % 2 ? "left" : "right"}"></i>`);
    if ((pg.kind === "questions" && pg.written) || pg.kind === "extra") a4.insertAdjacentHTML("beforeend", `<div class="bd-margin"><b>MARKS</b><span>DO NOT WRITE IN THIS MARGIN</span></div>`);
  }
  if (pg.kind === "cover") {                                // (a cover opens the cover editor: on hover it lights up with a pencil)
    Object.assign(a4, { tabIndex: 0, title: "Edit the covers" });
    a4.setAttribute("role", "button");
    a4.insertAdjacentHTML("beforeend", `<span class="bd-coveredit" aria-hidden="true">${icon("edit")}</span>`);
  }
  if (pg.kind !== "cover" && pg.kind !== "sheet") a4.appendChild(html(`<div class="bd-pnum">page ${String(n).padStart(2, "0")}</div>`));
  if (last && pg.kind !== "cover") a4.appendChild(html(`<div class="bd-notice">${esc(bdFormat().notice)}</div>`));   // (the booklet's end says it too)
  const ends = pg.kind === "questions" && pg.blocks.some(b => b.head === "end");
  if (!last && n % 2 && !ends && (pg.kind === "questions" || pg.kind === "grid")) {
    const room = g.bottom - foot, next = pg.kind === "questions" && room > 260;
    const top = pg.kind === "grid" ? 790 : Math.min(g.bottom + 4, foot + 16);
    a4.appendChild(html(`<div class="bd-turn" style="top:${top}px;right:${PAGE.w - g.right}px">[Turn over${next ? " for next question" : ""}</div>`));
  }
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
      const x = +page.dataset.x, right = page.classList.contains("bd-ab") ? 532 : 548;
      page.appendChild(html(`<div class="${cls}" style="top:${y0}px;height:${Math.max(24, y1 - y0)}px;left:${x - 10}px;width:${right - x + 10}px"></div>`));
    }
  };
  if (BD.sel) outline(BD.sel, "bd-pick");
  if (BD.hov && BD.hov !== BD.sel) outline(BD.hov, "bd-hov");
}

// the pages as wide as fits (never past the printed size) or at the zoom chosen, without drawing them again
function bdFit() {
  const scroll = $(".bd-scroll");
  if (!scroll) return;
  const natural = BD.view === "spread" ? 2 * PAGE.w + 18 : PAGE.w, cs = getComputedStyle(scroll);
  const room = scroll.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight);   // (less what is kept free beside the pages)
  BD.z = BD.zoom == null ? Math.max(0.2, Math.min(PRINT, (room - 8) / natural)) : BD.zoom * PRINT;
  for (const s of $$(".bd-sheets")) s.style.zoom = BD.z;
  for (const v of $$(".bd-zoomval")) v.textContent = `${Math.round(BD.z / PRINT * 100)}%`;
  bdPlaceTools();
}
const bdObs = new ResizeObserver(() => bdFit());

// ---------- a question's actions (its ⋯ in the contents, its tools on the page) ----------
// [act, label, icon, allowed, danger, a short word]; Open goes to the question's page (its back link returns)
function bdActs(id) {
  return [["bd-parts", "Choose parts", "select", BY_ID[id].type === "written" && bdLeaves(id).length > 1, false, "Parts"],
          ["bd-break", BD.breaks.has(id) ? "Remove the page break" : "Start on a new page", "pagebreak", true, false, "New page"],
          ["open", "Open the question", "eye", true, false, "Open"], ["edit", "Edit a copy", "edit", true, false, "Edit"],
          ["bd-remove", "Remove from the paper", "trash", true, true, "Remove"]];
}
const bdActAttrs = (id, act) => act === "open" ? `data-go="question" data-arg="${id}"` : `data-act="${act}" data-id="${id}"`;

// ---------- choosing parts, in a window: a list of the parts ----------
function bdNeedHtml(id, p) {                               // a kept part using one left out: its result, stated before it
  const missing = bdMissing(id, p);
  return missing.length ? `<div class="bd-pneed">Uses ${missing.map(label).join(" and ")}, left out. Stated before it:
    <textarea data-bd-given="${id}|${p.label}" rows="2">${esc(bdGivenText(id, p))}</textarea>
    <button class="bd-link" data-act="bd-pkeep" data-id="${id}" data-v="${missing.join(",")}">Keep ${missing.map(label).join(" and ")}</button></div>` : "";
}
function bdPartsList(id) {
  const kept = BD.keep.get(id);
  return bdLeaves(id).map(p => {
    const on = !kept || kept.includes(p.label);
    const moved = on && kept && BD.L.relabel && bdShown(id, p.label) !== label(p.label) ? `<span class="bd-pnew">→ ${bdShown(id, p.label)}</span>` : "";
    return `<label class="check bd-prow"><input type="checkbox" data-bd-part="${id}|${p.label}" ${on ? "checked" : ""}><span class="box">${icon("check")}</span>
        <span class="check-label"><b>${label(p.label)}</b>${moved}<span class="dim"> ${esc(shortTopic(p.topic || BY_ID[id].topics[0]))}</span></span><span class="count">${p.marks}</span></label>${on ? bdNeedHtml(id, p) : ""}`;
  }).join("");
}
const bdPartsTotal = id => `${bdMarks(id)} of ${BY_ID[id].marks} marks`;
function bdPartsWindow() {                                 // (redrawn as parts are ticked; the pages update behind it)
  const id = BD.choosing, layer = $("#layer");
  if (!id || !state.basket.includes(id)) { if ($(".bd-pwin")) layer.innerHTML = ""; return; }
  const y = $(".bd-plist")?.scrollTop || 0, typing = document.activeElement?.dataset?.bdGiven, caret = document.activeElement?.selectionStart;
  layer.innerHTML = `<div class="scrim-layer" data-act="bd-pdone" data-scrim="1"><div class="dialog bd-pwin" role="dialog" aria-modal="true" aria-labelledby="bd-pwin-t">
    <h2 class="dialog-title" id="bd-pwin-t">Q${bdNumbers()[id]}, ${esc(shortLabel(BY_ID[id]))}: its parts</h2>
    <div class="bd-plist">${bdPartsList(id)}</div>
    <div class="dialog-actions"><span class="bd-ptotal">${bdPartsTotal(id)}</span>${btn("All parts", "", { attrs: `data-act="bd-pall" data-id="${id}" ${BD.keep.has(id) ? "" : "disabled"}` })}${btn("Done", "", { kind: "primary", attrs: 'data-act="bd-pdone"' })}</div></div></div>`;
  $(".bd-plist").scrollTop = y;
  if (typing) { const box = $(`.bd-pwin [data-bd-given="${typing}"]`); box?.focus(); box?.setSelectionRange(caret, caret); }
}
function bdSetPart(id, part, on) {
  const all = bdLeaves(id).map(p => p.label), kept = new Set(BD.keep.get(id) || all);
  if (on) kept.add(part); else kept.delete(part);
  if (!kept.size) { toast("A question keeps at least one part"); return bdRedraw(); }
  if (kept.size === all.length) BD.keep.delete(id); else BD.keep.set(id, all.filter(l => kept.has(l)));
  bdRedraw();
}

// ---------- the marking scheme: a question's rows as kept, numbered and labelled as in the paper ----------
function bdScheme(id, { header = true, rows = null, num = true } = {}) {
  const q = Q[id];
  addMaths(q.maths);
  return renderScheme(withScheme(q), { fill: true, num: num ? `${bdNumbers()[id]}.` : "", header, labels: bdLabels(id),
                           keep: k => (k === "q" || bdKeeps(id, k)) && (!rows || rows.includes(k)) });
}
function bdSchemeRows(id) {                                // its rows in order, each with its height (to split it between pages)
  const q = Q[id], order = ["q", ...(q.parts || []).map(p => p.label)], rank = k => { const i = order.indexOf(k); return i < 0 ? order.length : i; };
  return Object.keys(q.ms || {}).filter(k => { const r = q.ms[k].row; return r && (r.body.objects.length || r.marks) && (k === "q" || bdKeeps(id, k)); })
    .sort((a, b) => rank(a) - rank(b) || (a < b ? -1 : 1))
    .map(k => ({ k, h: parseFloat(bdScheme(id, { header: false, rows: [k] })?.style.height || 0) }));
}
const BD_MCH = 22.2, BD_MCR = 23.1;                         // Section 1's answers table: its header and its rows, pt (the SQA's)
const bdMcTableH = ids => BD_MCH + ids.length * BD_MCR;
function bdMcTable(ids) {                                  // Section 1's answers in one table, as the marking instructions give them
  const el = document.createElement("div");
  el.className = "bd-mstable";
  el.innerHTML = `<table><tr><th>Question</th><th>Answer</th><th>Mark</th></tr>${ids.map(id => `<tr><td>${bdNumbers()[id]}.</td><td>${esc(BY_ID[id].answer || "–")}</td><td>1</td></tr>`).join("")}</table>`;
  return el;
}
// The marking instructions as the SQA prints them (measured from the 2025 National 5 instructions): a cover; "Marking
// instructions for each question" and Section 1's answers in one table; then Section 2, each question starting a page
// under the table's header (repeated over a question carried to the next page), split between pages only between rows
const BD_MSX = { head: 42.6, mcq: 43.9, scheme: 40.2 }, BD_MSTOP = 42.6, BD_MSBOTTOM = PAGE.h - 60;   // where they sit, pt
function bdSchemePages() {
  const { mcq, written } = paperItems(), F = bdFormat(), pages = [{ cover: true, items: [] }];
  let page = null, y = 0;
  const newPage = () => { page = { items: [] }; pages.push(page); y = BD_MSTOP; };
  const put = (el, h, x, item = null, first = false, gap = 10) => {
    if (!page || (y + h > BD_MSBOTTOM && y > BD_MSTOP)) newPage();
    page.items.push({ el, x, y, h, item, first });
    y += h + gap;
  };
  const heading = (text, gap) => put(html(`<div class="bd-mshead">${text}</div>`).firstChild, 14, BD_MSX.head, null, false, gap);
  newPage();
  heading("Marking instructions for each question", 14);
  if (mcq.length) { heading("Section 1", 13); put(bdMcTable(mcq), bdMcTableH(mcq), BD_MSX.mcq); }
  written.forEach((id, q) => {
    if (q > 0 || mcq.length) newPage();
    if (q === 0) heading(`Section ${mcq.length ? 2 : 1}`, 12);
    const rows = bdSchemeRows(id);
    let i = 0;
    while (i < rows.length) {
      let n = 0, h = 34;                                    // (the header over the rows on this page)
      while (i + n < rows.length && (n === 0 || y + h + rows[i + n].h <= BD_MSBOTTOM)) { h += rows[i + n].h; n++; }
      if (y + h > BD_MSBOTTOM && y > BD_MSTOP) { newPage(); continue; }    // (not even its first row fits: the next page)
      const el = bdScheme(id, { rows: rows.slice(i, i + n).map(r => r.k), num: i === 0 });
      if (el) put(el, parseFloat(el.style.height), BD_MSX.scheme, id, i === 0);
      i += n;
    }
  });
  const last = pages.length - 1;
  return pages.map((pg, k) => {
    const a4 = document.createElement("div");
    a4.className = "bd-page bd-mspage";
    if (pg.cover) {
      const lines = F.msCover({ title: BD.title, levelName: F.levelName, subject: F.subject });
      a4.innerHTML = `<div class="bd-mscover"><div class="cv-badge">${F.level}</div><div class="bd-msmast">${esc(CV.words.mast)}</div>
        <div class="bd-mslines">${lines.map(l => `<b>${esc(l)}</b>`).join("")}</div><p class="bd-msnote">${esc(F.msNote)}</p></div>`;
    }
    for (const it of pg.items) {
      const wrap = document.createElement("div");
      wrap.className = "bd-msblock";
      if (it.item) wrap.dataset.item = it.item;
      if (it.first) wrap.dataset.first = "";
      Object.assign(wrap.style, { left: `${it.x}px`, top: `${it.y}px` });
      wrap.appendChild(it.el);
      a4.appendChild(wrap);
    }
    if (!pg.cover) a4.appendChild(html(`<div class="bd-pnum">page ${String(k + 1).padStart(2, "0")}</div>`));
    if (pg.cover || k === last) a4.appendChild(html(`<div class="bd-notice">${esc(F.notice)}</div>`));
    return a4;
  });
}
// ---------- the contents ----------
function bdRow(id, num) {
  const e = BY_ID[id], kept = BD.keep.get(id);
  const flag = BD.breaks.has(id) ? `<span class="bd-cflag" title="Starts on a new page">${icon("pagebreak")}</span>` : "";
  return `<div class="bd-crow" role="listitem" tabindex="0" data-id="${id}" data-picked="${BD.sel === id}" data-inview="${BD.inview === id}" aria-label="Question ${num}, ${esc(shortLabel(e))}, ${plural(bdMarks(id), "mark")}">
    <div class="bd-cline"><span class="bd-cnum">${num}</span><span class="bd-ctext"><b>${esc(shortLabel(e))}${kept ? `<small> · ${kept.length} of ${bdLeaves(id).length} parts</small>` : ""}</b><span data-unit="${e.unit}"><i class="dot"></i>${esc(shortTopic(e.topics[0]))}</span></span>${flag}
      <span class="bd-cend"><span class="bd-cmarks">${bdMarks(id)}</span>${iconbtn("more", "Question options", `data-act="bd-qmenu" data-id="${id}" aria-haspopup="true"`, "bd-cmore")}</span></div></div>`;
}
function bdContents() {
  const { mcq, written, all } = paperItems(), nums = bdNumbers(), two = bdTwo();
  if (!all.length) return `<p class="hint">No questions yet.</p>`;
  const group = (title, ids, marks, type) => ids.length ? `<div class="bd-cgroup"><h3 class="fgroup-title split">${title}<span>${plural(marks, "mark")}</span></h3>
    <div class="bd-clist" role="list" data-type="${type}">${ids.map(id => bdRow(id, nums[id])).join("")}</div></div>` : "";
  return group(two ? "Paper 1 · Section 1" : "Section 1", mcq, mcq.length, "mcq") + group(two ? "Paper 2 · Section 2" : mcq.length ? "Section 2" : "Section 1", written, bdMarksOf(written), "written");
}
// a row pointed at: the question drawn small beside the contents (at its own width)
const bdPreviews = new Map();
function bdRowPreview(row) {
  let box = $("#bd-rowpv");
  if (!row || bdDrag?.on || !Q[row.dataset.id] || $("#app").clientWidth < 1024) { box?.remove(); return; }
  if (!box) { box = document.createElement("div"); box.id = "bd-rowpv"; box.className = "bd-rowpv"; box.setAttribute("aria-hidden", "true"); $("#app").appendChild(box); }
  const id = row.dataset.id;
  if (box.dataset.id !== id) {
    box.dataset.id = id;
    box.innerHTML = "";
    let s = bdPreviews.get(id);
    if (!s) { s = sheet(drawQuestion(Q[id], { marks: false }), { pad: 14 }); s.firstChild.style.zoom = 0.6; bdPreviews.set(id, s); }
    box.appendChild(s);
  }
  const r = row.getBoundingClientRect(), side = row.closest(".bd-side").getBoundingClientRect();
  Object.assign(box.style, { left: `${side.right + 12}px`, top: `${Math.max(8, Math.min(r.top - 12, innerHeight - box.offsetHeight - 8))}px` });
}

// ---------- the marks breakdown: by unit and topic (each part's own), by kind, by the grade aimed at ----------
function bdTally() {
  const units = {}, kinds = {}, grades = { c: 0, a: 0 };
  let total = 0;
  for (const id of paperItems().all) {
    const e = BY_ID[id], leaves = bdLeaves(id).filter(p => bdKeeps(id, p.label));
    for (const p of leaves.length ? leaves : [{ marks: e.marks, topic: e.topics[0], kind: e.kind }]) {
      const t = p.topic || e.topics[0], u = t.split(".")[0], k = p.kind || e.kind;
      (units[u] ||= { marks: 0, topics: {} }).marks += p.marks;
      units[u].topics[t] = (units[u].topics[t] || 0) + p.marks;
      kinds[k] = (kinds[k] || 0) + p.marks;
      total += p.marks;
    }
    grades[gradeOf(e)] += bdMarks(id);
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

// ---------- adding questions: Browse, with a bar at its top back to the paper ----------
const bdAddingBar = () => state.adding ? `<div class="b-adding">${icon("build")}<span>Adding to <b>${esc(BD.title)}</b> · <span class="b-adding-n">${plural(paperItems().all.length, "question")}, ${bdMarksOf(paperItems().all)} marks</span></span>${btn("Back to the paper", "left", { sm: true, kind: "primary", attrs: 'data-go="build"' })}</div>` : "";
function bdAddingRefresh() { const n = $(".b-adding-n"); if (n) n.textContent = `${plural(paperItems().all.length, "question")}, ${bdMarksOf(paperItems().all)} marks`; }
addEventListener("hashchange", () => { if (!/^#(browse|question)\b/.test(location.hash)) state.adding = false; });

// ---------- the layout settings: one list, under the paper's summary, Export and ⋯ ----------
// Changing the answer space (or choosing the exam's again) with spaces changed by hand asks first, and keeping them
// changes nothing. The time allowed comes from the marks at the exam's pace until it is changed.
const bdTime = () => { const { mcq, written } = paperItems(); return BD.L.time ?? Math.max(5, Math.round((mcq.length * PR_PACE.mcq + bdMarksOf(written) * PR_PACE.written) / 300) * 5); };
const bdDuration = m => [Math.floor(m / 60) && plural(Math.floor(m / 60), "hour"), m % 60 && plural(m % 60, "minute")].filter(Boolean).join(" ");
function bdApply(changes, resetSpaces = false) {
  const spaces = resetSpaces || ("space" in changes && changes.space !== BD.L.space);
  const go = () => { if (spaces) BD.space.clear(); Object.assign(BD.L, changes); bdRedraw(); };
  if (BD.space.size && spaces)
    return dialog("Reset the answer space you changed?", `<p>${plural(BD.space.size, "part")} ${BD.space.size === 1 ? "has" : "have"} answer space set by hand.</p>`,
                  [["Keep them", "", bdRedraw], ["Reset", "primary", go]]);   // (Keep: the controls back as they were)
  go();
}
const bdSeg = (k, items) => `<div class="tabs choice full" role="radiogroup">${items.map(([v, l]) =>
  `<button role="radio" data-act="bd-set" data-k="${k}" data-v="${v}" aria-checked="${String(BD.L[k]) === v}" aria-selected="${String(BD.L[k]) === v}">${l}</button>`).join("")}</div>`;
const bdSwitch = (k, l) => `<label class="switch"><input type="checkbox" data-bd-set="${k}" ${BD.L[k] ? "checked" : ""}><span class="track"><i></i></span><span>${l}</span></label>`;
const bdTimeStepper = () => `<span class="stepper">${iconbtn("minus", "5 minutes less", `data-act="bd-time" data-d="-5" ${bdTime() > 5 ? "" : "disabled"}`)}<output>${minutes(bdTime() * 60)}</output>${iconbtn("plus", "5 minutes more", 'data-act="bd-time" data-d="5"')}</span>`;
function bdLayout() {
  const L = BD.L, hand = BD.space.size, field = (title, body) => `<div class="bd-field"><h3 class="fgroup-title">${title}</h3>${body}</div>`;
  return `<div class="bd-lay">
    ${field("Time allowed", `<div class="bd-setrow"><span>${L.time == null ? "From the marks" : `Set by hand · <button class="bd-link" data-act="bd-time" data-d="0" title="From the marks, at the exam's pace">Use the marks</button>`}</span>${bdTimeStepper()}</div>`)}
    ${field("Booklets", bdSeg("booklets", [["true", "2 separate papers"], ["false", "One paper"]]))}
    ${field("Answer space", `${bdSeg("space", [["true", "As in the exam"], ["false", "None"]])}
      ${L.space && hand ? `<div class="bd-setnote">${plural(hand, "part")} changed by hand · <button class="bd-link" data-act="bd-spaceall">Reset</button></div>` : ""}`)}
    ${field("Pages", `${bdSwitch("cover", "Covers")}${cvEditLink()}${bdSwitch("data", "Data sheet")}${bdSwitch("rels", "Relationships sheet")}`)}
    ${field("Blank pages", bdSwitch("pad", "Fill each booklet to whole folded sheets"))}
    ${field("Extra answer pages", `<div class="bd-setrow"><span>At the end</span><span class="stepper">${iconbtn("minus", "Fewer", `data-act="bd-extra" data-d="-1" ${L.extra ? "" : "disabled"}`)}<output>${L.extra}</output>${iconbtn("plus", "More", `data-act="bd-extra" data-d="1" ${L.extra < 6 ? "" : "disabled"}`)}</span></div>`)}
    ${field("Numbering", bdSeg("numbering", [["sections", "Per section"], ["throughout", "Throughout"]]))}
    ${field("Questions", `${bdSwitch("relabel", "Relabel parts")}${bdSwitch("source", "Show where each question is from")}`)}</div>`;
}
// ---------- keeping the paper: saved when you choose (Save, Ctrl+S; the panel says when changes are not saved), the
// recent papers opened from its name. The prototype keeps the papers in memory only, and Share says what it would
// download.
const bdSig = () => JSON.stringify([state.basket, [...BD.keep], [...BD.given], [...BD.space], [...BD.breaks], [...BD.pbreaks], BD.L, BD.title, cvSaved()]);
const bdSnap = () => ({ title: BD.title, basket: [...state.basket], keep: [...BD.keep], given: [...BD.given], space: [...BD.space], breaks: [...BD.breaks], pbreaks: [...BD.pbreaks], L: { ...BD.L }, cover: cvSaved() });
let bdPapers = null;                                       // the saved papers, {id, title, at, snap}: this one and three samples
function bdPaperList() {
  if (bdPapers) return bdPapers;
  const day = s => { const [d, m] = s.split(" "); return new Date(2026, BD_MONTHS.indexOf(m), +d, 16).getTime(); };
  const sets = [null, e => e.type === "mcq" && e.id.startsWith("modern_2025_p1_"), e => e.type === "written" && e.unit === "ODU" && e.in_spec !== "no", e => e.unit === "SKILLS" && e.in_spec !== "no"];
  bdPapers = SAVED.map(([title, n, , when], k) => ({ id: `paper-${k}`, title, at: k ? day(when) : Date.now() - 3 * 60000,
    snap: k ? { ...bdSnap(), title, basket: ENTRIES.filter(sets[k]).slice(0, n).map(e => e.id), keep: [], given: [], space: [], breaks: [], pbreaks: [] } : bdSnap() }));
  BD.current = "paper-0";
  return bdPapers;
}
const bdSnapMarks = sn => sn.basket.reduce((t, id) => { const kept = new Map(sn.keep).get(id); return t + (kept ? bdLeaves(id).filter(p => kept.includes(p.label)).reduce((u, p) => u + p.marks, 0) : BY_ID[id].marks); }, 0);
const BD_MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const bdWhen = t => { const d = new Date(t); return d.toDateString() === new Date().toDateString() ? "today" : `${d.getDate()} ${BD_MONTHS[d.getMonth()]}`; };
function bdKeepTrack() {                                   // (as the page is drawn: whether there are changes not saved)
  const sig = bdSig();
  if (BD.lastSig != null) { BD.lastSig = sig; return; }
  bdPaperList();
  BD.lastSig = sig;                                        // (a paper just opened is as saved; a new one is not saved yet)
  BD.savedSig = BD.fresh ? null : sig;
  BD.savedAt = BD.fresh ? Date.now() : BD.loadedAt ?? Date.now() - 3 * 60000;
  BD.fresh = false;
}
const bdAgo = t => { const m = Math.round((Date.now() - t) / 60000); return m < 1 ? "just now" : m === 1 ? "a minute ago" : m < 60 ? `${m} minutes ago` : m < 1440 ? `at ${new Date(t).toTimeString().slice(0, 5)}` : `on ${bdWhen(t)}`; };
function bdSaveLine() {
  const dirty = BD.lastSig !== BD.savedSig;
  return `<div class="bd-saveline"><span class="${dirty ? "bd-unsaved" : "bd-saved"}">${!dirty ? `${icon("check")}Saved ${bdAgo(BD.savedAt)}` : BD.savedSig == null ? "Not saved yet" : "Changes not saved"}</span>${btn("Save", "", { sm: true, kind: dirty ? "" : "ghost", attrs: `data-act="bd-save" title="Save (Ctrl+S)" ${dirty ? "" : "disabled"}` })}</div>`;
}
function bdPaperPanel(summary) {                           // the paper's name (its recent papers), whether it is saved, its summary, Export and the rest
  return `<section class="panel bd-panel bd-paper"><div class="panel-body">
    <button class="bd-pname" data-act="bd-papers" aria-haspopup="true" title="Your papers"><b>${esc(BD.title)}</b>${icon("down")}</button>${bdSaveLine()}<p class="bd-sum">${summary}</p>
    <div class="bd-paperacts">${btn("Export PDF", "download", { kind: "primary", attrs: 'data-act="bd-expwin" aria-haspopup="true"' })}</div>
    <div class="bd-paperacts">${btn("Share", "share", { sm: true, attrs: 'data-act="bd-share"' })}${btn("Start a new paper", "plus", { sm: true, attrs: 'data-act="bd-new"' })}${iconbtn("more", "More", 'data-act="bd-more" aria-haspopup="true"')}</div></div></section>`;
}
function bdSaveNow() {                                     // (into the saved papers: this one's entry, or a new one)
  const list = bdPaperList();
  let p = list.find(x => x.id === BD.current);
  if (!p) { p = { id: `paper-${Date.now()}` }; list.push(p); BD.current = p.id; }
  Object.assign(p, { title: BD.title, at: Date.now(), snap: bdSnap() });
  BD.savedSig = BD.lastSig;
  BD.savedAt = p.at;
}
function bdSave() { bdSaveNow(); bdRedraw(); toast("Saved"); }
function bdCopy() {
  const title = `${BD.title} (copy)`;
  bdPaperList().push({ id: `paper-${Date.now()}`, title, at: Date.now(), snap: { ...bdSnap(), title } });
  toast(`Saved a copy, “${title}”`);
}
function bdAskToSave(then) {                               // (changes not saved: save them first, or leave them)
  if (BD.lastSig === BD.savedSig || !state.basket.length && BD.savedSig == null) return then();
  dialog("Save the changes first?", `<p>“${esc(BD.title)}” has changes not saved.</p>`, [["Cancel", "", null], ["Don't save", "", then], ["Save", "primary", () => { bdSaveNow(); then(); }]]);
}
function bdLoad(sn, current, at) {
  Object.assign(BD, { title: sn.title, keep: new Map(sn.keep), given: new Map(sn.given), space: new Map(sn.space), breaks: new Set(sn.breaks), pbreaks: new Set(sn.pbreaks), L: { ...sn.L },
                      current, loadedAt: at, sel: null, hov: null, sp: null, choosing: null, zoom: null, lastSig: null });
  state.basket = [...sn.basket];
  cvLoad(sn.cover);
  setActiveNav();
}
function bdOpenPaper(id) {
  const p = bdPaperList().find(x => x.id === id);
  if (p) bdAskToSave(() => { bdLoad(p.snap, p.id, p.at); if (state.page === "build") bdRedraw(); else go("build"); window.scrollTo(0, 0); toast(`Opened “${p.title}”`); });
}
// Share: a paper of bank questions only goes as a link (and its QR code), or as a file; one with questions of the
// user's own goes as a file, which carries them. The link holds the whole paper: its questions in order (three
// characters each, as Practice's links), the parts kept, stated results as edited, answer space set by hand, page
// breaks, the layout and the title, as base64url JSON; opening it puts a copy in the builder, not yet saved.
const bdOwnQuestions = () => paperItems().all.some(id => id.startsWith("local-"));
function bdLink() {
  const ids = paperItems().all, at = id => ids.indexOf(id), pairs = m => Object.fromEntries([...m].map(([k, v]) => { const [id, part] = k.split("|"); return [`${at(id)}|${part}`, v]; }));
  const data = { t: BD.title, q: ids.map(codeOf).join(""), L: BD.L };
  if (BD.keep.size) data.k = Object.fromEntries([...BD.keep].map(([id, ls]) => [at(id), ls]));
  if (BD.given.size) data.g = pairs(BD.given);
  if (BD.space.size) data.s = pairs(BD.space);
  if (BD.breaks.size) data.b = [...BD.breaks].map(at);
  if (BD.pbreaks.size) data.p = [...BD.pbreaks].map(k => { const [id, part] = k.split("|"); return `${at(id)}|${part}`; });
  const bytes = new TextEncoder().encode(JSON.stringify(data));
  return `${location.href.split("#")[0]}#build.p-${btoa(String.fromCharCode(...bytes)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "")}`;
}
function bdOpenLink(payload) {                             // a shared paper: a copy of it in the builder, not saved yet
  try {
    const bin = atob(payload.replace(/-/g, "+").replace(/_/g, "/")), data = JSON.parse(new TextDecoder().decode(Uint8Array.from(bin, c => c.charCodeAt(0))));
    const ids = (data.q.match(/.{3}/g) || []).map(idOf), back = m => Object.entries(m || {}).map(([k, v]) => { const [i, part] = k.split("|"); return [`${ids[+i]}|${part}`, v]; });
    bdLoad({ title: data.t || "A shared paper", basket: ids.filter(id => BY_ID[id]), keep: Object.entries(data.k || {}).map(([i, ls]) => [ids[+i], ls]), given: back(data.g), space: back(data.s),
             breaks: (data.b || []).map(i => ids[i]), pbreaks: (data.p || []).map(k => { const [i, part] = k.split("|"); return `${ids[+i]}|${part}`; }), L: { ...BD.L, ...data.L } }, null, null);
    BD.fresh = true;
    toast(`Opened a shared paper, “${BD.title}”`);
  } catch { toast("This link isn't a paper we can open"); }
}
function bdShareWindow() {
  const own = bdOwnQuestions(), link = own ? "" : bdLink();
  $("#layer").innerHTML = `<div class="scrim-layer" data-act="bd-shareclose" data-scrim="1"><div class="dialog bd-sharewin" role="dialog" aria-modal="true" aria-labelledby="bd-share-t">
    <h2 class="dialog-title" id="bd-share-t">Share “${esc(BD.title)}”</h2>
    ${own ? `<p>It has questions of your own, so it goes as a file with them inside.</p><div class="row">${btn("Download the paper file", "download", { kind: "primary", attrs: 'data-act="bd-sharefile"' })}</div>`
      : `<p>The link opens a copy of this paper in the builder.</p><div class="bd-qr" id="bd-qr"><span class="hint">Making the QR code…</span></div>
        <div class="bd-linkrow"><label class="field text"><span class="sr">Link</span><input id="bd-link" readonly value="${esc(link)}"></label>${btn("Copy", "copy", { kind: "primary", attrs: 'data-act="bd-copylink"' })}</div>
        <div class="bd-sharefile"><span>Or as a file</span>${btn("Download", "download", { sm: true, attrs: 'data-act="bd-sharefile"' })}</div>`}
    <div class="dialog-actions">${btn("Close", "", { attrs: 'data-act="bd-shareclose"' })}</div></div></div>`;
  if (own) return;
  loadQr().then(qrcode => {
    const box = $("#bd-qr");
    if (!box) return;
    try { const qr = qrcode(0, "L"); qr.addData(link); qr.make(); box.innerHTML = qr.createSvgTag(Math.max(2, Math.floor(200 / qr.getModuleCount())), 3); }
    catch { box.innerHTML = `<span class="hint">Too much for a QR code: share the link.</span>`; }
  }, () => { const box = $("#bd-qr"); if (box) box.innerHTML = `<span class="hint">The QR code couldn't load.</span>`; });
}
function bdNewPaper() {                                    // (this one put aside: kept in the saved papers if saved, or back with Undo)
  bdAskToSave(() => {
    const before = { snap: bdSnap(), current: BD.current, at: BD.loadedAt, sig: BD.lastSig, saved: BD.savedSig, savedAt: BD.savedAt };
    bdLoad({ title: "Untitled paper", basket: [], keep: [], given: [], space: [], breaks: [], pbreaks: [], L: { ...BD.L } }, null, null);
    BD.fresh = true;
    if (state.page === "build") bdRedraw(); else go("build");
    toast("Started a new paper", () => { bdLoad(before.snap, before.current, before.at); Object.assign(BD, { lastSig: before.sig, savedSig: before.saved, savedAt: before.savedAt }); bdRedraw(); });
  });
}

// ---------- export: a window to tick what goes (each booklet, the marking instructions), a PDF each or one PDF ----------
// The prototype makes no PDF: what would download is said in a message.
function bdExportParts() {                                 // the booklets as last drawn, then the marking instructions
  const two = BD.books.length > 1, parts = BD.books.map((n, k) => ({ key: `p${k + 1}`, name: two ? `Paper ${k + 1}` : "The paper", pages: n }));
  return [...parts, { key: "ms", name: "Marking instructions", pages: paperItems().all.length ? bdSchemePages().length : 0 }];
}
function bdExported(keys, one) {                           // (what would download)
  const names = bdExportParts().filter(p => keys.includes(p.key)).map(p => p.name);
  if (!names.length) return toast("Nothing ticked to export");
  const list = names.length === 1 ? names[0] : `${names.slice(0, -1).join(", ")} and ${names[names.length - 1]}`;
  toast(`Prototype: no PDF is made. This would download ${one || names.length === 1 ? `one PDF: ${list}` : `${names.length} PDFs: ${list}`}.`);
}
const bdPrinted = () => toast("Prototype: this would open the browser's print with the pages.");
function bdExportWindow() {
  const parts = bdExportParts();
  BD.exp ||= new Set(parts.map(p => p.key));
  BD.expFiles ||= "each";
  $("#layer").innerHTML = `<div class="scrim-layer" data-act="bd-expclose" data-scrim="1"><div class="dialog bd-expwin" role="dialog" aria-modal="true" aria-labelledby="bd-exp-t">
    <h2 class="dialog-title" id="bd-exp-t">Export</h2>
    <div class="bd-explist">${parts.map(p => `<label class="check"><input type="checkbox" data-bd-exp="${p.key}" ${BD.exp.has(p.key) ? "checked" : ""}><span class="box">${icon("check")}</span>
      <span class="check-label"><b>${p.name}</b></span><span class="count">${plural(p.pages, "page")}</span></label>`).join("")}</div>
    <div class="bd-field"><h3 class="fgroup-title">Files</h3>${tabs([["each", "A PDF for each"], ["one", "One PDF"]], BD.expFiles, "bd-expfiles", "choice full")}</div>
    <div class="dialog-actions">${btn("Print", "", { kind: "ghost", attrs: 'data-act="bd-print"' })}<span class="grow"></span>${btn("Cancel", "", { attrs: 'data-act="bd-expclose"' })}${btn("Download", "download", { kind: "primary", attrs: 'data-act="bd-expgo"' })}</div></div></div>`;
}


// ---------- working on the pages: a question's tools, a part's answer space ----------
// They float over the pages (in the canvas, at the screen's size whatever the zoom), placed from what they belong to.
function bdQuestionAt(ev) {                                // the question at the pointer's height on a page, margins included
  const page = ev.target.closest?.(".bd-page");
  if (!page) return null;
  const y = (ev.clientY - page.getBoundingClientRect().top) / BD.z;
  for (const b of $$(".bd-block[data-item]", page)) { const t = parseFloat(b.style.top); if (y >= t - 6 && y < t + parseFloat(b.style.height)) return b.dataset.item; }
  return null;
}
const bdToolsFor = () => BD.hov || BD.sel;           // (on touch, the question tapped)
const bdToolsHtml = id => `<span class="bd-qlabel" title="${esc(shortLabel(BY_ID[id]))}">Q${bdNumbers()[id]}</span>${bdActs(id).map(([act, l, ic, ok, danger, word]) =>
  `<button class="btn sm ghost${danger ? " danger" : ""}" ${bdActAttrs(id, act)} title="${l}" ${ok ? "" : "disabled"}>${icon(ic)}<span class="lbl">${word}</span></button>`).join("")}`;
const bdSpaceEl = key => { const [id, part] = key.split("|"); return $(`.bd-space[data-item="${id}"][data-part="${part}"]`); };
// how much more a space can take: down to the foot of its page, below the rest of its question there (more needs the
// question on a new page)
function bdSpaceRoom(key) {
  const el = bdSpaceEl(key);
  if (!el) return 0;
  const id = el.dataset.item, bottom = Math.max(...$$(`.bd-block[data-item="${id}"]`, el.parentElement).map(b => parseFloat(b.style.top) + parseFloat(b.style.height)));
  return Math.max(0, +el.parentElement.dataset.bottom - bottom);
}
function bdSpaceHtml(key) {
  const [id, part] = key.split("|"), el = bdSpaceEl(key), pt = el ? parseFloat(el.style.height) : bdSpaceOf(id, part), room = bdSpaceRoom(key);
  const first = $(`.bd-block[data-item="${id}"][data-first]`), page = el?.parentElement;
  const canBreak = !BD.breaks.has(id) && first?.parentElement === page && $$(".bd-block[data-item]", page).some(b => b.dataset.item !== id && parseFloat(b.style.top) < parseFloat(first.style.top));
  return `<div class="bd-shandle" data-key="${key}" title="Drag to change the space; double-click for the exam's size" role="separator" aria-label="Answer space for ${bdShown(id, part)}"><i></i><span class="bd-shsize"></span></div>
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
  s.hidden = !key || !bdSpaceEl(key);
  for (const el of $$(".bd-space.on")) el.classList.remove("on");
  if (!s.hidden) bdSpaceEl(key).classList.add("on");
  if (!s.hidden && s.dataset.key !== key) { s.innerHTML = bdSpaceHtml(key); s.dataset.key = key; s.classList.toggle("full", bdSpaceRoom(key) < 1); }
  bdPlaceTools();
}
function bdPlaceTools() {
  const canvas = $(".bd-canvas"), q = $(".bd-qtools"), s = $(".bd-stools");
  if (!canvas || !q) return;
  const c = canvas.getBoundingClientRect();
  if (!q.hidden) {
    const first = $(`.bd-block[data-item="${q.dataset.id}"][data-first]`);
    if (first) { const r = first.getBoundingClientRect(); Object.assign(q.style, { left: `${Math.max(4, r.right - c.left - q.offsetWidth + 6)}px`, top: `${r.top - c.top - q.offsetHeight - 3}px` }); }
  }
  if (!s.hidden) {
    const sp = bdSpaceEl(s.dataset.key);
    if (sp) { const r = sp.getBoundingClientRect(); Object.assign(s.style, { left: `${r.left - c.left}px`, top: `${r.top - c.top}px`, width: `${r.width}px`, height: `${r.height}px` }); }
  }
}
// A space's change re-flows the pages; the space's top stays where it was on the screen (the page scrolls to keep it
// there), so its tools stay under the pointer even when its question moves to another page.
function bdRedrawAt(key) {
  const top = bdSpaceEl(key)?.getBoundingClientRect().top;
  bdRedraw();
  const now = bdSpaceEl(key)?.getBoundingClientRect().top;
  if (top != null && now != null && Math.abs(now - top) > 1) window.scrollBy(0, now - top);
}
function bdSetSpace(key, pt) {
  const [id, part] = key.split("|"), exam = bdPart(id, part)?.space ?? 0;
  pt = Math.max(0, Math.min(bdMaxSpace(), pt));
  if (Math.abs(pt - exam) < 0.5) BD.space.delete(key); else BD.space.set(key, pt);
  bdRedrawAt(key);
}

// resizing a space by its handle (the first button or one finger): it starts once the pointer has moved 3 px (a click
// changes nothing, so a double-click can reset it), goes by half lines from where it was, from nothing up to as far
// as its page allows; the content under it on the page moves as it goes, the size shows on the handle, and the pages
// re-flow on release. A space at nothing stays as a dashed line, to be pulled open again.
let bdSpaceDrag = null;
document.addEventListener("pointerdown", ev => {
  const h = ev.target.closest?.(".bd-shandle");
  if (!h || ev.button > 0 || bdSpaceDrag) return;
  ev.preventDefault();
  const el = bdSpaceEl(h.dataset.key);
  if (!el) return;
  const top = parseFloat(el.style.top), h0 = parseFloat(el.style.height);
  bdSpaceDrag = { key: h.dataset.key, el, handle: h, pid: ev.pointerId, y: ev.clientY, h0, pt: h0, on: false, max: h0 + bdSpaceRoom(h.dataset.key),
                  after: $$(".bd-block, .bd-brkmark", el.parentElement).filter(b => b !== el && parseFloat(b.style.top) >= top + (h0 ? 0.5 : 0)) };
  h.setPointerCapture(ev.pointerId);
});
document.addEventListener("pointermove", ev => {
  const d = bdSpaceDrag;
  if (!d || ev.pointerId !== d.pid) return;
  if (!d.on) {
    if (Math.abs(ev.clientY - d.y) < 3) return;
    d.on = true;
    document.body.classList.add("bd-resizing");
  }
  d.pt = Math.max(0, Math.min(d.max, d.h0 + Math.round((ev.clientY - d.y) / BD.z / BD_SNAP) * BD_SNAP));
  const dy = d.pt - d.h0;
  d.el.style.height = `${d.pt}px`;
  d.el.classList.toggle("bd-zero", !d.pt);
  for (const b of d.after) b.style.transform = dy ? `translateY(${dy}px)` : "";
  const s = $(".bd-stools");
  for (const lbl of $$(".bd-slabel, .bd-shsize", s)) lbl.textContent = bdLines(d.pt);
  s.classList.toggle("full", d.pt >= d.max - 0.5);
  bdPlaceTools();
});
// However the drag ends (released, cancelled, the pointer lost), the pages are drawn again from the sizes kept, once
// the browser has finished with the release.
function bdSpaceDone(ev, commit) {
  const d = bdSpaceDrag;
  if (!d || ev.pointerId !== d.pid) return;
  bdSpaceDrag = null;
  if (!d.on) return;                                       // (a click: nothing changed)
  document.body.classList.remove("bd-resizing");
  BD.noClick = true;                                       // (the click that ends the drag lands nowhere)
  if (commit && d.pt !== d.h0) {
    const [id, part] = d.key.split("|"), exam = bdPart(id, part)?.space ?? 0;
    if (Math.abs(d.pt - exam) < 0.5) BD.space.delete(d.key); else BD.space.set(d.key, d.pt);
  }
  requestAnimationFrame(() => bdRedrawAt(d.key));
}
document.addEventListener("pointerup", ev => bdSpaceDone(ev, true));
document.addEventListener("pointercancel", ev => bdSpaceDone(ev, false));
document.addEventListener("lostpointercapture", ev => { if (ev.target.closest?.(".bd-shandle")) bdSpaceDone(ev, true); });
document.addEventListener("dragstart", ev => { if (state.page === "build" && ev.target.closest?.(".bd-stools, .bd-page")) ev.preventDefault(); });
document.addEventListener("dblclick", ev => {                // (a double-click on the handle: the exam's size)
  const h = ev.target.closest?.(".bd-shandle");
  if (!h || !BD.space.has(h.dataset.key)) return;
  BD.space.delete(h.dataset.key);
  bdRedrawAt(h.dataset.key);
});

// the pointer (a mouse) over the pages: the question and the space under it, with a moment's grace on leaving so the
// pointer can reach their tools; over the contents: a row's preview
document.addEventListener("pointermove", ev => {
  if (state.page !== "build" || ev.pointerType !== "mouse" || bdDrag?.on || bdSpaceDrag) return;
  bdRowPreview(ev.target.closest?.(".bd-crow"));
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
  if (state.arg?.startsWith("p-")) {                       // (a shared paper's link: opened once, then the address is the builder's)
    const payload = state.arg.slice(2);
    history.replaceState(null, "", "#build");
    state.arg = null;
    bdOpenLink(payload);
    return render();                                       // (its questions loaded first)
  }
  const keep = [$(".bd-left")?.scrollTop || 0, $(".bd-right")?.scrollTop || 0];
  const { all } = paperItems();
  const books = all.length ? bdBooklets() : [];
  BD.books = books.map(b => b.pages.length);
  BD.pagesNow = books;                                     // (the covers give the page a sheet or the grid is on)
  bdKeepTrack();
  const pageCount = books.reduce((s, b) => s + b.pages.length, 0);
  const ms = BD.scheme && all.length;
  const summary = all.length ? `${plural(all.length, "question")} · ${bdMarksOf(all)} marks · ${plural(pageCount, "page")}` : "No questions yet";
  const x = cls => iconbtn("x", "Close", 'data-act="bd-close"', `bd-x ${cls}`);
  const tools = `${btn("Add questions", "plus", { kind: "narrow-only", attrs: 'data-act="bd-addq"' })}${btn("Contents", "list", { kind: "bd-sidebtn", attrs: 'data-act="bd-side"' })}${btn("Layout", "sliders", { kind: "bd-laybtn", attrs: `data-act="bd-lay" aria-pressed="${BD.layOpen}"` })}
    ${books.length > 1 && !ms ? tabs([["1", "Paper 1"], ["2", "Paper 2"]], BD.book, "bd-jump", "choice bd-jump") : ""}
    ${tabs([["column", "One page", "page1", "One page across"], ["spread", "Two pages", "page2", "Two pages across"]], BD.view, "bd-view", "choice icons-only")}
    <div class="zoom">${iconbtn("zoomout", "Zoom out", 'data-act="bd-zoom" data-d="-1"')}<button class="zoomval bd-zoomval" data-act="bd-zoom" data-d="0" title="Fit the pages to the space">100%</button>${iconbtn("zoomin", "Zoom in", 'data-act="bd-zoom" data-d="1"')}</div>
    ${btn("Marking scheme", "book", { attrs: `data-act="bd-scheme" aria-pressed="${BD.scheme}"`, kind: "bd-msbtn" })}`;
  const empty = `<div class="empty"><span class="empty-icon">${icon("build")}</span><h2>No questions yet</h2><p>Add questions and they appear here as pages.</p>${btn("Add questions", "plus", { kind: "primary", attrs: 'data-act="bd-addq"' })}</div>`;
  const contentsActs = `${btn("Add", "plus", { sm: true, attrs: 'data-act="bd-addq" title="Add questions"' })}${all.length ? iconbtn("more", "Contents options", 'data-act="bd-cmenu" aria-haspopup="true"') : ""}${x("bd-x-side")}`;
  main.innerHTML = `<div class="bd${BD.layOpen ? " lay-open" : ""}${BD.sideOpen ? " side-open" : ""}">
    <div class="bd-body">
      <aside class="bd-side bd-left" aria-label="Contents">${panel(`Contents <span class="count">${all.length || ""}</span>`, bdContents(), { actions: contentsActs, cls: "bd-panel bd-contents" })}
        ${all.length ? panel("Marks breakdown", bdBalance(), { cls: "bd-panel" }) : ""}</aside>
      <section class="bd-canvas" aria-label="The paper's pages">
        <div class="bd-scroll">${!all.length ? empty : ms ? `<section class="bd-book" data-n="ms"><h2 class="bd-booklabel">Marking instructions</h2><div class="bd-sheets" data-view="${BD.view}"></div></section>`
          : books.map(b => `<section class="bd-book" id="bd-book-${b.n}" data-n="${b.n}">${books.length > 1 ? `<h2 class="bd-booklabel">Paper ${b.n}<span> · ${plural(b.pages.length, "page")}</span></h2>` : ""}<div class="bd-sheets" data-view="${BD.view}"></div></section>`).join("")}</div>
        <div class="bd-qtools" role="toolbar" aria-label="The question's tools" hidden></div><div class="bd-stools" hidden></div>
        <div class="bd-float" role="toolbar" aria-label="View">${tools}</div></section>
      <aside class="bd-side bd-right" aria-label="The paper and its layout">${bdPaperPanel(summary)}${panel("Layout", bdLayout(), { actions: x("bd-x-lay"), cls: "bd-panel bd-layout" })}</aside>
    </div><div class="bd-scrim" data-act="bd-close"></div></div>`;
  if (ms) for (const pg of bdSchemePages()) $(".bd-sheets", main).appendChild(pg);
  else books.forEach((b, i) => {
    const box = $$(".bd-sheets", main)[i];
    b.pages.forEach((pg, k) => box.appendChild(bdPage(pg, k, k === b.pages.length - 1, b)));
  });
  [$(".bd-left", main).scrollTop, $(".bd-right", main).scrollTop] = keep;
  $("#bd-rowpv")?.remove();
  bdObs.disconnect();
  const scroll = $(".bd-scroll", main);
  bdObs.observe(scroll);
  scroll.addEventListener("scroll", bdPlaceTools, { passive: true });
  bdFit();
  bdTools();
  bdSpy();
  bdPartsWindow();
  cvFit();
  if (CV.open) cvDraw();                                   // (the cover editor follows a change of layout option)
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
  if (BD.choosing === id) BD.choosing = null;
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
    $(`:is(.bd-block, .bd-msblock)[data-item="${id}"][data-first]`)?.scrollIntoView({ behavior: bdSmooth(), block: "start" });
  } else bdRowIntoView(id);
}
function bdGivenPop(anchor, key) {                         // the stated result of a part left out, edited in place
  const [id, part] = key.split("|"), p = bdLeaves(id).find(x => x.label === part);
  openPop(anchor, `<div class="pop-pad stack bd-givenpop"><b>Stated before ${bdShown(id, part)}</b><span class="dim">It replaces ${bdMissing(id, p).map(label).join(" and ")}, left out. ^ makes a power: m s^-1.</span>
    <textarea data-bd-given="${key}" rows="3">${esc(bdGivenText(id, p))}</textarea>
    <div class="row">${btn("The bank's wording", "undo", { sm: true, kind: "ghost", attrs: `data-act="bd-givenreset" data-key="${key}" ${BD.given.has(key) ? "" : "disabled"}` })}${btn("Done", "", { sm: true, kind: "primary", attrs: 'data-act="bd-popclose"' })}</div></div>`);
}

// ---------- reordering: drag a row anywhere (on touch, press and hold first); the rows slide aside as it moves ----------
let bdDrag = null;
function bdDragStart() {
  const d = bdDrag;
  d.on = true;
  $("#bd-rowpv")?.remove();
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
  if (!row || ev.button > 0 || ev.target.closest("button, a, input, label, textarea")) return;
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
  if (row && !ev.target.closest("button, a, input, label, textarea")) return bdPick(row.dataset.id);
  const given = ev.target.closest(".bd-givenblock");
  if (given) return bdGivenPop(given, given.dataset.item + "|" + given.dataset.part);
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
  if (d.scrim && ev.target !== t) return;                  // (a window's own clicks, not its backdrop's)
  switch (d.act) {
    case "bd-side": BD.sideOpen = !BD.sideOpen; return bdClass();
    case "bd-lay": BD.layOpen = !BD.layOpen; $(".bd-laybtn")?.setAttribute("aria-pressed", String(BD.layOpen)); return bdClass();
    case "bd-close": BD.sideOpen = BD.layOpen = false; $(".bd-laybtn")?.setAttribute("aria-pressed", "false"); return bdClass();
    case "bd-set": {
      const v = d.v === "true" ? true : d.v === "false" ? false : d.v;
      if (v === BD.L[d.k]) return d.k === "space" && v && BD.space.size ? bdApply({}, true) : undefined;   // (the exam's again: the spaces reset, after asking)
      return bdApply({ [d.k]: v });
    }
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
    case "bd-scheme": BD.scheme = !BD.scheme; return bdRedraw();
    case "bd-expwin": BD.exp = null; BD.expFiles = null; return bdExportWindow();
    case "bd-expfiles": BD.expFiles = d.v; return bdExportWindow();
    case "bd-expclose": $("#layer").innerHTML = ""; return;
    case "bd-expgo": $("#layer").innerHTML = ""; return bdExported([...BD.exp], BD.expFiles === "one");
    case "bd-print": $("#layer").innerHTML = ""; return bdPrinted();
    case "bd-more": return openPop(t, `<div class="pop-list">${bdItem('data-act="pr-paper"', "Practise this paper", "practice")}${bdItem('data-act="bd-dup"', "Save a copy", "copy")}</div>`);
    case "bd-save": return bdSave();
    case "bd-share": return bdShareWindow();
    case "bd-shareclose": $("#layer").innerHTML = ""; return;
    case "bd-copylink": { const link = $("#bd-link").value; $("#bd-link").select();
      return navigator.clipboard?.writeText ? navigator.clipboard.writeText(link).then(() => toast("Link copied"), () => toast("Copy it from the box")) : toast("Copy it from the box"); }
    case "bd-sharefile": $("#layer").innerHTML = ""; return toast(`Prototype: this would download “${BD.title}.paper.json”, which Saved papers can open.`);
    case "bd-dup": return bdCopy();
    case "bd-new": return bdNewPaper();
    case "bd-open": return bdOpenPaper(d.v);
    case "bd-papers": return openPop(t, `<div class="pop-list">${bdPaperList().filter(p => p.id !== BD.current).sort((a, b) => b.at - a.at).slice(0, 5).map(p =>
        `<button class="pop-item" data-act="bd-open" data-v="${p.id}"><span class="pi-main"><b>${esc(p.title)}</b><small>${plural(p.snap.basket.length, "question")} · ${bdSnapMarks(p.snap)} marks · ${bdWhen(p.at)}</small></span></button>`).join("")}
        <div class="pop-sep">${bdItem('data-act="bd-new"', "Start a new paper", "plus")}<a class="pop-item" href="#" data-go="papers">${icon("papers")}<span class="pi-main"><b>All saved papers</b></span></a></div></div>`);
    case "bd-cmenu": return openPop(t, `<div class="pop-list">${[["topic", "Arrange by topic", "list"], ["year", "Arrange by year", "clock"], ["marks", "Arrange by marks", "sliders"], ["shuffle", "Shuffle each section", "shuffle"]]
        .map(([v, l, ic]) => bdItem(`data-act="bd-arrange" data-v="${v}"`, l, ic)).join("")}<div class="pop-sep">${bdItem('data-act="bd-clear"', "Remove every question", "trash", { danger: true })}</div></div>`);
    case "bd-qmenu": BD.sel = d.id; bdTools(); return openPop(t, `<div class="pop-list">${bdActs(d.id).map(([act, l, ic, ok, danger]) => bdItem(bdActAttrs(d.id, act), l, ic, { ok, danger })).join("")}</div>`);
    case "bd-arrange": return bdArrange(d.v);
    case "bd-clear": return dialog("Remove every question?", `<p>The paper keeps its title and layout.</p>`, [["Cancel", "", null], ["Remove them all", "danger", () => {
        const before = [...state.basket];
        state.basket = []; BD.sel = BD.hov = BD.choosing = null; setActiveNav(); bdRedraw();
        toast("Removed every question", () => { state.basket = before; setActiveNav(); bdRedraw(); });
      }]]);
    case "bd-break": if (BD.breaks.has(d.id)) BD.breaks.delete(d.id); else BD.breaks.add(d.id); return bdRedraw();
    case "bd-remove": return bdRemove(d.id);
    case "bd-sp": { const el = bdSpaceEl(d.key), h = el ? parseFloat(el.style.height) : 0;
      return bdSetSpace(d.key, +d.d > 0 ? h + Math.min(BD_LINE, bdSpaceRoom(d.key)) : h - BD_LINE); }
    case "bd-spreset": BD.space.delete(d.key); return bdRedrawAt(d.key);
    case "bd-pbreak": if (BD.pbreaks.has(d.key)) BD.pbreaks.delete(d.key); else BD.pbreaks.add(d.key); return bdRedrawAt(d.key);
    case "bd-addq": state.adding = true; return go("browse");
    // choosing parts (the window)
    case "bd-parts": BD.choosing = d.id; BD.sel = d.id; return bdRedraw();
    case "bd-pkeep": { const all = bdLeaves(d.id).map(p => p.label), want = d.v.split(","), kept = new Set(BD.keep.get(d.id) || all);
      for (const l of all) if (want.some(w => l === w || l.startsWith(`${w}.`))) kept.add(l);
      if (kept.size === all.length) BD.keep.delete(d.id); else BD.keep.set(d.id, all.filter(l => kept.has(l)));
      return bdRedraw(); }
    case "bd-pall": BD.keep.delete(d.id); return bdRedraw();
    case "bd-pdone": BD.choosing = null; return bdRedraw();
    case "bd-givenreset": BD.given.delete(d.key); return bdRedraw();
    case "bd-popclose": return;
  }
});
let bdGivenTimer = 0;
document.addEventListener("input", ev => {
  const g = ev.target.dataset?.bdGiven;
  if (g) {                                                 // (the pages follow a moment after the typing stops)
    BD.given.set(g, ev.target.value);
    clearTimeout(bdGivenTimer);
    bdGivenTimer = setTimeout(() => { const el = document.activeElement, pos = el?.selectionStart; bdRedraw(); if (el?.isConnected) { el.focus(); el.setSelectionRange?.(pos, pos); } }, 500);
  }
});
document.addEventListener("change", ev => {
  const k = ev.target.dataset?.bdSet;
  if (k) return bdApply({ [k]: ev.target.checked });
  const exp = ev.target.dataset?.bdExp;
  if (exp) { if (ev.target.checked) BD.exp.add(exp); else BD.exp.delete(exp); return; }
  const part = ev.target.dataset?.bdPart;
  if (part) { const [id, label] = part.split("|"); bdSetPart(id, label, ev.target.checked); }
});
document.addEventListener("keydown", ev => {
  if (state.page !== "build") return;
  const row = ev.target.closest?.(".bd-crow");
  if (row && ev.target === row) {                          // a row: Enter picks it, Alt with the arrows moves it
    if (ev.key === "Enter" || ev.key === " ") { ev.preventDefault(); return bdPick(row.dataset.id); }
    if (ev.altKey && (ev.key === "ArrowUp" || ev.key === "ArrowDown")) { ev.preventDefault(); return bdMove(row.dataset.id, ev.key === "ArrowUp" ? -1 : 1); }
  }
  if ((ev.ctrlKey || ev.metaKey) && ev.key === "s") { ev.preventDefault(); return bdSave(); }
  if (ev.key !== "Escape" || $(".pop-layer") || $("#layer").innerHTML) return;
  if (BD.sideOpen || BD.layOpen) { BD.sideOpen = BD.layOpen = false; return bdClass(); }
  if (BD.choosing) { BD.choosing = null; return bdRedraw(); }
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
  for (const b of $$(":is(.bd-block, .bd-msblock)[data-first]")) { if (b.getBoundingClientRect().top < innerHeight / 3) cur = b.dataset.item; else break; }
  if (cur === BD.inview) return;
  BD.inview = cur;
  for (const r of $$(".bd-crow")) r.dataset.inview = String(r.dataset.id === cur);
  if (cur && !bdDrag?.on) bdRowIntoView(cur);
}
addEventListener("scroll", () => { if (!bdSpying && state.page === "build") { bdSpying = true; requestAnimationFrame(bdSpy); } }, { passive: true });
