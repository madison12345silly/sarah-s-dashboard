import { Suspense } from "react";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { requireRole } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { clientName, time12, weekdaysLabel } from "@/lib/format";
import { PageHeader, TableSkeleton } from "@/components/ui";
import { ClientForm, EMPTY_SLOT, SlotForm } from "../client-forms";
import { saveClient, saveSlot } from "../actions";

export const metadata: Metadata = { title: "Client" };

export default function ClientPage({ params }: PageProps<"/clients/[id]">) {
  return (
    <Suspense fallback={<><PageHeader title="Client" back={{ href: "/clients", label: "Clients" }} /><div className="p-4 md:p-6"><TableSkeleton rows={6} cols={3} /></div></>}>
      <EditClient params={params} />
    </Suspense>
  );
}

async function EditClient({ params }: { params: PageProps<"/clients/[id]">["params"] }) {
  await requireRole("admin", "scheduler");
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const supabase = await createClient();
  // The edit screen always shows the full name; lists, schedules and PDFs follow the name setting.
  const [{ data: c }, { data: slots }] = await Promise.all([
    supabase.from("clients").select("*").eq("id", id).maybeSingle(),
    supabase.from("client_session_slots").select("*, client_slot_overrides(weekday, start_time, end_time)").eq("client_id", id).order("sort"),
  ]);
  if (!c) notFound();
  const activeSlots = (slots ?? []).filter((s) => s.is_active);

  return (
    <>
      <PageHeader
        title={clientName(c.first_name, c.last_name, "full")}
        description={
          activeSlots.length
            ? activeSlots.map((s) => `${s.label ? s.label + " " : ""}${time12(s.default_start)}–${time12(s.default_end)} ${weekdaysLabel(s.weekdays)}`).join(" · ")
            : c.is_active ? "No active session" : "Inactive"
        }
        back={{ href: "/clients", label: "Clients" }}
      />
      <div className="flex max-w-5xl flex-col gap-8 p-4 md:p-6">
        <ClientForm action={saveClient.bind(null, id)} c={c} submitLabel="Save client" />

        <section aria-labelledby="sessions-h" className="flex flex-col gap-3">
          <div>
            <h2 id="sessions-h" className="text-base font-semibold">Recurring sessions</h2>
            <p className="text-muted">Each session becomes a row in the weekly schedule. Turn one off instead of deleting it.</p>
          </div>
          {(slots ?? []).length === 0 && (
            <p role="status" className="rounded-md border border-danger/40 bg-danger-soft px-3 py-2 text-danger">
              ⚠ No sessions yet. Add one below so this client can be scheduled.
            </p>
          )}
          {(slots ?? []).map((s, i) => (
            <SlotForm
              key={s.id}
              action={saveSlot.bind(null, id, s.id)}
              title={`Session ${i + 1}${s.label ? ` · ${s.label}` : ""}`}
              submitLabel="Save session"
              s={{ ...s, overrides: s.client_slot_overrides ?? [] }}
            />
          ))}
          <SlotForm action={saveSlot.bind(null, id, null)} title="Add a session" submitLabel="Add session" s={EMPTY_SLOT} resetOnSuccess />
        </section>
      </div>
    </>
  );
}
