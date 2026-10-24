// The advance fit (stage3-formulas 5.10, 8.10): each character's advance as the papers print it against MathJax's,
// over every formula of the formula courses, into shared/mathjax/advances.json (em, added to the glyph's width where
// MathJax draws it; site/js/core/mjtune.js applies them). Pairs are two neighbours in one place of a formula read and
// typeset alike, nothing drawn between them, neither a spaced operator nor a relation, the first no character drawn as
// a shape (a stroke has no advance); a difference over half an em is a typed space, not an advance. A character is
// corrected where it has MIN_PAIRS pairs from MIN_DOCS documents (or FEW_PAIRS from MANY_DOCS: a Greek letter's 19
// pairs from 13 documents) and its median and both quartiles lie KEEP em or more on one side of zero (a difference the papers share wherever it stands, not one document's nor a context's: a
// function name's last letter carries the space after it, an italic letter MathType's correction before a bracket);
// the measured median is added to what the table holds, so a run after a change measures what is left. A tall
// bracket built of pieces takes its correction as the space after it (fence: narrowed, MathJax would set its pieces out
// of line with its extender).
// A script's first glyph against the glyph before it in its base's place (a letter, a fence's closing bracket) gives
// the shift a subscript or superscript set on that character takes (MathType's italic corrections, larger than
// Termes's; an exponent tucked against a closing bracket), by the same rules. And each letter's side bearings as the
// papers print it (ink: its ink's left and right from its box, em of its size, the medians of MIN_PAIRS from MIN_DOCS
// documents): mjtune spaces MathType's operators by their neighbours' ink, and Termes's letters sit in their boxes up
// to 0.05 em apart from Times New Roman's (digits and signs are drawn from traces of the faces that print them).
//   node tools/fit-mathjax.ts [--course C]… [--write]   (without --write: the table it would write, and the evidence)

import fs from "node:fs";
import path from "node:path";
import { loadCourse } from "../pipeline/core/course.ts";
import { ROOT } from "../pipeline/core/root.ts";
import { median } from "../pipeline/core/stats.ts";
import { startMathJax } from "../pipeline/maths/mathjax.ts";
import { byPlace } from "../pipeline/maths/places.ts";
import { formulaRuns } from "../pipeline/maths/run.ts";
import { RELATIONS } from "../pipeline/pdf/symbols.ts";
import { QuestionContext, workerEnv } from "../pipeline/run/context.ts";
import { claimSide } from "../pipeline/structure/region.ts";

const COURSES = ["n5-physics", "higher-physics", "ah-physics", "n5-chemistry", "higher-chemistry", "ah-chemistry", "ah-mathematics"];
const MIN_PAIRS = 20, MIN_DOCS = 3, FEW_PAIRS = 10, MANY_DOCS = 5, KEEP = 0.01, TYPED = 0.5;
const SPACED = "+−×±∓÷";
const PIECES: Readonly<Record<string, string>> = { "⎛": "(", "⎜": "(", "⎝": "(", "⎞": ")", "⎟": ")", "⎠": ")", "⎡": "[", "⎢": "[", "⎣": "[",
  "⎤": "]", "⎥": "]", "⎦": "]", "⎧": "{", "⎨": "{", "⎩": "{", "⎫": "}", "⎬": "}", "⎭": "}", "⎪": "{" };
const FILE = path.join(ROOT, "shared", "mathjax", "advances.json");

