// The site core's shared modules, in Node: the layout model (layout.js) against its golden placements
// (tests/layout_golden.json), compaction (compact.js) and re-breaking (rebreak.js) on small made-up frames and texts,
// a scheme's number slot in its printed form (scheme.js), and what a screen reader is told of a formula and a figure
// (speech.js), over every formula in site/data.
//   node tests/core.test.mjs   (run first by npm test; about two seconds)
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
let bad = 0, n = 0;
const check = (ok, what, detail = "") => { n++; if (!ok) { bad++; console.log(`FAIL ${what}${detail ? `: ${detail}` : ""}`); } };
const near = (a, b) => Math.abs(a - b) < 0.01;

// layout.js: every golden text placed as it was (each line's x, baseline and width, its runs' x and width)
const golden = JSON.parse(fs.readFileSync(new URL("./layout_golden.json", import.meta.url)));
addMaths(golden.maths);
{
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
  check(!off.length, `layout: the ${golden.cases.length} golden texts placed as they were`, off.slice(0, 5).join(" "));
}
// the hooks the converter uses: words end where their line does (unjustified), a text's height reaches its last line
{
  const off = [];
  for (const c of golden.cases.slice(0, 200)) {
    const lines = place(c.section, c.style), words = wordsOf(c.section, c.style);
    const plain = c.section.paras.every((p) => !p.align && !p.runs.some((r) => r.tab || "tex" in r));
    lines.forEach((l, i) => {
      const last = words[i].at(-1);
      if (plain && last && Math.abs(last.x1 - (l.x + l.width)) > 0.01 && !/ $/.test(String(l.runs.at(-1)?.run.s ?? ""))) off.push(`${c.id}: words end apart from their line`);
    });
    if (lines.length && textBox(c.section, c.style) < lines.at(-1).baseline) off.push(`${c.id}: a height above its last baseline`);
  }
  check(!off.length, "layout: words end with their line, a text's height reaches its last line", off.slice(0, 5).join("; "));
}
// textRise: a first line's formula taller than the line's half-leading and ascent reaches above the text's top by the
// difference (a matrix, 20 pt over its baseline), drawn `dy` lower by that less; plain words and the golden texts' own
// formulas never reach below its top
{
  addMaths({ [mathsKey("M", 11, {})]: { w: 30, h: 20, d: 15 } });
  const st = { ...STYLE }, top = first([{ s: "x" }], st), t = runs => ({ w: 400, paras: [{ runs }] });
  check(near(textRise(t([{ s: "For " }, { tex: "M" }]), st), 20 - top), "textRise: a matrix over its first line", `${textRise(t([{ s: "For " }, { tex: "M" }]), st)} vs ${20 - top}`);
  check(near(textRise(t([{ tex: "M", dy: 3 }]), st), 17 - top), "textRise: a formula drawn lower rises less");
  check(textRise(t([{ s: "Plain words" }]), st) === 0, "textRise: plain words rise nothing");
  check(golden.cases.every(c => textRise(c.section, c.style) >= 0), "textRise: never negative");
  const label = { t: "text", x: 0, y: 2, w: 60, paras: [{ runs: [{ tex: "M" }] }] };   // (a figure's label, a matrix, 2 pt into its group)
  check(near(rise({ t: "group", y: 0, children: [label] }, st), 20 - top - 2), "rise: a group's label's formula over the group's top", `${rise({ t: "group", y: 0, children: [label] }, st)}`);
  check(rise({ t: "table", y: 0, rows: [30], cols: [80], cells: [{ r: 0, c: 0, children: [label] }] }, st) === 0, "rise: a table's cells are its own (its rules printed)");
  check(near(frameCuts({ objects: [{ t: "text", y: 0, w: 100, paras: [{ runs: [{ s: "a" }] }] }, { t: "group", y: 60, children: [label] }] }, st)[0], 60 - (20 - top - 2)), "frameCuts: above a group's rising label");
}

const text = (id, x, y, w, h) => ({ id, t: "text", x, y, w, h, paras: [{ runs: [{ s: id }] }] });
// heights now: a map by id (what grew), the rest their h
const grown = (by) => ({ height: (o) => (o.id in by ? by[o.id] : undefined) });

