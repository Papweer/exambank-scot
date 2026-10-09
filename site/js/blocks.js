// The paper as a flat list of blocks: cover, sheets, answer grid, section headings and, per question, a header
// (the editor's control anchor), stem, given results, parts, answer space and page breaks. The same blocks feed the
// builder's live pages (with edit controls), the read-only paper view and the PDF export, so all three agree.
// Sizes are in pt at print scale (the viewer zoom does not apply); pages.js paginates the blocks.
import { S, topicName } from "./state.js";
import { esc, uniq, partLabel } from "./util.js";
import { leafParts, hasPartCrops, itemParts, itemMarks, isPartial, relabelMap, partOverlays, shownLabel, numbering, marksByTopic, partSpace, DEFAULT_INSTRUCTIONS } from "./papermodel.js";
import { difficultyDots } from "./render.js";
import { hasText, textRows, mcqBody, textMsRows } from "./qtext.js";

export const PX_PER_PT = 96 / 72;
export const PAGE = { w: 595.28, h: 841.89, margin: 36, footer: 16 };          // A4 in pt, as in pdf.js
export const CONTENT_H = PAGE.h - 2 * PAGE.margin - PAGE.footer;
export const LINE_PT = 21;                                                       // one "line" of answer space
const TARGET_TEXT_HEIGHT = 12.5;                                                 // as in render.js
const kFor = fs => (fs ? TARGET_TEXT_HEIGHT / fs : 1);                     // crop pt -> page pt
const SERIES_ONE_PER_PAGE = new Set(["current", "cfe"]);                        // exam layout: these start a fresh page

const attrs = o => Object.entries(o).filter(([, v]) => v != null && v !== false).map(([k, v]) => `data-${k}="${esc(v === true ? 1 : v)}"`).join(" ");
const blk = (type, html, data = {}) => `<div class="blk ${type}" data-type="${type}" ${attrs(data)}>${html}</div>`;
/** a box drawn over a crop: box = [x, y, w, h] as fractions of the crop; the text is right-aligned to it */
const overlay = (cls, box, text, im, style = "") => {
  const [x, y, w, h] = box, hFrac = h * im.h / im.w;
  return `<div class="${cls}" style="right:${((1 - x - w) * 100).toFixed(2)}%;top:${(y * 100).toFixed(2)}%;height:${(h * 100).toFixed(2)}%;min-width:${(w * 100).toFixed(2)}%;${style || `font-size:${(hFrac * 82).toFixed(2)}cqw`}">${esc(text)}</div>`;
};
/** the question number in the paper's own face and size (cqw keeps it in step with the crop's scale) */
const numStyle = (q, im) => {
  const f = q.num_font;
  if (!f || !f.family) return "";
  return `font-family:${f.family},sans-serif;font-weight:${f.bold ? "bold" : "normal"};font-size:${(f.size / im.w * 100).toFixed(2)}cqw`;
};
/** a crop at print scale; overlays: [{cls, box, text, style}] */
export const crop = (src, im, k, overlays = []) => `<div class="seg" style="width:${(im.w * k).toFixed(2)}pt"><div class="svg" data-src="${src}" style="aspect-ratio:${im.w}/${im.h}"></div>${overlays.map(o => overlay(o.cls, o.box, o.text, im, o.style)).join("")}</div>`;
const numOverlay = (q, im, num) => im.num ? [{ cls: "qnum", box: im.num.slice(0, 4), text: `${num}.${im.num[4] || ""}`, style: numStyle(q, im) }] : [];

// ---- cover, sheets, Section 1 instructions, answer grid, headings (the SQA question-and-answer booklet layout)
const ref = anchor => `<span class="ref" data-ref="${anchor}">page __</span>`;   // filled in after pagination (pages.js)
const bubbles = (filled = "", crossed = "", ticked = "") => `<span class="bubbles">${"ABCDE".split("").map(l =>
  `<span class="bub ${filled.includes(l) ? "filled" : ""} ${crossed.includes(l) ? "crossed" : ""} ${ticked.includes(l) ? "ticked" : ""}" data-l="${l}"></span>`).join("")}</span>`;
