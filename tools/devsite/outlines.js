// The review page's Outlines tab: the characters printed as outlines or bitmaps, not text (pdf/outlinereads.ts: AH
// Mathematics' MathType formulas drawn as shapes, its schemes' saved as pictures), read against the reference fonts.
// For each cluster: the print (the server's PNG of it) with each shape's box numbered over it, and a field per shape
// holding what it was read as (empty where unread, the nearest character the hint; a shape that is no character left
// empty; ─ a bar a picture's fraction is drawn with, its formula's rule). Accept keeps the cluster's reading as
// the fields have it (courses/<course>/outlines.json, which the page model takes as glyphs: its formula is read as any,
// after a convert); Reject marks it wrong with the reason typed beside it (review.json, under "outlines": left as
// printed); Clear takes either back. Enter in a field accepts, in the reason rejects. The server reads them on a thread
// of its own and is asked until it is done: the rest of the page goes on working meanwhile.
// Pictures read whole were accepted as read, unreviewed (pipeline/tools/acceptreadings.ts: auto, a dashed card), each
// confirmed by accepting it again.
import { $, esc, post, report, sleep } from "./util.js";

const SCALE = 6, PAD = 4;                                     // (the server's OUTLINE_SCALE and OUTLINE_PAD)
const VIEWS = { todo: "To judge", auto: "Accepted, unreviewed", done: "Accepted", wrong: "Rejected", none: "Nothing read", "": "All" };
const readShare = cl => cl.chars.filter(r => r.c).length / Math.max(1, cl.chars.length);
const viewOf = cl => (cl.rejected ? "wrong" : cl.accepted ? (cl.accepted.auto ? "auto" : "done") : readShare(cl) ? "todo" : "none");

/** the course's outlines, the server asked until it has read them */
async function read(course, progress) {
  for (let wait = 100; ; wait = Math.min(1000, wait * 1.5)) {
    const res = await fetch(`/api/outlines/${course}`);
    if (res.status === 200) return res.json();
    if (res.status !== 202) throw new Error(await res.text());
    progress(await res.json());
    await sleep(wait);
  }
}

export async function showOutlines(root, course) {
  if (root.dataset.course === course) return;
  root.dataset.course = course;
  const say = text => { root.innerHTML = `<p class="o-status">${text}</p>`; };
  say(`Reading the outlines of ${esc(course)}…`);
  let list;
  try {
    list = await read(course, ({ done, total }) => say(`Reading the outlines of ${esc(course)}: ${done} of ${total} documents. A first read traces every PDF and takes a few minutes; the Questions tab works meanwhile.`));
  } catch (e) {
    delete root.dataset.course;                                // (left and come back to: read again)
    say(`No outlines: ${esc(e.message)}`);
    return;
  }
  const all = list.flatMap(s => s.clusters.map(cl => ({ ...cl, source: s.source })));
  if (!all.length) { say("No characters printed as outlines or pictures in this course."); return; }
  const rank = cl => Object.keys(VIEWS).indexOf(viewOf(cl));
  all.sort((a, b) => rank(a) - rank(b) || readShare(b) - readShare(a) || (a.source < b.source ? -1 : a.source > b.source ? 1 : a.page - b.page));
  root.innerHTML = `<div class="o-bar"><label>Show <select id="o-view"></select></label>
    <span>A field per shape: what it is, empty for a shape that is no character, ─ a picture's fraction bar. Enter accepts.</span></div><div class="o-cards" id="o-cards"></div>`;
  const view = $("o-view");
  const paint = () => {                                        // (the counts as they stand; a card judged stays until the view changes)
    const n = k => (k ? all.filter(cl => viewOf(cl) === k).length : all.length), at = view.value || (n("todo") ? "todo" : "");
    view.innerHTML = Object.entries(VIEWS).map(([k, name]) => `<option value="${k}"${k === at ? " selected" : ""}>${name} (${n(k)})</option>`).join("");
  };
  const cards = all.map(cl => [cl, card(course, cl, paint)]);
  $("o-cards").append(...cards.map(([, el]) => el));
  view.onchange = () => { view.blur(); filter(); };
  const filter = () => { for (const [cl, el] of cards) el.hidden = !!view.value && viewOf(cl) !== view.value; };
  paint();
  filter();
}

