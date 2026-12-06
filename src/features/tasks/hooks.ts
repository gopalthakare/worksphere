"use client";

import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { taskService } from "@/services/task.service";
import { useCtx } from "@/store/session";
import type { Paginated, Task, TaskStatus } from "@/types";
import type { TaskFilters, TaskInput, TaskPatch } from "@/types/filters";
import { applyMove } from "./board-utils";

export function useTasks(filters: TaskFilters = {}) {
  const ctx = useCtx();
  return useQuery({ queryKey: ["tasks", ctx.orgId, ctx.userId, ctx.role, filters], queryFn: () => taskService.list(ctx, filters), placeholderData: keepPreviousData });
}

export function useTask(id: string | null) {
  const ctx = useCtx();
  return useQuery({
    queryKey: ["task", ctx.orgId, ctx.userId, ctx.role, id], queryFn: () => taskService.get(ctx, id!), enabled: !!id,
    refetchInterval: id ? 6000 : false, // lets an open panel notice edits made elsewhere
  });
}

export function useTaskMutations() {
  const ctx = useCtx();
  const qc = useQueryClient();
  const refresh = () => Promise.all([
    qc.invalidateQueries({ queryKey: ["tasks"] }), qc.invalidateQueries({ queryKey: ["task"] }),
    qc.invalidateQueries({ queryKey: ["projects"] }), qc.invalidateQueries({ queryKey: ["project"] }),
    qc.invalidateQueries({ queryKey: ["activity"] }), qc.invalidateQueries({ queryKey: ["notifications"] }),
  ]);

  return {
    create: useMutation({ mutationFn: (v: TaskInput) => taskService.create(ctx, v), onSuccess: refresh }),
    update: useMutation({ mutationFn: (v: { id: string; patch: TaskPatch; baseVersion: number }) => taskService.update(ctx, v.id, v.patch, v.baseVersion), onSuccess: refresh }),
    remove: useMutation({ mutationFn: (id: string) => taskService.remove(ctx, id), onSuccess: refresh }),
    comment: useMutation({ mutationFn: (v: { id: string; body: string; parentId: string | null }) => taskService.addComment(ctx, v.id, v.body, v.parentId), onSuccess: refresh }),
    simulateRemote: useMutation({ mutationFn: (id: string) => taskService.simulateRemoteEdit(ctx, id), onSuccess: refresh }),
    /** Optimistic drag-and-drop move with rollback when the server rejects it (including version conflicts). */
    move: useMutation({
      mutationFn: (v: { task: Task; status: TaskStatus; index: number }) => taskService.move(ctx, v.task.id, v.status, v.index, v.task.version),
      onMutate: async (v) => {
        await qc.cancelQueries({ queryKey: ["tasks"] });
        const snapshots = qc.getQueriesData<Paginated<Task>>({ queryKey: ["tasks"] });
        snapshots.forEach(([key, data]) => data && qc.setQueryData<Paginated<Task>>(key, { ...data, items: applyMove(data.items, v.task.id, v.status, v.index) }));
        return { snapshots };
      },
      onError: (_e, _v, c) => c?.snapshots.forEach(([key, data]) => qc.setQueryData(key, data)),
      onSettled: refresh,
    }),
  };
}
