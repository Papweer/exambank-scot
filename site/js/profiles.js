// What the app knows of a course beyond its questions: its profile, the course's own facts (its data's profile.json,
// from courses/<course>/course.json: its series, the share codes' order, its multiple-choice letters, its units' short
// names, the exam's sections, Section 1's sample question, its sheets, where answers are written) over its subject
// family's (FAMILIES: the technologies, computing, Mathematics, Geography, History, business, the other social subjects,
// food and textiles, the expressive arts, English, languages; a family answered in the paper by some courses and in an answer booklet by
// others has the second's booklets as bookletAnswers, and a course answered on lined paper, its booklet giving no part a
// space (course.json answer_booklet "lined"), its family's question paper as lined) over BASE, what every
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
const SUPPS_BOOK = { key: "supps", only: "supps", get name() { return bdSuppsName(); }, answers: false, get tab() { return bdSuppsName(); },
                     get title() { const n = bdSuppsName().toLowerCase(); return `The ${n}${n.endsWith("s") ? "'" : "'s"} cover`; }, pages: ["cover", "supps", "pad"] };
const SUPPS_COVER = [["fields", "The boxes to fill in", c => c.worksheets ? FILL_IN[2]() : ""],   // (its worksheets are answered on and handed in)
                     ["for", "The sheets", c => c.supps ? `${c.supps}.` : ""]];

// The booklets the families share, and the cover paragraphs they print (BASE.booklet.cover says how each is written)
const both = books => ({ two: books, one: books });        // (a paper's booklets, whether its sections are in two or one)
const BOTH_BOOK = { key: "answers", name: "Question and answer booklet", answers: true, tab: "Cover", title: "On the cover", pages: ["cover", "sheets", "sections", "end:answers", "extra", "pad"] };
const PAPER_BOOK = { key: "paper", name: "Question paper", answers: false, tab: "Question paper", title: "The question paper's cover", pages: ["cover", "sheets", "sections", "end:paper", "pad"] };
const ANSWER_BOOK = { key: "answers", name: "Answer booklet", answers: true, tab: "Answer booklet", title: "The answer booklet's cover", pages: ["cover", "spaces", "extra", "marker", "pad"] };
const IN_PAPER = { single: true, numbering: "throughout", end: { answers: "[END OF QUESTION PAPER]" }, extra: "ADDITIONAL SPACE FOR ANSWERS" };   // (answered in the paper)
const APART = {                                            // (answered in an answer booklet, each question's space under its number)
  single: true, numbering: "throughout", end: { paper: "[END OF QUESTION PAPER]" }, extra: "ADDITIONAL SPACE FOR ANSWERS",
  page: { questions: { x: 63.7, top: 54, bottom: 778, right: 538, marks: 552.8 }, answers: { x: 60, top: 70, bottom: 760, right: 536 } },   // (an answer booklet's spaces: from under its columns' heading, each number 6 pt down, to their foot, as the SQA's are measured: tools/answer_space.py)
};
const onPaper = (to = "") => `Write your answers${to} clearly on separate paper, giving the question and part number beside each answer.`;
const handIn = what => `Before leaving the examination room you must give ${what} to the Invigilator; if you do not, you may lose all the marks for this paper.`;
const SCIENCE_WRITE = c => {
  const to = c.many && c.circle() ? " to Section 2" : "";
  if (!c.space) return c.apart() ? onPaper(to) : "";
  return [c.apart() && `Write your answers${to} clearly in the spaces provided in this booklet.`,
          c.extra && "Additional space for answers and rough work is provided at the end of this booklet. If you use this space you must clearly identify the question number you are attempting.",
          "Any rough work must be written in this booklet.", c.apart() && "Score through your rough work when you have written your final copy."].filter(Boolean).join(" ");
};
const WRITE_HERE = ["write", "Where to write", c => c.space ? `Write your answers clearly in the spaces provided in this booklet.${c.extra ? " Additional space for answers is provided at the end of this booklet. If you use this space you must clearly identify the question number you are attempting." : ""}` : onPaper()];
const WRITE_LINED = ["write", "Where to write", () => "Write your answers clearly in the answer booklet provided. In the answer booklet you must clearly identify the question number you are attempting."];
const FILL_IN = ["fields", "The boxes to fill in", () => `<b>Fill in these boxes and read what is printed below.</b>`];
const INK_LINE = ["ink", "Blue or black ink", () => "Use <b>blue</b> or <b>black</b> ink."];
const LEAVE_HERE = ["leave", "Handing in", c => handIn(c.space || !c.apart() ? "this booklet" : c.onPage() ? "this booklet and your answers" : "your answers")];
const LEAVE_LINED = ["leave", "Handing in", c => handIn(`your answer booklet${c.worksheets ? " and worksheets" : ""}`)];
const TOTAL_LINE = ["total", "Total marks", c => `<b>Total marks — ${csTotal(c)}</b>`];
const PAPER_SHEETS = ["sheets", sheetsName, c => c.sheets("")];
const APART_SHEETS = ["apart", () => bdSuppsName(), c => c.apartSheets];   // (the paper's own words name a supplementary sheet or worksheet, but no passage)

