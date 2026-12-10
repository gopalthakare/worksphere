/** Single source of truth for backend configuration (see .env.example). */
export const apiConfig = {
  baseUrl: process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:4000/api/v1",
  /** Explicitly enabled only for tests or local development; production defaults to the authenticated API. */
  useMock: (process.env.NEXT_PUBLIC_USE_MOCK ?? (process.env.NODE_ENV === "test" ? "true" : "false")) === "true",
  timeoutMs: 15_000,
} as const;
