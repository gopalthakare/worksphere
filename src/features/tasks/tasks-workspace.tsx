"use client";

import { Columns3, List, ListChecks, Plus, Table2 } from "lucide-react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useState } from "react";
import { useToast } from "@/components/feedback/toast";
import { EmptyState, ErrorState } from "@/components/feedback/states";
import { Button } from "@/components/ui/button";
import { Input, Select } from "@/components/ui/form";
import { Pagination, Skeleton } from "@/components/ui/misc";
import { useMemberMap } from "@/features/team/hooks";
import { useDebounced } from "@/hooks/use-debounced";
import { PRIORITIES, TASK_STATUSES } from "@/lib/constants";
import { can } from "@/lib/permissions";
import { cn } from "@/lib/utils";
import { useCtx } from "@/store/session";
import { ConflictError, type Task, type TaskStatus } from "@/types";
import type { TaskFilters } from "@/types/filters";
import { CreateTaskDialog } from "./create-task-dialog";
import { useTaskMutations, useTasks } from "./hooks";
import { KanbanBoard } from "./kanban-board";
import { TaskPanel } from "./task-panel";
import { TaskListView, TaskTableView } from "./task-views";

type View = "board" | "list" | "table";
const VIEWS: { value: View; label: string; icon: typeof List }[] = [
  { value: "board", label: "Board", icon: Columns3 }, { value: "list", label: "List", icon: List }, { value: "table", label: "Table", icon: Table2 },
];
const PAGE_SIZE = 10;

