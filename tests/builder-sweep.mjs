// Every past exam of the courses named (default: every course on the site) built whole in the paper builder, with
// answer space and its marking instructions (docs/site/pages.md, "Placing the questions"):
//   node tests/builder-sweep.mjs [course,course…]      (Chromium; a few minutes for every course)
// Fails on an answer space cut below its size, an answer grid row past its page, and anything running past a page's
// foot but a single printed page taller than the builder's page (a part with no break left to cut it at, first on its
// page). Those are listed, the questions to edit by hand to take less room (docs/site/pages.md, "Known problems").
import { chromium } from "playwright";
import { serveBuild } from "./serve.mjs";

const { base, close } = await serveBuild();
const browser = await chromium.launch(), page = await browser.newPage({ viewport: { width: 1400, height: 900 } });
const errors = [];
page.on("pageerror", e => errors.push(e.message));
await page.goto(`${base}`);
await page.waitForFunction(() => typeof C !== "undefined" && C);
const courses = process.argv[2]?.split(",") || await page.evaluate(() => SITE.courses.map(c => c.id));
let failed = 0, exams = 0;
const tall = [];
for (const course of courses) {
  await page.evaluate(c => loadCourse(c), course);
  const papers = await page.evaluate(() => {                 // (each exam: its questions in the paper's order)
    const by = {};
    for (const e of C.entries) if (!e.local) (by[`${seriesOf(e).folder}_${year(e)}`] ||= []).push(e);
    return Object.entries(by).map(([k, es]) => [k, es.sort((a, b) => (a.source.section || "").localeCompare(b.source.section || "") || a.source.q - b.source.q).map(e => e.id)]);
  });
  for (const [exam, ids] of papers) {
    exams++;
    const r = await page.evaluate(async ids => {
      Object.assign(state, { basket: ids });
      for (const m of [BD.keep, BD.space, BD.breaks, BD.pbreaks]) m.clear();
      Object.assign(BD.L, { space: true, booklets: true });
      await need(ids);
      const out = { bad: [], tall: [] }, short = id => id.replace(/^.*_(p\d_q\d+)$/, "$1");
      for (const answers of [false, ...bdAnswerBooks() ? [true] : []]) for (const b of bdBooklets(answers)) b.pages.forEach((pg, k) => {
        const at = `${answers ? "answer booklet " : ""}${b.n}, page ${k + 1}`;
        if (pg.kind === "grid" && 132.5 + pg.ids.length * 24.1 > 790) out.bad.push(`${at}: the grid's rows run past the page`);
        if (pg.kind !== "questions") return;
        for (const bl of pg.blocks) {
          if (!bl.el && bl.item && !pg.spaces && bl.h < Math.min(bdSpaceOf(bl.item, bl.part), bdMaxSpace()) - 0.5) out.bad.push(`${at}: ${short(bl.item)} (${bl.part})'s space cut`);
          const end = bl.y + bl.h - (bl.gap || 0);
          if (end <= pg.g.bottom + 0.5) continue;
          const q = bl.item && printed(C.q[bl.item]), cuts = bl.frame && q ? bdCutsOf(bl.frame, q, q.style) : [];
          const first = !pg.blocks.some(x => x.item && x.y < bl.y);
          (first && !cuts.length ? out.tall : out.bad).push(`${at}: ${bl.item ? `${short(bl.item)} (${bl.part})` : bl.head} runs ${Math.round(end - pg.g.bottom)} pt past the foot`);
        }
      });
      bdSchemePages().forEach((a4, k) => {
        const items = [...a4.querySelectorAll(".bd-msblock")];
        items.forEach(w => {
          const end = parseFloat(w.style.top) + (parseFloat(w.firstChild.style.height) || 0);
          if (end <= BD_MSBOTTOM + 0.5) return;
          const first = items.filter(x => x.dataset.item)[0] === w;
          (first ? out.tall : out.bad).push(`marking instructions, page ${k + 1}: ${w.dataset.item ? short(w.dataset.item) : "a table"} runs ${Math.round(end - BD_MSBOTTOM)} pt past the foot`);
        });
      });
      return out;
    }, ids);
    for (const t of r.tall) tall.push(`${course} ${exam}, ${t}`);
    if (r.bad.length) { failed += r.bad.length; console.log(`FAIL ${course} ${exam}\n  ${r.bad.join("\n  ")}`); }
  }
}
for (const e of errors) { failed++; console.log(`FAIL page error: ${e}`); }
console.log(`${tall.length} printed pages taller than the builder's (to edit by hand):\n  ${tall.join("\n  ")}`);
console.log(failed ? `${failed} failed, ${exams} exams` : `all passed, ${exams} exams`);
await browser.close();
close();
process.exit(failed ? 1 : 0);
