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
//                                       converted frames (review.py's question_png), each region grown to all its
//                                       objects printed (the work file's printed boxes); a place outlined (X-Mark-Y:
//                                       its top in px)
//   POST /api/review/<course>           a verdict, JSON {key: "<id>:<paper|ms|labels>", status: ok | wrong | "", note}:
//                                       recorded in courses/<course>/review.json under "question" with the side's
//                                       current digest, the file written whole (the server its only writer)
//   GET /api/outlines/<course>          the characters drawn as outlines or printed as pictures, read (pdf/outlinereads.ts):
//                                       per source with any, each cluster's place, em, picture (where one) and characters
//                                       (reading, rival, score, box) and what
//                                       the user accepted of it ({chars} or null); read the first time, then cached
//   GET /api/outline-image/<course>/<source>/<page>?box=x0,y0,x1,y1   that part of the page as PNG, OUTLINE_SCALE px a pt
//   POST /api/outlines/<course>         JSON {source, key, chars: [one per shape, "" for none] | null, reject?: reason}:
//                                       the cluster's reading accepted with those characters, into
//                                       courses/<course>/outlines.json, which the page model reads (a convert after);
//                                       or rejected, with the reason, into review.json under "outlines" (status wrong,
//                                       its acceptance gone); chars null and no reject: neither any longer

import fs from "node:fs";
import http from "node:http";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";
import * as mupdf from "mupdf";
import { encodePng } from "../core/png.ts";
import { ROOT } from "../core/root.ts";
import { release } from "../pdf/mupdf.ts";
import { sideDigest } from "../run/review.ts";
import { loadCourse, type Course, type SourceName } from "../core/course.ts";
import { buildNames, type NameTable } from "../pdf/names.ts";
import { loadDoc } from "../pdf/page.ts";
import { accept, acceptedOutlines, documentOutlines, outlineKey, writeAccepted, type ReadCluster } from "../pdf/outlinereads.ts";
import { printedExtents } from "../compare/original.ts";
import { Snapshot } from "./regress.ts";

export const SCALE = 2, GAP = 6, EDGE = 1.0;   // px per pt; pt between a paper's pieces; pt either side of a scheme's frames
export const OUTLINE_SCALE = 6, OUTLINE_PAD = 4;   // px per pt an outline cluster is drawn at; pt round it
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

type Frame = { w: number; h: number; x0?: number; source: { doc: string; page: number; at: [number, number]; dy: number; rect?: [number, number, number, number] }[] };

/** the original of a question's side, framed and stacked as the converted one is, each region grown to all it printed
 *  (its objects' printed boxes, from the work file: a re-set frame shorter than its print, the marks past its width, a
 *  last line's subscripts) -> PNG and the mark's top, or null */
