import { web, visit, reload, shows, gone, until, idle, screen, touches, paperAt, assert, IPAD } from "./site.mjs";

const TRAIN = "modern_2020_p2_q2";                // (a) 4 marks, (b)(i) 3, (b)(ii) 2; the text's last line is about friction
const CAR = "modern_2026_p1_q1";                  // multiple choice, answer A
const STILL = { context: { reducedMotion: "reduce" } };   // no smooth scrolling, so that a place found is where it stays
const edit = id => `higher-physics/edit/${id}`, question = id => `higher-physics/question/${id}`;
const QUESTION = ".main .sheet:visible", STEM = '.ed-block[data-key="stem"]';
const part = k => `.ed-block[data-key="${k}"]`;
const PANEL = ".ea-side", topicOf = k => `[data-dt-act="topic"][data-k="${k}"]`;
const FRICTION = "The effects of friction can be ignored.";

// the words drawn in what `sel` finds, each with its box in shares of its own sheet's width
const words = (page, sel) => page.locator(sel).evaluateAll(sheets => sheets.flatMap(sheet => {
  const s = (sheet.querySelector(".ed-sheet") || sheet).getBoundingClientRect();
  return [...sheet.querySelectorAll(".run")].filter(e => e.textContent.trim()).map(e => {
    const r = e.getBoundingClientRect();
    return { text: e.textContent, x: (r.left - s.left) / s.width, y: (r.top - s.top) / s.width, right: (r.right - s.left) / s.width, foot: (r.bottom - s.top) / s.width };
  });
}));
const all = list => list.map(w => w.text).join("").replace(/\s+/g, " ");
// every word of `before`, but those `but` matches, is in the same place in `after`
function still(before, after, but = /^$/) {
  for (const w of before.filter(w => !but.test(w.text))) {
    const same = after.find(o => o.text === w.text && Math.abs(o.x - w.x) < 0.002 && Math.abs(o.y - w.y) < 0.002);
    assert.ok(same, `"${w.text}" stayed at ${w.x.toFixed(3)}, ${w.y.toFixed(3)} (now ${JSON.stringify(after.filter(o => o.text === w.text))})`);
  }
}
const run = (page, block, text) => page.locator(`${block} .run`, { hasText: text }).first();
async function press(page, at, clicks = 1, button = "left") {      // by its place: what's picked has its outline over it
  await at.scrollIntoViewIfNeeded();
  await idle(page);
  const { x, y, width, height } = await at.boundingBox();
  await page.mouse.click(x + width / 2, y + height / 2, { clickCount: clicks, button });
}
const typing = page => until(page, () => document.activeElement.isContentEditable);
async function type(page, at, text) {             // double-clicked, and added to its end
  await press(page, at, 2);
  await typing(page);
  await page.keyboard.press("End");
  await page.keyboard.type(text);
}
async function save(page) {
  await page.click('[data-ed="save"]');
  await until(page, () => /\/edit\/local-/.test(location.pathname));
  await shows(page, "Saved");
}
async function savedPage(page) {                  // the copy's own page
  await save(page);
  await page.click('[data-ed="back"]');
  await until(page, () => /\/question\/local-/.test(location.pathname));
  await idle(page);
}
const parts = page => page.locator(".ed-block[data-key]:not([data-key=stem]) .ed-plabel").evaluateAll(l => l.map(e => e.innerText.replace(/\s+/g, " ").trim()));

// ---------- words ----------
web("a changed sentence is kept in your copy, and nothing else on the question moves", { ...STILL, at: question(TRAIN) }, async page => {
  const before = await words(page, QUESTION);
  await page.click('[data-act="edit"]:visible');
  await type(page, run(page, STEM, "friction"), " The day is calm.");
  await savedPage(page);
  await reload(page);
  const after = await words(page, QUESTION);
  assert.match(all(after), /friction can be ignored\. The day is calm\./);
  still(before, after, /friction/);
  await visit(page, question(TRAIN));
  assert.doesNotMatch(all(await words(page, QUESTION)), /The day is calm/, "the original is as it was");
});

web("a longer sentence breaks into lines that fit, and Undo gives back the old ones", { ...STILL, at: edit(TRAIN) }, async page => {
  await run(page, STEM, "friction").waitFor();
  const before = await words(page, STEM), edge = Math.max(...before.map(w => w.right));
  await type(page, run(page, STEM, "friction"), " Air resistance is small as it speeds up.");
  await page.keyboard.press("Escape");
  const after = await words(page, STEM);
  assert.match(all(after), /ignored\. Air resistance is small as it speeds up\./);
  still(before, after, /friction/);
  const added = after.slice(after.findIndex(w => /friction/.test(w.text)));
  assert.ok(new Set(added.map(w => w.y.toFixed(2))).size >= 2, "on two lines or more");
  for (const w of added) assert.ok(w.right <= edge + 0.002, `"${w.text}" is inside the column (${w.right}, the column ${edge})`);
  await page.click('[data-ed="undo"]');
  await until(page, s => !/Air resistance/.test(document.querySelector(s).innerText), STEM);
  const undone = await words(page, STEM);
  assert.equal(undone.length, before.length, "the same words");
  still(before, undone);
});

web("bold and a superscript are kept as typed", { ...STILL, at: edit(TRAIN) }, async page => {
  await type(page, run(page, STEM, "friction"), " ");
  await page.keyboard.press("Control+b");
  await page.keyboard.type("Area");
  await page.keyboard.press("Control+b");
  await page.keyboard.type(" is 5 m");
  await page.click('[data-tx="sup"]');
  await page.keyboard.type("7");
  await savedPage(page);
  const look = text => page.locator(`${QUESTION} .run`).evaluateAll((l, t) => {
    const e = l.filter(e => e.textContent.trim() === t).at(-1), s = getComputedStyle(e), r = e.getBoundingClientRect();
    return { weight: Number(s.fontWeight) || 700, height: r.height, foot: r.bottom };
  }, text);
  const bold = await look("Area"), power = await look("7"), unit = await look("is 5 m");
  assert.ok(bold.weight >= 600 && unit.weight < 600, `only "Area" is bold (${bold.weight}, then ${unit.weight})`);
  assert.ok(power.height < unit.height * 0.8 && power.foot < unit.foot - 2, "the 7 is small and raised");
});

web("a text is put on the right, and back on the left", { ...STILL, at: edit(TRAIN) }, async page => {
  await run(page, STEM, "A train consists").click();
  const lines = async () => (await words(page, STEM)).filter(w => /A train consists|accelerating along/.test(w.text));
  const before = await lines();
  assert.ok(Math.abs(before[0].x - before[1].x) < 0.002, "both lines start on the left");
  await page.click('[data-ed="prop"][data-p="align"][data-v="r"]');
  const right = await lines();
  assert.ok(Math.abs(right[0].right - right[1].right) < 0.004, "both lines end on the right");
  assert.ok(right[1].x > before[1].x + 0.1, "the shorter line has moved right");
  await page.click('[data-ed="prop"][data-p="align"][data-v="l"]');
  still(before, await lines());
});

// ---------- other scripts ----------
// a new written question with its text typed in, in a course with no multiple choice
async function writeNew(page) {
  await page.click('[data-act="new-question"]');
  await typing(page);
}
async function compose(page, text) {              // as an input method does: shown as it's composed, then put in
  const cdp = await page.context().newCDPSession(page);
  for (const part of [text.slice(0, 1), text]) await cdp.send("Input.imeSetComposition", { text: part, selectionStart: part.length, selectionEnd: part.length });
  await cdp.send("Input.insertText", { text });
  await until(page, () => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(() => r(true)))));
}
const marksAt = async page => (await page.locator(`${STEM} .slot-marks`).boundingBox()).x;
const drawnAt = page => page.locator(`${STEM} .text .run`).evaluateAll(l => l.map(e => { const r = e.getBoundingClientRect(); return { text: e.textContent, left: r.left, right: r.right, y: r.top }; }));

web("Chinese composed in an empty text is kept, and breaks into lines that fit", { ...STILL, at: "higher-mandarin-simplified/library", browser: "chromium" }, async page => {
  const sentence = ["你好", "，我的学校有很多学生，", "我们每天都学习新的东西。", "我最喜欢的科目是科学，", "因为它很有意思，", "而且我们的老师非常好。"];
  await writeNew(page);
  for (const words of sentence) await compose(page, words);
  await page.keyboard.press("Escape");
  const lines = await drawnAt(page), edge = await marksAt(page);
  assert.equal(lines.map(l => l.text).join(""), sentence.join(""), "every character is there, and no other");
  assert.ok(new Set(lines.map(l => Math.round(l.y))).size === 2, `on two lines (${JSON.stringify(lines)})`);
  for (const l of lines) {
    assert.ok(l.right < edge, `"${l.text}" ends at ${l.right}, before the marks at ${edge}`);
    assert.doesNotMatch(l.text, /^[，。]/, "no line starts with a comma or a full stop");
  }
  await save(page);
  await reload(page);
  assert.deepEqual((await drawnAt(page)).map(l => l.text), lines.map(l => l.text), "the same lines after a reload");
});

