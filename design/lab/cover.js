// The cover editor (round 8, from 2026-10-16), designed a step at a time as the builder was. A cover is drawn as the
// exam's (the SQA's layout, without its logo, barcode or "National Qualifications"): the level's block with the paper's
// subtitle beside it, a line, the paper's title (left) and the subject with the booklet (right), the date and time (the
// time allowed while none is given), a line; then what the candidate reads: the question paper's directions to the
// answer booklet, or the answer booklet's boxes for their details, the total marks, each section and the instructions,
// with the paper's own page numbers. The words a teacher sets: the title (the paper's name), a subtitle, the date and
// time, and a note for the candidates. Step 1, the frame, has options: where the cover is changed (cvwhere: on the
// cover itself, in the right column, in a window, beside the cover) and, with two booklets, whether both covers share
// their words (cvbooks). Which parts a cover shows, and its look, are placeholders for the later steps. Classes: cv-.

const CV_WORDS = { subtitle: "Practice paper", when: "", note: "" };
const CV = {
  words: { ...CV_WORDS },               // the covers' words (the title is the paper's name, BD.title)
  each: { 2: {} },                      // Paper 2's own words, where each cover has its own (cvbooks: each)
  open: null,                           // the booklet ("0" the only one, "1", "2") whose cover is being changed
  book: "1",                            // the booklet the right column's or the window's form is on (two covers of their own)
};
const cvEach = () => state.lab.cvbooks === "each" && bdTwo();
const cvGet = (book, k) => (cvEach() && book === "2" ? CV.each[2][k] : undefined) ?? (k === "title" ? BD.title : CV.words[k]);
function cvSet(book, k, v) {
  if (cvEach() && book === "2") CV.each[2][k] = v;
  else if (k === "title") BD.title = v;
  else CV.words[k] = v;
}
const cvSaved = () => JSON.parse(JSON.stringify({ words: CV.words, each: CV.each }));   // (kept with a saved paper)
function cvLoad(saved) { CV.words = { ...CV_WORDS, ...saved?.words }; CV.each = { 2: { ...saved?.each?.[2] } }; CV.open = null; }

