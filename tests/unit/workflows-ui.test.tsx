import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { WorkflowsView } from "@/features/workflows/workflows-view";
import { resetDb } from "@/mock/db";
import { buildSeed } from "@/mock/data/seed";
import { workflowService, type WorkflowRule } from "@/services/workflow.service";
import { signInAs, renderApp } from "../utils";

jest.mock("@/services/workflow.service", () => ({
  workflowService: {
    list: jest.fn(),
    create: jest.fn(),
    update: jest.fn(),
    remove: jest.fn(),
    runs: jest.fn(),
  },
}));

const list = jest.mocked(workflowService.list);
const create = jest.mocked(workflowService.create);

beforeEach(() => {
  resetDb(buildSeed());
  signInAs("org_owner");
  list.mockResolvedValue([]);
  create.mockReset();
});

test("shows a clean empty state when the workspace has no automation rules", async () => {
  renderApp(<WorkflowsView />);
  expect(await screen.findByText("No automations yet")).toBeInTheDocument();
  expect(screen.queryByText(/automation engine not connected/i)).not.toBeInTheDocument();
  expect(screen.queryByText(/local drafts only/i)).not.toBeInTheDocument();
});

test("creates an active workflow rule through the workflow service", async () => {
  const created: WorkflowRule = {
    id: "rule-1", name: "Overdue follow-up", triggerEvent: "task.overdue", action: "notify_assignee",
    enabled: true, createdAt: new Date().toISOString(), updatedAt: new Date().toISOString(), latestRun: null,
  };
  create.mockResolvedValue(created);
  renderApp(<WorkflowsView />);

  await userEvent.click(await screen.findByRole("button", { name: "Create your first automation" }));
  const dialog = await screen.findByRole("dialog", { name: "Create automation" });
  await userEvent.type(within(dialog).getByLabelText("Automation name"), "Overdue follow-up");
  await userEvent.selectOptions(within(dialog).getByRole("combobox", { name: "When this happens" }), "task.overdue");
  await userEvent.selectOptions(within(dialog).getByRole("combobox", { name: "Then do this" }), "notify_assignee");
  await userEvent.click(within(dialog).getByRole("button", { name: "Create automation" }));

  await waitFor(() => expect(create).toHaveBeenCalledWith("org_northwind", {
    name: "Overdue follow-up", triggerEvent: "task.overdue", action: "notify_assignee",
  }));
  expect(await screen.findByText("Automation activated")).toBeInTheDocument();
});
