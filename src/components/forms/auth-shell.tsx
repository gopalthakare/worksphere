import Link from "next/link";
import type { ReactNode } from "react";
import { ArrowUpRight, Check, Command, Layers3, ShieldCheck, Workflow } from "lucide-react";
import { BrandMark } from "@/components/brand/brand-mark";

export function Logo({ className }: { className?: string }) {
  return (
    <span className={`inline-flex items-center gap-2.5 font-semibold tracking-tight ${className ?? ""}`}>
      <BrandMark size={34} />
      <span className="text-[17px]">WorkSphere</span>
    </span>
  );
}

const highlights = [
  { icon: Layers3, title: "Everything in one place", detail: "Projects, tasks and team updates stay connected." },
  { icon: ShieldCheck, title: "Built for focused teams", detail: "Workspace boundaries and role-aware access." },
  { icon: Workflow, title: "Work that moves forward", detail: "Clear ownership, progress and repeatable workflows." },
];

export function AuthShell({ title, subtitle, children, footer }: { title: string; subtitle?: string; children: ReactNode; footer?: ReactNode }) {
  return (
    <main className="min-h-screen bg-[#f5f7fc] text-[#10182c] lg:grid lg:grid-cols-[minmax(0,1.05fr)_minmax(460px,0.95fr)]">
      <aside className="relative hidden min-h-screen overflow-hidden bg-[#09142f] px-10 py-9 text-white lg:flex lg:flex-col lg:justify-between xl:px-16 xl:py-12">
        <div className="pointer-events-none absolute -right-40 -top-40 size-[34rem] rounded-full border border-white/10" />
        <div className="pointer-events-none absolute -right-20 -top-20 size-[24rem] rounded-full border border-cyan-300/10" />
        <div className="pointer-events-none absolute -bottom-56 -left-36 size-[38rem] rounded-full bg-blue-600/20 blur-3xl" />
        <div className="relative z-10"><Logo /></div>
        <div className="relative z-10 max-w-xl py-16">
          <div className="mb-5 inline-flex items-center gap-2 rounded-full border border-cyan-200/20 bg-cyan-100/10 px-3 py-1.5 text-xs font-medium tracking-wide text-cyan-100">
            <span className="size-1.5 rounded-full bg-cyan-300" /> A clearer way to work together
          </div>
          <h2 className="max-w-lg text-4xl font-semibold leading-[1.12] tracking-[-0.04em] xl:text-5xl">Make progress visible. Keep great work moving.</h2>
          <p className="mt-5 max-w-md text-[15px] leading-7 text-blue-100/70">Bring projects, people and everyday work into one calm, connected workspace.</p>
          <div className="mt-10 space-y-4">
            {highlights.map(({ icon: Icon, title: itemTitle, detail }) => (
              <div key={itemTitle} className="flex items-start gap-3.5 rounded-2xl border border-white/10 bg-white/[0.045] p-4 backdrop-blur-sm">
                <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-gradient-to-br from-blue-500/30 to-cyan-300/20 text-cyan-100"><Icon className="size-[17px]" /></span>
                <div><p className="text-sm font-medium">{itemTitle}</p><p className="mt-1 text-xs leading-5 text-blue-100/60">{detail}</p></div>
                <Check className="ml-auto mt-1 size-4 shrink-0 text-cyan-200/70" />
              </div>
            ))}
          </div>
        </div>
        <div className="relative z-10 flex items-center justify-between text-xs text-blue-100/45">
          <span>WorkSphere · Project management, thoughtfully connected</span>
          <span className="inline-flex items-center gap-1.5"><Command className="size-3.5" /> Your team workspace</span>
        </div>
      </aside>

      <section className="relative flex min-h-screen flex-col overflow-hidden px-5 py-10 sm:px-10 lg:px-12">
        <div className="pointer-events-none absolute -right-32 -top-32 size-80 rounded-full bg-blue-200/35 blur-3xl lg:hidden" />

        <div className="relative flex flex-1 items-center justify-center">
          <div className="w-full max-w-[420px]">
            <div className="mb-10 lg:hidden"><Logo /></div>
            <div className="mb-8">
              <p className="mb-3 text-xs font-semibold uppercase tracking-[0.18em] text-[#4167cf]">WORKSPACE ACCESS</p>
              <h1 className="text-[30px] font-semibold tracking-[-0.04em] text-[#10182c] sm:text-[34px]">{title}</h1>
              {subtitle && <p className="mt-2 max-w-sm text-sm leading-6 text-[#64708a]">{subtitle}</p>}
            </div>
            <div className="rounded-[26px] border border-[#e4e9f3] bg-white p-5 shadow-[0_24px_70px_-36px_rgba(27,48,95,0.28)] sm:p-8">
              {children}
            </div>
            {footer && <div className="mt-7 text-center text-sm text-[#64708a]">{footer}</div>}
            <p className="mt-10 flex items-center justify-center gap-1.5 text-[11px] text-[#98a2b5]">Secure workspace access <ArrowUpRight className="size-3" /></p>
          </div>
        </div>

        <footer className="relative mx-auto mt-8 flex w-full max-w-[900px] flex-col items-center gap-3 border-t border-[#e4e9f3] pt-5 text-center text-xs text-[#7b879c] sm:flex-row sm:justify-between sm:text-left">
          <p>© 2026 WorkSphere. All rights reserved.</p>
          <p className="flex flex-wrap items-center justify-center gap-x-1.5">
            <span>Built by</span>
            <span className="font-semibold text-[#33405a]">Gopal Thakare</span>
            <span aria-hidden="true">·</span>
            <a
              href="https://www.linkedin.com/in/gopalthakare14/"
              target="_blank"
              rel="noopener noreferrer"
              className="font-medium text-[#315bd2] transition-colors hover:text-[#2146b3] hover:underline"
            >
              LinkedIn
            </a>
            <span aria-hidden="true">·</span>
            <a
              href="https://github.com/gopalthakare/"
              target="_blank"
              rel="noopener noreferrer"
              className="font-medium text-[#315bd2] transition-colors hover:text-[#2146b3] hover:underline"
            >
              GitHub
            </a>
          </p>
        </footer>
      </section>
    </main>
  );
}

export const AuthLink = ({ href, children }: { href: string; children: ReactNode }) => (
  <Link href={href} className="font-semibold text-[#315bd2] transition-colors hover:text-[#2146b3] hover:underline">{children}</Link>
);
