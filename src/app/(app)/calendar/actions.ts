"use server";
import { refresh } from "next/cache";
import { getCurrentUser } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { isIsoDate } from "@/lib/schedule/dates";
import { formObject, issuesToFieldErrors } from "@/lib/validation/people";
import { calendarSchema } from "@/lib/validation/daily";
import type { FormState } from "@/lib/form-state";

const denied: FormState = { status: "error", message: "Only the administrator can change the calendar." };
const closed = (m?: string) => /closed/.test(m ?? "");

async function closedCount(date: string) {
  const supabase = await createClient();
  const { count } = await supabase.from("sessions").select("id", { count: "exact", head: true }).eq("date", date).eq("status", "clinic_closed");
  return count ?? 0;
}

export async function addCalendarDay(_: FormState, data: FormData): Promise<FormState> {
  if ((await getCurrentUser()).role !== "admin") return denied;
  const parsed = calendarSchema.safeParse(formObject(data));
  if (!parsed.success) return { status: "error", fieldErrors: issuesToFieldErrors(parsed.error) };
  const supabase = await createClient();
  const { error } = await supabase.from("clinic_calendar").insert(parsed.data);
  if (error) {
    if (error.code === "23505") return { status: "error", fieldErrors: { date: "That date is already on the calendar" } };
    if (error.code === "42501") return denied;
    return { status: "error", message: "The date couldn't be saved. Try again." };
  }
  refresh();
  const n = parsed.data.closes_clinic ? await closedCount(parsed.data.date) : 0;
  return { status: "ok", savedAt: Date.now(), message: n ? `Saved. ${n} session${n === 1 ? "" : "s"} that day now show Clinic closed.` : "Saved." };
}

export async function removeCalendarDay(date: string): Promise<FormState> {
  if ((await getCurrentUser()).role !== "admin") return denied;
  if (!isIsoDate(date)) return { status: "error", message: "Refresh and try again." };
  const supabase = await createClient();
  const { data, error } = await supabase.from("clinic_calendar").delete().eq("date", date).select("date");
  if (error) return { status: "error", message: closed(error.message) ? "A closed week includes this date, so it can't change." : "The date couldn't be removed. Try again." };
  if (!data?.length) return { status: "error", message: "That date was already removed. Refresh the page." };
  refresh();
  return { status: "ok", savedAt: Date.now(), message: "Removed. Sessions that day are back on the schedule with their rotation RBT." };
}
