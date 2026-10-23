// mupdf.js as the pipeline uses it: its version, and how native objects are let go of.
//   MUPDF_VERSION: the installed binding's version (part of the raw cache's key: outlines and op numbering follow it)
//   release(...xs): free wrappers now. A device callback's wrappers must go inside the callback: a display list's paths
//     die with the list, and a wrapper finalised after that frees freed memory ("memory access out of bounds" in
//     fz_drop_path)
//   forget(x): let go of a wrapper that holds no reference of its own (fill_shade's Shade): unregistered, zeroed
//   takeWarnings(): MuPDF's warnings and errors since the last call (kept from the console, for the run's reports)
// Text.walk hands showGlyph a cached Font wrapper, a new one each time the font changes, kept until its finaliser runs
// (only when the event loop turns): a walker releases each when it is done with it (the walk makes a new one for a
// pointer whose wrapper was released), and keeps a new Font(f.pointer) of its own to hold a font.

import path from "node:path";
import * as mupdf from "mupdf";
import fs from "node:fs";
import { ROOT } from "../core/root.ts";

export const MUPDF_VERSION = (JSON.parse(fs.readFileSync(path.join(ROOT, "node_modules", "mupdf", "package.json"), "utf8")) as { version: string }).version;   // (no core/json import: the trace's stamp stays its own code's)

type Wrapper = { pointer: number; destroy(): void };

export function release(...xs: (Wrapper | null | undefined)[]): void {
  for (const x of xs) if (x && x.pointer) x.destroy();
}

export function forget(x: Wrapper): void {
  (x.constructor as { _finalizer?: FinalizationRegistry<unknown> })._finalizer?.unregister(x);
  x.pointer = 0;
}

const WARNINGS_KEPT = 200;
let warnings: string[] = [];
const keep = (m: string) => { if (warnings.length < WARNINGS_KEPT) warnings.push(m); };
mupdf.setLog({ warning: keep, error: keep });

export function takeWarnings(): string[] {
  const out = warnings;
  warnings = [];
  return out;
}
