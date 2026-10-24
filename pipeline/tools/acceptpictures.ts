// Picture readings accepted unreviewed (the user, 2026-10-24): each course's formulas printed as bitmaps that were read
// whole (pdf/outlinereads.ts), accepted as read and marked auto, unless already accepted or rejected; the review page's
// Outlines tab lists them apart, to be gone over later. Run after the readings change, then convert.
//   node pipeline/tools/acceptpictures.ts COURSE…

import path from "node:path";
import { loadCourse } from "../core/course.ts";
import { readJsonOr } from "../core/json.ts";
import { buildNames } from "../pdf/names.ts";
import { acceptReadWhole, documentOutlines, type ReadCluster } from "../pdf/outlinereads.ts";
import { loadDoc } from "../pdf/page.ts";

const d = new Date(), p = (n: number) => String(n).padStart(2, "0");
const when = `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}`;
for (const c of process.argv.slice(2)) {
  const course = loadCourse(c), names = buildNames(course), reads = new Map<string, ReadCluster[]>();
  for (const src of course.sources()) {
    const found = documentOutlines(loadDoc(course, src, names));
    if (found.length) reads.set(src, found);
  }
  const review = readJsonOr<{ outlines?: Record<string, unknown> }>(path.join(course.dir, "review.json"), {});   // (rejections: never)
  const n = acceptReadWhole(course, reads, new Set(Object.keys(review.outlines ?? {})), when);
  console.log(`${c}: ${n} picture readings accepted unreviewed`);
}
