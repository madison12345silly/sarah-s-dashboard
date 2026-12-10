"use client";
import { ActionForm, FormMessage, SubmitButton, TextField } from "@/components/form";
import type { FormState } from "@/lib/form-state";

export function StaffPrivateForm({ action, birth_date, cert_number }: { action: (p: FormState, d: FormData) => Promise<FormState>; birth_date: string | null; cert_number: string | null }) {
  return (
    <ActionForm action={action} className="flex flex-col gap-4 rounded-lg border border-line bg-surface">
      <div className="border-b border-line px-4 py-3">
        <h2 className="font-semibold">Private (admins only)</h2>
        <p className="text-muted">Certification number and full birth date. Schedulers and staff never see these.</p>
      </div>
      <div className="grid gap-4 px-4 sm:grid-cols-2 lg:grid-cols-3">
        <TextField label="Certification number" name="cert_number" defaultValue={cert_number} autoComplete="off" />
        <TextField label="Birth date" name="birth_date" type="date" defaultValue={birth_date} />
      </div>
      <div className="flex items-center gap-3 border-t border-line px-4 py-3">
        <SubmitButton variant="secondary">Save private details</SubmitButton>
        <FormMessage />
      </div>
    </ActionForm>
  );
}
