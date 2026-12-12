// The way in: a first visit, the course picker, the start page and its foot, About, addresses the site has no page for,
// history, and the colour schemes from the first frame.
import { web, visit, go, until, assert, ABORTED } from "./site.mjs";

web("a first visit: the site's start page, the picker as the page listing every course level by level, nothing loaded or kept", async page => {
  const fonts = [];
  page.on("request", r => { if (/\/fonts\/sqa-/.test(r.url())) fonts.push(r.url()); });
  await visit(page, "");
  await until(page, () => document.querySelector(".rt .cp-page .cp-boxes.on"));
  assert.equal(await page.evaluate(() => !!document.querySelector(".pop")), false, "no window over it");
  assert.deepEqual(await page.evaluate(() => {
    const links = [...document.querySelectorAll("#navbar .nb-center .nb-link")];
    return { course: C, at: location.pathname, linked: !!document.querySelector("#navbar [data-go].nb-link"), greyed: links.length > 0 && links.every(l => l.classList.contains("nb-off")),
             settings: document.querySelector('[data-act="settings"]').disabled, starred: state.starred.size, kept: localStorage.getItem("qb-course") };
  }), { course: null, at: "/", linked: false, greyed: true, settings: true, starred: 0, kept: null });
  assert.deepEqual(await page.evaluate(() => LEVELS.map(([id, name]) => [cpBoxes(id).match(/data-act="cp-pick"/g).length, SITE.courses.filter(c => c.level === name).length])).then(l => l.filter(([a, b]) => a !== b)), [], "every course offered");
  assert.deepEqual(await page.$eval("#sitefoot", el => ({ shown: !el.hidden, words: el.textContent.startsWith(SITE_WORDS), about: el.querySelector(".sf-about").getAttribute("href") })),
                   { shown: true, words: true, about: "/about" }, "the start page's foot");
  assert.deepEqual(fonts, [], "the questions' fonts fetched by a page drawing no question");
});

web("the logo leads to the site's start page, the course kept; a course picked there opens its start page, Back returning", { at: "higher-physics/browse" }, async page => {
  await page.click("#navbar .brand");
  await until(page, () => location.pathname === "/" && document.querySelector(".rt .cp-pill[aria-current='true']"));
  assert.equal(await page.evaluate(() => [C.id, document.querySelector(".rt .cp-pill[aria-current='true']").href].join(" ")), `higher-physics ${new URL("/higher-physics", page.url()).href}`);
  await page.click(".rt .cp-pill[aria-current='true']");
  await until(page, () => location.pathname === "/higher-physics" && document.querySelector(".hm-units"));
  await page.goBack();
  await until(page, () => location.pathname === "/" && document.querySelector(".rt .cp-boxes.on"), null, "the start page again");
});

web("on a touch screen a tap on a course still to come shows its bubble by it, in the course window too", { at: "higher-physics/browse", touch: true, viewport: { width: 1180, height: 820 } }, async page => {
  await page.locator('[data-act="course-menu"]:visible').first().click();
  const pill = page.locator(".pop.cp .cp-soon:visible").first();
  await pill.tap({ force: true });                         // (force: aria-disabled is disabled to Playwright, not to a browser)
  assert.deepEqual(await pill.evaluate(p => ({ bubble: getComputedStyle(p, "::after").content !== "none", window: !!document.querySelector(".pop.cp") })), { bubble: true, window: true });
});

web("a page showing no question carries no wording in its foot", { at: "higher-physics/practice" }, async page => {
  await until(page, () => document.querySelector(".pr-setup"));
  assert.equal(await page.evaluate(() => [...document.querySelectorAll(".site-foot")].filter(f => !f.hidden).map(f => f.querySelector("p:not(:last-child)")?.textContent || "").join("|")), "");
});

web("an address naming no page says so and shows the start page; an unknown question's, Browse; Back and Forward go through them", async (page, { base }) => {
  await page.goto(`${base}higher-physics/nopage`);
  await until(page, () => typeof C !== "undefined" && C && document.querySelector("#toasts .toast"));
  assert.equal(await page.evaluate(() => $$("#toasts .toast").length), 1, "said");
  assert.equal(await page.evaluate(() => location.pathname), "/higher-physics");
  await go(page, ["browse"], () => document.querySelector(".card"));
  const id = await page.evaluate(() => C.entries[0].id);
  await go(page, ["question", id], () => document.querySelector(".main .sheet"));
  await page.evaluate(() => { $("#toasts").innerHTML = ""; go("question", "no_such_id"); });
  await until(page, () => state.page === "browse" && document.querySelector("#toasts .toast"));
  assert.equal(await page.evaluate(() => $$("#toasts .toast").length), 1, "said");
  await page.goBack();
  await until(page, id => state.page === "question" && state.arg === id && document.querySelector(".main .sheet"), id, "the question again");
  await page.goBack();
  await until(page, () => state.page === "browse" && document.querySelector(".card"), null, "Browse again");
  await page.goForward();
  await until(page, id => state.arg === id && document.querySelector(".main .sheet"), id, "the question, forward");
});

