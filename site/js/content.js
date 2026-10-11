// Questions as text: the block model of tools/convert_common.py rendered as HTML.
//   p      {runs: [{s, b, i, sup, sub, u} | {tex}], align?}      paragraph (align: center | right)
//   math   {tex, align?}                                        display maths (KaTeX); lines split on \\,
//                                                               a trailing \quad (n) is a mark, set right
//   list   {items: [[label, blocks]...]}                          statements I, II, III: labels right-aligned in a column
//   opts   {items: [[letter, blocks]...], cols?, flow?}            options; cols > 1 sets them side by side ("row" flow: A B / C D)
//   fig    {file, w, h, align?}                                 a crop of the original page, inlined by svg.js
//   table  {rows: [[cell blocks]], colw?: [pt], rowh?: [pt]}    cells carry their own alignment on their blocks;
//                                                               a null cell is the open corner of a "which row" table
//   opts   {items: [[letter, blocks]]}                           multiple-choice options
//   brace  {side: left|right, lines: [blocks], label: [blocks]}  a brace beside several lines, its label on the outer side
// A marking row {answer, mark, guidance, colw?} is drawn as the SQA marking-instructions table.
// The review page marks differences between two conversions with _diff on blocks and runs, _dlines on maths blocks
// and _dmark on a marking row; they draw as .dblk / .drun / .dline / .dmark (styled by the review page only).
import { esc } from "./util.js";

const PX_PER_PT = 96 / 72;
let currentK = null;                                           // px per pt of the blocks being rendered
const MARK_RE = /^\s*\((\d|½|1½|2½)(\s+or\s+0)?\)\s*$/;                 // a bracketed mark; a bare ½ in a sentence is text                 // "(1)", "½", "(½)" at the end of a line

/** nuclear notation {}^{235}_{92}: KaTeX sets both indices from the left; the papers set them flush against the
 *  symbol, so the shorter one is padded with phantom digits */
const prescripts = t => t.replace(/\{\}\^\{(\d+)\}_\{(\d+)\}/g, (m, a, b) =>
  a.length === b.length ? m : a.length > b.length ? `{}^{${a}}_{${"\\phantom{0}".repeat(a.length - b.length)}${b}}` : `{}^{${"\\phantom{0}".repeat(b.length - a.length)}${a}}_{${b}}`);

function tex(t, display) {
  if (window.katex) return katex.renderToString(prescripts(t), { displayMode: display, throwOnError: false, strict: false });
  return `<code>${esc(t)}</code>`;
}

/** italic letters are variables: typeset with KaTeX, taking the sub/superscripts that follow them */
const VAR_RE = /^\s*([A-Za-zα-ωΑ-Ω])\s*$/;
function varTex(run, next) {
  const m = run.s.match(VAR_RE);
  if (!m) return null;
  let t = m[1];
  let used = 0, sub = null, sup = null;                    // a second subscript nests inside the first (E_{k_{before}})
  for (const r of next) {
    const t = r.s == null ? "" : r.s.trim().replace(/\s+/g, "\\ ");          // "down slope": KaTeX drops a bare space
    if (r.sub && t) { sub = sub ? `${sub}_{${t}}` : t; used++; }
    else if (r.sup && t) { sup = sup ? sup + t : t; used++; }
    else break;
  }
  if (sub) t += `_{${sub}}`;
  if (sup) t += `^{${sup}}`;
  return { tex: t, used };
}

export function runsHtml(runs) {
  runs = runs || [];
  const out = [];
  for (let i = 0; i < runs.length; i++) {
    const r = runs[i];
    const dmark = h => `<span class="drun">${h}</span>`;     // a run the review page marked as differing
    if (r.tex != null) { out.push(r._diff ? dmark(tex(r.tex, false)) : tex(r.tex, false)); continue; }
    if (r.i && !r.b && !r.sup && !r.sub) {
      const v = varTex(r, runs.slice(i + 1));
      if (v) {
        const lead = r.s.match(/^\s*/)[0], trail = r.s.match(/\s*$/)[0];
        const h = `${lead}${tex(v.tex, false)}${trail}`;
        out.push(runs.slice(i, i + 1 + v.used).some(x => x._diff) ? dmark(h) : h);
        i += v.used;
        continue;
      }
    }
    let h = esc(r.s ?? "");
    if (r.sup) h = `<sup>${h}</sup>`;
    if (r.sub) h = `<sub>${h}</sub>`;
    if (r.i) h = `<i>${h}</i>`;
    if (r.b) h = `<b>${h}</b>`;
    if (r.u) h = `<u>${h}</u>`;
    out.push(r._diff ? dmark(h) : h);
  }
  return out.join("");
}

