// A question's marking scheme drawn as the modern papers print it (docs/editor_plan.md, "Marking schemes are rows;
// the table is drawn"): one table per question, the grey header row (Question | Expected response | Max mark |
// Additional guidance), then a row per marking piece in part order. The question column has three narrow columns:
// the number on the question's first row, a part label on its part's first row, a sub-part label on each of its rows
// with a sub-sub-part label under it ("(i)" over "(A)"). Labels, rules and widths are drawn here, never stored.
//   renderScheme(q, opts) -> HTMLElement | null   (q: a question file; opts as renderPiece's)
import { renderPiece } from "./piece.js";

export const COLS = { label: 28.33, response: 192.8, marks: 39.7, guidance: 192.8 };   // pt (1 CSS px = 1 pt)
const FAMILY = "sqa-font";
const RULE = 0.5;                                          // pt
const HEADER_FILL = "#d9d9d9";
const PAD = { top: 2, bottom: 5 };                         // pt round a row's cells (the frames carry their own left)

function labelsOf(key) {
  const parts = key === "q" ? [] : key.split(".");
  return { part: parts[0] ? `(${parts[0]})` : "", sub: parts[1] ? `(${parts[1]})` : "", subsub: parts[2] ? `(${parts[2]})` : "" };
}

function cell(tag, css = {}, text = "") {
  const el = document.createElement(tag);
  Object.assign(el.style, { border: `${RULE}px solid #000`, padding: "0", verticalAlign: "top", ...css });
  if (text) el.textContent = text;
  return el;
}

export function renderScheme(q, opts = {}) {
  const pieces = q.ms || {};
  const order = ["q", ...(q.parts || []).map(p => p.label)];
  const rank = k => { const i = order.indexOf(k); return i < 0 ? order.length : i; };
  const keys = Object.keys(pieces).filter(k => {
    const r = pieces[k].row;
    return r && (r.response.objects.length || r.guidance.objects.length || r.marks);
  }).sort((a, b) => rank(a) - rank(b) || (a < b ? -1 : 1));
  if (!keys.length) return null;
  const style = q.ms_style;
  const font = { fontFamily: FAMILY, fontSize: `${style.size}px`, lineHeight: `${style.size * style.lf}px`, color: "#000" };

  const table = document.createElement("table");
  Object.assign(table.style, { borderCollapse: "collapse", tableLayout: "fixed", background: "#fff",
                               width: `${3 * COLS.label + COLS.response + COLS.marks + COLS.guidance}px` });
  const cg = document.createElement("colgroup");
  for (const w of [COLS.label, COLS.label, COLS.label, COLS.response, COLS.marks, COLS.guidance]) {
    const c = document.createElement("col");
    c.style.width = `${w}px`;
    cg.appendChild(c);
  }
  table.appendChild(cg);

  const head = document.createElement("tr");                // the header
  const hcss = { ...font, background: HEADER_FILL, fontWeight: "bold", textAlign: "center", verticalAlign: "middle",
                 height: "34px", padding: "0 3px" };
  const qh = cell("th", hcss, "Question");
  qh.colSpan = 3;
  head.append(qh, cell("th", hcss, "Expected response"));
  const mh = cell("th", hcss);
  mh.innerHTML = "Max<br>mark";
  head.append(mh, cell("th", hcss, "Additional guidance"));
  table.appendChild(head);

  let lastPart = null;
  keys.forEach((key, n) => {
    const { part, sub, subsub } = labelsOf(key);
    const tr = document.createElement("tr");
    const lcss = { ...font, padding: `${PAD.top + 1}px 4px ${PAD.bottom}px` };
    tr.appendChild(cell("td", { ...lcss, fontWeight: "bold" }, n === 0 ? `${q.source.q}.` : ""));
    tr.appendChild(cell("td", lcss, part && part !== lastPart ? part : ""));
    const s = cell("td", { ...lcss, textAlign: "right" });
    if (sub) s.innerHTML = subsub ? `${sub}<br>${subsub}` : sub;
    tr.appendChild(s);
    lastPart = part;
    const row = pieces[key].row;
    for (const [name, w] of [["response", COLS.response], ["marks", COLS.marks], ["guidance", COLS.guidance]]) {
      if (name === "marks") {
        tr.appendChild(cell("td", { ...lcss, fontWeight: "bold", textAlign: "center" }, row.marks || ""));
        continue;
      }
      const td = cell("td", { padding: `${PAD.top}px 0 ${PAD.bottom}px` });
      const frame = row[name];
      if (frame.objects.length) {
        const el = renderPiece({ ...frame, w: w - RULE }, style, opts);     // inside the cell's rules
        Object.assign(el.style, { height: `${Math.ceil(frame.h)}px`, background: "transparent" });
        td.appendChild(el);
      }
      tr.appendChild(td);
    }
    table.appendChild(tr);
  });
  return table;
}
