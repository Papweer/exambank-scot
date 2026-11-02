// What the app knows of a course beyond its questions: its profile, the course's own facts (its data's profile.json,
// from courses/<course>/course.json: its series, the share codes' order, its multiple-choice letters, its units' short
// names, the exam's sections, Section 1's sample question, its sheets, where answers are written) over its subject
// family's (FAMILIES: the technologies, computing, Mathematics, Geography, History, business, the other social subjects,
// food and textiles, the expressive arts; a family answered in the paper by some courses and in an answer booklet by
// others has the second's booklets as bookletAnswers) over BASE, what every
// course of the SQA sciences shares: the command words, the kinds' names and how the booklets print. BASE's booklets
// follow the SQA's 2025 National 5 booklets (the 2027 single sitting: a question paper, and a question and answer
// booklet holding the answer grid and Section 2), measured from shared/booklet_reference/ (pt, on A4).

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

// A paper's supplementary sheets, a booklet of their own with its own cover, where its questions use any (bdRecipes):
// Graphic Communication's layouts, AH Biology's passage
const SUPPS_BOOK = { key: "supps", only: "supps", name: "Supplementary sheets", answers: false, tab: "Supplementary sheets",
                     title: "The supplementary sheets' cover", pages: ["cover", "supps", "pad"] };
const SUPPS_COVER = [["for", "The sheets", c => c.supps ? `${c.supps}.` : ""]];

const SCIENCE_WRITE = c => c.space ? `Write your answers clearly in the spaces provided in this booklet.${c.extra ? " Additional space for answers and rough work is provided at the end of this booklet. If you use this space you must clearly identify the question number you are attempting." : ""} Any rough work must be written in this booklet. Score through your rough work when you have written your final copy.` : "Write your answers clearly on separate paper, giving the question and part number beside each answer.";

