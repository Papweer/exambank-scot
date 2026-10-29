// The catalogue and taxonomy as the site export builds them (pipeline/tools/export-site.ts), for test_classification.py
// to compare with Python's (tools/common.py catalogue, tools/taxonomy.py): node tools/tests/site_lists.ts COURSE…
import { loadCourse } from "../../pipeline/core/course.ts";
import { catalogue, taxonomy } from "../../pipeline/tools/export-site.ts";

const out: Record<string, unknown> = {};
for (const c of process.argv.slice(2)) {
  const course = loadCourse(c);
  out[c] = { taxonomy: taxonomy(course), catalogue: catalogue(course).map((e) => ({ id: e.id, also_in: e.also_in.length })) };
}
process.stdout.write(JSON.stringify(out));
