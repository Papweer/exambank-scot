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
  fieldOrder: null,                     // every detail in its order, on or off (null: the format's, then the rest of CV_FIELDS)
  fieldOn: null,                        // the details on the cover (null: the format's)
  own: [],                              // the details of the teacher's own naming, {key, label}
  partOrder: {},                        // a cover's paragraphs in their order (none: the format's)
  open: false,                          // the editor open
  adding: false,                        // its field of the teacher's own being named
};
const CV_KEPT = ["words", "names", "off", "fieldOrder", "fieldOn", "own", "partOrder"];
const cvSaved = () => JSON.parse(JSON.stringify(Object.fromEntries(CV_KEPT.map(k => [k, CV[k]]))));   // (kept with a paper)
function cvLoad(saved = {}) {
  Object.assign(CV, { words: { ...CV_WORDS, ...saved.words }, names: { ...saved.names }, off: { ...saved.off }, fieldOrder: saved.fieldOrder || null,
                      fieldOn: saved.fieldOn || null, own: saved.own || [], partOrder: { ...saved.partOrder }, open: false });
}
// Every detail has a place in the order, on or off, so turning one on puts it there (not at the end): by default the
// format's in their order, each of the others after the one before it in CV_FIELDS
function cvFieldOrder() {
  if (CV.fieldOrder) return CV.fieldOrder;
  const out = [...bdFormat().fields];
  let at = 0;
  for (const k of Object.keys(CV_FIELDS)) { const i = out.indexOf(k); if (i >= 0) at = i + 1; else out.splice(at++, 0, k); }
  return out;
}
const cvFieldOn = k => (CV.fieldOn || bdFormat().fields).includes(k);
const cvFieldOf = key => CV_FIELDS[key] ? { key, ...CV_FIELDS[key] } : { key, w: CV_CUSTOM_W, ...CV.own.find(f => f.key === key) };
const cvFields = () => cvFieldOrder().filter(cvFieldOn).map(cvFieldOf);
const cvPartOrder = book => CV.partOrder[book] || bdFormat().cover[book].map(p => p[0]);
const cvOn = (book, part) => !CV.off[`${book}|${part}`];
const cvDef = key => [...bdFormat().two, ...bdFormat().one].find(d => d.key === key);
const CV_PH = { title: "The paper's title", mast: "Beside the level", date: "Date", time: "Time", note: "A note for the candidates", name: "The booklet's name" };