web("Urdu starts on the right, in order, and is typed in where it's clicked", { ...STILL, at: "higher-urdu/library" }, async page => {
  await writeNew(page);
  await page.keyboard.insertText("یہ میرا سکول ہے");
  await page.keyboard.press("Escape");
  const [line] = await drawnAt(page), edge = await marksAt(page), y = line.y + 7;
  assert.ok(edge - line.right < 80 && line.left > edge - 300, `it's on the right (${line.left} to ${line.right}, the marks at ${edge})`);
  await page.mouse.dblclick(line.right - 3, y);
  await typing(page);
  await page.keyboard.press("Control+b");
  await page.keyboard.press("Escape");
  const [first, rest] = await drawnAt(page);
  assert.equal(first.text.trim(), "یہ", "the first word is the bold one, picked at the right end");
  assert.ok(rest.right <= first.left + 1, `the words after it are on its left (${rest.right}, ${first.left})`);
  await page.mouse.click(rest.left + 1, y);
  await typing(page);
  await page.keyboard.insertText("۔ ہمارے استاد بہت اچھے ہیں اور ہم ہر روز نئی چیزیں سیکھتے ہیں۔ میرا پسندیدہ مضمون سائنس ہے کیونکہ یہ بہت دلچسپ ہے");
  await page.keyboard.press("Escape");
  const lines = await drawnAt(page), start = Math.min(...lines.map(l => l.left));
  assert.match(lines.map(l => l.text).join(""), /^یہ میرا سکول ہے۔/, "typed at its end, on the left");
  assert.equal(new Set(lines.map(l => Math.round(l.y))).size, 2, "on two lines");
  assert.ok(Math.max(...lines.map(l => l.right)) < edge && start > (await page.locator(`${STEM} .slot-num`).boundingBox()).x + 10, "inside its column");
});

// the fonts a line is drawn in, as the browser names them: one the site serves (true) or the device's own (false)
async function fontsOf(page, words) {
  const cdp = await page.context().newCDPSession(page), sel = `${STEM} .text .run`;
  await cdp.send("DOM.enable");
  await cdp.send("CSS.enable");
  const { root } = await cdp.send("DOM.getDocument"), { nodeIds } = await cdp.send("DOM.querySelectorAll", { nodeId: root.nodeId, selector: sel });
  const at = (await page.locator(sel).allTextContents()).findIndex(t => t.includes(words));
  assert.ok(at >= 0, `"${words}" is on the page`);
  return (await cdp.send("CSS.getPlatformFontsForNode", { nodeId: nodeIds[at] })).fonts.map(f => [f.familyName, f.isCustomFont]);
}
web("typed Urdu and Chinese are in the site's fonts, on any device and after a reload", { ...STILL, at: "higher-urdu/library", browser: "chromium" }, async page => {
  await writeNew(page);
  await page.keyboard.insertText("یہ میرا سکول ہے");
  await page.keyboard.press("Enter");
  await page.keyboard.press("Control+b");
  await page.keyboard.insertText("我的学校，騾");           // (騾: only in the Traditional edition)
  await page.keyboard.press("Escape");
  await idle(page);
  const both = async when => {
    for (const [words, font] of [["میرا", /Nastaliq/], ["学校", /WenKai/]]) {
      const fonts = (await fontsOf(page, words)).filter(([name]) => !/sqa/i.test(name));
      assert.ok(fonts.length && fonts.every(([name, ours]) => ours && font.test(name)), `"${words}" ${when}: ${JSON.stringify(fonts)}`);
    }
  };
  await both("as typed");
  await save(page);
  await reload(page);
  await both("after a reload");
});

web("a paragraph of Urdu fills its lines, clear of each other, though its font loads as it's typed", { ...STILL, at: "higher-urdu/library" }, async page => {
  await writeNew(page);
  await page.keyboard.insertText("یہ میرا سکول ہے۔ ہمارے استاد بہت اچھے ہیں اور ہم ہر روز نئی چیزیں سیکھتے ہیں۔ میرا پسندیدہ مضمون سائنس ہے کیونکہ یہ بہت دلچسپ ہے اور ہم پاکستان کے لوگوں کے بارے میں پڑھتے ہیں۔ کیا آپ کو سکول پسند ہے؟");
  await page.keyboard.press("Escape");
  await idle(page);
  const lines = await drawnAt(page), edge = await marksAt(page), num = await page.locator(`${STEM} .slot-num`).boundingBox();
  assert.ok(lines.length > 1, "it's on several lines");
  for (const l of lines) assert.ok(l.right < edge && l.left > num.x + num.width, `"${l.text}" is inside its column (${l.left} to ${l.right})`);
  for (const l of lines.slice(0, -1)) assert.ok(l.right - l.left > 0.8 * (edge - num.x - num.width), `"${l.text}" fills its line (${l.right - l.left})`);
  for (const [i, l] of lines.slice(1).entries()) assert.ok(l.y - lines[i].y > 1.5 * num.height, `line ${i + 2} is ${l.y - lines[i].y} below the one before, for letters ${num.height} tall`);
});

// ---------- things on the page ----------
const box = (page, id, block = STEM) => page.locator(`${block} [data-id="${id}"]`).boundingBox();
const near = (a, b, what) => assert.ok(Math.abs(a - b) < 1.5, `${what}: ${a}, not ${b}`);
const FIGURE = "o3";                              // the drawing of the train
async function drag(page, from, by, keys = []) {
  const [x, y] = [from.x + from.width / 2, from.y + from.height / 2];
  await page.mouse.move(x, y);
  for (const k of keys) await page.keyboard.down(k);
  await page.mouse.down();
  await page.mouse.move(x + by[0], y + by[1], { steps: 4 });
  await page.mouse.up();
  for (const k of keys) await page.keyboard.up(k);
}

web("a figure goes where it's dragged, alone, and is resized in proportion", { ...STILL, at: edit(TRAIN) }, async page => {
  await page.locator(`${STEM} [data-id="${FIGURE}"]`).click();
  const was = await box(page, FIGURE), before = await words(page, STEM);
  await drag(page, was, [60, 40], ["Alt"]);
  const moved = await box(page, FIGURE);
  near(moved.x - was.x, 60, "moved across");
  near(moved.y - was.y, 40, "moved down");
  still(before, await words(page, STEM), /carriage|coupling|steam|engine/);
  await drag(page, await page.locator('.ed-over [data-h="se"]').boundingBox(), [-160, -66], ["Alt"]);
  const small = await box(page, FIGURE);
  assert.ok(small.width < moved.width - 100, `it's smaller (${small.width}, was ${moved.width})`);
  assert.ok(Math.abs(small.width / small.height - moved.width / moved.height) < 0.02, "in proportion");
  await page.keyboard.press("Control+z");
  await page.keyboard.press("Control+z");
  const back = await box(page, FIGURE);
  near(back.x, was.x, "back after Undo, across");
  near(back.y, was.y, "back after Undo, down");
  near(back.width, was.width, "as wide as it was");
});

web("things picked together are lined up on the edge asked for", { ...STILL, at: edit(TRAIN) }, async page => {
  await press(page, run(page, STEM, "A train consists"));
  const last = await run(page, STEM, "friction").boundingBox();
  await page.keyboard.down("Shift");
  await page.mouse.click(last.x + 20, last.y + 8);
  await page.keyboard.up("Shift");
  const edges = async () => { const [a, b] = [await box(page, "o2"), await box(page, "o9")]; return [a.x, b.x, a.x + a.width, b.x + b.width]; };
  const was = await edges();
  assert.ok(Math.abs(was[2] - was[3]) > 50, "the two texts end apart");
  await page.click('[data-ed="align"][data-v="r"]');
  const right = await edges();
  near(right[3], right[2], "they end together");
  near(right[2], was[2], "at the end of the longer one");
  await page.click('[data-ed="align"][data-v="l"]');
  const left = await edges();
  near(left[1], left[0], "they start together");
});

web("a text added between two others moves down only what's under it", { ...STILL, at: edit(TRAIN) }, async page => {
  await run(page, STEM, "accelerating along").waitFor();
  const before = await words(page, STEM);
  await page.click('[data-ed="add"][data-v="text"]');
  const last = await run(page, STEM, "accelerating along").boundingBox();
  await page.mouse.click(last.x + 40, last.y + last.height + 6);
  await typing(page);
  await page.keyboard.type("It leaves at noon.");
  await page.keyboard.press("Escape");
  const after = await words(page, STEM), at = t => after.find(w => w.text.includes(t)), was = t => before.find(w => w.text.includes(t));
  still(before.filter(w => /A train consists|accelerating along/.test(w.text)), after);
  assert.ok(at("noon").y >= at("accelerating along").foot - 0.01, "under the line clicked");
  assert.ok(at("coupling").y > was("coupling").y + 0.01, "the figure is lower");
  assert.ok(Math.abs((at("friction").y - at("coupling").y) - (was("friction").y - was("coupling").y)) < 0.002, "what follows keeps its spacing");
});

