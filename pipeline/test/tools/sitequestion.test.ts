import { test } from "node:test";
import assert from "node:assert/strict";
import { commandWords, givenRuns, indexEntry, labelsOf, pieceWords, searchWords, siteQuestion, texWords, type Entry } from "../../tools/sitequestion.ts";

const text = (...paras: string[]) => ({ t: "text", paras: paras.map((s) => ({ runs: [{ s }] })) });
const piece = (...objects: object[]) => ({ objects });
const plainText = (q: object) => pieceWords(q).map(([, w]) => w).join(" ");

test("command words: at a sentence's start or after a lead-in, in the family's order; the families' exclusions hold", () => {
  const { ask, order } = commandWords("sciences");
  assert.deepEqual(order.slice(0, 3), ["calculate", "state", "explain"]);
  assert.deepEqual(ask(piece(text("Using the graph, determine the speed. State and explain your answer."))), ["calculate", "state", "explain"]);
  assert.deepEqual(ask(piece(text("Use the graph to calculate the speed."))), ["calculate"]);   // ("Use … to")
  assert.deepEqual(ask(piece(text("Write your answers in the spaces provided."))), []);         // (old Higher Physics)
  assert.deepEqual(ask(piece(text("A sentence that states nothing."))), []);
  assert.deepEqual(ask(piece({ t: "group", role: "figure", children: [text("Calculate:"), text("speed")] })), ["calculate"]);   // (a figure's whole sentence)
  assert.deepEqual(ask(piece({ t: "group", role: "option", children: [text("Calculate the speed.")] })), []);
  assert.deepEqual(commandWords("mathematics").ask(piece(text("Use the Euclidean algorithm to find x."))), ["find", "use"]);   // (after "to")
});

test("a question's labels come from its parts': the content unit and the kind with most marks, challenging only when one part", () => {
  const p = (label: string, marks: number, topic: string, kind: string, extra = {}) => ({ label, marks, topic, kind, skills: [], relationships: [], ...extra });
  const e = { parts: [p("a", 1, "DYN.motion", "recall", { relationships: ["v=u+at"] }), p("b", 4, "SKILLS.graphs", "analysis"), p("c", 2, "ELEC.circuits", "recall", { skills: ["SKILLS.graphs"] })] } as unknown as Entry;
  assert.deepEqual(labelsOf(e), { unit: "ELEC", kind: "analysis", topics: ["DYN.motion", "SKILLS.graphs", "ELEC.circuits"], relationships: ["v=u+at"] });
  const one = { parts: [p("q", 2, "DYN.motion", "recall", { challenging: false })] } as unknown as Entry;
  assert.equal(labelsOf(one).challenging, false);
  assert.equal("challenging" in labelsOf(e), false);
  assert.equal(labelsOf({ parts: [p("q", 2, "DYN.motion", "recall", { material: "context" })] } as unknown as Entry).material, "context");
  assert.deepEqual(labelsOf({ parts: [{ label: "q", marks: 2 }] } as unknown as Entry), {});
});

test("a given's powers become superscript runs", () => {
  assert.deepEqual(givenRuns("3.0 × 10⁻⁴ m s^2"), [{ s: "3.0 × 10" }, { s: "−4", sup: 1 }, { s: " m s" }, { s: "2", sup: 1 }]);
  assert.deepEqual(givenRuns("The solution is $y=2e^{5x}$ m^2."), [{ s: "The solution is " }, { tex: "y=2e^{5x}" }, { s: " m" }, { s: "2", sup: 1 }, { s: "." }]);   // (a formula whole, AH Mathematics 2023 Q7)
  assert.deepEqual(givenRuns("R_{A} and C_1"), [{ s: "R" }, { s: "A", sub: 1 }, { s: " and C" }, { s: "1", sub: 1 }]);
  assert.deepEqual(givenRuns("log_3(x)"), [{ s: "log" }, { s: "3", sub: 1 }, { s: "(x)" }]);
  assert.deepEqual(givenRuns("f^{-1}(x)"), [{ s: "f" }, { s: "−1", sup: 1 }, { s: "(x)" }]);
  assert.deepEqual(givenRuns("5 m^{3}"), [{ s: "5 m" }, { s: "3", sup: 1 }]);
  assert.deepEqual(givenRuns("v_{n+1} = 2"), [{ s: "v" }, { s: "n+1", sub: 1 }, { s: " = 2" }]);
  assert.deepEqual(givenRuns("calls mysqli_query", false), [{ s: "calls mysqli_query" }]);
  assert.deepEqual(givenRuns("The query stored in $query gives $result.", false), [{ s: "The query stored in $query gives $result." }]);   // (no formulas: PHP's $)
});

