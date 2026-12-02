import { CIRCLED, isSelector, isSpace } from "../core/chars.ts";
import { median } from "../core/stats.ts";
import { face, layout } from "../core/site.ts";
import type { Measure, Style as LayoutStyle } from "../../site/js/core/layout.js";
import { familyOf, TIMES } from "../pdf/faces.ts";
import type { PageModel } from "../pdf/page.ts";
import type { QuestionContext } from "../run/context.ts";
import type { StageFailure } from "../run/stages.ts";
import { claimedSides } from "../structure/region.ts";
import { styleOf } from "../structure/style.ts";
import { WORD_GAP } from "../text/rows.ts";
import { headSections } from "../assemble/scheme.ts";
import type { Run } from "../structure/runs.ts";
import type { Rec } from "../structure/sections.ts";

const POS_TOL = 0.5, WIDTH_TOL = 0.5, WORD_TOL = 0.5;
// em past the line's tracking: a wider gap between two glyphs parts words even with no space between them.
const WORD_BREAK = 0.03;
// Word rounds its positions, so the word check allows this share of the line's width more.
export const DRIFT = 0.002;
const OVERLAP = 0.03;        // em: letters overlapping more than this were set at another program's widths
// em: a word set this much tighter than its line (three pairs or more) was condensed by character spacing.
const CONDENSED = 0.007;

interface Doc { pg: PageModel; names: string[]; kern: Record<string, Record<string, number>>; space: number }
const ch = (d: Doc, k: number) => d.pg.lines().c.get(k) ?? d.pg.glyphs.c[k]!;
/** whether the glyph is measured by the site's face rather than its printed advance; a run in sqa-font takes every
 *  glyph, Trebuchet MS too, as the site draws it on sqa-font's widths */
const drawnAs = (d: Doc, k: number, run: Run) => {
  if (!run.font) return true;
  const f = familyOf(d.names[d.pg.glyphs.font[k]!]!);
  return run.font === "code" ? f === "code" : run.font === "scheme" ? f === "sans" : TIMES.includes(f);
};

/** a run's width as printed; the model's width when its glyphs do not match its characters (a ligature) */
export function printedWidth(d: Doc, run: Run, size: number, kerned = true): number {
  const chars = run.s === undefined ? [] : [...run.s], gs = run._g;
  if (!gs || gs.length !== chars.length) return layout.runWidth(run, { size } as LayoutStyle);
  const g = d.pg.glyphs, f = face(run), sx = run.sx ?? 1;
  let w = 0, seg = "", segSize = 0, prev = -1, tracked = 0;
  const flush = () => { if (seg) w += layout.textWidth(seg, f, segSize, kerned) * (segSize === size ? sx : 1); seg = ""; };
  chars.forEach((c, i) => {
    const k = gs[i]!;
    if (isSelector(c)) { if (seg) seg += c; return; }
    tracked += (run.track ?? 0) / 1000;
    if (k < 0) { flush(); w += (c === " " ? d.space : layout.textWidth(c, f, 1)) * size * sx; prev = -1; return; }
    const at = run.sx !== undefined || isSpace(c) || (run.size !== undefined && Math.abs(run.size - g.size[k]!) > 0.3) ? size : g.size[k]!;
    if (drawnAs(d, k, run)) { if (seg && Math.abs(at - segSize) > 0.01) flush(); seg += c; segSize = at; prev = -1; return; }
    flush();
    if (prev >= 0 && g.font[prev] === g.font[k] && !isSpace(c)) w += (d.kern[d.names[g.font[k]!]!]?.[chars[i - 1]! + c] ?? 0) * g.size[k]!;
    w += g.a1[k]! - g.a0[k]!;
    prev = isSpace(c) ? -1 : k;
  });
  flush();
  return w + tracked * size * sx;
}

/** the line's tracking in em per letter pair: the median gap between a word's letters beyond their kerning */
function tracking(d: Doc, ks: readonly number[]): number {
  const g = d.pg.glyphs, gaps: number[] = [];
  for (let i = 1; i < ks.length; i++) {
    const a = ks[i - 1]!, b = ks[i]!;
    if (a < 0 || b < 0 || g.dir[a] || g.dir[b] || isSpace(ch(d, a)) || isSpace(ch(d, b)) || g.font[a] !== g.font[b] || Math.abs(g.size[a]! - g.size[b]!) >= 0.01) continue;
    const gap = (g.a0[b]! - g.a1[a]!) / g.size[b]!;
    if (Math.abs(gap) < WORD_GAP) gaps.push(gap - (d.kern[d.names[g.font[b]!]!]?.[ch(d, a) + ch(d, b)] ?? 0));
  }
  return gaps.length >= 5 ? median(gaps) : 0;
}

