// The calculator in Practice's window (practice.js): its face, drawn in units of its width (calculator.css: --u), so that
// it is one shape at every size; what is typed on it, changed anywhere by its cursor; and its screen. calcmaths.js works the
// calculation out and has how a row of it is written. SETTINGS, CATALOG and the keys beside it open menus in the screen.

const CALC_W = 648, CALC_H = 1196;                         // units
// Phosphor's bold icons (@phosphor-icons/core), on 256 units
const CALC_ICONS = {
  history: "M140,80v41.21l34.17,20.5a12,12,0,1,1-12.34,20.58l-40-24A12,12,0,0,1,116,128V80a12,12,0,0,1,24,0ZM128,28A99.38,99.38,0,0,0,57.24,57.34c-4.69,4.74-9,9.37-13.24,14V64a12,12,0,0,0-24,0v40a12,12,0,0,0,12,12H72a12,12,0,0,0,0-24H57.77C63,86,68.37,80.22,74.26,74.26a76,76,0,1,1,1.58,109,12,12,0,0,0-16.48,17.46A100,100,0,1,0,128,28Z",
  home: "M222.14,105.85l-80-80a20,20,0,0,0-28.28,0l-80,80A19.86,19.86,0,0,0,28,120v96a12,12,0,0,0,12,12h64a12,12,0,0,0,12-12V164h24v52a12,12,0,0,0,12,12h64a12,12,0,0,0,12-12V120A19.86,19.86,0,0,0,222.14,105.85ZM204,204H164V152a12,12,0,0,0-12-12H104a12,12,0,0,0-12,12v52H52V121.65l76-76,76,76Z",
  settings: "M40,92H70.06a36,36,0,0,0,67.88,0H216a12,12,0,0,0,0-24H137.94a36,36,0,0,0-67.88,0H40a12,12,0,0,0,0,24Zm64-24A12,12,0,1,1,92,80,12,12,0,0,1,104,68Zm112,96H201.94a36,36,0,0,0-67.88,0H40a12,12,0,0,0,0,24h94.06a36,36,0,0,0,67.88,0H216a12,12,0,0,0,0-24Zm-48,24a12,12,0,1,1,12-12A12,12,0,0,1,168,188Z",
  back: "M236,144a68.07,68.07,0,0,1-68,68H80a12,12,0,0,1,0-24h88a44,44,0,0,0,0-88H61l27.52,27.51a12,12,0,0,1-17,17l-48-48a12,12,0,0,1,0-17l48-48a12,12,0,1,1,17,17L61,76H168A68.08,68.08,0,0,1,236,144Z",
  shift: "M232.48,111.51l-96-96a12,12,0,0,0-17,0l-96,96A12,12,0,0,0,32,132H68v76a20,20,0,0,0,20,20h80a20,20,0,0,0,20-20V132h36a12,12,0,0,0,8.48-20.49ZM176,108a12,12,0,0,0-12,12v84H92V120a12,12,0,0,0-12-12H61l67-67,67,67Z",
  catalog: "M232,44H160a43.86,43.86,0,0,0-32,13.85A43.86,43.86,0,0,0,96,44H24A12,12,0,0,0,12,56V200a12,12,0,0,0,12,12H96a20,20,0,0,1,20,20,12,12,0,0,0,24,0,20,20,0,0,1,20-20h72a12,12,0,0,0,12-12V56A12,12,0,0,0,232,44ZM96,188H36V68H96a20,20,0,0,1,20,20V192.81A43.79,43.79,0,0,0,96,188Zm124,0H160a43.71,43.71,0,0,0-20,4.83V88a20,20,0,0,1,20-20h60Z",
  tools: "M128,96a32,32,0,1,0,32,32A32,32,0,0,0,128,96Zm0,40a8,8,0,1,1,8-8A8,8,0,0,1,128,136Zm80-40a32,32,0,1,0,32,32A32,32,0,0,0,208,96Zm0,40a8,8,0,1,1,8-8A8,8,0,0,1,208,136ZM48,96a32,32,0,1,0,32,32A32,32,0,0,0,48,96Zm0,40a8,8,0,1,1,8-8A8,8,0,0,1,48,136Z",
  del: "M216,36H68.53a20.09,20.09,0,0,0-17.15,9.71L5.71,121.83a12,12,0,0,0,0,12.34l45.67,76.12A20.09,20.09,0,0,0,68.53,220H216a20,20,0,0,0,20-20V56A20,20,0,0,0,216,36Zm-4,160H70.8L30,128,70.8,60H212ZM103.51,143.51,119,128l-15.52-15.51a12,12,0,0,1,17-17L136,111l15.51-15.52a12,12,0,0,1,17,17L153,128l15.52,15.51a12,12,0,0,1-17,17L136,145l-15.51,15.52a12,12,0,0,1-17-17Z",
  warning: "M240.26,186.1,152.81,34.23h0a28.74,28.74,0,0,0-49.62,0L15.74,186.1a27.45,27.45,0,0,0,0,27.71A28.31,28.31,0,0,0,40.55,228h174.9a28.31,28.31,0,0,0,24.79-14.19A27.45,27.45,0,0,0,240.26,186.1Zm-20.8,15.7a4.46,4.46,0,0,1-4,2.2H40.55a4.46,4.46,0,0,1-4-2.2,3.56,3.56,0,0,1,0-3.73L124,46.2a4.77,4.77,0,0,1,8,0l87.44,151.87A3.56,3.56,0,0,1,219.46,201.8ZM116,136V104a12,12,0,0,1,24,0v32a12,12,0,0,1-24,0Zm28,40a16,16,0,1,1-16-16A16,16,0,0,1,144,176Z",
  format: "M228,128a12,12,0,0,1-12,12H40a12,12,0,0,1,0-24H216A12,12,0,0,1,228,128ZM40,76H216a12,12,0,0,0,0-24H40a12,12,0,0,0,0,24ZM216,180H40a12,12,0,0,0,0,24H216a12,12,0,0,0,0-24Z"
};
const calcIcon = name => `<svg viewBox="0 0 256 256" fill="currentColor" aria-hidden="true"><path d="${CALC_ICONS[name]}"/></svg>`;
const calcArrow = d => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
// maths on a key: □ a place to fill in, a fraction, a root (Tabler's square root, its line drawn on over what is under it)
const CALC_BOX = '<i class="calc-box"></i>';
const calcFrac = (a, b) => `<span class="calc-frac">${a}<i></i>${b}</span>`;
const calcRoot = x => `<span class="calc-root"><svg viewBox="3 3.3 10 17.4" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linejoin="round" aria-hidden="true"><path d="M3 12h2l4 8l4 -16"/></svg><span>${x}</span></span>`;
// A key: what it draws, its name and what it does; fs its text's size, dy how far its text sits below the middle (units: a key
// with nothing over its symbol has the shape drawn exactly in the middle); gold what SHIFT gives, [what it draws, its name,
// what it does], zoom and small the two's sizes once they have changed places; cap the words under an icon
const calcKey = (label, name, does, { fs = 28, dy = 0, gold = null, zoom, small, cap = "", cls = "" } = {}) =>
  `<button type="button" class="${cls}" data-key="${esc(does)}" aria-label="${esc(name)}"${gold ? ` data-alt="${esc(gold[2])}" data-name="${esc(name)}" data-gold="${esc(gold[1])}"` : ""}${CALC.off ? " disabled" : ""} style="--fs:${fs};--dy:${dy}${zoom ? `;--zoom:${zoom}` : ""}${small ? `;--small:${small}` : ""}">${
    gold ? `<small>${gold[0]}</small>` : ""}<span>${label}</span>${cap ? `<b>${cap}</b>` : ""}</button>`;
