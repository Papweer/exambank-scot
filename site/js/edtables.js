// Tables and multiple-choice options in the editor (docs/site/editor.md, "Tables and options").
// A table picked shows its lines: the drawn ones and, dashed and faint, the ones it does not draw; a tap or click on a
// line draws it or takes it away, a drag on it moves it (a column or row resized). Bars run over its columns and
// beside its rows: a bar picks its column or row, and a tap anywhere on it then opens its menu (insert, the same
// sizes, delete); a bar dragged moves its column or row. Strips with a plus along its right side and its bottom add
// a column or a row at the end; a grip at the corner moves the table. A click again on the picked table picks the cell
// under it (a drag, or Shift, several), a click on the picked cell types in it; Tab goes to the next cell, Esc back to
// the cell, then the table. Merge, split, the lines of the picked cells (all, outside, inside, none) and the sizes are
// in the panel, and the right-click (or long-press) menu has insert, delete, merge and split.
// Options: the right answer is chosen in the panel and the marking under the question (editor.js); an option's
// contents swap with another's (the letters stay as printed, the right answer goes with its contents).

// ---------- a table's structure: its lines as grids, which cell is where ----------
// H[e][c]: the line along the top of row e (e = the row count: the bottom) over column c: false, not drawn; true, drawn
// at the table's stroke; a number, drawn that wide (pt: a rule's own width, docs/format.md "rules"). V[e][r]: the same
// for the line down the left of column e over row r. (A table without rules draws them all.)
const tbOffsets = sizes => sizes.reduce((a, w) => (a.push(a[a.length - 1] + w), a), [0]);
const tbStroke = t => t.stroke || 0.5;
function tbGrids(t) {
  const R = t.rows.length, C = t.cols.length, all = !t.rules;
  const H = Array.from({ length: R + 1 }, () => Array(C).fill(all)), V = Array.from({ length: C + 1 }, () => Array(R).fill(all));
  for (const [e, a, b, w] of t.rules?.h || []) for (let c = a; c < b; c++) if (H[e]) H[e][c] = w ?? true;
  for (const [e, a, b, w] of t.rules?.v || []) for (let r = a; r < b; r++) if (V[e]) V[e][r] = w ?? true;
  return { H, V };
}
// the grids as rules: a run split where its width changes, a width written only where it differs from the stroke by
// more than 0.25 pt (the editor keeps the print's thick borders)
function tbSetGrids(t, { H, V }) {
  const s = tbStroke(t), wide = v => v === false || v == null ? null : v === true || Math.abs(v - s) <= 0.25 ? s : v;
  const runs = grid => grid.flatMap((row, e) => {
    const out = [];
    let k0 = -1, cur = null;
    const end = k => { if (k0 >= 0) out.push(cur === s ? [e, k0, k] : [e, k0, k, cur]); };
    row.forEach((v, k) => { const w = wide(v); if (w !== cur) { end(k); k0 = w == null ? -1 : k; cur = w; } });
    end(row.length);
    return out;
  });
  t.rules = { h: runs(H), v: runs(V) };
}
// A picked block's walls (top, bottom, left, right): the lines along that side of it, each drawn or not and at a width
const TB_WALLS = [["top", "Top"], ["bottom", "Bottom"], ["left", "Left"], ["right", "Right"]];
function tbWallLines(g, s, side) {                          // -> {G: the grid, e: its edge, ks: the cells along it}
  const span = (a, b) => Array.from({ length: b - a + 1 }, (_, i) => a + i);
  return { top: { G: g.H, e: s.r0, ks: span(s.c0, s.c1) }, bottom: { G: g.H, e: s.r1 + 1, ks: span(s.c0, s.c1) },
           left: { G: g.V, e: s.c0, ks: span(s.r0, s.r1) }, right: { G: g.V, e: s.c1 + 1, ks: span(s.r0, s.r1) } }[side];
}
function tbWallOf(t, s, side) {                             // -> {on: true, false or null (some drawn), w: its width, or null (several)}
  const { G, e, ks } = tbWallLines(tbGrids(t), s, side), vs = ks.map(k => G[e][k]), st = tbStroke(t);
  const on = vs.every(v => v !== false) ? true : vs.every(v => v === false) ? false : null, ws = vs.filter(v => v !== false).map(v => v === true ? st : v);
  return { on, w: ws.length && ws.every(x => Math.abs(x - ws[0]) < 0.01) ? ws[0] : null };
}
function tbSetWall(t, s, side, value) {                     // value: false (taken away) or its width (pt)
  const g = tbGrids(t), { G, e, ks } = tbWallLines(g, s, side);
  for (const k of ks) G[e][k] = value;
  tbSetGrids(t, g);
}
const tbEnd = (cell, k) => cell[k === "r" ? "r" : "c"] + (cell[k === "r" ? "rs" : "cs"] || 1) - 1;
function tbCover(t) {                                       // the cell over each place (its index in t.cells), or -1
  const cover = t.rows.map(() => t.cols.map(() => -1));
  t.cells.forEach((cell, i) => { for (let r = cell.r; r <= tbEnd(cell, "r"); r++) for (let c = cell.c; c <= tbEnd(cell, "c"); c++) if (cover[r]) cover[r][c] = i; });
  return cover;
}
function tbSpan(t, sel) {                                   // a range grown to take in every merged cell it cuts
  let { r0, c0, r1, c1 } = sel, grown = true;
  while (grown) {
    grown = false;
    for (const cell of t.cells) {
      const a = cell.r, b = tbEnd(cell, "r"), c = cell.c, d = tbEnd(cell, "c");
      if (a > r1 || b < r0 || c > c1 || d < c0) continue;
      if (a < r0) { r0 = a; grown = true; } if (b > r1) { r1 = b; grown = true; } if (c < c0) { c0 = c; grown = true; } if (d > c1) { c1 = d; grown = true; }
    }
  }
  return { r0, c0, r1, c1 };
}
const tbWhole = t => ({ r0: 0, c0: 0, r1: t.rows.length - 1, c1: t.cols.length - 1 });

