import { RotateCw, TriangleAlert, type LucideIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

export function EmptyState({ icon: Icon, title, description, action, className }: { icon: LucideIcon; title: string; description?: string; action?: React.ReactNode; className?: string }) {
  return (
    <div className={cn("flex flex-col items-center rounded-lg border border-dashed border-line px-6 py-12 text-center", className)}>
      <span className="grid size-10 place-items-center rounded-full bg-surface-2 text-ink-3"><Icon className="size-5" aria-hidden /></span>
      <h3 className="mt-3 text-sm font-semibold">{title}</h3>
      {description && <p className="mt-1 max-w-sm text-sm text-ink-2">{description}</p>}
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

export function ErrorState({ error, onRetry, className }: { error: unknown; onRetry?: () => void; className?: string }) {
  const message = error instanceof Error ? error.message : "Something went wrong.";
  return (
    <div role="alert" className={cn("flex flex-col items-center rounded-lg border border-danger/30 bg-danger-soft px-6 py-10 text-center", className)}>
      <TriangleAlert className="size-5 text-danger" aria-hidden />
      <h3 className="mt-2 text-sm font-semibold text-ink">Couldn’t load this</h3>
      <p className="mt-1 max-w-sm text-sm text-ink-2">{message}</p>
      {onRetry && <Button variant="secondary" size="sm" className="mt-4" onClick={onRetry}><RotateCw className="size-3.5" />Retry</Button>}
    </div>
  );
}
