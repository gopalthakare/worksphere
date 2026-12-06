"use client";

import { ArrowDown, ArrowUp, ArrowUpDown } from "lucide-react";
import { Avatar } from "@/components/ui/avatar";
import { PriorityBadge, TaskStatusBadge } from "@/components/ui/badge";
import { Select } from "@/components/ui/form";
import { STATUS_LABEL, TASK_STATUSES } from "@/lib/constants";
import { cn, formatDate, isOverdue } from "@/lib/utils";
import type { Task, TaskStatus } from "@/types";
import type { TaskFilters } from "@/types/filters";
import { groupByStatus } from "./board-utils";
import type { Person } from "./task-card";

interface ViewProps {
  tasks: Task[];
  people: Map<string, Person>;
  onOpen: (id: string) => void;
  canEdit: (t: Task) => boolean;
  onStatus: (t: Task, s: TaskStatus) => void;
}

const Assignee = ({ person }: { person?: Person }) =>
  person ? <span className="inline-flex items-center gap-2"><Avatar name={person.name} hue={person.hue} size={20} /><span className="truncate">{person.name}</span></span> : <span className="text-ink-3">Unassigned</span>;

const Due = ({ task }: { task: Task }) => {
  const od = isOverdue(task.dueDate, task.status === "done");
  return <span className={cn(od && "font-medium text-danger")}>{od && <span className="sr-only">Overdue: </span>}{formatDate(task.dueDate)}</span>;
};

export function TaskListView({ tasks, people, onOpen, canEdit, onStatus }: ViewProps) {
  const cols = groupByStatus(tasks);
  return (
    <div className="space-y-5">
      {TASK_STATUSES.filter((s) => cols[s.value].length).map((s) => (
        <section key={s.value} aria-label={`${s.label}, ${cols[s.value].length} tasks`}>
          <h3 className="mb-1.5 text-[13px] font-semibold">{s.label} <span className="font-normal text-ink-3">{cols[s.value].length}</span></h3>
          <ul className="divide-y divide-line overflow-hidden rounded-lg border border-line bg-surface">
            {cols[s.value].map((t) => (
              <li key={t.id} className="flex flex-wrap items-center gap-x-3 gap-y-1 px-3 py-2 hover:bg-surface-2/60">
                <span className="w-16 shrink-0 text-xs text-ink-3">{t.key}</span>
                <button onClick={() => onOpen(t.id)} className="min-w-0 flex-1 basis-48 truncate text-left text-sm font-medium hover:underline">{t.title}</button>
                <span className="hidden gap-1 md:flex">{t.labels.map((l) => <span key={l} className="rounded bg-surface-2 px-1.5 text-xs text-ink-2">{l}</span>)}</span>
                <PriorityBadge priority={t.priority} />
                <span className="w-14 text-right text-[13px] text-ink-2"><Due task={t} /></span>
                <span className="hidden w-36 text-[13px] sm:block"><Assignee person={t.assigneeId ? people.get(t.assigneeId) : undefined} /></span>
                <Select aria-label={`Status of ${t.key}`} value={t.status} disabled={!canEdit(t)} onChange={(e) => onStatus(t, e.target.value as TaskStatus)} className="h-7 w-32 py-0 text-[13px]">
                  {TASK_STATUSES.map((x) => <option key={x.value} value={x.value}>{STATUS_LABEL[x.value]}</option>)}
                </Select>
              </li>
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
}

type SortKey = NonNullable<TaskFilters["sort"]>;

export function TaskTableView({ tasks, people, onOpen, sort, dir, onSort }: Pick<ViewProps, "tasks" | "people" | "onOpen"> & { sort: SortKey; dir: "asc" | "desc"; onSort: (k: SortKey) => void }) {
  const Th = ({ k, children, className }: { k?: SortKey; children: React.ReactNode; className?: string }) => (
    <th scope="col" aria-sort={k && sort === k ? (dir === "asc" ? "ascending" : "descending") : undefined} className={cn("px-3 py-2 font-medium", className)}>
      {k ? (
        <button onClick={() => onSort(k)} className="inline-flex items-center gap-1 hover:text-ink">
          {children}{sort === k ? (dir === "asc" ? <ArrowUp className="size-3" aria-hidden /> : <ArrowDown className="size-3" aria-hidden />) : <ArrowUpDown className="size-3 opacity-50" aria-hidden />}
        </button>
      ) : children}
    </th>
  );
  return (
    <div className="overflow-x-auto rounded-lg border border-line bg-surface">
      <table className="w-full min-w-[46rem] text-left text-sm">
        <caption className="sr-only">Tasks</caption>
        <thead className="border-b border-line bg-surface-2/60 text-xs text-ink-3">
          <tr><Th>Key</Th><Th k="title">Title</Th><Th>Status</Th><Th k="priority">Priority</Th><Th>Assignee</Th><Th k="dueDate">Due</Th><Th k="updatedAt" className="text-right">Updated</Th></tr>
        </thead>
        <tbody className="divide-y divide-line">
          {tasks.map((t) => (
            <tr key={t.id} className="hover:bg-surface-2/60">
              <td className="px-3 py-2 text-ink-3">{t.key}</td>
              <td className="max-w-80 truncate px-3 py-2"><button onClick={() => onOpen(t.id)} className="truncate text-left font-medium hover:underline">{t.title}</button></td>
              <td className="px-3 py-2"><TaskStatusBadge status={t.status} /></td>
              <td className="px-3 py-2"><PriorityBadge priority={t.priority} /></td>
              <td className="px-3 py-2"><Assignee person={t.assigneeId ? people.get(t.assigneeId) : undefined} /></td>
              <td className="px-3 py-2"><Due task={t} /></td>
              <td className="px-3 py-2 text-right text-ink-3">{formatDate(t.updatedAt)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
