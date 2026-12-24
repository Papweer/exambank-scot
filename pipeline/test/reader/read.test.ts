import { test } from "node:test";
import assert from "node:assert/strict";
import { loadCourse } from "../../core/course.ts";
import { ixDoc, wordsIn } from "../../index/doc.ts";
import type { Region } from "../../index/questions.ts";
import { docMeasures } from "../../measures/document.ts";
import { buildNames } from "../../pdf/names.ts";
import { loadDoc } from "../../pdf/page.ts";
import { layoutOf, type Layout } from "../../reader/layout.ts";
import { readPaper, worth } from "../../reader/paper.ts";
import { readByLayout } from "../../reader/read.ts";
import { readScheme } from "../../reader/scheme.ts";

function opened(id: string) {
  const course = loadCourse(id), names = buildNames(course), doc = (source: string) => { const d = loadDoc(course, source, names); return ixDoc(d, docMeasures(d, names)); };
  const text = (source: string, rs: readonly Region[] = []) => rs.flatMap((r) => wordsIn(doc(source).page(r.page), r.rect).map((w) => w.text)).join(" ");
  const read = (paper: string) => { const got = readByLayout(course, paper, names)!; return { ...got, q: (part: number, q: number) => got.file.questions.find((x) => x.part === part && x.q === q)! }; };
  return { course, names, doc, text, read };
}
const labels = (q: { parts?: { label: string; marks: number | null }[] }) => (q.parts ?? []).map((p) => `${p.label} ${p.marks ?? "-"}`).join(", ");

test("a passage and its questions: the lines leading into a question are its own, the passage is every question's (Higher French 2024)", () => {
  const { read, text } = opened("higher-french"), { file, problems, q } = read("modern_2024");
  assert.deepEqual(problems, []);
  assert.equal(labels(q(1, 1)), "a 1, b 1, c 3");
  assert.match(text("modern_2024_paper", q(1, 1).stem), /Re-read lines 1– ?8/);
  assert.doesNotMatch(text("modern_2024_paper", q(1, 1).parts!.at(-1)!.regions), /Re-read/);
  assert.ok(file.questions.filter((x) => x.part === 1).every((x) => x.sources?.[0]?.n === "case"));
  assert.deepEqual(file.questions.filter((x) => x.part === 2).map((x) => [x.marks, x.answer_area?.length, x.unnumbered]), [[20, 4, true], [20, 4, true]]);
  assert.deepEqual([q(1, 1).lines?.map((l) => [l.from, l.to]), q(1, 6).lines], [[[1, 8]], undefined]);
  for (const n of [1, 2, 4]) assert.match(text("modern_2024_ms", [q(1, n).scheme!.head!]), /Do not accept:/, `question ${n}`);
});

test("multiple choice, alternatives and a diagram's letters (Higher Biology 2020, 2024)", () => {
  const { read, text } = opened("higher-biology"), a = read("modern_2024"), b = read("modern_2020");
  assert.deepEqual([a.problems, b.problems], [[], []]);
  assert.deepEqual([a.file.key.length, a.file.key.slice(0, 2)], [25, [["1", "D"], ["2", "B"]]]);
  assert.equal(labels(a.q(2, 9)), "A 4, B 4");
  assert.equal(a.q(2, 9).marks, 4);
  assert.match(text("modern_2024_paper", a.q(2, 2).parts!.find((p) => p.label === "b")!.regions), /^The diagrams show/);
  assert.equal(labels(b.q(2, 1)), "a 1, b -, b.i 1, b.ii 1, b.iii 1, c -, c.i 2, c.ii 1, d 1");
  assert.deepEqual(Object.entries(b.q(2, 1).scheme!.labs).map(([k, l]) => `${k} ${l.text}`), ["a (a)", "b (b)", "b.i (i)", "b.ii (ii)", "b.iii (iii)", "c (c)", "c.i (i)", "c.ii (ii)", "d (d)"]);
});

