import { test } from "node:test";
import assert from "node:assert/strict";
import { loadCourse } from "../../core/course.ts";
import { QuestionContext, workerEnv } from "../../run/context.ts";
import { claimSide, type TextObj } from "../../structure/region.ts";

// real texts of N5 Design and Manufacture with known sections
const course = loadCourse("n5-design-and-manufacture"), env = workerEnv();
const texts = (id: string, side: "paper" | "ms", page: number) =>
  claimSide(new QuestionContext(course, id, env), side).objects.filter((o): o is TextObj => o.kind === "text" && o.page === page);
const plain = (o: TextObj) => o.section.paras.map((p) => p.runs.map((r) => (r.lb ? "⏎" : r.br ? "↵" : r.tab ? "⇥" : r.s)).join("")).join(" ¶ ");
const find = (os: TextObj[], start: string) => { const o = os.find((x) => plain(x).startsWith(start)); assert.ok(o, `no text starting ${start}`); return o!; };

test("sections: a bullet's text hangs at its text, its lines broken soft at its cell's inner edge", () => {
  const o = find(texts("modern_2014_p1_q1", "ms", 2), "•⇥One mark for each suitable");
  assert.equal(plain(o), "•⇥One mark for each suitable⏎consideration up to a⏎maximum of two marks");
  assert.equal(o.section.paras[0]!.hang, 21);
});

test("sections: a justified paragraph (j), its width its lines' edge", () => {
  const o = find(texts("modern_2014_p1_q1", "paper", 1), "State the name of a hardwood");
  assert.equal(o.section.paras[0]!.align, "j");
  assert.ok(plain(o).includes("⏎") && !plain(o).includes("↵"));
});

test("sections: a paragraph whose last line was fitted too (ja); one printed condensed has its tracking", () => {
  assert.equal(find(texts("modern_2018_p1_q2", "paper", 9), "The information gathered from questionnaires").section.paras[0]!.align, "ja");
  const runs = find(texts("modern_2017_p1_q1", "paper", 1), "The pegs and inserts used are").section.paras[0]!.runs;
  assert.equal(runs[0]!.track, -12);
});

test("sections: list items a line apart are paragraphs with no paragraph step (ps 0); an underline marks its words", () => {
  const list = find(texts("modern_2019_p1_q7", "paper", 18), "metals");
  assert.deepEqual([list.section.ps, list.section.paras.length], [0, 3]);
  const under = texts("modern_2023_p1_q8", "ms", 19).flatMap((o) => o.section.paras.flatMap((p) => p.runs)).find((r) => r.u);
  assert.equal(under?.s, "ABS");
});

const other = (c: string, id: string, side: "paper" | "ms") =>
  claimSide(new QuestionContext(loadCourse(c), id, env), side).objects.filter((o): o is TextObj => o.kind === "text");

test("sections: a working note printed as its text's last paragraph is a text of its own (Higher CS 2019 Q4)", () => {
  const os = other("higher-computing-science", "modern_2019_p1_q4", "paper");
  assert.equal(plain(find(os, "Space for working")), "Space for working");
  const text = os.find((x) => plain(x).includes("mantissa (including the sign bit)"));
  assert.ok(text && !plain(text).includes("Space for working"));
  assert.equal(text!.section.lf, 1.2);               // (its prose at the paper's other step, its code listings' 1.329 the paper's lf: whole)
});

test("sections: a note \"Space for calculation\" after its question's \"?\" is a text of its own too (N5 Environmental Science 2024 Q9)", () => {
  const os = other("n5-environmental-science", "modern_2024_p1_q9", "paper");
  assert.equal(plain(find(os, "Space for calculation")), "Space for calculation");
  const text = os.find((x) => plain(x).includes("Calculate the total cost of the order"));
  assert.ok(text && !plain(text).includes("Space for"));
});

test("sections: a last line longer than the line before it is no justified paragraph's (N5 Physics 2019 Q12's label)", () => {
  const o = claimSide(new QuestionContext(loadCourse("n5-physics"), "modern_2019_p2_q12", env), "paper").objects
    .filter((x): x is TextObj => x.kind === "text" && x.page === 44).find((x) => /^1\s*mm\s*thick/.test(plain(x)));   // (its spaces narrow ones)
  assert.ok(o && o.section.paras[0]!.align === undefined && o.section.w >= 61.97, JSON.stringify([o?.section.paras[0]?.align, o?.section.w]));
});

test("sections: level lines short of the edge, set beside a figure, are justified (Higher CS 2017 Q12)", () => {
  const o = find(other("higher-computing-science", "modern_2017_p1_q12", "paper"), "A program is used to calculate parking charges");
  assert.equal(o.section.paras[1]!.align, "j");      // (its first paragraph's one fitted line ends 2 pt short: no edge)
});

