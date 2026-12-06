import { authApi, type AuthResult } from "@/mock/handlers/misc";
import { api, tokenStore } from "./api/client";
import { apiConfig } from "./api/config";
import { endpoints } from "./api/endpoints";

export type { AuthResult };

let refreshInFlight: Promise<AuthResult> | null = null;

export const authService = {
  async login(email: string, password: string, remember: boolean): Promise<AuthResult> {
    if (apiConfig.useMock) return authApi.login(email, password);
    const { data } = await api.post<AuthResult & { accessToken: string }>(endpoints.auth.login, { email, password, remember });
    tokenStore.set(data.accessToken);
    return data;
  },
  async register(input: { name: string; email: string; password: string; orgName: string }): Promise<AuthResult> {
    if (apiConfig.useMock) return authApi.register(input);
    const { data } = await api.post<AuthResult & { accessToken: string }>(endpoints.auth.register, input);
    tokenStore.set(data.accessToken);
    return data;
  },
  async refresh(): Promise<AuthResult> {
    // React Strict Mode may run the session bootstrap effect twice in development.
    // Share one refresh request so a single-use rotating cookie is not consumed twice.
    if (!refreshInFlight) {
      refreshInFlight = api.post<AuthResult & { accessToken: string }>(endpoints.auth.refresh)
        .then(({ data }) => { tokenStore.set(data.accessToken); return data; })
        .finally(() => { refreshInFlight = null; });
    }
    return refreshInFlight;
  },
  async logout(): Promise<void> {
    tokenStore.set(null);
    if (!apiConfig.useMock) await api.post(endpoints.auth.logout).catch(() => undefined);
  },
  async selectWorkspace(orgId: string): Promise<AuthResult> {
    if (apiConfig.useMock) throw new Error("Workspace selection uses the demo session in mock mode.");
    const { data } = await api.post<AuthResult & { accessToken: string }>(endpoints.auth.selectWorkspace, { orgId });
    tokenStore.set(data.accessToken);
    return data;
  },
  async forgotPassword(email: string) {
    if (apiConfig.useMock) return authApi.forgotPassword(email);
    return (await api.post<{ sent: true; email: string }>(endpoints.auth.forgotPassword, { email })).data;
  },
  async resetPassword(token: string, password: string) {
    if (apiConfig.useMock) return authApi.resetPassword(token);
    return (await api.post<{ ok: true }>(endpoints.auth.resetPassword, { token, password })).data;
  },
  async invitationDetails(token: string): Promise<{ email: string; role: string; organizationName: string; expiresAt: string }> {
    const { data } = await api.get<{ email: string; role: string; organizationName: string; expiresAt: string }>(endpoints.auth.invitationDetails, { params: { token } });
    return data;
  },
  async acceptInvitation(token: string, input: { name: string; password: string }): Promise<AuthResult> {
    if (apiConfig.useMock) return authApi.acceptInvitation(token, input);
    const { data } = await api.post<AuthResult & { accessToken: string }>(endpoints.auth.acceptInvitation, { ...input, token });
    tokenStore.set(data.accessToken);
    return data;
  },
};
