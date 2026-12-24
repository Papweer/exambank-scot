// The development server (docs/converter/run_and_tools.md, "The development server"): the review page, the rendering
// core it draws with and the course data it reads, localhost only. Never part of the public site.
//   node pipeline/run/cli.ts serve [--port 8770]     then http://127.0.0.1:8770/tools/devsite/review.html
// Serves, read only, site/, tools/devsite/ and courses/ (realpath-guarded under the repository); a course's
// development export at /export/<c>/q/… (its pipeline/export/q/), a question with its slots' printed text joined from
// its work file, as the page draws slots as printed.
//   GET /                               the review page
//   GET /api/courses                    every course with a review list, where its sides stand: [{id, name, sides, ok,
//                                       wrong, cleared, open, changed, malformed}]
//   GET /api/questions/<course>         {items: its review list (the todo rows), each side with its verdict's state:
//                                       "holds" when the side shows what the verdict judged (its digest) and no
//                                       kind of reason it did not see (its kinds), else "changed", which also leads
//                                       the side's reasons; verdicts: review.json's}
//   GET /api/original/<course>/<id>/<paper|ms>[?mark=<page>:<x0>,<y0>,<x1>,<y1>]   the question's original as PNG:
//                                       each frame's regions rendered by MuPDF at SCALE, stacked as the page stacks the
//                                       converted frames, each region grown to all its
//                                       objects printed (the work file's printed boxes); a place outlined (X-Mark-Y:
//                                       its top in px)
//   GET /api/original/<course>/<id>/<paper|ms>?diff   the original and the comparison's capture of the converted side
//                                       over each other, frame by frame, at the capture's scale (X-Scale): ink in both
//                                       dark, in the original only red, in the converted only blue; 404 where no capture
//                                       of the export and work file now on disk
//   POST /api/review/<course>           a verdict, JSON {key: "<id>:<paper|ms|labels>", status: ok | wrong | "", note, digest,
//                                       kinds (the side's as the page drew it)}:
//                                       recorded in courses/<course>/review.json under "question" with the digest
//                                       and kinds the page sent (else the side's current ones), the file written
//                                       whole (the server its only writer)
//   GET /api/outlines/<course>          the characters drawn as outlines or printed as pictures, read (pdf/outlinereads.ts)
//                                       on a thread of its own (tools/outlineread.ts): 202 {done, total} while it reads,
//                                       asked again until 200: per source with any, each cluster's place, em, picture
//                                       (where one) and characters (reading, rival, score, box) and what the user
//                                       accepted of it ({chars} or null)
//   GET /api/outline-image/<course>/<source>/<page>?box=x0,y0,x1,y1   that part of the page as PNG, OUTLINE_SCALE px a pt
//   GET /api/pages/<course>             the papers with an index file
//   GET /api/pages/<course>/<paper>/<paper|ms>   its pages' sizes in pt, the regions read again (tools/regions.ts)
//   GET /api/pages/<course>/<paper>/<paper|ms>/<page>   the page as PNG, every region drawn over it
//   POST /api/outlines/<course>         JSON {source, key, chars: [one per shape, "" for none] | null, reject?: reason}:
//                                       the cluster's reading accepted with those characters, into
//                                       courses/<course>/outlines.json, which the page model reads (a convert after);
//                                       or rejected, with the reason, into review.json under "outlines" (status wrong,
//                                       its acceptance gone); chars null and no reject: neither any longer

import fs from "node:fs";
import http from "node:http";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";
import { setTimeout as delay } from "node:timers/promises";
import { Worker } from "node:worker_threads";
import * as mupdf from "mupdf";
import { encodePng } from "../core/png.ts";
import { ROOT } from "../core/root.ts";
import { release } from "../pdf/mupdf.ts";
import { sideDigest } from "../run/review.ts";
import { loadCourse, type SourceName } from "../core/course.ts";
import { buildNames } from "../pdf/names.ts";
import { loadDoc } from "../pdf/page.ts";
import { accept, acceptedOutlines, outlineKey, references, writeAccepted, type AcceptedCluster, type ReadCluster } from "../pdf/outlinereads.ts";
import type { Reference } from "../pdf/outlines.ts";
import { printedExtents } from "../compare/original.ts";
import { planes } from "../compare/planes.ts";
import type { DrawMeta, FrameMeta } from "../compare/browser.ts";
import type { ExportQuestion, Work } from "../assemble/exported.ts";
import { compareKey } from "../run/reports.ts";
import { SCALE as CAPTURE_SCALE } from "../render/layers.ts";
import { drawPage, pageMap, papersOf, pixmapPng, type PageMap } from "./regions.ts";

