"use client";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { ActionForm, FormMessage, SubmitButton, TextField } from "@/components/form";
import { signIn } from "@/app/actions/session";

export function LoginForm() {
  const params = useSearchParams();
  const next = params.get("next") ?? "/";
  const linkError = params.get("error") === "link";
  return (
    <ActionForm action={signIn} className="flex flex-col gap-4">
      <input type="hidden" name="next" value={next} />
      {linkError && (
        <p role="alert" className="rounded-md border border-danger bg-danger-soft px-3 py-2 text-danger">
          That link has expired or was already used. Ask an admin to send a new invite, or reset your password.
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
