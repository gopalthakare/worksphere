import { projectsApi } from "@/mock/handlers/projects";
import type { Ctx, Paginated, ProjectWithStats } from "@/types";
import type { ProjectFilters, ProjectInput } from "@/types/filters";
import { api } from "./api/client";
import { apiConfig } from "./api/config";
import { endpoints } from "./api/endpoints";

const real = { list: endpoints.projects.list, detail: endpoints.projects.detail };

export const projectService = {
  async list(ctx: Ctx, filters: ProjectFilters = {}): Promise<Paginated<ProjectWithStats>> {
    if (apiConfig.useMock) return projectsApi.list(ctx, filters);
    return (await api.get<Paginated<ProjectWithStats>>(real.list(ctx.orgId), { params: filters })).data;
  },
  async get(ctx: Ctx, id: string): Promise<ProjectWithStats> {
    if (apiConfig.useMock) return projectsApi.get(ctx, id);
    return (await api.get<ProjectWithStats>(real.detail(ctx.orgId, id))).data;
  },
  async create(ctx: Ctx, input: ProjectInput): Promise<ProjectWithStats> {
    if (apiConfig.useMock) return projectsApi.create(ctx, input);
    return (await api.post<ProjectWithStats>(real.list(ctx.orgId), input)).data;
  },
  async update(ctx: Ctx, id: string, input: Partial<ProjectInput>): Promise<ProjectWithStats> {
    if (apiConfig.useMock) return projectsApi.update(ctx, id, input);
    return (await api.patch<ProjectWithStats>(real.detail(ctx.orgId, id), input)).data;
  },
  async archive(ctx: Ctx, id: string): Promise<ProjectWithStats> {
    if (apiConfig.useMock) return projectsApi.archive(ctx, id);
    return (await api.post<ProjectWithStats>(endpoints.projects.archive(ctx.orgId, id))).data;
  },
  async remove(ctx: Ctx, id: string): Promise<{ id: string }> {
    if (apiConfig.useMock) return projectsApi.remove(ctx, id);
    await api.delete(real.detail(ctx.orgId, id));
    return { id };
  },
};
