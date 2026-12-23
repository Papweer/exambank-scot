import { web, visit, until, shows, gone, idle, assert, PHONE } from "./site.mjs";

// 2020 Paper 2 Question 2: a written question of one page
const SET = "higher-physics/practice#s-ApC!!1";

const box = (page, sel) => page.locator(sel).evaluate(el => {
  const r = el.getBoundingClientRect();
  return { left: r.left, right: r.right, top: r.top, bottom: r.bottom, shown: getComputedStyle(el).visibility === "visible" };
});
const sheets = async page => ({ data: await box(page, '.pr-win[aria-label="Data sheet"]'), rel: await box(page, '.pr-win[aria-label="Relationships sheet"]') });
const question = page => box(page, ".pr-spanel");
// lets go of what is dragged, and goes on once nothing moves
const still = async page => { await idle(page); await until(page, () => !document.getAnimations().length); };
const drop = async page => { await page.mouse.up(); await still(page); };

async function open(page) {
  await page.click('[data-act="pr-sheet"][data-v="datasheet"]');
  await page.click('[data-act="pr-sheet"][data-v="relationships"]');
  await until(page, () => document.querySelectorAll(".pr-win .sheet, .pr-win img, .pr-win svg").length);
  await still(page);
}
// a window, held by its tab and taken to a point, not let go
async function take(page, [x, y], name = "Relationships") {
  const at = await page.locator(".pr-whead").getByText(name).boundingBox();
  await page.mouse.move(at.x + at.width / 2, at.y + at.height / 2);
  await page.mouse.down();
  await page.mouse.move(x, y, { steps: 6 });
}
const win = (page, name) => box(page, `.pr-win[aria-label="${name}"]`);
const inOrder = (...boxes) => boxes.every((b, i) => b.shown && (!i || boxes[i - 1].right <= b.left));
const inside = (r, across, down = 0.5) => [r.left + (r.right - r.left) * across, r.top + (r.bottom - r.top) * down];

web("a sheet can be dragged to a place of its own and back to a tab, and opens there again", { at: SET, viewport: { width: 1600, height: 900 } }, async page => {
  await page.click('[data-act="pr-start"]');
  await open(page);
  let s = await sheets(page);
  assert.ok(s.rel.shown && !s.data.shown, "the two sheets open as tabs, the last in front");

  await take(page, inside(s.rel, 0.9));
  await still(page);
  const held = await sheets(page), asked = await question(page);
  assert.ok(inOrder(asked, held.data, held.rel), `held over a place, the rest has made room for it: ${JSON.stringify([asked, held])}`);
  await page.keyboard.press("Escape");
  await drop(page);
  assert.deepEqual(await sheets(page), s, "Esc leaves the sheets as they were");

  await page.mouse.move(...inside(s.rel, 0.5));
  await page.mouse.wheel(0, 200);
  await until(page, () => [...document.querySelectorAll('.pr-win[aria-label="Relationships sheet"] *')].some(el => el.scrollTop === 200));
  await take(page, inside(s.rel, 0.9));
  await drop(page);
  await until(page, () => [...document.querySelectorAll('.pr-win[aria-label="Relationships sheet"] *')].some(el => el.scrollTop === 200));   // (still scrolled as it was)
  s = await sheets(page);
  assert.deepEqual([s, await question(page)], [held, asked], "let go, everything is where it was shown");

  await page.reload();
  await idle(page);
  await open(page);
  s = await sheets(page);
  assert.ok(s.rel.shown && s.data.shown && s.rel.left >= s.data.right, `side by side again after a reload: ${JSON.stringify(s)}`);

  await take(page, inside(await question(page), 0.75));
  await drop(page);
  s = await sheets(page);
  assert.ok(s.rel.shown && s.data.shown && s.rel.right <= s.data.left, `dropped on the question's right half, it goes next to it: ${JSON.stringify(s)}`);

  await take(page, inside(s.data, 0.5));
  await still(page);
  assert.ok((await sheets(page)).rel.shown && !(await sheets(page)).data.shown, "held over the middle of the other, it is a tab in front of it");
  await page.mouse.move(...inside(s.rel, 0.5));
  await still(page);
  assert.deepEqual(await sheets(page), s, "taken back over its own place, all is as it was");
  await page.mouse.move(s.data.left + 60, s.data.top - 12, { steps: 3 });
  await drop(page);
  s = await sheets(page);
  assert.ok(s.rel.shown && !s.data.shown, "dropped on the other's title they are tabs, the one dropped in front");
  assert.deepEqual([s.rel.left, s.rel.right], [s.data.left, s.data.right], "in one place");
});

