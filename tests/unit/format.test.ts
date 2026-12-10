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
    expect(clientName("Avery", "Lane", "initials")).toBe("AvLa");
  });
});

describe("clinic short codes (KaLo)", () => {
  it("uses two letters of each name, keeping the saved code when there is one", async () => {
    const { clientName, initialsCode } = await import("@/lib/format");
    expect(initialsCode("avery", "LANE")).toBe("AvLa");
    expect(initialsCode("Ja'Nae", "O'Neil")).toBe("JaOn");
    expect(initialsCode("Avery", null)).toBe("Av");
    expect(clientName("Avery", "Lane", "initials", "AvL2")).toBe("AvL2");
    expect(clientName("Avery", "Lane", "full", "AvL2")).toBe("Avery Lane");
  });

  it("gives every clashing client a longer first-name part", async () => {
    const { assignInitials } = await import("@/lib/format");
    const codes = assignInitials([
      { id: "1", first: "Kara", last: "Lowe" },
      { id: "2", first: "Kapono", last: "Wise" },
      { id: "3", first: "Kalia", last: "Wing" },
      { id: "4", first: "Kobe", last: "Wise" },
    ]);
    expect(Object.fromEntries(codes)).toEqual({ "1": "KaLo", "2": "KapWi", "3": "KalWi", "4": "KoWi" });
  });

  it("avoids codes already taken and numbers identical names", async () => {
    const { assignInitials } = await import("@/lib/format");
    expect(assignInitials([{ id: "n", first: "Kara", last: "Lowe" }], ["kalo"]).get("n")).toBe("KarLo");
    const twins = assignInitials([{ id: "a", first: "Al", last: "Bo" }, { id: "b", first: "Al", last: "Bo" }]);
    expect(new Set(twins.values()).size).toBe(2);
  });
});
