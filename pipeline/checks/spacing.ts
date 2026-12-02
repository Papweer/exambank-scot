import { isSpace } from "../core/chars.ts";
import { face, layout, metrics } from "../core/site.ts";
import type { QuestionContext } from "../run/context.ts";
import type { StageFailure } from "../run/stages.ts";
import { claimedSides } from "../structure/region.ts";
import { docKern } from "../structure/runs.ts";
import { isHouse } from "../pdf/faces.ts";
import type { Para } from "../structure/sections.ts";
import { r2 } from "../core/geom.ts";

const PAIR_TOL = 0.03;       // em
const PAIR_PT = 0.3;         // pt

export function spacingCheck(ctx: QuestionContext): { failures: StageFailure[]; counts: Record<string, number> } {
  const failures: StageFailure[] = [], counts = { pairs: 0, off: 0 };
  for (const s of claimedSides(ctx, false)) {
    const side = s.side, m = ctx.measures(s.doc);
      // A re-set document's kerning is decided once for the whole document.
      if (m.profile.body.family !== "house") {
      const k = m.text.kerning;
      if (docKern(k) === "mixed") failures.push({ code: "kerning", side, message: `${s.doc} printed partly kerned (${k.kerned} of ${k.plain + k.kerned} pairs sqa-font kerns): kept kerned` });
      continue;
    }
    const fonts = ctx.doc(s.doc).fonts;
    for (const o of s.objects) {
      if (o.kind !== "text") continue;
      const paraOf: Para[] = o.section.paras.flatMap((p) => layout.linesOf(p).map(() => p));
      for (const p of o.section.paras) if (p._mixed) {
        const k = p._mixed, text = p.runs.map((x) => x.s ?? "").join("");
        failures.push({ code: "kerning", side, piece: s.pieces[o.piece]?.key, text,
          message: `paragraph "${text.slice(0, 50)}" printed partly unkerned (${k.nPlain} pairs plain, ${k.plain.toFixed(2)} em; ${k.nKerned} kerned): kept kerned` });
      }
      for (const [li, rec] of o.section.lines.entries()) {
        const kerned = paraOf[li]?.kern !== 0;
        const pg = ctx.page(s.doc, rec.page), g = pg.glyphs, ln = pg.lines(), ch = (k: number) => ln.c.get(k) ?? g.c[k]!;
        for (const r of rec.runs) {
          if (r.s === undefined || r.font || !r._g) continue;
          const mt = metrics(face(r)), gs = r._g;
          for (let j = 1; j < gs.length; j++) {
            const a = gs[j - 1]!, b = gs[j]!;
            if (a < 0 || b < 0 || isSpace(ch(a)) || isSpace(ch(b)) || g.dir[a] !== g.dir[b] || ln.c.has(a) || ln.c.has(b)) continue;
            if (!isHouse(fonts[g.font[a]!]!) || g.font[a] !== g.font[b] || Math.abs(g.size[a]! - g.size[b]!) > 0.01) continue;
            if (!(ch(a) in mt.adv)) continue;
            counts.pairs++;
            const sz = r.size ?? g.size[a]!, track = (r.track ?? 0) / 1000;
            const set = (((mt.adv[ch(a)]! + (kerned ? mt.kern[ch(a) + ch(b)] ?? 0 : 0)) * sz) / mt.upem + track * sz) * (r.sx ?? 1);
            const off = (g.a0[b]! - g.a0[a]! - set) / g.size[a]!;
            if (Math.abs(off) < PAIR_TOL && Math.abs(off) * g.size[a]! < PAIR_PT) continue;
            counts.off++;
            // The whole word, as a correction entry takes it.
            let w0 = j - 1, w1 = j;
            while (w0 > 0 && gs[w0 - 1]! >= 0 && !isSpace(ch(gs[w0 - 1]!))) w0--;
            while (w1 < gs.length - 1 && gs[w1 + 1]! >= 0 && !isSpace(ch(gs[w1 + 1]!))) w1++;
            const word = gs.slice(w0, w1 + 1).map(ch).join(""), first = gs[w0]!;
            failures.push({ code: "spacing", side, piece: s.pieces[o.piece]?.key, text: rec.runs.map((x) => x.s ?? "").join(""),
              message: `page ${rec.page} "${ch(a)}${ch(b)}" in "${word}" printed ${Math.abs(off).toFixed(2)} em ${off < 0 ? "tighter" : "looser"} than sqa-font sets it`,
              entry: { q: ctx.id, doc: s.doc, page: rec.page, text: word, at: [r2(g.x[first]!), r2(g.y[first]!)] } });
          }
        }
      }
    }
  }
  return { failures, counts };
}

