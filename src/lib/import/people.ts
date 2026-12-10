// Turns the spreadsheets' people tabs into staff and client rows.
// Pure: no I/O, so it can be unit-tested with made-up rows. It holds no real names; name fixes come from
// an overrides file kept outside git.

export type Sheet = { values: string[][] };

export type Overrides = {
  /** Schedule "Staff" name → Employee tracker name, exact raw text. */
  staffScheduleToTracker?: Record<string, string>;
  /** Employee tracker raw name → display name to use instead. */
  staffTrackerDisplayName?: Record<string, string>;
  /** Schedule "Staff" names whose availability is set per date (hourly). */
  staffAvailabilityByDate?: string[];
  /** Schedule "Staff" names marked "Exclude while training" in the sheet who are cleared to take sessions. */
  staffNotInTraining?: string[];
  /** Schedule "Clients" session name → Client tracker name, for rows with a blank or wrong "Attendance Log Name". */
  clientSessionToTracker?: Record<string, string>;
  /** Year assumed for dates typed without one, like "10/28". */
  assumeYearForShortDates?: number;
  /** ISO date. Clients still marked Active whose service ended before this import as inactive. */
  today?: string;
};

export type Issue = { kind: "warning" | "info"; subject: string; message: string };

type Weekday = 1 | 2 | 3 | 4 | 5;

export type StaffRow = {
  key: string; // tracker raw name, or schedule name when not in the tracker
  display_name: string;
  first_name: string;
  last_name: string | null;
  aliases: string[];
  is_active: boolean;
  hire_date: string | null;
  end_date: string | null;
  end_reason: string | null;
  job_title: string | null;
  work_type: "full_time" | "part_time" | null;
  schedulable: boolean;
  schedule_role: "RBT" | "Float" | null;
  max_weekly_hours: number | null;
  works_weekdays: Weekday[];
  available_am: boolean;
  available_midday: boolean;
  available_pm: boolean;
  can_home: boolean;
  tricare_certified: boolean;
  on_call_eligible: boolean;
  exclude_while_training: boolean;
  availability_mode: "standard" | "hourly_by_date";
  birthday_month: number | null;
  birthday_day: number | null;
  notes: string | null;
  cert_number: string | null;
  credentials: { type: "RBT" | "BLS" | "LBA"; required: boolean; expires_on: string | null }[];
};

export type SlotRow = {
  legacy_name: string;
  label: string;
  default_start: string;
  default_end: string;
  weekdays: Weekday[];
  location: "home" | null;
  is_active: boolean;
  sort: number;
  overrides: { weekday: Weekday; start_time: string; end_time: string }[];
};

export type ClientRow = {
  key: string;
  first_name: string;
  last_name: string | null;
  aliases: string[];
  is_active: boolean;
  location: "clinic" | "home";
  service_start: string | null;
  service_end: string | null;
  end_reason: string | null;
  weekly_hour_limit: number | null;
  notes: string | null;
  slots: SlotRow[];
};

// ─── Cell parsing ───────────────────────────────────────────────────────────

const MONTHS: Record<string, number> = { jan: 1, feb: 2, mar: 3, apr: 4, may: 5, jun: 6, jul: 7, aug: 8, sep: 9, oct: 10, nov: 11, dec: 12 };

