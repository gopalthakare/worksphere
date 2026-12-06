import { DEMO_PASSWORD } from "@/lib/constants";
import { uid } from "@/lib/utils";
import { ApiError, type ActivityEvent, type AppNotification, type Ctx, type Organization, type Project, type Role, type Task, type User } from "@/types";
import { log, save, simulate, visibleProjects } from "./common";

export interface AuthResult { user: User; orgId: string }

export const authApi = {
  login: (email: string, password: string): Promise<AuthResult> =>
    simulate((db) => {
      const user = db.users.find((u) => u.email.toLowerCase() === email.trim().toLowerCase());
      const org = user && db.orgs.find((o) => o.memberIds.includes(user.id));
      if (!user || !org || db.passwords[user.id] !== password) {
        if (user && org) log(db, { orgId: org.id, userId: user.id, role: user.role }, { type: "auth.failed", message: "failed sign-in attempt (incorrect password)" });
        save();
        throw new ApiError("Incorrect email or password.", 401);
      }
      log(db, { orgId: org.id, userId: user.id, role: user.role }, { type: "auth.login", message: "signed in" });
      save();
      return { user, orgId: org.id };
    }),

  register: (input: { name: string; email: string; password: string; orgName: string }): Promise<AuthResult> =>
    simulate((db) => {
      if (db.users.some((u) => u.email.toLowerCase() === input.email.toLowerCase())) throw new ApiError("An account with this email already exists.", 409);
      const user: User = { id: uid("u"), name: input.name, email: input.email, title: "Workspace owner", role: "org_owner", hue: Math.floor(Math.random() * 360) };
      const slug = input.orgName.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "workspace";
      const org: Organization = { id: uid("org"), name: input.orgName, slug, plan: "Starter", createdAt: new Date().toISOString(), memberIds: [user.id] };
      db.users.push(user);
      db.orgs.push(org);
      db.passwords[user.id] = input.password;
      log(db, { orgId: org.id, userId: user.id, role: "org_owner" }, { type: "member.joined", message: "created the workspace" });
      save();
      return { user, orgId: org.id };
    }),

  forgotPassword: (email: string): Promise<{ sent: true; email: string }> => simulate(() => ({ sent: true as const, email })),

  resetPassword: (token: string): Promise<{ ok: true }> =>
    simulate(() => {
      if (token === "expired") throw new ApiError("This reset link has expired. Request a new one.", 410);
      return { ok: true as const };
    }),

  acceptInvitation: (token: string, input: { name: string; password: string }): Promise<AuthResult> =>
    simulate((db) => {
      if (token === "expired") throw new ApiError("This invitation has expired or was revoked.", 410);
      const org = db.orgs[0]!;
      const user: User = { id: uid("u"), name: input.name, email: `${input.name.split(" ")[0]!.toLowerCase()}.${Math.floor(Math.random() * 900 + 100)}@worksphere.demo`, title: "New member", role: "team_member", hue: Math.floor(Math.random() * 360) };
      db.users.push(user);
      org.memberIds.push(user.id);
      db.passwords[user.id] = input.password;
      log(db, { orgId: org.id, userId: user.id, role: "team_member" }, { type: "member.joined", message: "accepted an invitation" });
      save();
      return { user, orgId: org.id };
    }),
};

export const orgApi = {
  list: (userId: string): Promise<Organization[]> => simulate((db) => db.orgs.filter((o) => o.memberIds.includes(userId))),
};

export interface TeamMember extends User { openTasks: number; projects: number }

export const teamApi = {
  list: (ctx: Ctx): Promise<TeamMember[]> =>
    simulate((db) => {
      const org = db.orgs.find((o) => o.id === ctx.orgId);
      if (!org) throw new ApiError("Workspace not found.", 404);
      return db.users.filter((u) => org.memberIds.includes(u.id)).map((u) => ({
        ...u,
        openTasks: db.tasks.filter((t) => t.orgId === ctx.orgId && t.assigneeId === u.id && t.status !== "done").length,
        projects: db.projects.filter((p) => p.orgId === ctx.orgId && p.memberIds.includes(u.id)).length,
      }));
    }),
};

