"use server";
import { redirect } from "next/navigation";
import { refresh } from "next/cache";
import { getCurrentUser, isManager } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { credentialsSchema, formObject, issuesToFieldErrors, staffPrivateSchema, staffSchema } from "@/lib/validation/people";
import type { FormState } from "@/lib/form-state";

const denied: FormState = { status: "error", message: "Your role can't make this change." };

// Database errors are mapped to plain messages. Raw error text can echo row values, so it is never shown or logged.
function dbError(e: { code?: string } | null): FormState {
  if (e?.code === "23505") return { status: "error", fieldErrors: { display_name: "Another active staff member already uses this display name" } };
  if (e?.code === "42501") return denied;
  return { status: "error", message: "The change couldn't be saved. Try again." };
}

export async function saveStaff(id: string | null, _: FormState, data: FormData): Promise<FormState> {
  const user = await getCurrentUser();
  if (!isManager(user.role)) return denied;
  const raw = formObject(data);
  const parsed = staffSchema.safeParse(raw);
  const creds = credentialsSchema.safeParse({
    RBT: { type: "RBT", required: raw.cred_RBT_required, expires_on: raw.cred_RBT_expires_on },
    BLS: { type: "BLS", required: raw.cred_BLS_required, expires_on: raw.cred_BLS_expires_on },
    LBA: { type: "LBA", required: raw.cred_LBA_required, expires_on: raw.cred_LBA_expires_on },
  });
  if (!parsed.success || !creds.success) {
    const fieldErrors = {
      ...(parsed.success ? {} : issuesToFieldErrors(parsed.error)),
      ...(creds.success ? {} : Object.fromEntries(creds.error.issues.map((i) => [`cred_${String(i.path[0])}_expires_on`, i.message]))),
    };
    return { status: "error", fieldErrors };
  }

  const supabase = await createClient();
  let staffId = id;
  if (id) {
    const { data: row, error } = await supabase.from("staff").update(parsed.data).eq("id", id).select("id").maybeSingle();
    if (error) return dbError(error);
    if (!row) return denied;
  } else {
    const { data: row, error } = await supabase.from("staff").insert(parsed.data).select("id").single();
    if (error) return dbError(error);
    staffId = row.id;
  }

  const rows = Object.values(creds.data).filter((c) => c.required || c.expires_on);
  const drop = Object.values(creds.data).filter((c) => !c.required && !c.expires_on).map((c) => c.type);
  if (rows.length) {
    const { error } = await supabase.from("credentials").upsert(rows.map((c) => ({ ...c, staff_id: staffId })), { onConflict: "staff_id,type" });
    if (error) return dbError(error);
  }
  if (drop.length) {
    const { error } = await supabase.from("credentials").delete().eq("staff_id", staffId!).in("type", drop);
    if (error) return dbError(error);
  }

  if (!id) redirect(`/staff/${staffId}`);
  refresh();
  return { status: "ok", message: "Staff details saved", savedAt: Date.now() };
}

export async function saveStaffPrivate(id: string, _: FormState, data: FormData): Promise<FormState> {
  const user = await getCurrentUser();
  if (user.role !== "admin") return denied;
  const parsed = staffPrivateSchema.safeParse(formObject(data));
  if (!parsed.success) return { status: "error", fieldErrors: issuesToFieldErrors(parsed.error) };
  const supabase = await createClient();
  const { error } = await supabase.from("staff_private").upsert({ staff_id: id, ...parsed.data });
  if (error) return dbError(error);
  refresh();
  return { status: "ok", message: "Private details saved", savedAt: Date.now() };
}
