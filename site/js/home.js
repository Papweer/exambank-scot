// A course's start page (/<course>; the logo leads to the site's own, /): the course shown (its questions, papers and
// years in figures) with Change course; three of the site's pages in the bar's order, each said in a line or two with
// the way in, all alike, in a row (Browse, Practice and the builder: teachers come for papers as students come to
// practise, so none is put first); My library a line under them; then the course's topics, a card for each unit, each
// topic a link to Browse showing its questions. Classes start hm-.
const HM_PAGES = [                                         // (in the bar's order, each as the others: no page put first)
  { page: "browse", icon: "browse", name: "Find a question", pageName: "Browse", act: "Browse questions",
    get text() { return `Search across all questions, filter by ${labelled("challenging") ? "topic, type and difficulty" : "topic and type"}, and view any question along with its marking scheme.`; } },
  { page: "practice", icon: "practice", name: "Practise questions", pageName: "Practice", act: "Start practising",
    text: "Work through questions one at a time, marking as you go, or sit them as a timed paper, marking at the end." },
  { page: "build", icon: "build", name: "Make a paper", pageName: "Paper builder", act: "Build a paper",
    text: "Put questions together into a custom test or a prelim, laid out in the exam's format, and export it as a PDF." },
];
function hmCourse() {                                      // the course shown, in figures
  const on = C.entries.filter(e => e.in_spec !== "no"), papers = new Set(C.entries.map(e => e.source.paper)).size;
  const types = sectioned() ? courseSections().map(([k, name], i) => [on.filter(e => sectionOf(e) === k).length,   // ("Section 1: Your research",
    paperCourse() ? name : namedSections() ? (ownNameOf(k) ? `Section ${i + 1}: ${shortOfSection(k)}` : name) : name.toLowerCase()]) : [];                 //  "multiple choice", "Paper 1")
  const figures = [[on.length, "questions on the course"], [papers, "past papers"], [`${C.years[0]}–${C.years[1]}`, "years"], ...types];
  return `<section class="hm-course" aria-labelledby="hm-cname"><div class="hm-chead"><h1 class="hm-cname" id="hm-cname">${esc(C.name)}</h1>
      ${btn("Change course", "", { kind: "ghost", sm: true, attrs: 'data-act="course-menu" aria-haspopup="true"' })}</div>
    <dl class="hm-figures">${figures.map(([n, label]) => `<div><dt>${label}</dt><dd>${n}</dd></div>`).join("")}</dl></section>`;
}
// The topics: the units on the course in their order, under their sections' names where grouped (app.js, unitSections),
// each a card of its topics with the questions on the course each has (what its link lists: Browse with that topic
// alone, named as Browse's address names it: a unit's only topic by the unit, so Browse keeps the address it was sent),
// packed in columns. A unit of one topic is its head alone, the link
function hmTopics() {
  const count = {};
  for (const e of C.entries) if (e.in_spec !== "no") for (const t of new Set(e.topics)) count[t] = (count[t] || 0) + 1;
  const link = (t, name) => `<a href="${addressOf("browse")}?topic=${topicsAddress(new Set([t]))[0]}" data-go="browse"${topicName(t) !== shortTopic(t) ? ` title="${esc(topicName(t))}"` : ""}><span>${esc(name)}</span><span class="hm-n">${count[t]}</span></a>`;
  const unit = u => { const ts = topicsOfUnit(u.id).filter(t => count[t]), solo = soloUnit(u.id);
    return ts.length ? `<section class="hm-unit" data-unit="${u.id}"><h4><i class="dot"></i>${solo ? link(ts[0], u.name) : `<span>${esc(u.name)}</span>`}</h4>${solo ? "" : `<ul>${ts.map(t => `<li>${link(t, shortTopic(t))}</li>`).join("")}</ul>`}</section>` : ""; };
  const group = g => { const units = g.units.filter(u => !u.off).map(unit).join("");
    return units && `${g.name ? `<h3>${esc(g.name)}</h3>` : ""}<div class="hm-units">${units}</div>`; };
  return `<section class="hm-topics" aria-labelledby="hm-topics"><h2 id="hm-topics">Topics</h2>${unitGroups().map(group).join("")}</section>`;
}
// The site's start page (/; the logo leads to it): what the site has, in a line and three figures, then the course
// picker drawn as the page (nav.js cpPicker), on the level of the course last shown. Its words are build.py's
// (SITE.start), which its page for search engines says too. Classes start rt-
function renderRoot(main) {
  const cs = SITE.courses, figures = [[sum(cs, c => c.questions).toLocaleString("en-GB"), "past paper questions"], [cs.length, "courses"],
    [`${Math.min(...cs.map(c => c.years[0]))}–${Math.max(...cs.map(c => c.years[1]))}`, "years"]];
  main.innerHTML = `<div class="rt"><header class="rt-hero"><div><h1>${esc(SITE.start.heading)}</h1><p>${esc(SITE.start.text)}</p></div>
      <dl class="hm-figures rt-figs">${figures.map(([n, label]) => `<div><dt>${label}</dt><dd>${n}</dd></div>`).join("")}</dl></header>
    <section class="cp cp-page" aria-label="Choose a course">${cpPicker(state.course.level)}</section></div>`;
}
function renderHome(main) {
  const card = p => `<section class="hm-card"><div class="hm-head"><span class="hm-icon">${icon(p.icon)}</span>
      <div><h2 class="hm-name">${p.name}</h2><span class="hm-page">${p.pageName}</span></div></div>
      <p class="hm-text">${p.text}</p>${btn(p.act, "right", { kind: "primary", attrs: `data-go="${p.page}"` })}</section>`;
  main.innerHTML = `<div class="hm">${hmCourse()}
    <div class="hm-cards">${HM_PAGES.map(card).join("")}</div>
    <a class="hm-lib" href="${addressOf("library")}" data-go="library">${icon("library")}<span><b>My library</b> · your saved papers and edited questions</span>${icon("right")}</a>
    ${hmTopics()}</div>`;   // (About: the foot's link)
}

