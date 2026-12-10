"use client";
import { ActionForm, FormMessage, SelectField, SubmitButton, TextField } from "@/components/form";
import type { FormState } from "@/lib/form-state";

export function StartWeekForm({ action, monday, templateId, templates }: {
  action: (p: FormState, d: FormData) => Promise<FormState>; monday: string; templateId: string | null; templates: { id: string; name: string }[];
}) {
  return (
    <ActionForm action={action} className="flex flex-col gap-3 rounded-lg border border-line bg-surface p-4">
      <h2 className="text-lg font-semibold">Start a new week</h2>
      <p className="text-muted">Builds every session for the week from the rotation, client session times, service dates and clinic closures. An existing week is never overwritten.</p>
      <div className="flex flex-wrap items-end gap-4">
        <TextField label="Monday" name="week_start" type="date" required defaultValue={monday} className="w-48" />
        <SelectField label="Rotation" name="template_id" defaultValue={templateId} options={templates.map((t) => ({ value: t.id, label: t.name }))} className="w-40" />
        <SubmitButton>Start week</SubmitButton>
      </div>
      <FormMessage />
    </ActionForm>
  );
}
