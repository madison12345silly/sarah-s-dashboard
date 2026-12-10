import { Suspense } from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { requireRole } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { nameDisplaySetting } from "@/lib/data/people";
import { clinicTimeZone } from "@/lib/env";
import { clientInitials, clientName, dateLabel, hours, time12, todayIn, weekdaysLabel } from "@/lib/format";
import { Badge, ButtonLink, EmptyState, ErrorNotice, PageHeader, TableSkeleton } from "@/components/ui";
import { Grid } from "@/components/grid";
import { td, tdFirst, th, thFirst } from "@/components/grid-styles";

export const metadata: Metadata = { title: "Clients" };

const PAGE = 100;
type Search = { status?: string; q?: string; page?: string };
type Slot = { label: string; default_start: string; default_end: string; weekdays: number[]; location: string | null; is_active: boolean; sort: number };

export default function ClientsPage({ searchParams }: PageProps<"/clients">) {
  return (
    <>
      <PageHeader title="Clients" description="Clients and their recurring sessions. Weekly schedules are built from these." actions={<ButtonLink variant="light" href="/clients/new">Add client</ButtonLink>} />
      <div className="flex flex-col gap-3 p-4 md:p-6">
        <Suspense fallback={<TableSkeleton cols={7} />}>
          <ClientsTable searchParams={searchParams as Promise<Search>} />
        </Suspense>
      </div>
    </>
  );
}

