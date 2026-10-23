// The question (stage2-assembly 5.5, 4.2): its frames assembled and written as the export (docs/data_format.md, format
// 1, without `from`) and its work file (what the checks and tools read and the site does not).
//   assembleQuestion(ctx) -> { question, work }
// Metadata from the index (source, type, answer, the facts' marks, parts with their parents and marks, credits), the
// paper's and the scheme's styles as measured, the paper's pieces (the stem, then each part printing text) with each
// part's answer space on the part (a question without parts has its own on itself), the scheme's frames with their
// max marks and the header band. Ids follow reading order: frames in order, each container's children by (y, x).
// Each figure's file is made by replay as it is written (render/svg.ts), into ctx.files. Re-setting, compaction and
// overlaps come with 6.7-6.8.

import type { QuestionContext } from "../run/context.ts";
import { readIndex } from "../index/write.ts";
import { claimSide, styleOf, type Side } from "../structure/region.ts";
import type { Style } from "../structure/sections.ts";
import { buildFrame } from "./frame.ts";
import type { FrameIR, ObjIR } from "./ir.ts";
import { schemeFrames, type SchemeFrame } from "./scheme.ts";
import { figureFile, selectionOf } from "../render/svg.ts";
import { cmykHook } from "../render/cmyk.ts";
import type { FigureObj } from "../structure/region.ts";

type Json = Record<string, unknown>;
const r2 = (v: number) => Math.round(v * 100) / 100;
const publicStyle = (st: Style) => ({ size: st.size, lf: st.lf, ps: st.ps, sup: st.sup, sub: st.sub });

export interface Work { objects: Record<string, { at: number[]; region: number; fill?: unknown }>; claims: Record<string, { lost: number; conflicts: number }> }

