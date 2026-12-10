"use client";

import { X } from "lucide-react";
import { useEffect, useId, useRef, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { cn } from "@/lib/utils";
import { Button } from "./button";

const FOCUSABLE = 'a[href],button:not([disabled]),textarea,input:not([type=hidden]),select,[tabindex]:not([tabindex="-1"])';

/** Modal primitive: Escape to close, focus trap, focus restore, scroll lock. Used by Dialog and Sheet. */
function Overlay({ open, onClose, children, side, labelledBy, wide }: { open: boolean; onClose: () => void; children: ReactNode; side?: boolean; labelledBy: string; wide?: boolean }) {
  const ref = useRef<HTMLDivElement>(null);
  // Keep the latest callback without restarting the focus-management effect
  // every time a parent creates a new inline onClose function.
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  useEffect(() => {
    if (!open) return;
    const previous = document.activeElement as HTMLElement | null;
    const node = ref.current;
    const first = node?.querySelector<HTMLElement>("[data-autofocus]") ?? node?.querySelector<HTMLElement>(FOCUSABLE);
    first?.focus();
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") { e.stopPropagation(); onCloseRef.current(); }
      if (e.key !== "Tab" || !node) return;
      const items = Array.from(node.querySelectorAll<HTMLElement>(FOCUSABLE));
      if (!items.length) return;
      const a = items[0]!, z = items[items.length - 1]!;
      if (e.shiftKey && document.activeElement === a) { e.preventDefault(); z.focus(); }
      else if (!e.shiftKey && document.activeElement === z) { e.preventDefault(); a.focus(); }
    };
    document.addEventListener("keydown", onKey);
    return () => { document.removeEventListener("keydown", onKey); document.body.style.overflow = overflow; previous?.focus?.(); };
  }, [open]);

  if (!open || typeof document === "undefined") return null;
  return createPortal(
    <div className="fixed inset-0 z-50">
      <div className="absolute inset-0 bg-black/40" onClick={onClose} aria-hidden />
      <div
        ref={ref} role="dialog" aria-modal="true" aria-labelledby={labelledBy}
        className={cn(
          "absolute flex max-h-full flex-col bg-surface shadow-pop",
          side ? "slide-in inset-y-0 right-0 w-full max-w-[640px] border-l border-line" : cn("pop-in left-1/2 top-1/2 max-h-[min(90vh,720px)] w-[calc(100%-2rem)] -translate-x-1/2 -translate-y-1/2 rounded-lg border border-line", wide ? "max-w-3xl" : "max-w-lg"),
        )}
      >
        {children}
      </div>
    </div>,
    document.body,
  );
}

export function Dialog({ open, onClose, title, description, children, footer, wide }: { open: boolean; onClose: () => void; title: string; description?: string; children: ReactNode; footer?: ReactNode; wide?: boolean }) {
  const id = useId();
  return (
    <Overlay open={open} onClose={onClose} labelledBy={id} wide={wide}>
      <div className="flex items-start justify-between gap-4 border-b border-line px-5 py-4">
        <div>
          <h2 id={id} className="text-[15px] font-semibold">{title}</h2>
          {description && <p className="mt-0.5 text-sm text-ink-2">{description}</p>}
        </div>
        <Button variant="ghost" size="icon" aria-label="Close dialog" onClick={onClose}><X className="size-4" /></Button>
      </div>
      <div className="overflow-y-auto px-5 py-4">{children}</div>
      {footer && <div className="flex justify-end gap-2 border-t border-line px-5 py-3">{footer}</div>}
    </Overlay>
  );
}

export function Sheet({ open, onClose, title, children, actions }: { open: boolean; onClose: () => void; title: string; children: ReactNode; actions?: ReactNode }) {
  const id = useId();
  return (
    <Overlay open={open} onClose={onClose} labelledBy={id} side>
      <div className="flex items-center justify-between gap-3 border-b border-line px-5 py-3">
        <h2 id={id} className="min-w-0 truncate text-[15px] font-semibold">{title}</h2>
        <div className="flex items-center gap-1">{actions}<Button variant="ghost" size="icon" aria-label="Close panel" onClick={onClose}><X className="size-4" /></Button></div>
      </div>
      <div className="flex-1 overflow-y-auto">{children}</div>
    </Overlay>
  );
}

export function ConfirmDialog({ open, onClose, onConfirm, title, description, confirmLabel, loading, danger = true }: {
  open: boolean; onClose: () => void; onConfirm: () => void; title: string; description: string; confirmLabel: string; loading?: boolean; danger?: boolean;
}) {
  return (
    <Dialog open={open} onClose={onClose} title={title} footer={<>
      <Button variant="secondary" onClick={onClose} data-autofocus>Cancel</Button>
      <Button variant={danger ? "danger" : "primary"} loading={loading} onClick={onConfirm}>{confirmLabel}</Button>
    </>}>
      <p className="text-sm text-ink-2">{description}</p>
    </Dialog>
  );
}
