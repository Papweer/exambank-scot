// Questions as text (data/content.json, from tools/convert): the stem, parts and marking rows of a question as
// rows of HTML for the question views (render.js) and the paper pages (blocks.js). A row is the label column, the
// body and the marks column, as the SQA papers set them: the number against the margin, (a) one step in, (i) two.
import { esc, partLabel } from "./util.js";
import { blocksHtml, msRowHtml } from "./content.js";

export const PT = 96 / 72;
export const hasText = q => !!(q.content && q.content.pieces);
const ctxFor = (q, k) => ({ figUrl: f => `img/fig/${q.id}/${f}`, k });
const level = label => label.split(".").length;
/** one row: the number column, (lv - 1) blank columns, the label column, the body and the marks column; a stem
 *  (lv 0) runs from the label column */
const rowHtml = (lv, num, labs, body, mk = "") => {
  const cells = Array(lv).fill("");                                   // one label column per level; the labels fill from the right
  labs.forEach((l, i) => { cells[lv - labs.length + i] = l; });
  return `<div class="qt-row lvl${lv}" style="--lv:${Math.max(1, lv)}"><span class="qt-num">${num}</span>${cells.map(l => `<span class="qt-lab">${l}</span>`).join("")}<div class="qt-body${lv ? "" : " stem"}">${body}</div><span class="qt-marks">${mk}</span></div>`;
};

/** the rows of a written question for the chosen leaf parts (and the parents whose intro they sit under):
 *  [{kind: "stem" | "part" | "given", label, leaf, html, text}]. map relabels the parts; num is printed beside the
 *  stem; marks prints each leaf's marks at the right; given overrides the stated results of omitted parts;
 *  wrap(p, html) decorates each leaf's row (the part picker). */
export function textRows(q, chosen, { map = null, num = null, k = PT, marks = false, given = {}, wrap = null } = {}) {
  const c = q.content, ctx = ctxFor(q, k), rows = [];
  const numLab = num != null ? `<b>${num}.</b>` : "";
  if (!q.parts.some(p => p.label)) {                                  // a single-ask question: one piece "q"
    const blocks = (c.pieces.q || c.pieces.stem || { blocks: [] }).blocks;
    rows.push({ kind: "stem", html: rowHtml(0, numLab, [], blocksHtml(blocks, ctx), marks && q.marks != null ? q.marks : "") });
    return rows;
  }
  let numDue = numLab;                                                 // printed by the stem, else by the first row
  if (c.pieces.stem && c.pieces.stem.blocks.length) { rows.push({ kind: "stem", html: rowHtml(0, numLab, [], blocksHtml(c.pieces.stem.blocks, ctx)) }); numDue = ""; }
  const parents = new Set(q.parts.filter(p => chosen.has(p.label) && p.parent).map(p => p.parent));
  const printed = new Set();                                           // parents whose letter is already on the page
  const givenShown = new Set();
  for (const p of q.parts) {
    const piece = c.pieces[p.label];
    if (!(chosen.has(p.label) || parents.has(p.label)) || !piece) continue;
    const leaf = chosen.has(p.label);
    if (leaf) {
      const missing = p.depends_on.filter(d => !chosen.has(d)), text = given[p.label] ?? p.given;
      if (missing.length && text && !givenShown.has(text)) {
        givenShown.add(text);
        rows.push({ kind: "given", label: p.label, lead: map ? "Given:" : `From part ${missing.map(partLabel).join(", ")}, not shown:`, text });
      }
    }
    if (!piece.blocks.length) continue;                               // a bare heading parent: its letter goes on its first child
    const mapped = map ? (map[p.label] || p.label) : p.label, segs = mapped.split(".");
    let labs;
    if (!p.parent) labs = [`(${segs[0]})`];
    else if (printed.has(p.parent)) labs = [`(${segs[segs.length - 1]})`];
    else { labs = segs.map(s => `(${s})`); printed.add(p.parent); }      // the parent's letter in its own column
    printed.add(p.label);
    let html = rowHtml(level(mapped), numDue, labs, blocksHtml(piece.blocks, ctx), marks && leaf && p.marks != null ? p.marks : "");
    numDue = "";
    if (wrap && leaf) html = wrap(p, html);
    rows.push({ kind: "part", label: p.label, leaf, html });
  }
  return rows;
}

/** the rows as one block of text at `pt` points (screen: the viewer's zoom; pages: the print size) */
export function textBody(q, chosen, opts = {}, pt = 11) {
  const rows = textRows(q, chosen, opts);
  return `<div class="cbody qtext" style="font-size:${pt}pt">${rows.map(r => r.kind === "given" ? `<div class="given"><b>${esc(r.lead)}</b> ${esc(r.text)}</div>` : r.html).join("")}</div>`;
}

/** a multiple-choice question: the stem and options, numbered */
export function mcqBody(q, { num = null, k = PT } = {}, pt = 11) {
  const blocks = (q.content.pieces.q || { blocks: [] }).blocks;
  return `<div class="cbody qtext" style="font-size:${pt}pt">${rowHtml(0, num != null ? `<b>${num}.</b>` : "", [], blocksHtml(blocks, ctxFor(q, k)))}</div>`;
}

/** the marking rows of the chosen parts as SQA tables: [{label, html}], the column header on the first only */
export function textMsRows(q, chosen, { num = null, map = null, k = PT } = {}) {
  const c = q.content, ctx = ctxFor(q, k), out = [];
  const numText = num != null ? `${num}.` : "";
  if (!q.parts.some(p => p.label)) {
    const row = c.ms.q;
    return row ? [{ label: numText, html: msRowHtml(row, ctx, numText, true) }] : [];
  }
  const parents = new Set(q.parts.filter(p => chosen.has(p.label) && p.parent).map(p => p.parent));
  for (const p of q.parts) {
    const row = c.ms[p.label];
    if (!row || !(chosen.has(p.label) || parents.has(p.label))) continue;
    if (!(row.answer || []).length && !(row.guidance || []).length) continue;
    const mapped = map ? (map[p.label] || p.label) : p.label;
    const label = `${out.length ? "" : numText + " "}${partLabel(mapped)}`.trim();
    out.push({ label, html: msRowHtml(row, ctx, label, out.length === 0) });
  }
  return out;
}
