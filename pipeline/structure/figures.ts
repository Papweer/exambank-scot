// Figures (docs/converter/3_structure.md, "Figures"): the drawings, pictures and drawn text nothing else
// claimed, clustered into figures, each with the text labels it holds.
//   figures(items, texts, alike?) -> Fig[]: alike(box, text), a text that may label a figure there (a figure in a
//   table's cell takes its labels from its cell)
// Items within GAP of each other are one cluster (a grid of GAP cells over their boxes: a page of 100,000 drawings in
// a moment), clusters whose boxes come within GAP merged until none do; a stroke's half width counts where it reaches
// past the figure file's margin. Body text, by where it stands and never by its words, bounds each cluster's band above
// and below: a text WIDE or wider starting at a text edge (a section of two lines or more's left, or the region's left
// text edge), but none in a drawn cell (a figure's ink spanning it within CELL em over it and under it: a table drawn
// as a figure, its heading and its statements set as printed with it). A text in
// a band, not body text and not an option's letter, is the nearest figure's label within LABEL_REACH of it, when it
// touches the figure (within TOUCH of its box) or a label that does, chained: a text far from every drawing is no
// figure's (the known issue of texts taken from across the page). Reports: labels beyond LABEL_FAR (far), labels of
// LONG_LABEL words or more (long).

import { meets as near, union, type Box } from "../core/geom.ts";
import { UnionFind } from "../core/spatial.ts";

export const GAP = 8.0, LABEL_FAR = 40.0, LABEL_REACH = 3 * LABEL_FAR, LONG_LABEL = 5, PAD = 1.0, WIDE = 120.0;
export const TOUCH = LABEL_FAR;     // pt: a label this near its figure's box, or near a label that is, chained
const CELL = 1.5;                   // em: a figure's ink spanning a text this near over it and under it holds it in a cell
                                    // (old Higher Biology 2007 Q30's heading 3.0 and 3.8 pt from its rules, 2007 P2 Q11's
                                    // last statement 11 pt from its)

export interface FigItem { kind: "drawing" | "picture" | "glyph"; id: number; box: Box }
export interface FigText { id: number; box: Box; lines: number; width: number; x: number; words: string[]; rot: boolean }
export interface Fig {
  box: Box;                         // its members' box
  gbox: Box;                        // with its labels and the drawing file's margin
  members: FigItem[];
  labels: number[];                 // text object ids
  far: number[]; long: number[];    // labels beyond LABEL_FAR of its drawings, labels LONG_LABEL words or more
}

const dist = (a: Box, b: Box) => Math.hypot(Math.max(0, b[0] - a[2], a[0] - b[2]), Math.max(0, b[1] - a[3], a[1] - b[3]));

/** boxes within GAP of each other, connected: [[index]] each in index order, by their first */
function components(boxes: readonly Box[]): number[][] {
  const sets = new UnionFind(boxes.length), cells = new Map<string, number[]>();
  boxes.forEach((b, k) => {
    for (let cx = Math.floor(b[0] / GAP); cx <= Math.floor(b[2] / GAP); cx++) for (let cy = Math.floor(b[1] / GAP); cy <= Math.floor(b[3] / GAP); cy++) {
      const key = `${cx},${cy}`;
      (cells.get(key) ?? cells.set(key, []).get(key)!).push(k);
    }
  });
  for (const ks of cells.values()) for (const k of ks.slice(1)) sets.union(k, ks[0]!);
  for (const [key, ks] of cells) {
    const [cx, cy] = key.split(",").map(Number) as [number, number];
    for (const [dx, dy] of [[1, 0], [0, 1], [1, 1], [1, -1]] as const) {
      const other = cells.get(`${cx + dx},${cy + dy}`);
      if (other && sets.find(ks[0]!) !== sets.find(other[0]!) && ks.some((a) => other.some((b) => near(boxes[a]!, boxes[b]!, GAP)))) sets.union(other[0]!, ks[0]!);
    }
  }
  return sets.groups().map((g) => Array.from(g));   // (by their first member)
}

