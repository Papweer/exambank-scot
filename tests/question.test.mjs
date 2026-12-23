import { web, visit, until, shows, idle, screen, assert, PHONE } from "./site.mjs";
import * as mupdf from "mupdf";

const SHEET = ".main .sheet";
const layout = page => page.locator(SHEET).first().evaluate(sheet => {
  const s = sheet.getBoundingClientRect();
  return [...sheet.querySelectorAll("text, img, svg, span")].map(el => el.getBoundingClientRect())
    .flatMap(r => [r.left - s.left, r.top - s.top, r.width].map(v => v / s.width));
});
async function same(page, before) {
  const after = await layout(page);
  assert.ok(before.length && after.length === before.length, "the same things drawn");
  const moved = Math.max(...after.map((v, i) => Math.abs(v - before[i])));
  assert.ok(moved < 0.002, `moved by ${moved} of the sheet's width`);
}

// 2024's Question 76, "Describe", 4 marks
web("a question's marking principles are a switch away from its scheme, and an essay's are its grid", { at: "n5-history/question/modern_2024_p1_q76" }, async page => {
  const own = "Candidates can be credited in a number of ways", rule = "The points do not need to be in any particular order";
  await page.click('[data-act="tab"][data-v="scheme"]');
  await shows(page, own, SHEET);
  await idle(page);
  const before = await layout(page);
  await page.click('[data-act="q-rules"][data-v="principles"]');
  await shows(page, rule, SHEET);
  assert.ok(!(await page.locator(SHEET).first().innerText()).replace(/\s+/g, " ").includes(own), "the principles alone");
  await page.click('[data-act="q-rules"][data-v="scheme"]');
  await shows(page, own, SHEET);
  await idle(page);
  await same(page, before);

  // 2026 Paper 1 Question 1, an essay of 22 marks; the marking scheme prints its grid once, before the questions
  await visit(page, "higher-history/question/modern_2026_p2_q1");
  await page.click('[data-act="tab"][data-v="scheme"]');
  await page.click('[data-act="q-rules"][data-v="principles"]');
  await shows(page, "Candidates make a relative overall judgement", SHEET);
  await shows(page, "Candidates provide a narrative response", SHEET);
});

// 2026's Paper 1 Question 1, an essay of 22 marks; the marking scheme prints its grid once, before the questions
for (const [on, size] of [["a laptop", {}], ["a phone", PHONE]]) {
  web(`the switch to marking principles is by the question's tabs and covers no button in Browse's window on ${on}`, { at: "n5-history/browse", ...size }, async page => {
    await page.click('button[data-act="b-open"][data-id="modern_2026_p1_q4"]');
    await page.click('[data-act="b-tab"][data-v="scheme"]');
    await page.locator('[data-act="q-rules"]').first().waitFor();
    const box = s => page.locator(s).locator("visible=true").first().boundingBox();
    const tabs = await box(".b-modal .b-pv-tabs"), rules = await box(".b-modal .q-rules"), acts = await box(".b-modal .b-pv-acts");
    const gap = (a, b) => Math.max(b.x - a.x - a.width, a.x - b.x - b.width, b.y - a.y - a.height, a.y - b.y - b.height);
    assert.ok(Math.abs(gap(tabs, rules) - 8) < 1, `8 px from the tabs, not ${gap(tabs, rules)}`);
    assert.ok(gap(rules, acts) >= 7, `clear of the buttons: ${gap(rules, acts)}`);
    const desk = await box(".b-modal .desk");
    assert.ok(acts.x + acts.width <= desk.x + desk.width, "the buttons are inside the window");
    assert.equal(await page.locator(".b-modal .b-pv-tabs").first().evaluate(e => e.scrollWidth - e.clientWidth), 0, "both tabs are whole");
    await page.click('[data-act="q-rules"][data-v="principles"]');
    await shows(page, "Questions that ask", ".b-modal .sheet");
  });
}

web("the answer to a multiple-choice question is boxed", { at: "higher-physics/question/modern_2026_p1_q1" }, async page => {
  const green = async option => {
    const b = await page.locator(`${SHEET}:visible`).getByText(option, { exact: true }).locator("visible=true").first().boundingBox();
    return (await screen(page)).share({ x: b.x, y: b.y, width: b.width, height: b.height }, ([r, g, b]) => g - r > 8 && g - b > 5);
  };
  assert.equal(await green("45 m"), 0, "no answer shown on the question");
  await page.keyboard.press("m");
  await until(page, () => document.querySelector(".answer-box"));
  assert.ok(await green("45 m") > 0.3, "45 m is boxed");
  assert.ok(await green("90 m") < 0.02, "90 m isn't");
});

