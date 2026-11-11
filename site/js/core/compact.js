// Compaction: what lies under a thing that grew moves down with it, keeping the gap it had, and what holds them grows
// (docs/site/rendering.md, "Compaction (compact.js)"). One function for the converter's re-setting and text overrides
// and the editor's push-down (a thing added), recursive through tables and option groups.
//   compact(container, measure) -> its new height (its objects' y, its spaces', a group's h, a table's rows written)
// A container is a frame ({objects, h, spaces}: a piece, a marking row's body), an option group ({t: "group",
// children, h}) or a table ({t: "table", rows, cells}). A frame or a group keeps the space under its lowest content
// (it grows or shrinks with it); a table's row grows to hold its cells, keeping the row's own space under them (a
// spanning cell's growth goes to its last row); a figure is rigid; a drawn shape (a column's rule, a box) keeps what
// lies inside it inside, so its foot moves with them, and a short one standing on a rule that moved goes with it; an
// answer space goes with what is above it, its note too.
// The measure (each optional):
//   height(o)      a thing's height now (a text as the layout sets it); undefined: its h
//   was(o)         its top and bottom before, [y0, y1] in its container; undefined: [y, y + its h (or its height)]. A
//                  thing added is given [f, f], f the foot of the place it went in: what is under it keeps the gap it
//                  had to that place, and it is above what comes after it in the list from there
//   anchors        Map: a thing riding a line of a text beside it (a slot, a mark, an option's letter) -> {to, line, dy}:
//                  placed with that line, dy under its top, after the text (a slot, or a thing left of its text, whose
//                  text comes later goes last, nobody's above)
//   lineTop(t, n)  where line n (-1: the last) of the text t starts now, from its top (with anchors)

export const ABOVE = 2;      // pt: a thing starting above another is above it though their boxes overlap this much
const SIDE = 0.5;            // pt: things this close side by side count as one over the other
const PASSES = 3;            // a shape stretched moves what is under it: placed again (twice is enough in practice)
const STANDS = 0.5;          // pt: a short shape whose foot is this near a flat shape's top, within its span, stands on it

const sum = (a, i = 0, j = a.length) => { let s = 0; for (let k = i; k < j; k++) s += a[k]; return s; };
const round = v => Math.round(v * 100) / 100;
const flat = it => it.bottom - it.top < 0.01;
const tall = it => it.o?.t === "shape" && it.bottom - it.top > 2 * ABOVE;

export function compact(c, m = {}) {
  if (c.t === "table") return table(c, m);
  const { now, was } = settle(c.objects ?? c.children ?? [], m, c.spaces);
  if (Math.abs(now - was) > 0.005) c.h = round((c.h || 0) + now - was);
  return c.h || 0;
}

// A table's cells compacted, each row grown to what its cells ending in it need, top to bottom (the rows above in a
// spanning cell's rows are final when its last is reached) -> its height
function table(t, m) {
  const rows0 = t.rows.slice(), ends = new Map();
  for (const cell of t.cells || []) {
    if (!cell.children?.length) continue;
    const r = cell.r + (cell.rs || 1) - 1, { now, was } = settle(cell.children, m);
    if (!ends.has(r)) ends.set(r, []);
    ends.get(r).push({ cell, now, was });
  }
  for (const [r, cells] of [...ends].sort((a, b) => a[0] - b[0])) {
    let pad = Infinity, need = rows0[r];
    for (const { cell, was } of cells) pad = Math.min(pad, sum(rows0, cell.r, r + 1) - was);   // (the row's own space under its cells)
    for (const { cell, now } of cells) need = Math.max(need, now + pad - sum(t.rows, cell.r, r));
    if (need - t.rows[r] > 0.005) t.rows[r] = round(need);
  }
  return sum(t.rows);
}

