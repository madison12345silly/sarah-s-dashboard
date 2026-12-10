import "server-only";
import { cache } from "react";
import { notFound, redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";

export type Role = "admin" | "scheduler" | "staff";
export type CurrentUser = { id: string; email: string; role: Role; staffId: string | null };

/**
 * The signed-in user, read once per request. The dashboard is admin-only: RLS hides every row,
 * including the profile, from anyone else, so a missing profile or a non-admin role means the
 * person is signed out and sent to the login page.
 */
export const getCurrentUser = cache(async (): Promise<CurrentUser> => {
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  const sub = data?.claims?.sub;
  if (!sub) redirect("/login");
  const { data: profile } = await supabase.from("profiles").select("role, staff_id, email").eq("user_id", sub).maybeSingle();
  if (!profile || profile.role !== "admin") redirect("/auth/signout?reason=admin-only");
  return { id: sub, email: profile.email, role: profile.role as Role, staffId: profile.staff_id };
});

/** Page guard. RLS is the real boundary; this keeps people off screens they can't use. */
export async function requireRole(...roles: Role[]): Promise<CurrentUser> {
  const user = await getCurrentUser();
  if (!roles.includes(user.role)) notFound();
  return user;
}

export const isManager = (r: Role) => r === "admin" || r === "scheduler";
