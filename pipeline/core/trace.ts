// Rule tracing (docs/converter/overview.md, "Working on the code"): every rule that decides something says so, under a
// stable id ("rows.primes", "chunks.label"), with the things it decided about, what it measured and its verdict. Off,
// it costs one test: call sites read `if (TRACING) trace(…)`, so nothing is built while tracing is off.
//   trace(rule, subjects, measured?, verdict?): one event (only while tracing)
//   tracing(fn, {select, census}): fn run with tracing on -> {value, events, census}; select keeps the events with a
//     subject it accepts (explain why: one selection's; the census: one question's items); census counts each rule's
//     events and distinct subjects instead of keeping them (the census: rules firing for few questions are hand fixes
//     in disguise)
//   glyphSubject(page, k), drawingSubject(page, d), pictureSubject(page, p): an item as a subject, "<source>/<page>/g<k>"
//   (d<k>, p<k>)

export interface TraceEvent {
  rule: string;
  subjects: readonly (string | number)[];
  measured?: Record<string, number>;
  verdict?: boolean;
}
export interface Census { events: number; subjects: number }

/** on while a tracing() runs (a live binding: read it before building a trace call's arguments) */
export let TRACING = false;

interface Sink { events: TraceEvent[]; select?: (s: string) => boolean; census?: Map<string, { events: number; subjects: Set<string> }> }
let sink: Sink | null = null;

export function trace(rule: string, subjects: readonly (string | number)[], measured?: Record<string, number>, verdict?: boolean): void {
  if (!TRACING || !sink) return;
  if (sink.select && !subjects.some((s) => sink!.select!(String(s)))) return;
  if (sink.census) {
    const c = sink.census.get(rule) ?? sink.census.set(rule, { events: 0, subjects: new Set() }).get(rule)!;
    c.events++;
    for (const s of subjects) c.subjects.add(String(s));
    return;
  }
  sink.events.push({ rule, subjects, ...(measured ? { measured } : {}), ...(verdict === undefined ? {} : { verdict }) });
}

export function tracing<T>(fn: () => T, opts: { select?: (s: string) => boolean; census?: boolean } = {}): { value: T; events: TraceEvent[]; census: Map<string, Census> } {
  const outer = sink, wasOn = TRACING;
  const mine: Sink = { events: [], ...(opts.select ? { select: opts.select } : {}), ...(opts.census ? { census: new Map() } : {}) };
  sink = mine; TRACING = true;
  try {
    const value = fn();
    const census = new Map([...(mine.census ?? [])].map(([rule, c]) => [rule, { events: c.events, subjects: c.subjects.size }]));
    return { value, events: mine.events, census };
  } finally {
    sink = outer; TRACING = wasOn;
  }
}

export const glyphSubject = (pg: { doc: string; index: number }, k: number): string => `${pg.doc}/${pg.index}/g${k}`;
export const drawingSubject = (pg: { doc: string; index: number }, d: number): string => `${pg.doc}/${pg.index}/d${d}`;
export const pictureSubject = (pg: { doc: string; index: number }, p: number): string => `${pg.doc}/${pg.index}/p${p}`;
