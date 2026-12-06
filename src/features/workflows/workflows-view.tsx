"use client";

import { useState } from "react";
import { BellRing, Bolt, CirclePause, CirclePlay, Plus, Trash2, Workflow } from "lucide-react";
import { useToast } from "@/components/feedback/toast";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { Field, Input, Select } from "@/components/ui/form";
import { Card } from "@/components/ui/misc";
import { uid } from "@/lib/utils";
import { useCtx } from "@/store/session";
import { ContextNotice, EmptyNotice, ModuleIntro, Panel, usePersistedState } from "@/features/extended/shared";

type Rule = { id: string; name: string; trigger: string; action: string; enabled: boolean; createdAt: string };
const TRIGGERS = [{ value: "task.created", label: "A task is created" }, { value: "task.overdue", label: "A task becomes overdue" }, { value: "task.completed", label: "A task is completed" }, { value: "project.due_soon", label: "A project is nearing its due date" }];
const ACTIONS = [{ value: "notify_owner", label: "Notify project owner" }, { value: "notify_assignee", label: "Notify task assignee" }, { value: "flag_project", label: "Flag project for review" }];

export function WorkflowsView() {
  const ctx = useCtx();
  const toast = useToast();
  const [rules, setRules, ready] = usePersistedState<Rule[]>(`worksphere.workflow-drafts.${ctx.orgId}`, []);
  const [open, setOpen] = useState(false);
  const [name, setName] = useState("");
  const [trigger, setTrigger] = useState(TRIGGERS[0]!.value);
  const [action, setAction] = useState(ACTIONS[0]!.value);

  function createRule() {
    if (!name.trim()) { toast.push({ tone: "error", title: "Give this rule a name" }); return; }
    setRules((current) => [{ id: uid("rule"), name: name.trim(), trigger, action, enabled: false, createdAt: new Date().toISOString() }, ...current]);
    setName(""); setOpen(false);
    toast.push({ tone: "success", title: "Rule draft created", description: "It is saved locally and remains paused until a backend automation engine is connected." });
  }

  return <div className="space-y-5 pop-in">
    <ModuleIntro title="Workflow automation" description="Design repeatable rules for routine project and task events." actions={<Button onClick={() => setOpen(true)}><Plus className="size-4" />Create rule</Button>} />
    <ContextNotice tone="warning"><strong>Automation engine not connected.</strong> Rules created here are local drafts only. They do not run, send notifications or change tasks. The current backend does not expose workflow-rule storage or a worker trigger API.</ContextNotice>
    <div className="grid gap-3 sm:grid-cols-3"><Card className="p-4"><p className="text-xs text-ink-3">Rule drafts</p><p className="mt-1 text-2xl font-semibold">{rules.length}</p></Card><Card className="p-4"><p className="text-xs text-ink-3">Paused</p><p className="mt-1 text-2xl font-semibold">{rules.length}</p></Card><Card className="p-4"><p className="text-xs text-ink-3">Live automations</p><p className="mt-1 text-2xl font-semibold">0</p></Card></div>
    <Panel title="Automation rules" description="Draft library for future workflow execution">
      {!ready ? <div className="skeleton h-24" /> : rules.length === 0 ? <EmptyNotice title="No rules created" detail="Start with a clear trigger and a single action. Your first rule will be saved as a draft." icon={Workflow} action={<Button size="sm" onClick={() => setOpen(true)}><Plus className="size-3.5" />Create your first rule</Button>} /> : <div className="divide-y divide-line">{rules.map((rule) => <div key={rule.id} className="flex flex-wrap items-center gap-3 py-3"><span className="grid size-9 shrink-0 place-items-center rounded-md bg-accent-soft text-accent"><Bolt className="size-4" /></span><div className="min-w-0 flex-1"><p className="text-sm font-medium">{rule.name}</p><p className="mt-0.5 text-xs text-ink-3">When {TRIGGERS.find((t) => t.value === rule.trigger)?.label.toLowerCase()} → {ACTIONS.find((a) => a.value === rule.action)?.label.toLowerCase()}</p></div><Badge tone="neutral">Draft · paused</Badge><Button variant="secondary" size="sm" onClick={() => toast.push({ tone: "info", title: "Automation is not connected", description: "This rule cannot be activated until the backend workflow engine is implemented." })}><CirclePause className="size-3.5" />Paused</Button><Button size="icon" variant="ghost" aria-label={`Delete ${rule.name}`} onClick={() => setRules((current) => current.filter((r) => r.id !== rule.id))}><Trash2 className="size-3.5" /></Button></div>)}</div>}
    </Panel>
    <Panel title="Suggested starting points" description="Common rules to consider when the automation service is available"><div className="grid gap-3 md:grid-cols-3">{[{ title: "Overdue follow-up", detail: "When a task passes its due date, notify the assignee.", icon: BellRing }, { title: "Completion handoff", detail: "When a task is completed, notify the project owner.", icon: CirclePlay }, { title: "Project risk review", detail: "When overdue work appears, flag the project for review.", icon: Workflow }].map(({ title, detail, icon: Icon }) => <div key={title} className="rounded-md border border-line p-3"><Icon className="size-4 text-accent" /><p className="mt-2 text-sm font-medium">{title}</p><p className="mt-1 text-xs leading-relaxed text-ink-3">{detail}</p></div>)}</div></Panel>
    <Dialog open={open} onClose={() => setOpen(false)} title="Create workflow draft" description="Define the event and intended action." footer={<><Button variant="secondary" onClick={() => setOpen(false)}>Cancel</Button><Button onClick={createRule}>Save draft</Button></>}>
      <div className="space-y-3"><Field label="Rule name">{(p) => <Input {...p} value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Overdue task reminder" />}</Field><Field label="When this happens">{(p) => <Select {...p} value={trigger} onChange={(e) => setTrigger(e.target.value)}>{TRIGGERS.map((t) => <option key={t.value} value={t.value}>{t.label}</option>)}</Select>}</Field><Field label="Then do this">{(p) => <Select {...p} value={action} onChange={(e) => setAction(e.target.value)}>{ACTIONS.map((a) => <option key={a.value} value={a.value}>{a.label}</option>)}</Select>}</Field></div>
    </Dialog>
  </div>;
}
