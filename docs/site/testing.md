# Testing the website

The website's tests (`tests/`) use the built site in a real browser, as a student or teacher does. A good test does a
whole task, checks what the page shows, and fails when that task breaks. It says nothing about how the code does it.

Contents:

- [Running the tests](#running-the-tests)
- [Tests come first](#tests-come-first)
- [What to test](#what-to-test)
- [What not to test](#what-not-to-test)
- [Writing a test](#writing-a-test)
- [Speed](#speed)
- [An example](#an-example)

## Running the tests

The tests need a build (`site/build.py`).

| Command | What it runs |
|---|---|
| `npm test` | Every `tests/*.test.mjs` |
| `node tests/run.mjs [WORD…]` | A word naming a file (`builder`, `practice`…) runs that file, any other the tests whose names hold it |
| `TEST_BROWSER=firefox npm test` | The tests in Firefox, which takes about twice as long. Chromium by default |
| `JOBS=2 node tests/run.mjs` | Two tests at a time; by default half the cores, at most eight, and no more than the free memory holds at 0.75 GB each (`GB_PER_JOB`) |
| `node tests/page-states.mjs TAG [BASE]` | No checks: saves many pages' DOM and screenshots in `tests/out/states/`, and with `BASE` names each that differs. For a change meant to alter nothing |

The build is copied and served once for the whole run (`tests/serve.mjs`), so a build made meanwhile doesn't affect it.
The server stops when the run ends, even if the run is killed (`site/serve.py --with-parent`).
The runner names each test over 5 seconds, and refuses a test file with a wait, a timer or a timeout in it. A failed
browser test's screen is in `tests/out/fail/`.

The helpers are in `tests/site.mjs`:

| Helper | What it does |
|---|---|
| `web(name, options, fn)` | A test with a new page and empty storage. It also fails on a page or console error, a failed request, a request to another site, or a data file without `?v=` |
| `IPAD`, `PHONE` | `web()` options for those screens |
| `visit(page, at)`, `reload(page)` | Opens an address afresh, or the same page again, and goes on once it's drawn |
| `shows(page, text, sel)` | Goes on once the page, or what `sel` finds, shows the text |
| `gone(page, sel)` | Goes on once nothing `sel` finds is shown |
| `until(page, fn, arg)` | Goes on once `fn(arg)` is true in the page |
| `idle(page)` | Goes on once nothing is loading and the fonts are in |
| `screen(page)` | The colours on the screen: `rgb(x, y)`, and `share(box, yes)`, how much of a box is a colour |
| `touches(page, fingers)` | Real fingers, for a drag or a pinch, in Chromium only (`browser: "chromium"`) |
| `elsewhere()` | In a test's second argument: a page with storage of its own, as on another device |
| `paperAt(codes, layout, title)` | A Higher Physics paper's address, as a shared link gives it |
| `download(page, act)` | The file that `act` downloads: its `name`, and the `path` it's at |
| `happens(from, event)` | Goes on once a program or connection that the test started sends the event |
| `openContext(options)` | A page outside a test, for a script |

A step that never shows its result fails after 4 seconds, a page that never loads after 10, and a file that's never made
after 20.

## Tests come first

Plan and write a feature's tests before its code. With no code to copy, a test can only say what the person should be
able to do, and it catches faults while the feature is built.

1. List what the person will do, what they should see, and what must stay as it is. Each line is a test or a step of one.
2. Choose the names the test needs, such as a new button's `data-act`. The code then uses them.
3. Write the tests and run them. Each must get through its set-up and stop at the first step that needs the feature. If
   it stops earlier, the test is wrong. If it passes, it doesn't test the feature.
4. Build the feature until the tests pass. Don't change a test to suit the code. Change it only when what the person
   should see has changed.

A first failure shows only that the feature is missing. It doesn't show that the later checks are right, so make those
exact: "the drawing is within 1 px of where it was", not "there is a drawing".

**Something that must not change** can be tested before the work starts, and passes then. It has to keep passing
throughout.

**A fault** gets a check in the test that already does that task, made before the fault is fixed, so that it fails first:

1. Find the test by searching for the actions and the feature the fault is in.
2. Add the step and the check where that test has the page in the right state. Rename the test if its name no longer
   covers what it checks.
3. Write a new test only if none does the task, or if the fault needs a page of its own, such as another screen.

Leave the check out if the fault can't come back in a way a person would notice, such as a wrong word or a margin.

**A feature that already exists** is tested the same way: from what the person should see, without reading its code. If
the test fails, find out which is wrong, the test or the site.

When a later change breaks a test:

- If the person would notice the difference and it's meant, change the test.
- If they'd notice and it isn't meant, fix the site.
- If they wouldn't notice, the test checks the wrong thing. Rewrite it or delete it.

A test that sometimes fails checks the page before it's ready, or has found a real fault. Don't add a pause, repeat it
until it passes or lengthen its timeout.

## What to test

Start from what would go wrong for the person using the site, not from the code. Three kinds of test find most faults:

- **A whole task.** Filter Browse, add three questions, open the builder and print. Draw on a question, reload and find
  the drawing still there.
- **Something that must not change.** Measure the page, do something that shouldn't affect it, and measure again. Zooming
  leaves every line of a question where it was. Showing the marking scheme leaves a drawing on its question.
- **Work that must not be lost.** Drawings, marks, papers and settings are the same after a reload.

Put a test at the size of screen where the fault would show:

| Screen | `web()` options |
|---|---|
| Laptop | None: 1400 × 900 is the default |
| iPad held sideways, in Safari | `IPAD`: 1180 × 708, with touch |
| Phone | `PHONE`: 390 × 800, with touch |

## What not to test

- **A copy of the code.** A test that works out its answer the way the site does passes when both are wrong. One that
  repeats a list, a count or a setting from the code or the data fails only when somebody changes it on purpose.
- **An internal function or variable.** It breaks when the code is tidied and passes when the page is broken. The
  exceptions are the rendering core, the calculator's working-out (`calcmaths.js`) and the build's files, which have
  exact outputs and need no page.
- **The site's wording, or that a button or class exists.** Use the button and check what it does.
- **Every paper, course or screen.** Choose one question or paper that has the case, and the one screen where it's most
  likely to fail, such as the narrowest. Add another only if the fault depends on it. Print one exam at most in the whole
  suite.
- **A stored screenshot.** It fails on every deliberate change of look. Compare the page with itself, before and after.
- **What another test already covers.** Widen that test instead.

## Writing a test

1. Name the test after what the person can rely on: "a drawing is kept over a reload".
2. Open the page at its address with `at`. For a test further into a task, set up the earlier steps the quickest way,
   such as an address or `page.evaluate`, as long as another test does those steps by hand.
3. Do what you're testing with real input: `page.click`, `page.mouse`, `page.keyboard`, `page.touchscreen`. Never call
   the site's own function for it. A direct call works even when the button is covered, off the screen or not connected.
4. Never use a wait, a timer or anything like one: no `waitForTimeout`, `setTimeout` or `setInterval`, no timeout of
   the test's own, no loop that tries again. Where the page has to load or draw, go on as soon as it shows the result,
   with `shows`, `until` or `idle`. Where the site itself delays something, move the page's clock on with `clock: true` and
   `page.clock`, which takes no real time.
5. Check what the person would notice: what's shown, where it is, how big it is, what's in the printed file, or what's
   there after a reload.
6. Give each check a message that says what's wrong and the value seen.

**Expected answers** come from outside the site's code: the printed paper, a sum you do by hand, or the page as it was a
moment before. Write the answer in the test. Choose a question by its id, so that you can look its answer up in the paper.

**Finding things on the page.** Use the attributes that name an action (`data-act`, `data-ink`, `data-ed`) or a thing
(`.sheet[data-q]`). Don't use the visible text, or a chain of classes that a change of layout would break.

**Measurements** need a tolerance, since browsers round. Make it smaller than anyone could see and larger than the
rounding, such as 1 px.

## Speed

The tests must be fast enough to run after every change. A test that's slow for what it catches doesn't go in.

- Keep a test under 5 seconds run alone. A slower one needs a good reason, such as printing the one exam.
- Before you add a test, look for one that opens the same page. A new page, a reload or an address opened afresh costs
  about half a second, and is most of what a short test takes. A click to another page of the site costs about a
  twentieth of that.
- Check one feature's rules one after another in one test, with a blank line between them. Put the ones most likely to
  fail alone in tests of their own: the first failure hides the rest.
- Don't join tests of different features to save time.
- Open a second page, or one `elsewhere()`, only when the test is about two of them, such as a shared link.

## An example

This test measures everything drawn on a question, zooms with the mouse wheel, and measures again. It names none of the
site's functions, so it holds however zooming is written.

```js
import { web, until, assert } from "./site.mjs";

const layout = page => page.locator(".main .sheet").first().evaluate(sheet => {
  const s = sheet.getBoundingClientRect();
  return [...sheet.querySelectorAll("text, img, svg, span")].map(el => el.getBoundingClientRect())
    .flatMap(r => [r.left - s.left, r.top - s.top, r.width].map(v => v / s.width));
});

web("zooming a question moves nothing on it", { at: "higher-physics/question/modern_2026_p1_q1" }, async page => {
  const sheet = page.locator(".main .sheet").first();
  const before = await layout(page), { width } = await sheet.boundingBox();
  await sheet.hover();
  await page.keyboard.down("Control");
  await page.mouse.wheel(0, -200);
  await page.keyboard.up("Control");
  await until(page, w => document.querySelector(".main .sheet").getBoundingClientRect().width > w * 1.2, width);
  const after = await layout(page);
  assert.ok(before.length && after.length === before.length, "the same things drawn");
  const moved = Math.max(...after.map((v, i) => Math.abs(v - before[i])));
  assert.ok(moved < 0.002, `moved by ${moved} of the sheet's width`);
});
```
