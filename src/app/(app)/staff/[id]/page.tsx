import { Suspense } from "react";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { requireRole } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { jobTitles } from "@/lib/data/people";
import { PageHeader, TableSkeleton } from "@/components/ui";
import { StaffForm, type CredValues } from "../staff-form";
import { StaffPrivateForm } from "../private-form";
import { saveStaff, saveStaffPrivate } from "../actions";

export const metadata: Metadata = { title: "Edit staff" };

export default function EditStaffPage({ params }: PageProps<"/staff/[id]">) {
  return (
    <Suspense fallback={<><PageHeader title="Staff member" back={{ href: "/staff", label: "Staff" }} /><div className="p-4 md:p-6"><TableSkeleton rows={6} cols={3} /></div></>}>
      <EditStaff params={params} />
    </Suspense>
  );
}

async function EditStaff({ params }: { params: PageProps<"/staff/[id]">["params"] }) {
  const user = await requireRole("admin", "scheduler");
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const supabase = await createClient();
  const [{ data: s }, { data: creds }, titles, priv] = await Promise.all([
    supabase.from("staff").select("*").eq("id", id).maybeSingle(),
    supabase.from("credentials").select("type, required, expires_on").eq("staff_id", id),
    jobTitles(),
    user.role === "admin" ? supabase.from("staff_private").select("birth_date, cert_number").eq("staff_id", id).maybeSingle() : Promise.resolve({ data: null }),
  ]);
  if (!s) notFound();

  const credValues = Object.fromEntries(
    (["RBT", "BLS", "LBA"] as const).map((t) => {
      const c = creds?.find((x) => x.type === t);
      return [t, { required: c?.required ?? false, expires_on: c?.expires_on ?? null }];
    }),
  ) as CredValues;

  return (
    <>
      <PageHeader title={s.display_name} description={s.is_active ? (s.schedulable ? `Schedulable · ${s.schedule_role}` : "Not schedulable") : "Inactive"} back={{ href: "/staff", label: "Staff" }} />
      <div className="flex max-w-5xl flex-col gap-6 p-4 md:p-6">
        <StaffForm action={saveStaff.bind(null, id)} s={s} creds={credValues} titles={titles} submitLabel="Save changes" />
        {user.role === "admin" && (
          <StaffPrivateForm action={saveStaffPrivate.bind(null, id)} birth_date={priv.data?.birth_date ?? null} cert_number={priv.data?.cert_number ?? null} />
        )}
      </div>
    </>
  );
}
