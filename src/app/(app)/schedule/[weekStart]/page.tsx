import { Suspense } from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { requireRole } from "@/lib/auth";
import { loadWeek } from "@/lib/data/schedule";
import { addDays, dayHeader, isIsoDate, isoWeekday, longDate, weekDates } from "@/lib/schedule/dates";
import { ButtonLink, EmptyState, ErrorNotice, PageHeader, TableSkeleton, buttonClass } from "@/components/ui";
import { staffInWeek } from "@/lib/schedule/pdf";
import type { StaffInfo } from "@/lib/schedule/rules";
import type { GridRow } from "@/lib/schedule/model";
import { ScheduleGrid } from "../schedule-grid";
import { saveSessionCell } from "../actions";

export async function generateMetadata({ params }: PageProps<"/schedule/[weekStart]">): Promise<Metadata> {
  const { weekStart } = await params;
  return { title: isIsoDate(weekStart) ? `Week of ${longDate(weekStart)}` : "Week" };
}

export default function WeekPage({ params }: PageProps<"/schedule/[weekStart]">) {
  return (
    <Suspense fallback={<><PageHeader title="Week" back={{ href: "/schedule", label: "Weekly schedule" }} /><div className="p-4 md:p-6"><TableSkeleton rows={12} cols={6} /></div></>}>
      <Week params={params} />
    </Suspense>
  );
}

async function Week({ params }: { params: PageProps<"/schedule/[weekStart]">["params"] }) {
  const { weekStart } = await params;
  if (!isIsoDate(weekStart) || isoWeekday(weekStart) !== 1) notFound();
  await requireRole("admin");
  let data: Awaited<ReturnType<typeof loadWeek>>;
  try {
    data = await loadWeek(weekStart);
  } catch {
    return <ErrorNotice>This week couldn&apos;t be loaded. Refresh the page.</ErrorNotice>;
  }
  const prev = addDays(weekStart, -7), next = addDays(weekStart, 7);
  const nav = (
    <div className="flex flex-wrap gap-2">
      <ButtonLink variant="light" href={`/schedule/${prev}`}>← Previous</ButtonLink>
      <ButtonLink variant="light" href={`/schedule/${next}`}>Next →</ButtonLink>
    </div>
  );
  if (!data) {
    return (
      <>
        <PageHeader title={`Week of ${longDate(weekStart)}`} back={{ href: "/schedule", label: "Weekly schedule" }} actions={nav} />
        <div className="p-4 md:p-6">
          <EmptyState action={<ButtonLink href="/schedule">Start a week</ButtonLink>}>This week hasn&apos;t been started yet. Start it from the weekly schedule page.</EmptyState>
        </div>
      </>
    );
  }
  const { week, rows, staff, outs } = data;
  const closed = week.status === "closed";
  return (
    <>
      <PageHeader
        title={`Week of ${longDate(weekStart)}`}
        description={`${week.template?.name ?? "No rotation"}${closed ? " · Closed, read-only" : ""}`}
        back={{ href: "/schedule", label: "Weekly schedule" }}
        actions={nav}
      />
      <div className="flex flex-col gap-4 p-4 md:p-6">
        {rows.length > 0 && <PdfDownload weekStart={weekStart} rows={rows} staff={staff} />}
        {!rows.length ? (
          <EmptyState action={<Link href="/clients" className="text-link underline">Open clients</Link>}>No sessions this week. Check that clients have active sessions and service dates.</EmptyState>
        ) : (
          <ScheduleGrid
            label={`Week of ${longDate(weekStart)}`}
            days={weekDates(weekStart).map(dayHeader)}
            rows={rows}
            staff={staff}
            allowStatuses
            readOnly={closed}
            outs={outs}
            save={saveSessionCell}
          />
        )}
      </div>
    </>
  );
}

/** Plain GET form, so the download works without JavaScript. */
function PdfDownload({ weekStart, rows, staff }: { weekStart: string; rows: GridRow[]; staff: StaffInfo[] }) {
  const people = staffInWeek(rows, staff);
  return (
    <form method="get" action={`/schedule/${weekStart}/pdf`} className="flex flex-wrap items-end gap-3 rounded-lg border border-line bg-surface p-3">
      <div className="flex flex-col gap-1">
        <label htmlFor="pdf-staff" className="font-semibold">Schedule PDF</label>
        <select id="pdf-staff" name="staff" defaultValue="" className="rounded-md border border-field bg-surface px-3 py-1.5">
          <option value="">Whole team (one table)</option>
          <option value="all">Every RBT (one page each)</option>
          <optgroup label="One RBT">
            {people.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
          </optgroup>
        </select>
      </div>
      <button type="submit" className={buttonClass("primary")}>Download PDF</button>
      <p className="text-sm text-muted">Clients are shown by code only. Send it only to clinic staff.</p>
    </form>
  );
}
