import { CalendarDays, CheckSquare, MessageSquare } from "lucide-react";
import { Avatar } from "@/components/ui/avatar";
import { PriorityBadge } from "@/components/ui/badge";
import { cn, formatDate, isOverdue } from "@/lib/utils";
import type { Task } from "@/types";

export interface Person { id: string; name: string; hue: number }

export function TaskCard({ task, assignee, className }: { task: Task; assignee?: Person; className?: string }) {
  const done = task.subtasks.filter((s) => s.done).length;
  const overdue = isOverdue(task.dueDate, task.status === "done");
  return (
    <div className={cn("rounded-md border border-line bg-surface p-3 text-left shadow-[0_1px_0_rgb(0_0_0/0.03)]", className)}>
      <div className="flex items-center justify-between gap-2 text-xs text-ink-3">
        <span>{task.key}</span>
        <PriorityBadge priority={task.priority} />
      </div>
      <p className="mt-1.5 text-sm font-medium leading-snug">{task.title}</p>
      {task.labels.length > 0 && <div className="mt-2 flex flex-wrap gap-1">{task.labels.map((l) => <span key={l} className="rounded bg-surface-2 px-1.5 text-xs text-ink-2">{l}</span>)}</div>}
      <div className="mt-3 flex items-center gap-3 text-xs text-ink-3">
        {task.dueDate && <span className={cn("inline-flex items-center gap-1", overdue && "font-medium text-danger")}><CalendarDays className="size-3.5" aria-hidden />{overdue && <span className="sr-only">Overdue: </span>}{formatDate(task.dueDate)}</span>}
        {task.subtasks.length > 0 && <span className="inline-flex items-center gap-1"><CheckSquare className="size-3.5" aria-hidden />{done}/{task.subtasks.length}</span>}
        {task.comments.length > 0 && <span className="inline-flex items-center gap-1"><MessageSquare className="size-3.5" aria-hidden />{task.comments.length}</span>}
        <span className="ml-auto">{assignee ? <Avatar name={assignee.name} hue={assignee.hue} size={22} /> : <span className="grid size-[22px] place-items-center rounded-full border border-dashed border-ink-3/60" title="Unassigned" />}</span>
      </div>
    </div>
  );
}
