"use client";

import { FolderKanban, LayoutGrid, Plus, Table2 } from "lucide-react";
import { useState } from "react";
import { useToast } from "@/components/feedback/toast";
import { EmptyState, ErrorState } from "@/components/feedback/states";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/dialog";
import { Input, Select } from "@/components/ui/form";
import { Pagination, Skeleton } from "@/components/ui/misc";
import { useDebounced } from "@/hooks/use-debounced";
import { PRIORITIES, PROJECT_STATUSES } from "@/lib/constants";
import { can } from "@/lib/permissions";
import { cn } from "@/lib/utils";
import { useCtx } from "@/store/session";
import type { ProjectWithStats } from "@/types";
import type { ProjectFilters } from "@/types/filters";
import { useProjectMutations, useProjects } from "./hooks";
import { ProjectFormDialog } from "./project-form";
import { ProjectCard, ProjectTable, type RowActions } from "./project-parts";

const PAGE_SIZE = 6;

export function ProjectsView() {
  const { role } = useCtx();
  const toast = useToast();
  const [view, setView] = useState<"grid" | "table">("grid");
  const [q, setQ] = useState("");
  const [status, setStatus] = useState<ProjectFilters["status"]>("all");
  const [priority, setPriority] = useState<ProjectFilters["priority"]>("all");
  const [sort, setSort] = useState<NonNullable<ProjectFilters["sort"]>>("updatedAt");
  const [page, setPage] = useState(1);
  const [editing, setEditing] = useState<ProjectWithStats | "new" | null>(null);
  const [deleting, setDeleting] = useState<ProjectWithStats | null>(null);
  const term = useDebounced(q, 250);

  const { data, isLoading, isError, error, refetch } = useProjects({ q: term, status, priority, sort, dir: sort === "name" ? "asc" : "desc", page, pageSize: PAGE_SIZE });
  const { archive, remove } = useProjectMutations();
  const filtered = !!term || status !== "all" || priority !== "all";
  const items = data?.items ?? [];

  const actions: RowActions = {
    onEdit: (p) => setEditing(p),
    onDelete: (p) => setDeleting(p),
    onArchive: (p) => archive.mutate(p.id, {
      onSuccess: (r) => toast.push({ tone: "success", title: r.status === "archived" ? "Project archived" : "Project restored", description: r.name }),
      onError: (e) => toast.push({ tone: "error", title: "Couldn’t update project", description: e.message }),
    }),
  };
  const reset = <T,>(fn: (v: T) => void) => (v: T) => { fn(v); setPage(1); };

  return (
    <div>
      <div className="mb-4 flex flex-wrap items-center gap-2" role="search" aria-label="Filter projects">
        <Input type="search" aria-label="Search projects" placeholder="Search projects" value={q} onChange={(e) => reset(setQ)(e.target.value)} className="w-full sm:w-56" />
        <Select aria-label="Filter by status" value={status} onChange={(e) => reset(setStatus)(e.target.value as ProjectFilters["status"])} className="w-36">
          <option value="all">Active & planned</option>{PROJECT_STATUSES.map((s) => <option key={s.value} value={s.value}>{s.label}</option>)}
        </Select>
        <Select aria-label="Filter by priority" value={priority} onChange={(e) => reset(setPriority)(e.target.value as ProjectFilters["priority"])} className="w-36">
          <option value="all">Any priority</option>{PRIORITIES.map((s) => <option key={s.value} value={s.value}>{s.label}</option>)}
        </Select>
        <Select aria-label="Sort projects" value={sort} onChange={(e) => reset(setSort)(e.target.value as typeof sort)} className="w-40">
          <option value="updatedAt">Recently updated</option><option value="name">Name</option><option value="dueDate">Due date</option><option value="progress">Progress</option>
        </Select>
        <div className="ml-auto flex items-center gap-2">
          <div role="group" aria-label="View" className="flex rounded-md border border-line bg-surface p-0.5">
            {([["grid", "Grid", LayoutGrid], ["table", "Table", Table2]] as const).map(([v, label, Icon]) => (
              <button key={v} aria-pressed={view === v} onClick={() => setView(v)} className={cn("inline-flex h-7 items-center gap-1.5 rounded px-2.5 text-[13px]", view === v ? "bg-surface-2 font-medium" : "text-ink-3 hover:text-ink")}><Icon className="size-3.5" aria-hidden />{label}</button>
            ))}
          </div>
          {can(role, "project.create") && <Button onClick={() => setEditing("new")}><Plus className="size-4" />New project</Button>}
        </div>
      </div>

      {isLoading ? (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3" aria-busy="true" aria-label="Loading projects">{[0, 1, 2].map((i) => <Skeleton key={i} className="h-48" />)}</div>
      ) : isError ? (
        <ErrorState error={error} onRetry={() => refetch()} />
      ) : items.length === 0 ? (
        <EmptyState icon={FolderKanban} title={filtered ? "No projects match your filters" : "No projects in this workspace"}
          description={filtered ? "Adjust the search or filters." : can(role, "project.create") ? "Create a project to start planning work." : "Projects you’re a member of will appear here."}
          action={filtered ? <Button variant="secondary" onClick={() => { setQ(""); setStatus("all"); setPriority("all"); }}>Clear filters</Button> : can(role, "project.create") ? <Button onClick={() => setEditing("new")}><Plus className="size-4" />New project</Button> : undefined} />
      ) : view === "grid" ? (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">{items.map((p) => <ProjectCard key={p.id} project={p} actions={actions} />)}</div>
      ) : (
        <ProjectTable projects={items} actions={actions} />
      )}
      <Pagination page={page} pageSize={PAGE_SIZE} total={data?.total ?? 0} onPage={setPage} />

      <ProjectFormDialog open={!!editing} onClose={() => setEditing(null)} project={editing && editing !== "new" ? editing : undefined} />
      <ConfirmDialog open={!!deleting} onClose={() => setDeleting(null)} loading={remove.isPending} title={`Delete “${deleting?.name}”?`}
        description="This permanently removes the project, its tasks and its activity from this workspace. This can’t be undone." confirmLabel="Delete project"
        onConfirm={() => deleting && remove.mutate(deleting.id, {
          onSuccess: () => { toast.push({ tone: "success", title: "Project deleted", description: deleting.name }); setDeleting(null); },
          onError: (e) => toast.push({ tone: "error", title: "Couldn’t delete project", description: e.message }),
        })} />
    </div>
  );
}
