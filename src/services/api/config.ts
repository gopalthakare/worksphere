/** Single source of truth for backend configuration (see .env.example). */
export const apiConfig = {
  baseUrl: process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:4000/api/v1",
  /** When true, services call the in-browser simulation in src/mock instead of HTTP. */
  useMock: (process.env.NEXT_PUBLIC_USE_MOCK ?? "true") !== "false",
  timeoutMs: 15_000,
} as const;