test("a scheme row with no rule over it is a problem until index_overrides.json places it (Higher Biology 2023 Q15)", () => {
  const { course, doc, read, text } = opened("higher-biology"), layout = layoutOf(course, "current")!, { papers } = readPaper(doc("modern_2023_paper"), layout);
  const problems = (tops: { part: string; page: number; y: number }[] = []) => readScheme(doc("modern_2023_ms"), layout, papers, (key) => ({ tops: key === "2_15" ? tops : [], labels: [], marks: [] })).problems.join("\n");
  assert.match(problems(), /question 15 of paper 2: no row for A\.ii\n.*no row for B\.ii\n.*A\.i is worth 9, the paper prints 3/);
  assert.match(problems([{ part: "A.ii", page: 18, y: 322.9 }]), /no row for A\.ii on page 19, where index_overrides\.json puts it/);
  const got = read("modern_2023"), rows = got.q(2, 15).scheme!.rows!;
  assert.deepEqual(got.problems, []);
  assert.match(text("modern_2023_ms", rows["A.i"]), /\(maximum 3\)$/);
  assert.match(text("modern_2023_ms", rows["A.ii"]), /^a\. cross breeding is breeding/);
  assert.match(text("modern_2023_ms", rows["B.ii"]), /^(\(ii\) )?a\. have a social/);
});

test("a row whose own rule is missing doesn't take the rule of the row above (Higher Biology 2024 Q1(b))", () => {
  const { course, doc } = opened("higher-biology"), layout = layoutOf(course, "current")!, { papers } = readPaper(doc("modern_2024_paper"), layout), ms = doc("modern_2024_ms");
  const page = ms.page(3), without = page.rules.filter((r) => Math.abs(r.y1 - 159.5) > 1);
  assert.equal(without.length, page.rules.length - 1);
  page.rules = without;
  const { problems, written } = readScheme(ms, layout, papers);
  assert.match(problems.join("\n"), /^scheme, question 1 of paper 2: no row for b\.i$/);
  assert.ok(written[0]!.rows.every((r) => r.regions.length));
});

test("sections, their parts and the sources over a question or one of its alternatives (N5 History 2022)", () => {
  const { read, text } = opened("n5-history"), { file, problems, q } = read("modern_2022");
  assert.deepEqual(problems, []);
  assert.deepEqual([q(1, 1).section, q(1, 1).context], [1, { section: "SCOTTISH CONTEXTS", part: "The Wars of Independence, 1286–1328" }]);
  assert.deepEqual(file.choices!.map((c) => [c.k, c.of.length]), [[1, 5], [1, 5], [1, 10]]);
  assert.deepEqual([q(1, 2).sources!.map((s) => [s.n, s.part]), q(1, 50).sources!.map((s) => [s.n, s.part])], [[["A", undefined], ["B", undefined]], [["C", "a"], ["D", "b"]]]);
  assert.equal(q(1, 50).alternatives, true);
  assert.doesNotMatch(text("modern_2022_paper", q(1, 2).regions), /^Source/);
  const [x0, y0, x1] = read("modern_2023").q(1, 6).scheme!.head!.rect;
  assert.ok(41 < x0 && x0 <= 42.36 && x1 >= 554.52 && x1 < 556, `2023 Q6's header runs ${x0}–${x1}: it's the table's width, and its right border stands past its top rule`);
  assert.equal(y0, 92.16);
});

