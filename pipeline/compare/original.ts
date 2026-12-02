import type { Box } from "../core/geom.ts";
import type { FrameIR } from "../assemble/ir.ts";
import type { ExportFrame } from "../assemble/exported.ts";
import { framePlanes, SCALE, type RegionPlanes } from "../render/layers.ts";
import type { SourceName } from "../core/course.ts";
import type { QuestionContext } from "../run/context.ts";
import type { Plane } from "../look/ink.ts";

type Walked = { id?: string; cells?: { children?: Walked[] }[]; children?: Walked[] };
/** page coordinates, null for a region with none: what the original shows, however the converted frame came out */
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
