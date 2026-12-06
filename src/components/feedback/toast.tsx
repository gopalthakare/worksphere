"use client";

import { CheckCircle2, Info, TriangleAlert, X } from "lucide-react";
import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from "react";
import { cn } from "@/lib/utils";

type Tone = "success" | "error" | "info";
interface Toast { id: number; title: string; description?: string; tone: Tone }
interface ToastApi { push: (t: Omit<Toast, "id" | "tone"> & { tone?: Tone }) => void }

const ToastContext = createContext<ToastApi | null>(null);
let counter = 0;

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<Toast[]>([]);
  const dismiss = useCallback((id: number) => setToasts((t) => t.filter((x) => x.id !== id)), []);
  const push = useCallback<ToastApi["push"]>((t) => {
    const id = ++counter;
    setToasts((prev) => [...prev, { tone: "info", ...t, id }]);
    setTimeout(() => dismiss(id), 4500);
  }, [dismiss]);
  const api = useMemo(() => ({ push }), [push]);
  const Icon = { success: CheckCircle2, error: TriangleAlert, info: Info };

  return (
    <ToastContext.Provider value={api}>
      {children}
      <div aria-live="polite" className="pointer-events-none fixed bottom-4 right-4 z-[70] flex w-[min(24rem,calc(100vw-2rem))] flex-col gap-2">
        {toasts.map((t) => {
          const I = Icon[t.tone];
          return (
            <div key={t.id} role="status" className="pointer-events-auto flex items-start gap-3 rounded-lg border border-line bg-surface p-3 shadow-pop">
              <I className={cn("mt-0.5 size-4 shrink-0", t.tone === "success" && "text-ok", t.tone === "error" && "text-danger", t.tone === "info" && "text-accent")} aria-hidden />
              <div className="min-w-0 flex-1">
                <p className="text-sm font-medium text-ink">{t.title}</p>
                {t.description && <p className="mt-0.5 text-sm text-ink-2">{t.description}</p>}
              </div>
              <button aria-label="Dismiss notification" onClick={() => dismiss(t.id)} className="rounded p-0.5 text-ink-3 hover:text-ink"><X className="size-4" /></button>
            </div>
          );
        })}
      </div>
    </ToastContext.Provider>
  );
}

export function useToast() {
  const v = useContext(ToastContext);
  if (!v) throw new Error("useToast must be used inside <ToastProvider>");
  return v;
}
