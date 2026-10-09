// Loaded data, the paper being built ("basket"), saved papers and per-viewer settings.
import { storage, randomSeed } from "./util.js";
import { normalisePaper, normaliseItem } from "./papermodel.js";

export const S = {
  q: [],          // question records (data/questions.json)
  byId: {},
  fam: [],        // variant families (data/families.json)
  famById: {},
  tax: null,      // taxonomy (data/taxonomy.json)
  sheets: { datasheet: ["img/datasheet.png"], relationships: [] },   // SQA sheets for papers (data/sheets.json)
  topicOrder: [],
  basket: normalisePaper(storage.get("hp_basket", null) || { title: "My paper", items: [] }),
  filter: null,   // the filter parsed from the current URL (set by the router on every render)
};

export async function loadData() {
  const [q, fam, tax, sheets, content] = await Promise.all(["data/questions.json", "data/families.json", "data/taxonomy.json", "data/sheets.json", "data/content.json"]
    .map(u => fetch(u).then(r => r.ok ? r.json() : null).catch(() => null)));
  S.q = q; S.fam = fam; S.tax = tax;
  if (sheets) S.sheets = sheets;
  for (const x of q) { S.byId[x.id] = x; if (content && content[x.id]) x.content = content[x.id]; }   // the question as text blocks
  for (const f of fam) S.famById[f.id] = f;
  S.topicOrder = Object.keys(tax.topics);
}

export const unitOf = q => (q.unit === "OFF" || q.unit === "SKILLS") ? q.unit : ((q.topics[0] || "").split(".")[0] || q.unit);
export const topicIndex = t => { const i = S.topicOrder.indexOf(t); return i < 0 ? 999 : i; };
export const topicName = t => S.tax.topics[t] || t;

// ---- per-viewer settings
export const zoom = () => Number(storage.get("hp_zoom", 1.3)) || 1.3;
export const setZoom = z => storage.set("hp_zoom", Math.min(2, Math.max(0.6, Math.round(z * 10) / 10)));
/** a random seed that stays fixed for the browser session (which variant of each family Browse shows) */
export function sessionSeed() {
  let s = Number(sessionStorage.getItem("hp_seed"));
  if (!s) { s = randomSeed(); sessionStorage.setItem("hp_seed", s); }
  return s;
}

// ---- the paper being built
const basketListeners = [];
export const onBasketChange = fn => basketListeners.push(fn);
export function saveBasket() { storage.set("hp_basket", S.basket); basketListeners.forEach(fn => fn(S.basket)); }
export const basketItem = id => S.basket.items.find(it => it.id === id);
export const inBasket = id => !!basketItem(id);
/** add a question (or, with `parts`, a selection of its leaf parts); an item already in the paper takes the new selection */
export function addToBasket(id, parts = null) {
  const it = basketItem(id);
  if (it) it.parts = parts;
  else S.basket.items.push(normaliseItem({ id, parts }));
  saveBasket();
}
export function removeFromBasket(id) { S.basket.items = S.basket.items.filter(it => it.id !== id); saveBasket(); }
export const basketQuestions = () => S.basket.items.map(it => S.byId[it.id]).filter(Boolean);
export function replaceBasket(paper) { S.basket = normalisePaper({ ...paper, id: undefined, created: undefined }); saveBasket(); }

// ---- saved papers
export const loadPapers = () => storage.get("hp_papers", []).map(normalisePaper);
export const savePapers = papers => storage.set("hp_papers", papers);
export function savePaper(paper) {
  const papers = loadPapers();
  papers.unshift(normalisePaper({ ...paper, id: Date.now().toString(36), created: Date.now() }));
  savePapers(papers);
}