// ---------- the cover, as it prints ----------
const CV_WHAT = { 0: "Questions and answers", 1: "Section 1 — Questions", 2: "Section 1 — Answer grid<br>and Section 2" };
function cvPageOf(book, kind, alt) {                       // (where a page is in its booklet, as the pages number it)
  const pages = BD.pagesNow?.find(b => b.n === book)?.pages || [];
  const k = pages.findIndex(p => p.kind === kind && (!alt || p.alt === alt));
  return k < 0 ? "" : `<i>page ${String(k + 1).padStart(2, "0")}</i>`;
}
function cvCover(pg) {
  const b = String(pg.paper), { mcq, written } = paperItems(), wm = bdMarksOf(written), L = BD.L;
  const f = (k, auto = "") => { const v = cvGet(b, k); return `<span class="cv-f${v ? "" : " cv-auto"}" data-cv="${k}" data-ph="${esc(auto || CV_PH[k])}">${esc(v || auto)}</span>`; };
  const sheetsBook = b === "0" ? "0" : "1", data = cvPageOf(sheetsBook, "sheet", "Data sheet"), rels = cvPageOf(sheetsBook, "sheet", "Relationships sheet");
  const where = b === "2" ? " of the question paper" : "";
  const sheets = L.data || L.rels ? `<p>Reference may be made to ${[L.data && `the data sheet on ${data}${where}`, L.rels && `the relationships sheet on ${rels}${where}`].filter(Boolean).join(" and to ")}.</p>` : "";
  const grid = cvPageOf(b === "1" ? "2" : b, "grid");
  const body = b === "1"
    ? `${mcq.length && L.space ? `<p>Record your answers on the answer grid on ${grid} of your answer booklet.</p>` : ""}${sheets}
       <p>At the end, hand in this question paper with your answer booklet.</p>`
    : `<p class="cv-fill"><b>Fill in these boxes and read what is printed below.</b></p>
       <div class="cv-boxes"><label><span>Forename(s)</span><i></i></label><label><span>Surname</span><i></i></label><label class="cv-short"><span>Class</span><i></i></label></div>
       <p><b>Total marks — ${mcq.length + wm}</b></p>
       ${mcq.length ? `<p><b>SECTION 1 — ${mcq.length} marks</b><br>Attempt ALL questions.${L.space ? `<br>Record your answers on the answer grid on ${grid}${b === "2" ? "; the questions are in the question paper" : ""}.` : ""}</p>` : ""}
       ${written.length ? `<p><b>SECTION ${mcq.length ? 2 : 1} — ${wm} marks</b><br>Attempt ALL questions.</p>` : ""}
       ${sheets}
       <p>${L.space ? `Write your answers clearly in the spaces provided in this booklet.${L.extra ? " Additional space for answers and rough work is provided at the end of this booklet." : ""}` : "Write your answers clearly on separate paper, giving the question and part number beside each answer."} Use <b>blue</b> or <b>black</b> ink.</p>
       <p>At the end, hand in this booklet${b === "2" ? " with the question paper" : ""}.</p>`;
  return `<div class="cv-cover" data-paper="${b}">
    <div class="cv-top"><span class="cv-badge">H</span><span class="cv-sub">${f("subtitle")}</span></div>
    <div class="cv-head"><b class="cv-title">${f("title")}</b><b class="cv-what">Physics<br>${CV_WHAT[b]}</b></div>
    <div class="cv-when">${f("when", `Time allowed — ${bdDuration(bdTime())}`)}</div>
    <div class="cv-body">${body}<p class="cv-note">${f("note")}</p></div></div>`;
}
const CV_PH = { title: "The paper's title", subtitle: "A subtitle", when: "Date and time", note: "A note for the candidates" };
function cvRefresh(keep) {                                 // (the covers drawn again as the words change; the one being typed on kept)
  for (const el of $$(".cv-cover")) if (el !== keep) el.outerHTML = cvCover({ paper: el.dataset.paper });
  const name = $(".bd-pname b");
  if (name) name.textContent = BD.title;
  cvPreview();
}

// ---------- the form (the right column, a window, beside the cover) ----------
const cvBooks = () => !BD.L.cover || !paperItems().all.length ? [] : bdTwo() ? ["1", "2"] : ["0"];
function cvForm(book) {
  const books = cvBooks(), tabbed = cvEach() && books.length > 1;
  const auto = { when: `Time allowed — ${bdDuration(bdTime())}` };
  const input = (k, l, hint = "") => `<div class="cv-in"><h3 class="fgroup-title">${l}</h3><label class="field"><input data-cvin="${k}" data-book="${book}" value="${esc(cvGet(book, k) || "")}" placeholder="${esc(auto[k] || CV_PH[k])}" aria-label="${l}"></label>${hint ? `<p class="hint">${hint}</p>` : ""}</div>`;
  return `<div class="cv-form">
    ${tabbed ? tabs([["1", "Paper 1's cover"], ["2", "Paper 2's cover"]], book, "cv-book", "choice full") : books.length > 1 ? `<p class="hint">Both covers share these words.</p>` : ""}
    ${input("title", "Title", tabbed && book === "2" ? "" : "Also the paper's name")}
    ${input("subtitle", "Subtitle")}
    ${input("when", "Date and time", "Left empty, the cover says the time allowed")}
    <div class="cv-in"><h3 class="fgroup-title">A note for the candidates</h3><textarea class="cv-text" data-cvin="note" data-book="${book}" rows="3" placeholder="Printed under the instructions">${esc(cvGet(book, "note") || "")}</textarea></div>
    <p class="cv-ph">What the cover shows (the boxes, the instructions, each section) and its look: the next steps.</p></div>`;
}
function cvPanel() {                                       // (the right column, where the cover is changed there)
  if (state.lab.cvwhere !== "column" || !cvBooks().length) return "";
  if (!cvBooks().includes(CV.book)) CV.book = cvBooks()[0];
  return panel("Cover", cvForm(CV.book), { cls: "bd-panel cv-panel" });
}
const cvEditLink = () => BD.L.cover && cvBooks().length ? `<button class="bd-link cv-editlink" data-act="cv-open" data-v="${cvBooks()[0]}">Edit the cover</button>` : "";