export function originalPng(c: string, id: string, side: "paper" | "ms", mark: { page: number; box: number[] } | null): { png: Buffer; markY: number | null } | null {
  const q = questionOf(c, id) as { pieces?: Record<string, Frame>; ms?: Record<string, Frame>; ms_head?: Frame; parts?: { label: string }[] } | null;
  const pieces = q ? (side === "paper" ? q.pieces : q.ms) : null;
  if (!q || !pieces || !Object.keys(pieces).length) return null;
  const order = ["stem", "q", ...(q.parts ?? []).map((p) => p.label)], rank = (k: string) => (order.includes(k) ? order.indexOf(k) : order.length);
  const frames = Object.keys(pieces).filter((k) => !(pieces[k] as { same?: string }).same).sort((a, b) => rank(a) - rank(b) || (a < b ? -1 : 1)).map((k) => pieces[k]!);   // (merged parts: their piece's)
  if (side === "ms" && q.ms_head) frames.unshift(q.ms_head);
  const wf = exportOf(c, `${id}.work.json`), work = (fs.existsSync(wf) ? JSON.parse(fs.readFileSync(wf, "utf8")).objects : {}) as Record<string, { box?: number[]; region?: number }>;
  const gap = side === "ms" ? 0 : GAP, edge = side === "ms" ? EDGE : 0;
  const laid = frames.map((f) => {                    // (each region's clip, page coordinates: the frame's, grown to its print;
    const x0 = Math.min(0, f.x0 ?? 0) - edge, ext = printedExtents(f as never, work);   //  its place in the block, frame
    const clips = f.source.map((s, k) => {                                               //  coordinates, after the one before)
      const bottom = k + 1 < f.source.length ? f.source[k + 1]!.dy : f.h, e = ext[k], b = [s.at[0] + x0, s.at[1], s.at[0] + f.w + edge, s.at[1] + bottom - s.dy];
      const grown = e ? [Math.min(b[0]!, e[0] - EDGE), Math.min(b[1]!, e[1] - EDGE), Math.max(b[2]!, e[2] + EDGE), Math.max(b[3]!, e[3] + EDGE)] : b;
      return s.rect ? [Math.max(grown[0]!, s.rect[0] - EDGE), grown[1]!, Math.min(grown[2]!, s.rect[2] + EDGE), grown[3]!] : grown;   // (across, within its region:
    });                                                                                   //  a right column's question from its column, not the page's edge)
    const L = Math.min(...clips.map((b, k) => b[0]! - f.source[k]!.at[0])), R = Math.max(...clips.map((b, k) => b[2]! - f.source[k]!.at[0]));
    const lift = clips[0]![1]! - f.source[0]!.at[1], tops: number[] = [];
    let below = 0;
    clips.forEach((b, k) => { const t = Math.max(below, f.source[k]!.dy + b[1]! - f.source[k]!.at[1] - lift); tops.push(t); below = t + b[3]! - b[1]!; });
    return { f, clips, tops, L, R, h: below };
  });
  const left = Math.min(...laid.map((l) => l.L));
  const docs = new Map<string, mupdf.Document>(), blocks: { rgb: Uint8Array; w: number; h: number; x: number; y: number }[] = [];
  let y = 0, markY: number | null = null;
  try {
    for (const { f, clips, tops, L, R, h: fh } of laid) {
      const W = Math.ceil((R - L) * SCALE), H = Math.ceil(fh * SCALE), rgb = new Uint8Array(W * H * 3).fill(255);
      f.source.forEach((s, k) => {
        const clip = clips[k]!, m = /^(.+)_(\d{4})_(paper|ms)$/.exec(s.doc);
        if (!m || clip[3]! <= clip[1]!) return;
        let doc = docs.get(s.doc);
        if (!doc) docs.set(s.doc, (doc = mupdf.Document.openDocument(fs.readFileSync(path.join(courseDir(c), "papers", m[1]!, `${m[2]}_${m[3]}.pdf`)), "application/pdf")));
        const w = Math.ceil((clip[2]! - clip[0]!) * SCALE), h = Math.ceil((clip[3]! - clip[1]!) * SCALE), x0 = Math.round((clip[0]! - s.at[0] - L) * SCALE), y0 = Math.round(tops[k]! * SCALE);
        const pg = doc.loadPage(s.page), pix = new mupdf.Pixmap(mupdf.ColorSpace.DeviceRGB, [0, 0, w, h], false);
        pix.clear(255);
        const dev = new mupdf.DrawDevice([SCALE, 0, 0, SCALE, -clip[0]! * SCALE, -clip[1]! * SCALE], pix);
        try {
          pg.run(dev, mupdf.Matrix.identity); dev.close();
          const px = pix.getPixels(), n = pix.getNumberOfComponents();
          for (let r = 0; r < h && y0 + r < H; r++) for (let x = 0; x < w && x0 + x < W; x++) {
            const o = 3 * ((y0 + r) * W + x0 + x), i = n * (r * w + x);
            for (let ch = 0; ch < 3; ch++) rgb[o + ch] = Math.min(rgb[o + ch]!, px[i + ch]!);
          }
          if (mark && mark.page === s.page && mark.box[0]! < clip[2]! && clip[0]! < mark.box[2]! && mark.box[1]! < clip[3]! && clip[1]! < mark.box[3]!) {
            const bx = [mark.box[0]! - 2.5, mark.box[1]! - 2.5, mark.box[2]! + 2.5, mark.box[3]! + 2.5].map((v, i) => (v - clip[i % 2]!) * SCALE + (i % 2 ? y0 : x0));
            const t = Math.round(1.2 * SCALE), put = (px2: number, py: number) => { if (px2 >= 0 && py >= 0 && px2 < W && py < H) rgb.set([217, 26, 26], 3 * (Math.round(py) * W + Math.round(px2))); };
            for (let d = 0; d < t; d++) {
              for (let x = bx[0]!; x <= bx[2]!; x++) { put(x, bx[1]! + d); put(x, bx[3]! - d); }
              for (let yy = bx[1]!; yy <= bx[3]!; yy++) { put(bx[0]! + d, yy); put(bx[2]! - d, yy); }
            }
            markY = (y + tops[k]! + mark.box[1]! - clip[1]!) * SCALE;
          }
        } finally { release(dev, pix, pg); }
      });
      blocks.push({ rgb, w: W, h: H, x: Math.round((L - left) * SCALE), y: Math.round(y * SCALE) });
      y += fh + gap;
    }
  } finally { for (const d of docs.values()) release(d); }
  const W = Math.max(...blocks.map((b) => b.x + b.w)), H = Math.max(...blocks.map((b) => b.y + b.h)), out = new Uint8Array(W * H * 3).fill(255);
  for (const b of blocks) for (let r = 0; r < b.h; r++) for (let x = 0; x < b.w; x++) for (let ch = 0; ch < 3; ch++) {   // (the darker where frames meet)
    const i = 3 * ((b.y + r) * W + b.x + x) + ch;
    out[i] = Math.min(out[i]!, b.rgb[3 * (r * b.w + x) + ch]!);
  }
  return { png: encodePng(W, H, out), markY };
}

