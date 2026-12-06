"use client";

import { useRouter } from "next/navigation";
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { STORAGE_KEYS } from "@/lib/constants";
import { DEMO_USERS, PERSONA_BY_ROLE, SEEDED_ORG_IDS } from "@/mock/data/seed";
import { authEvents } from "@/services/api/client";
import { apiConfig } from "@/services/api/config";
import { authService, type AuthResult } from "@/services/auth.service";
import type { Ctx, Role, User } from "@/types";

interface StoredSession { actor: User; role: Role; orgId: string; remember: boolean }
type Status = "loading" | "anonymous" | "authenticated";

interface SessionValue {
  status: Status;
  actor: User | null;
  role: Role | null;
  orgId: string | null;
  ctx: Ctx | null;
  signIn: (result: AuthResult, remember: boolean) => void;
  signOut: () => Promise<void>;
  expire: () => void;
  switchRole: (role: Role) => void;
  switchOrg: (orgId: string) => Promise<void>;
}

const SessionContext = createContext<SessionValue | null>(null);

function read(): StoredSession | null {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEYS.session) ?? window.sessionStorage.getItem(STORAGE_KEYS.session);
    return raw ? (JSON.parse(raw) as StoredSession) : null;
  } catch {
    return null;
  }
}

function write(s: StoredSession | null) {
  window.localStorage.removeItem(STORAGE_KEYS.session);
  window.sessionStorage.removeItem(STORAGE_KEYS.session);
  if (s) (s.remember ? window.localStorage : window.sessionStorage).setItem(STORAGE_KEYS.session, JSON.stringify(s));
}

/**
 * Demo session. In production this is replaced by access-token auth: the token lives in memory
 * (see services/api/client.ts), the refresh token in an httpOnly cookie, and `role` comes from the server.
 */
export function SessionProvider({ children }: { children: ReactNode }) {
  const router = useRouter();
  const [state, setState] = useState<{ status: Status; session: StoredSession | null }>({ status: "loading", session: null });

  const commit = useCallback((s: StoredSession | null) => {
    write(s);
    setState(s ? { status: "authenticated", session: s } : { status: "anonymous", session: null });
  }, []);

  const signIn = useCallback((r: AuthResult, remember: boolean) => commit({ actor: r.user, role: r.user.role, orgId: r.orgId, remember }), [commit]);

  const signOut = useCallback(async () => {
    await authService.logout();
    commit(null);
    router.push("/login");
  }, [commit, router]);

  const expire = useCallback(() => {
    commit(null);
    router.push("/session-expired");
  }, [commit, router]);

  useEffect(() => {
    let active = true;
    if (apiConfig.useMock) {
      const s = read();
      setState(s ? { status: "authenticated", session: s } : { status: "anonymous", session: null });
    } else {
      authService.refresh()
        .then((result) => { if (active) commit({ actor: result.user, role: result.user.role, orgId: result.orgId, remember: true }); })
        .catch(() => { if (active) commit(null); });
    }
    return () => { active = false; };
  }, [commit]);

  useEffect(() => {
    authEvents.onSessionExpired = expire;
  }, [expire]);

  const switchRole = useCallback((role: Role) => {
    if (!apiConfig.useMock) return;
    setState((prev) => {
      if (!prev.session) return prev;
      const persona = DEMO_USERS.find((u) => u.id === PERSONA_BY_ROLE[role]);
      // Seeded workspaces contain all five demo personas; a registered workspace keeps its own user and only changes role.
      const useP = persona && SEEDED_ORG_IDS.includes(prev.session.orgId);
      const next = { ...prev.session, role, actor: useP ? persona : prev.session.actor };
      write(next);
      return { status: "authenticated", session: next };
    });
  }, []);

  const switchOrg = useCallback(async (orgId: string) => {
    if (!apiConfig.useMock) {
      const result = await authService.selectWorkspace(orgId);
      setState((prev) => {
        if (!prev.session) return prev;
        const next = { actor: result.user, role: result.user.role, orgId: result.orgId, remember: prev.session.remember };
        write(next);
        return { status: "authenticated", session: next };
      });
      return;
    }
    setState((prev) => {
      if (!prev.session) return prev;
      const next = { ...prev.session, orgId };
      write(next);
      return { status: "authenticated", session: next };
    });
  }, []);

  const value = useMemo<SessionValue>(() => {
    const s = state.session;
    return {
      status: state.status,
      actor: s?.actor ?? null,
      role: s?.role ?? null,
      orgId: s?.orgId ?? null,
      ctx: s ? { orgId: s.orgId, userId: s.actor.id, role: s.role } : null,
      signIn, signOut, expire, switchRole, switchOrg,
    };
  }, [state, signIn, signOut, expire, switchRole, switchOrg]);

  return <SessionContext.Provider value={value}>{children}</SessionContext.Provider>;
}

export function useSession() {
  const v = useContext(SessionContext);
  if (!v) throw new Error("useSession must be used inside <SessionProvider>");
  return v;
}

/** For components rendered only inside the authenticated shell. */
export function useCtx(): Ctx & { actor: User } {
  const { ctx, actor } = useSession();
  if (!ctx || !actor) throw new Error("useCtx requires an authenticated session");
  return { ...ctx, actor };
}
