import type { Priority, ProjectStatus, Role, TaskStatus } from "@/types";

export const ROLE_LABELS: Record<Role, string> = {
  platform_admin: "Platform Administrator",
  org_owner: "Organization Owner",
  project_manager: "Project Manager",
  team_member: "Team Member",
  auditor: "Auditor",
};
export const ROLES = Object.keys(ROLE_LABELS) as Role[];

export const TASK_STATUSES: { value: TaskStatus; label: string }[] = [
  { value: "backlog", label: "Backlog" },
  { value: "todo", label: "To Do" },
  { value: "in_progress", label: "In Progress" },
  { value: "in_review", label: "In Review" },
  { value: "done", label: "Done" },
];
export const STATUS_LABEL = Object.fromEntries(TASK_STATUSES.map((s) => [s.value, s.label])) as Record<TaskStatus, string>;

export const PRIORITIES: { value: Priority; label: string }[] = [
  { value: "low", label: "Low" },
  { value: "medium", label: "Medium" },
  { value: "high", label: "High" },
  { value: "urgent", label: "Urgent" },
];
export const PRIORITY_LABEL = Object.fromEntries(PRIORITIES.map((p) => [p.value, p.label])) as Record<Priority, string>;
export const PRIORITY_RANK: Record<Priority, number> = { low: 0, medium: 1, high: 2, urgent: 3 };

export const PROJECT_STATUSES: { value: ProjectStatus; label: string }[] = [
  { value: "planning", label: "Planning" },
  { value: "active", label: "Active" },
  { value: "on_hold", label: "On hold" },
  { value: "completed", label: "Completed" },
  { value: "archived", label: "Archived" },
];
export const PROJECT_STATUS_LABEL = Object.fromEntries(PROJECT_STATUSES.map((s) => [s.value, s.label])) as Record<ProjectStatus, string>;

export const DEMO_PASSWORD = "demo1234";
export const STORAGE_KEYS = {
  db: "worksphere.db.v1",
  session: "worksphere.session.v1",
  sidebar: "worksphere.sidebar",
  theme: "worksphere.theme",
  failApi: "worksphere.demo.failApi",
} as const;
