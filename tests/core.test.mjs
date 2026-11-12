// The site core's shared modules, in Node: the layout model (layout.js) against its golden placements
// (tests/layout_golden.json), compaction (compact.js) and re-breaking (rebreak.js) on small made-up frames and texts,
// a scheme's number slot in its printed form (scheme.js), and what a screen reader is told of a formula and a figure
// (speech.js), over every formula in site/data.
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { setMetrics } from "../site/js/core/fontmetrics.js";
import { place, textBox, textRise, wordsOf, first } from "../site/js/core/layout.js";
import { addMaths, mathsKey } from "../site/js/core/maths.js";
import { rise, frameCuts } from "../site/js/core/frame.js";
import { texSpeak, texSpeech, figureWords } from "../site/js/core/speech.js";
import { compact } from "../site/js/core/compact.js";
import { filled, numberIn } from "../site/js/core/scheme.js";
import { txAtoms, txRuns, txReflow, TX_OVER } from "../site/js/core/rebreak.js";

setMetrics(JSON.parse(fs.readFileSync(new URL("../site/fonts/metrics.json", import.meta.url))));
const STYLE = { lf: 1.2, ps: 5.65, size: 11, sub: { down: 0.2727, size: 0.6661 }, sup: { size: 0.6664, up: 0.4 } };
const near = (a, b, what) => assert.ok(Math.abs(a - b) < 0.01, `${what}: ${a}, not ${b}`);
const golden = JSON.parse(fs.readFileSync(new URL("./layout_golden.json", import.meta.url)));
addMaths(golden.maths);

test("layout: every golden text placed as it was (each line's x, baseline and width, its runs' x and width)", () => {
  const close = (a, b) => Math.abs(a - b) < 1e-3, off = [];
  for (const c of golden.cases) {
    const got = place(c.section, c.style);
    const ok = got.length === c.expect.length && got.every((l, i) => {
      const e = c.expect[i];
      return close(l.x, e.x) && close(l.baseline, e.baseline) && close(l.width, e.width) && l.runs.length === e.runs.length
        && l.runs.every((r, k) => close(r.x, e.runs[k][0]) && close(r.width, e.runs[k][1]));
    });
    if (!ok) off.push(c.id);
  }
  assert.deepEqual(off, []);
});

test("layout: words end where their line does (unjustified), a text's height reaches its last line", () => {
  const off = [];
  for (const c of golden.cases) {
    const lines = place(c.section, c.style), words = wordsOf(c.section, c.style);
    const plain = c.section.paras.every(p => !p.align && !p.runs.some(r => r.tab || "tex" in r));
    lines.forEach((l, i) => {
      const last = words[i].at(-1);
      if (plain && last && Math.abs(last.x1 - (l.x + l.width)) > 0.01 && !/ $/.test(String(l.runs.at(-1)?.run.s ?? ""))) off.push(`${c.id}: words end apart from their line`);
    });
    if (lines.length && textBox(c.section, c.style) < lines.at(-1).baseline) off.push(`${c.id}: a height above its last baseline`);
  }
  assert.deepEqual(off, []);
});

// a first line's formula taller than the line's half-leading and ascent reaches above the text's top by the difference
// (a matrix, 20 pt over its baseline), drawn `dy` lower by that less; plain words and the golden texts never reach below
test("textRise and rise: a tall first-line formula rises over a text's top, a group's label's over its group's", () => {
  addMaths({ [mathsKey("M", 11, {})]: { w: 30, h: 20, d: 15 } });
  const st = { ...STYLE }, top = first([{ s: "x" }], st), t = runs => ({ w: 400, paras: [{ runs }] });
  near(textRise(t([{ s: "For " }, { tex: "M" }]), st), 20 - top, "a matrix over its first line");
  near(textRise(t([{ tex: "M", dy: 3 }]), st), 17 - top, "a formula drawn lower rises less");
  assert.equal(textRise(t([{ s: "Plain words" }]), st), 0, "plain words rise nothing");
  assert.deepEqual(golden.cases.filter(c => textRise(c.section, c.style) < 0).map(c => c.id), [], "never negative");
  const label = { t: "text", x: 0, y: 2, w: 60, paras: [{ runs: [{ tex: "M" }] }] };   // (a figure's label, a matrix, 2 pt into its group)
  near(rise({ t: "group", y: 0, children: [label] }, st), 20 - top - 2, "a group's label's formula over the group's top");
  assert.equal(rise({ t: "table", y: 0, rows: [30], cols: [80], cells: [{ r: 0, c: 0, children: [label] }] }, st), 0, "a table's cells are its own (its rules printed)");
  near(frameCuts({ objects: [{ t: "text", y: 0, w: 100, paras: [{ runs: [{ s: "a" }] }] }, { t: "group", y: 60, children: [label] }] }, st)[0], 60 - (20 - top - 2), "a cut above a group's rising label");
});

