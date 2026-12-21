import { web, visit, reload, shows, gone, until, download, paperAt, assert } from "./site.mjs";

const LIBRARY = "higher-physics/library";
const FOUR = "A0BA0CApCA1B";                      // 4 questions, 25 marks
const CAR = "higher-physics/question/modern_2026_p1_q1";
const choose = (page, act) => page.click('[data-act="lb-menu"][data-v^="paper:"]').then(() => page.click(`.pop [data-act="${act}"]`));

web("a saved paper is reopened as it was, after another is started", { at: paperAt(FOUR, {}, "Untitled paper") }, async page => {
  await page.click('[data-act="bd-rename"]');
  await page.fill("#dlg-name", "Prelim one");
  await page.click('[data-dlg="1"]');
  await page.click('[data-act="bd-save"]');
  await page.click('[data-act="bd-new"]');
  await shows(page, "No questions yet");
  await reload(page);
  await page.click('[data-go="library"]:visible');
  await shows(page, "Prelim one");
  await shows(page, "4 questions · 25 marks");
  await choose(page, "bd-open");
  await shows(page, "4 questions · 25 marks · 8 pages");
  await shows(page, "Prelim one");
});

web("a deleted paper comes back with Undo, and stays deleted without it", { at: paperAt(FOUR) }, async page => {
  await page.click('[data-act="bd-save"]');
  await page.click('[data-act="bd-new"]');
  await visit(page, LIBRARY);
  await shows(page, "Waves test");
  await choose(page, "lb-del");
  await gone(page, '[data-act="lb-menu"]');
  await page.locator(".toast button", { hasText: "Undo" }).last().click();
  await shows(page, "Waves test");
  await choose(page, "lb-del");
  await gone(page, '[data-act="lb-menu"]');
  await reload(page);
  await shows(page, "No saved papers yet");
});

web("a backup brings papers and drawings to another browser", { at: paperAt(FOUR) }, async (page, { elsewhere }) => {
  await page.click('[data-act="bd-save"]');
  await visit(page, CAR);
  await page.click('[data-ink="open"]');
  const s = await page.locator(".main .sheet").first().boundingBox();
  await page.mouse.move(s.x + s.width * 0.6, s.y + s.height * 0.5);
  await page.mouse.down();
  await page.mouse.move(s.x + s.width * 0.8, s.y + s.height * 0.7, { steps: 3 });
  await page.mouse.up();
  const drawing = async p => {
    await until(p, () => document.querySelector(".main .ink path"));
    return p.locator(".main .ink path").evaluateAll(l => l.flatMap(e => e.getAttribute("d").match(/[\d.]+/g).map(Number)));
  };
  const drawn = await drawing(page);
  await visit(page, LIBRARY);
  const { path } = await download(page, () => page.click('[data-act="lb-backup"]'));

  const other = await elsewhere();
  await visit(other, LIBRARY);
  const [chooser] = await Promise.all([other.waitForEvent("filechooser"), other.click('[data-act="lb-import"]')]);
  await chooser.setFiles(path);
  await shows(other, "Waves test");
  await reload(other);
  await shows(other, "4 questions · 25 marks");
  await visit(other, CAR);
  const brought = await drawing(other);
  assert.ok(brought.length === drawn.length && brought.every((v, i) => Math.abs(v - drawn[i]) < 0.1), `the same drawing on the same question (${brought}, was ${drawn})`);
});

web("a backup can be taken with only a paper saved", { at: paperAt(FOUR) }, async page => {
  await visit(page, LIBRARY);
  assert.ok(await page.locator('[data-act="lb-backup"]').isDisabled(), "nothing to back up yet");
  await page.goBack();
  await page.click('[data-act="bd-save"]');
  await page.click('[data-go="library"]:visible');
  await until(page, () => !document.querySelector('[data-act="lb-backup"]').disabled);
});
