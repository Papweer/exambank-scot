import { web, until, shows, reload, visit, screen, touches, assert, IPAD } from "./site.mjs";

const CAR = "higher-physics/question/modern_2026_p1_q1";
const SHEET = ".main .sheet";
const blue = ([r, g, b]) => b > 150 && b - r > 80;
const box = page => page.locator(SHEET).first().boundingBox();

// a line drawn by hand between two places on the sheet, each given as shares of its width and height
async function line(page, [x1, y1], [x2, y2]) {
  const s = await box(page), at = (x, y) => [s.x + x * s.width, s.y + y * s.height];
  await page.mouse.move(...at(x1, y1));
  await page.mouse.down();
  await page.mouse.move(...at(x2, y2), { steps: 3 });
  await page.mouse.up();
}
// whether blue ink is on the screen at a place on the sheet (within 2 px)
async function inkAt(page, places) {
  const s = await box(page), shown = await screen(page);
  return places.map(([x, y]) => shown.share({ x: s.x + x * s.width - 2, y: s.y + y * s.height - 2, width: 5, height: 5 }, blue) > 0);
}
const ON = [[0.6, 0.5], [0.7, 0.6], [0.8, 0.7]], OFF = [[0.6, 0.7], [0.8, 0.5]];
const drawn = async (page, when) => assert.deepEqual(await inkAt(page, [...ON, ...OFF]), [true, true, true, false, false], `the line's start, middle and end, and two places off it, ${when}`);

web("a line is drawn under the pen and stays there over zooming, the answer and a reload", { at: CAR }, async page => {
  await page.click('[data-ink="open"]');
  await line(page, ON[0], ON[2]);
  await drawn(page, "as drawn");
  const { width } = await box(page);
  await page.locator(SHEET).first().hover();
  await page.keyboard.down("Control");
  await page.mouse.wheel(0, -200);
  await page.keyboard.up("Control");
  await until(page, w => document.querySelector(".main .sheet").getBoundingClientRect().width > w * 1.2, width);
  await drawn(page, "zoomed in");
  await line(page, [0.6, 0.9], [0.8, 0.9]);
  assert.deepEqual(await inkAt(page, [[0.7, 0.9]]), [true], "a line drawn while zoomed in is under the pen");
  await page.click('[data-act="tab"][data-v="scheme"]');
  await page.click('[data-act="tab"][data-v="question"]');
  await drawn(page, "after the answer");
  await reload(page);
  await drawn(page, "after a reload");
});

web("undo, redo and the rubber take away and bring back only the line meant", { at: CAR }, async page => {
  await page.click('[data-ink="open"]');
  await line(page, [0.6, 0.5], [0.8, 0.5]);
  await line(page, [0.6, 0.8], [0.8, 0.8]);
  const both = () => inkAt(page, [[0.7, 0.5], [0.7, 0.8]]);
  assert.deepEqual(await both(), [true, true], "both lines drawn");
  await page.click('[data-ink="undo"]');
  assert.deepEqual(await both(), [true, false], "undo takes the second line");
  await page.click('[data-ink="redo"]');
  assert.deepEqual(await both(), [true, true], "redo brings it back");
  await page.click('[data-ink="tool"][data-v="erase"]');
  await line(page, [0.7, 0.4], [0.7, 0.6]);
  assert.deepEqual(await both(), [false, true], "the rubber takes the line it crosses");
  await reload(page);
  assert.deepEqual(await both(), [false, true], "the same after a reload");
});

web("a typed note is where you click, and is kept", { at: CAR }, async page => {
  await page.click('[data-ink="open"]');
  await page.click('[data-ink="tool"][data-v="text"]');
  const s = await box(page), x = s.x + 0.6 * s.width, y = s.y + 0.5 * s.height;
  await page.mouse.click(x, y);
  await page.keyboard.type("average speed 7.5");
  await page.click('[data-ink="open"]');
  const note = page.getByText("average speed 7.5"), placed = async when => {
    const b = await note.boundingBox();
    assert.ok(Math.abs(b.x - x) < 12 && y > b.y - 4 && y < b.y + b.height + 4, `${when}: the note is at ${b.x},${b.y}, the click at ${x},${y}`);
  };
  await placed("typed");
  await reload(page);
  await placed("after a reload");
});

