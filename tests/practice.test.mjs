import { web, until, shows, gone, idle, reload, visit, touches, assert, IPAD, PHONE } from "./site.mjs";

// 2026 Paper 1 Question 1 (½ × 15 × 6.0 = 45 m, so A), then 2020 Paper 2 Question 2 (4, 3 and 2 marks)
const SET = "higher-physics/practice#s-A0BApC!!1";
const SHEET = ".main .sheet";
const FINISH = '[data-act="pr-end"].primary:visible';
const mark = async (page, marks, press = "click") => {
  for (const [part, n] of Object.entries(marks)) await page[press](`[data-act="pr-pmark"][data-part="${part}"][data-v="${n}"]`);
};
const boxes = (page, sel) => page.locator(sel).evaluateAll(l => l.filter(e => e.offsetParent).map(e => e.getBoundingClientRect().toJSON()));
const near = (a, b, by = 1) => ["left", "top", "width", "height"].every(k => Math.abs(a[k] - b[k]) <= by);
const inside = (a, b, by = 1) => a.left >= b.left - by && a.right <= b.right + by && a.top >= b.top - by && a.bottom <= b.bottom + by;
const wider = page => page.evaluate(() => document.documentElement.scrollWidth - innerWidth);

web("a set is marked as you go, and its results are kept", { at: SET }, async page => {
  await page.click('[data-act="pr-start"]');
  await page.click('.sheet [data-act="pr-choose"][data-v="B"]');
  await shows(page, "Incorrect: 0 marks");
  await shows(page, "The answer is A");
  await page.keyboard.press("ArrowRight");
  await shows(page, "A train consists", SHEET);
  await page.keyboard.press("m");
  await mark(page, { a: 3, "b.i": 3, "b.ii": 0 });
  await shows(page, "Total 6 / 9");
  await reload(page);
  await shows(page, "Total 6 / 9");
  await page.waitForSelector('[aria-label="Question 1: no marks"]');
  await page.click(FINISH);
  await shows(page, "6 / 10 60%");
  await shows(page, "Forces, energy and power 3 / 4");
  await reload(page);
  await shows(page, "6 / 10 60%");
  await visit(page, "higher-physics/practice");
  await page.click('a[data-arg^="past-"]');
  await shows(page, "6 / 10 60%");
});

web("a whole set can be done from the keyboard", { at: SET }, async page => {
  await page.locator('[data-act="pr-start"]').press("Enter");
  await shows(page, "A car is travelling", SHEET);
  await page.keyboard.press("a");
  await shows(page, "Correct: 1 mark");
  await page.keyboard.press("ArrowRight");
  await shows(page, "A train consists", SHEET);
  await page.keyboard.press("m");
  await shows(page, "Your marks");
  await page.keyboard.press("f");
  await shows(page, "Total 9 / 9");
  await page.keyboard.press("ArrowLeft");
  await shows(page, "A car is travelling", SHEET);
});

web("the list of shortcuts has multiple choice only where the course has it", { at: SET }, async page => {
  await page.keyboard.press("?");
  await shows(page, "Star the question", '[role="dialog"]');
  await shows(page, "multiple choice", '[role="dialog"]');
  await visit(page, "higher-french/practice");
  await page.keyboard.press("?");
  await shows(page, "Star the question", '[role="dialog"]');
  assert.doesNotMatch(await page.locator('[role="dialog"]').innerText(), /multiple choice/i);
});

web("a paper is answered on its pages and marked at the end", { at: SET }, async page => {
  await page.click('[data-act="pr-mode"][data-v="paper"]');
  await page.click('[data-act="pr-start"]');
  await page.click('[data-act="pr-pick"][data-v="A"]');
  await page.click('[data-act="pr-finish"]');
  await page.click('[data-dlg="1"]');
  await shows(page, "1 / 1");
  await page.keyboard.press("ArrowRight");
  await shows(page, "A train consists", SHEET);
  await mark(page, { a: 4, "b.i": 1, "b.ii": 2 });
  await page.click('[data-go="practice"][data-arg="results"]');
  await shows(page, "8 / 10 80%");
  await page.click('[data-act="pr-new"]');
  await shows(page, "10 questions", ".pr-sum");            // (the shared set's "All" not kept)
});

web("a set's size typed and then stepped is both", { at: "higher-physics/practice" }, async page => {
  await page.click('[data-act="pr-size"][data-v="custom"]');
  await page.click('[data-act="pr-customby"][data-v="questions"]');
  const field = page.locator('[data-pr-custom="mcq"]');
  await field.fill("3");
  await page.click('[data-act="pr-cstep"][data-k="mcq"][data-d="1"]');
  await until(page, () => document.querySelector('[data-pr-custom="mcq"]').value !== "3");
  assert.equal(await field.inputValue(), "4");
});

web("a question in a set is called by its number there, and elsewhere by its own", { at: "higher-geography/practice#s-~modern_2026_p1_q4!!1" }, async page => {
  await page.click('[data-act="pr-start"]');
  await shows(page, "Study Diagram Q1", SHEET);
  await visit(page, "higher-geography/question/modern_2026_p1_q4");
  await shows(page, "Study Diagram Q4", SHEET);
});

web("a marking scheme calls its question by its number in the set", { at: "higher-geography/practice#s-~modern_2016_p1_q10!!1" }, async page => {
  await page.click('[data-act="pr-start"]');
  await page.click('[data-act="pr-scheme"]');
  await shows(page, "Diagram Q1C makes it clear");
});

