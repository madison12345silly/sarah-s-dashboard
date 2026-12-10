import { describe, expect, it } from "vitest";
import { buildClients, buildStaff, lastDateIn, parseDate, parseMonthDay, parseTime, splitName } from "@/lib/import/people";

// Made-up people only.
const SCHED_STAFF_H = ["Active?", "Staff", "Role", "Mon", "Tue", "Wed", "Thu", "Fri", "Can Home?", "Max Weekly Hours", "Notes", "Morning Available?", "Midday Available?", "Afternoon Available?", "On Call Eligible", "Exclude while training", "Tricare certified?"];
const TRACK_STAFF_H = ["", "RBT Cert. #", "Date of Hire", "Employee Name", "Birthday", "Role", "RBT Exp", "BLS Exp", "LBA Exp", "RBT Status", "BLS Status", "LBA Status", "Work Type", "Work Status", "RBT Days Left", "BLS  Days Left", "LBA Days Left", "Notes"];
const SCHED_CLIENT_H = ["Active?", "Client", "Default Start", "Default End", "Mon", "Tue", "Wed", "Thu", "Fri", "Room/Location", "Notes", "Mon Start Override", "Mon End Override", "Tue Start Override", "Tue End Override", "Wed Start Override", "Wed End Override", "Thu Start Override", "Thu End Override", "Fri Start Override", "Fri End Override", "", "Attendance Log Name", "Service Start Date", "Last Service Date", "Weekly Hour Limit"];
const TRACK_CLIENT_H = ["", "Employee ID", "Date of Hire", "Employee Name", "Role", "Location", "Reporting Manager", "Work Type", "Work Status", "Notes"];

const sheet = (header: string[], rows: string[][]) => ({ values: [["Title"], [], [], header, ...rows] });
const Y5 = ["Yes", "Yes", "Yes", "Yes", "Yes"];

describe("cell parsing", () => {
  it("parses the date formats the sheets use", () => {
    expect(parseDate("Sep 12, 2024")).toBe("2024-09-12");
    expect(parseDate("6/28/2028")).toBe("2028-06-28");
    expect(parseDate("6/8/26")).toBe("2026-06-08");
    expect(parseDate("10/28", 2026)).toBe("2026-10-28");
    expect(parseDate("10/28")).toBeNull();
    expect(parseDate("n/a")).toBeNull();
    expect(parseDate("2/30/2026")).toBeNull();
  });
  it("parses 12-hour times", () => {
    expect(parseTime("8:00 AM")).toBe("08:00");
    expect(parseTime("12:00 PM")).toBe("12:00");
    expect(parseTime("12:30 AM")).toBe("00:30");
    expect(parseTime("3:00 PM")).toBe("15:00");
    expect(parseTime("")).toBeNull();
    expect(parseTime("noon")).toBeNull();
  });
  it("parses month/day birthdays without a year", () => {
    expect(parseMonthDay("9/8")).toEqual({ month: 9, day: 8 });
    expect(parseMonthDay("2/29")).toEqual({ month: 2, day: 29 });
    expect(parseMonthDay("13/1")).toBeNull();
    expect(parseMonthDay("")).toBeNull();
  });
  it("splits names and finds the latest date in a note", () => {
    expect(splitName("Avery Q. R.")).toEqual({ first: "Avery", last: "Q. R." });
    expect(splitName(" Avery ")).toEqual({ first: "Avery", last: null });
    expect(lastDateIn("Quit 4/26/2026 and 11/16/2026")).toBe("2026-11-16");
    expect(lastDateIn("quit on 10/18", 2026)).toBe("2026-10-18");
    expect(lastDateIn("On Hold")).toBeNull();
  });
});

