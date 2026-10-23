// The area rule fitted on the review verdicts (stage2-output 5.8, task 7.9): for each paper side the user judged whose
// verdict still holds (its digest is the side's now), the largest unexplained blob among its words (em², from the
// course's last captures), then how many OK sides and how many wrong ones each AREA from 0.001 to 0.02 em² flags.
//   node pipeline/tools/fit-area.ts (--course C | --all-courses) [--shown 10]
// The pick is the largest AREA that still flags every side marked wrong for what its words show (a note about answer
// space, labels, marks or regions is another cause), then the OK sides it flags, each to explain.
// Every compared house paper side's largest blob is listed too (its distribution: where the words that fail stand).

import fs from "node:fs";
import path from "node:path";
import { parseArgs } from "node:util";
import { allCourses, loadCourse } from "../core/course.ts";
import { compareQuestion } from "../compare/report.ts";
import { AREA } from "../compare/frame.ts";
import type { DrawMeta } from "../compare/browser.ts";
import { QuestionContext, workerEnv } from "../run/context.ts";
import { verdictStates } from "./verdicts.ts";

export const SWEEP = [0.001, 0.002, 0.003, 0.004, 0.005, 0.006, 0.008, 0.01, 0.0125, 0.015, 0.02];

const { values } = parseArgs({ options: { course: { type: "string", multiple: true }, "all-courses": { type: "boolean" }, shown: { type: "string" } } });
const courses = values["all-courses"] ? allCourses() : values.course ?? [];
if (!courses.length) { process.stderr.write("usage: fit-area.ts (--course C | --all-courses) [--shown 10]\n"); process.exit(2); }
const env = workerEnv(), judged: { key: string; status: string; note: string; area: number; word: string }[] = [], all: number[] = [];
for (const c of courses) {
  const course = loadCourse(c), dir = path.join(course.path.cache, "captures");
  if (!fs.existsSync(dir)) continue;
  const holds = new Map(verdictStates(course).filter((v) => v.state === "holds" && v.key.endsWith(":paper")).map((v) => [v.key.split(":")[0]!, v.verdict]));
  for (const f of fs.readdirSync(dir).filter((x) => x.endsWith(".json")).sort()) {
    const id = f.slice(0, -5), meta = JSON.parse(fs.readFileSync(path.join(dir, f), "utf8")) as DrawMeta;
    const pngs = meta.columns.map((_, k) => new Uint8Array(fs.readFileSync(path.join(dir, `${id}-${k}.png`))));
    let most = 0, word = "", checked = false;
    compareQuestion(new QuestionContext(course, id as never, env), { ...meta, frames: meta.frames.filter((m) => m.key.startsWith("paper/")) }, pngs, { digest: null, checker: "" },
      { onWord: (w) => { checked = true; if (w.area > most) { most = w.area; word = w.text; } } });
    if (!checked) continue;                           // (no word checked: a side not in the house face)
    all.push(most);
    const v = holds.get(id);
    if (v) judged.push({ key: `${c}/${id}`, status: v.status, note: v.note ?? "", area: most, word });
  }
}
all.sort((a, b) => a - b);
const q = (p: number) => all[Math.min(all.length - 1, Math.floor(p * all.length))]!;
console.log(`${all.length} house paper sides compared; their largest blob: median ${q(0.5).toFixed(4)}, 90% ${q(0.9).toFixed(4)}, 99% ${q(0.99).toFixed(4)} em²`);
const STRUCTURE = /space|part|label|mark|region|missing|number|order|scheme/i;   // (a wrong verdict for a cause the words cannot show)
const ok = judged.filter((j) => j.status === "ok"), wrong = judged.filter((j) => j.status === "wrong" && !STRUCTURE.test(j.note));
const others = judged.filter((j) => j.status === "wrong" && STRUCTURE.test(j.note));
console.log(`${judged.length} judged sides whose verdict holds: ${ok.length} OK, ${wrong.length} wrong`);
for (const a of SWEEP) console.log(`  AREA ${a.toFixed(4)}: ${ok.filter((j) => j.area >= a).length} OK sides flagged, ${wrong.filter((j) => j.area >= a).length} of ${wrong.length} wrong${a === AREA ? "   (now)" : ""}`);
const pick = wrong.length ? Math.max(...SWEEP.filter((a) => wrong.every((j) => j.area >= a)), 0) : null;
console.log(pick === null ? "no wrong side to fit on: AREA stays" : `the largest AREA flagging every wrong side: ${pick}`);
for (const j of [...ok].sort((a, b) => b.area - a.area).slice(0, Number(values.shown ?? 10))) console.log(`  OK ${j.key} ${j.area.toFixed(4)} "${j.word}"`);
for (const j of wrong) console.log(`  wrong ${j.key} ${j.area.toFixed(4)} "${j.word}": ${j.note}`);
for (const j of others) console.log(`  wrong for another cause (not counted) ${j.key}: ${j.note}`);
