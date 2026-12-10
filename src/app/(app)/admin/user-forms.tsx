"use client";
import { ActionForm, FormMessage, SubmitButton, TextField } from "@/components/form";
import type { FormState } from "@/lib/form-state";

type Action = (p: FormState, d: FormData) => Promise<FormState>;

export function InviteForm({ action }: { action: Action }) {
  return (
    <ActionForm action={action} resetOnSuccess className="flex flex-col gap-4 rounded-lg border border-line bg-surface p-4">
      <div>
        <h2 className="text-lg font-semibold">Invite another administrator</h2>
        <p className="text-muted">Only for someone who should see everything, such as a backup for when you&apos;re away. RBTs don&apos;t get logins.</p>
      </div>
      <div className="max-w-md">
        <TextField label="Email" name="email" type="email" autoComplete="off" required />
      </div>
      <div className="flex items-center gap-3">
        <SubmitButton>Send invite</SubmitButton>
        <FormMessage />
      </div>
    </ActionForm>
  );
}

export function RemoveAccessForm({ action }: { action: Action }) {
  return (
    <ActionForm action={action} className="flex items-center gap-3">
      <SubmitButton variant="danger">Remove access</SubmitButton>
      <FormMessage />
    </ActionForm>
  );
}
