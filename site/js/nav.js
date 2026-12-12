// The navigation bar and its course picker. The bar: the logo, a line, the course as one menu (in full; short where
// cut: fitBar), the page links in two groups (Browse, Practice | Paper builder with its count, My library), the
// current page solid, a line under the bar, which stays in view; on the right Support (its heart alone where space is
// tight: fitBar), a theme menu and a settings gear; short
// labels on tablets, tabs at the bottom on phones. The course picker covers the page: level cards (N5 / H / AH),
// starred courses, then nested boxes of subjects by curriculum area and group, with the short names timetables use; a
// course loads when picked. The site's start page (/) is the same picker, drawn as the page (home.js renderRoot).

// ---------- the subjects the site takes (docs/courses/subjects.md: only questions practised one at a time): curriculum
// areas, each with groups of subjects and the unit colour its box is tinted with (--u-1 to --u-6, the scheme's: no
// two alike side by side); a level lists those it has a course of (SITE.courses) ----------
const CATALOGUE = [
  ["STEM", [["Sciences", ["Biology", "Chemistry", "Environmental Science", "Human Biology", "Physics"]],
            ["Mathematics", ["Applications of Mathematics", "Mathematics", "Mathematics of Mechanics", "Statistics"]],
            ["Technologies", ["Computing Science", "Design and Manufacture", "Electronics", "Engineering Science", "Fashion and Textile Technology",
                              "Graphic Communication"]]], 1],
  ["Social studies", [["People, past and place", ["Classical Studies", "Geography", "History", "Modern Studies", "Politics"]],
                      ["Ideas and beliefs", ["Philosophy", "Psychology", "Religious, Moral and Philosophical Studies", "Sociology"]]], 4],
  ["Languages", [["Literacy", ["English", "ESOL", "Gàidhlig"]],
                 ["Modern languages", ["Cantonese", "French", "Gaelic (Learners)", "German", "Italian", "Mandarin (Simplified)", "Mandarin (Traditional)", "Spanish", "Urdu"]],
                 ["Classical languages", ["Latin"]]], 6],
  ["Business", [["Business and economics", ["Business Management", "Economics"]], ["Accounts and administration", ["Accounting", "Administration and IT"]]], 3],
  ["Expressive arts", [["Art and design", ["Art and Design", "Photography"]], ["Performing arts", ["Dance", "Drama"]], ["Media", ["Media"]]], 2],
  ["Health and wellbeing", [["Physical education", ["Physical Education"]],
                            ["Food and care", ["Care", "Childcare and Development", "Health and Food Technology", "Practical Cookery"]]], 5],
];
// shown greyed until their questions are in; a course with data is shown as any other, its entry here then unused
const COMING = {
  "Cantonese": ["n5", "higher", "ah"], "Mandarin (Simplified)": ["n5", "higher", "ah"], "Mandarin (Traditional)": ["n5", "higher", "ah"],
  "Urdu": ["n5", "higher"], "Gaelic (Learners)": ["n5", "higher", "ah"], "ESOL": ["n5", "higher"], "Gàidhlig": ["n5", "higher", "ah"],
  "Modern Studies": ["higher", "ah"], "Religious, Moral and Philosophical Studies": ["higher", "ah"], "Politics": ["higher"],
  "Drama": ["n5", "higher"], "Media": ["higher"],
};
const comingSoon = (level, subject) => !courseWithData(level, subject)
  && (!!COMING[subject]?.includes(level) || SITE.coming.some(([l, s]) => s === subject && l === levelOf(level)[1]));
// the areas in three columns, the same on every level, so little moves as the level changes; an area a level has no
// course in left out of its column. CP_LAST goes under the first column with the fewest areas at the level, which keeps
// the columns' heights about even. Every area of CATALOGUE in one (the site test counts each level's courses listed)
const CP_COLUMNS = [["STEM", "Business"], ["Social studies", "Expressive arts"], ["Languages"]], CP_LAST = "Health and wellbeing";
const SHORT_NAMES = {                                       // (the names timetables use)
  "Applications of Mathematics": "Apps of Maths", "Mathematics of Mechanics": "Maths of Mechanics",
  "Computing Science": "Computing", "Design and Manufacture": "D&M", "Fashion and Textile Technology": "Fashion and Textiles", "Graphic Communication": "Graphic Comm",
  "Religious, Moral and Philosophical Studies": "RMPS", "Business Management": "Business", "Administration and IT": "Admin and IT",
  "Physical Education": "PE", "Health and Food Technology": "Food Tech", "Practical Cookery": "Cookery", "Childcare and Development": "Childcare",
};
const levelOf = id => LEVELS.find(l => l[0] === id);
const courseName = (c = state.course, short = false) => `${levelOf(c.level)[short ? 2 : 1]} ${c.subject}`;
const subjectName = s => SHORT_NAMES[s] || s;
const courseWithData = (level, subject) => SITE.courses.find(c => c.subject === subject && c.level === levelOf(level)[1]);
const MODES = [[1024, "desktop"], [720, "tablet"], [0, "phone"]];  // (by the site's width)

