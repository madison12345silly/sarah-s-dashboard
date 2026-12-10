import { describe, expect, it } from "vitest";
import { dailyCoverage } from "@/lib/schedule/daily";
import type { SessionInfo, StaffInfo } from "@/lib/schedule/rules";

// Made-up people only.
const person = (id: string, name: string, extra: Partial<StaffInfo> = {}): StaffInfo => ({
  id, name, active: true, schedulable: true, worksWeekdays: [1, 2, 3, 4, 5], am: true, midday: true, pm: true,
  canHome: true, tricare: true, maxWeeklyHours: null, inTraining: false, ...extra,
});
const s = (id: string, day: string, start: string, end: string, staffId: string | null, status: string | null = null): SessionInfo => ({
  id, day, weekday: 1, start, end, location: "clinic", requiresTricare: false, staffId, status,
});
const MON = "2027-02-01";

describe("dailyCoverage", () => {
  const staff = [person("a", "Avery"), person("b", "Bo", { pm: false }), person("c", "Cam"), person("d", "Dee", { worksWeekdays: [2, 3] })];
  const sessions = [
    s("1", MON, "08:00", "12:00", "a"),
    s("2", MON, "13:00", "15:00", null),
    s("3", MON, "15:00", "17:00", "c"),
    s("4", MON, "08:00", "12:00", null, "client_out"),
    s("5", "2027-02-02", "08:00", "12:00", "b"), // another day: not shown
  ];
  const outs = [{ staffId: "c", day: MON, start: "14:00", end: "17:00", reason: "Approved Time Off" }];
  const r = dailyCoverage(MON, 1, sessions, staff, outs);
  const row = (id: string) => r.rows.find((x) => x.staff.id === id)!.cells;

  it("shows what each RBT is doing per block", () => {
    expect(row("a")).toMatchObject({ am: { kind: "busy" }, midday: { kind: "available" }, pm: { kind: "available" } });
    expect(row("b")).toMatchObject({ am: { kind: "available" }, pm: { kind: "off" } });
    expect(row("c")).toMatchObject({ am: { kind: "available" }, midday: { kind: "out" }, pm: { kind: "out" } }); // out wins over booked
    expect(row("d")).toMatchObject({ am: { kind: "off" } });
  });

  it("counts available RBTs per block", () => {
    expect(r.available).toEqual({ am: 2, midday: 2, pm: 1 });
  });

  it("lists sessions without an RBT, with who can take them", () => {
    expect(r.needed).toBe(3);
    expect(r.notNeeded).toBe(1);
    expect(r.missing.map((m) => m.session.id)).toEqual(["2"]);
    expect(r.missing[0].options.map((p) => p.id)).toEqual(["a", "b"]); // Cam is out, Dee doesn't work Mondays
  });

  it("flags a booked RBT who is out", () => {
    expect(r.outConflicts.map((x) => x.id)).toEqual(["3"]);
    expect(r.outToday.map((x) => x.staff.id)).toEqual(["c"]);
  });
});
