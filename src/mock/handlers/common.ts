import { STORAGE_KEYS } from "@/lib/constants";
import { can, type Action } from "@/lib/permissions";
import { sleep, uid } from "@/lib/utils";
import { ApiError, type ActivityEvent, type Ctx, type Project, type ProjectStats, type Task } from "@/types";
import { getDb, persist } from "../db";
import type { DB } from "../data/seed";

const clone = <T,>(v: T): T => JSON.parse(JSON.stringify(v)) as T;

/** Adds latency and optional failure injection, then returns a detached copy of the result. */
export async function simulate<T>(fn: (db: DB) => T): Promise<T> {
  if (process.env.NODE_ENV !== "test") await sleep(110 + Math.random() * 170);
  if (typeof window !== "undefined" && window.localStorage.getItem(STORAGE_KEYS.failApi) === "1") {
    throw new ApiError("Simulated server error: the demo failure switch is on.", 503);
  }
  return clone(fn(getDb()));
}

export function guard(ctx: Ctx, action: Action, opts?: Parameters<typeof can>[2]) {
  if (!can(ctx.role, action, { userId: ctx.userId, ...opts })) throw new ApiError("Your role is not allowed to do this.", 403);
}

export function visibleProjects(db: DB, ctx: Ctx): Project[] {
  const all = db.projects.filter((p) => p.orgId === ctx.orgId);
  if (ctx.role === "project_manager") return all.filter((p) => p.ownerId === ctx.userId || p.memberIds.includes(ctx.userId));
  if (ctx.role === "team_member") return all.filter((p) => p.memberIds.includes(ctx.userId));
  return all;
}

export function statsFor(tasks: Task[]): ProjectStats {
  const done = tasks.filter((t) => t.status === "done").length;
  const now = new Date(); now.setHours(0, 0, 0, 0);
  const overdue = tasks.filter((t) => t.status !== "done" && t.dueDate && new Date(t.dueDate) < now).length;
  return { total: tasks.length, done, overdue, progress: tasks.length ? Math.round((done / tasks.length) * 100) : 0 };
}

export function log(db: DB, ctx: Ctx, e: Pick<ActivityEvent, "type" | "message"> & Partial<ActivityEvent>) {
  db.activity.unshift({ id: uid("act"), orgId: ctx.orgId, actorId: ctx.userId, createdAt: new Date().toISOString(), ...e });
}

export function notify(db: DB, orgId: string, userId: string, n: { category: "assignment" | "mention" | "project"; title: string; body: string; href?: string }) {
  db.notifications.unshift({ id: uid("ntf"), orgId, userId, read: false, createdAt: new Date().toISOString(), ...n });
}

export const save = persist;

export function paginate<T>(rows: T[], page = 1, pageSize = 10) {
  const start = (page - 1) * pageSize;
  return { items: rows.slice(start, start + pageSize), total: rows.length, page, pageSize };
}