// A list of things placed (in its container's frame) -> its lowest foot now and before
function settle(list, m, spaces = []) {
  const items = list.map((o, i) => {
    const y = o.y || 0;
    let before, h;
    if (o.t === "table") { before = sum(o.rows); h = table(o, m); }
    else if (o.t === "group" && o.role !== "figure" && o.children) { before = o.h || 0; h = compact(o, m); }
    else { h = m.height?.(o) ?? o.h ?? 0; before = o.h ?? h; }
    const [top, bottom] = m.was?.(o) ?? [y, y + before], x0 = o.x || 0;
    return { o, i, x0, x1: x0 + (o.w ?? (o.cols ? sum(o.cols) : 0)), top, bottom, y, h, ny: y };
  });
  for (const s of spaces || []) items.push({ s, i: items.length, x0: -Infinity, x1: Infinity, top: s.y, bottom: s.y + s.h, y: s.y, h: s.h, ny: s.y });
  if (!items.length) return { now: 0, was: 0 };
  const key = it => it.top - (flat(it) ? ABOVE : 0);
  const order = items.slice().sort((a, b) => key(a) - key(b) || a.x0 - b.x0 || a.i - b.i);
  const above = (p, it) => p.bottom <= it.top + ABOVE && (p.top < it.top - ABOVE || (flat(p) && p.i < it.i))
    && p.x0 < it.x1 + SIDE && it.x0 < p.x1 + SIDE;
  const byObj = new Map(items.map(it => [it.o, it])), anchors = m.anchors;
  const along = a => byObj.get(a.to).ny + m.lineTop(a.to, a.line) + a.dy;
  const shapes = items.filter(tall).map(s => ({ s, inside: items.filter(it => it !== s && !tall(it) && it.top >= s.top - ABOVE
    && it.bottom <= s.bottom + ABOVE && (s.x1 - s.x0 <= 1 || (it.x0 < s.x1 && s.x0 < it.x1))) }));
  for (let pass = 0; pass < PASSES; pass++) {
    const done = [], later = [], placed = new Set();
    for (const it of order) {
      const a = anchors?.get(it.o), on = a && byObj.has(a.to) && placed.has(byObj.get(a.to));
      if (a && !on && byObj.has(a.to) && (it.o.t === "slot" || it.x1 <= byObj.get(a.to).x0 + SIDE)) { later.push([it, a]); continue; }
      let g = null;
      for (const p of done) if (above(p, it)) { const v = p.ny + p.h + (it.y - p.bottom); if (g === null || v > g) g = v; }
      it.ny = on ? (g === null ? along(a) : Math.max(along(a), g)) : g ?? it.y;
      done.push(it);
      placed.add(it);
    }
    for (const [it, a] of later) it.ny = along(a);
    let moved = false;
    for (const { s, inside } of shapes) {
      if (!inside.length) continue;
      let foot = -Infinity;
      for (const it of inside) foot = Math.max(foot, it.ny + it.h + (s.bottom - it.bottom));
      const h = Math.max(0, foot - s.ny);
      if (Math.abs(h - s.h) > 0.005) { s.h = h; moved = true; }
    }
    if (!moved) break;
  }
  for (const it of items) {                // (a short shape standing on a flat one that moved goes with it: a cell's joint
    if (it.o?.t !== "shape" || tall(it) || flat(it) || Math.abs(it.ny - it.y) > 0.005) continue;   //  at a row's foot, its column's
    const on = items.find(p => p !== it && p.o?.t === "shape" && flat(p) && Math.abs(it.bottom - p.top) <= STANDS   //  rule printed only
      && p.x0 - SIDE <= it.x0 && it.x1 <= p.x1 + SIDE && Math.abs(p.ny - p.y) > 0.005);                         //  there, nothing over
    if (on) it.ny = it.y + (on.ny - on.y);                                                                       //  it to push it down)
  }
  let now = -Infinity, was = -Infinity;
  for (const it of items) {
    now = Math.max(now, it.ny + it.h); was = Math.max(was, it.bottom);
    const d = it.ny - it.y;
    if (it.s) { if (Math.abs(d) > 0.005) { it.s.y = round(it.s.y + d); if (it.s.note != null) it.s.note = round(it.s.note + d); } continue; }
    if (Math.abs(d) > 0.005) it.o.y = round(it.ny);
    if (tall(it) && Math.abs(it.h - (it.o.h || 0)) > 0.005) it.o.h = round(it.h);
  }
  return { now, was };
}