// Four short questions, printed with an answer space between them
web("each question of a paper stands clear of the one over it", { at: "n5-computing-science/practice#s-~modern_2025_p1_q1~modern_2025_p1_q2~modern_2025_p1_q3~modern_2025_p1_q4!!p" }, async page => {
  await page.click('[data-act="pr-start"]');
  await shows(page, "Describe a situation", ".pr-pages");
  await idle(page);
  const gaps = await page.locator(".bd-page").first().evaluate(paper => {
    const words = [...paper.querySelectorAll(".sheet[data-q] .run")].filter(r => r.textContent.trim()).map(r => r.getBoundingClientRect());
    return [...paper.querySelectorAll(".bd-src")].slice(1).map(s => s.getBoundingClientRect())
      .map(s => (s.top - Math.max(...words.filter(w => w.top < s.top).map(w => w.bottom))) / s.height);
  });
  assert.ok(gaps.length > 1, `${gaps.length + 1} questions on the first page`);
  assert.ok(Math.min(...gaps) > 0.5, `the space over each question's source, in heights of that line: ${gaps}`);
  assert.equal(await page.getByText("DO NOT WRITE IN THIS MARGIN").filter({ visible: true }).count(), 0, "no margin kept for an examiner");
});

web("a paper at exam pace is timed, and pausing stops the clock", { at: SET, clock: true }, async page => {
  await page.click('[data-act="pr-mode"][data-v="paper"]');
  await page.click('[data-act="pr-timer"][data-v="exam"]');
  await page.click('[data-act="pr-start"]');
  // 1 mark at 45 min for 25, and 9 marks at 2 h 15 min for 130: 11 min 9 s
  await shows(page, "11:0");
  await page.clock.fastForward("05:00");
  await shows(page, "6:0");
  await page.click('[data-act="pr-pause"]');
  await page.clock.fastForward("05:00");
  await page.click('[data-act="pr-pause"]');
  await shows(page, "6:0");
  await page.clock.fastForward("03:00");
  await shows(page, "3:0");
});

web("opening the scheme and a sheet covers nothing and leaves the question as it was", { at: SET, ...IPAD }, async page => {
  await page.tap('[data-act="pr-start"]');
  await page.keyboard.press("ArrowRight");
  await shows(page, "A train consists", SHEET);
  const lines = () => page.locator(SHEET).first().evaluate(s => { const o = s.getBoundingClientRect(); return [...s.querySelectorAll("text, img, svg, span")].map(e => e.getBoundingClientRect()).flatMap(r => [(r.left - o.left) / o.width, (r.top - o.top) / o.width]); });
  const before = await lines();
  await page.tap('[data-act="pr-scheme"]');
  await shows(page, "Expected response");
  await page.tap('[data-act="pr-sheet"][data-v="datasheet"]');
  await shows(page, "DATA SHEET");
  await idle(page);
  const after = await lines();
  assert.equal(after.length, before.length, "the same things drawn");
  const moved = Math.max(...after.map((v, i) => Math.abs(v - before[i])));
  assert.ok(moved < 0.003, `moved by ${moved} of the sheet's width`);
  assert.ok(await wider(page) <= 0, "no wider than the screen");
});

// 2026 Paper 2 Question 1: 25 comprehension questions of 2 marks each
web("a question of many parts leaves its scheme most of the window, with every part's marks in reach", { at: "higher-latin/practice#s-~modern_2026_p2_q1!!1", ...IPAD }, async page => {
  await page.tap('[data-act="pr-start"]');
  await page.tap('[data-act="pr-scheme"]');
  await page.waitForSelector(".pr-win .sheet");
  await settled(page);
  const [win] = await boxes(page, ".pr-win"), [scheme] = await boxes(page, ".pr-win .pr-scroll"), full = (await boxes(page, '[data-act="pr-full"]'))[0];
  assert.ok(scheme.height > win.height * 0.5, `the scheme has ${scheme.height} of ${win.height} px`);
  const bars = await boxes(page, ".pr-nums");
  assert.equal(bars.length, 25, "a bar for every part");
  assert.ok(bars.filter(b => Math.abs(b.top - bars[0].top) <= 1).length > 1, "bars side by side");
  assert.ok(Math.abs(bars[1].left - bars[0].left) <= 1 && bars[1].top >= bars[0].bottom, "the parts go down a column, then on to the next");
  const [total] = await boxes(page, ".pr-total");
  assert.ok(bars.every(b => b.bottom <= total.top), "the total under every column");
  assert.ok(bars.every(b => b.left >= win.left && b.right <= win.right), "none past the window's edges");
  assert.ok(bars.every((a, i) => bars.every((b, k) => i === k || a.right <= b.left || b.right <= a.left || a.bottom <= b.top || b.bottom <= a.top)), "none over another");
  await mark(page, { 1: 2, 25: 1 }, "tap");                // (the last scrolled to)
  await shows(page, "Total 3 / 50");
  assert.ok(near((await boxes(page, '[data-act="pr-full"]'))[0], full), "Full marks stays where it was");
});