export function assembleQuestion(ctx: QuestionContext): { question: Json; work: Work } {
  const spec = ctx.spec(), course = ctx.course, m = /_p(\d+)_q(\d+)$/.exec(spec.id)!, part = Number(m[1]), q = Number(m[2]);
  const paper = ctx.node("side:paper", () => claimSide(ctx, "paper")), pstyle = styleOf(ctx.measures(paper.doc));
  const hasMs = spec.msPieces.length > 0 || !!spec.head;
  const ms: Side | null = hasMs ? ctx.node("side:ms", () => claimSide(ctx, "ms")) : null, mstyle = ms ? styleOf(ctx.measures(ms.doc)) : null;
  const pieces: FrameIR[] = paper.pieces.map((_, k) => buildFrame(ctx, paper, k, pstyle));
  const scheme = ms && mstyle ? schemeFrames(ctx, ms, mstyle) : { frames: [] as SchemeFrame[], head: null };
  const work: Work = { objects: {}, claims: {} };
  let next = 1, figs = 0;
  const hooks = cmykHook(), sides = [paper, ...(ms ? [ms] : [])];
  const figureSrc = (fig: number): string => {          // (its file made by replay, named in the order written)
    const s = sides.find((x) => x.objects.some((o) => o.id === fig && o.kind === "figure"))!, f = s.objects.find((o) => o.id === fig) as FigureObj;
    const pg = ctx.page(s.doc, f.page), po = pg.paintOuts, paints: number[] = [];
    for (let i = 0; i < po.n; i++) {                   // (the white painted inside its box: drawn by it)
      const cx = (po.box[4 * i]! + po.box[4 * i + 2]!) / 2, cy = (po.box[4 * i + 1]! + po.box[4 * i + 3]!) / 2;
      if (f.cluster[0] <= cx && cx <= f.cluster[2] && f.cluster[1] <= cy && cy <= f.cluster[3]) paints.push(i);
    }
    const raw = ctx.doc(s.doc).raw.pages[f.page]!, sel = selectionOf(raw, pg, { ...f, paints });
    const { kind, bytes } = figureFile(ctx.pdf(s.doc), f.page, sel, f.cluster, hooks), name = `q/${spec.id}/fig-${figs++}.${kind}`;
    ctx.files.push({ path: name, bytes });
    return name;
  };
  const out = (o: ObjIR, region: number): Json => {     // (an object as the format writes it, its id in reading order)
    const id = `o${next++}`, base: Json = { id, t: o.t, x: r2(o.x), y: r2(o.y) };
    work.objects[id] = { at: [r2(o.x), r2(o.y), r2(o.x + o.w), r2(o.y + o.h)], region, ...(o.t === "slot" ? { fill: o.fill } : {}) };
    const kids = (xs: ObjIR[]) => [...xs].sort((a, b) => a.y - b.y || a.x - b.x).map((c) => out(c, region));
    switch (o.t) {
      case "text": return { ...base, w: r2(o.w), paras: o.paras.map((p) => ({ runs: p.runs.map(({ _g, ...r }) => r), ...(p.hang ? { hang: p.hang } : {}), ...(p.align ? { align: p.align } : {}) })),
        ...(o.rot !== undefined ? { rot: o.rot } : {}), ...(o.ps !== undefined ? { ps: o.ps } : {}) };
      case "slot": return { ...base, k: o.k, ...(o.k !== "num" ? { part: o.part ?? null } : {}), ...(o.steps ? { steps: o.steps } : {}) };
      case "table": return { ...base, cols: o.cols, rows: o.rows, cells: o.cells.map((c) => ({ r: c.r, c: c.c, ...(c.rs ? { rs: c.rs } : {}), ...(c.cs ? { cs: c.cs } : {}), children: kids(c.children) })),
        rules: o.rules, stroke: o.stroke };
      case "group": return { ...base, role: o.role, w: r2(o.w), h: r2(o.h), children: o.children.map((c) => (c.t === "img" ? out({ ...c, src: figureSrc(o.figure) }, region) : out(c, region))) };
      case "img": return { ...base, src: o.src, w: r2(o.w), h: r2(o.h) };
      case "shape": return { ...base, k: o.k, w: r2(o.w), h: r2(o.h), ...(o.stroke !== undefined && o.k === "line" ? { stroke: o.stroke } : {}), ...(o.color ? { color: o.color } : {}), ...(o.fill ? { fill: o.fill } : {}), ...(o.dash ? { dash: 1 } : {}) };
    }
  };
  const frame = (f: FrameIR, extra: Json = {}): Json => {
    const objs = f.objects.map((o, k) => [o, k] as const).sort(([a], [b]) => a.y - b.y || a.x - b.x);
    return { w: f.w, h: f.h, ...(f.x0 !== undefined ? { x0: f.x0 } : {}), source: f.regions,
      objects: objs.map(([o]) => out(o, o.printed.region)), ...(f.spaces ? { spaces: f.spaces } : {}), ...extra };
  };
  const piecesOut: Json = {}, msOut: Json = {};
  for (const f of pieces) piecesOut[f.key] = frame(f);
  for (const f of scheme.frames) msOut[f.key] = frame(f, { marks: f.marks });
  const head = scheme.head ? frame(scheme.head) : null;
  const space = new Map(pieces.map((f) => [f.key, f]));
  const parts = spec.parts.map((p) => {
    const f = space.get(p.label);
    return { label: p.label, ...(p.parent ? { parent: p.parent } : {}), marks: p.marks, ...(f?.space ? { space: f.space } : {}), ...(f?.spaceStyle ? { space_style: f.spaceStyle } : {}) };
  });
  const stem = space.get("stem"), credits = readIndex(course, spec.paper)?.credits[spec.id];
  for (const s of [paper, ms]) if (s) work.claims[s.side] = { lost: 0, conflicts: s.claims.conflicts.length };
  const question: Json = {
    format: 1, course: course.id, id: spec.id, origin: "official",
    source: { paper: `${spec.paper}_paper`, ...(hasMs ? { ms: ms!.doc } : {}), section: `p${part}`, q, label: course.sourceLabel(spec.paper, part, q) },
    type: spec.type, ...(spec.answer ? { answer: spec.answer } : {}), marks: spec.marks, parts,
    ...(!spec.parts.length && stem?.space ? { space: stem.space, ...(stem.spaceStyle ? { space_style: stem.spaceStyle } : {}) } : {}),
    ...(credits?.length ? { credits } : {}),
    style: publicStyle(pstyle), ...(mstyle ? { ms_style: publicStyle(mstyle) } : {}),
    pieces: piecesOut, ms: msOut, ...(head ? { ms_head: head } : {}), maths: {},
  };
  return { question, work };
}
