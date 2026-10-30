// The navigation bar and its course picker. The bar: the logo, a line, the course as one menu (in full; short where
// cut: fitCourse), the page links in two groups (Browse, Practice | Paper builder with its count, My library), the
// current page solid, a line under the bar, which stays in view; on the right a theme menu and a settings gear; short
// labels on tablets, tabs at the bottom on phones. The course picker covers the page: level cards (N5 / H / AH),
// starred courses, then nested boxes of subjects by curriculum area and group, with the short names timetables use; a
// course with questions (SITE.courses) loads when picked, one the site will take later is greyed out.

// ---------- the courses the site takes (docs/courses/subjects.md: only questions practised one at a time; 69 courses):
// curriculum areas, each with groups of subjects, and the subjects it does not take at a level (not offered there, no
// exam, or left out) ----------
const CATALOGUE = [
  ["STEM", [["Sciences", ["Biology", "Chemistry", "Environmental Science", "Human Biology", "Physics"]],
            ["Mathematics", ["Applications of Mathematics", "Mathematics", "Mathematics of Mechanics", "Statistics"]],
            ["Technologies", ["Computing Science", "Design and Manufacture", "Electronics", "Engineering Science", "Fashion and Textile Technology",
                              "Graphic Communication"]]]],
  ["Social studies", [["People, past and place", ["Classical Studies", "Geography", "History", "Modern Studies"]],
                      ["Ideas and beliefs", ["Philosophy", "Psychology", "Religious, Moral and Philosophical Studies", "Sociology"]]]],
  ["Business", [["Business and economics", ["Business Management", "Economics"]], ["Accounts and administration", ["Accounting", "Administration and IT"]]]],
  ["Expressive arts", [["Art and design", ["Art and Design", "Photography"]], ["Performing arts", ["Dance"]], ["Media", ["Media"]]]],
  ["Health and wellbeing", [["Physical education", ["Physical Education"]],
                            ["Food and care", ["Care", "Childcare and Development", "Health and Food Technology", "Practical Cookery"]]]],
];
const NOT_TAKEN = {
  n5: ["Human Biology", "Mathematics of Mechanics", "Statistics", "Administration and IT", "Photography", "Physical Education", "Childcare and Development",
       "Accounting", "Dance"],
  higher: ["Mathematics of Mechanics", "Statistics", "Electronics", "Modern Studies", "Religious, Moral and Philosophical Studies", "Media", "Practical Cookery",
           "Accounting", "Dance"],
  ah: ["Environmental Science", "Human Biology", "Applications of Mathematics", "Electronics", "Fashion and Textile Technology", "Geography", "Modern Studies", "Philosophy",
       "Psychology", "Religious, Moral and Philosophical Studies", "Sociology", "Administration and IT", "Art and Design", "Photography", "Dance", "Media",
       "Physical Education", "Care", "Childcare and Development", "Practical Cookery", "Accounting"],
};
const SHORT_NAMES = {                                       // (the names timetables use)
  "Applications of Mathematics": "Apps of Maths", "Mathematics of Mechanics": "Maths of Mechanics",
  "Computing Science": "Computing", "Design and Manufacture": "D&M", "Fashion and Textile Technology": "Fashion and Textiles", "Graphic Communication": "Graphic Comm",
  "Religious, Moral and Philosophical Studies": "RMPS", "Business Management": "Business", "Administration and IT": "Admin and IT",
  "Physical Education": "PE", "Health and Food Technology": "Food Tech", "Practical Cookery": "Cookery", "Childcare and Development": "Childcare",
};
const offered = (s, lv) => !NOT_TAKEN[lv].includes(s);
const SUBJECTS = Object.fromEntries(LEVELS.map(([id]) => [id, CATALOGUE.flatMap(([, groups]) => groups.flatMap(([, ss]) => ss)).filter(s => offered(s, id))]));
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
const brand = (nameShown = true) => `<a class="brand" href="${C ? addressOf("home") : BASE_PATH}" ${C ? 'data-go="home"' : 'data-act="landing-home"'} aria-label="${esc(SITE.name)}, the start page"><span class="brand-mark">${logo()}</span>${nameShown ? `<span class="brand-name">${esc(SITE.name)}</span>` : ""}</a>`;
const link = (p, short = state.mode === "tablet") => { const [, l, s] = pageLabel(p);
  if (!C) return `<span class="nb-link nb-off" aria-disabled="true" title="${l}: choose a subject first">${icon(p)}<span class="lbl">${short ? s : l}</span></span>`;   // (the landing page: greyed)
  return `<a class="nb-link" href="${addressOf(p)}" data-go="${p}"${short && s !== l ? ` title="${l}"` : ""}>${icon(p)}<span class="lbl">${short ? s : l}</span>${p === "build" ? count() : ""}</a>`; };
