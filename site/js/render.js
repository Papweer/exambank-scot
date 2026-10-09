// HTML for questions (whole, or a selection of parts), cards and tags.
import { S, unitOf, topicName, zoom, inBasket } from "./state.js";
import { esc, sum, partLabel, uniq } from "./util.js";
import { formulaList } from "./tex.js";
import { svgBox } from "./svg.js";
import { leafParts, hasPartCrops, relabelMap, partOverlays, shownLabel } from "./papermodel.js";
import { hasText, textBody, mcqBody, textMsRows, PT } from "./qtext.js";
export { leafParts, hasPartCrops };

const TARGET_TEXT_HEIGHT = 12.5;   // every paper's text is scaled to this word height (pt) before the viewer zoom
/** css px per pt for crops with text height fs */
export const scaleFor = fs => (fs ? TARGET_TEXT_HEIGHT / fs : 1) * zoom();

/** a box drawn over a crop: [x, y, w, h] as fractions of the crop; text is right-aligned to the box like the printed label */
function overlayHtml(cls, box, text, im) {
  const [x, y, w, h] = box;
  const hFrac = h * im.h / im.w;     // box height as a fraction of the crop width (cqw units)
  return `<div class="${cls}" style="right:${((1 - x - w) * 100).toFixed(2)}%;top:${(y * 100).toFixed(2)}%;height:${(h * 100).toFixed(2)}%;min-width:${(w * 100).toFixed(2)}%;font-size:${(hFrac * 82).toFixed(2)}cqw">${esc(text)}</div>`;
}

/** a question/marking-scheme segment, with the new question number drawn over the whited-out original */
function segmentHtml(q, seg, kind, num) {
  const k = scaleFor(kind === "ms" ? (q.fs_ms || q.fs) : q.fs);
  const number = (seg.num && num != null) ? overlayHtml("qnum", seg.num.slice(0, 4), `${num}.${seg.num[4] || ""}`, seg) : "";
  return `<div class="seg" style="width:${(seg.w * k).toFixed(1)}px"><div class="svg" data-src="img/${kind}/${q.id}/${seg.file}" style="aspect-ratio:${seg.w}/${seg.h}"></div>${number}</div>`;
}

export const difficultyDots = d => "●".repeat(d || 0) + "○".repeat(3 - (d || 0));

function tagsHtml(q, { family = true, marks = true, kind = marks, parts = true, markCount = null } = {}) {
  const t = [`<span class="tag unit-${unitOf(q)}">${esc(topicName(q.topics[0]))}</span>`];
  if (marks) t.push(`<span class="tag">${q.type === "mcq" ? "MCQ" : (markCount ?? q.marks) + " marks"}</span>`);
  if (kind) t.push(`<span class="tag">${esc(q.kind)}</span>`);
  if (parts && q.type === "written" && leafParts(q).length > 1) t.push(`<span class="tag">${leafParts(q).length} parts</span>`);
  if (marks) t.push(`<span class="tag diff" title="difficulty">${difficultyDots(q.difficulty)}</span>`);
  if (q.content && q.content.src === "draft") t.push(`<span class="tag draft" title="text converted automatically (${q.content.flags} points flagged), not yet checked by the model pass">auto text</span>`);
  if (q.content && q.content.review) t.push(`<span class="tag offspec" title="${esc(Object.entries(q.content.review).map(([k, v]) => `${k}: ${v}`).join("\n"))}">review</span>`);
  if (q.in_spec !== "yes") t.push(`<span class="tag offspec">${q.in_spec === "no" ? "off-spec" : "partly off-spec"}</span>`);
  if (family && q.family) t.push(`<span class="tag fam" data-fam="${q.family}">⇄ ${S.famById[q.family].members.length} variants</span>`);
  return t.join(" ");
}

export const basketButton = q => inBasket(q.id)
  ? `<button class="small" data-act="basket-remove" data-id="${q.id}">✓ In paper</button>`
  : `<button class="small primary" data-act="basket-add" data-id="${q.id}">+ Add to paper</button>`;
/** the "Choose parts…" button for questions that can be added part by part */
export const partsButton = q => (hasPartCrops(q) && leafParts(q).length > 1)
  ? `<button class="small" data-act="pick-parts" data-id="${q.id}">Choose parts…</button>` : "";

const msToggle = showMs => `<button class="small" data-act="toggle-ms">${showMs ? "Hide" : "Show"} marking scheme</button>`;
const usedHtml = (codes, summary) => codes.length
  ? `<div class="used"><span class="muted">Relationships used:</span> ${formulaList(codes)}${summary ? `<div class="muted small" style="flex-basis:100%">${esc(summary)}</div>` : ""}</div>`
  : (summary ? `<p class="muted small">${esc(summary)}</p>` : "");

