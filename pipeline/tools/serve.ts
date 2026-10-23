// The development server (run-and-tools 6.4): the review page, the rendering core it draws with and the course data
// it reads, localhost only. Never part of the public site.
//   node pipeline/run/cli.ts serve [--port 8770]     then http://127.0.0.1:8770/tools/devsite/review.html
// Serves, read only, site/, tools/devsite/ and courses/ (realpath-guarded under the repository); a course's
// /courses/<c>/review/site/q/… from its pipeline/export/q/ where the new pipeline exported it (else Python's files,
// for the courses not converted yet: the page works for both); a question of the new export with its slots' printed
// text joined from its work file, as the page draws slots as printed.
//   GET /api/courses                    every course with a review list: [{id, name}]
//   GET /api/questions/<course>         its review list (the todo rows, else Python's questions.json), each side with
//                                       its verdict's state: "holds" when the side shows what the verdict judged (its
//                                       digest, or Python's for a verdict given before digests), else "changed",
//                                       which also leads the side's reasons
//   GET /api/report/<course>/<id>       the comparison's report (the compare table's, else Python's file)
//   GET /api/original/<course>/<id>/<paper|ms>[?mark=<page>:<x0>,<y0>,<x1>,<y1>]   the question's original as PNG:
//                                       each frame's regions rendered by MuPDF at SCALE, stacked as the page stacks the
//                                       converted frames (review.py's question_png); a place outlined (X-Mark-Y: its
//                                       top in px)
//   POST /api/review/<course>           a verdict, JSON {key: "<id>:<paper|ms|labels>", status: ok | wrong | "", note}:
//                                       recorded in courses/<course>/review.json under "question" with the side's
//                                       current digest, the file written whole (the server its only writer)

import fs from "node:fs";
import http from "node:http";
import path from "node:path";
import zlib from "node:zlib";
import { DatabaseSync } from "node:sqlite";
import * as mupdf from "mupdf";
import { ROOT } from "../core/root.ts";
import { release } from "../pdf/mupdf.ts";
import { sideDigest } from "../run/review.ts";
import { Snapshot } from "./regress.ts";

export const SCALE = 2, GAP = 6, EDGE = 1.0;   // px per pt; pt between a paper's pieces; pt either side of a scheme's frames
const TYPES: Record<string, string> = { ".html": "text/html; charset=utf-8", ".js": "text/javascript", ".mjs": "text/javascript", ".css": "text/css", ".json": "application/json",
  ".svg": "image/svg+xml", ".png": "image/png", ".jpg": "image/jpeg", ".ttf": "font/ttf", ".woff2": "font/woff2", ".pdf": "application/pdf" };
const SERVED = ["site", path.join("tools", "devsite"), "courses"].map((d) => path.join(fs.realpathSync(ROOT), d) + path.sep);
const NAME = /^[a-z0-9-]+$/, ID = /^[a-z0-9_]+$/;

type Json = Record<string, unknown>;
type Verdict = { status: string; note?: string; when?: string; digest?: string };
type Entry = { id: string; todo?: Record<string, { why: string[]; digest?: string; verdict?: string }> } & Json;

export interface ServeOptions { review?: (course: string) => string }   // (where a course's verdicts go: tests point it elsewhere)

const courseDir = (c: string) => path.join(ROOT, "courses", c);
const exportOf = (c: string, rest: string) => path.join(courseDir(c), "pipeline", "export", "q", rest);
const pythonOf = (c: string, rest: string) => path.join(courseDir(c), "review", "site", "q", rest);
const readJson = (f: string): unknown => (fs.existsSync(f) ? JSON.parse(fs.readFileSync(f, "utf8")) : null);
/** a question's export: the new pipeline's, else Python's */
const questionOf = (c: string, id: string) => (readJson(exportOf(c, `${id}.json`)) ?? readJson(pythonOf(c, `${id}.json`))) as Json | null;

/** a question of the new export as the review page reads it: each slot with the text it printed (`_fill`, from the
 *  work file: the page draws slots as printed) */
function forReview(c: string, id: string): Json {
  const q = readJson(exportOf(c, `${id}.json`)) as Json, work = readJson(exportOf(c, `${id}.work.json`)) as { objects?: Record<string, { fill?: unknown }> } | null;
  const walk = (v: unknown): void => {
    if (Array.isArray(v)) { v.forEach(walk); return; }
    if (!v || typeof v !== "object") return;
    const o = v as Json;
    if (o.t === "slot" && typeof o.id === "string" && work?.objects?.[o.id]?.fill) o._fill = work.objects[o.id]!.fill;
    Object.values(o).forEach(walk);
  };
  walk(q);
  return q;
}