function calcHtml() {
  const B = CALC_BOX, it = x => `<em>${x}</em>`, cap = (label, name, cls = "") => calcKey(label, name, name.toLowerCase(), { cap: name.toUpperCase(), dy: -11, cls });
  const fn = (label, name, does, gold, o = {}) => calcKey(label, name, does, { gold, fs: 32, dy: 13.5, ...o }), n = (label, gold, name = label, does = label, o = {}) => calcKey(label, name, does, { fs: 46, dy: 3, gold, ...o });
  const letter = x => [/[A-F]/.test(x) ? x : it(x), x, x], trig = f => fn(f, f, `${f}(`, [`${f}<sup>−1</sup>`, `inverse ${f}`, `${f}⁻¹(`], { fs: 28, zoom: 1.2 });
  return `<div class="calc${calcShifted() ? " shifted" : ""}" role="group" aria-label="Calculator" tabindex="-1">
    <button type="button" class="calc-grip" data-act="pr-calcgrip"></button>
    <button type="button" class="calc-close" data-act="pr-calcclose" aria-label="Close" title="Close">${icon("x")}</button>
    <div class="calc-screen${calcInLine() ? " line" : ""}${CALC.set.font === "Small Font" ? " small" : ""}">${calcScreen()}</div><span class="sr" aria-live="polite"></span>
    <div class="calc-nav">${cap(calcIcon("history"), "History")}${cap(calcIcon("home"), "Home")}
      <div class="calc-pad">${calcKey(calcArrow(ICONS.up), "Up", "up")}${calcKey(calcArrow(ICONS.left), "Left", "left")}${calcKey("OK", "OK", "ok")}${calcKey(calcArrow(ICONS.right), "Right", "right")}${calcKey(calcArrow(ICONS.down), "Down", "down")}</div>
      <div class="calc-pages">${calcKey(calcArrow('<path d="M7 11l5 -5l5 5"/><path d="M7 17l5 -5l5 5"/>'), "Page up", "pageup")}${calcKey(calcArrow('<path d="M7 7l5 5l5 -5"/><path d="M7 13l5 5l5 -5"/>'), "Page down", "pagedown")}</div>
      ${cap(calcIcon("settings"), "Settings")}${cap(calcIcon("back"), "Back")}</div>
    <div class="calc-menu">${cap(calcIcon("shift"), "Shift", "calc-shift")}${cap("<em>x&thinsp;=</em>", "Variable")}${cap("<em>f(x)</em>", "Function")}${cap(calcIcon("catalog"), "Catalog")}${cap(calcIcon("tools"), "Tools")}</div>
    <div class="calc-fn">${calcKey(it("x"), "x", "x", { fs: 38, dy: -4 })}${calcKey(calcFrac(B, B), "Fraction", "frac", { fs: 32, dy: 15, gold: [B + calcFrac(B, B), "Mixed number", "mixed"], cls: "calc-fraction" })}${
      fn(calcRoot(B), "Square root", "root", [`<sup class="calc-index">${B}</sup>${calcRoot(B)}`, "Root", "nroot"])}${fn(`${B}<sup>${B}</sup>`, "Power", "pow", [`${B}<sup>−1</sup>`, "Reciprocal", "⁻¹"])}${
      fn(`${B}<sup>2</sup>`, "Squared", "²", ["log", "log", "log("])}${fn(`log<sub>${B}</sub>${B}`, "Logarithm", "log", ["ln", "ln", "ln("], { fs: 25, small: .56 })}
      ${calcKey("Ans", "Answer", "Ans", { dy: -.7 })}${["sin", "cos", "tan"].map(trig).join("")}${fn("(", "Open bracket", "(", ["=", "Equals", "="])}${fn(")", "Close bracket", ")", [",", "Comma", ","])}</div>
    <div class="calc-num">${n("7", [it("π"), "π", "π"])}${n("8", letter("e"))}${n("9", letter("i"))}${n(calcIcon("del"), ["INS", "Insert", "ins"], "Delete", "del", { dy: 10, zoom: 1.5 })}${calcKey("AC", "All clear", "ac", { fs: 36, dy: -.9 })}
      ${["4A", "5B", "6C"].map(k => n(k[0], letter(k[1]))).join("")}${n("×", null, "Multiply", "×", { dy: -3.3 })}${n("÷", null, "Divide", "÷", { dy: -3.2 })}
      ${["1D", "2E", "3F"].map(k => n(k[0], letter(k[1]))).join("")}${n("+", ["° ′ ″", "Degrees, minutes, seconds", "°"], "Add", "+", { zoom: 1.5 })}${n("−", ["(−)", "Negative", "-"], "Subtract", "−")}
      ${n("0", letter("x"))}${n(".", letter("y"), "Decimal point")}${n(`×10<sup>${B}</sup>`, letter("z"), "Times ten to the power", "e10", { fs: 32, small: .56 })}${n("FORMAT", [calcIcon("format"), "Format menu", "formats"], "Format", "format", { fs: 21, small: .68 })}${n("EXE", ["≈", "Execute as a decimal", "approx"], "Execute", "exe", { fs: 34, small: .56 })}</div>
    <svg class="calc-mark" viewBox="0 0 64 64" fill="none" stroke="currentColor" stroke-width="8.2" stroke-linecap="round" aria-hidden="true"><path d="M55.6 47.9A48.6 48.6 0 0 1 16.1 8.4"/></svg>
    ${["bl", "br", "tl", "tr"].map(c => `<i class="calc-corner" data-corner="${c}"></i>`).join("")}</div>`;
}

