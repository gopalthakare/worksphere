"use client";

import { Archive, ArchiveRestore, MoreHorizontal, Pencil, Trash2 } from "lucide-react";
import Link from "next/link";
import { AvatarStack } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { PriorityBadge, ProjectStatusBadge } from "@/components/ui/badge";
import { MenuItem, Popover } from "@/components/ui/popover";
import { Card, Progress } from "@/components/ui/misc";
import { can } from "@/lib/permissions";
import { formatDate } from "@/lib/utils";
import { useCtx } from "@/store/session";
import type { ProjectWithStats } from "@/types";
import { useMemberMap } from "@/features/team/hooks";

export interface RowActions { onEdit: (p: ProjectWithStats) => void; onArchive: (p: ProjectWithStats) => void; onDelete: (p: ProjectWithStats) => void }

export function ProjectMenu({ project, actions }: { project: ProjectWithStats; actions: RowActions }) {
  const { role } = useCtx();
  const edit = can(role, "project.edit"), archive = can(role, "project.archive"), del = can(role, "project.delete");
  if (!edit && !archive && !del) return null;
  return (
    <Popover label={`Actions for ${project.name}`} align="right" panelClassName="min-w-44" trigger={({ toggle, props }) => (
      <Button variant="ghost" size="icon" onClick={toggle} {...props} aria-label={`Actions for ${project.name}`}><MoreHorizontal className="size-4" /></Button>
    )}>
      {(close) => (<>
        {edit && <MenuItem onClick={() => { close(); actions.onEdit(project); }}><Pencil className="size-4" />Edit</MenuItem>}
        {archive && <MenuItem onClick={() => { close(); actions.onArchive(project); }}>{project.status === "archived" ? <><ArchiveRestore className="size-4" />Restore</> : <><Archive className="size-4" />Archive</>}</MenuItem>}
        {del && <MenuItem className="text-danger" onClick={() => { close(); actions.onDelete(project); }}><Trash2 className="size-4" />Delete</MenuItem>}
      </>)}
    </Popover>
  );
}

export function ProjectCard({ project, actions }: { project: ProjectWithStats; actions: RowActions }) {
  const { map } = useMemberMap();
  const people = project.memberIds.flatMap((id) => (map.get(id) ? [map.get(id)!] : []));
  return (
    <Card className="flex flex-col p-4">
      <div className="flex items-start justify-between gap-2">
        <Link href={`/projects/${project.id}`} className="min-w-0 text-[15px] font-semibold leading-snug hover:underline">{project.name}</Link>
        <ProjectMenu project={project} actions={actions} />
      </div>
      <p className="mt-1 line-clamp-2 min-h-10 text-sm text-ink-2">{project.description || "No description."}</p>
      <div className="mt-3 flex items-center gap-1.5"><ProjectStatusBadge status={project.status} /><PriorityBadge priority={project.priority} /></div>
      <div className="mt-4">
        <div className="mb-1 flex justify-between text-xs text-ink-3"><span>{project.stats.done}/{project.stats.total} tasks</span><span>{project.stats.progress}%</span></div>
        <Progress value={project.stats.progress} label={`${project.name} progress`} />
      </div>
      <div className="mt-4 flex items-center justify-between text-xs text-ink-3">
        <AvatarStack people={people} />
        <span>Due {formatDate(project.dueDate, true)}</span>
      </div>
    </Card>
  );
}

export function ProjectTable({ projects, actions }: { projects: ProjectWithStats[]; actions: RowActions }) {
  const { map } = useMemberMap();
  return (
    <div className="overflow-x-auto rounded-lg border border-line bg-surface">
      <table className="w-full min-w-[56rem] text-left text-sm">
        <caption className="sr-only">Projects</caption>
        <thead className="border-b border-line bg-surface-2/60 text-xs text-ink-3">
          <tr>{["Project", "Owner", "Team", "Status", "Priority", "Progress", "Start", "Due"].map((h) => <th key={h} scope="col" className="px-3 py-2 font-medium">{h}</th>)}<th className="w-10"><span className="sr-only">Actions</span></th></tr>
        </thead>
        <tbody className="divide-y divide-line">
          {projects.map((p) => (
            <tr key={p.id} className="hover:bg-surface-2/60">
              <td className="max-w-64 px-3 py-2.5"><Link href={`/projects/${p.id}`} className="font-medium hover:underline">{p.name}</Link><p className="truncate text-xs text-ink-3">{p.description}</p></td>
              <td className="px-3 py-2.5">{map.get(p.ownerId)?.name ?? "—"}</td>
              <td className="px-3 py-2.5"><AvatarStack people={p.memberIds.flatMap((id) => (map.get(id) ? [map.get(id)!] : []))} max={3} /></td>
              <td className="px-3 py-2.5"><ProjectStatusBadge status={p.status} /></td>
              <td className="px-3 py-2.5"><PriorityBadge priority={p.priority} /></td>
              <td className="w-36 px-3 py-2.5"><div className="flex items-center gap-2"><Progress value={p.stats.progress} className="flex-1" label={`${p.name} progress`} /><span className="w-9 text-right text-xs text-ink-2">{p.stats.progress}%</span></div></td>
              <td className="px-3 py-2.5 text-ink-2">{formatDate(p.startDate)}</td>
              <td className="px-3 py-2.5 text-ink-2">{formatDate(p.dueDate)}</td>
              <td className="px-1"><ProjectMenu project={p} actions={actions} /></td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
