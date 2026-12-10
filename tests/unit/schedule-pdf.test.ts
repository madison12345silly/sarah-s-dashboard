import { describe, expect, it } from "vitest";
import { PDFDocument } from "pdf-lib";
import { buildSchedulePdf, pdfSafe, staffInWeek } from "@/lib/schedule/pdf";
import type { GridRow } from "@/lib/schedule/model";
import type { SessionInfo, StaffInfo } from "@/lib/schedule/rules";

const person = (id: string, name: string): StaffInfo => ({
  id, name, active: true, schedulable: true, worksWeekdays: [1, 2, 3, 4, 5], am: true, midday: true, pm: true,
  canHome: true, tricare: true, maxWeeklyHours: null, inTraining: false,
});
const s = (id: string, weekday: number, staffId: string | null, status: string | null = null): SessionInfo => ({
  id, day: `2026-12-${13 + weekday}`, weekday, start: "08:00", end: "12:00", location: "clinic", requiresTricare: false, staffId, status,
});
const row = (key: string, client: string, cells: (SessionInfo | null)[]): GridRow => ({
  key, block: "am", client, label: "", start: "08:00", end: "12:00", home: false, cells: cells.map((c) => (c ? { id: c.id, session: c } : null)),
});
const staff = [person("a", "Avery"), person("b", "Bo"), person("c", "Cam")];
const rows = [
  row("1", "PaDo", [s("1", 1, "a"), s("2", 2, null), s("3", 3, null, "clinic_closed"), null, s("5", 5, "b")]),
  row("2", "LeRo", [s("6", 1, "b"), null, null, null, null]),
];
const week = { title: "Week of December 14, 2026", subtitle: "Week A", days: ["Mon", "Tue", "Wed", "Thu", "Fri"], printed: "December 10, 2026" };

describe("schedule PDF", () => {
  it("builds a team PDF", async () => {
    const bytes = await buildSchedulePdf(week, rows, staff, { kind: "team" });
    const doc = await PDFDocument.load(bytes);
    expect(doc.getPageCount()).toBe(1);
    expect(doc.getTitle()).toBe("Week of December 14, 2026");
  });

  it("builds one page per RBT who works that week", async () => {
    const ids = staffInWeek(rows, staff).map((p) => p.id);
    expect(ids).toEqual(["a", "b"]); // Cam has no sessions
    const doc = await PDFDocument.load(await buildSchedulePdf(week, rows, staff, { kind: "staff", staffIds: ids }));
    expect(doc.getPageCount()).toBe(2);
  });

  it("paginates a long team table", async () => {
    const many = Array.from({ length: 60 }, (_, i) => row(String(i), `C${i}`, [s(`x${i}`, 1, "a"), null, null, null, null]));
    const doc = await PDFDocument.load(await buildSchedulePdf(week, many, staff, { kind: "team" }));
    expect(doc.getPageCount()).toBeGreaterThan(2);
  });

  it("never fails on names outside the PDF font", async () => {
    expect(pdfSafe("Zoë · Ľubica “Lu” – 李")).toBe("Zoë · Lubica \"Lu\" - ?");
    const odd = [person("a", "Ľubica 李")];
    await expect(buildSchedulePdf(week, [row("1", "PaDo", [s("1", 1, "a"), null, null, null, null])], odd, { kind: "team" })).resolves.toBeInstanceOf(Uint8Array);
  });
});