// ---------- opening it: a click on a cover, or Edit the cover under Pages ----------
function cvOpen(book) {
  const mode = state.lab.cvwhere;
  CV.book = book;
  if (mode === "column") {                                 // (the right column's form: shown, and the title ready to type)
    BD.layOpen = true;
    bdRedraw();
    const p = $(".cv-panel");
    p?.scrollIntoView({ block: "nearest", behavior: bdSmooth() });
    $(".cv-panel input")?.focus({ preventScroll: true });
    return;
  }
  CV.open = book;
  if (mode === "window") return cvWindow();
  cvAfterRender();
  if (mode === "page") cvFocus($(`.cv-cover[data-paper="${book}"] [data-cv="title"]`));
  else $(".cv-beside input")?.focus({ preventScroll: true });
}
function cvClose() {
  if (CV.open == null) return;
  CV.open = null;
  $(".cv-layer")?.remove();
  bdRedraw();
}
function cvFocus(el) {                                     // (the caret at the end of a word on the cover)
  if (!el) return;
  el.focus({ preventScroll: true });
  const r = document.createRange(); r.selectNodeContents(el); r.collapse(false);
  getSelection().removeAllRanges(); getSelection().addRange(r);
}
// After the builder draws its pages: the cover being changed on the page or beside it, placed over the pages
function cvAfterRender() {
  $$(".cv-ptools, .cv-beside").forEach(el => el.remove());
  const mode = state.lab.cvwhere, book = CV.open, cover = book != null && $(`.cv-cover[data-paper="${book}"]`);
  if (!cover || (mode !== "page" && mode !== "beside")) return;
  const canvas = $(".bd-canvas"), page = cover.closest(".bd-page");
  if (mode === "page") {
    page.classList.add("cv-editing");
    for (const f of $$("[data-cv]", cover)) { f.contentEditable = "plaintext-only"; f.spellcheck = true; if (f.classList.contains("cv-auto")) f.textContent = ""; }
    canvas.insertAdjacentHTML("beforeend", `<div class="cv-ptools" role="toolbar" aria-label="The cover's tools"><span class="cv-plabel">Cover${book === "0" ? "" : `, Paper ${book}`}</span>
      <button class="btn sm" disabled title="The next step">${icon("sliders")}Parts</button>${btn("Done", "check", { sm: true, kind: "primary", attrs: 'data-act="cv-done"' })}</div>`);
  } else {                                                 // (the pages make room for it at their right, fitted again)
    canvas.classList.add("cv-room");
    canvas.insertAdjacentHTML("beforeend", `<div class="cv-beside panel" role="dialog" aria-label="The cover"><div class="cv-bhead"><b>Cover${book === "0" ? "" : `, Paper ${book}`}</b>${iconbtn("x", "Close", 'data-act="cv-done"')}</div>${cvForm(book)}</div>`);
    requestAnimationFrame(() => requestAnimationFrame(cvPlace));
  }
  cvPlace();
  $(".bd-scroll")?.addEventListener("scroll", cvPlace, { passive: true });
}
function cvPlace() {                                       // (beside the cover where there is room, or over its right side)
  const canvas = $(".bd-canvas"), el = $(".cv-ptools, .cv-beside"), cover = CV.open != null && $(`.cv-cover[data-paper="${CV.open}"]`);
  if (!canvas || !el || !cover) return;
  const c = canvas.getBoundingClientRect(), r = cover.closest(".bd-page").getBoundingClientRect();
  if (el.classList.contains("cv-ptools")) return Object.assign(el.style, { left: `${Math.max(4, r.right - c.left - el.offsetWidth)}px`, top: `${r.top - c.top - el.offsetHeight - 6}px` });
  const right = r.right - c.left + 12, fits = right + el.offsetWidth < c.width - 8;
  Object.assign(el.style, { left: `${fits ? right : Math.max(8, r.left - c.left - el.offsetWidth - 12) > 8 ? r.left - c.left - el.offsetWidth - 12 : c.width - el.offsetWidth - 8}px`,
                            top: `${Math.max(8, Math.min(r.top - c.top, c.height - el.offsetHeight - 8))}px` });
}
function cvWindow() {                                      // (the form at the left, the cover as it will print at the right)
  $(".cv-layer")?.remove();
  const books = cvBooks(), book = books.includes(CV.book) ? CV.book : books[0];
  $("#app").insertAdjacentHTML("beforeend", `<div class="scrim-layer cv-layer" data-act="cv-scrim"><div class="dialog cv-win" role="dialog" aria-modal="true" aria-label="The cover">
    <div class="cv-whead"><h2 class="dialog-title">The cover</h2>${iconbtn("x", "Close", 'data-act="cv-done"')}</div>
    <div class="cv-wbody">${cvForm(book)}<div class="cv-preview"></div></div>
    <div class="dialog-actions">${btn("Done", "", { kind: "primary", attrs: 'data-act="cv-done"' })}</div></div></div>`);
  cvPreview();
  $(".cv-win input")?.focus();
}
function cvPreview() {                                     // (the window's cover: a page like the builder's, smaller)
  const box = $(".cv-preview");
  if (!box) return;
  const book = $(".cv-win [data-cvin]")?.dataset.book || CV.book;
  box.innerHTML = `<div class="bd-page cv-ppage">${cvCover({ paper: book })}</div>`;
}