// ---------- changing a table ----------
function tbInsert(t, axis, k) {                             // a row ("r") or column ("c") before index k, as its neighbour
  const g = tbGrids(t), sizes = axis === "r" ? t.rows : t.cols, n = sizes.length, ref = Math.min(k, n - 1);
  sizes.splice(k, 0, sizes[ref]);
  const [along, across] = axis === "r" ? [g.H, g.V] : [g.V, g.H];   // (the lines along the new one, and those crossing it)
  along.splice(k, 0, [...along[Math.min(k, along.length - 1)]]);
  for (const line of across) line.splice(k, 0, line[ref]);
  const [p, s] = axis === "r" ? ["r", "rs"] : ["c", "cs"];
  for (const cell of t.cells) { if (cell[p] >= k) cell[p]++; else if (tbEnd(cell, p) >= k) cell[s] = (cell[s] || 1) + 1; }
  if (axis === "r" && t.rowkeys) t.rowkeys.splice(k, 0, "");
  tbSetGrids(t, g);
}
function tbDelete(t, axis, k) {                             // a row or column taken out (what is in its cells too)
  const sizes = axis === "r" ? t.rows : t.cols;
  if (sizes.length < 2) return false;
  const g = tbGrids(t), [along, across] = axis === "r" ? [g.H, g.V] : [g.V, g.H], [p, s] = axis === "r" ? ["r", "rs"] : ["c", "cs"];
  sizes.splice(k, 1);
  along[k] = along[k].map((on, j) => on || along[k + 1][j]);   // (the line left between its neighbours: drawn if either was)
  along.splice(k + 1, 1);
  for (const line of across) line.splice(k, 1);
  t.cells = t.cells.filter(cell => {
    if (cell[p] === k && (cell[s] || 1) === 1) return false;
    if (cell[p] <= k && tbEnd(cell, p) >= k) { cell[s] = (cell[s] || 1) - 1; if (cell[s] === 1) delete cell[s]; }
    else if (cell[p] > k) cell[p]--;
    return true;
  });
  if (axis === "r" && t.rowkeys) t.rowkeys.splice(k, 1);
  tbSetGrids(t, g);
  return true;
}
// A column ("c") or row ("r") moved to a boundary (to: 0 … the count; before the one there); returns where each went
// (where[old] = new). What its cells hold and the lines across it go with it; the outer edges stay, and a line between
// two side by side before stays theirs. Between two that the move puts side by side, a line is drawn where either had
// one on that side, or (both sides were the table's edges) where the others have one there. (Nothing merged runs
// across it, nor across the boundary: tbMovable.)
function tbMove(t, axis, from, to) {
  const key = axis === "c" ? "cols" : "rows", N = t[key].length, order = [...t[key].keys()];   // (order[new] = old)
  order.splice(from, 1);
  order.splice(to > from ? to - 1 : to, 0, from);
  const where = [];
  order.forEach((old, i) => { where[old] = i; });
  const g = tbGrids(t), [along, across] = axis === "c" ? ["V", "H"] : ["H", "V"], L = g[along];   // (the lines between them; across them)
  t[key] = order.map(o => t[key][o]);
  g[across] = g[across].map(line => order.map(o => line[o]));
  g[along] = L.map((line, e) => {
    if (e === 0 || e === N) return line;
    const a = order[e - 1], b = order[e];
    if (b === a + 1) return L[a + 1];
    const sides = [a + 1 < N && L[a + 1], b > 0 && L[b]].filter(Boolean);
    return line.map((_, j) => (sides.length ? sides.map(s => s[j]) : L.filter((_, k) => k > 0 && k < N).map(l => l[j])).find(Boolean) || false);   // (its width too)
  });
  for (const cell of t.cells) cell[axis] = where[cell[axis]];
  tbSetGrids(t, g);
  return where;
}
const tbAcross = (t, axis, e) => t.cells.some(c => c[axis] < e && tbEnd(c, axis) >= e);   // (a merged cell runs across boundary e)
const tbMovable = (t, axis, k) => t[axis === "c" ? "cols" : "rows"].length > 1 && !tbAcross(t, axis, k) && !tbAcross(t, axis, k + 1);
// A row of a "which row" table moved: the letters stay where they are (in their cells, or beside the table, each by its
// row as before) and the right answer goes with its row, as when options swap what they hold. (list: the table's level)
function tbMoveRow(q, list, t, from, to) {
  if (!t.rowkeys) return tbMove(t, "r", from, to);
  const y0 = tbOffsets(t.rows), h0 = [...t.rows], kept = [], ans = t.rowkeys.indexOf(q.answer);
  for (const cell of t.cells) for (const o of [...(cell.children || [])]) if (o.t === "slot" && o.k === "key") { kept.push({ o, r: cell.r, c: cell.c }); cell.children.splice(cell.children.indexOf(o), 1); }
  const where = tbMove(t, "r", from, to), y1 = tbOffsets(t.rows), mid = (y, h, r) => y[r] + h[r] / 2;
  for (const { o, r, c } of kept) {                         // (back in the cell now there, as far down it as before)
    let cell = t.cells.find(x => x.r <= r && tbEnd(x, "r") >= r && x.c <= c && tbEnd(x, "c") >= c);
    if (!cell) t.cells.push(cell = { r, c, children: [] });
    o.y = round2(o.y + (t.rows[r] - h0[r]) / 2);
    (cell.children ||= []).push(o);
  }
  for (const o of list) {                                   // (beside the table: by the same row)
    const r = o.t === "slot" && o.k === "key" ? t.rowkeys.indexOf(o.key) : -1;
    if (r >= 0) o.y = round2(o.y + mid(y1, t.rows, r) - mid(y0, h0, r));
  }
  if (ans >= 0 && t.rowkeys[where[ans]]) q.answer = t.rowkeys[where[ans]];
  return where;
}
function tbMerge(t, sel) {                                  // the cells of a range made one (what they hold kept where it is)
  const { r0, c0, r1, c1 } = tbSpan(t, sel), cx = tbOffsets(t.cols), cy = tbOffsets(t.rows), kids = [];
  t.cells = t.cells.filter(cell => {
    if (cell.r < r0 || cell.r > r1 || cell.c < c0 || cell.c > c1) return true;
    for (const ch of cell.children || []) kids.push({ ...ch, x: round2(ch.x + cx[cell.c] - cx[c0]), y: round2(ch.y + cy[cell.r] - cy[r0]) });
    return false;
  });
  const cell = { r: r0, c: c0, children: kids };
  if (r1 > r0) cell.rs = r1 - r0 + 1;
  if (c1 > c0) cell.cs = c1 - c0 + 1;
  t.cells.push(cell);
  const g = tbGrids(t);
  for (let e = r0 + 1; e <= r1; e++) for (let c = c0; c <= c1; c++) g.H[e][c] = false;
  for (let e = c0 + 1; e <= c1; e++) for (let r = r0; r <= r1; r++) g.V[e][r] = false;
  tbSetGrids(t, g);
}
function tbSplit(t, sel) {                                  // merged cells in a range back to single ones, their lines drawn
  const { r0, c0, r1, c1 } = tbSpan(t, sel), g = tbGrids(t);
  for (const cell of t.cells) {
    if (cell.r < r0 || cell.r > r1 || cell.c < c0 || cell.c > c1 || ((cell.rs || 1) === 1 && (cell.cs || 1) === 1)) continue;
    for (let e = cell.r + 1; e <= tbEnd(cell, "r"); e++) for (let c = cell.c; c <= tbEnd(cell, "c"); c++) g.H[e][c] = true;
    for (let e = cell.c + 1; e <= tbEnd(cell, "c"); e++) for (let r = cell.r; r <= tbEnd(cell, "r"); r++) g.V[e][r] = true;
    delete cell.rs; delete cell.cs;
  }
  tbSetGrids(t, g);
}
function tbLines(t, sel, how) {                             // the picked cells' lines (or the whole table's): all, outside, inside, none
  const { r0, c0, r1, c1 } = sel ? tbSpan(t, sel) : tbWhole(t), g = tbGrids(t), cover = tbCover(t);
  const inMerged = (r, c, r2, c2) => cover[r]?.[c] >= 0 && cover[r][c] === cover[r2]?.[c2];
  for (let e = r0; e <= r1 + 1; e++) for (let c = c0; c <= c1; c++) {
    const outer = e === r0 || e === r1 + 1;
    if (how === "none") g.H[e][c] = false;
    else if ((how === "all" || how === (outer ? "outer" : "inner")) && !(!outer && inMerged(e - 1, c, e, c))) g.H[e][c] ||= true;   // (a drawn one keeps its width)
  }
  for (let e = c0; e <= c1 + 1; e++) for (let r = r0; r <= r1; r++) {
    const outer = e === c0 || e === c1 + 1;
    if (how === "none") g.V[e][r] = false;
    else if ((how === "all" || how === (outer ? "outer" : "inner")) && !(!outer && inMerged(r, e - 1, r, e))) g.V[e][r] ||= true;
  }
  tbSetGrids(t, g);
}
function tbToggle(t, axis, e, k) { const g = tbGrids(t), G = axis === "h" ? g.H : g.V; G[e][k] = !G[e][k]; tbSetGrids(t, g); }
function tbResize(t, axis, e, d, s0, pos0) {                // edge e of the columns ("c") or rows ("r") moved by d pt, from the sizes at the start
  const sizes = axis === "c" ? t.cols : t.rows, MIN = 6;
  for (let k = 0; k < s0.length; k++) sizes[k] = s0[k];
  if (e > 0 && e < s0.length) { const dd = Math.max(MIN - s0[e - 1], Math.min(s0[e] - MIN, d)); sizes[e - 1] = s0[e - 1] + dd; sizes[e] = s0[e] - dd; }
  else if (e === s0.length) sizes[e - 1] = Math.max(MIN, s0[e - 1] + d);
  else { const dd = Math.min(d, s0[0] - MIN); sizes[0] = s0[0] - dd; t[axis === "c" ? "x" : "y"] = pos0 + dd; }
  for (let k = 0; k < sizes.length; k++) sizes[k] = round2(sizes[k]);
}
function tbEven(t, axis, sel) {                             // the picked columns (or rows) shared out evenly (one picked: all of them)
  const sizes = axis === "c" ? t.cols : t.rows;
  let [a, b] = axis === "c" ? [sel?.c0 ?? 0, sel?.c1 ?? sizes.length - 1] : [sel?.r0 ?? 0, sel?.r1 ?? sizes.length - 1];
  if (a === b) [a, b] = [0, sizes.length - 1];
  const total = sum(sizes.slice(a, b + 1)), n = b - a + 1;
  for (let k = a; k <= b; k++) sizes[k] = round2(total / n);
}

