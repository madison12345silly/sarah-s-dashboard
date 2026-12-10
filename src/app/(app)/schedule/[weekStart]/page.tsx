import { Suspense } from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { requireRole } from "@/lib/auth";
import { loadWeek } from "@/lib/data/schedule";
import { addDays, dayHeader, isIsoDate, isoWeekday, longDate, weekDates } from "@/lib/schedule/dates";
import { ButtonLink, EmptyState, ErrorNotice, PageHeader, TableSkeleton } from "@/components/ui";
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
      {data && <ButtonLink variant="light" href={`/schedule/${weekStart}/pdf`}>Download PDF</ButtonLink>}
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
  const { week, rows, staff } = data;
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
            save={saveSessionCell}
          />
        )}
      </div>
    </>
  );
}
