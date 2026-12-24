// Papers read by their series' layout definition, beside the index (docs/converter/run_and_tools.md, "readlayout").
//   node pipeline/tools/readlayout.ts COURSE… [--paper P] [--out DIR]   each paper's problems; what it read written to DIR
//   node pipeline/tools/readlayout.ts COURSE… --show SERIES             the definition with its shared layout filled in

import fs from "node:fs";
import path from "node:path";
import { parseArgs } from "node:util";
import { loadCourse } from "../core/course.ts";
import { indexText } from "../index/write.ts";
import { buildNames } from "../pdf/names.ts";
import { layoutOf } from "../reader/layout.ts";
import { readByLayout } from "../reader/read.ts";

const { values, positionals } = parseArgs({ allowPositionals: true, options: { paper: { type: "string" }, out: { type: "string" }, show: { type: "string" } } });
if (!positionals.length) { process.stderr.write("usage: readlayout.ts COURSE… [--paper P] [--out DIR] | COURSE… --show SERIES\n"); process.exit(2); }
for (const id of positionals) {
  const course = loadCourse(id);
  if (values.show) {
    const defined = course.config.series.map((s) => s.id).filter((s) => layoutOf(course, s));
    if (defined.includes(values.show)) console.log(JSON.stringify(layoutOf(course, values.show), null, 2));
    else { process.stderr.write(`${id}: no layout definition for "${values.show}" (defined: ${defined.join(", ") || "none"})\n`); process.exitCode = 1; }
    continue;
  }
  const names = buildNames(course), papers = course.papers().filter((p) => (!values.paper || p === values.paper) && layoutOf(course, course.series(`${p}_paper`).id, p));
  if (!papers.length) { console.log(`${id}: no ${values.paper ? `paper "${values.paper}"` : "paper"} with a layout definition`); if (values.paper) process.exitCode = 1; }
  for (const paper of papers) {
    const { file, problems } = readByLayout(course, paper, names)!;
    console.log([`${id} ${paper}: ${file.questions.length} questions, ${problems.length || "no"} problems`, ...problems.map((p) => `  ${p}`)].join("\n"));
    if (problems.length) process.exitCode = 1;
    if (values.out) { fs.mkdirSync(path.join(values.out, id), { recursive: true }); fs.writeFileSync(path.join(values.out, id, `${paper}.json`), indexText(file)); }
  }
}
