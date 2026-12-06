"use client";

import { Building2, Check, ChevronsUpDown, PanelLeftClose, PanelLeftOpen } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Logo } from "@/components/forms/auth-shell";
import { MenuItem, Popover } from "@/components/ui/popover";
import { navForRole } from "@/config/navigation";
import { useQuery } from "@tanstack/react-query";
import { cn } from "@/lib/utils";
import { orgService } from "@/services/workspace.service";
import { useSession } from "@/store/session";
import type { Role } from "@/types";

export function WorkspaceSwitcher({ collapsed }: { collapsed?: boolean }) {
  const { actor, orgId, switchOrg } = useSession();
  const { data: orgs = [] } = useQuery({ queryKey: ["orgs", actor?.id], queryFn: () => orgService.list(actor!.id), enabled: !!actor });
  const current = orgs.find((o) => o.id === orgId);
  return (
    <Popover label="Workspaces" panelClassName="w-64" trigger={({ toggle, props }) => (
      <button onClick={toggle} {...props} aria-label={`Workspace: ${current?.name ?? "loading"}. Switch workspace`} className="flex w-full items-center gap-2 rounded-md border border-line bg-surface px-2 py-1.5 text-left hover:bg-surface-2">
        <span className="grid size-6 shrink-0 place-items-center rounded bg-accent-soft text-accent"><Building2 className="size-3.5" aria-hidden /></span>
        {!collapsed && <><span className="min-w-0 flex-1 truncate text-sm font-medium">{current?.name ?? "…"}</span><ChevronsUpDown className="size-3.5 text-ink-3" aria-hidden /></>}
      </button>
    )}>
      {(close) => (
        <div>
          <p className="px-2.5 py-1.5 text-xs text-ink-3">Workspaces</p>
          {orgs.map((o) => (
            <MenuItem key={o.id} onClick={() => { void switchOrg(o.id).catch((error: unknown) => { const message = error instanceof Error ? error.message : "Could not switch workspace."; window.alert(message); }); close(); }}>
              <span className="min-w-0 flex-1 truncate">{o.name}<span className="ml-2 text-xs text-ink-3">{o.plan}</span></span>
              {o.id === orgId && <Check className="size-4 text-accent" aria-label="Current workspace" />}
            </MenuItem>
          ))}
        </div>
      )}
    </Popover>
  );
}

export function NavList({ role, collapsed, onNavigate }: { role: Role; collapsed?: boolean; onNavigate?: () => void }) {
  const pathname = usePathname();
  return (
    <nav aria-label="Primary" className="flex-1 space-y-5 overflow-y-auto px-2 py-3">
      {navForRole(role).map((section) => (
        <div key={section.title}>
          {!collapsed && <p className="px-2.5 pb-1 text-xs font-medium text-ink-3">{section.title}</p>}
          <ul className="space-y-0.5">
            {section.items.map((item) => {
              const Icon = item.icon;
              const active = pathname === item.href || pathname.startsWith(`${item.href}/`);
              const base = "flex items-center gap-2.5 rounded-md px-2.5 py-1.5 text-sm";
              return (
                <li key={item.href}>
                  {item.status === "ready" ? (
                    <Link href={item.href} onClick={onNavigate} aria-current={active ? "page" : undefined} title={collapsed ? item.label : undefined}
                      className={cn(base, active ? "bg-accent-soft font-medium text-accent" : "text-ink-2 hover:bg-surface-2 hover:text-ink")}>
                      <Icon className="size-4 shrink-0" aria-hidden />{!collapsed && item.label}
                    </Link>
                  ) : (
                    <span aria-disabled="true" title={`${item.label} — planned for the next delivery pass`} className={cn(base, "cursor-not-allowed text-ink-3/70")}>
                      <Icon className="size-4 shrink-0" aria-hidden />
                      {!collapsed && <><span className="flex-1">{item.label}</span><span className="rounded bg-surface-2 px-1.5 text-[11px]">Soon</span></>}
                    </span>
                  )}
                </li>
              );
            })}
          </ul>
        </div>
      ))}
    </nav>
  );
}

export function Sidebar({ collapsed, onToggle }: { collapsed: boolean; onToggle: () => void }) {
  const { role } = useSession();
  return (
    <aside className={cn("hidden shrink-0 flex-col border-r border-line bg-surface transition-[width] duration-200 md:flex", collapsed ? "w-[60px]" : "w-60")}>
      <div className="flex h-14 items-center justify-between px-3">{collapsed ? <span className="mx-auto"><Logo className="[&>span:last-child]:hidden" /></span> : <Logo />}</div>
      <div className="px-2"><WorkspaceSwitcher collapsed={collapsed} /></div>
      {role && <NavList role={role} collapsed={collapsed} />}
      <button onClick={onToggle} aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"} className="m-2 flex items-center gap-2 rounded-md px-2.5 py-1.5 text-sm text-ink-3 hover:bg-surface-2 hover:text-ink">
        {collapsed ? <PanelLeftOpen className="size-4" /> : <><PanelLeftClose className="size-4" />Collapse</>}
      </button>
    </aside>
  );
}
