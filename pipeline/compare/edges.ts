// The frame checks: slots and overruns (docs/converter/6_checks.md, "The comparison"), compare/frame.ts' summary.
// - slots: what a scheme's frame shows in each slot (scheme.js's filled()) against what it printed.
// - overrun: a line drawn past its text's width by DRIFT that meets another object or printed ink.

import type { Section } from "../../site/js/core/layout.js";
import { r2 } from "../core/geom.ts";
import { layout } from "../core/site.ts";
import { count, crop, mask } from "../look/ink.ts";
import { box2, DRIFT, LINE_INK, type Box, type Checking } from "./checking.ts";

const EDGE_TOL = 1.0;               // pt: an object or line drawn further past the frame's edge (and its marks' room) runs off it
const MARKS_ROOM = 8;               // pt: the site's room past a frame for its marks slots, a wider mark's own width (ui.js
                                    // marksRoom: "the marks reach a little past the column")
const SHEET_PAD = 22;               // pt: the site's sheet's margin round that (ui.js sheet()), past which it clips
const meets = (a: readonly number[], b: readonly number[]) => a[0]! < b[2]! && b[0]! < a[2]! && a[1]! < b[3]! && b[1]! < a[3]!;

/** the slots */
export function checkSlots(c: Checking): void {
  const { f, rep, all } = c;
  // slots (a scheme's: what it shows against what it printed; a label in any case, the site's labels being the paper's,
  // an old scheme's "A" for (a) or a modern one's "(c)" for (C))
  const plain = (s: string) => s.replace(/\s/g, "").replace(/^\(|\)$/g, "").replace(/[.•●+]+$/, "").replace(/^\(|\)$/g, "");
  if (f.slotFill) for (const [o] of all) {
    if (o.t !== "slot" || !o.id || !f.work[o.id]?.fill) continue;
    const shown = f.slotFill.get(o.id) ?? "", printedText = f.work[o.id]!.fill!.s ?? "";
    if (o.k === "num" && !shown) continue;              // (a number shown once, in the first frame)
    rep.slots.n++;
    const same = o.k === "label" ? plain(shown).toLowerCase() === plain(printedText).toLowerCase() : plain(shown) === plain(printedText);
    if (!same) rep.slots.bad.push({ id: o.id, box: box2(f.objects[o.id] ?? [o.x ?? 0, o.y ?? 0, o.x ?? 0, o.y ?? 0]), why: `shows "${shown}", printed "${printedText}"` });
  }
}

/** what is drawn past the frame's edge and its marks' room (the site's sheet clips at its margin, SHEET_PAD past that:
 *  what lies further is lost, malformed, though the capture draws it whole: ) */
const pastEdge = (d: number, room: number) => `${r2(d)} pt past the frame's edge${clipped(d, room) ? ", past the sheet's margin: the site cuts it" : ""}`;
const clipped = (d: number, room: number) => d > room + SHEET_PAD;

/** the overrun */
export function checkOverrun(c: Checking): void {
  const { f, A, D, px, P, rep, all } = c;
  let room = MARKS_ROOM;                              // (the marks' room: a wider mark's own, History's "12")
  for (const [o] of all) if (o.t === "slot" && o.k === "marks" && o.id && f.objects[o.id]) room = Math.max(room, f.objects[o.id]![2] - f.frame.w);
  for (const [o] of all) {                            // (an object drawn past the frame's edge; a text's lines below)
    const b = o.id && o.t !== "text" ? f.objects[o.id] : undefined;
    if (b && b[2] > f.frame.w + room + EDGE_TOL) rep.overrun.bad.push({ id: o.id!, box: box2([f.frame.w, b[1], b[2], b[3]]), why: `drawn ${pastEdge(b[2] - f.frame.w, room)}`, ...(clipped(b[2] - f.frame.w, room) ? { malformed: true as const } : {}) });
  }
  // overrun: a line past its text's width that meets something, or past the frame's edge
  for (const [o, ox, oy] of all) {
    if (o.t !== "text" || !o.id || o.rot !== undefined || (o.paras ?? []).some((p) => p.align)) continue;
    rep.overrun.n++;
    const own = f.objects[o.id];
    for (const line of layout.place(o as Section, f.style)) {
      const end = line.x + line.width, sz = layout.lineSize(line.runs.map((r) => r.run), f.style);
      if (ox + end > f.frame.w + room + EDGE_TOL) {
        rep.overrun.bad.push({ id: o.id, box: box2([f.frame.w, oy + line.baseline - A * sz, ox + end, oy + line.baseline + D * sz]), why: `a line runs ${pastEdge(ox + end - f.frame.w, room)}`, ...(clipped(ox + end - f.frame.w, room) ? { malformed: true as const } : {}) });
        continue;
      }
      if (end <= (o.w ?? 0) + DRIFT) continue;
      const over: Box = [ox + (o.w ?? 0), oy + line.baseline - A * sz, ox + end, oy + line.baseline + D * sz];
      const hit = Object.entries(f.objects).some(([id, b]) => id !== o.id && meets(over, b) && !(own && b[0] <= own[0] && b[1] <= own[1] && b[2] >= own[2] && b[3] >= own[3]));   // (not what holds it)
      const ink = count(mask(crop(P().lines, px(over)), LINE_INK)) > 0;
      if (hit || ink) rep.overrun.bad.push({ id: o.id, box: box2(over), why: `a line runs ${r2(end - (o.w ?? 0))} pt past its text's width into ${hit ? "another object" : "printed ink"}` });
    }
  }
}
