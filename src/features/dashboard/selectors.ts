import { isDueToday, isOverdue } from "@/lib/utils";
import type { Task, User } from "@/types";

export const open = (tasks: Task[]) => tasks.filter((t) => t.status !== "done");

export function taskCounts(tasks: Task[]) {
  return {
    total: tasks.length,
    done: tasks.filter((t) => t.status === "done").length,
    open: open(tasks).length,
    overdue: tasks.filter((t) => isOverdue(t.dueDate, t.status === "done")).length,
    dueToday: tasks.filter((t) => t.status !== "done" && isDueToday(t.dueDate)).length,
  };
}

export function workload(tasks: Task[], members: Pick<User, "id" | "name">[]) {
  return members
    .map((m) => ({ name: m.name.split(" ")[0]!, open: open(tasks).filter((t) => t.assigneeId === m.id).length }))
    .filter((r) => r.open > 0)
    .sort((a, b) => b.open - a.open);
}

export function upcoming(tasks: Task[], limit = 5) {
  return open(tasks).filter((t) => t.dueDate).sort((a, b) => a.dueDate!.localeCompare(b.dueDate!)).slice(0, limit);
}

export type Health = "on_track" | "at_risk" | "off_track";
export function projectHealth(stats: { overdue: number; total: number }): Health {
  if (stats.total === 0) return "on_track";
  const ratio = stats.overdue / stats.total;
  return ratio === 0 ? "on_track" : ratio < 0.25 ? "at_risk" : "off_track";
}
