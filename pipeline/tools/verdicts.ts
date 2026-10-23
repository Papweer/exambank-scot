// The user's verdicts against what each side shows now (run-and-tools 4.7, 4.8's check): a verdict holds when the
// digest of the side it judged (its own, or Python's from the py-final snapshot for a verdict given before digests)
// equals the side's current one (the review list's), else the side changed since it.
//   node pipeline/tools/verdicts.ts (--course C | --all-courses) [--shown 5]
// Labels verdicts judge the classification, not the export, and are not counted.

import fs from "node:fs";
import path from "node:path";
import { parseArgs } from "node:util";
import { allCourses, loadCourse, type Course } from "../core/course.ts";
import { Reports } from "../run/reports.ts";
import { Snapshot } from "./regress.ts";

export interface Verdict { status: string; note?: string; when?: string; digest?: string }
export type State = "holds" | "changed" | "not converted" | "unknown";

/** each paper and scheme verdict of a course with its state */
export function verdictStates(course: Course): { key: string; verdict: Verdict; state: State }[] {
  const file = path.join(course.dir, "review.json");
  if (!fs.existsSync(file)) return [];
  const verdicts = (JSON.parse(fs.readFileSync(file, "utf8")) as { question?: Record<string, Verdict> }).question ?? {};
  const todos = fs.existsSync(course.path.reports) ? new Reports(course.path.reports).todos() as Map<string, { todo: Record<string, { digest: string }> }> : new Map();
  const snapFile = path.join(course.path.snapshots, "py-final.sqlite"), snap = fs.existsSync(snapFile) ? new Snapshot(snapFile) : null;
  const out: { key: string; verdict: Verdict; state: State }[] = [];
  for (const [key, verdict] of Object.entries(verdicts)) {
    const [id, side] = key.split(":") as [string, string];
    if (side !== "paper" && side !== "ms") continue;
    const now = todos.get(id)?.todo[side]?.digest, judged = verdict.digest ?? (snap?.get("digest", id) as Record<string, string> | undefined)?.[side];
    out.push({ key, verdict, state: !now ? "not converted" : !judged ? "unknown" : judged === now ? "holds" : "changed" });
  }
  snap?.close();
  return out;
}

if (import.meta.main) {
  const { values } = parseArgs({ options: { course: { type: "string" }, "all-courses": { type: "boolean" }, shown: { type: "string" } } });
  const courses = values["all-courses"] ? allCourses() : values.course ? [values.course] : [];
  if (!courses.length) { process.stderr.write("usage: verdicts.ts (--course C | --all-courses) [--shown 5]\n"); process.exit(2); }
  for (const c of courses) {
    const states = verdictStates(loadCourse(c)), count = new Map<State, string[]>();
    for (const s of states) (count.get(s.state) ?? count.set(s.state, []).get(s.state)!).push(`${s.key} (${s.verdict.status})`);
    console.log(`${c}: ${states.length} verdicts${[...count].map(([k, v]) => `, ${v.length} ${k}`).join("")}`);
    for (const [k, v] of count) if (k === "changed") for (const l of v.slice(0, Number(values.shown ?? 5))) console.log(`  changed: ${l}`);
  }
}
