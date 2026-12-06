import type { Priority, ProjectStatus, TaskStatus } from "./index";

export interface ProjectFilters {
  q?: string;
  status?: ProjectStatus | "all";
  priority?: Priority | "all";
  sort?: "name" | "dueDate" | "progress" | "updatedAt";
  dir?: "asc" | "desc";
  page?: number;
  pageSize?: number;
}

export interface TaskFilters {
  projectId?: string;
  q?: string;
  status?: TaskStatus | "all";
  priority?: Priority | "all";
  assigneeId?: string | "all" | "unassigned";
  sort?: "position" | "dueDate" | "priority" | "title" | "updatedAt";
  dir?: "asc" | "desc";
  page?: number;
  pageSize?: number;
}

export interface ProjectInput {
  name: string;
  description: string;
  ownerId: string;
  memberIds: string[];
  status: ProjectStatus;
  priority: Priority;
  startDate: string;
  dueDate: string;
}

export interface TaskInput {
  projectId: string;
  title: string;
  description: string;
  status: TaskStatus;
  priority: Priority;
  assigneeId: string | null;
  dueDate: string | null;
  labels: string[];
}

export type TaskPatch = Partial<Omit<TaskInput, "projectId">> & { subtasks?: { id: string; title: string; done: boolean }[] };
