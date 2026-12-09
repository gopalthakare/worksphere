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
import { loginSchema, type LoginValues } from "@/lib/validations/auth";
import { authService } from "@/services/auth.service";
import { useSession } from "@/store/session";

export function LoginForm({ next }: { next?: string }) {
  const router = useRouter();
  const { status, signIn } = useSession();
  const { register, handleSubmit, formState: { errors } } = useForm<LoginValues>({
    resolver: zodResolver(loginSchema), defaultValues: { email: "", password: "", remember: true },
  });
  const target = next && next.startsWith("/") && !next.startsWith("//") ? next : "/dashboard";

  useEffect(() => { if (status === "authenticated") router.replace(target); }, [status, router, target]);

  const login = useMutation({
    mutationFn: (v: LoginValues) => authService.login(v.email, v.password, v.remember),
    onSuccess: (result, v) => { signIn(result, v.remember); router.replace(target); },
  });


  return (
    <div>
      <form onSubmit={handleSubmit((v) => login.mutate(v))} noValidate className="space-y-5">
        {login.error && <p role="alert" className="rounded-md bg-danger-soft px-3 py-2 text-sm text-danger">{login.error.message}</p>}
        <Field label="Email" error={errors.email?.message}>{(p) => <Input {...p} type="email" autoComplete="email" placeholder="you@company.com" {...register("email")} />}</Field>
        <Field label="Password" error={errors.password?.message}>{(p) => <PasswordInput {...p} autoComplete="current-password" {...register("password")} />}</Field>
        <div className="flex items-center justify-between text-[13px]">
          <label className="flex items-center gap-2 text-ink-2"><input type="checkbox" className="size-4 rounded border-[#cbd4e5] accent-[#315bd2]" {...register("remember")} />Remember me</label>
          <AuthLink href="/forgot-password">Forgot password?</AuthLink>
        </div>
        <Button type="submit" className="mt-1 h-11 w-full rounded-xl bg-[#315bd2] shadow-[0_8px_18px_-8px_rgba(49,91,210,0.65)] hover:bg-[#254cbf]" loading={login.isPending}>Sign in</Button>
      </form>

    </div>
  );
}