// ---------- the bar ----------
const NAV_PAGES = ["browse", "practice", "build", "library"];
const pageLabel = p => PAGES.find(x => x[0] === p);
const count = () => `<b class="badge paper-count">${state.basket.length}</b>`;
const logo = () => `<svg class="logo" viewBox="0 0 24 24" aria-hidden="true"><path class="logo-sheet" d="${SITE.logo.sheet}"/><path class="logo-fold" d="${SITE.logo.fold}"/><path class="logo-e" d="${SITE.logo.e}"/></svg>`;   // (build.py's LOGO)
const brand = (nameShown = true) => `<a class="brand" href="${BASE_PATH}" data-act="root" aria-label="${esc(SITE.name)}, the start page"><span class="brand-mark">${logo()}</span>${nameShown ? `<span class="brand-name">${esc(SITE.name)}</span>` : ""}</a>`;
const link = (p, short = state.mode === "tablet") => { const [, l, s] = pageLabel(p);
  if (!C) return `<span class="nb-link nb-off" aria-disabled="true" title="${l}: choose a subject first">${icon(p)}<span class="lbl">${short ? s : l}</span></span>`;   // (no course yet: greyed)
  return `<a class="nb-link" href="${addressOf(p)}" data-go="${p}"${short && s !== l ? ` title="${l}"` : ""}>${icon(p)}<span class="lbl">${short ? s : l}</span>${p === "build" ? count() : ""}</a>`; };
const pageLinks = () => `${link("browse")}${link("practice")}<span class="nb-divider" aria-hidden="true"></span>${link("build")}
  ${link("library")}`;
const shortCourse = () => `${levelOf(state.course.level)[2]} ${subjectName(state.course.subject)}`;   // ("H Physics", as timetables write it)
const courseCtl = phone => `<button class="nb-course" data-act="course-menu" aria-haspopup="true" aria-expanded="false" title="${C ? "Change course" : "Choose a subject"}"><span class="cname">${esc(!C
  ? "Choose a subject" : phone ? shortCourse() : courseName())}</span>${icon("down", "chev")}</button>`;
function fitBar() {                                       // the course in full; short where that would be cut; then, still cut,
  const c = $(".nb-course .cname"), name = $(".brand-name"), word = $(".nb-support .lbl");   // Support left to its heart,
  if (!c) return;                                          // then the site's name to its mark (as on phones)
  const full = C && state.mode !== "phone", cut = () => c.scrollWidth > c.clientWidth;
  if (word) word.hidden = false;
  if (full) { c.textContent = courseName(); if (name) name.hidden = false; if (cut()) c.textContent = shortCourse(); }
  if (word && cut()) word.hidden = true;
  if (full && name && cut()) name.hidden = true;
}