/** inline style for a block's indent and the extra space the paper leaves above it */
function styleOf(b, noIndent = false) {
  const k = currentK || PX_PER_PT, parts = [];
  if (b.indent && !noIndent) parts.push(`margin-left:${(b.indent * k).toFixed(1)}px`);
  if (b.gap != null) parts.push(`margin-top:${(b.gap * k).toFixed(1)}px`);
  if (b.tab && !b.stops) parts.push(`white-space:pre-wrap;tab-size:${(b.tab * k).toFixed(1)}px`);   // (older form: even stops)
  return parts.length ? ` style="${parts.join(";")}"` : "";
}

/** a paragraph whose last run is a mark "(1)" gets the mark set at the right edge */
function paragraphHtml(b) {
  const runs = [...(b.runs || [])];
  let mark = "";
  const last = runs[runs.length - 1];
  const before = runs.length > 1 ? (runs[runs.length - 2].s || "") : "";
  // a mark ending the paragraph goes to the right edge, unless the sentence runs into it ("(1) or (0)")
  if (last && last.s != null && !last.sub && !last.sup && MARK_RE.test(last.s) && runs.length > 1 && !/\bor\s*$/.test(before)) {
    mark = `<span class="mk">${runsHtml([last])}</span>`;
    runs.pop();
  }
  const cls = ["cp", b.align === "center" ? "center" : b.align === "right" ? "right" : "", mark ? "withmark" : ""].filter(Boolean).join(" ");
  const st = styleOf(b);
  return `<p class="${cls}"${st}><span class="ptext">${b.stops?.length ? stopsHtml(runs, b.stops) : runsHtml(runs)}</span>${mark}</p>`;
}

/** pieces set apart by tabs, each piece after a tab starting where it was measured (stops: pt from the line's
 *  start): every piece but the last is an inline box reaching to the next stop (wider content pushes on) */
function stopsHtml(runs, stops) {
  const k = currentK || PX_PER_PT, segs = [[]];
  for (const r of runs) {
    if (r.s == null || !r.s.includes("\t")) { segs[segs.length - 1].push(r); continue; }
    r.s.split("\t").forEach((part, n) => { if (n) segs.push([]); if (part) segs[segs.length - 1].push({ ...r, s: part }); });
  }
  let at = 0;
  return segs.map((seg, n) => {
    if (n >= stops.length) return (n > stops.length ? " " : "") + runsHtml(seg);      // more tabs than stops: a space
    const w = Math.max(0, stops[n] - at); at = stops[n];
    return `<span class="tseg" style="display:inline-block;min-width:${(w * k).toFixed(1)}px">${runsHtml(seg)}</span>`;
  }).join("");
}

/** the lines of a maths block as KaTeX sees them: split on \\, each with its trailing mark ("(1)", "½", "(1 or 0)")
 *  taken off -> [{body, mark}]. tools/js/katex_check.mjs compiles exactly these bodies. */
const MATH_MARK_RE = /\\(?:quad|qquad|hspace\{[^}]*\})\s*\(?\s*(\d|½|1½|2½|\\tfrac12|\\frac\{1\}\{2\})(\s+or\s+0|\\text\{ or 0\})?\s*\)?\s*$/;
export function mathLines(tex) {
  return (tex || "").split(/\\\\/).map(l => l.trim()).filter(Boolean).map(l => {
    const m = l.match(MATH_MARK_RE);
    if (!m) return { body: l, mark: "" };
    return { body: l.slice(0, m.index).trim().replace(/\\\s*$/, ""),      // a spacing command left dangling before the mark
             mark: (m[1].startsWith("\\") ? "½" : m[1]) + (m[2] ? " or 0" : "") };
  });
}

/** display maths: one KaTeX line per \\ line, marks at the right */
function mathHtml(b) {
  const rows = mathLines(b.tex).map(({ body, mark }, n) =>
    `<div class="mline${mark ? " withmark" : ""}${b._dlines?.includes(n) ? " dline" : ""}"><span class="mbody">${tex(body, true)}</span>${mark ? `<span class="mk">(${mark})</span>` : ""}</div>`);
  return `<div class="cmath${b.align === "center" ? " center" : ""}"${styleOf(b, b.align === "center")}>${rows.join("")}</div>`;
}

