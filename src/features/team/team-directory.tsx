"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Copy, MailPlus, ShieldCheck, Trash2, Users, X } from "lucide-react";
import { useMemo, useState } from "react";
import { EmptyState, ErrorState } from "@/components/feedback/states";
import { Avatar } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input, Select } from "@/components/ui/form";
import { Card, Skeleton } from "@/components/ui/misc";
import { ROLE_LABELS } from "@/lib/constants";
import { apiConfig } from "@/services/api/config";
import { teamService, type CreatedInvitation } from "@/services/workspace.service";
import { useSession, useCtx } from "@/store/session";
import { useTeam } from "./hooks";

const assignableRoles = ["project_manager", "team_member", "auditor"] as const;
type AssignableRole = typeof assignableRoles[number];

export function TeamDirectory() {
  const queryClient = useQueryClient();
  const ctx = useCtx();
  const { role: actorRole } = useSession();
  const { data = [], isLoading, isError, error, refetch } = useTeam();
  const [q, setQ] = useState("");
  const [inviteOpen, setInviteOpen] = useState(false);
  const [inviteEmail, setInviteEmail] = useState("");
  const [inviteRole, setInviteRole] = useState<AssignableRole>("team_member");
  const [createdInvitation, setCreatedInvitation] = useState<CreatedInvitation | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  const canManage = actorRole === "org_owner" || actorRole === "project_manager";
  const canManageRoles = actorRole === "org_owner";
  const connected = !apiConfig.useMock;
  const rows = useMemo(() => data.filter((m) => `${m.name} ${m.title} ${ROLE_LABELS[m.role]}`.toLowerCase().includes(q.toLowerCase())), [data, q]);

  const invitationQuery = useQuery({
    queryKey: ["invitations", ctx.orgId],
    queryFn: () => teamService.invitations(ctx),
    enabled: connected && canManage,
  });

  const refreshTeam = async () => {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: ["team", ctx.orgId] }),
      queryClient.invalidateQueries({ queryKey: ["invitations", ctx.orgId] }),
      queryClient.invalidateQueries({ queryKey: ["activity", ctx.orgId] }),
    ]);
  };

  const invite = useMutation({
    mutationFn: () => teamService.invite(ctx, { email: inviteEmail.trim(), role: inviteRole }),
    onSuccess: async (result) => {
      setCreatedInvitation(result);
      setInviteEmail("");
      setFeedback(result.delivery === "sent" ? `Invitation email sent to ${result.invitation.email}.` : `Invitation created for ${result.invitation.email}, but email delivery ${result.delivery === "failed" ? "failed" : "is not configured"}. Share the fallback link below.`);
      setActionError(null);
      await refreshTeam();
    },
    onError: (err) => setActionError(err instanceof Error ? err.message : "Could not create the invitation."),
  });

  const updateRole = useMutation({
    mutationFn: ({ userId, role }: { userId: string; role: AssignableRole }) => teamService.updateRole(ctx, userId, role),
    onSuccess: async () => { setFeedback("Member role updated."); setActionError(null); await refreshTeam(); },
    onError: (err) => setActionError(err instanceof Error ? err.message : "Could not update the member role."),
  });

  const removeMember = useMutation({
    mutationFn: (userId: string) => teamService.removeMember(ctx, userId),
    onSuccess: async () => { setFeedback("Member removed from this workspace."); setActionError(null); await refreshTeam(); },
    onError: (err) => setActionError(err instanceof Error ? err.message : "Could not remove the member."),
  });

  const revokeInvitation = useMutation({
    mutationFn: (id: string) => teamService.revokeInvitation(ctx, id),
    onSuccess: async () => { setFeedback("Invitation revoked."); setActionError(null); await refreshTeam(); },
    onError: (err) => setActionError(err instanceof Error ? err.message : "Could not revoke the invitation."),
  });

  async function copyInvitation(url: string) {
    try {
      await navigator.clipboard.writeText(url);
      setFeedback("Invitation link copied to clipboard.");
    } catch {
      setActionError("Clipboard access was blocked. Select and copy the invitation link manually.");
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Input type="search" aria-label="Search team" placeholder="Search by name, title or role" value={q} onChange={(e) => setQ(e.target.value)} className="w-full sm:w-72" />
        {connected && canManage && <Button onClick={() => { setInviteOpen((open) => !open); setActionError(null); }}><MailPlus className="size-4" aria-hidden /> Invite member</Button>}
      </div>

      {feedback && <div role="status" className="flex items-start justify-between gap-3 rounded-md border border-ok/30 bg-ok/5 px-3 py-2 text-sm text-ink-2"><span>{feedback}</span><button type="button" aria-label="Dismiss message" onClick={() => setFeedback(null)}><X className="size-4" /></button></div>}
      {actionError && <div role="alert" className="flex items-start justify-between gap-3 rounded-md border border-danger/30 bg-danger-soft px-3 py-2 text-sm text-danger"><span>{actionError}</span><button type="button" aria-label="Dismiss error" onClick={() => setActionError(null)}><X className="size-4" /></button></div>}

      {inviteOpen && connected && canManage && (
        <Card className="p-4">
          <div className="mb-3 flex items-center justify-between"><div><h2 className="font-semibold">Invite to this workspace</h2><p className="text-xs text-ink-3">Send a secure, single-use invitation email. If email delivery is unavailable, a fallback link is provided.</p></div><button type="button" aria-label="Close invitation form" onClick={() => setInviteOpen(false)} className="rounded p-1 text-ink-3 hover:bg-surface-2"><X className="size-4" /></button></div>
          <form className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_190px_auto]" onSubmit={(event) => { event.preventDefault(); setCreatedInvitation(null); invite.mutate(); }}>
            <label className="space-y-1 text-xs font-medium text-ink-2">Email address<Input type="email" required maxLength={320} placeholder="colleague@company.com" value={inviteEmail} onChange={(event) => setInviteEmail(event.target.value)} /></label>
            <label className="space-y-1 text-xs font-medium text-ink-2">Workspace role<Select value={inviteRole} onChange={(event) => setInviteRole(event.target.value as AssignableRole)}>{(actorRole === "org_owner" ? assignableRoles : ["team_member"] as const).map((value) => <option key={value} value={value}>{value.replace("_", " ").replace(/^\w/, (letter) => letter.toUpperCase())}</option>)}</Select></label>
            <div className="flex items-end"><Button type="submit" loading={invite.isPending} disabled={!inviteEmail.trim()}>Create invitation</Button></div>
          </form>
          {createdInvitation?.acceptUrl && <div className="mt-4 rounded-md border border-line bg-surface-2 p-3"><p className="mb-2 text-sm font-medium">Fallback invitation link</p><div className="flex flex-col gap-2 sm:flex-row"><Input readOnly value={createdInvitation.acceptUrl} aria-label="Invitation link" className="min-w-0 flex-1"/><Button variant="secondary" onClick={() => void copyInvitation(createdInvitation.acceptUrl!)}><Copy className="size-4" aria-hidden/> Copy link</Button></div><p className="mt-2 text-xs text-ink-3">Share this link only with {createdInvitation.invitation.email}. It expires in seven days and can be accepted once.</p></div>}
        </Card>
      )}

      {isLoading ? <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3" aria-busy="true">{[0, 1, 2].map((i) => <Skeleton key={i} className="h-24" />)}</div>
        : isError ? <ErrorState error={error} onRetry={() => refetch()} />
        : rows.length === 0 ? <EmptyState icon={Users} title="No members found" description="Try a different search." />
        : (
          <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {rows.map((m) => {
              const memberRole = m.role === "org_owner" ? "owner" : m.role;
              const canRemoveThisMember = connected && canManage && m.role !== "org_owner" && (actorRole === "org_owner" || m.role === "team_member");
              return (
                <Card key={m.id} className="list-none p-4">
                  <div className="flex items-center gap-3"><Avatar name={m.name} hue={m.hue} size={40} /><div className="min-w-0 flex-1"><p className="truncate font-medium">{m.name}</p><p className="truncate text-[13px] text-ink-3">{m.email}</p></div></div>
                  <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-[13px] text-ink-2"><Badge tone="accent">{ROLE_LABELS[m.role]}</Badge><span>{m.openTasks} open · {m.projects} projects</span></div>
                  {connected && canManageRoles && memberRole !== "owner" && <label className="mt-3 block space-y-1 text-xs text-ink-3">Change role<Select aria-label={`Change role for ${m.name}`} value={memberRole} disabled={updateRole.isPending} onChange={(event) => updateRole.mutate({ userId: m.id, role: event.target.value as AssignableRole })}>{assignableRoles.map((value) => <option key={value} value={value}>{value.replace("_", " ").replace(/^\w/, (letter) => letter.toUpperCase())}</option>)}</Select></label>}
                  {canRemoveThisMember && <Button variant="ghost" size="sm" className="mt-2 text-danger" disabled={removeMember.isPending} onClick={() => { if (window.confirm(`Remove ${m.name} from this workspace? Their project memberships will also be removed.`)) removeMember.mutate(m.id); }}><Trash2 className="size-3.5" aria-hidden /> Remove member</Button>}
                  {m.role === "org_owner" && <p className="mt-3 flex items-center gap-1 text-xs text-ink-3"><ShieldCheck className="size-3.5"/> Workspace owner</p>}
                </Card>
              );
            })}
          </ul>
        )}

      {connected && canManage && (
        <section className="space-y-3">
          <div className="flex items-center justify-between"><div><h2 className="font-semibold">Invitations</h2><p className="text-xs text-ink-3">Review pending, accepted, expired and revoked invitations.</p></div><Badge tone="neutral">{invitationQuery.data?.filter((item) => item.status === "pending").length ?? 0} pending</Badge></div>
          {invitationQuery.isLoading ? <Skeleton className="h-20" /> : invitationQuery.isError ? <ErrorState error={invitationQuery.error} onRetry={() => void invitationQuery.refetch()} /> : (invitationQuery.data?.length ?? 0) === 0 ? <EmptyState icon={MailPlus} title="No invitations yet" description="Invitations you create will appear here." /> : (
            <Card className="divide-y divide-line">
              {invitationQuery.data!.map((item) => <div key={item.id} className="flex flex-wrap items-center justify-between gap-3 p-3"><div className="min-w-0"><p className="truncate text-sm font-medium">{item.email}</p><p className="text-xs capitalize text-ink-3">{item.role.replace("_", " ")} · expires {new Date(item.expiresAt).toLocaleDateString()}</p></div><div className="flex items-center gap-2"><Badge tone={item.status === "pending" ? "warn" : item.status === "accepted" ? "ok" : "neutral"}>{item.status}</Badge>{item.status === "pending" && (actorRole === "org_owner" || (actorRole === "project_manager" && item.role === "team_member")) && <Button size="sm" variant="ghost" className="text-danger" disabled={revokeInvitation.isPending} onClick={() => revokeInvitation.mutate(item.id)}>Revoke</Button>}</div></div>)}
            </Card>
          )}
        </section>
      )}

      {apiConfig.useMock && <p className="text-xs text-ink-3">Member invitations and role management are available when the connected Express API is enabled.</p>}
    </div>
  );
}
