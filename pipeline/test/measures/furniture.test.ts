import fs from "node:fs";
import { test } from "node:test";
import assert from "node:assert/strict";
import { loadCourse } from "../../core/course.ts";
import { matchTitles, vocabulary } from "../../core/vocabulary.ts";
import { furniture } from "../../measures/furniture.ts";
import { Furn, footerLine } from "../../measures/furn.ts";
import { headerBands } from "../../measures/furnheaders.ts";
import { profile } from "../../measures/profile.ts";
import { buildNames } from "../../pdf/names.ts";
import { loadDoc, type PageModel } from "../../pdf/page.ts";
import { DrawKind } from "../../pdf/paths.ts";

const course = loadCourse("n5-physics"), names = buildNames(course);

/** the page's text with each reason's glyphs, spaces left out */
function byReason(pg: PageModel, mark: Uint8Array): Map<number, string> {
  const out = new Map<number, string>();
  for (let k = 0; k < pg.glyphs.n; k++) if (mark[k] && pg.glyphs.c[k] !== " ") out.set(mark[k]!, (out.get(mark[k]!) ?? "") + pg.glyphs.c[k]);
  return out;
}

test("a row in a page's top band under its text is the page's, however many pages print it there; the margin's stay furniture (N5 Applications 2018)", () => {
  const c = loadCourse("n5-applications-of-mathematics"), doc = loadDoc(c, "modern_2018_paper", buildNames(c)), fu = furniture(doc, profile(doc));
  for (const p of [4, 11, 15]) {
    const repeated = byReason(doc.page(p), fu.pages[p]!.glyph).get(Furn.REPEATED) ?? "";
    assert.ok(!repeated.includes("below."), `page ${p}: ${repeated}`);
    assert.ok(repeated.includes("MARGIN"), `page ${p}: ${repeated}`);
  }
});

test("a passage's title under a section's rubric is no instruction, in capitals or after a rubric sending the reader on", { skip: !fs.existsSync(loadCourse("n5-economics").pdf("modern_2018_paper")) }, () => {
  for (const [id, source, p, title] of [["n5-economics", "modern_2018_paper", 1, "HIGHLANDSPRING"], ["higher-business-management", "old_higher_2014_paper", 1, "TheRoyalBank"]] as const) {
    const c = loadCourse(id), doc = loadDoc(c, source, buildNames(c)), fu = furniture(doc, profile(doc));
    assert.ok(!byReason(doc.page(p), fu.pages[p]!.glyph).get(Furn.FIXED)?.includes(title), id);
  }
});

test("a scheme's column titles are its header, in a band; Section 2 is a fixed phrase; the footer line is set (N5 Physics 2023 MS)", () => {
  const doc = loadDoc(course, "modern_2023_ms", names), prof = profile(doc), fu = furniture(doc, prof), pg = doc.page(2);
  assert.equal(prof.body.font, "TrebuchetMS");
  const why = byReason(pg, fu.pages[2]!.glyph);
  assert.equal(why.get(Furn.HEADER), "QuestionExpectedresponseMaxmarkAdditionalguidance");
  assert.equal(why.get(Furn.FIXED), "Section2");
  assert.equal(why.get(Furn.FOOTER), "page08");
  const bands = fu.pages[2]!.bands, line = footerLine(pg, vocabulary(course));
  assert.equal(bands.length, 2);
  assert.ok(bands[0]! < 70 && bands[1]! > 100);
  assert.ok(0.9 * pg.h < line && line < 0.97 * pg.h);
});

test("a paper's \"(continued)\" row and its margin note are furniture (N5 Physics 2023 P, page 20)", () => {
  const doc = loadDoc(course, "modern_2023_paper", names), fu = furniture(doc, profile(doc)), pg = doc.page(19);
  const why = byReason(pg, fu.pages[19]!.glyph);
  assert.equal(why.get(Furn.FIXED), "1.(a)(continued)");
  assert.equal(why.get(Furn.REPEATED), "MARKSWRITEINTHISMARGIN");
  assert.equal(why.get(Furn.HEADER), "DONOT");
  assert.equal(why.get(Furn.FOOTER), "page07[Turnover");
});

test("a header band grows only to a rule under its titles, not to a box's top beside them (Higher CS 2015 P, page 3)", () => {
  const hcs = loadCourse("higher-computing-science"), doc = loadDoc(hcs, "modern_2015_paper", buildNames(hcs)), fu = furniture(doc, profile(doc)), pg = doc.page(2);
  const at = (x0: number, y: number) => { for (let d = 0; d < pg.drawings.n; d++) if (Math.abs(pg.drawings.box[4 * d]! - x0) < 0.5 && Math.abs(pg.drawings.box[4 * d + 1]! - y) < 0.5) return d; return -1; };
  const boxTop = at(87.88, 103.77), marginRule = at(507.4, 85.04);
  assert.ok(boxTop >= 0 && marginRule >= 0);
  assert.equal(fu.pages[2]!.drawing[boxTop], Furn.NONE);            // (the code box's top: content)
  assert.equal(fu.pages[2]!.drawing[marginRule], Furn.HEADER);      // (the rule under "DO NOT WRITE IN THIS MARGIN")
});

