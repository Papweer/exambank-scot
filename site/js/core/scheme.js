// A question's marking scheme drawn as the papers print it (docs/data_format.md: "Marking schemes are rows; the
// table is drawn"): one table per question, the grey header row, then a row per marking piece in part order. The
// question column has three narrow columns: the number on the question's first row, a part label on its part's
// first row, a sub-part label on each of its rows with a sub-sub-part label under it ("(i)" over "(A)"). Each row's
// body is drawn as printed, crossing its column rules where the paper does; the columns keep their printed widths
// and order, under the modern titles (Expected response, Max mark, Additional guidance; an old scheme's question
// total is not in the data), or under the titles the scheme prints where the data gives them (a column's title:
// Mathematics' "Generic scheme", "Illustrative scheme", "Max mark"); the rule between the question column and the
// body runs where the paper draws it (lrules: a Mathematics scheme's notes cross it). Labels, rules and the header are
// drawn here, never stored.
//   renderScheme(q, opts) -> HTMLElement | null   (q: a question file; opts as renderPiece's, and for a built paper:
//     num, the number on its first row (default the paper's own; "" for none); keep(key), the rows drawn (default
//     all); labels, part label -> the label shown (parts relabelled); header, the grey header row (default true))
import { renderPiece, renderRules, frameHeight } from "./piece.js";

export const LABEL_W = 28.33;                                     // pt: each of the question column's three columns
const FAMILY = "sqa-font";
const RULE = 0.5;                                          // pt
const HEADER_FILL = "#d9d9d9";
const HEADER_H = 34;                                       // pt: the header row
const LABEL_TOP = 3;                                       // pt: a label's line from its row's top
const LABEL_PAD = 4;                                       // pt: a label's text from its column's sides
const TITLES = { response: "Expected response", marks: "Max<br>mark", guidance: "Additional guidance" };

function labelsOf(key) {
  const parts = key === "q" ? [] : key.split(".");
  return { part: parts[0] ? `(${parts[0]})` : "", sub: parts[1] ? `(${parts[1]})` : "", subsub: parts[2] ? `(${parts[2]})` : "" };
}

function box(x, y, w, h, css = {}) {
  const el = document.createElement("div");
  Object.assign(el.style, { position: "absolute", left: `${x}px`, top: `${y}px`, width: `${w}px`, height: `${h}px`, ...css });
  return el;
}

// The table is laid out here (each row as tall as its body or its labels) and every line of it is one SVG path, the
// header's and the frame's with the rows' printed column rules: lines drawn two ways (borders snapped to whole
// pixels, rules where they fall) part by a pixel under a zoom.
// a question's marking rows that print (something in them, or a mark), in its parts' order (keep: those kept)
export function schemeRows(q, keep = null) {
  const pieces = q.ms || {}, order = ["q", ...(q.parts || []).map(p => p.label)];
  const rank = k => { const i = order.indexOf(k); return i < 0 ? order.length : i; };
  return Object.keys(pieces).filter(k => { const r = pieces[k].row; return r && (r.body.objects.length || r.marks) && (!keep || keep(k)); })
    .sort((a, b) => rank(a) - rank(b) || (a < b ? -1 : 1));
}
export function renderScheme(q, opts = {}) {
  const { num = `${q.source.q}.`, keep = null, labels = null, header = true, ...pieceOpts } = opts;
  const pieces = q.ms || {};
  const keys = schemeRows(q, keep);
  if (!keys.length) return null;
  const style = q.ms_style;
  const line = style.size * style.lf;
  const font = { fontFamily: FAMILY, fontSize: `${style.size}px`, lineHeight: `${line}px`, color: "#000" };
  const cols = pieces[keys[0]].row.cols;                   // the question's columns (its first row's, as printed)
  const x0 = 3 * LABEL_W;
  const xs = [x0];
  for (const c of cols) xs.push(xs[xs.length - 1] + c.w);
  const width = xs[xs.length - 1];

  const el = document.createElement("div");
  el.className = "scheme";
  const top = header ? HEADER_H : 0;
  if (header) el.appendChild(box(0, 0, width, HEADER_H, { background: HEADER_FILL }));
  const title = (x, w, html) => {                           // a header title, centred in its column
    const t = box(x, 0, w, HEADER_H, { ...font, fontWeight: "bold", display: "flex", alignItems: "center",
                                        justifyContent: "center", textAlign: "center", padding: "0 3px",
                                        boxSizing: "border-box" });
    t.innerHTML = html;
    el.appendChild(t);
  };
  if (header) {
    title(0, x0, "Question");
    cols.forEach((c, k) => title(xs[k], c.w, c.title ? c.title.replace(/[&<>]/g, ch => `&#${ch.charCodeAt(0)};`) : TITLES[c.role] ?? ""));
  }
  const segs = header ? [[0, 0, width, 0], [0, HEADER_H, width, HEADER_H], ...xs.map(x => [x, 0, x, HEADER_H]), [0, 0, 0, HEADER_H]] : [[0, 0, width, 0]];

  let y = top, lastPart = null;
  keys.forEach((key, n) => {
    const { part, sub, subsub } = labelsOf(labels?.[key] ?? key);
    const row = pieces[key].row, bodyH = frameHeight(row.body, style);
    const h = Math.max(Math.ceil(bodyH), LABEL_TOP + line * (subsub ? 2 : 1));
    const label = (k, text, css = {}) => {
      if (!text) return;
      const t = box(k * LABEL_W + LABEL_PAD, y + LABEL_TOP, LABEL_W - 2 * LABEL_PAD, h - LABEL_TOP, { ...font, ...css });
      t.innerHTML = text;
      el.appendChild(t);
    };
    label(0, n === 0 ? num : "", { fontWeight: "bold" });
    label(1, part && part !== lastPart ? part : "");
    label(2, sub ? (subsub ? `${sub}<br>${subsub}` : sub) : "", { textAlign: "right" });
    lastPart = part;
    if (row.body.objects.length) {                          // the body, as printed, across the content columns
      const body = renderPiece({ ...row.body, w: row.body.w }, style, pieceOpts);
      Object.assign(body.style, { position: "absolute", left: `${x0}px`, top: `${y}px`, height: `${h}px`, background: "transparent" });
      body.dataset.piece = key;                             // (what the review page marks in)
      el.appendChild(body);
    }
    for (const [x, y0, y1] of row.body.rules)               // its column rules where the paper draws them (one
      segs.push([x0 + x, y + y0, x0 + x, y + (y1 >= row.body.h - 0.01 ? h : y1)]);   // reaching its body's
    segs.push([0, y, 0, y + h]);                            // bottom reaches the row's)
    for (const [y0, y1] of row.body.lrules || [[0, h]]) {   // (the question column's rules where the paper draws the
      const end = y + (y1 >= row.body.h - 0.01 ? h : y1);  // body's left one: a note across the table stops them, the
      for (let k = 1; k <= 3; k++) segs.push([k * LABEL_W, y + y0, k * LABEL_W, end]);   // row above it ruled off)
      if (end < y + h) segs.push([0, end, x0, end]);
    }
    segs.push([width, y, width, y + h]);
    y += h;
    segs.push([0, y, width, y]);
  });
  Object.assign(el.style, { position: "relative", width: `${width}px`, height: `${y}px`, background: "#fff" });
  el.appendChild(renderRules(segs, RULE, width, y, "square"));
  return el;
}
