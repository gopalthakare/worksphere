import type { Task } from "@/types";

export const COMPARED_FIELDS = ["title", "description", "status", "priority", "assigneeId", "dueDate", "labels", "subtasks"] as const;
export type ComparedField = (typeof COMPARED_FIELDS)[number];
export type Editable = Pick<Task, ComparedField>;

export const FIELD_LABEL: Record<ComparedField, string> = {
  title: "Title", description: "Description", status: "Status", priority: "Priority",
  assigneeId: "Assignee", dueDate: "Due date", labels: "Labels", subtasks: "Subtasks",
};

const same = (a: unknown, b: unknown) => JSON.stringify(a ?? null) === JSON.stringify(b ?? null);

export interface FieldDiff {
  field: ComparedField;
  base: unknown; mine: unknown; theirs: unknown;
  /** mine = only I changed it, theirs = only they changed it, both = we both changed it differently */
  changedBy: "mine" | "theirs" | "both";
}

/** Three-way comparison between the version I started from, my edits and the latest server copy. */
export function diffFields(base: Editable, mine: Editable, theirs: Editable): FieldDiff[] {
  const out: FieldDiff[] = [];
  for (const field of COMPARED_FIELDS) {
    const iChanged = !same(base[field], mine[field]);
    const theyChanged = !same(base[field], theirs[field]);
    if (!iChanged && !theyChanged) continue;
    if (iChanged && theyChanged && same(mine[field], theirs[field])) continue; // identical change, nothing to resolve
    out.push({ field, base: base[field], mine: mine[field], theirs: theirs[field], changedBy: iChanged && theyChanged ? "both" : iChanged ? "mine" : "theirs" });
  }
  return out;
}

/** Builds the merged values from the user's per-field choice (defaults: take whichever side changed). */
export function resolve(diffs: FieldDiff[], choice: Partial<Record<ComparedField, "mine" | "theirs">>, theirs: Editable): Editable {
  const merged: Editable = { ...theirs };
  for (const d of diffs) {
    const pick = choice[d.field] ?? (d.changedBy === "theirs" ? "theirs" : "mine");
    (merged as Record<string, unknown>)[d.field] = pick === "mine" ? d.mine : d.theirs;
  }
  return merged;
}
