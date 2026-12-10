// Daily coverage: for one date, what each RBT is doing in each block, and which sessions need someone.
// Pure, so the page and the tests agree.
import { BLOCKS, blocksOf, pickerOptions, type BlockKey, type SessionInfo, type StaffInfo, type StaffOut } from "./rules";

export type DayCell =
  | { kind: "out"; reason: string }
  | { kind: "busy"; sessionIds: string[] }
  | { kind: "off"; why: string } // doesn't work this day or block
  | { kind: "available" };

export type DayStaffRow = { staff: StaffInfo; cells: Record<BlockKey, DayCell>; out: StaffOut | null };

const overlaps = (a: { start: string; end: string }, b: { start: string; end: string }) => a.start < b.end && b.start < a.end;
const BLOCK_NAMES: Record<BlockKey, string> = { am: "mornings", midday: "middays", pm: "afternoons" };
const DAY_NAMES = ["", "Mondays", "Tuesdays", "Wednesdays", "Thursdays", "Fridays"];

/**
 * `sessions` is the whole week (for hour limits); only `date` is shown.
 * Staff listed: active and schedulable, plus anyone with a session that day.
 */
export function dailyCoverage(date: string, weekday: number, sessions: SessionInfo[], staff: StaffInfo[], outs: StaffOut[]) {
  const today = sessions.filter((s) => s.day === date);
  const working = new Set(today.filter((s) => s.staffId && !s.status).map((s) => s.staffId!));
  const people = staff.filter((p) => (p.active && p.schedulable) || working.has(p.id)).sort((a, b) => a.name.localeCompare(b.name));

  const rows: DayStaffRow[] = people.map((p) => {
    const mine = today.filter((s) => s.staffId === p.id && !s.status);
    const myOuts = outs.filter((o) => o.staffId === p.id && o.day === date);
    const cells = {} as Record<BlockKey, DayCell>;
    for (const b of BLOCKS) {
      const out = myOuts.find((o) => !o.start || !o.end || overlaps(b, { start: o.start, end: o.end }));
      const busy = mine.filter((s) => blocksOf(s).includes(b.key));
      if (out) cells[b.key] = { kind: "out", reason: out.reason };
      else if (busy.length) cells[b.key] = { kind: "busy", sessionIds: busy.map((s) => s.id) };
      else if (!p.worksWeekdays.includes(weekday)) cells[b.key] = { kind: "off", why: `Doesn't work ${DAY_NAMES[weekday] ?? "this day"}` };
      else if (!p[b.key]) cells[b.key] = { kind: "off", why: `Not available ${BLOCK_NAMES[b.key]}` };
      else if (p.inTraining) cells[b.key] = { kind: "off", why: "In training" };
      else cells[b.key] = { kind: "available" };
    }
    return { staff: p, cells, out: myOuts[0] ?? null };
  });

  const available = Object.fromEntries(BLOCKS.map((b) => [b.key, rows.filter((r) => r.cells[b.key].kind === "available").length])) as Record<BlockKey, number>;
  const needed = today.filter((s) => !s.status);
  const missing = needed.filter((s) => !s.staffId).map((s) => ({ session: s, options: pickerOptions(s, sessions, staff, outs).eligible.map((e) => e.staff) }));
  // Assigned to someone who is out at that time.
  const outConflicts = needed.filter((s) => s.staffId && outs.some((o) => o.staffId === s.staffId && o.day === date && (!o.start || !o.end || overlaps(s, { start: o.start, end: o.end }))));
  const outToday = rows.filter((r) => r.out);
  return {
    rows, available, missing, outConflicts, outToday,
    needed: needed.length, assigned: needed.length - missing.length,
    notNeeded: today.length - needed.length,
  };
}
