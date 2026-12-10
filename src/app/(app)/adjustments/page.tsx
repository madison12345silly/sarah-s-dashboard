import { Suspense } from "react";
import type { Metadata } from "next";
import { requireRole } from "@/lib/auth";
import { clinicTimeZone } from "@/lib/env";
import { time12, todayIn } from "@/lib/format";
import { loadAdjustments } from "@/lib/data/daily";
import { loadStaff } from "@/lib/data/schedule";
import { addDays, dayHeader, isIsoDate, isoWeekday, longDate, mondayOf, weekDates } from "@/lib/schedule/dates";
import { ADJUSTMENT_KINDS, type AdjustmentKind } from "@/lib/validation/daily";
import { ButtonLink, EmptyState, ErrorNotice, PageHeader, TableSkeleton } from "@/components/ui";
import { td, tdFirst, th, thFirst } from "@/components/grid-styles";
import { AdjustmentForm, RemoveAdjustmentForm } from "./forms";
import { addAdjustment, removeAdjustment } from "./actions";

export const metadata: Metadata = { title: "Adjustments" };

export default function AdjustmentsPage({ searchParams }: PageProps<"/adjustments">) {
  return (
    <Suspense fallback={<><PageHeader title="Adjustments" /><div className="p-4 md:p-6"><TableSkeleton rows={8} cols={5} /></div></>}>
      <Adjustments searchParams={searchParams} />
    </Suspense>
  );
}

async function Adjustments({ searchParams }: { searchParams: PageProps<"/adjustments">["searchParams"] }) {
  await requireRole("admin");
  const sp = await searchParams;
  const today = todayIn(clinicTimeZone);
  const asked = typeof sp.week === "string" && isIsoDate(sp.week) ? sp.week : null;
  // Default: this week, or next week once it's the weekend.
  const weekStart = asked ? mondayOf(asked) : isoWeekday(today) > 5 ? addDays(mondayOf(today), 7) : mondayOf(today);
  const nav = (
    <div className="flex flex-wrap gap-2">
      <ButtonLink variant="light" href={`/adjustments?week=${addDays(weekStart, -7)}`}>← Previous</ButtonLink>
      <ButtonLink variant="light" href={`/adjustments?week=${addDays(weekStart, 7)}`}>Next →</ButtonLink>
      <ButtonLink variant="light" href={`/schedule/${weekStart}`}>Open the week</ButtonLink>
    </div>
  );
  const header = (desc?: string) => <PageHeader title={`Adjustments: week of ${longDate(weekStart)}`} description={desc ?? "One-off changes: new times, client out or cancelled, and second sessions."} actions={nav} />;
  let data, staff;
  try {
    [data, staff] = await Promise.all([loadAdjustments(weekStart), loadStaff()]);
  } catch {
    return <>{header()}<div className="p-4 md:p-6"><ErrorNotice>Adjustments couldn&apos;t be loaded. Refresh the page.</ErrorNotice></div></>;
  }
  if (!data) {
    return (
      <>
        {header()}
        <div className="p-4 md:p-6">
          <EmptyState action={<ButtonLink href="/schedule">Start a week</ButtonLink>}>This week hasn&apos;t been started yet. Start it on the weekly schedule first.</EmptyState>
        </div>
      </>
    );
  }
  const closed = data.week.status === "closed";
  const describe = (a: (typeof data.adjustments)[number]) => {
    const k = ADJUSTMENT_KINDS[a.kind as AdjustmentKind] ?? a.kind;
    if (a.kind === "time_change") return `${k}: ${time12(a.prevStart)}–${time12(a.prevEnd)} → ${time12(a.start)}–${time12(a.end)}`;
    if (a.kind === "second_session") return `${k}: ${time12(a.start)}–${time12(a.end)}${a.staffName ? ` with ${a.staffName}` : ", no RBT yet"}`;
    return k;
  };
  return (
    <>
      {header(closed ? "This week is closed, so adjustments can't change." : undefined)}
      <div className="flex max-w-6xl flex-col gap-6 p-4 md:p-6">
        {!closed && (
          <AdjustmentForm
            action={addAdjustment}
            days={weekDates(weekStart).map((d) => ({ date: d, label: dayHeader(d) }))}
            sessions={data.sessions}
            staff={staff.filter((s) => s.active && s.schedulable).map((s) => ({ id: s.id, name: s.name }))}
          />
        )}
        <section aria-labelledby="adj-h" className="flex flex-col gap-3">
          <h2 id="adj-h" className="text-lg font-semibold">This week&apos;s adjustments</h2>
          {!data.adjustments.length ? (
            <EmptyState>No adjustments this week.</EmptyState>
          ) : (
            <div className="overflow-auto rounded-lg border border-line bg-surface">
              <table className="w-full border-separate border-spacing-0">
                <caption className="sr-only">Adjustments for the week of {longDate(weekStart)}</caption>
                <thead>
                  <tr>
                    <th scope="col" className={thFirst}>Day</th>
                    <th scope="col" className={th}>Client</th>
                    <th scope="col" className={th}>Change</th>
                    <th scope="col" className={th}>Notes</th>
                    <th scope="col" className={th}><span className="sr-only">Actions</span></th>
                  </tr>
                </thead>
                <tbody>
                  {data.adjustments.map((a) => (
                    <tr key={a.id} className="hover:[&>td]:bg-canvas">
                      <th scope="row" className={`${tdFirst} text-left num`}>{dayHeader(a.date)}</th>
                      <td className={`${td} font-semibold`}>{a.client}{a.label && <span className="ml-1 font-normal text-muted">{a.label}</span>}</td>
                      <td className={td}>{describe(a)}</td>
                      <td className={`${td} max-w-xs text-sm text-muted`}>{a.notes}</td>
                      <td className={td}>{!closed && <RemoveAdjustmentForm action={removeAdjustment.bind(null, a.id)} label={`Remove ${ADJUSTMENT_KINDS[a.kind as AdjustmentKind]} for ${a.client} on ${dayHeader(a.date)}`} />}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      </div>
    </>
  );
}
