// The installed copies of the papers' fonts the run compares against
// (docs/converter/1_reading.md, "Installed fonts the run checks"; the user, 2026-10-23): characters drawn as outlines,
// MathType's unnamed faces. Each is named in shared/vocabulary.json (`references.files`, with the sha256 of the version
// the output is made with) and looked for in the system font folders; a missing one, or another version, stops the run
// with an error naming it, so the output never silently depends on the machine. Nothing of them reaches the site.
//   referenceFonts() -> {file: path}: checked once per process (throws a PipelineError); locate(files, dirs): the check
//   checkFonts(): the same, for the command line before a run starts

import crypto from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { Code, PipelineError } from "./errors.ts";
import { readJson } from "./json.ts";
import { ROOT } from "./root.ts";

export const FONT_DIRS = ["/usr/share/fonts/wps-fonts", "/usr/share/fonts/win11fonts-auto", "/usr/share/fonts/TTF", "/usr/share/fonts/truetype/msttcorefonts",
  "/usr/share/fonts/msttcore", path.join(os.homedir(), ".local", "share", "fonts"), path.join(os.homedir(), ".fonts")];   // (where the
                                    //  Windows core fonts are installed: Arch's packages, Debian's msttcorefonts, the
                                    //  user's own; in this order, the first holding a file wins)

let found: Record<string, string> | null = null;

export function referenceFonts(): Record<string, string> {
  return (found ??= locate(readJson<{ references: { files: Record<string, string> } }>(path.join(ROOT, "shared", "vocabulary.json")).references.files, FONT_DIRS));
}

/** each file's path in the first folder holding it, its hash checked (throws, naming what is missing or another version) */
export function locate(want: Readonly<Record<string, string>>, dirs: readonly string[]): Record<string, string> {
  const out: Record<string, string> = {}, missing: string[] = [], other: string[] = [];
  for (const [file, hash] of Object.entries(want)) {
    const at = dirs.map((d) => path.join(d, file)).find((p) => fs.existsSync(p));
    if (!at) { missing.push(file); continue; }
    const have = crypto.createHash("sha256").update(fs.readFileSync(at)).digest("hex").slice(0, 16);
    if (have !== hash) { other.push(`${at} (sha256 ${have}, wanted ${hash})`); continue; }
    out[file] = at;
  }
  if (missing.length || other.length) {
    throw new PipelineError(Code.FONTS, [
      "the run compares against installed copies of the papers' fonts (shared/vocabulary.json references), and",
      ...(missing.length ? [`  these are not installed: ${missing.join(", ")}`] : []),
      ...(other.length ? [`  these are another version: ${other.join("; ")}`] : []),
      `  looked for in: ${dirs.join(", ")}`,
      "install the same files (Windows' core fonts) before running",
    ].join("\n"));
  }
  return out;
}

export function checkFonts(): void {
  referenceFonts();
}
