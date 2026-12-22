// The calculator in Practice's window (practice.js): its face alone, whose keys do nothing yet. Drawn in units of its
// width (calculator.css: --u), so that it is one shape at every size.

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
  format: "M228,128a12,12,0,0,1-12,12H40a12,12,0,0,1,0-24H216A12,12,0,0,1,228,128ZM40,76H216a12,12,0,0,0,0-24H40a12,12,0,0,0,0,24ZM216,180H40a12,12,0,0,0,0,24H216a12,12,0,0,0,0-24Z"
};
const calcIcon = name => `<svg viewBox="0 0 256 256" fill="currentColor" aria-hidden="true"><path d="${CALC_ICONS[name]}"/></svg>`;
const calcArrow = d => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
// maths on a key: □ a place to fill in, a fraction, a root (Tabler's square root, its line drawn on over what is under it)
const CALC_BOX = '<i class="calc-box"></i>';
const calcFrac = (a, b) => `<span class="calc-frac">${a}<i></i>${b}</span>`;
const calcRoot = x => `<span class="calc-root"><svg viewBox="3 3.3 10 17.4" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linejoin="round" aria-hidden="true"><path d="M3 12h2l4 8l4 -16"/></svg><span>${x}</span></span>`;
// A key: what it draws and its name; fs its text's size, dy how far its text sits below the middle (units: a key with
// nothing over its symbol has the shape drawn exactly in the middle); shift what SHIFT gives, cap the words under an icon
const calcKey = (label, name, { fs = 28, dy = 0, shift = "", cap = "", cls = "" } = {}) =>
  `<button type="button" class="${cls}" aria-label="${esc(name)}" style="--fs:${fs};--dy:${dy}">${shift ? `<small>${shift}</small>` : ""}<span>${label}</span>${cap ? `<b>${cap}</b>` : ""}</button>`;
function calcHtml() {
  const B = CALC_BOX, it = x => `<em>${x}</em>`, cap = (label, name, cls = "") => calcKey(label, name, { cap: name.toUpperCase(), dy: -11, cls });
  const fn = (label, name, shift, fs = 32) => calcKey(label, name, { shift, fs, dy: 13.5 }), n = (label, shift, name = label, o = {}) => calcKey(label, name, { fs: 46, dy: 3, shift, ...o });
  return `<div class="calc" role="group" aria-label="Calculator">
    <button type="button" class="calc-grip" data-act="pr-calcgrip"></button>
    <button type="button" class="calc-close" data-act="pr-calcclose" aria-label="Close" title="Close">${icon("x")}</button>
    <div class="calc-screen"><div class="calc-status"><span>${calcRoot(B)}</span><b>D</b></div></div>
    <div class="calc-nav">${cap(calcIcon("history"), "History")}${cap(calcIcon("home"), "Home")}
      <div class="calc-pad">${calcKey(calcArrow(ICONS.up), "Up")}${calcKey(calcArrow(ICONS.left), "Left")}${calcKey("OK", "OK")}${calcKey(calcArrow(ICONS.right), "Right")}${calcKey(calcArrow(ICONS.down), "Down")}</div>
      <div class="calc-pages">${calcKey(calcArrow('<path d="M7 11l5 -5l5 5"/><path d="M7 17l5 -5l5 5"/>'), "Page up")}${calcKey(calcArrow('<path d="M7 7l5 5l5 -5"/><path d="M7 13l5 5l5 -5"/>'), "Page down")}</div>
      ${cap(calcIcon("settings"), "Settings")}${cap(calcIcon("back"), "Back")}</div>
    <div class="calc-menu">${cap(calcIcon("shift"), "Shift", "calc-shift")}${cap("<em>x&thinsp;=</em>", "Variable")}${cap("<em>f(x)</em>", "Function")}${cap(calcIcon("catalog"), "Catalog")}${cap(calcIcon("tools"), "Tools")}</div>
    <div class="calc-fn">${calcKey(it("x"), "x", { fs: 38, dy: -4 })}${calcKey(calcFrac(B, B), "Fraction", { fs: 32, dy: 15, shift: B + calcFrac(B, B), cls: "calc-fraction" })}${fn(calcRoot(B), "Square root", `<sup class="calc-index">${B}</sup>${calcRoot(B)}`)}${fn(`${B}<sup>${B}</sup>`, "Power", `${B}<sup>−1</sup>`)}${fn(`${B}<sup>2</sup>`, "Squared", "log")}${fn(`log<sub>${B}</sub>${B}`, "Logarithm", "ln", 25)}
      ${calcKey("Ans", "Answer", { dy: -.7 })}${fn("sin", "sin", "sin<sup>−1</sup>", 28)}${fn("cos", "cos", "cos<sup>−1</sup>", 28)}${fn("tan", "tan", "tan<sup>−1</sup>", 28)}${fn("(", "Open bracket", "=")}${fn(")", "Close bracket", ",")}</div>
    <div class="calc-num">${n("7", it("π"))}${n("8", it("e"))}${n("9", it("i"))}${n(calcIcon("del"), "INS", "Delete", { dy: 10 })}${n("AC", "", "All clear", { fs: 36, dy: -.9 })}
      ${n("4", "A")}${n("5", "B")}${n("6", "C")}${n("×", "", "Multiply", { dy: -3.3 })}${n("÷", "", "Divide", { dy: -3.2 })}
      ${n("1", "D")}${n("2", "E")}${n("3", "F")}${n("+", "° ′ ″", "Add")}${n("−", "(−)", "Subtract")}
      ${n("0", it("x"))}${n(".", it("y"), "Decimal point")}${n(`×10<sup>${B}</sup>`, it("z"), "Times ten to the power", { fs: 32 })}${n("FORMAT", calcIcon("format"), "Format", { fs: 21 })}${n("EXE", "≈", "Execute", { fs: 34 })}</div>
    <svg class="calc-mark" viewBox="0 0 64 64" fill="none" stroke="currentColor" stroke-width="8.2" stroke-linecap="round" aria-hidden="true"><path d="M55.6 47.9A48.6 48.6 0 0 1 16.1 8.4"/></svg>
    ${["bl", "br", "tl", "tr"].map(c => `<i class="calc-corner" data-corner="${c}"></i>`).join("")}</div>`;
}