/** a part crop with its relabel overlays */
function partImg(base, im, k, overlays) {
  const over = overlays.map(o => overlayHtml("plab", o.box, o.text, im)).join("");
  return `<div class="seg" style="width:${(im.w * k).toFixed(1)}px"><div class="svg" data-src="${base}/${im.file}" style="aspect-ratio:${im.w}/${im.h}"></div>${over}</div>`;
}

/** the stem followed by the chosen parts; results of omitted earlier parts are stated before the part needing them.
 *  relabel renumbers the shown parts; given overrides the stated results per part; wrap(p, html) decorates each
 *  leaf part (used by the part picker). Paper pages are built from blocks.js instead. */
function partsBody(q, chosen, { relabel = false, given = {}, wrap = null } = {}) {
  if (hasText(q)) return textBody(q, chosen, { map: relabel ? relabelMap(q, chosen) : null, k: PT * zoom(), given, wrap }, 11 * zoom());
  const base = `img/p/${q.id}`, k = scaleFor(q.fs);
  const parents = new Set(q.parts.filter(p => chosen.has(p.label) && p.parent).map(p => p.parent));
  const map = relabel ? relabelMap(q, chosen) : null, overlays = partOverlays(q, chosen, map);
  let body = `<div class="stem">${q.stem_img.map(im => svgBox(base, im, k)).join("")}</div>`;
  const givenShown = new Set();
  for (const p of q.parts) {
    if (!(chosen.has(p.label) || (parents.has(p.label) && p.imgs.length))) continue;
    let html = "";
    if (chosen.has(p.label)) {
      const missing = p.depends_on.filter(d => !chosen.has(d));
      const text = given[p.label] ?? p.given;
      if (missing.length && text && !givenShown.has(text)) {
        givenShown.add(text);
        const lead = map ? "Given:" : `From part ${missing.map(partLabel).join(", ")}, not shown:`;
        html += `<div class="given"><b>${lead}</b> ${esc(text)}</div>`;
      }
    }
    html += p.imgs.map((im, i) => partImg(base, im, k, i === 0 ? (overlays[p.label] || []) : [])).join("");
    body += (wrap && p.marks != null) ? wrap(p, html) : html;
  }
  return body;
}

/** "(a)(i), (b)" for the chosen parts, with the original labels when relabelled */
function partsCaption(q, chosen, relabel) {
  const map = relabel ? relabelMap(q, chosen) : null;
  return leafParts(q).filter(p => chosen.has(p.label))
    .map(p => map && map[p.label] !== p.label ? `${shownLabel(p.label, map)} [was ${partLabel(p.label)}]` : partLabel(p.label)).join(", ");
}

/** a question with its marking scheme (hidden until toggled unless showMs).
 *  compact: stem + parts without the exam paper's answer space and "(continued)" headers (screen use);
 *  otherwise the original pages (exam layout / print).
 *  parts: leaf labels to show (null = the whole question); relabel/given as in partsBody; tools: extra toolbar html */
export function questionHtml(q, { num = null, showMs = false, label = true, toggle = true, compact = false, parts = null, relabel = false, given = {}, tools = "" } = {}) {
  const partial = parts && hasPartCrops(q) && parts.length < leafParts(q).length;
  const chosen = new Set(partial ? parts : leafParts(q).map(p => p.label));
  const body = hasText(q) && q.type === "mcq" ? mcqBody(q, { num, k: PT * zoom() }, 11 * zoom())
    : (hasText(q) || ((compact || partial) && hasPartCrops(q)))
    ? partsBody(q, chosen, { relabel: relabel && partial, given })
    : q.q_img.map((s, i) => segmentHtml(q, s, "q", (i === 0 || s.num) ? num : null)).join("");
  const marks = partial ? sum(q.parts.filter(p => chosen.has(p.label)), p => p.marks || 0) : q.marks;
  const caption = partial ? partsCaption(q, chosen, relabel) : "";
  const also = q.also_in.length ? ` <span class="muted" title="identical question also set in: ${esc(q.also_in.join("; "))}">(+${q.also_in.length} identical)</span>` : "";
  const src = `${esc(q.source.label)}${partial ? ` · parts ${esc(caption)}` : also}`;
  let ms;
  if (q.type === "mcq") ms = `<div class="ms"><h4>Answer</h4><div class="answer">${esc(q.answer || "?")}</div>${usedHtml(q.formulas || [], q.summary)}</div>`;
  else if (hasText(q)) {
    const rows = textMsRows(q, chosen, { num, map: partial && relabel ? relabelMap(q, chosen) : null, k: PT * zoom() });
    const ps = q.parts.filter(p => chosen.has(p.label));
    ms = `<div class="ms"><h4>Marking instructions - ${esc(q.source.label)}${partial ? ` parts ${esc(caption)}` : ""}</h4>${usedHtml(partial ? uniq(ps.flatMap(p => p.formulas)) : (q.formulas || []), partial ? "" : q.summary)}${rows.length ? `<div class="cbody" style="font-size:${11 * zoom()}pt">${rows.map(r => r.html).join("")}</div>` : `<p class="muted">Marking instructions not available.</p>`}</div>`;
  } else if (partial) {
    const ps = q.parts.filter(p => chosen.has(p.label)), km = scaleFor(q.fs_ms || q.fs);
    const rows = ps.flatMap(p => p.ms_imgs.map(im => svgBox(`img/p/${q.id}`, im, km))).join("");
    ms = `<div class="ms"><h4>Marking instructions - ${esc(q.source.label)} parts ${esc(caption)}</h4>${usedHtml(uniq(ps.flatMap(p => p.formulas)), "")}${rows || `<p class="muted">Marking instructions not available.</p>`}</div>`;
  } else if (q.ms_img.length) ms = `<div class="ms"><h4>Marking instructions - ${esc(q.source.label)}</h4>${usedHtml(q.formulas || [], q.summary)}${q.ms_img.map(s => segmentHtml(q, s, "ms", num)).join("")}</div>`;
  else ms = `<div class="ms muted">Marking instructions not available.</div>`;
  const toolbar = (toggle || tools) ? `<div class="toolbar">${toggle ? msToggle(showMs) : ""}${tools}</div>` : "";
  return `<div class="qview ${showMs ? "with-ms" : ""}" data-id="${q.id}">
    <div class="qhead">${num != null ? `<span class="num">${num}.</span>` : ""}<span>${tagsHtml(q, { markCount: marks, family: !partial, parts: !partial })}</span>${label ? `<span class="src">${src}</span>` : ""}</div>
    <div class="qbody">${body}${toolbar}</div>
    <div class="ms-wrap ${showMs ? "" : "hidden"}">${ms}</div>
  </div>`;
}