const pageLinks = () => `${link("browse")}${link("practice")}<span class="nb-divider" aria-hidden="true"></span>${link("build")}
  ${link("library")}`;
const shortCourse = () => `${levelOf(state.course.level)[2]} ${subjectName(state.course.subject)}`;   // ("H Physics", as timetables write it)
const courseCtl = phone => `<button class="nb-course" data-act="course-menu" aria-haspopup="true" aria-expanded="false" title="${C ? "Change course" : "Choose a subject"}"><span class="cname">${esc(!C
  ? "Choose a subject" : phone ? shortCourse() : courseName())}</span>${icon("down", "chev")}</button>`;
function fitCourse() {                                     // the course in full; short where that would be cut; then, still cut,
  const c = $(".nb-course .cname"), name = $(".brand-name");   // the site's name left to its mark (as on phones)
  if (!c || !C || state.mode === "phone") return;
  c.textContent = courseName();
  if (name) name.hidden = false;
  if (c.scrollWidth > c.clientWidth) c.textContent = shortCourse();
  if (c.scrollWidth > c.clientWidth && name) name.hidden = true;
}

function navbar() {
  const phone = state.mode === "phone", head = $("#navbar");
  head.className = `navbar mode-${state.mode}`;
  head.innerHTML = `<div class="nb-row1"><div class="nb-left">${brand(!phone)}${courseCtl(phone)}</div>
    ${phone ? "" : `<span class="nb-sep" aria-hidden="true"></span><nav class="nb-center" aria-label="Main">${pageLinks()}</nav>`}
    <div class="nb-right">${iconbtn("palette", "Theme", 'data-act="theme-menu" aria-haspopup="true" aria-expanded="false"')}${iconbtn("settings", C ? "Settings" : "Settings: choose a subject first", `data-act="settings" aria-haspopup="true" aria-expanded="false"${C ? "" : " disabled"}`)}</div></div>`;   // (the landing page: the pages and settings greyed, there being no course yet)
  const bottom = $("#bottomnav");
  bottom.innerHTML = phone ? NAV_PAGES.map(p => link(p, true)).join("") : "";
  bottom.hidden = !phone;
  setActiveNav();
  requestAnimationFrame(measureNav);
}
function measureNav() {                                   // (after the bar is drawn, and as the site's width changes)
  fitCourse();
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
  const name = anchor?.getAttribute?.("aria-label") || anchor?.title || anchor?.textContent?.trim() || "Menu";   // (named: )
  layer.innerHTML = `<div class="pop ${cls}" role="dialog" aria-label="${esc(name.slice(0, 80))}">${content}</div>`;
  $("#app").appendChild(layer);
  placePop(anchor);
  layer.addEventListener("click", ev => { if (ev.target === layer) closePop(); });
  state.popAnchor = anchor;
  anchor.setAttribute("aria-expanded", "true");
  setActiveNav();
  layer.querySelector(".pop :is(button, a)")?.focus({ preventScroll: true });
}
function placePop(anchor) {                                // (under its button, or above it where there is more room there)
  const pop = $(".pop");
  if (!pop || state.mode === "phone" || pop.classList.contains("screen-pop")) return;
  const r = anchor.getBoundingClientRect(), w = pop.offsetWidth, edge = innerWidth - 8;
  const left = r.left + w > edge ? Math.max(8, Math.min(r.right, edge) - w) : r.left;
  const below = innerHeight - r.bottom - 14, above = r.top - 14, up = pop.offsetHeight > below && above > below;
  pop.style.maxHeight = `${Math.max(120, up ? above : below)}px`;
  Object.assign(pop.style, { top: `${up ? Math.max(8, r.top - 6 - pop.offsetHeight) : r.bottom + 6}px`, left: `${left}px` });
}
function refillPop(content) { const pop = $(".pop"); if (pop) { pop.innerHTML = content; setActiveNav(); } }
const popHooks = [];                                       // (what a page's own popover ends when the site's close: the formula editor's session)
function closePop() {
  $(".pop-layer")?.remove();
  state.popAnchor?.setAttribute("aria-expanded", "false");
  state.popAnchor = null;
  state.cpLevel = null; state.cpStarEdit = false;
  for (const fn of popHooks) fn();
}
function settingsPop() {                                  // (Larger greyed where the screen is too narrow to draw a question larger)
  const k = ZOOMS.indexOf(state.zoom), room = state.zoom < zoomRoom() - 0.005, larger = k < ZOOMS.length - 1 && room;
  return `<div class="pop-pad stack"><span class="fgroup-title">Question size</span><div class="row between"><span>${Math.round(state.zoom * 100)}% of printed size</span>
      <span class="stepper">${iconbtn("minus", "Smaller", `data-act="zoom" data-d="-1" ${k > 0 ? "" : "disabled"}`)}${iconbtn("plus", room ? "Larger" : "Larger: the screen is too narrow", `data-act="zoom" data-d="1" ${larger ? "" : "disabled"}`)}</span></div></div>
    <div class="pop-list pop-sep"><button class="pop-item" data-act="clear-record">${icon("trash")}<span class="pi-main"><b>Clear my practice record</b><small>What you tried in ${esc(C.name)}, and your marks</small></span></button>
      <a class="pop-item" href="${addressOf("about")}" data-go="about">${icon("info")}<span class="pi-main"><b>About and privacy</b></span></a></div>`;
}

