// Time limits per task kind (docs/converter/run_and_tools.md, "Workers, scheduling and limits"). A task over its limit
// has its worker terminated (which stops even a tight loop) and is recorded as a timeout naming the node it was in; the
// pool replaces the worker and carries on.
//   LIMITS: seconds per kind; limitOf(kind, overrides)
//   watch(seconds, onOverrun) -> cancel

export const LIMITS: Readonly<Record<string, number>> = { question: 60, compare: 60, trace: 300, index: 120, style: 300 };
const DEFAULT_LIMIT = 60;

export function limitOf(kind: string, overrides: Readonly<Record<string, number>> = {}): number {
  return overrides[kind] ?? LIMITS[kind] ?? DEFAULT_LIMIT;
}

export function watch(seconds: number, onOverrun: () => void): () => void {
  const timer = setTimeout(onOverrun, seconds * 1000);
  return () => clearTimeout(timer);
}
