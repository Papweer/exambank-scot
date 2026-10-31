// A contact sheet of re-setting (docs/converter/5_assembly.md, "Seeing what it decided"): every text the fit changed
// (tracking, one size for its figure or table, re-broken, shrunk, still over) or that overlaps something it did not in
// print (docs/converter/5_assembly.md, "Overlaps"), drawn by the site's core in red over its printed crop (an overlap's
// place outlined in blue).
//   node pipeline/tools/resetsheet.ts --course C [ids…] [--kinds track,scaled,rebroken,shrunk,overflow,squeezed,overlaps] --out sheet.png
// From the course's export (pipeline/export/q/): each text's printed page box and model origin in the work file. The
// crop is rendered by MuPDF at SCALE px/pt; the drawn text is placed at the origin it printed from, as if nothing had
// moved (compaction's moves are not shown), so its ink and the print's should coincide.

import fs from "node:fs";
import path from "node:path";
import { parseArgs } from "node:util";
import * as mupdf from "mupdf";
import { loadCourse } from "../core/course.ts";
import { release } from "../pdf/mupdf.ts";
import { corePage } from "./corepage.ts";

export const SCALE = 3, PAD = 6;
const KINDS = ["track", "scaled", "rebroken", "shrunk", "overflow", "squeezed", "overlaps"] as const;

const { values, positionals } = parseArgs({ allowPositionals: true, options: { course: { type: "string" }, kinds: { type: "string" }, out: { type: "string" } } });
if (!values.course || !values.out) { process.stderr.write("usage: resetsheet.ts --course C [ids…] [--kinds track,scaled,…] --out sheet.png\n"); process.exit(2); }
const course = loadCourse(values.course), dir = path.join(course.path.export, "q"), kinds = new Set(values.kinds ? values.kinds.split(",") : KINDS);
const ids = positionals.length ? positionals : fs.readdirSync(dir).filter((f) => f.endsWith(".work.json")).map((f) => f.slice(0, -10)).sort();

type Obj = Record<string, unknown> & { id: string; t: string; children?: Obj[]; cells?: { children?: Obj[] }[] };
interface WorkObj { page: number; box: number[]; origin?: number[] }
interface Item { label: string; obj: Obj; style: unknown; crop: string; w: number; h: number; dx: number; dy: number; mark?: number[] }

/** an object by id with its place in its frame: [object, x, y] */
const find = (objs: Obj[] | undefined, id: string, ox = 0, oy = 0): [Obj, number, number] | null => {
  for (const o of objs ?? []) {
    const x = ox + Number(o.x ?? 0), y = oy + Number(o.y ?? 0);
    if (o.id === id) return [o, x, y];
    let hit = find(o.children, id, x, y);
    if (!hit && o.t === "table") {
      const cols = o.cols as number[], rows = o.rows as number[];
      for (const c of (o.cells ?? []) as { r: number; c: number; children?: Obj[] }[]) {
        hit = find(c.children, id, x + cols.slice(0, c.c).reduce((a, v) => a + v, 0), y + rows.slice(0, c.r).reduce((a, v) => a + v, 0));
        if (hit) break;
      }
    }
    if (hit) return hit;
  }
  return null;
};
const texts = (o: Obj): Obj[] => [...(o.t === "text" ? [o] : []), ...(o.children ?? []).flatMap(texts), ...(o.cells ?? []).flatMap((c) => (c.children ?? []).flatMap(texts))];
const words = (o: Obj) => ((o.paras ?? []) as { runs: { s?: string }[] }[]).map((p) => p.runs.map((r) => r.s ?? " ").join("")).join(" ").slice(0, 70);

const docs = new Map<string, mupdf.Document>();
function crop(source: string, page: number, box: number[]): string {
  let doc = docs.get(source);
  if (!doc) docs.set(source, (doc = mupdf.Document.openDocument(fs.readFileSync(course.pdf(source as never)), "application/pdf")));
  const [x0, y0, x1, y1] = [box[0]! - PAD, box[1]! - PAD, box[2]! + PAD, box[3]! + PAD], W = Math.ceil((x1 - x0) * SCALE), H = Math.ceil((y1 - y0) * SCALE);
  const pg = doc.loadPage(page), pix = new mupdf.Pixmap(mupdf.ColorSpace.DeviceRGB, [0, 0, W, H], false);
  pix.clear(255);
  const dev = new mupdf.DrawDevice([SCALE, 0, 0, SCALE, -x0 * SCALE, -y0 * SCALE], pix);
  try { pg.run(dev, mupdf.Matrix.identity); dev.close(); return `data:image/png;base64,${Buffer.from(pix.asPNG()).toString("base64")}`; }
  finally { release(dev, pix, pg); }
}

