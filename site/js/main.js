// Entry point: loads the data, routes the URL hash to a view, and dispatches clicks/changes to the modules' actions.
import { S, loadData, onBasketChange, saveBasket, zoom, setZoom } from "./state.js";
import { $, $$, esc } from "./util.js";
import { parseHash } from "./filters.js";
import { hydrateSvgs } from "./svg.js";
import { layoutPages } from "./pages.js";
import { fontCss, CONTENT_CSS, fitMath } from "./content.js";
import { core } from "./core.js";
import * as modal from "./modal.js";
import * as filtersUi from "./filters_ui.js";
import * as browse from "./views/browse.js";
import * as practice from "./views/practice.js";
import * as builder from "./views/builder.js";
import * as paper from "./views/paper.js";
import * as pages from "./views/pages.js";

const ROUTES = [
  ["/q/", (path) => browse.viewQuestion(path.slice(3))],
  ["/practice", (path, params, f) => practice.viewPractice(f, params)],
  ["/build", (path, params, f) => builder.viewBuild(f)],
  ["/papers", () => paper.viewPapers()],
  ["/paper", (path, params) => paper.viewPaper(params)],
  ["/families", () => pages.viewFamilies()],
  ["/about", () => pages.viewAbout()],
  ["/", (path, params, f) => browse.viewBrowse(f)],
];

/** every data-act handler, keyed by name: (element, event) => void */
const ACTIONS = Object.assign({},
  modal.actions, filtersUi.actions, browse.actions, practice.actions, builder.actions, paper.actions,
  {
    "toggle-ms": t => {
      const qv = t.closest(".qview"), wrap = qv.querySelector(".ms-wrap");
      wrap.classList.toggle("hidden");
      qv.classList.toggle("with-ms", !wrap.classList.contains("hidden"));
      t.textContent = (wrap.classList.contains("hidden") ? "Show" : "Hide") + " marking scheme";
      hydrateSvgs(qv);
      fitMath(qv);
    },
    /** a toolbar button that toggles the marking scheme of the question in the same container */
    "toggle-ms-top": t => {
      const inner = t.closest(".box, .practice, .narrow")?.querySelector("[data-act=toggle-ms]");
      if (inner) { inner.click(); t.textContent = inner.textContent; }
    },
    "zoom": t => { setZoom(zoom() + Number(t.dataset.d)); render(); },
  });

let lastPath = null;
function render() {
  const { path, params, f } = parseHash();
  S.filter = f;
  const app = $("#app");
  const keepScroll = path.startsWith("/practice") || path.startsWith("/build") || path.startsWith("/paper"), y = window.scrollY;
  $$("[data-nav]").forEach(a => a.classList.toggle("active", path.startsWith("/" + a.dataset.nav) || (a.dataset.nav === "browse" && path.startsWith("/q/"))));
  document.body.dataset.view = path.split("/")[1] || "browse";      // per-view styling (the builder uses the full width)
  const route = ROUTES.find(([prefix]) => path.startsWith(prefix));
  app.innerHTML = route[1](path, params, f);
  $$("[data-indeterminate]").forEach(el => el.indeterminate = true);
  layoutPages(app);
  hydrateSvgs(app);
  fitMath(app);
  window.scrollTo(0, keepScroll && lastPath === path ? y : 0);   // edits re-render in place; a new page starts at the top
  lastPath = path;
}
core.render = render;

document.addEventListener("click", e => {
  const t = e.target.closest("[data-act],[data-open],[data-fam],[data-swap],[data-tf],[data-rm]");
  if (!t) return;
  if (t.dataset.open) { e.preventDefault(); modal.openQuestion(t.dataset.open); return; }
  if (t.dataset.fam) { modal.openFamily(t.dataset.fam); return; }
  if (t.dataset.swap) { builder.onSwap(t.dataset.swap); return; }
  if (filtersUi.onClick(t)) return;
  const handler = ACTIONS[t.dataset.act];
  if (handler) handler(t, e);
});
document.addEventListener("change", e => {
  const t = e.target;
  filtersUi.onChange(t) || modal.onChange(t) || builder.onChange(t) || paper.onChange(t);
});
document.addEventListener("input", e => {          // the paper's title and subtitle follow the fields as you type
  const t = e.target;
  if (t.dataset.b === "title" || t.dataset.b === "subtitle") builder.onInput(t);
});
document.addEventListener("keydown", e => {
  if (modal.modalOpen()) { if (e.key === "Escape") modal.closeModal(); return; }
  practice.onKey(e);
});
$("#modal").addEventListener("click", e => { if (e.target === $("#modal")) modal.closeModal(); });
builder.initDrag();
onBasketChange(b => { $("#basket-count").textContent = b.items.length; });

document.head.insertAdjacentHTML("beforeend", `<style>${fontCss("fonts/")}${CONTENT_CSS}</style>`);   // the papers' faces and the text blocks
loadData().then(() => {
  saveBasket();
  window.addEventListener("hashchange", () => { modal.closeModal(); render(); });
  render();
  // the paper pages are measured in the PDF's font and the papers' faces; once they have loaded, lay them out again
  Promise.all(['10pt "PaperSans"', '11pt "SQA"', 'bold 11pt "SQA"', 'italic 11pt "SQAMath"'].map(f => document.fonts?.load(f)))
    .then(() => { if ($(".pages")) render(); }).catch(() => {});
}).catch(err => {
  $("#app").innerHTML = `<p>Failed to load data: ${esc(err)}. Serve this folder over HTTP (e.g. <code>python -m http.server</code> in <code>site/</code>).</p>`;
});