// ---------- About (/<course>/about; the foot and Settings lead to it): what the site is, where its
// questions come from, the contact for mistakes and takedowns, what the browser keeps (docs/site/overview.md, "What the
// browser keeps"), the pages' fonts and their licences. Classes start ab- ----------
function renderAbout(main) {
  const [fonts, typed] = [SITE.fonts, SITE.typed.fonts].map(l => l.map(([family, licence]) => `${esc(family)} (<a href="${licence}" target="_blank" rel="noopener">licence</a>)`));
  main.innerHTML = `<div class="ab">${pagehead(`About ${SITE.name}`, "")}
    <section class="ab-sec"><h2>What it is</h2>
      <p>${esc(SITE.name)} is a bank of past paper exam questions for National 5, Higher and Advanced Higher courses. Questions are labelled by
        topic and type (and by difficulty in some courses), so they can be filtered, practised and used to build custom papers. It is run independently of Qualifications Scotland.</p></section>
    <section class="ab-sec"><h2>Where the questions come from</h2>
      <p>The questions and marking instructions are sourced from Qualifications Scotland's (previously the SQA) past papers. ${esc(QS_WORDS)}</p>
      <p>Photographs, extracts and other material with copyright attributions are credited under each question, or at the end of a custom paper.</p>
      <p>The challenging labels on the questions are based on Qualifications Scotland's grade statistics and course reports for years that have had them
        published. For other years, the labels are estimated based on similar questions with a report available.</p>
</section>
    ${SITE.contact ? `<section class="ab-sec"><h2>Contact</h2><p>Found a mistake, or own something on this site and want it taken down? Write to ${contactLink()}.</p></section>` : ""}
    ${SITE.donate ? `<section class="ab-sec"><h2>Support</h2><p>${esc(SITE.name)} is free, with no adverts. If it helps you or your class, you can support it on
      <a href="${esc(SITE.donate[1])}" target="_blank" rel="noopener">${esc(SITE.donate[0])}</a>. The money helps pay for hosting and development.</p></section>` : ""}
    <section class="ab-sec"><h2>Privacy</h2>
      <p>This website has no accounts, cookies, adverts or tracking.</p>
      <p>Your practice record, starred questions, custom questions, saved papers and all other data is stored on this device and never sent anywhere. To
        clear your data, delete your questions and papers in My library, or clear this site's data in your browser's settings.</p>
      <p>This site is hosted on Cloudflare, which receives your browser's requests. Everything the site uses, including fonts, is hosted here, and no
        other sites are contacted.</p></section>
    <section class="ab-sec"><h2>Fonts</h2>
      <p>This site uses the fonts ${fonts.slice(0, -1).join(", ")} and ${fonts.at(-1)}, ${fonts.length > 2 ? "all" : "both"} under the SIL Open Font License.
        Urdu and Chinese typed in the question editor use ${typed.slice(0, -1).join(", ")} and ${typed.at(-1)}, under the same licence.</p></section>
    <section class="ab-sec"><h2>Software</h2>
      <p>Formulas, PDFs and QR codes are made using ${SITE.software.map(([what, licence, file]) => `${esc(what)} (<a href="${file}" target="_blank" rel="noopener">${esc(licence)}</a>)`).join("; ")}.</p></section></div>`;
}