/** the items' clusters, merged until stable: [box, member indices] in the order of their first items */
export function clusters(boxes: readonly Box[]): [Box, number[]][] {
  let groups: [Box, number[]][] = boxes.map((b, k) => [[...b] as unknown as Box, [k]]);
  for (;;) {
    const comps = components(groups.map((g) => g[0]));
    if (comps.length === groups.length) return groups;
    groups = comps.map((comp) => {
      let box = groups[comp[0]!]![0];
      const members: number[] = [];
      for (const c of comp) { box = union(box, groups[c]![0]); members.push(...groups[c]![1]); }
      return [box, members];
    });
  }
}

export function figures(items: readonly FigItem[], texts: readonly FigText[], alike: (box: Box, t: FigText) => boolean = () => true, size = 11): Fig[] {
  if (!items.length) return [];
  const groups = clusters(items.map((i) => i.box)).sort((a, b) => a[0][1] - b[0][1] || a[0][0] - b[0][0]);
  const inCell = (t: FigText) => groups.some(([, ms]) => {   // (its ink's edges across the whole text: a rule's, a box's top and foot)
    const ys = ms.map((m) => items[m]!.box).filter((b) => b[0] <= t.box[0] + 1 && b[2] >= t.box[2] - 1).flatMap((b) => [b[1], b[3]]);
    return ys.some((y) => y <= t.box[1] + 0.5 && t.box[1] - y <= CELL * size) && ys.some((y) => y >= t.box[3] - 0.5 && y - t.box[3] <= CELL * size);
  });
  const plain = texts.filter((t) => !t.rot && !inCell(t)), multi = plain.filter((t) => t.lines >= 2);
  const edges = [...multi.map((t) => Math.round(t.x)), ...(plain.length ? [Math.round(Math.min(...plain.map((t) => t.x)))] : [])];
  const body = new Set(plain.filter((t) => t.width >= WIDE && edges.some((e) => Math.abs(t.x - e) <= 1)).map((t) => t.id));
  const bodyBoxes = texts.filter((t) => body.has(t.id)).map((t) => t.box);
  const bands = groups.map(([box]) => {
    const above = bodyBoxes.filter((b) => b[3] <= box[1] + 1).map((b) => b[3]), below = bodyBoxes.filter((b) => b[1] >= box[3] - 1).map((b) => b[1]);
    return [above.length ? Math.max(...above) : -1e9, below.length ? Math.min(...below) : 1e9] as const;
  });
  const owner = new Map<number, number>();           // (each candidate to the nearest figure whose band holds it)
  for (const t of texts) {
    if (body.has(t.id)) continue;
    const cy = (t.box[1] + t.box[3]) / 2;
    let best = -1, bd = Infinity;
    groups.forEach(([box], n) => { const [top, bottom] = bands[n]!; if (top <= cy && cy <= bottom && alike(box, t)) { const d = dist(t.box, box); if (d < bd) { bd = d; best = n; } } });
    if (best >= 0 && bd <= LABEL_REACH) owner.set(t.id, best);
  }
  return groups.map(([box, members], n) => {
    const cands = texts.filter((t) => owner.get(t.id) === n), labels: FigText[] = [];
    let grown = true;
    while (grown) {                                   // (touching the figure, or a label that does)
      grown = false;
      for (const t of cands) if (!labels.includes(t) && (near(t.box, box, TOUCH) || labels.some((l) => near(t.box, l.box, TOUCH)))) { labels.push(t); grown = true; }
    }
    let gbox: Box = [box[0] - PAD, box[1] - PAD, box[2] + PAD, box[3] + PAD];
    for (const l of labels) gbox = union(gbox, l.box);
    return { box, gbox, members: members.map((m) => items[m]!), labels: labels.map((l) => l.id),
      far: labels.filter((l) => !near(l.box, box, LABEL_FAR)).map((l) => l.id), long: labels.filter((l) => l.words.length >= LONG_LABEL).map((l) => l.id) };
  });
}