web("a sheet and the marking scheme can go to the left of the question, and open there again", { at: SET, viewport: { width: 1600, height: 900 } }, async page => {
  const all = async () => [await win(page, "Data sheet"), await win(page, "Marking scheme"), await question(page)];
  const start = async () => { await page.click('[data-act="pr-sheet"][data-v="datasheet"]'); await still(page); };
  await page.click('[data-act="pr-start"]');
  await start();
  const right = await win(page, "Data sheet"), before = await question(page);
  assert.ok(inOrder(before, right), "a sheet opens on the right");

  await take(page, inside(before, 0.25), "Data");
  const mark = await box(page, ".pr-drop");
  await drop(page);
  let data = await win(page, "Data sheet"), q = await question(page);
  assert.ok(inOrder(data, q), `open alone, it goes to the question's left: ${JSON.stringify([data, q])}`);
  assert.ok(Math.abs(mark.left - data.left) < 2 && Math.abs(mark.right - data.right) < 2, `where the outline was: ${JSON.stringify([mark, data])}`);
  assert.ok(Math.abs(data.left - before.left) < 2 && Math.abs(q.right - right.right) < 2, "the two fill the page as before");

  await page.click('[data-act="pr-scheme"]');
  await still(page);
  let [d, ms, now] = await all();
  assert.ok(inOrder(d, now, ms), `the scheme opens on the right, the question between: ${JSON.stringify([d, now, ms])}`);

  await take(page, inside(now, 0.25), "Marking scheme");
  await drop(page);
  assert.ok(inOrder(...await all()), `the scheme goes to the left too, next to the question: ${JSON.stringify(await all())}`);

  await page.reload();
  await idle(page);
  await start();
  if (!await page.locator('.pr-win[aria-label="Marking scheme"]').count()) await page.click('[data-act="pr-scheme"]');
  await still(page);
  assert.ok(inOrder(...await all()), `both on the left again after a reload: ${JSON.stringify(await all())}`);

  await take(page, inside(await question(page), 0.75), "Data");
  await drop(page);
  [d, ms, now] = await all();
  assert.ok(inOrder(ms, now, d), `and the sheet back to the right: ${JSON.stringify([ms, now, d])}`);
});

