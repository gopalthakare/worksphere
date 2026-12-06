"use client";

import Link from "next/link";
import { Bar, BarChart, CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { Badge } from "@/components/ui/badge";
import { Card, Progress } from "@/components/ui/misc";
import { useMemberMap } from "@/features/team/hooks";
import { cn, relativeTime } from "@/lib/utils";
import type { ActivityEvent, ProjectWithStats } from "@/types";
import type { Health } from "./selectors";

export const Stat = ({ label, value, hint, tone }: { label: string; value: string | number; hint?: string; tone?: "danger" | "ok" }) => (
  <Card className="p-4">
    <p className="text-[13px] text-ink-2">{label}</p>
    <p className={cn("mt-1 text-2xl font-semibold tracking-tight", tone === "danger" && "text-danger", tone === "ok" && "text-ok")}>{value}</p>
    {hint && <p className="mt-0.5 text-xs text-ink-3">{hint}</p>}
  </Card>
);

export const StatGrid = ({ children }: { children: React.ReactNode }) => <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">{children}</div>;

export function Section({ title, note, children, className, action }: { title: string; note?: string; children: React.ReactNode; className?: string; action?: React.ReactNode }) {
  return (
    <Card className={cn("p-4", className)}>
      <div className="mb-3 flex items-start justify-between gap-2"><div><h2 className="text-sm font-semibold">{title}</h2>{note && <p className="text-xs text-ink-3">{note}</p>}</div>{action}</div>
      {children}
    </Card>
  );
}

const axis = { fontSize: 12, fill: "var(--ink-3)" };
const tip = { contentStyle: { background: "var(--surface)", border: "1px solid var(--line)", borderRadius: 8, fontSize: 12 }, cursor: { fill: "var(--surface-2)" } };

export function BarSeries({ data, x, y, label }: { data: Record<string, string | number>[]; x: string; y: string; label: string }) {
  return (
    <div role="img" aria-label={label} className="h-56">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data} margin={{ left: -20, right: 4, top: 4 }}>
          <CartesianGrid vertical={false} stroke="var(--line)" /><XAxis dataKey={x} tick={axis} tickLine={false} axisLine={false} /><YAxis allowDecimals={false} tick={axis} tickLine={false} axisLine={false} />
          <Tooltip {...tip} /><Bar dataKey={y} fill="var(--accent)" radius={[3, 3, 0, 0]} maxBarSize={36} />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}

export function LineSeries({ data, x, y, label }: { data: Record<string, string | number>[]; x: string; y: string; label: string }) {
  return (
    <div role="img" aria-label={label} className="h-56">
      <ResponsiveContainer width="100%" height="100%">
        <LineChart data={data} margin={{ left: -20, right: 8, top: 4 }}>
          <CartesianGrid vertical={false} stroke="var(--line)" /><XAxis dataKey={x} tick={axis} tickLine={false} axisLine={false} /><YAxis allowDecimals={false} tick={axis} tickLine={false} axisLine={false} />
          <Tooltip {...tip} /><Line dataKey={y} stroke="var(--accent)" strokeWidth={2} dot={{ r: 3 }} />
        </LineChart>
      </ResponsiveContainer>
    </div>
  );
}

export const Synthetic = () => <Badge tone="warn">Synthetic demo data</Badge>;

export function ActivityList({ events, empty = "No recent activity." }: { events: ActivityEvent[]; empty?: string }) {
  const { map } = useMemberMap();
  if (!events.length) return <p className="text-sm text-ink-3">{empty}</p>;
  return (
    <ul className="divide-y divide-line">
      {events.map((a) => (
        <li key={a.id} className="py-2 text-[13px]"><span className="font-medium">{map.get(a.actorId)?.name ?? "Someone"}</span> {a.message} <span className="text-ink-3">· {relativeTime(a.createdAt)}</span></li>
      ))}
    </ul>
  );
}

const HEALTH: Record<Health, { label: string; tone: "ok" | "warn" | "danger" }> = { on_track: { label: "On track", tone: "ok" }, at_risk: { label: "At risk", tone: "warn" }, off_track: { label: "Off track", tone: "danger" } };
export const HealthBadge = ({ health }: { health: Health }) => <Badge tone={HEALTH[health].tone}>{HEALTH[health].label}</Badge>;

export function ProjectProgressList({ projects, health }: { projects: ProjectWithStats[]; health?: (p: ProjectWithStats) => Health }) {
  if (!projects.length) return <p className="text-sm text-ink-3">No projects yet.</p>;
  return (
    <ul className="space-y-3">
      {projects.map((p) => (
        <li key={p.id}>
          <div className="mb-1 flex items-center justify-between gap-2 text-[13px]">
            <Link href={`/projects/${p.id}`} className="min-w-0 truncate font-medium hover:underline">{p.name}</Link>
            <span className="flex items-center gap-2 text-ink-3">{health && <HealthBadge health={health(p)} />}{p.stats.progress}%</span>
          </div>
          <Progress value={p.stats.progress} label={`${p.name} progress`} />
        </li>
      ))}
    </ul>
  );
}
