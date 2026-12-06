"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useForm } from "react-hook-form";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { useToast } from "@/components/feedback/toast";
import { taskSchema, type TaskValues } from "@/lib/validations/work";
import { useProjects } from "@/features/projects/hooks";
import { useMemberMap } from "@/features/team/hooks";
import { valuesToInput } from "./form-utils";
import { useTaskMutations } from "./hooks";
import { TaskFields } from "./task-fields";

export function CreateTaskDialog({ open, onClose, projectId }: { open: boolean; onClose: () => void; projectId?: string }) {
  const toast = useToast();
  const { create } = useTaskMutations();
  const { data: projects } = useProjects({ pageSize: 100 });
  const { members } = useMemberMap();
  const form = useForm<TaskValues>({
    resolver: zodResolver(taskSchema),
    defaultValues: { title: "", description: "", projectId: projectId ?? "", status: "todo", priority: "medium", assigneeId: "", dueDate: "", labels: "", subtasks: [] },
  });

  const close = () => { form.reset(); create.reset(); onClose(); };
  const submit = form.handleSubmit((v) =>
    create.mutate(valuesToInput(v), {
      onSuccess: (t) => { toast.push({ tone: "success", title: `${t.key} created`, description: "Saved successfully." }); close(); },
    }),
  );

  return (
    <Dialog open={open} onClose={close} title="New task" description="Created in the selected project’s board." footer={<>
      <Button variant="secondary" onClick={close}>Cancel</Button>
      <Button type="submit" form="create-task-form" loading={create.isPending}>Create task</Button>
    </>}>
      <form id="create-task-form" onSubmit={submit} noValidate>
        {create.error && <p role="alert" className="mb-3 rounded-md bg-danger-soft px-3 py-2 text-sm text-danger">{create.error.message}</p>}
        <TaskFields form={form} projects={projects?.items ?? []} members={members} lockProject={!!projectId} />
      </form>
    </Dialog>
  );
}
