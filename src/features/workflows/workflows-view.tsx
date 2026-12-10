"use client";

import { useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Activity, BellRing, Bolt, CheckCircle2, CirclePause, CirclePlay, Clock3, History, Plus, Trash2, Workflow, XCircle } from "lucide-react";
import { ErrorState } from "@/components/feedback/states";
import { useToast } from "@/components/feedback/toast";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { ConfirmDialog, Dialog } from "@/components/ui/dialog";
import { Field, Input, Select } from "@/components/ui/form";
import { Card, Skeleton } from "@/components/ui/misc";
import { ModuleIntro, Panel } from "@/features/extended/shared";
import { useCtx } from "@/store/session";
import { workflowService, type WorkflowAction, type WorkflowRule, type WorkflowTrigger } from "@/services/workflow.service";

const TRIGGERS: { value: WorkflowTrigger; label: string }[] = [
  { value: "task.created", label: "A task is created" },
  { value: "task.completed", label: "A task is completed" },
  { value: "task.overdue", label: "A task becomes overdue" },
  { value: "project.due_soon", label: "A project is due within 3 days" },
];
const ACTIONS: { value: WorkflowAction; label: string }[] = [
  { value: "notify_owner", label: "Notify project owner" },
  { value: "notify_assignee", label: "Notify task assignee" },
  { value: "flag_project", label: "Flag project for review" },
];
const triggerLabel = (value: WorkflowTrigger) => TRIGGERS.find((item) => item.value === value)?.label ?? value;
const actionLabel = (value: WorkflowAction) => ACTIONS.find((item) => item.value === value)?.label ?? value;
const dateLabel = (value: string) => new Intl.DateTimeFormat(undefined, { dateStyle: "medium", timeStyle: "short" }).format(new Date(value));

function RunStatus({ status }: { status: string }) {
  if (status === "succeeded") return <Badge tone="ok"><CheckCircle2 className="mr-1 size-3" />Completed</Badge>;
  if (status === "failed") return <Badge tone="danger"><XCircle className="mr-1 size-3" />Failed</Badge>;
  if (status === "running") return <Badge tone="accent"><Activity className="mr-1 size-3" />Running</Badge>;
  if (status === "retry") return <Badge tone="warn"><Clock3 className="mr-1 size-3" />Retry scheduled</Badge>;
  if (status === "cancelled") return <Badge tone="neutral">Cancelled</Badge>;
  return <Badge tone="neutral">Queued</Badge>;
}