/** Paper 1's cover: the question paper, which refers the candidate to the answer booklet */
function cover1Html(paper, layout, mcq) {
  return `<div class="masthead"><span class="badge">H</span><span class="nq">National<br>Qualifications</span>
      <span class="title"><b>Physics</b><br>Paper 1 — Section 1 questions<br><small class="pstxt">${esc(paper.subtitle)}</small></span></div>
    <p class="ptitle ptxt">${esc(paper.title)}</p>
    <p>Instructions for the completion of Section 1 are given on ${ref("s1-instructions")}.</p>
    <p>Record your answers on the answer grid on ${ref("grid")}.</p>
    <p>${layout.dataSheet ? `Reference may be made to the data sheet on ${ref("datasheet")}${layout.relationshipsSheet ? ` and to the relationships sheet on ${ref("relationships")}` : " and to the relationships sheet"}.` : "Reference may be made to the relationships sheet."}</p>
    <p>Before leaving the examination room you must give your question and answer booklet to the Invigilator; if you do not, you may lose all the marks for this paper.</p>`;
}
function coverHtml(paper, layout, items, { booklet2 = false } = {}) {
  const mcq = items.filter(it => S.byId[it.id].type === "mcq"), written = items.filter(it => S.byId[it.id].type === "written");
  const writtenMarks = written.reduce((t, it) => t + itemMarks(S.byId[it.id], it), 0);
  const sheets = layout.dataSheet ? `Reference may be made to the data sheet on ${ref("datasheet")}${layout.relationshipsSheet ? ` and to the relationships sheet on ${ref("relationships")}` : " and to the relationships sheet"}.` : "Reference may be made to the relationships sheet.";
  const answer = layout.answerSpace ? "Write your answers clearly in the spaces provided in this booklet." : "Write your answers clearly on separate paper, giving the question and part number beside each answer.";
  const s1 = layout.answerSpace ? `Instructions for completion of Section 1 are given on ${ref("s1-instructions")}.${booklet2 ? " The questions are in Paper 1." : ""}` : "Write the letter of your answer to each question on your answer paper.";
  const table = layout.marksTable ? `<h4>Marks by topic</h4><table class="plain">${marksByTopic(paper).sort((a, b) => b.marks - a.marks).map(t => `<tr><td>${esc(topicName(t.topic))}</td><td>${t.marks}</td></tr>`).join("")}</table>` : "";
  return `<div class="masthead"><span class="badge">H</span><span class="nq">National<br>Qualifications</span>
      <span class="title"><b>Physics</b><br>${booklet2 ? "Paper 2 — Answer grid and Section 2" : `<span class="ptxt">${esc(paper.title)}</span>`}<br><small class="pstxt">${esc(paper.subtitle)}</small></span></div>
    ${booklet2 ? `<p class="ptitle ptxt">${esc(paper.title)}</p>` : ""}
    <p class="fill"><b>Fill in these boxes and read what is printed below.</b></p>
    <div class="boxes"><label class="wide"><span>Full name of centre</span><span class="bx"></span></label><label><span>Town</span><span class="bx"></span></label></div>
    <div class="boxes"><label><span>Forename(s)</span><span class="bx"></span></label><label><span>Surname</span><span class="bx"></span></label><label class="seat"><span>Number of seat</span><span class="bx"></span></label></div>
    <div class="boxes"><label class="dob"><span>Date of birth</span><span class="bx"></span></label><label class="scn"><span>Class</span><span class="bx"></span></label></div>
    <p class="total">Total marks — ${mcq.length + writtenMarks}</p>
    ${mcq.length ? `<p class="sec"><b>SECTION 1 — ${mcq.length} marks</b><br>Attempt ALL questions.<br>${s1}</p>` : ""}
    ${written.length ? `<p class="sec"><b>SECTION 2 — ${writtenMarks} marks</b><br>Attempt ALL questions.</p>` : ""}
    <p>${sheets}</p>
    <p>${answer} Use blue or black ink.</p>
    ${layout.instructions ? `<p class="instructions">${esc(layout.instructions)}</p>` : ""}
    ${table}`;
}
/** Section 1 instructions, with the sample question and bubble examples of the SQA booklet */
const instructionsHtml = mcq => `<h2>SECTION 1 — ${mcq.length} marks</h2>
  <p>The questions for Section 1 are on ${ref("s1")} onwards. Read these and record your answers on the answer grid on ${ref("grid")}.</p>
  <p>Use <b>blue</b> or <b>black</b> ink. Do NOT use gel pens or pencil.</p>
  <p class="li"><b>1.</b><span>The answer to each question is <b>either</b> A, B, C, D or E. Decide what your answer is, then fill in the appropriate bubble (see sample question below).</span></p>
  <p class="li"><b>2.</b><span>There is <b>only one correct</b> answer to each question.</span></p>
  <p class="li"><b>3.</b><span>Any rough work must be written on separate paper.</span></p>
  <p><b>Sample question</b></p>
  <p>The energy unit measured by the electricity meter in your home is the</p>
  <table class="opts"><tr><td>A</td><td>ampere</td></tr><tr><td>B</td><td>kilowatt-hour</td></tr><tr><td>C</td><td>watt</td></tr><tr><td>D</td><td>coulomb</td></tr><tr><td>E</td><td>volt.</td></tr></table>
  <p>The correct answer is <b>B</b> — kilowatt-hour. The answer <b>B</b> bubble has been clearly filled in (see below).</p>
  <p class="bubrow"><span class="bublabels"><span>A</span><span>B</span><span>C</span><span>D</span><span>E</span></span>${bubbles("B")}</p>
  <p><b>Changing an answer</b></p>
  <p>If you decide to change your answer, cancel your first answer by putting a cross through it (see below) and fill in the answer you want. The answer below has been changed to <b>D</b>.</p>
  <p class="bubrow"><span class="bublabels"><span>A</span><span>B</span><span>C</span><span>D</span><span>E</span></span>${bubbles("D", "B")}</p>
  <p>If you then decide to change back to an answer you have already scored out, put a tick (✓) to the <b>right</b> of the answer you want, as shown below:</p>
  <p class="bubrow"><span class="bublabels"><span>A</span><span>B</span><span>C</span><span>D</span><span>E</span></span>${bubbles("", "BD", "B")}</p>`;