web("on an iPad the marking scheme joins a sheet on the left, and one tab takes both across", { at: SET, viewport: { width: 1180, height: 708 } }, async page => {
  await page.click('[data-act="pr-start"]');
  await page.click('[data-act="pr-sheet"][data-v="datasheet"]');
  await still(page);
  await take(page, inside(await question(page), 0.25), "Data");
  await drop(page);
  const data = await win(page, "Data sheet"), q = await question(page);
  assert.ok(inOrder(data, q), "the sheet is on the left");

  await page.click('[data-act="pr-scheme"]');
  await still(page);
  const ms = await win(page, "Marking scheme");
  assert.ok(ms.shown && !(await win(page, "Data sheet")).shown, "the scheme is a tab in front of it");
  assert.ok(Math.abs(ms.left - data.left) < 2, "in its place");
  assert.ok(Math.abs((await question(page)).right - q.right) < 2 && inOrder(ms, await question(page)), "the question still on the right");
  const draw = await box(page, ".ink-anchor .btn, .ink-anchor button"), at = await question(page);
  assert.ok(draw.left >= at.left && draw.right <= at.right, `the Draw button is on the question: ${JSON.stringify([draw, at])}`);
  await page.keyboard.press("ArrowDown");
  await until(page, () => document.querySelector(".pr-spanel .zm-view").scrollTop > 0);   // (the arrows scroll the question, not what is left of it)

  await take(page, inside(await question(page), 0.75), "Data");
  const mark = await box(page, ".pr-drop");
  await drop(page);
  const [a, b] = [await win(page, "Data sheet"), await win(page, "Marking scheme")];
  assert.ok(inOrder(await question(page), a), `both are on the right: ${JSON.stringify([a, b])}`);
  assert.ok(a.left === b.left && !b.shown, "as tabs still, the one dragged in front");
  assert.ok(Math.abs(mark.left - a.left) < 2 && Math.abs(mark.right - a.right) < 2, "where the outline was");
});

web("on an iPad with no room for another place, dragging a sheet out changes nothing", { at: SET, viewport: { width: 1180, height: 708 } }, async page => {
  await page.click('[data-act="pr-start"]');
  await open(page);
  const s = await sheets(page), q = await question(page);
  for (const to of [inside(s.rel, 0.9), inside(q, 0.75)]) {
    await take(page, to);
    await drop(page);
    assert.deepEqual([await sheets(page), await question(page)], [s, q], "the sheets and the question stay where they were");
  }
});

web("a tab's own close button shows in front or under the pointer, and closes it alone", { at: SET, viewport: { width: 1600, height: 900 } }, async page => {
  await page.click('[data-act="pr-start"]');
  await still(page);
  const alone = await question(page), pressed = () => page.evaluate(() => [...document.querySelectorAll('[data-act="pr-sheet"][aria-pressed="true"]')].filter(b => b.checkVisibility()).map(b => b.dataset.v));
  await open(page);
  const s = await sheets(page), close = name => page.click(`.pr-whead [aria-label="Close ${name}"]`);
  const tabs = () => page.locator(".pr-wtab").evaluateAll(l => l.map(t => [t.dataset.v, t.getBoundingClientRect().left, t.getBoundingClientRect().right]));
  const closes = () => page.locator('[data-act="pr-close"]').evaluateAll(l => l.filter(b => b.checkVisibility({ visibilityProperty: true, opacityProperty: true })).map(b => b.dataset.v));
  await page.mouse.move(400, 600);
  assert.deepEqual(await closes(), ["relationships"], "only the one in front has its button");
  const spare = await page.locator('[data-act="pr-tab"][data-v="datasheet"] > span').evaluate(n => n.closest(".pr-wtab").getBoundingClientRect().right - n.getBoundingClientRect().right);
  assert.ok(spare < 14, `no room left for it on the other: ${spare}px after its name`);
  const placed = await tabs();
  await page.hover('[data-act="pr-tab"][data-v="datasheet"]');
  assert.deepEqual((await closes()).sort(), ["datasheet", "relationships"], "and the one under the pointer");
  assert.deepEqual(await tabs(), placed, "no tab moves as it shows");

  await close("Data");
  await still(page);
  assert.deepEqual(await pressed(), ["relationships"], "the tab behind is closed, the one in front left open");
  assert.deepEqual(await box(page, '.pr-win[aria-label="Relationships sheet"]'), s.rel, "and where it was");

  await page.click('[data-act="pr-sheet"][data-v="datasheet"]');
  await still(page);
  await close("Data");
  await still(page);
  assert.deepEqual(await pressed(), ["relationships"]);
  assert.ok((await box(page, '.pr-win[aria-label="Relationships sheet"]')).shown, "the one in front closed, the other comes forward");

  await page.click('[data-act="pr-sheet"][data-v="datasheet"]');
  await still(page);
  await page.mouse.move(400, 600);
  await page.keyboard.press("Tab");
  await page.focus('[data-act="pr-tab"][data-v="relationships"]');
  await page.keyboard.press("Tab");
  await page.keyboard.press("Enter");
  await still(page);
  assert.deepEqual(await pressed(), ["datasheet"], "one behind closed from the keyboard");

  await page.click('[data-act="pr-close"]');
  await still(page);
  assert.deepEqual(await pressed(), []);
  assert.deepEqual(await question(page), alone, "the question has the page to itself again");
});

