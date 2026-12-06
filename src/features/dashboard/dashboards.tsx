"use client";

import Link from "next/link";
import { useState } from "react";
import { ErrorState } from "@/components/feedback/states";
import { Avatar } from "@/components/ui/avatar";
import { Badge, PriorityBadge } from "@/components/ui/badge";
import { Input } from "@/components/ui/form";
import { Skeleton } from "@/components/ui/misc";
import { useActivity } from "@/features/activity/hooks";
import { useProjects } from "@/features/projects/hooks";
import { useTasks } from "@/features/tasks/hooks";
import { useTeam } from "@/features/team/hooks";
import { ROLE_LABELS } from "@/lib/constants";
import { formatDate, relativeTime } from "@/lib/utils";
import { platformService } from "@/services/workspace.service";
import { useCtx } from "@/store/session";
import { useQuery } from "@tanstack/react-query";
import { ActivityList, BarSeries, LineSeries, ProjectProgressList, Section, Stat, StatGrid, Synthetic } from "./parts";
import { projectHealth, taskCounts, upcoming, workload } from "./selectors";
import type { Task } from "@/types";

function useWorkspaceData() {
  const projects = useProjects({ pageSize: 100 });
  const tasks = useTasks({ pageSize: 1000 });
  const team = useTeam();
  const failed = projects.error ?? tasks.error ?? team.error;
  return {
    projects: projects.data?.items ?? [], tasks: tasks.data?.items ?? [], team: team.data ?? [],
    loading: projects.isLoading || tasks.isLoading || team.isLoading, error: failed,
    retry: () => { void projects.refetch(); void tasks.refetch(); void team.refetch(); },
  };
}

const Loading = () => <div className="space-y-4" aria-busy="true" aria-label="Loading dashboard"><div className="grid gap-4 sm:grid-cols-4">{[0, 1, 2, 3].map((i) => <Skeleton key={i} className="h-24" />)}</div><Skeleton className="h-64" /></div>;

const UpcomingList = ({ tasks }: { tasks: Task[] }) => tasks.length === 0 ? <p className="text-sm text-ink-3">Nothing due soon.</p> : (
  <ul className="divide-y divide-line">{tasks.map((t) => (
    <li key={t.id} className="flex items-center gap-2 py-2 text-[13px]"><Link href={`/tasks?task=${t.id}`} className="min-w-0 flex-1 truncate hover:underline"><span className="text-ink-3">{t.key}</span> {t.title}</Link><PriorityBadge priority={t.priority} /><span className="w-12 text-right text-ink-3">{formatDate(t.dueDate)}</span></li>
  ))}</ul>
);

export function OwnerDashboard() {
  const d = useWorkspaceData();
  const { data: events = [] } = useActivity({ limit: 6 });
  if (d.error) return <ErrorState error={d.error} onRetry={d.retry} />;
  if (d.loading) return <Loading />;
  const c = taskCounts(d.tasks);
  return (
    <div className="space-y-5">
      <StatGrid>
        <Stat label="Team members" value={d.team.length} /><Stat label="Active projects" value={d.projects.filter((p) => p.status === "active").length} />
        <Stat label="Completed tasks" value={c.done} tone="ok" hint={`of ${c.total}`} /><Stat label="Overdue tasks" value={c.overdue} tone={c.overdue ? "danger" : undefined} />
      </StatGrid>
      <div className="grid gap-5 lg:grid-cols-2">
        <Section title="Team workload" note="Open tasks per person">{d.tasks.length ? <BarSeries data={workload(d.tasks, d.team)} x="name" y="open" label="Open tasks per team member" /> : <p className="text-sm text-ink-3">No tasks yet.</p>}</Section>
        <Section title="Project progress"><ProjectProgressList projects={d.projects} health={(p) => projectHealth(p.stats)} /></Section>
        <Section title="Recent activity"><ActivityList events={events} /></Section>
        <Section title="Pending invitations" action={<Synthetic />}>
          <ul className="divide-y divide-line text-[13px]">{["jordan.kim@example.com", "r.alvarez@example.com"].map((e, i) => <li key={e} className="flex justify-between py-2"><span>{e}</span><span className="text-ink-3">sent {i + 1}d ago</span></li>)}</ul>
          <p className="mt-2 text-xs text-ink-3">Invitation management arrives in the second pass.</p>
        </Section>
      </div>
    </div>
  );
}

