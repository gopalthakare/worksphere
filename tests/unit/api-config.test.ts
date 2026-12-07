import { apiConfig } from "@/services/api/config";

describe("test API configuration", () => {
  it("uses deterministic in-memory services regardless of local backend settings", () => {
    expect(apiConfig.useMock).toBe(true);
  });
});