test("a band's drawings reach under its titles: a table's top rule beside the margin's titles, in the band's reach, is the table's (Higher CS 2019 P Q6, page 4)", () => {
  const hcs = loadCourse("higher-computing-science"), doc = loadDoc(hcs, "modern_2019_paper", buildNames(hcs)), fu = furniture(doc, profile(doc)), pg = doc.page(3);
  const at = (x0: number, y: number) => { for (let d = 0; d < pg.drawings.n; d++) if (Math.abs(pg.drawings.box[4 * d]! - x0) < 0.5 && Math.abs(pg.drawings.box[4 * d + 1]! - y) < 0.5) return d; return -1; };
  const tableTop = at(124.47, 76.39), marginRule = at(507.4, 73.7);
  assert.ok(tableTop >= 0 && marginRule >= 0);
  assert.equal(fu.pages[3]!.drawing[tableTop], Furn.NONE);
  assert.equal(fu.pages[3]!.drawing[marginRule], Furn.HEADER);
});

test("a band reaches across its header's shading and rules: the frame's uprights beside the shading are the header's (AH Chemistry 2016 MS, page 5)", () => {
  const ahc = loadCourse("ah-chemistry"), doc = loadDoc(ahc, "modern_2016_ms", buildNames(ahc)), fu = furniture(doc, profile(doc)), pg = doc.page(4);
  const at = (x0: number, y: number) => { for (let d = 0; d < pg.drawings.n; d++) if (Math.abs(pg.drawings.box[4 * d]! - x0) < 0.05 && Math.abs(pg.drawings.box[4 * d + 1]! - y) < 0.05) return d; return -1; };
  const left = at(56.42, 74.28), right = at(543.6, 74.28);
  assert.ok(left >= 0 && right >= 0);
  assert.equal(fu.pages[4]!.drawing[left], Furn.HEADER);
  assert.equal(fu.pages[4]!.drawing[right], Furn.HEADER);
});

test("a table's own first row printed atop every scheme page keeps its sides, though they repeat (AH History 2017 MS, page 72)", () => {
  const ahh = loadCourse("ah-history"), doc = loadDoc(ahh, "modern_2017_ms", buildNames(ahh)), fu = furniture(doc, profile(doc)), pg = doc.page(71);
  const sides: number[] = [];
  for (let d = 0; d < pg.drawings.n; d++) {
    const x = pg.drawings.box[4 * d]!, y = pg.drawings.box[4 * d + 1]!;
    if ((Math.abs(x - 60.98) < 0.05 || Math.abs(x - 542.76) < 0.05) && y < 96) sides.push(d);
  }
  assert.equal(sides.length, 8);
  for (const d of sides) assert.equal(fu.pages[71]!.drawing[d], Furn.NONE);
});

test("an empty row repeated atop every scheme page, a header's without its titles, stays the page's, its foot the table's top (Higher History 2015 MS, pages 8, 9 and 39)", () => {
  const hh = loadCourse("higher-history"), doc = loadDoc(hh, "modern_2015_ms", buildNames(hh)), fu = furniture(doc, profile(doc));
  for (const [p, top, foot] of [[7, 74, 88.46], [38, 74, 88.46], [8, 49, 62.88]] as const) {   // (page 39's foot split at its
    const pg = doc.page(p), box = (d: number, j: number) => pg.drawings.box[4 * d + j]!, mark = fu.pages[p]!.drawing;   //  own column,
    const strip: number[] = [], under: number[] = [];                                         //  83.9 pt; page 9's strip higher)
    for (let d = 0; d < pg.drawings.n; d++) {
      if (box(d, 1) > top && box(d, 3) <= foot + 0.01) strip.push(d);
      else if (Math.abs(box(d, 1) - foot) < 0.01 && box(d, 3) < foot + 1) under.push(d);
    }
    assert.ok(strip.length >= 5 && under.length >= 3, `${p}: ${strip.length}, ${under.length}`);
    for (const d of strip) if (mark[d] !== Furn.NONE) assert.equal(mark[d], Furn.REPEATED);
    assert.equal(mark[strip.find((d) => pg.drawings.kind[d] === 2)!], Furn.REPEATED);   // (its grey)
    for (const d of under) assert.equal(mark[d], Furn.NONE, `${p}: d${d}`);           // (its foot: the table's top)
  }
});

test("a cell's padding over a table inset in it is no empty row: the outer table's top keeps its pieces (Higher History 2024 MS, page 6)", () => {
  const hh = loadCourse("higher-history"), doc = loadDoc(hh, "modern_2024_ms", buildNames(hh)), fu = furniture(doc, profile(doc)), pg = doc.page(5);
  const box = (d: number, j: number) => pg.drawings.box[4 * d + j]!, mark = fu.pages[5]!.drawing, foot: number[] = [];
  for (let d = 0; d < pg.drawings.n; d++) if (Math.abs(box(d, 1) - 50.16) < 0.01 && box(d, 3) < 55) foot.push(d);
  assert.ok(foot.length >= 3);
  for (const d of foot) assert.equal(mark[d], Furn.NONE, `d${d}`);
  for (let d = 0; d < pg.drawings.n; d++) if (box(d, 1) >= 35.8 && box(d, 3) <= 50.16) assert.equal(mark[d], Furn.REPEATED, `d${d}`);   // (the grey strip over it)
});

