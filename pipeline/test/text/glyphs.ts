// Synthetic page glyphs for the text tests: as the page model would hold them (a0, a1, across as read.ts sets them),
// boxes as Python's tests made them (0.75 em over the baseline, 0.25 under), widths from sqa-font's when not given.
import fs from "node:fs";
import path from "node:path";
import { ROOT } from "../../core/root.ts";
import type { Glyphs, PageModel } from "../../pdf/page.ts";
import { buildLines, buildRows } from "../../text/rows.ts";

const metrics = JSON.parse(fs.readFileSync(path.join(ROOT, "site", "fonts", "metrics.json"), "utf8")).Regular as { adv: Record<string, number>; upem: number };
export const width = (c: string, sz: number) => ((metrics.adv[c] ?? 500) / metrics.upem) * sz;

/** Python's word(): glyphs set one after another from x */
export function word(text: string, x: number, o: Partial<Spec> = {}): Spec[] {
  const out: Spec[] = [];
  for (const c of text) { const w = width(c, o.sz ?? 11); out.push({ ...o, c, x, y: o.y ?? 100, sz: o.sz ?? 11, w }); x += w; }
  return out;
}

export interface Spec { c: string; x: number; y: number; sz?: number; w?: number; dir?: number; font?: number; sy?: number }

export function page(specs: Spec[]): PageModel {
  const n = specs.length;
  const g: Glyphs = {
    n, c: specs.map((s) => s.c), font: Uint16Array.from(specs, (s) => s.font ?? 0), size: Float64Array.from(specs, (s) => s.sz ?? 10), sy: Float32Array.from(specs, (s) => s.sy ?? 1),
    bold: new Uint8Array(n), italic: new Uint8Array(n), slant: new Uint8Array(n), color: new Uint32Array(n), dir: Uint16Array.from(specs, (s) => s.dir ?? 0),
    x: Float64Array.from(specs, (s) => s.x), y: Float64Array.from(specs, (s) => s.y), box: new Float64Array(4 * n), ink: new Float64Array(4 * n),
    a0: new Float64Array(n), a1: new Float64Array(n), across: new Float64Array(n), seq: new Int32Array(n), last: new Int32Array(n), raw: Int32Array.from(specs, (_, i) => i),
    op: new Int32Array(n), ring: new Int32Array(n).fill(-1), outline: new Int32Array(n).fill(-1), px: new Float64Array(n).fill(NaN),
    py: new Float64Array(n).fill(NaN), cls: new Uint32Array(n),
  };
  specs.forEach((s, k) => {
    const sz = s.sz ?? 10, w = s.w ?? 0.5 * sz;
    if ((s.dir ?? 0) === 0) {
      g.box.set([s.x, s.y - 0.75 * sz, s.x + w, s.y + 0.25 * sz], 4 * k);
      g.a0[k] = s.x; g.a1[k] = s.x + w; g.across[k] = s.y;
    } else {                                     // (turned a quarter: up the page, dir (0, -1))
      g.box.set([s.x - 0.8 * sz, s.y - w, s.x + 0.2 * sz, s.y], 4 * k);
      g.a0[k] = -s.y; g.a1[k] = -s.y + w; g.across[k] = s.x;
    }
  });
  const empty = { n: 0 } as never;
  let rows: ReturnType<typeof buildRows> | undefined, lines: ReturnType<typeof buildLines> | undefined;
  const pg = { doc: "test", index: 0, w: 600, h: 800, glyphs: g, drawings: empty, pictures: empty, paintOuts: empty, rulesRead: [],
    rows: () => (rows ??= buildRows(pg)), lines: () => (lines ??= buildLines(pg)) } as unknown as PageModel;
  return pg;
}
