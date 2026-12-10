import type { Metadata } from "next";
import Link from "next/link";
import { AuthCard } from "@/components/auth-card";
import { ActionForm, FormMessage, SubmitButton, TextField } from "@/components/form";
import { requestPasswordReset } from "@/app/actions/session";

export const metadata: Metadata = { title: "Reset password" };

export default function ForgotPasswordPage() {
  return (
    <AuthCard title="Reset your password">
      <ActionForm action={requestPasswordReset} className="flex flex-col gap-4">
        <FormMessage />
        <TextField label="Email" name="email" type="email" autoComplete="username" />
        <SubmitButton>Send reset link</SubmitButton>
        <Link href="/login" className="text-link underline-offset-2 hover:underline">
          Back to sign in
        </Link>
      </ActionForm>
    </AuthCard>
  );
}
