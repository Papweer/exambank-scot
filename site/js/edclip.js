// ---------- copy and paste (docs/site/editor.md, "Copy and paste") ----------
// Copy keeps (ED.clip) {id, objs, fk, paras, text}: the things picked (none: words copied as they were typed in), their
// words rich (each paragraph's atoms: styles, formulas) and plain (a formula as $…$), and writes those to the system's
// clipboard with its id (edClipOut). A paste whose clipboard holds that id is Copy's; any other comes from elsewhere,
// a picture a new picture and words a new text. What is pasted goes where a thing added would (edPasteAt), fitted to
// the room there
const edClipWords = (paras, objs = null, fk = null) => ({ id: Math.random().toString(36).slice(2), objs, fk, paras, text: txPlain(paras) });
function edClipOut(dt = null) {                             // (dt: a copy event's; none, the menu's Copy)
  const c = ED.clip, html = `<span data-ed-clip="${c.id}">${esc(c.text)}</span>`;
  if (dt) { dt.setData("text/plain", c.text); dt.setData("text/html", html); return; }
  try { navigator.clipboard.write([new ClipboardItem({ "text/plain": new Blob([c.text], { type: "text/plain" }), "text/html": new Blob([html], { type: "text/html" }) })]).catch(() => {}); } catch {}
}
const edClipFor = dt => !dt ? ED.clip : ED.clip && dt.getData("text/html").includes(`data-ed-clip="${ED.clip.id}"`) ? ED.clip : null;
function edCopy() {
  const refs = ED.sels.filter(r => edObj(r) && edObj(r).t !== "slot"), picked = refs.map(edObj), objs = structuredClone(edLoose(picked).filter(o => o.t !== "group" || o.children.length));
  if (!objs.length) return ED.spaces.length ? spCopy() : false;
  const texts = [], walk = list => { for (const o of list) if (o.t === "text") texts.push(o); else walk(edKids(o) || []); };
  walk(objs.slice().sort((a, b) => (a.y || 0) - (b.y || 0)));
  ED.clip = edClipWords(texts.flatMap(o => txRich(o)), objs, refs[0].fk);
  toast(picked.length > 1 ? `${picked.length} items copied` : `${edKind(picked[0])} copied`);
  return true;
}
const edCut = () => edCopy() && (edDelete(), true);
// A paste (dt: its clipboard; none, Copy's), where it goes (point: the menu's, on the screen)
function edPasteFrom(dt, point = null) {
  if (ED.showOrig) return toast("Return to your copy to paste.");
  const own = edClipFor(dt), file = !own && [...(dt?.files || [])].find(f => ED_PICTURES.includes(f.type)), text = !own && !file && dt?.getData("text/plain");
  if (!own && !file && !text) return toast("Nothing copied yet");
  const at = edPasteAt(point);
  if (!at) return;
  if (file) return edPictureFrom(file, at);
  if (own?.spaces) return spPaste(own.spaces, at);
  if (!own?.objs) return edPasteWords(own ? own.paras : txParse(text, {}), at);
  const next = { n: edMaxId() + 1 }, objs = own.objs.map(o => edReId(structuredClone(o), next)), { w, h } = edFitBlock(objs, at.room, edStyle(at.fk), edStyle(own.fk));
  edPlace({ t: "group", w, h, children: objs }, h, at, { unwrap: true });   // (one block: what comes after moved under it all)
}
function edPasteWords(paras, at) {                          // words pasted: a new text, as wide as the room
  const style = edStyle(at.fk), o = { t: "text", w: Math.round(at.room), paras: paras.map(atoms => ({ ...(atoms.some(a => a.tab) && { hang: TX_HANG }), runs: txRuns(atoms.map(a => ({ ...a })), new Set()) })) };
  txReflow(o, style);
  edPlace(o, textBox(o, style), at);
}
// A thing put where there is less room than it had, or into another kind of piece (was: the style it was set in): a
// text narrowed and its lines broken again, a picture made smaller; a group or a table as it was
function edFitTo(o, room, style, was) {
  room = Math.max(30, room);
  if (o.t === "text" && !o.rot && (o.w > room || was !== style)) { o.w = round2(Math.min(o.w, room)); txReflow(o, style); }
  else if (o.t === "img" && o.w > room) { o.h = round2(o.h * room / o.w); o.w = round2(room); }
}
// Where a paste goes: under what is picked, while it is in view (in its table's cell, if in one; under its group, if in
// one); else at the point (the menu's, or the pointer over a sheet), else the middle of the screen; as edAddAt says
function edPasteAt(point, pointer = ED.pointer) {
  const { d, top, foot } = edSeen(), one = point ? null : ED.sels.at(-1), sf = edSurfaceOf(one);
  let b = sf && edBoxOf(sf, one);
  for (let up; b?.parent != null && (up = edBoxOf(sf, { fk: b.fk, id: b.parent }))?.o.t !== "table";) b = up;
  const r = sf?.el.getBoundingClientRect();
  if (b && r.top + b.y + b.h > top && r.top + b.y < foot) {
    const at = edCellOf(b.fk, b.id), fr = sf.frames.find(f => f.fk === b.fk);
    if (at) return edAddInCell(sf, b.fk, at.t, at.c, edCellBox(at.t, at.c), (r.top + b.y + b.h + 1 - fr.el.getBoundingClientRect().top) / sf.s, edRows(sf, b.fk, [-Infinity, Infinity]));
    return edAddAt(sf, r.left + b.x + 1, r.top + b.y + b.h + 1);
  }
  const over = p => ED.surfaces.find(s => { const q = s.el.getBoundingClientRect(); return p.x >= q.left && p.x <= q.right && p.y >= q.top && p.y <= q.bottom; });
  const dr = d.getBoundingClientRect(), mid = { x: (dr.left + dr.right) / 2, y: (top + foot) / 2 };
  const p = point || (pointer && over(pointer) ? pointer : mid);
  if (!p) return null;
  const gap = s => { const q = s.el.getBoundingClientRect(); return Math.max(q.top - p.y, p.y - q.bottom, 0); };
  const near = over(p) || ED.surfaces.reduce((a, s) => !a || gap(s) < gap(a) ? s : a, null);
  return near && edAddAt(near, p.x, p.y);
}
async function edPasteMenu() {                              // the menu's: where it was opened; Copy's, else the system's clipboard
  if (ED.clip) return edPasteFrom(null, ED.menuAt);         //  (read with the browser's leave, where it gives it)
  const files = [];
  let text = "";
  try { for (const item of await navigator.clipboard.read()) for (const type of item.types) {
    if (type === "text/plain") text = await (await item.getType(type)).text();
    else if (type.startsWith("image/")) files.push(new File([await item.getType(type)], "pasted", { type }));
  } } catch { return toast("Nothing to paste. To paste from elsewhere, use Ctrl+V."); }
  edPasteFrom({ files, getData: t => t === "text/plain" ? text : "" }, ED.menuAt);
}
function edDuplicate() {                                    // (a copy beside it, at its level; the clipboard as it was)
  const refs = ED.sels.filter(edDups), fk = refs[0]?.fk;
  if (!refs.length) return ED.spaces.length && spDuplicate();
  const next = { n: edMaxId() + 1 }, objs = edLoose(refs.map(edObj)).map(o => edShifted(edReId(structuredClone(o), next), 8, 8));
  edChange(q => edListOf(edObjects(fk, q), refs[0].id).push(...structuredClone(objs)));
  edSelect(objs.map(o => ({ fk, id: o.id })), { keepInside: true });
}
// Copy, Cut and Paste by the browser's events (its keys, its Edit menu), so the system's clipboard goes both ways; not
// in a field, the text typed in (its own: edtext.js), the formula editor or a window
const edClipHere = ev => state.page === "edit" && !!ED.q && !ET && !FX && !$("#layer .scrim-layer, #layer .dt-win") && !ev.target.closest?.("input, select, textarea, [contenteditable], .ed-poplayer");
for (const cut of [false, true]) document.addEventListener(cut ? "cut" : "copy", ev => {
  if (!edClipHere(ev) || ED.showOrig || !(cut ? edCut() : edCopy())) return;
  ev.preventDefault();
  edClipOut(ev.clipboardData);
});
document.addEventListener("paste", ev => { if (edClipHere(ev)) { ev.preventDefault(); edPasteFrom(ev.clipboardData); } });
// A file dragged over the editor: the line an add shows, and let go, a picture placed there. One let go anywhere else
// on the page is stopped too, or the browser would open it in the editor's place
for (const type of ["dragover", "drop"]) document.addEventListener(type, ev => {
  if (state.page !== "edit" || !ED.q || !lbFiles(ev)) return;
  ev.preventDefault();
  const at = !ED.showOrig && !$("#layer .scrim-layer") && ev.target.closest?.(".ed-desk") ? edPasteAt({ x: ev.clientX, y: ev.clientY }) : null;
  if (type === "drop") { edAddGhost(null); if (at) edPictureFrom(ev.dataTransfer.files[0], at); return; }
  edAddGhost(edSurfaceOf(at), at);
  if (!at) ev.dataTransfer.dropEffect = "none";
});
document.addEventListener("dragleave", ev => { if (!ev.relatedTarget && state.page === "edit" && ED.q && lbFiles(ev)) edAddGhost(null); });