const iso = (y: number, m: number, d: number) => {
  const dt = new Date(Date.UTC(y, m - 1, d));
  if (dt.getUTCFullYear() !== y || dt.getUTCMonth() !== m - 1 || dt.getUTCDate() !== d) return null;
  return `${y}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
};

/** "Sep 12, 2024", "6/28/2028", "6/8/26", or "10/28" (year assumed). Anything else → null. */
export function parseDate(raw: string | undefined, assumeYear?: number): string | null {
  const s = (raw ?? "").trim();
  if (!s) return null;
  let m = s.match(/^([A-Za-z]{3})[a-z]*\.? (\d{1,2}), (\d{4})$/);
  if (m) {
    const mon = MONTHS[m[1].toLowerCase()];
    return mon ? iso(+m[3], mon, +m[2]) : null;
  }
  m = s.match(/^(\d{1,2})\/(\d{1,2})(?:\/(\d{2}|\d{4}))?$/);
  if (m) {
    const y = m[3] ? (m[3].length === 2 ? 2000 + +m[3] : +m[3]) : assumeYear;
    return y ? iso(y, +m[1], +m[2]) : null;
  }
  return null;
}

/** "8:00 AM" → "08:00". Returns null for blanks or junk. */
export function parseTime(raw: string | undefined): string | null {
  const m = (raw ?? "").trim().match(/^(\d{1,2}):(\d{2})\s*([AaPp][Mm])$/);
  if (!m) return null;
  let h = +m[1] % 12;
  if (m[3].toLowerCase() === "pm") h += 12;
  if (+m[2] > 59) return null;
  return `${String(h).padStart(2, "0")}:${m[2]}`;
}

export const yes = (v: string | undefined) => (v ?? "").trim().toLowerCase() === "yes";

function num(v: string | undefined): number | null {
  const s = (v ?? "").trim();
  if (!s) return null;
  const n = Number(s);
  return Number.isFinite(n) ? n : null;
}

/** Birthday typed as "9/8" (no year). */
export function parseMonthDay(raw: string | undefined): { month: number; day: number } | null {
  const m = (raw ?? "").trim().match(/^(\d{1,2})\/(\d{1,2})$/);
  if (!m || !iso(2000, +m[1], +m[2])) return null; // 2000 is a leap year, so 2/29 is allowed
  return { month: +m[1], day: +m[2] };
}

/** Splits "Riley M. T." into first "Riley", last "M. T.". */
export function splitName(raw: string): { first: string; last: string | null } {
  const s = raw.trim().replace(/\s+/g, " ");
  const i = s.indexOf(" ");
  return i < 0 ? { first: s, last: null } : { first: s.slice(0, i), last: s.slice(i + 1) };
}

/** Latest date mentioned in a note like "Quit 4/26/2026 and 11/16/2026". */
export function lastDateIn(note: string, assumeYear?: number): string | null {
  const found = [...note.matchAll(/\b\d{1,2}\/\d{1,2}(?:\/\d{2,4})?\b/g)].map((m) => parseDate(m[0], assumeYear)).filter(Boolean) as string[];
  return found.sort().at(-1) ?? null;
}

// ─── Sheet → records ────────────────────────────────────────────────────────

/** Rows under the header row (found by a required column title), as objects keyed by header. */
export function records(sheet: Sheet, mustHave: string): Record<string, string>[] {
  const hi = sheet.values.findIndex((r) => r.some((c) => c.trim() === mustHave));
  if (hi < 0) throw new Error(`Header "${mustHave}" not found`);
  const header = sheet.values[hi].map((h) => h.trim().replace(/\s+/g, " "));
  return sheet.values.slice(hi + 1).map((r) => {
    const o: Record<string, string> = {};
    header.forEach((h, i) => {
      if (h && !(h in o)) o[h] = r[i] ?? "";
    });
    return o;
  });
}

const WEEKDAYS = ["Mon", "Tue", "Wed", "Thu", "Fri"] as const;

// ─── Staff ──────────────────────────────────────────────────────────────────

const JOB_NEEDS: Record<string, { RBT: boolean; BLS: boolean; LBA: boolean }> = {
  RBT: { RBT: true, BLS: true, LBA: false },
  BT: { RBT: false, BLS: true, LBA: false },
  BCBA: { RBT: false, BLS: true, LBA: true },
  "Lead Trainer": { RBT: true, BLS: true, LBA: false },
  "Asst. Trainer": { RBT: true, BLS: true, LBA: false },
};

export function buildStaff(schedule: Sheet, tracker: Sheet, o: Overrides = {}) {
  const issues: Issue[] = [];
  const year = o.assumeYearForShortDates;
  const sched = records(schedule, "Staff").filter((r) => r["Staff"]?.trim());
  const track = records(tracker, "Employee Name").filter((r) => r["Employee Name"]?.trim());

  // Match each schedule row to one tracker row: explicit override, then exact text, then unique trimmed match.
  const used = new Set<number>();
  const schedToTrack = new Map<number, number>();
  sched.forEach((s, si) => {
    const name = s["Staff"];
    const target = o.staffScheduleToTracker?.[name] ?? o.staffScheduleToTracker?.[name.trim()];
    let ti = -1;
    if (target !== undefined) ti = track.findIndex((t, i) => !used.has(i) && t["Employee Name"] === target);
    if (ti < 0) ti = track.findIndex((t, i) => !used.has(i) && t["Employee Name"] === name);
    if (ti < 0) {
      const c = track.map((t, i) => [t, i] as const).filter(([t, i]) => !used.has(i) && t["Employee Name"].trim().toLowerCase() === name.trim().toLowerCase());
      if (c.length === 1) ti = c[0][1];
      else if (c.length > 1) issues.push({ kind: "warning", subject: name, message: "Schedule name matches more than one tracker row; add an override." });
    }
    if (ti >= 0) {
      used.add(ti);
      schedToTrack.set(si, ti);
    } else {
      issues.push({ kind: "warning", subject: name, message: "Schedule staff row has no Employee tracker row; imported from the schedule only." });
    }
  });
  const trackToSched = new Map([...schedToTrack].map(([s, t]) => [t, s]));

  const rows: StaffRow[] = [];
  const build = (t: Record<string, string> | null, s: Record<string, string> | null): StaffRow => {
    const rawTracker = t?.["Employee Name"] ?? "";
    const schedName = s?.["Staff"]?.trim() ?? "";
    const trackerName = rawTracker.trim();
    const display = (t && o.staffTrackerDisplayName?.[rawTracker]) || schedName || trackerName;
    const { first, last } = splitName(trackerName || schedName);
    const aliases = [...new Set([schedName, trackerName].filter((a) => a && a !== display))];
    const active = t ? t["Work Status"]?.trim() === "Active" : yes(s?.["Active?"]);
    const job = t?.["Role"]?.trim() || null;
    const notes = t?.["Notes"]?.trim() || "";
    const bday = parseMonthDay(t?.["Birthday"]);
    const cert = t?.["RBT Cert. #"]?.trim();
    const wt = t?.["Work Type"]?.trim();
    const needs = (job && JOB_NEEDS[job]) || { RBT: false, BLS: false, LBA: false };
    const credentials = (["RBT", "BLS", "LBA"] as const).map((type) => {
      const raw = (t?.[`${type} Exp`] ?? "").trim();
      if (/^n\/?a$/i.test(raw)) return { type, required: false, expires_on: null };
      const d = parseDate(raw, year);
      if (raw && !d) issues.push({ kind: "warning", subject: display, message: `${type} expiration "${raw}" isn't a date; left blank.` });
      return { type, required: needs[type] || !!d, expires_on: d };
    });
    const role = s?.["Role"]?.trim();
    const scheduleRole = role === "RBT" || role === "Float" ? role : null;
    if (s && role && !scheduleRole) issues.push({ kind: "warning", subject: display, message: `Schedule role "${role}" isn't RBT or Float; not schedulable.` });
    return {
      key: rawTracker || schedName,
      display_name: display,
      first_name: first,
      last_name: last,
      aliases,
      is_active: active,
      hire_date: parseDate(t?.["Date of Hire"], year),
      end_date: !active && notes ? lastDateIn(notes, year) : null,
      end_reason: !active && notes ? notes : null,
      job_title: job,
      work_type: wt === "Full Time" ? "full_time" : wt === "Part Time" ? "part_time" : null,
      schedulable: !!s && yes(s["Active?"]) && !!scheduleRole,
      schedule_role: scheduleRole,
      max_weekly_hours: num(s?.["Max Weekly Hours"]),
      works_weekdays: s ? (WEEKDAYS.map((d, i) => (yes(s[d]) ? i + 1 : 0)).filter(Boolean) as Weekday[]) : [1, 2, 3, 4, 5],
      available_am: s ? yes(s["Morning Available?"]) : true,
      available_midday: s ? yes(s["Midday Available?"]) : true,
      available_pm: s ? yes(s["Afternoon Available?"]) : true,
      can_home: yes(s?.["Can Home?"]),
      tricare_certified: yes(s?.["Tricare certified?"]),
      on_call_eligible: yes(s?.["On Call Eligible"]),
      exclude_while_training: yes(s?.["Exclude while training"]) && !o.staffNotInTraining?.includes(schedName),
      availability_mode: s && o.staffAvailabilityByDate?.includes(schedName) ? "hourly_by_date" : "standard",
      birthday_month: bday?.month ?? null,
      birthday_day: bday?.day ?? null,
      notes: [s?.["Notes"]?.trim(), active && notes ? notes : ""].filter(Boolean).join(" · ") || null,
      cert_number: cert && !/^n\/?a$/i.test(cert) ? cert : null,
      credentials,
    };
  };

  track.forEach((t, ti) => {
    const si = trackToSched.get(ti);
    rows.push(build(t, si === undefined ? null : sched[si]));
  });
  sched.forEach((s, si) => {
    if (!schedToTrack.has(si)) rows.push(build(null, s));
  });

  for (const r of rows) {
    if (r.schedulable && !r.is_active) issues.push({ kind: "warning", subject: r.display_name, message: "Active on the schedule but Inactive in the Employee tracker." });
    if (r.is_active && !r.schedulable && (r.job_title === "RBT" || r.job_title === "BT"))
      issues.push({ kind: "info", subject: r.display_name, message: "Active RBT/BT that isn't schedulable (no active schedule row)." });
  }
  const seen = new Map<string, number>();
  for (const r of rows.filter((x) => x.is_active)) seen.set(r.display_name.toLowerCase(), (seen.get(r.display_name.toLowerCase()) ?? 0) + 1);
  for (const [n, c] of seen) if (c > 1) issues.push({ kind: "warning", subject: n, message: "Two active staff share this display name; add a display-name override." });

  return { staff: rows, issues };
}

