import "server-only";
import { createClient } from "@/lib/supabase/server";
import { isoWeekday, weekDates } from "@/lib/schedule/dates";
import { hhmm, rowBlock, sortRows, toStaffInfo, type GridRow, type StaffRow } from "@/lib/schedule/model";
import type { SessionInfo, StaffInfo, StaffOut } from "@/lib/schedule/rules";

const STAFF_COLS =
  "id, display_name, is_active, schedulable, works_weekdays, available_am, available_midday, available_pm, can_home, tricare_certified, max_weekly_hours, exclude_while_training";

/** Every staff member (left staff are needed to name old assignments); the picker filters to schedulable. */
export async function loadStaff(): Promise<StaffInfo[]> {
  const supabase = await createClient();
  const { data, error } = await supabase.from("staff").select(STAFF_COLS).order("display_name");
  if (error) throw new Error("staff_unavailable");
  return (data as StaffRow[]).map(toStaffInfo);
}

export async function listWeeks(limit = 26) {
  const supabase = await createClient();
  const [{ data, error }, { data: templates }] = await Promise.all([
    supabase.from("week_coverage").select("week_id, week_start, template_id, status, needed, assigned, missing").order("week_start", { ascending: false }).limit(limit),
    supabase.from("rotation_templates").select("id, code, name").order("sort"),
  ]);
  if (error) throw new Error("weeks_unavailable");
  return { weeks: data ?? [], templates: templates ?? [] };
}

/** Blocking time off between two dates, for conflicts and the picker. */
export async function loadOuts(from: string, to: string): Promise<StaffOut[]> {
  const supabase = await createClient();
  const { data, error } = await supabase.from("staff_out").select("staff_id, date, start_time, end_time, label").gte("date", from).lte("date", to);
  if (error) throw new Error("time_off_unavailable");
  return (data ?? []).map((o) => ({
    staffId: o.staff_id as string, day: o.date as string,
    start: o.start_time ? hhmm(o.start_time as string) : null, end: o.end_time ? hhmm(o.end_time as string) : null, reason: o.label as string,
  }));
}

type SessionRow = {
  source: string;
  id: string; date: string; start_time: string; end_time: string; location: "clinic" | "home"; staff_id: string | null; status: string | null;
  slot_id: string | null; clients: { display_initials: string; requires_tricare: boolean };
  client_session_slots: { label: string; default_start: string; default_end: string; sort: number } | null;
};

export async function loadWeek(weekStart: string) {
  const supabase = await createClient();
  const { data: week } = await supabase.from("schedule_weeks").select("id, week_start, status, template_id, rotation_templates(code, name)").eq("week_start", weekStart).maybeSingle();
  if (!week) return null;
  const dates = weekDates(weekStart);
  const [{ data: sessions, error }, staff, outs] = await Promise.all([
    supabase
      .from("sessions")
      .select("id, source, date, start_time, end_time, location, staff_id, status, slot_id, clients(display_initials, requires_tricare), client_session_slots(label, default_start, default_end, sort)")
      .eq("week_id", week.id)
      .order("start_time"),
    loadStaff(),
    loadOuts(dates[0], dates[4]),
  ]);
  if (error) throw new Error("sessions_unavailable");
  const rows = new Map<string, GridRow>();
  for (const s of (sessions ?? []) as unknown as SessionRow[]) {
    const slot = s.client_session_slots;
    const key = s.slot_id ?? `${s.clients.display_initials}:${s.start_time}`;
    const info: SessionInfo = {
      id: s.id, day: s.date, weekday: isoWeekday(s.date), start: hhmm(s.start_time), end: hhmm(s.end_time), location: s.location,
      requiresTricare: s.clients.requires_tricare, staffId: s.staff_id, status: s.status,
    };
    let row = rows.get(key);
    if (!row) {
      const start = hhmm(slot?.default_start ?? s.start_time);
      row = {
        key, block: rowBlock(start), client: s.clients.display_initials,
        label: slot?.label ?? (s.source === "adjustment" ? "2nd session" : ""), start, end: hhmm(slot?.default_end ?? s.end_time), home: s.location === "home", cells: [null, null, null, null, null],
      };
      rows.set(key, row);
    }
    row.cells[dates.indexOf(s.date)] = { id: s.id, session: info };
  }
  const tpl = week.rotation_templates as unknown as { code: string; name: string } | null;
  return { week: { id: week.id, weekStart: week.week_start as string, status: week.status as string, template: tpl }, rows: sortRows([...rows.values()]), staff, outs };
}

/** A rotation template as a grid. Cell id = "<slotId>:<weekday>". Only active sessions of active clients. */
export async function loadTemplate(code: string) {
  const supabase = await createClient();
  const { data: tpl } = await supabase.from("rotation_templates").select("id, code, name").eq("code", code).maybeSingle();
  if (!tpl) return null;
  const [{ data: slots, error }, { data: assigns }, staff] = await Promise.all([
    supabase
      .from("client_session_slots")
      .select("id, label, default_start, default_end, weekdays, location, clients!inner(display_initials, requires_tricare, location, is_active), client_slot_overrides(weekday, start_time, end_time)")
      .eq("is_active", true)
      .eq("clients.is_active", true),
    supabase.from("rotation_assignments").select("slot_id, weekday, staff_id").eq("template_id", tpl.id),
    loadStaff(),
  ]);
  if (error) throw new Error("template_unavailable");
  const who = new Map((assigns ?? []).map((a) => [`${a.slot_id}:${a.weekday}`, a.staff_id as string]));
  type SlotRow = {
    id: string; label: string; default_start: string; default_end: string; weekdays: number[]; location: "clinic" | "home" | null;
    clients: { display_initials: string; requires_tricare: boolean; location: "clinic" | "home" };
    client_slot_overrides: { weekday: number; start_time: string; end_time: string }[];
  };
  const rows: GridRow[] = ((slots ?? []) as unknown as SlotRow[]).map((s) => {
    const location = s.location ?? s.clients.location;
    const start = hhmm(s.default_start);
    return {
      key: s.id, block: rowBlock(start), client: s.clients.display_initials,
      label: s.label, start, end: hhmm(s.default_end), home: location === "home",
      cells: [1, 2, 3, 4, 5].map((d) => {
        if (!s.weekdays.includes(d)) return null;
        const o = s.client_slot_overrides.find((x) => x.weekday === d);
        const id = `${s.id}:${d}`;
        return {
          id,
          session: {
            id, day: String(d), weekday: d, start: hhmm(o?.start_time ?? s.default_start), end: hhmm(o?.end_time ?? s.default_end), location,
            requiresTricare: s.clients.requires_tricare, staffId: who.get(id) ?? null, status: null,
          },
        };
      }),
    };
  });
  return { template: tpl, rows: sortRows(rows), staff };
}
