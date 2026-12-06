"use client";

import { useQueryClient } from "@tanstack/react-query";
import { LogOut, Menu, Moon, ServerCrash, Sun, Timer } from "lucide-react";
import { useState } from "react";
import { Breadcrumbs } from "@/components/navigation/breadcrumbs";
import { GlobalSearch } from "@/components/navigation/global-search";
import { NotificationCenter } from "@/components/navigation/notification-center";
import { Avatar } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { Select } from "@/components/ui/form";
import { MenuItem, Popover } from "@/components/ui/popover";
import { ROLE_LABELS, ROLES, STORAGE_KEYS } from "@/lib/constants";
import { useTheme } from "@/hooks/use-theme";
import { useSession } from "@/store/session";
import type { Role } from "@/types";
import { apiConfig } from "@/services/api/config";

export function Topbar({ onMenu }: { onMenu: () => void }) {
  const { actor, role, switchRole, signOut, expire } = useSession();
  const { theme, toggle } = useTheme();
  const qc = useQueryClient();
  const [fail, setFail] = useState(() => typeof window !== "undefined" && window.localStorage.getItem(STORAGE_KEYS.failApi) === "1");

  const toggleFail = () => {
    const next = !fail;
    window.localStorage.setItem(STORAGE_KEYS.failApi, next ? "1" : "0");
    setFail(next);
    qc.invalidateQueries();
  };

  return (
    <header className="flex h-14 shrink-0 items-center gap-3 border-b border-line bg-surface px-3 sm:px-5">
      <Button variant="ghost" size="icon" className="md:hidden" aria-label="Open navigation" onClick={onMenu}><Menu className="size-4" /></Button>
      <div className="hidden min-w-0 flex-1 lg:block"><Breadcrumbs /></div>
      <div className="flex flex-1 justify-center lg:flex-none"><GlobalSearch /></div>
      <div className="ml-auto flex items-center gap-1.5">
        {apiConfig.useMock && <label className="hidden items-center gap-2 text-[13px] text-ink-3 xl:flex">
          Demo role
          <Select aria-label="Demo role" value={role ?? ""} onChange={(e) => switchRole(e.target.value as Role)} className="h-8 w-48 text-[13px]">
            {ROLES.map((r) => <option key={r} value={r}>{ROLE_LABELS[r]}</option>)}
          </Select>
        </label>}
        <NotificationCenter />
        <Popover label="Account menu" align="right" panelClassName="w-64" trigger={({ toggle: t, props }) => (
          <button onClick={t} {...props} aria-label="Account menu" className="rounded-full">{actor && <Avatar name={actor.name} hue={actor.hue} size={30} />}</button>
        )}>
          {(close) => (
            <div>
              <div className="border-b border-line px-2.5 py-2">
                <p className="text-sm font-medium">{actor?.name}</p>
                <p className="text-[13px] text-ink-3">{actor?.email}</p>
                <p className="mt-1 text-xs text-accent">{role && ROLE_LABELS[role]}</p>
              </div>
              {apiConfig.useMock && <div className="p-1 xl:hidden">
                <Select aria-label="Demo role (menu)" value={role ?? ""} onChange={(e) => { switchRole(e.target.value as Role); close(); }} className="h-8 text-[13px]">
                  {ROLES.map((r) => <option key={r} value={r}>{ROLE_LABELS[r]}</option>)}
                </Select>
              </div>}
              <MenuItem onClick={toggle}>{theme === "dark" ? <Sun className="size-4" /> : <Moon className="size-4" />}{theme === "dark" ? "Light mode" : "Dark mode"}</MenuItem>
              {apiConfig.useMock && <>
                <MenuItem onClick={toggleFail}><ServerCrash className="size-4" />{fail ? "Stop simulating API failures" : "Simulate API failures"}</MenuItem>
                <MenuItem onClick={() => { close(); expire(); }}><Timer className="size-4" />Simulate session expiry</MenuItem>
              </>}
              <MenuItem onClick={() => { close(); void signOut(); }}><LogOut className="size-4" />Sign out</MenuItem>
            </div>
          )}
        </Popover>
      </div>
    </header>
  );
}
