import { BarChart3, Building2, CalendarDays, FileText, FolderKanban, History, LayoutDashboard, ListChecks, Milestone, ScrollText, Settings, Users, Workflow, Paperclip, type LucideIcon } from "lucide-react";
import type { Role } from "@/types";

export interface NavItem {
  label: string;
  href: string;
  icon: LucideIcon;
  roles: Role[];
  /** Ready items render as active navigation links. */
  status: "ready" | "planned";
}
export interface NavSection { title: string; items: NavItem[] }

const ALL: Role[] = ["platform_admin", "org_owner", "project_manager", "team_member", "auditor"];
const MGMT: Role[] = ["platform_admin", "org_owner", "project_manager"];

export const NAV: NavSection[] = [
  {
    title: "Workspace",
    items: [
      { label: "Overview", href: "/dashboard", icon: LayoutDashboard, roles: ALL, status: "ready" },
      { label: "My Tasks", href: "/tasks", icon: ListChecks, roles: ALL, status: "ready" },
      { label: "Projects", href: "/projects", icon: FolderKanban, roles: ALL, status: "ready" },
      { label: "Calendar", href: "/calendar", icon: CalendarDays, roles: ALL, status: "ready" },
      { label: "Team", href: "/team", icon: Users, roles: ALL, status: "ready" },
    ],
  },
  {
    title: "Manage",
    items: [
      { label: "Organizations", href: "/organizations", icon: Building2, roles: ["platform_admin", "org_owner"], status: "ready" },
      { label: "Milestones", href: "/milestones", icon: Milestone, roles: MGMT, status: "ready" },
      { label: "Workflow Automation", href: "/workflows", icon: Workflow, roles: MGMT, status: "ready" },
      { label: "Files & Attachments", href: "/files", icon: Paperclip, roles: ALL, status: "ready" },
    ],
  },
  {
    title: "Insights",
    items: [
      { label: "Analytics", href: "/analytics", icon: BarChart3, roles: ["platform_admin", "org_owner", "project_manager", "auditor"], status: "ready" },
      { label: "Reports", href: "/reports", icon: FileText, roles: ["platform_admin", "org_owner", "project_manager", "auditor"], status: "ready" },
      { label: "Activity Timeline", href: "/activity", icon: History, roles: ALL, status: "ready" },
      { label: "Audit Logs", href: "/audit-logs", icon: ScrollText, roles: ["platform_admin", "org_owner", "auditor"], status: "ready" },
    ],
  },
  {
    title: "Settings",
    items: [{ label: "Settings", href: "/settings", icon: Settings, roles: ALL, status: "ready" }],
  },
];

export const navForRole = (role: Role): NavSection[] =>
  NAV.map((s) => ({ ...s, items: s.items.filter((i) => i.roles.includes(role)) })).filter((s) => s.items.length);
