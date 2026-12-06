"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { ChevronLeft, ChevronRight, CircleDot, Clock3, FolderKanban, ListTodo } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { formatDate } from "@/lib/utils";
import { useWorkspaceSnapshot, ModuleIntro, Panel, QueryState, EmptyNotice } from "@/features/extended/shared";
import type { ProjectWithStats, Task } from "@/types";

const dayKey = (date: Date) => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;

type Entry = { id: string; title: string; date: string; kind: "task" | "project"; status: string; href: string };

export function CalendarView() {
  const snapshot = useWorkspaceSnapshot();
  const [month, setMonth] = useState(() => new Date());
  const [selected, setSelected] = useState(() => dayKey(new Date()));
  const [showProjects, setShowProjects] = useState(true);
  const entries = useMemo<Entry[]>(() => {
    const tasks: Entry[] = (snapshot.data?.tasks ?? []).filter((t) => t.dueDate).map((t: Task) => ({ id: t.id, title: t.title, date: t.dueDate!.slice(0, 10), kind: "task", status: t.status, href: `/tasks?task=${t.id}` }));
    const projects: Entry[] = showProjects ? (snapshot.data?.projects ?? []).flatMap((p: ProjectWithStats) => [
      ...(p.startDate ? [{ id: `${p.id}-start`, title: `${p.name} starts`, date: p.startDate.slice(0, 10), kind: "project" as const, status: "start", href: `/projects/${p.id}` }] : []),
      ...(p.dueDate ? [{ id: `${p.id}-due`, title: `${p.name} due`, date: p.dueDate.slice(0, 10), kind: "project" as const, status: p.status, href: `/projects/${p.id}` }] : []),
    ]) : [];
    return [...tasks, ...projects].sort((a, b) => a.date.localeCompare(b.date) || a.title.localeCompare(b.title));
  }, [snapshot.data, showProjects]);

  const firstDay = new Date(month.getFullYear(), month.getMonth(), 1);
  const daysInMonth = new Date(month.getFullYear(), month.getMonth() + 1, 0).getDate();
  const cells = Array.from({ length: Math.ceil((firstDay.getDay() + daysInMonth) / 7) * 7 }, (_, i) => {
    const day = i - firstDay.getDay() + 1;
    return day < 1 || day > daysInMonth ? null : new Date(month.getFullYear(), month.getMonth(), day);
  });
  const dayEntries = entries.filter((e) => e.date === selected);
  const monthEntries = entries.filter((e) => e.date.startsWith(`${month.getFullYear()}-${String(month.getMonth() + 1).padStart(2, "0")}`));
  const today = dayKey(new Date());

  return (
    <div className="space-y-5 pop-in">
      <ModuleIntro title="Calendar" description="A workspace calendar built from project dates and task deadlines." actions={<Button variant="secondary" onClick={() => { setMonth(new Date()); setSelected(today); }}>Today</Button>} />
      <QueryState isLoading={snapshot.isLoading} error={snapshot.error} retry={() => void snapshot.refetch()}>
        <div className="grid gap-4 xl:grid-cols-[minmax(0,1.7fr)_minmax(300px,0.8fr)]">
          <Panel title={month.toLocaleDateString("en-US", { month: "long", year: "numeric" })} description={`${monthEntries.length} dated items this month`} action={<div className="flex items-center gap-1"><Button size="icon" variant="ghost" aria-label="Previous month" onClick={() => setMonth((d) => new Date(d.getFullYear(), d.getMonth() - 1, 1))}><ChevronLeft className="size-4" /></Button><Button size="icon" variant="ghost" aria-label="Next month" onClick={() => setMonth((d) => new Date(d.getFullYear(), d.getMonth() + 1, 1))}><ChevronRight className="size-4" /></Button></div>}>
            <div className="mb-2 grid grid-cols-7 gap-1 text-center text-[11px] font-medium uppercase tracking-wide text-ink-3">{["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].map((d) => <div key={d} className="py-2">{d}</div>)}</div>
            <div className="grid grid-cols-7 gap-1">
              {cells.map((day, i) => {
                if (!day) return <div key={`blank-${i}`} className="min-h-20 rounded-md bg-surface-2/40 sm:min-h-24" />;
                const key = dayKey(day);
                const dayItems = entries.filter((e) => e.date === key);
                const active = selected === key;
                return <button key={key} onClick={() => setSelected(key)} aria-pressed={active} className={`min-h-20 rounded-md border p-1.5 text-left transition-all duration-150 sm:min-h-24 ${active ? "border-accent bg-accent-soft/60" : "border-line bg-surface hover:border-accent/50 hover:bg-surface-2"}`}>
                  <span className={`grid size-6 place-items-center rounded-full text-xs ${key === today ? "bg-accent text-accent-ink" : active ? "font-semibold text-accent" : "text-ink-2"}`}>{day.getDate()}</span>
                  <div className="mt-1 space-y-1">
                    {dayItems.slice(0, 2).map((e) => <span key={e.id} className={`block truncate rounded px-1 py-0.5 text-[10px] ${e.kind === "task" ? "bg-accent-soft text-accent" : "bg-ok-soft text-ok"}`}>{e.title}</span>)}
                    {dayItems.length > 2 && <span className="block px-1 text-[10px] text-ink-3">+{dayItems.length - 2} more</span>}
                  </div>
                </button>;
              })}
            </div>
            <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-line pt-3">
              <div className="flex flex-wrap items-center gap-3 text-xs text-ink-3"><span className="flex items-center gap-1"><span className="size-2 rounded-full bg-accent" />Tasks</span><span className="flex items-center gap-1"><span className="size-2 rounded-full bg-ok" />Project dates</span></div>
              <label className="flex items-center gap-2 text-xs text-ink-2"><input type="checkbox" checked={showProjects} onChange={(e) => setShowProjects(e.target.checked)} className="accent-[var(--accent)]" />Show project dates</label>
            </div>
          </Panel>
          <Panel title={new Date(`${selected}T12:00:00`).toLocaleDateString("en-US", { weekday: "long", month: "long", day: "numeric" })} description={`${dayEntries.length} items scheduled`}>
            {dayEntries.length ? <div className="space-y-2">{dayEntries.map((entry) => <Link key={entry.id} href={entry.href} className="group flex items-start gap-3 rounded-md border border-line p-3 transition-colors hover:border-accent/40 hover:bg-surface-2"><span className={`mt-0.5 grid size-8 shrink-0 place-items-center rounded-md ${entry.kind === "task" ? "bg-accent-soft text-accent" : "bg-ok-soft text-ok"}`}>{entry.kind === "task" ? <ListTodo className="size-4" /> : <FolderKanban className="size-4" />}</span><span className="min-w-0 flex-1"><span className="block text-sm font-medium group-hover:text-accent">{entry.title}</span><span className="mt-0.5 block text-xs text-ink-3">{entry.kind === "task" ? `Task · ${entry.status.replaceAll("_", " ")}` : `Project · ${entry.status.replaceAll("_", " ")}`}</span></span><ArrowIcon /></Link>)}</div> : <EmptyNotice title="Nothing scheduled" detail="There are no task deadlines or project dates on this day." icon={CircleDot} />}
          </Panel>
        </div>
        <Panel title="Upcoming deadlines" description="Next dated tasks in the current workspace">
          {entries.filter((e) => e.kind === "task" && e.date >= today).slice(0, 6).length ? <div className="divide-y divide-line">{entries.filter((e) => e.kind === "task" && e.date >= today).slice(0, 6).map((e) => <Link key={e.id} href={e.href} className="flex items-center gap-3 py-2.5 text-sm hover:text-accent"><Clock3 className="size-4 shrink-0 text-ink-3" /><span className="min-w-0 flex-1 truncate">{e.title}</span><span className="text-xs text-ink-3">{formatDate(e.date, true)}</span><Badge tone="accent">Task</Badge></Link>)}</div> : <p className="text-sm text-ink-3">No upcoming task deadlines.</p>}
        </Panel>
      </QueryState>
    </div>
  );
}

function ArrowIcon() { return <span className="mt-1 text-ink-3"><ChevronRight className="size-4" /></span>; }
