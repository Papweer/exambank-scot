// The navigation bar and its course picker. Decided in round 2 (2026-10-14): the logo, then the course as one menu
// (written in full; nested boxes of subjects, starred subjects first), then the page links in two groups (Browse,
// Practice | Paper builder with its count, My library as a menu of Saved papers and My questions), the current
// page a grey pill, a line under the bar, the bar hiding while scrolling down; short labels on tablets, tabs at the
// bottom on phones. What is still open is an option (options.json): how the bar is set off from the page, the
// divider between the course and the pages, the theme switch, the settings button, how the subject boxes fit, the
// subjects' names, the level selector. Concatenated after app.js by build.py.

// ---------- courses ----------
const LEVELS = [["n5", "National 5", "N5"], ["higher", "Higher", "H"], ["ah", "Advanced Higher", "AH"]];   // (the short forms wherever space is short)
// The course catalogue a full site might carry (illustrative; only Higher Physics has questions): curriculum areas,
// each with groups of subjects, and the subjects a level does not offer.
const CATALOGUE = [
  ["STEM", [["Sciences", ["Biology", "Chemistry", "Environmental Science", "Human Biology", "Physics"]],
            ["Mathematics", ["Applications of Mathematics", "Mathematics", "Mathematics of Mechanics", "Statistics"]],
            ["Technologies", ["Computing Science", "Design and Manufacture", "Engineering Science", "Fashion and Textile Technology", "Graphic Communication",
                              "Practical Electronics", "Practical Metalworking", "Practical Woodworking"]]]],
  ["Languages", [["English and Gaelic", ["English", "Gaelic (Learners)", "Gàidhlig"]],
                 ["Modern languages", ["Cantonese", "French", "German", "Italian", "Mandarin", "Spanish", "Urdu"]],
                 ["Classical languages", ["Latin"]]]],
  ["Social studies", [["People, past and place", ["Classical Studies", "Geography", "History", "Modern Studies", "People and Society"]],
                      ["Ideas and beliefs", ["Philosophy", "Politics", "Psychology", "Religious, Moral and Philosophical Studies", "Sociology"]]]],
  ["Business", [["Business and economics", ["Business Management", "Economics"]], ["Accounts and administration", ["Accounting", "Administration and IT"]]]],
  ["Expressive arts", [["Art and design", ["Art and Design", "Photography"]], ["Performing arts", ["Dance", "Drama", "Music", "Music Technology"]], ["Media", ["Media"]]]],
  ["Health and wellbeing", [["Physical education", ["Physical Education"]], ["Food and care", ["Care", "Health and Food Technology", "Practical Cake Craft", "Practical Cookery"]]]],
];
const NOT_OFFERED = {
  n5: ["Human Biology", "Mathematics of Mechanics", "Statistics", "Philosophy", "Politics", "Psychology", "Sociology", "Economics", "Photography", "Care"],
  higher: ["Mathematics of Mechanics", "Statistics", "Practical Electronics", "Practical Metalworking", "Practical Woodworking", "Practical Cake Craft",
           "Practical Cookery", "People and Society"],
  ah: ["Environmental Science", "Human Biology", "Applications of Mathematics", "Fashion and Textile Technology", "Practical Electronics", "Practical Metalworking",
       "Practical Woodworking", "Gaelic (Learners)", "Cantonese", "Urdu", "People and Society", "Philosophy", "Politics", "Psychology", "Sociology",
       "Administration and IT", "Photography", "Media", "Music Technology", "Care", "Health and Food Technology", "Practical Cake Craft", "Practical Cookery"],
};
const SHORT_NAMES = {                                       // (the names timetables use, for the Subject names option)
  "Applications of Mathematics": "Apps of Maths", "Mathematics of Mechanics": "Maths of Mechanics", "Environmental Science": "Env Science",
  "Computing Science": "Computing", "Fashion and Textile Technology": "Fashion and Textiles", "Graphic Communication": "Graphic Comm",
  "Practical Electronics": "Electronics", "Practical Metalworking": "Metalwork", "Practical Woodworking": "Woodwork", "Gaelic (Learners)": "Gaelic Learners",
  "Religious, Moral and Philosophical Studies": "RMPS", "Business Management": "Business", "Administration and IT": "Admin and IT",
  "Music Technology": "Music Tech", "Physical Education": "PE", "Health and Food Technology": "Food Tech", "Practical Cake Craft": "Cake Craft",
  "Practical Cookery": "Cookery",
};
const ALL_SUBJECTS = CATALOGUE.flatMap(([, groups]) => groups.flatMap(([, ss]) => ss));
const offered = (s, lv) => !NOT_OFFERED[lv].includes(s);
const SUBJECTS = Object.fromEntries(LEVELS.map(([id]) => [id, ALL_SUBJECTS.filter(s => offered(s, id))]));
const areaOf = s => CATALOGUE.find(([, groups]) => groups.some(([, ss]) => ss.includes(s)))[0];
const levelOf = id => LEVELS.find(l => l[0] === id);
const courseName = (c = state.course, short = false) => `${levelOf(c.level)[short ? 2 : 1]} ${c.subject}`;
const subjectName = s => state.nav.names === "short" ? SHORT_NAMES[s] || s : s;
const hasQuestions = c => c.level === "higher" && c.subject === "Physics";
const MODES = [[1024, "desktop"], [720, "tablet"], [0, "phone"]];  // (by the site's width)