// ---------- what is on it ----------
// row: what is typed (calcmaths.js), the cursor in `in`, one of its rows, before that row's ith; answer: its value once worked
// out, written `as` one of its ways (CM.ways); error: what is wrong with it. past: the calculations worked out, [{row, answer, as}],
// `seen` the one shown (past's length: none, a new one), draft the row left to look back at them. ins: the next thing typed takes in what is after the cursor
// set: its settings; menu: the lists open over the calculation, each from a row of the one before (calcMenuKey); vars, fns: what
// its letters and f(x) and g(x) stand for; fill: the one being typed, {name, was: the calculation left for it}; undo: what was there before the last change
// off: why it can't be used here, shown instead (calcOff)
const calcNew = () => { const row = []; return { row, in: row, i: 0, answer: null, as: "standard", error: "", ins: false, across: 0 }; };
// A setting: its name, what it can be and what it is at first, all a Casio's; only those changed are stored
const CALC_SETTINGS = {
  io: ["Input/Output", ["MathI/MathO", "MathI/DecimalO", "LineI/LineO", "LineI/DecimalO"], "MathI/MathO"],
  angle: ["Angle Unit", ["Degree", "Radian", "Gradian"], "Degree"],
  number: ["Number Format", [...Array.from({ length: 10 }, (_, n) => `Fix ${n}`), ...Array.from({ length: 10 }, (_, n) => `Sci ${n + 1}`), "Norm 1", "Norm 2"], "Norm 2"],
  fraction: ["Fraction Result", ["Mixed Number", "Improper Fraction"], "Improper Fraction"],
  mark: ["Decimal Mark", ["Dot", "Comma"], "Dot"],
  apart: ["Digit Separator", ["On", "Off"], "On"],
  ten: [`×10<sup>${CALC_BOX}</sup> Key`, ["Power", "Sci Notation"], "Sci Notation"],
  key: ["FORMAT Key", ["Standard ↔ Decimal", "Format Menu"], "Standard ↔ Decimal"],
  font: ["MultiLine Font", ["Normal Font", "Small Font"], "Normal Font"],
  numbers: ["Show Option Num", ["On", "Off"], "On"],
};
const calcSettings = () => { const kept = store.get("calc-settings", {}); return Object.fromEntries(Object.entries(CALC_SETTINGS).map(([k, [, of, first]]) => [k, of.includes(kept[k]) ? kept[k] : first])); };
const CALC_NONE = { x: 0, e: { p: 0, t: [] } };
const calcMemory = () => { const { ans, vars = {} } = store.get("calc-memory", {}); return { ans: CM.kept(ans ?? CALC_NONE), vars: Object.fromEntries(Object.entries(vars).map(([k, v]) => [k, CM.kept(v)])) }; };
const calcKeep = () => store.set("calc-memory", { ans: CM.keep(CALC.ans), vars: Object.fromEntries(Object.entries(CALC.vars).map(([k, v]) => [k, CM.keep(v)])) });
const CALC = { ...calcNew(), set: calcSettings(), menu: [], shift: false, held: false, past: [], seen: 0, draft: null, fns: {}, fill: null, undo: null, off: "", ...calcMemory() };
const CALC_SLOTS = { frac: 2, mixed: 3, root: 1, nroot: 2, pow: 1, log: 2, e10: 1, abs: 1, rec: 1, diff: 2, int: 3, sum: 3 };
const CALC_OF_X = new Set(["diff", "int", "sum"]);
const CALC_IN_LINE = { frac: "⌟", mixed: "⌟", root: "√(", nroot: "ˣ√(", pow: "^(", e10: "⏨", log: "", abs: "Abs(", diff: "d/dx(", int: "∫(", sum: "Σ(" };   // what a key types in one line: log□ nothing, as on a Casio
const calcInLine = () => CALC.set.io.startsWith("LineI"), calcDecimals = () => CALC.set.io.endsWith("DecimalO");
const CALC_GOES_ON = new Set(["+", "−", "×", "÷", "²", "⁻¹", "°", "pow", "e10", "frac", "%", "!", "nPr", "nCr", "deg", "rad", "gra", ...CM.UNITS.flatMap(([, of]) => of)]);   // (typed after an answer: on from Ans)
function calcCopy(row, each) {                             // each: called with every row and its copy
  const to = row.map(k => typeof k === "string" ? k : { t: k.t, s: k.s.map(r => calcCopy(r, each)) });
  each?.(row, to);
  return to;
}
function calcAbove(r, row = CALC.row) {                    // what holds a row: {row, i, k, n: its place in k}; null: the whole calculation
  for (const [i, k] of row.entries()) if (k.s) for (const [n, s] of k.s.entries()) { const up = s === r ? { row, i, k, n } : calcAbove(r, s); if (up) return up; }
  return null;
}
const calcTo = (row, i) => Object.assign(CALC, { in: row, i });
const calcEmpty = k => k.s.every(s => !s.length);

const calcClear = () => Object.assign(CALC, calcNew(), { past: [], seen: 0, draft: null, fill: null, undo: null });
// Something typed instead, for a letter or a function to stand for; and back to the calculation as it was
function calcFill(name) {
  const { row, in: at, i, answer, as, seen, draft } = CALC;
  Object.assign(CALC, calcNew(), { menu: [], undo: null, fill: { name, was: { row, in: at, i, answer, as, seen, draft } } });
}
const calcFilled = () => Object.assign(CALC, calcNew(), CALC.fill.was, { fill: null, undo: null });

