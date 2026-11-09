// The way in: a first visit, the course picker, the start page and its foot, About, addresses the site has no page for,
// history, and the colour schemes from the first frame.
import { web, visit, go, until, assert, ABORTED } from "./site.mjs";

const animated = page => page.evaluate(async () => { await document.fonts.ready; await Promise.all(document.getAnimations().map(a => a.finished)); });

web("a first visit: only a button to choose a subject, the picker over it listing every course level by level, nothing loaded or kept", async page => {
  const fonts = [];
  page.on("request", r => { if (/\/fonts\/sqa-/.test(r.url())) fonts.push(r.url()); });
  await visit(page, "");
  await until(page, () => document.querySelector(".landing [data-act='course-menu']") && document.querySelector(".pop.cp"));
  assert.deepEqual(await page.evaluate(() => {
    const links = [...document.querySelectorAll("#navbar .nb-link")];
    return { course: C, at: location.pathname, linked: !!document.querySelector("#navbar [data-go].nb-link"), greyed: links.length > 0 && links.every(l => l.classList.contains("nb-off")),
             settings: document.querySelector('[data-act="settings"]').disabled, starred: state.starred.size, kept: localStorage.getItem("qb-course") };
  }), { course: null, at: "/", linked: false, greyed: true, settings: true, starred: 0, kept: null });
  const levels = await page.evaluate(() => ({
    shown: [...document.querySelectorAll(".cp-card small")].map(s => s.textContent), counts: LEVELS.map(([, name]) => plural(SITE.courses.filter(c => c.level === name).length, "course")),
    listed: LEVELS.map(([id]) => cpBoxes(id).match(/data-act="cp-pick"/g).length), all: LEVELS.map(([, name]) => SITE.courses.filter(c => c.level === name).length) }));
  assert.deepEqual([levels.shown, levels.listed], [levels.counts, levels.all]);
  assert.deepEqual(await page.$eval("#sitefoot", el => ({ shown: !el.hidden, words: el.textContent.startsWith(SITE_WORDS), about: el.querySelector(".sf-about").getAttribute("href") })),
                   { shown: true, words: true, about: "/about" }, "the start page's foot");
  assert.deepEqual(fonts, [], "the questions' fonts fetched by a page drawing no question");
});

web("the course picker: Choose starred moves no subject, the picker keeps its size from level to level, a pick opens the course's start page", async page => {
  await visit(page, "");
  await until(page, () => document.querySelector(".pop.cp"));
  await animated(page);                                     // (its opening slide over: nothing moves under the measuring)
  const pills = () => page.evaluate(() => [...document.querySelectorAll(".cp-pill")].map(p => { const r = p.getBoundingClientRect(); return [r.x, r.y, r.width].map(Math.round).join(); }).join(" "));
  const was = await pills();
  await page.click('[data-act="cp-star-edit"]');
  assert.ok(await page.$(".cp-pill .cp-star"), "stars to choose");
  assert.equal(await pills(), was);
  await page.click('[data-act="cp-star-edit"]');
  const size = () => page.$eval(".pop.cp", el => `${el.offsetWidth}x${el.offsetHeight}`), sizes = new Set([await size()]);
  for (const lv of await page.evaluate(() => LEVELS.map(([id]) => id))) { await page.click(`.pop [data-act="cp-level"][data-v="${lv}"]`); sizes.add(await size()); }
  assert.equal(sizes.size, 1, [...sizes].join(" "));
  await page.click('.pop [data-act="cp-level"][data-v="n5"]');
  await page.click('.cp-boxes.on .cp-pill[data-act="cp-pick"][data-subject="Biology"]');
  await until(page, () => C?.id === "n5-biology" && document.querySelector(".hm .hm-card"));
  assert.equal(await page.evaluate(() => location.pathname), "/n5-biology/home");
  assert.deepEqual(await page.$eval("#sitefoot", el => ({ words: el.textContent.startsWith(SITE_WORDS), about: el.querySelector(".sf-about").getAttribute("href") === addressOf("about"),
    maker: (a => a.textContent === SITE.maker[0] && a.href === SITE.maker[1] && a.target === "_blank")(el.querySelector(".sf-maker")) })), { words: true, about: true, maker: true });
});

