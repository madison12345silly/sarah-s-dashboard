import { Suspense } from "react";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { requireRole } from "@/lib/auth";
import { loadTemplate } from "@/lib/data/schedule";
import { ButtonLink, EmptyState, ErrorNotice, PageHeader, TableSkeleton } from "@/components/ui";
import { ScheduleGrid } from "../../schedule-grid";
import { saveRotationCell } from "../../actions";

export async function generateMetadata({ params }: PageProps<"/schedule/rotation/[code]">): Promise<Metadata> {
  const { code } = await params;
  return { title: `Week ${code.toUpperCase().slice(0, 1)} rotation` };
}

export default function RotationPage({ params }: PageProps<"/schedule/rotation/[code]">) {
  return (
    <Suspense fallback={<><PageHeader title="Rotation" back={{ href: "/schedule", label: "Weekly schedule" }} /><div className="p-4 md:p-6"><TableSkeleton rows={12} cols={6} /></div></>}>
      <Rotation params={params} />
    </Suspense>
  );
}

async function Rotation({ params }: { params: PageProps<"/schedule/rotation/[code]">["params"] }) {
  const { code } = await params;
  if (!/^[A-Z]$/.test(code)) notFound();
  await requireRole("admin");
  let data: Awaited<ReturnType<typeof loadTemplate>>;
  try {
    data = await loadTemplate(code);
  } catch {
    return <ErrorNotice>The rotation couldn&apos;t be loaded. Refresh the page.</ErrorNotice>;
  }
  if (!data) notFound();
  const other = code === "A" ? "B" : "A";
  return (
    <>
      <PageHeader
        title={`${data.template.name} rotation`}
        description="The usual RBT for each session. Changes here apply to weeks you start from now on, not weeks already started."
        back={{ href: "/schedule", label: "Weekly schedule" }}
        actions={<ButtonLink variant="light" href={`/schedule/rotation/${other}`}>Week {other} →</ButtonLink>}
      />
      <div className="flex flex-col gap-4 p-4 md:p-6">
        {!data.rows.length ? (
          <EmptyState action={<ButtonLink href="/clients">Open clients</ButtonLink>}>No active sessions yet. Add sessions to clients first.</EmptyState>
        ) : (
          <ScheduleGrid
            label={`${data.template.name} rotation`}
            days={["Monday", "Tuesday", "Wednesday", "Thursday", "Friday"]}
            rows={data.rows}
            staff={data.staff}
            allowStatuses={false}
            save={saveRotationCell.bind(null, code)}
          />
        )}
      </div>
    </>
  );
}
