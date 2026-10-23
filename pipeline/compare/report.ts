// The comparison's report (stage2-output 5.7): a question's frames as drawn against their prints, failures only.
//   checker(chromium) -> the stamp of what makes a comparison: this code and what it imports (the checks, the ink
//     primitives, the planes by replay, the site's core), the comparison's page, the site's fonts, MuPDF's and
//     Chromium's versions; a report made with another is stale
//   compareQuestion(ctx, meta, pngs, stamps) -> CompareReport: {digest, checker, frames: {key: checks}, objects: {n, cleared}}
// A frame's drawn planes are its clip of its column's capture; its printed ones are made by replay when a check
// first wants them. A frame printed in the face the site draws (a house paper) has its words checked by the area rule.

import fs from "node:fs";
import path from "node:path";
import { fileStamp, moduleStamp, stamp } from "../core/stamp.ts";
import { ROOT } from "../core/root.ts";
import { metrics } from "../core/site.ts";
import { crop, type Plane } from "../look/ink.ts";
import { MUPDF_VERSION } from "../pdf/mupdf.ts";
import { SCALE } from "../render/layers.ts";
import type { QuestionContext } from "../run/context.ts";
import { claimSide, styleOf } from "../structure/region.ts";
import type { DrawMeta } from "./browser.ts";
import { checkFrame, schemeFills, type FrameInput, type FrameReport, type WorkObject } from "./frame.ts";
import { printedPlanes, type ExportFrame } from "./original.ts";
import { planes } from "./planes.ts";

export interface CompareReport { digest: string | null; checker: string; frames: Record<string, Omit<FrameReport, "objects">>; objects: { n: number; cleared: number } }

export function checker(chromium: string): string {
  const fonts = fs.readdirSync(path.join(ROOT, "site", "fonts")).filter((f) => /\.(woff2|json)$/.test(f)).sort().map((f) => fileStamp(path.join(ROOT, "site", "fonts", f)));
  return stamp(moduleStamp(new URL("./report.ts", import.meta.url).href), fileStamp(path.join(ROOT, "tools", "devsite", "pieces.html")), ...fonts, MUPDF_VERSION, chromium).slice(0, 16);
}

type Json = Record<string, unknown>;

export function compareQuestion(ctx: QuestionContext, meta: DrawMeta, pngs: Uint8Array[], stamps: { digest: string | null; checker: string }, onWord?: FrameInput["onWord"]): CompareReport {
  const dir = path.join(ctx.course.path.export, "q");
  const q = JSON.parse(fs.readFileSync(path.join(dir, `${ctx.id}.json`), "utf8")) as Json & { pieces: Record<string, ExportFrame>; ms?: Record<string, ExportFrame>; ms_head?: ExportFrame; style: { size: number }; ms_style?: { size: number } };
  const work = JSON.parse(fs.readFileSync(path.join(dir, `${ctx.id}.work.json`), "utf8")) as { objects: Record<string, WorkObject> };
  const columns = pngs.map((b) => (b.length ? planes(b) : null)), out: CompareReport = { digest: stamps.digest, checker: stamps.checker, frames: {}, objects: { n: 0, cleared: 0 } };
  const reg = metrics("Regular"), A = reg.ascent / reg.upem, D = -reg.descent / reg.upem;
  let fills: Map<string, string> | null = null;
  for (const fm of meta.frames) {
    const [sideKey, key] = fm.key.split("/") as [string, string], side = sideKey === "paper" ? "paper" : "ms";
    const frame = side === "paper" ? q.pieces[key] : key === "head" ? q.ms_head : q.ms?.[key];
    const col = columns[fm.column];
    if (!frame || !col) continue;
    const s = ctx.node(`side:${side}`, () => claimSide(ctx, side)), style = (side === "paper" ? q.style : q.ms_style)!, m = ctx.measures(s.doc);
    const clip = fm.clip.map((v) => v * SCALE) as [number, number, number, number], at: [number, number, number, number] = [clip[0], clip[1], clip[0] + clip[2], clip[1] + clip[3]];
    const drawn: { graphics: Plane; text: Plane } = { graphics: crop(col.graphics, at), text: crop(col.text, at) };
    if (side === "ms") fills ??= schemeFills(q as never);
    const rep = checkFrame({
      key: fm.key, frame: frame as never, style: style as never, sameFace: m.profile.body.family === "house", scale: style.size / styleOf(m).size,
      drawn, printed: () => printedPlanes(ctx, s, key, frame, { text: true, lines: true }) as { text: Plane; lines: Plane },
      objects: fm.objects as never, work: work.objects,
      glyph: (page, k) => { const g = ctx.page(s.doc, page).glyphs, sz = g.size[k]!; return { box: [g.a0[k]!, g.y[k]! - A * sz, g.a1[k]!, g.y[k]! + D * sz], size: sz }; },
      ...(side === "ms" && fills ? { slotFill: fills } : {}), ...(onWord ? { onWord } : {}),
    });
    const { objects, ...checks } = rep;
    out.frames[fm.key] = checks;
    out.objects.n += objects.n; out.objects.cleared += objects.cleared;
  }
  return out;
}
