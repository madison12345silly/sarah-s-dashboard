"use client";
import { ActionForm, Checkbox, FormMessage, SelectField, SubmitButton, TextField } from "@/components/form";
import type { FormState } from "@/lib/form-state";

type Action = (p: FormState, d: FormData) => Promise<FormState>;

export function CalendarForm({ action }: { action: Action }) {
  return (
    <ActionForm action={action} resetOnSuccess className="flex flex-col gap-4 rounded-lg border border-line bg-surface p-4">
      <div>
        <h2 className="text-lg font-semibold">Add a holiday or closure</h2>
        <p className="text-muted">If the clinic is closed, every session that day becomes Clinic closed, including in weeks already started. Closed weeks don&apos;t change.</p>
      </div>
      <div className="flex flex-wrap items-end gap-4">
        <TextField label="Date" name="date" type="date" required className="w-48" />
        <TextField label="Name" name="name" required className="w-64" placeholder="e.g. Snow day" />
        <SelectField label="Kind" name="kind" defaultValue="closure" options={[{ value: "closure", label: "Closure" }, { value: "holiday", label: "Holiday" }]} className="w-36" />
        <div className="pb-2"><Checkbox label="Clinic is closed" name="closes_clinic" defaultChecked /></div>
        <SubmitButton>Add date</SubmitButton>
      </div>
      <FormMessage />
    </ActionForm>
  );
}

export function RemoveDayForm({ action, label }: { action: Action; label: string }) {
  return (
    <ActionForm action={action} className="flex items-center gap-2">
      <button type="submit" aria-label={label} className="rounded-full border border-field px-3 py-0.5 text-sm font-semibold text-danger hover:bg-danger-soft">Remove</button>
      <FormMessage />
    </ActionForm>
  );
}
