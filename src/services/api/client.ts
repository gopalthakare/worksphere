import axios, { AxiosError } from "axios";
import { ApiError, ConflictError, type Task } from "@/types";
import { apiConfig } from "./config";

/**
 * Token holder for the future access-token + refresh-token-rotation flow.
 * In demo mode nothing is ever stored here; the real login endpoint will populate it.
 */
export const tokenStore = {
  access: null as string | null,
  set(access: string | null) { this.access = access; },
};

let refreshing: Promise<string | null> | null = null;
export const authEvents = { onSessionExpired: () => {} };

export const createClient = (baseURL: string) => {
  const instance = axios.create({ baseURL, timeout: apiConfig.timeoutMs, withCredentials: true });

  instance.interceptors.request.use((cfg) => {
    if (tokenStore.access) cfg.headers.set("Authorization", `Bearer ${tokenStore.access}`);
    return cfg;
  });

  instance.interceptors.response.use(
    (r) => r,
    async (error: AxiosError<{ message?: string; current?: Task; error?: { message?: string } }>) => {
      const original = error.config as (typeof error.config & { _retried?: boolean }) | undefined;
      if (error.response?.status === 401 && original && !original._retried && !original.url?.includes("/auth/")) {
        original._retried = true;
        // Refresh-token rotation: the httpOnly refresh cookie is exchanged for a new access token.
        refreshing ??= instance.post<{ accessToken: string }>("/auth/refresh").then((r) => r.data.accessToken).catch(() => null).finally(() => { refreshing = null; });
        const token = await refreshing;
        if (token) { tokenStore.set(token); return instance(original); }
        tokenStore.set(null);
        authEvents.onSessionExpired();
      }
      if (error.response?.status === 409 && error.response.data?.current) throw new ConflictError(error.response.data.current);
      throw new ApiError(error.response?.data?.error?.message ?? error.response?.data?.message ?? error.message ?? "Network error", error.response?.status ?? 0);
    },
  );
  return instance;
};

export const api = createClient(apiConfig.baseUrl);
