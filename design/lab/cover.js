// The covers (round 8): each booklet's cover drawn as the SQA's (measured from shared/booklet_reference/; without its
// logo, barcodes or "National Qualifications"), from the course's format (formats.js): the level's block, the line
// beside it, a rule, the paper's title (where the SQA prints its code) and the subject with the booklet's name, the
// date and time, a rule; then the question paper's directions, or the answer booklet's FOR OFFICIAL USE and Mark boxes,
// the details a candidate fills in, the total marks, each section and the instructions, with the paper's own page
// numbers. Clicking a cover (or Edit the covers under Pages) opens the cover editor: a window with both covers, whose
// words are changed where they are printed (the title, the line beside the level, the date, the time, a booklet's
// name), with a list beside them to add or take away the details to fill in (name, date of birth, candidate number and
// the rest, or one of the teacher's own; a detail's × on the cover takes it away too), to leave out the boxes or any
// paragraph, and for a note to the candidates. Classes start cv-.

const CV_WORDS = { mast: "Practice paper", date: "", time: "", note: "" };
const CV = {
  words: { ...CV_WORDS },               // the covers' words, the same on both (the title is the paper's name, BD.title)
  names: {},                            // a booklet's name where it is not the format's
  off: {},                              // the parts left out, "<booklet>|<part>" (and "answers|official")
  fields: null,                         // the details to fill in, [key or {key, label}]; null: the format's
  open: false,                          // the editor open
  adding: false,                        // its field of the teacher's own being named
};
const cvSaved = () => JSON.parse(JSON.stringify({ words: CV.words, names: CV.names, off: CV.off, fields: CV.fields }));   // (kept with a paper)
function cvLoad(saved) { Object.assign(CV, { words: { ...CV_WORDS, ...saved?.words }, names: { ...saved?.names }, off: { ...saved?.off }, fields: saved?.fields ? [...saved.fields] : null, open: false }); }
const cvList = () => CV.fields || bdFormat().fields;
const cvFields = () => cvList().map(f => typeof f === "string" ? { key: f, ...CV_FIELDS[f] } : { w: CV_CUSTOM_W, ...f });
const cvOn = (book, part) => !CV.off[`${book}|${part}`];
const cvDef = key => [...bdFormat().two, ...bdFormat().one].find(d => d.key === key);
const CV_PH = { title: "The paper's title", mast: "Beside the level", date: "Date", time: "Time", note: "A note for the candidates", name: "The booklet's name" };