web("the keyboard alone adds a text, under what's selected or in the middle of the view", { ...STILL, at: edit(TRAIN) }, async page => {
  const add = async text => {
    await page.locator('[data-ed="add"][data-v="text"]').press("Enter");
    await typing(page);
    await page.keyboard.type(text);
    await page.keyboard.press("Escape");
  };
  await press(page, run(page, STEM, "A train consists"));
  await add("It leaves at noon.");
  const at = (list, t) => list.find(w => w.text.includes(t)), stem = await words(page, STEM);
  assert.ok(at(stem, "noon").y >= at(stem, "accelerating along").foot - 0.01 && at(stem, "noon").foot <= at(stem, "friction").y + 0.01, "under the text selected");
  await page.keyboard.press("Escape");
  await add("It arrives at one.");
  const text = await page.locator(".ed-block .run", { hasText: "arrives at one" }).boundingBox(), view = await page.locator(".ed-desk").boundingBox();
  const share = (text.y - view.y) / view.height;
  assert.ok(share > 0.25 && share < 0.75, `in the middle of the view, wherever the pointer is (${share.toFixed(2)} down it)`);
});

web("Tab reaches everything on the question's sheets, and leaves at either end", { ...STILL, at: edit(TRAIN) }, async page => {
  const onSheets = () => page.evaluate(() => !!document.activeElement.closest("#ed-canvas"));
  await run(page, STEM, "friction").waitFor();
  await page.locator('[data-ed="zoom"][data-d="1"]').press("Tab");
  await page.keyboard.press("Enter");              // the question's number, then its text
  await page.keyboard.press("Tab");
  await page.keyboard.press("Enter");
  await typing(page);
  await page.keyboard.type(" It is red.");
  await page.keyboard.press("Escape");
  assert.match(all(await words(page, STEM)), /track\. It is red\./);
  await page.keyboard.press("Shift+Tab");
  await page.keyboard.press("Shift+Tab");
  assert.equal(await onSheets(), false, "back from the first thing is the toolbar");
  await press(page, run(page, STEM, "friction"));
  await page.keyboard.press("Tab");                // the next sheet: its letter, then its text
  await page.keyboard.press("Tab");
  await page.keyboard.press("Enter");
  await typing(page);
  await page.keyboard.type(" Show your working.");
  await page.keyboard.press("Escape");
  assert.match(all(await words(page, part("a"))), /Show your working\./);
  await press(page, page.locator("#ed-canvas .ed-sheet [data-id]").last());
  await page.keyboard.press("Tab");
  assert.equal(await onSheets(), false, "on from the last thing is out of the sheets");
});

web("a text copied from one part is pasted in others, by the keys and by the menu", { ...STILL, at: edit(TRAIN) }, async page => {
  await run(page, STEM, "A train consists").click();
  await page.keyboard.press("Control+c");
  await run(page, part("a"), "Determine the tension").click();
  await page.keyboard.press("Control+v");
  await until(page, s => /accelerating along a straight level track/.test(document.querySelector(s).innerText), part("a"));
  await press(page, run(page, part("b.i"), "Calculate the speed"), 1, "right");
  await page.click('.pop [data-ed="paste"]');
  await until(page, s => /accelerating along a straight level track/.test(document.querySelector(s).innerText), part("b.i"));
  await savedPage(page);
  assert.equal(all(await words(page, ".main .sheet:visible")).match(/A train consists of a steam engine/g).length, 3, "in all three places");
});

web("a picture goes where its file is dropped, whole on the page, and a damaged one is said to be", { ...STILL, at: edit(TRAIN) }, async page => {
  await run(page, STEM, "friction").waitFor();
  const before = await words(page, STEM), above = await run(page, STEM, "accelerating along").boundingBox(), scale = (await box(page, FIGURE)).width / 383.17;
  const at = { clientX: above.x + 40, clientY: above.y + above.height + 6 };
  const dataTransfer = await page.evaluateHandle(() => {
    const d = new DataTransfer();
    d.items.add(new File([`<svg xmlns="http://www.w3.org/2000/svg" width="200" height="1000"><rect width="200" height="1000" fill="teal"/></svg>`], "tall.svg", { type: "image/svg+xml" }));
    return d;
  });
  const sheet = page.locator(`${STEM} .ed-sheet`);
  await sheet.dispatchEvent("dragover", { ...at, dataTransfer });
  const line = await page.locator(".ed-addghost").boundingBox();
  assert.ok(line.y > above.y && line.y < above.y + above.height + 20, "a line shows the place, under the first text");
  await sheet.dispatchEvent("drop", { ...at, dataTransfer });
  await until(page, s => [...document.querySelectorAll(`${s} img`)].some(i => i.naturalHeight === 1000), STEM);
  await gone(page, ".ed-addghost");
  const p = await page.locator(`${STEM} img`).evaluateAll(l => { const { width, height } = l.find(i => i.naturalHeight === 1000).getBoundingClientRect(); return { width, height }; }), under = (await words(page, STEM)).find(w => w.text.includes("coupling"));
  near(p.height / p.width, 5, "in proportion");
  assert.ok(p.height / scale <= 321, `it fits on a page (${p.height / scale} pt tall)`);
  assert.ok(under.y > before.find(w => w.text.includes("coupling")).y + 0.1, "the figure is lower");
  await page.click('[data-ed="add"][data-v="picture"]');
  const [chooser] = await Promise.all([page.waitForEvent("filechooser"), press(page, run(page, STEM, "friction"))]);
  await chooser.setFiles({ name: "torn.png", mimeType: "image/png", buffer: Buffer.from("not a picture") });
  await shows(page, "The picture failed to load.", ".toast");
});

web("a group deleted, copied or dragged to another part leaves its mark where it was", { ...STILL, at: edit(TRAIN) }, async page => {
  const place = async () => { const m = await box(page, "o12", part("a")), sheet = await page.locator(`${part("a")} .ed-sheet`).boundingBox(); return { ...m, left: m.x - sheet.x, top: m.y - sheet.y }; };
  const mark = await place(), marks = b => page.locator(`${part(b)} .ed-sheet [data-id]`).filter({ hasText: /^\s*4\s*$/ }).count();
  const there = async what => {
    const now = await place();
    near(now.left, mark.left, `the mark, ${what}, across`);
    near(now.top, mark.top, `the mark, ${what}, down`);
    assert.equal(await marks("a"), 1, `one mark, ${what}`);
  };
  const sentence = b => words(page, part(b)).then(all);
  await press(page, run(page, part("a"), "Determine the tension"));
  await page.keyboard.down("Shift");
  const { x, y, width, height } = await place();
  await page.mouse.click(x + width / 2, y + height / 2);
  await page.keyboard.up("Shift");
  await page.keyboard.press("Control+g");
  await page.keyboard.press("Control+d");
  await until(page, s => document.querySelector(s).innerText.match(/Determine the tension/g)?.length === 2, part("a"));
  await there("duplicated");
  await page.keyboard.press("Control+z");
  await press(page, run(page, part("a"), "Determine the tension"));
  await page.keyboard.press("Control+x");
  assert.doesNotMatch(await sentence("a"), /Determine the tension/, "the sentence is cut");
  await there("cut");
  await page.keyboard.press("Control+z");
  const from = await run(page, part("a"), "Determine the tension").boundingBox(), to = await run(page, STEM, "friction").boundingBox();
  await drag(page, from, [0, to.y + to.height - from.y]);
  assert.match(await sentence("stem"), /Determine the tension/, "the sentence is in the question's text");
  await there("dragged out");
  assert.equal(await marks("stem"), 0, "no mark in the question's text");
});

web("an option deleted is emptied to type in again, and copied without its letter", { ...STILL, at: edit(CAR) }, async page => {
  await run(page, STEM, "83 m").waitFor();
  const before = await words(page, STEM), letters = async () => (await words(page, STEM)).filter(w => /^[A-E]$/.test(w.text.trim())).map(w => w.text.trim()).join("");
  await press(page, run(page, STEM, "83 m"));
  await page.keyboard.press("Control+c");
  await page.keyboard.press("Delete");
  still(before, await words(page, STEM), /83/);
  assert.doesNotMatch(all(await words(page, STEM)), /83 m/, "what it held is gone");
  const at = page.locator(STEM).getByText("Option B", { exact: true });
  await press(page, at);
  await page.keyboard.press("Control+d");
  assert.equal(await letters(), "ABCDE", "each letter once, after Duplicate");
  await press(page, run(page, STEM, "The distance travelled"));
  await page.keyboard.press("Control+v");
  await until(page, s => /83 m/.test(document.querySelector(s).innerText), STEM);
  assert.equal(await letters(), "ABCDE", "each letter once, after a paste");
});