test("a margin column that starts part way down a page, under a full-width code listing, is furniture with its title (Higher CS 2017 P, page 14)", () => {
  const hcs = loadCourse("higher-computing-science"), doc = loadDoc(hcs, "modern_2017_paper", buildNames(hcs)), fu = furniture(doc, profile(doc)), pg = doc.page(13);
  const uprights: number[] = [];
  for (let d = 0; d < pg.drawings.n; d++) if (pg.drawings.kind[d] === 1 && pg.drawings.box[4 * d]! > 500 && pg.drawings.box[4 * d + 1]! > 480 && pg.drawings.box[4 * d + 1]! < 490) uprights.push(d);
  assert.equal(uprights.length, 2);
  for (const d of uprights) assert.equal(fu.pages[13]!.drawing[d], Furn.REPEATED);
  assert.ok(byReason(pg, fu.pages[13]!.glyph).get(Furn.HEADER)?.startsWith("MARKS"), JSON.stringify([...byReason(pg, fu.pages[13]!.glyph)]));
});

test("a column rule is a thin upright nothing crosses on an old paper: old Higher Physics 2010's multiple choice, never AH CS 2026 Q4's board", () => {
  const rules = (courseId: string, src: string) => {
    const c = loadCourse(courseId), doc = loadDoc(c, src, buildNames(c)), fu = furniture(doc, profile(doc));
    return fu.pages.map((p) => [...p.drawing].filter((x) => x === Furn.COLUMN_RULE).length);
  };
  assert.deepEqual(rules("higher-physics", "old_higher_2010_paper").slice(3, 9), [1, 1, 1, 1, 1, 1]);   // (pages 4-9: the
  assert.equal(rules("ah-computing-science", "modern_2026_paper").reduce((a, b) => a + b, 0), 0);        //  rule between the columns)
});

test("a scheme's \"(continued)\" row goes with its rules, the rule under it kept (AH GC 2025 MS, page 4)", () => {
  const gc = loadCourse("ah-graphic-communication"), doc = loadDoc(gc, "modern_2025_ms", buildNames(gc)), fu = furniture(doc, profile(doc)), pg = doc.page(3);
  const at = (x0: number, y0: number) => { for (let d = 0; d < pg.drawings.n; d++) if (Math.abs(pg.drawings.box[4 * d]! - x0) < 0.2 && Math.abs(pg.drawings.box[4 * d + 1]! - y0) < 0.2) return d; return -1; };
  for (const x of [42.6, 70.92, 99.24, 552.6]) assert.equal(fu.pages[3]!.drawing[at(x, 81.84)], Furn.CONTINUED);   // (the row's uprights)
  assert.equal(fu.pages[3]!.drawing[at(43.08, 98.88)], Furn.NONE);                                                 // (the rule under it)
});

test("a continued row's label in cells of its own goes with it; a continued line without a rule under it keeps its columns' rules (AH Maths 2024 and old 2013 MS)", () => {
  const ahm = loadCourse("ah-mathematics"), names = buildNames(ahm);
  const row = (src: string, p: number) => {
    const doc = loadDoc(ahm, src, names), fu = furniture(doc, profile(doc)).pages[p]!;
    return { why: byReason(doc.page(p), fu.glyph).get(Furn.CONTINUED), rules: [...fu.drawing].filter((x) => x === Furn.CONTINUED).length };
  };
  assert.deepEqual(row("modern_2024_ms", 17), { why: "5.(a)", rules: 5 });        // ("(continued)" itself: a fixed phrase)
  assert.deepEqual(row("old_ah_2013_ms", 11), { why: "10.", rules: 0 });           // (its uprights drawn line by line)
});

test("a short heading repeated at pages' tops but printed in their bodies too is content (AH Maths 2026 MS, page 17)", () => {
  const ahm = loadCourse("ah-mathematics"), doc = loadDoc(ahm, "modern_2026_ms", buildNames(ahm)), fu = furniture(doc, profile(doc));
  const pg = doc.page(16), g = pg.glyphs;
  for (let k = 0; k < g.n; k++) if (Math.abs(g.y[k]! - 109.8) < 0.5 && g.c[k] !== " ") assert.equal(fu.pages[16]!.glyph[k], Furn.NONE, g.c[k]!);   // ("Commonly
});                                                                                                                                             //  Observed Responses:")

test("a later opaque fill hides a glyph's first copy, a later picture the underlines under it (Higher CS 2018 Q14, N5 CS 2018 Q18)", () => {
  const hcs = loadCourse("higher-computing-science"), d1 = loadDoc(hcs, "modern_2018_paper", buildNames(hcs)), f1 = furniture(d1, profile(d1)).pages[16]!;
  const g = d1.page(16).glyphs, at = (y: number) => [...Array(g.n).keys()].filter((k) => Math.abs(g.y[k]! - y) < 0.3 && g.c[k] === "N");
  assert.deepEqual([...at(384.9), ...at(386)].map((k) => f1.glyph[k]), [Furn.HIDDEN, Furn.NONE]);   // ("Number of lessons: 4" twice)
  const ncs = loadCourse("n5-computing-science"), d2 = loadDoc(ncs, "modern_2018_paper", buildNames(ncs)), f2 = furniture(d2, profile(d2)).pages[11]!;
  const ds = d2.page(11).drawings, under = (y: number) => [...Array(ds.n).keys()].find((d) => ds.kind[d] === 0 && Math.abs(ds.box[4 * d + 1]! - y) < 0.1)!;
  assert.deepEqual([f2.drawing[under(397.53)], f2.drawing[under(371.67)]], [Furn.HIDDEN, Furn.HIDDEN]);   // (the links' underlines)
});

