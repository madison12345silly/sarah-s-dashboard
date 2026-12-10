// Scheduling rules: who can take a session, and what's wrong with a week. Pure functions shared by
// the week grid, the rotation editor and the PDF, so the screen and the tests agree.
//
// A "day" is a date (YYYY-MM-DD) in a real week, or a weekday key ("1".."5") in a rotation template.

export type StaffInfo = {
  id: string;
  name: string;
  active: boolean;
  schedulable: boolean;
  worksWeekdays: number[];
  am: boolean;
  midday: boolean;
  pm: boolean;
  canHome: boolean;
  tricare: boolean;
  maxWeeklyHours: number | null;
  inTraining: boolean;
};

export type SessionInfo = {
  id: string;
  day: string;
  weekday: number; // 1 = Monday … 5 = Friday
  start: string; // HH:MM
  end: string;
  location: "clinic" | "home";
  requiresTricare: boolean;
  staffId: string | null;
  /** client_cancelled | client_out | no_auth | clinic_closed: the session needs no RBT. */
  status: string | null;
};

/** Time off that blocks scheduling (filled from staff time off in Phase 3). No times = all day. */
export type StaffOut = { staffId: string; day: string; start?: string | null; end?: string | null; reason: string };

export type Reason =
  | { code: "inactive"; text: string }
  | { code: "not_working_day"; text: string }
  | { code: "block_unavailable"; text: string }
  | { code: "needs_home"; text: string }
  | { code: "needs_tricare"; text: string }
  | { code: "in_training"; text: string }
  | { code: "out"; text: string }
  | { code: "double_booked"; text: string }
  | { code: "over_max"; text: string };

export const BLOCKS = [
  { key: "am", short: "AM", label: "AM (usually 8-12)", start: "08:00", end: "12:00" },
  { key: "midday", short: "midday", label: "Midday (usually 1-3)", start: "12:00", end: "15:00" },
  { key: "pm", short: "PM", label: "PM (usually 3-5)", start: "15:00", end: "23:59" },
] as const;
export type BlockKey = (typeof BLOCKS)[number]["key"];

