import { describe, expect, it } from "vitest";
import { blocksOf, evaluate, pickerOptions, primaryBlock, reasonsFor, type SessionInfo, type StaffInfo } from "@/lib/schedule/rules";

// Made-up people only.
const rbt = (id: string, over: Partial<StaffInfo> = {}): StaffInfo => ({
  id, name: id, active: true, schedulable: true, worksWeekdays: [1, 2, 3, 4, 5], am: true, midday: true, pm: true,
  canHome: false, tricare: false, maxWeeklyHours: 40, inTraining: false, ...over,
});
const ses = (id: string, over: Partial<SessionInfo> = {}): SessionInfo => ({
  id, day: "2027-01-04", weekday: 1, start: "08:00", end: "12:00", location: "clinic", requiresTricare: false,
  staffId: null, status: null, ...over,
});
const codes = (r: { code: string }[]) => r.map((x) => x.code);

describe("blocks", () => {
  it("a session belongs to every block it touches, and is listed under the one it starts in", () => {
    expect(blocksOf({ start: "08:00", end: "12:00" })).toEqual(["am"]);
    expect(blocksOf({ start: "08:00", end: "14:00" })).toEqual(["am", "midday"]);
    expect(blocksOf({ start: "14:00", end: "17:00" })).toEqual(["midday", "pm"]);
    expect(blocksOf({ start: "17:00", end: "18:00" })).toEqual(["pm"]);
    expect(primaryBlock({ start: "11:00" })).toBe("am");
    expect(primaryBlock({ start: "12:00" })).toBe("midday");
    expect(primaryBlock({ start: "15:00" })).toBe("pm");
  });
});

describe("who can take a session", () => {
  it("checks working days, blocks, home, Tricare, training and staff list", () => {
    expect(codes(reasonsFor(ses("s", { weekday: 2 }), rbt("Ana", { worksWeekdays: [1, 3] }), []))).toEqual(["not_working_day"]);
    expect(codes(reasonsFor(ses("s", { start: "14:00", end: "17:00" }), rbt("Ana", { pm: false }), []))).toEqual(["block_unavailable"]);
    expect(codes(reasonsFor(ses("s", { location: "home" }), rbt("Ana"), []))).toEqual(["needs_home"]);
    expect(codes(reasonsFor(ses("s", { location: "home" }), rbt("Ana", { canHome: true }), []))).toEqual([]);
    expect(codes(reasonsFor(ses("s", { requiresTricare: true }), rbt("Ana"), []))).toEqual(["needs_tricare"]);
    expect(codes(reasonsFor(ses("s"), rbt("Ana", { inTraining: true }), []))).toEqual(["in_training"]);
    expect(codes(reasonsFor(ses("s"), rbt("Ana", { active: false }), []))).toEqual(["inactive"]);
  });

  it("catches double-booking on the same day only, ignoring cancelled sessions", () => {
    const other = ses("o", { start: "11:00", end: "14:00", staffId: "Ana" });
    expect(codes(reasonsFor(ses("s"), rbt("Ana"), [other]))).toEqual(["double_booked"]);
    expect(codes(reasonsFor(ses("s"), rbt("Ana"), [{ ...other, day: "2027-01-05", weekday: 2 }]))).toEqual([]);
    expect(codes(reasonsFor(ses("s"), rbt("Ana"), [{ ...other, start: "12:00" }]))).toEqual([]); // back-to-back is fine
    expect(codes(reasonsFor(ses("s"), rbt("Ana"), [{ ...other, staffId: null, status: "client_cancelled" }]))).toEqual([]);
  });

  it("checks max weekly hours, without counting the session twice", () => {
    const week = [1, 2, 3, 4].map((d) => ses(`d${d}`, { day: `2027-01-0${3 + d}`, weekday: d, staffId: "Ana" })); // 16 h
    const fri = ses("fri", { day: "2027-01-08", weekday: 5 });
    expect(codes(reasonsFor(fri, rbt("Ana", { maxWeeklyHours: 18 }), week))).toEqual(["over_max"]);
    expect(codes(reasonsFor(fri, rbt("Ana", { maxWeeklyHours: 20 }), week))).toEqual([]);
    expect(codes(reasonsFor(week[0], rbt("Ana", { maxWeeklyHours: 16 }), week))).toEqual([]);
  });

  it("respects time off, all day or overlapping only", () => {
    expect(codes(reasonsFor(ses("s"), rbt("Ana"), [], [{ staffId: "Ana", day: "2027-01-04", reason: "PTO" }]))).toEqual(["out"]);
    expect(codes(reasonsFor(ses("s"), rbt("Ana"), [], [{ staffId: "Ana", day: "2027-01-04", start: "13:00", end: "15:00", reason: "Appt" }]))).toEqual([]);
  });
});

describe("evaluate a week", () => {
  const staff = new Map([["Ana", rbt("Ana")], ["Bo", rbt("Bo", { worksWeekdays: [2] })]]);

  it("counts missing, conflicts and coverage; statuses need no RBT", () => {
    const r = evaluate(
      [
        ses("covered", { staffId: "Ana" }),
        ses("missing"),
        ses("double", { staffId: "Ana", start: "09:00", end: "10:00" }),
        ses("wrongday", { staffId: "Bo", start: "13:00", end: "15:00" }),
        ses("cancelled", { status: "client_cancelled" }),
      ],
      staff,
    );
    expect({ needed: r.needed, assigned: r.assigned, missing: r.missing, conflicts: r.conflicts }).toEqual({ needed: 4, assigned: 3, missing: 1, conflicts: 3 });
    expect(r.coverage).toBeCloseTo(0.75);
    expect(r.cells.get("cancelled")).toEqual({ kind: "status", status: "client_cancelled" });
    expect(r.cells.get("wrongday")?.kind).toBe("conflict");
    expect(r.hours.get("Ana")).toBe(5);
  });

  it("flags an assignment to someone no longer on the staff list", () => {
    const r = evaluate([ses("s", { staffId: "Gone" })], staff);
    expect(r.cells.get("s")?.kind).toBe("conflict");
  });
});

describe("picker", () => {
  it("offers eligible RBTs, least-booked first, and lists the rest with reasons", () => {
    const sessions = [ses("busy", { staffId: "Ana", day: "2027-01-05", weekday: 2 }), ses("target")];
    const { eligible, unavailable } = pickerOptions(sessions[1], sessions, [rbt("Ana"), rbt("Cy"), rbt("Bo", { worksWeekdays: [2] }), rbt("Old", { active: false })]);
    expect(eligible.map((e) => e.staff.id)).toEqual(["Cy", "Ana"]);
    expect(unavailable.map((u) => [u.staff.id, codes(u.reasons)])).toEqual([["Bo", ["not_working_day"]]]);
  });
});
