// The covers (round 8): each booklet's cover drawn as the SQA's (measured from shared/booklet_reference/; without its
// logo, barcodes or "National Qualifications"), from the course's format (formats.js): the level's block, the line
// beside it, a rule, the paper's title (where the SQA prints its code) and the subject with the booklet's name, the
// date and time, a rule; then the question paper's directions, or the answer booklet's FOR OFFICIAL USE and Mark boxes,
// the details a candidate fills in, the total marks, each section and the instructions, with the paper's own page
// numbers. Clicking a cover (or Edit the covers under Pages) opens the cover editor: a window with both covers, whose
// words are changed where they are printed (the title, the line beside the level, the date, the time, a booklet's
// name), with a list to add or take away the details to fill in (name, date of birth, candidate number and the rest,
// or one of the teacher's own; a detail's × on the cover takes it away too), to leave out the boxes or any paragraph,
// and to add paragraphs of the teacher's own (typed on the cover). Where the list sits is a lab option (cvlist):
// columns beside the covers, tabs beside them, menus over each cover, or none: all of it done on the covers, where a
// click selects a paragraph, a detail or the official boxes and a toolbar over it moves or hides it, and + Add under
// a cover's paragraphs puts on it what is not there. Classes start cv-.

const CV_WORDS = { mast: "Practice paper", date: "", time: "" };
const CV = {
  words: { ...CV_WORDS },               // the covers' words, the same on both (the title is the paper's name, BD.title)
  names: {},                            // a booklet's name where it is not the format's
  off: {},                              // the parts left out, "<booklet>|<part>" (and "answers|official")
  fieldOrder: null,                     // every detail in its order, on or off (null: the format's, then the rest of CV_FIELDS)
  fieldOn: null,                        // the details on the cover (null: the format's)
  own: [],                              // the details of the teacher's own naming, {key, label}
  partOrder: {},                        // a cover's paragraphs in their order (none: the format's), with the teacher's own
  texts: {},                            // the teacher's own paragraphs, key ("text-…") -> its words
  open: false,                          // the editor open
  adding: false,                        // its field of the teacher's own being named
  tab: null, menu: null,                // the list's tab, or the menu open over a cover (as the layout has them)
  sel: null,                            // on the covers (no list): what is selected, {book, key, kind: part | field | official}
};
const CV_KEPT = ["words", "names", "off", "fieldOrder", "fieldOn", "own", "partOrder", "texts"];
const cvSaved = () => JSON.parse(JSON.stringify(Object.fromEntries(CV_KEPT.map(k => [k, CV[k]]))));   // (kept with a paper)
function cvLoad(saved = {}) {
  Object.assign(CV, { words: { ...CV_WORDS, ...saved.words }, names: { ...saved.names }, off: { ...saved.off }, fieldOrder: saved.fieldOrder || null,
                      fieldOn: saved.fieldOn || null, own: saved.own || [], partOrder: { ...saved.partOrder }, texts: { ...saved.texts }, open: false, menu: null, sel: null });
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
const cvOwnText = part => part.startsWith("text-");
const cvPartLabel = (book, part) => bdFormat().cover[book].find(p => p[0] === part)?.[1]
  ?? (CV.texts[part]?.trim() ? `“${CV.texts[part].trim().replace(/\s+/g, " ").slice(0, 40)}${CV.texts[part].trim().length > 40 ? "…" : ""}”` : "Your own text");
const cvMode = () => state.lab.cvlist || "beside";        // (where the list sits: a lab option)
const CV_PH = { title: "The paper's title", mast: "Beside the level", date: "Date", time: "Time", name: "The booklet's name" };

// ---------- a cover, as it prints ----------
function cvField({ key, label, kind, n, w }, edit) {
  const x = edit && cvMode() !== "oncover" ? `<button class="cv-fx" data-act="cv-unfield" data-v="${esc(key)}" title="Take away ${esc(label)}" aria-label="Take away ${esc(label)}">${icon("x")}</button>` : "";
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
  const drag = part => edit ? ` data-drag="${part}"` : "", onCover = edit && cvMode() === "oncover";
  const body = cvPartOrder(book).filter(part => cvOn(book, part)).map(part => {
    if (part === "fields") return `<div class="cv-fields" data-zone="fields" data-part="fields"${drag(part)}>${cvFields().map(f => cvField(f, edit)).join("")}${edit && !onCover ? `<button class="cv-addf" data-act="cv-addmenu" aria-haspopup="true" title="Add a field" aria-label="Add a field">${icon("plus")}</button>` : ""}</div>`;
    if (cvOwnText(part)) return edit                       // (the teacher's own: typed where it prints; moved by its grip)
      ? `<p class="cv-owntext" data-part="${part}"${drag(part)}><span class="cv-grip cv-pgrip" title="Drag to move it">${icon("grip")}</span><span class="cv-w cv-multi" data-cv="text:${part}" data-ph="Your own words" contenteditable="plaintext-only" spellcheck="true">${esc(CV.texts[part] || "")}</span></p>`
      : CV.texts[part]?.trim() ? `<p class="cv-owntext" data-part="${part}">${esc(CV.texts[part].trim())}</p>` : "";
    const h = F.cover[book].find(p => p[0] === part)?.[2]?.(c);
    return h ? `<p data-part="${part}"${drag(part)}>${h}</p>` : "";
  }).join("") + (onCover ? `<div class="cv-addprow"><button class="cv-addchip" data-act="cv-addpmenu" data-v="${book}" aria-haspopup="true">${icon("plus")}Add</button></div>` : "");
  const official = def.answers && cvOn(book, "official");
  return `<div class="cv-cover${def.answers ? " cv-answers" : ""}" data-cover="${book}">
    ${official ? `<div class="cv-official"><span>FOR OFFICIAL USE</span><i class="cv-obox">${[86.6, 57.9, 28.9, 57.9, 52.1, 54.8].map(w => `<i style="width:${w}px"></i>`).join("")}</i><span class="cv-markl">Mark</span><i class="cv-mark"></i>${onCover ? `<i class="cv-ohit"></i><i class="cv-ohit cv-ohit2"></i>` : ""}</div>` : ""}
    <div class="cv-badge">${F.level}</div><div class="cv-mast">${w("mast", true)}</div>
    <div class="cv-title">${w("title")}</div><div class="cv-name"><span>${F.subject}</span>${w("name", true)}</div>
    <div class="cv-when">${w("date")}${w("time")}</div>
    <div class="cv-body" data-zone="parts:${book}">${body}</div>
    <div class="bd-notice">${esc(F.notice)}</div></div>`;
}
// A cover's text fits above its foot (770 pt): where more details or paragraphs would run past it, its spacing tightens,
// its type gets a little smaller, then its boxes shorter (as a typesetter would); past that the editor says it is full
function cvFit() {
  const over = cover => { const c = cover.getBoundingClientRect(), b = $(".cv-body", cover).getBoundingClientRect(); return c.height && b.bottom > c.top + c.height * 770 / PAGE.h; };
  for (const cover of $$(".cv-cover")) {
    cover.classList.remove("cv-tight1", "cv-tight2", "cv-tight3");
    for (const step of ["cv-tight1", "cv-tight2", "cv-tight3"]) { if (!over(cover)) break; cover.classList.add(step); }
    const fig = cover.closest(".cv-fig");                   // (in the editor, said over the page's foot)
    if (fig) fig.querySelector(".cv-full")?.remove(), over(cover) && fig.insertAdjacentHTML("beforeend", `<span class="cv-full">Too full for its page: take a detail or a paragraph away</span>`);
  }
}
function cvRefresh(keep) {                                 // (the covers drawn again; the one being typed on kept)
  for (const el of $$(".cv-win .cv-cover")) if (el !== keep) el.outerHTML = cvCover({ cover: el.dataset.cover }, true);
  cvRefreshBooklets();
  cvSelShow();
}
function cvRefreshBooklets() {                             // (the covers in the booklets, behind the window)
  for (const el of $$(".bd-page .cv-cover")) if (!el.closest(".cv-win")) el.outerHTML = cvCover({ cover: el.dataset.cover });
  const name = $(".bd-pname b");
  if (name) name.textContent = BD.title;
  cvFit();
}

// ---------- the cover editor: both covers, and the list of what is on them ----------
const cvBooks = () => (bdTwo() ? bdFormat().two : bdFormat().one).map(d => d.key);
const cvEditLink = () => BD.L.cover && paperItems().all.length ? `<button class="bd-link cv-editlink" data-act="cv-open">Edit the covers</button>` : "";
function cvSections() {                                    // (what the list holds: the details, then each cover's paragraphs)
  const books = cvBooks(), out = [];
  const check = (act, v, on, l) => `<label class="check"><input type="checkbox" data-act="${act}" data-v="${esc(v)}" ${on ? "checked" : ""}><span class="box">${icon("check")}</span><span class="check-label">${l}</span></label>`;
  const row = (key, inner, extra = "") => `<div class="cv-row" data-drag="${esc(key)}"><span class="cv-grip" title="Drag to move it">${icon("grip")}</span>${inner}${extra}</div>`;
  const add = (act, v, l) => `<button class="bd-link" data-act="${act}"${v ? ` data-v="${v}"` : ""}>${icon("plus")}${l}</button>`;
  if (books.includes("answers")) out.push({ id: "fields", title: "Details to fill in", short: "Details", add: CV.adding ? "" : add("cv-newfield", "", "Your own"),
    html: `<div data-zone="fields">${cvFieldOrder().map(k => row(k, check("cv-field", k, cvFieldOn(k), esc(cvFieldOf(k).label)), CV_FIELDS[k] ? "" : iconbtn("trash", "Delete this field", `data-act="cv-delfield" data-v="${esc(k)}"`, "cv-del"))).join("")}</div>
      ${CV.adding ? `<label class="field cv-newf"><input data-cvnew placeholder="Its name, then Enter" aria-label="The new field's name"></label>` : ""}` });
  for (const b of books) out.push({ id: b, title: b === "questions" ? "The question paper's cover" : books.length > 1 ? "The answer booklet's cover" : "On the cover",
    short: b === "questions" ? "Question paper" : books.length > 1 ? "Answer booklet" : "Cover", add: add("cv-newtext", b, "Your own text"),
    html: `${cvDef(b).answers ? check("cv-part", `${b}|official`, cvOn(b, "official"), "FOR OFFICIAL USE and Mark boxes") : ""}<div data-zone="parts:${b}">${cvPartOrder(b).map(p =>
      row(p, check("cv-part", `${b}|${p}`, cvOn(b, p), esc(cvPartLabel(b, p))), cvOwnText(p) ? iconbtn("trash", "Delete this text", `data-act="cv-deltext" data-v="${esc(`${b}|${p}`)}"`, "cv-del") : "")).join("")}</div>` });
  return out;
}
const cvSecHtml = s => `<section class="cv-sec" data-sec="${s.id}"><h3 class="fgroup-title cv-sechead">${s.title}${s.add}</h3>${s.html}</section>`;
const cvHint = () => `Click a cover's words (title, the line beside the level, date, time, a booklet's name) to change them; drag a detail or a paragraph${
  { beside: ", on a cover or in the list, to move it.", tabs: ", on a cover or in the list, to move it.", menus: ", on a cover or in its menu, to move it.", oncover: " to move it, or click it for its tools; + Add puts on a cover what is not there." }[cvMode()]}`;
function cvOpen() {
  CV.open = true;
  $(".cv-layer")?.remove();
  $("#app").insertAdjacentHTML("beforeend", `<div class="scrim-layer cv-layer" data-act="cv-scrim"><div class="dialog cv-win" role="dialog" aria-modal="true" aria-label="The covers">
    <div class="cv-whead"><h2 class="dialog-title">The covers</h2><p class="hint cv-hint"></p>${btn("Reset to Exam", "undo", { attrs: 'data-act="cv-reset"' })}${btn("Done", "", { kind: "primary", attrs: 'data-act="cv-done"' })}</div>
    <div class="cv-wbody"><aside class="cv-side"></aside><div class="cv-covers"></div></div></div></div>`);
  cvDraw();
}
function cvDraw() {                                        // (the window's covers and list, drawn again after a change)
  const box = $(".cv-covers"), side = $(".cv-side");
  if (!box) return;
  const mode = cvMode(), secs = cvSections();
  box.parentElement.className = `cv-wbody cv-l-${mode}`;
  $(".cv-hint").textContent = cvHint();
  if (!secs.some(s => s.id === CV.tab)) CV.tab = secs[0].id;
  side.innerHTML = mode === "beside" ? secs.map(cvSecHtml).join("")
    : mode === "tabs" ? `<div class="tabs full cv-tabs" role="tablist">${secs.map(s => `<button role="tab" aria-selected="${s.id === CV.tab}" data-act="cv-tab" data-v="${s.id}">${s.short}</button>`).join("")}</div>${cvSecHtml(secs.find(s => s.id === CV.tab))}` : "";
  box.innerHTML = cvBooks().map(b => {
    const mine = mode === "menus" ? secs.filter(s => s.id === b || (s.id === "fields" && cvDef(b).answers)) : [], menu = mine.find(s => s.id === CV.menu);
    const name = b === "questions" ? "The question paper" : bdTwo() ? "The question and answer booklet" : "The booklet";
    return `<figure class="cv-fig" aria-label="${name}">${mode === "menus" ? `<div class="cv-figbar"><span>${name}</span>${mine.map(s => `<button class="btn sm cv-menubtn" data-act="cv-menu" data-v="${s.id}" aria-expanded="${CV.menu === s.id}">${s.id === "fields" ? "Details" : "Paragraphs"}${icon("down")}</button>`).join("")}</div>` : ""}
      <div class="bd-page cv-ppage${cvDef(b).answers ? " bd-ab" : ""}">${cvCover({ cover: b }, true)}${cvDef(b).answers ? `<i class="bd-crop tl"></i><i class="bd-crop tr"></i><i class="bd-crop bl"></i><i class="bd-crop br"></i>` : ""}</div>
      ${menu ? `<div class="cv-menu">${cvSecHtml(menu)}</div>` : ""}</figure>`;
  }).join("");
  cvSize();
  cvFit();
  cvSelShow();
  $(".cv-newf input")?.focus();
}
function cvMenuClose() { CV.menu = null; $(".cv-menu")?.remove(); for (const b of $$(".cv-menubtn")) b.setAttribute("aria-expanded", "false"); }
// Nothing in the window scrolls (on laptops, landscape tablets and desktops). With the list in columns beside the
// covers, it takes as many columns as it needs to fit the height (the covers giving up width to them), or sits along
// the foot under them (in columns across, the covers above), whichever lets the covers be larger; past that (a small
// window) the list scrolls beside them, and on a phone it sits above the covers and scrolls. With tabs it is one
// column; with menus or none the covers have the whole window.
function cvSize() {
  const box = $(".cv-covers"), side = $(".cv-side"), body = box?.parentElement;
  if (!box) return;
  const n = cvBooks().length, cs = getComputedStyle(box), padX = parseFloat(cs.paddingLeft) + parseFloat(cs.paddingRight), padY = parseFloat(cs.paddingTop) + parseFloat(cs.paddingBottom);
  const mode = cvMode(), gaps = (n - 1) * 18, caption = mode === "menus" ? 38 : 0;   // (with menus, their bar over each cover)
  const fit = (w, h) => Math.min(1, (w - padX - gaps) / (n * PAGE.w), (h - padY - caption) / PAGE.h);
  const zoom = z => { for (const p of $$(".cv-ppage", box)) { p.style.zoom = z; p.style.setProperty("--cv-unz", (1 / z).toFixed(3)); } };   // (--cv-unz: the editor's marks on a cover at screen size)
  const beside = z => { zoom(z); box.style.width = `${Math.ceil(n * PAGE.w * z + gaps + padX)}px`; };
  const over = () => side.scrollWidth > side.clientWidth + 1;
  side.classList.remove("cv-sidescroll");
  body.classList.remove("cv-under");
  box.style.width = "";
  if (mode !== "beside" || matchMedia("(max-width: 640px)").matches) return zoom(Math.max(.25, fit(box.clientWidth, box.clientHeight)));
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
addEventListener("resize", () => { if (CV.open) { cvSize(); cvFit(); cvSelShow(); } });
function cvClose() {                                       // (the teacher's own paragraphs left empty go)
  for (const [k, v] of Object.entries(CV.texts)) if (!v.trim()) cvDropText(k);
  Object.assign(CV, { open: false, adding: false, menu: null });
  $(".cv-layer")?.remove();
  bdRedraw();
}
function cvDropText(key) { delete CV.texts[key]; for (const b of Object.keys(CV.partOrder)) CV.partOrder[b] = CV.partOrder[b].filter(p => p !== key); }
function cvNewText(book) {                                 // (a paragraph of the teacher's own, at the cover's end, ready to type)
  const key = `text-${Date.now()}`;
  CV.texts[key] = "";
  CV.partOrder = { ...CV.partOrder, [book]: [...cvPartOrder(book), key] };
  if (cvMode() === "oncover") CV.sel = { book, key, kind: "part" };
  cvDraw(); cvRefresh();
  $(`.cv-win [data-cv="text:${key}"]`)?.focus();
}
function cvAddPartMenu(anchor, book, naming = false) {      // (on the covers: what is not on this cover, to put on it)
  const item = (act, v, l, cls = "") => `<button class="pop-item${cls}" data-act="${act}" data-v="${esc(v)}"><span class="pi-main"><b>${esc(l)}</b></span></button>`;
  const group = (title, items) => items ? `<div class="cv-pophead">${title}</div>${items}` : "";
  const answers = cvDef(book).answers, hidden = cvPartOrder(book).filter(p => !cvOn(book, p));
  openPop(anchor, `<div class="pop-list">${answers ? group("Details to fill in", cvFieldOrder().filter(k => !cvFieldOn(k)).map(k => item("cv-addfield", k, cvFieldOf(k).label)).join("")
      + (naming ? `<label class="field cv-newf"><input data-cvnew placeholder="Its name, then Enter" aria-label="The new detail's name"></label>` : item("cv-ownfield", book, "Your own detail…"))) : ""}
    ${group("Paragraphs", hidden.map(p => item("cv-showpart", `${book}|${p}`, cvPartLabel(book, p))).join("") + item("cv-newtext", book, "Your own text"))}
    ${answers && !cvOn(book, "official") ? group("Boxes", item("cv-showpart", `${book}|official`, "FOR OFFICIAL USE and Mark boxes")) : ""}</div>`, "list-pop cv-addpop");
  $(".cv-addpop [data-cvnew]")?.focus();
}
function cvAddMenu(anchor) {                               // (the details not on the cover yet, to add one)
  openPop(anchor, `<div class="pop-list">${cvFieldOrder().filter(k => !cvFieldOn(k)).map(k => `<button class="pop-item" data-act="cv-addfield" data-v="${esc(k)}"><span class="pi-main"><b>${esc(cvFieldOf(k).label)}</b></span></button>`).join("")}
    <button class="pop-item pop-sep" data-act="cv-newfield"><span class="pi-main"><b>One of your own…</b></span></button></div>`, "list-pop");
}
// ---------- on the covers (no list): a click selects a paragraph, a detail or the official boxes; a toolbar over it
// (screen-sized, whatever the covers' zoom) moves it among those shown (or Alt and the arrow keys) or takes it away
// (or Delete); a click elsewhere or Escape lets it go ----------
function cvSelEl(s = CV.sel) {
  const cover = s && $(`.cv-win .cv-cover[data-cover="${s.book}"]`);
  if (!cover) return null;
  return s.kind === "official" ? $(".cv-ohit", cover) : s.kind === "field" ? $(`.cv-fld[data-drag="${CSS.escape(s.key)}"]`, cover) : $(`.cv-body > [data-part="${CSS.escape(s.key)}"]`, cover);
}
const cvSelName = s => s.kind === "official" ? "FOR OFFICIAL USE and Mark boxes" : s.kind === "field" ? cvFieldOf(s.key).label : cvPartLabel(s.book, s.key);
function cvSelect(s) { CV.sel = s; cvSelShow(); }
function cvSelShow() {
  for (const el of $$(".cv-win .cv-sel")) el.classList.remove("cv-sel");
  $(".cv-tools")?.remove();
  const box = $(".cv-covers");
  if (!CV.sel || !box || cvMode() !== "oncover" || cvDragging) return;
  const el = cvSelEl(), s = CV.sel;
  if (!el) { CV.sel = null; return; }
  for (const e of s.kind === "official" ? $$(".cv-ohit", el.parentElement) : [el]) e.classList.add("cv-sel");   // (the boxes: two areas, clear of the line beside the level)
  const across = s.kind === "field", items = s.kind === "official" ? [] : cvItems(el.parentElement), at = items.indexOf(el);
  const mv = s.kind === "official" ? "" : iconbtn(across ? "left" : "up", across ? "Move left" : "Move up", `data-act="cv-mv" data-v="-1"${at <= 0 ? " disabled" : ""}`)
    + iconbtn(across ? "right" : "down", across ? "Move right" : "Move down", `data-act="cv-mv" data-v="1"${at >= items.length - 1 ? " disabled" : ""}`);
  const own = s.kind === "part" && cvOwnText(s.key);
  box.insertAdjacentHTML("beforeend", `<div class="cv-tools" role="toolbar" aria-label="${esc(cvSelName(s))}"><span class="cv-tname" title="${esc(cvSelName(s))}">${esc(cvSelName(s))}</span>${mv}${btn(own ? "Delete" : s.kind === "field" ? "Remove" : "Hide", own ? "trash" : "x", { sm: true, kind: "ghost", attrs: 'data-act="cv-hide"' })}</div>`);
  const bar = $(".cv-tools"), b = box.getBoundingClientRect(), r = el.getBoundingClientRect();
  let top = r.top - b.top - bar.offsetHeight - 8;           // (over it, or under it at the top of the window)
  if (top < 4) top = r.bottom - b.top + 8;
  Object.assign(bar.style, { top: `${top}px`, left: `${Math.max(4, Math.min(b.width - bar.offsetWidth - 4, r.right - b.left - bar.offsetWidth + 6))}px` });
}
function cvMove(dir) {                                     // (past the next one shown, the rest sliding)
  const s = CV.sel, el = cvSelEl();
  if (!el || s.kind === "official") return;
  const name = s.kind === "field" ? "fields" : `parts:${s.book}`, shown = cvItems(el.parentElement).map(e => e.dataset.drag), to = shown.indexOf(s.key) + dir;
  if (to < 0 || to >= shown.length) return;
  const order = cvOrderOf(name).filter(k => k !== s.key);
  order.splice(order.indexOf(shown[to]) + (dir > 0 ? 1 : 0), 0, s.key);
  cvSetOrder(name, order);
  $(".cv-tools")?.remove();
  cvFlip(name, order);
  cvRefreshBooklets();
  clearTimeout(cvMove.t);
  cvMove.t = setTimeout(cvSelShow, 200);
}
function cvHide() {
  const s = CV.sel;
  if (!s) return;
  CV.sel = null;
  if (s.kind === "field") return cvTurn(s.key, false);
  if (s.kind === "part" && cvOwnText(s.key)) cvDropText(s.key);
  else CV.off[`${s.book}|${s.key}`] = true;
  cvDraw(); cvRefresh();
}
const cvFieldsBook = () => cvBooks().find(b => cvDef(b).answers);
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
  $(".cv-tools")?.remove();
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
  if (keep) {
    Object.assign(d.item.style, { transition: "transform .18s cubic-bezier(.2, .7, .3, 1)", transform: "" });   // (it settles into its place)
    if (cvMode() === "oncover") CV.sel = { book: d.item.closest(".cv-cover").dataset.cover, key: d.key, kind: d.zone === "fields" ? "field" : "part" };
  } else { cvSetOrder(d.zone, d.from); cvFlip(d.zone, d.from); }            // (all of it back, the dragged item too)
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
document.addEventListener("dragstart", ev => { if (cvDragging) ev.preventDefault(); });   // (the browser's own drag of a selection would cancel this one)
let cvSuppress = false;
document.addEventListener("click", ev => { if (cvSuppress) { cvSuppress = false; if (ev.target.closest(".cv-win")) { ev.preventDefault(); ev.stopPropagation(); } } }, true);

// ---------- typing, ticking, adding and taking away ----------
document.addEventListener("input", ev => {
  const el = ev.target;
  if (!el.dataset?.cv || !el.closest(".cv-win")) return;
  const v = el.textContent.replace(/[ \t]+/g, " ").trim(), cover = el.closest(".cv-cover");
  if (el.dataset.cv.startsWith("text:")) {                // (one's own paragraph: its row in the list named after it)
    const key = el.dataset.cv.slice(5);
    CV.texts[key] = el.textContent;
    for (const l of $$(`.cv-win .cv-row[data-drag="${key}"] .check-label`)) l.textContent = cvPartLabel(cover.dataset.cover, key);
  } else if (el.dataset.cv === "title") BD.title = v || "Untitled paper";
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
  if (ev.key === "Escape" && CV.menu && !$(".pop-layer")) { ev.stopPropagation(); return cvMenuClose(); }
  if (CV.sel && cvMode() === "oncover" && !ev.target.closest?.("input, textarea, [contenteditable]") && !$(".pop-layer")) {
    if (ev.key === "Escape") { ev.stopPropagation(); return cvSelect(null); }
    if (ev.altKey && ["ArrowUp", "ArrowLeft", "ArrowDown", "ArrowRight"].includes(ev.key)) { ev.preventDefault(); return cvMove(ev.key === "ArrowUp" || ev.key === "ArrowLeft" ? -1 : 1); }
    if (ev.key === "Delete" || ev.key === "Backspace") { ev.preventDefault(); return cvHide(); }
  }
  if (ev.key === "Escape" && !$(".pop-layer")) { ev.stopPropagation(); return cvClose(); }
  const f = ev.target.closest?.(".cv-win [data-cv]");
  if (f && ev.key === "Enter" && !f.classList.contains("cv-multi")) { ev.preventDefault(); f.blur(); }
  if (ev.target.dataset?.cvnew != null && ev.key === "Enter") {         // (the field of the teacher's own, named)
    ev.preventDefault();
    const label = ev.target.value.trim();
    CV.adding = false;
    if (label) {
      const key = `own-${Date.now()}`;
      CV.own = [...CV.own, { key, label }];
      CV.fieldOrder = [...cvFieldOrder(), key];
      closePop();
      if (cvMode() === "oncover") CV.sel = { book: cvFieldsBook(), key, kind: "field" };
      return cvTurn(key, true);
    }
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
  if (CV.menu && !ev.target.closest(".cv-menu, .cv-menubtn, .pop-layer")) cvMenuClose();   // (a menu over a cover closes on a click elsewhere)
  if (CV.open && cvMode() === "oncover" && ev.target.closest(".cv-covers") && !ev.target.closest(".cv-tools, button")) {
    const cover = ev.target.closest(".cv-cover"), book = cover?.dataset.cover, fld = ev.target.closest(".cv-fld"), part = ev.target.closest(".cv-body > [data-part]");
    return cvSelect(!cover ? null : ev.target.closest(".cv-official") ? { book, key: "official", kind: "official" }
      : fld ? { book, key: fld.dataset.drag, kind: "field" } : part ? { book, key: part.dataset.part, kind: "part" } : null);
  }
  if (t && t.type !== "checkbox") switch (t.dataset.act) {
    case "cv-open": return cvOpen();
    case "cv-done": return cvClose();
    case "cv-scrim": if (ev.target === t) cvClose(); return;
    case "cv-addmenu": return cvAddMenu(t);
    case "cv-addfield": closePop(); if (cvMode() === "oncover") CV.sel = { book: cvFieldsBook(), key: t.dataset.v, kind: "field" }; return cvTurn(t.dataset.v, true);
    case "cv-ownfield": return cvAddPartMenu($(`.cv-win .cv-cover[data-cover="${t.dataset.v}"] .cv-addchip`), t.dataset.v, true);
    case "cv-mv": return cvMove(+t.dataset.v);
    case "cv-hide": return cvHide();
    case "cv-unfield": return cvTurn(t.dataset.v, false);
    case "cv-delfield": CV.own = CV.own.filter(f => f.key !== t.dataset.v); CV.fieldOrder = cvFieldOrder().filter(k => k !== t.dataset.v); return cvTurn(t.dataset.v, false);
    case "cv-newfield": closePop(); CV.adding = true; return cvDraw();
    case "cv-newtext": closePop(); return cvNewText(t.dataset.v);
    case "cv-deltext": cvDropText(t.dataset.v.split("|")[1]); cvDraw(); return cvRefresh();
    case "cv-showpart": { closePop(); delete CV.off[t.dataset.v]; const [book, key] = t.dataset.v.split("|");
      if (cvMode() === "oncover") CV.sel = { book, key, kind: key === "official" ? "official" : "part" };
      cvDraw(); return cvRefresh(); }
    case "cv-addpmenu": return cvAddPartMenu(t, t.dataset.v);
    case "cv-tab": CV.tab = t.dataset.v; return cvDraw();
    case "cv-menu": CV.menu = CV.menu === t.dataset.v ? null : t.dataset.v; return cvDraw();
    case "cv-reset": cvLoad({ words: CV_WORDS }); CV.open = true; cvDraw(); return cvRefresh();
  }
  const cover = ev.target.closest(".bd-page[data-kind='cover']");
  if (cover && !ev.target.closest(".cv-layer")) return cvOpen();
});
