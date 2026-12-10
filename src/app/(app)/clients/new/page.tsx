import { Suspense } from "react";
import type { Metadata } from "next";
import { requireRole } from "@/lib/auth";
import { PageHeader, TableSkeleton } from "@/components/ui";
import { ClientForm, EMPTY_CLIENT } from "../client-forms";
import { saveClient } from "../actions";

export const metadata: Metadata = { title: "Add client" };

export default function NewClientPage() {
  return (
    <>
      <PageHeader title="Add client" description="Sessions are added on the next screen." back={{ href: "/clients", label: "Clients" }} />
      <div className="max-w-5xl p-4 md:p-6">
        <Suspense fallback={<TableSkeleton rows={4} cols={3} />}>
          <Guarded />
        </Suspense>
      </div>
    </>
  );
}

async function Guarded() {
  await requireRole("admin", "scheduler");
  return <ClientForm action={saveClient.bind(null, null)} c={EMPTY_CLIENT} submitLabel="Add client" />;
}
