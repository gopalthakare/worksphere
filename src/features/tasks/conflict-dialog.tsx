"use client";

import { TriangleAlert } from "lucide-react";
import { useState } from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { PRIORITY_LABEL, STATUS_LABEL } from "@/lib/constants";
import { formatDate } from "@/lib/utils";
import type { Priority, Subtask, TaskStatus } from "@/types";
import { FIELD_LABEL, resolve, type ComparedField, type Editable, type FieldDiff } from "./conflict";

export function describe(field: ComparedField, value: unknown, nameOf: (id: string) => string): string {
  switch (field) {
    case "status": return STATUS_LABEL[value as TaskStatus];
    case "priority": return PRIORITY_LABEL[value as Priority];
    case "assigneeId": return value ? nameOf(value as string) : "Unassigned";
    case "dueDate": return value ? formatDate(value as string, true) : "No due date";
    case "labels": return (value as string[]).length ? (value as string[]).join(", ") : "None";
    case "subtasks": { const s = value as Subtask[]; return `${s.length} subtasks (${s.filter((x) => x.done).length} done)`; }
    default: { const t = String(value ?? ""); return t.length > 90 ? `${t.slice(0, 90)}…` : t || "Empty"; }
  }
}

interface Props {
  open: boolean;
  diffs: FieldDiff[];
  theirs: Editable;
  theirsVersion: number;
  nameOf: (id: string) => string;
  saving?: boolean;
  onClose: () => void;
  onKeepTheirs: () => void;
  onApply: (merged: Editable, version: number) => void;
}

/** Side-by-side compare: nothing is applied until the person picks a side per conflicting field. */
export function ConflictDialog({ open, diffs, theirs, theirsVersion, nameOf, saving, onClose, onKeepTheirs, onApply }: Props) {
  const [choice, setChoice] = useState<Partial<Record<ComparedField, "mine" | "theirs">>>({});
  const unresolved = diffs.filter((d) => d.changedBy === "both" && !choice[d.field]);

  return (
    <Dialog open={open} onClose={onClose} wide title="This task changed while you were editing"
      description="Review each difference. Your edits are kept until you decide."
      footer={<>
        <Button variant="secondary" onClick={onClose}>Keep editing</Button>
        <Button variant="secondary" onClick={onKeepTheirs}>Discard mine, load latest</Button>
        <Button loading={saving} disabled={unresolved.length > 0} onClick={() => onApply(resolve(diffs, choice, theirs), theirsVersion)}>Save merged result</Button>
      </>}>
      {diffs.length === 0 ? (
        <p className="text-sm text-ink-2">No field-level differences remain; the latest version is already identical to yours.</p>
      ) : (
        <>
          {unresolved.length > 0 && (
            <p role="status" className="mb-3 flex items-center gap-2 rounded-md bg-warn-soft px-3 py-2 text-[13px] text-warn"><TriangleAlert className="size-4" aria-hidden />{unresolved.length} field{unresolved.length > 1 ? "s were" : " was"} changed by both of you. Choose which to keep.</p>
          )}
          <div className="overflow-x-auto">
            <table className="w-full min-w-[32rem] text-left text-sm">
              <thead className="text-xs text-ink-3">
                <tr><th className="py-1.5 pr-3 font-medium">Field</th><th className="px-3 font-medium">Original</th><th className="px-3 font-medium">Your edit</th><th className="px-3 font-medium">Latest on server</th></tr>
              </thead>
              <tbody>
                {diffs.map((d) => {
                  const pick = choice[d.field];
                  const both = d.changedBy === "both";
                  return (
                    <tr key={d.field} className="border-t border-line align-top">
                      <th scope="row" className="py-2.5 pr-3 font-medium">{FIELD_LABEL[d.field]}{both && <Badge tone="warn" className="ml-1.5">Both changed</Badge>}</th>
                      <td className="px-3 py-2.5 text-ink-3">{describe(d.field, d.base, nameOf)}</td>
                      {(["mine", "theirs"] as const).map((side) => {
                        const changed = d.changedBy === side || both;
                        const selected = pick === side || (!both && d.changedBy === side);
                        return (
                          <td key={side} className="px-3 py-2.5">
                            <label className={`flex gap-2 rounded-md p-1.5 ${changed ? "bg-surface-2" : ""} ${both ? "cursor-pointer" : ""}`}>
                              {both && <input type="radio" name={`pick-${d.field}`} checked={pick === side} onChange={() => setChoice((c) => ({ ...c, [d.field]: side }))} aria-label={`${FIELD_LABEL[d.field]}: keep ${side === "mine" ? "my edit" : "latest version"}`} className="mt-1 accent-[var(--accent)]" />}
                              <span className={selected ? "font-medium" : changed ? "" : "text-ink-3"}>{describe(d.field, d[side], nameOf)}</span>
                            </label>
                          </td>
                        );
                      })}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <p className="mt-3 text-[13px] text-ink-3">Fields changed by only one side are merged automatically.</p>
        </>
      )}
    </Dialog>
  );
}