// ---------- the picked table on the screen ----------
const tbPicked = () => { const one = edOne(), o = one && edObj(one); return o?.t === "table" ? { ref: one, t: o } : null; };
function tbGeom(sf, ref) {                                  // the table's lines in screen px on its sheet
  const fr = sf.frames.find(f => f.fk === ref.fk), el = fr?.el.querySelector(`[data-id="${ref.id}"]`), t = edFind(edObjects(ref.fk), ref.id);
  if (!el || !t) return null;
  const base = sf.el.getBoundingClientRect(), r = el.getBoundingClientRect(), s = sf.s;
  return { t, el, s, ox: r.left - base.left, oy: r.top - base.top, cx: tbOffsets(t.cols).map(v => r.left - base.left + v * s), cy: tbOffsets(t.rows).map(v => r.top - base.top + v * s) };
}
function tbCellAt(G, x, y) {                                // the cell (its span) under a point on the sheet, or null
  const c = G.cx.findIndex((v, k) => k < G.cx.length - 1 && x >= v && x < G.cx[k + 1]), r = G.cy.findIndex((v, k) => k < G.cy.length - 1 && y >= v && y < G.cy[k + 1]);
  if (c < 0 || r < 0) return null;
  return tbSpan(G.t, { r0: r, c0: c, r1: r, c1: c });
}
const tbInside = (G, x, y, m = 0) => x >= G.cx[0] - m && x <= G.cx[G.cx.length - 1] + m && y >= G.cy[0] - m && y <= G.cy[G.cy.length - 1] + m;
function tbOverlay(sf) {                                    // (edOverlay, after the outline of what is picked)
  const P = tbPicked();
  if (!P || !sf.frames.some(f => f.fk === P.ref.fk) || ED.showOrig) return;
  const G = tbGeom(sf, P.ref);
  if (!G) return;
  const g = tbGrids(G.t), parts = [], sel = ED.tbSel && edSame(ED.tbSel, P.ref) ? ED.tbSel : null;
  if (sel) parts.push(`<div class="ed-tbsel" style="left:${G.cx[sel.c0]}px;top:${G.cy[sel.r0]}px;width:${G.cx[sel.c1 + 1] - G.cx[sel.c0]}px;height:${G.cy[sel.r1 + 1] - G.cy[sel.r0]}px"></div>`);
  const cover = tbCover(G.t);
  g.H.forEach((row, e) => row.forEach((on, c) => {                                  // (a line inside a merged cell is not one)
    if (e > 0 && e < g.H.length - 1 && cover[e - 1][c] >= 0 && cover[e - 1][c] === cover[e][c]) return;
    parts.push(`<div class="ed-tbl h ${on ? "on" : "off"}" data-axis="h" data-e="${e}" data-k="${c}" style="left:${G.cx[c]}px;top:${G.cy[e]}px;width:${G.cx[c + 1] - G.cx[c]}px" title="${on ? "Take this line away" : "Draw this line"} (drag: a row's height)"></div>`);
  }));
  g.V.forEach((col, e) => col.forEach((on, r) => {
    if (e > 0 && e < g.V.length - 1 && cover[r][e - 1] >= 0 && cover[r][e - 1] === cover[r][e]) return;
    parts.push(`<div class="ed-tbl v ${on ? "on" : "off"}" data-axis="v" data-e="${e}" data-k="${r}" style="left:${G.cx[e]}px;top:${G.cy[r]}px;height:${G.cy[r + 1] - G.cy[r]}px" title="${on ? "Take this line away" : "Draw this line"} (drag: a column's width)"></div>`);
  }));
  // (bars along its top and left: a tap picks the column or the row, and on it picked, opens its menu)
  const whole = (a, k) => sel && (a === "c" ? sel.c0 === k && sel.c1 === k && sel.r0 === 0 && sel.r1 === G.t.rows.length - 1 : sel.r0 === k && sel.r1 === k && sel.c0 === 0 && sel.c1 === G.t.cols.length - 1);
  G.t.cols.forEach((_, c) => parts.push(`<div class="ed-tbbar col${whole("c", c) ? " on" : ""}" data-bar="c" data-k="${c}" style="left:${G.cx[c]}px;top:${G.cy[0] - 26}px;width:${G.cx[c + 1] - G.cx[c]}px" title="${whole("c", c) ? "The column's menu" : "Pick this column"} (drag to move it)">${whole("c", c) ? `<span class="ed-tbmore">${icon("more")}</span>` : ""}</div>`));
  G.t.rows.forEach((_, r) => parts.push(`<div class="ed-tbbar row${whole("r", r) ? " on" : ""}" data-bar="r" data-k="${r}" style="left:${G.cx[0] - 26}px;top:${G.cy[r]}px;height:${G.cy[r + 1] - G.cy[r]}px" title="${whole("r", r) ? "The row's menu" : "Pick this row"} (drag to move it)">${whole("r", r) ? `<span class="ed-tbmore">${icon("more")}</span>` : ""}</div>`));
  parts.push(`<div class="ed-tbcorner" style="left:${G.cx[0] - 26}px;top:${G.cy[0] - 26}px" title="Drag to move the table"></div>`);
  const right = G.cx[G.cx.length - 1], bottom = G.cy[G.cy.length - 1];   // (along its right side and its bottom: a column or a row added at the end)
  parts.push(`<button class="ed-tbadd col" data-tb="addcol" style="left:${right + 6}px;top:${G.cy[0]}px;height:${bottom - G.cy[0]}px" title="Add a column" aria-label="Add a column">${icon("plus")}</button>`,
             `<button class="ed-tbadd row" data-tb="addrow" style="left:${G.cx[0]}px;top:${bottom + 6}px;width:${right - G.cx[0]}px" title="Add a row" aria-label="Add a row">${icon("plus")}</button>`);
  sf.over.querySelector(".ed-selbox")?.classList.add("ed-tbpicked");   // (its tag above the bars)
  sf.over.insertAdjacentHTML("beforeend", parts.join(""));
}