test("a paper its definition doesn't describe stops with what differs (Higher Biology 2024)", () => {
  const { course, names, doc } = opened("higher-biology"), ix = doc("modern_2024_paper"), own = layoutOf(course, "current")!;
  const problems = (change: (l: Layout) => void) => { const l = structuredClone(own); change(l); return readPaper(ix, l).problems.join("\n"); };
  assert.equal(problems(() => {}), "");
  assert.match(problems((l) => { l.papers[0]!.mcq = 20; }), /25 multiple-choice questions, the definition has 20/);
  assert.match(problems((l) => { l.papers[1]!.end = "Page 24"; }), /a page after "Page 24" isn't read/);
  assert.match(problems((l) => { l.papers.pop(); }), /2 covers .* the definition 1 papers/);
  assert.match(problems((l) => { l.papers[1]!.question = "Question 1"; }), /^paper 2, page \d+: no line starts with a number like "Question 1"$/);
  assert.match(problems((l) => { l.papers[1]!.marks = "MARK"; }), /question 1 is worth 0\n[^]*are worth 0, the cover prints 95/);
  assert.match(problems((l) => { delete l.papers[1]!.either; }), /paper 2, .*the questions are worth 107, the cover prints 95/);
  const sectioned = structuredClone(own);
  sectioned.papers[1]!.sections = "SECTION 1";
  assert.match(readByLayout(course, "modern_2024", names, sectioned)!.problems.join("\n"), /^paper, page \d+: ".+" in no region$/m);
  assert.equal(worth({ ...readPaper(ix, own).papers[1]!.questions[8]!, parts: [] }), 0);
});

test("a choice of questions is checked against the definition and the cover (Higher French 2024)", () => {
  const { course, doc } = opened("higher-french"), ix = doc("modern_2024_paper"), own = layoutOf(course, "current")!;
  const problems = (change: (l: Layout) => void) => { const l = structuredClone(own); change(l); return readPaper(ix, l).problems.join("\n"); };
  assert.equal(problems(() => {}), "");
  assert.match(problems((l) => { l.papers[1]!.cover = "Marks in all"; }), /1 covers .* the definition 2 papers/);
  const second = Array.from({ length: ix.pages }, (_, p) => ix.page(p).words).flatMap((ws) => ws.filter((w, i) => ws[i - 1]?.text === "SCENARIO" && /^2:?$/.test(w.text)));
  assert.ok(second.length);
  for (const w of second) w.text = "Z";
  assert.match(problems(() => {}), /paper 2, .*1 questions, the definition has 2/);
});

test("a scheme's last page has no header row: its question's rows run on to it (Higher French 2023)", () => {
  const { read, text } = opened("higher-french"), { problems, q } = read("modern_2023");
  assert.deepEqual(problems, []);
  assert.match(text("modern_2023_ms", q(1, 7).scheme!.regions.filter((r) => r.page === 9)), /Text Unit 5 convaincus que rien de grave/);
});

test("a row carried on to the next page starts under its \"Continued\" line (N5 Applications of Mathematics 2025 Q7)", () => {
  const { read, doc } = opened("n5-applications-of-mathematics"), on = read("modern_2025").q(2, 7).scheme!.rows!.b!.find((r) => r.page === 33)!;
  assert.match(wordsIn(doc("modern_2025_ms").page(33), on.rect, { all: true }).map((w) => w.text).join(" "), /^Commonly Observed Responses:/);
});

test("the first row starts where the header ends, so no border's corner falls between them (Higher Human Biology 2019 Q9)", () => {
  const { head, rows } = opened("higher-human-biology").read("modern_2019").q(2, 9).scheme!;
  assert.equal(rows!.a![0]!.rect[1], head!.rect[3]);
});

test("a letter that starts the answer's text names its row and isn't its label (Higher Environmental Science 2019 Q1, AH Chemistry 2022 Q11)", () => {
  const a = opened("higher-environmental-science").read("modern_2019").q(1, 1).scheme!, b = opened("ah-chemistry").read("modern_2022").q(2, 11).scheme!;
  assert.deepEqual([Object.keys(a.rows!), Object.keys(a.labs)], [["a", "b", "c.i.A", "c.i.B", "c.ii"], ["a", "b", "c", "c.i", "c.ii"]]);
  assert.equal(b.labs["b.i.A"]!.text, "(A)");
});

test("a third level of parts, one of them placed by index_overrides.json (N5 Environmental Science 2019 Q10)", () => {
  const { problems, q } = opened("n5-environmental-science").read("modern_2019");
  assert.deepEqual(problems, []);
  assert.match(labels(q(1, 10)), /^a -, a\.i 2, a\.ii 2, b -, b\.i -, b\.i\.A 1, b\.i\.B 2, b\.ii 1,/);
  assert.deepEqual(Object.keys(q(1, 10).scheme!.rows!).slice(2, 5), ["b.i.A", "b.i.B", "b.ii"]);
});

test("a question left out, its answer pages, shared directions and the credits (N5 Environmental Science 2021)", () => {
  const { read, text } = opened("n5-environmental-science"), { file, problems, q } = read("modern_2021");
  assert.deepEqual(problems, []);
  assert.deepEqual(file.questions.map((x) => x.q), [1, 2, 3, 4, 5, 6, 7, 8, 10, 11]);
  assert.deepEqual(file.questions.filter((x) => x.answer_pages).map((x) => [x.q, x.section]), [[10, 3], [11, 3]]);
  assert.match(text("modern_2021_paper", q(1, 11).regions), /^You may use diagrams where appropriate\. 11\. A/);
  assert.doesNotMatch(text("modern_2021_paper", q(1, 8).regions), /You may use diagrams/);
  assert.deepEqual(file.credits!["modern_2021_p1_q5"]![0], { text: "Mark Medcalf/shutterstock.com", parts: ["d"], what: "(Pine Marten)" });
});

test("an introduction is every question's of its paper, and so is the paper's booklet (Higher Environmental Science 2022)", () => {
  const { read, text } = opened("higher-environmental-science"), { file, problems, q } = read("modern_2022");
  assert.deepEqual(problems, []);
  assert.ok(file.questions.every((x) => (x.sources?.[0]?.n === "case") === (x.part === 1)));
  assert.match(text("modern_2022_paper", q(1, 1).sources![0]!.regions), /^Brownfield sites are being prioritised/);
  assert.deepEqual(file.supplements.map((s) => s.for.map((f) => `${f.part}_${f.q}`)), [file.questions.filter((x) => x.part === 1).map((x) => `1_${x.q}`)]);
});

test("a booklet of numbered sheets, each with its own words and credits (Higher Applications of Mathematics 2025)", () => {
  const { course, names, read } = opened("higher-applications-of-mathematics"), { file, problems } = read("modern_2025");
  assert.deepEqual(problems, []);
  assert.deepEqual(file.supplements.map((s) => s.n), file.supplements.map((_, i) => String(i + 1)));
  assert.match(file.supplements.find((s) => s.credits?.length)!.title, /Lifetime ISA/);
  assert.deepEqual(file.questions.filter((x) => x.software).map((x) => x.q), [5, 8, 12]);
  const changed = (change: (l: Layout) => void) => { const l = structuredClone(layoutOf(course, "current")!); change(l); return readByLayout(course, "modern_2025", names, l)!.problems.join("\n"); };
  assert.match(changed((l) => { l.sheets!.title = "Source booklet"; }), /the booklet's cover doesn't print "Source booklet"/);
  assert.match(changed((l) => { delete l.sheets; }), /modern_2025_supp: the definition has no "sheets"/);
});

test("a paper without its end line ends at its last page with words (AH Physics 2026)", () => {
  const { problems, q } = opened("ah-physics").read("modern_2026");
  assert.deepEqual(problems, []);
  assert.deepEqual(q(1, 17).regions.map((r) => r.page), [39]);
});

test("marks printed at sub-parts the scheme answers in one row are their part's (Higher Mathematics 2023 Q4)", () => {
  const { problems, q } = opened("higher-mathematics").read("modern_2023");
  assert.deepEqual(problems, []);
  assert.equal(labels(q(1, 4)), "a 2, a.i -, a.ii -, b 3");
});