web("the words under a highlighter can still be read", { at: CAR }, async page => {
  const s = await box(page), words = { x: s.x + 0.08 * s.width, y: s.y + 0.1 * s.height, width: 0.5 * s.width, height: 0.08 * s.height };
  const dark = async () => (await screen(page)).share(words, ([r, g, b]) => r + g + b < 350);
  const before = await dark();
  assert.ok(before > 0.01, `the question's words are drawn dark (${before})`);
  await page.click('[data-ink="open"]');
  await page.click('[data-ink="tool"][data-v="hl"]');
  await line(page, [0.08, 0.14], [0.58, 0.14]);
  const yellow = (await screen(page)).share(words, ([r, g, b]) => r - b > 60);
  assert.ok(yellow > 0.2, `the highlighter shows (${yellow})`);
  const after = await dark();
  assert.ok(after > before * 0.4, `the words still dark enough to read: ${before}, then ${after}`);
});

web("a drawing shows on the question wherever you browse, and Practice starts clean", { at: CAR }, async page => {
  await page.click('[data-ink="open"]');
  await line(page, ON[0], ON[2]);
  await drawn(page, "as drawn");
  await visit(page, "higher-physics/browse");
  const card = await page.locator('div[data-ink="modern_2026_p1_q1"]').boundingBox();
  assert.ok((await screen(page)).share(card, blue) > 0.0005, "the line is on the question's card");
  await visit(page, "higher-physics/practice#s-A0BApC!!1");
  await page.click('[data-act="pr-start"]');
  await shows(page, "A car is travelling", SHEET);
  assert.deepEqual(await inkAt(page, ON), [false, false, false], "a set starts with nothing drawn");
  await page.click('[data-ink="open"]');
  await line(page, [0.6, 0.8], [0.8, 0.8]);
  assert.deepEqual(await inkAt(page, [[0.7, 0.8]]), [true], "the set's own line");
  await visit(page, CAR);
  await drawn(page, "on the question's page, as before the set");
  assert.deepEqual(await inkAt(page, [[0.7, 0.8]]), [false], "without the set's line");
});

web("a line drawn on a paper stays on its words as answer spaces open and close", { at: "higher-physics/practice#s-ApC!!1" }, async page => {
  await page.click('[data-act="pr-mode"][data-v="paper"]');
  await page.click('[data-act="pr-start"]');
  await page.click('[data-ink="open"]');
  const words = page.getByText("Determine the tension", { exact: false }).first();
  await words.scrollIntoViewIfNeeded();
  const w = await words.boundingBox(), y = w.y + w.height / 2;
  await page.mouse.move(w.x, y);
  await page.mouse.down();
  await page.mouse.move(w.x + 80, y, { steps: 3 });
  await page.mouse.up();
  const under = async () => {
    const b = await words.boundingBox();
    return (await screen(page)).share({ x: b.x, y: b.y + b.height / 2 - 3, width: 80, height: 6 }, blue);
  };
  const open = await under();
  assert.ok(open > 0.15, `drawn on the words (${open})`);
  await page.click('[data-ink="open"]');
  const closed = await under();
  assert.ok(closed > open * 0.8, `still on them with the spaces closed: ${open}, then ${closed}`);
  await reload(page);
  await words.scrollIntoViewIfNeeded();
  const kept = await under();
  assert.ok(kept > open * 0.8, `still on them after a reload: ${open}, then ${kept}`);
});

web("on an iPad one finger draws, and two zoom about where they are", { at: CAR, ...IPAD, browser: "chromium" }, async page => {
  await page.tap('[data-ink="open"]');
  const s = await box(page), at = (x, y) => [s.x + x * s.width, s.y + y * s.height];
  await touches(page, [[at(0.6, 0.5), at(0.8, 0.7)]]);
  await drawn(page, "by a finger");
  const word = page.getByText("The brakes are applied").first(), before = await word.boundingBox();
  const mid = [before.x + 60, before.y + before.height / 2];
  await touches(page, [[[mid[0] - 40, mid[1]], [mid[0] - 80, mid[1]]], [[mid[0] + 40, mid[1]], [mid[0] + 80, mid[1]]]]);
  const after = await word.boundingBox();
  assert.ok(Math.abs(after.width / before.width - 2) < 0.1, `twice the size: ${before.width} to ${after.width}`);
  const under = (mid[1] - after.y) / after.height;
  assert.ok(under > 0 && under < 1, `the line between the fingers is still between them (${under} of its height)`);
  assert.deepEqual(await inkAt(page, [[0.6, 0.5]]), [true], "the line zoomed with the question");
  await page.tap('[data-ink="undo"]');
  assert.deepEqual(await inkAt(page, [[0.6, 0.5]]), [false], "one undo takes the line: the two fingers drew nothing");
});