/** each word of a record (its glyphs parted at spaces and gaps): [model width, printed width, condensed] */
function words(d: Doc, rec: Rec): [number, number, boolean][] {
  const g = d.pg.glyphs, ks = rec.runs.flatMap((r) => (r.s !== undefined && !r.tab ? r._g ?? [] : [-1])), track = tracking(d, ks), out: [number, number, boolean][] = [];
  let word: number[] = [];
  const close = () => {
    if (!word.length) return;
    let m = 0;
    const own: number[] = [];
    word.forEach((k, i) => {
      m += g.a1[k]! - g.a0[k]!;
      if (!i) return;
      const a = word[i - 1]!;
      if (g.font[a] !== g.font[k]) return;
      const kern = d.kern[d.names[g.font[k]!]!]?.[ch(d, a) + ch(d, k)] ?? 0;
      m += kern * g.size[k]! + track * g.size[k]!;
      own.push((g.a0[k]! - g.a1[a]!) / g.size[k]! - kern);
    });
    const condensed = word.some((k, i) => i > 0 && g.a0[k]! - g.a1[word[i - 1]!]! < -OVERLAP * g.size[k]!) || (own.length >= 3 && median(own) < track - CONDENSED);
    out.push([m, g.a1[word[word.length - 1]!]! - g.a0[word[0]!]!, condensed]);
    word = [];
  };
  for (const k of ks) {
    if (k < 0 || isSpace(ch(d, k))) { close(); continue; }
    const prev = word[word.length - 1];
    if (prev !== undefined && g.a0[k]! - g.a1[prev]! > (track + WORD_BREAK) * g.size[k]!) close();
    word.push(k);
  }
  close();
  return out;
}

/** the tracking after a placed line's last letter (pt), which the model counts and nothing is drawn with */
function trailing(line: ReturnType<typeof layout.place>[number], style: LayoutStyle): number {
  const last = [...line.runs].reverse().find((p) => (p.run as Run).s?.trim());
  if (!last) return 0;
  const run = last.run as Run;
  return ((run.track ?? 0) / 1000) * layout.size(run, style) * (run.sx ?? 1);
}

export function layoutCheck(ctx: QuestionContext): { failures: StageFailure[]; counts: Record<string, number> } {
  const failures: StageFailure[] = [], counts = { lines: 0, condensed: 0, bad: 0 };
  for (const s of claimedSides(ctx)) {
    const side = s.side, m = ctx.measures(s.doc), style = styleOf(m), sqa = m.profile.body.family === "house";
    const names = ctx.doc(s.doc).fonts.map((f) => f.name);
    const texts = [...s.objects.filter((o) => o.kind === "text").map((o) => ({ sec: o.section, piece: s.pieces[o.piece]?.key })),
      ...(side === "ms" ? headSections(ctx, s, style).map((sec) => ({ sec, piece: "head" })) : [])];
    for (const { sec, piece } of texts) {
      const pg = ctx.page(s.doc, sec.page);
      const d: Doc = { pg, names, kern: m.text.kern, space: m.text.space };
      // A formula counts at its printed width here; the comparison checks its own width.
      const measure: Measure = (r, st) => {
        const run = r as Run;
        return run.s !== undefined && run._g ? printedWidth(d, run, layout.size(run, st), st.kern !== 0) : run.tex !== undefined && run._ph ? run._ph.w : layout.runWidth(run, st);
      };
      const placed = layout.place(sec, style, measure);
      placed.forEach((p, i) => {
        const rec = sec.lines[i];
        if (!rec) return;
        counts.lines++;
        const printedW = rec.x1 - rec.x0, turned = sec.rot !== undefined;
        const dx = turned ? 0 : sec.x + p.x - rec.x0, dy = turned ? 0 : sec.y + p.baseline - rec.base;
        let dw: number;
        if (sqa) dw = p.width - trailing(p, style) - printedW;
        else {
          // A re-set document's spacing varies along a line (old justification, Word's equations): measured by word.
          const ws = words(d, rec);
          if (ws.some(([mw, aw, c]) => c && Math.abs(mw - aw) > WORD_TOL)) counts.condensed++;
          dw = ws.filter(([, , c]) => !c).map(([mw, aw]) => mw - aw).reduce((a, v) => (Math.abs(v) > Math.abs(a) ? v : a), 0);
        }
        // sqa-font's circled numbers are wider than printed by design.
        if (rec.runs.some((r) => CIRCLED.test(r.s ?? ""))) dw = 0;
        const tol = sqa ? WIDTH_TOL : WORD_TOL + DRIFT * printedW;
        if (Math.abs(dx) > POS_TOL || Math.abs(dy) > POS_TOL || Math.abs(dw) > tol) {
          counts.bad++;
          const text = rec.runs.map((r) => r.s ?? "").join("");
          failures.push({ code: "layout", side, ...(piece ? { piece } : {}), text, message: `page ${rec.page} "${text.slice(0, 70)}": dx ${dx.toFixed(2)}, dy ${dy.toFixed(2)}, dw ${dw.toFixed(2)}` });
        }
      });
    }
  }
  return { failures, counts };
}