// ---------- the pointer on a picked table ----------
// (edPointerDown asks first: true, the table's own; "move", a press that moves the table; false, the editor's as usual)
function tbPointerDown(ev, sf, at, base) {
  const P = tbPicked();
  if (!P || !sf.frames.some(f => f.fk === P.ref.fk)) return false;
  const G = tbGeom(sf, P.ref);
  if (!G) return false;
  const tgt = ev.target;
  if (tgt.closest(".ed-tbcorner")) return "move";
  const line = tgt.closest(".ed-tbl"), bar = tgt.closest(".ed-tbbar");
  if (line) { edPress = { ...base, sf, tb: "line", axis: line.dataset.axis, e: +line.dataset.e, k: +line.dataset.k, ref: P.ref, G }; ev.preventDefault(); return true; }
  if (bar) { edPress = { ...base, sf, tb: "bar", axis: bar.dataset.bar, k: +bar.dataset.k, ref: P.ref, G }; ev.preventDefault(); return true; }
  const inCells = ED.tbSel && edSame(ED.tbSel, P.ref);
  if (!inCells || !tbInside(G, at.x, at.y)) return false;    // (a table picked, not its cells: a drag moves it, a click picks a cell)
  const cell = tbCellAt(G, at.x, at.y);
  if (!cell) return false;
  const was = { ...ED.tbSel }, same = was.r0 === cell.r0 && was.c0 === cell.c0 && was.r1 === cell.r1 && was.c1 === cell.c1;
  edPress = { ...base, sf, tb: "cells", ref: P.ref, G, anchor: base.shift ? { r0: was.r0, c0: was.c0, r1: was.r0, c1: was.c0 } : cell, again: same, at };
  if (base.type !== "touch") { tbPickRange(P.ref, edPress.anchor, cell); ev.preventDefault(); }
  return true;
}
function tbPickRange(ref, a, b) {
  const t = edObj(ref);
  ED.tbSel = { fk: ref.fk, id: ref.id, ...tbSpan(t, { r0: Math.min(a.r0, b.r0), c0: Math.min(a.c0, b.c0), r1: Math.max(a.r1, b.r1), c1: Math.max(a.c1, b.c1) }) };
  edOverlay(); edPanels();
}
function tbPointerMove(ev) {
  const p = edPress, dx = ev.clientX - p.x, dy = ev.clientY - p.y;
  if (!p.moved && Math.hypot(dx, dy) < (ED_DRAG[p.type] ?? 4)) return;
  if (!p.moved) {
    p.moved = true;
    edScrolled(p);
    if (p.tb === "line") { edBegin(); const t = edFind(edObjects(p.ref.fk, ED.q), p.ref.id); p.s0 = [...(p.axis === "v" ? t.cols : t.rows)]; p.pos0 = p.axis === "v" ? t.x : t.y; }
    if (p.tb === "bar") tbMoveStart(p);
  }
  if (p.mv) return tbMoveDraw(p, ev);
  if (p.tb === "line") {                                    // (a line dragged: its column's width, or its row's height)
    const t = edFind(edObjects(p.ref.fk, ED.q), p.ref.id), sc = edScrolled(p), d = (p.axis === "v" ? dx + sc.x : dy + sc.y) / p.sf.s;
    tbResize(t, p.axis === "v" ? "c" : "r", p.e, d, p.s0, p.pos0);
    p.sf = edRebuild(p.sf);
    edOverlay();
    const G = tbGeom(p.sf, p.ref), k = p.axis === "v" ? Math.min(Math.max(p.e - 1, 0), t.cols.length - 1) : Math.min(Math.max(p.e - 1, 0), t.rows.length - 1);
    if (G) p.sf.over.insertAdjacentHTML("beforeend", `<span class="ed-measure ed-tbmeasure" style="left:${p.axis === "v" ? G.cx[p.e] : G.cx[0] + 40}px;top:${p.axis === "v" ? G.cy[0] - 22 : G.cy[p.e] + 4}px">${edNum(p.axis === "v" ? t.cols[k] : t.rows[k])} pt</span>`);
  } else if (p.tb === "cells") {
    const at = edAt(p.sf, ev), cell = tbCellAt(p.G, at.x, at.y);
    if (cell && p.type !== "touch") tbPickRange(p.ref, p.anchor, cell);
  }
}
function tbPointerUp(ev, p = edPress) {
  if (p.tb === "line") {
    if (p.moved) return edCommit();
    return edChange(q => tbToggle(edFind(edObjects(p.ref.fk, q), p.ref.id), p.axis, p.e, p.k));   // (a tap: the line drawn, or taken away)
  }
  if (p.mv) {                                               // (a column or row dragged: moved where the line showed)
    const { to } = p.mv, k = p.k;
    if (to == null || to === k || to === k + 1) return edOverlay();
    edChange(q => {
      const list = edListOf(edObjects(p.ref.fk, q), p.ref.id), t = edFind(list, p.ref.id);
      if (p.axis === "c") tbMove(t, "c", k, to); else tbMoveRow(q, list, t, k, to);
    });
    const n = to > k ? to - 1 : to, t = edObj(p.ref), one = tbLine(t, p.axis, n);
    return tbPickRange(p.ref, one, one);
  }
  if (p.tb === "bar" && !p.moved) {
    const whole = tbLine(edObj(p.ref), p.axis, p.k), s = ED.tbSel;
    if (!(s && edSame(s, p.ref) && s.r0 === whole.r0 && s.r1 === whole.r1 && s.c0 === whole.c0 && s.c1 === whole.c1)) return tbPickRange(p.ref, whole, whole);
    const bar = p.sf.over.querySelector(`.ed-tbbar[data-bar="${p.axis}"][data-k="${p.k}"]`)?.getBoundingClientRect();   // (picked: its menu, by the tap)
    if (bar) tbMenu(p.axis === "c" ? { left: ev.clientX, width: 0, top: bar.top, bottom: bar.bottom } : bar, p.axis);
  }
  if (p.tb === "cells" && !p.moved) {
    const at = edAt(p.sf, ev), cell = tbCellAt(p.G, at.x, at.y);
    if (!cell) return;
    if (p.again && !p.shift) return tbTypeIn(p.ref, cell, p.sf, at);   // (a click on the picked cell: typing in it)
    if (p.type === "touch") tbPickRange(p.ref, p.anchor, cell);
  }
}
const tbLine = (t, axis, k) => axis === "c" ? { r0: 0, r1: t.rows.length - 1, c0: k, c1: k } : { r0: k, r1: k, c0: 0, c1: t.cols.length - 1 };   // (a whole column or row)
function tbMoveStart(p) {                                  // a bar dragged: its column or row picked, and moved if it can be
  const t = edObj(p.ref), col = p.axis === "c";
  if (t[col ? "cols" : "rows"].length < 2) return;
  if (!tbMovable(t, p.axis, p.k)) return toast(`A merged cell runs across this ${col ? "column" : "row"}: split it first to move it`);
  const one = tbLine(t, p.axis, p.k), r = p.sf.el.getBoundingClientRect();
  tbPickRange(p.ref, one, one);
  p.mv = { to: null, off: (col ? p.x - r.left : p.y - r.top) - (col ? p.G.cx : p.G.cy)[p.k] };   // (where in it it was taken)
  document.body.classList.add("ed-dragging");
}
function tbMoveDraw(p, ev) {                                // the column or row with the pointer, a line at the boundary nearest its middle
  const G = p.G, t = edObj(p.ref), col = p.axis === "c", E = col ? G.cx : G.cy, F = col ? G.cy : G.cx;   // (along the move; across it)
  const at = edAt(p.sf, ev), start = (col ? at.x : at.y) - p.mv.off, size = E[p.k + 1] - E[p.k], mid = start + size / 2;
  let to = null;
  for (let e = 0; e < E.length; e++) if (!tbAcross(t, p.axis, e) && (to == null || Math.abs(E[e] - mid) < Math.abs(E[to] - mid))) to = e;
  p.mv.to = to;
  if (!p.mv.el?.isConnected) {                              // (made once: it as it prints, a copy of the table cut to it)
    const a = F[0], len = F[F.length - 1] - a;
    p.sf.over.insertAdjacentHTML("beforeend", `<div class="ed-tbmove at ${col ? "v" : "h"}" style="${col ? `top:${a - 12}px;height:${len + 24}px` : `left:${a - 12}px;width:${len + 24}px`}"></div>`   // (the line under the copy, its ends out)
      + `<div class="ed-tbmove" style="${col ? `top:${a}px;width:${size}px;height:${len}px` : `left:${a}px;width:${len}px;height:${size}px`}"><div class="ed-tbmovein" style="transform:scale(${G.s})"></div></div>`);
    const [line, el] = p.sf.over.querySelectorAll(".ed-tbmove"), copy = G.el.cloneNode(true), off = `${-(E[p.k] - E[0]) / G.s}px`;
    Object.assign(copy.style, { left: col ? off : "0px", top: col ? "0px" : off });
    if (!col && t.rowkeys) for (const c of t.cells) for (const o of c.children || []) if (o.t === "slot" && o.k === "key") copy.querySelector(`[data-id="${o.id}"]`)?.style.setProperty("visibility", "hidden");   // (the letters stay)
    el.firstChild.appendChild(copy);
    Object.assign(p.mv, { el, line });
  }
  p.mv.el.style[col ? "left" : "top"] = `${start}px`;
  p.mv.line.hidden = to === p.k || to === p.k + 1;
  p.mv.line.style[col ? "left" : "top"] = `${E[to]}px`;
}
function tbPickCellAt(sf, at) {                             // a click again on a picked table: the cell under it
  const P = tbPicked(), G = P && tbGeom(sf, P.ref), cell = G && tbCellAt(G, at.x, at.y);
  if (!cell) return false;
  tbPickRange(P.ref, cell, cell);
  return true;
}
function tbTypeIn(ref, cell, sf, at) {                      // typing in a cell: its text, or a new one (Esc: back to the cell)
  ref = { fk: ref.fk, id: ref.id };
  const t = edObj(ref), c = t.cells.find(x => x.r === cell.r0 && x.c === cell.c0), span = { r0: cell.r0, c0: cell.c0, r1: cell.r1, c1: cell.c1 };
  const txt = c?.children?.find(o => o.t === "text");
  const column = t.cells.filter(x => x.c === cell.c0 && x !== c).flatMap(x => x.children || []).filter(o => o.t === "text");
  if (txt) {
    txBegin({ fk: ref.fk, id: txt.id }, at && sf ? at : null, "point");
    const like = txHasText(txt) ? null : column.find(txHasText);   // (an empty one: in the column's face)
    const font = like?.paras[0].runs.find(r => "s" in r)?.font;
    if (ET && font) ET.style = { font };
  } else {
    const id = `o${edMaxId() + 1}`, cx = tbOffsets(t.cols), cy = tbOffsets(t.rows), st = edStyle(ref.fk);
    const w = cx[cell.c1 + 1] - cx[cell.c0] - 8, h = cy[cell.r1 + 1] - cy[cell.r0];
    // set as the column's other cells set theirs (their alignment, inset and face: a code column's code); in a marking
    // row with none, left and at the top, as a scheme's answers are; else centred
    const like = column.find(o => o.paras?.[0]);
    const marking = edSplit(ref.fk)[0] === "ms", runSt = like?.paras[0].runs?.find(r => "s" in r);
    const align = like ? like.paras[0].align : marking ? undefined : "c";
    const y = like ? like.y : tbTextY(h, st, marking);
    edChange(q => {
      const tt = edFind(edObjects(ref.fk, q), ref.id);
      let cc = tt.cells.find(x => x.r === cell.r0 && x.c === cell.c0);
      if (!cc) { cc = { r: cell.r0, c: cell.c0, children: [] }; tt.cells.push(cc); }
      (cc.children ||= []).push({ id, t: "text", x: like ? like.x : 4, y, w: Math.max(10, w), paras: [{ ...(align ? { align } : {}), runs: [] }] });
    });
    txBegin({ fk: ref.fk, id }, null);
    if (ET && runSt?.font) ET.style = { font: runSt.font };   // (a code column: typed in its code face)
  }
  if (ET) ET.cell = { ref, at: span };
}
function tbTab(d) {                                         // Tab: the next cell (Shift: the one before)
  const P = tbPicked(), s = ED.tbSel;
  if (!P || !s) return false;
  const cover = tbCover(P.t), seen = [];
  for (let r = 0; r < P.t.rows.length; r++) for (let c = 0; c < P.t.cols.length; c++) { const k = cover[r][c]; const key = k >= 0 ? `cell${k}` : `${r},${c}`; if (!seen.some(x => x.key === key)) seen.push({ key, r, c }); }
  const i = seen.findIndex(x => x.r === s.r0 && x.c === s.c0), next = seen[(i + d + seen.length) % seen.length];
  const cell = tbSpan(P.t, { r0: next.r, c0: next.c, r1: next.r, c1: next.c });
  tbPickRange(P.ref, cell, cell);
  return true;
}
const tbInSel = (s, c) => c.r >= s.r0 && c.r <= s.r1 && c.c >= s.c0 && c.c <= s.c1;
function tbClear() {                                        // Delete with cells picked: what they hold taken out
  const s = ED.tbSel;
  const inside = c => tbInSel(s, c), slots = c => (c.children || []).filter(o => o.t === "slot");   // (their slots kept)
  edChange(q => { const t = edFind(edObjects(s.fk, q), s.id); t.cells = t.cells.filter(c => !inside(c) || c.rs > 1 || c.cs > 1 || slots(c).length).map(c => inside(c) ? { ...c, children: slots(c) } : c); });
}

