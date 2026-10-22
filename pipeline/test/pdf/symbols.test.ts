import { test } from "node:test";
import assert from "node:assert/strict";
import { familyOf } from "../../pdf/faces.ts";
import { blankCode, canon, fontChar, isUnnamed } from "../../pdf/symbols.ts";

test("codes read as their fonts encode them", () => {
  assert.equal(fontChar("q", "symbol"), "θ");                       // (a Symbol font read as ASCII)
  assert.equal(fontChar("ê", "symbol"), "⎢");                       // (or as Latin-1: Symbol has no accents)
  assert.equal(fontChar("-", "symbol"), "−");
  assert.equal(fontChar("q", null), "q");
  assert.equal(fontChar("", null), "θ");                      // (private-use F0xx is Symbol's, in any font)
  assert.equal(fontChar("", null), "⎜");                      // (a tall bracket's piece)
  assert.equal(fontChar("", "maths-extra"), "ℝ");
  assert.equal(fontChar("", "maths-extra"), null);
  assert.equal(fontChar("", "wingdings"), "✓");
  assert.equal(fontChar("", "wingdings"), null);              // (a dingbat code no table knows: unnamed)
  assert.equal(fontChar("Ý", "chem"), "⇌");
});

test("blank and unnamed codes, canonical forms", () => {
  assert.ok(blankCode(32) && blankCode(0x200B) && blankCode(0xFEFF) && blankCode(0xE0001));
  assert.ok(!blankCode(0xA0) && !blankCode(0x41));
  assert.ok(isUnnamed("�") && isUnnamed("\u0007") && isUnnamed(""));
  assert.ok(!isUnnamed("") && !isUnnamed("t_i") && !isUnnamed("a"));
  assert.equal(canon("2⋅1 ﬁ \u{1D45A}–"), "2·1 fi m−");
});

test("fonts by family", () => {
  const cases: [string, string][] = [["ABCDEF+Trebuchet2010-Bold", "house"], ["TrebuchetMS-Italic", "sans"], ["Times New Roman", "serif"],
    ["ImprintMT", "text-serif"], ["CIDFont+F2", "mathtype"], ["MT Extra", "maths-extra"], ["MT-Extra", "maths-extra"],
    ["Wingdings 3", "wingdings3"], ["Wingdings-Regular", "wingdings"], ["SymbolMT", "symbol"], ["Gen_Symbol", "symbol"],
    ["CambriaMath", "word-maths"], ["Cambria", "other"], ["RO_MathPhys", "other"], ["BC39ShortHR", "barcode"],
    ["RoyalSocietyofChemistryN", "chem"], ["CourierNewPSMT", "code"]];
  for (const [name, family] of cases) assert.equal(familyOf(name), family, name);
});
