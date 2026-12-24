// What a run changes in a paper's index file (docs/converter/2_index.md, "What a run changes"), by what is printed.
//   indexChanges(was, now, open) -> a line for each field that differs, by question; open: a side's document

import { linesOf, type IxDoc } from "./doc.ts";
import type { Region } from "./questions.ts";
import type { IndexFile } from "./write.ts";

export type ChangeSide = "paper" | "ms" | "supp";
type Fields = Record<string, unknown>;

const SHOWN = 20;                   // words printed of a region's gain or loss
const AROUND = 15;                  // characters printed before the first that differs in a text

const isObject = (v: unknown): v is Fields => typeof v === "object" && v !== null && !Array.isArray(v);
const isRegion = (v: unknown): v is Region => isObject(v) && "page" in v && "rect" in v;
const isBox = (v: unknown): v is number[] => Array.isArray(v) && v.length === 4 && v.every((n) => typeof n === "number");
const regionsOf = (v: unknown): Region[] | null => (isRegion(v) ? [v] : Array.isArray(v) && v.length && v.every(isRegion) ? v : null);
const short = (v: unknown) => (v === undefined ? "none" : JSON.stringify(v).slice(0, 160));

/** a list's entries by what names them: a question's part and number, a part's label, a source's or sheet's n */
function named(list: readonly unknown[]): Fields | null {
  if (!list.every(isObject)) return null;
  const out: Fields = {};
  for (const [i, v] of list.entries()) {
    const name = "q" in v && "part" in v ? `${v.part as number}_${v.q as number}` : String(v.label ?? v.n ?? v.from ?? i);
    out[name in out ? `${name} #${i}` : name] = v;
  }
  return out;
}

/** the words, drawings and pictures whose middle lies in the regions, furniture apart, by their place */
function holding(ix: IxDoc, regions: readonly Region[]): Map<string, string> {
  const out = new Map<string, string>();
  for (const { page, rect: [x0, y0, x1, y1] } of regions) {
    const pg = ix.doc.page(page), furniture = ix.measures.furniture[page]!;
    const inside = (b: ArrayLike<number>, i = 0) => { const x = (b[4 * i]! + b[4 * i + 2]!) / 2, y = (b[4 * i + 1]! + b[4 * i + 3]!) / 2; return x0 <= x && x <= x1 && y0 <= y && y <= y1; };
    linesOf(ix.page(page)).flatMap((l) => l.words).forEach((w, i) => { if (!w.furn && inside(w.box)) out.set(`w ${page} ${i}`, w.text); });
    for (let d = 0; d < pg.drawings.n; d++) if (!furniture.drawing[d] && inside(pg.drawings.box, d)) out.set(`d ${page} ${d}`, `<drawing p${page + 1}>`);
    for (let p = 0; p < pg.pictures.n; p++) if (inside(pg.pictures.box, p)) out.set(`p ${page} ${p}`, `<picture p${page + 1}>`);
  }
  return out;
}

function listed(items: readonly string[]): string {
  const words = items.filter((t) => !t.startsWith("<")), drawn = items.length - words.length;
  return [words.length ? `"${words.slice(0, SHOWN).join(" ")}${words.length > SHOWN ? ` …" (${words.length} words)` : '"'}` : "", drawn ? `${drawn} drawings or pictures` : ""].filter(Boolean).join(" and ");
}

export function indexChanges(was: IndexFile, now: IndexFile, open: (side: ChangeSide) => IxDoc | null): string[] {
  const docs = new Map<ChangeSide, IxDoc | null>(), docOf = (side: ChangeSide) => (docs.has(side) ? docs : docs.set(side, open(side))).get(side)!;
  const out: string[] = [], moves = new Map<string, Map<string, number>>();
  const moved = (at: readonly string[], a: readonly number[], b: readonly number[]) => {
    const most = Math.max(...a.map((v, i) => Math.abs(v - b[i]!)));
    if (!most) return;
    const own = moves.get(at[0]!) ?? moves.set(at[0]!, new Map()).get(at[0]!)!, what = at.slice(1, at[1] === "scheme" ? 3 : 2).join(" ");
    own.set(what, Math.max(own.get(what) ?? 0, most));
  };
  const regions = (at: readonly string[], a: readonly Region[], b: readonly Region[], side: ChangeSide) => {
    const ix = docOf(side), x = ix ? holding(ix, a) : new Map<string, string>(), y = ix ? holding(ix, b) : new Map<string, string>();
    const lost = [...x].filter(([k]) => !y.has(k)).map(([, t]) => t), gained = [...y].filter(([k]) => !x.has(k)).map(([, t]) => t);
    if (lost.length || gained.length) out.push(`${at.join(" ")}: ${[lost.length ? `loses ${listed(lost)}` : "", gained.length ? `gains ${listed(gained)}` : ""].filter(Boolean).join(", ")}`);
    if (a.length === b.length && a.every((r, i) => r.page === b[i]!.page)) a.forEach((r, i) => moved(at, r.rect, b[i]!.rect));
    else out.push(`${at.join(" ")}: ${a.length} regions (pages ${a.map((r) => r.page + 1).join(", ") || "none"}) -> ${b.length} (${b.map((r) => r.page + 1).join(", ") || "none"})`);
  };
  const walk = (at: readonly string[], a: unknown, b: unknown, side: ChangeSide): void => {
    if (JSON.stringify(a) === JSON.stringify(b)) return;
    const ra = regionsOf(a), rb = regionsOf(b);
    if (ra || rb) return regions(at, ra ?? [], rb ?? [], side);
    if (isBox(a) && isBox(b)) return moved(at, a, b);
    if (typeof a === "string" && typeof b === "string") {
      let i = 0;
      while (a[i] === b[i]) i++;
      const from = Math.max(0, i - AROUND);
      out.push(`${at.join(" ")}: ${short(a.slice(from, from + 100))} -> ${short(b.slice(from, from + 100))}`);
      return;
    }
    const x = Array.isArray(a) ? named(a) : a, y = Array.isArray(b) ? named(b) : b;
    if (!isObject(x) || !isObject(y)) { out.push(`${at.join(" ")}: ${short(a)} -> ${short(b)}`); return; }
    for (const k of new Set([...Object.keys(x), ...Object.keys(y)])) {
      const next = at[0] === "questions" ? [k] : [...at, k];
      walk(next, x[k], y[k], k === "scheme" || at[0] === "principles" ? "ms" : isObject(x[k]) && "sheet" in x[k] ? "supp" : side);
    }
  };
  for (const k of new Set([...Object.keys(was), ...Object.keys(now)])) walk([k], (was as unknown as Fields)[k], (now as unknown as Fields)[k], "paper");
  for (const [q, own] of moves) out.push(`${q}: edges move by up to ${[...own].map(([what, most]) => `${most.toFixed(2)} pt (${what})`).join(", ")}`);
  return out;
}