// 2026 Paper 2 Question 1, whose grid gives 20, 16, 12, 8, 4 or 0, then Paper 1 Question 8, five sense units of 2 marks
web("languages' writing takes only its grid's marks, and a translation is marked unit by unit", { at: "higher-french/practice#s-~modern_2026_p2_q1~modern_2026_p1_q8!!1" }, async page => {
  const offered = () => page.locator(".pr-nums").evaluateAll(l => l.map(n => n.innerText.replace(/\s+/g, " ").trim()));
  await page.click('[data-act="pr-start"]');
  await page.click('[data-act="pr-scheme"]');
  await page.waitForSelector(".pr-win .sheet");
  assert.deepEqual(await offered(), ["0 4 8 12 16 20"]);
  await mark(page, { q: 16 });
  await page.keyboard.press("ArrowRight");
  await page.waitForSelector('[data-act="pr-star"][data-id="modern_2026_p1_q8"]');
  await page.click('[data-act="pr-scheme"]');
  await shows(page, "Unit 5", ".pr-marks-panel");
  assert.deepEqual(await offered(), Array(5).fill("0 1 2"));
  await mark(page, { c1: 2, c2: 1, c3: 2, c4: 0, c5: 2 });
  await shows(page, "Total 7 / 10");
  await reload(page);
  await page.click('[data-act="pr-tab"][data-v="ms"]');      // (behind its passage's)
  await shows(page, "Total 7 / 10");
  await page.click(FINISH);
  await shows(page, "23 / 30");
});

// 2022 Paper 2 Question 1 (20 marks), then 2015 Paper 2 Question 3, whose (c) is 24
web("every mark of a long question is on a phone's screen, in rows that line up", { at: "higher-geography/practice#s-~modern_2022_p2_q1~old_higher_2015_p2_q3!!1", ...PHONE }, async page => {
  const lined = async (part, most) => {
    const ns = await boxes(page, `[data-act="pr-pmark"][data-part="${part}"]`), [panel] = await boxes(page, ".pr-marks-panel");
    assert.equal(ns.length, most + 1, "a number for every mark");
    assert.ok(ns.every(b => b.left >= panel.left && b.right <= panel.right), `the last ends at ${Math.max(...ns.map(b => b.right))} of ${panel.right}`);
    assert.ok(ns.every(b => b.width >= 28), `one is ${Math.min(...ns.map(b => b.width))} px wide`);
    for (let k = 11; k <= most; k++) assert.ok(Math.abs(ns[k].left - ns[k - 10].left) <= 1 && ns[k].top >= ns[k - 10].bottom, `${k} is under ${k - 10}`);
  };
  await page.tap('[data-act="pr-start"]');
  await page.tap('[data-act="pr-scheme"]');
  await page.tap('[data-act="pr-mfold"]');
  await settled(page);
  await lined("q", 20);
  await mark(page, { q: 20 }, "tap");
  await shows(page, "20 / 20", ".pr-marks-panel");
  await page.tap('.pr-onefoot [data-dir="1"]');
  await page.waitForSelector('[data-act="pr-star"][data-id="old_higher_2015_p2_q3"]', { state: "attached" });
  await page.tap('[data-act="pr-scheme"]');
  await settled(page);
  await lined("c", 24);
});

// 2022 Paper 2 Question 1
web("a long question's marks stay on one line where there is room", { at: "higher-geography/practice#s-~modern_2022_p2_q1!!1" }, async page => {
  await page.click('[data-act="pr-start"]');
  await page.click('[data-act="pr-scheme"]');
  await settled(page);
  const ns = await boxes(page, ".pr-num");
  assert.equal(ns.length, 21, "a number for every mark");
  assert.ok(ns.every(b => Math.abs(b.top - ns[0].top) <= 1), "on one line");
});

// 2026 Paper 1 Question 1 (3, 3, 6, 6 and 4 marks), then 2014 Paper 1 Question 1, whose argument's 10 marks are in bands
web("an essay's marks are all in view on an iPad, and none is cut off on a phone", { at: "higher-history/practice#s-~modern_2026_p2_q1~old_higher_2014_p1_q1!!1", ...IPAD }, async page => {
  await page.tap('[data-act="pr-start"]');
  await page.tap('[data-act="pr-scheme"]');
  await settled(page);
  const [panel] = await boxes(page, ".pr-marks-panel"), bars = await boxes(page, ".pr-nums");
  assert.equal(bars.length, 5, "a bar for each criterion");
  assert.ok(bars.every(b => inside(b, panel)), `the last ends at ${bars.at(-1).bottom} of ${panel.bottom}`);
  await mark(page, { c1: 2, c5: 4 }, "tap");
  await shows(page, "6 / 22", ".pr-marks-panel .panel-head");
  await page.setViewportSize(PHONE.viewport);
  await page.keyboard.press("ArrowRight");
  await page.waitForSelector('[data-act="pr-star"][data-id="old_higher_2014_p1_q1"]', { state: "attached" });
  await page.tap('[data-act="pr-scheme"]');
  await page.tap('[data-act="pr-mfold"]');
  await settled(page);
  for (const [k, bar] of (await boxes(page, ".pr-nums")).entries()) {
    assert.ok(bar.left >= 0 && bar.right <= PHONE.viewport.width, `bar ${k + 1} ends at ${bar.right}`);
    assert.ok(bar.height < 50, `bar ${k + 1} is on one line: ${bar.height} px`);
  }
});

// 2026 Paper 2 Questions 1 and 2
web("the marks fold away to leave the scheme the window, and stay as they were", { at: "higher-physics/practice#s-A1BA1C!!1" }, async page => {
  await page.click('[data-act="pr-start"]');
  await page.click('[data-act="pr-scheme"]');
  await page.waitForSelector(".pr-win .sheet");
  await settled(page);
  await mark(page, { "a.ii": 1 });
  const [before] = await boxes(page, ".pr-win .pr-scroll"), [win] = await boxes(page, ".pr-win");
  await page.click('[data-act="pr-mfold"]');
  await gone(page, ".pr-nums");
  await shows(page, "1 / ", ".pr-marks-panel");
  const [after] = await boxes(page, ".pr-win .pr-scroll");
  assert.ok(after.height > before.height + 40 && after.height > win.height - 70, `the scheme has ${after.height} of ${win.height} px, from ${before.height}`);
  await page.keyboard.press("ArrowRight");
  await page.waitForSelector('[data-act="pr-star"][data-id="modern_2026_p2_q2"]');
  await page.click('[data-act="pr-scheme"]');
  await shows(page, "– / 9", ".pr-marks-panel");
  await gone(page, ".pr-nums");
  await page.keyboard.press("ArrowLeft");
  await page.click('[data-act="pr-mfold"]');
  await page.waitForSelector('[data-act="pr-pmark"][data-part="a.ii"][data-v="1"][aria-pressed="true"]');
});