async function ClientsTable({ searchParams }: { searchParams: Promise<Search> }) {
  await requireRole("admin", "scheduler");
  const sp = await searchParams;
  const status = sp.status === "inactive" || sp.status === "all" ? sp.status : "active";
  const q = (sp.q ?? "").trim().slice(0, 60).replace(/[%,()*{}"]/g, "");
  const page = Math.max(1, Number(sp.page) || 1);

  const supabase = await createClient();
  let query = supabase
    .from("clients")
    .select("id, first_name, last_name, display_initials, is_active, location, service_start, service_end, requires_tricare, weekly_hour_limit, client_session_slots(label, default_start, default_end, weekdays, location, is_active, sort)", { count: "exact" })
    .order("is_active", { ascending: false })
    .order("first_name")
    .order("last_name", { nullsFirst: true })
    .range((page - 1) * PAGE, page * PAGE - 1);
  if (status !== "all") query = query.eq("is_active", status === "active");
  if (q) query = query.or(`first_name.ilike.%${q}%,last_name.ilike.%${q}%,aliases.cs.{"${q}"}`);
  const [{ data, error, count }, mode] = await Promise.all([query, nameDisplaySetting()]);
  const today = todayIn(clinicTimeZone);
  // Initials must tell active clients apart (they are what schedules and PDFs show).
  const { data: allActive } = await supabase.from("clients").select("first_name, last_name, display_initials").eq("is_active", true);
  const initialsCount = new Map<string, number>();
  for (const c of allActive ?? []) {
    const k = clientInitials(c.first_name, c.last_name, c.display_initials);
    initialsCount.set(k, (initialsCount.get(k) ?? 0) + 1);
  }

  const rows = (data ?? []).map((c) => {
    const slots = ((c.client_session_slots ?? []) as Slot[]).sort((a, b) => a.sort - b.sort);
    const active = slots.filter((s) => s.is_active);
    const problems: { tone: "danger" | "warn"; text: string }[] = [];
    if (c.is_active && active.length === 0) problems.push({ tone: "danger", text: "No active session" });
    const ini = clientInitials(c.first_name, c.last_name, c.display_initials);
    if (c.is_active && (initialsCount.get(ini) ?? 0) > 1) problems.push({ tone: "danger", text: `Initials ${ini} shared` });
    else if (c.is_active && ini.length < 2) problems.push({ tone: "warn", text: "Add a last name or initials" });
    if (c.is_active && c.service_end && c.service_end < today) problems.push({ tone: "warn", text: `Service ended ${dateLabel(c.service_end)}` });
    if (c.is_active && c.service_start && c.service_start > today) problems.push({ tone: "warn", text: `Starts ${dateLabel(c.service_start)}` });
    return { ...c, active, problems };
  });
  rows.sort((a, b) => Number(b.is_active) - Number(a.is_active) || b.problems.length - a.problems.length);
  const flagged = rows.filter((r) => r.problems.length).length;

  return (
    <>
      <form className="flex flex-wrap items-end gap-3" role="search" aria-label="Filter clients">
        <label className="flex flex-col gap-1">
          <span className="font-medium">Show</span>
          <select name="status" defaultValue={status} className="rounded-md border border-field bg-surface px-2.5 py-1.5">
            <option value="active">Active</option>
            <option value="inactive">Inactive</option>
            <option value="all">Everyone</option>
          </select>
        </label>
        <label className="flex flex-col gap-1">
          <span className="font-medium">Name</span>
          <input name="q" defaultValue={q} className="w-48 rounded-md border border-field bg-surface px-2.5 py-1.5" />
        </label>
        <button className="rounded-md border border-line-strong bg-surface px-3 py-1.5 font-medium hover:bg-canvas">Apply</button>
        {!error && (
          <p className="ml-auto text-muted num">
            {count ?? 0} clients
            {flagged > 0 && <span className="ml-2 font-medium text-danger">· {flagged} need attention</span>}
          </p>
        )}
      </form>

      {error ? (
        <ErrorNotice>Clients couldn&apos;t be loaded. Refresh the page; if it keeps happening, check the database connection.</ErrorNotice>
      ) : !rows.length ? (
        q || status !== "active" ? (
          <EmptyState action={<Link href="/clients" className="text-link underline">Clear filters</Link>}>No clients match these filters.</EmptyState>
        ) : (
          <EmptyState action={<ButtonLink href="/clients/new">Add client</ButtonLink>}>No clients yet. Add one, or run the people import.</EmptyState>
        )
      ) : (
        <Grid label="Clients">
          <table className="w-full border-separate border-spacing-0">
            <caption className="sr-only">Clients. Rows that need attention are listed first. Use arrow keys to move, Enter to open.</caption>
            <thead>
              <tr>
                <th scope="col" className={thFirst}>Client</th>
                <th scope="col" className={th}>Needs attention</th>
                <th scope="col" className={th}>Location</th>
                <th scope="col" className={th}>Sessions</th>
                <th scope="col" className={`${th} text-right`}>Hr limit/wk</th>
                <th scope="col" className={th}>Service dates</th>
                <th scope="col" className={th}>Requires</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((c) => (
                <tr key={c.id} className={`hover:[&>td]:bg-canvas ${c.is_active ? "" : "text-muted"}`}>
                  <th scope="row" className={`${tdFirst} text-left`}>
                    <Link href={`/clients/${c.id}`} tabIndex={-1} className="text-link underline-offset-2 hover:underline">
                      {clientName(c.first_name, c.last_name, mode, c.display_initials)}
                    </Link>
                    {!c.is_active && <span className="ml-1.5"><Badge>Inactive</Badge></span>}
                  </th>
                  <td className={td}>
                    <span className="flex gap-1">
                      {c.problems.map((p) => (
                        <Badge key={p.text} tone={p.tone}>{p.tone === "danger" ? "⚠ " : ""}{p.text}</Badge>
                      ))}
                    </span>
                  </td>
                  <td className={td}>{c.location === "home" ? "Home" : "Clinic"}</td>
                  <td className={td}>
                    <ul className="flex flex-col gap-0.5">
                      {c.active.map((s, i) => (
                        <li key={i} className="num">
                          {s.label && <span className="mr-1 font-medium">{s.label}</span>}
                          {time12(s.default_start)}–{time12(s.default_end)} <span className="text-muted">· {weekdaysLabel(s.weekdays)}</span>
                          {s.location === "home" && c.location !== "home" && <span className="ml-1"><Badge>Home</Badge></span>}
                        </li>
                      ))}
                    </ul>
                  </td>
                  <td className={`${td} text-right num`}>{hours(c.weekly_hour_limit)}</td>
                  <td className={`${td} num`}>
                    {c.service_start || c.service_end ? `${c.service_start ? dateLabel(c.service_start) : "…"} – ${c.service_end ? dateLabel(c.service_end) : "ongoing"}` : ""}
                  </td>
                  <td className={td}>{c.requires_tricare && <Badge>Tricare RBT</Badge>}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </Grid>
      )}
      {(count ?? 0) > PAGE && (
        <nav aria-label="Pages" className="flex gap-3">
          {page > 1 && <Link className="text-link underline" href={`?${new URLSearchParams({ status, q, page: String(page - 1) })}`}>Previous</Link>}
          <span className="text-muted num">Page {page} of {Math.ceil((count ?? 0) / PAGE)}</span>
          {page * PAGE < (count ?? 0) && <Link className="text-link underline" href={`?${new URLSearchParams({ status, q, page: String(page + 1) })}`}>Next</Link>}
        </nav>
      )}
    </>
  );
}