web("deleting the right answer's row asks for the answer again, until one is selected in the panel", { ...STILL, at: edit("modern_2015_p1_q3") }, async page => {
  await press(page, page.locator(`${STEM} .table .run`).first());
  await page.click('[data-bar="r"][data-k="1"]');
  await page.click('[data-bar="r"][data-k="1"]');
  await page.click('.pop [data-tb="delrow"]');
  await shows(page, "No correct answer selected", PANEL);
  await page.click(`${PANEL} [data-ed="answer"][data-v="B"]`);
  await gone(page, `${PANEL} .dt-warn`);
  assert.equal(await page.locator(".ed-answer [aria-checked=true]").innerText(), "B", "the page's answer is the panel's");
});

web("zooming the editor moves nothing on its sheets", { ...STILL, at: edit(TRAIN) }, async page => {
  await run(page, STEM, "friction").waitFor();
  const before = await words(page, STEM), { width } = await page.locator(`${STEM} .ed-sheet`).boundingBox();
  await page.click('[data-ed="zoom"][data-d="1"]');
  await until(page, ([s, w]) => document.querySelector(`${s} .ed-sheet`).getBoundingClientRect().width > w * 1.05, [STEM, width]);
  still(before, await words(page, STEM));
});

web("a table's cells are typed in one after another", { ...STILL, at: edit(TRAIN) }, async page => {
  await page.click('[data-ed="add"][data-v="table"]');
  await run(page, STEM, "friction").click();
  const table = page.locator(`${STEM} .table`);
  await table.waitFor();
  await typing(page);
  for (const word of ["Mass", "Speed", "Time", "Ten"]) {
    await page.keyboard.type(word);
    await page.keyboard.press("Tab");
  }
  await page.keyboard.press("Escape");
  await savedPage(page);
  const list = await words(page, QUESTION), at = t => list.find(w => w.text.trim() === t);
  assert.ok(at("Mass").x < at("Speed").x && at("Speed").x < at("Time").x, "across the first row");
  assert.ok(Math.abs(at("Mass").y - at("Time").y) < 0.01 && at("Ten").y > at("Mass").foot, "then the second");
});

web("what's under a table keeps its distance as the table's rows are added, sized and deleted", { ...STILL, at: edit("modern_2026_p2_q6") }, async page => {
  const block = part("a.ii"), table = page.locator(`${block} .table`), under = () => run(page, block, "Calculate the mass").boundingBox();
  const line = e => page.locator(`.ed-tbl.h[data-e="${e}"][data-k="0"]`).boundingBox();
  await press(page, run(page, block, "Mass (kg)"));
  const places = async () => { const t = await table.boundingBox(), u = await under(), m = await box(page, "o18", block); return { height: t.height, foot: t.y + t.height, gap: u.y - t.y - t.height, mark: m.y - u.y, top: u.y - t.y }; };
  const was = await places();
  const kept = async what => {
    const now = await places();
    near(now.gap, was.gap, `the sentence's distance from the table, ${what}`);
    near(now.mark, was.mark, `its mark beside it, ${what}`);
    return now;
  };
  await page.click('[data-tb="addrow"]');
  assert.ok((await kept("a row added")).height > was.height + 15, "a row taller");
  await page.click('[data-bar="r"][data-k="1"]');
  await page.click('[data-bar="r"][data-k="1"]');
  await page.click('.pop [data-tb="delrow"]');
  await page.click('[data-bar="r"][data-k="1"]');
  await page.click('[data-bar="r"][data-k="1"]');
  await page.click('.pop [data-tb="delrow"]');
  const short = await kept("two deleted");
  assert.ok(short.height < was.height - 15, "a row shorter");
  await drag(page, await line(2), [0, 50]);
  const tall = await kept("the last one dragged taller");
  near(tall.height, short.height + 50, "the table's height");
  await drag(page, await line(1), [0, 15]);
  near((await kept("the line between two dragged")).top, tall.top, "nothing under the table moved");
  await drag(page, await line(0), [0, -20]);
  near((await under()).y - (await table.boundingBox()).y, tall.top + 20, "only the table's top moved");
});

web("an answer space under a table moves down with it", { ...STILL, at: "n5-computing-science/edit/modern_2023_p1_q20" }, async page => {
  const block = part("c"), table = page.locator(`${block} .table`).first(), space = page.locator(`${block} .ed-sp[data-i="0"]`);
  await press(page, page.locator(`${block} .table .run`).first());
  const gap = async () => { const t = await table.boundingBox(), s = await space.boundingBox(); return s.y - t.y - t.height; };
  const was = await gap(), { height } = await table.boundingBox();
  await page.click('[data-tb="addrow"]');
  assert.ok((await table.boundingBox()).height > height + 10, "a row taller");
  near(await gap(), was, "the space's distance from the table");
});

web("a formula is typed as it looks, and printed", { ...STILL, at: edit(TRAIN) }, async page => {
  await page.click('[data-ed="add"][data-v="maths"]');
  await run(page, STEM, "friction").click();
  await page.locator("math-field").waitFor({ state: "visible" });
  await page.locator("math-field").click();
  await page.keyboard.type("v^2");
  await until(page, () => /v\^2|v\^\{2\}/.test(document.querySelector(".ed-fxsrc").value));
  await page.click('[data-fx="done"]');
  await gone(page, "math-field");
  await savedPage(page);
  const f = await page.locator(`${QUESTION} [aria-label="v squared"] svg`).boundingBox(), above = await run(page, QUESTION, "friction").boundingBox();
  assert.ok(f.height > 6 && f.y >= above.y + above.height - 2 && Math.abs(f.x - above.x) < 6, `drawn under the line about friction (${JSON.stringify(f)})`);
});

// ---------- bullets ----------
const SOURCE = "higher-history/edit/modern_2026_p1_q8";   // two sentences, then a list with bullets
const typedAt = page => page.locator(".ed-ce [data-a]").evaluateAll(l => l.filter(e => e.textContent.trim()).map(e => { const r = e.getBoundingClientRect(); return { text: e.textContent, left: r.left, right: r.right, y: r.top }; }));
const boxesOf = (page, sel) => page.locator(`${sel} .run`).evaluateAll(l => l.filter(e => e.textContent.trim()).map(e => { const r = e.getBoundingClientRect(); return { text: e.textContent, left: r.left, right: r.right, y: r.top }; }));
const holding = (list, text) => list.find(l => l.text.includes(text));
const dots = list => list.filter(l => l.text.trim() === "•");
async function typeAfter(page, at) {              // the caret put at the end of a line
  await press(page, at, 2);
  await typing(page);
  await page.keyboard.press("End");
}
async function pasteText(page, text) {            // copied from a field, as from another app, and pasted where the caret was
  await page.evaluate(t => { const f = document.createElement("textarea"); f.id = "from"; f.value = t; document.body.append(f); }, text);
  await page.evaluate(() => { const s = getSelection(), n = s.focusNode, o = s.focusOffset; window.back = () => { document.querySelector(".ed-ce").focus(); s.collapse(n, o); }; document.querySelector("#from").select(); });
  await page.keyboard.press("Control+c");
  await page.evaluate(() => { document.querySelector("#from").remove(); window.back(); });
  await page.keyboard.press("Control+v");
}

web("a list is made with its button, goes on with Enter and ends with an empty bullet", { ...STILL, at: edit(TRAIN) }, async page => {
  await typeAfter(page, run(page, STEM, "friction"));
  await page.keyboard.press("Enter");
  await page.click('[data-tx="list"]');
  await page.keyboard.type("Red");
  await page.keyboard.press("Enter");
  await page.keyboard.type("Green is a colour that takes so many words to describe that it goes on to a second line of its own here");
  await page.keyboard.press("Enter");
  await page.keyboard.press("Enter");
  await page.keyboard.type("Afterwards");
  await page.keyboard.press("Escape");
  const check = (list, when) => {
    const [plain, red, green, after] = ["friction", "Red", "Green", "Afterwards"].map(t => holding(list, t)), wrapped = list[list.indexOf(green) + 1];
    assert.equal(dots(list).length, 2, `two bullets ${when}`);
    for (const d of dots(list)) near(d.left, plain.left, `a bullet is at the edge ${when}`);
    assert.ok(red.left > plain.left + 12, `the words are clear of the bullet ${when} (${red.left}, ${plain.left})`);
    near(green.left, red.left, `the bullets' words line up ${when}`);
    near(wrapped.left, red.left, `a second line is under the words ${when}`);
    near(after.left, plain.left, `the words after the list are at the edge ${when}`);
  };
  check(await boxesOf(page, STEM), "as typed");
  await save(page);
  await reload(page);
  await run(page, STEM, "Afterwards").waitFor();
  check(await boxesOf(page, STEM), "after a reload");
});

