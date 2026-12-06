"use client";

import { ChevronRight } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useProject } from "@/features/projects/hooks";

const LABELS: Record<string, string> = { dashboard: "Overview", projects: "Projects", tasks: "My Tasks", team: "Team" };

function ProjectCrumb({ id }: { id: string }) {
  const { data } = useProject(id);
  return <span aria-current="page" className="truncate font-medium text-ink">{data?.name ?? "Project"}</span>;
}

export function Breadcrumbs() {
  const parts = usePathname().split("/").filter(Boolean);
  if (!parts.length) return null;
  return (
    <nav aria-label="Breadcrumb" className="min-w-0">
      <ol className="flex items-center gap-1 text-sm text-ink-3">
        {parts.map((p, i) => {
          const href = `/${parts.slice(0, i + 1).join("/")}`;
          const last = i === parts.length - 1;
          const isProjectId = parts[0] === "projects" && i === 1;
          return (
            <li key={href} className="flex min-w-0 items-center gap-1">
              {i > 0 && <ChevronRight className="size-3.5 shrink-0" aria-hidden />}
              {isProjectId ? <ProjectCrumb id={p} /> : last ? <span aria-current="page" className="font-medium text-ink">{LABELS[p] ?? p}</span> : <Link href={href} className="hover:text-ink">{LABELS[p] ?? p}</Link>}
            </li>
          );
        })}
      </ol>
    </nav>
  );
}
