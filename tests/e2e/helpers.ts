import { expect, type Page } from "@playwright/test";

export async function loginAs(page: Page, role: "Platform Administrator" | "Organization Owner" | "Project Manager" | "Team Member" | "Auditor") {
  await page.goto("/login");
  await page.getByRole("button", { name: new RegExp(role) }).click();
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page.getByRole("heading", { name: "Overview" })).toBeVisible();
}

export const column = (page: Page, name: string) => page.getByRole("region", { name: new RegExp(`^${name}, \\d+ tasks`) });