test("the site's question: parts' labels and command words (the nearest ancestor's), a booklet's spaces, the index entry", () => {
  const e = { id: "x_2024_p1_q1", type: "written", marks: 3, also_in: [], on_course: "yes", course_note: "",
    parts: [{ label: "a.i", marks: 1, topic: "T.x", kind: "recall", skills: [], relationships: [], given: "2⁻", depends_on: [] },
      { label: "a.ii", marks: 2, topic: "T.x", kind: "recall", skills: [], relationships: [], depends_on: ["a.i"] }] } as unknown as Entry;
  const dev = () => ({ type: "written", marks: 3, source: { label: "N5 2024 Q1" },
    parts: [{ label: "a", marks: null }, { label: "a.i", parent: "a", marks: 1, space: 30, space_style: { k: "lines" } }, { label: "a.ii", parent: "a", marks: 2, space: 40 }],
    pieces: { stem: piece(text("Describe a thing.")), "a.i": piece(text("Explain it.")), "a.ii": piece(text("The thing.")) } });
  const { ask, order } = commandWords("sciences"), labels = labelsOf(e);
  const q = siteQuestion(e, labels, dev(), ask, order, null);
  assert.deepEqual(q.parts.map((p: any) => [p.label, p.marks, p.space, p.meta.commands]), [["a", null, undefined, []], ["a.i", 1, 30, ["explain"]], ["a.ii", 2, 40, ["describe"]]]);
  assert.deepEqual(q.parts[1].given, [{ s: "2" }, { s: "−", sup: 1 }]);
  assert.deepEqual(q.parts[2].depends_on, ["a.i"]);
  assert.deepEqual(q.meta.commands, ["explain", "describe"]);
  const b = siteQuestion(e, labels, dev(), ask, order, { spaces: { x_2024_p1_q1: { "a.i": 100 } }, per_mark: 65.9 });
  assert.deepEqual(b.parts.map((p: any) => [p.space, p.space_style]), [[undefined, undefined], [100, undefined], [131.8, undefined]]);
  const x = indexEntry(e, q, "written");
  assert.deepEqual([x.section, x.unit, x.parts[0].given, x.parts[1].kind], ["written", "T", null, "recall"]);
});

test("a booklet's question that is one part takes its own space there", () => {
  const e = { id: "x_2024_p1_q2", type: "written", marks: 4, also_in: [], parts: [{ label: "q", marks: 4 }] } as unknown as Entry;
  const q = siteQuestion(e, {}, { type: "written", marks: 4, parts: [], space: 12, pieces: { stem: piece() } }, commandWords("mathematics").ask, [], { spaces: {}, per_mark: 170.4 });
  assert.equal(q.space, 681.6);
  const own = siteQuestion(e, {}, { type: "written", marks: 4, parts: [], space: 12, pieces: { stem: piece() } }, commandWords("mathematics").ask, [], { spaces: { x_2024_p1_q2: { q: 235.7 } }, per_mark: 170.4 });
  assert.equal(own.space, 235.7);
});

test("search words: the stem first, formulas' characters, a sign's second width as typed", () => {
  const q = { parts: [{ label: "a" }], pieces: { a: piece(text("Find 90°︀ here.")), stem: piece({ t: "text", paras: [{ runs: [{ s: "A " }, { tex: "\\frac{v}{2}" }] }] }) } };
  assert.equal(plainText(q), "A v/2 Find 90° here.");
});

