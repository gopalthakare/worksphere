"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useEffect } from "react";
import { useForm } from "react-hook-form";
import { useToast } from "@/components/feedback/toast";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { Field, Input, Select, Textarea } from "@/components/ui/form";
import { useMemberMap } from "@/features/team/hooks";
import { PRIORITIES, PROJECT_STATUSES } from "@/lib/constants";
import { fromDateInput, toDateInput } from "@/lib/utils";
import { projectSchema, type ProjectValues } from "@/lib/validations/work";
import { useCtx } from "@/store/session";
import type { ProjectWithStats } from "@/types";
import { useProjectMutations } from "./hooks";

const day = (offset: number) => new Date(Date.now() + offset * 86_400_000).toISOString().slice(0, 10);

const defaults = (p: ProjectWithStats | undefined, owner: string): ProjectValues => p
  ? { name: p.name, description: p.description, ownerId: p.ownerId, memberIds: p.memberIds, status: p.status, priority: p.priority, startDate: toDateInput(p.startDate), dueDate: toDateInput(p.dueDate) }
  : { name: "", description: "", ownerId: owner, memberIds: [owner], status: "planning", priority: "medium", startDate: day(0), dueDate: day(45) };

export function ProjectFormDialog({ open, onClose, project }: { open: boolean; onClose: () => void; project?: ProjectWithStats }) {
  const ctx = useCtx();
  const toast = useToast();
  const { members } = useMemberMap();
  const { create, update } = useProjectMutations();
  const form = useForm<ProjectValues>({ resolver: zodResolver(projectSchema), defaultValues: defaults(project, ctx.userId) });
  const { register, handleSubmit, reset, watch, setValue, formState: { errors } } = form;
  const mutation = project ? update : create;
  const selected = watch("memberIds");

  useEffect(() => { if (open) reset(defaults(project, ctx.userId)); }, [open, project, ctx.userId, reset]);

  const submit = handleSubmit((v) => {
    const input = { ...v, startDate: fromDateInput(v.startDate)!, dueDate: fromDateInput(v.dueDate)!, memberIds: Array.from(new Set([...v.memberIds, v.ownerId])) };
    const done = () => { toast.push({ tone: "success", title: project ? "Project updated" : "Project created", description: "Saved successfully." }); onClose(); };
    if (project) update.mutate({ id: project.id, ...input }, { onSuccess: done });
    else create.mutate(input, { onSuccess: done });
  });

  return (
    <Dialog open={open} onClose={onClose} wide title={project ? "Edit project" : "New project"} footer={<>
      <Button variant="secondary" onClick={onClose}>Cancel</Button>
      <Button type="submit" form="project-form" loading={mutation.isPending}>{project ? "Save changes" : "Create project"}</Button>
    </>}>
      <form id="project-form" onSubmit={submit} noValidate className="space-y-4">
        {mutation.error && <p role="alert" className="rounded-md bg-danger-soft px-3 py-2 text-sm text-danger">{mutation.error.message}</p>}
        <Field label="Name" error={errors.name?.message}>{(p) => <Input {...p} data-autofocus {...register("name")} />}</Field>
        <Field label="Description" error={errors.description?.message}>{(p) => <Textarea {...p} rows={3} {...register("description")} />}</Field>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Owner" error={errors.ownerId?.message}>{(p) => <Select {...p} {...register("ownerId")}>{members.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}</Select>}</Field>
          <Field label="Status">{(p) => <Select {...p} {...register("status")}>{PROJECT_STATUSES.map((s) => <option key={s.value} value={s.value}>{s.label}</option>)}</Select>}</Field>
          <Field label="Priority">{(p) => <Select {...p} {...register("priority")}>{PRIORITIES.map((s) => <option key={s.value} value={s.value}>{s.label}</option>)}</Select>}</Field>
          <span />
          <Field label="Start date" error={errors.startDate?.message}>{(p) => <Input {...p} type="date" {...register("startDate")} />}</Field>
          <Field label="Due date" error={errors.dueDate?.message}>{(p) => <Input {...p} type="date" {...register("dueDate")} />}</Field>
        </div>
        <fieldset>
          <legend className="mb-1.5 text-[13px] font-medium">Team members</legend>
          <div className="grid gap-1.5 sm:grid-cols-2">
            {members.map((m) => (
              <label key={m.id} className="flex items-center gap-2 rounded-md border border-line px-2.5 py-1.5 text-sm">
                <input type="checkbox" className="size-4 accent-[var(--accent)]" checked={selected.includes(m.id)}
                  onChange={(e) => setValue("memberIds", e.target.checked ? [...selected, m.id] : selected.filter((x) => x !== m.id), { shouldDirty: true })} />
                {m.name}
              </label>
            ))}
          </div>
        </fieldset>
      </form>
    </Dialog>
  );
}
