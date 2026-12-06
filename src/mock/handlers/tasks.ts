import { PRIORITIES, PRIORITY_RANK, STATUS_LABEL } from "@/lib/constants";
import { uid } from "@/lib/utils";
import { ApiError, ConflictError, type Comment, type Ctx, type Paginated, type Task, type TaskStatus } from "@/types";
import type { TaskFilters, TaskInput, TaskPatch } from "@/types/filters";
import type { DB } from "../data/seed";
import { guard, log, notify, paginate, save, simulate, visibleProjects } from "./common";

const visibleTasks = (db: DB, ctx: Ctx) => {
  const ids = new Set(visibleProjects(db, ctx).map((p) => p.id));
  return db.tasks.filter((t) => t.orgId === ctx.orgId && ids.has(t.projectId));
};

function find(db: DB, ctx: Ctx, id: string) {
  const t = visibleTasks(db, ctx).find((x) => x.id === id);
  if (!t) throw new ApiError("Task not found in this workspace.", 404);
  return t;
}
const nextPosition = (db: DB, projectId: string, status: TaskStatus) =>
  Math.max(0, ...db.tasks.filter((t) => t.projectId === projectId && t.status === status).map((t) => t.position)) + 1000;

function notifyAssignment(db: DB, ctx: Ctx, t: Task) {
  if (t.assigneeId && t.assigneeId !== ctx.userId) {
    notify(db, ctx.orgId, t.assigneeId, { category: "assignment", title: "New assignment", body: `${t.key} “${t.title}” was assigned to you.`, href: `/tasks?task=${t.id}` });
  }
}