web("a printed list stays where it is as it's typed in, and takes another bullet", { ...STILL, at: SOURCE }, async page => {
  await run(page, STEM, "the content of the source").waitFor();
  const before = await boxesOf(page, STEM);
  await typeAfter(page, run(page, STEM, "the content of the source"));
  const list = await typedAt(page);
  for (const w of list) near(w.left, before.find(b => b.text === w.text && Math.abs(b.y - w.y) < 8)?.left, `"${w.text}" as typing starts`);
  await page.keyboard.press("Enter");
  await page.keyboard.type("Extra");
  await page.keyboard.press("Escape");
  const after = await boxesOf(page, STEM), content = holding(after, "the content of the source");
  assert.equal(dots(after).length, dots(before).length + 1, "one more bullet");
  near(holding(after, "Extra").left, content.left, "its words are under the others'");
  await typeAfter(page, run(page, STEM, "Extra"));
  await page.keyboard.press("Control+Backspace");
  await page.keyboard.press("Backspace");
  await page.keyboard.type("Plain");
  await page.keyboard.press("Escape");
  const plain = await boxesOf(page, STEM);
  assert.equal(dots(plain).length, dots(before).length, "Backspace took the bullet away");
  near(holding(plain, "Plain").left, dots(plain)[0].left, "and its line is at the edge");
});

web("a bullet's first line fits its column", { ...STILL, at: SOURCE }, async page => {
  await typeAfter(page, run(page, STEM, "the content of the source"));
  const { x, width } = await page.locator(".ed-ce").boundingBox();
  await page.keyboard.insertText(" i".repeat(120));
  await page.keyboard.press("Escape");
  const list = await boxesOf(page, STEM), right = Math.max(...list.filter(w => /i i i/.test(w.text)).map(w => w.right));
  assert.ok(right > x + width - 20 && right < x + width + 2, `the line ends at ${right}, the column at ${x + width}`);
});

web("an accent composed in a bullet leaves the bullet as it was", { ...STILL, at: SOURCE, browser: "chromium" }, async page => {
  await run(page, STEM, "the content of the source").waitFor();
  const before = await boxesOf(page, STEM);
  await typeAfter(page, run(page, STEM, "the content of the source"));
  await compose(page, "é");
  await page.keyboard.press("Escape");
  const after = await boxesOf(page, STEM);
  assert.equal(after.map(w => w.text).join("").replace("é", ""), before.map(w => w.text).join(""), "only the accent is new");
  assert.ok(holding(after, "sourceé"), "at the end of its line");
  for (const [i, w] of after.entries()) near(w.left, before[i].left, `"${w.text}" is where it was`);
});

web("a long paste is one Undo, and its bullets are a list", { ...STILL, at: edit(TRAIN) }, async page => {
  await typeAfter(page, run(page, STEM, "friction"));
  await page.keyboard.type(" Kept.");
  const before = await typedAt(page);
  await page.keyboard.press("Enter");
  await pasteText(page, ["Shopping", "•\tMilk", "•\tBread", ...Array.from({ length: 37 }, (_, i) => `Line ${i + 1} pasted`)].join("\n"));
  const list = await typedAt(page), milk = holding(list, "Milk"), edge = holding(list, "Shopping").left;
  assert.ok(holding(list, "Line 37 pasted"), "it's all there");
  assert.equal(dots(list).length, 2, "two bullets");
  assert.ok(milk.left > edge + 12, `a bullet's words are clear of it (${milk.left}, ${edge})`);
  near(holding(list, "Line 1 pasted").left, edge, "the lines after the list are at the edge");
  await page.keyboard.press("Control+z");
  assert.ok(!holding(await typedAt(page), "Shopping") && !holding(await typedAt(page), "Milk"), "Undo took all of it away");
  await page.keyboard.press("Control+z");
  assert.deepEqual((await typedAt(page)).map(w => w.text), before.map(w => w.text), "and then only the Enter before it");
});

// ---------- the text tools ----------
web("one paragraph is centred, and the others stay", { ...STILL, at: edit(TRAIN) }, async page => {
  await typeAfter(page, run(page, STEM, "friction"));
  for (const word of ["Heading", "Under"]) { await page.keyboard.press("Enter"); await page.keyboard.type(word); }
  await page.keyboard.press("ArrowUp");
  const before = await typedAt(page);
  await page.click('[data-tx="alignmenu"]');
  await page.click('[data-tx="align"][data-v="c"]');
  const after = await typedAt(page);
  assert.ok(holding(after, "Heading").left > holding(before, "Heading").left + 60, "the heading moved to the middle");
  assert.equal(after.length, before.length, "the same words");
  for (const [i, w] of after.entries()) if (!/Heading/.test(w.text)) near(w.left, before[i].left, `"${w.text}" stayed`);
});

web("Escape closes a text menu first, and then ends the typing", { ...STILL, at: edit(TRAIN) }, async page => {
  await typeAfter(page, run(page, STEM, "friction"));
  for (const menu of ["sym", "char", "alignmenu"]) {
    await page.click(`[data-tx="${menu}"]`);
    await page.locator(".pop").waitFor();
    await page.keyboard.press("Escape");
    await gone(page, ".pop");
    await page.keyboard.type("!");
  }
  await shows(page, "ignored.!!!", ".ed-ce");
  await page.keyboard.press("Escape");
  await gone(page, ".ed-ce");
});

web("an underscore is typed as it is in Computing Science, in code or not", { ...STILL, at: "n5-computing-science/library" }, async page => {
  await writeNew(page);
  await page.keyboard.type("SET total_marks TO ____ in ");
  await page.click('[data-tx="font"]');
  await page.keyboard.type("def __init__ x^2");
  await page.keyboard.press("Escape");
  assert.equal((await drawnAt(page)).map(l => l.text).join(""), "SET total_marks TO ____ in def __init__ x^2", "every character as typed");
});

web("in Physics an underscore starts a subscript, and a row of them is a gap", { ...STILL, at: edit(TRAIN) }, async page => {
  await type(page, run(page, STEM, "friction"), " R_A is ____ ohms");
  await page.keyboard.press("Escape");
  const list = await boxesOf(page, STEM), heights = await page.locator(`${STEM} .run`).evaluateAll(l => Object.fromEntries(l.map(e => [e.textContent.trim(), e.getBoundingClientRect().height])));
  assert.match(list.map(w => w.text).join(""), /RA is ____ ohms/, "the gap is whole");
  assert.ok(heights.A < heights["The effects of friction can be ignored. R"] * 0.8, `the A is small (${JSON.stringify(heights)})`);
});

// ---------- parts, marks and answers ----------
web("a part put in between others is lettered, marked and counted with them", { ...STILL, at: edit(TRAIN) }, async page => {
  await page.click(`${part("a")} [data-pt="op"][data-op="after"]`);
  await typing(page);
  await page.keyboard.type("State what is meant by tension.");
  await page.keyboard.press("Escape");
  await page.click('[data-dt-act="marks"][data-k="b"][data-d="1"]');
  await page.click('[data-dt-act="marks"][data-k="b"][data-d="1"]');
  assert.deepEqual(await parts(page), ["(a) 4 marks", "(b) 2 marks", "(c)", "(c)(i) 3 marks", "(c)(ii) 2 marks"]);
  await savedPage(page);
  await shows(page, "Total 11");
  const text = all(await words(page, QUESTION));
  assert.match(text, /\(a\).*Determine the tension.*\(b\).*State what is meant by tension.*\(c\).*Later in the journey.*\(i\).*\(ii\)/, "in order on the question's page");
  await page.click('[data-act="tab"][data-v="scheme"]');
  await shows(page, "3·0759");
});

// a part's marks, or an essay's criterion's (c: its place in the list, from 0), typed
const marksField = (k, c) => `input[data-dt-act="marks"][data-k="${k}"]${c == null ? "" : `[data-c="${c}"]`}`;
const more = k => `[data-dt-act="marks"][data-k="${k}"][data-d="1"]`;
const printedMarks = (page, block, n) => page.locator(`${block} .run`, { hasText: new RegExp(`^${n}$`) }).last();

web("marks are typed, in the panel or where they print, and each is one Undo", { ...STILL, at: edit(TRAIN) }, async page => {
  await run(page, part("a"), "Determine the tension").click();
  const field = page.locator(marksField("a")).first();
  await field.fill("20");
  await field.press("Enter");
  await shows(page, "Parts 25 marks", ".ea-side");
  await page.locator(marksField("a")).first().fill("12");
  await page.locator(more("a")).first().click();             // straight from the field: what's typed counts first
  await shows(page, "Parts 18 marks", ".ea-side");
  await page.locator(marksField("a")).first().fill("lots");
  await page.locator(marksField("a")).first().press("Enter");
  assert.equal(await page.locator(marksField("a")).first().inputValue(), "13", "words are no marks");
  await press(page, printedMarks(page, part("a"), 13));
  await page.locator(`.pop ${marksField("a")}`).waitFor();
  await page.keyboard.type("10");
  await page.keyboard.press("Enter");
  await gone(page, ".pop");
  await shows(page, "Parts 15 marks", ".ea-side");
  assert.equal(await printedMarks(page, part("a"), 10).count(), 1, "printed on the question");
  await page.click('[data-ed="undo"]');
  await shows(page, "Parts 18 marks", ".ea-side");
});

