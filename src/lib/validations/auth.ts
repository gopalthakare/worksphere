import { z } from "zod";

const email = z.string().trim().min(1, "Enter your email address").pipe(z.email("Enter a valid email address"));
const password = z.string().min(8, "Use at least 8 characters");

export const loginSchema = z.object({
  email,
  password: z.string().min(1, "Enter your password"),
  remember: z.boolean(),
});

export const registerSchema = z.object({
  name: z.string().trim().min(2, "Enter your full name"),
  orgName: z.string().trim().min(2, "Name your organization"),
  email,
  password: password.regex(/[0-9]/, "Include at least one number"),
  terms: z.boolean().refine((v) => v, "Accept the terms to continue"),
});

export const forgotSchema = z.object({ email });

export const resetSchema = z.object({
  password: password.regex(/[0-9]/, "Include at least one number"),
  confirm: z.string().min(1, "Confirm your password"),
}).refine((v) => v.password === v.confirm, { path: ["confirm"], message: "Passwords don’t match" });

export const inviteSchema = z.object({
  name: z.string().trim().min(2, "Enter your full name"),
  password: password.regex(/[0-9]/, "Include at least one number"),
});

export type LoginValues = z.infer<typeof loginSchema>;
export type RegisterValues = z.infer<typeof registerSchema>;
export type ForgotValues = z.infer<typeof forgotSchema>;
export type ResetValues = z.infer<typeof resetSchema>;
export type InviteValues = z.infer<typeof inviteSchema>;
