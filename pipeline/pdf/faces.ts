// What each font of the papers is for (stage1-pdf 4.3, from faces.py). The face table (shared/vocabulary.json "faces")
// names the papers' fonts by family; what a family is for is behaviour, here.
//   familyOf(name) -> Family; baseName(name): the name without its subset tag
//   FAMILIES: each family's role, encoding and formula face

import path from "node:path";
import { readJson } from "../core/json.ts";
import { ROOT } from "../core/root.ts";
import type { Encoding } from "./symbols.ts";

export type Family = "house" | "sans" | "text-serif" | "serif" | "word-maths" | "mathtype" | "maths-extra" | "greek"
  | "symbol" | "code" | "wingdings" | "wingdings2" | "wingdings3" | "zapf-dingbats" | "chem" | "barcode" | "other";
export type Role = "text" | "maths" | "symbol" | "dingbat" | "furniture";

export interface FamilyInfo {
  role: Role;             // its glyphs' role, unless it is a document's body or a course's code face (serif)
  encoding: Encoding;     // how its codes read (symbols.ts)
  face: "serif" | "sans" | "look" | null;   // how a formula's letters in it look: by its table face, measured, none
}

export const FAMILIES: Readonly<Record<Family, FamilyInfo>> = {
  house: { role: "text", encoding: null, face: "sans" },             // the house sans: compared, never re-set
  sans: { role: "text", encoding: null, face: "sans" },              // other sans faces, re-set in sqa-font
  "text-serif": { role: "text", encoding: null, face: "serif" },     // the old papers' serif and their headings' face
  serif: { role: "maths", encoding: null, face: "serif" },           // old schemes' body; MathType's letters elsewhere
  "word-maths": { role: "maths", encoding: null, face: "serif" },    // Word's equation font
  mathtype: { role: "maths", encoding: null, face: "look" },         // MathType's anonymous fonts
  "maths-extra": { role: "maths", encoding: "maths-extra", face: null },
  greek: { role: "maths", encoding: null, face: null },
  symbol: { role: "symbol", encoding: "symbol", face: null },
  code: { role: "text", encoding: null, face: null },                // monospaced: code, set in sqa-code
  wingdings: { role: "dingbat", encoding: "wingdings", face: null },
  wingdings2: { role: "dingbat", encoding: "wingdings2", face: null },
  wingdings3: { role: "dingbat", encoding: "wingdings3", face: null },
  "zapf-dingbats": { role: "dingbat", encoding: null, face: null },
  chem: { role: "text", encoding: "chem", face: null },              // the chemistry society's arrows
  barcode: { role: "furniture", encoding: null, face: null },
  other: { role: "text", encoding: null, face: "look" },             // display faces, unnamed TrueType, old maths fonts
};

const TABLE: { match: RegExp; family: Family }[] = readJson<{ faces: { match: string; family: Family }[] }>(
  path.join(ROOT, "shared", "vocabulary.json")).faces.map((r) => {
  if (!(r.family in FAMILIES)) throw new Error(`shared/vocabulary.json faces: no family ${r.family}`);
  return { match: new RegExp(r.match, "i"), family: r.family };
});

/** the name without its subset tag: six characters and "+" (PyMuPDF's JM_font_name, which every name in Python's
 *  glyphs went through) */
export function baseName(name: string): string {
  return name.indexOf("+") === 6 ? name.slice(7) : name;
}

const families = new Map<string, Family>();

export function familyOf(name: string): Family {
  let f = families.get(name);
  if (f === undefined) {
    const base = baseName(name);
    f = TABLE.find((r) => r.match.test(base))?.family ?? "other";
    families.set(name, f);
  }
  return f;
}
