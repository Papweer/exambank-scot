// Figures (docs/converter/3_structure.md, "Figures"): the drawings, pictures and drawn text nothing else
// claimed, clustered into figures, each with the text labels it holds.
//   figures(items, texts, placing) -> Fig[]: placing { size, starts, alike? }: the text's size (em), the region's
//   column starts (a text right of a slot on its line starts one), alike(box, text) a text that may label a figure
//   there (a figure in a table's cell takes its labels from its cell)
// Items within GAP of each other are one cluster (a grid of GAP cells over their boxes: a page of 100,000 drawings in
// a moment), clusters whose boxes come within GAP merged until none do; a stroke's half width counts where it reaches
// past the figure file's margin. A text is a figure's by where it stands, never by its words or length (the
// maintainer, 2026-11-11): its ink reaches it (reach() below). The body is no figure's: a block of text (texts touching,
// over and under within STACK em or beside within JOIN em, no ink between them) starting at a column's start, unless
// ink closes it in. A text two figures reach is the nearer's. Reports: labels beyond LABEL_FAR of their figure's box
// (far), labels of LONG_LABEL words or more (long).

import { meets as near, segmentDistance, union, type Box } from "../core/geom.ts";
import { UnionFind } from "../core/spatial.ts";

export const GAP = 8.0, LABEL_FAR = 40.0, LONG_LABEL = 5, PAD = 1.0;
const REACH = 1.0;                  // em: a stroke this near a text reaches it
const STACK = 0.45;                 // em: texts this near over and under each other, overlapping, touch
const JOIN = 1.0;                   // em: texts this near side by side on a line touch
const FAR = 3.0;                    // em: a drawing a block's nearest thing, this near, takes it (an axis's title past its values)
const DOT = 0.5;                    // em: a figure no wider nor taller is a dot among the text, no drawing
const THIN = 2.5;                   // pt: a drawing this thin is a rule; a rule this near a figure's edge draws it
const START = 1.0;                  // pt: a block starting this near a column's start is the body's

type Seg = readonly number[];       // x0, y0, x1, y1
export interface FigItem { kind: "drawing" | "picture" | "glyph"; id: number; box: Box; segs?: readonly Seg[]; fill?: number; stroke?: number }
export interface FigText { id: number; box: Box; lines: readonly Box[]; words: string[]; rot: boolean }
export interface Placing { size: number; starts: readonly number[]; alike?: (box: Box, t: FigText) => boolean }
export interface Fig {
  box: Box;                         // its members' box
  gbox: Box;                        // with its labels and the drawing file's margin
  members: FigItem[];
  labels: number[];                 // text object ids
  far: number[]; long: number[];    // labels beyond LABEL_FAR of its drawings, labels LONG_LABEL words or more
}

const dist = (a: Box, b: Box) => Math.hypot(Math.max(0, b[0] - a[2], a[0] - b[2]), Math.max(0, b[1] - a[3], a[1] - b[3]));
const segBox = (q: Seg): Box => [Math.min(q[0]!, q[2]!), Math.min(q[1]!, q[3]!), Math.max(q[0]!, q[2]!), Math.max(q[1]!, q[3]!)];
const centre = (b: Box) => [(b[0] + b[2]) / 2, (b[1] + b[3]) / 2] as const;
const inBox = (x: number, y: number, b: Box) => b[0] <= x && x <= b[2] && b[1] <= y && y <= b[3];
const long = (q: Seg) => Math.hypot(q[2]! - q[0]!, q[3]! - q[1]!) > 0.5;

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

/** segments drawing their box's four sides and nothing else (measured by the pen's middle: an item's box is out by
 *  half its width) */
