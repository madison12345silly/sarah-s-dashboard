import { z } from "zod";

// Form fields arrive as strings (or missing, for unchecked boxes). These helpers turn them into typed values.
const text = (max: number, label: string) =>
  z.preprocess((v) => (typeof v === "string" ? v.trim() : v == null ? "" : v), z.string().max(max, `${label} must be ${max} characters or fewer`));
const requiredText = (max: number, label: string) =>
  z.preprocess((v) => (typeof v === "string" ? v.trim() : ""), z.string().min(1, `${label} is required`).max(max, `${label} must be ${max} characters or fewer`));
const optionalText = (max: number, label: string) => text(max, label).transform((v) => (v ? v : null));
const checkbox = z.preprocess((v) => v === "on" || v === "true" || v === true, z.boolean());
const optionalDate = (label: string) =>
  z.preprocess(
    (v) => (typeof v === "string" && v.trim() ? v.trim() : null),
    z.string().regex(/^\d{4}-\d{2}-\d{2}$/, `${label} must be a date`).nullable(),
  );
const optionalNumber = (min: number, max: number, label: string) =>
  z.preprocess(
    (v) => (typeof v === "string" && v.trim() ? Number(v) : null),
    z.number({ error: `${label} must be a number` }).min(min, `${label} must be at least ${min}`).max(max, `${label} must be ${max} or less`).nullable(),
  );
const time = (label: string) => z.preprocess((v) => (typeof v === "string" ? v.trim() : ""), z.string().regex(/^\d{2}:\d{2}(:\d{2})?$/, `${label} is required`));
const weekdays = z.preprocess(
  (v) => (Array.isArray(v) ? v : v == null ? [] : [v]).map(Number),
  z.array(z.number().int().min(1).max(5)).transform((d) => [...new Set(d)].sort()),
);
const aliases = z.preprocess(
  (v) => (typeof v === "string" ? v.split(",").map((s) => s.trim()).filter(Boolean) : []),
  z.array(z.string().max(60, "Each other name must be 60 characters or fewer")).max(10, "Up to 10 other names"),
);
const uuidOrNull = z.preprocess((v) => (typeof v === "string" && v ? v : null), z.uuid().nullable());
const dateOrder = (a: string | null, b: string | null) => !a || !b || b >= a;

export const staffSchema = z
  .object({
    display_name: requiredText(60, "Display name"),
    first_name: requiredText(60, "First name"),
    last_name: optionalText(60, "Last name"),
    aliases,
    is_active: checkbox,
    hire_date: optionalDate("Hire date"),
    end_date: optionalDate("End date"),
    end_reason: optionalText(200, "End reason"),
    job_title_id: uuidOrNull,
    work_type: z.preprocess((v) => (v ? v : null), z.enum(["full_time", "part_time"]).nullable()),
    schedulable: checkbox,
    schedule_role: z.preprocess((v) => (v ? v : null), z.enum(["RBT", "Float", "Training"]).nullable()),
    max_weekly_hours: optionalNumber(0, 80, "Max weekly hours"),
    works_weekdays: weekdays,
    available_am: checkbox,
    available_midday: checkbox,
    available_pm: checkbox,
    can_home: checkbox,
    tricare_certified: checkbox,
    on_call_eligible: checkbox,
    exclude_while_training: checkbox,
    availability_mode: z.enum(["standard", "hourly_by_date"]),
    birthday: z.preprocess(
      (v) => (typeof v === "string" && v.trim() ? v.trim() : null),
      z
        .string()
        .regex(/^(\d{1,2})\/(\d{1,2})$/, "Birthday must be month/day, like 9/8")
        .refine((s) => {
          const [m, d] = s.split("/").map(Number);
          return m >= 1 && m <= 12 && d >= 1 && d <= new Date(Date.UTC(2000, m, 0)).getUTCDate();
        }, "That month/day doesn't exist")
        .nullable(),
    ),
    notes: optionalText(1000, "Notes"),
  })
  .superRefine((v, ctx) => {
    if (v.schedulable && !v.schedule_role) ctx.addIssue({ code: "custom", path: ["schedule_role"], message: "Pick a schedule role to make this person schedulable" });
    if (v.schedulable && !v.is_active) ctx.addIssue({ code: "custom", path: ["schedulable"], message: "Inactive staff can't be schedulable" });
    if (v.schedulable && v.works_weekdays.length === 0) ctx.addIssue({ code: "custom", path: ["works_weekdays"], message: "Pick at least one weekday" });
    if (!dateOrder(v.hire_date, v.end_date)) ctx.addIssue({ code: "custom", path: ["end_date"], message: "End date can't be before the hire date" });
  })
  .transform(({ birthday, ...v }) => {
    const [m, d] = birthday ? birthday.split("/").map(Number) : [null, null];
    return { ...v, birthday_month: m, birthday_day: d };
  });

