// Python's number semantics where the rewrite must reproduce Python's output exactly while it is validated against
// Python's last run (docs/converter/1_reading.md, "Pitfalls"). Once a stage is accepted, its output follows JavaScript
// and these go unused there.
//   pyRound(x, n): round() as Python does it: the double's exact value to n decimals, ties to even; pyR2(x): to 0.01
//   pyMedian(xs): statistics.median: the middle value, or the mean of the middle two

// Number.prototype.toFixed works on the double's exact value but sends ties away from zero; Python sends them to the
// even digit. A tie at n decimals is a double whose exact expansion is digit 5 at place n + 1 and zeros after it
// (0.125, not 2.675, which is 2.67499…): 20 more places show any digit a coordinate's double carries there.
export function pyRound(x: number, n = 0): number {
  if (!Number.isFinite(x)) return x;
  // (away from a tie, the nearest integer to x·10ⁿ is the decimal Python rounds to, and k / 10ⁿ the double nearest it)
  const scale = 10 ** n, y = x * scale, f = y - Math.floor(y);
  if (Math.abs(f - 0.5) > 1e-6 && n <= 15) return Math.round(y) / scale;
  const exact = Math.abs(x).toFixed(n + 20);
  const point = exact.indexOf(".");
  const whole = exact.slice(0, point), decimals = exact.slice(point + 1);
  const tie = decimals[n] === "5" && /^0*$/.test(decimals.slice(n + 1));
  if (!tie) return Number(x.toFixed(n));
  const last = n ? decimals[n - 1] : whole[whole.length - 1];
  if (Number(last) % 2) return Number(x.toFixed(n));                 // (odd: away from zero, as toFixed goes)
  const down = Number(n ? `${whole}.${decimals.slice(0, n)}` : whole);  // (even: the tie's lower neighbour)
  return x < 0 ? -down : down;
}

export const pyR2 = (x: number): number => pyRound(x, 2);

export function pyMedian(xs: readonly number[]): number {
  if (!xs.length) throw new Error("median of no values");
  const s = [...xs].sort((a, b) => a - b), m = s.length >> 1;
  return s.length % 2 ? s[m]! : (s[m - 1]! + s[m]!) / 2;
}
