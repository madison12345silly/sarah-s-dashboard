"use client";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { ActionForm, FormMessage, SubmitButton, TextField } from "@/components/form";
import { signIn } from "@/app/actions/session";
import { ADMIN_ONLY_MESSAGE } from "@/lib/messages";

export function LoginForm() {
  const params = useSearchParams();
  const next = params.get("next") ?? "/";
  const linkError = params.get("error") === "link";
  const adminOnly = params.get("error") === "admin-only";
  return (
    <ActionForm action={signIn} className="flex flex-col gap-4">
      <input type="hidden" name="next" value={next} />
      {linkError && (
        <p role="alert" className="rounded-md border border-danger bg-danger-soft px-3 py-2 text-danger">
          That link has expired or was already used. Ask for a new invite, or reset your password.
        </p>
      )}
      {adminOnly && (
        <p role="alert" className="rounded-md border border-danger bg-danger-soft px-3 py-2 text-danger">
          {ADMIN_ONLY_MESSAGE}
        </p>
      )}
      <FormMessage />
      <TextField label="Email" name="email" type="email" autoComplete="username" />
      <TextField label="Password" name="password" type="password" autoComplete="current-password" />
      <SubmitButton>Sign in</SubmitButton>
      <Link href="/forgot-password" className="text-link underline-offset-2 hover:underline">
        Forgot your password?
      </Link>
    </ActionForm>
  );
}