web("an essay's criteria each have marks, kept in its copy and marked by in Practice", { ...STILL, at: "higher-history/edit/modern_2026_p2_q1" }, async page => {
  await press(page, printedMarks(page, STEM, 22));           // 3, 3, 6, 6 and 4 in the printed grid
  await shows(page, "Analysis", ".pop");
  await page.locator(`.pop ${marksField("q", 3)}`).fill("4");
  await page.keyboard.press("Enter");
  await gone(page, ".pop");
  assert.equal(await printedMarks(page, STEM, 20).count(), 1, "the question's marks are their sum");
  await page.click('[data-ed="undo"]');
  await printedMarks(page, STEM, 22).waitFor();
  await page.click('[data-ed="redo"]');
  await printedMarks(page, STEM, 20).waitFor();
  await save(page);
  await reload(page);
  const id = page.url().match(/local-\w+/)[0];
  await press(page, printedMarks(page, STEM, 20));
  await shows(page, "Analysis", ".pop");
  assert.equal(await page.locator(`.pop ${marksField("q", 3)}`).inputValue(), "4", "kept over a reload");
  await visit(page, `higher-history/practice#s-~${id}!!1`);
  await page.click('[data-act="pr-start"]');
  await page.click('[data-act="pr-scheme"]');
  await page.waitForSelector('[data-act="pr-pmark"]');
  assert.deepEqual(await page.locator(".pr-nums").evaluateAll(l => l.map(n => n.querySelectorAll("button").length - 1)), [3, 3, 6, 4, 4]);
});

web("a writing task its grid marks is finished as it is, and takes marking of its own", { ...STILL, at: "higher-french/edit/modern_2026_p2_q1" }, async page => {
  await page.waitForSelector(`${PANEL} ${marksField("q")}`);
  assert.equal(await page.locator(`${PANEL} ${marksField("q")}`).inputValue(), "20");
  assert.doesNotMatch(await page.locator(PANEL).innerText(), /to finish/);
  await page.click('[data-pt="marking"]');
  await typing(page);
  await page.keyboard.type("Says what the work was.");
  await page.keyboard.press("Escape");
  await save(page);
  await reload(page);
  await shows(page, "Says what the work was.", ".ed-msblock");
  assert.doesNotMatch(await page.locator(PANEL).innerText(), /to finish/);
});

web("a question of no parts has its details at hand, and its topic found by typing", { ...STILL, at: "higher-history/edit/modern_2026_p2_q1" }, async page => {
  const topic = page.locator(`${PANEL} ${topicOf("q")}`), find = async words => {
    await topic.click();
    await page.keyboard.type(words);
    await page.keyboard.press("Enter");
    await gone(page, ".pop");
  };
  await shows(page, "The medieval church", `${PANEL} ${topicOf("q")}`);
  await topic.click();
  await page.keyboard.press("Enter");                        // nothing typed, then nothing found: the topic it has stays
  await page.keyboard.type("no such topic");
  await page.keyboard.press("Enter");
  await page.keyboard.press("Escape");
  await gone(page, ".pop");
  await shows(page, "The medieval church", `${PANEL} ${topicOf("q")}`);
  await find("succession");
  await shows(page, "Succession problem, 1286–1292", `${PANEL} ${topicOf("q")}`);
  assert.ok(await topic.evaluate(b => b === document.activeElement), "the keyboard is back on the topic");
  await topic.click();
  await page.click('.pop [data-v="GWAR.economy"]');
  await gone(page, ".pop");
  await save(page);
  await reload(page);
  await shows(page, "Wartime economy", `${PANEL} ${topicOf("q")}`);
});

web("a question with parts starts with its first marked part's details, each part's topic in its table", { ...STILL, at: edit(TRAIN) }, async page => {
  await shows(page, "Part (a)", PANEL);
  assert.equal(await page.locator(`${PANEL} ${marksField("a")}`).inputValue(), "4");
  await page.click('[data-dt-act="top"]');
  await page.click(`.dt-win ${topicOf("b.i")}`);
  await page.click('.pop [data-v="ODU.forces"]');
  await gone(page, ".pop");
  await page.keyboard.press("Escape");
  await gone(page, ".dt-win");
  await page.click('.ed-orow[data-k="b.i"]');
  await shows(page, "Part (b)(i)", PANEL);
  await shows(page, "Forces, energy and power", `${PANEL} ${topicOf("b.i")}`);
});

web("only the question types a course uses are offered", { ...STILL, at: "higher-french/edit/modern_2026_p2_q1" }, async page => {
  const types = await page.locator(`${PANEL} select[data-dt="kind"] option`).evaluateAll(l => l.map(o => o.value).filter(Boolean).sort());
  assert.deepEqual(types, ["evaluation", "translation", "understanding", "writing"]);
});

web("a number typed out of range keeps the text on its page and readable", { ...STILL, at: edit(TRAIN) }, async page => {
  await run(page, STEM, "A train consists").click();
  await page.click('[data-ed="layout"]');
  const field = k => page.locator(`[data-ed-prop="${k}"]`);
  const type = async (k, v) => { await field(k).fill(v); await field(k).press("Enter"); await idle(page); };
  const lines = async () => (await words(page, STEM)).filter(w => /A train consists|accelerating along/.test(w.text));
  const before = await lines(), size = await field("size").inputValue();
  await type("x", "9999");
  assert.ok((await lines())[0].x < 1, "its start is on the page");
  assert.ok(Number(await field("x").inputValue()) < 1000, `X says where it is (${await field("x").inputValue()})`);
  await type("lf", "-3");
  const [one, two] = await lines();
  assert.ok(two.y > one.y, "its lines are in order");
  await type("x", "-9999");
  assert.ok(Math.max(...(await lines()).map(w => w.right)) > 0, "its end is on the page");
  await type("size", "abc");
  assert.equal(await field("size").inputValue(), size, "words are no size");
  for (let i = 0; i < 3; i++) await page.click('[data-ed="undo"]');
  still(before, await lines());
  await field("x").fill("60");                               // from one field straight to another: both are taken
  await field("y").click();
  await page.keyboard.press("Control+a");
  await page.keyboard.type("5");
  await page.keyboard.press("Enter");
  await idle(page);
  assert.deepEqual([await field("x").inputValue(), await field("y").inputValue()], ["60", "5"]);
});

web("a part moved down takes its marking with it, and a deleted one takes its marks", { ...STILL, at: edit(TRAIN) }, async page => {
  await page.click(`${part("a")} [data-pt="op"][data-op="down"]`);
  await until(page, s => /Determine the tension/.test(document.querySelector(s)?.innerText), part("b"));
  assert.deepEqual(await parts(page), ["(a)", "(a)(i) 3 marks", "(a)(ii) 2 marks", "(b) 4 marks"]);
  assert.match(await page.locator('.ed-block[data-ms="b"]').innerText(), /3·0759/, "part (b)'s marking is the tension's");
  await press(page, page.locator(`${part("a.i")} [data-pt="rowmenu"]`));
  await page.click('.pop-item[data-op="remove"]');
  await until(page, () => document.querySelectorAll(".ed-block[data-ms]").length === 2);
  await savedPage(page);
  await shows(page, "Total 6");
  assert.doesNotMatch(all(await words(page, QUESTION)), /sounds a whistle/, "the deleted part is gone");
});

const RESET = '[data-ed="reset"]';
web("only what the original has is reset to it, wherever its part has gone", { ...STILL, at: edit(TRAIN) }, async page => {
  const TENSION = "Determine the tension", unoffered = async what => assert.equal(await page.locator(RESET).count(), 0, `no reset for ${what}`);
  const right = () => page.click('[data-ed="prop"][data-p="align"][data-v="r"]');
  await page.click(`${part("a")} [data-pt="op"][data-op="down"]`);
  await run(page, part("b"), TENSION).click();
  await unoffered("an unchanged text of a part moved down");
  const moved = await words(page, part("b"));
  await right();
  await page.click(RESET);
  still(moved, await words(page, part("b")));
  await unoffered("a text just reset");

  await press(page, page.locator(`${part("b")} [data-pt="rowmenu"]`));
  await page.click('.pop-item[data-op="indent"]');
  await run(page, part("a.iii"), TENSION).click();
  const under = await words(page, part("a.iii"));
  assert.ok(under.find(w => w.text.includes(TENSION)).x > moved.find(w => w.text.includes(TENSION)).x + 0.02, "further in, as (iii)");
  await right();
  await page.click(RESET);
  still(under, await words(page, part("a.iii")));

  await page.click('[data-ed="dup"]:visible');
  await until(page, ([s, t]) => [...document.querySelectorAll(`${s} .run`)].filter(e => e.textContent.includes(t)).length === 2, [part("a.iii"), TENSION]);
  await unoffered("a duplicate");
});

