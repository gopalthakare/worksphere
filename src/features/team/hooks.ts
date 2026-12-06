"use client";

import { useQuery } from "@tanstack/react-query";
import { teamService } from "@/services/workspace.service";
import { useCtx } from "@/store/session";

export function useTeam() {
  const ctx = useCtx();
  return useQuery({ queryKey: ["team", ctx.orgId], queryFn: () => teamService.list(ctx) });
}

/** id → user lookup for rendering names and avatars. */
export function useMemberMap() {
  const q = useTeam();
  const map = new Map((q.data ?? []).map((m) => [m.id, m]));
  return { ...q, map, members: q.data ?? [] };
}