web("a set can be done on a phone by touch", { at: SET, ...PHONE }, async page => {
  await page.tap('[data-act="pr-start"]');
  await page.locator('[data-act="pr-choose"][data-v="A"]').last().tap();
  await shows(page, "Correct: 1 mark");
  await page.locator('[data-act="pr-go"][data-dir="1"]').last().tap();
  await shows(page, "A train consists", SHEET);
  const [sheet] = await boxes(page, SHEET);
  assert.ok(sheet.left >= 0 && sheet.right <= 390, `the whole width of the question is on the screen (${sheet.left} to ${sheet.right})`);
  await page.tap('[data-act="pr-scheme"]');
  await shows(page, "Expected response");
  await page.tap('[data-act="pr-mfold"]');
  await mark(page, { a: 2, "b.i": 2, "b.ii": 2 }, "tap");
  assert.ok(await wider(page) <= 0, "no wider than the screen");
  await page.tap(FINISH);
  await shows(page, "7 / 10");
});

const CLOSE = '[data-act="pr-calcclose"]';
const CALC = '[data-act="pr-sheet"][data-v="calc"]:visible';
const settled = async page => { await idle(page); await until(page, () => document.getAnimations().every(a => a.effect.getComputedTiming().endTime === Infinity || a.playState !== "running" && a.playState !== "paused")); };   // (the calculator's cursor blinks for ever)
const calc = async page => { await settled(page); return (await boxes(page, ".calc"))[0]; };
const question = async page => { await settled(page); return (await boxes(page, ".pr-spanel"))[0]; };
const middle = b => [b.left + b.width / 2, b.top + b.height / 2];
async function drag(page, sel, dx, dy, hold) {
  const [x, y] = middle((await boxes(page, sel))[0]);
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x + dx / 2, y + dy / 2, { steps: 4 });
  await page.mouse.move(x + dx, y + dy, { steps: 4 });
  if (hold) await hold();
  await page.mouse.up();
}

web("the calculator floats over the question, and opens again where it was left", { at: SET }, async page => {
  await page.click('[data-act="pr-start"]');
  await page.keyboard.press("ArrowRight");
  await shows(page, "A train consists", SHEET);
  const alone = await question(page);
  await page.click(CALC);
  await gone(page, CLOSE);
  const first = await calc(page), draw = (await boxes(page, '[data-ink="open"]'))[0];
  assert.ok(first.bottom <= draw.top || first.right <= draw.left, `it leaves the Draw button clear: ${JSON.stringify([first, draw])}`);
  assert.ok(inside(first, { left: 0, top: 0, right: 1400, bottom: 900 }), `whole on the screen: ${JSON.stringify(first)}`);
  await drag(page, '[data-act="pr-calcgrip"]', -300, -40);
  const moved = await calc(page);
  assert.ok(near(moved, { ...first, left: first.left - 300, top: first.top - 40 }), `moved with the pointer: ${JSON.stringify([first, moved])}`);
  await drag(page, '[data-corner="bl"]', -60, 0);
  const large = await calc(page);
  assert.ok(large.width > moved.width + 5 && Math.abs(large.width / large.height - moved.width / moved.height) < 0.005, `larger, its shape the same: ${JSON.stringify([moved, large])}`);
  assert.ok(Math.abs(large.right - moved.right) <= 1 && Math.abs(large.top - moved.top) <= 1, `its other corner stays: ${JSON.stringify([moved, large])}`);
  assert.ok(near(await question(page), alone), "the question where it was");
  await page.keyboard.press("ArrowLeft");
  await shows(page, "A car is travelling", SHEET);
  assert.ok(near(await calc(page), large), "still there at another question");
  await reload(page);
  await page.click(CALC);
  assert.ok(near(await calc(page), large), "as it was left");
  await page.click(CALC);
  await gone(page, ".calc");
});

web("the calculator docks when it is pushed past the edge, not when it is only near it", { at: SET }, async page => {
  await page.click('[data-act="pr-start"]');
  await page.keyboard.press("ArrowRight");
  await shows(page, "A train consists", SHEET);
  const alone = await question(page);
  await page.click(CALC);
  const first = await calc(page), room = 1400 - first.right;
  await drag(page, '[data-act="pr-calcgrip"]', room + 10, 0);
  const parked = await calc(page);
  assert.ok(parked.right <= 1400 && parked.right > 1385, `it stops at the edge: ${JSON.stringify(parked)}`);
  assert.ok(near(await question(page), alone), "and floats there");
  await drag(page, '[data-act="pr-calcgrip"]', 100, 0, async () => {
    assert.ok((await question(page)).width < alone.width - 200, "the question makes room before it is let go");
    await page.mouse.move(700, 400, { steps: 4 });
    assert.ok(near(await question(page), alone), "and has it back when the calculator is brought back");
    await page.mouse.move(1390, 400, { steps: 4 });
  });
  const docked = await calc(page), q = await question(page);
  assert.ok(docked.left >= q.right && docked.right <= 1400 && docked.bottom <= 900, `beside the question: ${JSON.stringify([q, docked])}`);
  assert.equal((await boxes(page, ".pr-wtab")).length, 0, "no tab while it is alone");
  await reload(page);
  await page.click(CALC);
  assert.ok(near(await calc(page), docked), "docked again after a reload");
  await page.click('[data-act="pr-calcgrip"]');
  assert.ok(near(await question(page), alone), "its handle floats it");
  assert.ok(near(await calc(page), parked), "where it last floated");
});