// a text grown by 10 pushes what is under it (across from it) down by 10, its gap kept, and what is under that; a thing
// beside it stays; the frame keeps the space under its lowest content
{
  const f = { h: 120, objects: [text("a", 0, 0, 200, 20), text("b", 0, 30, 200, 20), text("c", 0, 60, 100, 20), text("side", 300, 30, 50, 20)] };
  const h = compact(f, grown({ a: 30 }));
  check(near(f.objects[1].y, 40) && near(f.objects[2].y, 70) && near(f.objects[3].y, 30) && near(h, 130), "compact: what is under a grown text moves down by its growth, what is beside it stays", JSON.stringify(f));
}
// nothing grew: nothing moves, nothing is written
{
  const f = { h: 100, objects: [text("a", 0, 0.123, 200, 20), text("b", 0, 30.456, 200, 20)] };
  compact(f, {});
  check(f.objects[0].y === 0.123 && f.objects[1].y === 30.456 && f.h === 100, "compact: nothing grown, nothing changed");
}
// a text shorter now: what is under it moves up, the frame with it (as re-setting compacts)
{
  const f = { h: 100, objects: [text("a", 0, 0, 200, 40), text("b", 0, 50, 200, 20)] };
  compact(f, grown({ a: 30 }));
  check(near(f.objects[1].y, 40) && near(f.h, 90), "compact: a text grown shorter pulls up what is under it", JSON.stringify(f));
}
// things side by side are not over each other (lines printed a little into each other still are)
{
  const f = { h: 100, objects: [text("a", 0, 0, 200, 21.5), text("b", 0, 20, 200, 20)] };
  compact(f, grown({ a: 31.5 }));
  check(near(f.objects[1].y, 30), "compact: a box printed up to 2 pt into the next is still over it", JSON.stringify(f.objects[1]));
}
// a slot riding a text's line goes with that line (its own place under the line kept), though nothing across from it moved
{
  const t = text("t", 0, 50, 300, 40), s = { id: "s", t: "slot", k: "marks", x: 400, y: 80, h: 10 };
  const f = { h: 100, objects: [text("a", 0, 0, 300, 20), t, s] };
  compact(f, { ...grown({ a: 25 }), anchors: new Map([[s, { to: t, line: 1, dy: 2 }]]), lineTop: (x, line) => (line === 1 ? 28 : 0) });
  check(near(t.y, 55) && near(s.y, 55 + 28 + 2), "compact: a slot rides its text's line", JSON.stringify([t.y, s.y]));
}
// a thing added, [f, f]: what comes after it keeps the gap it had to f
{
  const added = text("new", 0, 28, 200, 13);
  const f = { h: 100, objects: [text("a", 0, 0, 200, 20), added, text("b", 0, 30, 200, 20), { id: "lab", t: "slot", k: "label", x: -30, y: 30, w: 20, h: 10 }] };
  compact(f, { was: (o) => (o === added ? [20, 20] : undefined) });
  check(near(added.y, 28) && near(f.objects[2].y, 28 + 13 + 10) && near(f.objects[3].y, 30) && near(f.h, 121),
        "compact: a thing added: what comes after keeps its gap to the place, what is not under it stays", JSON.stringify(f));
}
// a table: a cell's text grown past its row grows the row (by what it needs, the row's own space under its cells kept);
// one grown inside the room it had does not; what is under the table moves down with it
{
  const tall = text("tall", 2, 2, 90, 30), short = text("short", 2, 2, 90, 10);
  const tb = { id: "tb", t: "table", x: 0, y: 0, cols: [100, 100], rows: [36, 20],
               cells: [{ r: 0, c: 0, children: [tall] }, { r: 0, c: 1, children: [short] }, { r: 1, c: 0, children: [] }] };
  const f = { h: 80, objects: [tb, text("under", 0, 60, 200, 10)] };
  compact(f, grown({ short: 25 }));
  check(near(tb.rows[0], 36) && near(f.objects[1].y, 60), "compact: a cell grown within its row's room: the row stays", JSON.stringify(tb.rows));
  compact(f, grown({ tall: 40, short: 10 }));
  check(near(tb.rows[0], 46) && near(f.objects[1].y, 70) && near(f.h, 90), "compact: a cell grown past its row: the row grows, what is under the table moves", JSON.stringify([tb.rows, f.objects[1].y, f.h]));
}
// a spanning cell's growth goes to its last row
{
  const tb = { t: "table", x: 0, y: 0, cols: [100], rows: [20, 20], cells: [{ r: 0, c: 0, rs: 2, children: [text("span", 2, 2, 90, 36)] }] };
  compact({ h: 40, objects: [tb] }, grown({ span: 46 }));
  check(near(tb.rows[0], 20) && near(tb.rows[1], 30), "compact: a spanning cell grows its last row", JSON.stringify(tb.rows));
}
// a short rule standing on the foot rule (a cell's joint, its column drawn only there, nothing over it) goes with the
// foot as it moves; one standing clear of it stays (revised Higher Chemistry 2012 MS Q3 (b)'s label columns)
{
  const foot = { t: "shape", x: 0, y: 60, w: 400, h: 0 }, joint = { t: "shape", x: 50, y: 59.52, w: 0, h: 0.48 }, apart = { t: "shape", x: 50, y: 40, w: 0, h: 0.48 };
  const f = { h: 61, objects: [text("a", 100, 0, 200, 20), foot, joint, apart] };
  compact(f, grown({ a: 30 }));
  check(near(foot.y, 70) && near(joint.y, 69.52) && near(apart.y, 40), "compact: a joint standing on the moved foot rule goes with it", JSON.stringify([foot.y, joint.y, apart.y]));
}

