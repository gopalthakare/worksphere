"use client";

import { useMemo, useState } from "react";
import { useToast } from "@/components/feedback/toast";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/misc";
import { formatDate } from "@/lib/utils";
import type { Task } from "@/types";
import { useCtx } from "@/store/session";
import { downloadCsv, ModuleIntro, Panel, QueryState, useWorkspaceSnapshot, ContextNotice, Metric } from "@/features/extended/shared";
import { BarChart3, Download, FileSpreadsheet, FolderKanban, ListTodo, RefreshCw } from "lucide-react";

const EMPTY_REPORT_TASKS: Task[] = [];

export function ReportsView() {
  const snapshot = useWorkspaceSnapshot();
  const ctx = useCtx();
  const toast = useToast();
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const tasks = snapshot.data?.tasks ?? EMPTY_REPORT_TASKS;
  const projects = snapshot.data?.projects ?? [];
  const filtered = useMemo(() => tasks.filter((task) => {
    const date = task.createdAt.slice(0, 10);
    return (!from || date >= from) && (!to || date <= to);
  }), [tasks, from, to]);
  const completed = filtered.filter((task) => task.status === "done").length;
  const overdue = filtered.filter((task) => !!task.dueDate && task.status !== "done" && task.dueDate.slice(0, 10) < new Date().toISOString().slice(0, 10)).length;

  function exportTasks() {
    downloadCsv(`worksphere-tasks-${ctx.orgId.slice(0, 8)}.csv`, ["Task key", "Title", "Project ID", "Status", "Priority", "Assignee ID", "Due date", "Created at", "Updated at"], filtered.map((task) => [task.key, task.title, task.projectId, task.status, task.priority, task.assigneeId ?? "", task.dueDate ?? "", task.createdAt, task.updatedAt]));
    toast.push({ tone: "success", title: "Task report downloaded", description: `${filtered.length} rows exported as CSV.` });
  }
  function exportProjects() {
    downloadCsv(`worksphere-projects-${ctx.orgId.slice(0, 8)}.csv`, ["Project", "Description", "Status", "Priority", "Start date", "Due date", "Task count", "Completed tasks", "Overdue tasks", "Progress %"], projects.map((project) => [project.name, project.description, project.status, project.priority, project.startDate, project.dueDate, project.stats.total, project.stats.done, project.stats.overdue, project.stats.progress]));
    toast.push({ tone: "success", title: "Project report downloaded", description: `${projects.length} projects exported as CSV.` });
  }

  return <div className="space-y-5 pop-in">
    <ModuleIntro title="Reports" description="Prepare workspace-level exports for project and task reviews." actions={<Button variant="secondary" onClick={() => void snapshot.refetch()} loading={snapshot.isFetching}><RefreshCw className="size-3.5" />Refresh data</Button>} />
    <ContextNotice>Exports are assembled from authenticated, paginated Express API responses in this browser. The separate Python streaming-report API is not yet exposed through a user-authenticated Express report route, so these downloads are not the 50 MiB streaming workflow.</ContextNotice>
    <QueryState isLoading={snapshot.isLoading} error={snapshot.error} retry={() => void snapshot.refetch()}>
      <div className="grid gap-3 sm:grid-cols-3"><Metric label="Tasks in export" value={filtered.length} icon={ListTodo} hint="After selected date filters" /><Metric label="Completed" value={completed} icon={BarChart3} tone="good" hint="Tasks marked done" /><Metric label="Overdue" value={overdue} icon={BarChart3} tone={overdue ? "danger" : "good"} hint="Open tasks past due" /></div>
      <Panel title="Task report" description="Export tasks created within a date range">
        <div className="mb-4 flex flex-wrap items-end gap-3"><label className="space-y-1"><span className="block text-xs font-medium text-ink-2">Created from</span><input type="date" value={from} onChange={(e) => setFrom(e.target.value)} className="h-9 rounded-md border border-line bg-surface px-3 text-sm" /></label><label className="space-y-1"><span className="block text-xs font-medium text-ink-2">Created to</span><input type="date" value={to} onChange={(e) => setTo(e.target.value)} className="h-9 rounded-md border border-line bg-surface px-3 text-sm" /></label><Button variant="ghost" size="sm" onClick={() => { setFrom(""); setTo(""); }}>Clear dates</Button><div className="ml-auto"><Button onClick={exportTasks}><Download className="size-4" />Download tasks CSV</Button></div></div>
        <div className="flex flex-wrap gap-2 text-xs text-ink-3"><Badge>{filtered.length} rows</Badge><span>Includes task status, priority, assignee, due date and timestamps.</span></div>
      </Panel>
      <div className="grid gap-4 md:grid-cols-2">
        <Card className="p-4"><div className="flex items-start gap-3"><span className="grid size-10 place-items-center rounded-md bg-accent-soft text-accent"><FolderKanban className="size-5" /></span><div className="min-w-0 flex-1"><h2 className="text-sm font-semibold">Project portfolio</h2><p className="mt-1 text-xs text-ink-3">Project status, priority, delivery dates and task progress.</p></div></div><div className="mt-4 flex items-center justify-between border-t border-line pt-3"><span className="text-xs text-ink-3">{projects.length} projects available</span><Button variant="secondary" size="sm" onClick={exportProjects}><FileSpreadsheet className="size-3.5" />Export CSV</Button></div></Card>
        <Card className="p-4"><div className="flex items-start gap-3"><span className="grid size-10 place-items-center rounded-md bg-ok-soft text-ok"><BarChart3 className="size-5" /></span><div className="min-w-0 flex-1"><h2 className="text-sm font-semibold">Analytics overview</h2><p className="mt-1 text-xs text-ink-3">Completion, workload, cycle-time and project-health summaries from the analytics service.</p></div></div><div className="mt-4 flex items-center justify-between border-t border-line pt-3"><span className="text-xs text-ink-3">Live service dashboard</span><a href="/analytics" className="text-xs font-medium text-accent hover:underline">Open analytics →</a></div></Card>
      </div>
      <Panel title="Export preview" description="First five rows from the selected task report"><div className="overflow-x-auto"><table className="w-full min-w-[36rem] text-left text-xs"><thead className="text-ink-3"><tr><th className="pb-2 font-medium">Task</th><th className="pb-2 font-medium">Project</th><th className="pb-2 font-medium">Status</th><th className="pb-2 font-medium">Priority</th><th className="pb-2 font-medium">Due</th></tr></thead><tbody className="divide-y divide-line">{filtered.slice(0, 5).map((task) => <tr key={task.id}><td className="py-2"><span className="text-ink-3">{task.key}</span> · {task.title}</td><td>{projects.find((p) => p.id === task.projectId)?.name ?? "—"}</td><td>{task.status.replaceAll("_", " ")}</td><td>{task.priority}</td><td>{formatDate(task.dueDate)}</td></tr>)}</tbody></table>{filtered.length === 0 && <p className="py-7 text-center text-sm text-ink-3">No tasks match the selected dates.</p>}</div></Panel>
    </QueryState>
  </div>;
}
