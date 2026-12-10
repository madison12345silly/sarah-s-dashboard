"use server";
import { refresh } from "next/cache";
import { z } from "zod";
import { getCurrentUser } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { formObject, issuesToFieldErrors } from "@/lib/validation/people";
import { timeOffRows, timeOffSchema } from "@/lib/validation/daily";
import { minutes } from "@/lib/schedule/rules";
import type { FormState } from "@/lib/form-state";

const denied: FormState = { status: "error", message: "Only the administrator can change time off." };

export async function addTimeOff(_: FormState, data: FormData): Promise<FormState> {
  if ((await getCurrentUser()).role !== "admin") return denied;
  const parsed = timeOffSchema.safeParse(formObject(data));
  if (!parsed.success) return { status: "error", fieldErrors: issuesToFieldErrors(parsed.error) };
  const rows = timeOffRows(parsed.data);
  const supabase = await createClient();
  const { error } = await supabase.from("staff_attendance").insert(rows);
  if (error) {
    if (error.code === "23505") return { status: "error", message: "That code is already entered for this person on one of those days." };
    if (error.code === "42501") return denied;
    return { status: "error", message: "The time off couldn't be saved. Try again." };
  }
  // Tell Sarah if this puts anyone out of sessions they're booked for.
  const { data: code } = await supabase.from("attendance_codes").select("blocks_schedule").eq("id", parsed.data.code_id).single();
  let clash = 0;
  if (code?.blocks_schedule) {
    const { data: booked } = await supabase.from("sessions").select("start_time, end_time").eq("staff_id", parsed.data.staff_id).in("date", rows.map((r) => r.date));
    const { start_time, end_time } = parsed.data;
    const s = start_time ? minutes(start_time) : null, e = end_time ? minutes(end_time) : null;
    clash = (booked ?? []).filter((b) => s === null || (minutes(b.start_time) < e! && minutes(b.end_time) > s)).length;
  }
  refresh();
  const days = rows.length === 1 ? "1 day" : `${rows.length} days`;
  return {
    status: "ok",
    savedAt: Date.now(),
    message: clash
      ? `Saved for ${days}. They're still booked for ${clash} session${clash === 1 ? "" : "s"} in that time: those now show as conflicts on the weekly schedule.`
      : `Saved for ${days}.`,
  };
}

export async function deleteTimeOff(id: string): Promise<FormState> {
  if ((await getCurrentUser()).role !== "admin") return denied;
  if (!z.uuid().safeParse(id).success) return { status: "error", message: "Refresh and try again." };
  const supabase = await createClient();
  const { data, error } = await supabase.from("staff_attendance").delete().eq("id", id).select("id");
  if (error || !data?.length) return { status: "error", message: "That entry couldn't be removed. Refresh and try again." };
  refresh();
  return { status: "ok", message: "Removed", savedAt: Date.now() };
}
