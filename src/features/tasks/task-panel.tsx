"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { CornerDownRight, FlaskConical, Link2, RefreshCw, Trash2, TriangleAlert } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { useForm } from "react-hook-form";
import { useToast } from "@/components/feedback/toast";
import { ErrorState } from "@/components/feedback/states";
import { Avatar } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { ConfirmDialog, Sheet } from "@/components/ui/dialog";
import { Field, Textarea } from "@/components/ui/form";
import { Skeleton } from "@/components/ui/misc";
import { useActivity } from "@/features/activity/hooks";
import { useProjects } from "@/features/projects/hooks";
import { useMemberMap } from "@/features/team/hooks";
import { can } from "@/lib/permissions";
import { cn, relativeTime } from "@/lib/utils";
import { commentSchema, taskSchema, type TaskValues } from "@/lib/validations/work";
import { useCtx } from "@/store/session";
import { ConflictError, type Comment, type Task } from "@/types";
import { diffFields } from "./conflict";
import { ConflictDialog } from "./conflict-dialog";
import { editableToValues, taskToEditable, taskToValues, valuesToEditable, valuesToPatch } from "./form-utils";
import { useTask, useTaskMutations } from "./hooks";
import { apiConfig } from "@/services/api/config";
import { TaskFields } from "./task-fields";