const items: Item[] = [];
for (const id of ids) {
  type Entry = string | { group: string; scale: number } | { ids: string[]; what: string[]; at: number[]; deeper: number };
  const work = JSON.parse(fs.readFileSync(path.join(dir, `${id}.work.json`), "utf8")) as { objects: Record<string, WorkObj>; reset?: Record<string, Record<string, Entry[]>> };
  if (!work.reset) continue;
  const q = JSON.parse(fs.readFileSync(path.join(dir, `${id}.json`), "utf8")) as Record<string, unknown> & { source: { paper: string; ms?: string } };
  for (const [side, report] of Object.entries(work.reset)) {
    const frames = (side === "paper" ? Object.values(q.pieces as object) : [...Object.values(q.ms as object), ...(q.ms_head ? [q.ms_head] : [])]) as { objects: Obj[] }[];
    const style = side === "paper" ? q.style : q.ms_style, source = side === "paper" ? q.source.paper : q.source.ms!;
    for (const kind of KINDS) {
      if (!kinds.has(kind)) continue;
      for (const entry of report[kind] ?? []) {
        const oids = typeof entry === "string" ? [entry] : "group" in entry ? [entry.group] : entry.ids;
        const note = typeof entry === "string" ? "" : "group" in entry ? ` ×${entry.scale}` : ` ${entry.deeper} pt ${entry.what.join(" × ")}`;
        for (const oid of oids) {
          const top = frames.map((f) => find(f.objects, oid)).find(Boolean);
          if (!top) continue;
          const whole = typeof entry !== "string" && "group" in entry;
          for (const t of whole ? texts(top[0]) : top[0].t === "text" ? [top[0]] : []) {
            const wo = work.objects[t.id], placed = whole ? frames.map((f) => find(f.objects, t.id)).find(Boolean)! : top;
            if (!wo?.origin) continue;
            const ox = (wo.origin[0]! - wo.box[0]! + PAD) * SCALE, oy = (wo.origin[1]! - wo.box[1]! + PAD) * SCALE;
            const at = typeof entry !== "string" && "at" in entry ? entry.at : null;   // (the overlap's place, from the text's place now)
            items.push({ label: `${id} ${side} ${t.id} ${kind}${note}: ${words(t)}`, obj: t, style, crop: crop(source, wo.page, wo.box),
              w: Math.ceil((wo.box[2]! - wo.box[0]! + 2 * PAD) * SCALE), h: Math.ceil((wo.box[3]! - wo.box[1]! + 2 * PAD) * SCALE), dx: ox, dy: oy,
              ...(at ? { mark: [ox + (at[0]! - placed[1]) * SCALE, oy + (at[1]! - placed[2]) * SCALE, ox + (at[2]! - placed[1]) * SCALE, oy + (at[3]! - placed[2]) * SCALE] } : {}) });
          }
        }
      }
    }
  }
}
for (const d of docs.values()) release(d);
if (!items.length) { console.log(`${course.id}: nothing re-set changed a text`); process.exit(0); }

const SCRIPT = `
import { renderPiece } from "/core/piece.js";
window.sheet = (items, scale) => {
  const st = document.createElement("style");
  st.textContent = "body{font:12px sans-serif;margin:8px;background:#fff} figure{margin:0 0 14px} .drawn *{color:rgba(230,0,0,.6)!important}";
  document.head.appendChild(st);
  for (const it of items) {
    const fig = document.createElement("figure"), box = document.createElement("div"), cap = document.createElement("figcaption"), drawn = document.createElement("div");
    cap.textContent = it.label;
    Object.assign(box.style, { position: "relative", width: it.w + "px", height: it.h + "px", background: "url(" + it.crop + ")", outline: "1px solid #ddd" });
    Object.assign(drawn.style, { position: "absolute", left: it.dx + "px", top: it.dy + "px", transform: "scale(" + scale + ")", transformOrigin: "0 0" });
    drawn.className = "drawn";
    drawn.appendChild(renderPiece({ w: it.obj.w + 2, h: 0, objects: [{ ...it.obj, x: 0, y: 0 }] }, it.style));
    box.appendChild(drawn);
    if (it.mark) { const m = document.createElement("div"); Object.assign(m.style, { position: "absolute", left: it.mark[0] + "px", top: it.mark[1] + "px",
      width: (it.mark[2] - it.mark[0]) + "px", height: (it.mark[3] - it.mark[1]) + "px", outline: "2px solid rgba(0,90,255,.8)" }); box.appendChild(m); }
    fig.appendChild(cap); fig.appendChild(box); document.body.appendChild(fig);
  }
  return document.body.scrollHeight;
};`;
const width = Math.max(700, ...items.map((i) => i.w + 20));
const { page, errors, close } = await corePage({ dir, script: SCRIPT, viewport: { width, height: 900 } });
try {
  await page.evaluate(([its, s]) => (globalThis as unknown as { sheet(i: unknown, s: number): number }).sheet(its, s), [items, SCALE] as const);
  await page.evaluate(() => (globalThis as unknown as { document: { fonts: { ready: Promise<unknown> } } }).document.fonts.ready);
  await page.screenshot({ path: values.out, fullPage: true });
  console.log(`${course.id}: ${items.length} texts on ${values.out}${errors.length ? `; ${errors.join("; ")}` : ""}`);
} finally {
  await close();
}