test("a column rule drawn line by line, its first row's pieces at one place under every page's header, is content (old AH Physics 2010 MS, page 16)", () => {
  const ahp = loadCourse("ah-physics"), doc = loadDoc(ahp, "old_ah_2010_ms", buildNames(ahp)), fu = furniture(doc, profile(doc)).pages[15]!, ds = doc.page(15).drawings;
  const at = (x0: number, y0: number) => [...Array(ds.n).keys()].find((d) => Math.abs(ds.box[4 * d]! - x0) < 0.1 && Math.abs(ds.box[4 * d + 1]! - y0) < 0.1)!;
  assert.deepEqual([fu.drawing[at(23.16, 70.14)], fu.drawing[at(23.16, 82.8)], fu.drawing[at(23.16, 44.34)]], [Furn.NONE, Furn.NONE, Furn.HEADER]);
  const p19 = furniture(doc, profile(doc)).pages[19]!, d19 = doc.page(19).drawings;   // (given back once the body's pieces under them are: one pass)
  const at19 = (x0: number, y0: number) => [...Array(d19.n).keys()].find((d) => Math.abs(d19.box[4 * d]! - x0) < 0.1 && Math.abs(d19.box[4 * d + 1]! - y0) < 0.1)!;
  assert.deepEqual([p19.drawing[at19(22.02, 70.2)], p19.drawing[at19(22.02, 82.86)]], [Furn.NONE, Furn.NONE]);
});

test("a drawing is hidden only when one later cover holds it whole, its stroke too (old AH Physics 2010 P Q11's line between two)", () => {
  const ahp = loadCourse("ah-physics"), doc = loadDoc(ahp, "old_ah_2010_paper", buildNames(ahp)), fu = furniture(doc, profile(doc)).pages[19]!;
  assert.equal(fu.drawing[1], Furn.NONE);
});

test("a scheme's first row under its header, alike on three pages, is its table's, the header its own (AH Biology 2020 MS, page 5)", () => {
  const ah = loadCourse("ah-biology"), doc = loadDoc(ah, "modern_2020_ms", buildNames(ah)), fu = furniture(doc, profile(doc)), pg = doc.page(4);
  const ds = pg.drawings, at = (b: number[]) => Array.from({ length: ds.n }, (_, d) => d).find((d) => b.every((v, j) => Math.abs(ds.box[4 * d + j]! - v) < 0.1))!;
  assert.equal(fu.pages[4]!.drawing[at([42.6, 81.9, 43.1, 98.9])], Furn.NONE);    // ((a)(i)'s left border, as on pages 13 and 14)
  assert.equal(fu.pages[4]!.drawing[at([128.2, 98.9, 320.5, 99.4])], Furn.NONE);  // (its foot)
  assert.equal(fu.pages[4]!.drawing[at([43.1, 43.1, 127.6, 77.0])], Furn.HEADER); // (the header's shading)
});

test("the heading over an essay's answer space is a fixed phrase (AH Biology 2018 P, page 43)", () => {
  const ah = loadCourse("ah-biology"), doc = loadDoc(ah, "modern_2018_paper", buildNames(ah)), fu = furniture(doc, profile(doc)), pg = doc.page(42);
  assert.ok(byReason(pg, fu.pages[42]!.glyph).get(Furn.FIXED)?.includes("SPACEFORANSWERFORQUESTION11"));
});

test("a fixed phrase among a section's instructions keeps the bold rows under it theirs (old Human Biology 2008 P, page 3)", () => {
  const hb = loadCourse("higher-human-biology"), doc = loadDoc(hb, "old_higher_2008_paper", buildNames(hb)), fu = furniture(doc, profile(doc));
  assert.ok(byReason(doc.page(2), fu.pages[2]!.glyph).get(Furn.FIXED)?.includes("Allquestionsinthissectionshouldbeattempted.Answersshouldbegivenontheseparateanswersheetprovided."));
});

test("a row its question's number heads is no section instructions, its words read apart (revised Human Biology 2013 MS, Section C's \"1A Give an account…\")", () => {
  const hb = loadCourse("higher-human-biology"), doc = loadDoc(hb, "revised_higher_2013_ms", buildNames(hb)), fu = furniture(doc, profile(doc));
  assert.equal(byReason(doc.page(15), fu.pages[15]!.glyph).get(Furn.FIXED), "SectionC");
});

test("a sentence in a scheme's table, at one place on many pages, is its row's; a running title is not (Higher History 2025 MS's instructions)", () => {
  const hh = loadCourse("higher-history"), doc = loadDoc(hh, "modern_2025_ms", buildNames(hh)), fu = furniture(doc, profile(doc));
  const text = (p: number, y0: number, y1: number) => {
    const g = doc.page(p).glyphs; let kept = "";
    for (let k = 0; k < g.n; k++) if (g.y[k]! >= y0 && g.y[k]! <= y1 && !fu.pages[p]!.glyph[k] && g.c[k] !== " ") kept += g.c[k];
    return kept;
  };
  assert.ok(text(5, 70, 95).startsWith("Awardupto6marks(3markspersource)"), text(5, 70, 95));
  assert.ok(text(5, 70, 95).endsWith("source)."), text(5, 70, 95));
});

