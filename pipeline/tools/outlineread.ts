// A course's characters printed as outlines or pictures, read on a thread of its own (the development server's,
// tools/serve.ts, which must go on answering): a first read traces the course's PDFs, minutes; one after a font, the
// vocabulary or an acceptance changed reads them again, half a minute; else the disk caches, a second. The thread ends
// with its reading, taking the course's documents with it.
//   workerData: the course. Posts {done, total} as each document is read, then {reads: [[source, clusters]]}.

import { parentPort, workerData } from "node:worker_threads";
import { loadCourse } from "../core/course.ts";
import { buildNames } from "../pdf/names.ts";
import { documentOutlines, type ReadCluster } from "../pdf/outlinereads.ts";
import { loadDoc } from "../pdf/page.ts";

const course = loadCourse(workerData as string), sources = [...course.sources()], reads: [string, ReadCluster[]][] = [];
parentPort!.postMessage({ done: 0, total: sources.length });
const names = buildNames(course);
sources.forEach((source, k) => {
  const found = documentOutlines(loadDoc(course, source, names), names);
  if (found.length) reads.push([source, found]);
  parentPort!.postMessage({ done: k + 1, total: sources.length });
});
parentPort!.postMessage({ reads });