export function isRect(segs: readonly Seg[]): boolean {
  const ls = segs.filter(long);
  if (ls.length < 4 || ls.length > 8) return false;
  const b = ls.map(segBox).reduce(union), sides = new Set<string>();
  for (const [x0, y0, x1, y1] of ls as number[][]) {
    if (Math.abs(y0! - y1!) < 0.5 && Math.abs(y0! - b[1]) < 1) sides.add("top");
    else if (Math.abs(y0! - y1!) < 0.5 && Math.abs(y0! - b[3]) < 1) sides.add("foot");
    else if (Math.abs(x0! - x1!) < 0.5 && Math.abs(x0! - b[0]) < 1) sides.add("left");
    else if (Math.abs(x0! - x1!) < 0.5 && Math.abs(x0! - b[2]) < 1) sides.add("right");
    else return false;
  }
  return sides.size === 4;
}

/** what draws a rectangle round all of items within box b: a box drawn as one, or four rules (stroked, or thin filled
 *  bars) along its sides end to end, its whole length */
function ring(items: readonly FigItem[], b: Box): Set<FigItem> {
  const out = new Set<FigItem>(), sides: Record<string, FigItem[]> = {};
  for (const it of items) {
    if (it.kind !== "drawing" || !it.segs) continue;
    const ib = it.box;
    if (ib.every((v, i) => Math.abs(v - b[i]!) < THIN) && isRect(it.segs)) { out.add(it); continue; }
    const side = ib[3] - ib[1] <= THIN ? (Math.abs(ib[1] - b[1]) < THIN ? "top" : Math.abs(ib[3] - b[3]) < THIN ? "foot" : null)
      : ib[2] - ib[0] <= THIN ? (Math.abs(ib[0] - b[0]) < THIN ? "left" : Math.abs(ib[2] - b[2]) < THIN ? "right" : null) : null;
    if (side) (sides[side] ??= []).push(it);
  }
  const spans = (its: readonly FigItem[] | undefined, axis: 0 | 1) => {
    if (!its) return false;
    let at = b[axis];
    for (const [f, t] of its.map((it) => [it.box[axis], it.box[axis + 2]!] as const).sort((p, q) => p[0] - q[0])) { if (f > at + THIN) return false; at = Math.max(at, t); }
    return at >= b[axis + 2]! - THIN;
  };
  if (spans(sides.top, 0) && spans(sides.foot, 0) && spans(sides.left, 1) && spans(sides.right, 1)) for (const its of Object.values(sides)) for (const it of its) out.add(it);
  return out;
}

/** a figure's outline: the ring round all the rest, peeled while one is left round what is inside it (a cell's shading
 *  inside its row's), never round nothing (a key's swatch, a box with no ink nor text in it, is its own content); and
 *  then its rules across all of it one way only, its columns or its rows (never a table's grid, both ways) */
function outline(items: readonly FigItem[], box: Box, centres: readonly (readonly [number, number])[]): Set<FigItem> {
  const out = new Set<FigItem>();
  let b = box;
  for (;;) {
    const rest = items.filter((it) => !out.has(it)), peel = ring(rest, b), inside = rest.filter((it) => !peel.has(it));
    if (!peel.size || (!inside.length && !centres.some(([x, y]) => inBox(x, y, b)))) break;
    for (const it of peel) out.add(it);
    if (!inside.length) return out;
    b = inside.map((it) => it.box).reduce(union);
  }
  if (!out.size) return out;
  const rest = items.filter((it) => !out.has(it) && it.kind === "drawing");
  const v = rest.filter((it) => it.box[2] - it.box[0] <= THIN && it.box[1] <= box[1] + THIN && it.box[3] >= box[3] - THIN);
  const h = rest.filter((it) => it.box[3] - it.box[1] <= THIN && it.box[0] <= box[0] + THIN && it.box[2] >= box[2] - THIN);
  for (const it of v.length && !h.length ? v : h.length && !v.length ? h : []) out.add(it);
  return out;
}

interface Part { box: Box; segs: readonly Seg[]; strokes: readonly Seg[]; poly: boolean; area: boolean }
/** a figure's ink that reaches text: its parts but its outline and a box round any text (a frame, a band behind a
 *  heading, a word boxed: they hold text, they label none); drawn when it is more than level and upright rules (a
 *  curve, a slant, a picture) */
