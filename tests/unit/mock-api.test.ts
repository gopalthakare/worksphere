import { resetDb } from "@/mock/db";
import { buildSeed } from "@/mock/data/seed";
import { projectsApi } from "@/mock/handlers/projects";
import { tasksApi } from "@/mock/handlers/tasks";
import { notificationsApi, teamApi } from "@/mock/handlers/misc";
import { ConflictError, type Ctx } from "@/types";

const ctx = (role: Ctx["role"], userId: string, orgId = "org_northwind"): Ctx => ({ role, userId, orgId });
const owner = ctx("org_owner", "u_marcus");
const dev = ctx("team_member", "u_dev");

beforeEach(() => { window.localStorage.clear(); resetDb(buildSeed()); });

describe("workspace isolation", () => {
  it("never returns another organization's projects or tasks", async () => {
    const nw = await projectsApi.list(owner, { pageSize: 100, status: "all" });
    const hh = await projectsApi.list(ctx("org_owner", "u_marcus", "org_helio"), { pageSize: 100, status: "all" });
    expect(nw.items.every((p) => p.orgId === "org_northwind")).toBe(true);
    expect(hh.items.every((p) => p.orgId === "org_helio")).toBe(true);
    const ids = new Set(nw.items.map((p) => p.id));
    expect(hh.items.some((p) => ids.has(p.id))).toBe(false);
    const tasks = await tasksApi.list(owner, { pageSize: 1000 });
    expect(tasks.items.every((t) => t.orgId === "org_northwind")).toBe(true);
  });

  it("rejects fetching a task from a different workspace", async () => {
    const other = (await tasksApi.list(ctx("org_owner", "u_marcus", "org_helio"))).items[0]!;
    await expect(tasksApi.get(owner, other.id)).rejects.toMatchObject({ status: 404 });
  });

  it("scopes notifications and team lists to the selected workspace", async () => {
    const n = await notificationsApi.list(dev);
    expect(n.length).toBeGreaterThan(0);
    expect(n.every((x) => x.orgId === "org_northwind" && x.userId === "u_dev")).toBe(true);
    const quarry = await teamApi.list(ctx("org_owner", "u_marcus", "org_quarry"));
    expect(quarry.map((m) => m.id)).not.toContain("u_grace");
  });

  it("shows team members only the projects they belong to", async () => {
    const list = await projectsApi.list(dev, { pageSize: 100 });
    expect(list.items.length).toBeGreaterThan(0);
    expect(list.items.every((p) => p.memberIds.includes("u_dev"))).toBe(true);
  });
});

describe("authorization in the simulated API", () => {
  it("forbids a team member from creating a project", async () => {
    await expect(projectsApi.create(dev, { name: "Nope", description: "", ownerId: "u_dev", memberIds: [], status: "planning", priority: "low", startDate: "2026-01-01", dueDate: "2026-02-01" })).rejects.toMatchObject({ status: 403 });
  });

  it("forbids auditors from editing tasks", async () => {
    const t = (await tasksApi.list(owner)).items[0]!;
    await expect(tasksApi.update(ctx("auditor", "u_sofia"), t.id, { title: "x" }, t.version)).rejects.toMatchObject({ status: 403 });
  });
});

describe("task editing and conflicts", () => {
  it("updates a task and bumps its version", async () => {
    const t = (await tasksApi.list(owner)).items[0]!;
    const next = await tasksApi.update(owner, t.id, { title: "Renamed task" }, t.version);
    expect(next.title).toBe("Renamed task");
    expect(next.version).toBe(t.version + 1);
  });

  it("raises a ConflictError instead of overwriting a newer version", async () => {
    const t = (await tasksApi.list(owner)).items[0]!;
    await tasksApi.simulateRemoteEdit(owner, t.id); // someone else saved first
    const attempt = tasksApi.update(owner, t.id, { title: "My stale edit" }, t.version);
    await expect(attempt).rejects.toBeInstanceOf(ConflictError);
    const err = await attempt.catch((e: ConflictError) => e);
    expect((err as ConflictError).current.version).toBe(t.version + 1);
    expect((err as ConflictError).current.title).toBe(t.title); // theirs untouched by the rejected write
  });

  it("moves a task between columns and re-numbers positions", async () => {
    const all = (await tasksApi.list(owner)).items;
    const t = all.find((x) => x.status === "todo")!;
    const moved = await tasksApi.move(owner, t.id, "done", 0, t.version);
    expect(moved.status).toBe("done");
    const done = (await tasksApi.list(owner, { projectId: t.projectId, status: "done" })).items;
    expect(done[0]!.id).toBe(t.id);
  });

  it("rejects a move based on a stale version", async () => {
    const t = (await tasksApi.list(owner)).items[0]!;
    await tasksApi.simulateRemoteEdit(owner, t.id);
    await expect(tasksApi.move(owner, t.id, "done", 0, t.version)).rejects.toBeInstanceOf(ConflictError);
  });

  it("creates tasks with sequential workspace keys and removes them with their project", async () => {
    const p = (await projectsApi.list(owner)).items[0]!;
    const t = await tasksApi.create(owner, { projectId: p.id, title: "Brand new", description: "", status: "todo", priority: "low", assigneeId: null, dueDate: null, labels: [] });
    expect(t.key).toMatch(/^NO-\d+$/);
    await projectsApi.remove(owner, p.id);
    await expect(tasksApi.get(owner, t.id)).rejects.toMatchObject({ status: 404 });
  });
});

describe("filtering and pagination", () => {
  it("filters tasks by text and paginates the result", async () => {
    const hits = await tasksApi.list(owner, { q: "telemetry" });
    expect(hits.items.length).toBeGreaterThan(0);
    expect(hits.items.every((t) => `${t.key} ${t.title} ${t.labels.join(" ")}`.toLowerCase().includes("telemetry"))).toBe(true);
    const page = await tasksApi.list(owner, { page: 2, pageSize: 5 });
    expect(page.items).toHaveLength(5);
    expect(page.total).toBeGreaterThan(5);
  });
});
