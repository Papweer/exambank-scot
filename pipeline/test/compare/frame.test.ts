import { test } from "node:test";
import assert from "node:assert/strict";
import type { FrameInput } from "../../compare/checking.ts";
import { checkFrame } from "../../compare/frame.ts";
import { checkRows, type RowItem } from "../../compare/formulas.ts";
import { layout, metrics } from "../../core/site.ts";
import type { Plane } from "../../look/ink.ts";

const S = 3, style = { size: 11, lf: 1.2, ps: 5.65, sup: { size: 0.67, up: 0.4 }, sub: { size: 0.67, down: 0.25 } };
const reg = metrics("Regular"), A = reg.ascent / reg.upem, D = -reg.descent / reg.upem;
const text = { id: "o1", t: "text", x: 10, y: 5, w: 80, paras: [{ runs: [{ s: "ab." }] }] };
const chars = layout.wordsOf({ ...text, x: 0, y: 0 } as never, style as never)[0]![0]!;
const white = (): Plane => ({ w: 100 * S, h: 30 * S, data: new Uint8Array(100 * S * 30 * S).fill(255) });
/** each letter as a block of ink (a full stop a small square on the baseline), dx px across */
function letters(p: Plane, dx = 0, skip = ""): Plane {
  for (const c of chars.chars) {
    if (skip.includes(c.c)) continue;
    const x0 = (10 + c.x0) * S + 2 + dx, x1 = (10 + c.x1) * S - 2 + dx, base = (5 + chars.baseline) * S, top = c.c === "." ? base - 4 : base - 18;
    for (let y = Math.round(top); y < Math.round(base); y++) for (let x = Math.round(x0); x < Math.round(x1); x++) p.data[y * p.w + x] = 0;
  }
  return p;
}
function input(drawn: { text: Plane; graphics?: Plane }, more: Partial<FrameInput> = {}): FrameInput {
  return {
    key: "paper/a", frame: { w: 100, h: 30, source: [{ doc: "x_2020_paper", page: 0, rect: [0, 0, 100, 30], at: [0, 0], dy: 0 }], objects: [text] } as never,
    style, sameFace: true, drawn: { text: drawn.text, graphics: drawn.graphics ?? white() }, printed: () => ({ text: letters(white()), lines: white() }),
    objects: { o1: [10, 5, 90, 20] }, work: { o1: { at: [0, 0], region: 0, page: 0, box: [10, 5, 90, 20], letters: [0, 1, 2],
      lb: chars.chars.flatMap((c) => [10 + c.x0, 5 + chars.baseline - A * 11, 10 + c.x1, 5 + chars.baseline + D * 11]), lh: "111" } },
    ...more,
  };
}

test("frame: the area rule passes a word drawn a pixel off and fails one missing its full stop", () => {
  assert.deepEqual(checkFrame(input({ text: letters(white()) })).words.bad, []);
  assert.deepEqual(checkFrame(input({ text: letters(white(), 1) })).words.bad, []);
  const r = checkFrame(input({ text: letters(white(), 0, ".") }));
  assert.equal(r.words.bad.length, 1);
  assert.equal(r.words.bad[0]!.text, "ab.");
  assert.deepEqual(r.objects, { n: 1, cleared: 0 });
});

test("frame: a text drawn over a line it did not print over collides", () => {
  const g = white();
  for (let x = 0; x < g.w; x++) for (let y = 13 * S; y < 13 * S + 2; y++) g.data[y * g.w + x] = 0;   // (a rule through the word)
  assert.equal(checkFrame(input({ text: letters(white()) })).collisions.bad.length, 0);
  assert.equal(checkFrame(input({ text: letters(white()), graphics: g })).collisions.bad.length, 1);
});

test("frame: a text standing on a line touches it, spacing; through it, it collides", () => {
  const base = Math.round((5 + chars.baseline) * S);
  const rule = (y: number) => { const g = white(); for (let x = 0; x < g.w; x++) for (let v = y; v < y + 2; v++) g.data[v * g.w + x] = 0; return g; };
  assert.equal(checkFrame(input({ text: letters(white()), graphics: rule(base) })).collisions.bad.length, 0);        // (under its feet)
  assert.equal(checkFrame(input({ text: letters(white()), graphics: rule(base - 3) })).collisions.bad.length, 1);    // (a pixel of ink past it)
});

