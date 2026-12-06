import { navForRole } from "@/config/navigation";
import { can, canAccessRoute, isReadOnlyRole } from "@/lib/permissions";
import { ROLES } from "@/lib/constants";

describe("permissions", () => {
  it("lets only owners delete projects", () => {
    expect(ROLES.filter((r) => can(r, "project.delete"))).toEqual(["org_owner"]);
  });

  it("keeps auditors and platform admins read-only for work items", () => {
    for (const role of ["auditor", "platform_admin"] as const) {
      expect(isReadOnlyRole(role)).toBe(true);
      expect(can(role, "task.create")).toBe(false);
      expect(can(role, "task.edit")).toBe(false);
      expect(can(role, "comment.create")).toBe(false);
    }
  });

  it("restricts team members to tasks they are assigned to or reported", () => {
    const mine = { assigneeId: "u_dev", reporterId: "u_elena" };
    const theirs = { assigneeId: "u_aiko", reporterId: "u_elena" };
    expect(can("team_member", "task.edit", { task: mine, userId: "u_dev" })).toBe(true);
    expect(can("team_member", "task.move", { task: theirs, userId: "u_dev" })).toBe(false);
    expect(can("project_manager", "task.edit", { task: theirs, userId: "u_elena" })).toBe(true);
  });

  it("denies unknown routes and allows core ones", () => {
    expect(canAccessRoute("auditor", "/projects/abc")).toBe(true);
    expect(canAccessRoute("team_member", "/audit-logs")).toBe(false);
    expect(canAccessRoute("org_owner", "/")).toBe(false);
  });
});

describe("role-aware navigation", () => {
  const labels = (role: Parameters<typeof navForRole>[0]) => navForRole(role).flatMap((s) => s.items.map((i) => i.label));

  it("hides management modules from team members", () => {
    const l = labels("team_member");
    expect(l).toContain("My Tasks");
    expect(l).not.toContain("Organizations");
    expect(l).not.toContain("Workflow Automation");
    expect(l).not.toContain("Audit Logs");
  });

  it("shows audit logs to auditors but not workflow automation", () => {
    const l = labels("auditor");
    expect(l).toContain("Audit Logs");
    expect(l).not.toContain("Workflow Automation");
  });

  it("gives the platform admin the Organizations module", () => {
    expect(labels("platform_admin")).toContain("Organizations");
  });
});