/** the answer grid: a row of bubbles A-E per question, alternate rows shaded, as in the SQA booklet */
function gridHtml(mcq, nums) {
  const rows = mcq.map((it, i) => `<tr class="q ${i % 2 === 0 ? "alt" : ""}"><th>${nums[it.id]}</th>${"ABCDE".split("").map(l => `<td><span class="bub" data-l="${l}"></span></td>`).join("")}</tr>`).join("");
  return `<h2>SECTION 1 — Answer grid</h2>
    <table class="grid"><tr class="head"><th></th>${"ABCDE".split("").map(l => `<td>${l}</td>`).join("")}</tr>${rows}</table>`;
}

// ---- one question
/** the editor's controls for a question (chrome, anchored on its header) and for a part (pchrome) */
function headChrome(q, it, idx) {
  const tags = `<span class="tags">${esc(topicName(q.topics[0]))} · ${esc(q.kind)} · <span title="difficulty">${difficultyDots(q.difficulty)}</span></span>`;
  return `<div class="chrome"><span class="grip" title="drag to reorder">⋮⋮</span>${tags}
    ${hasPartCrops(q) && leafParts(q).length > 1 ? `<button class="small" data-act="ed-parts" data-id="${q.id}">Parts…</button>` : ""}
    ${q.family ? `<button class="small" data-act="basket-swap" data-idx="${idx}" title="choose another variant">⇄ ${S.famById[q.family].members.length}</button>` : ""}
    <button class="small ${it.breaks["*"] ? "on" : ""}" data-act="ed-break" data-id="${q.id}" data-key="*" title="start this question on a new page">Page break before</button>
    <button class="small" data-act="basket-remove" data-id="${q.id}" title="remove from the paper">✕</button></div>`;
}
const partChrome = (q, it, p, nextKey, hasSpace) => `<div class="pchrome">
  ${hasSpace ? "" : `<button class="small" data-act="ed-space" data-id="${q.id}" data-part="${p.label}" title="add answer space after this part">+ space</button>`}
  <button class="small ${it.breaks[nextKey] ? "on" : ""}" data-act="ed-break" data-id="${q.id}" data-key="${nextKey}" title="page break after this part">⤓ page break</button></div>`;
const breakBlock = (id, key, auto = false) => blk("break", auto ? "" : `<span class="lab" data-act="ed-break" data-id="${id}" data-key="${key}" title="remove this page break">page break ✕</span>`, { item: id, key, auto });

/** "(a)(i), (b)" for the parts used, with the original labels when relabelled */
export function partsCaption(q, it, layout) {
  const chosen = new Set(itemParts(q, it)), map = layout.relabel ? relabelMap(q, chosen) : null;
  return leafParts(q).filter(p => chosen.has(p.label)).map(p => map && map[p.label] !== p.label ? `${shownLabel(p.label, map)} [was ${partLabel(p.label)}]` : partLabel(p.label)).join(", ");
}