export function ManagerDashboard() {
  const d = useWorkspaceData();
  const { data: events = [] } = useActivity({ limit: 6 });
  if (d.error) return <ErrorState error={d.error} onRetry={d.retry} />;
  if (d.loading) return <Loading />;
  const c = taskCounts(d.tasks);
  const rate = c.total ? Math.round((c.done / c.total) * 100) : 0;
  const deadlines = [...d.projects].filter((p) => p.status !== "completed").sort((a, b) => a.dueDate.localeCompare(b.dueDate)).slice(0, 4);
  return (
    <div className="space-y-5">
      <StatGrid>
        <Stat label="Assigned projects" value={d.projects.length} /><Stat label="Task completion" value={`${rate}%`} tone="ok" hint={`${c.done} of ${c.total} done`} />
        <Stat label="Overdue tasks" value={c.overdue} tone={c.overdue ? "danger" : undefined} /><Stat label="Due today" value={c.dueToday} />
      </StatGrid>
      <div className="grid gap-5 lg:grid-cols-2">
        <Section title="Project health" note="Based on the share of overdue tasks"><ProjectProgressList projects={d.projects} health={(p) => projectHealth(p.stats)} /></Section>
        <Section title="Team workload"><BarSeries data={workload(d.tasks, d.team)} x="name" y="open" label="Open tasks per team member" /></Section>
        <Section title="Upcoming project deadlines" note="Milestone tracking arrives in the second pass">
          <ul className="divide-y divide-line text-[13px]">{deadlines.map((p) => <li key={p.id} className="flex justify-between py-2"><Link href={`/projects/${p.id}`} className="hover:underline">{p.name}</Link><span className="text-ink-3">{formatDate(p.dueDate, true)}</span></li>)}</ul>
        </Section>
        <Section title="Recent updates"><ActivityList events={events} /></Section>
      </div>
    </div>
  );
}

export function MemberDashboard() {
  const ctx = useCtx();
  const d = useWorkspaceData();
  const { data: events = [] } = useActivity({ limit: 30 });
  if (d.error) return <ErrorState error={d.error} onRetry={d.retry} />;
  if (d.loading) return <Loading />;
  const mine = d.tasks.filter((t) => t.assigneeId === ctx.userId);
  const c = taskCounts(mine);
  const mentions = d.tasks.flatMap((t) => t.comments.filter((m) => m.mentions.includes(ctx.userId)).map((m) => ({ t, m }))).sort((a, b) => b.m.createdAt.localeCompare(a.m.createdAt)).slice(0, 4);
  const week = [{ name: "Done", count: c.done }, { name: "Open", count: c.open }, { name: "Overdue", count: c.overdue }];
  return (
    <div className="space-y-5">
      <StatGrid>
        <Stat label="My open tasks" value={c.open} /><Stat label="Due today" value={c.dueToday} /><Stat label="Overdue" value={c.overdue} tone={c.overdue ? "danger" : undefined} /><Stat label="Completed" value={c.done} tone="ok" />
      </StatGrid>
      <div className="grid gap-5 lg:grid-cols-2">
        <Section title="Upcoming deadlines" action={<Link href="/tasks" className="text-[13px] text-accent hover:underline">All my tasks</Link>}><UpcomingList tasks={upcoming(mine, 6)} /></Section>
        <Section title="Personal productivity" note="Your assigned tasks by state"><BarSeries data={week} x="name" y="count" label="My tasks by state" /></Section>
        <Section title="My projects"><ProjectProgressList projects={d.projects} /></Section>
        <Section title="Mentions and recent updates">
          {mentions.length > 0 && <ul className="mb-3 space-y-2">{mentions.map(({ t, m }) => <li key={m.id} className="rounded-md bg-accent-soft px-3 py-2 text-[13px]"><Link href={`/tasks?task=${t.id}`} className="font-medium hover:underline">{t.key}</Link>: {m.body}<span className="ml-1 text-ink-3">· {relativeTime(m.createdAt)}</span></li>)}</ul>}
          <ActivityList events={events.slice(0, 5)} />
        </Section>
      </div>
    </div>
  );
}

