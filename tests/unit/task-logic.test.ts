import { applyMove, groupByStatus } from "@/features/tasks/board-utils";
import { diffFields, resolve, type Editable } from "@/features/tasks/conflict";
import type { Task } from "@/types";

const task = (id: string, status: Task["status"], position: number): Task => ({
  id, key: id, orgId: "o", projectId: "p", title: id, description: "", status, priority: "low", assigneeId: null, reporterId: "u",
  dueDate: null, labels: [], subtasks: [], comments: [], position, version: 1, createdAt: "", updatedAt: "",
});

describe("board utilities", () => {
  it("groups tasks per status in position order", () => {
    const cols = groupByStatus([task("b", "todo", 2000), task("a", "todo", 1000), task("c", "done", 1000)]);
    expect(cols.todo.map((t) => t.id)).toEqual(["a", "b"]);
    expect(cols.done.map((t) => t.id)).toEqual(["c"]);
    expect(cols.backlog).toEqual([]);
  });

  it("applies an optimistic move across columns", () => {
    const next = applyMove([task("a", "todo", 1000), task("b", "todo", 2000), task("c", "done", 1000)], "a", "done", 0);
    const cols = groupByStatus(next);
    expect(cols.done.map((t) => t.id)).toEqual(["a", "c"]);
    expect(cols.todo.map((t) => t.id)).toEqual(["b"]);
  });

  it("reorders inside a column", () => {
    const next = applyMove([task("a", "todo", 1000), task("b", "todo", 2000), task("c", "todo", 3000)], "a", "todo", 2);
    expect(groupByStatus(next).todo.map((t) => t.id)).toEqual(["b", "c", "a"]);
  });
});

describe("three-way conflict comparison", () => {
  const base: Editable = { title: "Base", description: "d", status: "todo", priority: "low", assigneeId: null, dueDate: "2026-01-01", labels: [], subtasks: [] };

  it("classifies who changed which field", () => {
    const mine = { ...base, title: "Mine", priority: "high" as const };
    const theirs = { ...base, priority: "urgent" as const, dueDate: "2026-01-05" };
    const diffs = diffFields(base, mine, theirs);
    const by = Object.fromEntries(diffs.map((d) => [d.field, d.changedBy]));
    expect(by).toEqual({ title: "mine", priority: "both", dueDate: "theirs" });
  });

  it("ignores identical edits made by both sides", () => {
    const same = { ...base, title: "Same" };
    expect(diffFields(base, same, same)).toEqual([]);
  });

  it("merges: keeps non-conflicting changes and honours explicit choices", () => {
    const mine = { ...base, title: "Mine", priority: "high" as const };
    const theirs = { ...base, priority: "urgent" as const, dueDate: "2026-01-05" };
    const diffs = diffFields(base, mine, theirs);
    const merged = resolve(diffs, { priority: "theirs" }, theirs);
    expect(merged).toMatchObject({ title: "Mine", priority: "urgent", dueDate: "2026-01-05" });
    expect(resolve(diffs, { priority: "mine" }, theirs).priority).toBe("high");
  });
});
