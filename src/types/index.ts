export type Role = "platform_admin" | "org_owner" | "project_manager" | "team_member" | "auditor";
export type TaskStatus = "backlog" | "todo" | "in_progress" | "in_review" | "done";
export type Priority = "low" | "medium" | "high" | "urgent";
export type ProjectStatus = "planning" | "active" | "on_hold" | "completed" | "archived";

export interface User {
  id: string;
  name: string;
  email: string;
  title: string;
  role: Role;
  hue: number;
}

export interface Organization {
  id: string;
  name: string;
  slug: string;
  plan: "Starter" | "Business" | "Enterprise";
  createdAt: string;
  memberIds: string[];
}

export interface Project {
  id: string;
  orgId: string;
  name: string;
  description: string;
  ownerId: string;
  memberIds: string[];
  status: ProjectStatus;
  priority: Priority;
  startDate: string;
  dueDate: string;
  createdAt: string;
  updatedAt: string;
}

export interface ProjectStats {
  total: number;
  done: number;
  overdue: number;
  progress: number;
}
export type ProjectWithStats = Project & { stats: ProjectStats };

export interface Subtask {
  id: string;
  title: string;
  done: boolean;
}

export interface Comment {
  id: string;
  authorId: string;
  body: string;
  createdAt: string;
  parentId: string | null;
  mentions: string[];
}

export interface Task {
  id: string;
  key: string;
  orgId: string;
  projectId: string;
  title: string;
  description: string;
  status: TaskStatus;
  priority: Priority;
  assigneeId: string | null;
  reporterId: string;
  dueDate: string | null;
  labels: string[];
  subtasks: Subtask[];
  comments: Comment[];
  position: number;
  version: number;
  createdAt: string;
  updatedAt: string;
}

export type ActivityType =
  | "task.created" | "task.updated" | "task.moved" | "task.assigned" | "task.commented"
  | "project.created" | "project.updated" | "project.archived" | "member.joined" | "auth.login" | "auth.failed";

export interface ActivityEvent {
  id: string;
  orgId: string;
  projectId?: string;
  taskId?: string;
  actorId: string;
  type: ActivityType;
  message: string;
  createdAt: string;
}

export type NotificationCategory = "assignment" | "mention" | "deadline" | "project" | "invitation" | "workflow";
export interface AppNotification {
  id: string;
  orgId: string;
  userId: string;
  category: NotificationCategory;
  title: string;
  body: string;
  read: boolean;
  createdAt: string;
  href?: string;
}

export interface Paginated<T> {
  items: T[];
  total: number;
  page: number;
  pageSize: number;
}

export interface Ctx {
  orgId: string;
  userId: string;
  role: Role;
}

export class ApiError extends Error {
  status: number;
  constructor(message: string, status = 500) {
    super(message);
    this.name = "ApiError";
    this.status = status;
  }
}

/** Raised when a write is based on a stale version of a task (optimistic concurrency). */
export class ConflictError extends ApiError {
  current: Task;
  constructor(current: Task) {
    super("This task was changed by someone else while you were editing.", 409);
    this.name = "ConflictError";
    this.current = current;
  }
}
