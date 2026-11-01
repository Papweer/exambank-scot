// A character as a reading and a drawing are compared (docs/converter/4_formulas.md, "Checking formulas"): maths italic
// letters as letters, minus signs, dots and spaces alike.
//   canon(c)

const CANON: Readonly<Record<string, string>> = { "\u2219": "·", "\u22c5": "·", "\u2022": "·", "\u00b7": "·", "\u2212": "−", "\u2013": "−", "\uf02d": "−",
  "\u00a0": " ", "\u202f": " ", "\u2009": " ", "\u200a": " ", "\u2002": " ", "\u2003": " ", "\u2006": " ", "\u2018": "'", "\u2019": "'",
  "\u201c": "\"", "\u201d": "\"", "\ufb01": "fi", "\ufb02": "fl", "\u2223": "|", "\u02b9": "\u2032", "\u00d7": "×", "\u2a2f": "×", "\u2206": "Δ", "\u00b5": "μ", "Ɛ": "ε", "Є": "ε" };

/** a character as both sides are compared: maths italic letters as letters, minus signs, dots and spaces alike */
export function canon(c: string): string {
  let t = [...c.normalize("NFKC").normalize("NFC")].map((x) => CANON[x] ?? x).join("");
  t = t.replace(/[\x00-\x08\x0b-\x1f\x7f]/g, "�").replace(/^ (?=\p{Mn})/u, "");   // (maths alphanumerics are letters already: NFKC; a spacing
                                                                                     //  accent, ¯ ´, NFKC's space and combining mark: the mark)
  return t.replace(/-/g, "−").replace(/–/g, "−").replace(/⟶/g, "→").replace(/⟹/g, "⇒").replace(/⥮/g, "↿⇂");
}
