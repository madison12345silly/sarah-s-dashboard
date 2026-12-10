import { Suspense } from "react";
import type { Metadata } from "next";
import { requireRole } from "@/lib/auth";
import { jobTitles } from "@/lib/data/people";
import { PageHeader, TableSkeleton } from "@/components/ui";
import { EMPTY_STAFF, StaffForm } from "../staff-form";
import { saveStaff } from "../actions";

export const metadata: Metadata = { title: "Add staff" };

const NO_CREDS = { RBT: { required: false, expires_on: null }, BLS: { required: false, expires_on: null }, LBA: { required: false, expires_on: null } };

export default function NewStaffPage() {
  return (
    <>
      <PageHeader title="Add staff" back={{ href: "/staff", label: "Staff" }} />
      <div className="max-w-5xl p-4 md:p-6">
        <Suspense fallback={<TableSkeleton rows={6} cols={3} />}>
          <NewStaff />
        </Suspense>
      </div>
    </>
  );
}

async function NewStaff() {
  await requireRole("admin", "scheduler");
  const titles = await jobTitles();
  return <StaffForm action={saveStaff.bind(null, null)} s={EMPTY_STAFF} creds={NO_CREDS} titles={titles} submitLabel="Add staff member" />;
}
