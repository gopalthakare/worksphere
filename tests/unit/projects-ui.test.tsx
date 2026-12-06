import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { STORAGE_KEYS } from "@/lib/constants";
import { ProjectsView } from "@/features/projects/projects-view";
import { resetDb } from "@/mock/db";
import { buildSeed } from "@/mock/data/seed";
import { renderApp, signInAs } from "../utils";

beforeEach(() => resetDb(buildSeed()));

describe("ProjectsView", () => {
  it("lists only the selected workspace's projects", async () => {
    signInAs("org_owner", "org_helio");
    renderApp(<ProjectsView />, { gated: true });
    expect(await screen.findByText("Patient Intake Modernisation")).toBeInTheDocument();
    expect(screen.queryByText("Fleet Telemetry Platform")).toBeNull();
  });

  it("hides creation controls for roles that cannot create projects", async () => {
    signInAs("team_member");
    renderApp(<ProjectsView />);
    await screen.findByText("Fleet Telemetry Platform");
    expect(screen.queryByRole("button", { name: /New project/ })).toBeNull();
  });

  it("filters by search text and shows an empty state with a way back", async () => {
    signInAs("org_owner");
    renderApp(<ProjectsView />);
    await screen.findByText("Fleet Telemetry Platform");
    await userEvent.type(screen.getByLabelText("Search projects"), "warehouse");
    await waitFor(() => expect(screen.queryByText("Fleet Telemetry Platform")).toBeNull());
    expect(screen.getByText("Warehouse Route Optimizer")).toBeInTheDocument();
    await userEvent.clear(screen.getByLabelText("Search projects"));
    await userEvent.type(screen.getByLabelText("Search projects"), "zzzzz");
    expect(await screen.findByText("No projects match your filters")).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Clear filters" }));
    expect(await screen.findByText("Fleet Telemetry Platform")).toBeInTheDocument();
  });

  it("validates and creates a project", async () => {
    signInAs("org_owner");
    renderApp(<ProjectsView />);
    await screen.findByText("Fleet Telemetry Platform");
    await userEvent.click(screen.getByRole("button", { name: /New project/ }));
    const dialog = await screen.findByRole("dialog", { name: "New project" });
    await userEvent.click(within(dialog).getByRole("button", { name: "Create project" }));
    expect(await within(dialog).findByText("Use at least 3 characters")).toBeInTheDocument();
    await userEvent.type(within(dialog).getByLabelText("Name"), "Vendor Onboarding");
    await userEvent.click(within(dialog).getByRole("button", { name: "Create project" }));
    await waitFor(() => expect(screen.queryByRole("dialog", { name: "New project" })).toBeNull());
    expect(await screen.findByText("Vendor Onboarding")).toBeInTheDocument();
  });

  it("shows an error state with retry when the API fails", async () => {
    signInAs("org_owner");
    window.localStorage.setItem(STORAGE_KEYS.failApi, "1");
    renderApp(<ProjectsView />);
    expect(await screen.findByRole("alert")).toHaveTextContent("Simulated server error");
    window.localStorage.removeItem(STORAGE_KEYS.failApi);
    await userEvent.click(screen.getByRole("button", { name: /Retry/ }));
    expect(await screen.findByText("Fleet Telemetry Platform")).toBeInTheDocument();
  });
});