const BASE = {
  // A question's id reads <folder>_<year>_p<part>_q<question> (the converter's). The course's versions (series), newest
  // first: told by the id's folder and the years given (from, to); tag, a short word before the year in a question's
  // label ("Old 2010 Q4"; none: "2026 P1 Q20"), long its longer form; a series' parts (two or more) are its part_name's (one, or each part's)
  // ("Paper" when none: "2026 P1 Q20"; "Section": "CfE 2018 S2 Q3"), by number or by part_names, one name each (old AH
  // Biology's "C Biotechnology": "Old AH 2012 SC Biotechnology Q1", "Section C Biotechnology")
  series: [],
  share_codes: null,                                       // the folders as a share link packs them (null: the series' order)
  options: "ABCDE",                                        // a multiple-choice question's letters
  units_short: {},                                         // a unit's short name (else the taxonomy's)
  kinds: {},                                               // a question kind's name (else KIND_NAMES)
  // the command words a question asks with (the SQA's in the sciences), those asking for the same thing as one: [id,
  // what Browse calls them]; which ones each part asks with is the index's `commands` (pipeline/tools/sitequestion.ts).
  // commandFilter: whether Browse offers them (not where they repeat the kinds, or most questions have none)
  commandFilter: true,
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
    // name, a function of the course for some; named, the builder calls it by its name (the sections it holds) and
    // not its tab
    two: [
      { key: "questions", name: "Section 1 — Questions", named: true, answers: false, tab: "Question paper", title: "The question paper's cover",
        pages: ["cover", "sheets", "section:mcq", "end:questions", "pad"] },
      { key: "answers", name: "Section 1 — Answer grid\nand Section 2", plain: "Section 2", named: true, answers: true, tab: "Answer booklet", title: "The answer booklet's cover",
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
        ["grid", "Where to record the answers", c => c.grid ? `Record your answers on the answer grid on ${c.grid} of your question and answer booklet.` : c.circle() ? "Circle your answer to each question in this booklet." : ""],
        ["sheets", sheetsName, c => c.sheets("of this booklet")],
        ["leave", "Handing in", c => handIn(`${c.onPage() ? "this booklet and " : ""}your ${c.space ? "question and answer booklet" : "answers"}`)],
      ],
      answers: [
        FILL_IN,
        ["total", "Total marks", c => `<b>Total marks — ${c.mcq + c.written}</b>`],
        ["s1", () => severalSections() ? "Section 1" : "Attempt all questions", c => !c.mcq ? "" : [c.many && `<b>SECTION 1 — ${plural(c.mcq, "mark")}</b>`, "Attempt ALL questions.",   // (one section: its total is the cover's)
          c.grid && c.how ? `Instructions for ${c.many ? "completion of Section 1" : "recording your answers"} are given on ${c.how}.` : c.grid ? `Record your answers on the answer grid on ${c.grid}.`
            : c.circle() && `Circle your answer to each question${c.two ? " in the question paper" : ""}.`].filter(Boolean).join("<br>")],
        ["s2", () => severalSections() ? "Section 2" : "Attempt all questions", c => !c.written ? "" : `${c.many ? `<b>SECTION 2 — ${plural(c.written, "mark")}</b><br>` : ""}Attempt ALL questions.`],
        ["sheets", sheetsName, c => c.sheets(c.two ? "of the question paper" : "")],
        ["write", "Where to write", SCIENCE_WRITE],
        INK_LINE,
        ["leave", "Handing in", c => c.two && c.onPage() ? handIn(c.space ? "this booklet and the question paper" : "the question paper and your answers") : LEAVE_HERE[2](c)],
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
// multiple choice, printed in Paper 1, is circled there. The commands are the
// family's (pipeline/tools/sitequestion.ts), the kinds' names shared/classification/kinds/mathematics.md's, the
// formulas the formulae list's
const mathsWrite = of => ["write", "Where to write", c => {
  const to = c.circle(of) ? " to the other questions" : "";
  return !c.apart(of) ? "" : c.space ? `Write your answers${to} clearly in the spaces provided in the answer booklet. The size of the space provided for an answer is not an indication of how much to write. You do not need to use all the space.` : onPaper(to);
}];
const mathsLeave = of => ["leave", "Handing in", c => handIn(bdAnd([c.onPage(of) && "the question paper", c.apart(of) && `your ${c.space ? "answer booklet" : "answers"}`].filter(Boolean)))];
const mathsExtra = of => ["extra", "Additional space", c => c.space && c.extra && c.apart(of) ? "Additional space for answers is provided at the end of the answer booklet. If you use this space you must clearly identify the question number you are attempting." : ""];
const MATHS_CALC = { noncalc: "You must NOT use a calculator.", calc: "You may use a calculator." };
const paperHeld = (of, c) => Object.keys(c.marks).filter(k => !of || of.includes(k));   // (the paper's sections in a booklet of those sections: of, or all)
const paperTotal = of => ["total", "Total marks", c => `<b>Total marks — ${sum(paperHeld(of, c), k => c.marks[k])}</b>`];
const ATTEMPT_ALL = ["attempt", "Attempt all questions", () => "Attempt ALL questions."];
const mathsCalc = (of, c) => {                             // (what they say of a calculator)
  const has = paperHeld(of, c), none = has.includes("noncalc");
  return none && has.length > 1 ? `Section 1: ${MATHS_CALC.noncalc.toLowerCase()} Section 2: ${MATHS_CALC.calc.toLowerCase()}` : MATHS_CALC[none ? "noncalc" : "calc"];
};
const mathsHead = of => [                                  // (what a cover says of the paper, in both kinds of booklet)
  paperTotal(of),
  ATTEMPT_ALL,
  ["calc", "Calculator", c => mathsCalc(of, c)],
  ["working", "Show your working", () => "To earn full marks you must show your working in your answers."],
  ["units", "Units", () => `State the units for your answer where appropriate.${C.subject === "Mathematics of Mechanics" ? " Any rounded answer should be accurate to an appropriate number of significant figures unless otherwise stated." : ""}`],
];
const mathsPaper = of => [                                 // (a question paper's cover)
  ...mathsHead(of),
  ["scale", "Scale drawings", () => calcCourse() ? "You will not earn marks for answers obtained by readings from scale drawings." : ""],
  ["grid", "Where to record the answers", c => c.circle(of) ? "Circle your answer to each multiple choice question in the question paper." : ""],
  mathsWrite(of),
  mathsExtra(of),
  INK_LINE,
  mathsLeave(of),
  ["sheets", () => C.sheets.find(s => s.separate)?.title || "Sheets", c => C.sheets.some(s => s.separate) ? c.sheets("") : ""],   // (Statistics' tables, a booklet of their own)
];
const mathsAnswers = of => [                               // (an answer booklet's cover)
  FILL_IN,
  ["calc", "Calculator", c => paperHeld(of, c).join() === "noncalc" ? MATHS_CALC.noncalc : ""],
  mathsWrite(of),
  mathsExtra(of),
  INK_LINE,
  mathsLeave(of),
];
const mathsBooklet = of => [                               // (a question and answer booklet's cover)
  FILL_IN,
  ...mathsHead(of),
  WRITE_HERE,
  INK_LINE,
  LEAVE_HERE,
];
const MATHS_ONE = ["noncalc", "paper1"], MATHS_TWO = ["calc", "paper2"];   // (what each of two papers holds)
const MATHS_BOTH = { ...BOTH_BOOK, pages: ["cover", "sheets", "sections", "end:paper", "extra", "pad"] };
const mathsOneName = () => calcCourse() ? "Paper 1 (Non-calculator)" : "Paper 1";
// A science of two papers (Higher Environmental Science: course.json's exam, `paper1` and `paper2`, as Statistics'): each
// a question and answer booklet as the papers print them, or one for both, its sections by number
const sciencePaper = of => [                               // (a question and answer booklet's cover)
  FILL_IN,
  paperTotal(of),
  ATTEMPT_ALL,
  PAPER_SHEETS,
  ["write", "Where to write", SCIENCE_WRITE],
  INK_LINE,
  LEAVE_HERE,
];
const SCIENCE_PAPERS = {
  sectionNames: false,
  two: [
    { ...BOTH_BOOK, key: "paper1", of: ["paper1"], name: "Paper 1", tab: "Paper 1", title: "Paper 1's cover" },
    { ...BOTH_BOOK, key: "paper2", of: ["paper2"], name: "Paper 2", tab: "Paper 2", title: "Paper 2's cover" },
    SUPPS_BOOK,
  ],
  one: [{ ...BOTH_BOOK, key: "paper" }, SUPPS_BOOK],
  cover: { paper1: sciencePaper(["paper1"]), paper2: sciencePaper(["paper2"]), paper: sciencePaper(), supps: SUPPS_COVER },
};
// Computing Science (its papers from 2021): one question and answer booklet, Section 1 and then a choice of Section 2
// (Database design and development) or Section 3 (Web design and development), each section's name in its heading
// (course.json's exam), Advanced Higher's a question paper answered on lined paper; the commands its family's (pipeline/tools/sitequestion.ts), the kinds' names
// shared/classification/kinds/computing.md's
const csTotal = c => Object.entries(c.marks).reduce((s, [k, m]) => {      // (a choice counted once: its larger option)
  const alt = C.profile.exam?.[k]?.or;
  return alt && alt in c.marks ? (Object.keys(c.marks).indexOf(k) < Object.keys(c.marks).indexOf(alt) ? s + Math.max(m, c.marks[alt]) : s) : s + m;
}, 0);
const csSections = c => {                                  // (each section's line, with its choice where both are in it)
  if (!c.many) return "Attempt ALL questions.";
  const ks = Object.keys(c.marks), line = (k, i) => `<b>SECTION ${i + 1} — ${nameOfSection(k)} — ${plural(c.marks[k], "mark")}</b>`;
  const alt = k => C.profile.exam?.[k]?.or;
  return ks.map((k, i) => alt(k) && ks.includes(alt(k)) ? (ks.indexOf(alt(k)) > i ? `<b>Attempt EITHER Section ${i + 1} OR Section ${ks.indexOf(alt(k)) + 1}</b><br>${line(k, i)}` : line(k, i))
    : `${line(k, i)}<br>Attempt ALL questions.`).join("<br>");
};
// The technologies (Graphic Communication and Design and Manufacture, their papers from 2014): one question and answer
// booklet, its questions numbered on through its sections (Design and Manufacture's Section 1 and Section 2, their
// headings without names, as printed), Graphic Communication's cover saying what its drawings use; a course answered
// on lined paper (Higher and Advanced Higher Design and Manufacture, AH Engineering Science) a question paper; a paper
// whose questions use supplementary sheets (Graphic Communication's layouts and drawings, AH Engineering Science's
// worksheets) has them as a booklet of their own, each sheet under the paper's heading
const techGC = () => C.subject === "Graphic Communication";
const TECH_GC = [                                          // (what Graphic Communication's covers say of its drawings)
  ["calculator", "Calculator", "You may use a calculator."],
  ["dimensions", "Dimensions", "All dimensions are in mm."],
  ["projection", "Projection", "All technical sketches and drawings use third angle projection."],
  ["measuring", "Measuring", "You may use rulers, compasses or trammels for measuring."],
  ["sketches", "Sketches", "In all questions you may use sketches and annotations to support your answer if you wish."],
].map(([key, name, words]) => [key, name, () => techGC() ? words : ""]);
const techSections = c => c.many ? Object.keys(c.marks).map((k, i) => `<b>SECTION ${i + 1} — ${plural(c.marks[k], "mark")}</b><br>Attempt ALL questions.`).join("<br>")
                                      : "Attempt ALL questions.";
// The social subjects (Geography and History, their papers from 2014): a question paper, its sections named as printed
// ("SECTION 1 — PHYSICAL ENVIRONMENTS — 30 marks"), its questions numbered on through them, answered on lined paper;
// the choices a paper gives
// (EITHER Question 1 OR Question 2, any TWO of six) are not modelled: a built paper's sections are attempted in full.
// Each family's commands and kinds are its own (pipeline/tools/sitequestion.ts, shared/classification/kinds/)
const socialSections = c => Object.keys(c.marks).map((k, i) => `<b>SECTION ${i + 1}${ownNameOf(k) ? ` — ${ownNameOf(k).toUpperCase()}` : ""} — ${plural(c.marks[k], "mark")}</b><br>Attempt ALL questions.`).join("<br>");
const SOCIAL_PAPER = { ...PAPER_BOOK, pages: ["cover", "sections", "end:paper", "pad"] };
const SOCIAL_SECTIONS = ["sections", "The sections", c => c.many ? socialSections(c) : "Attempt ALL questions."];
// The social subjects' marking instructions as their papers print them (booklet.js
// bdSchemePages): a section's name ("Section 1 — Scottish Contexts", Higher Geography's "Section 1 — Physical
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
const SOCIAL_BOOKLET = { ...APART, ...both([SOCIAL_PAPER]), cover: { paper: [TOTAL_LINE, SOCIAL_SECTIONS, WRITE_LINED, INK_LINE, LEAVE_LINED] } };
// The written courses' families (business, the other social subjects, food and textiles, the expressive arts, English,
// languages): most are answered on lined paper, a question paper as Geography's, with a paper's sheets (Administration
// and IT's, AH Economics') a booklet of their own; some in the paper, one question and answer booklet (National 5 Philosophy, Food
// and Textiles and Practical Cookery, Higher Photography)
const WRITTEN_BOOKLETS = {
  booklet: {
    ...IN_PAPER, ...both([BOTH_BOOK, SUPPS_BOOK]),
    cover: { answers: [FILL_IN, TOTAL_LINE, SOCIAL_SECTIONS, PAPER_SHEETS, APART_SHEETS, ["write", "Where to write", SCIENCE_WRITE], INK_LINE, LEAVE_HERE], supps: SUPPS_COVER },
  },
  lined: {
    ...APART, ...both([PAPER_BOOK, SUPPS_BOOK]),
    cover: { paper: [TOTAL_LINE, SOCIAL_SECTIONS, PAPER_SHEETS, APART_SHEETS, WRITE_LINED, INK_LINE, LEAVE_LINED], supps: SUPPS_COVER },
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
      ...IN_PAPER, ...both([BOTH_BOOK, SUPPS_BOOK]), sectionNames: false,
      cover: { answers: [FILL_IN, TOTAL_LINE, ["sections", "The sections", techSections], ...TECH_GC, PAPER_SHEETS, WRITE_HERE, INK_LINE, LEAVE_HERE], supps: SUPPS_COVER },
    },
    lined: {                                             // (Higher and AH Design and Manufacture, AH Engineering Science)
      ...APART, ...both([PAPER_BOOK, SUPPS_BOOK]), sectionNames: false,
      cover: {
        paper: [
          TOTAL_LINE, ["sections", "The sections", techSections], PAPER_SHEETS, WRITE_LINED,
          ["worksheets", "Worksheets", c => c.worksheets ? `For ${c.worksheets}, write your answers clearly in the worksheets provided.` : ""],
          INK_LINE, LEAVE_LINED,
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
      ...both([{ ...BOTH_BOOK, pages: ["cover", "section:core", "section:database", "section:web", "end:answers", "extra", "pad"] }]),
      cover: { answers: [FILL_IN, TOTAL_LINE, ["sections", "The sections", csSections], ["working", "Show all workings", () => "Show all workings."], WRITE_HERE, INK_LINE, LEAVE_HERE] },
    },
    lined: { ...APART, ...both([PAPER_BOOK]), cover: { paper: [TOTAL_LINE, ["sections", "The sections", csSections], WRITE_LINED, INK_LINE, LEAVE_LINED] } },   // (AH)
  },
  mathematics: {
    // the sections its schemes print under a part's marking, each headed by its name: the editor adds them (edparts.js).
    // head: every heading a scheme prints for it (Higher's 2013 "Regularly occurring responses", Advanced Higher's 2022-24
    // "Commonly observed response", 2014-15 "Note"); now: the heading a section added is copied from
    sections: [{ key: "notes", name: "Notes", head: /^notes?\b/i, now: /^notes\b/i },
               { key: "cor", name: "Commonly observed responses", head: /^(commonly observed|regularly occurring) responses?\b/i, now: /^commonly observed responses\b/i }],
    commands: [["find", "Find, calculate or evaluate"], ["express", "Express, simplify or expand"], ["solve", "Solve"],
               ["calculus", "Differentiate or integrate"], ["show", "Show that"], ["prove", "Prove or disprove"],
               ["state", "State or write down"], ["sketch", "Sketch or plot"], ["explain", "Explain or justify"],
               ["use", "Use a given method"]],
    kinds: { recall: "Recall", technique: "Standard technique", problem: "Problem solving", context: "In context", proof: "Proof",
             graph: "Graphs and diagrams", explanation: "Explanation" },
    rels: { group: "Formulae list", used: "From the formulae list" },
    booklet: {
      two: [
        { ...MATHS_BOTH, key: "paper1", of: ["noncalc"], name: mathsOneName, tab: "Paper 1", title: "Paper 1's cover" },
        { ...MATHS_BOTH, key: "paper2", of: ["calc"], name: "Paper 2", tab: "Paper 2", title: "Paper 2's cover" },
        SUPPS_BOOK,
      ],
      one: [{ ...MATHS_BOTH, key: "paper" }, SUPPS_BOOK],
      end: APART.end, extra: APART.extra,
      cover: { paper1: mathsBooklet(["noncalc"]), paper2: mathsBooklet(["calc"]), paper: mathsBooklet(), supps: SUPPS_COVER },
    },
    bookletAnswers: {
      sectionNames: false,                                 // (Statistics' papers in one booklet: its Section 1 and 2)
      two: [
        { ...PAPER_BOOK, key: "paper1", of: MATHS_ONE, name: mathsOneName, tab: "Paper 1", title: "Paper 1's cover" },
        { ...PAPER_BOOK, key: "paper2", of: MATHS_TWO, name: "Paper 2", tab: "Paper 2", title: "Paper 2's cover" },
      ],
      one: [PAPER_BOOK],
      answerBooks: {
        two: [
          { ...ANSWER_BOOK, key: "answers1", of: MATHS_ONE, name: () => `${mathsOneName()}\nAnswer booklet`, tab: "Paper 1 answers", title: "Paper 1's answer booklet" },
          { ...ANSWER_BOOK, key: "answers2", of: MATHS_TWO, name: "Paper 2\nAnswer booklet", tab: "Paper 2 answers", title: "Paper 2's answer booklet" },
        ],
        one: [ANSWER_BOOK],
      },
      end: APART.end, extra: APART.extra, page: APART.page,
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
    commandFilter: false,
    commands: [["describe", "Describe"], ["explain", "Explain the reasons"], ["judgement", "To what extent / How important"],
               ["usefulness", "Evaluate the usefulness"], ["compare", "Compare"], ["fully", "How fully"],
               ["interpretations", "How much do sources reveal"], ["analyse", "Analyse or in what ways"]],
    kinds: { describe: "Describe", explain: "Explain", judgement: "Short essay (judgement)", usefulness: "Usefulness of a source",
             compare: "Compare", how_fully: "How fully", interpretations: "Interpretations", source_analysis: "Analyse a source", analyse: "Analyse" },
    booklet: { ...SOCIAL_BOOKLET, ...HISTORY_MS },
  },
  business: {
    commandFilter: false,
    commands: [["identify", "Identify, state or define"], ["outline", "Outline"], ["describe", "Describe"], ["explain", "Explain"],
               ["compare", "Compare or distinguish"], ["discuss", "Discuss, evaluate or analyse"], ["justify", "Justify"],
               ["calculate", "Calculate"], ["draw", "Draw"]],
    kinds: { read: "Read the material", recall: "Recall", describe: "Describe", explain: "Explain", compare: "Compare", discuss: "Discuss",
             justify: "Justify", calculate: "Calculation", diagram: "Diagram" },
    ...WRITTEN_BOOKLETS,
  },
  social: {
    commandFilter: false,
    commands: [["identify", "Identify, state or give"], ["describe", "Describe"], ["explain", "Explain"], ["analyse", "Analyse"],
               ["evaluate", "Evaluate"], ["judgement", "To what extent / Do you agree"]],
    kinds: { recall: "Recall", describe: "Describe", explain: "Explain", apply: "Apply to a case", analyse: "Analyse", evaluate: "Evaluate",
             judgement: "Judgement", decision: "Decide from sources", argument: "Arguments" },
    ...WRITTEN_BOOKLETS,
  },
  food_textiles: {
    commandFilter: false,
    commands: [["identify", "Identify, state or give"], ["describe", "Describe"], ["explain", "Explain"], ["evaluate", "Evaluate"],
               ["analyse", "Analyse"], ["calculate", "Calculate"]],
    kinds: { recall: "Recall", describe: "Describe", explain: "Explain", evaluate: "Evaluate", analyse: "Analyse", calculate: "Calculation" },
    ...WRITTEN_BOOKLETS,
  },
  expressive: {
    commandFilter: false,
    commands: [["identify", "Identify, select or give"], ["describe", "Describe"], ["explain", "Explain"], ["comment", "Comment"],
               ["analyse", "Analyse"], ["evaluate", "Evaluate"]],
    kinds: { recall: "Recall", describe: "Describe", explain: "Explain", comment: "Comment on a work", studied: "Works studied",
             analyse: "Analyse", evaluate: "Evaluate" },
    ...WRITTEN_BOOKLETS,
  },
  english: {
    commands: [["identify", "Identify"], ["summarise", "Summarise"], ["explain", "Explain"], ["analyse", "Analyse"],
               ["evaluate", "Evaluate"], ["discuss", "Discuss"]],
    kinds: { understanding: "Understanding", analysis: "Analysis", link: "Link", evaluation: "Evaluation",
             comparison: "Compare the passages", wider_text: "Wider text", essay: "Critical essay" },
    ...WRITTEN_BOOKLETS,
  },
  languages: {
    commandFilter: false,
    commands: [["identify", "Identify or give"], ["describe", "Describe"], ["explain", "Explain"], ["suggest", "Suggest"],
               ["analyse", "Analyse"], ["evaluate", "Evaluate"], ["discuss", "Discuss"], ["translate", "Translate"], ["write", "Write"]],
    kinds: { understanding: "Understanding", analysis: "Analysis", evaluation: "Evaluation", background: "The Roman world",
             extended: "Extended response", translation: "Translation", writing: "Writing" },
    ...WRITTEN_BOOKLETS,
  },
};

// A course's profile: its own (its data's profile.json) over its family's over BASE, the booklet's parts merged one
// level down
const profileOf = (own = {}) => {
  const fam = FAMILIES[own.family] || {};
  const book = own.answer_booklet === "lined" ? fam.lined || fam.booklet
    : own.answers === "booklet" && fam.bookletAnswers ? fam.bookletAnswers                           // (a family answered both ways)
    : fam.booklet || (own.exam?.paper1 ? SCIENCE_PAPERS : null);                                      // (a science of two papers)
  return { ...BASE, ...fam, ...own, booklet: { ...BASE.booklet, ...book, ...own.booklet } };
};
// The courses Practice has a calculator for, by level: those whose papers' covers say "You may use a calculator.", and the
// sciences and engineering, whose questions need one
const CALCULATOR = Object.fromEntries(Object.entries({
  ah: "biology chemistry computing-science engineering-science graphic-communication mathematics-of-mechanics mathematics physics statistics",
  higher: "applications-of-mathematics biology business-management chemistry computing-science economics engineering-science environmental-science graphic-communication human-biology mathematics physics",
  n5: "applications-of-mathematics biology business-management chemistry computing-science economics electronics engineering-science environmental-science graphic-communication mathematics physics practical-cookery",
}).flatMap(([level, names]) => names.split(" ").map(n => [`${level}-${n}`, true])));
const hasCalculator = () => !!CALCULATOR[C.id];
// A multiple-choice question's letters, as the course's papers print them: ["A", "B", "C", "D", "E"]
const optionKeys = () => [...C.profile.options];
// The cover's sheets paragraph named after the course's sheets ("Data & Relationships Sheets")
function sheetsName() {
  const names = C.sheets.map(s => s.title.replace(/\s*sheet$/i, ""));
  return names.length ? `${names.join(" & ")} Sheet${names.length > 1 ? "s" : ""}` : "Sheets";
}
