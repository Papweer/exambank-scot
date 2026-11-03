import { test } from "node:test";
import assert from "node:assert/strict";
import { choiceNamed, compact, matchFixed, matchFixedWhole, matchTitles, setUpNumbers, vocabulary } from "../../core/vocabulary.ts";
import { continues } from "../../measures/furn.ts";

test("fixed phrases match compact text as furniture.FIXED did", () => {
  const v = vocabulary();
  assert.equal(compact(" [BLANK  PAGE] "), "[blankpage]");
  const fixed = (t: string) => matchFixed(v, compact(t));
  assert.equal(fixed("[BLANK PAGE]")?.where, "start");
  assert.equal(fixed("SECTION 2 ― 25 marks")?.text, "SECTION # —");   // (a horizontal bar: any dash)
  assert.equal(fixed("SECTION B")?.text, "SECTION @");
  assert.equal(fixed("Total marks 8")?.text, "Total marks #");
  assert.equal(fixed("Write your answers to questions 21 to 31 in the answer book.")?.until, ".");
  assert.equal(fixed("The end of section 2"), null);
});

test("a choice direction gives its kind and the numbers its #s matched; any other phrase none (G14)", () => {
  const v = vocabulary(), named = (t: string) => choiceNamed(v, compact(t));
  assert.deepEqual(named("[Now attempt either question 29(a) OR 29(b)]"), { kind: "lettered", numbers: [29, 29] });
  assert.deepEqual(named("Attempt EITHER question 3(a) OR 3(b)"), { kind: "lettered", numbers: [3, 3] });
  assert.deepEqual(named("Questions 9 and 10 each contain a choice."), { kind: "named", numbers: [9, 10] });
  assert.equal(named("Questions 9 and 10 contain a choice."), null);   // (furniture, no choice read: as before)
  assert.equal(named("[Now go on to Section 2]"), null);
});

test("titles: whole, or a title's lines", () => {
  const v = vocabulary();
  assert.ok(matchTitles(v, ["Expected", "response", "Max", "mark"]));
  assert.ok(matchTitles(v, ["Max"]) && matchTitles(v, ["mark"]));            // ("Max" over "mark")
  assert.ok(!matchTitles(v, ["Expected", "answer", "here"]));
});

test("a phrase over two rows matches their text whole; a line setting up questions reads its numbers (audit group F)", () => {
  const v = vocabulary();
  assert.ok(matchFixedWhole(v, compact("DO NOT ANSWER THIS QUESTION IF YOU HAVE") + compact("ALREADY ANSWERED QUESTION 5")));
  assert.equal(matchFixedWhole(v, compact("Turn over") + compact("Time (hours)")), null);
  assert.deepEqual(setUpNumbers(v, "Questions 8, 9 and 10 you should give".split(" ")), [8, 9, 10]);
  assert.deepEqual(setUpNumbers(v, ["Questions", "24", "to", "26", "refer"]), [24, 25, 26]);
  assert.equal(setUpNumbers(v, ["Questions", "8", "and", "9", "are"]), null);   // (no set-up verb)
  assert.equal(setUpNumbers(v, ["Question", "8", "you"]), null);
});

test("a line continues the line above at its column, a line under it, the sentence not ended (audit group F)", () => {
  const above = { box: [56, 100, 400, 111] as [number, number, number, number], t: "for interpreting points from an" };
  assert.ok(continues([56, 113, 120, 124], above, 11));
  assert.ok(!continues([56, 113, 120, 124], { ...above, t: "from an individual source." }, 11));   // (ended)
  assert.ok(!continues([90, 113, 160, 124], above, 11));       // (another column)
  assert.ok(!continues([56, 140, 120, 151], above, 11));       // (a line further down)
});
