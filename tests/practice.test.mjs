import { web, until, shows, gone, idle, reload, visit, assert, IPAD, PHONE } from "./site.mjs";

// 2026 Paper 1 Question 1 (½ × 15 × 6.0 = 45 m, so A), then 2020 Paper 2 Question 2 (4, 3 and 2 marks)
const SET = "higher-physics/practice#s-A0BApC!!1";
const SHEET = ".main .sheet";
const FINISH = '[data-act="pr-end"].primary:visible';
const mark = async (page, marks, press = "click") => {
  for (const [part, n] of Object.entries(marks)) await page[press](`[data-act="pr-pmark"][data-part="${part}"][data-v="${n}"]`);
};
const boxes = (page, sel) => page.locator(sel).evaluateAll(l => l.filter(e => e.offsetParent).map(e => e.getBoundingClientRect().toJSON()));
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

// Higher Geography 2026 Paper 2 Question 5 (20 marks, a map), Higher French 2026 Reading Question 1 (a long name), and
// Higher Mathematics 2026 Paper 1 Question 1 (no calculator)
for (const [course, set] of [["higher-geography", "A1F"], ["higher-french", "A0BA0C"], ["higher-mathematics", "A0B"]])
  web(`everything round a question is whole on a narrow phone: ${course}`, { at: `${course}/practice#s-${set}!!1`, ...PHONE, viewport: { width: 360, height: 740 } }, async page => {
    await page.tap('[data-act="pr-start"]');
    await idle(page);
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
