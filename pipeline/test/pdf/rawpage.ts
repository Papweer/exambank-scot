// A raw page of path ops for the reading's tests (pdf/trace.ts's RawDoc, one page): each op a path's commands.
//   page(specs, windows?) -> RawDoc

import { type RawDoc, type RawPage } from "../../pdf/trace.ts";

export type Spec = { kind: number; cmds: [number, ...number[]][]; colour?: number; window?: number; width?: number };

/** a raw page of path ops, identity ctm; windows: [NO_CLIP, ...extra] */
export function page(specs: Spec[], windows: number[][] = []): RawDoc {
  const n = specs.length, cmd: number[] = [], pts: number[] = [], first: number[] = [], count: number[] = [], pt: number[] = [];
  for (const s of specs) {
    first.push(cmd.length); pt.push(pts.length);
    for (const [c, ...xy] of s.cmds) { cmd.push(c); pts.push(...xy); }
    count.push(cmd.length - first[first.length - 1]!);
  }
  const p: RawPage = {
    box: Float64Array.from([0, 0, 600, 800]),
    ops: { n, kind: Uint8Array.from(specs.map((s) => s.kind)), seq: Int32Array.from(specs.map((_, i) => i)),
      window: Int32Array.from(specs.map((s) => s.window ?? 0)), alpha: new Float32Array(n).fill(1), galpha: new Float32Array(n).fill(1),
      within: new Uint8Array(n), colour: Int32Array.from(specs.map((s) => s.colour ?? 0)),
      ctm: Float32Array.from(specs.flatMap(() => [1, 0, 0, 1, 0, 0])), first: Int32Array.from(first), count: Int32Array.from(count),
      pt: Int32Array.from(pt), extra: Float32Array.from(specs.flatMap((s) => [s.width ?? 1, 0, 0, 0])) },
    glyphs: { n: 0, op: new Int32Array(), kind: new Int32Array(), font: new Int32Array(), ucs: new Int32Array(), trm: new Float32Array(), flags: new Uint8Array() },
    paths: { cmd: Uint8Array.from(cmd), pts: Float32Array.from(pts) },
    pictures: { n: 0, op: new Int32Array(), kind: new Uint8Array(), box: new Float64Array(), px: new Int32Array(), masked: new Uint8Array() },
    windows: Float64Array.from([-Infinity, -Infinity, Infinity, Infinity, ...windows.flat()]),
  };
  return { version: 2, mupdf: "", hash: "", fonts: { n: 0, name: [], flags: new Uint8Array(), asc: new Float32Array() },
    kinds: { n: 0, font: new Int32Array(), gid: new Int32Array(), adv: new Float32Array(), ink: new Float32Array(), key: new BigUint64Array(), outline: [] },
    pages: [p], notes: [] };
}
