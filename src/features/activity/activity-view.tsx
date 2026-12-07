"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { Activity, ArrowUpRight, Filter, History, Search, ShieldCheck, UserRound } from "lucide-react";
import { useActivity } from "@/features/activity/hooks";
import { useMemberMap } from "@/features/team/hooks";
import { Badge } from "@/components/ui/badge";
import { Input, Select } from "@/components/ui/form";
import { relativeTime } from "@/lib/utils";
import type { ActivityEvent } from "@/types";
import { EmptyNotice, ModuleIntro, Panel, QueryState, Metric } from "@/features/extended/shared";

const EMPTY_ACTIVITY_EVENTS: ActivityEvent[] = [];


const category = (event: ActivityEvent) => event.type.startsWith("task.") ? "Tasks" : event.type.startsWith("project.") ? "Projects" : event.type.startsWith("member.") ? "Team" : event.type.startsWith("auth.") ? "Security" : "Other";

export function ActivityView() {
  const [q, setQ] = useState("");
  const [filter, setFilter] = useState("all");
  const query = useActivity({ limit: 100 });
  const { map } = useMemberMap();
  const events = query.data ?? EMPTY_ACTIVITY_EVENTS;
  const filtered = useMemo(() => events.filter((event) => {
    const person = map.get(event.actorId)?.name ?? "";
    const matchesText = `${person} ${event.message} ${event.type}`.toLowerCase().includes(q.toLowerCase());
    return matchesText && (filter === "all" || category(event).toLowerCase() === filter);
  }), [events, map, q, filter]);
  const projectEvents = events.filter((event) => event.type.startsWith("project.")).length;
  const taskEvents = events.filter((event) => event.type.startsWith("task.")).length;
  const memberEvents = events.filter((event) => event.type.startsWith("member.")).length;

  return <div className="space-y-5 pop-in">
    <ModuleIntro title="Activity timeline" description="A chronological view of project, task, team and workspace events." />
    <QueryState isLoading={query.isLoading} error={query.error} retry={() => void query.refetch()}>
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4"><Metric label="Recent events" value={events.length} icon={Activity} hint="Latest events returned by the API" /><Metric label="Task activity" value={taskEvents} icon={History} /><Metric label="Project changes" value={projectEvents} icon={ArrowUpRight} /><Metric label="Team events" value={memberEvents} icon={UserRound} /></div>
      <Panel title="Workspace activity" description="Search and filter the latest 100 events" action={<Badge>{filtered.length} shown</Badge>}>
        <div className="mb-4 flex flex-wrap gap-2"><div className="relative min-w-[220px] flex-1"><Search className="pointer-events-none absolute left-3 top-1/2 size-3.5 -translate-y-1/2 text-ink-3" /><Input aria-label="Search activity" className="pl-9" placeholder="Search people or activity" value={q} onChange={(e) => setQ(e.target.value)} /></div><Select aria-label="Filter activity category" value={filter} onChange={(e) => setFilter(e.target.value)} className="w-44"><option value="all">All activity</option><option value="tasks">Tasks</option><option value="projects">Projects</option><option value="team">Team</option><option value="security">Security</option></Select></div>
        {filtered.length ? <ol className="divide-y divide-line">{filtered.map((event, index) => {
          const actor = map.get(event.actorId);
          const categoryName = category(event);
          return <li key={event.id} className="flex gap-3 py-3 pop-in" style={{ animationDelay: `${Math.min(index, 10) * 20}ms` } as React.CSSProperties}><span className="mt-0.5 grid size-8 shrink-0 place-items-center rounded-full bg-surface-2 text-ink-2">{categoryName === "Security" ? <ShieldCheck className="size-4" /> : categoryName === "Team" ? <UserRound className="size-4" /> : categoryName === "Projects" ? <ArrowUpRight className="size-4" /> : <Activity className="size-4" />}</span><div className="min-w-0 flex-1"><div className="flex flex-wrap items-center gap-2"><span className="text-sm font-medium">{actor?.name ?? "Workspace member"}</span><Badge>{categoryName}</Badge><span className="text-xs text-ink-3">{relativeTime(event.createdAt)}</span></div><p className="mt-1 text-sm text-ink-2">{event.message}</p><div className="mt-1 flex flex-wrap gap-2 text-xs">{event.projectId && <Link href={`/projects/${event.projectId}`} className="text-accent hover:underline">View project</Link>}{event.taskId && <Link href={`/tasks?task=${event.taskId}`} className="text-accent hover:underline">View task</Link>}</div></div></li>;
        })}</ol> : <EmptyNotice title="No activity found" detail={q || filter !== "all" ? "Try another search or clear the category filter." : "New project and task changes will appear here."} icon={Filter} />}
      </Panel>
      <p className="text-xs text-ink-3">The Express activity endpoint returns up to 100 recent visible events. This is not a full historical export.</p>
    </QueryState>
  </div>;
}
