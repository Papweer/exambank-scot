// Types for scheme.js (the comparison fills scheme frames' slots as the site shows them)
export function schemeRows(q: unknown, keep?: ((k: string) => boolean) | null): string[];
export function numberIn(form: string, n: string | number): string;
export function filled(frame: unknown, marks: unknown, labels: unknown, state: { num?: string }, parts?: Record<string, unknown> | null): unknown;
export function renderScheme(q: unknown, opts?: Record<string, unknown>): unknown;
