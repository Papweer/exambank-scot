// What a screen reader is told of a question: a formula's words, and a figure's. The
// site gives these to core/piece.js (setSpeech, ui.js); nothing in the core imports this module, so its wording stays
// out of the code the converter's stamps cover (pipeline/core/stamp.ts). Node's tests import it as it is.
//   texSpeak(tex) -> {words, unknown: [commands left out]}; texSpeech(tex) -> its words
//   figureWords(group) -> the words printed in a figure, its formulas said
//   speech: {formula(tex), figure(group)}, as piece.js asks

// A formula as words, for a screen reader, said from its structure, not from its markup's text:
// a fraction "a over b", a root ("the cube root of"), a power ("squared", "to the power"), a subscript, an integral's or
// a sum's limits ("from 0 to 3"), an isotope's numbers, a vector, an environment row by row (a matrix's cells parted by
// commas, its rows by semicolons). A middle dot between digits is the decimal point the papers print ("6·02" is 6.02),
// elsewhere "times". What draws no content (spacing, struts, sizes, styles, colours) says nothing, and a command it
// does not know is left out: texSpeak names those.
const GREEK = "alpha beta gamma delta epsilon zeta eta theta iota kappa lambda mu nu xi omicron pi rho sigma tau upsilon phi chi psi omega".split(" ");
const SAY = { times: "times", div: "divided by", pm: "plus or minus", mp: "minus or plus", le: "is less than or equal to",
              leq: "is less than or equal to", ge: "is greater than or equal to", geq: "is greater than or equal to", ne: "is not equal to",
              neq: "is not equal to", approx: "is approximately", propto: "is proportional to", equiv: "is equivalent to", sim: "tilde",
              rightarrow: "gives", longrightarrow: "gives", to: "tends to", Rightarrow: "implies", Longrightarrow: "implies",
              Leftrightarrow: "if and only if", leftarrow: "left arrow", uparrow: "up arrow", downarrow: "down arrow",
              rightleftharpoons: "is in equilibrium with", upharpoonleft: "up arrow", downharpoonright: "down arrow", therefore: "therefore",
              because: "because", infty: "infinity", partial: "partial", angle: "angle", circ: "degrees", degree: "degrees", prime: "prime",
              ldots: "dot dot dot", cdots: "dot dot dot", dots: "dot dot dot", otimes: "circled times", oplus: "circled plus",
              surd: "root", caret: "caret", vert: "|", "|": "‖", "%": "percent", "&": "and", "{": "{", "}": "}", "_": "_", "#": "#",
              $: "$", varepsilon: "epsilon", varphi: "phi", vartheta: "theta", varrho: "rho", varsigma: "sigma", varpi: "pi",
              sin: "sine", cos: "cosine", tan: "tan", sec: "sec", csc: "cosec", cosec: "cosec", cot: "cot", log: "log",
              ln: "natural log", exp: "exp", arg: "arg", lim: "the limit", max: "max", min: "min", det: "det",
              ...Object.fromEntries(GREEK.flatMap(g => [[g, g], [g[0].toUpperCase() + g.slice(1), g[0].toUpperCase() + g.slice(1)]])) };
const OPS = { int: "the integral of", oint: "the integral of", sum: "the sum of", prod: "the product of" };
const SILENT = new Set(["displaystyle", "textstyle", "scriptstyle", "scriptscriptstyle", "large", "Large", "LARGE", "huge", "Huge", "small",
                        "normalsize", "tiny", "footnotesize", "limits", "nolimits", "quad", "qquad", "strut", "mathstrut", "rm", "bf", "it",
                        "nonumber", ",", ";", ":", "!", " ", ">"]);
const DELIMITED = new Set(["left", "right", "middle", "big", "Big", "bigg", "Bigg", "bigl", "bigr", "Bigl", "Bigr", "biggl", "biggr", "Biggl", "Biggr", "bigm", "Bigm"]);
const KERNS = new Set(["kern", "mkern", "hskip", "mskip"]);   // (a dimension follows: 0.15em, -0.115em)
const DROPPED = { rule: 2, hspace: 1, vspace: 1, phantom: 1, hphantom: 1, vphantom: 1, color: 1, label: 1 };   // (their arguments, unsaid)
const WORDS = new Set(["mathrm", "text", "textrm", "textit", "textbf", "textsf", "textnormal", "mbox", "hbox", "operatorname"]);   // (said as words)
const CONTENT = new Set(["mathbf", "mathit", "mathsf", "mathtt", "mathcal", "mathbb", "mathnormal", "boldsymbol", "bm", "pmb", "mathop", "underline", "emph"]);
const FRACS = new Set(["frac", "dfrac", "tfrac", "cfrac"]);
const ACCENTS = { vec: ["vector"], overrightarrow: ["vector"], overline: [, "bar"], bar: [, "bar"], hat: [, "hat"], widehat: [, "hat"],
                  tilde: [, "tilde"], widetilde: [, "tilde"], ddot: [, "double dot"], cancel: [, "crossed out"], bcancel: [, "crossed out"], dot: [, "dot"] };   // (said before, after)