// ---------- a cover, as it prints ----------
function cvField({ key, label, kind, n, w }, edit) {
  const x = edit ? `<button class="cv-fx" data-act="cv-unfield" data-v="${esc(key)}" title="Take away ${esc(label)}" aria-label="Take away ${esc(label)}">${icon("x")}</button>` : "";
  const cells = k => `<i class="cv-cells">${"<i></i>".repeat(k)}</i>`;
  if (kind === "date") return `<div class="cv-fld cv-dob">${x}<span class="cv-flabel">${esc(label)}</span><div class="cv-dmy">${["Day", "Month", "Year"].map(l => `<div><span>${l}</span>${cells(2)}</div>`).join("")}</div></div>`;
  if (kind === "digits") return `<div class="cv-fld cv-digits">${x}<span class="cv-flabel">${esc(label)}</span>${cells(n)}</div>`;
  return `<div class="cv-fld" style="width:${w}px">${x}<span class="cv-flabel">${esc(label)}</span><i class="cv-box"></i></div>`;
}
function cvCover(pg, edit = false) {
  const book = pg.cover, F = bdFormat(), def = cvDef(book), L = BD.L, { mcq, written } = paperItems(), where = bdWhere(BD.pagesNow || []);
  const c = { mcq: mcq.length, written: bdMarksOf(written), two: bdTwo(), space: L.space, extra: L.extra, grid: L.space && mcq.length ? where.grid : "", how: where.how,
              sheets: of => L.data || L.rels ? `Reference may be made to ${[L.data && `the data sheet on ${where.data}`, L.rels && `the relationships sheet on ${where.rels}`].filter(Boolean).join(" and to ")}${of ? ` ${of}` : ""}.` : "" };
  const auto = { time: `Time allowed — ${bdDuration(bdTime())}` };   // (printed while no time is given)
  const w = (k, multi = false) => { const v = k === "name" ? CV.names[book] ?? def.name : k === "title" ? BD.title : CV.words[k];
    return `<span class="cv-w${multi ? " cv-multi" : ""}" data-cv="${k}" data-ph="${esc(auto[k] || CV_PH[k])}"${edit ? ` contenteditable="plaintext-only" spellcheck="true"` : ""}>${esc(v || (edit ? "" : auto[k] || ""))}</span>`; };
  const body = F.cover[book].filter(([part]) => cvOn(book, part)).map(([part, , text]) => {
    if (part === "fields") return `<div class="cv-fields">${cvFields().map(f => cvField(f, edit)).join("")}${edit ? `<button class="cv-addf" data-act="cv-addmenu" aria-haspopup="true" title="Add a field" aria-label="Add a field">${icon("plus")}</button>` : ""}</div>`;
    const h = text(c);
    return h ? `<p data-part="${part}">${h}</p>` : "";
  }).join("");
  const official = def.answers && cvOn(book, "official");
  return `<div class="cv-cover${def.answers ? " cv-answers" : ""}" data-cover="${book}">
    ${official ? `<div class="cv-official"><span>FOR OFFICIAL USE</span><i class="cv-obox">${[86.6, 57.9, 28.9, 57.9, 52.1, 54.8].map(w => `<i style="width:${w}px"></i>`).join("")}</i><span class="cv-markl">Mark</span><i class="cv-mark"></i></div>` : ""}
    <div class="cv-badge">${F.level}</div><div class="cv-mast">${w("mast", true)}</div>
    <div class="cv-title">${w("title")}</div><div class="cv-name"><span>${F.subject}</span>${w("name", true)}</div>
    <div class="cv-when">${w("date")}${w("time")}</div>
    <div class="cv-body">${body}${CV.words.note ? `<p class="cv-note">${esc(CV.words.note)}</p>` : ""}</div>
    <div class="bd-notice">${esc(F.notice)}</div></div>`;
}
// A cover's text fits above its foot (770 pt): where more details or a note would run past it, its spacing tightens,
// its type gets a little smaller, then its boxes shorter (as a typesetter would); past that the editor says it is full
function cvFit() {
  const over = cover => { const c = cover.getBoundingClientRect(), b = $(".cv-body", cover).getBoundingClientRect(); return c.height && b.bottom > c.top + c.height * 770 / PAGE.h; };
  for (const cover of $$(".cv-cover")) {
    cover.classList.remove("cv-tight1", "cv-tight2", "cv-tight3");
    for (const step of ["cv-tight1", "cv-tight2", "cv-tight3"]) { if (!over(cover)) break; cover.classList.add(step); }
    const cap = cover.closest(".cv-fig")?.querySelector("figcaption");
    if (cap) cap.querySelector(".cv-full")?.remove(), over(cover) && cap.insertAdjacentHTML("beforeend", `<span class="cv-full"> · too full for its page: take a detail or a paragraph away</span>`);
  }
}
function cvRefresh(keep) {                                 // (the covers drawn again; the one being typed on kept)
  for (const el of $$(".bd-page .cv-cover")) if (!el.closest(".cv-win")) el.outerHTML = cvCover({ cover: el.dataset.cover });
  for (const el of $$(".cv-win .cv-cover")) if (el !== keep) el.outerHTML = cvCover({ cover: el.dataset.cover }, true);
  const name = $(".bd-pname b");
  if (name) name.textContent = BD.title;
  cvFit();
}

