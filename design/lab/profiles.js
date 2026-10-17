// What the app knows of a course beyond its data (site/data/<course>/: the index, the taxonomy, the questions, the
// sheets): how its papers are named and timed, the short names it shows, and how its booklets print. A course comes in
// by its data alone, BASE fitting the SQA's National 5 and Higher sciences; a profile in PROFILES gives only what
// differs. BASE's booklets follow the SQA's 2025 National 5 booklets (the 2027 single sitting: a question paper, and a
// question and answer booklet holding the answer grid and Section 2), measured from shared/booklet_reference/ (pt, on A4).

// The details a candidate can be asked to fill in on a cover: a label and its box's width, or boxes for digits. Their
// order is where one goes when it is added among a booklet's own: the school, the candidate's name, the class's, then
// the numbers.
const CV_FIELDS = {
  centre: { label: "Full name of centre", w: 266 },
  town: { label: "Town", w: 195 },
  forename: { label: "Forename(s)", w: 175 },
  surname: { label: "Surname", w: 181 },
  seat: { label: "Number of seat", w: 90 },
  class: { label: "Class", w: 90 },
  teacher: { label: "Teacher", w: 181 },
  date: { label: "Date", w: 120 },
  dob: { label: "Date of birth", kind: "date" },           // (Day, Month and Year, two boxes each)
  scn: { label: "Scottish candidate number", kind: "digits", n: 9 },
  candidate: { label: "Candidate number", kind: "digits", n: 4 },
};
const CV_CUSTOM_W = 181;                                   // (a custom detail's box)

const KIND_NAMES = { recall: "Recall", formula: "Use a relationship", graph: "Graph", calculation: "Calculation",
                     explanation: "Explanation", experimental: "Experimental", open: "Open-ended" };