export function WorkflowsView() {
  const ctx = useCtx();
  const toast = useToast();
  const queryClient = useQueryClient();
  const [open, setOpen] = useState(false);
  const [name, setName] = useState("");
  const [trigger, setTrigger] = useState<WorkflowTrigger>("task.created");
  const [action, setAction] = useState<WorkflowAction>("notify_owner");
  const [removeRule, setRemoveRule] = useState<WorkflowRule | null>(null);
  const [historyRule, setHistoryRule] = useState<WorkflowRule | null>(null);

  const rulesQuery = useQuery({ queryKey: ["workflow-rules", ctx.orgId], queryFn: () => workflowService.list(ctx.orgId) });
  const historyQuery = useQuery({ queryKey: ["workflow-runs", ctx.orgId, historyRule?.id], queryFn: () => workflowService.runs(ctx.orgId, historyRule!.id), enabled: !!historyRule });
  const rules = useMemo(() => rulesQuery.data ?? [], [rulesQuery.data]);
  const activeCount = rules.filter((rule) => rule.enabled).length;
  const pausedCount = rules.length - activeCount;
  const successfulRuns = useMemo(() => rules.filter((rule) => rule.latestRun?.status === "succeeded").length, [rules]);

  const refresh = () => queryClient.invalidateQueries({ queryKey: ["workflow-rules", ctx.orgId] });
  const create = useMutation({
    mutationFn: () => workflowService.create(ctx.orgId, { name: name.trim(), triggerEvent: trigger, action }),
    onSuccess: async () => { await refresh(); setName(""); setTrigger("task.created"); setAction("notify_owner"); setOpen(false); toast.push({ tone: "success", title: "Automation activated", description: "The rule is saved and ready to process matching events." }); },
    onError: (error: Error) => toast.push({ tone: "error", title: "Could not create automation", description: error.message }),
  });
  const update = useMutation({
    mutationFn: ({ id, enabled }: { id: string; enabled: boolean }) => workflowService.update(ctx.orgId, id, { enabled }),
    onSuccess: async (rule) => { await refresh(); toast.push({ tone: "success", title: rule.enabled ? "Automation activated" : "Automation paused" }); },
    onError: (error: Error) => toast.push({ tone: "error", title: "Could not update automation", description: error.message }),
  });
  const remove = useMutation({
    mutationFn: (id: string) => workflowService.remove(ctx.orgId, id),
    onSuccess: async () => { await refresh(); setRemoveRule(null); toast.push({ tone: "success", title: "Automation deleted" }); },
    onError: (error: Error) => toast.push({ tone: "error", title: "Could not delete automation", description: error.message }),
  });

  const actionOptions = trigger === "project.due_soon" ? ACTIONS.filter((item) => item.value !== "notify_assignee") : ACTIONS;
  const submit = () => {
    if (!name.trim()) { toast.push({ tone: "error", title: "Give this automation a name" }); return; }
    create.mutate();
  };

  if (rulesQuery.error) return <ErrorState error={rulesQuery.error} onRetry={() => void rulesQuery.refetch()} />;

  return <div className="space-y-6 pop-in">
    <ModuleIntro title="Workflow automation" description="Turn everyday project and task events into consistent actions." actions={<Button onClick={() => setOpen(true)}><Plus className="size-4" />Create automation</Button>} />

    <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
      <Card className="p-4"><div className="flex items-center justify-between"><p className="text-xs text-ink-3">Total rules</p><Workflow className="size-4 text-ink-3" /></div><p className="mt-2 text-2xl font-semibold">{rulesQuery.isLoading ? "—" : rules.length}</p></Card>
      <Card className="p-4"><div className="flex items-center justify-between"><p className="text-xs text-ink-3">Active</p><CirclePlay className="size-4 text-ok" /></div><p className="mt-2 text-2xl font-semibold text-ok">{rulesQuery.isLoading ? "—" : activeCount}</p></Card>
      <Card className="p-4"><div className="flex items-center justify-between"><p className="text-xs text-ink-3">Paused</p><CirclePause className="size-4 text-ink-3" /></div><p className="mt-2 text-2xl font-semibold">{rulesQuery.isLoading ? "—" : pausedCount}</p></Card>
      <Card className="p-4"><div className="flex items-center justify-between"><p className="text-xs text-ink-3">Rules with successful runs</p><CheckCircle2 className="size-4 text-ok" /></div><p className="mt-2 text-2xl font-semibold">{rulesQuery.isLoading ? "—" : successfulRuns}</p></Card>
    </div>

    <Panel title="Automation rules" description="Rules run when matching workspace events are recorded.">
      {rulesQuery.isLoading ? <div className="space-y-3"><Skeleton className="h-20" /><Skeleton className="h-20" /></div> : rules.length === 0 ? (
        <div className="flex flex-col items-center px-4 py-12 text-center">
          <span className="grid size-12 place-items-center rounded-2xl bg-accent-soft text-accent"><Workflow className="size-6" /></span>
          <h3 className="mt-4 text-sm font-semibold">No automations yet</h3>
          <p className="mt-1 max-w-sm text-sm text-ink-3">Create a rule to notify the right person when a task or project needs attention.</p>
          <Button size="sm" className="mt-4" onClick={() => setOpen(true)}><Plus className="size-3.5" />Create your first automation</Button>
        </div>
      ) : (
        <div className="divide-y divide-line">
          {rules.map((rule) => (
            <div key={rule.id} className="flex flex-col gap-3 py-4 sm:flex-row sm:items-center">
              <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-accent-soft text-accent"><Bolt className="size-4" /></span>
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2"><p className="text-sm font-semibold">{rule.name}</p><Badge tone={rule.enabled ? "ok" : "neutral"}>{rule.enabled ? "Live" : "Paused"}</Badge></div>
                <p className="mt-1 text-xs text-ink-3">When {triggerLabel(rule.triggerEvent).toLowerCase()} <span className="px-1 text-ink-3">→</span> {actionLabel(rule.action).toLowerCase()}</p>
                <p className="mt-1 text-xs text-ink-3">{rule.latestRun ? <>Last run: {dateLabel(rule.latestRun.createdAt)} · <RunStatus status={rule.latestRun.status} /></> : "Waiting for the first matching event"}</p>
              </div>
              <div className="flex flex-wrap items-center gap-1.5 sm:justify-end">
                <Button size="sm" variant="secondary" onClick={() => setHistoryRule(rule)}><History className="size-3.5" />History</Button>
                <Button size="sm" variant="secondary" loading={update.isPending && update.variables?.id === rule.id} onClick={() => update.mutate({ id: rule.id, enabled: !rule.enabled })}>{rule.enabled ? <><CirclePause className="size-3.5" />Pause</> : <><CirclePlay className="size-3.5" />Activate</>}</Button>
                <Button size="icon" variant="ghost" aria-label={`Delete ${rule.name}`} onClick={() => setRemoveRule(rule)}><Trash2 className="size-3.5" /></Button>
              </div>
            </div>
          ))}
        </div>
      )}
    </Panel>

    <Panel title="Available triggers and actions" description="Keep automations focused: one event and one clear action.">
      <div className="grid gap-4 md:grid-cols-2">
        <div><p className="mb-2 text-xs font-semibold uppercase tracking-wide text-ink-3">Triggers</p><ul className="space-y-2">{TRIGGERS.map((item) => <li key={item.value} className="flex items-center gap-2 text-sm"><span className="grid size-7 place-items-center rounded-lg bg-surface-2 text-ink-2"><Activity className="size-3.5" /></span>{item.label}</li>)}</ul></div>
        <div><p className="mb-2 text-xs font-semibold uppercase tracking-wide text-ink-3">Actions</p><ul className="space-y-2">{ACTIONS.map((item) => <li key={item.value} className="flex items-center gap-2 text-sm"><span className="grid size-7 place-items-center rounded-lg bg-surface-2 text-ink-2"><BellRing className="size-3.5" /></span>{item.label}</li>)}</ul></div>
      </div>
    </Panel>

    <Dialog open={open} onClose={() => setOpen(false)} title="Create automation" description="Choose an event and the action WorkSphere should take." footer={<><Button variant="secondary" onClick={() => setOpen(false)}>Cancel</Button><Button onClick={submit} loading={create.isPending}>Create automation</Button></>}>
      <div className="space-y-4">
        <Field label="Automation name">{(props) => <Input {...props} value={name} onChange={(event) => setName(event.target.value)} placeholder="e.g. Overdue task follow-up" />}</Field>
        <div className="space-y-1.5">
          <span className="block text-[13px] font-medium text-ink">When this happens</span>
          <Select aria-label="When this happens" name="triggerEvent" value={trigger} onChange={(event) => { const next = event.target.value as WorkflowTrigger; setTrigger(next); if (next === "project.due_soon" && action === "notify_assignee") setAction("notify_owner"); }}>
            {TRIGGERS.map((item) => <option key={item.value} value={item.value}>{item.label}</option>)}
          </Select>
        </div>
        <div className="space-y-1.5">
          <span className="block text-[13px] font-medium text-ink">Then do this</span>
          <Select aria-label="Then do this" name="action" value={action} onChange={(event) => setAction(event.target.value as WorkflowAction)}>
            {actionOptions.map((item) => <option key={item.value} value={item.value}>{item.label}</option>)}
          </Select>
        </div>
        <p className="rounded-xl bg-surface-2 px-3 py-2.5 text-xs leading-5 text-ink-2">New automations are activated immediately. You can pause or delete a rule at any time.</p>
      </div>
    </Dialog>

    <Dialog open={!!historyRule} onClose={() => setHistoryRule(null)} title={`${historyRule?.name ?? "Automation"} · Execution history`} description="Recent runs, retries and failures for this rule.">
      {historyQuery.isLoading ? <div className="space-y-2"><Skeleton className="h-12" /><Skeleton className="h-12" /></div> : historyQuery.error ? <p role="alert" className="text-sm text-danger">Could not load execution history.</p> : (historyQuery.data?.length ?? 0) === 0 ? <p className="py-8 text-center text-sm text-ink-3">No executions yet. This rule will appear here after its first matching event.</p> : <div className="divide-y divide-line">{historyQuery.data?.map((run) => <div key={run.id} className="py-3"><div className="flex items-center justify-between gap-2"><RunStatus status={run.status} /><span className="text-xs text-ink-3">{dateLabel(run.createdAt)}</span></div><p className="mt-1 text-xs text-ink-3">{triggerLabel(run.triggerEvent)} · {run.attempts}/{run.maxAttempts} attempts</p>{run.error && <p className="mt-1 text-xs text-danger">{run.error}</p>}</div>)}</div>}
    </Dialog>

    <ConfirmDialog open={!!removeRule} onClose={() => setRemoveRule(null)} onConfirm={() => removeRule && remove.mutate(removeRule.id)} title="Delete automation?" description={`“${removeRule?.name ?? "This automation"}” and its execution history will be deleted. This cannot be undone.`} confirmLabel="Delete automation" loading={remove.isPending} />
  </div>;
}
