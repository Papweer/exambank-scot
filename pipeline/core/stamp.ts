// Content stamps: what a cached record was made from. A record is stale when its stamp differs (store.ts keeps the
// stamp per record, so two checkouts with different code never empty each other's caches).
//   fileStamp(path): sha256 of the file's bytes, memoised by (path, mtime, size)
//   moduleStamp(entry): sha256 over a module and every module it imports by a relative path (its static graph)
//   stamp(...parts): sha256 of the parts joined
//   clearStamps(): forget the memos (tests; a long-lived process after editing code)
//   DATA: the shared data files caches are made from (the face table and phrases, sqa-font's metrics): a cache stamps
//     those it reads, as fileStamp(DATA.vocabulary)

import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { ROOT } from "./root.ts";

const files = new Map<string, { mtime: number; size: number; hash: string }>();

export const DATA = {
  vocabulary: path.join(ROOT, "shared", "vocabulary.json"),   // (the face table, phrases, the installed fonts' hashes)
  metrics: path.join(ROOT, "site", "fonts", "metrics.json"),  // (sqa-font's, sqa-serif's and sqa-code's advances and kerning)
} as const;

export function sha256(data: string | Uint8Array): string {
  return crypto.createHash("sha256").update(data).digest("hex");
}

export function fileStamp(file: string): string {
  const st = fs.statSync(file);
  const seen = files.get(file);
  if (seen && seen.mtime === st.mtimeMs && seen.size === st.size) return seen.hash;
  const hash = sha256(fs.readFileSync(file));
  files.set(file, { mtime: st.mtimeMs, size: st.size, hash });
  return hash;
}

export function stamp(...parts: (string | number)[]): string {
  return sha256(parts.join("\u0000"));
}

// (import and export ... from "<relative>", and import("<relative>"); type-only imports included: they rarely change
// behaviour, and a stamp that changes too often only costs a recomputation)
const IMPORT = /(?:import|export)\s[^;]*?from\s*["'](\.{1,2}\/[^"']+)["']|import\(\s*["'](\.{1,2}\/[^"']+)["']\s*\)/g;
const graphs = new Map<string, string>();

export function moduleStamp(entry: string): string {
  const start = entry.startsWith("file:") ? fileURLToPath(entry) : path.resolve(entry);
  const memo = graphs.get(start);
  if (memo) return memo;
  const seen = new Set<string>(), todo = [start];
  while (todo.length) {
    const file = todo.pop()!;
    if (seen.has(file)) continue;
    seen.add(file);
    const text = fs.readFileSync(file, "utf8");
    for (const m of text.matchAll(IMPORT)) {
      const rel = m[1] ?? m[2];
      if (rel) todo.push(path.resolve(path.dirname(file), rel));
    }
  }
  const hash = stamp(...[...seen].sort().map((f) => `${path.relative(ROOT, f)}:${fileStamp(f)}`));
  graphs.set(start, hash);
  return hash;
}

export function clearStamps(): void {
  files.clear();
  graphs.clear();
}
