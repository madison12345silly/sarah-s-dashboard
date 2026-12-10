import "server-only";
import { createClient } from "@/lib/supabase/server";
import { hhmm } from "@/lib/schedule/model";
import { isoWeekday, mondayOf } from "@/lib/schedule/dates";
import { loadOuts, loadStaff } from "./schedule";
import type { SessionInfo } from "@/lib/schedule/rules";

export type StaffCode = { id: string; code: string; label: string; rule: string; blocks: boolean };

export async function staffCodes(): Promise<StaffCode[]> {
  const supabase = await createClient();
  const { data, error } = await supabase.from("attendance_codes").select("id, code, label, rule, blocks_schedule").eq("code_set", "staff").is("retired_at", null).order("sort");
  if (error) throw new Error("codes_unavailable");
  return (data ?? []).map((c) => ({ id: c.id, code: c.code, label: c.label, rule: c.rule, blocks: c.blocks_schedule }));
}

export type TimeOffRow = { id: string; date: string; staffId: string; staffName: string; code: string; label: string; blocks: boolean; start: string | null; end: string | null; notes: string | null };

export async function listTimeOff(from: string, to: string, staffId?: string): Promise<TimeOffRow[]> {
  const supabase = await createClient();
  let q = supabase
    .from("staff_attendance")
    .select("id, date, staff_id, start_time, end_time, notes, staff(display_name), attendance_codes(code, label, blocks_schedule)")
    .gte("date", from).lte("date", to)
    .order("date").order("start_time", { nullsFirst: true });
  if (staffId) q = q.eq("staff_id", staffId);
  const { data, error } = await q;
  if (error) throw new Error("time_off_unavailable");
  type R = { id: string; date: string; staff_id: string; start_time: string | null; end_time: string | null; notes: string | null; staff: { display_name: string }; attendance_codes: { code: string; label: string; blocks_schedule: boolean } };
  return ((data ?? []) as unknown as R[]).map((r) => ({
    id: r.id, date: r.date, staffId: r.staff_id, staffName: r.staff.display_name, code: r.attendance_codes.code, label: r.attendance_codes.label,
    blocks: r.attendance_codes.blocks_schedule, start: r.start_time ? hhmm(r.start_time) : null, end: r.end_time ? hhmm(r.end_time) : null, notes: r.notes,
  }));
}

export type DaySession = SessionInfo & { client: string; label: string; second: boolean };

/** Everything the daily coverage page needs for one date. Sessions cover the whole week, for hour limits. */
export async function loadDay(date: string) {
  const supabase = await createClient();
  const monday = mondayOf(date);
  const [{ data: week }, { data: closure }, staff, outs] = await Promise.all([
    supabase.from("schedule_weeks").select("id, status").eq("week_start", monday).maybeSingle(),
    supabase.from("clinic_calendar").select("name, closes_clinic").eq("date", date).maybeSingle(),
    loadStaff(),
    loadOuts(date, date),
  ]);
  let sessions: DaySession[] = [];
  if (week) {
    const { data, error } = await supabase
      .from("sessions")
      .select("id, date, source, start_time, end_time, location, staff_id, status, clients(display_initials, requires_tricare), client_session_slots(label)")
      .eq("week_id", week.id).order("start_time");
    if (error) throw new Error("sessions_unavailable");
    type R = { id: string; date: string; source: string; start_time: string; end_time: string; location: "clinic" | "home"; staff_id: string | null; status: string | null; clients: { display_initials: string; requires_tricare: boolean }; client_session_slots: { label: string } | null };
    sessions = ((data ?? []) as unknown as R[]).map((s) => ({
      id: s.id, day: s.date, weekday: isoWeekday(s.date), start: hhmm(s.start_time), end: hhmm(s.end_time), location: s.location,
      requiresTricare: s.clients.requires_tricare, staffId: s.staff_id, status: s.status,
      client: s.clients.display_initials, label: s.client_session_slots?.label ?? (s.source === "adjustment" ? "2nd session" : ""), second: s.source === "adjustment",
    }));
  }
  return { week: week ? { id: week.id as string, status: week.status as string } : null, closure, staff, outs, sessions };
}

export type AdjustmentRow = {
  id: string; date: string; kind: string; client: string; label: string; start: string | null; end: string | null;
  prevStart: string | null; prevEnd: string | null; notes: string | null; staffName: string | null;
};

export async function loadAdjustments(weekStart: string) {
  const supabase = await createClient();
  const { data: week } = await supabase.from("schedule_weeks").select("id, status").eq("week_start", weekStart).maybeSingle();
  if (!week) return null;
  const [{ data: adj, error }, { data: sess, error: e2 }] = await Promise.all([
    supabase
      .from("schedule_adjustments")
      .select("id, session_id, date, kind, start_time, end_time, prev_start, prev_end, notes, created_at, clients(display_initials), sessions(staff_id, client_session_slots(label), staff(display_name))")
      .eq("week_id", week.id).order("date").order("created_at"),
    supabase
      .from("sessions")
      .select("id, date, start_time, end_time, status, source, clients(display_initials), client_session_slots(label)")
      .eq("week_id", week.id).order("date").order("start_time"),
  ]);
  if (error || e2) throw new Error("adjustments_unavailable");
  type A = { id: string; date: string; kind: string; start_time: string | null; end_time: string | null; prev_start: string | null; prev_end: string | null; notes: string | null; clients: { display_initials: string }; sessions: { staff_id: string | null; client_session_slots: { label: string } | null; staff: { display_name: string } | null } | null };
  const t = (x: string | null) => (x ? hhmm(x) : null);
  const adjustments: AdjustmentRow[] = ((adj ?? []) as unknown as A[]).map((a) => ({
    id: a.id, date: a.date, kind: a.kind, client: a.clients.display_initials, label: a.sessions?.client_session_slots?.label ?? "",
    start: t(a.start_time), end: t(a.end_time), prevStart: t(a.prev_start), prevEnd: t(a.prev_end), notes: a.notes,
    staffName: a.sessions?.staff?.display_name ?? null,
  }));
  type S = { id: string; date: string; start_time: string; end_time: string; status: string | null; source: string; clients: { display_initials: string }; client_session_slots: { label: string } | null };
  // A session already changed by an adjustment can't take another (remove that one first).
  const adjusted = new Set(((adj ?? []) as unknown as { session_id: string }[]).map((a) => a.session_id));
  const sessions = ((sess ?? []) as unknown as S[])
    .filter((s) => s.source !== "adjustment")
    .map((s) => ({ id: s.id, date: s.date, client: s.clients.display_initials, label: s.client_session_slots?.label ?? "", start: hhmm(s.start_time), end: hhmm(s.end_time), status: s.status, adjusted: adjusted.has(s.id) }));
  return { week: { id: week.id as string, status: week.status as string }, adjustments, sessions };
}

export async function listCalendar(from: string, to: string) {
  const supabase = await createClient();
  const { data, error } = await supabase.from("clinic_calendar").select("date, kind, name, closes_clinic").gte("date", from).lte("date", to).order("date");
  if (error) throw new Error("calendar_unavailable");
  return (data ?? []) as { date: string; kind: "holiday" | "closure"; name: string; closes_clinic: boolean }[];
}
