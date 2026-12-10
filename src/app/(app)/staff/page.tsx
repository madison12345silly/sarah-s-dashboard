import { Suspense } from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { requireRole } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { weekdaysLabel, hours } from "@/lib/format";
import { Badge, ButtonLink, EmptyState, ErrorNotice, PageHeader, TableSkeleton } from "@/components/ui";
import { Grid } from "@/components/grid";
import { td, tdFirst, th, thFirst } from "@/components/grid-styles";

export const metadata: Metadata = { title: "Staff" };

const PAGE = 100;
type Search = { status?: string; q?: string; page?: string };

export default function StaffPage({ searchParams }: PageProps<"/staff">) {
  return (
    <>
      <PageHeader title="Staff" description="Everyone on the team, with the settings the schedule uses." actions={<ButtonLink variant="light" href="/staff/new">Add staff</ButtonLink>} />
      <div className="flex flex-col gap-3 p-4 md:p-6">
        <Suspense fallback={<TableSkeleton cols={9} />}>
          <StaffTable searchParams={searchParams as Promise<Search>} />
        </Suspense>
      </div>
    </>
  );
}

async function StaffTable({ searchParams }: { searchParams: Promise<Search> }) {
  await requireRole("admin", "scheduler");
  const sp = await searchParams;
  const status = sp.status === "inactive" || sp.status === "all" ? sp.status : "active";
  const q = (sp.q ?? "").trim().slice(0, 60);
  const page = Math.max(1, Number(sp.page) || 1);

  const supabase = await createClient();
  let query = supabase
    .from("staff")
    .select(
      "id, display_name, first_name, last_name, is_active, schedulable, schedule_role, works_weekdays, available_am, available_midday, available_pm, max_weekly_hours, can_home, tricare_certified, on_call_eligible, exclude_while_training, availability_mode, birthday_month, birthday_day, job_titles(name)",
      { count: "exact" },
    )
    .order("is_active", { ascending: false })
    .order("schedulable", { ascending: false })
    .order("display_name")
    .range((page - 1) * PAGE, page * PAGE - 1);
  if (status !== "all") query = query.eq("is_active", status === "active");
  if (q) query = query.or(`display_name.ilike.%${q.replace(/[%,()*]/g, "")}%,first_name.ilike.%${q.replace(/[%,()*]/g, "")}%`);
  const { data, error, count } = await query;

  return (
    <>
      <form className="flex flex-wrap items-end gap-3" role="search" aria-label="Filter staff">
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
        {!error && <p className="ml-auto text-muted num">{count ?? 0} people</p>}
      </form>

      {error ? (
        <ErrorNotice>Staff couldn&apos;t be loaded. Refresh the page; if it keeps happening, check the database connection.</ErrorNotice>
      ) : !data?.length ? (
        q || status !== "active" ? (
          <EmptyState action={<Link href="/staff" className="text-link underline">Clear filters</Link>}>Nobody matches these filters.</EmptyState>
        ) : (
          <EmptyState action={<ButtonLink href="/staff/new">Add staff</ButtonLink>}>No staff yet. Add your first team member, or run the people import.</EmptyState>
        )
      ) : (
        <Grid label="Staff">
          <table className="w-full border-separate border-spacing-0">
            <caption className="sr-only">Staff. Use arrow keys to move between cells, Enter to open a person.</caption>
            <thead>
              <tr>
                <th scope="col" className={thFirst}>Name</th>
                <th scope="col" className={th}>Job title</th>
                <th scope="col" className={th}>Schedule role</th>
                <th scope="col" className={th}>Days</th>
                <th scope="col" className={th}>Blocks</th>
                <th scope="col" className={`${th} text-right`}>Max hrs/wk</th>
                <th scope="col" className={th}>Eligible for</th>
                <th scope="col" className={th}>Birthday</th>
              </tr>
            </thead>
            <tbody>
              {data.map((s) => {
                const title = (s.job_titles as unknown as { name: string } | null)?.name;
                const blocks = [s.available_am && "AM", s.available_midday && "Mid", s.available_pm && "PM"].filter(Boolean).join(" · ");
                return (
                  <tr key={s.id} className={`hover:[&>td]:bg-canvas ${s.is_active ? "" : "text-muted"}`}>
                    <th scope="row" className={`${tdFirst} text-left`}>
                      <Link href={`/staff/${s.id}`} className="text-link underline-offset-2 hover:underline" tabIndex={-1}>
                        {s.display_name}
                      </Link>
                      {!s.is_active && <span className="ml-1.5"><Badge>Inactive</Badge></span>}
                    </th>
                    <td className={td}>{title ?? <span className="text-muted">—</span>}</td>
                    <td className={td}>
                      {s.schedulable ? s.schedule_role : <span className="text-muted">Not scheduled</span>}
                      {s.exclude_while_training && <span className="ml-1.5"><Badge tone="warn">In training</Badge></span>}
                    </td>
                    <td className={td}>{s.schedulable ? weekdaysLabel(s.works_weekdays) : ""}</td>
                    <td className={td}>{s.schedulable ? blocks || <span className="text-danger">⚠ None</span> : ""}</td>
                    <td className={`${td} text-right num`}>
                      {s.schedulable ? (s.availability_mode === "hourly_by_date" ? <span title="Availability set per date">{hours(s.max_weekly_hours)} · by date</span> : hours(s.max_weekly_hours)) : ""}
                    </td>
                    <td className={td}>
                      {s.schedulable && (
                        <span className="flex gap-1">
                          {s.can_home && <Badge>Home</Badge>}
                          {s.tricare_certified && <Badge>Tricare</Badge>}
                          {s.on_call_eligible && <Badge>On call</Badge>}
                        </span>
                      )}
                    </td>
                    <td className={`${td} num`}>{s.birthday_month ? `${s.birthday_month}/${s.birthday_day}` : ""}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </Grid>
      )}
      {(count ?? 0) > PAGE && <Pager page={page} pages={Math.ceil((count ?? 0) / PAGE)} params={{ status, q }} />}
    </>
  );
}

function Pager({ page, pages, params }: { page: number; pages: number; params: Record<string, string> }) {
  const href = (p: number) => `?${new URLSearchParams({ ...params, page: String(p) })}`;
  return (
    <nav aria-label="Pages" className="flex items-center gap-3">
      {page > 1 && <Link href={href(page - 1)} className="text-link underline">Previous</Link>}
      <span className="text-muted num">Page {page} of {pages}</span>
      {page < pages && <Link href={href(page + 1)} className="text-link underline">Next</Link>}
    </nav>
  );
}
