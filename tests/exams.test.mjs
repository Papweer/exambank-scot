// Every course's exams built whole in the paper builder, with answer space and its marking instructions (docs/site/
// pages.md, "Placing the questions"): each series' first and last exam, the two ends of its papers' shape. Fails on an
// answer space cut below its size, an answer grid row past its page, and anything past a page's foot; what is drawn
// smaller as even a page opened for it is too short is allowed.
import { web, assert } from "./site.mjs";
import fs from "node:fs";

const DATA = new URL("../site/data/", import.meta.url);
const courses = JSON.parse(fs.readFileSync(new URL("courses.json", DATA))).map(c => c.id).filter(c => fs.existsSync(new URL(`${c}/index.json`, DATA)));

for (const level of ["n5", "higher", "ah"]) web(`${level} courses: each series' first and last exam built whole, nothing cut or past a page's foot`, { at: "about", timeout: 180000 }, async page => {
  const bad = await page.evaluate(async courses => { const out = []; for (const course of courses) {
    await loadCourse(course);
    const by = {}, series = {};
    for (const e of C.entries) if (!e.local) (by[`${seriesOf(e).folder}_${year(e)}`] ||= []).push(e);
    for (const k of Object.keys(by).sort()) (series[k.replace(/_\d+$/, "")] ||= []).push(k);
    const exams = Object.values(series).flatMap(ks => [...new Set([ks[0], ks.at(-1)])]);
    const short = id => id.replace(/^.*_(p\d_q\d+)$/, "$1");
    for (const exam of exams) {
      const ids = by[exam].sort((a, b) => (a.source.section || "").localeCompare(b.source.section || "") || a.source.q - b.source.q).map(e => e.id);
      Object.assign(state, { basket: ids });
      for (const m of [BD.keep, BD.space, BD.breaks, BD.pbreaks]) m.clear();
      Object.assign(BD.L, { space: true, booklets: true, sheets: Object.fromEntries(C.sheets.map(s => [s.id, !s.separate])) }, BD_EXAM);   // (the exam whole:
                                                              //  its sheets, grid and pages, which a new paper has none of)
      await need(ids);
      for (const answers of [false, ...bdAnswerBooks() ? [true] : []]) for (const b of bdBooklets(answers)) b.pages.forEach((pg, k) => {
        const at = `${course} ${exam}, ${answers ? "answer booklet " : ""}${b.n}, page ${k + 1}`;
        if (pg.kind === "grid" && 132.5 + pg.ids.length * 24.1 > 790) out.push(`${at}: the grid's rows run past the page`);
        if (pg.kind !== "questions") return;
        for (const bl of pg.blocks) {
          if (!bl.el && !bl.draw && bl.item && !pg.spaces && b.def.answers && bl.h < Math.min(bdSpaceOf(bl.item, bl.part), bdMaxSpace()) - 0.5) out.push(`${at}: ${short(bl.item)} (${bl.part})'s space cut`);
          const end = bl.y + bl.h - (bl.gap || 0);
          if (end > pg.g.bottom + 0.5 && bl.head !== "end") out.push(`${at}: ${bl.item ? `${short(bl.item)} (${bl.part})` : bl.head} runs ${Math.round(end - pg.g.bottom)} pt past the foot`);
        }
      });
      bdSchemePages().forEach((a4, k) => {
        const foot = +a4.dataset.bottom;
        for (const w of a4.querySelectorAll(".bd-msblock")) {
          const el = w.firstChild, end = parseFloat(w.style.top) + (parseFloat(el.style.height) || 0) * (el._z || 1);
          if (end > foot + 0.5) out.push(`${course} ${exam}, marking instructions, page ${k + 1}: ${w.dataset.item ? short(w.dataset.item) : "a table"} runs ${Math.round(end - foot)} pt past the foot`);
        }
      });
    }
  } return out; }, courses.filter(c => c.startsWith(`${level}-`)));
  assert.deepEqual(bad, []);
});
