// SVG path data walked as absolute commands (the outline readers' glyph outlines, MathJax's paths for the formula look).
//   walkPath(d, sink, strict?): M L H V C Q Z, absolute or relative, sent on as moveTo, lineTo, curveTo (a quadratic
//     raised to a cubic) and closePath; strict: a command none of these is an error (MathJax draws no other)
// A mupdf.Path is a sink as it is.

export interface PathSink {
  moveTo(x: number, y: number): void;
  lineTo(x: number, y: number): void;
  curveTo(x1: number, y1: number, x2: number, y2: number, x: number, y: number): void;
  closePath(): void;
}

const NEED: Readonly<Record<string, number>> = { M: 2, L: 2, H: 1, V: 1, C: 6, Q: 4, Z: 0 };

export function walkPath(d: string, sink: PathSink, strict = false): void {
  let cmd = "", rel = false, cx = 0, cy = 0, sx = 0, sy = 0;
  const a: number[] = [];
  const run = () => {
    const ox = rel ? cx : 0, oy = rel ? cy : 0;
    if (cmd === "M") { cx = sx = a[0]! + ox; cy = sy = a[1]! + oy; sink.moveTo(cx, cy); cmd = "L"; return; }   // (pairs after it: lines)
    if (cmd === "L") { cx = a[0]! + ox; cy = a[1]! + oy; sink.lineTo(cx, cy); }
    else if (cmd === "H") { cx = a[0]! + ox; sink.lineTo(cx, cy); }
    else if (cmd === "V") { cy = a[0]! + oy; sink.lineTo(cx, cy); }
    else if (cmd === "C") { sink.curveTo(a[0]! + ox, a[1]! + oy, a[2]! + ox, a[3]! + oy, a[4]! + ox, a[5]! + oy); cx = a[4]! + ox; cy = a[5]! + oy; }
    else if (cmd === "Q") {
      const qx = a[0]! + ox, qy = a[1]! + oy, ex = a[2]! + ox, ey = a[3]! + oy;
      sink.curveTo(cx + (2 / 3) * (qx - cx), cy + (2 / 3) * (qy - cy), ex + (2 / 3) * (qx - ex), ey + (2 / 3) * (qy - ey), ex, ey); cx = ex; cy = ey;
    }
  };
  for (const [tok] of d.matchAll(/[A-Za-z]|[-+]?(?:\d+\.?\d*|\.\d+)(?:[eE][-+]?\d+)?/g)) {
    if (/[A-Za-z]/.test(tok)) {
      const up = tok.toUpperCase();
      if (!(up in NEED)) { if (strict) throw new Error(`a path command walkPath does not read: ${tok}`); continue; }
      cmd = up; rel = tok !== up; a.length = 0;
      if (cmd === "Z") { sink.closePath(); cx = sx; cy = sy; }
      continue;
    }
    a.push(Number(tok));
    if (a.length === NEED[cmd]) { run(); a.length = 0; }
  }
}
