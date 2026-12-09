
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { AppShell } from "@/components/layout/app-shell";
import { NavList } from "@/components/navigation/sidebar";
import { ErrorState } from "@/components/feedback/states";
import { resetDb } from "@/mock/db";
import { buildSeed } from "@/mock/data/seed";
import {
  nav,
  renderApp,
  setPathname,
  signInAs,
} from "../utils";

beforeEach(() => {
  resetDb(buildSeed());
  nav.replace.mockClear();
});

describe("NavList", () => {
  it("renders ready modules as navigation links", () => {
    render(<NavList role="org_owner" />);

    expect(screen.getByRole("link", { name: "Projects" })).toHaveAttribute(
      "href",
      "/projects"
    );

    expect(screen.getByRole("link", { name: "Milestones" })).toHaveAttribute(
      "href",
      "/milestones"
    );
  });

  it("differs per role", () => {
    const { unmount } = render(<NavList role="team_member" />);

    expect(screen.queryByText("Organizations")).toBeNull();

    unmount();

    render(<NavList role="platform_admin" />);

    expect(screen.getByText("Organizations")).toBeInTheDocument();
  });
});

describe("AppShell route access", () => {
  it("redirects anonymous visitors to the login page with a return path", async () => {
    setPathname("/projects");

    renderApp(
      <AppShell>
        <p>secret</p>
      </AppShell>,
      { gated: false }
    );

    await waitFor(() =>
      expect(nav.replace).toHaveBeenCalledWith(
        "/login?next=%2Fprojects"
      )
    );

    expect(screen.queryByText("secret")).toBeNull();
  });

  it("shows an access-denied page for routes the role cannot open", async () => {
    signInAs("team_member");
    setPathname("/audit-logs");

    renderApp(
      <AppShell>
        <p>secret</p>
      </AppShell>,
      { gated: false }
    );

    expect(
      await screen.findByText("You don’t have access to this page")
    ).toBeInTheDocument();

    expect(screen.queryByText("secret")).toBeNull();
  });

  it("renders the page and switches roles from the topbar", async () => {
    signInAs("org_owner");
    setPathname("/dashboard");

    renderApp(
      <AppShell>
        <p>page body</p>
      </AppShell>,
      { gated: false }
    );

    expect(await screen.findByText("page body")).toBeInTheDocument();

    await userEvent.selectOptions(
      screen.getByLabelText("Switch role"),
      "auditor"
    );

    await waitFor(() =>
      expect(
        JSON.parse(window.localStorage.getItem("worksphere.session.v1")!).role
      ).toBe("auditor")
    );

    expect(
      screen.queryByRole("link", { name: "Workflow Automation" })
    ).toBeNull();
  });
});

describe("ErrorState", () => {
  it("shows the message and calls retry", async () => {
    const retry = jest.fn();

    render(<ErrorState error={new Error("Boom")} onRetry={retry} />);

    expect(screen.getByRole("alert")).toHaveTextContent("Boom");

    await userEvent.click(screen.getByRole("button", { name: /Retry/ }));

    expect(retry).toHaveBeenCalledTimes(1);
  });
});
