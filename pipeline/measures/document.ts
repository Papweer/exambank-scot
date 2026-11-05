// A document's measures (docs/converter/1_reading.md, "Document measures"): its profile, text profile, furniture,
// totals, footer lines and the index's marks columns (index/doc.ts measureColumns), made in one pass over its pages and kept as one record per document in the course's
// pipeline/cache/measures.sqlite.
//   docMeasures(doc, names) -> DocMeasures (from the cache when its stamp holds, else measured and cached)
//   measureDoc(doc) -> DocMeasures (measured); bodySize(measures)
// The stamp: the document's (pdf/raw.ts docStamp: its trace, names and page model), this code and what it imports (the
// furniture, the profiles, the index's document view), the vocabulary file, sqa-font's metrics and the course's
// course.json.

import path from "node:path";
import { pack, unpack } from "../core/packed.ts";
import { DATA, fileStamp, moduleStamp, stamp } from "../core/stamp.ts";
import { Store } from "../core/store.ts";
import type { NameTable } from "../pdf/names.ts";
import type { DocModel } from "../pdf/page.ts";
import { docStamp } from "../pdf/raw.ts";
import { furniture } from "./furniture.ts";
import type { FurniturePage, Total } from "./furn.ts";
import { profile, type Profile } from "./profile.ts";
import { textProfile, type TextProfile } from "./textprofile.ts";
import { measureColumns, type IxColumns } from "../index/doc.ts";

export interface DocMeasures {
  source: string; paper: boolean;
  profile: Profile;
  text: TextProfile;
  furniture: FurniturePage[];       // per page
  totals: Total[];                  // question totals "(9)" (papers)
  footer: Float64Array;             // per page: the footer line
  numbers: Float64Array;            // per page: its number's top, printed alone at its foot (furniture.ts pageNumbers), else NaN
  columns: IxColumns;               // the marks columns and usual "MARKS" header the index reads (index/doc.ts, G9)
}

/** the document's body size (pt), 11 where it shows none */
export const bodySize = (m: DocMeasures): number => m.profile.body.size ?? 11;

const MAGIC = 0x3153454d;           // "MES1", little-endian
const CODE = new URL("./document.ts", import.meta.url).href;
const stores = new Map<string, Store>();

export function measureDoc(doc: DocModel): DocMeasures {
  const prof = profile(doc), fu = furniture(doc, prof);
  return { source: doc.source, paper: doc.course.parse(doc.source).kind === "paper", profile: prof, text: textProfile(doc, prof, fu.pages),
    furniture: fu.pages, totals: fu.totals, footer: fu.footer, numbers: fu.numbers, columns: measureColumns(doc, fu.pages) };
}

export function docMeasures(doc: DocModel, names: NameTable): DocMeasures {
  const course = doc.course, file = path.join(course.path.cache, "measures.sqlite");
  const store = stores.get(file) ?? stores.set(file, new Store(file, "measures")).get(file)!;
  const key = stamp(docStamp(course.pdf(doc.source), names), moduleStamp(CODE), fileStamp(DATA.vocabulary), fileStamp(DATA.metrics),
    fileStamp(path.join(course.dir, "course.json")));   // (metrics: sqa-font's kerning pairs count the document's kerning)
  const have = store.get(doc.source, key);
  if (have) {
    try { return unpack<DocMeasures>(have, MAGIC); } catch { /* (another kind of record: measured again) */ }
  }
  const out = measureDoc(doc);
  store.put(doc.source, key, pack(out, MAGIC));
  return out;
}