test("a row of titles in one run, on shading, under the top band, is a header (N5 History 2014 MS)", () => {
  const nh = loadCourse("n5-history"), doc = loadDoc(nh, "modern_2014_ms", buildNames(nh)), fu = furniture(doc, profile(doc)), g = doc.page(79).glyphs;
  const k = Array.from({ length: g.n }, (_, j) => j).find((j) => g.c[j] === "Q" && g.y[j]! > 85 && g.y[j]! < 100)!;
  assert.equal(fu.pages[79]!.glyph[k], Furn.HEADER);
});

test("a scheme's revision bars are furniture, its table's uprights not (AH Biology 2016 MS)", () => {
  const course = loadCourse("ah-biology"), doc = loadDoc(course, "modern_2016_ms", buildNames(course)), fu = furniture(doc, profile(doc));
  const bars = (p: number) => fu.pages[p]!.drawing.filter((w) => w === Furn.REVISION_BAR).length;
  assert.deepEqual([bars(4), bars(5), bars(9)], [7, 0, 3]);
});

test("a heading right over a scheme's header row is that table's, repeated or not; a question's title is not (N5 History 2014 MS)", () => {
  const history = loadCourse("n5-history"), doc = loadDoc(history, "modern_2014_ms", buildNames(history)), fu = furniture(doc, profile(doc)), pg = doc.page(13);
  assert.match(byReason(pg, fu.pages[13]!.glyph).get(Furn.HEADER) ?? "", /Section1,ContextA/);
});

test("a row in the shading a scheme's titles are set on is its header, though no title (N5 Mathematics 2014 MS's \"Give one mark for each •\")", () => {
  const maths = loadCourse("n5-mathematics"), doc = loadDoc(maths, "modern_2014_ms", buildNames(maths)), fu = furniture(doc, profile(doc)), pg = doc.page(21);
  assert.match(byReason(pg, fu.pages[21]!.glyph).get(Furn.HEADER) ?? "", /Giveonemarkforeach/);
});

test("a box's side in the margin band, printed at one place on every sheet, is the box's (AH History 2026's sources)", () => {
  const history = loadCourse("ah-history"), doc = loadDoc(history, "modern_2026_paper", buildNames(history)), fu = furniture(doc, profile(doc)), ds = doc.page(15).drawings;
  const sides = Array.from({ length: ds.n }, (_, d) => d).filter((d) => ds.kind[d] === DrawKind.V && ds.box[4 * d]! > 530 && ds.box[4 * d + 2]! < 545);
  assert.ok(sides.length >= 2 && sides.every((d) => !fu.pages[15]!.drawing[d]), JSON.stringify(sides));
});

test("a box's foot in the bottom band, printed at one place on three pages, is the box's (Higher Graphic Communication 2021 Q2 (a), (b))", { skip: !fs.existsSync(loadCourse("higher-graphic-communication").pdf("modern_2021_paper")) }, () => {
  const c = loadCourse("higher-graphic-communication"), doc = loadDoc(c, "modern_2021_paper", buildNames(c)), fu = furniture(doc, profile(doc));
  for (const p of [6, 7]) {
    const ds = doc.page(p).drawings;
    const feet = Array.from({ length: ds.n }, (_, d) => d).filter((d) => ds.kind[d] === DrawKind.H && ds.box[4 * d + 1]! > 757 && ds.box[4 * d + 1]! < 760 && ds.box[4 * d + 2]! - ds.box[4 * d]! > 300);
    assert.ok(feet.length === 1 && !fu.pages[p]!.drawing[feet[0]!], JSON.stringify(feet));
  }
});

test("a table nested in one column runs on under the header: its top rule is no header's (N5 Health and Food Technology 2014 MS)", () => {
  const titles: [number, number, number, number][] = [[56, 58, 634, 69]], shades: typeof titles = [[51.6, 57, 127.6, 84.7], [128, 57, 326, 84.7], [326.6, 57, 394, 84.7], [394.5, 57, 779.4, 84.7]];
  const own: typeof titles = [[51, 84.74, 127, 85.22], [128, 84.74, 326, 85.22], [326, 84.74, 394, 85.22], [394, 84.74, 779, 85.22]], nested: typeof titles = [[399, 85.22, 488, 85.7], [488, 85.22, 772, 85.7]];
  assert.equal(headerBands(titles, shades, [], [...own, ...nested])[0]![1], 85.22);
  assert.equal(headerBands(titles, shades, [], own)[0]![1], 85.7);
});

test("a scheme's last column may be titled \"… for each question\" (Higher Physical Education 2015); the heading in those words stands free, a section's instructions (Higher History 2016)", { skip: !fs.existsSync(loadCourse("higher-history").pdf("modern_2016_ms")) }, () => {
  assert.ok(matchTitles(vocabulary(), "max mark specific marking instruction for each question".split(" ")));
  const course = loadCourse("higher-history"), doc = loadDoc(course, "modern_2016_ms", buildNames(course)), f = furniture(doc, profile(doc)).pages[4]!, g = doc.page(4).glyphs;
  let heading = 0;
  for (let k = 0; k < g.n; k++) if (g.box[4 * k + 1]! > 60 && g.box[4 * k + 3]! < 85 && g.c[k]!.trim()) { heading++; assert.equal(f.glyph[k], Furn.FIXED); }
  assert.ok(heading > 20);
});

