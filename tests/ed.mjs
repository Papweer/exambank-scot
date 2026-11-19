// The editor tests' helpers (tests/editor-*.test.mjs): a question opened in the editor, the things on its pages found by
// what they are (never by an id the converter gave them), and where on the screen they are drawn.
import { until, soon, frames, idle, assert } from "./site.mjs";

// the bank's question (or yours) opened in the editor, from the page the test is on
export async function edit(page, id) {
  await page.evaluate(id => loadEditor().then(() => editQuestion(id)), id);
  await until(page, id => ED.id === id && document.querySelector(".ed-sheet"), id, `${id} in the editor`);
  await idle(page);
}
// a frame's things, found by what they are: {texts, figure, labels (the figure's texts), options, slots: {label, marks, num},
// table}; a group's or a table's own things under it as theirs (`of`)
export const things = (page, fk) => page.evaluate(fk => {
  const list = edObjects(fk), of = t => list.filter(o => o.t === t);
  const figure = list.find(o => o.t === "group" && o.role === "figure");
  return { all: list.map(o => o.id), texts: of("text").map(o => o.id), figure: figure?.id, labels: (figure?.children || []).filter(o => o.t === "text").map(o => o.id),
           pictures: (figure?.children || []).filter(o => o.t === "img").map(o => o.id), options: list.filter(o => o.role === "option").map(o => o.id),
           optionTexts: list.filter(o => o.role === "option").map(o => o.children.find(c => c.t === "text")?.id),
           slots: Object.fromEntries(of("slot").map(o => [o.k, o.id])), table: of("table")[0]?.id };
}, fk);
// the point on screen of a thing's box (fx, fy: where in it, 0..1), the page scrolled first to bring it to the middle
// when `scroll`
export const where = (page, id, fx = 0.5, fy = 0.5, scroll = false) => page.evaluate(([id, fx, fy, scroll]) => {
  for (const sf of ED.surfaces) {
    const b = edBoxes(sf).find(x => x.id === id);
    if (!b) continue;
    if (scroll) window.scrollBy({ top: sf.el.getBoundingClientRect().top + b.y - innerHeight / 2, behavior: "instant" });
    const r = sf.el.getBoundingClientRect();
    return { x: r.left + b.x + b.w * fx, y: r.top + b.y + b.h * fy };
  }
  return null;
}, [id, fx, fy, scroll]);
export const seen = (page, id, fx, fy) => where(page, id, fx, fy, true);
// the point on screen of a place in a piece (x, y: pt in its frame), scrolled to the middle first
export const inFrame = (page, fk, x, y) => page.evaluate(([fk, x, y]) => {
  const sf = edSurfaceOf({ fk }), fr = sf?.frames.find(f => f.fk === fk);
  if (!fr) return null;
  const at = () => { const b = fr.el.getBoundingClientRect(); return { x: b.left + x * sf.s, y: b.top + y * sf.s }; };
  window.scrollBy({ top: at().y - innerHeight / 2, behavior: "instant" });
  return at();
}, [fk, x, y]);
export const picked = page => page.evaluate(() => ED.sels.map(r => r.id).join(","));
export const obj = (page, fk, id) => page.evaluate(([fk, id]) => JSON.parse(JSON.stringify(edFind(edObjects(fk), id) ?? null)), [fk, id]);
export const words = o => o?.paras?.map(p => p.runs.map(r => r.s ?? (r.tex ? `$${r.tex}$` : "")).join("")).join("¶") ?? null;

// The editor reads a click soon after another on the same thing as a double click (ED_DBL), and a change soon after
// another of its kind as one undo step: the page's clock moved past those (a test with `clock: true`), so the next is
// a click, or a step, of its own
export const later = page => page.clock.fastForward(1600);
export const apart = page => page.clock.fastForward(500);
// a click, then a click again on the same point as a second click (not a double click)
export async function clickTwice(page, p) {
  await page.mouse.click(p.x, p.y);
  await apart(page);
  await page.mouse.click(p.x, p.y);
}
// a drag from a point by dx, dy, in steps
export async function drag(page, p, dx, dy, steps = 6) {
  await page.mouse.move(p.x, p.y); await page.mouse.down();
  await page.mouse.move(p.x + dx, p.y + dy, { steps }); await page.mouse.up();
  await frames(page);
}
// a piece's top-level text that holds words, the first down the page (or the first `where` says is it)
export const textIn = (page, fk, where = "o => true") => page.evaluate(([fk, where]) => {
  const ts = edObjects(fk).filter(o => o.t === "text" && ptWords(o) && eval(where)(o)).sort((a, b) => a.y - b.y);
  return ts[0] ? { fk, id: ts[0].id } : null;
}, [fk, String(where)]);
// a piece's rows as the editor places by them (edRows): {top, bottom, ids}, top to bottom
export const rowsOf = (page, fk) => page.evaluate(fk => edRows(edSurfaceOf({ fk }), fk, [-Infinity, Infinity]).map(r => ({ top: r.top, vtop: r.vtop, bottom: r.bottom, ids: r.items.map(i => i.id) })), fk);
// each thing's y in a piece, its tables' cells' things too
export const ysOf = (page, fk) => page.evaluate(fk => { const out = {}, walk = l => { for (const o of l) { out[o.id] = o.y; walk(o.children || []); for (const c of o.cells || []) walk(c.children || []); } };
  walk(edObjects(fk)); return out; }, fk);
// a check that says what it saw when it fails
export const check = (ok, what, seen = "") => assert.ok(ok, seen === "" ? what : `${what}: ${typeof seen === "string" ? seen : JSON.stringify(seen)}`);
export const status = page => page.evaluate(() => edStatus()[1]);   // (what the save line shows: saving, dirty, saved or clean)
// the toasts showing, and none (before a step whose own toast is waited for)
export const toasts = page => page.evaluate(() => $$("#toasts .toast").length);
export const noToasts = page => page.evaluate(() => $$("#toasts .toast").forEach(t => t.remove()));
export const mine = page => page.evaluate(() => C.mine.length);
// the question kept as your copy: Save pressed, its address yours
export async function save(page) {
  await page.click('[data-ed="save"]');
  await until(page, () => C.byId[ED.id]?.local && edStatus()[1] === "saved", null, "the copy saved");
}
export { until, soon, frames, idle };
