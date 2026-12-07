"use client";

import { useMemo, useState } from "react";
import { Search, ShieldAlert, ShieldCheck, UserRound, AlertTriangle } from "lucide-react";
import { useActivity } from "@/features/activity/hooks";
import { useMemberMap } from "@/features/team/hooks";
import { Badge } from "@/components/ui/badge";
import { Input, Select } from "@/components/ui/form";
import { relativeTime } from "@/lib/utils";
import { ContextNotice, EmptyNotice, Metric, ModuleIntro, Panel, QueryState } from "@/features/extended/shared";

const EMPTY_AUDIT_EVENTS: NonNullable<ReturnType<typeof useActivity>["data"]> = [];


export function AuditLogsView() {
  const [q, setQ] = useState("");
  const [kind, setKind] = useState("all");
  const query = useActivity({ limit: 100, securityOnly: true });
  const { map } = useMemberMap();
  const events = query.data ?? EMPTY_AUDIT_EVENTS;
  const filtered = useMemo(() => events.filter((event) => {
    const actor = map.get(event.actorId)?.name ?? "";
    const textMatches = `${actor} ${event.message} ${event.type}`.toLowerCase().includes(q.toLowerCase());
    return textMatches && (kind === "all" || (kind === "sign-in" ? event.type.startsWith("auth.") : event.type.startsWith("member.")));
  }), [events, map, q, kind]);
  const failed = events.filter((e) => e.type === "auth.failed").length;
  const signins = events.filter((e) => e.type === "auth.login").length;

  return <div className="space-y-5 pop-in">
    <ModuleIntro title="Audit logs" description="Review security-related and membership events visible to your current role." />
    <ContextNotice tone="warning"><strong>Audit API limitation.</strong> The current Express backend exposes filtered security activity events, but it does not yet expose the full immutable `audit_logs` table or detailed before/after state. This screen is therefore a security activity view, not a complete compliance audit export.</ContextNotice>
    <QueryState isLoading={query.isLoading} error={query.error} retry={() => void query.refetch()}>
      <div className="grid gap-3 sm:grid-cols-3"><Metric label="Security events" value={events.length} icon={ShieldCheck} /><Metric label="Successful sign-ins" value={signins} icon={UserRound} tone="good" /><Metric label="Failed sign-ins" value={failed} icon={AlertTriangle} tone={failed ? "danger" : "default"} /></div>
      <Panel title="Security event history" description="Latest sign-in and membership events from the Express activity stream">
        <div className="mb-4 flex flex-wrap gap-2"><div className="relative min-w-[220px] flex-1"><Search className="pointer-events-none absolute left-3 top-1/2 size-3.5 -translate-y-1/2 text-ink-3" /><Input aria-label="Search audit activity" className="pl-9" placeholder="Search actors or events" value={q} onChange={(e) => setQ(e.target.value)} /></div><Select aria-label="Filter security event" value={kind} onChange={(e) => setKind(e.target.value)} className="w-44"><option value="all">All security events</option><option value="sign-in">Sign-ins</option><option value="membership">Membership</option></Select></div>
        {filtered.length ? <div className="overflow-x-auto"><table className="w-full min-w-[38rem] text-left text-[13px]"><thead className="text-xs text-ink-3"><tr><th className="pb-2 font-medium">Event</th><th className="pb-2 font-medium">Actor</th><th className="pb-2 font-medium">Result</th><th className="pb-2 font-medium">When</th></tr></thead><tbody className="divide-y divide-line">{filtered.map((event) => <tr key={event.id}><td className="py-3"><div className="flex items-center gap-2"><span className="grid size-7 place-items-center rounded bg-surface-2 text-ink-2">{event.type === "auth.failed" ? <ShieldAlert className="size-3.5" /> : <ShieldCheck className="size-3.5" />}</span><div><p className="font-medium">{event.message}</p><p className="text-[11px] text-ink-3">{event.type}</p></div></div></td><td>{map.get(event.actorId)?.name ?? "Workspace member"}</td><td><Badge tone={event.type === "auth.failed" ? "danger" : "ok"}>{event.type === "auth.failed" ? "Failed" : "Recorded"}</Badge></td><td className="text-ink-3">{relativeTime(event.createdAt)}</td></tr>)}</tbody></table></div> : <EmptyNotice title="No matching security events" detail="Try a different filter. New sign-in and membership events will appear here." icon={ShieldCheck} />}
      </Panel>
    </QueryState>
  </div>;
}