function todos(c: string): Map<string, Entry> | null {
  const file = path.join(courseDir(c), "pipeline", "reports.sqlite");
  if (!fs.existsSync(file)) return null;
  const db = new DatabaseSync(file, { readOnly: true });
  try {
    const rows = db.prepare("SELECT qid, body FROM todo ORDER BY qid").all() as { qid: string; body: string }[];
    return rows.length ? new Map(rows.map((r) => [r.qid, JSON.parse(r.body) as Entry])) : null;
  } finally { db.close(); }
}

/** a side's digest now: the review list's, else Python's export's */
function digestNow(c: string, entry: Entry | undefined, id: string, side: string): string | null {
  if (side !== "paper" && side !== "ms") return null;
  const d = entry?.todo?.[side]?.digest;
  if (d) return d;
  const q = questionOf(c, id);
  return q ? sideDigest(q as never, side) : null;
}

export function questionList(c: string): Entry[] | null {
  const rows = todos(c), python = rows ? null : (readJson(path.join(courseDir(c), "review", "site", "questions.json")) as Entry[] | null);
  const items = rows ? [...rows.values()] : python;
  if (!items) return null;
  const verdicts = ((readJson(path.join(courseDir(c), "review.json")) as { question?: Record<string, Verdict> } | null)?.question) ?? {};
  const snapFile = path.join(courseDir(c), "pipeline", "snapshots", "py-final.sqlite"), snap = fs.existsSync(snapFile) ? new Snapshot(snapFile) : null;
  try {
    for (const it of items) for (const [side, t] of Object.entries(it.todo ?? {})) {
      const v = verdicts[`${it.id}:${side}`];
      if (!v) continue;
      const judged = v.digest ?? (snap?.get("digest", it.id) as Record<string, string> | undefined)?.[side], now = digestNow(c, it, it.id, side);
      t.verdict = judged && now && judged !== now ? "changed" : "holds";
      if (t.verdict === "changed") t.why = ["changed since your verdict", ...t.why];
    }
  } finally { snap?.close(); }
  return items;
}

/** an RGB image as PNG (filter 0 rows, deflated) */
function png(w: number, h: number, rgb: Uint8Array): Buffer {
  const raw = Buffer.alloc((3 * w + 1) * h);
  for (let y = 0; y < h; y++) raw.set(rgb.subarray(3 * w * y, 3 * w * (y + 1)), (3 * w + 1) * y + 1);
  const chunk = (type: string, data: Buffer) => {
    const head = Buffer.alloc(8); head.writeUInt32BE(data.length, 0); head.write(type, 4, "ascii");
    const crc = Buffer.alloc(4); crc.writeUInt32BE(zlib.crc32(Buffer.concat([head.subarray(4), data])) >>> 0, 0);
    return Buffer.concat([head, data, crc]);
  };
  const ihdr = Buffer.alloc(13); ihdr.writeUInt32BE(w, 0); ihdr.writeUInt32BE(h, 4); ihdr.set([8, 2, 0, 0, 0], 8);
  return Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), chunk("IHDR", ihdr), chunk("IDAT", zlib.deflateSync(raw, { level: 6 })), chunk("IEND", Buffer.alloc(0))]);
}

type Frame = { w: number; h: number; x0?: number; source: { doc: string; page: number; at: [number, number]; dy: number }[] };