function calcType(k) {
  if (k === "e10" && CALC.set.ten === "Power") return ["×", "1", "0", "pow"].forEach(calcType);
  const line = calcInLine();
  if (line && k === "log") return;
  if (CALC.answer) { const goes = CALC_GOES_ON.has(k) || line && k === "nroot"; Object.assign(CALC, calcNew(), { seen: CALC.past.length, draft: null }); if (goes) { CALC.in.push("Ans"); CALC.i = 1; } }
  const { in: row, i, ins } = CALC, slots = CALC_SLOTS[k];
  if (line) { row.splice(i, ins ? 1 : 0, CALC_IN_LINE[k] ?? k); CALC.i++; return; }   // (ins: typed over what is there)
  CALC.ins = false;
  if (!slots) { row.splice(i, 0, k); CALC.i++; return; }
  const node = { t: k, s: Array.from({ length: slots }, () => []) };
  if (ins && k !== "pow" && k !== "e10") {                 // (its last place, or a fraction's first)
    const taken = row.splice(i, CM.termEnd(row, i) - i, node), at = k === "frac" || CALC_OF_X.has(k) ? 0 : slots - 1;
    node.s[at] = taken;
    return calcTo(node.s[k === "frac" ? 1 : 0], 0);
  }
  if (k === "frac") {
    const from = CM.open(row, i);
    node.s[0] = row.splice(from, i - from, node);
    if (from === i) return calcTo(node.s[0], 0);
    return calcTo(node.s[1], 0);
  }
  row.splice(i, 0, node);
  if ((k === "pow" || k === "e10") && calcBare(row, i)) return;   // (nothing for it to act on: typed first)
  calcTo(node.s[0], 0);
}
const calcBare = (row, i) => { const k = row[i - 1]; return k == null || ["+", "−", "×", "÷", "-", ",", "=", "nPr", "nCr"].includes(k) || typeof k === "string" && k.endsWith("("); };
function calcDelete() {
  let { in: row, i } = CALC;
  if (!i) {                                                // (at the start of a place: what it is in comes off what is typed)
    const up = calcAbove(row);
    if (!up) return;
    const { k } = up;
    if (CALC_OF_X.has(k.t)) {                              // (what is of x is left; its limits aren't part of it)
      if (up.n) return calcLeft();
      up.row.splice(up.i, 1, ...k.s[0]);
      return calcTo(up.row, up.i);
    }
    const before = up.k.s.slice(0, up.n).reduce((n, s) => n + s.length, 0);
    up.row.splice(up.i, 1, ...up.k.s.flat());
    return calcTo(up.row, up.i + before);
  }
  const k = row[i - 1];
  if (typeof k === "string" || calcEmpty(k)) { row.splice(i - 1, 1); CALC.i--; return; }
  calcTo(k.s.at(-1), k.s.at(-1).length);
  if (CALC.i) calcDelete();
}
// The arrows. Under a fraction's line, left goes out before it, as a Casio's does
function calcLeft() {
  const { in: row, i } = CALC, k = row[i - 1];
  if (i) return k.s ? calcTo(k.s.at(-1), k.s.at(-1).length) : CALC.i--;
  const up = calcAbove(row);
  if (!up) return;
  const n = up.k.t === "frac" ? -1 : up.k.t === "mixed" && up.n ? 0 : up.n - 1;
  if (n < 0) calcTo(up.row, up.i); else calcTo(up.k.s[n], up.k.s[n].length);
}
function calcRight() {
  const { in: row, i } = CALC, k = row[i];
  if (i < row.length) return k.s ? calcTo(k.s[0], 0) : CALC.i++;
  const up = calcAbove(row);
  if (up) up.k.s[up.n + 1] ? calcTo(up.k.s[up.n + 1], 0) : calcTo(up.row, up.i + 1);
}
const CALC_OVER = { frac: [null, 0], mixed: [null, null, 1], diff: [null, 0], int: [2, 2], sum: [2, 2] }, CALC_UNDER = { frac: [1], mixed: [null, 2], diff: [1], int: [1, null, 1], sum: [1, null, 1] };   // the place over each place, and under it
function calcUpDown(by) {                                  // over or under where it is -> whether there was a place
  for (let up = calcAbove(CALC.in); up; up = calcAbove(up.row)) {
    const to = up.k.s[(by < 0 ? CALC_OVER : CALC_UNDER)[up.k.t]?.[up.n]];
    if (to) { calcTo(to, to.length); return true; }
  }
  return false;
}
function calcLook(by) {                                    // an earlier calculation, or a later one, or what was being typed
  const { past, seen } = CALC, to = seen + by;
  if (to < 0 || to > past.length || !past.length || CALC.fill) return;
  if (seen === past.length) CALC.draft = CALC.answer || !CALC.row.length ? null : CALC.row;
  if (to === past.length && !CALC.draft) return;
  Object.assign(CALC, calcNew(), { seen: to });
  if (to === past.length) { CALC.row = CALC.draft; calcTo(CALC.row, CALC.row.length); } else Object.assign(CALC, { row: past[to].row, answer: past[to].answer, as: past[to].as });
}
function calcEdit(atEnd) {                                 // an answer's calculation, to be changed (what is past stays as it was)
  const row = calcCopy(CALC.row);
  Object.assign(CALC, calcNew(), { row, in: row, i: atEnd ? row.length : 0, seen: CALC.past.length, draft: null });
}
function calcWork(as) {
  const { fill } = CALC, row = calcCopy(CALC.row);
  if (fill && /[fg]/.test(fill.name)) { CALC.fns[fill.name] = row.length ? row : null; return calcFilled(); }
  if (!row.length) return;
  try {
    const { ans, vars, fns, set } = CALC, { v, brackets } = CM.work(row, { ans, vars, fns, unit: set.angle[0], format: set.number }), one = { ...v, pair: null };
    if (fill) { vars[fill.name] = one; calcKeep(); calcFilled(); CALC.menu = [calcLetters(fill.name)]; return; }
    as ??= calcDecimals() || calcInLine() && v.typed !== "⌟" ? "decimal" : "standard";
    for (const [r, at, k] of brackets.flatMap(([r, from, to]) => [[r, to, ")"], [r, from, "("]]).sort((a, b) => b[1] - a[1])) r.splice(at, 0, k);
    if (CALC.answer) CALC.past.splice(CALC.seen, 1);       // (worked out again: once in what is past)
    CALC.past.push({ row, answer: v, as });
    Object.assign(CALC, calcNew(), { row, answer: v, as, ans: one, seen: CALC.past.length - 1, draft: null });
    if (v.pair) Object.assign(vars, { x: one, y: v.pair[2] });
    calcKeep();
  } catch (err) {
    if (!err.error) throw err;
    Object.assign(CALC, calcNew(), { row, in: err.row, i: err.i, error: err.error });
  }
}
const calcAs = as => { CALC.past[CALC.seen].as = CALC.as = as; };
function calcUndo() {                                      // (and what it takes away is what the next one brings back)
  if (CALC.undo) Object.assign(CALC, calcNew(), CALC.undo, CALC.undo.answer ? {} : { seen: CALC.past.length, draft: null });
}
// What a press or a menu's row does, then drawn; what it changed is kept, for Undo
function calcDo(does) {
  const { past, fill, answer, as, seen } = CALC, was = { answer, as, seen };
  was.row = calcCopy(CALC.row, (r, to) => { if (r === CALC.in) Object.assign(was, { in: to, i: CALC.i }); });
  does();
  if (CALC.past === past && CALC.fill === fill && (!CALC.answer !== !answer || JSON.stringify(CALC.row) !== JSON.stringify(was.row))) CALC.undo = was;
  calcDraw();
}
const calcShifted = () => !CALC.off && (CALC.shift || CALC.held && !CALC.menu.length);   // (the SHIFT key's lasts for one key, the keyboard's Shift while it is held)
function calcHold(held) {
  const was = calcShifted();
  CALC.held = held;
  if (calcShifted() !== was) calcDraw();
}
function calcOff(why) {                                    // (all that is on it is kept)
  if (CALC.off === why) return;
  CALC.off = why;
  for (const b of $$(".calc [data-key]")) b.disabled = !!why;
  calcDraw();
}
const calcPress = k => calcDo(() => calcPressed(k));
function calcPressed(k) {
  const { fill } = CALC, shift = calcShifted();
  CALC.shift = k === "shift" && !shift && !CALC.menu.length;
  if (CALC.menu.length && !["home", "settings", "variable", "function", "catalog", "tools"].includes(k)) return calcMenuKey(k);
  if (k === "shift") return;
  if (CALC.error) { if (["ok", "exe", "back", "ac", "left", "right"].includes(k)) CALC.error = ""; return; }
  const typing = !CALC.answer, out = shift && typing && (k === "left" || k === "right") && calcAbove(CALC.in), open = (name, list) => { CALC.menu = [{ name, list, on: 0, top: 0 }]; };
  switch (k) {
    case "ac": if (fill && !CALC.row.length) calcFilled(); else Object.assign(CALC, calcNew(), { seen: CALC.past.length, draft: null }); break;
    case "home": CALC.menu = []; calcClear(); break;
    case "settings": open("Settings", calcSettingsMenu); break;
    case "variable": CALC.menu = [calcLetters()]; break;
    case "function": open("Function", calcFunctionMenu); break;
    case "catalog": open("Catalog", calcCatalog); break;
    case "tools": open("Tools", () => [{ name: "Undo", does: () => { CALC.menu = []; calcUndo(); } }]); break;
    case "del": if (typing) calcDelete(); break;
    case "ins": CALC.ins = typing && !CALC.ins; break;
    case "left": case "right": if (out) calcTo(out.row, out.i + (k === "right")); else if (typing) k === "left" ? calcLeft() : calcRight(); else if (!calcAcross(k === "left" ? -1 : 1)) calcEdit(k === "left"); break;
    case "back": if (!typing) calcEdit(true); else if (fill) calcFilled(); break;
    case "up": case "down": if (!typing || !calcUpDown(k === "up" ? -1 : 1)) calcLook(k === "up" ? -1 : 1); break;
    case "history": calcLook(-1); break;
    case "pageup": if (typing) calcTo(CALC.row, 0); break;
    case "pagedown": if (typing) calcTo(CALC.row, CALC.row.length); break;
    case "ok": case "exe": calcWork(); break;
    case "approx": calcWork("decimal"); break;
    case "format": case "formats": {
      if (typing) break;
      if ((k === "format") === (CALC.set.key !== "Format Menu")) calcAs(CALC.as === "decimal" ? "standard" : "decimal");
      else if (CM.ways(CALC.answer).length) open("Format", () => CM.ways(CALC.answer).map(as => ({ name: CALC_WAYS[as], does: () => { calcAs(as); CALC.menu = []; } })));
      break;
    }
    case "i": break;
    default: calcType(k);
  }
}
function calcAcross(by) {                                  // an answer wider than the screen moved along -> whether there is one
  const out = $(".calc-out"), most = out.scrollWidth - out.clientWidth;
  if (most <= 1) return false;
  CALC.across = Math.min(1, Math.max(0, (out.scrollLeft + by * out.clientWidth * .3) / most));
  return true;
}

