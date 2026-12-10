import type { Metadata } from "next";
import { ActionForm, FormMessage, SubmitButton, TextField } from "@/components/form";
import { PageHeader } from "@/components/ui";
import { setPassword } from "@/app/actions/session";

export const metadata: Metadata = { title: "Set password" };

export default function SetPasswordPage() {
  return (
    <>
      <PageHeader title="Set your password" description="Choose a password you'll use to sign in from now on." />
      <div className="max-w-sm p-4 md:p-6">
        <ActionForm action={setPassword} className="flex flex-col gap-4">
          <FormMessage />
          <TextField label="New password" name="password" type="password" autoComplete="new-password" hint="At least 10 characters." />
          <TextField label="Confirm password" name="confirm" type="password" autoComplete="new-password" />
          <SubmitButton>Save password</SubmitButton>
        </ActionForm>
      </div>
    </>
  );
}
