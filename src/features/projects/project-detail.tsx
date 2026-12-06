"use client";

import { Archive, ArrowLeft, Pencil, Trash2 } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Suspense, useState } from "react";
import { useToast } from "@/components/feedback/toast";
import { ErrorState } from "@/components/feedback/states";
import { PageHeader } from "@/components/layout/page-header";
import { Avatar } from "@/components/ui/avatar";
import { PriorityBadge, ProjectStatusBadge } from "@/components/ui/badge";
import { Button, buttonClass } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/dialog";
import { Card, Progress, Skeleton, Tabs } from "@/components/ui/misc";
import { useActivity } from "@/features/activity/hooks";
import { useMemberMap } from "@/features/team/hooks";
import { TasksWorkspace } from "@/features/tasks/tasks-workspace";
import { can } from "@/lib/permissions";
import { formatDate, relativeTime } from "@/lib/utils";
import { useCtx } from "@/store/session";
import { useProject, useProjectMutations } from "./hooks";
import { ProjectFormDialog } from "./project-form";

type Tab = "overview" | "tasks" | "team" | "activity";
const TABS: { value: Tab; label: string }[] = [{ value: "overview", label: "Overview" }, { value: "tasks", label: "Tasks" }, { value: "team", label: "Team" }, { value: "activity", label: "Activity" }];

const Stat = ({ label, value, tone }: { label: string; value: string | number; tone?: string }) => (
  <Card className="p-4"><p className="text-[13px] text-ink-2">{label}</p><p className={`mt-1 text-2xl font-semibold tracking-tight ${tone ?? ""}`}>{value}</p></Card>
);

export function ProjectDetail({ id }: { id: string }) {
  const { role } = useCtx();
  const router = useRouter();
  const toast = useToast();
  const { data: p, isLoading, isError, error, refetch } = useProject(id);
  const { map } = useMemberMap();
  const { data: activity = [] } = useActivity({ projectId: id, limit: 25 });
  const { archive, remove } = useProjectMutations();
  const [tab, setTab] = useState<Tab>("overview");
  const [editing, setEditing] = useState(false);
  const [deleting, setDeleting] = useState(false);

  if (isLoading) return <div className="space-y-4" aria-busy="true"><Skeleton className="h-8 w-64" /><div className="grid gap-4 sm:grid-cols-4">{[0, 1, 2, 3].map((i) => <Skeleton key={i} className="h-20" />)}</div></div>;
  if (isError || !p) return (
    <div className="space-y-4">
      <Link href="/projects" className={buttonClass({ variant: "ghost", size: "sm" })}><ArrowLeft className="size-4" />All projects</Link>
      <ErrorState error={error ?? new Error("Project not found")} onRetry={() => refetch()} />
    </div>
  );
  const owner = map.get(p.ownerId);

  return (
    <div>
      <PageHeader title={p.name} description={p.description}
        actions={<>
          <ProjectStatusBadge status={p.status} /><PriorityBadge priority={p.priority} />
          {can(role, "project.edit") && <Button variant="secondary" onClick={() => setEditing(true)}><Pencil className="size-4" />Edit</Button>}
          {can(role, "project.archive") && <Button variant="secondary" loading={archive.isPending} onClick={() => archive.mutate(p.id, { onSuccess: (r) => toast.push({ tone: "success", title: r.status === "archived" ? "Project archived" : "Project restored" }) })}><Archive className="size-4" />{p.status === "archived" ? "Restore" : "Archive"}</Button>}
          {can(role, "project.delete") && <Button variant="ghost" size="icon" aria-label="Delete project" onClick={() => setDeleting(true)}><Trash2 className="size-4" /></Button>}
        </>} />
      <Tabs label="Project sections" tabs={TABS} value={tab} onChange={setTab} />
      <div role="tabpanel" id={`panel-${tab}`} aria-labelledby={`tab-${tab}`} className="pt-5">
        {tab === "overview" && (
          <div className="space-y-5">
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <Stat label="Total tasks" value={p.stats.total} /><Stat label="Completed" value={p.stats.done} tone="text-ok" />
              <Stat label="Overdue" value={p.stats.overdue} tone={p.stats.overdue ? "text-danger" : ""} /><Stat label="Progress" value={`${p.stats.progress}%`} />
            </div>
            <Card className="p-4">
              <div className="mb-2 flex justify-between text-[13px] text-ink-2"><span>Delivery progress</span><span>{p.stats.done} of {p.stats.total} tasks done</span></div>
              <Progress value={p.stats.progress} label="Project progress" className="h-2.5" />
              <dl className="mt-4 grid gap-3 text-sm sm:grid-cols-3">
                <div><dt className="text-ink-3">Owner</dt><dd className="mt-0.5 flex items-center gap-2 font-medium">{owner && <Avatar name={owner.name} hue={owner.hue} size={20} />}{owner?.name ?? "—"}</dd></div>
                <div><dt className="text-ink-3">Start</dt><dd className="mt-0.5 font-medium">{formatDate(p.startDate, true)}</dd></div>
                <div><dt className="text-ink-3">Due</dt><dd className="mt-0.5 font-medium">{formatDate(p.dueDate, true)}</dd></div>
              </dl>
            </Card>
            <p className="text-[13px] text-ink-3">Milestones and file attachments for this project arrive in the second delivery pass.</p>
          </div>
        )}
        {tab === "tasks" && <Suspense fallback={null}><TasksWorkspace projectId={p.id} /></Suspense>}
        {tab === "team" && (
          <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {p.memberIds.map((m) => map.get(m)).filter(Boolean).map((m) => (
              <Card key={m!.id} className="flex items-center gap-3 p-3"><Avatar name={m!.name} hue={m!.hue} size={36} /><div className="min-w-0"><p className="truncate font-medium">{m!.name}{m!.id === p.ownerId && <span className="ml-1.5 text-xs font-normal text-accent">Owner</span>}</p><p className="truncate text-[13px] text-ink-3">{m!.title}</p></div></Card>
            ))}
          </ul>
        )}
        {tab === "activity" && (
          activity.length === 0 ? <p className="text-sm text-ink-3">No activity yet.</p> : (
            <ol className="space-y-3 border-l border-line pl-5">
              {activity.map((a) => (
                <li key={a.id} className="relative text-sm"><span className="absolute -left-[1.6875rem] top-1.5 size-2 rounded-full bg-ink-3/50" aria-hidden /><span className="font-medium">{map.get(a.actorId)?.name ?? "Someone"}</span> {a.message} <span className="text-ink-3">· {relativeTime(a.createdAt)}</span></li>
              ))}
            </ol>
          )
        )}
      </div>
      <ProjectFormDialog open={editing} onClose={() => setEditing(false)} project={p} />
      <ConfirmDialog open={deleting} onClose={() => setDeleting(false)} loading={remove.isPending} title={`Delete “${p.name}”?`} description="This permanently removes the project, its tasks and its activity. This can’t be undone." confirmLabel="Delete project"
        onConfirm={() => remove.mutate(p.id, { onSuccess: () => { toast.push({ tone: "success", title: "Project deleted" }); router.replace("/projects"); } })} />
    </div>
  );
}
