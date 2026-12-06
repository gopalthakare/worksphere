"use client";

import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { projectService } from "@/services/project.service";
import { useCtx } from "@/store/session";
import type { ProjectFilters, ProjectInput } from "@/types/filters";

export function useProjects(filters: ProjectFilters = {}) {
  const ctx = useCtx();
  return useQuery({ queryKey: ["projects", ctx.orgId, ctx.userId, ctx.role, filters], queryFn: () => projectService.list(ctx, filters), placeholderData: keepPreviousData });
}

export function useProject(id: string) {
  const ctx = useCtx();
  return useQuery({ queryKey: ["project", ctx.orgId, ctx.userId, ctx.role, id], queryFn: () => projectService.get(ctx, id) });
}

export function useProjectMutations() {
  const ctx = useCtx();
  const qc = useQueryClient();
  const refresh = () => Promise.all([qc.invalidateQueries({ queryKey: ["projects"] }), qc.invalidateQueries({ queryKey: ["project"] }), qc.invalidateQueries({ queryKey: ["activity"] })]);
  return {
    create: useMutation({ mutationFn: (v: ProjectInput) => projectService.create(ctx, v), onSuccess: refresh }),
    update: useMutation({ mutationFn: ({ id, ...v }: Partial<ProjectInput> & { id: string }) => projectService.update(ctx, id, v), onSuccess: refresh }),
    archive: useMutation({ mutationFn: (id: string) => projectService.archive(ctx, id), onSuccess: refresh }),
    remove: useMutation({ mutationFn: (id: string) => projectService.remove(ctx, id), onSuccess: async () => { await refresh(); await qc.invalidateQueries({ queryKey: ["tasks"] }); } }),
  };
}
