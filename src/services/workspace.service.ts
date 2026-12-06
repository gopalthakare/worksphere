import { activityApi, notificationsApi, orgApi, platformApi, searchApi, teamApi, type PlatformOverview, type SearchResults, type TeamMember } from "@/mock/handlers/misc";
import type { ActivityEvent, AppNotification, Ctx, Organization, Role } from "@/types";
import { api } from "./api/client";
import { apiConfig } from "./api/config";
import { endpoints } from "./api/endpoints";

export type { PlatformOverview, SearchResults, TeamMember };

export const orgService = {
  async list(userId: string): Promise<Organization[]> {
    if (apiConfig.useMock) return orgApi.list(userId);
    return (await api.get<Organization[]>(endpoints.organizations.list)).data;
  },
};

export interface OrganizationInvitation {
  id: string;
  email: string;
  role: "project_manager" | "team_member" | "auditor";
  status: "pending" | "accepted" | "expired" | "revoked";
  expiresAt: string;
  createdAt: string;
  invitedByName: string;
}
export interface CreatedInvitation {
  invitation: Pick<OrganizationInvitation, "id" | "email" | "role" | "status" | "expiresAt">;
  acceptUrl?: string;
  delivery: "sent" | "not_configured" | "failed";
}

export const teamService = {
  async list(ctx: Ctx): Promise<TeamMember[]> {
    if (apiConfig.useMock) return teamApi.list(ctx);
    return (await api.get<TeamMember[]>(endpoints.team.list(ctx.orgId))).data;
  },
  async invitations(ctx: Ctx): Promise<OrganizationInvitation[]> {
    if (apiConfig.useMock) return [];
    return (await api.get<OrganizationInvitation[]>(endpoints.team.invitations(ctx.orgId))).data;
  },
  async invite(ctx: Ctx, input: { email: string; role: "project_manager" | "team_member" | "auditor" }): Promise<CreatedInvitation> {
    if (apiConfig.useMock) throw new Error("Member invitations are available in connected API mode.");
    return (await api.post<CreatedInvitation>(endpoints.team.invite(ctx.orgId), input)).data;
  },
  async updateRole(ctx: Ctx, userId: string, role: Exclude<Role, "platform_admin" | "org_owner">): Promise<void> {
    if (apiConfig.useMock) throw new Error("Role management is available in connected API mode.");
    await api.patch(endpoints.team.updateRole(ctx.orgId, userId), { role });
  },
  async removeMember(ctx: Ctx, userId: string): Promise<void> {
    if (apiConfig.useMock) throw new Error("Member management is available in connected API mode.");
    await api.delete(endpoints.team.removeMember(ctx.orgId, userId));
  },
  async revokeInvitation(ctx: Ctx, id: string): Promise<void> {
    if (apiConfig.useMock) throw new Error("Invitation management is available in connected API mode.");
    await api.delete(endpoints.team.revokeInvitation(ctx.orgId, id));
  },
};

export const notificationService = {
  async list(ctx: Ctx): Promise<AppNotification[]> {
    if (apiConfig.useMock) return notificationsApi.list(ctx);
    return (await api.get<AppNotification[]>(endpoints.notifications.list(ctx.orgId))).data;
  },
  async markRead(ctx: Ctx, id: string) {
    if (apiConfig.useMock) return notificationsApi.markRead(ctx, id);
    await api.post(endpoints.notifications.read(ctx.orgId, id));
    return { id };
  },
  async markAllRead(ctx: Ctx) {
    if (apiConfig.useMock) return notificationsApi.markAllRead(ctx);
    await api.post(endpoints.notifications.readAll(ctx.orgId));
    return { ok: true as const };
  },
};

export const activityService = {
  async list(ctx: Ctx, params: { projectId?: string; taskId?: string; limit?: number; securityOnly?: boolean } = {}): Promise<ActivityEvent[]> {
    if (apiConfig.useMock) return activityApi.list(ctx, params);
    return (await api.get<ActivityEvent[]>(endpoints.activity.list(ctx.orgId), { params })).data;
  },
};

export const searchService = {
  async global(ctx: Ctx, q: string): Promise<SearchResults> {
    if (apiConfig.useMock) return searchApi.global(ctx, q);
    return (await api.get<SearchResults>(endpoints.search(ctx.orgId), { params: { q } })).data;
  },
};

export const platformService = {
  async overview(): Promise<PlatformOverview> {
    if (apiConfig.useMock) return platformApi.overview();
    return (await api.get<PlatformOverview>(endpoints.platform.overview)).data;
  },
};
