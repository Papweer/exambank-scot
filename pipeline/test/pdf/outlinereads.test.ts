import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import type { Course } from "../../core/course.ts";
import { accept, acceptedOutlines, acceptUnseen, BEARING, outlineFamily, readSurely, withOutlines, type ReadCluster } from "../../pdf/outlinereads.ts";
import type { Drawings, Pictures } from "../../pdf/paths.ts";
import { page } from "../text/glyphs.ts";

const cluster: ReadCluster = { page: 6, box: [475, 284, 501, 292], em: 11, baseline: 292.2, chars: [
  { c: "k", rival: null, score: 0.93, family: "serif-italic", box: [475.2, 283.9, 480.9, 292.3], drawings: [30], size: 11.9, base: 292.2 },
  { c: null, rival: "e", score: 0.7, family: null, box: [484.3, 286.8, 489.7, 292.2], drawings: [31], size: 11, base: 292.2 },
  { c: "ℝ", rival: null, score: 0.9, family: "maths-extra", box: [492, 284, 501, 292.2], drawings: [32, 33], size: 11, base: 292.2 },
] };

test("outlines: the user's characters taken, a shape left empty is none; each set in its face by what it is", () => {
  const a = accept(cluster, ["k", "∈", ""]);
  assert.deepEqual(a.chars.map((c) => [c.c, c.family, c.drawings]), [["k", "serif-italic", [30]], ["∈", "symbol", [31]]]);
  assert.equal(a.chars[0]!.size, 11.9);              // (its reading's own size: the one the user kept)
  assert.equal(a.chars[1]!.size, undefined);         // (typed: its cluster's)
  assert.deepEqual(["x", "2", "+", "ℝ"].map((c) => outlineFamily(c, null)), ["serif-italic", "serif", "symbol", "maths-extra"]);
  assert.equal(outlineFamily("x", { ...cluster.chars[0]!, c: "x", family: "serif" }), "serif");   // (read upright: upright)
  assert.equal(outlineFamily("2", { ...cluster.chars[0]!, c: "2", family: "text-serif" }), "text-serif");   // (read as an old paper's own
                                                                                                              //  text: in its face)
  assert.equal(outlineFamily("4", { ...cluster.chars[0]!, c: "4", family: "sqa-font-Regular" }), "house");   // (read in the house face: in it)
});

test("outlines: an accepted cluster's characters are glyphs after the page's own, each on all its drawings", () => {
  const pg = page([{ c: "x", x: 444, y: 292, sz: 12 }]), seq = new Int32Array(40).map((_, i) => 100 + i);
  const fonts: string[] = [];
  const g = withOutlines(pg.glyphs, { seq } as unknown as Drawings, { n: 0 } as unknown as Pictures, accept(cluster, ["k", "∈", "ℝ"]), (f) => { fonts.push(f); return 7; });
  assert.equal(g.n, 4);
  assert.deepEqual(g.c, ["x", "k", "∈", "ℝ"]);
  assert.deepEqual([g.outline[1], g.outline[3]], [30, 32]);
  assert.deepEqual(g.parts?.get(3), [32, 33]);
  assert.equal(g.seq[1], 130);
  assert.equal(g.italic[1], 1);
  assert.ok(Math.abs(g.box[4]! - (475.2 - BEARING * 11.9)) < 1e-9 && Math.abs(g.y[1]! - 292.2) < 1e-9);
  assert.deepEqual(fonts, ["serif-italic", "symbol", "maths-extra"]);
  assert.equal(pg.glyphs.n, 1);                      // (the page's own glyphs as they were)
});

test("outlines: a picture's characters are glyphs on the picture, which their claim takes, no drawing", () => {
  const pg = page([{ c: "x", x: 444, y: 292, sz: 12 }]), pictured: ReadCluster = { ...cluster, picture: 2, chars: cluster.chars.map((r) => ({ ...r, drawings: [] })) };
  const a = accept(pictured, ["k", "", "ℤ"]);
  assert.equal(a.picture, 2);
  const g = withOutlines(pg.glyphs, { seq: new Int32Array(0) } as unknown as Drawings, { n: 3, seq: Int32Array.from([5, 6, 77]) } as unknown as Pictures, a, () => 7);
  assert.deepEqual(g.c, ["x", "k", "ℤ"]);
  assert.deepEqual([g.outline[1], g.outline[2]], [-1, -1]);
  assert.deepEqual([...(g.pics ?? [])], [[1, 2], [2, 2]]);
  assert.equal(g.seq[2], 77);
  const gone = withOutlines(pg.glyphs, { seq: new Int32Array(0) } as unknown as Drawings, { n: 2, seq: Int32Array.from([5, 6]) } as unknown as Pictures, a, () => 7);
  assert.equal(gone.n, 1);                           // (a picture the page no longer has: nothing read from it)
});

