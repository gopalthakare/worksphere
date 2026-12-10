import { expect, type Page } from "@playwright/test";

export async function loginAs(page: Page, role: "Platform Administrator" | "Organization Owner" | "Project Manager" | "Team Member" | "Auditor") {
  await page.goto("/login");
  await page.getByLabel("Email").fill("dev@worksphere.demo");
  await page.getByLabel("Password", { exact: true }).fill("demo1234");
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page.getByRole("heading", { name: "Overview" })).toBeVisible();

  // The desktop role switcher is hidden below the xl breakpoint. On phones,
  // the same mock-only control lives inside the account popover instead.
  const desktopRoleSwitcher = page.getByLabel("Switch role", { exact: true });
  if (await desktopRoleSwitcher.isVisible()) {
    await desktopRoleSwitcher.selectOption({ label: role });
  } else {
    await page.getByRole("button", { name: "Account menu" }).click();
    await page.getByLabel("Switch role (menu)", { exact: true }).selectOption({ label: role });
  }
}

export const column = (page: Page, name: string) => page.getByRole("region", { name: new RegExp(`^${name}, \\d+ tasks`) });