function itemBlocks(it, idx, num, layout, { chrome }) {
  const q = S.byId[it.id], out = [];
  const partial = isPartial(q, it) && hasPartCrops(q);
  const compact = q.type === "written" && hasPartCrops(q);
  if (it.breaks["*"]) out.push(breakBlock(q.id, "*"));
  else if (q.type === "written" && !compact && SERIES_ONE_PER_PAGE.has(q.source.series)) out.push(breakBlock(q.id, "*", true));
  const src = layout.showSource ? `<span class="src">${esc(q.source.label)}${partial ? ` · parts ${esc(partsCaption(q, it, layout))}` : ""}</span>` : "";
  // the header is a thin bar: the number is drawn on the crop where the paper printed it
  out.push(blk("qhead", `<span class="hidden-num">${num}.</span>${src}${chrome ? headChrome(q, it, idx) : ""}`, { item: q.id, idx, kind: q.type }));
  const data = { item: q.id, kind: q.type };
  if (hasText(q)) {                                                   // the question as text (content.json)
    if (q.type === "mcq") { out.push(blk("stem", mcqBody(q, { num }), data)); return out; }
    const chosen = new Set(itemParts(q, it)), map = layout.relabel && partial ? relabelMap(q, chosen) : null;
    const leaves = leafParts(q).filter(p => chosen.has(p.label));
    for (const r of textRows(q, chosen, { map, num, marks: true, given: it.given })) {
      if (r.kind === "stem") { out.push(blk("stem", `<div class="cbody">${r.html}</div>`, data)); continue; }
      if (r.kind === "given") { out.push(blk("given", `<b>${esc(r.lead)}</b> ${esc(r.text)}`, { ...data, part: r.label })); continue; }
      const p = q.parts.find(x => x.label === r.label);
      if (r.leaf && it.breaks[p.label]) out.push(breakBlock(q.id, p.label));
      const lines = r.leaf ? partSpace(it, p, layout) : 0;
      const next = leaves[leaves.indexOf(p) + 1];
      const pchrome = chrome && r.leaf ? partChrome(q, it, p, next ? next.label : "$", lines > 0) : "";
      out.push(blk("part", `<div class="cbody">${r.html}</div>` + pchrome, { ...data, part: p.label }));
      if (lines > 0) out.push(blk("lines", `<div class="rule" style="height:${(Math.ceil(lines) * LINE_PT).toFixed(1)}pt"></div>` + (chrome ? `<div class="handle" data-id="${q.id}" data-part="${p.label}" title="drag to change the answer space; double-click to reset"></div>` : ""), { ...data, part: p.label, lines: Math.ceil(lines) }));
    }
    if (it.breaks["$"]) out.push(breakBlock(q.id, "$"));
    return out;
  }
  const k = kFor(q.fs);
  if (!compact) {
    for (const [i, s] of q.q_img.entries())
      out.push(blk("crop", crop(`img/q/${q.id}/${s.file}`, s, k, (i === 0 || s.num) ? numOverlay(q, s, num) : []), data));
    return out;
  }
  const base = `img/p/${q.id}`;
  const chosen = new Set(itemParts(q, it)), map = layout.relabel && partial ? relabelMap(q, chosen) : null;
  const parents = new Set(q.parts.filter(p => chosen.has(p.label) && p.parent).map(p => p.parent));
  const overlays = partOverlays(q, chosen, map);
  if (q.stem_img.length) out.push(blk("stem", q.stem_img.map(im => crop(`${base}/${im.file}`, im, k, numOverlay(q, im, num))).join(""), data));
  const leaves = leafParts(q).filter(p => chosen.has(p.label)), givenShown = new Set();
  for (const p of q.parts) {
    if (!(chosen.has(p.label) || (parents.has(p.label) && p.imgs.length))) continue;
    if (chosen.has(p.label)) {
      if (it.breaks[p.label]) out.push(breakBlock(q.id, p.label));
      const missing = p.depends_on.filter(d => !chosen.has(d)), text = it.given[p.label] ?? p.given;
      if (missing.length && text && !givenShown.has(text)) {
        givenShown.add(text);
        out.push(blk("given", `<b>${map ? "Given:" : `From part ${missing.map(partLabel).join(", ")}, not shown:`}</b> ${esc(text)}`, { ...data, part: p.label }));
      }
    }
    const imgs = p.imgs.map((im, i) => crop(`${base}/${im.file}`, im, k, [...numOverlay(q, im, num), ...(i === 0 ? (overlays[p.label] || []).map(o => ({ cls: "plab", ...o })) : [])])).join("");
    const lines = chosen.has(p.label) ? partSpace(it, p, layout) : 0;
    const next = leaves[leaves.indexOf(p) + 1];
    const pchrome = chrome && chosen.has(p.label) ? partChrome(q, it, p, next ? next.label : "$", lines > 0) : "";
    out.push(blk("part", imgs + pchrome, { ...data, part: p.label }));
    if (lines > 0) out.push(blk("lines", `<div class="rule" style="height:${(Math.ceil(lines) * LINE_PT).toFixed(1)}pt"></div>` + (chrome ? `<div class="handle" data-id="${q.id}" data-part="${p.label}" title="drag to change the answer space; double-click to reset"></div>` : ""), { ...data, part: p.label, lines: Math.ceil(lines) }));
  }
  if (it.breaks["$"]) out.push(breakBlock(q.id, "$"));
  return out;
}