web("on a phone one Close goes back to the question from every window", { at: SET, ...PHONE }, async page => {
  await page.tap('[data-act="pr-start"]');
  await still(page);
  await page.tap('[data-act="pr-scheme"]');
  await page.tap('.pr-onefoot [data-act="pr-sheet"]');
  await still(page);
  assert.ok(!(await question(page)).shown, "the windows are in the question's place");
  await page.tap('.pr-whead [aria-label="Close"]');
  await still(page);
  assert.ok((await question(page)).shown, "the question is back");
  assert.equal(await page.locator(".pr-win").count(), 0, "with nothing left open");
});

// Higher French 2026 Reading Questions 1 and 2, on one passage
web("on a phone a question opens on itself, and its passage a tap away keeps its place", { at: "higher-french/practice#s-A0BA0C!!1", ...PHONE }, async page => {
  const next = dir => page.locator(`.pr-onefoot [data-act="pr-go"][data-dir="${dir}"]`).tap(), flip = () => page.tap('.pr-onefoot [data-act="pr-sheet"]');
  const read = () => page.locator(".pr-win .zm-view").evaluate(el => el.scrollTop);
  await page.tap('[data-act="pr-start"]');
  await still(page);
  assert.ok((await question(page)).shown, "the set starts on the question, not its passage");
  await flip();
  await until(page, () => (v => v && v.scrollHeight > v.clientHeight + 40)(document.querySelector(".pr-win .zm-view")));
  await still(page);
  assert.ok(!(await question(page)).shown, "the passage is in the question's place");
  await page.mouse.move(195, 400);
  await page.mouse.wheel(0, 40);
  await until(page, () => document.querySelector(".pr-win .zm-view").scrollTop === 40);
  await flip();
  await still(page);
  assert.ok((await question(page)).shown, "the same button goes back to the question");
  await flip();
  await still(page);
  assert.equal(await read(), 40, "the passage is where it was left");
  await next(1);
  await still(page);
  assert.ok((await question(page)).shown, "the next question opens on itself too");
  await page.tap('[data-act="pr-scheme"]');
  await still(page);
  assert.ok(!(await question(page)).shown, "the marking scheme is in the question's place");
  await next(-1);
  await still(page);
  await next(1);
  await still(page);
  assert.ok((await question(page)).shown, "and so does one whose marking scheme was seen");
});

// Where things are in each frame as it was painted, from now until `frames` is called
const film = page => page.evaluate(() => {
  const shot = [], { port1, port2 } = new MessageChannel(), left = el => el ? el.getBoundingClientRect().left : null, sheet = () => document.querySelector('.pr-win[aria-label="Data sheet"]');
  port1.onmessage = () => {
    shot.push({ page: left(document.querySelector(".pr-spanel .sheet")), win: left(sheet()), winWide: sheet()?.offsetWidth, wide: innerWidth });
    if (window.filming) requestAnimationFrame(() => port2.postMessage(0));
  };
  window.filming = true;
  window.frames = () => { window.filming = false; return shot; };
  port2.postMessage(0);
});