interface Ink { parts: Part[]; segs: Seg[]; core: Box | null; drawn: boolean; line: readonly [number, number, number, number] | null }

function inkOf(items: readonly FigItem[], box: Box, centres: readonly (readonly [number, number])[]): Ink {
  const skip = outline(items, box, centres), parts: Part[] = [];
  let drawn = false;
  for (const it of items) {
    if (skip.has(it)) continue;
    if (it.kind !== "drawing" || !it.segs) { parts.push({ box: it.box, segs: [], strokes: [], poly: false, area: true }); drawn = true; continue; }
    if (it.segs.some((q) => Math.abs(q[0]! - q[2]!) > 0.5 && Math.abs(q[1]! - q[3]!) > 0.5)) drawn = true;
    const thin = Math.min(it.box[2] - it.box[0], it.box[3] - it.box[1]) <= THIN;   // (a rule drawn as a thin bar: a stroke)
    const filled = (it.fill ?? -1) >= 0 && it.fill !== 0xffffff && it.segs.length >= 3;
    if (!thin && isRect(it.segs) && centres.some(([x, y]) => inBox(x, y, it.box))) continue;   // (a box round a text)
    parts.push({ box: it.box, segs: it.segs, strokes: !filled || thin || (it.stroke ?? -1) >= 0 ? it.segs : [], poly: filled && !thin, area: false });
  }
  const segs = parts.flatMap((p) => p.segs), core = parts.length ? parts.map((p) => p.box).reduce(union) : null;
  let line: Ink["line"] = null;                       // (a straight line alone: its two ends)
  if (core && !parts.some((p) => p.area)) {
    if (core[3] - core[1] <= THIN) line = [core[0], (core[1] + core[3]) / 2, core[2], (core[1] + core[3]) / 2];
    else if (core[2] - core[0] <= THIN) line = [(core[0] + core[2]) / 2, core[1], (core[0] + core[2]) / 2, core[3]];
    else {
      const ls = segs.filter(long);
      if (ls.length) {
        const [x0, y0, x1, y1] = ls.reduce((a, q) => (Math.hypot(q[2]! - q[0]!, q[3]! - q[1]!) > Math.hypot(a[2]! - a[0]!, a[3]! - a[1]!) ? q : a)) as number[];
        const n = Math.hypot(x1! - x0!, y1! - y0!), ends = ls.flatMap((q) => [[q[0]!, q[1]!], [q[2]!, q[3]!]]);
        if (ends.every(([x, y]) => Math.abs((x1! - x0!) * (y! - y0!) - (y1! - y0!) * (x! - x0!)) / n <= THIN)) {
          const ts = ends.map(([x, y]) => ((x! - x0!) * (x1! - x0!) + (y! - y0!) * (y1! - y0!)) / n / n), a = Math.min(...ts), z = Math.max(...ts);
          line = [x0! + a * (x1! - x0!), y0! + a * (y1! - y0!), x0! + z * (x1! - x0!), y0! + z * (y1! - y0!)];
        }
      }
    }
  }
  return { parts, segs, core, drawn, line };
}

function insidePoly(x: number, y: number, segs: readonly Seg[]): boolean {
  let c = false;
  for (const [x0, y0, x1, y1] of segs as number[][]) if ((y0! > y) !== (y1! > y) && x < x0! + ((y - y0!) * (x1! - x0!)) / (y1! - y0!)) c = !c;
  return c;
}

/** Liang–Barsky: does segment q cross box b */
function crosses(q: Seg, b: Box): boolean {
  const [x0, y0, x1, y1] = q as number[], dx = x1! - x0!, dy = y1! - y0!;
  let t0 = 0, t1 = 1;
  for (const [p, r] of [[-dx, x0! - b[0]], [dx, b[2] - x0!], [-dy, y0! - b[1]], [dy, b[3] - y0!]] as const) {
    if (p === 0) { if (r < 0) return false; continue; }
    const t = r / p;
    if (p < 0) t0 = Math.max(t0, t); else t1 = Math.min(t1, t);
    if (t0 > t1) return false;
  }
  return true;
}