const barHooks = [], onBar = fn => barHooks.push(fn);   // (a page's own tools in the bar, put back as the bar is made again)
function navbar() {
  const phone = state.mode === "phone", head = $("#navbar");
  head.className = `navbar mode-${state.mode}`;
  head.innerHTML = `<div class="nb-row1"><div class="nb-left">${brand(!phone)}${courseCtl(phone)}</div>
    ${phone ? "" : `<span class="nb-sep" aria-hidden="true"></span><nav class="nb-center" aria-label="Main">${pageLinks()}</nav>`}
    <div class="nb-right"><span class="nb-tools" id="nb-tools"></span>${SITE.donate ? `<a class="nb-link nb-support" href="${esc(SITE.donate[1])}" target="_blank" rel="noopener" title="Support the site" aria-label="Support the site">${icon("heart")}<span class="lbl">Support</span></a>` : ""}${iconbtn("palette", "Theme", 'data-act="theme-menu" aria-haspopup="true" aria-expanded="false"')}${iconbtn("settings", C ? "Settings" : "Settings: choose a subject first", `data-act="settings" aria-haspopup="true" aria-expanded="false"${C ? "" : " disabled"}`)}</div></div>`;   // (no course yet: the pages and settings greyed)
  const bottom = $("#bottomnav");
  bottom.innerHTML = phone ? NAV_PAGES.map(p => link(p, true)).join("") : "";
  bottom.hidden = !phone;
  setActiveNav();
  for (const fn of barHooks) fn();
  requestAnimationFrame(measureNav);
}
// The editor on a touch screen has no site bar: its own bars and its way back are enough, and the page gets back the
// height the bar took of a tablet's
function setBare(on) {
  const root = document.documentElement;
  if (root.classList.contains("bare") === on) return;
  root.classList.toggle("bare", on);
  measureNav();
}
function measureNav() {                                   // (after the bar is drawn, and as the site's width changes)
  fitBar();
  const root = document.documentElement.style;
  root.setProperty("--nav-h", `${$("#navbar").offsetHeight}px`);
  root.setProperty("--bottom-h", `${$("#bottomnav").hidden ? 0 : $("#bottomnav").offsetHeight}px`);
}
function setActiveNav() {
  const p = state.page === "question" ? "browse" : state.page;
  for (const a of $$(".app [data-go].nb-link, .pop [data-go].pop-item")) a.setAttribute("aria-current", a.dataset.go === p ? "page" : "false");
  for (const b of $$(".paper-count")) { b.textContent = state.basket.length; b.hidden = !state.basket.length; }
}

function pulseCount() { for (const b of $$(".paper-count")) { b.classList.remove("pulse"); void b.offsetWidth; b.classList.add("pulse"); } }

// ---------- popovers (sheets on phones) ----------
function openPop(anchor, content, cls = "") {
  closePop();
  const layer = document.createElement("div");
  layer.className = `pop-layer${state.mode === "phone" ? " as-sheet" : cls.includes("screen-pop") ? " as-screen" : ""}`;
  const name = anchor?.getAttribute?.("aria-label") || anchor?.title || anchor?.textContent?.trim() || "Menu";   // (named)
  layer.innerHTML = `<div class="pop ${cls}" role="dialog" aria-label="${esc(name.slice(0, 80))}">${content}</div>`;
  $("#app").appendChild(layer);
  placePop(anchor);
  layer.addEventListener("click", ev => { if (ev.target === layer) closePop(); });
  state.popAnchor = anchor;
  anchor.setAttribute("aria-expanded", "true");
  setActiveNav();
  layer.querySelector(".pop :is(button, a)")?.focus({ preventScroll: true });
}
function placePop(anchor) {
  const pop = $(".pop");
  if (pop && state.mode !== "phone" && !pop.classList.contains("screen-pop")) popBy(pop, anchor.getBoundingClientRect());
}
// A popover by what opened it (r: its box, or a point's): under it, or over it where there is more room there, no
// taller than that room (scrolling inside); from its left edge, or its right where the screen ends first (centre: its
// middle), within the screen. The site's and the editor's
function popBy(pop, r, centre = false) {
  const w = pop.offsetWidth, edge = innerWidth - 8, below = innerHeight - r.bottom - 14, above = r.top - 14, up = pop.offsetHeight > below && above > below;
  const x = centre ? r.left + r.width / 2 - w / 2 : r.left + w > edge ? Math.min(r.right, edge) - w : r.left;
  pop.style.maxHeight = `${Math.max(120, up ? above : below)}px`;
  Object.assign(pop.style, { top: `${up ? Math.max(8, r.top - 6 - pop.offsetHeight) : r.bottom + 6}px`, left: `${clamp(x, 8, edge - w)}px` });
}
function refillPop(content) { const pop = $(".pop"); if (pop) { pop.innerHTML = content; setActiveNav(); } }
const popHooks = [];                                       // (what a page's own popover ends when the site's close: the formula editor's session)
function closePop() {
  $(".pop-layer")?.remove();
  state.popAnchor?.setAttribute("aria-expanded", "false");
  state.popAnchor = null;
  if (state.cpStarEdit) { state.cpStarEdit = false; refillCourse(); }   // (the start page's picker too)
  for (const fn of popHooks) fn();
}
function settingsPop() {                                  // (Larger greyed where the screen is too narrow to draw a question larger)
  const k = ZOOMS.indexOf(state.zoom), room = state.zoom < zoomRoom() - 0.005, larger = k < ZOOMS.length - 1 && room;
  return `<div class="pop-pad stack"><span class="fgroup-title">Question size</span><div class="row between"><span>${Math.round(state.zoom * 100)}% of printed size</span>
      ${stepper('data-act="zoom"', "", ["Smaller", k > 0], [room ? "Larger" : "Larger: the screen is too narrow", larger])}</div></div>
    <div class="pop-pad pop-sep row between"><span class="pi-main"><b>Keyboard shortcuts</b><small>Press ? to view all.</small></span>
      ${switchHtml('data-keys aria-label="Keyboard shortcuts"', state.keys, "")}</div>
    <div class="pop-list pop-sep"><button class="pop-item" data-act="clear-record">${icon("trash")}<span class="pi-main"><b>Clear my practice record</b><small>Your attempts and marks in ${esc(C.name)}</small></span></button>
      <a class="pop-item" href="${addressOf("about")}" data-go="about">${icon("info")}<span class="pi-main"><b>About and privacy</b></span></a></div>`;
}

