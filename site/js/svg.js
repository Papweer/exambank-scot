// Question crops are SVGs with real text. They are inlined into the page (not loaded as <img>) so the extracted web
// fonts apply and the text stays selectable - and, later, editable. Files are stored gzipped (.svgz).
const cache = new Map();
let seq = 0;

/** the SVG source of a crop (inflated, cached) */
export async function svgText(src) {
  if (!cache.has(src)) cache.set(src, fetch(src).then(r => {
    if (!r.ok) throw new Error(src);
    return src.endsWith(".svgz") ? new Response(r.body.pipeThrough(new DecompressionStream("gzip"))).text() : r.text();
  }));
  return cache.get(src);
}

/** insert the crop into a placeholder <div class="svg" data-src=...>; ids are namespaced so several crops coexist */
async function inlineSvg(el) {
  const src = el.dataset.src;
  if (!src || el.dataset.done) return;
  el.dataset.done = "1";
  try {
    const k = "s" + (seq++);
    el.innerHTML = (await svgText(src))
      .replace(/id="([^"]+)"/g, (m, id) => `id="${k}_${id}"`)
      .replace(/url\(#/g, `url(#${k}_`)
      .replace(/xlink:href="#/g, `xlink:href="#${k}_`)
      .replace(/<svg ([^>]*?)width="[^"]*" height="[^"]*"/, "<svg $1");   // scale with the container
  } catch {
    el.innerHTML = `<span class="muted">image missing</span>`;
  }
}

const observer = new IntersectionObserver(entries => {
  for (const e of entries) if (e.isIntersecting) { inlineSvg(e.target); observer.unobserve(e.target); }
}, { rootMargin: "600px" });

/** lazily inline every crop placeholder under root */
export function hydrateSvgs(root = document) {
  root.querySelectorAll(".svg[data-src]:not([data-done])").forEach(el => observer.observe(el));
}

/** placeholder markup for a crop record {file, w, h} at `k` css px per pt */
export const svgBox = (path, im, k) =>
  `<div class="seg" style="width:${(im.w * k).toFixed(1)}px"><div class="svg" data-src="${path}/${im.file}" style="aspect-ratio:${im.w}/${im.h}"></div></div>`;
