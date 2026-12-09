import { apiConfig } from "@/services/api/config";

describe("test API configuration", () => {
  it("uses isolated fixtures during unit tests regardless of local backend settings", () => {
    expect(apiConfig.useMock).toBe(true);
  });
});
