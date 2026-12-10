import { Suspense } from "react";
import type { Metadata } from "next";
import { requireRole } from "@/lib/auth";
import { clinicTimeZone } from "@/lib/env";
import { time12, todayIn } from "@/lib/format";
import { loadDay } from "@/lib/data/daily";
import { dailyCoverage } from "@/lib/schedule/daily";
import { addDays, isIsoDate, isoWeekday, longDate, mondayOf } from "@/lib/schedule/dates";
import { BLOCKS, STATUS_LABELS } from "@/lib/schedule/rules";
import { Grid } from "@/components/grid";
import { ButtonLink, EmptyState, ErrorNotice, PageHeader, TableSkeleton } from "@/components/ui";
import { td, tdFirst, th, thFirst } from "@/components/grid-styles";
import { AssignForm } from "./assign-form";
import { assignFromCoverage } from "./actions";

export const metadata: Metadata = { title: "Daily coverage" };
const WEEKDAY = ["", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];

/** Weekends roll forward to Monday. */
const weekdayOn = (d: string) => (isoWeekday(d) === 6 ? addDays(d, 2) : isoWeekday(d) === 7 ? addDays(d, 1) : d);
const stepDay = (d: string, dir: 1 | -1) => {
  let x = addDays(d, dir);
  while (isoWeekday(x) > 5) x = addDays(x, dir);
  return x;
};

export default function CoveragePage({ searchParams }: PageProps<"/coverage">) {
  return (
    <Suspense fallback={<><PageHeader title="Daily coverage" /><div className="p-4 md:p-6"><TableSkeleton rows={10} cols={4} /></div></>}>
      <Coverage searchParams={searchParams} />
    </Suspense>
  );
}

