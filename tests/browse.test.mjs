import { web, shows, gone, until, reload, visit, assert, PHONE } from "./site.mjs";

const BROWSE = "higher-physics/browse";
const WINDOW = '[role="dialog"]';
const ids = page => page.locator('a[data-act="b-open"]').evaluateAll(l => l.map(a => a.dataset.id));
// each result's words, as printed on its card or row, without the question's own
const results = page => page.locator('a[data-act="b-open"]').evaluateAll(l => l.map(a => {
  let card = a;
  while (!card.parentElement.querySelector(`a[data-act="b-open"]:not([data-id="${a.dataset.id}"])`)) card = card.parentElement;
  return card.innerText.replace(/\s+/g, " ");
}));
const marks = async page => (await results(page)).map(t => Number(/(\d+) marks?\b/.exec(t)[1]));

web("filters are kept over a reload, and stay cleared once cleared", { at: BROWSE }, async page => {
  await page.click('[data-act="f-unit-open"][data-v="ODU"]');
  const motion = page.locator('label:has([data-topic="ODU.motion"])').first();
  const count = Number(/\d+$/.exec((await motion.innerText()).trim())[0]);
  await motion.click();
  await shows(page, `${count} questions`);
  const listed = await ids(page);
  await reload(page);
  assert.deepEqual(await ids(page), listed, "the same after a reload");
  await page.locator('[data-act="f-clear"]:visible').first().click();
  await reload(page);
  await shows(page, "664 questions");
});

web("a link's filters list only what they say", { at: `${BROWSE}?topic=ODU.motion&type=mcq` }, async page => {
  const shown = await results(page);
  assert.equal(shown.length, 24, "a page of results");
  for (const r of shown) assert.match(r, /Multiple choice.*Motion/, "each is multiple choice, on motion");
  await page.click('[data-act="f-remove"][data-f="topic"]');
  await shows(page, "391 questions");
});

// Each of the five asks it in its last part alone, after three to five other topics
web("a topic chosen is named on every card, with only the parts on it", { at: "n5-computing-science/browse?topic=DDD.integrity" }, async page => {
  await shows(page, "5 questions");
  const cards = await page.locator("article").evaluateAll(l => l.map(c => {
    const tag = [...c.querySelectorAll("span")].find(s => s.textContent === "Referential integrity");
    const row = tag?.parentElement.getBoundingClientRect(), t = tag?.getBoundingClientRect();
    return { id: c.dataset.id, seen: !!tag && t.top >= row.top - 1 && t.bottom <= row.bottom + 1, codes: c.innerText.match(/\([a-z]\)(\([ivx]+\))? \d+/g) || [] };
  }));
  assert.equal(cards.length, 5);
  for (const c of cards) {
    assert.ok(c.seen, `${c.id} shows the topic`);
    assert.equal(c.codes.length, 1, `${c.id} lists only its part on it (${c.codes})`);
  }
});

web("topics of the same name are told apart once chosen", { at: "higher-history/browse?topic=GERMANY.nationalism,ITALY.nationalism" }, async page => {
  const chosen = await page.locator('#b-applied [data-act="f-remove"]').allInnerTexts();
  assert.equal(chosen.length, 2);
  assert.match(chosen.find(t => /Germany/.test(t)) || "", /nationalism/);
  assert.match(chosen.find(t => /Italy/.test(t)) || "", /nationalism/);
});

web("a long list of units is under its sections' names", { at: "n5-history/browse" }, async page => {
  const order = ["Scottish contexts", "The Wars of Independence", "The Era of the Great War", "British contexts", "The Medieval Kingdoms",
    "The Making of Modern Britain", "European and world contexts", "The Crusades", "The Cold War"];
  const inOrder = async sel => {
    const words = await page.locator(sel).innerText(), at = order.map(w => words.indexOf(w));
    assert.ok(at.every((n, i) => n >= 0 && (!i || n > at[i - 1])), `${sel}: ${order.map((w, i) => `${w} ${at[i]}`)}`);
  };
  await inOrder('[data-f="topic"]');
  await visit(page, "n5-history");
  await inOrder("#main");
});

