// The spacing check (stage2-output 5.3): a house paper's letter pairs printed apart unlike the site sets them: each pair
// of house-face letters in a run drawn in sqa-font (level or turned, along its line) printed PAIR_TOL em or more off
// the gap sqa-font, the run's tracking and its horizontal scale give it (PAIR_PT pt or more at a large size). Each is
// a flag, left as the site sets it (the user, 2026-10-23): fixed where it is a pattern the converter misses (a pair the
// font kerns), and where set so it runs into something, a one-off, listed in the course's corrections.json (track:
// the word's own tracking, measured so here). A label InDesign set unkerned is kerned on the site, and flagged here
// (a negligible difference, the user's decision 2026-10-23). What the papers show:
// the font's pairs printed once (learnt: tools/sqa_font.py's KERN_ONE), a figure's labels set by a program on
// Trebuchet MS's kerning (Higher GC 2024 Q3's "TO" and "WA"), one drawing's figures (N5 GC 2016 Q4's "12" 0.1 em tight).
//   spacingCheck(ctx) -> { failures, counts: pairs, off }

import { isSpace } from "../core/chars.ts";
import { trackedGlyphs } from "../core/corrections.ts";
import { face, metrics } from "../core/site.ts";
import type { QuestionContext } from "../run/context.ts";
import type { StageFailure } from "../run/stages.ts";
import { claimSide } from "../structure/region.ts";

export const PAIR_TOL = 0.03;       // em
export const PAIR_PT = 0.3;         // pt (Higher GC 2024 Q3's 20 pt labels' "TO", 0.025 em tight: their lines half a point short)

export function spacingCheck(ctx: QuestionContext): { failures: StageFailure[]; counts: Record<string, number> } {
  const spec = ctx.spec(), failures: StageFailure[] = [], counts = { pairs: 0, off: 0 };
  for (const side of ["paper", "ms"] as const) {
    if (side === "ms" && !spec.msPieces.length) continue;
    const s = ctx.node(`side:${side}`, () => claimSide(ctx, side)), m = ctx.measures(s.doc);
    if (m.profile.body.family !== "house") continue;
    const fonts = ctx.doc(s.doc).fonts, tracked = new Map<number, Map<number, number>>();   // (by page: the glyphs a correction tracks)
    for (const o of s.objects) {
      if (o.kind !== "text") continue;
      for (const rec of o.section.lines) {
        const pg = ctx.page(s.doc, rec.page), g = pg.glyphs, ln = pg.lines(), ch = (k: number) => ln.c.get(k) ?? g.c[k]!;
        let own = tracked.get(rec.page);
        if (!own) tracked.set(rec.page, own = trackedGlyphs(ctx.course, ctx.id, s.doc, rec.page, pg));
        for (const r of rec.runs) {
          if (r.s === undefined || r.font || !r._g) continue;
          const mt = metrics(face(r as never)), gs = r._g;
          for (let j = 1; j < gs.length; j++) {
            const a = gs[j - 1]!, b = gs[j]!;
            if (a < 0 || b < 0 || isSpace(ch(a)) || isSpace(ch(b)) || g.dir[a] !== g.dir[b] || ln.c.has(a) || ln.c.has(b)) continue;   // (a reading's character: its own check)
            if (!fonts[g.font[a]!]!.name.startsWith("Trebuchet2010") || g.font[a] !== g.font[b] || Math.abs(g.size[a]! - g.size[b]!) > 0.01) continue;
            if (!(ch(a) in mt.adv)) continue;
            counts.pairs++;
            const sz = r.size ?? g.size[a]!, track = (own.get(a) ?? r.track ?? 0) / 1000;
            const set = (((mt.adv[ch(a)]! + (mt.kern[ch(a) + ch(b)] ?? 0)) * sz) / mt.upem + track * sz) * (r.sx ?? 1);
            const off = (g.a0[b]! - g.a0[a]! - set) / g.size[a]!;   // (along the line: a level glyph's a0 is its origin)
            if (Math.abs(off) < PAIR_TOL && Math.abs(off) * g.size[a]! < PAIR_PT) continue;
            counts.off++;
            let w0 = j - 1, w1 = j;                     // (its word: the entry a correction would take)
            while (w0 > 0 && gs[w0 - 1]! >= 0 && !isSpace(ch(gs[w0 - 1]!))) w0--;
            while (w1 < gs.length - 1 && gs[w1 + 1]! >= 0 && !isSpace(ch(gs[w1 + 1]!))) w1++;
            const word = gs.slice(w0, w1 + 1).map(ch).join(""), first = gs[w0]!;
            failures.push({ code: "spacing", side, piece: s.pieces[o.piece]?.key, text: rec.runs.map((x) => x.s ?? "").join(""),
              message: `page ${rec.page} "${ch(a)}${ch(b)}" in "${word}" printed ${Math.abs(off).toFixed(2)} em ${off < 0 ? "tighter" : "looser"} than sqa-font sets it`,
              entry: { q: ctx.id, doc: s.doc, page: rec.page, text: word, at: [Math.round(g.x[first]! * 100) / 100, Math.round(g.y[first]! * 100) / 100] } });
          }
        }
      }
    }
  }
  return { failures, counts };
}