test("frame: a text set on a fill as printed does not collide, wherever in the fill it is drawn", () => {
  const fill = (): Plane => { const p = white(); for (let y = 2 * S; y < 25 * S; y++) for (let x = 5 * S; x < 95 * S; x++) p.data[y * p.w + x] = 40; return p; };
  const printed = () => ({ text: letters(white()), lines: fill() });
  assert.equal(checkFrame(input({ text: letters(white()), graphics: fill() }, { printed })).collisions.bad.length, 0);
  assert.equal(checkFrame(input({ text: letters(white(), 1), graphics: fill() }, { printed })).collisions.bad.length, 0);
  assert.equal(checkFrame(input({ text: letters(white(), 9), graphics: fill() }, { printed })).collisions.bad.length, 0);   // (3 pt: past SHIFT)
});

test("frame: a scheme's slot shows what it printed, brackets and stops aside", () => {
  const slot = { id: "o2", t: "slot", k: "marks", part: "a", x: 92, y: 5 };
  const run = (shown: string, printedText: string) => checkFrame(input({ text: letters(white()) }, {
    key: "ms/a", frame: { w: 100, h: 30, source: [{ doc: "x_2020_ms", page: 0, rect: [0, 0, 100, 30], at: [0, 0], dy: 0 }], objects: [text, slot] } as never,
    work: { o1: { at: [0, 0], region: 0, page: 0, box: [10, 5, 90, 20], letters: [0, 1, 2] }, o2: { at: [0, 0], region: 0, page: 0, box: [92, 5, 98, 18], fill: { s: printedText } } }, slotFill: new Map([["o2", shown]]),
  })).slots.bad.length;
  assert.equal(run("2", "(2)"), 0);
  assert.equal(run("3", "1"), 1);
});

test("frame: a house word drawn a point off its print fails; the same in another face's re-set text does not", () => {
  const off = checkFrame(input({ text: letters(white(), 3) })).words.bad;
  assert.equal(off.length, 1);
  assert.match(off[0]!.why, /right of its print/);
  const work = (lh: string) => ({ o1: { at: [0, 0], region: 0, page: 0, box: [10, 5, 90, 20], letters: [0, 1, 2], lb: input({ text: white() }).work.o1!.lb, lh } });
  assert.equal(checkFrame(input({ text: letters(white(), 3) }, { sameFace: false, work: work("mmm") })).words.bad.length, 0);   // (each letter on its own, re-set)
  assert.equal(checkFrame(input({ text: letters(white(), 1) }, { work: work("mmm") })).words.bad.length, 0);   // (Trebuchet MS in place, a pixel off)
});

test("frame: a re-set word fails off its line, not with its whole text moved", () => {
  const t3 = { ...text, paras: [{ runs: [{ s: "ab cd ef" }] }] }, words = layout.wordsOf({ ...t3, x: 0, y: 0 } as never, style as never)[0]!;
  const ink = (dy: (w: number) => number): Plane => {   // (each letter a block, each word dy px down)
    const p = white();
    words.forEach((w, k) => { for (const c of w.chars) {
      if (!c.c.trim()) continue;
      const x0 = (10 + c.x0) * S + 2, x1 = (10 + c.x1) * S - 2, base = (5 + w.baseline) * S + dy(k);
      for (let y = Math.round(base - 18); y < Math.round(base); y++) for (let x = Math.round(x0); x < Math.round(x1); x++) p.data[y * p.w + x] = 0;
    } });
    return p;
  };
  const cs = words.flatMap((w) => w.chars.filter((c) => c.c.trim()));
  const run = (dy: (w: number) => number) => checkFrame(input({ text: ink(dy) }, {
    frame: { w: 100, h: 30, source: [{ doc: "x_2020_paper", page: 0, rect: [0, 0, 100, 30], at: [0, 0], dy: 0 }], objects: [t3] } as never,
    sameFace: false, printed: () => ({ text: ink(() => 0), lines: white() }),
    work: { o1: { at: [0, 0], region: 0, page: 0, box: [10, 5, 90, 20], letters: cs.map((_, k) => k), lb: cs.flatMap((c) => [10 + c.x0, 5 + words[0]!.baseline - A * 11, 10 + c.x1, 5 + words[0]!.baseline + D * 11]), lh: "m".repeat(cs.length) } },
  })).words.bad;
  assert.deepEqual(run(() => 0), []);
  assert.deepEqual(run(() => 6), []);                 // (the whole text 2 pt down: re-setting's move)
  const off = run((k) => (k === 2 ? 6 : 0));
  assert.equal(off.length, 1);
  assert.match(off[0]!.why, /^"ef" drawn 2 pt below its line/);
});

test("frame: a word drawn heavier than its print fails by its weight", () => {
  const heavy = (p: Plane): Plane => {          // (each letter's block two pixels wider either side: as bold is)
    for (const c of chars.chars) {
      const x0 = (10 + c.x0) * S, x1 = (10 + c.x1) * S, base = (5 + chars.baseline) * S, top = c.c === "." ? base - 4 : base - 18;
      for (let y = Math.round(top); y < Math.round(base); y++) for (let x = Math.round(x0); x < Math.round(x1); x++) p.data[y * p.w + x] = 0;
    }
    return p;
  };
  const r = checkFrame(input({ text: heavy(white()) })).words.bad;
  assert.equal(r.length, 1);
  assert.match(r[0]!.why, /heavier/);
});

