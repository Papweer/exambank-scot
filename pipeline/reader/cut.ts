// A document cut at its starts (docs/converter/2_index.md, "The layout reader"): each piece runs from its start to the next
// piece's, page by page.
//   contentLines(ix, page) -> the page's lines, furniture's words apart
//   begins(words, label) -> how many words the label takes at the start of the line, 0 where it isn't there
//   cut(ix, starts, end, area) -> each owner's regions
//   uncut(ix, page, x0, x1, y) -> y moved off any glyph, drawing or picture it would cut
//   footOf(page) -> the content's foot: its bottom, or a closing "[Turn over", "[END OF …" above it
//   BLANK: the text of a page left blank

import { isSpace, strip } from "../core/chars.ts";
import { empty, linesOf, type IxDoc, type IxPage, type IxWord } from "../index/doc.ts";
import type { Region } from "../index/questions.ts";

export interface TextLine { page: number; y: number; x: number; words: IxWord[]; text: string; all: IxWord[]; allText: string }
export interface Start { page: number; y: number; owner: string | null }   // (null: nobody's, a heading)
export interface Area { x: (page: number) => [number, number]; top: (page: number) => number; foot: (page: number) => number }

const THIN = 3;                     // pt: a piece thinner than this is none: "(a) (i)" on one line leaves (a) nothing
const OFF = 0.5;                    // pt: a boundary this far over an item's edge doesn't cut it

export const BLANK = /^\[(PAGE INTENTIONALLY BLANK|BLANK PAGE)\]$/;
const textOf = (ws: readonly IxWord[]) => ws.map((w) => w.text).join(" ").trim();

export function contentLines(ix: IxDoc, page: number): TextLine[] {
  return linesOf(ix.page(page)).map((l) => {
    const words = l.words.filter((w) => !w.furn), of = words.length ? words : l.words;
    return { page, y: Math.min(...of.map((w) => w.box[1])), x: of[0]!.box[0], words, text: textOf(words), all: l.words, allText: textOf(l.words) };
  });
}

export function begins(words: readonly IxWord[], label: string): number {
  const parts = label.split(" ");
  return parts.every((p, i) => { const t = strip(words[i]?.text ?? ""); return t === p || (i === parts.length - 1 && t === `${p}:`); }) ? parts.length : 0;
}

export function footOf(page: IxPage): number {
  const own = page.words.filter((w) => !w.furn), last = Math.max(0, ...own.map((w) => w.box[3]));
  if (BLANK.test(textOf(own))) return page.top;   // (N5 Mathematics 2026's scheme)
  return Math.min(page.bottom, ...page.words.filter((w) => w.furn && w.text.startsWith("[") && w.box[1] > last).map((w) => w.box[1] - THIN));
}

export function uncut(ix: IxDoc, page: number, x0: number, x1: number, y: number): number {
  const pg = ix.doc.page(page), fu = ix.measures.furniture[page]!, items: [number, number][] = [];
  const add = (b: ArrayLike<number>, i: number) => { if (b[4 * i + 2]! > x0 && b[4 * i]! < x1 && b[4 * i + 3]! - b[4 * i + 1]! < pg.h / 2) items.push([b[4 * i + 1]!, b[4 * i + 3]!]); };
  for (let k = 0; k < pg.glyphs.n; k++) if (!fu.glyph[k] && !isSpace(pg.glyphs.c[k]!)) add(pg.glyphs.box, k);
  for (let d = 0; d < pg.drawings.n; d++) if (!fu.drawing[d]) add(pg.drawings.box, d);
  for (let i = 0; i < pg.pictures.n; i++) add(pg.pictures.box, i);
  const seen = new Set<number>();
  for (let at = y; !seen.has(at);) {
    seen.add(at);
    const over = items.find(([a, b]) => a + OFF < at && at < b - OFF);
    if (!over) return at;
    at = (over[0] + over[1]) / 2 > at ? over[0] - OFF : over[1] + OFF;
  }
  return y;
}

export function cut(ix: IxDoc, starts: readonly Start[], end: { page: number; y: number }, area: Area): Map<string, Region[]> {
  const runs = starts.filter((s, i) => !i || s.owner !== starts[i - 1]!.owner), out = new Map<string, Region[]>();
  runs.forEach((s, i) => {
    if (s.owner === null) return;
    const next = runs[i + 1] ?? end, own = out.get(s.owner) ?? out.set(s.owner, []).get(s.owner)!;
    for (let page = s.page; page <= next.page; page++) {
      const [x0, x1] = area.x(page), y0 = page === s.page ? s.y : area.top(page), y1 = Math.min(area.foot(page), page === next.page ? next.y : Infinity);
      const rect: Region["rect"] = [x0, y0, x1, y1];
      if (y1 - y0 > THIN && (page === s.page || !empty(ix, page, rect, ix.kind === "paper"))) own.push({ page, rect });
    }
  });
  return out;
}
