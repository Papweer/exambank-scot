// Questions answered on a computer (docs/converter/2_index.md, "Questions on software"): a paper's cover names them,
// "Questions 5, 8 and 12 must be completed on software and then be printed" (Higher Applications of Mathematics). They
// stay in the index and its totals but are left out (Course.leftOut), as subjects.md has it: the site has no spreadsheet.
//   onSoftware(cover, questions) -> "part_q" of each question the cover names

const NAMES = /\bQuestions?\s+(\p{Nd}{1,2}(?:\s*(?:,|and)\s*\p{Nd}{1,2})*)\s+must\s+be\s+completed\s+on\s+software\b/iu;

export function onSoftware(cover: string, questions: readonly { part: number; q: number }[]): Set<string> {
  const named = (NAMES.exec(cover)?.[1] ?? "").match(/\p{Nd}+/gu)?.map(Number) ?? [];
  return new Set(questions.filter((q) => named.includes(q.q)).map((q) => `${q.part}_${q.q}`));
}
