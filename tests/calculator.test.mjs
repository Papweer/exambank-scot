import { test } from "node:test";
import fs from "node:fs";
import { web, shows, reload, assert, PHONE } from "./site.mjs";

// The answers are those the fx-991CW+ UK's manual prints for the same calculation, or sums done by hand

// ---------- the working-out, which needs no page ----------
const CM = new Function(`${fs.readFileSync(new URL("../site/js/calcmaths.js", import.meta.url), "utf8")}; return CM;`)();
// A calculation as it's typed: text, and what has places to fill in
const row = (...of) => of.flatMap(k => typeof k === "string" ? k.match(/(?:sin|cos|tan)(?:⁻¹)?\(|log\(|ln\(|ˣ?√\(|\^\(|Ans|⁻¹|./gu) ?? [] : [k]);
const slots = t => (...s) => ({ t, s: s.map(r => Array.isArray(r) ? row(...r) : row(r)) });
const [frac, mixed, root, nroot, pow, log, e10] = ["frac", "mixed", "root", "nroot", "pow", "log", "e10"].map(slots);
const none = { x: 0, e: null };
const works = (list, { unit = "D", ...how } = {}) => {
  for (const [want, ...of] of list) {
    const sum = row(...of), typed = CM.text(sum);
    let got;
    try { got = CM.text(CM.show(CM.work(sum, { ans: none, unit }).v, how)); } catch (err) { got = err.error ?? err; }
    assert.equal(got, want, typed);
  }
};

test("sums, fractions, powers and roots give a Casio's exact answers", () => works([
  ["36", "7×8−4×5"], ["120", "4×sin(30)×(30+10×3"], ["3/2", "3÷2"], ["31/2", "15.5"], ["1/10", "1−0.9"], ["1", "1÷3×3"], ["13/6", frac("2", "3"), "+", mixed("1", "1", "2")],
  ["15625", "(5²)", pow("3")], ["16", "(1+1)", pow("2+2")], ["1/10", "10", pow("-1")], ["1/4", "4⁻¹"], ["2", "4", pow("0.5")], ["-2", "(-8)", pow([frac("1", "3")])], ["2", nroot("5", "32")],
  ["3√2", root("2"), "×3"], ["2√2", root("8")], ["3/4", root([frac("9", "16")])], ["45√3+10√2", "10", root("2"), "+15×3", root("3")], ["-√5+2√2", frac("3", [root("5"), "+2", root("2")])],
  ["3129.089165", "99", root("999")],                      // (its root is too large to show)
  ["123457/123456", "123457÷123456"], ["1.00000081", "1234568÷1234567"],   // (the second's fraction is too long)
  ["1.2676506×10^30", "2", pow("100")], ["1.428571429×10^-13", "1÷7000000000000"], ["1×10^11", "99999999999"], ["0.000000005", "0.000000005"], ["1.6×10^-19", "1.6", e10("-19")],
]));

test("a calculation is worked out in a Casio's order", () => {
  works([
    ["-4", "−2²"], ["4", "(−2)²"], ["-6", "2×−3"], ["14", "2+3×4"], ["14", "2(3+4"], ["64", "2", pow("3"), "²"], ["0.9549296586", "6÷2π"],
    ["1/2", "100÷2", e10("2")], ["2/15", frac(["4", e10("7")], ["3", e10("8")])], ["101", "1+1", e10("2")],
  ]);
  const divided = row("6÷2(1+2)");
  assert.deepEqual(CM.work(divided, { ans: none, unit: "D" }).brackets.map(([r, from, to]) => [r === divided, from, to]), [[true, 2, 8]], "brackets go round 2(1+2)");
});

test("angles, logarithms, π and e are as on a Casio", () => {
  works([
    ["1/2", "sin(30"], ["(1+√2)/2", "sin(45)+", frac("1", "2")], ["√3/2", "cos(30"], ["√3", "tan(60"], ["(√6-√2)/4", "sin(15"], ["0", "cos(90"], ["0.3420201433", "sin(20"], ["1/2", "cos(360000060"],
    ["30", "sin⁻¹(0.5"], ["30", "cos⁻¹(", frac([root("3")], "2")], ["45", "tan⁻¹(1"],
    ["(1/6)π", "π÷6"], ["2π", "2π"], ["4.141592654", "π+1"], ["2.718281828", "e"],
    ["3", "log(1000"], ["4", "log(2,16"], ["4", log("2", "16")], ["4.49980967", "ln(90"], ["5", "ln(e", pow("5")], ["3", "log(8)÷log(2"],
    ["2°30′0″", "2°20°30°+0°9°30°"],
  ]);
  works([["1/2", "sin(π÷6"], ["0", "sin(π"], ["(1/6)π", "sin⁻¹(0.5"], ["0.8414709848", "sin(1"]], { unit: "R" });
  works([["0.5235987756", "π÷6"], ["0.005", "1÷200"], ["1.414213562", root("2")]], { decimal: true });
});

test("a mistake in a calculation is named", () => {
  works([["1÷0"], ["tan(90"], [root("-1")], ["10", pow("100")], ["0", pow("0")], ["ln(0"], ["(-8)", pow([frac("1", "2")])]].map(of => ["Math ERROR", ...of]));
  works([["2+"], ["2)"], ["1.2.3"], ["."], [frac("1", "")], ["(1,2)"], ["sin("]].map(of => ["Syntax ERROR", ...of]));
});

test("the number format, mixed numbers and the angle unit change an answer as on a Casio", () => {
  const as = (format, list) => works(list, { decimal: true, format });
  as("Norm 1", [["5×10^-3", "1÷200"], ["0.01", "1÷100"], ["0", "0"]]);
  as("Fix 3", [["0.167", "1÷6"], ["2.000", "1+1"], ["-0.500", "−1÷2"], ["1.000", "0.9996"], ["0.000", "−0.0004"], ["0.001", "0.0005"], ["1.235×10^10", "12345678901"]]);
  as("Fix 0", [["1", "0.5"], ["0", "0.4"], ["17", "16.7"]]);
  as("Fix 9", [["1234.500000", "1234.5"]]);                // (ten digits, the most shown)
  as("Sci 3", [["1.67×10^-1", "1÷6"], ["1.00×10^1", "9.999"], ["0.00×10^0", "0"]]);
  as("Sci 10", [["1.666666667×10^-1", "1÷6"]]);
  works([["1/6", "1÷6"], ["2.000", "1+1"], ["√2", root("2")]], { format: "Fix 3" });
  works([["(2 1/6)", "13÷6"], ["-(2 1/6)", "−13÷6"], ["1/6", "1÷6"], ["3", "3"]], { mixed: true });
  works([["1/2", "sin(100÷3"], ["100", "sin⁻¹(1"]], { unit: "G" });
});

test("a calculation in one line is worked out as the same one written as maths", () => {
  works([
    ["1/200", "1⌟200"], ["13/6", "2⌟3+1⌟1⌟2"], ["-1/2", "−1⌟2"], ["1/4", "1⌟2²"], ["1/9", "(1⌟3)²"], ["6", "2⌟3×9"], ["4.242640687", "√(2)×3"], ["2", "5ˣ√(32)"], ["16", "(1+1)^(2+2)"], ["9", "3^(2"],
    ["2/15", "4⏨7⌟3⏨8"], ["3/2000", "1.5⏨-3"], ["0.5235987756", "π÷6"], ["7.853981634", "5⌟2π"],
  ], { line: true });
  works([["Syntax ERROR", "1⌟"], ["Syntax ERROR", "1⌟2⌟3⌟4"], ["Syntax ERROR", "2⏨"], ["Math ERROR", "1⌟0"], ["Math ERROR", "2⏨100"]], { line: true });
  const sum = row("4⏨7⌟3⏨8");
  assert.deepEqual(CM.work(sum, { ans: none, unit: "D" }).brackets.map(([, from, to]) => [from, to]), [[0, 3], [4, 7]], "brackets go round each ×10");
});

// ---------- the calculator itself ----------
const SET = "higher-physics/practice#s-A0BApC!!1";
const SHEET = ".main .sheet";
const OPEN = '[data-act="pr-sheet"][data-v="calc"]:visible';
const open = async (page, press = "click") => {
  await page[press]('[data-act="pr-start"]');
  await page[press](OPEN);
  await page[press](".calc-screen");
};
// Its own keys by name, "shift π" for a gold one; and the keyboard's, a key a character
const tap = async (page, keys, press = "click") => {
  let shift = false;
  for (const k of keys.split(" ")) { await page[press](`.calc [data-${shift ? "alt" : "key"}="${k}"]`); shift = k === "shift"; }
};
const KEYS = { "→": "ArrowRight", "←": "ArrowLeft", "↑": "ArrowUp", "↓": "ArrowDown", "⌫": "Backspace", "⏎": "Enter", "≈": "Shift+Enter", "␡": "Delete", "⇤": "Home", "⇥": "End" };
const type = async (page, keys) => { for (const k of keys) await page.keyboard.press(KEYS[k] ?? k); };
const read = page => page.evaluate(() => [".calc-in", ".calc-out"].map(s => document.querySelector(s)?.ariaLabel));   // [what is typed, its answer]
const reads = async (page, keys, typed, answer = "") => { await type(page, keys); assert.deepEqual(await read(page), [typed, answer], keys); };

web("a calculation typed as it is printed can be changed anywhere in it", { at: SET }, async page => {
  await open(page);
  await reads(page, "3fr5→+2r2⏎", "3/(√5+2√2)", "-√5+2√2");
  await reads(page, "␡f7↓3⏎", "7/3", "7/3");
  await reads(page, "␡12←←9⇥3⌫⌫4", "914");
  await reads(page, "␡1f2→+3⌫⌫⌫", "1/()");               // (back into the fraction)
  await reads(page, "⌫", "1");
  await reads(page, "␡r9←←⌫→⌫⏎", "9", "9");               // (the root taken off what is in it)
  await reads(page, "+1⏎", "Ans+1", "10");
  await reads(page, "⏎", "Ans+1", "11");
  await reads(page, "←⌫5⏎", "Ans+5", "16");
  await reads(page, "5", "5");
  await reads(page, "␡6/2(1+2)⏎", "6÷(2(1+2))", "1");
  await type(page, "␡1+7f6←←");
  await tap(page, "shift ins root");
  assert.deepEqual(await read(page), ["1+√(7/6)", ""], "INS puts what follows in the root");
});

web("what is typed stays the same size once its answer is shown, and clear of it", { at: SET }, async page => {
  await open(page);
  const measure = () => page.evaluate(() => {
    const [row, out, screen] = [".calc-in > .calc-row", ".calc-out > .calc-row", ".calc-screen"].map(s => document.querySelector(s)?.getBoundingClientRect());
    return { height: row.height, clear: !out || row.right <= out.left || row.bottom <= out.top + 1, whole: !out || row.bottom <= screen.bottom && out.bottom <= screen.bottom };
  });
  for (const keys of ["1f2→+1", "r3f4→→+1f2", "3fr5→+2r2", "1f1+1f2"]) {
    await type(page, `␡${keys}`);
    const { height } = await measure();
    await type(page, "⏎");
    const after = await measure();
    assert.ok(Math.abs(after.height - height) < 0.5, `${keys}: ${height} px tall, then ${after.height}`);
    assert.ok(after.clear && after.whole, `${keys}: its answer is over it, or off the screen`);
  }
  await type(page, "␡1f1+1f2→→+1000000+1000000+1000000+1000000⏎");   // (tall and as wide as the screen: made smaller, clear of its answer)
  const wide = await measure();
  assert.ok(wide.clear && wide.whole, "a wide one is clear of its answer");
});

web("a mistake brings the calculation back with the cursor at it", { at: SET }, async page => {
  await open(page);
  await type(page, "14/0*2⏎");
  await shows(page, "Math ERROR", ".calc-screen");
  await tap(page, "ok");
  await reads(page, "←1⏎", "14÷10×2", "14/5");
  await type(page, "␡2+⏎");
  await shows(page, "Syntax ERROR", ".calc-screen");
  await tap(page, "back");
  await reads(page, "2⏎", "2+2", "4");
});

web("an answer changes to a decimal and back, and earlier ones are found again", { at: SET }, async page => {
  await open(page);
  await reads(page, "3/2≈", "3÷2", "1.5");
  await tap(page, "format");
  await reads(page, "", "3÷2", "3/2");
  await type(page, "2+2⏎88");
  await tap(page, "history");
  await reads(page, "", "2+2", "4");
  await reads(page, "↑", "3÷2", "3/2");
  await reads(page, "↑↓↓", "88");                          // (what was being typed is still there)
  await reads(page, "␡↑←+1⏎", "2+2+1", "5");
  await tap(page, "home up");
  await reads(page, "", "");
  await reload(page);
  await page.click(OPEN);
  await tap(page, "Ans exe");
  await reads(page, "", "Ans", "5");
});

// A setting by the numbers of its menus' rows, and back to the calculation
const set = async (page, numbers) => { await tap(page, "settings"); await type(page, `${numbers}␡`); };
const menu = page => page.evaluate(() => {
  const el = document.querySelector(".calc-list"), text = s => el?.querySelector(s)?.querySelector("span").textContent;
  return el && { name: el.ariaLabel, on: text(".on"), now: text('[aria-checked="true"]') };
});

web("a setting is found with the arrows, a number or a tap, and is saved", { at: SET }, async page => {
  await open(page);
  await type(page, "s30");
  await tap(page, "settings");
  assert.equal((await menu(page)).name, "Settings");
  await type(page, "⏎↓→↓");
  assert.deepEqual(await menu(page), { name: "Angle Unit", on: "Radian", now: "Degree" });
  await tap(page, "ok");
  assert.deepEqual(await menu(page), { name: "Angle Unit", on: "Radian", now: "Radian" });
  await tap(page, "back");
  assert.equal((await menu(page)).on, "Angle Unit");
  await type(page, "4");
  await page.click('.calc-list >> text="Mixed Number"');
  assert.equal((await menu(page)).now, "Mixed Number");
  await type(page, "←↑↑↑↑");                               // (round from the first to the last)
  assert.equal((await menu(page)).on, "×10 Key");
  await page.keyboard.press("Escape");
  assert.equal((await menu(page)).name, "Settings", "Esc goes back, and leaves the calculator open");
  await type(page, "x+␡");
  await reads(page, "", "sin(30");
  await reads(page, "⏎", "sin(30", "-0.9880316241");
  await reads(page, "␡3/2⏎", "3÷2", "(1 1/2)");
  await reload(page);
  await page.click(OPEN);
  await page.click(".calc-screen");
  await reads(page, "sp/6⏎", "sin(π÷6", "1/2");
  await reads(page, "␡3/2⏎", "3÷2", "(1 1/2)");
});

web("a menu's number, name and value stand on one line, and its row stays in view", { at: SET }, async page => {
  await open(page);
  await tap(page, "settings");
  await type(page, "1");
  const rows = await page.evaluate(() => [...document.querySelectorAll(".calc-item")].map(r => [...r.children].filter(c => /^(B|SPAN|SMALL)$/.test(c.tagName)).map(c => {
    const at = c.appendChild(document.createElement("i"));   // (an empty box stands on its line)
    at.style.cssText = "display: inline-block";
    const { bottom } = at.getBoundingClientRect(), { left } = c.getBoundingClientRect();
    at.remove();
    return { bottom, left };
  })));
  for (const [n, [number, name, value]] of rows.entries()) {
    assert.ok(Math.abs(number.bottom - name.bottom) < 0.1 && Math.abs(value.bottom - name.bottom) < 0.1, `row ${n + 1}: ${number.bottom}, ${name.bottom}, ${value.bottom}`);
    assert.ok(Math.abs(name.left - rows[0][1].left) < 0.1, `row ${n + 1}'s name is in line with the first's`);
  }
  const inView = () => page.evaluate(() => { const r = document.querySelector(".calc-item.on").getBoundingClientRect(), s = document.querySelector(".calc-screen").getBoundingClientRect(); return r.top >= s.top && r.bottom <= s.bottom; });
  for (const k of "↓↓↓↓↓↓↓↑") { await type(page, k); assert.ok(await inView(), k); }
});

web("the settings change what is shown", { at: SET }, async page => {
  await open(page);
  const answer = () => page.locator(".calc-out").innerText();
  await type(page, "12345.5≈");
  const gaps = page.locator(".calc-out .calc-gap");
  assert.equal(await gaps.count(), 1);
  await set(page, "162");
  assert.equal(await gaps.count(), 0, "with no digit separator");
  await set(page, "152");
  assert.equal(await answer(), "12345,5");
  await set(page, "1312");
  await shows(page, "FIX", ".calc-screen");
  await reads(page, "", "12345.5", "12345,50");
  await set(page, "1332");
  await set(page, "171");
  await type(page, "␡100/2");
  await tap(page, "e10");
  await reads(page, "2⏎", "100÷2×10^2", "5000");           // (a power of 10, so not one number with the 2)
  await set(page, "112");
  await reads(page, "", "", "");                           // (what is past goes with a change of input or output)
  await reads(page, "1f4⏎", "1/4", "0,25");
  await tap(page, "format");
  await reads(page, "", "1/4", "1/4");
});

web("in one line, a calculation is typed with its signs in a row", { at: SET }, async page => {
  await open(page);
  await set(page, "113");
  await reads(page, "2f3+1f1f2⏎", "2⌟3+1⌟1⌟2", "13/6");
  assert.equal(await page.locator(".calc-out .calc-frac").count(), 0, "its answer is in one line too");
  await reads(page, "␡r2)*3⏎", "√(2)×3", "4.242640687");
  await reads(page, "␡3/2⏎", "3÷2", "1.5");
  await tap(page, "format");
  await reads(page, "", "3÷2", "3/2");
  await type(page, "␡4");
  await tap(page, "e10");
  await type(page, "7f3");
  await tap(page, "e10");
  await reads(page, "8⏎", "(4×10^7)⌟(3×10^8)", "2/15");
  await reads(page, "^2⏎", "Ans^(2", "4/225");
  await reads(page, "␡12.5+1f2⏎", "12.5+1⌟2", "13");
  await type(page, "␡1234⇤");
  await tap(page, "shift ins");
  await reads(page, "56", "5634");                         // (typed over)
  await tap(page, "shift ins");
  await reads(page, "7", "56734");
  await type(page, "␡123456789+123456789+123456789+123456789+123456789⏎");
  const [typed, out, screen] = await page.evaluate(() => [".calc-in", ".calc-out", ".calc-screen"].map(s => document.querySelector(s).getBoundingClientRect().toJSON()));
  assert.ok(typed.bottom <= out.top + 1 && out.bottom <= screen.bottom, "a long one goes on to more lines, its answer under them");
});

web("a reset asks first, then puts the settings back or forgets the last answer", { at: SET }, async page => {
  await open(page);
  await set(page, "122");
  await type(page, "2+3⏎");
  await tap(page, "settings");
  await type(page, "312");                                 // (No)
  assert.equal((await menu(page)).name, "Reset");
  await type(page, "11");
  await reads(page, "", "", "");
  await shows(page, "D", ".calc-status");
  await reads(page, "s30⏎", "sin(30", "1/2");
  await tap(page, "settings");
  await type(page, "321");
  await tap(page, "Ans exe");
  await reads(page, "", "Ans", "0");
});

web("SHIFT gives a key's gold function once", { at: SET }, async page => {
  await open(page);
  const heights = () => page.evaluate(() => ["span", "small"].map(s => document.querySelector(`.calc [data-key="7"] > ${s}`).getBoundingClientRect().height));
  const larger = async i => { const h = await heights(); return h[i] > h[1 - i]; };
  assert.ok(await larger(0), "a key's own name is the larger");
  await tap(page, "shift");
  assert.ok(await larger(1), "SHIFT makes its gold one larger");
  await page.click('.calc [data-key="7"]');
  assert.ok(await larger(0), "for one key");
  for (const k of ["shift", "shift", "7"]) await page.click(`.calc [data-key="${k}"]`);
  await reads(page, "", "π7");                             // (pressed twice, it is off)
});

web("the keyboard types into the calculator only while it is selected", { at: SET }, async page => {
  await page.click('[data-act="pr-start"]');
  await page.click(OPEN);
  await shows(page, "A car is travelling", SHEET);
  await page.keyboard.press("ArrowRight");
  await shows(page, "A train consists", SHEET);
  await page.click(".calc-screen");
  await reads(page, "1m2←→3", "123");
  await shows(page, "A train consists", SHEET);
  assert.equal(await page.getByText("Your marks").count(), 0, "nor the marking scheme shown");
  await page.click(".pr-qhead");
  await page.keyboard.press("ArrowLeft");
  await shows(page, "A car is travelling", SHEET);
  await reads(page, "", "123");
});

web("a long calculation and a tall one keep what is typed on a phone's screen", { at: SET, ...PHONE }, async page => {
  await open(page, "tap");
  const seen = () => page.evaluate(() => {
    const c = document.querySelector(".calc-cursor").getBoundingClientRect(), s = document.querySelector(".calc-screen").getBoundingClientRect();
    return c.height > 4 && c.left >= s.left && c.right <= s.right && c.top >= s.top && c.bottom <= s.bottom;
  });
  await tap(page, "1 2 3", "tap");
  await type(page, "456789+123456789+123456789");
  assert.ok(await seen(), "at the end of a long one");
  await type(page, "⇤");
  assert.ok(await seen(), "at its start");
  await reads(page, "⏎", "123456789+123456789+123456789", "370370367");
  await type(page, "␡1f1+1f1+1f2");
  assert.ok(await seen(), "at the foot of a tall one");
  await reads(page, "⏎", "1/(1+(1/(1+(1/2))))", "3/5");        // (1 + ½ = 3/2; 1 + 2/3 = 5/3)
  const [typed, out, screen] = await page.evaluate(() => [".calc-in > .calc-row", ".calc-out", ".calc-screen"].map(s => document.querySelector(s).getBoundingClientRect().toJSON()));
  assert.ok(typed.top >= screen.top && typed.bottom <= out.bottom && out.bottom <= screen.bottom && out.right <= screen.right, "both whole on the screen");
});
