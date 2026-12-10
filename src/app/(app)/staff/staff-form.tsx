"use client";
import { ActionForm, Checkbox, FormMessage, Section, SelectField, SubmitButton, TextArea, TextField, WeekdayPicker } from "@/components/form";
import type { FormState } from "@/lib/form-state";

export type StaffValues = {
  display_name: string; first_name: string; last_name: string | null; aliases: string[]; is_active: boolean;
  hire_date: string | null; end_date: string | null; end_reason: string | null; job_title_id: string | null; work_type: string | null;
  schedulable: boolean; schedule_role: string | null; max_weekly_hours: number | null; works_weekdays: number[];
  available_am: boolean; available_midday: boolean; available_pm: boolean; can_home: boolean; tricare_certified: boolean;
  on_call_eligible: boolean; exclude_while_training: boolean; availability_mode: string;
  birthday_month: number | null; birthday_day: number | null; notes: string | null;
};
export type CredValues = Record<"RBT" | "BLS" | "LBA", { required: boolean; expires_on: string | null }>;

export const EMPTY_STAFF: StaffValues = {
  display_name: "", first_name: "", last_name: null, aliases: [], is_active: true, hire_date: null, end_date: null, end_reason: null,
  job_title_id: null, work_type: null, schedulable: false, schedule_role: null, max_weekly_hours: null, works_weekdays: [1, 2, 3, 4, 5],
  available_am: true, available_midday: true, available_pm: true, can_home: false, tricare_certified: false, on_call_eligible: false,
  exclude_while_training: false, availability_mode: "standard", birthday_month: null, birthday_day: null, notes: null,
};

type Action = (prev: FormState, data: FormData) => Promise<FormState>;

export function StaffForm({ action, s, creds, titles, submitLabel }: { action: Action; s: StaffValues; creds: CredValues; titles: { id: string; name: string }[]; submitLabel: string }) {
  return (
    <ActionForm action={action} className="flex flex-col gap-4">
      <Section title="Person">
        <TextField label="Display name" name="display_name" required defaultValue={s.display_name} hint="What schedules and lists show." />
        <TextField label="First name" name="first_name" required defaultValue={s.first_name} />
        <TextField label="Last name" name="last_name" defaultValue={s.last_name} />
        <TextField label="Other names" name="aliases" defaultValue={s.aliases.join(", ")} hint="Spellings used in old sheets or imports, separated by commas." className="sm:col-span-2" />
        <TextField label="Birthday" name="birthday" defaultValue={s.birthday_month ? `${s.birthday_month}/${s.birthday_day}` : ""} placeholder="9/8" hint="Month/day only." />
      </Section>

      <Section title="Employment">
        <Checkbox label="Active employee" name="is_active" defaultChecked={s.is_active} />
        <SelectField label="Job title" name="job_title_id" defaultValue={s.job_title_id} blank="—" options={titles.map((t) => ({ value: t.id, label: t.name }))} />
        <SelectField label="Work type" name="work_type" defaultValue={s.work_type} blank="—" options={[{ value: "full_time", label: "Full time" }, { value: "part_time", label: "Part time" }]} />
        <TextField label="Hire date" name="hire_date" type="date" defaultValue={s.hire_date} />
        <TextField label="End date" name="end_date" type="date" defaultValue={s.end_date} />
        <TextField label="End reason" name="end_reason" defaultValue={s.end_reason} />
      </Section>

      <Section title="Scheduling" description="Only schedulable staff are offered in the RBT picker.">
        <Checkbox label="Schedulable" name="schedulable" defaultChecked={s.schedulable} />
        <SelectField label="Schedule role" name="schedule_role" defaultValue={s.schedule_role} blank="—" options={[{ value: "RBT", label: "RBT" }, { value: "Float", label: "Float" }, { value: "Training", label: "Training" }]} />
        <TextField label="Max hours per week" name="max_weekly_hours" type="number" step="0.25" min={0} max={80} defaultValue={s.max_weekly_hours} />
        <WeekdayPicker label="Works on" name="works_weekdays" defaultValue={s.works_weekdays} />
        <fieldset className="flex flex-col gap-1.5">
          <legend className="pb-1 font-medium">Available blocks</legend>
          <Checkbox label="AM (8–12)" name="available_am" defaultChecked={s.available_am} />
          <Checkbox label="Midday (1–3)" name="available_midday" defaultChecked={s.available_midday} />
          <Checkbox label="PM (3–5)" name="available_pm" defaultChecked={s.available_pm} />
        </fieldset>
        <fieldset className="flex flex-col gap-1.5">
          <legend className="pb-1 font-medium">Eligible for</legend>
          <Checkbox label="Home sessions" name="can_home" defaultChecked={s.can_home} />
          <Checkbox label="Tricare clients" name="tricare_certified" defaultChecked={s.tricare_certified} />
          <Checkbox label="On call" name="on_call_eligible" defaultChecked={s.on_call_eligible} />
          <Checkbox label="Exclude while training" name="exclude_while_training" defaultChecked={s.exclude_while_training} hint="Not offered for sessions until training ends." />
        </fieldset>
        <SelectField
          label="Availability"
          name="availability_mode"
          defaultValue={s.availability_mode}
          options={[{ value: "standard", label: "Standard (weekly pattern)" }, { value: "hourly_by_date", label: "Hourly, set per date" }]}
          hint="Hourly staff: available hours equal the hours booked."
        />
      </Section>

      <Section title="Credentials" description="Expiration tracking and warnings arrive in Phase 5.">
        {(["RBT", "BLS", "LBA"] as const).map((t) => (
          <fieldset key={t} className="flex flex-col gap-2 rounded-md border border-line p-3">
            <legend className="px-1 font-medium">{t}</legend>
            <Checkbox label="Required for this person" name={`cred_${t}_required`} defaultChecked={creds[t].required} />
            <TextField label={`${t} expires`} name={`cred_${t}_expires_on`} type="date" defaultValue={creds[t].expires_on} />
          </fieldset>
        ))}
      </Section>

      <section className="rounded-lg border border-line bg-surface p-4">
        <TextArea label="Notes" name="notes" defaultValue={s.notes} />
      </section>

      <div className="sticky bottom-0 -mx-4 flex items-center gap-3 border-t border-line bg-surface/95 px-4 py-3 md:-mx-6 md:px-6">
        <SubmitButton>{submitLabel}</SubmitButton>
        <FormMessage />
      </div>
    </ActionForm>
  );
}
