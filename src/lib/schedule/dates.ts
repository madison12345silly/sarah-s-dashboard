// Date helpers for schedule weeks. Dates are YYYY-MM-DD strings in the clinic's calendar (no time zone math).
const toUTC = (iso: string) => {
  const [y, m, d] = iso.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d));
};
const fromUTC = (d: Date) => d.toISOString().slice(0, 10);

export const isIsoDate = (s: string) => /^\d{4}-\d{2}-\d{2}$/.test(s) && fromUTC(toUTC(s)) === s;
export const addDays = (iso: string, n: number) => fromUTC(new Date(toUTC(iso).getTime() + n * 86400000));
/** 1 = Monday … 7 = Sunday. */
export const isoWeekday = (iso: string) => ((toUTC(iso).getUTCDay() + 6) % 7) + 1;
export const mondayOf = (iso: string) => addDays(iso, 1 - isoWeekday(iso));
/** The Monday to start next: the week after `latest`, else the coming Monday (today if it is one). */
export function nextMondayToStart(today: string, latest: string | null): string {
  if (latest) return addDays(latest, 7);
  return isoWeekday(today) === 1 ? today : addDays(mondayOf(today), 7);
}
export const weekDates = (monday: string) => [0, 1, 2, 3, 4].map((i) => addDays(monday, i));

const fmt = (iso: string, o: Intl.DateTimeFormatOptions) => toUTC(iso).toLocaleDateString("en-US", { ...o, timeZone: "UTC" });
/** "Mon 12/14" */
export const dayHeader = (iso: string) => `${fmt(iso, { weekday: "short" })} ${fmt(iso, { month: "numeric", day: "numeric" })}`;
/** "December 14, 2026" */
export const longDate = (iso: string) => fmt(iso, { month: "long", day: "numeric", year: "numeric" });