// ---------- typing ----------
document.addEventListener("input", ev => {
  const el = ev.target;
  if (el.dataset?.cvin) { cvSet(el.dataset.book, el.dataset.cvin, el.value); return cvRefresh(); }
  if (el.dataset?.cv && el.closest(".cv-editing")) {        // (on the cover itself)
    const cover = el.closest(".cv-cover");
    cvSet(cover.dataset.paper, el.dataset.cv, el.textContent.replace(/\s+/g, " ").trim());
    cvRefresh(cover);
  }
});
document.addEventListener("keydown", ev => {
  if (CV.open == null) return;
  if (ev.key === "Escape") { ev.stopPropagation(); return cvClose(); }
  const f = ev.target.closest?.(".cv-editing [data-cv]");
  if (f && ev.key === "Enter" && f.dataset.cv !== "note") {          // (a line's Enter goes to the next word on the cover)
    ev.preventDefault();
    const all = $$(".cv-editing [data-cv]");
    cvFocus(all[all.indexOf(f) + 1] || all[0]);
  }
}, true);
document.addEventListener("click", ev => {
  if (state.page !== "build") return;
  const t = ev.target.closest("[data-act^='cv-']");
  if (t) switch (t.dataset.act) {
    case "cv-open": return cvOpen(t.dataset.v);
    case "cv-done": return cvClose();
    case "cv-scrim": if (ev.target === t) cvClose(); return;
    case "cv-book": CV.book = t.dataset.v; if (state.lab.cvwhere === "window") return cvWindow(); return bdRedraw();
  }
  const cover = ev.target.closest(".bd-page .cv-cover, .bd-page[data-kind='cover']");
  if (cover && !ev.target.closest(".cv-editing, .cv-layer")) return cvOpen((cover.matches(".cv-cover") ? cover : $(".cv-cover", cover)).dataset.paper);
  if (CV.open != null && !ev.target.closest(".cv-editing, .cv-ptools, .cv-beside, .cv-layer")) cvClose();
});
