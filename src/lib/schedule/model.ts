// Turns sessions into grid rows (one per client session, grouped by block). Shared by the week page,
// the rotation editor and the PDF.
import { primaryBlock, type BlockKey, type SessionInfo, type StaffInfo } from "./rules";

export type GridCell = { id: string; session: SessionInfo };
export type GridRow = {
  key: string;
  block: BlockKey;
  client: string; // display name per the name setting (initials code by default)
  label: string; // session label, e.g. "PM"
  start: string;
  end: string;
  home: boolean;
  /** Five cells, Monday to Friday. null = not scheduled that day. */
  cells: (GridCell | null)[];
};

export type StaffRow = {
  id: string; display_name: string; is_active: boolean; schedulable: boolean; works_weekdays: number[];
  available_am: boolean; available_midday: boolean; available_pm: boolean; can_home: boolean;
  tricare_certified: boolean; max_weekly_hours: number | string | null; exclude_while_training: boolean;
};
export const toStaffInfo = (s: StaffRow): StaffInfo => ({
  id: s.id, name: s.display_name, active: s.is_active, schedulable: s.schedulable, worksWeekdays: s.works_weekdays,
  am: s.available_am, midday: s.available_midday, pm: s.available_pm, canHome: s.can_home, tricare: s.tricare_certified,
  maxWeeklyHours: s.max_weekly_hours == null ? null : Number(s.max_weekly_hours), inTraining: s.exclude_while_training,
});

export function sortRows(rows: GridRow[]): GridRow[] {
  const order: Record<BlockKey, number> = { am: 0, midday: 1, pm: 2 };
  return rows.sort((a, b) => order[a.block] - order[b.block] || a.start.localeCompare(b.start) || a.client.localeCompare(b.client) || a.label.localeCompare(b.label));
}
export const rowBlock = (start: string) => primaryBlock({ start });
export const hhmm = (t: string) => t.slice(0, 5);
