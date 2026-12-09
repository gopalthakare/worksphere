"use client";

import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState, type ReactNode } from "react";
import { NavList, Sidebar, WorkspaceSwitcher } from "@/components/navigation/sidebar";
import { Logo } from "@/components/forms/auth-shell";
import { Skeleton } from "@/components/ui/misc";
import { STORAGE_KEYS } from "@/lib/constants";
import { canAccessRoute } from "@/lib/permissions";
import { useSession } from "@/store/session";
import { AccessDenied } from "./access-denied";
import { Topbar } from "./topbar";

/** Client-side navigation guard. The Express API independently enforces all protected operations. */
export function AppShell({ children }: { children: ReactNode }) {
  const { status, role } = useSession();
  const router = useRouter();
  const pathname = usePathname();
  const [collapsed, setCollapsed] = useState(false);
  const [drawer, setDrawer] = useState(false);

  useEffect(() => { setCollapsed(window.localStorage.getItem(STORAGE_KEYS.sidebar) === "1"); }, []);
  useEffect(() => { if (status === "anonymous") router.replace(`/login?next=${encodeURIComponent(pathname)}`); }, [status, router, pathname]);
  useEffect(() => { setDrawer(false); }, [pathname]);

  if (status !== "authenticated" || !role) {
    return (
      <div className="grid min-h-screen place-items-center" aria-busy="true" aria-label="Loading workspace">
        <div className="w-64 space-y-3"><Skeleton className="h-6 w-32" /><Skeleton /><Skeleton className="w-2/3" /></div>
      </div>
    );
  }

  const toggle = () => setCollapsed((c) => { window.localStorage.setItem(STORAGE_KEYS.sidebar, c ? "0" : "1"); return !c; });

  return (
    <div className="flex h-screen overflow-hidden">
      <a href="#main" className="sr-only z-[80] rounded bg-surface px-3 py-2 focus:not-sr-only focus:fixed focus:left-3 focus:top-3">Skip to content</a>
      <Sidebar collapsed={collapsed} onToggle={toggle} />
      {drawer && (
        <div className="fixed inset-0 z-50 md:hidden">
          <div className="absolute inset-0 bg-black/40" onClick={() => setDrawer(false)} aria-hidden />
          <aside role="dialog" aria-modal="true" aria-label="Navigation" className="slide-in absolute inset-y-0 left-0 flex w-64 flex-col bg-surface shadow-pop"
            onKeyDown={(e) => e.key === "Escape" && setDrawer(false)}>
            <div className="flex h-14 items-center px-3"><Logo /></div>
            <div className="px-2"><WorkspaceSwitcher /></div>
            <NavList role={role} onNavigate={() => setDrawer(false)} />
          </aside>
        </div>
      )}
      <div className="flex min-w-0 flex-1 flex-col">
        <Topbar onMenu={() => setDrawer(true)} />
        <main id="main" className="min-h-0 flex-1 overflow-y-auto">
          <div className="mx-auto flex min-h-full w-full max-w-[1280px] flex-col px-4 py-6 sm:px-6">
            <div className="flex-1">
              {canAccessRoute(role, pathname) ? children : <AccessDenied />}
            </div>
          </div>
        </main>
      </div>
    </div>
  );
}