// ---------- the actions (bars' menus, the panel, the right-click menu) ----------
function tbAction(v) {
  const P = tbPicked();
  if (!P) return;
  const s = ED.tbSel && edSame(ED.tbSel, P.ref) ? ED.tbSel : null, ref = P.ref;
  const at = { above: ["r", s ? s.r0 : 0], below: ["r", s ? s.r1 + 1 : P.t.rows.length], left: ["c", s ? s.c0 : 0], right: ["c", s ? s.c1 + 1 : P.t.cols.length],
                addrow: ["r", P.t.rows.length], addcol: ["c", P.t.cols.length] }[v];
  const T = q => edFind(edObjects(ref.fk, q), ref.id);
  if (at) {
    edChange(q => { tbInsert(T(q), at[0], at[1]); tbFillLine(T(q), q, ref.fk, ...at); });
    const n = at[1];
    const sel = at[0] === "r" ? { r0: n, r1: n, c0: 0, c1: edObj(ref).cols.length - 1 } : { c0: n, c1: n, r0: 0, r1: edObj(ref).rows.length - 1 };
    return tbPickRange(ref, sel, sel);
  }
  if (v === "delrow" || v === "delcol") {
    const axis = v === "delrow" ? "r" : "c", [a, b] = s ? (axis === "r" ? [s.r0, s.r1] : [s.c0, s.c1]) : [0, -1];
    if (!s) return toast(`Pick a cell in the ${axis === "r" ? "row" : "column"} first`);
    if ((axis === "r" ? P.t.rows.length : P.t.cols.length) - (b - a + 1) < 1) return toast(`A table keeps one ${axis === "r" ? "row" : "column"} at least: delete the table instead`);
    ED.tbSel = null;
    return edChange(q => { for (let k = b; k >= a; k--) tbDelete(T(q), axis, k); });
  }
  if (v === "merge") { if (!s || (s.r0 === s.r1 && s.c0 === s.c1)) return toast("Pick two cells or more to merge them (a drag across them, or Shift-click)"); edChange(q => tbMerge(T(q), s)); return tbPickRange(ref, { r0: s.r0, c0: s.c0, r1: s.r0, c1: s.c0 }, { r0: s.r0, c0: s.c0, r1: s.r0, c1: s.c0 }); }
  if (v === "split") return edChange(q => tbSplit(T(q), s || tbWhole(P.t)));
  if (v.startsWith("lines-")) return edChange(q => tbLines(T(q), s, v.slice(6)));
  if (v === "evencols" || v === "evenrows") return edChange(q => tbEven(T(q), v === "evencols" ? "c" : "r", s));
}
function tbMenu(r, axis) {                                  // a bar's menu (r: where, a rect): insert, delete, share out evenly
  if (!tbPicked()) return;
  const item = (v, ic, l) => `<button class="pop-item" data-tb="${v}">${icon(ic)}<span class="pi-main"><b>${l}</b></span></button>`;
  edPop({ getBoundingClientRect: () => r }, axis === "c"
    ? `<div class="pop-list">${item("left", "left", "Insert a column left")}${item("right", "right", "Insert a column right")}${item("evencols", "sliders", "Same widths")}<div class="pop-sep"></div>${item("delcol", "trash", "Delete the column")}</div>`
    : `<div class="pop-list">${item("above", "up", "Insert a row above")}${item("below", "down", "Insert a row below")}${item("evenrows", "sliders", "Same heights")}<div class="pop-sep"></div>${item("delrow", "trash", "Delete the row")}</div>`);
}
function tbMenuItems() {                                    // the right-click menu's, for a picked table
  const P = tbPicked();
  if (!P) return "";
  const s = ED.tbSel && edSame(ED.tbSel, P.ref) ? ED.tbSel : null, merged = s && P.t.cells.some(c => tbInSel(s, c) && ((c.rs || 1) > 1 || (c.cs || 1) > 1));
  const item = (v, ic, l, dis = false) => `<button class="pop-item" data-tb="${v}" ${dis ? "disabled" : ""}>${icon(ic)}<span class="pi-main"><b>${l}</b></span></button>`;
  return `${item("above", "up", "Insert a row above")}${item("below", "down", "Insert a row below")}${item("left", "left", "Insert a column left")}${item("right", "right", "Insert a column right")}
    ${item("delrow", "trash", "Delete the row", !s)}${item("delcol", "trash", "Delete the column", !s)}${item("merge", "group", "Merge the cells", !s || (s.r0 === s.r1 && s.c0 === s.c1))}${item("split", "ungroup", "Split the cell", !merged)}<div class="pop-sep"></div>`;
}
// The picked cells' walls, a menu from Walls ▾ (the maintainer, 2026-11-05: the four stacked made the bars' row tall),
// open while they are changed (tbWallsSync)
const tbWhat = s => s.r0 === s.r1 && s.c0 === s.c1 ? `the cell in row ${s.r0 + 1}, column ${s.c0 + 1}` : `${(s.r1 - s.r0 + 1) * (s.c1 - s.c0 + 1)} cells`;
function tbWallsHtml(o, s) {
  return `<div class="ed-fld"><span>Walls of ${tbWhat(s)}</span><div class="ed-walls">${TB_WALLS.map(([side, l]) => {   // (each: drawn or not, its thickness)
    const w = tbWallOf(o, s, side);
    return `<div class="ed-wall">${checkbox(`data-tbwall="${side}" ${w.on ? "checked" : ""}`, l)}<span class="field ed-num"><input inputmode="decimal" data-tbwallw="${side}" value="${w.on !== false && w.w != null ? edNum(w.w) : ""}" placeholder="${w.on === null ? "some" : ""}" aria-label="${l} wall's thickness"><i>pt</i></span></div>`;
  }).join("")}</div></div>`;
}
function tbWallsSync(skip) {                                // the open menu's checks and thicknesses as the table now has them
  const P = tbPicked(), s = P && ED.tbSel && edSame(ED.tbSel, P.ref) ? ED.tbSel : null, pop = $(".ed-wallspop");
  if (!pop) return;
  if (!s) return edPopClose();
  for (const [side] of TB_WALLS) {
    const w = tbWallOf(P.t, s, side), c = pop.querySelector(`[data-tbwall="${side}"]`), n = pop.querySelector(`[data-tbwallw="${side}"]`);
    c.checked = !!w.on;
    if (n !== skip) { n.value = w.on !== false && w.w != null ? edNum(w.w) : ""; n.placeholder = w.on === null ? "some" : ""; }
  }
}
function tbPanelHtml(o) {                                   // the panel for a picked table
  const s = ED.tbSel && edSame(ED.tbSel, edOne()) ? ED.tbSel : null, r = s || tbWhole(o);
  const merged = o.cells.some(c => c.r >= r.r0 && c.r <= r.r1 && c.c >= r.c0 && c.c <= r.c1 && ((c.rs || 1) > 1 || (c.cs || 1) > 1));
  const what = s ? tbWhat(s) : "the whole table";
  const lines = [["all", "All"], ["outer", "Outside"], ["inner", "Inside"], ["none", "None"]].map(([v, l]) => `<button class="btn sm" data-tb="lines-${v}">${l}</button>`).join("");
  const field = (lbl, axis, k, v) => `<label class="ed-fld"><span>${lbl}</span><span class="field ed-num"><input inputmode="decimal" data-tbsize="${axis}" data-k="${k}" value="${edNum(v)}"><i>pt</i></span></label>`;
  const sizes = s ? `<div class="ed-grid2">${field(s.c0 === s.c1 ? `Column ${s.c0 + 1} width` : "Width", "c", s.c0, o.cols[s.c0])}${field(s.r0 === s.r1 ? `Row ${s.r0 + 1} height` : "Height", "r", s.r0, o.rows[s.r0])}</div>` : "";
  const walls = s ? `<button class="btn sm ed-wallsbtn" data-tb="walls" aria-haspopup="true">Walls${icon("down", "caret")}</button>` : "";   // (its four in a menu: tbWallsHtml)
  return `<p class="hint">${plural(o.cols.length, "column")} and ${plural(o.rows.length, "row")}${o.rowkeys ? ", its rows the options A to E" : ""}. ${s ? `Picked: ${what}.` : "Click it again to pick a cell, drag across cells for several."} Tap a line on it to draw it or take it away; drag a line to resize.</p>
    ${sizes}
    <div class="ed-fld"><span>Lines</span><div class="ed-btnrow">${lines}</div></div>
    ${walls}
    <div class="ed-fld"><span>Cells</span><div class="ed-btnrow">${btn("Merge", "group", { sm: true, attrs: `data-tb="merge" ${s && !(s.r0 === s.r1 && s.c0 === s.c1) ? "" : "disabled"}` })}${btn("Split", "ungroup", { sm: true, attrs: `data-tb="split" ${merged ? "" : "disabled"}` })}
      ${btn("Same widths", "", { sm: true, attrs: 'data-tb="evencols"' })}</div></div>`;
}
document.addEventListener("click", ev => {
  const t = ev.target.closest("[data-tb]");
  if (!t || t.disabled) return;
  ev.preventDefault();
  edPopClose();
  if (t.dataset.tb !== "walls") return tbAction(t.dataset.tb);
  const P = tbPicked();                                     // (Walls ▾: its menu under it)
  if (P && ED.tbSel && edSame(ED.tbSel, P.ref)) edPop(t, tbWallsHtml(P.t, ED.tbSel), "ed-wallspop");
});
document.addEventListener("change", ev => {                 // a picked block's wall drawn or not, or its thickness typed
  const t = ev.target, side = t.dataset.tbwall || t.dataset.tbwallw, P = tbPicked(), s = P && ED.tbSel && edSame(ED.tbSel, P.ref) ? ED.tbSel : null;
  if (!side || !s) return;
  const w = parseFloat(String(t.value).replace(",", "."));
  if (t.dataset.tbwallw && !(Number.isFinite(w) && w > 0 && w <= 12)) return;
  const value = t.dataset.tbwall ? (t.checked ? tbWallOf(P.t, s, side).w ?? tbStroke(P.t) : false) : round2(w);
  edChange(q => tbSetWall(edFind(edObjects(P.ref.fk, q), P.ref.id), s, side, value));
  tbWallsSync(t);
});
document.addEventListener("change", ev => {                 // a picked column's width, or row's height, typed
  const t = ev.target;
  if (!t.dataset.tbsize) return;
  const v = parseFloat(String(t.value).replace(",", ".")), P = tbPicked();
  if (!P || !Number.isFinite(v) || v < 6) return;
  edChange(q => { const tt = edFind(edObjects(P.ref.fk, q), P.ref.id); (t.dataset.tbsize === "c" ? tt.cols : tt.rows)[+t.dataset.k] = v; });
});
// An empty text for a cell of w by h, set as a table's cells are: at the top as a scheme's answers in a marking row, else
// centred
const tbTextY = (h, st, marking) => marking ? 2 : Math.max(0, Math.round((h - st.size * st.lf) / 2 * 10) / 10);   // (a cell's text: at the top of a marking row's, else centred)
function tbCellText(id, w, h, fk) {
  const st = edStyle(fk), marking = edSplit(fk)[0] === "ms";
  return { id, t: "text", x: 4, y: tbTextY(h, st, marking), w: Math.max(10, w - 8), paras: [{ ...(marking ? {} : { align: "c" }), runs: [] }] };
}
function tbNew(at) {                                        // Add › Table: three columns and three rows, every line drawn, each cell a text
  let n = edMaxId() + 1;                                    // (the table's own id, edPlace's, first)
  const cells = [0, 1, 2].flatMap(r => [0, 1, 2].map(c => ({ r, c, children: [tbCellText(`o${++n}`, 80, 22, at.fk)] })));
  edPlace({ t: "table", cols: [80, 80, 80], rows: [22, 22, 22], cells, rules: { h: [0, 1, 2, 3].map(e => [e, 0, 3]), v: [0, 1, 2, 3].map(e => [e, 0, 3]) } }, 66, at);
}
function tbFillLine(t, q, fk, axis, k) {                    // a row or column added: a text in each of its cells (a merged cell over it stays)
  let n = edMaxId(q);
  const cover = tbCover(t), rows = axis === "r" ? [k] : t.rows.map((_, r) => r), cols = axis === "c" ? [k] : t.cols.map((_, c) => c);
  for (const r of rows) for (const c of cols) if ((cover[r]?.[c] ?? -1) < 0) t.cells.push({ r, c, children: [tbCellText(`o${++n}`, t.cols[c], t.rows[r], fk)] });
}

// ---------- options: contents swapped ----------
function optGroups(q = ED.q) { return (q.pieces.stem?.objects || []).filter(o => o.t === "group" && o.role === "option"); }
function optSwap(letter) {                                  // the picked option's contents and another's, swapped (the letters stay)
  const one = edOne(), o = edSelObj();
  if (!o || o.role !== "option" || o.key === letter) return;
  const a = o.key;
  edChange(q => {
    const A = optGroups(q).find(g => g.key === a), B = optGroups(q).find(g => g.key === letter);
    if (!A || !B) return;
    const ka = A.children.filter(c => c.t === "slot"), kb = B.children.filter(c => c.t === "slot");
    const ca = A.children.filter(c => c.t !== "slot"), cb = B.children.filter(c => c.t !== "slot");
    A.children = [...ka, ...cb]; B.children = [...kb, ...ca];
    [A.w, B.w] = [B.w, A.w]; [A.h, B.h] = [B.h, A.h];
    if (q.answer === a) q.answer = letter; else if (q.answer === letter) q.answer = a;   // (the right answer goes with its contents)
  });
  ED.sels = [one];
  edSelect(one, { keepInside: true });
  toast(`${a} and ${letter} swapped`, edUndoThis());
}