/** segment q to box b, 0 where they meet */
function segDist(q: Seg, b: Box): number {
  if (crosses(q, b)) return 0;
  let d = Math.min(...[[b[0], b[1]], [b[2], b[1]], [b[0], b[3]], [b[2], b[3]]].map(([x, y]) => segmentDistance(x!, y!, q)));
  for (const [x, y] of [[q[0]!, q[1]!], [q[2]!, q[3]!]]) d = Math.min(d, dist([x!, y!, x!, y!], b));
  return d;
}

const nearest = (segs: readonly Seg[], b: Box, d0: number) => { let d = d0; for (const q of segs) if (dist(segBox(q), b) < d) d = Math.min(d, segDist(q, b)); return d; };

/** a text's distance to the ink's strokes, 0 where it lies on a filled shape or a picture (a picture reaches only what
 *  lies on it: it points at nothing beside it) */
function strokeDist(ink: Ink, b: Box): number {
  const [x, y] = centre(b);
  if (ink.parts.some((p) => (p.area && inBox(x, y, p.box)) || (p.poly && inBox(x, y, p.box) && insidePoly(x, y, p.segs)))) return 0;
  return nearest(ink.parts.flatMap((p) => p.strokes), b, Infinity);
}

/** a text's distance to all the ink's segments (a picture's only where it lies on it) */
function inkDist(ink: Ink, b: Box): number {
  const [x, y] = centre(b);
  if (ink.parts.some((p) => (p.area && inBox(x, y, p.box)) || (p.poly && near(p.box, b) && insidePoly(x, y, p.segs)))) return 0;
  return nearest(ink.segs, b, Infinity);
}

/** the ink closes text box b in: a crossing over, under, left and right of it, each spanning it, or a picture under all of it */
function shut(ink: Ink, b: Box): boolean {
  if (ink.parts.some((p) => p.area && p.box[0] <= b[0] && p.box[2] >= b[2] && p.box[1] <= b[1] && p.box[3] >= b[3])) return true;
  const [cx, cy] = centre(b);
  let over = false, under = false, left = false, right = false;
  for (const [x0, y0, x1, y1] of ink.segs as number[][]) {
    if (Math.min(x0!, x1!) <= b[0] + 1 && Math.max(x0!, x1!) >= b[2] - 1) {
      const y = x1 === x0 ? y0! : y0! + ((cx - x0!) * (y1! - y0!)) / (x1! - x0!);
      over ||= y <= b[1] + 0.5; under ||= y >= b[3] - 0.5;
    }
    if (Math.min(y0!, y1!) <= b[1] + 1 && Math.max(y0!, y1!) >= b[3] - 1) {
      const x = y1 === y0 ? x0! : x0! + ((cy - y0!) * (x1! - x0!)) / (y1! - y0!);
      left ||= x <= b[0] + 0.5; right ||= x >= b[2] - 0.5;
    }
  }
  return over && under && left && right;
}

/** a stroke whose free end (no other of the ink's strokes meets it at an angle: never a table's rule, ending on another) lies within
 *  REACH em of one of a text's lines, the line past that end: it points at it (a leader, a bond, revised Higher Biology
 *  2013 Q19's strand at its label "DNA strand", the label at the column's start; a body's line is pointed at by none) */
