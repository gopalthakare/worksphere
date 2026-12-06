"use client";

import { useState } from "react";
import { Building2, Check, ChevronsUpDown, Globe2, Users, Workflow } from "lucide-react";
import { useQuery } from "@tanstack/react-query";
import { useToast } from "@/components/feedback/toast";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/misc";
import { orgService } from "@/services/workspace.service";
import { useSession } from "@/store/session";
import { ModuleIntro, Panel, QueryState, EmptyNotice, ContextNotice } from "@/features/extended/shared";

export function OrganizationsView() {
  const { actor, orgId, switchOrg } = useSession();
  const toast = useToast();
  const [switching, setSwitching] = useState<string | null>(null);
  const query = useQuery({ queryKey: ["organizations", actor?.id], queryFn: () => orgService.list(actor!.id), enabled: !!actor });
  const current = query.data?.find((org) => org.id === orgId);

  async function changeWorkspace(id: string) {
    setSwitching(id);
    try { await switchOrg(id); toast.push({ tone: "success", title: "Workspace switched", description: "Your workspace context has been updated." }); }
    catch (error) { toast.push({ tone: "error", title: "Could not switch workspace", description: error instanceof Error ? error.message : "Please try again." }); }
    finally { setSwitching(null); }
  }

  return <div className="space-y-5 pop-in">
    <ModuleIntro title="Organizations" description="Manage the workspaces available to your account and switch between tenant contexts." />
    <QueryState isLoading={query.isLoading} error={query.error} retry={() => void query.refetch()}>
      <div className="grid gap-4 lg:grid-cols-[minmax(0,1.5fr)_minmax(260px,0.7fr)]">
        <div className="space-y-3">
          {(query.data ?? []).length ? (query.data ?? []).map((org, index) => <Card key={org.id} className={`pop-in p-4 transition-all duration-200 hover:border-accent/40 ${org.id === orgId ? "border-accent/50 bg-accent-soft/20" : ""}`} style={{ animationDelay: `${index * 35}ms` } as React.CSSProperties}>
            <div className="flex flex-wrap items-start gap-3"><span className="grid size-11 shrink-0 place-items-center rounded-lg bg-accent-soft text-accent"><Building2 className="size-5" /></span><div className="min-w-0 flex-1"><div className="flex flex-wrap items-center gap-2"><h2 className="font-semibold">{org.name}</h2>{org.id === orgId && <Badge tone="ok"><Check className="size-3" />Current workspace</Badge>}</div><p className="mt-0.5 text-xs text-ink-3">{org.slug} · Created {new Date(org.createdAt).toLocaleDateString()}</p></div><Badge>{org.plan}</Badge></div>
            <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-line pt-3"><div className="flex items-center gap-4 text-xs text-ink-2"><span className="flex items-center gap-1.5"><Users className="size-3.5 text-ink-3" />{org.memberIds.length} members</span><span className="flex items-center gap-1.5"><Globe2 className="size-3.5 text-ink-3" />Isolated workspace</span></div><Button size="sm" variant={org.id === orgId ? "secondary" : "primary"} disabled={org.id === orgId || switching !== null} loading={switching === org.id} onClick={() => void changeWorkspace(org.id)}>{org.id === orgId ? "Active" : <><ChevronsUpDown className="size-3.5" />Switch workspace</>}</Button></div>
          </Card>) : <EmptyNotice title="No workspaces found" detail="This account is not currently a member of an active workspace." icon={Building2} />}
        </div>
        <div className="space-y-4">
          <Panel title="Current workspace" description="Your active organization context">
            {current ? <><div className="flex items-center gap-3"><span className="grid size-10 place-items-center rounded-lg bg-accent-soft text-accent"><Building2 className="size-5" /></span><div><p className="font-semibold">{current.name}</p><p className="text-xs text-ink-3">{current.slug}</p></div></div><div className="mt-4 grid grid-cols-2 gap-2"><div className="rounded-md bg-surface-2 p-3"><p className="text-xs text-ink-3">Members</p><p className="mt-1 text-xl font-semibold">{current.memberIds.length}</p></div><div className="rounded-md bg-surface-2 p-3"><p className="text-xs text-ink-3">Plan</p><p className="mt-1 text-xl font-semibold">{current.plan}</p></div></div></> : <p className="text-sm text-ink-3">Workspace information is unavailable.</p>}
          </Panel>
          <Panel title="Workspace governance" description="What this screen currently supports"><div className="space-y-3 text-sm"><div className="flex items-start gap-2"><Check className="mt-0.5 size-4 text-ok" /><span>Tenant-aware workspace listing</span></div><div className="flex items-start gap-2"><Check className="mt-0.5 size-4 text-ok" /><span>Server-backed workspace switching</span></div><div className="flex items-start gap-2"><Check className="mt-0.5 size-4 text-ok" /><span>Current membership count</span></div><div className="flex items-start gap-2 text-ink-3"><Workflow className="mt-0.5 size-4" /><span>Workspace creation and profile editing are not exposed by the current Express API.</span></div></div></Panel>
          <ContextNotice>Workspace membership and tenant access remain enforced by the Express API. This page does not create or edit organizations because those endpoints are not present in the current backend.</ContextNotice>
        </div>
      </div>
    </QueryState>
  </div>;
}