export const SCALE = 2, GAP = 6, EDGE = 1.0;   // px per pt; pt between a paper's pieces; pt either side of a scheme's frames
export const OUTLINE_SCALE = 6, OUTLINE_PAD = 4;   // px per pt an outline cluster is drawn at; pt round it
const OUTLINE_WAIT = 300;   // ms an outlines request waits for its reading before answering how far it has got
const TYPES: Record<string, string> = { ".html": "text/html; charset=utf-8", ".js": "text/javascript", ".mjs": "text/javascript", ".css": "text/css", ".json": "application/json",
  ".svg": "image/svg+xml", ".png": "image/png", ".jpg": "image/jpeg", ".ttf": "font/ttf", ".woff2": "font/woff2", ".pdf": "application/pdf" };
const SERVED = ["site", path.join("tools", "devsite"), "courses"].map((d) => path.join(fs.realpathSync(ROOT), d) + path.sep);
const NAME = /^[a-z0-9-]+$/, ID = /^[a-z0-9_]+$/;

type Json = Record<string, unknown>;
type Verdict = { status: string; note?: string; when?: string; digest?: string; kinds?: string[] };
type Entry = { id: string; todo?: Record<string, { why: string[]; malformed?: string[]; digest?: string; kinds?: string[]; verdict?: string }> } & Json;
type Review = { items: Entry[]; verdicts: Record<string, Verdict> };

type OutlineReads = [source: string, clusters: ReadCluster[]][];
/** how a course's outlines are read, reporting each document read */
type OutlineReader = (c: string, progress: (done: number, total: number) => void) => Promise<OutlineReads>;

interface ServeOptions {
  review?: (course: string) => string;   // (where a course's verdicts go: tests point it elsewhere)
  readOutlines?: OutlineReader;          // (tests stand in for the reading)
}

const courseDir = (c: string) => path.join(ROOT, "courses", c);
const exportOf = (c: string, rest: string) => path.join(courseDir(c), "pipeline", "export", "q", rest);
const readJson = (f: string): unknown => (fs.existsSync(f) ? JSON.parse(fs.readFileSync(f, "utf8")) : null);
const questionOf = (c: string, id: string) => readJson(exportOf(c, `${id}.json`)) as ExportQuestion | null;

/** a question of the new export as the review page reads it: each slot with the text it printed (`_fill`, from the
 *  work file: the page draws slots as printed) */
