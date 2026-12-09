import { tasksApi } from "@/mock/handlers/tasks";
import type { Ctx, Paginated, Task, TaskStatus } from "@/types";
import type { TaskFilters, TaskInput, TaskPatch } from "@/types/filters";
import { api } from "./api/client";
import { apiConfig } from "./api/config";
import { endpoints } from "./api/endpoints";

export const taskService = {
  async list(ctx: Ctx, filters: TaskFilters = {}): Promise<Paginated<Task>> {
    if (apiConfig.useMock) return tasksApi.list(ctx, filters);
    return (await api.get<Paginated<Task>>(endpoints.tasks.list(ctx.orgId), { params: filters })).data;
  },
  async get(ctx: Ctx, id: string): Promise<Task> {
    if (apiConfig.useMock) return tasksApi.get(ctx, id);
    return (await api.get<Task>(endpoints.tasks.detail(ctx.orgId, id))).data;
  },
  async create(ctx: Ctx, input: TaskInput): Promise<Task> {
    if (apiConfig.useMock) return tasksApi.create(ctx, input);
    return (await api.post<Task>(endpoints.tasks.list(ctx.orgId), input)).data;
  },
  /** `baseVersion` drives optimistic concurrency; a stale value yields a ConflictError (HTTP 409). */
  async update(ctx: Ctx, id: string, patch: TaskPatch, baseVersion: number): Promise<Task> {
    if (apiConfig.useMock) return tasksApi.update(ctx, id, patch, baseVersion);
    return (await api.patch<Task>(endpoints.tasks.detail(ctx.orgId, id), patch, { headers: { "If-Match": String(baseVersion) } })).data;
  },
  async move(ctx: Ctx, id: string, status: TaskStatus, index: number, baseVersion: number): Promise<Task> {
    if (apiConfig.useMock) return tasksApi.move(ctx, id, status, index, baseVersion);
    return (await api.post<Task>(endpoints.tasks.move(ctx.orgId, id), { status, index }, { headers: { "If-Match": String(baseVersion) } })).data;
  },
  async remove(ctx: Ctx, id: string): Promise<{ id: string }> {
    if (apiConfig.useMock) return tasksApi.remove(ctx, id);
    await api.delete(endpoints.tasks.detail(ctx.orgId, id));
    return { id };
  },
  async addComment(ctx: Ctx, id: string, body: string, parentId: string | null): Promise<Task> {
    if (apiConfig.useMock) return tasksApi.addComment(ctx, id, body, parentId);
    return (await api.post<Task>(endpoints.tasks.comments(ctx.orgId, id), { body, parentId })).data;
  },
  /** Local conflict-test helper; this is not part of the production API contract. */
  async simulateRemoteEdit(ctx: Ctx, id: string): Promise<Task> {
    return tasksApi.simulateRemoteEdit(ctx, id);
  },
};
