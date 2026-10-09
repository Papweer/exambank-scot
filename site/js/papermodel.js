// The paper model: items (a question, or a selection of its parts), layout options, relabelling of parts and the
// paper.json format. Storage lives in state.js; blocks.js renders from here.
import { S } from "./state.js";
import { sum, partLabel } from "./util.js";

const PAPER_VERSION = 2;
export const DEFAULT_LAYOUT = {
  relabel: true,        // renumber (a), (b)… when parts are left out
  showSource: true,     // the grey "Higher 2019 Q5" label on each question
  answerSpace: 0,       // compact layout: ruled lines after each part, this many per mark (0 = none)
  numbering: "sections",   // "sections": 1… restarts in each section | "continuous": 1… across the paper
  cover: true,          // the cover (title, sections, instructions)
  instructions: "",     // replaces the default cover instructions when set
  dataSheet: true,      // the SQA data sheet after the cover
  relationshipsSheet: false,   // the SQA relationships sheet after the data sheet
  marksTable: false,    // marks by topic on the cover
  extraPages: 0,        // blank "additional space for answers" pages at the end
  booklets: true,       // Paper 1 (Section 1 questions) and Paper 2 (answer grid + Section 2) as separate booklets
};
export const DEFAULT_INSTRUCTIONS = "Use the SQA data sheet and relationships sheet. Where a question refers to a page number or to square-ruled paper in its original booklet, use your own graph paper.";
export const ANSWER_SPACE_OPTIONS = [[0, "No answer space"], [1, "Exam answer space"]];   // 1 = the space each part had on its paper

export const leafParts = q => q.parts.filter(p => p.marks != null);
/** can the question be shown as stem + parts (no answer space, no page furniture)? */
export const hasPartCrops = q => q.type === "written" && (q.parts.some(p => p.imgs && p.imgs.length) || !!(q.content && q.parts.some(p => q.content.pieces[p.label])));

/** a paper of any stored version -> the current shape (older baskets, saved papers and shared links) */
export function normalisePaper(p) {
  return {
    version: PAPER_VERSION,
    id: p.id, created: p.created,
    title: p.title || "My paper", subtitle: p.subtitle || "",
    items: (p.items || []).filter(it => it && it.id).map(normaliseItem),
    layout: normaliseLayout(p.layout),
  };
}
function normaliseLayout(l = {}) {
  const out = { ...DEFAULT_LAYOUT };
  for (const k of Object.keys(DEFAULT_LAYOUT)) if (l[k] !== undefined && typeof l[k] === typeof DEFAULT_LAYOUT[k]) out[k] = l[k];
  if (!["sections", "continuous"].includes(out.numbering)) out.numbering = DEFAULT_LAYOUT.numbering;
  out.answerSpace = Math.max(0, Math.min(8, Number(out.answerSpace) || 0));
  out.extraPages = Math.max(0, Math.min(6, Math.round(Number(out.extraPages) || 0)));
  return out;
}
export const normaliseItem = it => ({
  id: it.id,
  parts: Array.isArray(it.parts) && it.parts.length ? it.parts.slice() : null,   // leaf labels; null = whole question
  given: { ...(it.given || {}) },                                                 // part label -> replacement "given" text
  space: { ...(it.space || {}) },      // part label -> answer lines set by hand (overrides the layout's lines per mark)
  breaks: { ...(it.breaks || {}) },    // page breaks: "*" before the question, "$" after it, or before a part label
  note: it.note || "",
});
const LINE = 21;   // pt per line of answer space (blocks.js LINE_PT)
/** answer lines after a part: the item's own value, else - with the layout's exam spacing on - the space the part
 *  had on its own paper (old papers answered in a separate booklet get two lines per mark) */
export const partSpace = (item, p, layout) => item.space[p.label] ?? (layout.answerSpace
  ? Math.max(2, Math.round((p.space || (p.marks || 1) * 2 * LINE) / LINE)) : 0);

/** the leaf labels an item shows (all of them for a whole question), in the question's order */
export function itemParts(q, item) {
  const leaves = leafParts(q).map(p => p.label);
  if (!item.parts || !hasPartCrops(q)) return leaves;
  const chosen = new Set(item.parts);
  return leaves.filter(l => chosen.has(l));
}
export const isPartial = (q, item) => item.parts != null && itemParts(q, item).length < leafParts(q).length;
export const itemMarks = (q, item) => q.type === "mcq" ? 1 : (item.parts ? sum(q.parts.filter(p => item.parts.includes(p.label)), p => p.marks || 0) : q.marks);

// ---- relabelling
const LETTERS = "abcdefghijkl", ROMAN = ["i", "ii", "iii", "iv", "v", "vi", "vii", "viii", "ix", "x"];
/** original label -> new label for the parts shown (chosen leaves and their parents).
 *  Top-level parts become (a), (b)…; sub-parts (i), (ii)… restart under each parent. A bare heading parent
 *  (no text of its own) with a single kept child collapses into one letter. */
