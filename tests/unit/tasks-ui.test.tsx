import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { KanbanBoard } from "@/features/tasks/kanban-board";
import { TaskPanel } from "@/features/tasks/task-panel";
import { TasksWorkspace } from "@/features/tasks/tasks-workspace";
import { resetDb } from "@/mock/db";
import { buildSeed } from "@/mock/data/seed";
import { tasksApi } from "@/mock/handlers/tasks";
import type { Task } from "@/types";
import { render } from "@testing-library/react";
import { renderApp, signInAs } from "../utils";

beforeEach(() => resetDb(buildSeed()));
const owner = { role: "org_owner" as const, userId: "u_marcus", orgId: "org_northwind" };

describe("KanbanBoard", () => {
  const t = (id: string, status: Task["status"]): Task => ({
    id, key: id.toUpperCase(), orgId: "o", projectId: "p", title: `Task ${id}`, description: "", status, priority: "high", assigneeId: null, reporterId: "u",
    dueDate: null, labels: [], subtasks: [], comments: [], position: 1000, version: 1, createdAt: "", updatedAt: "",
  });

  it("renders the five required columns with counts and only offers dragging for movable cards", () => {
    render(<KanbanBoard tasks={[t("a", "todo"), t("b", "done")]} people={new Map()} canMove={(x) => x.id === "a"} onMove={jest.fn()} onOpen={jest.fn()} filtersActive={false} />);
    for (const name of [/Backlog, 0 tasks/, /To Do, 1 tasks/, /In Progress, 0 tasks/, /In Review, 0 tasks/, /Done, 1 tasks/]) expect(screen.getByRole("region", { name })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /A Task a.*Space to pick up/ })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /B Task b. Press Enter to open\./ })).toBeInTheDocument();
  });

  it("opens a task with Enter", async () => {
    const onOpen = jest.fn();
    render(<KanbanBoard tasks={[t("a", "todo")]} people={new Map()} canMove={() => true} onMove={jest.fn()} onOpen={onOpen} filtersActive={false} />);
    screen.getByRole("button", { name: /Task a/ }).focus();
    await userEvent.keyboard("{Enter}");
    expect(onOpen).toHaveBeenCalledWith("a");
  });
});

describe("TasksWorkspace", () => {
  it("shows the board for the workspace and filters it", async () => {
    signInAs("org_owner");
    renderApp(<TasksWorkspace />);
    expect(await screen.findByText("Set up Kafka ingestion topics")).toBeInTheDocument();
    await userEvent.type(screen.getByLabelText("Search tasks"), "slotting");
    await waitFor(() => expect(screen.queryByText("Set up Kafka ingestion topics")).toBeNull());
    expect(screen.getByText("Slotting algorithm prototype")).toBeInTheDocument();
  });

  it("switches to the table view and paginates", async () => {
    signInAs("org_owner");
    renderApp(<TasksWorkspace />);
    await screen.findByText("Set up Kafka ingestion topics");
    await userEvent.click(screen.getByRole("button", { name: "Table" }));
    expect(await screen.findByRole("table")).toBeInTheDocument();
    expect(screen.getByText(/1–10 of/)).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Next page" }));
    expect(await screen.findByText(/11–\d+ of/)).toBeInTheDocument();
  });

  it("hides task creation from auditors", async () => {
    signInAs("auditor");
    renderApp(<TasksWorkspace defaultAssignee="all" />);
    await screen.findByText("Set up Kafka ingestion topics");
    expect(screen.queryByRole("button", { name: /New task/ })).toBeNull();
  });

  it("creates a task after validating the form", async () => {
    signInAs("org_owner");
    renderApp(<TasksWorkspace />);
    await screen.findByText("Set up Kafka ingestion topics");
    await userEvent.click(screen.getByRole("button", { name: /New task/ }));
    const dialog = await screen.findByRole("dialog", { name: "New task" });
    await userEvent.click(within(dialog).getByRole("button", { name: "Create task" }));
    expect(await within(dialog).findByText("Choose a project")).toBeInTheDocument();
    await userEvent.type(within(dialog).getByLabelText("Title"), "Write release notes");
    await userEvent.selectOptions(within(dialog).getByLabelText("Project"), screen.getAllByRole("option").find((o) => o.textContent === "Fleet Telemetry Platform")!);
    await userEvent.click(within(dialog).getByRole("button", { name: "Create task" }));
    expect(await screen.findByText("Write release notes")).toBeInTheDocument();
  });
});

describe("TaskPanel", () => {
  async function firstTask() { return (await tasksApi.list(owner, { q: "vehicle health" })).items[0]!; }

  it("warns about unsaved changes and keeps them when the task changes elsewhere, then merges", async () => {
    signInAs("org_owner");
    const task = await firstTask();
    renderApp(<TaskPanel taskId={task.id} onClose={jest.fn()} />);
    const title = await screen.findByLabelText("Title");
    await userEvent.clear(title);
    await userEvent.type(title, "My local rename");
    expect(screen.getByRole("status", { name: "" })).toHaveTextContent("Unsaved changes");

    await userEvent.click(screen.getByRole("button", { name: "Simulate edit by a teammate" }));
    const banner = await screen.findByText("Someone changed this task while you were editing");
    expect(banner).toBeInTheDocument();
    expect(screen.getByLabelText("Title")).toHaveValue("My local rename"); // never silently overwritten

    await userEvent.click(screen.getByRole("button", { name: "Compare changes" }));
    const dialog = await screen.findByRole("dialog", { name: "This task changed while you were editing" });
    expect(within(dialog).getByText("Title")).toBeInTheDocument();
    expect(within(dialog).getByText("Priority")).toBeInTheDocument();
    await userEvent.click(within(dialog).getByRole("button", { name: "Save merged result" }));

    await waitFor(async () => {
      const saved = await tasksApi.get(owner, task.id);
      expect(saved.title).toBe("My local rename");
      expect(saved.priority).not.toBe(task.priority); // teammate's change preserved
    });
  });

  it("opens the conflict dialog when saving against a stale version", async () => {
    signInAs("org_owner");
    const task = await firstTask();
    renderApp(<TaskPanel taskId={task.id} onClose={jest.fn()} />);
    const title = await screen.findByLabelText("Title");
    await userEvent.clear(title);
    await userEvent.type(title, "Stale edit");
    await tasksApi.simulateRemoteEdit(owner, task.id); // change lands without the panel refetching yet
    await userEvent.click(screen.getByRole("button", { name: "Save changes" }));
    expect(await screen.findByRole("dialog", { name: "This task changed while you were editing" })).toBeInTheDocument();
    expect((await tasksApi.get(owner, task.id)).title).toBe(task.title);
  });

  it("is read-only for auditors", async () => {
    signInAs("auditor");
    const task = await firstTask();
    renderApp(<TaskPanel taskId={task.id} onClose={jest.fn()} />);
    expect(await screen.findByText(/Read-only/)).toBeInTheDocument();
    expect(screen.getByLabelText("Title")).toBeDisabled();
    expect(screen.queryByRole("button", { name: "Save changes" })).toBeNull();
  });

  it("asks before discarding unsaved changes", async () => {
    signInAs("org_owner");
    const task = await firstTask();
    const onClose = jest.fn();
    renderApp(<TaskPanel taskId={task.id} onClose={onClose} />);
    await userEvent.type(await screen.findByLabelText("Title"), " edited");
    await userEvent.click(screen.getByRole("button", { name: "Close panel" }));
    expect(onClose).not.toHaveBeenCalled();
    await userEvent.click(await screen.findByRole("button", { name: "Discard changes" }));
    expect(onClose).toHaveBeenCalled();
  });
});
