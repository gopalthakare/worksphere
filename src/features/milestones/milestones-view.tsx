"use client";

import { useMemo, useState } from "react";
import { Check, Circle, Flag, Plus, Trash2 } from "lucide-react";
import { useToast } from "@/components/feedback/toast";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { Field, Input, Select, Textarea } from "@/components/ui/form";
import { Card, Progress } from "@/components/ui/misc";
import { formatDate, uid } from "@/lib/utils";
import { useCtx } from "@/store/session";
import { ContextNotice, EmptyNotice, ModuleIntro, Panel, usePersistedState, useWorkspaceSnapshot } from "@/features/extended/shared";

type Milestone = { id: string; title: string; description: string; projectId: string; dueDate: string; completed: boolean; createdAt: string };

export function MilestonesView() {
  const ctx = useCtx();
  const toast = useToast();
  const snapshot = useWorkspaceSnapshot();
  const [items, setItems, ready] = usePersistedState<Milestone[]>(`worksphere.milestones.${ctx.orgId}`, []);
  const [open, setOpen] = useState(false);
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [projectId, setProjectId] = useState("");
  const [dueDate, setDueDate] = useState("");
  const projects = snapshot.data?.projects ?? [];
  const sorted = useMemo(() => [...items].sort((a, b) => a.dueDate.localeCompare(b.dueDate)), [items]);
  const completed = items.filter((item) => item.completed).length;

  function save() {
    if (!title.trim() || !projectId || !dueDate) { toast.push({ tone: "error", title: "Complete the required fields", description: "A title, project and due date are required." }); return; }
    setItems((current) => [...current, { id: uid("milestone"), title: title.trim(), description: description.trim(), projectId, dueDate, completed: false, createdAt: new Date().toISOString() }]);
    setTitle(""); setDescription(""); setProjectId(""); setDueDate(""); setOpen(false);
    toast.push({ tone: "success", title: "Milestone saved", description: "This planning item is saved in this browser for the current workspace." });
  }

  return <div className="space-y-5 pop-in">
    <ModuleIntro title="Milestones" description="Plan meaningful checkpoints across your projects." actions={<Button onClick={() => setOpen(true)} disabled={!projects.length}><Plus className="size-4" />New milestone</Button>} />
    <ContextNotice tone="warning"><strong>Local planning drafts.</strong> The current Express API does not expose milestone endpoints yet. These items are stored in this browser for this workspace and are not shared with teammates or synced to PostgreSQL.</ContextNotice>
    <div className="grid gap-3 sm:grid-cols-3"><Card className="p-4"><p className="text-xs text-ink-3">Total milestones</p><p className="mt-1 text-2xl font-semibold">{items.length}</p></Card><Card className="p-4"><p className="text-xs text-ink-3">Completed</p><p className="mt-1 text-2xl font-semibold text-ok">{completed}</p></Card><Card className="p-4"><p className="text-xs text-ink-3">Remaining</p><p className="mt-1 text-2xl font-semibold">{items.length - completed}</p><Progress className="mt-3" value={items.length ? completed / items.length * 100 : 0} label="Milestone completion" /></Card></div>
    <Panel title="Project checkpoints" description="Milestones are grouped chronologically across this workspace">
      {!ready || snapshot.isLoading ? <div className="space-y-3"><div className="skeleton h-16" /><div className="skeleton h-16" /></div> : sorted.length === 0 ? <EmptyNotice title="No milestones planned" detail="Create a checkpoint to make an important delivery date visible across your projects." icon={Flag} action={<Button size="sm" onClick={() => setOpen(true)} disabled={!projects.length}><Plus className="size-3.5" />Add first milestone</Button>} /> : <div className="divide-y divide-line">{sorted.map((item) => {
        const project = projects.find((p) => p.id === item.projectId);
        return <div key={item.id} className="flex flex-wrap items-center gap-3 py-3"><button aria-label={item.completed ? "Mark milestone as open" : "Mark milestone complete"} onClick={() => setItems((current) => current.map((entry) => entry.id === item.id ? { ...entry, completed: !entry.completed } : entry))} className={`grid size-8 place-items-center rounded-full border transition-colors ${item.completed ? "border-ok bg-ok-soft text-ok" : "border-line text-ink-3 hover:border-accent hover:text-accent"}`}>{item.completed ? <Check className="size-4" /> : <Circle className="size-4" />}</button><div className="min-w-0 flex-1"><p className={`text-sm font-medium ${item.completed ? "text-ink-3 line-through" : ""}`}>{item.title}</p><p className="mt-0.5 truncate text-xs text-ink-3">{project?.name ?? "Project removed"}{item.description ? ` · ${item.description}` : ""}</p></div><div className="flex items-center gap-2"><Badge tone={item.completed ? "ok" : "accent"}>{item.completed ? "Completed" : "Planned"}</Badge><span className="whitespace-nowrap text-xs text-ink-3">{formatDate(item.dueDate, true)}</span><Button size="icon" variant="ghost" aria-label={`Delete ${item.title}`} onClick={() => setItems((current) => current.filter((entry) => entry.id !== item.id))}><Trash2 className="size-3.5" /></Button></div></div>;
      })}</div>}
    </Panel>
    <Dialog open={open} onClose={() => setOpen(false)} title="Create milestone" description="Add a local planning checkpoint to a project." footer={<><Button variant="secondary" onClick={() => setOpen(false)}>Cancel</Button><Button onClick={save}>Save milestone</Button></>}>
      <div className="space-y-3"><Field label="Milestone title">{(p) => <Input {...p} value={title} onChange={(e) => setTitle(e.target.value)} placeholder="e.g. Beta release" />}</Field><Field label="Project">{(p) => <Select {...p} value={projectId} onChange={(e) => setProjectId(e.target.value)}><option value="">Choose a project</option>{projects.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</Select>}</Field><Field label="Target date">{(p) => <Input {...p} type="date" value={dueDate} onChange={(e) => setDueDate(e.target.value)} />}</Field><Field label="Description" hint="Optional context for this checkpoint">{(p) => <Textarea {...p} value={description} onChange={(e) => setDescription(e.target.value)} placeholder="What should be ready by this date?" />}</Field></div>
    </Dialog>
  </div>;
}
