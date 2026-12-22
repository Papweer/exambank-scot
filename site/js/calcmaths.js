// What the calculator works out (calculator.js draws it): a calculation as it was typed, in a Casio's order of working, to
// an answer kept exactly while it can be. A row is a list of what was typed: a sign, a digit or a function's name as a
// string ("7", "+", "sin("), or what is written in two dimensions, {t, s: [its rows]}: frac [over, under], mixed [whole,
// over, under], root [x], nroot [n, x], pow [n], log [base, x], e10 [n], abs [x], rec [a decimal's recurring digits], and of x: diff
// [f, where], int [f, from, to], sum [f, from, to]. Typed in one line, these are signs instead: "⌟" between a fraction's parts,
// "√(", "ˣ√(" after n, "^(", "⏨" for ×10 with its power after it, "Abs(", "d/dx(", "∫(" and "Σ(". "deg", "rad" and "gra" are an
// angle's unit after it, "#c" is the constant c (CM.CONSTANTS), "cm▸in" a conversion of what is before it (CM.UNITS).
//   CM.work(row, {ans, vars: {A: a value}, fns: {f: a row}, unit: "D" | "R" | "G", format}) -> {v, brackets}; throws {error, row, i}: its name, and where the cursor goes
//   CM.show(v, {as: one of CM.ways(v), else as it best is, format: "Fix 3", "Sci 3", "Norm 1" or "Norm 2", mixed, line: no roots or π}) -> the answer as a row
//   CM.text(row) -> it in one line; CM.open(row, i), CM.termEnd(row, i): where a term starts and ends; CM.keep(v), CM.kept(o): a value as JSON
// A value is {x: its number, e: exactly, or null, dms: in degrees, minutes and seconds, typed: "." if a decimal went into it,
// else "⌟" if a fraction did, pair: [its name, the other's, the other], for coordinates}. Exactly is {p, t}: π to the power p
// times the sum of t's terms, each [n, a, b] for (a/b)√n, all BigInt.

