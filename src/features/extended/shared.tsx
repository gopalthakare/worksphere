"use client";

import { useCallback, useEffect, useRef, useState, type Dispatch, type ReactNode, type SetStateAction } from "react";
import { useQuery } from "@tanstack/react-query";
import { Activity, AlertCircle, ArrowUpRight, CalendarDays, CheckCircle2, Clock3, FolderKanban, ListTodo, Users } from "lucide-react";
import { Card, Progress, Skeleton } from "@/components/ui/misc";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { ErrorState } from "@/components/feedback/states";
import { PageHeader } from "@/components/layout/page-header";
import { formatDate, isOverdue } from "@/lib/utils";
import { projectService } from "@/services/project.service";
import { taskService } from "@/services/task.service";
import { useCtx } from "@/store/session";
import type { ProjectWithStats, Task } from "@/types";

export interface WorkspaceSnapshot { tasks: Task[]; projects: ProjectWithStats[] }

export async function loadWorkspaceSnapshot(ctx: ReturnType<typeof useCtx>): Promise<WorkspaceSnapshot> {
  const pageSize = 100;
  const first = await taskService.list(ctx, { page: 1, pageSize, sort: "updatedAt", dir: "desc" });
  const pages = Math.min(Math.ceil(first.total / pageSize), 100);
  const rest = pages > 1
    ? await Promise.all(Array.from({ length: pages - 1 }, (_, i) => taskService.list(ctx, { page: i + 2, pageSize, sort: "updatedAt", dir: "desc" })))
    : [];
  const tasks = [ ...first.items, ...rest.flatMap((p) => p.items) ];
  const projectsPage = await projectService.list(ctx, { page: 1, pageSize: 100, sort: "updatedAt", dir: "desc" });
  return { tasks, projects: projectsPage.items };
}

export function useWorkspaceSnapshot() {
  const ctx = useCtx();
  return useQuery({
    queryKey: ["workspace-snapshot", ctx.orgId, ctx.userId, ctx.role],
    queryFn: () => loadWorkspaceSnapshot(ctx),
    staleTime: 20_000,
  });
}

export function ModuleIntro({ title, description, actions }: { title: string; description: string; actions?: ReactNode }) {
  return <PageHeader title={title} description={description} actions={actions} />;
}

export function Panel({ title, description, action, children, className = "" }: { title: string; description?: string; action?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <Card className={`min-w-0 p-4 ${className}`}>
      <div className="mb-3 flex items-start justify-between gap-3">
        <div className="min-w-0"><h2 className="text-sm font-semibold">{title}</h2>{description && <p className="mt-0.5 text-xs text-ink-3">{description}</p>}</div>
        {action}
      </div>
      {children}
    </Card>
  );
}

export function Metric({ label, value, hint, icon: Icon = Activity, tone = "default" }: {
  label: string; value: string | number; hint?: string; icon?: typeof Activity; tone?: "default" | "good" | "warn" | "danger";
}) {
  const colors = tone === "good" ? "text-ok bg-ok-soft" : tone === "warn" ? "text-warn bg-warn-soft" : tone === "danger" ? "text-danger bg-danger-soft" : "text-accent bg-accent-soft";
  return (
    <Card className="group p-4 transition-[border-color,transform] duration-200 hover:-translate-y-0.5 hover:border-accent/40">
      <div className="flex items-center justify-between gap-2"><p className="text-[13px] text-ink-2">{label}</p><span className={`grid size-8 place-items-center rounded-md ${colors}`}><Icon className="size-4" /></span></div>
      <p className="mt-2 text-2xl font-semibold tracking-tight">{value}</p>
      {hint && <p className="mt-1 text-xs text-ink-3">{hint}</p>}
    </Card>
  );
}

export function LoadingGrid({ count = 4 }: { count?: number }) {
  return <div className="space-y-4" aria-busy="true" aria-label="Loading workspace data"><div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">{Array.from({ length: count }, (_, i) => <Skeleton key={i} className="h-28" />)}</div><Skeleton className="h-64" /></div>;
}

export function QueryState({ isLoading, error, retry, children }: { isLoading: boolean; error: unknown; retry: () => void; children: ReactNode }) {
  if (isLoading) return <LoadingGrid />;
  if (error) return <ErrorState error={error} onRetry={retry} />;
  return <>{children}</>;
}

export function EmptyNotice({ title, detail, icon: Icon = ListTodo, action }: { title: string; detail: string; icon?: typeof ListTodo; action?: ReactNode }) {
  return <div className="flex flex-col items-center rounded-lg border border-dashed border-line px-5 py-10 text-center"><span className="grid size-10 place-items-center rounded-full bg-surface-2 text-ink-3"><Icon className="size-5" /></span><p className="mt-3 text-sm font-semibold">{title}</p><p className="mt-1 max-w-md text-sm text-ink-2">{detail}</p>{action && <div className="mt-4">{action}</div>}</div>;
}

export function ContextNotice({ children, tone = "info" }: { children: ReactNode; tone?: "info" | "warning" }) {
  return <div className={`flex items-start gap-2 rounded-md border px-3 py-2.5 text-[13px] ${tone === "warning" ? "border-warn/25 bg-warn-soft text-warn" : "border-line bg-surface-2 text-ink-2"}`}><AlertCircle className="mt-0.5 size-4 shrink-0" /> <div>{children}</div></div>;
}

export function StatusPill({ children, tone = "neutral" }: { children: ReactNode; tone?: "neutral" | "ok" | "warn" | "danger" | "accent" }) {
  return <Badge tone={tone}>{children}</Badge>;
}

export function usePersistedState<T>(key: string, initial: T): [T, Dispatch<SetStateAction<T>>, boolean] {
  const initialRef = useRef(initial);
  const [stored, setStored] = useState<{ key: string; value: T; ready: boolean }>({ key, value: initialRef.current, ready: false });
  useEffect(() => {
    let value = initialRef.current;
    try {
      const raw = window.localStorage.getItem(key);
      if (raw) value = JSON.parse(raw) as T;
    } catch { /* Ignore malformed local preferences and keep the safe default. */ }
    setStored({ key, value, ready: true });
  }, [key]);
  useEffect(() => {
    if (!stored.ready || stored.key !== key) return;
    try { window.localStorage.setItem(key, JSON.stringify(stored.value)); } catch { /* Storage can be unavailable in private browsing. */ }
  }, [key, stored]);
  const setValue = useCallback<Dispatch<SetStateAction<T>>>((next) => {
    setStored((current) => {
      const base = current.key === key ? current.value : initialRef.current;
      const value = typeof next === "function" ? (next as (previous: T) => T)(base) : next;
      return { key, value, ready: current.key === key ? current.ready : true };
    });
  }, [key]);
  return [stored.key === key ? stored.value : initialRef.current, setValue, stored.key === key && stored.ready];
}

export function csvCell(value: unknown): string {
  const text = value === null || value === undefined ? "" : String(value);
  return `"${text.replace(/"/g, '""')}"`;
}

export function downloadCsv(filename: string, headers: string[], rows: unknown[][]) {
  const content = [headers, ...rows].map((row) => row.map(csvCell).join(",")).join("\r\n");
  const blob = new Blob(["\uFEFF", content], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function taskDueLabel(task: Task) {
  if (!task.dueDate) return "No due date";
  return isOverdue(task.dueDate, task.status === "done") ? `Overdue · ${formatDate(task.dueDate)}` : formatDate(task.dueDate);
}

export const quickStatsIcons = { tasks: ListTodo, projects: FolderKanban, team: Users, calendar: CalendarDays, done: CheckCircle2, cycle: Clock3, arrow: ArrowUpRight };