function tableHtml(b, ctx, k) {
  const colw = b.colw || [];
  const rowh = b.rowh || [];
  const cols = colw.length ? `<colgroup>${colw.map(w => `<col style="width:${(w * k).toFixed(1)}px">`).join("")}</colgroup>` : "";
  // a "which row" table (its top-left corner open) has its row letters in a first column drawn without rules
  const lettered = (b.rows || [])[0]?.[0] === null;
  const rows = (b.rows || []).map((row, i) => {
    const h = rowh[i] ? ` style="height:${(rowh[i] * k).toFixed(1)}px"` : "";
    return `<tr${h}>${row.map((cell, j) => {
      const tag = i === 0 ? "th" : "td";
      if (cell == null) return `<${tag} class="nocell"></${tag}>`;        // the open corner of a "which row" table
      if (!Array.isArray(cell)) cell = typeof cell === "object" ? [cell] : [{ t: "p", runs: [{ s: String(cell) }] }];
      const al = cell.find(x => x.align)?.align;
      const cls = [al ? `al-${al}` : "", lettered && j === 0 ? "rowlab" : ""].filter(Boolean).join(" ");
      return `<${tag}${cls ? ` class="${cls}"` : ""}>${blocksHtml(cell, ctx)}</${tag}>`;
    }).join("")}</tr>`;
  }).join("");
  return `<table class="ctable"${colw.length ? ` style="width:${(colw.reduce((a, c) => a + c, 0) * k).toFixed(1)}px"` : ""}>${cols}${rows}</table>`;
}

/** ctx: {figUrl(file) -> url, figHtml(block, k) -> html (overrides figUrl: the review page crops from the PDF),
 *  k: css px per pt (default print size)} */
export function blocksHtml(blocks, ctx = {}) {
  const k = ctx.k ?? PX_PER_PT;
  currentK = k;
  // a figure, table, option list or brace takes its measured gap as a margin above (p, math and list blocks set
  // theirs themselves)
  const spaced = (b, html) => b.gap && !["p", "math", "list"].includes(b.t) ? `<div style="margin-top:${(b.gap * k).toFixed(1)}px">${html}</div>` : html;
  // a block the review page marked as differing from the other side (_diff: add | del | chg | lay) is framed
  const marked = (b, html) => b._diff ? `<div class="dblk d-${b._diff}"${b._dtitle ? ` title="${esc(b._dtitle)}"` : ""}>${html}</div>` : html;
  return (blocks || []).map(b => marked(b, spaced(b, blockHtml(b, ctx, k)))).join("");
}

function blockHtml(b, ctx, k) {
  return [b].map(b => {
    switch (b.t) {
      case "p": return paragraphHtml(b);
      case "math": return mathHtml(b);
      case "fig": {
        if (ctx.figHtml) return ctx.figHtml(b, k);
        const url = ctx.figUrl ? ctx.figUrl(b.file) : b.file;
        const al = b.align === "center" ? " center" : b.align === "right" ? " right" : "";
        return `<div class="seg cfig${al}" style="width:${(b.w * k).toFixed(1)}px;max-width:100%"><div class="svg" data-src="${esc(url)}" style="aspect-ratio:${b.w}/${b.h}"></div></div>`;
      }
      case "table": return tableHtml(b, ctx, k);
      case "list":                                   // statements I, II, III: labels right-aligned, text left-aligned
        return `<div class="clist"${styleOf(b)}>${(b.items || []).map(([label, bl]) => `<span class="lab">${esc(label)}</span><div>${blocksHtml(bl, ctx)}</div>`).join("")}</div>`;
      case "opts":
      {
        // "cols": options set side by side in columns; "flow": "row" when A and B share a row (else down each column)
        const n = (b.items || []).length, cols = b.cols > 1 ? b.cols : 0;
        const grid = cols ? ` style="display:grid;grid-template-columns:repeat(${cols},max-content);column-gap:2.5em;` +
          (b.flow === "row" ? "" : `grid-auto-flow:column;grid-template-rows:repeat(${Math.ceil(n / cols)},auto);`) + `"` : "";
        return `<ol class="copts"${grid}>${(b.items || []).map(([letter, bl]) => `<li><span class="letter">${esc(letter)}</span><div>${blocksHtml(bl, ctx)}</div></li>`).join("")}</ol>`;
      }
      case "brace": {
        const left = b.side === "left";
        return `<div class="cbrace${left ? " left" : ""}"><div class="cbrace-lines">${blocksHtml(b.lines, ctx)}</div><span class="cbrace-col"><svg class="cbrace-glyph" aria-hidden="true"><path d="" fill="none" stroke="currentColor" stroke-width="1.1"/></svg></span><div class="cbrace-label">${blocksHtml(b.label, ctx)}</div></div>`;
      }
      default: return `<p class="muted">[unknown block ${esc(b.t)}]</p>`;
    }
  }).join("");
}