const BASE = {
  // A question's id reads <folder>_<year>_p<part>_q<question> (the converter's). The course's versions (series), newest
  // first: told by the id's folder and the years given (from, to); tag, a short word before the year in a question's
  // label ("Old 2010 Q4"; none: "2026 P1 Q20"), long its longer form; a series' parts (two or more) are its part_name's
  // ("Paper" when none: "2026 P1 Q20"; "Section": "CfE 2018 S2 Q3"), by number or by part_names, one name each (old AH
  // Biology's "C Biotechnology": "Old AH 2012 SC Biotechnology Q1", "Section C Biotechnology")
  series: [],
  share_codes: null,                                       // the folders as a share link packs them (null: the series' order)
  options: "ABCDE",                                        // a multiple-choice question's letters
  units_short: {},                                         // a unit's short name (else the taxonomy's)
  kinds: {},                                               // a question kind's name (else KIND_NAMES)
  // the command words a question asks with (the SQA's in the sciences), those asking for the same thing as one: [id,
  // what Browse calls them]; which ones each part asks with is the index's `commands` (pipeline/tools/sitequestion.ts)
  commands: [["calculate", "Calculate or determine"], ["state", "State, name or identify"], ["explain", "Explain or justify"],
             ["show", "Show that"], ["describe", "Describe"], ["suggest", "Suggest or predict"], ["draw", "Sketch or draw"],
             ["compare", "Compare"]],
  rels: { group: "Relationships", used: "Relationships used" },   // what the formulas a part uses are called (its sheet's name)
  // the course's own (course.json): exam, a full exam's sections, {mcq, written: {marks, minutes}} (its pace); sample,
  // Section 1's sample question {q, options, answer, changed}, on which its instructions show how to answer, change and
  // change back an answer; sheets, its sheets' ids in the order a paper prints them
  booklet: {
    // a booklet's pages as a recipe of the builder's steps (booklet.js): cover, sheets, mcqHow (Section 1's
    // instructions), grid, gridBack (the grid's blank back), startEven (a "turn over" page so the next section starts on
    // a left-hand page), section:<a section of the exam> (its questions: mcq, written), sections (each section the
    // booklet holds: `of`, or all), spaces (an answer booklet's: each part's space under its number), end:<marker>,
    // extra (additional space), marker (the marker's grid), pad (blank pages to a whole number of folded sheets, the
    // booklet's questions' acknowledgements of copyright on the last); tab and title, what the cover editor calls it;
    // name, a function of the course for some
    two: [
      { key: "questions", name: "Section 1 — Questions", answers: false, tab: "Question paper", title: "The question paper's cover",
        pages: ["cover", "sheets", "section:mcq", "end:questions", "pad"] },
      { key: "answers", name: "Section 1 — Answer grid\nand Section 2", plain: "Section 2", answers: true, tab: "Answer booklet", title: "The answer booklet's cover",
        pages: ["cover", "mcqHow", "grid", "gridBack", "startEven", "section:written", "end:answers", "extra", "pad"] },
      SUPPS_BOOK,
    ],
    one: [
      { key: "answers", name: "Question and answer booklet", answers: true, tab: "Cover", title: "On the cover",
        pages: ["cover", "sheets", "mcqHow", "grid", "gridBack", "section:mcq", "startEven", "section:written", "end:answers", "extra", "pad"] },
      SUPPS_BOOK,
    ],
    answerBooks: null,                                     // (a course answered in separate answer booklets: their recipes, as two and one)
    page: {                                                // (marks: the right edge of the column of marks, as the print's; where text sits: a question's number at x; a page's text from top to bottom; [Turn over's right edge)
      questions: { x: 63.7, top: 54, bottom: 778, right: 538, marks: 552.8 },
      answers: { x: 66.5, top: 74, bottom: 758, right: 499, marks: 524.4 },
    },
    fields: ["centre", "town", "forename", "surname", "seat", "dob", "scn"],     // (the answer booklet's, as the SQA's)
    // Qualifications Scotland's wording (ui.js), small and centred at the foot of each cover (where other pages have
    // their number) and above the number on each booklet's last page, with the questions modified from the originals
    notice: QS_WORDS,
    // the marking instructions' cover: three centred lines, then the wording where the real ones have their copyright
    msCover: c => [c.title, c.course, "Marking Instructions"],
    msNote: [QS_WORDS],
    end: {
      questions: "[END OF SECTION 1. NOW ATTEMPT THE QUESTIONS IN SECTION 2 OF YOUR QUESTION AND ANSWER BOOKLET]",
      answers: "[END OF QUESTION PAPER]",
    },
    extra: "ADDITIONAL SPACE FOR ANSWERS AND ROUGH WORK",   // (an additional space page's heading)
    // A cover's paragraphs, each a part the cover editor can leave out or change: [key, what the editor calls it (or a
    // function of the course), its words given what the paper holds (c: mcq, written marks, two booklets or one, the
    // page a sheet or the grid is on; cover.js)]. The details' words go over their boxes.
    cover: {
      questions: [
        ["how", "Where Section 1's instructions are", c => c.mcq && c.grid && c.how ? `Instructions for the completion of Section 1 are given on ${c.how} of your question and answer booklet.` : ""],
        ["grid", "Where to record the answers", c => c.mcq && c.grid ? `Record your answers on the answer grid on ${c.grid} of your question and answer booklet.` : ""],
        ["sheets", sheetsName, c => c.sheets("of this booklet")],
        ["leave", "Handing in", () => "Before leaving the examination room you must give your question and answer booklet to the Invigilator; if you do not, you may lose all the marks for this paper."],
      ],
      answers: [
        ["fields", "The boxes to fill in", () => `<b>Fill in these boxes and read what is printed below.</b>`],
        ["total", "Total marks", c => `<b>Total marks — ${c.mcq + c.written}</b>`],
        ["s1", "Section 1", c => c.mcq ? `<b>SECTION 1 — ${plural(c.mcq, "mark")}</b><br>Attempt ALL questions.${c.grid && c.how ? `<br>Instructions for completion of Section 1 are given on ${c.how}.` : ""}` : ""],
        ["s2", () => sectioned() ? "Section 2" : "Attempt all questions", c => !c.written ? "" : sectioned() ? `<b>SECTION ${c.mcq ? 2 : 1} — ${plural(c.written, "mark")}</b><br>Attempt ALL questions.`
                                                               : "Attempt ALL questions."],   // (one section: its total is the cover's)
        ["sheets", sheetsName, c => c.sheets(c.two ? "of the question paper" : "")],
        ["write", "Where to write", SCIENCE_WRITE],
        ["ink", "Blue or black ink", () => "Use <b>blue</b> or <b>black</b> ink."],
        ["leave", "Handing in", () => "Before leaving the examination room you must give this booklet to the Invigilator; if you do not, you may lose all the marks for this paper."],
      ],
      supps: SUPPS_COVER,
    },
  },
};

// The mathematics family's exams: Mathematics' two papers, Paper 1 without a calculator and Paper 2 with one
// (`noncalc`, `calc`); Advanced Higher Statistics' two, a calculator in both (`paper1`, `paper2`: a course's own
// sections, printed as Mathematics' are, without names); or one written paper (Mathematics of Mechanics, Higher
// Applications of Mathematics). National 5 Mathematics and both Applications of Mathematics are answered in the paper
// (`booklet`: a question and answer booklet for each paper, or one for both). The others (`bookletAnswers`) are
// question papers (the questions with their marks, no space) whose answers go in an answer booklet of their own: the
// question paper's number of each part in the QUESTION NUMBER margin where its space starts, then two pages of
// additional space and the marker's grid (the builder shows them by a button of their own). Old Higher Mathematics'
// multiple choice, printed in Paper 1, is answered on a grid in that paper's answer booklet. The commands are the
// family's (pipeline/tools/sitequestion.ts), the kinds' names shared/classification/kinds/mathematics.md's, the
// formulas the formulae list's
const MATHS_WRITE = c => c.space ? `Write your answers clearly in the spaces provided in the answer booklet. The size of the space provided for an answer is not an indication of how much to write. You do not need to use all the space.`
                                 : "Write your answers clearly on separate paper, giving the question and part number beside each answer.";
