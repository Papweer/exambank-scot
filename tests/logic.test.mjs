// What the site works out rather than draws, run in its page: times, powers and subscripts typed, a question's search
// words, the fonts as the layout measures them (✓ and ✗ in each design, sqa-scheme's faces), a label's italic, a
// tick box's name and a course's own name for its written section.
import { web, until, assert } from "./old-site.mjs";

web("times round to the minute before hours are taken; a given's powers and subscripts read as typed and back as they were; an underscore a name's where a course has no formulas; your question's search words as printed", { at: "higher-physics/browse" }, async page => {
  assert.deepEqual(await page.evaluate(() => [minutes(7170), minutes(7199.9), minutes(3599.6), minutes(5400)]), ["2 h", "2 h", "1 h", "1 h 30 min"]);
  const scripts = await page.evaluate(() => {
    const was = C.profile.formulas;
    C.profile.formulas = true;
    const out = ["R_A is 39 kN", "u_{n+1} = 3u_n + 4", "log_3(x + 4)", "f^{-1}(x)", "m s^-2", "X^{H}X^{h}", "10^{16} m", "a $x^2$ b"]
      .map(t => { const runs = textRuns(t); return [JSON.stringify(runs) === JSON.stringify(textRuns(runsText(runs))), runs.map(r => r.s ?? r.tex).join("|")]; });
    C.profile.formulas = false;
    const name = textRuns("mysqli_query($q)").length;
    C.profile.formulas = was;
    return { back: out.filter(([same]) => !same).map((_, i) => i), sub: out[1][1], power: out[3][1], both: out[5][1], name };
  });
  assert.deepEqual(scripts, { back: [], sub: "u|n+1| = 3u|n| + 4", power: "f|−1|(x)", both: "X|H|X|h", name: 1 });
  assert.equal(await page.evaluate(() => bkWords({ pieces: { stem: { objects: [{ t: "text", paras: [{ runs: [{ s: "I", i: 1 }, { s: "n your CO" }, { s: "2", sub: 1 }, { lb: 1 }, { s: "3 × 10" }, { s: "8", sup: 1 }, { s: " m per cm" }, { s: "3", sup: 1 }, { tab: 1 }, { s: "90°︀" }] }] }] } } })),
               "In your CO2 3 × 10^8 m per cm3 90°");
});

web("✓ and ✗ draw in each design the papers print (plain, U+FE00, U+FE01) at the widths the layout measures, each design its own", { at: "higher-physics/browse" }, async page => {
  const marks = await page.evaluate(async () => {
    await document.fonts.load('100px "sqa-font"', "✓✗");
    const x = document.createElement("canvas").getContext("2d");
    x.font = '100px "sqa-font"';
    return ["✓", "✓︀", "✓︁", "✗", "✗︀", "✗︁"].map(s => ({ s, drawn: x.measureText(s).width, laid: CORE.layout.width([{ s }], { size: 100 }) }));
  });
  assert.deepEqual(marks.filter(m => Math.abs(m.drawn - m.laid) > 1), [], "drawn otherwise than laid out");
  assert.equal(new Set(marks.map(m => m.drawn.toFixed(1))).size, 6, `six designs: ${marks.map(m => m.drawn.toFixed(1))}`);
});

web("sqa-scheme's four faces load, for the pages and the PDFs, and measure as the layout's metrics say", { at: "n5-computing-science/question/modern_2026_p1_q1" }, async page => {
  const gaps = await page.evaluate(async () => {
    const c = document.createElement("canvas").getContext("2d"), s = "Marking instructions: WAVE", gaps = [];
    c.textRendering = "geometricPrecision";                 // (as the site sets its text: Chromium's canvas otherwise rounds each advance)
    for (const [b, i] of [[0, 0], [1, 0], [0, 1], [1, 1]]) {
      c.font = `${i ? "italic" : "normal"} ${b ? "bold" : "normal"} 1000px "sqa-scheme"`;
      await document.fonts.load(c.font);
      gaps.push(Math.abs(c.measureText(s).width - CORE.layout.width([{ s, font: "scheme", b, i }], { size: 1000 })));
    }
    return gaps;
  });
  assert.ok(gaps.every(d => d < 1), JSON.stringify(gaps));
  assert.equal(await page.evaluate(() => Object.keys(SITE.faces).filter(k => k.startsWith("sqa-scheme|")).length), 4);
});

web("a label is italic where its slot says so, in a question and in a scheme, and only there", { at: "higher-physics/browse" }, async page => {
  const runs = await page.evaluate(() => {
    const frame = i => ({ objects: [{ t: "slot", k: "label", part: "a", x: 0, y: 0, ...(i && { i: 1 }) }] });
    return [1, 0].flatMap(i => [fillSlots({ style: {}, source: {} }, frame(i), "1").objects[0]._fill, CORE.scheme.filled(frame(i), "", null, {}).objects[0]._fill]);
  });
  assert.deepEqual(runs.map(r => [r.s, r.i ?? 0]), [["(a)", 1], ["(a)", 1], ["(a)", 0], ["(a)", 0]]);
});

web("a tick box is named by the words on its row, a picture's by its place; a course may name its written section as its papers do", { at: "higher-photography/browse" }, async page => {
  const got = await page.evaluate(async () => {
    const list = "modern_2023_p1_q2", grid = "modern_2023_p1_q5"; await need([list, grid]);
    const was = C.profile.exam.written; C.profile.exam.written = { ...was, name: "Analysis" };
    const names = [nameOfSection("written"), shortOfSection("written"), namedSections()];
    C.profile.exam.written = was;
    const blank = { pieces: { stem: { objects: [], ticks: [{ key: "A", at: [0, 0, 9, 9], box: [0, 0, 9, 9] }, { key: "B", at: [0, 20, 9, 9], box: [0, 20, 9, 9] }] } } };
    return { words: tickAnswer(C.q[list], "A"), picture: tickAnswer(C.q[grid], "C"), blank: tickAnswer(blank, "B"), names };
  });
  assert.deepEqual(got, { words: "Auto-bracketing", picture: "Box 3 of 4", blank: "Box 2 of 2", names: ["Analysis", "Analysis", true] });
});
