// Installed copies of the fonts the papers' characters are drawn in as outlines, and MathType's unnamed faces, which
// the run compares against. A missing one, or another version, stops the run with an error naming it, so the output
// never silently depends on the machine. Nothing of them reaches the site.

import crypto from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { Code, PipelineError } from "./errors.ts";
import { readJson } from "./json.ts";
import { ROOT } from "./root.ts";

let found: Record<string, string> | null = null;

export function referenceFonts(): Record<string, string> {
  if (found) return found;
  const files = readJson<{ references: { files: Record<string, string> } }>(path.join(ROOT, "shared", "vocabulary.json")).references.files;
  const dirs = readJson<{ dirs: string[] }>(path.join(ROOT, "shared", "font_dirs.json")).dirs.map((d) => d.replace(/^~(?=\/)/, os.homedir()));
  return (found = locate(files, dirs));
}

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