function points(ink: Ink, t: FigText, size: number): boolean {
  const across = (q: Seg, r: Seg) => {               // (a stroke at an angle to it: one along it is its own, drawn twice)
    const a = [q[2]! - q[0]!, q[3]! - q[1]!], b = [r[2]! - r[0]!, r[3]! - r[1]!];
    return Math.abs(a[0]! * b[1]! - a[1]! * b[0]!) > 0.1 * Math.hypot(a[0]!, a[1]!) * Math.hypot(b[0]!, b[1]!);
  };
  const free = (q: Seg, x: number, y: number) => !ink.segs.some((r) => r !== q && across(q, r) && inBox(x, y, segBox(r).map((v, i) => v + (i < 2 ? -1 : 1)) as unknown as Box) && segmentDistance(x, y, r) <= 1);
  return (t.rot ? [t.box] : t.lines).some((l) => {
    const [cx, cy] = centre(l);
    return ink.segs.some((q) => {
      const [x0, y0, x1, y1] = q as number[], n = (x1! - x0!) ** 2 + (y1! - y0!) ** 2;
      if (n < 1) return false;
      const u = ((cx - x0!) * (x1! - x0!) + (cy - y0!) * (y1! - y0!)) / n;
      return (u < 0 && dist([x0!, y0!, x0!, y0!], l) <= REACH * size && free(q, x0!, y0!)) || (u > 1 && dist([x1!, y1!, x1!, y1!], l) <= REACH * size && free(q, x1!, y1!));
    });
  });
}

/** some figure's ink crosses the gap between boxes a and b */
function between(inks: readonly Ink[], a: Box, b: Box): boolean {
  const xs = [Math.min(a[2], b[2]), Math.max(a[0], b[0])].sort((p, q) => p - q), ys = [Math.min(a[3], b[3]), Math.max(a[1], b[1])].sort((p, q) => p - q);
  const g: Box = [xs[0]!, ys[0]!, xs[1]!, ys[1]!];
  if (g[2] - g[0] < 0.5 && g[3] - g[1] < 0.5) return false;
  const inner: Box = [g[0] + 0.3, g[1] + 0.3, g[2] - 0.3, g[3] - 0.3];
  return inks.some((ink) => ink.segs.some((q) => near(segBox(q), g) && crosses(q, inner)));
}

/** texts over and under each other within STACK em, overlapping, or side by side on a line within JOIN em */
function touching(a: Box, b: Box, size: number): boolean {
  const level = Math.min(a[3], b[3]) - Math.max(a[1], b[1]) > Math.min(a[3] - a[1], b[3] - b[1]) / 2;
  return (Math.min(a[2], b[2]) - Math.max(a[0], b[0]) > 0 && Math.max(a[1] - b[3], b[1] - a[3]) <= STACK * size) || (level && Math.max(a[0] - b[2], b[0] - a[2]) <= JOIN * size);
}

