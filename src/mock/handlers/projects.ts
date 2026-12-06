import { PRIORITY_RANK } from "@/lib/constants";
import { uid } from "@/lib/utils";
import { ApiError, type Ctx, type Paginated, type Project, type ProjectWithStats } from "@/types";
import type { DB } from "../data/seed";
import type { ProjectFilters, ProjectInput } from "@/types/filters";
import { guard, log, paginate, save, simulate, statsFor, visibleProjects } from "./common";

const withStats = (db: DB, p: Project): ProjectWithStats => ({
  ...p, stats: statsFor(db.tasks.filter((t) => t.projectId === p.id)),
});

export const projectsApi = {
  list: (ctx: Ctx, f: ProjectFilters = {}): Promise<Paginated<ProjectWithStats>> =>
    simulate((db) => {
      const q = f.q?.trim().toLowerCase();
      let rows = visibleProjects(db, ctx).map((p) => withStats(db, p));
      rows = rows.filter((p) => (f.status && f.status !== "all" ? p.status === f.status : p.status !== "archived"));
      if (f.priority && f.priority !== "all") rows = rows.filter((p) => p.priority === f.priority);
      if (q) rows = rows.filter((p) => `${p.name} ${p.description}`.toLowerCase().includes(q));
      const dir = f.dir === "desc" ? -1 : 1;
      const key = f.sort ?? "updatedAt";
      rows.sort((a, b) => {
        const v = key === "name" ? a.name.localeCompare(b.name)
          : key === "dueDate" ? a.dueDate.localeCompare(b.dueDate)
          : key === "progress" ? a.stats.progress - b.stats.progress
          : a.updatedAt.localeCompare(b.updatedAt);
        return (v || PRIORITY_RANK[b.priority] - PRIORITY_RANK[a.priority]) * dir;
      });
      return paginate(rows, f.page, f.pageSize ?? 9);
    }),

  get: (ctx: Ctx, id: string): Promise<ProjectWithStats> =>
    simulate((db) => {
      const p = visibleProjects(db, ctx).find((x) => x.id === id);
      if (!p) throw new ApiError("Project not found in this workspace.", 404);
      return withStats(db, p);
    }),

  create: (ctx: Ctx, input: ProjectInput): Promise<ProjectWithStats> =>
    simulate((db) => {
      guard(ctx, "project.create");
      const now = new Date().toISOString();
      const p = { id: uid("prj"), orgId: ctx.orgId, ...input, memberIds: Array.from(new Set([...input.memberIds, input.ownerId])), createdAt: now, updatedAt: now };
      db.projects.unshift(p);
      log(db, ctx, { type: "project.created", projectId: p.id, message: `created project "${p.name}"` });
      save();
      return withStats(db, p);
    }),

  update: (ctx: Ctx, id: string, input: Partial<ProjectInput>): Promise<ProjectWithStats> =>
    simulate((db) => {
      guard(ctx, "project.edit");
      const p = visibleProjects(db, ctx).find((x) => x.id === id);
      if (!p) throw new ApiError("Project not found in this workspace.", 404);
      Object.assign(p, input, { updatedAt: new Date().toISOString() });
      if (input.ownerId && !p.memberIds.includes(input.ownerId)) p.memberIds.push(input.ownerId);
      log(db, ctx, { type: "project.updated", projectId: id, message: `updated project "${p.name}"` });
      save();
      return withStats(db, p);
    }),

  archive: (ctx: Ctx, id: string): Promise<ProjectWithStats> =>
    simulate((db) => {
      guard(ctx, "project.archive");
      const p = visibleProjects(db, ctx).find((x) => x.id === id);
      if (!p) throw new ApiError("Project not found in this workspace.", 404);
      p.status = p.status === "archived" ? "active" : "archived";
      p.updatedAt = new Date().toISOString();
      log(db, ctx, { type: "project.archived", projectId: id, message: `${p.status === "archived" ? "archived" : "restored"} project "${p.name}"` });
      save();
      return withStats(db, p);
    }),

  remove: (ctx: Ctx, id: string): Promise<{ id: string }> =>
    simulate((db) => {
      guard(ctx, "project.delete");
      const p = db.projects.find((x) => x.id === id && x.orgId === ctx.orgId);
      if (!p) throw new ApiError("Project not found in this workspace.", 404);
      db.projects = db.projects.filter((x) => x.id !== id);
      db.tasks = db.tasks.filter((t) => t.projectId !== id);
      db.activity = db.activity.filter((a) => a.projectId !== id);
      log(db, ctx, { type: "project.updated", message: `deleted project "${p.name}"` });
      save();
      return { id };
    }),
};
