"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { notificationService } from "@/services/workspace.service";
import { useCtx } from "@/store/session";

export function useNotifications() {
  const ctx = useCtx();
  const qc = useQueryClient();
  const key = ["notifications", ctx.orgId, ctx.userId];
  const query = useQuery({ queryKey: key, queryFn: () => notificationService.list(ctx), refetchInterval: 15_000 /* swap for SSE/WebSocket later */ });
  const invalidate = () => qc.invalidateQueries({ queryKey: ["notifications"] });
  const markRead = useMutation({ mutationFn: (id: string) => notificationService.markRead(ctx, id), onSuccess: invalidate });
  const markAll = useMutation({ mutationFn: () => notificationService.markAllRead(ctx), onSuccess: invalidate });
  return { ...query, unread: (query.data ?? []).filter((n) => !n.read).length, markRead, markAll };
}
