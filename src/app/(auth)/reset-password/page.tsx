import type { Metadata } from "next";
import { AuthLink, AuthShell } from "@/components/forms/auth-shell";
import { ResetPasswordForm } from "@/features/auth/recovery-forms";

export const metadata: Metadata = { title: "Choose a new password" };

export default async function ResetPasswordPage({ searchParams }: { searchParams: Promise<{ token?: string }> }) {
  const { token = "demo" } = await searchParams;
  return (
    <AuthShell title="Choose a new password" subtitle="Use the secure link sent to your email." footer={<AuthLink href="/login">Back to sign in</AuthLink>}>
      <ResetPasswordForm token={token} />
    </AuthShell>
  );
}
