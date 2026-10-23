// Glyph shapes, for matching an outline against named ones (stage1-pdf 4.4: a bitmap of a glyph drawn from its outline
// on demand; the naming tool's shape match, names.py's _shape and _overlap).
//   shapeOf(d) -> an outline's (path data, em, y up) 24 × 24 bitmap of its ink, its aspect ratio, bottom and height
//   overlap(a, b): shared ink over all ink, 0 when the aspect ratios differ by more than ASPECT

export const SHAPE = 24, PX = 64;                      // bitmap side; px an em to draw at
export const ASPECT = 1.25;

type Contour = [number, number][];
export interface Shape { bits: Uint8Array; aspect: number; bottom: number; height: number }   // bottom, height: em, from the baseline up

// ── drawing a shape

/** contours of an SVG path's data (absolute and relative M L H V C Q Z), curves flattened */
export function svgContours(d: string): Contour[] {
  const out: Contour[] = [];
  let cur: Contour = [], cmd = "", rel = false, cx = 0, cy = 0, sx = 0, sy = 0;
  const nums: number[] = [];
  const flush = () => { if (cur.length > 2) out.push(cur); cur = []; };
  const need: Record<string, number> = { M: 2, L: 2, H: 1, V: 1, C: 6, Q: 4, Z: 0 };
  const run = () => {
    const ox = rel ? cx : 0, oy = rel ? cy : 0, a = nums;
    if (cmd === "M") { flush(); cx = sx = a[0]! + ox; cy = sy = a[1]! + oy; cur.push([cx, cy]); cmd = "L"; return; }
    if (cmd === "L") { cx = a[0]! + ox; cy = a[1]! + oy; cur.push([cx, cy]); }
    else if (cmd === "H") { cx = a[0]! + ox; cur.push([cx, cy]); }
    else if (cmd === "V") { cy = a[0]! + oy; cur.push([cx, cy]); }
    else if (cmd === "C") { bezier(cur, cx, cy, a[0]! + ox, a[1]! + oy, a[2]! + ox, a[3]! + oy, a[4]! + ox, a[5]! + oy); cx = a[4]! + ox; cy = a[5]! + oy; }
    else if (cmd === "Q") {
      const qx = a[0]! + ox, qy = a[1]! + oy, ex = a[2]! + ox, ey = a[3]! + oy;
      bezier(cur, cx, cy, cx + (2 / 3) * (qx - cx), cy + (2 / 3) * (qy - cy), ex + (2 / 3) * (qx - ex), ey + (2 / 3) * (qy - ey), ex, ey); cx = ex; cy = ey;
    }
  };
  for (const [tok] of d.matchAll(/[MLHVCQZmlhvcqz]|[-+]?(?:\d+\.?\d*|\.\d+)(?:[eE][-+]?\d+)?/g)) {
    if (/[A-Za-z]/.test(tok)) {
      cmd = tok.toUpperCase(); rel = tok !== cmd; nums.length = 0;
      if (cmd === "Z") { cx = sx; cy = sy; flush(); }
      continue;
    }
    nums.push(Number(tok));
    if (nums.length === need[cmd]) { run(); nums.length = 0; }
  }
  flush();
  return out;
}

function bezier(c: Contour, x0: number, y0: number, x1: number, y1: number, x2: number, y2: number, x3: number, y3: number): void {
  for (let i = 1; i <= 8; i++) {
    const t = i / 8, u = 1 - t;
    c.push([u * u * u * x0 + 3 * u * u * t * x1 + 3 * u * t * t * x2 + t * t * t * x3, u * u * u * y0 + 3 * u * u * t * y1 + 3 * u * t * t * y2 + t * t * t * y3]);
  }
}

/** contours filled (nonzero) at scale px a unit, cropped to their ink and reduced to SHAPE × SHAPE */
export function raster(contours: Contour[], scale: number, yUp: boolean): { bits: Uint8Array; aspect: number } | null {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const c of contours) for (const [x, y] of c) { x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y); }
  if (!(x1 > x0 && y1 > y0)) return null;
  const W = Math.max(1, Math.ceil((x1 - x0) * scale)), H = Math.max(1, Math.ceil((y1 - y0) * scale)), img = new Uint8Array(W * H);
  const edges: [number, number, number, number, number][] = [];   // y top, y bottom, x at top, dx/dy, winding
  for (const c of contours) {
    for (let i = 0; i < c.length; i++) {
      const [ax, ay] = c[i]!, [bx, by] = c[(i + 1) % c.length]!;
      let py0 = (ay - y0) * scale, py1 = (by - y0) * scale;
      const px0 = (ax - x0) * scale, px1 = (bx - x0) * scale;
      if (yUp) { py0 = H - py0; py1 = H - py1; }
      if (py0 === py1) continue;
      const w = py1 > py0 ? 1 : -1, top = Math.min(py0, py1), bot = Math.max(py0, py1), xt = py0 < py1 ? px0 : px1;
      edges.push([top, bot, xt, (px1 - px0) / (py1 - py0), w]);
    }
  }
  for (let row = 0; row < H; row++) {
    const y = row + 0.5, xs: [number, number][] = [];
    for (const [top, bot, xt, slope, w] of edges) if (top <= y && y < bot) xs.push([xt + (y - top) * slope, w]);
    xs.sort((a, b) => a[0] - b[0]);
    let wind = 0;
    for (let i = 0; i < xs.length - 1; i++) {
      wind += xs[i]![1];
      if (wind !== 0) for (let x = Math.max(0, Math.ceil(xs[i]![0] - 0.5)); x < Math.min(W, Math.ceil(xs[i + 1]![0] - 0.5)); x++) img[row * W + x] = 1;
    }
  }
  const bits = new Uint8Array(SHAPE * SHAPE);
  for (let r = 0; r < SHAPE; r++) for (let c = 0; c < SHAPE; c++) bits[r * SHAPE + c] = img[Math.floor((r * H) / SHAPE) * W + Math.floor((c * W) / SHAPE)]!;
  return { bits, aspect: (x1 - x0) / (y1 - y0) };
}

export function overlap(a: Shape, b: Shape): number {
  if (Math.max(a.aspect, b.aspect) / Math.max(Math.min(a.aspect, b.aspect), 1e-6) > ASPECT) return 0;
  let and = 0, or = 0;
  for (let i = 0; i < a.bits.length; i++) { and += a.bits[i]! & b.bits[i]!; or += a.bits[i]! | b.bits[i]!; }
  return or ? and / or : 0;
}

export function shapeOf(d: string): Shape | null {
  const contours = svgContours(d);
  let y0 = Infinity, y1 = -Infinity;
  for (const k of contours) for (const [, y] of k) { y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
  const r = raster(contours, PX, true);
  return r ? { ...r, bottom: y0, height: y1 - y0 } : null;
}
