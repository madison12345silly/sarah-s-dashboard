import { Suspense } from "react";
import type { Metadata } from "next";
import { requireRole } from "@/lib/auth";
import { clinicTimeZone } from "@/lib/env";
import { time12, todayIn } from "@/lib/format";
import { listTimeOff, staffCodes } from "@/lib/data/daily";
import { loadStaff } from "@/lib/data/schedule";
import { addDays, dayHeader, isIsoDate } from "@/lib/schedule/dates";
import { Badge, EmptyState, ErrorNotice, PageHeader, TableSkeleton, buttonClass } from "@/components/ui";
import { td, tdFirst, th, thFirst } from "@/components/grid-styles";
import { RemoveForm, TimeOffForm } from "./forms";
import { addTimeOff, deleteTimeOff } from "./actions";

export const metadata: Metadata = { title: "Staff time off" };

export default function TimeOffPage({ searchParams }: PageProps<"/time-off">) {
  return (
    <>
      <PageHeader title="Staff time off" description="Time off and staff attendance codes. Anyone marked out is flagged on the schedule and skipped by the RBT picker." />
      <div className="flex max-w-6xl flex-col gap-6 p-4 md:p-6">
        <Suspense fallback={<TableSkeleton rows={8} cols={6} />}>
          <TimeOff searchParams={searchParams} />
        </Suspense>
      </div>
    </>
  );
}

async function TimeOff({ searchParams }: { searchParams: PageProps<"/time-off">["searchParams"] }) {
  await requireRole("admin");
  const sp = await searchParams;
  const today = todayIn(clinicTimeZone);
  const from = typeof sp.from === "string" && isIsoDate(sp.from) ? sp.from : addDays(today, -14);
  const to = addDays(from, 120);
  const who = typeof sp.staff === "string" ? sp.staff : "";
  let data;
  try {
    const [staff, codes] = await Promise.all([loadStaff(), staffCodes()]);
    const rows = await listTimeOff(from, to, staff.some((s) => s.id === who) ? who : undefined);
    data = { staff: staff.filter((s) => s.active), codes, rows };
  } catch {
    return <ErrorNotice>Time off couldn&apos;t be loaded. Refresh the page.</ErrorNotice>;
  }
  const { staff, codes, rows } = data;
  const range = (r: { start: string | null; end: string | null }) => (r.start && r.end ? `${time12(r.start)}–${time12(r.end)}` : "All day");

  return (
    <>
      <TimeOffForm action={addTimeOff} staff={staff} codes={codes} today={today} />

      <section aria-labelledby="list-h" className="flex flex-col gap-3">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <h2 id="list-h" className="text-lg font-semibold">Entries</h2>
          <form method="get" className="flex flex-wrap items-end gap-2">
            <div className="flex flex-col gap-1">
              <label htmlFor="f-staff" className="text-sm font-medium">Staff member</label>
              <select id="f-staff" name="staff" defaultValue={who} className="rounded-md border border-field bg-surface px-2.5 py-1.5">
                <option value="">Everyone</option>
                {staff.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
              </select>
            </div>
            <div className="flex flex-col gap-1">
              <label htmlFor="f-from" className="text-sm font-medium">From</label>
              <input id="f-from" type="date" name="from" defaultValue={from} className="rounded-md border border-field bg-surface px-2.5 py-1.5" />
            </div>
            <button type="submit" className={buttonClass("secondary")}>Show</button>
          </form>
        </div>
        <p className="text-sm text-muted">Showing {dayHeader(from)} to {dayHeader(to)}.</p>
        {!rows.length ? (
          <EmptyState>No time off in these dates. Add some above.</EmptyState>
        ) : (
          <div className="overflow-auto rounded-lg border border-line bg-surface">
            <table className="w-full border-separate border-spacing-0">
              <caption className="sr-only">Staff time off and attendance codes</caption>
              <thead>
                <tr>
                  <th scope="col" className={thFirst}>Date</th>
                  <th scope="col" className={th}>Staff member</th>
                  <th scope="col" className={th}>Code</th>
                  <th scope="col" className={th}>Time</th>
                  <th scope="col" className={th}>Notes</th>
                  <th scope="col" className={th}><span className="sr-only">Actions</span></th>
                </tr>
              </thead>
              <tbody>
                {rows.map((r) => (
                  <tr key={r.id} className={`hover:[&>td]:bg-canvas ${r.date < today ? "opacity-75" : ""}`}>
                    <th scope="row" className={`${tdFirst} text-left num`}>{dayHeader(r.date)}</th>
                    <td className={td}>{r.staffName}</td>
                    <td className={td}>
                      {r.label} <span className="text-muted">({r.code})</span> {r.blocks && <Badge tone="warn">Out</Badge>}
                    </td>
                    <td className={`${td} num`}>{range(r)}</td>
                    <td className={`${td} max-w-xs text-sm text-muted`}>{r.notes}</td>
                    <td className={td}><RemoveForm action={deleteTimeOff.bind(null, r.id)} label={`Remove ${r.label} for ${r.staffName} on ${dayHeader(r.date)}`} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </>
  );
}
