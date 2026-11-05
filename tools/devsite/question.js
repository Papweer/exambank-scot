// The question on show: its bar (what it is, why it needs a look, the verdict buttons) and its two panes. The original
// is the server's render of the side's regions, or with Diff the two over each other; the converted side is drawn by
// the site's rendering core, with every reason the checks left marked where it was found.
import { loadMetrics } from "/site/js/core/fontmetrics.js";
import { addMaths, useGlyphs } from "/site/js/core/maths.js";
import { renderPiece } from "/site/js/core/piece.js";
import { renderScheme } from "/site/js/core/scheme.js";
import { labelsHtml } from "./labels.js";
import { CHANGED, SIDES, STATES, course, labelOf, noteOf, sidesOf, stateOf, verdictOf } from "./queue.js";
import { $, esc, pref } from "./util.js";

const SCALE = 2;                                         // px per pt of the server's originals
const ZOOMS = ["fit", 1, 1.25, 1.5, 2];
const KEEP = 16;                                         // what was fetched kept, so going on and back is instant
const MARK_MIN = 6;                                      // px across at least, where two things only just overlap

const view = { token: 0, img: null, ow: 0, stack: null, box: null, w: 0, h: 0, mark: -1,
               zoom: ZOOMS.includes(+pref("review-zoom")) ? +pref("review-zoom") : "fit", marks: pref("review-marks") !== "hidden", diff: pref("review-diff") === "on" };

/** the metrics the core measures with, and the faces it draws in */
export const ready = (async () => {
  await loadMetrics("/site/fonts/metrics.json");
  await Promise.all(["normal", "bold"].flatMap(weight => ["normal", "italic"].map(style => document.fonts.load(`${style} ${weight} 11px "sqa-font"`))));
})();

// what was fetched, by address, the oldest let go
const kept = new Map();
function keep(url, load) {
  if (!kept.has(url)) {
    const got = load();
    kept.set(url, got);
    got.catch(() => kept.delete(url));
    if (kept.size > KEEP) {
      const [oldest, gone] = kept.entries().next().value;
      kept.delete(oldest);
      gone.then(o => o?.img && URL.revokeObjectURL(o.img.src), () => {});
    }
  }
  return kept.get(url);
}

const questionOf = id => keep(`/export/${course.id}/q/${id}.json`, async () => {
  const res = await fetch(`/export/${course.id}/q/${id}.json`);
  return res.ok ? res.json() : null;
});

/** a side's original, or the two over each other (none since its convert: the original alone, said so) */
function originalOf(id, side, diff) {
  const url = `/api/original/${course.id}/${id}/${side}`;
  return keep(url + (diff ? "?diff" : ""), async () => {
    let res = await fetch(url + (diff ? "?diff" : ""));
    const over = diff && res.ok;
    if (diff && !res.ok) res = await fetch(url);
    if (!res.ok) return { over: false };
    const img = new Image();
    img.src = URL.createObjectURL(await res.blob());
    await img.decode();
    return { img, ow: img.naturalWidth / (Number(res.headers.get("x-scale")) || SCALE), over };
  });
}

/** the glyphs the labels' relationships draw from: the site's sheet, once */
const glyphSheet = () => keep(`/site/data/${course.id}/glyphs.svg`, async () => {
  const res = await fetch(`/site/data/${course.id}/glyphs.svg`);
  if (res.ok) useGlyphs(course.id, await res.text());
});

/** fetched ahead, for the next entry to open at once */
export function preload(it, side) {
  const s = sidesOf(it).includes(side) ? side : "paper";
  originalOf(it.id, s === "labels" ? "paper" : s, view.diff && s !== "labels").catch(() => {});
  if (s !== "labels") questionOf(it.id).catch(() => {});
}

function reasonsHtml(it, side) {
  const t = it.todo[side];
  if (!t) return "";
  const li = (cls, text) => `<li class="${cls}">${esc(text)}</li>`;
  if (!t.why.length && !t.malformed?.length)
    return li("fine", side in (it.reset ?? {}) ? "Cleared: re-set, and the checks and the comparison found nothing" : "Cleared: matches the original");
  const broken = t.malformed ?? [];
  return [...broken.map(m => li("bad", `Malformed: ${m}`)), ...t.why.filter(w => !broken.includes(w)).map(w => li(w === CHANGED ? "warn" : "", w))].join("");
}