// ---------- the bar ----------
const NAV_PAGES = ["browse", "practice", "build", "library"];   // (the library: a menu on the bar, a page with two tabs on phones)
const LIB = ["library", "papers", "mine"];
const pageLabel = p => PAGES.find(x => x[0] === p) || [p, "Kit", "Kit"];
const count = () => `<b class="badge paper-count">${state.basket.length}</b>`;
const isDark = () => getComputedStyle(document.documentElement).colorScheme === "dark";
const brand = (nameShown = true) => `<a class="brand" href="#" data-go="browse" aria-label="Question bank, home"><span class="brand-mark">${icon("wave")}</span>${nameShown ? `<span class="brand-name">Question bank</span>` : ""}</a>`;
const link = (p, short = state.mode === "tablet") => { const [, l, s] = pageLabel(p);
  return `<a class="nb-link" href="#" data-go="${p}" title="${l}">${icon(p)}<span class="lbl">${short ? s : l}</span>${p === "build" ? count() : ""}</a>`; };
const pageLinks = () => `${link("browse")}${link("practice")}<span class="nb-divider" aria-hidden="true"></span>${link("build")}
  <button class="nb-link nb-group" data-act="library-menu" data-pages="papers mine library" aria-haspopup="true" aria-expanded="false" title="My library">${icon("library")}<span class="lbl">${state.mode === "tablet" ? "Library" : "My library"}</span>${icon("down", "chev")}</button>`;

function courseCtl(phone) {
  const c = state.course, inBar = state.nav.level === "bar" && !phone;
  const levels = inBar ? `<div class="tabs choice nb-levels" role="tablist" aria-label="Level">${LEVELS.map(([id, name, short]) =>
    `<button role="tab" data-act="bar-level" data-v="${id}" aria-selected="${c.level === id}" title="${name}">${short}</button>`).join("")}</div>` : "";
  const name = inBar ? subjectName(c.subject) : phone ? `${levelOf(c.level)[2]} ${subjectName(c.subject)}` : courseName(c);
  return `${levels}<button class="nb-course" data-act="course-menu" aria-haspopup="true" aria-expanded="false" title="${inBar ? "Change subject" : "Change course"}"><span class="cname">${esc(name)}</span>${icon("down", "chev")}</button>`;
}
function themeCtl() {
  const dark = isDark();
  switch (state.nav.theme) {
    case "pair": return `<div class="tabs choice nb-theme-pair" role="group" aria-label="Theme">${[["light", "sun", "Light"], ["dark", "moon", "Dark"]].map(([v, ic, l]) =>
      `<button data-act="set-theme" data-v="${v}" aria-selected="${(v === "dark") === dark}" title="${l}" aria-label="${l} theme">${icon(ic)}</button>`).join("")}</div>`;
    case "switch": return `<label class="switch nb-theme-switch" title="Dark theme">${icon("sun")}<input type="checkbox" id="theme-switch" ${dark ? "checked" : ""} aria-label="Dark theme"><span class="track"><i></i></span>${icon("moon")}</label>`;
    case "menu": return iconbtn("palette", "Theme", 'data-act="theme-menu" aria-haspopup="true" aria-expanded="false"');
    default: return iconbtn(dark ? "sun" : "moon", dark ? "Light theme" : "Dark theme", 'data-act="theme"');
  }
}
const settingsCtl = phone => state.nav.settings === "labelled" && !phone
  ? `<button class="btn nb-settings" data-act="settings" aria-haspopup="true" aria-expanded="false" title="Settings">${icon("settings")}<span class="lbl">Settings</span></button>`
  : iconbtn("settings", "Settings", 'data-act="settings" aria-haspopup="true" aria-expanded="false"');