async function Coverage({ searchParams }: { searchParams: PageProps<"/coverage">["searchParams"] }) {
  await requireRole("admin");
  const sp = await searchParams;
  const today = todayIn(clinicTimeZone);
  const date = weekdayOn(typeof sp.date === "string" && isIsoDate(sp.date) ? sp.date : today);
  const weekday = isoWeekday(date);
  const nav = (
    <div className="flex flex-wrap gap-2">
      <ButtonLink variant="light" href={`/coverage?date=${stepDay(date, -1)}`}>← Previous day</ButtonLink>
      {date !== weekdayOn(today) && <ButtonLink variant="light" href="/coverage">Today</ButtonLink>}
      <ButtonLink variant="light" href={`/coverage?date=${stepDay(date, 1)}`}>Next day →</ButtonLink>
    </div>
  );
  const title = `${WEEKDAY[weekday]}, ${longDate(date)}`;
  let data;
  try {
    data = await loadDay(date);
  } catch {
    return <><PageHeader title={title} actions={nav} /><div className="p-4 md:p-6"><ErrorNotice>Coverage couldn&apos;t be loaded. Refresh the page.</ErrorNotice></div></>;
  }
  const header = <PageHeader title={title} description="Who is where in each block, who is out, and which sessions still need an RBT." actions={nav} />;
  if (!data.week) {
    return (
      <>
        {header}
        <div className="p-4 md:p-6">
          <EmptyState action={<ButtonLink href="/schedule">Start the week</ButtonLink>}>The week of {longDate(mondayOf(date))} hasn&apos;t been started yet, so there are no sessions for this day.</EmptyState>
        </div>
      </>
    );
  }
  const r = dailyCoverage(date, weekday, data.sessions, data.staff, data.outs);
  const byId = new Map(data.sessions.map((s) => [s.id, s]));
  const nameOf = (id: string | null) => data.staff.find((p) => p.id === id)?.name ?? "";
  const closedWeek = data.week.status === "closed";
  const pct = r.needed ? Math.round((r.assigned / r.needed) * 100) : 100;
  const dayStatuses = data.sessions.filter((s) => s.day === date && s.status);
  const range = (s: { start: string; end: string }) => `${time12(s.start)}–${time12(s.end)}`;

  return (
    <>
      {header}
      <div className="flex flex-col gap-6 p-4 md:p-6">
        {data.closure?.closes_clinic && (
          <p role="note" className="status-out rounded-lg px-4 py-3 font-semibold">🏖 Clinic closed: {data.closure.name}. Sessions today are marked Clinic closed.</p>
        )}

        <section aria-label="Today at a glance" className={`flex flex-wrap items-center gap-x-8 gap-y-3 rounded-lg border-2 bg-surface px-5 py-4 ${r.missing.length || r.outConflicts.length ? "border-danger" : "border-ok"}`}>
          <div>
            <p className="text-xs font-bold uppercase tracking-wide text-muted">Coverage today</p>
            <p className="font-heading text-4xl font-semibold num">{pct}%</p>
            <p className="text-muted num">{r.assigned} of {r.needed} sessions have an RBT{r.notNeeded ? ` · ${r.notNeeded} not needed` : ""}</p>
          </div>
          <ul className="flex flex-wrap gap-3">
            <li className={`${r.missing.length ? "status-missing" : "bg-ok-soft text-ok"} rounded-md px-3 py-2 font-bold num`}>{r.missing.length ? "⚠" : "✓"} {r.missing.length} need an RBT</li>
            {r.outConflicts.length > 0 && <li className="status-conflict rounded-md px-3 py-2 font-bold num">⚡ {r.outConflicts.length} booked with someone who is out</li>}
            <li className="rounded-md border border-line px-3 py-2 font-semibold num">{r.outToday.length} out today</li>
          </ul>
          <dl className="flex gap-6">
            {BLOCKS.map((b) => (
              <div key={b.key}>
                <dt className="text-xs font-bold uppercase tracking-wide text-muted">Free {b.short}</dt>
                <dd className="font-heading text-2xl font-semibold num">{r.available[b.key]}</dd>
              </div>
            ))}
          </dl>
        </section>

        {(r.missing.length > 0 || r.outConflicts.length > 0) && (
          <section aria-labelledby="need-h" className="flex flex-col gap-3">
            <h2 id="need-h" className="text-lg font-semibold">Needs attention</h2>
            <ul className="flex flex-col gap-2">
              {r.missing.map(({ session: s, options }) => {
                const d = byId.get(s.id)!;
                return (
                  <li key={s.id} className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-line bg-surface px-4 py-3">
                    <p><span className="status-missing mr-2 rounded px-2 py-0.5 text-sm font-bold">⚠ No RBT</span><span className="font-semibold">{d.client}</span>{d.label && <span className="ml-1 text-muted">{d.label}</span>} · <span className="num">{range(s)}</span>{s.location === "home" && " · Home"}</p>
                    {closedWeek ? <span className="text-muted">Week closed</span> : (
                      <AssignForm action={assignFromCoverage.bind(null, s.id)} options={options.map((o) => ({ id: o.id, name: o.name }))} label={`RBT for ${d.client} at ${time12(s.start)}`} />
                    )}
                  </li>
                );
              })}
              {r.outConflicts.map((s) => {
                const d = byId.get(s.id)!;
                return (
                  <li key={s.id} className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-line bg-surface px-4 py-3">
                    <p><span className="status-conflict mr-2 rounded px-2 py-0.5 text-sm font-bold">⚡ Out</span><span className="font-semibold">{d.client}</span>{d.label && <span className="ml-1 text-muted">{d.label}</span>} · <span className="num">{range(s)}</span> · booked with {nameOf(s.staffId)}, who is out</p>
                    <ButtonLink variant="secondary" href={`/schedule/${mondayOf(date)}`}>Fix in the week</ButtonLink>
                  </li>
                );
              })}
            </ul>
          </section>
        )}

        <section aria-labelledby="who-h" className="flex flex-col gap-3">
          <h2 id="who-h" className="text-lg font-semibold">Who is where</h2>
          {!r.rows.length ? (
            <EmptyState>No schedulable staff yet. Add them on the Staff page.</EmptyState>
          ) : (
            <Grid label={`Who is where on ${title}`} maxHeight="70vh">
              <table className="w-full border-separate border-spacing-0">
                <caption className="sr-only">Each RBT&apos;s sessions, time off or availability by block on {title}. Arrow keys move between cells.</caption>
                <thead>
                  <tr>
                    <th scope="col" className={thFirst}>RBT</th>
                    {BLOCKS.map((b) => <th key={b.key} scope="col" className={th}>{b.label}</th>)}
                  </tr>
                </thead>
                <tbody>
                  {r.rows.map((row) => (
                    <tr key={row.staff.id}>
                      <th scope="row" className={`${tdFirst} text-left`}>{row.staff.name}</th>
                      {BLOCKS.map((b) => {
                        const c = row.cells[b.key];
                        if (c.kind === "out") return <td key={b.key} className={`${td} status-out font-semibold`}>✈ Out · {c.reason}</td>;
                        if (c.kind === "off") return <td key={b.key} className={`${td} text-muted`}>{c.why}</td>;
                        if (c.kind === "available") return <td key={b.key} className={`${td} font-semibold text-ok`}>✓ Available</td>;
                        return (
                          <td key={b.key} className={td}>
                            {c.sessionIds.map((id) => { const s = byId.get(id)!; return <span key={id} className="mr-3 inline-block"><span className="font-semibold">{s.client}</span> <span className="text-muted num">{range(s)}</span></span>; })}
                          </td>
                        );
                      })}
                    </tr>
                  ))}
                </tbody>
              </table>
            </Grid>
          )}
        </section>

        {dayStatuses.length > 0 && (
          <section aria-labelledby="nn-h" className="flex flex-col gap-2">
            <h2 id="nn-h" className="text-lg font-semibold">No RBT needed today</h2>
            <ul className="flex flex-wrap gap-2">
              {dayStatuses.map((s) => <li key={s.id} className="rounded-full border border-line bg-surface px-3 py-1"><span className="font-semibold">{s.client}</span> {range(s)} · {STATUS_LABELS[s.status!] ?? s.status}</li>)}
            </ul>
          </section>
        )}
      </div>
    </>
  );
}
