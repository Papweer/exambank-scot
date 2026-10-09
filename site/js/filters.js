// Filter state (kept in the URL hash), question matching, ordering and family collapsing.
import { S, unitOf, topicIndex, sessionSeed, inBasket } from "./state.js";
import { uniq, rng, shuffle } from "./util.js";

export const DEFAULT_FILTER = {
  topic: [], tmode: "any",            // topic codes; "any" topic of the question or its "primary" topic
  type: [],                           // mcq | written
  kind: [], kmode: "dominant",        // kinds; the question's "dominant" kind or "any" sub-part's
  diff: [],                           // 1..3
  marks: [0, 30],                     // written questions only
  series: [], years: [2007, 2026],
  spec: ["yes"],                      // yes | partial | no
  skills: [],                         // uncertainty | experimental | open
  formula: [], fmode: "any",          // relationship codes; "any" or "all" of them
  q: "",                              // free text
  collapse: true,                     // one question per variant family
  nobasket: false,                    // hide questions already in the paper
  sort: "topic", seed: 0,
};
const NUMERIC = new Set(["marks", "years", "diff"]);

/** #/path?k=v -> { path, params, f } */
export function parseHash() {
  const h = location.hash.slice(1) || "/browse";
  const [path, qs = ""] = h.split("?");
  const params = new URLSearchParams(qs);
  const f = structuredClone(DEFAULT_FILTER);
  for (const k of Object.keys(f)) {
    if (!params.has(k)) continue;
    const v = params.get(k);
    if (Array.isArray(f[k])) f[k] = v === "" ? [] : v.split(",").map(x => NUMERIC.has(k) ? Number(x) : x);
    else if (typeof f[k] === "boolean") f[k] = v === "1";
    else if (typeof f[k] === "number") f[k] = Number(v);
    else f[k] = v;
  }
  return { path, params, f };
}
/** build a hash for a path, a filter (only non-default values are written) and extra params */
export function hashFor(path, f, extra = {}) {
  const p = new URLSearchParams();
  for (const k of Object.keys(DEFAULT_FILTER)) {
    const v = f[k];
    if (JSON.stringify(v) === JSON.stringify(DEFAULT_FILTER[k])) continue;
    p.set(k, Array.isArray(v) ? v.join(",") : typeof v === "boolean" ? (v ? "1" : "0") : String(v));
  }
  for (const [k, v] of Object.entries(extra)) if (v !== undefined && v !== null) p.set(k, v);
  const s = p.toString();
  return `#${path}${s ? "?" + s : ""}`;
}

const SKILL_TESTS = {
  uncertainty: q => q.topics.includes("SKILLS.uncertainty") || q.parts.some(p => p.topic === "SKILLS.uncertainty"),
  experimental: q => q.topics.includes("SKILLS.experimental") || q.kind === "experimental" || q.parts.some(p => p.topic === "SKILLS.experimental" || p.kind === "experimental"),
  open: q => q.topics.includes("SKILLS.open") || q.kind === "open",
};
const hasFormulas = (codes, f) => f.fmode === "all" ? f.formula.every(x => codes.includes(x)) : f.formula.some(x => codes.includes(x));

/** does a whole question satisfy the filter? */
export function matches(q, f) {
  if (f.spec.length && !f.spec.includes(q.in_spec)) return false;
  if (f.topic.length && (f.tmode === "primary" ? !f.topic.includes(q.topics[0]) : !q.topics.some(t => f.topic.includes(t)))) return false;
  if (f.type.length && !f.type.includes(q.type)) return false;
  if (f.kind.length) {
    const kinds = f.kmode === "any" ? uniq([q.kind, ...q.parts.map(p => p.kind)]) : [q.kind];
    if (!kinds.some(k => f.kind.includes(k))) return false;
  }
  if (f.diff.length && !f.diff.includes(q.difficulty)) return false;
  if (q.type === "written" && (q.marks < f.marks[0] || q.marks > f.marks[1])) return false;
  if (f.series.length && !f.series.includes(q.source.series)) return false;
  if (q.source.year < f.years[0] || q.source.year > f.years[1]) return false;
  if (f.skills.length && !f.skills.some(s => SKILL_TESTS[s](q))) return false;
  if (f.formula.length && !hasFormulas(q.formulas || [], f)) return false;
  if (f.nobasket && S.basket.items.some(it => it.id === q.id || (q.family && S.byId[it.id]?.family === q.family))) return false;
  if (f.q) {
    const needle = f.q.toLowerCase();
    if (!(q.summary_clean + " " + q.source.label + " " + q.text).toLowerCase().includes(needle)) return false;
  }
  return true;
}

const ORDERS = {
  topic: (a, b) => topicIndex(a.topics[0]) - topicIndex(b.topics[0]) || b.source.year - a.source.year || a.source.q - b.source.q,
  year: (a, b) => b.source.year - a.source.year || a.source.part - b.source.part || a.source.q - b.source.q,
  difficulty: (a, b) => a.difficulty - b.difficulty || topicIndex(a.topics[0]) - topicIndex(b.topics[0]),
  marks: (a, b) => b.marks - a.marks || topicIndex(a.topics[0]) - topicIndex(b.topics[0]),
};
export const SORT_MODES = [...Object.keys(ORDERS), "shuffle"];
export function sortQuestions(list, mode, seed = 1) {
  if (mode === "shuffle") return shuffle(list, rng(seed || 1));
  return list.slice().sort(ORDERS[mode] || ORDERS.topic);
}

/** one question per family, chosen with the seed (the same seed always picks the same member) */
function collapseFamilies(list, seed) {
  const groups = new Map(), out = [];
  for (const q of list) {
    if (!q.family) { out.push(q); continue; }
    if (!groups.has(q.family)) groups.set(q.family, []);
    groups.get(q.family).push(q);
  }
  for (const [fid, members] of groups) {
    const r = rng((seed || 1) ^ (fid.split("_")[1] | 0) * 2654435761);
    out.push(members[Math.floor(r() * members.length)]);
  }
  return out;
}

/** the filtered, collapsed, ordered question list */
export function pool(f) {
  const seed = f.seed || sessionSeed();
  let list = S.q.filter(q => matches(q, f));
  if (f.collapse) list = collapseFamilies(list, seed);
  return sortQuestions(list, f.sort, seed);
}

/** which parts of a written question match the part-level filters (topic, kind, relationships).
 *  null = show the whole question (no part-level filter, no part data, or every part matches); [] = nothing relevant */
export function selectParts(q, f) {
  if (q.type !== "written" || !q.stem_img || !q.parts.some(p => p.imgs && p.imgs.length)) return null;
  const byTopic = f.topic.length > 0, byFormula = f.formula.length > 0, byKind = f.kind.length > 0;
  if (!byTopic && !byFormula && !byKind) return null;
  const leaves = q.parts.filter(p => p.marks != null);
  const ok = p => (!byTopic || f.topic.includes(p.topic)) && (!byKind || f.kind.includes(p.kind)) && (!byFormula || hasFormulas(p.formulas, f));
  const sel = leaves.filter(ok).map(p => p.label);
  return sel.length === leaves.length ? null : sel;
}
/** practice pool: like pool(), but written questions must have at least one matching part */
export function practicePool(f) {
  return pool(f).filter(q => { const sel = selectParts(q, f); return sel === null || sel.length > 0; });
}
