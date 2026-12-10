// Turns the Master A / Master B export into rotation assignments. Pure (no database), so it can be tested.
// Rows are matched to sessions by the sheet's session name (mapped to client code + session label by the
// caller, since names aren't stored), never by row position. Names go into issues for the gitignored report, never to the console.
import type { Issue, Overrides } from "./people";

export type RotationExport = { A: string[][]; B: string[][]; orphanRows?: Record<string, { blankClient: number; refError: number }> };
export type SlotRef = { id: string; legacyName: string | null; active: boolean };
export type StaffRef = { id: string; displayName: string; aliases: string[]; active: boolean; schedulable: boolean };
export type RotationRow = { template: "A" | "B"; slotId: string; weekday: number; staffId: string };

export function buildRotation(exp: RotationExport, slots: SlotRef[], staff: StaffRef[], overrides: Overrides = {}) {
  const issues: Issue[] = [];
  const rows: RotationRow[] = [];
  const bySlot = new Map(slots.filter((s) => s.legacyName).map((s) => [s.legacyName!.trim().toLowerCase(), s]));
  const findStaff = (raw: string) => {
    const name = overrides.staffScheduleToTracker?.[raw] ?? raw;
    const lc = [raw, name].map((n) => n.trim().toLowerCase());
    const hits = staff.filter((s) => lc.includes(s.displayName.toLowerCase()) || s.aliases.some((a) => lc.includes(a.toLowerCase())));
    return hits.length === 1 ? hits[0] : hits.find((h) => h.active) ?? hits[0];
  };
  const skipped = { leftStaff: 0, inactiveSlot: 0 };

  for (const template of ["A", "B"] as const) {
    for (const [session, , ...days] of exp[template]) {
      const slot = bySlot.get(session.trim().toLowerCase());
      if (!slot) {
        if (days.some(Boolean)) issues.push({ kind: "warning", subject: `Week ${template}: ${session}`, message: "No session with this name; its RBTs were not imported." });
        continue;
      }
      days.forEach((raw, i) => {
        const name = raw?.trim();
        if (!name) return;
        if (!slot.active) { skipped.inactiveSlot++; return; }
        const person = findStaff(name);
        if (!person) {
          issues.push({ kind: "warning", subject: `Week ${template}: ${session}`, message: `"${name}" matches no staff member; left empty.` });
          return;
        }
        if (!person.active || !person.schedulable) {
          skipped.leftStaff++;
          issues.push({ kind: "info", subject: `Week ${template}: ${session}`, message: `${person.displayName} is not active/schedulable; ${["Mon", "Tue", "Wed", "Thu", "Fri"][i]} left empty.` });
          return;
        }
        rows.push({ template, slotId: slot.id, weekday: i + 1, staffId: person.id });
      });
    }
    const o = exp.orphanRows?.[template];
    if (o && o.blankClient + o.refError > 0)
      issues.push({ kind: "info", subject: `Week ${template}`, message: `${o.blankClient + o.refError} rows in the sheet had RBTs but no client (blank or #REF!), from the row-position drift. They were skipped.` });
  }
  return { rows, issues, skipped };
}