for (const side of ["right", "left"])
  web(`a sheet on the ${side} slides in and out with the question, from where each was`, { at: SET, viewport: { width: 1600, height: 900 } }, async page => {
    await page.click('[data-act="pr-start"]');
    await still(page);
    const press = async () => {
      await film(page);
      await page.click('[data-act="pr-sheet"][data-v="datasheet"]');
      await still(page);
      return page.evaluate(() => window.frames());
    };
    if (side === "left") {
      await press();
      await take(page, inside(await question(page), 0.25), "Data");
      await drop(page);
      await press();
    }
    for (const [name, shots] of [["opened", await press()], ["closed", await press()]]) {
      const a = shots[0], b = shots.at(-1), seen = shots.filter(s => s.win !== null), off = side === "right" ? a.wide + 8 : -8 - seen[0].winWide;
      const way = s => (s.page - a.page) / (b.page - a.page), sheet = name === "opened" ? b.win : a.win;
      assert.ok(Math.abs(b.page - a.page) > 100, `${name}: the question has somewhere to go: ${a.page} to ${b.page}`);
      assert.ok(shots.every((s, i) => !i || way(s) >= way(shots[i - 1]) - 0.01), `${name}: the question never goes back: ${shots.map(way)}`);
      assert.ok(shots.some(s => way(s) > 0.01 && way(s) < 0.99), `${name}: the question is seen on its way: ${shots.map(way)}`);
      for (const s of seen) {
        const at = name === "opened" ? off + (sheet - off) * way(s) : sheet + (off - sheet) * way(s);
        assert.ok(Math.abs(s.win - at) < 2, `${name}: the sheet is at ${s.win}, not ${at}, with the question ${way(s)} of its way`);
      }
      assert.ok(name === "opened" ? b.win >= 0 && b.win < a.wide : b.win === null, `${name}: the sheet ends ${b.win}`);
    }
  });

// 2025 Paper 1 Questions 18 ("How fully", 10 marks) and 17 ("Explain the reasons", 8 marks), each marked by its type's
// principles as well as its own scheme
web("the marking principles are a tab beside the marking scheme, the marks under both", { at: "higher-history/practice#s-~modern_2025_p1_q18~modern_2025_p1_q17!!1" }, async page => {
  const front = ".pr-win:not(.behind)", tab = v => `[data-act="pr-tab"][data-v="${v}"]`, bar = '[data-act="pr-pmark"][data-v="7"]';
  await page.click('[data-act="pr-start"]');
  await page.click('[data-act="pr-scheme"]');
  await shows(page, "Candidates can gain marks in a number of ways", front);
  await still(page);
  const scheme = await box(page, `${front} .sheet`);
  await page.click(tab("mp"));
  await shows(page, "make a judgement about the extent", front);
  await page.click(bar);
  await page.click(tab("ms"));
  await shows(page, "Candidates can gain marks in a number of ways", front);
  await page.waitForSelector(`${bar}[aria-pressed="true"]`);
  await still(page);
  assert.deepEqual(await box(page, `${front} .sheet`), scheme, "the scheme is as it was");
  await page.click(tab("mp"));
  await page.keyboard.press("ArrowRight");
  await page.click('[data-act="pr-scheme"]');
  await shows(page, "Award", front);
  await page.click(tab("mp"));
  await shows(page, "make a number of points that make the issue plain", front);
  await page.click('[data-act="pr-scheme"]');
  await gone(page, ".pr-win");
});

// 2026 Directed writing, whose grid is all its scheme
web("a question marked by its grid alone has it in the marking scheme's tab", { at: "higher-french/practice#s-~modern_2026_p2_q1!!1" }, async page => {
  await page.click('[data-act="pr-start"]');
  await page.click('[data-act="pr-scheme"]');
  await shows(page, "Candidates must address each of the six related bullet points", ".pr-win");
  assert.equal(await page.locator('[data-act="pr-tab"]').count(), 1, "one tab");
});