/** a marking row {answer, mark, guidance, colw} as the SQA table: Question | Expected response | Max mark | Additional guidance */
export function msRowHtml(row, ctx = {}, label = "", withHeader = true) {
  const k = ctx.k ?? PX_PER_PT;
  let colw = row.colw && row.colw.length === 4 && row.colw[3] > 0 ? [...row.colw] : [85, 192, 40, 193];
  if (colw[0] < 40) {                       // old schemes print the labels inside the response column: give them a column
    const add = 60 - colw[0];
    colw = [60, colw[1] - add, colw[2], colw[3]];
  }
  const total = colw.reduce((a, c) => a + c, 0);
  const cols = `<colgroup>${colw.map(w => `<col style="width:${(100 * w / total).toFixed(2)}%">`).join("")}</colgroup>`;
  const head = withHeader ? `<thead><tr><th>Question</th><th>Expected response</th><th>Max mark</th><th>Additional guidance</th></tr></thead>` : "";
  // laid out at its true width; fitMath zooms the whole row down when its column is narrower (see fitRows)
  return `<div class="msfit"><table class="mstable${withHeader ? "" : " cont"}" style="width:${(total * k).toFixed(1)}px">${cols}${head}
    <tbody><tr><td class="mslab">${esc(label)}</td><td>${blocksHtml(row.answer, ctx)}</td><td class="msmark${row._dmark ? " dmark" : ""}">${row.mark ?? ""}</td><td>${blocksHtml(row.guidance, ctx)}</td></tr></tbody></table></div>`;
}

/** the path of a brace of width w and height h, straight with bent ends and a tip in the middle (as the papers draw them) */
export function bracePath(w, h, left = false) {
  const r = Math.min(w * 0.9, h / 4, 6), x = left ? v => w - v : v => v;
  return `M ${x(0)} 0 Q ${x(w / 2)} 0 ${x(w / 2)} ${r} L ${x(w / 2)} ${h / 2 - r} Q ${x(w / 2)} ${h / 2} ${x(w)} ${h / 2} Q ${x(w / 2)} ${h / 2} ${x(w / 2)} ${h / 2 + r} L ${x(w / 2)} ${h - r} Q ${x(w / 2)} ${h} ${x(0)} ${h}`;
}
/** a tall parenthesis of width w and height h: straight with hooked ends, like the glyph pieces of the papers */
export function parenPath(w, h, right = false) {
  const r = Math.min(h / 3, 3 * w), x = right ? v => w - v : v => v;
  return `M ${x(w)} 0 Q ${x(w * 0.25)} ${r * 0.35} ${x(w * 0.25)} ${r} L ${x(w * 0.25)} ${h - r} Q ${x(w * 0.25)} ${h - r * 0.35} ${x(w)} ${h}`;
}
/** draw each brace to the height of its lines, and give KaTeX's stretched parentheses the papers' straight shape */
function fitGlyphs(root) {
  for (const br of root.querySelectorAll(".cbrace")) {
    const lines = br.querySelector(".cbrace-lines"), svg = br.querySelector(".cbrace-glyph");
    if (!lines || !svg) continue;
    const h = lines.offsetHeight, w = svg.parentElement.clientWidth || 10;
    svg.setAttribute("viewBox", `0 0 ${w} ${h}`); svg.setAttribute("width", w); svg.setAttribute("height", h);
    svg.querySelector("path").setAttribute("d", bracePath(w, h, br.classList.contains("left")));
  }
  // KaTeX's Size1-4 delimiter glyphs: height above the baseline, depth below, advance width (em of the span's font size)
  const DELIM = { size1: [0.85, 0.35, 0.458], size2: [1.15, 0.65, 0.597], size3: [1.45, 0.95, 0.736], size4: [1.75, 1.25, 0.875] };
  for (const el of root.querySelectorAll(".katex .delimsizing:not(.cparen)")) {
    const t = el.textContent.trim(), m = [...el.classList].map(c => DELIM[c]).find(Boolean);
    if ((t !== "(" && t !== ")") || !m) continue;
    const em = parseFloat(getComputedStyle(el).fontSize), [asc, desc, adv] = m;
    const w = adv * em, h = (asc + desc) * em;
    el.classList.add("cparen"); el.dataset.side = t === ")" ? "right" : "left";
    el.style.cssText = `width:${w.toFixed(2)}px;height:${h.toFixed(2)}px;vertical-align:${(-desc * em).toFixed(2)}px`;
    el.innerHTML = `<svg viewBox="0 0 ${w} ${h}" width="${w}" height="${h}" aria-hidden="true"><path d="${parenPath(w * 0.7, h, t === ")")}" transform="translate(${(w * 0.15).toFixed(2)} 0)" fill="none" stroke="currentColor" stroke-width="1.1"/></svg>`;
  }
}

