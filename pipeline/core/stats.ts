// Python's statistics: median is statistics.median, quantile numpy.quantile's default, mode textprofile._mode (ties:
// the smaller bin).

import { roundEven } from "./geom.ts";

export function median(xs: readonly number[]): number {
  if (!xs.length) throw new Error("median of no values");
  const s = [...xs].sort((a, b) => a - b), m = s.length >> 1;
  return s.length % 2 ? s[m]! : (s[m - 1]! + s[m]!) / 2;
}

export function quantile(xs: readonly number[], q: number): number {
  if (!xs.length) throw new Error("quantile of no values");
  const s = [...xs].sort((a, b) => a - b), at = q * (s.length - 1), lo = Math.floor(at), hi = Math.min(lo + 1, s.length - 1);
  const a = s[lo]!, b = s[hi]!, t = at - lo, d = b - a;
  return t >= 0.5 ? b - d * (1 - t) : a + d * t;    // (numpy's _lerp, the far end's form from a half on)
}

export function clusters(xs: readonly number[], tol: number): number[][] {
  const out: number[][] = [];
  for (const x of [...xs].sort((a, b) => a - b)) {
    const last = out[out.length - 1];
    if (last && x - last[last.length - 1]! <= tol) last.push(x); else out.push([x]);
  }
  return out;
}

export function mode(xs: readonly number[], step: number): number | null {
  const counts = new Map<number, number>();
  for (const x of xs) {
    const bin = roundEven(x / step);
    counts.set(bin, (counts.get(bin) ?? 0) + 1);
  }
  let best: number | null = null, most = 0;
  for (const [bin, n] of counts) if (n > most || (n === most && bin < best!)) { best = bin; most = n; }
  return best === null ? null : roundEven(best * step, 4);
}