function navbar() {
  const o = state.nav, phone = state.mode === "phone", head = $("#navbar"), app = $("#app");
  Object.assign(app.dataset, { sep: o.sep, divider: o.divider });
  head.className = `navbar mode-${state.mode}`;
  head.innerHTML = `<div class="nb-row1"><div class="nb-left">${brand(!phone)}${courseCtl(phone)}</div>
    ${phone ? "" : `${o.divider === "line" ? `<span class="nb-sep" aria-hidden="true"></span>` : ""}<nav class="nb-center" aria-label="Main">${pageLinks()}</nav>`}
    <div class="nb-right">${themeCtl()}${settingsCtl(phone)}</div></div>`;
  const bottom = $("#bottomnav");
  bottom.innerHTML = phone ? NAV_PAGES.map(p => link(p, true)).join("") : "";
  bottom.hidden = !phone;
  head.classList.remove("nb-hidden");
  document.documentElement.style.removeProperty("--sticky-top");
  setActiveNav();
  requestAnimationFrame(measureNav);
  showWidth(app.clientWidth);
}
function measureNav() {
  const root = document.documentElement.style;
  root.setProperty("--nav-h", `${$("#navbar").offsetHeight}px`);
  root.setProperty("--bottom-h", `${$("#bottomnav").hidden ? 0 : $("#bottomnav").offsetHeight}px`);
}
function showWidth(w) {
  $("#proto-mode").textContent = `Site ${Math.round(w)} px wide: ${state.mode} layout`;
  const o = $("#opts-w");
  if (o) o.textContent = `${Math.round(w)} px · ${state.mode}`;
}
function setActiveNav() {
  const p = state.page === "question" ? "browse" : state.page;
  const here = go => go === p || (go === "library" && LIB.includes(p));
  for (const a of $$(".app [data-go].nb-link, .pop [data-go].pop-item")) a.setAttribute("aria-current", here(a.dataset.go) ? "page" : "false");
  for (const b of $$(".nb-group[data-pages]")) b.setAttribute("aria-current", b.dataset.pages.split(" ").some(here) ? "page" : "false");
  for (const b of $$(".paper-count")) { b.textContent = state.basket.length; b.hidden = !state.basket.length; }
}
function setTheme(t) {
  if (t === "system") delete document.documentElement.dataset.theme; else document.documentElement.dataset.theme = t;
  navbar();
}

// ---------- popovers (sheets on phones) ----------
function openPop(anchor, content, cls = "") {
  closePop();
  const layer = document.createElement("div");
  layer.className = `pop-layer${state.mode === "phone" ? " as-sheet" : cls.includes("screen-pop") ? " as-screen" : ""}`;
  layer.innerHTML = `<div class="pop ${cls}" role="dialog">${content}</div>`;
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
  if (!pop || state.mode === "phone" || pop.classList.contains("screen-pop")) return;
  if (pop.classList.contains("bar-pop")) {                // (as wide as the bar, under it)
    const a = $("#app").getBoundingClientRect(), nb = $("#navbar").getBoundingClientRect();
    Object.assign(pop.style, { top: `${nb.bottom + 6}px`, left: `${a.left + 8}px`, width: `${a.width - 16}px` });
    return;
  }
  const r = anchor.getBoundingClientRect(), w = pop.offsetWidth;
  const edge = innerWidth - (state.optsOpen && innerWidth >= 900 ? state.optsW : 0) - 8;   // (clear of the options panel)
  const left = r.left + w > edge ? Math.max(8, Math.min(r.right, edge) - w) : r.left;
  Object.assign(pop.style, { top: `${r.bottom + 6}px`, left: `${left}px` });
}
function refillPop(content) { const pop = $(".pop"); if (pop) { pop.innerHTML = content; setActiveNav(); } }
function closePop() {
  $(".pop-layer")?.remove();
  state.popAnchor?.setAttribute("aria-expanded", "false");
  state.popAnchor = null;
  state.cpLevel = null; state.cpArea = null; state.cpStarEdit = false;
}
const pageItem = p => { const [, l] = pageLabel(p);
  return `<a class="pop-item" href="#" data-go="${p}">${icon(p)}<span class="pi-main"><b>${l}</b><small>${PAGE_NOTES[p]}</small></span></a>`; };
