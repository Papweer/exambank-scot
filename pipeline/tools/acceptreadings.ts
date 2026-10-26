// Outline and picture readings accepted unreviewed (the user: pictures 2026-10-24, outline characters 2026-10-26): each
// course's clusters read surely (pdf/outlinereads.ts: read whole and well, in a line of printed text), a formula printed
// as a bitmap or characters drawn as outlines, accepted as read and marked auto, unless the user accepted or rejected
// them (an auto one follows its reading: run again after the reader changes, then convert); the review page's Outlines
// tab lists them apart, to be gone over later, and the rest as ever.
//   node pipeline/tools/acceptreadings.ts COURSE…

import path from "node:path";
import { loadCourse } from "../core/course.ts";
import { readJsonOr } from "../core/json.ts";
import { buildNames } from "../pdf/names.ts";
import { acceptUnseen, documentOutlines, readSurely, type ReadCluster } from "../pdf/outlinereads.ts";
import { loadDoc } from "../pdf/page.ts";

const d = new Date(), p = (n: number) => String(n).padStart(2, "0");
const when = `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}`;
for (const c of process.argv.slice(2)) {
  const course = loadCourse(c), names = buildNames(course), sure = new Map<string, ReadCluster[]>();
  for (const src of course.sources()) {
    const doc = loadDoc(course, src, names), found = documentOutlines(doc, names).filter((cl) => readSurely(doc.page(cl.page), cl));
    if (found.length) sure.set(src, found);
  }
  const review = readJsonOr<{ outlines?: Record<string, unknown> }>(path.join(course.dir, "review.json"), {});   // (rejections: never)
  const { accepted, dropped } = acceptUnseen(course, sure, new Set(Object.keys(review.outlines ?? {})), when);
  console.log(`${c}: ${accepted} readings accepted unreviewed (new or read anew), ${dropped} unreviewed ones dropped (no longer read surely)`);
}
