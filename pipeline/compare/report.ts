import fs from "node:fs";
import path from "node:path";
import { DATA, fileStamp, moduleStamp, stamp } from "../core/stamp.ts";
import { ROOT } from "../core/root.ts";
import { crop, type Plane } from "../look/ink.ts";
import { MUPDF_VERSION } from "../pdf/mupdf.ts";
import { FOOT, SCALE } from "../render/layers.ts";
import type { QuestionContext } from "../run/context.ts";
import { fontStamps, type DrawMeta } from "./browser.ts";
import type { FrameInput, FrameReport } from "./checking.ts";
import { checkFrame, schemeFills } from "./frame.ts";
import { paperMarks } from "./edges.ts";
import { printedExtents, printedPlanes } from "./original.ts";
import type { ExportFrame, ExportQuestion, Work, WorkFormula, WorkObject } from "../assemble/exported.ts";
import type { SourceName } from "../core/course.ts";
import { planes } from "./planes.ts";
import { printedInks, type Ink } from "../look/formula.ts";
import { SOURCES_FILE } from "../text/design.ts";
import { addMaths, clearMaths } from "../../site/js/core/maths.js";
import { walk } from "../../site/js/core/frame.js";

interface CompareReport { digest: string | null; checker: string; frames: Record<string, Omit<FrameReport, "objects">>; objects: { n: number; cleared: number } }

// A report made with another checker stamp is stale.
export function checker(chromium: string): string {
  return stamp(moduleStamp(new URL("./report.ts", import.meta.url).href), fileStamp(path.join(ROOT, "tools", "devsite", "pieces.html")), ...fontStamps(), fileStamp(SOURCES_FILE),
    fileStamp(DATA.vocabulary), fileStamp(DATA.chars), MUPDF_VERSION, chromium).slice(0, 16);
}

/** a frame re-set shorter than its print still has what moved up from below its foot in the printed planes */
function depthOf(frame: ExportFrame, work: Record<string, WorkObject>): number {
  const ext = printedExtents(frame, work), k = frame.source.length - 1, e = ext[k], r = frame.source[k];
  return e && r ? Math.max(frame.h, e[3] - r.at[1] + r.dy + FOOT) : frame.h;
}

/** made together on first use, so each page runs once; kept, as the comparison asks for each formula twice */
function frameInks(ctx: QuestionContext, doc: SourceName, frame: ExportFrame, work: Record<string, WorkObject>): (pf: WorkFormula) => Ink {
  let inks: Map<WorkFormula, Ink> | null = null;
  const printed = (fs: readonly WorkFormula[]) => printedInks(ctx, doc, fs.map((f) => ({ ...f, baseline: f.base })));
  return (pf) => {
    if (!inks) {
      const fs = [...walk(frame.objects)].flatMap(([o]) => (o.id ? work[o.id]?.formulas ?? [] : []));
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
  const q = JSON.parse(fs.readFileSync(path.join(dir, `${ctx.id}.json`), "utf8")) as ExportQuestion;
  const work = JSON.parse(fs.readFileSync(path.join(dir, `${ctx.id}.work.json`), "utf8")) as Work;
  // The layout measures each formula by its typeset box, as the site draws it, not its printed placeholder.
  clearMaths();
  addMaths(q.maths);
  const columns = pngs.map((b) => (b.length ? planes(b) : null)), out: CompareReport = { digest: stamps.digest, checker: stamps.checker, frames: {}, objects: { n: 0, cleared: 0 } };
  const source = q.source;
  let fills: Map<string, string> | null = null;
  const marks = paperMarks(q, work);
  for (const fm of meta.frames) {
    const [sideKey, key] = fm.key.split("/") as [string, string], side = sideKey === "paper" ? "paper" : "ms";
    const frame = side === "paper" ? q.pieces[key] : key === "head" ? q.ms_head : q.ms?.[key];
    const col = columns[fm.column], face = work.face[side], doc = (side === "paper" ? source.paper : source.ms) as SourceName | undefined;
    if (!frame || frame.same !== undefined || !col || !face || !doc) continue;
    const style = (side === "paper" ? q.style : q.ms_style)!;
    const clip = fm.clip.map((v) => v * SCALE) as [number, number, number, number], at: [number, number, number, number] = [clip[0], clip[1], clip[0] + clip[2], clip[1] + clip[3] + FOOT * SCALE];
    const drawn = { graphics: crop(col.graphics, at), text: crop(col.text, at), formulas: crop(col.formulas, at) };
    if (side === "ms") fills ??= schemeFills(q);
    const rep = checkFrame({
      key: fm.key, frame, style, sameFace: face.house,
      ...(work.reset?.[side]?.rebroken.length ? { rebroken: new Set(work.reset[side]!.rebroken) } : {}),
      drawn, printed: () => printedPlanes(ctx, doc, frame, work.planes[fm.key] ?? [], { text: true, lines: true }, depthOf(frame, work.objects)) as { text: Plane; lines: Plane; head: Plane },
      objects: fm.objects, work: work.objects, ...(fm.maths ? { maths: fm.maths } : {}),
      formulaInk: frameInks(ctx, doc, frame, work.objects),
      ...(side === "ms" && fills ? { slotFill: fills } : {}), ...(side === "paper" ? { marks } : {}), number: String(source.q),
      ...(work.columns?.[fm.key] ? { columns: work.columns[fm.key] } : {}), ...hooks,
    });
    const { objects, ...checks } = rep;
    out.frames[fm.key] = checks;
    out.objects.n += objects.n; out.objects.cleared += objects.cleared;
  }
  return out;
}
