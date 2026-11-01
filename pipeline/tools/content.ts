// What a question says, apart from where it stands (docs/converter/run_and_tools.md, "regress"): its formulas, its words
// and how many text objects hold them. A change is landed on a reading of these: tests and counts pass with a word lost,
// and words and LaTeX stay the same while a line falls into pieces, which only the number of text objects shows.
//   contentOf(q) -> { tex, words, texts }: pieces, scheme and scheme head; a paragraph's runs read as one, as a run may
//     end inside a word
//   contentChange(id, a, b) -> what changed between two exports of a question, null if nothing it says did
//   Change: gone, come (formulas), wordsGone, wordsCome, texts [before, after]

export interface Content { tex: string[]; words: string[]; texts: number }
export interface Change { id: string; gone: string[]; come: string[]; wordsGone: string[]; wordsCome: string[]; texts: [number, number] }

const SIDES = ["pieces", "ms", "ms_head"];
const NOT_SAID: ReadonlySet<string> = new Set(["maths", "source", "credits", "runs"]);   // (typesets, places; runs: read by paragraph)

export function contentOf(q: Readonly<Record<string, unknown>>): Content {
  const out: Content = { tex: [], words: [], texts: 0 }, say = (s: string) => out.words.push(...s.split(/\s+/u).filter(Boolean));
  const walk = (o: unknown): void => {
    if (Array.isArray(o)) { o.forEach(walk); return; }
    if (!o || typeof o !== "object") return;
    const v = o as Record<string, unknown>;
    if (v.t === "text") out.texts++;
    if (typeof v.tex === "string") out.tex.push(v.tex);
    if (typeof v.s === "string") say(v.s);
    if (Array.isArray(v.runs)) {
      let line = "";
      for (const r of v.runs as Record<string, unknown>[]) {
        if (typeof r.s === "string") line += r.s;
        else { say(line); line = ""; walk(r); }     // (a formula parts the words either side)
      }
      say(line);
    }
    for (const [k, x] of Object.entries(v)) if (!NOT_SAID.has(k)) walk(x);
  };
  for (const side of SIDES) walk(q[side]);
  return out;
}

/** what a has more of than b, each as many times as it has more, sorted */
function less(a: readonly string[], b: readonly string[]): string[] {
  const left = new Map<string, number>();
  for (const s of b) left.set(s, (left.get(s) ?? 0) + 1);
  return a.filter((s) => { const n = left.get(s) ?? 0; if (n) left.set(s, n - 1); return !n; }).sort();
}

export function contentChange(id: string, a: Readonly<Record<string, unknown>>, b: Readonly<Record<string, unknown>>): Change | null {
  const x = contentOf(a), y = contentOf(b), gone = less(x.tex, y.tex), come = less(y.tex, x.tex), wordsGone = less(x.words, y.words), wordsCome = less(y.words, x.words);
  if (!gone.length && !come.length && !wordsGone.length && !wordsCome.length && x.texts === y.texts) return null;
  return { id, gone, come, wordsGone, wordsCome, texts: [x.texts, y.texts] };
}