// 2026 Questions 2, 3, 7 and 8: two parts of Section 1, each with its Sources A and B, then its Source C
web("a paper's sources are told apart by the questions they are for", { at: "n5-history/practice#s-~modern_2026_p1_q2~modern_2026_p1_q3~modern_2026_p1_q7~modern_2026_p1_q8!!p" }, async page => {
  const names = () => page.locator('.pr-whead [role="tab"]').allInnerTexts();
  await page.click('[data-act="pr-start"]');
  await page.click('[data-act="pr-sheet"][data-v="sides"]');
  await shows(page, "Q4 Source C", ".pr-whead");
  assert.deepEqual(await names(), ["Q1 Sources A and B", "Q2 Source C", "Q3 Sources A and B", "Q4 Source C"]);
  await visit(page, "higher-french/practice#s-~modern_2026_p1_q1~modern_2026_p1_q2~modern_2026_p1_q3~modern_2025_p1_q1!!p");
  await page.click('[data-act="pr-start"]');
  await page.click('[data-act="pr-sheet"][data-v="sides"]');
  await shows(page, "Q4 Passage", ".pr-whead");
  assert.deepEqual(await names(), ["Q1–3 Passage", "Q4 Passage"], "a passage several questions share");
});

const finish = async page => { await page.click('[data-act="pr-finish"]'); await page.click('[data-dlg="1"]'); await page.waitForSelector(".pr-msdesk .sheet"); };

// 2026 Questions 2, 3 and 7: Sources A and B, then Source C, then the next part's Sources A and B
web("a paper's sources can be read as it is marked, and stay open or closed from question to question", { at: "n5-history/practice#s-~modern_2026_p1_q2~modern_2026_p1_q3~modern_2026_p1_q7!!p" }, async page => {
  const names = () => page.locator('.pr-whead [role="tab"]').allInnerTexts(), sources = '[data-act="pr-sheet"][data-v="sides"]';
  const sourceTabs = async () => (await names()).filter(n => /Source/.test(n));
  await page.click('[data-act="pr-start"]');
  await page.click(sources);
  await shows(page, "Q3 Sources A and B", ".pr-whead");
  await finish(page);
  await still(page);
  assert.deepEqual(await sourceTabs(), [], "the marking starts with the sources closed");
  await page.click(sources);
  await shows(page, "Sources A and B", ".pr-whead");
  await page.waitForSelector(".pr-win .src-desk .sheet");
  await still(page);
  assert.deepEqual(await sourceTabs(), ["Sources A and B"], "the sources of the question being marked, and no others");
  assert.ok((await names()).includes("Marking scheme"), "the marking scheme is still there");
  await page.keyboard.press("ArrowRight");
  await shows(page, "Source C", ".pr-whead");
  assert.deepEqual(await sourceTabs(), ["Source C"], "the next question's open in their place");
  await page.click(sources);
  await still(page);
  assert.deepEqual(await sourceTabs(), [], "the button closes them");
  await page.keyboard.press("ArrowRight");
  await still(page);
  assert.deepEqual(await sourceTabs(), [], "closed, they stay closed");
});

web("on a phone a paper's passage is a tap away as it is marked, and another goes back to the scheme", { at: "higher-french/practice#s-~modern_2026_p1_q1~modern_2026_p1_q2!!p", ...PHONE }, async page => {
  const scheme = () => box(page, '.pr-win[aria-label="Marking scheme"]'), flip = () => page.tap('.pr-onefoot [data-act="pr-sheet"]');
  await page.tap('[data-act="pr-start"]');
  await finish(page);
  await still(page);
  assert.ok((await scheme()).shown, "the marking starts on the scheme");
  await flip();
  await page.waitForSelector(".pr-win .src-desk .sheet");
  await still(page);
  assert.ok(!(await scheme()).shown, "the passage is in the scheme's place");
  await flip();
  await still(page);
  assert.ok((await scheme()).shown, "the same button goes back to the scheme");
});