web("a first visit at an address that is no page (one a search engine guessed from a question's text) moves to / and names / its canonical address, as its HTML does", async (page, { base }) => {
  const raw = await (await fetch(`${base}kg/hr)`)).text();
  assert.equal(raw.match(/<link rel="canonical" href="([^"]*)"/)?.[1], "https://exambank.scot/", "the HTML's");
  await page.goto(`${base}kg/hr)`);
  await until(page, () => location.pathname === "/" && document.querySelector(".rt .cp-page"));
  assert.equal(await page.evaluate(() => document.querySelector('link[rel="canonical"]')?.href), `https://${await page.evaluate(() => SITE.domain)}/`, "the page drawn's");
});

web("a course's start page is at /<course>, its old address sent on there; each topic counts what its link lists in Browse", async (page, { base }) => {
  const answer = await page.goto(`${base}n5-history/home`);
  assert.deepEqual([answer.request().redirectedFrom()?.url(), new URL(answer.url()).pathname], [`${base}n5-history/home`, "/n5-history"]);
  await until(page, () => typeof C !== "undefined" && C?.id === "n5-history" && document.querySelector(".hm-unit a"));
  assert.deepEqual(await page.evaluate(() => $$(".hm-unit a").map(a => {
    const t = new URL(a.href).searchParams.get("topic"), shown = +a.querySelector(".hm-n").textContent;
    B.sel = { topic: new Set([t]) }; const listed = results().length; B.sel = {};
    return [t, shown, listed];
  }).filter(([, shown, listed]) => shown !== listed)), []);
});

web("a start page's topic links are as Browse writes its address, so Browse keeps the address sent (a unit's only topic by the unit)", async (page, { base }) => {
  await page.goto(`${base}ah-health-and-food-technology`);
  await until(page, () => typeof C !== "undefined" && C?.id === "ah-health-and-food-technology" && document.querySelector(".hm-unit a"));
  assert.deepEqual(await page.evaluate(() => $$(".hm-unit a").map(a => new URL(a.href).search).filter(q => choicesAddress(choicesOf(q)) !== q)), []);
});

web("a scheme chosen is kept; before app.js has run the page is in its scheme's colours (a first visit's as the device's), the words for search engines hidden", { allow: ABORTED }, async (page, { ctx, base, newPage }) => {
  await visit(page, "higher-physics/browse");
  await page.click('[data-act="theme-menu"]');
  await page.click('.th-mitem[data-v="nord"]');
  await page.reload();
  await until(page, () => document.documentElement.dataset.scheme === "nord" && C);
  // (page.html's first script, allowed by the CSP, colours the page and hides the words, shown after 5 s if the app has
  //  not started; once it has, the scheme's own); a question's page the same, its template its own (build.py page_template)
  const first = async (p, url) => {
    await p.route(/\/app\.(\w+\.)?js/, r => r.abort());
    await p.goto(url);
    return p.evaluate(() => { const pre = document.querySelector(".pre"), before = getComputedStyle(pre).visibility;
      pre.getAnimations().forEach(a => a.finish());
      return [getComputedStyle(document.documentElement).backgroundColor, before, getComputedStyle(pre).visibility]; });
  };
  const kept = await first(await newPage(), `${base}higher-physics`), question = await first(await newPage(), `${base}higher-physics/question/modern_2019_p1_q20`);
  const device = await ctx.browser().newContext({ colorScheme: "dark" });
  const dark = await first(await device.newPage(), base), ran = await device.newPage();
  await visit(ran, "higher-physics");
  const darkWant = await ran.evaluate(() => getComputedStyle(document.body).backgroundColor);
  await device.close();
  const want = await page.evaluate(() => [getComputedStyle(document.body).backgroundColor, !document.documentElement.style.background]);
  assert.deepEqual([kept, question, dark[0], want[1]], [[want[0], "hidden", "visible"], [want[0], "hidden", "visible"], darkWant, true]);
});