const courses = new Map<string, { course: Course; names: NameTable; reads: Map<string, ReadCluster[]> }>();
/** a course's outline readings, by source (each read once a server, its disk cache after) */
function outlineReads(c: string): { course: Course; reads: Map<string, ReadCluster[]> } {
  let k = courses.get(c);
  if (!k) {
    const course = loadCourse(c), names = buildNames(course), reads = new Map<string, ReadCluster[]>();
    for (const src of course.sources()) {
      const found = documentOutlines(loadDoc(course, src, names));
      if (found.length) reads.set(src, found);
    }
    courses.set(c, (k = { course, names, reads }));
  }
  return k;
}

export function outlineList(c: string, file = path.join(courseDir(c), "review.json")): unknown {
  const { course, reads } = outlineReads(c), accepted = acceptedOutlines(course);
  const rejected = ((readJson(file) as { outlines?: Record<string, Verdict> } | null)?.outlines) ?? {};
  return [...reads].map(([source, cls]) => ({ source, clusters: cls.map((cl) => {
    const key = outlineKey(cl.page, cl.box);
    return { key, page: cl.page, box: cl.box, em: cl.em, ...(cl.picture !== undefined ? { picture: cl.picture } : {}), chars: cl.chars.map((r) => ({ c: r.c, rival: r.rival, score: r.score, box: r.box })),
      accepted: accepted[source]?.[key] ?? null, rejected: rejected[`${source}:${key}`] ?? null };
  }) }));
}

