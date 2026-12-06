import { cn, initials } from "@/lib/utils";

export function Avatar({ name, hue, size = 28, className }: { name: string; hue: number; size?: number; className?: string }) {
  return (
    <span
      title={name}
      role="img"
      aria-label={name}
      className={cn("inline-grid shrink-0 place-items-center rounded-full font-medium", className)}
      style={{ width: size, height: size, fontSize: size * 0.4, background: `oklch(0.92 0.045 ${hue})`, color: `oklch(0.38 0.1 ${hue})` }}
    >
      {initials(name)}
    </span>
  );
}

export function AvatarStack({ people, max = 4 }: { people: { id: string; name: string; hue: number }[]; max?: number }) {
  const shown = people.slice(0, max);
  return (
    <div className="flex -space-x-1.5">
      {shown.map((p) => <Avatar key={p.id} name={p.name} hue={p.hue} size={24} className="ring-2 ring-surface" />)}
      {people.length > max && <span className="inline-grid size-6 place-items-center rounded-full bg-surface-2 text-[11px] font-medium text-ink-2 ring-2 ring-surface">+{people.length - max}</span>}
    </div>
  );
}
