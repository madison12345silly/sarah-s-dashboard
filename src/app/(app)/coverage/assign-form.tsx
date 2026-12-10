"use client";
import { ActionForm, FormMessage, SelectField, SubmitButton } from "@/components/form";
import type { FormState } from "@/lib/form-state";

export function AssignForm({ action, options, label }: { action: (p: FormState, d: FormData) => Promise<FormState>; options: { id: string; name: string }[]; label: string }) {
  if (!options.length) return <p className="text-sm font-medium text-danger">⚠ No available RBT fits this session</p>;
  return (
    <ActionForm action={action} className="flex flex-wrap items-end gap-2">
      <SelectField label={label} name="staff_id" blank="Choose an RBT…" options={options.map((o) => ({ value: o.id, label: o.name }))} className="w-56" />
      <SubmitButton>Assign</SubmitButton>
      <FormMessage />
    </ActionForm>
  );
}
