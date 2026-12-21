import { web, shows, gone, until, reload, assert, PHONE } from "./site.mjs";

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
  await shows(page, "2020 Paper 2 · Question 2", WINDOW);
  await page.keyboard.press("m");
  await shows(page, "Expected response", WINDOW);
  await page.keyboard.press("Escape");
  await gone(page, WINDOW);
  assert.equal((await ids(page))[1], "modern_2020_p2_q2", "back at the results");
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