test("search words: runs meet as printed, a space where a line ends or a tab stands", () => {
  const words = (...runs: object[]) => plainText({ parts: [], pieces: { stem: piece({ t: "text", paras: [{ runs }] }) } });
  assert.equal(words({ s: "I", i: 1 }, { s: "n your answers" }), "In your answers");
  assert.equal(words({ s: "in part (" }, { tex: "a" }, { s: ")?" }), "in part (a)?");
  assert.equal(words({ s: "one" }, { lb: 1 }, { s: "two" }, { br: 1 }, { s: "1." }, { tab: 1 }, { s: "three" }), "one two 1. three");
  assert.equal(words({ s: "CO" }, { s: "2", sub: 1 }), "CO2");
});

test("search words: a number raised on a number is a power, any other raised run as typed", () => {
  const words = (...runs: object[]) => plainText({ parts: [], pieces: { stem: piece({ t: "text", paras: [{ runs }] }) } });
  assert.equal(words({ s: "3 × 10" }, { s: "8", sup: 1 }, { s: " m" }), "3 × 10^8 m");
  assert.equal(words({ s: "10" }, { s: "−", sup: 1 }, { s: "1", sup: 1 }), "10^−1");
  assert.equal(words({ s: "per cm" }, { s: "3", sup: 1 }), "per cm3");
  assert.equal(words({ s: "Cu" }, { s: "2+", sup: 1 }), "Cu2+");
  assert.equal(words({ s: "SO" }, { s: "4", sub: 1 }, { s: "2−", sup: 1 }), "SO42−");
  assert.equal(words({ s: "the 1" }, { s: "st", sup: 1 }), "the 1st");
});

test("a formula in the search text as words and signs: fractions a/b, roots, powers, its characters; no environment or alignment mark (AH Mathematics)", () => {
  assert.equal(texWords("\\dfrac{dy}{dx}=3x^{2}"), "dy/dx=3x^2");
  assert.equal(texWords("\\mathop{\\tallint{2.01}\\kern0.08em}{}\\kern0.04em x\\left(\\rule[-0.55em]{0em}{1.6em}2\\cdot5\\right)"), "∫ x(2·5)", "what sets a formula is no word");
  assert.equal(texWords("\\Bigl(a\\Bigr)\\\\[0.34em]\\prescript{4}{2}{\\mathrm{He}}\\xrightarrow{\\mathrm{lo}}"), "(a); 42 He→lo");
  assert.equal(texWords("\\dfrac{3x+3}{\\left(x+4\\right)\\left(6-x\\right)}"), "(3x+3)/((x+4)(6-x))");
  assert.equal(texWords("A=\\begin{pmatrix}2 & 0\\\\ \\lambda & -1\\end{pmatrix}"), "A= 2 0; λ -1");
  assert.equal(texWords("\\sqrt{x^{2}+1}\\times\\pi r^{\\circ}\\sin\\theta"), "√(x^2+1)×π r° sin θ");
  assert.equal(texWords("v=\\sqrt{\\dfrac{Q_{1}Q_{2}}{4\\pi\\varepsilon_{0}rm}}"), "v=√(Q1Q2/4πε0rm)");
});

test("search words: a source several questions share is kept once, apart from theirs, as a sheet's are", () => {
  const words = (stem: string) => pieceWords({ parts: [], pieces: { stem: piece(text(stem)), "source:case": piece(text("The passage")) } }, new Map([["source:case", "段落"]]));
  const got = searchWords([{ id: "a", paper: "x", pieces: words("One") }, { id: "b", paper: "x", pieces: words("Two"), sheets: [{ n: "1", words: "The sheet" }] },
    { id: "c", paper: "y", pieces: words("Three") }]);
  assert.deepEqual(got.words, { a: "One", b: "Two", c: "Three The passage 段落" });
  assert.deepEqual(got.shared, { texts: [{ k: "source:case", s: "The passage 段落" }, { k: "supp:1", s: "The sheet" }], of: { a: [0], b: [0, 1] } });
});