test("sections: paragraphs justified to two edges are two texts, each its width (N5 Biology 2015 Q13's beside a figure, then under it)", () => {
  const os = other("n5-biology", "modern_2015_p2_q13", "paper"), beside = find(os, "Researchers have discovered"), under = find(os, "20 members of the family");
  assert.equal(beside.section.paras.length, 2);
  assert.ok(beside.section.w < 250 && under.section.w > 360, `${beside.section.w} ${under.section.w}`);
});

test("sections: a turned line's width runs along it, from its start (N5 CS 2022 Q13's slanted labels)", () => {
  const os = other("n5-computing-science", "modern_2022_p1_q13", "paper"), o = os.find((x) => x.section.rot === -13.34 && plain(x).startsWith("location:"));
  assert.ok(o && Math.abs(o.section.w - 88.65) < 0.5, `w ${o?.section.w}`);
  assert.ok(os.every((x) => x.section.w > 0));
});

test("sections: a Word scheme's paragraphs are all kern 0, decided once for its document; an InDesign paper's are kerned", () => {
  const ms = texts("modern_2014_p1_q1", "ms", 2), paper = texts("modern_2014_p1_q1", "paper", 1);
  assert.ok(ms.length && ms.every((o) => o.section.paras.every((p) => p.kern === 0)));
  assert.ok(paper.length && paper.every((o) => o.section.paras.every((p) => p.kern === undefined)));
});


test("sections: the spaces inside a formula are its own, no text's after it (Higher Physics 2016 Q12's \"× 10⁻¹⁹ J\")", () => {
  const os = claimSide(new QuestionContext(loadCourse("higher-physics"), "modern_2016_p1_q12", env), "paper").objects
    .filter((x): x is TextObj => x.kind === "text" && x.page === 7);
  const o = os.find((x) => plain(x).startsWith("2·67"));
  assert.ok(o, os.map(plain).join(" | "));
  const runs = o!.section.paras[0]!.runs;
  assert.deepEqual(runs.map((r) => r.s ?? "{}"), ["2·67 ", "{}", "\u2006J"]);   // ("J" 0.17 em after it: a sixth space, not two spaces)
});

test("sections: lines in two of a table's cells are two texts, a code line under a note in the cell below (AH CS 2026 MS Q8)", () => {
  const os = other("ah-computing-science", "modern_2026_p1_q8", "ms");
  assert.equal(plain(find(os, "See correct code below.")), "See correct code below.");
  assert.ok(plain(find(os, "mysqli_connect(\"pawsomeServer\"")).includes("\"pa$$word!23\","));
});

test("sections: words underlined from their column's rule keep their underline, which is no row rule (Higher CS 2015 MS Q14)", () => {
  const run = other("higher-computing-science", "modern_2015_p1_q14", "ms").flatMap((o) => o.section.paras.flatMap((p) => p.runs)).find((r) => r.s === "Reference Language");
  assert.equal(run?.u, 1);
});

test("sections: a turned label holding scripts stays turned text, never a level formula (AH Physics revised 2014 Q4's L/L_sun)", () => {
  const o = other("ah-physics", "revised_ah_2014_p1_q4", "paper").find((x) => x.section.paras.some((p) => p.runs.some((r) => r.s === "sun")))!;
  assert.equal(o.section.rot, -90);
});

test("slots: an old scheme row's reprinted parent letter is that part's label, drawn in the house form (old AH Physics 2010 Q6 \"6 c iii\")", () => {
  const s = claimSide(new QuestionContext(loadCourse("ah-physics"), "old_ah_2010_p1_q6", env), "ms");
  const parents = s.slots.filter((sl) => sl.kind === "label" && sl.part === "c");
  assert.ok(parents.length >= 4, String(parents.length));                     // (c (i), c (ii), c (iii), c (iv))
  assert.ok(!s.objects.some((o) => o.kind === "text" && o.section.paras.map((p) => p.runs.map((r) => r.s ?? "").join("")).join("").trim() === "c"));
});

test("a graph's axis, its numbers each over its tick, is a label to each number at its printed place (AH Biology 2022 Q7's years: one line justified to its width drifted off its ticks, Higher Applications 2026 Q2's)", () => {
  const s = claimSide(new QuestionContext(loadCourse("ah-biology"), "modern_2022_p2_q7", workerEnv()), "paper");
  const years = s.objects.filter((o): o is TextObj => o.kind === "text" && /^19[89]\d$/.test(o.section.paras.map((p) => p.runs.map((r) => r.s ?? "").join("")).join("").trim()));
  assert.equal(years.length, 9, years.map((t) => t.section.paras[0]!.runs.map((r) => r.s).join("")).join(" "));
});