test("titles side by side in one column are a nested table's, on any page it runs on (N5 Art and Design 2022 MS)", { skip: !fs.existsSync(loadCourse("n5-art-and-design").pdf("modern_2022_ms")) }, () => {
  const course = loadCourse("n5-art-and-design"), doc = loadDoc(course, "modern_2022_ms", buildNames(course)), f = furniture(doc, profile(doc)).pages;
  for (const [p, y0, y1] of [[6, 500, 524], [7, 68, 92]] as const) {
    const g = doc.page(p).glyphs;
    let row = 0;
    for (let k = 0; k < g.n; k++) if (g.box[4 * k + 1]! > y0 && g.box[4 * k + 3]! < y1 && g.c[k]!.trim()) { row++; assert.equal(f[p]!.glyph[k], Furn.NONE); }
    assert.ok(row > 10);
  }
});

test("a question's own number under an \"OR\" is no entry in a choice's list (N5 Philosophy 2023 Q4)", { skip: !fs.existsSync(loadCourse("n5-philosophy").pdf("modern_2023_paper")) }, () => {
  const course = loadCourse("n5-philosophy"), doc = loadDoc(course, "modern_2023_paper", buildNames(course)), f = furniture(doc, profile(doc)).pages[11]!, g = doc.page(11).glyphs;
  let row = 0;
  for (let k = 0; k < g.n; k++) if (g.box[4 * k + 1]! > 95 && g.box[4 * k + 3]! < 115 && g.c[k]!.trim()) { row++; assert.equal(f.glyph[k], Furn.NONE); }
  assert.ok(row >= 5);
});

/** a document's furniture, its pages' text by reason */
const reasons = (id: string, source: string, p: number) => {
  const c = loadCourse(id), doc = loadDoc(c, source as never, buildNames(c)), fu = furniture(doc, profile(doc));
  return byReason(doc.page(p), fu.pages[p]!.glyph);
};

test("a line going on with a sentence kept is content, in a table or not (AH History 2019 MS's \"individual source.\")", () => {
  assert.ok(!(reasons("ah-history", "modern_2019_ms", 42).get(Furn.REPEATED) ?? "").includes("individualsource."));
});

test("a bullet's second line is no fixed phrase, however it starts; a heading in those words is (AH History 2019 and 2021 MS, AH Modern Studies 2019 MS)", () => {
  assert.ok(!(reasons("ah-history", "modern_2019_ms", 110).get(Furn.FIXED) ?? "").includes("(1929)"));
  assert.ok(!(reasons("ah-history", "modern_2021_ms", 34).get(Furn.FIXED) ?? "").includes("(1320)"));
  assert.ok(!(reasons("ah-modern-studies", "modern_2019_ms", 40).get(Furn.FIXED) ?? "").includes("Section44"));
  assert.match(reasons("higher-geography", "modern_2018_ms", 3).get(Furn.FIXED) ?? "", /Section1PhysicalEnvironments/);   // (under a heading of six words)
});

test("a phrase runs on to its terminator from a footer row; no bracket closes a row under \"[Turn over\" (N5 Chemistry 2017, old Higher Biology 2014)", () => {
  assert.ok((reasons("n5-chemistry", "modern_2017_paper", 5).get(Furn.FIXED) ?? "").includes("ANSWERBOOKLET]"));
  assert.ok(!(reasons("higher-biology", "old_higher_2014_paper", 2).get(Furn.FIXED) ?? "").includes("Time(hours)"));
});

test("a phrase printed over two rows is fixed whole (old Higher Geography 2010's \"DO NOT ANSWER … / ALREADY ANSWERED QUESTION 5\")", () => {
  assert.ok((reasons("higher-geography", "old_higher_2010_paper", 6).get(Furn.FIXED) ?? "").includes("ALREADYANSWEREDQUESTION5"));
});

test("a section's rubric setting up questions, and a title beside a question's number, are no section instructions (N5 Modern Studies 2023, N5 Economics 2023)", () => {
  assert.ok(!(reasons("n5-modern-studies", "modern_2023_paper", 5).get(Furn.FIXED) ?? "").includes("Inyouranswers"));
  assert.ok(!(reasons("n5-economics", "modern_2023_paper", 1).get(Furn.FIXED) ?? "").includes("UKInﬂation"));
});

test("the margin heading's words are taken only together; one alone is content, and a scheme takes none (AH Physics 2019 P22, N5 Computing Science 2024 MS)", () => {
  assert.ok(!(reasons("ah-physics", "modern_2019_paper", 22).get(Furn.HEADER) ?? "").includes("IN"));
  assert.ok([...reasons("ah-physics", "modern_2019_paper", 22).values()].join("").includes("MARGIN"));   // (the heading itself stays furniture)
  assert.ok(!(reasons("n5-computing-science", "modern_2024_ms", 3).get(Furn.HEADER) ?? "").includes("DO"));
});

test("a section letter printed twice on a page labels something (AH Engineering Science 2016 P26)", () => {
  assert.ok(!(reasons("ah-engineering-science", "modern_2016_paper", 26).get(Furn.FIXED) ?? "").includes("SectionA"));
});

