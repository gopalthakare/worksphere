import type { Metadata } from "next";
import { AuthLink, AuthShell } from "@/components/forms/auth-shell";
import { LoginForm } from "@/features/auth/login-form";

export const metadata: Metadata = { title: "Sign in" };

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ next?: string }> }) {
  const { next } = await searchParams;
  return (
    <AuthShell title="Sign in to WorkSphere" subtitle="Pick up where your team left off." footer={<>New to WorkSphere? <AuthLink href="/register">Create a workspace</AuthLink></>}>
      <LoginForm next={next} />
    </AuthShell>
  );
}
