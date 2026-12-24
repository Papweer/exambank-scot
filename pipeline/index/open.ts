// A course's document opened with its measures, as the index reads it.

import type { Course } from "../core/course.ts";
import { docMeasures } from "../measures/document.ts";
import type { NameTable } from "../pdf/names.ts";
import { loadDoc } from "../pdf/page.ts";
import { ixDoc, type IxDoc } from "./doc.ts";

export function openDoc(course: Course, source: string, names: NameTable): IxDoc {
  const doc = loadDoc(course, source, names);
  return ixDoc(doc, docMeasures(doc, names));
}
