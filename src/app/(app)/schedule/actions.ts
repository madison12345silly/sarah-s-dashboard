"use server";
import { redirect } from "next/navigation";
import { refresh } from "next/cache";
import { z } from "zod";
import { getCurrentUser } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { isIsoDate, isoWeekday } from "@/lib/schedule/dates";
import { formObject } from "@/lib/validation/people";
import type { FormState } from "@/lib/form-state";

export type SaveResult = { ok: true } | { ok: false; message: string };

const denied = { ok: false, message: "Only the administrator can change the schedule." } as const;
const uuid = z.uuid();
const statusValue = z.enum(["client_cancelled", "client_out", "no_auth", "clinic_closed", "scheduled_out"]);

/** Never return or log database error text: it can echo client data. */
function failure(e: { code?: string; message?: string }): SaveResult {
  if (e.code === "42501") return denied;
  if (/closed/.test(e.message ?? "")) return { ok: false, message: "This week is closed and can't be changed." };
  return { ok: false, message: "Couldn't save. Check your connection and try again." };
}

/** value: "" (no RBT), a staff id, or "status:<status>". */
function parseValue(value: string): { staff_id: string | null; status: string | null } | null {
  if (value === "") return { staff_id: null, status: null };
  if (value.startsWith("status:")) {
    const s = statusValue.safeParse(value.slice(7));
    return s.success ? { staff_id: null, status: s.data } : null;
  }
  return uuid.safeParse(value).success ? { staff_id: value, status: null } : null;
}

export async function saveSessionCell(sessionId: string, value: string): Promise<SaveResult> {
  if ((await getCurrentUser()).role !== "admin") return denied;
  const v = parseValue(value);
  if (!uuid.safeParse(sessionId).success || !v) return { ok: false, message: "That choice isn't valid. Refresh and try again." };
  const supabase = await createClient();
  const { data, error } = await supabase.from("sessions").update(v).eq("id", sessionId).select("id").maybeSingle();
  if (error) return failure(error);
  if (!data) return { ok: false, message: "That session no longer exists. Refresh the page." };
  return { ok: true };
}

export async function saveRotationCell(templateCode: string, cellId: string, value: string): Promise<SaveResult> {
  if ((await getCurrentUser()).role !== "admin") return denied;
  const [slotId, day] = cellId.split(":");
  const weekday = Number(day);
  const v = parseValue(value);
  if (!/^[A-Z]$/.test(templateCode) || !uuid.safeParse(slotId).success || !(weekday >= 1 && weekday <= 5) || !v || v.status)
    return { ok: false, message: "That choice isn't valid. Refresh and try again." };
  const supabase = await createClient();
  const { data: tpl } = await supabase.from("rotation_templates").select("id").eq("code", templateCode).maybeSingle();
  if (!tpl) return { ok: false, message: "That rotation no longer exists. Refresh the page." };
  const { error } = v.staff_id
    ? await supabase.from("rotation_assignments").upsert({ template_id: tpl.id, slot_id: slotId, weekday, staff_id: v.staff_id })
    : await supabase.from("rotation_assignments").delete().eq("template_id", tpl.id).eq("slot_id", slotId).eq("weekday", weekday);
  if (error) return failure(error);
  return { ok: true };
}

export async function startWeek(_: FormState, data: FormData): Promise<FormState> {
  if ((await getCurrentUser()).role !== "admin") return { status: "error", message: denied.message };
  const parsed = z
    .object({
      week_start: z.string().refine(isIsoDate, "Pick a date").refine((d) => isoWeekday(d) === 1, "Pick a Monday"),
      template_id: z.uuid({ error: "Pick Week A or Week B" }),
    })
    .safeParse(formObject(data));
  if (!parsed.success) {
    const fieldErrors: Record<string, string> = {};
    for (const i of parsed.error.issues) fieldErrors[String(i.path[0])] ??= i.message;
    return { status: "error", fieldErrors };
  }
  const supabase = await createClient();
  const { error } = await supabase.rpc("start_week", { p_week_start: parsed.data.week_start, p_template: parsed.data.template_id });
  if (error) {
    if (/week_exists/.test(error.message)) return { status: "error", fieldErrors: { week_start: "That week already exists. Open it from the list below." } };
    if (/week_not_monday/.test(error.message)) return { status: "error", fieldErrors: { week_start: "Pick a Monday" } };
    return { status: "error", message: error.code === "42501" ? denied.message : "The week couldn't be started. Try again." };
  }
  refresh();
  redirect(`/schedule/${parsed.data.week_start}`);
}
