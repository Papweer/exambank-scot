import { test } from "node:test";
import assert from "node:assert/strict";
import { loadCourse } from "../../core/course.ts";
import { inkedKey, namesFrom, readGlyphKeys, textName, voteSummary } from "../../pdf/names.ts";
import { rawDoc } from "../../pdf/raw.ts";
import { glyphOrigin } from "../../pdf/trace.ts";

const hex = (k: bigint) => k.toString(16).padStart(16, "0");

test("lookup: by place, then without ink a space, by hand, by vote with 0.8 of its votes, frozen", () => {
  const votes = new Map([[1n, new Map([["a", 9], ["b", 1]])], [2n, new Map([["a", 7], ["b", 3]])], [3n, new Map([["x", 5]])]]);
  const t = namesFrom(votes, { keys: { [hex(3n)]: { c: "y" } }, frozen: { [hex(2n)]: { c: "f" }, [hex(1n)]: { c: "g" } },
    positions: { "c/s:1:2.00:3.00": { c: "p" } } });
  const somewhere = "c/s:0:0.00:0.00";
  assert.equal(t.lookup(1n, somewhere), "a");                       // (9 of 10 votes: over a frozen name)
  assert.equal(t.lookup(2n, somewhere), "f");                       // (7 of 10 decide nothing: the frozen name)
  assert.equal(t.lookup(3n, somewhere), "y");                       // (by hand, over the votes)
  assert.equal(t.lookup(1n, "c/s:1:2.00:3.00"), "p");               // (its place, over all)
  assert.equal(t.lookup(null, somewhere), " ");                     // (no ink: a space)
  assert.equal(t.lookup(9n, somewhere), null);                      // (unresolved)
  assert.equal(t.rename(3n, somewhere, "x"), "y");                  // (a named glyph: by hand over the text layer...)
  assert.equal(t.rename(null, somewhere, "x"), "x");                // (...only with ink)
  assert.equal(t.rename(1n, somewhere, "q"), "q");                  // (votes never rename)
  assert.equal(t.rename(1n, "c/s:1:2.00:3.00", "q"), "p");
});

test("a hand-named glyph is found by its new key: N5 Chemistry 2020 MS's Wingdings 3 arrow", () => {
  const raw = rawDoc(loadCourse("n5-chemistry"), "modern_2020_ms"), page = raw.pages[12]!;
  let found = 0;
  for (let g = 0; g < page.glyphs.n; g++) {
    const [x, y] = glyphOrigin(page, g);
    if (Math.abs(x - 189.08) > 0.01 || Math.abs(y - 518.08) > 0.01) continue;
    assert.equal(textName(raw, page, g), null);                     // (its text layer gives U+FFFD)
    const key = inkedKey(raw, page.glyphs.kind[g]!);
    assert.ok(key !== null);
    assert.equal(readGlyphKeys().keys[hex(key)]?.c, "→");
    found++;
  }
  assert.equal(found, 1);
});

test("a font's .notdef, a box, is never voted for or named (old Higher Mathematics 2009 MS p3's, N5 Physics 2020 MS's in MT Extra)", () => {
  for (const [c, src] of [["higher-mathematics", "old_higher_2009_ms"], ["n5-physics", "modern_2020_ms"]] as const) {
    const raw = rawDoc(loadCourse(c), src), { votes } = voteSummary(raw), keys = readGlyphKeys().keys;
    const boxes = Array.from({ length: raw.kinds.n }, (_, k) => k).filter((k) => raw.kinds.gid[k] === 0).map((k) => inkedKey(raw, k)).filter((k) => k !== null);
    assert.ok(boxes.length, `${src} has a .notdef with ink`);
    for (const k of boxes) { assert.ok(!votes.has(k)); assert.equal(keys[hex(k)], undefined); }
  }
});