/** a marking row wider than its column is scaled as a whole (widths, indents, tab stops and text together, as if
 *  zooming out on the page), so nothing inside it is squeezed out of proportion */
function fitRows(root) {
  for (const wrap of root.querySelectorAll(".msfit")) {
    const table = wrap.querySelector("table");
    if (!table) continue;
    table.style.zoom = "";
    const avail = wrap.clientWidth, need = table.offsetWidth;
    if (avail > 0 && need > avail) table.style.zoom = (avail / need).toFixed(4);
  }
}

/** scale marking rows to their columns, shrink maths lines that are still wider than their column (KaTeX does not
 *  wrap), then size the braces and parentheses: call after the blocks are in the DOM */
export function fitMath(root = document) {
  const fit = () => {
    fitRows(root);
    const groups = new Map();                                       // one factor per cell / part body: its maths stays in step
    for (const block of root.querySelectorAll(".cmath")) {
      const key = block.closest("td, .qt-body, .conv") || block;
      if (!groups.has(key)) groups.set(key, []);
      groups.get(key).push(block);
    }
    for (const blocks of groups.values()) {
      let ratio = 1;
      const lines = [];
      for (const body of blocks.flatMap(b => [...b.querySelectorAll(".mbody")])) {
        const disp = body.querySelector(".katex-display"), inner = body.querySelector(".katex-html");
        if (!disp || !inner) continue;
        disp.style.fontSize = "";
        const avail = body.clientWidth, need = inner.scrollWidth;
        if (avail > 0 && need > avail) ratio = Math.min(ratio, avail / need);
        lines.push(disp);
      }
      if (ratio < 1) for (const disp of lines) disp.style.fontSize = `${Math.max(0.5, ratio) * 100}%`;   // the schemes print long working at about two thirds of the body size; never below half: the line may overflow instead
    }
  };
  fit(); fitGlyphs(root);
  if (document.fonts?.ready) document.fonts.ready.then(() => { fit(); fitGlyphs(root); });
}

/** the font faces of the current papers (Trebuchet 2010, merged from the PDFs) as one family with real bold and italic */
export const fontCss = (prefix = "fonts/") => `
@font-face{font-family:"SQA";src:url("${prefix}f_Trebuchet2010.ttf");font-weight:normal;font-style:normal;}
@font-face{font-family:"SQA";src:url("${prefix}f_Trebuchet2010-Bold.ttf");font-weight:bold;font-style:normal;}
@font-face{font-family:"SQA";src:url("${prefix}f_Trebuchet2010-Italic.ttf");font-weight:normal;font-style:italic;}
@font-face{font-family:"SQAMath";src:url("${prefix}f_TimesNewRomanPS-ItalicMT.ttf");font-weight:normal;font-style:italic;}
@font-face{font-family:"SQAMath";src:url("${prefix}f_TimesNewRomanPSMT.ttf");font-weight:normal;font-style:normal;}
@font-face{font-family:"SQAMath";src:url("${prefix}f_TimesNewRomanPS-BoldItalicMT.ttf");font-weight:bold;font-style:italic;}
@font-face{font-family:"SQAMath";src:url("${prefix}f_TimesNewRomanPS-BoldMT.ttf");font-weight:bold;font-style:normal;}
@font-face{font-family:"SQASymbol";src:url("${prefix}f_SymbolMT.ttf");font-weight:normal;font-style:normal;}
`;

