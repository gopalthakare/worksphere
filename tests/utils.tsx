import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render } from "@testing-library/react";
import type { ReactElement, ReactNode } from "react";
import { ToastProvider } from "@/components/feedback/toast";
import { STORAGE_KEYS } from "@/lib/constants";
import { DEMO_USERS, PERSONA_BY_ROLE } from "@/mock/data/seed";
import { SessionProvider, useSession } from "@/store/session";
import type { Role } from "@/types";

export const nav = (jest.requireMock("next/navigation") as { __mocks: { push: jest.Mock; replace: jest.Mock } }).__mocks;
export const setPathname = (p: string) => { (globalThis as { __pathname?: string }).__pathname = p; };

export function signInAs(role: Role, orgId = "org_northwind") {
  const actor = DEMO_USERS.find((u) => u.id === PERSONA_BY_ROLE[role])!;
  window.localStorage.setItem(STORAGE_KEYS.session, JSON.stringify({ actor, role, orgId, remember: true }));
}

/** Mirrors the real shell: children only mount once a session exists. */
function Gate({ children }: { children: ReactNode }) {
  const { status } = useSession();
  return status === "authenticated" ? <>{children}</> : null;
}

export function renderApp(ui: ReactElement, opts: { gated?: boolean } = { gated: true }) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <ToastProvider><SessionProvider>{opts.gated === false ? ui : <Gate>{ui}</Gate>}</SessionProvider></ToastProvider>
    </QueryClientProvider>,
  );
}
