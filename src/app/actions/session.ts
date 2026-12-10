"use server";
import { redirect } from "next/navigation";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { siteUrl } from "@/lib/env";
import { safeNext } from "@/lib/safe-next";
import type { FormState } from "@/lib/form-state";
import { ADMIN_ONLY_MESSAGE } from "@/lib/messages";

const loginSchema = z.object({
  email: z.email("Enter a valid email address"),
  password: z.string().min(1, "Enter your password"),
});

export async function signIn(_: FormState, data: FormData): Promise<FormState> {
  const parsed = loginSchema.safeParse({ email: data.get("email"), password: data.get("password") });
  if (!parsed.success) return { status: "error", fieldErrors: fieldErrors(parsed.error) };
  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithPassword(parsed.data);
  // Same message for unknown email and wrong password.
  if (error) return { status: "error", message: "That email and password don't match. Try again or reset your password." };
  // Admin-only dashboard. RLS returns no profile to anyone else, so this also covers accounts with no profile.
  const { data: isAdmin } = await supabase.rpc("is_admin");
  if (isAdmin !== true) {
    await supabase.auth.signOut();
    return { status: "error", message: ADMIN_ONLY_MESSAGE };
  }
  redirect(safeNext(data.get("next")));
}

export async function requestPasswordReset(_: FormState, data: FormData): Promise<FormState> {
  const parsed = z.object({ email: z.email("Enter a valid email address") }).safeParse({ email: data.get("email") });
  if (!parsed.success) return { status: "error", fieldErrors: fieldErrors(parsed.error) };
  const supabase = await createClient();
  await supabase.auth.resetPasswordForEmail(parsed.data.email, { redirectTo: `${siteUrl}/set-password` });
  // Never reveal whether an account exists.
  return { status: "ok", message: "If that email has an account, a reset link is on its way.", savedAt: Date.now() };
}

const passwordSchema = z
  .object({
    password: z.string().min(10, "Use at least 10 characters").max(72, "Use 72 characters or fewer"),
    confirm: z.string(),
  })
  .refine((v) => v.password === v.confirm, { path: ["confirm"], message: "Passwords don't match" });

export async function setPassword(_: FormState, data: FormData): Promise<FormState> {
  const parsed = passwordSchema.safeParse({ password: data.get("password"), confirm: data.get("confirm") });
  if (!parsed.success) return { status: "error", fieldErrors: fieldErrors(parsed.error) };
  const supabase = await createClient();
  const { error } = await supabase.auth.updateUser({ password: parsed.data.password });
  if (error) return { status: "error", message: "Couldn't set the password. Your link may have expired; ask for a new invite." };
  redirect("/");
}

function fieldErrors(e: z.ZodError): Record<string, string> {
  const out: Record<string, string> = {};
  for (const i of e.issues) out[String(i.path[0])] ??= i.message;
  return out;
}