// 40 of the 248 questions ask an old course topic, 18 of them with parts still on the course
web("the old course's topics say how many questions they have before they're chosen", { at: "n5-computing-science/browse" }, async page => {
  const unit = page.locator('[data-act="f-unit-open"][data-v="OFF"]');
  assert.match((await unit.innerText()).trim(), /\b40$/);
  await page.click('[data-act="f-unit"][data-v="OFF"]');
  await shows(page, "40 questions", "#b-results");
});

// No question asks about Aesthetics or People in Design, or about Society in Impact, whose other topic is Environment
web("every topic offered has questions", { at: "ah-design-and-manufacture/browse" }, async page => {
  await page.click('[data-act="f-unit-open"][data-v="DES"]');
  const topics = await page.locator('.b-unit[data-unit="DES"] label').allInnerTexts();
  assert.equal(topics.length, 14, `Design's topics: ${topics}`);
  assert.ok(topics.every(t => /[1-9]\d*$/.test(t.trim())), `each with its questions: ${topics}`);
  const unit = page.locator('[data-act="f-unit"][data-v="IMP"]');
  await page.click('[data-act="f-unit-open"][data-v="IMP"]');
  await page.click('label:has([data-topic="IMP.environment"])');
  assert.equal(await unit.getAttribute("aria-checked"), "true", "all of its topics chosen is the unit chosen");
  await unit.click();
  assert.equal(await unit.getAttribute("aria-checked"), "false", "and one press clears it");
});

web("the marks offered are those questions are worth", { at: "higher-geography/browse?marks=11-20" }, async page => {
  const listed = await ids(page);
  await page.click('[data-act="f-more"]:visible');
  const lowest = page.locator(`${WINDOW} [data-range="marks"][data-end="lo"]`);
  assert.deepEqual((await lowest.locator("option").allInnerTexts()).map(Number), [4, 5, 6, 7, 8, 9, 10, 11, 12, 14, 16, 18, 20, 50], "and the link's own 11");
  assert.equal(await lowest.inputValue(), "11", "the link's range is the one shown");
  await lowest.selectOption("12");
  await page.keyboard.press("Escape");
  assert.deepEqual(await ids(page), listed, "no question is worth 11");
});

// Compare is asked by 135 questions
web("a link by command word still filters where the filter isn't offered", { at: "n5-history/browse?cmd=compare" }, async page => {
  await shows(page, "135 questions", "#b-results");
  await page.click('[data-act="f-more"]:visible');
  await shows(page, "Question type", WINDOW);
  assert.equal(await page.locator(`${WINDOW} [data-act="f-chip"][data-f="cmd"]`).count(), 0, "not among the filters");
  await page.keyboard.press("Escape");
  await page.locator('[data-act="f-remove"][data-f="cmd"]:visible').first().click();
  await shows(page, "1040 questions", "#b-results");
});

web("results are in the order asked for, as cards or as a table", { at: BROWSE }, async page => {
  await page.selectOption("#b-sort", { label: "Most marks" });
  await until(page, () => !/\b1 mark\b/.test(document.querySelector('a[data-act="b-open"]').parentElement.parentElement.innerText));
  const most = await marks(page);
  assert.ok(most[0] >= 12, `the first is one of the longest (${most[0]} marks)`);
  assert.deepEqual(most, [...most].sort((a, b) => b - a), "most marks first");
  const cards = await ids(page);
  await page.click('[data-act="b-view"][data-v="table"]');
  await until(page, () => document.querySelector("#main table, #main [role=table]"));
  assert.deepEqual((await ids(page)).slice(0, 24), cards, "the table has the same questions in the same order");
  await page.selectOption("#b-sort", { label: "Fewest marks" });
  await until(page, first => document.querySelector('a[data-act="b-open"]').dataset.id !== first, cards[0]);
  assert.match((await results(page))[0], /\b1\b/, "then one mark first");
});

