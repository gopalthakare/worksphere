import { Layers } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";

export function Logo({ className }: { className?: string }) {
  return (
    <span className={`inline-flex items-center gap-2 font-semibold tracking-tight ${className ?? ""}`}>
      <span className="grid size-7 place-items-center rounded-md bg-accent text-accent-ink"><Layers className="size-4" aria-hidden /></span>
      WorkSphere
    </span>
  );
}

export function AuthShell({ title, subtitle, children, footer }: { title: string; subtitle?: string; children: ReactNode; footer?: ReactNode }) {
  return (
    <main className="grid min-h-screen lg:grid-cols-[minmax(0,5fr)_minmax(0,6fr)]">
      <aside className="relative hidden flex-col justify-between overflow-hidden bg-ink p-10 text-bg lg:flex dark:bg-surface-2 dark:text-ink">
        <Logo />
        <div className="max-w-md">
          <p className="text-2xl font-semibold leading-snug tracking-tight">One workspace per organization. Every project, task and decision in its place.</p>
          <ul className="mt-6 space-y-2 text-sm opacity-70">
            <li>Isolated tenants with role-aware navigation</li>
            <li>Kanban, list and table views over the same tasks</li>
            <li>Conflict-safe editing when two people change the same task</li>
          </ul>
        </div>
        <p className="text-xs opacity-60">Frontend demo · data is synthetic and stored in your browser</p>
      </aside>
      <section className="flex flex-col justify-center px-5 py-10 sm:px-10">
        <div className="mx-auto w-full max-w-sm">
          <Logo className="mb-8 lg:hidden" />
          <h1 className="text-xl font-semibold tracking-tight">{title}</h1>
          {subtitle && <p className="mt-1 text-sm text-ink-2">{subtitle}</p>}
          <p className="mt-4 rounded-md bg-warn-soft px-3 py-2 text-[13px] text-warn">Demo authentication — simulated. No real account or email is involved.</p>
          <div className="mt-6">{children}</div>
          {footer && <div className="mt-6 text-center text-sm text-ink-2">{footer}</div>}
        </div>
      </section>
    </main>
  );
}

export const AuthLink = ({ href, children }: { href: string; children: ReactNode }) => (
  <Link href={href} className="font-medium text-accent hover:underline">{children}</Link>
);
