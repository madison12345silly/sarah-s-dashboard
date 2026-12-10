import { Suspense } from "react";
import type { Metadata } from "next";
import { requireRole } from "@/lib/auth";
import { PageHeader } from "@/components/ui";
import { SampleSchedule } from "./sample-schedule";

export const metadata: Metadata = { title: "Weekly schedule" };

// Phase 1 design preview. The real builder (templates, start a new week, eligible-RBT picker) is Phase 2.
export default function SchedulePage() {
  return (
    <>
      <PageHeader title="Weekly schedule" description="Design preview with sample data. The real schedule builder arrives in Phase 2." />
      <div className="flex flex-col gap-4 p-4 md:p-6">
        <p role="note" className="rounded-md border border-line-strong bg-surface px-3 py-2">
          <span className="font-bold">Sample only:</span> made-up clients and staff, nothing is saved. Fix the flagged cells to see what 100% coverage looks like.
        </p>
        <Suspense fallback={null}>
          <Guarded />
        </Suspense>
      </div>
    </>
  );
}

async function Guarded() {
  await requireRole("admin", "scheduler");
  return <SampleSchedule />;
}
