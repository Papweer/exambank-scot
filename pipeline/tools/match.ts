// Python's page items paired with the page model's, for the tools that compare them (pagediff, measuresdiff; until
// stage 5).
//   matchGlyphs(page, python) -> per Python glyph: ours and how it was found (Found): by character and origin within
//     TOL, then by origin alone (another character), then by character and x with y within 0.5 (a glyph placed by its
//     ink); ours: −1 for none
//   pythonNumbers(doc, page) -> per raw op: Python's drawing number (get_drawings skipped paths with no lines or
//     curves), −1; and per number its op
//   matchDrawings(doc, page, python) -> per Python drawing: ours (by number and box, then by number alone), −1

import type { DocModel, PageModel } from "../pdf/page.ts";
import { Cmd, Op } from "../pdf/trace.ts";

export const TOL = 0.02;
export const Found = { NONE: 0, SAME: 1, CHAR: 2, Y: 3 } as const;
const near = (a: number, b: number) => Math.abs(a - b) <= TOL;

export function matchGlyphs(pg: PageModel, py: readonly { c: string; x: number; y: number }[]): { ours: Int32Array; how: Uint8Array } {
  const g = pg.glyphs, used = new Uint8Array(g.n), ours = new Int32Array(py.length).fill(-1), how = new Uint8Array(py.length);
  const cells = new Map<string, number[]>(), cell = (x: number, y: number) => `${Math.round(x * 20)},${Math.round(y * 20)}`;
  for (let k = 0; k < g.n; k++) { const c = cell(g.x[k]!, g.y[k]!); (cells.get(c) ?? cells.set(c, []).get(c)!).push(k); }
  const candidates = (p: { x: number; y: number }) => {
    const out: number[] = [], cx = Math.round(p.x * 20), cy = Math.round(p.y * 20);
    for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) out.push(...(cells.get(`${cx + i},${cy + j}`) ?? []));
    return out.sort((a, b) => a - b).filter((k) => !used[k] && near(g.x[k]!, p.x) && near(g.y[k]!, p.y));
  };
  const left: number[] = [];
  py.forEach((p, j) => {
    const k = candidates(p).find((k) => g.c[k] === p.c);
    if (k === undefined) { left.push(j); return; }
    used[k] = 1; ours[j] = k; how[j] = Found.SAME;
  });
  for (const j of left) {
    const p = py[j]!, k = candidates(p)[0];
    if (k !== undefined) { used[k] = 1; ours[j] = k; how[j] = Found.CHAR; continue; }
    for (let m = 0; m < g.n; m++) {
      if (!used[m] && g.c[m] === p.c && near(g.x[m]!, p.x) && Math.abs(g.y[m]! - p.y) <= 0.5) { used[m] = 1; ours[j] = m; how[j] = Found.Y; break; }
    }
  }
  return { ours, how };
}

export function pythonNumbers(doc: DocModel, pg: PageModel): { number: Int32Array; opOf: Map<number, number> } {
  const raw = doc.raw.pages[pg.index]!, ops = raw.ops, number = new Int32Array(ops.n).fill(-1), opOf = new Map<number, number>();
  for (let op = 0, n = 0; op < ops.n; op++) {
    if (ops.seq[op]! < 0) continue;
    const k = ops.kind[op]!;
    if (k === Op.FILL_PATH || k === Op.STROKE_PATH) {
      let drawn = false;
      for (let c = ops.first[op]!, end = c + ops.count[op]!; c < end && !drawn; c++) drawn = raw.paths.cmd[c] === Cmd.LINE || raw.paths.cmd[c] === Cmd.CURVE;
      if (!drawn) continue;
    }
    opOf.set(n, op);
    number[op] = n++;
  }
  return { number, opOf };
}

export function matchDrawings(doc: DocModel, pg: PageModel, py: readonly { sq: number; r: number[] }[]): { ours: Int32Array; exact: Uint8Array } {
  const d = pg.drawings, { number } = pythonNumbers(doc, pg), used = new Uint8Array(d.n);
  const ours = new Int32Array(py.length).fill(-1), exact = new Uint8Array(py.length);
  const bySeq = new Map<number, number[]>();
  for (let i = 0; i < d.n; i++) { const s = number[d.op[i]!]!; (bySeq.get(s) ?? bySeq.set(s, []).get(s)!).push(i); }
  py.forEach((p, j) => {
    const list = (bySeq.get(p.sq) ?? []).filter((i) => !used[i]);
    let i = list.find((i) => p.r.every((v, q) => near(d.box[4 * i + q]!, v)));
    if (i !== undefined) exact[j] = 1;
    else i = list[0];
    if (i === undefined) return;
    used[i] = 1; ours[j] = i;
  });
  return { ours, exact };
}
