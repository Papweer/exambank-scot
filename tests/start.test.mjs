import { web, shows, gone, until, reload, visit, screen, assert, PHONE } from "./site.mjs";

const brightness = ([r, g, b]) => (r + g + b) / 3;

web("a subject chosen on the first visit is there on the next", { at: "" }, async page => {
  await page.click('[data-act="cp-level"][data-v="higher"]');
  await page.click('[data-act="cp-pick"][data-level="higher"][data-subject="Physics"]:visible');
  await shows(page, "Higher Physics");
  await page.click('[data-go="browse"]:visible');
  await shows(page, "2026 P1 Q1");
  await visit(page, "");
  await shows(page, "Higher Physics", '[data-act="course-menu"]');
  await page.click('[data-go="browse"]:visible');
  await shows(page, "2026 P1 Q1");
  await page.click('[data-act="course-menu"]:visible');
  await page.click('[role="dialog"] [data-act="cp-level"][data-v="n5"]');
  await page.click('[role="dialog"] [data-act="cp-pick"][data-level="n5"][data-subject="Mathematics"]');
  await shows(page, "National 5 Mathematics", '[data-act="course-menu"]');
  await gone(page, '[role="dialog"]');
});

web("a long course name is in full where the bar has room, and never over the page links", { at: "ah-design-and-manufacture/browse" }, async page => {
  const course = page.locator('[data-act="course-menu"]'), browse = page.locator('[data-go="browse"]:visible').first();
  const clear = async width => {
    const a = await course.boundingBox(), b = await browse.boundingBox(), cut = await course.locator(".cname").evaluate(n => n.scrollWidth - n.clientWidth);
    assert.ok(a.x + a.width < b.x && cut <= 0, `at ${width} px, the course ends at ${a.x + a.width}, the links start at ${b.x}, and ${cut} px of the name is cut`);
  };
  await shows(page, "Advanced Higher Design and Manufacture", '[data-act="course-menu"]');
  await clear(1400);
  await page.setViewportSize({ width: 1100, height: 800 });
  await shows(page, "AH D&M", '[data-act="course-menu"]');
  await clear(1100);
});

web("Back returns through the pages you came by", { at: "higher-physics" }, async page => {
  await page.click('[data-go="browse"]:visible');
  await shows(page, "2026 P1 Q1");
  await page.click('[data-go="practice"]:visible');
  await shows(page, "How many");
  await page.goBack();
  await shows(page, "2026 P1 Q1");
  await page.goBack();
  await shows(page, "Find a question");
  await page.goForward();
  await shows(page, "2026 P1 Q1");
});

web("a unit of one topic is one line, which lists its questions", { at: "higher-latin" }, async page => {
  const unit = page.locator('#main a[href$="?topic=TRANS"]');
  assert.equal(await page.getByRole("region", { name: "Topics" }).getByText("Translating").count(), 1, "named once");
  const count = /\d+$/.exec((await unit.innerText()).trim())[0];
  await unit.click();
  await shows(page, `${count} questions`);
  assert.equal(await page.locator("article").first().getByText("Translating", { exact: true }).count(), 2, "on a card, as its section and its unit");
});

web("dark is chosen once, and the page and its words show it after a reload", { at: "higher-physics/browse" }, async page => {
  const heading = page.locator('[data-act="course-menu"]').first();
  const look = async () => {
    const s = await screen(page), b = await heading.boundingBox();
    return { page: brightness(s.rgb(700, 60)), light: s.share(b, c => brightness(c) > 180), dark: s.share(b, c => brightness(c) < 80) };
  };
  const light = await look();
  assert.ok(light.page > 230 && light.light > 0.5 && light.dark > 0.02, `dark words on a light page: ${JSON.stringify(light)}`);
  await page.click('[data-act="theme-menu"]');
  await page.click('[data-act="set-theme"][data-v="dark"]');
  await page.keyboard.press("Escape");
  await reload(page);
  const dark = await look();
  assert.ok(dark.page < 60 && dark.dark > 0.5 && dark.light > 0.02, `light words on a dark page: ${JSON.stringify(dark)}`);
});

web("a larger question size is kept", { at: "higher-physics/question/modern_2026_p1_q1" }, async page => {
  const width = async () => (await page.locator(".main .sheet").first().boundingBox()).width;
  const before = await width();
  await page.click('[data-act="settings"]');
  await page.click('[data-act="zoom"][data-d="1"]');
  await page.click('[data-act="zoom"][data-d="1"]');
  await page.keyboard.press("Escape");
  await until(page, w => document.querySelector(".main .sheet").getBoundingClientRect().width > w * 1.1, before);
  const larger = await width();
  await reload(page);
  assert.ok(Math.abs(await width() - larger) < 1, `${larger} px wide, then ${await width()} after a reload`);
});

web("an address with no question says so where it can be read", { at: "higher-physics/question/modern_2099_p1_q1" }, async page => {
  const toast = page.locator('#toasts [role="status"]');
  await shows(page, "Question not found", "#toasts");
  await shows(page, "664 questions");
  await toast.evaluate(t => Promise.all(t.getAnimations().map(a => a.finished)));
  const box = await toast.boundingBox(), s = await screen(page);
  const back = s.rgb(box.x + box.width / 2, box.y + 4), words = s.share(box, c => Math.abs(brightness(c) - brightness(back)) > 120);
  assert.ok(words > 0.02, `its words stand out from it (${words} of it)`);
});

web("every page fits a phone, and the bar at the foot reaches it", { at: "higher-physics", ...PHONE }, async page => {
  for (const [to, words] of [["browse", "664 questions"], ["practice", "How many"], ["build", "No questions yet"], ["library", "Saved papers"]]) {
    const tab = page.locator(`[data-go="${to}"]:visible`).last();
    const b = await tab.boundingBox();
    assert.ok(b.y > 700 && b.y + b.height <= 800, `${to} is at the foot of the screen (${b.y})`);
    await tab.tap();
    await shows(page, words);
    const over = await page.evaluate(() => [...document.querySelectorAll("#main button, #main a, #main input, #main p, #main h1, #main h2")]
      .filter(e => e.offsetParent && e.getBoundingClientRect().width > 1 && !e.closest('[aria-hidden="true"]'))
      .filter(e => { const r = e.getBoundingClientRect(); return r.left < -1 || r.right > innerWidth + 1; }).map(e => e.textContent.trim().slice(0, 30) || e.outerHTML.slice(0, 80)));
    assert.deepEqual(over, [], `${to}: nothing runs off the side of the screen`);
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth) <= 390, `${to} doesn't scroll sideways`);
  }
});
