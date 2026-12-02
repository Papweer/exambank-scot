// Boxes and matrices, in doubles. A box is [x0, y0, x1, y1] (PDF points, y down unless said); a matrix is MuPDF's
// [a, b, c, d, e, f], mapping (x, y) to (a·x + c·y + e, b·x + d·y + f).
//   transformRect(box, m): the box around the transformed box (MuPDF's fz_transform_rect)
//   intersect(a, b): the common box; empty when x0 > x1 or y0 > y1; union(a, b); isEmpty(b)
//   meets(a, b, pad): the boxes overlap or touch (b grown by pad)
//   midY(b); pointIn(x, y, rect, pad); centreIn(b, rect, pad): edges in; centreAt(boxes,
//     i, rect, pad): centreIn for item i of 4n boxes
//   smallestAt(boxes, x, y): the smallest box holding the point (a table's cell in a cell: the inner), −1 for none
//   boxOf(boxes, ids): the box round the items' boxes (4n coordinates: a page model's glyphs, drawings, pictures)
//   segmentDistance(x, y, s): from a point to the segment [x0, y0, x1, y1]
//   r2(v): rounded to 0.01, halves up (what the stages write); roundEven(x, n), r2Even(x): the exact double rounded to n
//     decimals, halves to even (what the page model holds, and reading, its measures and the index compare: the
//     other rounding would move every coordinate on .125 or .625 pt)
//   BASELINE: what makes two glyphs one row, for reading and every stage after it

export type Box = readonly [number, number, number, number];
export type Matrix = readonly [number, number, number, number, number, number];

export const BASELINE = 0.5;        // pt: glyphs whose baselines differ by less than this share a row

export function transformRect(r: Box, m: Matrix): Box {
  const [x0, y0, x1, y1] = r, [a, b, c, d, e, f] = m;
  const ax0 = x0 * a, ax1 = x1 * a, cy0 = y0 * c, cy1 = y1 * c;
  const bx0 = x0 * b, bx1 = x1 * b, dy0 = y0 * d, dy1 = y1 * d;
  return [
    Math.min(ax0, ax1) + Math.min(cy0, cy1) + e, Math.min(bx0, bx1) + Math.min(dy0, dy1) + f,
    Math.max(ax0, ax1) + Math.max(cy0, cy1) + e, Math.max(bx0, bx1) + Math.max(dy0, dy1) + f,
  ];
}

export function intersect(a: Box, b: Box): Box {
  return [Math.max(a[0], b[0]), Math.max(a[1], b[1]), Math.min(a[2], b[2]), Math.min(a[3], b[3])];
}

export const union = (a: Box, b: Box): Box => [Math.min(a[0], b[0]), Math.min(a[1], b[1]), Math.max(a[2], b[2]), Math.max(a[3], b[3])];
export const isEmpty = (b: Box): boolean => b[0] >= b[2] || b[1] >= b[3];
export const meets = (a: Box, b: Box, pad = 0): boolean => a[0] <= b[2] + pad && b[0] - pad <= a[2] && a[1] <= b[3] + pad && b[1] - pad <= a[3];
export const midY = (b: Box): number => (b[1] + b[3]) / 2;
const pointIn = (x: number, y: number, r: Box, pad = 0): boolean => r[0] - pad <= x && x <= r[2] + pad && r[1] - pad <= y && y <= r[3] + pad;
export const centreIn = (b: Box, r: Box, pad = 0): boolean => pointIn((b[0] + b[2]) / 2, (b[1] + b[3]) / 2, r, pad);
export const centreAt = (boxes: ArrayLike<number>, i: number, r: ArrayLike<number>, pad = 0): boolean =>
  pointIn((boxes[4 * i]! + boxes[4 * i + 2]!) / 2, (boxes[4 * i + 1]! + boxes[4 * i + 3]!) / 2, r as unknown as Box, pad);
export function smallestAt(boxes: readonly Box[], x: number, y: number): number {
  let best = -1, area = Infinity;
  boxes.forEach((b, k) => { const a = (b[2] - b[0]) * (b[3] - b[1]); if (a < area && pointIn(x, y, b)) { best = k; area = a; } });
  return best;
}
export function segmentDistance(x: number, y: number, s: ArrayLike<number>): number {
  const x0 = s[0]!, y0 = s[1]!, dx = s[2]! - x0, dy = s[3]! - y0;
  const t = dx || dy ? Math.max(0, Math.min(1, ((x - x0) * dx + (y - y0) * dy) / (dx * dx + dy * dy))) : 0;
  return Math.hypot(x - x0 - t * dx, y - y0 - t * dy);
}
export const r2 = (v: number): number => Math.round(v * 100) / 100;

// Number.prototype.toFixed works on the double's exact value but sends ties away from zero; the page model sends them to the
// even digit. A tie at n decimals is a double whose exact expansion is digit 5 at place n + 1 and zeros after it
// (0.125, not 2.675, which is 2.67499…): 20 more places show any digit a coordinate's double carries there.
export function roundEven(x: number, n = 0): number {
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

export const r2Even = (x: number): number => roundEven(x, 2);

export function boxOf(boxes: ArrayLike<number>, ids: Iterable<number>): [number, number, number, number] {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const k of ids) {
    x0 = Math.min(x0, boxes[4 * k]!); y0 = Math.min(y0, boxes[4 * k + 1]!); x1 = Math.max(x1, boxes[4 * k + 2]!); y1 = Math.max(y1, boxes[4 * k + 3]!);
  }
  return [x0, y0, x1, y1];
}
