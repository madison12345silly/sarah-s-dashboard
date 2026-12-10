"use server";
import { refresh } from "next/cache";
import { saveSessionCell } from "../schedule/actions";
import type { FormState } from "@/lib/form-state";

/** Assign an RBT to a session from the daily coverage page. */
export async function assignFromCoverage(sessionId: string, _: FormState, data: FormData): Promise<FormState> {
  const staffId = String(data.get("staff_id") ?? "");
  if (!staffId) return { status: "error", fieldErrors: { staff_id: "Pick an RBT" } };
  const r = await saveSessionCell(sessionId, staffId);
  if (!r.ok) return { status: "error", message: r.message };
  refresh();
  return { status: "ok", message: "Assigned", savedAt: Date.now() };
}