export const notificationsApi = {
  list: (ctx: Ctx): Promise<AppNotification[]> =>
    simulate((db) => db.notifications.filter((n) => n.orgId === ctx.orgId && n.userId === ctx.userId).sort((a, b) => b.createdAt.localeCompare(a.createdAt))),
  markRead: (ctx: Ctx, id: string): Promise<{ id: string }> =>
    simulate((db) => { const n = db.notifications.find((x) => x.id === id && x.userId === ctx.userId); if (n) n.read = true; save(); return { id }; }),
  markAllRead: (ctx: Ctx): Promise<{ ok: true }> =>
    simulate((db) => { db.notifications.filter((n) => n.orgId === ctx.orgId && n.userId === ctx.userId).forEach((n) => { n.read = true; }); save(); return { ok: true as const }; }),
};

export const activityApi = {
  list: (ctx: Ctx, f: { projectId?: string; taskId?: string; limit?: number; securityOnly?: boolean } = {}): Promise<ActivityEvent[]> =>
    simulate((db) => {
      const visible = new Set(visibleProjects(db, ctx).map((p) => p.id));
      let rows = db.activity.filter((a) => a.orgId === ctx.orgId && (!a.projectId || visible.has(a.projectId)));
      if (f.projectId) rows = rows.filter((a) => a.projectId === f.projectId);
      if (f.taskId) rows = rows.filter((a) => a.taskId === f.taskId);
      if (f.securityOnly) rows = rows.filter((a) => a.type.startsWith("auth.") || a.type === "member.joined");
      return rows.sort((a, b) => b.createdAt.localeCompare(a.createdAt)).slice(0, f.limit ?? 30);
    }),
};

export interface SearchResults { projects: Project[]; tasks: Task[] }
export const searchApi = {
  global: (ctx: Ctx, q: string): Promise<SearchResults> =>
    simulate((db) => {
      const needle = q.trim().toLowerCase();
      if (!needle) return { projects: [], tasks: [] };
      const projects = visibleProjects(db, ctx);
      const ids = new Set(projects.map((p) => p.id));
      return {
        projects: projects.filter((p) => p.name.toLowerCase().includes(needle)).slice(0, 4),
        tasks: db.tasks.filter((t) => t.orgId === ctx.orgId && ids.has(t.projectId) && `${t.key} ${t.title}`.toLowerCase().includes(needle)).slice(0, 6),
      };
    }),
};

export interface PlatformOverview {
  orgs: { id: string; name: string; plan: string; members: number; projects: number; openTasks: number }[];
  totalUsers: number;
  activeProjects: number;
  growth: { month: string; organizations: number }[];
  registrations: { name: string; email: string; role: Role; daysAgo: number }[];
  health: { service: string; status: "operational" | "degraded"; latencyMs: number }[];
  events: (ActivityEvent & { actorName: string; orgName: string })[];
}

export const platformApi = {
  overview: (): Promise<PlatformOverview> =>
    simulate((db) => ({
      orgs: db.orgs.map((o) => ({ id: o.id, name: o.name, plan: o.plan, members: o.memberIds.length, projects: db.projects.filter((p) => p.orgId === o.id).length, openTasks: db.tasks.filter((t) => t.orgId === o.id && t.status !== "done").length })),
      totalUsers: db.users.length,
      activeProjects: db.projects.filter((p) => p.status === "active").length,
      // Synthetic series: clearly labelled as demonstration data in the UI.
      growth: ["Jun", "Jul", "Aug", "Sep", "Oct", "Nov"].map((month, i) => ({ month, organizations: Math.max(1, db.orgs.length - 2 + Math.floor(i / 2)) + (i > 3 ? 1 : 0) })),
      registrations: db.users.slice(-5).reverse().map((u, i) => ({ name: u.name, email: u.email, role: u.role, daysAgo: i * 2 + 1 })),
      health: [
        { service: "API gateway", status: "operational", latencyMs: 42 },
        { service: "Analytics service", status: "operational", latencyMs: 118 },
        { service: "Object storage", status: "degraded", latencyMs: 640 },
        { service: "Email delivery", status: "operational", latencyMs: 210 },
      ],
      events: [...db.activity].sort((a, b) => b.createdAt.localeCompare(a.createdAt)).slice(0, 8).map((e) => ({ ...e, actorName: db.users.find((u) => u.id === e.actorId)?.name ?? "Unknown", orgName: db.orgs.find((o) => o.id === e.orgId)?.name ?? "" })),
    })),
};

export { DEMO_PASSWORD };
