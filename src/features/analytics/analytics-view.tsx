"use client";

import { useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import { Activity, AlertTriangle, CheckCircle2, Clock3, RefreshCw, ShieldCheck } from "lucide-react";
import { Bar, BarChart, CartesianGrid, Cell, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/misc";
import { apiConfig } from "@/services/api/config";
import { analyticsService, type AnalyticsSummary, type CycleTimeAnalytics, type DeliveryAnalytics, type ProjectHealthAnalytics, type WorkloadAnalytics, type WorkloadMetric } from "@/services/analytics.service";
import { projectService } from "@/services/project.service";
import { teamService } from "@/services/workspace.service";
import { isOverdue } from "@/lib/utils";
import { useCtx } from "@/store/session";
import type { ProjectWithStats } from "@/types";
import { ContextNotice, Metric, ModuleIntro, Panel, QueryState } from "@/features/extended/shared";

interface ProjectHealthRow { project: ProjectWithStats; result: ProjectHealthAnalytics }
interface AnalyticsDashboardData {
  summary: AnalyticsSummary;
  workload: WorkloadAnalytics;
  cycle: CycleTimeAnalytics;
  delivery: DeliveryAnalytics;
  projects: ProjectHealthRow[];
  memberNames: Map<string, string>;
  demo: boolean;
}

function median(values: number[]) {
  if (!values.length) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[mid]! : (sorted[mid - 1]! + sorted[mid]!) / 2;
}

async function mockAnalytics(ctx: ReturnType<typeof useCtx>): Promise<AnalyticsDashboardData> {
  const [tasksPage, projectsPage, members] = await Promise.all([
    import("@/services/task.service").then(({ taskService }) => taskService.list(ctx, { page: 1, pageSize: 1000 })),
    projectService.list(ctx, { page: 1, pageSize: 100 }),
    teamService.list(ctx),
  ]);
  const tasks = tasksPage.items;
  const projects = projectsPage.items;
  const done = tasks.filter((task) => task.status === "done");
  const overdue = tasks.filter((task) => isOverdue(task.dueDate, task.status === "done"));
  const cycles = done.map((task) => Math.max(0, (new Date(task.updatedAt).getTime() - new Date(task.createdAt).getTime()) / 86_400_000));
  const average = cycles.length ? cycles.reduce((a, b) => a + b, 0) / cycles.length : null;
  const workload: WorkloadAnalytics["workload"] = {};
  for (const member of members) {
    const assigned = tasks.filter((task) => task.assigneeId === member.id);
    workload[member.id] = {
      total: assigned.length,
      completed: assigned.filter((task) => task.status === "done").length,
      overdue: assigned.filter((task) => isOverdue(task.dueDate, task.status === "done")).length,
      high_priority_open: assigned.filter((task) => task.status !== "done" && (task.priority === "high" || task.priority === "urgent")).length,
      completion_rate: assigned.length ? assigned.filter((task) => task.status === "done").length / assigned.length * 100 : 0,
    };
  }
  const unassigned = tasks.filter((task) => !task.assigneeId);
  if (unassigned.length) workload.unassigned = { total: unassigned.length, completed: unassigned.filter((task) => task.status === "done").length, overdue: unassigned.filter((task) => isOverdue(task.dueDate, task.status === "done")).length, high_priority_open: unassigned.filter((task) => task.status !== "done" && (task.priority === "high" || task.priority === "urgent")).length, completion_rate: unassigned.filter((task) => task.status === "done").length / unassigned.length * 100 };
  const healthRows: ProjectHealthRow[] = projects.map((project) => {
    const scoped = tasks.filter((task) => task.projectId === project.id);
    const projectOverdue = scoped.filter((task) => isOverdue(task.dueDate, task.status === "done")).length;
    const high = scoped.filter((task) => task.status !== "done" && (task.priority === "high" || task.priority === "urgent")).length;
    const health: ProjectHealthAnalytics = {
      organization_id: ctx.orgId, project_id: project.id, health: projectOverdue > 0 || high >= 3 ? "at_risk" : "healthy",
      metrics: { total_tasks: scoped.length, completed_tasks: scoped.filter((task) => task.status === "done").length, open_tasks: scoped.filter((task) => task.status !== "done").length, overdue_tasks: projectOverdue, high_priority_open_tasks: high, completion_rate: scoped.length ? scoped.filter((task) => task.status === "done").length / scoped.length * 100 : 0, on_time_completion_rate: null, average_cycle_time_days: null, median_cycle_time_days: null },
    };
    return { project, result: health };
  });
  return {
    summary: { completionRate: tasks.length ? done.length / tasks.length * 100 : 0, overdue: overdue.length, cycleTimeDays: average, medianCycleTimeDays: median(cycles), totalTasks: tasks.length, completedTasks: done.length },
    workload: { organization_id: ctx.orgId, workload, unassigned_tasks: unassigned.length, total_tasks: tasks.length },
    cycle: { organization_id: ctx.orgId, project_id: null, completed_tasks: done.length, average_cycle_time_days: average, median_cycle_time_days: median(cycles) },
    delivery: { organization_id: ctx.orgId, project_id: null, total_tasks: tasks.length, completed_tasks: done.length, open_tasks: tasks.length - done.length, overdue_tasks: overdue.length, completion_rate: tasks.length ? done.length / tasks.length * 100 : 0, on_time_completion_rate: null },
    projects: healthRows, memberNames: new Map(members.map((member) => [member.id, member.name])), demo: true,
  };
}

async function loadLiveAnalytics(ctx: ReturnType<typeof useCtx>): Promise<AnalyticsDashboardData> {
  const [summary, workload, cycle, delivery, projectPage, members] = await Promise.all([
    analyticsService.summary(ctx.orgId), analyticsService.workload(ctx.orgId), analyticsService.cycleTime(ctx.orgId), analyticsService.delivery(ctx.orgId),
    projectService.list(ctx, { page: 1, pageSize: 100 }), teamService.list(ctx),
  ]);
  const projects = await Promise.all(projectPage.items.map(async (project: ProjectWithStats) => ({ project, result: await analyticsService.projectHealth(ctx.orgId, project.id) })));
  return { summary, workload, cycle, delivery, projects, memberNames: new Map(members.map((member) => [member.id, member.name])), demo: false };
}

const tooltip = { contentStyle: { background: "var(--surface)", border: "1px solid var(--line)", borderRadius: 8, color: "var(--ink)", fontSize: 12 } };

export function AnalyticsView() {
  const ctx = useCtx();
  const query = useQuery({ queryKey: ["analytics-dashboard", ctx.orgId, ctx.userId, ctx.role], queryFn: () => apiConfig.useMock ? mockAnalytics(ctx) : loadLiveAnalytics(ctx), staleTime: 20_000 });
  const data = query.data;
  const workloadRows = useMemo(() => data ? (Object.entries(data.workload.workload) as [string, WorkloadMetric][]).map(([id, metric]) => ({ name: data.memberNames.get(id) ?? (id === "unassigned" ? "Unassigned" : id.slice(0, 8)), tasks: metric.total, completed: metric.completed, overdue: metric.overdue })).sort((a, b) => b.tasks - a.tasks).slice(0, 8) : [], [data]);
  const deliveryParts = useMemo(() => data ? [
    { name: "Completed", value: data.delivery.completed_tasks },
    { name: "Overdue", value: data.delivery.overdue_tasks },
    { name: "Other open", value: Math.max(0, data.delivery.open_tasks - data.delivery.overdue_tasks) },
  ].filter((part) => part.value > 0) : [], [data]);
  const cycleRows = data ? [{ name: "Average", days: data.cycle.average_cycle_time_days ?? 0 }, { name: "Median", days: data.cycle.median_cycle_time_days ?? 0 }] : [];

  return <div className="space-y-5 pop-in">
    <ModuleIntro title="Analytics" description="Understand workload, project health, delivery and cycle time across the current workspace." actions={<Button variant="secondary" onClick={() => void query.refetch()} loading={query.isFetching}><RefreshCw className="size-3.5" />Refresh data</Button>} />
    <QueryState isLoading={query.isLoading} error={query.error} retry={() => void query.refetch()}>
      {data && <>
        {data.demo && <ContextNotice>Demo mode is enabled. These metrics are calculated from the browser&apos;s simulated workspace data. Switch to connected mode to view the authenticated Express → FastAPI analytics pipeline.</ContextNotice>}
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          <Metric label="Total tasks" value={data.summary.totalTasks.toLocaleString()} hint="Visible in this workspace" icon={Activity} />
          <Metric label="Completed" value={data.summary.completedTasks.toLocaleString()} hint={`${data.summary.completionRate.toFixed(1)}% completion rate`} icon={CheckCircle2} tone="good" />
          <Metric label="Overdue" value={data.summary.overdue.toLocaleString()} hint="Open tasks past their due date" icon={AlertTriangle} tone={data.summary.overdue ? "danger" : "good"} />
          <Metric label="Average cycle time" value={data.summary.cycleTimeDays === null ? "—" : `${data.summary.cycleTimeDays.toFixed(1)}d`} hint="Elapsed days for completed work" icon={Clock3} />
        </div>
        <div className="grid gap-4 xl:grid-cols-[minmax(0,1.25fr)_minmax(280px,0.75fr)]">
          <Panel title="Team workload" description="Task distribution by assignee"><div className="h-64" role="img" aria-label="Bar chart showing tasks per team member"><ResponsiveContainer width="100%" height="100%"><BarChart data={workloadRows} margin={{ top: 5, right: 10, left: -18, bottom: 5 }}><CartesianGrid vertical={false} stroke="var(--line)" /><XAxis dataKey="name" tick={{ fill: "var(--ink-3)", fontSize: 11 }} tickLine={false} axisLine={false} /><YAxis allowDecimals={false} tick={{ fill: "var(--ink-3)", fontSize: 11 }} tickLine={false} axisLine={false} /><Tooltip {...tooltip} /><Bar dataKey="tasks" name="Tasks" fill="var(--accent)" radius={[4, 4, 0, 0]} maxBarSize={40} /><Bar dataKey="completed" name="Completed" fill="var(--ok)" radius={[4, 4, 0, 0]} maxBarSize={40} /></BarChart></ResponsiveContainer></div>
            <div className="mt-2 flex flex-wrap items-center justify-between gap-2 border-t border-line pt-3 text-xs text-ink-3"><span>{data.workload.total_tasks} total tasks across assignees</span><span>{data.workload.unassigned_tasks} unassigned</span></div>
          </Panel>
          <Panel title="Delivery mix" description="Completed work and remaining backlog"><div className="relative h-64"><ResponsiveContainer width="100%" height="100%"><PieChart><Pie data={deliveryParts} dataKey="value" nameKey="name" innerRadius={66} outerRadius={94} paddingAngle={3} stroke="none">{deliveryParts.map((part, i) => <Cell key={part.name} fill={["var(--ok)", "var(--danger)", "var(--accent)"][i % 3]} />)}</Pie><Tooltip {...tooltip} /></PieChart></ResponsiveContainer><div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center"><span className="text-2xl font-semibold">{data.delivery.completion_rate.toFixed(0)}%</span><span className="text-xs text-ink-3">complete</span></div></div><div className="flex flex-wrap justify-center gap-3 text-xs text-ink-3">{deliveryParts.map((part, i) => <span key={part.name} className="flex items-center gap-1.5"><span className="size-2 rounded-full" style={{ background: ["var(--ok)", "var(--danger)", "var(--accent)"][i % 3] }} />{part.name} · {part.value}</span>)}</div></Panel>
        </div>
        <div className="grid gap-4 xl:grid-cols-2">
          <Panel title="Cycle time" description={`${data.cycle.completed_tasks} completed tasks included`}><div className="h-56" role="img" aria-label="Bar chart comparing average and median cycle time"><ResponsiveContainer width="100%" height="100%"><BarChart data={cycleRows} margin={{ top: 5, right: 12, left: -18, bottom: 5 }}><CartesianGrid vertical={false} stroke="var(--line)" /><XAxis dataKey="name" tick={{ fill: "var(--ink-3)", fontSize: 12 }} tickLine={false} axisLine={false} /><YAxis tick={{ fill: "var(--ink-3)", fontSize: 11 }} tickLine={false} axisLine={false} /><Tooltip {...tooltip} formatter={(value) => [`${Number(value).toFixed(2)} days`, "Cycle time"]} /><Bar dataKey="days" fill="var(--accent)" radius={[4, 4, 0, 0]} maxBarSize={52} /></BarChart></ResponsiveContainer></div><div className="flex justify-between border-t border-line pt-3 text-xs text-ink-3"><span>Average: {data.cycle.average_cycle_time_days === null ? "Not available" : `${data.cycle.average_cycle_time_days.toFixed(2)} days`}</span><span>Median: {data.cycle.median_cycle_time_days === null ? "Not available" : `${data.cycle.median_cycle_time_days.toFixed(2)} days`}</span></div></Panel>
          <Panel title="Project health" description="Backend health heuristic: overdue work or a concentration of high-priority open tasks">
            {data.projects.length ? <div className="space-y-3">{data.projects.map(({ project, result }) => { const atRisk = result.health === "at_risk"; const total = Number(result.metrics.total_tasks ?? 0); const complete = Number(result.metrics.completed_tasks ?? 0); const percent = total ? complete / total * 100 : 0; return <div key={project.id}><div className="mb-1 flex items-center justify-between gap-2"><span className="min-w-0 truncate text-sm font-medium">{project.name}</span><Badge tone={atRisk ? "warn" : "ok"}>{atRisk ? "At risk" : "Healthy"}</Badge></div><Progress value={percent} label={`${project.name} completion`} /><div className="mt-1 flex justify-between text-[11px] text-ink-3"><span>{complete}/{total} completed</span><span>{Number(result.metrics.overdue_tasks ?? 0)} overdue</span></div></div>; })}</div> : <div className="flex items-center gap-2 py-8 text-sm text-ink-3"><ShieldCheck className="size-4" />No projects available for health analysis.</div>}
          </Panel>
        </div>
        <Panel title="Workload details" description="A closer look at assignment volume and open work">
          {workloadRows.length ? <div className="overflow-x-auto"><table className="w-full min-w-[34rem] text-left text-[13px]"><thead className="text-xs text-ink-3"><tr><th className="pb-2 font-medium">Assignee</th><th className="pb-2 font-medium">Total tasks</th><th className="pb-2 font-medium">Completed</th><th className="pb-2 font-medium">Overdue</th><th className="pb-2 font-medium">Completion</th></tr></thead><tbody className="divide-y divide-line">{workloadRows.map((row) => { const metric = data.workload.workload[Object.keys(data.workload.workload).find((id) => (data.memberNames.get(id) ?? (id === "unassigned" ? "Unassigned" : id.slice(0, 8))) === row.name)!]; return <tr key={row.name}><td className="py-2.5 font-medium">{row.name}</td><td>{row.tasks}</td><td className="text-ok">{row.completed}</td><td className={row.overdue ? "text-danger" : "text-ink-2"}>{row.overdue}</td><td>{metric ? `${metric.completion_rate.toFixed(0)}%` : "—"}</td></tr>; })}</tbody></table></div> : <p className="text-sm text-ink-3">No workload data is available yet.</p>}
        </Panel>
        <p className="text-xs text-ink-3">On-time completion rate: {data.delivery.on_time_completion_rate === null ? "not available for this data set" : `${data.delivery.on_time_completion_rate.toFixed(1)}%`}. The backend&apos;s project-health status is a transparent heuristic, not a predictive model.</p>
      </>}
    </QueryState>
  </div>;
}
