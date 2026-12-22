// What the calculator works out (calculator.js draws it): a calculation as it was typed, in a Casio's order of working, to
// an answer kept exactly while it can be. A row is a list of what was typed: a sign, a digit or a function's name as a
// string ("7", "+", "sin("), or what is written in two dimensions, {t, s: [its rows]}: frac [over, under], mixed [whole,
// over, under], root [x], nroot [n, x], pow [n], log [base, x], e10 [n]. Typed in one line, these are signs instead: "⌟"
// between a fraction's parts, "√(", "ˣ√(" after n, "^(", and "⏨" for ×10 with its power after it.
//   CM.work(row, {ans, vars, unit: "D" | "R" | "G"}) -> {v, brackets}; throws {error, row, i}: its name, and where the cursor goes
//   CM.show(v, {decimal, format: "Fix 3", "Sci 3", "Norm 1" or "Norm 2", mixed, line: no roots or π}) -> the answer as a row; CM.text(row) -> it in one line; CM.open(row, i), CM.termEnd(row, i): where a term starts and ends
//   CM.keep(v), CM.kept(o): a value as JSON
// A value is {x: its number, e: exactly, or null, dms: in degrees, minutes and seconds, typed: "." if a decimal went into it,
// else "⌟" if a fraction did}. Exactly is {p, t}: π to the power p
// times the sum of t's terms, each [n, a, b] for (a/b)√n, all BigInt.

