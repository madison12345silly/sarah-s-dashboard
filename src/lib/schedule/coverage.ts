// Coverage and conflict rules for a week grid. Pure, so they can be tested and reused by Phase 2.
export type Session = { id: string; start: string; end: string; weekdays: number[] };
export type Assignment = Record<string, string | null>; // key `${sessionId}:${weekday}` → staff id (null = no RBT yet)
export type Out = { staffId: string; weekday: number; reason: string };

export type CellStatus =
  | { kind: "off" } // client not scheduled that day
  | { kind: "missing" }
  | { kind: "conflict"; reason: "double_booked" | "staff_out"; detail: string }
  | { kind: "covered"; staffId: string };

export const cellKey = (sessionId: string, weekday: number) => `${sessionId}:${weekday}`;
const overlaps = (a: Session, b: Session) => a.start < b.end && b.start < a.end;

export function evaluateWeek(sessions: Session[], assignments: Assignment, outs: Out[], staffName: (id: string) => string = (id) => id) {
  const cells = new Map<string, CellStatus>();
  for (const s of sessions) {
    for (let d = 1; d <= 5; d++) {
      const key = cellKey(s.id, d);
      if (!s.weekdays.includes(d)) { cells.set(key, { kind: "off" }); continue; }
      const staff = assignments[key];
      if (!staff) { cells.set(key, { kind: "missing" }); continue; }
      const out = outs.find((o) => o.staffId === staff && o.weekday === d);
      if (out) { cells.set(key, { kind: "conflict", reason: "staff_out", detail: `${staffName(staff)} is out (${out.reason})` }); continue; }
      const clash = sessions.find((o) => o.id !== s.id && o.weekdays.includes(d) && assignments[cellKey(o.id, d)] === staff && overlaps(s, o));
      cells.set(key, clash ? { kind: "conflict", reason: "double_booked", detail: `${staffName(staff)} is double-booked` } : { kind: "covered", staffId: staff });
    }
  }
  const scheduled = [...cells.values()].filter((c) => c.kind !== "off");
  const covered = scheduled.filter((c) => c.kind === "covered").length;
  return {
    cells,
    scheduled: scheduled.length,
    covered,
    missing: scheduled.filter((c) => c.kind === "missing").length,
    conflicts: scheduled.filter((c) => c.kind === "conflict").length,
    /** Share of scheduled sessions that have an RBT with no conflict. 0–1. */
    coverage: scheduled.length ? covered / scheduled.length : 1,
  };
}