// ---------- a cover, as it prints ----------
function cvField({ key, label, kind, n, w }, edit) {
  const x = edit ? `<button class="cv-fx" data-act="cv-unfield" data-v="${esc(key)}" title="Take away ${esc(label)}" aria-label="Take away ${esc(label)}">${icon("x")}</button>` : "";
  const cells = k => `<i class="cv-cells">${"<i></i>".repeat(k)}</i>`, drag = edit ? ` data-drag="${esc(key)}"` : "";
  if (kind === "date") return `<div class="cv-fld cv-dob"${drag}>${x}<span class="cv-flabel">${esc(label)}</span><div class="cv-dmy">${["Day", "Month", "Year"].map(l => `<div><span>${l}</span>${cells(2)}</div>`).join("")}</div></div>`;
  if (kind === "digits") return `<div class="cv-fld cv-digits"${drag}>${x}<span class="cv-flabel">${esc(label)}</span>${cells(n)}</div>`;
  return `<div class="cv-fld" style="width:${w}px"${drag}>${x}<span class="cv-flabel">${esc(label)}</span><i class="cv-box"></i></div>`;
}
function cvCover(pg, edit = false) {
  const book = pg.cover, F = bdFormat(), def = cvDef(book), L = BD.L, { mcq, written } = paperItems(), where = bdWhere(BD.pagesNow || []);
  const c = { mcq: mcq.length, written: bdMarksOf(written), two: bdTwo(), space: L.space, extra: L.extra, grid: L.space && mcq.length ? where.grid : "", how: where.how,
              sheets: of => L.data || L.rels ? `Reference may be made to ${[L.data && `the data sheet on ${where.data}`, L.rels && `the relationships sheet on ${where.rels}`].filter(Boolean).join(" and to ")}${of ? ` ${of}` : ""}.` : "" };
  const auto = { time: `Time allowed — ${bdDuration(bdTime())}` };   // (printed while no time is given)
  const w = (k, multi = false) => { const v = k === "name" ? CV.names[book] ?? def.name : k === "title" ? BD.title : CV.words[k];
    return `<span class="cv-w${multi ? " cv-multi" : ""}" data-cv="${k}" data-ph="${esc(auto[k] || CV_PH[k])}"${edit ? ` contenteditable="plaintext-only" spellcheck="true"` : ""}>${esc(v || (edit ? "" : auto[k] || ""))}</span>`; };
  const drag = part => edit ? ` data-drag="${part}"` : "";
  const body = cvPartOrder(book).filter(part => cvOn(book, part)).map(part => {
    const text = F.cover[book].find(p => p[0] === part)?.[2];
    if (part === "fields") return `<div class="cv-fields" data-zone="fields"${drag(part)}>${cvFields().map(f => cvField(f, edit)).join("")}${edit ? `<button class="cv-addf" data-act="cv-addmenu" aria-haspopup="true" title="Add a field" aria-label="Add a field">${icon("plus")}</button>` : ""}</div>`;
    const h = text?.(c);
    return h ? `<p data-part="${part}"${drag(part)}>${h}</p>` : "";
  }).join("");
  const official = def.answers && cvOn(book, "official");
  return `<div class="cv-cover${def.answers ? " cv-answers" : ""}" data-cover="${book}">
    ${official ? `<div class="cv-official"><span>FOR OFFICIAL USE</span><i class="cv-obox">${[86.6, 57.9, 28.9, 57.9, 52.1, 54.8].map(w => `<i style="width:${w}px"></i>`).join("")}</i><span class="cv-markl">Mark</span><i class="cv-mark"></i></div>` : ""}
    <div class="cv-badge">${F.level}</div><div class="cv-mast">${w("mast", true)}</div>
    <div class="cv-title">${w("title")}</div><div class="cv-name"><span>${F.subject}</span>${w("name", true)}</div>
    <div class="cv-when">${w("date")}${w("time")}</div>
    <div class="cv-body" data-zone="parts:${book}">${body}${CV.words.note ? `<p class="cv-note">${esc(CV.words.note)}</p>` : ""}</div>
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
  const F = bdFormat(), books = cvBooks();
  const check = (act, v, on, l) => `<label class="check"><input type="checkbox" data-act="${act}" data-v="${esc(v)}" ${on ? "checked" : ""}><span class="box">${icon("check")}</span><span class="check-label">${l}</span></label>`;
  const row = (key, inner, extra = "") => `<div class="cv-row" data-drag="${esc(key)}"><span class="cv-grip" title="Drag to move it">${icon("grip")}</span>${inner}${extra}</div>`;
  const parts = book => cvPartOrder(book).map(part => row(part, check("cv-part", `${book}|${part}`, cvOn(book, part), F.cover[book].find(p => p[0] === part)[1]))).join("");
  const title = b => b === "questions" ? "The question paper's cover" : books.length > 1 ? "The answer booklet's cover" : "On the cover";
  return `${books.includes("answers") ? `<section class="cv-sec"><h3 class="fgroup-title cv-sechead">Details to fill in${CV.adding ? "" : `<button class="bd-link" data-act="cv-newfield">${icon("plus")}Your own</button>`}</h3><div data-zone="fields">
      ${cvFieldOrder().map(k => row(k, check("cv-field", k, cvFieldOn(k), esc(cvFieldOf(k).label)), CV_FIELDS[k] ? "" : iconbtn("trash", "Delete this field", `data-act="cv-delfield" data-v="${esc(k)}"`, "cv-del"))).join("")}</div>
      ${CV.adding ? `<label class="field cv-newf"><input data-cvnew placeholder="Its name, then Enter" aria-label="The new field's name"></label>` : ""}</section>` : ""}
    ${books.map(b => `<section class="cv-sec"><h3 class="fgroup-title">${title(b)}</h3>
      ${cvDef(b).answers ? check("cv-part", `${b}|official`, cvOn(b, "official"), "FOR OFFICIAL USE and Mark boxes") : ""}<div data-zone="parts:${b}">${parts(b)}</div></section>`).join("")}
    <section class="cv-sec"><h3 class="fgroup-title">A note for the candidates</h3><textarea class="cv-text" data-cvnote rows="2" placeholder="Printed under the instructions on ${books.length > 1 ? "both covers" : "the cover"}">${esc(CV.words.note)}</textarea></section>`;
}
function cvOpen() {
  CV.open = true;
  $(".cv-layer")?.remove();
  $("#app").insertAdjacentHTML("beforeend", `<div class="scrim-layer cv-layer" data-act="cv-scrim"><div class="dialog cv-win" role="dialog" aria-modal="true" aria-label="The covers">
    <div class="cv-whead"><h2 class="dialog-title">The covers</h2><p class="hint cv-hint">Click a cover's words (title, the line beside the level, date, time, a booklet's name) to change them; drag a detail or a paragraph, on a cover or in the list, to move it.</p>${iconbtn("x", "Close", 'data-act="cv-done"')}</div>
    <div class="cv-wbody"><aside class="cv-side"></aside><div class="cv-covers"></div></div>
    <div class="dialog-actions">${btn("Reset to Exam", "undo", { attrs: 'data-act="cv-reset"' })}${btn("Done", "", { kind: "primary", attrs: 'data-act="cv-done"' })}</div></div></div>`);
  cvDraw();
}
function cvDraw() {                                        // (the window's covers and list, drawn again after a change)
  const box = $(".cv-covers"), side = $(".cv-side");
  if (!box) return;
  const y = box.scrollTop;
  side.innerHTML = cvSide();
  box.innerHTML = cvBooks().map(b => `<figure class="cv-fig"><div class="bd-page cv-ppage${cvDef(b).answers ? " bd-ab" : ""}">${cvCover({ cover: b }, true)}${cvDef(b).answers ? `<i class="bd-crop tl"></i><i class="bd-crop tr"></i><i class="bd-crop bl"></i><i class="bd-crop br"></i>` : ""}</div>
    <figcaption>${b === "questions" ? "The question paper" : bdTwo() ? "The question and answer booklet" : "The booklet"}</figcaption></figure>`).join("");
  cvSize();
  cvFit();
  box.scrollTop = y;
  $(".cv-newf input")?.focus();
}
// Nothing in the window scrolls (on laptops, tablets either way up and desktops): the list sits beside the covers, in
// as many columns as it needs to fit the height (the covers giving up width to them), or along the foot under them
// (in columns across, the covers above), whichever lets the covers be larger. Past that (a small window) the list
// scrolls beside them; on a phone it sits above the covers and scrolls.
function cvSize() {
  const box = $(".cv-covers"), side = $(".cv-side"), body = box?.parentElement;
  if (!box) return;
  const n = cvBooks().length, cs = getComputedStyle(box), padX = parseFloat(cs.paddingLeft) + parseFloat(cs.paddingRight), padY = parseFloat(cs.paddingTop) + parseFloat(cs.paddingBottom);
  const gaps = (n - 1) * 18, caption = 30;
  const fit = (w, h) => Math.min(1, (w - padX - gaps) / (n * PAGE.w), (h - padY - caption) / PAGE.h);
  const zoom = z => { for (const p of $$(".cv-ppage", box)) p.style.zoom = z; };
  const beside = z => { zoom(z); box.style.width = `${Math.ceil(n * PAGE.w * z + gaps + padX)}px`; };
  const over = () => side.scrollWidth > side.clientWidth + 1;
  side.classList.remove("cv-sidescroll");
  body.classList.remove("cv-under");
  box.style.width = "";
  if (matchMedia("(max-width: 640px)").matches) return zoom(Math.max(.25, fit(body.clientWidth, box.clientHeight)));
  body.classList.add("cv-under");                          // (the list under the covers: how large they could be)
  const under = fit(body.clientWidth, box.clientHeight);
  body.classList.remove("cv-under");
  let z = Math.max(.25, fit(body.clientWidth - 18 - 188, box.clientHeight));   // (beside them, the list a column at least)
  beside(z);
  while (over() && z > Math.max(.4, under)) beside(z = Math.max(.4, under, z - .02));
  if (!over() && z >= under) return;
  if (under >= .3) { box.style.width = ""; body.classList.add("cv-under"); return zoom(under); }
  side.classList.add("cv-sidescroll");
}
addEventListener("resize", () => { if (CV.open) { cvSize(); cvFit(); } });
function cvClose() { CV.open = false; CV.adding = false; $(".cv-layer")?.remove(); bdRedraw(); }
function cvAddMenu(anchor) {                               // (the details not on the cover yet, to add one)
  openPop(anchor, `<div class="pop-list">${cvFieldOrder().filter(k => !cvFieldOn(k)).map(k => `<button class="pop-item" data-act="cv-addfield" data-v="${esc(k)}"><span class="pi-main"><b>${esc(cvFieldOf(k).label)}</b></span></button>`).join("")}
    <button class="pop-item pop-sep" data-act="cv-newfield"><span class="pi-main"><b>One of your own…</b></span></button></div>`, "list-pop");
}
function cvTurn(key, on) {                                 // (a detail on or off: it keeps its place in the order)
  const now = CV.fieldOn || bdFormat().fields;
  CV.fieldOn = on ? [...new Set([...now, key])] : now.filter(k => k !== key);
  cvDraw(); cvRefresh();
}

// ---------- dragging a detail or a paragraph (on a cover or in the list) to a new place in its order: it follows the
// pointer and the rest slide to where they would be if it were let go, on the cover and in the list at once; letting
// go keeps it there, Escape puts it back ----------
let cvDragging = null;
const cvZoomOf = el => parseFloat(el.closest(".cv-ppage")?.style.zoom) || 1;      // (the covers in the window are zoomed)
const cvItems = zone => [...zone.children].filter(el => el.dataset.drag != null);
const cvZones = name => $$(`.cv-win [data-zone="${name}"]`);                       // (an order's places: the list's and a cover's)
const cvOrderOf = name => name === "fields" ? cvFieldOrder() : cvPartOrder(name.split(":")[1]);
function cvSetOrder(name, order) { if (name === "fields") CV.fieldOrder = order; else CV.partOrder = { ...CV.partOrder, [name.split(":")[1]]: order }; }
function cvFlip(name, order) {                             // (every place of an order put in it, each item sliding from where it was; -> where each now sits)
  const zones = cvZones(name), cover = zones.find(z => z.classList.contains("cv-fields"));
  const els = [...zones.flatMap(cvItems), ...(cover ? cvItems(cover.parentElement).filter(el => el !== cover) : [])].filter(el => el !== cvDragging?.item);
  const first = new Map(els.map(el => [el, el.getBoundingClientRect()]));
  for (const el of els) Object.assign(el.style, { transition: "none", transform: "" });
  for (const zone of zones) {
    const items = cvItems(zone), anchor = items[items.length - 1]?.nextSibling ?? null;
    items.sort((a, b) => order.indexOf(a.dataset.drag) - order.indexOf(b.dataset.drag)).forEach(el => zone.insertBefore(el, anchor));
  }
  cvFit();                                                 // (a cover tightened or loosened as it would be, sliding too)
  const last = new Map(els.map(el => [el, el.getBoundingClientRect()]));
  const moved = els.filter(el => { const a = first.get(el), b = last.get(el), z = cvZoomOf(el), dx = (a.left - b.left) / z, dy = (a.top - b.top) / z;
    if (Math.abs(dx) < .5 && Math.abs(dy) < .5) return false;
    el.style.transform = `translate(${dx}px, ${dy}px)`;
    return true; });
  if (moved.length) {
    void document.body.offsetWidth;
    for (const el of moved) Object.assign(el.style, { transition: "transform .18s cubic-bezier(.2, .7, .3, 1)", transform: "" });
  }
  return last;
}
function cvDragStart() {
  const d = cvDragging;
  d.on = true;
  d.zoneEl = d.item.parentElement;
  d.z = cvZoomOf(d.item);
  d.from = [...cvOrderOf(d.zone)];
  d.r0 = d.item.getBoundingClientRect();
  d.item.classList.add("cv-dragged");
  for (const el of $$(`.cv-win [data-drag="${CSS.escape(d.key)}"]`)) if (el !== d.item && cvZones(d.zone).includes(el.parentElement)) el.classList.add("cv-twin");
  document.body.classList.add("cv-dragbody");
  cvDragMeasure();
}
function cvDragMeasure(last = new Map()) {                 // (where everything sits now, the dragged item at its place; not where they are sliding)
  const d = cvDragging;
  d.item.style.transform = "";
  d.rest = cvItems(d.zoneEl).filter(el => el !== d.item).map(el => ({ el, r: last.get(el) || el.getBoundingClientRect() }));
  d.at = d.item.getBoundingClientRect();
}
function cvDragFollow(x, y) {                              // (the dragged item under the pointer, wherever its place now is)
  const d = cvDragging;
  d.item.style.transform = `translate(${(x - d.x - (d.at.left - d.r0.left)) / d.z}px, ${(y - d.y - (d.at.top - d.r0.top)) / d.z}px)`;
}
function cvDragMove(x, y) {
  const d = cvDragging;
  let near = null, best = Infinity;                        // (the item nearest the pointer, where it sits: the list may run in columns;
  for (const it of [{ el: d.item, r: d.at }, ...d.rest]) {  //  nearest the dragged item's own place, it stays: no flicking back and forth)
    const { r } = it, dx = Math.max(r.left - x, 0, x - r.right), dy = Math.max(r.top - y, 0, y - r.bottom);
    if (dx * dx + dy * dy < best) { best = dx * dx + dy * dy; near = it; }
  }
  if (near && near.el !== d.item) {
    const { el, r } = near, across = d.zoneEl.classList.contains("cv-fields") && y >= r.top && y <= r.bottom;   // (the cover's details run across)
    const after = across ? x > r.left + r.width / 2 : y > r.top + r.height / 2;
    const order = cvOrderOf(d.zone).filter(k => k !== d.key);
    order.splice(order.indexOf(el.dataset.drag) + (after ? 1 : 0), 0, d.key);
    if (order.join("\n") !== cvOrderOf(d.zone).join("\n")) { cvSetOrder(d.zone, order); cvDragMeasure(cvFlip(d.zone, order)); }
  }
  cvDragFollow(x, y);
}
function cvDragEnd(keep) {
  const d = cvDragging;
  cvDragging = null;
  if (!d?.on) return;
  document.body.classList.remove("cv-dragbody");
  cvSuppress = true;                                       // (the click a drag may end with does not tick its box;
  setTimeout(() => { cvSuppress = false; });               // one comes straight after, or not at all)
  d.item.classList.remove("cv-dragged");
  if (keep) Object.assign(d.item.style, { transition: "transform .18s cubic-bezier(.2, .7, .3, 1)", transform: "" });   // (it settles into its place)
  else { cvSetOrder(d.zone, d.from); cvFlip(d.zone, d.from); }              // (all of it back, the dragged item too)
  setTimeout(() => { if (!cvDragging && CV.open) { cvDraw(); cvRefresh(); } }, 200);
}
document.addEventListener("pointerdown", ev => {
  const item = ev.target.closest(".cv-win [data-drag]");
  if (!item || ev.button || cvDragging || (ev.target.closest("button, input, [contenteditable], .cv-fx") && !ev.target.closest(".cv-grip"))) return;
  if (item.classList.contains("cv-row") && !ev.target.closest(".cv-grip, .check-label")) return;
  cvDragging = { item, key: item.dataset.drag, zone: item.parentElement.closest("[data-zone]").dataset.zone, x: ev.clientX, y: ev.clientY, pid: ev.pointerId, on: false };
});
document.addEventListener("pointermove", ev => {
  const d = cvDragging;
  if (!d || ev.pointerId !== d.pid) return;
  if (!d.on) { if (Math.hypot(ev.clientX - d.x, ev.clientY - d.y) < 4) return; cvDragStart(); }
  ev.preventDefault();
  cvDragMove(ev.clientX, ev.clientY);
});
document.addEventListener("pointerup", ev => { if (cvDragging && ev.pointerId === cvDragging.pid) cvDragEnd(true); else if (cvDragging && !cvDragging.on) cvDragging = null; });
document.addEventListener("pointercancel", () => cvDragEnd(false));
let cvSuppress = false;
document.addEventListener("click", ev => { if (cvSuppress) { cvSuppress = false; if (ev.target.closest(".cv-win")) { ev.preventDefault(); ev.stopPropagation(); } } }, true);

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
  if (!CV.open) {                                          // (a cover in the booklets, focused: Enter or Space opens the editor)
    if ((ev.key === "Enter" || ev.key === " ") && ev.target.matches?.(".bd-page[data-kind='cover']")) { ev.preventDefault(); cvOpen(); }
    return;
  }
  if (ev.key === "Escape" && cvDragging?.on) { ev.stopPropagation(); return cvDragEnd(false); }
  if (ev.key === "Escape" && !$(".pop-layer")) { ev.stopPropagation(); return cvClose(); }
  const f = ev.target.closest?.(".cv-win [data-cv]");
  if (f && ev.key === "Enter" && !f.classList.contains("cv-multi")) { ev.preventDefault(); f.blur(); }
  if (ev.target.dataset?.cvnew != null && ev.key === "Enter") {         // (the field of the teacher's own, named)
    ev.preventDefault();
    const label = ev.target.value.trim();
    CV.adding = false;
    if (label) { const key = `own-${Date.now()}`; CV.own = [...CV.own, { key, label }]; CV.fieldOrder = [...cvFieldOrder(), key]; return cvTurn(key, true); }
    cvDraw();
  }
}, true);
document.addEventListener("change", ev => {
  const t = ev.target;
  if (t.dataset?.act === "cv-part") { const k = t.dataset.v; if (t.checked) delete CV.off[k]; else CV.off[k] = true; cvDraw(); return cvRefresh(); }
  if (t.dataset?.act === "cv-field") return cvTurn(t.dataset.v, t.checked);
});
document.addEventListener("click", ev => {
  if (state.page !== "build") return;
  const t = ev.target.closest("[data-act^='cv-']");
  if (t && t.type !== "checkbox") switch (t.dataset.act) {
    case "cv-open": return cvOpen();
    case "cv-done": return cvClose();
    case "cv-scrim": if (ev.target === t) cvClose(); return;
    case "cv-addmenu": return cvAddMenu(t);
    case "cv-addfield": closePop(); return cvTurn(t.dataset.v, true);
    case "cv-unfield": return cvTurn(t.dataset.v, false);
    case "cv-delfield": CV.own = CV.own.filter(f => f.key !== t.dataset.v); CV.fieldOrder = cvFieldOrder().filter(k => k !== t.dataset.v); return cvTurn(t.dataset.v, false);
    case "cv-newfield": closePop(); CV.adding = true; return cvDraw();
    case "cv-reset": cvLoad({ words: CV_WORDS }); CV.open = true; cvDraw(); return cvRefresh();
  }
  const cover = ev.target.closest(".bd-page[data-kind='cover']");
  if (cover && !ev.target.closest(".cv-layer")) return cvOpen();
});
