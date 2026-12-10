"use client";

import { AtSign, Bell, CalendarClock, FolderKanban, Inbox, UserPlus, Workflow } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Popover } from "@/components/ui/popover";
import { useNotifications } from "@/features/notifications/hooks";
import { cn, relativeTime } from "@/lib/utils";
import type { NotificationCategory } from "@/types";

const ICON: Record<NotificationCategory, typeof Bell> = { assignment: UserPlus, mention: AtSign, deadline: CalendarClock, project: FolderKanban, invitation: Inbox, workflow: Workflow };
const FILTERS: { value: "all" | NotificationCategory; label: string }[] = [
  { value: "all", label: "All" }, { value: "assignment", label: "Assigned" }, { value: "mention", label: "Mentions" }, { value: "deadline", label: "Deadlines" }, { value: "project", label: "Projects" }, { value: "workflow", label: "Automations" },
];

export function NotificationCenter() {
  const router = useRouter();
  const { data = [], unread, markRead, markAll, isError, refetch } = useNotifications();
  const [filter, setFilter] = useState<"all" | NotificationCategory>("all");
  const rows = data.filter((n) => filter === "all" || n.category === filter);

  return (
    <Popover label="Notifications" align="right" panelClassName="w-[min(24rem,calc(100vw-1.5rem))] p-0" trigger={({ toggle, props }) => (
      <Button variant="ghost" size="icon" onClick={toggle} {...props} aria-label={unread ? `Notifications, ${unread} unread` : "Notifications"} className="relative">
        <Bell className="size-4" />
        {unread > 0 && <span className="absolute right-1 top-1 grid min-w-4 place-items-center rounded-full bg-danger px-1 text-[10px] font-semibold leading-4 text-white">{unread}</span>}
      </Button>
    )}>
      {(close) => (
        <div>
          <div className="flex items-center justify-between border-b border-line px-3 py-2">
            <p className="text-sm font-semibold">Notifications</p>
            <Button variant="ghost" size="sm" disabled={!unread} loading={markAll.isPending} onClick={() => markAll.mutate()}>Mark all as read</Button>
          </div>
          <div className="flex gap-1 overflow-x-auto border-b border-line px-2 py-1.5" role="group" aria-label="Filter notifications">
            {FILTERS.map((f) => (
              <button key={f.value} onClick={() => setFilter(f.value)} aria-pressed={filter === f.value} className={cn("rounded-full px-2.5 py-0.5 text-xs", filter === f.value ? "bg-ink text-bg" : "text-ink-2 hover:bg-surface-2")}>{f.label}</button>
            ))}
          </div>
          <ul className="max-h-96 overflow-y-auto">
            {isError && <li className="p-4 text-sm text-danger">Couldn’t load notifications. <button className="underline" onClick={() => refetch()}>Retry</button></li>}
            {!isError && !rows.length && <li className="p-6 text-center text-sm text-ink-3">You’re all caught up.</li>}
            {rows.map((n) => {
              const Icon = ICON[n.category];
              return (
                <li key={n.id}>
                  <button onClick={() => { if (!n.read) markRead.mutate(n.id); if (n.href) { router.push(n.href); close(); } }} className="flex w-full gap-3 px-3 py-2.5 text-left hover:bg-surface-2">
                    <span className={cn("mt-0.5 grid size-7 shrink-0 place-items-center rounded-full", n.read ? "bg-surface-2 text-ink-3" : "bg-accent-soft text-accent")}><Icon className="size-3.5" aria-hidden /></span>
                    <span className="min-w-0 flex-1">
                      <span className={cn("block text-sm", !n.read && "font-medium")}>{n.title}</span>
                      <span className="block text-[13px] text-ink-2">{n.body}</span>
                      <span className="text-xs text-ink-3">{relativeTime(n.createdAt)}</span>
                    </span>
                    {!n.read && <span className="mt-2 size-2 shrink-0 rounded-full bg-accent" aria-label="Unread" />}
                  </button>
                </li>
              );
            })}
          </ul>
        </div>
      )}
    </Popover>
  );
}