// ---------- the course picker: it covers the page; level cards, starred courses, nested boxes (areas, groups) ----------
function coursePop() {
  const lv = state.cpLevel || state.course.level;
  return `<div class="cp-head"><b>Choose a course</b>${iconbtn("x", "Close", 'data-act="close-pop"')}</div>
    <div class="cp-cards" role="tablist" aria-label="Level">${LEVELS.map(([id, name, short]) =>
      `<button role="tab" class="cp-card" data-act="cp-level" data-v="${id}" aria-selected="${lv === id}"><b>${short}</b><span>${name}</span><small>${plural(SITE.courses.filter(c => c.level === name).length, "course")}</small></button>`).join("")}</div>
    ${LEVELS.some(([id]) => SUBJECTS[id].some(s => !courseWithData(id, s))) ? `<p class="cp-greyed">Greyed subjects are coming soon.</p>` : ""}
    <div class="cp-body" data-level="${lv}">${cpBody(lv)}</div>`;
}
const courseKey = (lv, s) => `${lv}|${s}`;               // (a starred course)
function cpPill(s, lv, short = false) {                    // a subject: a compact pill (or a star toggle while choosing starred courses:
  const c = state.course, starred = state.starred.has(courseKey(lv, s)), name = esc(`${short ? `${levelOf(lv)[2]} ` : ""}${subjectName(s)}`);   //  the same
  const has = !!courseWithData(lv, s);                     //  pill, its star on its corner, so nothing moves; one without questions
  if (state.cpStarEdit) return `<button class="cp-pill${has ? "" : " cp-later"}" data-act="cp-star" data-level="${lv}" data-subject="${esc(s)}" aria-pressed="${starred}" title="${starred ? "Unstar" : "Star"} ${esc(courseName({ level: lv, subject: s }))}">${name}${icon(starred ? "starfill" : "star", "cp-star")}</button>`;
  if (!has) return `<button class="cp-pill cp-soon" data-act="cp-soon" aria-disabled="true" aria-label="${esc(courseName({ level: lv, subject: s }))}: coming soon">${name}</button>`;
  return `<button class="cp-pill" data-act="cp-pick" data-level="${lv}" data-subject="${esc(s)}" aria-current="${c.level === lv && c.subject === s}" title="${esc(courseName({ level: lv, subject: s }))}">${name}</button>`;
}                                                          //  yet: greyed out, not picked, Coming Soon over it: cpSoon)
// A course still to come: "Coming Soon" over it at once where the mouse points, or for a moment where it is tapped (a
// touch screen's: the maintainer, 2026-10-28; a title's tooltip comes late, and never on a disabled button or a tap)
let cpSoonTimer = 0;
function cpSoon(pill, hold = 0) {
  clearTimeout(cpSoonTimer);
  let tip = $("#cp-tip");
  if (!pill) return tip?.remove();
  if (!tip) document.body.appendChild(tip = html(`<div id="cp-tip" class="cp-tip" role="tooltip">Coming Soon</div>`).firstChild);
  const r = pill.getBoundingClientRect(), h = tip.offsetHeight, above = r.top - h - 6 >= 4;   // (over it, or under it at the screen's top)
  Object.assign(tip.style, { left: `${r.left + r.width / 2}px`, top: `${above ? r.top - h - 6 : r.bottom + 6}px` });
  if (hold) cpSoonTimer = setTimeout(() => cpSoon(null), hold);
}
document.addEventListener("pointerover", ev => { if (ev.pointerType === "mouse") cpSoon(ev.target.closest?.(".cp-soon")); });
addEventListener("scroll", () => cpSoon(null), { capture: true, passive: true });
function cpBody(lv) {
  const tree = CATALOGUE.map(([area, groups]) => [area, groups.map(([g, ss]) => [g, ss.filter(s => offered(s, lv))]).filter(([, ss]) => ss.length)]).filter(([, gs]) => gs.length);
  const sub = ([g, ss]) => `<div class="cp-sub"><h4 class="cp-sub-h">${esc(g)}</h4><div class="cp-pills">${ss.map(s => cpPill(s, lv)).join("")}</div></div>`;
  const most = Math.max(...tree.map(([, gs]) => gs.flatMap(([, ss]) => ss).length)), wide = tree.findIndex(([, gs]) => gs.flatMap(([, ss]) => ss).length === most);
  // the area with the most subjects across the whole width, its groups side by side; the others in one row under it,
  // as wide and as tall as each other
  return cpStarred(lv) + `<div class="cp-boxes" style="--cp-n:${Math.max(1, tree.length - 1)}">${tree.map(([area, groups], k) => `<section class="cp-box${k === wide ? " cp-wide" : ""}">
      <h3 class="cp-box-h">${esc(area)}</h3><div class="cp-subs">${groups.map(sub).join("")}</div></section>`).join("")}</div>`;
}
function cpStarred(lv) {                                   // starred courses first, at any level; Choose starred turns the pills into star toggles
  const cs = [...state.starred].map(k => k.split("|"));
  return `<div class="cp-short"><div class="cp-short-head"><h4 class="cp-sub-h">Starred</h4>${state.cpStarEdit ? `<span class="cp-edithint" title="Tap subjects below to star or unstar them at ${esc(levelOf(lv)[1])}; change the level above for others">Tap a subject to star it at ${esc(levelOf(lv)[1])}</span>` : ""}
      ${btn(state.cpStarEdit ? "Done" : "Choose starred", state.cpStarEdit ? "check" : "star", { kind: "ghost", sm: true, attrs: 'data-act="cp-star-edit"' })}</div>
    ${cs.length ? `<div class="cp-pills">${cs.map(([l, s]) => cpPill(s, l, true)).join("")}</div>` : `<p class="hint">Star courses to place them here.</p>`}</div>`;   // (the same while choosing: nothing moves)
}
function refillCourse() {
  const b = $(".cp-body");
  if (b) { b.innerHTML = cpBody(b.dataset.level); setActiveNav(); }
}
async function pickCourse(level, subject) {                // (only a course with questions can be picked)
  closePop();
  const data = courseWithData(level, subject), first = !store.get("course");   // (a first visit's first choice: in place of
  if (!data) return;                                                           //  its stand-in, Back not returning to it)
  if (data.id === C?.id) return store.set("course", C.id);
  $("#main").innerHTML = `<p class="hint loading">Loading ${esc(data.name)}…</p>`;
  try { await loadCourse(data.id); } catch (err) { toast(`Could not load ${data.name} (${err.message})`); return render(); }
  state.course = { level, subject };                        // (the same page of the course now shown; a question's page or the editor: Browse)
  const page = !state.page ? "home" : ["question", "edit"].includes(state.page) ? "browse" : state.page;   // (from the landing page: the start page)
  history[first ? "replaceState" : "pushState"](null, "", addressOf(page, page === state.page ? state.arg : null));
  navbar();
  moved();
}