function card(course, cl, changed) {
  const el = document.createElement("div");
  const left = cl.box[0] - PAD, top = cl.box[1] - PAD;
  const given = r => {                                         // (what the field holds: the accepted character on this shape, else the reading)
    if (!cl.accepted) return r.c ?? "";
    const a = cl.accepted.chars.find(x => x.box.every((v, i) => Math.abs(v - r.box[i]) < 0.05));
    return a ? a.c : "";
  };
  const save = async (chars, reject) => {
    const res = await post(`/api/outlines/${course}`, { source: cl.source, key: cl.key, chars, ...(reject !== undefined ? { reject } : {}) }).catch(() => null);
    if (!res?.ok) { report(`Not saved: ${res ? await res.text() : "the review server is not answering"}`); return; }
    report("");
    cl.accepted = chars && reject === undefined ? { chars: cl.chars.flatMap((s, i) => (chars[i] ? [{ c: chars[i], box: s.box }] : [])), when: "now" } : null;
    cl.rejected = reject !== undefined ? { note: reject, when: "now" } : null;
    draw();
    changed();
  };
  const draw = () => {
    el.className = `o-card ${{ done: "done", auto: "auto", wrong: "rejected" }[viewOf(cl)] ?? ""}`;
    el.innerHTML = `<div class="o-head"><b>${esc(cl.source)}</b> page ${cl.page + 1} · ${cl.picture !== undefined ? "a picture · " : ""}${cl.chars.length} shapes, ${cl.chars.filter(r => r.c).length} read · em ${cl.em}
        ${cl.accepted ? `<span class="o-ok">accepted ${cl.accepted.auto ? "as read, unreviewed, " : ""}${esc(cl.accepted.when)}</span>` : ""}
        ${cl.rejected ? `<span class="o-bad">rejected ${esc(cl.rejected.when)}${cl.rejected.note ? `: ${esc(cl.rejected.note)}` : ""}</span>` : ""}</div>
      <div class="o-pic"><img loading="lazy" src="/api/outline-image/${course}/${cl.source}/${cl.page}?box=${cl.box.join(",")}" alt="">
        ${cl.chars.map((r, i) => `<div class="o-box${r.c ? "" : " unread"}" style="left:${(r.box[0] - left) * SCALE}px;top:${(r.box[1] - top) * SCALE}px;width:${(r.box[2] - r.box[0]) * SCALE}px;height:${(r.box[3] - r.box[1]) * SCALE}px"><span>${i + 1}</span></div>`).join("")}</div>
      <div class="o-fields">${cl.chars.map((r, i) => `<label>${i + 1}<input data-i="${i}" value="${esc(given(r))}" placeholder="${esc(r.rival)}" class="${r.c ? "" : "unread"}"
          title="${r.c ? `read ${esc(r.c)} (${r.score})` : `unread${r.rival ? `: nearest ${esc(r.rival)} (${r.score})` : ""}`}"></label>`).join("")}
        <button class="btn ok" data-act="accept">Accept</button>
        ${cl.accepted || cl.rejected ? `<button class="btn" data-act="clear">Clear</button>` : ""}</div>
      <div class="o-reject"><textarea class="o-reason" rows="1" placeholder="Why it is wrong (Enter rejects, Shift+Enter a new line)">${esc(cl.rejected?.note)}</textarea>
        <button class="btn bad" data-act="reject">Reject</button></div>`;
    const fields = () => [...el.querySelectorAll("input[data-i]")].map(x => x.value.trim()), reason = el.querySelector(".o-reason");
    el.querySelector('[data-act="accept"]').onclick = () => save(fields());
    el.querySelector('[data-act="reject"]').onclick = () => save(null, reason.value.trim());
    el.querySelector('[data-act="clear"]')?.addEventListener("click", () => save(null));
    for (const x of el.querySelectorAll("input[data-i]")) x.onkeydown = e => { if (e.key === "Enter") save(fields()); };
    reason.onkeydown = e => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); save(null, reason.value.trim()); } };
  };
  draw();
  return el;
}