/** separate Paper 1 / Paper 2 booklets: chosen in the layout and only when there is something for each */
export const twoBooklets = (paper, layout) => layout.booklets && layout.answerSpace && paper.items.some(it => S.byId[it.id]?.type === "mcq") && paper.items.some(it => S.byId[it.id]?.type === "written");
/** the whole paper as block HTML. chrome: editor controls (and drop targets at the end of each section) */
export function paperBlocks(paper, layout, { chrome = false } = {}) {
  const items = paper.items.filter(it => S.byId[it.id]);
  const nums = numbering({ ...paper, layout });
  const mcq = items.filter(it => S.byId[it.id].type === "mcq"), written = items.filter(it => S.byId[it.id].type === "written");
  const writtenMarks = written.reduce((t, it) => t + itemMarks(S.byId[it.id], it), 0);
  const out = [], pageBreak = () => out.push(blk("break", "", { auto: true }));
  const sheets = [...(layout.dataSheet ? S.sheets.datasheet.map(s => [s, "datasheet"]) : []), ...(layout.relationshipsSheet ? S.sheets.relationships.map(s => [s, "relationships"]) : [])];
  const sheetBlocks = () => { for (const [i, [src, kind]] of sheets.entries()) { pageBreak(); out.push(blk("sheet", `<img src="${esc(src)}" alt="SQA sheet">`, { anchor: sheets.findIndex(s => s[1] === kind) === i ? kind : null })); } };
  const section = (its, heading, type) => {
    if (!its.length) return;
    pageBreak(); out.push(blk("section", `<h2>${heading}</h2><p class="attempt">Attempt ALL questions</p>`, { anchor: type === "mcq" ? "s1" : "s2" }));
    for (const it of its) out.push(...itemBlocks(it, paper.items.indexOf(it), nums[it.id], layout, { chrome }));
    if (chrome) out.push(blk("drop", "", { kind: type }));
  };
  const gridPages = () => {   // answers in the booklet: the Section 1 instructions page and the answer grid
    if (!(mcq.length && layout.answerSpace)) return;
    pageBreak(); out.push(blk("instructions", instructionsHtml(mcq), { anchor: "s1-instructions" }));
    pageBreak(); out.push(blk("answergrid", gridHtml(mcq, nums), { anchor: "grid" }));
  };
  const extra = () => { for (let i = 0; i < layout.extraPages; i++) { pageBreak(); out.push(blk("extra", `<h2>ADDITIONAL SPACE FOR ANSWERS AND ROUGH WORK</h2>`, { kind: "written" })); } };
  if (twoBooklets(paper, layout)) {   // Paper 1: question paper for Section 1; Paper 2: answer grid and Section 2
    out.push(blk("booklet", "", { n: 1, title: "Paper 1 — Section 1 questions" }));
    if (layout.cover) out.push(blk("cover", cover1Html(paper, layout, mcq), { anchor: "cover1" }));
    sheetBlocks();
    section(mcq, `SECTION 1 — ${mcq.length} marks`, "mcq");
    out.push(blk("booklet", "", { n: 2, title: "Paper 2 — Answer grid and Section 2" }));
    if (layout.cover) out.push(blk("cover", coverHtml(paper, layout, items, { booklet2: true }), { anchor: "cover" }));
    gridPages();
    section(written, `SECTION 2 — ${writtenMarks} marks`, "written");
    extra();
    return out.join("");
  }
  if (layout.cover) out.push(blk("cover", coverHtml(paper, layout, items), { anchor: "cover" }));
  sheetBlocks();
  section(mcq, `SECTION 1 — ${mcq.length} marks`, "mcq");
  gridPages();
  section(written, `SECTION 2 — ${writtenMarks} marks`, "written");
  extra();
  return out.join("");
}

