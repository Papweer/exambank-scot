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

const paper = (page, title) => page.locator('[data-lb-open^="paper:"]', { hasText: title });
async function erase(page, title) {
  await paper(page, title).locator('[data-act="lb-menu"]').click();
  await page.click('.pop [data-act="lb-del"]');
  await paper(page, title).waitFor({ state: "detached" });
}
const undo = (page, n) => page.locator(".toast button", { hasText: "Undo" }).nth(n).click();
async function twoPapers(page) {                  // "Waves test", and "Homework" (2 questions, 2 marks) in the builder
  await page.click('[data-act="bd-save"]');
  await visit(page, LIBRARY);
  await visit(page, paperAt("A0BA0C", {}, "Homework"));
  await page.click('[data-act="bd-save"]');
  await page.click('[data-go="library"]:visible');
  await paper(page, "Homework").waitFor();
}

web("Undo brings back the paper it names and changes no other", { at: paperAt(FOUR) }, async page => {
  await twoPapers(page);
  await erase(page, "Homework");
  await paper(page, "Waves test").click();
  await page.click('[role="dialog"] [data-dlg="1"]');
  await shows(page, "4 questions · 25 marks · 8 pages");
  await undo(page, 0);
  await page.click('[data-go="library"]:visible');
  await paper(page, "Homework").waitFor();
  await shows(page, "2 questions · 2 marks");
  assert.match(await paper(page, "Waves test").innerText(), /In the builder/, "the paper opened since is still the one being built");
  await erase(page, "Waves test");
  await erase(page, "Homework");
  await undo(page, 0);
  await paper(page, "Waves test").waitFor();
  assert.equal(await paper(page, "Homework").count(), 0, "the other stays deleted");
  await undo(page, 0);
  await paper(page, "Homework").waitFor();
  await reload(page);
  await shows(page, "4 questions · 25 marks");
  await shows(page, "2 questions · 2 marks");
});

web("a change of course closes a deletion's Undo", { at: paperAt(FOUR) }, async page => {
  await page.click('[data-act="bd-save"]');
  await page.click('[data-go="library"]:visible');
  await erase(page, "Waves test");
  await page.click('[data-act="course-menu"]:visible');
  await page.click('[role="dialog"] [data-act="cp-pick"][data-level="higher"][data-subject="Chemistry"]');
  await shows(page, "Higher Chemistry", '[data-act="course-menu"]');
  assert.equal(await page.locator(".toast button", { hasText: "Undo" }).count(), 0, "no Undo of another course's");
});

web("a deleted question of yours goes back where it was in its paper", { at: paperAt("ApCA1B") }, async page => {
  await page.locator('[role="listitem"][data-id="modern_2020_p2_q2"]').hover();
  await page.click('[data-act="bd-qmenu"][data-id="modern_2020_p2_q2"]');
  await page.click('.pop [data-act="edit"]');
  await page.click('[data-ed="save"]');
  await shows(page, "Your copy has replaced the original", "#toasts");
  await page.click('[data-ed="back"]');
  const order = () => page.locator('[data-act="bd-qmenu"]').evaluateAll(l => l.map(b => b.dataset.id));
  await shows(page, "2 questions · 23 marks");
  await page.click('[data-act="bd-save"]');
  const was = await order();
  await page.click('[data-go="library"]:visible');
  await page.click('[data-act="lb-menu"][data-v^="q:"]');
  await page.click('.pop [data-act="lb-del"]');
  await page.click('[role="dialog"] [data-dlg="1"]');
  await shows(page, "1 question · 14 marks");
  await page.click('[data-act="lb-new"]');
  await page.click('[role="dialog"] [data-dlg="1"]');
  await shows(page, "No questions yet");
  await page.locator(".toast", { hasText: "Deleted" }).locator("button", { hasText: "Undo" }).click();
  await shows(page, "No questions yet");
  await page.click('[data-go="library"]:visible');
  await paper(page, "Waves test").click();
  await shows(page, "2 questions · 23 marks");
  assert.deepEqual(await order(), was, "in its old place");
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
