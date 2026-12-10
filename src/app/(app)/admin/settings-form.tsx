"use client";
import { useState } from "react";
import { ActionForm, FormMessage, SubmitButton, TextField } from "@/components/form";
import { clientName, type NameDisplay } from "@/lib/format";
import type { FormState } from "@/lib/form-state";

const MODES: { value: NameDisplay; label: string }[] = [
  { value: "full", label: "Full name" },
  { value: "first_last_initial", label: "First name + last initial" },
  { value: "initials", label: "Initials" },
];

export function SettingsForm({ action, s }: { action: (p: FormState, d: FormData) => Promise<FormState>; s: { clinic_name: string; attendance_goal: number; client_name_display: NameDisplay } }) {
  const [mode, setMode] = useState(s.client_name_display);
  return (
    <ActionForm action={action} className="flex flex-col gap-4">
      <section className="grid gap-4 rounded-lg border border-line bg-surface p-4 sm:grid-cols-2">
        <TextField label="Clinic name" name="clinic_name" required defaultValue={s.clinic_name} />
        <TextField label="Attendance goal (%)" name="attendance_goal" type="number" min={1} max={100} step="0.5" defaultValue={Math.round(s.attendance_goal * 1000) / 10} hint="Used by the monthly attendance reports." />
      </section>
      <fieldset className="flex flex-col gap-2 rounded-lg border border-line bg-surface p-4">
        <legend className="px-1 font-heading text-lg font-semibold">How client names show</legend>
        <p className="text-muted">Applies to every list, schedule and report. Edit screens still show the full name.</p>
        {MODES.map((m) => (
          <label key={m.value} className="flex items-center gap-3 rounded-md border border-line px-3 py-2 has-[:checked]:border-link has-[:checked]:bg-accent-soft">
            <input type="radio" name="client_name_display" value={m.value} checked={mode === m.value} onChange={() => setMode(m.value)} className="h-4 w-4 accent-[var(--color-link)]" />
            <span className="font-semibold">{m.label}</span>
            <span className="text-muted">e.g. {clientName("Avery", "Lane", m.value)}</span>
          </label>
        ))}
      </fieldset>
      <div className="flex items-center gap-3">
        <SubmitButton>Save settings</SubmitButton>
        <FormMessage />
      </div>
    </ActionForm>
  );
}