// ---------- the cover editor: both covers, and the list of what is on them ----------
const cvBooks = () => (bdTwo() ? bdFormat().two : bdFormat().one).map(d => d.key);
const cvEditLink = () => BD.L.cover && paperItems().all.length ? `<button class="bd-link cv-editlink" data-act="cv-open">Edit the covers</button>` : "";
function cvSide() {
  const F = bdFormat(), have = new Set(cvFields().map(f => f.key)), books = cvBooks();
  const check = (act, v, on, l) => `<label class="check"><input type="checkbox" data-act="${act}" data-v="${esc(v)}" ${on ? "checked" : ""}><span class="box">${icon("check")}</span><span class="check-label">${l}</span></label>`;
  const own = cvFields().filter(f => !CV_FIELDS[f.key]);
  const parts = book => F.cover[book].filter(([part]) => part !== "fields").map(([part, l]) => check("cv-part", `${book}|${part}`, cvOn(book, part), l)).join("");
  const title = b => b === "questions" ? "The question paper's cover" : books.length > 1 ? "The answer booklet's cover" : "On the cover";
  return `<p class="hint">Click the words on a cover to change them: the title, the line beside the level, the date and time, a booklet's name.</p>
    ${books.includes("answers") ? `<section class="cv-sec"><h3 class="fgroup-title">Details to fill in</h3>
      ${Object.entries(CV_FIELDS).map(([k, f]) => check("cv-field", k, have.has(k), f.label)).join("")}
      ${own.map(f => check("cv-field", f.key, true, esc(f.label))).join("")}
      ${CV.adding ? `<label class="field cv-newf"><input data-cvnew placeholder="Its name, then Enter" aria-label="The new field's name"></label>` : `<button class="bd-link cv-ownbtn" data-act="cv-newfield">One of your own</button>`}</section>` : ""}
    ${books.map(b => `<section class="cv-sec"><h3 class="fgroup-title">${title(b)}</h3>
      ${cvDef(b).answers ? check("cv-part", `${b}|official`, cvOn(b, "official"), "FOR OFFICIAL USE and Mark boxes") : ""}${parts(b)}</section>`).join("")}
    <section class="cv-sec"><h3 class="fgroup-title">A note for the candidates</h3><textarea class="cv-text" data-cvnote rows="3" placeholder="Printed under the instructions on ${books.length > 1 ? "both covers" : "the cover"}">${esc(CV.words.note)}</textarea></section>
    <button class="bd-link" data-act="cv-reset">Put the covers back as the exam's</button>`;
}
function cvOpen() {
  CV.open = true;
  $(".cv-layer")?.remove();
  $("#app").insertAdjacentHTML("beforeend", `<div class="scrim-layer cv-layer" data-act="cv-scrim"><div class="dialog cv-win" role="dialog" aria-modal="true" aria-label="The covers">
    <div class="cv-whead"><h2 class="dialog-title">The covers</h2>${iconbtn("x", "Close", 'data-act="cv-done"')}</div>
    <div class="cv-wbody"><aside class="cv-side"></aside><div class="cv-covers"></div></div>
    <div class="dialog-actions">${btn("Done", "", { kind: "primary", attrs: 'data-act="cv-done"' })}</div></div></div>`);
  cvDraw();
}
function cvDraw() {                                        // (the window's covers and list, drawn again after a change)
  const box = $(".cv-covers"), side = $(".cv-side");
  if (!box) return;
  const y = box.scrollTop;
  side.innerHTML = cvSide();
  box.innerHTML = cvBooks().map(b => `<figure class="cv-fig"><div class="bd-page cv-ppage${cvDef(b).answers ? " bd-ab" : ""}">${cvCover({ cover: b }, true)}${cvDef(b).answers ? `<i class="bd-crop tl"></i><i class="bd-crop tr"></i><i class="bd-crop bl"></i><i class="bd-crop br"></i>` : ""}</div>
    <figcaption>${b === "questions" ? "The question paper" : bdTwo() ? "The question and answer booklet" : "The booklet"}</figcaption></figure>`).join("");
  const n = cvBooks().length, z = Math.max(.4, Math.min(1, (box.clientWidth - 34 - (n - 1) * 18) / (n * PAGE.w)));   // (both covers in the width)
  for (const p of $$(".cv-ppage", box)) p.style.zoom = z;
  cvFit();
  box.scrollTop = y;
  $(".cv-newf input")?.focus();
}
function cvClose() { CV.open = false; CV.adding = false; $(".cv-layer")?.remove(); bdRedraw(); }
function cvAddMenu(anchor) {                               // (the details not on the cover yet, to add one)
  const have = new Set(cvFields().map(f => f.key));
  openPop(anchor, `<div class="pop-list">${Object.entries(CV_FIELDS).filter(([k]) => !have.has(k)).map(([k, f]) => `<button class="pop-item" data-act="cv-addfield" data-v="${k}"><span class="pi-main"><b>${esc(f.label)}</b></span></button>`).join("")}
    <button class="pop-item pop-sep" data-act="cv-newfield"><span class="pi-main"><b>One of your own…</b></span></button></div>`, "list-pop");
}
function cvSetFields(list) { CV.fields = list; cvDraw(); cvRefresh(); }
const cvKey = f => typeof f === "string" ? f : f.key;

