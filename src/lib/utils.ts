import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

export const cn = (...inputs: ClassValue[]) => twMerge(clsx(inputs));

export const initials = (name: string) =>
  name.split(/\s+/).filter(Boolean).slice(0, 2).map((p) => p[0]!.toUpperCase()).join("");

const dateFmt = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short" });
const dateYearFmt = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", year: "numeric" });

export function formatDate(iso: string | null | undefined, withYear = false) {
  if (!iso) return "—";
  return (withYear ? dateYearFmt : dateFmt).format(new Date(iso));
}

export function relativeTime(iso: string, now = Date.now()) {
  const m = Math.round((now - new Date(iso).getTime()) / 60_000);
  if (m < 1) return "just now";
  if (m < 60) return `${m}m ago`;
  const h = Math.round(m / 60);
  if (h < 24) return `${h}h ago`;
  const d = Math.round(h / 24);
  if (d < 30) return `${d}d ago`;
  return formatDate(iso, true);
}

export const startOfDay = (d = new Date()) => new Date(d.getFullYear(), d.getMonth(), d.getDate());
export const isOverdue = (due: string | null, done: boolean) => !!due && !done && new Date(due) < startOfDay();
export const isDueToday = (due: string | null) => !!due && startOfDay(new Date(due)).getTime() === startOfDay().getTime();
export const toDateInput = (iso: string | null) => (iso ? iso.slice(0, 10) : "");
export const fromDateInput = (v: string) => (v ? new Date(`${v}T12:00:00`).toISOString() : null);
export const uid = (prefix: string) => `${prefix}_${Math.random().toString(36).slice(2, 9)}`;
export const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
