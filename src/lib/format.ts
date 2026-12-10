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

/**
 * How a client's name shows. In "initials" mode this is the clinic's short code (e.g. KaLo):
 * the saved code if there is one, else the first two letters of each name. Same rules as
 * public.format_client_name in SQL.
 */
export function clientName(first: string, last: string | null, mode: NameDisplay, initials?: string | null): string {
  const l = last?.trim() || "";
  if (mode === "initials") return initials?.trim() || initialsCode(first, last);
  if (mode === "full") return [first.trim(), l].filter(Boolean).join(" ");
  return l ? `${first.trim()} ${l[0]}.` : first.trim();
}

const lettersOf = (s: string | null | undefined) => (s ?? "").replace(/[^\p{L}]/gu, "");
const part = (s: string, n: number) => (s ? s[0].toUpperCase() + s.slice(1, n).toLowerCase() : "");

/** The clinic's code: first n letters of the first name + first m of the last name, e.g. KaLo, KapWi. */
export function initialsCode(first: string, last: string | null, n = 2, m = 2): string {
  return part(lettersOf(first), n) + part(lettersOf(last), m);
}

/**
 * Codes for a set of clients that must all differ. Clients whose codes clash all get longer
 * first-name parts (then longer last-name parts) until each is unique; a number is the last resort.
 * `taken` holds codes already in use that must not be reused.
 */
export function assignInitials<T extends { id: string; first: string; last: string | null }>(clients: T[], taken: Iterable<string> = []): Map<string, string> {
  const used = new Set([...taken].map((c) => c.toLowerCase()));
  const len = new Map(clients.map((c) => [c.id, { n: 2, m: 2 }]));
  const out = new Map<string, string>();
  let pending = clients;
  for (let round = 0; pending.length && round < 40; round++) {
    const code = new Map(pending.map((c) => [c.id, initialsCode(c.first, c.last, len.get(c.id)!.n, len.get(c.id)!.m)]));
    const count = new Map<string, number>();
    for (const v of code.values()) count.set(v.toLowerCase(), (count.get(v.toLowerCase()) ?? 0) + 1);
    const next: T[] = [];
    for (const c of pending) {
      const v = code.get(c.id)!;
      if (count.get(v.toLowerCase()) === 1 && !used.has(v.toLowerCase())) {
        out.set(c.id, v);
        continue;
      }
      const l = len.get(c.id)!;
      const fl = lettersOf(c.first).length, ll = lettersOf(c.last).length;
      if (l.n < fl) l.n++;
      else if (l.m < ll) l.m++;
      else {
        // Names are identical: number them.
        let i = 2;
        while (used.has(`${v}${i}`.toLowerCase()) || [...out.values()].some((x) => x.toLowerCase() === `${v}${i}`.toLowerCase())) i++;
        out.set(c.id, `${v}${i}`);
        used.add(`${v}${i}`.toLowerCase());
        continue;
      }
      next.push(c);
    }
    for (const v of out.values()) used.add(v.toLowerCase());
    pending = next;
  }
  return out;
}

/** Today's date (YYYY-MM-DD) in the given time zone. Call only at request time. */
export function todayIn(timeZone: string, now = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone, year: "numeric", month: "2-digit", day: "2-digit" }).format(now);
}

/** The code shown for a client in initials mode. */
export const clientInitials = (first: string, last: string | null, initials?: string | null) => clientName(first, last, "initials", initials);
