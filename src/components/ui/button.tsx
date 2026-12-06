import { Loader2 } from "lucide-react";
import { forwardRef, type ButtonHTMLAttributes } from "react";
import { cn } from "@/lib/utils";

interface Opts { variant?: "primary" | "secondary" | "ghost" | "danger"; size?: "sm" | "md" | "icon"; className?: string }

export function buttonClass({ variant = "primary", size = "md", className }: Opts = {}) {
  return cn(
    "inline-flex shrink-0 items-center justify-center gap-1.5 whitespace-nowrap rounded-md font-medium transition-colors disabled:pointer-events-none disabled:opacity-50",
    size === "md" && "h-9 px-3.5 text-sm",
    size === "sm" && "h-8 px-2.5 text-[13px]",
    size === "icon" && "size-8",
    variant === "primary" && "bg-accent text-accent-ink hover:brightness-110",
    variant === "secondary" && "border border-line bg-surface text-ink hover:bg-surface-2",
    variant === "ghost" && "text-ink-2 hover:bg-surface-2 hover:text-ink",
    variant === "danger" && "bg-danger text-white hover:brightness-110",
    className,
  );
}

interface Props extends ButtonHTMLAttributes<HTMLButtonElement>, Opts { loading?: boolean }

export const Button = forwardRef<HTMLButtonElement, Props>(function Button({ variant, size, className, loading, disabled, children, type = "button", ...rest }, ref) {
  return (
    <button ref={ref} type={type} disabled={disabled || loading} aria-busy={loading || undefined} className={buttonClass({ variant, size, className })} {...rest}>
      {loading && <Loader2 className="size-4 animate-spin" aria-hidden />}
      {children}
    </button>
  );
});