const text = (id, x, y, w, h) => ({ id, t: "text", x, y, w, h, paras: [{ runs: [{ s: id }] }] });
const grown = by => ({ height: o => (o.id in by ? by[o.id] : undefined) });   // (heights now: what grew; the rest their h)

test("compact: what is under a grown text moves down by its growth, its gap kept; what is beside it stays", () => {
  const f = { h: 120, objects: [text("a", 0, 0, 200, 20), text("b", 0, 30, 200, 20), text("c", 0, 60, 100, 20), text("side", 300, 30, 50, 20)] };
  const h = compact(f, grown({ a: 30 }));
  assert.deepEqual([f.objects.map(o => o.y), h], [[0, 40, 70, 30], 130]);
});

test("compact: nothing grown, nothing moved or written", () => {
  const f = { h: 100, objects: [text("a", 0, 0.123, 200, 20), text("b", 0, 30.456, 200, 20)] };
  compact(f, {});
  assert.deepEqual([f.objects.map(o => o.y), f.h], [[0.123, 30.456], 100]);
});

test("compact: a text grown shorter pulls up what is under it, the frame with it", () => {
  const f = { h: 100, objects: [text("a", 0, 0, 200, 40), text("b", 0, 50, 200, 20)] };
  compact(f, grown({ a: 30 }));
  assert.deepEqual([f.objects[1].y, f.h], [40, 90]);
});

test("compact: a box printed up to 2 pt into the next is still over it", () => {
  const f = { h: 100, objects: [text("a", 0, 0, 200, 21.5), text("b", 0, 20, 200, 20)] };
  compact(f, grown({ a: 31.5 }));
  near(f.objects[1].y, 30, "b");
});

test("compact: a slot riding a text's line goes with that line, its place under the line kept", () => {
  const t = text("t", 0, 50, 300, 40), s = { id: "s", t: "slot", k: "marks", x: 400, y: 80, h: 10 };
  const f = { h: 100, objects: [text("a", 0, 0, 300, 20), t, s] };
  compact(f, { ...grown({ a: 25 }), anchors: new Map([[s, { to: t, line: 1, dy: 2 }]]), lineTop: (x, line) => (line === 1 ? 28 : 0) });
  assert.deepEqual([t.y, s.y], [55, 55 + 28 + 2]);
});

test("compact: a thing added keeps what comes after it at its gap to the place; what is not under it stays", () => {
  const added = text("new", 0, 28, 200, 13);
  const f = { h: 100, objects: [text("a", 0, 0, 200, 20), added, text("b", 0, 30, 200, 20), { id: "lab", t: "slot", k: "label", x: -30, y: 30, w: 20, h: 10 }] };
  compact(f, { was: o => (o === added ? [20, 20] : undefined) });
  assert.deepEqual([added.y, f.objects[2].y, f.objects[3].y, f.h], [28, 28 + 13 + 10, 30, 121]);
});

test("compact: a cell grown past its row grows the row (within its room it stays), what is under the table moving", () => {
  const tall = text("tall", 2, 2, 90, 30), short = text("short", 2, 2, 90, 10);
  const tb = { id: "tb", t: "table", x: 0, y: 0, cols: [100, 100], rows: [36, 20],
               cells: [{ r: 0, c: 0, children: [tall] }, { r: 0, c: 1, children: [short] }, { r: 1, c: 0, children: [] }] };
  const f = { h: 80, objects: [tb, text("under", 0, 60, 200, 10)] };
  compact(f, grown({ short: 25 }));
  assert.deepEqual([tb.rows[0], f.objects[1].y], [36, 60], "grown within its row's room");
  compact(f, grown({ tall: 40, short: 10 }));
  assert.deepEqual([tb.rows[0], f.objects[1].y, f.h], [46, 70, 90], "grown past its row");
});

test("compact: a spanning cell's growth goes to its last row", () => {
  const tb = { t: "table", x: 0, y: 0, cols: [100], rows: [20, 20], cells: [{ r: 0, c: 0, rs: 2, children: [text("span", 2, 2, 90, 36)] }] };
  compact({ h: 40, objects: [tb] }, grown({ span: 46 }));
  assert.deepEqual(tb.rows, [20, 30]);
});

