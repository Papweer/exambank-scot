// A question's marking scheme drawn as the papers print it (docs/editor_plan.md, "Marking schemes are rows; the
// table is drawn"): one table per question, the grey header row, then a row per marking piece in part order. The
// question column has three narrow columns: the number on the question's first row, a part label on its part's
// first row, a sub-part label on each of its rows with a sub-sub-part label under it ("(i)" over "(A)"). Each row's
// body is drawn as printed, crossing its column rules where the paper does; the columns keep their printed widths
// and order, under the modern titles (Expected response, Max mark, Additional guidance; an old scheme's outer
// margin, the question's total, untitled). Labels, rules and the header are drawn here, never stored.
//   renderScheme(q, opts) -> HTMLElement | null   (q: a question file; opts as renderPiece's)
import { renderPiece } from "./piece.js";

const LABEL_W = 28.33;                                     // pt: each of the question column's three columns
const FAMILY = "sqa-font";
const RULE = 0.5;                                          // pt
const HEADER_FILL = "#d9d9d9";
const TITLES = { response: "Expected response", marks: "Max<br>mark", guidance: "Additional guidance", total: "" };

function labelsOf(key) {
  const parts = key === "q" ? [] : key.split(".");
  return { part: parts[0] ? `(${parts[0]})` : "", sub: parts[1] ? `(${parts[1]})` : "", subsub: parts[2] ? `(${parts[2]})` : "" };
}

function cell(tag, css = {}) {
  const el = document.createElement(tag);
  Object.assign(el.style, { border: `${RULE}px solid #000`, padding: "0", verticalAlign: "top", ...css });
  return el;
}

export function renderScheme(q, opts = {}) {
  const pieces = q.ms || {};
  const order = ["q", ...(q.parts || []).map(p => p.label)];
  const rank = k => { const i = order.indexOf(k); return i < 0 ? order.length : i; };
  const keys = Object.keys(pieces).filter(k => {
    const r = pieces[k].row;
    return r && (r.body.objects.length || r.marks);
  }).sort((a, b) => rank(a) - rank(b) || (a < b ? -1 : 1));
  if (!keys.length) return null;
  const style = q.ms_style;
  const font = { fontFamily: FAMILY, fontSize: `${style.size}px`, lineHeight: `${style.size * style.lf}px`, color: "#000" };
  const cols = pieces[keys[0]].row.cols;                   // the question's columns (its first row's, as printed)

  const table = document.createElement("table");
  const width = 3 * LABEL_W + cols.reduce((s, c) => s + c.w, 0);
  Object.assign(table.style, { borderCollapse: "collapse", tableLayout: "fixed", background: "#fff", width: `${width}px` });
  const cg = document.createElement("colgroup");
  for (const w of [LABEL_W, LABEL_W, LABEL_W, ...cols.map(c => c.w)]) {
    const c = document.createElement("col");
    c.style.width = `${w}px`;
    cg.appendChild(c);
  }
  table.appendChild(cg);

  const head = document.createElement("tr");                // the header
  const hcss = { ...font, background: HEADER_FILL, fontWeight: "bold", textAlign: "center", verticalAlign: "middle",
                 height: "34px", padding: "0 3px" };
  const qh = cell("th", hcss);
  qh.textContent = "Question";
  qh.colSpan = 3;
  head.appendChild(qh);
  for (const c of cols) {
    const th = cell("th", hcss);
    th.innerHTML = TITLES[c.role] ?? "";
    head.appendChild(th);
  }
  table.appendChild(head);

  let lastPart = null;
  keys.forEach((key, n) => {
    const { part, sub, subsub } = labelsOf(key);
    const row = pieces[key].row;
    const tr = document.createElement("tr");
    const lcss = { ...font, padding: "3px 4px 0" };
    const num = cell("td", { ...lcss, fontWeight: "bold" });
    num.textContent = n === 0 ? `${q.source.q}.` : "";
    const p = cell("td", lcss);
    p.textContent = part && part !== lastPart ? part : "";
    const s = cell("td", { ...lcss, textAlign: "right" });
    if (sub) s.innerHTML = subsub ? `${sub}<br>${subsub}` : sub;
    tr.append(num, p, s);
    lastPart = part;
    const td = cell("td");                                  // the body, as printed, across the content columns
    td.colSpan = cols.length;
    const box = document.createElement("div");
    const h = Math.ceil(row.body.h);
    Object.assign(box.style, { position: "relative", height: `${h}px` });
    if (row.body.objects.length) {
      const el = renderPiece({ ...row.body, w: row.body.w }, style, opts);
      Object.assign(el.style, { position: "absolute", left: "0", top: "0", height: `${h}px`, background: "transparent" });
      box.appendChild(el);
    }
    for (const x of row.body.rules) {                       // its column rules (the paper's, under what crosses them)
      const r = document.createElement("div");
      Object.assign(r.style, { position: "absolute", left: `${x - RULE / 2}px`, top: "0", bottom: "0",
                               width: `${RULE}px`, background: "#000" });
      box.appendChild(r);
    }
    td.appendChild(box);
    tr.appendChild(td);
    table.appendChild(tr);
  });
  return table;
}
