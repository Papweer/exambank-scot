// The review page's Outlines tab: the characters printed as outlines or bitmaps, not text (pdf/outlinereads.ts: AH
// Mathematics' MathType formulas drawn as shapes, its schemes' saved as pictures), read against the reference fonts.
// For each cluster: the print (the server's PNG of it) with each shape's box numbered over it, and a field per shape
// holding what it was read as (empty where unread, the nearest character the hint; a shape that is no character left
// empty; ─ a bar a picture's fraction is drawn with, its formula's rule). Accept keeps the cluster's reading as
// the fields have it (courses/<course>/outlines.json, which the page model takes as glyphs: its formula is read as any,
// after a convert); Reject marks it wrong with the reason typed beside it (review.json, under "outlines": left as
// printed); Clear takes either back. Enter in a field accepts, in the reason rejects. The clusters most read come
// first, those judged after the rest; those nothing of which was read (a figure's parts, mostly) only when asked for.
// Pictures read whole were accepted as read, unreviewed (pipeline/tools/acceptreadings.ts: auto, a dashed card): shown alone
// when asked for, each confirmed by accepting it again.
const SCALE = 6, PAD = 4;                                     // (the server's OUTLINE_SCALE and OUTLINE_PAD)
const $ = id => document.getElementById(id);
const esc = s => String(s ?? "").replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
const CSS = `
  #outlines { padding: 16px; display: grid; gap: 12px; align-content: start; }
  #outlines .o-bar { display: flex; flex-wrap: wrap; gap: 8px 16px; align-items: center; color: var(--muted); font-size: 13px; }
  #outlines .o-card { background: var(--card); border: 1px solid var(--line); border-radius: 8px; padding: 10px; display: grid; gap: 8px; }
  #outlines .o-card.done { border-color: var(--ok); }
  #outlines .o-card.rejected { border-color: var(--bad); }
  #outlines .o-card.auto { border-color: var(--ok); border-style: dashed; }
  #outlines .o-reject { display: flex; gap: 8px; align-items: start; }
  #outlines .o-reason { flex: 1; min-width: 0; max-width: 60em; font: inherit; font-size: 15px; line-height: 1.4; padding: 6px 8px; border: 1px solid var(--line); border-radius: 6px; resize: vertical; }
  #outlines button.bad { border-color: var(--bad); color: var(--bad); }
  #outlines .o-head { display: flex; gap: 12px; align-items: baseline; font-size: 13px; color: var(--muted); }
  #outlines .o-head b { color: var(--ink); }
  #outlines .o-pic { position: relative; justify-self: start; max-width: 100%; overflow-x: auto; }
  #outlines .o-pic img { display: block; }
  #outlines .o-box { position: absolute; border: 1px solid rgba(11, 99, 206, 0.7); }
  #outlines .o-box.unread { border-color: var(--bad); }
  #outlines .o-box span { position: absolute; top: -15px; left: 0; font: 11px ui-monospace, monospace; color: var(--focus); }
  #outlines .o-box.unread span { color: var(--bad); }
  #outlines .o-fields { display: flex; flex-wrap: wrap; gap: 6px; align-items: end; }
  #outlines .o-fields label { display: grid; gap: 2px; font: 11px ui-monospace, monospace; color: var(--muted); text-align: center; }
  #outlines .o-fields input { width: 2.4em; font: 18px serif; text-align: center; padding: 2px; border: 1px solid var(--line); border-radius: 4px; }
  #outlines .o-fields input.unread { border-color: var(--bad); }
  #outlines button { font: inherit; font-size: 13px; padding: 3px 10px; border-radius: 6px; border: 1px solid var(--line); background: #fff; cursor: pointer; }
  #outlines button.ok { border-color: var(--ok); color: var(--ok); }
`;
let styled = false;

