// Figure files against Python's by look (stage2-output 7.1's check): each exported figure paired with py-final's by
// its place on the page, both files rasterised at SCALE px/pt, the pixels compared.
//   node pipeline/tools/figdiff.ts --course C [ids…] [--shown 10] [--keep DIR]
// Python's files are its development export's (courses/<c>/review/site/q/…). A pair is the same when its rasters are
// one size (within a pixel) and fewer than SAME of their pixels differ by more than DIFF in a channel; else its share
// of differing pixels is printed. --keep writes each differing pair's rasters side by side as PNG, for a look. The
// rasters are Chromium's (MuPDF's WebAssembly build reads no SVG), drawn as the site draws the files.

import fs from "node:fs";
import path from "node:path";
import { parseArgs } from "node:util";
import { chromium } from "playwright";
import { loadCourse } from "../core/course.ts";
import { joinWork, Snapshot } from "./regress.ts";

export const SCALE = 2, DIFF = 48, SAME = 0.002;

const { values, positionals } = parseArgs({ allowPositionals: true, options: { course: { type: "string" }, shown: { type: "string" }, keep: { type: "string" } } });
if (!values.course) { process.stderr.write("usage: figdiff.ts --course C [ids…] [--shown 10] [--keep DIR]\n"); process.exit(2); }
const course = loadCourse(values.course), snap = new Snapshot(`${course.path.snapshots}/py-final.sqlite`), shown = Number(values.shown ?? 10);
const mineDir = course.path.export, pyDir = path.join(course.dir, "review", "site");
const ids = positionals.length ? positionals : fs.readdirSync(path.join(mineDir, "q")).filter((f) => f.endsWith(".json") && !f.endsWith(".work.json")).map((f) => f.slice(0, -5)).sort();

type Obj = Record<string, unknown> & { t: string; children?: Obj[]; cells?: { children?: Obj[] }[] };
interface Source { at: [number, number]; dy: number; page: number }
interface Fig { page: number; box: number[]; src: string }

function figs(q: Record<string, unknown>, at: (o: Obj) => number[]): Fig[] {
  const out: Fig[] = [];
  for (const side of ["pieces", "ms"]) for (const piece of Object.values((q[side] ?? {}) as Record<string, { objects: Obj[]; source: Source[] }>)) {
    const toPage = (x: number, y: number) => { let s = piece.source[0]!; for (const r of piece.source) if (r.dy <= y + 0.01) s = r; return { page: s.page, x: x + s.at[0], y: y - s.dy + s.at[1] }; };
    const walk = (objs: Obj[] | undefined, ox: number, oy: number) => {
      for (const o of objs ?? []) {
        if (o.t === "group" && o.role === "figure") {
          const b = at(o), img = (o.children ?? []).find((c) => c.t === "img");
          const p = toPage(b[0]! + ox, b[1]! + oy);
          if (img) out.push({ page: p.page, box: [p.x, p.y, p.x + (b[2]! - b[0]!), p.y + (b[3]! - b[1]!)], src: String(img.src) });
          continue;
        }
        if (o.t === "table") {
          const cols = o.cols as number[], rows = o.rows as number[];
          for (const c of (o.cells ?? []) as { r: number; c: number; children?: Obj[] }[]) walk(c.children, ox + Number(o.x) + cols.slice(0, c.c).reduce((a, v) => a + v, 0), oy + Number(o.y) + rows.slice(0, c.r).reduce((a, v) => a + v, 0));
        }
      }
    };
    walk(piece.objects, 0, 0);
  }
  return out;
}

const browser = await chromium.launch(), page = await browser.newPage();
await page.setContent("<!doctype html><body></body>");
await page.addScriptTag({ content: `
window.cmp = async (ua, ub, wa, ha, wb, hb, diff, keep) => {
  const load = (u) => new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = no; i.src = u; });
  const [ia, ib] = await Promise.all([load(ua), load(ub)]);
  const draw = (i, w, h) => { const c = document.createElement("canvas"); c.width = w; c.height = h; const g = c.getContext("2d");
    g.fillStyle = "#fff"; g.fillRect(0, 0, w, h); g.drawImage(i, 0, 0, w, h); return c; };
  const ca = draw(ia, wa, ha), cb = draw(ib, wb, hb), w = Math.min(wa, wb), h = Math.min(ha, hb);
  let differ = 0;
  if (w && h) {
    const da = ca.getContext("2d").getImageData(0, 0, w, h).data, db = cb.getContext("2d").getImageData(0, 0, w, h).data;
    for (let i = 0; i < da.length; i += 4) if (Math.abs(da[i] - db[i]) > diff || Math.abs(da[i + 1] - db[i + 1]) > diff || Math.abs(da[i + 2] - db[i + 2]) > diff) differ++;
  }
  let png;
  if (keep) { const c = document.createElement("canvas"); c.width = wa + wb + 4; c.height = Math.max(ha, hb); const g = c.getContext("2d");
    g.fillStyle = "#f88"; g.fillRect(0, 0, c.width, c.height); g.drawImage(ca, 0, 0); g.drawImage(cb, wa + 4, 0); png = c.toDataURL("image/png"); }
  return { differ, png };
};` });

