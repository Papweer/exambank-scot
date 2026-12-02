// A question's error becomes that question's failure; the run carries on.

export const Code = {
  TIMEOUT: "timeout",
  THROWN: "thrown",
  REPLAY_DRIFT: "replay-drift",
  BAD_INPUT: "bad-input",
  FONTS: "fonts",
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