test("outlines: a cluster read surely: whole, well read, in a line of printed text at its size", () => {
  const read = (cs: string[], score = 0.95, box: [number, number, number, number] = [130, 92, 140, 100]): ReadCluster => ({ page: 0, box, em: 11, baseline: 100,
    chars: cs.map((c, i) => ({ c, rival: null, score, family: "symbol", box: [box[0] + 5 * i, box[1], box[0] + 4 + 5 * i, box[3]], drawings: [], size: 11, base: 100 })) });
  const pg = page([{ c: "3", x: 120, y: 100, sz: 11 }, { c: "1", x: 142, y: 100, sz: 11 }]);
  assert.equal(readSurely(pg, read(["×"])), true);                          // (× between digits)
  assert.equal(readSurely(pg, read(["×"], 0.87)), false);                   // (read near the reader's floor)
  assert.equal(readSurely(pg, read(["×", ""].map((c) => c || null) as string[])), false);   // (not whole)
  assert.equal(readSurely(pg, read(["O"])), false);                         // (a lone circle: a diagram's ball)
  assert.equal(readSurely(pg, read(["2", "-", "4"])), false);               // (a point printed as a bar)
  assert.equal(readSurely(pg, read(["•", "•"], 0.97, [300, 200, 320, 205])), false);   // (no text on its line: a figure's)
  assert.equal(readSurely(pg, { ...read(["I"], 0.96, [143, 10, 153, 102]), em: 100 }), false);   // (beside text, far bigger)
});

test("outlines: clusters read surely accepted unreviewed, pictures and outline characters, but one already judged", () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "outlines-")), course = { dir } as unknown as Course;
  const pic = (page: number, cs: string[], picture = 0): ReadCluster => ({ page, box: [100, 100 + page, 120, 110 + page], em: 11, baseline: 110, picture,
    chars: cs.map((c, i) => ({ c, rival: null, score: 0.95, family: "serif-italic", box: [100 + 5 * i, 100, 104 + 5 * i, 110], drawings: [], size: 11, base: 110 })) });
  try {
    fs.writeFileSync(path.join(dir, "outlines.json"), JSON.stringify({ a: { "4:100,104,120,114": { em: 11, baseline: 110, chars: [], when: "mine" } } }));
    const sure = new Map([["a", [pic(1, ["x", "=", "2"]), pic(4, ["y"]), pic(5, ["z"]), { ...pic(6, ["k"]), picture: undefined }]]]);
    const n = acceptUnseen(course, sure, new Set(["a:5:100,105,120,115"]), "today").accepted;
    const got = acceptedOutlines(course).a!;
    assert.equal(n, 2);
    assert.deepEqual(Object.keys(got).sort(), ["1:100,101,120,111", "4:100,104,120,114", "6:100,106,120,116"]);   // (the outline cluster too)
    assert.equal(got["1:100,101,120,111"]!.auto, true);
    assert.equal(got["1:100,101,120,111"]!.picture, 0);
    assert.equal(got["4:100,104,120,114"]!.when, "mine");   // (the user's own, as it was)
    const again = new Map([["a", [pic(1, ["x", "=", "z"]), pic(7, ["n"])]]]);   // (read anew: the auto one follows; the user's stays)
    assert.deepEqual(acceptUnseen(course, again, new Set(), "later"), { accepted: 2, dropped: 1 });   // (the outline cluster no longer sure)
    assert.deepEqual(acceptedOutlines(course).a!["1:100,101,120,111"]!.chars.map((c) => c.c), ["x", "=", "z"]);
    assert.deepEqual(acceptUnseen(course, new Map(), new Set(), "then"), { accepted: 0, dropped: 2 });
    assert.deepEqual(Object.keys(acceptedOutlines(course).a!), ["4:100,104,120,114"]);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