web("a copy made after a part is deleted isn't taken for something the part had", { ...STILL, at: edit(TRAIN) }, async page => {
  const marking = '.ed-block[data-ms="a"]';
  await press(page, page.locator(`${part("b.ii")} [data-pt="rowmenu"]`));
  await page.click('.pop-item[data-op="remove"]');
  await gone(page, part("b.ii"));
  const answer = run(page, marking, "Accept 3·1");
  await press(page, answer);
  await press(page, answer, 2);
  await page.keyboard.press("Escape");
  await page.click('[data-ed="dup"]:visible');
  await until(page, s => [...document.querySelectorAll(`${s} .run`)].filter(e => e.textContent.includes("Accept 3·1")).length === 2, marking);
  assert.equal(await page.locator(RESET).count(), 0, "no original to reset it to");
});

web("deleting one of an either/or question's parts and undoing it leaves its marks as they were", { ...STILL, at: "n5-history/edit/modern_2023_p1_q30" }, async page => {
  await shows(page, "Parts 5 marks");
  await press(page, page.locator(`${part("b")} [data-pt="rowmenu"]`));
  await page.click('.pop-item[data-op="remove"]');
  await gone(page, part("b"));
  await page.click('[data-ed="undo"]');
  await page.locator(part("b")).waitFor();
  await shows(page, "Parts 5 marks");
  await page.click('.ed-orow[data-k="b"]');
  await page.click('[data-dt-act="marks"][data-k="b"][data-d="-1"]');
  await page.click('[data-dt-act="marks"][data-k="b"][data-d="1"]');
  await savedPage(page);
  await shows(page, "Total 5");
});

for (const [course, header] of [["higher-history", /Question\s*Expected response\s*Max\s*mark\s*Additional guidance/], ["ah-design-and-manufacture", null]])
  web(`a new question's marking has its columns, and its parts ask for marks (${course})`, { ...STILL, at: `${course}/library` }, async page => {
    await writeNew(page);
    await page.keyboard.type("Explain the reasons.");
    await page.keyboard.press("Escape");
    const row = page.locator('.ed-block[data-ms="q"]');
    if (header) assert.match((await row.innerText()).replace(/\s+/g, " "), header);
    assert.equal(await row.locator(".table:has(.slot-num) .text").count(), 2, "a place for the answer and one for the guidance");
    await page.click('[data-pt="op"][data-op="parts"]');
    assert.deepEqual(await parts(page), ["(a) 0 marks", "(b) 0 marks"]);
    await page.click('[data-dt-act="marks"][data-k="a"][data-d="1"]');
    await page.click('[data-dt-act="marks"][data-k="a"][data-d="1"]');
    const max = await page.locator('.ed-block[data-ms="a"] .run', { hasText: /^mark$/i }).first().boundingBox(), two = await page.locator('.ed-block[data-ms="a"] .slot-marks').boundingBox();
    assert.ok(Math.abs(two.x + two.width / 2 - max.x - max.width / 2) < 12, `its marks are under "Max mark" (${two.x}, ${max.x})`);
  });

// what can be picked as an answer space, each with its height
const answerSpaces = page => page.locator(".ed-sp").evaluateAll(l => l.map(e => Math.round(e.getBoundingClientRect().height)));
const TRIM = '[data-ed="trimsp"]';
web("a course answered in a lined booklet has no answer spaces to edit, in its questions or a new one's parts", { ...STILL, at: "higher-geography/edit/modern_2026_p1_q1" }, async page => {
  await page.locator(`${STEM} .run`).first().waitFor();
  assert.deepEqual(await answerSpaces(page), [], "none on the paper's question");
  assert.ok(await page.locator(TRIM).isHidden(), "nothing to trim");
  await visit(page, "higher-history/library");
  await writeNew(page);
  await page.keyboard.type("Explain the reasons.");
  await page.keyboard.press("Escape");
  await page.click('[data-pt="op"][data-op="parts"]');
  assert.deepEqual(await parts(page), ["(a) 0 marks", "(b) 0 marks"]);
  assert.deepEqual(await answerSpaces(page), [], "none under the new parts");
  assert.ok(await page.locator(TRIM).isHidden(), "nothing to trim in the new question");
});

web("a character grid is an answer space, made blank and deleted, in a course answered in a lined booklet", { ...STILL, at: "higher-mandarin-simplified/edit/modern_2026_p2_q2" }, async page => {
  const grid = page.locator(".ed-sp");
  await grid.waitFor();
  assert.ok(await page.locator(TRIM).isVisible(), "a long one can be trimmed");
  await grid.click({ position: { x: 40, y: 12 } });   // (its middle is the fold, which shows it whole)
  await page.click('[data-ed="spkind"][data-v="blank"]');
  assert.ok((await answerSpaces(page))[0] > 20, "still there when blank");
  await page.click('[data-ed="spdel"]');
  await gone(page, ".ed-sp");
  assert.ok(await page.locator(TRIM).isHidden(), "nothing left to trim");
  await page.click('[data-ed="undo"]');
  await grid.waitFor();
  assert.ok((await answerSpaces(page))[0] > 20, "back with Undo");
});

web("another right answer is the one marked", { ...STILL, at: edit(CAR) }, async page => {
  await page.click('[data-ed="answer"][data-v="C"]');
  await savedPage(page);
  await page.keyboard.press("m");
  await until(page, () => document.querySelector(".answer-box"));
  const a = await page.locator(".answer-box").first().boundingBox(), c = await page.locator(`${QUESTION} .run`, { hasText: "90 m" }).locator("visible=true").first().boundingBox();
  assert.ok(a.y < c.y + c.height / 2 && a.y + a.height > c.y + c.height / 2, `90 m is boxed (the box is at ${a.y}, 90 m at ${c.y})`);
});

// ---------- the settings of what's selected ----------
const NUCLEUS = "modern_2026_p2_q6", MASSES = part("a.ii");   // (a)(ii) has a table of two columns and three rows
const SETTINGS = '[data-ed-panel="props"] > *';

web("the settings of what's selected never cover the question on an iPad", { ...IPAD, ...STILL, at: edit(NUCLEUS) }, async page => {
  const clear = async (what, named) => {
    await shows(page, named, SETTINGS);
    const row = await page.locator(SETTINGS).boundingBox(), desk = await page.locator(".ed-desk").boundingBox();
    assert.ok(row.height > 20 && row.y + row.height <= desk.y, `${what}: the settings end at ${row.y + row.height}, the question starts at ${desk.y}`);
  };
  await press(page, run(page, MASSES, "The energy released"));
  await page.click('[data-ed="prop"][data-p="align"][data-v="r"]');
  await clear("a changed text", "Reset");
  await page.keyboard.down("Shift");
  await press(page, run(page, MASSES, "Calculate the mass"));
  await page.keyboard.up("Shift");
  await clear("two items", "2 items");
  await page.keyboard.press("Escape");
  await press(page, run(page, MASSES, /^Particle$/));
  await clear("a table", "Table");
  await press(page, run(page, MASSES, "Mass (kg)"));
  await page.locator(".ed-tbsel").waitFor();
  await clear("a table's cell", "Table");
  await visit(page, edit(CAR));
  await press(page, run(page, STEM, "83 m"));
  await clear("an option", "Option B");
});

web("a table's sizes, borders and cells are changed from its settings", { ...STILL, at: edit(NUCLEUS) }, async page => {
  const bars = () => page.locator(".ed-tbbar.col").evaluateAll(l => l.map(e => e.getBoundingClientRect().width));
  await press(page, run(page, MASSES, /^Particle$/));
  await press(page, run(page, MASSES, "Mass (kg)"));
  const was = await bars();
  await page.click('[data-ed="layout"]');
  await page.locator('[data-tbsize="c"]').fill("220");
  await page.keyboard.press("Enter");
  await until(page, w => document.querySelectorAll(".ed-tbbar.col")[1].getBoundingClientRect().width > w + 20, was[1]);
  await page.click('[data-tb="cells"]');
  await page.click('.pop [data-tb="evencols"]');
  await until(page, () => { const [a, b] = [...document.querySelectorAll(".ed-tbbar.col")].map(e => e.getBoundingClientRect().width); return Math.abs(a - b) < 1; });

  await page.click('[data-tb="walls"]');
  await page.click('.pop [data-tb="lines-none"]');
  await until(page, () => document.querySelectorAll(".pop [data-tbwall]").length === 4 && !document.querySelector(".pop [data-tbwall]:checked"));
  await page.click('.pop [data-tb="lines-outer"]');
  await until(page, () => document.querySelectorAll(".pop [data-tbwall]:checked").length === 4);
  await page.keyboard.press("Escape");

  await page.click('[data-bar="r"][data-k="0"]');
  await page.click('[data-tb="cells"]');
  await page.click('.pop [data-tb="merge"]');
  await until(page, () => document.querySelector(".ed-tbsel").getBoundingClientRect().width > 1.9 * document.querySelector(".ed-tbbar.col").getBoundingClientRect().width);
});

