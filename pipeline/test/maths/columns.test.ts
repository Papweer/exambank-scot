import { test } from "node:test";
import assert from "node:assert/strict";
import type { Box } from "../../core/geom.ts";
import { IT, read, SYM, UP, type G } from "./page.ts";

const br = (c: string, x: number, y0: number, y1: number): G => ({ c, x, y: y1 - 3, sz: 12, sy: 3, f: SYM, w: 4, box: [x, y0, x + 4, y1] as Box });
const cell = (c: string, x: number, y: number, f = UP, w = 6): G => ({ c, x, y, sz: 12, f, w });

test("a matrix's sign with as much room after it as before is one cell's, however wide (old AH 2011 scheme Q4's 3α + 2β)", () => {
  const gs = [br("(", 90, 80, 125), cell("x", 100, 95, IT), cell("+", 111, 95, SYM), cell("3", 122, 95), cell("2", 150, 95), cell("4", 111, 115), cell("5", 150, 115), br(")", 160, 80, 125)];
  assert.deepEqual(read(gs, [], 12).map((f) => f.tex), ["\\begin{pmatrix}x+3 & 2 \\\\ 4 & 5\\end{pmatrix}"]);
});

test("a unary sign hugs what it signs: its gap is a column's, though no wider (old AH 2015 Q5's 0 −1 −1)", () => {
  const gs = [br("(", 90, 80, 125), cell("p", 100, 95, IT), cell("2", 120, 95), cell("0", 142, 95), cell("0", 100, 115), cell("−", 111, 115, SYM), cell("1", 120, 115), cell("−", 131, 115, SYM), cell("1", 140, 115), br(")", 150, 80, 125)];
  assert.deepEqual(read(gs, [], 12).map((f) => f.tex), ["\\begin{pmatrix}p & 2 & 0 \\\\ 0 & -1 & -1\\end{pmatrix}"]);
});
