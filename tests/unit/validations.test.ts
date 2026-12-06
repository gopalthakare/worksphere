import { loginSchema, registerSchema, resetSchema } from "@/lib/validations/auth";
import { projectSchema, taskSchema } from "@/lib/validations/work";

const project = { name: "Alpha", description: "", ownerId: "u1", memberIds: [], status: "active", priority: "high", startDate: "2026-01-10", dueDate: "2026-02-01" } as const;

describe("auth schemas", () => {
  it("rejects a malformed email and empty password", () => {
    const r = loginSchema.safeParse({ email: "nope", password: "", remember: false });
    expect(r.success).toBe(false);
    const fields = r.error!.issues.map((i) => i.path[0]);
    expect(fields).toEqual(expect.arrayContaining(["email", "password"]));
  });

  it("requires a number in new passwords and accepted terms", () => {
    const r = registerSchema.safeParse({ name: "Ada Lovelace", orgName: "Analytical", email: "ada@example.com", password: "longpassword", terms: false });
    expect(r.success).toBe(false);
    expect(r.error!.issues.map((i) => i.message)).toEqual(expect.arrayContaining(["Include at least one number", "Accept the terms to continue"]));
  });

  it("checks that the confirmation matches", () => {
    const r = resetSchema.safeParse({ password: "abcdefg1", confirm: "abcdefg2" });
    expect(r.success).toBe(false);
    expect(r.error!.issues[0]!.path).toEqual(["confirm"]);
  });
});

describe("work schemas", () => {
  it("accepts a valid project", () => expect(projectSchema.safeParse(project).success).toBe(true));

  it("rejects a due date before the start date", () => {
    const r = projectSchema.safeParse({ ...project, dueDate: "2026-01-01" });
    expect(r.success).toBe(false);
    expect(r.error!.issues[0]!.path).toEqual(["dueDate"]);
  });

  it("requires a title of at least 3 characters and a project for tasks", () => {
    const r = taskSchema.safeParse({ title: "ab", description: "", projectId: "", status: "todo", priority: "low", assigneeId: "", dueDate: "", labels: "", subtasks: [] });
    expect(r.success).toBe(false);
    expect(r.error!.issues.map((i) => i.path[0])).toEqual(expect.arrayContaining(["title", "projectId"]));
  });
});