describe("buildStaff", () => {
  const schedule = sheet(SCHED_STAFF_H, [
    ["Yes", "Avi", "RBT", "Yes", "Yes", "No", "Yes", "Yes", "Yes", "30", "Mornings", "Yes", "No", "Yes", "Yes", "No", "Yes"],
    ["Yes", "Bo", "Float", ...Y5, "", "20", "", "Yes", "Yes", "Yes", "No", "Yes", "No"],
    ["No", "Cy", "RBT", ...Y5, "No", "", "", "Yes", "Yes", "Yes", "No", "No", "No"],
    ["Yes", "Ghost", "RBT", ...Y5, "No", "40", "", "Yes", "Yes", "Yes", "No", "No", "No"],
  ]);
  const tracker = sheet(TRACK_STAFF_H, [
    ["", "RBT-1", "Jan 2, 2025", "Avianna", "3/4", "RBT", "1/1/2028", "2/2/2027", "n/a", "", "", "", "Full Time", "Active", "", "", "", ""],
    ["", "N/A", "Feb 3, 2025", "Bo", "", "Lead Trainer", "", "n/a", "n/a", "", "", "", "Part Time", "Active", "", "", "", ""],
    ["", "", "Mar 4, 2025", "Cy", "", "RBT", "", "", "n/a", "", "", "", "Full Time", "Inactive", "", "", "", "Quit 5/6/2026"],
    ["", "", "Apr 5, 2026", "Cy ", "", "RBT", "", "", "n/a", "", "", "", "Full Time", "Active", "", "", "", ""],
    ["", "", "", "", "", "", "", "", "n/a", "", "", "", "Full Time", "Inactive", "", "", "", ""],
  ]);
  const { staff, issues } = buildStaff(schedule, tracker, {
    staffScheduleToTracker: { Avi: "Avianna", Cy: "Cy" },
    staffTrackerDisplayName: { Cy: "Cy (former)" },
  });
  const by = (n: string) => staff.find((s) => s.display_name === n)!;

  it("merges schedule settings with tracker employment, using overrides for short names", () => {
    const a = by("Avi");
    expect(a).toMatchObject({ first_name: "Avianna", aliases: ["Avianna"], schedulable: true, schedule_role: "RBT", job_title: "RBT", is_active: true, hire_date: "2025-01-02", max_weekly_hours: 30, works_weekdays: [1, 2, 4, 5], available_midday: false, can_home: true, tricare_certified: true, birthday_month: 3, birthday_day: 4, cert_number: "RBT-1", work_type: "full_time" });
    expect(a.credentials).toEqual([
      { type: "RBT", required: true, expires_on: "2028-01-01" },
      { type: "BLS", required: true, expires_on: "2027-02-02" },
      { type: "LBA", required: false, expires_on: null },
    ]);
  });

  it("keeps two people with the same name apart (trailing space)", () => {
    const former = by("Cy (former)");
    expect(former).toMatchObject({ is_active: false, end_date: "2026-05-06", end_reason: "Quit 5/6/2026", schedulable: false });
    const current = by("Cy");
    expect(current).toMatchObject({ is_active: true, schedulable: false, hire_date: "2026-04-05" });
  });

  it("treats N/A cert numbers as blank and n/a credentials as not required", () => {
    const b = by("Bo");
    expect(b.cert_number).toBeNull();
    expect(b.credentials.find((c) => c.type === "BLS")).toEqual({ type: "BLS", required: false, expires_on: null });
    expect(b.credentials.find((c) => c.type === "RBT")).toEqual({ type: "RBT", required: true, expires_on: null });
  });

  it("skips blank rows and reports schedule rows with no tracker match", () => {
    expect(staff).toHaveLength(5);
    expect(issues.some((i) => i.subject === "Ghost" && /no Employee tracker row/.test(i.message))).toBe(true);
    expect(by("Ghost")).toMatchObject({ is_active: true, schedulable: true, job_title: null });
  });

  it("flags active RBTs nobody can schedule", () => {
    expect(issues.some((i) => i.subject === "Cy" && /isn't schedulable/.test(i.message))).toBe(true);
  });
});

describe("buildClients", () => {
  const schedule = sheet(SCHED_CLIENT_H, [
    ["Yes", "Avery", "8:00 AM", "12:00 PM", ...Y5, "", "", "", "", "", "", "", "", "9:45 AM", "12:00 PM", "", "", "", "Avery L", "10/19", "", "25"],
    ["Yes", "Avery PM", "1:00 PM", "3:00 PM", "Yes", "No", "Yes", "No", "Yes", "Home", "", "", "", "", "", "", "", "", "", "", "", "", "Avery L", "", "11/14"],
    ["Yes", "Blake", "8:00 AM", "12:00 PM", ...Y5, "", "", "", "", "", "", "", "", "", "", "", "", "", "", "", "", "", "30"],
    ["No", "Blake PM", "", "", "No", "Yes", "Yes", "No", "No", "", "", "", "", "", "", "", "", "", "", "", "", "", "", "", ""],
    ["Yes", "Nobody", "8:00 AM", "9:00 AM", ...Y5, "", "", "", "", "", "", "", "", "", "", "", "", "", "Not Listed"],
  ]);
  const tracker = sheet(TRACK_CLIENT_H, [
    ["", "", "", "Avery L", "Client", "Clinic", "", "", "Active"],
    ["", "", "", "Blake J", "Client", "In-home", "", "", "Active"],
    ["", "", "", "Casey", "Client", "Clinic", "", "", "Inactive", "Moved 4/28"],
  ]);
  const { clients, issues } = buildClients(schedule, tracker, { clientSessionToTracker: { Blake: "Blake J", "Blake PM": "Blake J" }, assumeYearForShortDates: 2026 });
  const by = (k: string) => clients.find((c) => c.key === k)!;

  it("groups session rows under one client and keeps each as a slot", () => {
    const a = by("Avery L");
    expect(a).toMatchObject({ first_name: "Avery", last_name: "L", aliases: ["Avery"], service_start: "2026-10-19", service_end: null, weekly_hour_limit: 25 });
    expect(a.slots.map((s) => [s.label, s.default_start, s.default_end, s.location])).toEqual([
      ["", "08:00", "12:00", null],
      ["PM", "13:00", "15:00", "home"],
    ]);
    expect(a.slots[0].overrides).toEqual([{ weekday: 4, start_time: "09:45", end_time: "12:00" }]);
    expect(a.slots[1].weekdays).toEqual([1, 3, 5]);
  });

  it("uses overrides for blank attendance names and skips slots without times", () => {
    const b = by("Blake J");
    expect(b.location).toBe("home");
    expect(b.slots).toHaveLength(1);
    expect(issues.some((i) => i.subject === "Blake PM" && /no valid default/.test(i.message))).toBe(true);
    expect(issues.some((i) => i.subject === "Blake J" && /room column is blank/.test(i.message))).toBe(true);
  });

  it("keeps tracker-only clients and parses discharge notes", () => {
    expect(by("Casey")).toMatchObject({ is_active: false, end_reason: "Moved 4/28", service_end: "2026-04-28", slots: [] });
  });

  it("ends service only when every session in use has ended, and inactivates clients past it", () => {
    const sched = sheet(SCHED_CLIENT_H, [
      ["Yes", "Dana", "8:00 AM", "12:00 PM", ...Y5, "", "", "", "", "", "", "", "", "", "", "", "", "", "Dana K", "", ""],
      ["No", "Dana PM", "1:00 PM", "3:00 PM", ...Y5, "", "", "", "", "", "", "", "", "", "", "", "", "", "Dana K", "", "11/16"],
      ["Yes", "Eli", "1:00 PM", "3:00 PM", ...Y5, "", "", "", "", "", "", "", "", "", "", "", "", "", "Eli C", "", "11/14"],
      ["Yes", "Eli PM", "3:00 PM", "5:00 PM", ...Y5, "", "", "", "", "", "", "", "", "", "", "", "", "", "Eli C", "", "11/14"],
    ]);
    const track = sheet(TRACK_CLIENT_H, [["", "", "", "Dana K", "Client", "Clinic", "", "", "Active"], ["", "", "", "Eli C", "Client", "Clinic", "", "", "Active"]]);
    const r = buildClients(sched, track, { assumeYearForShortDates: 2026, today: "2026-12-10" });
    const dana = r.clients.find((c) => c.key === "Dana K")!;
    const eli = r.clients.find((c) => c.key === "Eli C")!;
    expect(dana).toMatchObject({ is_active: true, service_end: null });
    expect(eli).toMatchObject({ is_active: false, service_end: "2026-11-14", end_reason: "Last service date 2026-11-14 has passed" });
    expect(eli.slots.every((s) => !s.is_active)).toBe(true);
  });

  it("reports sessions whose attendance name isn't in the tracker", () => {
    expect(clients.find((c) => c.key === "Not Listed")).toBeUndefined();
    expect(issues.some((i) => i.subject === "Nobody" && /isn't in the Client tracker/.test(i.message))).toBe(true);
  });
});

describe("staffNotInTraining override", () => {
  const schedule = sheet(SCHED_STAFF_H, [["Yes", "Di", "RBT", ...Y5, "No", "", "", "Yes", "Yes", "Yes", "No", "Yes", "No"]]);
  const tracker = sheet(TRACK_STAFF_H, [["", "", "Jan 2, 2025", "Di", "", "RBT", "", "", "n/a", "", "", "", "Full Time", "Active", "", "", "", ""]]);
  it("keeps the sheet's training flag unless the person is cleared", () => {
    expect(buildStaff(schedule, tracker, {}).staff[0].exclude_while_training).toBe(true);
    expect(buildStaff(schedule, tracker, { staffNotInTraining: ["Di"] }).staff[0].exclude_while_training).toBe(false);
  });
});