export const tasksApi = {
  list: (ctx: Ctx, f: TaskFilters = {}): Promise<Paginated<Task>> =>
    simulate((db) => {
      let rows = visibleTasks(db, ctx);
      if (f.projectId) rows = rows.filter((t) => t.projectId === f.projectId);
      if (f.status && f.status !== "all") rows = rows.filter((t) => t.status === f.status);
      if (f.priority && f.priority !== "all") rows = rows.filter((t) => t.priority === f.priority);
      if (f.assigneeId === "unassigned") rows = rows.filter((t) => !t.assigneeId);
      else if (f.assigneeId && f.assigneeId !== "all") rows = rows.filter((t) => t.assigneeId === f.assigneeId);
      const q = f.q?.trim().toLowerCase();
      if (q) rows = rows.filter((t) => `${t.key} ${t.title} ${t.labels.join(" ")}`.toLowerCase().includes(q));
      const dir = f.dir === "desc" ? -1 : 1;
      const key = f.sort ?? "position";
      rows = [...rows].sort((a, b) => {
        const v = key === "title" ? a.title.localeCompare(b.title)
          : key === "priority" ? PRIORITY_RANK[a.priority] - PRIORITY_RANK[b.priority]
          : key === "dueDate" ? (a.dueDate ?? "9999").localeCompare(b.dueDate ?? "9999")
          : key === "updatedAt" ? a.updatedAt.localeCompare(b.updatedAt)
          : a.position - b.position;
        return v * dir;
      });
      return paginate(rows, f.page, f.pageSize ?? 500);
    }),

  get: (ctx: Ctx, id: string): Promise<Task> => simulate((db) => find(db, ctx, id)),

  create: (ctx: Ctx, input: TaskInput): Promise<Task> =>
    simulate((db) => {
      guard(ctx, "task.create");
      const project = visibleProjects(db, ctx).find((p) => p.id === input.projectId);
      if (!project) throw new ApiError("Choose a project from this workspace.", 422);
      const prefix = db.orgs.find((o) => o.id === ctx.orgId)!.slug.slice(0, 2).toUpperCase();
      const n = (db.counters[ctx.orgId] = (db.counters[ctx.orgId] ?? 100) + 1);
      const now = new Date().toISOString();
      const t: Task = {
        id: uid("tsk"), key: `${prefix}-${n}`, orgId: ctx.orgId, ...input, reporterId: ctx.userId, subtasks: [], comments: [],
        position: nextPosition(db, input.projectId, input.status), version: 1, createdAt: now, updatedAt: now,
      };
      db.tasks.push(t);
      project.updatedAt = now;
      log(db, ctx, { type: "task.created", projectId: t.projectId, taskId: t.id, message: `created ${t.key} “${t.title}”` });
      notifyAssignment(db, ctx, t);
      save();
      return t;
    }),

  /** Optimistic concurrency: `baseVersion` must equal the stored version or a ConflictError is thrown. */
  update: (ctx: Ctx, id: string, patch: TaskPatch, baseVersion: number): Promise<Task> =>
    simulate((db) => {
      const t = find(db, ctx, id);
      guard(ctx, "task.edit", { task: t });
      if (t.version !== baseVersion) throw new ConflictError(t);
      const prev = { ...t };
      Object.assign(t, patch);
      if (patch.status && patch.status !== prev.status) t.position = nextPosition(db, t.projectId, patch.status);
      t.version += 1;
      t.updatedAt = new Date().toISOString();
      if (patch.status && patch.status !== prev.status) log(db, ctx, { type: "task.moved", projectId: t.projectId, taskId: t.id, message: `moved ${t.key} from ${STATUS_LABEL[prev.status]} to ${STATUS_LABEL[t.status]}` });
      if (patch.assigneeId !== undefined && patch.assigneeId !== prev.assigneeId) {
        log(db, ctx, { type: "task.assigned", projectId: t.projectId, taskId: t.id, message: `changed assignee of ${t.key}` });
        notifyAssignment(db, ctx, t);
      }
      log(db, ctx, { type: "task.updated", projectId: t.projectId, taskId: t.id, message: `updated ${t.key} “${t.title}”` });
      save();
      return t;
    }),

  move: (ctx: Ctx, id: string, status: TaskStatus, index: number, baseVersion: number): Promise<Task> =>
    simulate((db) => {
      const t = find(db, ctx, id);
      guard(ctx, "task.move", { task: t });
      if (t.version !== baseVersion) throw new ConflictError(t);
      const from = t.status;
      const column = db.tasks.filter((x) => x.projectId === t.projectId && x.status === status && x.id !== t.id).sort((a, b) => a.position - b.position);
      column.splice(Math.max(0, Math.min(index, column.length)), 0, t);
      t.status = status;
      column.forEach((x, i) => { x.position = (i + 1) * 1000; });
      t.version += 1;
      t.updatedAt = new Date().toISOString();
      if (from !== status) log(db, ctx, { type: "task.moved", projectId: t.projectId, taskId: t.id, message: `moved ${t.key} from ${STATUS_LABEL[from]} to ${STATUS_LABEL[status]}` });
      save();
      return t;
    }),

  remove: (ctx: Ctx, id: string): Promise<{ id: string }> =>
    simulate((db) => {
      const t = find(db, ctx, id);
      guard(ctx, "task.delete");
      db.tasks = db.tasks.filter((x) => x.id !== id);
      log(db, ctx, { type: "task.updated", projectId: t.projectId, message: `deleted ${t.key} “${t.title}”` });
      save();
      return { id };
    }),

  addComment: (ctx: Ctx, id: string, body: string, parentId: string | null): Promise<Task> =>
    simulate((db) => {
      const t = find(db, ctx, id);
      guard(ctx, "comment.create");
      const members = db.users.filter((u) => db.orgs.find((o) => o.id === ctx.orgId)?.memberIds.includes(u.id));
      const mentions = members.filter((u) => body.includes(`@${u.name.split(" ")[0]}`)).map((u) => u.id);
      const c: Comment = { id: uid("cmt"), authorId: ctx.userId, body, createdAt: new Date().toISOString(), parentId, mentions };
      t.comments.push(c);
      mentions.filter((m) => m !== ctx.userId).forEach((m) => notify(db, ctx.orgId, m, { category: "assignment", title: "You were mentioned", body: `${db.users.find((u) => u.id === ctx.userId)?.name} mentioned you on ${t.key}.`, href: `/tasks?task=${t.id}` }));
      log(db, ctx, { type: "task.commented", projectId: t.projectId, taskId: t.id, message: `commented on ${t.key}` });
      save();
      return t;
    }),

  /** Demo helper: pretend a colleague edited the task in another tab. */
  simulateRemoteEdit: (ctx: Ctx, id: string): Promise<Task> =>
    simulate((db) => {
      const t = find(db, ctx, id);
      const other = db.users.find((u) => u.id !== ctx.userId && db.projects.find((p) => p.id === t.projectId)?.memberIds.includes(u.id)) ?? db.users[0]!;
      const order = PRIORITIES.map((p) => p.value);
      t.priority = order[(order.indexOf(t.priority) + 1) % order.length]!;
      t.dueDate = new Date((t.dueDate ? new Date(t.dueDate) : new Date()).getTime() + 3 * 86_400_000).toISOString();
      t.version += 1;
      t.updatedAt = new Date().toISOString();
      log(db, { ...ctx, userId: other.id }, { type: "task.updated", projectId: t.projectId, taskId: t.id, message: `updated ${t.key} “${t.title}” (simulated remote edit)` });
      save();
      return t;
    }),
};