// (revised Higher Chemistry 2012 MS Q3 (b)'s label columns: a cell's joint, its column drawn only there)
test("compact: a short rule standing on the moved foot rule goes with it; one standing clear stays", () => {
  const foot = { t: "shape", x: 0, y: 60, w: 400, h: 0 }, joint = { t: "shape", x: 50, y: 59.52, w: 0, h: 0.48 }, apart = { t: "shape", x: 50, y: 40, w: 0, h: 0.48 };
  compact({ h: 61, objects: [text("a", 100, 0, 200, 20), foot, joint, apart] }, grown({ a: 30 }));
  near(foot.y, 70, "foot"); near(joint.y, 69.52, "joint"); near(apart.y, 40, "apart");
});

test("compact: an option group grows with its texts; a figure is rigid", () => {
  const opt = { t: "group", role: "option", x: 0, y: 0, w: 200, h: 30, children: [text("o1", 10, 0, 180, 12), text("o2", 10, 14, 180, 12)] };
  const fig = { t: "group", role: "figure", x: 0, y: 40, w: 200, h: 50, children: [text("lab", 10, 10, 30, 10)] };
  compact({ h: 100, objects: [opt, fig] }, grown({ o1: 24, lab: 30 }));
  assert.deepEqual([opt.children[1].y, opt.h, fig.y, fig.children[0].y], [26, 42, 52, 10]);
});

test("compact: a drawn table's column rule runs on to the moved foot rule", () => {
  const rule = { t: "shape", x: 100, y: 0, w: 0, h: 60 }, foot = { t: "shape", x: 0, y: 60, w: 200, h: 0 };
  const f = { h: 70, objects: [rule, text("a", 2, 2, 90, 20), { t: "shape", x: 0, y: 30, w: 200, h: 0 }, text("b", 2, 32, 90, 20), foot, text("after", 0, 65, 200, 5)] };
  compact(f, grown({ a: 30 }));
  assert.deepEqual([foot.y, rule.h, f.objects[5].y], [70, 70, 75]);
});

test("compact: an answer space and its note move down with what is above them", () => {
  const f = { h: 120, objects: [text("a", 0, 0, 200, 20), text("note", 0, 30, 100, 10)], spaces: [{ y: 30, h: 80, note: 30 }] };
  compact(f, grown({ a: 30 }));
  assert.deepEqual([f.spaces[0].y, f.spaces[0].note, f.objects[1].y, f.h], [40, 40, 40, 130]);
});

test("scheme: a number in its slot's printed form, a code padded with zeros, in the first slot only", () => {
  const fill = (form, num) => filled({ objects: [{ t: "slot", k: "num", form }, { t: "slot", k: "num", form }] }, null, null, { num }).objects.map(o => o._fill?.s ?? null);
  assert.deepEqual([fill("Question #", "14."), fill("1.##", "6."), fill("2.##", "11."), fill("1.##", "123."), fill(undefined, "4.")],
                   [["Question 14", null], ["1.06", null], ["2.11", null], ["1.123", null], ["4.", null]]);
  assert.equal(numberIn("1.##", 5), "1.05");
});

test("scheme: a number bold at its text's size, or in its printed weight, face and size", () => {
  const look = o => filled({ objects: [{ t: "slot", k: "num", ...o }] }, null, null, { num: "2." }).objects[0]._fill;
  assert.deepEqual(look({}), { s: "2.", b: 1 });
  assert.deepEqual(look({ form: "Question #:", font: "serif", size: 12, b: 0 }), { s: "Question 2:", b: 0, font: "serif", size: 12 });
});

test("rebreak: a paragraph as atoms and back, as stored", () => {
  const para = { runs: [{ s: "metal " }, { lb: 1 }, { s: "plates", b: 1 }, { s: " are " }, { lb: 1 }, { s: "charged" }] };
  const { atoms, soft } = txAtoms(para);
  assert.deepEqual(txRuns(atoms, soft), para.runs);
});

test("rebreak: re-broken at its width every line fits, the forced break kept; made wide, one line to it", () => {
  const o = { t: "text", w: 120, paras: [{ runs: [{ s: "The particle is accelerated between the plates by the electric field" }, { br: 1 }, { s: "Next" }] }] };
  txReflow(o, STYLE);
  const lines = place(o, STYLE), runs = o.paras[0].runs;
  assert.ok(lines.length >= 4, `${lines.length} lines`);
  assert.deepEqual(lines.filter(l => l.width > o.w + TX_OVER + 0.01).map(l => l.width), [], "lines past the width");
  assert.ok(runs.some(r => r.br) && runs.at(-1).s === "Next", "the forced break kept");
  o.w = 1000;
  txReflow(o, STYLE);
  assert.equal(place(o, STYLE).length, 2);
});