web("the calculator goes where it is let go, held by its handle or its tab", { at: SET, viewport: { width: 1600, height: 900 } }, async page => {
  const GRIP = '[data-act="pr-calcgrip"]', TAB = '[data-act="pr-tab"][data-v="calc"]', SHEET_TAB = '[data-act="pr-tab"][data-v="datasheet"]';
  const to = async (sel, [x, y], hold) => { const [a, b] = middle((await boxes(page, sel))[0]); await drag(page, sel, x - a, y - b, hold); };
  const under = (c, [x, y]) => x > c.left && x < c.right && y >= c.top - 2 && y < c.top + 30;
  await page.click('[data-act="pr-start"]');
  await page.keyboard.press("ArrowRight");
  await shows(page, "A train consists", SHEET);
  await page.click('[data-act="pr-sheet"][data-v="datasheet"]:visible');
  await shows(page, "DATA SHEET");
  await page.click(CALC);
  await calc(page);
  const beside = await question(page), [strip] = await boxes(page, ".pr-whead"), [name] = await boxes(page, SHEET_TAB);
  const over = [strip.left + strip.width / 2, strip.bottom + 60];
  await to(GRIP, over);
  assert.ok(under(await calc(page), over), "it floats over a sheet");
  assert.ok(near(await question(page), beside), "and nothing makes room");
  await to(GRIP, [name.right + 40, middle(name)[1]]);
  await settled(page);
  assert.equal((await boxes(page, ".pr-wtab")).length, 2, "a tab beside the sheet's, let go among the tabs");
  const [panel] = await boxes(page, ".pr-calcwin"), out = [beside.left + 400, beside.top + 200];
  assert.ok(inside(await calc(page), panel), "and in its section");
  await to(TAB, out, async () => {
    assert.ok(under(await calc(page), out), "its tab brings it with the pointer");
    await page.keyboard.press("Escape");
  });
  assert.ok(inside(await calc(page), panel), "Esc puts it back");
  await to(TAB, out);
  assert.ok(under(await calc(page), out), "let go over the question, it floats there");
  assert.equal((await boxes(page, ".pr-wtab")).length, 1, "and its tab is gone");
  for (const x of [beside.left + beside.width / 3, beside.right - 20]) {
    await to(GRIP, [x, beside.top + 16]);
    assert.ok(under(await calc(page), [x, beside.top + 16]) && near(await question(page), beside), "and over its heading, which has no tabs to join");
  }
  await to(GRIP, [beside.left + 20, beside.top + 200]);
  const left = await calc(page), q = await question(page);
  assert.ok(left.right <= q.left && left.left >= 0, `docked on the left, pushed past the screen's edge: ${JSON.stringify([left, q])}`);
  assert.equal((await boxes(page, ".pr-wtab")).length, 1, "alone there, with no tab");
  await to(SHEET_TAB, middle(left));
  await settled(page);
  assert.equal((await boxes(page, ".pr-wtab")).length, 2, "a sheet let go on it shares its place");
  await page.click('[data-act="pr-close"][data-v="datasheet"]');
  assert.ok(near(await calc(page), left), "and closed, leaves it as it was");
});

web("a docked calculator is a tab beside a sheet, nothing moves from one to the other, and it is pulled out by a finger", { at: SET, ...IPAD, browser: "chromium" }, async page => {
  await page.tap('[data-act="pr-start"]');
  await page.keyboard.press("ArrowRight");
  await shows(page, "A train consists", SHEET);
  const alone = await question(page);
  await page.tap(CALC);
  const first = await calc(page), [draw] = await boxes(page, '[data-ink="open"]');
  assert.ok(first.right <= draw.left || first.bottom <= draw.top, `it leaves the Draw button clear: ${JSON.stringify([first, draw])}`);
  await page.tap('[data-act="pr-sheet"][data-v="datasheet"]:visible');
  await shows(page, "DATA SHEET");
  await page.locator(".pr-win .zm-view").evaluate(v => { v.scrollTop = 60; });
  const beside = await question(page), sheet = async () => (await boxes(page, ".pr-win .sp-page"))[0], read = await sheet();
  assert.ok(near(await calc(page), first), "a sheet opened leaves it where it was");
  await page.tap('[data-act="pr-calcgrip"]');
  const docked = await calc(page), [panel] = await boxes(page, ".pr-calcwin"), tabs = await boxes(page, ".pr-whead");
  assert.ok(near(await question(page), beside), "the question where it was beside the sheet");
  assert.ok(inside(docked, panel) && panel.right <= 1180 && panel.bottom <= 708, `whole beside it: ${JSON.stringify([docked, panel])}`);
  assert.ok(await wider(page) <= 0, "no wider than the screen");
  await page.tap('[data-act="pr-tab"][data-v="datasheet"]');
  await shows(page, "DATA SHEET");
  assert.ok(near(await question(page), beside) && near((await boxes(page, ".pr-whead"))[0], tabs[0]), "nothing else moved");
  assert.ok(near(await sheet(), read), `the sheet as it was left: ${JSON.stringify([await sheet(), read])}`);
  await page.tap('[data-act="pr-tab"][data-v="calc"]');
  assert.ok(near(await calc(page), docked), "and the calculator");
  await page.tap('[data-act="pr-sheet"][data-v="relationships"]:visible');
  await settled(page);
  await page.tap('[data-act="pr-sheet"][data-v="calc"]:visible');
  await page.tap('[data-act="pr-sheet"][data-v="calc"]:visible');
  await settled(page);
  const behind = (await boxes(page, '.pr-wtab[data-v="relationships"]'))[0];
  await page.touchscreen.tap(behind.right - 12, behind.top + behind.height / 2);
  await settled(page);
  assert.equal((await boxes(page, ".pr-wtab")).length, 3, "a tap at the end of a tab behind brings it to the front");
  await page.tap('[data-act="pr-close"][data-v="relationships"]');
  await gone(page, '.pr-wtab[data-v="relationships"]');
  await page.tap('[data-act="pr-tab"][data-v="calc"]');
  await settled(page);
  const [x, y] = middle((await boxes(page, '[data-act="pr-tab"][data-v="calc"]'))[0]);
  await touches(page, [[[x, y], [x - 400, y + 60]]]);
  const out = await calc(page);
  assert.ok(Math.abs(out.left + out.width / 2 - (x - 400)) < 12, `under the finger: ${JSON.stringify(out)}`);
  await page.click('[data-act="pr-close"][data-v="datasheet"]');   // (not a tap: Chromium gives no click for the first one after a flick)
  assert.ok(near(await question(page), alone), "the question has the whole page again");
  assert.ok(near(await calc(page), out), "the calculator stays");
});

