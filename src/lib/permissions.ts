import type { Role, Task } from "@/types";

export type Action =
  | "project.create" | "project.edit" | "project.delete" | "project.archive"
  | "task.create" | "task.edit" | "task.move" | "task.delete" | "comment.create";

const FULL: Action[] = ["project.create", "project.edit", "project.delete", "project.archive", "task.create", "task.edit", "task.move", "task.delete", "comment.create"];

/** Frontend capability hints. The backend independently enforces authorization and tenant isolation. */
const MATRIX: Record<Role, Action[]> = {
  platform_admin: [],
  org_owner: FULL,
  project_manager: ["project.create", "project.edit", "project.archive", "task.create", "task.edit", "task.move", "task.delete", "comment.create"],
  team_member: ["task.create", "task.edit", "task.move", "comment.create"],
  auditor: [],
};

export function can(role: Role, action: Action, opts?: { task?: Pick<Task, "assigneeId" | "reporterId">; userId?: string }): boolean {
  if (!MATRIX[role].includes(action)) return false;
  // Team members may only change tasks they are assigned to or reported.
  if (role === "team_member" && (action === "task.edit" || action === "task.move") && opts?.task) {
    return opts.task.assigneeId === opts.userId || opts.task.reporterId === opts.userId;
  }
  return true;
}

export const isReadOnlyRole = (role: Role) => role === "auditor" || role === "platform_admin";

const ALL_ROLES: Role[] = ["platform_admin", "org_owner", "project_manager", "team_member", "auditor"];
/** Route access by first path segment. Unknown segments are not accessible. */
const ROUTE_ROLES: Record<string, Role[]> = {
  dashboard: ALL_ROLES,
  projects: ALL_ROLES,
  tasks: ALL_ROLES,
  team: ALL_ROLES,
  calendar: ALL_ROLES,
  organizations: ["platform_admin", "org_owner"],
  milestones: ["platform_admin", "org_owner", "project_manager"],
  workflows: ["platform_admin", "org_owner", "project_manager"],
  files: ALL_ROLES,
  analytics: ["platform_admin", "org_owner", "project_manager", "auditor"],
  reports: ["platform_admin", "org_owner", "project_manager", "auditor"],
  activity: ALL_ROLES,
  "audit-logs": ["platform_admin", "org_owner", "auditor"],
  settings: ALL_ROLES,
};

export function canAccessRoute(role: Role, pathname: string): boolean {
  const seg = pathname.split("/").filter(Boolean)[0] ?? "";
  return (ROUTE_ROLES[seg] ?? []).includes(role);
}
