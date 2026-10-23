// The structure's objects against Python's last run (stage2-structure 8): each question side's objects matched with
// py-final's by kind, page and printed place, each difference printed under its class.
//   node pipeline/tools/objectsdiff.ts --course C [ids…] [--kinds slots,tables] [--shown 12]
// Python's objects are its export's, placed in frames: an object's printed place is its `_at` (frame coordinates),
// brought back to the page by its piece's sources (each region's frame origin `at` on the page and its `dy` down the
// frame). Slots match by kind, part, text and place (x within X_TOL of the glyphs' left, y within Y_TOL of their top:
// Python's y is the layout model's line top, not the glyphs' box). Tables match by page and place (the most overlap),
// then compare their edges (within EDGE_TOL), cells (r, c, rs, cs) and drawn rules. Answer spaces (spaces) match per
// piece by kind and x (within X_TOL), lines by their pitch too: Python's trailing space's style and those inside a
// piece against the structure's runs. Texts match by page and place (x within X_TOL, y within Y_TOL), then compare
// each paragraph's text with its breaks (⏎ soft, ↵ hard, ⇥ a tab), then its runs' styles; a question Python re-set
// (its `_reset` lists texts re-broken) is left out of the texts.

import { parseArgs } from "node:util";
import { loadCourse } from "../core/course.ts";
import { QuestionContext, workerEnv } from "../run/context.ts";
import { claimSide, styleOf } from "../structure/region.ts";
import { buildFrame } from "../assemble/frame.ts";
import { schemeFrames } from "../assemble/scheme.ts";
import { joinWork, Snapshot } from "./regress.ts";

export const X_TOL = 1.0, Y_TOL = 3.0, EDGE_TOL = 1.0;

const { values, positionals } = parseArgs({ allowPositionals: true, options: { course: { type: "string" }, kinds: { type: "string" }, shown: { type: "string" } } });
if (!values.course) { process.stderr.write("usage: objectsdiff.ts --course C [ids…] [--kinds slots] [--shown 12]\n"); process.exit(2); }
const course = loadCourse(values.course), env = workerEnv(), shown = Number(values.shown ?? 12);
const snap = new Snapshot(`${course.path.snapshots}/py-final.sqlite`);
const ids = positionals.length ? positionals : course.ids();
const kinds = new Set((values.kinds ?? "slots,tables,spaces,texts,figures,frames,schemes").split(","));

interface Source { at: [number, number]; dy: number; page: number; doc: string }
interface PySlot { kind: string; part: string | null; text: string; page: number; x: number; y: number }
type Obj = Record<string, unknown> & { t: string; children?: Obj[]; cells?: { children?: Obj[] }[] };

/** a frame point on its page, by the piece's sources */
function toPage(sources: Source[], x: number, y: number): { page: number; x: number; y: number } {
  let s = sources[0]!;
  for (const r of sources) if (r.dy <= y + 0.01) s = r;
  return { page: s.page, x: x + s.at[0], y: y - s.dy + s.at[1] };
}

function pySlots(q: Record<string, unknown>, side: "pieces" | "ms"): PySlot[] {
  const out: PySlot[] = [];
  for (const piece of Object.values((q[side] ?? {}) as Record<string, { objects: Obj[]; source: Source[] }>)) {
    const walk = (objs: Obj[] | undefined) => {
      for (const o of objs ?? []) {
        if (o.t === "slot" && o.k !== "key") {
          const at = (o._at ?? o.from) as number[], p = toPage(piece.source, at[0]!, at[1]!);
          out.push({ kind: String(o.k), part: (o.part as string | null | undefined) ?? null, text: String((o._fill as { s?: string } | undefined)?.s ?? "").trim(), ...p });
        }
        walk(o.children);
        for (const c of o.cells ?? []) walk(c.children);
      }
    };
    walk(piece.objects);
  }
  return out;
}

interface PyTable { page: number; xs: number[]; ys: number[]; cells: string; rules: string }
const cellsKey = (cs: { r: number; c: number; rs?: number; cs?: number }[]) => cs.map((c) => `${c.r},${c.c},${c.rs ?? 1},${c.cs ?? 1}`).sort().join(" ");
const rulesKey = (r: { h: number[][]; v: number[][] }) => `h ${r.h.map((x) => x.join(",")).join(" ")} | v ${r.v.map((x) => x.join(",")).join(" ")}`;