const MATHS_EXTRA = c => c.space && c.extra ? "Additional space for answers is provided at the end of the answer booklet. If you use this space you must clearly identify the question number you are attempting." : "";
const MATHS_LEAVE = c => `Before leaving the examination room you must give your ${c.space ? "answer booklet" : "answers"} to the Invigilator; if you do not, you may lose all the marks for this paper.`;
const MATHS_CALC = { noncalc: "You must NOT use a calculator.", calc: "You may use a calculator." };
const paperHeld = (of, c) => Object.keys(c.marks).filter(k => !of || of.includes(k));   // (the paper's sections in a booklet of those sections: of, or all)
const mathsCalc = (of, c) => {                             // (what they say of a calculator)
  const has = paperHeld(of, c), none = has.includes("noncalc");
  return none && has.length > 1 ? `Section 1: ${MATHS_CALC.noncalc.toLowerCase()} Section 2: ${MATHS_CALC.calc.toLowerCase()}` : MATHS_CALC[none ? "noncalc" : "calc"];
};
const mathsHead = of => [                                  // (what a cover says of the paper, in both kinds of booklet)
  ["total", "Total marks", c => `<b>Total marks — ${paperHeld(of, c).reduce((s, k) => s + c.marks[k], 0)}</b>`],
  ["attempt", "Attempt all questions", () => "Attempt ALL questions."],
  ["calc", "Calculator", c => mathsCalc(of, c)],
  ["working", "Show your working", () => "To earn full marks you must show your working in your answers."],
  ["units", "Units", () => `State the units for your answer where appropriate.${C.subject === "Mathematics of Mechanics" ? " Any rounded answer should be accurate to an appropriate number of significant figures unless otherwise stated." : ""}`],
];
const mathsPaper = of => [                                 // (a question paper's cover)
  ...mathsHead(of),
  ["scale", "Scale drawings", () => calcCourse() ? "You will not earn marks for answers obtained by readings from scale drawings." : ""],
  ["grid", "Where to record the answers", c => c.gridFor(of) ? "Record your answers to the multiple choice questions on the answer grid in the answer booklet." : ""],
  ["write", "Where to write", MATHS_WRITE],
  ["extra", "Additional space", MATHS_EXTRA],
  ["ink", "Blue or black ink", () => "Use <b>blue</b> or <b>black</b> ink."],
  ["leave", "Handing in", MATHS_LEAVE],
  ["sheets", () => C.sheets.find(s => s.separate)?.title || "Sheets", c => C.sheets.some(s => s.separate) ? c.sheets("") : ""],   // (Statistics' tables, a booklet of their own)
];
const mathsAnswers = of => [                               // (an answer booklet's cover)
  ["fields", "The boxes to fill in", () => `<b>Fill in these boxes and read what is printed below.</b>`],
  ["calc", "Calculator", c => paperHeld(of, c).join() === "noncalc" ? MATHS_CALC.noncalc : ""],
  ["write", "Where to write", MATHS_WRITE],
  ["extra", "Additional space", MATHS_EXTRA],
  ["ink", "Blue or black ink", () => "Use <b>blue</b> or <b>black</b> ink."],
  ["leave", "Handing in", MATHS_LEAVE],
];
const mathsBooklet = of => [                               // (a question and answer booklet's cover)
  ["fields", "The boxes to fill in", () => `<b>Fill in these boxes and read what is printed below.</b>`],
  ...mathsHead(of),
  ["write", "Where to write", c => c.space ? `Write your answers clearly in the spaces provided in this booklet.${c.extra ? " Additional space for answers is provided at the end of this booklet. If you use this space you must clearly identify the question number you are attempting." : ""}`
                                           : "Write your answers clearly on separate paper, giving the question and part number beside each answer."],
  ["ink", "Blue or black ink", () => "Use <b>blue</b> or <b>black</b> ink."],
  ["leave", "Handing in", () => "Before leaving the examination room you must give this booklet to the Invigilator; if you do not, you may lose all the marks for this paper."],
];
const MATHS_ONE = ["noncalc", "paper1"], MATHS_TWO = ["calc", "paper2"];   // (what each of two papers holds)
const mathsOneName = () => calcCourse() ? "Paper 1 (Non-calculator)" : "Paper 1";
// A science of two papers (Higher Environmental Science: course.json's exam, `paper1` and `paper2`, as Statistics'): each
// a question and answer booklet as the papers print them, or one for both, its sections by number
const sciencePaper = of => [                               // (a question and answer booklet's cover)
  ["fields", "The boxes to fill in", () => `<b>Fill in these boxes and read what is printed below.</b>`],
  ["total", "Total marks", c => `<b>Total marks — ${paperHeld(of, c).reduce((s, k) => s + c.marks[k], 0)}</b>`],
  ["attempt", "Attempt all questions", () => "Attempt ALL questions."],
  ["sheets", sheetsName, c => c.sheets("")],
  ["write", "Where to write", SCIENCE_WRITE],
  ["ink", "Blue or black ink", () => "Use <b>blue</b> or <b>black</b> ink."],
  ["leave", "Handing in", () => "Before leaving the examination room you must give this booklet to the Invigilator; if you do not, you may lose all the marks for this paper."],
];
const SCIENCE_PAPERS = {
  sectionNames: false,
  two: [
    { key: "paper1", of: ["paper1"], name: "Paper 1", answers: true, tab: "Paper 1", title: "Paper 1's cover",
      pages: ["cover", "sheets", "sections", "end:answers", "extra", "pad"] },
    { key: "paper2", of: ["paper2"], name: "Paper 2", answers: true, tab: "Paper 2", title: "Paper 2's cover",
      pages: ["cover", "sheets", "sections", "end:answers", "extra", "pad"] },
    SUPPS_BOOK,
  ],
  one: [
    { key: "paper", name: "Question and answer booklet", answers: true, tab: "Cover", title: "On the cover",
      pages: ["cover", "sheets", "sections", "end:answers", "extra", "pad"] },
    SUPPS_BOOK,
  ],
  cover: { paper1: sciencePaper(["paper1"]), paper2: sciencePaper(["paper2"]), paper: sciencePaper(), supps: SUPPS_COVER },
};
// Computing Science (its papers from 2021): one question and answer booklet, Section 1 and then a choice of Section 2
// (Database design and development) or Section 3 (Web design and development), each section's name in its heading
// (course.json's exam); the commands its family's (pipeline/tools/sitequestion.ts), the kinds' names
// shared/classification/kinds/computing.md's
const csTotal = c => Object.entries(c.marks).reduce((s, [k, m]) => {      // (a choice counted once: its larger option)
  const alt = C.profile.exam?.[k]?.or;
  return alt && alt in c.marks ? (Object.keys(c.marks).indexOf(k) < Object.keys(c.marks).indexOf(alt) ? s + Math.max(m, c.marks[alt]) : s) : s + m;
}, 0);
const csSections = c => {                                  // (each section's line, with its choice where both are in it)
  const ks = Object.keys(c.marks), line = (k, i) => `<b>SECTION ${i + 1} — ${nameOfSection(k)} — ${plural(c.marks[k], "mark")}</b>`;
  const alt = k => C.profile.exam?.[k]?.or;
  return ks.map((k, i) => alt(k) && ks.includes(alt(k)) ? (ks.indexOf(alt(k)) > i ? `<b>Attempt EITHER Section ${i + 1} OR Section ${ks.indexOf(alt(k)) + 1}</b><br>${line(k, i)}` : line(k, i))
    : `${line(k, i)}<br>Attempt ALL questions.`).join("<br>");
};
// The technologies (Graphic Communication and Design and Manufacture, their papers from 2014): one question and answer
// booklet, its questions numbered on through its sections (Design and Manufacture's Section 1 and Section 2, their
// headings without names, as printed), Graphic Communication's cover saying what its drawings use; a course answered
// in a separate answer booklet (Higher and Advanced Higher Design and Manufacture: course.json "answers") a question
// paper and an answer booklet, as Mathematics'; a paper whose questions use supplementary sheets (Graphic
// Communication's layouts and drawings) has them as a booklet of their own, each sheet under the paper's heading
const techGC = () => C.subject === "Graphic Communication";
const TECH_GC = [                                          // (what Graphic Communication's covers say of its drawings)
  ["calculator", "Calculator", () => techGC() ? "You may use a calculator." : ""],
  ["dimensions", "Dimensions", () => techGC() ? "All dimensions are in mm." : ""],
  ["projection", "Projection", () => techGC() ? "All technical sketches and drawings use third angle projection." : ""],
  ["measuring", "Measuring", () => techGC() ? "You may use rulers, compasses or trammels for measuring." : ""],
  ["sketches", "Sketches", () => techGC() ? "In all questions you may use sketches and annotations to support your answer if you wish." : ""],
];
const techSections = c => sectioned() ? Object.keys(c.marks).map((k, i) => `<b>SECTION ${i + 1} — ${plural(c.marks[k], "mark")}</b><br>Attempt ALL questions.`).join("<br>")
                                      : "Attempt ALL questions.";