web("pages showing no question carry no wording in their foot; About gives the contact, privacy, the fonts' licences and the reports' credit", { at: "higher-physics/practice" }, async page => {
  const foot = () => page.evaluate(() => [...document.querySelectorAll(".site-foot")].filter(f => !f.hidden).map(f => f.querySelector("p:not(:last-child)")?.textContent || "").join("|"));
  await until(page, () => document.querySelector(".pr-setup"));
  assert.equal(await foot(), "", "Practice's setup");
  await go(page, ["about"], () => document.querySelector(".ab"));
  assert.deepEqual(await page.$eval(".ab", el => ({ contact: el.textContent.includes(SITE.contact), privacy: /Privacy/.test(el.textContent),
    fonts: el.querySelectorAll('a[href^="ui-fonts/"]').length === SITE.fonts.length, reports: /Qualifications Scotland's grade statistics and course reports/.test(el.textContent) })),
    { contact: true, privacy: true, fonts: true, reports: true });
});

web("an address naming no page says so and shows the start page; an unknown question's, Browse; Back and Forward go through them", async (page, { base }) => {
  await page.goto(`${base}higher-physics/nopage`);
  await until(page, () => typeof C !== "undefined" && C && document.querySelector("#toasts .toast"));
  assert.match(await page.textContent("#toasts"), /no page at that address/);
  assert.equal(await page.evaluate(() => location.pathname), "/higher-physics/home");
  await go(page, ["browse"], () => document.querySelector(".card"));
  const id = await page.evaluate(() => C.entries[0].id);
  await go(page, ["question", id], () => document.querySelector(".main .sheet"));
  await page.evaluate(() => { $("#toasts").innerHTML = ""; go("question", "no_such_id"); });
  await until(page, () => state.page === "browse" && document.querySelector("#toasts .toast"));
  assert.match(await page.textContent("#toasts"), /isn't on the site/);
  await page.goBack();
  await until(page, id => state.page === "question" && state.arg === id && document.querySelector(".main .sheet"), id, "the question again");
  await page.goBack();
  await until(page, () => state.page === "browse" && document.querySelector(".card"), null, "Browse again");
  await page.goForward();
  await until(page, id => state.arg === id && document.querySelector(".main .sheet"), id, "the question, forward");
});

web("a scheme chosen is kept; before app.js has run the page is in its scheme's colours (a first visit's as the device's), the words for search engines hidden", { allow: ABORTED }, async (page, { ctx, base, newPage }) => {
  await visit(page, "higher-physics/browse");
  await page.click('[data-act="theme-menu"]');
  await page.click('.th-mitem[data-v="nord"]');
  await page.reload();
  await until(page, () => document.documentElement.dataset.scheme === "nord" && C);
  // (page.html's first script, allowed by the CSP, colours the page and hides the words, shown after 5 s if the app has
  //  not started; once it has, the scheme's own)
  const first = async (p, url) => {
    await p.route(/\/app\.js/, r => r.abort());
    await p.goto(url);
    return p.evaluate(() => { const pre = document.querySelector(".pre"), before = getComputedStyle(pre).visibility;
      pre.getAnimations().forEach(a => a.finish());
      return [getComputedStyle(document.documentElement).backgroundColor, before, getComputedStyle(pre).visibility]; });
  };
  const kept = await first(await newPage(), `${base}higher-physics/home`);
  const device = await ctx.browser().newContext({ colorScheme: "dark" });
  const dark = await first(await device.newPage(), base), ran = await device.newPage();
  await visit(ran, "higher-physics/home");
  const darkWant = await ran.evaluate(() => getComputedStyle(document.body).backgroundColor);
  await device.close();
  const want = await page.evaluate(() => [getComputedStyle(document.body).backgroundColor, !document.documentElement.style.background]);
  assert.deepEqual([kept, dark[0], want[1]], [[want[0], "hidden", "visible"], darkWant, true]);
});

web("square corners keep a scrolling panel's space at its top and foot", { at: "higher-physics/browse" }, async page => {
  const corners = await page.evaluate(() => {
    const at = () => parseFloat(getComputedStyle($("aside.filters")).borderTopWidth), round = at();
    document.documentElement.dataset.corners = "square";
    return { round, square: at() };
  });
  assert.ok(corners.square > 0 && corners.square === corners.round, JSON.stringify(corners));
});