function settingsPop() {
  return `<div class="pop-pad stack"><span class="fgroup-title">Question size</span><div class="row between"><span>${Math.round(state.zoom * 100)}% of the printed size</span>
      <span class="stepper">${iconbtn("minus", "Smaller", 'data-act="zoom" data-d="-1"')}${iconbtn("plus", "Larger", 'data-act="zoom" data-d="1"')}</span></div></div>
    <div class="pop-list pop-sep"><button class="pop-item" data-act="help">${icon("help")}<span class="pi-main"><b>Help</b></span></button>
      <button class="pop-item" data-act="about">${icon("info")}<span class="pi-main"><b>About this site</b></span></button></div>`;
}
function themePop() {
  const t = document.documentElement.dataset.theme || "system";
  return `<div class="pop-list">${[["light", "sun", "Light"], ["dark", "moon", "Dark"], ["system", "monitor", "Match this device"]].map(([v, ic, l]) =>
    `<button class="pop-item" data-act="set-theme" data-v="${v}" aria-current="${t === v}">${icon(ic)}<span class="pi-main"><b>${l}</b></span>${t === v ? icon("check") : ""}</button>`).join("")}</div>
    <p class="hint pop-pad pop-sep">More themes come later.</p>`;
}

// ---------- the course picker: the level, then nested boxes of subjects (curriculum areas, their groups) ----------
const POP_CLASS = { columns: "wide-pop", dense: "wide-pop", tabs: "area-pop", wide: "bar-pop", screen: "screen-pop" };
function coursePop() {
  const c = state.course, phone = state.mode === "phone";
  const how = phone && state.nav.level === "bar" ? "tabs" : state.nav.level;   // (no level switch in a phone's bar)
  const lv = how === "bar" ? c.level : state.cpLevel || c.level;
  const head = state.nav.boxes === "screen" && !phone ? `<div class="cp-head"><b>Choose a course</b>${iconbtn("x", "Close", 'data-act="close-pop"')}</div>` : "";
  const levels = how === "bar" ? `<div class="cp-top"><b>${esc(levelOf(lv)[1])} subjects</b><span class="hint">The level is chosen in the bar.</span></div>` : levelSelector(how, lv);
  return `${head}<div class="cp-frame lv-${how}">${levels}<div class="cp-body" data-level="${lv}">${cpBody(lv)}</div></div>`;
}
function levelSelector(how, lv) {
  const count = id => `${SUBJECTS[id].length} subjects`;
  if (how === "cards") return `<div class="cp-cards" role="tablist" aria-label="Level">${LEVELS.map(([id, name, short]) =>
    `<button role="tab" class="cp-card" data-act="cp-level" data-v="${id}" aria-selected="${lv === id}"><b>${short}</b><span>${name}</span><small>${count(id)}</small></button>`).join("")}</div>`;
  if (how === "side") return `<div class="cp-side" role="tablist" aria-label="Level" aria-orientation="vertical">${LEVELS.map(([id, name]) =>
    `<button role="tab" class="cp-sidebtn" data-act="cp-level" data-v="${id}" aria-selected="${lv === id}"><b>${name}</b><small>${count(id)}</small></button>`).join("")}</div>`;
  return `<div class="cp-top">${tabs(LEVELS.map(([id, name]) => [id, name]), lv, "cp-level", "cp-bigtabs")}</div>`;
}
function cpPill(s, lv) {                                   // a subject: a compact pill (or a star toggle while choosing starred subjects)
  const c = state.course, starred = state.starred.has(s), name = esc(subjectName(s));
  if (state.cpStarEdit) return `<button class="cp-pill" data-act="cp-star" data-subject="${esc(s)}" aria-pressed="${starred}" title="${starred ? "Unstar" : "Star"} ${esc(s)}">${icon(starred ? "starfill" : "star")}${name}</button>`;
  return `<button class="cp-pill" data-act="cp-pick" data-level="${lv}" data-subject="${esc(s)}" aria-current="${c.level === lv && c.subject === s}" data-has="${hasQuestions({ level: lv, subject: s })}" title="${esc(courseName({ level: lv, subject: s }))}">${name}</button>`;
}
function cpBody(lv) {
  const c = state.course, how = state.nav.boxes;
  const tree = CATALOGUE.map(([area, groups]) => [area, groups.map(([g, ss]) => [g, ss.filter(s => offered(s, lv))]).filter(([, ss]) => ss.length)]).filter(([, gs]) => gs.length);
  const sub = ([g, ss]) => `<div class="cp-sub"><h4 class="cp-sub-h">${esc(g)}</h4><div class="cp-pills">${ss.map(s => cpPill(s, lv)).join("")}</div></div>`;
  let body;
  if (how === "tabs") {                                    // (one area at a time)
    const area = tree.find(([a]) => a === (state.cpArea || areaOf(c.subject))) || tree[0];
    body = `<div class="cp-areatabs">${tabs(tree.map(([a]) => [a, a]), area[0], "cp-area", "choice")}</div><div class="cp-areabody">${area[1].map(sub).join("")}</div>`;
  } else body = `<div class="cp-boxes${how === "dense" ? " dense" : ""}">${tree.map(([area, groups]) =>
    `<section class="cp-box"><h3 class="cp-box-h">${esc(area)}</h3>${groups.map(sub).join("")}</section>`).join("")}</div>`;
  return cpStarred(lv) + body;
}
function cpStarred(lv) {                                   // starred subjects first; a Choose mode turns the pills into star toggles
  const ss = [...state.starred].filter(s => offered(s, lv));
  return `<div class="cp-short"><div class="cp-short-head"><h4 class="cp-sub-h">Starred</h4>${btn(state.cpStarEdit ? "Done" : "Choose subjects", state.cpStarEdit ? "check" : "star", { kind: "ghost", sm: true, attrs: 'data-act="cp-star-edit"' })}</div>
    ${state.cpStarEdit ? `<p class="hint">Tap subjects below to star or unstar them.</p>` : ss.length ? `<div class="cp-pills">${ss.map(s => cpPill(s, lv)).join("")}</div>` : `<p class="hint">Star the subjects you teach or take to keep them here.</p>`}</div>`;
}
function refillCourse() {
  const b = $(".cp-body");
  if (b) { b.innerHTML = cpBody(b.dataset.level); setActiveNav(); }
}
function pickCourse(level, subject) {
  state.course = { level, subject };
  closePop();
  navbar();
  render();
}

