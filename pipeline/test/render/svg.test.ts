import { test } from "node:test";
import assert from "node:assert/strict";
import { loadCourse } from "../../core/course.ts";
import { QuestionContext, workerEnv } from "../../run/context.ts";
import { claimSide, type FigureObj } from "../../structure/region.ts";
import { figureFile, prune, round, roundPath, selectionOf, slim, svgFaults } from "../../render/svg.ts";

test("svg: path numbers rounded keep their separators (a point or a sign parted them: rounded, a space must)", () => {
  assert.equal(roundPath("M12.004-0.004L3.001.5C1.23456 2.34567 .1 .2 3 4", 2), "M12 0L3 0.5C1.23 2.35 0.1 0.2 3 4");
  assert.equal(round('<path transform="matrix(0.00048828,0,0,-0.00048828,12.34567,8)" d="M1.234 5.678"/>'),
    '<path transform="matrix(0.0004883,0,0,-0.0004883,12.3457,8)" d="M1.23 5.68"/>');   // (a glyph's scale keeps 4 digits)
});

test("svg: a figure's file by replay holds its own drawings and drawn text, its box the figure's", () => {
  const course = loadCourse("n5-design-and-manufacture"), ctx = new QuestionContext(course, "modern_2024_p1_q3", workerEnv()), s = claimSide(ctx, "paper");
  const f = s.objects.find((o): o is FigureObj => o.kind === "figure")!, raw = ctx.doc(s.doc).raw.pages[f.page]!;
  const sel = selectionOf(raw, ctx.page(s.doc, f.page), f);
  assert.ok(sel.ops.some((v) => v === 1) && f.glyphs.length > 90);                 // (the hand-drawn table and its 99 letters)
  const { kind, bytes } = figureFile(ctx.pdf(s.doc), f.page, sel, f.cluster), svg = new TextDecoder().decode(bytes);
  const [, , w, h] = /viewBox="([\d.]+) ([\d.]+) ([\d.]+) ([\d.]+)"/.exec(svg)!.slice(1).map(Number);
  assert.equal(kind, "svg");
  assert.ok(Math.abs(w! - (f.cluster[2] - f.cluster[0] + 2)) < 0.5 && Math.abs(h! - (f.cluster[3] - f.cluster[1] + 2)) < 0.5, `${w}×${h}`);
  const paths = [...svg.matchAll(/\sd="([^"]*)"/g)].map((m) => m[1]).join(" ");
  assert.ok(paths.length > 0 && !/\.\d{3,}/.test(paths), "path numbers to 2 places");
});

test("svg: a figure's moved point (a bond's end following its re-set atom) is drawn at its new place; a move matching no point changes nothing", () => {
  const course = loadCourse("n5-design-and-manufacture"), ctx = new QuestionContext(course, "modern_2024_p1_q3", workerEnv()), s = claimSide(ctx, "paper");
  const f = s.objects.find((o): o is FigureObj => o.kind === "figure")!, raw = ctx.doc(s.doc).raw.pages[f.page]!, pg = ctx.page(s.doc, f.page);
  const sel = selectionOf(raw, pg, f), it = pg.drawings.items, text = (points?: number[][]) => new TextDecoder().decode(figureFile(ctx.pdf(s.doc), f.page, sel, f.cluster, points ? { points } : undefined).bytes);
  const j = it.start[f.drawings[0]!]!, x = it.xy[8 * j]!, y = it.xy[8 * j + 1]!;   // (its first path's start: the hand-drawn table's curves)
  const plain = text();
  assert.equal(text([[x + 50, y + 50, x, y]]), plain);
  assert.notEqual(text([[x, y, x + 3, y]]), plain);
});