// ─── Clients ────────────────────────────────────────────────────────────────

export function buildClients(schedule: Sheet, tracker: Sheet, o: Overrides = {}) {
  const issues: Issue[] = [];
  const year = o.assumeYearForShortDates;
  const sessions = records(schedule, "Client").filter((r) => r["Client"]?.trim());
  const track = records(tracker, "Employee Name").filter((r) => r["Employee Name"]?.trim());

  const clients = new Map<string, ClientRow>();
  for (const t of track) {
    const name = t["Employee Name"].trim();
    const { first, last } = splitName(name);
    const active = t["Work Status"]?.trim() === "Active";
    const note = t["Notes"]?.trim() || null;
    clients.set(name, {
      key: name,
      first_name: first,
      last_name: last,
      aliases: [],
      is_active: active,
      location: t["Location"]?.trim() === "In-home" ? "home" : "clinic",
      service_start: null,
      service_end: !active && note ? lastDateIn(note, year) : null,
      end_reason: !active ? note : null,
      weekly_hour_limit: null,
      notes: active ? note : null,
      slots: [],
    });
  }

  // Last service date per session; a client's service ends only when every session still in use has ended.
  const sessionEnds = new Map<string, { active: boolean; end: string | null }[]>();
  sessions.forEach((s, i) => {
    const session = s["Client"].trim();
    const target = o.clientSessionToTracker?.[session] ?? (s["Attendance Log Name"]?.trim() || "");
    const c = target ? clients.get(target) : undefined;
    if (!c) {
      issues.push({ kind: "warning", subject: session, message: target ? `Attendance name "${target}" isn't in the Client tracker; session skipped.` : "No attendance name; session skipped. Add an override." });
      return;
    }
    const base = session.replace(/\s+(AM|PM)$/i, "");
    const label = session.slice(base.length).trim().toUpperCase();
    if (base !== c.key && !c.aliases.includes(base)) c.aliases.push(base);

    const start = parseTime(s["Default Start"]);
    const end = parseTime(s["Default End"]);
    const ss = parseDate(s["Service Start Date"], year);
    const se = parseDate(s["Last Service Date"], year);
    if (ss && (!c.service_start || ss < c.service_start)) c.service_start = ss;
    (sessionEnds.get(c.key) ?? sessionEnds.set(c.key, []).get(c.key)!).push({ active: yes(s["Active?"]), end: se });
    const lim = num(s["Weekly Hour Limit"]);
    if (lim !== null) c.weekly_hour_limit = Math.max(c.weekly_hour_limit ?? 0, lim);

    if (!start || !end || end <= start) {
      issues.push({ kind: "warning", subject: session, message: "Session has no valid default start/end; slot skipped." });
      return;
    }
    const overrides: SlotRow["overrides"] = [];
    WEEKDAYS.forEach((d, wi) => {
      const os = parseTime(s[`${d} Start Override`]);
      const oe = parseTime(s[`${d} End Override`]);
      if (os && oe && oe > os && (os !== start || oe !== end)) overrides.push({ weekday: (wi + 1) as Weekday, start_time: os, end_time: oe });
      else if ((s[`${d} Start Override`] || s[`${d} End Override`]) && !(os && oe && oe > os))
        issues.push({ kind: "warning", subject: session, message: `${d} override is incomplete or invalid; ignored.` });
    });
    const room = s["Room/Location"]?.trim();
    const slotLoc = room?.toLowerCase() === "home" ? "home" : null;
    if (slotLoc === "home" && c.location !== "home" && yes(s["Active?"]))
      issues.push({ kind: "info", subject: session, message: "Active home session for a client listed as Clinic in the tracker." });
    c.slots.push({
      legacy_name: session,
      label,
      default_start: start,
      default_end: end,
      weekdays: WEEKDAYS.map((d, wi) => (yes(s[d]) ? wi + 1 : 0)).filter(Boolean) as Weekday[],
      location: slotLoc,
      is_active: yes(s["Active?"]),
      sort: i,
      overrides,
    });
  });

  for (const c of clients.values()) {
    const ends = sessionEnds.get(c.key);
    if (ends?.length) {
      const inUse = ends.some((e) => e.active) ? ends.filter((e) => e.active) : ends;
      const last = inUse.every((e) => e.end) ? (inUse.map((e) => e.end!).sort().at(-1) ?? null) : null;
      if (last && (!c.service_end || last > c.service_end)) c.service_end = last;
    }
    if (o.today && c.is_active && c.service_end && c.service_end < o.today) {
      c.is_active = false;
      c.end_reason = c.end_reason ?? `Last service date ${c.service_end} has passed`;
      c.slots.forEach((s) => (s.is_active = false));
      issues.push({ kind: "info", subject: c.key, message: `Active in the tracker, but service ended ${c.service_end}; imported as inactive.` });
    }
    const anyActive = c.slots.some((s) => s.is_active);
    if (c.is_active && c.slots.length === 0) issues.push({ kind: "warning", subject: c.key, message: "Active in the tracker but has no session on the schedule." });
    if (c.is_active && c.slots.length > 0 && !anyActive) issues.push({ kind: "warning", subject: c.key, message: "Active in the tracker but every schedule session is off." });
    if (!c.is_active && anyActive) issues.push({ kind: "warning", subject: c.key, message: "Inactive in the tracker but has an active schedule session." });
    if (c.location === "home" && c.slots.some((s) => s.is_active && s.location === null))
      issues.push({ kind: "info", subject: c.key, message: "In-home in the tracker but the schedule's room column is blank." });
  }

  return { clients: [...clients.values()], issues };
}
