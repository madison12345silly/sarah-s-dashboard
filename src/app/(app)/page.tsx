import { Suspense } from "react";
import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth";
import { homeFor } from "@/lib/nav";

export default function Home() {
  return (
    <Suspense fallback={<p className="p-6 text-muted">Loading…</p>}>
      <GoHome />
    </Suspense>
  );
}

async function GoHome(): Promise<null> {
  const user = await getCurrentUser();
  redirect(homeFor(user.role));
}
