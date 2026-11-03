// A converted question's files into the development export (docs/converter/run_and_tools.md, "convert and census"):
// written by the main thread, each only where it changed.
//   writeQuestion(exp, id, files): its files written; its figure folder's files no longer written (a figure gone, or
//     now a PNG) removed, once this run wrote its question file: a run without the export stage, or whose export
//     threw, keeps the files its JSON names
//   removeQuestion(exp, id): a question no longer in its course, its files gone from the export
//   clearTemporary(exp) -> how many: the temporary files a killed run left (core/json.ts writeAtomic's *.tmp), removed
//     before a convert: one in a figure folder would be published

import fs from "node:fs";
import path from "node:path";
import { writeIfChanged } from "../core/json.ts";

export function writeQuestion(exp: string, id: string, files: readonly { path: string; text?: string; bytes?: Uint8Array }[]): void {
  for (const f of files) writeIfChanged(path.join(exp, f.path), f.text ?? f.bytes!);
  const dir = path.join(exp, "q", id), keep = new Set(files.map((f) => path.join(exp, f.path)));
  if (!files.some((f) => f.path === `q/${id}.json`) || !fs.existsSync(dir)) return;
  for (const name of fs.readdirSync(dir)) if (!keep.has(path.join(dir, name))) fs.rmSync(path.join(dir, name));
}

export function removeQuestion(exp: string, id: string): void {
  for (const f of [`${id}.json`, `${id}.work.json`, id]) fs.rmSync(path.join(exp, "q", f), { recursive: true, force: true });
}

export function clearTemporary(exp: string): number {
  if (!fs.existsSync(exp)) return 0;
  const left = (fs.readdirSync(exp, { recursive: true }) as string[]).filter((f) => f.endsWith(".tmp"));
  for (const f of left) fs.rmSync(path.join(exp, f), { force: true });
  return left.length;
}