export const CONTENT_CSS = `
.conv, .cbody { font-family: "SQA", "Trebuchet MS", sans-serif; }
.cp { margin: 0; line-height: 1.45; }   /* the space between blocks is their measured "gap" */
.cp.center { text-align: center; }
.cp.right { text-align: right; }
.cp.withmark { display: flex; justify-content: space-between; gap: 1em; }
.cp.withmark .ptext { flex: 1 1 auto; }
.mk { flex: 0 0 auto; font-weight: 700; white-space: nowrap; align-self: flex-end; }
.cmath { margin: 0; }
.cmath .mline { display: flex; justify-content: space-between; align-items: center; gap: 1em; margin: 0 0 .15em; }
.cmath .mbody { flex: 1 1 auto; min-width: 0; overflow: visible; padding: 0 .2em; }
.cmath .mbody .katex-display { margin: .2em 0; text-align: left; }
.cmath .mbody .katex-display > .katex { text-align: left; }
.cmath.center .mbody .katex-display, .cmath.center .mbody .katex-display > .katex { text-align: center; }
.cfig { margin: 0; }
.cfig.center { margin-left: auto; margin-right: auto; }
.cfig.right { margin-left: auto; }
.ctable { border-collapse: collapse; margin: 0; table-layout: auto; }   /* a column grows to its longest word */
.ctable th, .ctable td { border: 1px solid #222; padding: .1em .35em; text-align: left; vertical-align: middle; font-weight: normal; }
.ctable .nocell, .ctable .rowlab { border: none; }
.ctable .al-center { text-align: center; }
.ctable .al-right { text-align: right; }
.ctable .cp { margin: 0; line-height: 1.3; }
.cbrace { display: flex; align-items: stretch; gap: .35em; margin: 0; }
.cbrace.left { flex-direction: row-reverse; }
.cbrace-lines { flex: 1 1 auto; min-width: 0; }
.cbrace-lines > :last-child { margin-bottom: 0; }
.cbrace-col { flex: 0 0 .8em; position: relative; align-self: stretch; }
.cbrace-glyph { position: absolute; left: 0; top: 0; width: 100%; height: 100%; overflow: visible; }
.katex .cparen { display: inline-block; position: relative; vertical-align: top; }
.katex .cparen svg { position: absolute; left: 0; top: 0; overflow: visible; }
.katex .cparen svg path { stroke: currentColor !important; fill: none !important; }   /* KaTeX's own css strokes none */
.cbrace-label { flex: 0 1 auto; max-width: 45%; align-self: center; }
.cbrace-label .cp { margin: 0; }
.copts { list-style: none; padding: 0; margin: 0; }
.clist { display: grid; grid-template-columns: max-content 1fr; column-gap: 1.2em; row-gap: .3em; margin: 0; }
.clist .lab { text-align: right; }
.clist .cp { margin: 0; }
.copts li { display: flex; gap: 1.4em; margin: 0 0 .4em; }
.copts .letter { flex: 0 0 1em; }
.copts .cp { margin: 0; }
.msfit { width: 100%; }   /* (no overflow clipping: a collapsed border reaches half outside the table) */
.mstable { border-collapse: collapse; table-layout: fixed; font-size: 0.9em; margin: .2em 0 .6em; }
.mstable.cont { margin-top: -.6em; border-top: none; }
.mstable.cont td { border-top: none; }
.mstable .katex, .ctable .katex { font-size: 1.02em; }
.katex { font-size: 1.02em; }
/* the papers set variables in Times italic, digits and words in the body sans, operators from Symbol */
.katex .mathnormal, .katex .mathit { font-family: "SQAMath", "Times New Roman", serif; font-style: italic; }
.katex .mord.text, .katex .textrm, .katex .mathrm, .katex .mord { font-family: "SQA", "Trebuchet MS", sans-serif; }
.katex .mord.mathnormal { font-family: "SQAMath", "Times New Roman", serif; }
.katex .mbin, .katex .mrel, .katex .mopen, .katex .mclose, .katex .minner { font-family: "SQA", "Trebuchet MS", sans-serif; }
.katex .amsrm, .katex .mathbf { font-family: "SQA", "Trebuchet MS", sans-serif; }
.katex .boldsymbol { font-family: "SQAMath", "Times New Roman", serif; font-weight: bold; font-style: italic; }
.mstable .cmath .mline { margin: 0 0 .05em; }
.mstable .cp { margin: 0; line-height: 1.35; }
.mstable th, .mstable td { border: 1px solid #222; padding: .3em .5em; vertical-align: top; text-align: left; }
.mstable th { font-weight: 700; text-align: center; }
.mstable .mslab, .mstable .msmark { text-align: center; }
.mstable .cp:last-child, .mstable .cmath:last-child { margin-bottom: 0; }
sup, sub { line-height: 0; }
u { text-decoration: underline; text-underline-offset: .12em; }
`;
