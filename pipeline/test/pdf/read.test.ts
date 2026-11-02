import { test } from "node:test";
import assert from "node:assert/strict";
import { loadCourse } from "../../core/course.ts";
import { buildNames } from "../../pdf/names.ts";
import { loadDoc } from "../../pdf/page.ts";

test("MathType's Greek slanted by its matrix is slanted (its face upright), its height free of the shear (AH Physics 2017 MS Q9)", () => {
  const c = loadCourse("ah-physics"), g = loadDoc(c, "modern_2017_ms", buildNames(c)).page(10).glyphs;
  const at = (ch: string, x: number) => { for (let k = 0; k < g.n; k++) if (g.c[k] === ch && Math.abs(g.x[k]! - x) < 0.1) return k; return -1; };
  const omega = at("ω", 141.67), pi = at("π", 168.91), two = at("2", 163.29);
  assert.ok(omega >= 0 && pi >= 0 && two >= 0);
  assert.deepEqual([g.slant[omega], g.slant[pi], g.slant[two], g.italic[omega]], [1, 1, 0, 0]);
  assert.equal(g.sy[omega]!.toFixed(3), g.sy[two]!.toFixed(3));        // (the line's 0.978, not the shear's 1.03)
});

test("a glyph prints where its ink meets its clip: lines structured text drops, and a combining mark it moves (N5 D&M 2021, N5 Physics 2016 MS)", () => {
  const line = (courseId: string, src: string, p: number, y0: number, y1: number) => {
    const c = loadCourse(courseId), g = loadDoc(c, src, buildNames(c)).page(p).glyphs;
    let s = ""; for (let k = 0; k < g.n; k++) if (g.y[k]! >= y0 && g.y[k]! <= y1) s += g.c[k];
    return s;
  };
  assert.equal(line("n5-design-and-manufacture", "modern_2021_paper", 19, 284, 289), "• \thigh carbon steel");   // (Q8: a bare bullet)
  assert.ok(line("n5-physics", "modern_2016_ms", 14, 360, 382).includes("𝑠=𝑣̅𝑡"));                     // (Q10's v̄: its bar lost)
});

test("a stroke tracing a glyph's outline in its colour is the glyph's (Word's fake bold: old Higher Chemistry 2014 Q3's \"Aim\")", () => {
  const c = loadCourse("higher-chemistry"), g = loadDoc(c, "old_higher_2014_paper", buildNames(c)).page(13).glyphs;
  assert.deepEqual([183, 184, 185].map((k) => g.parts?.get(k)), [[7], [8], [9]]);
  assert.deepEqual([183, 184, 185].map((k) => g.bold[k]), [1, 1, 1]);
});

test("a Symbol font written as Latin: its 0xB4 is ×, its 0xD7 sized for a dot is ⋅ (old AH Physics 2014 MS Q1)", () => {
  const c = loadCourse("ah-physics"), g = loadDoc(c, "old_ah_2014_ms", buildNames(c)).page(7).glyphs;
  const signs = [...Array(g.n).keys()].filter((k) => "×⋅´".includes(g.c[k]!)).sort((a, b) => g.y[a]! - g.y[b]! || g.x[a]! - g.x[b]!).map((k) => g.c[k]).join("");
  assert.ok(!signs.includes("´") && signs.includes("⋅") && signs.includes("×"), signs);
});

test("text at 1% opacity is a copy over its picture's words, unread (N5 Geography 2023 Q14)", () => {
  const c = loadCourse("n5-geography"), g = loadDoc(c, "modern_2023_paper", buildNames(c)).page(18).glyphs;
  assert.ok(!Array.from(g.c).join("").includes("FairTrademakes"));
});