test("frame: on a re-set frame a rule the export moved with the text re-set above it is compared where it stands", () => {
  const rule = (y: number): Plane => { const p = white(); for (let x = 20 * S; x < 80 * S; x++) for (let k = 0; k < 2; k++) p.data[(y * S + k) * p.w + x] = 0; return p; };
  const shape = { id: "o2", t: "shape", k: "line", x: 20, y: 22, w: 60, h: 0, stroke: 0.6 };   // (printed at 25, placed 3 pt higher)
  const base = input({ text: letters(white()) });
  const run = (sameFace: boolean) => checkFrame(input({ text: letters(white()), graphics: rule(22) }, {
    frame: { w: 100, h: 30, source: [{ doc: "x_2020_paper", page: 0, rect: [0, 0, 100, 30], at: [0, 0], dy: 0 }], objects: [text, shape] } as never,
    sameFace, printed: () => ({ text: letters(white()), lines: rule(25) }),
    work: { ...base.work, o2: { at: [0, 0], region: 0, page: 0, box: [20, 25, 80, 25.6] } },
  })).lines.bad.length;
  assert.equal(run(false), 0);
  assert.ok(run(true) > 0);                           // (in the site's face nothing is re-set: a rule off its print)
});

test("frame: a rule printed and drawn a pixel apart either side of a re-set text's blank is explained", () => {
  const upright = (x: number): Plane => { const p = white(); for (let y = 15; y < 75; y++) p.data[y * p.w + x] = 0; return p; };
  const r = checkFrame(input({ text: letters(white()), graphics: upright(276) }, { sameFace: false, printed: () => ({ text: letters(white()), lines: upright(274) }) }));
  assert.deepEqual(r.lines.bad.map((b) => b.why), []);   // (the text's blank reaches 275 px: the printed rule in it, the drawn one past it)
});

test("frame: a rule printed thick and drawn thin fails by its weight; drawn a pixel lighter it passes", () => {
  const rule = (px: number): Plane => { const p = white(); for (let x = 20 * S; x < 80 * S; x++) for (let k = 0; k < px; k++) p.data[(25 * S + k) * p.w + x] = 0; return p; };
  const run = (drawn: number, printed: number) => checkFrame(input({ text: letters(white()), graphics: rule(drawn) }, { printed: () => ({ text: letters(white()), lines: rule(printed) }) })).lines.bad.map((b) => b.why);
  assert.ok(run(2, 6).some((w) => /printed thick is drawn thin/.test(w)));   // (2 pt printed, 0.67 drawn)
  assert.ok(run(6, 2).some((w) => /drawn thick is printed thin/.test(w)));
  assert.deepEqual(run(5, 6), []);
  assert.deepEqual(run(2, 2), []);
});

test("rows: a re-set line printed beside a wider one off its baseline is held to it; the wider never to it (Mechanics 2016 scheme Q7's \"3 and 4\", 7 pt, printed 5 pt over its line)", () => {
  const item = (id: string, base: number, size: number, dy: number): RowItem => ({ id, what: `the line "${id}…"`, box: [0, 0, 1, 1], base, move: [0, dy], same: true, formula: false, within: "0,0", ends: [0, 5 * id.length], size });
  const rows = (dy: number) => { const rep = { words: { n: 0, bad: [] as { why: string }[] }, formulas: { n: 0, bad: [] } }; checkRows({ rep } as never, [item("Alternative", 424, 11, 0), item("3 and 4", 419, 7, dy)], 1); return rep.words.bad.map((b) => b.why); };
  assert.deepEqual(rows(0), []);
  assert.deepEqual(rows(5), ['the line "3 and 4…" drawn 5 pt below the rest of its printed line']);
  const apart = { rep: { words: { n: 0, bad: [] as { why: string }[] }, formulas: { n: 0, bad: [] } } };   // (in another container: not beside it)
  checkRows(apart as never, [item("Alternative", 424, 11, 0), { ...item("3 and 4", 419, 7, 5), within: "100,0" }], 1);
  assert.deepEqual(apart.rep.words.bad, []);
  const far = { rep: { words: { n: 0, bad: [] as { why: string }[] }, formulas: { n: 0, bad: [] } } };     // (far along: not set with it)
  checkRows(far as never, [item("Alternative", 424, 11, 0), { ...item("3 and 4", 419, 7, 5), ends: [200, 235] }], 1);
  assert.deepEqual(far.rep.words.bad, []);
});
