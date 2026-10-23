// A frame of objects (a piece, a marking row's body, a group, a table's cell): walking its objects, their boxes, how
// tall it is drawn, and a piece with its answer spaces closed up. Shared by the site's pages and the converter.
//   walk(objects, ox, oy)            every object with its offset from the frame (a cell's objects placed in the cell)
//   objectBox(o)                     an object's box in its parent's frame: [x0, y0, x1, y1]
//   frameHeight(frame, style)        how tall a piece (or a marking row's body) is drawn: its h, or its lowest object
//   closeSpaces(piece)               the piece with the answer spaces inside it closed up (every page but the builder)
import { getMetrics } from "./fontmetrics.js";
import { place, lineSize } from "./layout.js";

export function* walk(objects, ox = 0, oy = 0) {
  for (const o of objects || []) {
    yield [o, ox, oy];
    if (o.t === "table") {
      let x = ox + (o.x || 0);
      const cx = [x], cy = [oy + (o.y || 0)];
      for (const w of o.cols || []) cx.push(x += w);
      let y = cy[0];
      for (const h of o.rows || []) cy.push(y += h);
      for (const cell of o.cells || []) yield* walk(cell.children, cx[cell.c], cy[cell.r]);
    } else if (o.t === "group") yield* walk(o.children, ox + (o.x || 0), oy + (o.y || 0));
  }
}

export const objectBox = o => [o.x || 0, o.y || 0, (o.x || 0) + (o.w || 0), (o.y || 0) + (o.h || 0)];

// How tall a frame of objects (a piece, a marking row's body) is drawn: its h, its least height, or as far down as its
// lowest object reaches if that is lower (docs/data_format.md), so a text typed longer stays inside it. A text reaches
// its last line's descent; a turned one counts from its top only. (No question as converted reaches below its h.)
export function frameHeight(frame, style) {
  const d = -getMetrics().Regular.descent / getMetrics().Regular.upem;
  const reach = (list, oy) => list.reduce((y, o) => {
    const top = oy + (o.y || 0);
    if (o.rot) return Math.max(y, top);
    if (o.t === "text") {
      const st = { ...style };
      for (const k of ["size", "lf", "ps"]) if (k in o) st[k] = o[k];
      const last = place(o, style).at(-1);
      return last ? Math.max(y, top + last.baseline + d * lineSize(last.runs.map(p => p.run), st)) : y;
    }
    if (o.t === "group") return Math.max(y, top + (o.h || 0), reach(o.children || [], top));
    if (o.t === "table") return Math.max(y, top + o.rows.reduce((a, b) => a + b, 0));
    if (o.t === "slot") return y;
    return Math.max(y, top + (o.h || 0));
  }, 0);
  return Math.max(frame.h || 0, reach(frame.objects || [], 0));
}

// A piece with the answer spaces inside it closed up, as every page but the paper builder leaves a part's own answer
// space out (docs/data_format.md: a piece's `spaces`): what is under a space moves up to where it starts, its note
// ("Space for working") going with it. The objects in it are those the builder's slices leave out (booklet.js)
export function closeSpaces(piece) {
  const inner = (piece?.spaces || []).slice().sort((a, b) => b.y - a.y);   // (bottom up: each moves what is under it)
  if (!inner.length) return piece;
  let objects = piece.objects, h = piece.h || 0;
  for (const s of inner) {
    const top = s.note ?? s.y, end = s.y + s.h, d = end - top;
    objects = objects.filter(o => (o.y || 0) < top - 0.5 || (o.y || 0) >= end - 0.5)
                     .map(o => (o.y || 0) >= end - 0.5 ? { ...o, y: (o.y || 0) - d } : o);
    h = Math.max(0, h - d);
  }
  return { ...piece, h, objects, spaces: undefined };
}
