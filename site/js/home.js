// The start page (/<course>/home, and the address / opens it; the logo leads to it): the course shown (its questions,
// papers and years in figures) with Change course, then the site's pages in the bar's order, each said in a line or two
// with the way in, all alike, two to a row (one row where they would not fit the screen's height and it is wide enough:
// hmFit). Classes start hm-.
const HM_PAGES = [                                         // (in the bar's order, each as the others: no page put first)
  { page: "browse", icon: "browse", name: "Find a question", pageName: "Browse", act: "Browse questions",
    text: "Search every question, filter by topic, type and difficulty, and open any one with its marking instructions." },
  { page: "practice", icon: "practice", name: "Practise questions", pageName: "Practice", act: "Start practising",
    text: "Work through questions one at a time, each checked against its marking instructions, or sit them as a timed paper." },
  { page: "build", icon: "build", name: "Make a paper", pageName: "Paper builder", act: "Build a paper",
    text: "Put questions together into a class test or a prelim, set out as the exam's booklets, with marking instructions." },
  { page: "library", icon: "library", name: "Your papers and questions", pageName: "My library", act: "Open My library",
    text: "The papers you have saved and the questions you have edited, kept in this browser." },
];
function hmCourse() {                                      // the course shown, in figures
  const on = C.entries.filter(e => e.in_spec !== "no"), papers = Object.keys(C.papers).length;
  const types = courseTypes().length > 1 ? courseTypes().map(([k, name]) => [on.filter(e => e.type === k).length, name.toLowerCase()]) : [];
  const figures = [[on.length, "questions on the course"], [papers, "past papers"], [`${C.years[0]}–${C.years[1]}`, "years"], ...types];
  return `<section class="hm-course" aria-labelledby="hm-cname"><div class="hm-chead"><div><span class="hm-eyebrow">The course shown</span><h1 class="hm-cname" id="hm-cname">${esc(C.name)}</h1></div>
      ${btn("Change course", "", { kind: "ghost", sm: true, attrs: 'data-act="course-menu" aria-haspopup="true"' })}</div>
    <dl class="hm-figures">${figures.map(([n, label]) => `<div><dt>${label}</dt><dd>${n}</dd></div>`).join("")}</dl></section>`;
}
function renderHome(main) {
  const card = p => `<section class="hm-card"><div class="hm-head"><span class="hm-icon">${icon(p.icon)}</span>
      <div><h2 class="hm-name">${p.name}</h2><span class="hm-page">${p.pageName}</span></div></div>
      <p class="hm-text">${p.text}</p>${btn(p.act, "right", { kind: "primary", attrs: `data-go="${p.page}"` })}</section>`;
  main.innerHTML = `<div class="hm">${hmCourse()}
    <div class="hm-cards">${HM_PAGES.map(card).join("")}</div>
    <p class="hm-notice">The questions and their marking instructions are from past papers, © Qualifications Scotland. This site is not
      produced or endorsed by Qualifications Scotland.</p></div>`;
  hmFit();
  document.fonts?.ready.then(hmFit);
}
function hmFit() {                                         // the pages in one row where two rows run past the screen's foot
  const cards = $(".hm-cards");
  if (!cards) return;
  cards.classList.remove("hm-row");
  cards.classList.toggle("hm-row", cards.getBoundingClientRect().bottom + scrollY > innerHeight);
}
addEventListener("resize", () => { if (state.page === "home") hmFit(); });
