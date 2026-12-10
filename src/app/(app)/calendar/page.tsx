import { Suspense } from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { requireRole } from "@/lib/auth";
import { clinicTimeZone } from "@/lib/env";
import { todayIn } from "@/lib/format";
import { listCalendar } from "@/lib/data/daily";
import { isoWeekday, longDate } from "@/lib/schedule/dates";
import { Badge, EmptyState, ErrorNotice, PageHeader, TableSkeleton } from "@/components/ui";
import { td, tdFirst, th, thFirst } from "@/components/grid-styles";
import { CalendarForm, RemoveDayForm } from "./forms";
import { addCalendarDay, removeCalendarDay } from "./actions";

export const metadata: Metadata = { title: "Clinic calendar" };
const WEEKDAY = ["", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

export default function CalendarPage({ searchParams }: PageProps<"/calendar">) {
  return (
    <>
      <PageHeader title="Clinic calendar" description="Holidays and closures. A closure takes that day off the schedule." />
      <div className="flex max-w-4xl flex-col gap-6 p-4 md:p-6">
        <Suspense fallback={<TableSkeleton rows={10} cols={4} />}>
          <Calendar searchParams={searchParams} />
        </Suspense>
      </div>
    </>
  );
}

async function Calendar({ searchParams }: { searchParams: PageProps<"/calendar">["searchParams"] }) {
  await requireRole("admin");
  const sp = await searchParams;
  const thisYear = Number(todayIn(clinicTimeZone).slice(0, 4));
  const y = Number(sp.year);
  const year = Number.isInteger(y) && y >= 2020 && y <= 2100 ? y : thisYear;
  let days;
  try {
    days = await listCalendar(`${year}-01-01`, `${year}-12-31`);
  } catch {
    return <ErrorNotice>The calendar couldn&apos;t be loaded. Refresh the page.</ErrorNotice>;
  }
  const yearLink = (n: number) => (
    <Link href={`/calendar?year=${n}`} aria-current={n === year ? "page" : undefined}
      className={`rounded-full border px-3 py-1 font-semibold ${n === year ? "border-accent bg-accent-soft text-ink" : "border-field text-link hover:bg-canvas"}`}>{n}</Link>
  );
  return (
    <>
      <CalendarForm action={addCalendarDay} />
      <section aria-labelledby="cal-h" className="flex flex-col gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <h2 id="cal-h" className="mr-2 text-lg font-semibold">{year}</h2>
          {yearLink(year - 1)}{yearLink(year)}{yearLink(year + 1)}
        </div>
        {!days.length ? (
          <EmptyState>No holidays or closures in {year} yet.</EmptyState>
        ) : (
          <div className="overflow-auto rounded-lg border border-line bg-surface">
            <table className="w-full border-separate border-spacing-0">
              <caption className="sr-only">Holidays and closures in {year}</caption>
              <thead>
                <tr>
                  <th scope="col" className={thFirst}>Date</th>
                  <th scope="col" className={th}>Name</th>
                  <th scope="col" className={th}>Kind</th>
                  <th scope="col" className={th}>Clinic</th>
                  <th scope="col" className={th}><span className="sr-only">Actions</span></th>
                </tr>
              </thead>
              <tbody>
                {days.map((d) => {
                  const wd = isoWeekday(d.date);
                  return (
                    <tr key={d.date} className="hover:[&>td]:bg-canvas">
                      <th scope="row" className={`${tdFirst} text-left num`}>{WEEKDAY[wd]} {longDate(d.date)}</th>
                      <td className={td}>{d.name}</td>
                      <td className={td}>{d.kind === "holiday" ? "Holiday" : "Closure"}</td>
                      <td className={td}>
                        {d.closes_clinic ? <Badge tone="warn">Closed</Badge> : <Badge>Open</Badge>}
                        {wd > 5 && <span className="ml-2 text-sm text-muted">Weekend</span>}
                      </td>
                      <td className={td}><RemoveDayForm action={removeCalendarDay.bind(null, d.date)} label={`Remove ${d.name} on ${longDate(d.date)}`} /></td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </>
  );
}
