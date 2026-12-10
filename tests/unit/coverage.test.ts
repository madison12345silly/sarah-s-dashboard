import { describe, expect, it } from "vitest";
import { cellKey, evaluateWeek, type Session } from "@/lib/schedule/coverage";

const am: Session = { id: "a", start: "08:00", end: "12:00", weekdays: [1, 2, 3, 4, 5] };
const am2: Session = { id: "b", start: "09:00", end: "11:00", weekdays: [1] };
const pm: Session = { id: "c", start: "13:00", end: "15:00", weekdays: [1, 3] };

describe("week coverage", () => {
  it("counts only scheduled days, and empty cells as missing", () => {
    const r = evaluateWeek([pm], { [cellKey("c", 1)]: "x" }, []);
    expect(r.scheduled).toBe(2);
    expect(r.missing).toBe(1);
    expect(r.coverage).toBe(0.5);
    expect(r.cells.get(cellKey("c", 2))).toEqual({ kind: "off" });
  });
  it("flags the same RBT in overlapping sessions on the same day, but not back-to-back ones", () => {
    const r = evaluateWeek([am, am2, pm], { [cellKey("a", 1)]: "x", [cellKey("b", 1)]: "x", [cellKey("c", 1)]: "x" }, []);
    expect(r.cells.get(cellKey("a", 1))).toMatchObject({ kind: "conflict", reason: "double_booked" });
    expect(r.cells.get(cellKey("b", 1))).toMatchObject({ kind: "conflict", reason: "double_booked" });
    expect(r.cells.get(cellKey("c", 1))).toEqual({ kind: "covered", staffId: "x" });
  });
  it("flags an RBT scheduled on a day they're out", () => {
    const r = evaluateWeek([pm], { [cellKey("c", 3)]: "x" }, [{ staffId: "x", weekday: 3, reason: "PTO" }], () => "Jo");
    expect(r.cells.get(cellKey("c", 3))).toEqual({ kind: "conflict", reason: "staff_out", detail: "Jo is out (PTO)" });
  });
  it("reaches 100% only when every scheduled session is covered without conflicts", () => {
    const full = Object.fromEntries([1, 2, 3, 4, 5].map((d) => [cellKey("a", d), "x"]));
    expect(evaluateWeek([am], full, []).coverage).toBe(1);
    expect(evaluateWeek([am], full, [{ staffId: "x", weekday: 2, reason: "Sick" }]).coverage).toBe(0.8);
  });
});
