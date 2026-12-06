import { z } from "zod";

export const projectSchema = z.object({
  name: z.string().trim().min(3, "Use at least 3 characters").max(80, "Keep the name under 80 characters"),
  description: z.string().trim().max(400, "Keep the description under 400 characters"),
  ownerId: z.string().min(1, "Choose a project owner"),
  memberIds: z.array(z.string()),
  status: z.enum(["planning", "active", "on_hold", "completed", "archived"]),
  priority: z.enum(["low", "medium", "high", "urgent"]),
  startDate: z.string().min(1, "Choose a start date"),
  dueDate: z.string().min(1, "Choose a due date"),
}).refine((v) => !v.startDate || !v.dueDate || v.dueDate >= v.startDate, { path: ["dueDate"], message: "Due date must be on or after the start date" });

export const taskSchema = z.object({
  title: z.string().trim().min(3, "Use at least 3 characters").max(140, "Keep the title under 140 characters"),
  description: z.string().max(4000),
  projectId: z.string().min(1, "Choose a project"),
  status: z.enum(["backlog", "todo", "in_progress", "in_review", "done"]),
  priority: z.enum(["low", "medium", "high", "urgent"]),
  assigneeId: z.string(),
  dueDate: z.string(),
  labels: z.string().max(120),
  subtasks: z.array(z.object({ id: z.string(), title: z.string().trim().min(1, "Give the subtask a title"), done: z.boolean() })),
});

export const commentSchema = z.object({ body: z.string().trim().min(1, "Write a comment first").max(2000) });

export type ProjectValues = z.infer<typeof projectSchema>;
export type TaskValues = z.infer<typeof taskSchema>;
