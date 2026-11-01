// A frame's printed planes for the comparison (docs/converter/6_checks.md, "How it runs"): what the exported frame was
// converted from, by replay (render/layers.ts), of what render/selections.ts chose.
//   printedExtents(frame, workObjects) -> per region, its objects' printed boxes' union (the review's original crop, the
//     printed planes' depth)
//   printedPlanes(ctx, doc, frame, selections, want, depth?) -> { text?, lines?, head? }   (frame: the export's, with its
//     `source`; depth: how far its last region printed, past the frame's foot where it is re-set shorter; head: the lines
//     printed just above its top, layers.ts')

import type { Box } from "../core/geom.ts";
import type { FrameIR, RegionIR } from "../assemble/ir.ts";
import { framePlanes, SCALE, type RegionPlanes } from "../render/layers.ts";
import type { SourceName } from "../core/course.ts";
import type { QuestionContext } from "../run/context.ts";
import type { Plane } from "../look/ink.ts";

export interface ExportFrame { w: number; h: number; x0?: number; source: RegionIR[] }

type Walked = { id?: string; cells?: { children?: Walked[] }[]; children?: Walked[] };
/** per region of an exported frame, its objects' printed boxes' union (page coordinates; null where it has none): what
 *  the original shows of it, however the converted frame came out (a re-set one shorter than its print; its marks past
 *  its width) */
export function printedExtents(frame: { objects?: readonly Walked[]; source: readonly unknown[] }, work: Readonly<Record<string, { box?: readonly number[]; region?: number }>>): (Box | null)[] {
  const out: (Box | null)[] = frame.source.map(() => null);
  const walk = (os: readonly Walked[]): void => {
    for (const o of os) {
      const w = o.id ? work[o.id] : undefined, b = w?.box, k = w?.region ?? 0;
      if (b && k < out.length) { const e = out[k]; out[k] = e ? [Math.min(e[0], b[0]!), Math.min(e[1], b[1]!), Math.max(e[2], b[2]!), Math.max(e[3], b[3]!)] : [b[0]!, b[1]!, b[2]!, b[3]!]; }
      for (const c of o.cells ?? []) walk(c.children ?? []);
      walk(o.children ?? []);
    }
  };
  walk(frame.objects ?? []);
  return out;
}

export function printedPlanes(ctx: QuestionContext, doc: SourceName, frame: ExportFrame, selections: readonly RegionPlanes[], want: { text?: boolean; lines?: boolean }, depth = frame.h): { text?: Plane; lines?: Plane; head?: Plane } {
  const ir = { side: "paper", key: "", regions: frame.source, w: frame.w, h: Math.max(frame.h, depth), ...(frame.x0 !== undefined ? { x0: frame.x0 } : {}), objects: [] } as FrameIR;
  return framePlanes(ctx.pdf(doc), ir, selections, want, SCALE);
}
