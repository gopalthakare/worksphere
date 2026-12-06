"use client";

import { useQuery } from "@tanstack/react-query";
import { activityService } from "@/services/workspace.service";
import { useCtx } from "@/store/session";

export function useActivity(params: { projectId?: string; taskId?: string; limit?: number; securityOnly?: boolean } = {}) {
  const ctx = useCtx();
  return useQuery({ queryKey: ["activity", ctx.orgId, ctx.userId, ctx.role, params], queryFn: () => activityService.list(ctx, params) });
}
