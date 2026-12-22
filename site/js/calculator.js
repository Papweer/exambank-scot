// The calculator in Practice's window (practice.js): its face, drawn in units of its width (calculator.css: --u), so that
// it is one shape at every size; what is typed on it, changed anywhere by its cursor; and its screen. calcmaths.js works the
// calculation out and has how a row of it is written. The keys that open a menu do nothing yet.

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
  `<button type="button" class="${cls}" data-key="${esc(does)}" aria-label="${esc(name)}"${gold ? ` data-alt="${esc(gold[2])}" data-name="${esc(name)}" data-gold="${esc(gold[1])}"` : ""} style="--fs:${fs};--dy:${dy}${zoom ? `;--zoom:${zoom}` : ""}${small ? `;--small:${small}` : ""}">${
    gold ? `<small>${gold[0]}</small>` : ""}<span>${label}</span>${cap ? `<b>${cap}</b>` : ""}</button>`;
function calcHtml() {
  const B = CALC_BOX, it = x => `<em>${x}</em>`, cap = (label, name, cls = "") => calcKey(label, name, name.toLowerCase(), { cap: name.toUpperCase(), dy: -11, cls });
  const fn = (label, name, does, gold, o = {}) => calcKey(label, name, does, { gold, fs: 32, dy: 13.5, ...o }), n = (label, gold, name = label, does = label, o = {}) => calcKey(label, name, does, { fs: 46, dy: 3, gold, ...o });
  const letter = x => [/[A-F]/.test(x) ? x : it(x), x, x], trig = f => fn(f, f, `${f}(`, [`${f}<sup>−1</sup>`, `inverse ${f}`, `${f}⁻¹(`], { fs: 28, zoom: 1.2 });
  return `<div class="calc${CALC.shift ? " shifted" : ""}" role="group" aria-label="Calculator" tabindex="-1">
    <button type="button" class="calc-grip" data-act="pr-calcgrip"></button>
    <button type="button" class="calc-close" data-act="pr-calcclose" aria-label="Close" title="Close">${icon("x")}</button>
    <div class="calc-screen">${calcScreen()}</div><span class="sr" aria-live="polite"></span>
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
// out, shown exactly or as a decimal; error: what is wrong with it. past: the calculations worked out, [{row, answer, decimal}],
// `seen` the one shown (past's length: none, a new one), draft the row left to look back at them. ins: the next thing typed takes in what is after the cursor
const calcNew = () => { const row = []; return { row, in: row, i: 0, answer: null, decimal: false, error: "", ins: false }; };
const CALC = { ...calcNew(), shift: false, past: [], seen: 0, draft: null, ans: CM.kept(store.get("calc-memory", {}).ans ?? { x: 0, e: { p: 0, t: [] } }) };
const CALC_SLOTS = { frac: 2, mixed: 3, root: 1, nroot: 2, pow: 1, log: 2, e10: 1 };
const CALC_GOES_ON = new Set(["+", "−", "×", "÷", "²", "⁻¹", "°", "pow", "e10", "frac"]);   // (typed after an answer: on from Ans)
const calcCopy = row => row.map(k => typeof k === "string" ? k : { t: k.t, s: k.s.map(calcCopy) });
function calcAbove(r, row = CALC.row) {                    // what holds a row: {row, i, k, n: its place in k}; null: the whole calculation
  for (const [i, k] of row.entries()) if (k.s) for (const [n, s] of k.s.entries()) { const up = s === r ? { row, i, k, n } : calcAbove(r, s); if (up) return up; }
  return null;
}
const calcTo = (row, i) => Object.assign(CALC, { in: row, i });
const calcEmpty = k => k.s.every(s => !s.length);

function calcType(k) {
  if (CALC.answer) { const goes = CALC_GOES_ON.has(k); Object.assign(CALC, calcNew(), { seen: CALC.past.length, draft: null }); if (goes) { CALC.in.push("Ans"); CALC.i = 1; } }
  const { in: row, i, ins } = CALC, slots = CALC_SLOTS[k];
  CALC.ins = false;
  if (!slots) { row.splice(i, 0, k); CALC.i++; return; }
  const node = { t: k, s: Array.from({ length: slots }, () => []) };
  if (ins && k !== "pow" && k !== "e10") {                 // (its last place, or a fraction's first)
    const taken = row.splice(i, CM.termEnd(row, i) - i, node), at = k === "frac" ? 0 : slots - 1;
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
const calcBare = (row, i) => { const k = row[i - 1]; return k == null || ["+", "−", "×", "÷", "-", ",", "="].includes(k) || typeof k === "string" && k.endsWith("("); };
function calcDelete() {
  let { in: row, i } = CALC;
  if (!i) {                                                // (at the start of a place: what it is in comes off what is typed)
    const up = calcAbove(row);
    if (!up) return;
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
function calcUpDown(by) {                                  // over or under a fraction's line -> whether there was one
  for (let up = calcAbove(CALC.in); up; up = calcAbove(up.row)) {
    const first = up.k.t === "mixed" ? 1 : up.k.t === "frac" ? 0 : null, to = up.k.s[up.n + by];
    if (first != null && up.n >= first && up.n + by >= first && to) { calcTo(to, to.length); return true; }
  }
  return false;
}
function calcLook(by) {                                    // an earlier calculation, or a later one, or what was being typed
  const { past, seen } = CALC, to = seen + by;
  if (to < 0 || to > past.length || !past.length) return;
  if (seen === past.length) CALC.draft = CALC.answer || !CALC.row.length ? null : CALC.row;
  if (to === past.length && !CALC.draft) return;
  Object.assign(CALC, calcNew(), { seen: to });
  if (to === past.length) { CALC.row = CALC.draft; calcTo(CALC.row, CALC.row.length); } else Object.assign(CALC, { row: past[to].row, answer: past[to].answer, decimal: past[to].decimal });
}
function calcEdit(atEnd) {                                 // an answer's calculation, to be changed (what is past stays as it was)
  const row = calcCopy(CALC.row);
  Object.assign(CALC, calcNew(), { row, in: row, i: atEnd ? row.length : 0, seen: CALC.past.length, draft: null });
}
function calcWork(decimal) {
  if (!CALC.row.length) return;
  const row = calcCopy(CALC.row);
  try {
    const { v, brackets } = CM.work(row, { ans: CALC.ans, unit: "D" });
    for (const [r, at, k] of brackets.flatMap(([r, from, to]) => [[r, to, ")"], [r, from, "("]]).sort((a, b) => b[1] - a[1])) r.splice(at, 0, k);
    if (CALC.answer) CALC.past.splice(CALC.seen, 1);       // (worked out again: once in what is past)
    CALC.past.push({ row, answer: v, decimal });
    Object.assign(CALC, calcNew(), { row, answer: v, decimal, ans: v, seen: CALC.past.length - 1, draft: null });
    store.set("calc-memory", { ans: CM.keep(v) });
  } catch (err) {
    if (!err.error) throw err;
    Object.assign(CALC, calcNew(), { row, in: err.row, i: err.i, error: err.error });
  }
}
function calcPress(k) {
  const { shift } = CALC;
  CALC.shift = k === "shift" && !shift;
  if (k === "shift") return calcDraw();
  if (CALC.error) { if (["ok", "exe", "back", "ac", "left", "right"].includes(k)) CALC.error = ""; return calcDraw(); }
  const typing = !CALC.answer, out = shift && typing && (k === "left" || k === "right") && calcAbove(CALC.in);
  switch (k) {
    case "ac": Object.assign(CALC, calcNew(), { seen: CALC.past.length, draft: null }); break;
    case "home": Object.assign(CALC, calcNew(), { past: [], seen: 0, draft: null }); break;
    case "del": if (typing) calcDelete(); break;
    case "ins": CALC.ins = typing && !CALC.ins; break;
    case "left": case "right": if (out) calcTo(out.row, out.i + (k === "right")); else if (!typing) calcEdit(k === "left"); else k === "left" ? calcLeft() : calcRight(); break;
    case "back": if (!typing) calcEdit(true); break;
    case "up": case "down": if (!typing || !calcUpDown(k === "up" ? -1 : 1)) calcLook(k === "up" ? -1 : 1); break;
    case "history": calcLook(-1); break;
    case "pageup": if (typing) calcTo(CALC.row, 0); break;
    case "pagedown": if (typing) calcTo(CALC.row, CALC.row.length); break;
    case "ok": case "exe": calcWork(false); break;
    case "approx": calcWork(true); break;
    case "format": if (!typing) CALC.past[CALC.seen].decimal = CALC.decimal = !CALC.decimal; break;
    case "i": case "settings": case "variable": case "function": case "catalog": case "tools": case "formats": break;
    default: calcType(k);
  }
  calcDraw();
}

// ---------- its screen ----------
// A row drawn: on: it's being typed, so has the cursor; else, spaced: an answer, its thousands apart. Brackets are as tall as
// what is in them, and a power stands at the top of what it is of (--h, in lines)
const calcTall1 = k => typeof k === "string" ? 1 : k.t === "frac" ? calcTallest(k.s[0]) + calcTallest(k.s[1]) : k.t === "mixed" ? calcTallest(k.s[1]) + calcTallest(k.s[2]) : k.t === "root" || k.t === "log" ? calcTallest(k.s.at(-1)) : 1;
const calcTallest = row => Math.max(1, ...row.map(calcTall1));
function calcRow(row, { on = false, spaced = false } = {}) {
  const how = { on, spaced }, at = on && CALC.in === row ? CALC.i : -1, cur = `<i class="calc-cursor${CALC.ins ? " ins" : ""}"></i>`;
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
      if (/^[+−×÷=]$/.test(k)) return `<span class="calc-op">${k}</span>`;
      if (k.endsWith("(")) return `${k.slice(0, 3).replace(/\($/, "")}${/⁻¹/.test(k) ? "<sup>−1</sup>" : ""}${bracket(i, "(")}`;
      if (k === ")") return bracket(i, k);
      if (k === "²" || k === "⁻¹") return up(i, k === "²" ? 2 : "−1");
      return /^[xyzeπ]$/.test(k) ? `<em>${k}</em>` : k;
    }
    const [a, b, c] = k.s, base = at !== i && (k.t === "pow" || k.t === "e10") && calcBare(row, i) ? CALC_BOX : "";
    switch (k.t) {
      case "frac": return frac(a, b);
      case "mixed": return box(a) + frac(b, c);
      case "root": return root(a);
      case "nroot": return `<sup class="calc-index">${box(a)}</sup>${root(b)}`;
      case "log": return `log<sub>${box(a)}</sub><span class="calc-bracket"${tall(calcTallest(b))}>(</span>${box(b)}<span class="calc-bracket"${tall(calcTallest(b))}>)</span>`;
      case "pow": return base + up(i, box(a));
      case "e10": return `${base}<span class="calc-ten">×10</span><sup class="calc-up">${box(a)}</sup>`;
    }
  };
  const apart = i => {                                     // (a gap before the ith: a digit before the point, with threes after it)
    if (!spaced || !/^\d$/.test(row[i])) return false;
    let from = i, to = i;
    while (/^[\d.]$/.test(row[from - 1])) from--;
    while (/^\d$/.test(row[to])) to++;
    return i > from && !row.slice(from, i).includes(".") && (to - i) % 3 === 0;
  };
  return `<span class="calc-row">${row.map((k, i) => (at === i ? cur : "") + (apart(i) ? '<i class="calc-gap"></i>' : "") + one(k, i)).join("")}${at === row.length ? cur : ""}</span>`;
}
function calcScreen() {
  const { row, answer, decimal, error, past, seen, draft, shift } = CALC, shown = answer && CM.show(answer, decimal);
  const more = `${seen > 0 ? "▲" : ""}${seen < past.length - 1 || seen < past.length && draft ? "▼" : ""}`;
  return `<div class="calc-status">${shift ? '<b class="calc-s">S</b>' : ""}<span>${calcRoot(CALC_BOX)}</span><b>D</b><span class="calc-more">${more}</span></div>${
    error ? `<div class="calc-error" role="alert"><p>${error}</p>${calcIcon("warning")}<button type="button" data-key="ok">Back</button></div>` : `<div class="calc-in" role="img" aria-label="${esc(CM.text(row))}">${calcRow(row, { on: !answer })}</div>
    <div class="calc-out" role="img" aria-label="${esc(shown ? CM.text(shown) : "")}">${shown ? calcRow(shown, { spaced: true }) : ""}</div>`}`;
}
function calcDraw() {
  const el = $(".calc");
  if (!el) return;
  if (el.classList.contains("shifted") !== CALC.shift) {
    el.classList.toggle("shifted", CALC.shift);
    for (const b of $$("[data-alt]", el)) b.ariaLabel = CALC.shift ? b.dataset.gold : b.dataset.name;
  }
  $(".calc-screen", el).innerHTML = calcScreen();
  $(".sr", el).textContent = $(".calc-out", el)?.ariaLabel ?? "";
  calcScroll();
}
function calcScroll() {                                    // what is typed made smaller where it is tall, or its answer would lie over it, then moved to show the cursor
  const box = $(".calc-in"), row = box?.firstElementChild, cur = $(".calc-cursor"), out = $(".calc-out > .calc-row");
  if (!box?.clientHeight) return;
  const fit = () => { const tall = row.offsetHeight / box.clientHeight; box.style.fontSize = tall > 1 ? `${Math.max(.48, .97 / tall)}em` : ""; };
  Object.assign(box.style, { fontSize: "", marginBottom: "" });
  fit();
  if (out) {
    const r = row.getBoundingClientRect(), o = out.getBoundingClientRect();
    if (r.right > o.left && r.bottom > o.top + 1) { Object.assign(box.style, { fontSize: "", marginBottom: `${out.offsetHeight}px` }); fit(); }
  }
  if (cur) {
    const c = cur.getBoundingClientRect(), b = box.getBoundingClientRect(), room = b.width * .08;
    box.scrollLeft += c.right > b.right - room ? c.right - b.right + room : c.left < b.left + room ? c.left - b.left - room : 0;
    box.scrollTop += c.bottom > b.bottom ? c.bottom - b.bottom : c.top < b.top ? c.top - b.top : 0;
  }
  box.classList.toggle("before", box.scrollLeft > 1);
  box.classList.toggle("after", box.scrollLeft + box.clientWidth < box.scrollWidth - 1);
}

// ---------- pressed, and typed ----------
// Selected, for the keyboard, by a press anywhere on it but what moves and resizes it: that leaves the focus where it was
const calcMover = ev => ev.target.closest?.(".calc-grip, .calc-corner");
document.addEventListener("mousedown", ev => { if (calcMover(ev)) ev.preventDefault(); });
document.addEventListener("click", ev => {
  const calc = ev.target.closest?.(".calc"), b = ev.target.closest?.(".calc [data-key]");
  if (!calc) return;
  if (ev.detail && !calcMover(ev)) calc.focus({ preventScroll: true });      // (a key reached with Tab keeps the focus)
  if (b) calcPress(CALC.shift && b.dataset.alt || b.dataset.key);
});
// The keyboard, while the calculator is selected: before any of the page's own keys
const CALC_TYPED = { "-": "−", "*": "×", "/": "÷", "^": "pow", "=": "exe", Enter: "exe", Backspace: "del", Delete: "ac", ArrowLeft: "left", ArrowRight: "right", ArrowUp: "up", ArrowDown: "down",
  Home: "pageup", End: "pagedown", PageUp: "pageup", PageDown: "pagedown", f: "frac", r: "root", p: "π", s: "sin(", c: "cos(", t: "tan(", l: "log(", n: "ln(" };
document.addEventListener("keydown", ev => {
  if (!ev.target.closest?.(".calc") || ev.ctrlKey || ev.metaKey || ev.altKey) return;
  const { key } = ev, on = ev.target.closest("button");
  if (on && (key === "Enter" || key === " ")) return;
  const k = ev.shiftKey && key === "Enter" ? "approx" : CALC_TYPED[key] ?? (/^[\d.+(),xyzeA-F]$/.test(key) ? key : null);
  if (!k && (key.length > 1 || key === "?")) return;
  ev.preventDefault();
  ev.stopImmediatePropagation();
  if (k) calcPress(k);
}, true);