test("sections: a text set at another of its document's line steps is one text at that step (N5 RMPS 2018 scheme Q21)", () => {
  const t = other("n5-rmps", "modern_2018_p1_q21", "ms").find((x) => plain(x).includes("the father must"));   // (12.26 pt in a scheme stepping 12.78)
  assert.ok(t && plain(t).includes("be present"));
  assert.equal(t!.section.lf, 1.1101);
});

test("sections: a note in a drawn box breaks soft at the box's side, one text at the step it printed at (old Higher Mathematics 2008 MS Q21)", () => {
  const t = other("higher-mathematics", "old_higher_2008_p1_q21", "ms").find((x) => plain(x).startsWith("•9, candidates must show some"));   // (1.5 em,
  assert.ok(t && plain(t).endsWith("as \"underlining the zero\"."));                                                                                //  a step no
  assert.equal(t!.section.lf, 1.5);                                                                                                                  //  line's)
  assert.ok(t!.section.lines.every((l) => l.right !== null && l.right < 380), JSON.stringify(t!.section.lines.map((l) => l.right)));   // (the box's side, not the column's 425)
  assert.ok(!plain(t!).includes("↵"));
});

test("sections: a line in a table in a cell takes its own cell's edge, never the cell's round it (Higher Mathematics 2024 MS Q10's synthetic division)", () => {
  const os = other("higher-mathematics", "modern_2024_p1_q10", "ms").filter((x) => x.page === 18 && plain(x) === "−2" && x.box[0] > 445 && x.box[1] < 230);
  assert.ok(os.length && os.every((o) => o.section.w < 13), JSON.stringify(os.map((o) => o.section.w)));
});

test("formulas: none runs across a table cell's side (Higher Mathematics 2023 MS Q10's grid method, \"−10x²\" and \"+15x\" in two cells)", () => {
  const texes = other("higher-mathematics", "modern_2023_p1_q10", "ms").flatMap((o) => o.section.paras.flatMap((p) => p.runs.flatMap((r) => (r.tex ? [r.tex] : []))));
  assert.ok(texes.includes("-10x^{2}") && texes.includes("+15x") && !texes.some((x) => x.includes("10x^{2}+15x")), JSON.stringify(texes.filter((x) => x.includes("15x"))));
});

test("formulas: a line printed over its cell's rule runs on (N5 Chemistry 2022 MS Q3's \"× 100\", the × on the rule)", () => {
  const texes = other("n5-chemistry", "modern_2022_p2_q3", "ms").flatMap((o) => o.section.paras.flatMap((p) => p.runs.flatMap((r) => (r.tex ? [r.tex] : []))));
  assert.ok(texes.some((x) => x.includes("candidate") && x.endsWith("100")), JSON.stringify(texes.filter((x) => x.includes("candidate") || x === "100")));
});

test("formulas: what is maths is read on the printed line, its cells' rules cutting only formulas (AH Statistics 2017 MS Q2's heading \"x\" maths, AH Biology 2015 Q23's italic option letters text)", () => {
  const runs = other("ah-statistics", "modern_2017_p1_q2", "ms").flatMap((o) => o.section.paras.flatMap((p) => p.runs));
  assert.ok(runs.some((r) => r.tex === "x") && !runs.some((r) => r.s === "x"));
  const letters = other("ah-biology", "old_ah_2015_p1_q23", "paper").flatMap((o) => o.section.paras.flatMap((p) => p.runs)).filter((r) => ["A", "B", "C", "D"].includes(r.s ?? r.tex ?? ""));
  assert.ok(letters.length >= 4 && letters.every((r) => r.s !== undefined), JSON.stringify(letters));
});

test("figures: a column starts at the text at a number's tab, never a structure's atom printed level with it (old Higher Chemistry 2015 Q23's \"H\" and every \"C\" under it)", () => {
  const os = claimSide(new QuestionContext(loadCourse("higher-chemistry"), "old_higher_2015_p1_q23", env), "paper").objects;
  const labels = new Set(os.flatMap((o) => (o.kind === "figure" ? o.labels : [])));
  const atoms = os.filter((o): o is TextObj => o.kind === "text" && o.page === 5 && plain(o) === "C" && o.box[1] < 530);
  assert.ok(atoms.length >= 10 && atoms.every((o) => labels.has(o.id)), JSON.stringify(atoms.filter((o) => !labels.has(o.id)).map((o) => o.box)));
});

test("sections: a label and a text on another baseline are no hanging paragraph, the text its own (Mechanics 2016 scheme Q14's 7 pt \"5\" printed apart from its 16 pt bullet, 5 pt over it)", () => {
  const mech = loadCourse("ah-mathematics-of-mechanics"), os = claimSide(new QuestionContext(mech, "modern_2016_p1_q14", env), "ms").objects.filter((o): o is TextObj => o.kind === "text");
  assert.ok(!os.some((o) => plain(o).startsWith("•⇥5")), "no bullet joined to its raised 5");
  assert.ok(os.some((o) => plain(o).trim() === "5"));
});