export function AuditorDashboard() {
  const [q, setQ] = useState("");
  const all = useActivity({ limit: 60 });
  const d = useWorkspaceData();
  if (all.error ?? d.error) return <ErrorState error={all.error ?? d.error} onRetry={() => { void all.refetch(); d.retry(); }} />;
  if (all.isLoading || d.loading) return <Loading />;
  const events = all.data ?? [];
  const security = events.filter((e) => e.type.startsWith("auth."));
  const names = new Map(d.team.map((m) => [m.id, m.name]));
  const shown = events.filter((e) => `${names.get(e.actorId) ?? ""} ${e.message} ${e.type}`.toLowerCase().includes(q.toLowerCase())).slice(0, 12);
  return (
    <div className="space-y-5">
      <p className="rounded-md bg-surface-2 px-3 py-2 text-[13px] text-ink-2">Read-only access. Full audit log filters and event detail views arrive in the second pass.</p>
      <StatGrid>
        <Stat label="Events (recent)" value={events.length} /><Stat label="Project changes" value={events.filter((e) => e.type.startsWith("project.")).length} />
        <Stat label="User activity" value={events.filter((e) => e.type.startsWith("task.")).length} /><Stat label="Failed sign-ins" value={security.filter((e) => e.type === "auth.failed").length} tone={security.some((e) => e.type === "auth.failed") ? "danger" : undefined} />
      </StatGrid>
      <div className="grid gap-5 lg:grid-cols-[3fr_2fr]">
        <Section title="Audit event history">
          <Input type="search" aria-label="Search audit events" placeholder="Search events, people or actions" value={q} onChange={(e) => setQ(e.target.value)} className="mb-2" />
          {shown.length === 0 ? <p className="py-6 text-center text-sm text-ink-3">No events match “{q}”.</p> : (
            <div className="overflow-x-auto"><table className="w-full min-w-[28rem] text-left text-[13px]"><thead className="text-xs text-ink-3"><tr><th className="py-1.5 font-medium">When</th><th className="font-medium">User</th><th className="font-medium">Action</th></tr></thead>
              <tbody className="divide-y divide-line">{shown.map((e) => <tr key={e.id}><td className="py-2 pr-3 text-ink-3">{relativeTime(e.createdAt)}</td><td className="pr-3">{names.get(e.actorId) ?? "—"}</td><td>{e.message}</td></tr>)}</tbody></table></div>
          )}
        </Section>
        <Section title="Security events" note="Sign-ins and membership"><ul className="divide-y divide-line text-[13px]">{security.slice(0, 7).map((e) => <li key={e.id} className="flex items-center justify-between gap-2 py-2"><span>{names.get(e.actorId) ?? "—"} <span className="text-ink-3">{e.message}</span></span><Badge tone={e.type === "auth.failed" ? "danger" : "neutral"}>{e.type === "auth.failed" ? "Failed" : "OK"}</Badge></li>)}</ul></Section>
      </div>
    </div>
  );
}

export function PlatformDashboard() {
  const { data, isLoading, error, refetch } = useQuery({ queryKey: ["platform-overview"], queryFn: () => platformService.overview() });
  if (error) return <ErrorState error={error} onRetry={() => refetch()} />;
  if (isLoading || !data) return <Loading />;
  return (
    <div className="space-y-5">
      <StatGrid>
        <Stat label="Organizations" value={data.orgs.length} /><Stat label="Total users" value={data.totalUsers} />
        <Stat label="Active projects" value={data.activeProjects} /><Stat label="Platform events" value={data.events.length} hint="most recent" />
      </StatGrid>
      <div className="grid gap-5 lg:grid-cols-2">
        <Section title="Organization growth" action={<Synthetic />}><LineSeries data={data.growth} x="month" y="organizations" label="Organizations over the last six months" /></Section>
        <Section title="Organizations">
          <ul className="divide-y divide-line text-[13px]">{data.orgs.map((o) => <li key={o.id} className="flex items-center justify-between py-2"><span className="font-medium">{o.name} <Badge className="ml-1">{o.plan}</Badge></span><span className="text-ink-3">{o.members} members · {o.projects} projects · {o.openTasks} open tasks</span></li>)}</ul>
        </Section>
        <Section title="System health" action={<Synthetic />}>
          <ul className="divide-y divide-line text-[13px]">{data.health.map((h) => <li key={h.service} className="flex items-center justify-between py-2"><span>{h.service}</span><span className="flex items-center gap-2 text-ink-3">{h.latencyMs} ms<Badge tone={h.status === "operational" ? "ok" : "warn"}>{h.status}</Badge></span></li>)}</ul>
        </Section>
        <Section title="Recent registrations" action={<Synthetic />}>
          <ul className="divide-y divide-line text-[13px]">{data.registrations.map((r) => <li key={r.email} className="flex items-center gap-2 py-2"><Avatar name={r.name} hue={(r.name.length * 37) % 360} size={22} /><span className="flex-1">{r.name}<span className="ml-2 text-ink-3">{ROLE_LABELS[r.role]}</span></span><span className="text-ink-3">{r.daysAgo}d ago</span></li>)}</ul>
        </Section>
        <Section title="Recent platform audit events" className="lg:col-span-2">
          <ul className="divide-y divide-line text-[13px]">{data.events.map((e) => <li key={e.id} className="flex justify-between gap-3 py-2"><span><span className="font-medium">{e.actorName}</span> {e.message}</span><span className="shrink-0 text-ink-3">{e.orgName} · {relativeTime(e.createdAt)}</span></li>)}</ul>
        </Section>
      </div>
    </div>
  );
}

