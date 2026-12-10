"use client";
import { ActionForm, FormMessage, SubmitButton, TextField } from "@/components/form";
import type { FormState } from "@/lib/form-state";

export function SettingsForm({ action, s }: { action: (p: FormState, d: FormData) => Promise<FormState>; s: { clinic_name: string; attendance_goal: number } }) {
  return (
    <ActionForm action={action} className="flex flex-col gap-4">
      <section className="grid gap-4 rounded-lg border border-line bg-surface p-4 sm:grid-cols-2">
        <TextField label="Clinic name" name="clinic_name" required defaultValue={s.clinic_name} />
        <TextField label="Attendance goal (%)" name="attendance_goal" type="number" min={1} max={100} step="0.5" defaultValue={Math.round(s.attendance_goal * 1000) / 10} hint="Used by the monthly attendance reports." />
      </section>
      <p className="rounded-lg border border-line bg-surface p-4 text-muted">
        Clients are stored by their code only (e.g. KaLo). No client names are kept in the dashboard, so every list, schedule and PDF shows codes.
      </p>
      <div className="flex items-center gap-3">
        <SubmitButton>Save settings</SubmitButton>
        <FormMessage />
      </div>
    </ActionForm>
  );
}
