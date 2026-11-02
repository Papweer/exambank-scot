// The covers: each booklet's cover drawn as the SQA's (measured from shared/booklet_reference/; without its logo,
// barcodes or "National Qualifications"), from the course's booklet format (profiles.js): the level's block, the line
// beside it, a rule, the paper's title (where the SQA prints its code) and the subject with the booklet's name, the
// date and time, a rule; then the question paper's directions, or the answer booklet's FOR OFFICIAL USE and Mark boxes,
// the details a candidate fills in, the total marks, each section and the instructions, with the paper's own page
// numbers. Clicking a cover (or Edit beside Covers under Pages) opens the cover editor: a window with both covers, whose
// words are changed where they are printed (the title, the line beside the level, the date, the time, a booklet's
// name), with a list in tabs beside them (Details, then each cover) to add or take away the details to fill in (name,
// date of birth, candidate number and the rest, or a custom one; a detail's × on the cover takes it away too), to leave
// out the boxes or any paragraph, and to add custom paragraphs (typed on the cover). Each part of a cover belongs to a
// tab (the details' boxes to Details, a cover's paragraphs to its own): only the open tab's part is worked on there,
// and any other lights up on hover with "Click to edit" over it, a click opening its tab. Classes start cv-.

const CV_WORDS = { mast: "", date: "", time: "" };       // (the line beside the level is the school's: a prelim, a class test)
const CV = {
  words: { ...CV_WORDS },               // the covers' words, the same on both (the title is the paper's name, BD.title)
  names: {},                            // a booklet's name where it is not the format's
  off: {},                              // the parts left out, "<booklet>|<part>" (and "answers|official")
  fieldOrder: null,                     // every detail in its order, on or off (null: the format's, then the rest of CV_FIELDS)
  fieldOn: null,                        // the details on the cover (null: the format's)
  own: [],                              // the details of the teacher's own naming, {key, label}
  partOrder: {},                        // a cover's paragraphs in their order (none: the format's), with the teacher's own
  texts: {},                            // the teacher's own paragraphs, key ("text-…") -> its words
  edits: {},                            // a paragraph's words where they are not the format's, "<booklet>|<part>" -> HTML (bold, italic, line breaks)
  labels: {},                           // a detail's label where it is not CV_FIELDS'
  widths: {},                           // a detail's box's least width (pt) where it is not CV_FIELDS' (or a custom one's CV_CUSTOM_W)
  open: false,                          // the editor open
  adding: false,                        // its field of the teacher's own being named
  tab: null,                            // the list's tab
  book: null,                           // the cover shown where they show one at a time (a phone: cvSize)
  editing: null,                        // the list's row whose words are being changed: "fields:<detail>" or "<booklet>:<part>"
};
const CV_KEPT = ["words", "names", "off", "fieldOrder", "fieldOn", "own", "partOrder", "texts", "edits", "labels", "widths"];
const cvSaved = () => JSON.parse(JSON.stringify(Object.fromEntries(CV_KEPT.map(k => [k, CV[k]]))));   // (kept with a paper)
function cvLoad(saved = {}) {
  Object.assign(CV, { words: { ...CV_WORDS, ...saved.words }, names: { ...saved.names }, off: { ...saved.off }, fieldOrder: saved.fieldOrder || null,
                      fieldOn: saved.fieldOn || null, own: saved.own || [], partOrder: { ...saved.partOrder }, texts: { ...saved.texts },
                      edits: { ...saved.edits }, labels: { ...saved.labels }, widths: { ...saved.widths }, open: false, editing: null });
}
// A cover as kept, from a file or a link (anyone's: nothing in it may run): its parts' keys plain, its words text, a
// changed paragraph's HTML cleaned as the editor cleans it (bold, italic, line breaks), read inert (DOMParser)
function cvFromFile(raw) {
  const KEY = /^[\w|:.@+-]{1,80}$/, o = raw && typeof raw === "object" ? raw : {};
  const map = (v, val) => Object.fromEntries(Object.entries(v && typeof v === "object" && !Array.isArray(v) ? v : {})
    .filter(([k]) => KEY.test(k)).map(([k, x]) => [k, val(x)]).filter(([, x]) => x != null));
  const text = x => typeof x === "string" ? x.slice(0, 2000) : null, list = v => Array.isArray(v) ? v.filter(k => typeof k === "string" && KEY.test(k)) : null;
  return { words: map(o.words, text), names: map(o.names, text), off: map(o.off, x => x === true || null), fieldOrder: list(o.fieldOrder), fieldOn: list(o.fieldOn),
           own: Array.isArray(o.own) ? o.own.filter(f => KEY.test(f?.key ?? "") && typeof f.label === "string").map(f => ({ key: f.key, label: f.label.slice(0, 200) })) : [],
           partOrder: map(o.partOrder, list), texts: map(o.texts, text), labels: map(o.labels, text), widths: map(o.widths, x => Number.isFinite(x) ? x : null),
           edits: map(o.edits, x => typeof x === "string" ? cvClean(new DOMParser().parseFromString(x, "text/html").body) : null) };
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
const cvFieldOf = key => CV_FIELDS[key] ? { key, ...CV_FIELDS[key], label: CV.labels[key] ?? CV_FIELDS[key].label, w: CV.widths[key] ?? CV_FIELDS[key].w }
  : { key, ...CV.own.find(f => f.key === key), w: CV.widths[key] ?? CV_CUSTOM_W };
const CV_MM = 25.4 / 72;                                    // (mm to a pt: a box's least width is set in mm, as on paper)
const cvFieldChanged = key => CV.widths[key] != null || (!!CV_FIELDS[key] && CV.labels[key] != null);
const cvFields = () => cvFieldOrder().filter(cvFieldOn).map(cvFieldOf);
const cvPartOrder = book => CV.partOrder[book] || bdFormat().cover[book].map(p => p[0]);
const cvOn = (book, part) => !CV.off[`${book}|${part}`];
const cvDef = key => [...bdRecipes(), ...bdFormat().two, ...bdFormat().one, ...(bdFormat().answerBooks ? [...bdFormat().answerBooks.two, ...bdFormat().answerBooks.one] : [])]
  .find(d => d.key === key);                               // (the booklet in view first: BASE's two and one share "answers")
const cvOwnText = part => part.startsWith("text-");
function cvPartLabel(book, part) {                         // (a format's part by its name, a function of the course for some; a custom one by its words)
  const named = bdFormat().cover[book].find(p => p[0] === part)?.[1], text = CV.texts[part]?.trim().replace(/\s+/g, " ");
  if (named) return typeof named === "function" ? named() : named;
  return text ? `“${text.slice(0, 40)}${text.length > 40 ? "…" : ""}”` : "Custom text";
}
const CV_PH = { title: "National\nQualifications\n2027", mast: "Beside the level, e.g. Prelim examination", date: "Date", time: "Time", name: "The booklet's name" };
const cvTabName = id => id === "fields" ? "Details" : cvDef(id)?.tab || "Cover";

// ---------- a cover, as it prints ----------
// A detail's box starts at its width and grows with the others in its line to fill it, in proportion to their widths;
// the date of birth and the numbers keep their cells
function cvField({ key, label, kind, n, w }, edit) {
  const x = edit ? `<button class="cv-fx" data-act="cv-unfield" data-v="${esc(key)}" title="Take away ${esc(label)}" aria-label="Take away ${esc(label)}">${icon("x")}</button>` : "";
  const cells = k => `<i class="cv-cells">${"<i></i>".repeat(k)}</i>`, drag = edit ? ` data-drag="${esc(key)}"` : "";
  if (kind === "date") return `<div class="cv-fld cv-dob"${drag}>${x}<span class="cv-flabel">${esc(label)}</span><div class="cv-dmy">${["Day", "Month", "Year"].map(l => `<div><span>${l}</span>${cells(2)}</div>`).join("")}</div></div>`;
  if (kind === "digits") return `<div class="cv-fld cv-digits"${drag}>${x}<span class="cv-flabel">${esc(label)}</span>${cells(n)}</div>`;
  return `<div class="cv-fld" style="flex: ${w} 0 ${w}px"${drag}>${x}<span class="cv-flabel">${esc(label)}</span><i class="cv-box"></i></div>`;
}
function cvFacts() {                                      // (what a cover's words are made from: the paper's marks, its pages, its layout)
  const L = BD.L, { groups, mcq, written } = paperItems(), where = bdWhere(BD.pagesNow || []), sheets = C.sheets.filter(s => sheetOn(s.id));
  const apart = C.sheets.filter(s => s.separate && !sheetOn(s.id));   // (a booklet of its own, not in the paper: named, as the SQA's covers do)
  const refs = [...sheets.map(s => `the ${s.title.toLowerCase()} on ${where.sheets[s.id]}`), ...apart.map(s => `the ${s.title}`)];
  const worksheets = bdWorksheets().map(w => w.name);
  return { mcq: bdMarksOf(mcq), written: bdMarksOf(written), two: bdTwo(), worksheets: worksheets.length ? `question${worksheets.length > 1 ? "s" : ""} ${bdAnd(worksheets)}` : "", space: L.space, extra: L.extra, grid: L.space && L.grid && paperItems().grid.length ? where.grid : "", how: where.how,
           gridFor: of => !!(L.space && L.grid) && paperItems().grid.some(id => !of || of.includes(sectionOf(C.byId[id]))),   // (whether a paper of those sections has its answers on a grid)
           marks: Object.fromEntries(groups.map(g => [g.k, g.k === "mcq" ? g.ids.length : bdMarksOf(g.ids)])),   // (each section's)
           sheets: of => refs.length ? `Reference may be made to ${refs.join(" and to ")}${of && sheets.length ? ` ${of}` : ""}.` : "",
           supps: bdSupps().map((x, k) => k ? x.label[0].toLowerCase() + x.label.slice(1) : x.label).join(", ") };   // (the supplementary sheets: what each is for)
}
const cvMade = (book, part, c = cvFacts()) => bdFormat().cover[book].find(p => p[0] === part)?.[2]?.(c) || "";    // (a paragraph's words as the format makes them)
const cvWords = (book, part, c) => CV.edits[`${book}|${part}`] ?? cvMade(book, part, c);                          // (as printed: changed, or as made)
function cvCover(pg, edit = false) {
  const book = pg.cover, F = bdFormat(), def = cvDef(book), c = cvFacts();
  const auto = { time: `Time allowed — ${bdDuration(bdTime(def.of))}` };   // (printed while no time is given; a paper's own)
  const w = (k, multi = false) => { const v = k === "name" ? CV.names[book] ?? bdNameOf(def) : k === "title" ? BD.title : CV.words[k];
    return `<span class="cv-w${multi ? " cv-multi" : ""}" data-cv="${k}" data-ph="${esc(auto[k] || CV_PH[k])}"${edit ? ` contenteditable="plaintext-only" spellcheck="true"` : ""}>${esc(v || (edit ? "" : auto[k] || ""))}</span>`; };
  const drag = part => edit ? ` data-drag="${part}"` : "";
  // In the editor, a part of the cover whose tab is not open: marked (cv-secoff) with "Click to edit" over it
  const sec = (tab, cls) => !edit ? ` class="${cls}"` : ` class="${cls} cv-tabsec${CV.tab === tab ? "" : " cv-secoff"}" data-cvtab="${tab}"`;
  const chip = tab => edit && CV.tab !== tab ? `<span class="cv-secchip">${icon("edit")}Click to edit · ${cvTabName(tab)}</span>` : "";
  const body = cvPartOrder(book).filter(part => part === "fields" ? cvFields().length : cvOn(book, part)).map(part => {   // (the boxes go with their last detail)
    if (part === "fields") return `<div${sec("fields", "cv-fields")} data-zone="fields" data-part="fields"${drag(part)}><div class="cv-fillhead">${cvWords(book, part, c)}</div>${cvFields().map(f => cvField(f, edit)).join("")}${edit ? `<button class="cv-addf" data-act="cv-addmenu" aria-haspopup="true" title="Add a field" aria-label="Add a field">${icon("plus")}</button>` : ""}${chip("fields")}</div>`;
    if (cvOwnText(part)) return edit                       // (a custom paragraph: typed where it prints, while its tab is open; moved by its grip)
      ? `<p class="cv-owntext" data-part="${part}"${drag(part)}><span class="cv-grip cv-pgrip" title="Drag to move it">${icon("grip")}</span><span class="cv-w cv-multi" data-cv="text:${part}" data-ph="Custom text"${CV.tab === book ? ` contenteditable="plaintext-only" spellcheck="true"` : ""}>${esc(CV.texts[part] || "")}</span></p>`
      : CV.texts[part]?.trim() ? `<p class="cv-owntext" data-part="${part}">${esc(CV.texts[part].trim())}</p>` : "";
    const h = cvWords(book, part, c);
    return h ? `<p data-part="${part}"${drag(part)}>${h}</p>` : "";
  }).join("");
  const official = def.answers && cvOn(book, "official");
  return `<div class="cv-cover${def.answers ? " cv-answers" : ""}" data-cover="${book}"><i class="cv-rule"></i><i class="cv-rule cv-rule2"></i>
    ${official ? `<div class="cv-official"><span>FOR OFFICIAL USE</span><i class="cv-obox">${[86.6, 57.9, 28.9, 57.9, 52.1, 54.8].map(w => `<i style="width:${w}px"></i>`).join("")}</i><span class="cv-markl">Mark</span><i class="cv-mark"></i></div>` : ""}
    <div class="cv-badge" data-lv="${C.levelId}">${C.letter}</div><div class="cv-mast">${w("mast", true)}</div>
    <div class="cv-title">${w("title", true)}</div><div class="cv-name"><span>${esc(C.subject)}</span>${w("name", true)}</div>
    <div class="cv-when">${w("date")}${w("time")}</div>
    <div${sec(book, "cv-body")} data-zone="parts:${book}">${body}</div>
    <div class="bd-notice">${esc(F.notice)}</div></div>`;
}
// A cover's text fits above its foot (796 pt: clear of the answer booklet's lower corner marks at 799, the notice at
// 811): where more details or paragraphs would run past it, it is squeezed a step at a time, only as far as it must
// (as a typesetter would): its spacing first, then its type (11 pt to 9.5), then its boxes' height; past that the
// editor says it is full
const CV_FOOT = 796;
const CV_SQUEEZE = [{}, { sp: .8 }, { sp: .62 }, { sp: .45 }, { sp: .45, fs: 10.5 }, { sp: .45, fs: 10 }, { sp: .45, fs: 9.5 },
                    { sp: .45, fs: 9.5, bh: 29 }, { sp: .45, fs: 9.5, bh: 25 }];
function cvFit() {
  const over = cover => { const c = cover.getBoundingClientRect(), b = $(".cv-body", cover).getBoundingClientRect(); return c.height && b.bottom > c.top + c.height * CV_FOOT / PAGE.h; };
  for (const cover of $$(".cv-cover")) {
    for (const { sp = 1, fs = 11, bh = 33.5 } of CV_SQUEEZE) {
      Object.entries({ "--cv-sp": sp, "--cv-fs": `${fs}px`, "--cv-bh": `${bh}px` }).forEach(([k, v]) => cover.style.setProperty(k, v));
      if (!over(cover)) break;
    }
    const fig = cover.closest(".cv-fig");                   // (in the editor, said over the page's foot)
    if (fig) fig.querySelector(".cv-full")?.remove(), over(cover) && fig.insertAdjacentHTML("beforeend", `<span class="cv-full">Too full for its page: take a detail or a paragraph away</span>`);
  }
  for (const body of $$(".cv-win .cv-body")) cvSecBoxes(body);
}
// A cover's paragraphs whose tab is not open light up as boxes over them, one over each run of them, the details'
// block (Details' part) left out; "Click to edit" over the largest (shown on hover: cover.css)
function cvSecBoxes(body) {
  for (const b of $$(":scope > .cv-secbox", body)) b.remove();
  if (!body.classList.contains("cv-secoff")) return;
  const z = cvZoomOf(body), top = body.getBoundingClientRect().top, runs = [];
  let run = null;
  for (const el of body.children) {
    if (!el.dataset.part) continue;
    if (el.dataset.part === "fields") { run = null; continue; }
    const r = el.getBoundingClientRect(), y0 = (r.top - top) / z, y1 = (r.bottom - top) / z;
    if (run) run.y1 = y1; else runs.push(run = { y0, y1 });
  }
  const big = runs.reduce((a, r) => r.y1 - r.y0 > a.y1 - a.y0 ? r : a, runs[0]);
  body.insertAdjacentHTML("beforeend", runs.map(r => `<span class="cv-secbox" style="top:${(r.y0 - 2.5).toFixed(1)}px;height:${(r.y1 - r.y0 + 5).toFixed(1)}px">${r === big
    ? `<span class="cv-secchip">${icon("edit")}Click to edit · ${cvTabName(body.dataset.cvtab)}</span>` : ""}</span>`).join(""));
}
function cvRefresh(keep) {                                 // (the covers drawn again, in the window and the booklets; the one being typed on kept)
  for (const el of $$(".cv-cover")) if (el !== keep) el.outerHTML = cvCover({ cover: el.dataset.cover }, !!el.closest(".cv-win"));
  const name = $(".bd-pname b");
  if (name) name.textContent = BD.title;
  cvFit();
}

// ---------- the cover editor: both covers, and the list of what is on them in tabs ----------
const cvBooks = () => bdRecipes().map(d => d.key);         // (the covers of the booklets in view: the papers, or their answer booklets)
const cvEditLink = () => BD.L.cover && paperItems().all.length ? `<button class="bd-link cv-editlink" data-act="cv-open" title="Edit the covers">Edit</button>` : "";
const cvCheck = (act, v, on, l) => `<label class="check"><input type="checkbox" data-act="${act}" data-v="${esc(v)}" ${on ? "checked" : ""}><span class="box">${icon("check")}</span><span class="check-label">${l}</span></label>`;
function cvSections() {                                    // (the list's tabs: the details, then each cover's paragraphs)
  const books = cvBooks(), out = [];
  const row = (key, ed, inner, extra = "", cls = "") => `<div class="cv-row${cls}${CV.editing === ed ? " cv-editing" : ""}" data-drag="${esc(key)}"><span class="cv-grip" title="Drag to move it">${icon("grip")}</span>${inner}${
    iconbtn("edit", "Change its words", `data-act="cv-edit" data-v="${esc(ed)}" aria-pressed="${CV.editing === ed}"`, "cv-ed")}${extra}${CV.editing === ed ? cvEditor(ed) : ""}</div>`;
  const add = (act, v, l) => `<button class="bd-link" data-act="${act}"${v ? ` data-v="${v}"` : ""}>${icon("plus")}${l}</button>`;
  if (books.some(b => cvDef(b).answers)) out.push({ id: "fields", title: "Details to fill in", short: cvTabName("fields"), add: CV.adding ? "" : add("cv-newfield", "", "Custom"),
    html: `<div data-zone="fields">${cvFieldOrder().map(k => row(k, `fields:${k}`, cvCheck("cv-field", k, cvFieldOn(k), esc(cvFieldOf(k).label)),
      CV_FIELDS[k] ? "" : iconbtn("trash", "Delete this field", `data-act="cv-delfield" data-v="${esc(k)}"`, "cv-del"))).join("")}</div>
      ${CV.adding ? `<label class="field cv-newf"><input data-cvnew placeholder="Its name, then Enter" aria-label="The new field's name"></label>` : ""}` });
  const facts = cvFacts();
  for (const b of books) out.push({ id: b, title: cvDef(b).title,
    short: cvTabName(b), add: add("cv-newtext", b, "Custom text"),
    html: `<div data-zone="parts:${b}">${cvPartOrder(b).filter(p => p === "fields" || cvOwnText(p) || cvWords(b, p, facts)).map(p => p === "fields"   // (none of what this paper prints nothing of. The boxes: no box to tick, they go with their last detail; its words open Details)
      ? row(p, `${b}:${p}`, `<span class="check cv-nocheck" data-act="cv-tab" data-v="fields" title="Their details are in the Details tab"><span class="box"></span><span class="check-label">${esc(cvPartLabel(b, p))}</span></span>`, "", " cv-tolink")
      : row(p, `${b}:${p}`, cvCheck("cv-part", `${b}|${p}`, cvOn(b, p), esc(cvPartLabel(b, p))),
          cvOwnText(p) ? iconbtn("trash", "Delete this text", `data-act="cv-deltext" data-v="${esc(`${b}|${p}`)}"`, "cv-del") : "")).join("")}</div>` });
  return out;
}
// A row's words changed in the list, at a size to read (the covers are small): a paragraph's with bold and italic (once
// changed, its marks and page numbers no longer follow the paper: said), a detail's label, a custom paragraph's words
function cvEditor(ed) {
  const i = ed.indexOf(":"), where = ed.slice(0, i), key = ed.slice(i + 1);
  const bar = (changed, fmt = false) => `<div class="cv-edbar">${fmt ? `<button class="iconbtn cv-fmt" data-fmt="bold" title="Bold (Ctrl+B)" aria-label="Bold"><b>B</b></button><button class="iconbtn cv-fmt" data-fmt="italic" title="Italic (Ctrl+I)" aria-label="Italic"><i>I</i></button>` : ""}<span class="cv-gap"></span>
    ${changed == null ? "" : btn("Reset", "undo", { sm: true, kind: "ghost", attrs: `data-act="cv-edreset" data-v="${esc(ed)}"${changed ? "" : " hidden"}` })}${btn("Done", "", { sm: true, attrs: 'data-act="cv-eddone"' })}</div>`;
  if (where === "fields") {                                 // (a detail: its label and, a box to write in, its least width; it grows to fill its line)
    const f = cvFieldOf(key), mm = Math.round(f.w * CV_MM);
    return `<div class="cv-edit"><input class="cv-edinput" data-cved="${esc(ed)}" value="${esc(f.label)}" aria-label="Its label" spellcheck="true">
      ${f.kind ? "" : `<label class="cv-edwidth"><span>Min width</span><input type="range" data-cvw="${esc(key)}" min="15" max="${Math.floor(476 * CV_MM)}" step="1" value="${mm}" aria-label="Its box's least width, in mm"><output>${mm} mm</output></label>`}
      ${bar(cvFieldChanged(key))}</div>`;
  }
  if (cvOwnText(key)) return `<div class="cv-edit"><div class="cv-edtext cv-edplain" data-cved="${esc(ed)}" contenteditable="plaintext-only" spellcheck="true" data-ph="Custom text">${esc(CV.texts[key] || "")}</div>${bar(null)}</div>`;
  const made = cvMade(where, key);
  return `<div class="cv-edit"><div class="cv-edtext" data-cved="${esc(ed)}" contenteditable="true" spellcheck="true">${cvWords(where, key)}</div>${bar(CV.edits[`${where}|${key}`] != null, true)}
    ${/\d/.test(made) ? `<p class="hint cv-ednote">Once changed, its marks and page numbers no longer follow the paper.</p>` : ""}</div>`;
}
function cvClean(node) {                                   // (changed words as HTML: bold, italic and line breaks kept, nothing else)
  let out = "";
  for (const n of node.childNodes) {
    if (n.nodeType === Node.TEXT_NODE) { out += esc(n.textContent); continue; }
    if (n.nodeType !== Node.ELEMENT_NODE) continue;
    const inner = cvClean(n), st = n.style || {};
    if (n.tagName === "BR") out += "<br>";
    else if (n.tagName === "B" || n.tagName === "STRONG" || st.fontWeight === "bold" || +st.fontWeight >= 600) out += inner && `<b>${inner}</b>`;
    else if (n.tagName === "I" || n.tagName === "EM" || st.fontStyle === "italic") out += inner && `<i>${inner}</i>`;
    else if (n.tagName === "DIV" || n.tagName === "P") out += (out && !out.endsWith("<br>") ? "<br>" : "") + inner;
    else out += inner;
  }
  return out.replace(/(<br>)+$/, "");
}
function cvOpen() {
  CV.open = true;
  $(".cv-layer")?.remove();
  $("#app").insertAdjacentHTML("beforeend", `<div class="scrim-layer cv-layer" data-act="cv-scrim"><div class="dialog cv-win" role="dialog" aria-modal="true" aria-label="The covers">
    <div class="cv-whead"><h2 class="dialog-title">The covers</h2><p class="hint cv-hint">Click a cover's words (title, the line beside the level, date, time, a booklet's name) to change them; drag a detail or a paragraph, on a cover or in the list, to move it.</p>${btn("Reset to Exam", "undo", { attrs: 'data-act="cv-reset"' })}${btn("Done", "", { kind: "primary", attrs: 'data-act="cv-done"' })}</div>
    <div class="cv-wbody"><aside class="cv-side"></aside><div class="cv-covers"></div></div></div></div>`);
  cvDraw();
  cvSizer?.disconnect();
  cvSizer = new ResizeObserver(() => { cvSize(); cvFit(); });
  cvSizer.observe($(".cv-covers"));
}
function cvDraw() {                                        // (the window's covers and list, drawn again after a change)
  const box = $(".cv-covers"), side = $(".cv-side");
  if (!box) return;
  const secs = cvSections(), sec = secs.find(s => s.id === CV.tab) || secs[0], official = cvBooks().find(b => cvDef(b).answers);
  CV.tab = sec.id;
  side.innerHTML = `${official ? `<div class="cv-opts">${cvCheck("cv-part", `${official}|official`, cvOn(official, "official"), "FOR OFFICIAL USE and Mark boxes")}</div>` : ""}<div class="tabs full cv-tabs" role="tablist">${secs.map(s => `<button role="tab" aria-selected="${s === sec}" data-act="cv-tab" data-v="${s.id}">${s.short}</button>`).join("")}</div>
    <section class="cv-sec"><h3 class="fgroup-title cv-sechead">${sec.title}${sec.add}</h3>${sec.html}</section>`;
  box.innerHTML = `<div class="cv-onebar">${tabs(cvBooks().map(b => [b, esc(bdBookName(cvDef(b)))]), CV.book, "cv-book", "choice")}</div>` + cvBooks().map(b => `<figure class="cv-fig" data-book="${b}" aria-label="${esc(cvDef(b).title)}">
    <div class="bd-page cv-ppage${cvDef(b).answers ? " bd-ab" : ""}">${cvCover({ cover: b }, true)}${cvDef(b).answers ? `<i class="bd-crop tl"></i><i class="bd-crop tr"></i><i class="bd-crop bl"></i><i class="bd-crop br"></i>` : ""}</div></figure>`).join("");
  cvSize();
  cvFit();
  $(".cv-newf input")?.focus();
}
// Nothing in the window scrolls (on laptops, landscape tablets and desktops): the covers fill the space beside the list,
// whole, at whatever size that is (larger than printed on a big screen), and again whenever that space changes; on a
// phone the list sits above them and scrolls
// The covers as large as the space lets them: side by side, one under another (a portrait
// tablet), or, where either would draw them under 45% of print (a phone), one at a time with a switch over it, as wide
// as the window and scrolled; room kept at the right for a cover's + beside its details
const CV_ONE = 0.45, CV_GAP = 18, CV_ADD = 36;
function cvSize() {
  const box = $(".cv-covers");
  if (!box) return;
  const books = cvBooks(), n = books.length, cs = getComputedStyle(box);
  const w = box.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight) - CV_ADD, h = box.clientHeight - parseFloat(cs.paddingTop) - parseFloat(cs.paddingBottom);
  const across = Math.min((w - (n - 1) * (CV_GAP + CV_ADD)) / (n * PAGE.w), h / PAGE.h), down = Math.min(w / PAGE.w, (h - (n - 1) * CV_GAP) / (n * PAGE.h));
  const one = n > 1 && Math.max(across, down) < CV_ONE;
  const z = Math.max(.25, one ? Math.min(1, w / PAGE.w) : Math.max(across, down));
  box.dataset.lay = one ? "one" : n > 1 && down > across ? "down" : "across";
  const shown = books.includes(CV.book) ? CV.book : books[0];
  for (const f of $$(".cv-fig", box)) f.toggleAttribute("data-on", f.dataset.book === shown);
  for (const b of $$(".cv-onebar [role=tab]", box)) b.setAttribute("aria-selected", String(b.dataset.v === shown));
  for (const p of $$(".cv-ppage", box)) { scaleBox(p, z, PAGE.w, PAGE.h); p.style.setProperty("--cv-unz", (1 / z).toFixed(3)); }   // (--cv-unz: the editor's marks on a cover at screen size)
}
let cvSizer = null;                                        // (watches the covers' space while the window is open)
function cvClose(again = true) {                          // (the teacher's own paragraphs left empty go; again: the page drawn again)
  for (const [k, v] of Object.entries(CV.texts)) if (!v.trim()) cvDropText(k);
  Object.assign(CV, { open: false, adding: false, editing: null });
  cvSizer?.disconnect();
  $(".cv-layer")?.remove();
  if (again) redraw();
}
function cvDropText(key) { delete CV.texts[key]; for (const b of Object.keys(CV.partOrder)) CV.partOrder[b] = CV.partOrder[b].filter(p => p !== key); }
function cvNewText(book) {                                 // (a paragraph of the teacher's own, at the cover's end, ready to type)
  const key = `text-${Date.now()}`;
  CV.texts[key] = "";
  CV.partOrder = { ...CV.partOrder, [book]: [...cvPartOrder(book), key] };
  cvDraw(); cvRefresh();
  $(`.cv-win [data-cv="text:${key}"]`)?.focus();
}
function cvAddMenu(anchor) {                               // (the details not on the cover yet, to add one)
  openPop(anchor, `<div class="pop-list">${cvFieldOrder().filter(k => !cvFieldOn(k)).map(k => `<button class="pop-item" data-act="cv-addfield" data-v="${esc(k)}"><span class="pi-main"><b>${esc(cvFieldOf(k).label)}</b></span></button>`).join("")}
    <button class="pop-item pop-sep" data-act="cv-newfield"><span class="pi-main"><b>Custom…</b></span></button></div>`, "list-pop");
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
const cvZoomOf = el => el.closest(".cv-ppage")?._z || 1;   // (the covers in the window are scaled)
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
  let near = null, best = Infinity;                        // (the item nearest the pointer, where it sits; nearest the dragged
  for (const it of [{ el: d.item, r: d.at }, ...d.rest]) {  //  item's own place, it stays: no flicking back and forth)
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
  } else {
    cvSetOrder(d.zone, d.from);                            // (all of it back, the dragged item too)
    cvFlip(d.zone, d.from);
  }
  setTimeout(() => { if (!cvDragging && CV.open) { cvDraw(); cvRefresh(); } }, 200);
}
document.addEventListener("pointerdown", ev => {
  let item = ev.target.closest(".cv-win [data-drag]");     // (in a part of a cover whose tab is not open, what holds it moves: the
  while (item?.parentElement.closest("[data-zone]").classList.contains("cv-secoff")) item = item.parentElement.closest("[data-drag]");   //  details' block, grabbed by a detail; or nothing)
  if (!item || ev.button || cvDragging || (ev.target.closest("button, input, [contenteditable], .cv-fx") && !ev.target.closest(".cv-grip"))) return;
  if (item.classList.contains("cv-row") && !ev.target.closest(".cv-grip, .check-label")) return;
  const zone = item.parentElement.closest("[data-zone]");
  cvDragging = { item, key: item.dataset.drag, zone: zone.dataset.zone, x: ev.clientX, y: ev.clientY, pid: ev.pointerId, on: false };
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
document.addEventListener("dragstart", ev => { if (cvDragging) ev.preventDefault(); });
document.addEventListener("pointerdown", ev => { if (ev.target.closest?.(".cv-fmt")) ev.preventDefault(); });    // (Bold and Italic keep the words selected)
document.addEventListener("click", ev => { const b = ev.target.closest?.(".cv-fmt"); if (b) document.execCommand(b.dataset.fmt); });   // (the browser's own drag of a selection would cancel this one)
let cvSuppress = false;
document.addEventListener("click", ev => { if (cvSuppress) { cvSuppress = false; if (ev.target.closest(".cv-win")) { ev.preventDefault(); ev.stopPropagation(); } } }, true);

// ---------- typing, ticking, adding and taking away ----------
document.addEventListener("input", ev => {
  const el = ev.target;
  if (el.dataset?.cvw) {                                   // (a box's least width, in mm: the covers follow as it moves)
    const key = el.dataset.cvw, pt = Math.round(+el.value / CV_MM * 10) / 10, made = CV_FIELDS[key]?.w ?? CV_CUSTOM_W;
    if (Math.round(made * CV_MM) === +el.value) delete CV.widths[key]; else CV.widths[key] = pt;
    el.nextElementSibling.textContent = `${el.value} mm`;
    const reset = el.closest(".cv-edit").querySelector("[data-act='cv-edreset']");
    if (reset) reset.hidden = !cvFieldChanged(key);
    return cvRefresh();
  }
  if (el.dataset?.cved) {                                  // (a row's words, changed in the list: the covers follow as typed)
    const ed = el.dataset.cved, i = ed.indexOf(":"), where = ed.slice(0, i), key = ed.slice(i + 1), name = el.closest(".cv-row")?.querySelector(".check-label");
    let changed = false;
    if (where === "fields") {
      const v = el.value.replace(/\s+/g, " ").trim(), own = CV.own.find(f => f.key === key);
      if (own) { if (v) own.label = v; }
      else if (v && v !== CV_FIELDS[key].label) CV.labels[key] = v;
      else delete CV.labels[key];
      if (name) name.textContent = cvFieldOf(key).label;
      changed = cvFieldChanged(key);
    } else if (cvOwnText(key)) {
      CV.texts[key] = el.textContent;
      if (name) name.textContent = cvPartLabel(where, key);
    } else {
      const html = cvClean(el);
      if (html === cvMade(where, key)) delete CV.edits[`${where}|${key}`]; else { CV.edits[`${where}|${key}`] = html; changed = true; }
    }
    const reset = el.closest(".cv-edit")?.querySelector("[data-act='cv-edreset']");
    if (reset) reset.hidden = !changed;
    return cvRefresh();
  }
  if (!el.dataset?.cv || !el.closest(".cv-win")) return;
  const v = el.textContent.replace(/[ \t]+/g, " ").trim(), cover = el.closest(".cv-cover");
  if (el.dataset.cv.startsWith("text:")) {                // (one's own paragraph: its row in the list named after it)
    const key = el.dataset.cv.slice(5);
    CV.texts[key] = el.textContent;
    for (const l of $$(`.cv-win .cv-row[data-drag="${key}"] .check-label`)) l.textContent = cvPartLabel(cover.dataset.cover, key);
    const ed = $(`.cv-side [data-cved="${cover.dataset.cover}:${key}"]`);
    if (ed && document.activeElement !== ed) ed.textContent = CV.texts[key];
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
  if ((ev.key === "Escape" && CV.editing && !$(".pop-layer")) || (ev.key === "Enter" && ev.target.matches?.(".cv-edinput"))) {   // (a row's words: done)
    ev.preventDefault(); ev.stopPropagation(); CV.editing = null; return cvDraw();
  }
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
  const t = ev.target.closest("[data-act^='cv-']"), part = ev.target.closest(".cv-win .cv-cover [data-cvtab]");
  if (part?.classList.contains("cv-secoff") && t?.classList.contains("cv-layer")) {   // (a part of a cover whose tab is not open, not a button in it: its tab opens)
    const typed = ev.target.closest("[data-cv]")?.dataset.cv;
    CV.tab = part.dataset.cvtab;
    cvDraw();
    if (typed) $(`.cv-win [data-cv="${typed}"]`)?.focus();
    return;
  }
  if (t && t.type !== "checkbox") switch (t.dataset.act) {
    case "cv-open": return cvOpen();
    case "cv-done": return cvClose();
    case "cv-scrim": if (ev.target === t) cvClose(); return;
    case "cv-addmenu": return cvAddMenu(t);
    case "cv-addfield": closePop(); return cvTurn(t.dataset.v, true);
    case "cv-unfield": return cvTurn(t.dataset.v, false);
    case "cv-delfield": CV.own = CV.own.filter(f => f.key !== t.dataset.v); CV.fieldOrder = cvFieldOrder().filter(k => k !== t.dataset.v); return cvTurn(t.dataset.v, false);
    case "cv-newfield": closePop(); Object.assign(CV, { adding: true, tab: "fields" }); return cvDraw();   // (its name typed in the Details tab)
    case "cv-newtext": return cvNewText(t.dataset.v);
    case "cv-deltext": cvDropText(t.dataset.v.split("|")[1]); cvDraw(); return cvRefresh();
    case "cv-tab": Object.assign(CV, { tab: t.dataset.v, editing: null }); return cvDraw();
    case "cv-book": CV.book = t.dataset.v; return cvSize();   // (one cover at a time: the other)
    case "cv-edit": {                                       // (a row's words open, the cursor at their end)
      CV.editing = CV.editing === t.dataset.v ? null : t.dataset.v;
      cvDraw();
      const e = $(".cv-side [data-cved]");
      if (e?.isContentEditable) { e.focus(); const r = document.createRange(); r.selectNodeContents(e); r.collapse(false); getSelection().removeAllRanges(); getSelection().addRange(r); }
      else if (e) { e.focus(); e.setSelectionRange(e.value.length, e.value.length); }
      return;
    }
    case "cv-eddone": CV.editing = null; return cvDraw();
    case "cv-edreset": { const i = t.dataset.v.indexOf(":"), where = t.dataset.v.slice(0, i), key = t.dataset.v.slice(i + 1);
      if (where === "fields") { delete CV.labels[key]; delete CV.widths[key]; } else delete CV.edits[`${where}|${key}`];
      cvDraw(); return cvRefresh(); }
    case "cv-reset": {                                     // (Undo puts the covers back as they were: )
      const was = cvSaved(), back = () => { cvLoad(was); CV.open = true; cvDraw(); cvRefresh(); };
      cvLoad({ words: CV_WORDS }); CV.open = true; cvDraw(); cvRefresh();
      return toast("Covers reset to the exam's", back);
    }
  }
  const cover = ev.target.closest(".bd-page[data-kind='cover']");
  if (cover && !ev.target.closest(".cv-layer")) return cvOpen();
});
