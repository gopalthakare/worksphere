import type { Metadata } from "next";
import { AuthLink, AuthShell } from "@/components/forms/auth-shell";
import { RegisterForm } from "@/features/auth/register-form";

export const metadata: Metadata = { title: "Create workspace" };

export default function RegisterPage() {
  return (
    <AuthShell title="Create your workspace" subtitle="Start with an empty organization and invite people later." footer={<>Already have an account? <AuthLink href="/login">Sign in</AuthLink></>}>
      <RegisterForm />
    </AuthShell>
  );
}
