"use server";
import { redirect } from "next/navigation";
import { refresh } from "next/cache";
import { getCurrentUser, isManager } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { clientSchema, formObject, issuesToFieldErrors, slotSchema } from "@/lib/validation/people";
import type { FormState } from "@/lib/form-state";

const denied: FormState = { status: "error", message: "Your role can't make this change." };
// Raw database errors can echo client data: map to plain messages, never log or return them.
const failed = (e: { code?: string; message?: string } | null): FormState =>
  e?.code === "42501"
    ? denied
    : e?.code === "23505" && /display_initials/.test(e.message ?? "")
      ? { status: "error", fieldErrors: { display_initials: "Another client already has this code" } }
      : { status: "error", message: "The change couldn't be saved. Try again." };

async function managerClient() {
  const user = await getCurrentUser();
  return isManager(user.role) ? createClient() : null;
}

export async function saveClient(id: string | null, _: FormState, data: FormData): Promise<FormState> {
  const supabase = await managerClient();
  if (!supabase) return denied;
  const parsed = clientSchema.safeParse(formObject(data));
  if (!parsed.success) return { status: "error", fieldErrors: issuesToFieldErrors(parsed.error) };
  if (id) {
    const { data: row, error } = await supabase.from("clients").update(parsed.data).eq("id", id).select("id").maybeSingle();
    if (error) return failed(error);
    if (!row) return denied;
    refresh();
    return { status: "ok", message: "Client details saved", savedAt: Date.now() };
  }
  const { data: row, error } = await supabase.from("clients").insert(parsed.data).select("id").single();
  if (error) return failed(error);
  redirect(`/clients/${row.id}`);
}

export async function saveSlot(clientId: string, slotId: string | null, _: FormState, data: FormData): Promise<FormState> {
  const supabase = await managerClient();
  if (!supabase) return denied;
  const parsed = slotSchema.safeParse(formObject(data));
  if (!parsed.success) return { status: "error", fieldErrors: issuesToFieldErrors(parsed.error) };
  const { slot, overrides } = parsed.data;

  let id = slotId;
  if (slotId) {
    const { data: row, error } = await supabase.from("client_session_slots").update(slot).eq("id", slotId).eq("client_id", clientId).select("id").maybeSingle();
    if (error) return failed(error);
    if (!row) return denied;
  } else {
    const { count } = await supabase.from("client_session_slots").select("id", { count: "exact", head: true }).eq("client_id", clientId);
    const { data: row, error } = await supabase.from("client_session_slots").insert({ ...slot, client_id: clientId, sort: count ?? 0 }).select("id").single();
    if (error) return failed(error);
    id = row.id;
  }
  // Replace this slot's weekday overrides with what the form shows.
  const del = await supabase.from("client_slot_overrides").delete().eq("slot_id", id!);
  if (del.error) return failed(del.error);
  if (overrides.length) {
    const ins = await supabase.from("client_slot_overrides").insert(overrides.map((o) => ({ ...o, slot_id: id })));
    if (ins.error) return failed(ins.error);
  }
  refresh();
  return { status: "ok", message: slotId ? "Session saved" : "Session added", savedAt: Date.now() };
}
