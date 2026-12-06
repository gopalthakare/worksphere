import { TASK_STATUSES } from "@/lib/constants";
import type { Task, TaskStatus } from "@/types";

export type Columns = Record<TaskStatus, Task[]>;

export function groupByStatus(tasks: Task[]): Columns {
  const cols = Object.fromEntries(TASK_STATUSES.map((s) => [s.value, [] as Task[]])) as Columns;
  [...tasks].sort((a, b) => a.position - b.position).forEach((t) => cols[t.status].push(t));
  return cols;
}

/** Pure mirror of the server-side move, used for optimistic cache updates. */
export function applyMove(tasks: Task[], id: string, status: TaskStatus, index: number): Task[] {
  const moving = tasks.find((t) => t.id === id);
  if (!moving) return tasks;
  const target = tasks.filter((t) => t.status === status && t.id !== id).sort((a, b) => a.position - b.position);
  target.splice(Math.max(0, Math.min(index, target.length)), 0, moving);
  const next = new Map(target.map((t, i) => [t.id, { ...t, status, position: (i + 1) * 1000 }]));
  return tasks.map((t) => next.get(t.id) ?? t);
}