/** what depends on the verdict: the buttons, the side tabs' dots and the reasons */
export function paintVerdict(it, side) {
  const status = verdictOf(it, side)?.status;
  $("ok").setAttribute("aria-pressed", status === "ok");
  $("wrong").setAttribute("aria-pressed", status === "wrong");
  const has = sidesOf(it);
  $("sides").innerHTML = Object.entries(SIDES).map(([s, name]) => {
    const on = has.includes(s), state = on && stateOf(it, s);
    return `<button data-side="${s}" aria-pressed="${s === side}"${on ? ` title="${esc(STATES[state])}"` : " disabled"}>${name}${on ? `<i class="dot ${state}"></i>` : ""}</button>`;
  }).join("");
  $("reasons").innerHTML = reasonsHtml(it, side);
}

function paintBar(it, side) {
  $("q-label").textContent = labelOf(it);
  $("q-meta").textContent = [it.id, it.type === "mcq" ? "multiple choice" : "written", it.marks && `${it.marks} mark${it.marks === 1 ? "" : "s"}`, it.reset?.[side] && "changed by re-setting"].filter(Boolean).join(" · ");
  const note = $("note"), was = it.todo[side]?.verdict === "changed" && verdictOf(it, side)?.note;
  note.dataset.hint ??= note.placeholder;
  note.value = noteOf(it, side);
  note.placeholder = was ? `Earlier note, on what showed before: ${was}` : note.dataset.hint;
  paintVerdict(it, side);
  paintView(side);
}

function paintView(side) {
  const labels = side === "labels";
  $("zoom").textContent = view.zoom === "fit" ? "Fit" : `${view.zoom * 100}%`;
  $("marks").setAttribute("aria-pressed", view.marks);
  $("diff").setAttribute("aria-pressed", view.diff);
  $("marks").disabled = $("diff").disabled = labels;
  document.body.classList.toggle("no-marks", !view.marks);
}

/** a box over something found, in its piece's frame (hover: what was found) */
function mark(el, b, title) {
  const m = document.createElement("div");
  m.className = "miss";
  const px = Math.max(1, (MARK_MIN - b[2] + b[0]) / 2), py = Math.max(1, (MARK_MIN - b[3] + b[1]) / 2);
  Object.assign(m.style, { left: `${b[0] - px}px`, top: `${b[1] - py}px`, width: `${b[2] - b[0] + 2 * px}px`, height: `${b[3] - b[1] + 2 * py}px` });
  m.title = title;
  (el.frame || el).appendChild(m);                      // (a piece's objects: in its frame, x = 0 its number edge)
}

const base = () => `/export/${course.id}/`;

/** the scheme: one table, drawn as the papers print it */
function schemeOf(q) {
  const table = renderScheme(q, { fill: true, base: base() });
  if (!table) return null;
  const els = Object.fromEntries([...table.querySelectorAll("[data-piece]")].map(el => [el.dataset.piece, el]));
  return { els, content: table, size: () => ({ w: table.offsetWidth, h: table.offsetHeight }) };
}

/** the paper: its pieces stacked in the question's order, their number edges in line */
function paperOf(q) {
  const pieces = q.pieces ?? {}, order = ["stem", ...(q.parts ?? []).map(p => p.label)];   // (the export sorts keys)
  const rank = k => { const i = order.indexOf(k); return i < 0 ? order.length : i; };
  const left = Math.min(0, ...Object.values(pieces).map(p => p.x0 || 0)), content = document.createDocumentFragment(), els = {};
  let w = 0, h = 0;
  for (const [name, piece] of Object.entries(pieces).sort((a, b) => rank(a[0]) - rank(b[0]) || (a[0] < b[0] ? -1 : 1))) {
    if (piece.same) continue;                            // (a merged part: drawn by the piece holding it)
    const el = renderPiece(piece, q.style, { fill: true, base: base() }), x0 = Math.min(0, piece.x0 || 0);
    Object.assign(el.style, { width: `${Math.ceil(piece.w - x0)}px`, height: `${Math.ceil(piece.h)}px`, marginLeft: `${x0 - left}px` });
    els[name] = el;
    content.appendChild(el);
    w = Math.max(w, piece.w - left); h += piece.h + 6;
  }
  return Object.keys(els).length ? { els, content, size: () => ({ w, h }) } : null;
}

function drawConverted(it, side, q) {
  const conv = $("conv");
  conv.replaceChildren();
  if (side === "labels") { conv.innerHTML = labelsHtml(it); return 0; }
  addMaths(q?.maths);
  const drawn = q && (side === "ms" ? schemeOf(q) : paperOf(q));
  if (!drawn) { conv.innerHTML = `<p class="note">${q ? "Nothing on this side." : "Not in the development export."}</p>`; return 0; }
  const marks = (it.todo[side]?.marks ?? []).filter(m => drawn.els[m.piece]);
  for (const m of marks) mark(drawn.els[m.piece], m.box, m.title);
  const stack = document.createElement("div"), box = document.createElement("div");
  stack.className = "stack";
  stack.appendChild(drawn.content);
  box.appendChild(stack);
  conv.appendChild(box);
  Object.assign(view, { stack, box }, drawn.size());
  return marks.length;
}