const args = process.argv.slice(2), courses = args.flatMap((a, i) => (args[i - 1] === "--course" ? [a] : []));
await startMathJax();
const env = workerEnv(300e6), found = new Map<string, { d: number[]; docs: Set<string> }>();
const bearings = new Map<string, { l: number[]; r: number[]; docs: Set<string> }>();   // (each letter's printed, by its drawn code)
const note = (key: string, d: number, doc: string) => { const e = found.get(key) ?? found.set(key, { d: [], docs: new Set() }).get(key)!; e.d.push(d); e.docs.add(doc); };
for (const c of courses.length ? courses : COURSES) {
  const course = loadCourse(c);
  for (const qid of course.ids()) {
    const ctx = new QuestionContext(course, qid, env);
    for (const side of ["paper", "ms"] as const) {
      let s;
      try { s = claimSide(ctx, side); } catch { continue; }
      for (const r of formulaRuns(ctx, s)) {
        if (!r.typeset.ok) continue;
        const f = r.f, size = f.size, strokes = new Set(f.expect.filter((e) => e.k < 0).map((e) => e.x.toFixed(3)));
        const want = byPlace(f.expect.map((e) => ({ c: e.c, place: e.place, x: e.x, y: e.dy, s: e.share })), size);
        const tg = r.typeset.glyphs, got = byPlace(tg.map((g) => ({ c: g.c, place: g.place, x: g.x * size, y: g.y * size, s: g.s })), size);
        const code = new Map(tg.map((g) => [`${g.place}|${(g.x * size).toFixed(3)}`, g.c]));
        const xs = [...got.values()].flat().map((g) => g.x);
        const printed = new Map(f.glyphs.filter((g) => g.k >= 0 && g.dir === 0).map((g) => [g.box[0].toFixed(3), g]));
        for (const [p, ws] of want) {
          const gs = got.get(p);
          if (!gs || gs.map((g) => g.c).join("") !== ws.map((g) => g.c).join("")) continue;
          ws.forEach((w, k) => {                     // (a letter's printed bearings, under the code MathJax draws it by)
            const g = printed.get(w.x.toFixed(3)), cp = code.get(`${p}|${gs[k]!.x.toFixed(3)}`) ?? gs[k]!.c;
            if (!g || !/^\p{L}$/u.test(cp) || g.ink[2] <= g.ink[0]) return;
            const e = bearings.get(cp) ?? bearings.set(cp, { l: [], r: [], docs: new Set() }).get(cp)!;
            e.l.push((g.ink[0] - g.box[0]) / g.size); e.r.push((g.box[2] - g.ink[2]) / g.size); e.docs.add(s.doc);
          });
          for (let k = 0; k + 1 < ws.length; k++) {
            const a = gs[k]!, b = gs[k + 1]!;
            if (strokes.has(ws[k]!.x.toFixed(3)) || xs.some((x) => x > a.x + 0.01 && x < b.x - 0.01)) continue;
            if (RELATIONS.has(a.c) || RELATIONS.has(b.c) || SPACED.includes(a.c) || SPACED.includes(b.c)) continue;
            const d = ((ws[k + 1]!.x - ws[k]!.x) - (b.x - a.x)) / (size * (a.s ?? 1));
            if (Math.abs(d) > TYPED) continue;
            const cp = code.get(`${p}|${a.x.toFixed(3)}`) ?? a.c, key = /\d/.test(cp) ? `${cp}/${r.own.digits === "serif" ? "serif" : "sans"}` : PIECES[cp] ? `${PIECES[cp]}*` : cp;
            note(key, d, s.doc);
          }
        }
        for (const [p, ws] of want) {                // (each script's first glyph against the glyph before it in its base's place)
          const kind = p.split("/").pop(), parent = p.split("/").slice(0, -1).join("/"), gs = got.get(p), pw = want.get(parent), pg = got.get(parent);
          if ((kind !== "sub" && kind !== "sup") || !gs || !pw || !pg || gs.map((g) => g.c).join("") !== ws.map((g) => g.c).join("") || pg.map((g) => g.c).join("") !== pw.map((g) => g.c).join("")) continue;
          const at = pw.reduce((best, g, k) => (g.x < ws[0]!.x - 0.01 && (best < 0 || g.x > pw[best]!.x) ? k : best), -1);
          if (at < 0 || strokes.has(pw[at]!.x.toFixed(3))) continue;
          const base = pg[at]!, cp = code.get(`${parent}|${base.x.toFixed(3)}`) ?? base.c, b = PIECES[cp] ?? cp;
          const d = ((ws[0]!.x - pw[at]!.x) - (gs[0]!.x - base.x)) / (size * (base.s ?? 1));
          if (Math.abs(d) <= TYPED && !/\d/.test(b)) note(`${kind}:${b}`, d, s.doc);
        }
      }
    }
  }
}
const q = (xs: number[], p: number) => [...xs].sort((x, y) => x - y)[Math.floor(p * (xs.length - 1))]!;
const old = (fs.existsSync(FILE) ? JSON.parse(fs.readFileSync(FILE, "utf8")) : {}) as { advances?: Record<string, number>; sub?: Record<string, number>; sup?: Record<string, number> };
const table: Record<string, number> = { ...(old.advances ?? {}) }, scripts = { sub: { ...(old.sub ?? {}) }, sup: { ...(old.sup ?? {}) } };
const fence: Record<string, number> = { ...((old as { fence?: Record<string, number> }).fence ?? {}) };
for (const [key, { d, docs }] of [...found].sort((a, b) => Math.abs(median(b[1].d)) - Math.abs(median(a[1].d)))) {
  const m = median(d), side = (v: number) => Math.sign(v) === Math.sign(m) && Math.abs(v) >= KEEP;
  const ok = ((d.length >= MIN_PAIRS && docs.size >= MIN_DOCS) || (d.length >= FEW_PAIRS && docs.size >= MANY_DOCS)) && side(m) && side(q(d, 0.25)) && side(q(d, 0.75));
  if (Math.abs(m) >= KEEP && d.length >= 10) console.log(`${ok ? "fit " : "    "} ${JSON.stringify(key).padEnd(12)} median ${m.toFixed(3)} p25 ${q(d, 0.25).toFixed(3)} p75 ${q(d, 0.75).toFixed(3)} pairs ${d.length} docs ${docs.size}`);
  if (!ok || /^\d\//.test(key)) continue;           // (digits: their faces are the house font's and Termes's own)
  const script = /^(sub|sup):(.+)$/.exec(key);
  if (script) { const t = scripts[script[1] as "sub" | "sup"], cp = String(script[2]!.codePointAt(0)); t[cp] = Math.round(((t[cp] ?? 0) + m) * 1000) / 1000; continue; }
  if (key.endsWith("*")) { const cp = String(key.codePointAt(0)); fence[cp] = Math.round(((fence[cp] ?? 0) + m) * 1000) / 1000; continue; }
  const codes = [key];
  for (const c of codes) { const cp = String(c.codePointAt(0)); table[cp] = Math.round(((table[cp] ?? 0) + m) * 1000) / 1000; }
}
const ink: Record<string, [number, number]> = {};
for (const [cp, e] of [...bearings].sort((a, b) => a[0].codePointAt(0)! - b[0].codePointAt(0)!))
  if (e.l.length >= MIN_PAIRS && e.docs.size >= MIN_DOCS) ink[String(cp.codePointAt(0))] = [Math.round(median(e.l) * 1000) / 1000, Math.round(median(e.r) * 1000) / 1000];
if (args.includes("--write")) {
  fs.writeFileSync(FILE, JSON.stringify({ _: "each character's advance correction, the shift of a subscript or superscript set on it, and the space after a tall bracket built of pieces, em (tools/fit-mathjax.ts): the papers' against MathJax's; each letter's side bearings as printed (ink: its ink's left and right from its box, em)",
    advances: table, sub: scripts.sub, sup: scripts.sup, fence, ink }, null, 1) + "\n");
  console.log(`written: ${Object.keys(table).length} advances, ${Object.keys(scripts.sub).length} subscript and ${Object.keys(scripts.sup).length} superscript shifts, ${Object.keys(fence).length} fences, ${Object.keys(ink).length} letters' bearings`);
} else console.log(JSON.stringify({ advances: table, ...scripts, fence, ink }));