export function figures(items: readonly FigItem[], texts: readonly FigText[], { size, starts, alike = () => true }: Placing): Fig[] {
  if (!items.length) return [];
  const groups = clusters(items.map((i) => i.box)).sort((a, b) => a[0][1] - b[0][1] || a[0][0] - b[0][0]);
  const centres = texts.map((t) => centre(t.box)), inks = groups.map(([box, ms]) => inkOf(ms.map((m) => items[m]!), box, centres));
  const sets = new UnionFind(texts.length);           // (the blocks: texts touching, no ink between them)
  texts.forEach((t, i) => texts.forEach((u, j) => { if (j > i && sets.find(i) !== sets.find(j) && touching(t.box, u.box, size) && !between(inks, t.box, u.box)) sets.union(i, j); }));
  const blocks = sets.groups().map((g) => Array.from(g, (i) => texts[i]!));
  const body = new Set(blocks.filter((b) => starts.some((e) => Math.abs(Math.min(...b.map((t) => t.box[0])) - e) <= START)));
  const bodyIds = new Set([...body].flatMap((b) => b.map((t) => t.id)));
  const dists = inks.map((ink) => new Map(texts.map((t) => [t.id, Math.min(...(t.lines.length ? t.lines : [t.box]).map((l) => inkDist(ink, l)))])));
  const reached = groups.map(([box], n) => reach(box, inks[n]!, dists[n]!));
  const owner = new Map<number, number>();            // (a text two figures reach: the nearer's)
  reached.forEach((got, n) => { for (const i of got) { const o = owner.get(i); if (o === undefined || dists[n]!.get(i)! < dists[o]!.get(i)!) owner.set(i, n); } });
  return groups.map(([box, members], n) => {
    const labels = texts.filter((t) => owner.get(t.id) === n);
    let gbox: Box = [box[0] - PAD, box[1] - PAD, box[2] + PAD, box[3] + PAD];
    for (const l of labels) gbox = union(gbox, l.box);
    return { box, gbox, members: members.map((m) => items[m]!), labels: labels.map((l) => l.id),
      far: labels.filter((l) => !near(l.box, box, LABEL_FAR)).map((l) => l.id), long: labels.filter((l) => l.words.length >= LONG_LABEL).map((l) => l.id) };
  });

  /** the texts a figure's ink reaches: from a line alone, however short, the texts past both its ends (a bond's atoms:
   *  revised Higher Chemistry 2015 Q14's dashes; never one beside it: an answer line's, a rule's, a struck word); none
   *  from any other dot; else a text it shuts in or points at (the body's too: a table drawn as a figure; points()), one
   *  within REACH em of its strokes or on a filled shape or picture of it, one touching a text it reaches (a label's
   *  other line, a key's words), and for a drawing a block whose nearest thing is its ink (a turned one's, its ink or a
   *  label), within FAR em (an axis's title past its values) */
  function reach(box: Box, ink: Ink, d: ReadonlyMap<number, number>): Set<number> {
    const got = new Set<number>(), c = ink.core, ok = texts.filter((t) => alike(box, t));
    if (!c) return got;
    if (ink.line) {
      const [ax, ay, bx, by] = ink.line, len = Math.max(1e-9, (bx - ax) ** 2 + (by - ay) ** 2);
      const past = (t: FigText, end: 0 | 1) => { const [x, y] = centre(t.box), u = ((x - ax) * (bx - ax) + (y - ay) * (by - ay)) / len; return end ? u > 1 : u < 0; };
      const at = ([0, 1] as const).map((e) => ok.filter((t) => past(t, e) && dist(e ? [bx, by, bx, by] : [ax, ay, ax, ay], t.box) <= REACH * size).map((t) => t.id));
      if (at[0]!.length && at[1]!.length && !(at[0]!.length === at[1]!.length && at[0]!.every((i) => at[1]!.includes(i)))) for (const i of [...at[0]!, ...at[1]!]) got.add(i);
      return got;
    }
    if (c[2] - c[0] <= DOT * size && c[3] - c[1] <= DOT * size) return got;
    for (const t of ok) if (shut(ink, t.box) || (bodyIds.has(t.id) ? points(ink, t, size) : strokeDist(ink, t.box) <= REACH * size)) got.add(t.id);
    for (let grown = true; grown;) {
      grown = false;
      for (const t of ok) if (!got.has(t.id) && !bodyIds.has(t.id) && ok.some((u) => got.has(u.id) && touching(t.box, u.box, size) && !between(inks, t.box, u.box))) { got.add(t.id); grown = true; }
    }
    if (!ink.drawn) return got;
    const free = blocks.filter((b) => !body.has(b) && b.every((t) => alike(box, t)));
    for (let grown = true; grown;) {
      grown = false;
      for (const b of free) {
        if (b.some((t) => got.has(t.id))) continue;
        let mine = Math.min(...b.map((t) => d.get(t.id)!));
        if (b.every((t) => t.rot)) for (const t of b) for (const u of texts) if (got.has(u.id)) mine = Math.min(mine, dist(t.box, u.box));   // (a turned
                                                      // text, never the body's, by the labels too: an axis's title past wide values, Higher Geography 2017 Q11's "MTOE")
        if (mine > FAR * size) continue;
        const ids = new Set(b.map((t) => t.id));
        let other = Infinity;                         // (another figure's ink, or a text not this one's)
        for (const t of b) {
          for (const o of dists) if (o !== d) other = Math.min(other, o.get(t.id)!);
          for (const u of texts) if (!got.has(u.id) && !ids.has(u.id)) other = Math.min(other, dist(t.box, u.box));
        }
        if (mine < other) { for (const t of b) got.add(t.id); grown = true; }
      }
    }
    return got;
  }
}
