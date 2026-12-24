// What a paper's index file holds of its printed pages (docs/converter/2_index.md, "Checking the regions"): the text it
// leaves out and the header rows some questions lack, found from the pages, not from the regions.
//   heldBoxes(file, side) -> HeldBox[]: every region the converter takes from the side's document, with what holds it
//   unheld(ix, boxes) -> Line[]: the printed lines, furniture apart, with words no box holds
//   headerRows(ms, file) -> HeaderRow[]: a line that opens the table on page after page, and the questions that start
//     on those pages without it: `lacking` hold it nowhere, `late` only on a page they run on to

import type { Box } from "../core/geom.ts";
import { leftOut } from "./columns.ts";
import { linesOf, type IxDoc, type IxWord } from "./doc.ts";
import { specOf } from "./spec.ts";
import type { IndexFile } from "./write.ts";

export type Side = "paper" | "ms";
export interface HeldBox { page: number; rect: Box; q: string; key: string; kind: "piece" | "head" | "shared" }
export interface Line { page: number; box: Box; text: string }
export interface HeaderRow { text: string; pages: number[]; lacking: string[]; late: string[] }

const HEADER_PAGES = 2;             // a header row opens the table on this many pages or more ...
const HEADER_SHARE = 1 / 3;         // ... and this share of those with a header band (a row carried over opens fewer)

const holds = (b: { page: number; rect: Box }, page: number, x: number, y: number) =>
  b.page === page && b.rect[0] <= x && x <= b.rect[2] && b.rect[1] <= y && y <= b.rect[3];
const boxOfWords = (ws: readonly IxWord[]): Box => [Math.min(...ws.map((w) => w.box[0])), Math.min(...ws.map((w) => w.box[1])), Math.max(...ws.map((w) => w.box[2])), Math.max(...ws.map((w) => w.box[3]))];
const content = (ws: readonly IxWord[]) => ws.filter((w) => !w.furn);

export function heldBoxes(file: IndexFile, side: Side): HeldBox[] {
  const out: HeldBox[] = [], put = (rs: readonly { page: number; rect: Box }[], q: string, key: string, kind: HeldBox["kind"]) => { for (const r of rs) out.push({ page: r.page, rect: r.rect, q, key, kind }); };
  for (const e of file.questions) {
    const spec = specOf(file, e.part, e.q), q = `p${e.part}_q${e.q}`;
    for (const p of side === "paper" ? spec.pieces : spec.msPieces) if (!p.key.startsWith("principle:")) put(p.regions, q, p.key, "piece");
    if (side === "paper") put(e.answer_area ?? [], "", "answer space", "shared");
    else if (spec.head) put([spec.head], q, "head", "head");
  }
  if (side === "ms") for (const t of file.principles ?? []) put(t.regions, "", `principle ${t.n}`, "shared");
  return out;
}

export function unheld(ix: IxDoc, boxes: readonly HeldBox[]): Line[] {
  const { kept } = leftOut(ix, ix.kind === "ms" ? ix.series.scheme_columns?.leave_out ?? [] : []), out: Line[] = [];
  for (let page = 0; page < ix.pages; page++) {
    const here = boxes.filter((b) => b.page === page), k = kept(page);
    for (const l of linesOf(ix.page(page))) {
      const lost = content(l.words).filter((w) => {
        const x = (w.box[0] + w.box[2]) / 2, y = (w.box[1] + w.box[3]) / 2;
        return !here.some((b) => holds(b, page, x, y)) && !(k && k.y[0] <= y && y <= k.y[1] && (x < k.x[0] || x > k.x[1]));
      });
      if (lost.length) out.push({ page, box: boxOfWords(lost), text: lost.map((w) => w.text).join(" ") });
    }
  }
  return out;
}

export function headerRows(ms: IxDoc, file: IndexFile): HeaderRow[] {
  const opens = new Map<string, { page: number; box: Box }[]>(), boxes = heldBoxes(file, "ms").filter((b) => b.kind !== "shared");
  let banded = 0;
  for (let page = 0; page < ms.pages; page++) {
    const foot = ms.measures.furniture[page]!.bands.at(-1);
    if (foot === undefined) continue;
    banded++;
    const first = linesOf(ms.page(page)).map((l) => content(l.words)).find((ws) => ws.length && ws[0]!.box[1] >= foot - 1);
    if (!first) continue;
    const text = first.map((w) => w.text).join(" ");
    if (/\p{L}/u.test(text)) (opens.get(text) ?? opens.set(text, []).get(text)!).push({ page, box: boxOfWords(first) });
  }
  return [...opens].flatMap(([text, at]) => {
    if (at.length < HEADER_PAGES || at.length < banded * HEADER_SHARE) return [];
    const lacking: string[] = [], late: string[] = [];
    for (const e of file.questions) {
      const q = `p${e.part}_q${e.q}`, own = boxes.filter((b) => b.q === q), start = Math.min(...own.map((b) => b.page));
      const held = at.filter((a) => own.some((b) => holds(b, a.page, (a.box[0] + a.box[2]) / 2, (a.box[1] + a.box[3]) / 2)));
      if (at.some((a) => a.page === start) && !held.some((a) => a.page === start)) (held.length ? late : lacking).push(q);
    }
    return lacking.length || late.length ? [{ text, pages: at.map((a) => a.page), lacking, late }] : [];
  });
}
