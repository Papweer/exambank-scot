// The order tasks run in (docs/converter/run_and_tools.md, "Workers, scheduling and limits"): costliest first, so no
// long task holds up the end; a freed worker takes, among the next few, the task whose documents it already holds most
// of (a paper's questions stay together).
//   order(tasks): by expected cost, descending, ties by key
//   new Queue(tasks): next(holds) -> the task a worker should take, or undefined when none is left; add(task): one
//     more, in its place by cost

import type { Task } from "./worker.ts";

export const LOOKAHEAD = 16;

export function order(tasks: readonly Task[]): Task[] {
  return [...tasks].sort((a, b) => b.cost - a.cost || (a.key < b.key ? -1 : a.key > b.key ? 1 : 0));
}

export class Queue {
  private tasks: Task[];

  constructor(tasks: readonly Task[]) {
    this.tasks = order(tasks);
  }

  get size(): number {
    return this.tasks.length;
  }

  add(task: Task): void {
    let i = this.tasks.length;
    while (i > 0 && this.tasks[i - 1]!.cost < task.cost) i--;
    this.tasks.splice(i, 0, task);
  }

  next(holds: (doc: string) => boolean): Task | undefined {
    let best = 0, score = 0;
    for (let i = 0; i < Math.min(LOOKAHEAD, this.tasks.length); i++) {
      let s = 0;
      for (const d of this.tasks[i]!.docs) if (holds(d)) s++;
      if (s > score) { best = i; score = s; }
    }
    return this.tasks.splice(best, 1)[0];
  }
}