// ---------- typing, ticking, adding and taking away ----------
document.addEventListener("input", ev => {
  const el = ev.target;
  if (el.dataset?.cvnote != null) { CV.words.note = el.value; return cvRefresh(); }
  if (!el.dataset?.cv || !el.closest(".cv-win")) return;
  const v = el.textContent.replace(/[ \t]+/g, " ").trim(), cover = el.closest(".cv-cover");
  if (el.dataset.cv === "title") BD.title = v || "Untitled paper";
  else if (el.dataset.cv === "name") CV.names[cover.dataset.cover] = v;
  else CV.words[el.dataset.cv] = v;
  cvRefresh(cover);
});
document.addEventListener("keydown", ev => {
  if (!CV.open) return;
  if (ev.key === "Escape" && !$(".pop-layer")) { ev.stopPropagation(); return cvClose(); }
  const f = ev.target.closest?.(".cv-win [data-cv]");
  if (f && ev.key === "Enter" && !f.classList.contains("cv-multi")) { ev.preventDefault(); f.blur(); }
  if (ev.target.dataset?.cvnew != null && ev.key === "Enter") {         // (the field of the teacher's own, named)
    ev.preventDefault();
    const label = ev.target.value.trim();
    CV.adding = false;
    if (label) return cvSetFields([...cvList(), { key: `own-${Date.now()}`, label }]);
    cvDraw();
  }
}, true);
document.addEventListener("change", ev => {
  const t = ev.target;
  if (t.dataset?.act === "cv-part") { const k = t.dataset.v; if (t.checked) delete CV.off[k]; else CV.off[k] = true; cvDraw(); return cvRefresh(); }
  if (t.dataset?.act === "cv-field") {
    if (t.checked && !cvList().some(f => cvKey(f) === t.dataset.v)) return cvSetFields([...cvList(), t.dataset.v]);
    if (!t.checked) return cvSetFields(cvList().filter(f => cvKey(f) !== t.dataset.v));
  }
});
document.addEventListener("click", ev => {
  if (state.page !== "build") return;
  const t = ev.target.closest("[data-act^='cv-']");
  if (t && t.type !== "checkbox") switch (t.dataset.act) {
    case "cv-open": return cvOpen();
    case "cv-done": return cvClose();
    case "cv-scrim": if (ev.target === t) cvClose(); return;
    case "cv-addmenu": return cvAddMenu(t);
    case "cv-addfield": closePop(); return cvSetFields([...cvList(), t.dataset.v]);
    case "cv-unfield": return cvSetFields(cvList().filter(f => cvKey(f) !== t.dataset.v));
    case "cv-newfield": closePop(); CV.adding = true; return cvDraw();
    case "cv-reset": Object.assign(CV, { words: { ...CV_WORDS }, names: {}, off: {}, fields: null }); cvDraw(); return cvRefresh();
  }
  const cover = ev.target.closest(".bd-page[data-kind='cover']");
  if (cover && !ev.target.closest(".cv-layer")) return cvOpen();
});