for (const [width, height] of [[390, 800], [390, 664], [360, 560]]) web(`a phone's calculator is as large as the screen allows, over the bars: ${width} by ${height}`, { at: SET, ...PHONE, viewport: { width, height } }, async page => {
  await page.tap('[data-act="pr-start"]');
  await shows(page, "A car is travelling", SHEET);
  await page.tap(CALC);
  const c = await calc(page);
  assert.ok(inside(c, { left: 0, top: 0, right: width, bottom: height }), `whole on the screen: ${JSON.stringify(c)}`);
  assert.ok(c.width >= width - 10 || c.height >= height - 10, `it fills the screen one way: ${JSON.stringify(c)}`);
  for (const name of ["Execute", "History"]) await page.locator(`.calc [aria-label="${name}"]`).tap({ trial: true });   // (nothing over its first keys or its last)
  assert.ok(await wider(page) <= 0, "no wider than the screen");
  const [x] = await boxes(page, CLOSE);
  assert.ok(inside(x, { left: 0, top: 0, right: width, bottom: height }), `its close button whole on the screen: ${JSON.stringify(x)}`);
  await page.tap(CLOSE);
  await gone(page, ".calc");
  await page.tap(CALC);
  await calc(page);
  await page.keyboard.press("ArrowRight");
  await shows(page, "A train consists", SHEET);
  await gone(page, ".calc");
});

web("a phone's calculator is dragged down to close it, and no other way", { at: SET, ...PHONE, browser: "chromium" }, async page => {
  const GRIP = '[data-act="pr-calcgrip"]';
  await page.tap('[data-act="pr-start"]');
  await shows(page, "A car is travelling", SHEET);
  await page.tap(CALC);
  const first = await calc(page), [x, y] = middle((await boxes(page, GRIP))[0]);
  for (const [dx, dy] of [[-120, 0], [120, -60]]) {
    await drag(page, GRIP, dx, dy, async () => assert.ok(near(await calc(page), first), `not moved by ${[dx, dy]}`));
    assert.ok(near(await calc(page), first), "nor once let go");
  }
  await drag(page, GRIP, 50, 40, async () => {
    const held = await calc(page);
    assert.ok(near(held, { ...first, top: first.top + 40 }), `straight down: ${JSON.stringify([first, held])}`);
    await page.mouse.move(x + 50, y + 39);
  });
  assert.ok(near(await calc(page), first), "back after a short way");
  await drag(page, GRIP, 0, 250);
  await gone(page, ".calc");
  await page.click(CALC);
  assert.ok(near(await calc(page), first), "opened again in its place");
  await touches(page, [[[x, y], [x, y + 70]]], 2);
  await gone(page, ".calc");
  await page.click(CALC);
  await page.click(GRIP);
  await gone(page, ".calc");
});

web("a long paper's clock and buttons fit across a narrow phone", { at: "higher-physics/practice", ...PHONE, viewport: { width: 360, height: 740 } }, async page => {
  await page.tap('[data-act="pr-mode"][data-v="paper"]');
  await page.tap('[data-act="pr-timer"][data-v="exam"]');
  await page.tap('[data-act="pr-size"][data-v="custom"]');
  await page.tap('[data-act="pr-fullexam"]');
  await page.tap('[data-act="pr-start"]');
  await idle(page);
  assert.match(await page.locator("#pr-timer").innerText(), /^\s*\d:\d\d:\d\d/, "over an hour");
  const bar = await boxes(page, ".pr-runbar > *");
  assert.ok(bar.length >= 5, "the bar is there");
  for (const b of bar) assert.ok(b.left >= 0 && b.right <= 360, `on the screen: ${JSON.stringify(b)}`);
});

