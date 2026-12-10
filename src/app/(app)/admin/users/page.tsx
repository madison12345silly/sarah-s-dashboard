import { Suspense } from "react";
import type { Metadata } from "next";
import { requireRole } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { dateLabel } from "@/lib/format";
import { EmptyState, ErrorNotice, PageHeader, TableSkeleton } from "@/components/ui";
import { InviteForm, UserRowForm } from "../user-forms";
import { inviteUser, updateUser } from "../actions";

export const metadata: Metadata = { title: "Users" };

export default function UsersPage() {
  return (
    <>
      <PageHeader title="Users" description="Who can sign in, and what each person can see." />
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
  const [{ data: users, error }, { data: staff }] = await Promise.all([
    supabase.from("profiles").select("user_id, email, role, staff_id, created_at").order("role").order("email"),
    supabase.from("staff").select("id, display_name").eq("is_active", true).order("display_name"),
  ]);
  const staffOptions = (staff ?? []).map((s) => ({ value: s.id, label: s.display_name }));
  const admins = (users ?? []).filter((u) => u.role === "admin").length;

  return (
    <>
      <InviteForm action={inviteUser} staff={staffOptions} />
      <section aria-labelledby="users-h" className="flex flex-col gap-3">
        <div className="flex items-end justify-between">
          <h2 id="users-h" className="text-lg font-semibold">Everyone with a login</h2>
          <p className="text-muted num">{users?.length ?? 0} users · {admins} admin{admins === 1 ? "" : "s"}</p>
        </div>
        {error ? (
          <ErrorNotice>Users couldn&apos;t be loaded. Refresh the page.</ErrorNotice>
        ) : !users?.length ? (
          <EmptyState>No users yet. Invite someone above.</EmptyState>
        ) : (
          <ul className="flex flex-col divide-y divide-line rounded-lg border border-line bg-surface">
            {users.map((u) => (
              <li key={u.user_id} className="flex flex-wrap items-center justify-between gap-4 px-4 py-3">
                <div>
                  <p className="font-semibold">{u.email}</p>
                  <p className="text-xs text-muted">Added {dateLabel(u.created_at.slice(0, 10))}</p>
                </div>
                <UserRowForm action={updateUser.bind(null, u.user_id)} role={u.role} staffId={u.staff_id} staff={staffOptions} isMe={u.user_id === me.id} />
              </li>
            ))}
          </ul>
        )}
      </section>
    </>
  );
}