// ---------- its menus ----------
// A menu is a list of rows, over the whole screen: {name; to: the list it opens, or does: what choosing it does; value: a
// setting's, shown beside it; now: whether it is what is chosen, where one is; n: its number, else its place; two: whether its
// list is in two columns}. CALC.menu has the lists open, {name, list: () => rows, on: the row the bar is on, top: how far it is
// scrolled, ask: a question over its rows, two, typed: what any other key does}
function calcSet(k, v) {
  const { set } = CALC, line = calcInLine(), changes = k === "io" && v !== set.io;
  set[k] = v;
  store.change("calc-settings", {}, s => s[k] = v);
  if (changes) line === calcInLine() && !CALC.answer && !CALC.fill ? Object.assign(CALC, { past: [], seen: 0, draft: null, undo: null }) : calcClear();
  if (line !== calcInLine()) CALC.fns = {};
}
const calcOptions = (k, of = CALC_SETTINGS[k][1], n) => () => of.map(v => ({ name: v, n: n?.(v), now: CALC.set[k] === v, does: () => calcSet(k, v) }));
const calcSetting = k => ({ name: CALC_SETTINGS[k][0], value: CALC.set[k], to: calcOptions(k) });
function calcSettingsMenu() {
  const numbers = () => ["Fix", "Sci", "Norm"].map(f => ({ name: f, value: CALC.set.number.startsWith(f) ? CALC.set.number : "",
    to: calcOptions("number", CALC_SETTINGS.number[1].filter(v => v.startsWith(f)), v => v.slice(-1)) }));   // (its number is its places: 0 for Sci 10)
  const ask = (name, ask, does) => ({ name, ask, to: () => [{ name: "Yes", does: () => { does(); CALC.menu = []; } }, { name: "No", does: () => CALC.menu.pop() }] });
  const settings = () => { store.set("calc-settings", {}); CALC.set = calcSettings(); CALC.fns = {}; calcClear(); };
  const memory = () => { store.set("calc-memory", {}); Object.assign(CALC, calcMemory()); };
  return [
    { name: "Calc Settings", to: () => ["io", "angle", "number", "fraction", "mark", "apart", "ten", "key"].map(k => k === "number" ? { ...calcSetting(k), to: numbers } : calcSetting(k)) },
    { name: "System Settings", to: () => ["font", "numbers"].map(calcSetting) },
    { name: "Reset", to: () => [ask("Settings & Data", "Reset the settings and clear the history?", settings), ask("Variable Memory", "Clear Ans and the stored letters?", memory),
      ask("Initialise All", "Reset the settings and clear the history, Ans and the stored letters?", () => { settings(); memory(); })] },
  ];
}
// Catalog's lists: [a row's name, what it types], as the Casio has them; `line`: for typing in one line, without what can only be drawn
const calcName = k => k.replace(/^#/, "").replace(/_(.*)/, "<sub>$1</sub>");
const CALC_WAYS = { standard: "Standard", decimal: "Decimal", primes: "Prime Factor", recurring: "Recurring Decimal", improper: "Improper Fraction", mixed: "Mixed Number", form: "Standard Form", sexagesimal: "Sexagesimal" };
const CALC_CATALOG = [
  ["Function Analysis", [["Derivative (d/d<em>x</em>)", "diff"], ["Integration (∫)", "int"], ["Summation (Σ)", "sum"], ["Logarithm (log<sub>a</sub>b)", "log"], ["Logarithm (log)", "log("], ["Natural Logarithm", "ln("]]],
  ["Probability", [["%", "%"], ["Factorial (!)", "!"], ["Permutation (P)", "nPr"], ["Combination (C)", "nCr"], ["Random Number", "Ran#"], ["Random Integer", "RanInt#("]]],
  ["Numeric Calculations", [["GCD", "GCD("], ["LCM", "LCM("], ["Absolute Value", "abs"], ["Recurring Decimal", "rec"], ["Round Off", "Rnd("]]],
  ["Angle/Coord/Sexagesimal", [["Degrees", "deg"], ["Radians", "rad"], ["Gradians", "gra"], ["Rect to Polar", "Pol("], ["Polar to Rect", "Rec("], ["Degrees, Minutes, Seconds", "°"]]],
  ["Hyperbolic/Trigonometric", ["sinh", "cosh", "tanh", "sin", "cos", "tan"].flatMap((f, i, all) => i % 3 ? [] : ["", "⁻¹"].flatMap(up => all.slice(i, i + 3).map(f => [f + (up && "<sup>−1</sup>"), `${f}${up}(`]))), true],
  ["Scientific Constants", CM.CONSTANTS.map(([name, of]) => [name, of.map(k => [calcName(k), k]), true])],
  ["Unit Conversions", CM.UNITS.map(([name, of]) => [name, of.map(k => [k, k]), true])],
  ["Other", [["Ans", "Ans"], ["<em>π</em>", "π"], ["<em>e</em>", "e"], ["√(", "root"], ["<sup><em>x</em></sup>√(", "nroot"], [`${CALC_BOX}<sup>−1</sup>`, "⁻¹"], [`${CALC_BOX}<sup>2</sup>`, "²"], ["^(", "pow"], ["(−)", "-"], [",", ","], ["(", "("], [")", ")"]], true]];
const calcTypes = (name, k) => ({ name, does: () => { CALC.menu = []; calcType(k); } });
function calcCatalog(of = CALC_CATALOG) {
  const line = calcInLine();
  return of.filter(([, k]) => !line || k !== "log" && k !== "rec").map(([name, k, two]) => Array.isArray(k) ? { name, two, to: () => calcCatalog(k) } : calcTypes(name, k));
}
function calcFunctionMenu() {
  const { fill } = CALC, title = f => `<em>${f}</em>(<em>x</em>)`;
  return [...["f", "g"].filter(f => f !== fill?.name).map(f => calcTypes(title(f), `${f}(`)), ...(fill ? [] : ["f", "g"].map(f => ({ name: `Define ${title(f)}`, does: () => calcFill(f) })))];
}
const CALC_LETTERS = [..."ABCDEFxyz"], CALC_BEGINS = /^([\d.(π−-]|Ans|frac|root)$/;
function calcLetters(on = "A") {                           // what each letter stands for: stored, typed or used. While one is being typed, only used
  const { fill, answer } = CALC, value = k => calcRow(calcMarked(CM.show(CALC.vars[k] ?? CALC_NONE, { as: "decimal", format: "Norm 1" })), { spaced: CALC.set.apart === "On" });
  const store = k => ({ name: "Store", does: () => { CALC.vars[k] = { ...answer, pair: null }; calcKeep(); CALC.menu = []; } });
  return { name: "Variables", two: true, on: CALC_LETTERS.indexOf(on), top: 0, typed: (k, i) => { if (!fill && CALC_BEGINS.test(k)) { calcFill(CALC_LETTERS[i]); calcType(k); } },
    list: () => CALC_LETTERS.map(k => { const name = `${/[xyz]/.test(k) ? `<em>${k}</em>` : k}=${value(k)}`, use = calcTypes("Recall", k); return { name, n: "", ...(fill ? { does: use.does } : { to: () => [use, { name: "Edit", does: () => calcFill(k) }, ...(answer ? [store(k)] : [])] }) }; }) };
}
function calcChoose(i) {
  const at = CALC.menu.at(-1), it = at.list()[i];
  if (!it) return;
  at.on = i;
  if (it.does) return it.does();
  CALC.menu.push({ name: it.name, list: it.to, ask: it.ask, two: it.two, on: Math.max(0, it.to().findIndex(o => o.now || o.value)), top: 0 });
}
const calcNumber = (it, i) => String(it.n ?? (i < 9 ? i + 1 : i > 9 ? "" : 0));   // the key that chooses it
function calcMenuKey(k) {
  const at = CALC.menu.at(-1), { two, on } = at, list = at.list(), last = list.length - 1;
  switch (k) {
    case "ac": CALC.menu = []; break;
    case "left": if (two) { at.on = Math.max(0, on - 1); break; }   // falls through
    case "back": case "del": CALC.menu.pop(); break;
    case "ok": case "exe": calcChoose(on); break;
    case "right": if (two) at.on = Math.min(last, on + 1); else if (list[on].to) calcChoose(on); break;
    case "up": at.on = two ? on < 2 ? on : on - 2 : on ? on - 1 : last; break;
    case "down": at.on = two ? Math.min(last, on + 2) : on < last ? on + 1 : 0; break;
    case "pageup": at.on = Math.max(0, on - (two ? 10 : 4)); break;
    case "pagedown": at.on = Math.min(last, on + (two ? 10 : 4)); break;
    default: if (at.typed) at.typed(k, on); else if (/^\d$/.test(k)) calcChoose(list.findIndex((it, i) => calcNumber(it, i) === k));
  }
}
function calcMenuHtml() {
  const at = CALC.menu.at(-1), list = at.list(), rows = at.two ? Math.ceil(list.length / 2) : list.length, most = at.two ? 5 : 4;
  return `${at.ask ? `<p class="calc-ask">${at.ask}</p>` : ""}<div class="calc-list${at.two ? " two" : ""}" role="menu" aria-label="${at.name.replace(/<.*?>/g, "")}">${list.map((it, i) =>
    `<div class="calc-item${i === at.on ? " on" : ""}" role="menuitem${it.now == null ? "" : "radio"}"${it.now == null ? "" : ` aria-checked="${it.now}"`} data-item="${i}">${CALC.set.numbers === "On" && it.n !== "" ? `<b>${calcNumber(it, i)}</b>` : ""}<span>${it.name}</span>${
      it.value ? `<small>${it.value}</small>` : ""}${it.now ? icon("check", "now") : it.to && !at.two ? icon("right") : ""}</div>`).join("")}</div>${rows > most ? `<i class="calc-bar" style="--rows:${rows};--most:${most}"></i>` : ""}`;
}
function calcMenuScroll() {                                // the list moved to where it was, then to show the row the bar is on
  const el = $(".calc-list"), at = CALC.menu.at(-1), on = $(".calc-item.on", el);
  el.scrollTop = Math.min(Math.max(at.top, on.offsetTop + on.offsetHeight - el.clientHeight), on.offsetTop);
  calcScrolled(el);
}
function calcScrolled(el) {
  CALC.menu.at(-1).top = el.scrollTop;
  el.parentNode.style.setProperty("--at", el.scrollTop / el.scrollHeight);
}
document.addEventListener("scroll", ev => { if (ev.target.classList?.contains("calc-list")) calcScrolled(ev.target); }, true);

// ---------- its screen ----------
// A row drawn: on: it's being typed, so has the cursor; else, spaced: an answer, its thousands apart. Brackets are as tall as
// what is in them, and a power stands at the top of what it is of (--h, in lines)
const calcTall1 = k => typeof k === "string" ? 1 : k.t === "frac" ? calcTallest(k.s[0]) + calcTallest(k.s[1]) : k.t === "mixed" ? calcTallest(k.s[1]) + calcTallest(k.s[2]) : k.t === "root" || k.t === "log" || k.t === "abs" ? calcTallest(k.s.at(-1)) : CALC_OF_X.has(k.t) ? Math.max(1.6, calcTallest(k.s[0])) : 1;
const calcTallest = row => Math.max(1, ...row.map(calcTall1));
function calcRow(row, { on = false, spaced = false, before = "", dots = false } = {}) {   // before: what stands before it; dots: over its first and last
  const how = { on, spaced }, line = calcInLine(), at = on && CALC.in === row ? CALC.i : -1, cur = `<i class="calc-cursor${CALC.ins ? line ? " over" : " ins" : ""}"></i>`;
  const box = s => s.length || on && CALC.in === s ? calcRow(s, how) : CALC_BOX, tall = h => h > 1 ? ` style="--h:${h}"` : "";
  const heights = row.map(calcTall1);
  for (let i = 0, opened = []; i < row.length; i++) {      // (a bracket and its pair: the tallest between them)
    if (typeof row[i] === "string" && row[i].endsWith("(")) opened.push(i);
    else if (row[i] === ")" && opened.length) { const from = opened.pop(); heights[from] = heights[i] = Math.max(1, ...heights.slice(from, i)); }
  }
  const up = (i, x) => `<sup class="calc-up"${tall(i ? heights[i - 1] : 1)}>${x}</sup>`, bracket = (i, k) => `<span class="calc-bracket"${tall(heights[i])}>${k}</span>`;
  const frac = (x, y) => `<span class="calc-frac"><span>${box(x)}</span><i></i><span>${box(y)}</span></span>`;
  const root = x => `<span class="calc-root"><svg viewBox="0 0 10 20" preserveAspectRatio="none" fill="none" stroke="currentColor" stroke-linejoin="round" aria-hidden="true"><path d="M.5 12.5L3 11L6 19.4L10 .5" vector-effect="non-scaling-stroke"/></svg><span>${box(x)}</span></span>`;
  const one = (k, i) => {
    if (typeof k === "string") {
      if (k === "-") return '<span class="calc-neg">−</span>';
      if (k === "⌟") return '<i class="calc-slash"></i>';
      if (k === "⏨") return '<span class="calc-ten">×10</span>';
      if (/^[+−×÷=]$/.test(k)) return `<span class="calc-op">${k}</span>`;
      if (k.endsWith("(")) return `${k.slice(0, -1).replace("ˣ", "<sup>x</sup>").replace("⁻¹", "<sup>−1</sup>").replace(/x$|^[fg]$/, "<em>$&</em>")}${bracket(i, "(")}`;
      if (k === ")") return bracket(i, k);
      if (k === "²" || k === "⁻¹") return up(i, k === "²" ? 2 : "−1");
      if (k === "nPr" || k === "nCr") return `<b class="calc-op">${k[1]}</b>`;
      if (k === "rad" || k === "gra") return `<sup>${k[0]}</sup>`;
      return k === "deg" ? "°" : /^[xyzeπrθ]$/.test(k) ? `<em>${k}</em>` : calcName(k);
    }
    if (line && (k.t === "frac" || k.t === "mixed")) return k.s.map(r => r.map(one).join("")).join(one("⌟"));
    const wrap = (x, of = "()", h = calcTallest(x)) => `<span class="calc-bracket"${tall(h)}>${of[0]}</span>${box(x)}<span class="calc-bracket"${tall(h)}>${of[1]}</span>`;
    const [a, b, c] = k.s, base = at !== i && (k.t === "pow" || k.t === "e10") && calcBare(row, i) ? CALC_BOX : "";
    switch (k.t) {
      case "frac": return frac(a, b);
      case "mixed": return box(a) + frac(b, c);
      case "root": return root(a);
      case "nroot": return `<sup class="calc-index">${box(a)}</sup>${root(b)}`;
      case "log": return `log<sub class="calc-base">${box(a)}</sub>${wrap(b)}`;
      case "abs": return wrap(a, "||");
      case "rec": return a.length ? calcRow(a, { ...how, before: "", dots: true }) : box(a);
      case "diff": return `<span class="calc-frac"><span>d</span><i></i><span>d<em>x</em></span></span>${wrap(a)}<span class="calc-bracket"${tall(Math.max(1.6, calcTallest(a)))}>|</span><sub class="calc-at"><em>x</em>=${box(b)}</sub>`;
      case "int": return `<span class="calc-int"><span>∫</span><span><span>${box(c)}</span><span>${box(b)}</span></span></span>${box(a)}d<em>x</em>`;
      case "sum": return `<span class="calc-sum"><span>${box(c)}</span><span>Σ</span><span><em>x</em>=${box(b)}</span></span>${wrap(a)}`;
      case "pow": return base + up(i, box(a));
      case "e10": return `${base}<span class="calc-ten">×10</span><sup class="calc-up">${box(a)}</sup>`;
    }
  };
  const apart = i => {                                     // (a gap before the ith: a digit before the point, with threes after it)
    if (!spaced || !/^\d$/.test(row[i])) return false;
    let from = i, to = i;
    while (/^[\d.,]$/.test(row[from - 1])) from--;
    while (/^\d$/.test(row[to])) to++;
    return i > from && !/[.,]/.test(row.slice(from, i).join("")) && (to - i) % 3 === 0;
  };
  const dot = (x, i) => dots && (!i || i === row.length - 1) ? `<span class="calc-dot">${x}</span>` : x;
  return `<span class="calc-row">${before}${row.map((k, i) => (at === i ? cur : "") + (apart(i) ? '<i class="calc-gap"></i>' : "") + dot(one(k, i), i)).join("")}${at === row.length ? cur : ""}</span>`;
}
const calcMarked = row => CALC.set.mark === "Comma" ? row.map(k => k === "." ? "," : k) : row;
function calcScreen() {
  if (CALC.off) return `<p class="calc-why">${CALC.off}</p>`;
  if (CALC.menu.length) return calcMenuHtml();
  const { row, answer, as, error, past, seen, draft, set, fill } = CALC, line = calcInLine(), format = set.number, title = fill && (/[fg]/.test(fill.name) ? `${fill.name}(x)=` : `${fill.name}=`);
  let shown = answer ? [CM.show(answer, { as, format, line, mixed: set.fraction === "Mixed Number" })] : [];
  if (answer?.pair) { const [all] = shown, at = all.indexOf(","); shown = [[...all.slice(0, at), set.mark === "Comma" ? ";" : ","], all.slice(at + 1)]; }   // (each on a line of its own where both are too long for one)
  shown = shown.map((r, i) => i || !answer.pair ? calcMarked(r) : [...calcMarked(r.slice(0, -1)), r.at(-1)]);
  const more = `${seen > 0 ? "▲" : ""}${seen < past.length - 1 || seen < past.length && draft ? "▼" : ""}`;
  return `<div class="calc-status">${calcShifted() ? '<b class="calc-s">S</b>' : ""}${line ? "" : `<span>${calcRoot(CALC_BOX)}</span>`}<b>${set.angle[0]}</b>${/Fix|Sci/.test(format) ? `<span>${format.slice(0, 3).toUpperCase()}</span>` : ""}<span class="calc-more">${fill ? "" : more}</span></div>${
    error ? `<div class="calc-error" role="alert"><p>${error}</p>${calcIcon("warning")}<button type="button" data-key="ok">Back</button></div>` : `<div class="calc-in" role="img" aria-label="${esc((title || "") + CM.text(row))}">${calcRow(row, { on: !answer, before: title?.replace(/^[fg]|x/g, "<em>$&</em>") })}</div>
    <div class="calc-out" role="img" aria-label="${esc(shown.map(CM.text).join(""))}">${shown.map(r => calcRow(r, { spaced: set.apart === "On" })).join("")}</div>`}`;
}
function calcDraw() {
  const el = $(".calc"), shift = calcShifted();
  if (!el) return;
  if (el.classList.contains("shifted") !== shift) {
    el.classList.toggle("shifted", shift);
    for (const b of $$("[data-alt]", el)) b.ariaLabel = shift ? b.dataset.gold : b.dataset.name;
  }
  const screen = $(".calc-screen", el);
  screen.innerHTML = calcScreen();
  screen.classList.toggle("line", calcInLine());
  screen.classList.toggle("small", CALC.set.font === "Small Font");
  $(".sr", el).textContent = $(".calc-item.on, .calc-why", el)?.textContent ?? $(".calc-out", el)?.ariaLabel ?? "";
  calcScroll();
}
function calcScroll() {                                    // what is typed made smaller where it is tall, or its answer would lie over it, then moved to show the cursor
  if ($(".calc-list")) return calcMenuScroll();
  const box = $(".calc-in"), row = box?.firstElementChild, cur = $(".calc-cursor"), out = $(".calc-out:not(:empty)");
  if (!box?.clientHeight) return;
  const fit = () => { const tall = row.offsetHeight / box.clientHeight; box.style.fontSize = tall > 1 ? `${Math.max(.48, .97 / tall)}em` : ""; };
  Object.assign(box.style, { fontSize: "", marginBottom: "" });
  const line = calcInLine();                               // (on more lines, at one size, its answer under it)
  if (!line) fit();
  if (out && !line) {
    const r = row.getBoundingClientRect(), o = out.getBoundingClientRect();
    if (r.right > o.left && r.bottom > o.top + 1) { Object.assign(box.style, { fontSize: "", marginBottom: `${out.offsetHeight}px` }); fit(); }
  }
  if (out && CALC.across) out.scrollLeft = CALC.across * (out.scrollWidth - out.clientWidth);
  if (cur) {
    const c = cur.getBoundingClientRect(), b = box.getBoundingClientRect(), room = b.width * .08;
    box.scrollLeft += c.right > b.right - room ? c.right - b.right + room : c.left < b.left + room ? c.left - b.left - room : 0;
    box.scrollTop += c.bottom > b.bottom ? c.bottom - b.bottom : c.top < b.top ? c.top - b.top : 0;
  }
  fadeEnds(box);
}

// ---------- pressed, and typed ----------
// Selected, for the keyboard, by a press anywhere on it but what moves and resizes it: that leaves the focus where it was
const calcMover = ev => ev.target.closest?.(".calc-grip, .calc-corner");
document.addEventListener("mousedown", ev => { if (calcMover(ev)) ev.preventDefault(); });
document.addEventListener("click", ev => {
  const calc = ev.target.closest?.(".calc"), b = ev.target.closest?.(".calc [data-key]"), item = ev.target.closest?.(".calc-item");
  if (!calc) return;
  if (ev.detail && !calcMover(ev)) calc.focus({ preventScroll: true });      // (a key reached with Tab keeps the focus)
  calcHold(ev.shiftKey);
  if (item) calcDo(() => calcChoose(+item.dataset.item));
  if (b) calcPress(calcShifted() && b.dataset.alt || b.dataset.key);
});
// The keyboard, while the calculator is selected: before any of the page's own keys
const CALC_TYPED = { "-": "−", "*": "×", "/": "frac", "^": "pow", "=": "exe", Enter: "exe", Backspace: "del", Delete: "ac", ArrowLeft: "left", ArrowRight: "right", ArrowUp: "up", ArrowDown: "down",
  Home: "pageup", End: "pagedown", PageUp: "pageup", PageDown: "pagedown", f: "frac", r: "root", p: "π", s: "sin(", c: "cos(", t: "tan(", l: "log(", n: "ln(" };
const calcTyped = key => CALC_TYPED[key] ?? (/^[\d.+(),xyzeA-F%!]$/.test(key) ? key : null);
function calcGold(key, code) {                             // what a key gives with Shift held, where it types nothing of its own then ("(" and "+" do)
  const k = calcTyped(key) ?? calcTyped(key.toLowerCase()) ?? calcTyped(code.replace("Digit", ""));
  return k && ($(`.calc [data-key="${k}"]`)?.dataset.alt ?? k);
}
// Shift, selected or not, unless it's for a text box. Known by its place: where both Shifts change the keyboard's layout, letting go of one is another `key`, with shiftKey still on
const calcShiftKey = ev => ev.key === "Shift" || /^Shift/.test(ev.code);
document.addEventListener("keydown", ev => { if (calcShiftKey(ev) && !ev.target.closest?.("input, textarea, select, [contenteditable]")) calcHold(true); }, true);
document.addEventListener("keyup", ev => { if (calcShiftKey(ev) || !ev.shiftKey) calcHold(false); }, true);
window.addEventListener("blur", () => calcHold(false));
document.addEventListener("keydown", ev => {
  if (CALC.off || !ev.target.closest?.(".calc") || ev.ctrlKey || ev.metaKey || ev.altKey) return;
  const { key } = ev, on = ev.target.closest("button");
  if (on && (key === "Enter" || key === " ")) return;
  const k = key === "Escape" && (CALC.menu.length || CALC.fill) ? "back" : ev.shiftKey && !CALC.menu.length && (key.length > 1 || !calcTyped(key)) ? calcGold(key, ev.code) : calcTyped(key);
  if (!k && (key.length > 1 || key === "?")) return;
  ev.preventDefault();
  ev.stopImmediatePropagation();
  if (k) calcPress(k);
}, true);
