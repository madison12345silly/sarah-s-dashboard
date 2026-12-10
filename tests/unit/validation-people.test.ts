import { describe, expect, it } from "vitest";
import { clientSchema, formObject, issuesToFieldErrors, slotSchema, staffSchema } from "@/lib/validation/people";

const fd = (entries: [string, string][]) => {
  const f = new FormData();
  for (const [k, v] of entries) f.append(k, v);
  return formObject(f);
};

const baseStaff: [string, string][] = [
  ["display_name", " Avi "], ["first_name", "Avianna"], ["last_name", ""], ["aliases", "Av, , Avi R"],
  ["is_active", "on"], ["hire_date", "2025-01-02"], ["end_date", ""], ["job_title_id", ""], ["work_type", "full_time"],
  ["schedulable", "on"], ["schedule_role", "RBT"], ["max_weekly_hours", "30"],
  ["works_weekdays", "1"], ["works_weekdays", "3"], ["works_weekdays", "3"],
  ["available_am", "on"], ["availability_mode", "standard"], ["birthday", "2/29"], ["notes", ""],
];

describe("staff validation", () => {
  it("cleans up a valid form", () => {
    const r = staffSchema.safeParse(fd(baseStaff));
    expect(r.success).toBe(true);
    expect(r.data).toMatchObject({
      display_name: "Avi", last_name: null, aliases: ["Av", "Avi R"], works_weekdays: [1, 3], max_weekly_hours: 30,
      available_am: true, available_pm: false, birthday_month: 2, birthday_day: 29, notes: null, job_title_id: null,
    });
  });

  it("explains each problem against the right field", () => {
    const bad = baseStaff
      .filter(([k]) => !["display_name", "schedule_role", "works_weekdays", "birthday", "max_weekly_hours", "end_date"].includes(k))
      .concat([["display_name", "  "], ["schedule_role", ""], ["birthday", "2/30"], ["max_weekly_hours", "99"], ["end_date", "2024-01-01"]]);
    const r = staffSchema.safeParse(fd(bad));
    expect(r.success).toBe(false);
    const e = issuesToFieldErrors(r.error!);
    expect(e.display_name).toMatch(/required/);
    expect(e.birthday).toMatch(/doesn't exist/);
    expect(e.max_weekly_hours).toMatch(/80 or less/);
    expect(e.schedule_role).toMatch(/schedule role/);
    expect(e.works_weekdays).toMatch(/weekday/);
    expect(e.end_date).toMatch(/before the hire date/);
  });

  it("won't make an inactive person schedulable", () => {
    const r = staffSchema.safeParse(fd(baseStaff.filter(([k]) => k !== "is_active")));
    expect(issuesToFieldErrors(r.error!).schedulable).toMatch(/Inactive/);
  });
});

describe("client validation", () => {
  it("requires a client code and orders service dates", () => {
    const r = clientSchema.safeParse(fd([["display_initials", ""], ["location", "clinic"], ["service_start", "2026-10-19"], ["service_end", "2026-10-01"]]));
    const e = issuesToFieldErrors(r.error!);
    expect(e.display_initials).toMatch(/required/);
    expect(e.service_end).toMatch(/before the start/);
  });
  it("accepts a code, never a name field", () => {
    const r = clientSchema.safeParse(fd([["display_initials", " KapWi "], ["first_name", "Should be ignored"], ["location", "clinic"]]));
    expect(r.success && r.data.display_initials).toBe("KapWi");
    expect(r.success && "first_name" in r.data).toBe(false);
    expect(issuesToFieldErrors(clientSchema.safeParse(fd([["display_initials", "Ka Lo"], ["location", "clinic"]])).error!).display_initials).toMatch(/no spaces/);
  });
  it("rejects an unknown location", () => {
    const r = clientSchema.safeParse(fd([["display_initials", "AvLa"], ["location", "moon"]]));
    expect(issuesToFieldErrors(r.error!).location).toBeTruthy();
  });
});

describe("session slot validation", () => {
  const slot: [string, string][] = [["label", "PM"], ["default_start", "13:00"], ["default_end", "15:00"], ["weekdays", "1"], ["weekdays", "5"], ["is_active", "on"]];
  it("returns the slot and its weekday overrides", () => {
    const r = slotSchema.safeParse(fd([...slot, ["thu_start", "09:45"], ["thu_end", "12:00"]]));
    expect(r.data).toEqual({
      slot: { label: "PM", default_start: "13:00", default_end: "15:00", weekdays: [1, 5], location: null, room: null, is_active: true, notes: null },
      overrides: [{ weekday: 4, start_time: "09:45", end_time: "12:00" }],
    });
  });
  it("catches backwards times, half-filled overrides and no weekdays", () => {
    const r = slotSchema.safeParse(fd([["label", ""], ["default_start", "15:00"], ["default_end", "13:00"], ["mon_start", "08:00"], ["tue_start", "10:00"], ["tue_end", "09:00"]]));
    const e = issuesToFieldErrors(r.error!);
    expect(e.default_end).toMatch(/after the start/);
    expect(e.weekdays).toMatch(/weekday/);
    expect(e.mon_start).toMatch(/both/);
    expect(e.tue_end).toMatch(/after start/);
  });
});