export function recordOutline(c: string, file: string, body: unknown): void {
  const b = body as { source?: unknown; key?: unknown; chars?: unknown; reject?: unknown };
  const source = String(b.source ?? ""), key = String(b.key ?? ""), { course, reads } = outlineReads(c);
  const cl = reads.get(source)?.find((x) => outlineKey(x.page, x.box) === key);
  if (!cl) throw new Error("no such cluster");
  const accepted = acceptedOutlines(course), reject = b.reject === undefined ? null : String(b.reject).slice(0, 500);
  if (b.chars === null || reject !== null) delete accepted[source]?.[key];
  else {
    if (!Array.isArray(b.chars) || b.chars.length !== cl.chars.length || !b.chars.every((x) => typeof x === "string" && [...x].length <= 2)) throw new Error("one character a shape");
    (accepted[source] ??= {})[key] = { ...accept(cl, b.chars as string[]), when: stamp() };
  }
  writeAccepted(course, accepted);
  const data = (readJson(file) as { outlines?: Record<string, Verdict> } | null) ?? {}, entries = (data.outlines ??= {});   // (a rejection:
  if (reject !== null) entries[`${source}:${key}`] = { status: "wrong", note: reject, when: stamp() };                            //  a verdict)
  else delete entries[`${source}:${key}`];
  if (!Object.keys(entries).length) delete data.outlines;
  writeReview(file, data);
}

/** a part of a page as PNG */
export function regionPng(c: string, source: string, page: number, box: number[]): Buffer {
  const course = loadCourse(c), doc = mupdf.Document.openDocument(fs.readFileSync(course.pdf(source as SourceName)), "application/pdf");
  const clip = [box[0]! - OUTLINE_PAD, box[1]! - OUTLINE_PAD, box[2]! + OUTLINE_PAD, box[3]! + OUTLINE_PAD], k = OUTLINE_SCALE;
  const w = Math.ceil((clip[2]! - clip[0]!) * k), h = Math.ceil((clip[3]! - clip[1]!) * k);
  const pg = doc.loadPage(page), pix = new mupdf.Pixmap(mupdf.ColorSpace.DeviceRGB, [0, 0, w, h], false);
  pix.clear(255);
  const dev = new mupdf.DrawDevice([k, 0, 0, k, -clip[0]! * k, -clip[1]! * k], pix);
  try {
    pg.run(dev, mupdf.Matrix.identity); dev.close();
    const px = pix.getPixels(), n = pix.getNumberOfComponents(), rgb = new Uint8Array(w * h * 3);
    for (let i = 0; i < w * h; i++) for (let ch = 0; ch < 3; ch++) rgb[3 * i + ch] = px[n * i + ch]!;
    return encodePng(w, h, rgb);
  } finally { release(dev, pix, pg, doc); }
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
  writeReview(file, data);
}

/** review.json written whole (the server its only writer) */
function writeReview(file: string, data: unknown): void {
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
        if (parts[0] !== "api" || (parts[1] !== "review" && parts[1] !== "outlines") || !c || !NAME.test(c) || !fs.existsSync(courseDir(c))) return send(res, 404);
        if ((req.headers["content-type"] ?? "").split(";")[0]!.trim() !== "application/json") return send(res, 415);   // (another site's page cannot post JSON unasked)
        const chunks: Buffer[] = [];
        req.on("data", (d: Buffer) => chunks.push(d));
        req.on("end", () => {
          try {
            const body = JSON.parse(Buffer.concat(chunks).toString("utf8"));
            if (parts[1] === "outlines") recordOutline(c, reviewFile(c), body); else recordVerdict(c, reviewFile(c), body);
            send(res, 204);
          }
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
        if (what === "outlines") return send(res, 200, JSON.stringify(outlineList(c, reviewFile(c))));
        if (what === "outline-image" && id && /^[a-z0-9_]+$/.test(id) && side && /^\d+$/.test(side)) {
          const box = /^box=([-\d.]+),([-\d.]+),([-\d.]+),([-\d.]+)$/.exec(url.search.slice(1));
          return box ? send(res, 200, regionPng(c, id, Number(side), box.slice(1).map(Number)), "image/png") : send(res, 400);
        }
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
