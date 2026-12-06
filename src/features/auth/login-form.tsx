"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useMutation } from "@tanstack/react-query";
import { useRouter } from "next/navigation";
import { useEffect } from "react";
import { useForm } from "react-hook-form";
import { AuthLink } from "@/components/forms/auth-shell";
import { PasswordInput } from "@/components/forms/password-input";
import { Button } from "@/components/ui/button";
import { Field, Input } from "@/components/ui/form";
import { DEMO_PASSWORD, ROLE_LABELS, ROLES } from "@/lib/constants";
import { loginSchema, type LoginValues } from "@/lib/validations/auth";
import { DEMO_USERS, PERSONA_BY_ROLE } from "@/mock/data/seed";
import { authService } from "@/services/auth.service";
import { apiConfig } from "@/services/api/config";
import { useSession } from "@/store/session";

export function LoginForm({ next }: { next?: string }) {
  const router = useRouter();
  const { status, signIn } = useSession();
  const { register, handleSubmit, setValue, formState: { errors } } = useForm<LoginValues>({
    resolver: zodResolver(loginSchema), defaultValues: { email: "", password: "", remember: true },
  });
  const target = next && next.startsWith("/") && !next.startsWith("//") ? next : "/dashboard";

  useEffect(() => { if (status === "authenticated") router.replace(target); }, [status, router, target]);

  const login = useMutation({
    mutationFn: (v: LoginValues) => authService.login(v.email, v.password, v.remember),
    onSuccess: (result, v) => { signIn(result, v.remember); router.replace(target); },
  });

  const fillDemo = (role: (typeof ROLES)[number]) => {
    const u = DEMO_USERS.find((x) => x.id === PERSONA_BY_ROLE[role])!;
    setValue("email", u.email, { shouldValidate: true });
    setValue("password", DEMO_PASSWORD, { shouldValidate: true });
  };

  return (
    <div>
      <form onSubmit={handleSubmit((v) => login.mutate(v))} noValidate className="space-y-4">
        {login.error && <p role="alert" className="rounded-md bg-danger-soft px-3 py-2 text-sm text-danger">{login.error.message}</p>}
        <Field label="Email" error={errors.email?.message}>{(p) => <Input {...p} type="email" autoComplete="email" placeholder="you@company.com" {...register("email")} />}</Field>
        <Field label="Password" error={errors.password?.message}>{(p) => <PasswordInput {...p} autoComplete="current-password" {...register("password")} />}</Field>
        <div className="flex items-center justify-between text-sm">
          <label className="flex items-center gap-2 text-ink-2"><input type="checkbox" className="size-4 accent-[var(--accent)]" {...register("remember")} />Remember me</label>
          {apiConfig.useMock ? <AuthLink href="/forgot-password">Forgot password?</AuthLink> : <span className="text-xs text-ink-3">Password recovery will be enabled after email setup.</span>}
        </div>
        <Button type="submit" className="w-full" loading={login.isPending}>Sign in</Button>
      </form>

      {apiConfig.useMock && <div className="mt-6 border-t border-line pt-5">
        <p className="text-[13px] font-medium">Demo accounts <span className="font-normal text-ink-3">(password {DEMO_PASSWORD})</span></p>
        <div className="mt-2 grid gap-1.5">
          {ROLES.map((r) => (
            <button key={r} type="button" onClick={() => fillDemo(r)} className="flex items-center justify-between rounded-md border border-line px-3 py-1.5 text-left text-[13px] hover:bg-surface-2">
              <span>{ROLE_LABELS[r]}</span>
              <span className="text-ink-3">{DEMO_USERS.find((u) => u.id === PERSONA_BY_ROLE[r])!.name}</span>
            </button>
          ))}
        </div>
      </div>}
    </div>
  );
}
