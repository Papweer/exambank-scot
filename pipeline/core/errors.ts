// The pipeline's own errors: a code to count and query by, a message to read, and details for explain.
// A question's error becomes that question's failure (docs/converter/run_and_tools.md, "Diagnosing a failure"); the run
// carries on.

export const Code = {
  TIMEOUT: "timeout",
  THROWN: "thrown",
  REPLAY_DRIFT: "replay-drift",
  NO_INDEX: "no-index",
  PART_TREE: "part-tree",
  STALE_RAW: "stale-raw",
  MATHJAX: "mathjax",
  BAD_INPUT: "bad-input",
  FONTS: "fonts",                   // an installed font the run compares against is missing or another version
} as const;
export type Code = typeof Code[keyof typeof Code];

export class PipelineError extends Error {
  readonly code: string;
  readonly details: unknown;
  constructor(code: string, message: string, details?: unknown) {
    super(message);
    this.name = "PipelineError";
    this.code = code;
    this.details = details;
  }
}