// ---------- the course picker: level cards, starred courses, nested boxes (areas, groups) in three columns; in a window
// as big as what is in it (coursePop), or as the site's start page (renderRoot). Each picker keeps its level
// (.cp-body's data-level) ----------
const coursePop = () => `<div class="cp-head"><b>Choose a course</b>${iconbtn("x", "Close", 'data-act="close-pop"')}</div>${cpPicker(state.course.level)}`;
function cpPicker(lv) {
  return `<div class="cp-cards" role="tablist" aria-label="Level">${LEVELS.map(([id, name, short]) =>
      `<button role="tab" class="cp-card" data-act="cp-level" data-v="${id}" aria-selected="${lv === id}"><b>${short}</b><span>${name}</span><small>${plural(SITE.courses.filter(c => c.level === name).length, "course")}</small></button>`).join("")}</div>
    <div class="cp-body" data-level="${lv}">${cpBody(lv)}</div>`;
}
const courseKey = (lv, s) => `${lv}|${s}`;               // (a starred course)
function cpPill(s, lv, short = false) {                    // a subject: a compact pill (or a star toggle while choosing starred courses:
  const c = state.course, starred = state.starred.has(courseKey(lv, s)), name = esc(`${short ? `${levelOf(lv)[2]} ` : ""}${subjectName(s)}`);   //  the same
  if (comingSoon(lv, s)) return `<button class="cp-pill cp-soon" data-act="cp-soon" data-level="${lv}" data-subject="${esc(s)}" aria-disabled="true" aria-label="${name}: coming soon">${name}</button>`;   // (its "Coming soon" on hover or a tap: nav.css)
  if (state.cpStarEdit) return `<button class="cp-pill" data-act="cp-star" data-level="${lv}" data-subject="${esc(s)}" aria-pressed="${starred}" title="${starred ? "Unstar" : "Star"} ${esc(courseName({ level: lv, subject: s }))}">${name}${icon(starred ? "starfill" : "star", "cp-star")}</button>`;
  const data = courseWithData(lv, s), tag = data ? `a href="${addressOf("home", null, data.id)}"` : "button";   // (a course's link, so a search engine
  return `<${tag} class="cp-pill" data-act="cp-pick" data-level="${lv}" data-subject="${esc(s)}" aria-current="${c.level === lv && c.subject === s}" title="${esc(courseName({ level: lv, subject: s }))}">${name}</${tag.split(" ")[0]}>`;
}                                                          //  pill, its star on its corner, so nothing moves; reading the site's start page finds every course)
// every level's boxes drawn, one over another, the others hidden: the window as tall as the tallest level's, so it keeps
// its size as the level changes
function cpBody(lv) {
  return cpStarred(lv) + `<div class="cp-levels">${LEVELS.map(([l]) => `<div class="cp-boxes${l === lv ? " on" : ""}">${cpBoxes(l)}</div>`).join("")}</div>`;
}
function cpBoxes(lv) {                                     // a level's areas in their columns (CP_COLUMNS)
  const sub = ([g, ss]) => `<div class="cp-sub"><h4 class="cp-sub-h">${esc(g)}</h4><div class="cp-pills">${ss.map(s => cpPill(s, lv)).join("")}</div></div>`;
  const box = area => {
    const [, all, tint] = CATALOGUE.find(([a]) => a === area);
    const groups = all.map(([g, ss]) => [g, ss.filter(s => courseWithData(lv, s) || comingSoon(lv, s))]).filter(([, ss]) => ss.length);
    return groups.length ? `<section class="cp-box" style="--area: var(--u-${tint})"><h3 class="cp-box-h">${esc(area)}</h3><div class="cp-subs">${groups.map(sub).join("")}</div></section>` : "";
  };
  const cols = CP_COLUMNS.map(areas => areas.map(box).filter(Boolean));
  cols.reduce((a, c) => c.length < a.length ? c : a).push(box(CP_LAST));
  return cols.map(c => `<div class="cp-col">${c.join("")}</div>`).join("");
}
function cpStarred(lv) {                                   // starred courses first, at any level; Choose starred turns the pills into star toggles
  const cs = [...state.starred].map(k => k.split("|"));
  return `<div class="cp-short"><div class="cp-short-head"><h4 class="cp-sub-h">Starred</h4>${state.cpStarEdit ? `<span class="cp-edithint" title="Tap subjects below to star or unstar them at ${esc(levelOf(lv)[1])}; change the level above for others">Tap a subject to star it at ${esc(levelOf(lv)[1])}</span>` : ""}
      ${btn(state.cpStarEdit ? "Done" : "Choose starred", state.cpStarEdit ? "check" : "star", { kind: "ghost", sm: true, attrs: 'data-act="cp-star-edit"' })}</div>
    ${cs.length ? `<div class="cp-pills">${cs.map(([l, s]) => cpPill(s, l, true)).join("")}</div>` : `<p class="hint">Starred courses appear here.</p>`}</div>`;   // (the same while choosing: nothing moves)
}
function refillCourse() {                                  // (every picker shown: the start page's and the window's)
  for (const b of $$(".cp-body")) b.innerHTML = cpBody(b.dataset.level);
  setActiveNav();
}
async function pickCourse(level, subject) {                // (only a course with questions can be picked)
  closePop();
  const data = courseWithData(level, subject);
  if (!data) return;
  if (data.id === C?.id && state.page) return store.set("course", C.id);
  const page = !state.page ? "home" : ["question", "edit"].includes(state.page) ? "browse" : state.page;   // (the same page of the course now shown; a question's
  const url = addressOf(page, page === state.page ? state.arg : null, data.id);                            //  page or the editor: Browse; from the site's start page: the course's)
  $("#main").innerHTML = `<p class="hint loading">Loading ${esc(data.name)}…</p>`;
  arriving = url;                                           // (the site updated since: loaded anew there, app.js siteUpdated)
  try { await loadCourse(data.id); } catch (err) { if (!reloading) toast(`${data.name} failed to load (${err.message})`); return render(); }
  state.course = { level, subject };
  history.pushState(null, "", url);
  navbar();
  moved();
}

