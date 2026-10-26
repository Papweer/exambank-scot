// The merged parts of courses (docs/converter/3_structure.md, "Merged parts"): every pair of pieces whose printed
// content crosses their border, and what crosses it, from the index and the page models alone.
//   node pipeline/tools/shared.ts (--course C | --all-courses) [ids…]

import { parseArgs } from "node:util";
import { allCourses, loadCourse } from "../core/course.ts";
import { QuestionContext, workerEnv } from "../run/context.ts";
import { sharedGroups } from "../structure/shared.ts";

const { values, positionals } = parseArgs({ allowPositionals: true, options: { course: { type: "string", multiple: true }, "all-courses": { type: "boolean" } } });
const courses = values["all-courses"] ? allCourses() : values.course ?? [];
if (!courses.length) { process.stderr.write("usage: shared.ts (--course C | --all-courses) [ids…]\n"); process.exit(2); }
const env = workerEnv();
for (const c of courses) {
  const course = loadCourse(c);
  let n = 0;
  for (const id of positionals.length ? positionals : course.ids()) {
    const ctx = new QuestionContext(course, id, env), spec = ctx.spec();
    for (const [side, pieces] of [["paper", spec.pieces], ["ms", spec.msPieces]] as const) {
      if (!pieces.length) continue;
      const { why } = sharedGroups(ctx, pieces[0]!.regions[0]!.doc, pieces);
      for (const w of why) { n++; console.log(`${c} ${id} ${side} ${w}`); }
    }
  }
  console.log(`${c}: ${n} borders crossed`);
}