/** a figure file's size in pt: an SVG's viewBox (or width and height), a PNG's pixels at 4 px/pt */
function points(file: string): [number, number] {
  if (file.endsWith(".png")) { const b = fs.readFileSync(file); return [b.readUInt32BE(16) / 4, b.readUInt32BE(20) / 4]; }
  const head = fs.readFileSync(file, "utf8").slice(0, 2000), vb = /viewBox="\s*[-\d.]+[\s,]+[-\d.]+[\s,]+([\d.]+)[\s,]+([\d.]+)/.exec(head);
  if (vb) return [Number(vb[1]), Number(vb[2])];
  const w = /width="([\d.]+)/.exec(head), h = /height="([\d.]+)/.exec(head);
  return [Number(w?.[1] ?? 0), Number(h?.[1] ?? 0)];
}

/** both files drawn on canvases at SCALE px/pt in Chromium (as the site shows them): their sizes and the pixels that
 *  differ by more than DIFF in a channel; with keep, the pair side by side as a PNG data URL */
async function compare(fa: string, fb: string, keep: boolean): Promise<{ a: [number, number]; b: [number, number]; differ: number; png?: string } | null> {
  if (!fs.existsSync(fa) || !fs.existsSync(fb)) return null;
  const url = (f: string) => `data:${f.endsWith(".svg") ? "image/svg+xml" : "image/png"};base64,${fs.readFileSync(f).toString("base64")}`;
  const [pa, pb] = [points(fa), points(fb)], a: [number, number] = [Math.round(pa[0] * SCALE), Math.round(pa[1] * SCALE)], b: [number, number] = [Math.round(pb[0] * SCALE), Math.round(pb[1] * SCALE)];
  const r = await page.evaluate(([ua, ub, wa, ha, wb, hb, diff, k]) => (globalThis as unknown as { cmp(...x: unknown[]): Promise<{ differ: number; png?: string }> }).cmp(ua, ub, wa, ha, wb, hb, diff, k),
    [url(fa), url(fb), a[0], a[1], b[0], b[1], DIFF, keep] as const);
  return { a, b, ...r };
}

const iou = (a: number[], b: number[]) => {
  const i = Math.max(0, Math.min(a[2]!, b[2]!) - Math.max(a[0]!, b[0]!)) * Math.max(0, Math.min(a[3]!, b[3]!) - Math.max(a[1]!, b[1]!));
  const area = (x: number[]) => (x[2]! - x[0]!) * (x[3]! - x[1]!);
  return i / Math.max(1e-6, area(a) + area(b) - i);
};

const classes = new Map<string, string[]>(), note = (c: string, l: string) => (classes.get(c) ?? classes.set(c, []).get(c)!).push(l);
let same = 0, total = 0;
for (const id of ids) {
  const py = snap.get("q", id) as Record<string, unknown> | undefined;
  if (!py) continue;
  const pq = joinWork(py, snap.get("work", id) as never) as Record<string, unknown>;
  const mine = JSON.parse(fs.readFileSync(path.join(mineDir, "q", `${id}.json`), "utf8")) as Record<string, unknown>;
  const theirs = figs(pq, (o) => (o._at ?? o.from) as number[]), ours = figs(mine, (o) => [Number(o.x), Number(o.y), Number(o.x) + Number(o.w), Number(o.y) + Number(o.h)]);
  const used = new Set<number>();
  for (const t of theirs) {
    total++;
    let best = -1, most = 0.3;
    ours.forEach((f, i) => { const v = iou(f.box, t.box); if (!used.has(i) && f.page === t.page && v > most) { most = v; best = i; } });
    if (best < 0) { note("python's only", `${id} ${t.src}`); continue; }
    used.add(best);
    const r = await compare(path.join(pyDir, t.src), path.join(mineDir, ours[best]!.src), !!values.keep);
    if (!r) { note("file missing", `${id} ${t.src} or ${ours[best]!.src}`); continue; }
    if (Math.abs(r.a[0] - r.b[0]) > 1 || Math.abs(r.a[1] - r.b[1]) > 1) { note("size", `${id} ${t.src} ${r.a.join("×")} now ${r.b.join("×")}`); continue; }
    const share = r.differ / Math.max(1, Math.min(r.a[0], r.b[0]) * Math.min(r.a[1], r.b[1]));
    if (share < SAME) { same++; continue; }
    note("pixels", `${id} ${t.src} vs ${ours[best]!.src}: ${(100 * share).toFixed(2)}% differ`);
    if (values.keep && r.png) { fs.mkdirSync(values.keep, { recursive: true }); fs.writeFileSync(path.join(values.keep, `${id}-${path.basename(t.src, path.extname(t.src))}.png`), Buffer.from(r.png.split(",")[1]!, "base64")); }
  }
  ours.forEach((f, i) => { if (!used.has(i)) { total++; note("new only", `${id} ${f.src}`); } });
}
await browser.close();
console.log(`${course.id}: ${same} of ${total} figures look the same as Python's (under ${100 * SAME}% of pixels differing at ${SCALE} px/pt)`);
for (const [c, ls] of [...classes].sort()) { console.log(`${c}: ${ls.length}`); for (const l of ls.slice(0, shown)) console.log(`  ${l}`); }