// ---------- actions ----------
document.addEventListener("change", ev => { if ("keys" in ev.target.dataset) { state.keys = ev.target.checked; store.set("keys", state.keys); } });
document.addEventListener("click", ev => {
  const t = ev.target.closest("[data-act]");
  if (!t || t.disabled) return;
  const d = t.dataset;
  switch (d.act) {
    case "course-menu": return openPop(t, coursePop(), "cp screen-pop");
    case "close-pop": return closePop();
    case "cp-level": {
      for (const b of t.parentElement.children) b.setAttribute("aria-selected", String(b === t));
      const body = t.parentElement.parentElement.querySelector(".cp-body");
      body.dataset.level = d.v;
      body.innerHTML = cpBody(d.v);
      return setActiveNav();
    }
    case "cp-star": {
      const k = courseKey(d.level, d.subject);
      const v = store.change("starred-courses", [], list => { const i = list.indexOf(k); if (i >= 0) list.splice(i, 1); else list.push(k); });   // (as stored)
      state.starred = new Set(v);
      return refillCourse();
    }
    case "cp-star-edit": state.cpStarEdit = !state.cpStarEdit; return refillCourse();
    case "cp-soon": t.classList.remove("tip"); void t.offsetWidth; t.classList.add("tip"); return;   // (its bubble again from the start)
    case "cp-pick": if (!(ev.ctrlKey || ev.metaKey || ev.shiftKey)) pickCourse(d.level, d.subject); return;   // (a course's link: Ctrl, Cmd or Shift the browser's own, a tab or a window)
    case "settings": return openPop(t, settingsPop(), "settings-pop");
    case "clear-record": closePop(); return clearRecord();
    case "theme-menu": return openPop(t, themePop(), "theme-pop");
    case "set-theme": return setTheme(d.v);
    case "set-scheme": return setScheme(d.v);
    case "set-font": return setFont(d.v);
    case "set-corners": return setCorners(d.v);
  }
});
