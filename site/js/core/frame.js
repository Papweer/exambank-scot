// A frame of objects (a piece, a marking row's body, a group, a table's cell): walking its objects, their boxes, how
// tall it is drawn, and a piece with its answer spaces closed up. Shared by the site's pages and the converter.
//   walk(objects, ox, oy)            every object with its offset from the frame (a cell's objects placed in the cell)
//   frameHeight(frame, style)        how tall a piece (or a marking row's body) is drawn: its h, or its lowest object
//   rise(o, style)                   how far an object draws above its top: a text's formulas over its first line
//                                    (textRise), a group's children's, each from its place in the group
//   frameCuts(frame, style)          where it can be cut between pages: the lines no object crosses (the builder's),
//                                    what rises above an object's top among them
//   closeSpaces(piece)               the piece with the answer spaces inside it closed up (every page but the builder)
import { getMetrics } from "./fontmetrics.js";
import { place, lineSize, sectionStyle, textRise } from "./layout.js";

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

// How far a turned picture or group reaches from its centre, up and down (it turns about its centre: piece.js)
function turnedHalf(o) {
  const a = o.rot * Math.PI / 180;
  return (Math.abs(Math.sin(a)) * (o.w || 0) + Math.abs(Math.cos(a)) * (o.h || 0)) / 2;
}
// How far down an object reaches in its frame (oy: the offset of the frame holding it): a text its last line's
// descent, a turned text its top only, a turned picture or group as drawn, a group its lowest child, a slot nothing
function reach(o, oy, style) {
  const top = oy + (o.y || 0);
  if (o.rot) return o.t === "text" ? top : top + (o.h || 0) / 2 + turnedHalf(o);
  if (o.t === "text") {
    const st = sectionStyle(o, style), last = place(o, style).at(-1);
    return last ? top + last.baseline + -getMetrics().Regular.descent / getMetrics().Regular.upem * lineSize(last.runs.map(p => p.run), st) : 0;
  }
  if (o.t === "group") return Math.max(top + (o.h || 0), ...(o.children || []).map(c => reach(c, top, style)));
  if (o.t === "table") return top + o.rows.reduce((a, b) => a + b, 0);
  if (o.t === "slot") return 0;
  return top + (o.h || 0);
}
// How far an object draws above its top (its y): a text its formulas taller than its first line (textRise), a group
// its children's, each from where it stands in the group (old N5 Mathematics 2019 P1 Q10's vectors, labels in its
// figure at the frame's top); a turned picture or group as drawn; a turned text, a table (its rows and rules are printed:
// a cell's formula over its rule is a drawing's height, not the frame's) and anything else nothing
export function rise(o, style) {
  if (o.rot) return o.t === "text" ? 0 : Math.max(0, turnedHalf(o) - (o.h || 0) / 2);
  if (o.t === "text") return textRise(o, style);
  if (o.t === "group") return Math.max(0, ...(o.children || []).map(c => rise(c, style) - (c.y || 0)));
  return 0;
}
// How tall a frame of objects (a piece, a marking row's body) is drawn: its h, its least height, or as far down as its
// lowest object reaches if that is lower (docs/format.md), so a text typed longer stays inside it. (No question as
// converted reaches below its h.)
export function frameHeight(frame, style) {
  return Math.max(frame.h || 0, ...(frame.objects || []).map(o => reach(o, 0, style)));
}
// Where a frame can be cut between pages (a piece or a marking row taller than a page: the builder's booklet.js), top
// down: each object's top that no object above it reaches past, as the converter joined a part printed over two pages
// at such a line; an object's top the highest it draws (rise: a first line's formula over its line). A turned
// text is taken to reach its width both ways (where it turns about is not known here); a slot reaches nothing.
export function frameCuts(frame, style) {
  const spans = (frame.objects || []).filter(o => o.t !== "slot")
    .map(o => o.rot && o.t === "text" ? [(o.y || 0) - (o.w || 0), (o.y || 0) + (o.w || 0)] : [(o.y || 0) - rise(o, style), reach(o, 0, style)]).sort((a, b) => a[0] - b[0]);
  const cuts = [];
  let low = -Infinity;
  for (const [top, bottom] of spans) {
    if (top > 0 && top >= low - 0.01 && top !== cuts.at(-1)) cuts.push(top);
    low = Math.max(low, bottom);
  }
  return cuts;
}

// A piece with the answer spaces inside it closed up, as every page but the paper builder leaves a part's own answer
// space out (docs/format.md, "A piece": its `spaces`): what is under a space moves up to where it starts, its note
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
