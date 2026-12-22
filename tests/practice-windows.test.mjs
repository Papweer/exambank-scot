import { web, until, idle, assert, PHONE } from "./site.mjs";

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
// the Relationships sheet, held by its tab or its title and taken to a point, not let go
async function take(page, [x, y]) {
  const at = await page.locator(".pr-whead").getByText("Relationships").boundingBox();
  await page.mouse.move(at.x + at.width / 2, at.y + at.height / 2);
  await page.mouse.down();
  await page.mouse.move(x, y, { steps: 6 });
}
const inside = (r, across, down = 0.5) => [r.left + (r.right - r.left) * across, r.top + (r.bottom - r.top) * down];

web("a sheet can be dragged to a place of its own and back to a tab, and opens there again", { at: SET, viewport: { width: 1600, height: 900 } }, async page => {
  await page.click('[data-act="pr-start"]');
  await open(page);
  let s = await sheets(page);
  assert.ok(s.rel.shown && !s.data.shown, "the two sheets open as tabs, the last in front");

  await take(page, inside(s.rel, 0.9));
  await page.keyboard.press("Escape");
  await drop(page);
  assert.deepEqual(await sheets(page), s, "Esc leaves the sheets as they were");

  await page.mouse.move(...inside(s.rel, 0.5));
  await page.mouse.wheel(0, 200);
  await until(page, () => [...document.querySelectorAll('.pr-win[aria-label="Relationships sheet"] *')].some(el => el.scrollTop === 200));
  await take(page, inside(s.rel, 0.9));
  assert.deepEqual(await sheets(page), s, "nothing moves until the sheet is let go");
  await drop(page);
  await until(page, () => [...document.querySelectorAll('.pr-win[aria-label="Relationships sheet"] *')].some(el => el.scrollTop === 200));   // (still scrolled as it was)
  s = await sheets(page);
  assert.ok(s.rel.shown && s.data.shown && s.rel.left >= s.data.right, `side by side, Relationships on the right: ${JSON.stringify(s)}`);
  assert.ok((await question(page)).right <= s.data.left, "the question is not covered");

  await page.reload();
  await idle(page);
  await open(page);
  s = await sheets(page);
  assert.ok(s.rel.shown && s.data.shown && s.rel.left >= s.data.right, `side by side again after a reload: ${JSON.stringify(s)}`);

  await take(page, inside(await question(page), 0.5));
  await drop(page);
  s = await sheets(page);
  assert.ok(s.rel.shown && s.data.shown && s.rel.right <= s.data.left, `dropped on the question, it goes next to it: ${JSON.stringify(s)}`);

  await take(page, [s.data.left + 60, s.data.top - 12]);
  await drop(page);
  s = await sheets(page);
  assert.ok(s.rel.shown && !s.data.shown, "dropped on the other's title they are tabs, the one dropped in front");
  assert.deepEqual([s.rel.left, s.rel.right], [s.data.left, s.data.right], "in one place");
});

web("on an iPad with no room for another place, dragging a sheet out changes nothing", { at: SET, viewport: { width: 1180, height: 708 } }, async page => {
  await page.click('[data-act="pr-start"]');
  await open(page);
  const s = await sheets(page), q = await question(page);
  for (const to of [inside(s.rel, 0.9), inside(q, 0.5)]) {
    await take(page, to);
    await drop(page);
    assert.deepEqual([await sheets(page), await question(page)], [s, q], "the sheets and the question stay where they were");
  }
});

web("a tab's own close button closes it alone, and the last one its place", { at: SET, viewport: { width: 1600, height: 900 } }, async page => {
  await page.click('[data-act="pr-start"]');
  await still(page);
  const alone = await question(page), pressed = () => page.evaluate(() => [...document.querySelectorAll('[data-act="pr-sheet"][aria-pressed="true"]')].filter(b => b.checkVisibility()).map(b => b.dataset.v));
  await open(page);
  const s = await sheets(page), close = name => page.click(`.pr-whead [aria-label="Close ${name}"]`);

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

  await close("Relationships");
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

// Where things are in each frame as it was painted, from now until `frames` is called
const film = page => page.evaluate(() => {
  const shot = [], { port1, port2 } = new MessageChannel(), left = el => el ? el.getBoundingClientRect().left : null;
  port1.onmessage = () => {
    shot.push({ page: left(document.querySelector(".pr-spanel .sheet")), win: left(document.querySelector('.pr-win[aria-label="Data sheet"]')), wide: innerWidth });
    if (window.filming) requestAnimationFrame(() => port2.postMessage(0));
  };
  window.filming = true;
  window.frames = () => { window.filming = false; return shot; };
  port2.postMessage(0);
});

web("a sheet slides in and out with the question, from where each was", { at: SET, viewport: { width: 1600, height: 900 } }, async page => {
  await page.click('[data-act="pr-start"]');
  await still(page);
  const press = async () => {
    await film(page);
    await page.click('[data-act="pr-sheet"][data-v="datasheet"]');
    await still(page);
    return page.evaluate(() => window.frames());
  };
  for (const [name, shots] of [["opened", await press()], ["closed", await press()]]) {
    const a = shots[0], b = shots.at(-1), off = a.wide + 8, seen = shots.filter(s => s.win !== null);
    const way = s => (s.page - a.page) / (b.page - a.page), sheet = name === "opened" ? b.win : a.win;
    assert.ok(Math.abs(b.page - a.page) > 100, `${name}: the question has somewhere to go: ${a.page} to ${b.page}`);
    assert.ok(shots.every((s, i) => !i || way(s) >= way(shots[i - 1]) - 0.01), `${name}: the question never goes back: ${shots.map(way)}`);
    assert.ok(shots.some(s => way(s) > 0.01 && way(s) < 0.99), `${name}: the question is seen on its way: ${shots.map(way)}`);
    for (const s of seen) {
      const at = name === "opened" ? off + (sheet - off) * way(s) : sheet + (off - sheet) * way(s);
      assert.ok(Math.abs(s.win - at) < 2, `${name}: the sheet is at ${s.win}, not ${at}, with the question ${way(s)} of its way`);
    }
    assert.ok(name === "opened" ? b.win < a.wide : b.win === null, `${name}: the sheet ends ${b.win}`);
  }
});