const DAY_NAMES = ["", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday"];

export const minutes = (t: string) => {
  const [h, m] = t.split(":").map(Number);
  return h * 60 + (m || 0);
};
export const sessionHours = (s: { start: string; end: string }) => (minutes(s.end) - minutes(s.start)) / 60;
const overlaps = (a: { start: string; end: string }, b: { start: string; end: string }) => a.start < b.end && b.start < a.end;

/** Blocks a session touches. Sessions don't follow the blocks exactly (e.g. 8–2), so any overlap counts. */
export function blocksOf(s: { start: string; end: string }): BlockKey[] {
  return BLOCKS.filter((b) => overlaps(s, b)).map((b) => b.key);
}
/** The block a session is listed under: the one it starts in. */
export function primaryBlock(s: { start: string }): BlockKey {
  return s.start < "12:00" ? "am" : s.start < "15:00" ? "midday" : "pm";
}

const fmt = (h: number) => (Math.round(h * 100) / 100).toString();

/** Hours each RBT is booked for, across the given sessions. */
export function bookedHours(sessions: SessionInfo[]): Map<string, number> {
  const out = new Map<string, number>();
  for (const s of sessions) if (s.staffId && !s.status) out.set(s.staffId, (out.get(s.staffId) ?? 0) + sessionHours(s));
  return out;
}

/**
 * Why this RBT can't take this session; empty = eligible. `others` is every other session in the
 * same week or template (the session itself is ignored, so re-checking a current assignment works).
 */
export function reasonsFor(session: SessionInfo, staff: StaffInfo, others: SessionInfo[], outs: StaffOut[] = [], booked?: Map<string, number>): Reason[] {
  const r: Reason[] = [];
  if (!staff.active || !staff.schedulable) r.push({ code: "inactive", text: `${staff.name} isn't on the schedulable staff list` });
  if (staff.inTraining) r.push({ code: "in_training", text: `${staff.name} is excluded while training` });
  if (!staff.worksWeekdays.includes(session.weekday)) r.push({ code: "not_working_day", text: `${staff.name} doesn't work ${DAY_NAMES[session.weekday]}s` });
  const missing = blocksOf(session).filter((b) => !staff[b]);
  if (missing.length)
    r.push({ code: "block_unavailable", text: `${staff.name} isn't available ${missing.map((b) => BLOCKS.find((x) => x.key === b)!.short).join(" or ")}` });
  if (session.location === "home" && !staff.canHome) r.push({ code: "needs_home", text: `${staff.name} doesn't do home sessions` });
  if (session.requiresTricare && !staff.tricare) r.push({ code: "needs_tricare", text: `Needs a Tricare-certified RBT` });

  const out = outs.find((o) => o.staffId === staff.id && o.day === session.day && (!o.start || !o.end || overlaps(session, { start: o.start, end: o.end })));
  if (out) r.push({ code: "out", text: `${staff.name} is out (${out.reason})` });

  const clash = others.find((o) => o.id !== session.id && o.day === session.day && o.staffId === staff.id && !o.status && overlaps(session, o));
  if (clash) r.push({ code: "double_booked", text: `${staff.name} is already booked ${clash.start}–${clash.end}` });

  if (staff.maxWeeklyHours != null) {
    const already = (booked ?? bookedHours(others)).get(staff.id) ?? 0;
    const mine = session.staffId === staff.id && !session.status ? sessionHours(session) : 0;
    const total = already - mine + sessionHours(session);
    if (total > staff.maxWeeklyHours + 1e-9) r.push({ code: "over_max", text: `${staff.name} would have ${fmt(total)} of ${fmt(staff.maxWeeklyHours)} max hours` });
  }
  return r;
}

export type CellState =
  | { kind: "status"; status: string } // cancelled / out / no auth / closed: needs no RBT
  | { kind: "missing" }
  | { kind: "conflict"; staffId: string; reasons: Reason[] }
  | { kind: "covered"; staffId: string };

export type WeekResult = {
  cells: Map<string, CellState>;
  /** Sessions that need an RBT (no status). */
  needed: number;
  /** Needed sessions with an RBT assigned (conflicts included). */
  assigned: number;
  missing: number;
  conflicts: number;
  /** assigned / needed, 0–1. */
  coverage: number;
  hours: Map<string, number>;
};

export function evaluate(sessions: SessionInfo[], staff: Map<string, StaffInfo>, outs: StaffOut[] = []): WeekResult {
  const booked = bookedHours(sessions);
  const cells = new Map<string, CellState>();
  let needed = 0, assigned = 0, missing = 0, conflicts = 0;
  for (const s of sessions) {
    if (s.status) { cells.set(s.id, { kind: "status", status: s.status }); continue; }
    needed++;
    if (!s.staffId) { missing++; cells.set(s.id, { kind: "missing" }); continue; }
    assigned++;
    const person = staff.get(s.staffId);
    const reasons = person
      ? reasonsFor(s, person, sessions, outs, booked)
      : [{ code: "inactive", text: "This RBT is no longer on the staff list" } as Reason];
    if (reasons.length) { conflicts++; cells.set(s.id, { kind: "conflict", staffId: s.staffId, reasons }); }
    else cells.set(s.id, { kind: "covered", staffId: s.staffId });
  }
  return { cells, needed, assigned, missing, conflicts, coverage: needed ? assigned / needed : 1, hours: booked };
}

/** RBTs who can take the session, best first (fewest booked hours), plus everyone else with why not. */
export function pickerOptions(session: SessionInfo, sessions: SessionInfo[], staff: StaffInfo[], outs: StaffOut[] = []) {
  const booked = bookedHours(sessions);
  const rows = staff
    .filter((p) => p.active && p.schedulable)
    .map((p) => ({ staff: p, reasons: reasonsFor(session, p, sessions, outs, booked), hours: booked.get(p.id) ?? 0 }));
  const byName = (a: { staff: StaffInfo }, b: { staff: StaffInfo }) => a.staff.name.localeCompare(b.staff.name);
  return {
    eligible: rows.filter((x) => !x.reasons.length).sort((a, b) => a.hours - b.hours || byName(a, b)),
    unavailable: rows.filter((x) => x.reasons.length).sort(byName),
  };
}

export const STATUS_LABELS: Record<string, string> = {
  client_cancelled: "Client cancelled",
  client_out: "Client out",
  no_auth: "No auth",
  clinic_closed: "Clinic closed",
  scheduled_out: "Client scheduled out",
};