export function TasksWorkspace({ projectId, defaultAssignee = "all" }: { projectId?: string; defaultAssignee?: "me" | "all" }) {
  const ctx = useCtx();
  const toast = useToast();
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const openId = params.get("task");

  const [view, setView] = useState<View>("board");
  const [q, setQ] = useState("");
  const [priority, setPriority] = useState<TaskFilters["priority"]>("all");
  const [status, setStatus] = useState<TaskFilters["status"]>("all");
  const [assignee, setAssignee] = useState<string>(defaultAssignee === "me" ? ctx.userId : "all");
  const [sort, setSort] = useState<{ key: NonNullable<TaskFilters["sort"]>; dir: "asc" | "desc" }>({ key: "updatedAt", dir: "desc" });
  const [page, setPage] = useState(1);
  const [creating, setCreating] = useState(false);
  const term = useDebounced(q, 250);

  const { members, map } = useMemberMap();
  const { update, move } = useTaskMutations();
  const filters: TaskFilters = {
    projectId, q: term, priority, assigneeId: assignee as TaskFilters["assigneeId"],
    ...(view === "board" ? {} : { status }),
    ...(view === "table" ? { sort: sort.key, dir: sort.dir, page, pageSize: PAGE_SIZE } : view === "list" ? { sort: "position" as const } : {}),
  };
  const { data, isLoading, isError, error, refetch, isFetching } = useTasks(filters);
  const filtersActive = !!term || priority !== "all" || assignee !== "all" || (view !== "board" && status !== "all");
  const tasks = data?.items ?? [];

  const canEdit = (t: Task) => can(ctx.role, "task.edit", { task: t, userId: ctx.userId });
  const canMove = (t: Task) => can(ctx.role, "task.move", { task: t, userId: ctx.userId });

  const onError = (e: Error) =>
    toast.push({ tone: e instanceof ConflictError ? "info" : "error", title: e instanceof ConflictError ? "Task changed elsewhere" : "Couldn’t update task", description: e instanceof ConflictError ? "The board was refreshed with the latest version. Try the change again." : e.message });
  const onMove = (task: Task, s: TaskStatus, index: number) => move.mutate({ task, status: s, index }, { onError });
  const onStatus = (t: Task, s: TaskStatus) => update.mutate({ id: t.id, patch: { status: s }, baseVersion: t.version }, { onError, onSuccess: () => toast.push({ tone: "success", title: `${t.key} moved`, description: "Status saved to the workspace." }) });
  const setOpen = (id: string | null) => router.replace(id ? `${pathname}?task=${id}` : pathname, { scroll: false });
  const clear = () => { setQ(""); setPriority("all"); setStatus("all"); setAssignee("all"); setPage(1); };
  const reset = <T,>(fn: (v: T) => void) => (v: T) => { fn(v); setPage(1); };

  return (
    <div>
      <div className="mb-4 flex flex-wrap items-center gap-2" role="search" aria-label="Filter tasks">
        <Input aria-label="Search tasks" placeholder="Search tasks" value={q} onChange={(e) => reset(setQ)(e.target.value)} className="w-full sm:w-56" type="search" />
        <Select aria-label="Filter by assignee" value={assignee} onChange={(e) => reset(setAssignee)(e.target.value)} className="w-44">
          <option value="all">Everyone</option><option value={ctx.userId}>Assigned to me</option><option value="unassigned">Unassigned</option>
          {members.filter((m) => m.id !== ctx.userId).map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}
        </Select>
        <Select aria-label="Filter by priority" value={priority} onChange={(e) => reset(setPriority)(e.target.value as TaskFilters["priority"])} className="w-36">
          <option value="all">Any priority</option>{PRIORITIES.map((p) => <option key={p.value} value={p.value}>{p.label}</option>)}
        </Select>
        {view !== "board" && (
          <Select aria-label="Filter by status" value={status} onChange={(e) => reset(setStatus)(e.target.value as TaskFilters["status"])} className="w-36">
            <option value="all">Any status</option>{TASK_STATUSES.map((p) => <option key={p.value} value={p.value}>{p.label}</option>)}
          </Select>
        )}
        <div className="ml-auto flex items-center gap-2">
          <div role="group" aria-label="View" className="flex rounded-md border border-line bg-surface p-0.5">
            {VIEWS.map(({ value, label, icon: Icon }) => (
              <button key={value} aria-pressed={view === value} onClick={() => { setView(value); setPage(1); }} className={cn("inline-flex h-7 items-center gap-1.5 rounded px-2.5 text-[13px]", view === value ? "bg-surface-2 font-medium" : "text-ink-3 hover:text-ink")}>
                <Icon className="size-3.5" aria-hidden />{label}
              </button>
            ))}
          </div>
          {can(ctx.role, "task.create") && <Button onClick={() => setCreating(true)}><Plus className="size-4" />New task</Button>}
        </div>
      </div>
      {filtersActive && view === "board" && <p className="mb-2 text-xs text-ink-3">Filters are on: tasks can move between columns, but reordering within a column is paused.</p>}

      {isLoading ? (
        <div className="flex gap-3 overflow-hidden" aria-busy="true" aria-label="Loading tasks">{[0, 1, 2].map((i) => <Skeleton key={i} className="h-64 w-72 shrink-0" />)}</div>
      ) : isError ? (
        <ErrorState error={error} onRetry={() => refetch()} />
      ) : tasks.length === 0 ? (
        <EmptyState icon={ListChecks} title={filtersActive ? "No tasks match your filters" : "No tasks yet"} description={filtersActive ? "Try a different search or clear the filters." : "Create the first task to start the board."}
          action={filtersActive ? <Button variant="secondary" onClick={clear}>Clear filters</Button> : can(ctx.role, "task.create") ? <Button onClick={() => setCreating(true)}><Plus className="size-4" />New task</Button> : undefined} />
      ) : (
        <div className={cn(isFetching && "opacity-80 transition-opacity")}>
          {view === "board" && <KanbanBoard tasks={tasks} people={map} canMove={canMove} onMove={onMove} onOpen={setOpen} filtersActive={filtersActive} />}
          {view === "list" && <TaskListView tasks={tasks} people={map} onOpen={setOpen} canEdit={canEdit} onStatus={onStatus} />}
          {view === "table" && (
            <>
              <TaskTableView tasks={tasks} people={map} onOpen={setOpen} sort={sort.key} dir={sort.dir} onSort={(k) => setSort((s) => ({ key: k, dir: s.key === k && s.dir === "asc" ? "desc" : "asc" }))} />
              <Pagination page={data?.page ?? 1} pageSize={PAGE_SIZE} total={data?.total ?? 0} onPage={setPage} />
            </>
          )}
        </div>
      )}

      <CreateTaskDialog open={creating} onClose={() => setCreating(false)} projectId={projectId} />
      <TaskPanel taskId={openId} onClose={() => setOpen(null)} />
    </div>
  );
}