export async function showOutlines(root, course) {
  if (!styled) { const st = document.createElement("style"); st.textContent = CSS; document.head.appendChild(st); styled = true; }
  if (root.dataset.course === course) return;
  root.dataset.course = course;
  root.innerHTML = `<p class="o-bar">Reading the outlines of ${esc(course)}… (the first time a while)</p>`;
  const res = await fetch(`/api/outlines/${course}`);
  if (!res.ok) { root.innerHTML = `<p class="o-bar">No outlines: ${esc(await res.text())}</p>`; return; }
  const list = await res.json(), all = list.flatMap(s => s.clusters.map(cl => ({ ...cl, source: s.source })));
  const read = cl => cl.chars.filter(r => r.c).length / Math.max(1, cl.chars.length);
  const judged = cl => !!(cl.accepted || cl.rejected), unread = cl => !judged(cl) && !read(cl), auto = cl => !!cl.accepted?.auto;
  all.sort((a, b) => judged(a) - judged(b) || read(b) - read(a) || (a.source < b.source ? -1 : a.source > b.source ? 1 : a.page - b.page));
  const done = all.filter(cl => cl.accepted).length, wrong = all.filter(cl => cl.rejected).length, none = all.filter(unread).length, unseen = all.filter(auto).length;
  root.innerHTML = `<div class="o-bar"><b>${all.length}</b> clusters drawn as outlines or pictures in ${list.length} documents · ${done} accepted (${unseen} unreviewed), ${wrong} rejected ·
    a field per shape: what it is, empty for a shape that is no character, ─ a picture's fraction bar · Enter accepts
    <label><input type="checkbox" id="o-none"> the ${none} nothing of which was read</label>
    <label><input type="checkbox" id="o-auto"> only the ${unseen} accepted unreviewed</label></div>`;
  const cards = all.map(cl => { const el = card(course, cl); root.appendChild(el); return [cl, el]; });
  const show = () => { const n = $("o-none").checked, a = $("o-auto").checked; for (const [cl, el] of cards) el.hidden = a ? !auto(cl) : unread(cl) && !n; };
  $("o-none").onchange = $("o-auto").onchange = show;
  show();
}

function card(course, cl) {
  const el = document.createElement("div");
  const left = cl.box[0] - PAD, top = cl.box[1] - PAD;
  const given = (r) => {                                       // (what the field holds: the accepted character on this shape, else the reading)
    if (!cl.accepted) return r.c ?? "";
    const a = cl.accepted.chars.find(x => x.box.every((v, i) => Math.abs(v - r.box[i]) < 0.05));
    return a ? a.c : "";
  };
  const draw = () => {
    el.className = `o-card${cl.accepted ? (cl.accepted.auto ? " auto" : " done") : cl.rejected ? " rejected" : ""}`;
    el.innerHTML = `<div class="o-head"><b>${esc(cl.source)}</b> page ${cl.page + 1} · ${cl.picture !== undefined ? "a picture · " : ""}${cl.chars.length} shapes, ${cl.chars.filter(r => r.c).length} read · em ${cl.em}
        ${cl.accepted ? `<span style="color:var(--ok)">accepted ${cl.accepted.auto ? "as read, unreviewed, " : ""}${esc(cl.accepted.when ?? "")}</span>` : ""}
        ${cl.rejected ? `<span style="color:var(--bad)">rejected ${esc(cl.rejected.when ?? "")}${cl.rejected.note ? `: ${esc(cl.rejected.note)}` : ""}</span>` : ""}</div>
      <div class="o-pic"><img src="/api/outline-image/${course}/${cl.source}/${cl.page}?box=${cl.box.join(",")}" alt="">
        ${cl.chars.map((r, i) => `<div class="o-box${r.c ? "" : " unread"}" style="left:${(r.box[0] - left) * SCALE}px;top:${(r.box[1] - top) * SCALE}px;width:${(r.box[2] - r.box[0]) * SCALE}px;height:${(r.box[3] - r.box[1]) * SCALE}px"><span>${i + 1}</span></div>`).join("")}</div>
      <div class="o-fields">${cl.chars.map((r, i) => `<label>${i + 1}<input data-i="${i}" value="${esc(given(r))}" placeholder="${esc(r.rival ?? "")}" class="${r.c ? "" : "unread"}"
          title="${r.c ? `read ${esc(r.c)} (${r.score})` : `unread${r.rival ? `: nearest ${esc(r.rival)} (${r.score})` : ""}`}"></label>`).join("")}
        <button class="ok" data-act="accept">Accept</button>
        ${cl.accepted || cl.rejected ? `<button data-act="clear">Clear</button>` : ""}</div>
      <div class="o-reject"><textarea class="o-reason" rows="2" placeholder="why it is wrong (Enter rejects, Shift+Enter a new line)">${esc(cl.rejected?.note ?? "")}</textarea>
        <button class="bad" data-act="reject">Reject</button></div>`;
    const save = async (chars, reject) => {
      const body = { source: cl.source, key: cl.key, chars, ...(reject !== undefined ? { reject } : {}) };
      const r = await fetch(`/api/outlines/${course}`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
      if (!r.ok) { alert(`Not saved: ${await r.text()}`); return; }
      cl.accepted = chars && reject === undefined ? { chars: cl.chars.flatMap((s, i) => (chars[i] ? [{ c: chars[i], box: s.box }] : [])), when: "now" } : null;
      cl.rejected = reject !== undefined ? { note: reject, when: "now" } : null;
      draw();
    };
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
