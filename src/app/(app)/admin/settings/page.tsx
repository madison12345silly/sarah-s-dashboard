import { Suspense } from "react";
import type { Metadata } from "next";
import { requireRole } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { ErrorNotice, PageHeader, TableSkeleton } from "@/components/ui";
import { SettingsForm } from "../settings-form";
import { saveSettings } from "../actions";

export const metadata: Metadata = { title: "Settings" };

export default function SettingsPage() {
  return (
    <>
      <PageHeader title="Settings" description="Clinic-wide options. Only admins can change these." />
      <div className="max-w-3xl p-4 md:p-6">
        <Suspense fallback={<TableSkeleton rows={4} cols={2} />}>
          <Settings />
        </Suspense>
      </div>
    </>
  );
}

async function Settings() {
  await requireRole("admin");
  const supabase = await createClient();
  const { data, error } = await supabase.from("settings").select("clinic_name, attendance_goal, client_name_display").single();
  if (error || !data) return <ErrorNotice>Settings couldn&apos;t be loaded. Refresh the page.</ErrorNotice>;
  return <SettingsForm action={saveSettings} s={{ ...data, attendance_goal: Number(data.attendance_goal) }} />;
}
