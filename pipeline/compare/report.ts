// The comparison's report (docs/converter/6_checks.md, "The comparison"): a question's frames as drawn against their
// prints, failures only.
//   checker(chromium) -> the stamp of what makes a comparison: this code and what it imports (the checks, the ink
//     primitives, the planes by replay, the site's core), the comparison's page, the site's fonts, MuPDF's and
//     Chromium's versions; a report made with another is stale
//   compareQuestion(ctx, meta, pngs, stamps, hooks?) -> CompareReport: {digest, checker, frames: {key: checks}, objects: {n, cleared}}
// A frame's drawn planes are its clip of its column's capture; its printed ones are made by replay when a check
// first wants them, from what the question writer kept in the work file (each region's selections, each letter's box
// and face, each side's body): no structure and no page model here. A frame printed in the face the site draws (a
// house paper) has its words checked by the area rule. Its text is laid out with its formulas' typeset boxes, from the
// question's maths cache, as the site lays it out.

import fs from "node:fs";
import path from "node:path";
import { fileStamp, moduleStamp, stamp } from "../core/stamp.ts";
import { ROOT } from "../core/root.ts";
import { crop, type Plane } from "../look/ink.ts";
import { MUPDF_VERSION } from "../pdf/mupdf.ts";
import { FOOT, SCALE } from "../render/layers.ts";
import type { QuestionContext } from "../run/context.ts";
import { fontStamps, type DrawMeta } from "./browser.ts";
import { checkFrame, schemeFills, type FrameInput, type FrameReport, type WorkFormula, type WorkObject } from "./frame.ts";
import { printedExtents, printedPlanes, type ExportFrame } from "./original.ts";
import type { RegionPlanes } from "../render/layers.ts";
import type { SourceName } from "../core/course.ts";
import { planes } from "./planes.ts";
import { printedInks, type Ink } from "../look/formula.ts";
import { SOURCES_FILE } from "../text/design.ts";
import { addMaths, clearMaths } from "../../site/js/core/maths.js";
import { walk, type Obj } from "../../site/js/core/frame.js";

export interface CompareReport { digest: string | null; checker: string; frames: Record<string, Omit<FrameReport, "objects">>; objects: { n: number; cleared: number } }

export function checker(chromium: string): string {
  return stamp(moduleStamp(new URL("./report.ts", import.meta.url).href), fileStamp(path.join(ROOT, "tools", "devsite", "pieces.html")), ...fontStamps(), fileStamp(SOURCES_FILE), MUPDF_VERSION, chromium).slice(0, 16);
}

type Json = Record<string, unknown>;

/** how deep a frame's print runs (frame coordinates): its foot, or its last region's objects' print below it (a re-set
 *  frame shorter than its print: what moved up from below its foot is still in the printed planes) */
function depthOf(frame: ExportFrame, work: Record<string, WorkObject>): number {
  const ext = printedExtents(frame as never, work as never), k = frame.source.length - 1, e = ext[k], r = frame.source[k];
  return e && r ? Math.max(frame.h, e[3] - r.at[1] + r.dy + FOOT) : frame.h;
}

/** a frame's formulas' printed inks, made together when the first is asked for (each page run once for them all), each
 *  kept: the comparison asks for one in its look and again in its rows */
function frameInks(ctx: QuestionContext, doc: SourceName, frame: ExportFrame, work: Record<string, WorkObject>): (pf: WorkFormula) => Ink {
  let inks: Map<WorkFormula, Ink> | null = null;
  const printed = (fs: readonly WorkFormula[]) => printedInks(ctx, doc, fs.map((f) => ({ ...f, box: f.box as never, baseline: f.base })));
  return (pf) => {
    if (!inks) {
      const fs = [...walk((frame as { objects?: (Obj & { id?: string })[] }).objects)].flatMap(([o]) => (o.id ? work[o.id]?.formulas ?? [] : []));
      const made = printed(fs);
      inks = new Map(fs.map((f, i) => [f, made[i]!]));
    }
    let ink = inks.get(pf);
    if (!ink) inks.set(pf, (ink = printed([pf])[0]!));
    return ink;
  };
}

export function compareQuestion(ctx: QuestionContext, meta: DrawMeta, pngs: Uint8Array[], stamps: { digest: string | null; checker: string }, hooks: Pick<FrameInput, "onWord" | "onCollision" | "onLines" | "onPicture"> = {}): CompareReport {
  const dir = path.join(ctx.course.path.export, "q");
  const q = JSON.parse(fs.readFileSync(path.join(dir, `${ctx.id}.json`), "utf8")) as Json & { pieces: Record<string, ExportFrame>; ms?: Record<string, ExportFrame>; ms_head?: ExportFrame; style: { size: number }; ms_style?: { size: number } };
  const work = JSON.parse(fs.readFileSync(path.join(dir, `${ctx.id}.work.json`), "utf8")) as { objects: Record<string, WorkObject>; planes: Record<string, RegionPlanes[]>; face: Record<string, { house: boolean; size: number }>;
    columns?: Record<string, [number, number][]>; reset?: Record<string, { rebroken: string[] }> };
  clearMaths();                                       // (its formulas as the site sets them: the layout measures each by
  addMaths(q.maths as never);                         //  its typeset box, as drawn, not its printed placeholder)
  const columns = pngs.map((b) => (b.length ? planes(b) : null)), out: CompareReport = { digest: stamps.digest, checker: stamps.checker, frames: {}, objects: { n: 0, cleared: 0 } };
  const source = q.source as { paper: string; ms?: string };
  let fills: Map<string, string> | null = null;
  for (const fm of meta.frames) {
    const [sideKey, key] = fm.key.split("/") as [string, string], side = sideKey === "paper" ? "paper" : "ms";
    const frame = side === "paper" ? q.pieces[key] : key === "head" ? q.ms_head : q.ms?.[key];
    const col = columns[fm.column], face = work.face[side], doc = (side === "paper" ? source.paper : source.ms) as SourceName | undefined;
    if (!frame || !col || !face || !doc) continue;
    const style = (side === "paper" ? q.style : q.ms_style)!;
    const clip = fm.clip.map((v) => v * SCALE) as [number, number, number, number], at: [number, number, number, number] = [clip[0], clip[1], clip[0] + clip[2], clip[1] + clip[3] + FOOT * SCALE];   // (as the print: FOOT past its foot)
    const drawn = { graphics: crop(col.graphics, at), text: crop(col.text, at), formulas: crop(col.formulas, at) };
    if (side === "ms") fills ??= schemeFills(q as never);
    const rep = checkFrame({
      key: fm.key, frame: frame as never, style: style as never, sameFace: face.house,
      ...(work.reset?.[side]?.rebroken.length ? { rebroken: new Set(work.reset[side]!.rebroken) } : {}),
      drawn, printed: () => printedPlanes(ctx, doc, frame, work.planes[fm.key] ?? [], { text: true, lines: true }, depthOf(frame, work.objects)) as { text: Plane; lines: Plane; head: Plane },
      objects: fm.objects as never, work: work.objects, ...(fm.maths ? { maths: fm.maths } : {}),
      formulaInk: frameInks(ctx, doc, frame, work.objects),
      ...(side === "ms" && fills ? { slotFill: fills } : {}), ...(work.columns?.[fm.key] ? { columns: work.columns[fm.key] } : {}), ...hooks,
    });
    const { objects, ...checks } = rep;
    out.frames[fm.key] = checks;
    out.objects.n += objects.n; out.objects.cleared += objects.cleared;
  }
  return out;
}
