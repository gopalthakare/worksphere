"use client";

import { useQuery } from "@tanstack/react-query";
import { FolderKanban, ListChecks, Search } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { useDebounced } from "@/hooks/use-debounced";
import { searchService } from "@/services/workspace.service";
import { useCtx } from "@/store/session";

export function GlobalSearch() {
  const ctx = useCtx();
  const router = useRouter();
  const [q, setQ] = useState("");
  const [open, setOpen] = useState(false);
  const term = useDebounced(q, 200);
  const box = useRef<HTMLDivElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const { data, isFetching } = useQuery({ queryKey: ["search", ctx.orgId, ctx.userId, ctx.role, term], queryFn: () => searchService.global(ctx, term), enabled: term.trim().length > 1 });

  useEffect(() => {
    const down = (e: MouseEvent) => { if (!box.current?.contains(e.target as Node)) setOpen(false); };
    const key = (e: KeyboardEvent) => { if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") { e.preventDefault(); input.current?.focus(); } };
    document.addEventListener("mousedown", down);
    document.addEventListener("keydown", key);
    return () => { document.removeEventListener("mousedown", down); document.removeEventListener("keydown", key); };
  }, []);

  const go = (href: string) => { setOpen(false); setQ(""); router.push(href); };
  const empty = !!data && !data.projects.length && !data.tasks.length;

  return (
    <div ref={box} className="relative w-full max-w-sm">
      <Search className="pointer-events-none absolute left-2.5 top-1/2 size-4 -translate-y-1/2 text-ink-3" aria-hidden />
      <input
        ref={input} type="search" value={q} role="combobox" aria-expanded={open && q.length > 1} aria-controls="global-search-results" aria-label="Search projects and tasks"
        placeholder="Search projects and tasks" onChange={(e) => { setQ(e.target.value); setOpen(true); }} onFocus={() => setOpen(true)}
        onKeyDown={(e) => { if (e.key === "Escape") { setOpen(false); input.current?.blur(); } }}
        className="h-8 w-full rounded-md border border-line bg-surface-2 pl-8 pr-12 text-sm placeholder:text-ink-3 focus-visible:bg-surface"
      />
      <kbd className="pointer-events-none absolute right-2 top-1/2 hidden -translate-y-1/2 rounded border border-line px-1 text-[11px] text-ink-3 sm:block">Ctrl K</kbd>
      {open && term.trim().length > 1 && (
        <div id="global-search-results" role="listbox" className="pop-in absolute z-40 mt-1.5 max-h-96 w-full min-w-72 overflow-y-auto rounded-lg border border-line bg-surface p-1 shadow-pop">
          {isFetching && !data && <p className="px-3 py-2 text-sm text-ink-3">Searching…</p>}
          {empty && <p className="px-3 py-2 text-sm text-ink-3">No matches in this workspace.</p>}
          {data?.projects.map((p) => (
            <button key={p.id} role="option" aria-selected={false} onClick={() => go(`/projects/${p.id}`)} className="flex w-full items-center gap-2 rounded-md px-2.5 py-1.5 text-left text-sm hover:bg-surface-2">
              <FolderKanban className="size-4 text-ink-3" aria-hidden /><span className="truncate">{p.name}</span>
            </button>
          ))}
          {data?.tasks.map((t) => (
            <button key={t.id} role="option" aria-selected={false} onClick={() => go(`/tasks?task=${t.id}`)} className="flex w-full items-center gap-2 rounded-md px-2.5 py-1.5 text-left text-sm hover:bg-surface-2">
              <ListChecks className="size-4 text-ink-3" aria-hidden /><span className="text-ink-3">{t.key}</span><span className="truncate">{t.title}</span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
