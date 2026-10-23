// Canonical JSON: the same value always gives the same bytes, so files are compared and hashed by their text, and a
// file is rewritten only when its content changes (git diffs and mtimes then mean something).
//   canonical(value, {indent, order, flat}): keys sorted by code point unless `order` gives a path's key order (the
//     index files' readable order); numbers as JavaScript prints them, -0 as 0; undefined members left out; flat: a
//     short array of plain values on one line
//   writeIfChanged(path, text): written whole (a temporary file renamed) and only when different; true when written
//   writeAtomic(path, data): written whole, always (a reader never sees half a file)

import fs from "node:fs";
import { threadId } from "node:worker_threads";
import path from "node:path";

const FLAT = 80;                    // characters: a flat array longer than this is written an item a line

export interface CanonicalOptions {
  indent?: number;
  order?: (path: readonly string[]) => readonly string[] | undefined;
  flat?: boolean;                   // a short array of plain values on one line ("[24, 108.89, 571.28, 810.16]": a box)
}

const byCodePoint = (a: string, b: string): number => {
  // (UTF-16 order differs from code-point order only between astral characters and U+E000-U+FFFF)
  const ia = a[Symbol.iterator](), ib = b[Symbol.iterator]();
  for (;;) {
    const x = ia.next(), y = ib.next();
    if (x.done || y.done) return x.done ? (y.done ? 0 : -1) : 1;
    const d = x.value.codePointAt(0)! - y.value.codePointAt(0)!;
    if (d) return d;
  }
};

export function canonical(value: unknown, opts: CanonicalOptions = {}): string {
  const indent = opts.indent ?? 0;
  const out: string[] = [];
  const write = (v: unknown, at: string[], depth: number): void => {
    if (v === null || typeof v === "boolean") { out.push(String(v)); return; }
    if (typeof v === "number") {
      if (!Number.isFinite(v)) throw new Error(`canonical JSON: ${v} at ${at.join(".")}`);
      out.push(Object.is(v, -0) ? "0" : String(v));
      return;
    }
    if (typeof v === "string") { out.push(JSON.stringify(v)); return; }
    if (typeof v === "bigint") { out.push(String(v)); return; }
    const nl = indent ? "\n" + " ".repeat(indent * (depth + 1)) : "";
    const close = indent ? "\n" + " ".repeat(indent * depth) : "";
    if (Array.isArray(v)) {
      if (!v.length) { out.push("[]"); return; }
      if (opts.flat && indent && v.every((x) => x === null || typeof x !== "object")) {
        const line = `[${v.map((x) => canonical(x === undefined ? null : x)).join(", ")}]`;
        if (line.length <= FLAT) { out.push(line); return; }
      }
      out.push("[");
      v.forEach((item, k) => {
        if (k) out.push(",");
        out.push(nl);
        write(item === undefined ? null : item, at, depth + 1);
      });
      out.push(close, "]");
      return;
    }
    if (ArrayBuffer.isView(v)) { write(Array.from(v as unknown as ArrayLike<number>), at, depth); return; }
    if (v instanceof Map) { write(Object.fromEntries(v), at, depth); return; }
    if (typeof v === "object") {
      const rec = v as Record<string, unknown>;
      const keys = Object.keys(rec).filter((k) => rec[k] !== undefined);
      const first = opts.order?.(at) ?? [];
      const rank = new Map(first.map((k, i) => [k, i]));
      keys.sort((a, b) => {
        const ra = rank.get(a), rb = rank.get(b);
        if (ra !== undefined || rb !== undefined) return (ra ?? Infinity) - (rb ?? Infinity) || byCodePoint(a, b);
        return byCodePoint(a, b);
      });
      if (!keys.length) { out.push("{}"); return; }
      out.push("{");
      keys.forEach((k, i) => {
        if (i) out.push(",");
        out.push(nl, JSON.stringify(k), indent ? ": " : ":");
        write(rec[k], [...at, k], depth + 1);
      });
      out.push(close, "}");
      return;
    }
    throw new Error(`canonical JSON: cannot write ${typeof v} at ${at.join(".")}`);
  };
  write(value, [], 0);
  return out.join("");
}

export function writeIfChanged(file: string, text: string | Uint8Array): boolean {
  try {
    const now = fs.readFileSync(file);
    if (typeof text === "string" ? now.toString("utf8") === text : Buffer.compare(now, text) === 0) return false;
  } catch {
    // (no file yet)
  }
  writeAtomic(file, text);
  return true;
}

export function writeAtomic(file: string, data: string | Uint8Array): void {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const tmp = `${file}.${process.pid}.${threadId}.${Math.random().toString(36).slice(2, 8)}.tmp`;   // (worker threads share the pid)
  fs.writeFileSync(tmp, data);
  fs.renameSync(tmp, file);
}

export function readJson<T = unknown>(file: string): T {
  return JSON.parse(fs.readFileSync(file, "utf8")) as T;
}

export function readJsonOr<T>(file: string, fallback: T): T {
  try {
    return readJson<T>(file);
  } catch (e) {
    if ((e as NodeJS.ErrnoException).code === "ENOENT") return fallback;
    throw e;
  }
}
