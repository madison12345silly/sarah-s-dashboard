import { describe, expect, it } from "vitest";
import { clientName, dateLabel, time12, weekdaysLabel } from "@/lib/format";

describe("formatting", () => {
  it("labels weekday sets", () => {
    expect(weekdaysLabel([1, 2, 3, 4, 5])).toBe("Mon–Fri");
    expect(weekdaysLabel([2, 3, 4])).toBe("Tue–Thu");
    expect(weekdaysLabel([1, 3, 5])).toBe("Mon, Wed, Fri");
    expect(weekdaysLabel([1, 2])).toBe("Mon, Tue");
    expect(weekdaysLabel([])).toBe("None");
  });
  it("formats times and dates without timezone drift", () => {
    expect(time12("13:00:00")).toBe("1:00 PM");
    expect(time12("00:30")).toBe("12:30 AM");
    expect(time12("12:00")).toBe("12:00 PM");
    expect(dateLabel("2026-01-01")).toBe("Jan 1, 2026");
  });
  it("matches the SQL client-name rules", () => {
    expect(clientName("Avery", "Lane", "full")).toBe("Avery Lane");
    expect(clientName("Avery", "Lane", "first_last_initial")).toBe("Avery L.");
    expect(clientName("Avery", null, "first_last_initial")).toBe("Avery");
    expect(clientName("Avery", "Lane", "initials")).toBe("AL");
  });
});
