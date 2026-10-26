// Multiple-choice option letters (docs/converter/3_structure.md, "Option letters"; options.py's _letter and _choose):
// which of a multiple-choice piece's lone letters are its options' (one of each of the course's letters, set in line)
// and which are a diagram's (an ammeter's A, a graph's curves labelled A to D). The figures step leaves the options'
// letters to the options (assemble/options.ts), which group what each holds.
//   optionLetter(text, keys) -> the letter a text is, alone (Symbol's Α, Β, Ε as A, B, E), or null
//   chooseLetters(cands, keys) -> {key: candidate} or null: one letter of each key read in order along rows of
//     letters or down columns (a list, a row, a grid of graphs), all in one column, else two, else any (a grid with E
//     centred under it); where a letter is printed twice, the choice spanning the least height

export const ROW = 5.0;             // pt: letters whose tops are this close are one row (columns: lefts this close)
export const TOL = 3.0;             // pt: a letter's reach left and up of what its option holds
const COLUMN = 2.0;                 // pt: letters this close in x are one column of a list
const MOST = 8;                     // candidates: more is a diagram's lettering, not options

export interface Letter { key: string; x: number; y: number }

const LOOKALIKE: Record<string, string> = { "Α": "A", "Β": "B", "Ε": "E" };   // (Symbol's capitals, as printed: old AH Chemistry
                                                                            //  2010 Q22's table keyed Α, Β, C, D)
export function optionLetter(text: string, keys: string): string | null {
  const t = text.trim(), k = LOOKALIKE[t] ?? t;
  return t.length === 1 && keys.includes(k) ? k : null;
}

/** each value's band: values sorted, a new band where the gap to the last exceeds `gap` (rows by their tops, not by
 *  round(y / 5) bins, which split a row at a bin's edge) */
function bands(vs: readonly number[], gap: number): Map<number, number> {
  const out = new Map<number, number>();
  let band = -1, last = -Infinity;
  for (const v of [...new Set(vs)].sort((a, b) => a - b)) { if (v - last > gap) band++; out.set(v, band); last = v; }
  return out;
}

function oneEach<T extends Letter>(objs: readonly T[], keys: string): Record<string, T> | null {
  const per = [...keys].map((k) => objs.filter((o) => o.key === k));
  if (per.some((v) => !v.length) || objs.length > MOST) return null;
  let best: { span: number; got: T[] } | null = null;
  const pick = (i: number, got: T[]): void => {
    if (i === per.length) {
      const row = bands(got.map((o) => o.y), ROW), col = bands(got.map((o) => o.x), ROW);
      const rows = [...got].sort((a, b) => row.get(a.y)! - row.get(b.y)! || a.x - b.x).map((o) => o.key).join("");
      const cols = [...got].sort((a, b) => col.get(a.x)! - col.get(b.x)! || a.y - b.y).map((o) => o.key).join("");
      if (rows !== keys && cols !== keys) return;
      const span = Math.max(...got.map((o) => o.y)) - Math.min(...got.map((o) => o.y));
      if (!best || span < best.span) best = { span, got: [...got] };
      return;
    }
    for (const o of per[i]!) pick(i + 1, [...got, o]);
  };
  pick(0, []);
  return best ? Object.fromEntries([...keys].map((k, i) => [k, (best as { got: T[] }).got[i]!])) : null;
}

export function chooseLetters<T extends Letter>(cands: readonly T[], keys: string): Record<string, T> | null {
  const columns: T[][] = [];
  for (const o of [...cands].sort((a, b) => a.x - b.x)) {
    const col = columns.find((c) => Math.abs(c[0]!.x - o.x) <= COLUMN);
    if (col) col.push(o); else columns.push([o]);
  }
  for (const col of columns) { const got = oneEach(col, keys); if (got) return got; }
  for (let a = 0; a < columns.length; a++) for (let b = a + 1; b < columns.length; b++) {
    const got = oneEach([...columns[a]!, ...columns[b]!], keys);
    if (got) return got;
  }
  return oneEach(cands, keys);
}