// ---- the marking scheme beside the paper (editor drawer / paper view), as rows per part
/** rows of {label, was, own, html} for a question's marking scheme. The marking rows are the SQA table rows;
 *  where a row prints its own question number / part labels (own = true) they are redrawn to match the paper and
 *  no extra label column is needed. */
function msRows(q, it, layout, num) {
  if (q.type === "mcq") return [{ label: `${num}.`, html: `<div class="answer">${esc(q.answer || "?")}</div>` }];
  const km = kFor(q.fs_ms || q.fs);
  const chosen = new Set(itemParts(q, it)), map = layout.relabel && isPartial(q, it) ? relabelMap(q, chosen) : null;
  if (hasText(q)) {
    const rows = textMsRows(q, chosen, { num, map });
    return rows.length ? [{ label: `${num}.`, own: true, html: `<div class="cbody">${rows.map(r => r.html).join("")}</div>` }]
      : [{ label: `${num}.`, html: `<p class="muted">Marking instructions not available.</p>` }];
  }
  const parts = q.parts.filter(p => chosen.has(p.label) && (p.ms_imgs || []).length);
  if (hasPartCrops(q) && parts.length) {
    const overlays = partOverlays(q, chosen, map, "ms_");
    return parts.map((p, i) => ({
      label: `${i === 0 ? `${num}. ` : ""}${shownLabel(p.label, map)}`, was: map && map[p.label] !== p.label ? `was ${partLabel(p.label)}` : "",
      own: !!(p.ms_lab || p.ms_imgs.some(im => im.num)),
      html: p.ms_imgs.map((im, j) => crop(`img/p/${q.id}/${im.file}`, im, km, [...(im.num ? [{ cls: "qnum", box: im.num.slice(0, 4), text: `${num}.${im.num[4] || ""}`, style: msNumStyle(q, im) }] : []),
        ...(j === 0 ? (overlays[p.label] || []).map(o => ({ cls: "plab", ...o })) : [])])).join(""),
    }));
  }
  if (q.ms_img.length) return [{ label: `${num}.`, html: q.ms_img.map(s => crop(`img/ms/${q.id}/${s.file}`, s, km, s.num ? [{ cls: "qnum", box: s.num.slice(0, 4), text: `${num}.${s.num[4] || ""}` }] : [])).join("") }];
  return [{ label: `${num}.`, html: `<p class="muted">Marking instructions not available.</p>` }];
}
/** the marking scheme prints its numbers in the paper's face at regular weight */
const msNumStyle = (q, im) => q.num_font?.family ? `font-family:${q.num_font.family},sans-serif;font-weight:normal;font-size:${(q.num_font.size / im.w * 100).toFixed(2)}cqw` : "";
/** the marking scheme of every question, in a column beside the pages; pages.js aligns each section with its
 *  question after pagination */
export function msColumnHtml(paper, layout) {
  const nums = numbering({ ...paper, layout });
  const sections = paper.items.filter(it => S.byId[it.id]).map(it => {
    const q = S.byId[it.id];
    const rows = msRows(q, it, layout, nums[it.id]).map(r => r.own
      ? `<tr><td colspan="2">${r.html}${r.was ? `<div class="muted small">${esc(r.label)} ${esc(r.was)}</div>` : ""}</td></tr>`
      : `<tr><td class="lab">${esc(r.label)}${r.was ? `<div class="muted">${esc(r.was)}</div>` : ""}</td><td>${r.html}</td></tr>`).join("");
    return `<section data-item="${q.id}"><h4>Question ${nums[it.id]} <span class="muted">${esc(q.source.label)}</span></h4><table class="mstable">${rows}</table></section>`;
  }).join("");
  return `<div class="mscol">${sections}</div>`;
}
