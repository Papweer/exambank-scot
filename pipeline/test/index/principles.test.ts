import { test } from "node:test";
import assert from "node:assert/strict";
import { readGrid, typesUsed } from "../../index/principles.ts";

const q = (k: string, text: string, parts: string[] = []) => ({ k, text, parts });

test("a question's types: the command its parts or its text open with, a heading's alternatives each a name", () => {
  const types = [{ n: "A", title: "Describe" }, { n: "B", title: "To what extent or How important or How successful" }, { n: "C", title: "How fully does a given source explain" }];
  const got = typesUsed([
    q("1", "55. How important were the policies of the British Parliament as a reason for growing tension?"),
    q("2", "12. How fully does Source B explain the reasons why the Treaty failed?"),
    q("3", "37. (a) How successful were the reforms of the Liberal Government?"),
    q("4", "4. Describe the changes in farming. 5"),
    q("5", "Explain why the reforms of 1906 to what extent mattered."),          // (a lower-case name inside a sentence: none)
  ], types);
  assert.deepEqual(Object.fromEntries(got), { 1: ["B"], 2: ["C"], 3: ["B"], 4: ["A"] });
});

test("Geography: a command after its question's heading or a mark read before its line; a stem's over its parts", () => {
  const types = [{ n: "A", title: "Explain" }, { n: "B", title: "Discuss" }, { n: "C", title: "Evaluate" }];
  const got = typesUsed([
    q("1", "Question 2 Explain, with the aid of annotated diagrams, the formation of a stack."),
    q("2", "Question 1 Diagram Q1 Corrie with tarn Look at Diagram Q1. 8 Explain the formation of a corrie."),
    q("3", "Question 12 Study the map. Referring to evidence from the sources, discuss: (a) the advantages; and (b) any impacts.",
      ["(a) the advantages and disadvantages of the proposed route", "(b) any possible impacts on the surrounding area"]),
    q("4", "Question 5 (a) Explain the pattern. (b) Evaluate the strategies.", ["(a) Explain the pattern.", "(b) Evaluate the strategies."]),
  ], types);
  assert.deepEqual(Object.fromEntries(got), { 1: ["A"], 2: ["A"], 3: ["B"], 4: ["A", "C"] });
});

test("a type no question opens with goes to the questions of none whose text holds its title's stem", () => {
  const types = [{ n: "A", title: "How fully" }, { n: "B", title: "Interpretation of two-sources questions" }];
  const got = typesUsed([
    q("6", "6. How much do Sources A and B reveal about differing interpretations of the role of warfare?"),
    q("7", "7. How fully does Source C explain the reasons for the rising?"),
  ], types);
  assert.deepEqual(Object.fromEntries(got), { 6: ["B"], 7: ["A"] });
});

test("a type named by its kind takes the command printed under its heading, a slash's words each (old Higher History's \"Contextualisation items\")", () => {
  const types = [{ n: "A", title: "Source Evaluation or How useful is Source A as evidence of…" }, { n: "C", title: "Contextualisation or How fully/far does Source D explain/illustrate/show…" }];
  const got = typesUsed([
    q("1", "1. How useful is Source A as evidence of the treatment of Scotland by Edward I?"),
    q("3", "3. How far does Source D illustrate the role of Robert Bruce?"),
    q("4", "4. How fully does Source D explain the Scottish victory?"),
  ], types);
  assert.deepEqual(Object.fromEntries(got), { 1: ["A"], 3: ["C"], 4: ["C"] });
});

test("an essay's grid: the page opening with its words and those after it turned the same way, to the questions", () => {
  const page = (text: string, across = false) => ({ w: across ? 842 : 595, h: across ? 595 : 842, top: 40, bottom: 560, rules: [],
    words: text.split(" ").map((t, i) => ({ text: t, box: [40 + i * 30, 50, 60 + i * 30, 60] })) });
  const doc = (...pages: object[]) => ({ pages: pages.length, page: (p: number) => pages[p] }) as never;
  const on = (d: never, opens: string[], stops: number[] = []) => readGrid(d, opens, new Set(stops)).map((r) => r.page);
  const ah = doc(page("The 25 mark question"), page("25 mark question — mark ranges", true), page("Mark range", true), page("Further general advice"), page("25 mark question", true));
  assert.deepEqual(on(ah, ["25 mark question"]), [1, 2]);
  const cs = doc(page("Question type", true), page("Part B — Essay questions", true), page("Argument", true), page("Marking instructions for each question", true));
  assert.deepEqual(on(cs, ["Part B"]), [1, 2]);
  assert.deepEqual(on(doc(page("KNOWLEDGE Up to 6 marks"), page("1 The candidate")), ["KNOWLEDGE"], [1]), [0]);
  assert.deepEqual(on(cs, ["KNOWLEDGE"]), []);
});