const TECH_INK = ["ink", "Blue or black ink", () => "Use <b>blue</b> or <b>black</b> ink."];
// The social subjects (Geography and History, their papers from 2014): a question paper, its sections named as printed
// ("SECTION 1 — PHYSICAL ENVIRONMENTS — 30 marks"), its questions numbered on through them, answered in an answer
// booklet (each question's space under its number, as Higher Design and Manufacture's); the choices a paper gives
// (EITHER Question 1 OR Question 2, any TWO of six) are not modelled: a built paper's sections are attempted in full.
// Each family's commands and kinds are its own (pipeline/tools/sitequestion.ts, shared/classification/kinds/)
const socialSections = c => Object.keys(c.marks).map((k, i) => `<b>SECTION ${i + 1}${ownNameOf(k) ? ` — ${ownNameOf(k).toUpperCase()}` : ""} — ${plural(c.marks[k], "mark")}</b><br>Attempt ALL questions.`).join("<br>");
const SOCIAL_PAPER = { key: "paper", name: "Question paper", answers: false, tab: "Question paper", title: "The question paper's cover",
                       pages: ["cover", "sections", "end:paper", "pad"] };
const SOCIAL_ANSWERS = { key: "answers", name: "Answer booklet", answers: true, tab: "Answer booklet", title: "The answer booklet's cover",
                         pages: ["cover", "spaces", "extra", "marker", "pad"] };
