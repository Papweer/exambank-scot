// What the app knows of a course beyond its questions: its profile, the course's own facts (its data's profile.json,
// from courses/<course>/course.json: its series, the share codes' order, its multiple-choice letters, its units' short
// names, the exam's sections, Section 1's sample question, its sheets) over BASE, what every course of the SQA sciences
// shares: the command words, the kinds' names and how the booklets print. BASE's booklets follow the SQA's 2025
// National 5 booklets (the 2027 single sitting: a question paper, and a question and answer booklet holding the answer
// grid and Section 2), measured from shared/booklet_reference/ (pt, on A4).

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
  // A question's id reads <folder>_<year>_p<part>_q<question> (the converter's). The course's versions (series), newest
  // first: told by the id's folder and the years given (from, to); tag, a short word before the year in a question's
  // label ("Old 2010 Q4"; none: "2026 P1 Q20"), long its longer form; a two-part series' parts are its part_name's
  // ("Paper" when none: "2026 P1 Q20"; "Section": "CfE 2018 S2 Q3")
  series: [],
  share_codes: null,                                       // the folders as a share link packs them (null: the series' order)
  options: "ABCDE",                                        // a multiple-choice question's letters
  units_short: {},                                         // a unit's short name (else the taxonomy's)
  kinds: {},                                               // a question kind's name (else KIND_NAMES)
  // the command words a question asks with (the SQA's in the sciences), those asking for the same thing as one: [id,
  // what Browse calls them]; which ones each part asks with is the index's `commands` (tools/export_site.py)
  commands: [["calculate", "Calculate or determine"], ["state", "State, name or identify"], ["explain", "Explain or justify"],
             ["show", "Show that"], ["describe", "Describe"], ["suggest", "Suggest or predict"], ["draw", "Sketch or draw"],
             ["compare", "Compare"]],
  // the course's own (course.json): exam, a full exam's sections, {mcq, written: {marks, minutes}} (its pace); sample,
  // Section 1's sample question {q, options, answer, changed}, on which its instructions show how to answer, change and
  // change back an answer; sheets, its sheets' ids in the order a paper prints them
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
        ["s2", () => sectioned() ? "Section 2" : "Attempt all questions", c => !c.written ? "" : sectioned() ? `<b>SECTION ${c.mcq ? 2 : 1} — ${c.written} marks</b><br>Attempt ALL questions.`
                                                               : "Attempt ALL questions."],   // (one section: its total is the cover's)
        ["sheets", sheetsName, c => c.sheets(c.two ? "of the question paper" : "")],
        ["write", "Where to write", c => c.space ? `Write your answers clearly in the spaces provided in this booklet.${c.extra ? " Additional space for answers and rough work is provided at the end of this booklet. If you use this space you must clearly identify the question number you are attempting." : ""} Any rough work must be written in this booklet. Score through your rough work when you have written your final copy.` : "Write your answers clearly on separate paper, giving the question and part number beside each answer."],
        ["ink", "Blue or black ink", () => "Use <b>blue</b> or <b>black</b> ink."],
        ["leave", "Handing in", () => "Before leaving the examination room you must give this booklet to the Invigilator; if you do not, you may lose all the marks for this paper."],
      ],
    },
  },
};

// A course's profile: its own (its data's profile.json) over BASE, the booklet's parts merged one level down
const profileOf = (own = {}) => ({ ...BASE, ...own, booklet: { ...BASE.booklet, ...own.booklet } });
// A multiple-choice question's letters, as the course's papers print them: ["A", "B", "C", "D", "E"]
const optionKeys = () => [...C.profile.options];
// The cover's sheets paragraph named after the course's sheets ("Data & Relationships Sheets")
function sheetsName() {
  const names = C.sheets.map(s => s.title.replace(/\s*sheet$/i, ""));
  return names.length ? `${names.join(" & ")} Sheet${names.length > 1 ? "s" : ""}` : "Sheets";
}