test("slim: stroke attributes at their default go, a miter limit with a round join, the unused namespace, a clip path twice one", () => {
  const svg = `<svg xmlns="x" xmlns:inkscape="i"><defs><clipPath id="a"><path d="M0 0H1"/></clipPath><clipPath id="b"><path d="M0 0H1"/></clipPath></defs>`
    + `<path stroke-linejoin="miter" stroke-linecap="butt" stroke-miterlimit="4" d="M1 1H5"/><path stroke-linejoin="round" stroke-miterlimit="10" d="M2 2H5"/>`
    + `<path stroke-linejoin="miter" stroke-miterlimit="10" transform="matrix(1,0,0,-1,0,9)" d="M3 3H5" clip-path="url(#b)"/></svg>`;
  assert.equal(slim(svg), `<svg xmlns="x"><defs><clipPath id="a"><path d="M0 0H1"/></clipPath></defs><path d="M1 1H5"/>`
    + `<path stroke-linejoin="round" d="M2 2H5"/><path stroke-miterlimit="10" transform="matrix(1,0,0,-1,0,9)" d="M3 3H5" clip-path="url(#a)"/></svg>`);
});

test("prune: groups holding nothing and clip paths nothing uses go; what paints stays", () => {
  const svg = `<svg><defs><clipPath id="a"><path d="M0 0H1"/></clipPath><clipPath id="b"><path d="M0 0H2"/></clipPath></defs>`
    + `<g clip-path="url(#a)"><g style="mix-blend-mode:screen"></g></g><g clip-path="url(#b)"><path d="M1 1H5"/></g></svg>`;
  assert.equal(prune(svg), `<svg><defs><clipPath id="b"><path d="M0 0H2"/></clipPath></defs><g clip-path="url(#b)"><path d="M1 1H5"/></g></svg>`);
});

test("prune: definitions nothing drawn uses go, those a kept one uses by an id inside it stay (a page's soft masks)", () => {
  const defs = `<mask id="m1"><image id="i1" width="2" height="1"/></mask>\n<mask id="m2"><use xlink:href="#i1"/></mask>\n`
    + `<mask id="m3"><use xlink:href="#i1"/></mask>\n<g><mask id="m4"/></g>\n`;
  assert.equal(prune(`<svg><defs>\n${defs}</defs><g mask="url(#m2)"><path d="M1 1H5"/></g></svg>`),
    `<svg><defs>\n<mask id="m1"><image id="i1" width="2" height="1"/></mask>\n<mask id="m2"><use xlink:href="#i1"/></mask>\n</defs><g mask="url(#m2)"><path d="M1 1H5"/></g></svg>`);
  assert.equal(prune(`<svg><defs>\n${defs}</defs><path d="M1 1H5"/></svg>`), `<svg><path d="M1 1H5"/></svg>`);   // (none used: all go)
});

test("svg: a figure's tiling pattern carries its cell, so the pattern is not written empty (AH CS 2026 Q4's snakes)", () => {
  const course = loadCourse("ah-computing-science"), ctx = new QuestionContext(course, "modern_2026_p1_q4", workerEnv()), s = claimSide(ctx, "paper");
  const tiled = s.objects.filter((o): o is FigureObj => o.kind === "figure").find((f) => f.pictures.some((i) => ctx.page(s.doc, f.page).pictures.kind[i] === 3))!;
  const raw = ctx.doc(s.doc).raw.pages[tiled.page]!, sel = selectionOf(raw, ctx.page(s.doc, tiled.page), tiled);
  const svg = new TextDecoder().decode(figureFile(ctx.pdf(s.doc), tiled.page, sel, tiled.cluster).bytes);
  const tiles = [...svg.matchAll(/<g id="pattern_tile_\d+">([\s\S]*?)<\/g>/g)].map((m) => m[1]!.trim().length);
  assert.ok(tiles.length > 0 && tiles.every((n) => n > 0), JSON.stringify(tiles));
  const pg = ctx.page(s.doc, tiled.page), bare = selectionOf(raw, pg, { ...tiled, pictures: tiled.pictures.filter((i) => pg.pictures.kind[i] !== 3) });
  const other = new TextDecoder().decode(figureFile(ctx.pdf(s.doc), tiled.page, bare, tiled.cluster).bytes);   // (the same figure
  assert.ok(!other.includes("<pattern") && svgFaults(other).length === 0);                                      //  without its tiles:
});                                                                                                            //  none written, empty)