function pyTables(q: Record<string, unknown>, side: "pieces" | "ms"): PyTable[] {
  const out: PyTable[] = [];
  for (const piece of Object.values((q[side] ?? {}) as Record<string, { objects: Obj[]; source: Source[] }>)) {
    for (const o of piece.objects) {               // (top-level tables; one in a cell is placed in it)
      if (o.t !== "table") continue;
      const p = toPage(piece.source, Number(o.x), Number(o.y)), sum = (a: number[], s0: number) => a.reduce((acc, v) => (acc.push(acc[acc.length - 1]! + v), acc), [s0]);
      out.push({ page: p.page, xs: sum(o.cols as number[], p.x), ys: sum(o.rows as number[], p.y), cells: cellsKey(o.cells as never), rules: rulesKey(o.rules as never) });
    }
  }
  return out;
}

const classes = new Map<string, string[]>();
function compareTables(id: string, side: string, mine: { page: number; box: readonly number[]; grid: { xs: number[]; ys: number[]; cells: { r: number; c: number; rs: number; cs: number }[]; rules: { h: number[][]; v: number[][] } } }[], theirs: PyTable[]): void {
  const used = new Set<number>();
  const overlap = (a: readonly number[], b: readonly number[]) => Math.max(0, Math.min(a[2]!, b[2]!) - Math.max(a[0]!, b[0]!)) * Math.max(0, Math.min(a[3]!, b[3]!) - Math.max(a[1]!, b[1]!));
  tTotal += theirs.length;
  for (const t of theirs) {
    const tb = [t.xs[0]!, t.ys[0]!, t.xs[t.xs.length - 1]!, t.ys[t.ys.length - 1]!];
    let best = -1, most = 0;
    mine.forEach((m, i) => { const o = overlap(m.box, tb); if (!used.has(i) && m.page === t.page && o > most) { most = o; best = i; } });
    const where = `${id} ${side} p${t.page} at (${tb[0]!.toFixed(1)}, ${tb[1]!.toFixed(1)})`;
    if (best < 0) { note("tables: python's only", `${where} ${t.xs.length - 1}×${t.ys.length - 1}`); continue; }
    used.add(best);
    const m = mine[best]!.grid, near = (a: number[], b: number[]) => a.length === b.length && a.every((v, k) => Math.abs(v - b[k]!) <= EDGE_TOL);
    if (!near(m.xs, t.xs)) note("tables: columns", `${where} python [${t.xs.map((v) => v.toFixed(1)).join(" ")}] now [${m.xs.map((v) => v.toFixed(1)).join(" ")}]`);
    else if (!near(m.ys, t.ys)) note("tables: rows", `${where} python [${t.ys.map((v) => v.toFixed(1)).join(" ")}] now [${m.ys.map((v) => v.toFixed(1)).join(" ")}]`);
    else if (cellsKey(m.cells) !== t.cells) note("tables: cells", `${where} python ${t.cells} now ${cellsKey(m.cells)}`);
    else if (rulesKey(m.rules as never) !== t.rules) note("tables: rules", `${where} python ${t.rules} now ${rulesKey(m.rules as never)}`);
    else tMatched++;
  }
  mine.forEach((m, i) => { if (!used.has(i)) note("tables: new only", `${id} ${side} p${m.page} at (${m.box[0]!.toFixed(1)}, ${m.box[1]!.toFixed(1)}) ${m.grid.xs.length - 1}×${m.grid.ys.length - 1}`); });
}
const note = (cls: string, line: string) => { const l = classes.get(cls) ?? classes.set(cls, []).get(cls)!; l.push(line); };
let spMatched = 0, spTotal = 0, frMatched = 0, frTotal = 0, mkMatched = 0, mkTotal = 0, hdMatched = 0, hdTotal = 0;
let matched = 0, total = 0, tMatched = 0, tTotal = 0, sMatched = 0, sTotal = 0, xMatched = 0, xTotal = 0, fMatched = 0, fTotal = 0;
interface PyFig { page: number; box: number[]; labels: string[] }
function pyFigures(q: Record<string, unknown>, side: "pieces" | "ms"): PyFig[] {
  const out: PyFig[] = [];
  for (const piece of Object.values((q[side] ?? {}) as Record<string, { objects: Obj[]; source: Source[] }>)) {
    const walk = (objs: Obj[] | undefined) => {
      for (const o of objs ?? []) {
        if (o.t === "group" && o.role === "figure") {
          const at = (o._at ?? o.from) as number[], a = toPage(piece.source, at[0]!, at[1]!);
          out.push({ page: a.page, box: [a.x, a.y, a.x + (at[2]! - at[0]!), a.y + (at[3]! - at[1]!)],
            labels: (o.children ?? []).filter((c) => c.t === "text").map((c) => paraText(((c.paras ?? []) as { runs: PyRun[] }[]).flatMap((pp) => pp.runs)).replace(/[⏎↵]/g, " ")).sort() });
        } else walk(o.children);
        for (const c of o.cells ?? []) walk(c.children);
      }
    };
    walk(piece.objects);
  }
  return out;
}
type PyRun = Record<string, unknown> & { s?: string };
const STYLE = ["b", "i", "u", "sup", "sub", "size", "color", "track", "font", "sx", "sy"];
const pyStyle = (r: PyRun, k: string) => (k === "track" && typeof r.ls === "number" ? Math.round(r.ls * 1000) : r[k]);   // (Python's ls, em, is track)
const paraText = (runs: PyRun[]) => runs.map((r) => (r.lb ? "⏎" : r.br ? "↵" : r.tab ? "⇥" : r.s ?? (r.tex !== undefined ? "⟨f⟩" : ""))).join("");
const paraStyle = (runs: PyRun[]) => runs.filter((r) => r.s !== undefined).map((r) => `${STYLE.filter((k) => pyStyle(r, k) !== undefined).map((k) => `${k}=${pyStyle(r, k)}`).join(",")}:${r.s}`).join("|");
interface PyText { page: number; x: number; y: number; paras: PyRun[][]; piece: string }
function pyTexts(q: Record<string, unknown>, side: "pieces" | "ms"): PyText[] {
  const out: PyText[] = [];
  for (const [key, piece] of Object.entries((q[side] ?? {}) as Record<string, { objects: Obj[]; source: Source[] }>)) {
    const walk = (objs: Obj[] | undefined) => {
      for (const o of objs ?? []) {
        if (o.t === "text") { const at = (o._at ?? o.from) as number[], p = toPage(piece.source, at[0]!, at[1]!); out.push({ ...p, piece: key, paras: (o.paras as { runs: PyRun[] }[]).map((pp) => pp.runs) }); }
        walk(o.children);
        for (const c of o.cells ?? []) walk(c.children);
      }
    };
    walk(piece.objects);
  }
  return out;
}
interface PySpace { piece: string; k: string; x0: number; x1: number; pitch?: number; shifts: number[] }
function pySpaces(q: Record<string, unknown>): PySpace[] {
  const out: PySpace[] = [];
  for (const [key, piece] of Object.entries((q.pieces ?? {}) as Record<string, { source: Source[]; _space_style?: Record<string, number | string>; spaces?: Record<string, number | string>[] }>)) {
    const shifts = [...new Set(piece.source.map((r) => r.at[0]))];   // (a style's x is from its region's frame origin)
    const add = (st: Record<string, number | string>) => out.push({ piece: key, k: String(st.k), x0: Number(st.x0), x1: Number(st.x1), ...(st.k === "lines" ? { pitch: Number(st.pitch) } : {}), shifts });
    if (piece._space_style) add(piece._space_style);
    for (const sp of piece.spaces ?? []) if (sp.k !== "blank") add(sp);
  }
  return out;
}
for (const id of ids) {
  const work = snap.get("work", id), base = snap.get("q", id);
  if (!base) { note("not in py-final", id); continue; }
  const q = joinWork(base, work as never) as Record<string, unknown>, ctx = new QuestionContext(course, id, env);
  for (const [side, key] of [["paper", "pieces"], ["ms", "ms"]] as const) {
    if (side === "ms" && !ctx.spec().msPieces.length) continue;
    const made = claimSide(ctx, side);
    if (kinds.has("tables")) compareTables(id, side, made.objects.filter((o) => o.kind === "table") as never, pyTables(q, key));
    if (kinds.has("spaces") && side === "paper") {
      const theirs = pySpaces(q), mine = made.objects.filter((o) => o.kind === "space") as { piece: number; run: { k: string; x0: number; x1: number; ys: number[] } }[], used = new Set<number>();
      sTotal += theirs.length;
      for (const t of theirs) {
        const k = mine.findIndex((m, i) => !used.has(i) && made.pieces[m.piece]!.key === t.piece && m.run.k === t.k && t.shifts.some((ax) => Math.abs(m.run.x0 - t.x0 - ax) <= X_TOL && Math.abs(m.run.x1 - t.x1 - ax) <= X_TOL));
        if (k < 0) { note("spaces: python's only", `${id} ${t.piece} ${t.k} x ${t.x0.toFixed(1)}-${t.x1.toFixed(1)} (+${t.shifts.join("/")})${t.pitch ? ` pitch ${t.pitch}` : ""}`); continue; }
        used.add(k);
        const ys = mine[k]!.run.ys, pitch = ys.length > 1 ? (ys[ys.length - 1]! - ys[0]!) / (ys.length - 1) : 27.35;
        if (t.pitch !== undefined && Math.abs(pitch - t.pitch) > 0.5) note("spaces: pitch", `${id} ${t.piece} python ${t.pitch} now ${pitch.toFixed(2)}`);
        else sMatched++;
      }
      mine.forEach((m, i) => { if (!used.has(i)) note("spaces: new only", `${id} ${made.pieces[m.piece]!.key} ${m.run.k} x ${m.run.x0.toFixed(1)}-${m.run.x1.toFixed(1)} y ${m.run.ys[0]?.toFixed(1) ?? ""}`); });
    }
    const reset = (q._reset as Record<string, { rebroken?: unknown[] }> | undefined)?.[side]?.rebroken?.length;
    const resetDoc = ctx.measures(made.doc).profile.body.family !== "house";   // (a document Python re-set: its sizes are re-setting's)
    if (kinds.has("texts") && !reset) {
      const theirs = pyTexts(q, key), mine = made.objects.filter((o) => o.kind === "text") as unknown as { page: number; piece: number; section: { x: number; y: number; paras: { runs: PyRun[] }[] } }[], used = new Set<number>();
      xTotal += theirs.length;
      for (const t of theirs) {
        const k = mine.findIndex((m, i) => !used.has(i) && m.page === t.page && Math.abs(m.section.x - t.x) <= X_TOL && Math.abs(m.section.y - t.y) <= Y_TOL);
        const pyText = t.paras.map(paraText).join(" ¶ ");
        if (k < 0) {
          const plain = (x: string) => x.replace(/[⏎↵]/g, " ").replace(/ ¶ /g, " ").replace(/\s+/g, " ").trim();
          const slot = made.slots.find((sl) => sl.page === t.page && sl.text === plain(pyText) && Math.abs(sl.box[0] - t.x) <= 3 && Math.abs(sl.box[1] - t.y) <= Y_TOL);
          const holder = !slot && plain(pyText).length > 3 && mine.find((m) => m.page === t.page && plain(m.section.paras.map((pp) => paraText(pp.runs)).join(" ¶ ")).includes(plain(pyText)));
          const line1 = plain(pyText.split(/[⏎↵]| ¶ /)[0]!);
          const midway = !slot && !holder && line1.length > 8 && mine.some((m) => m.page === t.page && plain(m.section.paras.map((pp) => paraText(pp.runs)).join(" ¶ ")).includes(line1));
          note(slot ? `texts: Python's text now a ${slot.kind} slot (${side})` : holder ? `texts: python's lines now part of a text (${side})`
            : midway ? `texts: python's text starting partway through one (${side})` : `texts: python's only (${side})`, `${id} ${t.piece} p${t.page} (${t.x.toFixed(1)}, ${t.y.toFixed(1)}) ${JSON.stringify(pyText.slice(0, 90))}`);
          continue;
        }
        used.add(k);
        const m = mine[k]!.section, myText = m.paras.map((pp) => paraText(pp.runs)).join(" ¶ "), myPiece = made.pieces[mine[k]!.piece]!.key;
        if (myText !== pyText) {
          const plain = (x: string) => x.replace(/[⏎↵]/g, " ").replace(/ ¶ /g, " ").replace(/\s+/g, " ");
          const cls = plain(myText).startsWith(plain(pyText)) ? (myPiece !== t.piece ? "joined across Python's piece border" : "joined to the lines after it")
            : plain(myText) === plain(pyText) ? (side === "ms" && /⏎/.test(myText) && !/⏎/.test(pyText) ? "scheme soft breaks" : "breaks") : "text";
          note(`texts: ${cls} (${side})`, `${id} p${t.page} python ${JSON.stringify(pyText.slice(0, 140))} now ${JSON.stringify(myText.slice(0, 140))}`);
        } else if (m.paras.map((pp) => paraStyle(pp.runs)).join(" ¶ ") !== t.paras.map(paraStyle).join(" ¶ ")) {
          const sizeless = (x: string) => x.replace(/size=[\d.]+,?/g, "").replace(/,:/g, ":");
          if (resetDoc && sizeless(m.paras.map((pp) => paraStyle(pp.runs)).join(" ¶ ")) === sizeless(t.paras.map(paraStyle).join(" ¶ "))) { note(`texts: sizes Python's re-setting changed (${side})`, `${id} p${t.page} ${pyText.slice(0, 60)}`); continue; }
          note(`texts: styles (${side})`, `${id} p${t.page} python ${t.paras.map(paraStyle).join(" ¶ ").slice(0, 160)} now ${m.paras.map((pp) => paraStyle(pp.runs)).join(" ¶ ").slice(0, 160)}`);
        } else xMatched++;
      }
      mine.forEach((m, i) => { if (!used.has(i)) note(`texts: new only (${side})`, `${id} p${m.page} (${m.section.x.toFixed(1)}, ${m.section.y.toFixed(1)}) ${JSON.stringify(m.section.paras.map((pp) => paraText(pp.runs)).join(" ¶ ").slice(0, 90))}`); });
    }
    if (kinds.has("schemes") && side === "ms") {
      const { frames, head } = schemeFrames(ctx, made, styleOf(ctx.measures(made.doc)));
      for (const [key2, py] of Object.entries((q.ms ?? {}) as Record<string, { marks?: string | null }>)) {
        const f = frames.find((x) => x.key === key2);
        mkTotal++;
        if (!f) { note("schemes: python's frame only", `${id} ${key2}`); continue; }
        if (String(f.marks ?? "") !== String(py.marks ?? "")) note("schemes: marks", `${id} ${key2} python ${py.marks ?? "none"} now ${f.marks ?? "none"}`);
        else mkMatched++;
      }
      const ph = q.ms_head as { w: number; h: number; source: Source[]; objects: Obj[] } | undefined;
      if (ph || head) {
        hdTotal++;
        const count = (objs: { t: string; k?: unknown }[]) => ["rect", "line", "text"].map((k) => objs.filter((o) => (o.t === "text" ? "text" : String(o.k)) === k).length).join("/");
        const texts = (objs: { t: string; paras?: unknown }[]) => objs.filter((o) => o.t === "text").map((o) => paraText(((o.paras ?? []) as { runs: PyRun[] }[]).flatMap((pp) => pp.runs)).replace(/[⏎↵]/g, " ")).sort().join("|");
        if (!ph || !head) note(`schemes: head ${ph ? "python's" : "new"} only`, id);
        else if (Math.abs(ph.source[0]!.at[0] - head.regions[0]!.at[0]) > 1 || Math.abs(ph.source[0]!.at[1] - head.regions[0]!.at[1]) > 1.5) note("schemes: head origin", `${id} python (${ph.source[0]!.at.join(", ")}) now (${head.regions[0]!.at.join(", ")})`);
        else if (Math.abs(ph.w - head.w) > 1 || Math.abs(ph.h - head.h) > 1.5) note("schemes: head size", `${id} python ${ph.w}×${ph.h} now ${head.w}×${head.h}`);
        else if (texts(ph.objects as never) !== texts(head.objects as never)) note("schemes: head titles", `${id} python ${texts(ph.objects as never)} now ${texts(head.objects as never)}`);
        else if (count(ph.objects as never) !== count(head.objects as never)) note("schemes: head shapes (rect/line/text)", `${id} python ${count(ph.objects as never)} now ${count(head.objects as never)}`);
        else hdMatched++;
      }
    }
    if (kinds.has("frames")) {
      const style = styleOf(ctx.measures(made.doc));
      for (const [key2, py] of Object.entries((q[key] ?? {}) as Record<string, { w: number; h: number; source: Source[] }>)) {
        const k = made.pieces.findIndex((pp) => pp.key === key2);
        frTotal++;
        if (k < 0) { note(`frames: python's only (${side})`, `${id} ${key2}`); continue; }
        const f = buildFrame(ctx, made, k, style), where = `${id} ${side} ${key2}`;
        const regs = f.regions.map((r) => `p${r.page} at (${r.at[0].toFixed(1)}, ${r.at[1].toFixed(1)}) dy ${r.dy.toFixed(1)}`).join("; ");
        const pyRegs = py.source.map((r) => `p${r.page} at (${r.at[0].toFixed(1)}, ${r.at[1].toFixed(1)}) dy ${r.dy.toFixed(1)}`).join("; ");
        const sameAt = f.regions.length === py.source.length && f.regions.every((r, i) => r.page === py.source[i]!.page && Math.abs(r.at[0] - py.source[i]!.at[0]) <= 1 && Math.abs(r.at[1] - py.source[i]!.at[1]) <= 1.5 && Math.abs(r.dy - py.source[i]!.dy) <= 1.5);
        const rectsDiffer = f.regions.length !== py.source.length || f.regions.some((r, i) => r.page !== py.source[i]!.page || r.rect.some((v, j) => Math.abs(v - (py.source[i] as unknown as { rect: number[] }).rect[j]!) > 1));
        const emptyExtra = py.source.length > f.regions.length && py.source.slice(f.regions.length).every((r) => Math.abs(r.at[1] - (r as unknown as { rect: number[] }).rect[1]!) < 0.5);
        if (!sameAt) note(emptyExtra ? `frames: Python's empty continuation regions, dropped by the index (${side})` : rectsDiffer ? `frames: origins from regions the index set apart (${side})` : `frames: origins (${side})`, `${where} python ${pyRegs} now ${regs}`);
        else if (Math.abs(f.w - py.w) > 1) note(`frames: w (${side})`, `${where} python ${py.w} now ${f.w}`);
        else if (Math.abs(f.h - py.h) > 1.5) note(`frames: h (${side})`, `${where} python ${py.h} now ${f.h}`);
        else frMatched++;
        if (side === "paper") {
          const pp = py as unknown as { _space?: number; _space_style?: Record<string, unknown>; spaces?: Record<string, unknown>[] };
          spTotal++;
          const st = (x: Record<string, unknown> | undefined) => (x ? Object.keys(x).sort().map((k2) => `${k2}=${typeof x[k2] === "number" ? Math.round(Number(x[k2])) : x[k2]}`).join(",") : "");
          const kinds = (xs: Record<string, unknown>[] | undefined) => (xs ?? []).map((x) => `${x.k}${x.note !== undefined ? "+note" : ""}`).join(" ");
          if (Math.abs((f.space ?? 0) - (pp._space ?? 0)) > 1) note(rectsDiffer || emptyExtra ? "spaces: space from regions the index set apart" : "spaces: space", `${where} python ${pp._space ?? 0} now ${f.space ?? 0}`);
          else if (st(pp._space_style) !== st(f.spaceStyle as never)) note("spaces: style", `${where} python ${st(pp._space_style)} now ${st(f.spaceStyle as never)}`);
          else if (kinds(pp.spaces) !== kinds(f.spaces as never)) note("spaces: inside", `${where} python ${kinds(pp.spaces)} now ${kinds(f.spaces as never)}`);
          else spMatched++;
        }
      }
    }
    if (kinds.has("figures")) {
      const theirs = pyFigures(q, key), figs = made.objects.filter((o) => o.kind === "figure") as unknown as { page: number; box: number[]; labels: number[] }[];
      const textOf = new Map((made.objects.filter((o) => o.kind === "text") as unknown as { id: number; section: { paras: { runs: PyRun[] }[] } }[]).map((t) => [t.id, paraText(t.section.paras.flatMap((pp) => pp.runs)).replace(/[⏎↵]/g, " ")]));
      const used = new Set<number>(), area = (b: number[]) => Math.max(0, b[2]! - b[0]!) * Math.max(0, b[3]! - b[1]!);
      const iou = (a: number[], b: number[]) => { const i = area([Math.max(a[0]!, b[0]!), Math.max(a[1]!, b[1]!), Math.min(a[2]!, b[2]!), Math.min(a[3]!, b[3]!)]); return i / Math.max(1e-6, area(a) + area(b) - i); };
      fTotal += theirs.length;
      for (const t of theirs) {
        let best = -1, most = 0.3;
        figs.forEach((f, i) => { const v = iou(f.box, t.box); if (!used.has(i) && f.page === t.page && v > most) { most = v; best = i; } });
        const where = `${id} ${side} p${t.page} (${t.box.map((v) => v.toFixed(0)).join(", ")})`;
        if (best < 0) { note(`figures: python's only (${side})`, `${where} labels ${JSON.stringify(t.labels)}`); continue; }
        used.add(best);
        const f = figs[best]!, labels = f.labels.map((l) => textOf.get(l) ?? "?").sort();
        if (labels.join("|") !== t.labels.join("|")) {
          const lost = t.labels.filter((l) => !labels.includes(l)), gained = labels.filter((l) => !t.labels.includes(l));
          note(`figures: labels (${side})`, `${where} lost ${JSON.stringify(lost).slice(0, 120)} gained ${JSON.stringify(gained).slice(0, 120)}`);
        } else if (f.box.some((v, k) => Math.abs(v - t.box[k]!) > 1.5)) note(`figures: box (${side})`, `${where} now (${f.box.map((v) => v.toFixed(0)).join(", ")})`);
        else fMatched++;
      }
      figs.forEach((f, i) => { if (!used.has(i)) note(`figures: new only (${side})`, `${id} ${side} p${f.page} (${f.box.map((v) => v.toFixed(0)).join(", ")}) labels ${f.labels.length}`); });
    }
    if (!kinds.has("slots")) continue;
    const mine = made.slots, theirs = pySlots(q, key), used = new Set<number>();
    total += theirs.length;
    for (const t of theirs) {
      const k = mine.findIndex((s, i) => !used.has(i) && s.kind === t.kind && s.page === t.page && Math.abs(s.box[0] - t.x) <= X_TOL && Math.abs(s.box[1] - t.y) <= Y_TOL);
      if (k < 0) {
        const near = mine.findIndex((s, i) => !used.has(i) && s.kind === t.kind && s.page === t.page && Math.abs(s.box[1] - t.y) <= 8);
        if (near >= 0) { used.add(near); const s = mine[near]!; note(`${t.kind}: moved`, `${id} ${side} ${t.part ?? ""} "${t.text}" python (${t.x.toFixed(1)}, ${t.y.toFixed(1)}) now (${s.box[0].toFixed(1)}, ${s.box[1].toFixed(1)})`); continue; }
        note(`${t.kind}: python's only`, `${id} ${side} ${t.part ?? ""} "${t.text}" p${t.page} (${t.x.toFixed(1)}, ${t.y.toFixed(1)})`);
        continue;
      }
      used.add(k);
      const s = mine[k]!;
      if (s.text !== t.text) note(`${t.kind}: text`, `${id} ${side} "${t.text}" now "${s.text}"`);
      else if (t.kind !== "num" && s.part !== t.part) note(`${t.kind}: part`, `${id} ${side} "${t.text}" python ${t.part ?? "none"}, now ${s.part ?? "none"}`);
      else matched++;
    }
    mine.forEach((s, i) => { if (!used.has(i)) note(`${s.kind}: new only`, `${id} ${side} ${s.part ?? ""} "${s.text}" p${s.page} (${s.box[0].toFixed(1)}, ${s.box[1].toFixed(1)})`); });
  }
}
if (kinds.has("slots")) console.log(`${course.id}: ${matched} of ${total} of Python's slots the same`);
if (kinds.has("tables")) console.log(`${course.id}: ${tMatched} of ${tTotal} of Python's tables the same`);
if (kinds.has("spaces")) console.log(`${course.id}: ${sMatched} of ${sTotal} of Python's ruled answer spaces the same`);
if (kinds.has("texts")) console.log(`${course.id}: ${xMatched} of ${xTotal} of Python's texts the same`);
if (kinds.has("figures")) console.log(`${course.id}: ${fMatched} of ${fTotal} of Python's figures the same`);
if (kinds.has("frames")) console.log(`${course.id}: ${frMatched} of ${frTotal} of Python's frames the same (origins, regions, w, h); ${spMatched} of ${spTotal} paper pieces' answer spaces`);
if (kinds.has("schemes")) console.log(`${course.id}: ${mkMatched} of ${mkTotal} of Python's scheme frames' marks the same; ${hdMatched} of ${hdTotal} headers`);
for (const [cls, lines] of [...classes].sort()) {
  console.log(`${cls}: ${lines.length}`);
  for (const l of lines.slice(0, shown)) console.log(`  ${l}`);
}
