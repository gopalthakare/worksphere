import type { Metadata } from "next";
import { AuthLink, AuthShell } from "@/components/forms/auth-shell";
import { AcceptInvitationForm } from "@/features/auth/recovery-forms";

export const metadata: Metadata = { title: "Accept invitation" };

export default async function AcceptInvitationPage({ searchParams }: { searchParams: Promise<{ token?: string }> }) {
  const { token = "demo" } = await searchParams;
  return (
    <AuthShell title="Join your WorkSphere workspace" subtitle="Complete your account setup to accept the invitation. If you already have an account for the invited email, enter its current password." footer={<AuthLink href="/login">I already have an account</AuthLink>}>
      <AcceptInvitationForm token={token} />
    </AuthShell>
  );
}
