/** Route table for the Express API; analytics are proxied securely to FastAPI server-side. */
export const endpoints = {
  auth: {
    login: "/auth/login",
    register: "/auth/register",
    refresh: "/auth/refresh",
    selectWorkspace: "/auth/select-workspace",
    logout: "/auth/logout",
    forgotPassword: "/auth/forgot-password",
    resetPassword: "/auth/reset-password",
    invitationDetails: "/invitations/preview",
    acceptInvitation: "/invitations/accept",
  },
  organizations: { list: "/organizations" },
  projects: {
    list: (org: string) => `/organizations/${org}/projects`,
    detail: (org: string, id: string) => `/organizations/${org}/projects/${id}`,
    archive: (org: string, id: string) => `/organizations/${org}/projects/${id}/archive`,
  },
  tasks: {
    list: (org: string) => `/organizations/${org}/tasks`,
    detail: (org: string, id: string) => `/organizations/${org}/tasks/${id}`,
    move: (org: string, id: string) => `/organizations/${org}/tasks/${id}/move`,
    comments: (org: string, id: string) => `/organizations/${org}/tasks/${id}/comments`,
  },
  team: {
    list: (org: string) => `/organizations/${org}/members`,
    invitations: (org: string) => `/organizations/${org}/members/invitations`,
    invite: (org: string) => `/organizations/${org}/members/invitations`,
    revokeInvitation: (org: string, id: string) => `/organizations/${org}/members/invitations/${id}`,
    updateRole: (org: string, userId: string) => `/organizations/${org}/members/${userId}/role`,
    removeMember: (org: string, userId: string) => `/organizations/${org}/members/${userId}`,
  },
  workflows: {
    list: (org: string) => `/organizations/${org}/workflows`,
    rule: (org: string, id: string) => `/organizations/${org}/workflows/${id}`,
    runs: (org: string, id: string) => `/organizations/${org}/workflows/${id}/runs`,
  },
  notifications: {
    list: (org: string) => `/organizations/${org}/notifications`,
    read: (org: string, id: string) => `/organizations/${org}/notifications/${id}/read`,
    readAll: (org: string) => `/organizations/${org}/notifications/read-all`,
  },
  activity: { list: (org: string) => `/organizations/${org}/activity` },
  search: (org: string) => `/organizations/${org}/search`,
  platform: { overview: "/platform/overview" },
  analytics: {
    summary: (org: string) => `/organizations/${org}/analytics/summary`,
    workload: (org: string) => `/organizations/${org}/analytics/workload`,
    cycleTime: (org: string) => `/organizations/${org}/analytics/cycle-time`,
    delivery: (org: string) => `/organizations/${org}/analytics/delivery`,
    projectHealth: (org: string, project: string) => `/organizations/${org}/analytics/projects/${project}/health`,
  },
} as const;
