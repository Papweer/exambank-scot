import { test } from "node:test";
import assert from "node:assert/strict";
import { compact, matchFixed, matchTitles, vocabulary } from "../../core/vocabulary.ts";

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

test("titles: whole, or a title's lines", () => {
  const v = vocabulary();
  assert.ok(matchTitles(v, ["Expected", "response", "Max", "mark"]));
  assert.ok(matchTitles(v, ["Max"]) && matchTitles(v, ["mark"]));            // ("Max" over "mark")
  assert.ok(!matchTitles(v, ["Expected", "answer", "here"]));
});