// an option group grows with its texts; a figure is rigid (its labels are not compacted)
{
  const opt = { t: "group", role: "option", x: 0, y: 0, w: 200, h: 30, children: [text("o1", 10, 0, 180, 12), text("o2", 10, 14, 180, 12)] };
  const fig = { t: "group", role: "figure", x: 0, y: 40, w: 200, h: 50, children: [text("lab", 10, 10, 30, 10)] };
  const f = { h: 100, objects: [opt, fig] };
  compact(f, grown({ o1: 24, lab: 30 }));
  check(near(opt.children[1].y, 26) && near(opt.h, 42) && near(fig.y, 52) && near(fig.children[0].y, 10), "compact: an option group grows with its text, a figure is rigid", JSON.stringify([opt.h, fig.y]));
}
// a drawn table (rules as shapes): a column's rule runs on to the foot rule as the rows under a grown text move down
{
  const rule = { t: "shape", x: 100, y: 0, w: 0, h: 60 }, foot = { t: "shape", x: 0, y: 60, w: 200, h: 0 };
  const f = { h: 70, objects: [rule, text("a", 2, 2, 90, 20), { t: "shape", x: 0, y: 30, w: 200, h: 0 }, text("b", 2, 32, 90, 20), foot, text("after", 0, 65, 200, 5)] };
  compact(f, grown({ a: 30 }));
  check(near(foot.y, 70) && near(rule.h, 70) && near(f.objects[5].y, 75), "compact: a column's rule runs on to the moved foot", JSON.stringify([rule, foot.y, f.objects[5].y]));
}
// an answer space goes with what is above it, its note too
{
  const f = { h: 120, objects: [text("a", 0, 0, 200, 20), text("note", 0, 30, 100, 10)], spaces: [{ y: 30, h: 80, note: 30 }] };
  compact(f, grown({ a: 30 }));
  check(near(f.spaces[0].y, 40) && near(f.spaces[0].note, 40) && near(f.objects[1].y, 40) && near(f.h, 130), "compact: an answer space and its note move down", JSON.stringify(f.spaces));
}

// scheme.js: a number slot in its printed form, the first frame's only: "Question #", a paper.question code padded
// with zeros ("1.##"), a number longer than its code whole
{
  const fill = (form, num) => filled({ objects: [{ t: "slot", k: "num", form }, { t: "slot", k: "num", form }] }, null, null, { num }).objects.map(o => o._fill?.s ?? null);
  const got = [fill("Question #", "14."), fill("1.##", "6."), fill("2.##", "11."), fill("1.##", "123."), fill(undefined, "4.")];
  check(JSON.stringify(got) === JSON.stringify([["Question 14", null], ["1.06", null], ["2.11", null], ["1.123", null], ["4.", null]]) && numberIn("1.##", 5) === "1.05",
        "scheme: a number in its slot's form, a code's padded with zeros, in the first slot only", JSON.stringify(got));
  const look = o => filled({ objects: [{ t: "slot", k: "num", ...o }] }, null, null, { num: "2." }).objects[0]._fill;
  check(JSON.stringify(look({})) === '{"s":"2.","b":1}' && JSON.stringify(look({ form: "Question #:", font: "serif", size: 12, b: 0 })) === '{"s":"Question 2:","b":0,"font":"serif","size":12}',
        "scheme: a number bold at its text's size, or in its printed weight, face and size", JSON.stringify([look({}), look({ font: "serif", size: 12, b: 0 })]));
}