/** the original of a question's side, framed and stacked as the converted one is -> PNG and the mark's top, or null */
export function originalPng(c: string, id: string, side: "paper" | "ms", mark: { page: number; box: number[] } | null): { png: Buffer; markY: number | null } | null {
  const q = questionOf(c, id) as { pieces?: Record<string, Frame>; ms?: Record<string, Frame>; ms_head?: Frame; parts?: { label: string }[] } | null;
  const pieces = q ? (side === "paper" ? q.pieces : q.ms) : null;
  if (!q || !pieces || !Object.keys(pieces).length) return null;
  const order = ["stem", "q", ...(q.parts ?? []).map((p) => p.label)], rank = (k: string) => (order.includes(k) ? order.indexOf(k) : order.length);
  const frames = Object.keys(pieces).sort((a, b) => rank(a) - rank(b) || (a < b ? -1 : 1)).map((k) => pieces[k]!);
  if (side === "ms" && q.ms_head) frames.unshift(q.ms_head);
  const gap = side === "ms" ? 0 : GAP, edge = side === "ms" ? EDGE : 0, left = Math.min(0, ...frames.map((f) => f.x0 ?? 0)) - edge;
  const docs = new Map<string, mupdf.Document>(), blocks: { rgb: Uint8Array; w: number; h: number; x: number; y: number }[] = [];
  let y = 0, markY: number | null = null;
  try {
    for (const f of frames) {
      const x0 = Math.min(0, f.x0 ?? 0) - edge, W = Math.ceil((f.w + edge - x0) * SCALE), H = Math.ceil(f.h * SCALE), rgb = new Uint8Array(W * H * 3).fill(255);
      f.source.forEach((s, k) => {
        const top = s.dy, bottom = k + 1 < f.source.length ? f.source[k + 1]!.dy : f.h;
        const m = /^(.+)_(\d{4})_(paper|ms)$/.exec(s.doc);
        if (!m || bottom <= top) return;
        let doc = docs.get(s.doc);
        if (!doc) docs.set(s.doc, (doc = mupdf.Document.openDocument(fs.readFileSync(path.join(courseDir(c), "papers", m[1]!, `${m[2]}_${m[3]}.pdf`)), "application/pdf")));
        const clip = [s.at[0] + x0, s.at[1], s.at[0] + f.w + edge, s.at[1] + bottom - top], w = Math.ceil((clip[2]! - clip[0]!) * SCALE), h = Math.ceil((clip[3]! - clip[1]!) * SCALE);
        const pg = doc.loadPage(s.page), pix = new mupdf.Pixmap(mupdf.ColorSpace.DeviceRGB, [0, 0, w, h], false);
        pix.clear(255);
        const dev = new mupdf.DrawDevice([SCALE, 0, 0, SCALE, -clip[0]! * SCALE, -clip[1]! * SCALE], pix);
        try {
          pg.run(dev, mupdf.Matrix.identity); dev.close();
          const px = pix.getPixels(), n = pix.getNumberOfComponents(), y0 = Math.round(top * SCALE);
          for (let r = 0; r < h && y0 + r < H; r++) for (let x = 0; x < Math.min(w, W); x++) for (let ch = 0; ch < 3; ch++) rgb[3 * ((y0 + r) * W + x) + ch] = px[n * (r * w + x) + ch]!;
          if (mark && mark.page === s.page && mark.box[0]! < clip[2]! && clip[0]! < mark.box[2]! && mark.box[1]! < clip[3]! && clip[1]! < mark.box[3]!) {
            const bx = [mark.box[0]! - 2.5, mark.box[1]! - 2.5, mark.box[2]! + 2.5, mark.box[3]! + 2.5].map((v, i) => (v - clip[i % 2]!) * SCALE + (i % 2 ? y0 : 0));
            const t = Math.round(1.2 * SCALE), put = (px2: number, py: number) => { if (px2 >= 0 && py >= 0 && px2 < W && py < H) rgb.set([217, 26, 26], 3 * (Math.round(py) * W + Math.round(px2))); };
            for (let d = 0; d < t; d++) {
              for (let x = bx[0]!; x <= bx[2]!; x++) { put(x, bx[1]! + d); put(x, bx[3]! - d); }
              for (let yy = bx[1]!; yy <= bx[3]!; yy++) { put(bx[0]! + d, yy); put(bx[2]! - d, yy); }
            }
            markY = (y + top + mark.box[1]! - clip[1]!) * SCALE;
          }
        } finally { release(dev, pix, pg); }
      });
      blocks.push({ rgb, w: W, h: H, x: Math.round((x0 - left) * SCALE), y: Math.round(y * SCALE) });
      y += f.h + gap;
    }
  } finally { for (const d of docs.values()) release(d); }
  const W = Math.max(...blocks.map((b) => b.x + b.w)), H = Math.max(...blocks.map((b) => b.y + b.h)), out = new Uint8Array(W * H * 3).fill(255);
  for (const b of blocks) for (let r = 0; r < b.h; r++) for (let x = 0; x < b.w; x++) for (let ch = 0; ch < 3; ch++) {   // (the darker where frames meet)
    const i = 3 * ((b.y + r) * W + b.x + x) + ch;
    out[i] = Math.min(out[i]!, b.rgb[3 * (r * b.w + x) + ch]!);
  }
  return { png: png(W, H, out), markY };
}

/** a JSON value with its keys sorted, written as Python's json.dump(indent=1, sort_keys=True) writes it */
const sorted = (v: unknown): unknown => (Array.isArray(v) ? v.map(sorted) : v && typeof v === "object" ? Object.fromEntries(Object.keys(v).sort().map((k) => [k, sorted((v as Json)[k])])) : v);
const stamp = () => { const d = new Date(), p = (n: number) => String(n).padStart(2, "0"); return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}`; };

export function recordVerdict(c: string, file: string, body: unknown): void {
  const b = body as { key?: unknown; status?: unknown; note?: unknown };
  const key = String(b.key ?? ""), status = String(b.status ?? "");
  if (!["ok", "wrong", ""].includes(status) || !/^[a-z0-9_-]+:(paper|ms|labels)$/.test(key)) throw new Error("bad verdict");
  const data = (readJson(file) as { question?: Record<string, Verdict> } | null) ?? {}, entries = (data.question ??= {});
  if (status) {
    const [id, side] = key.split(":") as [string, string], digest = digestNow(c, todos(c)?.get(id), id, side);
    entries[key] = { status, note: String(b.note ?? "").slice(0, 500), when: stamp(), ...(digest ? { digest } : {}) };
  } else delete entries[key];
  const tmp = `${file}.${process.pid}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(sorted(data), null, 1));
  fs.renameSync(tmp, file);
}