const credential = (type: "RBT" | "BLS" | "LBA") =>
  z.object({ type: z.literal(type), required: checkbox, expires_on: optionalDate(`${type} expiration`) });
export const credentialsSchema = z.object({ RBT: credential("RBT"), BLS: credential("BLS"), LBA: credential("LBA") });

export const staffPrivateSchema = z.object({
  birth_date: optionalDate("Birth date"),
  cert_number: optionalText(40, "Certification number"),
});

export const clientSchema = z
  .object({
    first_name: requiredText(60, "First name"),
    last_name: optionalText(60, "Last name"),
    display_initials: z.preprocess(
      (v) => (typeof v === "string" ? v.trim() : ""),
      z.string().regex(/^[A-Za-z0-9.'-]{0,10}$/, "Use up to 10 letters or numbers, no spaces").transform((v) => (v ? v : null)),
    ),
    aliases,
    is_active: checkbox,
    location: z.enum(["clinic", "home"], { error: "Pick a location" }),
    service_start: optionalDate("Service start"),
    service_end: optionalDate("Last service date"),
    end_reason: optionalText(200, "End reason"),
    requires_tricare: checkbox,
    weekly_hour_limit: optionalNumber(0, 60, "Weekly hour limit"),
    notes: optionalText(1000, "Notes"),
  })
  .superRefine((v, ctx) => {
    if (!dateOrder(v.service_start, v.service_end)) ctx.addIssue({ code: "custom", path: ["service_end"], message: "Last service date can't be before the start" });
  });

const DAY = ["mon", "tue", "wed", "thu", "fri"] as const;
export const slotSchema = z
  .object({
    label: text(20, "Label"),
    default_start: time("Start time"),
    default_end: time("End time"),
    weekdays,
    location: z.preprocess((v) => (v ? v : null), z.enum(["clinic", "home"]).nullable()),
    room: optionalText(20, "Room"),
    is_active: checkbox,
    notes: optionalText(300, "Notes"),
    ...Object.fromEntries(DAY.flatMap((d) => [[`${d}_start`, z.string().optional()], [`${d}_end`, z.string().optional()]])),
  })
  .superRefine((v, ctx) => {
    if (v.default_end <= v.default_start) ctx.addIssue({ code: "custom", path: ["default_end"], message: "End time must be after the start time" });
    if (v.weekdays.length === 0) ctx.addIssue({ code: "custom", path: ["weekdays"], message: "Pick at least one weekday" });
    const r = v as Record<string, unknown>;
    DAY.forEach((d) => {
      const s = String(r[`${d}_start`] ?? "").trim();
      const e = String(r[`${d}_end`] ?? "").trim();
      if (!s && !e) return;
      if (!s || !e) ctx.addIssue({ code: "custom", path: [`${d}_start`], message: "Give both a start and an end, or leave both blank" });
      else if (e <= s) ctx.addIssue({ code: "custom", path: [`${d}_end`], message: "End must be after start" });
    });
  })
  .transform((v) => {
    const r = v as Record<string, unknown>;
    const overrides = DAY.flatMap((d, i) => {
      const s = String(r[`${d}_start`] ?? "").trim();
      const e = String(r[`${d}_end`] ?? "").trim();
      return s && e ? [{ weekday: i + 1, start_time: s, end_time: e }] : [];
    });
    return {
      slot: { label: v.label, default_start: v.default_start, default_end: v.default_end, weekdays: v.weekdays, location: v.location, room: v.room, is_active: v.is_active, notes: v.notes },
      overrides,
    };
  });

/** FormData → plain object; repeated keys (checkbox groups) become arrays. */
export function formObject(data: FormData): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const [k, v] of data.entries()) {
    if (k.startsWith("$")) continue; // React's internal action fields
    const val = typeof v === "string" ? v : "";
    if (k in out) out[k] = ([] as unknown[]).concat(out[k], val);
    else out[k] = val;
  }
  return out;
}

export function issuesToFieldErrors(e: z.ZodError, prefix = ""): Record<string, string> {
  const out: Record<string, string> = {};
  for (const i of e.issues) {
    const key = prefix + i.path.map(String).join(".");
    out[key] ??= i.message;
  }
  return out;
}