// rebreak.js: a paragraph as atoms and back, as it was
{
  const para = { runs: [{ s: "metal " }, { lb: 1 }, { s: "plates", b: 1 }, { s: " are " }, { lb: 1 }, { s: "charged" }] };
  const { atoms, soft } = txAtoms(para), back = txRuns(atoms, soft);
  check(JSON.stringify(back) === JSON.stringify(para.runs), "rebreak: atoms and back, as stored", JSON.stringify(back));
}
// re-broken at a width: every line fits (but a word too long for one), a forced break stays
{
  const o = { t: "text", w: 120, paras: [{ runs: [{ s: "The particle is accelerated between the plates by the electric field" }, { br: 1 }, { s: "Next" }] }] };
  txReflow(o, STYLE);
  const lines = place(o, STYLE), runs = o.paras[0].runs;
  check(lines.length >= 4 && lines.every((l) => l.width <= o.w + TX_OVER + 0.01) && runs.some((r) => r.br) && runs.at(-1).s === "Next",
        "rebreak: re-broken at its width, every line fits, the forced break kept", JSON.stringify(lines.map((l) => l.width)));
  o.w = 1000;
  txReflow(o, STYLE);
  check(place(o, STYLE).length === 2, "rebreak: made wide, one line to the forced break", JSON.stringify(o.paras[0].runs));
}

// speech.js: a formula said from its structure: a middle dot between digits a decimal point, markup
// unsaid, a root, a column, an integral's limits
{
  const said = [["6\\cdot02\\times10^{23}", "6.02 times 10 to the power 23"], ["\\dfrac{2\\cdot48}{0\\cdot775}", "2.48 over 0.775"],
    ["\\sqrt[3]{x}", "the cube root of x"], ["\\surd(41{·}5\\div5)", "root ( 41.5 divided by 5 )"], ["12\\cdot\\dot{3}", "12.3 recurring"],
    ["\\overrightarrow{\\mathrm{TB}}=\\left(\\begin{gathered}15\\\\[-0.14em]15\\\\[-0.13em]6\\end{gathered}\\kern0.15em\\right)", "vector TB equals ( 15; 15; 6 )"],
    ["\\mathop{\\displaystyle\\int}\\limits_{0}^{3}x^{2}dx", "the integral of from 0 to 3 x squared d x"], ["10^{2}\\cdot3", "10 squared times 3"],
    ["\\dfrac{9}{2}\\left(\\rule[-0.56em]{0em}{1.62em}\\text{unit}\\mathrm{s}^{2}\\right)", "9 over 2 ( unit s squared )"],
    ["-\\operatorname{cos\\kern0.13em ec}^{2}3x", "minus cosec squared 3 x"]].filter(([t, w]) => texSpeech(t) !== w);   // (a name's printed gap unsaid)
  check(!said.length, "speech: formulas said from their structure", said.map(([t]) => `${t} -> ${texSpeech(t)}`).join("; "));
}
// a figure named with the words printed in it, its formulas said
{
  const fig = { t: "group", role: "figure", children: [{ t: "img" }, { t: "text", paras: [{ runs: [{ s: "Source " }, { s: "D", b: 1 }] }] },
    { t: "group", children: [{ t: "text", paras: [{ runs: [{ tex: "v=\\dfrac{d}{t}" }] }] }] }] };
  check(figureWords(fig) === "Source D v equals d over t", "speech: a figure's words, its formulas said", figureWords(fig));
}
// every formula in the bank (site/data): no command it does not know, no markup said, every dot between digits a decimal
{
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
  check(tex.size > 0 && !unknown.size && !leaks.length, `speech: the bank's ${tex.size} formulas, every command known, no markup said, decimals as decimals`,
        `${[...unknown].map(([c, k]) => `\\${c} ${k}`).join(", ")} ${leaks.slice(0, 3).join("; ")}`);
}

// the published app (site/build, where built): no internal notes: no data note ("_"), no stylesheet
// comment, no name of the papers' equation editor or fonts, no maintainer, no audit id
{
  const BUILD = new URL("../site/build/", import.meta.url), found = [];
  if (fs.existsSync(new URL("app.js", BUILD))) for (const f of ["app.js", ...fs.readdirSync(BUILD).filter(f => /^edit\..*\.js$/.test(f)), "app.css"]) {
    const t = fs.readFileSync(new URL(f, BUILD), "utf8");
    for (const re of [/"_":"/, /MathType|Cambria/, /the maintainer/, /\baudit\s+[A-Z]{2,4}-\d/, ...(f.endsWith(".css") ? [/\/\*/] : [])])
      if (re.test(t)) found.push(`${f}: ${re}`);
  }
  // (the licences are other people's words, maintainers among them: only an audit id is ours)
  if (fs.existsSync(new URL("licences/", BUILD))) for (const f of fs.readdirSync(new URL("licences/", BUILD)))
    if (/\baudit\s+[A-Z]{2,4}-\d/.test(fs.readFileSync(new URL(`licences/${f}`, BUILD), "utf8"))) found.push(`licences/${f}: an audit id`);
  check(!found.length, "the published app holds no internal notes", found.join("; "));
}

console.log(bad ? `${bad} of ${n} failed` : `core: all ${n} passed`);
process.exit(bad ? 1 : 0);
