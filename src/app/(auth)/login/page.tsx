import type { Metadata } from "next";
import { apiConfig } from "@/services/api/config";
import { AuthLink, AuthShell } from "@/components/forms/auth-shell";
import { LoginForm } from "@/features/auth/login-form";

export const metadata: Metadata = { title: "Sign in" };

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ next?: string }> }) {
  const { next } = await searchParams;
  return (
    <AuthShell title="Sign in to WorkSphere" subtitle={apiConfig.useMock ? "Use a demo account below, or create your own workspace." : "Sign in to your WorkSphere workspace."} footer={<>New here? <AuthLink href="/register">Create a workspace</AuthLink></>}>
      <LoginForm next={next} />
    </AuthShell>
  );
}