// Higher Geography 2026 Paper 2 Question 5 (20 marks, a map), Higher French 2026 Reading Question 1 (a long name), and
// Higher Mathematics 2026 Paper 1 Question 1 (no calculator)
for (const [course, set] of [["higher-geography", "A1F"], ["higher-french", "A0BA0C"], ["higher-mathematics", "A0B"]])
  web(`everything round a question is whole on a narrow phone: ${course}`, { at: `${course}/practice#s-${set}!!1`, ...PHONE, viewport: { width: 360, height: 740 } }, async page => {
    await page.tap('[data-act="pr-start"]');
    await idle(page);
    assert.equal(await page.locator(CALC).count(), course === "higher-mathematics" ? 1 : 0, "a calculator where the course's papers allow one");
    const bits = await page.evaluate(() => [".pr-onefoot .btn", ".pr-qhead :is(h2, .btn, .dim)"].map(sel => [...document.querySelectorAll(sel)].filter(e => e.checkVisibility()).map(e => {
      const words = document.createRange(), r = e.getBoundingClientRect();
      words.selectNodeContents(e.querySelector(".lbl") || e);
      const w = words.getBoundingClientRect();
      const cut = e.matches("h2") && [e, ...e.children].some(x => x.scrollWidth > x.clientWidth + 1 && x.checkVisibility() && getComputedStyle(x).display !== "inline");
      return { what: e.textContent.trim(), cut, left: r.left, right: Math.max(r.right, e.matches("h2, .dim") ? w.right : 0), top: r.top, bottom: r.bottom, lines: Math.round(w.height / parseFloat(getComputedStyle(e).fontSize) / 1.5) };
    })));
    if (course === "higher-mathematics") await shows(page, "Non-calculator", ".pr-qhead");
    for (const row of bits) {
      assert.ok(row.length >= 3, "the row is there");
      for (const [i, a] of row.entries()) {
        assert.ok(a.left >= 0 && a.right <= 360, `on the screen: ${JSON.stringify(a)}`);
        assert.ok(!a.cut, `not cut short: ${JSON.stringify(a)}`);
        assert.ok(a.lines <= 1, `on one line: ${JSON.stringify(a)}`);
        for (const b of row.slice(i + 1)) assert.ok(a.right <= b.left + 1 || b.right <= a.left + 1 || a.bottom <= b.top + 1 || b.bottom <= a.top + 1, `not over each other: ${JSON.stringify([a, b])}`);
      }
    }
  });

web("the words under a question are the size of its own on a phone, and stay small on a laptop", { at: SET, ...PHONE }, async page => {
  await page.tap('[data-act="pr-start"]');
  await shows(page, "A car is travelling", SHEET);
  const sizes = () => page.evaluate(() => [[...document.querySelectorAll(".pr-spanel .sheet *")].find(e => e.childElementCount === 0 && /travelling/.test(e.textContent)), [...document.querySelectorAll(".pr-spanel p")].find(e => /Copyright ©/.test(e.textContent))].map(e => {
    let box = e;
    while (!box.offsetWidth) box = box.parentElement;
    return parseFloat(getComputedStyle(e).fontSize) * box.getBoundingClientRect().width / box.offsetWidth;
  }));
  const phone = await sizes();
  assert.ok(Math.abs(phone[0] - phone[1]) < 0.3, `on a phone: ${phone}`);
  await page.setViewportSize({ width: 1400, height: 900 });
  await until(page, was => document.querySelector(".pr-spanel .sheet").getBoundingClientRect().width > was, 390);
  await idle(page);
  const laptop = await sizes();
  assert.ok(laptop[0] > 14 && laptop[1] > phone[1] && laptop[1] < 12, `on a laptop: ${laptop}, from ${phone}`);
});

