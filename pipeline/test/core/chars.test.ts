import { test } from "node:test";
import assert from "node:assert/strict";
import { CLS, cls, isAlnum, isAlpha, isDigit, isLower, isSpace, isUpper, split, strip } from "../../core/chars.ts";

const has = (bit: number) => (ch: string) => (cls(ch.codePointAt(0)!) & bit) !== 0;   // (a class the table holds, read alone)
const category = (cp: number) => (["L", "M", "N", "P", "S", "Z", "C"] as const).find((c) => cls(cp) & CLS[c]) ?? "C";

test("characters classify as Python's str predicates do", () => {
  // (Python 3.14's answers: alpha digit decimal numeric space upper lower, category)
  const python: [string, string, string][] = [
    ["²", "-d-n---", "N"], ["①", "-d-n---", "N"], ["﻿", "-------", "C"], ["\x1C", "----s--", "C"],
    ["\x85", "----s--", "C"], ["ﬁ", "a-----l", "L"], ["𝑚", "a-----l", "L"], ["ǅ", "a------", "L"],
    ["5", "-ddn---", "N"], ["٣", "-ddn---", "N"], ["½", "---n---", "N"], ["\xA0", "----s--", "Z"],
    ["​", "-------", "C"], ["−", "-------", "S"], ["\u{F0000}", "-------", "C"], ["\u{E0001}", "-------", "C"],
    ["\u{10FFFF}", "-------", "C"], ["A", "a----u-", "L"],
  ];
  for (const [ch, flags, cat] of python) {
    const got = [isAlpha, isDigit, has(CLS.DECIMAL), has(CLS.NUMERIC), isSpace, isUpper, isLower]
      .map((f, i) => (f(ch) ? "addnsul"[i] : "-")).join("");
    assert.equal(got, flags, `U+${ch.codePointAt(0)!.toString(16)}`);
    assert.equal(category(ch.codePointAt(0)!), cat, `U+${ch.codePointAt(0)!.toString(16)}`);
  }
  assert.ok(cls(0xFEFF) & CLS.IGNORABLE && cls(0xFEFF) & CLS.CF);
  assert.ok(cls(0x1C5) & CLS.TITLE);
});

test("whole strings follow Python's rules", () => {
  assert.deepEqual(["ABC1", "ǅA", "ab2", "x²", "", "Ab", "𝐀𝐁"].map(isUpper), [true, false, false, false, false, false, true]);
  assert.deepEqual(["ABC1", "ǅA", "ab2", "x²", "", "Ab", "𝐀𝐁"].map(isLower), [false, false, true, true, false, false, false]);
  assert.deepEqual(["Σ𝑚", "A b", "", "x²"].map(isAlpha), [true, false, false, false]);
  assert.deepEqual(["x²", "ab2", "A b", ""].map(isAlnum), [true, true, false, false]);
  assert.deepEqual(["  ", "", " x"].map(isSpace), [true, false, false]);
});

test("strip and split use Python's spaces", () => {
  assert.equal(strip("\x1C a　b ﻿"), "a　b ﻿");
  assert.deepEqual(split("\x1C a　b ﻿"), ["a", "b", "﻿"]);
  assert.equal(strip("\x85x\t"), "x");
  assert.deepEqual(split(""), []);
  assert.deepEqual(split("   "), []);
  assert.deepEqual(split("a  b c"), ["a", "b", "c"]);
});
