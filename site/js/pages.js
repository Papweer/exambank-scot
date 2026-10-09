// Pagination of paper blocks (blocks.js) into A4 pages at print scale. The blocks are rendered into a hidden
// stage at content width, measured, and moved one by one into .sheet pages; ruled answer space may be split over a
// page, nothing else is. The pages are what the PDF export and the browser's print reproduce.
import { PAGE, CONTENT_H, LINE_PT, PX_PER_PT } from "./blocks.js";
import { hydrateSvgs } from "./svg.js";
import { storage } from "./util.js";

export const previewZoom = () => Number(storage.get("hp_pzoom", 1)) || 1;
export const setPreviewZoom = z => storage.set("hp_pzoom", Math.min(2, Math.max(0.4, Math.round(z * 20) / 20)));

/** the preview container: a stage holding the blocks until layoutPages() paginates them */
export const pagesHtml = (blocksHtml, { chrome = false } = {}) =>
  `<div class="preview"><div class="stage">${blocksHtml}</div><div class="pages ${chrome ? "editor" : ""}" style="zoom:${previewZoom()}"></div></div>`;

const KEEP_WITH_NEXT = new Set(["section", "qhead", "stem", "given"]);   // never left alone at the foot of a page
const MIN_SPLIT = 2;                                                     // ruled lines: fewest lines on either side of a split

/** paginate every preview under root (call after the HTML is in the document) and fit the pages to its width */
export function layoutPages(root = document) {
  for (const preview of root.querySelectorAll(".preview")) {
    const stage = preview.querySelector(".stage");
    if (stage && stage.children.length) paginate(preview, stage, preview.querySelector(".pages"));
    fitZoom(preview);
  }
}
/** the chosen zoom, reduced when the pages would not fit beside the marking scheme (or on a narrow screen) */
export function fitZoom(preview) {
  const pages = preview.querySelector(".pages");
  if (!pages) return;
  const fit = (preview.clientWidth - 8) / (PAGE.w * PX_PER_PT);
  pages.style.zoom = Math.min(previewZoom(), Math.max(0.3, fit));
  alignMs(preview);
}
/** put each marking-scheme section level with its question on the pages (the column scrolls with the paper) */
function alignMs(preview) {
  const col = preview.parentElement?.querySelector(".mscol");
  if (!col) return;
  const top0 = preview.getBoundingClientRect().top;
  const headY = sec => { const head = preview.querySelector(`.blk.qhead[data-item="${sec.dataset.item}"]`); return head ? head.getBoundingClientRect().top - top0 : Infinity; };
  let bottom = 0;
  for (const sec of [...col.querySelectorAll("section")].sort((a, b) => headY(a) - headY(b))) {   // in paper order
    const y = headY(sec) === Infinity ? bottom : headY(sec);
    sec.style.top = `${Math.max(y, bottom)}px`;
    bottom = Math.max(y, bottom) + sec.offsetHeight + 10;
  }
  col.style.height = `${Math.max(preview.offsetHeight, bottom)}px`;
}

function paginate(preview, stage, pages) {
  const H = CONTENT_H * PX_PER_PT, LINE = LINE_PT * PX_PER_PT;
  const blocks = [...stage.children];
  let page, used = 0, n = 0, booklet = pages;
  const newPage = () => {
    n++; used = 0;
    page = document.createElement("div"); page.className = "pg";
    page.innerHTML = `<div class="content"></div><div class="pageno">page ${String(n).padStart(2, "0")}</div>`;
    booklet.appendChild(page);
    return page.firstChild;
  };
  const newBooklet = b => {       // a separate booklet: its own banner, page numbering and [Turn over
    booklet = document.createElement("div"); booklet.className = "booklet"; booklet.dataset.n = b.dataset.n;
    booklet.innerHTML = `<div class="bkhead">${b.dataset.title}</div>`;
    pages.appendChild(booklet); n = 0;
  };
  let content = null;
  const place = el => { content.appendChild(el); used += el.offsetHeight; };
  for (let i = 0; i < blocks.length; i++) {
    const b = blocks[i], type = b.dataset.type;
    if (type === "booklet") { newBooklet(b); content = newPage(); b.remove(); continue; }
    if (!content) content = newPage();
    if (type === "break") { place(b); if (used > 0) content = newPage(); continue; }   // the marker stays at the foot of the page
    let h = b.offsetHeight;
    if (type === "lines" && used + h > H) {              // split the ruled lines over the page
      const lines = Number(b.dataset.lines), fit = Math.floor((H - used) / LINE);
      if (fit >= MIN_SPLIT && lines - fit >= 1) {
        const first = b.cloneNode(true);
        first.dataset.lines = fit; first.querySelector(".rule").style.height = `${(fit * LINE_PT).toFixed(1)}pt`;
        first.querySelector(".handle")?.remove();
        place(first);
        b.dataset.lines = lines - fit; b.querySelector(".rule").style.height = `${((lines - fit) * LINE_PT).toFixed(1)}pt`;
      }
      if (used > 0) content = newPage();
      place(b); continue;
    }
    const next = blocks[i + 1];
    // a header / heading / stem / given result never ends a page: it moves with the block after it (unless that
    // block is itself taller than a page)
    const together = KEEP_WITH_NEXT.has(type) && next && next.dataset.type !== "break" ? (next.offsetHeight < H * 0.8 ? next.offsetHeight : 3 * LINE) : 0;
    if (used > 0 && used + h + together > H) content = newPage();
    place(b);
  }
  stage.remove();
  furnish(pages);
  hydrateSvgs(pages);
}

/** page references ("page 03"), "[Turn over" on every page but the last, and the MARKS header of written pages */
function furnish(pages) {
  const groups = pages.querySelectorAll(".booklet").length ? [...pages.querySelectorAll(".booklet")] : [pages];
  const where = anchor => {     // {booklet, page} of an anchored block, or null
    for (const g of groups) { const pgs = [...g.querySelectorAll(".pg")]; const i = pgs.findIndex(p => p.querySelector(`.blk[data-anchor="${anchor}"]`)); if (i >= 0) return { g, page: i + 1 }; }
    return null;
  };
  for (const r of pages.querySelectorAll("[data-ref]")) {
    const w = where(r.dataset.ref), own = r.closest(".booklet") || pages;
    r.textContent = !w ? "the relevant page" : `page ${String(w.page).padStart(2, "0")}${w.g !== own && w.g.dataset.n ? ` of Paper ${w.g.dataset.n}` : ""}`;
  }
  for (const g of groups) {
    const pgs = [...g.querySelectorAll(".pg")];
    pgs.forEach((p, i) => {
      if (i < pgs.length - 1) p.insertAdjacentHTML("beforeend", `<div class="turn">[Turn over</div>`);
      if (p.querySelector(".blk[data-kind=written]")) p.insertAdjacentHTML("beforeend", `<div class="pghead">MARKS</div>`);
    });
  }
}
