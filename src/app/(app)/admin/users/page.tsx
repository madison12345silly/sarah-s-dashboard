import { Suspense } from "react";
import type { Metadata } from "next";
import { requireRole } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { dateLabel } from "@/lib/format";
import { EmptyState, ErrorNotice, PageHeader, TableSkeleton } from "@/components/ui";
import { InviteForm, RemoveAccessForm } from "../user-forms";
import { inviteUser, removeAccess } from "../actions";

export const metadata: Metadata = { title: "Users" };

export default function UsersPage() {
  return (
    <>
      <PageHeader title="Users" description="Who can sign in. Only administrators have logins." />
      <div className="flex max-w-6xl flex-col gap-6 p-4 md:p-6">
        <Suspense fallback={<TableSkeleton rows={4} cols={4} />}>
          <Users />
        </Suspense>
      </div>
    </>
  );
}

async function Users() {
  const me = await requireRole("admin");
  const supabase = await createClient();
  const { data: all, error } = await supabase.from("profiles").select("user_id, email, role, created_at").order("email");
  // Accounts with another role can't sign in any more; they aren't listed.
  const users = (all ?? []).filter((u) => u.role === "admin");

  return (
    <>
      <section aria-labelledby="users-h" className="flex flex-col gap-3">
        <div className="flex items-end justify-between">
          <h2 id="users-h" className="text-lg font-semibold">Who can sign in</h2>
          <p className="text-muted num">{users.length} administrator{users.length === 1 ? "" : "s"}</p>
        </div>
        {error ? (
          <ErrorNotice>The list couldn&apos;t be loaded. Refresh the page.</ErrorNotice>
        ) : !users.length ? (
          <EmptyState>No administrators found. Refresh the page.</EmptyState>
        ) : (
          <ul className="flex flex-col divide-y divide-line rounded-lg border border-line bg-surface">
            {users.map((u) => (
              <li key={u.user_id} className="flex flex-wrap items-center justify-between gap-4 px-4 py-3">
                <div>
                  <p className="font-semibold">{u.email}</p>
                  <p className="text-xs text-muted">Added {dateLabel(u.created_at.slice(0, 10))}</p>
                </div>
                {u.user_id === me.id ? (
                  <span className="text-muted">This is you</span>
                ) : (
                  <RemoveAccessForm action={removeAccess.bind(null, u.user_id)} />
                )}
              </li>
            ))}
          </ul>
        )}
      </section>
      <InviteForm action={inviteUser} />
    </>
  );
}