export function relabelMap(q, chosen) {
  const shownParents = new Set(q.parts.filter(p => chosen.has(p.label) && p.parent).map(p => p.parent));
  const map = {};
  let n = 0;
  for (const t of q.parts.filter(p => !p.parent && (chosen.has(p.label) || shownParents.has(p.label)))) {
    const letter = LETTERS[n++] || "?";
    const kids = q.parts.filter(p => p.parent === t.label && chosen.has(p.label));
    map[t.label] = letter;
    if (kids.length === 1 && !(t.imgs || []).length) map[kids[0].label] = letter;    // promoted: "(b)" alone
    else kids.forEach((k, i) => map[k.label] = `${letter}.${ROMAN[i] || "?"}`);
  }
  return map;
}
/** "(a)(ii)" for the label a part shows under a relabel map (its original label when not relabelled) */
export const shownLabel = (label, map) => partLabel(map ? (map[label] || label) : label);

/** the overlays that redraw the printed part labels under a relabel map: {part label: [{box, text}]}, box =
 *  [x, y, w, h] as fractions of the part's first crop. A parent's letter is printed either on its own intro
 *  ("lab" of a parent with text) or on its first child's line ("plab"); when neither is on the paper - the child
 *  carrying it was left out - the first shown child writes the full "(a)(i)" in its own box.
 *  prefix "ms_" does the same for the marking rows (ms_lab / ms_plab, boxes on the first marking crop). */
export function partOverlays(q, chosen, map, prefix = "") {
  const over = {};
  if (!map) return over;
  const lab = p => p[prefix + "lab"], plab = p => p[prefix + "plab"];
  const parents = new Set(q.parts.filter(p => chosen.has(p.label) && p.parent).map(p => p.parent));
  const visible = new Set();              // parents whose letter is already on the paper
  const overlay = (box, text) => ({ box: box.slice(0, 4), text, was: box[4] });
  for (const p of q.parts) {
    const ov = [];
    if (!p.parent) {
      if (!(chosen.has(p.label) || parents.has(p.label)) || !((prefix ? p.ms_imgs : p.imgs) || []).length) continue;
      if (lab(p)) ov.push(overlay(lab(p), partLabel(map[p.label])));
      visible.add(p.label);
    } else {
      if (!chosen.has(p.label)) continue;
      const [letter, roman] = map[p.label].split(".");
      const sameBox = plab(p) && lab(p) && plab(p).slice(0, 4).join() === lab(p).slice(0, 4).join();
      const combined = sameBox || (!visible.has(p.parent) && !plab(p));
      if (plab(p) && !sameBox) ov.push(overlay(plab(p), `(${letter})`));
      if (lab(p)) ov.push(overlay(lab(p), combined ? (roman ? `(${letter})(${roman})` : `(${letter})`) : (roman ? `(${roman})` : "")));
      visible.add(p.parent);
    }
    over[p.label] = ov.filter(o => o.text !== o.was);
  }
  return over;
}

// ---- paper.json
export function paperJson(paper) {
  const { id, created, ...rest } = paper;
  return JSON.stringify({ ...rest, sources: paper.items.map(it => S.byId[it.id]?.source.label) }, null, 1);
}
export const paperFromJson = txt => normalisePaper(JSON.parse(txt));

/** question numbers for the paper's items, by section or continuous: {id: number} */
export function numbering(paper) {
  const items = paper.items.filter(it => S.byId[it.id]);
  const mcq = items.filter(it => S.byId[it.id].type === "mcq"), written = items.filter(it => S.byId[it.id].type === "written");
  const out = {};
  mcq.forEach((it, i) => out[it.id] = i + 1);
  written.forEach((it, i) => out[it.id] = i + 1 + (paper.layout.numbering === "continuous" ? mcq.length : 0));
  return out;
}

/** marks by topic for a paper: [{topic, marks}] */
export function marksByTopic(paper) {
  const t = {};
  for (const it of paper.items) {
    const q = S.byId[it.id];
    if (!q) continue;
    if (q.type === "mcq" || !leafParts(q).length) { t[q.topics[0]] = (t[q.topics[0]] || 0) + itemMarks(q, it); continue; }
    for (const l of itemParts(q, it)) { const p = q.parts.find(x => x.label === l); const k = p.topic || q.topics[0]; t[k] = (t[k] || 0) + (p.marks || 0); }
  }
  return Object.entries(t).map(([topic, marks]) => ({ topic, marks }));
}
/** marks by kind and question counts by difficulty: {kinds: [{kind, marks}], difficulty: [n1, n2, n3]} */
export function marksBreakdown(paper) {
  const kinds = {}, difficulty = [0, 0, 0];
  for (const it of paper.items) {
    const q = S.byId[it.id];
    if (!q) continue;
    if (q.difficulty) difficulty[q.difficulty - 1]++;
    if (q.type === "mcq" || !leafParts(q).length) { kinds[q.kind] = (kinds[q.kind] || 0) + itemMarks(q, it); continue; }
    for (const l of itemParts(q, it)) { const p = q.parts.find(x => x.label === l); const k = p.kind || q.kind; kinds[k] = (kinds[k] || 0) + (p.marks || 0); }
  }
  return { kinds: Object.entries(kinds).map(([kind, marks]) => ({ kind, marks })).sort((a, b) => b.marks - a.marks), difficulty };
}
