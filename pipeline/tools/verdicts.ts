// The user's verdicts against what each side shows now (docs/converter/run_and_tools.md, "verdicts"): a verdict holds
// when the digest of the side it judged (its own) equals the side's current one (the review list's) and the side has no
// kind of reason the verdict did not see (its kinds), else the side changed since it. With --gate, what stops a course
// being published: its Wrong verdicts and its malformed sides that no holding OK verdict clears, of the questions the
// site shows; with --strict as well, exit 1 when there is any (the publish step's: it runs here, where review.json and
// the reports are).
//   node pipeline/tools/verdicts.ts (--course C | --all-courses) [--shown 5] [--gate [--strict]]
// Labels verdicts judge the classification, not the export, and are not counted.

import fs from "node:fs";
import path from "node:path";
import { parseArgs } from "node:util";
import { allCourses, loadCourse, type Course } from "../core/course.ts";
import { Reports } from "../run/reports.ts";
import { ROOT } from "../core/root.ts";

export interface Verdict { status: string; note?: string; when?: string; digest?: string; kinds?: string[] }
export type State = "holds" | "changed" | "not converted" | "unknown";

/** each paper and scheme verdict of a course with its state */
function verdictStates(course: Course): { key: string; verdict: Verdict; state: State }[] {
  const file = path.join(course.dir, "review.json");
  if (!fs.existsSync(file)) return [];
  const verdicts = (JSON.parse(fs.readFileSync(file, "utf8")) as { question?: Record<string, Verdict> }).question ?? {};
  const todos = sideTodos(course), out: { key: string; verdict: Verdict; state: State }[] = [];
  for (const [key, verdict] of Object.entries(verdicts)) {
    const [id, side] = key.split(":") as [string, string];
    if (side !== "paper" && side !== "ms") continue;
    const t = todos.get(id)?.todo[side], now = t?.digest, judged = verdict.digest, seen = new Set(verdict.kinds ?? []);
    const fresh = !!verdict.kinds && (t?.kinds ?? []).some((k) => !seen.has(k));
    out.push({ key, verdict, state: !now ? "not converted" : !judged ? "unknown" : judged === now && !fresh ? "holds" : "changed" });
  }
  return out;
}

type Todos = Map<string, { todo: Record<string, { digest: string; kinds?: string[]; malformed?: string[] }> }>;
const sideTodos = (course: Course): Todos => (fs.existsSync(course.path.reports) ? new Reports(course.path.reports).todos() as Todos : new Map());

/** what stops a course being published: its Wrong verdicts, held or not, and its malformed sides no holding OK verdict
 *  clears */
export function gate(course: Course, shown?: Set<string>): { wrong: string[]; malformed: string[] } {
  const states = new Map(verdictStates(course).map((s) => [s.key, s])), wrong: string[] = [], malformed: string[] = [];
  for (const s of states.values()) if (s.verdict.status === "wrong" && (!shown || shown.has(s.key.split(":")[0]!))) wrong.push(`${s.key}${s.verdict.note ? `: ${s.verdict.note}` : ""}`);
  for (const [id, e] of sideTodos(course)) for (const [side, t] of Object.entries(e.todo)) {
    if (shown && !shown.has(id)) continue;
    const v = states.get(`${id}:${side}`);
    if (t.malformed?.length && !(v?.verdict.status === "ok" && v.state === "holds") && v?.verdict.status !== "wrong") malformed.push(`${id}:${side}: ${t.malformed[0]}`);
  }
  return { wrong, malformed };
}

/** the questions the site shows of a course (site/build.py's): those with a topic that site/hidden.json does not hide */
function shownOf(course: string): Set<string> | undefined {
  const index = path.join(ROOT, "site", "data", course, "index.json"), hiddenFile = path.join(ROOT, "site", "hidden.json");
  if (!fs.existsSync(index)) return undefined;
  const hidden = fs.existsSync(hiddenFile) ? (JSON.parse(fs.readFileSync(hiddenFile, "utf8"))[course]?.questions ?? {}) : {};
  return new Set((JSON.parse(fs.readFileSync(index, "utf8")) as { id: string; topics?: string[] }[]).filter((e) => e.topics?.length && !(e.id in hidden)).map((e) => e.id));
}

if (import.meta.main) {
  const { values } = parseArgs({ options: { course: { type: "string" }, "all-courses": { type: "boolean" }, shown: { type: "string" }, gate: { type: "boolean" }, strict: { type: "boolean" } } });
  const courses = values["all-courses"] ? allCourses() : values.course ? [values.course] : [];
  if (!courses.length) { process.stderr.write("usage: verdicts.ts (--course C | --all-courses) [--shown 5] [--gate [--strict]]\n"); process.exit(2); }
  if (values.gate) {
    let any = 0;
    for (const c of courses) {
      const g = gate(loadCourse(c), shownOf(c));
      if (!g.wrong.length && !g.malformed.length) continue;
      any += g.wrong.length + g.malformed.length;
      console.log(`${c}: ${g.wrong.length} Wrong, ${g.malformed.length} malformed`);
      for (const l of [...g.wrong.map((w) => `wrong: ${w}`), ...g.malformed.map((m) => `malformed: ${m}`)].slice(0, Number(values.shown ?? 5))) console.log(`  ${l}`);
    }
    console.log(`gate: ${any} side${any === 1 ? "" : "s"} stop publishing`);
    process.exit(values.strict && any ? 1 : 0);
  }
  for (const c of courses) {
    const states = verdictStates(loadCourse(c)), count = new Map<State, string[]>();
    for (const s of states) (count.get(s.state) ?? count.set(s.state, []).get(s.state)!).push(`${s.key} (${s.verdict.status})`);
    console.log(`${c}: ${states.length} verdicts${[...count].map(([k, v]) => `, ${v.length} ${k}`).join("")}`);
    for (const [k, v] of count) if (k === "changed") for (const l of v.slice(0, Number(values.shown ?? 5))) console.log(`  changed: ${l}`);
  }
}
