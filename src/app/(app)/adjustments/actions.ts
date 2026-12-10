"use server";
import { refresh } from "next/cache";
import { z } from "zod";
import { getCurrentUser } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { formObject, issuesToFieldErrors } from "@/lib/validation/people";
import { adjustmentSchema } from "@/lib/validation/daily";
import type { FormState } from "@/lib/form-state";

const denied: FormState = { status: "error", message: "Only the administrator can change the schedule." };

// The database raises short codes; turn them into plain messages. Never return the raw text.
const MESSAGES: [RegExp, FormState][] = [
  [/overlaps_first/, { status: "error", fieldErrors: { start_time: "A second session has to start after the first one ends. Shorten the first session first." } }],
  [/duplicate_second/, { status: "error", fieldErrors: { start_time: "There's already a second session at this time" } }],
  [/no_first_session/, { status: "error", message: "That session isn't happening (it has a status), so it can't have a second session." }],
  [/already_adjusted/, { status: "error", message: "That session already has an adjustment. Remove it first, then add the new one." }],
  [/adjust_second_session/, { status: "error", message: "To change a second session, remove it and add it again." }],
  [/bad_times/, { status: "error", fieldErrors: { end_time: "End time must be after the start time" } }],
  [/closed/, { status: "error", message: "This week is closed and can't be changed." }],
];

export async function addAdjustment(_: FormState, data: FormData): Promise<FormState> {
  if ((await getCurrentUser()).role !== "admin") return denied;
  const parsed = adjustmentSchema.safeParse(formObject(data));
  if (!parsed.success) return { status: "error", fieldErrors: issuesToFieldErrors(parsed.error) };
  const v = parsed.data;
  const supabase = await createClient();
  const { error } = await supabase.rpc("add_adjustment", {
    p_session: v.session_id, p_kind: v.kind, p_start: v.start_time, p_end: v.end_time, p_staff: v.staff_id, p_notes: v.notes,
  });
  if (error) {
    if (error.code === "42501") return denied;
    return MESSAGES.find(([re]) => re.test(error.message ?? ""))?.[1] ?? { status: "error", message: "The adjustment couldn't be saved. Try again." };
  }
  refresh();
  return { status: "ok", savedAt: Date.now(), message: "Adjustment saved. The weekly schedule is updated." };
}

export async function removeAdjustment(id: string): Promise<FormState> {
  if ((await getCurrentUser()).role !== "admin") return denied;
  if (!z.uuid().safeParse(id).success) return { status: "error", message: "Refresh and try again." };
  const supabase = await createClient();
  const { error } = await supabase.rpc("remove_adjustment", { p_id: id });
  if (error) return /closed/.test(error.message ?? "") ? { status: "error", message: "This week is closed and can't be changed." } : { status: "error", message: "Couldn't remove it. Refresh and try again." };
  refresh();
  return { status: "ok", savedAt: Date.now(), message: "Removed. The session is back the way it was." };
}