// The social subjects' marking instructions as their papers print them (booklet.js bdSchemePages; the maintainer's bug
// list, 2026-10-29): a section's name ("Section 1 — Scottish Contexts", Higher Geography's "Section 1 — Physical
// Environments"; National 5 Geography's one table under no section's heading: ""), and History's each part's heading
// over its questions ("PART A — The Wars of Independence, 1286–1328"; Advanced Higher's fields its sections, "Section 2
// — Scotland: independence and kingship, 1249–1334"), lettered in the paper's order
const titled = s => s.replace(/\b[a-z]/g, (c, i) => i && /^(and|of|the|to)\b/.test(s.slice(i)) ? c : c.toUpperCase());
const msNamed = g => `Section ${g.n} — ${titled(nameOfSection(g.k))}`;
const GEOGRAPHY_MS = { msSection: g => C.levelId === "n5" ? "" : msNamed(g) };
const HISTORY_MS = {
  msSection: msNamed,
  msPart: (i, name) => C.levelId === "ah" ? `Section ${i + 1} — ${name}` : `PART ${String.fromCharCode(65 + i)} — ${name}`,
};
const SOCIAL_BOOKLET = {
  single: true, numbering: "throughout",
  two: [SOCIAL_PAPER], one: [SOCIAL_PAPER], answerBooks: { two: [SOCIAL_ANSWERS], one: [SOCIAL_ANSWERS] },
  end: { paper: "[END OF QUESTION PAPER]" },
  extra: "ADDITIONAL SPACE FOR ANSWERS",
  page: {
    questions: { x: 63.7, top: 54, bottom: 778, right: 538, marks: 552.8 },
    answers: { x: 60, top: 48.2, bottom: 759.7, right: 536 },
  },
  cover: {
    paper: [
      ["total", "Total marks", c => `<b>Total marks — ${csTotal(c)}</b>`],
      ["sections", "The sections", c => sectioned() ? socialSections(c) : "Attempt ALL questions."],
      ["write", "Where to write", c => c.space ? "Write your answers clearly in the answer booklet provided. In the answer booklet you must clearly identify the question number you are attempting."
                                               : "Write your answers clearly on separate paper, giving the question and part number beside each answer."],
      TECH_INK,
      ["leave", "Handing in", c => `Before leaving the examination room you must give your ${c.space ? "answer booklet" : "answers"} to the Invigilator; if you do not, you may lose all the marks for this paper.`],
    ],
    answers: [
      ["fields", "The boxes to fill in", () => `<b>Fill in these boxes and read what is printed below.</b>`],
      ["write", "Where to write", () => "Write your answers clearly in this answer booklet. You must clearly identify the question number you are attempting."],
      ["extra", "Additional space", c => c.extra ? "Additional space for answers is provided at the end of this booklet." : ""],
      TECH_INK,
      ["leave", "Handing in", () => "Before leaving the examination room you must give this booklet to the Invigilator; if you do not, you may lose all the marks for this paper."],
    ],
  },
};
// The written courses' families (business, the other social subjects, food and textiles, the expressive arts): most
// are answered apart, a paper and an answer booklet as Geography's, with a paper's sheets (Administration and IT's, AH
// Economics') a booklet of their own and an answer grid for the few multiple choice questions in such a course (Higher
// Philosophy's); some in the paper, one question and answer booklet (National 5 Philosophy, Food and Textiles and
// Practical Cookery, Higher Photography)
const WRITTEN_PAPER = { ...SOCIAL_PAPER, pages: ["cover", "sheets", "sections", "end:paper", "pad"] };
const WRITTEN_ANSWERS = { ...SOCIAL_ANSWERS, pages: ["cover", "grid", "gridBack", "spaces", "extra", "marker", "pad"] };
const WRITTEN_BOTH = { key: "answers", name: "Question and answer booklet", answers: true, tab: "Cover", title: "On the cover",
                       pages: ["cover", "sheets", "sections", "end:answers", "extra", "pad"] };