const CM = (() => {
  const fail = (error, row, i) => { throw { error, row, i }; };
  const MATHS = "Math ERROR", SYNTAX = "Syntax ERROR", LATE = "Time Out";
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
  function near(x, off = 2e-15) {
    const size = Math.abs(x);
    if (!size || size >= 1e10) return null;
    for (let b = 1, h0 = 1, h1 = Math.floor(size), k0 = 0, k1 = 1, r = size - h1; ; ) {   // (its continued fraction)
      if (h1 && Math.abs(h1 / k1 - size) <= off * size) return ratio(BigInt(x < 0 ? -h1 : h1), BigInt(k1));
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
  const neg = v => ({ ...v, pair: undefined, x: -v.x, e: v.e && { p: v.e.p, t: v.e.t.map(([n, a, b]) => [n, -a, b]) } });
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
  const HALF = { D: ratio(180n), R: { p: 1, t: [R(1n)] }, G: ratio(200n) };   // (half a turn)
  const turned = (v, of, unit) => mul(v, div(val(0, HALF[unit]), val(0, HALF[of])));
  function polar(x, y, unit) {
    const a = Math.atan2(y.x || 0, x.x);                   // (never -0, which is -180°)
    return { ...sqrt(add(pow(x, int(2)), pow(y, int(2)))), pair: ["r", "θ", unit === "R" ? angle(a) : val(a * FULL[unit] / Math.PI)] };
  }
  const ln = v => { if (v.x <= 0) throw MATHS; return Math.log(v.x); };
  function log(v, base) {
    if (!base) return ln(v), val(Math.log10(v.x));
    if (base.x === 1) throw MATHS;
    return base.x === 2 ? (ln(v), val(Math.log2(v.x))) : val(ln(v) / ln(base));
  }
  // ---------- whole numbers, and by chance ----------
  const wholes = (...of) => of.map(v => { const n = whole(v); if (n == null || abs(n) >= 10n ** 10n) throw MATHS; return n; });
  const exactly = (a, b) => val(0, ratio(a, b));
  function factorial(v) {
    const [n] = wholes(v);
    if (n < 0n || n > 69n) throw MATHS;
    let of = 1n;
    for (let i = 2n; i <= n; i++) of *= i;
    return exactly(of);
  }
  function chosen(k, u, v) {                               // nPr, nCr
    const [n, r] = wholes(u, v), most = k === "nCr" && n - r < r ? n - r : r;
    if (r < 0n || r > n) throw MATHS;
    let top = 1n, under = 1n;
    for (let i = 0n; i < most; i++) { top *= n - i; if (k === "nCr") under *= i + 1n; if (top >= 10n ** 100n) throw MATHS; }
    return exactly(top, under);
  }
  function lcm(u, v) {
    const [a, b] = wholes(u, v);
    if (a < 0n || b < 0n) throw MATHS;
    return exactly(a && b ? a * b / gcd(a, b) : 0n);
  }
  function chance(u, v) {
    const [a, b] = wholes(u, v), n = Number(b - a);
    if (n <= 0 || n >= 1e10) throw MATHS;
    return exactly(a + BigInt(Math.floor(Math.random() * (n + 1))));
  }

  // ---------- of x ----------
  // f: (a value of x) -> a value. Found with numbers, so right to about 11 digits: a simple fraction that close is taken for it
  const about = x => val(x, near(x, 1e-11));
  function slope(f, a) {                                   // Ridders' method: over smaller and smaller steps, carried on to none
    let step = Math.max(Math.abs(a.x), 1) * .05, best = 0, off = Infinity, most = Math.abs(f(a).x), last = [];
    const first = step, of = x => { const y = f({ x, e: null }).x; most = Math.max(most, Math.abs(y)); return y; };
    for (let n = 0, tries = 0; n < 14 && tries < 60; tries++, step /= 2) {
      const from = a.x - step, to = a.x + step, row = [];
      try { row.push((of(to) - of(from)) / (to - from)); } catch (err) { if (n || err.error !== MATHS) throw err; continue; }   // (off the end of the function)
      for (let i = 0; i < n; i++) {
        row.push(row[i] + (row[i] - last[i]) / (4 ** (i + 1) - 1));
        const e = Math.max(Math.abs(row[i + 1] - row[i]), Math.abs(row[i + 1] - last[i]));
        if (e <= off) [off, best] = [e, row[i + 1]];
      }
      if (n && Math.abs(row[n] - last[n - 1]) >= 2 * off && off < 1e-9 * Math.abs(best)) break;
      last = row; n++;
    }
    const least = 1e-12 * most / first;
    if (off > Math.max(1e-6 * Math.abs(best), least)) throw off === Infinity ? MATHS : LATE;
    return Math.abs(best) <= least ? int(0) : about(best);
  }
  // Gauss and Kronrod's 7 and 15 points: [how far from the middle, its weight of the 15, of the 7]
  const POINTS = [[0, .209482141084727828, .417959183673469388], [.207784955007898468, .204432940075298892], [.405845151377397167, .190350578064785410, .381830050505118945], [.586087235467691130, .169004726639267903],
    [.741531185599394440, .140653259715525919, .279705391489276668], [.864864423359769073, .104790010322250184], [.949107912342758525, .063092092629978553, .129484966168869693], [.991455371120812640, .022935322010529225]];
  function area(f, a, b, off = 1e-10) {                    // the part furthest out halved until the whole is near enough
    const part = (from, to) => {
      const mid = (from + to) / 2, half = (to - from) / 2;
      let v = 0, rough = 0, size = 0;
      for (const [x, w, g = 0] of POINTS) for (const at of x ? [mid - half * x, mid + half * x] : [mid]) { const y = f({ x: at, e: null }).x; v += w * y; rough += g * y; size += w * Math.abs(y); }
      return { from, mid, to, v: v * half, size: Math.abs(size * half), off: Math.abs((v - rough) * half) };
    };
    const all = [part(a.x, b.x)], of = k => all.reduce((s, p) => s + p[k], 0);
    while (of("off") > off * of("size")) {
      if (all.length > 300) throw LATE;
      const worst = all.reduce((i, p, j) => p.off > all[i].off ? j : i, 0), { from, mid, to } = all[worst];
      all.splice(worst, 1, part(from, mid), part(mid, to));
    }
    return Math.abs(of("v")) <= 1e-12 * of("size") ? int(0) : about(of("v"));
  }
  function series(f, a, b) {
    const [from, to] = wholes(a, b);
    if (from > to) throw MATHS;
    let v = int(0);
    for (let n = from; n <= to; n++) v = add(v, f(int(n)));
    return v;
  }
  const OF_X = { diff: [slope, 1], int: [area, 2], sum: [series, 2], "d/dx(": [slope, 1, 2], "∫(": [area, 2, 3], "Σ(": [series, 2] };   // how many follow f, at least and at most

  // ---------- functions, constants and conversions ----------
  // (its values, {unit, format}); how many it takes, where that isn't one
  const angled = fn => ([v], { unit }) => fn(v, unit), of = fn => ([v]) => val(fn(v.x)), two = fn => Object.assign(fn, { takes: [2, 2] });
  const FNS = { "sin(": angled(sine), "cos(": angled((v, unit) => sine(v, unit, 90n)), "tan(": angled(tangent), "sin⁻¹(": angled(back(Math.asin)), "cos⁻¹(": angled(back(Math.acos)), "tan⁻¹(": angled(back(Math.atan)),
    "sinh(": of(Math.sinh), "cosh(": of(Math.cosh), "tanh(": of(Math.tanh), "sinh⁻¹(": of(Math.asinh), "cosh⁻¹(": of(Math.acosh), "tanh⁻¹(": of(Math.atanh),
    "ln(": ([v]) => val(ln(v)), "log(": Object.assign(([a, b]) => b ? log(b, a) : log(a), { takes: [1, 2] }), "√(": ([v]) => sqrt(v),
    "Abs(": ([v]) => v.x < 0 ? neg(v) : v, "Rnd(": ([v], { format }) => work(decimal(v.x, format), {}).v, "GCD(": two(of => exactly(gcd(...wholes(...of)))), "LCM(": two(of => lcm(...of)), "RanInt#(": two(of => chance(...of)),
    "Pol(": two(([x, y], { unit }) => polar(x, y, unit)), "Rec(": two(([r, a], { unit }) => ({ ...mul(r, sine(a, unit, 90n)), pair: ["x", "y", mul(r, sine(a, unit))] })) };
  // CODATA 2022's. A name's subscript follows its _
  const CONSTANTS = [
    ["Universal", { h: 6.62607015e-34, ħ: 1.0545718176461565e-34, c: 299792458, ε_0: 8.8541878188e-12, μ_0: 1.25663706127e-6, Z_0: 376.730313412, G: 6.6743e-11, l_P: 1.616255e-35, t_P: 5.391247e-44 }],
    ["Electromagnetic", { μ_N: 5.0507837393e-27, μ_B: 9.2740100657e-24, e: 1.602176634e-19, Φ_0: 2.0678338484619295e-15, G_0: 7.748091729863649e-5, K_J: 483597848416983.6, R_K: 25812.80745930451 }],
    ["Atomic & Nuclear", { m_p: 1.67262192595e-27, m_n: 1.67492750056e-27, m_e: 9.1093837139e-31, m_μ: 1.883531627e-28, a_0: 5.29177210544e-11, α: 7.2973525643e-3, r_e: 2.8179403205e-15, λ_C: 2.42631023538e-12, γ_p: 2.6752218708e8,
      λ_Cp: 1.3214098536e-15, λ_Cn: 1.31959090382e-15, "R_∞": 10973731.568157, μ_p: 1.41060679545e-26, μ_e: -9.2847646917e-24, μ_n: -9.6623653e-27, μ_μ: -4.4904483e-26, m_τ: 3.16754e-27 }],
    ["Physico-Chemical", { m_u: 1.66053906892e-27, F: 96485.33212331001, N_A: 6.02214076e23, k: 1.380649e-23, V_m: .02271095464148557, R: 8.31446261815324, c_1: 3.7417718521927573e-16, c_2: .014387768775039337, σ: 5.6703744191844314e-8 }],
    ["Adopted Values", { g_n: 9.80665, atm: 101325, "R_K-90": 25812.807, "K_J-90": 483597.9e9 }],
    ["Other", { t: 273.15 }]].map(([name, of]) => [name, Object.keys(of).map(k => `#${k}`), of]);
  const CONSTANT = Object.fromEntries(CONSTANTS.flatMap(([, , of]) => Object.entries(of).map(([k, x]) => [`#${k}`, { x, e: Number.isInteger(x) && x < 1e10 ? ratio(BigInt(x)) : null }])));
  // NIST's Special Publication 811: how many of the second one of the first is
  const CONVERT = {}, UNITS = [
    ["Length", ["in", "cm", "2.54"], ["ft", "m", "0.3048"], ["yd", "m", "0.9144"], ["mile", "km", "1.609344"], ["n mile", "m", "1852"], ["pc", "km", "3.085678⏨13"]], ["Area", ["acre", "m²", "4046.873"]],
    ["Volume", ["gal(US)", "L", "3.785412"], ["gal(UK)", "L", "4.54609"]], ["Mass", ["oz", "g", "28.34952"], ["lb", "kg", "0.4535924"]], ["Velocity", ["km/h", "m/s", "5⌟18"]],
    ["Pressure", ["atm", "Pa", "101325"], ["mmHg", "Pa", "133.3224"], ["kgf/cm²", "Pa", "98066.5"], ["lbf/in²", "kPa", "6.894757"]], ["Energy", ["kgf·m", "J", "9.80665"], ["J", "cal₁₅", "1⌟4.1858"]],
    ["Power", ["hp", "kW", "0.7456999"]], ["Temperature", ["°F", "°C", "5⌟9"]]].map(([name, ...of]) => [name, of.flatMap(([a, b, by]) => {
    const from = v => name === "Temperature" ? add(v, int(-32)) : v, back = v => name === "Temperature" ? add(v, int(32)) : v, n = () => work([...by], {}).v;
    CONVERT[`${a}▸${b}`] = v => mul(from(v), n()); CONVERT[`${b}▸${a}`] = v => back(div(v, n()));
    return [`${a}▸${b}`, `${b}▸${a}`];
  })]);

  // ---------- a row, worked out ----------
  // Its order: what is in brackets, a function; then what comes after a value (², a power, ×10□, °, !, %); a minus sign; a
  // conversion; a multiplication whose sign is left out; nPr and nCr; × and ÷; + and −
  const DIGIT = /^[\d.]$/, SIGNS = new Set(["+", "−", "×", "÷", "-", ")", ",", "=", "²", "⁻¹", "°", "⌟", "^(", "ˣ√(", "⏨", "%", "!", "nPr", "nCr", "deg", "rad", "gra", ...Object.keys(CONVERT)]);
  const starts = k => k != null && (typeof k === "string" ? !SIGNS.has(k) : !["pow", "e10", "rec"].includes(k.t));
  const MOST = 1e5;                                        // how often what is of x is worked out before it is given up
  function work(row, given) {
    let typed, runs = 0;
    const vars = { ...given.vars }, inside = new Set();    // (f and g, while they are worked out)
    const uses = k => { if (k && typed !== ".") typed = k; };
    const brackets = [];                                   // [row, from, to]: what a Casio puts brackets round as it works it out
    const at = (row, i, fn) => { try { return fn(); } catch (err) { if (typeof err === "string") fail(err, row, i); throw err; } };
    const slot = r => {
      if (!r.length) fail(SYNTAX, r, 0);
      const s = { row: r, i: 0 }, v = total(s);
      if (s.i < r.length) fail(SYNTAX, r, s.i + 1);
      return v;
    };
    const slots = k => k.s.map(slot);
    function along(r, from = 0, to = r.length) {           // from there to there in a row, as a function of x
      let had;
      return x => {
        if (++runs > MOST) throw LATE;
        const was = vars.x, s = { row: r, i: from };
        vars.x = x;
        try {
          const v = to > from ? total(s) : fail(SYNTAX, r, from);
          return s.i === to ? v : fail(SYNTAX, r, s.i + 1);
        } finally { vars.x = was; brackets.length = had ??= brackets.length; }   // (the same each time: taken once)
      };
    }
    function given1(name, x) {                             // f(x), g(x)
      const { [name]: row } = given.fns ?? {}, had = brackets.length;
      if (!row) throw "Not Defined";
      if (inside.has(name)) throw "Circular ERROR";
      inside.add(name);
      try { return along(row)(x); } catch (err) { throw err.error ?? err; } finally { inside.delete(name); brackets.length = had; }
    }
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
      let v = choice(s, mark);
      for (let k; (k = s.row[s.i]) === "×" || k === "÷"; ) {
        s.i++; mark.signs++;
        const from = s.i, n = { count: 0 }, u = choice(s, mark, n);
        if (k === "÷" && n.count > 1) brackets.push([s.row, from, s.i]);
        v = at(s.row, s.i, () => k === "×" ? mul(v, u) : div(v, u));
      }
      return v;
    }
    function choice(s, mark, n) {
      let v = joined(s, mark, n);
      for (let k; (k = s.row[s.i]) === "nPr" || k === "nCr"; ) { s.i++; const u = joined(s, mark); v = at(s.row, s.i, () => chosen(k, v, u)); }
      return v;
    }
    function joined(s, mark, n = { count: 0 }) {           // 2π, 3sin(…): the sign left out
      let v = converted(s, signed(s, mark));
      for (n.count = 1; starts(s.row[s.i]); n.count++) { const u = converted(s, inLine(s, mark)); v = at(s.row, s.i, () => mul(v, u)); }
      return v;
    }
    function converted(s, v) {
      for (let to; (to = CONVERT[s.row[s.i]]); ) { s.i++; v = at(s.row, s.i, () => to(v)); }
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
        else if (k === "%") s.i++, v = at(s.row, s.i, () => div(v, int(100)));
        else if (k === "!") s.i++, v = at(s.row, s.i, () => factorial(v));
        else if (k === "deg" || k === "rad" || k === "gra") s.i++, v = at(s.row, s.i, () => turned(v, k[0].toUpperCase(), given.unit));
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
        const v = at(row, s.i, () => val(+n, ratio(BigInt(a + b), 10n ** BigInt(b.length))));
        if (row[s.i]?.t !== "rec") return v;
        const [again] = row[s.i].s;                        // (0.1666…: 6 ninths of the last place)
        if (!n.includes(".") || !again.length || !again.every(d => /^\d$/.test(d))) fail(SYNTAX, again, again.length);
        s.i++;
        return at(row, s.i, () => add(v, exactly(BigInt(again.join("")), 10n ** BigInt(b.length) * (10n ** BigInt(again.length) - 1n))));
      }
      if (k === "π") return val(0, { p: 1, t: [R(1n)] });
      if (k === "e") return { x: Math.E, e: null };
      if (k === "Ans") return uses(given.ans.typed), given.ans;
      if (/^[A-Fxyz]$/.test(k)) return vars[k] || int(0);
      if (k === "Ran#") return uses("."), exactly(BigInt(Math.floor(Math.random() * 1000)), 1000n);
      if (CONSTANT[k]) return CONSTANT[k];
      const of = OF_X[k?.t ?? k];
      if (of) {
        const [does, least, most = least] = of;
        let f, more = [];
        if (k.t) [f, more] = [along(k.s[0]), k.s.slice(1).map(slot)];
        else {
          const from = s.i;
          for (let deep = 0; s.i < row.length && (deep || row[s.i] !== "," && row[s.i] !== ")"); s.i++) deep += opens(row[s.i]) ? 1 : row[s.i] === ")" ? -1 : 0;
          f = along(row, from, s.i);
          while (row[s.i] === ",") { s.i++; more.push(total(s)); }
          closed(s);
        }
        if (more.length < least || more.length > most) fail(SYNTAX, row, s.i);
        return at(row, s.i, () => does(f, ...more.slice(0, 2), more[2]?.x));
      }
      if (k === "(") { const v = total(s); return closed(s, v); }
      if (k === "f(" || k === "g(") { const x = closed(s, total(s)); return at(row, s.i, () => given1(k[0], x)); }
      if (FNS[k]) {
        const values = [total(s)], [least, most] = FNS[k].takes ?? [1, 1];
        while (row[s.i] === "," && values.length < most) { s.i++; values.push(total(s)); }
        closed(s);
        if (values.length < least) fail(SYNTAX, row, s.i);
        return at(row, s.i, () => FNS[k](values, given));
      }
      if (k?.t === "log" || k?.t === "nroot" || k?.t === "frac" || k?.t === "mixed" || k?.t === "root" || k?.t === "abs") {
        const [a, b, c] = slots(k);
        if (k.t === "frac" || k.t === "mixed") uses("⌟");
        return at(row, s.i, () => {
          if (k.t === "root") return sqrt(a);
          if (k.t === "abs") return a.x < 0 ? neg(a) : a;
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
    const [kind, places] = format.split(" "), n = +places, form = kind === "Form", norm = kind === "Norm" || form;   // ("Form": as Norm, but always ×10)
    if (!x && norm && !form) return ["0"];
    let [m, e] = Math.abs(x).toExponential(14).split("e");
    e = +e;
    const long = e >= 10, most = kind === "Sci" ? n : norm ? 10 : Math.min(10, (long ? 0 : e) + 1 + n), cut = 10n ** BigInt(15 - Math.max(0, most)), after = most < 0 ? n : most - 1 - e;
    let d = most < 0 ? "0" : String((BigInt(m.replace(".", "")) + cut / 2n) / cut).padEnd(kind === "Sci" ? n : 0, "0");
    if (d.length > Math.max(0, most)) e++;                 // (rounded up to the next power of ten: 9.99 to 10.0)
    if (norm) d = d.replace(/0+$/, "") || "0";
    const point = (d, at) => d.length > at ? `${d.slice(0, at)}.${d.slice(at)}` : d;
    if (kind === "Sci" || form || e >= 10 || norm && e < (n === 1 ? -2 : -9))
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
  function primes(v) {                                     // as a Casio does: by the primes under 1009, what is left in brackets unless it is surely one
    const n = v.e && !v.pair && whole(v), row = [];
    if (!n || n < 2n || n >= 10n ** 10n) return null;
    let m = Number(n);
    for (let p = 2, times; m > 1 && p < 1009; p++) {
      for (times = 0; m % p === 0; times++) m /= p;
      if (times) row.push("×", ...String(p), ...(times > 1 ? [{ t: "pow", s: [[...String(times)]] }] : []));
    }
    if (m > 1) row.push("×", ...(m < 1018081 ? String(m) : `(${m})`));
    return row.slice(1);
  }
  function recurring(v) {
    if (!isRatio(v.e) || !fraction(...parts(v.e), true)) return null;
    const [a, b] = parts(v.e), seen = new Map(), after = [];
    let left = abs(a) % b;
    for (; left && !seen.has(left); left = left * 10n % b) { if (after.length > 95) return null; seen.set(left, after.length); after.push(String(left * 10n / b)); }
    const from = seen.get(left), before = digits(abs(a) / b);
    return left && before.length + after.length <= 95 ? sign(a < 0n, [...before, ".", ...after.slice(0, from), { t: "rec", s: [after.slice(from)] }]) : null;
  }
  // What an answer can be written as, in the order of the manual's list
  const parted = v => isRatio(v.e) && parts(v.e)[1] > 1n && !!fraction(...parts(v.e), true);
  const WAYS = { standard: () => true, decimal: () => true, primes: v => !!primes(v), recurring: v => !!recurring(v), improper: parted, mixed: v => parted(v) && Math.abs(v.x) > 1, form: () => true, sexagesimal: v => Math.abs(v.x) < 1e7 };
  const ways = v => v.pair ? [] : Object.keys(WAYS).filter(k => WAYS[k](v));
  function show(v, how = {}) {
    if (v.pair) { const [a, b, u] = v.pair; return [a, "=", ...show({ ...v, pair: null }, how), ",", b, "=", ...show(u, how)]; }
    const { as } = how;
    return (as === "primes" ? primes(v) : as === "recurring" ? recurring(v) : as === "form" ? decimal(v.x, "Form") : as === "sexagesimal" ? sixtieths(v.x) : as === "improper" || as === "mixed" ? exact(v, { ...how, mixed: as === "mixed" }) : null)
      || (as === "decimal" ? null : v.dms ? sixtieths(v.x) : exact(v, how)) || decimal(v.x, how.format);
  }
  const text = row => row.map((k, i) => {
    if (typeof k === "string") return { "−": "-", "⏨": "×10^", nPr: "P", nCr: "C", deg: "°", rad: "ʳ", gra: "ᵍ" }[k] ?? k.replace(/^#/, "").replace("_", "");
    const [a, b, c] = k.s.map(r => { const t = text(r); return /^(-?[\d.]+|√[\d.]+|[a-zA-Zπ])$/.test(t) ? t : `(${t})`; });
    if (k.t === "frac") return row.length > 1 && (i || row.length > i + 1) && !(i === 1 && row.length === 2 && row[0] === "-") ? `(${a}/${b})` : `${a}/${b}`;
    return { mixed: () => `(${a} ${b}/${c})`, root: () => `√${a}`, nroot: () => `${a}√${b}`, pow: () => `^${a}`, log: () => `log${a}(${text(k.s[1])})`, e10: () => `×10^${a}`,
      abs: () => `|${text(k.s[0])}|`, rec: () => `(${text(k.s[0])})`, diff: () => `d/dx(${text(k.s[0])},${text(k.s[1])})`, int: () => `∫(${k.s.map(text)})`, sum: () => `Σ(${k.s.map(text)})` }[k.t]();
  }).join("");

  // ---------- the terms of a row ----------
  const opens = k => typeof k === "string" && k.endsWith("(");
  function open(row, i) {                                  // where what comes before i starts, back to a sign: what a fraction's key puts over its line
    for (let deep = 0; i > 0; i--) {
      const k = row[i - 1];
      if (k === ")") deep++;
      else if (opens(k)) { if (!deep) break; deep--; }
      else if (!deep && ["+", "−", "×", "÷", "-", ",", "=", "nPr", "nCr"].includes(k)) break;
    }
    return i;
  }
  function termEnd(row, i) {                               // where the number, function or thing that starts at i ends
    const from = i;
    if (opens(row[i])) for (let deep = 0; i < row.length; ) { const k = row[i++]; if (opens(k)) deep++; else if (k === ")" && !--deep) break; }
    else if (DIGIT.test(row[i])) while (DIGIT.test(row[i])) i++;
    else if (starts(row[i])) i++;
    while (i > from && ["²", "⁻¹", "°", "%", "!", "deg", "rad", "gra"].includes(row[i]) || i > from && row[i]?.t === "pow") i++;
    return i;
  }
  const keep = ({ x, e, dms, typed }) => ({ x, dms, typed, e: e && { p: e.p, t: e.t.map(t => t.map(String)) } });
  const kept = o => { try { return { x: +o.x, dms: o.dms, typed: o.typed, e: o.e && { p: o.e.p, t: o.e.t.map(t => t.map(BigInt)) } }; } catch { return int(0); } };
  return { work, show, ways, text, open, termEnd, keep, kept, CONSTANTS, UNITS };
})();
