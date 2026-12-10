const DAYS = ["Mon", "Tue", "Wed", "Thu", "Fri"];

/** "Mon–Fri", "Mon, Wed, Fri", or "None". */
export function weekdaysLabel(days: number[] | null | undefined): string {
  const d = [...new Set(days ?? [])].filter((x) => x >= 1 && x <= 5).sort();
  if (d.length === 0) return "None";
  if (d.length === 5) return "Mon–Fri";
  const contiguous = d.every((x, i) => i === 0 || x === d[i - 1] + 1);
  if (contiguous && d.length >= 3) return `${DAYS[d[0] - 1]}–${DAYS[d.at(-1)! - 1]}`;
  return d.map((x) => DAYS[x - 1]).join(", ");
}

/** "13:00:00" → "1:00 PM" */
export function time12(t: string | null | undefined): string {
  if (!t) return "";
  const [h, m] = t.split(":").map(Number);
  return `${h % 12 || 12}:${String(m).padStart(2, "0")} ${h < 12 ? "AM" : "PM"}`;
}

/** ISO date → "Oct 19, 2026" (no timezone shift). */
export function dateLabel(iso: string | null | undefined): string {
  if (!iso) return "";
  const [y, m, d] = iso.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d)).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" });
}

export const hours = (n: number | null | undefined) => (n == null ? "" : Number(n).toString());

export type NameDisplay = "full" | "first_last_initial" | "initials";

/** Same rules as public.format_client_name in SQL. */
export function clientName(first: string, last: string | null, mode: NameDisplay): string {
  const l = last?.trim() || "";
  if (mode === "full") return [first.trim(), l].filter(Boolean).join(" ");
  if (mode === "first_last_initial") return l ? `${first.trim()} ${l[0]}.` : first.trim();
  return (first.trim()[0] ?? "").toUpperCase() + (l[0] ?? "").toUpperCase();
}

/** Today's date (YYYY-MM-DD) in the given time zone. Call only at request time. */
export function todayIn(timeZone: string, now = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone, year: "numeric", month: "2-digit", day: "2-digit" }).format(now);
}
