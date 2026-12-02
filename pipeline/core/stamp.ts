// Content stamps: what a cached record was made from. A record is stale when its stamp differs (store.ts keeps the
// stamp per record, so two checkouts with different code never empty each other's caches).
//   fileStamp(path): sha256 of the file's bytes, memoised by (path, mtime, size)
//   moduleStamp(entry): sha256 over the code of a module and of every module it imports by a relative path (its static
//     graph): its text without comments, each run of white space one space or one line break (codeOf), so a comment
//     fixed, a line re-wrapped or a blank line makes no cache stale
//   moduleFiles(entry): the files of that graph, sorted (what a stamp holds, for its tests)
//   codeOf(text, comments?): that text; strings, template literals and regular expressions kept whole (comments: each
//     comment taken out, pushed in order)
//   stamp(...parts): sha256 of the parts joined
//   clearStamps(): forget the memos (tests; a long-lived process after editing code)
//   DATA: the shared data files caches are made from (the face table and phrases, sqa-font's metrics, the character
//     classes): a cache stamps those it reads, as fileStamp(DATA.vocabulary)

import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { ROOT } from "./root.ts";

const files = new Map<string, { mtime: number; size: number; hash: string }>();

export const DATA = {
  vocabulary: path.join(ROOT, "shared", "vocabulary.json"),   // (the face table, phrases, the installed fonts' hashes)
  metrics: path.join(ROOT, "site", "fonts", "metrics.json"),  // (sqa-font's, sqa-serif's and sqa-code's advances and kerning)
  chars: path.join(ROOT, "shared", "chars.json"),             // (core/chars.ts's character classes)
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

// (a slash after one of these, or after a keyword below, starts a regular expression; after a name, a number, ")" or
// "]", a division. Read wrongly either way, the text is kept: a division taken for a regular expression is copied as
// it stands, and the codebase writes no regular expression where a division could stand)
const BEFORE_REGEX = new Set("(,=:[!&|?{};+-*%<>~^");
const KEYWORDS = new Set(["return", "typeof", "case", "do", "else", "in", "of", "new", "delete", "void", "throw", "yield", "await"]);

export function codeOf(text: string, comments?: string[]): string {
  const out: string[] = [], n = text.length, templates: number[] = [];   // (templates: the brace depth of each ${ open)
  let i = 0, prev = "", word = "", depth = 0, gap = "";
  const emit = (s: string) => { if (gap) { out.push(gap); gap = ""; } out.push(s); };
  const space = (nl: boolean) => { if (out.length) gap = nl || gap === "\n" ? "\n" : " "; };
  const literal = (end: string, from: number): number => {          // (a string to its closing quote: escapes kept)
    let j = from + 1;
    while (j < n && text[j] !== end && text[j] !== "\n") j += text[j] === "\\" ? 2 : 1;
    return Math.min(j + 1, n);
  };
  const template = (from: number): number => {                      // (to its closing backtick, or the start of ${ at j)
    let j = from;
    while (j < n && text[j] !== "`" && !(text[j] === "$" && text[j + 1] === "{")) j += text[j] === "\\" ? 2 : 1;
    return j;
  };
  while (i < n) {
    const c = text[i]!, d = text[i + 1];
    if (c === "/" && d === "/") { const j = text.indexOf("\n", i), end = j < 0 ? n : j; comments?.push(text.slice(i, end)); i = end; continue; }
    if (c === "/" && d === "*") { const j = text.indexOf("*/", i + 2), end = j < 0 ? n : j + 2; comments?.push(text.slice(i, end)); space(text.slice(i, end).includes("\n")); i = end; continue; }
    if (c === " " || c === "\t" || c === "\r" || c === "\n") { space(c === "\n"); i++; continue; }
    if (c === '"' || c === "'") { const j = literal(c, i); emit(text.slice(i, j)); prev = c; word = ""; i = j; continue; }
    if (c === "`" || (c === "}" && templates.length && depth === templates[templates.length - 1])) {
      if (c === "}") templates.pop();
      const j = template(i + 1);
      if (text[j] === "$") { emit(text.slice(i, j + 2)); templates.push(depth); i = j + 2; prev = "{"; }
      else { emit(text.slice(i, j + 1)); i = j + 1; prev = "`"; }
      word = "";
      continue;
    }
    if (c === "/" && (prev === "" || BEFORE_REGEX.has(prev) || KEYWORDS.has(word))) {
      let j = i + 1, cls = false;
      while (j < n && text[j] !== "\n" && (cls || text[j] !== "/")) { if (text[j] === "\\") j++; else if (text[j] === "[") cls = true; else if (text[j] === "]") cls = false; j++; }
      if (text[j] === "/") {
        j++;
        while (j < n && /[a-z]/.test(text[j]!)) j++;
        emit(text.slice(i, j)); prev = "/"; word = ""; i = j;
        continue;
      }
    }
    if (c === "{") depth++;
    else if (c === "}") depth--;
    if (/[\w$]/.test(c)) { let j = i; while (j < n && /[\w$]/.test(text[j]!)) j++; word = text.slice(i, j); emit(word); prev = "a"; i = j; continue; }
    emit(c); prev = c; word = ""; i++;
  }
  return out.join("");
}

// (import and export ... from "<relative>", and import("<relative>"); not `import type`, which Node strips unread, so
// that a type can change no result: a stamp changing for nothing costs a course's comparison)
const IMPORT = /(?:import|export)\s(?!type\s)[^;]*?from\s*["'](\.{1,2}\/[^"']+)["']|import\(\s*["'](\.{1,2}\/[^"']+)["']\s*\)/g;
const graphs = new Map<string, string>(), codes = new Map<string, { mtime: number; size: number; code: string }>();

/** a module's code (codeOf), memoised by (path, mtime, size) */
function moduleCode(file: string): string {
  const st = fs.statSync(file), seen = codes.get(file);
  if (seen && seen.mtime === st.mtimeMs && seen.size === st.size) return seen.code;
  const code = codeOf(fs.readFileSync(file, "utf8"));
  codes.set(file, { mtime: st.mtimeMs, size: st.size, code });
  return code;
}

const fileOf = (entry: string): string => entry.startsWith("file:") ? fileURLToPath(entry) : path.resolve(entry);

/** a module's static graph: each file's code (moduleCode), by path */
function graphOf(start: string): Map<string, string> {
  const seen = new Map<string, string>(), todo = [start];
  while (todo.length) {
    const file = todo.pop()!;
    if (seen.has(file)) continue;
    const code = moduleCode(file);
    seen.set(file, code);
    for (const m of code.matchAll(IMPORT)) {
      const rel = m[1] ?? m[2];
      if (rel) todo.push(path.resolve(path.dirname(file), rel));
    }
  }
  return seen;
}

export function moduleStamp(entry: string): string {
  const start = fileOf(entry);
  const memo = graphs.get(start);
  if (memo) return memo;
  const seen = graphOf(start);
  const hash = stamp(...[...seen.keys()].sort().map((f) => `${path.relative(ROOT, f)}:${sha256(seen.get(f)!)}`));
  graphs.set(start, hash);
  return hash;
}

export function moduleFiles(entry: string): string[] {
  return [...graphOf(fileOf(entry)).keys()].sort();
}

export function clearStamps(): void {
  files.clear();
  graphs.clear();
  codes.clear();
}