test("what starts under the rule closing a scheme's header is its first row's; that rule's strokes stacked under it are the header's (N5 Chemistry 2014 MS Q11's arrow, Higher Human Biology 2019 MS's thick and thin rule)", () => {
  const drawingAt = (course: string, source: string, p: number, b: number[]) => {
    const c = loadCourse(course), doc = loadDoc(c, source as never, buildNames(c)), ds = doc.page(p).drawings;
    return furniture(doc, profile(doc)).pages[p]!.drawing[Array.from({ length: ds.n }, (_, d) => d).find((d) => b.every((v, j) => Math.abs(ds.box[4 * d + j]! - v) < 0.1))!];
  };
  assert.equal(drawingAt("n5-chemistry", "modern_2014_ms", 14, [171.05, 74.4, 222.85, 80.4]), Furn.NONE);     // (the arrow, 3 pt under the rule)
  assert.equal(drawingAt("higher-mathematics", "old_higher_2013_ms", 11, [320.2, 73.8, 326.7, 73.8]), Furn.NONE);   // (Q23's √3 bar)
  assert.equal(drawingAt("higher-human-biology", "modern_2019_ms", 13, [42.2, 70.3, 69.7, 71.0]), Furn.HEADER);   // (the thin stroke under the thick)
});

test("a total on a page of the parity printing too few to measure stands at the other's column, a total (old Higher Geography 2012 Paper 2, page 16)", () => {
  assert.equal(reasons("higher-geography", "old_higher_2012_paper", 16).get(Furn.TOTAL), "(50)");
});

test("a case study's bold title in a frame opening under the section's instructions is the frame's, no instruction (N5 Business Management 2026)", { skip: !fs.existsSync(loadCourse("n5-business-management").pdf("modern_2026_paper")) }, () => {
  const fixed = reasons("n5-business-management", "modern_2026_paper", 1).get(Furn.FIXED) ?? "";
  assert.ok(fixed.includes("AttemptBOTHquestions") && !fixed.includes("GROCoffeeLtd"), fixed);
});

test("a scheme's continued row is furniture whole: its label in cells of its own, a full stop, its mark printed again (N5 Applications and Mathematics 2025 MS)", () => {
  /** the row's printed glyphs, unmarked ones in brackets */
  const row = (c: string, source: string, p: number, y: number) => {
    const doc = loadDoc(loadCourse(c), source as never, buildNames(loadCourse(c))), fu = furniture(doc, profile(doc)).pages[p]!, g = doc.page(p).glyphs;
    let out = "";
    for (let k = 0; k < g.n; k++) if (g.c[k] !== " " && Math.abs(g.box[4 * k + 1]! - y) < 1 && g.box[4 * k]! < 560) out += fu.glyph[k] === Furn.CONTINUED ? g.c[k] : `[${g.c[k]}]`;
    return out;
  };
  assert.equal(row("n5-applications-of-mathematics", "modern_2025_ms", 33, 74.1), "7.(b)Continued2");   // ("7. | (b) | Continued | 2", the 2 under "Max mark")
  assert.equal(row("n5-mathematics", "modern_2025_ms", 34, 83.6).replace(/[^\[\]]/g, ""), "");   // ("6. | Continued.": every glyph taken)
});

test("a \"(continued)\" line of cells carried over is a band of furniture, its table's top border with it: the page's content starts under it (N5 History 2014 MS, page 18)", () => {
  const c = loadCourse("n5-history"), doc = loadDoc(c, "modern_2014_ms", buildNames(c)), fu = furniture(doc, profile(doc)).pages[18]!, ds = doc.page(18).drawings;
  assert.equal(fu.continued.length, 2);
  const [y0, y1] = fu.continued;
  assert.ok(y0! > 109 && y0! < 112 && y1! > 122 && y1! < 125, `band ${y0}-${y1}`);   // (the border at 111.6, "3. (Continued)" to 123.3)
  for (let d = 0; d < ds.n; d++) if (ds.kind[d] === DrawKind.H && Math.abs(ds.box[4 * d + 1]! - y0!) < 0.5) assert.ok(fu.drawing[d] === Furn.CONTINUED || fu.drawing[d] === Furn.HEADER);   // (the header's foot, where they meet)
});

test("lettering sheared onto a face drawn in perspective is drawn as printed; a fallback face's glyphs turned twice are not (N5 Applications 2023 P, AH Biology 2016 P)", () => {
  const a = loadCourse("n5-applications-of-mathematics"), doc = loadDoc(a, "modern_2023_paper", buildNames(a)), fu = furniture(doc, profile(doc)).pages[8]!, g = doc.page(8).glyphs;
  let drawn = "";
  for (let k = 0; k < g.n; k++) if (g.sheared?.[k] && !/\s/.test(g.c[k]!)) { drawn += g.c[k]; assert.equal(fu.glyph[k], Furn.DRAWN_TEXT); }   // (its spaces left out, b6eb3ceb51)
  assert.equal(drawn.replace(/ /g, "").split("").sort().join(""), "THISWAYUPTHISWAYUP".split("").sort().join(""));   // (Box A's and Box B's "THIS WAY UP")
  const b = loadCourse("ah-biology"), bio = loadDoc(b, "modern_2016_paper", buildNames(b)).page(4).glyphs;
  assert.ok(!bio.sheared?.some((v) => v), "Q9's 2D seated level, not sheared");
});

