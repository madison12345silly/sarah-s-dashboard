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

// Admin-only dashboard: every login is an administrator. There is no role to pick.
export async function inviteUser(_: FormState, data: FormData): Promise<FormState> {
  if ((await getCurrentUser()).role !== "admin") return denied;
  const parsed = z
    .object({ email: z.preprocess((v) => String(v ?? "").trim().toLowerCase(), z.email("Enter a valid email address")) })
    .safeParse(formObject(data));
  if (!parsed.success) return { status: "error", fieldErrors: issuesToFieldErrors(parsed.error) };

  // The service-role client is used only for the auth invite itself; the role is set below as the admin, through RLS.
  const { data: invited, error } = await createAdminClient().auth.admin.inviteUserByEmail(parsed.data.email, { redirectTo: `${siteUrl}/set-password` });
  const supabase = await createClient();
  if (error) {
    if (!/already|registered|exists/i.test(error.message)) return { status: "error", message: "The invite couldn't be sent. Check the email settings and try again." };
    // An existing account whose access was removed: give it back. They sign in with their old password or reset it.
    const { data: back, error: e2 } = await supabase.from("profiles").update({ role: "admin" }).eq("email", parsed.data.email).select("user_id").maybeSingle();
    if (e2 || !back) return { status: "error", message: "That email has an account, but access couldn't be restored. Try again." };
    refresh();
    return { status: "ok", message: `Access restored for ${parsed.data.email}. They can sign in, or reset their password.`, savedAt: Date.now() };
  }
  const { error: upd } = await supabase.from("profiles").update({ role: "admin", staff_id: null }).eq("user_id", invited.user.id);
  if (upd) return { status: "error", message: "Invite sent, but access couldn't be granted. Try sending it again." };
  refresh();
  return { status: "ok", message: `Invite sent to ${parsed.data.email}`, savedAt: Date.now() };
}

/** Takes away dashboard access (the account stays, with a role that RLS gives nothing). */
export async function removeAccess(userId: string): Promise<FormState> {
  const me = await getCurrentUser();
  if (me.role !== "admin") return denied;
  if (userId === me.id) return { status: "error", message: "You can't remove your own access." };
  const supabase = await createClient();
  const { data: row, error } = await supabase.from("profiles").update({ role: "staff", staff_id: null }).eq("user_id", userId).select("user_id").maybeSingle();
  if (error) return { status: "error", message: /At least one admin/.test(error.message) ? "The dashboard needs at least one administrator." : "Couldn't remove access. Try again." };
  if (!row) return denied;
  refresh();
  return { status: "ok", message: "Access removed", savedAt: Date.now() };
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
