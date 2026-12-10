"use client";
import { useState } from "react";
import { ActionForm, FormMessage, SelectField, SubmitButton, TextArea, TextField } from "@/components/form";
import { time12 } from "@/lib/format";
import { ADJUSTMENT_KINDS, type AdjustmentKind } from "@/lib/validation/daily";
import type { FormState } from "@/lib/form-state";

type Action = (p: FormState, d: FormData) => Promise<FormState>;
type Session = { id: string; date: string; client: string; label: string; start: string; end: string; status: string | null; adjusted: boolean };

export function AdjustmentForm({ action, days, sessions, staff }: {
  action: Action; days: { date: string; label: string }[]; sessions: Session[]; staff: { id: string; name: string }[];
}) {
  const [day, setDay] = useState(days[0]?.date ?? "");
  const [kind, setKind] = useState<AdjustmentKind>("time_change");
  const today = sessions.filter((s) => s.date === day);
  const needsTimes = kind === "time_change" || kind === "second_session";
  return (
    <ActionForm action={action} resetOnSuccess className="flex flex-col gap-4 rounded-lg border border-line bg-surface p-4">
      <div>
        <h2 className="text-lg font-semibold">Add an adjustment</h2>
        <p className="text-muted">One-off changes for this week only. The rotation isn&apos;t touched, and removing an adjustment puts the session back.</p>
      </div>
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="flex flex-col gap-1">
          <label htmlFor="adj-day" className="font-medium">Day</label>
          <select id="adj-day" value={day} onChange={(e) => setDay(e.target.value)} className="w-full rounded-md border border-field bg-surface px-2.5 py-1.5">
            {days.map((d) => <option key={d.date} value={d.date}>{d.label}</option>)}
          </select>
        </div>
        <SelectField
          key={day}
          label="Session"
          name="session_id"
          required
          blank="Choose…"
          options={today.map((s) => ({
            value: s.id,
            label: `${s.client}${s.label ? " " + s.label : ""} · ${time12(s.start)}–${time12(s.end)}${s.adjusted ? " (already adjusted)" : s.status ? " (no session)" : ""}`,
          }))}
        />
        <div className="flex flex-col gap-1">
          <label htmlFor="adj-kind" className="font-medium">What changed</label>
          <select id="adj-kind" name="kind" value={kind} onChange={(e) => setKind(e.target.value as AdjustmentKind)} className="w-full rounded-md border border-field bg-surface px-2.5 py-1.5">
            {Object.entries(ADJUSTMENT_KINDS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
          </select>
        </div>
        {kind === "second_session" && (
          <SelectField label="RBT" name="staff_id" blank="Same as the first session" options={staff.map((s) => ({ value: s.id, label: s.name }))} />
        )}
      </div>
      {needsTimes && (
        <div className="flex flex-wrap items-end gap-4">
          <TextField label={kind === "second_session" ? "Second session starts" : "New start"} name="start_time" type="time" required className="w-48" />
          <TextField label={kind === "second_session" ? "Ends" : "New end"} name="end_time" type="time" required className="w-48" />
        </div>
      )}
      <TextArea label="Notes" name="notes" rows={2} />
      <div className="flex flex-wrap items-center gap-3">
        <SubmitButton>Save adjustment</SubmitButton>
        <FormMessage />
      </div>
    </ActionForm>
  );
}

export function RemoveAdjustmentForm({ action, label }: { action: Action; label: string }) {
  return (
    <ActionForm action={action} className="flex items-center gap-2">
      <button type="submit" aria-label={label} className="rounded-full border border-field px-3 py-0.5 text-sm font-semibold text-danger hover:bg-danger-soft">Remove</button>
      <FormMessage />
    </ActionForm>
  );
}