const MATRICES = new Set(["matrix", "pmatrix", "bmatrix", "Bmatrix", "vmatrix", "Vmatrix", "array", "smallmatrix"]);
const CHARS = { "+": "plus", "-": "minus", "−": "minus", "–": "minus", "=": "equals", "<": "is less than", ">": "is greater than", "×": "times",
                "÷": "divided by", "±": "plus or minus", "°": "degrees", "'": "prime", "/": "over", "→": "gives", "≤": "is less than or equal to",
                "≥": "is greater than or equal to", "≠": "is not equal to", "≈": "is approximately", "∴": "therefore" };
const ORDINAL = ["", "first", "square", "cube", "fourth", "fifth", "sixth", "seventh", "eighth", "ninth", "tenth"];
// The italic words of a formula, start -> word: a run of letters that reads as a word ("Total"), a short one beside such a
// word in a spaced phrase ("to\ right"), and a short word alone in its braces ("v_{max}"). Other letters are a product.
const LONG = /^(?=.{4})(?!.(cos|rot).?$|..d[xt]$)[A-Z]?[a-z]{3,}$/, SHORT = /^[A-Z]?[a-z]{1,2}$/;
const SPLIT_UNITS = new Set(["cm", "mm", "km", "kg"]);     // (said whole where their letters are set apart; "ms" is metres per second)
const ALONE = new Set("max min out in on off sun rod low new hot cow bat rms esc res obs rot sum".split(" "));
function italicWords(tex) {
  const words = new Map();
  // (a command's name, a kern's length and a script's one letter are no words)
  for (const m of tex.matchAll(/\\(?:[mh]skip|m?kern)[-+.\d ]*[a-z]{2}|\\[A-Za-z]+|\\\\|[_^][A-Za-z]|[A-Za-z]+(?:[.,]?\uFE00?\\ [A-Za-z]+)*/g)) {
    if (!/^[A-Za-z]/.test(m[0])) continue;
    const runs = [...m[0].matchAll(/[A-Za-z]+/g)], phrase = runs.some(r => LONG.test(r[0]));
    const alone = tex[m.index - 1] === "{" && tex[m.index + m[0].length] === "}" && ALONE.has(m[0].toLowerCase());
    for (const r of runs) if (LONG.test(r[0]) || (phrase && SHORT.test(r[0])) || alone) words.set(m.index + r.index, r[0]);
  }
  return words;
}
function texLex(tex) {                                    // -> tokens: {cmd}, {row} (\\), {sp}, {ch}: a character, or an italic word
  const out = [], words = italicWords(tex);
  for (let i = 0; i < tex.length;) {
    if (tex[i] === "\\") {
      const m = /^[A-Za-z]+/.exec(tex.slice(i + 1, i + 40));
      if (m) { out.push({ cmd: m[0] }); i += 1 + m[0].length; }
      else if (tex[i + 1] === "\\") { out.push({ row: true }); i += 2; }
      else { out.push({ cmd: tex[i + 1] ?? "" }); i += 2; }
      continue;
    }
    const ch = words.get(i) ?? String.fromCodePoint(tex.codePointAt(i));
    i += ch.length;
    if (/\s/.test(ch)) out.push({ sp: true });
    else if (!/[︀-️]/.test(ch)) out.push({ ch });   // (a sign's second width: nothing said)
  }
  return out;
}
export function texSpeak(tex) {                           // -> {words, unknown: [commands left out]}
  const T = texLex(tex), unknown = new Set();
  let i = 0;
  const skip = () => { while (T[i]?.sp) i++; };
  const pastKern = j => {                                  // (j: after a kern's command -> after its length, 0.13em, -0.115em: unsaid)
    while (T[j]?.sp) j++;
    while (T[j]?.ch && /^[-+.\d]$/.test(T[j].ch)) j++;
    for (let n = 0; n < 2 && T[j]?.ch && /^[a-z]$/.test(T[j].ch); n++) j++;
    return T[j]?.sp ? j + 1 : j;                           // (the one space ending a length, TeX's: no gap said in "cos\kern0.13em ec")
  };
  const at = c => { skip(); return T[i]?.ch === c; };
  const nest = items => items.map(x => ({ ...x, d: (x.d ?? 0) + 1 }));
  const word = w => ({ w });
  const raw = () => {                                      // a group's text as written: {…}, [optional], or one token
    skip();
    const open = T[i]?.ch === "{" ? "{" : T[i]?.ch === "[" ? "[" : null, close = open === "{" ? "}" : "]";
    if (!open) { const t = T[i++]; return t?.ch ?? (t?.cmd ? SAY[t.cmd] ?? "" : ""); }
    let depth = 0, s = "";
    for (i++; i < T.length; i++) {
      const t = T[i];
      if (t.ch === open) depth++;
      if (t.ch === close && !depth--) { i++; break; }
      if (KERNS.has(t.cmd)) { i = pastKern(i + 1) - 1; continue; }   // (a gap in a name as printed, "cos\kern0.13em ec": cosec)
      s += t.sp ? " " : t.ch ?? (t.cmd ? SAY[t.cmd] ?? (t.cmd.length === 1 ? t.cmd : "") : "");
    }
    return s;
  };
  const arg = () => {                                      // a group's items, or the next token's
    skip();
    if (T[i]?.ch !== "{") return i < T.length ? item() : [];
    i++;
    const out = seq(t => t.ch === "}");
    i++;
    return out;
  };
  const optional = () => { if (!at("[")) return null; i++; const out = seq(t => t.ch === "]"); i++; return out; };
  const delimiter = () => {                                // what \left, \right and \big set: said, but for "."
    skip();
    const t = T[i];
    if (!t) return [];
    i++;
    return t.ch ? (t.ch === "." ? [] : [word(t.ch)]) : SAY[t.cmd] != null ? [word(SAY[t.cmd])] : t.cmd === "langle" ? [word("⟨")] : t.cmd === "rangle" ? [word("⟩")] : [];
  };
  const env = name => {                                    // rows by \\, cells by &: a matrix's cells by commas, its rows by semicolons
    if (name === "array") raw();
    const rows = [[]];
    for (;;) {
      const cell = seq(t => t.ch === "&" || t.row || (t.cmd === "end"));
      if (cell.length) rows.at(-1).push(cell);
      const t = T[i];
      if (!t) break;
      i++;
      if (t.row) { optionalDimen(); rows.push([]); }
      else if (t.cmd === "end") { raw(); break; }
    }
    const grid = MATRICES.has(name);
    const said = rows.filter(r => r.length).map(r => r.flatMap((c, k) => k && grid ? [word(","), ...c] : c));
    return [...(/^[vV]matrix$/.test(name) ? [word("the determinant of")] : []), ...said.flatMap((r, k) => k ? [word(";"), ...r] : r)];
  };
  const optionalDimen = () => { if (at("[")) raw(); };
  const kern = () => { i = pastKern(i); };
  let op = false;                                          // (the last thing said an integral or a sum: its scripts are its limits)
  function item() {
    const t = T[i++];
    if (t.sp || t.row) return [];
    if (t.ch === "{" && T[i]?.ch === "}" && T[i + 1]?.ch === "^") {   // (a small slashed fraction, {}^{1}/_{2}, but not ΔH{}^{o}/ before a unit)
      const start = i;
      i += 2;
      const top = arg();
      if (at("/") && /^[_{]$/.test(T[i + 1]?.ch)) { i++; if (at("_")) i++; return [...nest(top), word("over"), ...nest(arg())]; }
      i = start;
    }
    if (t.ch === "{") { const out = seq(x => x.ch === "}"); i++; return out; }
    if (t.ch === "}" || t.ch === "&") return [];
    if (t.ch === "^" || t.ch === "_") {
      const was = op, x = arg();
      op = was;
      if (was) return [word(t.ch === "_" ? "from" : "to"), ...nest(x)].map(y => ({ ...y, lim: true }));
      if (t.ch === "_") return [word("sub"), ...nest(x)];
      const w = x.map(y => y.w).join(" ");
      return w === "degrees" || /^(prime ?)+$/.test(w) ? x : w === "2" ? [word("squared")] : w === "3" ? [word("cubed")] : [word("to the power"), ...nest(x)];
    }
    if (t.ch) {
      if (/\d/.test(t.ch)) return [{ w: t.ch, num: true }];
      if (t.ch === "·" || t.ch === ".") return [{ w: t.ch, dot: true }];
      return [word(CHARS[t.ch] ?? t.ch)];
    }
    const c = t.cmd;
    if (c === "cdot") return [{ w: "·", dot: true }];
    if (SILENT.has(c)) return [];
    if (DELIMITED.has(c)) return delimiter();
    if (KERNS.has(c)) { kern(); return []; }
    if (c === "raise" || c === "lower") { raw(); return arg(); }   // (moved up or down by its length, unsaid: a hand fix's \raise{0.225em}{…})
    if (c in DROPPED) { optional(); for (let k = 0; k < DROPPED[c]; k++) raw(); return []; }
    if (WORDS.has(c)) {
      let w = raw();
      // (a word whose last letter carries the script, \text{heigh}\mathrm{t}^{2}, but not a unit after a gap or a short unit)
      const last = WORDS.has(T[i]?.cmd) && /^\{([a-z])\}$/.exec(T.slice(i + 1, i + 4).map(x => x.ch).join(""))?.[1];
      if (last && (LONG.test(w) || SPLIT_UNITS.has(w + last))) { i++; w += raw(); }
      w = w.trim();
      return w ? [word(SAY[w] ?? w)] : [];
    }
    if (CONTENT.has(c)) { const x = arg(); op = x.at(-1)?.op || false; return x; }
    if (FRACS.has(c)) { const a = arg(), b = arg(); return [...nest(a), word("over"), ...nest(b)]; }
    if (c === "sqrt") {
      const n = optional(), x = arg(), k = n && n.map(y => y.w).join("");
      return [word(!n ? "the square root of" : /^\d+$/.test(k) && ORDINAL[+k] ? `the ${ORDINAL[+k]} root of` : `the ${k}th root of`), ...nest(x)];
    }
    if (c === "prescript") { const sup = arg(), sub = arg(), x = arg(); return [...(sup.length ? [word("pre-superscript"), ...nest(sup)] : []), ...(sub.length ? [word("pre-subscript"), ...nest(sub)] : []), ...x]; }
    if (c === "tallint" || c === "symint") { raw(); return [{ w: OPS.int, op: true }]; }
    if (c in OPS) return [{ w: OPS[c], op: true }];
    if (c in ACCENTS) {
      const x = arg(), [before, after] = ACCENTS[c];
      if (c === "dot" && x.length === 1 && x[0].num) return [x[0], word("recurring")];   // (a recurring decimal's digit: 12·3̇)
      return [...(before ? [word(before)] : []), ...nest(x), ...(after ? [word(after)] : [])];
    }
    if (c === "xrightarrow") { optional(); return [word("gives"), ...nest(arg())]; }
    if (c === "overset" || c === "stackrel" || c === "underset") { const a = arg(), b = arg(); return [...b, word("with"), ...nest(a), word(c === "underset" ? "under it" : "over it")]; }
    if (c === "begin") return env(raw().trim());
    if (c === "end") { raw(); return []; }
    if (SAY[c] != null) return [word(SAY[c])];
    unknown.add(c);
    return [];
  }
  function seq(stop) {
    const out = [];
    while (i < T.length && !stop(T[i])) {
      const before = op, x = item();
      if (x.length) op = x.at(-1).op || (before && x.every(y => y.lim)) || false;   // (a limit said: still the operator's)
      out.push(...x);
    }
    return out;
  }
  const items = seq(() => false);
  // a middle dot (or a point) between digits at its own level, or before one where nothing stands to multiply ("56(·7)"),
  // is a decimal point, else times; digits run together
  const out = [];
  items.forEach((x, k) => {
    const prev = items[k - 1], next = items[k + 1], d = x.d ?? 0;
    if (x.dot) {
      if (prev?.num && next?.num && (prev.d ?? 0) === d && (next.d ?? 0) === d) { out.at(-1).w += "."; out.at(-1).open = true; return; }
      if (next?.num && (next.d ?? 0) === d && /^([([]|equals)$/.test(prev?.w)) { out.push({ w: ".", num: true, open: true, d }); return; }
      out.push({ w: x.w === "·" ? "times" : "." });
      return;
    }
    if (x.num && out.at(-1)?.num && (out.at(-1).d ?? 0) === d && (prev?.num || out.at(-1).open)) { out.at(-1).w += x.w; out.at(-1).open = false; return; }
    out.push({ ...x });
  });
  return { words: out.map(x => x.w).join(" ").replace(/\s+([,;])/g, "$1").replace(/\s+/g, " ").trim(), unknown: [...unknown] };
}
export const texSpeech = tex => texSpeak(tex).words;

// a figure's words: its texts' runs, in reading order as stored, each formula said
export function figureWords(group) {
  const out = [];
  const walk = list => { for (const o of list || []) {
    if (o.t === "text") for (const p of o.paras || []) out.push(p.runs.map(r => "tex" in r ? ` ${texSpeech(r.tex)} ` : r.lb || r.br || r.tab ? " " : r.s || "").join(""));
    walk(o.children);
    for (const c of o.cells || []) walk(c.children);
  } };
  walk(group.children);
  return out.join(" ").replace(/[\uFE00-\uFE0F]/g, "").replace(/\s+/g, " ").trim();
}

export const speech = { formula: texSpeech, figure: group => { const w = figureWords(group); return w ? `Figure: ${w}` : "Figure"; } };
