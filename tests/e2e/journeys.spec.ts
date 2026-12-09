import { expect, test } from "@playwright/test";
import { column, loginAs } from "./helpers";

test("protects the app and signs in with valid credentials", async ({ page }) => {
  await page.goto("/projects");
  await expect(page).toHaveURL(/\/login\?next=%2Fprojects/);
  await page.getByLabel("Email").fill("dev@worksphere.demo");
  await page.getByLabel("Password", { exact: true }).fill("demo1234");
  await page.getByRole("button", { name: "Sign in" }).click();
  await page.getByLabel("Switch role", { exact: true }).selectOption({ label: "Organization Owner" });
  await expect(page).toHaveURL(/\/projects$/);
  await expect(page.getByRole("heading", { name: "Projects" })).toBeVisible();
  await page.getByRole("button", { name: "Account menu" }).click();
  await page.getByRole("button", { name: "Sign out" }).click();
  await expect(page).toHaveURL(/\/login/);
});

test("shows validation errors on the login form", async ({ page }) => {
  await page.goto("/login");
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page.getByText("Enter your email address")).toBeVisible();
  await page.getByLabel("Email").fill("dev@worksphere.demo");
  await page.getByLabel("Password", { exact: true }).fill("nope");
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page.getByText("Incorrect email or password.")).toBeVisible();
});

test("each of the five roles gets its own dashboard", async ({ page }) => {
  await loginAs(page, "Organization Owner");
  const expectations: [string, string][] = [
    ["Platform Administrator", "Organization growth"],
    ["Organization Owner", "Team workload"],
    ["Project Manager", "Project health"],
    ["Team Member", "Personal productivity"],
    ["Auditor", "Audit event history"],
  ];
  for (const [role, heading] of expectations) {
    await page.getByLabel("Switch role", { exact: true }).selectOption({ label: role });
    await expect(page.getByRole("heading", { name: heading })).toBeVisible();
  }
  await expect(page.getByRole("link", { name: "Workflow Automation" })).toHaveCount(0);
});

test("switches workspaces and keeps data isolated", async ({ page }) => {
  await loginAs(page, "Organization Owner");
  await page.getByRole("link", { name: "Projects" }).click();
  await expect(page.getByText("Fleet Telemetry Platform")).toBeVisible();
  await page.getByRole("button", { name: /Switch workspace/ }).click();
  await page.getByRole("button", { name: /Helio Health Systems/ }).click();
  await expect(page.getByText("Patient Intake Modernisation")).toBeVisible();
  await expect(page.getByText("Fleet Telemetry Platform")).toHaveCount(0);
});

test("creates, then deletes a project", async ({ page }) => {
  await loginAs(page, "Organization Owner");
  await page.getByRole("link", { name: "Projects" }).click();
  await page.getByRole("button", { name: "New project" }).click();
  await page.getByLabel("Name").fill("E2E Launch Plan");
  await page.getByRole("button", { name: "Create project" }).click();
  await expect(page.getByRole("link", { name: "E2E Launch Plan" })).toBeVisible();
  await page.getByRole("button", { name: "Actions for E2E Launch Plan" }).click();
  await page.getByRole("button", { name: "Delete" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Delete project" }).click();
  await expect(page.getByRole("link", { name: "E2E Launch Plan" })).toHaveCount(0);
});

test("drags a task to another column and the change persists after reload", async ({ page }) => {
  await loginAs(page, "Organization Owner");
  await page.getByRole("link", { name: "My Tasks", exact: true }).click();
  await page.getByLabel("Filter by assignee").selectOption({ label: "Everyone" });
  const card = page.getByRole("button", { name: /Retention policy for raw telemetry/ });
  await expect(card).toBeVisible();
  const done = column(page, "Done");
  const before = Number((await done.getAttribute("aria-label"))!.match(/(\d+) tasks/)![1]);

  const from = await card.boundingBox();
  const to = await done.boundingBox();
  await page.mouse.move(from!.x + from!.width / 2, from!.y + from!.height / 2);
  await page.mouse.down();
  await page.mouse.move(from!.x + 20, from!.y + 20, { steps: 4 });
  await page.mouse.move(to!.x + to!.width / 2, to!.y + 120, { steps: 14 });
  await page.mouse.up();

  await expect(column(page, "Done")).toHaveAttribute("aria-label", `Done, ${before + 1} tasks`);
  // The UI updates optimistically; wait until the simulated API has actually persisted the move.
  await page.waitForFunction(() => JSON.parse(localStorage.getItem("worksphere.db.v1") ?? "{}").tasks?.some((t: { title: string; status: string }) => t.title.startsWith("Retention") && t.status === "done"));
  await page.reload();
  await page.getByLabel("Filter by assignee").selectOption({ label: "Everyone" });
  await expect(column(page, "Done").getByRole("button", { name: /Retention policy/ })).toBeVisible();
});

test("team members can only drag their own tasks", async ({ page }) => {
  await loginAs(page, "Team Member");
  await page.getByRole("link", { name: "My Tasks", exact: true }).click();
  await page.getByLabel("Filter by assignee").selectOption({ label: "Everyone" });
  await expect(page.getByRole("button", { name: /Space to pick up/ }).first()).toBeVisible();
  await expect(page.getByRole("button", { name: /Press Enter to open\./ }).first()).toBeVisible();
});

test("detects a concurrent edit and lets the user compare before saving", async ({ page }) => {
  await loginAs(page, "Organization Owner");
  await page.getByRole("link", { name: "My Tasks", exact: true }).click();
  await page.getByLabel("Filter by assignee").selectOption({ label: "Everyone" });
  await page.getByRole("button", { name: /Build vehicle health scoring service/ }).click();
  const title = page.getByLabel("Title", { exact: true });
  await title.fill("Vehicle health scoring v2");
  await expect(page.getByRole("status").filter({ hasText: "Unsaved changes" })).toBeVisible();
  await page.getByRole("button", { name: "Simulate edit by a teammate" }).click();
  await expect(page.getByText("Someone changed this task while you were editing")).toBeVisible();
  await expect(title).toHaveValue("Vehicle health scoring v2");
  await page.getByRole("button", { name: "Compare changes" }).click();
  await expect(page.getByRole("dialog", { name: "This task changed while you were editing" })).toBeVisible();
  await page.getByRole("button", { name: "Save merged result" }).click();
  await expect(page.getByText("Merged changes saved")).toBeVisible();
});

test("marks notifications as read", async ({ page }) => {
  await loginAs(page, "Team Member");
  const bell = page.getByRole("button", { name: /Notifications, 2 unread/ });
  await bell.click();
  await page.getByRole("button", { name: "Mark all as read" }).click();
  await expect(page.getByRole("button", { name: "Notifications" })).toBeVisible();
});

test("@mobile navigation drawer works on a phone viewport", async ({ page }) => {
  await loginAs(page, "Project Manager");
  await page.getByRole("button", { name: "Open navigation" }).click();
  const nav = page.getByRole("dialog", { name: "Navigation" });
  await nav.getByRole("link", { name: "Projects" }).click();
  await expect(page.getByRole("heading", { name: "Projects" })).toBeVisible();
  await expect(page.getByRole("dialog", { name: "Navigation" })).toHaveCount(0);
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 1);
  expect(overflow).toBe(false);
});