// ---------- actions ----------
document.addEventListener("click", ev => {
  const t = ev.target.closest("[data-act]");
  if (!t || t.disabled) return;
  const d = t.dataset;
  switch (d.act) {
    case "course-menu": return openPop(t, coursePop(), "cp screen-pop");
    case "close-pop": return closePop();
    case "cp-soon": return cpSoon(t, 1500);
    case "cp-level":
      state.cpLevel = d.v;
      for (const b of t.parentElement.children) b.setAttribute("aria-selected", String(b === t));
      $(".cp-body").dataset.level = d.v;
      return refillCourse();
    case "cp-star": {
      const k = courseKey(d.level, d.subject);
      if (state.starred.has(k)) state.starred.delete(k); else state.starred.add(k);
      store.set("starred-courses", [...state.starred]);
      return refillCourse();
    }
    case "cp-star-edit": state.cpStarEdit = !state.cpStarEdit; return refillCourse();
    case "cp-pick": return pickCourse(d.level, d.subject);
    case "settings": return openPop(t, settingsPop(), "settings-pop");
    case "clear-record": closePop(); return clearRecord();
    case "theme-menu": return openPop(t, themePop(), "theme-pop");
    case "set-theme": closePop(); return setTheme(d.v);
    case "set-scheme": return setScheme(d.v);
    case "set-font": return setFont(d.v);
    case "set-corners": return setCorners(d.v);
  }
});