const BASE = {
  // A paper's id reads <series>_<year>_p<paper>_q<question> (the converter's). The course's versions (series), newest
  // first: told by the id's prefix and the years given; tag, a short word before the year in a question's label
  // ("Old 2010 Q4"; none: "2026 P1 Q20"), long its longer form. null: one version a prefix, untagged.
  series: null,
  codes: null,                                             // the prefixes as a share link packs them (null: the series' order)
  units: {},                                               // a unit's short name (else the taxonomy's)
  kinds: {},                                               // a question kind's name (else KIND_NAMES)
  // the command words a question asks with (the SQA's in the sciences), those asking for the same thing as one: [id,
  // what Browse calls them, what finds them in a question's words]
  commands: [["calculate", "Calculate or determine", /\b(Calculate|Determine|Estimate)\b/], ["state", "State, name or identify", /\b(State|Name|Identify|Give)\b/],
             ["explain", "Explain or justify", /\b(Explain|Justify)\b/], ["show", "Show that", /\bShow (that|by)\b/], ["describe", "Describe", /\bDescribe\b/],
             ["suggest", "Suggest or predict", /\b(Suggest|Predict)\b/], ["draw", "Sketch or draw", /\b(Sketch|Draw|Plot)\b|\bComplete the (diagram|sketch|graph)|\bAdd a line|\bMark on\b/],
             ["compare", "Compare", /\bCompare\b/]],
  exam: { mcq: { marks: 25, minutes: 45 }, written: { marks: 130, minutes: 135 } },   // a full exam: Section 1, Section 2
  // Section 1's instructions show how to answer, change and change back an answer, on a sample question
  sample: { q: "The energy unit measured by the electricity meter in your home is the", options: ["ampere", "kilowatt-hour", "watt", "coulomb", "volt."],
            answer: "B", changed: "D" },
  booklet: {
    // a booklet's pages as a recipe of the builder's steps (booklet.js): cover, sheets, mcqHow (Section 1's
    // instructions), grid, gridBack (the grid's blank back), startEven (a "turn over" page so the next section starts on
    // a left-hand page), section:mcq, section:written, end:<marker>, extra (additional space), pad (blank pages to a
    // whole number of folded sheets)
    two: [
      { key: "questions", name: "Section 1 — Questions", answers: false,
        pages: ["cover", "sheets", "section:mcq", "end:questions", "pad"] },
      { key: "answers", name: "Section 1 — Answer grid\nand Section 2", answers: true,
        pages: ["cover", "mcqHow", "grid", "gridBack", "startEven", "section:written", "end:answers", "extra", "pad"] },
    ],
    one: [
      { key: "answers", name: "Question and answer booklet", answers: true,
        pages: ["cover", "sheets", "mcqHow", "grid", "gridBack", "section:mcq", "startEven", "section:written", "end:answers", "extra", "pad"] },
    ],
    page: {                                                // (where text sits: a question's number at x; a page's text from top to bottom; [Turn over's right edge)
      questions: { x: 67, top: 54, bottom: 778, right: 538 },
      answers: { x: 67, top: 74, bottom: 758, right: 499 },
    },
    fields: ["centre", "town", "forename", "surname", "seat", "dob", "scn"],     // (the answer booklet's, as the SQA's)
    // whose the questions are, and that the paper is not an official one (fit for a prelim, so no word of practice):
    // small and centred at the foot of each cover (where other pages have their number) and above the number on each
    // booklet's last page
    notice: "Questions from past papers © Qualifications Scotland. Not an official Qualifications Scotland paper.",
    // the marking instructions' cover: three centred lines, then its copyright paragraphs where the real ones have theirs
    msCover: c => [c.title, c.course, "Marking Instructions"],
    msNote: ["© Qualifications Scotland (formerly the Scottish Qualifications Authority)",
             "The questions and their marking instructions are from past papers. This paper was put together from them; it is not produced or endorsed by Qualifications Scotland."],
    end: {
      questions: "[END OF SECTION 1. NOW ATTEMPT THE QUESTIONS IN SECTION 2 OF YOUR QUESTION AND ANSWER BOOKLET]",
      answers: "[END OF QUESTION PAPER]",
    },
    // A cover's paragraphs, each a part the cover editor can leave out or change: [key, what the editor calls it (or a
    // function of the course), its words given what the paper holds (c: mcq, written marks, two booklets or one, the
    // page a sheet or the grid is on; cover.js)]. The details' words go over their boxes.
    cover: {
      questions: [
        ["how", "Where Section 1's instructions are", c => c.mcq && c.grid ? `Instructions for the completion of Section 1 are given on ${c.how} of your question and answer booklet.` : ""],
        ["grid", "Where to record the answers", c => c.mcq && c.grid ? `Record your answers on the answer grid on ${c.grid} of your question and answer booklet.` : ""],
        ["sheets", sheetsName, c => c.sheets("of this booklet")],
        ["leave", "Handing in", () => "Before leaving the examination room you must give your question and answer booklet to the Invigilator; if you do not, you may lose all the marks for this paper."],
      ],
      answers: [
        ["fields", "The boxes to fill in", () => `<b>Fill in these boxes and read what is printed below.</b>`],
        ["total", "Total marks", c => `<b>Total marks — ${c.mcq + c.written}</b>`],
        ["s1", "Section 1", c => c.mcq ? `<b>SECTION 1 — ${c.mcq} marks</b><br>Attempt ALL questions.${c.grid ? `<br>Instructions for completion of Section 1 are given on ${c.how}.` : ""}` : ""],
        ["s2", "Section 2", c => c.written ? `<b>SECTION ${c.mcq ? 2 : 1} — ${c.written} marks</b><br>Attempt ALL questions.` : ""],
        ["sheets", sheetsName, c => c.sheets(c.two ? "of the question paper" : "")],
        ["write", "Where to write", c => c.space ? `Write your answers clearly in the spaces provided in this booklet.${c.extra ? " Additional space for answers and rough work is provided at the end of this booklet. If you use this space you must clearly identify the question number you are attempting." : ""} Any rough work must be written in this booklet. Score through your rough work when you have written your final copy.` : "Write your answers clearly on separate paper, giving the question and part number beside each answer."],
        ["ink", "Blue or black ink", () => "Use <b>blue</b> or <b>black</b> ink."],
        ["leave", "Handing in", () => "Before leaving the examination room you must give this booklet to the Invigilator; if you do not, you may lose all the marks for this paper."],
      ],
    },
  },
};

