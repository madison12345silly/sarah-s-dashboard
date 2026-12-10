import { describe, expect, it } from "vitest";
import { buildRotation } from "@/lib/import/rotation";

// Made-up names only.
const slots = [
  { id: "s1", legacyName: "Avery", active: true },
  { id: "s2", legacyName: "Avery PM", active: true },
  { id: "s3", legacyName: "Blake", active: false },
];
const staff = [
  { id: "r1", displayName: "Robin", aliases: [], active: true, schedulable: true },
  { id: "r2", displayName: "Sam", aliases: ["Sammy"], active: true, schedulable: true },
  { id: "r3", displayName: "Gone", aliases: [], active: false, schedulable: true },
];

describe("rotation import", () => {
  it("matches sessions by name, staff by name, alias or override, and skips leavers", () => {
    const { rows, issues, skipped } = buildRotation(
      {
        A: [
          ["Avery", "", "Robin", "", "Rob", "Sammy", ""],
          ["avery pm", "", "Gone", "", "", "", ""],
          ["Blake", "", "Robin", "", "", "", ""],
          ["Nobody", "", "Robin", "", "", "", ""],
        ],
        B: [["Avery", "", "", "Sam", "", "", "Mystery"]],
        orphanRows: { A: { blankClient: 2, refError: 1 }, B: { blankClient: 0, refError: 0 } },
      },
      slots,
      staff,
      { staffScheduleToTracker: { Rob: "Robin" } },
    );
    expect(rows).toEqual([
      { template: "A", slotId: "s1", weekday: 1, staffId: "r1" },
      { template: "A", slotId: "s1", weekday: 3, staffId: "r1" },
      { template: "A", slotId: "s1", weekday: 4, staffId: "r2" },
      { template: "B", slotId: "s1", weekday: 2, staffId: "r2" },
    ]);
    expect(skipped).toEqual({ leftStaff: 1, inactiveSlot: 1 });
    expect(issues.map((i) => i.kind + ":" + i.subject)).toEqual([
      "info:Week A: avery pm",
      "warning:Week A: Nobody",
      "info:Week A",
      "warning:Week B: Avery",
    ]);
  });
});
