"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useMutation } from "@tanstack/react-query";
import { useRouter } from "next/navigation";
import { useForm } from "react-hook-form";
import { PasswordInput } from "@/components/forms/password-input";
import { Button } from "@/components/ui/button";
import { Field, Input } from "@/components/ui/form";
import { registerSchema, type RegisterValues } from "@/lib/validations/auth";
import { authService } from "@/services/auth.service";
import { useSession } from "@/store/session";

export function RegisterForm() {
  const router = useRouter();
  const { signIn } = useSession();
  const { register, handleSubmit, formState: { errors } } = useForm<RegisterValues>({
    resolver: zodResolver(registerSchema), defaultValues: { name: "", orgName: "", email: "", password: "", terms: false },
  });
  const create = useMutation({
    mutationFn: (v: RegisterValues) => authService.register({ name: v.name, email: v.email, password: v.password, orgName: v.orgName }),
    onSuccess: (r) => { signIn(r, true); router.replace("/dashboard"); },
  });

  return (
    <form onSubmit={handleSubmit((v) => create.mutate(v))} noValidate className="space-y-4">
      {create.error && <p role="alert" className="rounded-md bg-danger-soft px-3 py-2 text-sm text-danger">{create.error.message}</p>}
      <Field label="Full name" error={errors.name?.message}>{(p) => <Input {...p} autoComplete="name" {...register("name")} />}</Field>
      <Field label="Organization" error={errors.orgName?.message} hint="You become the owner of a new, empty workspace.">{(p) => <Input {...p} {...register("orgName")} />}</Field>
      <Field label="Work email" error={errors.email?.message}>{(p) => <Input {...p} type="email" autoComplete="email" {...register("email")} />}</Field>
      <Field label="Password" error={errors.password?.message} hint="8+ characters, including a number.">{(p) => <PasswordInput {...p} autoComplete="new-password" {...register("password")} />}</Field>
      <div>
        <label className="flex items-start gap-2 text-sm text-ink-2"><input type="checkbox" className="mt-0.5 size-4 accent-[var(--accent)]" {...register("terms")} />I accept the demo terms of use</label>
        {errors.terms && <p role="alert" className="mt-1 text-[13px] text-danger">{errors.terms.message}</p>}
      </div>
      <Button type="submit" className="w-full" loading={create.isPending}>Create workspace</Button>
    </form>
  );
}
