// A document's measures (stage1-text 4.4): its profile, text profile, furniture, totals and footer lines, made in one
// pass over its pages and kept as one record per document in the course's pipeline/cache/measures.sqlite.
//   docMeasures(doc, names) -> DocMeasures (from the cache when its stamp holds, else measured and cached)
//   measureDoc(doc) -> DocMeasures (measured); bodySize(measures)
// The stamp: the raw trace's key, the names' digest, this code and what it imports (the page model, rows, rule lines,
// the vocabulary), the vocabulary file and the course's course.json.

import path from "node:path";
import { pack, unpack } from "../core/packed.ts";
import { ROOT } from "../core/root.ts";
import { fileStamp, moduleStamp, stamp } from "../core/stamp.ts";
import { Store } from "../core/store.ts";
import { vocabulary } from "../core/vocabulary.ts";
import type { NameTable } from "../pdf/names.ts";
import type { DocModel } from "../pdf/page.ts";
import { rawKey } from "../pdf/raw.ts";
import { footerLine, furniture, type FurniturePage, type Total } from "./furniture.ts";
import { profile, type Profile } from "./profile.ts";
import { textProfile, type TextProfile } from "./textprofile.ts";

export interface DocMeasures {
  source: string; paper: boolean;
  profile: Profile;
  text: TextProfile;
  furniture: FurniturePage[];       // per page
  totals: Total[];                  // question totals "(9)" (papers)
  footer: Float64Array;             // per page: the footer line (common.footer_y)
}

/** the document's body size (pt), 11 where it shows none */
export const bodySize = (m: DocMeasures): number => m.profile.body.size ?? 11;

const MAGIC = 0x3153454d;           // "MES1", little-endian
const CODE = new URL("./document.ts", import.meta.url).href;
const stores = new Map<string, Store>();

export function measureDoc(doc: DocModel): DocMeasures {
  const prof = profile(doc), fu = furniture(doc, prof), v = vocabulary(doc.course);
  return { source: doc.source, paper: doc.course.parse(doc.source).kind === "paper", profile: prof, text: textProfile(doc, prof, fu.pages),
    furniture: fu.pages, totals: fu.totals, footer: Float64Array.from({ length: doc.pages }, (_, p) => footerLine(doc.page(p), v)) };
}

export function docMeasures(doc: DocModel, names: NameTable): DocMeasures {
  const course = doc.course, file = path.join(course.path.cache, "measures.sqlite");
  const store = stores.get(file) ?? stores.set(file, new Store(file, "measures")).get(file)!;
  const key = stamp(rawKey(course.pdf(doc.source)), names.digest, moduleStamp(CODE), fileStamp(path.join(ROOT, "shared", "vocabulary.json")),
    fileStamp(path.join(course.dir, "course.json")));
  const have = store.get(doc.source, key);
  if (have) {
    try { return unpack<DocMeasures>(have, MAGIC); } catch { /* (another kind of record: measured again) */ }
  }
  const out = measureDoc(doc);
  store.put(doc.source, key, pack(out, MAGIC));
  return out;
}
