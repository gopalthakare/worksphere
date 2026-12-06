"use client";

import { Plus, Trash2 } from "lucide-react";
import { useFieldArray, type UseFormReturn } from "react-hook-form";
import { Button } from "@/components/ui/button";
import { Field, Input, Select, Textarea } from "@/components/ui/form";
import { PRIORITIES, TASK_STATUSES } from "@/lib/constants";
import type { TaskValues } from "@/lib/validations/work";
import type { ProjectWithStats } from "@/types";
import { newSubtask } from "./form-utils";

interface Props {
  form: UseFormReturn<TaskValues>;
  projects: ProjectWithStats[];
  members: { id: string; name: string }[];
  lockProject?: boolean;
  withSubtasks?: boolean;
}

export function TaskFields({ form, projects, members, lockProject, withSubtasks }: Props) {
  const { register, watch, control, formState: { errors } } = form;
  const { fields, append, remove } = useFieldArray({ control, name: "subtasks" });
  const project = projects.find((p) => p.id === watch("projectId"));
  const assignable = project ? members.filter((m) => project.memberIds.includes(m.id)) : members;

  return (
    <div className="space-y-4">
      <Field label="Title" error={errors.title?.message}>{(p) => <Input {...p} data-autofocus {...register("title")} />}</Field>
      <Field label="Description" error={errors.description?.message}>{(p) => <Textarea {...p} rows={4} {...register("description")} />}</Field>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Project" error={errors.projectId?.message}>
          {(p) => <Select key={projects.length} {...p} disabled={lockProject} {...register("projectId")}><option value="">Select a project…</option>{projects.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}</Select>}
        </Field>
        <Field label="Assignee">{(p) => <Select {...p} {...register("assigneeId")}><option value="">Unassigned</option>{assignable.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}</Select>}</Field>
        <Field label="Status">{(p) => <Select {...p} {...register("status")}>{TASK_STATUSES.map((s) => <option key={s.value} value={s.value}>{s.label}</option>)}</Select>}</Field>
        <Field label="Priority">{(p) => <Select {...p} {...register("priority")}>{PRIORITIES.map((s) => <option key={s.value} value={s.value}>{s.label}</option>)}</Select>}</Field>
        <Field label="Due date">{(p) => <Input {...p} type="date" {...register("dueDate")} />}</Field>
        <Field label="Labels" hint="Comma separated" error={errors.labels?.message}>{(p) => <Input {...p} placeholder="backend, api" {...register("labels")} />}</Field>
      </div>

      {withSubtasks && (
        <fieldset>
          <legend className="mb-1.5 text-[13px] font-medium">Subtasks {fields.length > 0 && <span className="font-normal text-ink-3">({watch("subtasks").filter((s) => s.done).length}/{fields.length} done)</span>}</legend>
          <ul className="space-y-1.5">
            {fields.map((f, i) => (
              <li key={f.id} className="flex items-center gap-2">
                <input type="checkbox" aria-label={`Mark subtask ${i + 1} done`} className="size-4 accent-[var(--accent)]" {...register(`subtasks.${i}.done`)} />
                <Input aria-label={`Subtask ${i + 1} title`} aria-invalid={!!errors.subtasks?.[i]?.title} className="h-8" {...register(`subtasks.${i}.title`)} />
                <Button variant="ghost" size="icon" aria-label={`Remove subtask ${i + 1}`} onClick={() => remove(i)}><Trash2 className="size-4" /></Button>
              </li>
            ))}
          </ul>
          {errors.subtasks && <p role="alert" className="mt-1 text-[13px] text-danger">Every subtask needs a title.</p>}
          <Button variant="ghost" size="sm" className="mt-1.5" onClick={() => append(newSubtask())}><Plus className="size-3.5" />Add subtask</Button>
        </fieldset>
      )}
    </div>
  );
}