export function createServer(opts: ServeOptions = {}): http.Server {
  const reviewFile = opts.review ?? ((c: string) => path.join(courseDir(c), "review.json"));
  const send = (res: http.ServerResponse, code: number, body: string | Buffer = "", type = "application/json", more: Record<string, string> = {}) => {
    res.writeHead(code, { "content-type": type, "cache-control": "no-store", "content-length": Buffer.byteLength(body), ...more });
    res.end(body);
  };
  return http.createServer((req, res) => {
    const url = new URL(req.url ?? "/", "http://localhost"), p = decodeURIComponent(url.pathname), parts = p.split("/").filter(Boolean);
    try {
      if (req.method === "POST") {
        const c = parts[2];
        if (parts[0] !== "api" || parts[1] !== "review" || !c || !NAME.test(c) || !fs.existsSync(courseDir(c))) return send(res, 404);
        if ((req.headers["content-type"] ?? "").split(";")[0]!.trim() !== "application/json") return send(res, 415);   // (another site's page cannot post JSON unasked)
        const chunks: Buffer[] = [];
        req.on("data", (d: Buffer) => chunks.push(d));
        req.on("end", () => {
          try { recordVerdict(c, reviewFile(c), JSON.parse(Buffer.concat(chunks).toString("utf8"))); send(res, 204); }
          catch (e) { send(res, 400, (e as Error).message, "text/plain"); }
        });
        return;
      }
      if (parts[0] === "api") {
        const [, what, c, id, side] = parts;
        if (what === "courses") {
          const out = fs.readdirSync(path.join(ROOT, "courses")).sort().filter((x) => fs.existsSync(path.join(courseDir(x), "course.json")) && questionList(x) !== null)
            .map((x) => ({ id: x, name: (readJson(path.join(courseDir(x), "course.json")) as { name: string }).name }));
          return send(res, 200, JSON.stringify(out));
        }
        if (!c || !NAME.test(c) || !fs.existsSync(courseDir(c))) return send(res, 404);
        if (what === "questions") { const l = questionList(c); return l ? send(res, 200, JSON.stringify(l)) : send(res, 404); }
        if (what === "report" && id && ID.test(id)) {
          const file = path.join(courseDir(c), "pipeline", "reports.sqlite");
          if (fs.existsSync(file)) {
            const db = new DatabaseSync(file, { readOnly: true });
            try { const r = db.prepare("SELECT body FROM compare WHERE qid = ?").get(id) as { body: string } | undefined; if (r) return send(res, 200, r.body); } finally { db.close(); }
          }
          const py = path.join(courseDir(c), "review", `${id}.compare.json`);
          return fs.existsSync(py) ? send(res, 200, fs.readFileSync(py)) : send(res, 404);
        }
        if (what === "original" && id && ID.test(id) && (side === "paper" || side === "ms")) {
          const m = /^mark=(\d+):([-\d.]+),([-\d.]+),([-\d.]+),([-\d.]+)$/.exec(url.search.slice(1));
          const got = originalPng(c, id, side, m ? { page: Number(m[1]), box: [m[2], m[3], m[4], m[5]].map(Number) } : null);
          return got ? send(res, 200, got.png, "image/png", got.markY !== null ? { "x-mark-y": String(Math.round(got.markY)) } : {}) : send(res, 404);
        }
        return send(res, 404);
      }
      let file = path.join(ROOT, p);
      const q = /^\/courses\/([a-z0-9-]+)\/review\/site\/q\/(.+)$/.exec(p);       // (the new export over Python's)
      if (q && fs.existsSync(exportOf(q[1]!, q[2]!))) {
        const qid = /^([a-z0-9_]+)\.json$/.exec(q[2]!)?.[1];
        if (qid) return send(res, 200, JSON.stringify(forReview(q[1]!, qid)));
        file = exportOf(q[1]!, q[2]!);
      }
      const real = fs.existsSync(file) ? fs.realpathSync(file) : null;
      if (!real || !SERVED.some((d) => real.startsWith(d)) || !fs.statSync(real).isFile()) return send(res, 404);
      return send(res, 200, fs.readFileSync(real), TYPES[path.extname(real)] ?? "application/octet-stream");
    } catch (e) {
      return send(res, 500, (e as Error).message, "text/plain");
    }
  });
}

export function serve(port = 8770): Promise<void> {
  const server = createServer();
  return new Promise((resolve) => server.listen(port, "127.0.0.1", () => {
    process.stdout.write(`serving on http://127.0.0.1:${port}/tools/devsite/review.html\n`);
    server.on("close", resolve);
  }));
}
