import { Suspense } from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { requireRole } from "@/lib/auth";
import { clinicTimeZone } from "@/lib/env";
import { todayIn } from "@/lib/format";
import { listWeeks } from "@/lib/data/schedule";
import { longDate, nextMondayToStart } from "@/lib/schedule/dates";
import { Badge, EmptyState, ErrorNotice, PageHeader, TableSkeleton } from "@/components/ui";
import { td, tdFirst, th, thFirst } from "@/components/grid-styles";
import { StartWeekForm } from "./start-week-form";
import { startWeek } from "./actions";

export const metadata: Metadata = { title: "Weekly schedule" };

export default function SchedulePage() {
  return (
    <>
      <PageHeader title="Weekly schedule" description="Start a week from the A/B rotation, then assign an RBT to every session." />
      <div className="flex max-w-5xl flex-col gap-6 p-4 md:p-6">
        <Suspense fallback={<TableSkeleton rows={6} cols={5} />}>
          <Weeks />
        </Suspense>
      </div>
    </>
  );
}

async function Weeks() {
  await requireRole("admin");
  let data: Awaited<ReturnType<typeof listWeeks>>;
  try {
    data = await listWeeks();
  } catch {
    return <ErrorNotice>The schedule couldn&apos;t be loaded. Refresh the page.</ErrorNotice>;
  }
  const { weeks, templates } = data;
  const latest = weeks[0];
  const tplName = (id: string | null) => templates.find((t) => t.id === id)?.name ?? "";
  // Next week alternates the rotation: after Week A comes Week B.
  const nextTpl = latest ? templates[(templates.findIndex((t) => t.id === latest.template_id) + 1) % templates.length] : templates[0];

  return (
    <>
      <StartWeekForm action={startWeek} monday={nextMondayToStart(todayIn(clinicTimeZone), latest?.week_start ?? null)} templateId={nextTpl?.id ?? null} templates={templates} />

      <section aria-labelledby="rot-h" className="flex flex-wrap items-center gap-3">
        <h2 id="rot-h" className="text-lg font-semibold">Rotation templates</h2>
        <p className="text-muted">The usual RBT for each session. New weeks copy from these.</p>
        {templates.map((t) => (
          <Link key={t.id} href={`/schedule/rotation/${t.code}`} className="rounded-full border border-field px-4 py-1.5 font-semibold text-link hover:bg-canvas">
            Edit {t.name}
          </Link>
        ))}
      </section>

      <section aria-labelledby="weeks-h" className="flex flex-col gap-3">
        <h2 id="weeks-h" className="text-lg font-semibold">Weeks</h2>
        {!weeks.length ? (
          <EmptyState>No weeks yet. Start this week above.</EmptyState>
        ) : (
          <div className="overflow-auto rounded-lg border border-line bg-surface">
            <table className="w-full border-separate border-spacing-0">
              <caption className="sr-only">Schedule weeks, newest first</caption>
              <thead>
                <tr>
                  <th scope="col" className={thFirst}>Week of</th>
                  <th scope="col" className={th}>Rotation</th>
                  <th scope="col" className={`${th} text-right`}>Coverage</th>
                  <th scope="col" className={`${th} text-right`}>Missing</th>
                  <th scope="col" className={th}>Status</th>
                </tr>
              </thead>
              <tbody>
                {weeks.map((w) => {
                  const pct = w.needed ? Math.round((w.assigned / w.needed) * 100) : 100;
                  return (
                    <tr key={w.week_id} className="hover:[&>td]:bg-canvas">
                      <th scope="row" className={`${tdFirst} text-left`}>
                        <Link href={`/schedule/${w.week_start}`} className="text-link underline-offset-2 hover:underline">{longDate(w.week_start)}</Link>
                      </th>
                      <td className={td}>{tplName(w.template_id)}</td>
                      <td className={`${td} text-right num`}>{pct}%</td>
                      <td className={`${td} text-right num`}>{w.missing ? <span className="font-bold text-danger">⚠ {w.missing}</span> : "0"}</td>
                      <td className={td}>{w.status === "closed" ? <Badge>Closed</Badge> : <Badge tone="accent">Draft</Badge>}</td>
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
