import { web, until, idle, assert } from "./site.mjs";

// 2020 Paper 2 Question 2: a written question of one page
const SET = "higher-physics/practice#s-ApC!!1";

const box = (page, sel) => page.locator(sel).evaluate(el => {
  const r = el.getBoundingClientRect();
  return { left: r.left, right: r.right, top: r.top, bottom: r.bottom, shown: getComputedStyle(el).visibility === "visible" };
});
const sheets = async page => ({ data: await box(page, '.pr-win[aria-label="Data sheet"]'), rel: await box(page, '.pr-win[aria-label="Relationships sheet"]') });
const question = page => box(page, ".pr-spanel");

async function open(page) {
  await page.click('[data-act="pr-sheet"][data-v="datasheet"]');
  await page.click('[data-act="pr-sheet"][data-v="relationships"]');
  await until(page, () => document.querySelectorAll(".pr-win .sheet, .pr-win img, .pr-win svg").length);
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
  await page.mouse.up();
  assert.deepEqual(await sheets(page), s, "Esc leaves the sheets as they were");

  await page.mouse.move(...inside(s.rel, 0.5));
  await page.mouse.wheel(0, 200);
  await until(page, () => [...document.querySelectorAll('.pr-win[aria-label="Relationships sheet"] *')].some(el => el.scrollTop === 200));
  await take(page, inside(s.rel, 0.9));
  assert.deepEqual(await sheets(page), s, "nothing moves until the sheet is let go");
  await page.mouse.up();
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
  await page.mouse.up();
  s = await sheets(page);
  assert.ok(s.rel.shown && s.data.shown && s.rel.right <= s.data.left, `dropped on the question, it goes next to it: ${JSON.stringify(s)}`);

  await take(page, [s.data.left + 60, s.data.top - 12]);
  await page.mouse.up();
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
    await page.mouse.up();
    assert.deepEqual([await sheets(page), await question(page)], [s, q], "the sheets and the question stay where they were");
  }
});