const WRITTEN_BOOKLETS = {
  booklet: {
    single: true, numbering: "throughout",
    two: [WRITTEN_BOTH, SUPPS_BOOK], one: [WRITTEN_BOTH, SUPPS_BOOK],
    end: { answers: "[END OF QUESTION PAPER]" },
    extra: "ADDITIONAL SPACE FOR ANSWERS",
    cover: {
      answers: [
        ["fields", "The boxes to fill in", () => `<b>Fill in these boxes and read what is printed below.</b>`],
        ["total", "Total marks", c => `<b>Total marks — ${csTotal(c)}</b>`],
        ["sections", "The sections", c => sectioned() ? socialSections(c) : "Attempt ALL questions."],
        ["sheets", sheetsName, c => c.sheets("")],
        ["write", "Where to write", SCIENCE_WRITE],
        TECH_INK,
        ["leave", "Handing in", () => "Before leaving the examination room you must give this booklet to the Invigilator; if you do not, you may lose all the marks for this paper."],
      ],
      supps: SUPPS_COVER,
    },
  },
  bookletAnswers: {
    ...SOCIAL_BOOKLET,
    two: [WRITTEN_PAPER, SUPPS_BOOK], one: [WRITTEN_PAPER, SUPPS_BOOK], answerBooks: { two: [WRITTEN_ANSWERS], one: [WRITTEN_ANSWERS] },
    cover: {
      paper: [
        ...SOCIAL_BOOKLET.cover.paper.slice(0, 2),
        ["sheets", sheetsName, c => c.sheets("")],
        ["grid", "Where to record the answers", c => c.gridFor() ? "Record your answers to the multiple choice questions on the answer grid in the answer booklet." : ""],
        ...SOCIAL_BOOKLET.cover.paper.slice(2),
      ],
      answers: SOCIAL_BOOKLET.cover.answers, supps: SUPPS_COVER,
    },
  },
};
const FAMILIES = {
  technologies: {
    commands: [["state", "State, name or identify"], ["outline", "Outline"], ["describe", "Describe"], ["explain", "Explain or justify"],
               ["discuss", "Discuss or evaluate"], ["compare", "Compare"], ["calculate", "Calculate"], ["draw", "Sketch, draw or annotate"],
               ["complete", "Complete"]],
    kinds: { drawing: "Drawing", reading: "Read a drawing", procedure: "Procedure", calculation: "Calculation", analysis: "Analysis",
             explanation: "Explanation", recall: "Recall", program: "Program" },
    booklet: {
      single: true, numbering: "throughout", sectionNames: false,
      two: [{ key: "answers", name: "Question and answer booklet", answers: true, tab: "Cover", title: "On the cover",
              pages: ["cover", "sheets", "sections", "end:answers", "extra", "pad"] }, SUPPS_BOOK],
      one: [{ key: "answers", name: "Question and answer booklet", answers: true, tab: "Cover", title: "On the cover",
              pages: ["cover", "sheets", "sections", "end:answers", "extra", "pad"] }, SUPPS_BOOK],
      end: { answers: "[END OF QUESTION PAPER]" },
      extra: "ADDITIONAL SPACE FOR ANSWERS",
      cover: {
        answers: [
          ["fields", "The boxes to fill in", () => `<b>Fill in these boxes and read what is printed below.</b>`],
          ["total", "Total marks", c => `<b>Total marks — ${csTotal(c)}</b>`],
          ["sections", "The sections", techSections],
          ...TECH_GC,
          ["sheets", sheetsName, c => c.sheets("")],
          ["write", "Where to write", c => c.space ? `Write your answers clearly in the spaces provided in this booklet.${c.extra ? " Additional space for answers is provided at the end of this booklet. If you use this space you must clearly identify the question number you are attempting." : ""}` : "Write your answers clearly on separate paper, giving the question and part number beside each answer."],
          TECH_INK,
          ["leave", "Handing in", () => "Before leaving the examination room you must give this booklet to the Invigilator; if you do not, you may lose all the marks for this paper."],
        ],
        supps: SUPPS_COVER,
      },
    },
    bookletAnswers: {                                    // (Higher and AH Design and Manufacture: as Mathematics')
      single: true, numbering: "throughout", sectionNames: false,
      two: [{ key: "paper", name: "Question paper", answers: false, tab: "Question paper", title: "The question paper's cover",
              pages: ["cover", "sheets", "sections", "end:paper", "pad"] }, SUPPS_BOOK],
      one: [{ key: "paper", name: "Question paper", answers: false, tab: "Question paper", title: "The question paper's cover",
              pages: ["cover", "sheets", "sections", "end:paper", "pad"] }, SUPPS_BOOK],
      answerBooks: {
        two: [{ key: "answers", name: "Answer booklet", answers: true, tab: "Answer booklet", title: "The answer booklet's cover",
                pages: ["cover", "spaces", "extra", "marker", "pad"] }],
        one: [{ key: "answers", name: "Answer booklet", answers: true, tab: "Answer booklet", title: "The answer booklet's cover",
                pages: ["cover", "spaces", "extra", "marker", "pad"] }],
      },
      end: { paper: "[END OF QUESTION PAPER]" },
      extra: "ADDITIONAL SPACE FOR ANSWERS",
      page: {
        questions: { x: 63.7, top: 54, bottom: 778, right: 538, marks: 552.8 },
        answers: { x: 60, top: 48.2, bottom: 759.7, right: 536 },
      },
      cover: {
        paper: [
          ["total", "Total marks", c => `<b>Total marks — ${csTotal(c)}</b>`],
          ["sections", "The sections", techSections],
          ["sheets", sheetsName, c => c.sheets("")],
          ["write", "Where to write", c => c.space ? "Write your answers clearly in the answer booklet provided. In the answer booklet you must clearly identify the question number you are attempting."
                                                   : "Write your answers clearly on separate paper, giving the question and part number beside each answer."],
          ["worksheets", "Worksheets", c => c.worksheets ? `For ${c.worksheets}, write your answers clearly in the worksheets provided in the answer booklet.` : ""],
          TECH_INK,
          ["leave", "Handing in", c => `Before leaving the examination room you must give your ${c.space ? "answer booklet" : "answers"} to the Invigilator; if you do not, you may lose all the marks for this paper.`],
        ],
        answers: [
          ["fields", "The boxes to fill in", () => `<b>Fill in these boxes and read what is printed below.</b>`],
          ["write", "Where to write", () => "Write your answers clearly in this answer booklet. You must clearly identify the question number you are attempting."],
          ["extra", "Additional space", c => c.extra ? "Additional space for answers is provided at the end of this booklet." : ""],
          TECH_INK,
          ["leave", "Handing in", () => "Before leaving the examination room you must give this booklet to the Invigilator; if you do not, you may lose all the marks for this paper."],
        ],
        supps: SUPPS_COVER,
      },
    },
  },
  computing: {
    commands: [["write", "Write or correct code"], ["design", "Design or refine"], ["complete", "Complete"],
               ["calculate", "Calculate or convert"], ["state", "State, name or identify"], ["describe", "Describe"],
               ["explain", "Explain or justify"], ["compare", "Compare"]],
    kinds: { code: "Write code", design: "Design", testing: "Test and evaluate", trace: "Read code", analysis: "Analysis",
             calculation: "Calculation", explanation: "Explanation", recall: "Recall" },
    booklet: {
      single: true, numbering: "throughout",               // (one booklet, its questions numbered on through the sections)
      two: [
        { key: "answers", name: "Question and answer booklet", answers: true, tab: "Cover", title: "On the cover",
          pages: ["cover", "section:core", "section:database", "section:web", "end:answers", "extra", "pad"] },
      ],
      one: [
        { key: "answers", name: "Question and answer booklet", answers: true, tab: "Cover", title: "On the cover",
          pages: ["cover", "section:core", "section:database", "section:web", "end:answers", "extra", "pad"] },
      ],
      cover: {
        answers: [
          ["fields", "The boxes to fill in", () => `<b>Fill in these boxes and read what is printed below.</b>`],
          ["total", "Total marks", c => `<b>Total marks — ${csTotal(c)}</b>`],
          ["sections", "The sections", csSections],
          ["working", "Show all workings", () => "Show all workings."],
          ["write", "Where to write", c => c.space ? `Write your answers clearly in the spaces provided in this booklet.${c.extra ? " Additional space for answers is provided at the end of this booklet. If you use this space you must clearly identify the question number you are attempting." : ""}` : "Write your answers clearly on separate paper, giving the question and part number beside each answer."],
          ["ink", "Blue or black ink", () => "Use <b>blue</b> or <b>black</b> ink."],
          ["leave", "Handing in", () => "Before leaving the examination room you must give this booklet to the Invigilator; if you do not, you may lose all the marks for this paper."],
        ],
      },
    },
  },
  mathematics: {
    commands: [["find", "Find, calculate or evaluate"], ["express", "Express, simplify or expand"], ["solve", "Solve"],
               ["calculus", "Differentiate or integrate"], ["show", "Show that"], ["prove", "Prove or disprove"],
               ["state", "State or write down"], ["sketch", "Sketch or plot"], ["explain", "Explain or justify"],
               ["use", "Use a given method"]],
    kinds: { recall: "Recall", technique: "Standard technique", problem: "Problem solving", context: "In context", proof: "Proof",
             graph: "Graphs and diagrams", explanation: "Explanation" },
    rels: { group: "Formulae list", used: "From the formulae list" },
    booklet: {
      two: [
        { key: "paper1", of: ["noncalc"], name: mathsOneName, answers: true, tab: "Paper 1", title: "Paper 1's cover",
          pages: ["cover", "sheets", "sections", "end:paper", "extra", "pad"] },
        { key: "paper2", of: ["calc"], name: "Paper 2", answers: true, tab: "Paper 2", title: "Paper 2's cover",
          pages: ["cover", "sheets", "sections", "end:paper", "extra", "pad"] },
        SUPPS_BOOK,
      ],
      one: [
        { key: "paper", name: "Question and answer booklet", answers: true, tab: "Cover", title: "On the cover",
          pages: ["cover", "sheets", "sections", "end:paper", "extra", "pad"] },
        SUPPS_BOOK,
      ],
      end: { paper: "[END OF QUESTION PAPER]" },
      extra: "ADDITIONAL SPACE FOR ANSWERS",
      cover: { paper1: mathsBooklet(["noncalc"]), paper2: mathsBooklet(["calc"]), paper: mathsBooklet(), supps: SUPPS_COVER },
    },
    bookletAnswers: {
      sectionNames: false,                                 // (Statistics' papers in one booklet: its Section 1 and 2)
      two: [
        { key: "paper1", of: MATHS_ONE, name: mathsOneName, answers: false, tab: "Paper 1", title: "Paper 1's cover",
          pages: ["cover", "sheets", "sections", "end:paper", "pad"] },
        { key: "paper2", of: MATHS_TWO, name: "Paper 2", answers: false, tab: "Paper 2", title: "Paper 2's cover",
          pages: ["cover", "sheets", "sections", "end:paper", "pad"] },
      ],
      one: [
        { key: "paper", name: "Question paper", answers: false, tab: "Question paper", title: "The question paper's cover",
          pages: ["cover", "sheets", "sections", "end:paper", "pad"] },
      ],
      answerBooks: {
        two: [
          { key: "answers1", of: MATHS_ONE, name: () => `${mathsOneName()}\nAnswer booklet`, answers: true, tab: "Paper 1 answers", title: "Paper 1's answer booklet",
            pages: ["cover", "mcqHow", "grid", "gridBack", "spaces", "extra", "marker", "pad"] },
          { key: "answers2", of: MATHS_TWO, name: "Paper 2\nAnswer booklet", answers: true, tab: "Paper 2 answers", title: "Paper 2's answer booklet",
            pages: ["cover", "mcqHow", "grid", "gridBack", "spaces", "extra", "marker", "pad"] },
        ],
        one: [
          { key: "answers", name: "Answer booklet", answers: true, tab: "Answer booklet", title: "The answer booklet's cover",
            pages: ["cover", "mcqHow", "grid", "gridBack", "spaces", "extra", "marker", "pad"] },
        ],
      },
      end: { paper: "[END OF QUESTION PAPER]" },
      extra: "ADDITIONAL SPACE FOR ANSWERS",
      page: {                                              // (an answer booklet's writing area: within its columns' rules)
        questions: { x: 63.7, top: 54, bottom: 778, right: 538, marks: 552.8 },
        answers: { x: 60, top: 48.2, bottom: 759.7, right: 536 },
      },
      cover: { paper1: mathsPaper(MATHS_ONE), paper2: mathsPaper(MATHS_TWO), paper: mathsPaper(),
               answers1: mathsAnswers(MATHS_ONE), answers2: mathsAnswers(MATHS_TWO), answers: mathsAnswers() },
    },
  },
  geography: {
    commands: [["describe", "Describe"], ["explain", "Explain, give reasons or account for"], ["match", "Match"],
               ["evidence", "Give map evidence"], ["advantages", "Advantages and disadvantages"],
               ["discuss", "Discuss, evaluate or comment"], ["analyse", "Analyse"], ["suggest", "Suggest"],
               ["state", "Give, state or identify"]],
    kinds: { map: "Map work", evaluation: "Evaluation", source: "Use a source", case_study: "Case study", process: "Explain a process" },
    booklet: { ...SOCIAL_BOOKLET, ...GEOGRAPHY_MS },
  },
  history: {
    commands: [["describe", "Describe"], ["explain", "Explain the reasons"], ["judgement", "To what extent / How important"],
               ["usefulness", "Evaluate the usefulness"], ["compare", "Compare"], ["fully", "How fully"],
               ["interpretations", "How much do sources reveal"], ["analyse", "Analyse or in what ways"]],
    kinds: { describe: "Describe", explain: "Explain", judgement: "Short essay (judgement)", usefulness: "Usefulness of a source",
             compare: "Compare", how_fully: "How fully", interpretations: "Interpretations", source_analysis: "Analyse a source", analyse: "Analyse" },
    booklet: { ...SOCIAL_BOOKLET, ...HISTORY_MS },
  },
  business: {
    commands: [["identify", "Identify, state or define"], ["outline", "Outline"], ["describe", "Describe"], ["explain", "Explain"],
               ["compare", "Compare or distinguish"], ["discuss", "Discuss, evaluate or analyse"], ["justify", "Justify"],
               ["calculate", "Calculate"], ["draw", "Draw"]],
    kinds: { read: "Read the material", recall: "Recall", describe: "Describe", explain: "Explain", compare: "Compare", discuss: "Discuss",
             justify: "Justify", calculate: "Calculation", diagram: "Diagram" },
    ...WRITTEN_BOOKLETS,
  },
  social: {
    commands: [["identify", "Identify, state or give"], ["describe", "Describe"], ["explain", "Explain"], ["analyse", "Analyse"],
               ["evaluate", "Evaluate"], ["judgement", "To what extent / Do you agree"]],
    kinds: { recall: "Recall", describe: "Describe", explain: "Explain", apply: "Apply to a case", analyse: "Analyse", evaluate: "Evaluate",
             judgement: "Judgement", decision: "Decide from sources", argument: "Arguments" },
    ...WRITTEN_BOOKLETS,
  },
  food_textiles: {
    commands: [["identify", "Identify, state or give"], ["describe", "Describe"], ["explain", "Explain"], ["evaluate", "Evaluate"],
               ["analyse", "Analyse"], ["calculate", "Calculate"]],
    kinds: { recall: "Recall", describe: "Describe", explain: "Explain", evaluate: "Evaluate", analyse: "Analyse", calculate: "Calculation" },
    ...WRITTEN_BOOKLETS,
  },
  expressive: {
    commands: [["identify", "Identify, select or give"], ["describe", "Describe"], ["explain", "Explain"], ["comment", "Comment"],
               ["analyse", "Analyse"], ["evaluate", "Evaluate"]],
    kinds: { recall: "Recall", describe: "Describe", explain: "Explain", comment: "Comment on a work", studied: "Works studied",
             analyse: "Analyse", evaluate: "Evaluate" },
    ...WRITTEN_BOOKLETS,
  },
};

// A course's profile: its own (its data's profile.json) over its family's over BASE, the booklet's parts merged one
// level down
const profileOf = (own = {}) => {
  const fam = FAMILIES[own.family] || {};
  const book = own.answers === "booklet" && fam.bookletAnswers ? fam.bookletAnswers                  // (a family answered both ways)
    : fam.booklet || (own.exam?.paper1 ? SCIENCE_PAPERS : null);                                      // (a science of two papers)
  return { ...BASE, ...fam, ...own, booklet: { ...BASE.booklet, ...book, ...own.booklet } };
};
// A multiple-choice question's letters, as the course's papers print them: ["A", "B", "C", "D", "E"]
const optionKeys = () => [...C.profile.options];
// The cover's sheets paragraph named after the course's sheets ("Data & Relationships Sheets")
function sheetsName() {
  const names = C.sheets.map(s => s.title.replace(/\s*sheet$/i, ""));
  return names.length ? `${names.join(" & ")} Sheet${names.length > 1 ? "s" : ""}` : "Sheets";
}
