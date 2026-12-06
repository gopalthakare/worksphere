import type { Metadata } from "next";
import { AuthLink, AuthShell } from "@/components/forms/auth-shell";
import { ForgotPasswordForm } from "@/features/auth/recovery-forms";

export const metadata: Metadata = { title: "Forgot password" };

export default function ForgotPasswordPage() {
  return (
    <AuthShell title="Reset your password" subtitle="Enter your email and we’ll send a reset link." footer={<AuthLink href="/login">Back to sign in</AuthLink>}>
      <ForgotPasswordForm />
    </AuthShell>
  );
}
