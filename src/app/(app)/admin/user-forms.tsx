"use client";
import { ActionForm, FormMessage, SelectField, SubmitButton, TextField } from "@/components/form";
import type { FormState } from "@/lib/form-state";

type Action = (p: FormState, d: FormData) => Promise<FormState>;
export const ROLE_OPTIONS = [
  { value: "staff", label: "Staff: own schedule and time off" },
  { value: "scheduler", label: "Scheduler: schedules, people, imports" },
  { value: "admin", label: "Admin: everything, incl. users and settings" },
];

export function InviteForm({ action, staff }: { action: Action; staff: { value: string; label: string }[] }) {
  return (
    <ActionForm action={action} resetOnSuccess className="flex flex-col gap-4 rounded-lg border border-line bg-surface p-4">
      <h2 className="text-lg font-semibold">Invite someone</h2>
      <div className="grid gap-4 md:grid-cols-3">
        <TextField label="Email" name="email" type="email" autoComplete="off" required />
        <SelectField label="Role" name="role" defaultValue="staff" options={ROLE_OPTIONS} />
        <SelectField label="Staff record" name="staff_id" blank="Not linked" options={staff} hint="Staff logins see only the linked person's schedule." />
      </div>
      <div className="flex items-center gap-3">
        <SubmitButton>Send invite</SubmitButton>
        <FormMessage />
      </div>
    </ActionForm>
  );
}

export function UserRowForm({ action, role, staffId, staff, isMe }: { action: Action; role: string; staffId: string | null; staff: { value: string; label: string }[]; isMe: boolean }) {
  return (
    <ActionForm action={action} className="flex flex-wrap items-end gap-3">
      <SelectField label="Role" name="role" defaultValue={role} options={ROLE_OPTIONS.map((o) => ({ ...o, label: o.label.split(":")[0] }))} className="w-40" />
      <SelectField label="Staff record" name="staff_id" defaultValue={staffId} blank="Not linked" options={staff} className="w-48" />
      <SubmitButton variant="secondary">Save</SubmitButton>
      {isMe && <span className="pb-2 text-xs text-muted">This is you</span>}
      <FormMessage />
    </ActionForm>
  );
}
