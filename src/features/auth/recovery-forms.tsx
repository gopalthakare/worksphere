"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useMutation, useQuery } from "@tanstack/react-query";
import { CheckCircle2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useForm } from "react-hook-form";
import { AuthLink } from "@/components/forms/auth-shell";
import { PasswordInput } from "@/components/forms/password-input";
import { Button } from "@/components/ui/button";
import { Field, Input } from "@/components/ui/form";
import { forgotSchema, inviteSchema, resetSchema, type ForgotValues, type InviteValues, type ResetValues } from "@/lib/validations/auth";
import { authService } from "@/services/auth.service";
import { apiConfig } from "@/services/api/config";
import { useSession } from "@/store/session";

const Err = ({ message }: { message?: string }) => message ? <p role="alert" className="rounded-md bg-danger-soft px-3 py-2 text-sm text-danger">{message}</p> : null;

export function ForgotPasswordForm() {
  const { register, handleSubmit, formState: { errors } } = useForm<ForgotValues>({ resolver: zodResolver(forgotSchema), defaultValues: { email: "" } });
  const send = useMutation({ mutationFn: (v: ForgotValues) => authService.forgotPassword(v.email) });

  if (send.data) {
    return (
      <div role="status" className="rounded-md border border-line p-4 text-sm">
        <CheckCircle2 className="size-5 text-ok" aria-hidden />
        <p className="mt-2 font-medium">Check your inbox</p>
        <p className="mt-1 text-ink-2">{apiConfig.useMock ? "Demo mode simulates password recovery; no email is sent." : "If an account exists, WorkSphere attempts to send a reset link. Check your inbox and spam folder; delivery requires the email provider to be configured."}</p>
        
      </div>
    );
  }
  return (
    <form onSubmit={handleSubmit((v) => send.mutate(v))} noValidate className="space-y-4">
      <Err message={send.error?.message} />
      <Field label="Email" error={errors.email?.message}>{(p) => <Input {...p} type="email" autoComplete="email" {...register("email")} />}</Field>
      <Button type="submit" className="w-full" loading={send.isPending}>Send reset link</Button>
    </form>
  );
}

export function ResetPasswordForm({ token }: { token: string }) {
  const router = useRouter();
  const { register, handleSubmit, formState: { errors } } = useForm<ResetValues>({ resolver: zodResolver(resetSchema), defaultValues: { password: "", confirm: "" } });
  const reset = useMutation({ mutationFn: (v: ResetValues) => authService.resetPassword(token, v.password) });

  if (reset.isSuccess) {
    return (
      <div role="status" className="rounded-md border border-line p-4 text-sm">
        <CheckCircle2 className="size-5 text-ok" aria-hidden />
        <p className="mt-2 font-medium">Password updated</p>
        <p className="mt-1 text-ink-2">Your password reset request has completed. You can now return to sign in. Demo mode uses simulated accounts.</p>
        <Button className="mt-3" onClick={() => router.push("/login")}>Continue to sign in</Button>
      </div>
    );
  }
  return (
    <form onSubmit={handleSubmit((v) => reset.mutate(v))} noValidate className="space-y-4">
      <Err message={reset.error?.message} />
      <Field label="New password" error={errors.password?.message} hint="8+ characters, including a number.">{(p) => <PasswordInput {...p} autoComplete="new-password" {...register("password")} />}</Field>
      <Field label="Confirm password" error={errors.confirm?.message}>{(p) => <PasswordInput {...p} autoComplete="new-password" {...register("confirm")} />}</Field>
      <Button type="submit" className="w-full" loading={reset.isPending}>Update password</Button>
    </form>
  );
}

export function AcceptInvitationForm({ token }: { token: string }) {
  const router = useRouter();
  const { signIn } = useSession();
  const { register, handleSubmit, formState: { errors } } = useForm<InviteValues>({ resolver: zodResolver(inviteSchema), defaultValues: { name: "", password: "" } });
  const invitation = useQuery({ queryKey: ["invitation-preview", token], queryFn: () => authService.invitationDetails(token), enabled: !apiConfig.useMock && token !== "demo" });
  const accept = useMutation({
    mutationFn: (v: InviteValues) => authService.acceptInvitation(token, v),
    onSuccess: (r) => { signIn(r, true); router.replace("/dashboard"); },
  });
  return (
    <form onSubmit={handleSubmit((v) => accept.mutate(v))} noValidate className="space-y-4">
      <Err message={accept.error?.message} />
      {invitation.isLoading && <p className="text-sm text-ink-3">Checking invitation…</p>}
      {invitation.isError && <Err message={invitation.error instanceof Error ? invitation.error.message : "This invitation could not be verified."} />}
      {invitation.data && <div className="rounded-md border border-line bg-surface-2 p-3 text-sm"><p>You are invited to <strong>{invitation.data.organizationName}</strong> as <strong>{invitation.data.role.replace("_", " ")}</strong>.</p><p className="mt-1 text-ink-3">Invitation for {invitation.data.email}</p></div>}
      <Field label="Full name" error={errors.name?.message}>{(p) => <Input {...p} autoComplete="name" {...register("name")} />}</Field>
      <Field label="Create a password or enter your existing account password" error={errors.password?.message} hint="8+ characters, including a number. If you already have an account for the invited email, use its current password.">{(p) => <PasswordInput {...p} autoComplete="new-password" {...register("password")} />}</Field>
      <Button type="submit" className="w-full" loading={accept.isPending} disabled={(!apiConfig.useMock && (!invitation.data || invitation.isError))}>Join workspace</Button>
    </form>
  );
}
