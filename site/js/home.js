// The start page (/<course>/home, and the address / opens it; the logo leads to it): what the site is, for the course
// shown, then its pages, each said in a line or two with the way in. The two things people come for first (practising
// questions, making a paper), then the other pages. Classes start hm-.
const HM_PAGES = [
  { page: "practice", icon: "practice", name: "Practise questions", pageName: "Practice", main: true, act: "Start practising",
    text: "Choose topics and how many, then work through questions one at a time, each checked against its marking instructions, or sit them as a timed paper and mark it at the end. Enter your marks to see where you lose them." },
  { page: "build", icon: "build", name: "Make a paper", pageName: "Paper builder", main: true, act: "Build a paper",
    text: "Put questions together into a class test or a prelim, set out as Qualifications Scotland's booklets, with covers, answer space and marking instructions." },
  { page: "browse", icon: "browse", name: "Find a question", pageName: "Browse", act: "Browse questions",
    text: "Search every question and filter it by topic, type, difficulty and year; open any one with its marking instructions." },
  { page: "library", icon: "library", name: "Your papers and questions", pageName: "My library", act: "Open My library",
    text: "The papers you have saved and the questions you have edited, kept in this browser." },
];
function renderHome(main) {
  const card = p => `<section class="hm-card${p.main ? " hm-main" : ""}"><div class="hm-head"><span class="hm-icon">${icon(p.icon)}</span>
      <div><h2 class="hm-name">${p.name}</h2><span class="hm-page">${p.pageName}</span></div></div>
      <p class="hm-text">${p.text}</p>${btn(p.act, "right", { kind: p.page === "practice" ? "primary" : "", attrs: `data-go="${p.page}"` })}</section>`;
  main.innerHTML = `<div class="hm">
    <header class="hm-intro"><h1 class="ph-title">${esc(C.name)}</h1>
      <p class="hm-lead">Every ${esc(C.name)} past-paper question from ${C.years[0]} to ${C.years[1]}, ${C.entries.length} in all, shown as printed with its
        marking instructions: to practise, or to make papers from.</p></header>
    <div class="hm-cards">${HM_PAGES.filter(p => p.main).map(card).join("")}</div>
    <div class="hm-cards hm-others">${HM_PAGES.filter(p => !p.main).map(card).join("")}</div>
    <p class="hm-notice">The questions and their marking instructions are from past papers, © Qualifications Scotland. This site is not
      produced or endorsed by Qualifications Scotland.</p></div>`;
}