web("a search finds the words as typed, and the results open one after another", { at: BROWSE }, async page => {
  await page.fill("#b-q", "terminal velocity because");
  await shows(page, "1 question");
  assert.deepEqual(await ids(page), ["modern_2026_p1_q2"]);
  await page.fill("#b-q", "car is travelling at 15");
  await until(page, () => document.querySelector('a[data-act="b-open"]')?.dataset.id === "modern_2026_p1_q1");
  await page.click('button[data-act="b-open"][data-id="modern_2026_p1_q1"]');
  await shows(page, "2026 Paper 1 · Question 1", WINDOW);
  await page.keyboard.press("ArrowRight");
  await shows(page, "2015 Section 1 · Question 2", WINDOW);
  for (let i = 0; i < 4; i++) await page.keyboard.press("ArrowRight");
  await shows(page, "2020 Paper 2 · Question 2", WINDOW);
  await page.keyboard.press("m");
  await shows(page, "Expected response", WINDOW);
  await page.keyboard.press("Escape");
  await gone(page, WINDOW);
  assert.equal((await ids(page))[1], "modern_2015_p1_q2", "back at the results");
});

const found = page => page.locator(".b-snip").evaluateAll(l => l.map(p => p.innerText));
const lit = page => page.locator(".b-snip mark").evaluateAll(l => l.map(m => m.textContent.toLowerCase()));

web("a search typed without accents or curly quotes finds the words as printed", { at: "higher-french/browse" }, async page => {
  for (const [typed, printed, n] of [["ecole", "école", 15], ["coeur", "cœur", 8], ["\"l'education\"", "l’éducation", 8]]) {
    await page.fill("#b-q", typed);
    await until(page, w => [...document.querySelectorAll(".b-snip mark")].some(m => m.textContent.toLowerCase() === w), printed);
    await shows(page, `${n} questions`, "#b-results");
    assert.equal((await found(page)).length, n, `every card shows where ${typed} is`);
    assert.deepEqual([...new Set(await lit(page))], [printed], `only ${printed} is lit`);
  }
});

const SIRMIO = ["2026_p1_q3", "2024_p1_q2", "2024_p1_q7", "2023_p1_q8", "2022_p1_q2", "2021_p1_q3", "2015_p1_q2"].map(q => `modern_${q}`);
web("a search lists the questions about a word before those with it only in their sheet", { at: "higher-latin/browse" }, async page => {
  const before = await ids(page);
  await page.fill("#b-q", "sirmio");
  await shows(page, "70 questions", "#b-results");
  assert.deepEqual((await ids(page)).slice(0, 7).sort(), [...SIRMIO].sort(), "the seven that ask about Sirmio first");
  const cards = await found(page);
  assert.ok(cards.slice(0, 7).every(t => !t.startsWith("Supplementary sheet")), "theirs is in the question or its scheme");
  assert.match(cards[7], /^Supplementary sheet:.*Sirmio/s, "the next says where it is");
  await page.selectOption("#b-sort", { label: "Newest first" });
  await until(page, first => document.querySelector('a[data-act="b-open"]').dataset.id === first && document.querySelector(".b-snip"), before[0]);
  await reload(page);
  assert.equal((await ids(page))[0], before[0], "an order chosen is kept");
  await page.selectOption("#b-sort", { label: "Best match" });
  await page.fill("#b-q", "");
  await until(page, () => !document.querySelector(".b-snip"));
  assert.deepEqual(await ids(page), before, "newest first again with no search");
});

web("a keyword typed in capitals lists the questions printing it so first", { at: "n5-computing-science/browse" }, async page => {
  await page.fill("#b-q", "SELECT");
  await until(page, () => document.querySelector(".b-snip mark")?.textContent === "SELECT");
  const top = await page.locator(".b-snip").evaluateAll(l => l.slice(0, 10).map(p => [...p.querySelectorAll("mark")].some(m => m.textContent === "SELECT")));
  assert.ok(top.every(Boolean), `SELECT is on each of the first ten cards (${top})`);
});

