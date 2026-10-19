// The start page (/<course>/home, and the address / opens it; the logo leads to it): what the site is and the courses it
// has so far; then the course shown (its papers and years, its versions, the questions on it by type and by unit, the
// sheets) with Change course; then its pages in the bar's order, each said in a line or two with the way in, all alike.
// Classes start hm-.
const HM_PAGES = [                                         // (in the bar's order, each as the others: no page put first)
  { page: "browse", icon: "browse", name: "Find a question", pageName: "Browse", act: "Browse questions",
    text: "Search every question and filter it by topic, type, difficulty and year; open any one with its marking instructions." },
  { page: "practice", icon: "practice", name: "Practise questions", pageName: "Practice", act: "Start practising",
    text: "Choose topics and how many, then work through questions one at a time, each checked against its marking instructions, or sit them as a timed paper and mark it at the end. Enter your marks to see where you lose them." },
  { page: "build", icon: "build", name: "Make a paper", pageName: "Paper builder", act: "Build a paper",
    text: "Put questions together into a class test or a prelim, set out as Qualifications Scotland's booklets, with covers, answer space and marking instructions." },
  { page: "library", icon: "library", name: "Your papers and questions", pageName: "My library", act: "Open My library",
    text: "The papers you have saved and the questions you have edited, kept in this browser." },
];
const andList = xs => xs.length > 1 ? `${xs.slice(0, -1).join(", ")} and ${xs.at(-1)}` : xs[0] || "";
function hmCourse() {                                      // the course shown: where its questions come from, then them in figures
  const on = C.entries.filter(e => e.in_spec !== "no"), off = C.entries.length - on.length, papers = Object.keys(C.papers).length;
  const types = courseTypes().length > 1 ? courseTypes().map(([k, name]) => [on.filter(e => e.type === k).length, name.toLowerCase()]) : [];
  const figures = [[on.length, "questions on the course"], [papers, "past papers"], [`${C.years[0]}–${C.years[1]}`, "years"], ...types];
  const units = C.units.filter(u => !u.off && u.id !== "OFF").map(u => [u, on.filter(e => e.unit === u.id).length]);
  const from = C.series.length > 1 ? `, from the course as it is now and as it was before: ${andList(C.series.map(s => esc(s.name)))}` : "";
  return `<section class="hm-course" aria-labelledby="hm-cname"><div class="hm-chead"><div><span class="hm-eyebrow">The course shown</span><h2 class="hm-cname" id="hm-cname">${esc(C.name)}</h2></div>
      ${btn("Change course", "", { kind: "ghost", sm: true, attrs: 'data-act="course-menu" aria-haspopup="true"' })}</div>
    <p class="hm-text">Questions from ${plural(papers, "past paper")}, ${C.years[0]} to ${C.years[1]}${from}.${off ? ` The ${plural(off, "question")} no longer on the course ${off > 1 ? "are" : "is"} kept, hidden until you ask for ${off > 1 ? "them" : "it"}.` : ""}${C.sheets.length
      ? ` The ${andList(C.sheets.map(s => esc(s.title.toLowerCase())))} open beside the questions as you practise.` : ""}</p>
    <dl class="hm-figures">${figures.map(([n, label]) => `<div><dt>${label}</dt><dd>${n}</dd></div>`).join("")}</dl>
    <div><h3 class="hm-sub">Units</h3><ul class="hm-units">${units.map(([u, n]) => `<li data-unit="${u.id}"><span class="dot"></span><span>${esc(u.name)}</span><span class="dim">${n}</span></li>`).join("")}</ul></div></section>`;
}
function renderHome(main) {
  const card = p => `<section class="hm-card"><div class="hm-head"><span class="hm-icon">${icon(p.icon)}</span>
      <div><h2 class="hm-name">${p.name}</h2><span class="hm-page">${p.pageName}</span></div></div>
      <p class="hm-text">${p.text}</p>${btn(p.act, "right", { kind: "primary", attrs: `data-go="${p.page}"` })}</section>`;
  main.innerHTML = `<div class="hm">
    <header class="hm-intro"><h1 class="ph-title">${esc(SITE.name)}</h1>
      <p class="hm-lead">${esc(SITE.name)} is a bank of past exam questions from Qualifications Scotland's National 5, Higher and Advanced
        Higher courses. Every question is shown as it was printed, with its marking instructions, and labelled by topic, so you
        can find the ones you need, practise them with the marking as you go, or put them together into class tests and prelims.</p>
      <p class="hm-text">Courses so far: ${andList(SITE.courses.map(c => esc(c.name)))}, with more subjects on the way. There is
        nothing to sign up for: what you save is kept in this browser.</p></header>
    ${hmCourse()}
    <div class="hm-cards">${HM_PAGES.map(card).join("")}</div>
    <p class="hm-notice">The questions and their marking instructions are from past papers, © Qualifications Scotland. This site is not
      produced or endorsed by Qualifications Scotland.</p></div>`;
}