web("the questions of a paper follow one another, each with its own marking scheme, and zooming one moves nothing on it", { at: "higher-physics/question/modern_2026_p1_q25" }, async page => {
  await page.click('[data-go="question"][data-arg="modern_2026_p2_q1"]');
  await shows(page, "A shot put competition", SHEET);
  await idle(page);
  const sheet = page.locator(SHEET).first();
  const before = await layout(page), { width } = await sheet.boundingBox();
  await sheet.hover();
  await page.keyboard.down("Control");
  await page.mouse.wheel(0, -200);
  await page.keyboard.up("Control");
  await until(page, w => document.querySelector(".main .sheet").getBoundingClientRect().width > w * 1.2, width);
  await same(page, before);
  await page.click('[data-act="tab"][data-v="scheme"]');
  // (the shot's height: (11 sin 34)² ÷ (2 × 9.8) + 1.9 = 3.86 m)
  await shows(page, "Accept: 4, 3.86, 3.861");
  await page.click('[data-go="question"][data-arg="modern_2026_p2_q2"]');
  await shows(page, "2026 Paper 2 · Question 2");
  await page.goBack();
  await shows(page, "2026 Paper 2 · Question 1");
});

web("sources are beside their question, and neither covers the other", { at: "higher-history/question/modern_2026_p1_q1" }, async page => {
  const at = text => page.getByText(text).locator("visible=true").first().boundingBox();
  const beside = async when => {
    const q = await at("How much do"), a = await at("On 7 October 1290"), b = await at("At Norham, on 10 May 1291");
    assert.ok(q.x + q.width < a.x, `${when}: Source A is right of the question`);
    assert.ok(a.y + a.height < b.y, `${when}: Source B is below Source A`);
    assert.ok(b.x + b.width <= 1400, `${when}: the sources are on the screen`);
  };
  await shows(page, "On 7 October 1290");
  await beside("as opened");
  await page.click('[data-zm="full"]:visible');
  await until(page, () => !document.querySelector('[data-act="course-menu"]').offsetParent || document.fullscreenElement);
  await idle(page);
  await beside("full screen");
});

web("a photograph that helps with the marks is open beside its question, and one that doesn't is in a closed tab", { at: "higher-photography/question/modern_2026_p1_q11" }, async page => {
  const picture = page.locator(".b-sheets-body img:visible"), tab = page.locator('[data-act="side-tab"]:visible');
  await picture.first().waitFor();
  assert.equal(await tab.count(), 0, "nothing to press");
  await page.click('[data-go="question"][data-arg="modern_2026_p1_q12"]');
  await tab.waitFor();
  assert.equal(await picture.count(), 0, "closed until it's asked for");
  await tab.click();
  await picture.first().waitFor();
});

web("a question, its scheme and every tab fit a phone", { at: "higher-physics/question/modern_2026_p2_q1", ...PHONE }, async page => {
  const fits = async when => {
    const s = await page.locator(`${SHEET}:visible`).first().boundingBox();
    assert.ok(s.x >= 0 && s.x + s.width <= 390 && s.width > 300, `${when}: from ${s.x}, ${s.width} px wide`);
  };
  await fits("the question");
  await page.tap('[data-act="tab"][data-v="scheme"]');
  await shows(page, "Expected response");
  await fits("the scheme");
  await page.tap('[data-act="tab"][data-v="details"]');
  await shows(page, "Our Dynamic Universe");

  await visit(page, "higher-history/question/modern_2026_p1_q1");   // (with two sources)
  const tabs = await page.locator('[data-act="tab"]').evaluateAll(l => l.filter(e => e.checkVisibility()).map(e => [e.dataset.v, e.getBoundingClientRect().right, e.closest('[role="tablist"]').getBoundingClientRect().right]));
  assert.deepEqual(tabs.map(([v]) => v), ["question", "scheme", "sheet", "details"]);
  for (const [v, right, end] of tabs) assert.ok(right <= end + 1 && right <= 390, `${v} ends at ${right}, the tabs at ${end}`);
});

web("a printed question is whole, on one A4 page", { at: "higher-physics/question/modern_2026_p2_q1", browser: "chromium" }, async page => {
  const pdf = mupdf.Document.openDocument(await page.pdf({ preferCSSPageSize: true }), "application/pdf");
  assert.equal(pdf.countPages(), 1, "one page");
  const [x0, y0, x1, y1] = pdf.loadPage(0).getBounds();
  assert.ok(Math.abs(x1 - x0 - 595) < 2 && Math.abs(y1 - y0 - 842) < 2, `A4: ${x1 - x0} by ${y1 - y0} pt`);
  const words = pdf.loadPage(0).toStructuredText().asText().replace(/\s+/g, " ");
  for (const part of ["2026 Paper 2", "A shot put competition", "the horizontal component", "Determine the maximum height", "1.52 s after", "You must justify your answer."])
    assert.ok(words.includes(part), `"${part}" is printed`);
  assert.ok(!/Add to paper|Marking scheme|Browse/.test(words), "none of the site's buttons are");
});