test("a face the site has nothing like is drawn as printed, a hand's or a list box's half shown; a symbol borrowed for its line's face, a letter in a set word, a clip shaving a descender and an equation object's clip are not (old Higher Chemistry 2014 and 2008 P, AH Chemistry 2020 P, AH CS 2017 P, Higher Chemistry 2019 P, revised AH Physics 2013 P)", () => {
  const drawnOn = (id: string, source: string, p: number) => {
    const c = loadCourse(id), doc = loadDoc(c, source, buildNames(c)), pg = doc.page(p);
    return { doc, pg, mark: furniture(doc, profile(doc)).pages[p]!.glyph };
  };
  const hand = drawnOn("higher-chemistry", "old_higher_2014_paper", 13);
  for (let k = 0; k < hand.pg.glyphs.n; k++) if (/bradley/i.test(hand.doc.fonts[hand.pg.glyphs.font[k]!]!.name) && !/\s/.test(hand.pg.glyphs.c[k]!)) assert.equal(hand.mark[k], Furn.DRAWN_TEXT, "Q3's plan in Bradley Hand");
  const litre = drawnOn("higher-chemistry", "old_higher_2008_paper", 6);
  for (let k = 0; k < litre.pg.glyphs.n; k++) if (litre.pg.glyphs.c[k] === "ℓ") assert.notEqual(litre.mark[k], Furn.DRAWN_TEXT, "mol ℓ–1's litre sign");
  const keys = drawnOn("n5-chemistry", "modern_2015_paper", 6);
  for (let k = 0; k < keys.pg.glyphs.n; k++) if (/myriad/i.test(keys.doc.fonts[keys.pg.glyphs.font[k]!]!.name)) assert.notEqual(keys.mark[k], Furn.DRAWN_TEXT, "Q13's option letters, each alone");
  const angle = drawnOn("n5-mathematics", "modern_2016_paper", 20);
  assert.ok(byReason(angle.pg, angle.mark).get(Furn.DRAWN_TEXT)?.includes("143°"), "Q5's 143° drawn whole");
  const iodine = drawnOn("ah-chemistry", "modern_2020_paper", 33);
  for (let k = 0; k < iodine.pg.glyphs.n; k++) if (/tahoma/i.test(iodine.doc.fonts[iodine.pg.glyphs.font[k]!]!.name)) assert.notEqual(iodine.mark[k], Furn.DRAWN_TEXT, "I₂(aq)'s I in Tahoma");
  const box = drawnOn("ah-computing-science", "modern_2017_paper", 12);
  assert.ok(byReason(box.pg, box.mark).get(Furn.DRAWN_TEXT)?.includes("visitmyfriends"));
  const rf = drawnOn("higher-chemistry", "modern_2019_paper", 25);
  assert.ok(!byReason(rf.pg, rf.mark).get(Furn.DRAWN_TEXT)?.includes("solvent"));
  const eq = drawnOn("ah-physics", "revised_ah_2013_paper", 27);
  for (let k = 0; k < eq.pg.glyphs.n; k++) if (/symbol/i.test(eq.doc.fonts[eq.pg.glyphs.font[k]!]!.name)) assert.notEqual(eq.mark[k], Furn.DRAWN_TEXT, `${eq.pg.glyphs.c[k]}`);
});

test("a page's number printed alone at its foot, counting up with the pages, is footer and the footer line goes over it (old Higher Mathematics 2007 MS)", () => {
  const c = loadCourse("higher-mathematics"), doc = loadDoc(c, "old_higher_2007_ms", buildNames(c)), fu = furniture(doc, profile(doc));
  for (const [p, n] of [[15, "16"], [31, "16"], [6, "7"]] as const) {
    assert.equal(byReason(doc.page(p), fu.pages[p]!.glyph).get(Furn.FOOTER), n, `page ${p}`);
    assert.ok(fu.footer[p]! < fu.numbers[p]! && fu.numbers[p]! - fu.footer[p]! <= 4.01, `page ${p}: line ${fu.footer[p]} over ${fu.numbers[p]}`);
  }
});


test("an empty shaded strip atop a scheme's page is the repeated header's however far its table stands across the page (Higher History 2026 MS, pages 6, 41 and 56)", () => {
  const c = loadCourse("higher-history"), n = buildNames(c), doc = loadDoc(c, "modern_2026_ms", n), { pages } = furniture(doc, profile(doc));
  const shaded = (p: number) => { const ds = doc.page(p).drawings; return Array.from({ length: ds.n }, (_, d) => d).filter((d) => ds.fill[d] === 0xBFBFBF && ds.box[4 * d + 3]! < 60 && ds.box[4 * d + 2]! - ds.box[4 * d]! > 400); };
  for (const p of [19, 5, 40, 55]) {
    assert.equal(shaded(p).length, 2, `page ${p}`);
    assert.ok(shaded(p).every((d) => pages[p]!.drawing[d] === Furn.REPEATED), `page ${p}`);
  }
  const ds = doc.page(5).drawings, foot = Array.from({ length: ds.n }, (_, d) => d).filter((d) => ds.kind[d] === DrawKind.H && Math.abs(ds.box[4 * d + 1]! - 57.7) < 0.3 && ds.box[4 * d + 2]! - ds.box[4 * d]! > 20);
  assert.ok(foot.length > 0 && foot.every((d) => pages[5]!.drawing[d] === Furn.NONE), "the rule under it is the table's top");
});

test("a section's instruction is bold by its letters, a comma set regular in it or not (Higher Latin 2023, page 4)", () => {
  const c = loadCourse("higher-latin"), n = buildNames(c), doc = loadDoc(c, "modern_2023_paper", n), { pages } = furniture(doc, profile(doc)), g = doc.page(3).glyphs;
  const title = Array.from({ length: g.n }, (_, k) => k).filter((k) => g.box[4 * k + 1]! > 128 && g.box[4 * k + 3]! < 144 && g.c[k]!.trim());
  assert.ok(title.length > 15 && title.every((k) => pages[3]!.glyph[k] === Furn.FIXED));
});
