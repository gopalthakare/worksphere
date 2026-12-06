import { fromDateInput, toDateInput, uid } from "@/lib/utils";
import type { Task } from "@/types";
import type { TaskInput, TaskPatch } from "@/types/filters";
import type { TaskValues } from "@/lib/validations/work";
import type { Editable } from "./conflict";

export const parseLabels = (s: string) => Array.from(new Set(s.split(",").map((l) => l.trim().toLowerCase()).filter(Boolean)));

export const taskToValues = (t: Task): TaskValues => ({
  title: t.title, description: t.description, projectId: t.projectId, status: t.status, priority: t.priority,
  assigneeId: t.assigneeId ?? "", dueDate: toDateInput(t.dueDate), labels: t.labels.join(", "), subtasks: t.subtasks,
});

export const valuesToPatch = (v: TaskValues): TaskPatch => ({
  title: v.title.trim(), description: v.description, status: v.status, priority: v.priority,
  assigneeId: v.assigneeId || null, dueDate: fromDateInput(v.dueDate), labels: parseLabels(v.labels), subtasks: v.subtasks,
});

export const valuesToInput = (v: TaskValues): TaskInput => ({
  projectId: v.projectId, title: v.title.trim(), description: v.description, status: v.status, priority: v.priority,
  assigneeId: v.assigneeId || null, dueDate: fromDateInput(v.dueDate), labels: parseLabels(v.labels),
});

/** Date-only normalisation so a round trip through <input type="date"> never looks like a change. */
export const taskToEditable = (t: Task): Editable => ({
  title: t.title, description: t.description, status: t.status, priority: t.priority, assigneeId: t.assigneeId,
  dueDate: t.dueDate ? t.dueDate.slice(0, 10) : null, labels: t.labels, subtasks: t.subtasks,
});

export const valuesToEditable = (v: TaskValues): Editable => ({
  title: v.title.trim(), description: v.description, status: v.status, priority: v.priority, assigneeId: v.assigneeId || null,
  dueDate: v.dueDate || null, labels: parseLabels(v.labels), subtasks: v.subtasks,
});

export const editableToValues = (e: Editable, projectId: string): TaskValues => ({
  title: e.title, description: e.description, projectId, status: e.status, priority: e.priority, assigneeId: e.assigneeId ?? "",
  dueDate: e.dueDate ?? "", labels: e.labels.join(", "), subtasks: e.subtasks,
});

export const newSubtask = () => ({ id: uid("sub"), title: "", done: false });
