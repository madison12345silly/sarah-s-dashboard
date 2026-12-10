"use client";
import { ActionForm, FormMessage, SelectField, SubmitButton, TextArea, TextField } from "@/components/form";
import type { FormState } from "@/lib/form-state";

type Action = (p: FormState, d: FormData) => Promise<FormState>;

export function TimeOffForm({ action, staff, codes, today }: {
  action: Action; staff: { id: string; name: string }[]; codes: { id: string; label: string; code: string; blocks: boolean }[]; today: string;
}) {
  return (
    <ActionForm action={action} resetOnSuccess className="flex flex-col gap-4 rounded-lg border border-line bg-surface p-4">
      <div>
        <h2 className="text-lg font-semibold">Add time off or an attendance code</h2>
        <p className="text-muted">Codes marked &ldquo;out&rdquo; take the person off the schedule for that time, so their sessions show as conflicts and the RBT picker skips them.</p>
      </div>
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <SelectField label="Staff member" name="staff_id" required blank="Choose…" options={staff.map((s) => ({ value: s.id, label: s.name }))} />
        <SelectField label="Code" name="code_id" required blank="Choose…" options={codes.map((c) => ({ value: c.id, label: `${c.label} (${c.code})${c.blocks ? " · out" : ""}` }))} />
        <TextField label="Date" name="from" type="date" required defaultValue={today} />
        <TextField label="Through" name="through" type="date" hint="Optional. Adds every weekday in between." />
      </div>
      <div className="flex flex-wrap items-end gap-4">
        <TextField label="From" name="start_time" type="time" className="w-36" />
        <TextField label="To" name="end_time" type="time" className="w-36" />
        <p className="pb-2 text-sm text-muted">Leave both times blank for all day.</p>
      </div>
      <TextArea label="Notes" name="notes" rows={2} />
      <div className="flex flex-wrap items-center gap-3">
        <SubmitButton>Save</SubmitButton>
        <FormMessage />
      </div>
    </ActionForm>
  );
}

export function RemoveForm({ action, label }: { action: Action; label: string }) {
  return (
    <ActionForm action={action} className="flex items-center gap-2">
      <button type="submit" aria-label={label} className="rounded-full border border-field px-3 py-0.5 text-sm font-semibold text-danger hover:bg-danger-soft">
        Remove
      </button>
      <FormMessage />
    </ActionForm>
  );
}