/** a generated practice item: the stem plus the selected parts, with a link to the full question */
export const itemHtml = (q, selected, { showMs = false } = {}) =>
  questionHtml(q, { compact: true, parts: selected, showMs, tools: `<a class="btn small" href="#" data-act="practice-full">Show the full question</a>` });

/** the part picker: the compact question with a checkbox above every leaf part */
export function pickerHtml(q, selected) {
  const chosen = new Set(selected);
  const row = (p, html) => `<div class="pick ${chosen.has(p.label) ? "on" : ""}" data-part="${p.label}">
    <label class="chk"><input type="checkbox" data-pick="${p.label}" ${chosen.has(p.label) ? "checked" : ""}> <b>${partLabel(p.label)}</b>
      <span class="muted">${p.marks} mark${p.marks === 1 ? "" : "s"}${p.topic ? " · " + esc(topicName(p.topic)) : ""}${p.kind ? " · " + esc(p.kind) : ""}${p.depends_on.length ? " · needs " + p.depends_on.map(partLabel).join(", ") : ""}</span></label>${html}</div>`;
  return `<div class="qview picker" data-id="${q.id}">
    <div class="qhead"><span>${tagsHtml(q, { family: false })}</span><span class="src">${esc(q.source.label)}</span></div>
    <div class="qbody">${partsBody(q, new Set(leafParts(q).map(p => p.label)), { wrap: row })}</div>
  </div>`;
}

/** the strip of a family's members (thumbnails); `attr` is the data attribute a click should carry */
export function variantsHtml(q, currentId, attr = "data-open") {
  if (!q.family) return "";
  return `<div class="variants">${S.famById[q.family].members.map(id => {
    const m = S.byId[id];
    return `<div class="v ${id === currentId ? "current" : ""}" ${attr}="${id}">${thumbHtml(m)}<div><b>${esc(m.source.label)}</b></div><div class="muted">${esc(m.summary_clean || m.summary)}</div></div>`;
  }).join("")}</div>`;
}

const thumbHtml = q => `<div class="svg" data-src="img/q/${q.id}/${q.q_img[0].file}" style="aspect-ratio:${q.q_img[0].w}/${q.q_img[0].h}"></div>`;

export function cardHtml(q) {
  const marks = q.type === "mcq" ? "MCQ · 1 mark" : `${q.marks} marks`;
  const parts = leafParts(q).length > 1 ? `<span class="badge br">${leafParts(q).length} parts</span>` : "";
  const variants = q.family ? `<span class="badge tl fam" data-fam="${q.family}">⇄ ${S.famById[q.family].members.length} variants</span>` : "";
  return `<div class="card" data-id="${q.id}">
    <div class="thumb" data-open="${q.id}">${thumbHtml(q)}
      ${variants}<span class="badge tr" title="difficulty">${difficultyDots(q.difficulty)}</span><span class="badge bl">${marks}</span>${parts}</div>
    <div class="meta">${tagsHtml(q, { marks: false, kind: true, parts: false, family: false })}</div>
    <div class="summary">${esc(q.summary_clean || q.summary)}</div>
    <div class="actions"><span class="tag src">${esc(q.source.label)}</span><span style="flex:1"></span>${basketButton(q)}</div>
  </div>`;
}
