// Form rules for staff time off, schedule adjustments and the clinic calendar. Pure, so they can be tested.
import { z } from "zod";
import { addDays, isIsoDate, isoWeekday } from "@/lib/schedule/dates";

const trimmed = (v: unknown) => (typeof v === "string" ? v.trim() : "");
const date = (label: string) => z.preprocess(trimmed, z.string().refine(isIsoDate, `${label} is required`));
const optionalDate = z.preprocess((v) => trimmed(v) || null, z.string().refine(isIsoDate, "Enter a date").nullable());
const optionalTime = z.preprocess((v) => trimmed(v) || null, z.string().regex(/^\d{2}:\d{2}$/, "Enter a time").nullable());
const notes = z.preprocess((v) => trimmed(v) || null, z.string().max(300, "Keep notes under 300 characters").nullable());
const id = (msg: string) => z.preprocess(trimmed, z.uuid(msg));

export const MAX_TIME_OFF_DAYS = 31;

export const timeOffSchema = z
  .object({
    staff_id: id("Pick a staff member"),
    code_id: id("Pick a code"),
    from: date("Date"),
    through: optionalDate,
    start_time: optionalTime,
    end_time: optionalTime,
    notes,
  })
  .superRefine((v, ctx) => {
    if (v.through && v.through < v.from) ctx.addIssue({ code: "custom", path: ["through"], message: "Must be on or after the first date" });
    if (v.through && weekdaysBetween(v.from, v.through).length > MAX_TIME_OFF_DAYS)
      ctx.addIssue({ code: "custom", path: ["through"], message: `Enter at most ${MAX_TIME_OFF_DAYS} weekdays at a time` });
    // No times = all day. One time alone is a mistake.
    if (v.start_time && !v.end_time) ctx.addIssue({ code: "custom", path: ["end_time"], message: "Enter an end time, or clear both for all day" });
    if (!v.start_time && v.end_time) ctx.addIssue({ code: "custom", path: ["start_time"], message: "Enter a start time, or clear both for all day" });
    if (v.start_time && v.end_time && v.end_time <= v.start_time) ctx.addIssue({ code: "custom", path: ["end_time"], message: "End time must be after the start time" });
    if (weekdaysBetween(v.from, v.through ?? v.from).length === 0) ctx.addIssue({ code: "custom", path: ["from"], message: "Pick a weekday: the clinic is closed on weekends" });
  });

/** Monday–Friday dates from `from` to `through`, inclusive. */
export function weekdaysBetween(from: string, through: string): string[] {
  if (!isIsoDate(from) || !isIsoDate(through) || through < from) return [];
  const out: string[] = [];
  for (let d = from; d <= through && out.length <= MAX_TIME_OFF_DAYS; d = addDays(d, 1)) if (isoWeekday(d) <= 5) out.push(d);
  return out;
}

/** Rows to insert for one time-off form. */
export function timeOffRows(v: z.infer<typeof timeOffSchema>) {
  return weekdaysBetween(v.from, v.through ?? v.from).map((d) => ({
    date: d, staff_id: v.staff_id, code_id: v.code_id,
    start_time: v.start_time, end_time: v.end_time, notes: v.notes,
  }));
}

export const ADJUSTMENT_KINDS = {
  time_change: "Time change",
  client_out: "Client out",
  client_cancelled: "Client cancelled",
  scheduled_out: "Client scheduled out",
  second_session: "Second session",
} as const;
export type AdjustmentKind = keyof typeof ADJUSTMENT_KINDS;

export const adjustmentSchema = z
  .object({
    session_id: id("Pick a session"),
    kind: z.enum(Object.keys(ADJUSTMENT_KINDS) as [AdjustmentKind, ...AdjustmentKind[]], "Pick what changed"),
    start_time: optionalTime,
    end_time: optionalTime,
    staff_id: z.preprocess((v) => trimmed(v) || null, z.uuid().nullable()),
    notes,
  })
  .superRefine((v, ctx) => {
    if (v.kind !== "time_change" && v.kind !== "second_session") return;
    if (!v.start_time) ctx.addIssue({ code: "custom", path: ["start_time"], message: "Enter the start time" });
    if (!v.end_time) ctx.addIssue({ code: "custom", path: ["end_time"], message: "Enter the end time" });
    if (v.start_time && v.end_time && v.end_time <= v.start_time) ctx.addIssue({ code: "custom", path: ["end_time"], message: "End time must be after the start time" });
  });

export const calendarSchema = z.object({
  date: date("Date"),
  name: z.preprocess(trimmed, z.string().min(1, "Name is required").max(80, "Keep the name under 80 characters")),
  kind: z.enum(["holiday", "closure"], "Pick holiday or closure"),
  closes_clinic: z.preprocess((v) => v === "on" || v === "true", z.boolean()),
});