// ---------- actions ----------
document.addEventListener("click", ev => {
  const t = ev.target.closest("[data-act]");
  if (!t || t.disabled) return;
  const d = t.dataset;
  switch (d.act) {
    case "course-menu": return openPop(t, coursePop(), `cp ${POP_CLASS[state.nav.boxes]}`);
    case "close-pop": return closePop();
    case "cp-level":
      state.cpLevel = d.v;
      for (const b of t.parentElement.children) b.setAttribute("aria-selected", String(b === t));
      $(".cp-body").dataset.level = d.v;
      return refillCourse();
    case "cp-area": state.cpArea = d.v; return refillCourse();
    case "cp-star": state.starred.has(d.subject) ? state.starred.delete(d.subject) : state.starred.add(d.subject); return refillCourse();
    case "cp-star-edit": state.cpStarEdit = !state.cpStarEdit; return refillCourse();
    case "cp-pick": return pickCourse(d.level, d.subject);
    case "bar-level": {                                    // (the level switch in the bar; a subject the level lacks: choose another)
      if (offered(state.course.subject, d.v)) return pickCourse(d.v, state.course.subject);
      state.course = { level: d.v, subject: SUBJECTS[d.v][0] };
      navbar(); render();
      return openPop($("[data-act=course-menu]"), coursePop(), `cp ${POP_CLASS[state.nav.boxes]}`);
    }
    case "library-menu": return openPop(t, `<div class="pop-list">${pageItem("papers")}${pageItem("mine")}</div>`, "list-pop");
    case "settings": return openPop(t, settingsPop(), "settings-pop");
    case "theme-menu": return openPop(t, themePop(), "list-pop");
    case "set-theme": closePop(); return setTheme(d.v);
    case "help": closePop(); return toast("Help pages come later");
    case "about": closePop(); return dialog("About this site", "<p>A bank of SQA past-paper questions, drawn as printed, to browse, practise and build papers from. This is a design prototype: only Higher Physics has questions.</p>");
  }
});
document.addEventListener("change", ev => { if (ev.target.id === "theme-switch") setTheme(ev.target.checked ? "dark" : "light"); });