function Mentioned({ text }: { text: string }) {
  return <>{text.split(/(@[\p{L}']+)/u).map((p, i) => (p.startsWith("@") ? <span key={i} className="rounded bg-accent-soft px-0.5 text-accent">{p}</span> : p))}</>;
}

function CommentsSection({ task, canComment }: { task: Task; canComment: boolean }) {
  const toast = useToast();
  const { comment } = useTaskMutations();
  const { map, members } = useMemberMap();
  const [replyTo, setReplyTo] = useState<Comment | null>(null);
  const form = useForm<{ body: string }>({ resolver: zodResolver(commentSchema), defaultValues: { body: "" } });
  const roots = task.comments.filter((c) => !c.parentId);

  const render = (c: Comment, nested = false) => {
    const a = map.get(c.authorId);
    return (
      <li key={c.id} className={cn("flex gap-2.5", nested && "ml-9")}>
        <Avatar name={a?.name ?? "Unknown"} hue={a?.hue ?? 0} size={26} />
        <div className="min-w-0 flex-1">
          <p className="text-[13px]"><span className="font-medium">{a?.name ?? "Former member"}</span> <span className="text-ink-3">{relativeTime(c.createdAt)}</span></p>
          <p className="mt-0.5 whitespace-pre-wrap text-sm"><Mentioned text={c.body} /></p>
          {canComment && !nested && <button className="mt-0.5 text-xs text-ink-3 hover:text-ink" onClick={() => { setReplyTo(c); form.setFocus("body"); }}>Reply</button>}
        </div>
      </li>
    );
  };

  const submit = form.handleSubmit(({ body }) =>
    comment.mutate({ id: task.id, body, parentId: replyTo?.id ?? null }, {
      onSuccess: () => { form.reset(); setReplyTo(null); toast.push({ tone: "success", title: "Comment added" }); },
      onError: (e) => toast.push({ tone: "error", title: "Couldn’t add comment", description: e.message }),
    }));

  return (
    <section aria-labelledby="comments-h" className="space-y-3">
      <h3 id="comments-h" className="text-sm font-semibold">Comments <span className="font-normal text-ink-3">({task.comments.length})</span></h3>
      {roots.length === 0 && <p className="text-sm text-ink-3">No comments yet.</p>}
      <ul className="space-y-3">
        {roots.map((c) => (
          <li key={c.id} className="list-none">
            <ul className="space-y-3">{render(c)}{task.comments.filter((r) => r.parentId === c.id).map((r) => render(r, true))}</ul>
          </li>
        ))}
      </ul>
      {canComment && (
        <form onSubmit={submit} noValidate className="space-y-2">
          {replyTo && <p className="flex items-center gap-1.5 text-xs text-ink-3"><CornerDownRight className="size-3.5" aria-hidden />Replying to {map.get(replyTo.authorId)?.name}<button type="button" className="underline" onClick={() => setReplyTo(null)}>cancel</button></p>}
          <Field label="Add a comment" error={form.formState.errors.body?.message}>{(p) => <Textarea {...p} rows={2} placeholder="Write a comment. Use @Name to mention a teammate." {...form.register("body")} />}</Field>
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-xs text-ink-3">Mention:</span>
            {members.slice(0, 5).map((m) => (
              <button key={m.id} type="button" className="rounded-full border border-line px-2 py-0.5 text-xs hover:bg-surface-2" onClick={() => form.setValue("body", `${form.getValues("body")} @${m.name.split(" ")[0]} `.trimStart(), { shouldDirty: true })}>@{m.name.split(" ")[0]}</button>
            ))}
            <Button type="submit" size="sm" className="ml-auto" loading={comment.isPending}>Comment</Button>
          </div>
        </form>
      )}
    </section>
  );
}

function Timeline({ taskId }: { taskId: string }) {
  const { data = [], isLoading } = useActivity({ taskId, limit: 12 });
  const { map } = useMemberMap();
  return (
    <section aria-labelledby="activity-h">
      <h3 id="activity-h" className="mb-2 text-sm font-semibold">Activity</h3>
      {isLoading ? <Skeleton className="h-10" /> : data.length === 0 ? <p className="text-sm text-ink-3">No activity recorded.</p> : (
        <ol className="space-y-2 border-l border-line pl-4">
          {data.map((a) => (
            <li key={a.id} className="relative text-[13px]">
              <span className="absolute -left-[1.3125rem] top-1.5 size-2 rounded-full bg-ink-3/50" aria-hidden />
              <span className="font-medium">{map.get(a.actorId)?.name ?? "Someone"}</span> {a.message} <span className="text-ink-3">· {relativeTime(a.createdAt)}</span>
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}

function PanelBody({ live, onClose }: { live: Task; onClose: () => void }) {
  const ctx = useCtx();
  const toast = useToast();
  const { update, remove, simulateRemote } = useTaskMutations();
  const { data: projects } = useProjects({ pageSize: 100, status: "all" });
  const { members, map } = useMemberMap();
  const [base, setBase] = useState<Task>(live); // the version my edits are based on
  const [theirs, setTheirs] = useState<Task | null>(null); // set while the compare dialog is open
  const [confirm, setConfirm] = useState<"discard" | "delete" | null>(null);

  const form = useForm<TaskValues>({ resolver: zodResolver(taskSchema), defaultValues: taskToValues(live) });
  const dirty = form.formState.isDirty;
  const editable = can(ctx.role, "task.edit", { task: live, userId: ctx.userId });
  const changedElsewhere = live.version > base.version;
  const nameOf = (id: string) => map.get(id)?.name ?? "Unknown";

  // Clean form + newer server copy: refresh quietly. Dirty form: never touch it; show the conflict banner instead.
  useEffect(() => {
    if (changedElsewhere && !dirty) {
      setBase(live);
      form.reset(taskToValues(live));
      toast.push({ tone: "info", title: `${live.key} was updated elsewhere`, description: "The panel now shows the latest version." });
    }
  }, [changedElsewhere, dirty, live, form, toast]);

  useEffect(() => {
    if (!dirty) return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);

  const diffs = useMemo(
    () => (theirs ? diffFields(taskToEditable(base), valuesToEditable(form.getValues()), taskToEditable(theirs)) : []),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [theirs, base],
  );

  const adopt = (t: Task) => { setBase(t); form.reset(taskToValues(t)); setTheirs(null); };

  const save = form.handleSubmit((v) =>
    update.mutate({ id: live.id, patch: valuesToPatch(v), baseVersion: base.version }, {
      onSuccess: (t) => { adopt(t); toast.push({ tone: "success", title: `${t.key} saved` }); },
      onError: (e) => {
        if (e instanceof ConflictError) setTheirs(e.current);
        else toast.push({ tone: "error", title: "Couldn’t save changes", description: e.message });
      },
    }));

  const requestClose = () => (dirty ? setConfirm("discard") : onClose());
  const projectName = projects?.items.find((p) => p.id === live.projectId)?.name;
  const reporter = map.get(live.reporterId);

  return (
    <>
      <Sheet open onClose={requestClose} title={`${live.key} · ${projectName ?? "Task"}`}
        actions={<>
          <Button variant="ghost" size="icon" aria-label="Copy link to task" onClick={() => { void navigator.clipboard?.writeText(`${window.location.origin}/tasks?task=${live.id}`); toast.push({ title: "Link copied" }); }}><Link2 className="size-4" /></Button>
          {can(ctx.role, "task.delete") && <Button variant="ghost" size="icon" aria-label="Delete task" onClick={() => setConfirm("delete")}><Trash2 className="size-4" /></Button>}
        </>}>
        <div className="space-y-6 p-5">
          {changedElsewhere && dirty && (
            <div role="alert" className="rounded-md border border-warn/40 bg-warn-soft p-3 text-sm">
              <p className="flex items-center gap-2 font-medium text-warn"><TriangleAlert className="size-4" aria-hidden />Someone changed this task while you were editing</p>
              <p className="mt-1 text-ink-2">Your unsaved edits are untouched. Saving now would be blocked to avoid overwriting their work.</p>
              <div className="mt-2 flex gap-2">
                <Button size="sm" variant="secondary" onClick={() => setTheirs(live)}>Compare changes</Button>
                <Button size="sm" variant="secondary" onClick={() => adopt(live)}><RefreshCw className="size-3.5" />Reload latest (discard mine)</Button>
              </div>
            </div>
          )}
          {!editable && <p className="rounded-md bg-surface-2 px-3 py-2 text-[13px] text-ink-2">Read-only: your current role can’t edit this task.</p>}

          <form id="task-edit-form" onSubmit={save} noValidate>
            <fieldset disabled={!editable || update.isPending} className="min-w-0">
              <TaskFields form={form} projects={projects?.items ?? []} members={members} lockProject withSubtasks />
            </fieldset>
          </form>
          <p className="text-xs text-ink-3">Reported by {reporter?.name ?? "unknown"} · version {base.version}</p>

          <CommentsSection task={live} canComment={can(ctx.role, "comment.create")} />
          <Timeline taskId={live.id} />

          {editable && apiConfig.useMock && (
            <div className="rounded-md border border-dashed border-line p-3">
              <p className="flex items-center gap-1.5 text-[13px] font-medium"><FlaskConical className="size-3.5" aria-hidden />Conflict testing</p>
              <p className="mt-0.5 text-[13px] text-ink-3">Simulate a second user saving this task, then test how conflicting edits are handled.</p>
              <Button size="sm" variant="secondary" className="mt-2" loading={simulateRemote.isPending} onClick={() => simulateRemote.mutate(live.id)}>Simulate edit by a teammate</Button>
            </div>
          )}
        </div>
        {editable && (
          <div className="sticky bottom-0 flex items-center gap-2 border-t border-line bg-surface px-5 py-3">
            {dirty ? <Badge tone="warn" className="gap-1.5"><span className="size-1.5 rounded-full bg-warn" aria-hidden /><span role="status">Unsaved changes</span></Badge> : <span className="text-[13px] text-ink-3">All changes saved</span>}
            <div className="ml-auto flex gap-2">
              <Button variant="secondary" disabled={!dirty} onClick={() => form.reset(taskToValues(base))}>Revert</Button>
              <Button type="submit" form="task-edit-form" disabled={!dirty} loading={update.isPending}>Save changes</Button>
            </div>
          </div>
        )}
      </Sheet>

      {theirs && (
        <ConflictDialog open diffs={diffs} theirs={taskToEditable(theirs)} theirsVersion={theirs.version} nameOf={nameOf} saving={update.isPending}
          onClose={() => setTheirs(null)} onKeepTheirs={() => adopt(theirs)}
          onApply={(merged, version) => update.mutate({ id: live.id, patch: valuesToPatch(editableToValues(merged, live.projectId)), baseVersion: version }, {
            onSuccess: (t) => { adopt(t); toast.push({ tone: "success", title: "Merged changes saved" }); },
            onError: (e) => { if (e instanceof ConflictError) setTheirs(e.current); else toast.push({ tone: "error", title: "Couldn’t save", description: e.message }); },
          })} />
      )}
      <ConfirmDialog open={confirm === "discard"} onClose={() => setConfirm(null)} onConfirm={() => { setConfirm(null); onClose(); }} title="Discard unsaved changes?" description="Your edits to this task haven’t been saved and will be lost." confirmLabel="Discard changes" />
      <ConfirmDialog open={confirm === "delete"} onClose={() => setConfirm(null)} loading={remove.isPending} title={`Delete ${live.key}?`} description="The task, its comments and its history are removed from this workspace." confirmLabel="Delete task"
        onConfirm={() => remove.mutate(live.id, { onSuccess: () => { toast.push({ tone: "success", title: `${live.key} deleted` }); onClose(); }, onError: (e) => toast.push({ tone: "error", title: "Couldn’t delete", description: e.message }) })} />
    </>
  );
}

export function TaskPanel({ taskId, onClose }: { taskId: string | null; onClose: () => void }) {
  const { data, isLoading, error, refetch } = useTask(taskId);
  if (!taskId) return null;
  if (isLoading) return <Sheet open onClose={onClose} title="Loading task…"><div className="space-y-3 p-5"><Skeleton className="h-6 w-2/3" /><Skeleton className="h-24" /><Skeleton /></div></Sheet>;
  if (error || !data) return <Sheet open onClose={onClose} title="Task"><div className="p-5"><ErrorState error={error ?? new Error("Task not found")} onRetry={() => refetch()} /></div></Sheet>;
  return <PanelBody key={data.id} live={data} onClose={onClose} />;
}
