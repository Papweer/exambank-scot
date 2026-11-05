// What each font of the papers is for (docs/converter/1_reading.md, "Fonts and faces"). The face table
// (shared/vocabulary.json "faces") names the papers' fonts by family; what a family is for is behaviour, here.
//   familyOf(name) -> Family; baseName(name): the name without its subset tag
//   FAMILIES: each family's role, encoding and formula face; lookOf(family): "sans", "serif" or none; TIMES: the families
//   set in sqa-serif as text
//   isHouse(font), isTrebuchetMS(font), isTimesNewRoman(name), isCourierNew(name), isBlack(name): what a font is beyond
//   its family (its name; the face table's family first)

import path from "node:path";
import { readJson } from "../core/json.ts";
import { ROOT } from "../core/root.ts";
import type { Encoding } from "./symbols.ts";

export type Family = "house" | "sans" | "text-serif" | "serif" | "word-maths" | "mathtype" | "maths-extra" | "euclid-one" | "double-struck" | "greek"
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
  "euclid-one": { role: "maths", encoding: "euclid-one", face: null },   // MathType's Euclid Math One: its arrows and relations (↿)
  "double-struck": { role: "maths", encoding: "double-struck", face: null },   // MathType's Euclid Math Two: its capitals ℝ, ℤ…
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

/** a family's look as text: the house face and other sans "sans"; Times and its kin "serif" (the old papers' serif, the
 *  old schemes' body, Word's equation font); else null */
export const lookOf = (f: Family): "sans" | "serif" | null => { const face = FAMILIES[f].face; return face === "sans" || face === "serif" ? face : null; };
/** Times as text: set in sqa-serif where printed (an old scheme's body, a house paper's Times), not Word's equation font */
export const TIMES: readonly Family[] = ["serif", "text-serif"];

/** the house face: Trebuchet 2010, sqa-font's own design and widths */
export const isHouse = (f: { family: Family }): boolean => f.family === "house";
/** Trebuchet MS, any cut: sqa-font's design on other widths */
export const isTrebuchetMS = (f: { name: string; family: Family }): boolean => f.family === "sans" && /trebuchet/i.test(f.name);
/** Times New Roman (not the base-14 Times, which a viewer fills with its own) */
export const isTimesNewRoman = (name: string): boolean => /times ?new ?roman/i.test(name);
/** Courier New (not the base-14 Courier, a viewer's heavier one) */
export const isCourierNew = (name: string): boolean => /courier ?new/i.test(name);
/** Acrobat's fallback for a font a paper's Word equation lacked: its signs and digits are the formula's, no figure's face */
export const isFallback = (name: string): boolean => /adobefanheiti/i.test(name);
/** a Black or Heavy cut: a weight sqa-font has not */
export const isBlack = (name: string): boolean => /black|heavy/i.test(name);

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