const CM = (() => {
  const fail = (error, row, i) => { throw { error, row, i }; };
  const MATHS = "Math ERROR", SYNTAX = "Syntax ERROR";
  const abs = n => n < 0n ? -n : n, gcd = (a, b) => { while (b) [a, b] = [b, a % b]; return abs(a); };
  const LONG = 10n ** 110n;                                // an exact value's largest part: past it, its number alone is kept

  // ---------- exact values ----------
  const sum = (terms, p = 0) => {                          // like roots put together -> exact, or null: too long to keep
    const by = new Map();
    for (const [n, a, b] of terms) { const [c, d] = by.get(n) || [0n, 1n]; by.set(n, [c * b + a * d, b * d]); }
    const t = [];
    for (let [n, [a, b]] of by) {
      if (!a) continue;
      const g = gcd(a, b) * (b < 0n ? -1n : 1n);
      [a, b] = [a / g, b / g];
      if (abs(a) > LONG || b > LONG || n > LONG) return null;
      t.push([n, a, b]);
    }
    t.sort((u, v) => u[0] === 1n ? -1 : v[0] === 1n ? 1 : u[0] > v[0] ? -1 : 1);   // (as a Casio puts them: a whole number, then the larger root)
    return t.length > 4 ? null : { p: t.length ? p : 0, t };
  };
  const ratio = (a, b = 1n) => sum([[1n, a, b]]);
  const isRatio = e => !!e && !e.p && (!e.t.length || e.t.length === 1 && e.t[0][0] === 1n);
  const parts = e => e.t.length ? [e.t[0][1], e.t[0][2]] : [0n, 1n];   // (a ratio's)
  const number = e => e.t.reduce((s, [n, a, b]) => s + Number(a) / Number(b) * Math.sqrt(Number(n)), 0) * Math.PI ** e.p;
  const times = (u, v) => sum(u.t.flatMap(([n, a, b]) => v.t.map(([m, c, d]) => { const g = gcd(n, m); return [n / g * (m / g), a * c * g, b * d]; })), u.p + v.p);
  const plus = (u, v) => !u.t.length ? v : !v.t.length ? u : u.p === v.p ? sum([...u.t, ...v.t], u.p) : null;
  const over = e => {                                      // 1 / e: a sum of two roots multiplied out by their difference
    const [u, v] = e.t;
    if (e.t.length === 1) return sum([[u[0], u[2], u[1] * u[0]]], -e.p);
    if (e.t.length !== 2) return null;
    const other = { p: 0, t: [u, [v[0], -v[1], v[2]]] }, under = times({ p: 0, t: e.t }, other);
    if (!isRatio(under)) return null;
    const [a, b] = parts(under), r = times(other, ratio(b, a));
    return r && { p: -e.p, t: r.t };
  };
  const whole = v => isRatio(v.e) && parts(v.e)[1] === 1n ? parts(v.e)[0] : null;
  const nth = (n, k) => {                                  // n's whole kth root, or null
    if (n < 2n) return n;
    let r = BigInt(Math.round(Number(n) ** (1 / k)));
    if (k === 2) for (let last = 0n, step; (step = (r + n / r) / 2n) !== r && step !== last; r = step) last = r;
    for (const c of [r, r - 1n, r + 1n]) if (c > 0n && c ** BigInt(k) === n) return c;
    return null;
  };
  const root = (a, b) => {                                 // √(a/b)
    const r = nth(a, 2), s = nth(b, 2);
    if (r != null && s != null) return ratio(r, s);
    let n = a * b, out = 1n;
    if (n > 10n ** 14n) return null;
    let m = Number(n);
    for (let p = 2; p * p * p <= m; p++) while (m % (p * p) === 0) { m /= p * p; out *= BigInt(p); }
    const q = Math.round(Math.sqrt(m));
    if (q * q === m) { m = 1; out *= BigInt(q); }
    return sum([[BigInt(m), out, b]]);
  };

  // ---------- values ----------
  // A number that isn't known exactly, made exact where it is a whole number or a simple fraction but for rounding (log 8 ÷
  // log 2). π: a simple part of π too (an angle in radians)
  function near(x) {
    const size = Math.abs(x);
    if (!size || size >= 1e10) return null;
    for (let b = 1, h0 = 1, h1 = Math.floor(size), k0 = 0, k1 = 1, r = size - h1; ; ) {   // (its continued fraction)
      if (h1 && Math.abs(h1 / k1 - size) <= 2e-15 * size) return ratio(BigInt(x < 0 ? -h1 : h1), BigInt(k1));
      if (r < 1e-12) return null;
      b = Math.floor(1 / r); r = 1 / r - b;
      [h0, h1, k0, k1] = [h1, b * h1 + h0, k1, b * k1 + k0];
      if (k1 > 100) return null;
    }
  }
  function val(x, e = null) {
    if (e) x = number(e);
    if (!(Math.abs(x) < 1e100)) throw MATHS;
    if (Math.abs(x) < 1e-99) return { x: 0, e: ratio(0n) };
    return { x, e: e || near(x) };
  }
  const angle = x => { const e = near(x / Math.PI); return e ? val(0, { ...e, p: 1 }) : val(x); };
  const int = n => val(0, ratio(BigInt(n)));
  const neg = v => ({ ...v, x: -v.x, e: v.e && { p: v.e.p, t: v.e.t.map(([n, a, b]) => [n, -a, b]) } });
  function add(u, v) {
    const e = u.e && v.e && plus(u.e, v.e), x = u.x + v.x;
    const r = e ? val(0, e) : Math.abs(x) < 4e-15 * Math.max(Math.abs(u.x), Math.abs(v.x)) ? int(0) : val(x);   // (rounding alone left)
    return u.dms || v.dms ? { ...r, dms: true } : r;
  }
  function mul(u, v) {
    const r = val(u.x * v.x, u.e && v.e && times(u.e, v.e));
    return !!u.dms !== !!v.dms ? { ...r, dms: true } : r;
  }
  function div(u, v) {
    if (!v.x) throw MATHS;
    const e = u.e && v.e && over(v.e), r = val(u.x / v.x, e && times(u.e, e));
    return u.dms && !v.dms ? { ...r, dms: true } : r;
  }
  function sqrt(v) {
    if (v.x < 0) throw MATHS;
    return val(Math.sqrt(v.x), isRatio(v.e) ? root(...parts(v.e)) : null);
  }
  function pow(u, v) {
    const n = whole(v), small = n != null && abs(n) <= 400n;
    if (!u.x) { if (v.x > 0) return int(0); throw MATHS; }
    if (small && u.e) {                                    // (by whole numbers: exactly, while it is short enough)
      let e = ratio(1n), of = n < 0n ? over(u.e) : u.e;
      for (let k = abs(n); k && e && of; k >>= 1n) { if (k & 1n) e = times(e, of); if (k > 1n) of = times(of, of); }
      if (e && of) return val(0, e);
    }
    if (n != null) return val(u.x ** Number(n));
    if (isRatio(v.e)) {
      const [p, q] = parts(v.e), k = Number(q);
      if (u.x < 0 && !(q & 1n)) throw MATHS;
      const b = k <= 400 && abs(p) <= 400n && isRatio(u.e) ? pow(u, int(p)) : null;
      if (b && k === 2) return sqrt(b);
      if (isRatio(b?.e)) {
        const [c, d] = parts(b.e), r = nth(abs(c), k), s = nth(d, k);
        if (r != null && s != null) return val(0, ratio(c < 0n ? -r : r, s));
      }
      if (u.x < 0) return val((p & 1n ? -1 : 1) * (-u.x) ** v.x);
    }
    if (u.x < 0) throw MATHS;
    return val(u.x ** v.x);
  }

  const mix = (a, b, c) => { const part = div(b, c); return add(a, a.x < 0 ? neg(part) : part); };   // a b/c

  // ---------- angles ----------
  const R = (a, b = 1n) => [1n, a, b], S = (n, a, b) => [n, a, b];
  const SIN = [[], [S(6n, 1n, 4n), S(2n, -1n, 4n)], [R(1n, 2n)], [S(2n, 1n, 2n)], [S(3n, 1n, 2n)], [S(6n, 1n, 4n), S(2n, 1n, 4n)], [R(1n)]];   // of 0°, 15°… 90°
  const LIMIT = { D: 9e9, R: 157079632.7, G: 1e10 }, FULL = { D: 180, R: Math.PI, G: 200 };
  function degrees(v, unit) {                              // the angle in degrees, exactly, or null
    if (unit === "R") return !v.x ? ratio(0n) : v.e?.p === 1 && v.e.t.length === 1 && v.e.t[0][0] === 1n ? ratio(v.e.t[0][1] * 180n, v.e.t[0][2]) : null;
    return !isRatio(v.e) ? null : unit === "G" ? times(v.e, ratio(9n, 10n)) : v.e;
  }
  function sine(v, unit, turn = 0n) {                      // sin(v + turn), turn in degrees
    if (Math.abs(v.x) >= LIMIT[unit]) throw MATHS;
    const e = degrees(v, unit);
    if (!e) return val((turn ? Math.cos : Math.sin)(v.x * Math.PI / FULL[unit]));
    let [a, b] = parts(e);
    a = ((a + turn * b) % (360n * b) + 360n * b) % (360n * b);
    let sign = 1n;
    if (a > 180n * b) { a = 360n * b - a; sign = -1n; }
    if (a > 90n * b) a = 180n * b - a;
    if (a % (15n * b) === 0n) return val(0, sum(SIN[Number(a / (15n * b))].map(([n, c, d]) => [n, c * sign, d])));
    const d = Number(a) / Number(b);
    return val(Number(sign) * (d > 45 ? Math.cos((90 - d) * Math.PI / 180) : Math.sin(d * Math.PI / 180)));
  }
  const tangent = (v, unit) => {
    if (degrees(v, unit)) return div(sine(v, unit), sine(v, unit, 90n));
    if (Math.abs(v.x) >= LIMIT[unit]) throw MATHS;
    return val(Math.tan(v.x * Math.PI / FULL[unit]));
  };
  const back = fn => (v, unit) => {                        // an inverse, its angle in the unit
    const x = fn(v.x);
    if (Number.isNaN(x)) throw MATHS;
    return unit === "R" ? angle(x) : val(x * FULL[unit] / Math.PI);
  };
  const ln = v => { if (v.x <= 0) throw MATHS; return Math.log(v.x); };
  function log(v, base) {
    if (!base) return ln(v), val(Math.log10(v.x));
    if (base.x === 1) throw MATHS;
    return base.x === 2 ? (ln(v), val(Math.log2(v.x))) : val(ln(v) / ln(base));
  }
  const FNS = { "sin(": sine, "cos(": (v, unit) => sine(v, unit, 90n), "tan(": tangent, "sin⁻¹(": back(Math.asin), "cos⁻¹(": back(Math.acos), "tan⁻¹(": back(Math.atan),
    "ln(": v => val(ln(v)), "log(": log, "√(": sqrt };

  // ---------- a row, worked out ----------
  // Its order: what is in brackets, a function; then what comes after a value (², a power, ×10□, °); a minus sign; a
  // multiplication whose sign is left out; × and ÷; + and −
  const DIGIT = /^[\d.]$/, SIGNS = new Set(["+", "−", "×", "÷", "-", ")", ",", "=", "²", "⁻¹", "°", "⌟", "^(", "ˣ√(", "⏨"]);
  const starts = k => k != null && (typeof k === "string" ? !SIGNS.has(k) : k.t !== "pow" && k.t !== "e10");
  function work(row, given) {
    let typed;
    const uses = k => { if (k && typed !== ".") typed = k; };
    const brackets = [];                                   // [row, from, to]: what a Casio puts brackets round as it works it out
    const at = (row, i, fn) => { try { return fn(); } catch (err) { if (err === MATHS || err === SYNTAX) fail(err, row, i); throw err; } };
    const slot = r => {
      if (!r.length) fail(SYNTAX, r, 0);
      const s = { row: r, i: 0 }, v = total(s);
      if (s.i < r.length) fail(SYNTAX, r, s.i + 1);
      return v;
    };
    const slots = k => k.s.map(slot);
    const closed = (s, v) => { if (s.row[s.i] === ")") s.i++; else if (s.i < s.row.length) fail(SYNTAX, s.row, s.i + 1); return v; };
    function total(s) {
      const mark = { tens: [], signs: 0 };
      let v = product(s, mark);
      for (let k; (k = s.row[s.i]) === "+" || k === "−"; ) {
        s.i++; mark.signs++;
        const u = product(s, mark);
        v = at(s.row, s.i, () => add(v, k === "+" ? u : neg(u)));
      }
      if (mark.signs) for (const [from, to] of mark.tens) brackets.push([s.row, from, to]);
      return v;
    }
    function product(s, mark) {
      let v = joined(s, mark);
      for (let k; (k = s.row[s.i]) === "×" || k === "÷"; ) {
        s.i++; mark.signs++;
        const from = s.i, n = { count: 0 }, u = joined(s, mark, n);
        if (k === "÷" && n.count > 1) brackets.push([s.row, from, s.i]);
        v = at(s.row, s.i, () => k === "×" ? mul(v, u) : div(v, u));
      }
      return v;
    }
    function joined(s, mark, n = { count: 0 }) {           // 2π, 3sin(…): the sign left out
      let v = signed(s, mark);
      for (n.count = 1; starts(s.row[s.i]); n.count++) { const u = inLine(s, mark); v = at(s.row, s.i, () => mul(v, u)); }
      return v;
    }
    function signed(s, mark, of = inLine) {
      const k = s.row[s.i];
      if (k !== "−" && k !== "-") return of(s, mark);
      s.i++;
      return neg(signed(s, mark, of));
    }
    function inLine(s, mark) {                             // 1⌟2, or 1⌟1⌟2
      const of = [after(s, mark)];
      while (s.row[s.i] === "⌟" && of.length < 3) { s.i++; mark.signs++; of.push(signed(s, mark, after)); }
      return of.length === 1 ? of[0] : (uses("⌟"), at(s.row, s.i, () => of.length === 2 ? div(...of) : mix(...of)));
    }
    function after(s, mark) {
      const from = s.i;
      let v = one(s);
      for (;;) {
        const k = s.row[s.i];
        if (k === "²") s.i++, v = at(s.row, s.i, () => pow(v, int(2)));
        else if (k === "⁻¹") s.i++, v = at(s.row, s.i, () => div(int(1), v));
        else if (k?.t === "pow") { const n = slot(k.s[0]); s.i++; v = at(s.row, s.i, () => pow(v, n)); }
        else if (k === "^(") { s.i++; const n = closed(s, total(s)); v = at(s.row, s.i, () => pow(v, n)); }
        else if (k === "ˣ√(") { s.i++; const u = closed(s, total(s)); v = at(s.row, s.i, () => pow(u, div(int(1), v))); }
        else if (k?.t === "e10" || k === "⏨") {
          s.i++;
          const n = whole(k.t ? slot(k.s[0]) : signed(s, mark, one));
          v = at(s.row, s.i, () => { if (n == null || abs(n) > 99n) throw MATHS; return mul(v, pow(int(10), int(n))); });
          mark.tens.push([from, s.i]);
        } else if (k === "°") {
          s.i++;
          for (const under of [60, 3600]) {                // (minutes and seconds after it, each with its own sign)
            let end = s.i;
            while (DIGIT.test(s.row[end])) end++;
            if (end === s.i || s.row[end] !== "°") break;
            const u = one(s);
            s.i++;
            v = at(s.row, s.i, () => add(v, div(u, int(under))));
          }
          v = { ...v, dms: true };
        } else return v;
      }
    }
    function one(s) {
      const { row } = s, k = row[s.i++];
      if (DIGIT.test(k)) {
        let n = k;
        while (DIGIT.test(row[s.i])) n += row[s.i++];
        const [, a, b = ""] = /^(\d*)\.?(\d*)$/.exec(n) || fail(SYNTAX, row, s.i);
        if (!a && !b) fail(SYNTAX, row, s.i);
        if (n.includes(".")) uses(".");
        return at(row, s.i, () => val(+n, ratio(BigInt(a + b), 10n ** BigInt(b.length))));
      }
      if (k === "π") return val(0, { p: 1, t: [R(1n)] });
      if (k === "e") return { x: Math.E, e: null };
      if (k === "Ans") return uses(given.ans.typed), given.ans;
      if (/^[A-Fxyz]$/.test(k)) return given.vars?.[k] || int(0);
      if (k === "(" || FNS[k]) {
        let u = null, v = total(s);
        if (k === "log(" && row[s.i] === ",") { s.i++; u = v; v = total(s); }
        closed(s);
        return k === "(" ? v : at(row, s.i, () => k === "log(" ? log(v, u) : FNS[k](v, given.unit));
      }
      if (k?.t === "log" || k?.t === "nroot" || k?.t === "frac" || k?.t === "mixed" || k?.t === "root") {
        const [a, b, c] = slots(k);
        if (k.t === "frac" || k.t === "mixed") uses("⌟");
        return at(row, s.i, () => {
          if (k.t === "root") return sqrt(a);
          if (k.t === "frac") return div(a, b);
          if (k.t === "log") return log(b, a);
          if (k.t === "nroot") return pow(b, div(int(1), a));
          return mix(a, b, c);
        });
      }
      return fail(SYNTAX, row, Math.min(s.i, row.length));
    }
    const v = slot(row);
    return { v: { ...v, typed }, brackets };
  }

  // ---------- an answer, written ----------
  const sign = (neg, row) => neg ? ["-", ...row] : row;
  function decimal(x, format = "Norm 2") {                 // to ten digits at most, a half rounded up
    const [kind, places] = format.split(" "), n = +places, norm = kind === "Norm";
    if (!x && norm) return ["0"];
    let [m, e] = Math.abs(x).toExponential(14).split("e");
    e = +e;
    const long = e >= 10, most = kind === "Sci" ? n : norm ? 10 : Math.min(10, (long ? 0 : e) + 1 + n), cut = 10n ** BigInt(15 - Math.max(0, most)), after = most < 0 ? n : most - 1 - e;
    let d = most < 0 ? "0" : String((BigInt(m.replace(".", "")) + cut / 2n) / cut).padEnd(kind === "Sci" ? n : 0, "0");
    if (d.length > Math.max(0, most)) e++;                 // (rounded up to the next power of ten: 9.99 to 10.0)
    if (norm) d = d.replace(/0+$/, "");
    const point = (d, at) => d.length > at ? `${d.slice(0, at)}.${d.slice(at)}` : d;
    if (kind === "Sci" || e >= 10 || norm && e < (n === 1 ? -2 : -9))
      return sign(x < 0, [...point(d.slice(0, Math.max(1, most)), 1), { t: "e10", s: [sign(e < 0, [...String(Math.abs(e))])] }]);
    if (kind === "Fix") { d = d.padStart(after + 1, "0"); return sign(x < 0 && +d > 0, [...point(d, d.length - after)]); }
    return sign(x < 0, [...(e < 0 ? `0.${"0".repeat(-e - 1)}${d}` : point(d.padEnd(e + 1, "0"), e + 1))]);
  }
  function sixtieths(x) {
    if (Math.abs(x) >= 1e7) return decimal(x);
    const n = Math.round(Math.abs(x) * 360000), d = n / 100;   // (seconds, to two places)
    return sign(x < 0, [...`${Math.floor(d / 3600)}`, "°", ...`${Math.floor(d / 60) % 60}`, "′", ...String(+(d % 60).toFixed(2)), "″"]);
  }
  const digits = n => [...String(abs(n))];
  function fraction(a, b, mixed) {                                // a whole number or a fraction, or null: too long for the screen
    const n = abs(a), w = n / b;
    if (b === 1n) return n < 10n ** 10n ? sign(a < 0n, digits(n)) : null;
    if (`${w || ""}${n % b}${b}`.length + (w ? 2 : 1) > 10) return null;   // (counted as a mixed number)
    return sign(a < 0n, [w && mixed ? { t: "mixed", s: [digits(w), digits(n % b), digits(b)] } : { t: "frac", s: [digits(n), digits(b)] }]);
  }
  function exact({ e, x }, { mixed, line, format = "Norm" }) {
    if (!e || line && !isRatio(e)) return null;
    if (isRatio(e)) return parts(e)[1] === 1n && !format.startsWith("Norm") ? null : fraction(...parts(e), mixed);
    const b = e.t.reduce((m, t) => m * t[2] / gcd(m, t[2]), 1n);
    if (e.p === 1 && e.t.length === 1 && e.t[0][0] === 1n) {
      if (Math.abs(x) >= 1e6) return null;
      const [, a] = e.t[0], f = fraction(a, b);
      return f && [...(b === 1n && abs(a) === 1n ? sign(a < 0n, []) : f), "π"];
    }
    if (e.p || e.t.length > 2 || b >= 100n || e.t.some(([n, a, c]) => n >= 1000n || abs(a) >= 100n || c >= 100n)) return null;
    const minus = e.t.length === 1 && b > 1n && e.t[0][1] < 0n;   // (before the whole fraction)
    const top = e.t.flatMap(([n, a, c], i) => {
      a = a * (b / c) * (minus ? -1n : 1n);
      return [...(a < 0n ? [i ? "−" : "-"] : i ? ["+"] : []), ...(n > 1n && abs(a) === 1n ? [] : digits(a)), ...(n > 1n ? [{ t: "root", s: [digits(n)] }] : [])];
    });
    return b === 1n ? top : sign(minus, [{ t: "frac", s: [top, digits(b)] }]);
  }
  const show = (v, how = {}) => (how.decimal ? null : v.dms ? sixtieths(v.x) : exact(v, how)) || decimal(v.x, how.format);
  const text = row => row.map((k, i) => {
    if (typeof k === "string") return { "−": "-", "⏨": "×10^" }[k] ?? k;
    const [a, b, c] = k.s.map(r => { const t = text(r); return /^(-?[\d.]+|√[\d.]+|[a-zA-Zπ])$/.test(t) ? t : `(${t})`; });
    if (k.t === "frac") return row.length > 1 && (i || row.length > i + 1) && !(i === 1 && row.length === 2 && row[0] === "-") ? `(${a}/${b})` : `${a}/${b}`;
    return { mixed: () => `(${a} ${b}/${c})`, root: () => `√${a}`, nroot: () => `${a}√${b}`, pow: () => `^${a}`, log: () => `log${a}(${text(k.s[1])})`, e10: () => `×10^${a}` }[k.t]();
  }).join("");

  // ---------- the terms of a row ----------
  const opens = k => typeof k === "string" && k.endsWith("(");
  function open(row, i) {                                  // where what comes before i starts, back to a sign: what a fraction's key puts over its line
    for (let deep = 0; i > 0; i--) {
      const k = row[i - 1];
      if (k === ")") deep++;
      else if (opens(k)) { if (!deep) break; deep--; }
      else if (!deep && ["+", "−", "×", "÷", "-", ",", "="].includes(k)) break;
    }
    return i;
  }
  function termEnd(row, i) {                               // where the number, function or thing that starts at i ends
    const from = i;
    if (opens(row[i])) for (let deep = 0; i < row.length; ) { const k = row[i++]; if (opens(k)) deep++; else if (k === ")" && !--deep) break; }
    else if (DIGIT.test(row[i])) while (DIGIT.test(row[i])) i++;
    else if (starts(row[i])) i++;
    while (i > from && ["²", "⁻¹", "°"].includes(row[i]) || i > from && row[i]?.t === "pow") i++;
    return i;
  }
  const keep = ({ x, e, dms, typed }) => ({ x, dms, typed, e: e && { p: e.p, t: e.t.map(t => t.map(String)) } });
  const kept = o => { try { return { x: +o.x, dms: o.dms, typed: o.typed, e: o.e && { p: o.e.p, t: o.e.t.map(t => t.map(BigInt)) } }; } catch { return int(0); } };
  return { work, show, text, open, termEnd, keep, kept };
})();
