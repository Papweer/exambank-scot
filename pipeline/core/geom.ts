// Boxes and matrices, in doubles. A box is [x0, y0, x1, y1] (PDF points, y down unless said); a matrix is MuPDF's
// [a, b, c, d, e, f], mapping (x, y) to (a·x + c·y + e, b·x + d·y + f).
//   transformRect(box, m): the box around the transformed box (MuPDF's fz_transform_rect)
//   intersect(a, b): the common box; empty when x0 > x1 or y0 > y1
//   NO_CLIP: the window of a page with no clip in force

export type Box = readonly [number, number, number, number];
export type Matrix = readonly [number, number, number, number, number, number];

export const NO_CLIP: Box = [-Infinity, -Infinity, Infinity, Infinity];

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