web("Layout stays open for one item, and closes for the next", { ...STILL, at: edit(NUCLEUS) }, async page => {
  const X = '[data-ed-prop="x"]', one = run(page, MASSES, "The energy released"), other = run(page, MASSES, "Calculate the mass");
  await press(page, one);
  await page.click('[data-ed="layout"]');
  const x = Number(await page.locator(X).inputValue());
  for (let i = 0; i < 2; i++) await page.click('[data-ed="nudge"][data-x="1"]');
  assert.equal(Number(await page.locator(X).inputValue()), Math.round((x + 1) * 100) / 100, "X after two moves of 0.5 pt");
  await press(page, other);
  await gone(page, X);
  await press(page, one);
  await gone(page, X);
  await page.click('[data-ed="layout"]');
  await page.locator(X).waitFor();
  await reload(page);
  await press(page, other);
  await page.locator('[data-ed="layout"]').waitFor();
  await gone(page, X);
});

web("what's selected hides nothing above it", { ...STILL, at: edit(CAR) }, async page => {
  const dark = async at => (await screen(page)).share(await at.boundingBox(), ([r, g, b]) => r + g + b < 300);
  const same = (now, was, what) => assert.ok(was > 0.03 && Math.abs(now - was) < 0.03, `${what}: ${now.toFixed(3)} of it is dark, ${was.toFixed(3)} before`);
  const letter = run(page, STEM, /^A$/), a = await dark(letter);
  await press(page, run(page, STEM, "83 m"));
  same(await dark(letter), a, "option A's letter");
  await visit(page, edit(NUCLEUS));
  const sentence = run(page, MASSES, "The table shows");
  await sentence.scrollIntoViewIfNeeded();
  const s = await dark(sentence);
  await press(page, run(page, MASSES, "Mass (kg)"));
  same(await dark(sentence), s, "the sentence over the table");
  const tag = await page.locator(".ed-selbox .ed-tag").boundingBox(), add = await page.locator('[data-tb="addcol"]').boundingBox();
  assert.ok(tag.x >= add.x + add.width, "the table's name is clear of the button that adds a column");
});

web("the name of what's selected never makes the page wider", { ...IPAD, ...STILL, at: edit(NUCLEUS) }, async page => {
  const wide = () => page.locator(".ed-desk").evaluate(e => e.scrollWidth);
  const was = await wide(), texts = page.locator('.ed-block[data-ms="a.ii"] .run');
  await press(page, texts.last());
  await page.locator(".ed-selbox .ed-tag").waitFor();
  assert.equal(await wide(), was, "the width scrolled");
});

// ---------- keeping work ----------
web("work not saved is there after a reload, until it's discarded", { ...STILL, at: edit(TRAIN), clock: true }, async page => {
  await type(page, run(page, STEM, "friction"), " The day is calm.");
  await page.keyboard.press("Escape");
  await page.clock.runFor(1000);
  await reload(page);
  await shows(page, "The day is calm.", STEM);
  await page.click('[data-ed="more"]');
  await page.click('[data-ed="leave"]');
  await page.click('[data-dlg="1"]');
  await visit(page, edit(TRAIN));
  await shows(page, FRICTION, STEM);
  assert.doesNotMatch(await page.locator(STEM).innerText(), /The day is calm/, "discarded for good");
});

web("a question written from nothing is kept, and goes into a paper", { ...STILL, at: "higher-physics/library" }, async page => {
  await page.click('[data-act="new-question"]');
  await page.click('[data-dlg="2"]');
  await typing(page);
  await page.keyboard.type("Which of these is a vector?");
  const option = k => page.locator(`${STEM} .ed-empty-text`, { hasText: `Option ${k}` });
  await press(page, run(page, STEM, /^A$/));       // the whole option, then its text
  assert.equal(await page.evaluate(() => document.activeElement.isContentEditable), false, "one click only selects the option");
  await press(page, option("A"));
  await typing(page);
  await page.keyboard.type("mass");
  await press(page, option("B"), 2);
  await typing(page);
  await page.keyboard.type("speed");
  await page.keyboard.press("Tab");
  await page.keyboard.type("velocity");
  await page.keyboard.press("Shift+Tab");
  await page.keyboard.type(" of light");
  await page.keyboard.press("Escape");
  await page.click('[data-ed="answer"][data-v="C"]');
  await save(page);
  await page.click('[data-ed="back"]');
  await shows(page, "My questions 1");
  await page.locator('[data-lb-open^="q:"]').getByText("your own").click();
  await shows(page, "Which of these is a vector?");
  const list = await words(page, QUESTION), y = t => list.find(w => w.text.includes(t))?.y;
  assert.ok(y("mass") < y("speed of light") && y("speed of light") < y("velocity"), `each option has its own words (${all(list)})`);
  await page.click("[data-add]");
  await page.click('[data-go="build"]:visible');
  await shows(page, "1 question · 1 mark");
});

const MINE = '[data-lb-open^="q:"]';
web("a new question left without saving is in My library as it was typed, and one discarded isn't", { ...STILL, at: "higher-history/library" }, async page => {
  await writeNew(page);
  await page.keyboard.type("Explain the reasons.");
  await page.keyboard.press("Escape");
  await page.click('[data-pt="op"][data-op="parts"]');
  await shows(page, "Undo", ".toast");
  await page.click('[data-ed="back"]');
  await shows(page, "My questions 1");
  await shows(page, "Explain the reasons.", MINE);
  assert.equal(await page.locator(".toast", { hasText: "Undo" }).count(), 0, "the editor's Undo went with it");
  await reload(page);
  await page.locator(MINE).getByText("your own").click();
  await page.click('[data-act="edit"]:visible');
  await shows(page, "Saved", "[data-ed-status]");
  assert.deepEqual(await parts(page), ["(a) 0 marks", "(b) 0 marks"], "its parts too");
  await visit(page, "higher-history/library");
  await shows(page, "My questions 1");

  await writeNew(page);
  await page.keyboard.type("Not this one.");
  await page.keyboard.press("Escape");
  await page.click('[data-ed="more"]');
  await page.click('[data-ed="leave"]');
  await page.click('[data-dlg="1"]');
  await shows(page, "My questions 1");
  await reload(page);
  await shows(page, "My questions 1");
  assert.equal(await page.locator(MINE).count(), 1, "only the first");
});

web("a new question is kept when its tab closes, if anything was typed", { ...STILL, at: "higher-history/library" }, async page => {
  await writeNew(page);
  await page.keyboard.type("Explain the reasons.");
  await page.keyboard.press("Escape");
  await visit(page, "higher-history/library");
  await shows(page, "My questions 1");
  await shows(page, "Explain the reasons.", MINE);
  await writeNew(page);
  await visit(page, "higher-history/library");
  await shows(page, "My questions 1");
  assert.equal(await page.locator(MINE).count(), 1, "nothing for the one left blank");
});

web("a question edited from a paper takes the original's place in it", { ...STILL, at: paperAt("ApCA1B") }, async page => {
  await page.locator(`[role="listitem"][data-id="${TRAIN}"]`).hover();
  await page.click(`[data-act="bd-qmenu"][data-id="${TRAIN}"]`);
  await page.click('.pop [data-act="edit"]');
  await type(page, run(page, STEM, "friction"), " The day is calm.");
  await save(page);
  await page.click('[data-ed="back"]');
  await shows(page, "2 questions · 23 marks");
  await shows(page, "The day is calm.");
  const ids = await page.locator('[role="listitem"][data-id]').evaluateAll(l => l.map(e => e.dataset.id));
  assert.ok(ids.length === 2 && ids[0].startsWith("local-") && ids[1] === "modern_2026_p2_q1", `your copy, then the other (${ids})`);
});

web("on an iPad a tap picks, a drag moves what's picked, and elsewhere it scrolls", { ...STILL, at: edit(TRAIN), ...IPAD, browser: "chromium" }, async page => {
  await page.locator(`${STEM} [data-id="${FIGURE}"]`).tap();
  await page.locator('.ed-over [data-h="se"]').waitFor();
  const was = await box(page, FIGURE), [x, y] = [was.x + was.width / 2, was.y + was.height / 2];
  await touches(page, [[[x, y], [x + 30, y + 45]]]);
  const moved = await box(page, FIGURE);
  assert.ok(Math.abs(moved.x - was.x - 30) < 8 && Math.abs(moved.y - was.y - 45) < 8, `moved with the finger, near enough to snap (${moved.x - was.x}, ${moved.y - was.y})`);
  const line = await run(page, STEM, "A train consists").boundingBox(), heading = await box(page, "o2");
  const paper = await run(page, STEM, "friction").boundingBox();
  await touches(page, [[[paper.x + 100, paper.y + 5], [paper.x + 100, paper.y - 145]]]);
  await until(page, ([s, y]) => document.querySelector(`${s} .run`).getBoundingClientRect().y < y - 80, [STEM, line.y]);
  const [figure, words] = await page.locator(`${STEM} [data-id="${FIGURE}"], ${STEM} [data-id="o2"]`).evaluateAll(l => l.map(e => e.getBoundingClientRect().y).sort((a, b) => b - a));
  near(figure - words, moved.y - heading.y, "the figure stayed where it was put, the sheets scrolling");
});
