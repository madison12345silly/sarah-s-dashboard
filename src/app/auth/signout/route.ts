import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";

// Signs the session out (cookies can only be cleared here, not while a page renders) and returns to login.
export async function GET(request: NextRequest) {
  const supabase = await createClient();
  await supabase.auth.signOut();
  const url = new URL("/login", request.url);
  if (request.nextUrl.searchParams.get("reason") === "admin-only") url.searchParams.set("error", "admin-only");
  return NextResponse.redirect(url);
}