web("on an iPad each question of a paper is marked with its scheme in front, its sources a tab beside it", { at: "n5-history/practice#s-~modern_2026_p1_q2~modern_2026_p1_q3!!p", viewport: { width: 1180, height: 708 } }, async page => {
  const front = () => page.locator('.pr-whead [aria-selected="true"]').innerText();
  await page.click('[data-act="pr-start"]');
  await finish(page);
  await page.click('[data-act="pr-sheet"][data-v="sides"]');
  await still(page);
  assert.equal(await front(), "Sources A and B", "the sources come to the front when asked for");
  await page.keyboard.press("ArrowRight");
  await shows(page, "Source C", ".pr-whead");
  assert.equal(await front(), "Marking scheme", "the next question starts on its scheme");
});

// 2026 Questions 1 to 3, about one passage
web("a paper's passage is not highlighted while it is answered, and only for its question as it is marked", { at: "higher-french/practice#s-~modern_2026_p1_q1~modern_2026_p1_q2~modern_2026_p1_q3!!p" }, async page => {
  const sources = '[data-act="pr-sheet"][data-v="sides"]';
  const marked = () => page.locator(".pr-win:not(.behind) .ln-mark").evaluateAll(els => els.map(el => { const r = el.getBoundingClientRect(), v = el.closest(".zm-view, .pr-scroll").getBoundingClientRect(); return { top: el.style.top, seen: r.height > 0 && r.top >= v.top && r.top < v.bottom }; }));
  await page.click('[data-act="pr-start"]');
  await page.click(sources);
  await page.waitForSelector(".pr-win .src-desk .sheet");
  await still(page);
  assert.deepEqual(await marked(), [], "nothing is highlighted in the paper");
  await finish(page);
  await page.click(sources);
  await page.waitForSelector(".pr-win .ln-mark");
  await still(page);
  const first = await marked();
  await page.keyboard.press("ArrowRight");
  await page.click('[data-act="pr-tab"][data-v^="src:"]');
  await until(page, was => (m => m && m.style.top !== was)(document.querySelector(".pr-win:not(.behind) .ln-mark")), first[0].top);
  await still(page);
  const second = await marked();
  assert.ok(first[0].seen && second[0].seen, `each question's lines are in view: ${JSON.stringify([first, second])}`);
  assert.ok(!second.some(m => first.some(f => f.top === m.top)), "Question 1's lines are not highlighted for Question 2");
});

// 2026 Paper 1 Question 3, about lines half way down the third page of its text
web("a prescribed text opens at the lines asked about, however slowly its pages load", { at: "higher-latin/practice#s-~modern_2026_p1_q3!!1" }, async page => {
  let load;
  const held = new Promise(done => { load = done; });
  await page.route("**/*", async route => { if (route.request().resourceType() === "image") await held; await route.continue(); });
  await page.click('[data-act="pr-start"]');
  await page.waitForSelector(".pr-win .ln-mark", { state: "attached" });
  load();
  await still(page);
  await until(page, () => document.querySelector(".pr-win .ln-mark").parentElement.querySelector("img").naturalWidth);
  const [mark, view] = [await box(page, ".pr-win .ln-mark"), await box(page, ".pr-win .zm-view")];
  assert.ok(mark.top >= view.top && mark.bottom <= view.bottom, `the lines are at ${mark.top} to ${mark.bottom}, the text's window at ${view.top} to ${view.bottom}`);
});

web("a question's heading is on one line beside its marking scheme", { at: "higher-french/practice#s-~modern_2026_p2_q1!!1", viewport: { width: 1366, height: 768 } }, async page => {
  await page.click('[data-act="pr-start"]');
  await page.click('[data-act="pr-scheme"]');
  await shows(page, "Candidates must address each of the six related bullet points", ".pr-win");
  await still(page);
  const lines = await page.locator(".pr-qtitle h2").evaluate(h => { const r = document.createRange(); r.selectNodeContents(h); return new Set([...r.getClientRects()].filter(b => b.width).map(b => Math.round(b.top))).size; });
  assert.equal(lines, 1, `the heading is on ${lines} lines`);
});