test("layout: a justified paragraph fits its lines to its width, never the last nor one a forced break ends (old AH Biology 2009 MS Q1's answers)", () => {
  const o = { t: "text", w: 200, paras: [{ align: "j", runs: [{ s: "Older trees more in Zion" }, { lb: 1 }, { s: "North Creek" }, { br: 1 }, { s: "Younger trees much more in" }, { lb: 1 }, { s: "Zion" }] }] };
  const widths = place(o, STYLE).map(l => Math.round(l.width * 100) / 100);
  assert.equal(widths.length, 4);
  assert.equal(widths[0], 200);
  assert.ok(widths[1] < 200, `${widths}`);
  assert.equal(widths[2], 200);
  assert.ok(widths[3] < 200, `${widths}`);
});

test("speech: formulas said from their structure", () => {
  const said = [["6\\cdot02\\times10^{23}", "6.02 times 10 to the power 23"], ["\\dfrac{2\\cdot48}{0\\cdot775}", "2.48 over 0.775"],
    ["\\sqrt[3]{x}", "the cube root of x"], ["\\surd(41{·}5\\div5)", "root ( 41.5 divided by 5 )"], ["12\\cdot\\dot{3}", "12.3 recurring"],
    ["\\overrightarrow{\\mathrm{TB}}=\\left(\\begin{gathered}15\\\\[-0.14em]15\\\\[-0.13em]6\\end{gathered}\\kern0.15em\\right)", "vector TB equals ( 15; 15; 6 )"],
    ["\\mathop{\\displaystyle\\int}\\limits_{0}^{3}x^{2}dx", "the integral of from 0 to 3 x squared d x"], ["10^{2}\\cdot3", "10 squared times 3"],
    ["\\dfrac{9}{2}\\left(\\rule[-0.56em]{0em}{1.62em}\\text{unit}\\mathrm{s}^{2}\\right)", "9 over 2 ( unit s squared )"],
    ["-\\operatorname{cos\\kern0.13em ec}^{2}3x", "minus cosec squared 3 x"]];   // (a name's printed gap unsaid)
  assert.deepEqual(said.map(([t]) => texSpeech(t)), said.map(([, w]) => w));
});

test("speech: a figure named with the words printed in it, its formulas said", () => {
  const fig = { t: "group", role: "figure", children: [{ t: "img" }, { t: "text", paras: [{ runs: [{ s: "Source " }, { s: "D", b: 1 }] }] },
    { t: "group", children: [{ t: "text", paras: [{ runs: [{ tex: "v=\\dfrac{d}{t}" }] }] }] }] };
  assert.equal(figureWords(fig), "Source D v equals d over t");
});

test("speech: every formula in the bank (site/data) said with every command known, no markup said, decimals as decimals", () => {
  const DATA = new URL("../site/data/", import.meta.url), tex = new Set(), unknown = new Map(), leaks = [];
  for (const c of fs.readdirSync(DATA)) {
    const dir = new URL(`${c}/q/`, DATA);
    if (fs.existsSync(dir)) for (const f of fs.readdirSync(dir)) if (f.endsWith(".json"))
      for (const m of fs.readFileSync(new URL(f, dir), "utf8").matchAll(/"tex":\s*("(?:[^"\\]|\\.)*")/g)) tex.add(JSON.parse(m[1]));
  }
  for (const t of tex) {
    const { words, unknown: u } = texSpeak(t);
    for (const c of u) unknown.set(c, (unknown.get(c) || 0) + 1);
    const dots = (t.match(/\d\s*(\\cdot\s*|·|\{·\})\s*\d/g) || []).length;
    if (/\\|\b(begin|end|rule|kern|displaystyle|mathop|mathrm)\b|\d+(\.\d+)?em\b|undefined/.test(words) || (words.match(/\d\.\d/g) || []).length < dots) leaks.push(`${t} -> ${words}`);
  }
  assert.ok(tex.size > 0, "no formulas found");
  assert.deepEqual(Object.fromEntries(unknown), {}, "commands not known");
  assert.deepEqual(leaks.slice(0, 5), [], "markup said, or a decimal not");
});
