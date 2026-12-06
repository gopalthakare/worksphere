import { cn } from "@/lib/utils";
import { PRIORITY_LABEL, PROJECT_STATUS_LABEL, STATUS_LABEL } from "@/lib/constants";
import type { Priority, ProjectStatus, TaskStatus } from "@/types";

type Tone = "neutral" | "accent" | "ok" | "warn" | "danger";
const tones: Record<Tone, string> = {
  neutral: "bg-surface-2 text-ink-2",
  accent: "bg-accent-soft text-accent",
  ok: "bg-ok-soft text-ok",
  warn: "bg-warn-soft text-warn",
  danger: "bg-danger-soft text-danger",
};

export function Badge({ tone = "neutral", className, children }: { tone?: Tone; className?: string; children: React.ReactNode }) {
  return <span className={cn("inline-flex h-5 items-center gap-1 rounded px-1.5 text-xs font-medium", tones[tone], className)}>{children}</span>;
}

const priorityTone: Record<Priority, Tone> = { low: "neutral", medium: "accent", high: "warn", urgent: "danger" };
export const PriorityBadge = ({ priority }: { priority: Priority }) => <Badge tone={priorityTone[priority]}>{PRIORITY_LABEL[priority]}</Badge>;

const taskTone: Record<TaskStatus, Tone> = { backlog: "neutral", todo: "neutral", in_progress: "accent", in_review: "warn", done: "ok" };
export const TaskStatusBadge = ({ status }: { status: TaskStatus }) => <Badge tone={taskTone[status]}>{STATUS_LABEL[status]}</Badge>;

const projTone: Record<ProjectStatus, Tone> = { planning: "neutral", active: "accent", on_hold: "warn", completed: "ok", archived: "neutral" };
export const ProjectStatusBadge = ({ status }: { status: ProjectStatus }) => <Badge tone={projTone[status]}>{PROJECT_STATUS_LABEL[status]}</Badge>;
