// The papers' layouts (round 8): what a course's paper is made of, so that another subject can bring its own. A
// course's format gives the covers' level and subject; its booklets (two separate papers, or one) as a recipe of pages
// each; where the text sits on a booklet's pages; the parts of each cover (the details a candidate fills in, the boxes,
// each paragraph) and the words of its instructions. Higher Physics follows the National 5 booklets of 2025 (the 2027
// single sitting: a question paper, and a question and answer booklet holding the answer grid and Section 2), measured
// from shared/booklet_reference/ (pt, on A4). A recipe's steps are the builder's (bdBooklets): cover, sheets, mcqHow
// (Section 1's instructions), grid, gridBack (the blank back of the grid), startEven (a "turn over" page so the next
// section starts on a left-hand page), section:mcq, section:written, end:<marker>, extra (additional space), pad
// (blank pages to a whole number of folded sheets).

// The details a candidate can be asked to fill in on a cover: a label and its box's width, or boxes for digits. Their
// order here is where one goes when it is added (among a format's own): the school, the candidate's name, the class's
// (a row of their own), then the numbers.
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
const CV_CUSTOM_W = 181;                                   // (a field of the teacher's own naming)

const PAPER_FORMATS = {
  "higher-physics": {
    level: "H", levelName: "Higher", subject: "Physics",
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
    notice: "This is not an official SQA paper.",          // (small, at the foot of each cover and of each booklet's last page)
    // The marking instructions' cover (as the SQA's: the level's block, a rule, three centred lines, a note at its foot)
    msCover: c => [c.title, `${c.levelName} ${c.subject}`, "Marking Instructions"],
    msNote: "The questions and their marking instructions are from SQA past papers, © Scottish Qualifications Authority.",
    end: {
      questions: "[END OF SECTION 1. NOW ATTEMPT THE QUESTIONS IN SECTION 2 OF YOUR QUESTION AND ANSWER BOOKLET]",
      answers: "[END OF QUESTION PAPER]",
    },
    // A cover's paragraphs, each a part the cover editor can leave out: [key, what the editor calls it, its words given
    // what the paper holds (c: mcq, written marks, total, the page a sheet or the grid is on, two booklets or one)].
    cover: {
      questions: [
        ["how", "Where Section 1's instructions are", c => c.mcq && c.grid ? `Instructions for the completion of Section 1 are given on ${c.how} of your question and answer booklet.` : ""],
        ["grid", "Where to record the answers", c => c.mcq && c.grid ? `Record your answers on the answer grid on ${c.grid} of your question and answer booklet.` : ""],
        ["sheets", "The data and relationships sheets", c => c.sheets("of this booklet")],
        ["leave", "Handing in", () => "Before leaving the examination room you must give your question and answer booklet to the Invigilator; if you do not, you may lose all the marks for this paper."],
      ],
      answers: [
        ["fill", "Fill in these boxes", () => `<b>Fill in these boxes and read what is printed below.</b>`],
        ["fields", "The boxes to fill in", null],               // (the details: drawn by cover.js)
        ["total", "Total marks", c => `<b>Total marks — ${c.mcq + c.written}</b>`],
        ["s1", "Section 1", c => c.mcq ? `<b>SECTION 1 — ${c.mcq} marks</b><br>Attempt ALL questions.${c.grid ? `<br>Instructions for completion of Section 1 are given on ${c.how}.` : ""}` : ""],
        ["s2", "Section 2", c => c.written ? `<b>SECTION ${c.mcq ? 2 : 1} — ${c.written} marks</b><br>Attempt ALL questions.` : ""],
        ["sheets", "The data and relationships sheets", c => c.sheets(c.two ? "of the question paper" : "")],
        ["write", "Where to write", c => c.space ? `Write your answers clearly in the spaces provided in this booklet.${c.extra ? " Additional space for answers and rough work is provided at the end of this booklet. If you use this space you must clearly identify the question number you are attempting." : ""} Any rough work must be written in this booklet. Score through your rough work when you have written your final copy.` : "Write your answers clearly on separate paper, giving the question and part number beside each answer."],
        ["ink", "Blue or black ink", () => "Use <b>blue</b> or <b>black</b> ink."],
        ["leave", "Handing in", () => "Before leaving the examination room you must give this booklet to the Invigilator; if you do not, you may lose all the marks for this paper."],
      ],
    },
    // Section 1's instructions (the answer booklet's second page), with the sample question of the SQA's booklet
    mcqHow: c => `<h3>SECTION 1 — ${c.mcq} marks</h3>
      <p>${c.two ? "The questions for Section 1 are contained in the question paper." : `The questions for Section 1 are on ${c.s1} onwards.`}</p>
      <p>Read these and record your answers on the answer grid on ${c.grid}${c.gridFaces ? " opposite" : ""}.</p>
      <p>Use <b>blue</b> or <b>black</b> ink. Do NOT use gel pens or pencil.</p>
      <ol><li>The answer to each question is <b>either</b> A, B, C, D or E. Decide what your answer is, then fill in the appropriate bubble (see sample question below).</li>
        <li>There is <b>only one correct</b> answer to each question.</li>
        <li>Any rough work must be written in the additional space for answers and rough work at the end of this booklet.</li></ol>
      <p><b>Sample question</b></p><p>The energy unit measured by the electricity meter in your home is the</p>
      <table class="bd-mopts"><tr><td>A</td><td>ampere</td></tr><tr><td>B</td><td>kilowatt-hour</td></tr><tr><td>C</td><td>watt</td></tr><tr><td>D</td><td>coulomb</td></tr><tr><td>E</td><td>volt.</td></tr></table>
      <p>The correct answer is <b>B</b> — kilowatt-hour. The answer <b>B</b> bubble has been clearly filled in (see below).</p>
      ${bdBand("B")}
      <p><b>Changing an answer</b></p>
      <p>If you decide to change your answer, cancel your first answer by putting a cross through it (see below) and fill in the answer you want. The answer below has been changed to <b>D</b>.</p>
      ${bdBand("D", "B")}
      <p>If you then decide to change back to an answer you have already scored out, put a tick (✓) to the <b>right</b> of the answer you want, as shown below:</p>
      <div class="bd-bands">${bdBand("", "BD", "B")}<span>or</span>${bdBand("", "B", "B")}</div>`,
  },
};
const bdFormat = () => PAPER_FORMATS["higher-physics"];   // (the course's; only Higher Physics has questions in the lab)
// A row of bubbles A–E on a grey band, some filled, crossed or ticked, as in Section 1's instructions
const bdBand = (filled = "", crossed = "", ticked = "") => `<div class="bd-band"><div class="bd-bandl">${"ABCDE".split("").map(l => `<span>${l}</span>`).join("")}</div><div class="bd-bandb">${"ABCDE".split("").map(l =>
  `<span><i class="bd-o${filled.includes(l) ? " on" : ""}${crossed.includes(l) ? " x" : ""}"></i>${ticked.includes(l) ? "<b>✓</b>" : ""}</span>`).join("")}</div></div>`;