// The courses with something to add. Higher Physics: three versions of the course (the current one from 2019, the
// Curriculum for Excellence one before it, and the Revised and Old Highers they replaced), its units' short names.
const PROFILES = {
  "higher-physics": {
    series: [
      { id: "current", prefix: "modern", from: 2019, name: "Higher (2019 on)", short: "H 2019–" },
      { id: "cfe", prefix: "modern", to: 2018, name: "Higher CfE (2015–18)", short: "CfE H 2015–18", tag: "CfE" },
      { id: "revised", prefix: "revised_higher", name: "Revised Higher (2012–15)", short: "Revised H", tag: "Revised", long: "Revised Higher" },
      { id: "old", prefix: "old_higher", name: "Old Higher (2007–15)", short: "Old H", tag: "Old", long: "Old Higher" },
    ],
    codes: ["modern", "old_higher", "revised_higher"],
    units: { ODU: "Dynamic Universe", PW: "Particles & Waves", ELEC: "Electricity", SKILLS: "Skills", OFF: "Off-spec" },
  },
};

// A course's profile: BASE with its own over it (the booklet's parts merged one level down)
function profileOf(id) {
  const own = PROFILES[id] || {};
  return { ...BASE, ...own, booklet: { ...BASE.booklet, ...own.booklet }, sample: { ...BASE.sample, ...own.sample } };
}
// The cover's sheets paragraph named after the course's sheets ("Data & Relationships Sheets")
function sheetsName() {
  const names = C.sheets.map(s => s.title.replace(/\s*sheet$/i, ""));
  return names.length ? `${names.join(" & ")} Sheet${names.length > 1 ? "s" : ""}` : "Sheets";
}

// A row of bubbles A–E on a grey band, some filled, crossed or ticked, as in Section 1's instructions
const bdBand = (filled = "", crossed = "", ticked = "") => `<div class="bd-band"><div class="bd-bandl">${"ABCDE".split("").map(l => `<span>${l}</span>`).join("")}</div><div class="bd-bandb">${"ABCDE".split("").map(l =>
  `<span><i class="bd-o${filled.includes(l) ? " on" : ""}${crossed.includes(l) ? " x" : ""}"></i>${ticked.includes(l) ? "<b>✓</b>" : ""}</span>`).join("")}</div></div>`;
// Section 1's instructions (the answer booklet's second page), with the course's sample question
function mcqHowHtml(c) {
  const s = C.profile.sample, letter = k => "ABCDE"[k];
  return `<h3>SECTION 1 — ${c.mcq} marks</h3>
    <p>${c.two ? "The questions for Section 1 are contained in the question paper." : `The questions for Section 1 are on ${c.s1} onwards.`}</p>
    <p>Read these and record your answers on the answer grid on ${c.grid}${c.gridFaces ? " opposite" : ""}.</p>
    <p>Use <b>blue</b> or <b>black</b> ink. Do NOT use gel pens or pencil.</p>
    <ol><li>The answer to each question is <b>either</b> A, B, C, D or E. Decide what your answer is, then fill in the appropriate bubble (see sample question below).</li>
      <li>There is <b>only one correct</b> answer to each question.</li>
      <li>Any rough work must be written in the additional space for answers and rough work at the end of this booklet.</li></ol>
    <p><b>Sample question</b></p><p>${esc(s.q)}</p>
    <table class="bd-mopts">${s.options.map((o, k) => `<tr><td>${letter(k)}</td><td>${esc(o)}</td></tr>`).join("")}</table>
    <p>The correct answer is <b>${s.answer}</b> — ${esc(s.options["ABCDE".indexOf(s.answer)].replace(/\.$/, ""))}. The answer <b>${s.answer}</b> bubble has been clearly filled in (see below).</p>
    ${bdBand(s.answer)}
    <p><b>Changing an answer</b></p>
    <p>If you decide to change your answer, cancel your first answer by putting a cross through it (see below) and fill in the answer you want. The answer below has been changed to <b>${s.changed}</b>.</p>
    ${bdBand(s.changed, s.answer)}
    <p>If you then decide to change back to an answer you have already scored out, put a tick (✓) to the <b>right</b> of the answer you want, as shown below:</p>
    <div class="bd-bands">${bdBand("", s.answer + s.changed, s.answer)}<span>or</span>${bdBand("", s.answer, s.answer)}</div>`;
}