web("a set is made of what you choose, and its link opens the same questions", { at: "higher-physics/practice" }, async (page, { newPage }) => {
  await page.click('[data-act="f-chip"][data-f="type"][data-v="mcq"]');
  await shows(page, "10 questions · 10 marks");
  await page.click('[data-act="pr-size"][data-v="5"]');
  await shows(page, "5 questions · 5 marks");
  await page.click('[data-act="pr-share-setup"]');
  const link = await page.locator('[role="dialog"] input').inputValue();
  const starts = async p => {
    await p.click('[data-act="pr-start"]');
    const seen = [];
    for (let i = 1; i <= 5; i++) {
      await shows(p, `${i} of 5`, ".pr-count");
      seen.push(await p.locator('[data-act="pr-star"]').getAttribute("data-id"));
      assert.ok(await p.locator('[data-act="pr-choose"]').count() >= 4, `question ${i} is multiple choice`);
      await p.keyboard.press("ArrowRight");
    }
    return seen;
  };
  await page.keyboard.press("Escape");
  await gone(page, '[role="dialog"]');
  const mine = await starts(page), other = await newPage();
  assert.equal(new Set(mine).size, 5, "five different questions");
  await visit(other, link.replace(/^https?:\/\/[^/]+\//, ""));
  assert.deepEqual((await starts(other)).sort(), mine.sort(), "the link's questions");
});

// The site after a change to the course's lists: a topic and a relationship have new codes, and the topics another order
const changed = async page => {
  await page.route("**/data/higher-physics/course.*", async route => {
    const got = await route.fetch(), course = JSON.parse((await got.text()).replaceAll('"ODU.collisions"', '"ODU.momentum"').replaceAll('"p=mv"', '"momentum"'));
    course.taxonomy.topics = Object.fromEntries(Object.entries(course.taxonomy.topics).reverse());
    course.taxonomy.moved = { "ODU.collisions": ["ODU.momentum"], "p=mv": ["momentum"] };
    await route.fulfill({ response: got, json: course });
  });
};
web("a shared link and an address keep their meaning when a course's topics change", { at: "higher-physics/practice" }, async (page, { elsewhere }) => {
  const summary = async p => (await p.locator(".pr-sum").first().innerText()).replace(/\s+/g, " ");
  const found = async (p, asked) => { await visit(p, `higher-physics/browse?${asked}`); return p.locator("article").evaluateAll(l => l.map(c => c.dataset.id)); };
  await page.click('[data-act="f-unit-open"][data-v="ODU"]');
  await page.locator('label:has([data-topic="ODU.collisions"])').first().click();
  await page.click('[data-act="f-chip"][data-f="hard"][data-v="yes"]');
  await page.click('[data-act="pr-size"][data-v="5"]');
  await shows(page, "5 questions", ".pr-sum");
  const mine = await summary(page);
  await page.click('[data-act="pr-share-setup"]');
  const link = (await page.locator('[role="dialog"] input').inputValue()).replace(/^https?:\/\/[^/]+\//, "");
  const other = await elsewhere();
  await changed(other);
  await visit(other, link);
  assert.equal(await summary(other), mine, "the same questions, with the same parts");
  const was = await found(page, "rel=p-mv");
  assert.ok(was.length > 5 && was.length < 25, `an address finds some (${was.length})`);
  assert.deepEqual(await found(other, "rel=p-mv"), was, "an address finds the same");
});

// (as links were until they named their topics: each a letter for its place in the list)
web("an old shared link opens its questions whole", { at: "higher-physics/practice#s-A0BApC!B....!1" }, async page => {
  await shows(page, "2 questions · 10 marks", ".pr-sum");
});

const FULL_EXAM = '[data-act="pr-fullexam"]';
const custom = page => page.click('[data-act="pr-size"][data-v="custom"]');
const setOf = async page => {                              // the questions of the set started, in order: [paper, number]
  const ids = [];
  await page.click('[data-act="pr-start"]');
  const n = +(await page.locator(".pr-count").textContent()).match(/of (\d+)/)[1];
  for (let i = 1; i <= n; i++) {
    await shows(page, `${i} of ${n}`, ".pr-count");
    ids.push(await page.locator('[data-act="pr-star"]').getAttribute("data-id"));
    await page.keyboard.press("ArrowRight");
  }
  return ids.map(id => id.match(/^(.+_p1)_q(\d+)/)).filter(Boolean).map(m => [m[1], +m[2]]);
};
const inOrder = qs => qs.every(([paper, q], i) => !i || (paper === qs[i - 1][0] && q > qs[i - 1][1]));

web("a set asks one passage's questions in printed order", { at: "higher-french/practice" }, async page => {
  await page.click('[data-act="f-chip"][data-f="type"][data-v="reading"]');
  await page.click('[data-act="pr-size"][data-v="5"]');
  const five = await setOf(page);                          // (a passage has seven or eight)
  assert.ok(five.length === 5 && five[0][1] === 1 && inOrder(five), `five: ${five.join(" ")}`);
  await visit(page, "higher-french/practice");
  await page.click('[data-act="f-chip"][data-f="type"][data-v="reading"]');   // (kept from before: every section again)
  await custom(page);
  await page.click(FULL_EXAM);
  await shows(page, "50 marks (30 + 20)", ".pr-sum");
  const exam = await setOf(page);
  assert.ok(exam.length >= 6 && exam[0][1] === 1 && inOrder(exam), `a full exam's passage: ${exam.join(" ")}`);
});

web("a set of essays starts at an hour or less, and a full exam adds up to the exam's marks", { at: "higher-history/practice" }, async page => {
  const minutes = async () => {
    const [, h, m] = (await page.locator(".pr-time-sum").textContent()).match(/about (?:(\d+) h)? ?(?:(\d+) min)?/);
    return (+h || 0) * 60 + (+m || 0);
  };
  assert.ok(await minutes() >= 10 && await minutes() <= 60, `the first set offered: ${await minutes()} minutes`);
  await page.click('[data-act="pr-size"][data-v="2"]');
  await shows(page, "2 questions", ".pr-sum");
  await custom(page);
  await until(page, () => /\(\d+ \+ \d+ \+ \d+\)/.test(document.querySelector(".pr-sum").textContent));   // (every section starts with a question)
  await page.fill('[data-pr-custom="british"]', "10");     // (its essays are 20 or 22 marks)
  await page.keyboard.press("Enter");
  await shows(page, "No question is worth 10 marks or less");
  await page.click(FULL_EXAM);
  await shows(page, "80 marks (36 + 22 + 22)", ".pr-sum");
});

web("a set is made of one type of question", { at: "n5-history/practice" }, async page => {
  await page.click('.pr-what [data-act="f-chip"][data-f="kind"][data-v="usefulness"]');
  await page.click('[data-act="pr-size"][data-v="5"]');
  await page.click('[data-act="pr-start"]');
  for (let i = 1; i <= 5; i++) {
    await shows(page, `${i} of 5`, ".pr-count");
    await shows(page, "Evaluate the usefulness", ".main");
    await page.keyboard.press("ArrowRight");
  }
});

web("every number of questions can be chosen on a narrow phone", { at: "higher-history/practice", ...PHONE, viewport: { width: 360, height: 740 } }, async page => {
  const row = await page.locator('[data-act="pr-size"]').evaluateAll(l => l.map(e => e.getBoundingClientRect().right - e.closest(".pr-how").getBoundingClientRect().right));
  assert.ok(row.length === 5 && Math.max(...row) <= -8, `inside its panel: ${row}`);
});

web("a full exam leaves out the option not taken", { at: "n5-computing-science/practice" }, async page => {
  await custom(page);
  await page.click(`${FULL_EXAM} >> nth=0`);
  await page.waitForSelector(`${FULL_EXAM}[aria-pressed="true"]`);
  const sum = await page.locator(".pr-sum").textContent();
  assert.ok(/\(\d+ \+ \d+\)/.test(sum), `two sections: ${sum}`);
});
