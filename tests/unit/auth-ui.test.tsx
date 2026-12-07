
import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { LoginForm } from "@/features/auth/login-form";
import {
  ForgotPasswordForm,
  ResetPasswordForm,
} from "@/features/auth/recovery-forms";
import { DEMO_PASSWORD } from "@/lib/constants";
import { resetDb } from "@/mock/db";
import { buildSeed } from "@/mock/data/seed";
import { nav, renderApp } from "../utils";

beforeEach(() => {
  resetDb(buildSeed());
  nav.push.mockClear();
  nav.replace.mockClear();
});

describe("LoginForm", () => {
  it("shows validation messages and does not call the API for empty input", async () => {
    renderApp(<LoginForm />, { gated: false });

    await userEvent.click(screen.getByRole("button", { name: "Sign in" }));

    expect(await screen.findByText("Enter your email address")).toBeInTheDocument();
    expect(screen.getByText("Enter your password")).toBeInTheDocument();
    expect(nav.replace).not.toHaveBeenCalled();
  });

  it("shows an error for wrong credentials", async () => {
    renderApp(<LoginForm />, { gated: false });

    await userEvent.type(screen.getByLabelText("Email"), "dev@worksphere.demo");
    await userEvent.type(screen.getByLabelText("Password"), "wrong-password");
    await userEvent.click(screen.getByRole("button", { name: "Sign in" }));

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Incorrect email or password."
    );
  });

  it("signs in with a demo account, stores the session and redirects", async () => {
    renderApp(<LoginForm next="/tasks" />, { gated: false });

    await userEvent.type(screen.getByLabelText("Email"), "dev@worksphere.demo");
    await userEvent.type(screen.getByLabelText("Password"), DEMO_PASSWORD);
    await userEvent.click(screen.getByRole("button", { name: "Sign in" }));

    await waitFor(() => expect(nav.replace).toHaveBeenCalledWith("/tasks"));

    expect(
      JSON.parse(window.localStorage.getItem("worksphere.session.v1")!).role
    ).toBe("team_member");
  });

  it("fills demo credentials from the role shortcuts and toggles password visibility", async () => {
    renderApp(<LoginForm />, { gated: false });

    await userEvent.click(screen.getByRole("button", { name: /Auditor/ }));

    expect(screen.getByLabelText("Email")).toHaveValue("sofia@worksphere.demo");

    const pw = screen.getByLabelText("Password");

    expect(pw).toHaveAttribute("type", "password");

    await userEvent.click(
      screen.getByRole("button", { name: "Show password" })
    );

    expect(pw).toHaveAttribute("type", "text");
  });
});

describe("recovery forms", () => {
  it("shows the demo-mode recovery confirmation without revealing account existence", async () => {
    renderApp(<ForgotPasswordForm />, { gated: false });

    await userEvent.type(
      screen.getByLabelText("Email"),
      "someone@example.com"
    );

    await userEvent.click(
      screen.getByRole("button", { name: "Send reset link" })
    );

    expect(await screen.findByText("Check your inbox")).toBeInTheDocument();

    expect(
      screen.getByText(
        "Demo mode simulates password recovery; no email is sent."
      )
    ).toBeInTheDocument();
  });

  it("flags mismatched passwords and surfaces an expired reset link", async () => {
    renderApp(<ResetPasswordForm token="expired" />, { gated: false });

    await userEvent.type(screen.getByLabelText("New password"), "abcdefg1");
    await userEvent.type(screen.getByLabelText("Confirm password"), "abcdefg2");

    await userEvent.click(
      screen.getByRole("button", { name: "Update password" })
    );

    expect(
      await screen.findByText("Passwords don’t match")
    ).toBeInTheDocument();

    await userEvent.clear(screen.getByLabelText("Confirm password"));
    await userEvent.type(screen.getByLabelText("Confirm password"), "abcdefg1");

    await userEvent.click(
      screen.getByRole("button", { name: "Update password" })
    );

    expect(await screen.findByRole("alert")).toHaveTextContent("expired");
  });
});