/** the pane heads: what each pane shows */
function paintHeads(side, original, marks) {
  const wanted = view.diff && side !== "labels";
  $("head-orig").innerHTML = original.over ? `Over each other: dark in both · <b class="only-orig">printed only</b> · <b class="only-conv">converted only</b>`
    : `As printed${wanted ? " (no comparison of this export to lay over it)" : ""}`;
  $("head-conv").innerHTML = side === "labels" ? "Labels" : `As converted${marks ? ` · ${marks} mark${marks === 1 ? "" : "s"} <kbd>x</kbd>` : ""}`;
}

/** open a side of a question; a newer one opened meanwhile wins; stay: it was on show, the panes left where they are scrolled */
export async function showQuestion(it, side, stay = false) {
  const token = ++view.token, labels = side === "labels", panes = $("panes");
  paintBar(it, side);
  panes.classList.add("busy");
  let original, q;
  try {
    [original, q] = await Promise.all([originalOf(it.id, labels ? "paper" : side, view.diff && !labels), labels ? glyphSheet() : questionOf(it.id)]);
  } catch {
    original = {}; q = null;
  }
  if (token !== view.token) return;
  Object.assign(view, { img: null, stack: null, box: null, mark: -1 });
  const orig = $("orig"), across = [orig.scrollLeft, $("conv").scrollLeft], down = stay ? panes.scrollTop : 0;
  if (original.img) { orig.replaceChildren(original.img); view.img = original.img; view.ow = original.ow; }
  else orig.innerHTML = `<p class="note">${side === "ms" ? "No marking pieces (multiple choice: the answer only)." : "Not found."}</p>`;
  let marks = 0;
  try {
    marks = drawConverted(it, side, q);
  } catch (e) {
    $("conv").innerHTML = `<p class="note">Could not draw this side: ${esc(e.message)}</p>`;
  }
  paintHeads(side, original, marks);
  panes.classList.remove("busy");
  scale();
  panes.scrollTop = down;
  if (stay) [orig.scrollLeft, $("conv").scrollLeft] = across;
}

// both sides at one scale: "fit" makes each fit its pane's width (the smaller of the two scales), so nothing scrolls across
function scale() {
  if (!$("panes").clientWidth) return;                   // (hidden: no room to fit)
  const room = el => el.clientWidth - 20;                // (the pane's padding)
  const fit = Math.min(view.img ? room($("orig")) / view.ow : Infinity, view.stack ? room($("conv")) / view.w : Infinity);
  const z = view.zoom === "fit" ? (isFinite(fit) ? fit : 1) : view.zoom;
  if (view.img) view.img.style.width = `${view.ow * z}px`;
  if (view.stack) {
    view.stack.style.transform = `scale(${z})`;
    Object.assign(view.box.style, { width: `${view.w * z}px`, height: `${view.h * z}px` });
    const top = view.stack.getBoundingClientRect().top;   // (a tall first line rises over the page's top, which a pane scrolling across clips: both go down by it)
    const rise = Math.max(0, ...[...view.stack.querySelectorAll("svg")].map(s => top - s.getBoundingClientRect().top));
    view.box.style.marginTop = `${rise}px`;
    if (view.img) view.img.style.marginTop = `${rise}px`;
  }
}
new ResizeObserver(scale).observe($("panes"));

export function stepZoom(d) {
  const k = Math.max(0, Math.min(ZOOMS.length - 1, ZOOMS.indexOf(view.zoom) + d));
  setZoom(ZOOMS[k]);
}

export function setZoom(z) {
  view.zoom = z;
  pref("review-zoom", String(z));
  $("zoom").textContent = z === "fit" ? "Fit" : `${z * 100}%`;
  scale();
}

export function toggleMarks() {
  view.marks = !view.marks;
  pref("review-marks", view.marks ? "" : "hidden");
  $("marks").setAttribute("aria-pressed", view.marks);
  document.body.classList.toggle("no-marks", !view.marks);
}

export function toggleDiff() {
  view.diff = !view.diff;
  pref("review-diff", view.diff ? "on" : "");
}

/** the next mark on the side brought into view, in turn */
export function nextMark() {
  if (!view.marks) toggleMarks();
  const marks = [...$("conv").querySelectorAll(".miss")];
  if (!marks.length) return;
  view.mark = (view.mark + 1) % marks.length;
  const m = marks[view.mark];
  m.scrollIntoView({ block: "center", inline: "nearest" });
  m.classList.remove("flash");
  void m.offsetWidth;                                    // (the animation again, on a mark shown before)
  m.classList.add("flash");
}