web("a Chinese passage is found by its words", { at: "ah-mandarin-simplified/browse" }, async page => {
  await page.fill("#b-q", "自主就业");
  await until(page, () => document.querySelector(".b-snip mark")?.textContent === "自主就业");
  assert.deepEqual((await ids(page)).slice(0, 7).sort(), [1, 2, 3, 4, 5, 6, 7].map(q => `modern_2026_p1_q${q}`), "the passage's questions");
});

web("a starred question is found again after a reload", { at: BROWSE }, async page => {
  await page.click('[data-act="b-star"][data-id="modern_2026_p1_q3"]');
  await page.click('button[data-act="b-open"][data-id="modern_2026_p1_q5"]');
  await shows(page, "2026 Paper 1 · Question 5", WINDOW);
  await page.keyboard.press("s");
  await page.keyboard.press("Escape");
  await reload(page);
  await page.click('[data-act="f-chip"][data-f="starred"]:visible');
  await shows(page, "2 questions");
  assert.deepEqual(await ids(page), ["modern_2026_p1_q3", "modern_2026_p1_q5"]);
});

// 2020 Paper 2 Question 2: (a) is forces, 4 marks; (b) is the Doppler effect, 5
web("parts your filters leave out are hidden until you ask", { at: `${BROWSE}?topic=ODU.forces&q=steam+engine` }, async page => {
  await shows(page, "4 of 9 marks");
  await page.click('button[data-act="b-open"][data-id="modern_2020_p2_q2"]');
  await shows(page, "Determine the tension", WINDOW);
  const words = () => page.locator(WINDOW).innerText();
  assert.doesNotMatch(await words(), /sounds a whistle/, "part (b) is hidden");
  await page.click(`${WINDOW} [data-act="q-show"]`);
  await shows(page, "sounds a whistle", WINDOW);
  await page.click(`${WINDOW} [data-act="b-tab"][data-v="scheme"]`);
  await shows(page, "The passenger and engine are travelling at the same velocity", WINDOW);
});

web("a run of questions is chosen together and goes into a paper", { at: BROWSE }, async page => {
  await page.click('[data-act="b-selecting"]');
  await page.click('button[data-act="b-open"][data-id="modern_2026_p1_q2"]');
  await page.click('button[data-act="b-open"][data-id="modern_2026_p1_q5"]', { modifiers: ["Shift"] });
  assert.equal(await page.locator("input[data-pick]:checked").count(), 4, "questions 2 to 5");
  await page.click('[data-act="b-bulk-practise"]');
  await shows(page, "4 questions · 4 marks");
  await page.goBack();
  await page.click('button[data-act="b-open"][data-id="modern_2026_p1_q1"]');
  await page.click(`${WINDOW} [data-add]`);
  await page.keyboard.press("Escape");
  await reload(page);
  await page.click('[data-go="build"]:visible');
  await shows(page, "A car is travelling");
});

web("filters are chosen by touch on a phone", { at: BROWSE, ...PHONE }, async page => {
  await page.tap('[data-act="b-drawer"]');
  await page.tap('[data-act="f-chip"][data-f="type"][data-v="written"]');
  await page.tap('button[data-act="b-drawer-close"]:visible');
  await shows(page, "273 questions");
  const right = await page.locator('button[data-act="b-open"]').evaluateAll(l => Math.max(...l.map(e => e.getBoundingClientRect().right)));
  assert.ok(right <= 390, `the cards fit the screen (${right})`);
  await page.locator('button[data-act="b-open"]').first().tap();
  await shows(page, "2026 Paper 2 · Question 1", WINDOW);
  const s = await page.locator(`${WINDOW} .sheet`).first().boundingBox();
  assert.ok(s.x >= 0 && s.x + s.width <= 390, `the question fits the screen (${s.x} to ${s.x + s.width})`);
});
