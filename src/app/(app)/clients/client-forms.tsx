"use client";
import { ActionForm, Checkbox, FormMessage, Section, SelectField, SubmitButton, TextArea, TextField, WeekdayPicker } from "@/components/form";
import type { FormState } from "@/lib/form-state";

type Action = (prev: FormState, data: FormData) => Promise<FormState>;

export type ClientValues = {
  first_name: string; last_name: string | null; display_initials: string | null; aliases: string[]; is_active: boolean; location: string;
  service_start: string | null; service_end: string | null; end_reason: string | null; requires_tricare: boolean;
  weekly_hour_limit: number | null; notes: string | null;
};
export const EMPTY_CLIENT: ClientValues = {
  first_name: "", last_name: null, display_initials: null, aliases: [], is_active: true, location: "clinic", service_start: null, service_end: null,
  end_reason: null, requires_tricare: false, weekly_hour_limit: null, notes: null,
};

export function ClientForm({ action, c, submitLabel }: { action: Action; c: ClientValues; submitLabel: string }) {
  return (
    <ActionForm action={action} className="flex flex-col gap-4">
      <Section title="Client">
        <TextField label="First name" name="first_name" required defaultValue={c.first_name} />
        <TextField label="Last name" name="last_name" defaultValue={c.last_name} hint="Kept private. Schedules and PDFs follow the name setting (Admin → Settings)." />
        <TextField label="Initials shown" name="display_initials" defaultValue={c.display_initials} hint="The short code on schedules and PDFs, e.g. KaLo. Leave blank and it's filled in for you." />
        <TextField label="Other names" name="aliases" defaultValue={c.aliases.join(", ")} hint="Names used in old sheets or imports, separated by commas." />
        <Checkbox label="Active client" name="is_active" defaultChecked={c.is_active} />
        <SelectField label="Location" name="location" defaultValue={c.location} options={[{ value: "clinic", label: "Clinic" }, { value: "home", label: "Home" }]} />
        <Checkbox label="Requires a Tricare-certified RBT" name="requires_tricare" defaultChecked={c.requires_tricare} />
        <TextField label="Service start" name="service_start" type="date" defaultValue={c.service_start} />
        <TextField label="Last service date" name="service_end" type="date" defaultValue={c.service_end} hint="Sessions after this date won't be scheduled." />
        <TextField label="Weekly hour limit" name="weekly_hour_limit" type="number" step="0.25" min={0} max={60} defaultValue={c.weekly_hour_limit} />
        <TextField label="End reason" name="end_reason" defaultValue={c.end_reason} className="sm:col-span-2" />
        <TextArea label="Notes" name="notes" defaultValue={c.notes} />
      </Section>
      <div className="flex items-center gap-3">
        <SubmitButton>{submitLabel}</SubmitButton>
        <FormMessage />
      </div>
    </ActionForm>
  );
}

export type SlotValues = {
  label: string; default_start: string; default_end: string; weekdays: number[]; location: string | null; room: string | null;
  is_active: boolean; notes: string | null; overrides: { weekday: number; start_time: string; end_time: string }[];
};
export const EMPTY_SLOT: SlotValues = { label: "", default_start: "", default_end: "", weekdays: [1, 2, 3, 4, 5], location: null, room: null, is_active: true, notes: null, overrides: [] };

const DAYS = [["mon", "Mon"], ["tue", "Tue"], ["wed", "Wed"], ["thu", "Thu"], ["fri", "Fri"]] as const;
const hm = (t: string | undefined) => (t ? t.slice(0, 5) : "");

export function SlotForm({ action, s, title, submitLabel, resetOnSuccess }: { action: Action; s: SlotValues; title: string; submitLabel: string; resetOnSuccess?: boolean }) {
  const ov = (d: number) => s.overrides.find((o) => o.weekday === d);
  return (
    <ActionForm action={action} resetOnSuccess={resetOnSuccess} className={`rounded-lg border bg-surface ${s.is_active ? "border-line" : "border-dashed border-line-strong"}`}>
      <div className="flex items-center justify-between border-b border-line px-4 py-3">
        <h3 className="font-semibold">{title}</h3>
        {!s.is_active && <span className="text-muted">Off: not used when building weeks</span>}
      </div>
      <div className="grid gap-4 p-4 sm:grid-cols-2 lg:grid-cols-4">
        <TextField label="Label" name="label" defaultValue={s.label} placeholder="e.g. PM" hint="Tells two sessions on one day apart." />
        <TextField label="Start" name="default_start" type="time" required defaultValue={hm(s.default_start)} />
        <TextField label="End" name="default_end" type="time" required defaultValue={hm(s.default_end)} />
        <Checkbox label="Session is on" name="is_active" defaultChecked={s.is_active} />
        <div className="sm:col-span-2">
          <WeekdayPicker label="Days" name="weekdays" defaultValue={s.weekdays} />
        </div>
        <SelectField label="Location" name="location" defaultValue={s.location} blank="Same as client" options={[{ value: "clinic", label: "Clinic" }, { value: "home", label: "Home" }]} />
        <TextField label="Room" name="room" defaultValue={s.room} />
      </div>
      <details className="border-t border-line px-4 py-3" open={s.overrides.length > 0}>
        <summary className="cursor-pointer font-medium">
          Different times on some days{s.overrides.length > 0 && <span className="ml-1 text-muted">({s.overrides.length})</span>}
        </summary>
        <div className="mt-3 overflow-x-auto">
          <table className="border-separate border-spacing-x-3 border-spacing-y-1">
            <caption className="sr-only">Per-day start and end times. Leave blank to use the default.</caption>
            <thead>
              <tr>
                <th scope="col" className="text-left text-xs font-semibold text-muted">Day</th>
                <th scope="col" className="text-left text-xs font-semibold text-muted">Start</th>
                <th scope="col" className="text-left text-xs font-semibold text-muted">End</th>
              </tr>
            </thead>
            <tbody>
              {DAYS.map(([k, label], i) => (
                <tr key={k}>
                  <th scope="row" className="pr-2 text-left font-medium">{label}</th>
                  <td><TextField label={`${label} start`} name={`${k}_start`} type="time" defaultValue={hm(ov(i + 1)?.start_time)} className="[&>label]:sr-only" /></td>
                  <td><TextField label={`${label} end`} name={`${k}_end`} type="time" defaultValue={hm(ov(i + 1)?.end_time)} className="[&>label]:sr-only" /></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </details>
      <div className="flex items-center gap-3 border-t border-line px-4 py-3">
        <SubmitButton variant="secondary">{submitLabel}</SubmitButton>
        <FormMessage />
      </div>
    </ActionForm>
  );
}
