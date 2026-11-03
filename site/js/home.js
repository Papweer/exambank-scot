// The start page (/<course>/home, and the address / opens it; the logo leads to it): the course shown (its questions,
// papers and years in figures) with Change course, then the site's pages in the bar's order, each said in a line or two
// with the way in, all alike, two to a row (one row where they would not fit the screen's height and it is wide enough:
// hmFit). Classes start hm-.
const HM_PAGES = [                                         // (in the bar's order, each as the others: no page put first)
  { page: "browse", icon: "browse", name: "Find a question", pageName: "Browse", act: "Browse questions",
    text: "Search across all questions, filter by topic, type and difficulty, and open any one with its marking scheme." },
  { page: "practice", icon: "practice", name: "Practise questions", pageName: "Practice", act: "Start practising",
    text: "Work through questions one at a time, marking as you go, or sit them as a timed paper, marking at the end." },
  { page: "build", icon: "build", name: "Make a paper", pageName: "Paper builder", act: "Build a paper",
    text: "Put questions together into a custom test or a prelim, laid out in the exam's format, and export it as a PDF." },
  { page: "library", icon: "library", name: "Your papers and questions", pageName: "My library", act: "Open My library",
    text: "The papers you have saved and the questions you have edited, stored in this browser." },
];
function hmCourse() {                                      // the course shown, in figures
  const on = C.entries.filter(e => e.in_spec !== "no"), papers = new Set(C.entries.map(e => e.source.paper)).size;
  const types = sectioned() ? courseSections().map(([k, name], i) => [on.filter(e => sectionOf(e) === k).length,   // ("Section 1: Your research",
    paperCourse() ? name : namedSections() ? (ownNameOf(k) ? `Section ${i + 1}: ${shortOfSection(k)}` : name) : name.toLowerCase()]) : [];                 //  "multiple choice", "Paper 1")
  const figures = [[on.length, "questions on the course"], [papers, "past papers"], [`${C.years[0]}–${C.years[1]}`, "years"], ...types];
  return `<section class="hm-course" aria-labelledby="hm-cname"><div class="hm-chead"><div><span class="hm-eyebrow">The current course</span><h1 class="hm-cname" id="hm-cname">${esc(C.name)}</h1></div>
      ${btn("Change course", "", { kind: "ghost", sm: true, attrs: 'data-act="course-menu" aria-haspopup="true"' })}</div>
    <dl class="hm-figures">${figures.map(([n, label]) => `<div><dt>${label}</dt><dd>${n}</dd></div>`).join("")}</dl></section>`;
}
function renderHome(main) {
  const card = p => `<section class="hm-card"><div class="hm-head"><span class="hm-icon">${icon(p.icon)}</span>
      <div><h2 class="hm-name">${p.name}</h2><span class="hm-page">${p.pageName}</span></div></div>
      <p class="hm-text">${p.text}</p>${btn(p.act, "right", { kind: "primary", attrs: `data-go="${p.page}"` })}</section>`;
  main.innerHTML = `<div class="hm">${hmCourse()}
    <div class="hm-cards">${HM_PAGES.map(card).join("")}</div></div>`;   // (About: the foot's link)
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

// ---------- About (/<course>/about; the foot and Settings lead to it): what the site is, where its
// questions come from, the contact for mistakes and takedowns, what the browser keeps (docs/site/overview.md, "What the
// browser keeps"), the pages' fonts and their licences. Classes start ab- ----------
function renderAbout(main) {
  const fonts = SITE.fonts.map(([family, licence]) => `${esc(family)} (<a href="${licence}" target="_blank" rel="noopener">licence</a>)`);
  main.innerHTML = `<div class="ab">${pagehead(`About ${SITE.name}`, "")}
    <section class="ab-sec"><h2>What it is</h2>
      <p>${esc(SITE.name)} is a bank of past exam questions for National 5, Higher and Advanced Higher courses. Each question is shown as it was printed, with its
        marking scheme, and labelled by topic and difficulty, so you can find questions, practise them and build papers from them. It is run independently
        of Qualifications Scotland.</p></section>
    <section class="ab-sec"><h2>Where the questions come from</h2>
      <p>The questions and their marking instructions are from Qualifications Scotland's past papers (Qualifications Scotland was formerly the Scottish
        Qualifications Authority). ${esc(QS_WORDS)}</p>
      <p>Photographs, extracts and other material the papers credit to others are credited under each question, and at the end of a paper you build, as the
        papers credit them.</p>
      <p>Which questions are labelled challenging draws on Qualifications Scotland's grade statistics and course reports, where a year has them (how many
        candidates gained the marks, and what the markers saw). Where a year has none, the label is the site's own estimate.</p>
</section>
    ${SITE.contact ? `<section class="ab-sec"><h2>Contact</h2><p>Found a mistake, or own something on this site and want it taken down? Write to ${contactLink()}.</p></section>` : ""}
    <section class="ab-sec"><h2>Privacy</h2>
      <p>There are no accounts on this site. It sets no cookies and has no adverts or tracking.</p>
      <p>What you make here stays in this browser, on this device: your own questions and saved papers, and your practice record, starred questions and
        courses, the set you are practising, the course you last chose and your settings. None of it is sent anywhere, and no other browser or device sees it.
        To clear it, delete your questions and papers in My library, or clear this site's data in your browser's settings, which deletes all of it.</p>
      <p>The site is hosted by Cloudflare, which receives your browser's requests, as any website's host does, to send the pages. Everything the pages use,
        their fonts included, comes from this site: no other site is contacted.</p></section>
    <section class="ab-sec"><h2>Fonts</h2>
      <p>The pages use ${fonts.slice(0, -1).join(", ")} and ${fonts.at(-1)}, each under the SIL Open Font License.</p></section>
    <section class="ab-sec"><h2>Software</h2>
      <p>The site draws formulas, edits them and makes PDFs and QR codes with: ${SITE.software.map(([what, licence, file]) => `${esc(what)} (<a href="${file}" target="_blank" rel="noopener">${esc(licence)}</a>)`).join("; ")}.</p></section></div>`;
}
