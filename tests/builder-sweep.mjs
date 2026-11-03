// Every past exam of the courses named (default: every course on the site) built whole in the paper builder, with
// answer space and its marking instructions (docs/site/pages.md, "Placing the questions"):
//   node tests/builder-sweep.mjs [course,course…]      (Chromium; a few minutes for every course)
// Fails on an answer space cut below its size, an answer grid row past its page, and anything running past a page's
// foot. Lists the pages opened for a single printed page taller than the builder's (bdTall), and what is drawn smaller
// as even that page is too short for it (docs/site/pages.md, "Placing the questions").
import { chromium } from "playwright";
import { serveBuild } from "./serve.mjs";

const { base, close } = await serveBuild();
const browser = await chromium.launch(), page = await browser.newPage({ viewport: { width: 1400, height: 900 } });
const errors = [];
page.on("pageerror", e => errors.push(e.message));
await page.goto(`${base}`);                                  // (the landing page: no course yet, each loaded below)
await page.waitForFunction(() => typeof SITE !== "undefined" && document.querySelector(".landing, .hm"));
const courses = process.argv[2]?.split(",") || await page.evaluate(() => SITE.courses.map(c => c.id));
let failed = 0, exams = 0, opened = 0, msOpened = 0;
const small = [];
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
      Object.assign(BD.L, { space: true, booklets: true, sheets: Object.fromEntries(C.sheets.map(s => [s.id, !s.separate])) }, BD_EXAM);   // (the exam whole:
                                                              //  its sheets, grid and pages, which a new paper has none of)
      await need(ids);
      const out = { bad: [], small: [], opened: 0, msOpened: 0 }, short = id => id.replace(/^.*_(p\d_q\d+)$/, "$1"), pc = s => `${Math.round(s * 1000) / 10}%`;
      for (const answers of [false, ...bdAnswerBooks() ? [true] : []]) for (const b of bdBooklets(answers)) b.pages.forEach((pg, k) => {
        const at = `${answers ? "answer booklet " : ""}${b.n}, page ${k + 1}`;
        if (pg.kind === "grid" && 132.5 + pg.ids.length * 24.1 > 790) out.bad.push(`${at}: the grid's rows run past the page`);
        if (pg.kind !== "questions") return;
        if (pg.g.lift != null) out.opened++;
        for (const bl of pg.blocks) {
          if (!bl.el && !bl.draw && bl.item && !pg.spaces && b.def.answers && bl.h < Math.min(bdSpaceOf(bl.item, bl.part), bdMaxSpace()) - 0.5) out.bad.push(`${at}: ${short(bl.item)} (${bl.part})'s space cut`);
          if (bl.scale) out.small.push(`${at}: ${short(bl.item)} (${bl.part}) drawn at ${pc(bl.scale)}`);
          const end = bl.y + bl.h - (bl.gap || 0);
          if (end > pg.g.bottom + 0.5 && bl.head !== "end") out.bad.push(`${at}: ${bl.item ? `${short(bl.item)} (${bl.part})` : bl.head} runs ${Math.round(end - pg.g.bottom)} pt past the foot`);
        }
      });
      bdSchemePages().forEach((a4, k) => {
        const foot = +a4.dataset.bottom;
        if (foot > BD_MSBOTTOM) out.msOpened++;
        for (const w of a4.querySelectorAll(".bd-msblock")) {
          const el = w.firstChild, end = parseFloat(w.style.top) + (parseFloat(el.style.height) || 0) * (el._z || 1);
          if (el._z) out.small.push(`marking instructions, page ${k + 1}: ${short(w.dataset.item)} drawn at ${pc(el._z)}`);
          if (end > foot + 0.5) out.bad.push(`marking instructions, page ${k + 1}: ${w.dataset.item ? short(w.dataset.item) : "a table"} runs ${Math.round(end - foot)} pt past the foot`);
        }
      });
      return out;
    }, ids);
    opened += r.opened; msOpened += r.msOpened;
    for (const t of r.small) small.push(`${course} ${exam}, ${t}`);
    if (r.bad.length) { failed += r.bad.length; console.log(`FAIL ${course} ${exam}\n  ${r.bad.join("\n  ")}`); }
  }
}
for (const e of errors) { failed++; console.log(`FAIL page error: ${e}`); }
console.log(`${opened} question pages and ${msOpened} marking-instruction pages opened for a printed page taller than the builder's; ${small.length} drawn smaller to fit even so${small.length ? `:\n  ${small.join("\n  ")}` : ""}`);
console.log(failed ? `${failed} failed, ${exams} exams` : `all passed, ${exams} exams`);
await browser.close();
close();
process.exit(failed ? 1 : 0);
