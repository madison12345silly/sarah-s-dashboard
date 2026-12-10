"use server";
import { refresh } from "next/cache";
import { z } from "zod";
import { getCurrentUser } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { siteUrl } from "@/lib/env";
import { formObject, issuesToFieldErrors } from "@/lib/validation/people";
import type { FormState } from "@/lib/form-state";

const denied: FormState = { status: "error", message: "Only admins can do this." };
const role = z.enum(["admin", "scheduler", "staff"], { error: "Pick a role" });
const staffLink = z.preprocess((v) => (v ? v : null), z.uuid().nullable());

export async function inviteUser(_: FormState, data: FormData): Promise<FormState> {
  if ((await getCurrentUser()).role !== "admin") return denied;
  const parsed = z
    .object({ email: z.preprocess((v) => String(v ?? "").trim().toLowerCase(), z.email("Enter a valid email address")), role, staff_id: staffLink })
    .safeParse(formObject(data));
  if (!parsed.success) return { status: "error", fieldErrors: issuesToFieldErrors(parsed.error) };

  // The service-role client is used only for the auth invite itself; the role is set below as the admin, through RLS.
  const { data: invited, error } = await createAdminClient().auth.admin.inviteUserByEmail(parsed.data.email, { redirectTo: `${siteUrl}/set-password` });
  if (error) {
    const exists = /already|registered|exists/i.test(error.message);
    return { status: "error", fieldErrors: exists ? { email: "This email already has an account. Change its role in the list below." } : undefined, message: exists ? undefined : "The invite couldn't be sent. Check the email settings and try again." };
  }
  const supabase = await createClient();
  const { error: upd } = await supabase.from("profiles").update({ role: parsed.data.role, staff_id: parsed.data.staff_id }).eq("user_id", invited.user.id);
  if (upd) return { status: "error", message: upd.code === "23505" ? "That staff member is already linked to another login." : "Invite sent, but the role couldn't be saved. Set it in the list below." };
  refresh();
  return { status: "ok", message: `Invite sent to ${parsed.data.email}`, savedAt: Date.now() };
}

export async function updateUser(userId: string, _: FormState, data: FormData): Promise<FormState> {
  if ((await getCurrentUser()).role !== "admin") return denied;
  const parsed = z.object({ role, staff_id: staffLink }).safeParse(formObject(data));
  if (!parsed.success) return { status: "error", fieldErrors: issuesToFieldErrors(parsed.error) };
  const supabase = await createClient();
  const { data: row, error } = await supabase.from("profiles").update(parsed.data).eq("user_id", userId).select("user_id").maybeSingle();
  if (error) {
    if (/At least one admin/.test(error.message)) return { status: "error", fieldErrors: { role: "The clinic needs at least one admin" } };
    if (error.code === "23505") return { status: "error", fieldErrors: { staff_id: "Already linked to another login" } };
    return { status: "error", message: "Couldn't save. Try again." };
  }
  if (!row) return denied;
  refresh();
  return { status: "ok", message: "Saved", savedAt: Date.now() };
}

export async function saveSettings(_: FormState, data: FormData): Promise<FormState> {
  if ((await getCurrentUser()).role !== "admin") return denied;
  const parsed = z
    .object({
      clinic_name: z.preprocess((v) => String(v ?? "").trim(), z.string().min(1, "Clinic name is required").max(80, "80 characters or fewer")),
      attendance_goal: z.preprocess(
        (v) => (String(v ?? "").trim() === "" ? NaN : Number(v) / 100),
        z.number({ error: "Enter a percentage" }).gt(0, "Must be more than 0%").max(1, "Can't be more than 100%"),
      ),
      client_name_display: z.enum(["full", "first_last_initial", "initials"]),
    })
    .safeParse(formObject(data));
  if (!parsed.success) return { status: "error", fieldErrors: issuesToFieldErrors(parsed.error) };
  const supabase = await createClient();
  const { data: row, error } = await supabase.from("settings").update(parsed.data).eq("id", true).select("id").maybeSingle();
  if (error || !row) return error ? { status: "error", message: "Couldn't save settings. Try again." } : denied;
  refresh();
  return { status: "ok", message: "Settings saved", savedAt: Date.now() };
}
