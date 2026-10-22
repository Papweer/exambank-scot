import { test } from "node:test";
import assert from "node:assert/strict";
import { compact, matchFixed, matchTitles, parseLabel, vocabulary } from "../../core/vocabulary.ts";

test("labels with their levels", () => {
  const v = vocabulary();
  assert.deepEqual(parseLabel(v, "(b)"), { kind: "letter", level: 1, value: "b" });
  assert.deepEqual(parseLabel(v, "(iv)"), { kind: "roman", level: 2, value: "iv" });
  assert.deepEqual(parseLabel(v, "(B)"), { kind: "capital", level: 3, value: "B" });
  assert.deepEqual(parseLabel(v, "(II)"), { kind: "subroman", level: 4, value: "II" });
  assert.deepEqual(parseLabel(v, "3."), { kind: "number", level: 0, value: "3" });
  assert.equal(parseLabel(v, "(z)"), null);
});

test("fixed phrases match compact text as furniture.FIXED did", () => {
  const v = vocabulary();
  assert.equal(compact(" [BLANK  PAGE] "), "[blankpage]");
  assert.equal(matchFixed(v, "[BLANK PAGE]")?.where, "start");
  assert.equal(matchFixed(v, "SECTION 2 ― 25 marks")?.text, "SECTION # —");   // (a horizontal bar: any dash)
  assert.equal(matchFixed(v, "SECTION B")?.text, "SECTION @");
  assert.equal(matchFixed(v, "Total marks 8")?.text, "Total marks #");
  assert.equal(matchFixed(v, "Write your answers to questions 21 to 31 in the answer book.")?.until, ".");
  assert.equal(matchFixed(v, "The end of section 2"), null);
});

test("titles: whole, or a title's lines", () => {
  const v = vocabulary();
  assert.ok(matchTitles(v, ["Expected", "response", "Max", "mark"]));
  assert.ok(matchTitles(v, ["Max"]) && matchTitles(v, ["mark"]));            // ("Max" over "mark")
  assert.ok(!matchTitles(v, ["Expected", "answer", "here"]));
});
