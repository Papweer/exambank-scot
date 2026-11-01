import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import type { Course } from "../../core/course.ts";
import { accept, acceptedOutlines, acceptUnseen, atPlace, BEARING, outlineFamily, readSurely, withOutlines, type ReadCluster } from "../../pdf/outlinereads.ts";
import type { Reference } from "../../pdf/outlines.ts";
import type { Drawings, Pictures } from "../../pdf/paths.ts";
import { page } from "../text/glyphs.ts";

const cluster: ReadCluster = { page: 6, box: [475, 284, 501, 292], em: 11, baseline: 292.2, chars: [
  { c: "k", rival: null, score: 0.93, family: "serif-italic", box: [475.2, 283.9, 480.9, 292.3], drawings: [30], size: 11.9, base: 292.2 },
  { c: null, rival: "e", score: 0.7, family: null, box: [484.3, 286.8, 489.7, 292.2], drawings: [31], size: 11, base: 292.2 },
  { c: "ℝ", rival: null, score: 0.9, family: "maths-extra", box: [492, 284, 501, 292.2], drawings: [32, 33], size: 11, base: 292.2 },
] };

const ref = (c: string, bottom: number, height: number): Reference => ({ c, family: "serif", shape: { bits: new Uint8Array(0), aspect: 1, bottom, height }, d: "" });

test("outlines: the user's characters taken, a shape left empty is none; each set in its face by what it is", () => {
  const a = accept(cluster, ["k", "∈", ""], () => [ref("∈", 0, 0.5)]);
  assert.deepEqual(a.chars.map((c) => [c.c, c.family, c.drawings]), [["k", "serif-italic", [30]], ["∈", "symbol", [31]]]);
  assert.equal(a.chars[0]!.size, 11.9);              // (its reading's own size: the one the user kept)
  assert.deepEqual([a.chars[1]!.size, a.chars[1]!.base], [10.8, 292.2]);   // (typed: by its reference's ink at its shape)
  assert.deepEqual([accept(cluster, ["k", "∈", ""], () => []).chars[1]!.size], [11]);   // (no reference: its cluster's)
  assert.deepEqual(["x", "2", "+", "ℝ", "ln", "99", "−4"].map((c) => outlineFamily(c, null)), ["serif-italic", "serif", "symbol", "maths-extra", "serif-italic", "serif", "serif"]);
  assert.equal(outlineFamily("x", { ...cluster.chars[0]!, c: "x", family: "serif" }), "serif");   // (read upright: upright)
  assert.equal(outlineFamily("2", { ...cluster.chars[0]!, c: "2", family: "text-serif" }), "text-serif");   // (read as an old paper's own
                                                                                                              //  text: in its face)
  assert.equal(outlineFamily("4", { ...cluster.chars[0]!, c: "4", family: "sqa-font-Regular" }), "house");   // (read in the house face: in it)
});

test("outlines: a character typed over a script keeps the script's place, two touching take their inks together", () => {
  const raised: ReadCluster = { ...cluster, chars: [cluster.chars[0]!, { ...cluster.chars[1]!, box: [481, 280, 484.5, 285] }] };
  const a = accept(raised, ["k", "2"], () => [ref("2", 0, 0.7)]);
  assert.deepEqual([a.chars[1]!.size, a.chars[1]!.base], [7.1, 285]);   // (2ᵏ's k: not the line's 11 on its baseline 292.2)
  const ln = accept({ ...cluster, chars: [{ ...cluster.chars[1]!, box: [470, 283.6, 480, 292.2] }] }, ["ln"], () => [ref("l", 0, 0.72), ref("n", 0, 0.46)]);
  assert.deepEqual([ln.chars[0]!.c, ln.chars[0]!.size, ln.chars[0]!.base], ["ln", 11.9, 292.2]);   // (the l's height for both)
});

test("outlines: an accepted cluster applies only where its drawings or picture still lie at its characters", () => {
  const a = accept(cluster, ["k", "∈", "ℝ"], () => []), box = new Float64Array(4 * 40);
  const put = (k: number, b: number[]) => box.set(b, 4 * k);
  put(30, [475, 283.5, 481, 292.5]); put(31, [484, 286.5, 490, 292.5]); put(32, [492, 284, 497, 292.2]); put(33, [496, 284, 501, 292.2]);
  const drawings = { n: 40, box } as unknown as Drawings, none = { n: 0 } as unknown as Pictures;
  assert.equal(atPlace(a, drawings, none), true);
  put(31, [200, 100, 206, 106]);                     // (an earlier drawing dropped: index 31 now another's)
  assert.equal(atPlace(a, drawings, none), false);
  const pic = accept({ ...cluster, picture: 1, chars: cluster.chars.map((r) => ({ ...r, drawings: [] })) }, ["k", "∈", "ℝ"], () => []);
  const pictures = (b: number[]) => ({ n: 2, box: Float64Array.from([0, 0, 10, 10, ...b]) }) as unknown as Pictures;
  assert.deepEqual([atPlace(pic, drawings, pictures([474, 283, 502, 293])), atPlace(pic, drawings, pictures([0, 0, 30, 30]))], [true, false]);
});

test("outlines: an accepted cluster's characters are glyphs after the page's own, each on all its drawings", () => {
  const pg = page([{ c: "x", x: 444, y: 292, sz: 12 }]), seq = new Int32Array(40).map((_, i) => 100 + i);
  const fonts: string[] = [];
  const g = withOutlines(pg.glyphs, { seq } as unknown as Drawings, { n: 0 } as unknown as Pictures, accept(cluster, ["k", "∈", "ℝ"], () => []), (f) => { fonts.push(f); return 7; });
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
  const a = accept(pictured, ["k", "", "ℤ"], () => []);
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
  assert.equal(readSurely(pg, read(["Q"])), false);                         // (a shaded ball: a neutron read a Q)
  assert.equal(readSurely(pg, read(["m"])), false);                         // (a map key's faded bars)
  assert.equal(readSurely(pg, read(["V", "−", "-"])), false);               // (a run of dashes: the DC sign)
  const mark = (c: string, family: string | null) => ({ ...read([c], 1, [300, 200, 320, 202]), picture: 0, chars: [{ ...read([c]).chars[0]!, family, score: 1 }] });
  assert.equal(readSurely(pg, mark("→", null)), true);                      // (a mark read: by what it stands on, off any line)
  assert.equal(readSurely(pg, mark("°", "serif")), false);                  // (a ring matched by a reference: a lone circle)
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

test("a sign typed over a reading takes its neighbour's size and baseline: its own ink is too thin to say them (old AH Mathematics 2019 Q4's minus)", () => {
  const read = (c: string, box: [number, number, number, number], size: number, base: number) => ({ c, score: 1, box, size, base, drawings: [0] });
  const cl = { page: 4, box: [266, 527, 323, 551] as [number, number, number, number], em: 11, baseline: 541.3, chars: [read("x", [285.5, 545.2, 291.1, 550.6], 12, 550.4), read("-", [298.7, 547.1, 304.8, 547.7], 11, 541)] };
  const a = accept(cl as never, ["x", "−"], () => [ref("−", 0.25, 0.05)]);
  assert.deepEqual([a.chars[1]!.size, a.chars[1]!.base], [12, 550.4]);
});