function forReview(c: string, id: string): Json {
  const q = readJson(exportOf(c, `${id}.json`)) as Json, work = readJson(exportOf(c, `${id}.work.json`)) as Work | null;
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

/** a side's digest now: the review list's, else its export's */
function digestNow(c: string, entry: Entry | undefined, id: string, side: string): string | null {
  if (side !== "paper" && side !== "ms") return null;
  const d = entry?.todo?.[side]?.digest;
  if (d) return d;
  const q = questionOf(c, id);
  return q ? sideDigest(q, side) : null;
}

function questionList(c: string, file: string): Review | null {
  const rows = todos(c);
  if (!rows) return null;
  const items = [...rows.values()];
  const verdicts = ((readJson(file) as { question?: Record<string, Verdict> } | null)?.question) ?? {};
  for (const it of items) for (const [side, t] of Object.entries(it.todo ?? {})) {
    const v = verdicts[`${it.id}:${side}`];
    if (!v) continue;
    const judged = v.digest, now = digestNow(c, it, it.id, side), seen = new Set(v.kinds ?? []);
    const moved = !!(judged && now && judged !== now), fresh = !!v.kinds && (t.kinds ?? []).some((k) => !seen.has(k));   // (a kind of reason
    t.verdict = moved || fresh ? "changed" : "holds";                                                                //  found since it)
    if (t.verdict === "changed") t.why = [moved ? "changed since your verdict" : "a new kind of reason since your verdict", ...t.why];
  }
  return { items, verdicts };
}

/** where a course's paper and scheme sides stand (the page's own tally, tools/devsite/queue.js, keeps it up to date as
 *  verdicts are given): each side in one state, and how many of those still to look at are malformed */
function tally({ items, verdicts }: Review) {
  const t = { sides: 0, ok: 0, wrong: 0, cleared: 0, open: 0, changed: 0, malformed: 0 };
  for (const it of items) for (const [side, s] of Object.entries(it.todo ?? {})) {
    const status = verdicts[`${it.id}:${side}`]?.status, found = s.why.length || s.malformed?.length;
    const state = s.verdict === "changed" ? "changed" : status === "ok" || status === "wrong" ? status : found ? "open" : "cleared";
    t.sides++; t[state]++;
    if ((state === "open" || state === "changed") && s.malformed?.length) t.malformed++;
  }
  return t;
}


/** a frame's place in a stacked side: its block's pixels and corner, its left edge (frame pt), and each region's top in
 *  frame pt and its shift down from frame to block (a region pushed below the one before it, grown to its print) */
interface Block { key: string; rgb: Uint8Array; w: number; h: number; x: number; y: number; L: number; regions: { dy: number; shift: number }[] }

/** the original of a question's side, framed and stacked as the converted one is, each region grown to all it printed
 *  (its objects' printed boxes, from the work file: a re-set frame shorter than its print, the marks past its width, a
 *  last line's subscripts), at s px a pt; also grown to `more`'s box of a frame (frame pt) -> its blocks and the mark's top, or null */
function stackOriginal(c: string, id: string, side: "paper" | "ms", mark: { page: number; box: number[] } | null, S: number,
  more: (key: string) => number[] | null = () => null): { blocks: Block[]; markY: number | null } | null {
  const q = questionOf(c, id);
  const pieces = q ? (side === "paper" ? q.pieces : q.ms) : null;
  if (!q || !pieces || !Object.keys(pieces).length) return null;
  const order = ["stem", "q", ...(q.parts ?? []).map((p) => p.label)], rank = (k: string) => (order.includes(k) ? order.indexOf(k) : order.length);
  const frames = Object.keys(pieces).sort((a, b) => rank(a) - rank(b) || (a < b ? -1 : 1)).flatMap((k) => { const f = pieces[k]!; return f.same === undefined ? [{ key: k, f }] : []; });   // (merged parts: their piece's)
  if (side === "ms" && q.ms_head) frames.unshift({ key: "head", f: q.ms_head });
  const wf = exportOf(c, `${id}.work.json`), work = (fs.existsSync(wf) ? (readJson(wf) as Work).objects : {});
  const gap = side === "ms" ? 0 : GAP, edge = side === "ms" ? EDGE : 0;
  const clipped = frames.map(({ f }) => {            // (each region's clip, page coordinates: the frame's, grown to its print)
    const x0 = Math.min(0, f.x0 ?? 0) - edge, ext = printedExtents(f, work);
    return f.source.map((s, k) => {
      const bottom = k + 1 < f.source.length ? f.source[k + 1]!.dy : f.h, e = ext[k], foot = s.at[1] + bottom - s.dy;   // (down to its region's foot: a frame set taller
      const b = [s.at[0] + x0, s.at[1], s.at[0] + f.w + edge, s.rect ? Math.min(foot, s.rect[3]) : foot];                //  than its print would show the next part's top)
      const grown = e ? [Math.min(b[0]!, e[0] - EDGE), Math.min(b[1]!, e[1] - EDGE), Math.max(b[2]!, e[2] + EDGE), Math.max(b[3]!, e[3] + EDGE)] : b;
      const clip = s.rect ? [Math.max(grown[0]!, s.rect[0] - EDGE), grown[1]!, Math.min(grown[2]!, s.rect[2] + EDGE), grown[3]!] : grown;   // (across, within its region:
      return { clip, own: e ? e[3] + EDGE : -Infinity, page: s.page, doc: s.doc };                                                        //  a right column's question from its column, not the page's edge)
    });
  });
  const stack = clipped.flat();                       // (a region's crop stops where the next one's, grown up to its print, starts on
  for (let k = 0; k + 1 < stack.length; k++) {        //  its page, never above its own print: the band once, in the region whose
    const a = stack[k]!, b = stack[k + 1]!;           //  formula's top it is, AH Mathematics 2019 P1 Q4's numerators)
    if (a.doc === b.doc && a.page === b.page && b.clip[1]! < a.clip[3]! && b.clip[1]! > a.clip[1]!) a.clip[3] = Math.max(b.clip[1]!, a.own);
  }
  const laid = frames.map(({ key, f }, n) => {        // (its place in the block, frame coordinates, after the one before)
    const clips = clipped[n]!.map((c) => c.clip);
    const extra = more(key);
    const L = Math.min(...clips.map((b, k) => b[0]! - f.source[k]!.at[0]), extra?.[0] ?? Infinity), R = Math.max(...clips.map((b, k) => b[2]! - f.source[k]!.at[0]), extra?.[2] ?? -Infinity);
    const lift = clips[0]![1]! - f.source[0]!.at[1], tops: number[] = [];
    let below = 0;
    clips.forEach((b, k) => { const t = Math.max(below, f.source[k]!.dy + b[1]! - f.source[k]!.at[1] - lift); tops.push(t); below = t + b[3]! - b[1]!; });
    const regions = f.source.map((s, k) => ({ dy: s.dy, shift: tops[k]! - (s.dy + clips[k]![1]! - s.at[1]) }));
    if (extra) below = Math.max(below, extra[3]! + regions.at(-1)!.shift);
    return { key, f, clips, tops, L, R, h: below, regions };
  });
  const left = Math.min(...laid.map((l) => l.L));
  const docs = new Map<string, mupdf.Document>(), blocks: Block[] = [];
  let y = 0, markY: number | null = null;
  try {
    for (const { key, f, clips, tops, L, R, h: fh, regions } of laid) {
      const W = Math.ceil((R - L) * S), H = Math.ceil(fh * S), rgb = new Uint8Array(W * H * 3).fill(255);
      f.source.forEach((s, k) => {
        const clip = clips[k]!, m = /^(.+)_(\d{4})_(paper|ms)$/.exec(s.doc);
        if (!m || clip[3]! <= clip[1]!) return;
        let doc = docs.get(s.doc);
        if (!doc) docs.set(s.doc, (doc = mupdf.Document.openDocument(fs.readFileSync(path.join(courseDir(c), "papers", m[1]!, `${m[2]}_${m[3]}.pdf`)), "application/pdf")));
        const w = Math.ceil((clip[2]! - clip[0]!) * S), h = Math.ceil((clip[3]! - clip[1]!) * S), x0 = Math.round((clip[0]! - s.at[0] - L) * S), y0 = Math.round(tops[k]! * S);
        const pg = doc.loadPage(s.page), pix = new mupdf.Pixmap(mupdf.ColorSpace.DeviceRGB, [0, 0, w, h], false);
        pix.clear(255);
        const dev = new mupdf.DrawDevice([S, 0, 0, S, -clip[0]! * S, -clip[1]! * S], pix);
        try {
          pg.run(dev, mupdf.Matrix.identity); dev.close();
          const px = pix.getPixels(), n = pix.getNumberOfComponents();
          for (let r = 0; r < h && y0 + r < H; r++) for (let x = 0; x < w && x0 + x < W; x++) {
            const o = 3 * ((y0 + r) * W + x0 + x), i = n * (r * w + x);
            for (let ch = 0; ch < 3; ch++) rgb[o + ch] = Math.min(rgb[o + ch]!, px[i + ch]!);
          }
          if (mark && mark.page === s.page && mark.box[0]! < clip[2]! && clip[0]! < mark.box[2]! && mark.box[1]! < clip[3]! && clip[1]! < mark.box[3]!) {
            const bx = [mark.box[0]! - 2.5, mark.box[1]! - 2.5, mark.box[2]! + 2.5, mark.box[3]! + 2.5].map((v, i) => (v - clip[i % 2]!) * S + (i % 2 ? y0 : x0));
            const t = Math.round(1.2 * S), put = (px2: number, py: number) => { if (px2 >= 0 && py >= 0 && px2 < W && py < H) rgb.set([217, 26, 26], 3 * (Math.round(py) * W + Math.round(px2))); };
            for (let d = 0; d < t; d++) {
              for (let x = bx[0]!; x <= bx[2]!; x++) { put(x, bx[1]! + d); put(x, bx[3]! - d); }
              for (let yy = bx[1]!; yy <= bx[3]!; yy++) { put(bx[0]! + d, yy); put(bx[2]! - d, yy); }
            }
            markY = (y + tops[k]! + mark.box[1]! - clip[1]!) * S;
          }
        } finally { release(dev, pix, pg); }
      });
      blocks.push({ key, rgb, w: W, h: H, x: Math.round((L - left) * S), y: Math.round(y * S), L, regions });
      y += fh + gap;
    }
  } finally { for (const d of docs.values()) release(d); }
  return { blocks, markY };
}

/** the blocks as one PNG, the darker where frames meet */
function stacked(blocks: readonly Block[]): Buffer {
  const W = Math.max(...blocks.map((b) => b.x + b.w)), H = Math.max(...blocks.map((b) => b.y + b.h)), out = new Uint8Array(W * H * 3).fill(255);
  for (const b of blocks) for (let r = 0; r < b.h; r++) for (let x = 0; x < b.w; x++) for (let ch = 0; ch < 3; ch++) {
    const i = 3 * ((b.y + r) * W + b.x + x) + ch;
    out[i] = Math.min(out[i]!, b.rgb[3 * (r * b.w + x) + ch]!);
  }
  return encodePng(W, H, out);
}

/** the original of a question's side at SCALE (stackOriginal's) -> PNG and the mark's top, or null */
function originalPng(c: string, id: string, side: "paper" | "ms", mark: { page: number; box: number[] } | null): { png: Buffer; markY: number | null } | null {
  const got = stackOriginal(c, id, side, mark, SCALE);
  return got && { png: stacked(got.blocks), markY: got.markY };
}

/** the comparison's capture of a question where it drew the export and work file on disk now (its compare key): each
 *  frame's place in its column, and each column's ink (255 less its darkest plane), or null */
function captured(c: string, id: string): { frames: Map<string, FrameMeta>; columns: { w: number; h: number; ink: Uint8Array }[] } | null {
  const at = path.join(loadCourse(c).path.captures, id), file = path.join(courseDir(c), "pipeline", "reports.sqlite");
  if (!fs.existsSync(`${at}.json`) || !fs.existsSync(file)) return null;
  const meta = JSON.parse(fs.readFileSync(`${at}.json`, "utf8")) as DrawMeta & { key?: string };
  const db = new DatabaseSync(file, { readOnly: true });
  let digest: string | null;
  try { digest = (db.prepare("SELECT digest FROM report WHERE qid = ? AND stage = 'export'").get(id) as { digest: string | null } | undefined)?.digest ?? null; } finally { db.close(); }
  if (!digest || meta.key !== compareKey(digest, exportOf(c, `${id}.work.json`))) return null;
  const columns = meta.columns.map((_, k) => {
    const png = fs.readFileSync(`${at}-${k}.png`);
    if (!png.length) return { w: 0, h: 0, ink: new Uint8Array(0) };
    const { w, h, graphics, text, formulas } = planes(png), ink = new Uint8Array(w * h);
    for (let i = 0; i < ink.length; i++) ink[i] = 255 - Math.min(graphics.data[i]!, text.data[i]!, formulas.data[i]!);
    return { w, h, ink };
  });
  return { frames: new Map(meta.frames.map((f) => [f.key, f])), columns };
}

/** the original and the converted side over each other, at the capture's scale: ink in both dark, in the original only
 *  red, in the converted only blue (each pixel by how dark each is: an edge a fraction of a pixel off is a pale fringe)
 *  -> PNG and its scale, or null (no capture of the export now) */
export function diffPng(c: string, id: string, side: "paper" | "ms"): { png: Buffer; scale: number } | null {
  const drawn = captured(c, id);
  if (!drawn) return null;
  const S = CAPTURE_SCALE, frameOf = (key: string) => drawn.frames.get(`${side}/${key}`);
  const got = stackOriginal(c, id, side, null, S, (key) => {   // (the frame's rows as the converted drew them, its column's
    const f = frameOf(key), col = f && drawn.columns[f.column];   //  width across: a frame is alone in its rows, and what
    return f && col ? [-f.origin[0]!, f.clip[1]! - f.origin[1]!, col.w / S - f.origin[0]!, f.clip[1]! + f.clip[3]! - f.origin[1]!] : null;   //  it draws past its
  });                                                                                                                                         //  width, its marks, too)
  if (!got) return null;
  for (const b of got.blocks) {
    const conv = new Uint8Array(b.w * b.h), f = frameOf(b.key), col = f && drawn.columns[f.column];
    if (f && col?.w) {
      const ox = Math.round(-(f.origin[0]! + b.L) * S);
      for (let r = Math.round(f.clip[1]! * S); r < Math.min(col.h, Math.round((f.clip[1]! + f.clip[3]!) * S)); r++) {
        const fy = r / S - f.origin[1]!, region = b.regions.findLast((g) => g.dy <= fy) ?? b.regions[0]!, y = r + Math.round((region.shift - f.origin[1]!) * S);
        if (y < 0 || y >= b.h) continue;
        for (let x = 0; x < col.w; x++) { const bx = x + ox; if (bx >= 0 && bx < b.w) conv[y * b.w + bx] = col.ink[r * col.w + x]!; }
      }
    }
    for (let i = 0; i < conv.length; i++) {
      const o = 3 * i, orig = 255 - Math.min(b.rgb[o]!, b.rgb[o + 1]!, b.rgb[o + 2]!), cv = conv[i]!;
      b.rgb[o] = 255 - cv; b.rgb[o + 1] = 255 - Math.max(orig, cv); b.rgb[o + 2] = 255 - orig;
    }
  }
  return { png: stacked(got.blocks), scale: S };
}

/** a course's outlines read on a thread of its own: the server goes on answering, and the thread takes the documents
 *  with it when it ends */
const readOnThread: OutlineReader = (c, progress) => new Promise((resolve, reject) => {
  const worker = new Worker(new URL("./outlineread.ts", import.meta.url), { workerData: c });
  worker.on("message", (m: { done: number; total: number } | { reads: OutlineReads }) => { if ("reads" in m) resolve(m.reads); else progress(m.done, m.total); });
  worker.on("error", reject);
  worker.on("exit", () => reject(new Error("the outline reader stopped")));   // (after its reads: nothing)
});

/** a reading under way or waiting to be asked for */
interface OutlineJob { done: number; total: number; finished: Promise<void>; reads?: OutlineReads; error?: string }
/** a course's latest reading, which what is accepted of it is judged against; a typed character's references, by source */
interface OutlinesRead { clusters: Map<string, ReadCluster[]>; refs: Map<string, Reference[]> }

function outlineList(c: string, file: string, clusters: Map<string, ReadCluster[]>): unknown {
  const accepted = acceptedOutlines(loadCourse(c));
  const rejected = ((readJson(file) as { outlines?: Record<string, Verdict> } | null)?.outlines) ?? {};
  return [...clusters].map(([source, cls]) => ({ source, clusters: cls.map((cl) => {
    const key = outlineKey(cl.page, cl.box), had = accepted[source]?.[key];
    return { key, page: cl.page, box: cl.box, em: cl.em, ...(cl.picture !== undefined ? { picture: cl.picture } : {}), chars: cl.chars.map((r) => ({ c: r.c, rival: r.rival, score: r.score, box: r.box })),
      accepted: had && readAs(had, cl) ? had : null, rejected: rejected[`${source}:${key}`] ?? null };
  }) }));
}

/** an acceptance still on the shapes read at its place: its picture, and each character on a shape's box and drawings
 *  (the reading changed under it: listed again to judge, as the page model skips it where its items moved, atPlace) */
function readAs(a: AcceptedCluster, cl: ReadCluster): boolean {
  return a.picture === cl.picture && a.chars.every((ch) => cl.chars.some((r) => r.drawings.join() === ch.drawings.join() && r.box.every((v, i) => Math.abs(v - ch.box[i]!) < 0.05)));
}

function recordOutline(c: string, file: string, read: OutlinesRead | undefined, body: unknown): void {
  const b = body as { source?: unknown; key?: unknown; chars?: unknown; reject?: unknown };
  const source = String(b.source ?? ""), key = String(b.key ?? ""), course = loadCourse(c);
  const cl = read?.clusters.get(source)?.find((x) => outlineKey(x.page, x.box) === key);
  if (!read || !cl) throw new Error("no such cluster");
  const accepted = acceptedOutlines(course), reject = b.reject === undefined ? null : String(b.reject).slice(0, 500);
  if (b.chars === null || reject !== null) delete accepted[source]?.[key];
  else {
    if (!Array.isArray(b.chars) || b.chars.length !== cl.chars.length || !b.chars.every((x) => typeof x === "string" && [...x].length <= 2)) throw new Error("one character a shape");
    const docRefs = () => read.refs.get(source) ?? read.refs.set(source, references(loadDoc(course, source, buildNames(course)))).get(source)!;   // (a typed character
    (accepted[source] ??= {})[key] = { ...accept(cl, b.chars as string[], docRefs), when: stamp() };                                                //  placed by them)
  }
  writeAccepted(course, accepted);
  const data = (readJson(file) as { outlines?: Record<string, Verdict> } | null) ?? {}, entries = (data.outlines ??= {});   // (a rejection:
  if (reject !== null) entries[`${source}:${key}`] = { status: "wrong", note: reject, when: stamp() };                            //  a verdict)
  else delete entries[`${source}:${key}`];
  if (!Object.keys(entries).length) delete data.outlines;
  writeReview(file, data);
}

/** a part of a page as PNG */
function regionPng(c: string, source: string, page: number, box: number[]): Buffer {
  const course = loadCourse(c), doc = mupdf.Document.openDocument(fs.readFileSync(course.pdf(source as SourceName)), "application/pdf");
  const clip = [box[0]! - OUTLINE_PAD, box[1]! - OUTLINE_PAD, box[2]! + OUTLINE_PAD, box[3]! + OUTLINE_PAD], k = OUTLINE_SCALE;
  const w = Math.ceil((clip[2]! - clip[0]!) * k), h = Math.ceil((clip[3]! - clip[1]!) * k);
  const pg = doc.loadPage(page), pix = new mupdf.Pixmap(mupdf.ColorSpace.DeviceRGB, [0, 0, w, h], false);
  pix.clear(255);
  const dev = new mupdf.DrawDevice([k, 0, 0, k, -clip[0]! * k, -clip[1]! * k], pix);
  try {
    pg.run(dev, mupdf.Matrix.identity); dev.close();
    return pixmapPng(pix);
  } finally { release(dev, pix, pg, doc); }
}

/** a JSON value with its keys sorted */
const sorted = (v: unknown): unknown => (Array.isArray(v) ? v.map(sorted) : v && typeof v === "object" ? Object.fromEntries(Object.keys(v).sort().map((k) => [k, sorted((v as Json)[k])])) : v);
const stamp = () => { const d = new Date(), p = (n: number) => String(n).padStart(2, "0"); return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}`; };

function recordVerdict(c: string, file: string, body: unknown): void {
  const b = body as { key?: unknown; status?: unknown; note?: unknown; digest?: unknown; kinds?: unknown };
  const key = String(b.key ?? ""), status = String(b.status ?? "");
  if (!["ok", "wrong", ""].includes(status) || !/^[a-z0-9_-]+:(paper|ms|labels)$/.test(key)) throw new Error("bad verdict");
  const data = (readJson(file) as { question?: Record<string, Verdict> } | null) ?? {}, entries = (data.question ??= {});
  if (status) {
    const [id, side] = key.split(":") as [string, string];   // (what the page drew and showed: the server's may have moved since)
    const digest = typeof b.digest === "string" && /^[0-9a-f]{16}$/.test(b.digest) ? b.digest : digestNow(c, todos(c)?.get(id), id, side);
    const kinds = Array.isArray(b.kinds) && b.kinds.every((k) => typeof k === "string" && /^[0-9a-f]{6}$/.test(k)) ? (b.kinds as string[]) : todos(c)?.get(id)?.todo?.[side]?.kinds;
    entries[key] = { status, note: String(b.note ?? "").slice(0, 500), when: stamp(), ...(digest ? { digest } : {}), ...(kinds ? { kinds } : {}) };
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
  const reviewFile = opts.review ?? ((c: string) => path.join(courseDir(c), "review.json")), readOutlines = opts.readOutlines ?? readOnThread;
  const jobs = new Map<string, OutlineJob>(), read = new Map<string, OutlinesRead>();
  let mapped: { key: string; map: PageMap | null } = { key: "", map: null };   // (the side whose pages were last asked for)
  const send = (res: http.ServerResponse, code: number, body: string | Buffer = "", type = "application/json", more: Record<string, string> = {}) => {
    res.writeHead(code, { "content-type": type, "cache-control": "no-store", "content-length": Buffer.byteLength(body), ...more });
    res.end(body);
  };
  const startReading = (c: string): OutlineJob => {
    const job: OutlineJob = { done: 0, total: 0, finished: Promise.resolve() };
    job.finished = readOutlines(c, (done, total) => Object.assign(job, { done, total })).then((reads) => { job.reads = reads; }, (e: Error) => { job.error = e.message; });
    jobs.set(c, job);
    return job;
  };
  /** the course's outlines, read now each time they are asked for (a page's first request; those after it, until the
   *  reading is done, say how far it has got): what the reads depend on changes under a running server */
  const outlines = async (c: string, res: http.ServerResponse) => {
    const job = jobs.get(c) ?? startReading(c);
    await Promise.race([job.finished, delay(OUTLINE_WAIT)]);
    if (!job.reads && job.error === undefined) return send(res, 202, JSON.stringify({ done: job.done, total: job.total }));
    jobs.delete(c);
    if (job.error !== undefined) return send(res, 500, job.error, "text/plain");
    const clusters = new Map(job.reads);
    read.set(c, { clusters, refs: new Map() });
    return send(res, 200, JSON.stringify(outlineList(c, reviewFile(c), clusters)));
  };
  return http.createServer((req, res) => {
    try {
      const url = new URL(req.url ?? "/", "http://localhost"), p = decodeURIComponent(url.pathname), parts = p.split("/").filter(Boolean);
      if (req.method === "POST") {
        const c = parts[2];
        if (parts[0] !== "api" || (parts[1] !== "review" && parts[1] !== "outlines") || !c || !NAME.test(c) || !fs.existsSync(courseDir(c))) return send(res, 404);
        if ((req.headers["content-type"] ?? "").split(";")[0]!.trim() !== "application/json") return send(res, 415);   // (another site's page cannot post JSON unasked)
        const chunks: Buffer[] = [];
        req.on("data", (d: Buffer) => chunks.push(d));
        req.on("end", () => {
          try {
            const body = JSON.parse(Buffer.concat(chunks).toString("utf8"));
            if (parts[1] === "outlines") recordOutline(c, reviewFile(c), read.get(c), body); else recordVerdict(c, reviewFile(c), body);
            send(res, 204);
          }
          catch (e) { send(res, 400, (e as Error).message, "text/plain"); }
        });
        return;
      }
      if (p === "/") return send(res, 302, "", "text/plain", { location: "/tools/devsite/review.html" });
      if (parts[0] === "api") {
        const [, what, c, id, side] = parts;
        if (what === "courses") {
          const out = fs.readdirSync(path.join(ROOT, "courses")).sort().flatMap((x) => {
            const list = fs.existsSync(path.join(courseDir(x), "course.json")) ? questionList(x, reviewFile(x)) : null;
            return list ? [{ id: x, name: (readJson(path.join(courseDir(x), "course.json")) as { name: string }).name, ...tally(list) }] : [];
          });
          return send(res, 200, JSON.stringify(out));
        }
        if (!c || !NAME.test(c) || !fs.existsSync(courseDir(c))) return send(res, 404);
        if (what === "questions") { const l = questionList(c, reviewFile(c)); return l ? send(res, 200, JSON.stringify(l)) : send(res, 404); }
        if (what === "outlines") { outlines(c, res).catch((e: Error) => send(res, 500, e.message, "text/plain")); return; }
        if (what === "outline-image" && id && /^[a-z0-9_]+$/.test(id) && side && /^\d+$/.test(side)) {
          const box = /^box=([-\d.]+),([-\d.]+),([-\d.]+),([-\d.]+)$/.exec(url.search.slice(1));
          return box ? send(res, 200, regionPng(c, id, Number(side), box.slice(1).map(Number)), "image/png") : send(res, 400);
        }
        if (what === "pages" && !id) return send(res, 200, JSON.stringify(papersOf(loadCourse(c))));
        if (what === "pages" && id && ID.test(id) && (side === "paper" || side === "ms")) {
          const key = `${c}/${id}/${side}`, page = parts[5];
          if (page === undefined || mapped.key !== key) { const course = loadCourse(c); mapped = { key, map: pageMap(course, id, side, buildNames(course)) }; }
          if (!mapped.map) return send(res, 404);
          if (page === undefined) return send(res, 200, JSON.stringify(mapped.map.sizes));
          return /^\d+$/.test(page) && mapped.map.sizes[Number(page)] ? send(res, 200, drawPage(mapped.map, Number(page)), "image/png") : send(res, 404);
        }
        if (what === "original" && id && ID.test(id) && (side === "paper" || side === "ms")) {
          if (url.search === "?diff") {
            const got = diffPng(c, id, side);
            return got ? send(res, 200, got.png, "image/png", { "x-scale": String(got.scale) }) : send(res, 404, "no comparison of this export: compare it first", "text/plain");
          }
          const m = /^mark=(\d+):([-\d.]+),([-\d.]+),([-\d.]+),([-\d.]+)$/.exec(url.search.slice(1));
          const got = originalPng(c, id, side, m ? { page: Number(m[1]), box: [m[2], m[3], m[4], m[5]].map(Number) } : null);
          return got ? send(res, 200, got.png, "image/png", got.markY !== null ? { "x-mark-y": String(Math.round(got.markY)) } : {}) : send(res, 404);
        }
        return send(res, 404);
      }
      let file = path.join(ROOT, p);
      const q = /^\/export\/([a-z0-9-]+)\/q\/(.+)$/.exec(p);                         // (a course's development export)
      if (q) {
        if (!fs.existsSync(exportOf(q[1]!, q[2]!))) return send(res, 404);
        const qid = /^([a-z0-9_]+)\.json$/.exec(q[2]!)?.[1];
        if (qid) return send(res, 200, JSON.stringify(forReview(q[1]!, qid)));
        file = exportOf(q[1]!, q[2]!);
      }
      const real = fs.existsSync(file) ? fs.realpathSync(file) : null;
      if (!real || !SERVED.some((d) => real.startsWith(d)) || !fs.statSync(real).isFile()) return send(res, 404);
      return send(res, 200, fs.readFileSync(real), TYPES[path.extname(real)] ?? "application/octet-stream");
    } catch (e) {
      return send(res, e instanceof URIError ? 400 : 500, (e as Error).message, "text/plain");
    }
  });
}

export function serve(port = 8770): Promise<void> {
  const server = createServer();
  return new Promise((resolve) => server.listen(port, "127.0.0.1", () => {
    process.stdout.write(`serving on http://127.0.0.1:${port}/\n`);
    server.on("close", resolve);
  }));
}
