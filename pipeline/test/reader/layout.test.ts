import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { loadCourse } from "../../core/course.ts";
import { readJson } from "../../core/json.ts";
import { ROOT } from "../../core/root.ts";
import { filled, layoutOf, like, nth } from "../../reader/layout.ts";

const shared = readJson<Parameters<typeof filled>[0]>(path.join(ROOT, "pipeline", "layouts", "current.json"));

test("a printed first label counts on to the rest of its kind", () => {
  assert.deepEqual([nth("1.", 12), nth("(a)", 3), nth("(i)", 4), nth("SCENARIO 1", 2), nth("Part A", 10), nth("Source A", 2)], ["12.", "(c)", "(iv)", "SCENARIO 2", "Part J", "Source B"]);
  assert.equal(like("(i)").exec("(viii)")?.[1], "viii");
  assert.ok(like("1.").test("14.") && !like("1.").test("14") && !like("(a)").test("(12)") && !like("SECTION 1").test("SECTION A"));
});

test("a definition holds only what differs: each paper over the shared layout, the series over the course's own entry", () => {
  const l = filled(shared, { papers: [{ mcq: 25 }, { question: "SCENARIO 1" }] }, { scheme: { subheader: "Do not accept:" } });
  assert.deepEqual(l.papers.map((p) => [p.question, p.mcq, p.end]), [["1.", 25, "[END OF QUESTION PAPER]"], ["SCENARIO 1", undefined, "[END OF QUESTION PAPER]"]]);
  assert.deepEqual([l.scheme.subheader, l.scheme.end], ["Do not accept:", "[END OF MARKING INSTRUCTIONS]"]);
});

test("a setting misspelt, of the wrong kind or missing stops the reader, named", () => {
  const refused = (own: Record<string, unknown>, what: RegExp) => assert.throws(() => filled(shared, own), what);
  refused({ papers: [{ mqc: 25 }] }, /paper 1: no setting "mqc"/);
  refused({ papers: [{}, { mcq: "25" }] }, /paper 2: "mcq" can't be "25"/);
  refused({ papers: [{ scheme: "some" }] }, /"scheme" can't be/);
  refused({ papers: [{ choose: 1 }] }, /"choose" needs "groups" or "questions"/);
  refused({ papers: [{ groups: "Part A" }] }, /"groups" needs "sections"/);
  refused({ papers: [{}], sheets: { said: "booklet" } }, /"title"/);
  refused({ papers: [{}], sheets: { title: "Booklet", from: 1 } }, /no setting "from"/);
  refused({}, /no "papers"/);
});

test("a series both ready and frozen stops the reader", () => {
  const course = Object.create(loadCourse("higher-biology"), { config: { value: structuredClone(loadCourse("higher-biology").config) } });
  assert.ok(layoutOf(course, "current")!.ready);
  course.config.series[0].frozen = true;
  assert.throws(() => layoutOf(course, "current"), /"ready", but course\.json has the series "frozen"/);
});

test("every course's layout.json reads", () => {
  for (const f of fs.globSync("courses/*/layout.json", { cwd: ROOT })) {
    const course = loadCourse(f.split(path.sep)[1]!);
    for (const s of course.config.series) layoutOf(course, s.id);
  }
});
